import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';
import {
  createDefaultPreferences,
  DEFAULT_EXCLUDE_INFO_REGEX,
  LEGACY_EXCLUDE_INFO_REGEX,
  PREFERENCES_STORAGE_KEY,
  PREFERENCES_VERSION,
  V4_OTHER_EXCLUDE_REGEX,
} from '../../constants/defaults';
import { DEMO_SOURCE_YAML } from '../../constants/demoData';
import {
  mergePreferencesSafely,
  sanitizePreferencesForPersistence,
} from '../../store/useAppState';
import { createImportedTextCheck } from '../../store/preferences';
import type { AppPreferences, RoutingGroupConfig } from '../../types';
import { isDedicatedDohEntry, isDomainName, isIPv4, isIPv6 } from '../domain';
import { buildMergedConfig } from '../mergeEngine';
import { buildNodePool, buildUncheckInfoNodeOverrides } from '../nodePool';
import { parseSourceYaml } from '../parser';
import { compileFlexibleRegex } from '../regex';

describe('domain & regex helpers edge cases', () => {
  it('distinguishes IPv4, IPv6, localhost, and domain names accurately', () => {
    expect(isIPv4('192.168.1.1')).toBe(true);
    expect(isIPv4('256.1.1.1')).toBe(false);
    expect(isIPv6('2001:db8::1')).toBe(true);
    expect(isIPv6('[::1]')).toBe(true);

    expect(isDomainName('192.168.1.1')).toBe(false);
    expect(isDomainName('2001:db8::1')).toBe(false);
    expect(isDomainName('localhost')).toBe(false);
    expect(isDomainName('hk01.airport-a.example')).toBe(true);
    expect(isDomainName('*.airport-b.example')).toBe(true);
    expect(isDomainName('+.airport-b.example')).toBe(true);
  });

  it('recognizes https/tls/quic dedicated DNS while excluding all 10 public DNS hosts', () => {
    expect(isDedicatedDohEntry('https://doh-a.airport-a.example/dns-query')).toBe(true);
    expect(isDedicatedDohEntry('tls://dot.airport-b.example:853')).toBe(true);
    expect(isDedicatedDohEntry('quic://doq.airport-b.example:853#DIRECT')).toBe(true);
    expect(isDedicatedDohEntry('udp://dns.airport-b.example')).toBe(false);

    // Public DNS must be rejected
    for (const pub of [
      'https://223.5.5.5/dns-query',
      'https://223.6.6.6/dns-query',
      'https://119.29.29.29/dns-query',
      'https://119.28.28.28/dns-query',
      'https://doh.pub/dns-query',
      'https://dns.alidns.com/dns-query',
      'https://1.1.1.1/dns-query',
      'https://8.8.8.8/dns-query',
      'https://dns.google/dns-query',
      'https://cloudflare-dns.com/dns-query',
    ]) {
      expect(isDedicatedDohEntry(pub), `Expected public DNS ${pub} to be excluded`).toBe(false);
    }
  });

  it('compiles (?i) PCRE inline flags and gracefully reports invalid regexes', () => {
    const ok = compileFlexibleRegex('(?i)Traffic|Expire|剩余');
    expect(ok.error).toBeNull();
    expect(ok.regex?.test('traffic reset')).toBe(true);
    expect(ok.regex?.test('剩余流量')).toBe(true);

    const bad = compileFlexibleRegex('[unclosed');
    expect(bad.regex).toBeNull();
    expect(bad.error).toBeTruthy();
  });
});

