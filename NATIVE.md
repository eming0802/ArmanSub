# Native 架构说明

直接改原代码版：深删、订阅、按服务器清单自动同步的多地区出口、保活、直接汉化语言包均已进核心。`main` 为默认分支，当前与 `native` 分支指向同一提交，线上部署即此版本。部署步骤、环境变量、订阅与面板用法见 [README.md](README.md)，本文只记架构要点与改动落点。

## 架构要点

- **单进程多出口（A1）**：`core/internal/service/regions.go`。每地区一个出口 Controller，共享同一账号池与 ProxyPass；每地区一个回环 SOCKS5 监听（基准端口 `ARMAN_REGION_SOCKS_BASE`，默认 18100，地区码字母排序后按序号分配）。地区从服务器清单自动发现、排除 REC，每小时同步；Controller 懒创建，冷门地区只占监听。清单增减地区会平移靠后地区的端口，sing-box/cloudflared 映射须同步重新生成。
- **订阅**：`core/internal/subscription/`（纯逻辑、只依赖标准库）+ `core/internal/service/subscription_api.go`（HTTP 路由）。分组存数据目录 `subscriptions.json`（0600、原子写），链接 `/app/sub/<id>?format=...`，ID 即令牌。八种格式：default 按 UA 探测、clash、singbox（1.14+）、singbox-legacy（1.12–1.13）、surge、loon、v2ray（Base64）、quantumultx。节点按 `ARMAN_SUB_HOST` / `ARMAN_SUB_UUID` / `ARMAN_SUB_WS_PATH`（默认 `/ws/{code}`）生成；勾选存地区码引用（`region_codes`），生成时与当前地区清单对账剔除下线地区；`auto_regions` 开关打开的分组自动包含全部当前地区，面板中地区勾选灰显不可选。
- **保活**：`core/internal/subscription/keepalive.go` 纯逻辑 + regions.go 定时器。每 30 分钟串行错峰探活已唤醒地区（SOCKS 握手），重试一次、重启上限 3、连续最终失败超过 8 次熔断；冷门地区休眠、首连唤醒。空闲休眠是核心自身的 `idle_sleep`（默认 15 分钟，0 关闭），不是上游限制。
- **凭据联动**：面板改用户名/密码 → 代理凭据同步为相同值（只改用户名时代理密码不变）→ 地区监听热更新 → `core/internal/service/singbox_sync.go` 改写 sing-box 配置（`ARMAN_SINGBOX_CONFIG`，代码默认 `/opt/arman-panel/sing-box.json`、与安装目录无关，配置不在该路径时须显式设置，不存在则跳过）中全部 SOCKS 出站凭据、校验后重启 unit（`ARMAN_SINGBOX_UNIT`，默认 `sing-box-arman`）。订阅 UUID/令牌、Firefox 账户不受影响。同步失败只记 warn，须看日志并实测节点。
- **汉化**：`core/internal/service/web/lang-zh.json` / `lang-en.json` 各 713 条，`t(key)` 查包 + 静态文案 `data-i18n` 显式绑定，顶部按钮切换不刷新。
- **设置乐观锁**：设置保存带 revision/ETag，过期保存返回 409 不写入，避免并发改设置互相覆盖。

## 改动落点

新功能集中在新文件，少改上游原文件，降低挑合并上游提交的冲突：

| 文件 | 内容 |
| --- | --- |
| `core/internal/subscription/` | 订阅组模型、存储、八格式生成、保活逻辑 |
| `core/internal/service/regions.go` | 多地区出口、地区同步、保活定时器、按环境变量生成节点 |
| `core/internal/service/subscription_api.go` | 订阅组 CRUD 与订阅链接路由 |
| `core/internal/service/singbox_sync.go` | sing-box 凭据同步 |
| `core/internal/service/web/lang-*.json` | 中英语言包 |
| `.github/workflows/native-core.yml` | native 分支 CI：vet/test/build，产物 `arman-sub-core-linux-amd64` |

## 维护约定

- 只挑上游安全修复、Mozilla 接口适配、新地区与协议改进合并，无用功能不跟；每批编译与相关测试验证后再部署。
- `main` 与 `native` 保持同一提交。
- 风险边界：非官方客户端、单账号多地区并发、配额全地区共享、自用不转售，详见 README「风险提示」。
