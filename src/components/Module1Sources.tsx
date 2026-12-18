import { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileUp,
  Globe,
  Pencil,
  Plus,
  Server,
  Shield,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { getNodePrefix, getSourceGroupName } from '../engine/nodePool';
import type { ParsedSourceData, SourceColor, SourceConfig } from '../types';
import { ALL_SOURCE_COLORS, SOURCE_COLOR_STYLES } from './sourceColors';

interface Module1SourcesProps {
  sources: SourceConfig[];
  rawYamlBySource: Record<string, string>;
  parsedBySource: Record<string, ParsedSourceData>;
  onChangeYaml: (sourceId: string, text: string) => void;
  onAddSource: (source: SourceConfig) => void;
  onUpdateSource: (sourceId: string, patch: Partial<SourceConfig>) => void;
  onMoveSource: (sourceId: string, direction: -1 | 1) => void;
  onDeleteSource: (sourceId: string) => void;
  onLoadDemo: () => void;
  onClearAll: () => void;
  onNextStep: () => void;
}

const FORMAT_LABELS: Record<ParsedSourceData['formatDetected'], string> = {
  empty: '待导入',
  full: '完整 Clash 配置',
  'proxies-only': '仅 proxies 列表',
  'single-proxy': '单节点对象',
};

const PRESET_PREFIX_EMOJIS = [
  '💎 ',
  '🔵 ',
  '🟢 ',
  '✈️ ',
  '🌐 ',
  '⚡ ',
  '🚀 ',
  '☁️ ',
  '🛡️ ',
  '🦊 ',
  '🐱 ',
  '⭐ ',
];

function EmojiPrefixPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label="快捷选择节点前缀">
      {[...PRESET_PREFIX_EMOJIS, ''].map((emoji) => (
        <button
          key={emoji || 'none'}
          type="button"
          onClick={() => onChange(emoji)}
          aria-pressed={value === emoji}
          className="cursor-pointer rounded-full border border-slate-200 bg-white px-1.5 py-0.5 text-xs text-slate-600 hover:border-indigo-300 aria-pressed:border-indigo-400 aria-pressed:bg-indigo-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:aria-pressed:bg-indigo-500/25"
        >
          {emoji.trim() || '无前缀'}
        </button>
      ))}
    </div>
  );
}

