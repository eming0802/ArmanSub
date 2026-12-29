# 面板中英语言包说明

## 现状与原则

- 本目录新增 `lang-zh.json`、`lang-en.json` 两个语言包，各 **537 条**，key 集合与顺序完全一致。
- 做法是**直接汉化**：文案在代码里写成 `t("nav.overview")` 查语言包，切换语言只换字典重渲染。
  **不做翻译器扫 DOM**（不遍历文本节点、不按英文原文匹配替换、不挂 MutationObserver 猜译）——
  那种做法漏译动态文案、误伤用户数据（账户名、日志原文、服务器名），且每次渲染都要扫一遍。
- 英文值取自现有 `index.html` / `app.js` 原文；中文为对应自然译文，专有名词保留原文
  （Mozilla、Firefox、WARP、SOCKS5、Clash、sing-box 等，共 13 条中英同值，均为此类）。
- `dashboard.go` 是 `//go:embed web` 整目录嵌入并以 `http.FileServerFS` 挂在 `/app/` 下，
  所以两个 JSON **无需改 Go 代码**即可通过相对路径 `lang-zh.json` / `lang-en.json` 拉取
  （本文件也会被一并嵌入提供，介意的话可移出 web 目录，不影响语言包）。
- 原生面板目前**没有订阅页**；`sub.*` 共 34 条是为后续订阅页预留的命名空间
  （复制订阅链接、Clash / sing-box 新旧 / Surge / Loon / Base64 / Quantumult X 格式、
  分组、节点数、刷新、二维码、重置链接等），接入订阅页时直接用，不要再另造一套文案。

## 覆盖范围（按 key 前缀）

| 前缀 | 条数 | 内容 |
| --- | ---: | --- |
| `common.*` | 39 | 复制/取消/保存/用户名/密码/菜单/主题/语言等通用词 |
| `nav.*` + `page.*` | 13 | 侧栏导航与各页副标题（对应 app.js 的 `PAGES`） |
| `login.*` | 4 | 登录页 |
| `overview.*` | 86 | 概览：状态、KPI、连接测试、代理事实、横幅与提示 |
| `servers.*` | 34 | 服务器：选择模式、排序搜索、真延迟、列表状态 |
| `accounts.*` + `signin.*` | 54 | 账户：状态、额度、备份导入导出、添加账户登录弹窗 |
| `logs.*` | 25 | 日志与连接：级别、筛选、表头、路由标签 |
| `settings.*` | 230 | 设置全部小节：控制台/连接/本地代理/DNS/分流/账户/WARP/中继/TLS 分片/上游代理/高级 |
| `help.*` | 18 | 帮助：连接应用、TCP/UDP 端口、回环、分流、日志（含正文段落） |
| `sub.*` | 34 | 订阅（预留，见上） |

未收录、也不应收录的：后端返回的错误信息与日志原文（`entry.message`、API `error`）、
国家/城市/服务器名等数据值、规则示例（`domain:example.com`、`geosite:ir` 等字面量）。
后端错误若要汉化，应在后端给错误码、前端按码查 `err.*`，不要在前端按英文句子匹配。

## key 与占位符约定

- key 为小写点分命名空间：`<页面>.<语义>`，如 `servers.test_real_delay`、`settings.dns_fallback_hint`。
  同一英文在不同语境含义不同就拆不同 key（如 `common.off` 与 `settings.routing_state_off`），不要共用凑数。
- 动态值用 `{name}` 占位，如 `accounts.hint` 的 `{threshold}`、`overview.test_ok` 的 `{ms}`。
  中英两份的占位符集合已校验一致；新增条目时两份必须同时加、占位符同名。
- 含换行的确认框文案在 JSON 里写 `\n`（如 `settings.warp_only_confirm`），`confirm(t(...))` 直接可用。

## 后续接入：把 app.js / index.html 文案改成 t(key)

### 1. 加载与 t()（app.js 顶部，`state` 之前）

两个包都拉下来常驻内存（各约 32 KB），切换时零请求、零等待；英文包同时作缺 key 时的兜底。

```js
const LANGS = {};            // { zh: {...}, en: {...} }
let lang = localStorage.getItem("arman-lang")
  || (navigator.language.toLowerCase().startsWith("zh") ? "zh" : "en");

async function loadLangs() {
  await Promise.all(["zh", "en"].map(async (code) => {
    LANGS[code] = await (await fetch(`lang-${code}.json`)).json();
  }));
}

function t(key, vars = {}) {
  const text = LANGS[lang]?.[key] ?? LANGS.en?.[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, name) => vars[name] ?? `{${name}}`);
}
```

在现有 `start()` 之前 `await loadLangs()` 再渲染首屏，避免先英文闪一下再变中文；
拉取失败时 `LANGS` 为空、`t()` 返回 key 本身会很难看，所以失败要兜底：
`catch` 后把 `lang` 强制设为 `"en"` 并至少重试拉英文包，或把英文包内联一份最小集。
更稳妥的顺序：`loadLangs()` 失败 → 不阻塞进面板，`t()` 回退到 key 里的英文语义不可行，
因此请把「语言包拉取失败」当作静态资源故障处理（与 app.js 拉不到同级），不要静默降级。

### 2. index.html 静态文案：显式 data-i18n 绑定（不是扫 DOM 翻译）

给静态节点加属性，初始化与切换时按属性赋值——这是显式绑定，每个节点对应哪个 key 写死在 HTML 里，
与「遍历文本猜译」有本质区别：

