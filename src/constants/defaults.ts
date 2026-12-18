import { version } from '../../package.json';
import type {
  AppPreferences,
  BuiltinRoutingGroupId,
  CandidateRef,
  ExportSettings,
  RegionConfig,
  RoutingGroupConfig,
  RuleMirrorPreset,
  SourceConfig,
} from '../types';

export const PREFERENCES_STORAGE_KEY = 'flclash_merger_prefs_v1';
export const PREFERENCES_VERSION = 5;

export const APP_VERSION = version;
export const APP_TITLE = 'LovestSUB · Mihomo 多源订阅融合器';
export const APP_SUBTITLE = '通用 FlClash · Clash Verge · Mihomo Party · Clash Mi · OpenClash · 纯浏览器本地处理';
export const MERGED_YAML_FILENAME = 'mihomo_merged.yaml';
export const PREFERENCES_FILENAME = 'mihomo_merger_preferences.json';

export const MAIN_GROUP_NAME = '🚀默认代理';
export const ALL_NODES_GROUP_NAME = '🌍 全部节点';

export const LEGACY_EXCLUDE_INFO_REGEX =
  '(?i)剩余|到期|官网|流量|重置|套餐|过期|公告|订阅|Traffic|Expire';

export const DEFAULT_EXCLUDE_INFO_REGEX =
  LEGACY_EXCLUDE_INFO_REGEX +
  '|\\d+(?:\\.\\d+)?\\s*[KMGT]i?B?\\b(?!bps)\\s*[|/]\\s*\\d+(?:\\.\\d+)?\\s*[KMGT]i?B?\\b(?!bps)';

export const DEFAULT_TEST_URL = 'https://www.gstatic.com/generate_204';

export const PUBLIC_DNS_HOSTNAMES = new Set<string>([
  '223.5.5.5',
  '223.6.6.6',
  '119.29.29.29',
  '119.28.28.28',
  'doh.pub',
  'dns.alidns.com',
  '1.1.1.1',
  '8.8.8.8',
  'dns.google',
  'cloudflare-dns.com',
]);

export const RULE_MIRROR_URLS: Record<Exclude<RuleMirrorPreset, 'custom'>, string> = {
  github: 'https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo',
  jsdelivr: 'https://cdn.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@meta/geo',
};

export const BUILTIN_FAKE_IP_FILTER: string[] = [
  '*.lan',
  '*.local',
  '*.localdomain',
  '*.example',
  '*.invalid',
  '*.localhost',
  '*.test',
  '*.home.arpa',
  'localhost.ptlogin2.qq.com',
  'localhost.sec.qq.com',
  '+.msftconnecttest.com',
  '+.msftncsi.com',
  'dns.msftncsi.com',
  'time.*.com',
  'time.*.gov',
  'time.*.edu.cn',
  'time.*.apple.com',
  'time-ios.apple.com',
  'time1.*.com',
  'time2.*.com',
  'time3.*.com',
  'time4.*.com',
  'time5.*.com',
  'time6.*.com',
  'time7.*.com',
  'ntp.*.com',
  'ntp1.*.com',
  'ntp2.*.com',
  'ntp3.*.com',
  'ntp4.*.com',
  'ntp5.*.com',
  'ntp6.*.com',
  'ntp7.*.com',
  '*.time.edu.cn',
  '*.ntp.org.cn',
  '+.pool.ntp.org',
  'time1.cloud.tencent.com',
  'time.windows.com',
  'time.apple.com',
  'time.asia.apple.com',
  '+.stun.*.*',
  '+.stun.*.*.*',
  '+.stun.*.*.*.*',
  '+.stun.*.*.*.*.*',
  'stun.l.google.com',
  'music.163.com',
  '*.music.163.com',
  '*.126.net',
  'musicapi.taihe.com',
  'music.taihe.com',
  'songsearch.kugou.com',
  'trackercdn.kugou.com',
  '*.kuwo.cn',
  'api-jooxtt.sanook.com',
  'api.joox.com',
  'joox.com',
  'y.qq.com',
  '*.y.qq.com',
  'streamoc.music.tc.qq.com',
  'mobileoc.music.tc.qq.com',
  'isure.stream.qqmusic.qq.com',
  'dl.stream.qqmusic.qq.com',
  'aqqmusic.tc.qq.com',
  'amobile.music.tc.qq.com',
  '*.xiami.com',
  '*.music.migu.cn',
  'music.migu.cn',
  '+.srv.nintendo.net',
  '+.stun.playstation.net',
  'xbox.*.microsoft.com',
  '+.xboxlive.com',
  'proxy.golang.org',
  '+.battlenet.com.cn',
  '+.wotgame.cn',
  '+.wggames.cn',
  '+.wowsgame.cn',
  '+.wgpscn.cn',
  'work.weixin.qq.com',
  '+.weixin.qq.com',
];

