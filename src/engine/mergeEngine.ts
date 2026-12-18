import yaml from 'js-yaml';
import {
  ALL_NODES_GROUP_NAME,
  BUILTIN_FAKE_IP_FILTER,
  DEFAULT_TEST_URL,
  MAIN_GROUP_NAME,
  RULE_MIRROR_URLS,
} from '../constants/defaults';
import type {
  BuiltinRoutingGroupId,
  CandidateRef,
  DnsPolicyAuditEntry,
  ExportSettings,
  HostAuditEntry,
  HostsMap,
  HostsValue,
  MergeResult,
  ParsedSourceData,
  PoolNode,
  RegionConfig,
  RegionMode,
  ResolvedRegionGroup,
  ResolvedRoutingCandidate,
  ResolvedRoutingGroup,
  ResolvedSourceGroup,
  RoutingGroupConfig,
  RoutingMrsProviderSpec,
  SourceConfig,
} from '../types';
import { isDomainName, normalizeDomain, parseEncryptedDnsUrl } from './domain';
import { getRegionGroupName, getSourceGroupName } from './nodePool';
import { compileRegionMatcher } from './regex';
import { analyzePrependRules, normalizeGroupExtraRule, validateMrsProvider } from './routingRules';

export { normalizeGroupExtraRule } from './routingRules';

export interface MergeEngineInput {
  sources: SourceConfig[];
  parsedBySource: Record<string, ParsedSourceData>;
  poolNodes: PoolNode[];
  regions: RegionConfig[];
  mainGroupCandidates: CandidateRef[] | null;
  routingGroups: RoutingGroupConfig[];
  customRulesText: string;
  settings: ExportSettings;
}

interface MihomoProxyGroup {
  name: string;
  hidden?: boolean;
  type: RegionMode;
  'max-failed-times'?: number;
  url?: string;
  interval?: number;
  tolerance?: number;
  lazy?: boolean;
  proxies: string[];
}

interface MihomoRuleProvider {
  type: 'http';
  behavior: 'domain' | 'ipcidr';
  format: 'mrs';
  url: string;
  path: string;
  interval: number;
}

function testedGroup(
  name: string,
  type: Exclude<RegionMode, 'select'>,
  proxies: string[],
  region: RegionConfig
): MihomoProxyGroup {
  const { interval, tolerance, lazy, testUrl } = region;
  const group: MihomoProxyGroup = {
    name, type, proxies,
    url: testUrl.trim() || DEFAULT_TEST_URL,
    interval: Number.isFinite(interval) && interval > 0 ? Math.max(1, Math.round(interval)) : 300,
    lazy: Boolean(lazy),
  };
  if (type === 'url-test' || type === 'smart') {
    group.tolerance = Number.isFinite(tolerance) && tolerance >= 0 ? Math.min(65535, Math.round(tolerance)) : 50;
  }
  if (type === 'smart') group['max-failed-times'] = 5;
  return group;
}

function reserveGroupName(base: string, usedNames: Set<string>) {
  let name = base;
  for (let suffix = 2; usedNames.has(name); suffix++) name = base + ' #' + suffix;
  usedNames.add(name);
  return name;
}

function buildRegionGroups(region: ResolvedRegionGroup, usedNames: Set<string>): MihomoProxyGroup[] {
  const { groupName, config, primaryNodes, backupNodes } = region;
  const primary = primaryNodes.map((node) => node.finalName);
  const backup = backupNodes.map((node) => node.finalName);
  if (config.mode === 'select') return [{ name: groupName, type: 'select', proxies: primary }];
  if (!backup.length || (primary.length && !config.autoBackup)) {
    return [testedGroup(groupName, config.mode, primary, config)];
  }

  if (!primary.length) {
    // A missing pinned source must never silently promote a backup in manual mode.
    return config.autoBackup
      ? [testedGroup(groupName, 'fallback', backup, config)]
      : [{ name: groupName, type: 'select', proxies: ['REJECT', ...backup] }];
  }
  if (config.mode === 'fallback') {
    return [testedGroup(groupName, 'fallback', [...primary, ...backup], config)];
  }

  const primaryName = reserveGroupName(groupName + (config.mode === 'smart' ? ' · 主力智能' : ' · 主力测速'), usedNames);
  const inner = testedGroup(primaryName, config.mode, primary, config);
  inner.hidden = true;
  // A group probe can fail on a single selected node. Check the individual
  // primary nodes in order before permitting a switch to another source.
  return [testedGroup(groupName, 'fallback', [primaryName, ...primary, ...backup], config), inner];
}

