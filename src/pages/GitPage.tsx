import { GitBranch, ShieldCheck } from 'lucide-react';
import { useHygit } from '../context/HygitContext';
import {
  EmptyState,
  formatTimestamp,
  PageHeader,
  Panel,
  StatusBadge,
} from '../components/ui/Primitives';

export function GitPage() {
  const { gitStates, projects } = useHygit();

  return (
    <div>
      <PageHeader
        title="Git Integration"
        description="Isolated Git worktree repair workflows. HYGIT never overwrites uncommitted changes, force-pushes, or deploys automatically."
      />

      <div className="mb-6 flex items-center gap-2.5 rounded-lg border border-hygit-success/30 bg-hygit-success/5 px-4 py-3 text-xs text-hygit-text">
        <ShieldCheck className="h-4 w-4 shrink-0 text-hygit-success" />
        <span>
          Safety policy active: All repairs run in isolated Git worktrees on dedicated repair branches and require explicit operator approval.
        </span>
      </div>

      {gitStates.length === 0 ? (
        <EmptyState
          title="No Git repositories connected"
          description={
            projects.length > 0
              ? 'Configure repository URLs and local paths in Projects and connect the HYGIT backend to inspect branch and worktree status.'
              : 'Add a project first to connect a Git repository.'
          }
          icon={<GitBranch className="h-5 w-5" />}
        />
      ) : (
        <div className="space-y-6">
          {gitStates.map((repo) => (
            <Panel
              key={repo.projectId}
              title={repo.projectName}
              subtitle={repo.worktreePath || 'No active repair worktree'}
              action={
                <StatusBadge
                  label={repo.connected ? 'CONNECTED' : 'DISCONNECTED'}
                  tone={repo.connected ? 'success' : 'neutral'}
                  dot
                />
              }
            >
              <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-4">
                <div>
                  <div className="text-hygit-muted">Current Branch</div>
                  <div className="mt-1 font-mono text-hygit-text">
                    {repo.currentBranch || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-hygit-muted">Original Commit</div>
                  <div className="mt-1 font-mono text-hygit-text">
                    {repo.originalCommit?.slice(0, 8) || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-hygit-muted">Repair Branch</div>
                  <div className="mt-1 font-mono text-hygit-primary">
                    {repo.repairBranch || 'None'}
                  </div>
                </div>
                <div>
                  <div className="text-hygit-muted">PR Status</div>
                  <div className="mt-1">
                    <StatusBadge label={repo.pullRequestStatus} tone="neutral" />
                  </div>
                </div>
              </div>
              {repo.commitHistory.length > 0 && (
                <div className="mt-4 border-t border-hygit-border pt-3">
                  <div className="mb-2 text-[11px] uppercase tracking-wider text-hygit-muted">
                    Recent Commits
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {repo.commitHistory.slice(0, 5).map((c) => (
                      <div key={c.hash} className="flex items-center justify-between gap-3">
                        <div className="truncate">
                          <span className="font-mono text-hygit-primary">
                            {c.hash.slice(0, 7)}
                          </span>{' '}
                          <span className="text-hygit-text">{c.message}</span>
                        </div>
                        <span className="shrink-0 text-hygit-muted">
                          {formatTimestamp(c.timestamp)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
