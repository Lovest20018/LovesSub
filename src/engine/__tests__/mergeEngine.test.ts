import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';
import {
  ALL_NODES_GROUP_NAME,
  createDefaultPreferences,
  MAIN_GROUP_NAME,
  ROUTING_GROUP_QUICK_TEMPLATES,
  RULE_MIRROR_URLS,
} from '../../constants/defaults';
import { DEMO_SOURCE_YAML } from '../../constants/demoData';
import type { NodeOverride, ParsedSourceData, RoutingGroupConfig } from '../../types';
import { buildMergedConfig } from '../mergeEngine';
import { buildNodePool, buildUncheckInfoNodeOverrides } from '../nodePool';
import { parseSourceYaml } from '../parser';

function parseDemoSources(): Record<string, ParsedSourceData> {
  return {
    selfhost: parseSourceYaml('selfhost', DEMO_SOURCE_YAML.selfhost),
    sub_a: parseSourceYaml('sub_a', DEMO_SOURCE_YAML.sub_a),
    sub_b: parseSourceYaml('sub_b', DEMO_SOURCE_YAML.sub_b),
  };
}

function buildDemoMerged(options?: {
  uncheckInfo?: boolean;
  overrides?: Record<string, NodeOverride>;
  mutatePrefs?: (prefs: ReturnType<typeof createDefaultPreferences>) => void;
}) {
  const prefs = createDefaultPreferences();
  options?.mutatePrefs?.(prefs);
  const parsedBySource = parseDemoSources();

  let nodeOverrides: Record<string, NodeOverride> = { ...(options?.overrides ?? {}) };
  const initialPool = buildNodePool({
    sources: prefs.sources,
    parsedBySource,
    nodeOverrides,
    excludeInfoRegex: prefs.excludeInfoRegex,
    regions: prefs.regions,
  });

  if (options?.uncheckInfo !== false) {
    nodeOverrides = buildUncheckInfoNodeOverrides(initialPool, nodeOverrides);
  }

  const poolNodes = buildNodePool({
    sources: prefs.sources,
    parsedBySource,
    nodeOverrides,
    excludeInfoRegex: prefs.excludeInfoRegex,
    regions: prefs.regions,
  });

  const result = buildMergedConfig({
    sources: prefs.sources,
    parsedBySource,
    poolNodes,
    regions: prefs.regions,
    mainGroupCandidates: prefs.mainGroupCandidates,
    routingGroups: prefs.routingGroups,
    customRulesText: prefs.customRulesText,
    settings: prefs.settings,
  });

  return { prefs, parsedBySource, poolNodes, result };
}

describe('parser: flexible YAML formats & syntax error line reporting', () => {
  it('parses full Clash YAML, proxies-only list, bare array, and single proxy object', () => {
    const full = parseSourceYaml('sub_a', DEMO_SOURCE_YAML.sub_a);
    expect(full.error).toBeNull();
    expect(full.formatDetected).toBe('full');
    expect(full.proxies.length).toBe(8);
    expect(full.dedicatedDohs).toEqual(['https://doh-a.provider-a.example/dns-query']);

    const proxiesOnly = parseSourceYaml('selfhost', DEMO_SOURCE_YAML.selfhost);
    expect(proxiesOnly.error).toBeNull();
    expect(proxiesOnly.formatDetected).toBe('proxies-only');
    expect(proxiesOnly.proxies.length).toBe(2);

    const bareArray = parseSourceYaml(
      'custom',
      `- name: Bare Node\n  type: ss\n  server: bare.example.com\n  port: 443\n  cipher: aes-128-gcm\n  password: test`
    );
    expect(bareArray.error).toBeNull();
    expect(bareArray.formatDetected).toBe('proxies-only');
    expect(bareArray.proxies).toHaveLength(1);
    expect(bareArray.nodeDomains).toEqual(['bare.example.com']);

    const singleProxy = parseSourceYaml(
      'single',
      `name: Single Node\ntype: trojan\nserver: single.example.com\nport: 443\npassword: secret`
    );
    expect(singleProxy.error).toBeNull();
    expect(singleProxy.formatDetected).toBe('single-proxy');
    expect(singleProxy.proxies).toHaveLength(1);
    expect(singleProxy.proxies[0].name).toBe('Single Node');
  });

  it('reports exact 1-based line number on YAML syntax error', () => {
    const broken = `proxies:\n  - name: Good\n    type: ss\n    server: a.example.com\n    port: [unclosed\n`;
    const parsed = parseSourceYaml('broken', broken);
    expect(parsed.error).not.toBeNull();
    expect(parsed.error?.line).toBeGreaterThanOrEqual(5);
  });
});

