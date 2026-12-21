import React, { useState, useEffect, useRef, useId } from 'react';
import { 
  FileText, 
  ShieldCheck, 
  CheckCircle2, 
  Building2, 
  Phone, 
  Mail, 
  MapPin, 
  Upload, 
  FileSpreadsheet, 
  Sparkles, 
  ArrowRight, 
  ArrowLeft, 
  HardHat, 
  Wrench, 
  Download, 
  AlertTriangle, 
  Info, 
  Users, 
  Check, 
  X, 
  Flame, 
  Zap, 
  Layers, 
  Lock, 
  ShieldAlert, 
  FolderCheck,
  Eye,
  CreditCard,
  Crown,
  Shield,
  QrCode,
  ExternalLink,
  ChevronRight,
  RefreshCw,
  Activity,
  Gauge,
  Droplets,
  RotateCcw,
  FileArchive,
  Clock,
  ClipboardCheck
} from 'lucide-react';
import jsPDF from 'jspdf';
import JSZip from 'jszip';
import { 
  ContractorTierId, 
  CONTRACTOR_TIERS,
  TENDER_ADDONS,
  TenderAddOn,
  ConsumableTrackingState,
  AccessAndBlastingState,
  DrillingTelemetryState,
  WearSimulationState,
  TenderSafetyFileDraftState,
  SafetyFileRegime,
  SectionReadinessState,
  ProcurementDocItem,
  AuditCloseOutLogState,
  EquipmentRegisterSlot
} from '../types/tenderTypes';
import { 
  loadTenderDraft, 
  saveTenderDraft, 
  clearTenderDraft, 
  checkIfTenderPaidUnlocked, 
  markTenderPaidUnlocked,
  getTenderPaymentValidationStatus,
  TenderPaymentStatus,
  calculatePhysicsWear,
  calculateDraftTotalAmount,
  DEFAULT_CONSUMABLES,
  DEFAULT_ACCESS_BLASTING,
  DEFAULT_DRILLING,
  DEFAULT_WEAR_SIMULATION
} from '../services/tenderDraftService';
import {
  REGIME_CONFIG,
  createDefaultProcurementPack,
  createDefaultSectionReadiness,
  createDefaultAuditCloseOutLog,
  buildGateReadinessSummary,
  formatGateReadinessTextReport
} from '../services/safetyFileReadinessService';
import {
  EQUIPMENT_REGISTER_CATALOG,
  INSPECTION_FREQUENCY_LABELS,
  STATUTORY_REGIME_PACK,
  cleanStaffNameForRegime,
  computeEquipmentItemStatus,
  createDefaultEquipmentRegisters,
  evaluateStatutoryCompleteness,
  getEquipmentCategoryRef
} from '../services/statutoryRegimeService';
import { buildStatutoryPdfDocument } from '../services/statutoryPdfBuilder';
import { 
  createAuditLedgerVerificationRecord, 
  generateQrCodeDataUrl, 
  AuditVerificationRecord 
} from '../services/qrVerificationService';
import { PayPalEFTCheckoutModal } from './PayPalEFTCheckoutModal';
import { ComplianceProofViewer } from './ComplianceProofViewer';
import { SafetyFileRegimeSelector } from './SafetyFileRegimeSelector';
import { SafetyFileReadinessManager } from './SafetyFileReadinessManager';
import { AuditCloseOutLog } from './AuditCloseOutLog';
import { EquipmentRegisterHooks } from './EquipmentRegisterHooks';
import { StatutoryBinderPreview } from './StatutoryBinderPreview';
import { Section21Declaration } from '../types/riskManagementTypes';
import { INITIAL_SECTION21_DECLARATIONS } from '../services/riskManagementService';

export interface TradeOption {
  id: string;
  name: string;
  category: string;
  riskLevel: 'Low' | 'Medium' | 'High' | 'Critical';
  icon: React.ComponentType<{ className?: string }>;
  description: string;
  swps: Array<{ code: string; title: string; standard: string }>;
  methodStatements: string[];
}

export const AVAILABLE_TRADES: TradeOption[] = [
  {
    id: 'catering_haccp',
    name: 'Catering & Canteen Food Safety',
    category: 'SANS 10330 / HACCP Food Hygiene',
    riskLevel: 'High',
    icon: ShieldCheck,
    description: 'Mine mess halls, commercial kitchen food preparation, cold chain compliance, CCP sanitation, and grease trap handling.',
    swps: [
      { code: 'SWP-CAT-01', title: 'HACCP Critical Control Point Temperature Verification', standard: 'SANS 10330:2020 / Food Hygiene' },
      { code: 'SWP-CAT-02', title: 'Deep Fat Fryer & Commercial Burner Fire Prevention', standard: 'ER 9 / SANS 10105' },
      { code: 'SWP-CAT-03', title: 'Food Prep Surface Chemical Sanitization & Waste Handling', standard: 'SANS 10049 / HCAR' },
      { code: 'SWP-CAT-04', title: 'Walk-In Chiller Cold Chain & Shaft Meal Transport', standard: 'MHSA Food Protocol / DMR' }
    ],
    methodStatements: ['Commercial Kitchen Daily CCP Sanitization', 'Underground Shaft Food Pack Transport Protocol', 'Kitchen Fire Blanket & Wet Chemical Suppression']
  },
  {
    id: 'electrical_installation',
    name: 'Electrical Installation & Reticulation',
    category: 'SANS 10142 / Specialist Electrical',
    riskLevel: 'Critical',
    icon: Zap,
    description: 'LV/MV distribution boards, cable racking, generator hookups, substation maintenance, and COC pre-testing.',
    swps: [
      { code: 'SWP-EL-01', title: 'Lockout / Tagout (LOTO) & Zero Energy Proofing', standard: 'SANS 10142-1 / EIR 6' },
      { code: 'SWP-EL-02', title: 'Cable Trenching, Armoured Glanding & Earthing', standard: 'SANS 10200 / CR 24' },
      { code: 'SWP-EL-03', title: 'Earth Leakage Trip Testing & Pre-COC Checks', standard: 'Electrical Installation Regs 9' },
      { code: 'SWP-EL-04', title: 'Arc Flash Boundary Controls & 1000V Insulated Tooling', standard: 'OHS Act Section 8 / SANS 10108' }
    ],
    methodStatements: ['Main Low-Voltage Switchgear Replacement', 'Overhead Cable Tray Reticulation', 'Standby Diesel Generator Hookup']
  },
  {
    id: 'ppe_material_hygiene',
    name: 'PPE & Occupational Hygiene Auditing',
    category: 'SANS 10049 / Workplace Safety',
    riskLevel: 'Medium',
    icon: Shield,
    description: 'Respirator fit checks, personal protective equipment integrity, chemical splash zones, and wash station auditing.',
    swps: [
      { code: 'SWP-PPE-01', title: 'Occupational PPE Inspection & Material Degradation Protocol', standard: 'SANS 10049 / GSR 2' },
      { code: 'SWP-PPE-02', title: 'Respiratory Protective Equipment (RPE) Fit & Seal Check', standard: 'HCAR 2021 / DMR Guidelines' },
      { code: 'SWP-PPE-03', title: 'Emergency Eye Wash Station & Drench Shower Testing', standard: 'GSR 3 / OHS Act' },
      { code: 'SWP-PPE-04', title: 'Bio-Hazardous Waste Segregation & Sharps Disposal', standard: 'National Environmental Waste Act' }
    ],
    methodStatements: ['Daily PPE Issuance & Inspection Register', 'Chemical Drench Shower Monthly Pressure Verification', 'Contaminated PPE Decontamination Protocol']
  },
  {
    id: 'lifting_rigging',
    name: 'Lifting Operations & Rigging',
    category: 'SANS 10375 / DMR 18 Lifting Machinery',
    riskLevel: 'Critical',
    icon: HardHat,
    description: 'Overhead cranes, mobile crane lifting plans, wire rope sling inspections, spreader beams, and rigging tackle safety.',
    swps: [
      { code: 'SWP-LFT-01', title: 'Pre-Use Inspection of Slings, Shackles & Rigging Tackle', standard: 'Driven Machinery Regs 18 / SANS 10375' },
      { code: 'SWP-LFT-02', title: 'Tandem & Critical Crane Lift Plan Preparation', standard: 'CR 22 / DMR 18' },
      { code: 'SWP-LFT-03', title: 'Exclusion Zone Marshaling & Tag-Line Control', standard: 'GSR 2 / OHS Act' },
      { code: 'SWP-LFT-04', title: 'Overhead Crane Emergency Limit Switch Testing', standard: 'SANS 10375 / DMR 18' }
    ],
    methodStatements: ['Critical Heavy Equipment Dual Crane Lift Plan', 'Overhead Gantry Hoist Cable Inspection', 'Shackle & Webbing Sling Load Testing Verification']
  },
  {
    id: 'road_maintenance',
    name: 'Road Maintenance & Civils',
    category: 'Civil & Infrastructure',
    riskLevel: 'Medium',
    icon: Wrench,
    description: 'Pothole repairs, asphalt resurfacing, kerbing, stormwater channel clearing, and heavy plant marshaling.',
    swps: [
      { code: 'SWP-RD-01', title: 'Traffic Accommodation & Roadway Flagging Procedures', standard: 'SARTSM Vol 2 / CR 20' },
      { code: 'SWP-RD-02', title: 'Hot Bitumen & Asphalt Application Safety', standard: 'OHS Act Section 8 / SANS 4001' },
      { code: 'SWP-RD-03', title: 'Pneumatic Breaker & Jackhammer Operation', standard: 'Physical Agents Regs / Noise Regs' },
      { code: 'SWP-RD-04', title: 'Excavator & Tipper Truck Reversing Marshaling', standard: 'CR 23 / Construction Plant' }
    ],
    methodStatements: ['Roadway Asphalt Patching & Compaction', 'Stormwater Culvert Pre-Cast Installation', 'Road Traffic Accommodation Plan Execution']
  },
  {
    id: 'building_renovation',
    name: 'Building Maintenance & Painting',
    category: 'General Construction (CR 2014)',
    riskLevel: 'Low',
    icon: Layers,
    description: 'Internal plastering, roof sealing, epoxy floor coating, scaffolding access, and dry walling.',
    swps: [
      { code: 'SWP-BLD-01', title: 'Mobile Aluminum Tower Scaffolding Erection & Pre-Use Tagging', standard: 'SANS 10085-1 / CR 16' },
      { code: 'SWP-BLD-02', title: 'Hazardous Chemical Substances (HCS) Paint & Solvent Application', standard: 'HCAR 2021 / SANS 10234' },
      { code: 'SWP-BLD-03', title: 'Working at Heights & Full Body Harness Fall Arrest', standard: 'CR 10 / SANS 50361' },
      { code: 'SWP-BLD-04', title: 'Portable Electric Power Tool Pre-Use Inspection & Tagging', standard: 'EMR 9 / OHS Act 85' }
    ],
    methodStatements: ['External High-Level Facade Painting via Scaffolding', 'Industrial Concrete Floor Polyurethane Sealing', 'Ceiling & Partition Dry-Wall Installation']
  }
];

