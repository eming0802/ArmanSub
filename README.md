# Arman Native

服务器版 Arman：直接改上游源码的分支，不是补丁注入版。补丁版在 `patch` 分支，上游原版零改动；本分支 `native` 把需要的功能做进核心，把不需要的整包删掉，以后自己维护、只挑上游有用的提交合并。

非官方项目，与 Mozilla 无隶属关系。出口走 Mozilla/Fastly，账号配额与官方规则以 Mozilla 公开说明为准：每月 50GB（2027-01-31 前不限量为官方活动口径），超限暂停到下月。

## 删掉了什么

Flutter App、移动绑定、TUN 全家桶、WARP、上游代理（不考虑 Mozilla 被墙环境部署，配置字段只保留兼容、不再生效）、分流 routing、桌面托盘/系统代理、自更新、AppImage、Windows 过滤驱动等整包删除，依赖只剩 quic/utls/crypto/net 等必需项。面板里对应的路由一并移除，旧配置里的相关字段只保留兼容读取、不再生效。非 Web 端口不再走 WARP 兜底，直接报错或按 Mozilla 可达端口处理。

## 融入了什么

- **单进程多出口（A1）**：一个进程内每地区一个出口 Controller，共享同一账号池与 ProxyPass，不再是 32 个独立进程复制 33 份凭据。每地区一个本机 SOCKS5 监听（默认 18100 起，`ARMAN_REGION_SOCKS_BASE` 可改），供 sing-box 的 VLESS+WS 入站按地区转发。地区从服务器清单自动获取、排除推荐位置 REC，每小时同步，新地区自动出现、下线自动关闭；Controller 懒创建，冷门地区只占监听、不唤醒会话。
- **订阅组**：本地 JSON 存储（数据目录 `subscriptions.json`，0600），面板 API 增删改、启停，订阅链接 `/app/sub/<id>?format=...`，ID 即令牌，停用返回 403、未知返回 404。格式八种：默认按 UA 探测、Clash/mihomo、sing-box 新版 1.14+、sing-box 旧版 1.12–1.13、Surge、Loon、V2Ray/Base64、Quantumult X。节点名国旗加中文地区名，不带 Firefox。
- **保活**：核心定时器每 30 分钟串行错峰探活已唤醒地区，失败重试一次、重启上限与熔断按保守策略，冷门地区正常休眠、首连自动唤醒。
- **中英直接汉化**：语言包 `lang-zh.json` / `lang-en.json` 各 537 条，代码用 `t(key)` 查包、静态文案显式 `data-i18n` 绑定，不扫 DOM 猜译。顶部语言按钮在日夜切换左边，切换不刷新。

订阅节点生成需要环境变量：`ARMAN_SUB_HOST`（订阅域名）、`ARMAN_SUB_UUID`（VLESS UUID）、可选 `ARMAN_SUB_WS_PATH`（默认 `/ws/{code}`，`{code}` 为小写地区码）。不设则订阅组只能手工填节点。

## 构建与运行

需要 Go 1.27.2 以上。

```sh
cd core
go build ./...
go build -o arman-vpn-core ./cmd/arman-vpn-core
./arman-vpn-core -data-dir ./user-data -plain
```

面板默认 `http://127.0.0.1:10820/app/`，SOCKS5 默认 `127.0.0.1:10810`。服务器部署请给面板设登录、代理设账号密码，不要把无密码面板暴露公网。

## 维护方式

冻结上游基线接受分叉。定期看上游 release，只挑安全修复、Mozilla 接口适配、新地区与协议改进合并，每批编译与相关测试验证；无用功能更新不跟。改动集中在新文件（`internal/subscription/`、`service/regions.go`、`service/subscription_api.go`、语言包），少改原文件，降低挑合并冲突。

## 风险提示

单账号多地区并发偏离官方设计用途，官方未公开针对多实例的明确条文，但保留暂停违规用户的权利。订阅只给自己用、不公开不转售，不多账号绕配额，保活保持保守间隔。出口是 Fastly 机房段、单地区池子不大，适合固定地区出口，不适合当大轮换 IP 池。

GPL-3.0，见 LICENSE。
