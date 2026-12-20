import React, { useState } from 'react';
import { Bot, Pause, Play, Plug, PlugZap, Send, AlertCircle } from 'lucide-react';
import { hygitApi } from '../api/client';
import { useHygit } from '../context/HygitContext';
import {
  formatTimestamp,
  MetricCard,
  PageHeader,
  Panel,
  StatusBadge,
} from '../components/ui/Primitives';

export function AgentPage() {
  const { agent, connection, projects, createRepairJob, refreshBackend, toggleQueuePause } =
    useHygit();
  const [incidentId, setIncidentId] = useState('');
  const [projectId, setProjectId] = useState(projects[0]?.id || '');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'CRITICAL' | 'HIGH' | 'NORMAL' | 'LOW'>('NORMAL');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isConnected = agent.connection === 'CONNECTED' || agent.connection === 'BUSY';
  const isBridgeOnline = agent.connection !== 'INTEGRATION_NOT_AVAILABLE' && agent.connection !== 'OFFLINE';

  const handleConnect = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await hygitApi.connectAgent(connection.apiBaseUrl);
      await refreshBackend();
      setFeedback('Connected to Local Antigravity Agent Bridge.');
    } catch (err) {
      await refreshBackend();
      setFeedback(
        err instanceof Error
          ? `Connection failed: ${err.message}`
          : 'Could not confirm connection with the Local Agent Bridge.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await hygitApi.disconnectAgent(connection.apiBaseUrl);
      await refreshBackend();
    } catch {
      setFeedback('Bridge unreachable; agent remains disconnected.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incidentId.trim() || !description.trim()) {
      setFeedback('Incident ID and task description are required.');
      return;
    }
    await createRepairJob({
      incidentId: incidentId.trim(),
      projectId: projectId || projects[0]?.id || 'unassigned',
      description: description.trim(),
      priority,
    });
    setIncidentId('');
    setDescription('');
    setFeedback(
      isConnected
        ? 'Repair task dispatched to Antigravity.'
        : 'Repair task queued locally for human-assisted handoff until the bridge connects.'
    );
  };

  return (
    <div>
      <PageHeader
        title="AI Repair Agent"
        description="Local Antigravity Agent Bridge control, availability, and task dispatch."
        actions={
          <div className="flex flex-wrap gap-2">
            {isConnected ? (
              <button
                type="button"
                onClick={() => void handleDisconnect()}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded border border-hygit-critical/40 bg-hygit-critical/10 px-3 py-1.5 text-xs font-medium text-hygit-critical"
              >
                <PlugZap className="h-3.5 w-3.5" />
                Disconnect Agent
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleConnect()}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded border border-hygit-primary/40 bg-hygit-primary/10 px-3 py-1.5 text-xs font-medium text-hygit-primary hover:bg-hygit-primary/20"
              >
                <Plug className="h-3.5 w-3.5" />
                Connect Agent
              </button>
            )}
            <button
              type="button"
              onClick={toggleQueuePause}
              className="inline-flex items-center gap-1.5 rounded border border-hygit-border bg-hygit-elevated px-3 py-1.5 text-xs font-medium text-hygit-text"
            >
              {agent.queuePaused ? (
                <>
                  <Play className="h-3.5 w-3.5 text-hygit-success" />
                  Resume Queue
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5 text-hygit-warning" />
                  Pause Queue
                </>
              )}
            </button>
          </div>
        }
      />

      {!isConnected && (
        <div className="mb-6 flex items-start gap-3 rounded-lg border border-hygit-border bg-hygit-card p-4">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-hygit-warning" />
          <div className="text-xs">
            <div className="flex items-center gap-2 font-semibold text-hygit-text">
              <span>
                {agent.connection === 'AUTHENTICATION_ERROR'
                  ? 'Authentication Error'
                  : agent.connection === 'SDK_MISSING'
                    ? 'Antigravity SDK Missing'
                    : agent.connection === 'NOT_CONFIGURED'
                      ? 'API Key Not Configured'
                      : agent.connection === 'CONNECTION_ERROR'
                        ? 'Agent Connection Error'
                        : isBridgeOnline
                          ? 'Bridge Online — Agent Disconnected'
                          : 'Integration Not Available'}
              </span>
              <StatusBadge
                label={agent.connection.replaceAll('_', ' ')}
                tone={
                  agent.connection === 'AUTHENTICATION_ERROR' ||
                  agent.connection === 'SDK_MISSING' ||
                  agent.connection === 'CONNECTION_ERROR'
                    ? 'critical'
                    : 'warning'
                }
              />
            </div>
            <p className="mt-1 text-hygit-muted">
              {agent.currentActivity || agent.message || 'Awaiting connection check.'}
            </p>
            {agent.message && agent.message !== agent.currentActivity && (
              <p className="mt-1.5 break-all font-mono text-[11px] text-hygit-critical">
                {agent.message}
              </p>
            )}
          </div>
        </div>
      )}

      {feedback && (
        <div className="mb-5 rounded-lg border border-hygit-primary/30 bg-hygit-primary/10 px-4 py-2.5 text-xs text-hygit-primary">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Agent Connection"
          value={agent.connection.replaceAll('_', ' ')}
          hint={agent.integrationMode.replaceAll('_', ' ')}
          tone={
            isConnected
              ? 'success'
              : agent.connection === 'AUTHENTICATION_ERROR' ||
                  agent.connection === 'SDK_MISSING' ||
                  agent.connection === 'CONNECTION_ERROR'
                ? 'critical'
                : isBridgeOnline
                  ? 'warning'
                  : 'neutral'
          }
          icon={<Bot className="h-4 w-4" />}
        />
        <MetricCard label="Pending Tasks" value={agent.pendingCount} />
        <MetricCard label="Completed Tasks" value={agent.completedCount} tone="success" />
        <MetricCard label="Failed Tasks" value={agent.failedCount} tone={agent.failedCount > 0 ? 'critical' : 'neutral'} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel title="Agent Telemetry" subtitle="Confirmed state from Local Agent Bridge">
          <div className="space-y-3 text-xs">
            <div className="flex justify-between">
              <span className="text-hygit-muted">Availability</span>
              <span className="text-hygit-text">{agent.availability}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-hygit-muted">Active Task</span>
              <span className="font-mono text-hygit-text">{agent.activeTaskId || 'None'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-hygit-muted">Current Activity</span>
              <span className="text-hygit-text">{agent.currentActivity || 'Idle'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-hygit-muted">Last Communication</span>
              <span className="text-hygit-text">{formatTimestamp(agent.lastCommunicationAt)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-hygit-muted">Queue State</span>
              <StatusBadge
                label={agent.queuePaused ? 'PAUSED' : 'ACTIVE'}
                tone={agent.queuePaused ? 'warning' : 'success'}
              />
            </div>
          </div>
        </Panel>

        <Panel
          title="Submit Repair Task"
          subtitle={isConnected ? 'Dispatch directly to Antigravity' : 'Queue for human-assisted handoff'}
        >
          <form onSubmit={(e) => void handleSubmitTask(e)} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-hygit-muted">Incident ID *</label>
                <input
                  value={incidentId}
                  onChange={(e) => setIncidentId(e.target.value)}
                  placeholder="Enter incident ID"
                  className="w-full rounded border border-hygit-border bg-hygit-bg px-3 py-2 font-mono text-[11px] text-hygit-text focus:border-hygit-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-hygit-muted">Project</label>
                <select
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="w-full rounded border border-hygit-border bg-hygit-bg px-3 py-2 text-hygit-text focus:border-hygit-primary focus:outline-none"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-hygit-muted">Priority</label>
              <select
                value={priority}
                onChange={(e) =>
                  setPriority(e.target.value as 'CRITICAL' | 'HIGH' | 'NORMAL' | 'LOW')
                }
                className="w-full rounded border border-hygit-border bg-hygit-bg px-3 py-2 text-hygit-text focus:border-hygit-primary focus:outline-none"
              >
                <option value="CRITICAL">CRITICAL</option>
                <option value="HIGH">HIGH</option>
                <option value="NORMAL">NORMAL</option>
                <option value="LOW">LOW</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-hygit-muted">Task Description *</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the error to diagnose and repair…"
                className="w-full rounded border border-hygit-border bg-hygit-bg px-3 py-2 text-hygit-text focus:border-hygit-primary focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded border border-hygit-primary/40 bg-hygit-primary/15 px-3 py-1.5 font-medium text-hygit-primary hover:bg-hygit-primary/25"
            >
              <Send className="h-3.5 w-3.5" />
              Submit Repair Task
            </button>
          </form>
        </Panel>
      </div>
    </div>
  );
}
