import type {
  AnomalyDetectionResult,
  CategoryProbability,
  ClassificationResult,
  DatasetSample,
  DspFeatures,
  FeatureDeviation,
  SoundCategory,
  UnusualSegment,
} from '../types/acoustic';

export const SOUND_CATEGORIES: SoundCategory[] = [
  'Engine sound',
  'Fan sound',
  'Pump sound',
  'Mechanical sound',
  'Alarm sound',
  'Environmental sound',
  'Human speech',
  'Background noise',
  'Unknown sound',
];

/**
 * Compact 8-dimensional normalized acoustic feature vector for similarity & baseline comparison.
 */
export function buildFeatureVector(dsp: DspFeatures): number[] {
  const lowBand =
    (dsp.frequencyBands[0]?.energyRatio ?? 0) + (dsp.frequencyBands[1]?.energyRatio ?? 0);
  const midBand =
    (dsp.frequencyBands[2]?.energyRatio ?? 0) + (dsp.frequencyBands[3]?.energyRatio ?? 0);
  const highBand =
    (dsp.frequencyBands[4]?.energyRatio ?? 0) +
    (dsp.frequencyBands[5]?.energyRatio ?? 0) +
    (dsp.frequencyBands[6]?.energyRatio ?? 0);

  return [
    Math.min(1, dsp.rmsMean / 0.35),
    Math.min(1, dsp.crestFactor / 10),
    Math.min(1, dsp.zcrMean / 0.35),
    Math.min(1, dsp.spectralCentroidHz / 5000),
    Math.min(1, dsp.spectralBandwidthHz / 4500),
    Math.min(1, dsp.spectralRolloffHz / 9000),
    dsp.spectralFlatness,
    lowBand,
    midBand,
    highBand,
  ];
}

/**
 * Transparent baseline feature-heuristic classifier.
 * Explicitly labeled as an uncalibrated baseline model when no external pretrained weights are attached,
 * optionally augmented by k-NN matching against user-labeled Dataset Samples.
 */
