import { jsPDF } from 'jspdf';

/**
 * Load an image (blob URL or data URL) onto a canvas and return a resized JPEG data URL + dimensions.
 */
export const loadImageForPDF = (src, maxDim = 800, quality = 0.85) => {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }

    let objectUrl = null;
    const resolvedSrc = typeof src === 'string'
      ? src
      : (objectUrl = URL.createObjectURL(src));

    const cleanup = () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };

    const img = new Image();
    img.onload = () => {
      try {
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        cleanup();
        resolve({
          dataUrl,
          width: w,
          height: h
        });
      } catch (err) {
        console.error('Failed to process mucus image for PDF:', err);
        cleanup();
        resolve(null);
      }
    };
    img.onerror = () => {
      cleanup();
      resolve(null);
    };
    img.src = resolvedSrc;
  });
};

/**
 * Generate a formatted S.A.F.E. assessment PDF document.
 * Supports both live RiskAssessmentModal data and saved HistoryScanModal entries (including legacy entries).
 */
export const generateAssessmentPDF = async ({
  dateStr,
  timeStr,
  classification,
  finalScore,
  maxScore,
  scores,
  mucusColorLabel,
  mucusImageSrc,
  symptomResponses,
  lifestyleResponses,
  environmentalResponses
}) => {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 20;
  const contentWidth = pageWidth - margin * 2;
  let y = 20;

  const addText = (text, size = 10, style = 'normal', color = [30, 41, 59]) => {
    doc.setFontSize(size);
    doc.setFont('helvetica', style);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(text, contentWidth);
    if (y + lines.length * size * 0.5 > 275) {
      doc.addPage();
      y = 20;
    }
    doc.text(lines, margin, y);
    y += lines.length * size * 0.45 + 2;
  };

  const addLine = () => {
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y, pageWidth - margin, y);
    y += 6;
  };

  // ── Header ──
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 0, pageWidth, 40, 'F');
  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(255, 255, 255);
  doc.text('S.A.F.E.', margin, 18);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.text('Sinus Assessment & Prevention Ecosystem', margin, 26);
  doc.setFontSize(9);
  doc.text(`Report generated: ${dateStr} at ${timeStr}`, margin, 34);
  y = 52;

  // ── Classification Banner ──
  const labelText = classification || 'ASSESSED';
  const isHighRisk = labelText === 'SINUS' || labelText === 'High Risk' || labelText === 'High';
  doc.setFillColor(isHighRisk ? 254 : 240, isHighRisk ? 226 : 253, isHighRisk ? 226 : 244);
  doc.roundedRect(margin, y - 6, contentWidth, 28, 3, 3, 'F');
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('CLASSIFICATION', margin + 8, y + 2);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(isHighRisk ? 239 : 34, isHighRisk ? 68 : 197, isHighRisk ? 68 : 94);
  doc.text(labelText, margin + 8, y + 14);
  if (maxScore && finalScore !== undefined) {
    doc.setFontSize(12);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 41, 59);
    doc.text(`Final Score: ${finalScore} / ${maxScore}`, pageWidth - margin - 8, y + 10, { align: 'right' });
  }
  y += 32;

  // ── Score Breakdown ──
  addText('Score Breakdown', 14, 'bold', [37, 99, 235]);
  y += 2;

  const isPointBased = Boolean(maxScore);
  const breakdownItems = [
    { label: 'Clinical Symptoms', score: scores.symptoms ?? 0, max: isPointBased ? 150 : 100 },
    { label: 'Lifestyle Factors', score: scores.lifestyle ?? 0, max: isPointBased ? 15 : 100 },
    { label: 'Environmental Factors', score: scores.environmental ?? 0, max: isPointBased ? 28 : 100 }
  ];

  if (scores.mucus !== undefined) {
    const mucusTitle = mucusColorLabel ? `Mucus Color (${mucusColorLabel})` : 'Mucus Color Scan';
    breakdownItems.push({ label: mucusTitle, score: scores.mucus, max: isPointBased ? 2 : 100 });
  }

  breakdownItems.forEach(({ label, score, max }) => {
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(label, margin, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(30, 41, 59);
    doc.text(isPointBased ? `${score} / ${max}` : `${score}%`, pageWidth - margin, y, { align: 'right' });

    y += 4;
    const barWidth = contentWidth;
    const barHeight = 5;
    const fillPercent = Math.min(score / max, 1);
    doc.setFillColor(226, 232, 240);
    doc.roundedRect(margin, y, barWidth, barHeight, 2, 2, 'F');
    if (fillPercent > 0) {
      doc.setFillColor(37, 99, 235);
      doc.roundedRect(margin, y, barWidth * fillPercent, barHeight, 2, 2, 'F');
    }
    y += 10;
  });

  y += 4;
  addLine();

  // ── Uploaded Mucus Photo ──
  if (mucusImageSrc) {
    const imgInfo = await loadImageForPDF(mucusImageSrc);
    if (imgInfo) {
      const maxPdfW = 70;
      const maxPdfH = 55;
      const scale = Math.min(maxPdfW / imgInfo.width, maxPdfH / imgInfo.height);
      const drawW = imgInfo.width * scale;
      const drawH = imgInfo.height * scale;

      if (y + drawH + 24 > 275) {
        doc.addPage();
        y = 20;
      }

      addText('Uploaded Mucus Photo', 14, 'bold', [37, 99, 235]);
      if (mucusColorLabel) {
        addText(`Detected Color: ${mucusColorLabel}`, 10, 'normal', [71, 85, 105]);
      }
      y += 2;
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(margin - 1, y - 1, drawW + 2, drawH + 2, 2, 2, 'S');
      doc.addImage(imgInfo.dataUrl, 'JPEG', margin, y, drawW, drawH);
      y += drawH + 8;
      addLine();
    }
  }

  // ── Detailed Question Responses (if available) ──
  if (symptomResponses?.length) {
    addText('Symptom Responses', 14, 'bold', [37, 99, 235]);
    y += 1;
    symptomResponses.forEach(({ label, answer }) => {
      addText(`•  ${label}:  ${answer || 'Not answered'}`, 9.5, 'normal', [51, 65, 85]);
    });
    y += 4;
    addLine();
  }

  if (lifestyleResponses?.length) {
    addText('Lifestyle Responses', 14, 'bold', [37, 99, 235]);
    y += 1;
    lifestyleResponses.forEach(({ label, answer }) => {
      addText(`•  ${label}:  ${answer || 'Not answered'}`, 9.5, 'normal', [51, 65, 85]);
    });
    y += 4;
    addLine();
  }

  if (environmentalResponses?.length) {
    addText('Environmental Responses', 14, 'bold', [37, 99, 235]);
    y += 1;
    environmentalResponses.forEach(({ label, answer }) => {
      addText(`•  ${label}:  ${answer || 'Not answered'}`, 9.5, 'normal', [51, 65, 85]);
    });
    y += 8;
    addLine();
  }

  // ── Disclaimer ──
  addText('Disclaimer', 11, 'bold', [100, 116, 139]);
  addText(
    'This result is generated by S.A.F.E. (Sinus Assessment & Prevention Ecosystem) for screening purposes only. ' +
    'It is not a medical diagnosis. Please consult an ENT specialist or qualified physician for professional medical advice.',
    8.5, 'italic', [148, 163, 184]
  );

  return doc;
};

