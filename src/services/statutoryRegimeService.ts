import {
  AuditCloseOutLogState,
  EquipmentRegisterCategory,
  EquipmentRegisterEntry,
  EquipmentRegisterSlot,
  InspectionFrequency,
  ProcurementDocItem,
  SafetyFileRegime,
  SectionReadinessState,
  TenderSafetyFileDraftState
} from '../types/tenderTypes';
import {
  EXPIRING_SOON_DAYS,
  MASTER_20_SECTIONS,
  computeRecordStatus,
  getDaysUntilExpiry,
  getSectionTitleAndRef
} from './safetyFileReadinessService';

export interface StatutoryAppointmentDef {
  key: keyof TenderSafetyFileDraftState['staff'];
  code: string;
  roleTitle: string;
  statutoryRef: string;
  expiryKey?: keyof TenderSafetyFileDraftState['staff'];
}

export interface StatutoryRegimePack {
  id: SafetyFileRegime;
  fileCodePrefix: string;
  coverHeading: string;
  coverSubheading: string;
  statuteBanner: string;
  authorityLabel: string;
  authorityShort: string;
  clientPartyLabel: string;
  contractorPartyLabel: string;
  agreementHeading: string;
  agreementSubheading: string;
  agreementClauses: (params: { coidNumber: string; sarsPin: string }) => string[];
  appointments: StatutoryAppointmentDef[];
  footerAuthorityLine: string;
  includeMiningAnnexures: boolean;
  manifestTitle: string;
  manifestStatutes: string[];
  defaultNotes: string;
  auditStandardNote: string;
}

/**
 * Strictly isolated statutory definitions for Mining (MHSA) vs.
 * Non-Mining / Construction (OHSA). Zero cross-regime terminology or codes.
 */