describe('mergeEngine: three-source DoH isolation, hosts merge, and fake-ip-filter', () => {
  it('strictly isolates dedicated DoH per source and excludes public DNS', () => {
    const { result } = buildDemoMerged();
    const dns = result.configObject.dns as Record<string, unknown>;
    const policy = dns['nameserver-policy'] as Record<string, string[]>;

    const policyEntries = Object.entries(policy);
    expect(policyEntries).toHaveLength(2);

    // Find Provider A (sub_a) policy entry
    const providerAEntry = policyEntries.find(([, dohs]) =>
      dohs.includes('https://doh-a.provider-a.example/dns-query')
    );
    expect(providerAEntry).toBeDefined();
    const [providerAKey, providerADohs] = providerAEntry!;
    const providerADomains = providerAKey.split(',');

    expect(providerADohs).toEqual(['https://doh-a.provider-a.example/dns-query']);
    expect(providerADomains).toContain('hk01.provider-a.example');
    expect(providerADomains).toContain('portal.provider-a.example');
    expect(providerADomains).toContain('origin-portal.provider-a.example');
    // Info node domain is excluded because info nodes were unchecked
    expect(providerADomains).not.toContain('info.provider-a.example');
    // Must NEVER leak Provider B or SelfHost domains into Provider A policy
    expect(providerADomains).not.toContain('entry-hk.provider-b.example');
    expect(providerADomains).not.toContain('lax-pro.selfhost-demo.example');

    // Find Provider B (sub_b) policy entry
    const providerBEntry = policyEntries.find(([, dohs]) =>
      dohs.includes('https://dns.provider-b.example/dns-query')
    );
    expect(providerBEntry).toBeDefined();
    const [providerBKey, providerBDohs] = providerBEntry!;
    const providerBDomains = providerBKey.split(',');

    expect(providerBDohs).toEqual([
      'https://dns.provider-b.example/dns-query',
      'tls://dot.provider-b.example:853',
    ]);
    // Must include node server domains AND hosts keys AND non-IP host alias targets
    expect(providerBDomains).toContain('entry-hk.provider-b.example');
    expect(providerBDomains).toContain('relay-hk.cdn-b.example');
    expect(providerBDomains).toContain('entry-sg.provider-b.example');
    expect(providerBDomains).toContain('relay-sg1.cdn-b.example');
    expect(providerBDomains).toContain('relay-sg2.cdn-b.example');
    expect(providerBDomains).toContain('static-ip.provider-b.example');
    // Must exclude pure IP values from source_domains
    expect(providerBDomains).not.toContain('203.0.113.42');
    // Must NEVER leak Provider A or SelfHost domains
    expect(providerBDomains).not.toContain('hk01.provider-a.example');
    expect(providerBDomains).not.toContain('lax-pro.selfhost-demo.example');

    // Verify SelfHost has NO nameserver-policy entry at all
    const allPolicyKeys = policyEntries.map(([k]) => k).join(',');
    expect(allPolicyKeys).not.toContain('selfhost-demo.example');
  });

  it('merges hosts (string and array values) only from extractDnsAndHosts-enabled sources', () => {
    const { result } = buildDemoMerged();
    const hosts = result.configObject.hosts as Record<string, string | string[]>;

    expect(hosts['portal.provider-a.example']).toBe('origin-portal.provider-a.example');
    expect(hosts['entry-hk.provider-b.example']).toBe('relay-hk.cdn-b.example');
    expect(hosts['entry-sg.provider-b.example']).toEqual([
      'relay-sg1.cdn-b.example',
      'relay-sg2.cdn-b.example',
    ]);
    expect(hosts['static-ip.provider-b.example']).toBe('203.0.113.42');
  });

  it('includes self-hosted domains, all hosts domains, and DoH hostnames in fake-ip-filter', () => {
    const { result } = buildDemoMerged();
    const dns = result.configObject.dns as Record<string, unknown>;
    const fakeIpFilter = dns['fake-ip-filter'] as string[];

    // SelfHost (extractDnsAndHosts=false) node domains MUST still enter fake-ip-filter
    expect(fakeIpFilter).toContain('lax-pro.selfhost-demo.example');
    expect(fakeIpFilter).toContain('tyo-edge.selfhost-demo.example');

    // Provider node domains
    expect(fakeIpFilter).toContain('hk01.provider-a.example');
    expect(fakeIpFilter).toContain('entry-hk.provider-b.example');

    // Hosts keys & non-IP alias targets
    expect(fakeIpFilter).toContain('relay-hk.cdn-b.example');
    expect(fakeIpFilter).toContain('relay-sg1.cdn-b.example');
    expect(fakeIpFilter).toContain('relay-sg2.cdn-b.example');
    expect(fakeIpFilter).toContain('origin-portal.provider-a.example');

    // Dedicated DoH/DoT hostnames
    expect(fakeIpFilter).toContain('doh-a.provider-a.example');
    expect(fakeIpFilter).toContain('dns.provider-b.example');
    expect(fakeIpFilter).toContain('dot.provider-b.example');

    // Pure IP must NOT be in fake-ip-filter
    expect(fakeIpFilter).not.toContain('203.0.113.42');

    // Standard system/NTP rules preserved & deduplicated
    expect(fakeIpFilter).toContain('*.lan');
    expect(fakeIpFilter).toContain('+.msftconnecttest.com');
    expect(new Set(fakeIpFilter).size).toBe(fakeIpFilter.length);
  });
});

describe('mergeEngine: node prefixing, deduplication, and manual exclusion', () => {
  it('keeps source identifiers on flag-prefixed nodes even with empty legacy prefixes', () => {
    const prefs = createDefaultPreferences();
    const sources = prefs.sources.map((s, i) => ({
      ...s, name: ['🥛 US Provider', 'Provider', 'Other'][i], prefix: '', nodeLabelMode: i === 2 ? 'none' as const : 'name' as const,
    }));
    const flagName = '🇭🇰 Hong Kong 01';
    const parsedBySource = Object.fromEntries(sources.map(s => [s.id,
      parseSourceYaml(s.id, yaml.dump([{ name: flagName, type: 'ss', server: 'example.org', port: 443 }]))]));
    const poolNodes = buildNodePool({ ...prefs, sources, parsedBySource, nodeOverrides: {} });
    const result = buildMergedConfig({ ...prefs, sources, parsedBySource, poolNodes });
    expect(poolNodes.map(n => n.finalName)).toEqual(['🥛 US Provider · ' + flagName, 'Provider · ' + flagName, flagName]);
    expect(poolNodes[0].matchedRegionIds).toEqual(['hk']);
    expect(result.resolvedRegions.find(r => r.config.id === 'us')?.matchedNodes).toHaveLength(0);
    expect(result.configObject['proxy-groups']).toContainEqual({
      name: '🇭🇰 香港', type: 'select', proxies: poolNodes.map(n => n.finalName),
    });
  });

  it('preserves the original node when labels are off and avoids stacking on reimport', () => {
    const prefs = createDefaultPreferences();
    const source = prefs.sources[0];
    const parsedBySource = parseDemoSources();
    const raw = parsedBySource.selfhost.proxies[1];
    const pool = () => buildNodePool({ ...prefs, parsedBySource, nodeOverrides: {} });
    source.nodeLabelMode = 'none';
    expect(pool()[1].finalName).toBe(raw.name);
    source.nodeLabelMode = 'prefix';
    expect(pool()[1].finalName).toBe('💎 SelfHost JP TYO Edge');
    source.nodeLabelMode = 'name';
    raw.name = pool()[1].finalName;
    expect(pool()[1].finalName).toBe('💎 自建节点 · SelfHost JP TYO Edge');
  });

  it('flags quota messages without excluding bandwidth-labelled nodes', () => {
    const prefs = createDefaultPreferences();
    const names = [
      '331.75 G | 700.00 G',
      '1.2 TB / 2.0 TB',
      '500 MiB | 1000 GiB',
      '331.75GB / 700GB',
      '1.25 T | 2.00 T',
      'Hong Kong 10G | IEPL',
      'SG 5G',
      'US 10Gbps',
      'JP 01 | 2x',
      'US 10G / 20Gbps',
    ];
    const parsed = parseSourceYaml('selfhost', yaml.dump(names.map((name) => ({
      name, type: 'ss', server: 'edge.example', port: 443,
    }))));
    const input = {
      sources: prefs.sources,
      parsedBySource: { selfhost: parsed },
      excludeInfoRegex: prefs.excludeInfoRegex,
      regions: prefs.regions,
    };
    const initialPool = buildNodePool({ ...input, nodeOverrides: {} });
    const nodeOverrides = buildUncheckInfoNodeOverrides(initialPool, {});
    const filtered = buildNodePool({ ...input, nodeOverrides });

    expect(parsed.error).toBeNull();
    expect(filtered.filter((node) => node.isInfoNode).map((node) => node.rawName)).toEqual(names.slice(0, 5));
    expect(filtered.filter((node) => node.enabled).map((node) => node.rawName)).toEqual(names.slice(5));
  });

  it('avoids double prefixing and deduplicates collisions with " #2"', () => {
    const { poolNodes } = buildDemoMerged();

    // Already prefixed node "💎 SelfHost JP TYO Edge" must NOT become "💎 💎 SelfHost JP TYO Edge"
    const jpSelfHost = poolNodes.find((n) => n.id === 'selfhost::1');
    expect(jpSelfHost?.finalName).toBe('💎 自建节点 · SelfHost JP TYO Edge');

    // Unprefixed node gets prefix
    const laxSelfHost = poolNodes.find((n) => n.id === 'selfhost::0');
    expect(laxSelfHost?.finalName).toBe('💎 自建节点 · SelfHost US LAX Pro');

    // Duplicate "香港 01 | 专线" in Provider B gets deduplicated with " #2"
    const subBHk1 = poolNodes.find((n) => n.id === 'sub_b::2');
    const subBHk2 = poolNodes.find((n) => n.id === 'sub_b::3');
    expect(subBHk1?.finalName).toBe('🌐 订阅来源 B · 香港 01 | 专线');
    expect(subBHk2?.finalName).toBe('🌐 订阅来源 B · 香港 01 | 专线 #2');
  });

  it('respects manual node exclusion in proxies, groups, and DNS isolation', () => {
    const { result } = buildDemoMerged({
      mutatePrefs: (prefs) => { prefs.sources[0].generateGroup = true; },
      overrides: {
        'selfhost::0': { enabled: false }, // disable SelfHost US LAX Pro
      },
    });

    const proxies = result.configObject.proxies as Array<{ name: string }>;
    const proxyNames = proxies.map((p) => p.name);
    expect(proxyNames).not.toContain('💎 自建节点 · SelfHost US LAX Pro');
    expect(proxyNames).toContain('💎 自建节点 · SelfHost JP TYO Edge');

    // Disabled self-hosted node's domain must NOT appear in fake-ip-filter
    const dns = result.configObject.dns as Record<string, unknown>;
    expect(dns['fake-ip-filter']).not.toContain('lax-pro.selfhost-demo.example');
    expect(dns['fake-ip-filter']).toContain('tyo-edge.selfhost-demo.example');

    // Source group only lists remaining enabled self-hosted node
    const groups = result.configObject['proxy-groups'] as Array<{
      name: string;
      proxies: string[];
    }>;
    const selfHostGroup = groups.find((g) => g.name === '💎 自建节点');
    expect(selfHostGroup?.proxies).toEqual(['💎 自建节点 · SelfHost JP TYO Edge']);
  });
});