export function classifyAcousticSignal(
  dsp: DspFeatures,
  datasetSamples: DatasetSample[] = []
): ClassificationResult {
  const lowBand =
    (dsp.frequencyBands[0]?.energyRatio ?? 0) + (dsp.frequencyBands[1]?.energyRatio ?? 0);
  const midBand =
    (dsp.frequencyBands[2]?.energyRatio ?? 0) + (dsp.frequencyBands[3]?.energyRatio ?? 0);
  const highBand =
    (dsp.frequencyBands[4]?.energyRatio ?? 0) +
    (dsp.frequencyBands[5]?.energyRatio ?? 0) +
    (dsp.frequencyBands[6]?.energyRatio ?? 0);

  // Frame-level RMS coefficient of variation (detects rhythmic/pulsing vs steady-state signals)
  const rmsValues = dsp.frames.map((f) => f.rms);
  const meanFrameRms = rmsValues.reduce((a, b) => a + b, 0) / Math.max(rmsValues.length, 1);
  const rmsStd = Math.sqrt(
    rmsValues.reduce((acc, v) => acc + Math.pow(v - meanFrameRms, 2), 0) /
      Math.max(rmsValues.length, 1)
  );
  const temporalModulation = meanFrameRms > 1e-6 ? rmsStd / meanFrameRms : 0;

  // Heuristic likelihood scores per category grounded in physical DSP signatures
  const rawScores: Record<SoundCategory, number> = {
    'Engine sound':
      0.15 +
      lowBand * 1.45 +
      (dsp.spectralCentroidHz < 900 ? 0.45 : 0.05) +
      (dsp.crestFactor > 2.0 && dsp.crestFactor < 5.5 ? 0.3 : 0) +
      (dsp.spectralFlatness < 0.3 ? 0.2 : 0),

    'Fan sound':
      0.15 +
      (dsp.spectralFlatness > 0.22 ? 0.55 : 0.1) +
      (temporalModulation < 0.18 ? 0.5 : 0.05) +
      (midBand * 0.6 + lowBand * 0.4) +
      (dsp.crestFactor < 3.4 ? 0.25 : 0),

    'Pump sound':
      0.14 +
      (lowBand * 0.7 + midBand * 0.55) +
      (temporalModulation >= 0.15 && temporalModulation <= 0.65 ? 0.45 : 0.1) +
      (dsp.crestFactor >= 2.8 ? 0.3 : 0),

    'Mechanical sound':
      0.14 +
      (dsp.crestFactor > 3.6 ? 0.6 : 0.1) +
      (temporalModulation > 0.35 ? 0.45 : 0.05) +
      (midBand * 0.5 + highBand * 0.5),

    'Alarm sound':
      0.1 +
      (dsp.spectralCentroidHz > 1400 ? 0.55 : 0) +
      (dsp.spectralFlatness < 0.14 ? 0.65 : 0) +
      (highBand > 0.35 ? 0.45 : 0) +
      (dsp.spectralBandwidthHz < 1600 ? 0.3 : 0),

    'Environmental sound':
      0.16 +
      (temporalModulation > 0.2 && temporalModulation < 0.8 ? 0.3 : 0.1) +
      (dsp.spectralBandwidthHz > 1800 ? 0.35 : 0.1) +
      (midBand * 0.4 + highBand * 0.35),

    'Human speech':
      0.12 +
      (midBand > 0.45 ? 0.55 : 0.05) +
      (dsp.spectralCentroidHz >= 450 && dsp.spectralCentroidHz <= 2400 ? 0.4 : 0) +
      (temporalModulation > 0.35 ? 0.4 : 0) +
      (dsp.zcrMean >= 0.03 && dsp.zcrMean <= 0.16 ? 0.25 : 0),

    'Background noise':
      0.15 +
      (dsp.rmsMean < 0.035 ? 0.65 : 0.05) +
      (dsp.spectralFlatness > 0.35 ? 0.5 : 0.05) +
      (temporalModulation < 0.22 ? 0.3 : 0),

    'Unknown sound': dsp.rmsMean < 0.002 ? 0.9 : 0.12,
  };

  // Optional User Dataset k-NN Similarity Boost (only when user-uploaded labeled samples exist)
  const userSamples = datasetSamples.filter((s) => s.sourceType === 'user_uploaded');
  let modelMode: 'baseline_heuristic' | 'user_knn_hybrid' = 'baseline_heuristic';
  const vec = buildFeatureVector(dsp);

  if (userSamples.length > 0) {
    modelMode = 'user_knn_hybrid';
    const distances = userSamples
      .map((sample) => {
        const dist = Math.sqrt(
          vec.reduce((acc, val, i) => acc + Math.pow(val - (sample.featureVector[i] ?? 0), 2), 0)
        );
        return { label: sample.label, dist };
      })
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 3);

    for (const match of distances) {
      const similarity = Math.max(0, 1 - match.dist / 1.5);
      rawScores[match.label] += similarity * 0.85;
    }
  }

  // Softmax normalization with temperature
  const temperature = 0.42;
  const maxScore = Math.max(...Object.values(rawScores));
  const expScores: Record<string, number> = {};
  let expSum = 0;
  for (const cat of SOUND_CATEGORIES) {
    const e = Math.exp((rawScores[cat] - maxScore) / temperature);
    expScores[cat] = e;
    expSum += e;
  }

  const allScores: CategoryProbability[] = SOUND_CATEGORIES.map((category) => ({
    category,
    probability: Number((expScores[category] / expSum).toFixed(4)),
  })).sort((a, b) => b.probability - a.probability);

  const top = allScores[0];
  const finalCategory: SoundCategory =
    top.probability < 0.22 || dsp.rmsMean < 0.001 ? 'Unknown sound' : top.category;

  const rationale: string[] = [
    `Spectral centroid measured at ${dsp.spectralCentroidHz.toFixed(0)} Hz (${
      dsp.spectralCentroidHz < 800
        ? 'low-frequency dominant'
        : dsp.spectralCentroidHz < 2200
          ? 'mid-spectrum concentration'
          : 'high-frequency dominant'
    }).`,
    `Signal crest factor is ${dsp.crestFactor.toFixed(2)} with temporal RMS variation ${(
      temporalModulation * 100
    ).toFixed(1)}%.`,
    `Spectral flatness ${dsp.spectralFlatness.toFixed(3)} (${
      dsp.spectralFlatness < 0.16 ? 'tonal / harmonic structure' : 'broadband / noise-like texture'
    }).`,
  ];

  if (modelMode === 'user_knn_hybrid') {
    rationale.push(
      `Combined baseline DSP rules with k-NN similarity against ${userSamples.length} user-labeled dataset sample(s).`
    );
  }

  return {
    predictedCategory: finalCategory,
    confidence: top.probability,
    alternatives: allScores.slice(1, 4),
    allScores,
    modelName:
      modelMode === 'user_knn_hybrid'
        ? 'DSP-Feature Baseline + User k-NN Hybrid (v1.0)'
        : 'DSP-Feature Baseline Classifier (v1.0)',
    modelMode,
    modelDisclaimer:
      modelMode === 'user_knn_hybrid'
        ? 'Uses extracted DSP features combined with user-uploaded labeled samples via k-NN matching. Not validated against an external certified industrial corpus.'
        : 'Transparent fallback baseline using extracted DSP features (centroid, flatness, ZCR, crest factor, band ratios). No external pretrained neural weights are loaded in browser mode.',
    rationale,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Reference baseline statistics per acoustic family (derived from acoustic signal characteristics).
 */
const CATEGORY_BASELINES: Record<
  SoundCategory,
  {
    centroidHz: [number, number]; // [mean, std]
    rmsMean: [number, number];
    crestFactor: [number, number];
    zcrMean: [number, number];
    flatness: [number, number];
  }
> = {
  'Engine sound': {
    centroidHz: [420, 240],
    rmsMean: [0.14, 0.07],
    crestFactor: [3.2, 1.1],
    zcrMean: [0.04, 0.025],
    flatness: [0.14, 0.08],
  },
  'Fan sound': {
    centroidHz: [950, 420],
    rmsMean: [0.11, 0.06],
    crestFactor: [2.6, 0.7],
    zcrMean: [0.09, 0.04],
    flatness: [0.36, 0.12],
  },
  'Pump sound': {
    centroidHz: [680, 310],
    rmsMean: [0.13, 0.06],
    crestFactor: [3.4, 1.0],
    zcrMean: [0.06, 0.03],
    flatness: [0.21, 0.09],
  },
  'Mechanical sound': {
    centroidHz: [1450, 620],
    rmsMean: [0.12, 0.07],
    crestFactor: [4.2, 1.3],
    zcrMean: [0.11, 0.05],
    flatness: [0.24, 0.1],
  },
  'Alarm sound': {
    centroidHz: [2650, 750],
    rmsMean: [0.18, 0.08],
    crestFactor: [2.1, 0.6],
    zcrMean: [0.21, 0.07],
    flatness: [0.06, 0.04],
  },
  'Environmental sound': {
    centroidHz: [1200, 580],
    rmsMean: [0.08, 0.05],
    crestFactor: [3.6, 1.2],
    zcrMean: [0.09, 0.05],
    flatness: [0.28, 0.12],
  },
  'Human speech': {
    centroidHz: [1350, 480],
    rmsMean: [0.09, 0.05],
    crestFactor: [4.4, 1.4],
    zcrMean: [0.08, 0.04],
    flatness: [0.18, 0.08],
  },
  'Background noise': {
    centroidHz: [1100, 600],
    rmsMean: [0.025, 0.018],
    crestFactor: [2.9, 0.8],
    zcrMean: [0.11, 0.06],
    flatness: [0.45, 0.15],
  },
  'Unknown sound': {
    centroidHz: [1200, 700],
    rmsMean: [0.08, 0.06],
    crestFactor: [3.2, 1.2],
    zcrMean: [0.1, 0.06],
    flatness: [0.25, 0.15],
  },
};

function median(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/**
 * Acoustic Anomaly Detection Engine:
 * 1. Computes multi-feature Z-score deviations against category baseline.
 * 2. Scans frame-by-frame time windows for localized transient/spectral deviations (> thresholdSigma).
 */
export function detectAcousticAnomalies(
  dsp: DspFeatures,
  predictedCategory: SoundCategory,
  thresholdSigma = 2.2
): AnomalyDetectionResult {
  const ref = CATEGORY_BASELINES[predictedCategory] ?? CATEGORY_BASELINES['Unknown sound'];

  const featureDeviations: FeatureDeviation[] = [
    {
      feature: 'Spectral Centroid',
      observed: dsp.spectralCentroidHz,
      referenceMean: ref.centroidHz[0],
      unit: 'Hz',
      zScore: Number(
        (Math.abs(dsp.spectralCentroidHz - ref.centroidHz[0]) / ref.centroidHz[1]).toFixed(2)
      ),
    },
    {
      feature: 'RMS Energy',
      observed: dsp.rmsMean,
      referenceMean: ref.rmsMean[0],
      unit: 'linear',
      zScore: Number((Math.abs(dsp.rmsMean - ref.rmsMean[0]) / ref.rmsMean[1]).toFixed(2)),
    },
    {
      feature: 'Crest Factor (Impulsiveness)',
      observed: dsp.crestFactor,
      referenceMean: ref.crestFactor[0],
      unit: 'ratio',
      zScore: Number(
        (Math.abs(dsp.crestFactor - ref.crestFactor[0]) / ref.crestFactor[1]).toFixed(2)
      ),
    },
    {
      feature: 'Zero Crossing Rate',
      observed: dsp.zcrMean,
      referenceMean: ref.zcrMean[0],
      unit: 'rate',
      zScore: Number((Math.abs(dsp.zcrMean - ref.zcrMean[0]) / ref.zcrMean[1]).toFixed(2)),
    },
    {
      feature: 'Spectral Flatness',
      observed: dsp.spectralFlatness,
      referenceMean: ref.flatness[0],
      unit: '0..1',
      zScore: Number(
        (Math.abs(dsp.spectralFlatness - ref.flatness[0]) / ref.flatness[1]).toFixed(2)
      ),
    },
  ];

  // Intra-recording temporal stability scan (robust MAD z-score per frame)
  const frameRms = dsp.frames.map((f) => f.rms);
  const frameCentroid = dsp.frames.map((f) => f.spectralCentroidHz);
  const medRms = median(frameRms);
  const medCentroid = median(frameCentroid);
  const madRms = Math.max(
    median(frameRms.map((v) => Math.abs(v - medRms))) * 1.4826,
    medRms * 0.12,
    1e-4
  );
  const madCentroid = Math.max(
    median(frameCentroid.map((v) => Math.abs(v - medCentroid))) * 1.4826,
    140
  );

  const unusualSegments: UnusualSegment[] = [];
  let activeStart: number | null = null;
  let activePeakSigma = 0;
  let activeReasons = new Set<string>();

  for (let i = 0; i < dsp.frames.length; i++) {
    const f = dsp.frames[i];
    const zRms = Math.abs(f.rms - medRms) / madRms;
    const zCent = Math.abs(f.spectralCentroidHz - medCentroid) / madCentroid;
    const combinedSigma = Math.max(zRms, zCent);

    if (combinedSigma >= thresholdSigma) {
      if (activeStart === null) {
        activeStart = f.timeSec;
        activePeakSigma = combinedSigma;
        activeReasons = new Set<string>();
      } else {
        activePeakSigma = Math.max(activePeakSigma, combinedSigma);
      }
      if (zRms >= thresholdSigma) activeReasons.add('Amplitude impulse');
      if (zCent >= thresholdSigma) activeReasons.add('Spectral frequency shift');
    } else if (activeStart !== null) {
      const endTime = dsp.frames[Math.max(0, i - 1)].timeSec;
      unusualSegments.push({
        id: `seg-${unusualSegments.length + 1}`,
        startSec: Number(Math.max(0, activeStart - 0.05).toFixed(2)),
        endSec: Number((endTime + 0.08).toFixed(2)),
        peakDeviationSigma: Number(activePeakSigma.toFixed(2)),
        reason: Array.from(activeReasons).join(' + ') || 'Transient deviation',
      });
      activeStart = null;
    }
  }

  if (activeStart !== null && dsp.frames.length > 0) {
    unusualSegments.push({
      id: `seg-${unusualSegments.length + 1}`,
      startSec: Number(Math.max(0, activeStart - 0.05).toFixed(2)),
      endSec: Number(dsp.durationSec.toFixed(2)),
      peakDeviationSigma: Number(activePeakSigma.toFixed(2)),
      reason: Array.from(activeReasons).join(' + ') || 'Transient deviation',
    });
  }

  // Compute bounded anomaly score 0..1
  const meanFeatureZ =
    featureDeviations.reduce((acc, d) => acc + d.zScore, 0) / featureDeviations.length;
  const segmentFactor = Math.min(0.42, unusualSegments.length * 0.14);
  const impulsivenessBoost = dsp.crestFactor > 5.0 ? 0.18 : 0;
  const rawAnomalyScore = Math.min(
    0.98,
    Math.max(0.04, meanFeatureZ * 0.22 + segmentFactor + impulsivenessBoost)
  );
  const anomalyScore = Number(rawAnomalyScore.toFixed(3));

  let classification: AnomalyDetectionResult['classification'] = 'Normal';
  let severity: AnomalyDetectionResult['severity'] = 'Low';

  if (predictedCategory === 'Unknown sound' || dsp.rmsMean < 0.0015) {
    classification = 'Unknown';
    severity = anomalyScore >= 0.55 ? 'Moderate' : 'Low';
  } else if (anomalyScore >= 0.62 || unusualSegments.length >= 2) {
    classification = 'Unusual';
    severity = anomalyScore >= 0.75 ? 'Elevated' : 'Moderate';
  } else if (anomalyScore >= 0.44 || unusualSegments.length === 1) {
    classification = 'Unusual';
    severity = 'Moderate';
  }

  const summary =
    classification === 'Normal'
      ? `Signal energy and spectral profile remain within expected bounds for ${predictedCategory.toLowerCase()} (anomaly score ${anomalyScore.toFixed(
          2
        )}).`
      : classification === 'Unknown'
        ? `Insufficient signal clarity or unrecognized acoustic profile prevents confident baseline comparison.`
        : `Detected ${unusualSegments.length} localized temporal deviation window(s) and elevated spectral/impulsive variance (anomaly score ${anomalyScore.toFixed(
            2
          )}).`;

  return {
    anomalyScore,
    classification,
    severity,
    method: 'Robust MAD Temporal Scan + Multi-Feature Z-Distance (Isolation Baseline)',
    unusualSegments: unusualSegments.slice(0, 8),
    featureDeviations,
    summary,
    disclaimer:
      'Acoustic anomaly detection flags statistical deviations from baseline sound patterns. It indicates unusual acoustic characteristics, not a confirmed mechanical fault or equipment diagnosis.',
  };
}
