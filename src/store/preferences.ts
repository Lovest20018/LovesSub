import {
  createDefaultPreferences,
  DEFAULT_TEST_URL,
  LEGACY_EXCLUDE_INFO_REGEX,
  MAIN_GROUP_NAME,
  PREFERENCES_VERSION,
  V4_OTHER_EXCLUDE_REGEX,
} from '../constants/defaults';
import { isValidRoutingGroupName, replaceRoutingRuleTarget, validateMrsProvider } from '../engine/routingRules';
import type {
  AppPreferences,
  CandidateRef,
  ExportSettings,
  ParsedSourceData,
  RegionConfig,
  RoutingGroupConfig,
  SourceConfig,
} from '../types';

const SOURCE_COLORS = new Set(['cyan', 'amber', 'violet', 'emerald', 'rose', 'blue']);
const BUILTIN_CANDIDATES = new Set(['builtin:main', 'builtin:all', 'builtin:direct', 'builtin:reject']);
const STRUCTURAL_ID = /^[a-z0-9][a-z0-9_.-]*$/i;
const UUID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i;
const NODE_REFERENCE = /node\s*:/i;
const PROXY_URI = /\b(?:ss|ssr|vmess|vless|trojan|hysteria2?|hy2|tuic|socks5h?|wireguard):\/\//i;
const YAML_FIELD = /(?:^|[\s,{])(?:-\s*)?["']?(?:proxies|proxy-providers|proxy-groups|dns|hosts|password|uuid|server|servername|auth-str|private-key)["']?\s*:/i;
const YAML_RULE_LINE = /^\s*(?:-\s*)?["']?[\w-]+["']?\s*:(?:\s|$)/;
const URL_CREDENTIALS = /https?:\/\/[^/\s?#]*@|[?&](?:password|uuid|token|auth|key)=/i;
const SECRET_FIELD = /^(?:server|servername|sni|password|pass|uuid|auth(?:-str)?|token|psk|(?:private|pre-shared)[-_]?key)$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function createImportedTextCheck(parsedSources: Record<string, ParsedSourceData>) {
  const values = new Set<string>();
  const visited = new WeakSet<object>();
  const collect = (obj: object) => {
    if (visited.has(obj)) return;
    visited.add(obj);
    for (const [key, value] of Object.entries(obj)) {
      if (value && typeof value === 'object') collect(value);
      if (SECRET_FIELD.test(key) && (typeof value === 'string' || typeof value === 'number')) {
        const normalized = String(value).trim().toLowerCase();
        if (normalized) values.add(normalized);
      }
    }
  };

  for (const parsed of Object.values(parsedSources)) {
    for (const proxy of parsed.proxies) collect(proxy);
  }

  const longValues = [...values].filter((value) => value.length > 3);
  return (text: string): boolean => {
    const normalized = text.toLowerCase().replace(/\\\./g, '.');
    return longValues.some((value) => normalized.includes(value)) ||
      (normalized.match(/[\p{L}\p{N}_-]+/gu) ?? []).some((part) => values.has(part)) ||
      values.has(normalized.trim());
  };
}

function readEntries<T extends { id: string }>(
  value: unknown,
  read: (entry: Record<string, unknown>) => T | null
): T[] {
  const unique = new Map<string, T>();
  if (Array.isArray(value)) {
    for (const entry of value) {
      if (!isRecord(entry)) continue;
      const item = read(entry);
      if (item) unique.set(item.id, item);
    }
  }
  return [...unique.values()];
}

function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

// Rebuild the persisted schema at both boundaries so unknown JSON fields cannot
// enter storage, even when nested inside a supported preference object.
export function mergePreferencesSafely(
  defaults: AppPreferences,
  value: unknown,
  containsImportedText: (text: string) => boolean = () => false
): AppPreferences {
  const incoming = isRecord(value) ? value : {};
  const incomingVersion = typeof incoming.version === 'number' ? incoming.version : 1;
  const legacyTargets = new Map([
    ['🚀 节点选择', MAIN_GROUP_NAME],
    ['📺 YouTube', '▶️Youtube'],
    ['🔍 Google', '🔍Google'],
    ['📲 Telegram', '✈️Telegram'],
  ]);
  const isSafe = (text: string) =>
    !UUID.test(text) && !NODE_REFERENCE.test(text) && !PROXY_URI.test(text) &&
    !YAML_FIELD.test(text) && !URL_CREDENTIALS.test(text) && !containsImportedText(text);
  const safeText = (text: unknown, fallback = '') =>
    typeof text === 'string' && !/[\r\n]/.test(text) && isSafe(text) ? text : fallback;
  const safeRuleText = (text: unknown, fallback = '') => {
    if (typeof text !== 'string') return fallback;
    let rules = text.split(/\r?\n/).filter((line) => !YAML_RULE_LINE.test(line) && isSafe(line)).join('\n');
    if (incomingVersion < 4) {
      for (const [oldName, newName] of legacyTargets) {
        rules = replaceRoutingRuleTarget(rules, oldName, newName);
      }
    }
    return rules;
  };
  const safeId = (id: unknown) => {
    const text = safeText(id);
    return STRUCTURAL_ID.test(text) && !Object.hasOwn(Object.prototype, text) ? text : '';
  };

  const safeUrl = (value: unknown, fallback: string) => {
    const url = safeText(value, fallback);
    if (!url.trim()) return fallback;
    try {
      const parsed = new URL(url);
      if (['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password) return url;
    } catch {
      // Invalid URLs use the same fallback as the merge engine.
    }
    return fallback;
  };

  const readCandidates = (value: unknown, fallback: CandidateRef[]) => {
    if (!Array.isArray(value)) return fallback;
    const candidates = value.flatMap((candidate) => {
      const text = safeText(candidate);
      if (BUILTIN_CANDIDATES.has(text)) return [text];
      const ref = text.match(/^(?:source|region):(.+)$/);
      return ref && safeId(ref[1]) ? [text] : [];
    });
    return [...new Set(candidates)];
  };

  const sources = readEntries<SourceConfig>(incoming.sources, (source) => {
    const id = safeId(source.id);
    const name = safeText(source.name, '订阅来源');
    if (!id || typeof source.name !== 'string') return null;
    return {
      id,
      name,
      prefix: safeText(source.prefix),
      nodeLabelMode: source.nodeLabelMode === 'none' || source.nodeLabelMode === 'prefix' ? source.nodeLabelMode : 'name',
      extractDnsAndHosts: readBoolean(source.extractDnsAndHosts, false),
      generateGroup: readBoolean(source.generateGroup, incomingVersion < 4),
      color: SOURCE_COLORS.has(source.color as string) ? source.color as SourceConfig['color'] : 'cyan',
    };
  });

  const regions = readEntries<RegionConfig>(incoming.regions, (region) => {
    const id = safeId(region.id);
    if (!id || typeof region.baseName !== 'string') return null;
    return {
      id,
      baseName: safeText(region.baseName, '地区分组'),
      customName: incomingVersion < 2 ? '' : safeText(region.customName),
      autoSuffix: incomingVersion >= 2 && readBoolean(region.autoSuffix, false),
      enabled: readBoolean(region.enabled, true),
      mode: region.mode === 'url-test' || region.mode === 'fallback' || region.mode === 'smart'
        ? region.mode : 'select',
      primarySourceId: region.primarySourceId === null ? null : safeId(region.primarySourceId) || undefined,
      autoBackup: readBoolean(region.autoBackup, false),
      testUrl: safeUrl(region.testUrl, DEFAULT_TEST_URL),
      interval: typeof region.interval === 'number' && Number.isFinite(region.interval) && region.interval > 0
        ? region.interval : 300,
      tolerance: typeof region.tolerance === 'number' && Number.isFinite(region.tolerance) && region.tolerance >= 0
        ? region.tolerance : 50,
      lazy: readBoolean(region.lazy, true),
      matchMode: region.matchMode === 'manual' ? 'manual' : 'regex',
      regex: safeText(region.regex),
      excludeRegex: incomingVersion === 4 && id === 'other' && region.excludeRegex === V4_OTHER_EXCLUDE_REGEX
        ? defaults.regions.find((item) => item.id === 'other')?.excludeRegex
        : safeText(region.excludeRegex),
      excludedNodeIds: [],
      manualNodeIds: [],
    };
  });

  const savedRoutingGroups = new Map(readEntries(incoming.routingGroups, (group) => {
    const id = safeId(group.id);
    return id ? { id, group } : null;
  }).map(({ id, group }) => [id, group]));

  const legacyGroups = incomingVersion < 4 && savedRoutingGroups.has('gemini') && !savedRoutingGroups.has('ai');
  const routingGroups: RoutingGroupConfig[] = defaults.routingGroups.map((group) => {
    const saved = savedRoutingGroups.get(group.id);
    savedRoutingGroups.delete(group.id);
    const candidates = readCandidates(saved?.candidates, group.candidates);
    return {
      ...group,
      builtIn: true,
      enabled: readBoolean(saved?.enabled, legacyGroups && group.id === 'ai' ? false : group.enabled),
      candidates: incomingVersion < 3 && candidates.length === 0 ? group.candidates : candidates,
      extraRules: safeRuleText(saved?.extraRules, group.extraRules),
    };
  });
  for (const [id, group] of savedRoutingGroups) {
    const name = safeText(group.name).trim();
    if (!isValidRoutingGroupName(name)) continue;
    const mrsProviders = Array.isArray(group.mrsProviders)
      ? group.mrsProviders.flatMap((item) => {
          if (
            !isRecord(item) || typeof item.key !== 'string' || typeof item.relativePath !== 'string' ||
            !isSafe(item.key) || !isSafe(item.relativePath)
          ) return [];
          const provider = validateMrsProvider(item);
          return provider ? [provider] : [];
        })
      : [];
    routingGroups.push({
      id,
      name,
      description: safeText(group.description),
      enabled: readBoolean(group.enabled, true),
      builtIn: false,
      placement: group.placement === 'before-google' || group.placement === 'before-ai'
        ? group.placement : 'after-microsoft',
      mrsProviders,
      extraRules: safeRuleText(group.extraRules),
      candidates: readCandidates(group.candidates, ['builtin:main']),
    });
  }

  const savedSettings = isRecord(incoming.settings) ? incoming.settings : {};
  const baseline = defaults.settings;
  const port = savedSettings.dnsListenPort;
  const settings: ExportSettings = {
    adBlockMode: savedSettings.adBlockMode === 'full' || savedSettings.adBlockMode === 'ads-only' || savedSettings.adBlockMode === 'off'
      ? savedSettings.adBlockMode : baseline.adBlockMode,
    mirrorPreset: savedSettings.mirrorPreset === 'github' || savedSettings.mirrorPreset === 'jsdelivr' || savedSettings.mirrorPreset === 'custom'
      ? savedSettings.mirrorPreset : baseline.mirrorPreset,
    customMirrorPrefix: safeUrl(savedSettings.customMirrorPrefix, baseline.customMirrorPrefix),
    dnsIpv6: readBoolean(savedSettings.dnsIpv6, baseline.dnsIpv6),
    allowLan: readBoolean(savedSettings.allowLan, baseline.allowLan),
    dnsListenPort: typeof port === 'number' && Number.isInteger(port) && port >= 1 && port <= 65535
      ? port : baseline.dnsListenPort,
    enableDefaultDirectRules: readBoolean(savedSettings.enableDefaultDirectRules, baseline.enableDefaultDirectRules),
    includeAllNodesGroup: readBoolean(savedSettings.includeAllNodesGroup, baseline.includeAllNodesGroup),
    uncheckedNodeMode: savedSettings.uncheckedNodeMode === 'omit' || savedSettings.uncheckedNodeMode === 'keep-unreferenced'
      ? savedSettings.uncheckedNodeMode : baseline.uncheckedNodeMode,
    autoExcludeInfoOnImport: readBoolean(savedSettings.autoExcludeInfoOnImport, baseline.autoExcludeInfoOnImport),
  };

  const effectiveSources = sources.length > 0 ? sources : defaults.sources;
  const effectiveRegions = Array.isArray(incoming.regions) ? regions : defaults.regions;
  let mainGroupCandidates = Array.isArray(incoming.mainGroupCandidates)
    ? readCandidates(incoming.mainGroupCandidates, []) : null;
  // Preserve the previous automatic order for existing profiles until reset.
  if (legacyGroups && mainGroupCandidates === null) {
    mainGroupCandidates = [
      ...effectiveRegions.map((region) => 'region:' + region.id),
      ...effectiveSources.map((source) => 'source:' + source.id),
      'builtin:all',
      'builtin:direct',
    ];
  }
  return {
    version: PREFERENCES_VERSION,
    sources: effectiveSources,
    excludeInfoRegex: incomingVersion < 3 && incoming.excludeInfoRegex === LEGACY_EXCLUDE_INFO_REGEX
      ? defaults.excludeInfoRegex : safeText(incoming.excludeInfoRegex, defaults.excludeInfoRegex),
    regions: effectiveRegions,
    mainGroupCandidates,
    routingGroups,
    customRulesText: safeRuleText(incoming.customRulesText, defaults.customRulesText),
    settings,
    theme: incoming.theme === 'light' || incoming.theme === 'dark' || incoming.theme === 'system'
      ? incoming.theme : defaults.theme,
  };
}

export function sanitizePreferencesForPersistence(
  prefs: AppPreferences,
  containsImportedText?: (text: string) => boolean
): AppPreferences {
  return mergePreferencesSafely(createDefaultPreferences(), prefs, containsImportedText);
}
