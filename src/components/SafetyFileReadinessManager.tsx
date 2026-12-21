import React, { useState, useMemo } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
  Upload,
  FileText,
  Copy,
  Check,
  Download,
  Search,
  Briefcase,
  ShieldAlert,
  ClipboardCheck,
  Filter
} from 'lucide-react';
import {
  SafetyFileRegime,
  SectionApplicability,
  EvidenceStatus,
  SectionEvidenceRecord,
  SectionReadinessState,
  ProcurementDocItem
} from '../types/tenderTypes';
import {
  MASTER_20_SECTIONS,
  REGIME_CONFIG,
  EXPIRING_SOON_DAYS,
  getSectionTitleAndRef,
  computeRecordStatus,
  computeSectionEvidenceStatus,
  getDaysUntilExpiry,
  GateReadinessSummary,
  formatGateReadinessTextReport
} from '../services/safetyFileReadinessService';

export interface SafetyFileReadinessManagerProps {
  regime: SafetyFileRegime;
  companyName: string;
  projectTenderName: string;
  sectionReadiness: Record<number, SectionReadinessState>;
  onChangeSectionReadiness: React.Dispatch<React.SetStateAction<Record<number, SectionReadinessState>>>;
  includeProcurementPack: boolean;
  onToggleProcurementPack: (included: boolean) => void;
  procurementPack: ProcurementDocItem[];
  onChangeProcurementPack: React.Dispatch<React.SetStateAction<ProcurementDocItem[]>>;
  gateSummary: GateReadinessSummary;
}

type ReadinessSubTab = 'SECTIONS' | 'PROCUREMENT' | 'SUMMARY';
type SectionFilter = 'ALL' | 'APPLICABLE' | 'PENDING' | 'NA' | 'MISSING_OR_EXPIRED' | 'EXPIRING_SOON';

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function renderStatusBadge(status: EvidenceStatus, daysLeft?: number | null) {
  if (status === 'VALID') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 whitespace-nowrap">
        <CheckCircle2 className="w-3 h-3" />
        Valid
      </span>
    );
  }
  if (status === 'EXPIRING_SOON') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 whitespace-nowrap">
        <Clock className="w-3 h-3" />
        Expiring Soon{typeof daysLeft === 'number' ? ` (${daysLeft}d)` : ''}
      </span>
    );
  }
  if (status === 'EXPIRED') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40 whitespace-nowrap">
        <XCircle className="w-3 h-3" />
        Expired{typeof daysLeft === 'number' ? ` (${Math.abs(daysLeft)}d ago)` : ''}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-800 text-slate-300 border border-slate-700 whitespace-nowrap">
      <AlertTriangle className="w-3 h-3 text-amber-400" />
      Missing
    </span>
  );
}