describe('portable default groups', () => {
  it('exports service groups followed by the ad selector, including Other in Telegram', () => {
    const { result } = buildDemoMerged();
    const groups = result.configObject['proxy-groups'] as Array<{ name: string; type: string; proxies: string[] }>;
    const regions = ['🇭🇰 香港', '🇺🇸 美国', '🇯🇵 日本', '🇸🇬 新加坡', '🌍 其他'];
    expect(groups.map((group) => group.name)).toEqual([
      '🚀默认代理', ...regions, '🤖AI', '▶️Youtube', '🔍Google', '✈️Telegram', '🛑 广告拦截',
    ]);
    expect(groups.every((group) => group.type === 'select')).toBe(true);
    expect(groups[0].proxies).toEqual(regions);
    expect(groups[6].proxies).toEqual(['🇺🇸 美国', '🇯🇵 日本', '🇸🇬 新加坡', '🇭🇰 香港', '🌍 其他']);
    expect(groups.at(-1)?.proxies).toEqual(['REJECT', 'DIRECT']);
    for (const group of groups.slice(7, -1)) {
      expect(group.proxies).toEqual(['🚀默认代理', ...regions]);
    }
    expect(result.configObject['rule-providers']).toMatchObject({
      ai: { url: RULE_MIRROR_URLS.github + '/geosite/category-ai-!cn.mrs' },
    });
    expect(result.configObject.rules).toContain('RULE-SET,ai,🤖AI');
    expect((result.configObject.rules as string[]).at(-1)).toBe('MATCH,🚀默认代理');
  });

  it('uses the same include and exclude patterns for node tags and emitted members', () => {
    const prefs = createDefaultPreferences();
    const cases: [string, string[]][] = [
      ['Hong_Kong', ['hk']], ['hk02', ['hk']], ['美國', ['us']], ['USA-3', ['us']],
      ['LAX', ['us']], ['LAX01', ['us']], ['洛杉矶-lax-02', ['us']], ['Relax', ['other']],
      ['United-States', ['us']], ['JP01', ['jp']], ['🇸🇬', ['sg']], ['Taiwan', ['other']],
      ['Australia', ['other']], ['Premium UK', ['other']], ['Premium 香港', ['hk']],
      ['🇰🇷 Korea 02', ['other']], ['🇰🇷 Korea 03 [Premium]', ['other']], ['Premium 套餐到期', []],
      ['smartspeedtest@hide', []], ['JP 剩余流量', []], ['US Traffic_Reset', []],
      ['SG 2.5 GiB | 100 GB', []], ['HK Expire-Date', []], ['有效期', []],
    ];
    const parsedBySource = {
      selfhost: parseSourceYaml('selfhost', yaml.dump(cases.map(([name]) => ({
        name, type: 'trojan', server: 'edge.example', port: 443,
      })))),
    };
    const poolNodes = buildNodePool({ ...prefs, parsedBySource, nodeOverrides: {} });
    const result = buildMergedConfig({ ...prefs, parsedBySource, poolNodes });
    expect(poolNodes.map((node) => node.matchedRegionIds)).toEqual(cases.map(([, ids]) => ids));
    for (const region of result.resolvedRegions) {
      expect(region.regexError).toBeNull();
      expect(region.matchedNodes).toEqual(poolNodes.filter((node) => node.matchedRegionIds.includes(region.config.id)));
    }
  });

  it('gives optional service-specific rules priority over the broad AI rule', () => {
    const { result } = buildDemoMerged({
      mutatePrefs: (prefs) => prefs.routingGroups.push(...ROUTING_GROUP_QUICK_TEMPLATES.slice(0, 2)),
    });
    const rules = result.configObject.rules as string[];
    const start = rules.indexOf('RULE-SET,openai,🤖 OpenAI');
    expect(start).toBeGreaterThan(0);
    expect(rules.slice(start, start + 4)).toEqual([
      'RULE-SET,openai,🤖 OpenAI', 'RULE-SET,anthropic,🧠 Claude', 'RULE-SET,ai,🤖AI', 'RULE-SET,youtube,▶️Youtube',
    ]);
  });
});

