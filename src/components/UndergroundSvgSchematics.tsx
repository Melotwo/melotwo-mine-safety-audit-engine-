import React from 'react';

export type UndergroundAssetType =
  | 'methane_gas'
  | 'flameproof_box'
  | 'ventilation_fan'
  | 'respirator_ppe'
  | 'lv_switchboard'
  | 'isolator_seal'
  | 'earth_leakage'
  | 'thermal_probe'
  | 'sanitation_pump'
  | 'cold_storage'
  | 'fall_harness'
  | 'wire_rope'
  | 'ai_override'
  | 'scada_firewall'
  | 'privacy_shield';

export interface VisualChecklistMeta {
  assetType: UndergroundAssetType;
  shortLabel: string;
  standardTag: string;
  compliantCue: string;
  defectCue: string;
}

export const CHECKLIST_VISUAL_META: Record<string, VisualChecklistMeta> = {
  // Mining (SANS 10108)
  min1: {
    assetType: 'methane_gas',
    shortLabel: 'CH4 Gas < 1.0%',
    standardTag: 'SANS 10108',
    compliantCue: 'CH4 < 1.0%',
    defectCue: 'CH4 >= 1.0% ALARM'
  },
  min2: {
    assetType: 'flameproof_box',
    shortLabel: 'Ex-d Flange Bolts',
    standardTag: 'SANS 10108',
    compliantCue: 'ALL BOLTS LOCKED',
    defectCue: 'MISSING BOLT / GAP'
  },
  min3: {
    assetType: 'ventilation_fan',
    shortLabel: 'Shaft Airflow',
    standardTag: 'MHSA / SANS 10108',
    compliantCue: 'FAN FLOW ACTIVE',
    defectCue: 'DUCT STALLED'
  },
  min4: {
    assetType: 'respirator_ppe',
    shortLabel: 'Hardhat & P3 Mask',
    standardTag: 'SANS 10049',
    compliantCue: 'SEALED + LAMP ON',
    defectCue: 'CRACK / NO FILTER'
  },
  // Electrical (SANS 10142-1)
  elec1: {
    assetType: 'lv_switchboard',
    shortLabel: '1.0m Panel Clear',
    standardTag: 'SANS 10142-1',
    compliantCue: '1.0m ZONE CLEAR',
    defectCue: 'PANEL BLOCKED'
  },
  elec2: {
    assetType: 'lv_switchboard',
    shortLabel: 'DB Door & Locks',
    standardTag: 'SANS 10142-1',
    compliantCue: 'DOOR LATCHED',
    defectCue: 'DOOR OPEN / LIVE'
  },
  elec3: {
    assetType: 'isolator_seal',
    shortLabel: 'IP65 Isolator Seal',
    standardTag: 'SANS 10142-1',
    compliantCue: 'DRY / SEALED',
    defectCue: 'STEAM / LEAKAGE'
  },
  elec4: {
    assetType: 'earth_leakage',
    shortLabel: 'Earth Trip < 0.3s',
    standardTag: 'SANS 10142-1',
    compliantCue: 'LOOP < 0.3s TRIP',
    defectCue: 'OPEN EARTH FAULT'
  },
  // Catering (SANS 10330 CCP #4)
  cat1: {
    assetType: 'cold_storage',
    shortLabel: 'Chiller < 4.0°C',
    standardTag: 'SANS 10330',
    compliantCue: 'TEMP <= 4.0°C',
    defectCue: 'WARM > 4.0°C'
  },
  cat2: {
    assetType: 'sanitation_pump',
    shortLabel: 'Sanitizer Pump',
    standardTag: 'SANS 10049',
    compliantCue: 'RESERVOIR FULL',
    defectCue: 'EMPTY / DRY'
  },
  cat3: {
    assetType: 'thermal_probe',
    shortLabel: 'CCP #4 Hot >= 60°C',
    standardTag: 'SANS 10330 CCP #4',
    compliantCue: 'CORE >= 60°C',
    defectCue: 'DROP < 60°C'
  },
  cat4: {
    assetType: 'cold_storage',
    shortLabel: 'Raw / Cooked Split',
    standardTag: 'SANS 10330',
    compliantCue: 'BARRIER SEALED',
    defectCue: 'CROSS-CONTAM'
  },
  // SHEQ (SANS 10049)
  sheq1: {
    assetType: 'ventilation_fan',
    shortLabel: 'Dust < 10mg/m3',
    standardTag: 'SANS 10049',
    compliantCue: 'DUST IN LIMITS',
    defectCue: 'HIGH PARTICULATE'
  },
  sheq2: {
    assetType: 'respirator_ppe',
    shortLabel: 'Goggles & PPE Stock',
    standardTag: 'SANS 10049',
    compliantCue: 'LENS INTACT',
    defectCue: 'CRACKED / NONE'
  },
  sheq3: {
    assetType: 'respirator_ppe',
    shortLabel: 'Sec 16(2) Permit',
    standardTag: 'MHSA 16(2)',
    compliantCue: 'BADGE ACTIVE',
    defectCue: 'EXPIRED PERMIT'
  },
  sheq4: {
    assetType: 'sanitation_pump',
    shortLabel: 'Wash Station Alarm',
    standardTag: 'SANS 10049',
    compliantCue: 'FLUID ALARM OK',
    defectCue: 'EMPTY / FAULT'
  },
  // Lifting (SANS 10375)
  lift1: {
    assetType: 'wire_rope',
    shortLabel: 'Wire Rope Strands',
    standardTag: 'SANS 10375',
    compliantCue: 'STRANDS INTACT',
    defectCue: 'FRAYED > 5%'
  },
  lift2: {
    assetType: 'fall_harness',
    shortLabel: 'EN 362 Carabiner',
    standardTag: 'SANS 10375',
    compliantCue: 'GATE LOCKED',
    defectCue: 'GATE JAMMED'
  },
  lift3: {
    assetType: 'wire_rope',
    shortLabel: '10T Gantry Load',
    standardTag: 'SANS 10375',
    compliantCue: 'CERT VALID',
    defectCue: 'OVERDUE LOAD TEST'
  },
  lift4: {
    assetType: 'fall_harness',
    shortLabel: 'Height Harness',
    standardTag: 'SANS 10375',
    compliantCue: 'STITCHING SOLID',
    defectCue: 'TORN WEBBING'
  },
  // ISO 42001 / 27001 / 27701
  ai1: {
    assetType: 'ai_override',
    shortLabel: 'PDS Drift < 2.0%',
    standardTag: 'ISO 42001',
    compliantCue: 'DRIFT < 2.0%',
    defectCue: 'SENSOR DRIFT'
  },
  ai2: {
    assetType: 'privacy_shield',
    shortLabel: 'POPIA PII Scrub',
    standardTag: 'ISO 42001 / 27701',
    compliantCue: 'PII MASKED',
    defectCue: 'RAW PII LEAK'
  },
  ai3: {
    assetType: 'ai_override',
    shortLabel: 'E-Stop < 100ms',
    standardTag: 'ISO 42001 Cl 8.4',
    compliantCue: 'OVERRIDE ARMED',
    defectCue: 'DELAY > 100ms'
  },
  ai4: {
    assetType: 'ai_override',
    shortLabel: 'AIMS Impact Log',
    standardTag: 'ISO 42001 Cl 6',
    compliantCue: 'LOG SEALED',
    defectCue: 'UNLOGGED AI'
  },
  sec1: {
    assetType: 'scada_firewall',
    shortLabel: 'Zero-Trust RBAC',
    standardTag: 'ISO 27001 A.5.15',
    compliantCue: 'MFA LOCKED',
    defectCue: 'OPEN CREDENTIAL'
  },
  sec2: {
    assetType: 'scada_firewall',
    shortLabel: 'SCADA OT Air-Gap',
    standardTag: 'ISO 27001 A.8.20',
    compliantCue: 'DMZ ISOLATED',
    defectCue: 'PORT 22 EXPOSED'
  },
  sec3: {
    assetType: 'privacy_shield',
    shortLabel: 'SHA-256 OEM Seal',
    standardTag: 'ISO 27001 A.8.24',
    compliantCue: 'HASH VERIFIED',
    defectCue: 'SEAL TAMPERED'
  },
  sec4: {
    assetType: 'scada_firewall',
    shortLabel: 'Ransomware < 1h',
    standardTag: 'ISO 27001 A.5.24',
    compliantCue: 'BACKUP TESTED',
    defectCue: 'NO DR RUNBOOK'
  },
  priv1: {
    assetType: 'privacy_shield',
    shortLabel: 'Silicosis Biometric',
    standardTag: 'ISO 27701 / POPIA',
    compliantCue: 'CONSENT VALID',
    defectCue: 'UNCONSENTED PII'
  },
  priv2: {
    assetType: 'privacy_shield',
    shortLabel: 'PII Hash Stream',
    standardTag: 'ISO 27701 Cl 6.5',
    compliantCue: 'HASHED STREAM',
    defectCue: 'PLAIN TEXT ID'
  },
  priv3: {
    assetType: 'scada_firewall',
    shortLabel: 'SADC Flow Sec 72',
    standardTag: 'ISO 27701 Cl 7.2',
    compliantCue: 'CORRIDOR LOCKED',
    defectCue: 'UNBOUND EXPORT'
  },
  priv4: {
    assetType: 'privacy_shield',
    shortLabel: '72h Breach Drill',
    standardTag: 'ISO 27701 Cl 8.3',
    compliantCue: 'DSAR READY',
    defectCue: 'BROKEN ALERT'
  }
};

