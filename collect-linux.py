"""Run locally on the enrolled Linux host. Only aggregate counters leave stdout."""
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

asset = sys.argv[1]
if not re.fullmatch("[a-zA-Z0-9_-]{1,64}", asset):
    raise SystemExit("Invalid asset")
stamp = int(time.time())
metrics = {}


def run(*args):
    return subprocess.check_output(args, text=True, timeout=25, env=dict(os.environ, LC_ALL="C"))


def collect(key, fn):
    try:
        metrics[key] = fn()
    except Exception:
        print("Unavailable metric", key, file=sys.stderr)


def audit(pattern):
    if os.geteuid() != 0:
        raise PermissionError()
    lines = run("journalctl", "--since=-1h", "--quiet", "--no-pager", "-o", "cat", "_COMM=sshd", "_COMM=sshd-session", "_COMM=sudo")
    return len(re.findall(pattern, lines, re.I | re.M))


def free():
    info = os.statvfs("/")
    return int(100 * info.f_bavail / info.f_blocks)


def firewall():
    import shutil
    if shutil.which("ufw") and "Status: active" in run("ufw", "status"):
        return 1
    if shutil.which("firewall-cmd"):
        return int(run("firewall-cmd", "--state").strip() == "running")
    if shutil.which("ufw"):
        return 0
    raise LookupError()


collect("host_firewall", firewall)
collect("default_route", lambda: int(bool(run("ip","-4","route","show","default").strip())))
collect("failed_logons", lambda: audit(r"^Failed (password|publickey|keyboard-interactive)"))
collect("sudo_failures", lambda: audit(r"incorrect password attempts?|NOT in sudoers"))
collect("failed_services", lambda: len(run("systemctl","--failed","--no-legend","--plain","--no-pager").splitlines()))
collect("free_percent", free)
collect("tailscale_running", lambda: int(json.loads(run("tailscale","status","--json"))["BackendState"] == "Running"))
collect("reboot", lambda: int(Path("/run/reboot-required").exists()))
collect("uid_zero", lambda: sum(line.split(":")[2] == "0" for line in Path("/etc/passwd").read_text().splitlines()))
print(json.dumps(dict(asset=asset, time=stamp, metrics=metrics)))
