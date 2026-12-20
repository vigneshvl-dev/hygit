import { CheckCircle2 } from 'lucide-react';
import { useHygit } from '../context/HygitContext';
import {
  EmptyState,
  formatTimestamp,
  PageHeader,
  Panel,
  StatusBadge,
} from '../components/ui/Primitives';

export function VerificationPage() {
  const { verifications, connection } = useHygit();

  return (
    <div>
      <PageHeader
        title="Verification Center"
        description="Independent build, test, formatting, security, and health checks. Only HYGIT can mark a patch VERIFIED."
      />

      {verifications.length === 0 ? (
        <EmptyState
          title="No verification runs recorded"
          description={
            connection.connected
              ? 'Verification checks run automatically once a repair patch is proposed.'
              : 'Connect to the HYGIT verification engine to view real command output and check results.'
          }
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
      ) : (
        <div className="space-y-6">
          {verifications.map((run) => (
            <Panel
              key={run.id}
              title={`Verification ${run.id} — ${run.projectName}`}
              subtitle={`Incident ${run.incidentId} • Started ${formatTimestamp(run.startedAt)}`}
              action={
                <StatusBadge
                  label={run.overallResult}
                  tone={
                    run.overallResult === 'PASSED'
                      ? 'success'
                      : run.overallResult === 'FAILED'
                        ? 'critical'
                        : run.overallResult === 'RUNNING'
                          ? 'primary'
                          : 'neutral'
                  }
                />
              }
            >
              <div className="divide-y divide-hygit-border">
                {run.checks.map((c) => (
                  <div key={c.id} className="py-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-medium text-hygit-text">{c.name}</span>
                        <code className="ml-2 rounded bg-hygit-bg px-1.5 py-0.5 font-mono text-[10px] text-hygit-muted">
                          {c.command}
                        </code>
                      </div>
                      <div className="flex items-center gap-3">
                        {c.durationMs !== null && (
                          <span className="tabular-nums text-hygit-muted">
                            {c.durationMs}ms
                          </span>
                        )}
                        <StatusBadge
                          label={c.result}
                          tone={
                            c.result === 'PASSED'
                              ? 'success'
                              : c.result === 'FAILED'
                                ? 'critical'
                                : c.result === 'RUNNING'
                                  ? 'primary'
                                  : 'neutral'
                          }
                        />
                      </div>
                    </div>
                    {c.output && (
                      <pre className="mt-2 overflow-x-auto rounded border border-hygit-border bg-hygit-bg p-2.5 font-mono text-[11px] text-hygit-muted">
                        {c.output}
                      </pre>
                    )}
                    {c.failureDetails && (
                      <div className="mt-2 rounded border border-hygit-critical/30 bg-hygit-critical/10 px-2.5 py-1.5 text-hygit-critical">
                        {c.failureDetails}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
