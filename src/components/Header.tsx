import { useRef } from 'react';
import {
  BookOpen,
  ChevronDown,
  Download,
  FileCode2,
  FolderInput,
  HardDriveDownload,
  Layers,
  ListFilter,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import { APP_SUBTITLE, APP_TITLE, APP_VERSION } from '../constants/defaults';
import { ClientImportChecklist } from './ClientImportGuides';

export type ActiveTab = 'sources' | 'nodes' | 'groups' | 'export';

interface HeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onLoadDemo: () => void;
  onDownloadOffline: () => void;
  onExportPrefs: () => void;
  onImportPrefs: (jsonText: string) => void;
  onResetPrefs: () => void;
  counts: {
    importedSources: number;
    totalSources: number;
    enabledNodes: number;
    totalNodes: number;
    emittedGroups: number;
    hasErrors: boolean;
  };
}

const toolbarButton = 'inline-flex shrink-0 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer';

export function Header({
  activeTab,
  onTabChange,
  isDark,
  onToggleTheme,
  onLoadDemo,
  onDownloadOffline,
  onExportPrefs,
  onImportPrefs,
  onResetPrefs,
  counts,
}: HeaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const guideRef = useRef<HTMLDialogElement>(null);
  const mobileMenuRef = useRef<HTMLDetailsElement>(null);
  const mobileSummaryRef = useRef<HTMLElement>(null);
  const themeLabel = isDark ? '当前为深色模式，切换到浅色模式' : '当前为浅色模式，切换到深色模式';
  const preferenceActions = [
    { label: '导出偏好', icon: Download, action: onExportPrefs },
    { label: '导入偏好', icon: Upload, action: () => fileInputRef.current?.click() },
    { label: '恢复默认', icon: RotateCcw, action: onResetPrefs },
  ];

  const tabs: Array<{
    id: ActiveTab;
    label: string;
    badge?: string;
    icon: typeof FolderInput;
    alert?: boolean;
  }> = [
    {
      id: 'sources',
      label: '多源导入',
      badge: `${counts.importedSources}/${counts.totalSources}`,
      icon: FolderInput,
      alert: counts.hasErrors,
    },
    {
      id: 'nodes',
      label: '节点池筛选',
      badge: counts.totalNodes ? `${counts.enabledNodes}/${counts.totalNodes}` : undefined,
      icon: ListFilter,
    },
    {
      id: 'groups',
      label: '地区与策略组',
      badge: counts.totalNodes ? String(counts.emittedGroups) : undefined,
      icon: Layers,
    },
    { id: 'export', label: '诊断与导出', icon: FileCode2 },
  ];

  const handlePrefFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onImportPrefs(reader.result);
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#0d121f]/90">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5 sm:py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white sm:h-9 sm:w-9">
              <Layers className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-white sm:text-lg">
                {APP_TITLE}{' '}
                <span className="whitespace-nowrap text-xs font-medium text-slate-500 dark:text-slate-400">v{APP_VERSION}</span>
              </h1>
              <p className="text-[10px] leading-snug text-slate-600 dark:text-slate-400 sm:text-xs">
                {APP_SUBTITLE}
              </p>
            </div>
          </div>

          <div className="flex max-w-full flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onLoadDemo}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-indigo-600 px-2 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-500 sm:px-3"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>一键载入演示数据</span>
            </button>

            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => guideRef.current?.showModal()}
              className={toolbarButton}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>导入指南</span>
            </button>

            <button
              type="button"
              onClick={onDownloadOffline}
              title="下载纯净离线单文件网页 LovestSUB-offline.html（不含任何订阅数据，下载后双击即用）"
              className={toolbarButton}
            >
              <HardDriveDownload className="h-3.5 w-3.5" />
              <span>下载离线版</span>
            </button>

            <div className="hidden items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50/80 p-0.5 dark:border-slate-800 dark:bg-slate-900/60 md:flex">
              {preferenceActions.map(({ label, icon: Icon, action }) => (
                <button
                  key={label}
                  type="button"
                  onClick={action}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <details
              ref={mobileMenuRef}
              className="relative md:hidden"
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.currentTarget.open = false;
                  mobileSummaryRef.current?.focus();
                }
              }}
            >
              <summary
                ref={mobileSummaryRef}
                className={toolbarButton + ' list-none [&::-webkit-details-marker]:hidden'}
              >
                偏好 <ChevronDown className="h-3 w-3" />
              </summary>
              <div className="absolute right-0 z-10 mt-1.5 w-32 rounded-xl border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                {preferenceActions.map(({ label, icon: Icon, action }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      if (mobileMenuRef.current) mobileMenuRef.current.open = false;
                      mobileSummaryRef.current?.focus();
                      action();
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </details>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handlePrefFileChange}
              className="hidden"
            />

            <button
              type="button"
              onClick={onToggleTheme}
              className={toolbarButton}
              title={themeLabel}
              aria-label={themeLabel}
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        <nav aria-label="主模块导航" className="grid grid-cols-4 gap-1 pb-2.5 md:flex">
          {tabs.map(({ id, label, badge, icon: Icon, alert }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? 'step' : undefined}
                onClick={() => onTabChange(id)}
                className={
                  'flex min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-1 py-2 text-center text-[11px] font-medium leading-snug transition-colors sm:px-3 sm:text-sm md:justify-start ' +
                  (active
                    ? 'bg-slate-900 text-white dark:bg-indigo-500'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white')
                }
              >
                <Icon className="hidden h-4 w-4 shrink-0 sm:block" />
                <span>{label}</span>
                {(badge || alert) && (
                  <span className={
                    'rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none ' +
                    (alert
                      ? 'bg-rose-600 text-white'
                      : active ? 'hidden bg-white/20 text-white md:inline' : 'hidden bg-slate-200/80 dark:bg-slate-800 md:inline')
                  }>
                    {alert ? '!' : badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <dialog
        ref={guideRef}
        aria-labelledby="client-import-guide-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) guideRef.current?.close();
        }}
        className="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-xl backdrop:bg-slate-950/50 dark:border-slate-700 dark:bg-[#111827] dark:text-white"
      >
        <div className="p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 id="client-import-guide-title" className="inline-flex items-center gap-2 text-base font-semibold">
              <BookOpen className="h-4 w-4 text-indigo-500" />
              Mihomo 客户端导入指南
            </h2>
            <button type="button" autoFocus aria-label="关闭导入指南" onClick={() => guideRef.current?.close()} className={toolbarButton}>
              <X className="h-4 w-4" />
            </button>
          </div>
          <ClientImportChecklist />
        </div>
      </dialog>
    </header>
  );
}
