import React, { useState, useEffect, useCallback } from 'react';
import {
  Thermometer,
  AlertOctagon,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  Minus,
  Plus,
  RefreshCw,
  ArrowRight,
  Lock
} from 'lucide-react';
import {
  fetchWracAssessments,
  fetchFmeaItems
} from '../services/riskManagementService';
import { WracAssessmentItem, FmeaItem } from '../types/riskManagementTypes';
import {
  saveVisualEvidenceOffline,
  getVisualEvidenceById
} from '../utils/offlineSync';

interface SubterraneanThermalDialProps {
  initialTempC?: number;
  onTempLogged?: (tempC: number, isBreach: boolean) => void;
  compact?: boolean;
}

export const SubterraneanThermalDial: React.FC<SubterraneanThermalDialProps> = ({
  initialTempC = 64.5,
  onTempLogged,
  compact = false
}) => {
  const [tempC, setTempC] = useState<number>(initialTempC);
  const [lastLoggedAt, setLastLoggedAt] = useState<string | null>(null);
  const [justLogged, setJustLogged] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const cached = await getVisualEvidenceById('ccp4_latest');
      if (mounted && cached && typeof cached.temperatureC === 'number') {
        setTempC(cached.temperatureC);
        setLastLoggedAt(new Date(cached.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const isBreach = tempC < 60;
  // Normalize temperature 20°C -> 90°C onto semi-circular 180-degree arc
  const clamped = Math.min(90, Math.max(20, tempC));
  const ratio = (clamped - 20) / 70;
  const thresholdRatio = (60 - 20) / 70;
  const radius = 78;
  const circumference = Math.PI * radius; // Semi-circle arc length
  const strokeDashoffset = circumference * (1 - ratio);

  // Needle endpoint
  const angleRad = Math.PI * (1 - ratio);
  const nx = 100 + Math.cos(angleRad) * 62;
  const ny = 96 - Math.sin(angleRad) * 62;

  // Threshold 60°C tick endpoint
  const tAngleRad = Math.PI * (1 - thresholdRatio);
  const tx1 = 100 + Math.cos(tAngleRad) * 66;
  const ty1 = 96 - Math.sin(tAngleRad) * 66;
  const tx2 = 100 + Math.cos(tAngleRad) * 88;
  const ty2 = 96 - Math.sin(tAngleRad) * 88;

  const updateTemp = async (nextTemp: number, commit = false) => {
    const rounded = Math.round(Math.min(95, Math.max(15, nextTemp)) * 10) / 10;
    setTempC(rounded);
    const breach = rounded < 60;

    if (commit) {
      await saveVisualEvidenceOffline({
        id: 'ccp4_latest',
        category: 'ccp4_thermal',
        temperatureC: rounded,
        status: breach ? 'FAIL' : 'PASS',
        updatedAt: Date.now(),
        syncedToServer: false
      });
      setLastLoggedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      setJustLogged(true);
      setTimeout(() => setJustLogged(false), 2500);
      if (onTempLogged) {
        onTempLogged(rounded, breach);
      }
    }
  };

  return (
    <div
      id="subterranean-thermal-dial"
      className={`rounded-3xl border-2 transition-colors ${
        compact ? 'p-4' : 'p-5 sm:p-6'
      } ${
        isBreach
          ? 'bg-rose-950/55 border-rose-500 shadow-lg shadow-rose-500/20'
          : 'bg-[#0c141d] border-emerald-500/60 shadow-lg shadow-emerald-500/10'
      }`}
    >
      {/* Header Status Row */}
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-10 h-10 rounded-xl border-2 flex items-center justify-center shrink-0 ${
              isBreach
                ? 'bg-rose-500 text-white border-rose-300 animate-pulse'
                : 'bg-emerald-500/20 text-emerald-400 border-emerald-400'
            }`}
          >
            {isBreach ? <AlertOctagon className="w-6 h-6" /> : <Thermometer className="w-6 h-6" />}
          </div>
          <div>
            <span className="font-mono-tabular text-[11px] font-black uppercase tracking-wider text-slate-300 block">
              SANS 10330 CCP #4 • THERMAL HOLD
            </span>
            <h4 className="font-display text-lg font-black uppercase text-white tracking-wide">
              SUBTERRANEAN HOT-HOLD GAUGE
            </h4>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-mono-tabular text-xs font-black uppercase whitespace-nowrap shrink-0 border-2 ${
            isBreach
              ? 'bg-rose-600 text-white border-rose-300 animate-pulse'
              : 'bg-emerald-500 text-slate-950 border-emerald-300'
          }`}
        >
          {isBreach ? (
            <>
              <AlertOctagon className="w-4 h-4" />
              <span>BREACH &lt; 60°C</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4" />
              <span>COMPLIANT &ge; 60°C</span>
            </>
          )}
        </span>
      </div>

      {/* Gauge Dial + Numeric Display */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-950/80 border border-slate-800 rounded-2xl p-4">
        <div className="relative w-52 h-32 shrink-0 flex flex-col items-center justify-end">
          <svg viewBox="0 0 200 112" className="w-full h-full overflow-visible" aria-hidden="true">
            {/* Track Arc */}
            <path
              d="M 22 96 A 78 78 0 0 1 178 96"
              fill="none"
              stroke="#1e293b"
              strokeWidth="16"
              strokeLinecap="round"
            />
            {/* Dynamic Colored Value Arc */}
            <path
              d="M 22 96 A 78 78 0 0 1 178 96"
              fill="none"
              stroke={isBreach ? '#f43f5e' : '#10b981'}
              strokeWidth="16"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
            />
            {/* Statutory 60°C Limit Tick */}
            <line
              x1={tx1}
              y1={ty1}
              x2={tx2}
              y2={ty2}
              stroke="#f59e0b"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <text
              x={tx2 + 6}
              y={ty2 - 2}
              fill="#fbbf24"
              fontSize="10"
              fontWeight="800"
              fontFamily="monospace"
            >
              60°C
            </text>
            {/* Gauge Needle */}
            <line
              x1="100"
              y1="96"
              x2={nx}
              y2={ny}
              stroke="#ffffff"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <circle cx="100" cy="96" r="8" fill={isBreach ? '#f43f5e' : '#10b981'} stroke="#fff" strokeWidth="2.5" />
          </svg>
        </div>

        <div className="flex-1 w-full space-y-3 text-center sm:text-left">
          <div className="flex items-baseline justify-center sm:justify-between gap-3">
            <span
              className={`font-mono-tabular text-4xl sm:text-5xl font-black tracking-tight ${
                isBreach ? 'text-rose-400' : 'text-emerald-400'
              }`}
            >
              {tempC.toFixed(1)}°C
            </span>
            <span className="font-mono-tabular text-xs font-bold text-slate-400">
              MIN LIMIT: 60.0°C
            </span>
          </div>

          {/* Slider */}
          <input
            aria-label="Subterranean CCP #4 Core Temperature"
            type="range"
            min={20}
            max={90}
            step={0.5}
            value={tempC}
            onChange={(e) => updateTemp(parseFloat(e.target.value), false)}
            className="w-full h-3 rounded-lg appearance-none cursor-pointer bg-slate-800 accent-amber-400"
          />

          {/* Gloved Controls + Quick Test Triggers */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => updateTemp(tempC - 1, false)}
              className="min-h-[48px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border-2 border-slate-700 text-white font-mono-tabular text-sm font-black flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Minus className="w-4 h-4" />
              <span>1°C</span>
            </button>
            <button
              type="button"
              onClick={() => updateTemp(tempC + 1, false)}
              className="min-h-[48px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border-2 border-slate-700 text-white font-mono-tabular text-sm font-black flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>1°C</span>
            </button>
            <button
              type="button"
              onClick={() => updateTemp(54.0, true)}
              className="min-h-[48px] px-3 rounded-xl bg-rose-950 hover:bg-rose-900 border border-rose-500/60 text-rose-200 font-mono-tabular text-[11px] font-black uppercase cursor-pointer whitespace-nowrap shrink-0"
            >
              54°C BREACH
            </button>
            <button
              type="button"
              onClick={() => updateTemp(65.0, true)}
              className="min-h-[48px] px-3 rounded-xl bg-emerald-950 hover:bg-emerald-900 border border-emerald-500/60 text-emerald-200 font-mono-tabular text-[11px] font-black uppercase cursor-pointer whitespace-nowrap shrink-0"
            >
              65°C SAFE
            </button>
            <button
              type="button"
              onClick={() => updateTemp(tempC, true)}
              className={`min-h-[48px] flex-1 px-4 rounded-xl font-mono-tabular text-xs font-black uppercase tracking-wider cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                justLogged
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              }`}
            >
              {justLogged ? 'LOGGED TO CACHE ✓' : 'LOG CCP #4'}
            </button>
          </div>
          {lastLoggedAt && (
            <p className="font-mono-tabular text-[11px] text-slate-400">
              Last cached underground reading: {lastLoggedAt}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

interface WracTrafficLightPanelProps {
  onNavigateModule?: (hash: '#wrac' | '#fmea') => void;
}

export const WracTrafficLightPanel: React.FC<WracTrafficLightPanelProps> = ({
  onNavigateModule
}) => {
  const [wracList, setWracList] = useState<WracAssessmentItem[]>([]);
  const [fmeaList, setFmeaList] = useState<FmeaItem[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadMetrics = useCallback(async () => {
    setRefreshing(true);
    try {
      const [wracs, fmeas] = await Promise.all([
        fetchWracAssessments(),
        fetchFmeaItems()
      ]);
      setWracList(wracs);
      setFmeaList(fmeas);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics]);

  // Determine highest active initial WRAC score (where not yet closed) & FMEA GCC lockouts
  const activeCriticalWracs = wracList.filter(
    w => w.initialRiskScore >= 17 && w.autoCapaStatus !== 'CR91_SIGNED_OFF'
  );
  const highestWracScore = wracList.reduce(
    (max, w) => Math.max(max, w.initialRiskScore || 0),
    0
  );
  const activeGccLockouts = fmeaList.filter(
    f => (f.rpn >= 200 || f.severity >= 8) && f.isStatutoryLockedOut !== false && !f.gccClearedAt
  );
  const highestRpn = fmeaList.reduce((max, f) => Math.max(max, f.rpn || 0), 0);
  const highestSeverity = fmeaList.reduce((max, f) => Math.max(max, f.severity || 0), 0);

  // Traffic Light Status Logic: GREEN = Cleared, AMBER = Supervisor Review, RED = Hard GCC Lockout
  let signalState: 'GREEN' | 'AMBER' | 'RED' = 'GREEN';
  if (activeGccLockouts.length > 0 || activeCriticalWracs.length > 0 || highestRpn >= 200 || highestSeverity >= 8) {
    signalState = 'RED';
  } else if (highestWracScore >= 10 || highestRpn >= 100) {
    signalState = 'AMBER';
  }

  return (
    <div
      id="wrac-gcc-traffic-light"
      className={`rounded-3xl border-2 p-5 sm:p-6 transition-colors ${
        signalState === 'RED'
          ? 'bg-rose-950/50 border-rose-500 shadow-lg shadow-rose-500/15'
          : signalState === 'AMBER'
          ? 'bg-amber-950/40 border-amber-500'
          : 'bg-emerald-950/40 border-emerald-500'
      }`}
    >
      <div className="flex items-center justify-between gap-3 mb-4">
        <div>
          <span className="font-mono-tabular text-[11px] font-black uppercase tracking-wider text-slate-300 block">
            WRAC 5x5 &amp; FMEA STATUTORY CLEARANCE
          </span>
          <h4 className="font-display text-lg font-black uppercase text-white tracking-wide">
            LIVE GCC ENGINEER LOCKOUT BEACON
          </h4>
        </div>
        <button
          type="button"
          onClick={loadMetrics}
          aria-label="Refresh WRAC and FMEA signals"
          className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Physical 3-Lamp Traffic Light Housing + Unmistakable Icon/Text Readout */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 bg-slate-950/85 border border-slate-800 rounded-2xl p-4">
        {/* 3-Lamp Beacon Column */}
        <div className="flex sm:flex-col items-center justify-center gap-2.5 bg-slate-900 border-2 border-slate-700 rounded-2xl p-3 shrink-0">
          {/* RED LAMP */}
          <div
            title="Hard GCC Lockout (RPN >= 200, Sev >= 8, or WRAC >= 17)"
            className={`w-10 h-10 rounded-full border-2 flex items-center justify-center ${
              signalState === 'RED'
                ? 'bg-rose-500 border-rose-200 text-white shadow-[0_0_20px_rgba(244,63,94,0.85)]'
                : 'bg-rose-950/40 border-rose-900/50 text-rose-900'
            }`}
          >
            <Lock className="w-5 h-5" />
          </div>
          {/* AMBER LAMP */}
          <div
            title="Supervisor Review Required"
            className={`w-10 h-10 rounded-full border-2 flex items-center justify-center ${
              signalState === 'AMBER'
                ? 'bg-amber-400 border-amber-100 text-slate-950 shadow-[0_0_18px_rgba(251,191,36,0.75)]'
                : 'bg-amber-950/40 border-amber-900/50 text-amber-900'
            }`}
          >
            <ShieldAlert className="w-5 h-5" />
          </div>
          {/* GREEN LAMP */}
          <div
            title="Cleared to Operate"
            className={`w-10 h-10 rounded-full border-2 flex items-center justify-center ${
              signalState === 'GREEN'
                ? 'bg-emerald-400 border-emerald-100 text-slate-950 shadow-[0_0_18px_rgba(16,185,129,0.75)]'
                : 'bg-emerald-950/40 border-emerald-900/50 text-emerald-900'
            }`}
          >
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>

        {/* Status Details + Metrics */}
        <div className="flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl font-mono-tabular text-xs font-black uppercase border-2 ${
                signalState === 'RED'
                  ? 'bg-rose-600 text-white border-rose-300'
                  : signalState === 'AMBER'
                  ? 'bg-amber-400 text-slate-950 border-amber-200'
                  : 'bg-emerald-500 text-slate-950 border-emerald-200'
              }`}
            >
              {signalState === 'RED' && <Lock className="w-4 h-4" />}
              {signalState === 'AMBER' && <ShieldAlert className="w-4 h-4" />}
              {signalState === 'GREEN' && <ShieldCheck className="w-4 h-4" />}
              <span>
                {signalState === 'RED'
                  ? 'RED: HARD GCC LOCKOUT'
                  : signalState === 'AMBER'
                  ? 'AMBER: SUPERVISOR REVIEW'
                  : 'GREEN: CLEARED TO OPERATE'}
              </span>
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 font-mono-tabular">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-center">
              <span className="text-[10px] text-slate-400 font-bold block">PEAK WRAC</span>
              <span
                className={`text-lg font-black ${
                  highestWracScore >= 17 ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {highestWracScore}/25
              </span>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-center">
              <span className="text-[10px] text-slate-400 font-bold block">PEAK RPN</span>
              <span
                className={`text-lg font-black ${
                  highestRpn >= 200 ? 'text-rose-400' : 'text-amber-400'
                }`}
              >
                {highestRpn}
              </span>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-center">
              <span className="text-[10px] text-slate-400 font-bold block">LOCKOUTS</span>
              <span
                className={`text-lg font-black ${
                  activeGccLockouts.length > 0 ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {activeGccLockouts.length}
              </span>
            </div>
          </div>

          {onNavigateModule && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigateModule('#wrac')}
                className="min-h-[44px] flex-1 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-amber-500/40 text-amber-300 font-mono-tabular text-xs font-black uppercase flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>WRAC 5x5</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigateModule('#fmea')}
                className="min-h-[44px] flex-1 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-rose-500/40 text-rose-300 font-mono-tabular text-xs font-black uppercase flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>FMEA LOCKOUTS</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
