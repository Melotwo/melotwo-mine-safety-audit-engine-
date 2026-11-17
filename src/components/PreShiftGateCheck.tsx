import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import {
  ShieldCheck,
  CheckCircle2,
  QrCode,
  ArrowRight,
  RotateCcw,
  HardHat,
  Flame,
  Wrench,
  Lock,
  WifiOff,
  Check
} from 'lucide-react';
import { AssetSchematicSvg } from './UndergroundSvgSchematics';
import {
  saveVisualEvidenceOffline,
  getVisualEvidenceById,
  VisualCheckEvidenceRecord
} from '../utils/offlineSync';

export interface DtraGateClearanceData {
  clearedAt: string;
  shiftId: string;
  shaftName: string;
  ppeReady: boolean;
  gasReady: boolean;
  equipmentReady: boolean;
  qrDataUrl: string;
  sealHash: string;
}

interface PreShiftGateCheckProps {
  shaftName?: string;
  isEffectivelyOnline: boolean;
  onCleared: (clearance: DtraGateClearanceData) => void;
  onSkipToSurface?: () => void;
}

async function computeClearanceSha256(payload: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const encoded = new TextEncoder().encode(payload);
      const hashBuf = await crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(hashBuf))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, 24)
        .toUpperCase();
    }
  } catch {
    // Fallback deterministic hex stamp when crypto.subtle is unavailable
  }
  let acc = 0;
  for (let i = 0; i < payload.length; i++) {
    acc = (acc * 31 + payload.charCodeAt(i)) >>> 0;
  }
  return `M2DTRA${acc.toString(16).toUpperCase().padStart(10, '0')}SHA`;
}

