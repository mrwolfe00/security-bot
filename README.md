# Alex | Trusted Solutions security bot

Alex is a single-admin, local Docker app. She summarizes configured telemetry using deterministic rules. Her portrait is synthetic. The container runs [Kokoro](https://github.com/thewh1teagle/kokoro-onnx) speech synthesis and [Vosk](https://alphacephei.com/vosk/models) English recognition locally. Building the image downloads the models. No cloud speech account is required. She cannot run commands from chat, change firewall rules or replace incident response.

## Run

From PowerShell with Docker Desktop running, use `.\start.ps1`. Open http://127.0.0.1:8787 and sign in as **admin** with the generated password in `private/password`. Keep this file private. To rotate, replace the file with a long random ASCII value (minimum 20 characters). Keep the binding on loopback. The dashboard uses Basic authentication over local HTTP. Do not publish it through a proxy or shared network. Anyone with access to this login can change all settings and see the inventory. Protect the project folder, Docker daemon, volume and backups accordingly.

Choose **Call view** for a larger portrait. Click **Talk**, grant microphone access in the browser, then click **Finish** after your question. Listening stops after 15 seconds. Audio goes to the local container for transcription. The app does not store microphone recordings. It keeps up to 12 synthesized replies in memory. The WebGL portrait animates her head, eyes, cheeks and jaw in response to speech. A still portrait is used when WebGL is unavailable. Audio drives the movement without exact phoneme alignment.

## Conference Meeting

Choose **Conference Meeting** next to Admin for speaker or gallery view. Talk or type a question. Try “What’s our biggest business risk?” or “Can we recover from an outage?” Responses use configured rules and current telemetry. Alex is the only active specialist. Finance, marketing and sales are listed as planned. There is no connection to company financial or sales records.

The camera is optional and only feeds local self-view. The microphone runs for one question at a time. Leave or press Escape to stop media and clear the meeting transcript. Typed questions and quick prompts also work without microphone access.

Use **Admin** to select and preview a voice, set the recipient and SMTP relay, edit sources and update rules. The sound switch and voice selection apply to this browser. Ask “How is it going today?”, “How are the firewalls?”, “What about backups?” or include an asset ID. A status describes the latest evaluation. Ask for the checklist to see every configured skill.

## Connect the data

A fresh checkout starts with no inventory. Under Admin add one source per machine, plus the feeds you operate. Match every ID to the filename. Valid IDs contain 1–64 letters, numbers, underscores or hyphens. Save, then export inventory for the Tailscale collector. Repeat the export when addresses or machines change.

Use existing trusted management tools to run collectors locally every 5–10 minutes and transfer just their output to the Docker host's **inbox** folder. Each source must only be able to replace its own file. Stage temporary files and rename them atomically. The app trusts whoever can write the files. Never grant an endpoint access to the whole project. No remote credentials, scanner or automatic deployment are included.

| Source type | Collection and checks |
| --- | --- |
| linux | On each Linux machine run `python3 collect-linux.py example-linux > example-linux.json`. Checks the Tailscale daemon, IPv4 default route, UFW or firewalld, SSH and sudo failures, UID 0 count, failed units, root disk and reboot flag. The journal queries require a privileged local job. Verify journal coverage and the distro's reboot flag behavior before relying on zeros. Other firewall backends need a matching metric provider. |
| server | On the Windows endpoint run `.\collect-windows.ps1 -Asset example-win -Destination C:\ApprovedExports` with an existing destination. Ensure access to Defender, effective firewall settings, fixed drives and audited Security events 4625, 4728, 4732 and 4756. Confirm audit policy and retention first. |
| tailnet | On a trusted machine with the Tailscale CLI and inventory visibility, run `python3 collect-tailnet.py inventory.json /approved/exports`. Use ID **tailnet**. Compares visible IPv4 addresses and names, missing peers, extra peers and offline state. Only devices visible from that member can be checked. A peer being online says nothing about its firewall or endpoint health. |
| network | Have your firewall, network monitoring or SIEM exporter supply gateway and firewall health, unapproved changes, overdue exceptions, unknown devices, traffic anomalies, IDS, VPN and DNS alerts. Use separate IDs for additional sites. |
| identity | Export privileged MFA gaps and risky sign-ins from the identity provider. |
| operations | Export backup age, restore test age, overdue critical patches and certificates expiring within 21 days. |

### Feed format

Write one UTF-8 JSON file per ID under `inbox`, e.g. `perimeter.json`. Replace the example timestamp with the actual collection time in Unix seconds. Use measured values only. Leave unavailable metrics out. For counts use current open findings or a consistent window longer than your collection interval.

```json
{
  "asset": "perimeter",
  "time": 1700000000,
  "metrics": {
    "gateway_up": 1,
    "firewall_up": 1,
    "unapproved_changes": 0,
    "unknown_devices": 0,
    "traffic_anomalies": 0,
    "ids_alerts": 0,
    "vpn_anomalies": 0,
    "dns_alerts": 0,
    "policy_gaps": 0
  }
}
```

Alex evaluates every minute. Missing, invalid, future or older-than-30-minute data becomes Unknown. These states count as reportable problems. For a new check, copy a rule under Admin → Skills and thresholds. Set the source type, unique metric key, title, role, expected comparison, numeric limit and response action. Supply the corresponding nonnegative metric in the feed. Comparisons define a **pass**. Review thresholds against normal activity. The initial [rules](config/skills.json) and ignored inventory file seed the first configuration. After saving, Admin uses the Docker volume instead.

## Reports and maintenance

Set the sender, recipient and an approved STARTTLS SMTP relay in Admin. Use a send-only account if authentication is required. The password stays in the local settings file inside the Docker volume in plaintext with restricted file mode. Clearing the username and password removes saved credentials. Leave the host empty to disable sending. Saving valid settings can trigger the first delivery immediately after the scheduled hour.

Default delivery starts at 8 AM Indianapolis time. At most one successful report per local day. Daily reports cover observed issues since the last delivery, including resolved events within seven days of retained history. On Mondays a quiet period gets a weekly summary listing checks. A clean week requires seven days of recorded coverage. Delivery errors appear on Overview and retry on subsequent cycles. A stopped or sleeping Docker host cannot send mail. Keep the host running and monitor its uptime independently.

Run `docker compose ps` for health and `docker compose exec -T -e TMPDIR=/data sentinel python -m unittest -v` for isolated tests. Stop with `docker compose down`, preserving the history volume. Set BOT_SUBNET before startup if the default Docker range conflicts with local routing.
