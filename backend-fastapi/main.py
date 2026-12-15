"""
ECHOSENSE AI — Standalone Python FastAPI Backend Reference Service
Deployable independently with Librosa, NumPy, SciPy, Scikit-learn, and PostgreSQL.
"""

from datetime import datetime, timezone
import io
import os
from typing import List, Optional

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
import librosa
import numpy as np
from pydantic import BaseModel
from sklearn.ensemble import IsolationForest

app = FastAPI(
    title="ECHOSENSE AI Acoustic Engine",
    version="1.0.0",
    description="Python DSP & ML Acoustic Analysis Microservice",
)

allowed_origins = os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class DspPayload(BaseModel):
    duration_sec: float
    sample_rate: int
    rms_mean: float
    rms_dbfs: float
    zcr_mean: float
    spectral_centroid_hz: float
    spectral_bandwidth_hz: float
    spectral_rolloff_hz: float
    mfcc_mean: List[float]


@app.get("/health")
def health_check():
    return {"status": "operational", "service": "echosense-fastapi", "timestamp": datetime.now(timezone.utc).isoformat()}


@app.post("/api/audio/upload")
async def upload_and_extract(audio: UploadFile = File(...)):
    ext = os.path.splitext(audio.filename or "")[1].lower()
    if ext not in {".wav", ".mp3", ".flac"}:
        raise HTTPException(status_code=400, detail="Unsupported format. Allowed: WAV, MP3, FLAC.")

    raw_bytes = await audio.read()
    if len(raw_bytes) > 25 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="File exceeds 25 MB limit.")

    y, sr = librosa.load(io.BytesIO(raw_bytes), sr=None, mono=True)
    rms = float(np.mean(librosa.feature.rms(y=y)))
    zcr = float(np.mean(librosa.feature.zero_crossing_rate(y=y)))
    centroid = float(np.mean(librosa.feature.spectral_centroid(y=y, sr=sr)))
    bandwidth = float(np.mean(librosa.feature.spectral_bandwidth(y=y, sr=sr)))
    rolloff = float(np.mean(librosa.feature.spectral_rolloff(y=y, sr=sr, roll_percent=0.85)))
    mfcc = np.mean(librosa.feature.mfcc(y=y, sr=sr, n_mfcc=13), axis=1).tolist()

    return {
        "file_name": audio.filename,
        "duration_sec": round(float(librosa.get_duration(y=y, sr=sr)), 3),
        "sample_rate": int(sr),
        "rms_mean": round(rms, 5),
        "rms_dbfs": round(float(20 * np.log10(max(rms, 1e-8))), 2),
        "zcr_mean": round(zcr, 4),
        "spectral_centroid_hz": round(centroid, 1),
        "spectral_bandwidth_hz": round(bandwidth, 1),
        "spectral_rolloff_hz": round(rolloff, 1),
        "mfcc_mean": [round(float(v), 3) for v in mfcc],
    }


@app.post("/api/audio/detect-anomaly")
def detect_anomaly(payload: DspPayload, reference_matrix: Optional[List[List[float]]] = None):
    vec = np.array([[
        payload.rms_mean,
        payload.zcr_mean,
        payload.spectral_centroid_hz,
        payload.spectral_bandwidth_hz,
        payload.spectral_rolloff_hz,
    ]])

    if reference_matrix and len(reference_matrix) >= 8:
        iso = IsolationForest(contamination=0.1, random_state=42)
        iso.fit(np.array(reference_matrix))
        pred = int(iso.predict(vec)[0])
        raw_score = float(-iso.decision_function(vec)[0])
        score = min(0.99, max(0.05, 0.5 + raw_score))
        label = "Unusual" if pred == -1 else "Normal"
    else:
        score = 0.25
        label = "Normal"

    return {
        "anomaly_score": round(score, 3),
        "classification": label,
        "disclaimer": "Indicates statistical acoustic deviation only; not a definitive equipment diagnosis.",
    }
