import React from 'react';

interface StatusBadgeProps {
  status: string;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, className = '' }) => {
  const dotColors: Record<string, string> = {
    running: '#38bdf8',
    pending: '#f59e0b',
    passed: '#22c55e',
    approved: '#22c55e',
    failed: '#ef4444',
    error: '#ef4444',
    draft: '#94a3b8',
    archived: '#6b7280',
    skipped: '#94a3b8',
  };

  const isAnimated = status === 'running' || status === 'pending';

  return (
    <span className={`badge badge-${status.toLowerCase()} ${className}`}>
      {isAnimated && (
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: '50%',
            background: dotColors[status] || '#94a3b8',
            animation: 'pulse 1.5s ease-in-out infinite',
            display: 'inline-block',
          }}
        />
      )}
      {status}
    </span>
  );
};

interface TypeBadgeProps {
  type: string;
}

export const TypeBadge: React.FC<TypeBadgeProps> = ({ type }) => (
  <span className={`badge badge-${type.toLowerCase()}`}>{type.toUpperCase()}</span>
);

interface PriorityBadgeProps {
  priority: string;
}

export const PriorityBadge: React.FC<PriorityBadgeProps> = ({ priority }) => (
  <span className={`badge badge-${priority.toLowerCase()}`}>{priority}</span>
);
