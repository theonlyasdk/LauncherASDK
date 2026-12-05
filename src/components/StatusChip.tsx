import React from 'react';
import type { AppStatus } from '../types';

interface StatusChipProps {
  status: AppStatus | 'pass' | 'warn' | 'fail' | 'active';
  label?: string;
}

export const StatusChip: React.FC<StatusChipProps> = ({ status, label }) => {
  let dotClass = 'v-chip-dot--warn';
  let defaultLabel = 'Stopped';

  if (status === 'running' || status === 'pass') {
    dotClass = 'v-chip-dot--pass';
    defaultLabel = status === 'running' ? 'Running' : 'Pass';
  } else if (status === 'error' || status === 'fail') {
    dotClass = 'v-chip-dot--fail';
    defaultLabel = status === 'error' ? 'Error' : 'Fail';
  } else if (status === 'active') {
    dotClass = 'v-chip-dot--active';
    defaultLabel = 'Active';
  }

  return (
    <span className="v-chip">
      <span className={`v-chip-dot ${dotClass}`} aria-hidden="true" />
      <span>{label ?? defaultLabel}</span>
    </span>
  );
};
