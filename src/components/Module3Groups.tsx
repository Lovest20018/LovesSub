import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Pencil,
  Globe,
  GripVertical,
  Layers,
  Plus,
  RotateCcw,
  Route,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import {
  ALL_NODES_GROUP_NAME,
  DEFAULT_TEST_URL,
  MAIN_GROUP_NAME,
  REGION_QUICK_TEMPLATES,
  ROUTING_GROUP_QUICK_TEMPLATES,
} from '../constants/defaults';
import { getDefaultMainGroupCandidates } from '../engine/mergeEngine';
import { getRegionGroupName, getSourceGroupName } from '../engine/nodePool';
import type {
  CandidateRef,
  ExportSettings,
  MergeResult,
  PoolNode,
  RegionConfig,
  RegionMode,
  ResolvedRegionGroup,
  RoutingGroupConfig,
  RoutingGroupId,
  SourceConfig,
} from '../types';
import { SOURCE_COLOR_STYLES } from './sourceColors';
import { GROUP_RULES_HINT, ROUTING_PLACEMENT_LABELS, RoutingGroupEditor } from './RoutingGroupEditor';

interface Module3GroupsProps {
  sources: SourceConfig[];
  poolNodes: PoolNode[];
  regions: RegionConfig[];
  mainGroupCandidates: CandidateRef[] | null;
  routingGroups: RoutingGroupConfig[];
  customRulesText: string;
  settings: ExportSettings;
  mergeResult: MergeResult;
  onAddRegion: (region: RegionConfig) => void;
  onUpdateRegion: (regionId: string, patch: Partial<RegionConfig>) => void;
  onDeleteRegion: (regionId: string) => void;
  onUpdateSource: (sourceId: string, patch: Partial<SourceConfig>) => void;
  onUpdateSettings: (patch: Partial<ExportSettings>) => void;
  onSetMainGroupCandidates: (candidates: CandidateRef[] | null) => void;
  onAddRoutingGroup: (group: RoutingGroupConfig) => void;
  onUpdateRoutingGroup: (groupId: RoutingGroupId, patch: Partial<RoutingGroupConfig>) => void;
  onDeleteRoutingGroup: (groupId: RoutingGroupId) => void;
  onChangeCustomRules: (text: string) => void;
  onNextStep: () => void;
}

type SubPanel = 'regions' | 'sources' | 'routing';

const MODE_OPTIONS: Array<{ value: RegionMode; label: string; short: string }> = [
  { value: 'url-test', label: '自动测速 (url-test)', short: '自动测速' },
  { value: 'smart', label: '智能选择（FlClash · Concord Smart）', short: '智能选择' },
  { value: 'fallback', label: '故障转移 (fallback)', short: '故障转移' },
  { value: 'select', label: '手动选择 (select)', short: '手动选择' },
];

