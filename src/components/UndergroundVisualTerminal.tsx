import React, { useState, useEffect, useCallback } from 'react';
import {
  CheckCircle2,
  Download,
  ChevronDown,
  ChevronUp,
  QrCode,
  LayoutGrid,
  List,
  HardDrive,
  ShieldCheck
} from 'lucide-react';
import {
  SubterraneanThermalDial,
  WracTrafficLightPanel
} from './VisualThermalAndTrafficWidgets';
import { VisualTapSnapCard } from './VisualTapSnapCard';
import { VisualDefectDrawer, VoiceCapaResult } from './VisualDefectDrawer';
import { DtraGateClearanceData } from './PreShiftGateCheck';
import { getVisualMetaForCheck } from './UndergroundSvgSchematics';
import {
  getAllVisualEvidence,
  saveVisualEvidenceOffline,
  VisualCheckEvidenceRecord
} from '../utils/offlineSync';

interface ChecklistItem {
  id: string;
  text: string;
  checked: boolean;
}

interface UndergroundVisualTerminalProps {
  selectedSector: string;
  siteId: string;
  activeProfile: {
    name: string;
    standard: string;
    authority: string;
  };
  activeChecklist: ChecklistItem[];
  isEffectivelyOnline: boolean;
  isChecklistCollapsed: boolean;
  dtraClearance: DtraGateClearanceData | null;
  onOpenPreShiftGate: () => void;
  onToggleCollapse: () => void;
  onToggleCheckItem: (checkId: string, nextChecked: boolean) => void;
  onPassAll: () => void;
  onResetAll: () => void;
  onExportChecklistPDF: () => void;
  onCommitRecordToLedger?: (record: any) => Promise<boolean> | void;
  onNavigateModule?: (hash: '#wrac' | '#fmea') => void;
}

