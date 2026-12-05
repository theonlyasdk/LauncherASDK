import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  ExternalLink,
  EyeOff,
  FolderOpen,
  MoreHorizontal,
  PackageOpen,
  Play,
  RefreshCw,
  Square,
  Terminal,
} from 'lucide-react';
import {
  ALL_FRAMEWORKS,
  FRAMEWORK_LABELS,
  type AppEntry,
  type DownloadProgress,
  type Framework,
} from '../types';
import { StatusChip } from './StatusChip';

interface AppGridProps {
  apps: AppEntry[];
  loading: boolean;
  launchingId: string | null;
  downloadProgress: DownloadProgress | null;
  onSelectApp: (app: AppEntry) => void;
  onLaunchApp: (id: string) => void;
  onStopApp: (id: string) => void;
  onUpdateRelease: (id: string) => void;
  onOpenOutput: (app: AppEntry) => void;
  onOpenSavedFolder: (id: string) => void;
  onOpenUrl: (url: string) => void;
  onRecategorize: (id: string, framework: Framework) => void;
  onHideApp: (id: string) => void;
  onScanGitHub: () => void;
}

function formatMiddleTruncate(value: string, maxLen = 36): string {
  if (value.length <= maxLen) return value;
  const keep = Math.floor((maxLen - 1) / 2);
  return `${value.slice(0, keep)}…${value.slice(value.length - keep)}`;
}

