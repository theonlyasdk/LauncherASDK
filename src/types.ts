export type Framework =
  | 'tauri'
  | 'python'
  | 'android'
  | 'extension'
  | 'mcp_server'
  | 'web_app'
  | 'library'
  | 'windows_app'
  | 'linux_app'
  | 'lazarus'
  | 'antigravity_plugin'
  | 'golang'
  | 'cli'
  | 'other';

export type AppStatus = 'idle' | 'running' | 'error';

export interface AppEntry {
  id: string;
  name: string;
  framework: Framework;
  description: string;
  githubRepo: string;
  homepageUrl?: string | null;
  releaseTag?: string | null;
  installedExe?: string | null;
  sizeBytes?: number | null;
  status: AppStatus;
  pid?: number | null;
  lastLaunchedAt?: number | null;
  lastDurationMs?: number | null;
}

export interface DownloadProgress {
  appId: string;
  appName: string;
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
  speedBps: number;
  etaSecs: number;
}

export interface EventSpan {
  id: string;
  appId: string;
  appName: string;
  framework: Framework;
  startOffsetPct: number;
  durationPct: number;
  durationMs: number;
  status: AppStatus;
  timestamp: number;
  logExcerpt: string;
}

export const FRAMEWORK_LABELS: Record<Framework, string> = {
  tauri: 'Tauri',
  python: 'Python',
  android: 'Android',
  extension: 'Extensions',
  mcp_server: 'MCP Servers',
  web_app: 'Web Apps',
  library: 'Libraries',
  windows_app: 'Windows Apps',
  linux_app: 'Linux Apps',
  lazarus: 'Lazarus Apps',
  antigravity_plugin: 'Antigravity Plugins',
  golang: 'Golang Apps',
  cli: 'CLI',
  other: 'Other',
};

export const ALL_FRAMEWORKS: Framework[] = [
  'tauri',
  'python',
  'android',
  'extension',
  'mcp_server',
  'web_app',
  'library',
  'windows_app',
  'linux_app',
  'lazarus',
  'antigravity_plugin',
  'golang',
  'cli',
  'other',
];
