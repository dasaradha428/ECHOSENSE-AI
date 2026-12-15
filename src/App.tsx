import React, { useCallback, useEffect, useState } from 'react';
import { api, setAuthToken } from './services/api';
import type {
  AnalysisRecord,
  DashboardStatistics,
  DatasetSample,
  DigitalTwinEquipment,
  DspSettings,
  UserProfile,
} from './types/acoustic';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { AnalysisStudioPage } from './pages/AnalysisStudioPage';
import { RealtimeMonitorPage } from './pages/RealtimeMonitorPage';
import { ClassificationPage } from './pages/ClassificationPage';
import { AnomalyDetectionPage } from './pages/AnomalyDetectionPage';
import { AudioComparisonPage } from './pages/AudioComparisonPage';
import { DigitalTwinPage } from './pages/DigitalTwinPage';
import { HealthAnalyticsPage } from './pages/HealthAnalyticsPage';
import { HistoryPage } from './pages/HistoryPage';
import { ReportsPage } from './pages/ReportsPage';
import { DatasetPage } from './pages/DatasetPage';
import { AiAssistantPage } from './pages/AiAssistantPage';
import { SettingsPage } from './pages/SettingsPage';
import { EchoAssistantDrawer } from './components/EchoAssistantDrawer';
import {
  Sidebar,
  SIDEBAR_ITEMS,
  type WorkspacePage,
} from './components/layout/Sidebar';
import { Topbar } from './components/layout/Topbar';

type ViewMode = 'landing' | 'auth' | 'workspace';

const SETTINGS_STORAGE_KEY = 'echosense_dsp_settings_v1';