export function Module1Sources({
  sources,
  rawYamlBySource,
  parsedBySource,
  onChangeYaml,
  onAddSource,
  onUpdateSource,
  onMoveSource,
  onDeleteSource,
  onLoadDemo,
  onClearAll,
  onNextStep,
}: Module1SourcesProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const dragDepth = useRef<{ id: string; depth: number } | null>(null);
  const [editingSourceId, setEditingSourceId] = useState<string | null>(null);
  const [expandedYamlIds, setExpandedYamlIds] = useState<Record<string, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPrefix, setNewPrefix] = useState('✈️ ');
  const [newExtract, setNewExtract] = useState(true);
  const [newColor, setNewColor] = useState<SourceColor>('emerald');

  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const hasAnyImported = Object.values(rawYamlBySource).some((v) => v.trim().length > 0);

  const setYamlExpanded = (sourceId: string, expanded: boolean) => {
    setExpandedYamlIds((prev) => prev[sourceId] === expanded ? prev : { ...prev, [sourceId]: expanded });
  };

  const handleReadFile = (sourceId: string, file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setYamlExpanded(sourceId, false);
        onChangeYaml(sourceId, reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newName.trim();
    if (!trimmedName) return;
    const id = `src_${Date.now().toString(36)}`;
    onAddSource({
      id,
      name: trimmedName,
      prefix: newPrefix,
      extractDnsAndHosts: newExtract,
      generateGroup: false,
      color: newColor,
    });
    setNewName('');
    setNewPrefix('✈️ ');
    setNewExtract(true);
    setNewColor('emerald');
    setShowAddForm(false);
  };

  return (
    <section className="space-y-4">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#111827] px-4 py-3.5 shadow-xs">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            模块一：多源配置导入管理
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            支持拖拽/上传 <code className="font-mono">.yaml</code> 文件或直接粘贴完整配置、
            <code className="font-mono">proxies:</code> 列表或单条节点；全程在本地内存中解析。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onLoadDemo}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/10 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 px-3 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 transition-colors cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>载入三源演示数据</span>
          </button>

          {hasAnyImported && (
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-rose-300 dark:hover:border-rose-500/40 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>清空导入</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white px-3 py-1.5 text-xs font-medium text-white dark:text-slate-900 transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>新增来源</span>
          </button>

          <button
            type="button"
            onClick={onNextStep}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-xs font-medium text-white transition-colors cursor-pointer"
          >
            <span>节点池筛选</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Add Source Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddSubmit}
          className="rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/50 dark:bg-indigo-950/20 p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              新增订阅来源卡片
            </h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label htmlFor="new-source-name" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                来源名称（默认写入节点名）
              </label>
              <input
                id="new-source-name"
                type="text"
                required
                placeholder="例如：自建 VPS / Airport C"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
            <div>
              <label htmlFor="new-source-prefix" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                节点前缀（可含 Emoji）
              </label>
              <input
                id="new-source-prefix"
                type="text"
                placeholder="例如：✈️ "
                value={newPrefix}
                onChange={(e) => setNewPrefix(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              <div className="mt-1.5">
                <EmojiPrefixPicker value={newPrefix} onChange={setNewPrefix} />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                标签配色
              </label>
              <div className="flex items-center gap-1.5 pt-1.5">
                {ALL_SOURCE_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setNewColor(color)}
                    title={SOURCE_COLOR_STYLES[color].label}
                    className={`h-6 w-6 rounded-full ${SOURCE_COLOR_STYLES[color].dot} cursor-pointer transition-transform ${
                      newColor === color
                        ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-slate-900 scale-110'
                        : 'opacity-70 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>
            <div className="flex flex-col justify-between">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={newExtract}
                  onChange={(e) => setNewExtract(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>提取专属 DoH 与 Hosts</span>
              </label>
              <button
                type="submit"
                className="mt-2 inline-flex justify-center items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-xs font-medium text-white transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>确认添加</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Source Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {sources.map((source, index) => {
          const rawText = rawYamlBySource[source.id] ?? '';
          const parsed = parsedBySource[source.id];
          const colorStyle = SOURCE_COLOR_STYLES[source.color] ?? SOURCE_COLOR_STYLES.cyan;
          const hostsCount = parsed ? Object.keys(parsed.hosts).length : 0;
          const isDragging = draggingId === source.id;
          const isEditing = editingSourceId === source.id;
          const displayTitle = getSourceGroupName(source);
          const nodeCount = parsed?.proxies.length ?? 0;
          const canCollapse = nodeCount > 0 && !parsed?.error;
          const showRawYaml = !canCollapse || Boolean(expandedYamlIds[source.id]);
          const yamlId = `source-yaml-${source.id}`;

          return (
            <div
              key={source.id}
              onDragEnter={(e) => {
                if (!e.dataTransfer.types.includes('Files')) return;
                e.preventDefault();
                const current = dragDepth.current;
                dragDepth.current = { id: source.id, depth: current?.id === source.id ? current.depth + 1 : 1 };
                setDraggingId(source.id);
              }}
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes('Files')) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'copy';
              }}
              onDragLeave={() => {
                const current = dragDepth.current;
                if (current?.id !== source.id) return;
                current.depth -= 1;
                if (current.depth > 0) return;
                dragDepth.current = null;
                setDraggingId(null);
              }}
              onDrop={(e) => {
                const file = e.dataTransfer.files?.[0];
                if (!file) return;
                e.preventDefault();
                dragDepth.current = null;
                setDraggingId(null);
                handleReadFile(source.id, file);
              }}
              className={`flex min-w-0 flex-col rounded-2xl border bg-white dark:bg-[#111827] shadow-xs transition-all ${
                isDragging
                  ? 'border-indigo-500 ring-2 ring-indigo-500/25'
                  : parsed?.error
                    ? 'border-rose-300 dark:border-rose-500/50'
                    : 'border-slate-200/80 dark:border-slate-800'
              }`}
            >
              {/* Clean Card Header */}
              <div className="border-b border-slate-100 dark:border-slate-800/80 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${colorStyle.dot}`}
                      aria-hidden="true"
                    />
                    <h3
                      className="text-sm font-semibold text-slate-900 dark:text-white truncate"
                      title={displayTitle}
                    >
                      {displayTitle}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${colorStyle.badge}`}
                    >
                      {FORMAT_LABELS[parsed?.formatDetected ?? 'empty']}
                    </span>

                    {sources.length > 1 && (
                      <>
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => onMoveSource(source.id, -1)}
                          title="左移（调整节点与默认来源组顺序）"
                          aria-label={`左移 ${source.name}`}
                          className="rounded-md p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-25 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        >
                          <ArrowLeft className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={index === sources.length - 1}
                          onClick={() => onMoveSource(source.id, 1)}
                          title="右移（调整节点与默认来源组顺序）"
                          aria-label={`右移 ${source.name}`}
                          className="rounded-md p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-25 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        >
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => setEditingSourceId(isEditing ? null : source.id)}
                      title="编辑名称、节点前缀与配色"
                      aria-label={`编辑 ${source.name}`}
                      className={`rounded-md p-1 transition-colors cursor-pointer ${
                        isEditing
                          ? 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300'
                          : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200'
                      }`}
                    >
                      {isEditing ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Pencil className="h-3.5 w-3.5" />
                      )}
                    </button>

                    {sources.length > 1 && (
                      <button
                        type="button"
                        onClick={() => rawText.trim() ? setConfirmDeleteId(source.id) : onDeleteSource(source.id)}
                        title="删除此来源"
                        aria-label={`删除 ${source.name}`}
                        className="rounded-md p-1 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {confirmDeleteId === source.id && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">
                    <span>确认删除？此来源的 YAML 将被清除。</span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          onDeleteSource(source.id);
                        }}
                        className="cursor-pointer rounded-md bg-rose-600 px-2 py-1 font-medium text-white hover:bg-rose-500"
                      >
                        确认删除
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="cursor-pointer rounded-md border border-rose-200 px-2 py-1 hover:bg-rose-100 dark:border-rose-500/35 dark:hover:bg-rose-500/15"
                      >
                        取消
                      </button>
                    </div>
                  </div>
                )}

                {/* Collapsible Inline Edit Panel (Name, Prefix + Emoji Picker, Color) */}
                {isEditing && (
                  <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50/50 dark:bg-indigo-950/20 p-2.5 space-y-2.5 text-xs">
                    <div className="grid grid-cols-3 gap-2">
                      <div className="col-span-2">
                        <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                          来源名称
                        </label>
                        <input
                          type="text"
                          value={source.name}
                          onChange={(e) =>
                            onUpdateSource(source.id, { name: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                          节点前缀
                        </label>
                        <input
                          type="text"
                          value={source.prefix}
                          onChange={(e) =>
                            onUpdateSource(source.id, { prefix: e.target.value })
                          }
                          placeholder="留空不加图标"
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <EmojiPrefixPicker value={source.prefix} onChange={(prefix) => onUpdateSource(source.id, { prefix })} />
                    <label className="flex items-center gap-2 text-xs">
                      导出节点名
                      <select value={source.nodeLabelMode ?? 'name'}
                        className="min-w-0 rounded-lg border border-slate-200 bg-white p-1.5 dark:border-slate-700 dark:bg-slate-900"
                        onChange={(event) => onUpdateSource(source.id, { nodeLabelMode: event.target.value as SourceConfig['nodeLabelMode'] })}>
                        <option value="name">前缀 + 来源名称 · 节点名</option>
                        <option value="prefix">仅前缀 + 节点名</option>
                        <option value="none">仅节点名</option>
                      </select>
                    </label>

                    {/* Color Swatches */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          标签色：
                        </span>
                        {ALL_SOURCE_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => onUpdateSource(source.id, { color: c })}
                            aria-label={`颜色 ${c}`}
                            className={`h-4 w-4 rounded-full ${SOURCE_COLOR_STYLES[c].dot} cursor-pointer transition-opacity ${
                              source.color === c
                                ? 'opacity-100 ring-2 ring-offset-1 ring-slate-500 dark:ring-offset-slate-900'
                                : 'opacity-40 hover:opacity-85'
                            }`}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingSourceId(null)}
                        className="rounded-md bg-indigo-600 hover:bg-indigo-500 px-2.5 py-0.5 text-[11px] font-medium text-white cursor-pointer"
                      >
                        完成
                      </button>
                    </div>
                  </div>
                )}

                {/* Extract DoH & Hosts Toggle */}
                <div className="flex items-center justify-between gap-2 text-xs">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={source.extractDnsAndHosts}
                      onChange={(e) =>
                        onUpdateSource(source.id, { extractDnsAndHosts: e.target.checked })
                      }
                      className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>提取专属 DoH 与 Hosts</span>
                  </label>
                  <span className="text-[11px] text-slate-400 dark:text-slate-500">
                    节点标识：{getNodePrefix(source, index).replace(/ · $/, '').trim() || '无'}
                  </span>
                </div>
              </div>

              {/* Dropzone & Upload Button */}
              <div className="p-3.5 flex-1 flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRefs.current[source.id]?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500 bg-slate-50/70 dark:bg-slate-900/50 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors cursor-pointer"
                  >
                    <FileUp className="h-3.5 w-3.5" />
                    <span>点击或拖拽 .yaml 文件</span>
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    {canCollapse && showRawYaml && (
                      <button
                        type="button"
                        onClick={() => setYamlExpanded(source.id, false)}
                        aria-expanded="true"
                        aria-controls={yamlId}
                        className="inline-flex cursor-pointer items-center gap-1 text-xs text-indigo-700 hover:underline dark:text-indigo-300"
                      >
                        收起原文 <ChevronUp className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {rawText.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setYamlExpanded(source.id, false);
                          onChangeYaml(source.id, '');
                        }}
                        className="cursor-pointer text-xs text-slate-500 transition-colors hover:text-rose-500 dark:text-slate-400"
                      >
                        清空
                      </button>
                    )}
                  </div>

                  <input
                    ref={(el) => {
                      fileInputRefs.current[source.id] = el;
                    }}
                    type="file"
                    accept=".yaml,.yml,.txt,text/yaml,text/plain"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleReadFile(source.id, file);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </div>

                <div id={yamlId} className="relative">
                  {showRawYaml ? (
                    <textarea
                      value={rawText}
                      onChange={(e) => {
                        setYamlExpanded(source.id, true);
                        onChangeYaml(source.id, e.target.value);
                      }}
                      aria-label={`${source.name} 的 YAML 原文`}
                      placeholder={`在此粘贴 ${source.name} 的 Mihomo YAML...\n支持完整配置、仅 proxies: 列表、或单条 proxy 对象`}
                      spellCheck={false}
                      rows={9}
                      className="block w-full resize-y rounded-xl border border-slate-200 bg-slate-50/80 p-3 font-mono text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15 dark:border-slate-800 dark:bg-[#0b101d] dark:text-slate-200 dark:placeholder:text-slate-600 dark:focus:bg-[#0d1323]"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setYamlExpanded(source.id, true)}
                      aria-expanded="false"
                      aria-controls={yamlId}
                      className="flex min-h-14 w-full cursor-pointer flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3 py-2 text-left text-xs text-emerald-800 hover:bg-emerald-50 dark:border-emerald-500/25 dark:bg-emerald-500/8 dark:text-emerald-200 dark:hover:bg-emerald-500/15"
                    >
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        已解析 {nodeCount} 个节点
                      </span>
                      <span className="inline-flex items-center gap-1">
                        展开原文 <ChevronDown className="h-3.5 w-3.5" />
                      </span>
                    </button>
                  )}
                  {isDragging && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-indigo-500 bg-indigo-50/90 px-3 text-center text-xs font-semibold text-indigo-900 dark:bg-indigo-950/90 dark:text-indigo-100">
                      <FileUp className="h-4 w-4 shrink-0" />
                      <span className="[overflow-wrap:anywhere]">松开即可导入到 {displayTitle}</span>
                    </div>
                  )}
                </div>

                {/* Error Diagnostic Box */}
                {parsed?.error && (
                  <div className="rounded-xl border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300 space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>
                        YAML 语法错误
                        {parsed.error.line ? `（第 ${parsed.error.line} 行` : ''}
                        {parsed.error.column ? `，第 ${parsed.error.column} 列` : ''}
                        {parsed.error.line ? '）' : ''}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] break-all">{parsed.error.message}</p>
                    {parsed.error.snippet && (
                      <pre className="mt-1 overflow-x-auto rounded bg-rose-100/70 dark:bg-rose-950/60 p-2 font-mono text-[10px] leading-snug">
                        {parsed.error.snippet}
                      </pre>
                    )}
                  </div>
                )}

                {/* Real-time Parse Status Bar */}
                <div className="rounded-xl border border-slate-100 dark:border-slate-800/90 bg-slate-50/90 dark:bg-slate-900/60 p-2.5">
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="flex items-center justify-between rounded-lg bg-white dark:bg-slate-900 px-2.5 py-1.5 border border-slate-100 dark:border-slate-800">
                      <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                        <Server className="h-3 w-3" /> 节点数
                      </span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {parsed?.proxies.length ?? 0}
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-white dark:bg-slate-900 px-2.5 py-1.5 border border-slate-100 dark:border-slate-800">
                      <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                        <Globe className="h-3 w-3" /> 节点域名
                      </span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {parsed?.nodeDomains.length ?? 0}
                      </span>
                    </div>
                    <div
                      className={`flex items-center justify-between rounded-lg bg-white dark:bg-slate-900 px-2.5 py-1.5 border border-slate-100 dark:border-slate-800 ${
                        !source.extractDnsAndHosts ? 'opacity-55' : ''
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                        <Shield className="h-3 w-3" /> 专属 DoH
                      </span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {source.extractDnsAndHosts ? (parsed?.dedicatedDohs.length ?? 0) : '关闭'}
                      </span>
                    </div>
                    <div
                      className={`flex items-center justify-between rounded-lg bg-white dark:bg-slate-900 px-2.5 py-1.5 border border-slate-100 dark:border-slate-800 ${
                        !source.extractDnsAndHosts ? 'opacity-55' : ''
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                        <CheckCircle2 className="h-3 w-3" /> Hosts 别名
                      </span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {source.extractDnsAndHosts ? hostsCount : '关闭'}
                      </span>
                    </div>
                  </div>
                  {!source.extractDnsAndHosts && (parsed?.nodeDomains.length ?? 0) > 0 && (
                    <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      已关闭 DoH/Hosts 提取；识别到的 {parsed?.nodeDomains.length} 个节点域名仍会自动放行至{' '}
                      <code className="font-mono">fake-ip-filter</code>。
                    </p>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
