import type { RegionConfig } from '../types';

export interface CompiledRegexResult {
  regex: RegExp | null;
  error: string | null;
}

export function compileRegionMatcher(region: RegionConfig) {
  const include = compileFlexibleRegex(region.regex);
  const exclude = compileFlexibleRegex(region.excludeRegex ?? '');
  const error = include.error ?? (exclude.error && '排除正则：' + exclude.error);
  return {
    error,
    matches(finalName: string, rawName: string) {
      if (error || !include.regex) return false;
      if (exclude.regex?.test(finalName) || exclude.regex?.test(rawName)) return false;
      return include.regex.test(finalName) || include.regex.test(rawName);
    },
  };
}

/**
 * Compiles user-editable regex patterns that may include PCRE / Go / Mihomo
 * leading inline flags such as (?i), (?m), (?s), (?im), etc.
 */
export function compileFlexibleRegex(pattern: string): CompiledRegexResult {
  const trimmed = pattern.trim();
  if (!trimmed) {
    return { regex: null, error: null };
  }

  let body = trimmed;
  const flagSet = new Set<string>();

  // Extract leading inline flag groups like (?i) or (?im)
  const leadingFlagPattern = /^\(\?([imsu]+)\)/;
  let match = body.match(leadingFlagPattern);
  while (match) {
    for (const ch of match[1]) {
      flagSet.add(ch);
    }
    body = body.slice(match[0].length);
    match = body.match(leadingFlagPattern);
  }

  if (!body) {
    return { regex: null, error: null };
  }

  try {
    const flags = Array.from(flagSet).join('');
    return { regex: new RegExp(body, flags), error: null };
  } catch (err) {
    return {
      regex: null,
      error: err instanceof Error ? err.message : '正则表达式语法错误',
    };
  }
}
