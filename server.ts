import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import type {
  AnalysisRecord,
  DashboardStatistics,
  DatasetSample,
  DigitalTwinEquipment,
  DspFeatures,
  ModelDriftReport,
  SoundCategory,
  UserProfile,
} from './src/types/acoustic.ts';
import { classifyAcousticSignal, detectAcousticAnomalies } from './src/utils/mlEngine.ts';
import { extractDspFeaturesFromPcm } from './src/utils/dspEngine.ts';
import {
  computeAcousticHealthScore,
  computeAudioSimilarity,
  computeExplainableAi,
  computeTwinDrift,
  detectSoundEvents,
  generateMaintenanceRecommendations,
} from './src/utils/intelligenceEngine.ts';

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'echosense_store.json');

interface StoredUser extends UserProfile {
  passwordHash: string;
  salt: string;
}

interface StoreSchema {
  users: StoredUser[];
  analyses: AnalysisRecord[];
  dataset: DatasetSample[];
  digitalTwins: DigitalTwinEquipment[];
  monitoringEvents: Array<{
    id: string;
    timestamp: string;
    rmsDbfs: number;
    peakHz: number;
    predictedCategory: SoundCategory;
    confidence: number;
    anomalyScore: number;
  }>;
}

function enrichRecord(rec: AnalysisRecord): AnalysisRecord {
  const healthScore =
    typeof rec.healthScore === 'number'
      ? rec.healthScore
      : computeAcousticHealthScore(rec.dsp, rec.anomaly);
  const explainability = rec.explainability ?? computeExplainableAi(rec.dsp, rec.anomaly);
  const events = rec.events ?? detectSoundEvents(rec.dsp);
  const recommendations =
    rec.recommendations ??
    generateMaintenanceRecommendations(rec.dsp, rec.classification, rec.anomaly, healthScore);

  return {
    ...rec,
    healthScore,
    explainability,
    events,
    recommendations,
  };
}

function createInitialTwins(analyses: AnalysisRecord[]): DigitalTwinEquipment[] {
  const fanRec = analyses.find((a) => a.id.includes('fan')) ?? analyses[0];
  const pumpRec = analyses.find((a) => a.id.includes('pump')) ?? analyses[1] ?? analyses[0];
  const engineRec = analyses.find((a) => a.id.includes('engine')) ?? analyses[2] ?? analyses[0];

  const makeTwin = (
    id: string,
    name: string,
    assetCode: string,
    equipmentType: string,
    location: string,
    rec: AnalysisRecord | undefined
  ): DigitalTwinEquipment => {
    const baseCentroid = rec?.dsp.spectralCentroidHz ?? 600;
    const baseRms = rec?.dsp.rmsDbfs ?? -18;
    const baseBw = rec?.dsp.spectralBandwidthHz ?? 900;
    const baseCrest = rec?.dsp.crestFactor ?? 3.0;
    const baseFlat = rec?.dsp.spectralFlatness ?? 0.25;
    const mfcc = rec?.dsp.mfccMean ?? new Array(13).fill(0);
    const bands = rec?.dsp.frequencyBands.map((b) => b.energyRatio) ?? [];

    const twin: DigitalTwinEquipment = {
      id,
      name,
      assetCode,
      equipmentType,
      location,
      referenceSource: 'simulated_profile',
      referenceFileName: rec?.fileName,
      referenceProfile: {
        centroidHz: baseCentroid,
        rmsDbfs: baseRms,
        bandwidthHz: baseBw,
        crestFactor: baseCrest,
        flatness: baseFlat,
        mfccMean: mfcc,
        bandEnergies: bands,
      },
      currentRecordId: rec?.id,
      healthScore: rec?.healthScore ?? 86,
      driftScore: rec?.anomaly.classification === 'Unusual' ? 0.58 : 0.12,
      status: rec?.anomaly.classification === 'Unusual' ? 'Watch' : 'Nominal',
      history: rec
        ? [
            {
              timestamp: rec.createdAt,
              recordId: rec.id,
              fileName: rec.fileName,
              healthScore: rec.healthScore ?? 86,
              anomalyScore: rec.anomaly.anomalyScore,
              driftScore: rec.anomaly.classification === 'Unusual' ? 0.58 : 0.12,
              sourceType: rec.sourceType,
            },
          ]
        : [],
      updatedAt: new Date().toISOString(),
    };
    return twin;
  };

  return [
    makeTwin(
      'twin-fan-a101',
      'Centrifugal Exhaust Fan',
      'FAN-A101',
      'Industrial Ventilation',
      'Bay 1 · North Duct',
      fanRec
    ),
    makeTwin(
      'twin-pump-p204',
      'Hydraulic Booster Pump',
      'PMP-P204',
      'Fluid Transfer Pump',
      'Bay 2 · Manifold Line',
      pumpRec
    ),
    makeTwin(
      'twin-gen-g302',
      'Four-Stroke Auxiliary Unit',
      'ENG-G302',
      'Reciprocating Engine',
      'Bay 3 · Test Cell',
      engineRec
    ),
  ];
}