export const STATUTORY_REGIME_PACK: Record<SafetyFileRegime, StatutoryRegimePack> = {
  construction_ohsa: {
    id: 'construction_ohsa',
    fileCodePrefix: 'OHSA-CR',
    coverHeading: 'CONSTRUCTION HEALTH & SAFETY FILE',
    coverSubheading: 'CONTRACTOR STATUTORY COMPLIANCE BINDER',
    statuteBanner: 'OCCUPATIONAL HEALTH AND SAFETY ACT 85 OF 1993 & CONSTRUCTION REGULATIONS 2014',
    authorityLabel: 'Department of Employment and Labour (DEL)',
    authorityShort: 'DEL',
    clientPartyLabel: 'PRINCIPAL CONTRACTOR / CLIENT',
    contractorPartyLabel: 'MANDATARY / CONTRACTOR',
    agreementHeading: 'MANDATARY AGREEMENT IN TERMS OF SECTION 37(2)',
    agreementSubheading: 'OCCUPATIONAL HEALTH AND SAFETY ACT, 1993 (ACT NO. 85 OF 1993)',
    agreementClauses: ({ coidNumber, sarsPin }) => [
      '1. The Mandatary is an employer in its own right and undertakes to ensure that all work performed on site complies with the Occupational Health and Safety Act 85 of 1993, the Construction Regulations 2014, applicable General Safety Regulations, and relevant South African National Standards (SANS).',
      `2. The Mandatary confirms active registration with the Compensation Commissioner / mutual association under COIDA (Ref: ${coidNumber || '____________'}) and valid tax compliance status (Ref: ${sarsPin || '____________'}).`,
      '3. The Mandatary shall ensure that all employees deployed to site are medically fit for duty (Annexure 3 Certificate of Fitness), have received site-specific induction, and are provided with appropriate, inspected personal protective equipment (PPE).',
      '4. The Mandatary shall maintain current baseline and issue-based risk assessments (CR 9), safe work procedures, equipment inspection registers, and incident reporting procedures in terms of Section 24 and General Administrative Regulation 9.'
    ],
    appointments: [
      {
        key: 'ceoSupervisorName',
        code: 'SEC 16.2',
        roleTitle: 'Assistant to the Chief Executive Officer',
        statutoryRef: 'OHSA 85/1993 Sec 16(2)'
      },
      {
        key: 'constructionManagerName',
        code: 'CR 8.1',
        roleTitle: 'Construction Manager',
        statutoryRef: 'CR 2014 Reg 8(1)'
      },
      {
        key: 'assistantManagerName',
        code: 'CR 8.2 / 8.7',
        roleTitle: 'Assistant Construction Manager / Supervisor',
        statutoryRef: 'CR 2014 Reg 8(2) & 8(7)'
      },
      {
        key: 'riskAssessorName',
        code: 'CR 9',
        roleTitle: 'Competent Risk Assessor',
        statutoryRef: 'CR 2014 Reg 9(1)'
      },
      {
        key: 'safetyRepName',
        code: 'SEC 17',
        roleTitle: 'Health and Safety Representative',
        statutoryRef: 'OHSA 85/1993 Sec 17'
      },
      {
        key: 'firstAiderName',
        code: 'GSR 3',
        roleTitle: 'Appointed First Aider',
        statutoryRef: 'General Safety Regs 3',
        expiryKey: 'firstAiderExpiry'
      },
      {
        key: 'fireMarshalName',
        code: 'CR 29 / ERW 9',
        roleTitle: 'Emergency & Fire Marshal',
        statutoryRef: 'CR 2014 Reg 29 / ERW 9'
      },
      {
        key: 'incidentInvestigatorName',
        code: 'GAR 9',
        roleTitle: 'Incident Investigator',
        statutoryRef: 'General Admin Regs 9'
      }
    ],
    footerAuthorityLine:
      'Prepared in terms of the Occupational Health and Safety Act 85 of 1993 & Construction Regulations 2014 (DEL).',
    includeMiningAnnexures: false,
    manifestTitle: 'SOUTH AFRICAN CONSTRUCTION HEALTH & SAFETY FILE (OHSA / CR 2014)',
    manifestStatutes: [
      'Occupational Health and Safety Act (Act No. 85 of 1993)',
      'Construction Regulations, 2014 (GNR 84)',
      'General Administrative Regulations (GAR 9) & General Safety Regulations (GSR 2, GSR 3)',
      'Driven Machinery Regulations, 2015 (DMR 18 — where lifting machinery applies)',
      'Electrical Installation Regulations, 2009 / SANS 10142-1 (where electrical work applies)',
      'Hazardous Chemical Agents Regulations, 2021 (where chemicals apply)'
    ],
    defaultNotes:
      'Compiled in terms of the Occupational Health and Safety Act 85 of 1993 and Construction Regulations 2014. Confirm site-specific client rules prior to establishment.',
    auditStandardNote: 'Retain signed originals on site for inspection by Department of Employment and Labour inspectors.'
  },
  mining_mhsa: {
    id: 'mining_mhsa',
    fileCodePrefix: 'MHSA-COP',
    coverHeading: 'MINING CONTRACTOR SAFETY FILE',
    coverSubheading: 'STATUTORY MHSA & MANDATORY COP COMPLIANCE BINDER',
    statuteBanner: 'MINE HEALTH AND SAFETY ACT 29 OF 1996, REGULATIONS & MANDATORY CODES OF PRACTICE',
    authorityLabel: 'Department of Mineral Resources and Energy (DMRE) — MHSI',
    authorityShort: 'DMRE',
    clientPartyLabel: 'EMPLOYER / HOST MINE',
    contractorPartyLabel: 'CONTRACTOR / SUPPLIER',
    agreementHeading: 'CONTRACTOR MANDATE & SECTION 10 AGREEMENT',
    agreementSubheading: 'MINE HEALTH AND SAFETY ACT, 1996 (ACT NO. 29 OF 1996)',
    agreementClauses: ({ coidNumber, sarsPin }) => [
      '1. The Contractor undertakes to execute all scope activities strictly in accordance with the Mine Health and Safety Act 29 of 1996, its Regulations, and the host mine’s Mandatory Codes of Practice (COPs), Mine Standards, and Operating Procedures.',
      `2. The Contractor confirms active statutory compensation registration (COIDA / RMA / FEM Ref: ${coidNumber || '____________'}) and tax compliance status (Ref: ${sarsPin || '____________'}).`,
      '3. All personnel entering the mine site shall complete host mine induction, hold valid Certificates of Fitness (Medical Surveillance / Red Ticket where applicable), carry required lamp-room and self-rescuer allocations, and wear approved PPE.',
      '4. The Contractor shall maintain active MHSA Section 11 risk assessments, pre-use equipment registers, Section 21 OEM/supplier safety declarations where applicable, and report all incidents and dangerous occurrences in terms of Sections 11(5), 23, and 24.'
    ],
    appointments: [
      {
        key: 'ceoSupervisorName',
        code: 'MHSA SEC 3.1(a) / 4.1',
        roleTitle: 'Employer / Responsible Contractor Lead',
        statutoryRef: 'MHSA 29/1996 Sec 3.1(a) / 4.1'
      },
      {
        key: 'constructionManagerName',
        code: 'MHSA REG 2.6.1',
        roleTitle: 'Appointed Manager / Operational Lead',
        statutoryRef: 'MHSA Reg 2.6.1 (verify mine format)'
      },
      {
        key: 'assistantManagerName',
        code: 'MHSA REG 2.13.1',
        roleTitle: 'Responsible Engineer / Shift Supervisor',
        statutoryRef: 'MHSA Reg 2.13.1 / 2.9.2'
      },
      {
        key: 'riskAssessorName',
        code: 'MHSA SEC 11',
        roleTitle: 'Risk Assessment Facilitator',
        statutoryRef: 'MHSA 29/1996 Sec 11'
      },
      {
        key: 'safetyRepName',
        code: 'MHSA CH 3',
        roleTitle: 'Health & Safety Representative',
        statutoryRef: 'MHSA 29/1996 Sec 29'
      },
      {
        key: 'firstAiderName',
        code: 'MHSA REG 16',
        roleTitle: 'Appointed First Aider',
        statutoryRef: 'MHSA Reg 16 (First Aid)',
        expiryKey: 'firstAiderExpiry'
      },
      {
        key: 'fireMarshalName',
        code: 'MHSA REG 16.5',
        roleTitle: 'Emergency & Fire Response Coordinator',
        statutoryRef: 'MHSA Reg 16 / Emergency COP'
      },
      {
        key: 'incidentInvestigatorName',
        code: 'MHSA SEC 11(5)',
        roleTitle: 'Incident Investigation Lead',
        statutoryRef: 'MHSA 29/1996 Sec 11(5)'
      }
    ],
    footerAuthorityLine:
      'Prepared in terms of the Mine Health and Safety Act 29 of 1996 & Mandatory COPs (DMRE). Verify host mine-specific templates before submission.',
    includeMiningAnnexures: true,
    manifestTitle: 'SOUTH AFRICAN MINING CONTRACTOR SAFETY FILE (MHSA / COPs)',
    manifestStatutes: [
      'Mine Health and Safety Act (Act No. 29 of 1996) & Regulations',
      'Host Mine Mandatory Codes of Practice (COPs — verify site-specific revisions)',
      'MHSA Section 11 Risk Assessment & Incident Investigation Requirements',
      'MHSA Section 21 Manufacturer & Supplier Safety Declarations (where machinery is supplied)',
      'MHSA Chapter 8 / Reg 8.10 Trackless Mobile Machinery & Lifting Equipment (where applicable)'
    ],
    defaultNotes:
      'Compiled in terms of the Mine Health and Safety Act 29 of 1996. Always verify host mine-specific COP templates, appointment letter formats, and shaft gate onboarding rules prior to submission.',
    auditStandardNote: 'Retain signed originals for inspection by the DMRE Mine Health and Safety Inspectorate and host mine SHE department.'
  }
};

