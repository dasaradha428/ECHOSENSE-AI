import React, { useRef, useState } from 'react';
import { Loader2, Upload } from 'lucide-react';

interface AudioUploadProps {
  processingLabel: string | null;
  onFileSelected: (file: File) => void;
}

export const AudioUpload: React.FC<AudioUploadProps> = ({ processingLabel, onFileSelected }) => {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file) onFileSelected(file);
      }}
      className={`rounded-lg border-2 border-dashed p-7 flex flex-col items-center justify-center text-center transition-colors ${
        dragging
          ? 'border-[#2563EB] bg-blue-50/70'
          : 'border-[#CBD5E1] bg-white hover:border-[#3B82F6]'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".wav,.mp3,.flac,audio/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFileSelected(file);
          e.target.value = '';
        }}
      />
      <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-blue-50 border border-blue-100 text-[#2563EB]">
        {processingLabel ? <Loader2 className="h-6 w-6 animate-spin" /> : <Upload className="h-6 w-6" />}
      </div>
      <h2 className="mt-3 text-base font-semibold text-[#172033]">
        {processingLabel ?? 'Upload audio recording for acoustic analysis'}
      </h2>
      <p className="mt-1 text-xs text-[#64748B] max-w-md">
        Drag and drop WAV, MP3, or FLAC audio files (up to 25 MB). Spectral, cepstral, and anomaly features are computed directly from decoded PCM samples.
      </p>
      <button
        type="button"
        disabled={Boolean(processingLabel)}
        onClick={() => inputRef.current?.click()}
        className="mt-4 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 transition-colors cursor-pointer"
      >
        Analyze Audio File
      </button>
    </div>
  );
};