export const SafetyFileReadinessManager: React.FC<SafetyFileReadinessManagerProps> = ({
  regime,
  companyName,
  projectTenderName,
  sectionReadiness,
  onChangeSectionReadiness,
  includeProcurementPack,
  onToggleProcurementPack,
  procurementPack,
  onChangeProcurementPack,
  gateSummary
}) => {
  const [subTab, setSubTab] = useState<ReadinessSubTab>('SECTIONS');
  const [expandedSection, setExpandedSection] = useState<number | null>(1);
  const [sectionFilter, setSectionFilter] = useState<SectionFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Draft row state for adding a new evidence record inside an expanded section
  const [newEvidenceForm, setNewEvidenceForm] = useState<{
    title: string;
    owner: string;
    issueDate: string;
    expiryDate: string;
    fileName: string;
    fileSize: string;
    notes: string;
  }>({
    title: '',
    owner: '',
    issueDate: new Date().toISOString().slice(0, 10),
    expiryDate: '',
    fileName: '',
    fileSize: '',
    notes: ''
  });

  const regimeMeta = REGIME_CONFIG[regime];

  const filteredSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return MASTER_20_SECTIONS.filter(sec => {
      const state = sectionReadiness[sec.number] || {
        sectionNumber: sec.number,
        applicability: sec.defaultApplicability,
        evidence: []
      };
      const { title, ref } = getSectionTitleAndRef(sec, regime);
      const evStatus = computeSectionEvidenceStatus(state);

      if (q) {
        const hit =
          sec.code.toLowerCase().includes(q) ||
          title.toLowerCase().includes(q) ||
          ref.toLowerCase().includes(q) ||
          state.evidence.some(
            e => e.title.toLowerCase().includes(q) || e.owner.toLowerCase().includes(q)
          );
        if (!hit) return false;
      }

      if (sectionFilter === 'APPLICABLE') return state.applicability === 'APPLICABLE';
      if (sectionFilter === 'PENDING') return state.applicability === 'PENDING';
      if (sectionFilter === 'NA') return state.applicability === 'NA';
      if (sectionFilter === 'MISSING_OR_EXPIRED') {
        return state.applicability === 'APPLICABLE' && (evStatus === 'MISSING' || evStatus === 'EXPIRED');
      }
      if (sectionFilter === 'EXPIRING_SOON') {
        return state.applicability === 'APPLICABLE' && evStatus === 'EXPIRING_SOON';
      }
      return true;
    });
  }, [sectionReadiness, regime, sectionFilter, searchQuery]);

  const setSectionApplicability = (secNum: number, applicability: SectionApplicability) => {
    onChangeSectionReadiness(prev => {
      const existing = prev[secNum] || { sectionNumber: secNum, applicability: 'PENDING', evidence: [] };
      return {
        ...prev,
        [secNum]: { ...existing, applicability }
      };
    });
  };

  const setSectionNaReason = (secNum: number, naReason: string) => {
    onChangeSectionReadiness(prev => {
      const existing = prev[secNum] || { sectionNumber: secNum, applicability: 'NA', evidence: [] };
      return {
        ...prev,
        [secNum]: { ...existing, naReason }
      };
    });
  };

  const handleAddEvidence = (secNum: number) => {
    const trimmedTitle = newEvidenceForm.title.trim();
    if (!trimmedTitle) return;

    const record: SectionEvidenceRecord = {
      id: `ev-${secNum}-${Date.now()}`,
      title: trimmedTitle,
      owner: newEvidenceForm.owner.trim() || 'Site SHEQ Officer',
      issueDate: newEvidenceForm.issueDate,
      expiryDate: newEvidenceForm.expiryDate,
      fileName: newEvidenceForm.fileName.trim() || undefined,
      fileSize: newEvidenceForm.fileSize.trim() || undefined,
      notes: newEvidenceForm.notes.trim() || undefined
    };

    onChangeSectionReadiness(prev => {
      const existing = prev[secNum] || { sectionNumber: secNum, applicability: 'APPLICABLE', evidence: [] };
      return {
        ...prev,
        [secNum]: {
          ...existing,
          applicability: existing.applicability === 'NA' ? 'APPLICABLE' : existing.applicability,
          evidence: [...existing.evidence, record]
        }
      };
    });

    setNewEvidenceForm({
      title: '',
      owner: '',
      issueDate: new Date().toISOString().slice(0, 10),
      expiryDate: '',
      fileName: '',
      fileSize: '',
      notes: ''
    });
  };

  const handleDeleteEvidence = (secNum: number, evId: string) => {
    onChangeSectionReadiness(prev => {
      const existing = prev[secNum];
      if (!existing) return prev;
      return {
        ...prev,
        [secNum]: {
          ...existing,
          evidence: existing.evidence.filter(e => e.id !== evId)
        }
      };
    });
  };

  const handleUpdateProcurementDoc = (id: ProcurementDocItem['id'], patch: Partial<ProcurementDocItem>) => {
    onChangeProcurementPack(prev =>
      prev.map(item => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const handleCopyGateSummary = async () => {
    const report = formatGateReadinessTextReport({
      companyName,
      projectTenderName,
      regime,
      summary: gateSummary
    });
    try {
      await navigator.clipboard.writeText(report);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      // Fallback
    }
  };

  const handleDownloadGateSummary = () => {
    const report = formatGateReadinessTextReport({
      companyName,
      projectTenderName,
      regime,
      summary: gateSummary
    });
    const blob = new Blob([report], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${companyName.replace(/[^a-zA-Z0-9]/g, '_')}_Gate_Readiness_Summary.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const jumpToSection = (sectionNumber: number) => {
    setSubTab('SECTIONS');
    setSectionFilter('ALL');
    setSearchQuery('');
    setExpandedSection(sectionNumber);
  };

  const flaggedTotal =
    gateSummary.missingItems.length +
    gateSummary.expiredItems.length +
    gateSummary.expiringItems.length;

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Header & KPI Strip */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-slate-800 gap-2">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-red-400 uppercase tracking-wider font-mono">
              20-Section Applicability, Evidence &amp; Gate-Readiness Tracker
            </h3>
            <p className="text-[11px] text-slate-400">
              Active regime: <strong className="text-slate-200">{regimeMeta.label}</strong> • Mark sections Applicable, N/A, or Pending and log owner + expiry dates.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border ${
                gateSummary.readinessPct >= 85
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : gateSummary.readinessPct >= 50
                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
              }`}
            >
              Readiness: {gateSummary.readinessPct}%
            </span>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-[11px] font-mono">
          <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
            <div className="text-slate-400 text-[10px] uppercase">Applicable</div>
            <div className="text-base font-bold text-white">{gateSummary.applicableCount}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
            <div className="text-slate-400 text-[10px] uppercase">Valid</div>
            <div className="text-base font-bold text-emerald-400">{gateSummary.validCount}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
            <div className="text-slate-400 text-[10px] uppercase">Expiring ≤{EXPIRING_SOON_DAYS}d</div>
            <div className="text-base font-bold text-amber-400">{gateSummary.expiringCount}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
            <div className="text-slate-400 text-[10px] uppercase">Missing / Exp.</div>
            <div className="text-base font-bold text-rose-400">
              {gateSummary.missingCount + gateSummary.expiredCount}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
            <div className="text-slate-400 text-[10px] uppercase">Pending</div>
            <div className="text-base font-bold text-cyan-400">{gateSummary.pendingCount}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
            <div className="text-slate-400 text-[10px] uppercase">N/A Excluded</div>
            <div className="text-base font-bold text-slate-400">{gateSummary.naCount}</div>
          </div>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-950 rounded-xl border border-slate-800 text-[11px] font-mono">
        <button
          type="button"
          onClick={() => setSubTab('SECTIONS')}
          className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 cursor-pointer ${
            subTab === 'SECTIONS'
              ? 'bg-red-600 text-white'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <ClipboardCheck className="w-3.5 h-3.5" />
          <span>20-Section Index &amp; Evidence</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('PROCUREMENT')}
          className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 cursor-pointer ${
            subTab === 'PROCUREMENT'
              ? 'bg-amber-500 text-slate-950'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Briefcase className="w-3.5 h-3.5" />
          <span>Tender &amp; Procurement Docs</span>
          <span
            className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${
              includeProcurementPack
                ? subTab === 'PROCUREMENT'
                  ? 'bg-slate-950/20 text-slate-950'
                  : 'bg-emerald-500/20 text-emerald-300'
                : 'bg-slate-800 text-slate-400'
            }`}
          >
            {includeProcurementPack ? 'ON' : 'OFF'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('SUMMARY')}
          className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 cursor-pointer ${
            subTab === 'SUMMARY'
              ? 'bg-cyan-600 text-white'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>Gate-Readiness Summary</span>
          {flaggedTotal > 0 && (
            <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black bg-rose-500 text-white">
              {flaggedTotal}
            </span>
          )}
        </button>
      </div>

      {/* ================= TAB 1: 20-Section Applicability & Evidence Tracker ================= */}
      {subTab === 'SECTIONS' && (
        <div className="space-y-3">
          {/* Search + Filter Controls */}
          <div className="flex flex-col md:flex-row md:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search section title, standard, or evidence owner..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 text-[10px] font-mono">
              <Filter className="w-3.5 h-3.5 text-slate-500 shrink-0 mr-0.5" />
              {(
                [
                  { id: 'ALL', label: 'All (20)' },
                  { id: 'APPLICABLE', label: 'Applicable' },
                  { id: 'MISSING_OR_EXPIRED', label: 'Missing/Exp.' },
                  { id: 'EXPIRING_SOON', label: 'Expiring' },
                  { id: 'PENDING', label: 'Pending' },
                  { id: 'NA', label: 'N/A' }
                ] as { id: SectionFilter; label: string }[]
              ).map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSectionFilter(f.id)}
                  className={`px-2.5 py-1.5 rounded-lg border whitespace-nowrap transition cursor-pointer ${
                    sectionFilter === f.id
                      ? 'bg-red-600/20 border-red-500/50 text-red-300 font-bold'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Section List */}
          <div className="space-y-2">
            {filteredSections.map(sec => {
              const state = sectionReadiness[sec.number] || {
                sectionNumber: sec.number,
                applicability: sec.defaultApplicability,
                evidence: []
              };
              const { title, ref } = getSectionTitleAndRef(sec, regime);
              const isExpanded = expandedSection === sec.number;
              const evStatus = computeSectionEvidenceStatus(state);

              return (
                <div
                  key={sec.number}
                  className={`rounded-xl border transition-colors ${
                    state.applicability === 'NA'
                      ? 'bg-slate-950/40 border-slate-800/60 opacity-80'
                      : isExpanded
                      ? 'bg-slate-950 border-slate-700'
                      : 'bg-slate-950/80 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  {/* Section Row Header */}
                  <div className="p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => setExpandedSection(isExpanded ? null : sec.number)}
                      className="flex items-start gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300 shrink-0 mt-0.5">
                        {sec.code}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-white leading-snug">{title}</div>
                        <div className="text-[10px] font-mono text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                          <span>{ref}</span>
                          <span>•</span>
                          <span>{state.evidence.length} item(s) logged</span>
                        </div>
                      </div>
                      <span className="text-slate-400 shrink-0 mt-0.5 lg:hidden">
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </span>
                    </button>

                    {/* Applicability Toggle + Status Badge */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0 pl-0 lg:pl-2">
                      <div className="inline-flex rounded-lg bg-slate-900 p-0.5 border border-slate-800 text-[10px] font-mono">
                        {(['APPLICABLE', 'PENDING', 'NA'] as SectionApplicability[]).map(opt => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setSectionApplicability(sec.number, opt)}
                            className={`px-2 py-1 rounded-md font-bold transition cursor-pointer ${
                              state.applicability === opt
                                ? opt === 'APPLICABLE'
                                  ? 'bg-emerald-600 text-white'
                                  : opt === 'PENDING'
                                  ? 'bg-cyan-600 text-white'
                                  : 'bg-slate-700 text-white'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {opt === 'APPLICABLE' ? 'Applicable' : opt === 'PENDING' ? 'Pending' : 'N/A'}
                          </button>
                        ))}
                      </div>

                      {state.applicability === 'NA' ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-800 text-slate-400 border border-slate-700">
                          Excluded (N/A)
                        </span>
                      ) : (
                        renderStatusBadge(evStatus)
                      )}

                      <button
                        type="button"
                        onClick={() => setExpandedSection(isExpanded ? null : sec.number)}
                        className="hidden lg:inline-flex p-1 text-slate-400 hover:text-white cursor-pointer"
                        aria-label="Toggle evidence drawer"
                      >
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Expanded Evidence & Expiry Drawer */}
                  {isExpanded && (
                    <div className="px-3 pb-3 pt-2 border-t border-slate-800/80 space-y-3">
                      {state.applicability === 'NA' && (
                        <div className="space-y-1">
                          <label className="text-[10px] font-mono uppercase text-slate-400">
                            Justification for Marking N/A (recommended for auditor sign-off)
                          </label>
                          <input
                            type="text"
                            value={state.naReason || ''}
                            onChange={(e) => setSectionNaReason(sec.number, e.target.value)}
                            placeholder="e.g., No working at heights above 2m in scope of works"
                            className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-slate-600"
                          />
                        </div>
                      )}

                      {/* Existing Evidence Rows */}
                      {state.evidence.length > 0 ? (
                        <div className="space-y-1.5">
                          {state.evidence.map(ev => {
                            const status = computeRecordStatus(ev);
                            const daysLeft = getDaysUntilExpiry(ev.expiryDate);
                            return (
                              <div
                                key={ev.id}
                                className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                              >
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                    <span className="text-xs font-semibold text-white">{ev.title}</span>
                                    {renderStatusBadge(status, daysLeft)}
                                  </div>
                                  <div className="text-[10px] font-mono text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-5">
                                    <span>Owner: <strong className="text-slate-200">{ev.owner || 'Unassigned'}</strong></span>
                                    <span>Issued: {ev.issueDate || '—'}</span>
                                    <span>Expiry: {ev.expiryDate || 'No Expiry'}</span>
                                    {ev.fileName && (
                                      <span className="text-cyan-400 truncate max-w-[220px]">
                                        📎 {ev.fileName}{ev.fileSize ? ` (${ev.fileSize})` : ''}
                                      </span>
                                    )}
                                  </div>
                                  {ev.notes && (
                                    <div className="text-[11px] text-slate-400 pl-5">{ev.notes}</div>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteEvidence(sec.number, ev.id)}
                                  className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg hover:bg-rose-500/10 transition self-end sm:self-center cursor-pointer"
                                  title="Remove evidence record"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="p-2.5 rounded-lg bg-slate-900/50 border border-dashed border-slate-800 text-[11px] text-slate-400">
                          No evidence attached yet. Recommended: <strong className="text-slate-200">{sec.recommendedEvidence}</strong>
                        </div>
                      )}

                      {/* Add Evidence Form */}
                      <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 space-y-2.5">
                        <div className="text-[10px] font-mono uppercase font-bold text-slate-300">
                          Log / Attach Evidence Metadata
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                          <input
                            type="text"
                            value={newEvidenceForm.title}
                            onChange={(e) => setNewEvidenceForm(prev => ({ ...prev, title: e.target.value }))}
                            placeholder="Document title *"
                            className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                          />
                          <input
                            type="text"
                            value={newEvidenceForm.owner}
                            onChange={(e) => setNewEvidenceForm(prev => ({ ...prev, owner: e.target.value }))}
                            placeholder="Owner / custodian"
                            className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                          />
                          <label className="block">
                            <span className="sr-only">Issue date</span>
                            <input
                              type="date"
                              value={newEvidenceForm.issueDate}
                              onChange={(e) => setNewEvidenceForm(prev => ({ ...prev, issueDate: e.target.value }))}
                              title="Issue Date"
                              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-red-500"
                            />
                          </label>
                          <label className="block">
                            <span className="sr-only">Expiry date</span>
                            <input
                              type="date"
                              value={newEvidenceForm.expiryDate}
                              onChange={(e) => setNewEvidenceForm(prev => ({ ...prev, expiryDate: e.target.value }))}
                              title="Expiry Date (leave blank if permanent)"
                              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-red-500"
                            />
                          </label>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                          <input
                            type="text"
                            value={newEvidenceForm.notes}
                            onChange={(e) => setNewEvidenceForm(prev => ({ ...prev, notes: e.target.value }))}
                            placeholder="Optional notes / reference number"
                            className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                          />

                          <label className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-[11px] font-mono text-slate-300 cursor-pointer shrink-0">
                            <Upload className="w-3.5 h-3.5 text-cyan-400" />
                            <span className="truncate max-w-[140px]">
                              {newEvidenceForm.fileName || 'Attach File'}
                            </span>
                            <input
                              type="file"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  setNewEvidenceForm(prev => ({
                                    ...prev,
                                    fileName: file.name,
                                    fileSize: formatFileSize(file.size),
                                    title: prev.title || file.name.replace(/\.[^.]+$/, '')
                                  }));
                                }
                              }}
                            />
                          </label>

                          <button
                            type="button"
                            onClick={() => handleAddEvidence(sec.number)}
                            disabled={!newEvidenceForm.title.trim()}
                            className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white text-xs font-bold transition cursor-pointer shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Log Item</span>
                          </button>
                        </div>
                        <div className="text-[10px] text-slate-500">
                          File metadata (name, size, owner, issue &amp; expiry dates) is stored locally in your safety file draft; keep signed PDFs in your site folder for inspection.
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {filteredSections.length === 0 && (
              <div className="p-6 text-center rounded-xl border border-slate-800 bg-slate-950 text-xs text-slate-400">
                No sections match the active filter.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 2: Optional Tender & Procurement Docs ================= */}
      {subTab === 'PROCUREMENT' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-bold text-white flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-amber-400" />
                <span>Include "Tender &amp; Procurement Docs" Group</span>
              </div>
              <p className="text-[11px] text-slate-400">
                Track commercial gate documents separately from the statutory 20-section safety index: COIDA Letter of Good Standing, Tax/SARS status, B-BBEE, Insurance, and Organogram.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={includeProcurementPack}
                onChange={(e) => onToggleProcurementPack(e.target.checked)}
                className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
              />
              <span className="text-xs font-mono font-bold text-white">
                {includeProcurementPack ? 'Included in Pack' : 'Excluded'}
              </span>
            </label>
          </div>

          <div className={`space-y-3 ${includeProcurementPack ? '' : 'opacity-50 pointer-events-none'}`}>
            {procurementPack.map(doc => {
              const status = computeRecordStatus(doc);
              const daysLeft = getDaysUntilExpiry(doc.expiryDate);
              return (
                <div
                  key={doc.id}
                  className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-white">{doc.label}</div>
                      <div className="text-[11px] text-slate-400">{doc.shortDesc}</div>
                    </div>
                    {renderStatusBadge(status, daysLeft)}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                    <div>
                      <label className="block text-[10px] font-mono text-slate-500 mb-0.5">Reference No.</label>
                      <input
                        type="text"
                        value={doc.referenceNumber || ''}
                        onChange={(e) => handleUpdateProcurementDoc(doc.id, { referenceNumber: e.target.value })}
                        placeholder="Ref / Cert No."
                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono text-slate-500 mb-0.5">Owner</label>
                      <input
                        type="text"
                        value={doc.owner}
                        onChange={(e) => handleUpdateProcurementDoc(doc.id, { owner: e.target.value })}
                        placeholder="Custodian"
                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono text-slate-500 mb-0.5">Issue Date</label>
                      <input
                        type="date"
                        value={doc.issueDate}
                        onChange={(e) => handleUpdateProcurementDoc(doc.id, { issueDate: e.target.value })}
                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono text-slate-500 mb-0.5">Expiry Date</label>
                      <input
                        type="date"
                        value={doc.expiryDate}
                        onChange={(e) => handleUpdateProcurementDoc(doc.id, { expiryDate: e.target.value })}
                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <input
                      type="text"
                      value={doc.notes || ''}
                      onChange={(e) => handleUpdateProcurementDoc(doc.id, { notes: e.target.value })}
                      placeholder="Verification notes"
                      className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                    <label className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-mono text-slate-300 cursor-pointer shrink-0">
                      <Upload className="w-3.5 h-3.5 text-amber-400" />
                      <span className="truncate max-w-[180px]">
                        {doc.fileName ? `${doc.fileName}${doc.fileSize ? ` (${doc.fileSize})` : ''}` : 'Attach File Metadata'}
                      </span>
                      <input
                        type="file"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            handleUpdateProcurementDoc(doc.id, {
                              fileName: file.name,
                              fileSize: formatFileSize(file.size)
                            });
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= TAB 3: Missing or Expiring Items Gate-Readiness Summary ================= */}
      {subTab === 'SUMMARY' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="text-xs sm:text-sm font-bold text-white font-mono uppercase">
                "Missing or Expiring Items" — Gate-Readiness Summary
              </h4>
              <p className="text-[11px] text-slate-400">
                Ready to share with subcontractors, SHEQ officers, or site access gates before mobilization.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyGateSummary}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white cursor-pointer"
              >
                {copiedSummary ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSummary ? 'Copied' : 'Copy Summary'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadGateSummary}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-bold text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download .TXT</span>
              </button>
            </div>
          </div>

          {/* Expired Blockers */}
          {gateSummary.expiredItems.length > 0 && (
            <div className="p-3.5 rounded-xl bg-rose-950/30 border border-rose-500/40 space-y-2">
              <div className="text-xs font-mono font-bold uppercase text-rose-300 flex items-center gap-1.5">
                <XCircle className="w-4 h-4" />
                <span>Expired Items ({gateSummary.expiredItems.length})</span>
              </div>
              <div className="space-y-1.5">
                {gateSummary.expiredItems.map((item, idx) => (
                  <div key={`${item.code}-${idx}`} className="p-2.5 rounded-lg bg-slate-950/80 border border-rose-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-mono text-[10px] text-rose-300 mr-2">[{item.code}]</span>
                      <span className="font-semibold text-white">{item.label}</span>
                      <div className="text-[11px] text-slate-400">{item.detail} • Owner: {item.owner}</div>
                    </div>
                    {item.sectionNumber ? (
                      <button
                        type="button"
                        onClick={() => jumpToSection(item.sectionNumber!)}
                        className="text-[11px] font-mono text-cyan-400 hover:text-cyan-300 underline cursor-pointer shrink-0"
                      >
                        Open Section
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSubTab('PROCUREMENT')}
                        className="text-[11px] font-mono text-amber-400 hover:text-amber-300 underline cursor-pointer shrink-0"
                      >
                        Open Procurement
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Missing Evidence */}
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
            <div className="text-xs font-mono font-bold uppercase text-amber-300 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" />
              <span>Missing Evidence ({gateSummary.missingItems.length})</span>
            </div>
            {gateSummary.missingItems.length === 0 ? (
              <div className="text-xs text-emerald-400">All applicable sections and procurement documents have evidence logged.</div>
            ) : (
              <div className="space-y-1.5">
                {gateSummary.missingItems.map((item, idx) => (
                  <div key={`${item.code}-${idx}`} className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-mono text-[10px] text-amber-300 mr-2">[{item.code}]</span>
                      <span className="font-semibold text-white">{item.label}</span>
                      <div className="text-[11px] text-slate-400">{item.detail}</div>
                    </div>
                    {item.sectionNumber ? (
                      <button
                        type="button"
                        onClick={() => jumpToSection(item.sectionNumber!)}
                        className="text-[11px] font-mono text-cyan-400 hover:text-cyan-300 underline cursor-pointer shrink-0"
                      >
                        Add Evidence
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSubTab('PROCUREMENT')}
                        className="text-[11px] font-mono text-amber-400 hover:text-amber-300 underline cursor-pointer shrink-0"
                      >
                        Update Doc
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Expiring Soon */}
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
            <div className="text-xs font-mono font-bold uppercase text-amber-400 flex items-center gap-1.5">
              <Clock className="w-4 h-4" />
              <span>Expiring Soon — Within {EXPIRING_SOON_DAYS} Days ({gateSummary.expiringItems.length})</span>
            </div>
            {gateSummary.expiringItems.length === 0 ? (
              <div className="text-xs text-slate-400">No items expiring within the next {EXPIRING_SOON_DAYS} days.</div>
            ) : (
              <div className="space-y-1.5">
                {gateSummary.expiringItems.map((item, idx) => (
                  <div key={`${item.code}-${idx}`} className="p-2.5 rounded-lg bg-slate-900 border border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-mono text-[10px] text-amber-400 mr-2">[{item.code}]</span>
                      <span className="font-semibold text-white">{item.label}</span>
                      <div className="text-[11px] text-slate-400">{item.detail} • Owner: {item.owner}</div>
                    </div>
                    {item.sectionNumber ? (
                      <button
                        type="button"
                        onClick={() => jumpToSection(item.sectionNumber!)}
                        className="text-[11px] font-mono text-cyan-400 hover:text-cyan-300 underline cursor-pointer shrink-0"
                      >
                        Renew / Log
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSubTab('PROCUREMENT')}
                        className="text-[11px] font-mono text-amber-400 hover:text-amber-300 underline cursor-pointer shrink-0"
                      >
                        Renew Doc
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Pending Applicability Sections */}
          {gateSummary.pendingSections.length > 0 && (
            <div className="p-3.5 rounded-xl bg-slate-950 border border-cyan-500/20 space-y-2">
              <div className="text-xs font-mono font-bold uppercase text-cyan-300">
                Pending Applicability Confirmation ({gateSummary.pendingSections.length})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                {gateSummary.pendingSections.map(s => {
                  const { title } = getSectionTitleAndRef(s, regime);
                  return (
                    <button
                      key={s.number}
                      type="button"
                      onClick={() => jumpToSection(s.number)}
                      className="text-left p-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 transition cursor-pointer"
                    >
                      <span className="font-mono text-[10px] text-cyan-400 mr-1.5">[{s.code}]</span>
                      {title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default SafetyFileReadinessManager;
