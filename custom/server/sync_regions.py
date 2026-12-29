#!/usr/bin/env python3
"""Sync Arman main-instance settings/accounts to per-region instances.

Risk-reduction design (2026-12-30):
- Main instance is panel + locations source only: proxy/dashboard bind
  127.0.0.1, country pinned to SG (no REC), routing/WARP-other-ports/
  system-proxy/TUN forced off so panel mis-edits cannot break or
  misalign subscription nodes. Enforcement reverts those fields.
- Every sync (5 min) propagates main settings + account set to the 32
  region instances (except listen/country/dashboard/idle_sleep), so
  panel changes (proxy credentials, transport, DNS, upstream proxy,
  added accounts) actually reach subscription nodes. Changed instances
  are restarted one by one (staggered), files written while stopped.
- OAuth credentials: newest obtained_at across main+instances wins and
  is propagated, so one refresher updates everyone instead of 33
  instances racing the same refresh token.
- selection.json is preserved (official failover choice) unless missing
  or country mismatch; servers.json copied only when changed.
- Locations from panel /api/locations (excl. REC), fallback to local
  servers.json if panel login fails (e.g. dashboard password changed).
"""
import copy, fcntl, hashlib, http.cookiejar, json, os, pathlib, pwd
import shutil, subprocess, sys, time, urllib.request

BASE = pathlib.Path("/opt/arman-panel")
INST = BASE / "instances"
MAIN = pathlib.Path("/opt/arman-vpn/user-data")
STATE_F = BASE / "regions-state.json"
REGIONS_F = BASE / "regions.json"
RESERVED = {10810, 10820, 18080}
MAIN_COUNTRY = "SG"
REGION_IDLE_SLEEP = "15m0s"

def load_json(p, default=None):
    try:
        return json.loads(pathlib.Path(p).read_text())
    except Exception:
        return default

def atomic_write(p, text, mode=0o600):
    p = pathlib.Path(p)
    tmp = p.with_suffix(p.suffix + ".tmp")
    tmp.write_text(text)
    os.chmod(tmp, mode)
    tmp.replace(p)

def sha(p):
    try:
        return hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()
    except Exception:
        return None

def fetch_locations_api():
    kv = {}
    for line in pathlib.Path("/root/arman-credentials.txt").read_text().splitlines():
        if ":" in line:
            k, v = line.split(":", 1)
            kv[k.strip()] = v.strip()
    cj = http.cookiejar.CookieJar()
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
    def req(path, data=None):
        r = urllib.request.Request(
            "http://127.0.0.1:10820" + path,
            data=json.dumps(data).encode() if data is not None else None,
            headers={"Content-Type": "application/json"})
        with op.open(r, timeout=20) as resp:
            return json.loads(resp.read().decode())
    req("/api/session", {"username": kv["panel username"],
                         "password": kv["panel password"]})
    data = req("/api/locations")
    out, seen = [], set()
    for loc in data.get("locations") or []:
        cc = str(loc.get("code") or "").upper()
        if cc == "REC" or loc.get("recommended"):
            continue
        if len(cc) != 2 or not cc.isalpha() or cc in seen:
            continue
        seen.add(cc)
        out.append({"cc": cc, "name": loc.get("name") or cc,
                    "city": loc.get("city") or "",
                    "server": loc.get("server") or ""})
    if len(out) < 8:
        raise ValueError(f"locations too few: {len(out)}")
    return out

def fetch_locations_fallback():
    d = load_json(MAIN / "servers.json", {}) or {}
    out, seen = [], set()
    for c in d.get("countries") or []:
        cc = str(c.get("code") or "").upper()
        if cc == "REC" or len(cc) != 2 or cc in seen:
            continue
        picked = None
        for city in c.get("cities") or []:
            for s in city.get("servers") or []:
                if not s.get("quarantined"):
                    picked = (city, s)
                    break
            if picked:
                break
        if not picked:
            continue  # all servers quarantined (e.g. MY): core hides it
        city, s = picked
        seen.add(cc)
        out.append({"cc": cc, "name": c.get("name") or cc,
                    "city": city.get("name") or "",
                    "server": f"{s['hostname']}:{s.get('port', 2499)}"})
    if len(out) < 8:
        raise SystemExit(f"fallback locations too few: {len(out)}")
    return out

def fetch_locations():
    try:
        return fetch_locations_api(), "api"
    except Exception as e:
        print(f"locations api failed ({e}); using servers.json fallback")
        return fetch_locations_fallback(), "fallback"