describe('AWAvenue ad blocking', () => {
  it('uses the full domain list after explicit exceptions and private routes, ahead of other policies', () => {
    const exception = 'DOMAIN,allow.example,DIRECT';
    const { result } = buildDemoMerged({
      mutatePrefs: (prefs) => { prefs.customRulesText = exception; },
    });
    const doc = yaml.load(result.yamlText) as Record<string, unknown>;
    expect(doc['rule-providers']).toMatchObject({
      awavenue: {
        type: 'http', behavior: 'domain', format: 'mrs', interval: 86400,
        path: './ruleset/awavenue.mrs',
        url: 'https://raw.githubusercontent.com/TG-Twilight/AWAvenue-Ads-Rule/main/Filters/AWAvenue-Ads-Rule-Clash.mrs',
      },
    });
    expect((doc.rules as string[]).slice(0, 5)).toEqual([
      exception, 'RULE-SET,private_domain,DIRECT', 'RULE-SET,private_ip,DIRECT,no-resolve',
      'RULE-SET,awavenue,🛑 广告拦截', 'RULE-SET,ai,🤖AI',
    ]);
    expect(doc).toMatchObject({ ipv6: true, dns: { ipv6: false } });
  });

  it('uses a separate cache for ads-only and supports jsDelivr without default direct rules', () => {
    const { result } = buildDemoMerged({
      mutatePrefs: ({ settings }) => {
        settings.mirrorPreset = 'jsdelivr';
        settings.adBlockMode = 'ads-only';
        settings.enableDefaultDirectRules = false;
        settings.dnsIpv6 = true;
      },
    });
    expect(result.configObject['rule-providers']).toMatchObject({
      awavenue_ads_only: {
        url: 'https://cdn.jsdelivr.net/gh/TG-Twilight/AWAvenue-Ads-Rule@main/Filters/AWAvenue-Ads-Rule-Clash-Only.Ads.mrs',
        path: './ruleset/awavenue_ads_only.mrs',
      },
    });
    expect(result.configObject['rule-providers']).not.toHaveProperty('awavenue');
    expect((result.configObject.rules as string[])[0]).toBe('RULE-SET,awavenue_ads_only,🛑 广告拦截');
    expect(result.configObject).toMatchObject({ ipv6: true, dns: { ipv6: true } });
  });

  it('does not use the MetaCubeX custom prefix for ads or override custom providers', () => {
    const { result } = buildDemoMerged({
      mutatePrefs: (prefs) => {
        prefs.settings.mirrorPreset = 'custom';
        prefs.settings.customMirrorPrefix = 'https://mirror.example/geo';
        prefs.routingGroups.push({
          ...ROUTING_GROUP_QUICK_TEMPLATES[0],
          mrsProviders: [{ key: 'awavenue', behavior: 'domain', relativePath: 'geosite/openai.mrs' }],
        });
      },
    });
    expect(result.configObject['rule-providers']).toMatchObject({
      awavenue: { url: expect.stringContaining('https://raw.githubusercontent.com/TG-Twilight/') },
      awavenue_2: { url: 'https://mirror.example/geo/geosite/openai.mrs' },
    });
  });

  it('omits both the provider and rule when switched off', () => {
    const { result } = buildDemoMerged({
      mutatePrefs: ({ settings }) => { settings.adBlockMode = 'off'; },
    });
    expect(result.yamlText.toLowerCase()).not.toContain('awavenue');
    expect(result.yamlText).not.toContain('🛑 广告拦截');
    expect(result.configObject.rules).toContain('RULE-SET,cn_domain,DIRECT');
  });
});