export function getVisualMetaForCheck(checkId: string, text: string): VisualChecklistMeta {
  if (CHECKLIST_VISUAL_META[checkId]) {
    return CHECKLIST_VISUAL_META[checkId];
  }
  const lower = text.toLowerCase();
  if (lower.includes('flameproof') || lower.includes('ex-d') || lower.includes('bolt')) {
    return CHECKLIST_VISUAL_META.min2;
  }
  if (lower.includes('methane') || lower.includes('gas')) {
    return CHECKLIST_VISUAL_META.min1;
  }
  if (lower.includes('ventilation') || lower.includes('airflow')) {
    return CHECKLIST_VISUAL_META.min3;
  }
  if (lower.includes('switchboard') || lower.includes('isolator') || lower.includes('egress') || lower.includes('panel')) {
    return CHECKLIST_VISUAL_META.elec2;
  }
  if (lower.includes('earth')) {
    return CHECKLIST_VISUAL_META.elec4;
  }
  if (lower.includes('temp') || lower.includes('ccp') || lower.includes('thermal')) {
    return CHECKLIST_VISUAL_META.cat3;
  }
  if (lower.includes('rope') || lower.includes('gantry')) {
    return CHECKLIST_VISUAL_META.lift1;
  }
  if (lower.includes('harness') || lower.includes('carabiner')) {
    return CHECKLIST_VISUAL_META.lift2;
  }
  return CHECKLIST_VISUAL_META.min4;
}

