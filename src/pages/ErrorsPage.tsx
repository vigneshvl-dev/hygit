import { useMemo, useState } from 'react';
import { AlertTriangle, Search } from 'lucide-react';
import { useHygit } from '../context/HygitContext';
import type { ErrorCategory, Severity } from '../types/hygit';
import {
  EmptyState,
  formatTimestamp,
  PageHeader,
  Panel,
  StatusBadge,
} from '../components/ui/Primitives';

const CATEGORIES: ErrorCategory[] = [
  'javascript',
  'typescript',
  'build_failure',
  'compilation',
  'api_failure',
  'http_error',
  'database_failure',
  'runtime_exception',
  'dependency_error',
  'test_failure',
];

export function ErrorsPage() {
  const { errors, connection } = useHygit();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('ALL');
  const [severity, setSeverity] = useState<string>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return errors.filter((e) => {
      if (category !== 'ALL' && e.type !== category) return false;
      if (severity !== 'ALL' && e.severity !== (severity as Severity)) return false;
      if (
        query.trim() &&
        !`${e.id} ${e.message} ${e.projectName} ${e.filePath || ''}`
          .toLowerCase()
          .includes(query.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [errors, query, category, severity]);

  const selected = errors.find((e) => e.id === selectedId) || null;

  return (
    <div>
      <PageHeader
        title="Error Monitoring"
        description="Real-time JavaScript, TypeScript, build, compilation, API, database, and runtime errors."
      />

      <Panel>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-hygit-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search error ID, message, file, or project…"
              className="w-full rounded border border-hygit-border bg-hygit-bg py-2 pl-8 pr-3 text-xs text-hygit-text focus:border-hygit-primary focus:outline-none"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded border border-hygit-border bg-hygit-bg px-3 py-2 text-xs text-hygit-text focus:border-hygit-primary focus:outline-none"
          >
            <option value="ALL">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c.replaceAll('_', ' ')}
              </option>
            ))}
          </select>
          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
            className="rounded border border-hygit-border bg-hygit-bg px-3 py-2 text-xs text-hygit-text focus:border-hygit-primary focus:outline-none"
          >
            <option value="ALL">All Severities</option>
            {['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO'].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            title="No errors detected"
            description={
              connection.connected
                ? 'No errors match the current filters.'
                : 'HYGIT backend is disconnected. Fabricated errors are never displayed as real incidents.'
            }
            icon={<AlertTriangle className="h-5 w-5" />}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-hygit-border text-[11px] uppercase tracking-wider text-hygit-muted">
                <tr>
                  <th className="py-2 pr-4">Error ID</th>
                  <th className="py-2 pr-4">Project</th>
                  <th className="py-2 pr-4">Type</th>
                  <th className="py-2 pr-4">Severity</th>
                  <th className="py-2 pr-4">Message</th>
                  <th className="py-2 pr-4">Occurrences</th>
                  <th className="py-2">Last Seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hygit-border">
                {filtered.map((err) => (
                  <tr
                    key={err.id}
                    onClick={() => setSelectedId(err.id)}
                    className="cursor-pointer hover:bg-hygit-elevated/40"
                  >
                    <td className="py-2.5 pr-4 font-mono text-hygit-primary">
                      {err.id}
                    </td>
                    <td className="py-2.5 pr-4 text-hygit-text">{err.projectName}</td>
                    <td className="py-2.5 pr-4 text-hygit-muted">
                      {err.type.replaceAll('_', ' ')}
                    </td>
                    <td className="py-2.5 pr-4">
                      <StatusBadge
                        label={err.severity}
                        tone={
                          err.severity === 'CRITICAL' || err.severity === 'HIGH'
                            ? 'critical'
                            : err.severity === 'MEDIUM'
                              ? 'warning'
                              : 'neutral'
                        }
                      />
                    </td>
                    <td className="max-w-xs truncate py-2.5 pr-4 text-hygit-text">
                      {err.message}
                    </td>
                    <td className="py-2.5 pr-4 tabular-nums text-hygit-muted">
                      {err.occurrenceCount}
                    </td>
                    <td className="py-2.5 text-hygit-muted">
                      {formatTimestamp(err.lastDetectedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {selected && (
        <div className="mt-6">
          <Panel
            title={`Error ${selected.id}`}
            subtitle={`${selected.projectName} • ${selected.type.replaceAll('_', ' ')}`}
          >
            <div className="space-y-3 text-xs">
              <div className="font-medium text-hygit-text">{selected.message}</div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <span className="text-hygit-muted">Location: </span>
                  <span className="font-mono text-hygit-text">
                    {selected.filePath
                      ? `${selected.filePath}${selected.line ? `:${selected.line}` : ''}${selected.column ? `:${selected.column}` : ''}`
                      : 'Unavailable'}
                  </span>
                </div>
                <div>
                  <span className="text-hygit-muted">First Detected: </span>
                  <span className="text-hygit-text">
                    {formatTimestamp(selected.firstDetectedAt)}
                  </span>
                </div>
                <div>
                  <span className="text-hygit-muted">Related Incident: </span>
                  <span className="font-mono text-hygit-primary">
                    {selected.incidentId || 'None'}
                  </span>
                </div>
              </div>
              {selected.stackTrace && (
                <pre className="overflow-x-auto rounded border border-hygit-border bg-hygit-bg p-3 font-mono text-[11px] text-hygit-muted">
                  {selected.stackTrace}
                </pre>
              )}
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