describe('mergeEngine: custom routing groups, provider keys and rule previews', () => {
  const openAi = ROUTING_GROUP_QUICK_TEMPLATES.find((group) => group.id === 'openai')!;
  const claude = ROUTING_GROUP_QUICK_TEMPLATES.find((group) => group.id === 'claude')!;

  it('ships all eight templates and the requested candidate priorities', () => {
    expect(ROUTING_GROUP_QUICK_TEMPLATES.map((group) => [
      group.id, group.mrsProviders?.map((provider) => provider.relativePath),
    ])).toEqual([
      ['openai', ['geosite/openai.mrs']],
      ['claude', ['geosite/anthropic.mrs']],
      ['netflix', ['geosite/netflix.mrs', 'geoip/netflix.mrs']],
      ['spotify', ['geosite/spotify.mrs']],
      ['github', ['geosite/github.mrs']],
      ['twitter', ['geosite/twitter.mrs', 'geoip/twitter.mrs']],
      ['apple', ['geosite/apple.mrs']],
      ['steam', ['geosite/steam.mrs']],
    ]);
    const aiCandidates = ['region:us', 'region:jp', 'region:sg', 'region:hk', 'region:other'];
    expect(openAi.candidates).toEqual(aiCandidates);
    expect(claude.candidates).toEqual(aiCandidates);
    expect(ROUTING_GROUP_QUICK_TEMPLATES.find((group) => group.id === 'apple')?.candidates.slice(0, 2))
      .toEqual(['builtin:direct', 'builtin:main']);
  });

  it('emits custom select groups, .mrs providers and normalized rules in both priority slots', () => {
    const afterMicrosoft: RoutingGroupConfig = {
      ...openAi,
      placement: 'after-microsoft',
      extraRules: 'DOMAIN-SUFFIX,chat.example',
    };
    const beforeGoogle: RoutingGroupConfig = {
      ...claude,
      placement: 'before-google',
      mrsProviders: [
        ...claude.mrsProviders!,
        { key: 'claude_ip', behavior: 'ipcidr', relativePath: 'geoip/netflix.mrs' },
      ],
      extraRules: [
        '',
        '# ignored',
        'DOMAIN-SUFFIX,claude.ai',
        'IP-CIDR,1.2.3.0/24',
        'IP-CIDR,198.51.100.0/24,no-resolve',
        'DOMAIN,api.claude.ai,🧠 Claude',
        'IP-CIDR6,2001:db8::/32,🧠 Claude,no-resolve',
        'GEOIP,US,🧠 Claude',
        'IP-ASN,13335',
      ].join('\n'),
    };
    const { result } = buildDemoMerged({
      mutatePrefs: (prefs) => {
        prefs.routingGroups.find((group) => group.id === 'microsoft')!.enabled = true;
        prefs.routingGroups.push(afterMicrosoft, beforeGoogle);
      },
    });
    const groups = result.configObject['proxy-groups'] as Array<{ name: string; proxies: string[] }>;
    const providers = result.configObject['rule-providers'];
    const rules = result.configObject.rules as string[];
    const after = result.resolvedRoutingGroups.find((group) => group.id === openAi.id)!;
    const before = result.resolvedRoutingGroups.find((group) => group.id === claude.id)!;

    expect(groups).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: openAi.name, type: 'select', proxies: after.emittedProxies }),
      expect.objectContaining({ name: claude.name, type: 'select', proxies: before.emittedProxies }),
    ]));
    expect(after.emittedProxies[0]).toBe('🇺🇸 美国');
    expect(providers).toMatchObject({
      openai: { format: 'mrs', behavior: 'domain', url: RULE_MIRROR_URLS.github + '/geosite/openai.mrs' },
      anthropic: { format: 'mrs', behavior: 'domain', path: './ruleset/anthropic.mrs' },
      claude_ip: { format: 'mrs', behavior: 'ipcidr', path: './ruleset/claude_ip.mrs' },
    });
    expect(before.emittedProviderKeys).toEqual(['anthropic', 'claude_ip']);
    expect(after.emittedProviderKeys).toEqual(['openai']);
    expect(before.emittedRules).toEqual([
      'DOMAIN-SUFFIX,claude.ai,🧠 Claude',
      'IP-CIDR,1.2.3.0/24,🧠 Claude,no-resolve',
      'IP-CIDR,198.51.100.0/24,🧠 Claude,no-resolve',
      'DOMAIN,api.claude.ai,🧠 Claude',
      'IP-CIDR6,2001:db8::/32,🧠 Claude,no-resolve',
      'GEOIP,US,🧠 Claude,no-resolve',
      'IP-ASN,13335,🧠 Claude,no-resolve',
      'RULE-SET,anthropic,🧠 Claude',
      'RULE-SET,claude_ip,🧠 Claude,no-resolve',
    ]);
    expect(after.emittedRules).toEqual(['DOMAIN-SUFFIX,chat.example,🤖 OpenAI', 'RULE-SET,openai,🤖 OpenAI']);

    const youtube = rules.indexOf('RULE-SET,youtube,▶️Youtube');
    const google = rules.indexOf('RULE-SET,google_domain,🔍Google');
    const microsoft = rules.indexOf('RULE-SET,microsoft,🪟 Microsoft');
    const cn = rules.indexOf('RULE-SET,cn_domain,DIRECT');
    expect(rules.slice(youtube + 1, google)).toEqual(before.emittedRules);
    expect(rules.slice(microsoft + 1, cn)).toEqual(after.emittedRules);
  });

  it('omits disabled custom groups, their providers, and all their rules', () => {
    const { result } = buildDemoMerged({
      mutatePrefs: (prefs) => prefs.routingGroups.push({
        ...openAi, enabled: false, extraRules: 'DOMAIN-SUFFIX,chat.example',
      }),
    });
    expect(result.configObject['proxy-groups']).not.toContainEqual(expect.objectContaining({ name: openAi.name }));
    expect(result.configObject['rule-providers']).not.toHaveProperty('openai');
    expect(result.configObject.rules).not.toContain('DOMAIN-SUFFIX,chat.example,🤖 OpenAI');
    expect(result.configObject.rules).not.toContain('RULE-SET,openai,🤖 OpenAI');
    expect(result.resolvedRoutingGroups.find((group) => group.id === openAi.id)).toMatchObject({
      emittedRules: [], emittedProviderKeys: [], emittedProxies: [],
    });
  });

  it('normalizes and deduplicates .mrs keys while reserving built-in provider names', () => {
    const { result } = buildDemoMerged({
      mutatePrefs: (prefs) => {
        prefs.routingGroups.find((group) => group.id === 'google')!.enabled = false;
        prefs.routingGroups.push({
          ...openAi,
          mrsProviders: [
            { key: ' Google IP! ', behavior: 'ipcidr', relativePath: 'geoip/netflix.mrs' },
            { key: 'GOOGLE IP', behavior: 'domain', relativePath: 'geosite/openai.mrs' },
            { key: 'ignored', behavior: 'domain', relativePath: '../invalid.mrs' },
          ],
        });
      },
    });
    const resolved = result.resolvedRoutingGroups.find((group) => group.id === openAi.id)!;
    expect(resolved.emittedProviderKeys).toEqual(['google_ip_2', 'google_ip_3']);
    expect(resolved.emittedRules).toEqual(['RULE-SET,google_ip_2,🤖 OpenAI,no-resolve', 'RULE-SET,google_ip_3,🤖 OpenAI']);
    expect(result.configObject['rule-providers']).not.toHaveProperty('google_ip');
    expect(result.configObject['rule-providers']).not.toHaveProperty('ignored');
  });

  it('appends each built-in group’s extra rules immediately after its own rules', () => {
    const { result } = buildDemoMerged({
      mutatePrefs: (prefs) => prefs.routingGroups.forEach((group) => {
        group.enabled = true;
        group.extraRules = 'DOMAIN-SUFFIX,' + group.id + '.example';
      }),
    });
    const rules = result.configObject.rules as string[];
    const gemini = result.resolvedRoutingGroups.find((group) => group.id === 'gemini')!;
    const lastGemini = 'DOMAIN-SUFFIX,gemini.example,✨ Gemini';
    expect(gemini.emittedRules).toHaveLength(7);
    expect(gemini.emittedRules.slice(-2)).toEqual(['RULE-SET,gemini,✨ Gemini', lastGemini]);
    expect(rules.indexOf(lastGemini)).toBe(rules.indexOf('RULE-SET,gemini,✨ Gemini') + 1);
    expect(rules.indexOf(lastGemini)).toBeLessThan(rules.indexOf('RULE-SET,google_domain,🔍Google'));
    for (const group of result.resolvedRoutingGroups) {
      expect(group.emittedRules.at(-1)).toBe(['DOMAIN-SUFFIX', group.id + '.example', group.name].join(','));
    }
  });

  it('diagnoses and normalizes prepend rules with destination IPs, including inside logical rules', () => {
    const { result } = buildDemoMerged({
      mutatePrefs: (prefs) => {
        prefs.customRulesText = [
          '# comment',
          'incomplete',
          'IP-CIDR,1.2.3.0/24,DIRECT',
          'GEOIP,US,DIRECT,no-resolve',
          'RULE-SET,google_ip,DIRECT',
          'AND,((NETWORK,tcp),(IP-CIDR6,2001:db8::/32)),DIRECT',
        ].join('\n');
      },
    });
    expect(result.prependRuleAudit).toEqual({
      validRuleCount: 4, invalidLineNumbers: [2], implicitNoResolveLineNumbers: [3, 5, 6],
    });
    expect((result.configObject.rules as string[]).slice(0, 5)).toEqual([
      'IP-CIDR,1.2.3.0/24,DIRECT,no-resolve',
      'GEOIP,US,DIRECT,no-resolve',
      'RULE-SET,google_ip,DIRECT,no-resolve',
      'AND,((NETWORK,tcp),(IP-CIDR6,2001:db8::/32,no-resolve)),DIRECT',
      'RULE-SET,private_domain,DIRECT',
    ]);
  });
});

