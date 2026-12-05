import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Layers, SlidersHorizontal } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import {
  FRAMEWORK_LABELS,
  type AppEntry,
  type DownloadProgress,
  type EventSpan,
  type Framework,
} from './types';
import { TopBar, type ViewMode } from './components/TopBar';
import { Sidebar } from './components/Sidebar';
import { AppGrid } from './components/AppGrid';
import { EventStreamTable } from './components/EventStreamTable';
import { OutputDialog } from './components/OutputDialog';
import { SortDialog } from './components/SortDialog';
import { StatusBar } from './components/StatusBar';

const DEFAULT_GITHUB_OWNER = 'theonlyasdk';

const isTauriEnv = (): boolean =>
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

const PREVIEW_SAMPLE_APPS: AppEntry[] = [
  {
    id: 'wublet',
    name: 'wublet',
    framework: 'tauri',
    description: 'Tauri desktop application',
    githubRepo: 'theonlyasdk/wublet',
    releaseTag: 'v0.1.3',
    installedExe: 'C:\\Users\\User\\AppData\\Local\\ASDK\\LauncherASDK\\SavedApps\\wublet\\v0.1.3\\wublet.exe',
    sizeBytes: 42_500_000,
    status: 'running',
    pid: 14820,
    lastDurationMs: 38,
  },
  {
    id: 'pdf-editor',
    name: 'pdf-editor',
    framework: 'tauri',
    description: 'Tauri desktop application',
    githubRepo: 'theonlyasdk/pdf-editor',
    sizeBytes: 128_400_000,
    status: 'idle',
    lastDurationMs: 44,
  },
  {
    id: 'adb-mcp',
    name: 'adb-mcp',
    framework: 'python',
    description: 'Python runtime',
    githubRepo: 'theonlyasdk/adb-mcp',
    sizeBytes: 1_450_000,
    status: 'idle',
    lastDurationMs: 19,
  },
  {
    id: 'thumbman',
    name: 'thumbman',
    framework: 'python',
    description: 'Python runtime',
    githubRepo: 'theonlyasdk/thumbman',
    sizeBytes: 3_200_000,
    status: 'idle',
    lastDurationMs: 22,
  },
  {
    id: 'vectorflow',
    name: 'vectorflow',
    framework: 'other',
    description: 'Application',
    githubRepo: 'theonlyasdk/vectorflow',
    sizeBytes: 86_900_000,
    status: 'idle',
    lastDurationMs: 31,
  },
  {
    id: 'localmodelstudio',
    name: 'LocalModelStudio',
    framework: 'cli',
    description: 'PowerShell script application',
    githubRepo: 'theonlyasdk/LocalModelStudio',
    sizeBytes: 640_000,
    status: 'idle',
    lastDurationMs: 14,
  },
];