export const PreShiftGateCheck: React.FC<PreShiftGateCheckProps> = ({
  shaftName = 'Shaft 4 • Stope 44-East',
  isEffectivelyOnline,
  onCleared,
  onSkipToSurface
}) => {
  const [ppeReady, setPpeReady] = useState(false);
  const [gasReady, setGasReady] = useState(false);
  const [equipmentReady, setEquipmentReady] = useState(false);
  const [selectedShaft, setSelectedShaft] = useState(shaftName);
  const [shiftCode, setShiftCode] = useState<'DAY-06H' | 'AFT-14H' | 'NGT-22H'>('DAY-06H');
  const [clearance, setClearance] = useState<DtraGateClearanceData | null>(null);
  const [generating, setGenerating] = useState(false);

  // Hydrate cached offline DTRA clearance badge on launch
  useEffect(() => {
    let mounted = true;
    (async () => {
      const cached = await getVisualEvidenceById('dtra_gate_clearance');
      if (mounted && cached?.dtraGateData) {
        setClearance(cached.dtraGateData);
        setPpeReady(cached.dtraGateData.ppeReady);
        setGasReady(cached.dtraGateData.gasReady);
        setEquipmentReady(cached.dtraGateData.equipmentReady);
        setSelectedShaft(cached.dtraGateData.shaftName);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const allStepsReady = ppeReady && gasReady && equipmentReady;
  const completedStepsCount = [ppeReady, gasReady, equipmentReady].filter(Boolean).length;

  // Automatically seal QR clearance badge once all 3 icons are tapped
  useEffect(() => {
    if (!allStepsReady || clearance || generating) return;

    let cancelled = false;
    setGenerating(true);

    (async () => {
      const clearedAt = new Date().toISOString();
      const shiftId = `DTRA-${shiftCode}-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`;
      const rawPayload = `${shiftId}|${selectedShaft}|PPE=1|GAS=1|EQUIP=1|${clearedAt}`;
      const sealHash = await computeClearanceSha256(rawPayload);

      const qrPayload = JSON.stringify({
        engine: 'MeloTwo-DTRA-v2',
        status: 'SHIFT_CLEARED',
        shiftId,
        shaft: selectedShaft,
        checks: { ppe: true, gas: true, equipment: true },
        seal: sealHash,
        ts: clearedAt
      });

      let qrDataUrl = '';
      try {
        qrDataUrl = await QRCode.toDataURL(qrPayload, {
          width: 220,
          margin: 1,
          color: { dark: '#022c22', light: '#d1fae5' }
        });
      } catch {
        qrDataUrl = '';
      }

      if (cancelled) return;

      const data: DtraGateClearanceData = {
        clearedAt,
        shiftId,
        shaftName: selectedShaft,
        ppeReady: true,
        gasReady: true,
        equipmentReady: true,
        qrDataUrl,
        sealHash
      };

      const record: VisualCheckEvidenceRecord = {
        id: 'dtra_gate_clearance',
        category: 'dtra_gate',
        status: 'PASS',
        dtraGateData: data,
        updatedAt: Date.now(),
        syncedToServer: isEffectivelyOnline
      };

      await saveVisualEvidenceOffline(record);
      try {
        localStorage.setItem('melotwo_dtra_shift_cleared', JSON.stringify(data));
      } catch {
        // Ignore storage quota errors
      }

      setClearance(data);
      setGenerating(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [allStepsReady, clearance, generating, shiftCode, selectedShaft, isEffectivelyOnline]);

  const handleResetGate = async () => {
    setClearance(null);
    setPpeReady(false);
    setGasReady(false);
    setEquipmentReady(false);
    try {
      localStorage.removeItem('melotwo_dtra_shift_cleared');
    } catch {
      // Ignore
    }
    await saveVisualEvidenceOffline({
      id: 'dtra_gate_clearance',
      category: 'dtra_gate',
      status: 'PENDING',
      updatedAt: Date.now(),
      syncedToServer: false
    });
  };

  const gateSteps = [
    {
      id: 'ppe',
      stepNum: '01',
      title: 'PPE READINESS',
      cue: 'HARDHAT • CAP LAMP • P3 MASK',
      standard: 'SANS 10049',
      assetType: 'respirator_ppe' as const,
      icon: HardHat,
      ready: ppeReady,
      toggle: () => {
        if (clearance) setClearance(null);
        setPpeReady(prev => !prev);
      }
    },
    {
      id: 'gas',
      stepNum: '02',
      title: 'GAS / AIR CHECK',
      cue: 'CH4 < 1.0% • AIRFLOW OK',
      standard: 'SANS 10108',
      assetType: 'methane_gas' as const,
      icon: Flame,
      ready: gasReady,
      toggle: () => {
        if (clearance) setClearance(null);
        setGasReady(prev => !prev);
      }
    },
    {
      id: 'equip',
      stepNum: '03',
      title: 'EQUIPMENT INTEGRITY',
      cue: 'EX-D BOLTS • LOTO CLEAR',
      standard: 'MHSA SEC 21',
      assetType: 'flameproof_box' as const,
      icon: Wrench,
      ready: equipmentReady,
      toggle: () => {
        if (clearance) setClearance(null);
        setEquipmentReady(prev => !prev);
      }
    }
  ];

  return (
    <section
      id="pre-shift-dtra-gate"
      className="bg-[#090d14] border-2 border-slate-800 rounded-3xl p-5 sm:p-7 shadow-2xl space-y-6"
    >
      {/* Top Gate Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div className="flex items-center gap-3.5">
          <div
            className={`w-14 h-14 rounded-2xl border-2 flex items-center justify-center shrink-0 ${
              clearance
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                : 'bg-amber-500/15 border-amber-500/50 text-amber-400'
            }`}
          >
            {clearance ? <ShieldCheck className="w-8 h-8" /> : <QrCode className="w-8 h-8" />}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono-tabular text-[11px] font-black uppercase tracking-widest text-amber-400">
                PRE-SHIFT VISUAL DTRA GATE
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] font-mono-tabular font-bold text-slate-300">
                {!isEffectivelyOnline ? (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                    <span>OFFLINE READY (INDEXEDDB)</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5 text-emerald-400" />
                    <span>CACHE LOCKED OFFLINE</span>
                  </>
                )}
              </span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-black uppercase tracking-tight text-white mt-0.5">
              TAP ALL 3 GATE ICONS TO CLEAR SHIFT
            </h2>
          </div>
        </div>

        {/* Shaft & Shift Code Quick Selectors + Progress Counter */}
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Select Shaft Section"
            value={selectedShaft}
            onChange={(e) => {
              setSelectedShaft(e.target.value);
              setClearance(null);
            }}
            className="min-h-[48px] bg-slate-900 border-2 border-slate-700 text-white text-xs font-mono-tabular font-bold rounded-xl px-3.5 focus:outline-none focus:border-amber-400"
          >
            <option value="Shaft 4 • Stope 44-East">Shaft 4 • Stope 44-East</option>
            <option value="Shaft 2 • 84 Level Decline">Shaft 2 • 84 Level Decline</option>
            <option value="Substation 11kV • North">Substation 11kV • North</option>
            <option value="Surface Canteen • CCP #4">Surface Canteen • CCP #4</option>
          </select>

          <div className="flex bg-slate-900 border-2 border-slate-800 rounded-xl p-1 gap-1">
            {(['DAY-06H', 'AFT-14H', 'NGT-22H'] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => {
                  setShiftCode(code);
                  setClearance(null);
                }}
                className={`min-h-[40px] px-3 rounded-lg font-mono-tabular text-xs font-black whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  shiftCode === code
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {code}
              </button>
            ))}
          </div>

          <div className="min-h-[48px] px-4 rounded-xl bg-slate-900 border-2 border-slate-700 flex items-center gap-2 font-mono-tabular text-sm font-black text-white whitespace-nowrap shrink-0">
            <span className={allStepsReady ? 'text-emerald-400' : 'text-amber-400'}>
              {completedStepsCount} / 3
            </span>
            <span className="text-slate-400 text-xs">READY</span>
          </div>
        </div>
      </div>

      {/* 3 Giant Gloved-Hand Tap Steps */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {gateSteps.map((step) => {
          const IconComp = step.icon;
          return (
            <button
              key={step.id}
              type="button"
              onClick={step.toggle}
              className={`min-h-[196px] p-5 rounded-2xl border-2 text-left flex flex-col justify-between transition-all cursor-pointer select-none active:scale-[0.98] ${
                step.ready
                  ? 'bg-emerald-950/60 border-emerald-400 shadow-lg shadow-emerald-500/15'
                  : 'bg-[#111827] border-slate-700 hover:border-amber-400/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <span className="font-mono-tabular text-xs font-black px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-slate-300">
                  STEP {step.stepNum} • {step.standard}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-mono-tabular font-black uppercase ${
                    step.ready
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300 border border-slate-600'
                  }`}
                >
                  {step.ready ? (
                    <>
                      <Check className="w-4 h-4 stroke-[3]" />
                      <span>OK</span>
                    </>
                  ) : (
                    <span>TAP TO VERIFY</span>
                  )}
                </span>
              </div>

              <div className="flex items-center gap-4 my-3">
                <div
                  className={`p-2 rounded-2xl border-2 shrink-0 ${
                    step.ready
                      ? 'bg-emerald-900/50 border-emerald-400/60'
                      : 'bg-slate-950 border-slate-700'
                  }`}
                >
                  <AssetSchematicSvg assetType={step.assetType} className="w-16 h-16" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-slate-300 mb-1">
                    <IconComp
                      className={`w-5 h-5 shrink-0 ${
                        step.ready ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    />
                    <span className="font-display text-xl font-black uppercase tracking-wide text-white truncate">
                      {step.title}
                    </span>
                  </div>
                  <span className="font-mono-tabular text-xs font-bold text-slate-300 block">
                    {step.cue}
                  </span>
                </div>
              </div>

              <div
                className={`w-full min-h-[48px] rounded-xl flex items-center justify-center gap-2 font-mono-tabular text-sm font-black uppercase tracking-wider border-2 ${
                  step.ready
                    ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                    : 'bg-slate-900 text-amber-300 border-amber-500/40'
                }`}
              >
                {step.ready ? (
                  <>
                    <CheckCircle2 className="w-5 h-5" />
                    <span>VERIFIED READY</span>
                  </>
                ) : (
                  <span>TAP TO CONFIRM OK</span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Clearance QR Badge OR Action Prompt */}
      {clearance ? (
        <div className="bg-emerald-950/60 border-2 border-emerald-400 rounded-2xl p-5 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row items-center gap-5 text-center sm:text-left">
            <div className="p-2.5 bg-emerald-100 rounded-2xl border-2 border-emerald-400 shrink-0 shadow-lg">
              {clearance.qrDataUrl ? (
                <img
                  src={clearance.qrDataUrl}
                  alt="Pre-Shift Cleared QR Badge"
                  className="w-32 h-32 rounded-lg"
                />
              ) : (
                <QrCode className="w-32 h-32 text-emerald-950" />
              )}
            </div>
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-emerald-500 text-slate-950 font-mono-tabular text-xs font-black uppercase tracking-wider">
                <CheckCircle2 className="w-4 h-4" />
                <span>SHIFT CLEARED • DTRA ACTIVE</span>
              </div>
              <h3 className="font-display text-2xl sm:text-3xl font-black uppercase text-white tracking-wide">
                {clearance.shaftName}
              </h3>
              <p className="font-mono-tabular text-xs font-bold text-emerald-200">
                SHIFT ID: {clearance.shiftId} • SEAL: {clearance.sealHash}
              </p>
              <p className="font-mono-tabular text-[11px] text-emerald-300/90">
                SAVED TO INDEXEDDB OFFLINE VAULT AT {new Date(clearance.clearedAt).toLocaleTimeString()}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto">
            <button
              type="button"
              onClick={handleResetGate}
              className="min-h-[56px] px-5 rounded-2xl bg-slate-900 hover:bg-slate-800 border-2 border-slate-700 text-slate-200 font-mono-tabular text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              <span>RE-RUN GATE</span>
            </button>
            <button
              type="button"
              onClick={() => onCleared(clearance)}
              className="min-h-[56px] px-7 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono-tabular text-sm font-black uppercase tracking-wider flex items-center justify-center gap-2.5 shadow-xl shadow-emerald-500/20 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>ENTER UNDERGROUND TERMINAL</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
          <div className="flex items-center gap-3 text-slate-300 text-xs font-mono-tabular font-bold">
            <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0" />
            <span>
              Tap all 3 safety gates above to generate your offline Shift Clearance QR stamp.
            </span>
          </div>
          {onSkipToSurface && (
            <button
              type="button"
              onClick={onSkipToSurface}
              className="min-h-[44px] px-4 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white font-mono-tabular text-xs font-bold uppercase tracking-wider cursor-pointer whitespace-nowrap shrink-0"
            >
              Supervisor Surface View →
            </button>
          )}
        </div>
      )}
    </section>
  );
};
