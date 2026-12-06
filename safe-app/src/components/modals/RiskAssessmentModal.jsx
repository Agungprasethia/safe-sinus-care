import React, { useState, useRef, useCallback, useEffect } from 'react';
import { ChevronRight, ChevronLeft, CheckCircle2, Download, RefreshCcw, Save, Camera, Upload, Droplet, X, AlertTriangle, Info, Search, RefreshCw, Mail, MessageCircle, Check } from 'lucide-react';
import './RiskAssessmentModal.css';
import { analyzeMucusColorImage, MUCUS_COLORS } from './MucusLogic';
import { jsPDF } from 'jspdf';
import { sendAssessmentEmail, sendAssessmentWhatsApp } from './emailHelper';



const SYMPTOMS = [
  "Nasal obstruction or congestion",
  "Thick or discolored nasal discharge",
  "Facial pain",
  "Pressure or fullness in your face",
  "Reduced sense of smell",
  "Nasal discharge at the back of your throat",
  "Cough",
  "Pain or pressure in your ears",
  "Dental pain",
  "Bad breath",
  "Fatigue",
  "Fever",
  "Swelling or tenderness around your cheeks or eyes",
  "Difficulty breathing through your nose"
];

const LIFESTYLE_QUESTIONS = [
  {
    question: "Sleep Duration",
    options: ["7–9 hours", "6–7 hours", "Less than 6 hours", "Irregular sleep schedule"]
  },
  {
    question: "Stress Frequency",
    options: ["Never", "Rarely", "Sometimes", "Often", "Almost every day"]
  },
  {
    question: "Physical Activity",
    options: ["Every day", "3–5 times/week", "1–2 times/week", "Rarely", "Never"]
  },
  {
    question: "Swimming Frequency",
    options: ["Never", "Rarely", "1–2 times/month", "1–2 times/week", "3+ times/week"]
  },
  {
    question: "Nasal Spray Usage",
    options: ["Never", "Occasionally", "Several times/month", "Several times/week", "Almost every day"]
  }
];

const ENVIRONMENTAL = [
  "Sudden weather changes",
  "Dry or highly humid environments",
  "Outdoor air pollution",
  "Smoke exposure",
  "Increased pollen exposure",
  "Damp environments after flooding",
  "Poor indoor air quality"
];