def harden(cfg):
    """Force off features that must never affect subscription nodes."""
    r = cfg.setdefault("routing", {})
    r["enabled"] = False
    r["warp_other_ports"] = False
    r["warp_services"] = []
    r["warp"] = []
    r["direct"] = []
    r["block"] = []
    r["proxy"] = None
    cfg.setdefault("system_proxy", {})["mode"] = "clear"
    cfg.setdefault("tun", {})["programs"] = []
    return cfg

def desired_main_cfg(cfg):
    cfg = harden(copy.deepcopy(cfg))
    cfg["proxy"]["listen"] = "127.0.0.1:10810"
    if not cfg["proxy"].get("country"):
        cfg["proxy"]["country"] = MAIN_COUNTRY
    cfg["proxy"]["server"] = ""
    cfg["dashboard"]["enabled"] = True
    cfg["dashboard"]["listen"] = "127.0.0.1:10820"
    return cfg

def desired_region_cfg(main_cfg, cc, ports):
    cfg = harden(copy.deepcopy(main_cfg))
    cfg["proxy"]["listen"] = f"127.0.0.1:{ports['socks']}"
    cfg["proxy"]["country"] = cc
    cfg["proxy"]["server"] = ""
    cfg["proxy"]["idle_sleep"] = REGION_IDLE_SLEEP
    cfg["dashboard"]["enabled"] = False
    cfg["dashboard"]["listen"] = f"127.0.0.1:{ports['dash']}"
    return cfg

def seed_state():
    state = load_json(STATE_F, {}) or {}
    sb = load_json(BASE / "sing-box.json", {}) or {}
    ws_ports = {}
    for ib in sb.get("inbounds") or []:
        tag = ib.get("tag") or ""
        if tag.startswith("in-"):
            ws_ports[tag[3:].upper()] = ib.get("listen_port")
    for d in sorted(INST.iterdir()) if INST.exists() else []:
        cc = d.name.upper()
        cfg = load_json(d / "user-data/config.json", {}) or {}
        try:
            socks = int(str(cfg["proxy"]["listen"]).rsplit(":", 1)[1])
        except Exception:
            continue
        try:
            dash = int(str(cfg["dashboard"]["listen"]).rsplit(":", 1)[1])
        except Exception:
            dash = socks + 20
        state.setdefault(cc, {"socks": socks, "ws": ws_ports.get(cc),
                              "dash": dash})
    return state

def alloc_ports(locations, state):
    socks_taken = {v["socks"] for v in state.values() if v.get("socks")}
    for e in state.values():
        if e.get("socks") in RESERVED:
            socks_taken.discard(e["socks"])
            e["socks"] = None
    for e in state.values():
        if e.get("dash") in RESERVED or e.get("dash") in socks_taken:
            e["dash"] = None
    used_socks = {v["socks"] for v in state.values() if v.get("socks")} | RESERVED
    used_ws = {v["ws"] for v in state.values() if v.get("ws")} | RESERVED
    used_dash = ({v["dash"] for v in state.values() if v.get("dash")}
                 | RESERVED | used_socks)
    def alloc(used, start):
        p = start
        while p in used:
            p += 1
        used.add(p)
        return p
    for loc in locations:
        e = state.setdefault(loc["cc"], {})
        if not e.get("socks"):
            e["socks"] = alloc(used_socks, 10911)
        if not e.get("ws"):
            e["ws"] = alloc(used_ws, 18081)
        if not e.get("dash"):
            e["dash"] = alloc(used_dash, 10931)
    return state

def chown_tree(root):
    uid = pwd.getpwnam("arman-vpn").pw_uid
    gid = pwd.getpwnam("arman-vpn").pw_gid
    for r, dirs, files in os.walk(root):
        os.chown(r, uid, gid)
        os.chmod(r, 0o700)
        for f in files:
            p = os.path.join(r, f)
            os.chown(p, uid, gid)
            os.chmod(p, 0o600)

def newest_credentials(account_ids, region_ccs):
    """account_id -> (obtained_at, source_path) of freshest credentials."""
    best = {}
    roots = [MAIN] + [INST / cc.lower() / "user-data" for cc in region_ccs]
    for aid in account_ids:
        for root in roots:
            p = root / "accounts" / aid / "credentials.json"
            d = load_json(p)
            if not d:
                continue
            obtained = str(d.get("obtained_at") or "")
            if aid not in best or obtained > best[aid][0]:
                best[aid] = (obtained, p)
    return best

