import settings
import voice
import base64
import hmac
import json
import math
import operator
import re
import smtplib
import sqlite3
import ssl
import threading
import time
from datetime import datetime
from email.message import EmailMessage
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path("/")
DB = "/data/history.db"
ZONE = ZoneInfo("America/Indiana/Indianapolis")
OPS = {"eq": operator.eq, "gte": operator.ge, "lt": operator.lt, "lte": operator.le, "gt": operator.gt}
STATE = {}
LAST = 0


def read(path):
    with (ROOT / path).open("rb") as f:
        data = f.read(262145)
    if len(data) > 262144:
        raise ValueError()
    return json.loads(data)


def valid_number(n):
    return type(n) in (float, int) and math.isfinite(n) and 0 <= n <= 1e15


def evaluate(now, config):
    rules = config["skills"]
    inventory = config["inventory"]
    if not isinstance(rules, list) or not rules or not isinstance(inventory, list):
        raise ValueError()
    keys = set()
    for r in rules:
        pair = (r["kind"], r["key"])
        if (pair in keys or r["op"] not in OPS or not valid_number(r["limit"])
                or not all(isinstance(r[k], str) and 0 < len(r[k]) <= 300
                           for k in ("kind","key","role","title","action"))):
            raise ValueError()
        keys.add(pair)
    rows = []
    seen = set()
    for asset in inventory:
        name = asset["id"]
        checks = [r for r in rules if r["kind"] == asset["kind"]]
        if not re.fullmatch("[A-Za-z0-9_-]{1,64}", name) or name.lower() in seen or not checks:
            raise ValueError()
        seen.add(name.lower())
        error = "Missing or invalid feed"
        metrics = {}
        try:
            feed = read(f"inbox/{name}.json")
            if feed["asset"] == name and valid_number(feed["time"]) and isinstance(feed["metrics"], dict):
                error = "Stale or future feed"
                if 0 <= now - feed["time"] <= 1800:
                    metrics = feed["metrics"]
                    error = "Missing or invalid metric"
        except (OSError, ValueError, KeyError, TypeError, OverflowError, RecursionError):
            pass
        for r in checks:
            n = metrics.get(r["key"])
            status = "Unknown"
            if valid_number(n):
                status = "Pass" if OPS[r["op"]](n, r["limit"]) else "Issue"
            rows.append(dict(r, asset=name, status=status,
                             value=error if status == "Unknown" else str(n)))
    return rules, rows, len(seen)


def describe(row):
    detail = row["value"] + " · expected " + row["op"] + " " + str(row["limit"])
    return f'{row["asset"]} / {row["title"]} — {row["status"]} ({detail})'


def digest(db, now, warning, rows, config):
    db.execute("CREATE TABLE IF NOT EXISTS events(t INTEGER, detail TEXT)")
    db.execute("CREATE TABLE IF NOT EXISTS sent(day TEXT PRIMARY KEY, t INTEGER)")
    db.execute("CREATE TABLE IF NOT EXISTS samples(t INTEGER, scope TEXT)")
    cutoff = now - 7 * 86400
    scope = json.dumps([(r["asset"], r["key"], r["limit"], r["op"]) for r in rows])
    previous = db.execute("SELECT t,scope FROM samples ORDER BY rowid DESC LIMIT 1").fetchone()
    problems = [describe(r) for r in rows if r["status"] != "Pass"]
    if warning:
        problems.append(warning)
    if previous and (now - previous[0] > 180 or now < previous[0]):
        problems.append("Monitoring interrupted. Review collector and service uptime.")
    if previous and previous[1] != scope:
        problems.append("Monitoring scope changed. Verify inventory and checks.")
    db.execute("INSERT INTO samples VALUES (?,?)", (now, scope))
    db.executemany("INSERT INTO events VALUES (?,?)", [(now, p) for p in problems])
    db.execute("DELETE FROM samples WHERE t < ?", (cutoff - 180,))
    db.execute("DELETE FROM events WHERE t < ?", (cutoff,))
    db.commit()
    local = datetime.fromtimestamp(now, ZoneInfo(config["timezone"]))
    today = local.date().isoformat()
    last_day, last = db.execute("SELECT day,t FROM sent ORDER BY t DESC LIMIT 1").fetchone() or ("",0)
    if last_day >= today or local.hour < config["hour"]:
        return None
    recent = [x[0] for x in db.execute("SELECT DISTINCT detail FROM events WHERE t > ?", (last,))]
    if recent:
        subject = "Daily security review"
        body = "Observed since the previous delivery or start of retained history (up to 7 days)\n" + "\n".join(recent)
    elif local.weekday() == config["weekday"]:
        subject = "Weekly security review"
        first = db.execute("SELECT min(t) FROM samples").fetchone()[0]
        if first > cutoff or db.execute("SELECT 1 FROM events LIMIT 1").fetchone():
            body = "Current checks passed. The past week included findings, changes or incomplete coverage."
        else:
            body = "No issues found in seven days of configured checks."
    else:
        return None
    body += "\n\nCurrent checks\n" + "\n".join(
        describe(r) + (" — " + r["action"] if r["status"] == "Issue" else "") for r in rows)
    return today, subject, body


