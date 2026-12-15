import { jsPDF } from 'jspdf';
import type { AnalysisRecord } from '../types/acoustic';

export function exportAnalysisReportPdf(record: AnalysisRecord): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 42;
  const contentWidth = pageWidth - margin * 2;
  let y = 46;

  const ensurePage = (needed = 40) => {
    if (y + needed > 790) {
      doc.addPage();
      y = 46;
    }
  };

  // Header
  doc.setFillColor(10, 17, 34);
  doc.rect(0, 0, pageWidth, 88, 'F');
  doc.setTextColor(6, 182, 212);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('ECHOSENSE AI  |  ACOUSTIC INTELLIGENCE & ANOMALY REPORT', margin, 32);

  doc.setTextColor(248, 250, 252);
  doc.setFontSize(18);
  doc.text(record.fileName, margin, 56);

  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `Record ID: ${record.id}  |  Generated: ${new Date().toLocaleString()}  |  Source: ${record.sourceType}`,
    margin,
    74
  );

  y = 112;

  // Section 1: File & Audio Characteristics
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('1. File & Audio Characteristics', margin, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const metaRows = [
    ['File Name', record.fileName, 'MIME Type', record.mimeType],
    [
      'Duration',
      `${record.dsp.durationSec.toFixed(2)} sec`,
      'Sample Rate',
      `${record.dsp.sampleRate} Hz (${record.dsp.channels} ch)`,
    ],
    [
      'File Size',
      `${(record.fileSizeBytes / 1024).toFixed(1)} KB`,
      'Analyzed At',
      new Date(record.createdAt).toLocaleString(),
    ],
  ];

  for (const row of metaRows) {
    doc.setTextColor(100, 116, 139);
    doc.text(`${row[0]}:`, margin, y);
    doc.setTextColor(15, 23, 42);
    doc.text(row[1], margin + 85, y);
    doc.setTextColor(100, 116, 139);
    doc.text(`${row[2]}:`, margin + 260, y);
    doc.setTextColor(15, 23, 42);
    doc.text(row[3], margin + 345, y);
    y += 16;
  }

  y += 10;

  // Section 2: DSP Signal Measurements
  ensurePage(120);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('2. Digital Signal Processing (DSP) Measurements', margin, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const dspRows = [
    ['RMS Energy (Linear)', record.dsp.rmsMean.toFixed(5), 'RMS Level (dBFS)', `${record.dsp.rmsDbfs.toFixed(2)} dBFS`],
    ['Peak Amplitude', record.dsp.rmsPeak.toFixed(5), 'Crest Factor', record.dsp.crestFactor.toFixed(2)],
    ['Zero Crossing Rate', record.dsp.zcrMean.toFixed(4), 'Spectral Flatness', record.dsp.spectralFlatness.toFixed(4)],
    ['Spectral Centroid', `${record.dsp.spectralCentroidHz.toFixed(1)} Hz`, 'Spectral Bandwidth', `${record.dsp.spectralBandwidthHz.toFixed(1)} Hz`],
    ['Spectral Rolloff (85%)', `${record.dsp.spectralRolloffHz.toFixed(1)} Hz`, 'MFCC (1-4)', record.dsp.mfccMean.slice(0, 4).join(', ')],
  ];

  for (const row of dspRows) {
    doc.setTextColor(100, 116, 139);
    doc.text(`${row[0]}:`, margin, y);
    doc.setTextColor(15, 23, 42);
    doc.text(row[1], margin + 125, y);
    doc.setTextColor(100, 116, 139);
    doc.text(`${row[2]}:`, margin + 260, y);
    doc.setTextColor(15, 23, 42);
    doc.text(row[3], margin + 375, y);
    y += 16;
  }

  y += 10;

  // Section 3: Classification & Anomaly Detection
  ensurePage(140);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('3. Sound Classification & Anomaly Assessment', margin, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    `Predicted Category: ${record.classification.predictedCategory} (${(
      record.classification.confidence * 100
    ).toFixed(1)}% confidence)`,
    margin,
    y
  );
  y += 15;
  doc.text(
    `Alternative Candidates: ${record.classification.alternatives
      .map((a) => `${a.category} (${(a.probability * 100).toFixed(1)}%)`)
      .join(' | ')}`,
    margin,
    y
  );
  y += 15;
  doc.text(
    `Anomaly Classification: ${record.anomaly.classification}  |  Score: ${record.anomaly.anomalyScore.toFixed(
      3
    )}  |  Severity: ${record.anomaly.severity}`,
    margin,
    y
  );
  y += 18;

  if (record.anomaly.unusualSegments.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.text('Detected Unusual Acoustic Windows:', margin, y);
    y += 14;
    doc.setFont('helvetica', 'normal');
    for (const seg of record.anomaly.unusualSegments) {
      ensurePage(20);
      doc.text(
        `- ${seg.startSec.toFixed(2)}s to ${seg.endSec.toFixed(2)}s | Peak ${seg.peakDeviationSigma.toFixed(
          2
        )} sigma | ${seg.reason}`,
        margin + 10,
        y
      );
      y += 14;
    }
    y += 6;
  }

  // Section 4: Waveform Snapshot Drawing
  ensurePage(110);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('4. Waveform Amplitude Profile', margin, y);
  y += 12;

  const boxH = 72;
  doc.setFillColor(11, 17, 32);
  doc.rect(margin, y, contentWidth, boxH, 'F');
  const midY = y + boxH / 2;
  doc.setDrawColor(6, 182, 212);
  const env = record.dsp.waveformEnvelope;
  const stepX = contentWidth / Math.max(env.length, 1);
  for (let i = 0; i < env.length; i++) {
    const x = margin + i * stepX;
    const yTop = midY - Math.min(1, Math.abs(env[i].max)) * (boxH * 0.44);
    const yBot = midY + Math.min(1, Math.abs(env[i].min)) * (boxH * 0.44);
    doc.line(x, yTop, x, yBot);
  }
  y += boxH + 18;

  // Section 5: Model Limitations & Summary
  ensurePage(110);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('5. Summary & Model Limitations', margin, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const summaryLines = doc.splitTextToSize(
    `${record.anomaly.summary}${record.aiSummary ? `\n\nAI Technical Notes: ${record.aiSummary}` : ''}`,
    contentWidth
  );
  doc.text(summaryLines, margin, y);
  y += summaryLines.length * 13 + 10;

  ensurePage(60);
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(8.5);
  const disclaimerLines = doc.splitTextToSize(
    `Model: ${record.classification.modelName}. ${record.classification.modelDisclaimer} ${record.anomaly.disclaimer}`,
    contentWidth
  );
  doc.text(disclaimerLines, margin, y);

  const safeName = record.fileName.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`echosense_report_${safeName}.pdf`);
}
