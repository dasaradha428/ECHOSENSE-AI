import type { DspFeatures, FrequencyBandEnergy, TimeSeriesFrame } from '../types/acoustic';

/**
 * In-place Radix-2 Cooley-Tukey FFT on real/imag arrays of power-of-2 length.
 */
function fftRadix2(real: Float32Array, imag: Float32Array): void {
  const n = real.length;
  if (n <= 1) return;

  // Bit-reversal permutation
  let j = 0;
  for (let i = 1; i < n; i++) {
    let bit = n >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      const tr = real[i];
      real[i] = real[j];
      real[j] = tr;
      const ti = imag[i];
      imag[i] = imag[j];
      imag[j] = ti;
    }
  }

  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const angle = (-2 * Math.PI) / len;
    const wStepR = Math.cos(angle);
    const wStepI = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let wr = 1;
      let wi = 0;
      for (let k = 0; k < half; k++) {
        const evenIdx = i + k;
        const oddIdx = i + k + half;
        const tr = wr * real[oddIdx] - wi * imag[oddIdx];
        const ti = wr * imag[oddIdx] + wi * real[oddIdx];
        real[oddIdx] = real[evenIdx] - tr;
        imag[oddIdx] = imag[evenIdx] - ti;
        real[evenIdx] += tr;
        imag[evenIdx] += ti;
        const nextWr = wr * wStepR - wi * wStepI;
        wi = wr * wStepI + wi * wStepR;
        wr = nextWr;
      }
    }
  }
}

function hzToMel(hz: number): number {
  return 2595 * Math.log10(1 + hz / 700);
}

function melToHz(mel: number): number {
  return 700 * (Math.pow(10, mel / 2595) - 1);
}

function buildMelFilterbank(numBands: number, fftSize: number, sampleRate: number): number[][] {
  const numBins = fftSize / 2 + 1;
  const maxFreq = Math.min(sampleRate / 2, 16000);
  const lowMel = hzToMel(20);
  const highMel = hzToMel(maxFreq);

  const melPoints: number[] = [];
  for (let i = 0; i < numBands + 2; i++) {
    melPoints.push(lowMel + ((highMel - lowMel) * i) / (numBands + 1));
  }
  const binPoints = melPoints.map((m) => Math.floor(((fftSize + 1) * melToHz(m)) / sampleRate));

  const bank: number[][] = [];
  for (let m = 1; m <= numBands; m++) {
    const filter = new Array<number>(numBins).fill(0);
    const left = binPoints[m - 1];
    const center = binPoints[m];
    const right = binPoints[m + 1];

    for (let k = left; k < center; k++) {
      if (k >= 0 && k < numBins && center > left) {
        filter[k] = (k - left) / (center - left);
      }
    }
    for (let k = center; k <= right; k++) {
      if (k >= 0 && k < numBins && right > center) {
        filter[k] = (right - k) / (right - center);
      }
    }
    bank.push(filter);
  }
  return bank;
}

function dctType2(values: number[], numCoeffs: number): number[] {
  const n = values.length;
  const out: number[] = [];
  const scale = Math.sqrt(2 / n);
  for (let k = 0; k < numCoeffs; k++) {
    let sum = 0;
    for (let i = 0; i < n; i++) {
      sum += values[i] * Math.cos((Math.PI * k * (i + 0.5)) / n);
    }
    out.push(Number((sum * (k === 0 ? Math.sqrt(1 / n) : scale)).toFixed(4)));
  }
  return out;
}

/**
 * Computes genuine DSP features from mono-mixed Float32 PCM audio samples.
 */