describe('region source scope', () => {
  type Group = { name: string; type: string; proxies: string[]; url?: string; interval?: number; tolerance?: number };
  const hk = '🇭🇰 香港';
  const a = ['✈️ 订阅来源 A · Hong Kong 01 | IEPL', '✈️ 订阅来源 A · Hong Kong 02 | IEPL'];
  const b = ['🌐 订阅来源 B · 香港 01 | 专线', '🌐 订阅来源 B · 香港 01 | 专线 #2'];
  function scoped(patch: Partial<ReturnType<typeof createDefaultPreferences>['regions'][number]>, overrides?: Record<string, NodeOverride>) {
    const { result } = buildDemoMerged({
      overrides,
      mutatePrefs: ({ regions }) => Object.assign(regions[0], { mode: 'url-test' }, patch),
    });
    const groups = (yaml.load(result.yamlText) as { 'proxy-groups': Group[] })['proxy-groups'];
    const region = groups.find((group) => group.name === (patch.customName || hk))!;
    const child = groups.find((group) => group.name === region.proxies[0]);
    return { result, region, child, groups };
  }

  it.each(['url-test', 'smart', 'fallback'] as const)('limits %s checks to the first matching source by default', (mode) => {
    const { region, groups, result } = scoped({ mode });
    expect(result.resolvedRegions[0].primarySourceId).toBe('sub_a');
    expect(groups.filter(g => g.name.startsWith(hk))).toHaveLength(1);
    expect(region).toMatchObject({ type: mode, proxies: a, interval: 300, lazy: true });
    expect(groups).toContainEqual({ name: '🛟 手动备用', type: 'select', proxies: b });
    expect(result.mainGroupProxies.at(-1)).toBe('🛟 手动备用');
    expect(result.mainGroupProxies[0]).toBe(hk);
    expect(region.tolerance).toBe(mode === 'fallback' ? undefined : 50);
    expect(result.smartGroupCount).toBe(mode === 'smart' ? 1 : 0);
    if (mode !== 'smart') expect(region).not.toHaveProperty('max-failed-times');
  });

  it('keeps Concord Smart scoped to the pinned source and preserves probe parameters', () => {
    const { region, groups, result } = scoped({
      mode: 'smart', primarySourceId: 'sub_b', interval: 420, tolerance: 20, lazy: false,
      testUrl: 'https://example.org/check', excludedNodeIds: ['sub_b::3'],
    });
    expect(region).toEqual({
      name: hk, type: 'smart', proxies: [b[0]], url: 'https://example.org/check',
      interval: 420, tolerance: 20, lazy: false, 'max-failed-times': 5,
    });
    expect(groups).toContainEqual({ name: '🛟 手动备用', type: 'select', proxies: a });
    expect(result.yamlText).not.toMatch(/lightgbm|collectdata|sample-rate/i);
  });

  it('only flags Smart when a visible or hidden Smart group is emitted', () => {
    const { child, region, result } = scoped({ mode: 'smart', autoBackup: true });
    expect(child).toMatchObject({ name: hk + ' · 主力智能', type: 'smart', proxies: a, hidden: true });
    expect(region).toMatchObject({ type: 'fallback', proxies: [child!.name, ...a, ...b] });
    expect(region).not.toHaveProperty('max-failed-times');
    expect(result.smartGroupCount).toBe(1);
    expect(scoped({ mode: 'smart', primarySourceId: 'removed' }).result.smartGroupCount).toBe(0);
    expect(scoped({ mode: 'smart', primarySourceId: null }).region.proxies).toEqual([...a, ...b]);
  });

  it('updates references with the optional Smart suffix and prunes empty Smart groups', () => {
    const { result } = buildDemoMerged({ mutatePrefs: ({ regions }) => {
      Object.assign(regions[0], { mode: 'smart', autoSuffix: true });
      Object.assign(regions[1], { mode: 'smart', matchMode: 'manual', manualNodeIds: [] });
    } });
    expect(result.smartGroupCount).toBe(1);
    expect(result.mainGroupProxies[0]).toBe(hk + '智能');
    expect(result.mainGroupProxies).not.toContain('🇺🇸 美国');
  });

  it('pins by id for renamed nodes, respecting manual picks and disabled nodes', () => {
    const { region, groups } = scoped({
      primarySourceId: 'sub_b', matchMode: 'manual',
      manualNodeIds: ['sub_a::2', 'sub_b::2', 'sub_b::3'],
    }, { 'sub_b::2': { customName: 'My node' }, 'sub_b::3': { enabled: false } });
    expect(region.proxies).toEqual(['🌐 订阅来源 B · My node']);
    expect(groups).toContainEqual({ name: '🛟 手动备用', type: 'select', proxies: [a[0]] });
  });

  it('shares identical backups but limits service groups to their own region candidates', () => {
    const { result } = buildDemoMerged({ mutatePrefs: (prefs) => {
      for (const r of prefs.regions) r.mode = 'url-test';
      prefs.routingGroups.find(g => g.id === 'ai')!.candidates = ['region:hk'];
    } });
    const groups = result.configObject['proxy-groups'] as Group[];
    const backups = groups.filter(g => g.name.startsWith('🛟 手动备用'));
    expect(backups).toHaveLength(2);
    expect(backups[0].proxies.length).toBeGreaterThan(b.length);
    expect(backups[1].proxies).toEqual(b);
    expect(groups.find(g => g.name === '🤖AI')?.proxies).toEqual([hk, backups[1].name]);
    expect(groups.find(g => g.name === '▶️Youtube')?.proxies.at(-1)).toBe(backups[0].name);
  });

  it('uses all primary nodes before backups even when the primary speed-test group fails', () => {
    const { region, child } = scoped({ primarySourceId: 'sub_b', autoBackup: true,
      interval: 420, lazy: false, tolerance: 28, excludedNodeIds: ['sub_a::2'] });
    expect(child).toMatchObject({ type: 'url-test', hidden: true, proxies: b, interval: 420, lazy: false, tolerance: 28 });
    expect(region).toMatchObject({ type: 'fallback', proxies: [child!.name, ...b, a[1]], interval: 420, lazy: false });
    expect(region.tolerance).toBeUndefined();
  });

  it('orders fallback by primary first without an unnecessary subgroup', () => {
    const { region, child } = scoped({ mode: 'fallback', primarySourceId: 'sub_b', autoBackup: true });
    expect(region).toMatchObject({ type: 'fallback', proxies: [...b, ...a] });
    expect(child).toBeUndefined();
  });

  it('keeps an absent primary explicit and does not silently test a backup', () => {
    const manual = scoped({ primarySourceId: 'deleted' });
    expect(manual.region).toEqual({ name: hk, type: 'select', proxies: ['REJECT', ...a, ...b] });
    expect(manual.result.warnings[0]).toContain('主力来源');
    const automatic = scoped({ primarySourceId: 'sub_a', autoBackup: true },
      { 'sub_a::2': { enabled: false }, 'sub_a::3': { enabled: false } });
    expect(automatic.region).toMatchObject({ type: 'fallback', proxies: b });
    expect(automatic.result.warnings[0]).toContain('仅使用备用');
  });

  it('supports explicit pooling, single-source, and unscoped select groups', () => {
    expect(scoped({ primarySourceId: null }).region).toMatchObject({ type: 'url-test', proxies: [...a, ...b] });
    expect(scoped({ excludedNodeIds: ['sub_b::2', 'sub_b::3'] }).region).toMatchObject({ type: 'url-test', proxies: a });
    expect(scoped({ mode: 'select', primarySourceId: 'sub_b', autoBackup: true }).region)
      .toEqual({ name: hk, type: 'select', proxies: [...a, ...b] });
  });

  it('keeps generated names distinct from node names', () => {
    const { child, groups } = scoped({ autoBackup: true, customName: '✈️ 订阅来源 A · ' + hk }, { 'sub_a::2': { customName: hk + ' · 主力测速' } });
    expect(child?.name).toBe('✈️ 订阅来源 A · ' + hk + ' · 主力测速 #2');
    expect(new Set(groups.map((group) => group.name)).size).toBe(groups.length);
  });
});

