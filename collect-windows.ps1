param(
    [Parameter(Mandatory)][ValidatePattern('^[a-zA-Z0-9_-]{1,64}$')][string]$Asset,
    [Parameter(Mandatory)][string]$Destination
)
$ErrorActionPreference = 'Stop'
$values = @{}
$stamp = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
function Read-Metric($key, [scriptblock]$query) {
    try {
        $result = & $query
        if ($null -ne $result) { $values[$key] = $result }
    } catch { Write-Warning "Unavailable metric $key" }
}
function Count-AuditEvent([int[]]$ids) {
    try {
        return (Get-WinEvent -FilterHashtable @{LogName='Security';Id=$ids;StartTime=(Get-Date).AddHours(-1)} | Measure-Object).Count
    } catch {
        if ($_.FullyQualifiedErrorId -like 'NoMatchingEventsFound*') { return 0 }
        throw
    }
}
Read-Metric failed_logons { Count-AuditEvent @(4625) }
Read-Metric admin_changes { Count-AuditEvent @(4732,4728,4756) }
Read-Metric firewall {
    $profiles = @(Get-NetFirewallProfile -PolicyStore ActiveStore)
    if ($profiles.Count -eq 3) { [int](@($profiles | Where-Object { $_.Enabled -ne 'True' }).Count -eq 0) }
}
Read-Metric protection { [int](Get-MpComputerStatus).RealTimeProtectionEnabled }
Read-Metric signature_age_hours {
    $last = (Get-MpComputerStatus).AntivirusSignatureLastUpdated
    if ($last) { [math]::Floor(((Get-Date) - $last).TotalHours) }
}
Read-Metric active_threats { @(Get-MpThreat | Where-Object IsActive).Count }
Read-Metric free_percent {
    Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' |
        Where-Object Size | ForEach-Object { [math]::Floor(100 * $_.FreeSpace / $_.Size) } |
        Measure-Object -Minimum | Select-Object -ExpandProperty Minimum
}
$file = Join-Path $Destination "$Asset.json"
@{asset=$Asset; time=$stamp; metrics=$values} | ConvertTo-Json | Set-Content "$file.tmp" -Encoding ascii
Move-Item -LiteralPath "$file.tmp" -Destination $file -Force