function formatBytes(bytes?: number | null): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export const AppGrid: React.FC<AppGridProps> = ({
  apps,
  loading,
  launchingId,
  downloadProgress,
  onSelectApp,
  onLaunchApp,
  onStopApp,
  onUpdateRelease,
  onOpenOutput,
  onOpenSavedFolder,
  onOpenUrl,
  onRecategorize,
  onHideApp,
  onScanGitHub,
}) => {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: PointerEvent) => {
      if (gridRef.current && !gridRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    window.addEventListener('pointerdown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('pointerdown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  if (loading && apps.length === 0) {
    return (
      <div className="app-grid" aria-busy="true" aria-label="Loading GitHub repositories">
        {Array.from({ length: 8 }).map((_, idx) => (
          <div key={idx} className="app-card">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="skeleton-block" style={{ width: '58%', height: 22 }} />
              <div className="skeleton-block" style={{ width: '42%', height: 16 }} />
            </div>
            <div className="skeleton-block" style={{ width: '68%', height: 16 }} />
            <div className="app-card-footer">
              <div style={{ display: 'inline-flex', gap: 8 }}>
                <div className="skeleton-block" style={{ width: 108, height: 36, borderRadius: 6 }} />
                <div className="skeleton-block" style={{ width: 36, height: 36, borderRadius: 6 }} />
              </div>
              <div className="skeleton-block" style={{ width: 84, height: 28, borderRadius: 100 }} />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (apps.length === 0) {
    return (
      <div className="empty-state">
        <PackageOpen size={48} strokeWidth={1.25} className="empty-state-icon" aria-hidden="true" />
        <h2 className="empty-state-title">No applications found</h2>
        <p className="empty-state-desc">
          Adjust your framework or status filter, or scan GitHub to fetch releases.
        </p>
        <button type="button" className="btn-square" onClick={onScanGitHub}>
          <RefreshCw size={16} strokeWidth={1.75} />
          <span>Scan GitHub</span>
        </button>
      </div>
    );
  }

  return (
    <div className="app-grid" ref={gridRef}>
      {apps.map((app) => {
        const isRunning = app.status === 'running';
        const isBusy = launchingId === app.id;
        const isInstalled = Boolean(app.installedExe);
        const menuOpen = openMenuId === app.id;

        const primaryTarget = `${app.githubRepo}${app.releaseTag ? ` (${app.releaseTag})` : ''}`;
        const sizeLabel = formatBytes(app.sizeBytes);
        const metaParts = [
          app.pid ? `PID ${app.pid}` : FRAMEWORK_LABELS[app.framework],
          app.lastDurationMs ? `${app.lastDurationMs}ms` : null,
          sizeLabel,
        ].filter(Boolean);
        const metaText = metaParts.join(' · ');

        return (
          <article
            key={app.id}
            className="app-card"
            onClick={() => onSelectApp(app)}
          >
            <div className="app-card-top">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                <h2 className="app-card-title">{app.name}</h2>
                <span
                  className="tabular-nums"
                  style={{
                    fontFamily: 'var(--font-ui)',
                    fontSize: '14px',
                    lineHeight: '20px',
                    color: 'var(--text-muted)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {metaText}
                </span>
              </div>
            </div>

            <div className="app-card-repo" title={`GitHub release: ${app.githubRepo}`}>
              {formatMiddleTruncate(primaryTarget)}
            </div>

            <div className="app-card-footer" onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              {isRunning ? (
                <button
                  type="button"
                  className="btn-square"
                  onClick={() => onStopApp(app.id)}
                >
                  <Square size={16} strokeWidth={1.75} />
                  <span>Stop</span>
                </button>
              ) : isBusy ? (
                <div
                  className="btn-progress"
                  role="progressbar"
                  aria-valuenow={Math.round(
                    downloadProgress?.appId === app.id ? downloadProgress.percent : 0,
                  )}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="btn-progress-fill"
                    style={{
                      width: `${downloadProgress?.appId === app.id ? downloadProgress.percent : 12}%`,
                    }}
                  />
                  <span className="btn-progress-label tabular-nums">
                    {downloadProgress?.appId === app.id
                      ? `${Math.round(downloadProgress.percent)}%`
                      : 'Fetching...'}
                  </span>
                </div>
              ) : isInstalled ? (
                <button
                  type="button"
                  className="btn-square"
                  onClick={() => onLaunchApp(app.id)}
                >
                  <Play size={16} strokeWidth={1.75} />
                  <span>Launch</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-square"
                  onClick={() => onLaunchApp(app.id)}
                >
                  <Download size={16} strokeWidth={1.75} />
                  <span>Download</span>
                </button>
              )}

              <div className="card-menu-wrap">
                <button
                  type="button"
                  className="btn-square-ghost"
                  title="More actions"
                  aria-label={`More actions for ${app.name}`}
                  aria-expanded={menuOpen}
                  onClick={() => setOpenMenuId(menuOpen ? null : app.id)}
                >
                  <MoreHorizontal size={16} strokeWidth={1.75} />
                </button>

                {menuOpen && (
                  <div className="card-menu-popup" role="menu">
                    <div
                      style={{
                        padding: '6px 10px 4px',
                        fontSize: '12px',
                        lineHeight: '16px',
                        color: 'var(--text-muted)',
                      }}
                    >
                      Category
                    </div>
                    <select
                      className="zoom-select"
                      aria-label={`Category for ${app.name}`}
                      value={app.framework}
                      onChange={(e) => {
                        onRecategorize(app.id, e.target.value as Framework);
                        setOpenMenuId(null);
                      }}
                      style={{ width: '100%', height: 34, marginBottom: 4 }}
                    >
                      {ALL_FRAMEWORKS.map((fw) => (
                        <option key={fw} value={fw}>
                          {FRAMEWORK_LABELS[fw]}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="sidebar-btn"
                      disabled={isBusy}
                      onClick={() => {
                        setOpenMenuId(null);
                        onUpdateRelease(app.id);
                      }}
                    >
                      <span className="sidebar-btn-left">
                        <Download size={16} strokeWidth={1.75} />
                        <span>Update Release</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="sidebar-btn"
                      onClick={() => {
                        setOpenMenuId(null);
                        onOpenUrl(`https://github.com/${app.githubRepo}`);
                      }}
                    >
                      <span className="sidebar-btn-left">
                        <ExternalLink size={16} strokeWidth={1.75} />
                        <span>Open Repo</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="sidebar-btn"
                      onClick={() => {
                        setOpenMenuId(null);
                        onOpenOutput(app);
                      }}
                    >
                      <span className="sidebar-btn-left">
                        <Terminal size={16} strokeWidth={1.75} />
                        <span>View Output</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="sidebar-btn"
                      onClick={() => {
                        setOpenMenuId(null);
                        onOpenSavedFolder(app.id);
                      }}
                    >
                      <span className="sidebar-btn-left">
                        <FolderOpen size={16} strokeWidth={1.75} />
                        <span>Open Folder</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="sidebar-btn"
                      onClick={() => {
                        setOpenMenuId(null);
                        onHideApp(app.id);
                      }}
                    >
                      <span className="sidebar-btn-left">
                        <EyeOff size={16} strokeWidth={1.75} />
                        <span>Hide from Index</span>
                      </span>
                    </button>
                  </div>
                )}
              </div>
              </div>

              <StatusChip status={app.status} />
            </div>
          </article>
        );
      })}
    </div>
  );
};