function SourceScope({
  resolved, sources, onUpdate, onApplyAll,
}: {
  resolved: ResolvedRegionGroup;
  sources: SourceConfig[];
  onUpdate: (patch: Partial<RegionConfig>) => void;
  onApplyAll: () => void;
}) {
  const { config, groupName, primarySourceId, primaryNodes, backupNodes, matchedNodes } = resolved;
  const pooled = config.primarySourceId === null;
  const missing = config.primarySourceId && !sources.some((source) => source.id === config.primarySourceId);
  const counts = new Map<string, number>();
  for (const node of matchedNodes) counts.set(node.sourceId, (counts.get(node.sourceId) ?? 0) + 1);
  const first = sources.find((source) => source.id === matchedNodes[0]?.sourceId);

  return (
    <div className="space-y-2 rounded-xl bg-slate-50 px-3 py-2.5 text-xs dark:bg-slate-900/70">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={'primary-' + config.id} className="font-medium text-slate-700 dark:text-slate-200">
          主力来源
        </label>
        <button
          type="button"
          onClick={onApplyAll}
          disabled={Boolean(missing)}
          title="仅同步主力来源和备用方式，不修改各地区的策略模式"
          className="cursor-pointer text-[11px] text-indigo-700 hover:underline disabled:opacity-40 dark:text-indigo-300"
        >
          同步来源设置到所有地区
        </button>
      </div>
      <select
        id={'primary-' + config.id}
        value={pooled ? '*' : config.primarySourceId ?? ''}
        onChange={(event) => {
          const id = event.target.value;
          onUpdate({ primarySourceId: id === '*' ? null : id || undefined });
        }}
        className="block w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      >
        <option value="">首个有节点的来源{first ? ' · ' + getSourceGroupName(first) : ''}</option>
        {missing && <option value={config.primarySourceId ?? ''}>原来源已删除，请重新选择</option>}
        {sources.map((source) => (
          <option key={source.id} value={source.id}>{getSourceGroupName(source)}（{counts.get(source.id) ?? 0}）</option>
        ))}
        <option value="*">全部来源一起{config.mode === 'smart' ? '智能选择' : config.mode === 'url-test' ? '测速' : '故障转移'}</option>
      </select>
      {!pooled && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-[11px] text-slate-600 dark:text-slate-300">主力 {primaryNodes.length} · 备用 {backupNodes.length}</span>
            <div role="group" aria-label={groupName + '备用方式'} className="inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-slate-700">
              {(['手动切备用', '自动兜底'] as const).map((label, index) => (
                <button
                  type="button"
                  key={label}
                  aria-pressed={Boolean(config.autoBackup) === (index === 1)}
                  onClick={() => onUpdate({ autoBackup: index === 1 })}
                  className="cursor-pointer rounded-md px-2 py-1 text-[11px] text-slate-600 aria-pressed:bg-indigo-600 aria-pressed:text-white dark:text-slate-300"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {primarySourceId && !primaryNodes.length && (
            <p className="text-[11px] text-amber-700 dark:text-amber-300" role="status">
              主力来源在本地区没有可用节点。
              {backupNodes.length > 0 && (config.autoBackup ? '将直接使用备用。' : '默认 REJECT，需手动选择备用。')}
            </p>
          )}
          <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            {config.autoBackup
              ? '同地区主力全部不可用时按顺序切到备用。客户端也会检查备用节点的可用性。'
              : '地区组只检测主力。需要备用时，在默认代理或相关分流组中选「🛟 手动备用」，再挑选节点。'}
          </p>
        </>
      )}
    </div>
  );
}

interface CandidateMeta {
  label: string;
  active: boolean;
  reason?: string;
}

interface CandidateListProps {
  candidates: CandidateRef[];
  getMeta: (ref: CandidateRef) => CandidateMeta;
  defaultName?: string;
  compact?: boolean;
  onChange: (candidates: CandidateRef[]) => void;
}

function CandidateList({ candidates, getMeta, defaultName, compact = false, onChange }: CandidateListProps) {
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const clearDrag = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };
  const move = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || toIndex < 0 || toIndex >= candidates.length) return;
    const next = [...candidates];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    onChange(next);
  };

  return (
    <ul className={compact ? 'flex flex-wrap gap-1.5' : 'space-y-1.5'} aria-label="候选策略顺序">
      {candidates.map((ref, index) => {
        const { label, active, reason } = getMeta(ref);
        const isDefault = active && label === defaultName;
        const showInsertion = draggedIndex !== null && draggedIndex !== index && dragOverIndex === index;
        return (
          <li
            key={ref}
            draggable
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData('text/plain', '');
              setDraggedIndex(index);
            }}
            onDragOver={(event) => {
              if (draggedIndex === null) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = 'move';
              setDragOverIndex(index);
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                setDragOverIndex((current) => current === index ? null : current);
              }
            }}
            onDrop={(event) => {
              if (draggedIndex === null) return;
              event.preventDefault();
              move(draggedIndex, index);
              clearDrag();
            }}
            onDragEnd={clearDrag}
            title={reason}
            className={
              'relative flex min-w-0 max-w-full cursor-grab items-center justify-between gap-1.5 rounded-lg border text-xs active:cursor-grabbing ' +
              (compact ? 'px-1.5 py-1 ' : 'px-2.5 py-1.5 ') +
              (draggedIndex === index ? 'scale-[0.98] opacity-45 ' : '') +
              (isDefault
                ? 'border-indigo-200 bg-indigo-50/80 dark:border-indigo-500/40 dark:bg-indigo-500/10'
                : active
                  ? 'border-slate-200/80 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/60'
                  : 'border-dashed border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400')
            }
          >
            {showInsertion && (
              <span
                aria-hidden="true"
                className={'pointer-events-none absolute inset-x-0 z-10 h-0.5 rounded-full bg-blue-500 dark:bg-blue-400 ' + (
                  index < draggedIndex ? '-top-1' : '-bottom-1'
                )}
              />
            )}
            <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <GripVertical className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className={'min-w-0 font-medium [overflow-wrap:anywhere] ' + (active ? 'text-slate-800 dark:text-slate-100' : 'line-through')}>
                {label}
              </span>
              {isDefault && (
                <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[9px] font-medium text-white">默认</span>
              )}
              {reason && !compact && (
                <span className="text-[10px] text-amber-700 dark:text-amber-300">{reason}</span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-0.5">
              <button type="button" disabled={index === 0} onClick={() => move(index, index - 1)} aria-label={`上移 ${label}`} className="cursor-pointer rounded p-1 text-slate-500 hover:text-slate-900 disabled:cursor-default disabled:opacity-25 dark:hover:text-white">
                <ArrowUp className="h-3 w-3" />
              </button>
              <button type="button" disabled={index === candidates.length - 1} onClick={() => move(index, index + 1)} aria-label={`下移 ${label}`} className="cursor-pointer rounded p-1 text-slate-500 hover:text-slate-900 disabled:cursor-default disabled:opacity-25 dark:hover:text-white">
                <ArrowDown className="h-3 w-3" />
              </button>
              <button type="button" onClick={() => onChange(candidates.filter((_, itemIndex) => itemIndex !== index))} aria-label={`移除 ${label}`} className="cursor-pointer rounded p-1 text-slate-500 hover:text-rose-500">
                <X className="h-3 w-3" />
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function Module3Groups({
  sources,
  poolNodes,
  regions,
  mainGroupCandidates,
  routingGroups,
  customRulesText,
  settings,
  mergeResult,
  onAddRegion,
  onUpdateRegion,
  onDeleteRegion,
  onUpdateSource,
  onUpdateSettings,
  onSetMainGroupCandidates,
  onAddRoutingGroup,
  onUpdateRoutingGroup,
  onDeleteRoutingGroup,
  onChangeCustomRules,
  onNextStep,
}: Module3GroupsProps) {
  const [subPanel, setSubPanel] = useState<SubPanel>('regions');
  const [expandedRegionIds, setExpandedRegionIds] = useState<Record<string, boolean>>({});
  const [expandedRegionParamIds, setExpandedRegionParamIds] = useState<Record<string, boolean>>({});
  const [expandedSourceIds, setExpandedSourceIds] = useState<Record<string, boolean>>({});
  const [manualSearchByRegion, setManualSearchByRegion] = useState<Record<string, string>>({});

  // Custom region form
  const [showAddRegion, setShowAddRegion] = useState(false);
  const [newRegionName, setNewRegionName] = useState('');
  const [newRegionRegex, setNewRegionRegex] = useState('');

  const [showAddRouting, setShowAddRouting] = useState(false);
  const [editingRoutingId, setEditingRoutingId] = useState<string | null>(null);

  const enabledNodes = useMemo(() => poolNodes.filter((n) => n.enabled), [poolNodes]);

  const resolvedRegionById = useMemo(
    () => new Map(mergeResult.resolvedRegions.map((r) => [r.config.id, r])),
    [mergeResult.resolvedRegions]
  );

  const resolvedRoutingById = useMemo(
    () => new Map(mergeResult.resolvedRoutingGroups.map((r) => [r.id, r])),
    [mergeResult.resolvedRoutingGroups]
  );

  const effectiveMainRefs = useMemo(
    () => mainGroupCandidates ?? getDefaultMainGroupCandidates(regions),
    [mainGroupCandidates, regions]
  );

  // Reusable candidate label lookup
  const getCandidateMeta = (ref: CandidateRef) => {
    if (ref === 'builtin:main') return { label: MAIN_GROUP_NAME, active: true, reason: undefined };
    if (ref === 'builtin:direct') return { label: 'DIRECT', active: true, reason: undefined };
    if (ref === 'builtin:reject') return { label: 'REJECT', active: true, reason: undefined };
    if (ref === 'builtin:all') {
      return {
        label: ALL_NODES_GROUP_NAME,
        active: mergeResult.allNodesGroupEmitted,
        reason: mergeResult.allNodesGroupEmitted ? undefined : '未开启或无节点（自动裁剪）',
      };
    }
    if (ref.startsWith('region:')) {
      const id = ref.slice('region:'.length);
      const found = resolvedRegionById.get(id);
      if (!found) return { label: id, active: false, reason: '已删除' };
      return {
        label: found.groupName,
        active: found.emitted,
        reason: !found.config.enabled
          ? '已关闭'
          : found.matchedNodes.length === 0
            ? '0 节点（自动裁剪）'
            : undefined,
      };
    }
    if (ref.startsWith('source:')) {
      const id = ref.slice('source:'.length);
      const found = mergeResult.resolvedSources.find((s) => s.config.id === id);
      if (!found) return { label: id, active: false, reason: '已删除' };
      return {
        label: found.groupName,
        active: found.emitted,
        reason: !found.config.generateGroup
          ? '未开启来源组'
          : found.nodes.length === 0
            ? '0 节点（自动裁剪）'
            : undefined,
      };
    }
    if (ref.startsWith('node:')) {
      const name = ref.slice('node:'.length);
      const active = enabledNodes.some((n) => n.finalName === name);
      return {
        label: name,
        active,
        reason: active ? undefined : '节点未启用（自动裁剪）',
      };
    }
    return { label: ref, active: false, reason: '未知项' };
  };

  const handleQuickAddTemplate = (tpl: { id: string; baseName: string; regex: string }) => {
    const existing = regions.some((r) => r.id === tpl.id);
    const id = existing ? `${tpl.id}_${Date.now().toString(36)}` : tpl.id;
    onAddRegion({
      id,
      baseName: tpl.baseName,
      customName: '',
      autoSuffix: false,
      enabled: true,
      mode: 'select',
      testUrl: DEFAULT_TEST_URL,
      interval: 300,
      tolerance: 50,
      lazy: true,
      matchMode: 'regex',
      regex: tpl.regex,
      excludedNodeIds: [],
      manualNodeIds: [],
    });
  };

  const handleCustomRegionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRegionName.trim()) return;
    onAddRegion({
      id: `reg_${Date.now().toString(36)}`,
      baseName: newRegionName.trim(),
      customName: '',
      autoSuffix: false,
      enabled: true,
      mode: 'select',
      testUrl: DEFAULT_TEST_URL,
      interval: 300,
      tolerance: 50,
      lazy: true,
      matchMode: 'regex',
      regex: newRegionRegex.trim(),
      excludedNodeIds: [],
      manualNodeIds: [],
    });
    setNewRegionName('');
    setNewRegionRegex('');
    setShowAddRegion(false);
  };

  const renderCandidateSelect = (
    existing: CandidateRef[],
    includeMain: boolean,
    onAdd: (ref: CandidateRef) => void
  ) => {
    const existingSet = new Set(existing);
    return (
      <select
        value=""
        aria-label="添加候选项"
        onChange={(e) => {
          if (e.target.value) {
            onAdd(e.target.value);
          }
        }}
        className="w-full min-w-0 max-w-full rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-300 hover:border-indigo-400 focus:border-indigo-500 focus:outline-none cursor-pointer"
      >
        <option value="">+ 添加候选项</option>
        <optgroup label="地区分组">
          {regions
            .filter((r) => !existingSet.has(`region:${r.id}`))
            .map((r) => (
              <option key={r.id} value={`region:${r.id}`}>
                {getRegionGroupName(r)}
              </option>
            ))}
        </optgroup>
        <optgroup label="来源分组">
          {sources
            .filter((s) => !existingSet.has(`source:${s.id}`))
            .map((s) => (
              <option key={s.id} value={`source:${s.id}`}>
                {getSourceGroupName(s)}
              </option>
            ))}
        </optgroup>
        <optgroup label="内置策略">
          {includeMain && !existingSet.has('builtin:main') && (
            <option value="builtin:main">{MAIN_GROUP_NAME}</option>
          )}
          {!existingSet.has('builtin:all') && (
            <option value="builtin:all">{ALL_NODES_GROUP_NAME}</option>
          )}
          {!existingSet.has('builtin:direct') && <option value="builtin:direct">DIRECT</option>}
          {!existingSet.has('builtin:reject') && <option value="builtin:reject">REJECT</option>}
        </optgroup>
        {enabledNodes.length > 0 && (
          <optgroup label="单个具体节点">
            {enabledNodes
              .filter((n) => !existingSet.has(`node:${n.finalName}`))
              .map((n) => (
                <option key={n.id} value={`node:${n.finalName}`}>
                  {n.finalName}
                </option>
              ))}
          </optgroup>
        )}
      </select>
    );
  };

  return (
    <section className="space-y-4">
      {/* Header + Sub-panel Switcher */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              模块三：地区分组与策略组编排
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              所见即所得，实时显示各分组命中的具体节点；0 节点的空分组会在导出时自动裁剪并同步清理上层引用。
            </p>
          </div>
          <button
            type="button"
            onClick={onNextStep}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-xs font-medium text-white transition-colors cursor-pointer"
          >
            <span>下一步：诊断与导出</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              {
                id: 'regions' as SubPanel,
                label: '3.1 地区分组管理',
                badge: `${mergeResult.resolvedRegions.filter((r) => r.emitted).length}/${regions.length}`,
                icon: Globe,
              },
              {
                id: 'sources' as SubPanel,
                label: '3.2 来源分组管理',
                badge: `${mergeResult.resolvedSources.filter((s) => s.emitted).length + (mergeResult.allNodesGroupEmitted ? 1 : 0)}`,
                icon: Layers,
              },
              {
                id: 'routing' as SubPanel,
                label: '3.3 国外分流与前置规则',
                badge: `${routingGroups.filter((g) => g.enabled).length}/${routingGroups.length}`,
                icon: Route,
              },
            ]
          ).map((item) => {
            const Icon = item.icon;
            const active = subPanel === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubPanel(item.id)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition-all cursor-pointer ${
                  active
                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
                <span className="rounded-full bg-white/80 dark:bg-slate-900/80 px-1.5 py-0.5 font-mono text-[10px]">
                  {item.badge}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ================= 3.1 REGION GROUPS ================= */}
      {subPanel === 'regions' && (
        <div className="space-y-4">
          {/* Quick Templates + Add Custom Region */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#111827] p-3.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
                快速添加常用地区：
              </span>
              {REGION_QUICK_TEMPLATES.map((tpl) => {
                const exists = regions.some((r) => r.baseName === tpl.baseName);
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    disabled={exists}
                    onClick={() => handleQuickAddTemplate(tpl)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                      exists
                        ? 'border-slate-100 dark:border-slate-800 text-slate-400 cursor-not-allowed'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-300 cursor-pointer'
                    }`}
                  >
                    <Plus className="h-3 w-3" />
                    <span>{tpl.baseName}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setShowAddRegion((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-3 py-1.5 text-xs font-medium hover:opacity-90 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>自定义地区</span>
            </button>
          </div>

          {showAddRegion && (
            <form
              onSubmit={handleCustomRegionSubmit}
              className="rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/50 dark:bg-indigo-950/20 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
            >
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  地区名称（建议含国旗 Emoji）
                </label>
                <input
                  type="text"
                  required
                  placeholder="例如：🇫🇷 法国"
                  value={newRegionName}
                  onChange={(e) => setNewRegionName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  匹配正则
                </label>
                <input
                  type="text"
                  placeholder="例如：(?i)法国|FR|France|Paris"
                  value={newRegionRegex}
                  onChange={(e) => setNewRegionRegex(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-mono text-xs"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="flex-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 py-1.5 text-xs font-medium text-white cursor-pointer"
                >
                  添加地区组
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddRegion(false)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  取消
                </button>
              </div>
            </form>
          )}

          {/* Region Cards */}
          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
            {regions.map((region) => {
              const resolved = resolvedRegionById.get(region.id);
              const groupName = resolved?.groupName ?? getRegionGroupName(region);
              const matchedNodes = resolved?.matchedNodes ?? [];
              const regexMatchedNodes = resolved?.regexMatchedNodes ?? [];
              const isExpanded = Boolean(expandedRegionIds[region.id]);
              const parametersOpen = Boolean(expandedRegionParamIds[region.id]);
              const parametersId = `region-parameters-${region.id}`;
              const nodesId = `region-nodes-${region.id}`;
              const regexMode = region.matchMode === 'regex';
              const excludedSet = new Set(region.excludedNodeIds);
              const manualSet = new Set(region.manualNodeIds);
              const manualQuery = (manualSearchByRegion[region.id] ?? '').trim().toLowerCase();
              const listedNodes = regexMode ? regexMatchedNodes : enabledNodes.filter((node) =>
                !manualQuery || node.finalName.toLowerCase().includes(manualQuery) || node.server.toLowerCase().includes(manualQuery)
              );
              const usesSpeedtest = region.mode !== 'select';
              const usesTolerance = region.mode === 'url-test' || region.mode === 'smart';
              const testLabel = region.testUrl.trim() && region.testUrl.trim() !== DEFAULT_TEST_URL
                ? '自定义测速' : '204 测速';
              const parameterSummary = usesSpeedtest
                ? [
                    testLabel,
                    `${region.interval}s`,
                    usesTolerance ? `容差 ${region.tolerance}ms` : '',
                    region.lazy ? 'lazy' : '',
                    region.autoSuffix ? '自动后缀' : '',
                  ].filter(Boolean).join(' · ')
                : (region.autoSuffix ? '名称 · 自动后缀' : '名称与模式后缀');

              return (
                <div
                  key={region.id}
                  className={`min-w-0 rounded-2xl border bg-white dark:bg-[#111827] shadow-xs transition-all ${
                    !region.enabled
                      ? 'border-slate-200/60 dark:border-slate-800/60 opacity-65'
                      : 'border-slate-200/80 dark:border-slate-800'
                  }`}
                >
                  {/* Card Top Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800/80 px-4 py-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={region.enabled}
                        onChange={(e) =>
                          onUpdateRegion(region.id, { enabled: e.target.checked })
                        }
                        aria-label={`启用 ${region.baseName}`}
                        className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-slate-900 [overflow-wrap:anywhere] dark:text-white">
                            {groupName}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-medium ${
                              matchedNodes.length > 0 && region.enabled
                                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {matchedNodes.length > 0
                              ? `命中 ${matchedNodes.length} 节点`
                              : '0 节点（自动裁剪）'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteRegion(region.id)}
                      title="删除地区组"
                      aria-label={`删除 ${groupName}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="space-y-2.5 px-4 py-3">
                    <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100/80 p-1 sm:grid-cols-4 dark:bg-slate-900/80" role="group" aria-label="策略模式">
                      {MODE_OPTIONS.map((mode) => (
                        <button
                          key={mode.value}
                          type="button"
                          title={mode.label}
                          aria-pressed={region.mode === mode.value}
                          onClick={() => onUpdateRegion(region.id, { mode: mode.value })}
                          className="cursor-pointer rounded-lg px-1.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:text-slate-900 aria-pressed:bg-white aria-pressed:text-slate-900 aria-pressed:shadow-xs dark:text-slate-400 dark:hover:text-white dark:aria-pressed:bg-indigo-500 dark:aria-pressed:text-white"
                        >
                          {mode.short}
                          {mode.value === 'smart' && <span className="block text-[10px] leading-tight text-indigo-600 dark:text-indigo-200">FlClash · Concord</span>}
                        </button>
                      ))}
                    </div>

                    {region.mode === 'smart' && (
                      <p className="rounded-lg bg-indigo-50 px-3 py-2 text-xs leading-relaxed text-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-200">
                        <strong>FlClash 智能选择（Concord Smart）</strong> 综合测速与实际连接表现选点，按站点记忆 TCP 出口。普通 Mihomo 请选「自动测速」。
                      </p>
                    )}
                    {usesSpeedtest && resolved && (
                      <SourceScope
                        resolved={resolved}
                        sources={sources}
                        onUpdate={(patch) => onUpdateRegion(region.id, patch)}
                        onApplyAll={() => {
                          for (const other of regions) {
                            if (other.id !== region.id) onUpdateRegion(other.id, {
                              primarySourceId: region.primarySourceId,
                              autoBackup: region.autoBackup,
                            });
                          }
                        }}
                      />
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">节点纳管</span>
                      <div className="inline-flex rounded-lg border border-slate-200 p-0.5 text-[11px] dark:border-slate-700" role="group" aria-label="节点纳管方式">
                        {([
                          ['regex', '正则匹配'],
                          ['manual', '手动挑选'],
                        ] as const).map(([mode, label]) => (
                          <button
                            key={mode}
                            type="button"
                            aria-pressed={region.matchMode === mode}
                            onClick={() => onUpdateRegion(region.id, {
                              matchMode: mode,
                              manualNodeIds: mode === 'manual' && region.manualNodeIds.length === 0
                                ? matchedNodes.map((node) => node.id) : region.manualNodeIds,
                            })}
                            className="cursor-pointer rounded-md px-2.5 py-1 font-medium text-slate-600 transition-colors hover:text-slate-900 aria-pressed:bg-slate-900 aria-pressed:text-white dark:text-slate-400 dark:hover:text-white dark:aria-pressed:bg-indigo-500"
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-controls={nodesId}
                        onClick={() => setExpandedRegionIds((previous) => ({ ...previous, [region.id]: !isExpanded }))}
                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-indigo-700 hover:underline dark:text-indigo-300"
                      >
                        {isExpanded ? '收起节点列表' : '展开节点列表'}
                        {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                      </button>
                    </div>

                    {isExpanded && (
                      <div id={nodesId} className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-900/50">
                        {regexMode ? (
                          <>
                            <label className="block text-xs text-slate-500 dark:text-slate-400">
                              匹配正则
                              <input
                                type="text"
                                value={region.regex}
                                onChange={(event) => onUpdateRegion(region.id, { regex: event.target.value })}
                                aria-label="地区匹配正则"
                                aria-invalid={Boolean(resolved?.regexError)}
                                spellCheck={false}
                                placeholder="如 (?i)香港|HK|Hong Kong"
                                className={'w-full rounded-md border bg-white px-2.5 py-1.5 font-mono text-xs focus:border-indigo-500 focus:outline-none dark:bg-slate-900 ' + (
                                  resolved?.regexError ? 'border-rose-400' : 'border-slate-200 dark:border-slate-700'
                                )}
                              />
                            </label>
                            <label className="block text-xs text-slate-500 dark:text-slate-400">
                              排除正则（可选）
                              <input
                                type="text"
                                value={region.excludeRegex ?? ''}
                                onChange={(event) => onUpdateRegion(region.id, { excludeRegex: event.target.value })}
                                aria-label="地区排除正则"
                                spellCheck={false}
                                placeholder="匹配原名或导出名时排除"
                                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                              />
                            </label>
                            {resolved?.regexError && <p className="break-all font-mono text-[11px] text-rose-600 dark:text-rose-300">正则错误：{resolved.regexError}</p>}
                          </>
                        ) : (
                          <input
                            type="search"
                            aria-label="搜索已启用节点"
                            value={manualSearchByRegion[region.id] ?? ''}
                            onChange={(event) => setManualSearchByRegion((previous) => ({ ...previous, [region.id]: event.target.value }))}
                            placeholder="搜索已启用节点"
                            className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                          />
                        )}
                        {listedNodes.length === 0 ? (
                          <p className="py-2 text-center text-xs text-slate-500 dark:text-slate-400">
                            {regexMode ? '暂无启用的节点命中该正则' : '暂无符合条件的已启用节点'}
                          </p>
                        ) : (
                          <div className="max-h-44 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-100 bg-white dark:divide-slate-800/70 dark:border-slate-800 dark:bg-slate-900">
                            {listedNodes.map((node) => {
                              const checked = regexMode ? !excludedSet.has(node.id) : manualSet.has(node.id);
                              return (
                                <label key={node.id} className="flex cursor-pointer items-center gap-2 px-2.5 py-1.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => {
                                      if (regexMode) {
                                        const ids = checked ? [...region.excludedNodeIds, node.id] : region.excludedNodeIds.filter((id) => id !== node.id);
                                        onUpdateRegion(region.id, { excludedNodeIds: ids });
                                      } else {
                                        const ids = checked ? region.manualNodeIds.filter((id) => id !== node.id) : [...region.manualNodeIds, node.id];
                                        onUpdateRegion(region.id, { manualNodeIds: ids });
                                      }
                                    }}
                                    className="h-3.5 w-3.5 shrink-0 rounded border-slate-300 text-indigo-600"
                                  />
                                  <span className={'min-w-0 flex-1 truncate ' + (regexMode && !checked ? 'text-slate-500 line-through' : 'text-slate-800 dark:text-slate-200')} title={node.finalName}>
                                    {node.finalName}
                                  </span>
                                  <span className="shrink-0 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                    {checked && resolved?.primarySourceId
                                      ? (node.sourceId === resolved.primarySourceId ? '主力' : '备用')
                                      : regexMode ? node.type : node.sourcePrefix}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-2.5 dark:border-slate-800 dark:bg-slate-900/50">
                      <button
                        type="button"
                        aria-expanded={parametersOpen}
                        aria-controls={parametersId}
                        onClick={() => setExpandedRegionParamIds((previous) => ({ ...previous, [region.id]: !parametersOpen }))}
                        className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-x-2 gap-y-1 py-2 text-left text-[11px] text-slate-600 dark:text-slate-400"
                      >
                        <span className="inline-flex min-w-0 items-center gap-1.5">
                          <Sliders className="h-3.5 w-3.5 shrink-0" /> {parameterSummary}
                        </span>
                        <span className="inline-flex items-center gap-1 font-medium text-indigo-700 dark:text-indigo-300">
                          {parametersOpen ? '收起参数' : '调整参数'}
                          <ChevronDown className={'h-3.5 w-3.5 transition-transform ' + (parametersOpen ? 'rotate-180' : '')} />
                        </span>
                      </button>
                      <div
                        id={parametersId}
                        inert={!parametersOpen}
                        className={'grid transition-[grid-template-rows] duration-200 motion-reduce:transition-none ' + (
                          parametersOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                        )}
                      >
                        <div className="min-h-0 overflow-hidden">
                          <div className="space-y-2.5 border-t border-slate-200/80 pb-2.5 pt-2.5 dark:border-slate-800">
                            <div className="grid items-end gap-2 sm:grid-cols-2">
                              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                                {region.autoSuffix ? '地区基础名' : '策略组名称'}
                                <input
                                  type="text"
                                  value={region.autoSuffix ? region.baseName : region.customName || region.baseName}
                                  onChange={(event) => region.autoSuffix
                                    ? onUpdateRegion(region.id, { baseName: event.target.value })
                                    : onUpdateRegion(region.id, { baseName: event.target.value, customName: '' })}
                                  className="mt-1 block w-full min-w-0 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                                />
                              </label>
                              <label className="flex cursor-pointer items-center gap-1.5 py-1 text-xs text-slate-700 dark:text-slate-300">
                                <input
                                  type="checkbox"
                                  checked={region.autoSuffix}
                                  onChange={(event) => onUpdateRegion(region.id, { autoSuffix: event.target.checked, customName: '' })}
                                  className="h-3.5 w-3.5 shrink-0 rounded border-slate-300 text-indigo-600"
                                />
                                自动追加模式后缀
                              </label>
                            </div>

                            {usesSpeedtest && (
                              <div className="grid grid-cols-2 items-end gap-2 sm:grid-cols-4">
                                <label className="col-span-2 min-w-0 text-[11px] text-slate-600 dark:text-slate-300">
                                  测速 URL
                                  <input
                                    type="text"
                                    value={region.testUrl}
                                    onChange={(event) => onUpdateRegion(region.id, { testUrl: event.target.value })}
                                    className="mt-1 block w-full min-w-0 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
                                  />
                                </label>
                                <label className="min-w-0 text-[11px] text-slate-600 dark:text-slate-300">
                                  间隔 (s)
                                  <input
                                    type="number"
                                    min={10}
                                    value={region.interval}
                                    onChange={(event) => onUpdateRegion(region.id, { interval: Number(event.target.value) || 300 })}
                                    className="mt-1 block w-full min-w-0 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
                                  />
                                </label>
                                {usesTolerance && (
                                  <label className="min-w-0 text-[11px] text-slate-600 dark:text-slate-300">
                                    容差 (ms)
                                    <input
                                      type="number"
                                      min={0}
                                      max={65535}
                                      value={region.tolerance}
                                      onChange={(event) => onUpdateRegion(region.id, { tolerance: Math.min(65535, Math.max(0, Math.round(Number(event.target.value) || 0))) })}
                                      className="mt-1 block w-full min-w-0 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
                                    />
                                  </label>
                                )}
                                <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                                  <input
                                    type="checkbox"
                                    checked={region.lazy}
                                    onChange={(event) => onUpdateRegion(region.id, { lazy: event.target.checked })}
                                    className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                                  />
                                  <span className="font-mono">lazy</span>
                                </label>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= 3.2 SOURCE GROUPS ================= */}
      {subPanel === 'sources' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {mergeResult.resolvedSources.map((src) => {
            const colorStyle =
              SOURCE_COLOR_STYLES[src.config.color] ?? SOURCE_COLOR_STYLES.cyan;
            const expanded = Boolean(expandedSourceIds[src.config.id]);
            return (
              <div
                key={src.config.id}
                className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 shadow-xs space-y-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={src.config.generateGroup}
                      onChange={(e) =>
                        onUpdateSource(src.config.id, { generateGroup: e.target.checked })
                      }
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">
                          {src.groupName}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${colorStyle.badge}`}
                        >
                          select 手动组
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {src.nodes.length > 0
                          ? `包含 ${src.nodes.length} 个已启用节点`
                          : '当前 0 个启用节点（导出时自动裁剪）'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedSourceIds((prev) => ({
                        ...prev,
                        [src.config.id]: !prev[src.config.id],
                      }))
                    }
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {expanded ? '收起预览' : '预览节点'}
                  </button>
                </div>

                {expanded && (
                  <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-2.5">
                    {src.nodes.length === 0 ? (
                      <p className="text-xs text-slate-400 text-center py-2">无启用节点</p>
                    ) : (
                      <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                        {src.nodes.map((n) => (
                          <li key={n.id} className="flex items-center justify-between gap-2">
                            <span className="truncate">{n.finalName}</span>
                            <span className="font-mono text-[10px] text-slate-400">{n.type}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {/* All Nodes Fallback Group */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={settings.includeAllNodesGroup}
                  onChange={(e) =>
                    onUpdateSettings({ includeAllNodesGroup: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {ALL_NODES_GROUP_NAME}
                    </span>
                    <span className="rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300">
                      兜底全量 select 组
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    汇总所有来源已启用的 {enabledNodes.length} 个节点
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setExpandedSourceIds((prev) => ({
                    ...prev,
                    __all__: !prev.__all__,
                  }))
                }
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {expandedSourceIds.__all__ ? '收起预览' : '预览节点'}
              </button>
            </div>

            {expandedSourceIds.__all__ && (
              <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-2.5">
                {enabledNodes.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-2">无启用节点</p>
                ) : (
                  <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                    {enabledNodes.map((n) => (
                      <li key={n.id} className="flex items-center justify-between gap-2">
                        <span className="truncate">{n.finalName}</span>
                        <span className="font-mono text-[10px] text-slate-400">{n.type}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {subPanel === 'routing' && (
        <div className="space-y-4">
          <div className="space-y-3 rounded-2xl border border-indigo-200/80 bg-white p-4 shadow-xs dark:border-indigo-500/30 dark:bg-[#111827]">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{MAIN_GROUP_NAME}</h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  首个可用候选为默认选项。拖拽或使用箭头可调整顺序。
                </p>
              </div>
              {mainGroupCandidates !== null && (
                <button
                  type="button"
                  onClick={() => onSetMainGroupCandidates(null)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="h-3 w-3" /> 恢复默认顺序
                </button>
              )}
            </div>

            <CandidateList
              candidates={effectiveMainRefs}
              getMeta={getCandidateMeta}
              defaultName={mergeResult.mainGroupProxies[0]}
              onChange={onSetMainGroupCandidates}
              compact
            />
            {renderCandidateSelect(effectiveMainRefs, false, (ref) => onSetMainGroupCandidates([...effectiveMainRefs, ref]))}
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">快速添加常用分流组</h3>
              <button
                type="button"
                aria-expanded={showAddRouting}
                onClick={() => setShowAddRouting((visible) => !visible)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
              >
                <Plus className="h-3.5 w-3.5" /> 自定义分流组
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ROUTING_GROUP_QUICK_TEMPLATES.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  disabled={routingGroups.some((group) => group.id === template.id)}
                  onClick={() => onAddRoutingGroup(template)}
                  className="cursor-pointer rounded-full border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-indigo-400 hover:text-indigo-700 disabled:cursor-default disabled:opacity-45 dark:border-slate-700 dark:text-slate-200 dark:hover:text-indigo-300"
                >
                  {template.name}
                </button>
              ))}
            </div>
            {showAddRouting && (
              <RoutingGroupEditor
                onCancel={() => setShowAddRouting(false)}
                onSave={(draft) => {
                  onAddRoutingGroup({
                    ...draft,
                    id: 'routing_' + Date.now().toString(36),
                    description: '',
                    enabled: true,
                    candidates: ['builtin:main'],
                  });
                  setShowAddRouting(false);
                }}
              />
            )}
          </div>

          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
            {routingGroups.map((group) => {
              const resolved = resolvedRoutingById.get(group.id);
              const activeOrder = resolved?.emittedProxies ?? [];
              const emittedRules = resolved?.emittedRules ?? [];
              const placement = group.placement ?? 'after-microsoft';
              const titleId = `routing-title-${group.id}`;

              return (
                <article
                  key={group.id}
                  aria-labelledby={titleId}
                  className={'min-w-0 rounded-2xl border bg-white shadow-xs dark:bg-[#111827] ' + (
                    group.enabled ? 'border-slate-200/80 dark:border-slate-800' : 'border-slate-200/60 dark:border-slate-800/60'
                  )}
                >
                  <div className="flex items-start justify-between gap-2 border-b border-slate-100 p-3.5 dark:border-slate-800/80">
                    <label className="flex min-w-0 cursor-pointer items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={group.enabled}
                        aria-label={`启用 ${group.name}`}
                        onChange={(event) => onUpdateRoutingGroup(group.id, { enabled: event.target.checked })}
                        className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-600"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <h3 id={titleId} className="min-w-0 text-sm font-semibold text-slate-900 [overflow-wrap:anywhere] dark:text-white">{group.name}</h3>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {group.enabled ? `生效 ${activeOrder.length} 项` : '已关闭'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">
                          {group.builtIn ? group.description : ROUTING_PLACEMENT_LABELS[placement]}
                        </p>
                        {!group.builtIn && group.description && (
                          <p className="text-[11px] text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">{group.description}</p>
                        )}
                        {resolved?.name && resolved.name !== group.name && (
                          <p className="text-[11px] text-amber-700 [overflow-wrap:anywhere] dark:text-amber-300">
                            导出策略组名为 {resolved.name}
                          </p>
                        )}
                      </div>
                    </label>

                    {!group.builtIn && (
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          title="编辑分流组"
                          aria-label={`编辑 ${group.name}`}
                          aria-expanded={editingRoutingId === group.id}
                          onClick={() => setEditingRoutingId((current) => current === group.id ? null : group.id)}
                          className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-indigo-50 hover:text-indigo-700 dark:hover:bg-indigo-500/15 dark:hover:text-indigo-300"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="删除分流组"
                          aria-label={`删除 ${group.name}`}
                          onClick={() => {
                            if (editingRoutingId === group.id) setEditingRoutingId(null);
                            onDeleteRoutingGroup(group.id);
                          }}
                          className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5 p-3.5">
                    {editingRoutingId === group.id && (
                      <RoutingGroupEditor
                        group={group}
                        onCancel={() => setEditingRoutingId(null)}
                        onSave={(patch) => {
                          onUpdateRoutingGroup(group.id, patch);
                          setEditingRoutingId(null);
                        }}
                      />
                    )}

                    <CandidateList
                      candidates={group.candidates}
                      getMeta={getCandidateMeta}
                      defaultName={activeOrder[0]}
                      onChange={(candidates) => onUpdateRoutingGroup(group.id, { candidates })}
                    />
                    {renderCandidateSelect(group.candidates, true, (ref) =>
                      onUpdateRoutingGroup(group.id, { candidates: [...group.candidates, ref] })
                    )}

                    <details className="group rounded-xl border border-slate-200/80 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/50">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 [&::-webkit-details-marker]:hidden">
                        <span>规则明细与补充（共 {emittedRules.length} 条）</span>
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform group-open:rotate-180" />
                      </summary>
                      <div className="space-y-2.5 border-t border-slate-200/70 p-2.5 dark:border-slate-800">
                        {emittedRules.length > 0 ? (
                          <ol className="max-h-48 space-y-0.5 overflow-y-auto rounded-lg bg-white p-2 font-mono text-[11px] text-slate-700 dark:bg-[#0b101d] dark:text-slate-200" aria-label="该组实际生成的规则">
                            {emittedRules.map((rule, index) => (
                              <li key={index} className="[overflow-wrap:anywhere]">
                                <code>{rule.split(/(no-resolve)/).map((part, partIndex) => part === 'no-resolve'
                                  ? <strong key={partIndex} className="font-semibold text-emerald-700 dark:text-emerald-300">{part}</strong>
                                  : part
                                )}</code>
                              </li>
                            ))}
                          </ol>
                        ) : (
                          <p className="text-xs text-slate-500 dark:text-slate-400">{group.enabled ? '该组当前没有分流规则。' : '启用后可预览该组规则。'}</p>
                        )}

                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                          组内补充规则
                          <textarea
                            value={group.extraRules ?? ''}
                            onChange={(event) => onUpdateRoutingGroup(group.id, { extraRules: event.target.value })}
                            placeholder="DOMAIN-SUFFIX,example.com"
                            spellCheck={false}
                            rows={3}
                            className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-[#0b101d]"
                          />
                          <small className="mt-1 block text-[11px] font-normal text-slate-500 dark:text-slate-400">
                            {GROUP_RULES_HINT}
                          </small>
                        </label>
                      </div>
                    </details>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="space-y-2.5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <label htmlFor="prepend-rules" className="text-sm font-semibold text-slate-900 dark:text-white">
                  自定义前置规则（最高优先级）
                </label>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  每行填写一条 Mihomo 规则，以 <code className="font-mono">#</code> 开头可添加注释。
                </p>
              </div>
              <div className="flex min-w-0 flex-wrap gap-1.5">
                {['DOMAIN-SUFFIX,example.com,DIRECT', 'IP-CIDR,10.0.0.0/8,DIRECT,no-resolve'].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => onChangeCustomRules([customRulesText.trimEnd(), sample].filter(Boolean).join('\n'))}
                    className="max-w-full cursor-pointer rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-left font-mono text-[11px] text-slate-600 [overflow-wrap:anywhere] hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  >
                    + {sample}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              id="prepend-rules"
              aria-describedby="prepend-rule-audit"
              value={customRulesText}
              onChange={(event) => onChangeCustomRules(event.target.value)}
              rows={4}
              spellCheck={false}
              placeholder={'# 每行一条 Mihomo 规则\nDOMAIN-SUFFIX,example.com,DIRECT'}
              className="block w-full rounded-xl border border-slate-200 bg-slate-50/80 p-3 font-mono text-xs leading-relaxed text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-[#0b101d] dark:text-slate-200"
            />
            <div id="prepend-rule-audit" aria-live="polite" className="space-y-1 text-xs">
              <p className="text-slate-600 dark:text-slate-400">有效规则 {mergeResult.prependRuleAudit.validRuleCount} 条</p>
              {mergeResult.prependRuleAudit.invalidLineNumbers.length > 0 && (
                <p className="text-amber-800 dark:text-amber-300">
                  第 {mergeResult.prependRuleAudit.invalidLineNumbers.join('、')} 行格式不完整，导出时将跳过。
                </p>
              )}
              {mergeResult.prependRuleAudit.implicitNoResolveLineNumbers.length > 0 && (
                <p className="text-amber-800 dark:text-amber-300">
                  第 {mergeResult.prependRuleAudit.implicitNoResolveLineNumbers.join('、')} 行缺少 <code className="font-mono">no-resolve</code>，导出时会自动补齐。
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