function deepCloneProxy(proxy: Record<string, unknown>, finalName: string): Record<string, unknown> {
  const cloned = structuredClone(proxy);
  cloned.name = finalName;
  return cloned;
}

function mergeHostValue(existing: HostsValue | undefined, incoming: HostsValue): HostsValue {
  if (existing === undefined) {
    return Array.isArray(incoming) ? [...incoming] : incoming;
  }
  const existingArr = Array.isArray(existing) ? existing : [existing];
  const incomingArr = Array.isArray(incoming) ? incoming : [incoming];
  const unique = Array.from(new Set([...existingArr, ...incomingArr]));
  return unique.length === 1 ? unique[0] : unique;
}

export function getEffectiveMirrorPrefix(settings: ExportSettings): string {
  if (settings.mirrorPreset === 'custom') {
    const cleaned = settings.customMirrorPrefix.trim().replace(/\/+$/, '');
    return cleaned || RULE_MIRROR_URLS.github;
  }
  return RULE_MIRROR_URLS[settings.mirrorPreset];
}

const AWAVENUE_PREFIX = {
  github: 'https://raw.githubusercontent.com/TG-Twilight/AWAvenue-Ads-Rule/main/Filters',
  jsdelivr: 'https://cdn.jsdelivr.net/gh/TG-Twilight/AWAvenue-Ads-Rule@main/Filters',
};

const AWAVENUE_PROVIDERS = {
  full: { key: 'awavenue', behavior: 'domain', relativePath: 'AWAvenue-Ads-Rule-Clash.mrs' },
  'ads-only': { key: 'awavenue_ads_only', behavior: 'domain', relativePath: 'AWAvenue-Ads-Rule-Clash-Only.Ads.mrs' },
} satisfies Record<Exclude<ExportSettings['adBlockMode'], 'off'>, RoutingMrsProviderSpec>;

export function getDefaultMainGroupCandidates(regions: RegionConfig[]): CandidateRef[] {
  return regions.map((region) => `region:${region.id}`);
}

const LEADING_ROUTING_IDS = ['gemini', 'ai', 'youtube'] as const;
const TRAILING_ROUTING_IDS = ['google', 'disney', 'telegram', 'microsoft'] as const;
const BUILTIN_ROUTING_IDS = new Set<string>([...LEADING_ROUTING_IDS, ...TRAILING_ROUTING_IDS]);

const BUILTIN_ROUTING_PROVIDERS: Record<BuiltinRoutingGroupId, RoutingMrsProviderSpec[]> = {
  ai: [{ key: 'ai', behavior: 'domain', relativePath: 'geosite/category-ai-!cn.mrs' }],
  gemini: [{ key: 'gemini', behavior: 'domain', relativePath: 'geosite/google-gemini.mrs' }],
  youtube: [{ key: 'youtube', behavior: 'domain', relativePath: 'geosite/youtube.mrs' }],
  google: [
    { key: 'google_domain', behavior: 'domain', relativePath: 'geosite/google.mrs' },
    { key: 'google_ip', behavior: 'ipcidr', relativePath: 'geoip/google.mrs' },
  ],
  disney: [{ key: 'disney', behavior: 'domain', relativePath: 'geosite/disney.mrs' }],
  telegram: [
    { key: 'telegram_domain', behavior: 'domain', relativePath: 'geosite/telegram.mrs' },
    { key: 'telegram_ip', behavior: 'ipcidr', relativePath: 'geoip/telegram.mrs' },
  ],
  microsoft: [{ key: 'microsoft', behavior: 'domain', relativePath: 'geosite/microsoft.mrs' }],
};

const GEMINI_APP_RULES = [
  'DOMAIN,robinfrontend-pa.googleapis.com',
  'DOMAIN,proactivebackend-pa.googleapis.com',
  'DOMAIN,aisandbox-pa.googleapis.com',
  'DOMAIN-SUFFIX,aistudio.google.com',
  'DOMAIN-SUFFIX,generativelanguage.googleapis.com',
];

const PRIVATE_DIRECT_PROVIDERS: RoutingMrsProviderSpec[] = [
  { key: 'private_domain', behavior: 'domain', relativePath: 'geosite/private.mrs' },
  { key: 'private_ip', behavior: 'ipcidr', relativePath: 'geoip/private.mrs' },
];

