# Modified web panel layer

Unofficial modifications on top of the upstream Arman VPN Linux Core web panel, implemented as a Cloudflare Worker injection layer (upstream program unchanged):

- Chinese localization + EN/中 language toggle next to the theme switch
- Subscription page (Misub-style groups): create/edit/delete/enable groups, custom ID, region picker (auto-fetched regions, search, select all/none)
- Copy-subscription dialog with per-client links: Default (auto-detect), Clash/mihomo, Sing-Box 1.14+, Sing-Box 1.12-1.13, Surge, Loon, V2Ray/Base64, Quantumult X
- QR code for subscription links, node preview with per-node copy
- Subscription groups stored in Cloudflare D1

## Files
- `arman-i18n-zh.js` localization + language toggle
- `arman-sub.js` / `arman-sub.css` subscription page UI
- `arman-i18n-worker.js` Worker base (serves panel + i18n)
- `build-arman-worker.py` builds the deployable Worker; set your domain and provide `arman-secrets.json` (uuid/path_secret/sub_token) locally, never commit it

Deploy the built Worker on your panel domain route `/app/*` with a D1 binding named `SUB_DB` (table `groups`).

## Auto regions (no hardcoded list)
- Server `custom/server/sync_regions.py` (hourly systemd timer) reads the core
  panel `/api/locations`, excludes the recommended entry (`REC`), provisions a
  per-region core instance + sing-box VLESS-WS inbound for every region, and
  writes `regions.json`. New upstream regions are provisioned automatically;
  removed ones are stopped and dropped.
- `custom/server/router.py` is the front router: tunnel wildcard `/ws/*` and
  `/app/regions.json` go to it; it routes by region code to the sing-box port,
  so new regions need no tunnel change.
- `custom/server/keepalive.py` (10 min timer, core idle-sleeps at 15 min) probes
  every region exit and restarts a failed region once.
- The Worker fetches `/app/regions.json` at runtime (5 min cache, D1 last-good
  fallback), derives flag + Chinese name from the country code; no region list
  is hardcoded in the Worker or the subscription page.
