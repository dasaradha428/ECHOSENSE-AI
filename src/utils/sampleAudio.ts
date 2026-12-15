/**
 * Generates real, valid PCM WAV files in browser memory for testing & demonstration.
 * All DSP metrics are computed directly from these actual PCM audio buffers—never fabricated.
 */

export interface SampleAudioPreset {
  id: string;
  title: string;
  fileName: string;
  description: string;
  expectedCharacter: string;
  durationSec: number;
  generator: (t: number) => number;
}

export const SAMPLE_AUDIO_PRESETS: SampleAudioPreset[] = [
  {
    id: 'sample-fan-nominal',
    title: 'Ventilation Fan (Nominal Steady)',
    fileName: 'sample_hvac_fan_nominal.wav',
    description: 'Smooth broadband airflow with gentle 120 Hz blade-pass fundamental.',
    expectedCharacter: 'Steady broadband airflow',
    durationSec: 3.0,
    generator: (t) => {
      const noise = (Math.sin(t * 9871.3) * 43758.5453) % 1;
      const white = (noise - 0.5) * 0.14;
      const bladePass = 0.08 * Math.sin(2 * Math.PI * 120 * t) + 0.04 * Math.sin(2 * Math.PI * 240 * t);
      return Math.tanh(white + bladePass);
    },
  },
  {
    id: 'sample-pump-impulse',
    title: 'Hydraulic Pump (Intermittent Impulses)',
    fileName: 'sample_pump_cavitation_bursts.wav',
    description: 'Low-mid hydraulic hum with sharp transient acoustic bursts at 0.9s and 2.1s.',
    expectedCharacter: 'Unusual transient impulses',
    durationSec: 3.2,
    generator: (t) => {
      const base =
        0.12 * Math.sin(2 * Math.PI * 145 * t) +
        0.07 * Math.sin(2 * Math.PI * 290 * t) +
        0.03 * Math.sin(2 * Math.PI * 435 * t);
      const burst1 =
        t > 0.85 && t < 1.15
          ? 0.45 * Math.sin(2 * Math.PI * 2450 * t) * Math.exp(-Math.abs(t - 1.0) * 18)
          : 0;
      const burst2 =
        t > 2.0 && t < 2.35
          ? 0.52 * Math.sin(2 * Math.PI * 2900 * t) * Math.exp(-Math.abs(t - 2.15) * 15)
          : 0;
      const microNoise = (((Math.sin(t * 12345.6) * 19384.2) % 1) - 0.5) * 0.04;
      return Math.tanh(base + burst1 + burst2 + microNoise);
    },
  },
  {
    id: 'sample-engine-idle',
    title: 'Four-Stroke Engine Idle',
    fileName: 'sample_4cyl_engine_idle.wav',
    description: 'Rich low-frequency harmonic series (55 Hz, 110 Hz, 165 Hz) with cyclic firing envelope.',
    expectedCharacter: 'Low-frequency harmonic series',
    durationSec: 3.0,
    generator: (t) => {
      const pulse = 0.72 + 0.28 * Math.sin(2 * Math.PI * 14 * t);
      const harmonics =
        0.22 * Math.sin(2 * Math.PI * 58 * t) +
        0.16 * Math.sin(2 * Math.PI * 116 * t) +
        0.09 * Math.sin(2 * Math.PI * 174 * t) +
        0.05 * Math.sin(2 * Math.PI * 232 * t);
      const rumble = (((Math.sin(t * 4321.1) * 9182.3) % 1) - 0.5) * 0.035;
      return Math.tanh(harmonics * pulse + rumble);
    },
  },
  {
    id: 'sample-alarm-tone',
    title: 'Industrial Piezo Alert Beacon',
    fileName: 'sample_piezo_alarm_beacon.wav',
    description: 'High-clarity dual-frequency 2.4 kHz / 2.9 kHz pulsed alert tone.',
    expectedCharacter: 'Tonal high-frequency alarm',
    durationSec: 2.8,
    generator: (t) => {
      const gate = Math.sin(2 * Math.PI * 2.5 * t) > -0.2 ? 1 : 0.04;
      const tone =
        0.24 * Math.sin(2 * Math.PI * 2400 * t) + 0.14 * Math.sin(2 * Math.PI * 2920 * t);
      return tone * gate;
    },
  },
];

function writeString(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

export function synthesizeSampleWavBlob(preset: SampleAudioPreset, sampleRate = 22050): Blob {
  const numSamples = Math.floor(preset.durationSec * sampleRate);
  const dataBytes = numSamples * 2; // 16-bit mono PCM
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, 'data');
  view.setUint32(40, dataBytes, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const sample = Math.max(-1, Math.min(1, preset.generator(t)));
    view.setInt16(44 + i * 2, Math.floor(sample * 32767), true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}
