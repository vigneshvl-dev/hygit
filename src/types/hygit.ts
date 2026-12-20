export type NavSection =
  | 'overview'
  | 'projects'
  | 'errors'
  | 'incidents'
  | 'agent'
  | 'queue'
  | 'changes'
  | 'verification'
  | 'git'
  | 'health'
  | 'logs'
  | 'settings';

export type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';

export type IncidentState =
  | 'DETECTED'
  | 'DIAGNOSING'
  | 'REPAIR_REQUESTED'
  | 'REPAIRING'
  | 'REPAIR_PROPOSED'
  | 'AWAITING_VERIFICATION'
  | 'VERIFYING'
  | 'VERIFIED'
  | 'AWAITING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'FAILED'
  | 'ROLLED_BACK'
  | 'HUMAN_REVIEW_REQUIRED';

export type ErrorCategory =
  | 'javascript'
  | 'typescript'
  | 'build_failure'
  | 'compilation'
  | 'api_failure'
  | 'http_error'
  | 'database_failure'
  | 'runtime_exception'
  | 'dependency_error'
  | 'test_failure';

export type CheckResult = 'PASSED' | 'FAILED' | 'RUNNING' | 'NOT_RUN';

export type ServiceStatus = 'ONLINE' | 'DEGRADED' | 'OFFLINE' | 'UNCONFIGURED';

export type AgentConnectionStatus =
  | 'NOT_CONFIGURED'
  | 'SDK_MISSING'
  | 'AUTHENTICATION_ERROR'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'BUSY'
  | 'OFFLINE'
  | 'CONNECTION_ERROR'
  | 'DISCONNECTED'
  | 'INTEGRATION_NOT_AVAILABLE';

export type JobState =
  | 'PENDING'
  | 'RUNNING'
  | 'PAUSED'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export type JobPriority = 'CRITICAL' | 'HIGH' | 'NORMAL' | 'LOW';

