import type { PrependRuleAudit, RoutingMrsProviderSpec } from '../types';

const IP_RULE_TYPES = new Set(['IP-CIDR', 'IP-CIDR6', 'IP-SUFFIX', 'GEOIP', 'IP-ASN']);
const LOGICAL_RULE_TYPES = new Set(['AND', 'OR', 'NOT', 'SUB-RULE']);
const RULE_OPTIONS = new Set(['no-resolve', 'src']);
const MRS_PATH = /^(?:[a-z\d_-][a-z\d_.@-]*\/)*[a-z\d_-][a-z\d_.@-]*\.mrs$/i;

export function isValidRoutingGroupName(name: string): boolean {
  return Boolean(name.trim()) && !/[,\r\n]/.test(name);
}

export function normalizeMrsProviderKey(key: string): string {
  return key.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^[^a-z0-9]+|_+$/g, '');
}

export function validateMrsProvider(value: unknown): RoutingMrsProviderSpec | null {
  if (!value || typeof value !== 'object') return null;
  const { key, behavior, relativePath } = value as Partial<RoutingMrsProviderSpec>;
  if (
    typeof key !== 'string' ||
    (behavior !== 'domain' && behavior !== 'ipcidr') ||
    typeof relativePath !== 'string' ||
    !MRS_PATH.test(relativePath.trim())
  ) {
    return null;
  }
  const path = relativePath.trim();
  const fileName = path.slice(path.lastIndexOf('/') + 1, -4);
  const normalizedKey = normalizeMrsProviderKey(key) || normalizeMrsProviderKey(fileName);
  return { key: normalizedKey || 'ruleset', behavior, relativePath: path };
}

export function parseMrsProviderLines(text: string): {
  providers: RoutingMrsProviderSpec[];
  invalidLineNumbers: number[];
} {
  const providers: RoutingMrsProviderSpec[] = [];
  const invalidLineNumbers: number[] = [];
  for (const [index, rawLine] of text.split(/\r?\n/).entries()) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const fields = line.split(',').map((field) => field.trim());
    const provider = fields.length === 1
      ? validateMrsProvider({
          key: '',
          behavior: /^geoip\//i.test(line) ? 'ipcidr' : 'domain',
          relativePath: line,
        })
      : fields.length === 3
        ? validateMrsProvider({ key: fields[0], behavior: fields[1].toLowerCase(), relativePath: fields[2] })
        : null;
    if (provider) providers.push(provider);
    else invalidLineNumbers.push(index + 1);
  }
  return { providers, invalidLineNumbers };
}

function splitParenthesizedFields(text: string): string[] {
  const fields: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '\\') index += 1;
    else if (char === '(') depth += 1;
    else if (char === ')') depth -= 1;
    else if (char === ',' && depth === 0) {
      fields.push(text.slice(start, index).trim());
      start = index + 1;
    }
  }
  fields.push(text.slice(start).trim());
  return fields;
}

function splitRuleFields(line: string): string[] {
  const type = line.slice(0, line.indexOf(',')).trim().toUpperCase();
  return LOGICAL_RULE_TYPES.has(type)
    ? splitParenthesizedFields(line)
    : line.split(',').map((field) => field.trim());
}

interface NormalizedRule {
  text: string;
  addedNoResolve: boolean;
}

function normalizeOptions(
  type: string,
  payload: string,
  options: string[],
  ipProviderKeys: ReadonlySet<string>
) {
  const needsNoResolve = IP_RULE_TYPES.has(type) || (type === 'RULE-SET' && ipProviderKeys.has(payload));
  const hasNoResolve = options.some((option) => option.toLowerCase() === 'no-resolve');
  const normalized = options.filter((option) => option.toLowerCase() !== 'no-resolve');
  if (needsNoResolve || hasNoResolve) normalized.push('no-resolve');
  return { options: normalized, addedNoResolve: needsNoResolve && !hasNoResolve };
}

