import React, { useState } from 'react';
import { Printer, AlertCircle, CheckCircle2, FileText } from 'lucide-react';
import {
  AuditCloseOutLogState,
  EquipmentRegisterSlot,
  ProcurementDocItem,
  SafetyFileRegime,
  SectionReadinessState,
  TenderSafetyFileDraftState
} from '../types/tenderTypes';
import {
  MASTER_20_SECTIONS,
  computeRecordStatus,
  computeSectionEvidenceStatus,
  getSectionTitleAndRef
} from '../services/safetyFileReadinessService';
import {
  EQUIPMENT_REGISTER_CATALOG,
  INSPECTION_FREQUENCY_LABELS,
  STATUTORY_REGIME_PACK,
  StatutoryCompletenessReport,
  cleanStaffNameForRegime,
  computeEquipmentItemStatus,
  filterSwpStandardForRegime,
  getEarliestSectionExpiry,
  getEquipmentCategoryRef,
  getSectionDefaultOwner,
  getSectionRequiredAttachments
} from '../services/statutoryRegimeService';
import { TradeSwpSummary } from '../services/statutoryPdfBuilder';

export interface StatutoryBinderPreviewProps {
  regime: SafetyFileRegime;
  fileRef: string;
  profile: TenderSafetyFileDraftState['profile'];
  staff: TenderSafetyFileDraftState['staff'];
  sectionReadiness: Record<number, SectionReadinessState>;
  includeProcurementPack: boolean;
  procurementPack: ProcurementDocItem[];
  auditCloseOutLog: AuditCloseOutLogState;
  equipmentRegisters: EquipmentRegisterSlot[];
  activeTrades: TradeSwpSummary[];
  completeness: StatutoryCompletenessReport;
  isPaidUnlocked: boolean;
}

type PreviewPage =
  | 'COVER'
  | 'INDEX'
  | 'DIVIDER'
  | 'SEC1'
  | 'SEC3'
  | 'REGISTERS'
  | 'CLOSEOUT';

const DraftStamp: React.FC<{ visible: boolean }> = ({ visible }) => {
  if (!visible) return null;
  return (
    <div className="border-2 border-red-800 bg-red-50 text-red-900 px-3 py-1.5 text-center shrink-0">
      <div className="text-[11px] font-black tracking-widest uppercase leading-tight">
        DRAFT / UNVERIFIED
      </div>
      <div className="text-[8px] tracking-wide uppercase">
        Incomplete Fields or Sign-Offs
      </div>
    </div>
  );
};

const PaperSignatureBlock: React.FC<{
  heading: string;
  name?: string;
  role?: string;
  signed?: boolean;
  date?: string;
}> = ({ heading, name, role, signed, date }) => (
  <div className="border border-slate-400 bg-white text-slate-900">
    <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-slate-800">
      {heading}
    </div>
    <div className="p-2.5 space-y-2 text-[10px]">
      <div className="flex items-end gap-2">
        <span className="text-slate-500 w-20 shrink-0">Printed Name:</span>
        <span className="flex-1 border-b border-slate-400 font-semibold min-h-[14px]">
          {name || ''}
        </span>
      </div>
      <div className="flex items-end gap-2">
        <span className="text-slate-500 w-20 shrink-0">Designation:</span>
        <span className="flex-1 border-b border-slate-400 min-h-[14px]">
          {role || ''}
        </span>
      </div>
      <div className="flex items-end gap-3 pt-1">
        <div className="flex-1 flex items-end gap-2">
          <span className="text-slate-500 shrink-0">Signature:</span>
          <span className="flex-1 border-b border-slate-400 italic font-serif min-h-[16px]">
            {signed ? name || 'Signed' : ''}
          </span>
        </div>
        <div className="w-28 flex items-end gap-1.5">
          <span className="text-slate-500 shrink-0">Date:</span>
          <span className="flex-1 border-b border-slate-400 font-mono text-[9px] min-h-[14px]">
            {date || ''}
          </span>
        </div>
      </div>
    </div>
  </div>
);

