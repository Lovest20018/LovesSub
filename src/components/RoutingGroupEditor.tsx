import { useMemo, useState } from 'react';
import { isValidRoutingGroupName, parseMrsProviderLines } from '../engine/routingRules';
import type { CustomRoutingPlacement, RoutingGroupConfig } from '../types';

export const ROUTING_PLACEMENT_LABELS: Record<CustomRoutingPlacement, string> = {
  'before-ai': 'AI 与 Gemini 之前',
  'before-google': 'YouTube 之后、Google 之前',
  'after-microsoft': 'Microsoft 之后、国内直连之前',
};

export const GROUP_RULES_HINT = '可省略策略组名，如 DOMAIN-SUFFIX,example.com。';

type RoutingGroupDraft = Pick<RoutingGroupConfig, 'name' | 'placement' | 'mrsProviders' | 'extraRules'>;

interface RoutingGroupEditorProps {
  group?: RoutingGroupConfig;
  onSave: (draft: RoutingGroupDraft) => void;
  onCancel: () => void;
}

const fieldClass = 'mt-1 block w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';
const labelClass = 'block min-w-0 text-xs font-medium text-slate-700 dark:text-slate-300';

export function RoutingGroupEditor({ group, onSave, onCancel }: RoutingGroupEditorProps) {
  const [name, setName] = useState(group?.name ?? '');
  const [placement, setPlacement] = useState<CustomRoutingPlacement>(group?.placement ?? 'after-microsoft');
  const [providerText, setProviderText] = useState(
    group?.mrsProviders?.map(({ key, behavior, relativePath }) => [key, behavior, relativePath].join(',')).join('\n') ?? ''
  );
  const [extraRules, setExtraRules] = useState('');
  const { providers, invalidLineNumbers } = useMemo(() => parseMrsProviderLines(providerText), [providerText]);
  const validName = isValidRoutingGroupName(name);

  return (
    <form
      className="space-y-2.5 rounded-xl border border-indigo-200/80 bg-indigo-50/45 p-3 dark:border-indigo-500/30 dark:bg-indigo-500/8"
      onSubmit={(event) => {
        event.preventDefault();
        if (!validName || invalidLineNumbers.length) return;
        onSave({ name: name.trim(), placement, mrsProviders: providers, extraRules: group ? undefined : extraRules });
      }}
    >
      <div className="grid gap-2.5 sm:grid-cols-2">
        <label className={labelClass}>
          组名
          <input
            type="text"
            value={name}
            autoFocus
            required
            aria-invalid={Boolean(name) && !validName}
            onChange={(event) => setName(event.target.value)}
            placeholder="例如 🏠 工作服务"
            className={fieldClass}
          />
          {name && !validName && <small className="mt-1 block text-amber-700 dark:text-amber-300">请填写组名并去掉逗号。</small>}
        </label>
        <label className={labelClass}>
          规则优先级
          <select
            value={placement}
            onChange={(event) => setPlacement(event.target.value as CustomRoutingPlacement)}
            className={fieldClass}
          >
            <option value="after-microsoft">{ROUTING_PLACEMENT_LABELS['after-microsoft']}</option>
            <option value="before-ai">{ROUTING_PLACEMENT_LABELS['before-ai']}</option>
            <option value="before-google">{ROUTING_PLACEMENT_LABELS['before-google']}</option>
          </select>
        </label>
      </div>

      <label className={labelClass}>
        .mrs 规则集（可选）
        <textarea
          value={providerText}
          onChange={(event) => setProviderText(event.target.value)}
          placeholder={'geosite/example.mrs\nexample_ip,ipcidr,geoip/example.mrs'}
          rows={2}
          spellCheck={false}
          aria-invalid={invalidLineNumbers.length > 0}
          className={fieldClass + ' font-mono'}
        />
        <small className="mt-1 block text-[11px] font-normal text-slate-600 dark:text-slate-400">
          每行填写相对路径。指定规则集键或类型时，使用「键,domain 或 ipcidr,相对路径」。
        </small>
      </label>
      {invalidLineNumbers.length > 0 && (
        <p className="text-[11px] text-amber-800 dark:text-amber-200">
          第 {invalidLineNumbers.join('、')} 行格式有误。请检查 .mrs 相对路径和规则集类型。
        </p>
      )}

      {!group && (
        <label className={labelClass}>
          组内补充规则（可选）
          <textarea
            value={extraRules}
            onChange={(event) => setExtraRules(event.target.value)}
            placeholder="DOMAIN-SUFFIX,example.com"
            rows={3}
            spellCheck={false}
            className={fieldClass + ' font-mono'}
          />
          <small className="mt-1 block text-[11px] font-normal text-slate-600 dark:text-slate-400">{GROUP_RULES_HINT}</small>
        </label>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={!validName || invalidLineNumbers.length > 0}
          className="cursor-pointer rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {group ? '保存分流组' : '添加分流组'}
        </button>
        <button type="button" onClick={onCancel} className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
          取消
        </button>
      </div>
    </form>
  );
}
