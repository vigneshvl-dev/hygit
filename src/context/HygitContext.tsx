import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { hygitApi } from '../api/client';
import {
  DEFAULT_AGENT_STATUS,
  DEFAULT_PROJECTS,
  DEFAULT_SETTINGS,
  DEFAULT_SYSTEM_HEALTH,
} from '../data/defaults';
import type {
  ActivityLogEntry,
  AgentStatus,
  BackendConnectionState,
  CodeChangePatch,
  DetectedError,
  ErrorTrendPoint,
  GitRepositoryState,
  HygitSettings,
  Incident,
  Project,
  RepairJob,
  ScanResponse,
  SystemHealthSnapshot,
  VerificationRun,
  WorkspaceScan,
} from '../types/hygit';

const STORAGE_PROJECTS = 'hygit.projects.v1';
const STORAGE_SETTINGS = 'hygit.settings.v1';
const STORAGE_LOGS = 'hygit.local_logs.v1';

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

interface HygitContextValue {
  connection: BackendConnectionState;
  projects: Project[];
  scans: WorkspaceScan[];
  scanningIds: string[];
  errors: DetectedError[];
  incidents: Incident[];
  agent: AgentStatus;
  queue: RepairJob[];
  patches: CodeChangePatch[];
  verifications: VerificationRun[];
  gitStates: GitRepositoryState[];
  systemHealth: SystemHealthSnapshot;
  logs: ActivityLogEntry[];
  errorTrend: ErrorTrendPoint[];
  settings: HygitSettings;
  refreshBackend: () => Promise<void>;
  addProject: (
    data: Omit<Project, 'id' | 'createdAt' | 'updatedAt' | 'lastScanAt' | 'health'>
  ) => Promise<Project>;
  updateProject: (id: string, patch: Partial<Project>) => Promise<void>;
  removeProject: (id: string) => Promise<void>;
  scanProject: (id: string) => Promise<ScanResponse>;
  createRepairJob: (payload: {
    incidentId: string;
    projectId: string;
    description: string;
    priority: RepairJob['priority'];
  }) => Promise<void>;
  cancelRepairJob: (id: string) => Promise<void>;
  decidePatch: (
    id: string,
    decision: 'accept' | 'reject' | 'revise',
    note?: string
  ) => Promise<void>;
  updateSettings: (next: HygitSettings) => Promise<void>;
  toggleQueuePause: () => void;
  appendLocalLog: (entry: Omit<ActivityLogEntry, 'id' | 'timestamp'>) => void;
}

const HygitContext = createContext<HygitContextValue | null>(null);

