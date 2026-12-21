import {
  SafetyFileRegime,
  SectionApplicability,
  EvidenceStatus,
  SectionEvidenceRecord,
  SectionReadinessState,
  ProcurementDocItem,
  AuditCloseOutLogState
} from '../types/tenderTypes';

export const EXPIRING_SOON_DAYS = 30;

export interface RegimeMetadata {
  id: SafetyFileRegime;
  label: string;
  shortLabel: string;
  badgeText: string;
  regulator: string;
  primaryStatute: string;
  agreementTerm: string;
  leadAppointeeLabel: string;
  managerAppointeeLabel: string;
  riskAssessmentTerm: string;
  incidentRef: string;
  complianceNoteTitle: string;
  complianceNote: string;
  differences: string[];
}

export const REGIME_CONFIG: Record<SafetyFileRegime, RegimeMetadata> = {
  construction_ohsa: {
    id: 'construction_ohsa',
    label: 'Construction (OHSA / CR 2014)',
    shortLabel: 'Construction (OHSA)',
    badgeText: 'OHSA 85/1993 • CR 2014',
    regulator: 'Department of Employment and Labour (DEL)',
    primaryStatute: 'Occupational Health and Safety Act 85 of 1993 & Construction Regulations 2014',
    agreementTerm: 'Section 37(2) Mandatary Agreement',
    leadAppointeeLabel: '16.2 Assistant to CEO / Site Lead',
    managerAppointeeLabel: 'Construction Manager (CR 8.1) & Supervisor (CR 8.7)',
    riskAssessmentTerm: 'Baseline & Issue-Based Risk Assessment (CR 9 HIRA)',
    incidentRef: 'GAR 9 / Section 24 Reportable Incident',
    complianceNoteTitle: 'DEL / Construction Regulations 2014 Scope',
    complianceNote:
      'Regulated by the Department of Employment and Labour (DEL) under OHSA Act 85 of 1993 and Construction Regulations 2014. Applies to building, civil, mechanical, electrical, and renovation sites outside mine boundaries.',
    differences: [
      'Regulator: DEL Labour Inspectors (not DMRE). Stop-work orders are issued via Prohibition / Contravention Notices (Sec 30).',
      'Mandatory agreement: OHS Act Section 37(2) between Principal Client/Contractor and Mandatary.',
      'Permit/Notification: CR 3 Construction Work Permit or CR 4 Notification of Construction Work where thresholds apply.',
      'Site appointments: Sec 16.2, CR 8.1 / 8.2 / 8.7, CR 9 Risk Assessor, Sec 17 SHE Rep, GSR 3 First Aider, GAR 9 Investigator.'
    ]
  },
  mining_mhsa: {
    id: 'mining_mhsa',
    label: 'Mining (MHSA / COPs - verify mine-specific formats)',
    shortLabel: 'Mining (MHSA / COPs)',
    badgeText: 'MHSA 29/1996 • COPs',
    regulator: 'Department of Mineral Resources and Energy (DMRE) — MHSI',
    primaryStatute: 'Mine Health and Safety Act 29 of 1996, Regulations & Mandatory Codes of Practice (COPs)',
    agreementTerm: 'MHSA Sec 10 / 2.6.1 Contractor Mandate & Mine Entry SLA',
    leadAppointeeLabel: 'MHSA Sec 4.1 / Sec 3.1(a) Employer / Responsible Person',
    managerAppointeeLabel: 'MHSA Sec 2.6.1 / 2.13.1 Engineer / Shaft Supervisor',
    riskAssessmentTerm: 'MHSA Sec 11 Risk Assessment & Mandatory COP Alignment',
    incidentRef: 'MHSA Sec 11(5) / Sec 23 & 24 Inspector Reporting',
    complianceNoteTitle: 'DMRE Mining Scope — Verify Mine-Specific Formats',
    complianceNote:
      'Regulated by the DMRE Mine Health and Safety Inspectorate under MHSA Act 29 of 1996. Always verify each host mine’s specific COP templates, Section 10 / contractor packs, and shaft gate access standards before submission.',
    differences: [
      'Regulator: DMRE Principal Inspector of Mines. Section 54/55 instructions can halt affected operations immediately.',
      'Mandatory COPs: Operations must align with mine-specific Mandatory Codes of Practice (e.g., Fall of Ground, Trackless Mobile Machinery, Occupational Hygiene).',
      'Medical & Access: Annexure 3 Certificate of Fitness / Exit Medicals and shaft/lamp-room onboarding are strictly mine-specific.',
      'Appointments & OEMs: MHSA Sec 2.6.1 / 2.13.1 / 2.13.3.1 GCC engineers and Section 21 OEM/supplier safety declarations apply.'
    ]
  }
};

