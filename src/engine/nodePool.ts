import type {
  NodeOverride,
  ParsedSourceData,
  PoolNode,
  RegionConfig,
  SourceConfig,
} from '../types';
import { isDomainName } from './domain';
import { compileFlexibleRegex, compileRegionMatcher } from './regex';

/**
 * Prepends source prefix to a name without stacking duplicate prefixes.
 * E.g. prefix "💎 " + name "💎 SelfHost JP" => "💎 SelfHost JP" (not "💎 💎 SelfHost JP").
 */
export function applyPrefix(rawName: string, prefix: string): string {
  const cleanName = rawName.trim();
  if (!prefix) return cleanName;
  const trimmedPrefix = prefix.trim();
  if (trimmedPrefix && cleanName.startsWith(trimmedPrefix)) {
    return cleanName;
  }
  return `${prefix}${cleanName}`;
}

export function getSourceGroupName(source: SourceConfig): string {
  return applyPrefix(source.name, source.prefix);
}

export function getNodePrefix(source: SourceConfig, index: number): string {
  if (source.nodeLabelMode === 'none') return '';
  if (source.nodeLabelMode === 'prefix') return source.prefix;
  const name = source.name.trim() || `来源${index + 1}`;
  return applyPrefix(name, source.prefix).trim() + ' · ';
}

const REGION_MODE_SUFFIXES: Record<RegionConfig['mode'], string> = {
  'url-test': '自动',
  smart: '智能',
  fallback: '故障转移',
  select: '手动',
};

export function getRegionGroupName(region: RegionConfig): string {
  if (!region.autoSuffix) {
    return (region.customName.trim() || region.baseName.trim()).trim();
  }
  const strippedBase = region.baseName
    .trim()
    .replace(/(自动|智能|手动|故障转移)$/, '')
    .trim();
  return `${strippedBase}${REGION_MODE_SUFFIXES[region.mode]}`;
}

/**
 * Builds the unified node pool across all configured sources with:
 * - non-stacking Emoji/text prefixing
 * - global name deduplication (" #2", " #3", ...)
 * - info-node flagging via editable regex
 * - live region tag preview for every node
 */
export function buildNodePool(params: {
  sources: SourceConfig[];
  parsedBySource: Record<string, ParsedSourceData>;
  nodeOverrides: Record<string, NodeOverride>;
  excludeInfoRegex: string;
  regions: RegionConfig[];
}): PoolNode[] {
  const { sources, parsedBySource, nodeOverrides, excludeInfoRegex, regions } = params;

  const { regex: infoRegex } = compileFlexibleRegex(excludeInfoRegex);

  const compiledRegions = regions.map((region) => ({
    region,
    compiled: region.matchMode === 'regex' ? compileRegionMatcher(region) : null,
    excludedSet: new Set(region.excludedNodeIds),
    manualSet: new Set(region.manualNodeIds),
  }));

  const usedNames = new Set<string>();
  const baseCounts = new Map<string, number>();
  const pool: PoolNode[] = [];

  for (const [index, source] of sources.entries()) {
    const parsed = parsedBySource[source.id];
    if (!parsed || parsed.error) continue;
    const prefix = getNodePrefix(source, index);

    parsed.proxies.forEach((rawProxy, rawIndex) => {
      const id = `${source.id}::${rawIndex}`;
      const override = nodeOverrides[id];
      const rawName = String(rawProxy.name ?? '').trim();
      const customName = override?.customName?.trim() || undefined;

      let bareName = customName || rawName;
      if (prefix && bareName.startsWith(prefix)) bareName = bareName.slice(prefix.length).trim();
      const icon = source.prefix.trim();
      if (prefix && icon && bareName.startsWith(icon + ' ')) bareName = bareName.slice(icon.length).trim();
      const desiredBase = applyPrefix(bareName || rawName, prefix);
      // A source called “US Airport” must not move its Hong Kong nodes into the US group.
      const matchName = bareName;

      let finalName = desiredBase;
      if (usedNames.has(finalName)) {
        let suffix = (baseCounts.get(desiredBase) ?? 1) + 1;
        while (usedNames.has(`${desiredBase} #${suffix}`)) {
          suffix += 1;
        }
        finalName = `${desiredBase} #${suffix}`;
        baseCounts.set(desiredBase, suffix);
      } else {
        baseCounts.set(desiredBase, 1);
      }
      usedNames.add(finalName);

      const server = String(rawProxy.server ?? '').trim();
      const port = rawProxy.port ?? '';
      const type = String(rawProxy.type ?? 'unknown').trim();
      const isInfoNode = infoRegex ? infoRegex.test(rawName) || infoRegex.test(matchName) : false;
      const enabled = override?.enabled !== undefined ? override.enabled : true;

      const matchedRegionIds: string[] = [];
      for (const item of compiledRegions) {
        if (!item.region.enabled) continue;
        if (item.region.matchMode === 'manual') {
          if (item.manualSet.has(id)) {
            matchedRegionIds.push(item.region.id);
          }
        } else if (item.compiled) {
          if (
            !item.excludedSet.has(id) &&
            item.compiled.matches(matchName, rawName)
          ) {
            matchedRegionIds.push(item.region.id);
          }
        }
      }

      pool.push({
        id,
        sourceId: source.id,
        sourceName: source.name,
        sourcePrefix: source.prefix,
        sourceColor: source.color,
        rawIndex,
        rawName,
        matchName,
        finalName,
        customName,
        type,
        server,
        port,
        isDomainServer: isDomainName(server),
        isInfoNode,
        enabled,
        matchedRegionIds,
        rawProxy,
      });
    });
  }

  return pool;
}

/**
 * Helper to create updated nodeOverrides with all info-node matches unchecked.
 */
export function buildUncheckInfoNodeOverrides(
  pool: PoolNode[],
  currentOverrides: Record<string, NodeOverride>
): Record<string, NodeOverride> {
  const next: Record<string, NodeOverride> = { ...currentOverrides };
  for (const node of pool) {
    if (node.isInfoNode) {
      next[node.id] = {
        ...next[node.id],
        enabled: false,
      };
    }
  }
  return next;
}