function normalizeLogicalPayload(
  type: string,
  payload: string,
  ipProviderKeys: ReadonlySet<string>
): NormalizedRule | null {
  if (!payload.startsWith('(') || !payload.endsWith(')')) return null;
  const inner = payload.slice(1, -1);
  const conditions = type === 'SUB-RULE' ? [payload] : splitParenthesizedFields(inner);
  const normalized: string[] = [];
  let addedNoResolve = false;
  for (const condition of conditions) {
    if (!condition.startsWith('(') || !condition.endsWith(')')) return null;
    const [conditionType, conditionPayload, ...options] = splitRuleFields(condition.slice(1, -1));
    if (!conditionType || !conditionPayload || options.includes('')) return null;
    const upperType = conditionType.toUpperCase();
    const resolved = LOGICAL_RULE_TYPES.has(upperType)
      ? normalizeLogicalPayload(upperType, conditionPayload, ipProviderKeys)
      : { text: conditionPayload, addedNoResolve: false };
    if (!resolved) return null;
    const result = normalizeOptions(upperType, resolved.text, options, ipProviderKeys);
    normalized.push('(' + [upperType, resolved.text, ...result.options].join(',') + ')');
    addedNoResolve ||= resolved.addedNoResolve || result.addedNoResolve;
  }
  return {
    text: type === 'SUB-RULE' ? normalized[0] : '(' + normalized.join(',') + ')',
    addedNoResolve,
  };
}

function normalizeRoutingRule(
  line: string,
  ipProviderKeys: ReadonlySet<string>,
  groupName?: string,
  configuredName = groupName
): NormalizedRule | null {
  const [rawType, ...fields] = splitRuleFields(line);
  if (!/^[a-z][a-z\d-]*$/i.test(rawType) || fields.length === 0 || fields.includes('')) return null;
  const type = rawType.toUpperCase();
  const payload = type === 'MATCH' ? undefined : fields.shift();
  const target = fields[0] && !RULE_OPTIONS.has(fields[0].toLowerCase()) ? fields.shift() : groupName;
  if (!target || (type !== 'MATCH' && !payload)) return null;

  const policy = groupName && target === configuredName ? groupName : target;
  const resolved = payload && LOGICAL_RULE_TYPES.has(type)
    ? normalizeLogicalPayload(type, payload, ipProviderKeys)
    : { text: payload, addedNoResolve: false };
  if (!resolved) return null;

  const result = normalizeOptions(type, resolved.text ?? '', fields, ipProviderKeys);
  return {
    text: [type, ...(resolved.text ? [resolved.text] : []), policy, ...result.options].join(','),
    addedNoResolve: resolved.addedNoResolve || result.addedNoResolve,
  };
}

export function normalizeGroupExtraRule(
  line: string,
  groupName: string,
  ipProviderKeys: ReadonlySet<string> = new Set<string>(),
  configuredName = groupName
): string | null {
  return normalizeRoutingRule(line.trim(), ipProviderKeys, groupName, configuredName)?.text ?? null;
}

export function replaceRoutingRuleTarget(text: string, previousName: string, nextName: string): string {
  return text.split('\n').map((line) => {
    const fields = splitRuleFields(line);
    const targetIndex = fields[0].toUpperCase() === 'MATCH' ? 1 : 2;
    if (line.trimStart().startsWith('#') || fields[targetIndex] !== previousName) return line;
    fields[targetIndex] = nextName;
    return fields.join(',');
  }).join('\n');
}

export function analyzePrependRules(
  text: string,
  ipProviderKeys: ReadonlySet<string> = new Set<string>()
): PrependRuleAudit & { rules: string[] } {
  const rules: string[] = [];
  const invalidLineNumbers: number[] = [];
  const implicitNoResolveLineNumbers: number[] = [];
  for (const [index, rawLine] of text.split(/\r?\n/).entries()) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const normalized = normalizeRoutingRule(line, ipProviderKeys);
    if (!normalized) {
      invalidLineNumbers.push(index + 1);
      continue;
    }
    rules.push(normalized.text);
    if (normalized.addedNoResolve) implicitNoResolveLineNumbers.push(index + 1);
  }
  return { rules, validRuleCount: rules.length, invalidLineNumbers, implicitNoResolveLineNumbers };
}