export interface SafetyFileSectionDef {
  number: number;
  code: string;
  constructionTitle: string;
  constructionRef: string;
  miningTitle: string;
  miningRef: string;
  defaultApplicability: SectionApplicability;
  recommendedEvidence: string;
  miningOnlyHint?: boolean;
  constructionHint?: string;
}

export const MASTER_20_SECTIONS: SafetyFileSectionDef[] = [
  {
    number: 1,
    code: 'SEC-01',
    constructionTitle: 'OHS Act Section 37(2) Mandatary Agreement',
    constructionRef: 'OHSA 85/1993 Sec 37(2)',
    miningTitle: 'MHSA Contractor Mandate & Section 10 / Host Mine Agreement',
    miningRef: 'MHSA 29/1996 Sec 10 • Verify mine format',
    defaultApplicability: 'APPLICABLE',
    recommendedEvidence: 'Signed Mandatary Agreement / Mine Entry SLA'
  },
  {
    number: 2,
    code: 'SEC-02',
    constructionTitle: 'Statutory Registration, OHS Policy & CR 3/4 Notification',
    constructionRef: 'CR 2014 Reg 3 & 4 / COIDA',
    miningTitle: 'Mine Registration, H&S Policy & Statutory Clearance Pack',
    miningRef: 'MHSA Sec 7 & 8 / DMRE',
    defaultApplicability: 'APPLICABLE',
    recommendedEvidence: 'Signed H&S Policy, CIPC & Work Notification / Mine Authorization'
  },
  {
    number: 3,
    code: 'SEC-03',
    constructionTitle: 'Statutory Appointments (16.2, CR 8.1/8.7, Sec 17, GAR 9)',
    constructionRef: 'OHSA Sec 16.2 / CR 8 / GSR 3',
    miningTitle: 'MHSA Statutory Appointments (3.1(a), 2.6.1, 2.13.1, H&S Rep)',
    miningRef: 'MHSA Regs • Verify host mine templates',
    defaultApplicability: 'APPLICABLE',
    recommendedEvidence: 'Signed Appointment Letters & Competency Certificates'
  },
  {
    number: 4,
    code: 'SEC-04',
    constructionTitle: 'Baseline & Issue-Based Risk Assessments (CR 9 HIRA)',
    constructionRef: 'CR 2014 Reg 9',
    miningTitle: 'MHSA Section 11 Risk Assessments (Baseline / Issue / Continuous)',
    miningRef: 'MHSA Sec 11 / Mandatory COPs',
    defaultApplicability: 'APPLICABLE',
    recommendedEvidence: 'Approved HIRA Matrix & Employee Sign-Off Sheet'
  },
  {
    number: 5,
    code: 'SEC-05',
    constructionTitle: 'Safe Work Procedures (SWPs) — Active Trade Scope',
    constructionRef: 'OHSA Sec 8(2)(e) / SANS',
    miningTitle: 'Standards, SWPs & Mine COP-Aligned Work Procedures',
    miningRef: 'MHSA Sec 9 / Host Mine COPs',
    defaultApplicability: 'APPLICABLE',
    recommendedEvidence: 'Signed Trade SWPs & Task Training Records'
  },
  {
    number: 6,
    code: 'SEC-06',
    constructionTitle: 'Method Statements & Construction Safety Plan (CR 7)',
    constructionRef: 'CR 2014 Reg 7',
    miningTitle: 'Scope-Specific Method Statements & Execution Plan',
    miningRef: 'MHSA Sec 11 / Mine Engineering Sign-Off',
    defaultApplicability: 'APPLICABLE',
    recommendedEvidence: 'Client-Approved Method Statement & SHE Plan'
  },
  {
    number: 7,
    code: 'SEC-07',
    constructionTitle: 'Fall Protection Plan & Working at Heights (CR 10)',
    constructionRef: 'CR 2014 Reg 10 / SANS 50361',
    miningTitle: 'Working at Heights / Shaft Edge & Harness Rescue Plan',
    miningRef: 'MHSA Regs / Mine COP (if elevated)',
    defaultApplicability: 'PENDING',
    recommendedEvidence: 'Fall Protection Plan, Rescue Plan & Harness Inspection Log'
  },
  {
    number: 8,
    code: 'SEC-08',
    constructionTitle: 'Plant, Machinery, Ladder & Power Tool Registers',
    constructionRef: 'CR 23 / DMR / EMR 9',
    miningTitle: 'TMM, Lifting Equipment & Pre-Use Checklist Registers',
    miningRef: 'MHSA Reg 8.10 / TMM COP',
    defaultApplicability: 'APPLICABLE',
    recommendedEvidence: 'Equipment Register, Load Test Certs & Pre-Use Checklists'
  },
  {
    number: 9,
    code: 'SEC-09',
    constructionTitle: 'Hazardous Chemical Substances (HCS) & 16-Point SDS',
    constructionRef: 'HCAR 2021 / SANS 10234',
    miningTitle: 'Hazardous Substances, Reagents & 16-Point SDS Register',
    miningRef: 'MHSA Reg 9 / Occupational Hygiene COP',
    defaultApplicability: 'PENDING',
    recommendedEvidence: 'Chemical Inventory & Current 16-Point SDS Files'
  },
  {
    number: 10,
    code: 'SEC-10',
    constructionTitle: 'PPE Issuance, Matrix & Condition Inspection Register',
    constructionRef: 'GSR 2 / SANS PPE Specs',
    miningTitle: 'PPE Issuance, SANS Spec & Self-Rescuer / Lamp Register',
    miningRef: 'MHSA Sec 6 / SANS 10049 / Self-Rescuer COP',
    defaultApplicability: 'APPLICABLE',
    recommendedEvidence: 'Signed PPE Issue Log & Monthly Inspection Sheet'
  },
  {
    number: 11,
    code: 'SEC-11',
    constructionTitle: 'Emergency Preparedness, First Aid & Evacuation Plan',
    constructionRef: 'GSR 3 / ERW 9 / CR 29',
    miningTitle: 'Emergency Response, Refuge Bay & Proto Team Liaison Plan',
    miningRef: 'MHSA Reg 16 / Emergency COP',
    defaultApplicability: 'APPLICABLE',
    recommendedEvidence: 'Emergency Flowchart, Contact List & Drill Register'
  },
  {
    number: 12,
    code: 'SEC-12',
    constructionTitle: 'Incident Notification (GAR 9) & Investigation Protocols',
    constructionRef: 'OHSA Sec 24 / GAR 9',
    miningTitle: 'Incident / Near-Miss Reporting (MHSA Sec 11(5) / Sec 23 & 24)',
    miningRef: 'MHSA Sec 11(5) / DMRE SAMRASS',
    defaultApplicability: 'APPLICABLE',
    recommendedEvidence: 'Incident Procedure, Blank Forms & CAPA Register'
  },
  {
    number: 13,
    code: 'SEC-13',
    constructionTitle: 'Toolbox Talks Schedule, Topics & Attendance Sign-Offs',
    constructionRef: 'OHSA Sec 8(2)(e) / CR 7',
    miningTitle: 'Daily Pre-Shift Safety Talks & Toolbox Register',
    miningRef: 'MHSA Sec 10 / Shift Briefings',
    defaultApplicability: 'APPLICABLE',
    recommendedEvidence: 'Signed Toolbox Talk Register & Topic Schedule'
  },
  {
    number: 14,
    code: 'SEC-14',
    constructionTitle: 'Employee Inductions, ID Copies & Annexure 3 Medicals',
    constructionRef: 'CR 7(5) / Annexure 3 Fitness',
    miningTitle: 'Mine Inductions, Annexure 3 Fitness & Red Ticket / Exit Medicals',
    miningRef: 'MHSA Sec 13 / Mine Medical Hub',
    defaultApplicability: 'APPLICABLE',
    recommendedEvidence: 'Valid Certificates of Fitness & Signed Induction Cards'
  },
  {
    number: 15,
    code: 'SEC-15',
    constructionTitle: 'Temporary Services, Welding/Gas & Electrical Compliance',
    constructionRef: 'SANS 10142-1 / EIR / PER',
    miningTitle: 'Gas Reticulation, Pressure Vessels & Sec 21 OEM Declarations',
    miningRef: 'MHSA Sec 21 / SANS 10108 / PER',
    defaultApplicability: 'PENDING',
    recommendedEvidence: 'CoC / Hydrostatic Test Certs / OEM Safety Declarations',
    miningOnlyHint: false
  },
  {
    number: 16,
    code: 'SEC-16',
    constructionTitle: 'Site Access Control, Security & Visitor Register',
    constructionRef: 'CR 2014 Reg 7 / Site Rules',
    miningTitle: 'Underground Turnstile Headcount & Blasting Zone Clearance',
    miningRef: 'MHSA Reg 4 / Explosives COP (if blasting)',
    defaultApplicability: 'PENDING',
    recommendedEvidence: 'Access Control Log / Blasting Master Clearance (if applicable)'
  },
  {
    number: 17,
    code: 'SEC-17',
    constructionTitle: 'Subcontractor Management & CR 7(1)(c) Audits',
    constructionRef: 'CR 2014 Reg 7(1)(c) & (e)',
    miningTitle: 'Subcontractor Governance & Core Drilling / Ops Logs',
    miningRef: 'MHSA Sec 10 / Host Mine Governance',
    defaultApplicability: 'PENDING',
    recommendedEvidence: 'Subcontractor Audit Sheet or Drilling/Ops Telemetry Log'
  },
  {
    number: 18,
    code: 'SEC-18',
    constructionTitle: 'Traffic Accommodation, Signage & Housekeeping Logs',
    constructionRef: 'CR 20 / CR 27 / SARTSM',
    miningTitle: 'Wear Modeling, Critical Equipment Degradation & Inspection Log',
    miningRef: 'MHSA Reg 8 / SANS 10375',
    defaultApplicability: 'PENDING',
    recommendedEvidence: 'Signage/Housekeeping Checklist or Wear Inspection Schedule'
  },
  {
    number: 19,
    code: 'SEC-19',
    constructionTitle: 'Environmental Management, Waste & Spill Control Plan',
    constructionRef: 'NEMA / Waste Act / DWS',
    miningTitle: 'Environmental, Tailings/Effluent & Waste Management Log',
    miningRef: 'NEMA / WULA / EMP Commitments',
    defaultApplicability: 'PENDING',
    recommendedEvidence: 'Waste Manifest, Spill Kit Check & EMP Compliance Notes'
  },
  {
    number: 20,
    code: 'SEC-20',
    constructionTitle: 'Internal Audits, Close-Out Sign-Off & QR Verification Seal',
    constructionRef: 'CR 7(1)(c)(vii) / SACPCMP',
    miningTitle: 'Internal Audits, Close-Out Pack & QR Verification Seal',
    miningRef: 'MHSA Sec 12 / DMRE Audit Trail',
    defaultApplicability: 'APPLICABLE',
    recommendedEvidence: 'Audit Checklist, Close-Out Sign-Off & QR Seal'
  }
];

