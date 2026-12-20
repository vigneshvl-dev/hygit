import { Activity, Cpu, HardDrive, Layers } from 'lucide-react';
import { useHygit } from '../context/HygitContext';
import type { ServiceStatus } from '../types/hygit';
import {
  formatTimestamp,
  formatUptime,
  MetricCard,
  PageHeader,
  Panel,
  StatusBadge,
} from '../components/ui/Primitives';

function toneFor(status: ServiceStatus) {
  if (status === 'ONLINE') return 'success' as const;
  if (status === 'DEGRADED') return 'warning' as const;
  if (status === 'OFFLINE') return 'critical' as const;
  return 'neutral' as const;
}

export function SystemHealthPage() {
  const { systemHealth } = useHygit();

  return (
    <div>
      <PageHeader
        title="System Health"
        description="Elixir + Erlang/OTP runtime telemetry, supervision trees, and service availability."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Memory Used"
          value={
            systemHealth.memoryUsedMb !== null
              ? `${systemHealth.memoryUsedMb.toFixed(0)} MB`
              : '—'
          }
          icon={<HardDrive className="h-4 w-4" />}
        />
        <MetricCard
          label="CPU Usage"
          value={
            systemHealth.cpuPercent !== null
              ? `${systemHealth.cpuPercent.toFixed(1)}%`
              : '—'
          }
          icon={<Cpu className="h-4 w-4" />}
        />
        <MetricCard
          label="Process Count"
          value={
            systemHealth.processCount !== null ? systemHealth.processCount : '—'
          }
          icon={<Layers className="h-4 w-4" />}
        />
        <MetricCard
          label="Uptime"
          value={formatUptime(systemHealth.uptimeSeconds)}
          hint={`Last snapshot: ${formatTimestamp(systemHealth.capturedAt)}`}
          icon={<Activity className="h-4 w-4" />}
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel title="Core Subsystems" subtitle="Reported directly by the HYGIT runtime">
          <div className="divide-y divide-hygit-border text-xs">
            {[
              { name: 'Elixir Application', status: systemHealth.elixirAppStatus },
              { name: 'Erlang VM (BEAM)', status: systemHealth.erlangVmStatus },
              { name: 'HTTP Listener', status: systemHealth.httpServer },
              { name: 'Agent Bridge', status: systemHealth.agentBridge },
              { name: 'Job Queue', status: systemHealth.jobQueueStatus },
              { name: 'Database', status: systemHealth.database },
              { name: 'Monitoring Service', status: systemHealth.monitoring },
            ].map((s) => (
              <div key={s.name} className="flex items-center justify-between py-2.5">
                <span className="text-hygit-text">{s.name}</span>
                <StatusBadge label={s.status} tone={toneFor(s.status)} dot />
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Supervision & Error Rate" subtitle="OTP fault-tolerance status">
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-hygit-muted">Supervision Trees</span>
              <StatusBadge
                label={
                  systemHealth.supervisionTreesHealthy === true
                    ? 'HEALTHY'
                    : systemHealth.supervisionTreesHealthy === false
                      ? 'DEGRADED'
                      : 'UNKNOWN'
                }
                tone={
                  systemHealth.supervisionTreesHealthy === true
                    ? 'success'
                    : systemHealth.supervisionTreesHealthy === false
                      ? 'critical'
                      : 'neutral'
                }
                dot
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-hygit-muted">Error Rate</span>
              <span className="font-mono text-hygit-text">
                {systemHealth.errorRatePercent !== null
                  ? `${systemHealth.errorRatePercent.toFixed(2)}%`
                  : '—'}
              </span>
            </div>
            <div className="rounded border border-hygit-border bg-hygit-bg p-3 text-hygit-muted">
              Telemetry values remain empty (<code className="font-mono">—</code>) when
              the Elixir/OTP backend is offline. HYGIT never simulates CPU, memory, or
              process counts.
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
