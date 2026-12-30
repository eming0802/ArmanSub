"use strict";

// Arman VPN dashboard. All server data is rendered with textContent; no
// response value is ever interpreted as HTML.

const $ = (selector, root = document) => root.querySelector(selector);
const GiB = 1024 ** 3;
const LEVELS = { DEBUG: 0, INFO: 1, WARN: 2, ERROR: 3 };
const SVG_NS = "http://www.w3.org/2000/svg";

const LANGS = {};
let lang = "en";
try { lang = localStorage.getItem("arman-lang") || (navigator.language.toLowerCase().startsWith("zh") ? "zh" : "en"); } catch {}
function t(key, vars = {}) {
  const text = LANGS[lang]?.[key] ?? LANGS.en?.[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, n) => vars[n] ?? `{${n}}`);
}
const ERROR_KEYS = {
  "unknown account": "error.unknown_account",
  "no stored password for this account; enter it": "error.no_stored_password",
  "unknown sign-in": "error.unknown_signin",
  "the programs that skip the VPN are not chosen here": "error.tun_programs",
  "the proxy is not running": "error.proxy_not_running",
  "only the program on this computer can exit it": "error.exit_local_only",
  "this copy is not hosted by the tray or the desktop app; stop it where it runs (its terminal, or systemd)": "error.exit_not_hosted",
  "the folder can only be opened from a browser on this computer": "error.folder_local_only",
  "the TUN mode is not available here": "error.tun_unavailable",
  "streaming unsupported": "error.streaming_unsupported",
  "subscription disabled": "error.subscription_disabled",
  "the order must list every account exactly once": "error.order_all_accounts",
  "only enabled accounts can be activated": "error.only_enabled_activate",
  "the dashboard username has at most 64 characters, without spaces or ':'": "error.dashboard_username_rule",
  "set a password for the dashboard username": "error.dashboard_password_required",
  "set a dashboard username and password before opening the dashboard to other devices": "error.dashboard_login_before_open",
  "wrong username or password": "login.wrong",
  "email and password are required": "error.email_password_required",
  "email is required": "error.email_required",
  "this sign-in is not waiting for input": "error.signin_not_waiting",
  "Signing in": "signin.msg_signing_in",
  "Checking": "signin.msg_checking",
  "Sign-in cancelled": "signin.msg_cancelled",
  "The account was not added.": "signin.msg_not_added",
  "Account added": "signin.msg_added",
  "Enter the code from your authenticator app.": "signin.msg_totp",
  "Wrong code. Enter the code the authenticator app shows now.": "signin.err_wrong_totp",
  "Wrong or expired code. Use the code from the latest email from Mozilla; an older code stops working when a new one is sent.": "signin.err_wrong_code",
  "No Firefox Account exists for this email.": "signin.err_no_account",
  "Incorrect password.": "signin.err_wrong_password",
  "Too many attempts. Wait a while and try again.": "signin.err_throttled",
  "This account has no password: it was made with Google or Apple sign-in. Set one on accounts.firefox.com (Forgot password), then sign in with it.": "signin.err_no_password",
  "The unblock code was not accepted.": "signin.err_unblock_rejected",
  "Too many wrong codes. Start the sign-in again.": "signin.err_too_many_codes",
  "The sign-in took too long. Start it again.": "signin.err_timed_out",
  "Mozilla did not complete the final step of adding the account (HTTP 406).": "signin.err_token_blocked",
  "Mozilla's security check refused this sign-in from here. Sign in with the browser in the Arman VPN app instead.": "signin.err_blocked",
  "DNS did not answer. Turn on the system DNS in Settings, or reset the settings.": "signin.err_dns",
  "No IP address was returned for the relay hostname.": "settings.relay_detail_0",
  "DNS could not resolve the relay hostname using the configured servers.": "settings.relay_detail_1",
  "ECH configuration is available.": "settings.relay_detail_2",
  "TLS connected with ECH; the certificate was verified.": "settings.relay_detail_3",
  "TLS connected without ECH; the certificate was verified.": "settings.relay_detail_4",
  "The first relay attempt did not complete; retrying once with TLS 1.2 without ECH.": "settings.relay_detail_5",
  "TLS 1.2 connected; the certificate was verified.": "settings.relay_detail_6",
  "The relay could not be reached normally; retrying through chatgpt.com with the relay's SNI and HTTP Host.": "settings.relay_detail_7",
  "Using the relay's previously successful connection through chatgpt.com.": "settings.relay_detail_8",
  "TLS connected through chatgpt.com with the relay's server name; the certificate was verified.": "settings.relay_detail_9",
  "ECH is required by the settings; ordinary TLS fallback was not attempted.": "settings.relay_detail_10",
  "The relay health request was not accepted.": "settings.relay_detail_11",
  "Access was denied. Check the relay secret, deployment, and host access rules.": "settings.relay_detail_12",
  "The relay or its hosting service is rate limiting requests.": "settings.relay_detail_13",
  "The address redirects to another page. Redirects are not followed by the relay test.": "settings.relay_detail_14",
  "The relay address or health endpoint was not found.": "settings.relay_detail_15",
  "The relay or its hosting service returned a server error. Check its deployment and request limits.": "settings.relay_detail_16",
  "The relay test was cancelled.": "settings.relay_detail_17",
  "The current step timed out before a response was received.": "settings.relay_detail_18",
  "DNS could not resolve the relay hostname.": "settings.relay_detail_19",
  "The TLS certificate issuer is not trusted.": "settings.relay_detail_20",
  "The TLS certificate does not match the relay hostname.": "settings.relay_detail_21",
  "The TLS certificate is invalid or outside its validity period.": "settings.relay_detail_22",
  "The server did not accept the ECH configuration.": "settings.relay_detail_23",
  "The endpoint did not answer with a valid TLS record.": "settings.relay_detail_24",
  "The connection was refused.": "settings.relay_detail_25",
  "The connection was reset before the current step completed.": "settings.relay_detail_26",
  "The connection was closed before the current step completed (EOF).": "settings.relay_detail_27",
  "No ECH configuration was found for the relay hostname.": "settings.relay_detail_28",
  "Firefox Accounts": "settings.dns_role_accounts",
  "Guardian (proxy pass)": "settings.dns_role_guardian",
  "Server list": "settings.dns_role_server_list",
  "Proxy server (Fastly)": "settings.dns_role_proxy_server",
};
function localizeError(message) {
  if (!message || lang !== "zh") return message;
  if (ERROR_KEYS[message]) return t(ERROR_KEYS[message]);
  const prefixes = [
    ["invalid dns.servers: ", "error.invalid_dns"],
    ["invalid network.api_relay: ", "error.invalid_relay"],
    ["unknown account ", "error.unknown_account_id"],
    ["No usable account: ", "state.no_usable_account"],
  ];
  const msSuffix = message.match(/^(.*) \((\d+) ms\)$/);
  if (msSuffix && ERROR_KEYS[msSuffix[1]]) return t(ERROR_KEYS[msSuffix[1]]) + ` (${msSuffix[2]} ms)`;
  const emailCode = message.match(/^Enter the verification code sent to (.+)\.$/);
  if (emailCode) return t("signin.msg_email_code", { email: emailCode[1] });
  for (const [prefix, key] of prefixes) {
    if (message.startsWith(prefix)) return t(key, { detail: message.slice(prefix.length) });
  }
  return message;
}
function relayWord(kind, value) {
  if (lang !== "zh") return kind === "status" ? String(value || "").toUpperCase() : value;
  const key = `settings.relay_${kind}_${value}`;
  return t(key) === key ? value : t(key);
}
function stateMessage(state) {
  if (!state) return "";
  const message = state.message || "";
  if (lang !== "zh") return message;
  const known = {
    "Starting": "state.starting",
    "Proxy off": "state.proxy_off",
    "Waiting for a network connection": "state.waiting_network",
    "Add an account in the dashboard to start the proxy": "state.no_accounts",
  };
  if (known[message]) return t(known[message]);
  if (message.startsWith("No usable account: ")) return t("state.no_usable_account", { detail: message.slice("No usable account: ".length) });
  const suffix = ". Choose another SOCKS5 listen address in Settings";
  if (message.endsWith(suffix)) return t("state.port_in_use", { detail: message.slice(0, -suffix.length) });
  return localizeError(message);
}
async function loadLangs() {
  await Promise.all(["zh", "en"].map(async (code) => {
    try { LANGS[code] = await (await fetch(`lang-${code}.json`)).json(); } catch { LANGS[code] = {}; }
  }));
}
function applyLang() {
  document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  for (const node of document.querySelectorAll("[data-i18n]")) node.textContent = t(node.dataset.i18n);
  for (const node of document.querySelectorAll("[data-i18n-html]")) node.innerHTML = t(node.dataset.i18nHtml);
  for (const node of document.querySelectorAll("[data-i18n-placeholder]")) node.placeholder = t(node.dataset.i18nPlaceholder);
  for (const node of document.querySelectorAll("[data-i18n-title]")) node.title = t(node.dataset.i18nTitle);
  for (const node of document.querySelectorAll("[data-i18n-aria-label]")) node.setAttribute("aria-label", t(node.dataset.i18nAriaLabel));
  if (typeof subState !== "undefined" && subState.loaded) renderSubscriptions();
  for (const id of ["#lang-label", "#login-lang-label"]) { const label = $(id); if (label) label.textContent = lang === "zh" ? "EN" : "中"; }
  if (state.view) showView(state.view);
}
const PAGE_KEYS = {
  overview: ["nav.overview", ""],
  subscription: ["nav.subscription", "page.subscription_sub"],
  locations: ["nav.servers", "page.servers_sub"],
  accounts: ["nav.accounts", "page.accounts_sub"],
  logs: ["nav.logs", "page.logs_sub"],
  settings: ["nav.settings", "page.settings_sub"],
  help: ["nav.help", "page.help_sub"],
};
const PAGES = new Proxy({}, { get: (_, name) => {
  const keys = PAGE_KEYS[name]; if (!keys) return undefined;
  return [t(keys[0]), keys[1] ? t(keys[1]) : ""];
}, has: (_, name) => name in PAGE_KEYS });

const state = {
  view: "overview",
  status: null,
  accounts: [],
  threshold: 95,
  settings: null,
  locations: [],
  pingedAt: null,
  sort: "latency",
  testing: false,
  logs: [],
  logSource: null,
  logTab: "log",
  conns: [],
  connsClearedAfter: 0,
  connTimer: null,
  signin: null,
  pollTimer: null,
};

// ---------------------------------------------------------------- helpers

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function api(method, path, body) {
  const options = { method, headers: {}, credentials: "same-origin", cache: "no-store" };
  if (method !== "GET") {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body ?? {});
  }
  const response = await fetch(path, options);
  let data = null;
  try { data = await response.json(); } catch { /* empty body */ }
  if (response.status === 401 && path !== "/api/session") {
    showLogin();
    throw new ApiError(401, t("login.required"));
  }
  if (!response.ok) {
    throw new ApiError(response.status, localizeError((data && data.error) || response.statusText));
  }
  return data;
}

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? "" : value);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function icon(name) {
  const svg = document.createElementNS(SVG_NS, "svg");
  const use = document.createElementNS(SVG_NS, "use");
  use.setAttribute("href", "#i-" + name);
  svg.append(use);
  return svg;
}

function button(label, onclick, { cls = "btn sm", iconName, title, disabled } = {}) {
  return el("button", { class: cls, title, "aria-label": title, disabled, onclick },
    iconName ? icon(iconName) : null, label ? el("span", { text: label }) : null);
}

function fact(list, label, value, mono = false) {
  if (value === undefined || value === null || value === "") return;
  list.append(el("dt", { text: label }), el("dd", { class: mono ? "mono" : "", text: value }));
}

function gib(bytes) {
  return (bytes / GiB).toFixed(bytes >= 10 * GiB ? 1 : 2);
}

function validDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) || date.getFullYear() < 2000 ? null : date;
}

function formatTime(value) {
  const date = validDate(value);
  return date ? date.toLocaleString(lang === "zh" ? "zh-CN" : "en") : "";
}

function formatDate(value) {
  const date = validDate(value);
  return date ? date.toLocaleDateString(lang === "zh" ? "zh-CN" : "en") : "";
}

function relative(value) {
  const date = validDate(value);
  if (!date) return "";
  const seconds = Math.round((date.getTime() - Date.now()) / 1000);
  const abs = Math.abs(seconds);
  const unit = abs < 90 ? [seconds, "second"] : abs < 5400 ? [Math.round(seconds / 60), "minute"] : abs < 172800 ? [Math.round(seconds / 3600), "hour"] : [Math.round(seconds / 86400), "day"];
  return new Intl.RelativeTimeFormat(lang === "zh" ? "zh-CN" : "en", { numeric: "auto" }).format(unit[0], unit[1]);
}

function duration(from) {
  const date = validDate(from);
  if (!date) return "–";
  let minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
  if (minutes < 60) return t("common.duration_m", { m: minutes });
  const hours = Math.floor(minutes / 60);
  minutes %= 60;
  if (hours < 48) return t("common.duration_hm", { h: hours, m: String(minutes).padStart(2, "0") });
  return t("common.duration_dh", { d: Math.floor(hours / 24), h: hours % 24 });
}

let toastTimer = null;
function toast(message, bad = false) {
  const node = $("#toast");
  node.replaceChildren(icon(bad ? "bolt" : "check"), el("span", { text: message }));
  node.className = bad ? "toast bad" : "toast";
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { node.hidden = true; }, bad ? 6500 : 3200);
}

function reportError(error) {
  if (error instanceof ApiError && error.status === 401) return;
  toast(error.message || String(error), true);
}

async function busy(buttonNode, label, task) {
  const original = [...buttonNode.childNodes];
  buttonNode.disabled = true;
  buttonNode.replaceChildren(el("span", { class: "spinner" }), el("span", { text: label }));
  try {
    return await task();
  } finally {
    buttonNode.replaceChildren(...original);
    buttonNode.disabled = false;
  }
}

async function copyText(text, label = text) {
  try {
    await navigator.clipboard.writeText(text);
    toast(t("common.copied_label", { label }));
  } catch {
    toast(t("common.copy_unavailable"), true);
  }
}

function usagePercent(usage) {
  if (!usage || usage.unlimited || !usage.limit_bytes) return null;
  return Math.min(100, ((usage.limit_bytes - (usage.remaining_bytes || 0)) * 100) / usage.limit_bytes);
}

function levelClass(percent, threshold) {
  return percent >= threshold ? "over" : percent >= threshold - 10 ? "near" : "";
}

function quotaBar(usage, threshold) {
  const wrap = el("div", { class: "quota" });
  if (!usage) {
    wrap.append(el("div", { class: "quota-text" }, el("span", { text: t("accounts.quota_unknown") })));
    return wrap;
  }
  if (usage.unlimited) {
    wrap.append(el("div", { class: "quota-text" }, el("span", { text: t("accounts.quota_unlimited") })));
    return wrap;
  }
  const limit = usage.limit_bytes || 0;
  const used = limit - (usage.remaining_bytes || 0);
  const percent = usagePercent(usage) ?? 0;
  const fill = el("div", { class: "quota-fill " + levelClass(percent, threshold) });
  fill.style.width = percent.toFixed(1) + "%";
  const mark = el("div", { class: "quota-mark", title: t("accounts.quota_switches_at", { threshold }) });
  mark.style.left = Math.min(100, threshold) + "%";
  wrap.append(
    el("div", { class: "quota-bar" }, fill, mark),
    el("div", { class: "quota-text" },
      el("span", { text: `${gib(used)} / ${gib(limit)} GiB · ${percent.toFixed(0)}%` }),
      el("span", { text: usage.reset_at ? t("accounts.quota_resets", { date: formatDate(usage.reset_at) }) : "" })),
  );
  return wrap;
}

const STATUS_LABELS = {
  ready: "accounts.status_ready",
  reserved: "accounts.status_threshold",
  reauth_required: "accounts.status_needs_signin",
  unavailable: "accounts.status_unavailable",
  disabled: "accounts.status_disabled",
};
const PHASE_LABELS = { running: "overview.connected", waiting: "overview.waiting", starting: "overview.starting", error: "overview.error", off: "common.off" };

// statusLabel names an account's status; a reserved account whose quota
// is spent says so instead of "Threshold reached".
function statusLabel(account, status = account.status) {
  if (status === "reserved" && account.reason_code === "quota_exhausted") return t("accounts.status_quota_used_up");
  if (status !== "disabled" && account.reason_code === "not_entitled") return t("accounts.status_refused");
  return STATUS_LABELS[status] ? t(STATUS_LABELS[status]) : status;
}

// placeName names where the proxy leaves from. Mozilla's recommended
// location names no place, so the public IP check's city and country are
// used for it when known.
function placeName(proxy, exit = state.status && state.status.exit) {
  if (!proxy) return "";
  // WARP alone has no location of Mozilla's: where WARP leaves, once known.
  if (proxy.selection_source === "warp_only") {
    if (!exit || !exit.country_code) return "WARP";
    const country = lang === "zh" ? countryName(exit.country_code) : exit.country_name || countryName(exit.country_code);
    return [country, exit.city].filter(Boolean).join(" · ");
  }
  if ((proxy.country_code || "").toUpperCase() === "REC") {
    if (!exit || !exit.country_code) return t("servers.recommended_location");
    const country = lang === "zh" ? countryName(exit.country_code) : exit.country_name || countryName(exit.country_code);
    return [country, exit.city].filter(Boolean).join(" · ") + t("servers.recommended_suffix");
  }
  const country = lang === "zh" && proxy.country_code ? countryName(proxy.country_code) : proxy.country_name || proxy.country_code || "";
  const city = proxy.city_name && proxy.city_name !== country ? proxy.city_name : "";
  return [country, city].filter(Boolean).join(" · ");
}