def instance_needs(loc, ports, main_cfg, best_creds, main_account_ids):
    """Return list of pending ops for one region instance (no writes)."""
    cc = loc["cc"]
    dest = INST / cc.lower() / "user-data"
    ops = []
    if not (dest / "config.json").exists():
        ops.append(("provision", None))
        return ops
    want = desired_region_cfg(main_cfg, cc, ports)
    have = load_json(dest / "config.json")
    if have != want:
        ops.append(("config", want))
    sel = load_json(dest / "selection.json")
    if (not sel or sel.get("country_code") != cc
            or not sel.get("addr")):
        ops.append(("selection", {
            "addr": loc["server"], "country_name": loc["name"],
            "country_code": cc, "city_name": loc["city"],
            "city_code": ""}))
    if sha(MAIN / "servers.json") != sha(dest / "servers.json"):
        ops.append(("servers", None))
    main_state = load_json(MAIN / "state.json")
    if main_state and load_json(dest / "state.json") != main_state:
        ops.append(("state", main_state))
    for aid in main_account_ids:
        src_dir = MAIN / "accounts" / aid
        dst_dir = dest / "accounts" / aid
        if not dst_dir.exists():
            ops.append(("account_new", aid))
            continue
        if aid in best_creds:
            obtained, src = best_creds[aid]
            cur = load_json(dst_dir / "credentials.json") or {}
            if str(cur.get("obtained_at") or "") < obtained:
                ops.append(("credentials", (aid, str(src))))
    if sha(dest / "dashboard.key") == sha(MAIN / "dashboard.key"):
        ops.append(("rotate_dashboard_key", None))
    return ops

def apply_ops(loc, ports, main_cfg, ops):
    cc = loc["cc"]
    dest = INST / cc.lower() / "user-data"
    for kind, payload in ops:
        if kind == "provision":
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copytree(
                MAIN, dest,
                ignore=shutil.ignore_patterns(
                    "logs", "status.json", "usage.json",
                    "guardian-route.json", "dashboard.key",
                    "local-api.token"))
            atomic_write(dest / "config.json", json.dumps(
                desired_region_cfg(main_cfg, cc, ports), indent=2))
            atomic_write(dest / "selection.json", json.dumps({
                "addr": loc["server"], "country_name": loc["name"],
                "country_code": cc, "city_name": loc["city"],
                "city_code": ""}, indent=2))
        elif kind == "config":
            atomic_write(dest / "config.json",
                         json.dumps(payload, indent=2))
        elif kind == "selection":
            atomic_write(dest / "selection.json",
                         json.dumps(payload, indent=2))
        elif kind == "servers":
            shutil.copyfile(MAIN / "servers.json", dest / "servers.json")
        elif kind == "state":
            atomic_write(dest / "state.json", json.dumps(payload, indent=2))
        elif kind == "account_new":
            shutil.copytree(MAIN / "accounts" / payload,
                            dest / "accounts" / payload)
        elif kind == "credentials":
            aid, src = payload
            shutil.copyfile(src, dest / "accounts" / aid / "credentials.json")
        elif kind == "rotate_dashboard_key":
            (dest / "dashboard.key").unlink(missing_ok=True)
    chown_tree(INST / cc.lower())

# Ops that require the instance stopped while writing.
RESTART_OPS = {"provision", "config", "selection", "state",
               "account_new", "credentials", "rotate_dashboard_key"}

def gen_singbox(locations, state, main_cfg):
    sec = load_json(BASE / "secrets.json")
    inbounds, outbounds, rules = [], [{"type": "direct", "tag": "direct"}], []
    for loc in locations:
        cc = loc["cc"]
        p = state[cc]
        inbounds.append({
            "type": "vless", "tag": "in-" + cc.lower(),
            "listen": "127.0.0.1", "listen_port": p["ws"],
            "users": [{"uuid": sec["uuid"], "flow": ""}],
            "transport": {"type": "ws",
                          "path": "/ws/" + cc.lower() + "-" + sec["path_secret"],
                          "headers": {"Host": sec["host"]}}})
        outbounds.append({
            "type": "socks", "tag": "out-" + cc.lower(),
            "server": "127.0.0.1", "server_port": p["socks"],
            "username": main_cfg["proxy"].get("username", ""),
            "password": main_cfg["proxy"].get("password", "")})
        rules.append({"inbound": ["in-" + cc.lower()],
                      "outbound": "out-" + cc.lower()})
    cfg = {"log": {"level": "warn"}, "inbounds": inbounds,
           "outbounds": outbounds,
           "route": {"rules": rules, "final": "direct"}}
    text = json.dumps(cfg, indent=2)
    old = (BASE / "sing-box.json").read_text() \
        if (BASE / "sing-box.json").exists() else ""
    if text != old:
        atomic_write(BASE / "sing-box.json", text)
        subprocess.run(["/usr/local/bin/sing-box", "check", "-c",
                        str(BASE / "sing-box.json")], check=True)
        subprocess.run(["systemctl", "restart", "sing-box-arman"],
                       check=True)
        return True
    return False