export function extractDspFeaturesFromPcm(
  samples: Float32Array,
  sampleRate: number,
  channels: number,
  fftSize: 1024 | 2048 = 1024
): DspFeatures {
  const totalSamples = samples.length;
  const durationSec = totalSamples / Math.max(sampleRate, 1);

  // Global RMS, Peak, Crest Factor, ZCR
  let sumSq = 0;
  let peak = 0;
  let globalCrossings = 0;
  for (let i = 0; i < totalSamples; i++) {
    const s = samples[i];
    sumSq += s * s;
    const abs = Math.abs(s);
    if (abs > peak) peak = abs;
    if (i > 0 && ((samples[i - 1] >= 0 && s < 0) || (samples[i - 1] < 0 && s >= 0))) {
      globalCrossings++;
    }
  }
  const rmsMean = Math.sqrt(sumSq / Math.max(totalSamples, 1));
  const rmsDbfs = 20 * Math.log10(Math.max(rmsMean, 1e-8));
  const crestFactor = rmsMean > 1e-8 ? peak / rmsMean : 1;
  const zcrMean = globalCrossings / Math.max(totalSamples - 1, 1);

  // Downsampled waveform envelope (240 buckets)
  const envelopeBuckets = 240;
  const bucketSize = Math.max(1, Math.floor(totalSamples / envelopeBuckets));
  const waveformEnvelope: Array<{ timeSec: number; min: number; max: number }> = [];
  for (let b = 0; b < envelopeBuckets; b++) {
    const start = b * bucketSize;
    const end = Math.min(totalSamples, start + bucketSize);
    if (start >= totalSamples) break;
    let minVal = 1;
    let maxVal = -1;
    for (let i = start; i < end; i++) {
      if (samples[i] < minVal) minVal = samples[i];
      if (samples[i] > maxVal) maxVal = samples[i];
    }
    waveformEnvelope.push({
      timeSec: Number(((start + end) / 2 / sampleRate).toFixed(3)),
      min: Number(minVal.toFixed(4)),
      max: Number(maxVal.toFixed(4)),
    });
  }

  // STFT setup
  const hopSize = Math.max(256, Math.floor(totalSamples / 96));
  const effectiveHop = Math.min(fftSize / 2, Math.max(fftSize / 4, hopSize));
  const hann = new Float32Array(fftSize);
  for (let i = 0; i < fftSize; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (fftSize - 1)));
  }

  const numMelBands = 32;
  const melBank = buildMelFilterbank(numMelBands, fftSize, sampleRate);
  const numBins = fftSize / 2 + 1;
  const freqResolution = sampleRate / fftSize;

  const bandDefs = [
    { band: 'Sub-Bass', rangeHz: '20-60 Hz', minHz: 20, maxHz: 60 },
    { band: 'Bass', rangeHz: '60-250 Hz', minHz: 60, maxHz: 250 },
    { band: 'Low-Mid', rangeHz: '250-500 Hz', minHz: 250, maxHz: 500 },
    { band: 'Midrange', rangeHz: '500-2k Hz', minHz: 500, maxHz: 2000 },
    { band: 'Upper-Mid', rangeHz: '2k-4k Hz', minHz: 2000, maxHz: 4000 },
    { band: 'Presence', rangeHz: '4k-6k Hz', minHz: 4000, maxHz: 6000 },
    { band: 'Brilliance', rangeHz: '6k-20k Hz', minHz: 6000, maxHz: 20000 },
  ];
  const bandPowerAccum = new Array<number>(bandDefs.length).fill(0);

  const rawMelFrames: number[][] = [];
  const mfccAccum = new Array<number>(13).fill(0);
  const frames: TimeSeriesFrame[] = [];

  let centroidSum = 0;
  let bandwidthSum = 0;
  let rolloffSum = 0;
  let flatnessSum = 0;
  let frameCount = 0;

  const real = new Float32Array(fftSize);
  const imag = new Float32Array(fftSize);
  const mag = new Float32Array(numBins);

  // Cap frame count to keep spectrogram & charts responsive (max ~140 frames)
  const rawMaxFrames = Math.max(1, Math.floor((totalSamples - fftSize) / effectiveHop) + 1);
  const stride = Math.max(1, Math.ceil(rawMaxFrames / 120));
  const actualStep = effectiveHop * stride;

  for (let start = 0; start + fftSize <= totalSamples || start === 0; start += actualStep) {
    real.fill(0);
    imag.fill(0);

    let frameSumSq = 0;
    let frameCrossings = 0;
    for (let i = 0; i < fftSize; i++) {
      const idx = start + i;
      const sample = idx < totalSamples ? samples[idx] : 0;
      frameSumSq += sample * sample;
      if (i > 0) {
        const prevIdx = start + i - 1;
        const prevSample = prevIdx < totalSamples ? samples[prevIdx] : 0;
        if ((prevSample >= 0 && sample < 0) || (prevSample < 0 && sample >= 0)) {
          frameCrossings++;
        }
      }
      real[i] = sample * hann[i];
    }

    fftRadix2(real, imag);

    let magSum = 0;
    let weightedFreqSum = 0;
    let totalPower = 0;
    let logMagSum = 0;

    for (let k = 0; k < numBins; k++) {
      const m = Math.sqrt(real[k] * real[k] + imag[k] * imag[k]);
      mag[k] = m;
      const p = m * m;
      const freq = k * freqResolution;
      magSum += m;
      weightedFreqSum += freq * m;
      totalPower += p;
      logMagSum += Math.log(Math.max(m, 1e-10));

      for (let b = 0; b < bandDefs.length; b++) {
        if (freq >= bandDefs[b].minHz && freq < bandDefs[b].maxHz) {
          bandPowerAccum[b] += p;
        }
      }
    }

    const centroid = magSum > 1e-9 ? weightedFreqSum / magSum : 0;

    // Spectral Bandwidth
    let bwAccum = 0;
    for (let k = 0; k < numBins; k++) {
      const diff = k * freqResolution - centroid;
      bwAccum += diff * diff * mag[k];
    }
    const bandwidth = magSum > 1e-9 ? Math.sqrt(bwAccum / magSum) : 0;

    // Spectral Rolloff (85% of spectral energy)
    let cumPower = 0;
    let rolloffHz = sampleRate / 2;
    const rolloffThreshold = totalPower * 0.85;
    for (let k = 0; k < numBins; k++) {
      cumPower += mag[k] * mag[k];
      if (cumPower >= rolloffThreshold) {
        rolloffHz = k * freqResolution;
        break;
      }
    }

    // Spectral Flatness (geometric mean / arithmetic mean)
    const arithMean = magSum / numBins;
    const geomMean = Math.exp(logMagSum / numBins);
    const flatness = arithMean > 1e-9 ? Math.min(1, geomMean / arithMean) : 0;

    // Mel Band Energies + MFCC
    const logMelEnergies: number[] = [];
    for (let m = 0; m < numMelBands; m++) {
      let melEnergy = 0;
      const filter = melBank[m];
      for (let k = 0; k < numBins; k++) {
        if (filter[k] > 0) {
          melEnergy += filter[k] * (mag[k] * mag[k]);
        }
      }
      logMelEnergies.push(Math.log(Math.max(melEnergy, 1e-8)));
    }
    rawMelFrames.push(logMelEnergies);

    const frameMfcc = dctType2(logMelEnergies, 13);
    for (let c = 0; c < 13; c++) {
      mfccAccum[c] += frameMfcc[c];
    }

    const frameRms = Math.sqrt(frameSumSq / fftSize);
    const frameRmsDb = 20 * Math.log10(Math.max(frameRms, 1e-8));
    const frameZcr = frameCrossings / Math.max(fftSize - 1, 1);

    frames.push({
      timeSec: Number(((start + fftSize / 2) / sampleRate).toFixed(3)),
      rms: Number(frameRms.toFixed(5)),
      rmsDb: Number(frameRmsDb.toFixed(2)),
      zcr: Number(frameZcr.toFixed(4)),
      spectralCentroidHz: Number(centroid.toFixed(1)),
      spectralRolloffHz: Number(rolloffHz.toFixed(1)),
    });

    centroidSum += centroid;
    bandwidthSum += bandwidth;
    rolloffSum += rolloffHz;
    flatnessSum += flatness;
    frameCount++;

    if (totalSamples < fftSize) break;
  }

  // Normalize Mel spectrogram globally into 0..1 for visualization
  let minMel = Infinity;
  let maxMel = -Infinity;
  for (const row of rawMelFrames) {
    for (const val of row) {
      if (val < minMel) minMel = val;
      if (val > maxMel) maxMel = val;
    }
  }
  const melSpan = Math.max(maxMel - minMel, 1e-5);
  const melSpectrogram = rawMelFrames.map((row) =>
    row.map((val) => Number(((val - minMel) / melSpan).toFixed(3)))
  );

  // Normalize Frequency Bands
  const totalBandPower = Math.max(
    bandPowerAccum.reduce((acc, v) => acc + v, 0),
    1e-9
  );
  const frequencyBands: FrequencyBandEnergy[] = bandDefs.map((def, idx) => {
    const ratio = bandPowerAccum[idx] / totalBandPower;
    return {
      band: def.band,
      rangeHz: def.rangeHz,
      energyRatio: Number(ratio.toFixed(4)),
      energyDb: Number((10 * Math.log10(Math.max(ratio, 1e-6))).toFixed(2)),
    };
  });

  const mfccMean = mfccAccum.map((v) => Number((v / Math.max(frameCount, 1)).toFixed(3)));

  return {
    durationSec: Number(durationSec.toFixed(3)),
    sampleRate,
    channels,
    rmsMean: Number(rmsMean.toFixed(5)),
    rmsPeak: Number(peak.toFixed(5)),
    rmsDbfs: Number(rmsDbfs.toFixed(2)),
    crestFactor: Number(crestFactor.toFixed(2)),
    zcrMean: Number(zcrMean.toFixed(4)),
    spectralCentroidHz: Number((centroidSum / Math.max(frameCount, 1)).toFixed(1)),
    spectralBandwidthHz: Number((bandwidthSum / Math.max(frameCount, 1)).toFixed(1)),
    spectralRolloffHz: Number((rolloffSum / Math.max(frameCount, 1)).toFixed(1)),
    spectralFlatness: Number((flatnessSum / Math.max(frameCount, 1)).toFixed(4)),
    mfccMean,
    frequencyBands,
    waveformEnvelope,
    melSpectrogram,
    melTimeStepSec: Number((actualStep / sampleRate).toFixed(3)),
    melMaxFreqHz: Math.min(sampleRate / 2, 16000),
    frames,
  };
}