export const App: React.FC = () => {
  const [apps, setApps] = useState<AppEntry[]>(isTauriEnv() ? [] : PREVIEW_SAMPLE_APPS);
  const [events, setEvents] = useState<EventSpan[]>([]);
  const [selectedAppId, setSelectedAppId] = useState<string | null>(
    isTauriEnv() ? null : PREVIEW_SAMPLE_APPS[0].id,
  );
  const [outputDialogOpen, setOutputDialogOpen] = useState(false);
  const [sortDialogOpen, setSortDialogOpen] = useState(false);
  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<DownloadProgress | null>(null);
  const [activeFramework, setActiveFramework] = useState<Framework | 'all'>('all');
  const [runningOnly, setRunningOnly] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const filterWrapRef = useRef<HTMLDivElement | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [zoom, setZoom] = useState<number>(1);
  const [logs, setLogs] = useState<string[]>(
    isTauriEnv()
      ? []
      : ['[SYS] Saved release v0.1.3 -> C:\\Users\\User\\AppData\\Local\\ASDK\\LauncherASDK\\SavedApps\\wublet\\v0.1.3\\wublet.exe'],
  );
  const [scanning, setScanning] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const loadState = useCallback(async () => {
    if (!isTauriEnv()) return;
    try {
      const [fetchedApps, fetchedEvents] = await Promise.all([
        invoke<AppEntry[]>('get_apps'),
        invoke<EventSpan[]>('get_event_stream'),
      ]);
      setApps(fetchedApps);
      setEvents(fetchedEvents);
      if (fetchedApps.length > 0) {
        setSelectedAppId((prev) => prev ?? fetchedApps[0].id);
      }
    } catch (err) {
      setErrorBanner(String(err));
    }
  }, []);

  const handleScanGitHub = useCallback(async () => {
    if (!isTauriEnv()) return;
    setScanning(true);
    setErrorBanner(null);
    try {
      const scanned = await invoke<AppEntry[]>('scan_github_owner', {
        owner: DEFAULT_GITHUB_OWNER,
      });
      setApps(scanned);
      if (scanned.length > 0) {
        setSelectedAppId((prev) => prev ?? scanned[0].id);
      }
    } catch (err) {
      setErrorBanner(String(err));
    } finally {
      setScanning(false);
    }
  }, []);

  useEffect(() => {
    if (!isTauriEnv()) return;
    invoke<AppEntry[]>('get_apps')
      .then((initial) => {
        if (initial.length > 0) {
          setApps(initial);
          setSelectedAppId(initial[0].id);
        }
        return handleScanGitHub();
      })
      .catch((err) => setErrorBanner(String(err)));
  }, [handleScanGitHub]);

  useEffect(() => {
    if (!isTauriEnv()) return;
    const timer = setInterval(() => {
      loadState();
      if (outputDialogOpen && selectedAppId) {
        invoke<string[]>('get_process_logs', { id: selectedAppId })
          .then(setLogs)
          .catch(() => {});
      }
    }, 1500);
    return () => clearInterval(timer);
  }, [loadState, outputDialogOpen, selectedAppId]);

  useEffect(() => {
    if (!isTauriEnv() || !selectedAppId) return;
    invoke<string[]>('get_process_logs', { id: selectedAppId })
      .then(setLogs)
      .catch(() => {});
  }, [selectedAppId]);

  useEffect(() => {
    const handleOutside = (e: PointerEvent) => {
      if (filterWrapRef.current && !filterWrapRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFilterOpen(false);
    };
    window.addEventListener('pointerdown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('pointerdown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  useEffect(() => {
    if (!isTauriEnv()) return;
    const unlistenPromise = listen<DownloadProgress>('download-progress', (event) => {
      setDownloadProgress(event.payload);
    });
    return () => {
      unlistenPromise.then((unlisten) => unlisten());
    };
  }, []);

  const handleZoomChange = async (nextZoom: number) => {
    setZoom(nextZoom);
    if (isTauriEnv()) {
      try {
        await getCurrentWebview().setZoom(nextZoom);
      } catch (err) {
        setErrorBanner(String(err));
      }
    }
  };

  const handleLaunchApp = async (id: string) => {
    setErrorBanner(null);
    setSelectedAppId(id);
    setLaunchingId(id);
    if (!isTauriEnv()) {
      setLaunchingId(null);
      return;
    }
    try {
      const span = await invoke<EventSpan>('launch_app', { id });
      setEvents((prev) => [span, ...prev]);
      await loadState();
    } catch (err) {
      setErrorBanner(String(err));
      await loadState();
    } finally {
      setLaunchingId(null);
      setDownloadProgress(null);
    }
  };

  const handleUpdateRelease = async (id: string) => {
    setErrorBanner(null);
    setSelectedAppId(id);
    setLaunchingId(id);
    if (!isTauriEnv()) {
      setLaunchingId(null);
      return;
    }
    try {
      await invoke<AppEntry>('update_release', { id });
      await loadState();
      setOutputDialogOpen(true);
    } catch (err) {
      setErrorBanner(String(err));
    } finally {
      setLaunchingId(null);
      setDownloadProgress(null);
    }
  };

  const handleStopApp = async (id: string) => {
    setErrorBanner(null);
    if (!isTauriEnv()) return;
    try {
      await invoke('stop_app', { id });
      await loadState();
    } catch (err) {
      setErrorBanner(String(err));
    }
  };

  const handleOpenOutput = (app: AppEntry) => {
    setSelectedAppId(app.id);
    setOutputDialogOpen(true);
  };

  const handleRecategorize = async (id: string, framework: Framework) => {
    setErrorBanner(null);
    if (!isTauriEnv()) {
      setApps((prev) =>
        prev.map((a) => (a.id === id ? { ...a, framework } : a)),
      );
      return;
    }
    try {
      const updated = await invoke<AppEntry[]>('set_app_category', {
        id,
        framework,
      });
      setApps(updated);
    } catch (err) {
      setErrorBanner(String(err));
    }
  };

  const handleHideApp = async (id: string) => {
    setErrorBanner(null);
    if (!isTauriEnv()) {
      setApps((prev) => prev.filter((a) => a.id !== id));
      return;
    }
    try {
      const updated = await invoke<AppEntry[]>('hide_app', { id });
      setApps(updated);
    } catch (err) {
      setErrorBanner(String(err));
    }
  };

  const handleOpenUrl = (url: string) => {
    if (isTauriEnv()) {
      invoke('open_url', { url }).catch((err) => setErrorBanner(String(err)));
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const filteredApps = apps.filter((app) => {
    const matchesFramework =
      activeFramework === 'all' || app.framework === activeFramework;
    const matchesRunning = !runningOnly || app.status === 'running';
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      q === '' ||
      app.name.toLowerCase().includes(q) ||
      app.githubRepo.toLowerCase().includes(q);
    return matchesFramework && matchesRunning && matchesSearch;
  });

  const selectedApp = apps.find((a) => a.id === selectedAppId) ?? null;
  const runningCount = apps.filter((a) => a.status === 'running').length;
  const stageHeading =
    activeFramework === 'all' ? 'All Applications' : `${FRAMEWORK_LABELS[activeFramework]} Applications`;

  return (
    <div className="launcher-shell">
      <TopBar
        searchQuery={searchQuery}
        viewMode={viewMode}
        scanning={scanning}
        zoom={zoom}
        onSearchChange={setSearchQuery}
        onViewModeChange={setViewMode}
        onScanWorkspace={handleScanGitHub}
        onZoomChange={handleZoomChange}
      />

      <div className="workspace-body">
        <Sidebar
          apps={apps}
          activeFramework={activeFramework}
          onSelectFramework={setActiveFramework}
        />

        <main className="main-stage">
          <div className="stage-scroll">
            {errorBanner && (
              <div
                role="alert"
                style={{
                  border: '1px solid rgba(237, 237, 237, 0.22)',
                  backgroundColor: 'var(--bg-card)',
                  borderRadius: 8,
                  padding: '12px 16px',
                  marginBottom: 16,
                  fontFamily: 'var(--font-ui)',
                  fontSize: 'var(--fs-body)',
                  lineHeight: 'var(--lh-body)',
                  color: '#ededed',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                  <AlertCircle size={18} strokeWidth={1.75} style={{ flexShrink: 0 }} />
                  <span>{errorBanner}</span>
                </span>
                <div style={{ display: 'inline-flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn-square-ghost"
                    onClick={handleScanGitHub}
                  >
                    Retry
                  </button>
                  <button
                    type="button"
                    className="btn-square-ghost"
                    onClick={() => setErrorBanner(null)}
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            <div className="stage-header">
              <h1 className="stage-title">{stageHeading}</h1>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <button
                  type="button"
                  className="btn-square-ghost"
                  onClick={() => setSortDialogOpen(true)}
                >
                  <Layers size={16} strokeWidth={1.75} />
                  <span>Sort</span>
                </button>

                <div className="filter-wrap" ref={filterWrapRef}>
                <button
                  type="button"
                  className={`btn-square-ghost ${runningOnly ? 'btn-square-ghost--active' : ''}`}
                  onClick={() => setFilterOpen((v) => !v)}
                  aria-expanded={filterOpen}
                >
                  <SlidersHorizontal size={16} strokeWidth={1.75} />
                  <span>{runningOnly ? `Running (${runningCount})` : 'Filter'}</span>
                </button>

                {filterOpen && (
                  <div className="filter-popup" role="menu" aria-label="Status filter">
                    <button
                      type="button"
                      className={`sidebar-btn ${!runningOnly ? 'sidebar-btn--active' : ''}`}
                      onClick={() => {
                        setRunningOnly(false);
                        setFilterOpen(false);
                      }}
                    >
                      <span>All Statuses</span>
                      <span className="tabular-nums">{apps.length}</span>
                    </button>
                    <button
                      type="button"
                      className={`sidebar-btn ${runningOnly ? 'sidebar-btn--active' : ''}`}
                      onClick={() => {
                        setRunningOnly(true);
                        setFilterOpen(false);
                      }}
                    >
                      <span className="sidebar-btn-left">
                        <span className="v-chip-dot v-chip-dot--pass" aria-hidden="true" />
                        <span>Running Only</span>
                      </span>
                      <span className="tabular-nums">{runningCount}</span>
                    </button>
                  </div>
                )}
              </div>
              </div>
            </div>

            {viewMode === 'grid' ? (
              <AppGrid
                apps={filteredApps}
                loading={scanning}
                launchingId={launchingId}
                downloadProgress={downloadProgress}
                onSelectApp={(app) => setSelectedAppId(app.id)}
                onLaunchApp={handleLaunchApp}
                onStopApp={handleStopApp}
                onUpdateRelease={handleUpdateRelease}
                onOpenOutput={handleOpenOutput}
                onOpenSavedFolder={(id) => invoke('open_saved_folder', { id })}
                onOpenUrl={handleOpenUrl}
                onRecategorize={handleRecategorize}
                onHideApp={handleHideApp}
                onScanGitHub={handleScanGitHub}
              />
            ) : (
              <EventStreamTable
                apps={filteredApps}
                events={events}
                launchingId={launchingId}
                downloadProgress={downloadProgress}
                onSelectApp={(app) => setSelectedAppId(app.id)}
                onLaunchApp={handleLaunchApp}
                onStopApp={handleStopApp}
                onUpdateRelease={handleUpdateRelease}
                onOpenOutput={handleOpenOutput}
                onOpenSavedFolder={(id) => invoke('open_saved_folder', { id })}
              />
            )}
          </div>
        </main>
      </div>

      <StatusBar
        workspacePath={`GitHub · ${DEFAULT_GITHUB_OWNER}`}
        runningCount={runningCount}
        totalCount={apps.length}
        downloadProgress={downloadProgress}
      />

      <OutputDialog
        open={outputDialogOpen}
        app={selectedApp}
        logs={logs}
        onClose={() => setOutputDialogOpen(false)}
      />

      <SortDialog
        open={sortDialogOpen}
        apps={apps}
        onClose={() => setSortDialogOpen(false)}
        onAssignCategory={handleRecategorize}
        onHideApp={handleHideApp}
      />
    </div>
  );
};

export default App;