function locationName(loc) {
  if (loc.recommended) return t("servers.recommended_anycast");
  return lang === "zh" && loc.code ? countryName(loc.code) : loc.name;
}

// Secret fields. The SOCKS5 password, the new dashboard password, and the
// Firefox Account password are text fields masked with CSS (class
// "secret"), not type=password, so the browser's password manager neither
// offers saved passwords nor a generated one for them; browsers without
// -webkit-text-security fall back to type=password. Every secret, the login
// page's too, gets a button that shows and hides it.
const TEXT_SECURITY = CSS.supports("-webkit-text-security", "disc");

function setupSecrets() {
  for (const input of document.querySelectorAll("input[data-reveal]")) {
    if (input.classList.contains("secret") && !TEXT_SECURITY) input.type = "password";
    const toggle = el("button", { type: "button", class: "reveal" });
    toggle.addEventListener("click", (event) => {
      event.preventDefault();
      setRevealed(input, !input.dataset.revealed);
      input.focus();
    });
    const wrap = el("span", { class: "secret-wrap" });
    input.replaceWith(wrap);
    wrap.append(input, toggle);
    setRevealed(input, false);
  }
}

function setRevealed(input, shown) {
  input.dataset.revealed = shown ? "1" : "";
  if (input.classList.contains("secret") && TEXT_SECURITY) input.classList.toggle("revealed", shown);
  else input.type = shown ? "text" : "password";
  const toggle = input.nextElementSibling;
  toggle.title = shown ? t("common.hide") : t("common.show");
  toggle.setAttribute("aria-label", shown ? t("common.hide_password") : t("common.show_password"));
  toggle.replaceChildren(icon(shown ? "eye-off" : "eye"));
}

// hideSecrets masks every secret in root again.
function hideSecrets(root) {
  for (const input of root.querySelectorAll("input[data-reveal]")) setRevealed(input, false);
}

// The public IP is the address websites see: Mozilla's exit, as reported
// by the public IP check, IPv4 and IPv6 separately (api-ipv4/api-ipv6.ip.sb,
// else Cloudflare's trace). Sites reachable over IPv6 see the IPv6 one.
function countryName(code) {
  try {
    const names = typeof Intl.DisplayNames === "function"
      ? new Intl.DisplayNames([lang === "zh" ? "zh-CN" : "en"], { type: "region" }) : null;
    return (names && code && names.of(code.toUpperCase())) || code || "";
  } catch {
    return code || "";
  }
}

// ipPlace describes where a public IP is: "Brussels, Belgium · Network".
function ipPlace(country, city, network) {
  const where = [city, countryName(country)].filter(Boolean).join(", ");
  return [where, network].filter(Boolean).join(" · ");
}

// ipChip is the hero's public IP: flag and the IPv4 address (IPv6 without
// one); the place is in the hero's title and the chip's tooltip.
function ipChip(exit) {
  const ip = exit.ipv4 || exit.ipv6;
  const both = [exit.ipv4 && `IPv4 ${exit.ipv4}`, exit.ipv6 && `IPv6 ${exit.ipv6}`].filter(Boolean).join(", ");
  return el("span", {
    class: "chip copy ip-chip",
    title: t("overview.public_ip_title", { both, place: ipPlace(exit.country_code, exit.city, exit.network) }),
    onclick: () => copyText(ip),
  }, flag(exit.country_code), el("span", { class: "muted", text: t("overview.public_ip") }), ip);
}

// ipBox is the connection test's public IPv4 and IPv6 address with their
// place; a click on an address copies it.
function ipBox(ipv4, ipv6, country, city, network) {
  const row = (family, ip) => el("div", { class: "ip-row", title: t("common.click_to_copy"), onclick: () => copyText(ip) },
    el("span", { class: "ip-family", text: family }), el("span", { class: "ip-addr", text: ip }));
  return el("div", { class: "ip-box" },
    flag(country),
    el("div", { class: "ip-text" },
      el("div", { class: "ip-label", text: t("overview.public_ip_label") }),
      ipv4 ? row("IPv4", ipv4) : null,
      ipv6 ? row("IPv6", ipv6) : null,
      el("div", { class: "muted small", text: ipPlace(country, city, network) })));
}

// flag returns the bundled flag of a two-letter country code, or a badge
// for the recommended location and unknown codes.
function flag(code, recommended = false) {
  code = (code || "").toUpperCase();
  if (recommended || code === "REC") return el("span", { class: "flag rec", title: t("servers.recommended") }, icon("star"));
  if (!/^[A-Z]{2}$/.test(code)) return el("span", { class: "code", text: code || "?" });
  const img = el("img", { class: "flag", src: `flags/${code.toLowerCase()}.svg`, alt: code, title: code, loading: "lazy" });
  img.addEventListener("error", () => img.replaceWith(el("span", { class: "code", text: code })));
  return img;
}

// ------------------------------------------------------------- theming

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $("#theme-toggle").replaceChildren(icon(theme === "dark" ? "sun" : "moon"));
}

function initTheme() {
  let theme = null;
  try { theme = localStorage.getItem("fvpn-theme"); } catch { /* storage unavailable */ }
  if (theme !== "light" && theme !== "dark") {
    theme = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  applyTheme(theme);
}

$("#theme-toggle").addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(next);
  try { localStorage.setItem("fvpn-theme", next); } catch { /* storage unavailable */ }
});