export interface TenderFileWizardProps {
  isOpen?: boolean;
  onClose?: () => void;
  onSuccess?: (pdfBlobUrl: string) => void;
  isStandalone?: boolean;
}

export const TenderFileWizard: React.FC<TenderFileWizardProps> = ({
  isOpen = true,
  onClose,
  onSuccess,
  isStandalone = false
}) => {
  // Load restored draft state from localStorage
  const [draftState, setDraftState] = useState<TenderSafetyFileDraftState>(() => loadTenderDraft());

  // Step and View Navigation
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4 | 5>((draftState.currentStep || 1) as 1 | 2 | 3 | 4 | 5);
  const [step2SubTab, setStep2SubTab] = useState<'TRADES' | 'EQUIPMENT' | 'CONSUMABLES' | 'BLASTING' | 'DRILLING' | 'WEAR_PHYSICS'>('TRADES');
  const [activePreviewTab, setActivePreviewTab] = useState<'blueprint' | 'live_preview'>('live_preview');
  
  // Regime, Applicability, Procurement Pack, Evidence, Equipment Registers & Audit Close-Out Log
  const [regime, setRegime] = useState<SafetyFileRegime>(draftState.regime === 'mining_mhsa' ? 'mining_mhsa' : 'construction_ohsa');
  const [includeProcurementPack, setIncludeProcurementPack] = useState<boolean>(
    typeof draftState.includeProcurementPack === 'boolean' ? draftState.includeProcurementPack : true
  );
  const [procurementPack, setProcurementPack] = useState<ProcurementDocItem[]>(
    draftState.procurementPack && draftState.procurementPack.length > 0
      ? draftState.procurementPack
      : createDefaultProcurementPack(draftState.profile.companyName)
  );
  const [sectionReadiness, setSectionReadiness] = useState<Record<number, SectionReadinessState>>(
    draftState.sectionReadiness || createDefaultSectionReadiness()
  );
  const [auditCloseOutLog, setAuditCloseOutLog] = useState<AuditCloseOutLogState>(
    draftState.auditCloseOutLog ||
      createDefaultAuditCloseOutLog(draftState.profile.companyName, draftState.profile.projectTenderName)
  );
  const [equipmentRegisters, setEquipmentRegisters] = useState<EquipmentRegisterSlot[]>(
    draftState.equipmentRegisters && draftState.equipmentRegisters.length > 0
      ? draftState.equipmentRegisters
      : createDefaultEquipmentRegisters(
          draftState.selectedTrades,
          draftState.regime === 'mining_mhsa' ? 'mining_mhsa' : 'construction_ohsa'
        )
  );

  // Specific Form States & Dynamic Tiering
  const [selectedTier, setSelectedTier] = useState<ContractorTierId>(draftState.selectedTier || 'tier_contractor_pay_per_file');
  const [customTierPriceZar, setCustomTierPriceZar] = useState<number>(draftState.customTierPriceZar || 2500);
  const [selectedAddOns, setSelectedAddOns] = useState<string[]>(draftState.selectedAddOns || []);
  const [profile, setProfile] = useState(draftState.profile);
  const [docUploads, setDocUploads] = useState(draftState.docUploads);
  const [selectedTrades, setSelectedTrades] = useState<string[]>(draftState.selectedTrades);
  const [staff, setStaff] = useState(draftState.staff);
  const [consumables, setConsumables] = useState<ConsumableTrackingState>(draftState.consumables || DEFAULT_CONSUMABLES);
  const [accessBlasting, setAccessBlasting] = useState<AccessAndBlastingState>(draftState.accessBlasting || DEFAULT_ACCESS_BLASTING);
  const [drilling, setDrilling] = useState<DrillingTelemetryState>(draftState.drilling || DEFAULT_DRILLING);
  const [wearSimulation, setWearSimulation] = useState<WearSimulationState>(draftState.wearSimulation || DEFAULT_WEAR_SIMULATION);
  const [resolvedRedFlags, setResolvedRedFlags] = useState<string[]>(draftState.resolvedRedFlags || []);
  const [customNotes, setCustomNotes] = useState<string>(draftState.customNotes || 'Compiled in strict accordance with SANS 10119 and SACPCMP Guidelines.');
  const [diagnosticProgress, setDiagnosticProgress] = useState<Record<string, any>>(draftState.diagnosticProgress || { overallScore: 84, riskTier: 'LOW', recommendedBinderType: 'Standard Trade Safety Dossier' });
  const [diagnosticScore, setDiagnosticScore] = useState<number>(draftState.diagnosticScore || 84);
  
  // Payment & Unlocking state strictly tied to verified payment validation
  const [paymentValidation, setPaymentValidation] = useState<TenderPaymentStatus>(() => getTenderPaymentValidationStatus());
  const [isPaidUnlocked, setIsPaidUnlocked] = useState<boolean>(() => checkIfTenderPaidUnlocked());
  const [isCheckoutModalOpen, setIsCheckoutModalOpen] = useState<boolean>(false);
  const [showVerificationLedgerModal, setShowVerificationLedgerModal] = useState<boolean>(false);
  
  // Live Verification & QR Record
  const [verificationRecord, setVerificationRecord] = useState<AuditVerificationRecord | null>(null);
  const [liveQrDataUrl, setLiveQrDataUrl] = useState<string>('');
  
  // Auto-Save telemetry
  const [lastAutoSaveTime, setLastAutoSaveTime] = useState<string>(new Date().toLocaleTimeString());
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [pdfGeneratedSuccess, setPdfGeneratedSuccess] = useState(false);
  const [isGeneratingZip, setIsGeneratingZip] = useState(false);
  const [zipGeneratedSuccess, setZipGeneratedSuccess] = useState(false);
  const autoSaveTimerRef = useRef<any>(null);

  // Background Persistence & Cross-Tab/Modal Sync
  useEffect(() => {
    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === 'melotwo_tender_file_draft' || e.key === 'melotwo_tender_paid_unlocked' || e.key === 'melotwo_eft_orders') {
        const validatedPaid = checkIfTenderPaidUnlocked();
        setIsPaidUnlocked(validatedPaid);
        setPaymentValidation(getTenderPaymentValidationStatus());
        const fresh = loadTenderDraft();
        setSelectedTier(fresh.selectedTier);
        if (fresh.customTierPriceZar) setCustomTierPriceZar(fresh.customTierPriceZar);
        if (fresh.selectedAddOns) setSelectedAddOns(fresh.selectedAddOns);
        if (fresh.resolvedRedFlags) setResolvedRedFlags(fresh.resolvedRedFlags);
        if (fresh.customNotes) setCustomNotes(fresh.customNotes);
        if (fresh.diagnosticProgress) setDiagnosticProgress(fresh.diagnosticProgress);
        if (fresh.diagnosticScore) setDiagnosticScore(fresh.diagnosticScore);
        setProfile(fresh.profile);
        setStaff(fresh.staff);
        setConsumables(fresh.consumables);
        setAccessBlasting(fresh.accessBlasting);
        setDrilling(fresh.drilling);
        setWearSimulation(fresh.wearSimulation);
        if (fresh.regime) setRegime(fresh.regime);
        if (typeof fresh.includeProcurementPack === 'boolean') setIncludeProcurementPack(fresh.includeProcurementPack);
        if (fresh.procurementPack) setProcurementPack(fresh.procurementPack);
        if (fresh.sectionReadiness) setSectionReadiness(fresh.sectionReadiness);
        if (fresh.auditCloseOutLog) setAuditCloseOutLog(fresh.auditCloseOutLog);
        if (fresh.equipmentRegisters) setEquipmentRegisters(fresh.equipmentRegisters);
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', handleStorageSync);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', handleStorageSync);
      }
    };
  }, []);

  // Toggle Red Flag resolution
  const handleToggleResolveRedFlag = (flagId: string) => {
    setResolvedRedFlags(prev =>
      prev.includes(flagId) ? prev.filter(f => f !== flagId) : [...prev, flagId]
    );
  };

  // Initialize live verification QR code on mount
  useEffect(() => {
    const refCode = draftState.verificationCode || `MT-TDR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    createAuditLedgerVerificationRecord({
      docType: '20-Section Mining Tender Safety File (The Red File)',
      reference: refCode,
      enterpriseName: profile.companyName,
      siteId: 'SITE-WIT-01',
      tier: selectedTier
    }).then(rec => {
      setVerificationRecord(rec);
      setLiveQrDataUrl(rec.qrDataUrl);
    }).catch(err => {
      console.warn('Could not generate initial verification record:', err);
    });
  }, []);

  // 1. Real-Time Auto-Save mechanism: Persists on every change to localStorage (key: melotwo_tender_file_draft)
  useEffect(() => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
    }

    autoSaveTimerRef.current = setTimeout(() => {
      const calculatedTotal = calculateDraftTotalAmount(selectedTier, customTierPriceZar, selectedAddOns);
      const updated = saveTenderDraft({
        currentStep,
        regime,
        includeProcurementPack,
        procurementPack,
        sectionReadiness,
        auditCloseOutLog,
        equipmentRegisters,
        selectedTier,
        customTierPriceZar,
        selectedAddOns,
        totalAmountZar: calculatedTotal,
        profile,
        docUploads,
        selectedTrades,
        staff,
        consumables,
        accessBlasting,
        drilling,
        wearSimulation,
        resolvedRedFlags,
        customNotes,
        diagnosticProgress,
        diagnosticScore,
        isPaidUnlocked
      });
      setLastAutoSaveTime(new Date().toLocaleTimeString());
    }, 400);

    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, [
    currentStep,
    regime,
    includeProcurementPack,
    procurementPack,
    sectionReadiness,
    auditCloseOutLog,
    equipmentRegisters,
    selectedTier,
    customTierPriceZar,
    selectedAddOns,
    profile,
    docUploads,
    selectedTrades,
    staff,
    consumables,
    accessBlasting,
    drilling,
    wearSimulation,
    resolvedRedFlags,
    customNotes,
    diagnosticProgress,
    diagnosticScore,
    isPaidUnlocked
  ]);

  // Keep mining-only Step 2 sub-tabs isolated when switching to Construction OHSA
  useEffect(() => {
    if (
      regime === 'construction_ohsa' &&
      (step2SubTab === 'CONSUMABLES' ||
        step2SubTab === 'BLASTING' ||
        step2SubTab === 'DRILLING' ||
        step2SubTab === 'WEAR_PHYSICS')
    ) {
      setStep2SubTab('TRADES');
    }
  }, [regime, step2SubTab]);

  const regimeMeta = REGIME_CONFIG[regime];
  const statutoryPack = STATUTORY_REGIME_PACK[regime];
  const fileRef = `${statutoryPack.fileCodePrefix}-${verificationRecord?.reference || draftState.verificationCode || new Date().getFullYear()}`;
  const gateSummary = buildGateReadinessSummary({
    regime,
    sectionReadiness,
    includeProcurementPack,
    procurementPack,
    auditCloseOutLog
  });
  const statutoryCompleteness = evaluateStatutoryCompleteness({
    regime,
    profile,
    staff,
    sectionReadiness,
    includeProcurementPack,
    procurementPack,
    auditCloseOutLog
  });
  const totalFlaggedItems =
    gateSummary.missingItems.length +
    gateSummary.expiredItems.length +
    gateSummary.expiringItems.length;

  // Recalculate wear simulation physics when parameters change
  const handleRecalculateWear = (
    hours: number, 
    particulatePpm: number, 
    ambientTemp: number, 
    hydrolysis: 'LOW' | 'MEDIUM' | 'HIGH'
  ) => {
    const updatedComponents = calculatePhysicsWear(hours, particulatePpm, ambientTemp, hydrolysis);
    setWearSimulation(prev => ({
      ...prev,
      dutyCyclesHours: hours,
      quartzParticulatePpm: particulatePpm,
      ambientTemperatureC: ambientTemp,
      chemicalHydrolysisStress: hydrolysis,
      monitoredComponents: updatedComponents,
      lastSimulationRun: new Date().toISOString()
    }));
  };

  // Reset draft handler
  const handleResetDraft = () => {
    if (window.confirm('Reset all Tender Safety File inputs to fresh defaults?')) {
      const reset = clearTenderDraft();
      setProfile(reset.profile);
      setDocUploads(reset.docUploads);
      setSelectedTrades(reset.selectedTrades);
      setStaff(reset.staff);
      setConsumables(DEFAULT_CONSUMABLES);
      setAccessBlasting(DEFAULT_ACCESS_BLASTING);
      setDrilling(DEFAULT_DRILLING);
      setWearSimulation(DEFAULT_WEAR_SIMULATION);
      setResolvedRedFlags([]);
      setCustomNotes(reset.customNotes || 'Compiled in strict accordance with SANS 10119 and SACPCMP Guidelines.');
      setDiagnosticProgress(reset.diagnosticProgress || { overallScore: 84, riskTier: 'LOW', recommendedBinderType: 'Standard Trade Safety Dossier' });
      setDiagnosticScore(reset.diagnosticScore || 84);
      setSelectedTier('tier_contractor_pay_per_file');
      setSelectedAddOns([]);
      setCustomTierPriceZar(2500);
      setRegime('construction_ohsa');
      setIncludeProcurementPack(true);
      setProcurementPack(createDefaultProcurementPack(reset.profile.companyName));
      setSectionReadiness(createDefaultSectionReadiness());
      setAuditCloseOutLog(createDefaultAuditCloseOutLog(reset.profile.companyName, reset.profile.projectTenderName));
      setEquipmentRegisters(createDefaultEquipmentRegisters(reset.selectedTrades, 'construction_ohsa'));
      setCurrentStep(1);
    }
  };

  // Toggle Trade selection
  const toggleTrade = (tradeId: string) => {
    setSelectedTrades(prev => 
      prev.includes(tradeId)
        ? (prev.length > 1 ? prev.filter(id => id !== tradeId) : prev)
        : [...prev, tradeId]
    );
  };

  // Simulated upload handler
  const handleSimulatedUpload = (key: string) => {
    setDocUploads(prev => ({
      ...prev,
      [key]: {
        ...prev[key],
        uploaded: true,
        fileName: `${profile.companyName.replace(/[^a-zA-Z0-9]/g, '_')}_${key.toUpperCase()}_Verified.pdf`,
        size: `${Math.floor(Math.random() * 400 + 150)} KB`
      }
    }));
  };

  // Quick autofill primary appointee without cross-regime suffixes
  const handleAutofillSupervisor = () => {
    const cleanLead = profile.fullName.trim();
    if (!cleanLead) return;
    setStaff(prev => ({
      ...prev,
      ceoSupervisorName: cleanLead,
      constructionManagerName: cleanLead,
      riskAssessorName: cleanLead,
      incidentInvestigatorName: cleanLead
    }));
  };

  const selectedTierObj = CONTRACTOR_TIERS.find(t => t.id === selectedTier) || CONTRACTOR_TIERS[0];
  const totalAmountZar = calculateDraftTotalAmount(selectedTier, customTierPriceZar, selectedAddOns);
  const activeTradeObjects = AVAILABLE_TRADES.filter(t => selectedTrades.includes(t.id));
  const totalSwps = activeTradeObjects.reduce((acc, t) => acc + t.swps.length, 0);
  const totalMethodStatements = activeTradeObjects.reduce((acc, t) => acc + t.methodStatements.length, 0);

  // Compile clean, strictly regime-isolated A4 statutory PDF with 20 binder dividers
  const compilePdfDocument = async (): Promise<{ doc: jsPDF; fileName: string; verification: AuditVerificationRecord }> => {
    const refCode = draftState.verificationCode || `MT-SF-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const verification = await createAuditLedgerVerificationRecord({
      docType: statutoryPack.manifestTitle,
      reference: refCode,
      enterpriseName: profile.companyName,
      siteId: regime === 'mining_mhsa' ? 'SITE-MHSA' : 'SITE-OHSA',
      tier: statutoryPack.id
    });
    setVerificationRecord(verification);
    setLiveQrDataUrl(verification.qrDataUrl);

    let activeSection21Decls: Section21Declaration[] = [];
    if (statutoryPack.includeMiningAnnexures) {
      if (typeof localStorage !== 'undefined') {
        try {
          const cached = localStorage.getItem('melotwo_tender_section21_declarations');
          if (cached) activeSection21Decls = JSON.parse(cached);
        } catch {}
      }
      if (!activeSection21Decls || activeSection21Decls.length === 0) {
        activeSection21Decls = INITIAL_SECTION21_DECLARATIONS.filter(d => d.bundledInTenderDossier);
      }
    }

    const { doc, fileName } = buildStatutoryPdfDocument({
      regime,
      profile,
      staff,
      sectionReadiness,
      includeProcurementPack,
      procurementPack,
      auditCloseOutLog,
      equipmentRegisters,
      activeTrades: activeTradeObjects.map(t => ({
        id: t.id,
        name: t.name,
        category: t.category,
        swps: t.swps,
        methodStatements: t.methodStatements
      })),
      completeness: statutoryCompleteness,
      isPaidUnlocked: checkIfTenderPaidUnlocked() && isPaidUnlocked,
      verification,
      customNotes,
      miningOps: statutoryPack.includeMiningAnnexures
        ? {
            consumables,
            accessBlasting,
            drilling,
            section21Declarations: activeSection21Decls
          }
        : undefined
    });

    return { doc, fileName, verification };
  };

  // Generate Official PDF
  const generateTenderSafetyFile = async () => {
    setIsGeneratingPdf(true);
    try {
      const { doc, fileName } = await compilePdfDocument();
      doc.save(fileName);
      setPdfGeneratedSuccess(true);
      if (onSuccess) onSuccess(fileName);
    } catch (err) {
      console.error('Failed to compile statutory PDF:', err);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  // Generate strictly regime-isolated ZIP Dossier
  const generateTenderSafetyZip = async () => {
    setIsGeneratingZip(true);
    try {
      const { doc, fileName: pdfFileName, verification } = await compilePdfDocument();
      const pdfBlob = doc.output('blob');
      const zip = new JSZip();

      // 1. Master Statutory Binder PDF (20 binder dividers + registers)
      zip.file(pdfFileName, pdfBlob);

      // 2. Active Equipment & Plant Inspection Registers CSV + JSON
      const escCsv = (val: string) => `"${(val || '').replace(/"/g, '""')}"`;
      const regHeader = 'Register Category,Statutory Ref,Asset ID,Description,Location,Frequency,Last Inspection,Next Due/Expiry,Responsible Person,Certificate Ref,Status\n';
      const enabledSlots = equipmentRegisters.filter(s => s.enabled);
      const regRows: string[] = [];
      enabledSlots.forEach(slot => {
        const cat = EQUIPMENT_REGISTER_CATALOG.find(c => c.category === slot.category);
        if (!cat) return;
        const ref = getEquipmentCategoryRef(cat, regime);
        slot.items.forEach(item => {
          regRows.push(
            [
              escCsv(cat.title),
              escCsv(ref),
              escCsv(item.assetCode),
              escCsv(item.description),
              escCsv(item.locationOrArea),
              escCsv(INSPECTION_FREQUENCY_LABELS[item.frequency] || item.frequency),
              escCsv(item.lastInspectionDate),
              escCsv(item.nextDueOrExpiryDate),
              escCsv(item.responsiblePerson),
              escCsv(item.certificateRef || ''),
              escCsv(computeEquipmentItemStatus(item))
            ].join(',')
          );
        });
      });
      zip.file('01_Equipment_and_Plant_Registers.csv', regHeader + regRows.join('\n'));
      zip.file(
        '01_Equipment_and_Plant_Registers.json',
        JSON.stringify(
          {
            generatedAt: new Date().toISOString(),
            regime: statutoryPack.id,
            authority: statutoryPack.authorityLabel,
            companyName: profile.companyName,
            registers: enabledSlots
          },
          null,
          2
        )
      );

      // 3. Regime-isolated Statutory Appointment Schedule
      zip.file(
        '02_Statutory_Appointments_Schedule.json',
        JSON.stringify(
          {
            generatedAt: new Date().toISOString(),
            regime: statutoryPack.id,
            statute: statutoryPack.statuteBanner,
            companyName: profile.companyName,
            clientName: profile.clientPrincipalName,
            appointments: statutoryPack.appointments.map(a => ({
              code: a.code,
              roleTitle: a.roleTitle,
              statutoryRef: a.statutoryRef,
              appointeeName: cleanStaffNameForRegime(staff[a.key] as string),
              expiryDate: a.expiryKey ? (staff[a.expiryKey] as string) || '' : undefined
            }))
          },
          null,
          2
        )
      );

      // 4. Section Readiness, Applicability & Evidence Index
      zip.file(
        '03_Section_Readiness_and_Divider_Index.json',
        JSON.stringify(
          {
            generatedAt: new Date().toISOString(),
            regime: statutoryPack.id,
            regulator: statutoryPack.authorityLabel,
            status: statutoryCompleteness.statusBadge,
            includeProcurementPack,
            procurementPack: includeProcurementPack ? procurementPack : [],
            sectionReadiness
          },
          null,
          2
        )
      );

      // 5. Audit & Close-Out Log
      zip.file(
        '04_Audit_and_CloseOut_Log.json',
        JSON.stringify(
          {
            generatedAt: new Date().toISOString(),
            companyName: profile.companyName,
            regime: statutoryPack.id,
            auditCloseOutLog
          },
          null,
          2
        )
      );

      // 6. Gate-Readiness Summary
      zip.file(
        '05_Gate_Readiness_Summary.txt',
        formatGateReadinessTextReport({
          companyName: profile.companyName,
          projectTenderName: profile.projectTenderName,
          regime,
          summary: gateSummary
        })
      );

      // 7. Mining-ONLY statutory annexures (strictly excluded from Construction OHSA)
      if (statutoryPack.includeMiningAnnexures) {
        const csvHeader = 'Component ID,Component Name,Category,Statutory Standard,Running Hours,Wear Percentage,Health Score,Projected Failure Days,Status,Discard Threshold,Compliance Gap Alert\n';
        const csvRows = wearSimulation.monitoredComponents
          .map(c =>
            `"${c.id}","${c.name}","${c.category}","${c.standardRef}",${c.runningHours},${c.wearPercentage}%,${c.healthScore}/100,${c.projectedFailureDays} days,"${c.status}","${c.discardThreshold.replace(/"/g, '""')}","${(c.gapAlert || 'None').replace(/"/g, '""')}"`
          )
          .join('\n');
        zip.file('06_Mining_Equipment_Wear_Schedule.csv', csvHeader + csvRows);
        zip.file(
          '07_Mining_Gas_and_Blasting_Records.json',
          JSON.stringify(
            {
              generatedAt: new Date().toISOString(),
              companyName: profile.companyName,
              consumables,
              accessBlasting,
              drilling
            },
            null,
            2
          )
        );

        let zipSection21Decls: Section21Declaration[] = [];
        if (typeof localStorage !== 'undefined') {
          try {
            const cached = localStorage.getItem('melotwo_tender_section21_declarations');
            if (cached) zipSection21Decls = JSON.parse(cached);
          } catch {}
        }
        if (!zipSection21Decls || zipSection21Decls.length === 0) {
          zipSection21Decls = INITIAL_SECTION21_DECLARATIONS.filter(d => d.bundledInTenderDossier);
        }
        zip.file(
          '08_MHSA_Section_21_OEM_Declarations.json',
          JSON.stringify(
            {
              generatedAt: new Date().toISOString(),
              companyName: profile.companyName,
              declarations: zipSection21Decls
            },
            null,
            2
          )
        );
      }

      // 8. Strictly Regime-Isolated Statutory Index / Manifesto
      const manifestoLines = [
        statutoryPack.manifestTitle,
        '='.repeat(statutoryPack.manifestTitle.length),
        `Document Control Ref: ${fileRef}`,
        `Contractor: ${profile.companyName}`,
        `CIPC Reg No: ${profile.cipcRegNumber}`,
        `COIDA Ref No: ${profile.coidNumber}`,
        `SARS Ref / PIN: ${profile.sarsPin}`,
        `${statutoryPack.clientPartyLabel}: ${profile.clientPrincipalName}`,
        `Contract / Project Ref: ${profile.projectTenderName}`,
        `Regulatory Authority: ${statutoryPack.authorityLabel}`,
        `Verification Status: ${statutoryCompleteness.statusBadge}`,
        `Export Copy Status: ${isPaidUnlocked ? 'OFFICIAL RELEASE' : 'PREVIEW COPY (UNPAID)'}`,
        '',
        'APPLICABLE STATUTORY FRAMEWORK:',
        ...statutoryPack.manifestStatutes.map(s => `- ${s}`),
        '',
        'INCLUDED FILES:',
        `- ${pdfFileName}`,
        '- 01_Equipment_and_Plant_Registers.csv / .json',
        '- 02_Statutory_Appointments_Schedule.json',
        '- 03_Section_Readiness_and_Divider_Index.json',
        '- 04_Audit_and_CloseOut_Log.json',
        '- 05_Gate_Readiness_Summary.txt',
        ...(statutoryPack.includeMiningAnnexures
          ? [
              '- 06_Mining_Equipment_Wear_Schedule.csv',
              '- 07_Mining_Gas_and_Blasting_Records.json',
              '- 08_MHSA_Section_21_OEM_Declarations.json'
            ]
          : []),
        '',
        statutoryPack.auditStandardNote
      ];
      zip.file('00_Statutory_File_Index.txt', manifestoLines.join('\n'));

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const regimeTag = regime === 'mining_mhsa' ? 'MHSA_Mining' : 'OHSA_Construction';
      const zipFileName = `${profile.companyName.replace(/[^a-zA-Z0-9]/g, '_')}_${regimeTag}_Statutory_Safety_File.zip`;

      const downloadUrl = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = zipFileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(downloadUrl);

      setZipGeneratedSuccess(true);
      if (onSuccess) onSuccess(zipFileName);
    } catch (err) {
      console.error('Failed to compile ZIP dossier package:', err);
    } finally {
      setIsGeneratingZip(false);
    }
  };

  // Handle Checkout success from PayPalEFTCheckoutModal
  const handleCheckoutSuccess = (result: any) => {
    // Strictly require a validated payment state (e.g. PayPal completed)
    const isValidPayment = result?.status === 'COMPLETED' || result?.isPaid === true;
    if (!isValidPayment) {
      // Unverified EFT or pending order does NOT bypass payment validation
      setIsPaidUnlocked(false);
      setPaymentValidation(getTenderPaymentValidationStatus());
      return;
    }

    const tierToUnlock = result?.tier || selectedTier;
    const addOnsToUnlock = result?.addOns || selectedAddOns;
    markTenderPaidUnlocked(tierToUnlock, addOnsToUnlock);
    setIsPaidUnlocked(true);
    setPaymentValidation({
      isPaid: true,
      hasActiveProofOfPayment: true,
      status: 'PAID_VERIFIED',
      method: result?.gateway || 'paypal'
    });
    setSelectedTier(tierToUnlock);
    setSelectedAddOns(addOnsToUnlock);
    saveTenderDraft({ 
      isPaidUnlocked: true, 
      selectedTier: tierToUnlock,
      selectedAddOns: addOnsToUnlock,
      customTierPriceZar,
      totalAmountZar: calculateDraftTotalAmount(tierToUnlock, customTierPriceZar, addOnsToUnlock)
    });
    setIsCheckoutModalOpen(false);
    // Trigger unwatermarked PDF download immediately
    generateTenderSafetyFile();
  };

  const containerContent = (
    <div 
      id="tender-file"
      data-modal-name="tender-safety-file-wizard"
      className="bg-slate-900 border-t sm:border border-slate-800 text-slate-100 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-w-5xl w-full mx-auto relative h-[100dvh] sm:h-auto sm:max-h-[92dvh]"
    >
      {/* Top Header Banner with Real-Time Auto-Save Telemetry */}
      <div className="no-print px-4 py-3 sm:px-6 sm:py-3.5 border-b border-slate-800 bg-slate-950/95 shrink-0 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-red-600/15 border border-red-500/40 flex items-center justify-center text-red-400 shrink-0 shadow-sm">
            <FolderCheck className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              <h2 className="text-sm sm:text-base md:text-lg font-bold text-white tracking-tight truncate">
                {regime === 'mining_mhsa' ? 'Mining Safety File Builder (MHSA)' : 'Construction Safety File Builder (OHSA)'}
              </h2>
              <span className="text-[9px] sm:text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-red-600/20 text-red-300 border border-red-500/40 font-mono shrink-0">
                {statutoryPack.fileCodePrefix}
              </span>
              {isPaidUnlocked ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                  <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                  Unlocked / Paid
                </span>
              ) : (
                <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/30">
                  Preview Mode
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 truncate hidden xs:block">
              {statutoryPack.statuteBanner}
            </p>
          </div>
        </div>

        {/* Header Actions: Auto-Save Status, Reset Draft, Close */}
        <div className="flex items-center gap-2 shrink-0">
          
          {/* Real-Time Auto-Save Telemetry Badge */}
          <div 
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-mono bg-slate-900 border border-slate-800 text-slate-300"
            title="Changes automatically saved to localStorage on every change"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Auto-Saved {lastAutoSaveTime}</span>
          </div>

          {/* Reset Draft Button */}
          <button
            type="button"
            onClick={handleResetDraft}
            className="p-1.5 sm:px-2 sm:py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-slate-200 text-xs font-mono transition cursor-pointer flex items-center gap-1"
            title="Reset form to defaults"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Reset</span>
          </button>

          {onClose && (
            <button
              onClick={onClose}
              className="p-1.5 sm:p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
              aria-label="Close Wizard"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Step Navigation Bar */}
      <div className="no-print grid grid-cols-5 border-b border-slate-800/80 bg-slate-950/50 text-[10px] sm:text-xs font-mono shrink-0">
        {[
          { step: 1, label: 'Profile & Tier', short: 'Profile', icon: Building2 },
          { step: 2, label: 'Scope & Registers', short: 'Scope', icon: Activity },
          { step: 3, label: 'Readiness & Docs', short: 'Readiness', icon: ClipboardCheck },
          { step: 4, label: 'Appointees & Log', short: 'Log', icon: Users },
          { step: 5, label: 'Binder & Export', short: 'Export', icon: FileSpreadsheet }
        ].map((item) => {
          const isActive = currentStep === item.step;
          const isDone = currentStep > item.step;
          const Icon = item.icon;
          return (
            <button
              key={item.step}
              type="button"
              onClick={() => setCurrentStep(item.step as 1 | 2 | 3 | 4 | 5)}
              className={`py-2.5 sm:py-3 px-1 sm:px-2 flex items-center justify-center gap-1 sm:gap-1.5 transition-colors border-b-2 cursor-pointer truncate ${
                isActive
                  ? 'border-red-500 text-red-400 bg-red-600/10 font-bold'
                  : isDone
                  ? 'border-emerald-500/80 text-emerald-400 bg-emerald-500/5'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {isDone ? <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-400 shrink-0" /> : <Icon className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />}
              <span className="hidden md:inline truncate">{item.step}. {item.label}</span>
              <span className="hidden xs:inline md:hidden truncate">{item.short}</span>
              <span className="xs:hidden font-bold">#{item.step}</span>
            </button>
          );
        })}
      </div>

      {/* Persistent Regime & Mode Selector */}
      <div className="no-print shrink-0">
        <SafetyFileRegimeSelector
          regime={regime}
          onChange={setRegime}
          readinessPct={gateSummary.readinessPct}
          flaggedCount={totalFlaggedItems}
        />
      </div>

      {/* Wizard Body Content */}
      <div className="p-4 sm:p-6 md:p-8 overflow-y-auto overscroll-contain flex-1 min-h-0 space-y-6">

        {/* ================= STEP 1: Contractor Tier Pricing & Company Profile ================= */}
        {currentStep === 1 && (
          <div className="space-y-6 animate-in fade-in duration-200">
            
            {/* Contractor Tier Pricing Scaffolding */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-slate-800 gap-2">
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-white uppercase tracking-wider font-mono text-red-400">
                    Dynamic Tiered Pricing &amp; License Scope
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Select your compliance tier. All tiers include real-time auto-save and SACPCMP/DMRE audit alignment.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[10px] text-amber-300 font-mono bg-amber-500/10 px-2.5 py-1 rounded border border-amber-500/20">
                    Total: R{totalAmountZar.toLocaleString('en-ZA')}
                  </span>
                </div>
              </div>

              {/* 3 Platform Tiers */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {CONTRACTOR_TIERS.map(tier => {
                  const isSelected = selectedTier === tier.id;
                  return (
                    <div
                      key={tier.id}
                      onClick={() => {
                        setSelectedTier(tier.id);
                        setCustomTierPriceZar(tier.defaultPriceZar);
                      }}
                      className={`p-4 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between relative ${
                        isSelected
                          ? 'bg-slate-950 border-red-500 shadow-xl shadow-red-950/40 ring-1 ring-red-500/50'
                          : 'bg-slate-950/60 border-slate-800 hover:border-slate-700 text-slate-400'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1 mb-2">
                          <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded font-mono ${
                            isSelected ? 'bg-red-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                          }`}>
                            {tier.badge}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">
                            {tier.billingCycle === 'once-off' ? 'Once-off' : tier.billingCycle === 'monthly' ? '/month' : '/year'}
                          </span>
                        </div>
                        <h4 className="text-xs sm:text-sm font-bold text-white mb-1">
                          {tier.name}
                        </h4>
                        <div className="text-lg font-black text-amber-300 font-mono my-1.5 flex items-baseline gap-1">
                          {tier.priceDisplay}
                        </div>
                        <p className="text-[11px] text-slate-300 leading-snug mb-3">
                          {tier.description}
                        </p>
                      </div>

                      <div className="space-y-1.5 pt-2 border-t border-slate-800/80 text-[10px] text-slate-300">
                        {tier.features.slice(0, 4).map((f, i) => (
                          <div key={i} className="flex items-center gap-1.5 truncate">
                            <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                            <span className="truncate">{f}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Dynamic Rate Presets for Active Tier */}
              <div className="p-3 bg-slate-950/80 border border-slate-800 rounded-xl flex flex-wrap items-center justify-between gap-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-300">
                    {selectedTierObj.name} Rate:
                  </span>
                  <span className="font-mono font-bold text-white">
                    R{customTierPriceZar.toLocaleString('en-ZA')}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] text-slate-400 font-mono mr-1">Presets:</span>
                  {selectedTier === 'tier_contractor_pay_per_file' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setCustomTierPriceZar(12025)}
                        className={`px-2.5 py-1 text-[10px] font-mono rounded-lg border transition cursor-pointer ${
                          customTierPriceZar === 12025 ? 'bg-red-600 text-white font-bold border-red-500' : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        $650 USD (R12,025 Full Pilot Pass)
                      </button>
                    </>
                  ) : selectedTier === 'tier_operational_subscription' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setCustomTierPriceZar(25900)}
                        className={`px-2.5 py-1 text-[10px] font-mono rounded-lg border transition cursor-pointer ${
                          customTierPriceZar === 25900 ? 'bg-red-600 text-white font-bold border-red-500' : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        $1,400 USD/mo (R25,900/mo Retainer)
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setCustomTierPriceZar(180000)}
                        className={`px-2.5 py-1 text-[10px] font-mono rounded-lg border transition cursor-pointer ${
                          customTierPriceZar === 180000 ? 'bg-red-600 text-white font-bold border-red-500' : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        R180,000/yr (Single Mine)
                      </button>
                      <button
                        type="button"
                        onClick={() => setCustomTierPriceZar(300000)}
                        className={`px-2.5 py-1 text-[10px] font-mono rounded-lg border transition cursor-pointer ${
                          customTierPriceZar === 300000 ? 'bg-red-600 text-white font-bold border-red-500' : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        R300,000/yr (Multi-Shaft)
                      </button>
                      <button
                        type="button"
                        onClick={() => setCustomTierPriceZar(420000)}
                        className={`px-2.5 py-1 text-[10px] font-mono rounded-lg border transition cursor-pointer ${
                          customTierPriceZar === 420000 ? 'bg-red-600 text-white font-bold border-red-500' : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        R420,000/yr (Enterprise Complex)
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Optional Compliance Add-Ons */}
              <div className="pt-2 space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider font-mono text-slate-300">
                    Optional Tender &amp; Regulatory Add-Ons
                  </h4>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {selectedAddOns.length} Active Add-on{selectedAddOns.length !== 1 ? 's' : ''}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {TENDER_ADDONS.map(addon => {
                    const isChecked = selectedAddOns.includes(addon.id);
                    return (
                      <div
                        key={addon.id}
                        onClick={() => {
                          setSelectedAddOns(prev =>
                            prev.includes(addon.id) ? prev.filter(id => id !== addon.id) : [...prev, addon.id]
                          );
                        }}
                        className={`p-3 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                          isChecked
                            ? 'bg-slate-950 border-emerald-500 ring-1 ring-emerald-500/30'
                            : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
                              {addon.badge}
                            </span>
                            <div className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                              isChecked ? 'bg-emerald-500 border-emerald-400 text-slate-950' : 'border-slate-700 bg-slate-900'
                            }`}>
                              {isChecked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                            </div>
                          </div>
                          <div className="text-xs font-bold text-white mb-0.5 leading-snug">
                            {addon.name}
                          </div>
                          <p className="text-[10px] text-slate-400 leading-snug line-clamp-2">
                            {addon.description}
                          </p>
                        </div>
                        <div className="pt-2 text-right">
                          <span className="text-xs font-bold font-mono text-emerald-400">
                            +R{addon.priceZar.toLocaleString('en-ZA')}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Registered Company Profile Inputs */}
            <div className="space-y-3 pt-2 border-t border-slate-800">
              <h4 className="text-xs font-bold text-white uppercase tracking-wider font-mono text-red-400">
                Registered Company &amp; Statutory Identifiers
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Full Legal Name of Safety Officer / MD *
                  </label>
                  <input
                    type="text"
                    value={profile.fullName}
                    onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
                    placeholder="e.g. David Khumalo"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Company Registered Legal Name *
                  </label>
                  <input
                    type="text"
                    value={profile.companyName}
                    onChange={(e) => setProfile({ ...profile, companyName: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
                    placeholder="e.g. Apex Trade & Civils (Pty) Ltd"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    CIPC Company Registration Number *
                  </label>
                  <input
                    type="text"
                    value={profile.cipcRegNumber}
                    onChange={(e) => setProfile({ ...profile, cipcRegNumber: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-500"
                    placeholder="2021/847291/07"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    COID / WCA Reference Number *
                  </label>
                  <input
                    type="text"
                    value={profile.coidNumber}
                    onChange={(e) => setProfile({ ...profile, coidNumber: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-500"
                    placeholder="990001248573"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    SARS Tax Compliance Status PIN *
                  </label>
                  <input
                    type="text"
                    value={profile.sarsPin}
                    onChange={(e) => setProfile({ ...profile, sarsPin: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-500"
                    placeholder="9482716301"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Principal Client / Mine Site *
                  </label>
                  <input
                    type="text"
                    value={profile.clientPrincipalName}
                    onChange={(e) => setProfile({ ...profile, clientPrincipalName: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
                    placeholder="e.g. Anglo Platinum / Konkola Copper Mines"
                  />
                </div>
              </div>
            </div>

            {/* Document Verification Checkpoints */}
            <div className="space-y-2 pt-2 border-t border-slate-800">
              <span className="text-xs font-bold text-white uppercase tracking-wider font-mono text-red-400">
                Statutory Document Attachments
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {Object.entries(docUploads).map(([key, doc]) => (
                  <div key={key} className="p-3 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between">
                    <div>
                      <div className="text-xs font-semibold text-white">{doc.name}</div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {doc.uploaded ? `${doc.fileName} (${doc.size})` : 'Pending Attachment'}
                      </div>
                    </div>
                    {!doc.uploaded ? (
                      <button
                        type="button"
                        onClick={() => handleSimulatedUpload(key)}
                        className="px-2.5 py-1 text-[10px] font-bold text-red-300 bg-red-950 border border-red-500/40 rounded-lg hover:bg-red-900 cursor-pointer"
                      >
                        Attach
                      </button>
                    ) : (
                      <span className="text-[10px] text-emerald-400 font-mono font-bold bg-emerald-500/10 px-2 py-0.5 rounded">
                        ✓ Verified
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>

          </div>
        )}

        {/* ================= STEP 2: Operations, Consumables, Blasting, Drilling & Wear Modeling ================= */}
        {currentStep === 2 && (
          <div className="space-y-5 animate-in fade-in duration-200">
            
            {/* Sub-tab navigation inside Step 2 (strictly isolated by regime) */}
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-950 rounded-xl border border-slate-800 text-[11px] font-mono">
              <button
                type="button"
                onClick={() => setStep2SubTab('TRADES')}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer font-bold ${
                  step2SubTab === 'TRADES' ? 'bg-red-600 text-white shadow' : 'text-slate-400 hover:text-white'
                }`}
              >
                1. Trade Scopes ({selectedTrades.length})
              </button>
              <button
                type="button"
                onClick={() => setStep2SubTab('EQUIPMENT')}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer font-bold ${
                  step2SubTab === 'EQUIPMENT' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'
                }`}
              >
                2. Plant &amp; Equipment Registers ({equipmentRegisters.filter(r => r.enabled).length})
              </button>
              {regime === 'mining_mhsa' && (
                <>
                  <button
                    type="button"
                    onClick={() => setStep2SubTab('CONSUMABLES')}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer font-bold ${
                      step2SubTab === 'CONSUMABLES' ? 'bg-red-600 text-white shadow' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    3. Gases &amp; Reticulation
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep2SubTab('BLASTING')}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer font-bold ${
                      step2SubTab === 'BLASTING' ? 'bg-red-600 text-white shadow' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    4. Access &amp; Blasting
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep2SubTab('DRILLING')}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer font-bold ${
                      step2SubTab === 'DRILLING' ? 'bg-red-600 text-white shadow' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    5. Drilling Logs
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep2SubTab('WEAR_PHYSICS')}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer font-bold ${
                      step2SubTab === 'WEAR_PHYSICS' ? 'bg-amber-600 text-slate-950 font-black shadow' : 'text-amber-400 hover:text-amber-300'
                    }`}
                  >
                    6. Wear Tracking
                  </button>
                </>
              )}
            </div>

            {/* SUB-TAB 2: OPTIONAL PLANT & EQUIPMENT REGISTER HOOKS */}
            {step2SubTab === 'EQUIPMENT' && (
              <EquipmentRegisterHooks
                regime={regime}
                selectedTrades={selectedTrades}
                equipmentRegisters={equipmentRegisters}
                onChange={setEquipmentRegisters}
              />
            )}

            {/* SUB-TAB 1: TRADES */}
            {step2SubTab === 'TRADES' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                  <div>
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider font-mono text-red-400">
                      Subcontractor Trade Packages &amp; SANS SWPs
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Select all active trades. SANS Safe Work Procedures and HIRA risk matrices are automatically appended.
                    </p>
                  </div>
                  <span className="text-[10px] text-red-300 font-mono bg-red-500/10 px-2 py-0.5 rounded border border-red-500/30">
                    {selectedTrades.length} Active Scopes
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {AVAILABLE_TRADES.map((trade) => {
                    const isSelected = selectedTrades.includes(trade.id);
                    const Icon = trade.icon;
                    return (
                      <div
                        key={trade.id}
                        onClick={() => toggleTrade(trade.id)}
                        className={`p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                          isSelected
                            ? 'bg-slate-950 border-red-500 shadow-md shadow-red-950/40 ring-1 ring-red-500/30'
                            : 'bg-slate-950/50 border-slate-800/80 hover:border-slate-700'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                              <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                                isSelected ? 'bg-red-500/20 text-red-400' : 'bg-slate-800 text-slate-400'
                              }`}>
                                <Icon className="w-4 h-4" />
                              </div>
                              <div>
                                <h5 className="text-xs font-bold text-white">{trade.name}</h5>
                                <span className="text-[10px] text-slate-400 font-mono">{trade.category}</span>
                              </div>
                            </div>
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
                              {trade.riskLevel} Risk
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-300 leading-snug mb-2">
                            {trade.description}
                          </p>
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 pt-2 border-t border-slate-800/80">
                          {trade.swps.length} SANS SWPs • {trade.methodStatements.length} Method Statements
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* SUB-TAB 2: CONSUMABLES & INVISIBLE INFRASTRUCTURE */}
            {step2SubTab === 'CONSUMABLES' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                  <div>
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider font-mono text-red-400">
                      Industrial Consumable &amp; Invisible Infrastructure Tracking
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Track bulk oxygen lines, mine gas supply, nitrogen purging, and hydraulic fluid bunding for supply chain safety.
                    </p>
                  </div>
                  <span className="text-[10px] text-emerald-400 font-mono bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/30">
                    SABS 1499 Verified
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Oxygen System */}
                  <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-cyan-400 flex items-center gap-1.5">
                        <Droplets className="w-3.5 h-3.5" />
                        Subterranean Cryogenic Oxygen Reticulation
                      </span>
                      <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 font-mono">
                        {consumables.oxygenSystem.status}
                      </span>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Supplier &amp; Purity Spec</label>
                      <input
                        type="text"
                        value={consumables.oxygenSystem.supplier}
                        onChange={(e) => setConsumables({
                          ...consumables,
                          oxygenSystem: { ...consumables.oxygenSystem, supplier: e.target.value }
                        })}
                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Manifold Pressure (bar)</label>
                        <input
                          type="number"
                          value={consumables.oxygenSystem.manifoldPressureBar}
                          onChange={(e) => setConsumables({
                            ...consumables,
                            oxygenSystem: { ...consumables.oxygenSystem, manifoldPressureBar: parseFloat(e.target.value) || 0 }
                          })}
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Hydrostatic Test Expiry</label>
                        <input
                          type="date"
                          value={consumables.oxygenSystem.hydrostaticTestExpiry}
                          onChange={(e) => setConsumables({
                            ...consumables,
                            oxygenSystem: { ...consumables.oxygenSystem, hydrostaticTestExpiry: e.target.value }
                          })}
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Nitrogen & Mine Gas Reticulation */}
                  <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                        <Flame className="w-3.5 h-3.5" />
                        Nitrogen Inerting &amp; Gas Dilution
                      </span>
                      <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 font-mono">
                        {consumables.gasInfrastructure.status}
                      </span>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Cylinder Bank Certificate</label>
                      <input
                        type="text"
                        value={consumables.gasInfrastructure.cylinderBankCertNumber}
                        onChange={(e) => setConsumables({
                          ...consumables,
                          gasInfrastructure: { ...consumables.gasInfrastructure, cylinderBankCertNumber: e.target.value }
                        })}
                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Line Pressure (bar)</label>
                        <input
                          type="number"
                          value={consumables.gasInfrastructure.reticulationPressureBar}
                          onChange={(e) => setConsumables({
                            ...consumables,
                            gasInfrastructure: { ...consumables.gasInfrastructure, reticulationPressureBar: parseFloat(e.target.value) || 0 }
                          })}
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Leak Calibration Expiry</label>
                        <input
                          type="date"
                          value={consumables.gasInfrastructure.leakDetectorCalibratedUntil}
                          onChange={(e) => setConsumables({
                            ...consumables,
                            gasInfrastructure: { ...consumables.gasInfrastructure, leakDetectorCalibratedUntil: e.target.value }
                          })}
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Hydraulic Oils & Reagents */}
                  <div className="sm:col-span-2 p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-2.5">
                    <span className="text-xs font-bold text-slate-200">
                      Heavy Hydraulic Oils &amp; Flotation Reagents
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Hydraulic Fluid Grade</label>
                        <input
                          type="text"
                          value={consumables.hydraulicReagents.fluidGrade}
                          onChange={(e) => setConsumables({
                            ...consumables,
                            hydraulicReagents: { ...consumables.hydraulicReagents, fluidGrade: e.target.value }
                          })}
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Spill Kit Monthly Check Date</label>
                        <input
                          type="date"
                          value={consumables.hydraulicReagents.spillKitInspectionDate}
                          onChange={(e) => setConsumables({
                            ...consumables,
                            hydraulicReagents: { ...consumables.hydraulicReagents, spillKitInspectionDate: e.target.value }
                          })}
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Consumable Batch #</label>
                        <input
                          type="text"
                          value={consumables.hydraulicReagents.batchNumber}
                          onChange={(e) => setConsumables({
                            ...consumables,
                            hydraulicReagents: { ...consumables.hydraulicReagents, batchNumber: e.target.value }
                          })}
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SUB-TAB 3: ACCESS & BLASTING CLEARANCE */}
            {step2SubTab === 'BLASTING' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                  <div>
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider font-mono text-red-400">
                      Underground Access Control &amp; Blasting Zone Clearance
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Headcount turnstile verification, safe exclusion radius, and statutory Blasting Master Form MSD-14 clearance.
                    </p>
                  </div>
                  <span className="text-[10px] text-rose-400 font-mono bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/30">
                    MSR 912 Mandatory
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Headcount Accountability */}
                  <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-2.5">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-cyan-400" />
                      Turnstile &amp; Brass Tag Headcount
                    </span>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-2 bg-slate-900 rounded-lg border border-slate-800">
                        <div className="text-[10px] text-slate-400">In-Stope</div>
                        <div className="text-base font-bold text-white font-mono">{accessBlasting.headcount.inStopeCrew}</div>
                      </div>
                      <div className="p-2 bg-slate-900 rounded-lg border border-slate-800">
                        <div className="text-[10px] text-slate-400">In-Transit</div>
                        <div className="text-base font-bold text-white font-mono">{accessBlasting.headcount.shaftTransitCrew}</div>
                      </div>
                      <div className="p-2 bg-slate-900 rounded-lg border border-slate-800">
                        <div className="text-[10px] text-slate-400">Surface</div>
                        <div className="text-base font-bold text-white font-mono">{accessBlasting.headcount.surfaceStandbyCrew}</div>
                      </div>
                    </div>
                    <div className="text-[11px] text-emerald-400 font-mono flex items-center justify-between pt-1">
                      <span>Total Accounted For:</span>
                      <strong className="text-white">{accessBlasting.headcount.inStopeCrew + accessBlasting.headcount.shaftTransitCrew + accessBlasting.headcount.surfaceStandbyCrew} Personnel</strong>
                    </div>
                  </div>

                  {/* Blasting Zone Clearance */}
                  <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-2.5">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
                      Detonation Exposure &amp; Safe Radius
                    </span>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Stope Heading &amp; Sub-Level</label>
                      <input
                        type="text"
                        value={accessBlasting.blastingClearance.stopeHeading}
                        onChange={(e) => setAccessBlasting({
                          ...accessBlasting,
                          blastingClearance: { ...accessBlasting.blastingClearance, stopeHeading: e.target.value }
                        })}
                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Exclusion Radius (m)</label>
                        <input
                          type="number"
                          value={accessBlasting.blastingClearance.exclusionRadiusMeters}
                          onChange={(e) => setAccessBlasting({
                            ...accessBlasting,
                            blastingClearance: { ...accessBlasting.blastingClearance, exclusionRadiusMeters: parseInt(e.target.value, 10) || 0 }
                          })}
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Sentry Guards</label>
                        <input
                          type="number"
                          value={accessBlasting.blastingClearance.sentryGuardsCount}
                          onChange={(e) => setAccessBlasting({
                            ...accessBlasting,
                            blastingClearance: { ...accessBlasting.blastingClearance, sentryGuardsCount: parseInt(e.target.value, 10) || 0 }
                          })}
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Blasting Master Form MSD-14 License</label>
                      <input
                        type="text"
                        value={accessBlasting.blastingClearance.blastingMasterLicense}
                        onChange={(e) => setAccessBlasting({
                          ...accessBlasting,
                          blastingClearance: { ...accessBlasting.blastingClearance, blastingMasterLicense: e.target.value }
                        })}
                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SUB-TAB 4: DRILLING & FLUID TELEMETRY */}
            {step2SubTab === 'DRILLING' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                  <div>
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider font-mono text-red-400">
                      Core Drilling &amp; Fluid Telemetry Operational Logging
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Borehole conditions, fluid return flows, torque, and pump pressure dynamics to correlate geotechnical risks.
                    </p>
                  </div>
                  <span className="text-[10px] text-cyan-400 font-mono bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/30">
                    Live Telemetry Ready
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                  <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl">
                    <label className="block text-[10px] font-semibold text-slate-400 mb-1">Core Rig ID</label>
                    <input
                      type="text"
                      value={drilling.coreRigId}
                      onChange={(e) => setDrilling({ ...drilling, coreRigId: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                    />
                  </div>
                  <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl">
                    <label className="block text-[10px] font-semibold text-slate-400 mb-1">Target Borehole ID</label>
                    <input
                      type="text"
                      value={drilling.targetBoreholeId}
                      onChange={(e) => setDrilling({ ...drilling, targetBoreholeId: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                    />
                  </div>
                  <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl">
                    <label className="block text-[10px] font-semibold text-slate-400 mb-1">Fluid Return Flow (L/min)</label>
                    <input
                      type="number"
                      value={drilling.fluidReturnFlowLpm}
                      onChange={(e) => setDrilling({ ...drilling, fluidReturnFlowLpm: parseFloat(e.target.value) || 0 })}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                    />
                  </div>
                  <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl">
                    <label className="block text-[10px] font-semibold text-slate-400 mb-1">Pump Pressure (bar)</label>
                    <input
                      type="number"
                      value={drilling.pumpPressureBar}
                      onChange={(e) => setDrilling({ ...drilling, pumpPressureBar: parseFloat(e.target.value) || 0 })}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                    />
                  </div>
                  <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl">
                    <label className="block text-[10px] font-semibold text-slate-400 mb-1">Downhole Mud Temp (°C)</label>
                    <input
                      type="number"
                      value={drilling.downholeMudTempC}
                      onChange={(e) => setDrilling({ ...drilling, downholeMudTempC: parseFloat(e.target.value) || 0 })}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                    />
                  </div>
                  <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl">
                    <label className="block text-[10px] font-semibold text-slate-400 mb-1">Drill String Torque (Nm)</label>
                    <input
                      type="number"
                      value={drilling.drillStringTorqueNm}
                      onChange={(e) => setDrilling({ ...drilling, drillStringTorqueNm: parseFloat(e.target.value) || 0 })}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* SUB-TAB 5: AUTOMATED WEAR SIMULATIONS & PHYSICS MODELING */}
            {step2SubTab === 'WEAR_PHYSICS' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                  <div>
                    <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider font-mono">
                      Automated Wear Simulations &amp; Physics Modeling
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Predictive physics modeling for PPE, harnesses, scraper ropes, and drill bits to flag non-compliance prior to failure.
                    </p>
                  </div>
                  <span className="text-[10px] text-amber-300 font-mono bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/30">
                    Predictive CAPA Engine
                  </span>
                </div>

                {/* Physics Simulation Input Controls */}
                <div className="p-4 bg-slate-950 border border-slate-800 rounded-2xl space-y-3">
                  <div className="text-xs font-bold text-white flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Gauge className="w-3.5 h-3.5 text-amber-400" />
                      Dynamic Physics Environment Parameters
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      Real-Time Degradation Calculations
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div>
                      <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                        <span>Duty Cycles / Running Hours</span>
                        <strong className="text-white">{wearSimulation.dutyCyclesHours} hrs</strong>
                      </div>
                      <input
                        type="range"
                        min="100"
                        max="1200"
                        step="50"
                        value={wearSimulation.dutyCyclesHours}
                        onChange={(e) => handleRecalculateWear(
                          parseInt(e.target.value, 10),
                          wearSimulation.quartzParticulatePpm,
                          wearSimulation.ambientTemperatureC,
                          wearSimulation.chemicalHydrolysisStress
                        )}
                        className="w-full accent-amber-500 cursor-pointer"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                        <span>Quartz Dust Density (PPM)</span>
                        <strong className="text-white">{wearSimulation.quartzParticulatePpm} PPM</strong>
                      </div>
                      <input
                        type="range"
                        min="100"
                        max="900"
                        step="50"
                        value={wearSimulation.quartzParticulatePpm}
                        onChange={(e) => handleRecalculateWear(
                          wearSimulation.dutyCyclesHours,
                          parseInt(e.target.value, 10),
                          wearSimulation.ambientTemperatureC,
                          wearSimulation.chemicalHydrolysisStress
                        )}
                        className="w-full accent-amber-500 cursor-pointer"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                        <span>Ambient Thermal Factor</span>
                        <strong className="text-white">{wearSimulation.ambientTemperatureC} °C</strong>
                      </div>
                      <input
                        type="range"
                        min="20"
                        max="55"
                        step="1"
                        value={wearSimulation.ambientTemperatureC}
                        onChange={(e) => handleRecalculateWear(
                          wearSimulation.dutyCyclesHours,
                          wearSimulation.quartzParticulatePpm,
                          parseInt(e.target.value, 10),
                          wearSimulation.chemicalHydrolysisStress
                        )}
                        className="w-full accent-amber-500 cursor-pointer"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">Acid / Hydrolysis Stress</label>
                      <select
                        value={wearSimulation.chemicalHydrolysisStress}
                        onChange={(e) => handleRecalculateWear(
                          wearSimulation.dutyCyclesHours,
                          wearSimulation.quartzParticulatePpm,
                          wearSimulation.ambientTemperatureC,
                          e.target.value as any
                        )}
                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
                      >
                        <option value="LOW">Low (Dry Atmospheric)</option>
                        <option value="MEDIUM">Medium (Acid Mine Drainage)</option>
                        <option value="HIGH">High (Aggressive Leaching pH &lt; 3.0)</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Monitored Components Grid */}
                <div className="space-y-2">
                  <span className="text-xs font-bold text-white uppercase tracking-wider font-mono">
                    Predicted Component Wear Gauges &amp; Statutory Discard Limits
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {wearSimulation.monitoredComponents.map(comp => (
                      <div key={comp.id} className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl space-y-2">
                        <div className="flex items-center justify-between">
                          <div>
                            <span className="text-xs font-bold text-white">{comp.name}</span>
                            <span className="block text-[10px] text-slate-400 font-mono">{comp.standardRef}</span>
                          </div>
                          <span className={`text-[10px] font-bold font-mono px-2 py-0.5 rounded ${
                            comp.status === 'REPLACE_IMMEDIATELY' ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' :
                            comp.status === 'MODERATE_WEAR' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' :
                            'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          }`}>
                            {comp.status === 'REPLACE_IMMEDIATELY' ? 'REPLACE NOW' :
                             comp.status === 'MODERATE_WEAR' ? 'MODERATE WEAR' : 'OPTIMAL'}
                          </span>
                        </div>

                        {/* Progress Bar */}
                        <div className="space-y-1">
                          <div className="flex justify-between text-[10px] font-mono">
                            <span className="text-slate-400">Wear: {comp.wearPercentage}%</span>
                            <span className="text-slate-300">Remaining Life: ~{comp.projectedFailureDays} days</span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                            <div 
                              className={`h-full transition-all duration-300 ${
                                comp.wearPercentage >= 75 ? 'bg-rose-500' :
                                comp.wearPercentage >= 50 ? 'bg-amber-500' : 'bg-emerald-400'
                              }`}
                              style={{ width: `${comp.wearPercentage}%` }}
                            />
                          </div>
                        </div>

                        <div className="text-[10px] text-slate-400 font-mono">
                          Discard Rule: {comp.discardThreshold}
                        </div>

                        {comp.gapAlert && (
                          <div className={`p-2.5 rounded-xl border text-[10px] font-mono flex flex-col sm:flex-row sm:items-start justify-between gap-2 transition ${
                            resolvedRedFlags.includes(comp.id)
                              ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-300'
                              : 'bg-rose-950/40 border-rose-500/30 text-rose-300'
                          }`}>
                            <div className="flex items-start gap-1.5 flex-1">
                              {resolvedRedFlags.includes(comp.id) ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                              ) : (
                                <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                              )}
                              <span>
                                {comp.gapAlert}
                                {resolvedRedFlags.includes(comp.id) && (
                                  <span className="ml-1.5 text-emerald-400 font-bold block sm:inline">• RESOLVED (Mitigation Plan Logged in Draft)</span>
                                )}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleToggleResolveRedFlag(comp.id)}
                              className={`px-2.5 py-1 rounded text-[9px] font-bold uppercase transition shrink-0 cursor-pointer self-start ${
                                resolvedRedFlags.includes(comp.id)
                                  ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 border border-emerald-500/40'
                                  : 'bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 border border-rose-500/40'
                              }`}
                            >
                              {resolvedRedFlags.includes(comp.id) ? 'Resolved ✓' : 'Mark Resolved'}
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

              </div>
            )}

          </div>
        )}

        {/* ================= STEP 3: 20-Section Applicability, Evidence Tracker & Procurement Pack ================= */}
        {currentStep === 3 && (
          <SafetyFileReadinessManager
            regime={regime}
            companyName={profile.companyName}
            projectTenderName={profile.projectTenderName}
            sectionReadiness={sectionReadiness}
            onChangeSectionReadiness={setSectionReadiness}
            includeProcurementPack={includeProcurementPack}
            onToggleProcurementPack={setIncludeProcurementPack}
            procurementPack={procurementPack}
            onChangeProcurementPack={setProcurementPack}
            gateSummary={gateSummary}
          />
        )}

        {/* ================= STEP 4: Statutory Staff Appointments & Audit Close-Out Log ================= */}
        {currentStep === 4 && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-slate-800 gap-2">
              <div>
                <h4 className="text-xs sm:text-sm font-bold text-white uppercase tracking-wider font-mono text-red-400">
                  Step 4: Statutory Appointments &amp; Duty Bearers ({regimeMeta.shortLabel})
                </h4>
                <p className="text-[11px] sm:text-xs text-slate-400">
                  Assign statutory roles under {regimeMeta.primaryStatute}.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAutofillSupervisor}
                className="px-3 py-1.5 text-xs font-bold text-slate-900 bg-amber-400 hover:bg-amber-300 rounded-xl transition flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Autofill Primary Appointee</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {statutoryPack.appointments.map(appt => (
                <React.Fragment key={appt.code}>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      {appt.code} — {appt.roleTitle}
                    </label>
                    <input
                      type="text"
                      value={cleanStaffNameForRegime(staff[appt.key] as string)}
                      onChange={(e) => setStaff({ ...staff, [appt.key]: e.target.value })}
                      placeholder={appt.statutoryRef}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-500"
                    />
                  </div>
                  {appt.expiryKey && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        {appt.code} Certificate Expiry
                      </label>
                      <input
                        type="date"
                        value={(staff[appt.expiryKey] as string) || ''}
                        onChange={(e) => setStaff({ ...staff, [appt.expiryKey as keyof typeof staff]: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-500"
                      />
                    </div>
                  )}
                </React.Fragment>
              ))}
            </div>

            <div className="pt-4 border-t border-slate-800">
              <AuditCloseOutLog
                regime={regime}
                companyName={profile.companyName}
                auditCloseOutLog={auditCloseOutLog}
                onChange={setAuditCloseOutLog}
              />
            </div>
          </div>
        )}

        {/* ================= STEP 5: Live Preview, QR Verification & Checkout Unlocking ================= */}
        {currentStep === 5 && (
          <div className="space-y-6 animate-in fade-in duration-200">
            
            {/* Unlocked / Paid Status Banner (screen-only, never printed) */}
            <div className={`no-print p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              isPaidUnlocked 
                ? 'bg-gradient-to-r from-emerald-950/60 via-slate-900 to-slate-950 border-emerald-500/40 text-emerald-300'
                : paymentValidation.status === 'EFT_PENDING_APPROVAL'
                ? 'bg-gradient-to-r from-amber-950/50 via-slate-900 to-slate-950 border-amber-500/50 text-amber-300'
                : 'bg-gradient-to-r from-red-950/40 via-slate-900 to-slate-950 border-red-500/40 text-rose-300'
            }`}>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {isPaidUnlocked ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  ) : paymentValidation.status === 'EFT_PENDING_APPROVAL' ? (
                    <Clock className="w-5 h-5 text-amber-400" />
                  ) : (
                    <Lock className="w-5 h-5 text-red-400" />
                  )}
                  <span className="text-sm font-bold uppercase tracking-wider font-mono">
                    {isPaidUnlocked 
                      ? '✓ Unlocked & Verified For Official Submission' 
                      : paymentValidation.status === 'EFT_PENDING_APPROVAL'
                      ? `EFT Transfer Pending Admin Approval (Ref: ${paymentValidation.reference || 'MT-EFT'})`
                      : `Selected Package: ${selectedTierObj.name} (Watermarked Preview Active)`}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  {isPaidUnlocked
                    ? 'All watermarks removed. Immediate one-click unwatermarked PDF & ZIP dossier download ready.'
                    : paymentValidation.status === 'EFT_PENDING_APPROVAL'
                    ? 'Your Direct EFT / Wire Transfer order has been registered in the audit queue. Because statutory audit rules require manual review, all document previews and PDF downloads strictly retain the diagonal PREVIEW DRAFT watermark overlay until payment proof is verified by system admin.'
                    : `Complete 20-Section Red File ready. Clean un-watermarked dossier is strictly locked behind a validated payment state (isPaid === true or hasActiveProofOfPayment === true). Upgrade for $${selectedTierObj.priceUsd} USD (R${selectedTierObj.priceZar.toLocaleString('en-ZA')}) via Direct EFT or PayPal to unlock the official submission-ready dossier.`}
                </p>
              </div>

              {!isPaidUnlocked ? (
                <button
                  type="button"
                  onClick={() => setIsCheckoutModalOpen(true)}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs uppercase tracking-wider transition shadow-lg shadow-amber-950/40 flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>{paymentValidation.status === 'EFT_PENDING_APPROVAL' ? 'Check EFT Status / Wire POP' : `Unlock Dossier — $${selectedTierObj.priceUsd} USD`}</span>
                </button>
              ) : (
                <span className="text-xs font-mono font-bold text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-lg border border-emerald-500/30 shrink-0">
                  Official Clean Release
                </span>
              )}
            </div>

            {/* Clean Statutory White-Paper Binder Preview & Print Packet */}
            <div className="p-4 sm:p-5 bg-slate-950/80 border border-slate-800 rounded-2xl space-y-4">
              <StatutoryBinderPreview
                regime={regime}
                fileRef={fileRef}
                profile={profile}
                staff={staff}
                sectionReadiness={sectionReadiness}
                includeProcurementPack={includeProcurementPack}
                procurementPack={procurementPack}
                auditCloseOutLog={auditCloseOutLog}
                equipmentRegisters={equipmentRegisters}
                activeTrades={activeTradeObjects.map(t => ({
                  id: t.id,
                  name: t.name,
                  category: t.category,
                  swps: t.swps,
                  methodStatements: t.methodStatements
                }))}
                completeness={statutoryCompleteness}
                isPaidUnlocked={isPaidUnlocked}
              />

              {/* Export Actions (hidden in print) */}
              <div className="no-print pt-3 border-t border-slate-800 flex flex-col sm:flex-row items-center gap-3">
                <button
                  type="button"
                  onClick={generateTenderSafetyFile}
                  disabled={isGeneratingPdf || isGeneratingZip}
                  className="w-full sm:flex-1 py-3 px-4 bg-gradient-to-r from-red-600 via-rose-600 to-red-700 hover:from-red-500 hover:to-rose-500 text-white font-black text-xs uppercase tracking-wider rounded-xl transition shadow-lg shadow-red-950/60 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isGeneratingPdf ? (
                    <>
                      <Sparkles className="w-4 h-4 animate-spin" />
                      <span>Compiling 20-Divider Statutory PDF...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      <span>{isPaidUnlocked ? 'Download Official Binder (PDF)' : 'Download Preview Draft (PDF)'}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={generateTenderSafetyZip}
                  disabled={isGeneratingZip || isGeneratingPdf}
                  className="w-full sm:flex-1 py-3 px-4 bg-slate-800 hover:bg-slate-700 border border-slate-700 hover:border-slate-600 text-white font-bold text-xs uppercase tracking-wider rounded-xl transition shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isGeneratingZip ? (
                    <>
                      <Sparkles className="w-4 h-4 animate-spin text-amber-400" />
                      <span>Packaging Statutory ZIP...</span>
                    </>
                  ) : (
                    <>
                      <FileArchive className="w-4 h-4 text-amber-400" />
                      <span>{isPaidUnlocked ? 'Download Full File (.ZIP)' : 'Download Preview (.ZIP)'}</span>
                    </>
                  )}
                </button>

                {!isPaidUnlocked && (
                  <button
                    type="button"
                    onClick={() => setIsCheckoutModalOpen(true)}
                    className="w-full sm:w-auto py-3 px-5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs uppercase tracking-wider rounded-xl transition shadow-lg shadow-amber-950/40 flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>Unlock Clean Export (R{totalAmountZar.toLocaleString('en-ZA')})</span>
                  </button>
                )}
              </div>

              {pdfGeneratedSuccess && (
                <div className="no-print p-3 bg-emerald-950/60 border border-emerald-500/40 rounded-xl text-center text-xs text-emerald-300 font-mono">
                  Statutory binder PDF downloaded with 20 section dividers ({statutoryCompleteness.statusBadge}).
                </div>
              )}

              {zipGeneratedSuccess && (
                <div className="no-print p-3 bg-emerald-950/60 border border-emerald-500/40 rounded-xl text-center text-xs text-emerald-300 font-mono">
                  Complete regime-isolated ZIP package downloaded ({statutoryPack.authorityShort}).
                </div>
              )}
            </div>

          </div>
        )}

      </div>

      {/* Footer Navigation Bar */}
      <div className="no-print px-4 py-3 sm:px-6 sm:py-3.5 border-t border-slate-800 bg-slate-950 shrink-0 flex items-center justify-between gap-2 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={() => setCurrentStep(prev => (prev > 1 ? (prev - 1 as any) : prev))}
          disabled={currentStep === 1}
          className="px-3 sm:px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white disabled:opacity-30 flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Previous</span>
        </button>

        <div className="text-[11px] sm:text-xs text-slate-400 font-mono hidden xs:block">
          Step {currentStep} of 5 • {currentStep === 5 ? 'Ready to Export' : `${gateSummary.readinessPct}% Gate Ready`}
        </div>

        {currentStep < 5 ? (
          <button
            type="button"
            onClick={() => setCurrentStep(prev => (prev < 5 ? ((prev + 1) as 1 | 2 | 3 | 4 | 5) : prev))}
            className="px-4 sm:px-5 py-2.5 bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white text-xs font-bold uppercase tracking-wider rounded-xl transition-all shadow-md shadow-red-950/40 border border-red-500/60 flex items-center gap-1.5 cursor-pointer shrink-0 active:scale-95"
          >
            <span>Next Step</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={generateTenderSafetyZip}
              disabled={isGeneratingZip || isGeneratingPdf}
              className="px-3 sm:px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold uppercase tracking-wider rounded-xl transition border border-slate-700 flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
              title="Download Full Dossier Package as ZIP"
            >
              <FileArchive className="w-4 h-4 text-amber-400" />
              <span className="hidden sm:inline">ZIP Dossier</span>
            </button>
            <button
              type="button"
              onClick={generateTenderSafetyFile}
              disabled={isGeneratingPdf || isGeneratingZip}
              className="px-4 sm:px-5 py-2.5 bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white text-xs font-bold uppercase tracking-wider rounded-xl transition-all shadow-md shadow-red-950/40 border border-red-500/60 flex items-center gap-1.5 cursor-pointer shrink-0 active:scale-95 disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>{isPaidUnlocked ? 'Download Official Red File' : 'Download Preview'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Embedded Real PayPal & South African EFT Checkout Modal */}
      <PayPalEFTCheckoutModal
        isOpen={isCheckoutModalOpen}
        onClose={() => {
          setIsCheckoutModalOpen(false);
          const validatedPaid = checkIfTenderPaidUnlocked();
          setIsPaidUnlocked(validatedPaid);
          setPaymentValidation(getTenderPaymentValidationStatus());
          const fresh = loadTenderDraft();
          setSelectedTier(fresh.selectedTier);
          if (fresh.customTierPriceZar) setCustomTierPriceZar(fresh.customTierPriceZar);
          if (fresh.selectedAddOns) setSelectedAddOns(fresh.selectedAddOns);
          if (fresh.resolvedRedFlags) setResolvedRedFlags(fresh.resolvedRedFlags);
          if (fresh.customNotes) setCustomNotes(fresh.customNotes);
          if (fresh.diagnosticProgress) setDiagnosticProgress(fresh.diagnosticProgress);
          if (fresh.diagnosticScore) setDiagnosticScore(fresh.diagnosticScore);
        }}
        itemTitle={`${selectedTierObj.name} (Tender Safety File)`}
        itemDescription={`${selectedTierObj.description} - Formal 20-Section dossier for ${profile.companyName}`}
        amountZar={totalAmountZar}
        selectedTierId={selectedTier}
        onTierChange={(newTier) => setSelectedTier(newTier)}
        selectedAddOns={selectedAddOns}
        onAddOnsChange={(newAddOns) => setSelectedAddOns(newAddOns)}
        enterpriseName={profile.companyName}
        userEmail={profile.contactEmail || 'safety@contractor.co.za'}
        onSuccess={handleCheckoutSuccess}
      />

      {/* Embedded Cryptographic Ledger Online Verification Modal */}
      {showVerificationLedgerModal && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/90 backdrop-blur-md animate-in fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowVerificationLedgerModal(false);
          }}
        >
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto relative shadow-2xl p-4 sm:p-6">
            <button
              onClick={() => setShowVerificationLedgerModal(false)}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <ComplianceProofViewer
              siteId="SITE-WIT-01"
              onBack={() => setShowVerificationLedgerModal(false)}
            />
          </div>
        </div>
      )}

    </div>
  );

  if (isStandalone) {
    return containerContent;
  }

  if (!isOpen) return null;

  return (
    <div 
      id="tender-file-wizard-backdrop"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 md:p-6 bg-slate-950/85 backdrop-blur-md overflow-hidden animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      {containerContent}
    </div>
  );
};

export default TenderFileWizard;
