import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckSquare,
  Edit3,
  Filter,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  ToggleLeft,
  X,
} from 'lucide-react';
import { DEFAULT_EXCLUDE_INFO_REGEX } from '../constants/defaults';
import { compileFlexibleRegex } from '../engine/regex';
import type {
  ExportSettings,
  PoolNode,
  RegionConfig,
  SourceConfig,
  UncheckedNodeMode,
} from '../types';
import { SOURCE_COLOR_STYLES } from './sourceColors';

interface Module2NodePoolProps {
  sources: SourceConfig[];
  regions: RegionConfig[];
  poolNodes: PoolNode[];
  excludeInfoRegex: string;
  settings: ExportSettings;
  onChangeExcludeInfoRegex: (regex: string) => void;
  onToggleNode: (nodeId: string, enabled?: boolean) => void;
  onRenameNode: (nodeId: string, customName: string) => void;
  onUncheckAllInfoNodes: () => void;
  onBatchNodes: (nodeIds: string[], mode: 'enable' | 'disable' | 'invert') => void;
  onUpdateSettings: (patch: Partial<ExportSettings>) => void;
  onLoadDemo: () => void;
  onGoToSources: () => void;
  onNextStep: () => void;
}

type StatusFilter = 'all' | 'enabled' | 'disabled' | 'info';

function NodeSourceBadge({ node }: { node: PoolNode }) {
  const color = SOURCE_COLOR_STYLES[node.sourceColor] ?? SOURCE_COLOR_STYLES.cyan;
  return (
    <span className={'inline-block max-w-full rounded-full border px-2 py-0.5 text-[11px] font-medium [overflow-wrap:anywhere] ' + color.badge}>
      {node.sourcePrefix}{node.sourceName}
    </span>
  );
}

function NodeProtocolBadge({ type }: { type: string }) {
  return (
    <span className="inline-block max-w-full rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium uppercase text-slate-700 [overflow-wrap:anywhere] dark:bg-slate-800 dark:text-slate-300">
      {type}
    </span>
  );
}

function NodeRegionTags({ node, names }: { node: PoolNode; names: ReadonlyMap<string, string> }) {
  return node.matchedRegionIds.length > 0 ? (
    <div className="flex flex-wrap gap-1">
      {node.matchedRegionIds.map((id) => (
        <span key={id} className="max-w-full rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] text-slate-700 [overflow-wrap:anywhere] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
          {names.get(id) ?? id}
        </span>
      ))}
    </div>
  ) : <span className="text-[11px] text-slate-500 dark:text-slate-400">未匹配地区</span>;
}

function NodeServer({ node }: { node: PoolNode }) {
  const address = `${node.server}:${node.port}`;
  return (
    <div className="flex min-w-0 items-baseline gap-1.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
      <span title={address} className="min-w-0 [overflow-wrap:anywhere] md:max-w-56 md:truncate">{address}</span>
      <span className={'shrink-0 rounded px-1 py-0.5 font-sans text-[9px] font-medium ' + (
        node.isDomainServer
          ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
      )}>
        {node.isDomainServer ? '域名' : 'IP'}
      </span>
    </div>
  );
}

