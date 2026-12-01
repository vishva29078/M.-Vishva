import type {
  AccuracyEvaluationResult,
  AIAgentDefinition,
  AgentExecutionRecord,
  AgentHandoffEvent,
  AuditLogRecord,
  CycloneTelemetry,
  DamageAssessmentRecord,
  DetectionRecord,
  EarthquakeTelemetry,
  EmergencyRecommendation,
  GeospatialRecord,
  LiveCycloneEvent,
  LiveEarthquakeEvent,
  Mission,
  MissionReport,
  UnifiedHazardType,
  UploadedFileRecord,
  UserRole,
  VerificationStatus,
} from '../types/disastera';

// Token stored strictly in JS memory for secure operator sessions
let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

function getHeaders(extra?: Record<string, string>): HeadersInit {
  const headers: Record<string, string> = { ...(extra ?? {}) };
  if (inMemoryToken) {
    headers['Authorization'] = `Bearer ${inMemoryToken}`;
  }
  return headers;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const method = (init?.method ?? 'GET').toUpperCase();
  const maxAttempts = method === 'GET' ? 2 : 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(url, {
        ...init,
        signal: controller.signal,
        headers: getHeaders(init?.headers as Record<string, string> | undefined),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (attempt < maxAttempts && (res.status === 502 || res.status === 503)) {
          await new Promise((r) => setTimeout(r, 350));
          continue;
        }
        throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
      }
      return data as T;
    } catch (err) {
      if (attempt < maxAttempts && err instanceof Error && err.name !== 'AbortError') {
        await new Promise((r) => setTimeout(r, 350));
        continue;
      }
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error('Request timed out after 15 seconds. Please retry.');
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('Request failed');
}

export interface MissionBundle {
  mission: Mission;
  files: UploadedFileRecord[];
  detections: DetectionRecord[];
  damageAssessments: DamageAssessmentRecord[];
  geospatialRecords: GeospatialRecord[];
  agentExecutions: AgentExecutionRecord[];
  handoffEvents: AgentHandoffEvent[];
  recommendations: EmergencyRecommendation[];
  reports: MissionReport[];
  accuracy: AccuracyEvaluationResult;
}

export const api = {
  getSession: () =>
    requestJson<{
      operator: { name: string; email: string; role: UserRole; isDemoSession: boolean };
      geminiConfigured: boolean;
    }>('/api/auth/session'),

  login: (payload: { name: string; email: string; role: UserRole }) =>
    requestJson<{
      token: string;
      operator: { name: string; email: string; role: UserRole; isDemoSession: boolean };
    }>('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  listMissions: () => requestJson<{ missions: Mission[] }>('/api/missions'),

  createMission: (payload: {
    name: string;
    description: string;
    locationName: string;
    category: string;
    severityLevel?: string;
    centerLat?: number | null;
    centerLon?: number | null;
    affectedAreaSqKm?: number;
    cycloneTelemetry?: CycloneTelemetry | null;
    earthquakeTelemetry?: EarthquakeTelemetry | null;
  }) =>
    requestJson<{ mission: Mission }>('/api/missions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getMissionBundle: (missionId: string) => requestJson<MissionBundle>(`/api/missions/${missionId}`),

  uploadFileWithProgress: (
    formData: FormData,
    onProgress: (pct: number) => void
  ): Promise<{ file: UploadedFileRecord }> => {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/upload');
      if (inMemoryToken) {
        xhr.setRequestHeader('Authorization', `Bearer ${inMemoryToken}`);
      }
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) {
          onProgress(Math.round((ev.loaded / ev.total) * 100));
        }
      };
      xhr.onload = () => {
        try {
          const parsed = JSON.parse(xhr.responseText);
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(parsed);
          } else {
            reject(new Error(parsed.error || `Upload failed (${xhr.status})`));
          }
        } catch {
          reject(new Error(`Upload failed (${xhr.status})`));
        }
      };
      xhr.onerror = () => reject(new Error('Network error during file upload'));
      xhr.send(formData);
    });
  },

  triggerAnalyze: (missionId: string) =>
    requestJson<{ missionId: string; status: string; message: string }>(`/api/analyze/${missionId}`, {
      method: 'POST',
    }),

  getAnalyzeStatus: (missionId: string) =>
    requestJson<{
      missionStatus: string;
      isRunning: boolean;
      analysisMode: string;
      executions: AgentExecutionRecord[];
      handoffEvents: AgentHandoffEvent[];
    }>(`/api/analyze/${missionId}/status`),

  getAgentsStatus: () =>
    requestJson<{ definitions: AIAgentDefinition[]; recentExecutions: AgentExecutionRecord[] }>(
      '/api/agents/status'
    ),

  verifyRecommendation: (recId: string, status: VerificationStatus) =>
    requestJson<{ recommendation: EmergencyRecommendation }>(`/api/recommendations/${recId}/verify`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    }),

  generateReport: (missionId: string) =>
    requestJson<{ report: MissionReport }>(`/api/reports/${missionId}/generate`, {
      method: 'POST',
    }),

  launchDemo: () =>
    requestJson<{ mission: Mission; message: string }>('/api/demo/launch', {
      method: 'POST',
    }),

  launchHazardDemo: (hazard: UnifiedHazardType) =>
    requestJson<{ mission: Mission; message: string }>(
      `/api/demo/launch/${hazard.toLowerCase()}`,
      { method: 'POST' }
    ),

  getLiveEarthquakes: (params?: {
    minMag?: number;
    region?: string;
    days?: number;
    refresh?: boolean;
  }) => {
    const qs = new URLSearchParams();
    if (params?.minMag !== undefined) qs.set('minMag', String(params.minMag));
    if (params?.region) qs.set('region', params.region);
    if (params?.days !== undefined) qs.set('days', String(params.days));
    if (params?.refresh) qs.set('refresh', '1');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<{
      events: LiveEarthquakeEvent[];
      totalAvailable: number;
      sourceStatus: 'LIVE' | 'UNAVAILABLE';
      sourceName: string;
      fetchedAt: string;
      errorMessage: string | null;
    }>(`/api/hazards/earthquakes${suffix}`);
  },

  getLiveCyclones: (refresh = false) =>
    requestJson<{
      cyclones: LiveCycloneEvent[];
      sourceStatus: 'LIVE' | 'UNAVAILABLE';
      sourceName: string;
      fetchedAt: string;
      errorMessage: string | null;
    }>(`/api/hazards/cyclones${refresh ? '?refresh=1' : ''}`),

  getAuditLogs: () => requestJson<{ auditLogs: AuditLogRecord[] }>('/api/audit-logs'),
};
