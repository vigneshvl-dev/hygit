import React from 'react';
import { AlertCircle, Inbox } from 'lucide-react';

export function Panel({
  title,
  subtitle,
  action,
  children,
  className = '',
}: {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-lg border border-hygit-border bg-hygit-card ${className}`}
    >
      {(title || action) && (
        <div className="flex items-center justify-between gap-4 border-b border-hygit-border px-5 py-3.5">
          <div>
            {title && (
              <h2 className="text-[15px] font-bold tracking-tight text-hygit-text">{title}</h2>
            )}
            {subtitle && (
              <p className="mt-0.5 text-[12px] text-hygit-muted">{subtitle}</p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-[28px] font-bold tracking-[-0.02em] text-hygit-text">
          {title}
        </h1>
        <p className="mt-1 text-[13.5px] text-hygit-muted">{description}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

type BadgeTone = 'primary' | 'success' | 'warning' | 'critical' | 'neutral';

const TONE_CLASSES: Record<BadgeTone, string> = {
  primary: 'border-hygit-primary/30 bg-hygit-primary/10 text-hygit-primary',
  success: 'border-hygit-success/30 bg-hygit-success/10 text-hygit-success',
  warning: 'border-hygit-warning/30 bg-hygit-warning/10 text-hygit-warning',
  critical: 'border-hygit-critical/30 bg-hygit-critical/10 text-hygit-critical',
  neutral: 'border-hygit-border bg-hygit-elevated text-hygit-muted',
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  primary: 'bg-hygit-primary',
  success: 'bg-hygit-success',
  warning: 'bg-hygit-warning',
  critical: 'bg-hygit-critical',
  neutral: 'bg-hygit-muted',
};

export function StatusBadge({
  label,
  tone = 'neutral',
  dot = false,
}: {
  label: string;
  tone?: BadgeTone;
  dot?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-bold tracking-wide ${TONE_CLASSES[tone]}`}
    >
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${DOT_CLASSES[tone]}`} />}
      {label}
    </span>
  );
}

export function MetricCard({
  label,
  value,
  hint,
  icon,
  tone = 'neutral',
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ReactNode;
  tone?: BadgeTone;
}) {
  const valueColor =
    tone === 'success'
      ? 'text-hygit-success'
      : tone === 'warning'
        ? 'text-hygit-warning'
        : tone === 'critical'
          ? 'text-hygit-critical'
          : tone === 'primary'
            ? 'text-hygit-primary'
            : 'text-hygit-text';

  return (
    <div className="rounded-lg border border-hygit-border bg-hygit-card p-4 transition-colors hover:border-hygit-border/80">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-hygit-muted">{label}</span>
        {icon && <span className="text-hygit-muted">{icon}</span>}
      </div>
      <div className={`mt-2 text-2xl font-semibold tabular-nums ${valueColor}`}>
        {value}
      </div>
      {hint && <p className="mt-1 text-[11px] text-hygit-muted">{hint}</p>}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-hygit-border bg-hygit-bg/50 px-6 py-10 text-center">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-hygit-border bg-hygit-elevated text-hygit-muted">
        {icon || <Inbox className="h-5 w-5" />}
      </div>
      <h3 className="text-sm font-medium text-hygit-text">{title}</h3>
      <p className="mt-1 max-w-md text-xs text-hygit-muted">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function DisconnectedBanner({
  apiBaseUrl,
  onRetry,
  checking,
}: {
  apiBaseUrl: string;
  onRetry: () => void;
  checking: boolean;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 rounded-lg border border-hygit-warning/30 bg-hygit-warning/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-hygit-warning" />
        <div className="text-xs">
          <span className="font-medium text-hygit-text">
            HYGIT backend disconnected
          </span>
          <span className="text-hygit-muted">
            {' '}
            — No response from{' '}
            <code className="rounded bg-hygit-elevated px-1 py-0.5 font-mono text-[11px] text-hygit-text">
              {apiBaseUrl}
            </code>
            . Live telemetry, errors, incidents, and agent bridge status are
            unavailable until HYGIT services are running. Start the backend and
            agent bridge from the project root with{' '}
            <code className="rounded bg-hygit-elevated px-1 py-0.5 font-mono text-[11px] text-hygit-text">
              npm start
            </code>
            .
          </span>
        </div>
      </div>
      <button
        type="button"
        onClick={onRetry}
        disabled={checking}
        className="shrink-0 rounded border border-hygit-border bg-hygit-elevated px-3 py-1.5 text-xs font-medium text-hygit-text transition-colors hover:border-hygit-primary/50 hover:text-hygit-primary disabled:opacity-50"
      >
        {checking ? 'Checking…' : 'Retry Connection'}
      </button>
    </div>
  );
}

export function formatTimestamp(iso: string | null): string {
  if (!iso) return 'Never';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatUptime(seconds: number | null): string {
  if (seconds === null) return '—';
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}
