import React, { useEffect, useRef, useState } from 'react';
import {
  AppWindow,
  BookOpen,
  Box,
  Code2,
  Cpu,
  EyeOff,
  Globe,
  Monitor,
  Puzzle,
  RotateCcw,
  Server,
  SkipForward,
  Smartphone,
  Sparkles,
  Terminal,
  Wrench,
  X,
} from 'lucide-react';
import {
  ALL_FRAMEWORKS,
  FRAMEWORK_LABELS,
  type AppEntry,
  type Framework,
} from '../types';

interface SortDialogProps {
  open: boolean;
  apps: AppEntry[];
  onClose: () => void;
  onAssignCategory: (id: string, framework: Framework) => void;
  onHideApp: (id: string) => void;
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

const SHORTCUT_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'Q', 'W', 'E', 'R'];

export const SortDialog: React.FC<SortDialogProps> = ({
  open,
  apps,
  onClose,
  onAssignCategory,
  onHideApp,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setIndex(0);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleNativeClose = () => onClose();
    dialog.addEventListener('close', handleNativeClose);
    return () => dialog.removeEventListener('close', handleNativeClose);
  }, [onClose]);

  const currentApp = index < apps.length ? apps[index] : null;

  useEffect(() => {
    if (!open || !currentApp) return;
    const handleKey = (e: KeyboardEvent) => {
      const upper = e.key.toUpperCase();
      if (upper === 'H') {
        e.preventDefault();
        onHideApp(currentApp.id);
        return;
      }
      const keyIdx = SHORTCUT_KEYS.indexOf(upper);
      if (keyIdx !== -1 && keyIdx < ALL_FRAMEWORKS.length) {
        e.preventDefault();
        onAssignCategory(currentApp.id, ALL_FRAMEWORKS[keyIdx]);
        setIndex((i) => i + 1);
      } else if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        setIndex((i) => i + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'Backspace') {
        e.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, currentApp, onAssignCategory, onHideApp]);

  return (
    <dialog
      ref={dialogRef}
      className="tech-dialog"
      style={{ padding: 0, width: 'min(620px, calc(100vw - 32px))' }}
      aria-labelledby="sort-dialog-title"
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div style={{ padding: 24 }} onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 16,
          }}
        >
          <div>
            <h2
              id="sort-dialog-title"
              style={{
                margin: 0,
                fontFamily: 'var(--font-ui)',
                fontSize: 'var(--fs-title3)',
                lineHeight: 'var(--lh-title3)',
                fontWeight: 600,
              }}
            >
              Sort Applications
            </h2>
            <span
              className="tabular-nums"
              style={{
                fontSize: '14px',
                lineHeight: '20px',
                color: 'var(--text-muted)',
              }}
            >
              {currentApp
                ? `${index + 1} of ${apps.length} · Press key to assign or H to hide`
                : `Completed ${apps.length} apps`}
            </span>
          </div>

          <button
            type="button"
            className="btn-square-ghost"
            aria-label="Close sort dialog"
            onClick={onClose}
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>

        {currentApp ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div
              style={{
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-ring)',
                borderRadius: 10,
                padding: 20,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <span
                  style={{
                    fontSize: '20px',
                    lineHeight: '28px',
                    fontWeight: 600,
                    color: '#ffffff',
                  }}
                >
                  {currentApp.name}
                </span>
                <span className="v-chip">{FRAMEWORK_LABELS[currentApp.framework]}</span>
              </div>

              <span style={{ fontSize: '14px', lineHeight: '20px', color: '#999999' }}>
                {currentApp.githubRepo}
              </span>

              {currentApp.description && (
                <p
                  style={{
                    margin: '4px 0 0',
                    fontSize: '14px',
                    lineHeight: '20px',
                    color: 'var(--text-muted)',
                  }}
                >
                  {currentApp.description}
                </p>
              )}
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: 8,
              }}
            >
              {ALL_FRAMEWORKS.map((fw, idx) => {
                const isCurrent = currentApp.framework === fw;
                return (
                  <button
                    key={fw}
                    type="button"
                    className={`btn-square-ghost ${isCurrent ? 'btn-square-ghost--active' : ''}`}
                    style={{ justifyContent: 'space-between', padding: '0 12px' }}
                    onClick={() => {
                      onAssignCategory(currentApp.id, fw);
                      setIndex((i) => i + 1);
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      {FRAMEWORK_ICONS[fw]}
                      <span>{FRAMEWORK_LABELS[fw]}</span>
                    </span>
                    <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      {SHORTCUT_KEYS[idx]}
                    </span>
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 4 }}>
              <button
                type="button"
                className="btn-square-ghost"
                disabled={index === 0}
                onClick={() => setIndex((i) => Math.max(0, i - 1))}
              >
                <RotateCcw size={16} strokeWidth={1.75} />
                <span>Back</span>
              </button>

              <div style={{ display: 'inline-flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn-square-ghost"
                  onClick={() => onHideApp(currentApp.id)}
                >
                  <EyeOff size={16} strokeWidth={1.75} />
                  <span>Hide (H)</span>
                </button>

                <button
                  type="button"
                  className="btn-square-ghost"
                  onClick={() => setIndex((i) => i + 1)}
                >
                  <span>Skip</span>
                  <SkipForward size={16} strokeWidth={1.75} />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '24px 0' }}>
            <p style={{ margin: '0 0 16px', color: 'var(--text-muted)' }}>
              All applications sorted. Saved to LauncherASDK/categories.json.
            </p>
            <button type="button" className="btn-square" onClick={onClose}>
              Done
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
};
