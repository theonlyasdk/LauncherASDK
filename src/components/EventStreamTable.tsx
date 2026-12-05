import React from 'react';
import { Download, FolderOpen, Play, Square, Terminal } from 'lucide-react';
import {
  FRAMEWORK_LABELS,
  type AppEntry,
  type DownloadProgress,
  type EventSpan,
} from '../types';
import { StatusChip } from './StatusChip';

interface EventStreamTableProps {
  apps: AppEntry[];
  events: EventSpan[];
  launchingId: string | null;
  downloadProgress: DownloadProgress | null;
  onSelectApp: (app: AppEntry) => void;
  onLaunchApp: (id: string) => void;
  onStopApp: (id: string) => void;
  onUpdateRelease: (id: string) => void;
  onOpenOutput: (app: AppEntry) => void;
  onOpenSavedFolder: (id: string) => void;
}

export const EventStreamTable: React.FC<EventStreamTableProps> = ({
  apps,
  events,
  launchingId,
  downloadProgress,
  onSelectApp,
  onLaunchApp,
  onStopApp,
  onUpdateRelease,
  onOpenOutput,
  onOpenSavedFolder,
}) => {
  return (
    <div
      tabIndex={0}
      role="region"
      aria-labelledby="app-stream-caption"
      className="table-wrapper"
    >
      <table className="stream-table">
        <caption id="app-stream-caption" style={{ display: 'none' }}>
          LauncherASDK Applications
        </caption>
        <thead>
          <tr>
            <th scope="col">Application</th>
            <th scope="col">Timeline</th>
            <th scope="col">Status</th>
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {apps.length === 0 ? (
            <tr>
              <td colSpan={4} style={{ textAlign: 'center', padding: 32 }}>
                No applications match this filter.
              </td>
            </tr>
          ) : (
            apps.map((app, index) => {
              const latestSpan = events.find((e) => e.appId === app.id);
              const isRunning = app.status === 'running';
              const isBusy = launchingId === app.id;
              const isInstalled = Boolean(app.installedExe);

              const offsetPct = latestSpan?.startOffsetPct ?? ((index * 11) % 68);
              const widthPct =
                latestSpan?.durationPct ??
                (isRunning ? 26 : app.lastDurationMs ? 14 : 10);

              return (
                <tr key={app.id} onClick={() => onSelectApp(app)}>
                  <th scope="row">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <span
                        style={{
                          color: '#ffffff',
                          fontSize: 'var(--fs-subtitle)',
                          lineHeight: 'var(--lh-subtitle)',
                        }}
                      >
                        {app.name}
                      </span>
                      <span
                        style={{
                          color: 'var(--text-muted)',
                          fontSize: 'var(--fs-body)',
                          lineHeight: 'var(--lh-body)',
                        }}
                      >
                        {FRAMEWORK_LABELS[app.framework]} · {app.githubRepo}
                      </span>
                    </div>
                  </th>

                  <td style={{ minWidth: 160 }}>
                    <div className="timeline-track" title="Relative timeline">
                      <div
                        className={`timeline-bar ${isRunning ? 'timeline-bar--active' : ''}`}
                        style={{
                          left: `${offsetPct}%`,
                          width: `${widthPct}%`,
                        }}
                      />
                    </div>
                  </td>

                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <StatusChip status={app.status} />
                      {app.lastDurationMs ? (
                        <span className="tabular-nums">{app.lastDurationMs}ms</span>
                      ) : null}
                    </div>
                  </td>

                  <td onClick={(e) => e.stopPropagation()}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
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
                        <div className="btn-progress">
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

                      <div className="btn-group">
                        <button
                          type="button"
                          className="btn-square-ghost"
                          title="Update Release"
                          aria-label={`Update ${app.name} from GitHub releases`}
                          disabled={isBusy}
                          onClick={() => onUpdateRelease(app.id)}
                        >
                          <Download size={16} strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          className="btn-square-ghost"
                          title="View Output"
                          aria-label={`View ${app.name} output`}
                          onClick={() => onOpenOutput(app)}
                        >
                          <Terminal size={16} strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          className="btn-square-ghost"
                          title="Open Saved Folder"
                          aria-label={`Open ${app.name} folder`}
                          onClick={() => onOpenSavedFolder(app.id)}
                        >
                          <FolderOpen size={16} strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
};
