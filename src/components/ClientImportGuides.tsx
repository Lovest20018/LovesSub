import { useId, useState } from 'react';
import { BookOpen } from 'lucide-react';

export const CLIENT_IMPORT_GUIDES = [
  {
    id: 'flclash',
    name: 'FlClash',
    steps: ['打开「工具」→「进阶设置」→「DNS」。', '关闭「覆写 DNS」。'],
  },
  {
    id: 'verge',
    name: 'Clash Verge / Verge Rev',
    steps: [
      '更新至最新版本，正常导入配置并使用「规则模式」。',
      '在设置中关闭「DNS 覆写」。',
      '点击「DNS 覆写」旁的齿轮，关闭「IPv6」。',
    ],
  },
  {
    id: 'party',
    name: 'Clash Party / Mihomo Party',
    steps: ['正常导入配置并使用「规则模式」。', '在面板上关闭「DNS 覆写」。'],
  },
  {
    id: 'clash-mi',
    name: 'Clash Mi',
    steps: ['导入配置时选择「内置不覆写」。', '禁用「自动更新」。'],
  },
  {
    id: 'openclash',
    name: 'OpenClash（Meta 内核）',
    steps: ['打开「覆写设置」→「DNS 设置」。', '禁用「自定义上游 DNS 服务器」和「遵守规则」。'],
  },
  {
    id: 'bettbox',
    name: 'Bettbox',
    steps: ['正常导入本配置即可。'],
  },
] as const;

const GUIDE_TITLE = '导入客户端必读：关闭 DNS 覆写（自带私有 DNS 机场通用）';

function ImportSteps({ steps }: { steps: readonly string[] }) {
  return (
    <ol className="list-decimal space-y-1 pl-5">
      {steps.map((step) => (
        <li key={step}>
          {step.split(/(「[^」]+」)/g).map((part, index) =>
            index % 2 === 1 ? <strong key={index} className="font-semibold">{part}</strong> : part
          )}
        </li>
      ))}
    </ol>
  );
}

function ImportPrinciple() {
  return (
    <details className="text-xs text-slate-600 dark:text-slate-300">
      <summary className="w-fit cursor-pointer font-medium text-indigo-700 dark:text-indigo-300">
        原理说明
      </summary>
      <p className="mt-1.5 leading-relaxed">
        自带私有 DoH / Hosts 的订阅依赖指定的 DNS 解析。关闭客户端 DNS 覆写可保留{' '}
        <code className="font-mono">nameserver-policy</code>、Hosts 和本机回环解析，避免改用公共 DNS 时出现解析污染或节点连不上。
      </p>
    </details>
  );
}

export function ClientImportTabs() {
  const [activeClient, setActiveClient] = useState<string>(CLIENT_IMPORT_GUIDES[0].id);
  const activeGuide = CLIENT_IMPORT_GUIDES.find((guide) => guide.id === activeClient) ?? CLIENT_IMPORT_GUIDES[0];
  const stepsId = useId();

  return (
    <section className="space-y-2.5 rounded-xl border border-amber-200 dark:border-amber-500/35 bg-amber-50/60 dark:bg-amber-500/8 p-3">
      <h3 className="flex items-start gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
        <BookOpen className="h-4 w-4 shrink-0" />
        {GUIDE_TITLE}
      </h3>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="选择 Mihomo 客户端">
        {CLIENT_IMPORT_GUIDES.map((guide) => (
          <button
            key={guide.id}
            type="button"
            aria-controls={stepsId}
            aria-pressed={guide.id === activeClient}
            onClick={() => setActiveClient(guide.id)}
            className="cursor-pointer rounded-full border border-amber-200 dark:border-amber-500/30 bg-white/75 dark:bg-slate-900/65 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-indigo-400 aria-pressed:border-indigo-400 aria-pressed:bg-indigo-50 aria-pressed:text-indigo-800 dark:aria-pressed:bg-indigo-500/20 dark:aria-pressed:text-indigo-200"
          >
            {guide.name}
          </button>
        ))}
      </div>
      <div id={stepsId} aria-live="polite" className="text-xs leading-relaxed text-slate-800 dark:text-slate-200">
        <ImportSteps steps={activeGuide.steps} />
      </div>
      <ImportPrinciple />
    </section>
  );
}

export function ClientImportChecklist() {
  return (
    <div className="space-y-3">
      <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{GUIDE_TITLE}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {CLIENT_IMPORT_GUIDES.map((guide) => (
          <section key={guide.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-3">
            <h3 className="mb-1 text-sm font-semibold text-slate-900 dark:text-white">{guide.name}</h3>
            <div className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              <ImportSteps steps={guide.steps} />
            </div>
          </section>
        ))}
      </div>
      <ImportPrinciple />
    </div>
  );
}
