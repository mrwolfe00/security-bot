import json
import os
import threading
from pathlib import Path
from zoneinfo import ZoneInfo

FILE = Path("/data/settings.json")
LOCK = threading.Lock()


def load():
    if FILE.exists():
        return json.loads(FILE.read_bytes())
    return dict(inventory=json.loads(Path("/config/inventory.json").read_bytes()),
                skills=json.loads(Path("/config/skills.json").read_bytes()),
                mail=dict(to=Path("/private/recipient").read_text().strip() if Path("/private/recipient").exists() else "",
                          host="", port=587, user="", password="", **{"from": ""}),
                hour=8, weekday=0, timezone="America/Indiana/Indianapolis")


def public():
    data = load()
    data["mail"].pop("password", None)
    return data


def validate(data):
    import ipaddress
    import re
    mail = data["mail"]
    for k in ("to","host","from","user","password"):
        value = mail[k]
        if not isinstance(value, str) or len(value)>512 or any(ord(c)<32 for c in value):
            raise ValueError()
    for k in ("to","from"):
        if (mail[k] or mail["host"]) and not re.fullmatch(r"[\w.+-]+@[\w.-]+\.[\w-]+", mail[k]):
            raise ValueError()
    if mail["host"] and not re.fullmatch(r"[a-zA-Z0-9.-]+", mail["host"]):
        raise ValueError()
    for n, low, high in [(mail["port"],1,65535),(data["hour"],0,23),(data["weekday"],0,6)]:
        if type(n) != int or not low <= n <= high:
            raise ValueError()
    ZoneInfo(data["timezone"])
    if set(mail) != {"host","port","from","to","user","password"} or set(data) != {"mail","hour","timezone","weekday","inventory","skills"}:
        raise ValueError()
    for rule in data["skills"]:
        if set(rule) != {"key","kind","title","action","role","op","limit"}:
            raise ValueError()
    for a in data["inventory"]:
        if set(a) - {"id","ip","kind"}:
            raise ValueError()
        if a.get("ip"):
            ipaddress.IPv4Address(a["ip"])


def save(data, evaluate):
    with LOCK:
        old = load()["mail"]
        mail = data["mail"]
        if not mail.get("password") and mail["user"]:
            if any(mail[k] != old[k] for k in ("host","port","user")) or not old["password"]:
                raise ValueError()
            mail["password"] = old["password"]
        validate(data)
        evaluate(0, data)
        tmp = FILE.with_suffix(".tmp")
        with os.fdopen(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600),"w") as f:
            json.dump(data, f)
        tmp.replace(FILE)
