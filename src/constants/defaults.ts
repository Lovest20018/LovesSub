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
export const PREFERENCES_VERSION = 3;

export const APP_TITLE = 'LovestSUB · Mihomo 多源订阅融合器';
export const APP_SUBTITLE = '通用 FlClash · Clash Verge · Mihomo Party · Clash Mi · OpenClash · 纯浏览器本地处理';
export const MERGED_YAML_FILENAME = 'mihomo_merged.yaml';
export const PREFERENCES_FILENAME = 'mihomo_merger_preferences.json';

export const MAIN_GROUP_NAME = '🚀 节点选择';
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
    generateGroup: true,
    color: 'cyan',
  },
  {
    id: 'sub_a',
    name: '订阅来源 A',
    prefix: '✈️ ',
    extractDnsAndHosts: true,
    generateGroup: true,
    color: 'amber',
  },
  {
    id: 'sub_b',
    name: '订阅来源 B',
    prefix: '🌐 ',
    extractDnsAndHosts: true,
    generateGroup: true,
    color: 'violet',
  },
];

export const DEFAULT_REGIONS: RegionConfig[] = [
  {
    id: 'hk',
    baseName: '🇭🇰 香港',
    customName: '',
    autoSuffix: false,
    enabled: true,
    mode: 'url-test',
    testUrl: DEFAULT_TEST_URL,
    interval: 300,
    tolerance: 50,
    lazy: true,
    matchMode: 'regex',
    regex: '(?i)香港|HK|Hong\\s?Kong|🇭🇰',
    excludedNodeIds: [],
    manualNodeIds: [],
  },
  {
    id: 'jp',
    baseName: '🇯🇵 日本',
    customName: '',
    autoSuffix: false,
    enabled: true,
    mode: 'url-test',
    testUrl: DEFAULT_TEST_URL,
    interval: 300,
    tolerance: 50,
    lazy: true,
    matchMode: 'regex',
    regex: '(?i)日本|JP|Japan|Tokyo|Osaka|东京|大阪|🇯🇵',
    excludedNodeIds: [],
    manualNodeIds: [],
  },
  {
    id: 'sg',
    baseName: '🇸🇬 狮城',
    customName: '',
    autoSuffix: false,
    enabled: true,
    mode: 'url-test',
    testUrl: DEFAULT_TEST_URL,
    interval: 300,
    tolerance: 50,
    lazy: true,
    matchMode: 'regex',
    regex: '(?i)狮城|新加坡|SG|Singapore|🇸🇬',
    excludedNodeIds: [],
    manualNodeIds: [],
  },
  {
    id: 'tw',
    baseName: '🇹🇼 台湾',
    customName: '',
    autoSuffix: false,
    enabled: true,
    mode: 'url-test',
    testUrl: DEFAULT_TEST_URL,
    interval: 300,
    tolerance: 50,
    lazy: true,
    matchMode: 'regex',
    regex: '(?i)台湾|台灣|TW|Taiwan|Taipei|台北|🇹🇼',
    excludedNodeIds: [],
    manualNodeIds: [],
  },
  {
    id: 'us',
    baseName: '🇺🇸 美国',
    customName: '',
    autoSuffix: false,
    enabled: true,
    mode: 'url-test',
    testUrl: DEFAULT_TEST_URL,
    interval: 300,
    tolerance: 50,
    lazy: true,
    matchMode: 'regex',
    regex:
      '(?i)美国|美國|US|USA|United\\s?States|America|Los\\s?Angeles|San\\s?Jose|Seattle|New\\s?York|Silicon|洛杉矶|圣何塞|西雅图|纽约|🇺🇸',
    excludedNodeIds: [],
    manualNodeIds: [],
  },
];

export const REGION_QUICK_TEMPLATES: Array<{
  id: string;
  baseName: string;
  regex: string;
}> = [
  { id: 'uk', baseName: '🇬🇧 英国', regex: '(?i)英国|英國|UK|GB|United\\s?Kingdom|London|伦敦|🇬🇧' },
  { id: 'kr', baseName: '🇰🇷 韩国', regex: '(?i)韩国|韓國|KR|Korea|Seoul|首尔|🇰🇷' },
  { id: 'de', baseName: '🇩🇪 德国', regex: '(?i)德国|德國|DE|Germany|Frankfurt|法兰克福|🇩🇪' },
  { id: 'ca', baseName: '🇨🇦 加拿大', regex: '(?i)加拿大|CA|Canada|Toronto|Vancouver|🇨🇦' },
  { id: 'au', baseName: '🇦🇺 澳洲', regex: '(?i)澳洲|澳大利亚|AU|Australia|Sydney|悉尼|🇦🇺' },
  { id: 'nl', baseName: '🇳🇱 荷兰', regex: '(?i)荷兰|荷蘭|NL|Netherlands|Amsterdam|🇳🇱' },
];

