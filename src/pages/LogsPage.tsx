import { useMemo, useState } from 'react';
import { ScrollText, Search } from 'lucide-react';
import { useHygit } from '../context/HygitContext';
import {
  EmptyState,
  formatTimestamp,
  PageHeader,
  Panel,
  StatusBadge,
} from '../components/ui/Primitives';

export function LogsPage() {
  const { logs } = useHygit();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter((l) =>
      `${l.eventType} ${l.actor} ${l.projectName || ''} ${l.details}`
        .toLowerCase()
        .includes(q)
    );
  }, [logs, query]);

  return (
    <div>
      <PageHeader
        title="Activity Logs"
        description="Searchable audit trail of detection, diagnosis, agent, verification, and approval events."
      />

      <Panel>
        <div className="relative mb-4">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-hygit-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter logs by event type, actor, project, or details…"
            className="w-full rounded border border-hygit-border bg-hygit-bg py-2 pl-8 pr-3 text-xs text-hygit-text focus:border-hygit-primary focus:outline-none"
          />
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            title="No audit records yet"
            description="Events created by local configuration changes or the HYGIT backend will appear here."
            icon={<ScrollText className="h-5 w-5" />}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-hygit-border text-[11px] uppercase tracking-wider text-hygit-muted">
                <tr>
                  <th className="py-2 pr-4">Timestamp</th>
                  <th className="py-2 pr-4">Event</th>
                  <th className="py-2 pr-4">Actor</th>
                  <th className="py-2 pr-4">Project</th>
                  <th className="py-2">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hygit-border">
                {filtered.map((entry) => (
                  <tr key={entry.id} className="hover:bg-hygit-elevated/40">
                    <td className="whitespace-nowrap py-2.5 pr-4 text-hygit-muted">
                      {formatTimestamp(entry.timestamp)}
                    </td>
                    <td className="py-2.5 pr-4">
                      <StatusBadge
                        label={entry.eventType.replaceAll('_', ' ')}
                        tone={
                          entry.severity === 'CRITICAL' || entry.severity === 'HIGH'
                            ? 'critical'
                            : entry.severity === 'MEDIUM'
                              ? 'warning'
                              : 'neutral'
                        }
                      />
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-hygit-text">
                      {entry.actor}
                    </td>
                    <td className="py-2.5 pr-4 text-hygit-muted">
                      {entry.projectName || '—'}
                    </td>
                    <td className="py-2.5 text-hygit-text">{entry.details}</td>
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
