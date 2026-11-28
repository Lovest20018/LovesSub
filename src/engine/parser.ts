import yaml from 'js-yaml';
import type { HostsMap, ParseErrorInfo, ParsedSourceData, RawProxy } from '../types';
import { isDedicatedDohEntry, isDomainName, normalizeDomain } from './domain';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidProxyObject(value: unknown): value is RawProxy {
  if (!isPlainObject(value)) return false;
  const hasName = typeof value.name === 'string' && value.name.trim().length > 0;
  const hasType = typeof value.type === 'string' && value.type.trim().length > 0;
  const hasServer =
    typeof value.server === 'string' && value.server.trim().length > 0;
  return hasName && hasType && hasServer;
}

function normalizeHostsObject(rawHosts: unknown): HostsMap {
  const result: HostsMap = {};
  if (!isPlainObject(rawHosts)) return result;

  for (const [rawKey, rawVal] of Object.entries(rawHosts)) {
    const key = rawKey.trim();
    if (!key) continue;

    if (typeof rawVal === 'string') {
      const trimmedVal = rawVal.trim();
      if (trimmedVal) {
        result[key] = trimmedVal;
      }
    } else if (Array.isArray(rawVal)) {
      const items = rawVal
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean);
      if (items.length === 1) {
        result[key] = items[0];
      } else if (items.length > 1) {
        result[key] = Array.from(new Set(items));
      }
    }
  }

  return result;
}

function extractDnsNameservers(doc: Record<string, unknown>): string[] {
  const dns = doc.dns;
  if (!isPlainObject(dns)) return [];
  const ns = dns.nameserver;
  if (!Array.isArray(ns)) return [];

  const result: string[] = [];
  const seen = new Set<string>();
  for (const item of ns) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

export function createEmptyParsedSource(sourceId: string): ParsedSourceData {
  return {
    sourceId,
    rawText: '',
    proxies: [],
    dedicatedDohs: [],
    allDnsNameservers: [],
    hosts: {},
    nodeDomains: [],
    error: null,
    formatDetected: 'empty',
  };
}

/**
 * Parses a source's YAML input.
 * Supports:
 * 1. Complete Clash / Mihomo YAML (with proxies, dns, hosts, etc.)
 * 2. Proxies-only YAML (`proxies: [...]` or top-level YAML array of proxies)
 * 3. Single proxy YAML object (`name`, `type`, `server`, `port`, ...)
 */
export function parseSourceYaml(sourceId: string, rawText: string): ParsedSourceData {
  const cleanText = rawText.replace(/^\uFEFF/, '');
  if (!cleanText.trim()) {
    return createEmptyParsedSource(sourceId);
  }

  let loaded: unknown;
  try {
    loaded = yaml.load(cleanText);
  } catch (err) {
    let errorInfo: ParseErrorInfo = {
      message: err instanceof Error ? err.message : 'YAML 解析失败',
    };
    if (err instanceof yaml.YAMLException) {
      errorInfo = {
        message: err.reason || err.message,
        line: err.mark ? err.mark.line + 1 : undefined,
        column: err.mark ? err.mark.column + 1 : undefined,
        snippet: err.mark?.snippet,
      };
    }
    return {
      sourceId,
      rawText,
      proxies: [],
      dedicatedDohs: [],
      allDnsNameservers: [],
      hosts: {},
      nodeDomains: [],
      error: errorInfo,
      formatDetected: 'empty',
    };
  }

  let proxies: RawProxy[] = [];
  let hosts: HostsMap = {};
  let allDnsNameservers: string[] = [];
  let formatDetected: ParsedSourceData['formatDetected'] = 'empty';

  if (Array.isArray(loaded)) {
    proxies = loaded.filter(isValidProxyObject);
    formatDetected = 'proxies-only';
  } else if (isPlainObject(loaded)) {
    if (Array.isArray(loaded.proxies)) {
      proxies = loaded.proxies.filter(isValidProxyObject);
      const keys = Object.keys(loaded);
      formatDetected = keys.length === 1 && keys[0] === 'proxies' ? 'proxies-only' : 'full';
    } else if (isValidProxyObject(loaded)) {
      proxies = [loaded];
      formatDetected = 'single-proxy';
    } else {
      formatDetected = 'full';
    }

    if (formatDetected === 'full') {
      hosts = normalizeHostsObject(loaded.hosts);
      allDnsNameservers = extractDnsNameservers(loaded);
    }
  } else if (loaded !== null && loaded !== undefined) {
    return {
      sourceId,
      rawText,
      proxies: [],
      dedicatedDohs: [],
      allDnsNameservers: [],
      hosts: {},
      nodeDomains: [],
      error: {
        message: 'YAML 顶层内容必须为 Clash 配置对象、proxies 节点列表或单个节点对象',
        line: 1,
      },
      formatDetected: 'empty',
    };
  }

  const dedicatedDohs = allDnsNameservers.filter(isDedicatedDohEntry);

  const nodeDomainSet = new Set<string>();
  for (const proxy of proxies) {
    const server = String(proxy.server ?? '').trim();
    if (isDomainName(server)) {
      nodeDomainSet.add(normalizeDomain(server));
    }
  }

  return {
    sourceId,
    rawText,
    proxies,
    dedicatedDohs,
    allDnsNameservers,
    hosts,
    nodeDomains: Array.from(nodeDomainSet).sort(),
    error: null,
    formatDetected,
  };
}