/**
 * Bold industrial asset SVG schematic designed for low-light underground legibility.
 */
export const AssetSchematicSvg: React.FC<{
  assetType: UndergroundAssetType;
  className?: string;
}> = ({ assetType, className = 'w-16 h-16' }) => {
  switch (assetType) {
    case 'flameproof_box':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <rect x="12" y="14" width="56" height="52" rx="6" fill="#111827" stroke="#F59E0B" strokeWidth="3" />
          <rect x="20" y="22" width="40" height="36" rx="3" fill="#1E293B" stroke="#94A3B8" strokeWidth="2" />
          {/* Flange Bolts */}
          <circle cx="17" cy="19" r="2.8" fill="#FBBF24" />
          <circle cx="40" cy="18" r="2.8" fill="#FBBF24" />
          <circle cx="63" cy="19" r="2.8" fill="#FBBF24" />
          <circle cx="17" cy="61" r="2.8" fill="#FBBF24" />
          <circle cx="40" cy="62" r="2.8" fill="#FBBF24" />
          <circle cx="63" cy="61" r="2.8" fill="#FBBF24" />
          <circle cx="16" cy="40" r="2.8" fill="#FBBF24" />
          <circle cx="64" cy="40" r="2.8" fill="#FBBF24" />
          {/* Ex-d Triangle */}
          <path d="M40 28L51 48H29L40 28Z" fill="#F59E0B" fillOpacity="0.2" stroke="#F59E0B" strokeWidth="2.5" strokeLinejoin="round" />
          <text x="40" y="45" textAnchor="middle" fill="#FDE68A" fontSize="9" fontWeight="800" fontFamily="monospace">Ex</text>
        </svg>
      );

    case 'lv_switchboard':
    case 'isolator_seal':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <rect x="14" y="10" width="52" height="60" rx="5" fill="#111827" stroke="#38BDF8" strokeWidth="3" />
          <line x1="40" y1="10" x2="40" y2="70" stroke="#334155" strokeWidth="2" />
          <rect x="20" y="18" width="14" height="10" rx="2" fill="#0F172A" stroke="#10B981" strokeWidth="2" />
          <rect x="46" y="18" width="14" height="10" rx="2" fill="#0F172A" stroke="#EF4444" strokeWidth="2" />
          {/* High Voltage Lightning */}
          <path d="M42 33L33 47H41L38 59L49 44H41L42 33Z" fill="#FACC15" stroke="#FEF08A" strokeWidth="1.2" strokeLinejoin="round" />
          {/* Isolator Handle */}
          <rect x="21" y="42" width="8" height="18" rx="2" fill="#EF4444" stroke="#FCA5A5" strokeWidth="1.5" />
        </svg>
      );

    case 'earth_leakage':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <circle cx="40" cy="40" r="28" fill="#111827" stroke="#22D3EE" strokeWidth="3" />
          <line x1="40" y1="20" x2="40" y2="42" stroke="#10B981" strokeWidth="4" strokeLinecap="round" />
          <line x1="22" y1="42" x2="58" y2="42" stroke="#10B981" strokeWidth="4" strokeLinecap="round" />
          <line x1="28" y1="50" x2="52" y2="50" stroke="#10B981" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="34" y1="58" x2="46" y2="58" stroke="#10B981" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );

    case 'respirator_ppe':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          {/* Mining Hardhat */}
          <path d="M18 38C18 23 28 14 40 14C52 14 62 23 62 38H18Z" fill="#F59E0B" stroke="#FEF3C7" strokeWidth="2.5" />
          <path d="M13 38H67" stroke="#FBBF24" strokeWidth="4" strokeLinecap="round" />
          {/* Cap Lamp */}
          <rect x="33" y="21" width="14" height="10" rx="2" fill="#0F172A" stroke="#E2E8F0" strokeWidth="2" />
          <circle cx="40" cy="26" r="3" fill="#38BDF8" />
          {/* P3 Respirator Mask */}
          <path d="M26 46H54L49 64C45 67 35 67 31 64L26 46Z" fill="#1E293B" stroke="#38BDF8" strokeWidth="2.5" strokeLinejoin="round" />
          <circle cx="31" cy="56" r="5.5" fill="#0F172A" stroke="#10B981" strokeWidth="2" />
          <circle cx="49" cy="56" r="5.5" fill="#0F172A" stroke="#10B981" strokeWidth="2" />
        </svg>
      );

    case 'thermal_probe':
    case 'cold_storage':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          {/* Insulated Probe & Thermometer */}
          <rect x="31" y="10" width="18" height="44" rx="9" fill="#111827" stroke="#E2E8F0" strokeWidth="2.5" />
          <circle cx="40" cy="56" r="13" fill="#111827" stroke="#E2E8F0" strokeWidth="2.5" />
          <rect x="37" y="20" width="6" height="32" rx="3" fill={assetType === 'thermal_probe' ? '#F59E0B' : '#38BDF8'} />
          <circle cx="40" cy="56" r="8" fill={assetType === 'thermal_probe' ? '#EF4444' : '#0EA5E9'} />
          <line x1="53" y1="22" x2="61" y2="22" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="53" y1="30" x2="59" y2="30" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="53" y1="38" x2="61" y2="38" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );

    case 'methane_gas':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <rect x="20" y="14" width="40" height="54" rx="7" fill="#111827" stroke="#F59E0B" strokeWidth="3" />
          <rect x="26" y="22" width="28" height="18" rx="3" fill="#064E3B" stroke="#10B981" strokeWidth="2" />
          <text x="40" y="34" textAnchor="middle" fill="#6EE7B7" fontSize="9" fontWeight="800" fontFamily="monospace">CH4</text>
          <circle cx="32" cy="53" r="4" fill="#10B981" />
          <circle cx="48" cy="53" r="4" fill="#F59E0B" />
          <path d="M35 14V9H45V14" stroke="#94A3B8" strokeWidth="2.5" />
        </svg>
      );

    case 'ventilation_fan':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <circle cx="40" cy="40" r="28" fill="#111827" stroke="#38BDF8" strokeWidth="3" />
          <path d="M40 40C40 26 52 20 55 29C58 38 46 40 40 40Z" fill="#38BDF8" />
          <path d="M40 40C54 40 60 52 51 55C42 58 40 46 40 40Z" fill="#38BDF8" />
          <path d="M40 40C40 54 28 60 25 51C22 42 34 40 40 40Z" fill="#38BDF8" />
          <path d="M40 40C26 40 20 28 29 25C38 22 40 34 40 40Z" fill="#38BDF8" />
          <circle cx="40" cy="40" r="6" fill="#0F172A" stroke="#E2E8F0" strokeWidth="2.5" />
        </svg>
      );

    case 'fall_harness':
    case 'wire_rope':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path d="M28 18C28 12 52 12 52 24V52C52 65 28 65 28 52V32" stroke="#F59E0B" strokeWidth="5" strokeLinecap="round" />
          <rect x="23" y="24" width="10" height="16" rx="2" fill="#10B981" stroke="#A7F3D0" strokeWidth="2" />
          <line x1="40" y1="62" x2="40" y2="73" stroke="#94A3B8" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );

    case 'sanitation_pump':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <rect x="24" y="28" width="32" height="40" rx="5" fill="#111827" stroke="#10B981" strokeWidth="3" />
          <path d="M40 28V16H54" stroke="#E2E8F0" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M40 38C40 38 32 47 32 52C32 56.4 35.6 60 40 60C44.4 60 48 56.4 48 52C48 47 40 38 40 38Z" fill="#38BDF8" />
        </svg>
      );

    case 'ai_override':
    case 'scada_firewall':
    case 'privacy_shield':
    default:
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path d="M40 11L64 21V39C64 54.5 53.8 66.2 40 70C26.2 66.2 16 54.5 16 39V21L40 11Z" fill="#111827" stroke="#A855F7" strokeWidth="3" strokeLinejoin="round" />
          <circle cx="40" cy="40" r="12" fill="#1E293B" stroke="#22D3EE" strokeWidth="2.5" />
          <path d="M35 40L39 44L47 35" stroke="#10B981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
};