export const UndergroundVisualTerminal: React.FC<UndergroundVisualTerminalProps> = ({
  selectedSector,
  siteId,
  activeProfile,
  activeChecklist,
  isEffectivelyOnline,
  isChecklistCollapsed,
  dtraClearance,
  onOpenPreShiftGate,
  onToggleCollapse,
  onToggleCheckItem,
  onPassAll,
  onResetAll,
  onExportChecklistPDF,
  onCommitRecordToLedger,
  onNavigateModule
}) => {
  const [evidenceMap, setEvidenceMap] = useState<Record<string, VisualCheckEvidenceRecord>>({});
  const [viewLayout, setViewLayout] = useState<'visual' | 'text'>('visual');
  const [defectCheckItem, setDefectCheckItem] = useState<ChecklistItem | null>(null);

  const loadEvidence = useCallback(async () => {
    const all = await getAllVisualEvidence();
    const map: Record<string, VisualCheckEvidenceRecord> = {};
    all.forEach((rec) => {
      map[rec.id] = rec;
    });
    setEvidenceMap(map);
  }, []);

  useEffect(() => {
    loadEvidence();
    const handleSyncEvent = () => {
      loadEvidence();
    };
    window.addEventListener('melotwo_voice_capa_synced', handleSyncEvent);
    return () => {
      window.removeEventListener('melotwo_voice_capa_synced', handleSyncEvent);
    };
  }, [loadEvidence]);

  const handlePass = async (checkId: string) => {
    onToggleCheckItem(checkId, true);
    const id = `${selectedSector}:${checkId}`;
    const existing = evidenceMap[id];
    const updated: VisualCheckEvidenceRecord = {
      ...existing,
      id,
      category: 'check_result',
      sectorId: selectedSector,
      checkId,
      status: 'PASS',
      updatedAt: Date.now(),
      syncedToServer: isEffectivelyOnline
    };
    await saveVisualEvidenceOffline(updated);
    setEvidenceMap(prev => ({ ...prev, [id]: updated }));
  };

  const handleFail = async (item: ChecklistItem) => {
    onToggleCheckItem(item.id, false);
    const id = `${selectedSector}:${item.id}`;
    const existing = evidenceMap[id];
    const updated: VisualCheckEvidenceRecord = {
      ...existing,
      id,
      category: 'defect_evidence',
      sectorId: selectedSector,
      checkId: item.id,
      status: 'FAIL',
      updatedAt: Date.now(),
      syncedToServer: false
    };
    await saveVisualEvidenceOffline(updated);
    setEvidenceMap(prev => ({ ...prev, [id]: updated }));
    setDefectCheckItem({ ...item, checked: false });
  };

  const handleQuickPhoto = async (item: ChecklistItem, photoBase64: string) => {
    const id = `${selectedSector}:${item.id}`;
    const existing = evidenceMap[id];
    const updated: VisualCheckEvidenceRecord = {
      ...existing,
      id,
      category: 'defect_evidence',
      sectorId: selectedSector,
      checkId: item.id,
      status: existing?.status || (item.checked ? 'PASS' : 'PENDING'),
      photoBase64,
      updatedAt: Date.now(),
      syncedToServer: isEffectivelyOnline
    };
    await saveVisualEvidenceOffline(updated);
    setEvidenceMap(prev => ({ ...prev, [id]: updated }));
  };

  const handleTempLogged = async (tempC: number, isBreach: boolean) => {
    if (onCommitRecordToLedger && isBreach) {
      await onCommitRecordToLedger({
        date: new Date().toISOString().slice(0, 10),
        operator: 'Underground Kitchen / Shaft Supervisor',
        terminalId: siteId.toUpperCase(),
        riskCategory: 'Hygiene & PPE',
        violationVector: 'SANS 10330 CCP #4 Thermal Retention Breach (< 60°C)',
        severityLevel: 'High',
        auditStatus: 'Critical Warning',
        detailedNotes: `CCP #4 Thermal Gauge dropped to ${tempC.toFixed(1)}°C (Statutory threshold >= 60.0°C). Immediate re-heating or discard protocol triggered.`
      });
    }
  };

  const handleCommitCapa = async (capa: VoiceCapaResult, photoBase64?: string) => {
    if (!onCommitRecordToLedger) return;
    await onCommitRecordToLedger({
      date: new Date().toISOString().slice(0, 10),
      operator: `Underground Artisan (${capa.originalLanguage})`,
      terminalId: siteId.toUpperCase(),
      riskCategory: activeProfile.name,
      violationVector: capa.statutoryReference || activeProfile.standard,
      severityLevel: capa.riskSeverity === 'CRITICAL' ? 'High' : 'Medium',
      auditStatus: capa.riskSeverity === 'CRITICAL' ? 'Critical Warning' : 'Action Required',
      detailedNotes: `[VOICE-TO-CAPA ${capa.capaTicketId}] ${capa.formalCapaTitle}: ${capa.formalCapaDescription} | Containment: ${capa.immediateContainment}${photoBase64 ? ' [PHOTO ATTACHED IN INDEXEDDB]' : ''}`
    });
  };

  const passedCount = activeChecklist.filter(c => c.checked).length;
  const cachedEvidenceCount = Object.values(evidenceMap).filter(
    e => e.sectorId === selectedSector && (e.photoBase64 || e.formalEnglishCapa || e.rawTranscript)
  ).length;

  const activeDefectMeta = defectCheckItem
    ? getVisualMetaForCheck(defectCheckItem.id, defectCheckItem.text)
    : null;
  const activeDefectEvidence = defectCheckItem
    ? evidenceMap[`${selectedSector}:${defectCheckItem.id}`] || null
    : null;

  return (
    <div
      id="sans-sector-checklist-section"
      className="bg-[#090d14] border-2 border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col gap-5 w-full"
    >
      {/* Top Visual Terminal Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between border-b border-slate-800 pb-4 gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-display text-2xl font-black text-white uppercase tracking-wide flex items-center gap-2">
              <CheckCircle2
                className={`w-6 h-6 ${
                  activeProfile.standard.includes('ISO') ? 'text-purple-400' : 'text-amber-400'
                }`}
              />
              <span>
                VISUAL TAP &amp; SNAP TERMINAL • {activeProfile.name}
              </span>
            </h3>
            <span className="font-mono-tabular text-xs font-black bg-amber-500/15 border border-amber-500/40 text-amber-300 px-3 py-1 rounded-xl">
              {passedCount} / {activeChecklist.length} PASSED
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono-tabular text-xs font-bold px-3 py-1 rounded-xl border bg-slate-900 text-slate-300 border-slate-700">
              <HardDrive className="w-3.5 h-3.5 text-sky-400" />
              <span>{cachedEvidenceCount} CACHED MEDIA</span>
            </span>
          </div>
          <p className="font-mono-tabular text-xs text-slate-400">
            Gloved-hand underground checks • {activeProfile.standard} ({activeProfile.authority})
          </p>
        </div>

        {/* Action Strip */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Pre-Shift Gate Clearance Trigger */}
          <button
            type="button"
            onClick={onOpenPreShiftGate}
            className={`min-h-[48px] px-3.5 rounded-xl border-2 font-mono-tabular text-xs font-black uppercase flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 ${
              dtraClearance
                ? 'bg-emerald-500/15 border-emerald-400 text-emerald-300 hover:bg-emerald-500/25'
                : 'bg-amber-500 text-slate-950 border-amber-300 hover:bg-amber-400'
            }`}
          >
            {dtraClearance ? <ShieldCheck className="w-4 h-4" /> : <QrCode className="w-4 h-4" />}
            <span>{dtraClearance ? `SHIFT CLEARED (${dtraClearance.shiftId})` : 'PRE-SHIFT GATE'}</span>
          </button>

          {/* Visual vs Text Mode Toggle */}
          <div className="flex bg-slate-900 border border-slate-700 rounded-xl p-1 gap-1">
            <button
              type="button"
              onClick={() => setViewLayout('visual')}
              className={`min-h-[40px] px-3 rounded-lg font-mono-tabular text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                viewLayout === 'visual' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
              <span>VISUAL</span>
            </button>
            <button
              type="button"
              onClick={() => setViewLayout('text')}
              className={`min-h-[40px] px-3 rounded-lg font-mono-tabular text-xs font-black uppercase flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                viewLayout === 'text' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              <List className="w-4 h-4" />
              <span>TEXT</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onExportChecklistPDF}
            id="btn-export-sector-checklist-pdf"
            className="min-h-[48px] text-xs font-mono-tabular font-bold text-slate-200 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl px-3.5 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4 text-amber-400" />
            <span>EXPORT PDF</span>
          </button>

          <button
            type="button"
            onClick={onPassAll}
            className="min-h-[48px] text-xs font-mono-tabular font-black text-emerald-300 hover:text-emerald-200 bg-emerald-500/15 border border-emerald-500/40 rounded-xl px-3.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            PASS ALL
          </button>

          <button
            type="button"
            onClick={onResetAll}
            className="min-h-[48px] text-xs font-mono-tabular font-black text-amber-300 hover:text-amber-200 bg-amber-500/15 border border-amber-500/40 rounded-xl px-3.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            RESET
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            className="min-h-[48px] text-xs font-mono-tabular font-bold text-slate-300 hover:text-white bg-slate-950 border border-slate-800 rounded-xl px-3.5 cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            {isChecklistCollapsed ? (
              <ChevronDown className="w-4 h-4 text-amber-400" />
            ) : (
              <ChevronUp className="w-4 h-4 text-amber-400" />
            )}
            <span>{isChecklistCollapsed ? 'EXPAND' : 'COLLAPSE'}</span>
          </button>
        </div>
      </div>

      {/* Interactive Thermal Gauge & WRAC/GCC Traffic-Light Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SubterraneanThermalDial onTempLogged={handleTempLogged} />
        <WracTrafficLightPanel onNavigateModule={onNavigateModule} />
      </div>

      {/* Tap & Snap Cards Grid (Default) OR Compact Text View */}
      {!isChecklistCollapsed && (
        viewLayout === 'visual' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 pt-1">
            {activeChecklist.map((item) => (
              <VisualTapSnapCard
                key={item.id}
                sectorId={selectedSector}
                item={item}
                evidence={evidenceMap[`${selectedSector}:${item.id}`]}
                onPass={handlePass}
                onFail={handleFail}
                onQuickPhoto={handleQuickPhoto}
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            {activeChecklist.map((item) => (
              <div
                key={item.id}
                onClick={() => onToggleCheckItem(item.id, !item.checked)}
                className={`flex items-start gap-3 p-4 rounded-2xl border-2 transition-all cursor-pointer select-none ${
                  item.checked
                    ? 'bg-emerald-950/30 border-emerald-500/50 text-slate-100'
                    : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                <div
                  className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                    item.checked
                      ? 'bg-emerald-500 border-emerald-300 text-slate-950 font-black'
                      : 'border-slate-600 bg-slate-900'
                  }`}
                >
                  {item.checked && '✓'}
                </div>
                <div className="flex-1 space-y-1.5">
                  <span className="text-xs leading-snug font-semibold block">{item.text}</span>
                  <span className="font-mono-tabular text-[10px] font-black uppercase text-amber-400">
                    {item.id.toUpperCase()} • {item.checked ? 'PASSED' : 'REQUIRED'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {/* Visual Defect Drawer (Camera + Multilingual Voice-to-CAPA) */}
      <VisualDefectDrawer
        isOpen={Boolean(defectCheckItem)}
        sectorId={selectedSector}
        siteId={siteId}
        checkItem={defectCheckItem}
        visualMeta={activeDefectMeta}
        existingEvidence={activeDefectEvidence}
        isEffectivelyOnline={isEffectivelyOnline}
        onClose={() => setDefectCheckItem(null)}
        onEvidenceUpdated={(rec) => {
          setEvidenceMap(prev => ({ ...prev, [rec.id]: rec }));
        }}
        onCommitCapaToLedger={handleCommitCapa}
      />
    </div>
  );
};