export interface SectionPacketTemplate {
  sectionNumber: number;
  constructionRole: string;
  miningRole: string;
  constructionAttachments: string[];
  miningAttachments: string[];
}

export const SECTION_PACKET_TEMPLATES: Record<number, SectionPacketTemplate> = {
  1: {
    sectionNumber: 1,
    constructionRole: 'Sec 16.2 Appointee / Director',
    miningRole: 'Sec 3.1(a) / 4.1 Responsible Person',
    constructionAttachments: [
      'Signed OHSA Section 37(2) Mandatary Agreement',
      'Client Contract / Site Establishment Award Reference',
      'Witness Signatures & Effective Contract Period'
    ],
    miningAttachments: [
      'Signed Host Mine Contractor Mandate / Section 10 SLA',
      'Mine Order / Contract Number & Scope Boundary',
      'Host Mine Safety Specification Acknowledgement'
    ]
  },
  2: {
    sectionNumber: 2,
    constructionRole: 'Construction Manager (CR 8.1)',
    miningRole: 'Appointed Manager (Reg 2.6.1)',
    constructionAttachments: [
      'Signed Health & Safety Policy (Current Revision)',
      'CIPC Company Registration Certificate (COR14.3)',
      'CR 3 Construction Work Permit / CR 4 Notification (where required)'
    ],
    miningAttachments: [
      'Signed Mine Health & Safety Policy (MHSA Sec 8)',
      'CIPC Company Registration Certificate (COR14.3)',
      'Host Mine Vendor / Contractor Safety Registration'
    ]
  },
  3: {
    sectionNumber: 3,
    constructionRole: 'Sec 16.2 / Construction Manager',
    miningRole: 'Sec 3.1(a) / Reg 2.6.1 Appointee',
    constructionAttachments: [
      'Signed Organogram (CEO/16.2 to Site Team)',
      'Signed Appointment Letters (16.2, CR 8.1/8.7, CR 9, Sec 17, GSR 3, GAR 9)',
      'Competency, CV & First Aid Certificates'
    ],
    miningAttachments: [
      'Signed Site / Shaft Reporting Organogram',
      'Signed MHSA Appointment Letters (verify host mine format)',
      'Competency, Legal Liability & GCC/Trade Certificates (where applicable)'
    ]
  },
  4: {
    sectionNumber: 4,
    constructionRole: 'Risk Assessor (CR 9)',
    miningRole: 'Sec 11 Risk Assessment Facilitator',
    constructionAttachments: [
      'Baseline Risk Assessment (CR 9)',
      'Issue-Based / Task Risk Assessments (HIRA)',
      'Employee Risk Communication Sign-Off Register'
    ],
    miningAttachments: [
      'Baseline & Issue-Based MHSA Sec 11 Risk Assessment',
      'Continuous Risk Assessment (CRA / Mini-HIRA) Template',
      'Crew Acknowledgement & Sign-Off Sheet'
    ]
  },
  5: {
    sectionNumber: 5,
    constructionRole: 'Construction Supervisor (CR 8.7)',
    miningRole: 'Responsible Shift Supervisor',
    constructionAttachments: [
      'Scope-Specific Safe Work Procedures (SWPs)',
      'Operator Acknowledgement & Training Sign-Offs',
      'Annual Review / Revision Control Log'
    ],
    miningAttachments: [
      'Mine COP-Aligned Standards & SWPs',
      'Task Observation & Competency Sign-Offs',
      'Host Mine Standard Cross-Reference Matrix'
    ]
  },
  6: {
    sectionNumber: 6,
    constructionRole: 'Construction Manager (CR 8.1)',
    miningRole: 'Appointed Manager (Reg 2.6.1)',
    constructionAttachments: [
      'Site-Specific Health & Safety Plan (CR 7)',
      'Approved Method Statements for Active Trades',
      'Client Review / Approval Signature'
    ],
    miningAttachments: [
      'Contractor Safety Execution Plan',
      'Scope-Specific Method Statements',
      'Mine Engineering / SHE Review Sign-Off'
    ]
  },
  7: {
    sectionNumber: 7,
    constructionRole: 'Fall Protection Planner (CR 10)',
    miningRole: 'Working-at-Heights Supervisor',
    constructionAttachments: [
      'Site-Specific Fall Protection & Rescue Plan (CR 10)',
      'Valid Working-at-Heights Competency Certificates',
      'Harness, Lanyard & Anchor Inspection Log'
    ],
    miningAttachments: [
      'Elevated Work / Shaft Edge Rescue Plan',
      'Fall Arrest Competency Certificates',
      'Harness & Lifeline Pre-Use Inspection Register'
    ]
  },
  8: {
    sectionNumber: 8,
    constructionRole: 'Plant / Machinery Inspector',
    miningRole: 'Appointed Engineer / Plant Inspector',
    constructionAttachments: [
      'Master Plant, Machinery & Portable Tool Register',
      'Pre-Use Checklist Booklets & Colour-Coding Chart',
      'Statutory Load Test & Calibration Certificates (where applicable)'
    ],
    miningAttachments: [
      'TMM, Lifting Equipment & Tool Master Register',
      'Pre-Shift / Pre-Use Inspection Checklists',
      'Load Test Certificates & Brake Test Records (where applicable)'
    ]
  },
  9: {
    sectionNumber: 9,
    constructionRole: 'HCS Coordinator',
    miningRole: 'Occupational Hygiene Coordinator',
    constructionAttachments: [
      'Hazardous Chemical Agents Inventory (HCAR 2021)',
      'Current 16-Point Safety Data Sheets (SDS)',
      'Chemical Storage, Bunding & Spill Kit Check'
    ],
    miningAttachments: [
      'Hazardous Substances & Reagent Inventory',
      'Current 16-Point Safety Data Sheets (SDS)',
      'Secondary Containment & Spill Response Checklist'
    ]
  },
  10: {
    sectionNumber: 10,
    constructionRole: 'Site Supervisor (CR 8.7)',
    miningRole: 'Store / PPE Control Officer',
    constructionAttachments: [
      'Job-Specific PPE Matrix (GSR 2)',
      'Signed Employee PPE Issue Register',
      'Monthly PPE Condition Inspection Log'
    ],
    miningAttachments: [
      'Mine-Approved PPE Matrix & SANS Spec Sheet',
      'Signed PPE Issue Register',
      'Cap Lamp / Self-Rescuer Allocation Register (if underground)'
    ]
  },
  11: {
    sectionNumber: 11,
    constructionRole: 'First Aider / Fire Marshal',
    miningRole: 'Emergency Coordinator (Reg 16)',
    constructionAttachments: [
      'Site Emergency Evacuation Plan & Flowchart',
      'Emergency Contact Directory & Assembly Point Map',
      'First Aid Box Checklist & Fire Extinguisher Register'
    ],
    miningAttachments: [
      'Emergency Response Plan & Host Mine Alarm Procedure',
      'Refuge Bay / Proto Team Liaison Contacts (if underground)',
      'First Aid & Fire Equipment Inspection Register'
    ]
  },
  12: {
    sectionNumber: 12,
    constructionRole: 'Incident Investigator (GAR 9)',
    miningRole: 'Incident Investigation Lead (Sec 11(5))',
    constructionAttachments: [
      'Incident & Near-Miss Reporting Procedure (Sec 24 / GAR 9)',
      'Blank Annexure 1 Investigation & W.Cl.2 Forms',
      'Corrective & Preventive Action (CAPA) Register'
    ],
    miningAttachments: [
      'MHSA Sec 11(5) / Sec 23 & 24 Reporting Procedure',
      'Blank Investigation & Host Mine Notification Forms',
      'Incident / Near-Miss Corrective Action Register'
    ]
  },
  13: {
    sectionNumber: 13,
    constructionRole: 'Construction Supervisor (CR 8.7)',
    miningRole: 'Shift Supervisor / Team Leader',
    constructionAttachments: [
      'Planned Toolbox Talk Schedule & Topic Sheets',
      'Signed Crew Attendance Registers',
      'Weekly Safety Briefing Sign-Off'
    ],
    miningAttachments: [
      'Daily Pre-Shift Safety Talk Sheets',
      'Signed Crew Attendance Registers',
      'Shift Handover Safety Notes'
    ]
  },
  14: {
    sectionNumber: 14,
    constructionRole: 'Site HR / Safety Officer',
    miningRole: 'Mine Onboarding / Medical Clerk',
    constructionAttachments: [
      'Employee ID Copies & Site Access List',
      'Signed Client & Contractor Induction Records',
      'Valid Annexure 3 Medical Certificates of Fitness'
    ],
    miningAttachments: [
      'Employee ID Copies & Mine Access Cards',
      'Signed Host Mine Induction Records',
      'Valid Certificates of Fitness & Exit Medical Tracking'
    ]
  },
  15: {
    sectionNumber: 15,
    constructionRole: 'Electrical / Services Lead',
    miningRole: 'Engineering / OEM Compliance Lead',
    constructionAttachments: [
      'Electrical Certificate of Compliance (CoC — SANS 10142-1)',
      'Temporary DB / Extension Lead Inspection Sheet',
      'Gas Cylinder / Pressure Vessel Test Certificates (if applicable)'
    ],
    miningAttachments: [
      'Pressure Vessel / Gas Reticulation Test Certificates',
      'OEM / Supplier Safety Declarations (MHSA Sec 21, if supplied)',
      'Flameproof / Electrical Compliance Certificates (if applicable)'
    ]
  },
  16: {
    sectionNumber: 16,
    constructionRole: 'Site Access Controller',
    miningRole: 'Shaft / Security Coordinator',
    constructionAttachments: [
      'Site Access Control Rules & Gate Sign-In Log',
      'Visitor Induction & Escort Register',
      'Working Hours & After-Hours Permit Log'
    ],
    miningAttachments: [
      'Underground / Site Turnstile Headcount Reconciliation',
      'Blasting Zone Clearance Protocol (if blasting)',
      'Visitor & Delivery Escort Register'
    ]
  },
  17: {
    sectionNumber: 17,
    constructionRole: 'Construction Manager (CR 8.1)',
    miningRole: 'Contract Operations Manager',
    constructionAttachments: [
      'Subcontractor Register & Approved Safety File Log',
      'CR 7(1)(c) Subcontractor Audit Records',
      'Subcontractor Section 37(2) Agreements'
    ],
    miningAttachments: [
      'Sub-Vendor / Subcontractor Compliance Register',
      'Host Mine Governance & Scope Audit Records',
      'Operational / Drilling Log Sheets (where applicable)'
    ]
  },
  18: {
    sectionNumber: 18,
    constructionRole: 'Site Supervisor (CR 8.7)',
    miningRole: 'Engineering Maintenance Lead',
    constructionAttachments: [
      'Traffic Accommodation / Roadway Plan (if roadworks)',
      'Signage & Barricading Inspection Checklist',
      'Weekly Site Housekeeping Register'
    ],
    miningAttachments: [
      'Critical Component Wear & Discard Log',
      'Maintenance & Inspection Interval Schedule',
      'Work Area Housekeeping Checklist'
    ]
  },
  19: {
    sectionNumber: 19,
    constructionRole: 'Site Environmental Rep',
    miningRole: 'Environmental Officer',
    constructionAttachments: [
      'Environmental Management & Spill Control Plan',
      'Waste Segregation & Safe Disposal Manifests',
      'Dust / Noise Mitigation Inspection Notes'
    ],
    miningAttachments: [
      'EMP / Environmental Compliance Notes',
      'Hydrocarbon / Waste Disposal Manifests',
      'Water / Effluent & Spill Kit Inspection Log'
    ]
  },
  20: {
    sectionNumber: 20,
    constructionRole: 'Safety Officer / Principal Rep',
    miningRole: 'SHE Manager / Mine Representative',
    constructionAttachments: [
      'Internal Safety File Audit Checklists',
      'Audit Non-Conformance Close-Out Evidence',
      'Signed Handover & Final File Close-Out Sheet'
    ],
    miningAttachments: [
      'Internal MHSA Compliance Audit Checklists',
      'DMRE / Host Mine Audit Action Close-Out Pack',
      'Signed Handover & Final Archive Sheet'
    ]
  }
};