export function getSectionTitleAndRef(section: SafetyFileSectionDef, regime: SafetyFileRegime) {
  return regime === 'mining_mhsa'
    ? { title: section.miningTitle, ref: section.miningRef }
    : { title: section.constructionTitle, ref: section.constructionRef };
}

function daysFromToday(dateStr: string): number | null {
  if (!dateStr) return null;
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.ceil((parsed.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function offsetDateIso(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

export function getDaysUntilExpiry(expiryDate?: string): number | null {
  if (!expiryDate) return null;
  return daysFromToday(expiryDate);
}

export function computeRecordStatus(record: {
  fileName?: string;
  owner?: string;
  issueDate?: string;
  expiryDate?: string;
}): EvidenceStatus {
  const hasMetadata = Boolean(
    (record.fileName && record.fileName.trim()) ||
    (record.owner && record.owner.trim() && record.issueDate && record.issueDate.trim())
  );
  if (!hasMetadata) return 'MISSING';

  if (record.expiryDate && record.expiryDate.trim()) {
    const daysLeft = daysFromToday(record.expiryDate);
    if (daysLeft === null) return 'MISSING';
    if (daysLeft < 0) return 'EXPIRED';
    if (daysLeft <= EXPIRING_SOON_DAYS) return 'EXPIRING_SOON';
  }
  return 'VALID';
}

export function computeSectionEvidenceStatus(state: SectionReadinessState | undefined): EvidenceStatus {
  if (!state || !state.evidence || state.evidence.length === 0) return 'MISSING';
  const statuses = state.evidence.map(e => computeRecordStatus(e));
  if (statuses.includes('EXPIRED')) return 'EXPIRED';
  if (statuses.includes('MISSING')) return 'MISSING';
  if (statuses.includes('EXPIRING_SOON')) return 'EXPIRING_SOON';
  return 'VALID';
}

export function createDefaultProcurementPack(companyName = 'Apex Trade & Civils (Pty) Ltd'): ProcurementDocItem[] {
  return [
    {
      id: 'coida',
      label: 'COIDA Letter of Good Standing',
      shortDesc: 'Compensation Fund / RMA / FEM valid clearance certificate',
      required: true,
      referenceNumber: '990001248573',
      owner: 'SHEQ Administrator',
      issueDate: offsetDateIso(-320),
      expiryDate: offsetDateIso(45),
      fileName: `${companyName.replace(/[^a-zA-Z0-9]/g, '_')}_COID_LOG_2026.pdf`,
      fileSize: '342 KB',
      notes: 'Verify online via Department of Employment and Labour portal.'
    },
    {
      id: 'sars_tax',
      label: 'Tax / SARS Compliance Status (TCS PIN)',
      shortDesc: 'SARS eFiling valid Tax Compliance Status PIN letter',
      required: true,
      referenceNumber: '9482716301',
      owner: 'Finance Officer',
      issueDate: offsetDateIso(-160),
      expiryDate: offsetDateIso(18),
      fileName: `${companyName.replace(/[^a-zA-Z0-9]/g, '_')}_SARS_TCS_PIN.pdf`,
      fileSize: '180 KB',
      notes: 'Renew PIN letter before expiry to avoid tender gate rejection.'
    },
    {
      id: 'bbbee',
      label: 'B-BBEE Certificate / Sworn Affidavit',
      shortDesc: 'Valid SANAS accredited certificate or CIPC/EME sworn affidavit',
      required: true,
      referenceNumber: 'BBBEE-L2-2026',
      owner: 'Compliance Lead',
      issueDate: offsetDateIso(-210),
      expiryDate: offsetDateIso(155),
      fileName: `${companyName.replace(/[^a-zA-Z0-9]/g, '_')}_BBBEE_Affidavit.pdf`,
      fileSize: '264 KB'
    },
    {
      id: 'insurance',
      label: 'Public Liability / Contractor Insurance',
      shortDesc: 'Certificate of insurance (minimum limit per tender specification)',
      required: true,
      referenceNumber: '',
      owner: 'Operations Manager',
      issueDate: '',
      expiryDate: '',
      fileName: '',
      notes: 'Attach insurer confirmation letter showing cover limit and expiry.'
    },
    {
      id: 'organogram',
      label: 'Company & Site Organogram',
      shortDesc: 'Signed reporting structure linking CEO/16.2 to site team & SHE Rep',
      required: true,
      referenceNumber: 'ORG-REV-02',
      owner: 'Site Manager',
      issueDate: offsetDateIso(-30),
      expiryDate: '',
      fileName: `${companyName.replace(/[^a-zA-Z0-9]/g, '_')}_Site_Organogram.pdf`,
      fileSize: '215 KB',
      notes: 'Update whenever key appointees change.'
    }
  ];
}

export function createDefaultSectionReadiness(): Record<number, SectionReadinessState> {
  const result: Record<number, SectionReadinessState> = {};

  MASTER_20_SECTIONS.forEach(sec => {
    const base: SectionReadinessState = {
      sectionNumber: sec.number,
      applicability: sec.defaultApplicability,
      evidence: []
    };

    if (sec.number === 1) {
      base.evidence.push({
        id: 'ev-sec1-1',
        title: 'Mandatary Agreement / Site Safety SLA',
        fileName: 'Sec37_2_Mandatary_Draft.pdf',
        fileSize: '410 KB',
        owner: 'David Khumalo',
        issueDate: offsetDateIso(-12),
        expiryDate: offsetDateIso(353),
        notes: 'Awaiting client countersignature prior to site establishment.'
      });
    } else if (sec.number === 3) {
      base.evidence.push({
        id: 'ev-sec3-1',
        title: 'Primary Duty-Bearer Appointment Pack',
        fileName: 'Appointments_Bundle_Rev1.pdf',
        fileSize: '620 KB',
        owner: 'David Khumalo',
        issueDate: offsetDateIso(-45),
        expiryDate: offsetDateIso(320),
        notes: 'Includes signed acceptance by appointees.'
      });
    } else if (sec.number === 4) {
      base.evidence.push({
        id: 'ev-sec4-1',
        title: 'Baseline HIRA Matrix',
        fileName: 'Baseline_HIRA_2026.pdf',
        fileSize: '540 KB',
        owner: 'David Khumalo',
        issueDate: offsetDateIso(-35),
        expiryDate: offsetDateIso(330)
      });
    } else if (sec.number === 10) {
      base.evidence.push({
        id: 'ev-sec10-1',
        title: 'PPE Issue & Condition Register',
        fileName: 'PPE_Issue_Register_Q4.pdf',
        fileSize: '295 KB',
        owner: 'Thabo Mokoena',
        issueDate: offsetDateIso(-20),
        expiryDate: offsetDateIso(14),
        notes: 'Monthly re-inspection due in 2 weeks.'
      });
    } else if (sec.number === 14) {
      base.evidence.push({
        id: 'ev-sec14-1',
        title: 'Annexure 3 Medical Surveillance Matrix',
        fileName: 'Medicals_Summary_2026.pdf',
        fileSize: '380 KB',
        owner: 'Lerato Ndlovu',
        issueDate: offsetDateIso(-350),
        expiryDate: offsetDateIso(15),
        notes: 'Two crew fitness certificates expiring soon.'
      });
    }

    result[sec.number] = base;
  });

  return result;
}

export function createDefaultAuditCloseOutLog(
  companyName = 'Apex Trade & Civils (Pty) Ltd',
  siteRef = 'Tender No. PR-2026/088'
): AuditCloseOutLogState {
  return {
    toolboxTalks: [
      {
        id: 'tbt-1',
        date: offsetDateIso(-5),
        topic: 'Pre-Task Hazard Identification & Working Near Energised Services',
        presenter: 'David Khumalo',
        attendeeCount: 12,
        attendanceSigned: true,
        notes: 'All crew acknowledged isolation boundaries and emergency shutoffs.'
      },
      {
        id: 'tbt-2',
        date: offsetDateIso(-1),
        topic: 'Correct PPE Fitment, Heat Hydration & Housekeeping Standards',
        presenter: 'Thabo Mokoena',
        attendeeCount: 10,
        attendanceSigned: true,
        notes: 'Issued spare chinstraps and safety glasses.'
      }
    ],
    incidentActions: [
      {
        id: 'inc-1',
        date: offsetDateIso(-7),
        type: 'NEAR_MISS',
        severity: 'MEDIUM',
        description: 'Loose scaffolding toe-board identified near material hoist access.',
        rootCause: 'Clamp vibrated loose during overnight wind.',
        correctiveAction: 'Inspect, re-torque clamp, tag scaffold green, and re-brief rigging crew.',
        responsiblePerson: 'Thabo Mokoena',
        dueDate: offsetDateIso(3),
        status: 'IN_PROGRESS'
      }
    ],
    closeOut: {
      handoverDate: '',
      siteOrProjectRef: siteRef,
      contractorSignatory: 'David Khumalo',
      contractorRole: `${companyName} — Site Lead / 16.2`,
      contractorSigned: false,
      clientSignatory: '',
      clientRole: 'Principal Client Representative / SHE Manager',
      clientSigned: false,
      openActionsNote: 'Ensure all open corrective actions and exit medicals are closed prior to final sign-off.',
      archiveReference: `ARC-${new Date().getFullYear()}-001`,
      lessonsLearned: ''
    }
  };
}

export interface GateReadinessFlaggedItem {
  source: 'SECTION' | 'PROCUREMENT';
  code: string;
  sectionNumber?: number;
  label: string;
  status: EvidenceStatus;
  owner: string;
  expiryDate?: string;
  daysLeft: number | null;
  detail: string;
}

export interface GateReadinessSummary {
  totalSections: number;
  applicableCount: number;
  naCount: number;
  pendingCount: number;
  validCount: number;
  expiringCount: number;
  expiredCount: number;
  missingCount: number;
  procurementIncluded: boolean;
  procurementTotal: number;
  procurementIssuesCount: number;
  openIncidentActionsCount: number;
  readinessPct: number;
  missingItems: GateReadinessFlaggedItem[];
  expiredItems: GateReadinessFlaggedItem[];
  expiringItems: GateReadinessFlaggedItem[];
  pendingSections: SafetyFileSectionDef[];
}

export function buildGateReadinessSummary(params: {
  regime: SafetyFileRegime;
  sectionReadiness: Record<number, SectionReadinessState>;
  includeProcurementPack: boolean;
  procurementPack: ProcurementDocItem[];
  auditCloseOutLog: AuditCloseOutLogState;
}): GateReadinessSummary {
  const { regime, sectionReadiness, includeProcurementPack, procurementPack, auditCloseOutLog } = params;

  let applicableCount = 0;
  let naCount = 0;
  let pendingCount = 0;
  let validCount = 0;
  let expiringCount = 0;
  let expiredCount = 0;
  let missingCount = 0;

  const missingItems: GateReadinessFlaggedItem[] = [];
  const expiredItems: GateReadinessFlaggedItem[] = [];
  const expiringItems: GateReadinessFlaggedItem[] = [];
  const pendingSections: SafetyFileSectionDef[] = [];

  MASTER_20_SECTIONS.forEach(sec => {
    const state = sectionReadiness[sec.number] || {
      sectionNumber: sec.number,
      applicability: sec.defaultApplicability,
      evidence: []
    };
    const { title } = getSectionTitleAndRef(sec, regime);

    if (state.applicability === 'NA') {
      naCount += 1;
      return;
    }

    if (state.applicability === 'PENDING') {
      pendingCount += 1;
      pendingSections.push(sec);
      return;
    }

    applicableCount += 1;
    const status = computeSectionEvidenceStatus(state);

    if (status === 'VALID') {
      validCount += 1;
    } else if (status === 'EXPIRING_SOON') {
      expiringCount += 1;
    } else if (status === 'EXPIRED') {
      expiredCount += 1;
    } else {
      missingCount += 1;
    }

    if (!state.evidence || state.evidence.length === 0) {
      missingItems.push({
        source: 'SECTION',
        code: sec.code,
        sectionNumber: sec.number,
        label: title,
        status: 'MISSING',
        owner: 'Unassigned',
        daysLeft: null,
        detail: `No evidence logged. Recommended: ${sec.recommendedEvidence}`
      });
    } else {
      state.evidence.forEach(ev => {
        const evStatus = computeRecordStatus(ev);
        const daysLeft = getDaysUntilExpiry(ev.expiryDate);
        if (evStatus === 'MISSING') {
          missingItems.push({
            source: 'SECTION',
            code: sec.code,
            sectionNumber: sec.number,
            label: `${title} — ${ev.title || 'Untitled item'}`,
            status: 'MISSING',
            owner: ev.owner || 'Unassigned',
            expiryDate: ev.expiryDate,
            daysLeft,
            detail: 'Attach file or enter owner and issue date.'
          });
        } else if (evStatus === 'EXPIRED') {
          expiredItems.push({
            source: 'SECTION',
            code: sec.code,
            sectionNumber: sec.number,
            label: `${title} — ${ev.title}`,
            status: 'EXPIRED',
            owner: ev.owner || 'Unassigned',
            expiryDate: ev.expiryDate,
            daysLeft,
            detail: `Expired ${daysLeft !== null ? Math.abs(daysLeft) : '?'} day(s) ago (${ev.expiryDate}).`
          });
        } else if (evStatus === 'EXPIRING_SOON') {
          expiringItems.push({
            source: 'SECTION',
            code: sec.code,
            sectionNumber: sec.number,
            label: `${title} — ${ev.title}`,
            status: 'EXPIRING_SOON',
            owner: ev.owner || 'Unassigned',
            expiryDate: ev.expiryDate,
            daysLeft,
            detail: `Expires in ${daysLeft} day(s) (${ev.expiryDate}).`
          });
        }
      });
    }
  });

  let procurementIssuesCount = 0;
  let procurementValidCount = 0;

  if (includeProcurementPack) {
    procurementPack.forEach(doc => {
      const status = computeRecordStatus(doc);
      const daysLeft = getDaysUntilExpiry(doc.expiryDate);
      if (status === 'VALID') {
        procurementValidCount += 1;
      } else {
        procurementIssuesCount += 1;
        const item: GateReadinessFlaggedItem = {
          source: 'PROCUREMENT',
          code: `PROC-${doc.id.toUpperCase()}`,
          label: doc.label,
          status,
          owner: doc.owner || 'Unassigned',
          expiryDate: doc.expiryDate,
          daysLeft,
          detail:
            status === 'EXPIRED'
              ? `Expired ${daysLeft !== null ? Math.abs(daysLeft) : '?'} day(s) ago (${doc.expiryDate}).`
              : status === 'EXPIRING_SOON'
              ? `Expires in ${daysLeft} day(s) (${doc.expiryDate}).`
              : `Missing attachment or issue metadata.`
        };
        if (status === 'MISSING') missingItems.push(item);
        else if (status === 'EXPIRED') expiredItems.push(item);
        else if (status === 'EXPIRING_SOON') expiringItems.push(item);
      }
    });
  }

  const totalChecked = applicableCount + (includeProcurementPack ? procurementPack.length : 0);
  const totalPassing = validCount + (includeProcurementPack ? procurementValidCount : 0);
  const readinessPct = totalChecked === 0 ? 0 : Math.round((totalPassing / totalChecked) * 100);

  const openIncidentActionsCount = auditCloseOutLog.incidentActions.filter(a => a.status !== 'CLOSED').length;

  return {
    totalSections: MASTER_20_SECTIONS.length,
    applicableCount,
    naCount,
    pendingCount,
    validCount,
    expiringCount,
    expiredCount,
    missingCount,
    procurementIncluded: includeProcurementPack,
    procurementTotal: procurementPack.length,
    procurementIssuesCount,
    openIncidentActionsCount,
    readinessPct,
    missingItems,
    expiredItems,
    expiringItems,
    pendingSections
  };
}

export function formatGateReadinessTextReport(params: {
  companyName: string;
  projectTenderName: string;
  regime: SafetyFileRegime;
  summary: GateReadinessSummary;
}): string {
  const { companyName, projectTenderName, regime, summary } = params;
  const meta = REGIME_CONFIG[regime];
  const lines: string[] = [
    'MELOTWO GATE-READINESS SUMMARY — MISSING OR EXPIRING ITEMS',
    '==========================================================',
    `Contractor: ${companyName}`,
    `Project / Tender: ${projectTenderName || 'Not specified'}`,
    `Regime: ${meta.label}`,
    `Regulator: ${meta.regulator}`,
    `Generated: ${new Date().toISOString().slice(0, 10)}`,
    `Gate Readiness Score: ${summary.readinessPct}%`,
    `Sections: ${summary.applicableCount} Applicable | ${summary.pendingCount} Pending Review | ${summary.naCount} N/A`,
    `Status Breakdown: ${summary.validCount} Valid | ${summary.expiringCount} Expiring Soon (≤${EXPIRING_SOON_DAYS}d) | ${summary.expiredCount} Expired | ${summary.missingCount} Missing`,
    `Procurement Pack Included: ${summary.procurementIncluded ? `Yes (${summary.procurementIssuesCount} flagged)` : 'No'}`,
    `Open Incident / Near-Miss Actions: ${summary.openIncidentActionsCount}`,
    ''
  ];

  if (summary.expiredItems.length > 0) {
    lines.push('EXPIRED ITEMS (ACTION REQUIRED BEFORE GATE ENTRY):');
    summary.expiredItems.forEach(i => lines.push(`- [${i.code}] ${i.label} | Owner: ${i.owner} | ${i.detail}`));
    lines.push('');
  }

  if (summary.missingItems.length > 0) {
    lines.push('MISSING EVIDENCE ITEMS:');
    summary.missingItems.forEach(i => lines.push(`- [${i.code}] ${i.label} | Owner: ${i.owner} | ${i.detail}`));
    lines.push('');
  }

  if (summary.expiringItems.length > 0) {
    lines.push(`EXPIRING SOON (WITHIN ${EXPIRING_SOON_DAYS} DAYS):`);
    summary.expiringItems.forEach(i => lines.push(`- [${i.code}] ${i.label} | Owner: ${i.owner} | ${i.detail}`));
    lines.push('');
  }

  if (summary.pendingSections.length > 0) {
    lines.push('SECTIONS PENDING APPLICABILITY CONFIRMATION:');
    summary.pendingSections.forEach(s => {
      const { title } = getSectionTitleAndRef(s, regime);
      lines.push(`- [${s.code}] ${title}`);
    });
    lines.push('');
  }

  if (summary.expiredItems.length === 0 && summary.missingItems.length === 0 && summary.expiringItems.length === 0) {
    lines.push('No missing, expired, or expiring items flagged for active applicable sections.');
  }

  lines.push('Note: Confirm site-specific templates and COP formats directly with the host client / mine safety department.');
  return lines.join('\n');
}
