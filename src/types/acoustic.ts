export type SoundCategory =
  | 'Engine sound'
  | 'Fan sound'
  | 'Pump sound'
  | 'Mechanical sound'
  | 'Alarm sound'
  | 'Environmental sound'
  | 'Human speech'
  | 'Background noise'
  | 'Unknown sound';

export type AnomalyLabel = 'Normal' | 'Unusual' | 'Unknown';
export type AnomalySeverity = 'Low' | 'Moderate' | 'Elevated';
export type AudioSourceType = 'user_upload' | 'sample_reference' | 'live_capture';

export interface FrequencyBandEnergy {
  band: string;
  rangeHz: string;
  energyRatio: number; // 0..1
  energyDb: number;
}

export interface TimeSeriesFrame {
  timeSec: number;
  rms: number;
  rmsDb: number;
  zcr: number;
  spectralCentroidHz: number;
  spectralRolloffHz: number;
}

export interface UnusualSegment {
  id: string;
  startSec: number;
  endSec: number;
  peakDeviationSigma: number;
  reason: string;
}

export interface SoundEvent {
  id: string;
  startSec: number;
  endSec: number;
  eventType:
    | 'Steady Baseline'
    | 'Transient Impulse'
    | 'Tonal Surge'
    | 'Broadband Turbulence'
    | 'Low Energy / Quiet';
  confidence: number;
  dominantHz: number;
  description: string;
}

export interface ExplainableHotspot {
  id: string;
  startSec: number;
  endSec: number;
  freqMinHz: number;
  freqMaxHz: number;
  intensitySigma: number;
  attribution: string;
}

export interface FeatureAttribution {
  feature: string;
  contributionPct: number; // signed or magnitude contribution to anomaly/classification
  direction: 'increases_anomaly' | 'normal_range';
  detail: string;
}

export interface ExplainableAiResult {
  saliencyMatrix: number[][]; // [timeFrame][melBin] 0..1 anomaly saliency
  hotspots: ExplainableHotspot[];
  featureAttributions: FeatureAttribution[];
  narrativeSummary: string;
}

export interface MaintenanceRecommendation {
  id: string;
  priority: 'Informational' | 'Monitor' | 'Inspect';
  title: string;
  rationale: string;
  suggestedAction: string;
  nonDiagnosticNote: string;
}

export interface DspFeatures {
  durationSec: number;
  sampleRate: number;
  channels: number;
  rmsMean: number;
  rmsPeak: number;
  rmsDbfs: number;
  crestFactor: number;
  zcrMean: number;
  spectralCentroidHz: number;
  spectralBandwidthHz: number;
  spectralRolloffHz: number;
  spectralFlatness: number;
  mfccMean: number[]; // 13 coefficients
  frequencyBands: FrequencyBandEnergy[];
  waveformEnvelope: Array<{ timeSec: number; min: number; max: number }>;
  melSpectrogram: number[][]; // [timeFrames][melBins] normalized 0..1
  melTimeStepSec: number;
  melMaxFreqHz: number;
  frames: TimeSeriesFrame[];
}

export interface CategoryProbability {
  category: SoundCategory;
  probability: number; // 0..1
}

export interface ClassificationResult {
  predictedCategory: SoundCategory;
  confidence: number; // 0..1
  alternatives: CategoryProbability[];
  allScores: CategoryProbability[];
  modelName: string;
  modelMode: 'baseline_heuristic' | 'user_knn_hybrid';
  modelDisclaimer: string;
  rationale: string[];
  timestamp: string;
}

export interface FeatureDeviation {
  feature: string;
  observed: number;
  referenceMean: number;
  unit: string;
  zScore: number;
}

export interface AnomalyDetectionResult {
  anomalyScore: number; // 0..1
  classification: AnomalyLabel;
  severity: AnomalySeverity;
  method: string;
  unusualSegments: UnusualSegment[];
  featureDeviations: FeatureDeviation[];
  summary: string;
  disclaimer: string;
}

export interface AnalysisRecord {
  id: string;
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  sourceType: AudioSourceType;
  createdAt: string;
  userId?: string;
  notes?: string;
  equipmentId?: string;
  healthScore?: number; // 0..100 acoustic signal stability score
  dsp: DspFeatures;
  classification: ClassificationResult;
  anomaly: AnomalyDetectionResult;
  explainability?: ExplainableAiResult;
  events?: SoundEvent[];
  recommendations?: MaintenanceRecommendation[];
  aiSummary?: string;
}

export interface DigitalTwinEquipment {
  id: string;
  name: string;
  assetCode: string;
  equipmentType: string;
  location: string;
  referenceSource: 'simulated_profile' | 'calibrated_recording';
  referenceFileName?: string;
  referenceProfile: {
    centroidHz: number;
    rmsDbfs: number;
    bandwidthHz: number;
    crestFactor: number;
    flatness: number;
    mfccMean: number[];
    bandEnergies: number[];
  };
  currentRecordId?: string;
  healthScore: number;
  driftScore: number; // 0..1
  status: 'Nominal' | 'Watch' | 'Inspect';
  history: Array<{
    timestamp: string;
    recordId: string;
    fileName: string;
    healthScore: number;
    anomalyScore: number;
    driftScore: number;
    sourceType: AudioSourceType;
  }>;
  updatedAt: string;
}

export interface SimilarityMatch {
  recordId: string;
  fileName: string;
  sourceType: AudioSourceType;
  predictedCategory: SoundCategory;
  overallSimilarity: number; // 0..1
  mfccSimilarity: number;
  spectralBandSimilarity: number;
  dspProximity: number;
  anomalyClassification: AnomalyLabel;
  createdAt: string;
}

export interface ModelDriftReport {
  modelName: string;
  modelVersion: string;
  totalSamplesEvaluated: number;
  userValidationSamples: number;
  measuredValidationAccuracy: number | null; // null if < 2 validation samples
  accuracyStatusLabel: string;
  meanConfidence: number;
  lowConfidenceRate: number;
  centroidDriftHz: number;
  rmsDriftDb: number;
  driftStatus: 'Stable' | 'Moderate Shift' | 'Elevated Drift';
  confidenceHistogram: Array<{ bucket: string; count: number }>;
  driftTimeline: Array<{ index: number; label: string; confidence: number; centroidHz: number }>;
}

export interface DatasetSample {
  id: string;
  fileName: string;
  label: SoundCategory;
  sourceType: 'user_uploaded' | 'builtin_reference';
  split: 'train' | 'validation';
  durationSec: number;
  sampleRate: number;
  rmsDbfs: number;
  qualityStatus: 'Verified' | 'Low Signal' | 'Clipped' | 'Too Short';
  featureVector: number[];
  createdAt: string;
}

export interface DashboardStatistics {
  totalAnalyzed: number;
  normalCount: number;
  unusualCount: number;
  unknownCount: number;
  sampleDataCount: number;
  userUploadCount: number;
  averageHealthScore: number;
  accuracyLabel: string;
  accuracyNote: string;
  categoryDistribution: Array<{ category: string; count: number }>;
  timeline: Array<{ date: string; total: number; unusual: number; avgHealth: number }>;
  recentAnalyses: AnalysisRecord[];
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: string;
  organization: string;
  isGuest?: boolean;
}

export interface DspSettings {
  fftSize: 1024 | 2048;
  anomalyThresholdSigma: number;
  saveLiveCapturesLocallyOnly: boolean;
}
