import type {
  AnalysisRecord,
  AnomalyDetectionResult,
  ClassificationResult,
  DashboardStatistics,
  DatasetSample,
  DigitalTwinEquipment,
  DspFeatures,
  ModelDriftReport,
  SimilarityMatch,
  SoundCategory,
  UserProfile,
} from '../types/acoustic';

let authTokenMemory: string | null = null;

export function setAuthToken(token: string | null): void {
  authTokenMemory = token;
}

export function getAuthToken(): string | null {
  return authTokenMemory;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (authTokenMemory) {
    headers.set('Authorization', `Bearer ${authTokenMemory}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  // Auth
  register: (payload: { name: string; email: string; password: string; organization?: string }) =>
    apiFetch<{ token: string; user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    apiFetch<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  loginGuest: () =>
    apiFetch<{ token: string; user: UserProfile }>('/api/auth/guest', { method: 'POST' }),

  logout: () => apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  updateProfile: (payload: { name?: string; role?: string; organization?: string }) =>
    apiFetch<{ user: UserProfile }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Audio Upload & Analysis
  uploadAudioFile: (file: File | Blob, fileName?: string) => {
    const form = new FormData();
    form.append('audio', file, fileName || (file instanceof File ? file.name : 'audio.wav'));
    return apiFetch<{
      uploadId: string;
      fileName: string;
      fileSizeBytes: number;
      mimeType: string;
      serverDspComputed: boolean;
      dsp: DspFeatures | null;
      note: string;
    }>('/api/audio/upload', {
      method: 'POST',
      body: form,
    });
  },

  analyzeAndSave: (payload: {
    fileName: string;
    fileSizeBytes: number;
    mimeType: string;
    sourceType: 'user_upload' | 'sample_reference' | 'live_capture';
    dsp: DspFeatures;
    thresholdSigma?: number;
    equipmentId?: string;
    notes?: string;
  }) =>
    apiFetch<AnalysisRecord>('/api/audio/analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  classifyDsp: (dsp: DspFeatures) =>
    apiFetch<ClassificationResult>('/api/audio/classify', {
      method: 'POST',
      body: JSON.stringify({ dsp }),
    }),

  detectAnomaly: (dsp: DspFeatures, predictedCategory: SoundCategory, thresholdSigma: number) =>
    apiFetch<AnomalyDetectionResult>('/api/audio/detect-anomaly', {
      method: 'POST',
      body: JSON.stringify({ dsp, predictedCategory, thresholdSigma }),
    }),

  compareRecordings: (recordA: AnalysisRecord, recordB: AnalysisRecord) =>
    apiFetch<{
      deltas: {
        durationDiffSec: number;
        rmsDbDiff: number;
        centroidDiffHz: number;
        bandwidthDiffHz: number;
        rolloffDiffHz: number;
        zcrDiff: number;
        mfccCosineSimilarity: number;
      };
      summary: string;
    }>('/api/audio/compare', {
      method: 'POST',
      body: JSON.stringify({ recordA, recordB }),
    }),

  getSimilarityMatches: (recordId: string) =>
    apiFetch<{ targetId: string; matches: SimilarityMatch[] }>(`/api/audio/similarity/${recordId}`),

  saveMonitorSnapshot: (payload: {
    rmsDbfs: number;
    peakHz: number;
    predictedCategory: SoundCategory;
    confidence: number;
    anomalyScore: number;
  }) =>
    apiFetch<{ id: string; timestamp: string }>('/api/audio/monitor', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Digital Twins
  getDigitalTwins: () => apiFetch<{ twins: DigitalTwinEquipment[] }>('/api/twins'),
  createDigitalTwin: (payload: {
    name: string;
    assetCode: string;
    equipmentType: string;
    location: string;
    referenceRecordId?: string;
  }) =>
    apiFetch<DigitalTwinEquipment>('/api/twins', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  bindTwinRecording: (twinId: string, recordId: string, setAsReference = false) =>
    apiFetch<DigitalTwinEquipment>(`/api/twins/${twinId}/bind`, {
      method: 'POST',
      body: JSON.stringify({ recordId, setAsReference }),
    }),
  deleteDigitalTwin: (twinId: string) =>
    apiFetch<{ deleted: boolean; id: string }>(`/api/twins/${twinId}`, { method: 'DELETE' }),

  // History & Dashboard
  getHistory: () => apiFetch<{ records: AnalysisRecord[] }>('/api/analysis/history'),
  getAnalysisById: (id: string) => apiFetch<AnalysisRecord>(`/api/analysis/${id}`),
  deleteAnalysis: (id: string) =>
    apiFetch<{ deleted: boolean; id: string }>(`/api/analysis/${id}`, { method: 'DELETE' }),
  getDashboardStats: () => apiFetch<DashboardStatistics>('/api/dashboard/statistics'),

  // Dataset & Models
  getDataset: () => apiFetch<{ samples: DatasetSample[] }>('/api/dataset'),
  addDatasetSample: (payload: {
    fileName: string;
    label: SoundCategory;
    split: 'train' | 'validation';
    durationSec: number;
    sampleRate: number;
    rmsDbfs: number;
    featureVector: number[];
  }) =>
    apiFetch<DatasetSample>('/api/dataset', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteDatasetSample: (id: string) =>
    apiFetch<{ deleted: boolean; id: string }>(`/api/dataset/${id}`, { method: 'DELETE' }),
  getModelsStatus: () =>
    apiFetch<{
      activeEngine: {
        name: string;
        version: string;
        mode: string;
        status: string;
        isExternallyValidated: boolean;
        userLabeledSamples: number;
      };
      integrations: {
        expressApi: { connected: boolean; label: string };
        geminiAssistant: { connected: boolean; label: string };
        pythonFastApiService: { connected: boolean; label: string; note: string };
      };
    }>('/api/models'),
  getModelDrift: () => apiFetch<ModelDriftReport>('/api/models/drift'),

  // ECHO ASSISTANT
  askEchoAssistant: (payload: {
    message: string;
    analysisContext?: unknown;
    comparisonContext?: unknown;
  }) =>
    apiFetch<{ reply: string; model: string; timestamp: string }>('/api/echo-assistant', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