export const INSPECTION_FREQUENCY_LABELS: Record<InspectionFrequency, string> = {
  PRE_SHIFT: 'Pre-Shift',
  DAILY_PRE_USE: 'Daily Pre-Use',
  WEEKLY: 'Weekly',
  MONTHLY: 'Monthly',
  QUARTERLY: 'Quarterly (3-Mo)',
  SIX_MONTHLY: '6-Monthly',
  ANNUAL: 'Annual (12-Mo)',
  PER_SETUP: 'Per Setup / Shift'
};

export interface EquipmentRegisterCatalogItem {
  category: EquipmentRegisterCategory;
  title: string;
  shortLabel: string;
  constructionRef: string;
  miningRef: string;
  defaultFrequency: InspectionFrequency;
  linkedTrades: string[];
  description: string;
  sampleItems: Array<{
    assetCode: string;
    description: string;
    frequency: InspectionFrequency;
  }>;
}

export const EQUIPMENT_REGISTER_CATALOG: EquipmentRegisterCatalogItem[] = [
  {
    category: 'lifting',
    title: 'Lifting Machinery & Rigging Tackle Register',
    shortLabel: 'Lifting & Rigging',
    constructionRef: 'DMR 18 / CR 22 / SANS 10375',
    miningRef: 'MHSA Reg 8.10 / Lifting Equipment COP',
    defaultFrequency: 'QUARTERLY',
    linkedTrades: ['lifting_rigging'],
    description: 'Cranes, chain blocks, wire rope slings, webbing slings, shackles, and spreader beams with load test tracking.',
    sampleItems: [
      { assetCode: 'LFT-001', description: 'Mobile Crane / Overhead Hoist (Annual Load Test)', frequency: 'ANNUAL' },
      { assetCode: 'LFT-002', description: 'Alloy Chain Slings & Shackles Set (Quarterly Colour Code)', frequency: 'QUARTERLY' },
      { assetCode: 'LFT-003', description: 'Flat Webbing Slings & Tag Lines (Pre-Use Check)', frequency: 'DAILY_PRE_USE' }
    ]
  },
  {
    category: 'mobile_plant',
    title: 'Mobile Plant, Vehicles & Earthmoving Register',
    shortLabel: 'Mobile Plant',
    constructionRef: 'CR 23 / NRTA / Site Plant Rules',
    miningRef: 'MHSA Reg 8.10 / TMM COP',
    defaultFrequency: 'DAILY_PRE_USE',
    linkedTrades: ['road_maintenance'],
    description: 'Excavators, tipper trucks, skid steers, rollers, forklifts, and LDVs including pre-start checks and service intervals.',
    sampleItems: [
      { assetCode: 'PLT-001', description: 'Excavator / TLB Pre-Start & Reverse Alarm Check', frequency: 'DAILY_PRE_USE' },
      { assetCode: 'PLT-002', description: 'Tipper Truck / Utility LDV Roadworthy & Brake Log', frequency: 'MONTHLY' }
    ]
  },
  {
    category: 'electrical',
    title: 'Electrical Installation & Portable Power Tool Register',
    shortLabel: 'Electrical & Tools',
    constructionRef: 'EIR 9 / EMR 9 / SANS 10142-1',
    miningRef: 'MHSA Reg 3 / SANS 10108 / Electrical Std',
    defaultFrequency: 'MONTHLY',
    linkedTrades: ['electrical_installation', 'building_renovation'],
    description: 'Temporary DB boards, earth leakage testers, insulated tooling, extension leads, and portable electrical tools.',
    sampleItems: [
      { assetCode: 'ELC-001', description: 'Temporary Distribution Board & RCD Trip Test', frequency: 'MONTHLY' },
      { assetCode: 'ELC-002', description: 'Portable Power Tools & Extension Leads (Colour Code)', frequency: 'MONTHLY' },
      { assetCode: 'ELC-003', description: '1000V Insulated Hand Tool Kit & Voltage Tester', frequency: 'QUARTERLY' }
    ]
  },
  {
    category: 'traffic_roadworks',
    title: 'Traffic Accommodation & Roadworks Equipment Register',
    shortLabel: 'Traffic / Roadworks',
    constructionRef: 'CR 20 / SARTSM Vol 2',
    miningRef: 'MHSA Traffic Management Plan / Haul Road COP',
    defaultFrequency: 'PER_SETUP',
    linkedTrades: ['road_maintenance'],
    description: 'Stop/Go paddles, warning signage, cones, delineators, flashing beacons, and speed-calming barriers.',
    sampleItems: [
      { assetCode: 'TRF-001', description: 'Temporary Road Signage & Delineators Set', frequency: 'PER_SETUP' },
      { assetCode: 'TRF-002', description: 'Stop/Go Control Kit & Reflective Flagging Gear', frequency: 'DAILY_PRE_USE' }
    ]
  },
  {
    category: 'heights_scaffolding',
    title: 'Working at Heights, Scaffolding & Ladder Register',
    shortLabel: 'Heights & Scaffolds',
    constructionRef: 'CR 10 / CR 16 / SANS 10085-1 / SANS 50361',
    miningRef: 'MHSA Elevated Work Std / SANS 50361',
    defaultFrequency: 'WEEKLY',
    linkedTrades: ['building_renovation'],
    description: 'Full-body harnesses, lanyards, lifelines, mobile tower scaffolds, and portable A-frame / extension ladders.',
    sampleItems: [
      { assetCode: 'WAH-001', description: 'Full-Body Fall Arrest Harness & Double Lanyard', frequency: 'QUARTERLY' },
      { assetCode: 'WAH-002', description: 'Mobile Tower Scaffold & Green/Red Tag Inspection', frequency: 'WEEKLY' },
      { assetCode: 'WAH-003', description: 'Portable Fibreglass / Aluminium Ladder Register', frequency: 'MONTHLY' }
    ]
  },
  {
    category: 'food_hygiene',
    title: 'Catering, Cold Chain & Kitchen Equipment Register',
    shortLabel: 'Food Hygiene / CCP',
    constructionRef: 'SANS 10330 / Foodstuffs Act / R638',
    miningRef: 'SANS 10330 / Mine Mess Hygiene Std',
    defaultFrequency: 'DAILY_PRE_USE',
    linkedTrades: ['catering_haccp'],
    description: 'Walk-in chillers, calibrated probe thermometers, extractor canopies, grease traps, and wet-chemical fire blankets.',
    sampleItems: [
      { assetCode: 'CCP-001', description: 'Walk-In Chiller & Freezer Temperature Log', frequency: 'DAILY_PRE_USE' },
      { assetCode: 'CCP-002', description: 'Calibrated Probe Thermometer Verification', frequency: 'MONTHLY' }
    ]
  },
  {
    category: 'emergency_gas_ppe',
    title: 'Emergency Gear, Fire, Gas & RPE Inspection Register',
    shortLabel: 'Fire, Gas & RPE',
    constructionRef: 'GSR 2 / GSR 3 / CR 29 / SANS 1475',
    miningRef: 'MHSA Reg 16 / Occupational Hygiene & Fire COP',
    defaultFrequency: 'MONTHLY',
    linkedTrades: ['ppe_material_hygiene'],
    description: 'Fire extinguishers, first aid kits, eyewash stations, spill kits, respiratory equipment, and gas detection units.',
    sampleItems: [
      { assetCode: 'EMG-001', description: 'Portable Fire Extinguishers (Seal, Pressure & Service Tag)', frequency: 'MONTHLY' },
      { assetCode: 'EMG-002', description: 'First Aid Box & Emergency Eyewash Station', frequency: 'MONTHLY' },
      { assetCode: 'EMG-003', description: 'Respirator / RPE Seal & Cartridge Condition Check', frequency: 'PRE_SHIFT' }
    ]
  }
];

