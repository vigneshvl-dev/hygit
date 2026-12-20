import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useHygit } from '../context/HygitContext';
import type { IncidentState } from '../types/hygit';
import {
  EmptyState,
  formatTimestamp,
  PageHeader,
  Panel,
  StatusBadge,
} from '../components/ui/Primitives';

const LIFECYCLE_STATES: IncidentState[] = [
  'DETECTED',
  'DIAGNOSING',
  'REPAIR_REQUESTED',
  'REPAIRING',
  'REPAIR_PROPOSED',
  'VERIFYING',
  'VERIFIED',
  'AWAITING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'FAILED',
  'ROLLED_BACK',
  'HUMAN_REVIEW_REQUIRED',
];

export function IncidentsPage() {
  const { incidents, connection } = useHygit();
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const filtered = incidents.filter(
    (i) => statusFilter === 'ALL' || i.status === statusFilter
  );
  const selected = incidents.find((i) => i.id === selectedId) || filtered[0] || null;

  return (
    <div>
      <PageHeader
        title="Incidents"
        description="Track every incident across the autonomous self-healing lifecycle."
      />

      <div className="mb-4 flex flex-wrap gap-1.5">
        {['ALL', ...LIFECYCLE_STATES].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`rounded border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              statusFilter === st
                ? 'border-hygit-primary/50 bg-hygit-primary/10 text-hygit-primary'
                : 'border-hygit-border bg-hygit-card text-hygit-muted hover:text-hygit-text'
            }`}
          >
            {st.replaceAll('_', ' ')}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No incidents in this state"
          description={
            connection.connected
              ? 'Incidents will appear here when HYGIT detects actionable software defects.'
              : 'Connect to the HYGIT Elixir backend to load real incidents and lifecycle timelines.'
          }
          icon={<ShieldAlert className="h-5 w-5" />}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-2 lg:col-span-1">
            {filtered.map((inc) => (
              <button
                key={inc.id}
                type="button"
                onClick={() => setSelectedId(inc.id)}
                className={`w-full rounded-lg border p-3.5 text-left transition-colors ${
                  selected?.id === inc.id
                    ? 'border-hygit-primary/60 bg-hygit-elevated'
                    : 'border-hygit-border bg-hygit-card hover:border-hygit-border/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-hygit-primary">
                    {inc.id}
                  </span>
                  <StatusBadge
                    label={inc.status.replaceAll('_', ' ')}
                    tone={
                      inc.status === 'VERIFIED' || inc.status === 'APPROVED'
                        ? 'success'
                        : inc.status === 'FAILED' || inc.status === 'REJECTED'
                          ? 'critical'
                          : 'primary'
                    }
                  />
                </div>
                <div className="mt-1.5 text-xs font-medium text-hygit-text">
                  {inc.summary}
                </div>
                <div className="mt-1 text-[11px] text-hygit-muted">
                  {inc.projectName} • {formatTimestamp(inc.detectedAt)}
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-2">
            {selected && (
              <Panel
                title={`${selected.id} — ${selected.projectName}`}
                subtitle={`Detected ${formatTimestamp(selected.detectedAt)}`}
              >
                <div className="space-y-4 text-xs">
                  <div>
                    <div className="text-hygit-muted">Summary</div>
                    <p className="mt-1 text-hygit-text">{selected.summary}</p>
                  </div>
                  <div>
                    <div className="text-hygit-muted">Root-Cause Hypothesis</div>
                    <p className="mt-1 text-hygit-text">
                      {selected.rootCauseHypothesis || 'Pending diagnosis'}
                    </p>
                  </div>
                  <div>
                    <div className="mb-1 text-hygit-muted">Affected Files</div>
                    {selected.affectedFiles.length === 0 ? (
                      <span className="text-hygit-muted">None recorded</span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {selected.affectedFiles.map((f) => (
                          <code
                            key={f}
                            className="rounded border border-hygit-border bg-hygit-bg px-2 py-0.5 font-mono text-[11px]"
                          >
                            {f}
                          </code>
                        ))}
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="mb-2 text-hygit-muted">Lifecycle Timeline</div>
                    <div className="space-y-2 border-l border-hygit-border pl-4">
                      {selected.timeline.map((t) => (
                        <div key={t.id} className="relative">
                          <span className="absolute -left-[21px] top-1 h-2 w-2 rounded-full bg-hygit-primary" />
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-hygit-text">
                              {t.state.replaceAll('_', ' ')}
                            </span>
                            <span className="text-[10px] text-hygit-muted">
                              {formatTimestamp(t.timestamp)} • {t.actor}
                            </span>
                          </div>
                          <div className="text-hygit-muted">{t.note}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </Panel>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
