# LovestSUB · Mihomo 多源订阅融合器

通用 FlClash · Clash Verge · Mihomo Party · Clash Mi · OpenClash · 纯浏览器本地处理

在浏览器中导入多份 Mihomo 订阅，筛选节点、编排策略组，再导出 `mihomo_merged.yaml`。适用于 FlClash、Clash Verge / Verge Rev、Clash Party / Mihomo Party、Clash Mi、OpenClash（Meta 内核）和 Bettbox。

## 在线使用与离线下载

- **在线静态网站（GitHub Pages）**：[https://lovest20018.github.io/LovesSub/](https://lovest20018.github.io/LovesSub/) （依然 100% 在本地浏览器运行，零上传；页面右上角支持点击 **「下载离线版」** 直接保存纯净单文件 `LovestSUB-offline.html`）
- **GitHub Releases 离线包**：前往仓库 [Releases](https://github.com/Lovest20018/LovesSub/releases) 下载 `LovestSUB-offline.html`（双击直接打开使用）或 `LovestSUB-dist.zip`（适合直接托管到静态服务器），并附 `SHA256SUMS.txt` 校验文件。

## 使用方法

1. 直接打开 `dist/index.html`。将 YAML 拖入来源卡片、选择文件或粘贴原文，也可载入脱敏演示数据。导入成功后可折叠原文。
2. 在节点池勾选和重命名节点。默认正则会标记「剩余流量」和 `331.75 G | 700.00 G` 等配额提示。
3. 在模块三设置地区组和候选顺序。内置 Gemini、YouTube、Google、DisneyPlus、Telegram、Microsoft，也可添加 OpenAI、Claude、Netflix、Spotify、GitHub、Twitter / X、Apple、Steam 模板或自定义分流组。
4. 在「规则明细与补充」查看实际生成的规则，并按行补充。`DOMAIN-SUFFIX,example.com` 可自动补全当前组名，IP 规则会补齐 `no-resolve`。自定义组可放在 YouTube 与 Google 之间，或 Microsoft 之后、国内直连之前。
5. 在模块四检查回环 DNS、Hosts、Fake-IP 放行和实时 YAML，再复制或下载配置。

## Mihomo 客户端导入指南

订阅自带私有 DoH / Hosts 时，按客户端操作保留配置中的 DNS 设置。网页顶部「导入指南」和模块四均可随时查看步骤。

| 客户端 | 导入操作 |
| --- | --- |
| FlClash | 打开「工具」→「进阶设置」→「DNS」，关闭「覆写 DNS」。 |
| Clash Verge / Verge Rev | 更新至最新版本，正常导入并使用「规则模式」。在设置中关闭「DNS 覆写」，点旁边齿轮关闭「IPv6」。 |
| Clash Party / Mihomo Party | 正常导入并使用「规则模式」，在面板关闭「DNS 覆写」。 |
| Clash Mi | 导入时选择「内置不覆写」，并禁用「自动更新」。 |
| OpenClash（Meta 内核） | 打开「覆写设置」→「DNS 设置」，禁用「自定义上游 DNS 服务器」和「遵守规则」。 |
| Bettbox | 正常导入本配置即可。 |

私有 DoH / Hosts 依赖订阅指定的 DNS 解析。关闭客户端 DNS 覆写可保留按来源隔离的 `nameserver-policy`、Hosts 和本机回环解析，避免公共 DNS 污染导致节点域名解析异常。

## 本地处理与偏好

- YAML 解析、节点处理和导出都在浏览器内存中完成。网页为单文件，可离线打开。导出的规则镜像 URL 由 Mihomo 客户端按配置使用。
- `localStorage` 与 `mihomo_merger_preferences.json` 仅保存结构偏好，排除原始 YAML、节点密码、UUID、服务器地址和 `node:` 引用。旧偏好通过同一存储键自动迁移到 v3。
- 导出合并来源 Hosts，将已导出节点的非 IP 域名和启用提取的 Hosts、专属 DoH 域名加入 `fake-ip-filter`，保持回环 DNS 端口一致，自动裁剪空组。TUN 由客户端接管，规则集使用 `.mrs`。生成的 YAML 使用 `lineWidth: -1` 和 `noRefs: true`，原样保留 Emoji。

## 本地开发

```bash
npm install
npm run dev
npm test
npm run build
```

构建输出为单文件 `dist/index.html`，可直接本地打开或部署到静态站点。
