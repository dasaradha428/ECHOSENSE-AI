-- ECHOSENSE AI PostgreSQL Database Schema (Production Reference)

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  email VARCHAR(180) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(80) NOT NULL DEFAULT 'Acoustic Systems Engineer',
  organization VARCHAR(120) NOT NULL DEFAULT 'ECHOSENSE Lab',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS analysis_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  file_name VARCHAR(255) NOT NULL,
  file_size_bytes BIGINT NOT NULL,
  mime_type VARCHAR(80) NOT NULL,
  source_type VARCHAR(32) NOT NULL CHECK (source_type IN ('user_upload', 'sample_reference', 'live_capture')),
  duration_sec DOUBLE PRECISION NOT NULL,
  sample_rate INTEGER NOT NULL,
  rms_dbfs DOUBLE PRECISION NOT NULL,
  spectral_centroid_hz DOUBLE PRECISION NOT NULL,
  predicted_category VARCHAR(64) NOT NULL,
  confidence DOUBLE PRECISION NOT NULL,
  anomaly_score DOUBLE PRECISION NOT NULL,
  anomaly_classification VARCHAR(24) NOT NULL,
  dsp_payload JSONB NOT NULL,
  classification_payload JSONB NOT NULL,
  anomaly_payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dataset_samples (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  file_name VARCHAR(255) NOT NULL,
  label VARCHAR(64) NOT NULL,
  source_type VARCHAR(32) NOT NULL CHECK (source_type IN ('user_uploaded', 'builtin_reference')),
  split VARCHAR(16) NOT NULL CHECK (split IN ('train', 'validation')),
  duration_sec DOUBLE PRECISION NOT NULL,
  sample_rate INTEGER NOT NULL,
  rms_dbfs DOUBLE PRECISION NOT NULL,
  quality_status VARCHAR(24) NOT NULL,
  feature_vector DOUBLE PRECISION[] NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_analysis_created_at ON analysis_records(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analysis_category ON analysis_records(predicted_category);
CREATE INDEX IF NOT EXISTS idx_dataset_label ON dataset_samples(label);