export function getSuggestedRegisterCategories(
  selectedTrades: string[],
  regime: SafetyFileRegime
): EquipmentRegisterCategory[] {
  const suggested = new Set<EquipmentRegisterCategory>(['emergency_gas_ppe']);
  EQUIPMENT_REGISTER_CATALOG.forEach(cat => {
    if (cat.linkedTrades.some(t => selectedTrades.includes(t))) {
      suggested.add(cat.category);
    }
  });
  if (regime === 'mining_mhsa') {
    suggested.add('lifting');
    suggested.add('mobile_plant');
  }
  return Array.from(suggested);
}

export function createDefaultEquipmentRegisters(
  selectedTrades: string[],
  regime: SafetyFileRegime
): EquipmentRegisterSlot[] {
  const suggested = new Set(getSuggestedRegisterCategories(selectedTrades, regime));
  return EQUIPMENT_REGISTER_CATALOG.map(cat => {
    const enabled = suggested.has(cat.category);
    const items: EquipmentRegisterEntry[] = enabled
      ? cat.sampleItems.map((sample, idx) => ({
          id: `eq-${cat.category}-${idx + 1}`,
          assetCode: sample.assetCode,
          description: sample.description,
          locationOrArea: 'Site / Active Work Zone',
          frequency: sample.frequency,
          lastInspectionDate: '',
          nextDueOrExpiryDate: '',
          responsiblePerson: '',
          certificateRef: '',
          status: 'PENDING'
        }))
      : [];
    return {
      category: cat.category,
      enabled,
      items
    };
  });
}