export const DEFAULT_SOURCES: SourceConfig[] = [
  {
    id: 'selfhost',
    name: '自建节点',
    prefix: '💎 ',
    extractDnsAndHosts: false,
    generateGroup: false,
    color: 'cyan',
  },
  {
    id: 'sub_a',
    name: '订阅来源 A',
    prefix: '✈️ ',
    extractDnsAndHosts: true,
    generateGroup: false,
    color: 'amber',
  },
  {
    id: 'sub_b',
    name: '订阅来源 B',
    prefix: '🌐 ',
    extractDnsAndHosts: true,
    generateGroup: false,
    color: 'violet',
  },
];

const HK_PATTERN = '香港|🇭🇰|hong[ _-]*kong|(?:^|[^a-z])hk(?:[^a-z]|$)';
const US_PATTERN = '美国|美國|🇺🇸|united[ _-]*states|(?:^|[^a-z])(?:usa?|LAX)(?:[^a-z]|$)';
const JP_PATTERN = '日本|🇯🇵|japan|(?:^|[^a-z])jp(?:[^a-z]|$)';
const SG_PATTERN = '新加坡|🇸🇬|singapore|(?:^|[^a-z])sg(?:[^a-z]|$)';
const REGION_EXCLUSIONS =
  'traffic[ _-]*reset|expire[ _-]*date|剩余流量|流量重置|套餐到期|到期时间|有效期|' +
  '[0-9]+(?:\\.[0-9]+)?\\s*(?:[kmgt](?:i?b)?|bytes?)\\s*\\||^smartspeedtest@hide$';
const NAMED_REGION_PATTERN = [HK_PATTERN, US_PATTERN, JP_PATTERN, SG_PATTERN].join('|');
export const V4_OTHER_EXCLUDE_REGEX = '(?i)' + NAMED_REGION_PATTERN + '|premium|' + REGION_EXCLUSIONS;

function defaultRegion(id: string, baseName: string, regex: string, exclude = REGION_EXCLUSIONS): RegionConfig {
  return {
    id,
    baseName,
    customName: '',
    autoSuffix: false,
    enabled: true,
    mode: 'select',
    autoBackup: false,
    testUrl: DEFAULT_TEST_URL,
    interval: 300,
    tolerance: 50,
    lazy: true,
    matchMode: 'regex',
    regex,
    excludeRegex: '(?i)' + exclude,
    excludedNodeIds: [],
    manualNodeIds: [],
  };
}

export const DEFAULT_REGIONS: RegionConfig[] = [
  defaultRegion('hk', '🇭🇰 香港', '(?i)' + HK_PATTERN),
  defaultRegion('us', '🇺🇸 美国', '(?i)' + US_PATTERN),
  defaultRegion('jp', '🇯🇵 日本', '(?i)' + JP_PATTERN),
  defaultRegion('sg', '🇸🇬 新加坡', '(?i)' + SG_PATTERN),
  defaultRegion('other', '🌍 其他', '.*', NAMED_REGION_PATTERN + '|' + REGION_EXCLUSIONS),
];

