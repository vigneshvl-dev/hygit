import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  FolderGit2,
  ShieldAlert,
  Wrench,
  XCircle,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useHygit } from '../context/HygitContext';
import type { NavSection, ServiceStatus } from '../types/hygit';
import {
  EmptyState,
  formatTimestamp,
  MetricCard,
  PageHeader,
  Panel,
  StatusBadge,
} from '../components/ui/Primitives';

function statusTone(status: ServiceStatus) {
  if (status === 'ONLINE') return 'success' as const;
  if (status === 'DEGRADED') return 'warning' as const;
  if (status === 'OFFLINE') return 'critical' as const;
  return 'neutral' as const;
}

export function OverviewPage({ onNavigate }: { onNavigate: (s: NavSection) => void }) {
  const {
    projects,
    errors,
    incidents,
    agent,
    queue,
    systemHealth,
    errorTrend,
    connection,
  } = useHygit();

  const activeProjects = projects.filter((p) => p.monitoringEnabled).length;
  const openIncidents = incidents.filter(
    (i) => !['VERIFIED', 'AWAITING_APPROVAL', 'APPROVED', 'REJECTED', 'ROLLED_BACK'].includes(i.status)
  ).length;
  const repairsInProgress = queue.filter((j) => j.state === 'RUNNING').length;
  const verifiedRepairs = incidents.filter((i) =>
    ['VERIFIED', 'AWAITING_APPROVAL', 'APPROVED'].includes(i.status)
  ).length;
  const failedRepairs = queue.filter((j) => j.state === 'FAILED').length;

  return (
    <div>
      <PageHeader
        title="Overview"
        description="Centralized engineering control center for autonomous error detection and repair."
        actions={
          <button
            type="button"
            onClick={() => onNavigate('projects')}
            className="rounded border border-hygit-primary/40 bg-hygit-primary/10 px-3 py-1.5 text-xs font-medium text-hygit-primary hover:bg-hygit-primary/20"
          >
            Manage Projects
          </button>
        }
      />

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Registered Projects"
          value={projects.length}
          hint={connection.connected ? 'Synced with backend' : 'Local registry'}
          icon={<FolderGit2 className="h-4 w-4" />}
        />
        <MetricCard
          label="Active Projects"
          value={activeProjects}
          hint="Monitoring enabled"
          tone={activeProjects > 0 ? 'success' : 'neutral'}
          icon={<Activity className="h-4 w-4" />}
        />
        <MetricCard
          label="Detected Errors"
          value={connection.connected ? errors.length : '—'}
          hint={connection.connected ? 'From HYGIT scanner' : 'Backend offline'}
          tone={errors.length > 0 ? 'warning' : 'neutral'}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <MetricCard
          label="Open Incidents"
          value={connection.connected ? openIncidents : '—'}
          hint="Requiring diagnosis or repair"
          tone={openIncidents > 0 ? 'critical' : 'neutral'}
          icon={<ShieldAlert className="h-4 w-4" />}
        />
        <MetricCard
          label="Repairs in Progress"
          value={connection.connected ? repairsInProgress : '—'}
          hint="Active agent tasks"
          tone={repairsInProgress > 0 ? 'primary' : 'neutral'}
          icon={<Wrench className="h-4 w-4" />}
        />
        <MetricCard
          label="Verified Repairs"
          value={connection.connected ? verifiedRepairs : '—'}
          hint="Independently verified by HYGIT"
          tone={verifiedRepairs > 0 ? 'success' : 'neutral'}
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <MetricCard
          label="Failed Repairs"
          value={connection.connected ? failedRepairs : '—'}
          hint="Requires review or retry"
          tone={failedRepairs > 0 ? 'critical' : 'neutral'}
          icon={<XCircle className="h-4 w-4" />}
        />
        <MetricCard
          label="Agent Availability"
          value={agent.availability === 'AVAILABLE' ? 'Available' : agent.availability === 'BUSY' ? 'Busy' : 'Unavailable'}
          hint={agent.connection.replaceAll('_', ' ')}
          tone={agent.availability === 'AVAILABLE' ? 'success' : agent.availability === 'BUSY' ? 'warning' : 'neutral'}
          icon={<Bot className="h-4 w-4" />}
        />
      </div>

      {/* System Health + Agent Activity */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel
          title="System Health"
          subtitle="Live status of core HYGIT services"
          action={
            <button
              type="button"
              onClick={() => onNavigate('health')}
              className="text-xs font-medium text-hygit-primary hover:underline"
            >
              Details
            </button>
          }
        >
          <div className="divide-y divide-hygit-border">
            {[
              { label: 'HYGIT Runtime (Elixir/OTP)', status: systemHealth.runtime },
              { label: 'HTTP Server', status: systemHealth.httpServer },
              { label: 'Antigravity Agent Bridge', status: systemHealth.agentBridge },
              { label: 'Database', status: systemHealth.database },
              { label: 'Monitoring Pipeline', status: systemHealth.monitoring },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between py-2.5 text-xs"
              >
                <span className="text-hygit-text">{item.label}</span>
                <StatusBadge label={item.status} tone={statusTone(item.status)} dot />
              </div>
            ))}
          </div>
        </Panel>

        <Panel
          title="Agent Activity"
          subtitle="Local Antigravity Agent Bridge state"
          action={
            <button
              type="button"
              onClick={() => onNavigate('agent')}
              className="text-xs font-medium text-hygit-primary hover:underline"
            >
              Open Agent
            </button>
          }
        >
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-hygit-muted">Connection Status</span>
              <StatusBadge
                label={agent.connection.replaceAll('_', ' ')}
                tone={agent.connection === 'CONNECTED' ? 'success' : 'neutral'}
                dot
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-hygit-muted">Current Activity</span>
              <span className="text-hygit-text">
                {agent.currentActivity || 'Idle / No confirmed bridge'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-hygit-muted">Current Repair Task</span>
              <span className="font-mono text-hygit-text">
                {agent.activeTaskId || 'None'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-hygit-muted">Last Completed Task</span>
              <span className="font-mono text-hygit-text">
                {agent.lastCompletedTaskId
                  ? `${agent.lastCompletedTaskId} (${formatTimestamp(agent.lastCompletedAt)})`
                  : 'None'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-hygit-muted">Queue Size</span>
              <span className="tabular-nums text-hygit-text">{queue.length}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-hygit-muted">Integration Mode</span>
              <span className="text-hygit-text">
                {agent.integrationMode.replaceAll('_', ' ')}
              </span>
            </div>
          </div>
        </Panel>
      </div>

      {/* Error Trend Chart */}
      <div className="mt-6">
        <Panel
          title="Error Trend"
          subtitle="Detected vs. resolved errors over time from backend telemetry"
        >
          {errorTrend.length === 0 ? (
            <EmptyState
              title="No trend data available"
              description="Connect the HYGIT Elixir backend to stream real error detection and resolution metrics."
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={errorTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#253044" />
                  <XAxis dataKey="date" stroke="#8994A8" fontSize={11} />
                  <YAxis stroke="#8994A8" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#121826',
                      borderColor: '#253044',
                      borderRadius: 6,
                      fontSize: 12,
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="detected"
                    name="Detected"
                    stroke="#EF4444"
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="resolved"
                    name="Resolved"
                    stroke="#22C55E"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>
      </div>

      {/* Recent Incidents */}
      <div className="mt-6">
        <Panel
          title="Recent Incidents"
          subtitle="Latest incidents reported by the HYGIT detection engine"
          action={
            <button
              type="button"
              onClick={() => onNavigate('incidents')}
              className="text-xs font-medium text-hygit-primary hover:underline"
            >
              View All
            </button>
          }
        >
          {incidents.length === 0 ? (
            <EmptyState
              title="No incidents reported"
              description={
                connection.connected
                  ? 'All monitored projects are clear of open incidents.'
                  : 'Connect to the HYGIT backend to view real incidents. HYGIT does not fabricate incident records.'
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-hygit-border text-[11px] uppercase tracking-wider text-hygit-muted">
                  <tr>
                    <th className="py-2 pr-4">Incident ID</th>
                    <th className="py-2 pr-4">Project</th>
                    <th className="py-2 pr-4">Category</th>
                    <th className="py-2 pr-4">Severity</th>
                    <th className="py-2 pr-4">Detected</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hygit-border">
                  {incidents.slice(0, 6).map((inc) => (
                    <tr key={inc.id} className="hover:bg-hygit-elevated/40">
                      <td className="py-2.5 pr-4 font-mono text-hygit-primary">
                        {inc.id}
                      </td>
                      <td className="py-2.5 pr-4 text-hygit-text">{inc.projectName}</td>
                      <td className="py-2.5 pr-4 text-hygit-muted">
                        {inc.errorCategory.replaceAll('_', ' ')}
                      </td>
                      <td className="py-2.5 pr-4">
                        <StatusBadge
                          label={inc.severity}
                          tone={
                            inc.severity === 'CRITICAL' || inc.severity === 'HIGH'
                              ? 'critical'
                              : inc.severity === 'MEDIUM'
                                ? 'warning'
                                : 'neutral'
                          }
                        />
                      </td>
                      <td className="py-2.5 pr-4 text-hygit-muted">
                        {formatTimestamp(inc.detectedAt)}
                      </td>
                      <td className="py-2.5">
                        <StatusBadge
                          label={inc.status.replaceAll('_', ' ')}
                          tone={inc.status === 'VERIFIED' ? 'success' : 'primary'}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
