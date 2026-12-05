import React from 'react';
import {
  AppWindow,
  BookOpen,
  Box,
  Code2,
  Cpu,
  Globe,
  Layers,
  Monitor,
  Puzzle,
  Server,
  Smartphone,
  Sparkles,
  Terminal,
  Wrench,
} from 'lucide-react';
import {
  ALL_FRAMEWORKS,
  FRAMEWORK_LABELS,
  type AppEntry,
  type Framework,
} from '../types';

interface SidebarProps {
  apps: AppEntry[];
  activeFramework: Framework | 'all';
  onSelectFramework: (fw: Framework | 'all') => void;
}

const FRAMEWORK_ICONS: Record<Framework, React.ReactNode> = {
  tauri: <AppWindow size={16} strokeWidth={1.75} />,
  python: <Terminal size={16} strokeWidth={1.75} />,
  android: <Smartphone size={16} strokeWidth={1.75} />,
  extension: <Puzzle size={16} strokeWidth={1.75} />,
  mcp_server: <Server size={16} strokeWidth={1.75} />,
  web_app: <Globe size={16} strokeWidth={1.75} />,
  library: <BookOpen size={16} strokeWidth={1.75} />,
  windows_app: <Monitor size={16} strokeWidth={1.75} />,
  linux_app: <Terminal size={16} strokeWidth={1.75} />,
  lazarus: <Wrench size={16} strokeWidth={1.75} />,
  antigravity_plugin: <Sparkles size={16} strokeWidth={1.75} />,
  golang: <Code2 size={16} strokeWidth={1.75} />,
  cli: <Cpu size={16} strokeWidth={1.75} />,
  other: <Box size={16} strokeWidth={1.75} />,
};

export const Sidebar: React.FC<SidebarProps> = ({
  apps,
  activeFramework,
  onSelectFramework,
}) => {
  return (
    <aside className="sidebar" aria-label="Framework categories">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div className="sidebar-section-label">Categories</div>

        <button
          type="button"
          className={`sidebar-btn ${activeFramework === 'all' ? 'sidebar-btn--active' : ''}`}
          onClick={() => onSelectFramework('all')}
        >
          <span className="sidebar-btn-left">
            <Layers size={16} strokeWidth={1.75} />
            <span>All Apps</span>
          </span>
          <span className="tabular-nums">{apps.length}</span>
        </button>

        {ALL_FRAMEWORKS.map((fw) => {
          const count = apps.filter((a) => a.framework === fw).length;
          return (
            <button
              key={fw}
              type="button"
              className={`sidebar-btn ${activeFramework === fw ? 'sidebar-btn--active' : ''}`}
              onClick={() => onSelectFramework(fw)}
            >
              <span className="sidebar-btn-left">
                {FRAMEWORK_ICONS[fw]}
                <span>{FRAMEWORK_LABELS[fw]}</span>
              </span>
              <span className="tabular-nums">{count}</span>
            </button>
          );
        })}
      </div>
    </aside>
  );
};
