import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileCode2,
  Globe,
  Lock,
  RotateCcw,
  Search,
  Server,
  Shield,
  Sliders,
  Upload,
} from 'lucide-react';
import { MERGED_YAML_FILENAME, RULE_MIRROR_URLS } from '../constants/defaults';
import { getEffectiveMirrorPrefix } from '../engine/mergeEngine';
import { analyzePrependRules } from '../engine/routingRules';
import type { ExportSettings, MergeResult, RuleMirrorPreset } from '../types';
import { ClientImportTabs } from './ClientImportGuides';
import { SOURCE_COLOR_STYLES } from './sourceColors';

interface Module4ExportProps {
  settings: ExportSettings;
  mergeResult: MergeResult;
  onUpdateSettings: (patch: Partial<ExportSettings>) => void;
  onExportPrefs: () => void;
  onImportPrefs: (jsonText: string) => void;
  onResetPrefs: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface YamlSection {
  key: string;
  title: string;
  startLine: number;
  lines: string[];
}

function splitYamlIntoSections(yamlText: string): YamlSection[] {
  const rawLines = yamlText.split('\n');
  const sections: YamlSection[] = [];
  let current: YamlSection = {
    key: 'base',
    title: '基础网络与全局配置',
    startLine: 1,
    lines: [],
  };

  const sectionHeaders: Record<string, string> = {
    sniffer: 'sniffer (TLS / HTTP / QUIC 嗅探)',
    hosts: 'hosts (域名别名合并)',
    dns: 'dns (回环解析 / DoH 隔离 / Fake-IP)',
    proxies: 'proxies (已启用节点列表)',
    'proxy-groups': 'proxy-groups (策略组)',
    'rule-providers': 'rule-providers (.mrs 规则集)',
    rules: 'rules (严格顺序分流规则)',
  };

  rawLines.forEach((line, idx) => {
    const topMatch = line.match(/^([a-zA-Z0-9_-]+):/);
    if (topMatch && sectionHeaders[topMatch[1]]) {
      if (current.lines.length > 0) {
        sections.push(current);
      }
      current = {
        key: topMatch[1],
        title: sectionHeaders[topMatch[1]],
        startLine: idx + 1,
        lines: [line],
      };
    } else {
      current.lines.push(line);
    }
  });

  if (current.lines.length > 0) {
    sections.push(current);
  }

  return sections;
}

function YamlLine({ line }: { line: string }) {
  const match = line.trimStart().startsWith('#') ? null
    : line.match(/^(\s*(?:-\s+)?)(?:"(?:\\.|[^"\\])+"|'(?:''|[^'])+'|[^:\s][^:]*?):(?=\s|$)/);
  const value = match ? line.slice(match[0].length) : line;
  const scalar = value.replace(/^\s*(?:-\s+)?/, '').trim();
  let valueColor = 'text-amber-800 dark:text-amber-200';
  if (scalar.startsWith('#')) {
    valueColor = 'italic text-slate-500 dark:text-slate-400';
  } else if (/^["']?(?:https?|tls|quic|udp|tcp):\/\//i.test(scalar)) {
    valueColor = 'text-emerald-700 dark:text-emerald-300';
  } else if (/^(?:true|false|null|[-+]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[-+]?\d+)?)$/i.test(scalar)) {
    valueColor = 'text-violet-700 dark:text-violet-300';
  }
  return (
    <>
      {match && (
        <>
          {match[1]}
          <span className={match[1] ? 'text-indigo-700 dark:text-indigo-300' : 'font-semibold text-cyan-800 dark:text-cyan-300'}>
            {match[0].slice(match[1].length)}
          </span>
        </>
      )}
      <span className={valueColor}>{value || (!match ? ' ' : '')}</span>
    </>
  );
}

function getExportAudit(config: MergeResult['configObject']) {
  const dns = config.dns as { listen: string; 'proxy-server-nameserver': string[] };
  const loopback = /^127\.0\.0\.1:\d+$/.test(dns.listen) &&
    dns['proxy-server-nameserver'].length === 1 &&
    dns['proxy-server-nameserver'][0] === `udp://${dns.listen}`;
  const providers = config['rule-providers'] as Record<string, { behavior: string }>;
  const ipKeys = new Set(Object.keys(providers).filter((key) => providers[key].behavior === 'ipcidr'));
  const rules = analyzePrependRules((config.rules as string[]).join('\n'), ipKeys);
  const noTun = !Object.hasOwn(config, 'tun');
  const noGeodata = !Object.hasOwn(config, 'geodata-mode');
  const allIpRules = rules.implicitNoResolveLineNumbers.length === 0;

  return [
    { passed: noTun, label: noTun ? '无 tun: 块（双端原生接管）' : '检测到 tun: 块' },
    { passed: noGeodata, label: noGeodata ? '无 geodata-mode（全 .mrs 轻量化）' : '检测到 geodata-mode' },
    { passed: loopback, label: loopback ? `回环 DNS ${dns.listen} 联动一致` : '回环 DNS 端口需核对' },
    { passed: allIpRules, label: allIpRules ? '全部 IP 规则携带 no-resolve' : '部分 IP 规则缺少 no-resolve' },
  ];
}

export function Module4Export({
  settings,
  mergeResult,
  onUpdateSettings,
  onExportPrefs,
  onImportPrefs,
  onResetPrefs,
  onNotify,
}: Module4ExportProps) {
  const [copied, setCopied] = useState(false);
  const [previewSearch, setPreviewSearch] = useState('');
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [showFakeIpDetail, setShowFakeIpDetail] = useState(false);
  const [narrowPanel, setNarrowPanel] = useState<'diagnostics' | 'yaml'>('diagnostics');
  const prefFileRef = useRef<HTMLInputElement | null>(null);

  const effectiveMirror = getEffectiveMirrorPrefix(settings);
  const filename = mergeResult.smartGroupCount ? 'flclash_smart.yaml' : MERGED_YAML_FILENAME;
  const exportAudit = useMemo(() => getExportAudit(mergeResult.configObject), [mergeResult.configObject]);
  const sections = useMemo(
    () => splitYamlIntoSections(mergeResult.yamlText),
    [mergeResult.yamlText]
  );

  const totalLines = useMemo(
    () => mergeResult.yamlText.split('\n').length,
    [mergeResult.yamlText]
  );
  const sizeKb = useMemo(
    () => (new Blob([mergeResult.yamlText]).size / 1024).toFixed(1),
    [mergeResult.yamlText]
  );

  const searchMatches = useMemo(() => {
    const q = previewSearch.trim().toLowerCase();
    if (!q) return [] as number[];
    const lines = mergeResult.yamlText.split('\n');
    const indices: number[] = [];
    lines.forEach((line, idx) => {
      if (line.toLowerCase().includes(q)) {
        indices.push(idx + 1); // 1-based line number
      }
    });
    return indices;
  }, [mergeResult.yamlText, previewSearch]);

  const matchedLineSet = useMemo(() => new Set(searchMatches), [searchMatches]);
  const focusedLine =
    searchMatches.length > 0
      ? searchMatches[activeMatchIdx % searchMatches.length]
      : null;

  const handleDownload = () => {
    const blob = new Blob([mergeResult.yamlText], { type: 'text/yaml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify('success', `已导出 ${filename}`);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(mergeResult.yamlText);
    } catch {
      // Fallback for file:// or non-secure context
      const ta = document.createElement('textarea');
      ta.value = mergeResult.yamlText;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      let copiedFromTextarea = false;
      try {
        ta.select();
        copiedFromTextarea = document.execCommand('copy');
      } catch {
        // The browser may also disallow the legacy clipboard API.
      } finally {
        ta.remove();
      }
      if (!copiedFromTextarea) {
        onNotify('error', '复制失败，可下载 YAML 文件');
        return;
      }
    }
    setCopied(true);
    onNotify('success', '已复制完整 YAML 到剪贴板');
    window.setTimeout(() => setCopied(false), 2000);
  };

  const toggleAllSections = (collapse: boolean) => {
    const next: Record<string, boolean> = {};
    for (const sec of sections) {
      next[sec.key] = collapse;
    }
    setCollapsedSections(next);
  };

  const jumpToMatch = (delta: number) => {
    if (searchMatches.length === 0) return;
    const nextIdx = (activeMatchIdx + delta + searchMatches.length) % searchMatches.length;
    setActiveMatchIdx(nextIdx);
    const targetLine = searchMatches[nextIdx];
    // Expand the section containing targetLine
    const owner = sections.find(
      (s) => targetLine >= s.startLine && targetLine < s.startLine + s.lines.length
    );
    if (owner && collapsedSections[owner.key]) {
      setCollapsedSections((prev) => ({ ...prev, [owner.key]: false }));
    }
    window.setTimeout(() => {
      const el = document.getElementById(`yaml-line-${targetLine}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 30);
  };

  return (
    <section className="space-y-4">
      {/* Export actions, configuration checks and client guide */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              模块四：双端参数、DNS 诊断与导出
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              {copied ? (
                <Check className="h-4 w-4 text-emerald-500" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              <span>{copied ? '已复制全部内容' : '复制全部内容'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-500/25 transition-colors cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>下载 {filename}</span>
            </button>
          </div>
        </div>

        {mergeResult.smartGroupCount > 0 && (
          <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
            <strong>FlClash · Concord</strong>　此配置含 {mergeResult.smartGroupCount} 个 Smart 组。普通 Mihomo 不支持此模式，请将「智能选择」改为「自动测速」后再导出。
          </p>
        )}
        <ul className="flex flex-wrap items-start gap-1.5" aria-label="导出合规自检">
          {exportAudit.map(({ passed, label }) => (
            <li key={label} className={'inline-flex max-w-full items-center gap-1 rounded-lg px-2 py-1 text-[11px] ' + (
              passed
                ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/12 dark:text-emerald-200'
                : 'bg-amber-50 text-amber-800 dark:bg-amber-500/12 dark:text-amber-200'
            )}>
              {passed ? <Check aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> : <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />}
              {label}
            </li>
          ))}
          {mergeResult.prunedGroupNames.length > 0 && (
            <li className="max-w-full">
              <details className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <summary className="cursor-pointer" title={mergeResult.prunedGroupNames.join('\n')}>
                  已自动裁剪 {mergeResult.prunedGroupNames.length} 个空组
                </summary>
                <p className="mt-1 max-w-56 [overflow-wrap:anywhere]">{mergeResult.prunedGroupNames.join('、')}</p>
              </details>
            </li>
          )}
        </ul>
        {mergeResult.warnings.length > 0 && (
          <ul className="space-y-1 text-xs text-amber-700 dark:text-amber-300" role="status">
            {mergeResult.warnings.map((message, index) => <li key={index}>{message}</li>)}
          </ul>
        )}
        <ClientImportTabs />
      </div>

      <div role="group" aria-label="选择导出面板" className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900 xl:hidden">
        {([
          ['diagnostics', '双端参数与诊断'],
          ['yaml', '实时 YAML 预览'],
        ] as const).map(([panel, label]) => (
          <button
            key={panel}
            type="button"
            aria-pressed={narrowPanel === panel}
            aria-controls={'export-' + panel}
            onClick={() => setNarrowPanel(panel)}
            className="cursor-pointer rounded-lg px-2 py-2 text-xs font-medium text-slate-600 aria-pressed:bg-white aria-pressed:text-slate-900 aria-pressed:shadow-xs dark:text-slate-300 dark:aria-pressed:bg-indigo-500 dark:aria-pressed:text-white"
          >
            {label}
          </button>
        ))}
      </div>

      {/* Two-Column Grid: Left Settings + Diagnostics | Right Live YAML Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left Column: Cross-Platform Settings + DNS/Hosts Diagnostics */}
        <div id="export-diagnostics" className={'min-w-0 space-y-4 xl:col-span-5 xl:block ' + (narrowPanel === 'diagnostics' ? '' : 'hidden')}>
          {/* Dual-platform universal switches */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-indigo-500" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  双端通用参数
                </h3>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400">
                <Lock className="h-3 w-3" />
                仅偏好存本地
              </span>
            </div>

            {/* .mrs Mirror Selector */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                .mrs 规则源镜像（MetaCubeX meta-rules-dat）
              </label>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 p-1">
                {(
                  [
                    ['github', 'GitHub Raw'],
                    ['jsdelivr', 'jsDelivr CDN'],
                    ['custom', '自定义前缀'],
                  ] as Array<[RuleMirrorPreset, string]>
                ).map(([preset, label]) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onUpdateSettings({ mirrorPreset: preset })}
                    className={`rounded-lg py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      settings.mirrorPreset === preset
                        ? 'bg-white dark:bg-indigo-500 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {settings.mirrorPreset === 'custom' && (
                <input
                  type="text"
                  value={settings.customMirrorPrefix}
                  onChange={(e) =>
                    onUpdateSettings({ customMirrorPrefix: e.target.value })
                  }
                  placeholder={RULE_MIRROR_URLS.github}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 font-mono text-xs"
                />
              )}
              <p className="font-mono text-[10px] text-slate-400 truncate" title={effectiveMirror}>
                示例：{effectiveMirror}/geosite/category-ai-!cn.mrs
              </p>
              <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                首次导入遇到 SERVFAIL，请先检查规则集是否已更新。若持续失败，可切换镜像后重新导出。
              </p>
            </div>

            {/* Loopback Port */}
            <div className="space-y-1.5">
              <label className="flex items-center justify-between gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <span>本机回环 DNS 监听端口（与 proxy-server-nameserver 联动）</span>
                <input
                  type="number"
                  min={1}
                  max={65535}
                  value={settings.dnsListenPort}
                  onChange={(e) =>
                    onUpdateSettings({
                      dnsListenPort: Math.max(
                        1,
                        Math.min(65535, Math.round(Number(e.target.value)) || 7874)
                      ),
                    })
                  }
                  className="w-20 shrink-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 text-right font-mono text-xs sm:w-24"
                />
              </label>
              <p className="font-mono text-[10px] text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">
                listen: 127.0.0.1:{settings.dnsListenPort} ↔ proxy-server-nameserver: udp://127.0.0.1:{settings.dnsListenPort}
              </p>
            </div>

            <fieldset className="min-w-0 space-y-2">
              <legend className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                <Shield className="h-3.5 w-3.5 text-indigo-500" />
                秋风广告过滤 · AWAvenue
              </legend>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
                {([
                  ['full', '完整版'],
                  ['ads-only', '仅广告'],
                  ['off', '关闭'],
                ] as const).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={settings.adBlockMode === mode}
                    onClick={() => onUpdateSettings({ adBlockMode: mode })}
                    className="cursor-pointer rounded-lg py-1.5 text-xs font-medium text-slate-600 hover:text-indigo-600 aria-pressed:bg-white aria-pressed:text-slate-900 aria-pressed:shadow-xs dark:text-slate-400 dark:aria-pressed:bg-indigo-500 dark:aria-pressed:text-white"
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                {settings.adBlockMode === 'off'
                  ? '不导出秋风规则集和拦截规则。'
                  : <>
                      {settings.adBlockMode === 'full'
                        ? '拦截广告、部分追踪和不受欢迎的请求。遇到误拦可切换到「仅广告」。'
                        : '仅拦截广告域名，减少误拦。'}
                      「🛑 广告拦截」默认选 REJECT，误拦时可在客户端切到 DIRECT。手写前置规则和私有网络直连优先。
                      每天通过 {settings.mirrorPreset === 'jsdelivr' ? 'jsDelivr' : 'GitHub Raw'} 更新。
                      {settings.mirrorPreset === 'custom' && '自定义镜像前缀仅用于 MetaCubeX。'}
                    </>}
              </p>
            </fieldset>

            {/* Boolean Toggles */}
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-slate-100 dark:border-slate-800/80 pt-1">
              {[
                {
                  key: 'dnsIpv6' as const,
                  title: 'dns.ipv6',
                  desc: '允许 DNS 返回 AAAA 记录。全局 ipv6 保持开启，此项仅控制 DNS 应答。',
                  value: settings.dnsIpv6,
                },
                {
                  key: 'allowLan' as const,
                  title: 'allow-lan',
                  desc: '允许局域网设备连接混合端口 7890（默认关闭）',
                  value: settings.allowLan,
                },
                {
                  key: 'enableDefaultDirectRules' as const,
                  title: '默认直连规则（私有 + 国内）',
                  desc: '自动引入 private & cn .mrs 规则直指 DIRECT，不额外建卡片',
                  value: settings.enableDefaultDirectRules,
                },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-3 py-2.5 cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-medium text-slate-800 dark:text-slate-100">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {item.desc}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={item.value}
                    onChange={(e) =>
                      onUpdateSettings({ [item.key]: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                  />
                </label>
              ))}
            </div>

            {/* Preferences Backup / Restore */}
            <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 space-y-2">
              <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                偏好配置本地记忆（仅含地区/分流/镜像等非敏感结构，严禁写入原始订阅与密码）
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={onExportPrefs}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="h-3 w-3" />
                  <span>导出偏好 JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => prefFileRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Upload className="h-3 w-3" />
                  <span>导入偏好 JSON</span>
                </button>
                <button
                  type="button"
                  onClick={onResetPrefs}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>恢复默认</span>
                </button>
                <input
                  ref={prefFileRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === 'string') onImportPrefs(reader.result);
                    };
                    reader.readAsText(file);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </div>
            </div>
          </div>

          {/* DNS & Hosts Isolation Diagnostic Panel (Read-Only Visual Audit) */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 shadow-xs space-y-4">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-emerald-500" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                DNS 与 Hosts 隔离诊断面板（只读核对）
              </h3>
            </div>

            {/* 1. nameserver-policy Per-Source Isolation */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                <span>nameserver-policy 按源隔离 DoH 映射</span>
                <span className="font-mono text-[11px] text-slate-400">
                  {mergeResult.dnsPolicyAudit.length} 组策略
                </span>
              </div>
              {mergeResult.dnsPolicyAudit.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-3 text-xs text-slate-400 text-center">
                  当前未生成专属 DoH 策略（尚无开启 DoH 提取且含专属加密 DNS 的来源）
                </div>
              ) : (
                <div className="space-y-2">
                  {mergeResult.dnsPolicyAudit.map((entry) => {
                    const colorStyle =
                      SOURCE_COLOR_STYLES[entry.sourceColor] ?? SOURCE_COLOR_STYLES.cyan;
                    return (
                      <div
                        key={entry.sourceId}
                        className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`max-w-full rounded-full border px-2 py-0.5 text-[11px] font-medium [overflow-wrap:anywhere] ${colorStyle.badge}`}
                          >
                            {entry.sourcePrefix}
                            {entry.sourceName}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400">
                            {entry.domains.length} 域名 → {entry.dohServers.length} DoH
                          </span>
                        </div>

                        <div className="space-y-1">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            专属加密 DNS
                          </div>
                          {entry.dohServers.map((doh) => (
                            <div
                              key={doh}
                              className="rounded-md bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 px-2 py-1 font-mono text-[11px] text-indigo-600 dark:text-indigo-300 break-all"
                            >
                              {doh}
                            </div>
                          ))}
                        </div>

                        <div className="space-y-1">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            严格隔离域名集
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {entry.domains.map((d) => (
                              <span
                                key={d}
                                className="max-w-full rounded bg-white dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700 px-1.5 py-0.5 font-mono text-[10px] text-slate-700 [overflow-wrap:anywhere] dark:text-slate-300"
                              >
                                {d}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 2. Merged Hosts Table */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                <span>最终合并 hosts 别名表</span>
                <span className="font-mono text-[11px] text-slate-400">
                  {mergeResult.hostAudit.length} 条
                </span>
              </div>
              {mergeResult.hostAudit.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-3 text-xs text-slate-400 text-center">
                  当前无合并的 hosts 别名映射
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-100 dark:border-slate-800">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-900/70 text-slate-500 border-b border-slate-100 dark:border-slate-800">
                        <th className="py-1.5 px-2.5 font-medium">域名 Key</th>
                        <th className="py-1.5 px-2.5 font-medium">映射目标</th>
                        <th className="py-1.5 px-2.5 font-medium">来源</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {mergeResult.hostAudit.map((row) => (
                        <tr key={row.domain}>
                          <td className="py-1.5 px-2.5 font-mono text-slate-800 dark:text-slate-200">
                            {row.domain}
                          </td>
                          <td className="py-1.5 px-2.5 font-mono text-indigo-600 dark:text-indigo-300">
                            {Array.isArray(row.value) ? row.value.join(', ') : row.value}
                          </td>
                          <td className="py-1.5 px-2.5 text-slate-500 whitespace-nowrap">
                            {row.sourceNames.join(' / ')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* 3. Fake-IP-Filter Summary */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                <span>自动放行 fake-ip-filter 统计</span>
                <button
                  type="button"
                  onClick={() => setShowFakeIpDetail((v) => !v)}
                  className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  {showFakeIpDetail ? '收起域名明细' : '查看自动提取域名'}
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-100 dark:border-slate-800 p-2">
                  <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                    {mergeResult.fakeIpAudit.nodeDomains.length}
                  </div>
                  <div className="text-[10px] text-slate-500">全部节点域名</div>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-100 dark:border-slate-800 p-2">
                  <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                    {mergeResult.fakeIpAudit.hostDomains.length}
                  </div>
                  <div className="text-[10px] text-slate-500">Hosts 域名</div>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-100 dark:border-slate-800 p-2">
                  <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                    {mergeResult.fakeIpAudit.dohHostnames.length}
                  </div>
                  <div className="text-[10px] text-slate-500">DoH 主机名</div>
                </div>
                <div className="rounded-lg bg-indigo-50/80 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/20 p-2">
                  <div className="font-mono text-sm font-semibold text-indigo-700 dark:text-indigo-300">
                    {mergeResult.fakeIpAudit.allEntries.length}
                  </div>
                  <div className="text-[10px] text-indigo-600/80 dark:text-indigo-300/80">
                    去重总条数
                  </div>
                </div>
              </div>

              {showFakeIpDetail && (
                <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 space-y-2 text-[11px]">
                  {[
                    {
                      label: '全来源节点域名（含自建节点）',
                      icon: Server,
                      items: mergeResult.fakeIpAudit.nodeDomains,
                    },
                    {
                      label: 'Hosts 相关域名',
                      icon: Globe,
                      items: mergeResult.fakeIpAudit.hostDomains,
                    },
                    {
                      label: '专属 DoH 主机名',
                      icon: Shield,
                      items: mergeResult.fakeIpAudit.dohHostnames,
                    },
                  ].map((group) => (
                    <div key={group.label}>
                      <div className="text-[10px] font-semibold text-slate-500 mb-1">
                        {group.label} ({group.items.length})
                      </div>
                      {group.items.length === 0 ? (
                        <span className="text-slate-400">无</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {group.items.map((d) => (
                            <span
                              key={d}
                              className="max-w-full rounded bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 px-1.5 py-0.5 font-mono text-[10px] text-slate-700 [overflow-wrap:anywhere] dark:text-slate-300"
                            >
                              {d}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Live Collapsible & Searchable YAML Preview */}
        <div id="export-yaml" className={'min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-[#111827] xl:col-span-7 xl:flex ' + (narrowPanel === 'yaml' ? 'flex' : 'hidden')}>
          {/* Preview Toolbar */}
          <div className="border-b border-slate-100 dark:border-slate-800 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileCode2 className="h-4 w-4 text-indigo-500" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  实时 YAML 预览
                </h3>
                <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {totalLines} 行 · {sizeKb} KB
                </span>
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => toggleAllSections(false)}
                  className="rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  全部展开
                </button>
                <button
                  type="button"
                  onClick={() => toggleAllSections(true)}
                  className="rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  全部折叠
                </button>
              </div>
            </div>

            {/* Search Inside YAML */}
            <div className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={previewSearch}
                  onChange={(e) => {
                    setPreviewSearch(e.target.value);
                    setActiveMatchIdx(0);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      jumpToMatch(e.shiftKey ? -1 : 1);
                    }
                  }}
                  placeholder="在生成的 YAML 中搜索（如 nameserver-policy、默认代理、fake-ip-filter）..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {previewSearch.trim() && (
                <div className="flex items-center gap-1 shrink-0 text-xs">
                  <span className="font-mono text-[11px] text-slate-500 px-1.5">
                    {searchMatches.length > 0
                      ? `${(activeMatchIdx % searchMatches.length) + 1}/${searchMatches.length}`
                      : '0 匹配'}
                  </span>
                  <button
                    type="button"
                    disabled={searchMatches.length === 0}
                    onClick={() => jumpToMatch(-1)}
                    className="rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    disabled={searchMatches.length === 0}
                    onClick={() => jumpToMatch(1)}
                    className="rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
                  >
                    ↓
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Collapsible YAML Code Area */}
          <div className="max-h-[760px] divide-y divide-slate-200 overflow-y-auto bg-slate-50 font-mono text-xs text-slate-900 dark:divide-slate-800/80 dark:bg-slate-950 dark:text-slate-100">
            {sections.map((section) => {
              const isCollapsed = Boolean(collapsedSections[section.key]);
              const sectionMatchCount = searchMatches.filter(
                (ln) => ln >= section.startLine && ln < section.startLine + section.lines.length
              ).length;

              return (
                <div key={section.key}>
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedSections((prev) => ({
                        ...prev,
                        [section.key]: !prev[section.key],
                      }))
                    }
                    aria-expanded={!isCollapsed}
                    className="sticky top-0 z-10 flex w-full cursor-pointer items-center justify-between gap-2 border-b border-slate-200 bg-slate-100/95 px-3 py-2 text-left text-[11px] text-slate-700 backdrop-blur hover:bg-slate-200/90 dark:border-slate-800/70 dark:bg-slate-900/95 dark:text-slate-300 dark:hover:bg-slate-800/90"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1.5 font-sans font-medium">
                      {isCollapsed ? (
                        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                      )}
                      <span>{section.title}</span>
                    </span>
                    <span className="inline-flex shrink-0 flex-wrap items-center gap-1.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      {sectionMatchCount > 0 && (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-800 dark:text-amber-300">
                          命中 {sectionMatchCount}
                        </span>
                      )}
                      <span>{section.lines.length} 行</span>
                    </span>
                  </button>

                  {!isCollapsed && (
                    <div className="overflow-x-auto py-1.5">
                      {section.lines.map((line, i) => {
                        const lineNum = section.startLine + i;
                        const isMatch = matchedLineSet.has(lineNum);
                        const isFocused = focusedLine === lineNum;
                        return (
                          <div
                            id={`yaml-line-${lineNum}`}
                            key={lineNum}
                            className={`flex w-max min-w-full whitespace-pre px-3 leading-5 ${
                              isFocused
                                ? 'bg-amber-200/80 dark:bg-amber-500/30'
                                : isMatch
                                  ? 'bg-amber-100/80 dark:bg-amber-500/15'
                                  : 'hover:bg-slate-100 dark:hover:bg-slate-900/70'
                            }`}
                          >
                            <span className="w-10 shrink-0 select-none pr-3 text-right text-slate-500 dark:text-slate-500">
                              {lineNum}
                            </span>
                            <code className="flex-1"><YamlLine line={line} /></code>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
