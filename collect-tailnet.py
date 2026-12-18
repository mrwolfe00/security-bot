"""Run on an authorized tailnet member with inventory.json and an export directory."""
import json
import subprocess
import sys
import time
from pathlib import Path

inventory = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8-sig"))
status = json.loads(subprocess.check_output(["tailscale", "status", "--json"], timeout=20))
if status["BackendState"] != "Running":
    raise SystemExit("Tailnet unavailable")
peers = [status["Self"], *status["Peer"].values()]
expected = {a["ip"]: a["id"] for a in inventory if "ip" in a}
if not expected:
    raise SystemExit("No approved addresses")
visible = {ip: p for p in peers for ip in p["TailscaleIPs"] if ":" not in ip}
metrics = {
    "missing": len(expected.keys() - visible.keys()),
    "unexpected": len(visible.keys() - expected.keys()),
    "offline": sum(visible[ip]["Online"] is False for ip in expected.keys() & visible.keys()),
    "renamed": sum(visible[ip]["HostName"].lower() != expected[ip].lower() for ip in expected.keys() & visible.keys())
}
out = Path(sys.argv[2]) / "tailnet.json"
tmp = out.with_suffix(".tmp")
tmp.write_text(json.dumps(dict(asset="tailnet", time=int(time.time()), metrics=metrics)))
tmp.replace(out)
