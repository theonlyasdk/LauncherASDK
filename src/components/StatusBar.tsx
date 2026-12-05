import React from 'react';
import type { DownloadProgress } from '../types';

interface StatusBarProps {
  workspacePath: string;
  runningCount: number;
  totalCount: number;
  downloadProgress: DownloadProgress | null;
}

function formatBytesShort(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatEta(secs: number): string {
  if (secs <= 0) return '0s';
  if (secs < 60) return `${secs}s`;
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  return `${mins}m ${rem}s`;
}

export const StatusBar: React.FC<StatusBarProps> = ({
  workspacePath,
  runningCount,
  totalCount,
  downloadProgress,
}) => {
  return (
    <footer className="statusbar">
      {downloadProgress ? (
        <span className="tabular-nums" style={{ color: '#52a8ff' }}>
          Downloading {downloadProgress.appName} · {Math.round(downloadProgress.percent)}% ·{' '}
          {formatBytesShort(downloadProgress.downloadedBytes)} /{' '}
          {formatBytesShort(downloadProgress.totalBytes)} ·{' '}
          {formatBytesShort(downloadProgress.speedBps)}/s · {formatEta(downloadProgress.etaSecs)} left
        </span>
      ) : (
        <span>{workspacePath}</span>
      )}

      <span className="tabular-nums">
        {runningCount} running · {totalCount} apps
      </span>
    </footer>
  );
};
