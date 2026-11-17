import React, { useState, useRef, useEffect } from 'react';
import {
  Camera,
  Mic,
  Square,
  X,
  AlertTriangle,
  CheckCircle2,
  WifiOff,
  Loader2,
  Languages,
  ShieldAlert,
  Database
} from 'lucide-react';
import { AssetSchematicSvg, VisualChecklistMeta } from './UndergroundSvgSchematics';
import {
  saveLogOffline,
  saveVisualEvidenceOffline,
  VisualCheckEvidenceRecord
} from '../utils/offlineSync';

export type SupportedMineLanguage =
  | 'Sepedi'
  | 'isiZulu'
  | 'Setswana'
  | 'Afrikaans'
  | 'English';

const LANGUAGES: { label: SupportedMineLanguage; tag: string }[] = [
  { label: 'Sepedi', tag: 'NSO' },
  { label: 'isiZulu', tag: 'ZUL' },
  { label: 'Setswana', tag: 'TSN' },
  { label: 'Afrikaans', tag: 'AFR' },
  { label: 'English', tag: 'ENG' }
];

export interface VoiceCapaResult {
  capaTicketId: string;
  originalLanguage: string;
  originalTranscript: string;
  englishTranslation: string;
  formalCapaTitle: string;
  statutoryReference: string;
  formalCapaDescription: string;
  immediateContainment: string;
  riskSeverity: string;
  requiresGccLockout?: boolean;
}

