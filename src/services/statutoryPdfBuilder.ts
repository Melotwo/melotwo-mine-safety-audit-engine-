import jsPDF from 'jspdf';
import {
  AccessAndBlastingState,
  AuditCloseOutLogState,
  ConsumableTrackingState,
  DrillingTelemetryState,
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
} from './safetyFileReadinessService';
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
} from './statutoryRegimeService';
import { Section21Declaration } from '../types/riskManagementTypes';
import { AuditVerificationRecord } from './qrVerificationService';

export interface TradeSwpSummary {
  id: string;
  name: string;
  category: string;
  swps: Array<{ code: string; title: string; standard: string }>;
  methodStatements: string[];
}

export interface BuildStatutoryPdfParams {
  regime: SafetyFileRegime;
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
  verification: AuditVerificationRecord;
  customNotes: string;
  miningOps?: {
    consumables: ConsumableTrackingState;
    accessBlasting: AccessAndBlastingState;
    drilling: DrillingTelemetryState;
    section21Declarations: Section21Declaration[];
  };
}

type RGB = [number, number, number];

// Formal South African contract binder palette (print-friendly on white A4)
const INK: Record<string, RGB> = {
  black: [15, 23, 42],
  slate: [51, 65, 85],
  muted: [100, 116, 139],
  rule: [180, 190, 204],
  lightRule: [218, 224, 232],
  tint: [246, 248, 250],
  tintAlt: [239, 242, 246],
  white: [255, 255, 255],
  constructionAccent: [146, 64, 14], // dignified amber-brown
  miningAccent: [127, 29, 29], // statutory crimson-burgundy
  draftRed: [153, 27, 27],
  draftBg: [254, 242, 242]
};

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN = 15;
const CONTENT_W = PAGE_W - MARGIN * 2;

function safeText(value: string | undefined | null, fallback = ''): string {
  const s = (value ?? '').toString().trim();
  return s || fallback;
}

function truncate(value: string, maxLen: number): string {
  if (value.length <= maxLen) return value;
  return `${value.slice(0, Math.max(0, maxLen - 3))}...`;
}

function drawDraftStampIfNeeded(doc: jsPDF, completeness: StatutoryCompletenessReport, x = 148, y = 26) {
  if (completeness.isComplete) return;
  doc.saveGraphicsState();
  doc.setFillColor(...INK.draftBg);
  doc.setDrawColor(...INK.draftRed);
  doc.setLineWidth(0.7);
  doc.rect(x, y, 47, 13, 'FD');
  doc.setTextColor(...INK.draftRed);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.text('DRAFT / UNVERIFIED', x + 23.5, y + 5.7, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.7);
  doc.text('INCOMPLETE FIELDS OR SIGN-OFFS', x + 23.5, y + 10.1, { align: 'center' });
  doc.restoreGraphicsState();
}

function drawUnpaidWatermarkIfNeeded(doc: jsPDF, isPaidUnlocked: boolean) {
  if (isPaidUnlocked) return;
  const text = 'PREVIEW COPY — UNPAID DRAFT (NOT FOR SUBMISSION)';
  doc.saveGraphicsState();
  doc.setTextColor(215, 60, 60);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  for (let y = 65; y <= 265; y += 50) {
    doc.text(text, 105, y, { align: 'center', angle: 34 });
  }
  doc.restoreGraphicsState();
}

function drawSignatureBox(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  prefillName?: string,
  prefillRole?: string,
  signedFlag?: boolean,
  dateValue?: string
) {
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...INK.rule);
  doc.setLineWidth(0.35);
  doc.rect(x, y, w, h, 'FD');

  doc.setFillColor(...INK.tintAlt);
  doc.rect(x, y, w, 6.5, 'F');
  doc.line(x, y + 6.5, x + w, y + 6.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(...INK.black);
  doc.text(title.toUpperCase(), x + 3, y + 4.4);

  const row1Y = y + 13.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(...INK.muted);
  doc.text('Printed Name:', x + 3, row1Y);
  doc.setTextColor(...INK.black);
  doc.setFont('helvetica', 'bold');
  doc.text(prefillName ? truncate(prefillName, 36) : '', x + 22, row1Y);
  doc.setDrawColor(...INK.rule);
  doc.line(x + 21, row1Y + 1, x + w - 3, row1Y + 1);

  const row2Y = y + 21;
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...INK.muted);
  doc.text('Designation:', x + 3, row2Y);
  doc.setTextColor(...INK.black);
  doc.text(prefillRole ? truncate(prefillRole, 38) : '', x + 22, row2Y);
  doc.line(x + 21, row2Y + 1, x + w - 3, row2Y + 1);

  const row3Y = y + h - 5.5;
  doc.setTextColor(...INK.muted);
  doc.text('Signature:', x + 3, row3Y);
  if (signedFlag) {
    doc.setFont('times', 'italic');
    doc.setFontSize(8.2);
    doc.setTextColor(...INK.black);
    doc.text(truncate(prefillName || 'Signed', 22), x + 19, row3Y - 0.5);
  }
  doc.line(x + 18, row3Y + 1, x + w - 32, row3Y + 1);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(...INK.muted);
  doc.text('Date:', x + w - 29, row3Y);
  doc.setTextColor(...INK.black);
  if (dateValue) {
    doc.text(dateValue, x + w - 20, row3Y);
  }
  doc.line(x + w - 21, row3Y + 1, x + w - 3, row3Y + 1);
}

function drawCheckbox(doc: jsPDF, x: number, y: number, checked: boolean, size = 3.2) {
  doc.setDrawColor(...INK.black);
  doc.setLineWidth(0.32);
  doc.setFillColor(255, 255, 255);
  doc.rect(x, y, size, size, 'FD');
  if (checked) {
    doc.setDrawColor(...INK.black);
    doc.setLineWidth(0.45);
    doc.line(x + 0.6, y + size * 0.55, x + size * 0.4, y + size - 0.6);
    doc.line(x + size * 0.4, y + size - 0.6, x + size - 0.5, y + 0.6);
  }
}

function ensurePageBreak(
  doc: jsPDF,
  currentY: number,
  requiredHeight: number,
  onNewPage: () => number
): number {
  if (currentY + requiredHeight > PAGE_H - 22) {
    doc.addPage();
    return onNewPage();
  }
  return currentY;
}