for (const id of ["#lang-toggle", "#login-lang-toggle"]) $(id)?.addEventListener("click", () => {
  lang = lang === "zh" ? "en" : "zh";
  try { localStorage.setItem("arman-lang", lang); } catch {}
  applyLang();
});
/* qrcode-generator 1.4.4 MIT (Kazuhiko Arase) */
var qrcode=function(){function i(t,r){function a(t,r){g=function(t){for(var r=new Array(t),e=0;e<t;e+=1){r[e]=new Array(t);for(var n=0;n<t;n+=1)r[e][n]=null}return r}(l=4*u+17),e(0,0),e(l-7,0),e(0,l-7),i(),o(),v(t,r),7<=u&&h(t),null==n&&(n=w(u,f,c)),d(n,r)}var u=t,f=y[r],g=null,l=0,n=null,c=[],s={},e=function(t,r){for(var e=-1;e<=7;e+=1)if(!(t+e<=-1||l<=t+e))for(var n=-1;n<=7;n+=1)r+n<=-1||l<=r+n||(g[t+e][r+n]=0<=e&&e<=6&&(0==n||6==n)||0<=n&&n<=6&&(0==e||6==e)||2<=e&&e<=4&&2<=n&&n<=4)},o=function(){for(var t=8;t<l-8;t+=1)null==g[t][6]&&(g[t][6]=t%2==0);for(var r=8;r<l-8;r+=1)null==g[6][r]&&(g[6][r]=r%2==0)},i=function(){for(var t=B.getPatternPosition(u),r=0;r<t.length;r+=1)for(var e=0;e<t.length;e+=1){var n=t[r],o=t[e];if(null==g[n][o])for(var i=-2;i<=2;i+=1)for(var a=-2;a<=2;a+=1)g[n+i][o+a]=-2==i||2==i||-2==a||2==a||0==i&&0==a}},h=function(t){for(var r=B.getBCHTypeNumber(u),e=0;e<18;e+=1){var n=!t&&1==(r>>e&1);g[Math.floor(e/3)][e%3+l-8-3]=n}for(e=0;e<18;e+=1){n=!t&&1==(r>>e&1);g[e%3+l-8-3][Math.floor(e/3)]=n}},v=function(t,r){for(var e=f<<3|r,n=B.getBCHTypeInfo(e),o=0;o<15;o+=1){var i=!t&&1==(n>>o&1);o<6?g[o][8]=i:o<8?g[o+1][8]=i:g[l-15+o][8]=i}for(o=0;o<15;o+=1){i=!t&&1==(n>>o&1);o<8?g[8][l-o-1]=i:o<9?g[8][15-o-1+1]=i:g[8][15-o-1]=i}g[l-8][8]=!t},d=function(t,r){for(var e=-1,n=l-1,o=7,i=0,a=B.getMaskFunction(r),u=l-1;0<u;u-=2)for(6==u&&(u-=1);;){for(var f=0;f<2;f+=1)if(null==g[n][u-f]){var c=!1;i<t.length&&(c=1==(t[i]>>>o&1)),a(n,u-f)&&(c=!c),g[n][u-f]=c,-1==(o-=1)&&(i+=1,o=7)}if((n+=e)<0||l<=n){n-=e,e=-e;break}}},w=function(t,r,e){for(var n=b.getRSBlocks(t,r),o=M(),i=0;i<e.length;i+=1){var a=e[i];o.put(a.getMode(),4),o.put(a.getLength(),B.getLengthInBits(a.getMode(),t)),a.write(o)}var u=0;for(i=0;i<n.length;i+=1)u+=n[i].dataCount;if(o.getLengthInBits()>8*u)throw"code length overflow. ("+o.getLengthInBits()+">"+8*u+")";for(o.getLengthInBits()+4<=8*u&&o.put(0,4);o.getLengthInBits()%8!=0;)o.putBit(!1);for(;!(o.getLengthInBits()>=8*u||(o.put(236,8),o.getLengthInBits()>=8*u));)o.put(17,8);return function(t,r){for(var e=0,n=0,o=0,i=new Array(r.length),a=new Array(r.length),u=0;u<r.length;u+=1){var f=r[u].dataCount,c=r[u].totalCount-f;n=Math.max(n,f),o=Math.max(o,c),i[u]=new Array(f);for(var g=0;g<i[u].length;g+=1)i[u][g]=255&t.getBuffer()[g+e];e+=f;var l=B.getErrorCorrectPolynomial(c),h=C(i[u],l.getLength()-1).mod(l);a[u]=new Array(l.getLength()-1);for(g=0;g<a[u].length;g+=1){var s=g+h.getLength()-a[u].length;a[u][g]=0<=s?h.getAt(s):0}}var v=0;for(g=0;g<r.length;g+=1)v+=r[g].totalCount;var d=new Array(v),w=0;for(g=0;g<n;g+=1)for(u=0;u<r.length;u+=1)g<i[u].length&&(d[w]=i[u][g],w+=1);for(g=0;g<o;g+=1)for(u=0;u<r.length;u+=1)g<a[u].length&&(d[w]=a[u][g],w+=1);return d}(o,n)};s.addData=function(t,r){var e=null;switch(r=r||"Byte"){case"Numeric":e=x(t);break;case"Alphanumeric":e=m(t);break;case"Byte":e=L(t);break;case"Kanji":e=D(t);break;default:throw"mode:"+r}c.push(e),n=null},s.isDark=function(t,r){if(t<0||l<=t||r<0||l<=r)throw t+","+r;return g[t][r]},s.getModuleCount=function(){return l},s.make=function(){if(u<1){for(var t=1;t<40;t++){for(var r=b.getRSBlocks(t,f),e=M(),n=0;n<c.length;n++){var o=c[n];e.put(o.getMode(),4),e.put(o.getLength(),B.getLengthInBits(o.getMode(),t)),o.write(e)}var i=0;for(n=0;n<r.length;n++)i+=r[n].dataCount;if(e.getLengthInBits()<=8*i)break}u=t}a(!1,function(){for(var t=0,r=0,e=0;e<8;e+=1){a(!0,e);var n=B.getLostPoint(s);(0==e||n<t)&&(t=n,r=e)}return r}())},s.createTableTag=function(t,r){t=t||2;var e="";e+='<table style="',e+=" border-width: 0px; border-style: none;",e+=" border-collapse: collapse;",e+=" padding: 0px; margin: "+(r=void 0===r?4*t:r)+"px;",e+='">',e+="<tbody>";for(var n=0;n<s.getModuleCount();n+=1){e+="<tr>";for(var o=0;o<s.getModuleCount();o+=1)e+='<td style="',e+=" border-width: 0px; border-style: none;",e+=" border-collapse: collapse;",e+=" padding: 0px; margin: 0px;",e+=" width: "+t+"px;",e+=" height: "+t+"px;",e+=" background-color: ",e+=s.isDark(n,o)?"#000000":"#ffffff",e+=";",e+='"/>';e+="</tr>"}return e+="</tbody>",e+="</table>"},s.createSvgTag=function(t,r,e,n){var o={};"object"==typeof t&&(t=(o=t).cellSize,r=o.margin,e=o.alt,n=o.title),t=t||2,r=void 0===r?4*t:r,(e="string"==typeof e?{text:e}:e||{}).text=e.text||null,e.id=e.text?e.id||"qrcode-description":null,(n="string"==typeof n?{text:n}:n||{}).text=n.text||null,n.id=n.text?n.id||"qrcode-title":null;var i,a,u,f,c=s.getModuleCount()*t+2*r,g="";for(f="l"+t+",0 0,"+t+" -"+t+",0 0,-"+t+"z ",g+='<svg version="1.1" xmlns="http://www.w3.org/2000/svg"',g+=o.scalable?"":' width="'+c+'px" height="'+c+'px"',g+=' viewBox="0 0 '+c+" "+c+'" ',g+=' preserveAspectRatio="xMinYMin meet"',g+=n.text||e.text?' role="img" aria-labelledby="'+p([n.id,e.id].join(" ").trim())+'"':"",g+=">",g+=n.text?'<title id="'+p(n.id)+'">'+p(n.text)+"</title>":"",g+=e.text?'<description id="'+p(e.id)+'">'+p(e.text)+"</description>":"",g+='<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>',g+='<path d="',a=0;a<s.getModuleCount();a+=1)for(u=a*t+r,i=0;i<s.getModuleCount();i+=1)s.isDark(a,i)&&(g+="M"+(i*t+r)+","+u+f);return g+='" stroke="transparent" fill="black"/>',g+="</svg>"},s.createDataURL=function(o,t){o=o||2,t=void 0===t?4*o:t;var r=s.getModuleCount()*o+2*t,i=t,a=r-t;return I(r,r,function(t,r){if(i<=t&&t<a&&i<=r&&r<a){var e=Math.floor((t-i)/o),n=Math.floor((r-i)/o);return s.isDark(n,e)?0:1}return 1})},s.createImgTag=function(t,r,e){t=t||2,r=void 0===r?4*t:r;var n=s.getModuleCount()*t+2*r,o="";return o+="<img",o+=' src="',o+=s.createDataURL(t,r),o+='"',o+=' width="',o+=n,o+='"',o+=' height="',o+=n,o+='"',e&&(o+=' alt="',o+=p(e),o+='"'),o+="/>"};var p=function(t){for(var r="",e=0;e<t.length;e+=1){var n=t.charAt(e);switch(n){case"<":r+="&lt;";break;case">":r+="&gt;";break;case"&":r+="&amp;";break;case'"':r+="&quot;";break;default:r+=n}}return r};return s.createASCII=function(t,r){if((t=t||1)<2)return function(t){t=void 0===t?2:t;var r,e,n,o,i,a=1*s.getModuleCount()+2*t,u=t,f=a-t,c={"██":"█","█ ":"▀"," █":"▄","  ":" "},g={"██":"▀","█ ":"▀"," █":" ","  ":" "},l="";for(r=0;r<a;r+=2){for(n=Math.floor((r-u)/1),o=Math.floor((r+1-u)/1),e=0;e<a;e+=1)i="█",u<=e&&e<f&&u<=r&&r<f&&s.isDark(n,Math.floor((e-u)/1))&&(i=" "),u<=e&&e<f&&u<=r+1&&r+1<f&&s.isDark(o,Math.floor((e-u)/1))?i+=" ":i+="█",l+=t<1&&f<=r+1?g[i]:c[i];l+="\n"}return a%2&&0<t?l.substring(0,l.length-a-1)+Array(1+a).join("▀"):l.substring(0,l.length-1)}(r);t-=1,r=void 0===r?2*t:r;var e,n,o,i,a=s.getModuleCount()*t+2*r,u=r,f=a-r,c=Array(t+1).join("██"),g=Array(t+1).join("  "),l="",h="";for(e=0;e<a;e+=1){for(o=Math.floor((e-u)/t),h="",n=0;n<a;n+=1)i=1,u<=n&&n<f&&u<=e&&e<f&&s.isDark(o,Math.floor((n-u)/t))&&(i=0),h+=i?c:g;for(o=0;o<t;o+=1)l+=h+"\n"}return l.substring(0,l.length-1)},s.renderTo2dContext=function(t,r){r=r||2;for(var e=s.getModuleCount(),n=0;n<e;n++)for(var o=0;o<e;o++)t.fillStyle=s.isDark(n,o)?"black":"white",t.fillRect(n*r,o*r,r,r)},s}i.stringToBytes=(i.stringToBytesFuncs={default:function(t){for(var r=[],e=0;e<t.length;e+=1){var n=t.charCodeAt(e);r.push(255&n)}return r}}).default,i.createStringToBytes=function(u,f){var i=function(){function t(){var t=r.read();if(-1==t)throw"eof";return t}for(var r=S(u),e=0,n={};;){var o=r.read();if(-1==o)break;var i=t(),a=t()<<8|t();n[String.fromCharCode(o<<8|i)]=a,e+=1}if(e!=f)throw e+" != "+f;return n}(),a="?".charCodeAt(0);return function(t){for(var r=[],e=0;e<t.length;e+=1){var n=t.charCodeAt(e);if(n<128)r.push(n);else{var o=i[t.charAt(e)];"number"==typeof o?(255&o)==o?r.push(o):(r.push(o>>>8),r.push(255&o)):r.push(a)}}return r}};var r,t,a=1,u=2,o=4,f=8,y={L:1,M:0,Q:3,H:2},e=0,n=1,c=2,g=3,l=4,h=5,s=6,v=7,B=(r=[[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50],[6,30,54],[6,32,58],[6,34,62],[6,26,46,66],[6,26,48,70],[6,26,50,74],[6,30,54,78],[6,30,56,82],[6,30,58,86],[6,34,62,90],[6,28,50,72,94],[6,26,50,74,98],[6,30,54,78,102],[6,28,54,80,106],[6,32,58,84,110],[6,30,58,86,114],[6,34,62,90,118],[6,26,50,74,98,122],[6,30,54,78,102,126],[6,26,52,78,104,130],[6,30,56,82,108,134],[6,34,60,86,112,138],[6,30,58,86,114,142],[6,34,62,90,118,146],[6,30,54,78,102,126,150],[6,24,50,76,102,128,154],[6,28,54,80,106,132,158],[6,32,58,84,110,136,162],[6,26,54,82,110,138,166],[6,30,58,86,114,142,170]],(t={}).getBCHTypeInfo=function(t){for(var r=t<<10;0<=d(r)-d(1335);)r^=1335<<d(r)-d(1335);return 21522^(t<<10|r)},t.getBCHTypeNumber=function(t){for(var r=t<<12;0<=d(r)-d(7973);)r^=7973<<d(r)-d(7973);return t<<12|r},t.getPatternPosition=function(t){return r[t-1]},t.getMaskFunction=function(t){switch(t){case e:return function(t,r){return(t+r)%2==0};case n:return function(t,r){return t%2==0};case c:return function(t,r){return r%3==0};case g:return function(t,r){return(t+r)%3==0};case l:return function(t,r){return(Math.floor(t/2)+Math.floor(r/3))%2==0};case h:return function(t,r){return t*r%2+t*r%3==0};case s:return function(t,r){return(t*r%2+t*r%3)%2==0};case v:return function(t,r){return(t*r%3+(t+r)%2)%2==0};default:throw"bad maskPattern:"+t}},t.getErrorCorrectPolynomial=function(t){for(var r=C([1],0),e=0;e<t;e+=1)r=r.multiply(C([1,w.gexp(e)],0));return r},t.getLengthInBits=function(t,r){if(1<=r&&r<10)switch(t){case a:return 10;case u:return 9;case o:case f:return 8;default:throw"mode:"+t}else if(r<27)switch(t){case a:return 12;case u:return 11;case o:return 16;case f:return 10;default:throw"mode:"+t}else{if(!(r<41))throw"type:"+r;switch(t){case a:return 14;case u:return 13;case o:return 16;case f:return 12;default:throw"mode:"+t}}},t.getLostPoint=function(t){for(var r=t.getModuleCount(),e=0,n=0;n<r;n+=1)for(var o=0;o<r;o+=1){for(var i=0,a=t.isDark(n,o),u=-1;u<=1;u+=1)if(!(n+u<0||r<=n+u))for(var f=-1;f<=1;f+=1)o+f<0||r<=o+f||0==u&&0==f||a==t.isDark(n+u,o+f)&&(i+=1);5<i&&(e+=3+i-5)}for(n=0;n<r-1;n+=1)for(o=0;o<r-1;o+=1){var c=0;t.isDark(n,o)&&(c+=1),t.isDark(n+1,o)&&(c+=1),t.isDark(n,o+1)&&(c+=1),t.isDark(n+1,o+1)&&(c+=1),0!=c&&4!=c||(e+=3)}for(n=0;n<r;n+=1)for(o=0;o<r-6;o+=1)t.isDark(n,o)&&!t.isDark(n,o+1)&&t.isDark(n,o+2)&&t.isDark(n,o+3)&&t.isDark(n,o+4)&&!t.isDark(n,o+5)&&t.isDark(n,o+6)&&(e+=40);for(o=0;o<r;o+=1)for(n=0;n<r-6;n+=1)t.isDark(n,o)&&!t.isDark(n+1,o)&&t.isDark(n+2,o)&&t.isDark(n+3,o)&&t.isDark(n+4,o)&&!t.isDark(n+5,o)&&t.isDark(n+6,o)&&(e+=40);var g=0;for(o=0;o<r;o+=1)for(n=0;n<r;n+=1)t.isDark(n,o)&&(g+=1);return e+=Math.abs(100*g/r/r-50)/5*10},t);function d(t){for(var r=0;0!=t;)r+=1,t>>>=1;return r}var w=function(){for(var r=new Array(256),e=new Array(256),t=0;t<8;t+=1)r[t]=1<<t;for(t=8;t<256;t+=1)r[t]=r[t-4]^r[t-5]^r[t-6]^r[t-8];for(t=0;t<255;t+=1)e[r[t]]=t;var n={glog:function(t){if(t<1)throw"glog("+t+")";return e[t]},gexp:function(t){for(;t<0;)t+=255;for(;256<=t;)t-=255;return r[t]}};return n}();function C(n,o){if(void 0===n.length)throw n.length+"/"+o;var r=function(){for(var t=0;t<n.length&&0==n[t];)t+=1;for(var r=new Array(n.length-t+o),e=0;e<n.length-t;e+=1)r[e]=n[e+t];return r}(),i={getAt:function(t){return r[t]},getLength:function(){return r.length},multiply:function(t){for(var r=new Array(i.getLength()+t.getLength()-1),e=0;e<i.getLength();e+=1)for(var n=0;n<t.getLength();n+=1)r[e+n]^=w.gexp(w.glog(i.getAt(e))+w.glog(t.getAt(n)));return C(r,0)},mod:function(t){if(i.getLength()-t.getLength()<0)return i;for(var r=w.glog(i.getAt(0))-w.glog(t.getAt(0)),e=new Array(i.getLength()),n=0;n<i.getLength();n+=1)e[n]=i.getAt(n);for(n=0;n<t.getLength();n+=1)e[n]^=w.gexp(w.glog(t.getAt(n))+r);return C(e,0).mod(t)}};return i}function p(){var e=[],o={writeByte:function(t){e.push(255&t)},writeShort:function(t){o.writeByte(t),o.writeByte(t>>>8)},writeBytes:function(t,r,e){r=r||0,e=e||t.length;for(var n=0;n<e;n+=1)o.writeByte(t[n+r])},writeString:function(t){for(var r=0;r<t.length;r+=1)o.writeByte(t.charCodeAt(r))},toByteArray:function(){return e},toString:function(){var t="";t+="[";for(var r=0;r<e.length;r+=1)0<r&&(t+=","),t+=e[r];return t+="]"}};return o}var k,A,b=(k=[[1,26,19],[1,26,16],[1,26,13],[1,26,9],[1,44,34],[1,44,28],[1,44,22],[1,44,16],[1,70,55],[1,70,44],[2,35,17],[2,35,13],[1,100,80],[2,50,32],[2,50,24],[4,25,9],[1,134,108],[2,67,43],[2,33,15,2,34,16],[2,33,11,2,34,12],[2,86,68],[4,43,27],[4,43,19],[4,43,15],[2,98,78],[4,49,31],[2,32,14,4,33,15],[4,39,13,1,40,14],[2,121,97],[2,60,38,2,61,39],[4,40,18,2,41,19],[4,40,14,2,41,15],[2,146,116],[3,58,36,2,59,37],[4,36,16,4,37,17],[4,36,12,4,37,13],[2,86,68,2,87,69],[4,69,43,1,70,44],[6,43,19,2,44,20],[6,43,15,2,44,16],[4,101,81],[1,80,50,4,81,51],[4,50,22,4,51,23],[3,36,12,8,37,13],[2,116,92,2,117,93],[6,58,36,2,59,37],[4,46,20,6,47,21],[7,42,14,4,43,15],[4,133,107],[8,59,37,1,60,38],[8,44,20,4,45,21],[12,33,11,4,34,12],[3,145,115,1,146,116],[4,64,40,5,65,41],[11,36,16,5,37,17],[11,36,12,5,37,13],[5,109,87,1,110,88],[5,65,41,5,66,42],[5,54,24,7,55,25],[11,36,12,7,37,13],[5,122,98,1,123,99],[7,73,45,3,74,46],[15,43,19,2,44,20],[3,45,15,13,46,16],[1,135,107,5,136,108],[10,74,46,1,75,47],[1,50,22,15,51,23],[2,42,14,17,43,15],[5,150,120,1,151,121],[9,69,43,4,70,44],[17,50,22,1,51,23],[2,42,14,19,43,15],[3,141,113,4,142,114],[3,70,44,11,71,45],[17,47,21,4,48,22],[9,39,13,16,40,14],[3,135,107,5,136,108],[3,67,41,13,68,42],[15,54,24,5,55,25],[15,43,15,10,44,16],[4,144,116,4,145,117],[17,68,42],[17,50,22,6,51,23],[19,46,16,6,47,17],[2,139,111,7,140,112],[17,74,46],[7,54,24,16,55,25],[34,37,13],[4,151,121,5,152,122],[4,75,47,14,76,48],[11,54,24,14,55,25],[16,45,15,14,46,16],[6,147,117,4,148,118],[6,73,45,14,74,46],[11,54,24,16,55,25],[30,46,16,2,47,17],[8,132,106,4,133,107],[8,75,47,13,76,48],[7,54,24,22,55,25],[22,45,15,13,46,16],[10,142,114,2,143,115],[19,74,46,4,75,47],[28,50,22,6,51,23],[33,46,16,4,47,17],[8,152,122,4,153,123],[22,73,45,3,74,46],[8,53,23,26,54,24],[12,45,15,28,46,16],[3,147,117,10,148,118],[3,73,45,23,74,46],[4,54,24,31,55,25],[11,45,15,31,46,16],[7,146,116,7,147,117],[21,73,45,7,74,46],[1,53,23,37,54,24],[19,45,15,26,46,16],[5,145,115,10,146,116],[19,75,47,10,76,48],[15,54,24,25,55,25],[23,45,15,25,46,16],[13,145,115,3,146,116],[2,74,46,29,75,47],[42,54,24,1,55,25],[23,45,15,28,46,16],[17,145,115],[10,74,46,23,75,47],[10,54,24,35,55,25],[19,45,15,35,46,16],[17,145,115,1,146,116],[14,74,46,21,75,47],[29,54,24,19,55,25],[11,45,15,46,46,16],[13,145,115,6,146,116],[14,74,46,23,75,47],[44,54,24,7,55,25],[59,46,16,1,47,17],[12,151,121,7,152,122],[12,75,47,26,76,48],[39,54,24,14,55,25],[22,45,15,41,46,16],[6,151,121,14,152,122],[6,75,47,34,76,48],[46,54,24,10,55,25],[2,45,15,64,46,16],[17,152,122,4,153,123],[29,74,46,14,75,47],[49,54,24,10,55,25],[24,45,15,46,46,16],[4,152,122,18,153,123],[13,74,46,32,75,47],[48,54,24,14,55,25],[42,45,15,32,46,16],[20,147,117,4,148,118],[40,75,47,7,76,48],[43,54,24,22,55,25],[10,45,15,67,46,16],[19,148,118,6,149,119],[18,75,47,31,76,48],[34,54,24,34,55,25],[20,45,15,61,46,16]],(A={}).getRSBlocks=function(t,r){var e=function(t,r){switch(r){case y.L:return k[4*(t-1)+0];case y.M:return k[4*(t-1)+1];case y.Q:return k[4*(t-1)+2];case y.H:return k[4*(t-1)+3];default:return}}(t,r);if(void 0===e)throw"bad rs block @ typeNumber:"+t+"/errorCorrectionLevel:"+r;for(var n,o,i=e.length/3,a=[],u=0;u<i;u+=1)for(var f=e[3*u+0],c=e[3*u+1],g=e[3*u+2],l=0;l<f;l+=1)a.push((n=g,o=void 0,(o={}).totalCount=c,o.dataCount=n,o));return a},A),M=function(){var e=[],n=0,o={getBuffer:function(){return e},getAt:function(t){var r=Math.floor(t/8);return 1==(e[r]>>>7-t%8&1)},put:function(t,r){for(var e=0;e<r;e+=1)o.putBit(1==(t>>>r-e-1&1))},getLengthInBits:function(){return n},putBit:function(t){var r=Math.floor(n/8);e.length<=r&&e.push(0),t&&(e[r]|=128>>>n%8),n+=1}};return o},x=function(t){var r=a,n=t,e={getMode:function(){return r},getLength:function(t){return n.length},write:function(t){for(var r=n,e=0;e+2<r.length;)t.put(o(r.substring(e,e+3)),10),e+=3;e<r.length&&(r.length-e==1?t.put(o(r.substring(e,e+1)),4):r.length-e==2&&t.put(o(r.substring(e,e+2)),7))}},o=function(t){for(var r=0,e=0;e<t.length;e+=1)r=10*r+i(t.charAt(e));return r},i=function(t){if("0"<=t&&t<="9")return t.charCodeAt(0)-"0".charCodeAt(0);throw"illegal char :"+t};return e},m=function(t){var r=u,n=t,e={getMode:function(){return r},getLength:function(t){return n.length},write:function(t){for(var r=n,e=0;e+1<r.length;)t.put(45*o(r.charAt(e))+o(r.charAt(e+1)),11),e+=2;e<r.length&&t.put(o(r.charAt(e)),6)}},o=function(t){if("0"<=t&&t<="9")return t.charCodeAt(0)-"0".charCodeAt(0);if("A"<=t&&t<="Z")return t.charCodeAt(0)-"A".charCodeAt(0)+10;switch(t){case" ":return 36;case"$":return 37;case"%":return 38;case"*":return 39;case"+":return 40;case"-":return 41;case".":return 42;case"/":return 43;case":":return 44;default:throw"illegal char :"+t}};return e},L=function(t){var r=o,e=i.stringToBytes(t),n={getMode:function(){return r},getLength:function(t){return e.length},write:function(t){for(var r=0;r<e.length;r+=1)t.put(e[r],8)}};return n},D=function(t){var r=f,e=i.stringToBytesFuncs.SJIS;if(!e)throw"sjis not supported.";!function(){var t=e("友");if(2!=t.length||38726!=(t[0]<<8|t[1]))throw"sjis not supported."}();var o=e(t),n={getMode:function(){return r},getLength:function(t){return~~(o.length/2)},write:function(t){for(var r=o,e=0;e+1<r.length;){var n=(255&r[e])<<8|255&r[e+1];if(33088<=n&&n<=40956)n-=33088;else{if(!(57408<=n&&n<=60351))throw"illegal char at "+(e+1)+"/"+n;n-=49472}n=192*(n>>>8&255)+(255&n),t.put(n,13),e+=2}if(e<r.length)throw"illegal char at "+(e+1)}};return n},S=function(t){var e=t,n=0,o=0,i=0,r={read:function(){for(;i<8;){if(n>=e.length){if(0==i)return-1;throw"unexpected end of file./"+i}var t=e.charAt(n);if(n+=1,"="==t)return i=0,-1;t.match(/^\s$/)||(o=o<<6|a(t.charCodeAt(0)),i+=6)}var r=o>>>i-8&255;return i-=8,r}},a=function(t){if(65<=t&&t<=90)return t-65;if(97<=t&&t<=122)return t-97+26;if(48<=t&&t<=57)return t-48+52;if(43==t)return 62;if(47==t)return 63;throw"c:"+t};return r},I=function(t,r,e){for(var n=function(t,r){var n=t,o=r,l=new Array(t*r),e={setPixel:function(t,r,e){l[r*n+t]=e},write:function(t){t.writeString("GIF87a"),t.writeShort(n),t.writeShort(o),t.writeByte(128),t.writeByte(0),t.writeByte(0),t.writeByte(0),t.writeByte(0),t.writeByte(0),t.writeByte(255),t.writeByte(255),t.writeByte(255),t.writeString(","),t.writeShort(0),t.writeShort(0),t.writeShort(n),t.writeShort(o),t.writeByte(0);var r=i(2);t.writeByte(2);for(var e=0;255<r.length-e;)t.writeByte(255),t.writeBytes(r,e,255),e+=255;t.writeByte(r.length-e),t.writeBytes(r,e,r.length-e),t.writeByte(0),t.writeString(";")}},i=function(t){for(var r=1<<t,e=1+(1<<t),n=t+1,o=h(),i=0;i<r;i+=1)o.add(String.fromCharCode(i));o.add(String.fromCharCode(r)),o.add(String.fromCharCode(e));var a=p(),u=function(t){var e=t,n=0,o=0,r={write:function(t,r){if(t>>>r!=0)throw"length over";for(;8<=n+r;)e.writeByte(255&(t<<n|o)),r-=8-n,t>>>=8-n,n=o=0;o|=t<<n,n+=r},flush:function(){0<n&&e.writeByte(o)}};return r}(a);u.write(r,n);var f=0,c=String.fromCharCode(l[f]);for(f+=1;f<l.length;){var g=String.fromCharCode(l[f]);f+=1,o.contains(c+g)?c+=g:(u.write(o.indexOf(c),n),o.size()<4095&&(o.size()==1<<n&&(n+=1),o.add(c+g)),c=g)}return u.write(o.indexOf(c),n),u.write(e,n),u.flush(),a.toByteArray()},h=function(){var r={},e=0,n={add:function(t){if(n.contains(t))throw"dup key:"+t;r[t]=e,e+=1},size:function(){return e},indexOf:function(t){return r[t]},contains:function(t){return void 0!==r[t]}};return n};return e}(t,r),o=0;o<r;o+=1)for(var i=0;i<t;i+=1)n.setPixel(i,o,e(i,o));var a=p();n.write(a);for(var u=function(){function e(t){a+=String.fromCharCode(r(63&t))}var n=0,o=0,i=0,a="",t={},r=function(t){if(t<0);else{if(t<26)return 65+t;if(t<52)return t-26+97;if(t<62)return t-52+48;if(62==t)return 43;if(63==t)return 47}throw"n:"+t};return t.writeByte=function(t){for(n=n<<8|255&t,o+=8,i+=1;6<=o;)e(n>>>o-6),o-=6},t.flush=function(){if(0<o&&(e(n<<6-o),o=n=0),i%3!=0)for(var t=3-i%3,r=0;r<t;r+=1)a+="="},t.toString=function(){return a},t}(),f=a.toByteArray(),c=0;c<f.length;c+=1)u.writeByte(f[c]);return u.flush(),"data:image/gif;base64,"+u};return i}();qrcode.stringToBytesFuncs["UTF-8"]=function(t){return function(t){for(var r=[],e=0;e<t.length;e++){var n=t.charCodeAt(e);n<128?r.push(n):n<2048?r.push(192|n>>6,128|63&n):n<55296||57344<=n?r.push(224|n>>12,128|n>>6&63,128|63&n):(e++,n=65536+((1023&n)<<10|1023&t.charCodeAt(e)),r.push(240|n>>18,128|n>>12&63,128|n>>6&63,128|63&n))}return r}(t)},function(t){"function"==typeof define&&define.amd?define([],t):"object"==typeof exports&&(module.exports=t())}(function(){return qrcode});

