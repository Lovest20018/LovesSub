import { useCallback, useMemo, useState } from 'react';
import { Header, type ActiveTab } from './components/Header';
import { Module1Sources } from './components/Module1Sources';
import { Module2NodePool } from './components/Module2NodePool';
import { Module3Groups } from './components/Module3Groups';
import { Module4Export } from './components/Module4Export';
import { StatusRibbon } from './components/StatusRibbon';
import { ToastContainer, type ToastMessage } from './components/Toast';
import { APP_SUBTITLE, APP_TITLE, PREFERENCES_FILENAME } from './constants/defaults';
import { useAppState } from './store/useAppState';
import { downloadOfflineSingleFile } from './utils/offlineDownload';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('sources');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const state = useAppState();

  const goToTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    window.scrollTo(0, 0);
  };

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts([{ id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const counts = useMemo(() => {
    let importedSources = 0;
    let hasErrors = false;
    for (const s of state.prefs.sources) {
      const parsed = state.parsedBySource[s.id];
      if (parsed?.error) hasErrors = true;
      if (parsed && parsed.proxies.length > 0) importedSources += 1;
    }
    const enabledNodes = state.poolNodes.filter((n) => n.enabled).length;
    return {
      importedSources,
      totalSources: state.prefs.sources.length,
      enabledNodes,
      totalNodes: state.poolNodes.length,
      emittedGroups: state.mergeResult.emittedGroupCount,
      hasErrors,
    };
  }, [state.prefs.sources, state.parsedBySource, state.poolNodes, state.mergeResult.emittedGroupCount]);

  const handleLoadDemo = () => {
    state.loadDemoData();
    notify('success', '已载入三源脱敏演示数据（自建节点 + 订阅来源 A + 订阅来源 B）');
  };

  const handleDownloadOffline = async () => {
    const outcome = await downloadOfflineSingleFile();
    notify(outcome.level, outcome.message);
  };

  const handleExportPrefs = () => {
    const json = state.exportPreferencesJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = PREFERENCES_FILENAME;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    notify('success', '已导出非敏感结构偏好 JSON');
  };

  const handleImportPrefs = (jsonText: string) => {
    const res = state.importPreferencesJson(jsonText);
    if (res.ok) {
      notify('success', '偏好配置已导入并生效');
    } else {
      notify('error', `偏好导入失败：${res.error}`);
    }
  };

  const handleResetPrefs = () => {
    state.resetPreferencesToDefaults();
    notify('info', '已恢复默认结构偏好设定');
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        activeTab={activeTab}
        onTabChange={goToTab}
        isDark={state.resolvedDark}
        onToggleTheme={state.cycleTheme}
        onLoadDemo={handleLoadDemo}
        onDownloadOffline={() => {
          void handleDownloadOffline();
        }}
        onExportPrefs={handleExportPrefs}
        onImportPrefs={handleImportPrefs}
        onResetPrefs={handleResetPrefs}
        counts={counts}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 py-5">
        <StatusRibbon
          mergeResult={state.mergeResult}
          totalPoolCount={state.poolNodes.length}
        />

        {activeTab === 'sources' && (
          <Module1Sources
            sources={state.prefs.sources}
            rawYamlBySource={state.rawYamlBySource}
            parsedBySource={state.parsedBySource}
            onChangeYaml={state.setSourceRawYaml}
            onAddSource={(src) => {
              state.addSource(src);
              notify('success', `已添加来源「${src.name}」`);
            }}
            onUpdateSource={state.updateSource}
            onMoveSource={state.moveSource}
            onDeleteSource={(id) => {
              state.deleteSource(id);
              notify('info', '已删除订阅来源');
            }}
            onLoadDemo={handleLoadDemo}
            onClearAll={() => {
              state.clearAllImportedData();
              notify('info', '已清空全部导入的 YAML 数据');
            }}
            onNextStep={() => goToTab('nodes')}
          />
        )}

        {activeTab === 'nodes' && (
          <Module2NodePool
            sources={state.prefs.sources}
            regions={state.prefs.regions}
            poolNodes={state.poolNodes}
            excludeInfoRegex={state.prefs.excludeInfoRegex}
            settings={state.prefs.settings}
            onChangeExcludeInfoRegex={state.setExcludeInfoRegex}
            onToggleNode={state.toggleNodeEnabled}
            onRenameNode={state.renameNode}
            onUncheckAllInfoNodes={() => {
              state.uncheckAllInfoNodes();
              notify('success', '已取消勾选所有匹配的疑似信息节点');
            }}
            onBatchNodes={state.batchUpdateNodesEnabled}
            onUpdateSettings={state.updateSettings}
            onLoadDemo={handleLoadDemo}
            onGoToSources={() => goToTab('sources')}
            onNextStep={() => goToTab('groups')}
          />
        )}

        {activeTab === 'groups' && (
          <Module3Groups
            sources={state.prefs.sources}
            poolNodes={state.poolNodes}
            regions={state.prefs.regions}
            mainGroupCandidates={state.prefs.mainGroupCandidates}
            routingGroups={state.prefs.routingGroups}
            customRulesText={state.prefs.customRulesText}
            settings={state.prefs.settings}
            mergeResult={state.mergeResult}
            onAddRegion={(r) => {
              state.addRegion(r);
              notify('success', `已添加地区分组「${r.baseName}」`);
            }}
            onUpdateRegion={state.updateRegion}
            onDeleteRegion={(id) => {
              state.deleteRegion(id);
              notify('info', '已删除地区分组');
            }}
            onUpdateSource={state.updateSource}
            onUpdateSettings={state.updateSettings}
            onSetMainGroupCandidates={state.setMainGroupCandidates}
            onAddRoutingGroup={state.addRoutingGroup}
            onUpdateRoutingGroup={state.updateRoutingGroup}
            onDeleteRoutingGroup={state.deleteRoutingGroup}
            onChangeCustomRules={state.setCustomRulesText}
            onNextStep={() => goToTab('export')}
          />
        )}

        {activeTab === 'export' && (
          <Module4Export
            settings={state.prefs.settings}
            mergeResult={state.mergeResult}
            onUpdateSettings={state.updateSettings}
            onExportPrefs={handleExportPrefs}
            onImportPrefs={handleImportPrefs}
            onResetPrefs={handleResetPrefs}
            onNotify={notify}
          />
        )}
      </main>

      <footer className="space-y-0.5 border-t border-slate-200/70 px-4 py-4 text-center text-[11px] text-slate-500 dark:border-slate-800/70 dark:text-slate-400">
        <p className="font-medium">{APP_TITLE}</p>
        <p>{APP_SUBTITLE}</p>
      </footer>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
