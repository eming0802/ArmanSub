#!/usr/bin/env python3
"""Auto-sync Arman regions from the core panel /api/locations (excl. REC).
Provisions per-region arman instances + sing-box inbounds, writes regions.json.
New regions appearing upstream are provisioned automatically; removed ones
are stopped and dropped from sing-box/regions list (data dir kept)."""
import json, pathlib, shutil, subprocess, sys, urllib.request, http.cookiejar, os, pwd

BASE = pathlib.Path("/opt/arman-panel")
INST = BASE / "instances"
STATE_F = BASE / "regions-state.json"
REGIONS_F = BASE / "regions.json"

def load_json(p, default=None):
    try: return json.loads(pathlib.Path(p).read_text())
    except Exception: return default

def atomic_write(p, text, mode=0o600):
    p = pathlib.Path(p); tmp = p.with_suffix(p.suffix + ".tmp")
    tmp.write_text(text); os.chmod(tmp, mode); tmp.replace(p)

def fetch_locations():
    kv = {}
    for line in pathlib.Path("/root/arman-credentials.txt").read_text().splitlines():
        if ":" in line:
            k, v = line.split(":", 1); kv[k.strip()] = v.strip()
    cj = http.cookiejar.CookieJar()
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
    def req(path, data=None):
        r = urllib.request.Request("http://127.0.0.1:10820" + path,
            data=json.dumps(data).encode() if data is not None else None,
            headers={"Content-Type": "application/json"})
        with op.open(r, timeout=20) as resp:
            return json.loads(resp.read().decode())
    req("/api/session", {"username": kv["panel username"], "password": kv["panel password"]})
    data = req("/api/locations")
    out, seen = [], set()
    for loc in data.get("locations") or []:
        cc = str(loc.get("code") or "").upper()
        if cc == "REC" or loc.get("recommended"): continue
        if len(cc) != 2 or not cc.isalpha() or cc in seen: continue
        seen.add(cc)
        out.append({"cc": cc, "name": loc.get("name") or cc,
                    "city": loc.get("city") or "", "server": loc.get("server") or ""})
    if len(out) < 8:
        raise SystemExit(f"locations too few: {len(out)}")
    return out

def seed_state():
    state = load_json(STATE_F, {}) or {}
    # seed from existing instances + sing-box inbounds (first run)
    sb = load_json(BASE / "sing-box.json", {}) or {}
    ws_ports = {}
    for ib in sb.get("inbounds") or []:
        tag = ib.get("tag") or ""
        if tag.startswith("in-"): ws_ports[tag[3:].upper()] = ib.get("listen_port")
    for d in sorted(INST.iterdir()) if INST.exists() else []:
        cc = d.name.upper()
        cfg = load_json(d / "user-data/config.json", {}) or {}
        try: socks = int(str(cfg["proxy"]["listen"]).rsplit(":", 1)[1])
        except Exception: continue
        try: dash = int(str(cfg["dashboard"]["listen"]).rsplit(":", 1)[1])
        except Exception: dash = socks + 20
        state.setdefault(cc, {"socks": socks, "ws": ws_ports.get(cc), "dash": dash})
    return state

def provision(loc, ports):
    cc = loc["cc"].lower()
    dest = INST / cc / "user-data"
    if not (dest / "config.json").exists():
        # template: any existing instance (same account), else main user-data
        tmpl = None
        for d in sorted(INST.iterdir()):
            if (d / "user-data/config.json").exists() and d.name != cc:
                tmpl = d / "user-data"; break
        if tmpl is None: tmpl = pathlib.Path("/opt/arman-vpn/user-data")
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copytree(tmpl, dest, ignore=shutil.ignore_patterns("logs", "status.json"))
    cfg = load_json(dest / "config.json")
    old_listen = cfg["proxy"].get("listen"); old_country = cfg["proxy"].get("country")
    cfg["proxy"]["listen"] = f"127.0.0.1:{ports['socks']}"
    cfg["proxy"]["country"] = loc["cc"]
    cfg["proxy"]["server"] = ""
    cfg["dashboard"]["enabled"] = False
    cfg["dashboard"]["listen"] = f"127.0.0.1:{ports['dash']}"
    atomic_write(dest / "config.json", json.dumps(cfg, indent=2))
    sel = {"addr": loc["server"], "country_name": loc["name"], "country_code": loc["cc"],
           "city_name": loc["city"], "city_code": ""}
    atomic_write(dest / "selection.json", json.dumps(sel, indent=2))
    main_servers = pathlib.Path("/opt/arman-vpn/user-data/servers.json")
    if main_servers.exists():
        shutil.copyfile(main_servers, dest / "servers.json")
    uid = pwd.getpwnam("arman-vpn").pw_uid; gid = pwd.getpwnam("arman-vpn").pw_gid
    for root, dirs, files in os.walk(INST / cc):
        os.chown(root, uid, gid); os.chmod(root, 0o700)
        for f in files:
            p = os.path.join(root, f); os.chown(p, uid, gid); os.chmod(p, 0o600)
    return old_listen != cfg["proxy"]["listen"] or old_country != loc["cc"]