export function computeEquipmentItemStatus(item: EquipmentRegisterEntry): EquipmentRegisterEntry['status'] {
  if (!item.lastInspectionDate && !item.nextDueOrExpiryDate) return 'PENDING';
  if (item.nextDueOrExpiryDate) {
    const daysLeft = getDaysUntilExpiry(item.nextDueOrExpiryDate);
    if (daysLeft === null) return 'PENDING';
    if (daysLeft < 0) return 'OVERDUE';
    if (daysLeft <= EXPIRING_SOON_DAYS) return 'DUE_SOON';
  }
  return 'VALID';
}

export function getEquipmentCategoryRef(cat: EquipmentRegisterCatalogItem, regime: SafetyFileRegime): string {
  return regime === 'mining_mhsa' ? cat.miningRef : cat.constructionRef;
}

/**
 * Strips cross-regime parenthetical appointment tags from free-text staff fields
 * so switching regimes never leaks e.g. "(OHS 16.2 Appointee)" into a Mining export.
 */
export function cleanStaffNameForRegime(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/\s*\((?:OHS|OHSA|CR|GAR|GSR|SHE Rep|MHSA|Reg|Sec)[^)]*\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Returns only the statute portion relevant to the active regime for trade SWPs.
 */
export function filterSwpStandardForRegime(standard: string, regime: SafetyFileRegime): string {
  if (!standard) return regime === 'mining_mhsa' ? 'MHSA / Host Mine Std' : 'OHSA / SANS';
  const parts = standard
    .split('/')
    .map(p => p.trim())
    .filter(Boolean);

  const filtered = parts.filter(part => {
    const upper = part.toUpperCase();
    if (regime === 'construction_ohsa') {
      return !upper.includes('MHSA') && !upper.includes('DMRE') && !upper.includes('DMR ');
    }
    // mining_mhsa: keep MHSA / SANS / ISO / HCAR / EMR / PER, exclude CR 2014 / Construction-only tags
    return !/\bCR\s?\d+/.test(upper) && !upper.includes('OHS ACT') && !upper.includes('OHSA');
  });

  if (filtered.length > 0) return filtered.join(' / ');
  return regime === 'mining_mhsa' ? 'Host Mine COP / SANS' : 'OHSA / SANS';
}

export function getSectionDefaultOwner(sectionNumber: number, regime: SafetyFileRegime): string {
  const tpl = SECTION_PACKET_TEMPLATES[sectionNumber];
  if (!tpl) return regime === 'mining_mhsa' ? 'Responsible Person' : 'Site Manager';
  return regime === 'mining_mhsa' ? tpl.miningRole : tpl.constructionRole;
}

export function getSectionRequiredAttachments(sectionNumber: number, regime: SafetyFileRegime): string[] {
  const tpl = SECTION_PACKET_TEMPLATES[sectionNumber];
  if (!tpl) return ['Applicable statutory document & signed review record'];
  return regime === 'mining_mhsa' ? tpl.miningAttachments : tpl.constructionAttachments;
}

export function getEarliestSectionExpiry(state: SectionReadinessState | undefined): string {
  if (!state || !state.evidence || state.evidence.length === 0) return '';
  const dates = state.evidence
    .map(e => e.expiryDate)
    .filter((d): d is string => Boolean(d && d.trim()))
    .sort();
  return dates[0] || '';
}

export interface StatutoryCompletenessReport {
  isComplete: boolean;
  statusBadge: 'DRAFT / UNVERIFIED' | 'VERIFIED FOR SUBMISSION';
  missingFields: string[];
  incompleteSignOffs: string[];
  incompleteSections: Array<{ code: string; title: string; reason: string }>;
  pendingSectionsCount: number;
  procurementIssuesCount: number;
}

/**
 * Evaluates whether required statutory fields, active section evidence, and
 * close-out sign-offs are complete. Export layouts show "DRAFT / UNVERIFIED"
 * strictly when this reports `isComplete === false`.
 */
export function evaluateStatutoryCompleteness(params: {
  regime: SafetyFileRegime;
  profile: TenderSafetyFileDraftState['profile'];
  staff: TenderSafetyFileDraftState['staff'];
  sectionReadiness: Record<number, SectionReadinessState>;
  includeProcurementPack: boolean;
  procurementPack: ProcurementDocItem[];
  auditCloseOutLog: AuditCloseOutLogState;
}): StatutoryCompletenessReport {
  const {
    regime,
    profile,
    staff,
    sectionReadiness,
    includeProcurementPack,
    procurementPack,
    auditCloseOutLog
  } = params;

  const missingFields: string[] = [];
  const incompleteSignOffs: string[] = [];
  const incompleteSections: Array<{ code: string; title: string; reason: string }> = [];
  let pendingSectionsCount = 0;

  if (!profile.companyName?.trim()) missingFields.push('Contractor Legal Name');
  if (!profile.cipcRegNumber?.trim()) missingFields.push('CIPC Registration Number');
  if (!profile.coidNumber?.trim()) missingFields.push('COIDA Reference Number');
  if (!profile.clientPrincipalName?.trim()) missingFields.push('Client / Host Employer Name');
  if (!profile.projectTenderName?.trim()) missingFields.push('Contract / Project Reference');
  if (!profile.fullName?.trim()) missingFields.push('Authorized Signatory Name');

  const pack = STATUTORY_REGIME_PACK[regime];
  pack.appointments.slice(0, 4).forEach(appt => {
    const val = cleanStaffNameForRegime(staff[appt.key] as string);
    if (!val) missingFields.push(`${appt.code} Appointee (${appt.roleTitle})`);
  });

  if (!auditCloseOutLog.closeOut.contractorSigned || !auditCloseOutLog.closeOut.contractorSignatory?.trim()) {
    incompleteSignOffs.push('Contractor Sign-Off (Section 20 / Close-Out)');
  }
  if (!auditCloseOutLog.closeOut.clientSigned || !auditCloseOutLog.closeOut.clientSignatory?.trim()) {
    incompleteSignOffs.push('Client / Host Employer Acceptance Sign-Off');
  }

  MASTER_20_SECTIONS.forEach(sec => {
    const st = sectionReadiness[sec.number];
    const applicability = st?.applicability || sec.defaultApplicability;
    const { title } = getSectionTitleAndRef(sec, regime);
    if (applicability === 'NA') return;
    if (applicability === 'PENDING') {
      pendingSectionsCount += 1;
      incompleteSections.push({ code: sec.code, title, reason: 'Applicability not confirmed (Pending)' });
      return;
    }
    if (!st || !st.evidence || st.evidence.length === 0) {
      incompleteSections.push({ code: sec.code, title, reason: 'No supporting evidence attached' });
      return;
    }
    const statuses = st.evidence.map(e => computeRecordStatus(e));
    if (statuses.includes('EXPIRED')) {
      incompleteSections.push({ code: sec.code, title, reason: 'Contains expired evidence' });
    } else if (statuses.includes('MISSING')) {
      incompleteSections.push({ code: sec.code, title, reason: 'Incomplete evidence metadata' });
    }
  });

  let procurementIssuesCount = 0;
  if (includeProcurementPack) {
    procurementPack.forEach(doc => {
      const s = computeRecordStatus(doc);
      if (s === 'MISSING' || s === 'EXPIRED') procurementIssuesCount += 1;
    });
  }

  const isComplete =
    missingFields.length === 0 &&
    incompleteSignOffs.length === 0 &&
    incompleteSections.length === 0 &&
    procurementIssuesCount === 0;

  return {
    isComplete,
    statusBadge: isComplete ? 'VERIFIED FOR SUBMISSION' : 'DRAFT / UNVERIFIED',
    missingFields,
    incompleteSignOffs,
    incompleteSections,
    pendingSectionsCount,
    procurementIssuesCount
  };
}
