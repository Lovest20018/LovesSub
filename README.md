# LovestSUB · Mihomo 多源订阅可视化融合器

> **专为「自带私有 DNS / Hosts 的多机场 + 自建节点融合」设计的 100% 纯浏览器本地工具**  
> 通用 FlClash · Clash Verge / Verge Rev · Clash Party / Mihomo Party · Clash Mi · OpenClash（Meta 内核）· Bettbox

在浏览器内存中导入多份异构 Mihomo 订阅，可视化筛选节点、编排地区与分流策略组，导出双端通用的 `mihomo_merged.yaml`。全程零后端、零上传，打开网页或双击单文件 HTML 即可离线使用。

---

## 核心特色：与传统订阅合并工具的区别

市面上大多数订阅转换 / 合并工具只负责把多个订阅的 `proxies:` 拼在一起，**一旦遇到自带私有加密 DNS（DoH / DoT / DoQ）或 `hosts` 域名别名调度的机场，往往会出现合并后节点连不上、解析被污染、或多家机场 DNS 互相冲突的问题**。

LovestSUB 针对**私有 DNS 机场融合场景**做了完整的底层处理与可视化诊断：

1. **按来源严格隔离专属私有 DNS（`nameserver-policy`）**  
   自动识别开启提取的订阅中自带的私有加密 DNS（`https://` / `tls://` / `quic://`，自动剔除阿里、腾讯、Google、Cloudflare 等常见公共 DNS），仅将该来源自身的节点域名与 `hosts` 域名绑定到该来源自己的 DoH，**A 机场域名只走 A 机场私有 DNS，B 机场域名只走 B 机场私有 DNS，普通机场与自建节点走标准公共 DoH**，彻底避免多源串流与污染。
2. **原生支持 `hosts` 域名别名映射 + 本机回环 DNS 联动**  
   自动合并各来源顶层 `hosts`（兼容字符串与数组，支持 `entry.example: origin.cdn.example` 域名别名）；针对 Mihomo 内核中 `proxy-server-nameserver` 不直接处理 `hosts` 别名的问题，保留 `dns.listen: 127.0.0.1:<port>` 与 `proxy-server-nameserver: [udp://127.0.0.1:<port>]` 本机回环联动，确保别名调度与按源 DoH 真正生效。
3. **全来源节点与 DoH 域名自动放行 `fake-ip-filter`**  
   无论该来源是否开启私有 DNS 提取（包括纯域名自建节点与普通机场），所有已导出节点的非 IP 服务器域名、合并后的 `hosts` 相关域名及专属 DoH 主机名都会自动去重写入 `fake-ip-filter`，避免 Fake-IP 模式下节点建连死循环。
4. **普通机场开箱兼容，支持逐源精细控制**  
   不带私有 DNS 的普通机场不会生成多余的 `nameserver-policy` 条目，且每个来源卡片都可独立开关「提取专属 DoH 与 Hosts」；模块四提供只读 **DNS 与 Hosts 隔离诊断面板**，导出前一眼核对每家机场的域名绑定关系。

| 能力对比 | 传统订阅转换 / 手动拼接 | LovestSUB |
| --- | --- | --- |
| 私有 DoH / DoT / DoQ 自动提取 | 通常丢弃或全部混用导致串流 | **按来源严格隔离至 `nameserver-policy`** |
| `hosts` 域名别名 + 回环 DNS | 容易遗漏或被 `proxy-server-nameserver` 绕过 | **自动合并 `hosts` + 本机回环端口联动** |
| 自建域名 / 节点域名防 Fake-IP | 需手工逐条维护 `fake-ip-filter` | **全来源节点、Hosts、DoH 主机名自动放行** |
| 隐私与运行形态 | 多依赖第三方转换后端，存在订阅泄露风险 | **100% 纯浏览器内存处理，支持离线单文件 HTML** |
| 可视化微调与空组保护 | 改文本易出错，易产生空策略组或悬空引用 | **节点/地区/分流组所见即所得，0 节点空组自动裁剪** |

---

## 在线使用与离线下载

