import { FolderInput, Globe, Layers, Server, Shield } from 'lucide-react';
import type { MergeResult } from '../types';

interface StatusRibbonProps {
  mergeResult: MergeResult;
  totalPoolCount: number;
}

export function StatusRibbon({ mergeResult, totalPoolCount }: StatusRibbonProps) {
  if (totalPoolCount === 0) {
    return (
      <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-100/60 px-3.5 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
        <FolderInput className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
        <p><strong className="font-semibold">待导入订阅</strong> · 点击右上角载入演示数据，或在模块一导入订阅。</p>
      </div>
    );
  }

  const stats = [
    {
      label: '导出节点',
      value: mergeResult.emittedProxyCount,
      detail: `共 ${totalPoolCount} 个`,
      icon: Server,
    },
    {
      label: '生效策略组',
      value: mergeResult.emittedGroupCount,
      detail: mergeResult.prunedGroupNames.length > 0
        ? `已裁剪 ${mergeResult.prunedGroupNames.length} 个空组`
        : undefined,
      icon: Layers,
    },
    {
      label: '隔离 DoH 策略',
      value: mergeResult.dnsPolicyAudit.length,
      detail: `Hosts ${mergeResult.hostAudit.length} 条`,
      icon: Shield,
    },
    {
      label: 'Fake-IP 放行',
      value: mergeResult.fakeIpAudit.allEntries.length,
      detail: `含节点域 ${mergeResult.fakeIpAudit.nodeDomains.length}`,
      icon: Globe,
    },
  ];

  return (
    <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-4">
      {stats.map(({ label, value, detail, icon: Icon }) => (
        <div key={label} className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-2.5 py-2 dark:border-slate-800 dark:bg-[#111827] sm:px-3">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-600 dark:bg-slate-800/90 dark:text-slate-300">
            <Icon className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</div>
            <div className="flex flex-wrap items-baseline gap-x-1.5">
              <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white">{value}</span>
              {detail && <span className="text-[10px] text-slate-500 dark:text-slate-400">{detail}</span>}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
