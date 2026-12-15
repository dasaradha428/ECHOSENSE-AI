# ECHOSENSE AI — Intelligent Acoustic Intelligence & Anomaly Detection Platform

ECHOSENSE AI is a software-only acoustic analysis, sound classification, and anomaly detection web platform built with React, TypeScript, Tailwind CSS, Recharts, Web Audio API DSP, Express, and server-side Gemini AI integration (`ECHO ASSISTANT`).

## Core Capabilities

- **Audio Analysis Studio**: Drag-and-drop WAV, MP3, and FLAC uploads (plus synthesized reference PCM waveforms), full audio playback, interactive waveform & Mel spectrogram canvases, and genuine Radix-2 FFT digital signal processing (RMS energy, ZCR, Spectral Centroid, Spectral Bandwidth, 85% Spectral Rolloff, 13 MFCCs, Frequency Band distribution).
- **Sound Classification**: Transparent DSP-feature baseline classifier across 9 categories (`Engine`, `Fan`, `Pump`, `Mechanical`, `Alarm`, `Environmental`, `Human speech`, `Background noise`, `Unknown`) with optional k-NN adaptation using user-uploaded dataset samples.
- **Acoustic Anomaly Detection**: Multi-feature Z-score baseline comparison paired with robust MAD temporal frame scanning to highlight unusual time segments and severity without overclaiming physical equipment diagnoses.
- **Real-Time Audio Monitoring**: Browser Web Audio API microphone monitoring with explicit pre-permission consent, live oscilloscope, FFT frequency spectrum, dBFS level meter, short-window analysis, and optional snapshot saving.
- **Audio Comparison**: Side-by-side waveform, Mel spectrogram, MFCC, and frequency distribution comparison with cosine similarity & evidence summary.
- **Reports & Export**: Full technical inspection report with downloadable PDF export (`jsPDF`).
- **ECHO ASSISTANT**: Integrated Gemini AI assistant (`gemini-4-hydrogen` via `@google/genai` Interactions API on the server) grounded strictly in extracted DSP measurements.

## Local Development

1. Install Node.js dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables in `.env` (see `.env.example`):
   ```bash
   GEMINI_API_KEY="your_api_key"
   ```
3. Start the full-stack Express + Vite server on port 3000:
   ```bash
   npm run dev
   ```
4. Build for production:
   ```bash
   npm run build
   npm start
   ```

## Independent Python FastAPI Microservice (`/backend-fastapi`)

A standalone Python FastAPI + Librosa + Scikit-learn + PostgreSQL blueprint is included under `/backend-fastapi/` for teams deploying dedicated Python DSP workers:

```bash
cd backend-fastapi
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000
```