export function HygitProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<HygitSettings>(() =>
    loadJson<HygitSettings>(STORAGE_SETTINGS, DEFAULT_SETTINGS)
  );
  const [projects, setProjects] = useState<Project[]>(() =>
    loadJson<Project[]>(STORAGE_PROJECTS, DEFAULT_PROJECTS)
  );
  const [logs, setLogs] = useState<ActivityLogEntry[]>(() =>
    loadJson<ActivityLogEntry[]>(STORAGE_LOGS, [])
  );

  const [errors, setErrors] = useState<DetectedError[]>([]);
  const [scans, setScans] = useState<WorkspaceScan[]>([]);
  const [scanningIds, setScanningIds] = useState<string[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [agent, setAgent] = useState<AgentStatus>(DEFAULT_AGENT_STATUS);
  const [queue, setQueue] = useState<RepairJob[]>([]);
  const [patches, setPatches] = useState<CodeChangePatch[]>([]);
  const [verifications, setVerifications] = useState<VerificationRun[]>([]);
  const [gitStates, setGitStates] = useState<GitRepositoryState[]>([]);
  const [systemHealth, setSystemHealth] = useState<SystemHealthSnapshot>(
    DEFAULT_SYSTEM_HEALTH
  );
  const [errorTrend, setErrorTrend] = useState<ErrorTrendPoint[]>([]);

  const [connection, setConnection] = useState<BackendConnectionState>({
    connected: false,
    checking: true,
    apiBaseUrl: settings.agent.bridgeUrl || hygitApi.baseUrl,
    environment: 'local',
    lastCheckedAt: null,
    error: null,
  });

  useEffect(() => {
    window.localStorage.setItem(STORAGE_PROJECTS, JSON.stringify(projects));
  }, [projects]);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_LOGS, JSON.stringify(logs.slice(0, 200)));
  }, [logs]);

  const appendLocalLog = useCallback(
    (entry: Omit<ActivityLogEntry, 'id' | 'timestamp'>) => {
      setLogs((prev) => [
        {
          ...entry,
          id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: new Date().toISOString(),
        },
        ...prev,
      ]);
    },
    []
  );

  const refreshBackend = useCallback(async (silent = false) => {
    const baseUrl = settings.agent.bridgeUrl || hygitApi.baseUrl;
    if (!silent) {
      setConnection((prev) => ({ ...prev, checking: true, apiBaseUrl: baseUrl }));
    }
    try {
      const ping = await hygitApi.ping(baseUrl);
      const env =
        ping.environment === 'production' ||
        ping.environment === 'staging' ||
        ping.environment === 'development'
          ? ping.environment
          : 'local';

      const [
        healthRes,
        trendRes,
        projectsRes,
        scansRes,
        errorsRes,
        incidentsRes,
        agentRes,
        queueRes,
        patchesRes,
        verifRes,
        gitRes,
        logsRes,
      ] = await Promise.allSettled([
        hygitApi.getSystemHealth(baseUrl),
        hygitApi.getErrorTrend(baseUrl),
        hygitApi.getProjects(baseUrl),
        hygitApi.getScans(baseUrl),
        hygitApi.getErrors(baseUrl),
        hygitApi.getIncidents(baseUrl),
        hygitApi.getAgentStatus(baseUrl),
        hygitApi.getQueue(baseUrl),
        hygitApi.getPatches(baseUrl),
        hygitApi.getVerifications(baseUrl),
        hygitApi.getGitStates(baseUrl),
        hygitApi.getLogs(baseUrl),
      ]);

      if (healthRes.status === 'fulfilled') setSystemHealth(healthRes.value);
      if (trendRes.status === 'fulfilled') setErrorTrend(trendRes.value);
      if (projectsRes.status === 'fulfilled') setProjects(projectsRes.value);
      if (scansRes.status === 'fulfilled') setScans(scansRes.value);
      if (errorsRes.status === 'fulfilled') setErrors(errorsRes.value);
      if (incidentsRes.status === 'fulfilled') setIncidents(incidentsRes.value);
      if (agentRes.status === 'fulfilled') setAgent(agentRes.value);
      if (queueRes.status === 'fulfilled') setQueue(queueRes.value);
      if (patchesRes.status === 'fulfilled') setPatches(patchesRes.value);
      if (verifRes.status === 'fulfilled') setVerifications(verifRes.value);
      if (gitRes.status === 'fulfilled') setGitStates(gitRes.value);
      if (logsRes.status === 'fulfilled') setLogs(logsRes.value);

      setConnection({
        connected: true,
        checking: false,
        apiBaseUrl: baseUrl,
        environment: env,
        lastCheckedAt: new Date().toISOString(),
        error: null,
      });
    } catch (err) {
      setSystemHealth(DEFAULT_SYSTEM_HEALTH);
      setAgent({
        ...DEFAULT_AGENT_STATUS,
        bridgeEndpoint: `${baseUrl}/agent`,
      });
      setConnection({
        connected: false,
        checking: false,
        apiBaseUrl: baseUrl,
        environment: 'local',
        lastCheckedAt: new Date().toISOString(),
        error: err instanceof Error ? err.message : 'Unable to reach HYGIT backend',
      });
    }
  }, [settings.agent.bridgeUrl]);

  useEffect(() => {
    void refreshBackend(false);
    const timer = window.setInterval(() => {
      void refreshBackend(true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [refreshBackend]);

  const addProject = useCallback(
    async (
      data: Omit<Project, 'id' | 'createdAt' | 'updatedAt' | 'lastScanAt' | 'health'>
    ): Promise<Project> => {
      if (connection.connected) {
        const created = await hygitApi.createProject(data, connection.apiBaseUrl);
        setProjects((prev) => [created, ...prev]);
        return created;
      }
      const now = new Date().toISOString();
      const created: Project = {
        ...data,
        id: `proj-${Date.now().toString(36)}`,
        health: 'UNKNOWN',
        lastScanAt: null,
        createdAt: now,
        updatedAt: now,
      };
      setProjects((prev) => [created, ...prev]);
      appendLocalLog({
        actor: 'local-user',
        projectId: created.id,
        projectName: created.name,
        eventType: 'PROJECT_UPDATED',
        details: `Registered project "${created.name}" locally (backend disconnected).`,
        severity: 'INFO',
      });
      return created;
    },
    [appendLocalLog, connection.apiBaseUrl, connection.connected]
  );

  const updateProject = useCallback(
    async (id: string, patch: Partial<Project>) => {
      if (connection.connected) {
        const updated = await hygitApi.updateProject(id, patch, connection.apiBaseUrl);
        setProjects((prev) => prev.map((p) => (p.id === id ? updated : p)));
        return;
      }
      setProjects((prev) =>
        prev.map((p) =>
          p.id === id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p
        )
      );
      appendLocalLog({
        actor: 'local-user',
        projectId: id,
        projectName: patch.name || null,
        eventType: 'PROJECT_UPDATED',
        details: `Updated project configuration locally (${id}).`,
        severity: 'INFO',
      });
    },
    [appendLocalLog, connection.apiBaseUrl, connection.connected]
  );

  const removeProject = useCallback(
    async (id: string) => {
      if (connection.connected) {
        await hygitApi.deleteProject(id, connection.apiBaseUrl);
      }
      setProjects((prev) => prev.filter((p) => p.id !== id));
      setScans((prev) => prev.filter((s) => s.projectId !== id));
      setErrors((prev) => prev.filter((e) => e.projectId !== id));
      setIncidents((prev) => prev.filter((i) => i.projectId !== id));
      setQueue((prev) => prev.filter((j) => j.projectId !== id));
      setPatches((prev) => prev.filter((p) => p.projectId !== id));
      setVerifications((prev) => prev.filter((v) => v.projectId !== id));
      setGitStates((prev) => prev.filter((g) => g.projectId !== id));
      setLogs((prev) => prev.filter((l) => l.projectId !== id));
    },
    [connection.apiBaseUrl, connection.connected]
  );

  const scanProject = useCallback(
    async (id: string): Promise<ScanResponse> => {
      const target = projects.find((p) => p.id === id);
      if (!connection.connected) {
        const msg = `Cannot scan "${target?.name || id}" because HYGIT backend is disconnected.`;
        appendLocalLog({
          actor: 'local-user',
          projectId: id,
          projectName: target?.name || null,
          eventType: 'SYSTEM',
          details: msg,
          severity: 'MEDIUM',
        });
        throw new Error(msg);
      }
      if (scanningIds.includes(id)) {
        throw new Error(`Scan already in progress for "${target?.name || id}".`);
      }

      setScanningIds((prev) => [...prev, id]);
      try {
        const res = await hygitApi.scanProject(id, connection.apiBaseUrl);
        setProjects((prev) =>
          prev.map((p) => (p.id === id ? res.project : p))
        );
        setScans((prev) => [res.scan, ...prev]);
        setErrors((prev) => [
          ...res.errors,
          ...prev.filter((e) => e.projectId !== id),
        ]);
        if (res.incidents.length > 0) {
          setIncidents((prev) => [...res.incidents, ...prev]);
        }
        setVerifications((prev) => [res.verification, ...prev]);
        void refreshBackend(true);
        return res;
      } finally {
        setScanningIds((prev) => prev.filter((item) => item !== id));
      }
    },
    [
      appendLocalLog,
      connection.apiBaseUrl,
      connection.connected,
      projects,
      refreshBackend,
      scanningIds,
    ]
  );

  const createRepairJob = useCallback(
    async (payload: {
      incidentId: string;
      projectId: string;
      description: string;
      priority: RepairJob['priority'];
    }) => {
      if (connection.connected) {
        const job = await hygitApi.createRepairJob(payload, connection.apiBaseUrl);
        setQueue((prev) => [job, ...prev]);
        return;
      }
      const project = projects.find((p) => p.id === payload.projectId);
      const now = new Date().toISOString();
      const job: RepairJob = {
        id: `job-${Date.now().toString(36)}`,
        incidentId: payload.incidentId,
        projectId: payload.projectId,
        projectName: project?.name || payload.projectId,
        description: payload.description,
        priority: payload.priority,
        assignedAgent: 'Antigravity (Awaiting Bridge)',
        createdAt: now,
        updatedAt: now,
        state: 'PENDING',
        errorMessage: null,
        attempts: 0,
      };
      setQueue((prev) => [job, ...prev]);
      appendLocalLog({
        actor: 'local-user',
        projectId: job.projectId,
        projectName: job.projectName,
        eventType: 'REPAIR_SUBMITTED',
        details: `Queued repair job ${job.id} locally (awaiting backend & agent bridge).`,
        severity: 'INFO',
      });
    },
    [appendLocalLog, connection.apiBaseUrl, connection.connected, projects]
  );

  const cancelRepairJob = useCallback(
    async (id: string) => {
      if (connection.connected) {
        const updated = await hygitApi.cancelRepairJob(id, connection.apiBaseUrl);
        setQueue((prev) => prev.map((j) => (j.id === id ? updated : j)));
        return;
      }
      setQueue((prev) =>
        prev.map((j) =>
          j.id === id
            ? { ...j, state: 'CANCELLED', updatedAt: new Date().toISOString() }
            : j
        )
      );
    },
    [connection.apiBaseUrl, connection.connected]
  );

  const decidePatch = useCallback(
    async (id: string, decision: 'accept' | 'reject' | 'revise', note?: string) => {
      if (connection.connected) {
        const updated = await hygitApi.decidePatch(
          id,
          decision,
          note,
          connection.apiBaseUrl
        );
        setPatches((prev) => prev.map((p) => (p.id === id ? updated : p)));
        void refreshBackend(true);
      }
    },
    [connection.apiBaseUrl, connection.connected, refreshBackend]
  );

  const updateSettings = useCallback(
    async (next: HygitSettings) => {
      setSettings(next);
      if (connection.connected) {
        await hygitApi.updateSettings(next, next.agent.bridgeUrl || connection.apiBaseUrl);
      }
      appendLocalLog({
        actor: 'local-user',
        projectId: null,
        projectName: null,
        eventType: 'SYSTEM',
        details: 'Updated HYGIT dashboard settings.',
        severity: 'INFO',
      });
    },
    [appendLocalLog, connection.apiBaseUrl, connection.connected]
  );

  const toggleQueuePause = useCallback(() => {
    setAgent((prev) => ({ ...prev, queuePaused: !prev.queuePaused }));
  }, []);

  const value = useMemo<HygitContextValue>(
    () => ({
      connection,
      projects,
      scans,
      scanningIds,
      errors,
      incidents,
      agent,
      queue,
      patches,
      verifications,
      gitStates,
      systemHealth,
      logs,
      errorTrend,
      settings,
      refreshBackend,
      addProject,
      updateProject,
      removeProject,
      scanProject,
      createRepairJob,
      cancelRepairJob,
      decidePatch,
      updateSettings,
      toggleQueuePause,
      appendLocalLog,
    }),
    [
      connection,
      projects,
      scans,
      scanningIds,
      errors,
      incidents,
      agent,
      queue,
      patches,
      verifications,
      gitStates,
      systemHealth,
      logs,
      errorTrend,
      settings,
      refreshBackend,
      addProject,
      updateProject,
      removeProject,
      scanProject,
      createRepairJob,
      cancelRepairJob,
      decidePatch,
      updateSettings,
      toggleQueuePause,
      appendLocalLog,
    ]
  );

  return <HygitContext.Provider value={value}>{children}</HygitContext.Provider>;
}

export function useHygit() {
  const ctx = useContext(HygitContext);
  if (!ctx) {
    throw new Error('useHygit must be used within HygitProvider');
  }
  return ctx;
}