function generateInitialSampleData(): Pick<StoreSchema, 'analyses' | 'dataset' | 'digitalTwins'> {
  const sampleRate = 22050;
  const makeSamples = (durationSec: number, fn: (t: number) => number): Float32Array => {
    const len = Math.floor(durationSec * sampleRate);
    const out = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      out[i] = Math.max(-1, Math.min(1, fn(i / sampleRate)));
    }
    return out;
  };

  const presets: Array<{
    id: string;
    fileName: string;
    createdAt: string;
    fn: (t: number) => number;
    durationSec: number;
  }> = [
    {
      id: 'sample-rec-fan-01',
      fileName: 'sample_hvac_fan_nominal.wav',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 36).toISOString(),
      durationSec: 2.8,
      fn: (t) =>
        Math.tanh(
          (((Math.sin(t * 9871.3) * 43758.5453) % 1) - 0.5) * 0.14 +
            0.08 * Math.sin(2 * Math.PI * 120 * t) +
            0.04 * Math.sin(2 * Math.PI * 240 * t)
        ),
    },
    {
      id: 'sample-rec-pump-02',
      fileName: 'sample_pump_cavitation_bursts.wav',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
      durationSec: 3.0,
      fn: (t) => {
        const base =
          0.12 * Math.sin(2 * Math.PI * 145 * t) +
          0.07 * Math.sin(2 * Math.PI * 290 * t);
        const burst1 =
          t > 0.85 && t < 1.15
            ? 0.45 * Math.sin(2 * Math.PI * 2450 * t) * Math.exp(-Math.abs(t - 1.0) * 18)
            : 0;
        const burst2 =
          t > 2.0 && t < 2.35
            ? 0.52 * Math.sin(2 * Math.PI * 2900 * t) * Math.exp(-Math.abs(t - 2.15) * 15)
            : 0;
        return Math.tanh(base + burst1 + burst2);
      },
    },
    {
      id: 'sample-rec-engine-03',
      fileName: 'sample_4cyl_engine_idle.wav',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 12).toISOString(),
      durationSec: 2.8,
      fn: (t) => {
        const pulse = 0.72 + 0.28 * Math.sin(2 * Math.PI * 14 * t);
        const harm =
          0.22 * Math.sin(2 * Math.PI * 58 * t) +
          0.16 * Math.sin(2 * Math.PI * 116 * t) +
          0.09 * Math.sin(2 * Math.PI * 174 * t);
        return Math.tanh(harm * pulse);
      },
    },
    {
      id: 'sample-rec-alarm-04',
      fileName: 'sample_piezo_alarm_beacon.wav',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString(),
      durationSec: 2.6,
      fn: (t) => {
        const gate = Math.sin(2 * Math.PI * 2.5 * t) > -0.2 ? 1 : 0.04;
        return (
          (0.24 * Math.sin(2 * Math.PI * 2400 * t) +
            0.14 * Math.sin(2 * Math.PI * 2920 * t)) *
          gate
        );
      },
    },
  ];

  const analyses: AnalysisRecord[] = [];
  const dataset: DatasetSample[] = [];

  for (const p of presets) {
    const pcm = makeSamples(p.durationSec, p.fn);
    const dsp = extractDspFeaturesFromPcm(pcm, sampleRate, 1, 1024);
    const classification = classifyAcousticSignal(dsp, []);
    const anomaly = detectAcousticAnomalies(dsp, classification.predictedCategory, 2.2);

    const record = enrichRecord({
      id: p.id,
      fileName: p.fileName,
      fileSizeBytes: pcm.length * 2 + 44,
      mimeType: 'audio/wav',
      sourceType: 'sample_reference',
      createdAt: p.createdAt,
      notes: 'Synthesized reference waveform for baseline acoustic demonstration.',
      dsp,
      classification,
      anomaly,
    });
    analyses.push(record);

    dataset.push({
      id: `ds-${p.id}`,
      fileName: p.fileName,
      label: classification.predictedCategory,
      sourceType: 'builtin_reference',
      split: dataset.length % 4 === 3 ? 'validation' : 'train',
      durationSec: dsp.durationSec,
      sampleRate,
      rmsDbfs: dsp.rmsDbfs,
      qualityStatus: 'Verified',
      featureVector: [
        Math.min(1, dsp.rmsMean / 0.35),
        Math.min(1, dsp.crestFactor / 10),
        Math.min(1, dsp.zcrMean / 0.35),
        Math.min(1, dsp.spectralCentroidHz / 5000),
        Math.min(1, dsp.spectralBandwidthHz / 4500),
        Math.min(1, dsp.spectralRolloffHz / 9000),
        dsp.spectralFlatness,
        (dsp.frequencyBands[0]?.energyRatio ?? 0) + (dsp.frequencyBands[1]?.energyRatio ?? 0),
        (dsp.frequencyBands[2]?.energyRatio ?? 0) + (dsp.frequencyBands[3]?.energyRatio ?? 0),
        (dsp.frequencyBands[4]?.energyRatio ?? 0) +
          (dsp.frequencyBands[5]?.energyRatio ?? 0) +
          (dsp.frequencyBands[6]?.energyRatio ?? 0),
      ],
      createdAt: p.createdAt,
    });
  }

  const digitalTwins = createInitialTwins(analyses);
  return { analyses, dataset, digitalTwins };
}

function loadStore(): StoreSchema {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as StoreSchema;
      if (Array.isArray(parsed.analyses) && Array.isArray(parsed.dataset)) {
        const enrichedAnalyses = parsed.analyses.map(enrichRecord);
        const digitalTwins =
          Array.isArray(parsed.digitalTwins) && parsed.digitalTwins.length > 0
            ? parsed.digitalTwins
            : createInitialTwins(enrichedAnalyses);
        return {
          users: Array.isArray(parsed.users) ? parsed.users : [],
          analyses: enrichedAnalyses,
          dataset: parsed.dataset,
          digitalTwins,
          monitoringEvents: Array.isArray(parsed.monitoringEvents) ? parsed.monitoringEvents : [],
        };
      }
    }
  } catch (err) {
    console.warn('Could not read store, initializing fresh acoustic store:', err);
  }
  const initial = generateInitialSampleData();
  const fresh: StoreSchema = {
    users: [],
    analyses: initial.analyses,
    dataset: initial.dataset,
    digitalTwins: initial.digitalTwins,
    monitoringEvents: [],
  };
  saveStore(fresh);
  return fresh;
}

