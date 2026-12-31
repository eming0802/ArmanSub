# ArmanSub

基于上游 [arman-vpn-client](https://github.com/armanlife/arman-vpn-client) 直接改源码的服务器版，自维护。需要的功能做进核心，不需要的整包删掉；只挑上游有用的提交合并。`main` 为默认分支，当前与 `native` 分支指向同一提交，部署与开发都以这一份代码为准。

非官方项目，与 Mozilla 无隶属关系。出口走 Mozilla/Fastly，账号配额与官方规则以 Mozilla 公开说明为准：常规每月 50GB、超限暂停到下月；2027-01-31 前不限量为官方活动口径。风险提示见文末，部署前请先读。

## 架构一览

```text
客户端（Clash/mihomo、sing-box、Surge 等）
  │  订阅链接 /app/sub/<分组ID>?format=...
  ▼
Cloudflare Tunnel（cloudflared，TLS 在 Cloudflare 边缘终结）
  ├─ /app/*        → 面板 127.0.0.1:10820（管理需登录；/app/sub/<id> 为令牌鉴权，不走面板登录）
  └─ /ws/<地区码>  → sing-box 每地区一个 VLESS+WS 入站（本机端口）
                        │  route 按入站分发
                        ▼
                     sing-box 每地区一个 SOCKS5 出站（带代理账号密码）
                        ▼
                     arman-sub-core 单进程：每地区一个本机 SOCKS5 监听
                     （默认 18100 起），共享同一 Firefox 账号池与 ProxyPass
                        ▼
                     Mozilla / Fastly 出口（该地区）
```

核心进程另外提供一个本机 SOCKS5/HTTP 代理（默认 `127.0.0.1:10810`，当前选中地区），供本机程序直接使用。地区监听与面板、主代理都只绑本机回环；对外只经 Tunnel 暴露面板与订阅节点，不要把这些端口直接开到公网。

## 精简组件

Flutter App、移动绑定、TUN 全家桶、WARP、上游代理、分流 routing、桌面托盘/系统代理、自更新、AppImage、Windows 过滤驱动等整包删除，依赖只剩 quic/utls/crypto/net 等必需项。面板里对应的路由一并移除，旧配置里的相关字段只保留兼容读取、不再生效。非 Web 端口不再走 WARP 兜底，直接报错或按 Mozilla 可达端口处理。

## 新增功能

- **单进程多出口（A1）**：一个进程内每地区一个出口 Controller，共享同一账号池与 ProxyPass，不为每地区复制一份凭据。每地区一个本机 SOCKS5 监听（默认 18100 起，`ARMAN_REGION_SOCKS_BASE` 可改），供 sing-box 的 VLESS+WS 入站按地区转发。地区从 Mozilla 服务器清单自动获取、排除推荐位置 REC，每小时同步，新地区自动出现、下线自动关闭；当前清单约 32 个地区，以清单为准、不写死。Controller 懒创建，冷门地区只占监听、不唤醒会话，首连自动唤醒。
  - 端口分配规则：地区码按字母排序后，端口 = 基准端口 + 序号（0 起）。清单新增/下线一个地区时，排序靠后地区的端口会整体平移，sing-box 与 cloudflared 的对应映射必须跟着重新生成核对，否则节点会串地区。
- **订阅组**：本地 JSON 存储（数据目录 `subscriptions.json`，0600，原子写入），面板 API 增删改、启停，订阅链接 `/app/sub/<id>?format=...`，ID 即令牌，停用返回 403、未知返回 404、格式不认识返回 400。格式八种：默认按 UA 探测、Clash/mihomo、sing-box 新版 1.14+、sing-box 旧版 1.12–1.13、Surge、Loon、V2Ray/Base64、Quantumult X。节点名国旗加中文地区名，不带 Firefox。用法详见「订阅使用」。
- **保活**：核心定时器每 30 分钟串行错峰探活已唤醒地区，失败重试一次、重启上限与熔断按保守策略，冷门地区正常休眠、首连自动唤醒。探活只做 SOCKS 握手，不产生真实流量。
- **中英直接汉化**：语言包 `lang-zh.json` / `lang-en.json` 各 713 条，代码用 `t(key)` 查包、静态文案显式 `data-i18n` 绑定，不扫 DOM 猜译。顶部语言按钮在日夜切换左边，切换不刷新。
- **凭据联动**：面板改用户名/密码时，代理（SOCKS5）凭据自动同步为相同值，地区监听热更新，并改写 sing-box 配置里的 SOCKS 出站凭据后重启 sing-box。详见「凭据联动」。

## 从零部署

前置：一台 Linux 服务器（amd64/arm64 均可）、一个可登录的 Firefox 账户、一个托管在 Cloudflare 的域名（给 Tunnel 用）、sing-box（服务端建议 1.12+，与客户端格式要求一致）与 cloudflared。服务器需出站 TCP 443 可达 Mozilla/Fastly；传输方式选 h3 时还需出站 UDP 443，不通时回退 h2/h1，可用 `-check-quic` 自查。无需开入站端口。以下域名、UUID、密码均为占位符，换成自己的；真实值不要写进仓库或聊天。

### 1. 构建二进制

需要 Go 1.27.2 以上（以 `core/go.mod` 为准）。

```sh
git clone -b native https://github.com/eming0802/ArmanSub.git
cd ArmanSub/core
go vet ./...
go build -trimpath -ldflags "-s -w" -o arman-sub-core ./cmd/arman-vpn-core
./arman-sub-core -version
```

不想装 Go 也可以用仓库的 GitHub Actions：`native-core` 工作流在 `native` 分支 `core/**` 有推送时、或手动触发时构建，产物 artifact 名为 `arman-sub-core-linux-amd64`（需登录 GitHub 下载，artifact 有过期时间）。交叉编译其他架构：`CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build ...`，无需 CGO。

本地先冒烟跑一次：

```sh
./arman-sub-core -data-dir ./user-data -plain
# 面板 http://127.0.0.1:10820/app/ ，主代理 SOCKS5 127.0.0.1:10810
```

### 2. systemd 托管核心

仓库自带安装脚本 `core/scripts/install-systemd.sh`，可从源码构建或用现成二进制安装：

```sh
sudo BINARY=/path/to/arman-sub-core bash core/scripts/install-systemd.sh install
```

默认：服务名 `arman-vpn`、系统用户 `arman-vpn`、程序与数据在 `/opt/arman-vpn/`（二进制 `arman-vpn-core`、数据目录 `user-data/`），unit 带沙箱（`ProtectSystem=strict`、仅数据目录可写）。可用环境变量改：`SERVICE_NAME`、`SERVICE_USER`、`INSTALL_DIR`、`BINARY`。脚本还提供 `install/status/start/stop/restart/logs/add-account/panel/panel-info/setup-server/uninstall` 子命令。改 `SERVICE_NAME` 时，下文 drop-in 目录与 restart 命令里的服务名需同步替换。

订阅生成需要的环境变量（见下表）脚本不会替你写，用 systemd drop-in 注入：

```ini
# /etc/systemd/system/arman-vpn.service.d/env.conf
[Service]
Environment=ARMAN_SUB_HOST=vpn.example.com
Environment="ARMAN_SUB_UUID=<UUID>"
# Environment=ARMAN_SUB_WS_PATH=/ws/{code}
# Environment=ARMAN_REGION_SOCKS_BASE=18100
# Environment=ARMAN_SINGBOX_CONFIG=/opt/arman-vpn/sing-box.json  # sing-box 配置不在默认路径时必填，见变量清单
```

```sh
sudo systemctl daemon-reload
sudo systemctl restart arman-vpn
```

注意沙箱与凭据联动的冲突：联动要改写 sing-box 配置文件并 `systemctl restart` sing-box 服务，而默认 unit 的沙箱只放行数据目录、且服务用户无权重启其他服务。需要联动时在 drop-in 里追加放行，例如 `ReadWritePaths=<sing-box 配置所在目录>`，并给服务用户配置重启目标 unit 的权限（polkit 规则或 sudoers 精确授权，只授权那一条命令）；不放行则同步失败、只在日志里记 warn，改面板密码后要手工同步 sing-box。改完务必实测一次（见「凭据联动」）。

### 3. 首次登录与设防

顺序很重要：先设面板登录，再对外暴露。

1. 本机或 SSH 隧道打开面板：`ssh -L 10820:127.0.0.1:10820 <服务器>` 后访问 `http://127.0.0.1:10820/app/`；或用脚本 `sudo bash core/scripts/install-systemd.sh panel` 在终端设面板用户名密码（留空随机生成）。`setup-server` 子命令会把面板与代理监听打开到网络（非回环）并随机生成两套登录，打印在终端——面板是明文 HTTP，只适合可信内网且必须配防火墙；走 Tunnel 部署不要用它，按上文 SSH 隧道设登录即可。
2. 面板「账户」页添加 Firefox 账户，按提示完成邮箱验证码/验证器验证码等登录流程。数据目录里存的是账户凭据（明文 JSON、仅属主可读），备份与保管按密钥对待，不要提交仓库、不要打包外传。
3. 面板「设置」里确认：面板登录已设、代理账号密码已设（联动后与面板相同）、空闲休眠 `idle_sleep` 按需（默认 15 分钟，0 为不休眠；休眠后不续 ProxyPass、不查配额，下次连接自动唤醒）。

### 4. sing-box 路由层

sing-box 负责把每地区的 VLESS+WS 入站转发到核心对应的地区 SOCKS5 监听。地区码排序与端口对应关系先从核心日志确认（`region egress ready region=XX port=NNNNN`），或按「基准端口 + 排序序号」推算后逐个验证。配置骨架（以 JP、SG 两地区示意，其余地区同理复制；入站本机端口自选不冲突段，如 20000 起）：

```json
{
  "log": { "level": "info" },
  "inbounds": [
    { "type": "vless", "tag": "in-jp", "listen": "127.0.0.1", "listen_port": 20001,
      "users": [{ "uuid": "<与 ARMAN_SUB_UUID 相同的 UUID>" }],
      "transport": { "type": "ws", "path": "/ws/jp" } },
    { "type": "vless", "tag": "in-sg", "listen": "127.0.0.1", "listen_port": 20002,
      "users": [{ "uuid": "<与 ARMAN_SUB_UUID 相同的 UUID>" }],
      "transport": { "type": "ws", "path": "/ws/sg" } }
  ],
  "outbounds": [
    { "type": "socks", "tag": "out-jp", "server": "127.0.0.1", "server_port": 18100,
      "username": "<代理用户名>", "password": "<代理密码>" },
    { "type": "socks", "tag": "out-sg", "server": "127.0.0.1", "server_port": 18101,
      "username": "<代理用户名>", "password": "<代理密码>" },
    { "type": "direct", "tag": "direct" }
  ],
  "route": {
    "rules": [
      { "inbound": ["in-jp"], "outbound": "out-jp" },
      { "inbound": ["in-sg"], "outbound": "out-sg" }
    ],
    "final": "direct"
  }
}
```

上例端口仅为示意，实际以地区排序结果为准。配置里含代理密码，文件权限设 0600。校验并托管：

```sh
sing-box check -c /path/to/sing-box.json
sudo systemctl enable --now sing-box-arman   # unit 名与 ARMAN_SINGBOX_UNIT 对应
```

sing-box 的 unit 自己写：`ExecStart=/usr/local/bin/sing-box run -c /path/to/sing-box.json`，`Restart=on-failure`。核心联动改写的是这个 JSON 里所有 `type: socks` 出站的 `username/password`，改写后自动 `sing-box check`（二进制在 PATH 时）并重启 unit；配置文件不存在则联动跳过（无 sing-box 层时不报错）。

### 5. Cloudflare Tunnel 对外

```sh
sudo cloudflared tunnel login
sudo cloudflared tunnel create arman
sudo cloudflared tunnel route dns arman vpn.example.com
```

`/root/.cloudflared/config.yml` 的 ingress（上文命令全程 root 执行，凭据与配置都在 `/root/.cloudflared/`） 按路径分发，顺序敏感、兜底 404：

```yaml
tunnel: <tunnel-id>
credentials-file: /root/.cloudflared/<tunnel-id>.json
ingress:
  - hostname: vpn.example.com
    path: ^/app(/.*)?$
    service: http://127.0.0.1:10820
  - hostname: vpn.example.com
    path: ^/ws/jp(/.*)?$
    service: http://127.0.0.1:20001
  - hostname: vpn.example.com
    path: ^/ws/sg(/.*)?$
    service: http://127.0.0.1:20002
  # 其余地区同理，一地区一条，端口与 sing-box 入站对应
  - service: http_status:404
```

```sh
sudo mkdir -p /etc/cloudflared && sudo cp /root/.cloudflared/config.yml /etc/cloudflared/config.yml  # service install 后服务读 /etc/cloudflared/config.yml
sudo cloudflared service install
sudo systemctl enable --now cloudflared
```

地区多时 ingress 与 sing-box 配置都建议用脚本按地区清单生成，不要手抄。生成后逐地区验证出口国家与节点名一致再交付使用。订阅节点固定 443 端口、SNI 与 WS Host 均为订阅域名，与 Tunnel 的 HTTPS 入口对应，无需在服务器开任何入站端口。

### 6. 验证清单

- 面板经 Tunnel 打开需登录；未登录访问 API 被拒。
- 每地区 SOCKS5 本机直测出口：`curl -x socks5h://<用户>:<密码>@127.0.0.1:<地区端口> https://www.cloudflare.com/cdn-cgi/trace`，`loc=` 应为该地区（命令含密码，不要贴到公开日志）。
- 订阅链接各格式能拉取（见下），客户端导入后逐节点测出口国家对齐。
- 面板改一次密码后，确认 sing-box 配置已被联动改写且节点仍可用（日志无 warn）。
- 重启核心、sing-box、cloudflared 后仍可用；`systemctl status` 三者均 active。

## 环境变量清单

核心进程读取的环境变量（写在 systemd drop-in 或启动环境里）：

| 变量 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- |
| `ARMAN_SUB_HOST` | 订阅生成必填 | 无 | 订阅域名（Tunnel 主机名），节点 Host/SNI/WS Host 都用它 |
| `ARMAN_SUB_UUID` | 订阅生成必填 | 无 | VLESS UUID，须与 sing-box 入站 `users[].uuid` 一致 |
| `ARMAN_SUB_WS_PATH` | 否 | `/ws/{code}` | WS 路径模板，`{code}` 替换为小写地区码，须与 sing-box 入站 path、Tunnel ingress 对应 |
| `ARMAN_REGION_SOCKS_BASE` | 否 | `18100` | 地区 SOCKS5 基准端口，地区端口 = 基准 + 排序序号；取值须为正整数且小于 65000，并给全部地区留足端口段 |
| `ARMAN_SINGBOX_CONFIG` | 否 | `/opt/arman-panel/sing-box.json`（代码默认值，与安装目录 `/opt/arman-vpn` 无关） | 凭据联动改写的 sing-box 配置路径；配置不在默认路径时必须显式设置，文件不存在则联动跳过（只记 warn） |
| `ARMAN_SINGBOX_UNIT` | 否 | `sing-box-arman` | 联动后重启的 systemd unit 名 |
| `NO_COLOR` | 否 | 无 | 设任意值关闭终端彩色输出（安装脚本与状态屏） |

`ARMAN_SUB_HOST`/`ARMAN_SUB_UUID` 不设时，订阅组不能按地区自动生成节点，只能手工填节点；已建分组不受影响。改环境变量后需重启核心；订阅生成时按地区码引用与当前地区清单对账并用当前环境变量生成节点，改动对已有分组即时生效（清单或环境变量不可用时回退已存节点）。

安装脚本 `core/scripts/install-systemd.sh` 的环境变量：`BINARY`（现成二进制路径，不设则从源码构建）、`INSTALL_DIR`（默认 `/opt/arman-vpn`）、`SERVICE_NAME`（默认 `arman-vpn`）、`SERVICE_USER`（默认 `arman-vpn`）、`PURGE=1`（卸载时连数据一起删）。

命令行参数：`-data-dir DIR`（数据目录，默认二进制旁 `user-data/`）、`-plain`（打印日志而非状态屏）、`-verbose`（详细日志，含连接目标，隐私敏感、平时别开）、`-add-account`、`-list-accounts`、`-panel`（终端设面板登录）、`-setup-server USERNAME`、`-status`、`-version`、`-check-quic`。

数据目录主要文件：`config.json`（设置，含代理密码与面板密码哈希）、`subscriptions.json`（订阅组，含节点 UUID，0600）、账户凭据文件、`logs/`（按日日志）。整个目录按密钥保管。

## 订阅使用

面板「订阅」页管理分组：新建分组时勾选地区即按环境变量生成节点（域名/UUID/路径），也可手工填节点；分组可改名、增删节点、启停、删除。勾选以地区码引用存储，订阅生成时与当前地区清单对账：手动组不自动加入新地区，下线地区自动剔除、不输出死节点，面板会标记失效地区、保存时提示清理。编辑分组可打开「自动获取」开关：打开后地区勾选失效并灰显，订阅自动包含全部当前地区、随上游增减动态更新；关闭后恢复手动勾选（原勾选保留）。分组 ID 即订阅令牌，链接形如：

```text
https://vpn.example.com/app/sub/<分组ID>
https://vpn.example.com/app/sub/<分组ID>?format=clash
```

订阅链接本身不需面板登录，拿到链接即可拉取全部节点，按密钥对待：不要公开、不要转售、不要把完整链接贴进日志（访问日志会记录含令牌的路径）；泄露时停用或删除该分组（停用返回 403）并新建分组换链接。响应带 `Cache-Control: no-store`。

`format` 参数八种（面板复制菜单对应生成）：

| format | 客户端 | 说明 |
| --- | --- | --- |
| 不填 / `default` | 通用 | 按客户端 UA 自动探测；识别不了（含浏览器）给 V2Ray Base64 |
| `clash` | Clash/mihomo | YAML；别名 `mihomo`、`clash-meta`、`meta` |
| `singbox` | sing-box 1.14+ | JSON，typed DNS；别名 `sing-box` |
| `singbox-legacy` | sing-box 1.12–1.13 | JSON，旧版 DNS `address` 写法 |
| `surge` | Surge | 别名无 |
| `loon` | Loon | 别名无 |
| `v2ray` | v2rayNG/v2rayN 等 | Base64 的 `vless://` 列表；别名 `base64` |
| `quantumultx` | Quantumult X | 别名 `qx`；QX 只有一个 obfs-host 字段，SNI 与 WS Host 不同时以 SNI 为准 |

UA 探测细节：sing-box 客户端 UA 带版本号且低于 1.14 时自动给旧版格式，不带版本给新版。节点为 VLESS+WS+TLS，端口 443，节点名「国旗 + 中文地区名」。冷门地区节点首连会唤醒会话，比常驻地区慢几秒，属正常。

## 面板功能

面板在 `/app/`，中英双语（顶部按钮切换、不刷新），日夜主题。页面：

- **概览**：连接状态、当前账户与配额、延迟/速度、运行时长、连接测试（经隧道发 HTTPS 请求并分阶段计时）、重启代理、最近动态。
- **服务器**：服务器清单与真延迟测试、选地区（自动推荐/自动最快/指定）。主代理（10810）走这里选的地区；地区节点不受此选择影响，各走各的。
- **账户**：添加/重新登录 Firefox 账户（邮箱码、验证器码等提示都在面板内）、账户排序与启用禁用、配额刷新、备份导入导出。账户按顺序使用，当前账户用量达切换阈值（设置里可调，默认 95%）自动切下一个，不断开已有连接。
- **订阅**：分组增删改、启停、勾地区生成节点、按格式复制订阅链接、二维码与导入链接。
- **日志**：运行日志查看，排查联动同步、地区唤醒、保活失败先看这里。
- **设置**：面板登录凭据（代理凭据由联动同步，见「凭据联动」）、代理监听、空闲休眠、传输方式（h2/h3/h1）、DNS、账户切换阈值等。设置保存带 revision 乐观锁：别处改过时保存返回 409 并要求刷新确认，不要两个人/两个窗口同时改；强制刷新页面可清旧缓存。
- **帮助**：使用说明。

面板本身是 HTTP，靠 Tunnel 提供 HTTPS；不要把面板端口直接暴露公网明文。无登录凭据时面板只答本机，设了登录才允许其他设备访问——经 Tunnel 访问前务必先设登录。

## 凭据联动

三套凭据互相独立，不要混淆：

1. **Firefox 账户**：登录 Mozilla 用，存在数据目录，只在「账户」页管理。
2. **面板登录**：用户名 + 密码（密码只存哈希），进面板用。
3. **代理凭据**：SOCKS5 用户名密码，地区监听与主代理共用，sing-box 出站也用它拨地区监听。

联动规则：在面板「设置」里改面板用户名或密码保存后，代理凭据自动同步为相同值——改密码则代理密码一并换新；只改用户名则代理密码保持不变（与未改的面板密码一致）。同步动作：地区监听立即热更新（不重启核心）、改写 `ARMAN_SINGBOX_CONFIG` 中全部 SOCKS 出站的用户名密码、校验并重启 sing-box unit。订阅 UUID 与分组令牌不受影响，客户端订阅不用换。

注意事项：

- 同步失败（沙箱未放行、权限不足、sing-box 配置路径不对）只记 warn 日志、保存本身仍成功，表现为节点连不上。改完密码后看一眼日志，并实测一个节点再确认完成。
- 联动只在经面板设置保存时触发；手工改 `config.json` 或用 `-panel` 命令改登录后，需自行核对 sing-box 配置是否一致。
- 改密码瞬间已有连接不断，新连接用新凭据；sing-box 重启会断开经它转发的现有连接几秒。

## 维护方式

冻结上游基线接受分叉。定期看上游 release，只挑安全修复、Mozilla 接口适配、新地区与协议改进合并，每批编译与相关测试验证；无用功能更新不跟。改动集中在新文件（`internal/subscription/`、`internal/service/regions.go`、`internal/service/subscription_api.go`、`internal/service/singbox_sync.go`、语言包），少改原文件，降低挑合并冲突。`main` 与 `native` 保持指向同一提交，改完一处同步另一处。

更新部署：重新构建二进制 → 替换安装目录二进制（保留数据目录）→ 重启服务 → 按「验证清单」复测。地区清单变化时另外核对 sing-box/cloudflared 端口映射；订阅分组生成时自动对账，自动获取组无需处理，手动组按需勾选新地区。

## 风险提示

- **非官方客户端**：本项目不是 Mozilla 官方产品，单账号多地区并发偏离官方设计用途。官方未公开针对多实例的明确条文，但保留暂停违规用户的权利；账号被拒、需重新登录、配额规则变化都可能发生，不能保证长期可用。
- **配额**：配额按账号计、全部地区共享，不是每地区一份。常规每月 50GB、超限暂停到下月；2027-01-31 前不限量为官方活动口径，以官方说明为准。多账号切换是故障转移用途，不要用多账号绕配额。
- **自用边界**：订阅只给自己用，不公开、不转售、不共享给他人；保活保持保守间隔，不要改成高频探活或全地区常驻唤醒。
- **出口质量**：出口是 Fastly 机房段、单地区池子不大，个别地区出口国家可能与标称不一致（上游调度/地理库问题），适合固定地区出口，不适合当大轮换 IP 池；重要用途先逐节点验证出口。
- **安全**：面板、订阅链接、数据目录、sing-box 配置都含凭据，按密钥保管（drop-in 文件含 UUID 建议 0600）；面板必须设登录再经 Tunnel 暴露，地区 SOCKS5 与主代理端口不要开公网。
- **Cloudflare 可见性**：Tunnel 在 Cloudflare 边缘终结 TLS、VLESS 本身不加密，目标地址与流量内容对 Cloudflare 可见；用 Tunnel 承载代理流量也受 Cloudflare 条款约束，敏感用途自行评估。

GPL-3.0，见 LICENSE。
