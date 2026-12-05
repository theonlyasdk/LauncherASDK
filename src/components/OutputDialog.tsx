import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type { AppEntry } from '../types';

interface OutputDialogProps {
  open: boolean;
  app: AppEntry | null;
  logs: string[];
  onClose: () => void;
}

export const OutputDialog: React.FC<OutputDialogProps> = ({
  open,
  app,
  logs,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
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

  return (
    <dialog
      ref={dialogRef}
      className="tech-dialog"
      style={{ padding: 0 }}
      aria-labelledby="output-dialog-title"
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          onClose();
        }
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
              id="output-dialog-title"
              style={{
                margin: 0,
                fontFamily: 'var(--font-ui)',
                fontSize: 'var(--fs-title3)',
                lineHeight: 'var(--lh-title3)',
                fontWeight: 600,
              }}
            >
              {app ? `${app.name} Output` : 'Process Output'}
            </h2>
            {app?.githubRepo && (
              <div
                style={{
                  fontFamily: 'var(--font-ui)',
                  fontSize: 'var(--fs-body)',
                  lineHeight: 'var(--lh-body)',
                  color: 'var(--text-muted)',
                  marginTop: 4,
                }}
              >
                {app.githubRepo}
                {app.releaseTag ? ` · ${app.releaseTag}` : ''}
              </div>
            )}
          </div>

          <button
            type="button"
            className="btn-square-ghost"
            aria-label="Close output dialog"
            onClick={onClose}
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>

        <div className="logs-scroll">
          {logs.length === 0 ? (
            <span style={{ color: '#b3b3b3' }}>
              No output yet. Launch this app to download its latest GitHub release and stream logs.
            </span>
          ) : (
            logs.map((line, idx) => (
              <div
                key={idx}
                style={{
                  color: line.startsWith('[ERR]')
                    ? '#ededed'
                    : line.startsWith('[SYS]')
                      ? '#52a8ff'
                      : '#b3b3b3',
                }}
              >
                {line}
              </div>
            ))
          )}
        </div>
      </div>
    </dialog>
  );
};
