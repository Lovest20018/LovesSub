export type SourceColor = 'cyan' | 'amber' | 'violet' | 'emerald' | 'rose' | 'blue';

export interface SourceConfig {
  id: string;
  name: string;
  prefix: string;
  nodeLabelMode?: 'name' | 'prefix' | 'none';
  extractDnsAndHosts: boolean;
  generateGroup: boolean;
  color: SourceColor;
}

export type HostsValue = string | string[];
export type HostsMap = Record<string, HostsValue>;

export interface RawProxy extends Record<string, unknown> {
  name: string;
  type: string;
  server: string;
  port: number | string;
}

export interface ParseErrorInfo {
  message: string;
  line?: number;
  column?: number;
  snippet?: string;
}

export interface ParsedSourceData {
  sourceId: string;
  rawText: string;
  proxies: RawProxy[];
  dedicatedDohs: string[];
  allDnsNameservers: string[];
  hosts: HostsMap;
  nodeDomains: string[];
  error: ParseErrorInfo | null;
  formatDetected: 'empty' | 'full' | 'proxies-only' | 'single-proxy';
}

export interface NodeOverride {
  enabled?: boolean;
  customName?: string;
}

export interface PoolNode {
  id: string;
  sourceId: string;
  sourceName: string;
  sourcePrefix: string;
  sourceColor: SourceColor;
  rawIndex: number;
  rawName: string;
  matchName: string;
  finalName: string;
  customName?: string;
  type: string;
  server: string;
  port: number | string;
  isDomainServer: boolean;
  isInfoNode: boolean;
  enabled: boolean;
  matchedRegionIds: string[];
  rawProxy: RawProxy;
}

export type RegionMode = 'url-test' | 'smart' | 'fallback' | 'select';
export type RegionMatchMode = 'regex' | 'manual';

export interface RegionConfig {
  id: string;
  baseName: string;
  customName: string;
  autoSuffix: boolean;
  enabled: boolean;
  mode: RegionMode;
  /** Undefined picks the first matching source. Null explicitly pools all sources. */
  primarySourceId?: string | null;
  autoBackup?: boolean;
  testUrl: string;
  interval: number;
  tolerance: number;
  lazy: boolean;
  matchMode: RegionMatchMode;
  regex: string;
  excludeRegex?: string;
  excludedNodeIds: string[];
  manualNodeIds: string[];
}

/**
 * Typed candidate reference tokens:
 * - "region:<regionId>"
 * - "source:<sourceId>"
 * - "builtin:main"   -> 🚀默认代理
 * - "builtin:all"    -> 🌍 全部节点
 * - "builtin:direct" -> DIRECT
 * - "builtin:reject" -> REJECT
 * - "node:<finalName>" -> concrete proxy node
 */
export type CandidateRef = string;

export type RoutingGroupId = string;

export type BuiltinRoutingGroupId =
  | 'ai'
  | 'gemini'
  | 'youtube'
  | 'google'
  | 'disney'
  | 'telegram'
  | 'microsoft';

export interface RoutingMrsProviderSpec {
  key: string;
  behavior: 'domain' | 'ipcidr';
  relativePath: string;
}

export type CustomRoutingPlacement = 'before-ai' | 'before-google' | 'after-microsoft';

export interface RoutingGroupConfig {
  id: RoutingGroupId;
  name: string;
  description: string;
  enabled: boolean;
  builtIn?: boolean;
  placement?: CustomRoutingPlacement;
  mrsProviders?: RoutingMrsProviderSpec[];
  extraRules?: string;
  candidates: CandidateRef[];
}

export type RuleMirrorPreset = 'github' | 'jsdelivr' | 'custom';
export type AdBlockMode = 'full' | 'ads-only' | 'off';

export type UncheckedNodeMode = 'omit' | 'keep-unreferenced';

export interface ExportSettings {
  mirrorPreset: RuleMirrorPreset;
  adBlockMode: AdBlockMode;
  customMirrorPrefix: string;
  dnsIpv6: boolean;
  allowLan: boolean;
  dnsListenPort: number;
  enableDefaultDirectRules: boolean;
  includeAllNodesGroup: boolean;
  uncheckedNodeMode: UncheckedNodeMode;
  autoExcludeInfoOnImport: boolean;
}

export interface AppPreferences {
  version: number;
  sources: SourceConfig[];
  excludeInfoRegex: string;
  regions: RegionConfig[];
  mainGroupCandidates: CandidateRef[] | null; // null means auto default order
  routingGroups: RoutingGroupConfig[];
  customRulesText: string;
  settings: ExportSettings;
  theme: 'light' | 'dark' | 'system';
}

export interface ResolvedRegionGroup {
  config: RegionConfig;
  groupName: string;
  matchedNodes: PoolNode[];
  primarySourceId?: string;
  primaryNodes: PoolNode[];
  backupNodes: PoolNode[];
  regexMatchedNodes: PoolNode[];
  regexError: string | null;
  emitted: boolean;
}

export interface ResolvedSourceGroup {
  config: SourceConfig;
  groupName: string;
  nodes: PoolNode[];
  emitted: boolean;
}

export interface ResolvedRoutingCandidate {
  ref: CandidateRef;
  label: string;
  resolvedName: string | null;
  kind: 'region' | 'source' | 'builtin' | 'node';
  active: boolean;
  reason?: string;
}

export interface ResolvedRoutingGroup {
  id: RoutingGroupId;
  name: string;
  enabled: boolean;
  candidates: ResolvedRoutingCandidate[];
  emittedProxies: string[];
  emittedRules: string[];
  emittedProviderKeys: string[];
}

export interface PrependRuleAudit {
  validRuleCount: number;
  invalidLineNumbers: number[];
  implicitNoResolveLineNumbers: number[];
}

export interface DnsPolicyAuditEntry {
  sourceId: string;
  sourceName: string;
  sourcePrefix: string;
  sourceColor: SourceColor;
  domains: string[];
  dohServers: string[];
  policyKey: string;
}

export interface HostAuditEntry {
  domain: string;
  value: HostsValue;
  sourceIds: string[];
  sourceNames: string[];
}

export interface FakeIpAudit {
  builtinRules: string[];
  nodeDomains: string[];
  hostDomains: string[];
  dohHostnames: string[];
  allEntries: string[];
}

export interface MergeResult {
  yamlText: string;
  configObject: Record<string, unknown>;
  resolvedRegions: ResolvedRegionGroup[];
  resolvedSources: ResolvedSourceGroup[];
  allNodesGroupEmitted: boolean;
  allNodesCount: number;
  mainGroupProxies: string[];
  resolvedRoutingGroups: ResolvedRoutingGroup[];
  prependRuleAudit: PrependRuleAudit;
  mergedHosts: HostsMap;
  hostAudit: HostAuditEntry[];
  dnsPolicyAudit: DnsPolicyAuditEntry[];
  fakeIpAudit: FakeIpAudit;
  emittedProxyCount: number;
  emittedGroupCount: number;
  smartGroupCount: number;
  emittedRuleCount: number;
  prunedGroupNames: string[];
  warnings: string[];
}
