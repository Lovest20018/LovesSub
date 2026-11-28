/**
 * Sanitized synthetic demonstration configurations for zero-config exploration:
 * - selfhost: Self-hosted nodes with domain-based servers (verifies fake-ip-filter inclusion without DoH extraction)
 * - sub_a: Provider A with dedicated DoH + public DNS mixed + info nodes
 * - sub_b: Provider B with dedicated DoH/DoT + hosts domain aliases (string & array) + duplicate node name + info nodes
 */
export const DEMO_SOURCE_YAML: Record<string, string> = {
  selfhost: `# 自建节点演示配置（仅含 proxies 列表，域名型服务器，不提取专属 DoH）
proxies:
  - name: "SelfHost US LAX Pro"
    type: vless
    server: lax-pro.selfhost-demo.example
    port: 443
    uuid: 11111111-2222-3333-4444-555555555555
    network: tcp
    tls: true
    udp: true
    flow: xtls-rprx-vision
    servername: www.microsoft.com
    reality-opts:
      public-key: DEMO_PUBLIC_KEY_SELFHOST_LAX
      short-id: a1b2c3d4
    client-fingerprint: chrome

  - name: "💎 SelfHost JP TYO Edge"
    type: hysteria2
    server: tyo-edge.selfhost-demo.example
    port: 8443
    password: demo-hy2-password-selfhost
    sni: tyo-edge.selfhost-demo.example
    skip-cert-verify: false
`,

  sub_a: `# 订阅来源 A 演示配置（完整 Clash YAML，含专属 DoH 与公共 DNS 混排）
dns:
  enable: true
  nameserver:
    - https://223.5.5.5/dns-query
    - https://doh.pub/dns-query
    - https://doh-a.provider-a.example/dns-query

hosts:
  portal.provider-a.example: origin-portal.provider-a.example

proxies:
  - name: "剩余流量：428.6 GB"
    type: ss
    server: info.provider-a.example
    port: 443
    cipher: aes-128-gcm
    password: demo-info-password

  - name: "套餐到期：2027-06-30"
    type: ss
    server: info.provider-a.example
    port: 443
    cipher: aes-128-gcm
    password: demo-info-password

  - name: "Hong Kong 01 | IEPL"
    type: trojan
    server: hk01.provider-a.example
    port: 443
    password: demo-trojan-pass-a1
    sni: hk01.provider-a.example
    udp: true

  - name: "Hong Kong 02 | IEPL"
    type: trojan
    server: hk02.provider-a.example
    port: 443
    password: demo-trojan-pass-a2
    sni: hk02.provider-a.example
    udp: true

  - name: "Japan Tokyo 01"
    type: trojan
    server: jp01.provider-a.example
    port: 443
    password: demo-trojan-pass-a3
    sni: jp01.provider-a.example
    udp: true

  - name: "Singapore 01 | Native"
    type: trojan
    server: sg01.provider-a.example
    port: 443
    password: demo-trojan-pass-a4
    sni: sg01.provider-a.example
    udp: true

  - name: "Taiwan Taipei 01"
    type: trojan
    server: tw01.provider-a.example
    port: 443
    password: demo-trojan-pass-a5
    sni: tw01.provider-a.example
    udp: true

  - name: "United States San Jose 01"
    type: trojan
    server: us01.provider-a.example
    port: 443
    password: demo-trojan-pass-a6
    sni: us01.provider-a.example
    udp: true
`,

  sub_b: `# 订阅来源 B 演示配置（完整 Clash YAML，含专属 DoH/DoT 与 hosts 域名别名映射）
hosts:
  entry-hk.provider-b.example: relay-hk.cdn-b.example
  entry-sg.provider-b.example:
    - relay-sg1.cdn-b.example
    - relay-sg2.cdn-b.example
  static-ip.provider-b.example: 203.0.113.42

dns:
  enable: true
  nameserver:
    - https://dns.alidns.com/dns-query
    - https://dns.provider-b.example/dns-query
    - tls://dot.provider-b.example:853

proxies:
  - name: "官网公告：请及时更新订阅"
    type: vmess
    server: notice.provider-b.example
    port: 443
    uuid: aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee
    alterId: 0
    cipher: auto

  - name: "Traffic Expire: 2027-08-15"
    type: vmess
    server: notice.provider-b.example
    port: 443
    uuid: aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee
    alterId: 0
    cipher: auto

  - name: "香港 01 | 专线"
    type: ss
    server: entry-hk.provider-b.example
    port: 20443
    cipher: 2022-blake3-aes-128-gcm
    password: demo-ss2022-password-b1
    udp: true

  - name: "香港 01 | 专线"
    type: ss
    server: entry-hk.provider-b.example
    port: 20444
    cipher: 2022-blake3-aes-128-gcm
    password: demo-ss2022-password-b2
    udp: true

  - name: "日本 大阪 01"
    type: ss
    server: jp-osaka.provider-b.example
    port: 20443
    cipher: 2022-blake3-aes-128-gcm
    password: demo-ss2022-password-b3
    udp: true

  - name: "狮城 01 | 低延迟"
    type: ss
    server: entry-sg.provider-b.example
    port: 20443
    cipher: 2022-blake3-aes-128-gcm
    password: demo-ss2022-password-b4
    udp: true

  - name: "美国 洛杉矶 01"
    type: ss
    server: us-la.provider-b.example
    port: 20443
    cipher: 2022-blake3-aes-128-gcm
    password: demo-ss2022-password-b5
    udp: true

  - name: "英国 伦敦 01"
    type: ss
    server: uk-lon.provider-b.example
    port: 20443
    cipher: 2022-blake3-aes-128-gcm
    password: demo-ss2022-password-b6
    udp: true
`,
};