describe('mergeEngine: region auto/manual switching & empty group auto-pruning', () => {
  it('keeps default region names clean without "自动" suffix and supports optional autoSuffix sync', () => {
    const { result } = buildDemoMerged({
      mutatePrefs: (prefs) => {
        const us = prefs.regions.find((r) => r.id === 'us')!;
        us.mode = 'url-test';
        us.primarySourceId = null;
        prefs.routingGroups.find((g) => g.id === 'disney')!.enabled = true;

        // Opt-in autoSuffix=true on JP switched to fallback appends "故障转移"
        const jp = prefs.regions.find((r) => r.id === 'jp')!;
        jp.autoSuffix = true;
        jp.mode = 'fallback';
        jp.primarySourceId = null;
        jp.interval = 600;
        jp.lazy = false;
      },
    });

    const groups = result.configObject['proxy-groups'] as Array<Record<string, unknown>>;

    // HK stays "🇭🇰 香港" without suffix in select mode, with no speedtest fields
    const hkGroup = groups.find((g) => g.name === '🇭🇰 香港');
    expect(hkGroup).toBeDefined();
    expect(hkGroup?.type).toBe('select');
    expect(hkGroup?.url).toBeUndefined();
    expect(hkGroup?.interval).toBeUndefined();
    expect(hkGroup?.tolerance).toBeUndefined();
    expect(groups.some((g) => g.name === '🇭🇰 香港自动')).toBe(false);

    // US switched to url-test ALSO has no "自动" suffix
    const usGroup = groups.find((g) => g.name === '🇺🇸 美国');
    expect(usGroup).toBeDefined();
    expect(usGroup?.type).toBe('url-test');

    // JP with opt-in autoSuffix=true switched to fallback -> "🇯🇵 日本故障转移"
    const jpGroup = groups.find((g) => g.name === '🇯🇵 日本故障转移');
    expect(jpGroup).toBeDefined();
    expect(jpGroup?.type).toBe('fallback');
    expect(jpGroup?.interval).toBe(600);
    expect(jpGroup?.lazy).toBe(false);
    expect(jpGroup?.tolerance).toBeUndefined();

    // Upper select groups reference updated names seamlessly
    const mainGroup = groups.find((g) => g.name === MAIN_GROUP_NAME);
    expect(mainGroup?.proxies).toContain('🇭🇰 香港');
    expect(mainGroup?.proxies).toContain('🇯🇵 日本故障转移');
    expect(mainGroup?.proxies).toContain('🇺🇸 美国');
    expect(mainGroup?.proxies).not.toContain('🇭🇰 香港自动');

    const disneyGroup = groups.find((g) => g.name === '🏰 DisneyPlus');
    expect((disneyGroup?.proxies as string[])[0]).toBe('🇭🇰 香港');

    const aiGroup = groups.find((g) => g.name === '🤖AI');
    expect(aiGroup?.proxies).toContain('🇯🇵 日本故障转移');
    expect((aiGroup?.proxies as string[])[0]).toBe('🇺🇸 美国');
  });

  it('auto-prunes empty region and source groups and strips all dangling references', () => {
    const { result } = buildDemoMerged({
      overrides: {
        // Disable the only Taiwan node (sub_a::6) and ALL self-hosted nodes
        'sub_a::6': { enabled: false },
        'selfhost::0': { enabled: false },
        'selfhost::1': { enabled: false },
      },
      mutatePrefs: (prefs) => {
        prefs.sources[0].generateGroup = true;
        prefs.regions.push({ ...prefs.regions[0], id: 'tw', baseName: '🇹🇼 台湾', regex: 'Taiwan' });
        // Add an extra region that matches 0 nodes
        prefs.regions.push({
          id: 'de',
          baseName: '🇩🇪 德国',
          customName: '',
          autoSuffix: false,
          enabled: true,
          mode: 'url-test',
          testUrl: 'https://www.gstatic.com/generate_204',
          interval: 300,
          tolerance: 50,
          lazy: true,
          matchMode: 'regex',
          regex: '(?i)德国|DE|Germany',
          excludedNodeIds: [],
          manualNodeIds: [],
        });
      },
    });

    const groups = result.configObject['proxy-groups'] as Array<{
      name: string;
      proxies: string[];
    }>;
    const proxies = result.configObject.proxies as Array<{ name: string }>;

    const emittedGroupNames = new Set(groups.map((g) => g.name));
    const emittedProxyNames = new Set(proxies.map((p) => p.name));

    // Empty groups MUST be omitted
    expect(emittedGroupNames.has('🇹🇼 台湾')).toBe(false);
    expect(emittedGroupNames.has('🇩🇪 德国')).toBe(false);
    expect(emittedGroupNames.has('💎 自建节点')).toBe(false);

    // Pruned groups reported for UI visibility
    expect(result.prunedGroupNames).toContain('🇹🇼 台湾');
    expect(result.prunedGroupNames).toContain('🇩🇪 德国');
    expect(result.prunedGroupNames).toContain('💎 自建节点');

    // Strict referential integrity check across EVERY policy group
    for (const group of groups) {
      expect(group.proxies.length).toBeGreaterThan(0);
      for (const ref of group.proxies) {
        const valid =
          ref === 'DIRECT' ||
          ref === 'REJECT' ||
          emittedGroupNames.has(ref) ||
          emittedProxyNames.has(ref);
        expect(valid, `Dangling proxy reference "${ref}" in group "${group.name}"`).toBe(true);
      }
    }
  });
});