const CN_DIRECT_PROVIDERS: RoutingMrsProviderSpec[] = [
  { key: 'cn_domain', behavior: 'domain', relativePath: 'geosite/cn.mrs' },
  { key: 'cn_ip', behavior: 'ipcidr', relativePath: 'geoip/cn.mrs' },
];

/**
 * Pure, deterministic Mihomo / FlClash universal multi-source merge engine.
 * Strictly obeys Section 3 of the specification:
 * - Per-source DoH & hosts isolation in dns.nameserver-policy
 * - Full fake-ip-filter allowlisting across all sources (including self-hosted non-DoH)
 * - Loopback DNS proxy-server-nameserver bound to dns.listen port
 * - No hardcoded tun: block and no geodata-mode: true
 * - Strict .mrs rule order (Gemini & YouTube before Google; all IP rules carry ,no-resolve)
 * - Empty group auto-pruning with cascading reference cleanup
 * - Explicit proxies arrays (100% matching visual node selection)
 * - js-yaml dump with lineWidth: -1, noRefs: true, preserving Emoji verbatim
 */
export function buildMergedConfig(input: MergeEngineInput): MergeResult {
  const {
    sources,
    parsedBySource,
    poolNodes,
    regions,
    mainGroupCandidates,
    routingGroups,
    customRulesText,
    settings,
  } = input;

  const warnings: string[] = [];
  const prunedGroupNames: string[] = [];

  const enabledNodes = poolNodes.filter((n) => n.enabled);
  const emittedNodes =
    settings.uncheckedNodeMode === 'keep-unreferenced' ? poolNodes : enabledNodes;
  const enabledNodeNameSet = new Set(enabledNodes.map((n) => n.finalName));

  // 1. Resolve Region Groups
  const resolvedRegions: ResolvedRegionGroup[] = regions.map((region) => {
    const groupName = getRegionGroupName(region);
    let matchedNodes: PoolNode[] = [];
    let regexMatchedNodes: PoolNode[] = [];
    let regexError: string | null = null;

    if (region.matchMode === 'regex') {
      const compiled = compileRegionMatcher(region);
      regexError = compiled.error;
      regexMatchedNodes = enabledNodes.filter((n) => compiled.matches(n.matchName, n.rawName));
      const excludedSet = new Set(region.excludedNodeIds);
      matchedNodes = regexMatchedNodes.filter((n) => !excludedSet.has(n.id));
    } else {
      const manualSet = new Set(region.manualNodeIds);
      matchedNodes = enabledNodes.filter((n) => manualSet.has(n.id));
    }

    const emitted = region.enabled && matchedNodes.length > 0;
    if (region.enabled && matchedNodes.length === 0) {
      prunedGroupNames.push(groupName);
    }

    const primarySourceId = region.mode === 'select' || region.primarySourceId === null
      ? undefined : region.primarySourceId ?? matchedNodes[0]?.sourceId;
    const primaryNodes = primarySourceId
      ? matchedNodes.filter((node) => node.sourceId === primarySourceId) : matchedNodes;
    const backupNodes = primarySourceId
      ? matchedNodes.filter((node) => node.sourceId !== primarySourceId) : [];
    if (emitted && !primaryNodes.length) {
      warnings.push(`「${groupName}」主力来源没有可用节点，${region.autoBackup ? '仅使用备用节点' : '默认拒绝连接，请手动选择备用节点'}。`);
    }

    return {
      config: region,
      groupName,
      matchedNodes,
      primarySourceId,
      primaryNodes,
      backupNodes,
      regexMatchedNodes,
      regexError,
      emitted,
    };
  });

  const regionById = new Map<string, ResolvedRegionGroup>(
    resolvedRegions.map((r) => [r.config.id, r])
  );

  // 2. Resolve Source Groups
  const resolvedSources: ResolvedSourceGroup[] = sources.map((source) => {
    const groupName = getSourceGroupName(source);
    const nodes = enabledNodes.filter((n) => n.sourceId === source.id);
    const emitted = source.generateGroup && nodes.length > 0;
    if (source.generateGroup && nodes.length === 0) {
      prunedGroupNames.push(groupName);
    }
    return {
      config: source,
      groupName,
      nodes,
      emitted,
    };
  });

  const sourceById = new Map<string, ResolvedSourceGroup>(
    resolvedSources.map((s) => [s.config.id, s])
  );

  // 3. Resolve "🌍 全部节点"
  const allNodesGroupEmitted = settings.includeAllNodesGroup && enabledNodes.length > 0;
  if (settings.includeAllNodesGroup && enabledNodes.length === 0) {
    prunedGroupNames.push(ALL_NODES_GROUP_NAME);
  }

  // Helper to resolve any CandidateRef to a live proxy-group / proxy / builtin name
  const resolveCandidate = (ref: CandidateRef): ResolvedRoutingCandidate => {
    if (ref === 'builtin:main') {
      return {
        ref,
        label: MAIN_GROUP_NAME,
        resolvedName: MAIN_GROUP_NAME,
        kind: 'builtin',
        active: true,
      };
    }
    if (ref === 'builtin:direct') {
      return {
        ref,
        label: 'DIRECT',
        resolvedName: 'DIRECT',
        kind: 'builtin',
        active: true,
      };
    }
    if (ref === 'builtin:reject') {
      return {
        ref,
        label: 'REJECT',
        resolvedName: 'REJECT',
        kind: 'builtin',
        active: true,
      };
    }
    if (ref === 'builtin:all') {
      return {
        ref,
        label: ALL_NODES_GROUP_NAME,
        resolvedName: allNodesGroupEmitted ? ALL_NODES_GROUP_NAME : null,
        kind: 'builtin',
        active: allNodesGroupEmitted,
        reason: !settings.includeAllNodesGroup
          ? '已关闭全部节点分组'
          : enabledNodes.length === 0
            ? '无可用节点（自动裁剪）'
            : undefined,
      };
    }
    if (ref.startsWith('region:')) {
      const regionId = ref.slice('region:'.length);
      const resolved = regionById.get(regionId);
      if (!resolved) {
        return {
          ref,
          label: regionId,
          resolvedName: null,
          kind: 'region',
          active: false,
          reason: '地区组已删除',
        };
      }
      return {
        ref,
        label: resolved.groupName,
        resolvedName: resolved.emitted ? resolved.groupName : null,
        kind: 'region',
        active: resolved.emitted,
        reason: !resolved.config.enabled
          ? '该地区组已关闭'
          : resolved.matchedNodes.length === 0
            ? '命中 0 节点（自动裁剪）'
            : undefined,
      };
    }
    if (ref.startsWith('source:')) {
      const sourceId = ref.slice('source:'.length);
      const resolved = sourceById.get(sourceId);
      if (!resolved) {
        return {
          ref,
          label: sourceId,
          resolvedName: null,
          kind: 'source',
          active: false,
          reason: '来源组已删除',
        };
      }
      return {
        ref,
        label: resolved.groupName,
        resolvedName: resolved.emitted ? resolved.groupName : null,
        kind: 'source',
        active: resolved.emitted,
        reason: !resolved.config.generateGroup
          ? '该来源未开启独立分组'
          : resolved.nodes.length === 0
            ? '无启用节点（自动裁剪）'
            : undefined,
      };
    }
    if (ref.startsWith('node:')) {
      const nodeName = ref.slice('node:'.length);
      const active = enabledNodeNameSet.has(nodeName);
      return {
        ref,
        label: nodeName,
        resolvedName: active ? nodeName : null,
        kind: 'node',
        active,
        reason: active ? undefined : '节点未启用或不存在（自动裁剪）',
      };
    }
    return {
      ref,
      label: ref,
      resolvedName: null,
      kind: 'node',
      active: false,
      reason: '未知候选项',
    };
  };

  // 4. Resolve main entry group
  const effectiveMainRefs =
    mainGroupCandidates ?? getDefaultMainGroupCandidates(regions);
  const mainGroupProxies: string[] = [];
  const mainSeen = new Set<string>();
  for (const ref of effectiveMainRefs) {
    if (ref === 'builtin:main') continue; // avoid self-reference
    const resolved = resolveCandidate(ref);
    if (resolved.active && resolved.resolvedName && !mainSeen.has(resolved.resolvedName)) {
      mainSeen.add(resolved.resolvedName);
      mainGroupProxies.push(resolved.resolvedName);
    }
  }
  if (mainGroupProxies.length === 0) {
    mainGroupProxies.push('DIRECT');
  }

  // 5. Resolve routing groups in rule precedence order.
  const routingGroupMap = new Map(routingGroups.map((group) => [group.id, group]));
  const getBuiltinGroups = (ids: readonly BuiltinRoutingGroupId[]) =>
    ids.flatMap((id) => {
      const group = routingGroupMap.get(id);
      return group ? [group] : [];
    });
  const customGroups = [...routingGroupMap.values()].filter((group) => !BUILTIN_ROUTING_IDS.has(group.id));
  const orderedRoutingGroups = [
    ...customGroups.filter((group) => group.placement === 'before-ai'),
    ...getBuiltinGroups(LEADING_ROUTING_IDS),
    ...customGroups.filter((group) => group.placement === 'before-google'),
    ...getBuiltinGroups(TRAILING_ROUTING_IDS),
    ...customGroups.filter((group) => group.placement !== 'before-google' && group.placement !== 'before-ai'),
  ];
  const usedGroupNames = new Set([
    MAIN_GROUP_NAME, ALL_NODES_GROUP_NAME, 'DIRECT', 'REJECT', 'REJECT-DROP', 'PASS', 'COMPATIBLE', 'GLOBAL',
    ...resolvedRegions.filter((region) => region.emitted).map((region) => region.groupName),
    ...resolvedSources.filter((source) => source.emitted).map((source) => source.groupName),
    ...emittedNodes.map((node) => node.finalName),
    ...orderedRoutingGroups.filter((group) => BUILTIN_ROUTING_IDS.has(group.id)).map((group) => group.name),
  ]);

  const resolvedRoutingGroups: ResolvedRoutingGroup[] = orderedRoutingGroups.map((group) => {
    let name = group.name;
    if (group.enabled && !BUILTIN_ROUTING_IDS.has(group.id)) {
      const baseName = name.replace(/[,\r\n]/g, ' ').trim() || '自定义分流组';
      name = baseName;
      for (let suffix = 2; usedGroupNames.has(name); suffix += 1) name = `${baseName} #${suffix}`;
      usedGroupNames.add(name);
      if (name !== group.name) warnings.push(`分流组「${group.name}」导出为「${name}」`);
    }

    const candidates = group.candidates.map(resolveCandidate);
    const emittedProxies = group.enabled
      ? [...new Set(candidates.flatMap((candidate) =>
          candidate.active && candidate.resolvedName ? [candidate.resolvedName] : []
        ))]
      : [];
    if (group.enabled && emittedProxies.length === 0) {
      emittedProxies.push(MAIN_GROUP_NAME, 'DIRECT');
      warnings.push(`分流组「${name}」所有候选项均为空或已关闭，已自动兜底指向 ${MAIN_GROUP_NAME} / DIRECT`);
    }

    return {
      id: group.id,
      name,
      enabled: group.enabled,
      candidates,
      emittedProxies,
      emittedRules: [],
      emittedProviderKeys: [],
    };
  });

  // 6. Assemble proxy-groups array
  const proxyGroups: MihomoProxyGroup[] = [];
  const adGroup = settings.adBlockMode === 'off' ? null : reserveGroupName('🛑 广告拦截', usedGroupNames);
  // Share one manual selector only when the parents allow exactly the same backup nodes.
  const backupGroups = new Map<string, MihomoProxyGroup>();
  function appendManualBackup(parent: string[], parentName: string) {
    const backups = new Set<string>();
    for (const region of resolvedRegions) {
      if (!region.emitted || !parent.includes(region.groupName) || region.config.autoBackup ||
          !region.primaryNodes.length || !region.backupNodes.length) continue;
      for (const node of region.backupNodes) backups.add(node.finalName);
    }
    if (!backups.size) return;
    const proxies = [...backups];
    const key = JSON.stringify([...proxies].sort());
    let group = backupGroups.get(key);
    if (!group) {
      const base = parentName === MAIN_GROUP_NAME ? '🛟 手动备用' : '🛟 手动备用 · ' + parentName;
      group = { name: reserveGroupName(base, usedGroupNames), type: 'select', proxies };
      backupGroups.set(key, group);
    }
    parent.push(group.name);
  }

  // Main entry group first
  appendManualBackup(mainGroupProxies, MAIN_GROUP_NAME);
  proxyGroups.push({
    name: MAIN_GROUP_NAME,
    type: 'select',
    proxies: mainGroupProxies,
  });

  // Emitted region groups (explicit proxies list, auto-pruned if empty)
  for (const reg of resolvedRegions) {
    if (!reg.emitted) continue;
    proxyGroups.push(...buildRegionGroups(reg, usedGroupNames));
  }

  // Enabled foreign routing groups
  for (const rg of resolvedRoutingGroups) {
    if (!rg.enabled) continue;
    appendManualBackup(rg.emittedProxies, rg.name);
    proxyGroups.push({
      name: rg.name,
      type: 'select',
      proxies: rg.emittedProxies,
    });
  }

  if (adGroup) proxyGroups.push({ name: adGroup, type: 'select', proxies: ['REJECT', 'DIRECT'] });
  proxyGroups.push(...backupGroups.values());

  // Emitted source groups (explicit proxies list, auto-pruned if empty)
  for (const src of resolvedSources) {
    if (!src.emitted) continue;
    proxyGroups.push({
      name: src.groupName,
      type: 'select',
      proxies: src.nodes.map((n) => n.finalName),
    });
  }

  // "🌍 全部节点" group
  if (allNodesGroupEmitted) {
    proxyGroups.push({
      name: ALL_NODES_GROUP_NAME,
      type: 'select',
      proxies: enabledNodes.map((n) => n.finalName),
    });
  }

  // 7. DNS & Hosts Isolation Engine (Section 3.1 & 3.2)
  const mergedHosts: HostsMap = {};
  const hostSourceTracker = new Map<string, { ids: Set<string>; names: Set<string> }>();
  const nameserverPolicy: Record<string, string[]> = {};
  const dnsPolicyAudit: DnsPolicyAuditEntry[] = [];

  const allNodeDomainsSet = new Set<string>();
  const allHostDomainsSet = new Set<string>();
  const allDohHostnamesSet = new Set<string>();

  // Collect node server domains from ALL emitted nodes (including self-hosted non-DoH sources!)
  for (const node of emittedNodes) {
    if (isDomainName(node.server)) {
      allNodeDomainsSet.add(normalizeDomain(node.server));
    }
  }

  // Process DoH & Hosts extraction ONLY for sources with extractDnsAndHosts === true
  for (const source of sources) {
    if (!source.extractDnsAndHosts) continue;
    const parsed = parsedBySource[source.id];
    if (!parsed || parsed.error) continue;

    const sourceDomains = new Set<string>();

    // Enabled node server domains belonging to this source
    for (const node of enabledNodes) {
      if (node.sourceId === source.id && isDomainName(node.server)) {
        sourceDomains.add(normalizeDomain(node.server));
      }
    }

    // Merge hosts and collect host keys + non-IP values
    for (const [hostKey, hostVal] of Object.entries(parsed.hosts)) {
      mergedHosts[hostKey] = mergeHostValue(mergedHosts[hostKey], hostVal);

      if (!hostSourceTracker.has(hostKey)) {
        hostSourceTracker.set(hostKey, { ids: new Set(), names: new Set() });
      }
      const tracker = hostSourceTracker.get(hostKey)!;
      tracker.ids.add(source.id);
      tracker.names.add(getSourceGroupName(source));

      if (isDomainName(hostKey)) {
        const normKey = normalizeDomain(hostKey);
        sourceDomains.add(normKey);
        allHostDomainsSet.add(normKey);
      }

      const values = Array.isArray(hostVal) ? hostVal : [hostVal];
      for (const v of values) {
        if (isDomainName(v)) {
          const normVal = normalizeDomain(v);
          sourceDomains.add(normVal);
          allHostDomainsSet.add(normVal);
        }
      }
    }

    // Extract dedicated DoH hostnames into fake-ip-filter set
    const dedicatedDohs = parsed.dedicatedDohs;
    for (const doh of dedicatedDohs) {
      const parsedUrl = parseEncryptedDnsUrl(doh);
      if (parsedUrl && isDomainName(parsedUrl.hostname)) {
        allDohHostnamesSet.add(normalizeDomain(parsedUrl.hostname));
      }
    }

    // Strict per-source nameserver-policy binding
    if (dedicatedDohs.length > 0 && sourceDomains.size > 0) {
      const sortedDomains = Array.from(sourceDomains).sort();
      const policyKey = sortedDomains.join(',');

      if (nameserverPolicy[policyKey]) {
        nameserverPolicy[policyKey] = Array.from(
          new Set([...nameserverPolicy[policyKey], ...dedicatedDohs])
        );
      } else {
        nameserverPolicy[policyKey] = [...dedicatedDohs];
      }

      dnsPolicyAudit.push({
        sourceId: source.id,
        sourceName: source.name,
        sourcePrefix: source.prefix,
        sourceColor: source.color,
        domains: sortedDomains,
        dohServers: [...dedicatedDohs],
        policyKey,
      });
    }
  }

  const hostAudit: HostAuditEntry[] = Object.entries(mergedHosts).map(([domain, value]) => {
    const tracker = hostSourceTracker.get(domain);
    return {
      domain,
      value,
      sourceIds: tracker ? Array.from(tracker.ids) : [],
      sourceNames: tracker ? Array.from(tracker.names) : [],
    };
  });

  // Full fake-ip-filter deduplicated merge
  const sortedNodeDomains = Array.from(allNodeDomainsSet).sort();
  const sortedHostDomains = Array.from(allHostDomainsSet).sort();
  const sortedDohHostnames = Array.from(allDohHostnamesSet).sort();

  const fakeIpFilterSet = new Set<string>();
  const fakeIpFilter: string[] = [];
  const pushFakeIp = (entry: string) => {
    if (!fakeIpFilterSet.has(entry)) {
      fakeIpFilterSet.add(entry);
      fakeIpFilter.push(entry);
    }
  };
  for (const item of BUILTIN_FAKE_IP_FILTER) pushFakeIp(item);
  for (const item of sortedNodeDomains) pushFakeIp(item);
  for (const item of sortedHostDomains) pushFakeIp(item);
  for (const item of sortedDohHostnames) pushFakeIp(item);

  // 8. Register providers before normalizing user rules that may reference them.
  const mirrorPrefix = getEffectiveMirrorPrefix(settings);
  const ruleProviders = new Map<string, MihomoRuleProvider>();
  const adProvider = settings.adBlockMode === 'off' ? null : AWAVENUE_PROVIDERS[settings.adBlockMode];
  const usedProviderKeys = new Set([
    ...(adProvider ? [adProvider] : []),
    ...Object.values(BUILTIN_ROUTING_PROVIDERS).flat(),
    ...PRIVATE_DIRECT_PROVIDERS,
    ...CN_DIRECT_PROVIDERS,
  ].map((provider) => provider.key));

  const addMrsProvider = (provider: RoutingMrsProviderSpec, custom = false, prefix = mirrorPrefix): string => {
    let key = provider.key;
    if (custom) {
      for (let suffix = 2; usedProviderKeys.has(key); suffix += 1) key = `${provider.key}_${suffix}`;
      usedProviderKeys.add(key);
    }
    ruleProviders.set(key, {
      type: 'http',
      behavior: provider.behavior,
      format: 'mrs',
      url: `${prefix}/${provider.relativePath}`,
      path: `./ruleset/${key}.mrs`,
      interval: 86400,
    });
    return key;
  };

  const privateKeys = settings.enableDefaultDirectRules
    ? PRIVATE_DIRECT_PROVIDERS.map((provider) => addMrsProvider(provider))
    : [];
  // Custom prefixes point into MetaCubeX's geo tree, not the AWAvenue repository.
  const adPrefix = settings.mirrorPreset === 'jsdelivr' ? AWAVENUE_PREFIX.jsdelivr : AWAVENUE_PREFIX.github;
  const adKeys = adProvider ? [addMrsProvider(adProvider, false, adPrefix)] : [];
  for (const group of resolvedRoutingGroups) {
    if (!group.enabled) continue;
    const config = routingGroupMap.get(group.id)!;
    const isBuiltin = BUILTIN_ROUTING_IDS.has(group.id);
    const providers = isBuiltin
      ? BUILTIN_ROUTING_PROVIDERS[group.id as BuiltinRoutingGroupId]
      : (config.mrsProviders ?? []).map(validateMrsProvider).filter((provider) => provider !== null);
    group.emittedProviderKeys = providers.map((provider) => addMrsProvider(provider, !isBuiltin));
  }
  const cnKeys = settings.enableDefaultDirectRules
    ? CN_DIRECT_PROVIDERS.map((provider) => addMrsProvider(provider))
    : [];
  const ipProviderKeys = new Set(
    [...ruleProviders].filter(([, provider]) => provider.behavior === 'ipcidr').map(([key]) => key)
  );
  const providerRules = (keys: string[], groupName: string) =>
    keys.map((key) => `RULE-SET,${key},${groupName}${ipProviderKeys.has(key) ? ',no-resolve' : ''}`);

  for (const group of resolvedRoutingGroups) {
    if (!group.enabled) continue;
    const config = routingGroupMap.get(group.id)!;
    const extraRules = (config.extraRules ?? '').split(/\r?\n/)
      .map((line) => normalizeGroupExtraRule(line, group.name, ipProviderKeys, config.name))
      .filter((line) => line !== null);
    const mrsRules = providerRules(group.emittedProviderKeys, group.name);
    group.emittedRules = BUILTIN_ROUTING_IDS.has(group.id)
      ? [
          ...(group.id === 'gemini' ? GEMINI_APP_RULES.map((rule) => `${rule},${group.name}`) : []),
          ...mrsRules,
          ...extraRules,
        ]
      : [...extraRules, ...mrsRules];
  }

  const { rules: prependRules, ...prependRuleAudit } = analyzePrependRules(customRulesText, ipProviderKeys);
  const rules = [
    ...prependRules,
    ...providerRules(privateKeys, 'DIRECT'),
    ...(adGroup ? providerRules(adKeys, adGroup) : []),
    ...resolvedRoutingGroups.flatMap((group) => group.emittedRules),
    ...providerRules(cnKeys, 'DIRECT'),
    `MATCH,${MAIN_GROUP_NAME}`,
  ];

  // 9. Validate loopback DNS port (must match between listen and proxy-server-nameserver)
  const validPort =
    Number.isInteger(settings.dnsListenPort) &&
    settings.dnsListenPort >= 1 &&
    settings.dnsListenPort <= 65535
      ? settings.dnsListenPort
      : 7874;

  // 10. Assemble Final Cross-Platform FlClash / Mihomo Config Object
  // IMPORTANT: Never emit `tun:` block; never emit `geodata-mode: true`.
  const configObject: Record<string, unknown> = {
    'mixed-port': 7890,
    'allow-lan': Boolean(settings.allowLan),
    mode: 'rule',
    'log-level': 'info',
    ipv6: true,
    'unified-delay': true,
    'tcp-concurrent': true,
    'etag-support': true,
    profile: {
      'store-selected': true,
      'store-fake-ip': true,
    },
    sniffer: {
      enable: true,
      'parse-pure-ip': true,
      'force-dns-mapping': true,
      'override-destination': true,
      sniff: {
        TLS: {
          ports: [443, 8443],
        },
        HTTP: {
          ports: [80, '8080-8880'],
          'override-destination': true,
        },
        QUIC: {
          ports: [443, 8443],
        },
      },
      'skip-domain': ['Mijia Cloud', 'dlg.io.mi.com'],
    },
    hosts: mergedHosts,
    dns: {
      enable: true,
      'cache-algorithm': 'arc',
      'prefer-h3': false,
      listen: `127.0.0.1:${validPort}`,
      ipv6: Boolean(settings.dnsIpv6),
      'use-hosts': true,
      'use-system-hosts': true,
      'enhanced-mode': 'fake-ip',
      'fake-ip-range': '198.18.0.1/16',
      'default-nameserver': ['223.5.5.5', '119.29.29.29'],
      'proxy-server-nameserver': [`udp://127.0.0.1:${validPort}`],
      'direct-nameserver': ['223.5.5.5', '119.29.29.29'],
      nameserver: ['https://223.5.5.5/dns-query', 'https://doh.pub/dns-query'],
      'nameserver-policy': nameserverPolicy,
      'fake-ip-filter': fakeIpFilter,
    },
    proxies: emittedNodes.map((node) => deepCloneProxy(node.rawProxy, node.finalName)),
    'proxy-groups': proxyGroups,
    'rule-providers': Object.fromEntries(ruleProviders),
    rules,
  };

  // 11. Serialize YAML with strict non-wrapping, no-refs, Emoji-preserving options
  const yamlText = yaml.dump(configObject, {
    lineWidth: -1,
    noRefs: true,
    indent: 2,
    quotingType: '"',
    forceQuotes: false,
  });

  return {
    yamlText,
    configObject,
    resolvedRegions,
    resolvedSources,
    allNodesGroupEmitted,
    allNodesCount: enabledNodes.length,
    mainGroupProxies,
    resolvedRoutingGroups,
    prependRuleAudit,
    mergedHosts,
    hostAudit,
    dnsPolicyAudit,
    fakeIpAudit: {
      builtinRules: BUILTIN_FAKE_IP_FILTER,
      nodeDomains: sortedNodeDomains,
      hostDomains: sortedHostDomains,
      dohHostnames: sortedDohHostnames,
      allEntries: fakeIpFilter,
    },
    emittedProxyCount: emittedNodes.length,
    emittedGroupCount: proxyGroups.length,
    smartGroupCount: proxyGroups.filter(group => group.type === 'smart').length,
    emittedRuleCount: rules.length,
    prunedGroupNames,
    warnings,
  };
}