export interface Project {
  id: string;
  name: string;
  repoUrl: string;
  localPath: string;
  language: string;
  framework: string;
  buildCommand: string;
  testCommand: string;
  health: 'HEALTHY' | 'DEGRADED' | 'CRITICAL' | 'UNKNOWN';
  lastScanAt: string | null;
  monitoringEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DetectedError {
  id: string;
  projectId: string;
  projectName: string;
  message: string;
  type: ErrorCategory;
  severity: Severity;
  filePath: string | null;
  line: number | null;
  column: number | null;
  stackTrace: string | null;
  firstDetectedAt: string;
  lastDetectedAt: string;
  occurrenceCount: number;
  incidentId: string | null;
}

export interface IncidentTimelineEntry {
  id: string;
  state: IncidentState;
  timestamp: string;
  actor: string;
  note: string;
}

export interface Incident {
  id: string;
  projectId: string;
  projectName: string;
  errorCategory: ErrorCategory;
  severity: Severity;
  detectedAt: string;
  status: IncidentState;
  summary: string;
  rootCauseHypothesis: string | null;
  evidence: string[];
  affectedFiles: string[];
  relatedLogIds: string[];
  agentInvestigation: string | null;
  proposedPatchId: string | null;
  verificationRunId: string | null;
  timeline: IncidentTimelineEntry[];
}

export interface AgentStatus {
  connection: AgentConnectionStatus;
  integrationMode: 'LOCAL_BRIDGE' | 'HUMAN_HANDOFF' | 'NONE';
  availability: 'AVAILABLE' | 'BUSY' | 'UNAVAILABLE';
  activeTaskId: string | null;
  activeTaskTitle: string | null;
  lastCompletedTaskId: string | null;
  lastCompletedAt: string | null;
  pendingCount: number;
  completedCount: number;
  failedCount: number;
  lastCommunicationAt: string | null;
  currentActivity: string | null;
  queuePaused: boolean;
  bridgeEndpoint: string;
  message: string | null;
}

export interface RepairJob {
  id: string;
  incidentId: string;
  projectId: string;
  projectName: string;
  description: string;
  priority: JobPriority;
  assignedAgent: string;
  createdAt: string;
  updatedAt: string;
  state: JobState;
  errorMessage: string | null;
  attempts: number;
}

export interface CodeChangePatch {
  id: string;
  incidentId: string;
  projectId: string;
  projectName: string;
  status: 'PENDING_REVIEW' | 'ACCEPTED' | 'REJECTED' | 'REVISION_REQUESTED';
  explanation: string;
  createdAt: string;
  addedLines: number;
  removedLines: number;
  files: Array<{
    path: string;
    originalCode: string;
    proposedCode: string;
    diff: string;
    addedLines: number;
    removedLines: number;
  }>;
}

export interface VerificationCheck {
  id: string;
  name:
    | 'Code Formatting'
    | 'Compilation'
    | 'Unit Tests'
    | 'Integration Tests'
    | 'Build'
    | 'Security Checks'
    | 'Health Checks';
  result: CheckResult;
  command: string;
  executedAt: string | null;
  durationMs: number | null;
  output: string | null;
  failureDetails: string | null;
}

export interface VerificationRun {
  id: string;
  incidentId: string;
  patchId: string | null;
  projectId: string;
  projectName: string;
  overallResult: CheckResult;
  verifiedByHygit: boolean;
  startedAt: string;
  completedAt: string | null;
  checks: VerificationCheck[];
}

export interface GitRepositoryState {
  projectId: string;
  projectName: string;
  connected: boolean;
  currentBranch: string | null;
  originalCommit: string | null;
  repairBranch: string | null;
  worktreePath: string | null;
  changedFiles: string[];
  hasUncommittedChanges: boolean;
  commitHistory: Array<{
    hash: string;
    message: string;
    author: string;
    timestamp: string;
  }>;
  pullRequestStatus: 'NONE' | 'DRAFT' | 'OPEN' | 'MERGED' | 'UNSUPPORTED';
}

export interface SystemHealthSnapshot {
  capturedAt: string | null;
  runtime: ServiceStatus;
  httpServer: ServiceStatus;
  agentBridge: ServiceStatus;
  database: ServiceStatus;
  monitoring: ServiceStatus;
  elixirAppStatus: ServiceStatus;
  erlangVmStatus: ServiceStatus;
  supervisionTreesHealthy: boolean | null;
  jobQueueStatus: ServiceStatus;
  memoryUsedMb: number | null;
  cpuPercent: number | null;
  processCount: number | null;
  uptimeSeconds: number | null;
  errorRatePercent: number | null;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  projectId: string | null;
  projectName: string | null;
  eventType:
    | 'ERROR_DETECTED'
    | 'INCIDENT_CREATED'
    | 'AGENT_CONNECTION'
    | 'REPAIR_SUBMITTED'
    | 'AGENT_RESPONSE'
    | 'FILE_MODIFIED'
    | 'VERIFICATION_EXECUTED'
    | 'PATCH_APPROVED'
    | 'PATCH_REJECTED'
    | 'ROLLBACK'
    | 'DEPLOYMENT'
    | 'PROJECT_UPDATED'
    | 'SYSTEM';
  details: string;
  severity: Severity;
}

export interface ErrorTrendPoint {
  date: string;
  detected: number;
  resolved: number;
}

export interface HygitSettings {
  general: {
    appName: string;
    theme: 'dark';
    timezone: string;
    notificationsEnabled: boolean;
    notifyOnCritical: boolean;
    notifyOnPatchReady: boolean;
  };
  agent: {
    autoRepairEnabled: boolean;
    integrationMode: 'LOCAL_BRIDGE' | 'HUMAN_HANDOFF';
    bridgeUrl: string;
    taskTimeoutSeconds: number;
    queueConcurrency: number;
    maxRetries: number;
  };
  projects: {
    defaultMonitoringIntervalSeconds: number;
    defaultBuildCommand: string;
    defaultTestCommand: string;
  };
  security: {
    localOnlyCommunication: boolean;
    requireAuth: boolean;
    allowedRepoDirectories: string[];
    auditLoggingEnabled: boolean;
  };
}

export interface BackendConnectionState {
  connected: boolean;
  checking: boolean;
  apiBaseUrl: string;
  environment: 'local' | 'development' | 'staging' | 'production';
  lastCheckedAt: string | null;
  error: string | null;
}

export interface ScanCheckItem {
  id: string;
  name: string;
  result: CheckResult;
  command: string;
  executedAt: string | null;
  durationMs: number | null;
  output: string | null;
  failureDetails: string | null;
}

export interface WorkspaceScan {
  id: string;
  projectId: string;
  projectName: string;
  status: 'COMPLETED' | 'COMPLETED_WITH_FINDINGS' | 'FAILED' | 'RUNNING';
  health: Project['health'];
  startedAt: string;
  completedAt: string;
  errorsFound: number;
  checks: ScanCheckItem[];
}

export interface ScanResponse {
  accepted: boolean;
  projectId: string;
  scan: WorkspaceScan;
  project: Project;
  errors: DetectedError[];
  incidents: Incident[];
  verification: VerificationRun;
}