interface VisualDefectDrawerProps {
  isOpen: boolean;
  sectorId: string;
  siteId: string;
  checkItem: { id: string; text: string; checked: boolean } | null;
  visualMeta: VisualChecklistMeta | null;
  existingEvidence?: VisualCheckEvidenceRecord | null;
  isEffectivelyOnline: boolean;
  onClose: () => void;
  onEvidenceUpdated: (record: VisualCheckEvidenceRecord) => void;
  onCommitCapaToLedger?: (capa: VoiceCapaResult, photoBase64?: string) => void;
}

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read photo file'));
    reader.onload = () => {
      const rawUrl = reader.result as string;
      const img = new Image();
      img.onload = () => {
        const maxDim = 960;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = () => resolve(rawUrl);
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export const VisualDefectDrawer: React.FC<VisualDefectDrawerProps> = ({
  isOpen,
  sectorId,
  siteId,
  checkItem,
  visualMeta,
  existingEvidence,
  isEffectivelyOnline,
  onClose,
  onEvidenceUpdated,
  onCommitCapaToLedger
}) => {
  const [selectedLanguage, setSelectedLanguage] = useState<SupportedMineLanguage>('isiZulu');
  const [photoBase64, setPhotoBase64] = useState<string | undefined>(existingEvidence?.photoBase64);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [manualNoteText, setManualNoteText] = useState('');
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [queuedOfflineNotice, setQueuedOfflineNotice] = useState<string | null>(null);
  const [capaResult, setCapaResult] = useState<VoiceCapaResult | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setPhotoBase64(existingEvidence?.photoBase64);
    setManualNoteText(existingEvidence?.rawTranscript || '');
    if (existingEvidence?.voiceLanguage) {
      setSelectedLanguage(existingEvidence.voiceLanguage as SupportedMineLanguage);
    }
    if (existingEvidence?.formalEnglishCapa) {
      setCapaResult({
        capaTicketId: `CAPA-CACHED-${checkItem?.id?.toUpperCase() || '01'}`,
        originalLanguage: existingEvidence.voiceLanguage || selectedLanguage,
        originalTranscript: existingEvidence.rawTranscript || '',
        englishTranslation: existingEvidence.formalEnglishCapa,
        formalCapaTitle: visualMeta?.shortLabel || 'Statutory Defect Logged',
        statutoryReference: existingEvidence.statutoryReference || visualMeta?.standardTag || 'MHSA / SANS',
        formalCapaDescription: existingEvidence.formalEnglishCapa,
        immediateContainment: 'Isolate defective asset and attach LOTO tag.',
        riskSeverity: 'HIGH'
      });
    } else {
      setCapaResult(null);
    }
    setErrorMsg(null);
    setQueuedOfflineNotice(null);
  }, [checkItem?.id, existingEvidence]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
      }
    };
  }, []);

  if (!isOpen || !checkItem || !visualMeta) return null;

  const evidenceRecordId = `${sectorId}:${checkItem.id}`;

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file);
      setPhotoBase64(compressed);
      const record: VisualCheckEvidenceRecord = {
        id: evidenceRecordId,
        category: 'defect_evidence',
        sectorId,
        checkId: checkItem.id,
        status: 'FAIL',
        photoBase64: compressed,
        audioBase64: existingEvidence?.audioBase64,
        voiceLanguage: selectedLanguage,
        rawTranscript: manualNoteText || existingEvidence?.rawTranscript,
        formalEnglishCapa: capaResult?.formalCapaDescription || existingEvidence?.formalEnglishCapa,
        statutoryReference: capaResult?.statutoryReference || existingEvidence?.statutoryReference,
        updatedAt: Date.now(),
        syncedToServer: isEffectivelyOnline
      };
      await saveVisualEvidenceOffline(record);
      onEvidenceUpdated(record);
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not process camera image.');
    }
  };

  const submitVoicePayload = async (audioBase64?: string, audioMimeType?: string, rawText?: string) => {
    setProcessing(true);
    setErrorMsg(null);
    setQueuedOfflineNotice(null);

    const payload = {
      audioBase64,
      mimeType: audioMimeType || 'audio/webm',
      rawTranscript: rawText,
      language: selectedLanguage,
      checkId: checkItem.id,
      assetTitle: `${visualMeta.shortLabel} (${checkItem.text})`,
      sansStandard: visualMeta.standardTag,
      siteId,
      evidenceRecordId
    };

    if (!isEffectivelyOnline) {
      const offlineRecord: VisualCheckEvidenceRecord = {
        id: evidenceRecordId,
        category: 'defect_evidence',
        sectorId,
        checkId: checkItem.id,
        status: 'FAIL',
        photoBase64,
        audioBase64,
        audioMimeType,
        voiceLanguage: selectedLanguage,
        rawTranscript: rawText || `[OFFLINE AUDIO RECORDED IN ${selectedLanguage.toUpperCase()}]`,
        updatedAt: Date.now(),
        syncedToServer: false
      };
      await saveVisualEvidenceOffline(offlineRecord);
      await saveLogOffline(payload, '/api/voice-to-capa');
      onEvidenceUpdated(offlineRecord);
      setQueuedOfflineNotice(
        `Offline subterranean mode active: ${selectedLanguage} voice note${photoBase64 ? ' + photo' : ''} saved to IndexedDB. Will auto-translate to English MHSA CAPA on surface reconnect.`
      );
      setProcessing(false);
      return;
    }

    try {
      const resp = await fetch('/api/voice-to-capa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || `Server error (${resp.status})`);
      }

      setCapaResult(data);
      if (data.originalTranscript) {
        setManualNoteText(data.originalTranscript);
      }

      const updatedRecord: VisualCheckEvidenceRecord = {
        id: evidenceRecordId,
        category: 'defect_evidence',
        sectorId,
        checkId: checkItem.id,
        status: 'FAIL',
        photoBase64,
        audioBase64,
        audioMimeType,
        voiceLanguage: selectedLanguage,
        rawTranscript: data.originalTranscript || rawText,
        formalEnglishCapa: data.formalCapaDescription,
        statutoryReference: data.statutoryReference,
        updatedAt: Date.now(),
        syncedToServer: true
      };
      await saveVisualEvidenceOffline(updatedRecord);
      onEvidenceUpdated(updatedRecord);
    } catch (err: any) {
      setErrorMsg(err.message || 'Voice-to-CAPA conversion failed.');
    } finally {
      setProcessing(false);
    }
  };

  const startRecording = async () => {
    if (isRecording || processing) return;
    setErrorMsg(null);
    setQueuedOfflineNotice(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Microphone recording unavailable in this browser. Type a quick hazard note below to translate.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        stream.getTracks().forEach(t => t.stop());
        streamRef.current = null;

        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        if (blob.size < 200) return;

        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = reader.result as string;
          submitVoicePayload(dataUrl, mimeType, manualNoteText || undefined);
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds(s => s + 1);
      }, 1000);
    } catch {
      setErrorMsg('Microphone permission blocked or unavailable. Use the quick note input below instead.');
    }
  };

  const stopRecording = () => {
    if (!isRecording) return;
    setIsRecording(false);
    try {
      mediaRecorderRef.current?.stop();
    } catch {
      // Ignore stop exception
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="visual-defect-drawer-title"
    >
      <div className="bg-[#090d14] border-2 border-rose-500/70 rounded-t-3xl sm:rounded-3xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl p-5 sm:p-6 space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3.5">
            <div className="p-2 rounded-2xl bg-rose-950/70 border-2 border-rose-500 shrink-0">
              <AssetSchematicSvg assetType={visualMeta.assetType} className="w-14 h-14" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-lg bg-rose-600 text-white font-mono-tabular text-[11px] font-black uppercase">
                  DEFECT CAPTURE • {visualMeta.standardTag}
                </span>
                {!isEffectivelyOnline && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-400 text-amber-300 font-mono-tabular text-[11px] font-black">
                    <WifiOff className="w-3 h-3" />
                    <span>OFFLINE QUEUE</span>
                  </span>
                )}
              </div>
              <h3
                id="visual-defect-drawer-title"
                className="font-display text-2xl font-black uppercase text-white tracking-wide mt-1"
              >
                {visualMeta.shortLabel}
              </h3>
              <p className="text-xs text-slate-300 font-medium">{visualMeta.defectCue}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close defect drawer"
            className="min-h-[48px] min-w-[48px] rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Step 1: One-Tap Photo Evidence */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono-tabular text-xs font-black uppercase tracking-wider text-amber-400">
              1. PHOTO EVIDENCE (STORED IN INDEXEDDB)
            </span>
            {photoBase64 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-mono-tabular font-black text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                <span>PHOTO CACHED</span>
              </span>
            )}
          </div>

          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handlePhotoSelected}
            className="hidden"
          />

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="min-h-[56px] px-5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-mono-tabular text-sm font-black uppercase tracking-wider flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Camera className="w-5 h-5" />
              <span>{photoBase64 ? 'RETAKE DEFECT PHOTO' : 'SNAP PHOTO NOW'}</span>
            </button>

            {photoBase64 && (
              <img
                src={photoBase64}
                alt="Defect preview"
                className="h-20 w-32 object-cover rounded-xl border-2 border-emerald-400 shrink-0"
              />
            )}
          </div>
        </div>

        {/* Step 2: Multilingual Voice-to-CAPA Capture */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Languages className="w-4 h-4 text-sky-400" />
              <span className="font-mono-tabular text-xs font-black uppercase tracking-wider text-sky-300">
                2. VOICE-TO-CAPA (SPEAK IN YOUR LANGUAGE)
              </span>
            </div>
            <span className="font-mono-tabular text-[11px] text-slate-400">
              TRANSLATES TO FORMAL MHSA ENGLISH
            </span>
          </div>

          {/* Language Selector */}
          <div className="grid grid-cols-5 gap-1.5">
            {LANGUAGES.map((lang) => (
              <button
                key={lang.label}
                type="button"
                onClick={() => setSelectedLanguage(lang.label)}
                className={`min-h-[48px] px-2 rounded-xl border-2 font-mono-tabular text-xs font-black uppercase cursor-pointer transition-colors ${
                  selectedLanguage === lang.label
                    ? 'bg-sky-500 text-slate-950 border-sky-200'
                    : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
                }`}
              >
                <span className="block text-[10px] opacity-80">{lang.tag}</span>
                <span className="block truncate">{lang.label}</span>
              </button>
            ))}
          </div>

          {/* Giant Hold-to-Record Mic Button */}
          <button
            type="button"
            onPointerDown={startRecording}
            onPointerUp={stopRecording}
            onPointerCancel={stopRecording}
            onClick={() => {
              // Accessibility tap fallback when keyboard/click used instead of press-and-hold
              if (isRecording) stopRecording();
            }}
            disabled={processing}
            className={`w-full min-h-[72px] rounded-2xl border-2 font-mono-tabular text-base font-black uppercase tracking-wider flex items-center justify-center gap-3 cursor-pointer select-none transition-all ${
              isRecording
                ? 'bg-rose-600 border-rose-300 text-white animate-pulse shadow-xl shadow-rose-600/30'
                : 'bg-sky-600 hover:bg-sky-500 border-sky-300 text-white shadow-lg'
            } disabled:opacity-60`}
          >
            {processing ? (
              <>
                <Loader2 className="w-6 h-6 animate-spin" />
                <span>TRANSLATING TO MHSA ENGLISH CAPA...</span>
              </>
            ) : isRecording ? (
              <>
                <Square className="w-6 h-6 fill-current" />
                <span>RECORDING {selectedLanguage.toUpperCase()} ({recordingSeconds}s) — RELEASE TO SEND</span>
              </>
            ) : (
              <>
                <Mic className="w-6 h-6" />
                <span>HOLD TO RECORD VOICE NOTE ({selectedLanguage.toUpperCase()})</span>
              </>
            )}
          </button>

          {/* Optional Direct Note / Voice Fallback */}
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={manualNoteText}
              onChange={(e) => setManualNoteText(e.target.value)}
              placeholder={`Or type spoken ${selectedLanguage} / English hazard note...`}
              className="flex-1 min-h-[48px] bg-slate-950 border border-slate-700 rounded-xl px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
            />
            <button
              type="button"
              disabled={!manualNoteText.trim() || processing}
              onClick={() => submitVoicePayload(undefined, undefined, manualNoteText)}
              className="min-h-[48px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-600 text-white font-mono-tabular text-xs font-black uppercase cursor-pointer whitespace-nowrap shrink-0"
            >
              CONVERT TO CAPA
            </button>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-500 text-rose-200 text-xs font-mono-tabular font-bold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {queuedOfflineNotice && (
            <div className="p-3.5 rounded-xl bg-amber-950/70 border border-amber-400 text-amber-200 text-xs font-mono-tabular font-bold flex items-start gap-2">
              <WifiOff className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>{queuedOfflineNotice}</span>
            </div>
          )}
        </div>

        {/* Step 3: Formal English Statutory CAPA Output */}
        {capaResult && (
          <div className="bg-emerald-950/40 border-2 border-emerald-400/70 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 font-mono-tabular text-xs font-black uppercase text-emerald-300">
                <ShieldAlert className="w-4 h-4 text-emerald-400" />
                <span>FORMAL MHSA / SANS CAPA ENTRY READY</span>
              </span>
              <span className="font-mono-tabular text-xs font-black px-2.5 py-0.5 rounded-lg bg-emerald-500 text-slate-950">
                {capaResult.statutoryReference}
              </span>
            </div>

            <div className="space-y-1.5 text-sm text-white">
              <p className="font-display text-lg font-black uppercase">
                {capaResult.formalCapaTitle}
              </p>
              <p className="text-xs text-slate-200 leading-relaxed">
                {capaResult.formalCapaDescription}
              </p>
              <p className="text-xs font-mono-tabular font-bold text-amber-300 bg-slate-950/70 border border-amber-500/30 rounded-xl p-2.5">
                CONTAINMENT: {capaResult.immediateContainment}
              </p>
            </div>

            {onCommitCapaToLedger && (
              <button
                type="button"
                onClick={() => {
                  onCommitCapaToLedger(capaResult, photoBase64);
                  onClose();
                }}
                className="w-full min-h-[56px] rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono-tabular text-sm font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
              >
                <Database className="w-5 h-5" />
                <span>COMMIT STATUTORY CAPA TO LEDGER</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
