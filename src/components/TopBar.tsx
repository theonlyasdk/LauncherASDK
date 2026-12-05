import React, { useEffect, useRef } from 'react';
import { LayoutGrid, List, RefreshCw, Rocket, Search } from 'lucide-react';

export type ViewMode = 'grid' | 'table';

interface TopBarProps {
  searchQuery: string;
  viewMode: ViewMode;
  scanning: boolean;
  zoom: number;
  onSearchChange: (q: string) => void;
  onViewModeChange: (mode: ViewMode) => void;
  onScanWorkspace: () => void;
  onZoomChange: (zoom: number) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  searchQuery,
  viewMode,
  scanning,
  zoom,
  onSearchChange,
  onViewModeChange,
  onScanWorkspace,
  onZoomChange,
}) => {
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <header className="topbar" data-tauri-drag-region>
      <div className="topbar-left">
        <div className="topbar-brand">
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 28,
              height: 28,
              borderRadius: 6,
              backgroundColor: 'rgba(56, 162, 255, 0.22)',
              color: '#7cc4ff',
            }}
            aria-hidden="true"
          >
            <Rocket size={16} strokeWidth={1.75} />
          </span>
          <span className="topbar-brand-text">LauncherASDK</span>
        </div>
      </div>

      <div className="topbar-search-wrap">
        <Search size={14} className="topbar-search-icon" aria-hidden="true" />
        <input
          ref={searchRef}
          type="search"
          className="topbar-search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search apps (Ctrl+K)"
          aria-label="Search applications"
        />
      </div>

      <div className="topbar-right">
        <button
          type="button"
          className="btn-square-ghost"
          onClick={onScanWorkspace}
          disabled={scanning}
          title="Scan workspace directory"
        >
          <RefreshCw size={16} strokeWidth={1.75} />
          <span>{scanning ? 'Scanning...' : 'Scan'}</span>
        </button>

        <div className="btn-group">
          <button
            type="button"
            className={`btn-square-ghost ${viewMode === 'grid' ? 'btn-square-ghost--active' : ''}`}
            onClick={() => onViewModeChange('grid')}
            aria-label="Grid view"
            title="Grid view"
          >
            <LayoutGrid size={16} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            className={`btn-square-ghost ${viewMode === 'table' ? 'btn-square-ghost--active' : ''}`}
            onClick={() => onViewModeChange('table')}
            aria-label="Table view"
            title="Table view"
          >
            <List size={16} strokeWidth={1.75} />
          </button>
        </div>

        <select
          className="zoom-select tabular-nums"
          aria-label="UI Zoom Scale"
          value={String(zoom)}
          onChange={(e) => onZoomChange(Number(e.target.value))}
        >
          <option value="1">100%</option>
          <option value="1.25">125%</option>
          <option value="1.5">150%</option>
        </select>
      </div>
    </header>
  );
};