/**
 * Decodes an uploaded File or Blob (WAV, MP3, FLAC where supported by browser Web Audio API)
 * and extracts full DSP features.
 */
export async function decodeAndAnalyzeAudioFile(
  file: Blob,
  fftSize: 1024 | 2048 = 1024
): Promise<{ dsp: DspFeatures; monoSamples: Float32Array; sampleRate: number }> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API is unavailable in this browser.');
  }

  const audioCtx = new AudioCtx();
  try {
    const decoded = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
    const numChannels = decoded.numberOfChannels;
    const length = decoded.length;
    const mono = new Float32Array(length);

    for (let ch = 0; ch < numChannels; ch++) {
      const channelData = decoded.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        mono[i] += channelData[i] / numChannels;
      }
    }

    const dsp = extractDspFeaturesFromPcm(mono, decoded.sampleRate, numChannels, fftSize);
    return { dsp, monoSamples: mono, sampleRate: decoded.sampleRate };
  } finally {
    await audioCtx.close().catch(() => {});
  }
}

export const DSP_FEATURE_GLOSSARY: Array<{
  name: string;
  unit: string;
  plainExplanation: string;
  diagnosticCue: string;
}> = [
  {
    name: 'RMS Energy',
    unit: 'dBFS / Linear',
    plainExplanation: 'Measures overall acoustic loudness and sustained signal power over time.',
    diagnosticCue: 'Sudden spikes or elevated floors can indicate load changes or acoustic turbulence.',
  },
  {
    name: 'Zero Crossing Rate (ZCR)',
    unit: 'Ratio (0–1)',
    plainExplanation: 'Counts how often the audio waveform crosses zero amplitude per sample.',
    diagnosticCue: 'High ZCR indicates high-frequency hiss, friction, or broadband noise; low ZCR indicates tonal/bass energy.',
  },
  {
    name: 'Spectral Centroid',
    unit: 'Hz',
    plainExplanation: 'The acoustic "center of mass" — where the bulk of the sound brightness is concentrated.',
    diagnosticCue: 'Upward shifts in centroid often accompany metallic scraping, bearing whine, or alarm tones.',
  },
  {
    name: 'Spectral Bandwidth',
    unit: 'Hz',
    plainExplanation: 'Measures how widely frequencies spread around the spectral centroid.',
    diagnosticCue: 'Narrow bandwidth indicates pure tones or alarms; wide bandwidth indicates broadband airflow or broadband noise.',
  },
  {
    name: 'Spectral Rolloff (85%)',
    unit: 'Hz',
    plainExplanation: 'The frequency threshold below which 85% of the total spectral energy sits.',
    diagnosticCue: 'Tracks high-frequency harmonic extension and transient burst energy.',
  },
  {
    name: 'MFCC (13 Coefficients)',
    unit: 'Cepstral Units',
    plainExplanation: 'Mel-Frequency Cepstral Coefficients summarize the spectral envelope shape on a human-hearing Mel scale.',
    diagnosticCue: 'Used as compact acoustic fingerprints for category matching and deviation scoring.',
  },
];
