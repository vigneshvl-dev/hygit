import { ListChecks, XCircle } from 'lucide-react';
import { useHygit } from '../context/HygitContext';
import {
  EmptyState,
  formatTimestamp,
  PageHeader,
  Panel,
  StatusBadge,
} from '../components/ui/Primitives';

export function RepairQueuePage() {
  const { queue, cancelRepairJob } = useHygit();

  return (
    <div>
      <PageHeader
        title="Repair Queue"
        description="Manage prioritized repair jobs dispatched to the Local Antigravity Agent."
      />

      <Panel title="Queued Jobs" subtitle={`${queue.length} total jobs`}>
        {queue.length === 0 ? (
          <EmptyState
            title="Repair queue is empty"
            description="Submit a repair task from the AI Repair Agent page or from an open incident."
            icon={<ListChecks className="h-5 w-5" />}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-hygit-border text-[11px] uppercase tracking-wider text-hygit-muted">
                <tr>
                  <th className="py-2 pr-4">Job ID</th>
                  <th className="py-2 pr-4">Incident</th>
                  <th className="py-2 pr-4">Project</th>
                  <th className="py-2 pr-4">Description</th>
                  <th className="py-2 pr-4">Priority</th>
                  <th className="py-2 pr-4">State</th>
                  <th className="py-2 pr-4">Created</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hygit-border">
                {queue.map((job) => (
                  <tr key={job.id} className="hover:bg-hygit-elevated/40">
                    <td className="py-2.5 pr-4 font-mono text-hygit-primary">{job.id}</td>
                    <td className="py-2.5 pr-4 font-mono text-hygit-text">{job.incidentId}</td>
                    <td className="py-2.5 pr-4 text-hygit-text">{job.projectName}</td>
                    <td className="max-w-xs truncate py-2.5 pr-4 text-hygit-muted">
                      {job.description}
                    </td>
                    <td className="py-2.5 pr-4">
                      <StatusBadge
                        label={job.priority}
                        tone={
                          job.priority === 'CRITICAL'
                            ? 'critical'
                            : job.priority === 'HIGH'
                              ? 'warning'
                              : 'neutral'
                        }
                      />
                    </td>
                    <td className="py-2.5 pr-4">
                      <StatusBadge
                        label={job.state}
                        tone={
                          job.state === 'COMPLETED'
                            ? 'success'
                            : job.state === 'FAILED' || job.state === 'CANCELLED'
                              ? 'critical'
                              : job.state === 'RUNNING'
                                ? 'primary'
                                : 'warning'
                        }
                      />
                    </td>
                    <td className="py-2.5 pr-4 text-hygit-muted">
                      {formatTimestamp(job.createdAt)}
                    </td>
                    <td className="py-2.5 text-right">
                      {job.state === 'PENDING' && (
                        <button
                          type="button"
                          onClick={() => void cancelRepairJob(job.id)}
                          className="inline-flex items-center gap-1 rounded border border-hygit-border bg-hygit-bg px-2 py-1 text-[11px] text-hygit-muted hover:text-hygit-critical"
                        >
                          <XCircle className="h-3 w-3" />
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