// ---------------------------------------------------------- subscription
// Misub-style subscription groups, aligned with the patch panel: a head
// card with search, one card per group, and dialogs for editing, node
// links, the QR code, and copying a subscription link per format. All
// text comes from the language packs (sub.* keys); region names come
// from Intl.DisplayNames, with short-name overrides matching the
// backend catalog where the Intl name is long (Hong Kong, UAE).

const subState = {
  groups: [],
  regions: [],
  formats: [],
  loaded: false,
  search: "",
  nodeByRegion: new Map(),
};

// The eight formats of subscription.AllFormats(), with the label key and
// icon the copy dialog shows for each.
const SUB_FORMATS = [
  { id: "default", label: "sub.fmt_default", icon: "link" },
  { id: "clash", label: "sub.fmt_clash", icon: "link" },
  { id: "singbox", label: "sub.fmt_singbox", icon: "box" },
  { id: "singbox-legacy", label: "sub.fmt_singbox_legacy", icon: "box" },
  { id: "surge", label: "sub.fmt_surge", icon: "bolt" },
  { id: "loon", label: "sub.fmt_loon", icon: "tri" },
  { id: "v2ray", label: "sub.fmt_v2ray", icon: "code" },
  { id: "quantumultx", label: "sub.fmt_quantumultx", icon: "monitor" },
];

const REGION_NAMES_ZH = typeof Intl.DisplayNames === "function"
  ? new Intl.DisplayNames(["zh-CN"], { type: "region" }) : null;
const REGION_NAME_OVERRIDES = {
  zh: { HK: "香港", MO: "澳门", AE: "阿联酋", PS: "巴勒斯坦" },
  en: { HK: "Hong Kong", MO: "Macau", PS: "Palestine" },
};

function regionFlag(code) {
  code = (code || "").toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return "";
  return String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

function regionName(code, inLang = lang) {
  code = (code || "").toUpperCase();
  const override = REGION_NAME_OVERRIDES[inLang]?.[code];
  if (override) return override;
  try {
    const names = inLang === "zh" ? REGION_NAMES_ZH : REGION_NAMES;
    return (names && names.of(code)) || code;
  } catch {
    return code;
  }
}

// A node's display name in the current language; the name inside a
// copied link is always flag + Chinese name, as the backend generates.
function nodeDisplayName(node) {
  const region = node.region || {};
  const name = (lang === "zh" ? region.name_zh : region.name_en)
    || regionName(region.code);
  return `${regionFlag(region.code)} ${name}`.trim();
}

function nodeLinkName(node) {
  const region = node.region || {};
  const name = region.name_zh || regionName(region.code, "zh");
  return `${regionFlag(region.code)} ${name}`.trim();
}

function groupUrl(group, format) {
  const base = `${location.origin}/app/sub/${encodeURIComponent(group.id)}`;
  return format ? `${base}?format=${encodeURIComponent(format)}` : base;
}

function nodeLink(node) {
  const sni = node.sni || node.host;
  const query = new URLSearchParams({
    encryption: "none",
    security: "tls",
    sni,
    type: "ws",
    host: node.ws_host || sni,
    path: node.ws_path || "/",
  });
  const host = node.host.includes(":") ? `[${node.host}]` : node.host;
  return `vless://${node.uuid}@${host}:${node.port || 443}?${query}#${encodeURIComponent(nodeLinkName(node))}`;
}

// Copy with the patch panel's feedback: the button itself says Copied
// for a moment. Falls back to a hidden textarea where the clipboard API
// is unavailable (plain HTTP on a LAN address).
async function subCopy(text, btn) {
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch {
    const area = el("textarea", { text });
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    area.remove();
  }
  if (!ok) {
    toast(t("common.copy_unavailable"), true);
    return;
  }
  if (btn) {
    const label = btn.querySelector("span") || btn;
    const old = label.textContent;
    label.textContent = t("sub.copied_short");
    setTimeout(() => { label.textContent = old; }, 1500);
  }
}

async function loadSubscriptions() {
  const data = await api("GET", "/api/subscriptions");
  subState.groups = data.groups || [];
  subState.regions = data.regions || [];
  subState.formats = data.formats || [];
  subState.loaded = true;
  rememberNodes();
  renderSubscriptions();
}

function rememberNodes() {
  for (const group of subState.groups) {
    for (const node of group.nodes || []) {
      if (node.host && node.uuid) subState.nodeByRegion.set(node.region.code, node);
    }
  }
}

function groupRegions(group) {
  return (group.nodes || []).map((node) => node.region.code);
}

function renderSubscriptions() {
  const count = $("#sub-count");
  const list = $("#sub-list");
  if (!count || !list) return;
  count.textContent = String(subState.groups.length);
  list.replaceChildren();
  // No groups yet: only the head card with the search box shows.
  if (!subState.groups.length) return;
  const keyword = subState.search.trim().toLowerCase();
  const shown = subState.groups.filter((group) => {
    if (!keyword) return true;
    const haystack = [group.name, group.id, ...groupRegions(group).flatMap((code) => [
      code, regionName(code, "zh"), regionName(code, "en"),
    ])].join(" ").toLowerCase();
    return haystack.includes(keyword);
  });
  if (!shown.length) {
    list.append(el("p", { class: "muted", text: t("sub.no_match") }));
    return;
  }
  for (const group of shown) list.append(subGroupCard(group));
}

function subGroupCard(group) {
  const pending = Boolean(group._pending);
  const iconButton = (name, title, onclick, cls = "btn ghost icon") =>
    el("button", { class: cls, type: "button", title, "aria-label": title, disabled: pending, onclick }, icon(name));

  const toggle = el("input", { type: "checkbox" });
  toggle.checked = group.enabled !== false;
  toggle.disabled = pending;
  const toggleText = el("span", {
    class: "sub-switch-text",
    text: t(toggle.checked ? "sub.enabled" : "sub.disabled"),
  });
  toggle.addEventListener("change", async () => {
    const enabled = toggle.checked;
    group.enabled = enabled;
    toggleText.textContent = t(enabled ? "sub.enabled" : "sub.disabled");
    try {
      const saved = await api("POST", `/api/subscriptions/${encodeURIComponent(group.id)}/enabled`, { enabled });
      if (saved && saved.id) Object.assign(group, saved);
    } catch (error) {
      group.enabled = !enabled;
      toggle.checked = !enabled;
      toggleText.textContent = t(!enabled ? "sub.enabled" : "sub.disabled");
      reportError(error);
    }
  });

  return el("article", { class: "card sub-group-card" },
    el("span", { class: "chip", text: t("sub.group_tag") }),
    el("h3", { class: "sub-group-name", text: group.name }),
    el("p", { class: "muted", text: t("sub.region_nodes", { count: (group.nodes || []).length }) }),
    el("div", { class: "sub-group-actions" },
      iconButton("eye", t("sub.view_nodes"), () => openSubPreview(group)),
      iconButton("qr", t("sub.generate_qr"), () => openSubQr(group)),
      iconButton("edit", t("sub.edit"), () => openSubEditor(group)),
      iconButton("trash", t("sub.delete"), () => deleteSubGroup(group), "btn ghost icon danger")),
    el("div", { class: "sub-inner" },
      el("div", { class: "sub-row" },
        el("span", { text: t("sub.enabled_state") }),
        el("span", { class: "sub-switch-wrap" },
          el("label", { class: "switch" }, toggle, el("span")),
          toggleText))),
    el("div", { class: "sub-divider" }),
    el("button", {
      class: "btn primary sm sub-copy-btn", type: "button", disabled: pending,
      onclick: () => openSubCopy(group),
    }, icon("copy"), el("span", { text: t("sub.copy_sub") })));
}

async function deleteSubGroup(group) {
  if (!confirm(t("sub.delete_confirm", { name: group.name }))) return;
  const before = subState.groups;
  subState.groups = before.filter((g) => g.id !== group.id);
  renderSubscriptions();
  try {
    await api("DELETE", `/api/subscriptions/${encodeURIComponent(group.id)}`);
  } catch (error) {
    subState.groups = before;
    renderSubscriptions();
    reportError(error);
  }
}

// One dialog shape for the whole subscription page: folder avatar,
// title, subtitle, body, and Cancel/Confirm (or only Close).
function openSubDialog({ title, subtitle = "", body = [], confirmText, hideCancel = false, onConfirm }) {
  const dlg = el("dialog", { class: "sub-dialog", tabindex: "-1" });
  const cancelBtn = el("button", { class: "btn", type: "button", text: t("common.cancel") });
  cancelBtn.addEventListener("click", () => dlg.close());
  const okBtn = el("button", { class: "btn primary", type: "button", text: confirmText });
  okBtn.addEventListener("click", () => onConfirm(dlg, okBtn));
  dlg.append(el("div", { class: "dialog-body" },
    el("div", { class: "dialog-head" },
      el("span", { class: "avatar sub-avatar" }, icon("folder")),
      el("div", {},
        el("h3", { class: "sub-dialog-title", text: title }),
        subtitle ? el("p", { class: "muted small sub-dialog-sub", text: subtitle }) : null)),
    body,
    el("div", { class: "dialog-actions" }, hideCancel ? null : cancelBtn, okBtn)));
  dlg.addEventListener("close", () => dlg.remove());
  dlg.addEventListener("click", (event) => { if (event.target === dlg) dlg.close(); });
  document.body.append(dlg);
  dlg.showModal();
  // Keep focus on the dialog itself, not the name field, so opening the
  // editor does not pop up the input method on a phone.
  dlg.focus({ preventScroll: true });
  return dlg;
}

function openSubEditor(group) {
  const editing = Boolean(group);
  const nameInput = el("input", {
    type: "text",
    placeholder: t("sub.name_placeholder"),
    value: editing ? group.name : "",
  });
  // The native API keys a group by its ID and cannot rename it, so the
  // ID is editable only when creating; afterwards it is shown read-only.
  const idInput = el("input", {
    type: "text",
    placeholder: t("sub.id_placeholder"),
    value: editing ? group.id : "",
    maxlength: "32",
    disabled: editing,
    spellcheck: "false",
    autocapitalize: "off",
  });
  const selected = new Set(editing ? groupRegions(group) : []);
  const checks = new Map();
  const grid = el("div", { class: "sub-region-grid" });
  for (const code of subState.regions) {
    const input = el("input", { type: "checkbox" });
    input.checked = selected.has(code);
    checks.set(code, input);
    input.addEventListener("change", () => {
      if (input.checked) selected.add(code); else selected.delete(code);
    });
    const label = el("label", {
      class: "check",
      title: `${regionName(code, "zh")} · ${regionName(code, "en")} (${code})`,
    }, input, el("span", { text: `${regionFlag(code)} ${regionName(code)}` }));
    label.dataset.search = `${code} ${regionName(code, "zh")} ${regionName(code, "en")}`.toLowerCase();
    grid.append(label);
  }
  const regionSearch = el("input", { type: "search", placeholder: t("sub.search_region_placeholder") });
  regionSearch.addEventListener("input", () => {
    const keyword = regionSearch.value.trim().toLowerCase();
    for (const label of grid.children) {
      label.hidden = Boolean(keyword) && !label.dataset.search.includes(keyword);
    }
  });
  const setAll = (value) => {
    for (const code of subState.regions) {
      checks.get(code).checked = value;
      if (value) selected.add(code); else selected.delete(code);
    }
  };
  const selectButton = (key, value) => el("button", {
    class: "btn ghost sm sub-select-btn", type: "button", text: t(key),
    onclick: () => setAll(value),
  });

  const body = [
    el("label", { class: "field" }, el("span", { text: t("sub.name_label") }), nameInput),
    el("label", { class: "field" },
      el("span", { text: t("sub.id_label") }), idInput,
      el("span", { class: "muted small sub-field-hint", text: t(editing ? "sub.id_hint_edit" : "sub.id_hint") })),
    el("div", { class: "sub-divider tight" }),
    el("div", { class: "sub-tabs" }, el("span", { class: "sub-tab", text: t("sub.combined") })),
    el("div", { class: "sub-row" },
      el("strong", { text: t("sub.select_regions") }),
      el("span", {}, selectButton("sub.select_all", true), selectButton("sub.select_none", false))),
    el("div", { class: "sub-search flush" }, icon("search"), regionSearch),
    grid,
  ];

  openSubDialog({
    title: t(editing ? "sub.editor_edit" : "sub.editor_new"),
    subtitle: t("sub.editor_sub"),
    body,
    confirmText: t("sub.confirm"),
    onConfirm: (dlg) => {
      const name = nameInput.value.trim();
      const id = idInput.value.trim();
      const regions = subState.regions.filter((code) => selected.has(code));
      if (!name) { toast(t("sub.err_name"), true); nameInput.focus(); return; }
      if (!editing && id && !/^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$/.test(id)) {
        toast(t("sub.err_id"), true); idInput.focus(); return;
      }
      if (!regions.length) { toast(t("sub.err_regions"), true); return; }
      saveSubGroup({ group, name, id, regions });
      dlg.close();
    },
  });
}

// Optimistic save: the list updates and the dialog closes at once; a
// failed request rolls the list back and reports the error.
async function saveSubGroup({ group, name, id, regions }) {
  const editing = Boolean(group);
  const before = subState.groups;
  const optimistic = {
    id: editing ? group.id : (id || `tmp-${Date.now().toString(36)}`),
    name,
    enabled: editing ? group.enabled : true,
    nodes: regions.map((code) => subState.nodeByRegion.get(code)
      || { region: { code, name_zh: regionName(code, "zh"), name_en: regionName(code, "en") } }),
    _pending: !editing && !id,
  };
  subState.groups = editing
    ? before.map((g) => (g.id === group.id ? optimistic : g))
    : [optimistic, ...before];
  renderSubscriptions();
  try {
    const saved = editing
      ? await api("PUT", `/api/subscriptions/${encodeURIComponent(group.id)}`,
        { name, enabled: group.enabled, regions })
      : await api("POST", "/api/subscriptions",
        { id: id || undefined, name, enabled: true, regions });
    if (saved && saved.id) {
      subState.groups = subState.groups.map((g) => (g === optimistic ? saved : g));
      rememberNodes();
      renderSubscriptions();
    }
  } catch (error) {
    subState.groups = before;
    renderSubscriptions();
    reportError(error);
  }
}

function openSubPreview(group) {
  const nodes = group.nodes || [];
  const rows = nodes.map((node) => {
    const ready = Boolean(node.host && node.uuid);
    const btn = el("button", { class: "btn sm", type: "button", disabled: !ready });
    btn.append(el("span", { text: t("sub.copy_node_btn") }));
    btn.addEventListener("click", () => subCopy(nodeLink(node), btn));
    return el("div", { class: "sub-link-row" },
      el("span", { class: "sub-link-name", text: nodeDisplayName(node) }),
      el("span", { class: "chip", text: node.region.code }),
      btn);
  });
  openSubDialog({
    title: group.name,
    subtitle: t("sub.region_nodes", { count: nodes.length }),
    body: rows.length ? rows : [el("p", { class: "muted", text: t("sub.no_nodes") })],
    confirmText: t("common.close"),
    hideCancel: true,
    onConfirm: (dlg) => dlg.close(),
  });
}

function openSubQr(group) {
  const url = groupUrl(group);
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  const count = qr.getModuleCount();
  const scale = 8;
  const canvas = el("canvas", { class: "sub-qr-canvas", width: count * scale, height: count * scale });
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#000000";
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.isDark(row, col)) ctx.fillRect(col * scale, row * scale, scale, scale);
    }
  }
  const linkInput = el("input", { type: "text", readonly: true, value: url, class: "mono" });
  linkInput.addEventListener("focus", () => linkInput.select());
  openSubDialog({
    title: group.name,
    subtitle: t("sub.qr_subtitle"),
    body: [
      el("div", { class: "sub-qr-wrap" }, canvas),
      el("label", { class: "field" }, el("span", { text: t("sub.link") }), linkInput),
    ],
    confirmText: t("common.close"),
    hideCancel: true,
    onConfirm: (dlg) => dlg.close(),
  });
}