describe('mergeEngine: FlClash/Mihomo spec compliance & js-yaml serialization', () => {
  it('obeys loopback DNS port sync, omits tun/geodata-mode, and preserves strict .mrs rule order', () => {
    const { result } = buildDemoMerged({
      mutatePrefs: (prefs) => {
        prefs.settings.dnsListenPort = 1053;
        prefs.settings.mirrorPreset = 'jsdelivr';
        prefs.settings.allowLan = true;
        prefs.settings.dnsIpv6 = true;
        prefs.customRulesText = '# custom comment\nDOMAIN-SUFFIX,corp.example,DIRECT\n';
        prefs.routingGroups.find((g) => g.id === 'gemini')!.enabled = true;
        prefs.routingGroups.find((g) => g.id === 'microsoft')!.enabled = true;
        // Disable DisneyPlus to verify both group, provider, and rule are omitted
        const disney = prefs.routingGroups.find((g) => g.id === 'disney')!;
        disney.enabled = false;
      },
    });

    const cfg = result.configObject;
    expect(cfg.tun).toBeUndefined();
    expect(cfg['geodata-mode']).toBeUndefined();
    expect(cfg['allow-lan']).toBe(true);

    const dns = cfg.dns as Record<string, unknown>;
    expect(dns.listen).toBe('127.0.0.1:1053');
    expect(dns['proxy-server-nameserver']).toEqual(['udp://127.0.0.1:1053']);
    expect(dns.ipv6).toBe(true);
    expect(dns.nameserver).toEqual([
      'https://223.5.5.5/dns-query',
      'https://doh.pub/dns-query',
    ]);

    const providers = cfg['rule-providers'] as Record<string, { url: string; format: string }>;
    expect(providers.disney).toBeUndefined();
    expect(providers.gemini.url).toBe(`${RULE_MIRROR_URLS.jsdelivr}/geosite/google-gemini.mrs`);
    expect(providers.gemini.format).toBe('mrs');

    const rules = cfg.rules as string[];
    const idxCustom = rules.indexOf('DOMAIN-SUFFIX,corp.example,DIRECT');
    const idxPrivate = rules.indexOf('RULE-SET,private_domain,DIRECT');
    const idxGeminiApp = rules.indexOf('DOMAIN,robinfrontend-pa.googleapis.com,✨ Gemini');
    const idxGeminiSet = rules.indexOf('RULE-SET,gemini,✨ Gemini');
    const idxYoutube = rules.indexOf('RULE-SET,youtube,▶️Youtube');
    const idxGoogleDomain = rules.indexOf('RULE-SET,google_domain,🔍Google');
    const idxGoogleIp = rules.indexOf('RULE-SET,google_ip,🔍Google,no-resolve');
    const idxTelegramIp = rules.indexOf('RULE-SET,telegram_ip,✈️Telegram,no-resolve');
    const idxMicrosoft = rules.indexOf('RULE-SET,microsoft,🪟 Microsoft');
    const idxCnIp = rules.indexOf('RULE-SET,cn_ip,DIRECT,no-resolve');
    const idxMatch = rules.indexOf(`MATCH,${MAIN_GROUP_NAME}`);

    expect(idxCustom).toBe(0);
    expect(idxPrivate).toBeGreaterThan(idxCustom);
    expect(idxGeminiApp).toBeGreaterThan(idxPrivate);
    expect(idxGeminiSet).toBeGreaterThan(idxGeminiApp);
    expect(idxYoutube).toBeGreaterThan(idxGeminiSet);
    expect(idxGoogleDomain).toBeGreaterThan(idxYoutube);
    expect(idxGoogleIp).toBeGreaterThan(idxGoogleDomain);
    expect(idxTelegramIp).toBeGreaterThan(idxGoogleIp);
    expect(idxMicrosoft).toBeGreaterThan(idxTelegramIp);
    expect(idxCnIp).toBeGreaterThan(idxMicrosoft);
    expect(idxMatch).toBe(rules.length - 1);

    // Disney rule omitted
    expect(rules.some((r) => r.includes('DisneyPlus'))).toBe(false);

    // Every IP rule-set MUST end with ,no-resolve
    const ipRuleSets = rules.filter((r) => r.startsWith('RULE-SET,') && r.includes('_ip,'));
    expect(ipRuleSets.length).toBeGreaterThan(0);
    for (const r of ipRuleSets) {
      expect(r.endsWith(',no-resolve')).toBe(true);
    }
  });

  it('serializes ultra-long nameserver-policy keys on a single unwrapped line with verbatim Emoji and no refs', () => {
    const prefs = createDefaultPreferences();
    prefs.settings.includeAllNodesGroup = true;
    // Create an airport config with 15 long domains (> 350 chars combined)
    const longProxies = Array.from({ length: 12 }, (_, idx) => ({
      name: `HK Node ${idx + 1}`,
      type: 'trojan',
      server: `very-long-edge-node-subdomain-${idx + 1}.super-long-airport-provider.example`,
      port: 443,
      password: 'demo',
    }));

    const parsedBySource: Record<string, ParsedSourceData> = {
      selfhost: parseSourceYaml('selfhost', ''),
      sub_a: parseSourceYaml(
        'sub_a',
        yaml.dump({
          dns: {
            nameserver: ['https://doh-long.super-long-airport-provider.example/dns-query'],
          },
          proxies: longProxies,
        })
      ),
      sub_b: parseSourceYaml('sub_b', ''),
    };

    const poolNodes = buildNodePool({
      sources: prefs.sources,
      parsedBySource,
      nodeOverrides: {},
      excludeInfoRegex: prefs.excludeInfoRegex,
      regions: prefs.regions,
    });

    const result = buildMergedConfig({
      sources: prefs.sources,
      parsedBySource,
      poolNodes,
      regions: prefs.regions,
      mainGroupCandidates: prefs.mainGroupCandidates,
      routingGroups: prefs.routingGroups,
      customRulesText: '',
      settings: prefs.settings,
    });

    const yamlText = result.yamlText;
    const expectedKey = result.dnsPolicyAudit[0].policyKey;
    expect(expectedKey.length).toBeGreaterThan(250);

    // Must appear on ONE unbroken line in YAML text (no folding / no '? ' multiline key)
    const lines = yamlText.split('\n');
    const matchingKeyLines = lines.filter((line) => line.includes(expectedKey));
    expect(matchingKeyLines).toHaveLength(1);

    // Must preserve Emoji verbatim (not \uD83D escaped)
    expect(yamlText).toContain(MAIN_GROUP_NAME);
    expect(yamlText).toContain(ALL_NODES_GROUP_NAME);
    expect(yamlText).toContain('🇭🇰 香港');
    expect(yamlText).toContain('✈️ 订阅来源 A · HK Node 1');
    expect(yamlText).not.toMatch(/\\u[0-9a-fA-F]{4}/);

    // Must NOT emit YAML anchors/aliases (noRefs: true)
    expect(yamlText).not.toMatch(/&ref_\d+|\*ref_\d+/);

    // Round-trip parse with js-yaml succeeds cleanly
    const reparsed = yaml.load(yamlText) as Record<string, unknown>;
    expect(reparsed).toBeTruthy();
    expect((reparsed.proxies as unknown[]).length).toBe(12);
  });
});