export const REGION_QUICK_TEMPLATES: Array<{
  id: string;
  baseName: string;
  regex: string;
}> = [
  { id: 'tw', baseName: '🇹🇼 台湾', regex: '(?i)台湾|台灣|TW|Taiwan|Taipei|台北|🇹🇼' },
  { id: 'uk', baseName: '🇬🇧 英国', regex: '(?i)英国|英國|UK|GB|United\\s?Kingdom|London|伦敦|🇬🇧' },
  { id: 'kr', baseName: '🇰🇷 韩国', regex: '(?i)韩国|韓國|KR|Korea|Seoul|首尔|🇰🇷' },
  { id: 'de', baseName: '🇩🇪 德国', regex: '(?i)德国|德國|DE|Germany|Frankfurt|法兰克福|🇩🇪' },
  { id: 'ca', baseName: '🇨🇦 加拿大', regex: '(?i)加拿大|CA|Canada|Toronto|Vancouver|🇨🇦' },
  { id: 'au', baseName: '🇦🇺 澳洲', regex: '(?i)澳洲|澳大利亚|AU|Australia|Sydney|悉尼|🇦🇺' },
  { id: 'nl', baseName: '🇳🇱 荷兰', regex: '(?i)荷兰|荷蘭|NL|Netherlands|Amsterdam|🇳🇱' },
];

const REGION_CANDIDATES: CandidateRef[] = DEFAULT_REGIONS.map((region) => 'region:' + region.id);
const MAIN_FIRST_CANDIDATES: CandidateRef[] = ['builtin:main', ...REGION_CANDIDATES];
const AI_CANDIDATES: CandidateRef[] = ['region:us', 'region:jp', 'region:sg', 'region:hk', 'region:other'];

export const DEFAULT_ROUTING_GROUPS: Array<RoutingGroupConfig & { id: BuiltinRoutingGroupId }> = [
  {
    id: 'ai',
    builtIn: true,
    name: '🤖AI',
    description: '海外 AI 服务，优先使用美国节点',
    enabled: true,
    candidates: AI_CANDIDATES,
  },
  {
    id: 'youtube',
    builtIn: true,
    name: '▶️Youtube',
    description: 'YouTube 视频流媒体分流（置于 Google 规则之前）',
    enabled: true,
    candidates: MAIN_FIRST_CANDIDATES,
  },
  {
    id: 'google',
    builtIn: true,
    name: '🔍Google',
    description: 'Google 搜索与基础服务域名/IP 分流',
    enabled: true,
    candidates: MAIN_FIRST_CANDIDATES,
  },
  {
    id: 'telegram',
    builtIn: true,
    name: '✈️Telegram',
    description: 'Telegram 消息与 DC 节点域名/IP 分流',
    enabled: true,
    candidates: MAIN_FIRST_CANDIDATES,
  },
  {
    id: 'gemini',
    builtIn: true,
    name: '✨ Gemini',
    description: 'Google Gemini 与 AI Studio 专用分流（优先于 AI）',
    enabled: false,
    candidates: AI_CANDIDATES,
  },
  {
    id: 'disney',
    builtIn: true,
    name: '🏰 DisneyPlus',
    description: 'Disney+ 流媒体解锁分流',
    enabled: false,
    candidates: [...REGION_CANDIDATES, 'builtin:main'],
  },
  {
    id: 'microsoft',
    builtIn: true,
    name: '🪟 Microsoft',
    description: 'Microsoft / OneDrive / GitHub / Copilot 等服务分流',
    enabled: false,
    candidates: ['builtin:main', 'builtin:direct', ...REGION_CANDIDATES],
  },
];

