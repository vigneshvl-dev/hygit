import { Check, GitPullRequest, RotateCcw, X } from 'lucide-react';
import { useHygit } from '../context/HygitContext';
import {
  EmptyState,
  PageHeader,
  Panel,
  StatusBadge,
} from '../components/ui/Primitives';

export function CodeChangesPage() {
  const { patches, decidePatch, connection } = useHygit();

  return (
    <div>
      <PageHeader
        title="Code Changes"
        description="Review proposed diffs before approval. Antigravity never merges or deploys automatically."
      />

      {patches.length === 0 ? (
        <EmptyState
          title="No proposed patches awaiting review"
          description={
            connection.connected
              ? 'Proposed code changes from repair tasks will appear here with full diffs.'
              : 'Connect to the HYGIT backend to inspect real code patches and approve or reject them.'
          }
          icon={<GitPullRequest className="h-5 w-5" />}
        />
      ) : (
        <div className="space-y-6">
          {patches.map((patch) => (
            <Panel
              key={patch.id}
              title={`Patch ${patch.id} — ${patch.projectName}`}
              subtitle={`Incident ${patch.incidentId} • +${patch.addedLines} / -${patch.removedLines}`}
              action={
                <div className="flex items-center gap-2">
                  <StatusBadge
                    label={patch.status.replaceAll('_', ' ')}
                    tone={
                      patch.status === 'ACCEPTED'
                        ? 'success'
                        : patch.status === 'REJECTED'
                          ? 'critical'
                          : 'warning'
                    }
                  />
                  {patch.status === 'PENDING_REVIEW' && (
                    <>
                      <button
                        type="button"
                        onClick={() => void decidePatch(patch.id, 'accept')}
                        className="inline-flex items-center gap-1 rounded border border-hygit-success/40 bg-hygit-success/10 px-2.5 py-1 text-xs font-medium text-hygit-success"
                      >
                        <Check className="h-3 w-3" /> Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => void decidePatch(patch.id, 'revise')}
                        className="inline-flex items-center gap-1 rounded border border-hygit-border bg-hygit-elevated px-2.5 py-1 text-xs font-medium text-hygit-text"
                      >
                        <RotateCcw className="h-3 w-3" /> Revise
                      </button>
                      <button
                        type="button"
                        onClick={() => void decidePatch(patch.id, 'reject')}
                        className="inline-flex items-center gap-1 rounded border border-hygit-critical/40 bg-hygit-critical/10 px-2.5 py-1 text-xs font-medium text-hygit-critical"
                      >
                        <X className="h-3 w-3" /> Reject
                      </button>
                    </>
                  )}
                </div>
              }
            >
              <p className="mb-4 text-xs text-hygit-muted">{patch.explanation}</p>
              <div className="space-y-3">
                {patch.files.map((f) => (
                  <div
                    key={f.path}
                    className="overflow-hidden rounded border border-hygit-border bg-hygit-bg"
                  >
                    <div className="flex items-center justify-between border-b border-hygit-border bg-hygit-elevated/60 px-3 py-1.5 font-mono text-[11px]">
                      <span>{f.path}</span>
                      <span>
                        <span className="text-hygit-success">+{f.addedLines}</span>{' '}
                        <span className="text-hygit-critical">-{f.removedLines}</span>
                      </span>
                    </div>
                    <pre className="overflow-x-auto p-3 font-mono text-[11px] leading-relaxed text-hygit-text">
                      {f.diff}
                    </pre>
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