function openSubCopy(group) {
  const known = new Map(SUB_FORMATS.map((format) => [format.id, format]));
  const formats = (subState.formats.length ? subState.formats : SUB_FORMATS.map((f) => f.id))
    .map((id) => known.get(id) || { id, label: null, icon: "link" });
  const rows = formats.map((format) => {
    const btn = el("button", { class: "btn sm sub-fmt-copy", type: "button" });
    btn.append(el("span", { text: t("common.copy") }));
    btn.addEventListener("click", () => subCopy(groupUrl(group, format.id), btn));
    return el("div", { class: "sub-fmt-row" },
      el("span", { class: "sub-fmt-icon" }, icon(format.icon)),
      el("span", { class: "sub-fmt-name", text: format.label ? t(format.label) : format.id }),
      btn);
  });
  openSubDialog({
    title: t("sub.copy_title"),
    body: [
      el("p", { class: "muted sub-copy-note", text: t("sub.copy_note1") }),
      el("p", { class: "muted sub-copy-note", text: t("sub.copy_note2") }),
      ...rows,
    ],
    confirmText: t("sub.confirm"),
    onConfirm: (dlg) => dlg.close(),
  });
}

$("#sub-add")?.addEventListener("click", () => openSubEditor(null));
$("#sub-search")?.addEventListener("input", (event) => {
  subState.search = event.target.value;
  renderSubscriptions();
});

// ------------------------------------------------------------ navigation

function showView(name) {
  if (!document.getElementById("view-" + name)) name = "overview";
  state.view = name;
  if (location.hash !== "#" + name) history.replaceState(null, "", "#" + name);
  for (const item of document.querySelectorAll(".nav-item")) item.classList.toggle("active", item.dataset.view === name);
  for (const view of document.querySelectorAll(".view")) view.hidden = view.id !== "view-" + name;
  const [title, sub] = PAGES[name];
  $("#page-title").textContent = title;
  $("#page-sub").textContent = sub;
  $("#page-sub").hidden = !sub;
  document.title = `${title} · Arman VPN`;
  if (name === "settings") loadSettings().catch(reportError);
  if (name === "accounts") loadAccounts().catch(reportError);
  if (name === "locations") loadLocations().catch(reportError);
  if (name === "logs") renderLogs(true);
  syncConnections();
  if (name === "help") renderHelp();
  if (name === "subscription") loadSubscriptions().catch(reportError);
}

// --------------------------------------------------------------- session

async function checkSession() {
  const info = await api("GET", "/api/session");
  $("#logout").hidden = !info.login_required;
  if (!info.authenticated) {
    showLogin(info.app_only);
    return false;
  }
  $("#login-view").hidden = true;
  $("#app").hidden = false;
  return true;
}

// The warnings above every page: a dashboard without a password, and a
// proxy open to the network without one, each with a button to the field.
function renderWarnings(s) {
  const warnings = [];
  if (!s.dashboard.login_required) {
    warnings.push([s.dashboard.exposed_without_login
      ? t("overview.banner_dashboard_open")
      : t("overview.banner_dashboard_no_password"),
    t("overview.banner_set_password"), "set-dashboard", 'input[name="dashboard.username"]']);
  }
  if (s.dashboard.socks_exposed_without_login) {
    warnings.push([t("overview.banner_proxy_open"),
      t("overview.banner_set_login"), "set-local", 'input[name="dashboard.username"]']);
  }
  const banner = $("#banner");
  banner.hidden = warnings.length === 0;
  // Rebuilt only when it changes: the status is read every few seconds.
  const key = warnings.map((w) => w[0]).join("|");
  if (banner.dataset.key === key) return;
  banner.dataset.key = key;
  banner.replaceChildren(...warnings.map(([text, action, section, field]) =>
    el("div", { class: "banner-row" },
      icon("alert"),
      el("span", { text }),
      el("button", { type: "button", class: "btn sm", text: action, onclick: () => openSettingsSection(section, field) }))));
}

// Opens Settings at a section and puts the cursor in a field there.
function openSettingsSection(section, field) {
  showView("settings");
  setTimeout(() => {
    const target = document.getElementById(section);
    if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    const input = field && document.querySelector(`#settings-form ${field}`);
    if (input) input.focus({ preventScroll: true });
  }, 400);
}

// appOnly: no password exists (the phone); only the app's sign-in link
// opens the dashboard, so the form gives way to that hint.
function showLogin(appOnly = false) {
  $("#app").hidden = true;
  $("#login-view").hidden = false;
  for (const node of $("#login-form").querySelectorAll("input, button, label")) node.hidden = appOnly;
  $("#login-error").textContent = appOnly ? t("login.app_only") : "";
  stopPolling();
}

$("#login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  $("#login-error").textContent = "";
  try {
    await api("POST", "/api/session", { username: form.username.value.trim(), password: form.password.value });
    form.password.value = "";
    await start();
  } catch (error) {
    $("#login-error").textContent = error.message === "wrong username or password" ? t("login.wrong") : error.message;
  }
});

$("#logout").addEventListener("click", async () => {
  try { await api("DELETE", "/api/session"); } catch { /* ignore */ }
  showLogin();
});

// ---------------------------------------------------------------- status

async function loadStatus() {
  state.status = await api("GET", "/api/status");
  state.threshold = state.status.switch_threshold_percent || 95;
  renderStatus();
}

function renderStatus() {
  const s = state.status;
  if (!s) return;
  const phase = s.state.phase;
  const label = PHASE_LABELS[phase] ? t(PHASE_LABELS[phase]) : phase;

  $("#version-tag").textContent = s.version ? `Arman VPN ${s.version}` : "";
  const pill = $("#state-pill");
  const asleep = phase === "running" && s.proxy && s.proxy.sleeping_since;
  // A sleeping proxy has its own look everywhere: it is not connected.
  const look = asleep ? "sleeping" : phase;
  pill.className = "pill " + look;
  pill.textContent = asleep ? t("overview.sleeping") : label;
  $("#mini-status").className = "mini-status " + look;
  // The recommended location shows the flag of the country it leaves from.
  // So does WARP alone, which has no location of Mozilla's; before the
  // exit is known it shows no flag.
  const warpOnly = Boolean(s.proxy && s.proxy.selection_source === "warp_only");
  const exitCode = s.exit && s.exit.country_code;
  const placeCode = warpOnly ? exitCode : s.proxy && (s.proxy.country_code || "").toUpperCase() === "REC" && exitCode ? exitCode : s.proxy && s.proxy.country_code;
  const placeFlag = s.proxy && placeCode ? [flag(placeCode)] : [];
  $("#mini-flag").replaceChildren(...placeFlag, el("span", { class: "dot" }));
  $("#hero-flag").replaceChildren(...(phase === "running" ? placeFlag : []));
  $("#mini-title").textContent = asleep ? t("overview.sleeping") : label;
  $("#mini-sub").textContent = s.proxy ? (asleep ? t("overview.wakes_on_use", { place: placeName(s.proxy) }) : placeName(s.proxy)) : stateMessage(s.state);

  renderWarnings(s);

  const needSignIn = (s.accounts.reauth_required || 0) + (s.accounts.unavailable || 0);
  $("#nav-accounts-badge").hidden = needSignIn === 0;
  $("#nav-accounts-badge").textContent = String(needSignIn);

  // Hero.
  $("#hero-pulse").className = "pulse " + look;
  const sleeping = asleep;
  const viaWarp = Boolean(s.warp && s.warp.active);
  $("#hero-eyebrow").textContent = sleeping ? t("overview.sleeping_wakes")
    : phase !== "running" ? t("overview.proxy_status")
    : warpOnly ? t("overview.connected_warp_only")
    : viaWarp ? t("overview.connected_mozilla_warp")
    : t("overview.connected_mozilla");
  $("#hero-title").textContent = phase === "running" ? placeName(s.proxy) || t("overview.connected") : label;
  let message = phase === "running" ? (warpOnly ? "Cloudflare WARP" : s.proxy ? s.proxy.upstream : "") : stateMessage(s.state);
  if (s.state.retry_at && phase !== "running") message += t("overview.next_attempt", { time: relative(s.state.retry_at) });
  if (s.pass && s.pass.last_error) message += t("overview.last_renewal_error", { error: s.pass.last_error });
  if (phase === "off") message = t("overview.turned_off_msg");
  if (sleeping) message = t("overview.sleeping_msg", { time: relative(s.proxy.sleeping_since) });
  $("#hero-message").textContent = message;
  const chips = $("#hero-chips");
  chips.replaceChildren();
  if (s.proxy) {
    // Node.append writes null as the text "null"; leave absent chips out.
    chips.append(...[
      el("span", { class: "chip copy", title: t("overview.copy_proxy_addr"), onclick: () => copyText(s.proxy.listen) }, icon("copy"), t("overview.proxy_chip", { listen: s.proxy.listen })),
      s.proxy.login_required ? el("span", { class: "chip ok", title: t("overview.login_required_title") }, icon("lock"), t("overview.login_required_chip")) : null,
      el("span", { class: "chip accent", text: { h3: "HTTP/3 · QUIC", h1: "HTTP/1.1 · TLS" }[s.proxy.transport] || "HTTP/2 · TLS" }),
      s.exit ? ipChip(s.exit) : null,
    ].filter(Boolean));
  }
  if (s.upstream_proxy) chips.append(el("span", { class: "chip ok", title: t("overview.upstream_title", { proxy: s.upstream_proxy }) }, icon("lan"), t("overview.upstream_on")));
  if (s.warp && s.warp.only) chips.append(el("span", { class: "chip warn", title: t("overview.warp_only_title") }, icon("cloud"), t("overview.warp_only")));
  else if (s.warp && s.warp.active) chips.append(el("span", { class: "chip ok", title: t("overview.through_warp_title") }, icon("cloud"), t("overview.through_warp")));
  $("#run-test").disabled = phase !== "running" || state.testing;
  $("#power span").textContent = phase === "off" ? t("overview.turn_on") : t("overview.turn_off");
  $("#power").classList.toggle("primary", phase === "off");
  $("#restart-proxy").disabled = phase === "off";

  // KPIs.
  const active = s.active_account;
  const percent = active ? usagePercent(active.usage) : null;
  const gauge = $("#gauge-fill");
  const circumference = 2 * Math.PI * 17;
  gauge.setAttribute("stroke-dasharray", `${((percent ?? 0) / 100) * circumference} ${circumference}`);
  gauge.setAttribute("class", "gauge-fill " + (percent === null ? "" : levelClass(percent, state.threshold)));
  $("#kpi-usage").textContent = percent === null ? (active && active.usage && active.usage.unlimited ? "∞" : "–") : `${percent.toFixed(0)}%`;
  $("#kpi-usage-sub").textContent = active ? active.name : s.accounts.total ? t("overview.no_active_account") : t("overview.add_account_to_start");
  $("#kpi-account").title = s.accounts.total ? t("overview.accounts_ready", { ready: s.accounts.ready || 0, total: s.accounts.total, threshold: state.threshold }) : "";
  const test = s.last_test;
  $("#kpi-latency").textContent = test && test.ok ? `${test.total_ms} ms` : "–";
  $("#kpi-latency-sub").textContent = test ? (test.ok ? t("overview.tested_at", { time: relative(test.at) }) : t("overview.last_test_failed")) : t("overview.run_test_hint");
  renderSpeed(s.traffic);
  $("#kpi-uptime-label").textContent = asleep ? t("overview.asleep_for") : t("overview.uptime");
  $("#kpi-uptime").textContent = s.proxy ? duration(asleep ? s.proxy.sleeping_since : s.proxy.started_at) : "–";
  $("#kpi-uptime-sub").textContent = asleep ? t("overview.no_session_up", { duration: duration(s.proxy.started_at) })
    : s.pass && s.pass.proxy_pass_expires_at ? t("overview.pass_renews", { time: relative(s.pass.proxy_pass_expires_at) }) : "";

  // Active account card.
  const box = $("#active-account");
  box.replaceChildren();
  if (active) {
    box.append(
      el("div", { class: "account-hero" },
        el("div", { class: "avatar", text: (active.name || "?").charAt(0).toUpperCase() }),
        el("div", {},
          el("div", { class: "account-name", text: active.name }),
          el("div", { class: "account-meta" },
            el("span", { class: "chip " + active.status, text: statusLabel(active) }),
            active.email && active.email !== active.name ? el("span", { text: active.email }) : null))),
      quotaBar(active.usage, state.threshold),
    );
  } else {
    box.append(el("p", { class: "muted", text: s.accounts.total ? t("overview.no_account_active_now") : t("overview.no_accounts_yet_hint") }));
  }

  // Proxy facts.
  const facts = $("#proxy-facts");
  facts.replaceChildren();
  if (s.proxy) {
    fact(facts, "SOCKS5", s.proxy.listen + (s.proxy.login_required ? t("overview.login_required_suffix") : ""), true);
    fact(facts, t("overview.fact_location"), placeName(s.proxy) || t("common.unknown"));
    fact(facts, t("overview.fact_server"), s.proxy.upstream, true);
    fact(facts, t("overview.fact_selected_by"), t("overview.source_" + (s.proxy.selection_source || "")) === "overview.source_" + (s.proxy.selection_source || "") ? (s.proxy.selection_source || "").replaceAll("_", " ") : t("overview.source_" + (s.proxy.selection_source || "")));
    fact(facts, t("overview.fact_running_since"), formatTime(s.proxy.started_at));
  } else {
    fact(facts, t("overview.fact_state"), stateMessage(s.state));
  }
  if (s.pass) fact(facts, t("overview.fact_proxy_pass"), t(s.pass.accepting ? "overview.fact_pass_valid" : "overview.fact_pass_invalid", { time: formatTime(s.pass.proxy_pass_expires_at) }));
  fact(facts, t("overview.fact_data_folder"), s.data_dir, true);

  renderNotices(s.notices);
  renderTest(test);
  renderRecentLog();
}

// Notices explain requests refused in the last five minutes because of a
// limit (a port Mozilla's proxy refuses, UDP); the server sends only those.
// Each one shows the latest destinations and can be closed on its own;
// closing hides it until the next refusal of the same kind.
const NOTICE_TEXT = {
  port: (n) => [t("overview.notice_port_title", { detail: n.detail }), t("overview.notice_ports"), "help-ports"],
  command: (n) => [t("overview.notice_command_title", { detail: n.detail }), t("overview.notice_unsupported"), "help-udp"],
  loop: () => [t("overview.notice_loop_title"), t("overview.notice_loop"), "help-loop"],
};

function noticeKey(n) {
  return `${n.kind}:${n.detail}`;
}

function noticesClosed() {
  try {
    return JSON.parse(localStorage.getItem("fvpn-notices-closed") || "{}") || {};
  } catch {
    return {};
  }
}

function closeNotice(n) {
  const closed = noticesClosed();
  closed[noticeKey(n)] = n.last;
  try { localStorage.setItem("fvpn-notices-closed", JSON.stringify(closed)); } catch { /* storage unavailable */ }
  renderNotices(state.status && state.status.notices);
}

function renderNotices(notices) {
  const box = $("#notices");
  const closed = noticesClosed();
  const shown = (notices || []).filter((n) => NOTICE_TEXT[n.kind] && Date.parse(n.last) > (Date.parse(closed[noticeKey(n)]) || 0));
  box.hidden = shown.length === 0;
  box.replaceChildren(...shown.slice(0, 3).map((n) => {
    const [title, text, anchor] = NOTICE_TEXT[n.kind](n);
    const times = n.count > 1 ? t("overview.notice_times", { count: n.count, time: relative(n.last) }) : relative(n.last);
    const hosts = n.hosts && n.hosts.length ? el("div", { class: "notice-hosts" },
      el("span", { class: "muted", text: n.hosts.length > 1 ? t("overview.notice_destinations") : t("overview.notice_destination") }),
      ...n.hosts.map((h) => el("code", { text: n.kind === "port" ? hostPort(h, n.detail) : h }))) : null;
    return el("div", { class: "notice" },
      icon("alert"),
      el("div", { class: "notice-body" },
        el("div", {}, el("strong", { text: title }), el("span", { class: "muted", text: ` · ${times}` })),
        hosts,
        el("div", { class: "muted" }, text + " ",
          el("a", { href: "#help", onclick: (event) => { event.preventDefault(); openHelp(anchor); }, text: t("nav.help") }))),
      el("button", { type: "button", class: "btn ghost icon sm notice-close", title: t("common.hide"), "aria-label": t("overview.notice_hide"), onclick: () => closeNotice(n) },
        el("span", { text: "×" })));
  }));
}

// hostPort joins a destination and port, with brackets for IPv6.
function hostPort(host, port) {
  return host.includes(":") ? `[${host}]:${port}` : `${host}:${port}`;
}