describe('privacy & preferences persistence guarantees', () => {
  it('remembers primary source and failover per region without persisting node references', () => {
    const prefs = createDefaultPreferences();
    prefs.regions[0].mode = 'smart';
    prefs.regions[0].primarySourceId = 'sub_b';
    prefs.regions[0].autoBackup = true;
    prefs.regions[1].primarySourceId = null;
    prefs.regions[2].primarySourceId = 'node:Secret Relay';
    const json = JSON.stringify(sanitizePreferencesForPersistence(prefs));
    const restored = mergePreferencesSafely(createDefaultPreferences(), JSON.parse(json));
    expect(restored.regions[0]).toMatchObject({ mode: 'smart', primarySourceId: 'sub_b', autoBackup: true });
    expect(restored.regions[1].primarySourceId).toBeNull();
    expect(restored.regions[2].primarySourceId).toBeUndefined();
    expect(json).not.toContain('Secret Relay');
  });

  it('preserves ad blocking choices and uses the full list for absent or invalid settings', () => {
    const prefs = createDefaultPreferences();
    for (const mode of ['off', 'ads-only', 'full'] as const) {
      prefs.settings.adBlockMode = mode;
      expect(sanitizePreferencesForPersistence(prefs).settings.adBlockMode).toBe(mode);
    }
    for (const adBlockMode of [undefined, 'unknown', true]) {
      const restored = mergePreferencesSafely(createDefaultPreferences(), { settings: { adBlockMode } });
      expect(restored.settings.adBlockMode).toBe('full');
    }
  });

  it('keeps the new defaults across a preferences round trip', () => {
    const defaults = createDefaultPreferences();
    const saved = JSON.parse(JSON.stringify(sanitizePreferencesForPersistence(defaults)));
    const restored = mergePreferencesSafely(createDefaultPreferences(), saved);
    expect(restored.regions).toEqual(defaults.regions);
    expect(restored.mainGroupCandidates).toBeNull();
    expect(restored.routingGroups.filter((group) => group.enabled).map((group) => group.id))
      .toEqual(['ai', 'youtube', 'google', 'telegram']);
    expect(restored.routingGroups.find((group) => group.id === 'telegram')?.candidates.at(-1)).toBe('region:other');
  });

  it('removes Premium only from the original v4 Other exclusion', () => {
    const defaults = createDefaultPreferences();
    const other = defaults.regions.find((region) => region.id === 'other')!;
    const restore = (version: number, excludeRegex: string) => mergePreferencesSafely(defaults, {
      version, regions: [{ ...other, customName: '其余节点', excludeRegex }],
    }).regions[0];
    expect(restore(4, V4_OTHER_EXCLUDE_REGEX)).toEqual({ ...other, customName: '其余节点' });
    const custom = V4_OTHER_EXCLUDE_REGEX + '|test';
    expect(restore(4, custom).excludeRegex).toBe(custom);
    expect(restore(5, V4_OTHER_EXCLUDE_REGEX).excludeRegex).toBe(V4_OTHER_EXCLUDE_REGEX);
  });

  it('keeps v3 selections and updates renamed policies in explicit rule targets', () => {
    const defaults = createDefaultPreferences();
    const migrated = mergePreferencesSafely(defaults, {
      version: 3,
      regions: [{ ...defaults.regions[0], customName: 'HK West', mode: 'fallback' }],
      sources: [{ ...defaults.sources[0], generateGroup: true }],
      routingGroups: [
        { id: 'gemini', enabled: true, candidates: ['source:selfhost'] },
        { id: 'telegram', candidates: ['region:hk'], extraRules: 'DOMAIN,t.example,📲 Telegram' },
      ],
      customRulesText: 'DOMAIN,a.example,🚀 节点选择\nDOMAIN,b.example,🔍 Google\nDOMAIN,c.example,📺 YouTube',
    });
    expect(migrated.regions[0]).toMatchObject({ customName: 'HK West', mode: 'fallback' });
    expect(migrated.mainGroupCandidates).toEqual(['region:hk', 'source:selfhost', 'builtin:all', 'builtin:direct']);
    expect(migrated.routingGroups.find((group) => group.id === 'ai')?.enabled).toBe(false);
    expect(migrated.routingGroups.find((group) => group.id === 'telegram')).toMatchObject({
      candidates: ['region:hk'], extraRules: 'DOMAIN,t.example,✈️Telegram',
    });
    expect(migrated.customRulesText).toBe('DOMAIN,a.example,🚀默认代理\nDOMAIN,b.example,🔍Google\nDOMAIN,c.example,▶️Youtube');
  });

  it('strips node-specific references and never includes raw YAML or secrets in preferences', () => {
    const prefs = createDefaultPreferences();
    prefs.regions[0].excludedNodeIds = ['sub_a::0'];
    prefs.regions[0].manualNodeIds = ['selfhost::0'];
    prefs.routingGroups[0].candidates.push('node:💎 SelfHost US LAX Pro');
    prefs.mainGroupCandidates = ['region:hk', 'node:💎 SelfHost US LAX Pro'];

    const sanitized = sanitizePreferencesForPersistence(prefs);
    const json = JSON.stringify(sanitized);

    expect(sanitized.regions[0].excludedNodeIds).toEqual([]);
    expect(sanitized.regions[0].manualNodeIds).toEqual([]);
    expect(json).not.toContain('node:');
    expect(json).not.toContain('SelfHost US LAX Pro');

    const restored = mergePreferencesSafely(createDefaultPreferences(), JSON.parse(json));
    expect(restored.sources).toHaveLength(3);
    expect(restored.routingGroups).toHaveLength(prefs.routingGroups.length);
  });

  it('migrates v1 saved preferences by disabling region autoSuffix by default', () => {
    const v1Saved = {
      version: 1,
      regions: createDefaultPreferences().regions.map((r) => ({ ...r, autoSuffix: true })),
    };
    const migrated = mergePreferencesSafely(createDefaultPreferences(), v1Saved);
    expect(migrated.version).toBe(PREFERENCES_VERSION);
    expect(migrated.regions.every((r) => r.autoSuffix === false)).toBe(true);
  });

  it('replaces the exact v2 default quota regex while preserving customized and already-v3 values', () => {
    const defaults = createDefaultPreferences();
    expect(PREFERENCES_STORAGE_KEY).toBe('flclash_merger_prefs_v1');
    expect(mergePreferencesSafely(defaults, {
      version: 2, excludeInfoRegex: LEGACY_EXCLUDE_INFO_REGEX,
    })).toMatchObject({ version: PREFERENCES_VERSION, excludeInfoRegex: DEFAULT_EXCLUDE_INFO_REGEX });
    expect(mergePreferencesSafely(defaults, {
      version: 2, excludeInfoRegex: '(?i)reset date|quota',
    }).excludeInfoRegex).toBe('(?i)reset date|quota');
    expect(mergePreferencesSafely(defaults, {
      version: 3, excludeInfoRegex: LEGACY_EXCLUDE_INFO_REGEX,
    }).excludeInfoRegex).toBe(LEGACY_EXCLUDE_INFO_REGEX);
  });

  it('validates custom routing groups and preserves them through the same safe schema used for JSON export', () => {
    const defaults = createDefaultPreferences();
    const custom = {
      id: 'my-routing',
      name: '🧭 Work',
      description: 'Workspace',
      enabled: false,
      candidates: ['builtin:main', 'region:jp', 'node:Secret Relay', 0, 'unknown:server'],
      placement: 'before-google',
      builtIn: true,
      mrsProviders: [
        { key: ' Team API! ', behavior: 'domain', relativePath: 'geosite/openai.mrs', password: 'secret-provider' },
        { key: 'bad', behavior: 'ipcidr', relativePath: '../../escape.mrs' },
        { key: 'bad', behavior: 'classical', relativePath: 'geoip/cn.mrs' },
      ],
      extraRules: '# work services\nDOMAIN-SUFFIX,work.example',
    };
    defaults.routingGroups[0].extraRules = 'DOMAIN-SUFFIX,gemini.example';
    const migrated = mergePreferencesSafely(createDefaultPreferences(), {
      version: 2,
      routingGroups: [
        { ...defaults.routingGroups[0], candidates: [] },
        ...defaults.routingGroups.slice(1),
        custom,
        { id: '__proto__', name: 'invalid' },
      ],
    });
    const expected: RoutingGroupConfig = {
      id: custom.id,
      name: custom.name,
      description: custom.description,
      enabled: false,
      candidates: ['builtin:main', 'region:jp'],
      placement: 'before-google',
      builtIn: false,
      mrsProviders: [{ key: 'team_api', behavior: 'domain', relativePath: 'geosite/openai.mrs' }],
      extraRules: custom.extraRules,
    };
    const persisted = JSON.stringify(sanitizePreferencesForPersistence(migrated));
    const restored = mergePreferencesSafely(createDefaultPreferences(), JSON.parse(persisted));
    expect(restored.routingGroups).toHaveLength(defaults.routingGroups.length + 1);
    expect(restored.routingGroups.at(-1)).toEqual(expected);
    expect(restored.routingGroups[0]).toMatchObject({
      builtIn: true,
      candidates: defaults.routingGroups[0].candidates,
      extraRules: 'DOMAIN-SUFFIX,gemini.example',
    });
    expect(persisted).not.toContain('node:');
    expect(persisted).not.toContain('secret-provider');
  });

  it('drops injected sensitive properties and imported credentials copied into eligible text fields', () => {
    const password = 'session-password-only';
    const server = 'private-relay.example';
    const uuid = '7a9404c9-ae61-4151-b27f-29273230ab41';
    const rawYaml = yaml.dump({ proxies: [{
      name: 'My Relay', type: 'vless', port: 443, server, password, uuid,
    }] });
    const prefs = createDefaultPreferences();
    const containsImportedText = createImportedTextCheck({ selfhost: parseSourceYaml('selfhost', rawYaml) });
    const contaminated = {
      ...prefs,
      rawYamlBySource: { selfhost: rawYaml },
      settings: { ...prefs.settings, server, customMirrorPrefix: 'https://' + server + '/geo' },
      sources: [{ ...prefs.sources[0], proxies: [{ server, password, uuid }] }],
      regions: [{ ...prefs.regions[0], regex: 'private-relay\\.example' }],
      customRulesText: ['DOMAIN-SUFFIX,safe.example,DIRECT', rawYaml, '# ' + password].join('\n'),
      routingGroups: [...prefs.routingGroups, {
        id: 'work',
        name: 'Work',
        extraRules: [
          'DOMAIN-SUFFIX,work.example', 'DOMAIN,' + server, '# ' + uuid, 'DOMAIN,other.example,node:Private',
        ].join('\n'),
        description: password,
      }],
    };
    const sanitized = sanitizePreferencesForPersistence(contaminated as AppPreferences, containsImportedText);
    const json = JSON.stringify(sanitized);

    for (const sensitive of [password, server, uuid, 'node:', 'rawYamlBySource', 'proxies', 'My Relay']) {
      expect(json).not.toContain(sensitive);
    }
    expect(sanitized.customRulesText.trim()).toBe('DOMAIN-SUFFIX,safe.example,DIRECT');
    expect(sanitized.routingGroups.at(-1)?.extraRules).toBe('DOMAIN-SUFFIX,work.example');
    expect(sanitized.settings.customMirrorPrefix).toBe(prefs.settings.customMirrorPrefix);
  });
});