function saveStore(data: StoreSchema): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(data), 'utf-8');
  } catch (err) {
    console.error('Failed to persist store:', err);
  }
}

const store = loadStore();
const activeSessions = new Map<string, UserProfile>();

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { hash, salt: actualSalt };
}

function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const target = Buffer.from(storedHash, 'hex');
  if (derived.length !== target.length) return false;
  return crypto.timingSafeEqual(derived, target);
}

function getAuthUser(req: Request): UserProfile | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return activeSessions.get(token) ?? null;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function tryParseWavPcm(buffer: Buffer): { samples: Float32Array; sampleRate: number; channels: number } | null {
  if (buffer.length < 44) return null;
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
    return null;
  }
  let offset = 12;
  let audioFormat = 1;
  let channels = 1;
  let sampleRate = 44100;
  let bitsPerSample = 16;
  let dataOffset = -1;
  let dataSize = 0;

  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.toString('ascii', offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const chunkDataStart = offset + 8;
    if (chunkId === 'fmt ' && chunkDataStart + 16 <= buffer.length) {
      audioFormat = buffer.readUInt16LE(chunkDataStart);
      channels = buffer.readUInt16LE(chunkDataStart + 2);
      sampleRate = buffer.readUInt32LE(chunkDataStart + 4);
      bitsPerSample = buffer.readUInt16LE(chunkDataStart + 14);
    } else if (chunkId === 'data') {
      dataOffset = chunkDataStart;
      dataSize = Math.min(chunkSize, buffer.length - chunkDataStart);
      break;
    }
    offset = chunkDataStart + chunkSize + (chunkSize % 2);
  }

  if (dataOffset < 0 || dataSize <= 0 || (audioFormat !== 1 && audioFormat !== 3)) {
    return null;
  }

  const bytesPerSample = bitsPerSample / 8;
  const frameSize = bytesPerSample * channels;
  const totalFrames = Math.floor(dataSize / Math.max(frameSize, 1));
  const mono = new Float32Array(totalFrames);

  for (let f = 0; f < totalFrames; f++) {
    let sum = 0;
    for (let ch = 0; ch < channels; ch++) {
      const pos = dataOffset + f * frameSize + ch * bytesPerSample;
      if (pos + bytesPerSample > buffer.length) break;
      if (audioFormat === 1 && bitsPerSample === 16) {
        sum += buffer.readInt16LE(pos) / 32768;
      } else if (audioFormat === 1 && bitsPerSample === 8) {
        sum += (buffer.readUInt8(pos) - 128) / 128;
      } else if (audioFormat === 3 && bitsPerSample === 32) {
        sum += buffer.readFloatLE(pos);
      } else if (audioFormat === 1 && bitsPerSample === 24) {
        const b0 = buffer[pos];
        const b1 = buffer[pos + 1];
        const b2 = buffer[pos + 2];
        let val = (b2 << 16) | (b1 << 8) | b0;
        if (val & 0x800000) val |= ~0xffffff;
        sum += val / 8388608;
      }
    }
    mono[f] = Math.max(-1, Math.min(1, sum / Math.max(channels, 1)));
  }

  return { samples: mono, sampleRate, channels };
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExt = ['.wav', '.mp3', '.flac'];
    const allowedMime = [
      'audio/wav',
      'audio/x-wav',
      'audio/wave',
      'audio/mpeg',
      'audio/mp3',
      'audio/flac',
      'audio/x-flac',
      'application/octet-stream',
    ];
    if (allowedExt.includes(ext) && (allowedMime.includes(file.mimetype) || file.mimetype.startsWith('audio/'))) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported audio format. Allowed formats: WAV, MP3, FLAC.'));
    }
  },
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // --- AUTHENTICATION ---
  app.post('/api/auth/register', (req: Request, res: Response) => {
    const { name, email, password, organization } = req.body ?? {};
    if (
      typeof name !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !name.trim() ||
      !email.includes('@') ||
      password.length < 6
    ) {
      res.status(400).json({ error: 'Valid name, email, and password (min 6 chars) are required.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (store.users.some((u) => u.email === normalizedEmail)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const newUser: StoredUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      name: name.trim().slice(0, 80),
      email: normalizedEmail,
      role: 'Acoustic Systems Engineer',
      organization:
        typeof organization === 'string' && organization.trim()
          ? organization.trim().slice(0, 80)
          : 'ECHOSENSE Lab',
      passwordHash: hash,
      salt,
    };
    store.users.push(newUser);
    saveStore(store);

    const token = crypto.randomBytes(32).toString('hex');
    const profile: UserProfile = {
      id: newUser.id,
      name: newUser.name,
      email: newUser.email,
      role: newUser.role,
      organization: newUser.organization,
    };
    activeSessions.set(token, profile);
    res.status(201).json({ token, user: profile });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const normalizedEmail = email.trim().toLowerCase();
    const user = store.users.find((u) => u.email === normalizedEmail);
    if (!user || !verifyPassword(password, user.passwordHash, user.salt)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = crypto.randomBytes(32).toString('hex');
    const profile: UserProfile = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      organization: user.organization,
    };
    activeSessions.set(token, profile);
    res.json({ token, user: profile });
  });

  app.post('/api/auth/guest', (_req: Request, res: Response) => {
    const token = crypto.randomBytes(32).toString('hex');
    const guestProfile: UserProfile = {
      id: 'guest-engineer',
      name: 'Dr. Elena Rostova',
      email: 'elena.rostova@echosense.local',
      role: 'Lead Acoustic Diagnostics Engineer',
      organization: 'ECHOSENSE Evaluation Workspace',
      isGuest: true,
    };
    activeSessions.set(token, guestProfile);
    res.json({ token, user: guestProfile });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      activeSessions.delete(authHeader.slice(7).trim());
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req: Request, res: Response) => {
    const user = getAuthUser(req);
    if (!user) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }
    res.json({ user });
  });

  app.patch('/api/auth/profile', (req: Request, res: Response) => {
    const user = getAuthUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required to update profile.' });
      return;
    }
    const { name, role, organization } = req.body ?? {};
    const updated: UserProfile = {
      ...user,
      name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 80) : user.name,
      role: typeof role === 'string' && role.trim() ? role.trim().slice(0, 80) : user.role,
      organization:
        typeof organization === 'string' && organization.trim()
          ? organization.trim().slice(0, 80)
          : user.organization,
    };
    const authHeader = req.headers.authorization!.slice(7).trim();
    activeSessions.set(authHeader, updated);

    const storedUser = store.users.find((u) => u.id === user.id);
    if (storedUser) {
      storedUser.name = updated.name;
      storedUser.role = updated.role;
      storedUser.organization = updated.organization;
      saveStore(store);
    }
    res.json({ user: updated });
  });

  // --- AUDIO UPLOAD, DSP, ML & EXPLAINABLE AI ---
  app.post('/api/audio/upload', upload.single('audio'), (req: Request, res: Response) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'No audio file uploaded under field "audio".' });
      return;
    }

    const parsedWav = tryParseWavPcm(file.buffer);
    let serverDsp: DspFeatures | null = null;
    if (parsedWav) {
      serverDsp = extractDspFeaturesFromPcm(parsedWav.samples, parsedWav.sampleRate, parsedWav.channels, 1024);
    }

    res.json({
      uploadId: `upl-${crypto.randomUUID().slice(0, 8)}`,
      fileName: file.originalname,
      fileSizeBytes: file.size,
      mimeType: file.mimetype,
      serverDspComputed: Boolean(serverDsp),
      dsp: serverDsp,
      note: serverDsp
        ? 'WAV PCM decoded and analyzed directly on server.'
        : 'Compressed audio validated by server; client Web Audio decoder handles MP3/FLAC PCM extraction.',
    });
  });

  app.post('/api/audio/analyze', (req: Request, res: Response) => {
    const { fileName, fileSizeBytes, mimeType, sourceType, dsp, thresholdSigma, notes, equipmentId } =
      req.body ?? {};
    if (typeof fileName !== 'string' || !dsp || typeof dsp.rmsMean !== 'number') {
      res.status(400).json({ error: 'Valid fileName and extracted DSP features payload are required.' });
      return;
    }

    const sigma =
      typeof thresholdSigma === 'number' && thresholdSigma >= 1 && thresholdSigma <= 5
        ? thresholdSigma
        : 2.2;
    const classification = classifyAcousticSignal(dsp as DspFeatures, store.dataset);
    const anomaly = detectAcousticAnomalies(dsp as DspFeatures, classification.predictedCategory, sigma);
    const user = getAuthUser(req);

    const record = enrichRecord({
      id: `rec-${crypto.randomUUID().slice(0, 8)}`,
      fileName: fileName.slice(0, 140),
      fileSizeBytes: typeof fileSizeBytes === 'number' ? fileSizeBytes : 0,
      mimeType: typeof mimeType === 'string' ? mimeType : 'audio/wav',
      sourceType:
        sourceType === 'sample_reference' || sourceType === 'live_capture'
          ? sourceType
          : 'user_upload',
      createdAt: new Date().toISOString(),
      userId: user?.id,
      equipmentId: typeof equipmentId === 'string' ? equipmentId : undefined,
      notes: typeof notes === 'string' ? notes.slice(0, 500) : undefined,
      dsp: dsp as DspFeatures,
      classification,
      anomaly,
    });

    store.analyses.unshift(record);
    if (store.analyses.length > 100) {
      store.analyses = store.analyses.slice(0, 100);
    }

    // If bound to a Digital Twin asset on analyze, update its telemetry too
    if (typeof equipmentId === 'string') {
      const twin = store.digitalTwins.find((t) => t.id === equipmentId);
      if (twin) {
        const drift = computeTwinDrift(twin, record);
        twin.currentRecordId = record.id;
        twin.driftScore = drift.driftScore;
        twin.healthScore = drift.healthScore;
        twin.status = drift.status;
        twin.updatedAt = record.createdAt;
        twin.history.push({
          timestamp: record.createdAt,
          recordId: record.id,
          fileName: record.fileName,
          healthScore: drift.healthScore,
          anomalyScore: record.anomaly.anomalyScore,
          driftScore: drift.driftScore,
          sourceType: record.sourceType,
        });
      }
    }

    saveStore(store);
    res.status(201).json(record);
  });

  app.post('/api/audio/classify', (req: Request, res: Response) => {
    const { dsp } = req.body ?? {};
    if (!dsp || typeof dsp.spectralCentroidHz !== 'number') {
      res.status(400).json({ error: 'Extracted DSP features are required for classification.' });
      return;
    }
    const classification = classifyAcousticSignal(dsp as DspFeatures, store.dataset);
    res.json(classification);
  });

  app.post('/api/audio/detect-anomaly', (req: Request, res: Response) => {
    const { dsp, predictedCategory, thresholdSigma } = req.body ?? {};
    if (!dsp || typeof dsp.rmsMean !== 'number') {
      res.status(400).json({ error: 'Extracted DSP features are required for anomaly detection.' });
      return;
    }
    const sigma = typeof thresholdSigma === 'number' ? thresholdSigma : 2.2;
    const category: SoundCategory =
      typeof predictedCategory === 'string'
        ? (predictedCategory as SoundCategory)
        : 'Unknown sound';
    const anomaly = detectAcousticAnomalies(dsp as DspFeatures, category, sigma);
    res.json(anomaly);
  });

  app.post('/api/audio/compare', (req: Request, res: Response) => {
    const { recordA, recordB } = req.body ?? {};
    if (!recordA?.dsp || !recordB?.dsp) {
      res.status(400).json({ error: 'Two analyzed recordings (recordA, recordB) are required.' });
      return;
    }
    const a: DspFeatures = recordA.dsp;
    const b: DspFeatures = recordB.dsp;

    const deltas = {
      durationDiffSec: Number((b.durationSec - a.durationSec).toFixed(3)),
      rmsDbDiff: Number((b.rmsDbfs - a.rmsDbfs).toFixed(2)),
      centroidDiffHz: Number((b.spectralCentroidHz - a.spectralCentroidHz).toFixed(1)),
      bandwidthDiffHz: Number((b.spectralBandwidthHz - a.spectralBandwidthHz).toFixed(1)),
      rolloffDiffHz: Number((b.spectralRolloffHz - a.spectralRolloffHz).toFixed(1)),
      zcrDiff: Number((b.zcrMean - a.zcrMean).toFixed(4)),
      mfccCosineSimilarity: (() => {
        let dot = 0;
        let normA = 0;
        let normB = 0;
        for (let i = 0; i < Math.min(a.mfccMean.length, b.mfccMean.length); i++) {
          dot += a.mfccMean[i] * b.mfccMean[i];
          normA += a.mfccMean[i] * a.mfccMean[i];
          normB += b.mfccMean[i] * b.mfccMean[i];
        }
        const denom = Math.sqrt(normA) * Math.sqrt(normB);
        return denom > 1e-8 ? Number((dot / denom).toFixed(4)) : 0;
      })(),
    };

    const summaryParts: string[] = [];
    summaryParts.push(
      Math.abs(deltas.rmsDbDiff) < 1.5
        ? `Both recordings share comparable overall loudness (within ${Math.abs(deltas.rmsDbDiff).toFixed(1)} dB).`
        : `Recording B is ${Math.abs(deltas.rmsDbDiff).toFixed(1)} dB ${deltas.rmsDbDiff > 0 ? 'louder' : 'quieter'} than Recording A.`
    );
    summaryParts.push(
      `Spectral centroid shifted by ${deltas.centroidDiffHz > 0 ? '+' : ''}${deltas.centroidDiffHz.toFixed(0)} Hz (${
        Math.abs(deltas.centroidDiffHz) > 350 ? 'notable tonal brightness shift' : 'minor spectral balance shift'
      }).`
    );
    summaryParts.push(
      `MFCC timbral cosine similarity is ${(deltas.mfccCosineSimilarity * 100).toFixed(1)}%.`
    );

    res.json({ deltas, summary: summaryParts.join(' ') });
  });

  app.get('/api/audio/similarity/:id', (req: Request, res: Response) => {
    const target = store.analyses.find((a) => a.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Target recording not found for similarity lookup.' });
      return;
    }
    const matches = computeAudioSimilarity(target, store.analyses, 6);
    res.json({ targetId: target.id, matches });
  });

  app.post('/api/audio/monitor', (req: Request, res: Response) => {
    const { rmsDbfs, peakHz, predictedCategory, confidence, anomalyScore } = req.body ?? {};
    if (typeof rmsDbfs !== 'number' || typeof peakHz !== 'number') {
      res.status(400).json({ error: 'Valid live telemetry metrics are required.' });
      return;
    }
    const evt = {
      id: `mon-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      rmsDbfs: Number(rmsDbfs.toFixed(2)),
      peakHz: Number(peakHz.toFixed(1)),
      predictedCategory: (predictedCategory || 'Unknown sound') as SoundCategory,
      confidence: typeof confidence === 'number' ? Number(confidence.toFixed(3)) : 0.5,
      anomalyScore: typeof anomalyScore === 'number' ? Number(anomalyScore.toFixed(3)) : 0.1,
    };
    store.monitoringEvents.unshift(evt);
    if (store.monitoringEvents.length > 50) {
      store.monitoringEvents = store.monitoringEvents.slice(0, 50);
    }
    saveStore(store);
    res.status(201).json(evt);
  });

  // --- ACOUSTIC DIGITAL TWINS ---
  app.get('/api/twins', (_req: Request, res: Response) => {
    res.json({ twins: store.digitalTwins });
  });

  app.post('/api/twins', (req: Request, res: Response) => {
    const { name, assetCode, equipmentType, location, referenceRecordId } = req.body ?? {};
    if (typeof name !== 'string' || !name.trim() || typeof assetCode !== 'string' || !assetCode.trim()) {
      res.status(400).json({ error: 'Equipment name and asset code are required.' });
      return;
    }

    const refRec =
      typeof referenceRecordId === 'string'
        ? store.analyses.find((a) => a.id === referenceRecordId)
        : undefined;

    const newTwin: DigitalTwinEquipment = {
      id: `twin-${crypto.randomUUID().slice(0, 8)}`,
      name: name.trim().slice(0, 80),
      assetCode: assetCode.trim().toUpperCase().slice(0, 24),
      equipmentType:
        typeof equipmentType === 'string' && equipmentType.trim()
          ? equipmentType.trim().slice(0, 60)
          : 'Rotary Equipment',
      location:
        typeof location === 'string' && location.trim()
          ? location.trim().slice(0, 80)
          : 'Facility Floor',
      referenceSource: refRec ? 'calibrated_recording' : 'simulated_profile',
      referenceFileName: refRec?.fileName,
      referenceProfile: refRec
        ? {
            centroidHz: refRec.dsp.spectralCentroidHz,
            rmsDbfs: refRec.dsp.rmsDbfs,
            bandwidthHz: refRec.dsp.spectralBandwidthHz,
            crestFactor: refRec.dsp.crestFactor,
            flatness: refRec.dsp.spectralFlatness,
            mfccMean: refRec.dsp.mfccMean,
            bandEnergies: refRec.dsp.frequencyBands.map((b) => b.energyRatio),
          }
        : {
            centroidHz: 750,
            rmsDbfs: -18,
            bandwidthHz: 950,
            crestFactor: 3.1,
            flatness: 0.25,
            mfccMean: new Array(13).fill(0),
            bandEnergies: [0.15, 0.25, 0.2, 0.2, 0.1, 0.05, 0.05],
          },
      currentRecordId: refRec?.id,
      healthScore: refRec?.healthScore ?? 92,
      driftScore: 0.05,
      status: 'Nominal',
      history: refRec
        ? [
            {
              timestamp: refRec.createdAt,
              recordId: refRec.id,
              fileName: refRec.fileName,
              healthScore: refRec.healthScore ?? 92,
              anomalyScore: refRec.anomaly.anomalyScore,
              driftScore: 0.05,
              sourceType: refRec.sourceType,
            },
          ]
        : [],
      updatedAt: new Date().toISOString(),
    };

    store.digitalTwins.unshift(newTwin);
    saveStore(store);
    res.status(201).json(newTwin);
  });

  app.post('/api/twins/:id/bind', (req: Request, res: Response) => {
    const twin = store.digitalTwins.find((t) => t.id === req.params.id);
    if (!twin) {
      res.status(404).json({ error: 'Digital twin equipment profile not found.' });
      return;
    }
    const { recordId, setAsReference } = req.body ?? {};
    const record = store.analyses.find((a) => a.id === recordId);
    if (!record) {
      res.status(404).json({ error: 'Analysis recording not found.' });
      return;
    }

    if (setAsReference) {
      twin.referenceSource = 'calibrated_recording';
      twin.referenceFileName = record.fileName;
      twin.referenceProfile = {
        centroidHz: record.dsp.spectralCentroidHz,
        rmsDbfs: record.dsp.rmsDbfs,
        bandwidthHz: record.dsp.spectralBandwidthHz,
        crestFactor: record.dsp.crestFactor,
        flatness: record.dsp.spectralFlatness,
        mfccMean: record.dsp.mfccMean,
        bandEnergies: record.dsp.frequencyBands.map((b) => b.energyRatio),
      };
    }

    const drift = computeTwinDrift(twin, record);
    twin.currentRecordId = record.id;
    twin.driftScore = drift.driftScore;
    twin.healthScore = drift.healthScore;
    twin.status = drift.status;
    twin.updatedAt = new Date().toISOString();
    twin.history.push({
      timestamp: new Date().toISOString(),
      recordId: record.id,
      fileName: record.fileName,
      healthScore: drift.healthScore,
      anomalyScore: record.anomaly.anomalyScore,
      driftScore: drift.driftScore,
      sourceType: record.sourceType,
    });
    if (twin.history.length > 30) {
      twin.history = twin.history.slice(-30);
    }

    saveStore(store);
    res.json(twin);
  });

  app.delete('/api/twins/:id', (req: Request, res: Response) => {
    const idx = store.digitalTwins.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Digital twin profile not found.' });
      return;
    }
    store.digitalTwins.splice(idx, 1);
    saveStore(store);
    res.json({ deleted: true, id: req.params.id });
  });

  // --- ANALYSIS HISTORY ---
  app.get('/api/analysis/history', (_req: Request, res: Response) => {
    res.json({ records: store.analyses });
  });

  app.get('/api/analysis/:id', (req: Request, res: Response) => {
    const found = store.analyses.find((a) => a.id === req.params.id);
    if (!found) {
      res.status(404).json({ error: 'Analysis record not found.' });
      return;
    }
    res.json(found);
  });

  app.delete('/api/analysis/:id', (req: Request, res: Response) => {
    const idx = store.analyses.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Analysis record not found.' });
      return;
    }
    store.analyses.splice(idx, 1);
    saveStore(store);
    res.json({ deleted: true, id: req.params.id });
  });

  // --- DASHBOARD STATISTICS ---
  app.get('/api/dashboard/statistics', (_req: Request, res: Response) => {
    const analyses = store.analyses;
    const normalCount = analyses.filter((a) => a.anomaly.classification === 'Normal').length;
    const unusualCount = analyses.filter((a) => a.anomaly.classification === 'Unusual').length;
    const unknownCount = analyses.filter((a) => a.anomaly.classification === 'Unknown').length;
    const sampleDataCount = analyses.filter((a) => a.sourceType === 'sample_reference').length;
    const userUploadCount = analyses.filter((a) => a.sourceType !== 'sample_reference').length;
    const averageHealthScore =
      analyses.length > 0
        ? Math.round(analyses.reduce((acc, a) => acc + (a.healthScore ?? 80), 0) / analyses.length)
        : 0;

    const catMap = new Map<string, number>();
    const dayMap = new Map<string, { total: number; unusual: number; healthSum: number }>();

    for (const rec of analyses) {
      catMap.set(
        rec.classification.predictedCategory,
        (catMap.get(rec.classification.predictedCategory) ?? 0) + 1
      );
      const day = rec.createdAt.slice(0, 10);
      const prev = dayMap.get(day) ?? { total: 0, unusual: 0, healthSum: 0 };
      prev.total += 1;
      prev.healthSum += rec.healthScore ?? 80;
      if (rec.anomaly.classification === 'Unusual') prev.unusual += 1;
      dayMap.set(day, prev);
    }

    const userDatasetCount = store.dataset.filter((d) => d.sourceType === 'user_uploaded').length;
    const stats: DashboardStatistics = {
      totalAnalyzed: analyses.length,
      normalCount,
      unusualCount,
      unknownCount,
      sampleDataCount,
      userUploadCount,
      averageHealthScore,
      accuracyLabel: userDatasetCount > 0 ? 'Hybrid k-NN Active' : 'Baseline (Uncalibrated)',
      accuracyNote:
        userDatasetCount > 0
          ? `DSP baseline augmented with ${userDatasetCount} user-labeled sample(s).`
          : 'Transparent DSP baseline; add validation samples in Dataset Lab to measure accuracy.',
      categoryDistribution: Array.from(catMap.entries()).map(([category, count]) => ({
        category,
        count,
      })),
      timeline: Array.from(dayMap.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([date, val]) => ({
          date,
          total: val.total,
          unusual: val.unusual,
          avgHealth: Math.round(val.healthSum / Math.max(1, val.total)),
        })),
      recentAnalyses: analyses.slice(0, 8),
    };

    res.json(stats);
  });

  // --- DATASET MANAGEMENT ---
  app.get('/api/dataset', (_req: Request, res: Response) => {
    res.json({ samples: store.dataset });
  });

  app.post('/api/dataset', (req: Request, res: Response) => {
    const { fileName, label, split, durationSec, sampleRate, rmsDbfs, featureVector } = req.body ?? {};
    if (
      typeof fileName !== 'string' ||
      typeof label !== 'string' ||
      !Array.isArray(featureVector)
    ) {
      res.status(400).json({ error: 'Valid fileName, label, and featureVector are required.' });
      return;
    }

    let qualityStatus: DatasetSample['qualityStatus'] = 'Verified';
    if (typeof durationSec === 'number' && durationSec < 0.4) qualityStatus = 'Too Short';
    else if (typeof rmsDbfs === 'number' && rmsDbfs < -52) qualityStatus = 'Low Signal';
    else if (typeof rmsDbfs === 'number' && rmsDbfs > -0.5) qualityStatus = 'Clipped';

    const sample: DatasetSample = {
      id: `ds-${crypto.randomUUID().slice(0, 8)}`,
      fileName: fileName.slice(0, 140),
      label: label as SoundCategory,
      sourceType: 'user_uploaded',
      split: split === 'validation' ? 'validation' : 'train',
      durationSec: typeof durationSec === 'number' ? durationSec : 1.0,
      sampleRate: typeof sampleRate === 'number' ? sampleRate : 44100,
      rmsDbfs: typeof rmsDbfs === 'number' ? rmsDbfs : -18,
      qualityStatus,
      featureVector: featureVector.slice(0, 12).map((n: unknown) => Number(n) || 0),
      createdAt: new Date().toISOString(),
    };

    store.dataset.unshift(sample);
    saveStore(store);
    res.status(201).json(sample);
  });

  app.delete('/api/dataset/:id', (req: Request, res: Response) => {
    const idx = store.dataset.findIndex((d) => d.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Dataset sample not found.' });
      return;
    }
    store.dataset.splice(idx, 1);
    saveStore(store);
    res.json({ deleted: true, id: req.params.id });
  });

  // --- MODEL PERFORMANCE & DRIFT MONITORING ---
  app.get('/api/models', (_req: Request, res: Response) => {
    const userDatasetCount = store.dataset.filter((d) => d.sourceType === 'user_uploaded').length;
    res.json({
      activeEngine: {
        name:
          userDatasetCount > 0
            ? 'DSP-Feature Baseline + User k-NN Hybrid'
            : 'DSP-Feature Baseline Classifier',
        version: '1.1.0',
        mode: userDatasetCount > 0 ? 'user_knn_hybrid' : 'baseline_heuristic',
        status: 'Operational (In-Process TypeScript DSP + Server Engine)',
        isExternallyValidated: false,
        userLabeledSamples: userDatasetCount,
      },
      integrations: {
        expressApi: { connected: true, label: 'Express REST API & Persistent Store' },
        geminiAssistant: {
          connected: Boolean(getGeminiClient()),
          label: 'Gemini API (Server-Side Interactions SDK)',
        },
        pythonFastApiService: {
          connected: false,
          label: 'Python FastAPI + Librosa/PyTorch Blueprint (/backend-fastapi)',
          note: 'Documented standalone Python service ready for independent container deployment.',
        },
      },
    });
  });

  app.get('/api/models/drift', (_req: Request, res: Response) => {
    const analyses = store.analyses;
    const trainSamples = store.dataset.filter((d) => d.split === 'train');
    const valSamples = store.dataset.filter(
      (d) => d.sourceType === 'user_uploaded' && d.split === 'validation'
    );

    // Real Leave-One-Out / Holdout k-NN validation accuracy on user-labeled validation samples
    let measuredValidationAccuracy: number | null = null;
    if (valSamples.length >= 2 && trainSamples.length >= 1) {
      let correct = 0;
      for (const vs of valSamples) {
        let bestLabel = trainSamples[0].label;
        let bestDist = Infinity;
        for (const tr of trainSamples) {
          const dist = Math.sqrt(
            vs.featureVector.reduce((acc, v, i) => acc + Math.pow(v - (tr.featureVector[i] ?? 0), 2), 0)
          );
          if (dist < bestDist) {
            bestDist = dist;
            bestLabel = tr.label;
          }
        }
        if (bestLabel === vs.label) correct++;
      }
      measuredValidationAccuracy = Number((correct / valSamples.length).toFixed(3));
    }

    const confidences = analyses.map((a) => a.classification.confidence);
    const meanConfidence =
      confidences.length > 0
        ? Number((confidences.reduce((a, b) => a + b, 0) / confidences.length).toFixed(3))
        : 0;
    const lowConfidenceRate =
      confidences.length > 0
        ? Number((confidences.filter((c) => c < 0.45).length / confidences.length).toFixed(3))
        : 0;

    // Compare recent 3 analyses vs baseline sample references for real centroid & RMS drift
    const refs = analyses.filter((a) => a.sourceType === 'sample_reference');
    const recent = analyses.slice(0, Math.min(3, analyses.length));
    const avg = (arr: number[]) => (arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);

    const centroidDriftHz = Number(
      Math.abs(
        avg(recent.map((r) => r.dsp.spectralCentroidHz)) -
          avg(refs.map((r) => r.dsp.spectralCentroidHz))
      ).toFixed(1)
    );
    const rmsDriftDb = Number(
      Math.abs(avg(recent.map((r) => r.dsp.rmsDbfs)) - avg(refs.map((r) => r.dsp.rmsDbfs))).toFixed(2)
    );

    let driftStatus: ModelDriftReport['driftStatus'] = 'Stable';
    if (centroidDriftHz > 650 || rmsDriftDb > 8) driftStatus = 'Elevated Drift';
    else if (centroidDriftHz > 300 || rmsDriftDb > 4) driftStatus = 'Moderate Shift';

    const buckets = [
      { bucket: '<40%', min: 0, max: 0.4 },
      { bucket: '40-60%', min: 0.4, max: 0.6 },
      { bucket: '60-80%', min: 0.6, max: 0.8 },
      { bucket: '80-100%', min: 0.8, max: 1.01 },
    ];

    const confidenceHistogram = buckets.map((b) => ({
      bucket: b.bucket,
      count: confidences.filter((c) => c >= b.min && c < b.max).length,
    }));

    const driftTimeline = [...analyses]
      .reverse()
      .slice(-15)
      .map((a, idx) => ({
        index: idx + 1,
        label: a.fileName.slice(0, 16),
        confidence: Number((a.classification.confidence * 100).toFixed(1)),
        centroidHz: Math.round(a.dsp.spectralCentroidHz),
      }));

    const userDatasetCount = store.dataset.filter((d) => d.sourceType === 'user_uploaded').length;
    const report: ModelDriftReport = {
      modelName:
        userDatasetCount > 0
          ? 'DSP-Feature Baseline + User k-NN Hybrid'
          : 'DSP-Feature Baseline Classifier',
      modelVersion: '1.1.0',
      totalSamplesEvaluated: analyses.length,
      userValidationSamples: valSamples.length,
      measuredValidationAccuracy,
      accuracyStatusLabel:
        measuredValidationAccuracy !== null
          ? `${(measuredValidationAccuracy * 100).toFixed(1)}% (Measured on ${valSamples.length} user validation samples)`
          : 'Uncalibrated (Upload >= 2 labeled validation samples in Dataset Lab)',
      meanConfidence,
      lowConfidenceRate,
      centroidDriftHz,
      rmsDriftDb,
      driftStatus,
      confidenceHistogram,
      driftTimeline,
    };

    res.json(report);
  });

  // --- ECHO ASSISTANT (GEMINI API SERVER-SIDE) ---
  app.post('/api/echo-assistant', async (req: Request, res: Response) => {
    const { message, analysisContext, comparisonContext } = req.body ?? {};
    if (typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'A non-empty question or prompt is required.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini API key is not configured in the environment. Please configure GEMINI_API_KEY in Settings > Secrets to enable Ask Your Audio.',
      });
      return;
    }

    const systemInstruction = `You are ECHO ASSISTANT ("Ask Your Audio"), the integrated acoustic intelligence assistant inside ECHOSENSE AI.
Your strict engineering rules:
1. Base EVERY explanation strictly on the numeric DSP measurements, classification probabilities, anomaly deviations, explainability hotspots, health score, and digital twin telemetry provided in the context JSON below.
2. NEVER invent measurements, frequencies, timestamps, or diagnostic claims that are absent from the context.
3. NEVER claim an audio recording confirms a physical or mechanical equipment fault. Always frame acoustic anomalies and health scores as statistical sound pattern indicators requiring physical verification.
4. Explain signal processing concepts (RMS, ZCR, Spectral Centroid, Bandwidth, Rolloff, MFCC, Mel Spectrogram, Saliency Hotspots) in clear, rigorous, plain engineering prose without excessive markdown clutter.`;

    const contextPayload = JSON.stringify(
      {
        activeAnalysis: analysisContext ?? null,
        activeComparison: comparisonContext ?? null,
      },
      null,
      2
    );

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction: systemInstruction,
        input: `Acoustic Telemetry Context:\n${contextPayload}\n\nUser Request:\n${message.trim()}`,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({ error: 'Gemini returned an empty response. Please try again.' });
        return;
      }

      res.json({ reply, model: 'gemini-4-hydrogen', timestamp: new Date().toISOString() });
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Unknown upstream Gemini error';
      console.error('ECHO ASSISTANT Gemini API failure:', errMsg);
      res.status(502).json({ error: `ECHO ASSISTANT failed to reach Gemini API: ${errMsg}` });
    }
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      res.status(400).json({ error: `Upload error: ${err.message}` });
      return;
    }
    res.status(400).json({ error: err.message || 'Invalid request.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ECHOSENSE AI server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup failure:', err);
  process.exit(1);
});