// The Help page's connection card shows the SOCKS5 address and a share
// link (socks://base64(user:password)@host:port#name, as v2rayN and v2rayNG
// export it) built from the settings. A proxy listening on all addresses is
// shown with the address this dashboard was opened at.
async function renderHelp() {
  let proxy = state.settings && state.settings.config.proxy;
  if (!proxy) {
    try {
      proxy = (await api("GET", "/api/settings")).config.proxy;
    } catch {
      return;
    }
  }
  const listen = proxy.listen || "127.0.0.1:10810";
  const cut = listen.lastIndexOf(":");
  let host = listen.slice(0, cut).replace(/^\[|\]$/g, "");
  const port = listen.slice(cut + 1);
  if (host === "" || host === "0.0.0.0" || host === "::") {
    host = ["localhost", "127.0.0.1", "[::1]", ""].includes(location.hostname) ? "127.0.0.1" : location.hostname.replace(/^\[|\]$/g, "");
  }
  const hostPart = host.includes(":") ? `[${host}]` : host;
  const address = `${hostPart}:${port}`;
  const userinfo = base64(`${proxy.username || ""}:${proxy.password || ""}`).replace(/=+$/, "");
  const link = `socks://${userinfo}@${address}#${encodeURIComponent("Arman VPN")}`;
  $("#help-socks-addr").textContent = address;
  // The password stays out of sight; the copied link has it.
  $("#help-socks-link").textContent = proxy.password ? `socks://…@${address}#Arman VPN` : `socks://${userinfo}@${address}#Arman VPN`;
  $("#help-copy-addr").onclick = () => copyText(address);
  $("#help-copy-link").onclick = () => copyText(link, t("help.copy_link_label"));
}

