#!/usr/bin/env python3
"""Low-risk health probe for per-region arman instances.

Old design probed all 32 regions concurrently every 10 min, keeping
every instance permanently awake (idle_sleep=15m never triggered) and
bursting Guardian/ProxyPass activity from one account.

New design: one serial pass every 30 min, regions shuffled per slot,
~20s spacing between probes. Cold regions sleep between passes and
wake on probe (same wake path a user connection takes). Failures are
retried once; restarts are capped and staggered, and a mass failure
(>8, likely account/upstream) triggers a circuit breaker instead of
restarting everything into the same problem.
"""
import hashlib, json, pathlib, random, subprocess, time

BASE = pathlib.Path("/opt/arman-panel")
SPACING_SEC = 20
MAX_RESTARTS = 3
CIRCUIT_BREAKER_FAILS = 8

state = json.loads((BASE / "regions-state.json").read_text())
regions = json.loads((BASE / "regions.json").read_text())
orig = json.loads(pathlib.Path("/opt/arman-vpn/user-data/config.json")
                  .read_text())
user = orig["proxy"].get("username", "")
pw = orig["proxy"].get("password", "")

def probe(cc):
    port = state[cc]["socks"]
    auth = f"{user}:{pw}@" if user else ""
    for attempt in range(2):
        r = subprocess.run(
            ["curl", "-s", "--max-time", "25", "-x",
             f"socks5h://{auth}127.0.0.1:{port}",
             "https://www.cloudflare.com/cdn-cgi/trace"],
            capture_output=True, text=True)
        loc = ""
        for line in r.stdout.splitlines():
            if line.startswith("loc="):
                loc = line[4:]
        if loc == cc:
            return True, loc
        if attempt == 0:
            time.sleep(8)
    return False, loc

def main():
    ccs = [r["cc"] for r in regions if r["cc"] in state]
    slot = int(time.time()) // 1800
    seed = int(hashlib.sha256(str(slot).encode()).hexdigest()[:8], 16)
    random.Random(seed).shuffle(ccs)
    failed = []
    for i, cc in enumerate(ccs):
        ok, _loc = probe(cc)
        if not ok:
            failed.append(cc)
        if i + 1 < len(ccs):
            time.sleep(SPACING_SEC)
    healed, circuit_open = [], False
    if len(failed) > CIRCUIT_BREAKER_FAILS:
        circuit_open = True
        print(f"circuit breaker: {len(failed)} failed, no restarts",
              flush=True)
    else:
        for cc in failed[:MAX_RESTARTS]:
            subprocess.run(["systemctl", "restart",
                            f"arman-region@{cc.lower()}"], check=False)
            time.sleep(6)
            ok, _loc = probe(cc)
            if ok:
                healed.append(cc)
            time.sleep(SPACING_SEC)
        failed = [cc for cc in failed if cc not in healed]
    summary = {"ts": int(time.time()), "ok": len(ccs) - len(failed),
               "total": len(ccs), "healed": healed, "failed": failed,
               "circuit_open": circuit_open, "mode": "serial-30m"}
    (BASE / "keepalive-last.json").write_text(json.dumps(summary))
    print(f"keepalive {summary['ok']}/{len(ccs)} healed={healed} "
          f"failed={failed} circuit_open={circuit_open}", flush=True)

if __name__ == "__main__":
    main()