/**
 * Side-by-side visual PASS (Green) vs FAIL (Red) miniature schematic reference
 * so workers recognize compliant vs defect states immediately without reading paragraphs.
 */
export const VisualPassFailReference: React.FC<{
  assetType: UndergroundAssetType;
  compliantCue: string;
  defectCue: string;
}> = ({ assetType, compliantCue, defectCue }) => {
  return (
    <div className="grid grid-cols-2 gap-2 w-full">
      {/* COMPLIANT (GREEN) REFERENCE */}
      <div className="flex flex-col items-center justify-center p-2.5 rounded-xl bg-emerald-950/50 border-2 border-emerald-500/60 text-center">
        <div className="flex items-center gap-1.5 mb-1">
          <svg className="w-5 h-5 text-emerald-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
            <circle cx="12" cy="12" r="10" className="stroke-emerald-500/40 fill-emerald-500/20" />
            <path d="M8 12.5l2.5 2.5L16 9" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="text-[11px] font-black uppercase tracking-wider text-emerald-300 font-mono whitespace-nowrap">
            PASS REF
          </span>
        </div>
        {/* Mini visual icon cue */}
        <svg viewBox="0 0 48 24" className="w-12 h-6 my-0.5" fill="none" aria-hidden="true">
          {assetType === 'flameproof_box' ? (
            <>
              <rect x="6" y="3" width="36" height="18" rx="3" stroke="#10B981" strokeWidth="2" fill="#064E3B" />
              <circle cx="11" cy="7" r="2" fill="#34D399" />
              <circle cx="37" cy="7" r="2" fill="#34D399" />
              <circle cx="11" cy="17" r="2" fill="#34D399" />
              <circle cx="37" cy="17" r="2" fill="#34D399" />
            </>
          ) : assetType === 'thermal_probe' ? (
            <>
              <rect x="4" y="6" width="40" height="12" rx="6" fill="#064E3B" stroke="#10B981" strokeWidth="2" />
              <rect x="7" y="9" width="28" height="6" rx="3" fill="#10B981" />
            </>
          ) : (
            <>
              <rect x="8" y="3" width="32" height="18" rx="4" stroke="#10B981" strokeWidth="2" fill="#064E3B" />
              <path d="M18 12l4 4 8-8" stroke="#34D399" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </>
          )}
        </svg>
        <span className="text-[10px] font-extrabold text-emerald-200 font-mono uppercase tracking-tight leading-tight">
          {compliantCue}
        </span>
      </div>

      {/* DEFECT (RED) REFERENCE */}
      <div className="flex flex-col items-center justify-center p-2.5 rounded-xl bg-rose-950/50 border-2 border-rose-500/60 text-center">
        <div className="flex items-center gap-1.5 mb-1">
          <svg className="w-5 h-5 text-rose-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
            <circle cx="12" cy="12" r="10" className="stroke-rose-500/40 fill-rose-500/20" />
            <path d="M9 9l6 6M15 9l-6 6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="text-[11px] font-black uppercase tracking-wider text-rose-300 font-mono whitespace-nowrap">
            DEFECT REF
          </span>
        </div>
        {/* Mini visual defect icon cue */}
        <svg viewBox="0 0 48 24" className="w-12 h-6 my-0.5" fill="none" aria-hidden="true">
          {assetType === 'flameproof_box' ? (
            <>
              <rect x="6" y="3" width="36" height="18" rx="3" stroke="#EF4444" strokeWidth="2" strokeDasharray="4 2" fill="#7F1D1D" />
              <circle cx="11" cy="7" r="2" fill="#F87171" />
              <circle cx="37" cy="7" r="2.2" stroke="#FCA5A5" strokeWidth="1.5" strokeDasharray="2 2" />
              <path d="M24 6L20 13H25L22 19L29 11H24L24 6Z" fill="#FACC15" />
            </>
          ) : assetType === 'thermal_probe' ? (
            <>
              <rect x="4" y="6" width="40" height="12" rx="6" fill="#7F1D1D" stroke="#EF4444" strokeWidth="2" />
              <rect x="7" y="9" width="10" height="6" rx="3" fill="#EF4444" />
            </>
          ) : (
            <>
              <rect x="8" y="3" width="32" height="18" rx="4" stroke="#EF4444" strokeWidth="2" strokeDasharray="4 2" fill="#7F1D1D" />
              <path d="M19 8l10 8M29 8l-10 8" stroke="#FCA5A5" strokeWidth="2.5" strokeLinecap="round" />
            </>
          )}
        </svg>
        <span className="text-[10px] font-extrabold text-rose-200 font-mono uppercase tracking-tight leading-tight">
          {defectCue}
        </span>
      </div>
    </div>
  );
};
