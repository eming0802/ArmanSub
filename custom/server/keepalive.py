#!/usr/bin/env python3
"""Keepalive/wake for per-region arman instances (idle_sleep=15m).
Every 10 min: one tiny request through each region SOCKS, verify exit country.
On failure: restart that region unit once and retest."""
import json, pathlib, subprocess, concurrent.futures, time
BASE = pathlib.Path("/opt/arman-panel")
state = json.loads((BASE/"regions-state.json").read_text())
regions = json.loads((BASE/"regions.json").read_text())
orig = json.loads(pathlib.Path("/opt/arman-vpn/user-data/config.json").read_text())
user = orig["proxy"].get("username",""); pw = orig["proxy"].get("password","")

def probe(cc):
    port = state[cc]["socks"]
    auth = f"{user}:{pw}@" if user else ""
    for attempt in range(2):
        r = subprocess.run(["curl","-s","--max-time","25","-x",
                            f"socks5h://{auth}127.0.0.1:{port}",
                            "https://www.cloudflare.com/cdn-cgi/trace"],
                           capture_output=True, text=True)
        loc = ""
        for line in r.stdout.splitlines():
            if line.startswith("loc="): loc = line[4:]
        if loc == cc:
            return cc, True, loc
        if attempt == 0:
            time.sleep(3)
    return cc, False, loc

def main():
    ccs = [r["cc"] for r in regions if r["cc"] in state]
    with concurrent.futures.ThreadPoolExecutor(8) as ex:
        results = list(ex.map(probe, ccs))
    failed = [cc for cc, ok, _ in results if not ok]
    healed = []
    if failed:
        subprocess.run(["systemctl","restart"]+[f"arman-region@{cc.lower()}" for cc in failed],
                       check=False)
        time.sleep(5)
        with concurrent.futures.ThreadPoolExecutor(8) as ex:
            retry = list(ex.map(probe, failed))
        healed = [cc for cc, ok, _ in retry if ok]
        failed = [cc for cc, ok, _ in retry if not ok]
    ok_count = len(ccs) - len(failed)
    summary = {"ts": int(time.time()), "ok": ok_count, "total": len(ccs),
               "healed": healed, "failed": failed}
    (BASE/"keepalive-last.json").write_text(json.dumps(summary))
    print(f"keepalive {ok_count}/{len(ccs)} healed={healed} failed={failed}", flush=True)

if __name__ == "__main__":
    main()