export function Module2NodePool({
  sources,
  regions,
  poolNodes,
  excludeInfoRegex,
  settings,
  onChangeExcludeInfoRegex,
  onToggleNode,
  onRenameNode,
  onUncheckAllInfoNodes,
  onBatchNodes,
  onUpdateSettings,
  onLoadDemo,
  onGoToSources,
  onNextStep,
}: Module2NodePoolProps) {
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const regexStatus = useMemo(
    () => compileFlexibleRegex(excludeInfoRegex),
    [excludeInfoRegex]
  );

  const regionNameById = useMemo(
    () => new Map(regions.map((r) => [r.id, r.baseName])),
    [regions]
  );

  const infoStats = useMemo(() => {
    let totalInfo = 0;
    let enabledInfo = 0;
    for (const node of poolNodes) {
      if (node.isInfoNode) {
        totalInfo += 1;
        if (node.enabled) enabledInfo += 1;
      }
    }
    return { totalInfo, enabledInfo };
  }, [poolNodes]);

  const filteredNodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return poolNodes.filter((node) => {
      if (sourceFilter !== 'all' && node.sourceId !== sourceFilter) return false;
      if (statusFilter === 'enabled' && !node.enabled) return false;
      if (statusFilter === 'disabled' && node.enabled) return false;
      if (statusFilter === 'info' && !node.isInfoNode) return false;
      if (q) {
        const regionLabels = node.matchedRegionIds
          .map((id) => regionNameById.get(id) ?? '')
          .join(' ')
          .toLowerCase();
        const hay =
          `${node.finalName} ${node.rawName} ${node.server} ${node.type} ${node.sourceName} ${regionLabels}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [poolNodes, sourceFilter, statusFilter, search, regionNameById]);

  const startRename = (node: PoolNode) => {
    setEditingNodeId(node.id);
    setEditingName(node.customName ?? node.finalName);
  };

  const commitRename = () => {
    if (!editingNodeId) return;
    onRenameNode(editingNodeId, editingName);
    setEditingNodeId(null);
    setEditingName('');
  };

  const renderCheckbox = (node: PoolNode) => (
    <input
      type="checkbox"
      checked={node.enabled}
      onChange={() => onToggleNode(node.id)}
      aria-label={`启用 ${node.finalName}`}
      className="h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-600"
    />
  );

  const renderName = (node: PoolNode) => (
    editingNodeId === node.id ? (
      <div className="flex min-w-0 items-center gap-1">
        <input
          type="text"
          autoFocus
          aria-label="节点名称"
          value={editingName}
          onChange={(e) => setEditingName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitRename();
            if (e.key === 'Escape') setEditingNodeId(null);
          }}
          className="min-w-0 flex-1 rounded-md border border-indigo-500 bg-white px-2 py-1 text-xs focus:outline-none dark:bg-slate-900 dark:text-white"
        />
        <button type="button" onClick={commitRename} className="shrink-0 cursor-pointer rounded-md bg-indigo-600 p-1.5 text-white hover:bg-indigo-500" title="保存">
          <Check className="h-3.5 w-3.5" />
        </button>
        <button type="button" onClick={() => setEditingNodeId(null)} className="shrink-0 cursor-pointer rounded-md border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800" title="取消">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    ) : (
      <div className="flex min-w-0 items-start gap-1.5">
        <div className="min-w-0 flex-1 leading-relaxed">
          <span
            onDoubleClick={() => startRename(node)}
            title="双击可重命名"
            className={'font-medium [overflow-wrap:anywhere] ' + (
              node.enabled ? 'text-slate-900 dark:text-slate-100' : 'text-slate-500 line-through dark:text-slate-400'
            )}
          >
            {node.finalName}
          </span>
          {node.isInfoNode && (
            <span className="ml-1.5 inline-block whitespace-nowrap rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
              疑似信息
            </span>
          )}
          {node.customName && (
            <button
              type="button"
              onClick={() => onRenameNode(node.id, '')}
              title="恢复自动前缀名"
              className="ml-1.5 inline-flex cursor-pointer items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 hover:text-indigo-600 dark:bg-slate-800 dark:text-slate-300"
            >
              <RotateCcw className="h-2.5 w-2.5" /> 还原
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => startRename(node)}
          title="重命名节点"
          aria-label={`重命名 ${node.finalName}`}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-[11px] text-slate-700 transition-all hover:text-indigo-600 focus:opacity-100 dark:bg-slate-800 dark:text-slate-200 dark:hover:text-indigo-300 md:bg-transparent md:p-1 md:opacity-40 md:group-hover:opacity-100 dark:md:bg-transparent"
        >
          <Edit3 className="h-3.5 w-3.5" />
          <span className="md:hidden">重命名</span>
        </button>
      </div>
    )
  );

  if (poolNodes.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] p-6 sm:p-12 text-center space-y-3">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400">
          <Filter className="h-6 w-6" />
        </div>
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
          节点池暂为空
        </h3>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          请先在「模块一：多源导入」中上传或粘贴订阅 YAML，或者点击下方按钮一键载入脱敏演示数据。
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          <button
            type="button"
            onClick={onLoadDemo}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs font-medium text-white cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>一键载入演示数据</span>
          </button>
          <button
            type="button"
            onClick={onGoToSources}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <span>返回导入页面</span>
          </button>
        </div>
      </div>
    );
  }

  const filteredIds = filteredNodes.map((n) => n.id);

  return (
    <section className="space-y-4">
      {/* Info-Node Exclusion Bar */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              模块二：可视化节点池与手动筛选
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              已自动避免叠加重复前缀并全局去重（重名自动追加 <code className="font-mono">#2</code>
              ）；支持单节点微调与行内重命名。
            </p>
          </div>
          <button
            type="button"
            onClick={onNextStep}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-xs font-medium text-white transition-colors cursor-pointer"
          >
            <span>下一步：地区与策略组</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-1">
          {/* Editable Info-node Regex */}
          <div className="lg:col-span-7">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              <label htmlFor="info-node-regex">疑似信息节点排除正则（支持 (?i) 标志）</label>
              {excludeInfoRegex !== DEFAULT_EXCLUDE_INFO_REGEX && (
                <button
                  type="button"
                  onClick={() => onChangeExcludeInfoRegex(DEFAULT_EXCLUDE_INFO_REGEX)}
                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-indigo-700 hover:underline dark:text-indigo-300"
                >
                  <RotateCcw className="h-3 w-3" /> 恢复默认正则
                </button>
              )}
            </div>
            <input
              id="info-node-regex"
              type="text"
              value={excludeInfoRegex}
              onChange={(e) => onChangeExcludeInfoRegex(e.target.value)}
              spellCheck={false}
              aria-invalid={Boolean(regexStatus.error)}
              aria-describedby="info-node-regex-status"
              className={`w-full rounded-lg border px-3 py-1.5 font-mono text-xs bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 ${
                regexStatus.error
                  ? 'border-rose-400 focus:ring-rose-500/20'
                  : 'border-slate-200 dark:border-slate-700 focus:border-indigo-500 focus:ring-indigo-500/20'
              }`}
            />
            <div id="info-node-regex-status" className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
              {regexStatus.error ? (
                <span className="break-all font-mono text-rose-600 dark:text-rose-300">
                  正则错误：{regexStatus.error}
                </span>
              ) : (
                <>
                  <span className="text-slate-500 dark:text-slate-400">
                    当前命中 {infoStats.totalInfo} 个疑似信息节点 · 已排除 {infoStats.totalInfo - infoStats.enabledInfo} 个
                  </span>
                  {infoStats.totalInfo > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter('info');
                        setSourceFilter('all');
                        setSearch('');
                      }}
                      className="cursor-pointer font-medium text-indigo-700 hover:underline dark:text-indigo-300"
                    >
                      查看疑似信息节点
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* One-click uncheck + Behavior Controls */}
          <div className="lg:col-span-5 flex flex-wrap items-end gap-2">
            <button
              type="button"
              onClick={onUncheckAllInfoNodes}
              disabled={infoStats.enabledInfo === 0}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                infoStats.enabledInfo > 0
                  ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-xs cursor-pointer'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>
                {infoStats.enabledInfo > 0
                  ? `取消勾选所有信息节点 (${infoStats.enabledInfo})`
                  : infoStats.totalInfo > 0
                    ? `信息节点已全部排除 (${infoStats.totalInfo})`
                    : '未检测到信息节点'}
              </span>
            </button>

            <select
              aria-label="未勾选节点处理方式"
              value={settings.uncheckedNodeMode}
              onChange={(e) =>
                onUpdateSettings({
                  uncheckedNodeMode: e.target.value as UncheckedNodeMode,
                })
              }
              className="max-w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-300 focus:border-indigo-500 focus:outline-none"
            >
              <option value="omit">未勾选节点：不写入最终 YAML</option>
              <option value="keep-unreferenced">未勾选节点：保留在 proxies 但不入策略组</option>
            </select>

            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer py-1">
              <input
                type="checkbox"
                checked={settings.autoExcludeInfoOnImport}
                onChange={(e) =>
                  onUpdateSettings({ autoExcludeInfoOnImport: e.target.checked })
                }
                className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
              />
              <span>导入时自动排除信息节点</span>
            </label>
          </div>
        </div>
      </div>

      {/* Filters & Batch Operations */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-xs overflow-hidden">
        <div className="border-b border-slate-100 dark:border-slate-800 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Search Box */}
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索节点名、服务器、协议或地区..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-8 pr-8 py-1.5 text-xs text-slate-900 dark:text-white focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Status Filter Pills */}
            <div className="flex flex-wrap items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-0.5 text-xs">
              {(
                [
                  ['all', `全部 (${poolNodes.length})`],
                  ['enabled', `已启用 (${poolNodes.filter((n) => n.enabled).length})`],
                  ['disabled', `已排除 (${poolNodes.filter((n) => !n.enabled).length})`],
                  ['info', `疑似信息 (${infoStats.totalInfo})`],
                ] as Array<[StatusFilter, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  aria-pressed={statusFilter === key}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                    statusFilter === key
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Source Filter Pills + Batch Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSourceFilter('all')}
                className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  sourceFilter === 'all'
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-indigo-500 dark:bg-indigo-500'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                全部来源
              </button>
              {sources.map((src) => {
                const count = poolNodes.filter((n) => n.sourceId === src.id).length;
                const enabledCount = poolNodes.filter(
                  (n) => n.sourceId === src.id && n.enabled
                ).length;
                const active = sourceFilter === src.id;
                const colorStyle = SOURCE_COLOR_STYLES[src.color] ?? SOURCE_COLOR_STYLES.cyan;
                return (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => setSourceFilter(active ? 'all' : src.id)}
                  className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white dark:border-indigo-500 dark:bg-indigo-500'
                        : `${colorStyle.badge} hover:opacity-90`
                    }`}
                  >
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      {src.prefix}
                      {src.name}
                    </span>
                    <span className="font-mono text-[10px] opacity-80">
                      {enabledCount}/{count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-slate-400 text-[11px] mr-1">
                {sourceFilter === 'all'
                  ? `当前视图 (${filteredNodes.length}):`
                  : `按来源「${sources.find((s) => s.id === sourceFilter)?.name ?? sourceFilter}」(${filteredNodes.length}):`}
              </span>
              <button
                type="button"
                onClick={() => onBatchNodes(filteredIds, 'enable')}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <CheckSquare className="h-3 w-3" />
                <span>全选</span>
              </button>
              <button
                type="button"
                onClick={() => onBatchNodes(filteredIds, 'disable')}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Square className="h-3 w-3" />
                <span>全不选</span>
              </button>
              <button
                type="button"
                onClick={() => onBatchNodes(filteredIds, 'invert')}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ToggleLeft className="h-3 w-3" />
                <span>反选</span>
              </button>
            </div>
          </div>
        </div>

        <div className="hidden max-h-[620px] overflow-auto md:block">
          <table className="w-full min-w-[710px] table-fixed border-separate border-spacing-0 text-left">
            <thead className="sticky top-0 z-10">
              <tr className="bg-slate-100 text-[11px] font-semibold text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                <th scope="col" className="w-12 py-2.5 pl-4 pr-2">启用</th>
                <th scope="col" className="w-[28%] px-3 py-2.5">最终节点名（含前缀）</th>
                <th scope="col" className="w-[15%] px-3 py-2.5">来源</th>
                <th scope="col" className="w-[10%] px-3 py-2.5">协议</th>
                <th scope="col" className="w-[24%] px-3 py-2.5">服务器地址</th>
                <th scope="col" className="py-2.5 pl-3 pr-4">命中地区</th>
              </tr>
            </thead>
            <tbody className="text-xs">
              {filteredNodes.map((node) => (
                <tr
                  key={node.id}
                  className={'group transition-colors ' + (
                    node.enabled
                      ? 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                      : 'bg-slate-50/60 dark:bg-slate-900/40'
                  )}
                >
                  <td className="border-b border-slate-100 py-2.5 pl-4 pr-2 dark:border-slate-800">{renderCheckbox(node)}</td>
                  <td className="border-b border-slate-100 px-3 py-2.5 dark:border-slate-800">{renderName(node)}</td>
                  <td className="border-b border-slate-100 px-3 py-2.5 dark:border-slate-800"><NodeSourceBadge node={node} /></td>
                  <td className="border-b border-slate-100 px-3 py-2.5 dark:border-slate-800"><NodeProtocolBadge type={node.type} /></td>
                  <td className="border-b border-slate-100 px-3 py-2.5 dark:border-slate-800"><NodeServer node={node} /></td>
                  <td className="border-b border-slate-100 py-2.5 pl-3 pr-4 dark:border-slate-800"><NodeRegionTags node={node} names={regionNameById} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filteredNodes.length > 0 && (
          <ul className="space-y-2 p-2.5 md:hidden" aria-label="节点卡片列表">
            {filteredNodes.map((node) => (
              <li
                key={node.id}
                className={'grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2 rounded-xl border border-slate-200/80 p-2.5 dark:border-slate-800 ' + (
                  node.enabled ? 'bg-white dark:bg-[#111827]' : 'bg-slate-50/80 dark:bg-slate-900/50'
                )}
              >
                <div className="pt-1">{renderCheckbox(node)}</div>
                <div className="min-w-0 space-y-1.5 text-sm">
                  {renderName(node)}
                  <div className="flex flex-wrap items-center gap-1">
                    <NodeSourceBadge node={node} />
                    <NodeProtocolBadge type={node.type} />
                    <NodeRegionTags node={node} names={regionNameById} />
                  </div>
                  <NodeServer node={node} />
                </div>
              </li>
            ))}
          </ul>
        )}

        {filteredNodes.length === 0 && (
          <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">没有符合当前筛选条件的节点</p>
        )}
      </div>
    </section>
  );
}