export const StatutoryBinderPreview: React.FC<StatutoryBinderPreviewProps> = ({
  regime,
  fileRef,
  profile,
  staff,
  sectionReadiness,
  includeProcurementPack,
  procurementPack,
  auditCloseOutLog,
  equipmentRegisters,
  activeTrades,
  completeness,
  isPaidUnlocked
}) => {
  const [activePage, setActivePage] = useState<PreviewPage>('DIVIDER');
  const [selectedSectionNum, setSelectedSectionNum] = useState<number>(1);
  const [showCompletenessDrawer, setShowCompletenessDrawer] = useState(false);

  const pack = STATUTORY_REGIME_PACK[regime];
  const accentBg = regime === 'mining_mhsa' ? 'bg-[#7f1d1d]' : 'bg-[#92400e]';
  const accentText = regime === 'mining_mhsa' ? 'text-[#7f1d1d]' : 'text-[#92400e]';
  const enabledRegisters = equipmentRegisters.filter(r => r.enabled);
  const issueDate = new Date().toISOString().slice(0, 10);

  const activeSec = MASTER_20_SECTIONS.find(s => s.number === selectedSectionNum) || MASTER_20_SECTIONS[0];
  const activeSecState = sectionReadiness[activeSec.number];
  const activeSecApp = activeSecState?.applicability || activeSec.defaultApplicability;
  const { title: activeSecTitle, ref: activeSecRef } = getSectionTitleAndRef(activeSec, regime);
  const activeSecOwner =
    activeSecState?.evidence?.[0]?.owner?.trim() || getSectionDefaultOwner(activeSec.number, regime);
  const activeSecExpiry = getEarliestSectionExpiry(activeSecState);
  const activeSecEvStatus = activeSecApp === 'NA' ? 'N/A' : computeSectionEvidenceStatus(activeSecState);
  const activeSecAttachments = getSectionRequiredAttachments(activeSec.number, regime);
  const activeSecDocRef = `${fileRef}-${activeSec.code}`;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-3">
      {/* Screen-only toolbar (hidden in @media print) */}
      <div className="no-print space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-800">
          <div>
            <h4 className="text-xs sm:text-sm font-bold text-white uppercase tracking-wider font-mono flex items-center gap-2">
              <FileText className="w-4 h-4 text-slate-300" />
              <span>Statutory Contract File Preview</span>
            </h4>
            <p className="text-[11px] text-slate-400">
              Clean white-paper binder layout — strictly isolated to {pack.authorityShort} ({pack.id === 'mining_mhsa' ? 'MHSA' : 'OHSA'}).
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => setShowCompletenessDrawer(prev => !prev)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10px] font-mono font-bold border cursor-pointer ${
                completeness.isComplete
                  ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                  : 'bg-red-950/60 text-red-200 border-red-500/40'
              }`}
            >
              {completeness.isComplete ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 text-red-400" />
              )}
              <span>{completeness.statusBadge}</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Sheet</span>
            </button>
          </div>
        </div>

        {/* Optional completeness diagnostics drawer (strictly screen-only, never printed/exported) */}
        {showCompletenessDrawer && !completeness.isComplete && (
          <div className="p-3 rounded-xl bg-slate-950 border border-red-500/30 text-[11px] text-slate-300 space-y-2">
            <div className="font-mono font-bold text-red-300 uppercase text-[10px]">
              Items triggering "DRAFT / UNVERIFIED" stamp on exports (not printed in file):
            </div>
            {completeness.missingFields.length > 0 && (
              <div>
                <strong className="text-white">Required Fields:</strong> {completeness.missingFields.join(', ')}
              </div>
            )}
            {completeness.incompleteSignOffs.length > 0 && (
              <div>
                <strong className="text-white">Sign-Offs:</strong> {completeness.incompleteSignOffs.join(', ')}
              </div>
            )}
            {completeness.incompleteSections.length > 0 && (
              <div>
                <strong className="text-white">Sections ({completeness.incompleteSections.length}):</strong>{' '}
                {completeness.incompleteSections
                  .slice(0, 6)
                  .map(s => `${s.code} (${s.reason})`)
                  .join(' • ')}
                {completeness.incompleteSections.length > 6 ? ` • +${completeness.incompleteSections.length - 6} more` : ''}
              </div>
            )}
          </div>
        )}

        {/* Viewer Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
          {[
            { id: 'COVER', label: 'Cover Sheet' },
            { id: 'INDEX', label: '20-Section Index' },
            { id: 'DIVIDER', label: 'Binder Dividers' },
            { id: 'SEC1', label: regime === 'mining_mhsa' ? 'Sec 01 Mandate' : 'Sec 01 37(2)' },
            { id: 'SEC3', label: 'Sec 03 Appointees' },
            { id: 'REGISTERS', label: `Registers (${enabledRegisters.length})` },
            { id: 'CLOSEOUT', label: 'Close-Out Sheet' }
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActivePage(tab.id as PreviewPage)}
              className={`px-2.5 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                activePage === tab.id
                  ? 'bg-white text-slate-950 shadow'
                  : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}

          {activePage === 'DIVIDER' && (
            <select
              value={selectedSectionNum}
              onChange={(e) => setSelectedSectionNum(Number(e.target.value))}
              aria-label="Select section binder divider"
              className="ml-auto bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-white cursor-pointer"
            >
              {MASTER_20_SECTIONS.map(sec => {
                const { title } = getSectionTitleAndRef(sec, regime);
                return (
                  <option key={sec.number} value={sec.number}>
                    {sec.code} — {title.slice(0, 38)}
                  </option>
                );
              })}
            </select>
          )}
        </div>
      </div>

      {/* ================= PRINTABLE WHITE-PAPER A4 SHEET ================= */}
      <div className="statutory-print-sheet relative bg-white text-slate-900 rounded-lg border border-slate-300 shadow-2xl overflow-hidden max-w-3xl mx-auto font-sans">
        {/* Unpaid preview watermark (strictly payment-gated) */}
        {!isPaidUnlocked && (
          <div
            className="absolute inset-0 pointer-events-none z-20 flex flex-col justify-around items-center select-none overflow-hidden opacity-20"
            aria-hidden="true"
          >
            {[0, 1, 2].map(i => (
              <div
                key={i}
                className="transform -rotate-12 text-red-700 font-black text-sm sm:text-lg tracking-widest uppercase whitespace-nowrap"
              >
                PREVIEW COPY — UNPAID DRAFT (NOT FOR SUBMISSION)
              </div>
            ))}
          </div>
        )}

        <div className="p-5 sm:p-8 space-y-5 relative z-10 min-h-[480px]">
          {/* COVER SHEET */}
          {activePage === 'COVER' && (
            <div className="border-2 border-slate-900 p-1">
              <div className="border border-slate-300">
                <div className={`${accentBg} text-white px-5 py-5`}>
                  <div className="text-[9px] tracking-widest uppercase opacity-90">
                    Republic of South Africa • Statutory Contract Safety File
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight mt-1">
                    {pack.coverHeading}
                  </h2>
                  <div className="text-[10px] mt-1 opacity-95">{pack.statuteBanner}</div>
                </div>

                <div className="p-5 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-300 pb-3">
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        {pack.coverSubheading}
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                        Control Ref: {fileRef} • Issue Date: {issueDate} • Rev: 01
                      </div>
                    </div>
                    <DraftStamp visible={!completeness.isComplete} />
                  </div>

                  <table className="w-full text-[11px] border-collapse border border-slate-300">
                    <tbody>
                      {[
                        [pack.contractorPartyLabel, profile.companyName],
                        ['CIPC Registration No.', profile.cipcRegNumber],
                        ['COIDA Reference No.', profile.coidNumber],
                        ['SARS Tax Reference / PIN', profile.sarsPin],
                        [pack.clientPartyLabel, profile.clientPrincipalName],
                        ['Contract / Project Ref', profile.projectTenderName],
                        ['Regulatory Authority', pack.authorityLabel],
                        ['Active Scope / Trades', activeTrades.map(t => t.name).join(', ') || 'General Scope']
                      ].map(([k, v], idx) => (
                        <tr key={k} className={idx % 2 === 0 ? 'bg-slate-50' : 'bg-white'}>
                          <td className="border border-slate-300 px-3 py-1.5 font-bold text-slate-700 w-44">
                            {k}
                          </td>
                          <td className="border border-slate-300 px-3 py-1.5 text-slate-900">
                            {v || '___________________________'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    <PaperSignatureBlock
                      heading="Prepared & Approved by Contractor"
                      name={auditCloseOutLog.closeOut.contractorSignatory || profile.fullName}
                      role={auditCloseOutLog.closeOut.contractorRole || pack.appointments[0].roleTitle}
                      signed={auditCloseOutLog.closeOut.contractorSigned}
                      date={auditCloseOutLog.closeOut.handoverDate}
                    />
                    <PaperSignatureBlock
                      heading={`Accepted by ${pack.clientPartyLabel}`}
                      name={auditCloseOutLog.closeOut.clientSignatory}
                      role={auditCloseOutLog.closeOut.clientRole}
                      signed={auditCloseOutLog.closeOut.clientSigned}
                      date={auditCloseOutLog.closeOut.handoverDate}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* MASTER 20-SECTION INDEX */}
          {activePage === 'INDEX' && (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3 border-b-2 border-slate-900 pb-2">
                <div>
                  <div className={`text-[9px] font-bold uppercase tracking-wider ${accentText}`}>
                    {pack.statuteBanner}
                  </div>
                  <h3 className="text-base font-bold text-slate-900">Master 20-Section Safety File Index</h3>
                  <div className="text-[10px] text-slate-500">
                    {profile.companyName} • File Ref: {fileRef}
                  </div>
                </div>
                <DraftStamp visible={!completeness.isComplete} />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-[10px] border-collapse border border-slate-300">
                  <thead>
                    <tr className={`${accentBg} text-white`}>
                      <th className="border border-slate-400 px-2 py-1.5 text-left">Sec</th>
                      <th className="border border-slate-400 px-2 py-1.5 text-left">Description</th>
                      <th className="border border-slate-400 px-2 py-1.5 text-left">Statutory Ref</th>
                      <th className="border border-slate-400 px-2 py-1.5 text-left">Status</th>
                      <th className="border border-slate-400 px-2 py-1.5 text-left">Responsible</th>
                      <th className="border border-slate-400 px-2 py-1.5 text-left">Expiry</th>
                    </tr>
                  </thead>
                  <tbody>
                    {MASTER_20_SECTIONS.map((sec, idx) => {
                      const st = sectionReadiness[sec.number];
                      const app = st?.applicability || sec.defaultApplicability;
                      const { title, ref } = getSectionTitleAndRef(sec, regime);
                      const owner = st?.evidence?.[0]?.owner?.trim() || getSectionDefaultOwner(sec.number, regime);
                      const expiry = app === 'NA' ? 'N/A' : getEarliestSectionExpiry(st) || '—';
                      return (
                        <tr
                          key={sec.number}
                          onClick={() => {
                            setSelectedSectionNum(sec.number);
                            setActivePage('DIVIDER');
                          }}
                          className={`${idx % 2 === 0 ? 'bg-slate-50' : 'bg-white'} hover:bg-slate-100 cursor-pointer`}
                        >
                          <td className="border border-slate-300 px-2 py-1 font-bold font-mono">{sec.code}</td>
                          <td className={`border border-slate-300 px-2 py-1 ${app === 'NA' ? 'line-through text-slate-400' : ''}`}>
                            {title}
                          </td>
                          <td className="border border-slate-300 px-2 py-1 text-slate-600">{ref}</td>
                          <td className="border border-slate-300 px-2 py-1 font-bold">
                            {app === 'NA' ? 'N/A' : app === 'PENDING' ? 'PENDING' : 'APPL.'}
                          </td>
                          <td className="border border-slate-300 px-2 py-1 text-slate-700">{owner}</td>
                          <td className="border border-slate-300 px-2 py-1 font-mono">{expiry}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {includeProcurementPack && (
                <div className="space-y-1.5 pt-2">
                  <div className="text-[10px] font-bold uppercase text-slate-700">
                    Supporting Commercial / Company Documents (Optional Annexure)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[10px]">
                    {procurementPack.map(d => (
                      <div key={d.id} className="border border-slate-300 px-2.5 py-1.5 flex items-center justify-between gap-2 bg-slate-50">
                        <span className="truncate font-semibold">{d.label}</span>
                        <span className="font-mono text-[9px] text-slate-600 shrink-0">
                          {d.expiryDate || 'No Exp'} • {computeRecordStatus(d).replace('_', ' ')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* INDIVIDUAL STATUTORY BINDER DIVIDER PAGE */}
          {activePage === 'DIVIDER' && (
            <div className="border-2 border-slate-900">
              <div className={`${accentBg} text-white px-5 py-4 flex items-center justify-between gap-4`}>
                <div>
                  <div className="text-[9px] uppercase tracking-widest opacity-90">
                    Section {String(activeSec.number).padStart(2, '0')} of 20 • Statutory Binder Divider
                  </div>
                  <h3 className="text-base sm:text-lg font-bold uppercase tracking-tight mt-0.5">
                    {activeSecTitle}
                  </h3>
                </div>
                <div className="text-3xl font-black font-mono shrink-0 opacity-95">
                  {String(activeSec.number).padStart(2, '0')}
                </div>
              </div>

              <div className="p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <table className="flex-1 text-[11px] border-collapse border border-slate-300">
                    <tbody>
                      <tr className="bg-slate-50">
                        <td className="border border-slate-300 px-2.5 py-1.5 font-bold text-slate-700 w-36">Document Ref:</td>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-mono">{activeSecDocRef}</td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-bold text-slate-700">Statutory Ref:</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">{activeSecRef}</td>
                      </tr>
                      <tr className="bg-slate-50">
                        <td className="border border-slate-300 px-2.5 py-1.5 font-bold text-slate-700">Responsible Person:</td>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">{activeSecOwner}</td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-bold text-slate-700">Expiry / Review Date:</td>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-mono">
                          {activeSecApp === 'NA' ? 'N/A — Excluded' : activeSecExpiry || '____ / ____ / ______'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  <DraftStamp visible={!completeness.isComplete} />
                </div>

                {/* Applicability Determination */}
                <div className="border border-slate-400 bg-slate-50 p-3 space-y-1.5">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-slate-700">
                    Applicability Determination
                  </div>
                  <div className="flex flex-wrap items-center gap-5 text-[11px] font-bold text-slate-900">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 border border-slate-900 bg-white inline-flex items-center justify-center text-[10px]">
                        {activeSecApp === 'APPLICABLE' ? '✓' : ''}
                      </span>
                      APPLICABLE
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 border border-slate-900 bg-white inline-flex items-center justify-center text-[10px]">
                        {activeSecApp === 'NA' ? '✓' : ''}
                      </span>
                      NOT APPLICABLE (N/A)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 border border-slate-900 bg-white inline-flex items-center justify-center text-[10px]">
                        {activeSecApp === 'PENDING' ? '✓' : ''}
                      </span>
                      PENDING REVIEW
                    </span>
                  </div>
                  {activeSecApp === 'NA' && activeSecState?.naReason && (
                    <div className="text-[10px] italic text-slate-600">
                      Justification: {activeSecState.naReason}
                    </div>
                  )}
                </div>

                {/* Required Attachments Checklist */}
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-800">
                    Required Attachments Checklist
                  </div>
                  <div className="border border-slate-300 divide-y divide-slate-200">
                    {activeSecAttachments.map((att, idx) => {
                      const ticked =
                        activeSecApp !== 'NA' &&
                        (activeSecEvStatus === 'VALID' || activeSecEvStatus === 'EXPIRING_SOON') &&
                        idx < (activeSecState?.evidence?.length || 0);
                      return (
                        <div key={idx} className="px-3 py-2 flex items-center justify-between gap-2 text-[11px] bg-white">
                          <span className="inline-flex items-center gap-2">
                            <span className="w-3.5 h-3.5 border border-slate-900 inline-flex items-center justify-center text-[10px] shrink-0">
                              {ticked ? '✓' : ''}
                            </span>
                            <span className={activeSecApp === 'NA' ? 'text-slate-400 line-through' : ''}>{att}</span>
                          </span>
                          <span className="text-[9px] text-slate-400 font-mono shrink-0">Ref: ________</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Section 05 SWP preview (strictly filtered, fixing [object Object]) */}
                {activeSec.number === 5 && activeTrades.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-800">
                      Trade Safe Work Procedures ({pack.authorityShort}-Aligned)
                    </div>
                    <div className="border border-slate-300 divide-y divide-slate-200 text-[10px]">
                      {activeTrades.flatMap(t =>
                        t.swps.map(swp => (
                          <div key={swp.code} className="px-3 py-1.5 flex items-center justify-between gap-2">
                            <span>
                              <strong className="font-mono">{swp.code}:</strong> {swp.title}
                            </span>
                            <span className="text-slate-500 font-mono text-[9px] shrink-0">
                              {filterSwpStandardForRegime(swp.standard, regime)}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {/* Signature & Date Blocks */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <PaperSignatureBlock
                    heading="Responsible Person / Section Compiler"
                    name={activeSecOwner}
                    role={`Section ${String(activeSec.number).padStart(2, '0')} Owner`}
                  />
                  <PaperSignatureBlock
                    heading={`${pack.authorityShort === 'DMRE' ? 'Host Mine' : 'Client'} Review / Acceptance`}
                    role="Reviewer / Auditor"
                  />
                </div>
              </div>
            </div>
          )}

          {/* SECTION 01 MANDATE */}
          {activePage === 'SEC1' && (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3 border-b-2 border-slate-900 pb-2">
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 uppercase">
                    {pack.agreementHeading}
                  </h3>
                  <div className="text-[10px] text-slate-600">{pack.agreementSubheading}</div>
                </div>
                <DraftStamp visible={!completeness.isComplete} />
              </div>

              <div className="border border-slate-300 bg-slate-50 p-3 text-[11px] space-y-1">
                <div><strong>{pack.clientPartyLabel}:</strong> {profile.clientPrincipalName || '___________________'}</div>
                <div><strong>{pack.contractorPartyLabel}:</strong> {profile.companyName || '___________________'} (Reg: {profile.cipcRegNumber || '__________'})</div>
              </div>

              <div className="space-y-2.5 text-[11px] leading-relaxed text-slate-800">
                {pack.agreementClauses({ coidNumber: profile.coidNumber, sarsPin: profile.sarsPin }).map((c, i) => (
                  <p key={i}>{c}</p>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <PaperSignatureBlock
                  heading={`For ${pack.contractorPartyLabel}`}
                  name={cleanStaffNameForRegime(staff.ceoSupervisorName) || profile.fullName}
                  role={pack.appointments[0].roleTitle}
                />
                <PaperSignatureBlock
                  heading={`For ${pack.clientPartyLabel}`}
                  role="Authorised Representative"
                />
              </div>
            </div>
          )}

          {/* SECTION 03 APPOINTMENTS */}
          {activePage === 'SEC3' && (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3 border-b-2 border-slate-900 pb-2">
                <div>
                  <div className={`text-[9px] font-bold uppercase ${accentText}`}>{pack.statuteBanner}</div>
                  <h3 className="text-base font-bold text-slate-900">Section 03: Statutory Appointment Schedule</h3>
                </div>
                <DraftStamp visible={!completeness.isComplete} />
              </div>

              <table className="w-full text-[10px] border-collapse border border-slate-300">
                <thead>
                  <tr className={`${accentBg} text-white`}>
                    <th className="border border-slate-400 px-2 py-1.5 text-left">Code</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-left">Statutory Role</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-left">Appointee</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-left">Expiry / Cert</th>
                    <th className="border border-slate-400 px-2 py-1.5 text-left">Sign &amp; Date</th>
                  </tr>
                </thead>
                <tbody>
                  {pack.appointments.map((appt, idx) => (
                    <tr key={appt.code} className={idx % 2 === 0 ? 'bg-slate-50' : 'bg-white'}>
                      <td className="border border-slate-300 px-2 py-2 font-mono font-bold whitespace-nowrap">{appt.code}</td>
                      <td className="border border-slate-300 px-2 py-2">
                        <div className="font-semibold text-slate-900">{appt.roleTitle}</div>
                        <div className="text-[9px] text-slate-500">{appt.statutoryRef}</div>
                      </td>
                      <td className="border border-slate-300 px-2 py-2">
                        {cleanStaffNameForRegime(staff[appt.key] as string) || '_________________'}
                      </td>
                      <td className="border border-slate-300 px-2 py-2 font-mono text-[9px]">
                        {appt.expiryKey ? (staff[appt.expiryKey] as string) || '—' : 'Per Letter'}
                      </td>
                      <td className="border border-slate-300 px-2 py-2 w-32">
                        <div className="border-b border-slate-400 h-4" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* EQUIPMENT & PLANT REGISTERS */}
          {activePage === 'REGISTERS' && (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3 border-b-2 border-slate-900 pb-2">
                <div>
                  <div className={`text-[9px] font-bold uppercase ${accentText}`}>{pack.statuteBanner}</div>
                  <h3 className="text-base font-bold text-slate-900">Equipment &amp; Plant Inspection Registers</h3>
                </div>
                <DraftStamp visible={!completeness.isComplete} />
              </div>

              {enabledRegisters.length === 0 ? (
                <div className="border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                  No optional equipment registers enabled. Enable slots in Step 2 ("Plant &amp; Equipment Registers").
                </div>
              ) : (
                enabledRegisters.map(slot => {
                  const cat = EQUIPMENT_REGISTER_CATALOG.find(c => c.category === slot.category);
                  if (!cat) return null;
                  return (
                    <div key={slot.category} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">{cat.title}</span>
                        <span className="text-[9px] font-mono text-slate-500">
                          {getEquipmentCategoryRef(cat, regime)}
                        </span>
                      </div>
                      <table className="w-full text-[10px] border-collapse border border-slate-300">
                        <thead>
                          <tr className="bg-slate-100 text-slate-800">
                            <th className="border border-slate-300 px-2 py-1 text-left">Asset ID</th>
                            <th className="border border-slate-300 px-2 py-1 text-left">Description</th>
                            <th className="border border-slate-300 px-2 py-1 text-left">Frequency</th>
                            <th className="border border-slate-300 px-2 py-1 text-left">Last Check</th>
                            <th className="border border-slate-300 px-2 py-1 text-left">Next Due</th>
                            <th className="border border-slate-300 px-2 py-1 text-left">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {slot.items.map(it => (
                            <tr key={it.id} className="bg-white">
                              <td className="border border-slate-300 px-2 py-1.5 font-mono font-bold">{it.assetCode}</td>
                              <td className="border border-slate-300 px-2 py-1.5">{it.description || '—'}</td>
                              <td className="border border-slate-300 px-2 py-1.5">{INSPECTION_FREQUENCY_LABELS[it.frequency]}</td>
                              <td className="border border-slate-300 px-2 py-1.5 font-mono">{it.lastInspectionDate || '________'}</td>
                              <td className="border border-slate-300 px-2 py-1.5 font-mono">{it.nextDueOrExpiryDate || '________'}</td>
                              <td className="border border-slate-300 px-2 py-1.5 font-mono font-bold">
                                {computeEquipmentItemStatus(it).replace('_', ' ')}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* CLOSE-OUT SHEET */}
          {activePage === 'CLOSEOUT' && (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3 border-b-2 border-slate-900 pb-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Section 20: Audit Log &amp; Handover Close-Out</h3>
                  <div className="text-[10px] text-slate-500 font-mono">
                    Project Ref: {auditCloseOutLog.closeOut.siteOrProjectRef} • Archive Ref: {auditCloseOutLog.closeOut.archiveReference}
                  </div>
                </div>
                <DraftStamp visible={!completeness.isComplete} />
              </div>

              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase text-slate-800">
                  Toolbox Talks ({auditCloseOutLog.toolboxTalks.length})
                </div>
                <table className="w-full text-[10px] border-collapse border border-slate-300">
                  <tbody>
                    {auditCloseOutLog.toolboxTalks.map(t => (
                      <tr key={t.id} className="bg-white">
                        <td className="border border-slate-300 px-2 py-1 font-mono w-24">{t.date}</td>
                        <td className="border border-slate-300 px-2 py-1">{t.topic}</td>
                        <td className="border border-slate-300 px-2 py-1 w-28">{t.presenter}</td>
                        <td className="border border-slate-300 px-2 py-1 w-16 text-center">{t.attendeeCount} crew</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase text-slate-800">
                  Incident / Near-Miss Corrective Actions ({auditCloseOutLog.incidentActions.length})
                </div>
                <table className="w-full text-[10px] border-collapse border border-slate-300">
                  <tbody>
                    {auditCloseOutLog.incidentActions.map(a => (
                      <tr key={a.id} className="bg-white">
                        <td className="border border-slate-300 px-2 py-1 font-mono w-24">{a.date}</td>
                        <td className="border border-slate-300 px-2 py-1">{a.description} — {a.correctiveAction}</td>
                        <td className="border border-slate-300 px-2 py-1 w-24 font-bold">{a.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <PaperSignatureBlock
                  heading="Contractor Close-Out Sign-Off"
                  name={auditCloseOutLog.closeOut.contractorSignatory}
                  role={auditCloseOutLog.closeOut.contractorRole}
                  signed={auditCloseOutLog.closeOut.contractorSigned}
                  date={auditCloseOutLog.closeOut.handoverDate}
                />
                <PaperSignatureBlock
                  heading={`${pack.clientPartyLabel} Acceptance`}
                  name={auditCloseOutLog.closeOut.clientSignatory}
                  role={auditCloseOutLog.closeOut.clientRole}
                  signed={auditCloseOutLog.closeOut.clientSigned}
                  date={auditCloseOutLog.closeOut.handoverDate}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default StatutoryBinderPreview;
