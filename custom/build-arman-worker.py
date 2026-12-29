import json, pathlib
H = pathlib.Path.home() / "workspace/goals/solare/hidden_files"
base = (H / "arman-i18n-worker.js").read_text()
import re as _re
_i18n = (H / "arman-i18n-zh.js").read_text()
base = _re.sub(r'const I18N = ".*?";\n', lambda m: "const I18N = " + json.dumps(_i18n) + ";\n", base, count=1, flags=_re.S)
subjs = (H / "arman-sub.js").read_text()
subcss = (H / "arman-sub.css").read_text()
sec = json.loads((H / "arman-secrets.json").read_text())
cfg = {"host": "YOUR_DOMAIN", "uuid": sec["uuid"], "path_secret": sec["path_secret"],
       "token": sec["sub_token"]}
extra = "\nconst SUB_JS = " + json.dumps(subjs) + ";\nconst SUB_CSS = " + json.dumps(subcss) + ";\nconst SUB_CFG = " + json.dumps(cfg, ensure_ascii=False) + ";\n" + r'''

let regionsCache = null;
function flagOf(cc) {
  return String.fromCodePoint(...[...cc].map(c => 0x1F1E6 + c.charCodeAt(0) - 65));
}
const zhNames = new Intl.DisplayNames(["zh-Hans"], {type: "region"});
function mapRegions(list) {
  const out = [], seen = new Set();
  for (const r of list || []) {
    const cc = String(r.cc || r.code || "").toUpperCase();
    if (cc === "REC" || r.recommended || !/^[A-Z]{2}$/.test(cc) || seen.has(cc)) continue;
    seen.add(cc);
    let zh = cc;
    try { zh = zhNames.of(cc) || cc; } catch (e) {}
    out.push({cc, name: zh, name_en: r.name_en || r.name || cc, flag: flagOf(cc), city: r.city || ""});
  }
  return out;
}
async function getRegions(env) {
  if (regionsCache && regionsCache.exp > Date.now()) return regionsCache.list;
  try {
    const res = await fetch("https://" + SUB_CFG.host + "/app/regions.json",
      {headers: {"user-agent": "Mozilla/5.0"}, cf: {cacheTtl: 0}});
    if (res.ok) {
      const list = mapRegions(await res.json());
      if (list.length >= 8) {
        regionsCache = {list, exp: Date.now() + 300000};
        try {
          await env.SUB_DB.prepare("CREATE TABLE IF NOT EXISTS regions_cache (k TEXT PRIMARY KEY, v TEXT)").run();
          await env.SUB_DB.prepare("INSERT INTO regions_cache (k,v) VALUES ('regions',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v")
            .bind(JSON.stringify(list)).run();
        } catch (e) {}
        return list;
      }
    }
  } catch (e) {}
  // origin unreachable: last good list from D1 (not hardcoded)
  try {
    const row = await env.SUB_DB.prepare("SELECT v FROM regions_cache WHERE k='regions'").first();
    if (row && row.v) {
      const list = JSON.parse(row.v);
      if (list.length) { regionsCache = {list, exp: Date.now() + 60000}; return list; }
    }
  } catch (e) {}
  return regionsCache ? regionsCache.list : [];
}
function subNodeLink(r) {
  const q = new URLSearchParams({encryption:"none",security:"tls",sni:SUB_CFG.host,type:"ws",host:SUB_CFG.host,path:"/ws/"+r.cc.toLowerCase()+"-"+SUB_CFG.path_secret});
  return "vless://"+SUB_CFG.uuid+"@"+SUB_CFG.host+":443?"+q.toString()+"#"+encodeURIComponent(r.flag+" "+r.name+" Firefox");
}
function renderSub(regions, format, name) {
  const headers = {"cache-control":"no-store","profile-update-interval":"24",
    "content-disposition":"attachment; filename*=UTF-8''"+encodeURIComponent(name)};
  if (format === "clash") {
    const proxies = regions.map(r=>[
      '  - name: "'+r.flag+" "+r.name+' Firefox"',
      "    type: vless",
      "    server: "+SUB_CFG.host,
      "    port: 443",
      "    uuid: "+SUB_CFG.uuid,
      "    network: ws",
      "    tls: true",
      "    servername: "+SUB_CFG.host,
      "    ws-opts:",
      '      path: "/ws/'+r.cc.toLowerCase()+"-"+SUB_CFG.path_secret+'"',
      "      headers:",
      "        Host: "+SUB_CFG.host
    ].join("\n")).join("\n");
    const names = regions.map(r=>'      - "'+r.flag+" "+r.name+' Firefox"').join("\n");
    const yaml = "proxies:\n"+proxies+"\nproxy-groups:\n  - name: 节点选择\n    type: select\n    proxies:\n"+names+"\nrules:\n  - MATCH,节点选择\n";
    return new Response(yaml, {headers:{...headers,"content-type":"text/yaml; charset=utf-8"}});
  }
  if (format === "surge" || format === "loon" || format === "quanx") {
    const nm = r => r.flag + " " + r.name + " Firefox";
    const path = r => "/ws/" + r.cc.toLowerCase() + "-" + SUB_CFG.path_secret;
    let text;
    if (format === "surge") {
      text = "[Proxy]\n" + regions.map(r =>
        nm(r) + " = vless, " + SUB_CFG.host + ", 443, username=" + SUB_CFG.uuid +
        ", ws=true, ws-path=" + path(r) + ", ws-headers=Host:" + SUB_CFG.host +
        ", tls=true, sni=" + SUB_CFG.host + ", skip-cert-verify=false, udp-relay=true").join("\n") +
        "\n\n[Proxy Group]\n节点选择 = select, " + regions.map(nm).join(", ") +
        "\n\n[Rule]\nFINAL,节点选择\n";
    } else if (format === "loon") {
      text = "[Proxy]\n" + regions.map(r =>
        nm(r) + " = VLESS," + SUB_CFG.host + ",443,\"" + SUB_CFG.uuid +
        "\",transport=ws,path=" + path(r) + ",host=" + SUB_CFG.host +
        ",over-tls=true,tls-name=" + SUB_CFG.host + ",skip-cert-verify=false,udp=true").join("\n") +
        "\n\n[Proxy Group]\n节点选择 = select," + regions.map(nm).join(",") +
        "\n\n[Rule]\nFINAL,节点选择\n";
    } else {
      text = regions.map(r =>
        "vless=" + SUB_CFG.host + ":443, method=none, password=" + SUB_CFG.uuid +
        ", obfs=wss, obfs-host=" + SUB_CFG.host + ", obfs-uri=" + path(r) +
        ", tls13=true, fast-open=false, udp-relay=false, tag=" + nm(r)).join("\n") + "\n";
    }
    return new Response(text, {headers:{...headers,"content-type":"text/plain; charset=utf-8"}});
  }
  if (format === "singbox" || format === "singbox-new" || format === "singbox-old") {
    const outbounds = regions.map(r=>({type:"vless",tag:r.flag+" "+r.name+" Firefox",server:SUB_CFG.host,server_port:443,uuid:SUB_CFG.uuid,tls:{enabled:true,server_name:SUB_CFG.host,utls:{enabled:true,fingerprint:"chrome"}},transport:{type:"ws",path:"/ws/"+r.cc.toLowerCase()+"-"+SUB_CFG.path_secret,headers:{Host:SUB_CFG.host}}}));
    outbounds.push({type:"selector",tag:"节点选择",outbounds:regions.map(r=>r.flag+" "+r.name+" Firefox")});
    outbounds.push({type:"direct",tag:"direct"});
    const dns = format === "singbox-old"
      ? {servers:[{tag:"dns-remote",address:"https://1.1.1.1/dns-query",detour:"节点选择"}],final:"dns-remote"}
      : {servers:[{type:"https",tag:"dns-remote",server:"1.1.1.1",path:"/dns-query",detour:"节点选择"}],final:"dns-remote"};
    const cfg = {log:{level:"info"},dns,inbounds:[{type:"mixed",tag:"mixed-in",listen:"127.0.0.1",listen_port:2080}],outbounds,route:{final:"节点选择",default_domain_resolver:"dns-remote"}};
    if (format === "singbox-old") delete cfg.route.default_domain_resolver;
    return new Response(JSON.stringify(cfg,null,2), {headers:{...headers,"content-type":"application/json; charset=utf-8"}});
  }
  const links = regions.map(subNodeLink).join("\n")+"\n";
  if (format === "plain") return new Response(links, {headers:{...headers,"content-type":"text/plain; charset=utf-8"}});
  const b64 = btoa(unescape(encodeURIComponent(links)));
  return new Response(b64, {headers:{...headers,"content-type":"text/plain; charset=utf-8"}});
}
function pickFormat(url, request) {
  let format = (url.searchParams.get("format") || "").toLowerCase();
  if (format) return {v2ray:"base64",quantumult:"quanx",quantumultx:"quanx","sing-box":"singbox-new"}[format] || format;
  const ua = (request.headers.get("user-agent") || "").toLowerCase();
  if (ua.includes("quantumult")) return "quanx";
  if (ua.includes("loon")) return "loon";
  if (ua.includes("surge")) return "surge";
  if (ua.includes("sing-box") || ua.includes("singbox")) {
    const m = ua.match(/1\.(1[0-9]|[0-9]+)/);
    return m && parseInt(m[1]) < 14 ? "singbox-old" : "singbox-new";
  }
  if (ua.includes("clash") || ua.includes("mihomo") || ua.includes("stash")) return "clash";
  return "base64";
}
const authCache = new Map();
async function loadGroups(env) {
  const {results} = await env.SUB_DB.prepare("SELECT id,name,regions,enabled,count,created FROM groups ORDER BY created DESC").all();
  return (results || []).map(r=>({id:r.id,name:r.name,regions:JSON.parse(r.regions||"[]"),
    enabled:r.enabled!==0,count:r.count||0,logs:[],created:r.created}));
}
function jsonRes(obj, status) {
  return new Response(JSON.stringify(obj), {status: status || 200,
    headers: {"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
}
async function authed(request) {
  const cookie = request.headers.get("cookie") || "";
  if (!cookie) return false;
  const hit = authCache.get(cookie);
  if (hit && hit.exp > Date.now()) return hit.ok;
  const res = await fetch("https://YOUR_DOMAIN/api/session", {headers:{cookie,"user-agent":"Mozilla/5.0"}});
  let ok = false;
  try { ok = !!(await res.json()).authenticated; } catch (e) {}
  if (authCache.size > 20) authCache.clear();
  authCache.set(cookie, {ok, exp: Date.now() + 30000});
  return ok;
}
function validRegions(list, all) {
  if (!Array.isArray(list)) return null;
  const want = new Set(list.map(s=>String(s).toUpperCase()));
  const regions = all.filter(r=>want.has(r.cc));
  return regions.length ? regions.map(r=>r.cc) : null;
}
function randomId() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const buf = new Uint8Array(12);
  crypto.getRandomValues(buf);
  return Array.from(buf, b=>chars[b % chars.length]).join("");
}
function isDup(e) { return /unique|constraint/i.test(String(e && e.message || e)); }
async function groupsApi(request, env) {
  const bodyP = request.method === "GET" ? Promise.resolve({}) : request.json().catch(()=>({}));
  const [ok, body] = await Promise.all([authed(request), bodyP]);
  if (!ok) return jsonRes({error:"未登录"}, 401);
  if (request.method === "GET") return jsonRes({groups: await loadGroups(env)});
  if (request.method === "POST") {
    const name = String(body.name || "").trim();
    const id = String(body.id || "").trim() || randomId();
    const regions = validRegions(body.regions, await getRegions(env));
    if (!name) return jsonRes({error:"请填写订阅组名称"}, 400);
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(id)) return jsonRes({error:"ID 限字母、数字、-、_，最多 32 位"}, 400);
    if (!regions) return jsonRes({error:"至少选择一个地区节点"}, 400);
    const created = Date.now();
    try {
      await env.SUB_DB.prepare("INSERT INTO groups (id,name,regions,enabled,count,logs,created) VALUES (?,?,?,?,0,'[]',?)")
        .bind(id,name,JSON.stringify(regions),1,created).run();
    } catch (e) {
      if (isDup(e)) return jsonRes({error:"ID 已存在，换一个"}, 409);
      throw e;
    }
    return jsonRes({group:{id,name,regions,enabled:true,count:0,logs:[],created}});
  }
  if (request.method === "PUT") {
    const oldId = String(body.oldId || body.id || "");
    if (body.enabled !== undefined && body.name === undefined) {
      const r = await env.SUB_DB.prepare("UPDATE groups SET enabled=? WHERE id=?")
        .bind(body.enabled?1:0, oldId).run();
      if (!r.meta.changes) return jsonRes({error:"订阅组不存在"}, 404);
      return jsonRes({ok:true});
    }
    const name = String(body.name || "").trim();
    const id = String(body.id || "").trim() || randomId();
    const regions = validRegions(body.regions, await getRegions(env));
    if (!name) return jsonRes({error:"请填写订阅组名称"}, 400);
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(id)) return jsonRes({error:"ID 限字母、数字、-、_，最多 32 位"}, 400);
    if (!regions) return jsonRes({error:"至少选择一个地区节点"}, 400);
    try {
      const r = await env.SUB_DB.prepare("UPDATE groups SET id=?,name=?,regions=? WHERE id=?")
        .bind(id,name,JSON.stringify(regions),oldId).run();
      if (!r.meta.changes) return jsonRes({error:"订阅组不存在"}, 404);
    } catch (e) {
      if (isDup(e)) return jsonRes({error:"ID 已存在，换一个"}, 409);
      throw e;
    }
    return jsonRes({ok:true});
  }
  if (request.method === "DELETE") {
    const r = await env.SUB_DB.prepare("DELETE FROM groups WHERE id=?")
      .bind(String(body.id || "")).run();
    if (!r.meta.changes) return jsonRes({error:"订阅组不存在"}, 404);
    return jsonRes({ok:true});
  }
  return jsonRes({error:"method not allowed"}, 405);
}
async function subResponse(url, request, env, ctx) {
  const id = decodeURIComponent(url.pathname.split("/")[3] || "");
  const allRegions = await getRegions(env);
  if (!allRegions.length) return new Response("regions unavailable", {status:502});
  if (id === SUB_CFG.token) {
    let regions = allRegions;
    const rp = (url.searchParams.get("regions") || "all").toUpperCase();
    if (rp !== "ALL") {
      const want = rp.split(",").map(s=>s.trim()).filter(Boolean);
      regions = allRegions.filter(r=>want.includes(r.cc));
      if (!regions.length) return new Response("no regions", {status:400});
    }
    return renderSub(regions, pickFormat(url, request), url.searchParams.get("name") || "Arman Firefox");
  }
  const g = await env.SUB_DB.prepare("SELECT id,name,regions,enabled FROM groups WHERE id=?").bind(id).first();
  if (!g) return new Response("not found", {status:404});
  if (g.enabled === 0) return new Response("disabled", {status:403});
  const want = new Set(JSON.parse(g.regions||"[]"));
  const regions = allRegions.filter(r=>want.has(r.cc));
  if (!regions.length) return new Response("no regions", {status:400});
  const save = env.SUB_DB.prepare("UPDATE groups SET count=count+1 WHERE id=?").bind(id).run().catch(()=>{});
  if (ctx && ctx.waitUntil) ctx.waitUntil(save);
  return renderSub(regions, pickFormat(url, request), g.name);
}
async function subData(request, env) {
  if (!(await authed(request))) return new Response("unauthorized", {status:401});
  const regions = await getRegions(env);
  return new Response(JSON.stringify({...SUB_CFG, regions}),
    {headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
}
'''
worker = base.replace("\nexport default {", extra + "\nexport default {", 1)
worker = worker.replace("async fetch(request) {", "async fetch(request, env, ctx) {", 1)
old = '''    if (url.pathname === "/app/i18n-zh.js") {
      return new Response(I18N, { headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "public, max-age=60, stale-while-revalidate=86400" } });
    }'''
new = old + '''
    if (url.pathname === "/app/sub.js") {
      return new Response(SUB_JS, { headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "public, max-age=60, stale-while-revalidate=86400" } });
    }
    if (url.pathname === "/app/sub.css") {
      return new Response(SUB_CSS, { headers: { "content-type": "text/css; charset=utf-8", "cache-control": "public, max-age=60, stale-while-revalidate=86400" } });
    }
    if (url.pathname === "/app/sub-data.json") return subData(request, env);
    if (url.pathname === "/app/sub-groups.json") return groupsApi(request, env);
    if (url.pathname.startsWith("/app/sub/")) return subResponse(url, request, env, ctx);'''
assert old in worker
worker = worker.replace(old, new, 1)
worker = worker.replace("'<script src=\"i18n-zh.js\"></' + \"script></body>\"",
                        "'<script src=\"i18n-zh.js\"></' + 'script><script src=\"sub.js\"></' + \"script></body>\"")
(H / "arman-worker.js").write_text(worker)
print(len(worker))
