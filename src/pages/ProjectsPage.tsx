import React, { useState } from 'react';
import {
  FolderGit2,
  Pencil,
  Play,
  Plus,
  Power,
  Trash2,
  X,
} from 'lucide-react';
import { useHygit } from '../context/HygitContext';
import type { Project } from '../types/hygit';
import {
  EmptyState,
  formatTimestamp,
  PageHeader,
  Panel,
  StatusBadge,
} from '../components/ui/Primitives';

interface FormState {
  name: string;
  repoUrl: string;
  localPath: string;
  language: string;
  framework: string;
  buildCommand: string;
  testCommand: string;
  monitoringEnabled: boolean;
}

const EMPTY_FORM: FormState = {
  name: '',
  repoUrl: '',
  localPath: '',
  language: 'TypeScript',
  framework: '',
  buildCommand: '',
  testCommand: '',
  monitoringEnabled: false,
};

export function ProjectsPage() {
  const { projects, addProject, updateProject, removeProject, scanProject } =
    useHygit();
  const [selectedId, setSelectedId] = useState<string | null>(
    projects[0]?.id || null
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  const selected = projects.find((p) => p.id === selectedId) || null;

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (p: Project) => {
    setEditingId(p.id);
    setForm({
      name: p.name,
      repoUrl: p.repoUrl,
      localPath: p.localPath,
      language: p.language,
      framework: p.framework,
      buildCommand: p.buildCommand,
      testCommand: p.testCommand,
      monitoringEnabled: p.monitoringEnabled,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setFormError('Project name is required.');
      return;
    }
    if (editingId) {
      await updateProject(editingId, { ...form, name: form.name.trim() });
    } else {
      const created = await addProject({ ...form, name: form.name.trim() });
      setSelectedId(created.id);
    }
    setModalOpen(false);
  };

  return (
    <div>
      <PageHeader
        title="Projects"
        description="Register and monitor software repositories managed by HYGIT."
        actions={
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 rounded border border-hygit-primary/40 bg-hygit-primary/10 px-3 py-1.5 text-xs font-medium text-hygit-primary hover:bg-hygit-primary/20"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Project
          </button>
        }
      />

      {projects.length === 0 ? (
        <EmptyState
          title="No projects registered"
          description="Add a software repository to begin monitoring, diagnostics, and autonomous repair workflows."
          icon={<FolderGit2 className="h-5 w-5" />}
          action={
            <button
              type="button"
              onClick={openAdd}
              className="rounded border border-hygit-primary/40 bg-hygit-primary/10 px-3 py-1.5 text-xs font-medium text-hygit-primary"
            >
              Add Project
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Registry Table */}
          <div className="lg:col-span-2">
            <Panel title="Project Registry" subtitle={`${projects.length} registered`}>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-hygit-border text-[11px] uppercase tracking-wider text-hygit-muted">
                    <tr>
                      <th className="py-2 pr-3">Project</th>
                      <th className="py-2 pr-3">Stack</th>
                      <th className="py-2 pr-3">Health</th>
                      <th className="py-2 pr-3">Monitoring</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hygit-border">
                    {projects.map((p) => (
                      <tr
                        key={p.id}
                        onClick={() => setSelectedId(p.id)}
                        className={`cursor-pointer transition-colors hover:bg-hygit-elevated/40 ${
                          selectedId === p.id ? 'bg-hygit-elevated/60' : ''
                        }`}
                      >
                        <td className="py-3 pr-3">
                          <div className="font-medium text-hygit-text">{p.name}</div>
                          <div className="font-mono text-[10px] text-hygit-muted">
                            {p.id}
                          </div>
                        </td>
                        <td className="py-3 pr-3 text-hygit-muted">
                          <div>{p.language || '—'}</div>
                          <div className="text-[10px]">{p.framework || '—'}</div>
                        </td>
                        <td className="py-3 pr-3">
                          <StatusBadge
                            label={p.health}
                            tone={
                              p.health === 'HEALTHY'
                                ? 'success'
                                : p.health === 'DEGRADED'
                                  ? 'warning'
                                  : p.health === 'CRITICAL'
                                    ? 'critical'
                                    : 'neutral'
                            }
                          />
                        </td>
                        <td className="py-3 pr-3">
                          <StatusBadge
                            label={p.monitoringEnabled ? 'Enabled' : 'Disabled'}
                            tone={p.monitoringEnabled ? 'success' : 'neutral'}
                            dot
                          />
                        </td>
                        <td
                          className="py-3 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              title="Scan Project"
                              onClick={() => void scanProject(p.id)}
                              className="rounded border border-hygit-border bg-hygit-bg p-1.5 text-hygit-muted hover:text-hygit-primary"
                            >
                              <Play className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              title={
                                p.monitoringEnabled
                                  ? 'Disable Monitoring'
                                  : 'Enable Monitoring'
                              }
                              onClick={() =>
                                void updateProject(p.id, {
                                  monitoringEnabled: !p.monitoringEnabled,
                                })
                              }
                              className="rounded border border-hygit-border bg-hygit-bg p-1.5 text-hygit-muted hover:text-hygit-success"
                            >
                              <Power className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              title="Edit Project"
                              onClick={() => openEdit(p)}
                              className="rounded border border-hygit-border bg-hygit-bg p-1.5 text-hygit-muted hover:text-hygit-text"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              title="Remove Project"
                              onClick={() => void removeProject(p.id)}
                              className="rounded border border-hygit-border bg-hygit-bg p-1.5 text-hygit-muted hover:text-hygit-critical"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>

          {/* Detail Panel */}
          <div>
            <Panel
              title={selected ? selected.name : 'Project Details'}
              subtitle={selected ? selected.id : 'Select a project from the registry'}
            >
              {!selected ? (
                <p className="text-xs text-hygit-muted">
                  Select a project to inspect repository metadata, commands, and scan status.
                </p>
              ) : (
                <div className="space-y-3 text-xs">
                  <div>
                    <div className="text-hygit-muted">Repository URL</div>
                    <div className="mt-0.5 break-all font-mono text-hygit-text">
                      {selected.repoUrl || 'Not configured'}
                    </div>
                  </div>
                  <div>
                    <div className="text-hygit-muted">Local Repository Path</div>
                    <div className="mt-0.5 break-all font-mono text-hygit-text">
                      {selected.localPath || 'Not configured'}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="text-hygit-muted">Language</div>
                      <div className="mt-0.5 text-hygit-text">
                        {selected.language || '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-hygit-muted">Last Scan</div>
                      <div className="mt-0.5 text-hygit-text">
                        {formatTimestamp(selected.lastScanAt)}
                      </div>
                    </div>
                  </div>
                  <div>
                    <div className="text-hygit-muted">Build Command</div>
                    <code className="mt-0.5 block rounded border border-hygit-border bg-hygit-bg px-2 py-1 font-mono text-[11px] text-hygit-text">
                      {selected.buildCommand || 'Not configured'}
                    </code>
                  </div>
                  <div>
                    <div className="text-hygit-muted">Test Command</div>
                    <code className="mt-0.5 block rounded border border-hygit-border bg-hygit-bg px-2 py-1 font-mono text-[11px] text-hygit-text">
                      {selected.testCommand || 'Not configured'}
                    </code>
                  </div>
                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => openEdit(selected)}
                      className="flex-1 rounded border border-hygit-border bg-hygit-elevated px-3 py-1.5 text-xs font-medium text-hygit-text hover:border-hygit-primary/50"
                    >
                      Configure
                    </button>
                    <button
                      type="button"
                      onClick={() => void scanProject(selected.id)}
                      className="flex-1 rounded border border-hygit-primary/40 bg-hygit-primary/10 px-3 py-1.5 text-xs font-medium text-hygit-primary hover:bg-hygit-primary/20"
                    >
                      Scan Project
                    </button>
                  </div>
                </div>
              )}
            </Panel>
          </div>
        </div>
      )}

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-lg border border-hygit-border bg-hygit-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-hygit-border px-5 py-3.5">
              <h3 className="text-sm font-semibold">
                {editingId ? 'Edit Project' : 'Add Project'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-hygit-muted hover:text-hygit-text"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSave(e)} className="space-y-3 p-5 text-xs">
              {formError && (
                <div className="rounded border border-hygit-critical/40 bg-hygit-critical/10 px-3 py-2 text-hygit-critical">
                  {formError}
                </div>
              )}
              <div>
                <label className="mb-1 block text-hygit-muted">Project Name *</label>
                <input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded border border-hygit-border bg-hygit-bg px-3 py-2 text-hygit-text focus:border-hygit-primary focus:outline-none"
                  placeholder="e.g. Hyna Studio Website"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-hygit-muted">Repository URL</label>
                  <input
                    value={form.repoUrl}
                    onChange={(e) => setForm({ ...form, repoUrl: e.target.value })}
                    className="w-full rounded border border-hygit-border bg-hygit-bg px-3 py-2 font-mono text-[11px] text-hygit-text focus:border-hygit-primary focus:outline-none"
                    placeholder="https://github.com/org/repo"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-hygit-muted">Local Path</label>
                  <input
                    value={form.localPath}
                    onChange={(e) => setForm({ ...form, localPath: e.target.value })}
                    className="w-full rounded border border-hygit-border bg-hygit-bg px-3 py-2 font-mono text-[11px] text-hygit-text focus:border-hygit-primary focus:outline-none"
                    placeholder="/path/to/repo"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-hygit-muted">Language</label>
                  <input
                    value={form.language}
                    onChange={(e) => setForm({ ...form, language: e.target.value })}
                    className="w-full rounded border border-hygit-border bg-hygit-bg px-3 py-2 text-hygit-text focus:border-hygit-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-hygit-muted">Framework</label>
                  <input
                    value={form.framework}
                    onChange={(e) => setForm({ ...form, framework: e.target.value })}
                    className="w-full rounded border border-hygit-border bg-hygit-bg px-3 py-2 text-hygit-text focus:border-hygit-primary focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-hygit-muted">Build Command</label>
                  <input
                    value={form.buildCommand}
                    onChange={(e) =>
                      setForm({ ...form, buildCommand: e.target.value })
                    }
                    className="w-full rounded border border-hygit-border bg-hygit-bg px-3 py-2 font-mono text-[11px] text-hygit-text focus:border-hygit-primary focus:outline-none"
                    placeholder="npm run build"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-hygit-muted">Test Command</label>
                  <input
                    value={form.testCommand}
                    onChange={(e) => setForm({ ...form, testCommand: e.target.value })}
                    className="w-full rounded border border-hygit-border bg-hygit-bg px-3 py-2 font-mono text-[11px] text-hygit-text focus:border-hygit-primary focus:outline-none"
                    placeholder="npm test"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 pt-1 text-hygit-text">
                <input
                  type="checkbox"
                  checked={form.monitoringEnabled}
                  onChange={(e) =>
                    setForm({ ...form, monitoringEnabled: e.target.checked })
                  }
                  className="rounded border-hygit-border bg-hygit-bg"
                />
                Enable monitoring
              </label>
              <div className="flex justify-end gap-2 border-t border-hygit-border pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded border border-hygit-border bg-hygit-elevated px-3 py-1.5 font-medium text-hygit-text"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded border border-hygit-primary/40 bg-hygit-primary/15 px-3 py-1.5 font-medium text-hygit-primary hover:bg-hygit-primary/25"
                >
                  Save Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