export const DEFAULT_ROUTING_GROUPS: Array<RoutingGroupConfig & { id: BuiltinRoutingGroupId }> = [
  {
    id: 'gemini',
    builtIn: true,
    name: '✨ Gemini',
    description: 'Google Gemini 与 AI Studio 专用分流（默认避开香港，置于 Google 规则之前）',
    enabled: true,
    candidates: [
      'source:selfhost',
      'region:us',
      'region:jp',
      'region:sg',
      'region:tw',
      'builtin:main',
      'source:sub_a',
      'source:sub_b',
    ],
  },
  {
    id: 'youtube',
    builtIn: true,
    name: '📺 YouTube',
    description: 'YouTube 视频流媒体分流（置于 Google 规则之前）',
    enabled: true,
    candidates: [
      'builtin:main',
      'region:hk',
      'region:jp',
      'region:sg',
      'region:tw',
      'region:us',
      'source:selfhost',
      'source:sub_a',
      'source:sub_b',
    ],
  },
  {
    id: 'google',
    builtIn: true,
    name: '🔍 Google',
    description: 'Google 搜索与基础服务域名/IP 分流',
    enabled: true,
    candidates: [
      'builtin:main',
      'region:hk',
      'region:jp',
      'region:sg',
      'region:tw',
      'region:us',
      'source:selfhost',
      'source:sub_a',
      'source:sub_b',
    ],
  },
  {
    id: 'disney',
    builtIn: true,
    name: '🏰 DisneyPlus',
    description: 'Disney+ 流媒体解锁分流',
    enabled: true,
    candidates: [
      'region:hk',
      'region:tw',
      'region:sg',
      'region:jp',
      'region:us',
      'source:selfhost',
      'builtin:main',
    ],
  },
  {
    id: 'telegram',
    builtIn: true,
    name: '📲 Telegram',
    description: 'Telegram 消息与 DC 节点域名/IP 分流',
    enabled: true,
    candidates: [
      'region:sg',
      'region:hk',
      'region:jp',
      'region:tw',
      'region:us',
      'source:selfhost',
      'builtin:main',
    ],
  },
  {
    id: 'microsoft',
    builtIn: true,
    name: '🪟 Microsoft',
    description: 'Microsoft / OneDrive / GitHub / Copilot 等服务分流',
    enabled: true,
    candidates: [
      'builtin:main',
      'builtin:direct',
      'region:hk',
      'region:jp',
      'region:sg',
      'region:tw',
      'region:us',
      'source:selfhost',
      'source:sub_a',
      'source:sub_b',
    ],
  },
];

const REGION_CANDIDATES: CandidateRef[] = ['region:hk', 'region:jp', 'region:sg', 'region:tw', 'region:us'];
const MAIN_FIRST_CANDIDATES: CandidateRef[] = ['builtin:main', ...REGION_CANDIDATES];
const AI_CANDIDATES: CandidateRef[] = [
  'source:selfhost', 'region:us', 'region:jp', 'region:sg', 'region:tw', 'builtin:main',
];

export const ROUTING_GROUP_QUICK_TEMPLATES: RoutingGroupConfig[] = [
  {
    id: 'openai',
    name: '🤖 OpenAI',
    description: 'OpenAI 与 ChatGPT',
    enabled: true,
    placement: 'before-google',
    mrsProviders: [{ key: 'openai', behavior: 'domain', relativePath: 'geosite/openai.mrs' }],
    candidates: AI_CANDIDATES,
  },
  {
    id: 'claude',
    name: '🧠 Claude',
    description: 'Anthropic 与 Claude',
    enabled: true,
    placement: 'before-google',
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
    candidates: ['region:sg', 'region:jp', 'region:us', 'region:tw', 'region:hk', 'builtin:main'],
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
  customMirrorPrefix: RULE_MIRROR_URLS.github,
  dnsIpv6: false,
  allowLan: false,
  dnsListenPort: 7874,
  enableDefaultDirectRules: true,
  includeAllNodesGroup: true,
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