export const ROUTING_GROUP_QUICK_TEMPLATES: RoutingGroupConfig[] = [
  {
    id: 'openai',
    name: '🤖 OpenAI',
    description: 'OpenAI 与 ChatGPT',
    enabled: true,
    placement: 'before-ai',
    mrsProviders: [{ key: 'openai', behavior: 'domain', relativePath: 'geosite/openai.mrs' }],
    candidates: AI_CANDIDATES,
  },
  {
    id: 'claude',
    name: '🧠 Claude',
    description: 'Anthropic 与 Claude',
    enabled: true,
    placement: 'before-ai',
    mrsProviders: [{ key: 'anthropic', behavior: 'domain', relativePath: 'geosite/anthropic.mrs' }],
    candidates: AI_CANDIDATES,
  },
  {
    id: 'netflix',
    name: '🎬 Netflix',
    description: 'Netflix 域名与 IP 分流',
    enabled: true,
    mrsProviders: [
      { key: 'netflix_domain', behavior: 'domain', relativePath: 'geosite/netflix.mrs' },
      { key: 'netflix_ip', behavior: 'ipcidr', relativePath: 'geoip/netflix.mrs' },
    ],
    candidates: ['region:sg', 'region:jp', 'region:us', 'region:hk', 'region:other', 'builtin:main'],
  },
  {
    id: 'spotify',
    name: '🎵 Spotify',
    description: 'Spotify 音乐服务',
    enabled: true,
    mrsProviders: [{ key: 'spotify', behavior: 'domain', relativePath: 'geosite/spotify.mrs' }],
    candidates: MAIN_FIRST_CANDIDATES,
  },
  {
    id: 'github',
    name: '🐙 GitHub',
    description: '在 Microsoft 分流前单独匹配 GitHub',
    enabled: true,
    placement: 'before-google',
    mrsProviders: [{ key: 'github', behavior: 'domain', relativePath: 'geosite/github.mrs' }],
    candidates: MAIN_FIRST_CANDIDATES,
  },
  {
    id: 'twitter',
    name: '🐦 Twitter / X',
    description: 'Twitter / X 域名与 IP 分流',
    enabled: true,
    mrsProviders: [
      { key: 'twitter_domain', behavior: 'domain', relativePath: 'geosite/twitter.mrs' },
      { key: 'twitter_ip', behavior: 'ipcidr', relativePath: 'geoip/twitter.mrs' },
    ],
    candidates: MAIN_FIRST_CANDIDATES,
  },
  {
    id: 'apple',
    name: '🍎 Apple',
    description: 'Apple 服务优先直连',
    enabled: true,
    mrsProviders: [{ key: 'apple', behavior: 'domain', relativePath: 'geosite/apple.mrs' }],
    candidates: ['builtin:direct', ...MAIN_FIRST_CANDIDATES],
  },
  {
    id: 'steam',
    name: '🎮 Steam',
    description: 'Steam 商店与游戏平台',
    enabled: true,
    mrsProviders: [{ key: 'steam', behavior: 'domain', relativePath: 'geosite/steam.mrs' }],
    candidates: MAIN_FIRST_CANDIDATES,
  },
];

export const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  mirrorPreset: 'github',
  adBlockMode: 'full',
  customMirrorPrefix: RULE_MIRROR_URLS.github,
  dnsIpv6: false,
  allowLan: false,
  dnsListenPort: 7874,
  enableDefaultDirectRules: true,
  includeAllNodesGroup: false,
  uncheckedNodeMode: 'omit',
  autoExcludeInfoOnImport: true,
};

export function createDefaultPreferences(): AppPreferences {
  return {
    version: PREFERENCES_VERSION,
    sources: DEFAULT_SOURCES.map((s) => ({ ...s })),
    excludeInfoRegex: DEFAULT_EXCLUDE_INFO_REGEX,
    regions: DEFAULT_REGIONS.map((r) => ({
      ...r,
      excludedNodeIds: [],
      manualNodeIds: [],
    })),
    mainGroupCandidates: null,
    routingGroups: DEFAULT_ROUTING_GROUPS.map((g) => ({
      ...g,
      candidates: [...g.candidates],
    })),
    customRulesText: '',
    settings: { ...DEFAULT_EXPORT_SETTINGS },
    theme: 'system',
  };
}
