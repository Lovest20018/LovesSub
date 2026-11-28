import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createDefaultPreferences,
  PREFERENCES_STORAGE_KEY,
} from '../constants/defaults';
import { DEMO_SOURCE_YAML } from '../constants/demoData';
import { buildMergedConfig } from '../engine/mergeEngine';
import { buildNodePool, buildUncheckInfoNodeOverrides } from '../engine/nodePool';
import { createEmptyParsedSource, parseSourceYaml } from '../engine/parser';
import { isValidRoutingGroupName, replaceRoutingRuleTarget } from '../engine/routingRules';
import type {
  AppPreferences,
  CandidateRef,
  ExportSettings,
  NodeOverride,
  ParsedSourceData,
  RegionConfig,
  RoutingGroupConfig,
  RoutingGroupId,
  SourceConfig,
} from '../types';
import {
  createImportedTextCheck,
  mergePreferencesSafely,
  sanitizePreferencesForPersistence,
} from './preferences';

export { mergePreferencesSafely, sanitizePreferencesForPersistence } from './preferences';

/**
 * Loads ONLY non-sensitive structural preferences from localStorage.
 * Raw subscription YAML, proxies, passwords, UUIDs, and servers are NEVER stored.
 */
function loadSavedPreferences(): AppPreferences {
  const defaults = createDefaultPreferences();
  try {
    const raw = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed: unknown = JSON.parse(raw);
    return mergePreferencesSafely(defaults, parsed);
  } catch {
    return defaults;
  }
}