describe('end-to-end demo data full Mihomo YAML integrity', () => {
  it('produces valid FlClash YAML with manual region picker and keep-unreferenced mode', () => {
    const prefs = createDefaultPreferences();
    prefs.settings.uncheckedNodeMode = 'keep-unreferenced';
    prefs.regions[0].matchMode = 'manual';
    prefs.regions[0].manualNodeIds = ['sub_a::2', 'sub_b::2'];

    const parsedBySource = {
      selfhost: parseSourceYaml('selfhost', DEMO_SOURCE_YAML.selfhost),
      sub_a: parseSourceYaml('sub_a', DEMO_SOURCE_YAML.sub_a),
      sub_b: parseSourceYaml('sub_b', DEMO_SOURCE_YAML.sub_b),
    };

    const initialPool = buildNodePool({
      sources: prefs.sources,
      parsedBySource,
      nodeOverrides: {},
      excludeInfoRegex: prefs.excludeInfoRegex,
      regions: prefs.regions,
    });
    const overrides = buildUncheckInfoNodeOverrides(initialPool, {});
    const poolNodes = buildNodePool({
      sources: prefs.sources,
      parsedBySource,
      nodeOverrides: overrides,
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

    const doc = yaml.load(result.yamlText) as Record<string, unknown>;
    const proxies = doc.proxies as Array<{ name: string }>;
    const groups = doc['proxy-groups'] as Array<{ name: string; proxies: string[] }>;

    // All 18 raw nodes kept in proxies in keep-unreferenced mode
    expect(proxies).toHaveLength(18);
    // HK manual group contains ONLY the 2 manually picked nodes
    const hkGroup = groups.find((g) => g.name === '🇭🇰 香港');
    expect(hkGroup?.proxies).toEqual(['✈️ 订阅来源 A · Hong Kong 01 | IEPL', '🌐 订阅来源 B · 香港 01 | 专线']);
    // Info nodes are NOT referenced by any policy group
    const allGroupRefs = groups.flatMap((g) => g.proxies);
    expect(allGroupRefs.some((name) => name.includes('剩余流量') || name.includes('Traffic'))).toBe(
      false
    );
  });

  it('emits exact Section 3.2 sniffer, profile, mixed-port, and base settings', () => {
    const prefs = createDefaultPreferences();
    const result = buildMergedConfig({
      sources: prefs.sources,
      parsedBySource: {},
      poolNodes: [],
      regions: prefs.regions,
      mainGroupCandidates: prefs.mainGroupCandidates,
      routingGroups: prefs.routingGroups,
      customRulesText: '',
      settings: prefs.settings,
    });

    const doc = yaml.load(result.yamlText) as Record<string, unknown>;
    expect(doc['mixed-port']).toBe(7890);
    expect(doc['allow-lan']).toBe(false);
    expect(doc.mode).toBe('rule');
    expect(doc['log-level']).toBe('info');
    expect(doc.ipv6).toBe(true);
    expect(doc['unified-delay']).toBe(true);
    expect(doc['tcp-concurrent']).toBe(true);
    expect(doc['etag-support']).toBe(true);
    expect(doc.profile).toEqual({ 'store-selected': true, 'store-fake-ip': true });

    const sniffer = doc.sniffer as Record<string, unknown>;
    expect(sniffer.enable).toBe(true);
    expect(sniffer['parse-pure-ip']).toBe(true);
    expect(sniffer['force-dns-mapping']).toBe(true);
    expect(sniffer['override-destination']).toBe(true);
    expect(sniffer['skip-domain']).toEqual(['Mijia Cloud', 'dlg.io.mi.com']);
    expect(sniffer.sniff).toEqual({
      TLS: { ports: [443, 8443] },
      HTTP: { ports: [80, '8080-8880'], 'override-destination': true },
      QUIC: { ports: [443, 8443] },
    });
  });
});