- **[在线静态网站（GitHub Pages）](https://lovest20018.github.io/LovesSub/?v=1.4.0)** 打开时会绕过缓存检查本站版本，只在尚未操作时自动切换新版。点击右上角「下载离线版」可保存单文件 `LovestSUB-offline.html`。离线版不联网检查版本。
- **GitHub Releases 离线包**：前往仓库 [Releases](https://github.com/Lovest20018/LovesSub/releases) 下载 `LovestSUB-offline.html`（双击直接打开使用）或 `LovestSUB-dist.zip`（适合直接托管到静态服务器），并附 `SHA256SUMS.txt` 校验文件。

---

## 使用方法

1. 打开在线静态网站或本地单文件 `LovestSUB-offline.html`（构建产物位于 `dist/index.html`）。将 YAML 拖入来源卡片、选择文件或粘贴原文，也可点击右上角载入脱敏演示数据体验完整流程；导入成功后可折叠原文保护屏幕隐私。
2. 对自带私有 DoH / Hosts 的机场开启该来源卡片的 **「提取专属 DoH 与 Hosts」**，自建节点或无需提取的普通订阅关闭即可。
3. 在「节点池筛选」勾选或行内重命名节点。默认正则自动识别「剩余流量」「套餐到期」及 `331.75 G | 700.00 G` 等配额信息节点。
4. 在「地区与策略组」调整地区匹配、排除正则和候选顺序。默认手动选择，也可切换到自动测速或故障转移。
5. 在「诊断与导出」核对 `nameserver-policy` 按源隔离、Hosts 别名表、Fake-IP 放行统计与实时 YAML 预览，再复制或下载 `mihomo_merged.yaml`。

---

## 默认分组

| 策略组 | 候选顺序 |
| --- | --- |
| 🚀默认代理 | 香港 → 美国 → 日本 → 新加坡 → 其他 |
| 🤖AI | 美国 → 日本 → 新加坡 → 香港 → 其他 |
| ▶️Youtube、🔍Google、✈️Telegram | 默认代理 → 香港 → 美国 → 日本 → 新加坡 → 其他 |

地区组排除流量、到期提示和 `smartspeedtest@hide`。LAX 归美国。带 `Premium` 标记的节点按地区正常分组，未匹配香港、美国、日本或新加坡的节点归入「其他」。导出时使用已勾选的具体节点，自动移除空地区及其引用。

来源组、全部节点、Gemini、DisneyPlus 和 Microsoft 可按需启用。台湾可从地区模板添加。OpenAI 和 Claude 模板优先于通用 AI 规则。

已有用户会保留已保存的分组偏好。如需切换到新默认值，可先导出偏好备份，再点击「恢复默认」。此操作会重置来源、分组、自定义规则及导出设置。

---

## 秋风广告过滤

在「诊断与导出」选择 [AWAvenue 秋风广告规则](https://github.com/TG-Twilight/AWAvenue-Ads-Rule) 的完整版、仅广告或关闭。默认使用完整版，旧偏好没有该选项时也会启用。仅广告版适合排查误拦截。关闭后不生成秋风规则或下载地址。

Mihomo 客户端每 24 小时更新域名规则集，命中时执行 `REJECT`。规则顺序为手写前置规则 → 私有网络直连（若启用）→ 秋风 → 服务分流 → 国内直连（若启用）→ 默认代理。可用前置规则放行个别域名。选择 jsDelivr 时秋风同步使用 jsDelivr，MetaCubeX 自定义前缀不会替换秋风的 GitHub Raw 地址。

全局 `ipv6: true` 保持开启。`dns.ipv6` 默认关闭，只控制 Mihomo DNS 是否返回 AAAA 记录。需要通过该 DNS 解析 IPv6 域名时可单独打开。

## Mihomo 客户端导入指南（自带私有 DNS 机场必读）

> **为什么需要关闭客户端的 DNS 覆写？**  
> 自带私有 DoH / Hosts 的订阅依赖配置文件中按源隔离的 DNS 解析。若客户端开启了「覆写 DNS」，客户端会强行用公共 DNS 顶掉配置里的 `nameserver-policy`、Hosts 别名与本机回环解析，容易触发公共 DNS 污染，导致节点域名无法解析或连不上。

网页顶部「导入指南」按钮和模块四导出区均可随时查阅各客户端精确步骤：

| 客户端 | 导入操作 |
| --- | --- |
| **FlClash** | 打开「工具」→「进阶设置」→「DNS」，关闭 **「覆写 DNS」**。 |
| **Clash Verge / Verge Rev** | 更新至最新版本，正常导入并使用「规则模式」；在设置中关闭 **「DNS 覆写」**，点击旁边齿轮关闭 **「IPv6」**。 |
| **Clash Party / Mihomo Party** | 正常导入并使用「规则模式」，在面板关闭 **「DNS 覆写」**。 |
| **Clash Mi** | 导入时选择 **「内置不覆写」**，并禁用 **「自动更新」**。 |
| **OpenClash（Meta 内核）** | 打开「覆写设置」→「DNS 设置」，禁用 **「自定义上游 DNS 服务器」** 和 **「遵守规则」**。 |
| **Bettbox** | 正常导入本配置即可。 |

---

## 本地隐私与底层生成规范

- **零上传**：YAML 解析、节点处理、DoH 隔离与导出全部在浏览器内存中完成；打包产物为单文件 HTML，无任何外部运行时脚本或样式请求。
- **敏感数据绝不落盘**：`localStorage` 与 `mihomo_merger_preferences.json` 仅保存非敏感结构偏好，严格过滤原始 YAML、节点密码、UUID、服务器地址和 `node:` 引用。
- **双端轻量规范**：不硬编码 `tun:` 块（交由各平台客户端原生接管），不开启 `geodata-mode: true`（全部走轻量 `.mrs` 二进制规则集）；严格保障 Gemini / YouTube 规则位于 Google 之前，全部 IP 规则自动携带 `,no-resolve`；使用 `js-yaml` `lineWidth: -1` 与 `noRefs: true` 序列化，确保超长 `nameserver-policy` 域名键不折行、无锚点、Emoji 原样输出。

---

## 本地开发

```bash
npm install
npm run dev
npm test
npm run build
```

构建输出为单文件 `dist/index.html`，可直接本地双击打开或部署到任意静态站点。
