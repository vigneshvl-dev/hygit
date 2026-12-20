import React, { useState } from 'react';
import { Save } from 'lucide-react';
import { useHygit } from '../context/HygitContext';
import type { HygitSettings } from '../types/hygit';
import { PageHeader, Panel } from '../components/ui/Primitives';

export function SettingsPage() {
  const { settings, updateSettings } = useHygit();
  const [draft, setDraft] = useState<HygitSettings>(settings);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings(draft);
    setSavedMsg('Settings saved.');
    window.setTimeout(() => setSavedMsg(null), 2500);
  };

  return (
    <div>
      <PageHeader
        title="Settings"
        description="Configure general preferences, Local Agent Bridge endpoint, project defaults, and security rules."
      />

      <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
        {savedMsg && (
          <div className="rounded-lg border border-hygit-success/40 bg-hygit-success/10 px-4 py-2 text-xs text-hygit-success">
            {savedMsg}
          </div>
        )}

        <Panel title="General Settings">
          <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-hygit-muted">Application Name</label>
              <input
                value={draft.general.appName}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    general: { ...draft.general, appName: e.target.value },
                  })
                }
                className="w-full rounded border border-hygit-border bg-hygit-bg px-3 py-2 text-hygit-text focus:border-hygit-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-hygit-muted">Timezone</label>
              <input
                value={draft.general.timezone}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    general: { ...draft.general, timezone: e.target.value },
                  })
                }
                className="w-full rounded border border-hygit-border bg-hygit-bg px-3 py-2 text-hygit-text focus:border-hygit-primary focus:outline-none"
              />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-6 text-xs">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.general.notificationsEnabled}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    general: {
                      ...draft.general,
                      notificationsEnabled: e.target.checked,
                    },
                  })
                }
              />
              Enable notifications
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.general.notifyOnCritical}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    general: {
                      ...draft.general,
                      notifyOnCritical: e.target.checked,
                    },
                  })
                }
              />
              Notify on critical incidents
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.general.notifyOnPatchReady}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    general: {
                      ...draft.general,
                      notifyOnPatchReady: e.target.checked,
                    },
                  })
                }
              />
              Notify when patch is ready
            </label>
          </div>
        </Panel>

        <Panel title="Agent Settings" subtitle="No secrets are stored or exposed in the frontend.">
          <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-hygit-muted">Integration Mode</label>
              <select
                value={draft.agent.integrationMode}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    agent: {
                      ...draft.agent,
                      integrationMode: e.target.value as
                        | 'LOCAL_BRIDGE'
                        | 'HUMAN_HANDOFF',
                    },
                  })
                }
                className="w-full rounded border border-hygit-border bg-hygit-bg px-3 py-2 text-hygit-text focus:border-hygit-primary focus:outline-none"
              >
                <option value="LOCAL_BRIDGE">Local Antigravity Bridge</option>
                <option value="HUMAN_HANDOFF">Human-Assisted Handoff</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-hygit-muted">HYGIT API / Bridge URL</label>
              <input
                value={draft.agent.bridgeUrl}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    agent: { ...draft.agent, bridgeUrl: e.target.value },
                  })
                }
                className="w-full rounded border border-hygit-border bg-hygit-bg px-3 py-2 font-mono text-[11px] text-hygit-text focus:border-hygit-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-hygit-muted">Task Timeout (seconds)</label>
              <input
                type="number"
                min={30}
                value={draft.agent.taskTimeoutSeconds}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    agent: {
                      ...draft.agent,
                      taskTimeoutSeconds: Number(e.target.value) || 300,
                    },
                  })
                }
                className="w-full rounded border border-hygit-border bg-hygit-bg px-3 py-2 text-hygit-text focus:border-hygit-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-hygit-muted">Queue Concurrency</label>
              <input
                type="number"
                min={1}
                max={8}
                value={draft.agent.queueConcurrency}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    agent: {
                      ...draft.agent,
                      queueConcurrency: Number(e.target.value) || 1,
                    },
                  })
                }
                className="w-full rounded border border-hygit-border bg-hygit-bg px-3 py-2 text-hygit-text focus:border-hygit-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-hygit-muted">Max Retries</label>
              <input
                type="number"
                min={0}
                max={5}
                value={draft.agent.maxRetries}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    agent: {
                      ...draft.agent,
                      maxRetries: Number(e.target.value) || 0,
                    },
                  })
                }
                className="w-full rounded border border-hygit-border bg-hygit-bg px-3 py-2 text-hygit-text focus:border-hygit-primary focus:outline-none"
              />
            </div>
          </div>
          <div className="mt-4 text-xs">
            <label className="flex items-center gap-2 font-medium text-hygit-text">
              <input
                type="checkbox"
                checked={draft.agent.autoRepairEnabled}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    agent: {
                      ...draft.agent,
                      autoRepairEnabled: e.target.checked,
                    },
                  })
                }
              />
              Auto Repair (automatically dispatch eligible detected incidents to Antigravity)
            </label>
          </div>
        </Panel>

        <Panel title="Security Settings">
          <div className="flex flex-wrap gap-6 text-xs">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.security.localOnlyCommunication}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    security: {
                      ...draft.security,
                      localOnlyCommunication: e.target.checked,
                    },
                  })
                }
              />
              Local-only communication
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.security.requireAuth}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    security: {
                      ...draft.security,
                      requireAuth: e.target.checked,
                    },
                  })
                }
              />
              Require authentication
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.security.auditLoggingEnabled}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    security: {
                      ...draft.security,
                      auditLoggingEnabled: e.target.checked,
                    },
                  })
                }
              />
              Audit logging enabled
            </label>
          </div>
        </Panel>

        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded border border-hygit-primary/40 bg-hygit-primary/15 px-4 py-2 text-xs font-medium text-hygit-primary hover:bg-hygit-primary/25"
          >
            <Save className="h-3.5 w-3.5" />
            Save Settings
          </button>
        </div>
      </form>
    </div>
  );
}