export default function App() {
  const [viewMode, setViewMode] = useState<ViewMode>('landing');
  const [activePage, setActivePage] = useState<WorkspacePage>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [historyRecords, setHistoryRecords] = useState<AnalysisRecord[]>([]);
  const [activeRecord, setActiveRecord] = useState<AnalysisRecord | null>(null);
  const [dashboardStats, setDashboardStats] = useState<DashboardStatistics | null>(null);
  const [datasetSamples, setDatasetSamples] = useState<DatasetSample[]>([]);
  const [twins, setTwins] = useState<DigitalTwinEquipment[]>([]);
  const [modelsStatus, setModelsStatus] = useState<{
    activeEngine: {
      name: string;
      version: string;
      mode: string;
      status: string;
      isExternallyValidated: boolean;
      userLabeledSamples: number;
    };
    integrations: {
      expressApi: { connected: boolean; label: string };
      geminiAssistant: { connected: boolean; label: string };
      pythonFastApiService: { connected: boolean; label: string; note: string };
    };
  } | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  const [assistantOpen, setAssistantOpen] = useState(false);
  const [comparisonContext, setComparisonContext] = useState<unknown>(null);

  const [settings, setSettings] = useState<DspSettings>(() => {
    try {
      const saved = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (saved) return JSON.parse(saved) as DspSettings;
    } catch {
      // ignore storage errors
    }
    return {
      fftSize: 1024,
      anomalyThresholdSigma: 2.2,
      saveLiveCapturesLocallyOnly: false,
    };
  });

  const handleUpdateSettings = (next: DspSettings) => {
    setSettings(next);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const refreshWorkspaceData = useCallback(async () => {
    setLoadingWorkspace(true);
    try {
      const [statsRes, histRes, dsRes, modRes, twinRes] = await Promise.all([
        api.getDashboardStats(),
        api.getHistory(),
        api.getDataset(),
        api.getModelsStatus(),
        api.getDigitalTwins(),
      ]);
      setDashboardStats(statsRes);
      setHistoryRecords(histRes.records);
      setDatasetSamples(dsRes.samples);
      setModelsStatus(modRes);
      setTwins(twinRes.twins);
      setActiveRecord((prev) => {
        if (prev) {
          const updated = histRes.records.find((r) => r.id === prev.id);
          return updated ?? prev;
        }
        return histRes.records[0] ?? null;
      });
    } catch (err) {
      console.error('Failed to sync workspace data:', err);
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  useEffect(() => {
    if (viewMode === 'workspace') {
      refreshWorkspaceData();
    }
  }, [viewMode, refreshWorkspaceData]);

  const handleAuthSuccess = (token: string, profile: UserProfile) => {
    setAuthToken(token);
    setUser(profile);
    setViewMode('workspace');
    setActivePage('dashboard');
  };

  const handleLogout = async () => {
    await api.logout().catch(() => {});
    setAuthToken(null);
    setUser(null);
    setViewMode('landing');
  };

  const handleRecordCreated = (record: AnalysisRecord) => {
    setActiveRecord(record);
    setHistoryRecords((prev) => [record, ...prev.filter((r) => r.id !== record.id)]);
    refreshWorkspaceData();
  };

  const handleDeleteRecord = async (id: string) => {
    await api.deleteAnalysis(id);
    setHistoryRecords((prev) => prev.filter((r) => r.id !== id));
    if (activeRecord?.id === id) {
      setActiveRecord(null);
    }
    refreshWorkspaceData();
  };

  if (viewMode === 'landing') {
    return (
      <LandingPage
        onLaunchStudio={() => {
          setViewMode('workspace');
          setActivePage('studio');
        }}
        onOpenAuth={() => setViewMode('auth')}
      />
    );
  }

  if (viewMode === 'auth') {
    return (
      <AuthPage
        onSuccess={handleAuthSuccess}
        onBack={() => setViewMode('landing')}
      />
    );
  }

  const pageTitle =
    activePage === 'history'
      ? 'Analysis History'
      : (SIDEBAR_ITEMS.find((i) => i.id === activePage)?.label ?? 'Overview');

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#172033] flex">
      <Sidebar
        activePage={activePage}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onSelectPage={(page) => setActivePage(page)}
        onOpenLanding={() => setViewMode('landing')}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <Topbar
          pageTitle={pageTitle}
          user={user}
          records={historyRecords}
          activeRecord={activeRecord}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onSelectRecord={(rec) => setActiveRecord(rec)}
          onNavigate={(page) => setActivePage(page)}
          onOpenAuth={() => setViewMode('auth')}
          onLogout={handleLogout}
        />

        <main className="flex-1 p-5 sm:p-6 lg:p-8 max-w-[1480px] w-full mx-auto">
          {activePage === 'dashboard' && (
            <DashboardPage
              stats={dashboardStats}
              twins={twins}
              loading={loadingWorkspace}
              modelsStatus={modelsStatus}
              onSelectRecord={(rec) => setActiveRecord(rec)}
              onNavigate={(p) => setActivePage(p)}
            />
          )}

          {activePage === 'studio' && (
            <AnalysisStudioPage
              activeRecord={activeRecord}
              twins={twins}
              settings={settings}
              onAnalysisComplete={handleRecordCreated}
              onAskAssistant={() => {
                setComparisonContext(null);
                setAssistantOpen(true);
              }}
              onNavigate={(p) => setActivePage(p)}
            />
          )}

          {activePage === 'classification' && (
            <ClassificationPage
              activeRecord={activeRecord}
              onSelectRecord={(rec) => setActiveRecord(rec)}
              onAskAssistant={() => {
                setComparisonContext(null);
                setAssistantOpen(true);
              }}
              onNavigate={(p) => setActivePage(p)}
            />
          )}

          {activePage === 'anomaly' && (
            <AnomalyDetectionPage
              activeRecord={activeRecord}
              historyRecords={historyRecords}
              onSelectRecord={(rec) => setActiveRecord(rec)}
              onAskAssistant={() => {
                setComparisonContext(null);
                setAssistantOpen(true);
              }}
              onNavigate={(p) => setActivePage(p)}
            />
          )}

          {activePage === 'monitor' && (
            <RealtimeMonitorPage
              settings={settings}
              onSavedRecord={handleRecordCreated}
            />
          )}

          {activePage === 'compare' && (
            <AudioComparisonPage
              historyRecords={historyRecords}
              settings={settings}
              onNewRecord={handleRecordCreated}
              onAskAssistantWithComparison={(ctx) => {
                setComparisonContext(ctx);
                setAssistantOpen(true);
              }}
            />
          )}

          {activePage === 'twin' && (
            <DigitalTwinPage
              twins={twins}
              historyRecords={historyRecords}
              onRefresh={refreshWorkspaceData}
            />
          )}

          {activePage === 'health' && (
            <HealthAnalyticsPage
              records={historyRecords}
              twins={twins}
              onSelectRecord={(rec) => {
                setActiveRecord(rec);
                setActivePage('studio');
              }}
            />
          )}

          {activePage === 'dataset' && (
            <DatasetPage
              samples={datasetSamples}
              settings={settings}
              onRefresh={refreshWorkspaceData}
            />
          )}

          {activePage === 'reports' && (
            <ReportsPage
              records={historyRecords}
              activeRecord={activeRecord}
              onSelectRecord={(rec) => setActiveRecord(rec)}
              onDeleteRecord={handleDeleteRecord}
              onNavigate={(p) => setActivePage(p)}
            />
          )}

          {activePage === 'history' && (
            <HistoryPage
              records={historyRecords}
              onInspect={(rec) => setActiveRecord(rec)}
              onDelete={handleDeleteRecord}
              onNavigate={(p) => setActivePage(p)}
            />
          )}

          {activePage === 'assistant' && (
            <AiAssistantPage
              records={historyRecords}
              activeRecord={activeRecord}
              onSelectRecord={(rec) => setActiveRecord(rec)}
              onNavigate={(p) => setActivePage(p)}
            />
          )}

          {activePage === 'settings' && (
            <SettingsPage
              user={user}
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              onUserUpdated={(u) => setUser(u)}
              onOpenAuth={() => setViewMode('auth')}
            />
          )}
        </main>
      </div>

      {/* Global Quick ECHO ASSISTANT Slide-Over */}
      <EchoAssistantDrawer
        isOpen={assistantOpen}
        onClose={() => setAssistantOpen(false)}
        activeRecord={activeRecord}
        comparisonContext={comparisonContext}
      />
    </div>
  );
}