def unit_active(unit):
    return subprocess.run(["systemctl", "is-active", "--quiet", unit],
                          check=False).returncode == 0

def main():
    lock = open("/run/arman-region-sync.lock", "w")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        print("another sync running; skip")
        return
    locations, source = fetch_locations()
    region_ccs = [l["cc"] for l in locations]
    state = alloc_ports(locations, seed_state())

    # --- main instance hardening / anti-mis-edit enforcement ---
    main_have = load_json(MAIN / "config.json")
    main_want = desired_main_cfg(main_have)
    main_sel = load_json(MAIN / "selection.json")
    sel_want = None
    if not main_sel or main_sel.get("country_code") != main_want["proxy"]["country"]:
        loc = next((l for l in locations
                    if l["cc"] == main_want["proxy"]["country"]), None)
        if loc:
            sel_want = {"addr": loc["server"],
                        "country_name": loc["name"],
                        "country_code": loc["cc"],
                        "city_name": loc["city"], "city_code": ""}
    main_account_ids = sorted(
        d.name for d in (MAIN / "accounts").iterdir() if d.is_dir()) \
        if (MAIN / "accounts").exists() else []
    best_creds = newest_credentials(main_account_ids, region_ccs)
    main_cred_ops = []
    for aid, (obtained, src) in best_creds.items():
        cur = load_json(MAIN / "accounts" / aid / "credentials.json") or {}
        if str(cur.get("obtained_at") or "") < obtained:
            main_cred_ops.append((aid, src))
    if main_have != main_want or sel_want or main_cred_ops:
        subprocess.run(["systemctl", "stop", "arman-vpn"], check=False)
        if main_have != main_want:
            atomic_write(MAIN / "config.json",
                         json.dumps(main_want, indent=2))
        if sel_want:
            atomic_write(MAIN / "selection.json",
                         json.dumps(sel_want, indent=2))
        for aid, src in main_cred_ops:
            shutil.copyfile(
                src, MAIN / "accounts" / aid / "credentials.json")
        chown_tree(MAIN)
        subprocess.run(["systemctl", "start", "arman-vpn"], check=True)
        print("main enforced/restarted:"
              f" cfg={main_have != main_want} sel={bool(sel_want)}"
              f" creds={[a for a, _ in main_cred_ops]}")
    main_cfg = main_want

    # --- region instances: sync settings/accounts, staggered restart ---
    changed = []
    for loc in locations:
        cc = loc["cc"]
        ops = instance_needs(loc, state[cc], main_cfg, best_creds,
                             main_account_ids)
        unit = f"arman-region@{cc.lower()}"
        if not ops:
            if not unit_active(unit):
                subprocess.run(["systemctl", "enable", "--now", unit],
                               check=False, capture_output=True)
                changed.append(cc + "(started)")
            continue
        need_restart = any(k in RESTART_OPS for k, _ in ops)
        if need_restart and unit_active(unit):
            subprocess.run(["systemctl", "stop", unit], check=False)
        apply_ops(loc, state[cc], main_cfg, ops)
        subprocess.run(["systemctl", "enable", unit],
                       check=False, capture_output=True)
        subprocess.run(["systemctl", "start", unit], check=False)
        changed.append(cc + "(" + ",".join(k for k, _ in ops) + ")")
        time.sleep(1.5)  # stagger: never restart regions in a burst

    # stop regions no longer offered
    current = set(region_ccs)
    for cc in list(state.keys()):
        if cc not in current:
            subprocess.run(
                ["systemctl", "disable", "--now",
                 f"arman-region@{cc.lower()}"],
                check=False, capture_output=True)

    singbox_restarted = gen_singbox(locations, state, main_cfg)
    atomic_write(STATE_F, json.dumps(state, indent=2))
    atomic_write(REGIONS_F, json.dumps(
        [{"cc": l["cc"], "name": l["name"], "city": l["city"]}
         for l in locations], ensure_ascii=False), 0o644)
    print(f"regions={len(locations)} source={source} "
          f"changed={changed} singbox_restarted={singbox_restarted}")

if __name__ == "__main__":
    main()
