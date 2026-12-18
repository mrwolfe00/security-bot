import json
import sqlite3
import tempfile
import unittest
from datetime import datetime
from pathlib import Path
from unittest.mock import patch

import bot
import settings


class Checks(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        (self.root / "inbox").mkdir()
        self.feed = self.root / "inbox" / "router.json"
        self.config = dict(inventory=[dict(id="router", kind="network")],
                           skills=bot.read("config/skills.json"),
                           hour=8, weekday=0, timezone=bot.ZONE.key,
                           mail={"to":"","from":"","user":"","host":"","port":587,"password":""})
        self.now = int(datetime(2026,12,14,8,tzinfo=bot.ZONE).timestamp())
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)

    def check(self, feed):
        self.feed.write_text(json.dumps(feed))
        with patch.object(bot, "ROOT", self.root):
            return bot.evaluate(self.now, self.config)[1]

    def test_sources(self):
        data = dict(asset="router", time=self.now, metrics=dict(gateway_up=1, firewall_up=0, ids_alerts=True))
        results = {r["key"]:r["status"] for r in self.check(data)}
        self.assertEqual(results["gateway_up"], "Pass")
        self.assertEqual(results["firewall_up"], "Issue")
        self.assertEqual(results["ids_alerts"], "Unknown")
        for change in [dict(asset="other"),dict(time=self.now-1801),dict(time=self.now+1)]:
            self.assertTrue(all(r["status"]=="Unknown" for r in self.check(data | change)))

    def test_reporting(self):
        rows = self.check({})
        def report(t):
            return bot.digest(self.db,t,"",rows,self.config)
        self.assertIsNone(report(self.now-60))
        for row in rows:
            row["status"],row["value"]="Pass","0"
        self.assertIn("Daily",report(self.now)[1])
        self.db.execute("INSERT INTO sent VALUES (?,?)",("2026-12-14", self.now))
        self.assertIsNone(report(self.now+60))
        for i in range(2, 10080):
            self.db.execute("INSERT INTO samples SELECT ?,scope FROM samples ORDER BY rowid DESC LIMIT 1",(self.now+i*60,))
        self.assertIn("No issues found",report(self.now+604800)[2])
        self.assertIn("interrupted",report(self.now+605100)[2])

    def test_admin(self):
        with patch.object(settings,"FILE",self.root/"admin.json"),patch.object(settings,"load",return_value=self.config):
            settings.save(self.config,bot.evaluate)
            self.assertNotIn("password",settings.public()["mail"])
            self.config["mail"]["password"] = ""
            with self.assertRaises(ValueError):
                settings.save(self.config | dict(inventory=self.config["inventory"]*2),bot.evaluate)


if __name__ == "__main__":
    unittest.main()
