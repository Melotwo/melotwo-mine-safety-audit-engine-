import React, { useState } from 'react';
import {
  Users,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Trash2,
  Download,
  FileSignature,
  ClipboardList
} from 'lucide-react';
import {
  AuditCloseOutLogState,
  IncidentCorrectiveActionEntry,
  SafetyFileRegime,
  ToolboxTalkEntry
} from '../types/tenderTypes';
import { REGIME_CONFIG } from '../services/safetyFileReadinessService';

export interface AuditCloseOutLogProps {
  regime: SafetyFileRegime;
  companyName: string;
  auditCloseOutLog: AuditCloseOutLogState;
  onChange: React.Dispatch<React.SetStateAction<AuditCloseOutLogState>>;
}

type LogSubTab = 'TOOLBOX' | 'INCIDENTS' | 'CLOSEOUT';

export const AuditCloseOutLog: React.FC<AuditCloseOutLogProps> = ({
  regime,
  companyName,
  auditCloseOutLog,
  onChange
}) => {
  const [subTab, setSubTab] = useState<LogSubTab>('TOOLBOX');
  const regimeMeta = REGIME_CONFIG[regime];

  const [newTalk, setNewTalk] = useState({
    date: new Date().toISOString().slice(0, 10),
    topic: '',
    presenter: '',
    attendeeCount: 8,
    attendanceSigned: true,
    notes: ''
  });

  const [newAction, setNewAction] = useState<{
    date: string;
    type: IncidentCorrectiveActionEntry['type'];
    severity: IncidentCorrectiveActionEntry['severity'];
    description: string;
    rootCause: string;
    correctiveAction: string;
    responsiblePerson: string;
    dueDate: string;
  }>({
    date: new Date().toISOString().slice(0, 10),
    type: 'NEAR_MISS',
    severity: 'MEDIUM',
    description: '',
    rootCause: '',
    correctiveAction: '',
    responsiblePerson: '',
    dueDate: ''
  });

  const openCount = auditCloseOutLog.incidentActions.filter(a => a.status !== 'CLOSED').length;

  const handleAddTalk = () => {
    if (!newTalk.topic.trim()) return;
    const entry: ToolboxTalkEntry = {
      id: `tbt-${Date.now()}`,
      date: newTalk.date,
      topic: newTalk.topic.trim(),
      presenter: newTalk.presenter.trim() || 'Site Supervisor',
      attendeeCount: Math.max(1, Number(newTalk.attendeeCount) || 1),
      attendanceSigned: newTalk.attendanceSigned,
      notes: newTalk.notes.trim() || undefined
    };
    onChange(prev => ({ ...prev, toolboxTalks: [entry, ...prev.toolboxTalks] }));
    setNewTalk({
      date: new Date().toISOString().slice(0, 10),
      topic: '',
      presenter: '',
      attendeeCount: 8,
      attendanceSigned: true,
      notes: ''
    });
  };

  const handleDeleteTalk = (id: string) => {
    onChange(prev => ({ ...prev, toolboxTalks: prev.toolboxTalks.filter(t => t.id !== id) }));
  };

  const handleAddAction = () => {
    if (!newAction.description.trim() || !newAction.correctiveAction.trim()) return;
    const entry: IncidentCorrectiveActionEntry = {
      id: `inc-${Date.now()}`,
      date: newAction.date,
      type: newAction.type,
      severity: newAction.severity,
      description: newAction.description.trim(),
      rootCause: newAction.rootCause.trim() || undefined,
      correctiveAction: newAction.correctiveAction.trim(),
      responsiblePerson: newAction.responsiblePerson.trim() || 'Unassigned',
      dueDate: newAction.dueDate,
      status: 'OPEN'
    };
    onChange(prev => ({ ...prev, incidentActions: [entry, ...prev.incidentActions] }));
    setNewAction({
      date: new Date().toISOString().slice(0, 10),
      type: 'NEAR_MISS',
      severity: 'MEDIUM',
      description: '',
      rootCause: '',
      correctiveAction: '',
      responsiblePerson: '',
      dueDate: ''
    });
  };

  const handleUpdateActionStatus = (id: string, status: IncidentCorrectiveActionEntry['status']) => {
    onChange(prev => ({
      ...prev,
      incidentActions: prev.incidentActions.map(a => (a.id === id ? { ...a, status } : a))
    }));
  };

  const handleDeleteAction = (id: string) => {
    onChange(prev => ({
      ...prev,
      incidentActions: prev.incidentActions.filter(a => a.id !== id)
    }));
  };

  const handleExportCsv = () => {
    const lines: string[] = [
      'REGISTER,DATE,TYPE/TOPIC,SEVERITY/ATTENDEES,OWNER/PRESENTER,DUE/SIGNED,STATUS,DETAIL'
    ];
    const esc = (v: string) => `"${(v || '').replace(/"/g, '""')}"`;

    auditCloseOutLog.toolboxTalks.forEach(t => {
      lines.push(
        `TOOLBOX_TALK,${t.date},${esc(t.topic)},${t.attendeeCount},${esc(t.presenter)},${t.attendanceSigned ? 'SIGNED' : 'UNSIGNED'},LOGGED,${esc(t.notes || '')}`
      );
    });
    auditCloseOutLog.incidentActions.forEach(a => {
      lines.push(
        `CORRECTIVE_ACTION,${a.date},${a.type},${a.severity},${esc(a.responsiblePerson)},${a.dueDate || 'TBD'},${a.status},${esc(`${a.description} | Action: ${a.correctiveAction}`)}`
      );
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${companyName.replace(/[^a-zA-Z0-9]/g, '_')}_Audit_CloseOut_Log.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const closeOut = auditCloseOutLog.closeOut;

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-800">
        <div>
          <h4 className="text-xs sm:text-sm font-bold text-white uppercase tracking-wider font-mono text-amber-400">
            Audit &amp; Close-Out Log
          </h4>
          <p className="text-[11px] text-slate-400">
            Lightweight register for Toolbox Talks, {regimeMeta.incidentRef} corrective actions, and final Handover / Close-Out sign-off.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white cursor-pointer shrink-0"
        >
          <Download className="w-3.5 h-3.5 text-amber-400" />
          <span>Export Log (.CSV)</span>
        </button>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-950 rounded-xl border border-slate-800 text-[11px] font-mono">
        <button
          type="button"
          onClick={() => setSubTab('TOOLBOX')}
          className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 cursor-pointer ${
            subTab === 'TOOLBOX' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Toolbox Talks ({auditCloseOutLog.toolboxTalks.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('INCIDENTS')}
          className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 cursor-pointer ${
            subTab === 'INCIDENTS' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>Incident / Near-Miss Actions</span>
          {openCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black bg-rose-600 text-white">
              {openCount} open
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('CLOSEOUT')}
          className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 cursor-pointer ${
            subTab === 'CLOSEOUT' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <FileSignature className="w-3.5 h-3.5" />
          <span>Handover &amp; Close-Out</span>
        </button>
      </div>

      {/* TOOLBOX TALKS */}
      {subTab === 'TOOLBOX' && (
        <div className="space-y-3">
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
            <div className="text-[10px] font-mono font-bold uppercase text-slate-300">Log Toolbox Talk / Pre-Shift Briefing</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <input
                type="date"
                value={newTalk.date}
                onChange={(e) => setNewTalk(prev => ({ ...prev, date: e.target.value }))}
                className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
              />
              <input
                type="text"
                value={newTalk.topic}
                onChange={(e) => setNewTalk(prev => ({ ...prev, topic: e.target.value }))}
                placeholder="Topic discussed *"
                className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
              <input
                type="text"
                value={newTalk.presenter}
                onChange={(e) => setNewTalk(prev => ({ ...prev, presenter: e.target.value }))}
                placeholder="Presenter / Supervisor"
                className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
              <input
                type="number"
                min={1}
                value={newTalk.attendeeCount}
                onChange={(e) => setNewTalk(prev => ({ ...prev, attendeeCount: Number(e.target.value) }))}
                placeholder="Attendees"
                className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <input
                type="text"
                value={newTalk.notes}
                onChange={(e) => setNewTalk(prev => ({ ...prev, notes: e.target.value }))}
                placeholder="Key hazard points / crew feedback (optional)"
                className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
              <label className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-300 shrink-0 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newTalk.attendanceSigned}
                  onChange={(e) => setNewTalk(prev => ({ ...prev, attendanceSigned: e.target.checked }))}
                  className="accent-emerald-500"
                />
                Attendance Signed
              </label>
              <button
                type="button"
                onClick={handleAddTalk}
                disabled={!newTalk.topic.trim()}
                className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Talk</span>
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {auditCloseOutLog.toolboxTalks.map(t => (
              <div
                key={t.id}
                className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-mono text-slate-400">{t.date}</span>
                    <span className="text-xs font-bold text-white">{t.topic}</span>
                    <span
                      className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                        t.attendanceSigned
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                      }`}
                    >
                      {t.attendanceSigned ? 'Signed Register' : 'Unsigned'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    Presenter: {t.presenter} • {t.attendeeCount} attendee(s)
                    {t.notes ? ` • ${t.notes}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteTalk(t.id)}
                  className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg hover:bg-rose-500/10 self-end sm:self-center cursor-pointer"
                  title="Remove entry"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            {auditCloseOutLog.toolboxTalks.length === 0 && (
              <div className="p-5 rounded-xl border border-dashed border-slate-800 text-center text-xs text-slate-400">
                No toolbox talks logged yet.
              </div>
            )}
          </div>
        </div>
      )}

      {/* INCIDENT / NEAR-MISS CORRECTIVE ACTIONS */}
      {subTab === 'INCIDENTS' && (
        <div className="space-y-3">
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
            <div className="text-[10px] font-mono font-bold uppercase text-slate-300">
              Log Incident, Near-Miss or Unsafe Act ({regimeMeta.incidentRef})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <input
                type="date"
                value={newAction.date}
                onChange={(e) => setNewAction(prev => ({ ...prev, date: e.target.value }))}
                className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
              />
              <select
                value={newAction.type}
                onChange={(e) => setNewAction(prev => ({ ...prev, type: e.target.value as IncidentCorrectiveActionEntry['type'] }))}
                className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
              >
                <option value="NEAR_MISS">Near-Miss</option>
                <option value="INCIDENT">Incident / Injury</option>
                <option value="UNSAFE_ACT">Unsafe Act / Condition</option>
              </select>
              <select
                value={newAction.severity}
                onChange={(e) => setNewAction(prev => ({ ...prev, severity: e.target.value as IncidentCorrectiveActionEntry['severity'] }))}
                className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
              >
                <option value="LOW">Low Severity</option>
                <option value="MEDIUM">Medium Severity</option>
                <option value="HIGH">High Severity</option>
                <option value="CRITICAL">Critical / Reportable</option>
              </select>
              <input
                type="date"
                value={newAction.dueDate}
                onChange={(e) => setNewAction(prev => ({ ...prev, dueDate: e.target.value }))}
                title="Target close-out date"
                className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={newAction.description}
                onChange={(e) => setNewAction(prev => ({ ...prev, description: e.target.value }))}
                placeholder="Event / hazard description *"
                className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
              />
              <input
                type="text"
                value={newAction.correctiveAction}
                onChange={(e) => setNewAction(prev => ({ ...prev, correctiveAction: e.target.value }))}
                placeholder="Required corrective action *"
                className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <input
                type="text"
                value={newAction.rootCause}
                onChange={(e) => setNewAction(prev => ({ ...prev, rootCause: e.target.value }))}
                placeholder="Immediate / root cause (optional)"
                className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
              />
              <input
                type="text"
                value={newAction.responsiblePerson}
                onChange={(e) => setNewAction(prev => ({ ...prev, responsiblePerson: e.target.value }))}
                placeholder="Responsible person"
                className="sm:w-48 bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={handleAddAction}
                disabled={!newAction.description.trim() || !newAction.correctiveAction.trim()}
                className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 text-xs font-bold cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log Action</span>
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {auditCloseOutLog.incidentActions.map(a => (
              <div
                key={a.id}
                className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                      <span className="text-slate-400">{a.date}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200 font-bold">
                        {a.type.replace('_', ' ')}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-bold border ${
                          a.severity === 'CRITICAL' || a.severity === 'HIGH'
                            ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                            : a.severity === 'MEDIUM'
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                            : 'bg-slate-800 text-slate-300 border-slate-700'
                        }`}
                      >
                        {a.severity}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-white">{a.description}</div>
                    <div className="text-[11px] text-slate-300">
                      <strong>Action:</strong> {a.correctiveAction}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 flex flex-wrap gap-x-3">
                      <span>Owner: {a.responsiblePerson}</span>
                      <span>Due: {a.dueDate || 'TBD'}</span>
                      {a.rootCause && <span>Cause: {a.rootCause}</span>}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-start">
                    <select
                      value={a.status}
                      onChange={(e) => handleUpdateActionStatus(a.id, e.target.value as IncidentCorrectiveActionEntry['status'])}
                      className={`bg-slate-900 border rounded-lg px-2 py-1 text-[10px] font-mono font-bold cursor-pointer ${
                        a.status === 'CLOSED'
                          ? 'border-emerald-500/40 text-emerald-300'
                          : a.status === 'IN_PROGRESS'
                          ? 'border-amber-500/40 text-amber-300'
                          : 'border-rose-500/40 text-rose-300'
                      }`}
                    >
                      <option value="OPEN">OPEN</option>
                      <option value="IN_PROGRESS">IN PROGRESS</option>
                      <option value="CLOSED">CLOSED</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => handleDeleteAction(a.id)}
                      className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg hover:bg-rose-500/10 cursor-pointer"
                      title="Delete corrective action"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
            {auditCloseOutLog.incidentActions.length === 0 && (
              <div className="p-5 rounded-xl border border-dashed border-slate-800 text-center text-xs text-slate-400">
                No incidents or near-miss actions logged.
              </div>
            )}
          </div>
        </div>
      )}

      {/* HANDOVER / CLOSE-OUT SIGN-OFF */}
      {subTab === 'CLOSEOUT' && (
        <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <ClipboardList className="w-4 h-4 text-cyan-400" />
              <span>Site Handover &amp; Safety File Close-Out Sign-Off</span>
            </div>
            <span
              className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full border ${
                closeOut.contractorSigned && closeOut.clientSigned
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
              }`}
            >
              {closeOut.contractorSigned && closeOut.clientSigned
                ? '✓ Signed Off & Archived'
                : 'Awaiting Dual Sign-Off'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-[10px] font-mono text-slate-400 mb-1">Handover / Close-Out Date</label>
              <input
                type="date"
                value={closeOut.handoverDate}
                onChange={(e) =>
                  onChange(prev => ({ ...prev, closeOut: { ...prev.closeOut, handoverDate: e.target.value } }))
                }
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-cyan-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono text-slate-400 mb-1">Site / Project Reference</label>
              <input
                type="text"
                value={closeOut.siteOrProjectRef}
                onChange={(e) =>
                  onChange(prev => ({ ...prev, closeOut: { ...prev.closeOut, siteOrProjectRef: e.target.value } }))
                }
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono text-slate-400 mb-1">Archive Reference</label>
              <input
                type="text"
                value={closeOut.archiveReference}
                onChange={(e) =>
                  onChange(prev => ({ ...prev, closeOut: { ...prev.closeOut, archiveReference: e.target.value } }))
                }
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Contractor Signatory */}
            <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2">
              <div className="text-[10px] font-mono font-bold uppercase text-slate-300">Contractor Sign-Off</div>
              <input
                type="text"
                value={closeOut.contractorSignatory}
                onChange={(e) =>
                  onChange(prev => ({ ...prev, closeOut: { ...prev.closeOut, contractorSignatory: e.target.value } }))
                }
                placeholder="Full name"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500"
              />
              <input
                type="text"
                value={closeOut.contractorRole}
                onChange={(e) =>
                  onChange(prev => ({ ...prev, closeOut: { ...prev.closeOut, contractorRole: e.target.value } }))
                }
                placeholder="Role / statutory appointment"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500"
              />
              <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={closeOut.contractorSigned}
                  onChange={(e) =>
                    onChange(prev => ({ ...prev, closeOut: { ...prev.closeOut, contractorSigned: e.target.checked } }))
                  }
                  className="accent-emerald-500 w-4 h-4"
                />
                <span>Confirmed complete &amp; handed over</span>
              </label>
            </div>

            {/* Client Signatory */}
            <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2">
              <div className="text-[10px] font-mono font-bold uppercase text-slate-300">Principal Client / Mine Representative</div>
              <input
                type="text"
                value={closeOut.clientSignatory}
                onChange={(e) =>
                  onChange(prev => ({ ...prev, closeOut: { ...prev.closeOut, clientSignatory: e.target.value } }))
                }
                placeholder="Full name"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500"
              />
              <input
                type="text"
                value={closeOut.clientRole}
                onChange={(e) =>
                  onChange(prev => ({ ...prev, closeOut: { ...prev.closeOut, clientRole: e.target.value } }))
                }
                placeholder="Role (e.g. Client SHE Manager / Pr.CHSA)"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500"
              />
              <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={closeOut.clientSigned}
                  onChange={(e) =>
                    onChange(prev => ({ ...prev, closeOut: { ...prev.closeOut, clientSigned: e.target.checked } }))
                  }
                  className="accent-emerald-500 w-4 h-4"
                />
                <span>Accepted for archive / close-out</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-mono text-slate-400 mb-1">
                Open Actions &amp; Exit Medical Notes ({openCount} open corrective action{openCount === 1 ? '' : 's'})
              </label>
              <textarea
                rows={2}
                value={closeOut.openActionsNote}
                onChange={(e) =>
                  onChange(prev => ({ ...prev, closeOut: { ...prev.closeOut, openActionsNote: e.target.value } }))
                }
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono text-slate-400 mb-1">Lessons Learned / Close-Out Remarks</label>
              <textarea
                rows={2}
                value={closeOut.lessonsLearned}
                onChange={(e) =>
                  onChange(prev => ({ ...prev, closeOut: { ...prev.closeOut, lessonsLearned: e.target.value } }))
                }
                placeholder="Key safety learnings to carry into the next project..."
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AuditCloseOutLog;