def deliver(cfg, subject, body):
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = cfg["from"], cfg["to"], "Trusted Solutions | " + subject
    msg.set_content(body)
    with smtplib.SMTP(cfg["host"], cfg.get("port",587), timeout=15) as client:
        client.starttls(context=ssl.create_default_context())
        if cfg.get("user"):
            client.login(cfg["user"], cfg["password"])
        if client.send_message(msg):
            raise ValueError()


def tick(db, now):
    global STATE, LAST
    warning = ""
    try:
        config = settings.load()
        rules, rows, count = evaluate(now, config)
        if not count:
            warning = "No assets enrolled. Add your inventory to begin monitoring."
    except Exception:
        config = dict(mail={}, timezone=ZONE.key, hour=8, weekday=0)
        warning = "Configuration error. Check inventory and skill files."
        rules, rows, count = [], [], 0
    report = digest(db, now, warning, rows, config)
    mail = "Email not configured"
    if config["mail"].get("host"):
        try:
            cfg = config["mail"]
            if not all(cfg[k] for k in ("host","from","to")):
                raise ValueError()
            mail = "Email configured"
            if report:
                day, subject, body = report
                deliver(cfg, subject, body)
                db.execute("INSERT INTO sent VALUES (?,?)", (day, now))
                db.commit()
        except Exception:
            mail = "Email error · check settings"
    sent = db.execute("SELECT max(day) FROM sent").fetchone()[0]
    STATE = dict(rules=rules, rows=rows, count=count, warning=warning, mail=mail, sent=sent, time=now)
    LAST = now


def monitor():
    global LAST
    while True:
        try:
            with sqlite3.connect(DB) as db:
                tick(db, int(time.time()))
            db.close()
        except Exception:
            LAST = 0
            print("Monitoring cycle failed. Check storage and configuration.")
        time.sleep(60)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def audio_request(self):
        if (self.headers.get("X-Alex") != "audio" or
                self.headers.get("Sec-Fetch-Site", "same-origin") != "same-origin"):
            self.send_error(403)
            return
        if not voice.gate.acquire(blocking=False):
            self.send_error(429)
            return
        try:
            size = int(self.headers["Content-Length"])
            if not 0 < size <= (512000 if self.path == "/listen" else 4096):
                raise ValueError()
            self.connection.settimeout(10)
            result, mime = voice.process(self.path, self.rfile.read(size))
        except Exception:
            self.send_error(400)
            return
        finally:
            voice.gate.release()
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(result)))
        self.end_headers()
        self.wfile.write(result)

    def do_POST(self):
        self.do_GET()

    def do_GET(self):
        if self.path == "/health":
            self.send_response(204 if time.time() - LAST < 180 else 503)
            self.end_headers()
            return
        password = (ROOT / "private/password").read_bytes().strip()
        expected = b"Basic " + base64.b64encode(b"admin:" + password)
        if len(password) < 20 or not hmac.compare_digest(
                self.headers.get("Authorization","").encode(), expected):
            time.sleep(0.4)
            self.send_response(401)
            self.send_header("WWW-Authenticate", 'Basic realm="Trusted Solutions"')
            self.end_headers()
            return
        if self.command == "POST" and self.path in ("/speak","/listen"):
            return self.audio_request()
        if self.command == "POST":
            if (self.path != "/admin" or self.headers.get("X-Admin") != "save"
                    or self.headers.get("Sec-Fetch-Site","same-origin") != "same-origin"):
                self.send_error(403)
                return
            try:
                size = int(self.headers["Content-Length"])
                if not 0 < size <= 131072:
                    raise ValueError()
                settings.save(json.loads(self.rfile.read(size)), evaluate)
            except Exception:
                self.send_error(400)
                return
            print("Admin updated monitoring settings at", int(time.time()))
            self.send_response(204)
            self.end_headers()
            return
        if self.path == "/admin":
            data, mime = json.dumps(settings.public()).encode(), "application/json"
        elif self.path == "/":
            data, mime = Path("index.html").read_bytes(), "text/html"
        elif self.path in ("/call.js", "/avatar.js", "/meeting.js"):
            data, mime = Path(self.path[1:]).read_bytes(), "text/javascript"
        elif self.path == "/meeting.css":
            data, mime = Path("meeting.css").read_bytes(), "text/css"
        elif self.path == "/alex.png":
            data, mime = Path("alex.png").read_bytes(), "image/png"
        elif self.path == "/status":
            if time.time() - LAST >= 180:
                self.send_error(503)
                return
            data, mime = json.dumps(STATE).encode(), "application/json"
        else:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Content-Security-Policy", "default-src 'none'; img-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'; form-action 'none'")
        self.end_headers()
        self.wfile.write(data)


if __name__ == "__main__":
    threading.Thread(target=monitor, daemon=True).start()
    ThreadingHTTPServer(("",8080), Handler).serve_forever()
