import React, { useState } from 'react';
import { HardHat, Pickaxe, Info, ChevronDown, ChevronUp, ShieldCheck } from 'lucide-react';
import { SafetyFileRegime } from '../types/tenderTypes';
import { REGIME_CONFIG } from '../services/safetyFileReadinessService';

export interface SafetyFileRegimeSelectorProps {
  regime: SafetyFileRegime;
  onChange: (regime: SafetyFileRegime) => void;
  readinessPct?: number;
  flaggedCount?: number;
}

export const SafetyFileRegimeSelector: React.FC<SafetyFileRegimeSelectorProps> = ({
  regime,
  onChange,
  readinessPct,
  flaggedCount
}) => {
  const [showDifferences, setShowDifferences] = useState(false);
  const activeMeta = REGIME_CONFIG[regime];

  return (
    <div className="border-b border-slate-800/80 bg-slate-950/90 px-4 py-2.5 sm:px-6 shrink-0 space-y-2">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
        {/* Regime Toggle */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 shrink-0">
            Compliance Regime
          </span>
          <div
            role="radiogroup"
            aria-label="Safety File Compliance Regime"
            className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800"
          >
            <button
              type="button"
              role="radio"
              aria-checked={regime === 'construction_ohsa'}
              onClick={() => onChange('construction_ohsa')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                regime === 'construction_ohsa'
                  ? 'bg-amber-500 text-slate-950 shadow-sm font-bold'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <HardHat className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Construction (OHSA / CR 2014)</span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={regime === 'mining_mhsa'}
              onClick={() => onChange('mining_mhsa')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                regime === 'mining_mhsa'
                  ? 'bg-red-600 text-white shadow-sm font-bold'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Pickaxe className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Mining (MHSA / COPs)</span>
            </button>
          </div>
        </div>

        {/* Readiness pill + Note toggle */}
        <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
          {typeof readinessPct === 'number' && (
            <div className="flex items-center gap-2 text-[11px] font-mono bg-slate-900 border border-slate-800 px-2.5 py-1 rounded-lg">
              <ShieldCheck
                className={`w-3.5 h-3.5 ${
                  readinessPct >= 85
                    ? 'text-emerald-400'
                    : readinessPct >= 50
                    ? 'text-amber-400'
                    : 'text-rose-400'
                }`}
              />
              <span className="text-slate-300">
                Gate Ready: <strong className="text-white">{readinessPct}%</strong>
              </span>
              {typeof flaggedCount === 'number' && flaggedCount > 0 && (
                <span className="text-amber-400">({flaggedCount} flagged)</span>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowDifferences(prev => !prev)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] font-mono text-slate-300 hover:text-white transition cursor-pointer"
          >
            <Info className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="hidden xs:inline">Regulator Note</span>
            {showDifferences ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Concise Compliance Note */}
      <div
        className={`rounded-lg px-3 py-2 text-[11px] border flex flex-col gap-1.5 ${
          regime === 'mining_mhsa'
            ? 'bg-red-950/30 border-red-500/30 text-red-100'
            : 'bg-amber-950/25 border-amber-500/30 text-amber-100'
        }`}
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 leading-relaxed">
          <span className="font-bold font-mono uppercase tracking-wider text-[10px]">
            {activeMeta.complianceNoteTitle}:
          </span>
          <span className="text-slate-200">{activeMeta.complianceNote}</span>
        </div>

        {showDifferences && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-2 mt-1 border-t border-slate-800/70">
            <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800 space-y-1">
              <div className="text-[10px] font-mono font-bold uppercase text-amber-400">
                Construction — OHSA / CR 2014 (DEL)
              </div>
              <ul className="space-y-1 text-[11px] text-slate-300 list-disc list-inside">
                {REGIME_CONFIG.construction_ohsa.differences.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800 space-y-1">
              <div className="text-[10px] font-mono font-bold uppercase text-red-400">
                Mining — MHSA / COPs (DMRE — verify mine formats)
              </div>
              <ul className="space-y-1 text-[11px] text-slate-300 list-disc list-inside">
                {REGIME_CONFIG.mining_mhsa.differences.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SafetyFileRegimeSelector;
