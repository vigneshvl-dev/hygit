import type {
  AgentStatus,
  HygitSettings,
  Project,
  SystemHealthSnapshot,
} from '../types/hygit';

export const DEFAULT_PROJECTS: Project[] = [
  {
    id: 'proj-hyna-studio',
    name: 'Hyna Studio Website',
    repoUrl: '',
    localPath: '',
    language: 'TypeScript',
    framework: 'Web Application (Configure in Settings)',
    buildCommand: '',
    testCommand: '',
    health: 'UNKNOWN',
    lastScanAt: null,
    monitoringEnabled: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

export const DEFAULT_AGENT_STATUS: AgentStatus = {
  connection: 'INTEGRATION_NOT_AVAILABLE',
  integrationMode: 'HUMAN_HANDOFF',
  availability: 'UNAVAILABLE',
  activeTaskId: null,
  activeTaskTitle: null,
  lastCompletedTaskId: null,
  lastCompletedAt: null,
  pendingCount: 0,
  completedCount: 0,
  failedCount: 0,
  lastCommunicationAt: null,
  currentActivity: null,
  queuePaused: false,
  bridgeEndpoint: 'http://127.0.0.1:4000/api/v1/agent',
  message:
    'Local Antigravity Agent Bridge is not confirmed reachable. Operating in human-assisted handoff mode.',
};

export const DEFAULT_SYSTEM_HEALTH: SystemHealthSnapshot = {
  capturedAt: null,
  runtime: 'OFFLINE',
  httpServer: 'OFFLINE',
  agentBridge: 'OFFLINE',
  database: 'OFFLINE',
  monitoring: 'OFFLINE',
  elixirAppStatus: 'OFFLINE',
  erlangVmStatus: 'OFFLINE',
  supervisionTreesHealthy: null,
  jobQueueStatus: 'OFFLINE',
  memoryUsedMb: null,
  cpuPercent: null,
  processCount: null,
  uptimeSeconds: null,
  errorRatePercent: null,
};

export const DEFAULT_SETTINGS: HygitSettings = {
  general: {
    appName: 'HYGIT',
    theme: 'dark',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    notificationsEnabled: true,
    notifyOnCritical: true,
    notifyOnPatchReady: true,
  },
  agent: {
    integrationMode: 'LOCAL_BRIDGE',
    bridgeUrl: 'http://127.0.0.1:4000/api/v1',
    taskTimeoutSeconds: 300,
    queueConcurrency: 1,
    maxRetries: 2,
  },
  projects: {
    defaultMonitoringIntervalSeconds: 60,
    defaultBuildCommand: '',
    defaultTestCommand: '',
  },
  security: {
    localOnlyCommunication: true,
    requireAuth: false,
    allowedRepoDirectories: [],
    auditLoggingEnabled: true,
  },
};
