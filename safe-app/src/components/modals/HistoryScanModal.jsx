import React, { useState, useEffect } from 'react';
import { Calendar, ChevronRight, Activity, Clock, ChevronDown, Download, MessageCircle, Mail } from 'lucide-react';
import './HistoryScanModal.css';
import { generateAssessmentPDF } from './pdfHelper';
import { sendAssessmentEmail, sendAssessmentWhatsApp } from './emailHelper';

const HistoryScanModal = () => {
  const [historyData, setHistoryData] = useState([]);
  const [expandedId, setExpandedId] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);
  const [sendingEmailId, setSendingEmailId] = useState(null);

  useEffect(() => {
    const saved = localStorage.getItem('sinus_assessment_history');
    if (saved) {
      setHistoryData(JSON.parse(saved));
    }
  }, []);

  const getRiskColor = (level, classification) => {
    if (classification) {
      return classification === 'SINUS' ? 'var(--danger)' : 'var(--success)';
    }
    switch(level) {
      case 'Low Risk':
      case 'Low': return 'var(--success)';
      case 'Moderate Risk':
      case 'Moderate': return 'var(--warning)';
      case 'High Risk':
      case 'High': return 'var(--danger)';
      default: return 'var(--primary)';
    }
  };

  const buildSharePayload = (entry) => {
    const symptomsObj = {};
    const symptomsList = [];
    (entry.responses?.symptoms || []).forEach((item, idx) => {
      symptomsList.push(item.label);
      symptomsObj[idx] = item.answer;
    });

    const lifestyleObj = {};
    const lifestyleQuestions = [];
    (entry.responses?.lifestyle || []).forEach((item, idx) => {
      lifestyleQuestions.push({ question: item.label });
      lifestyleObj[idx] = item.answer;
    });

    const envObj = {};
    const environmentalList = [];
    (entry.responses?.environmental || []).forEach((item, idx) => {
      environmentalList.push(item.label);
      envObj[idx] = item.answer;
    });

    return {
      date: entry.date,
      time: entry.time,
      classification: entry.classification || entry.riskLevel || 'ASSESSED',
      finalScore: entry.finalScore ?? 'N/A',
      maxScore: entry.maxScore || 100,
      scores: {
        symptoms: entry.scores?.symptoms ?? 0,
        lifestyle: entry.scores?.lifestyle ?? 0,
        environmental: entry.scores?.environmental ?? 0,
        mucus: entry.scores?.mucus ?? 0
      },
      mucusColorLabel: entry.mucusColorLabel,
      symptoms: symptomsObj,
      lifestyle: lifestyleObj,
      environmental: envObj,
      symptomsList,
      lifestyleQuestions,
      environmentalList,
      symptomAnswers: (entry.responses?.symptoms || []).map(r => `${r.label}: ${r.answer}`).join('\n') || 'N/A',
      lifestyleAnswers: (entry.responses?.lifestyle || []).map(r => `${r.label}: ${r.answer}`).join('\n') || 'N/A',
      environmentalAnswers: (entry.responses?.environmental || []).map(r => `${r.label}: ${r.answer}`).join('\n') || 'N/A'
    };
  };

  const handleDownloadPDF = async (entry) => {
    setDownloadingId(entry.id);
    try {
      const doc = await generateAssessmentPDF({
        dateStr: entry.date,
        timeStr: entry.time,
        classification: entry.classification || entry.riskLevel,
        finalScore: entry.finalScore,
        maxScore: entry.maxScore,
        scores: entry.scores || {},
        mucusColorLabel: entry.mucusColorLabel,
        mucusImageSrc: entry.mucusPhotoDataUrl,
        symptomResponses: entry.responses?.symptoms,
        lifestyleResponses: entry.responses?.lifestyle,
        environmentalResponses: entry.responses?.environmental
      });

      const entryDate = typeof entry.id === 'number' ? new Date(entry.id) : new Date();
      const dateTag = !isNaN(entryDate.getTime())
        ? entryDate.toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10);

      doc.save(`SAFE_Assessment_${dateTag}.pdf`);
    } catch (err) {
      console.error('Failed to download history PDF:', err);
      alert('Failed to generate PDF. Please try again.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleSendWhatsApp = (entry) => {
    sendAssessmentWhatsApp(buildSharePayload(entry));
  };

  const handleSendEmail = async (entry) => {
    setSendingEmailId(entry.id);
    try {
      const res = await sendAssessmentEmail(buildSharePayload(entry));
      if (!(res && res.fallback)) {
        alert('Assessment result sent successfully to jesselynidelia67@gmail.com!');
      }
    } catch (err) {
      console.error(err);
      alert('Failed to send email. Please check your connection or download the PDF.');
    } finally {
      setSendingEmailId(null);
    }
  };

  return (
    <div className="history-modal">
      <div className="history-header text-center">
        <h2>Your Assessment History</h2>
        <p className="text-light">Review your past sinus risk screenings to track your progress.</p>
      </div>

      <div className="timeline-container">
        {historyData.length === 0 ? (
          <div className="text-center" style={{ padding: '3rem', color: 'var(--text-light)' }}>
            <Activity size={48} style={{ margin: '0 auto 1rem', opacity: 0.5 }} />
            <h3>No History Found</h3>
            <p>You haven't taken any assessments yet. Take the "Check My Risk" assessment to see your results here.</p>
          </div>
        ) : (
          historyData.map((entry, index) => (
            <div key={entry.id} className="timeline-item animate-fade-in" style={{ animationDelay: `${index * 0.1}s` }}>
              <div className="timeline-marker"></div>
              <div className="timeline-content card">
                <div className="timeline-card-header">
                  <div className="datetime">
                    <span className="date"><Calendar size={16} /> {entry.date}</span>
                    <span className="time"><Clock size={16} /> {entry.time}</span>
                  </div>
                  <div className="risk-badge" style={{ backgroundColor: `${getRiskColor(entry.riskLevel, entry.classification)}20`, color: getRiskColor(entry.riskLevel, entry.classification) }}>
                    <Activity size={16} /> {entry.classification || entry.riskLevel}
                  </div>
                </div>

                <div className="scores-grid">
                  <div className="score-item">
                    <span className="score-label">Symptoms</span>
                    <div className="progress-container"><div className="progress-bar" style={{ width: entry.maxScore ? `${(entry.scores.symptoms / 150) * 100}%` : `${entry.scores.symptoms}%` }}></div></div>
                  </div>
                  <div className="score-item">
                    <span className="score-label">Lifestyle</span>
                    <div className="progress-container"><div className="progress-bar" style={{ width: entry.maxScore ? `${(entry.scores.lifestyle / 15) * 100}%` : `${entry.scores.lifestyle}%` }}></div></div>
                  </div>
                  <div className="score-item">
                    <span className="score-label">Environment</span>
                    <div className="progress-container"><div className="progress-bar" style={{ width: entry.maxScore ? `${(entry.scores.environmental / 28) * 100}%` : `${entry.scores.environmental}%` }}></div></div>
                  </div>
                  <div className="score-item">
                    <span className="score-label">Mucus Score</span>
                    {entry.scores.mucus !== undefined ? (
                      <div className="progress-container"><div className="progress-bar" style={{ width: entry.maxScore ? `${(entry.scores.mucus / 2) * 100}%` : `${entry.scores.mucus}%`, backgroundColor: 'var(--primary)' }}></div></div>
                    ) : (
                      <div className="progress-container" style={{ backgroundColor: 'transparent', border: '1px dashed var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-light)', lineHeight: '1' }}>Not assessed</span>
                      </div>
                    )}
                  </div>
                </div>

                {expandedId === entry.id && (
                  <div className="details-section animate-fade-in">
                    <h4>Assessment Details</h4>
                    {entry.maxScore && <p className="detail-final-score">Final Score: {entry.finalScore} / {entry.maxScore}</p>}
                    <p><strong>Symptoms Score:</strong> {entry.maxScore ? `${entry.scores.symptoms} / 150` : `${entry.scores.symptoms}%`}</p>
                    <p><strong>Lifestyle Score:</strong> {entry.maxScore ? `${entry.scores.lifestyle} / 15` : `${entry.scores.lifestyle}%`}</p>
                    <p><strong>Environment Score:</strong> {entry.maxScore ? `${entry.scores.environmental} / 28` : `${entry.scores.environmental}%`}</p>
                    {entry.scores.mucus !== undefined ? (
                      <p><strong>Mucus Scan Score:</strong> {entry.maxScore ? `${entry.scores.mucus} / 2` : `${entry.scores.mucus}%`} {entry.mucusColorLabel ? `(Detected: ${entry.mucusColorLabel})` : ''}</p>
                    ) : (
                      <p><strong>Mucus Scan Score:</strong> Not assessed</p>
                    )}

                    {entry.mucusPhotoDataUrl && (
                      <div className="history-mucus-preview">
                        <span className="history-mucus-label">Uploaded Mucus Photo:</span>
                        <img src={entry.mucusPhotoDataUrl} alt="Saved mucus sample" />
                      </div>
                    )}

                    <div className="details-actions">
                      <button
                        type="button"
                        className="btn btn-secondary history-action-btn"
                        onClick={() => handleDownloadPDF(entry)}
                        disabled={downloadingId === entry.id}
                      >
                        <Download size={16} />
                        {downloadingId === entry.id ? 'Generating...' : 'Download PDF'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-whatsapp history-action-btn"
                        onClick={() => handleSendWhatsApp(entry)}
                      >
                        <MessageCircle size={16} />
                        Send to WhatsApp
                      </button>
                      <button
                        type="button"
                        className="btn btn-email history-action-btn"
                        onClick={() => handleSendEmail(entry)}
                        disabled={sendingEmailId === entry.id}
                      >
                        <Mail size={16} />
                        {sendingEmailId === entry.id ? 'Sending...' : 'Send to Doctor (Email)'}
                      </button>
                    </div>
                  </div>
                )}

                <div className="timeline-card-footer">
                  <button 
                    className="btn btn-outline btn-sm"
                    onClick={() => setExpandedId(expandedId === entry.id ? null : entry.id)}
                  >
                    {expandedId === entry.id ? 'Hide Details' : 'View Details'} 
                    {expandedId === entry.id ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default HistoryScanModal;