export function useAppState() {
  const [prefs, setPrefs] = useState<AppPreferences>(() => loadSavedPreferences());

  // Runtime-only sensitive state (STRICTLY kept in memory, NEVER persisted to localStorage)
  const [rawYamlBySource, setRawYamlBySource] = useState<Record<string, string>>({});
  const [nodeOverrides, setNodeOverrides] = useState<Record<string, NodeOverride>>({});

  // Apply light/dark theme to <html>
  const [resolvedDark, setResolvedDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const compute = () => {
      const isDark =
        prefs.theme === 'dark' || (prefs.theme === 'system' && mq.matches);
      setResolvedDark(isDark);
      document.documentElement.classList.toggle('dark', isDark);
    };
    compute();
    mq.addEventListener('change', compute);
    return () => mq.removeEventListener('change', compute);
  }, [prefs.theme]);

  // Parse all source YAML documents in memory
  const parsedBySource = useMemo<Record<string, ParsedSourceData>>(() => {
    const map: Record<string, ParsedSourceData> = {};
    for (const source of prefs.sources) {
      const raw = rawYamlBySource[source.id] ?? '';
      map[source.id] = raw.trim()
        ? parseSourceYaml(source.id, raw)
        : createEmptyParsedSource(source.id);
    }
    return map;
  }, [prefs.sources, rawYamlBySource]);

  const checkImportedText = useMemo(() => createImportedTextCheck(parsedBySource), [parsedBySource]);
  const redactedPreferenceTexts = useRef(new Set<string>());
  const containsImportedText = useCallback((text: string) => {
    // Keep previously rejected preference text out of both outputs after the source is removed.
    if (checkImportedText(text)) redactedPreferenceTexts.current.add(text);
    return redactedPreferenceTexts.current.has(text);
  }, [checkImportedText]);

  useEffect(() => {
    try {
      const sanitized = sanitizePreferencesForPersistence(prefs, containsImportedText);
      window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      // Storage can be unavailable in private or local browsing contexts.
    }
  }, [prefs, containsImportedText]);

  // Build unified node pool
  const poolNodes = useMemo(
    () =>
      buildNodePool({
        sources: prefs.sources,
        parsedBySource,
        nodeOverrides,
        excludeInfoRegex: prefs.excludeInfoRegex,
        regions: prefs.regions,
      }),
    [prefs.sources, parsedBySource, nodeOverrides, prefs.excludeInfoRegex, prefs.regions]
  );

  // Build live merged FlClash/Mihomo config & diagnostics
  const mergeResult = useMemo(
    () =>
      buildMergedConfig({
        sources: prefs.sources,
        parsedBySource,
        poolNodes,
        regions: prefs.regions,
        mainGroupCandidates: prefs.mainGroupCandidates,
        routingGroups: prefs.routingGroups,
        customRulesText: prefs.customRulesText,
        settings: prefs.settings,
      }),
    [
      prefs.sources,
      parsedBySource,
      poolNodes,
      prefs.regions,
      prefs.mainGroupCandidates,
      prefs.routingGroups,
      prefs.customRulesText,
      prefs.settings,
    ]
  );

  // --- Source YAML actions ---
  const setSourceRawYaml = useCallback(
    (sourceId: string, text: string) => {
      setRawYamlBySource((prev) => ({ ...prev, [sourceId]: text }));

      // Reset overrides for this source and optionally auto-uncheck info nodes on import
      setNodeOverrides((prev) => {
        const cleaned: Record<string, NodeOverride> = {};
        for (const [k, v] of Object.entries(prev)) {
          if (!k.startsWith(`${sourceId}::`)) {
            cleaned[k] = v;
          }
        }
        if (prefs.settings.autoExcludeInfoOnImport && text.trim()) {
          const parsed = parseSourceYaml(sourceId, text);
          const source = prefs.sources.find((s) => s.id === sourceId);
          if (source && !parsed.error) {
            const tempPool = buildNodePool({
              sources: [source],
              parsedBySource: { [sourceId]: parsed },
              nodeOverrides: {},
              excludeInfoRegex: prefs.excludeInfoRegex,
              regions: prefs.regions,
            });
            for (const node of tempPool) {
              if (node.isInfoNode) {
                cleaned[node.id] = { enabled: false };
              }
            }
          }
        }
        return cleaned;
      });
    },
    [prefs.excludeInfoRegex, prefs.regions, prefs.settings.autoExcludeInfoOnImport, prefs.sources]
  );

  const loadDemoData = useCallback(() => {
    // Ensure the 3 default sources exist before loading demo YAML
    const defaultSources = createDefaultPreferences().sources;
    setPrefs((prev) => {
      const existingIds = new Set(prev.sources.map((s) => s.id));
      const missingDefaults = defaultSources.filter((d) => !existingIds.has(d.id));
      if (missingDefaults.length === 0) return prev;
      return {
        ...prev,
        sources: [...missingDefaults, ...prev.sources],
      };
    });

    const nextRaw: Record<string, string> = {
      selfhost: DEMO_SOURCE_YAML.selfhost,
      sub_a: DEMO_SOURCE_YAML.sub_a,
      sub_b: DEMO_SOURCE_YAML.sub_b,
    };
    setRawYamlBySource(nextRaw);

    // Pre-parse demo sources and apply auto-exclude info nodes if enabled
    const parsedDemo: Record<string, ParsedSourceData> = {};
    for (const [id, text] of Object.entries(nextRaw)) {
      parsedDemo[id] = parseSourceYaml(id, text);
    }
    const demoPool = buildNodePool({
      sources: defaultSources,
      parsedBySource: parsedDemo,
      nodeOverrides: {},
      excludeInfoRegex: prefs.excludeInfoRegex,
      regions: prefs.regions,
    });
    const nextOverrides = prefs.settings.autoExcludeInfoOnImport
      ? buildUncheckInfoNodeOverrides(demoPool, {})
      : {};
    setNodeOverrides(nextOverrides);
  }, [prefs.excludeInfoRegex, prefs.regions, prefs.settings.autoExcludeInfoOnImport]);

  const clearAllImportedData = useCallback(() => {
    setRawYamlBySource({});
    setNodeOverrides({});
  }, []);

  // --- Source CRUD actions ---
  const addSource = useCallback((source: SourceConfig) => {
    setPrefs((prev) => ({
      ...prev,
      sources: [...prev.sources, source],
      mainGroupCandidates: prev.mainGroupCandidates
        ? [...prev.mainGroupCandidates, `source:${source.id}`]
        : null,
    }));
  }, []);

  const updateSource = useCallback((sourceId: string, patch: Partial<SourceConfig>) => {
    setPrefs((prev) => ({
      ...prev,
      sources: prev.sources.map((s) => (s.id === sourceId ? { ...s, ...patch } : s)),
    }));
  }, []);

  const moveSource = useCallback((sourceId: string, direction: -1 | 1) => {
    setPrefs((prev) => {
      const idx = prev.sources.findIndex((s) => s.id === sourceId);
      const targetIdx = idx + direction;
      if (idx < 0 || targetIdx < 0 || targetIdx >= prev.sources.length) return prev;
      const nextSources = [...prev.sources];
      const [moved] = nextSources.splice(idx, 1);
      nextSources.splice(targetIdx, 0, moved);
      return {
        ...prev,
        sources: nextSources,
      };
    });
  }, []);

  const deleteSource = useCallback((sourceId: string) => {
    setPrefs((prev) => ({
      ...prev,
      sources: prev.sources.filter((s) => s.id !== sourceId),
      mainGroupCandidates: prev.mainGroupCandidates
        ? prev.mainGroupCandidates.filter((c) => c !== `source:${sourceId}`)
        : null,
      routingGroups: prev.routingGroups.map((g) => ({
        ...g,
        candidates: g.candidates.filter((c) => c !== `source:${sourceId}`),
      })),
    }));
    setRawYamlBySource((prev) => {
      const next = { ...prev };
      delete next[sourceId];
      return next;
    });
    setNodeOverrides((prev) => {
      const next: Record<string, NodeOverride> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (!k.startsWith(`${sourceId}::`)) next[k] = v;
      }
      return next;
    });
  }, []);

  // --- Node Pool actions ---
  const toggleNodeEnabled = useCallback((nodeId: string, enabled?: boolean) => {
    setNodeOverrides((prev) => {
      const current = prev[nodeId]?.enabled ?? true;
      return {
        ...prev,
        [nodeId]: {
          ...prev[nodeId],
          enabled: enabled !== undefined ? enabled : !current,
        },
      };
    });
  }, []);

  const renameNode = useCallback((nodeId: string, customName: string) => {
    setNodeOverrides((prev) => ({
      ...prev,
      [nodeId]: {
        ...prev[nodeId],
        customName: customName.trim() || undefined,
      },
    }));
  }, []);

  const uncheckAllInfoNodes = useCallback(() => {
    setNodeOverrides((prev) => buildUncheckInfoNodeOverrides(poolNodes, prev));
  }, [poolNodes]);

  const batchUpdateNodesEnabled = useCallback(
    (nodeIds: string[], mode: 'enable' | 'disable' | 'invert') => {
      setNodeOverrides((prev) => {
        const next = { ...prev };
        for (const id of nodeIds) {
          const current = next[id]?.enabled ?? true;
          const target =
            mode === 'enable' ? true : mode === 'disable' ? false : !current;
          next[id] = { ...next[id], enabled: target };
        }
        return next;
      });
    },
    []
  );

  const setExcludeInfoRegex = useCallback((regex: string) => {
    setPrefs((prev) => ({ ...prev, excludeInfoRegex: regex }));
  }, []);

  // --- Region actions ---
  const addRegion = useCallback((region: RegionConfig) => {
    setPrefs((prev) => ({
      ...prev,
      regions: [...prev.regions, region],
      mainGroupCandidates: prev.mainGroupCandidates
        ? [`region:${region.id}`, ...prev.mainGroupCandidates]
        : null,
    }));
  }, []);

  const updateRegion = useCallback((regionId: string, patch: Partial<RegionConfig>) => {
    setPrefs((prev) => ({
      ...prev,
      regions: prev.regions.map((r) => (r.id === regionId ? { ...r, ...patch } : r)),
    }));
  }, []);

  const deleteRegion = useCallback((regionId: string) => {
    setPrefs((prev) => ({
      ...prev,
      regions: prev.regions.filter((r) => r.id !== regionId),
      mainGroupCandidates: prev.mainGroupCandidates
        ? prev.mainGroupCandidates.filter((c) => c !== `region:${regionId}`)
        : null,
      routingGroups: prev.routingGroups.map((g) => ({
        ...g,
        candidates: g.candidates.filter((c) => c !== `region:${regionId}`),
      })),
    }));
  }, []);

  // --- Routing & Main Group actions ---
  const setMainGroupCandidates = useCallback((candidates: CandidateRef[] | null) => {
    setPrefs((prev) => ({ ...prev, mainGroupCandidates: candidates }));
  }, []);

  const addRoutingGroup = useCallback((group: RoutingGroupConfig) => {
    const name = group.name.trim();
    if (!isValidRoutingGroupName(name)) return;
    setPrefs((prev) => {
      if (prev.routingGroups.some((existing) => existing.id === group.id)) return prev;
      return {
        ...prev,
        routingGroups: [
          ...prev.routingGroups,
          {
            ...group,
            name,
            builtIn: false,
            placement: group.placement ?? 'after-microsoft',
            candidates: [...group.candidates],
            mrsProviders: group.mrsProviders?.map((provider) => ({ ...provider })),
          },
        ],
      };
    });
  }, []);

  const updateRoutingGroup = useCallback(
    (groupId: RoutingGroupId, patch: Partial<RoutingGroupConfig>) => {
      setPrefs((prev) => ({
        ...prev,
        routingGroups: prev.routingGroups.map((group) => {
          if (group.id !== groupId) return group;
          const editable = {
            enabled: patch.enabled ?? group.enabled,
            candidates: patch.candidates ?? group.candidates,
            extraRules: patch.extraRules ?? group.extraRules,
          };
          if (group.builtIn) return { ...group, ...editable };

          const requestedName = patch.name?.trim() ?? group.name;
          const name = isValidRoutingGroupName(requestedName) ? requestedName : group.name;
          if (name !== group.name && editable.extraRules) {
            editable.extraRules = replaceRoutingRuleTarget(editable.extraRules, group.name, name);
          }
          return {
            ...group,
            ...editable,
            name,
            placement: patch.placement ?? group.placement,
            mrsProviders: patch.mrsProviders ?? group.mrsProviders,
          };
        }),
      }));
    },
    []
  );

  const deleteRoutingGroup = useCallback((groupId: RoutingGroupId) => {
    setPrefs((prev) => ({
      ...prev,
      routingGroups: prev.routingGroups.filter((group) => group.id !== groupId || group.builtIn),
    }));
  }, []);

  const setCustomRulesText = useCallback((text: string) => {
    setPrefs((prev) => ({ ...prev, customRulesText: text }));
  }, []);

  // --- Settings & Preferences JSON actions ---
  const updateSettings = useCallback((patch: Partial<ExportSettings>) => {
    setPrefs((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const cycleTheme = useCallback(() => {
    setPrefs((prev) => {
      const nextTheme: AppPreferences['theme'] =
        prev.theme === 'light' ? 'dark' : prev.theme === 'dark' ? 'light' : resolvedDark ? 'light' : 'dark';
      return { ...prev, theme: nextTheme };
    });
  }, [resolvedDark]);

  const exportPreferencesJson = useCallback(() => {
    const sanitized = sanitizePreferencesForPersistence(prefs, containsImportedText);
    return JSON.stringify(sanitized, null, 2);
  }, [prefs, containsImportedText]);

  const importPreferencesJson = useCallback((jsonText: string): { ok: boolean; error?: string } => {
    try {
      const parsed: unknown = JSON.parse(jsonText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, error: '无效的 JSON 对象格式' };
      }
      const merged = mergePreferencesSafely(createDefaultPreferences(), parsed, containsImportedText);
      setPrefs(merged);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'JSON 解析失败',
      };
    }
  }, [containsImportedText]);

  const resetPreferencesToDefaults = useCallback(() => {
    setPrefs((prev) => ({
      ...createDefaultPreferences(),
      theme: prev.theme,
    }));
  }, []);

  return {
    prefs,
    resolvedDark,
    rawYamlBySource,
    parsedBySource,
    poolNodes,
    mergeResult,
    setSourceRawYaml,
    loadDemoData,
    clearAllImportedData,
    addSource,
    updateSource,
    moveSource,
    deleteSource,
    toggleNodeEnabled,
    renameNode,
    uncheckAllInfoNodes,
    batchUpdateNodesEnabled,
    setExcludeInfoRegex,
    addRegion,
    updateRegion,
    deleteRegion,
    setMainGroupCandidates,
    addRoutingGroup,
    updateRoutingGroup,
    deleteRoutingGroup,
    setCustomRulesText,
    updateSettings,
    cycleTheme,
    exportPreferencesJson,
    importPreferencesJson,
    resetPreferencesToDefaults,
  };
}