const RiskAssessmentModal = () => {
  const [step, setStep] = useState(1);

  const [answers, setAnswers] = useState({
    symptoms: {},
    lifestyle: {},
    environmental: {},
    mucusColor: null,
    mucusImage: null,
    mucusPreview: null,
    mucusResult: null,
    mucusSkipped: false
  });
  const [isScanningMucus, setIsScanningMucus] = useState(false);
  const [mucusScanError, setMucusScanError] = useState(null);
  const [stepWarning, setStepWarning] = useState(null);
  const [isSendingEmail, setIsSendingEmail] = useState(false);

  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const contentRef = useRef(null);

  // Scroll to top of modal container & content area whenever step changes
  useEffect(() => {
    const scrollToTop = () => {
      if (contentRef.current) {
        contentRef.current.scrollTop = 0;
        const modalContainer = contentRef.current.closest('.modal-container');
        if (modalContainer) {
          modalContainer.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }
    };
    requestAnimationFrame(scrollToTop);
    setStepWarning(null);
  }, [step]);

  // Auto-dismiss warning after 4 seconds
  useEffect(() => {
    if (stepWarning) {
      const timer = setTimeout(() => setStepWarning(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [stepWarning]);

  const handleNext = (nextStep, isComplete, totalQ, answeredQ) => {
    if (!isComplete) {
      const remaining = totalQ - answeredQ;
      setStepWarning(`Please answer all questions before proceeding. You have ${remaining} unanswered question${remaining > 1 ? 's' : ''}.`);
      return;
    }
    setStep(nextStep);
  };

  const STEPS = ["Symptoms", "Lifestyle", "Environment", "Mucus Scan", "Results"];
  const totalAnswered = Object.keys(answers.symptoms).length + Object.keys(answers.lifestyle).length + Object.keys(answers.environmental).length + ((answers.mucusResult || answers.mucusSkipped) ? 1 : 0);
  const totalQuestions = SYMPTOMS.length + LIFESTYLE_QUESTIONS.length + ENVIRONMENTAL.length + 1;
  const progressPercentage = (totalAnswered / totalQuestions) * 100;

  const getStepMeta = (index) => {
    switch (index) {
      case 0: {
        const count = Object.keys(answers.symptoms).length;
        return {
          subLabel: `${count}/${SYMPTOMS.length} answered`,
          fillPercent: (count / SYMPTOMS.length) * 100
        };
      }
      case 1: {
        const count = Object.keys(answers.lifestyle).length;
        return {
          subLabel: `${count}/${LIFESTYLE_QUESTIONS.length} answered`,
          fillPercent: (count / LIFESTYLE_QUESTIONS.length) * 100
        };
      }
      case 2: {
        const count = Object.keys(answers.environmental).length;
        return {
          subLabel: `${count}/${ENVIRONMENTAL.length} answered`,
          fillPercent: (count / ENVIRONMENTAL.length) * 100
        };
      }
      case 3: {
        const done = Boolean(answers.mucusResult || answers.mucusSkipped);
        const partial = Boolean(answers.mucusImage || answers.mucusColor);
        return {
          subLabel: answers.mucusResult ? 'Scanned' : answers.mucusSkipped ? 'Skipped' : 'Optional scan',
          fillPercent: done ? 100 : partial ? 50 : 0
        };
      }
      case 4:
      default:
        return {
          subLabel: step === 5 ? 'Report ready' : 'Final report',
          fillPercent: step === 5 ? 100 : 0
        };
    }
  };

  const isStep1Complete = Object.keys(answers.symptoms).length === SYMPTOMS.length;
  const isStep2Complete = Object.keys(answers.lifestyle).length === LIFESTYLE_QUESTIONS.length;
  const isStep3Complete = Object.keys(answers.environmental).length === ENVIRONMENTAL.length;

  const handleSelectSymptom = (index, answer) => {
    setAnswers(prev => ({ ...prev, symptoms: { ...prev.symptoms, [index]: answer } }));
  };

  const handleSelectLifestyle = (index, answer) => {
    setAnswers(prev => ({ ...prev, lifestyle: { ...prev.lifestyle, [index]: answer } }));
  };

  const handleSelectEnv = (index, answer) => {
    setAnswers(prev => ({ ...prev, environmental: { ...prev.environmental, [index]: answer } }));
  };

  const SYMPTOM_BASE = { "Never": 0, "Sometimes": 1, "Often": 2, "Very Often": 3 };
  const ENV_BASE = { "Never": 0, "Rarely": 1, "Sometimes": 2, "Often": 3, "Almost every day": 4 };
  const MUCUS_POINT_MAP = {
    'clear': 0, 'white': 0.5, 'yellow': 1,
    'green': 2, 'brown': 1, 'black': 1
  };

  const calcSymptomsPoints = () => {
    let total = 0;
    Object.entries(answers.symptoms).forEach(([idx, val]) => {
      const base = SYMPTOM_BASE[val] || 0;
      const i = parseInt(idx);
      const weight = i <= 7 ? 4 : 3; // S1-S8 (idx 0-7) = ×4, S9-S14 (idx 8-13) = ×3
      total += base * weight;
    });
    return total;
  };

  const calcLifestylePoints = () => {
    const L_MAP = [
      {"7–9 hours":0, "6–7 hours":1, "Less than 6 hours":2, "Irregular sleep schedule":2},
      {"Never":0, "Rarely":1, "Sometimes":2, "Often":3, "Almost every day":4},
      {"Every day":0, "3–5 times/week":0, "1–2 times/week":1, "Rarely":2, "Never":2},
      {"Never":0, "Rarely":1, "1–2 times/month":1, "1–2 times/week":2, "3+ times/week":3},
      {"Never":0, "Occasionally":1, "Several times/month":2, "Several times/week":3, "Almost every day":4}
    ];
    let total = 0;
    Object.entries(answers.lifestyle).forEach(([idx, val]) => {
      total += L_MAP[parseInt(idx)]?.[val] ?? 0;
    });
    return total;
  };

  const calcEnvPoints = () => {
    let total = 0;
    Object.values(answers.environmental).forEach(v => {
      total += ENV_BASE[v] || 0;
    });
    return total;
  };

  const calcMucusPoints = () => {
    if (!answers.mucusResult) return 0;
    const colorId = answers.mucusResult.isGreyZone && answers.mucusColor
      ? answers.mucusColor.id
      : answers.mucusResult.detectedColor.id;
    return MUCUS_POINT_MAP[colorId] ?? 0;
  };

  const calcFinalScore = () => {
    return calcSymptomsPoints() + calcLifestylePoints() + calcEnvPoints() + calcMucusPoints();
  };

  const getClassification = () => {
    return calcFinalScore() >= 114 ? "SINUS" : "NON-SINUS";
  };

  const getClassificationColor = () => {
    return calcFinalScore() >= 114 ? 'var(--danger)' : 'var(--success)';
  };

  const saveAssessment = () => {
    const finalScore = calcFinalScore();
    const classification = getClassification();
    const now = new Date();
    let finalMucusLabel = answers.mucusSkipped ? 'Skipped by user' : null;
    if (answers.mucusResult) {
      finalMucusLabel = answers.mucusResult.isGreyZone && answers.mucusColor 
        ? answers.mucusColor.label 
        : answers.mucusResult.detectedColor.label;
    }
    
    const newEntry = {
      id: Date.now(),
      date: now.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
      time: now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      classification: classification,
      finalScore: finalScore,
      maxScore: 195,
      scores: {
        symptoms: calcSymptomsPoints(),
        lifestyle: calcLifestylePoints(),
        environmental: calcEnvPoints(),
        mucus: calcMucusPoints()
      },
      mucusColorLabel: finalMucusLabel
    };

    const existingHistory = JSON.parse(localStorage.getItem('sinus_assessment_history') || '[]');
    const updatedHistory = [newEntry, ...existingHistory];
    localStorage.setItem('sinus_assessment_history', JSON.stringify(updatedHistory));

    alert('Assessment saved successfully! You can view it in the History Scan section.');
  };

  const loadImageForPDF = (src) => {
    return new Promise((resolve) => {
      if (!src) {
        resolve(null);
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 800;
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
          resolve({
            dataUrl: canvas.toDataURL('image/jpeg', 0.85),
            width: w,
            height: h
          });
        } catch (err) {
          console.error('Failed to process mucus image for PDF:', err);
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
  };

  const generatePDF = async () => {
    const sScore = calcSymptomsPoints();
    const lScore = calcLifestylePoints();
    const eScore = calcEnvPoints();
    const mScore = calcMucusPoints();
    const finalScore = calcFinalScore();
    const classification = getClassification();
    const now = new Date();
    const dateStr = now.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 20;
    const contentWidth = pageWidth - margin * 2;
    let y = 20;

    // Helper: add text and auto-advance Y, with page-break support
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
    const isSinus = classification === 'SINUS';
    doc.setFillColor(isSinus ? 254 : 240, isSinus ? 226 : 253, isSinus ? 226 : 244);
    doc.roundedRect(margin, y - 6, contentWidth, 28, 3, 3, 'F');
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text('CLASSIFICATION', margin + 8, y + 2);
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(isSinus ? 239 : 34, isSinus ? 68 : 197, isSinus ? 68 : 94);
    doc.text(classification, margin + 8, y + 14);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 41, 59);
    doc.text(`Final Score: ${finalScore} / 195`, pageWidth - margin - 8, y + 10, { align: 'right' });
    y += 32;

    // ── Score Breakdown ──
    addText('Score Breakdown', 14, 'bold', [37, 99, 235]);
    y += 2;

    const scores = [
      { label: 'Clinical Symptoms', score: sScore, max: 150 },
      { label: 'Lifestyle Factors', score: lScore, max: 15 },
      { label: 'Environmental Factors', score: eScore, max: 28 }
    ];
    if (answers.mucusResult) {
      const finalMucusLabel = answers.mucusResult.isGreyZone && answers.mucusColor
        ? answers.mucusColor.label
        : answers.mucusResult.detectedColor.label;
      scores.push({ label: `Mucus Color (${finalMucusLabel})`, score: mScore, max: 2 });
    } else if (answers.mucusSkipped) {
      scores.push({ label: 'Mucus Color (Skipped)', score: 0, max: 2 });
    }

    scores.forEach(({ label, score, max }) => {
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(label, margin, y);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(30, 41, 59);
      doc.text(`${score} / ${max}`, pageWidth - margin, y, { align: 'right' });

      // Progress bar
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
    if (answers.mucusPreview) {
      const imgInfo = await loadImageForPDF(answers.mucusPreview);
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
        if (answers.mucusResult) {
          const detectedLabel = answers.mucusResult.isGreyZone && answers.mucusColor
            ? answers.mucusColor.label
            : answers.mucusResult.detectedColor.label;
          addText(`Detected Color: ${detectedLabel}`, 10, 'normal', [71, 85, 105]);
        }
        y += 2;
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(margin - 1, y - 1, drawW + 2, drawH + 2, 2, 2, 'S');
        doc.addImage(imgInfo.dataUrl, 'JPEG', margin, y, drawW, drawH);
        y += drawH + 8;
        addLine();
      }
    }

    // ── Symptom Answers ──
    addText('Symptom Responses', 14, 'bold', [37, 99, 235]);
    y += 1;
    SYMPTOMS.forEach((s, i) => {
      const answer = answers.symptoms[i] || 'Not answered';
      addText(`•  ${s}:  ${answer}`, 9.5, 'normal', [51, 65, 85]);
    });

    y += 4;
    addLine();

    // ── Lifestyle Answers ──
    addText('Lifestyle Responses', 14, 'bold', [37, 99, 235]);
    y += 1;
    LIFESTYLE_QUESTIONS.forEach((q, i) => {
      const answer = answers.lifestyle[i] || 'Not answered';
      addText(`•  ${q.question}:  ${answer}`, 9.5, 'normal', [51, 65, 85]);
    });

    y += 4;
    addLine();

    // ── Environmental Answers ──
    addText('Environmental Responses', 14, 'bold', [37, 99, 235]);
    y += 1;
    ENVIRONMENTAL.forEach((e, i) => {
      const answer = answers.environmental[i] || 'Not answered';
      addText(`•  ${e}:  ${answer}`, 9.5, 'normal', [51, 65, 85]);
    });

    y += 8;
    addLine();

    // ── Disclaimer ──
    addText('Disclaimer', 11, 'bold', [100, 116, 139]);
    addText(
      'This result is generated by S.A.F.E. (Sinus Assessment & Prevention Ecosystem) for screening purposes only. ' +
      'It is not a medical diagnosis. Please consult an ENT specialist or qualified physician for professional medical advice.',
      8.5, 'italic', [148, 163, 184]
    );

    return { doc, now };
  };

  const downloadResult = async () => {
    const { doc, now } = await generatePDF();
    doc.save(`SAFE_Assessment_${now.toISOString().slice(0, 10)}.pdf`);
  };

  const handleSendWhatsApp = () => {
    const finalScore = calcFinalScore();
    const classification = getClassification();
    const now = new Date();
    let finalMucusLabel = answers.mucusSkipped ? 'Skipped by user' : null;
    if (answers.mucusResult) {
      finalMucusLabel = answers.mucusResult.isGreyZone && answers.mucusColor 
        ? answers.mucusColor.label 
        : answers.mucusResult.detectedColor.label;
    }
    
    const payload = {
      date: now.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
      time: now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      classification: classification,
      finalScore: finalScore,
      maxScore: 195,
      scores: {
        symptoms: calcSymptomsPoints(),
        lifestyle: calcLifestylePoints(),
        environmental: calcEnvPoints(),
        mucus: calcMucusPoints()
      },
      mucusColorLabel: finalMucusLabel,
      symptoms: answers.symptoms,
      lifestyle: answers.lifestyle,
      environmental: answers.environmental,
      symptomsList: SYMPTOMS,
      lifestyleQuestions: LIFESTYLE_QUESTIONS,
      environmentalList: ENVIRONMENTAL
    };

    sendAssessmentWhatsApp(payload);
  };

  const handleSendEmail = async () => {
    setIsSendingEmail(true);
    try {
      const finalScore = calcFinalScore();
      const classification = getClassification();
      const now = new Date();
      let finalMucusLabel = answers.mucusSkipped ? 'Skipped by user' : null;
      if (answers.mucusResult) {
        finalMucusLabel = answers.mucusResult.isGreyZone && answers.mucusColor 
          ? answers.mucusColor.label 
          : answers.mucusResult.detectedColor.label;
      }
      
      const payload = {
        date: now.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
        time: now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        classification: classification,
        finalScore: finalScore,
        maxScore: 195,
        scores: {
          symptoms: calcSymptomsPoints(),
          lifestyle: calcLifestylePoints(),
          environmental: calcEnvPoints(),
          mucus: calcMucusPoints()
        },
        mucusColorLabel: finalMucusLabel,
        symptoms: answers.symptoms,
        lifestyle: answers.lifestyle,
        environmental: answers.environmental,
        symptomsList: SYMPTOMS,
        lifestyleQuestions: LIFESTYLE_QUESTIONS,
        environmentalList: ENVIRONMENTAL,
        symptomAnswers: SYMPTOMS.map((s, i) => `${s}: ${answers.symptoms[i] || 'N/A'}`).join('\n'),
        lifestyleAnswers: LIFESTYLE_QUESTIONS.map((q, i) => `${q.question}: ${answers.lifestyle[i] || 'N/A'}`).join('\n'),
        environmentalAnswers: ENVIRONMENTAL.map((e, i) => `${e}: ${answers.environmental[i] || 'N/A'}`).join('\n')
      };

      const res = await sendAssessmentEmail(payload);
      if (res && res.fallback) {
        // Mail client opened
      } else {
        alert('Assessment result sent successfully to jesselynidelia67@gmail.com!');
      }
    } catch (err) {
      console.error(err);
      alert('Failed to send email. Please check your connection or download the PDF.');
    } finally {
      setIsSendingEmail(false);
    }
  };

  const resetAssessment = () => {
    setStep(1);
    setAnswers({ 
      symptoms: {}, 
      lifestyle: {}, 
      environmental: {},
      mucusColor: null,
      mucusImage: null,
      mucusPreview: null,
      mucusResult: null,
      mucusSkipped: false
    });
  };

  const handleSkipMucus = () => {
    setAnswers(prev => ({
      ...prev,
      mucusColor: null,
      mucusImage: null,
      mucusPreview: null,
      mucusResult: null,
      mucusSkipped: true
    }));
    setMucusScanError(null);
    setStepWarning(null);
    setStep(5);
  };

  const symptomsScore = calcSymptomsPoints();
  const lifestyleScore = calcLifestylePoints();
  const envScore = calcEnvPoints();
  const mucusScore = calcMucusPoints();
  const finalScore = calcFinalScore();
  const classification = getClassification();

  const handleMucusUpload = (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setMucusScanError('Please upload a valid image file (JPG, PNG, etc.).');
      return;
    }
    setAnswers(prev => ({ 
      ...prev, 
      mucusImage: file,
      mucusPreview: URL.createObjectURL(file),
      mucusResult: null
    }));
    setMucusScanError(null);
  };

  const handleScanMucus = async () => {
    if (!answers.mucusColor || !answers.mucusImage) {
      setMucusScanError('Please select color and upload image first.');
      return;
    }
    setMucusScanError(null);
    setIsScanningMucus(true);
    
    try {
      const result = await analyzeMucusColorImage(answers.mucusImage, answers.mucusColor, { symptoms: answers.symptoms });
      setAnswers(prev => ({ ...prev, mucusResult: result, mucusSkipped: false }));
    } catch (err) {
      setMucusScanError(err.message || 'Scan failed.');
    } finally {
      setIsScanningMucus(false);
    }
  };

  return (
    <div className="risk-modal">
      {/* Sidebar + Content Layout */}
      <div className="risk-body">
        {/* Combined Progress + Vertical Phase Stepper */}
        <div className="risk-sidebar">
          <div className="sidebar-progress-header">
            <div className="sidebar-progress-meta">
              <span className="sidebar-phase-badge">Phase {step} of {STEPS.length}</span>
              <span className="sidebar-progress-percent">{Math.round(progressPercentage)}% Complete</span>
            </div>
            <div className="progress-container sidebar-progress-bar">
              <div className="progress-bar" style={{ width: `${progressPercentage}%` }}></div>
            </div>
          </div>

          <div className="steps-indicator">
            {STEPS.map((s, i) => {
              const isCompleted = i + 1 < step;
              const isCurrent = step === i + 1;
              const isLocked = i + 1 > step;
              const { subLabel, fillPercent } = getStepMeta(i);

              return (
                <div
                  key={i}
                  className={`step-item ${isCompleted ? 'completed' : ''} ${isCurrent ? 'current' : ''} ${isLocked ? 'locked' : ''}`}
                  onClick={() => { if (i + 1 <= step) setStep(i + 1); }}
                >
                  <div className="step-track-col">
                    <div className="step-number">
                      {isCompleted ? <Check size={14} strokeWidth={3} /> : i + 1}
                    </div>
                    {i < STEPS.length - 1 && (
                      <div className="step-connector" aria-hidden="true">
                        <div
                          className={`step-connector-fill ${isCompleted ? 'done' : ''}`}
                          style={{ height: isCompleted ? '100%' : isCurrent ? `${fillPercent}%` : '0%' }}
                        />
                      </div>
                    )}
                  </div>
                  <div className="step-text-col">
                    <div className="step-label">{s}</div>
                    <div className="step-sublabel">{subLabel}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Main Content */}
        <div className="risk-content" ref={contentRef}>
        {step === 1 && (
          <div className="question-slide animate-slide-in">
            <h2 className="slide-title">Symptom Assessment</h2>
            <p className="slide-subtitle">Please select how often you experience each symptom.</p>
            
            <div className="questions-list">
              {SYMPTOMS.map((symptom, index) => (
                <div key={index} className="question-card card">
                  <span className="question-number">Question {index + 1} of {SYMPTOMS.length}</span>
                  <h3>{symptom}</h3>
                  <div className="options-grid">
                    {["Very Often", "Often", "Sometimes", "Never"].map(opt => (
                      <div 
                        key={opt} 
                        className={`selectable-card ${answers.symptoms[index] === opt ? 'selected' : ''}`}
                        onClick={() => handleSelectSymptom(index, opt)}
                      >
                        {opt}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="slide-actions slide-actions-right">
              <button 
                className="btn btn-primary" 
                onClick={() => handleNext(2, isStep1Complete, SYMPTOMS.length, Object.keys(answers.symptoms).length)}
              >
                Next <ChevronRight size={20} />
              </button>
            </div>

            {stepWarning && (
              <div className="step-warning-banner">
                <AlertTriangle size={18} />
                <span>{stepWarning}</span>
                <button className="step-warning-close" onClick={() => setStepWarning(null)}>
                  <X size={16} />
                </button>
              </div>
            )}

            <div className="slide-footer text-light">
              <p>"This result is for screening purposes only and is not a medical diagnosis."</p>
              <p>Source: NCBI - Sinusitis Clinical Guideline, NHS - Sinusitis Overview</p>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="question-slide animate-slide-in">
            <h2 className="slide-title">Lifestyle Factors</h2>
            
            <div className="questions-list">
              {LIFESTYLE_QUESTIONS.map((q, index) => (
                <div key={index} className="question-card card">
                  <span className="question-number">Question {index + 1} of {LIFESTYLE_QUESTIONS.length}</span>
                  <h3>{q.question}</h3>
                  <div className="options-grid">
                    {q.options.map(opt => (
                      <div 
                        key={opt} 
                        className={`selectable-card ${answers.lifestyle[index] === opt ? 'selected' : ''}`}
                        onClick={() => handleSelectLifestyle(index, opt)}
                      >
                        {opt}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="slide-actions">
              <button className="btn btn-outline" onClick={() => setStep(1)}>
                <ChevronLeft size={20} /> Previous
              </button>
              <button 
                className="btn btn-primary" 
                onClick={() => handleNext(3, isStep2Complete, LIFESTYLE_QUESTIONS.length, Object.keys(answers.lifestyle).length)}
              >
                Next <ChevronRight size={20} />
              </button>
            </div>

            {stepWarning && (
              <div className="step-warning-banner">
                <AlertTriangle size={18} />
                <span>{stepWarning}</span>
                <button className="step-warning-close" onClick={() => setStepWarning(null)}>
                  <X size={16} />
                </button>
              </div>
            )}
            
            <div className="slide-footer text-light">
              <p>"This result is for screening purposes only and is not a medical diagnosis."</p>
              <p>Source: Max Healthcare, Sinus Infection: Causes, Lifestyle Factors & Prevention Tips (2026)</p>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="question-slide animate-slide-in">
            <h2 className="slide-title">Environmental Factors</h2>
            
            <div className="questions-list">
              {ENVIRONMENTAL.map((env, index) => (
                <div key={index} className="question-card card">
                  <span className="question-number">Question {index + 1} of {ENVIRONMENTAL.length}</span>
                  <h3>{env}</h3>
                  <div className="options-grid">
                    {["Never", "Rarely", "Sometimes", "Often", "Almost every day"].map(opt => (
                      <div 
                        key={opt} 
                        className={`selectable-card ${answers.environmental[index] === opt ? 'selected' : ''}`}
                        onClick={() => handleSelectEnv(index, opt)}
                      >
                        {opt}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="slide-actions">
              <button className="btn btn-outline" onClick={() => setStep(2)}>
                <ChevronLeft size={20} /> Previous
              </button>
              <button 
                className="btn btn-primary" 
                onClick={() => handleNext(4, isStep3Complete, ENVIRONMENTAL.length, Object.keys(answers.environmental).length)}
              >
                Next <ChevronRight size={20} />
              </button>
            </div>

            {stepWarning && (
              <div className="step-warning-banner">
                <AlertTriangle size={18} />
                <span>{stepWarning}</span>
                <button className="step-warning-close" onClick={() => setStepWarning(null)}>
                  <X size={16} />
                </button>
              </div>
            )}
            
            <div className="slide-footer text-light">
              <p>"This result is for screening purposes only and is not a medical diagnosis."</p>
              <p>Source: University Hospitals (2024), Del Rey MD</p>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="question-slide animate-slide-in">
            <h2 className="slide-title">Mucus Color Scan</h2>
            <p className="slide-subtitle">Add your mucus color analysis to improve risk assessment accuracy.</p>
            
            {mucusScanError && (
              <div className="ms-error-banner" style={{margin: '0 0 1rem 0'}}>
                <AlertTriangle size={18} />
                <p>{mucusScanError}</p>
                <button className="ms-error-close" onClick={() => setMucusScanError(null)}>
                  <X size={16} />
                </button>
              </div>
            )}

            <div className="card" style={{padding: '1.5rem', marginBottom: '1.5rem'}}>
              <h3>1. Select Mucus Color</h3>
              <div className="options-grid" style={{marginTop: '1rem', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))'}}>
                {MUCUS_COLORS.map(mc => (
                  <div 
                    key={mc.id}
                    className={`selectable-card ${answers.mucusColor?.id === mc.id ? 'selected' : ''}`}
                    onClick={() => setAnswers(prev => ({...prev, mucusColor: mc, mucusResult: null}))}
                    style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem', padding: '1rem'}}
                  >
                    <span style={{
                      width: '32px', height: '32px', borderRadius: '50%', backgroundColor: mc.color, 
                      border: mc.id === 'clear' ? '1px solid #cbd5e1' : 'none'
                    }} />
                    <span style={{fontSize: '0.9rem', textAlign: 'center'}}>{mc.label}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mucus-clarity-notice">
              <Info size={18} />
              <span>Pay attention to the lighting and image clarity</span>
            </div>

            <div className="card" style={{padding: '1.5rem', marginBottom: '1.5rem'}}>
              <h3>2. Upload Mucus Photo</h3>
              
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => handleMucusUpload(e.target.files[0])}
                style={{display:'none'}}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => handleMucusUpload(e.target.files[0])}
                style={{display:'none'}}
              />

              {!answers.mucusPreview ? (
                <div style={{marginTop: '1rem', display: 'flex', gap: '1rem', justifyContent: 'center'}}>
                  <button className="btn btn-primary" onClick={() => fileInputRef.current?.click()}>
                    <Upload size={18} /> Choose File
                  </button>
                  <button className="btn btn-secondary" onClick={() => cameraInputRef.current?.click()}>
                    <Camera size={18} /> Take Photo
                  </button>
                </div>
              ) : (
                <div style={{marginTop: '1rem', textAlign: 'center'}}>
                  <img src={answers.mucusPreview} alt="Mucus sample" style={{maxWidth: '100%', maxHeight: '200px', borderRadius: '8px'}} />
                  <div style={{marginTop: '1rem'}}>
                    <button className="btn btn-outline" onClick={() => setAnswers(prev => ({...prev, mucusPreview: null, mucusImage: null, mucusResult: null}))}>
                      <RefreshCw size={16} /> Change Photo
                    </button>
                  </div>
                </div>
              )}
            </div>

            {answers.mucusResult ? (
               <div className="card" style={{padding: '1.5rem', marginBottom: '1.5rem', backgroundColor: 'var(--card-hover)'}}>
                 <h3 style={{display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--success)'}}>
                   <CheckCircle2 size={20} /> Scan Complete
                 </h3>
                 <p style={{marginTop: '0.5rem'}}>Detected Color: <strong>{answers.mucusResult.detectedColor.label}</strong></p>
                 <p style={{fontSize: '0.9rem', color: 'var(--text-light)', marginTop: '0.25rem'}}>{answers.mucusResult.detectedColor.description}</p>
               </div>
            ) : (
              <div style={{display: 'flex', justifyContent: 'center', marginBottom: '1.5rem'}}>
                <button 
                  className={`btn btn-primary btn-lg ${(!answers.mucusColor || !answers.mucusImage || isScanningMucus) ? 'disabled' : ''}`}
                  onClick={handleScanMucus}
                  disabled={!answers.mucusColor || !answers.mucusImage || isScanningMucus}
                  style={{width: '100%', maxWidth: '300px'}}
                >
                  {isScanningMucus ? 'Analyzing...' : <><Search size={20} /> Scan Mucus Color</>}
                </button>
              </div>
            )}

            {!answers.mucusResult && (
              <div className="skip-mucus-wrapper">
                <button
                  type="button"
                  className="btn btn-outline skip-mucus-btn"
                  onClick={handleSkipMucus}
                >
                  Continue Without Mucus Color Scan <ChevronRight size={18} />
                </button>
              </div>
            )}

            <div className="slide-actions">
              <button className="btn btn-outline" onClick={() => setStep(3)}>
                <ChevronLeft size={20} /> Previous
              </button>
              <button 
                className="btn btn-primary" 
                onClick={() => {
                  if (!answers.mucusResult) {
                    setStepWarning('Please complete the mucus color scan or click "Continue Without Mucus Color Scan".');
                    return;
                  }
                  setStep(5);
                }}
              >
                See Results <ChevronRight size={20} />
              </button>
            </div>

            {stepWarning && (
              <div className="step-warning-banner">
                <AlertTriangle size={18} />
                <span>{stepWarning}</span>
                <button className="step-warning-close" onClick={() => setStepWarning(null)}>
                  <X size={16} />
                </button>
              </div>
            )}
          </div>
        )}

        {step === 5 && (
          <div className="results-slide animate-fade-in">
            <h2 className="text-center">Your Sinus Risk Assessment</h2>
            
            <div className="results-dashboard">
              {/* Classification Banner */}
              <div className="classification-banner card" style={{
                backgroundColor: getClassificationColor() + '15',
                borderColor: getClassificationColor(),
                borderWidth: '2px',
                borderStyle: 'solid',
                textAlign: 'center',
                padding: '2rem 1rem',
                marginBottom: '1.5rem'
              }}>
                <h3 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--text-light)', textTransform: 'uppercase', letterSpacing: '1px' }}>Classification</h3>
                <div style={{ fontSize: '2.5rem', fontWeight: '800', color: getClassificationColor(), margin: '0.5rem 0' }}>
                  {classification}
                </div>
                <p style={{ margin: 0, fontWeight: '600', color: 'var(--text-main)', fontSize: '1.1rem' }}>Final Score: {finalScore} / 195</p>
              </div>

              <div className="scores-breakdown">
                <div className="score-card card">
                  <div className="score-header">
                    <h4>Clinical Symptoms</h4>
                    <span className="score-badge" style={{backgroundColor: 'var(--primary)', color: 'white'}}>{symptomsScore} / 150</span>
                  </div>
                  <div className="progress-container"><div className="progress-bar" style={{width: `${(symptomsScore/150)*100}%`, backgroundColor: 'var(--primary)'}}></div></div>
                </div>
                <div className="score-card card">
                  <div className="score-header">
                    <h4>Lifestyle Factors</h4>
                    <span className="score-badge" style={{backgroundColor: 'var(--primary)', color: 'white'}}>{lifestyleScore} / 15</span>
                  </div>
                  <div className="progress-container"><div className="progress-bar" style={{width: `${(lifestyleScore/15)*100}%`, backgroundColor: 'var(--primary)'}}></div></div>
                </div>
                <div className="score-card card">
                  <div className="score-header">
                    <h4>Environmental Factors</h4>
                    <span className="score-badge" style={{backgroundColor: 'var(--primary)', color: 'white'}}>{envScore} / 28</span>
                  </div>
                  <div className="progress-container"><div className="progress-bar" style={{width: `${(envScore/28)*100}%`, backgroundColor: 'var(--primary)'}}></div></div>
                </div>
                {answers.mucusResult ? (
                  <div className="score-card card">
                    <div className="score-header">
                      <h4>Mucus Color Scan</h4>
                      <span className="score-badge" style={{backgroundColor: 'var(--primary)', color: 'white'}}>{mucusScore} / 2</span>
                    </div>
                    <div className="progress-container"><div className="progress-bar" style={{width: `${(mucusScore/2)*100}%`, backgroundColor: 'var(--primary)'}}></div></div>
                  </div>
                ) : answers.mucusSkipped && (
                  <div className="score-card card">
                    <div className="score-header">
                      <h4>Mucus Color Scan</h4>
                      <span className="score-badge" style={{backgroundColor: 'var(--text-light)', color: 'white'}}>Skipped</span>
                    </div>
                    <p style={{fontSize: '0.8125rem', color: 'var(--text-light)', margin: '0.5rem 0 0'}}>Skipped by user (0 / 2 pts).</p>
                  </div>
                )}
              </div>
            </div>

            <div className="recommendations card">
              <h3>Personalized Recommendations</h3>
              <ul>
                <li><CheckCircle2 size={16} className="text-success" /> Consider using a saline nasal spray daily.</li>
                <li><CheckCircle2 size={16} className="text-success" /> Reduce exposure to outdoor air pollution when possible.</li>
                <li><CheckCircle2 size={16} className="text-success" /> Consult an ENT specialist if facial pain persists.</li>
              </ul>
            </div>

            <div className="results-actions flex justify-center gap-4 mt-6">
              <button className="btn btn-primary" onClick={saveAssessment}><Save size={18} /> Save Assessment</button>
              <button className="btn btn-secondary" onClick={downloadResult}><Download size={18} /> Download PDF</button>
              <button className="btn btn-whatsapp" onClick={handleSendWhatsApp}>
                <MessageCircle size={18} /> Send to WhatsApp
              </button>
              <button className="btn btn-email" onClick={handleSendEmail} disabled={isSendingEmail}>
                <Mail size={18} /> {isSendingEmail ? 'Sending...' : 'Send to Doctor (Email)'}
              </button>
              <button className="btn btn-outline" onClick={resetAssessment}><RefreshCcw size={18} /> Retake Assessment</button>
            </div>
          </div>
        )}
      </div>
      </div>{/* end risk-body */}
    </div>
  );
};

export default RiskAssessmentModal;