function base64(text) {
  let binary = "";
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function openHelp(anchor) {
  showView("help");
  const target = document.getElementById(anchor);
  if (target) {
    target.scrollIntoView({ block: "start", behavior: "smooth" });
    target.classList.add("flash");
    setTimeout(() => target.classList.remove("flash"), 1600);
  }
}

// renderSpeed shows the current speed (averaged by the server over the
// last seconds) and what was transferred since the proxy started.
function renderSpeed(traffic) {
  if (!traffic) {
    $("#kpi-down").textContent = "–";
    $("#kpi-speed-sub").textContent = "";
    return;
  }
  $("#kpi-down").textContent = formatRate(traffic.down_rate);
  const total = `${formatBytes(traffic.down + traffic.direct_down)} ↓ ${formatBytes(traffic.up + traffic.direct_up)} ↑`;
  const direct = traffic.direct_down + traffic.direct_up;
  const sub = $("#kpi-speed-sub");
  sub.replaceChildren(el("span", { class: "speed-up", text: `↑ ${formatRate(traffic.up_rate)}` }), ` · ${total}`);
  sub.title = t("overview.traffic_title", { down: formatBytes(traffic.down), up: formatBytes(traffic.up) }) +
    (direct ? t("overview.traffic_direct", { down: formatBytes(traffic.direct_down), up: formatBytes(traffic.direct_up) }) : "");
}

function formatBytes(bytes) {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes || 0;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value >= 100 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
}

function formatRate(bytesPerSecond) {
  return `${formatBytes(bytesPerSecond)}/s`;
}

function renderTest(result) {
  const box = $("#test-result");
  $("#test-when").textContent = result ? relative(result.at) : "";
  if (!result) return;
  box.replaceChildren();
  if (!result.ok) {
    box.append(el("div", { class: "test-head" }, el("span", { class: "chip bad", text: t("overview.test_failed") })), el("p", { class: "muted", text: localizeError(result.error) }));
    return;
  }
  const total = Math.max(1, result.total_ms);
  const segment = (cls, ms) => {
    const div = el("div", { class: cls, title: `${ms} ms` });
    div.style.width = ((ms / total) * 100).toFixed(1) + "%";
    return div;
  };
  const tunnel = result.tunnel_ms || 0;
  const tls = result.tls_ms || 0;
  const response = result.response_ms ?? Math.max(0, (result.first_byte_ms || 0) - tunnel - tls);
  const stage = (cls, name, ms, title) => el("span", { title }, el("i", { class: cls }), `${name} ${ms} ms`);
  box.replaceChildren(...[
    el("div", { class: "test-head" },
      el("span", { class: "test-total", text: `${result.total_ms} ms` }),
      el("span", { class: "chip ok", text: `HTTP ${result.http_status}` })),
    el("div", { class: "timeline" }, segment("t-tunnel", tunnel), segment("t-tls", tls), segment("t-first", response)),
    el("div", { class: "legend" },
      stage("t-tunnel", t("overview.test_stage_tunnel"), tunnel, t("overview.test_stage_tunnel_hint")),
      stage("t-tls", t("overview.test_stage_tls"), tls, t("overview.test_stage_tls_hint")),
      stage("t-first", t("overview.test_stage_response"), response, t("overview.test_stage_response_hint"))),
    result.exit_ipv4 || result.exit_ipv6 ? ipBox(result.exit_ipv4, result.exit_ipv6, result.exit_country, result.exit_city, result.exit_network) : null,
    result.exit_error ? el("p", { class: "muted small", text: t("overview.test_exit_error", { error: result.exit_error }) }) : null,
  ].filter(Boolean));
}

$("#run-test").addEventListener("click", async (event) => {
  const node = event.currentTarget;
  state.testing = true;
  try {
    const result = await busy(node, t("common.testing"), () => api("POST", "/api/test"));
    renderTest(result);
    toast(result.ok ? t("overview.test_ok", { ms: result.total_ms }) : t("overview.test_failed_toast"), !result.ok);
    loadStatus().catch(reportError);
  } catch (error) {
    reportError(error);
  } finally {
    state.testing = false;
  }
});

// Off closes the proxy's port and stops using Mozilla (the app's power
// button does the same); on starts it again.
$("#power").addEventListener("click", async () => {
  const on = Boolean(state.status && state.status.state.phase === "off");
  try {
    await api("POST", "/api/power", { on });
    toast(on ? t("overview.turning_on") : t("overview.turned_off_toast"));
    setTimeout(() => loadStatus().catch(reportError), 800);
  } catch (error) { reportError(error); }
});

$("#restart-proxy").addEventListener("click", async () => {
  try {
    await api("POST", "/api/proxy/restart");
    toast(t("overview.restarting"));
    setTimeout(() => loadStatus().catch(reportError), 800);
  } catch (error) { reportError(error); }
});

// -------------------------------------------------------------- accounts

async function loadAccounts() {
  const data = await api("GET", "/api/accounts");
  state.accounts = data.accounts || [];
  state.threshold = data.switch_threshold_percent || state.threshold;
  renderAccounts();
}

function renderAccounts() {
  const list = $("#account-list");
  list.replaceChildren();
  $("#accounts-hint").textContent = t("accounts.hint", { threshold: state.threshold });
  if (state.accounts.length === 0) {
    list.append(el("div", { class: "card empty" }, icon("accounts"), el("strong", { text: t("accounts.empty_title") }), el("span", { text: t("accounts.empty_hint") })));
    return;
  }
  state.accounts.forEach((account, index) => {
    const status = account.enabled ? account.status : "disabled";
    // The active account is ready by definition: "Active" takes the place
    // of "Ready", so every row keeps its chips on one line.
    // Mozilla refused it (Guardian's 403): signing in again may help, else
    // the account does not get the VPN; waiting for a date does not.
    const refused = account.reason_code === "not_entitled";
    const meta = el("div", { class: "account-meta" },
      account.active && status === "ready" ? el("span", { class: "chip active", text: t("servers.active") }) : el("span", { class: "chip " + (refused && status !== "disabled" ? "bad" : status), text: statusLabel(account, status) }),
      account.email && account.email !== account.name ? el("span", { text: account.email }) : null,
      account.retry_at && account.status !== "ready" && !refused ? el("span", { text: t("accounts.until", { time: formatTime(account.retry_at) }) }) : null,
    );
    const reasonText = refused
      ? t("accounts.refused_msg")
      : localizeError(account.reason || "");
    const reason = reasonText ? el("div", { class: "account-meta", text: reasonText }) : null;
    const actions = el("div", { class: "account-actions" },
      button("", () => moveAccount(index, -1), { cls: "btn ghost icon sm", iconName: "up", title: t("accounts.move_up"), disabled: index === 0 }),
      button("", () => moveAccount(index, 1), { cls: "btn ghost icon sm", iconName: "down", title: t("accounts.move_down"), disabled: index === state.accounts.length - 1 }),
      // An account that must sign in again cannot be used before that.
      account.enabled && !account.active && account.status !== "reauth_required" && !refused ? button(t("accounts.use_now"), () => accountAction(account, "activate", t("accounts.switching"))) : null,
      button("", () => accountAction(account, "refresh", t("accounts.quota_refreshed")), { cls: "btn ghost icon sm", iconName: "refresh", title: t("accounts.refresh_quota") }),
      account.status === "reauth_required" || refused ? button(t("accounts.sign_in_again"), () => signInAgain(account), { cls: "btn sm primary" }) : null,
      button(account.enabled ? t("accounts.disable") : t("accounts.enable"), () => setEnabled(account, !account.enabled)),
      button("", () => removeAccount(account), { cls: "btn ghost icon sm danger", iconName: "trash", title: t("accounts.remove") }),
    );
    const handle = el("div", { class: "position drag-handle", title: t("accounts.drag_order"), text: String(account.position) });
    const card = el("article", { class: "card account" + (account.enabled ? "" : " inactive") + (account.active ? " is-active" : ""), "data-id": account.id },
      handle,
      el("div", { class: "account-hero" },
        el("div", { class: "avatar", text: (account.name || "?").charAt(0).toUpperCase() }),
        el("div", {}, el("div", { class: "account-name", text: account.name }), meta, reason)),
      quotaBar(account.usage, state.threshold),
      actions,
    );
    enableAccountDrag(card, handle);
    list.append(card);
  });
}

async function moveAccount(index, delta) {
  const ids = state.accounts.map((a) => a.id);
  const [moved] = ids.splice(index, 1);
  ids.splice(index + delta, 0, moved);
  await saveAccountOrder(ids);
}

async function saveAccountOrder(ids) {
  try {
    await api("POST", "/api/accounts/order", { ids });
    await loadAccounts();
  } catch (error) { reportError(error); }
}

// Drag and drop: a card is dragged by its position number (only the
// handle starts a drag, so text and buttons keep working) and dropped
// before or after another card. Phones keep the arrow buttons: browsers
// do not drag with touch.
let draggedAccount = null;

function enableAccountDrag(card, handle) {
  handle.addEventListener("pointerdown", () => { card.draggable = true; });
  card.addEventListener("dragstart", (event) => {
    draggedAccount = card.dataset.id;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", draggedAccount);
    card.classList.add("dragging");
  });
  card.addEventListener("dragend", () => {
    card.draggable = false;
    card.classList.remove("dragging");
    draggedAccount = null;
    for (const c of document.querySelectorAll(".account")) c.classList.remove("drop-before", "drop-after");
  });
  card.addEventListener("dragover", (event) => {
    if (!draggedAccount || draggedAccount === card.dataset.id) return;
    event.preventDefault();
    const box = card.getBoundingClientRect();
    const after = event.clientY > box.top + box.height / 2;
    card.classList.toggle("drop-after", after);
    card.classList.toggle("drop-before", !after);
  });
  card.addEventListener("dragleave", () => card.classList.remove("drop-before", "drop-after"));
  card.addEventListener("drop", (event) => {
    event.preventDefault();
    const moved = draggedAccount;
    const after = card.classList.contains("drop-after");
    card.classList.remove("drop-before", "drop-after");
    if (!moved || moved === card.dataset.id) return;
    const ids = state.accounts.map((a) => a.id).filter((id) => id !== moved);
    const at = ids.indexOf(card.dataset.id) + (after ? 1 : 0);
    ids.splice(at, 0, moved);
    saveAccountOrder(ids);
  });
}

async function accountAction(account, action, message) {
  try {
    await api("POST", `/api/accounts/${encodeURIComponent(account.id)}/${action}`);
    toast(message);
    setTimeout(() => { loadAccounts().catch(reportError); loadStatus().catch(reportError); }, 600);
  } catch (error) { reportError(error); }
}

async function setEnabled(account, enabled) {
  try {
    await api("POST", `/api/accounts/${encodeURIComponent(account.id)}/enabled`, { enabled });
    await loadAccounts();
  } catch (error) { reportError(error); }
}

async function removeAccount(account) {
  if (!confirm(t("accounts.remove_confirm", { name: account.name }))) return;
  try {
    await api("DELETE", `/api/accounts/${encodeURIComponent(account.id)}`);
    toast(t("accounts.removed"));
    await loadAccounts();
  } catch (error) { reportError(error); }
}

// ------------------------------------------------------------- locations

async function loadLocations() {
  const [data, settings] = await Promise.all([
    api("GET", "/api/locations"),
    state.settings ? Promise.resolve(state.settings) : api("GET", "/api/settings"),
  ]);
  state.settings = settings;
  state.locations = data.locations || [];
  state.pingedAt = validDate(data.pinged_at);
  state.firefoxVersion = data.firefox_version || "";
  renderLocations();
}

function currentMode() {
  const proxy = state.settings ? state.settings.config.proxy : {};
  if (proxy.server) return { kind: "server", value: proxy.server };
  const country = (proxy.country || "").trim();
  if (!country) return { kind: "recommended" };
  if (country.toLowerCase() === "fastest") return { kind: "fastest" };
  return { kind: "country", value: country };
}

function renderLocations() {
  if (!state.settings) {
    $("#mode-title").textContent = t("common.loading");
    return;
  }
  const mode = currentMode();
  const running = state.status && state.status.proxy;
  const currentCode = running ? (state.status.proxy.country_code || "").toUpperCase() : "";
  const titles = {
    recommended: [t("servers.auto_recommended"), t("servers.auto_recommended_hint")],
    fastest: [t("servers.auto_fastest"), t("servers.auto_fastest_hint")],
    server: [t("servers.custom_server", { server: mode.value }), t("servers.custom_server_hint")],
  };
  const match = state.locations.find((l) => mode.value && (l.code.toLowerCase() === mode.value.toLowerCase() || l.name.toLowerCase() === mode.value.toLowerCase()));
  const [title, sub] = titles[mode.kind] || [t("servers.manual_title", { name: match ? locationName(match) : mode.value }), t("servers.fixed_server_hint")];
  $("#mode-title").textContent = title;
  $("#mode-sub").textContent = sub + (running ? " " + t("servers.now", { place: placeName(state.status.proxy) }) : "");
  $("#mode-recommended").classList.toggle("current", mode.kind === "recommended");
  $("#mode-fastest").classList.toggle("current", mode.kind === "fastest");

  $("#serverlist-note").textContent = state.firefoxVersion ? t("servers.list_note", { version: state.firefoxVersion }) : "";
  $("#ping-note").textContent = state.pingedAt
    ? t("servers.ping_tested_note", { time: relative(state.pingedAt) })
    : t("servers.ping_note");

  const query = $("#location-search").value.trim().toLowerCase();
  // Every location is listed: Mozilla's servers accept every account on
  // all of them, including those its server list marks locked.
  let rows = state.locations.filter((l) => (!query || l.name.toLowerCase().includes(query) || l.code.toLowerCase().includes(query)));
  rows = rows.slice().sort((a, b) => {
    if (state.sort === "latency") {
      const pa = a.ping_ms || Infinity;
      const pb = b.ping_ms || Infinity;
      if (pa !== pb) return pa - pb;
    }
    if (a.recommended !== b.recommended) return a.recommended ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  const measured = state.locations.filter((l) => l.ping_ms).map((l) => l.ping_ms);
  const worst = Math.max(1, ...measured);
  const best = measured.length ? Math.min(...measured) : 0;

  const body = $("#location-table tbody");
  body.replaceChildren();
  if (rows.length === 0) {
    body.append(el("tr", {}, el("td", { colspan: "4", class: "muted", text: state.locations.length ? t("servers.no_match") : t("servers.list_not_loaded") })));
    return;
  }
  let rank = 0;
  for (const loc of rows) {
    const isCurrent = loc.code === currentCode;
    let latency;
    if (loc.ping_ms) {
      rank++;
      const bar = el("div", { class: loc.ping_ms > best * 2.5 ? "slow" : loc.ping_ms > best * 1.5 ? "mid" : "" });
      bar.style.width = Math.max(4, (loc.ping_ms / worst) * 100).toFixed(0) + "%";
      latency = el("div", { class: "latency" },
        state.sort === "latency" ? el("span", { class: "rank", text: "#" + rank }) : null,
        el("div", { class: "latency-bar" }, bar),
        el("span", { class: "latency-ms", text: `${loc.ping_ms} ms` }));
    } else {
      // A location that did not answer is grey, not red: nothing is broken
      // here; the reason is on hover.
      latency = el("span", { class: "muted small", text: loc.ping_error ? t("servers.no_answer") : t("servers.not_tested"), title: localizeError(loc.ping_error || "") });
    }
    const action = isCurrent
      ? el("span", { class: "chip active", text: t("servers.active") })
      : button(t("servers.use"), () => chooseLocation(loc.code, locationName(loc)));
    body.append(el("tr", { class: isCurrent ? "current" : "" },
      el("td", {}, el("div", { class: "loc" }, flag(loc.code, loc.recommended), el("div", { class: "loc-name", text: locationName(loc) }))),
      el("td", { class: "hide-sm mono muted", text: loc.server || "" }),
      el("td", {}, latency),
      el("td", { class: "actions-cell" }, action),
    ));
  }
}

async function chooseLocation(country, label) {
  try {
    await api("POST", "/api/location", { country });
    toast(t("servers.set_toast", { label }));
    state.settings = null;
    await loadLocations();
    setTimeout(() => loadStatus().then(renderLocations).catch(reportError), 1500);
  } catch (error) { reportError(error); }
}

$("#measure").addEventListener("click", async (event) => {
  const node = event.currentTarget;
  const codes = state.locations.map((l) => l.code);
  if (codes.length === 0) { toast(t("servers.none_to_test"), true); return; }
  try {
    const result = await busy(node, t("servers.testing_count", { count: codes.length }), () => api("POST", "/api/locations/ping", { codes }));
    const answered = (result.locations || []).filter((l) => l.ping_ms);
    await loadLocations();
    toast(answered.length ? t("servers.answered_summary", { answered: answered.length, total: codes.length, label: locationName(answered[0]), ms: answered[0].ping_ms }) : t("servers.none_answered"), answered.length === 0);
  } catch (error) { reportError(error); }
});

$("#mode-recommended").addEventListener("click", () => chooseLocation("", t("servers.auto_recommended")));
$("#mode-fastest").addEventListener("click", () => chooseLocation("fastest", t("servers.auto_fastest")));
$("#location-search").addEventListener("input", () => renderLocations());
for (const seg of document.querySelectorAll(".seg[data-sort]")) {
  seg.addEventListener("click", () => {
    state.sort = seg.dataset.sort;
    for (const other of document.querySelectorAll(".seg[data-sort]")) other.classList.toggle("active", other === seg);
    renderLocations();
  });
}

// --------------------------------------------------------------- sign-in

const STEP_INPUT = {
  need_email_code: "signin.need_email_code",
  need_totp: "signin.need_totp",
  need_unblock_code: "signin.need_unblock_code",
  need_captcha: "signin.need_captcha",
};

// signInAgain re-signs an account with its stored password, so the dialog
// only asks for what Mozilla requests (a code); without a stored password
// it asks for the password as usual.
async function signInAgain(account) {
  if (!account.has_password) {
    openSignIn(account.email);
    return;
  }
  openSignIn(account.email);
  try {
    const view = await api("POST", "/api/signin", { account_id: account.id });
    renderSignIn(view);
    pollSignIn(view.id);
  } catch (error) {
    $("#signin-error").textContent = error.message;
  }
}

// showSignInStart shows the email and password fields (true) or a step
// of the sign-in. The hidden part's fields are disabled: a hidden required
// field blocks the form's submit without a word (the browser cannot focus
// it to complain), and the password is empty in a step, since it is
// cleared once sent and "Sign in again" never asks for it.
function showSignInStart(start) {
  $("#signin-start").hidden = !start;
  $("#signin-step").hidden = start;
  for (const input of $("#signin-start").querySelectorAll("input")) input.disabled = !start;
}

function openSignIn(email = "") {
  const dialog = $("#signin-dialog");
  const form = $("#signin-form");
  form.reset();
  form.email.value = email;
  state.signin = null;
  showSignInStart(true);
  $("#signin-error").textContent = "";
  $("#signin-submit").textContent = t("login.sign_in");
  $("#signin-submit").hidden = false;
  $("#signin-submit").disabled = false;
  $("#signin-cancel").textContent = t("common.cancel");
  $("#signin-warning").hidden = !(state.status && state.status.dashboard.plaintext_over_network && !["localhost", "127.0.0.1", "[::1]"].includes(location.hostname));
  hideSecrets(dialog);
  dialog.showModal();
  (email ? form.password : form.email).focus();
}

function renderSignIn(view) {
  state.signin = view;
  showSignInStart(false);
  const message = $("#signin-message");
  const captcha = $("#signin-captcha");
  const label = $("#signin-input-label");
  const submit = $("#signin-submit");
  const form = $("#signin-form");
  // What went wrong shows apart from the instruction, in red.
  $("#signin-error").textContent = view.step === "working" ? "" : localizeError(view.error || "");
  message.style.display = "";
  captcha.hidden = true;
  label.hidden = true;
  submit.hidden = false;
  submit.disabled = false;

  switch (view.step) {
    case "working":
      message.replaceChildren(el("span", { class: "spinner" }), el("span", { text: localizeError(view.message || "") || t("common.working") }));
      submit.hidden = true;
      break;
    case "need_email_link":
      message.textContent = localizeError(view.message || "");
      submit.textContent = t("signin.opened_link");
      break;
    case "done":
      message.replaceChildren(el("span", { class: "chip ok", text: t("signin.added") }), el("span", { text: t("signin.joins_rotation") }));
      submit.hidden = true;
      $("#signin-cancel").textContent = t("common.close");
      loadAccounts().catch(reportError);
      loadStatus().catch(reportError);
      break;
    case "failed":
    case "cancelled":
      // Fastly's bot check refused the sign-in: the way out is the app's
      // browser sign-in, moved over by its data folder.
      if (view.error_code === "blocked") {
        message.replaceChildren(
          el("span", { text: t("signin.tip_browser") }),
          el("a", {
            class: "btn primary",
            style: "margin-top:10px; width:fit-content",
            href: "https://github.com/armanlife/arman-vpn-client/blob/main/docs/BROWSER-SIGNIN.md",
            target: "_blank",
            rel: "noreferrer",
            text: t("signin.how_to"),
          }),
        );
        message.style.display = "grid";
      } else {
        message.textContent = localizeError(view.message || "");
      }
      submit.textContent = t("common.try_again");
      break;
    default:
      if (STEP_INPUT[view.step]) {
        message.textContent = localizeError(view.message || "");
        $("#signin-input-caption").textContent = t(STEP_INPUT[view.step]);
        label.hidden = false;
        form.value.value = "";
        if (view.step === "need_captcha" && view.captcha && view.captcha.startsWith("data:image/")) {
          captcha.src = view.captcha;
          captcha.hidden = false;
        }
        submit.textContent = t("common.continue");
        setTimeout(() => form.value.focus(), 0);
      }
  }
}

async function pollSignIn(id) {
  while (state.signin && state.signin.id === id && $("#signin-dialog").open) {
    let view;
    try { view = await api("GET", `/api/signin/${encodeURIComponent(id)}`); } catch (error) { reportError(error); return; }
    const changed = view.step !== state.signin.step || view.message !== state.signin.message || view.captcha !== state.signin.captcha;
    if (changed) renderSignIn(view);
    if (["done", "failed", "cancelled"].includes(view.step)) return;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

$("#add-account").addEventListener("click", () => openSignIn());

// The backup: the data folder as a zip file in the same layout (GET
// /api/backup), and adding the accounts of one (POST /api/backup/inspect,
// then /api/backup/import). The settings in a file taken in stay as they
// are here.
async function saveBackup() {
  $("#backup-menu").open = false;
  try {
    const response = await fetch("/api/backup", { credentials: "same-origin" });
    if (response.status === 401) {
      showLogin();
      return;
    }
    if (!response.ok) {
      let data = null;
      try { data = await response.json(); } catch { /* empty body */ }
      throw new ApiError(response.status, localizeError((data && data.error) || response.statusText));
    }
    const name = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") || "")?.[1] || "Arman-VPN-backup.zip";
    const url = URL.createObjectURL(await response.blob());
    const link = el("a", { href: url, download: name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast(t("accounts.backup_saved", { name }));
  } catch (error) {
    toast(error.message, true);
  }
}

function base64(buffer) {
  const bytes = new Uint8Array(buffer);
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

async function importBackup(file) {
  try {
    const data = base64(await file.arrayBuffer());
    const contents = await api("POST", "/api/backup/inspect", { data });
    const lines = contents.accounts.map((a) => `• ${a.email}${a.exists ? t("accounts.import_exists") : ""}`);
    if (!confirm(t("accounts.import_confirm", { lines: lines.join("\n") }))) return;
    const done = await api("POST", "/api/backup/import", { data });
    const count = done.added + done.updated;
    toast(count === 1 ? t("accounts.added_one") : t("accounts.added_many", { count }));
    await loadAccounts();
  } catch (error) {
    toast(error.message, true);
  }
}

$("#backup-save").addEventListener("click", saveBackup);
$("#backup-import").addEventListener("click", () => {
  $("#backup-menu").open = false;
  $("#backup-file").click();
});
$("#backup-file").addEventListener("change", (event) => {
  const file = event.target.files[0];
  event.target.value = "";
  if (file) importBackup(file);
});
// A click anywhere else closes the menu.
document.addEventListener("click", (event) => {
  const menu = $("#backup-menu");
  if (menu.open && !menu.contains(event.target)) menu.open = false;
});

$("#signin-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const current = state.signin;
  $("#signin-submit").disabled = true;
  try {
    if (!current || current.step === "failed" || current.step === "cancelled") {
      if (current) { openSignIn(current.email); return; }
      const view = await api("POST", "/api/signin", { email: form.email.value, password: form.password.value });
      form.password.value = "";
      renderSignIn(view);
      pollSignIn(view.id);
      return;
    }
    const value = current.step === "need_email_link" ? "continue" : form.value.value.trim();
    if (!value) { $("#signin-submit").disabled = false; return; }
    const view = await api("POST", `/api/signin/${encodeURIComponent(current.id)}`, { value });
    renderSignIn(view);
  } catch (error) {
    $("#signin-error").textContent = error.message;
    $("#signin-submit").disabled = false;
  }
});

$("#signin-cancel").addEventListener("click", async () => {
  const current = state.signin;
  if (current && !["done", "failed", "cancelled"].includes(current.step)) {
    try { await api("DELETE", `/api/signin/${encodeURIComponent(current.id)}`); } catch { /* ignore */ }
  }
  state.signin = null;
  $("#signin-dialog").close();
});

// ------------------------------------------------------------------ logs

function appendLog(entry) {
  if (state.logs.length && entry.id <= state.logs[state.logs.length - 1].id) return;
  state.logs.push(entry);
  if (state.logs.length > 2000) state.logs.splice(0, state.logs.length - 2000);
  if (state.view === "logs" && logVisible(entry)) {
    const list = $("#log-list");
    list.append(logRow(entry));
    while (list.childElementCount > 2000) list.firstElementChild.remove();
    if ($("#log-follow").checked) list.scrollTop = list.scrollHeight;
  }
  if (state.view === "overview") renderRecentLog();
}

function logVisible(entry) {
  const min = LEVELS[$("#log-level").value] ?? 1;
  if ((LEVELS[entry.level] ?? 1) < min) return false;
  const query = $("#log-search").value.trim().toLowerCase();
  return !query || entry.message.toLowerCase().includes(query);
}

function logRow(entry, short = false) {
  const time = new Date(entry.time);
  const stamp = short
    ? time.toLocaleTimeString(lang === "zh" ? "zh-CN" : "en", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })
    : time.toLocaleString(lang === "zh" ? "zh-CN" : "en", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
  return el("div", { class: "log-row", title: short ? entry.message : undefined },
    el("span", { class: "log-time", text: stamp }),
    el("span", { class: "log-level " + entry.level, text: entry.level }),
    el("span", { class: "log-msg", text: entry.message }));
}

function renderLogs(scroll = false) {
  const list = $("#log-list");
  list.replaceChildren(...state.logs.filter(logVisible).map((entry) => logRow(entry)));
  if (scroll || $("#log-follow").checked) list.scrollTop = list.scrollHeight;
}

function renderRecentLog() {
  const recent = state.logs.filter((e) => e.level !== "DEBUG").slice(-8);
  const box = $("#recent-log");
  box.replaceChildren(...(recent.length ? recent.map((entry) => logRow(entry, true)) : [el("p", { class: "muted", text: t("overview.no_activity") })]));
}

async function startLogs() {
  const data = await api("GET", "/api/logs");
  state.logs = data.entries || [];
  renderLogs(true);
  renderRecentLog();
  if (state.logSource) state.logSource.close();
  const source = new EventSource("/api/logs/stream");
  source.onmessage = (event) => {
    try { appendLog(JSON.parse(event.data)); } catch { /* ignore */ }
  };
  source.onerror = () => {
    // The browser reconnects by itself; reload the buffer once it does.
    source.onopen = async () => {
      try {
        const after = state.logs.length ? state.logs[state.logs.length - 1].id : 0;
        const missed = await api("GET", `/api/logs?after=${after}`);
        (missed.entries || []).forEach(appendLog);
      } catch { /* ignore */ }
    };
  };
  state.logSource = source;
}

$("#log-level").addEventListener("change", () => renderLogs());
$("#log-search").addEventListener("input", () => renderLogs());
$("#log-clear").addEventListener("click", () => { state.logs = []; renderLogs(); renderRecentLog(); });

// ----------------------------------------------------------- connections

const ROUTES = {
  vpn: ["overview.proxy", "ok"],
  direct: ["logs.route_direct", "accent"],
  blocked: ["logs.route_blocked", ""],
  port: ["logs.route_port_refused", "warn"],
  failed: ["overview.test_failed", "bad"],
};

// The Logs page's second tab: the proxy's connections, read once a second
// while it is shown. Clear hides the ones listed so far, open ones too.
function showLogTab(tab) {
  state.logTab = tab;
  for (const seg of document.querySelectorAll(".seg[data-logtab]")) seg.classList.toggle("active", seg.dataset.logtab === tab);
  $("#logs-log").hidden = tab !== "log";
  $("#logs-connections").hidden = tab !== "connections";
  syncConnections();
}

function syncConnections() {
  const shown = state.view === "logs" && state.logTab === "connections";
  if (shown && !state.connTimer) {
    loadConnections().catch(reportError);
    state.connTimer = setInterval(() => loadConnections().catch(() => {}), 1000);
  } else if (!shown && state.connTimer) {
    clearInterval(state.connTimer);
    state.connTimer = null;
  }
}

async function loadConnections(clear = false) {
  const data = await api(clear ? "DELETE" : "GET", "/api/connections");
  state.conns = data.connections || [];
  renderConnections();
}

function connDuration(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const two = (n) => String(n).padStart(2, "0");
  if (s >= 3600) return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
  if (s >= 60) return `${Math.floor(s / 60)}:${two(s % 60)}`;
  return `${s}s`;
}

function renderConnections() {
  const query = $("#conn-search").value.trim().toLowerCase();
  const listed = state.conns.filter((c) => c.id > state.connsClearedAfter);
  const shown = listed.filter((c) => !query || c.target.toLowerCase().includes(query) || (c.client || "").toLowerCase().includes(query));
  const now = Date.now();
  $("#conn-open").textContent = t("logs.open_count", { count: listed.filter((c) => !c.end).length });
  $("#conn-empty").hidden = shown.length > 0;
  $("#conn-rows").replaceChildren(...shown.map((c) => {
    const start = new Date(c.start);
    const [label, kind] = ROUTES[c.route] || ["…", ""];
    const end = c.end ? new Date(c.end).getTime() : now;
    return el("tr", { class: c.end ? "closed" : "" },
      el("td", { text: start.toLocaleTimeString(lang === "zh" ? "zh-CN" : "en", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }) }),
      el("td", { class: "dest", text: c.target, title: c.client }),
      el("td", {}, el("span", { class: "chip " + kind, text: label === "…" ? label : t(label) })),
      el("td", { text: (c.network || "").toUpperCase() }),
      el("td", { class: "hide-sm", text: `↑ ${formatBytes(c.up)}  ↓ ${formatBytes(c.down)}` }),
      el("td", { class: "hide-sm" }, c.end ? "" : el("span", { class: "open-dot" }), connDuration(end - start.getTime())));
  }));
  if ($("#conn-follow").checked) $("#conn-card").scrollTop = $("#conn-card").scrollHeight;
}

for (const seg of document.querySelectorAll(".seg[data-logtab]")) {
  seg.addEventListener("click", () => showLogTab(seg.dataset.logtab));
}
$("#conn-search").addEventListener("input", () => renderConnections());
$("#conn-clear").addEventListener("click", () => {
  if (state.conns.length) state.connsClearedAfter = Math.max(state.connsClearedAfter, state.conns[state.conns.length - 1].id);
  loadConnections(true).catch(reportError);
});

// -------------------------------------------------------------- settings

const DNS_PRESETS = {
  system: [],
  auto: ["https://1.1.1.1/dns-query", "https://8.8.8.8/dns-query", "https://9.9.9.9/dns-query"],
  cloudflare: ["https://1.1.1.1/dns-query", "https://1.0.0.1/dns-query"],
  google: ["https://8.8.8.8/dns-query", "https://8.8.4.4/dns-query"],
  quad9: ["https://9.9.9.9/dns-query", "https://149.112.112.112/dns-query"],
  cloudflare_dot: ["tls://1.1.1.1", "tls://1.0.0.1"],
};

function dnsPresetFor(servers) {
  const key = JSON.stringify(servers || []);
  return Object.keys(DNS_PRESETS).find((name) => JSON.stringify(DNS_PRESETS[name]) === key) || "custom";
}

function dnsServersFromForm() {
  const preset = $("#dns-preset").value;
  if (preset !== "custom") return DNS_PRESETS[preset];
  return $("#dns-custom").value.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
}

function renderDNSFields(servers) {
  const preset = dnsPresetFor(servers);
  $("#dns-preset").value = preset;
  $("#dns-custom").value = (servers || []).join("\n");
  $("#dns-custom-field").hidden = preset !== "custom";
  $("#dns-test-result").replaceChildren();
}

$("#dns-preset").addEventListener("change", (event) => {
  const custom = event.target.value === "custom";
  $("#dns-custom-field").hidden = !custom;
  if (custom && !$("#dns-custom").value.trim()) $("#dns-custom").value = DNS_PRESETS.auto.join("\n");
});

function dnsAnswer(addrs, error, ms, source) {
  if (error) return el("td", {}, el("span", { class: "latency-err", text: error }));
  return el("td", {},
    el("div", { class: "mono" }, (addrs || []).map((addr) => el("span", { text: addr }))),
    el("div", { class: "ms", text: `${ms} ms${source && source !== "system" ? " · " + source : ""}` }));
}

$("#dns-test").addEventListener("click", async (event) => {
  const servers = dnsServersFromForm();
  const box = $("#dns-test-result");
  try {
    const data = await busy(event.currentTarget, t("common.testing"), () => api("POST", "/api/dns/test", { servers }));
    const system = servers.length === 0;
    const head = el("tr", {}, el("th", { text: t("servers.sort_name") }), system ? null : el("th", { text: t("settings.dns_col_selected") }), el("th", { text: t("settings.dns_system") }), el("th", { text: "" }));
    const rows = data.results.map((r) => el("tr", {},
      el("td", {}, el("div", { text: r.host }), el("div", { class: "ms", text: localizeError(r.role) })),
      system ? null : dnsAnswer(r.addrs, r.error && localizeError(r.error), r.ms, r.source),
      dnsAnswer(r.system_addrs, r.system_error && localizeError(r.system_error), r.system_ms),
      el("td", {}, r.filtered
        ? el("span", { class: "chip warn", title: t("settings.dns_filtered_title"), text: t("settings.dns_filtered") })
        : null)));
    box.replaceChildren(el("table", { class: "dns-results" }, el("thead", {}, head), el("tbody", {}, rows)));
    const failed = data.results.filter((r) => (system ? r.system_error : r.error)).length;
    const filtered = data.results.filter((r) => r.filtered).length;
    toast(failed ? t("settings.dns_failed_summary", { failed, total: data.results.length })
      : filtered ? t("settings.dns_filtered_summary", { count: filtered }) : t("settings.dns_ok_summary"), failed > 0);
  } catch (error) {
    reportError(error);
  }
});

let relayTestAbort = null;
let relayTestAddress = "";

async function runRelayTest() {
  relayTestAbort?.abort();
  const abort = new AbortController();
  relayTestAbort = abort;
  const log = $("#relay-test-log");
  const summary = $("#relay-test-state");
  log.textContent = "";
  summary.textContent = t("common.testing");
  $("#relay-test-retry").disabled = true;
  let completed = false;
  const consume = (line) => {
    if (relayTestAbort !== abort || abort.signal.aborted) return;
    if (!line.trim()) return;
    const event = JSON.parse(line);
    if (event.type === "step") {
      const s = event.step;
      log.textContent += `${(s.elapsed_ms / 1000).toFixed(2)}s  ${relayWord("status", s.status)}  [${relayWord("stage", s.stage)}${s.code ? ": " + s.code : ""}] ${localizeError(s.detail)}\n`;
      log.scrollTop = log.scrollHeight;
    } else if (event.type === "result") {
      completed = true;
      summary.textContent = event.result.ok ? t("settings.relay_test_ready") : t("settings.relay_test_unconfirmed");
    }
  };
  try {
    const response = await fetch("/api/relay/test", {
      method: "POST", credentials: "same-origin", signal: abort.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: relayTestAddress, stream: true }),
    });
    if (!response.ok) throw new ApiError(response.status, t("settings.relay_diag_http", { status: response.status }));
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let pending = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      pending += value;
      const lines = pending.split("\n");
      pending = lines.pop();
      for (const line of lines) consume(line);
    }
    if (pending.trim()) consume(pending);
    if (!completed) throw new Error(t("settings.relay_test_incomplete"));
  } catch (error) {
    if (!abort.signal.aborted) {
      summary.textContent = t("settings.relay_test_unconfirmed");
      // Input addresses and server-supplied bodies never become diagnostics.
      log.textContent += (lang === "zh" ? "错误  " : "ERROR  ") + (error instanceof ApiError ? error.message : t("settings.relay_test_ended")) + "\n";
    }
  } finally {
    if (relayTestAbort === abort) $("#relay-test-retry").disabled = false;
  }
}

$("#relay-test").addEventListener("click", () => {
  relayTestAddress = $("#f-relay").value.trim();
  $("#relay-test-dialog").showModal();
  runRelayTest();
});
$("#relay-test-retry").addEventListener("click", runRelayTest);
$("#relay-test-copy").addEventListener("click", () => copyText($("#relay-test-log").textContent, t("settings.relay_report_label")));
$("#relay-test-close").addEventListener("click", () => $("#relay-test-dialog").close());
$("#relay-test-dialog").addEventListener("close", () => relayTestAbort?.abort());

const INT_FIELDS = ["proxy.upstream_connections", "proxy.max_connections"];
const FLOAT_FIELDS = ["accounts.switch_threshold_percent"];

function getPath(object, path) {
  return path.split(".").reduce((value, key) => (value == null ? undefined : value[key]), object);
}

function setPath(object, path, value) {
  const keys = path.split(".");
  let target = object;
  for (const key of keys.slice(0, -1)) target = target[key];
  target[keys[keys.length - 1]] = value;
}

async function loadSettings() {
  const [settings, locations] = await Promise.all([
    api("GET", "/api/settings"),
    api("GET", "/api/locations").catch(() => ({ locations: [] })),
  ]);
  state.settings = settings;
  state.locations = locations.locations || [];
  const form = $("#settings-form");
  for (const input of form.querySelectorAll("input[name], select[name]")) {
    if (input.name === "location" || input.name === "dashboard_password") continue;
    let value = getPath(settings.config, input.name);
    if (input.type === "checkbox") input.checked = Boolean(value);
    else if (input.type === "radio") input.checked = String(value) === input.value;
    else {
      if (value != null) value = String(value);
      // A value the choices do not have (set in config.json) is kept.
      if (input.tagName === "SELECT" && value != null && ![...input.options].some((o) => o.value === value)) {
        input.append(el("option", { value, text: value }));
      }
      input.value = value ?? "";
    }
  }
  form.dashboard_password.value = "";
  hideSecrets(form);
  fillListen("proxy", settings.config.proxy.listen);
  fillListen("dash", settings.config.dashboard.listen);
  fillUpstreamProxy(settings.config.network && settings.config.network.upstream_proxy);
  renderLocationSelect(settings.config.proxy);
  renderDNSFields(settings.config.dns && settings.config.dns.servers);
  // The folders, each with a copy button.
  const folder = (label, path) => el("div", { class: "folder" },
    el("span", { class: "set-ic" }, icon("folder")),
    el("span", { class: "folder-text" }, el("span", { class: "folder-label", text: label }), el("code", { text: path })),
    el("button", { type: "button", class: "btn icon sm ghost", title: t("settings.copy_folder", { label: label.toLowerCase() }), "aria-label": t("settings.copy_folder", { label: label.toLowerCase() }), onclick: () => copyText(path, label.toLowerCase()) }, icon("copy")));
  $("#data-dir").replaceChildren(...[
    settings.program_dir ? folder(t("settings.program_folder"), settings.program_dir) : null,
    folder(t("overview.fact_data_folder"), settings.data_dir),
  ].filter(Boolean));
  $("#settings-error").textContent = "";
  state.settingsSnapshot = JSON.stringify(collectSettings().config);
  updateDirty();
}

// A listen address is edited as who may connect (a choice) and a port.
// An address the choices do not have (set in config.json) is kept.
function fillListen(prefix, listen) {
  const [host, port] = splitHostPort(listen || "");
  const select = $(`#${prefix}-host`);
  for (const option of select.querySelectorAll("option[data-custom]")) option.remove();
  if (![...select.options].some((o) => o.value === host)) {
    select.append(el("option", { value: host, "data-custom": "", text: host ? t("settings.from_config", { host }) : t("settings.all_addresses_from_config") }));
  }
  select.value = host;
  $(`#${prefix}-port`).value = port;
}

// The upstream proxy is edited as an address and a port.
function fillUpstreamProxy(address) {
  const [host, port] = address ? splitHostPort(address) : ["", ""];
  $("#upstream-host").value = host;
  $("#upstream-port").value = port;
  requireUpstreamProxy();
}

// On needs an address; off keeps what is filled in.
function requireUpstreamProxy() {
  const on = $("#f-upstream-on").checked;
  $("#upstream-host").required = on;
  $("#upstream-port").required = on;
}

// What a paste may bring goes by itself: spaces, a scheme, the port with the
// address. The core refuses a missing half.
function upstreamProxyFromForm() {
  const typed = $("#upstream-host").value.replace(/\s/g, "");
  // A pasted socks5:// or http:// says the proxy's kind: kept for the core,
  // which reads it and drops it.
  const scheme = (typed.match(/^([a-z0-9]+):\/\//i) || [])[1] || "";
  const host = typed.replace(/^.*:\/\//, "").replace(/\/$/, "");
  const port = $("#upstream-port").value.replace(/\s/g, "");
  let address;
  // With its port already: one colon, or one after IPv6's brackets.
  if (/^[^:]+:[^:]*$/.test(host) || /^\[.*\]:/.test(host)) address = host;
  else {
    const bare = host.replace(/^\[|\]$/g, "");
    address = bare || port ? hostPort(bare, port) : "";
  }
  return address && scheme ? `${scheme}://${address}` : address;
}

function listenFromForm(prefix) {
  return hostPort($(`#${prefix}-host`).value, $(`#${prefix}-port`).value.trim());
}

// The settings as the form has them, ready for PUT /api/settings.
function collectSettings() {
  const form = $("#settings-form");
  const config = structuredClone(state.settings.config);
  for (const input of form.querySelectorAll("input[name], select[name]")) {
    if (input.name === "location" || input.name === "dashboard_password") continue;
    if (input.type === "radio" && !input.checked) continue;
    let value = input.type === "checkbox" ? input.checked : input.value.trim();
    if (INT_FIELDS.includes(input.name)) value = parseInt(value, 10) || 0;
    if (FLOAT_FIELDS.includes(input.name)) value = parseFloat(value) || 0;
    setPath(config, input.name, value);
  }
  config.proxy.listen = listenFromForm("proxy");
  config.dashboard.listen = listenFromForm("dash");
  config.network = config.network || {};
  const upstream = upstreamProxyFromForm();
  // Another proxy: its kind is found out again, unless its address says it.
  if (upstream !== (config.network.upstream_proxy || "")) config.network.upstream_proxy_type = "";
  config.network.upstream_proxy = upstream;
  config.dns = config.dns || {};
  config.dns.servers = dnsServersFromForm();
  const locationChoice = form.location.value;
  if (locationChoice === "__server__") config.proxy.country = "";
  else { config.proxy.country = locationChoice; config.proxy.server = ""; }
  return { config, password: form.dashboard_password.value };
}

// The save bar shows while the form differs from the saved settings.
function updateDirty() {
  if (!state.settings || !state.settingsSnapshot) return;
  const form = event.target;
  const { config, password } = collectSettings();
  const dirty = Boolean(password) || JSON.stringify(config) !== state.settingsSnapshot;
  $("#settings-form").classList.toggle("dirty", dirty);
}

$("#f-upstream-on").addEventListener("change", requireUpstreamProxy);

$("#settings-form").addEventListener("input", updateDirty);
$("#settings-form").addEventListener("change", updateDirty);
$("#settings-discard").addEventListener("click", () => loadSettings().catch(reportError));

function renderLocationSelect(proxy) {
  const select = $("#location-select");
  select.replaceChildren(
    el("option", { value: "", text: t("servers.auto_recommended") }),
    el("option", { value: "fastest", text: t("settings.location_fastest_option") }),
  );
  for (const loc of state.locations) {
    if (loc.recommended) continue;
    select.append(el("option", { value: loc.code, text: `${loc.name} (${loc.code})${loc.ping_ms ? ` — ${loc.ping_ms} ms` : ""}` }));
  }
  select.append(el("option", { value: "__server__", text: t("settings.custom_server_option") }));
  let value = "";
  if (proxy.server) value = "__server__";
  else if (proxy.country) {
    const country = proxy.country.toLowerCase();
    const match = state.locations.find((l) => !l.recommended && (l.code.toLowerCase() === country || l.name.toLowerCase() === country));
    if (country === "fastest") value = "fastest";
    else if (country === "rec" || country === "recommended") value = "";
    else if (match) value = match.code;
    else {
      select.append(el("option", { value: proxy.country, text: proxy.country }));
      value = proxy.country;
    }
  }
  select.value = value;
  $("#server-field").hidden = value !== "__server__";
}

// The section being read is marked in the section list.
{
  const links = [...document.querySelectorAll(".settings-nav a")];
  const mark = (id) => {
    for (const link of links) link.classList.toggle("active", link.getAttribute("href") === `#${id}`);
  };
  const spy = new IntersectionObserver((entries) => {
    for (const entry of entries) if (entry.isIntersecting) mark(entry.target.id);
  }, { rootMargin: "0px 0px -65% 0px" });
  for (const link of links) {
    const target = document.querySelector(link.getAttribute("href"));
    if (target) spy.observe(target);
  }
  if (links[0]) mark(links[0].getAttribute("href").slice(1));
}

// The section links scroll without changing the page hash.
for (const link of document.querySelectorAll(".settings-nav a")) {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    const target = document.querySelector(link.getAttribute("href"));
    if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

$("#location-select").addEventListener("change", (event) => {
  $("#server-field").hidden = event.target.value !== "__server__";
});


$("#settings-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!state.settings) return;
  const form = event.target;
  const { config, password } = collectSettings();
  const loginChanged = Boolean(password) || config.dashboard.username !== state.settings.config.dashboard.username;
  $("#settings-error").textContent = "";
  if (!config.proxy.username !== !config.proxy.password) {
    $("#settings-error").textContent = t("settings.proxy_login_both");
    return;
  }
  try {
    const result = await api("PUT", "/api/settings", { config, dashboard_password: password ? password : null, revision: state.settings.revision });
    if (result.revision != null) state.settings.revision = result.revision;
    if (result.dashboard_username != null) {
      state.settings.config.dashboard.username = result.dashboard_username;
      state.settings.config.proxy.username = result.proxy_username;
      form.querySelector('input[name="dashboard.username"]').value = result.dashboard_username;
    }
    if (loginChanged) { toast(t("settings.login_changed")); showLogin(); return; }
    toast(result.proxy_restarted ? t("settings.saved_restart") : t("settings.saved"));
    if (result.dashboard_moved) {
      const [host, port] = splitHostPort(config.dashboard.listen);
      const target = `${window.location.protocol}//${host === "0.0.0.0" || host === "" || host === "::" ? window.location.hostname : host}:${port}/app/`;
      toast(t("settings.dashboard_moved", { target }));
      setTimeout(() => { window.location.href = target; }, 1500);
      return;
    }
    await loadSettings();
    await loadStatus();
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      $("#settings-error").textContent = t("settings.conflict");
      toast(t("settings.conflict"));
      await loadSettings().catch(() => {});
    } else {
      $("#settings-error").textContent = error.message;
    }
  }
});

function splitHostPort(address) {
  const index = address.lastIndexOf(":");
  return [address.slice(0, index).replace(/^\[|\]$/g, ""), address.slice(index + 1)];
}

// ------------------------------------------------------------------- app

function stopPolling() {
  clearInterval(state.pollTimer);
  state.pollTimer = null;
  if (state.logSource) { state.logSource.close(); state.logSource = null; }
  if (state.connTimer) { clearInterval(state.connTimer); state.connTimer = null; }
}

async function refresh() {
  try {
    await loadStatus();
    if (state.view === "accounts") await loadAccounts();
  } catch (error) { reportError(error); }
}

async function start() {
  try {
    if (!(await checkSession())) return;
  } catch (error) {
    reportError(error);
    return;
  }
  stopPolling();
  await refresh();
  startLogs().catch(reportError);
  state.pollTimer = setInterval(refresh, 6000);
  showView(state.view);
}

// ------------------------------------------------------------ phone menu

// On narrow screens the sidebar is a drawer behind the menu button: a page
// chosen, the backdrop, the close button, or Escape closes it.
const narrow = window.matchMedia("(max-width: 860px)");

function navOpen() { return $("#app").classList.contains("nav-open"); }

function setNavOpen(open) {
  $("#app").classList.toggle("nav-open", open);
  $("#nav-toggle").setAttribute("aria-expanded", String(open));
  document.body.classList.toggle("no-scroll", open);
  if (open) $(".nav-item.active")?.focus();
}

function closeNav() {
  if (!navOpen()) return;
  setNavOpen(false);
  if (narrow.matches) $("#nav-toggle").focus();
}

$("#nav-toggle").addEventListener("click", () => setNavOpen(!navOpen()));
$("#nav-close").addEventListener("click", closeNav);
$("#nav-backdrop").addEventListener("click", closeNav);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && navOpen()) closeNav();
});
narrow.addEventListener("change", () => { if (!narrow.matches) setNavOpen(false); });

// The theme switch and Sign out sit in the top bar on narrow screens, in
// the page header otherwise; moving them keeps their handlers.
function placeHeadButtons() {
  const target = narrow.matches ? $("#bar-actions") : $("#head-actions");
  target.append($("#lang-toggle"), $("#theme-toggle"), $("#logout"));
}
narrow.addEventListener("change", placeHeadButtons);
placeHeadButtons();

initTheme();
setupSecrets();
for (const item of document.querySelectorAll(".nav-item")) {
  item.addEventListener("click", () => {
    showView(item.dataset.view);
    if (navOpen()) setNavOpen(false);
  });
}
window.addEventListener("hashchange", () => {
  const name = location.hash.slice(1);
  if (PAGES[name]) showView(name);
});
if (PAGES[location.hash.slice(1)]) state.view = location.hash.slice(1);
loadLangs().then(() => { applyLang(); start(); });