```html
<button class="nav-item" data-view="overview"><svg>…</svg><span data-i18n="nav.overview">Overview</span></button>
<input id="location-search" type="search" data-i18n-placeholder="servers.search_placeholder" placeholder="Search servers">
<button id="logout" data-i18n-title="common.sign_out" title="Sign out" aria-label="Sign out">…</button>
```

```js
function applyStatic() {
  for (const node of document.querySelectorAll("[data-i18n]"))
    node.textContent = t(node.dataset.i18n);
  for (const node of document.querySelectorAll("[data-i18n-placeholder]"))
    node.placeholder = t(node.dataset.i18nPlaceholder);
  for (const node of document.querySelectorAll("[data-i18n-title]")) {
    node.title = t(node.dataset.i18nTitle);
    node.setAttribute("aria-label", node.title);
  }
  document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
}
```

HTML 里保留英文原文作无 JS / 首帧兜底即可，`applyStatic()` 在首屏渲染前跑一次就不会闪。

### 3. app.js 动态文案：逐处替换字面量

按来源分批替换，全部是机械改动：

- `PAGES` 改为 key 表：`overview: ["nav.overview", ""]`，`showView()` 里 `t(titleKey)` / `t(subKey)`，
  同时 `document.title = t(...) + " · Arman VPN"`。
- 状态标签映射（账户 `statusLabel`、代理 phase、日志 `ROUTES`、`WARP_MODE_HINTS`）的值换成 key，
  渲染时 `t()`，不要在模块顶层就求值成字符串（那时语言包可能还没加载、且切换后不会更新）。
- 模板字符串改占位符：`` `Accounts are used… ${state.threshold}%…` `` →
  `t("accounts.hint", { threshold: state.threshold })`；toast / confirm / busy 文案同理
  （`toast(t("overview.test_ok", { ms: result.total_ms }))`）。
- `el("span", { text: "Active" })` → `text: t("servers.active")`；`button("Use", …)`、`title:` 属性同理。
- 日期/时间用 `toLocaleString(lang === "zh" ? "zh-CN" : undefined, …)`，跟随界面语言，
  不要只跟随浏览器语言；数字保持 `tabular-nums`（见下）。

### 4. 切换语言不刷新

切换按钮（建议放页眉主题按钮旁，或设置→控制台小节）只做四件事，全程不 reload、不重新拉数据：

```js
function setLang(next) {
  lang = next;
  localStorage.setItem("arman-lang", lang);
  applyStatic();                 // 静态节点
  showView(state.view);          // 页标题/副标题/文档标题
  renderStatus();                // 概览 hero、KPI、chips（用已有 state.status 重渲染）
  renderAccounts();              // 账户列表（已有 state.accounts）
  renderLocations();             // 服务器表（已有 state.locations）
  renderLogs(); renderConnections(); renderRecentLog();
  // 设置页只重刷提示文案，绝不 loadSettings() 重填表单——会丢未保存输入与 dirty 状态
}
```

要点：

- 所有 render 函数本来就是「拿 state 重建 DOM」，切换语言只是再跑一遍，天然不丢数据；
  前提是 render 里不再有写死的英文（第 3 步做完）。
- 日志列表重渲染会丢滚动位置：`renderLogs()` 前记 `scrollTop` 与「跟随」勾选状态，
  渲染后恢复；跟随开启时本来就滚到底，无需处理。
- 设置表单的 `<option>` 文案若用 data-i18n 绑定，`applyStatic()` 改 textContent 不影响 value，
  未保存选择不会丢；动态生成的 option（如位置下拉）要在切换时重跑其 render 并保留当前 `select.value`。
- 正在显示的 toast / 打开的弹窗（添加账户、中继测试）不强求即时切换，关掉重开即新语言；
  但弹窗里的静态文案走 data-i18n 会自动跟随。

### 5. 卡片高度不跳（中英长度差）

中文通常比英文短，跳动主要发生在英文更长、或中文换行行数变化处。原则是**按英文（较长者）预留空间**：

- KPI 卡、hero、mode-card 给 `min-height`（以英文两行副标题为准），`.kpi-sub` / `.muted.small`
  提示行预留两行：`min-height: calc(2 * 1.4em)`，避免副标题一行↔两行时整排卡片上下跳。
- 按钮文案不换行：`.btn { white-space: nowrap }` + 工具栏 `flex-wrap: wrap`，
  英文长按钮（如 "Test real delay"）整颗换行到下一行，而不是把按钮撑高。
- 分段控件（排序、日志页签）等宽：`flex: 1` 或固定 `min-width`，切换语言时滑块/选中块不移位。
- 表格列宽固定：服务器表、连接表用 `table-layout: fixed` + 列宽百分比，
  表头中英长度差不改变列宽；地址/目标列 `text-overflow: ellipsis` 截断数据值。
- 数字与延迟用等宽数字 `font-variant-numeric: tabular-nums`，`{ms} ms`、额度百分比刷新时不抖。
- 设置行（`.set-row`）的说明文字允许自然换行、行高随内容，但同一小节内不要做等高对齐，
  否则一处变长全节跳；卡片网格（`.grid-2`、帮助卡）同理不设统一高度，只给标题行 `min-height` 对齐基线。
- 切换瞬间不要加高度过渡动画；文案是整批同步替换的，一帧内完成，动画反而放大跳动感。

## 维护约定

- 新增 UI 文案：先在两个 JSON 同位置加同一 key，再在代码里 `t(key)`；禁止只加一边。
- 改文案只改 JSON，不改 key；key 一旦发布不复用给别的语义。
- 提交前校验：`python3 -m json.tool lang-zh.json > /dev/null`（en 同理），
  并核对两份 key 集合与占位符集合一致（本次交付已校验：537 条、占位符零不一致、无空值）。