export function buildStatutoryPdfDocument(params: BuildStatutoryPdfParams): {
  doc: jsPDF;
  fileName: string;
} {
  const {
    regime,
    profile,
    staff,
    sectionReadiness,
    includeProcurementPack,
    procurementPack,
    auditCloseOutLog,
    equipmentRegisters,
    activeTrades,
    completeness,
    isPaidUnlocked,
    verification,
    customNotes,
    miningOps
  } = params;

  const pack = STATUTORY_REGIME_PACK[regime];
  const accent: RGB = regime === 'mining_mhsa' ? INK.miningAccent : INK.constructionAccent;
  const issueDateStr = new Date().toISOString().slice(0, 10);
  const fileRef = `${pack.fileCodePrefix}-${safeText(verification.reference, issueDateStr)}`;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const drawInteriorHeader = (pageTitle: string, docRef: string): number => {
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, PAGE_W, PAGE_H, 'F');

    doc.setFillColor(...accent);
    doc.rect(0, 0, PAGE_W, 3.2, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...accent);
    doc.text(pack.statuteBanner, MARGIN, 10.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...INK.muted);
    doc.text(`FILE REF: ${docRef}`, PAGE_W - MARGIN, 10.5, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...INK.black);
    doc.text(truncate(pageTitle, 82), MARGIN, 17);

    doc.setDrawColor(...INK.rule);
    doc.setLineWidth(0.4);
    doc.line(MARGIN, 19.5, PAGE_W - MARGIN, 19.5);

    if (!completeness.isComplete) {
      drawDraftStampIfNeeded(doc, completeness, PAGE_W - MARGIN - 47, 21.5);
    }
    return 25;
  };

  // =========================================================================
  // PAGE 1: FORMAL WHITE-PAPER COVER SHEET
  // =========================================================================
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, PAGE_W, PAGE_H, 'F');

  // Outer binder frame
  doc.setDrawColor(...INK.black);
  doc.setLineWidth(0.6);
  doc.rect(10, 10, PAGE_W - 20, PAGE_H - 20, 'D');
  doc.setDrawColor(...INK.rule);
  doc.setLineWidth(0.25);
  doc.rect(12, 12, PAGE_W - 24, PAGE_H - 24, 'D');

  // Dignified top statutory band
  doc.setFillColor(...accent);
  doc.rect(12, 12, PAGE_W - 24, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text('REPUBLIC OF SOUTH AFRICA  •  STATUTORY CONTRACT SAFETY FILE', MARGIN, 21);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16.5);
  doc.text(pack.coverHeading, MARGIN, 29.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text(pack.statuteBanner, MARGIN, 35.5);

  // Conditional DRAFT / UNVERIFIED stamp ONLY when required fields / sign-offs are incomplete
  if (!completeness.isComplete) {
    drawDraftStampIfNeeded(doc, completeness, PAGE_W - MARGIN - 47, 46);
  }

  // Subheading block
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...INK.slate);
  doc.text(pack.coverSubheading, MARGIN, 51);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...INK.muted);
  doc.text(`Document Control Ref: ${fileRef}   |   Issue Date: ${issueDateStr}   |   Revision: 01`, MARGIN, 57);

  doc.setDrawColor(...accent);
  doc.setLineWidth(0.5);
  doc.line(MARGIN, 61, PAGE_W - MARGIN, 61);

  // Contract Identification Table
  let y = 69;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...INK.black);
  doc.text('1. CONTRACT & EMPLOYER IDENTIFICATION', MARGIN, y);
  y += 3.5;

  const coverRows: Array<[string, string]> = [
    [pack.contractorPartyLabel, safeText(profile.companyName, '___________________________')],
    ['Trading Name', safeText(profile.tradingName, '___________________________')],
    ['CIPC Registration No.', safeText(profile.cipcRegNumber, '___________________________')],
    ['COIDA / WCA Reference No.', safeText(profile.coidNumber, '___________________________')],
    ['SARS Tax Reference / TCS PIN', safeText(profile.sarsPin, '___________________________')],
    ['Physical Address', safeText(profile.physicalAddress, '___________________________')],
    ['Contact Person / Tel / Email', `${safeText(profile.fullName, '___________')}  |  ${safeText(profile.contactPhone, '___________')}  |  ${safeText(profile.contactEmail, '___________')}`],
    [pack.clientPartyLabel, safeText(profile.clientPrincipalName, '___________________________')],
    ['Contract / Project Reference', safeText(profile.projectTenderName, '___________________________')],
    ['Regulatory Authority', pack.authorityLabel],
    ['Active Scope / Trades', activeTrades.length > 0 ? activeTrades.map(t => t.name).join(', ') : 'General Scope']
  ];

  coverRows.forEach(([label, value], idx) => {
    const wrapped = doc.splitTextToSize(value, CONTENT_W - 60);
    const rowH = Math.max(7.2, wrapped.length * 4.2 + 3);
    doc.setFillColor(...(idx % 2 === 0 ? INK.tint : INK.white));
    doc.setDrawColor(...INK.lightRule);
    doc.setLineWidth(0.25);
    doc.rect(MARGIN, y, CONTENT_W, rowH, 'FD');
    doc.line(MARGIN + 56, y, MARGIN + 56, y + rowH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...INK.slate);
    doc.text(label, MARGIN + 2.5, y + 4.7);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...INK.black);
    doc.text(wrapped, MARGIN + 58.5, y + 4.7);
    y += rowH;
  });

  // Scope & Contents Summary Box (no software chrome, no pricing, no telemetry fluff)
  y += 9;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...INK.black);
  doc.text('2. STATUTORY BINDER CONTENTS SUMMARY', MARGIN, y);
  y += 3.5;

  const appCount = MASTER_20_SECTIONS.filter(s => (sectionReadiness[s.number]?.applicability || s.defaultApplicability) === 'APPLICABLE').length;
  const naCount = MASTER_20_SECTIONS.filter(s => (sectionReadiness[s.number]?.applicability || s.defaultApplicability) === 'NA').length;
  const pendCount = MASTER_20_SECTIONS.length - appCount - naCount;
  const enabledRegisters = equipmentRegisters.filter(r => r.enabled);

  doc.setFillColor(...INK.tint);
  doc.setDrawColor(...INK.rule);
  doc.rect(MARGIN, y, CONTENT_W, 24, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...INK.black);
  doc.text(`•  20-Section Statutory Index & Individual Binder Dividers: ${appCount} Applicable  |  ${pendCount} Pending  |  ${naCount} N/A`, MARGIN + 4, y + 6.5);
  doc.text(`•  Statutory Mandate & Regime-Isolated Appointment Schedule (${pack.authorityShort} aligned)`, MARGIN + 4, y + 12.5);
  doc.text(`•  Active Plant & Equipment Inspection Registers Attached: ${enabledRegisters.length} Register Slot(s)`, MARGIN + 4, y + 18.5);
  y += 32;

  // Sign-off status notice (only formal statutory language)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...INK.black);
  doc.text('3. AUTHORISATION & ACCEPTANCE', MARGIN, y);
  y += 4;

  const halfW = (CONTENT_W - 6) / 2;
  drawSignatureBox(
    doc,
    MARGIN,
    y,
    halfW,
    33,
    'Prepared & Approved by Contractor',
    auditCloseOutLog.closeOut.contractorSignatory || profile.fullName,
    auditCloseOutLog.closeOut.contractorRole || pack.appointments[0].roleTitle,
    auditCloseOutLog.closeOut.contractorSigned,
    auditCloseOutLog.closeOut.handoverDate || ''
  );
  drawSignatureBox(
    doc,
    MARGIN + halfW + 6,
    y,
    halfW,
    33,
    `Accepted by ${pack.clientPartyLabel}`,
    auditCloseOutLog.closeOut.clientSignatory,
    auditCloseOutLog.closeOut.clientRole,
    auditCloseOutLog.closeOut.clientSigned,
    auditCloseOutLog.closeOut.handoverDate || ''
  );
  y += 40;

  // Filing instructions & Statutory Note
  doc.setDrawColor(...INK.lightRule);
  doc.setFillColor(255, 255, 255);
  doc.rect(MARGIN, y, CONTENT_W, 20, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...INK.slate);
  doc.text('STATUTORY RETENTION & CONTROL NOTE', MARGIN + 3, y + 5.2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...INK.muted);
  const noteLines = doc.splitTextToSize(
    `${safeText(customNotes, pack.defaultNotes)} ${pack.auditStandardNote}`,
    CONTENT_W - 6
  );
  doc.text(noteLines, MARGIN + 3, y + 10.5);

  // Subtle status footer line on cover
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  doc.setTextColor(...INK.muted);
  doc.text(
    completeness.isComplete
      ? `${pack.footerAuthorityLine}`
      : `STATUS: DRAFT / UNVERIFIED — Complete all required fields, pending section reviews, and signatures before site submission.`,
    PAGE_W / 2,
    PAGE_H - 16,
    { align: 'center' }
  );

  // =========================================================================
  // PAGE 2: MASTER 20-SECTION INDEX (TABLE OF CONTENTS)
  // =========================================================================
  doc.addPage();
  y = drawInteriorHeader('MASTER 20-SECTION SAFETY FILE INDEX', fileRef);
  if (!completeness.isComplete) y += 11;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...INK.slate);
  doc.text(
    `Contractor: ${safeText(profile.companyName)}   |   Client: ${safeText(profile.clientPrincipalName)}   |   Regulator: ${pack.authorityLabel}`,
    MARGIN,
    y + 2
  );
  y += 7;

  // Table header
  const colX = {
    code: MARGIN,
    title: MARGIN + 15,
    ref: MARGIN + 88,
    status: MARGIN + 125,
    owner: MARGIN + 143,
    expiry: MARGIN + 165
  };

  doc.setFillColor(...accent);
  doc.rect(MARGIN, y, CONTENT_W, 7.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.7);
  doc.setTextColor(255, 255, 255);
  doc.text('SEC', colX.code + 2, y + 4.9);
  doc.text('SECTION DESCRIPTION', colX.title + 1, y + 4.9);
  doc.text('STATUTORY REF', colX.ref + 1, y + 4.9);
  doc.text('STATUS', colX.status + 1, y + 4.9);
  doc.text('OWNER', colX.owner + 1, y + 4.9);
  doc.text('EXPIRY', colX.expiry + 1, y + 4.9);
  y += 7.5;

  MASTER_20_SECTIONS.forEach((sec, idx) => {
    const st = sectionReadiness[sec.number];
    const app = st?.applicability || sec.defaultApplicability;
    const { title, ref } = getSectionTitleAndRef(sec, regime);
    const owner =
      st?.evidence?.[0]?.owner?.trim() || getSectionDefaultOwner(sec.number, regime);
    const expiry = app === 'NA' ? 'N/A' : getEarliestSectionExpiry(st) || '—';
    const statusLabel = app === 'NA' ? 'N/A' : app === 'PENDING' ? 'PENDING' : 'APPL.';

    const rowH = 9.2;
    doc.setFillColor(...(idx % 2 === 0 ? INK.tint : INK.white));
    doc.setDrawColor(...INK.lightRule);
    doc.setLineWidth(0.2);
    doc.rect(MARGIN, y, CONTENT_W, rowH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...INK.black);
    doc.text(sec.code, colX.code + 1.8, y + 5.7);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(...(app === 'NA' ? INK.muted : INK.black));
    doc.text(truncate(title, 48), colX.title + 1, y + 5.7);

    doc.setFontSize(6.0);
    doc.setTextColor(...INK.slate);
    doc.text(truncate(ref, 28), colX.ref + 1, y + 5.7);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(
      ...(app === 'NA'
        ? INK.muted
        : app === 'PENDING'
        ? INK.constructionAccent
        : INK.black)
    );
    doc.text(statusLabel, colX.status + 1, y + 5.7);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.9);
    doc.setTextColor(...INK.slate);
    doc.text(truncate(owner, 17), colX.owner + 1, y + 5.7);

    doc.text(expiry, colX.expiry + 1, y + 5.7);
    y += rowH;
  });

  // Optional Supporting Pack Summary (clean line only — zero badges)
  if (includeProcurementPack && procurementPack.length > 0) {
    y += 7;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...INK.black);
    doc.text('SUPPORTING COMMERCIAL / COMPANY DOCUMENTS (OPTIONAL ANNEXURE)', MARGIN, y);
    y += 3.5;

    procurementPack.forEach((pDoc, idx) => {
      const pStatus = computeRecordStatus(pDoc);
      const rowH = 6.8;
      doc.setFillColor(...(idx % 2 === 0 ? INK.tint : INK.white));
      doc.setDrawColor(...INK.lightRule);
      doc.rect(MARGIN, y, CONTENT_W, rowH, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(...INK.black);
      doc.text(truncate(pDoc.label, 42), MARGIN + 2, y + 4.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...INK.slate);
      doc.text(`Ref: ${safeText(pDoc.referenceNumber, '—')}`, MARGIN + 68, y + 4.5);
      doc.text(`Expiry: ${safeText(pDoc.expiryDate, 'Non-expiring / Blank')}`, MARGIN + 108, y + 4.5);
      doc.setFont('helvetica', 'bold');
      doc.text(pStatus.replace('_', ' '), PAGE_W - MARGIN - 3, y + 4.5, { align: 'right' });
      y += rowH;
    });
  }

  // =========================================================================
  // PAGE 3: SECTION 01 — STRICTLY ISOLATED STATUTORY MANDATE
  // =========================================================================
  doc.addPage();
  y = drawInteriorHeader('SECTION 01 — STATUTORY MANDATE & AGREEMENT', `${fileRef}-S01`);
  if (!completeness.isComplete) y += 11;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(...INK.black);
  doc.text(pack.agreementHeading, PAGE_W / 2, y + 6, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...INK.slate);
  doc.text(pack.agreementSubheading, PAGE_W / 2, y + 11.5, { align: 'center' });
  y += 18;

  doc.setFillColor(...INK.tint);
  doc.setDrawColor(...INK.rule);
  doc.rect(MARGIN, y, CONTENT_W, 24, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...INK.slate);
  doc.text('ENTERED INTO BY AND BETWEEN:', MARGIN + 4, y + 6);
  doc.setTextColor(...INK.black);
  doc.text(`${pack.clientPartyLabel}: ${safeText(profile.clientPrincipalName, '_______________________')}`, MARGIN + 4, y + 12.5);
  doc.text(`${pack.contractorPartyLabel}: ${safeText(profile.companyName, '_______________________')}  (Reg: ${safeText(profile.cipcRegNumber, '__________')})`, MARGIN + 4, y + 19);
  y += 32;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...INK.black);
  const clauses = pack.agreementClauses({
    coidNumber: profile.coidNumber,
    sarsPin: profile.sarsPin
  });
  clauses.forEach(clause => {
    const wrapped = doc.splitTextToSize(clause, CONTENT_W);
    doc.text(wrapped, MARGIN, y);
    y += wrapped.length * 4.7 + 5;
  });

  y += 10;
  drawSignatureBox(
    doc,
    MARGIN,
    y,
    halfW,
    34,
    `For ${pack.contractorPartyLabel}`,
    cleanStaffNameForRegime(staff.ceoSupervisorName) || profile.fullName,
    pack.appointments[0].roleTitle
  );
  drawSignatureBox(
    doc,
    MARGIN + halfW + 6,
    y,
    halfW,
    34,
    `For ${pack.clientPartyLabel}`,
    '',
    'Authorised Representative'
  );
  y += 42;
  drawSignatureBox(doc, MARGIN, y, halfW, 28, 'Witness 1 (Contractor)');
  drawSignatureBox(doc, MARGIN + halfW + 6, y, halfW, 28, `Witness 2 (${pack.authorityShort === 'DMRE' ? 'Host Mine' : 'Client'})`);

  // =========================================================================
  // PAGE 4: SECTION 03 — STRICTLY ISOLATED STATUTORY APPOINTMENT SCHEDULE
  // =========================================================================
  doc.addPage();
  y = drawInteriorHeader('SECTION 03 — STATUTORY APPOINTMENT SCHEDULE', `${fileRef}-S03`);
  if (!completeness.isComplete) y += 11;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...INK.slate);
  doc.text(
    `All appointments below align strictly to ${pack.authorityLabel} statutory provisions. Attach signed individual appointment letters behind Divider SEC-03.`,
    MARGIN,
    y + 2,
    { maxWidth: CONTENT_W }
  );
  y += 10;

  // Table Header
  doc.setFillColor(...accent);
  doc.rect(MARGIN, y, CONTENT_W, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(255, 255, 255);
  doc.text('CODE', MARGIN + 2, y + 5.2);
  doc.text('STATUTORY ROLE & REF', MARGIN + 28, y + 5.2);
  doc.text('APPOINTEE NAME', MARGIN + 88, y + 5.2);
  doc.text('EXPIRY / CERT', MARGIN + 128, y + 5.2);
  doc.text('ACCEPTANCE SIGN & DATE', MARGIN + 150, y + 5.2);
  y += 8;

  pack.appointments.forEach((appt, idx) => {
    const cleanName = cleanStaffNameForRegime(staff[appt.key] as string);
    const expiryVal = appt.expiryKey ? safeText(staff[appt.expiryKey] as string, '') : '';
    const rowH = 15;
    doc.setFillColor(...(idx % 2 === 0 ? INK.tint : INK.white));
    doc.setDrawColor(...INK.lightRule);
    doc.rect(MARGIN, y, CONTENT_W, rowH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...accent);
    doc.text(appt.code, MARGIN + 2, y + 6.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.1);
    doc.setTextColor(...INK.black);
    doc.text(truncate(appt.roleTitle, 32), MARGIN + 28, y + 5.8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.1);
    doc.setTextColor(...INK.muted);
    doc.text(appt.statutoryRef, MARGIN + 28, y + 10.6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...INK.black);
    doc.text(cleanName ? truncate(cleanName, 24) : '_____________________', MARGIN + 88, y + 8);

    doc.setFontSize(6.5);
    doc.setTextColor(...INK.slate);
    doc.text(expiryVal || 'Per Letter', MARGIN + 128, y + 8);

    // Ink signature & date line
    doc.setDrawColor(...INK.rule);
    doc.line(MARGIN + 150, y + 9, MARGIN + CONTENT_W - 2, y + 9);
    doc.setFontSize(5.4);
    doc.setTextColor(...INK.muted);
    doc.text('Signature / Date', MARGIN + 150, y + 12.6);
    y += rowH;
  });

  y += 10;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...INK.slate);
  doc.text(
    'Note: Every appointee must sign their individual letter of appointment confirming understanding of statutory duties and authority.',
    MARGIN,
    y
  );

  // =========================================================================
  // PAGES 5–24: 20 INDIVIDUAL STATUTORY BINDER DIVIDER PAGES
  // =========================================================================
  MASTER_20_SECTIONS.forEach(sec => {
    doc.addPage();
    const docRef = `${fileRef}-${sec.code}`;
    const st = sectionReadiness[sec.number];
    const applicability = st?.applicability || sec.defaultApplicability;
    const { title, ref } = getSectionTitleAndRef(sec, regime);
    const evStatus = applicability === 'NA' ? 'N/A' : computeSectionEvidenceStatus(st);
    const owner =
      st?.evidence?.[0]?.owner?.trim() || getSectionDefaultOwner(sec.number, regime);
    const earliestExpiry = getEarliestSectionExpiry(st);
    const requiredAttachments = getSectionRequiredAttachments(sec.number, regime);

    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, PAGE_W, PAGE_H, 'F');

    // Outer divider border
    doc.setDrawColor(...INK.black);
    doc.setLineWidth(0.5);
    doc.rect(12, 12, PAGE_W - 24, PAGE_H - 24, 'D');

    // Bold binder tab stripe
    doc.setFillColor(...accent);
    doc.rect(12, 12, PAGE_W - 24, 34, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(`SECTION ${String(sec.number).padStart(2, '0')} OF 20  •  BINDER DIVIDER`, MARGIN + 2, 22);
    doc.setFontSize(14.5);
    const titleLines = doc.splitTextToSize(title.toUpperCase(), CONTENT_W - 24);
    doc.text(titleLines.slice(0, 2), MARGIN + 2, 31.5);

    // Oversized tab number on right
    doc.setFontSize(26);
    doc.text(String(sec.number).padStart(2, '0'), PAGE_W - MARGIN - 2, 33, { align: 'right' });

    if (!completeness.isComplete) {
      drawDraftStampIfNeeded(doc, completeness, PAGE_W - MARGIN - 47, 51);
    }

    // Metadata grid
    let dy = 52;
    const metaW = completeness.isComplete ? CONTENT_W : CONTENT_W - 52;
    const metaRows: Array<[string, string]> = [
      ['Document Ref:', docRef],
      ['Statutory Ref:', ref],
      ['Responsible Person:', owner],
      ['Expiry / Review Date:', applicability === 'NA' ? 'N/A — Excluded from scope' : earliestExpiry || '____ / ____ / ______']
    ];

    metaRows.forEach(([k, v], i) => {
      doc.setFillColor(...(i % 2 === 0 ? INK.tint : INK.white));
      doc.setDrawColor(...INK.lightRule);
      doc.rect(MARGIN, dy, metaW, 8, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      doc.setTextColor(...INK.slate);
      doc.text(k, MARGIN + 2.5, dy + 5.2);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(...INK.black);
      doc.text(truncate(v, 52), MARGIN + 38, dy + 5.2);
      dy += 8;
    });

    // Applicable / N/A Status Block
    dy = Math.max(dy, 84) + 6;
    doc.setFillColor(...INK.tintAlt);
    doc.setDrawColor(...INK.rule);
    doc.rect(MARGIN, dy, CONTENT_W, 18, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...INK.black);
    doc.text('APPLICABILITY DETERMINATION', MARGIN + 3, dy + 5.5);

    drawCheckbox(doc, MARGIN + 4, dy + 9.5, applicability === 'APPLICABLE');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.text('APPLICABLE', MARGIN + 9.5, dy + 12.2);

    drawCheckbox(doc, MARGIN + 46, dy + 9.5, applicability === 'NA');
    doc.text('NOT APPLICABLE (N/A)', MARGIN + 51.5, dy + 12.2);

    drawCheckbox(doc, MARGIN + 102, dy + 9.5, applicability === 'PENDING');
    doc.text('PENDING REVIEW', MARGIN + 107.5, dy + 12.2);

    if (applicability === 'NA' && st?.naReason) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7);
      doc.setTextColor(...INK.slate);
      doc.text(`N/A Justification: ${truncate(st.naReason, 95)}`, MARGIN + 4, dy + 16.4);
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...INK.muted);
      doc.text(`Current Evidence Status: ${evStatus.replace('_', ' ')}`, MARGIN + 142, dy + 12.2);
    }
    dy += 25;

    // Required Attachments Checklist
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...INK.black);
    doc.text('REQUIRED ATTACHMENTS CHECKLIST', MARGIN, dy);
    dy += 4;

    const evidenceCount = st?.evidence?.length || 0;
    const hasValidEvidence = evStatus === 'VALID' || evStatus === 'EXPIRING_SOON';

    requiredAttachments.forEach((item, idx) => {
      doc.setFillColor(...(idx % 2 === 0 ? INK.tint : INK.white));
      doc.setDrawColor(...INK.lightRule);
      doc.rect(MARGIN, dy, CONTENT_W, 10, 'FD');
      // Only pre-tick if actual evidence record exists for this slot index or verified section
      const ticked = applicability !== 'NA' && hasValidEvidence && idx < evidenceCount;
      drawCheckbox(doc, MARGIN + 3.5, dy + 3.4, ticked);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...(applicability === 'NA' ? INK.muted : INK.black));
      doc.text(truncate(item, 86), MARGIN + 10, dy + 6.3);
      doc.setFontSize(6.6);
      doc.setTextColor(...INK.muted);
      doc.text('Ref / Initials: ___________', PAGE_W - MARGIN - 3, dy + 6.3, { align: 'right' });
      dy += 10;
    });

    // Logged Evidence Records behind this divider
    dy += 8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...INK.black);
    doc.text('ATTACHED / LOGGED EVIDENCE INDEX', MARGIN, dy);
    dy += 4;

    // Header
    doc.setFillColor(...INK.tintAlt);
    doc.setDrawColor(...INK.rule);
    doc.rect(MARGIN, dy, CONTENT_W, 7, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...INK.slate);
    doc.text('DOCUMENT TITLE / FILE', MARGIN + 2.5, dy + 4.6);
    doc.text('OWNER', MARGIN + 88, dy + 4.6);
    doc.text('ISSUED', MARGIN + 122, dy + 4.6);
    doc.text('EXPIRY', MARGIN + 143, dy + 4.6);
    doc.text('STATUS', MARGIN + 163, dy + 4.6);
    dy += 7;

    if (st && st.evidence && st.evidence.length > 0) {
      st.evidence.slice(0, 6).forEach(ev => {
        const recStatus = computeRecordStatus(ev);
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(...INK.lightRule);
        doc.rect(MARGIN, dy, CONTENT_W, 8.5, 'FD');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.9);
        doc.setTextColor(...INK.black);
        const label = ev.fileName ? `${ev.title} (${ev.fileName})` : ev.title;
        doc.text(truncate(label, 52), MARGIN + 2.5, dy + 5.4);
        doc.text(truncate(ev.owner || '—', 20), MARGIN + 88, dy + 5.4);
        doc.text(ev.issueDate || '—', MARGIN + 122, dy + 5.4);
        doc.text(ev.expiryDate || 'Non-exp.', MARGIN + 143, dy + 5.4);
        doc.setFont('helvetica', 'bold');
        doc.text(recStatus.replace('_', ' '), MARGIN + 163, dy + 5.4);
        dy += 8.5;
      });
    } else {
      // Blank printable lines for real-world binder insertion
      for (let i = 0; i < 3; i++) {
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(...INK.lightRule);
        doc.rect(MARGIN, dy, CONTENT_W, 8.5, 'FD');
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(6.6);
        doc.setTextColor(...INK.muted);
        if (i === 0) {
          doc.text(
            applicability === 'NA'
              ? 'Section marked Not Applicable — no physical evidence required.'
              : 'File physical document behind this divider and log metadata above.',
            MARGIN + 2.5,
            dy + 5.4
          );
        }
        dy += 8.5;
      }
    }

    // Active Trade SWP Summary ONLY on Section 05 divider
    if (sec.number === 5 && activeTrades.length > 0 && dy < 205) {
      dy += 7;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...INK.black);
      doc.text('INCLUDED SAFE WORK PROCEDURES (FILTERED TO ACTIVE REGIME)', MARGIN, dy);
      dy += 4;
      const flatSwps = activeTrades.flatMap(t =>
        t.swps.map(swp => ({
          code: swp.code,
          title: swp.title,
          std: filterSwpStandardForRegime(swp.standard, regime)
        }))
      );
      flatSwps.slice(0, 6).forEach(s => {
        if (dy > 218) return;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.6);
        doc.setTextColor(...INK.black);
        doc.text(`${s.code}:`, MARGIN + 2, dy + 3.5);
        doc.setFont('helvetica', 'normal');
        doc.text(`${truncate(s.title, 62)}  [${truncate(s.std, 28)}]`, MARGIN + 22, dy + 3.5);
        dy += 5;
      });
    }

    // Section Control Signature & Date Blocks (anchored cleanly at bottom)
    const sigY = 232;
    drawSignatureBox(
      doc,
      MARGIN,
      sigY,
      halfW,
      32,
      'Responsible Person / Section Compiler',
      owner,
      `Section ${String(sec.number).padStart(2, '0')} Owner`
    );
    drawSignatureBox(
      doc,
      MARGIN + halfW + 6,
      sigY,
      halfW,
      32,
      `${pack.authorityShort === 'DMRE' ? 'Host Mine' : 'Client'} Review / Acceptance`,
      '',
      'Reviewer / Auditor'
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...INK.muted);
    doc.text(`Place signed originals directly behind this divider page.  •  ${docRef}`, PAGE_W / 2, PAGE_H - 17, {
      align: 'center'
    });
  });

  // =========================================================================
  // EQUIPMENT & PLANT INSPECTION REGISTERS (ONLY ENABLED SCOPE SLOTS)
  // =========================================================================
  enabledRegisters.forEach(slot => {
    const cat = EQUIPMENT_REGISTER_CATALOG.find(c => c.category === slot.category);
    if (!cat) return;
    const catRef = getEquipmentCategoryRef(cat, regime);

    doc.addPage();
    let ry = drawInteriorHeader(`REGISTER: ${cat.title.toUpperCase()}`, `${fileRef}-REG-${slot.category.toUpperCase()}`);
    if (!completeness.isComplete) ry += 11;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(...INK.slate);
    doc.text(`Statutory Reference: ${catRef}   |   Standard Frequency: ${INSPECTION_FREQUENCY_LABELS[cat.defaultFrequency]}`, MARGIN, ry + 2);
    ry += 7;

    doc.setFillColor(...accent);
    doc.rect(MARGIN, ry, CONTENT_W, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.3);
    doc.setTextColor(255, 255, 255);
    doc.text('ASSET ID', MARGIN + 1.8, ry + 4.9);
    doc.text('DESCRIPTION / TYPE', MARGIN + 20, ry + 4.9);
    doc.text('FREQUENCY', MARGIN + 78, ry + 4.9);
    doc.text('LAST CHECK', MARGIN + 104, ry + 4.9);
    doc.text('NEXT DUE / EXP', MARGIN + 125, ry + 4.9);
    doc.text('INSPECTOR / SIGN', MARGIN + 148, ry + 4.9);
    ry += 7.5;

    const rowsToRender = slot.items.length > 0 ? slot.items : [];
    rowsToRender.forEach((item, idx) => {
      ry = ensurePageBreak(doc, ry, 11, () =>
        drawInteriorHeader(`REGISTER (CONT.): ${cat.title.toUpperCase()}`, `${fileRef}-REG-${slot.category.toUpperCase()}`) + (completeness.isComplete ? 0 : 11)
      );
      const status = computeEquipmentItemStatus(item);
      doc.setFillColor(...(idx % 2 === 0 ? INK.tint : INK.white));
      doc.setDrawColor(...INK.lightRule);
      doc.rect(MARGIN, ry, CONTENT_W, 11, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(...INK.black);
      doc.text(truncate(item.assetCode || '—', 11), MARGIN + 1.8, ry + 6.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.4);
      doc.text(truncate(item.description, 36), MARGIN + 20, ry + 4.8);
      doc.setFontSize(5.7);
      doc.setTextColor(...INK.muted);
      doc.text(truncate(`${item.locationOrArea || 'Site'}${item.certificateRef ? ` • Cert: ${item.certificateRef}` : ''}`, 42), MARGIN + 20, ry + 8.8);

      doc.setFontSize(6.2);
      doc.setTextColor(...INK.black);
      doc.text(INSPECTION_FREQUENCY_LABELS[item.frequency] || item.frequency, MARGIN + 78, ry + 6.5);
      doc.text(item.lastInspectionDate || '__________', MARGIN + 104, ry + 6.5);
      doc.text(item.nextDueOrExpiryDate || '__________', MARGIN + 125, ry + 6.5);
      doc.text(item.responsiblePerson ? truncate(item.responsiblePerson, 16) : status, MARGIN + 148, ry + 4.8);
      doc.setDrawColor(...INK.rule);
      doc.line(MARGIN + 148, ry + 8.6, PAGE_W - MARGIN - 2, ry + 8.6);
      ry += 11;
    });

    // Add blank printable rows for field entries
    const blankCount = Math.max(4, 10 - rowsToRender.length);
    for (let b = 0; b < blankCount; b++) {
      if (ry + 10 > 240) break;
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(...INK.lightRule);
      doc.rect(MARGIN, ry, CONTENT_W, 10, 'FD');
      doc.line(MARGIN + 18, ry, MARGIN + 18, ry + 10);
      doc.line(MARGIN + 76, ry, MARGIN + 76, ry + 10);
      doc.line(MARGIN + 102, ry, MARGIN + 102, ry + 10);
      doc.line(MARGIN + 123, ry, MARGIN + 123, ry + 10);
      doc.line(MARGIN + 146, ry, MARGIN + 146, ry + 10);
      ry += 10;
    }

    drawSignatureBox(doc, MARGIN, 246, CONTENT_W, 26, 'Register Verified By (Responsible Engineer / Supervisor)');
  });

  // =========================================================================
  // MINING-ONLY STATUTORY ANNEXURE (NEVER INCLUDED FOR CONSTRUCTION OHSA)
  // =========================================================================
  if (pack.includeMiningAnnexures && miningOps) {
    doc.addPage();
    let my = drawInteriorHeader('ANNEXURE M1 — MINING OPERATIONS & SECTION 21 OEM DECLARATIONS', `${fileRef}-ANN-M1`);
    if (!completeness.isComplete) my += 11;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...INK.black);
    doc.text('A. UNDERGROUND ACCESS, GAS & BLASTING CLEARANCE SUMMARY (WHERE APPLICABLE)', MARGIN, my + 2);
    my += 6;

    doc.setFillColor(...INK.tint);
    doc.setDrawColor(...INK.rule);
    doc.rect(MARGIN, my, CONTENT_W, 28, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(...INK.black);
    doc.text(`Oxygen Supply: ${miningOps.consumables.oxygenSystem.supplier}  |  Pressure: ${miningOps.consumables.oxygenSystem.manifoldPressureBar} bar  |  Hydrostatic Exp: ${miningOps.consumables.oxygenSystem.hydrostaticTestExpiry}`, MARGIN + 3, my + 6.5);
    doc.text(`Gas Dilution Cert: ${miningOps.consumables.gasInfrastructure.cylinderBankCertNumber}  |  Detector Cal: ${miningOps.consumables.gasInfrastructure.leakDetectorCalibratedUntil}`, MARGIN + 3, my + 12.5);
    doc.text(`Blast Heading: ${miningOps.accessBlasting.blastingClearance.stopeHeading}  |  Exclusion: ${miningOps.accessBlasting.blastingClearance.exclusionRadiusMeters}m  |  Sentries: ${miningOps.accessBlasting.blastingClearance.sentryGuardsCount}`, MARGIN + 3, my + 18.5);
    doc.text(`Active Shift: ${miningOps.accessBlasting.headcount.shiftCode}  |  In-Stope: ${miningOps.accessBlasting.headcount.inStopeCrew}  |  Transit: ${miningOps.accessBlasting.headcount.shaftTransitCrew}  |  Surface: ${miningOps.accessBlasting.headcount.surfaceStandbyCrew}`, MARGIN + 3, my + 24.5);
    my += 36;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...INK.black);
    doc.text('B. MHSA SECTION 21 — SUPPLIER / OEM SAFETY DECLARATIONS', MARGIN, my);
    my += 4;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(...INK.slate);
    doc.text('Confirm applicability and retain original signed OEM declarations in Section 15 for DMRE inspection.', MARGIN, my + 2);
    my += 6;

    miningOps.section21Declarations.slice(0, 4).forEach((decl, idx) => {
      doc.setFillColor(...(idx % 2 === 0 ? INK.tint : INK.white));
      doc.setDrawColor(...INK.lightRule);
      doc.rect(MARGIN, my, CONTENT_W, 20, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(...INK.black);
      doc.text(`${idx + 1}. ${decl.equipmentModel}`, MARGIN + 3, my + 5.5);
      doc.text(`Serial: ${decl.equipmentSerialId}`, PAGE_W - MARGIN - 3, my + 5.5, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(...INK.slate);
      doc.text(`OEM: ${decl.oemManufacturer}  |  Decl Ref: ${decl.declarationNumber}  |  Valid: ${decl.issueDate} to ${decl.expiryDate}`, MARGIN + 3, my + 11.2);
      doc.text(`Signatory: ${decl.signatoryName} (${decl.signatoryDesignation})  |  Noise: ${decl.ergonomicNoiseDba} dB(A)  |  WBV: ${decl.vibrationLevelMps2} m/s²`, MARGIN + 3, my + 16.5);
      my += 23;
    });

    drawSignatureBox(doc, MARGIN, 244, CONTENT_W, 27, 'Mine Engineering / Statutory Verification Sign-Off');
  }

  // =========================================================================
  // FINAL PAGE: TOOLBOX TALKS, CORRECTIVE ACTIONS & HANDOVER CLOSE-OUT
  // =========================================================================
  doc.addPage();
  y = drawInteriorHeader('SECTION 20 — AUDIT, ACTION LOG & HANDOVER CLOSE-OUT', `${fileRef}-CLOSEOUT`);
  if (!completeness.isComplete) y += 11;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...INK.black);
  doc.text(`1. TOOLBOX TALKS / PRE-SHIFT BRIEFINGS (${auditCloseOutLog.toolboxTalks.length} LOGGED)`, MARGIN, y + 2);
  y += 5;

  doc.setFillColor(...INK.tintAlt);
  doc.setDrawColor(...INK.rule);
  doc.rect(MARGIN, y, CONTENT_W, 7, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(...INK.slate);
  doc.text('DATE', MARGIN + 2, y + 4.6);
  doc.text('TOPIC', MARGIN + 24, y + 4.6);
  doc.text('PRESENTER', MARGIN + 112, y + 4.6);
  doc.text('CREW', MARGIN + 146, y + 4.6);
  doc.text('SIGNED', MARGIN + 161, y + 4.6);
  y += 7;

  if (auditCloseOutLog.toolboxTalks.length === 0) {
    doc.rect(MARGIN, y, CONTENT_W, 8, 'D');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(6.8);
    doc.setTextColor(...INK.muted);
    doc.text('No toolbox talks recorded yet.', MARGIN + 2, y + 5.2);
    y += 8;
  } else {
    auditCloseOutLog.toolboxTalks.slice(0, 6).forEach(t => {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(...INK.lightRule);
      doc.rect(MARGIN, y, CONTENT_W, 7.5, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...INK.black);
      doc.text(t.date, MARGIN + 2, y + 4.9);
      doc.text(truncate(t.topic, 52), MARGIN + 24, y + 4.9);
      doc.text(truncate(t.presenter, 20), MARGIN + 112, y + 4.9);
      doc.text(String(t.attendeeCount), MARGIN + 147, y + 4.9);
      doc.text(t.attendanceSigned ? 'Yes' : 'Pending', MARGIN + 161, y + 4.9);
      y += 7.5;
    });
  }

  y += 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...INK.black);
  doc.text(`2. INCIDENT / NEAR-MISS CORRECTIVE ACTIONS (${auditCloseOutLog.incidentActions.length} LOGGED)`, MARGIN, y);
  y += 4;

  doc.setFillColor(...INK.tintAlt);
  doc.setDrawColor(...INK.rule);
  doc.rect(MARGIN, y, CONTENT_W, 7, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(...INK.slate);
  doc.text('DATE', MARGIN + 2, y + 4.6);
  doc.text('TYPE', MARGIN + 22, y + 4.6);
  doc.text('DESCRIPTION & CORRECTIVE ACTION', MARGIN + 44, y + 4.6);
  doc.text('OWNER', MARGIN + 132, y + 4.6);
  doc.text('STATUS', MARGIN + 160, y + 4.6);
  y += 7;

  if (auditCloseOutLog.incidentActions.length === 0) {
    doc.rect(MARGIN, y, CONTENT_W, 8, 'D');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(6.8);
    doc.setTextColor(...INK.muted);
    doc.text('No incidents or near-miss actions recorded.', MARGIN + 2, y + 5.2);
    y += 8;
  } else {
    auditCloseOutLog.incidentActions.slice(0, 6).forEach(a => {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(...INK.lightRule);
      doc.rect(MARGIN, y, CONTENT_W, 10, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.3);
      doc.setTextColor(...INK.black);
      doc.text(a.date, MARGIN + 2, y + 5.8);
      doc.text(a.type.replace('_', ' '), MARGIN + 22, y + 5.8);
      doc.text(truncate(`${a.description} — Action: ${a.correctiveAction}`, 58), MARGIN + 44, y + 5.8);
      doc.text(truncate(a.responsiblePerson, 16), MARGIN + 132, y + 5.8);
      doc.setFont('helvetica', 'bold');
      doc.text(a.status.replace('_', ' '), MARGIN + 160, y + 5.8);
      y += 10;
    });
  }

  y += 9;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...INK.black);
  doc.text('3. SAFETY FILE HANDOVER & CLOSE-OUT SIGN-OFF', MARGIN, y);
  y += 4;

  doc.setFillColor(...INK.tint);
  doc.setDrawColor(...INK.rule);
  doc.rect(MARGIN, y, CONTENT_W, 20, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...INK.black);
  doc.text(`Project / Site Ref: ${safeText(auditCloseOutLog.closeOut.siteOrProjectRef, '—')}   |   Archive Ref: ${safeText(auditCloseOutLog.closeOut.archiveReference, '—')}`, MARGIN + 3, y + 6);
  const openNoteLines = doc.splitTextToSize(`Open Actions / Close-Out Notes: ${safeText(auditCloseOutLog.closeOut.openActionsNote, 'Confirm all actions closed prior to archival.')}`, CONTENT_W - 6);
  doc.text(openNoteLines.slice(0, 2), MARGIN + 3, y + 12);
  y += 26;

  drawSignatureBox(
    doc,
    MARGIN,
    y,
    halfW,
    34,
    'Contractor Close-Out Sign-Off',
    auditCloseOutLog.closeOut.contractorSignatory,
    auditCloseOutLog.closeOut.contractorRole,
    auditCloseOutLog.closeOut.contractorSigned,
    auditCloseOutLog.closeOut.handoverDate
  );
  drawSignatureBox(
    doc,
    MARGIN + halfW + 6,
    y,
    halfW,
    34,
    `${pack.clientPartyLabel} Acceptance`,
    auditCloseOutLog.closeOut.clientSignatory,
    auditCloseOutLog.closeOut.clientRole,
    auditCloseOutLog.closeOut.clientSigned,
    auditCloseOutLog.closeOut.handoverDate
  );

  // =========================================================================
  // GLOBAL PASS: CLEAN RUNNING FOOTERS + UNPAID PREVIEW WATERMARK
  // =========================================================================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    drawUnpaidWatermarkIfNeeded(doc, isPaidUnlocked);

    if (p > 1) {
      doc.setDrawColor(...INK.lightRule);
      doc.setLineWidth(0.25);
      doc.line(MARGIN, PAGE_H - 13, PAGE_W - MARGIN, PAGE_H - 13);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.2);
      doc.setTextColor(...INK.muted);
      doc.text(
        truncate(`${safeText(profile.companyName)}  •  ${fileRef}${completeness.isComplete ? '' : '  •  DRAFT / UNVERIFIED'}`, 95),
        MARGIN,
        PAGE_H - 8.5
      );
      doc.text(`Page ${p} of ${totalPages}`, PAGE_W - MARGIN, PAGE_H - 8.5, { align: 'right' });
    }
  }

  const regimeTag = regime === 'mining_mhsa' ? 'MHSA_Mining' : 'OHSA_Construction';
  const fileName = `${safeText(profile.companyName, 'Contractor').replace(/[^a-zA-Z0-9]/g, '_')}_${regimeTag}_Statutory_Safety_File.pdf`;
  return { doc, fileName };
}