def gen_singbox(locations, state):
    sec = load_json(BASE / "secrets.json")
    orig = load_json("/opt/arman-vpn/user-data/config.json")
    inbounds, outbounds, rules = [], [{"type": "direct", "tag": "direct"}], []
    for loc in locations:
        cc = loc["cc"]; p = state[cc]
        inbounds.append({"type": "vless", "tag": "in-" + cc.lower(), "listen": "127.0.0.1",
            "listen_port": p["ws"],
            "users": [{"uuid": sec["uuid"], "flow": ""}],
            "transport": {"type": "ws", "path": "/ws/" + cc.lower() + "-" + sec["path_secret"],
                          "headers": {"Host": sec["host"]}}})
        outbounds.append({"type": "socks", "tag": "out-" + cc.lower(), "server": "127.0.0.1",
            "server_port": p["socks"],
            "username": orig["proxy"].get("username", ""), "password": orig["proxy"].get("password", "")})
        rules.append({"inbound": ["in-" + cc.lower()], "outbound": "out-" + cc.lower()})
    cfg = {"log": {"level": "warn"}, "inbounds": inbounds, "outbounds": outbounds,
           "route": {"rules": rules, "final": "direct"}}
    text = json.dumps(cfg, indent=2)
    old = (BASE / "sing-box.json").read_text() if (BASE / "sing-box.json").exists() else ""
    if text != old:
        atomic_write(BASE / "sing-box.json", text)
        subprocess.run(["/usr/local/bin/sing-box", "check", "-c", str(BASE / "sing-box.json")], check=True)
        subprocess.run(["systemctl", "restart", "sing-box-arman"], check=True)
        return True
    return False

def main():
    locations = fetch_locations()
    state = seed_state()
    RESERVED = {10810, 10820, 18080}
    # repair collisions (e.g. socks on main dashboard port, dash overlapping socks)
    socks_taken = {v["socks"] for v in state.values() if v.get("socks")}
    for cc, e in state.items():
        if e.get("socks") in RESERVED:
            socks_taken.discard(e["socks"]); e["socks"] = None
    for cc, e in state.items():
        if e.get("dash") in RESERVED or e.get("dash") in socks_taken:
            e["dash"] = None
    used_socks = {v["socks"] for v in state.values() if v.get("socks")} | RESERVED
    used_ws = {v["ws"] for v in state.values() if v.get("ws")} | RESERVED
    used_dash = {v["dash"] for v in state.values() if v.get("dash")} | RESERVED | used_socks
    def alloc(used, start):
        p = start
        while p in used: p += 1
        used.add(p); return p
    for loc in locations:
        cc = loc["cc"]
        e = state.setdefault(cc, {})
        if not e.get("socks"): e["socks"] = alloc(used_socks, 10911)
        if not e.get("ws"): e["ws"] = alloc(used_ws, 18081)
        if not e.get("dash"): e["dash"] = alloc(used_dash, 10931)
    # provision + start current regions
    changed_units = []
    for loc in locations:
        if provision(loc, state[loc["cc"]]):
            changed_units.append(f"arman-region@{loc['cc'].lower()}")
    units = [f"arman-region@{loc['cc'].lower()}" for loc in locations]
    subprocess.run(["systemctl", "enable"] + units, check=False, capture_output=True)
    subprocess.run(["systemctl", "start"] + units, check=False)
    if changed_units:
        subprocess.run(["systemctl", "restart"] + changed_units, check=False)
        print("restarted (config change):", ",".join(changed_units))
    # stop regions no longer offered
    current = {loc["cc"] for loc in locations}
    for cc in list(state.keys()):
        if cc not in current:
            subprocess.run(["systemctl", "disable", "--now", f"arman-region@{cc.lower()}"],
                           check=False, capture_output=True)
    changed = gen_singbox(locations, state)
    atomic_write(STATE_F, json.dumps(state, indent=2))
    atomic_write(REGIONS_F, json.dumps(
        [{"cc": l["cc"], "name": l["name"], "city": l["city"]} for l in locations],
        ensure_ascii=False), 0o644)
    print(f"regions={len(locations)} singbox_restarted={changed} "
          f"ccs={','.join(l['cc'] for l in locations)}")

if __name__ == "__main__":
    main()
