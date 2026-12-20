import type {
  ActivityLogEntry,
  AgentStatus,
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

const DEFAULT_API_BASE = import.meta.env.VITE_HYGIT_API_URL || 'http://127.0.0.1:4000/api/v1';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(
  baseUrl: string,
  path: string,
  options?: RequestInit,
  timeoutMs = 5000
): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options?.headers || {}),
      },
    });
    if (!res.ok) {
      let detail = `HTTP ${res.status}: ${res.statusText}`;
      try {
        const body = (await res.json()) as { message?: string; error?: string };
        if (body.message) detail = body.message;
        else if (body.error) detail = body.error;
      } catch {
        // Ignore non-JSON error body
      }
      throw new ApiError(detail, res.status);
    }
    if (res.status === 204) {
      return undefined as T;
    }
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timeout);
  }
}

export const hygitApi = {
  baseUrl: DEFAULT_API_BASE,

  async ping(baseUrl = DEFAULT_API_BASE): Promise<{ status: string; environment?: string }> {
    return request(baseUrl, '/health');
  },

  async getSystemHealth(baseUrl = DEFAULT_API_BASE): Promise<SystemHealthSnapshot> {
    return request(baseUrl, '/system/health');
  },

  async getErrorTrend(baseUrl = DEFAULT_API_BASE): Promise<ErrorTrendPoint[]> {
    return request(baseUrl, '/metrics/error-trend');
  },

  async getProjects(baseUrl = DEFAULT_API_BASE): Promise<Project[]> {
    return request(baseUrl, '/projects');
  },

  async createProject(
    payload: Omit<Project, 'id' | 'createdAt' | 'updatedAt' | 'lastScanAt' | 'health'>,
    baseUrl = DEFAULT_API_BASE
  ): Promise<Project> {
    return request(baseUrl, '/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateProject(
    id: string,
    payload: Partial<Project>,
    baseUrl = DEFAULT_API_BASE
  ): Promise<Project> {
    return request(baseUrl, `/projects/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async deleteProject(id: string, baseUrl = DEFAULT_API_BASE): Promise<void> {
    return request(baseUrl, `/projects/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async getScans(baseUrl = DEFAULT_API_BASE): Promise<WorkspaceScan[]> {
    return request(baseUrl, '/scans');
  },

  async scanProject(id: string, baseUrl = DEFAULT_API_BASE): Promise<ScanResponse> {
    return request(baseUrl, `/projects/${encodeURIComponent(id)}/scan`, {
      method: 'POST',
    }, 65000);
  },

  async getErrors(baseUrl = DEFAULT_API_BASE): Promise<DetectedError[]> {
    return request(baseUrl, '/errors');
  },

  async getIncidents(baseUrl = DEFAULT_API_BASE): Promise<Incident[]> {
    return request(baseUrl, '/incidents');
  },

  async getAgentStatus(baseUrl = DEFAULT_API_BASE): Promise<AgentStatus> {
    return request(baseUrl, '/agent/status');
  },

  async connectAgent(baseUrl = DEFAULT_API_BASE): Promise<AgentStatus> {
    return request(baseUrl, '/agent/connect', { method: 'POST' }, 30000);
  },

  async disconnectAgent(baseUrl = DEFAULT_API_BASE): Promise<AgentStatus> {
    return request(baseUrl, '/agent/disconnect', { method: 'POST' });
  },

  async getQueue(baseUrl = DEFAULT_API_BASE): Promise<RepairJob[]> {
    return request(baseUrl, '/repairs/queue');
  },

  async createRepairJob(
    payload: { incidentId: string; projectId: string; description: string; priority: RepairJob['priority'] },
    baseUrl = DEFAULT_API_BASE
  ): Promise<RepairJob> {
    return request(baseUrl, '/repairs/queue', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async cancelRepairJob(id: string, baseUrl = DEFAULT_API_BASE): Promise<RepairJob> {
    return request(baseUrl, `/repairs/queue/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
    });
  },

  async getPatches(baseUrl = DEFAULT_API_BASE): Promise<CodeChangePatch[]> {
    return request(baseUrl, '/patches');
  },

  async decidePatch(
    id: string,
    decision: 'accept' | 'reject' | 'revise',
    note?: string,
    baseUrl = DEFAULT_API_BASE
  ): Promise<CodeChangePatch> {
    return request(baseUrl, `/patches/${encodeURIComponent(id)}/${decision}`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    });
  },

  async getVerifications(baseUrl = DEFAULT_API_BASE): Promise<VerificationRun[]> {
    return request(baseUrl, '/verifications');
  },

  async getGitStates(baseUrl = DEFAULT_API_BASE): Promise<GitRepositoryState[]> {
    return request(baseUrl, '/git/repositories');
  },

  async getLogs(baseUrl = DEFAULT_API_BASE): Promise<ActivityLogEntry[]> {
    return request(baseUrl, '/logs');
  },

  async getSettings(baseUrl = DEFAULT_API_BASE): Promise<HygitSettings> {
    return request(baseUrl, '/settings');
  },

  async updateSettings(payload: HygitSettings, baseUrl = DEFAULT_API_BASE): Promise<HygitSettings> {
    return request(baseUrl, '/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  /**
   * Subscribes to real-time HYGIT server-sent events when the backend is reachable.
   */
  subscribeEvents(baseUrl = DEFAULT_API_BASE, onEvent: (type: string, data: unknown) => void): () => void {
    const source = new EventSource(`${baseUrl}/events`);
    source.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        onEvent(parsed.type || 'message', parsed.payload);
      } catch {
        // Ignore malformed event frames
      }
    };
    source.onerror = () => {
      source.close();
    };
    return () => source.close();
  },
};
