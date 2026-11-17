import React, { useRef } from 'react';
import {
  Check,
  X,
  Camera,
  Mic,
  CheckCircle2,
  AlertOctagon
} from 'lucide-react';
import {
  AssetSchematicSvg,
  VisualPassFailReference,
  getVisualMetaForCheck
} from './UndergroundSvgSchematics';
import { VisualCheckEvidenceRecord } from '../utils/offlineSync';

interface VisualTapSnapCardProps {
  sectorId: string;
  item: { id: string; text: string; checked: boolean };
  evidence?: VisualCheckEvidenceRecord;
  onPass: (checkId: string) => void;
  onFail: (item: { id: string; text: string; checked: boolean }) => void;
  onQuickPhoto: (item: { id: string; text: string; checked: boolean }, photoBase64: string) => void;
}

async function compressCardPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Photo read error'));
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

export const VisualTapSnapCard: React.FC<VisualTapSnapCardProps> = ({
  item,
  evidence,
  onPass,
  onFail,
  onQuickPhoto
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const meta = getVisualMetaForCheck(item.id, item.text);
  const isFailed = evidence?.status === 'FAIL' || (!item.checked && Boolean(evidence?.formalEnglishCapa || evidence?.rawTranscript));

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressCardPhoto(file);
      onQuickPhoto(item, compressed);
    } catch {
      // Ignore invalid image capture
    }
    e.target.value = '';
  };

  return (
    <article
      className={`rounded-3xl border-2 p-4 flex flex-col justify-between gap-3.5 transition-all ${
        isFailed
          ? 'bg-rose-950/35 border-rose-500 shadow-lg shadow-rose-500/15'
          : item.checked
          ? 'bg-emerald-950/30 border-emerald-500/75 shadow-lg shadow-emerald-500/10'
          : 'bg-[#0f1623] border-slate-700 hover:border-slate-500'
      }`}
    >
      {/* Top Standard + Asset Label */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="font-mono-tabular text-[11px] font-black uppercase tracking-wider text-amber-400 block">
            {meta.standardTag} • {item.id.toUpperCase()}
          </span>
          <h4 className="font-display text-xl font-black uppercase tracking-wide text-white leading-tight mt-0.5 truncate">
            {meta.shortLabel}
          </h4>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl font-mono-tabular text-[11px] font-black uppercase whitespace-nowrap shrink-0 border ${
            isFailed
              ? 'bg-rose-600 text-white border-rose-300'
              : item.checked
              ? 'bg-emerald-500 text-slate-950 border-emerald-200'
              : 'bg-slate-900 text-amber-300 border-amber-500/40'
          }`}
        >
          {isFailed ? (
            <>
              <AlertOctagon className="w-3.5 h-3.5" />
              <span>FAIL</span>
            </>
          ) : item.checked ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>PASS</span>
            </>
          ) : (
            <span>CHECK</span>
          )}
        </span>
      </div>

      {/* Central Bold Asset Schematic */}
      <div className="flex items-center gap-3 bg-slate-950/75 border border-slate-800 rounded-2xl p-3">
        <div className="p-1.5 rounded-xl bg-slate-900 border border-slate-700 shrink-0">
          <AssetSchematicSvg assetType={meta.assetType} className="w-16 h-16" />
        </div>
        <div className="flex-1 min-w-0">
          <VisualPassFailReference
            assetType={meta.assetType}
            compliantCue={meta.compliantCue}
            defectCue={meta.defectCue}
          />
        </div>
      </div>

      {/* Cached Photo / Voice CAPA Strip */}
      {(evidence?.photoBase64 || evidence?.formalEnglishCapa || evidence?.rawTranscript) && (
        <div className="flex items-center gap-2.5 bg-slate-950/90 border border-slate-800 rounded-xl p-2">
          {evidence.photoBase64 && (
            <img
              src={evidence.photoBase64}
              alt={`${meta.shortLabel} evidence`}
              className="w-12 h-12 rounded-lg object-cover border border-emerald-400/60 shrink-0"
            />
          )}
          <div className="min-w-0 flex-1">
            {evidence.formalEnglishCapa ? (
              <p className="text-[11px] font-semibold text-emerald-300 line-clamp-2">
                CAPA ({evidence.voiceLanguage || 'EN'}): {evidence.formalEnglishCapa}
              </p>
            ) : evidence.rawTranscript ? (
              <p className="text-[11px] font-mono-tabular text-amber-300 line-clamp-2 flex items-center gap-1">
                <Mic className="w-3.5 h-3.5 shrink-0" />
                <span>{evidence.rawTranscript}</span>
              </p>
            ) : (
              <p className="text-[11px] font-mono-tabular text-emerald-300 font-bold">
                PHOTO SAVED IN INDEXEDDB
              </p>
            )}
          </div>
        </div>
      )}

      {/* Gloved-Hand Oversized PASS / FAIL / SNAP PHOTO Controls */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
      />

      <div className="grid grid-cols-3 gap-2 pt-1">
        <button
          type="button"
          onClick={() => onPass(item.id)}
          className={`min-h-[56px] rounded-2xl border-2 font-mono-tabular text-xs font-black uppercase tracking-wider flex flex-col items-center justify-center gap-0.5 cursor-pointer whitespace-nowrap shrink-0 transition-all active:scale-95 ${
            item.checked && !isFailed
              ? 'bg-emerald-500 text-slate-950 border-emerald-200 shadow-md shadow-emerald-500/20'
              : 'bg-emerald-950/50 hover:bg-emerald-900/70 text-emerald-300 border-emerald-500/50'
          }`}
        >
          <Check className="w-5 h-5 stroke-[3]" />
          <span>PASS</span>
        </button>

        <button
          type="button"
          onClick={() => onFail(item)}
          className={`min-h-[56px] rounded-2xl border-2 font-mono-tabular text-xs font-black uppercase tracking-wider flex flex-col items-center justify-center gap-0.5 cursor-pointer whitespace-nowrap shrink-0 transition-all active:scale-95 ${
            isFailed
              ? 'bg-rose-600 text-white border-rose-200 shadow-md shadow-rose-500/25'
              : 'bg-rose-950/50 hover:bg-rose-900/70 text-rose-300 border-rose-500/50'
          }`}
        >
          <X className="w-5 h-5 stroke-[3]" />
          <span>FAIL</span>
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="min-h-[56px] rounded-2xl border-2 border-amber-500/60 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 font-mono-tabular text-[11px] font-black uppercase tracking-wider flex flex-col items-center justify-center gap-0.5 cursor-pointer whitespace-nowrap shrink-0 transition-all active:scale-95"
        >
          <Camera className="w-5 h-5" />
          <span>SNAP</span>
        </button>
      </div>
    </article>
  );
};
