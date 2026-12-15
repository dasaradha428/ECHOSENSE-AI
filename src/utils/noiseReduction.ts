/**
 * Real browser-side FFT Spectral Subtraction (Background Noise Reduction)
 * and 3-Band Sound Separation operating on actual decoded Float32 PCM audio.
 */

export type SeparationStem = 'denoised' | 'low_harmonic' | 'mid_mechanical' | 'high_friction';

function fftComplex(real: Float32Array, imag: Float32Array, inverse: boolean): void {
  const n = real.length;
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
    const angle = ((inverse ? 2 : -2) * Math.PI) / len;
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

  if (inverse) {
    for (let i = 0; i < n; i++) {
      real[i] /= n;
      imag[i] /= n;
    }
  }
}

function encodeMonoWavBlob(samples: Float32Array, sampleRate: number): Blob {
  const dataBytes = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, Math.floor(clamped * 32767), true);
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

export interface NoiseReductionResult {
  processedSamples: Float32Array;
  wavBlob: Blob;
  originalRmsDbfs: number;
  processedRmsDbfs: number;
  estimatedNoiseReductionDb: number;
  stem: SeparationStem;
}

/**
 * Applies Overlap-Add Spectral Subtraction + optional Frequency-Band Separation on PCM samples.
 */
export function processNoiseReductionAndSeparation(
  input: Float32Array,
  sampleRate: number,
  reductionStrength: number, // 0..1
  stem: SeparationStem = 'denoised'
): NoiseReductionResult {
  const fftSize = 1024;
  const hop = 256;
  const numBins = fftSize / 2 + 1;
  const freqRes = sampleRate / fftSize;

  const hann = new Float32Array(fftSize);
  for (let i = 0; i < fftSize; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (fftSize - 1)));
  }

  // Estimate stationary noise floor per bin using the 20th percentile energy across frames
  const binFrames: number[][] = Array.from({ length: numBins }, () => []);
  const real = new Float32Array(fftSize);
  const imag = new Float32Array(fftSize);

  for (let start = 0; start + fftSize <= input.length; start += hop) {
    for (let i = 0; i < fftSize; i++) {
      real[i] = input[start + i] * hann[i];
      imag[i] = 0;
    }
    fftComplex(real, imag, false);
    for (let k = 0; k < numBins; k++) {
      binFrames[k].push(Math.sqrt(real[k] * real[k] + imag[k] * imag[k]));
    }
  }

  const noiseFloor = new Float32Array(numBins);
  for (let k = 0; k < numBins; k++) {
    const arr = binFrames[k].sort((a, b) => a - b);
    const p20Idx = Math.floor(arr.length * 0.2);
    noiseFloor[k] = arr[p20Idx] ?? 0;
  }

  // Overlap-Add synthesis
  const output = new Float32Array(input.length);
  const norm = new Float32Array(input.length);

  for (let start = 0; start + fftSize <= input.length; start += hop) {
    for (let i = 0; i < fftSize; i++) {
      real[i] = input[start + i] * hann[i];
      imag[i] = 0;
    }
    fftComplex(real, imag, false);

    for (let k = 0; k < numBins; k++) {
      const mag = Math.sqrt(real[k] * real[k] + imag[k] * imag[k]);
      const phase = Math.atan2(imag[k], real[k]);
      const freq = k * freqRes;

      // Spectral subtraction gain
      const floor = noiseFloor[k] * (0.4 + reductionStrength * 1.45);
      let gain = mag > 1e-9 ? Math.max(0.06, (mag - floor) / mag) : 0;

      // Frequency band separation filter mask
      if (stem === 'low_harmonic') {
        gain *= freq <= 400 ? 1 : freq <= 550 ? 1 - (freq - 400) / 150 : 0.03;
      } else if (stem === 'mid_mechanical') {
        gain *= freq >= 350 && freq <= 2600 ? 1 : 0.04;
      } else if (stem === 'high_friction') {
        gain *= freq >= 2400 ? 1 : freq >= 2000 ? (freq - 2000) / 400 : 0.03;
      }

      const newMag = mag * gain;
      const rVal = newMag * Math.cos(phase);
      const iVal = newMag * Math.sin(phase);
      real[k] = rVal;
      imag[k] = iVal;
      if (k > 0 && k < fftSize / 2) {
        real[fftSize - k] = rVal;
        imag[fftSize - k] = -iVal;
      }
    }

    fftComplex(real, imag, true);

    for (let i = 0; i < fftSize; i++) {
      output[start + i] += real[i] * hann[i];
      norm[start + i] += hann[i] * hann[i];
    }
  }

  for (let i = 0; i < output.length; i++) {
    if (norm[i] > 1e-6) {
      output[i] = Math.max(-1, Math.min(1, output[i] / norm[i]));
    }
  }

  const calcRms = (arr: Float32Array) => {
    let s = 0;
    for (let i = 0; i < arr.length; i++) s += arr[i] * arr[i];
    return Math.sqrt(s / Math.max(1, arr.length));
  };

  const origRms = calcRms(input);
  const procRms = calcRms(output);
  const origDb = 20 * Math.log10(Math.max(origRms, 1e-8));
  const procDb = 20 * Math.log10(Math.max(procRms, 1e-8));

  return {
    processedSamples: output,
    wavBlob: encodeMonoWavBlob(output, sampleRate),
    originalRmsDbfs: Number(origDb.toFixed(2)),
    processedRmsDbfs: Number(procDb.toFixed(2)),
    estimatedNoiseReductionDb: Number(Math.max(0, origDb - procDb).toFixed(2)),
    stem,
  };
}
