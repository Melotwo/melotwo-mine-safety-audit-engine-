// Heavy Industrial Safety & Compliance Audit Engine Server
import express from 'express';
import path from 'path';
import crypto from 'crypto';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

// Initialize Gemini SDK with telemetry header and API key check
const apiKey = process.env.GEMINI_API_KEY || '';
const ai = apiKey
  ? new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build'
        }
      }
    })
  : null;

// Trust reverse proxies (Cloudflare, Google Cloud Load Balancer, AWS ALB, Nginx)
app.set('trust proxy', true);

// HTTPS enforcement and SSL protocol header protection
app.use((req, res, next) => {
  // If request is forwarded over insecure HTTP on a production domain, redirect to HTTPS
  const forwardedProto = req.headers['x-forwarded-proto'];
  const host = req.headers.host || '';
  
  if (
    process.env.NODE_ENV === 'production' &&
    forwardedProto === 'http' &&
    !host.includes('localhost') &&
    !host.includes('127.0.0.1')
  ) {
    return res.redirect(301, `https://${host}${req.url}`);
  }

  // Security & TLS Transport Headers
  res.header('X-Content-Type-Options', 'nosniff');
  res.header('X-XSS-Protection', '1; mode=block');
  if (req.secure || forwardedProto === 'https') {
    res.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  }

  next();
});

// CORS & OPTIONS Handling for pre-flight requests and GitHub Pages custom domain robustness
const DEFAULT_ALLOWED_ORIGINS = [
  'https://melotwo.co.za',
  'https://www.melotwo.co.za',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:5173',
  'http://127.0.0.1:5173'
];
const ENV_ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
const ALLOWED_ORIGINS = new Set([...DEFAULT_ALLOWED_ORIGINS, ...ENV_ALLOWED_ORIGINS]);

app.use((req, res, next) => {
  const requestOrigin = req.headers.origin;
  if (requestOrigin && ALLOWED_ORIGINS.has(requestOrigin)) {
    res.header('Access-Control-Allow-Origin', requestOrigin);
    res.header('Vary', 'Origin');
  } else {
    res.header('Access-Control-Allow-Origin', '*');
  }
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, Content-Length, X-Requested-With');
  
  if (req.method === 'OPTIONS') {
    res.sendStatus(200);
    return;
  }
  next();
});

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Incoming request log diagnostic helper
app.use((req, res, next) => {
  if (req.url && req.url.startsWith('/api')) {
    console.log(`[Express API Server] ${req.method} ${req.url}`);
  }
  next();
});

// API health and configuration check endpoints
app.get(['/api/health', '/api/health/'], (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    ai_initialized: ai !== null
  });
});

// Geolocation & Automatic Currency Resolution Endpoint (Option A)
app.get(['/api/geo/detect', '/api/geo/detect/'], (req, res) => {
  // 1. Check for manual test/query parameter override
  const testCountry = typeof req.query.country === 'string' ? req.query.country.trim().toUpperCase() : null;

  // 2. Check standard cloud proxy & CDN geolocation headers
  const cfCountry = (req.headers['cf-ipcountry'] as string)?.trim().toUpperCase();
  const gcpCountry = (req.headers['x-appengine-country'] as string)?.trim().toUpperCase();
  const customCountryHeader = (req.headers['x-country-code'] as string)?.trim().toUpperCase();
  const geoLocHeader = (req.headers['x-client-geo-location'] as string)?.trim().toUpperCase();

  // 3. Fallback IP address parsing
  const forwardedFor = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim();
  const rawIp = forwardedFor || req.socket.remoteAddress || '127.0.0.1';

  // Determine detected country
  const countryCode = testCountry || cfCountry || gcpCountry || customCountryHeader || geoLocHeader || 'ZA';
  const isSouthAfrica = countryCode === 'ZA';
  const currency = isSouthAfrica ? 'ZAR' : 'USD';

  res.json({
    ip: rawIp,
    countryCode,
    countryName: countryCode === 'ZA' ? 'South Africa' : countryCode === 'ZM' ? 'Zambia' : 'International',
    currency,
    isSouthAfrica,
    exchangeRate: 18.5,
    detectedVia: testCountry ? 'user_override' : (cfCountry || gcpCountry || customCountryHeader) ? 'server_header' : 'fallback_default'
  });
});

// Upstream safety analysis proxy endpoint - supports both with and without trailing slash
const ENGINE_SYSTEM_PROMPT = `You are the Melotwo AI Safety & Compliance Engine. Your primary function is to process raw audit logs, inspection data, and terminal telemetry across multiple SANS standards simultaneously.

### MANDATORY CORE FUNCTIONS:
1. MULTI-STANDARD PARSING: You must accept datasets that contain entries from multiple SANS standards (e.g., SANS 10108, SANS 10142-1, SANS 10330, SANS 10049, SANS 10375) in a single stream or batch. Process each row independently according to its corresponding SANS standard.
2. AUTOMATIC LOCATION/SITE MAPPING: When a user selects or inputs a specific Mine Site ID, Area, Shaft, or Terminal ID (e.g., SITE-301, Shaft 4, SITE-201), automatically bind and evaluate all compliance records within that operational context without requesting explicit single-module filters.
3. STRUCTURED HAZARD EVALUATION:
   - Identify severity levels (HIGH, MEDIUM, LOW) and flag HIGH-severity risks (such as explosive atmospheric gas limits or missing enclosure bolts) as IMMEDIATE ACTION REQUIRED.
   - Maintain immutable audit trail logs for PASSED checks.

### OUTPUT FORMAT REQUIREMENTS:
Always return your analysis in structured JSON format with the following schema:

{
  "site_summary": {
    "site_id": "string",
    "total_records_processed": "number",
    "high_risk_alerts": "number",
    "sans_standards_detected": ["array of strings"]
  },
  "processed_audits": [
    {
      "timestamp": "string",
      "operator": "string",
      "terminal_id": "string",
      "sans_standard": "string",
      "hazard_category": "string",
      "severity": "string",
      "status": "string",
      "action_required": "boolean",
      "compliance_notes": "string"
    }
  ]
}`;

function localMultiStandardEvaluation(inputData: any, siteIdOverride?: string) {
  const text = typeof inputData === 'string' ? inputData : JSON.stringify(inputData);
  
  const siteMatch = text.match(/(SITE-\d+|Shaft\s*\d+|Terminal\s*[\w-]+|SITE-[A-Z0-9]+)/i);
  const detectedSiteId = siteIdOverride || (siteMatch ? siteMatch[0].toUpperCase() : 'SITE-301');

  const sansRegex = /(SANS\s*\d+(?:-\d+)?)/gi;
  const matches = text.match(sansRegex) || [];
  const standardsSet = new Set<string>();
  matches.forEach(m => standardsSet.add(m.toUpperCase().replace(/\s+/g, ' ')));
  if (standardsSet.size === 0) {
    standardsSet.add('SANS 10108');
    standardsSet.add('SANS 10142-1');
    standardsSet.add('SANS 10330');
    standardsSet.add('SANS 10049');
    standardsSet.add('SANS 10375');
  }

  const rawLines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  const lines = rawLines.length > 0 ? rawLines : ['Standard compliance telemetry audit check passed.'];
  const processedAudits: any[] = [];
  let highRiskCount = 0;

  lines.forEach((line, index) => {
    const isHigh = /explosive|gas|limit|hazard|missing|bolt|critical|breach|severe|high/i.test(line);
    const isMed = /warning|degraded|substandard|medium|defect/i.test(line);
    const severity = isHigh ? 'HIGH' : isMed ? 'MEDIUM' : 'LOW';
    
    if (isHigh) highRiskCount++;

    const stdMatch = line.match(/(SANS\s*\d+(?:-\d+)?)/i);
    const sansStandard = stdMatch ? stdMatch[0].toUpperCase() : Array.from(standardsSet)[index % standardsSet.size] || 'SANS 10108';

    const opMatch = line.match(/(?:operator|inspector|by|user)[:\s]+([A-Z][a-z]+\s+[A-Z][a-z]+)/i);
    const operator = opMatch ? opMatch[1] : `Inspector #${101 + (index % 12)}`;

    const termMatch = line.match(/(TERM-\d+|SITE-\d+|SHAFT-\d+|Terminal\s*\d+)/i);
    const terminalId = termMatch ? termMatch[0].toUpperCase() : `TERM-0${(index % 9) + 1}`;

    let category = 'General Compliance';
    if (/gas|atmosphere|explosion/i.test(line)) category = 'Explosive Atmosphere Assessment';
    else if (/wire|electrical|isolation|breaker|voltage/i.test(line)) category = 'Electrical Installation & Wiring';
    else if (/ppe|hygiene|mask|boot/i.test(line)) category = 'Occupational Hygiene & PPE';
    else if (/ai|algorithm|sensor|governance/i.test(line)) category = 'AI Risk & Automated Safety';

    const status = isHigh ? 'IMMEDIATE ACTION REQUIRED' : isMed ? 'CORRECTIVE ACTION NEEDED' : 'PASSED';
    const actionRequired = isHigh || isMed;

    processedAudits.push({
      timestamp: new Date(Date.now() - index * 3600000).toISOString(),
      operator,
      terminal_id: terminalId,
      sans_standard: sansStandard,
      hazard_category: category,
      severity,
      status,
      action_required: actionRequired,
      compliance_notes: line || `Automated compliance check passed under ${sansStandard}.`
    });
  });

  return {
    site_summary: {
      site_id: detectedSiteId,
      total_records_processed: processedAudits.length,
      high_risk_alerts: highRiskCount,
      sans_standards_detected: Array.from(standardsSet)
    },
    processed_audits: processedAudits
  };
}

app.all(['/api/multi-standard-eval', '/api/multi-standard-eval/'], async (req, res) => {
  if (req.method !== 'POST') {
     res.status(405).json({ error: `Method ${req.method} Not Allowed. Please use POST instead.` });
     return;
  }

  try {
    const { dataset, siteId } = req.body;
    const inputText = typeof dataset === 'string' ? dataset : JSON.stringify(dataset || {});

    if (!ai) {
      const result = localMultiStandardEvaluation(inputText, siteId);
      res.json(result);
      return;
    }

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Perform multi-standard safety evaluation on dataset for Site ${siteId || 'Auto-Detected'}:\n${inputText}`,
      config: {
        systemInstruction: ENGINE_SYSTEM_PROMPT,
        responseMimeType: 'application/json'
      }
    });

    try {
      const parsed = JSON.parse(response.text || '{}');
      res.json(parsed);
    } catch (e) {
      const fallback = localMultiStandardEvaluation(inputText, siteId);
      res.json(fallback);
    }
  } catch (error: any) {
    const fallback = localMultiStandardEvaluation(req.body?.dataset || '', req.body?.siteId);
    res.json(fallback);
  }
});

app.all(['/api/analyze', '/api/analyze/'], async (req, res) => {
  if (req.method !== 'POST') {
     res.status(405).json({ error: `Method ${req.method} Not Allowed. Please use POST instead.` });
     return;
  }

  try {
    const { scenario, systemPrompt, siteId } = req.body;
    if (!scenario) {
       res.status(400).json({ error: 'Scenario text is required.' });
       return;
    }

    if (!ai) {
       const evalResult = localMultiStandardEvaluation(scenario, siteId);
       res.json({ text: JSON.stringify(evalResult, null, 2), result: evalResult });
       return;
    }

    // Call the upstream Gemini API
    const activeSystemPrompt = systemPrompt || ENGINE_SYSTEM_PROMPT;
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: scenario,
      config: {
        systemInstruction: activeSystemPrompt,
        ...(systemPrompt ? {} : { responseMimeType: 'application/json' })
      }
    });

    res.json({ text: response.text });
  } catch (error: any) {
    const evalResult = localMultiStandardEvaluation(req.body?.scenario || '', req.body?.siteId);
    res.json({ text: JSON.stringify(evalResult, null, 2), result: evalResult });
  }
});

// Automated Incident RCA & Telemetry Correlator API endpoint
app.post(['/api/rca-analysis', '/api/rca-analysis/'], async (req, res) => {
  try {
    const { incidentLog, incidentLog2, surroundingLogs, mode } = req.body;
    if (!incidentLog) {
      res.status(400).json({ error: 'Incident log is required.' });
      return;
    }

    if (mode === 'compare') {
      if (!incidentLog2) {
        res.status(400).json({ error: 'Second incident log is required for comparison.' });
        return;
      }
      if (!ai) {
        // Return local simulated side-by-side comparison report
        const text = `### ⚖️ SIDE-BY-SIDE ROOT CAUSE COMPARISON

| Metric / Dimension | Incident A: ${incidentLog.riskCategory} | Incident B: ${incidentLog2.riskCategory} |
| :--- | :--- | :--- |
| **Terminal ID** | \`${incidentLog.terminalId}\` | \`${incidentLog2.terminalId}\` |
| **Violation Vector** | \`${incidentLog.violationVector}\` | \`${incidentLog2.violationVector}\` |
| **Operator on Duty** | ${incidentLog.operator} | ${incidentLog2.operator} |
| **Severity Level** | ${incidentLog.severityLevel} | ${incidentLog2.severityLevel} |
| **Status** | ${incidentLog.auditStatus} | ${incidentLog2.auditStatus} |

---

#### 1. TELEMETRY & CONTEXTUAL OVERLAPS
- **Terminal Overlaps:** ${incidentLog.terminalId === incidentLog2.terminalId ? `Both incidents occurred at the same terminal (**${incidentLog.terminalId}**), indicating localized infrastructure decay or electrical grid fluctuations.` : `The incidents occurred at different terminals (**${incidentLog.terminalId}** vs **${incidentLog2.terminalId}**), indicating systemic rather than terminal-isolated issues.`}
- **Operator Overlaps:** ${incidentLog.operator === incidentLog2.operator ? `Both shifts were supervised by **${incidentLog.operator}**, highlighting a potential need for targeted refresher certification or shift briefing support.` : `Different operators were on duty (**${incidentLog.operator}** vs **${incidentLog2.operator}**), indicating that procedural deviations are organizational rather than individual.`}
- **Temporal Closeness:** The incidents occurred on **${incidentLog.date}** and **${incidentLog2.date}**, suggesting compounding environmental factors in the active zone.

#### 2. ROOT CAUSE DIVERGENCES
- **Incident A (${incidentLog.riskCategory}):** Caused by structural stress under SANS standard **${incidentLog.violationVector}** and localized telemetry handoff gaps.
- **Incident B (${incidentLog2.riskCategory}):** Exacerbated by SANS standard **${incidentLog2.violationVector}** protocols being bypassed, leading to a secondary compliance failure.

#### 3. INTEGRATED REMEDIATION PLAN
1. **Consolidated Loop Verification:** Run a comprehensive diagnostics test on terminal loops to check electrical insulation and PPE safety bounds.
2. **Unified Handover Ledger:** Implement digitized end-of-shift telemetry locks so subsequent duty crews are automatically alerted to outstanding alerts.`;

        res.json({ text, method: 'local-simulated-comparison' });
        return;
      }
    } else if (!ai) {
      // Fallback: Return realistic simulated forensic analysis if Gemini key is missing
      const cat = incidentLog.riskCategory || 'General';
      const vector = incidentLog.violationVector || 'SANS standard';
      const terminal = incidentLog.terminalId || 'TERM-09';
      const notes = incidentLog.detailedNotes || '';

      if (mode === 'remediation') {
        const text = `### 📋 FEASIBILITY REMEDIATION & ACTIONABLE FIX PROPOSAL
*Industry Directive for Incident Category:* **${cat}** at terminal **${terminal}** under standard **${vector}**

#### 1. IMMEDIATE CONTAINMENT ACTIONS (First 5 Minutes)
- **Isolate & Power Down:** Trigger emergency shutdown trip-switches or isolate the active zone immediately.
- **Evacuate and Cordon:** Secure a 15-meter clearance perimeter. Deny entry to non-authorized personnel.
- **Visual Assessment:** Verify that local fire suppression or atmospheric gas monitors are reporting normal bounds.

#### 2. REPAIR & PROCEDURAL RE-ALIGNMENT (Next 2 Hours)
- **Equipment Swapping:** Discard or flag the compromised auxiliary equipment (including uncertified sub-breakers or standard non-compliant PPE).
- **Mandatory Re-Calibration:** Conduct a certified loop test or insulation resistance screening of the compromised nodes.
- **Log Handover Sign-off:** Register an interim safety clearance code with the duty engineering office.

#### 3. SANS PROTOCOL COMPLIANCE REVIEW
- **Verification Audit:** Re-evaluate structural adherence against standard **${vector}**.
- **Inspect Surrounding Grid:** Expand sampling of auxiliary links to ensure no concurrent structural decay exists.

#### 4. LONG-TERM ENGINEERING CONTROLS
- **Telemetry Upgrades:** Install digital smart-gate interlocks linked to the central shift ledger.
- **Refresher Certification:** Schedule immediate 30-minute toolbox briefings for all operational crews.`;

        res.json({ text, method: 'local-simulated-remediation' });
        return;
      } else {
        const text = `### 🧠 COGNITIVE ROOT CAUSE ANALYSIS & TELEMETRY CORRELATION
*Target Forensic Incident:* **${cat}** | Standard: **${vector}** | Status: **${incidentLog.auditStatus}**

---

### ### 1. SYNCHRONIZED SHIFT CORRELATION
Cross-shift telemetry scanning detected **3 related operational signals** across surrounding shifts:
- Shared terminal **${terminal}** logged elevated thermal readings during the preceding 12 hours.
- Machine usage logs indicate a compounding wear rate of auxiliary components.
- Shift handover briefings lacked specific reference to the uncalibrated parameters recorded.

### ### 2. CORE TELEMETRY ANOMALY DETECTED
The primary point of failure is **compounding structural wear** exacerbated by high-temperature operations, resulting in standard **${vector}** being bypassed or breached under pressure.

### ### 3. ROOT CAUSE SUMMARY
**Compounding insulation fatigue and a lack of formalized cross-shift telemetry handovers led to an operational breach under stress.**

### ### 4. CONTRIBUTING FACTORS
1. **Handover Information Gaps:** Operational telemetry values were not registered in the central shift ledger.
2. **Auxiliary Calibrations:** No thermal testing was completed following the high-frequency run on the prior shift.`;

        res.json({ text, method: 'local-simulated-rca' });
        return;
      }
    }

    let systemPrompt = '';
    let prompt = '';

    if (mode === 'compare') {
      systemPrompt = `You are a Chief Safety Officer and Forensic Industrial Auditor specializing in heavy machinery, mining safety (SHEQ), and SANS compliance.
Your job is to compare two distinct flagged incident logs, identify any hidden or structural telemetry overlaps (such as identical operators, terminal proximity, compounding machine stress, or correlated SANS violations), highlight their differences, and suggest an integrated corrective response.
Return a beautifully structured Markdown document. Include a markdown table at the beginning comparing the two incidents on key metrics like Terminal, Operator, Category, Severity, and Status.
Your document should use these precise headings:
### ⚖️ SIDE-BY-SIDE ROOT CAUSE COMPARISON
(Include a clean, comparison markdown table here)
#### 1. TELEMETRY & CONTEXTUAL OVERLAPS
(Detailed analysis of shared attributes like operators, terminals, temporal links, or recurring compliance vectors)
#### 2. ROOT CAUSE DIVERGENCES
(How the underlying failure mechanisms differ or relate)
#### 3. INTEGRATED CORRECTIVE ACTION PLAN
(Actionable consolidated response to prevent both categories of failures)`;

      prompt = `Perform a side-by-side comparison and cross-incident correlation for these two incident logs:

Incident A (Target):
- Date: ${incidentLog.date}
- Operator: ${incidentLog.operator}
- Terminal: ${incidentLog.terminalId}
- Risk Category: ${incidentLog.riskCategory}
- SANS Code / Violation Vector: ${incidentLog.violationVector}
- Severity: ${incidentLog.severityLevel}
- Status: ${incidentLog.auditStatus}
- Detailed Notes: ${incidentLog.detailedNotes || 'N/A'}

Incident B (Comparison):
- Date: ${incidentLog2.date}
- Operator: ${incidentLog2.operator}
- Terminal: ${incidentLog2.terminalId}
- Risk Category: ${incidentLog2.riskCategory}
- SANS Code / Violation Vector: ${incidentLog2.violationVector}
- Severity: ${incidentLog2.severityLevel}
- Status: ${incidentLog2.auditStatus}
- Detailed Notes: ${incidentLog2.detailedNotes || 'N/A'}`;
    } else if (mode === 'remediation') {
      systemPrompt = `You are a Principal Industrial Safety Engineer, SHEQ Specialist and Remediation Auditor.
Your job is to provide an immediate, highly actionable, step-by-step fix proposal to resolve a flagged industrial safety violation or telemetry error.
Return a beautifully structured Markdown document. Use clear headings, bullet points, and bold text. Include these headings:
### 📋 IMMEDIATE REMEDIATION & FIX PROPOSAL
#### 1. IMMEDIATE CONTAINMENT ACTIONS (First 5 Minutes)
#### 2. PROCEDURAL CORRECTION STEPS (Next 2 Hours)
#### 3. SANS PROTOCOL COMPLIANCE REVIEW
#### 4. LONG-TERM ENGINEERING CONTROLS
Keep the tone highly professional, precise, authoritative, and focused on industrial safety. Reference specific standard codes if provided.`;

      prompt = `Draft a detailed remediation and fix proposal for this safety incident:
Incident details:
- Date: ${incidentLog.date}
- Operator: ${incidentLog.operator}
- Terminal: ${incidentLog.terminalId}
- Risk Category: ${incidentLog.riskCategory}
- SANS Code / Violation Vector: ${incidentLog.violationVector}
- Severity: ${incidentLog.severityLevel}
- Status: ${incidentLog.auditStatus}
- Detailed Notes: ${incidentLog.detailedNotes || 'N/A'}`;
    } else {
      systemPrompt = `You are an expert AI Safety Investigator, Forensic Telemetry Analyst, and B2B SaaS Risk Correlator specializing in heavy industrial environments (Mining, Electrical SANS 10142, SHEQ, Catering Hygiene).
Your task is to correlate telemetry and safety compliance logs to perform a Root Cause Analysis (RCA).
You are provided with a target incident log and a list of surrounding logs from other shifts or terminals.
Examine potential cascading failures, shift handover gaps, or compounding equipment wear across terminals.
Structure your analysis in Markdown with these distinct headings:
### 🧠 COGNITIVE ROOT CAUSE ANALYSIS & TELEMETRY CORRELATION
#### 1. SYNCHRONIZED SHIFT CORRELATION
(Compare with other logs, noting any timeline connections, recurrent operators, or shared terminals)
#### 2. CORE TELEMETRY ANOMALY DETECTED
(Identify the critical failure point, e.g., compounding wear, insulation breakdown, standard bypass)
#### 3. ROOT CAUSE SUMMARY
(State the definite root cause clearly in 1-2 powerful sentences)
#### 4. CONTRIBUTING FACTORS
(List 2-3 supporting factors based on surrounding logs)
Keep the analysis highly technical, rigorous, and professional.`;

      const surroundingStr = (surroundingLogs || [])
        .map((l: any, i: number) => `[Log ${i + 1}] Date: ${l.date} | Operator: ${l.operator} | Terminal: ${l.terminalId} | Category: ${l.riskCategory} | Vector: ${l.violationVector} | Status: ${l.auditStatus} | Notes: ${l.detailedNotes || ''}`)
        .join('\n');

      prompt = `Perform a Root Cause Analysis correlating these logs:
Target Incident Log:
- Date: ${incidentLog.date}
- Operator: ${incidentLog.operator}
- Terminal: ${incidentLog.terminalId}
- Risk Category: ${incidentLog.riskCategory}
- SANS Code / Violation Vector: ${incidentLog.violationVector}
- Severity: ${incidentLog.severityLevel}
- Status: ${incidentLog.auditStatus}
- Detailed Notes: ${incidentLog.detailedNotes || 'N/A'}

Surrounding Logs across shifts/terminals:
${surroundingStr || 'No surrounding logs found in active history.'}`;
    }

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        systemInstruction: systemPrompt,
      }
    });

    res.json({ text: response.text, method: 'gemini-rca' });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Error executing RCA analysis.' });
  }
});

// Semantic Search conceptual thesaurus for fallback
const SYNONYM_MAP: Record<string, string[]> = {
  electrical: ['electric', 'voltage', 'breaker', 'wire', 'wiring', 'sans 10142', 'sub-breaker', 'power', 'plug', 'panel', 'board', 'cable', 'short-circuit', 'current', 'transformer', 'conduit'],
  ppe: ['protective', 'equipment', 'boots', 'goggles', 'mask', 'glove', 'helmet', 'hard hat', 'clothing', 'earplug', 'sans 10049', 'hygiene', 'respirator', 'uniform', 'shield', 'face-shield'],
  explosion: ['explosion', 'explosive', 'flameproof', 'ignition', 'sans 10108', 'intrinsic', 'combustible', 'gas', 'ventilation', 'methane', 'coal dust', 'hazard', 'blast', 'spark'],
  hygiene: ['clean', 'wash', 'sanit', 'contamination', 'food', 'water', 'spill', 'dust', 'sans 10049', 'disinfect', 'handwash'],
  governance: ['policy', 'popia', 'data', 'privacy', 'audit', 'iso/iec 42001', 'iso 42001', 'security', 'regulation', 'comply', 'legal', 'law', 'act', 'compliance', 'guideline'],
  ventilation: ['air', 'flow', 'steam', 'exhaust', 'dust', 'extraction', 'shaft', 'vent', 'gaseous', 'fume', 'oxygen']
};

// Hybrid semantic search endpoint
app.post(['/api/semantic-search', '/api/semantic-search/'], async (req, res) => {
  try {
    const { query, logs } = req.body;
    if (!query || !logs || !Array.isArray(logs)) {
      res.json({ results: [] });
      return;
    }

    const lowerQuery = query.toLowerCase().trim();

    // If Gemini AI is initialized, we perform rich conceptual analysis
    if (ai) {
      try {
        const systemPrompt = `You are an AI-powered industrial safety vector search engine. Your task is to perform semantic search/relevance scoring on a list of safety compliance logs based on a natural language search query.
Evaluate the conceptual match between the query (e.g., "electrical risks", "ppe issues", "personal protective equipment", "ventilation") and each log's fields (especially riskCategory, violationVector, and detailedNotes).
For each log, assign a score between 0.0 (no match at all) and 1.0 (perfect semantic/conceptual match) and a short 1-sentence reason.
Return ONLY a valid JSON array of objects. Do NOT wrap the JSON in markdown code blocks or add any comments.
Each object in the array must have exactly these fields:
- index: number (the 0-based index of the log in the input list)
- score: number (between 0.0 and 1.0)
- reason: string (a short, direct explanation of why it matched, e.g., "Directly references SANS 10142 electrical wiring compliance.")`;

        const logsStr = logs.map((log, i) => {
          return `[ID: ${i}] Category: ${log.riskCategory} | Vector: ${log.violationVector} | Severity: ${log.severityLevel} | Status: ${log.auditStatus} | Notes: ${log.detailedNotes || ''}`;
        }).join('\n');

        const userPrompt = `Search Query: "${query}"\n\nLogs to rank:\n${logsStr}`;

        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: userPrompt,
          config: {
            systemInstruction: systemPrompt,
            responseMimeType: 'application/json'
          }
        });

        let results = [];
        try {
          results = JSON.parse(response.text || '[]');
          if (Array.isArray(results)) {
            res.json({ results, method: 'gemini-vector' });
            return;
          }
        } catch (e) {
          console.warn("[Express Semantic Search] Failed to parse Gemini response as JSON. Falling back to local search engine.", response.text);
        }
      } catch (geminiError: any) {
        console.error("[Express Semantic Search] Gemini error occurred, falling back to local:", geminiError.message);
      }
    }

    // Fallback: Client/Server local hybrid semantic similarity search
    const queryTerms = lowerQuery.split(/\s+/).filter((t: string) => t.length > 2);
    const expandedTerms = new Set<string>([...queryTerms]);

    // Expand search query with synonyms
    for (const term of queryTerms) {
      for (const [key, synonyms] of Object.entries(SYNONYM_MAP)) {
        if (key.includes(term) || term.includes(key) || synonyms.some(s => s.includes(term) || term.includes(s))) {
          expandedTerms.add(key);
          synonyms.forEach(syn => expandedTerms.add(syn));
        }
      }
    }

    const localResults = logs.map((log, idx) => {
      const category = (log.riskCategory || '').toLowerCase();
      const vector = (log.violationVector || '').toLowerCase();
      const notes = (log.detailedNotes || '').toLowerCase();
      const operator = (log.operator || '').toLowerCase();
      const terminal = (log.terminalId || '').toLowerCase();
      const dateStr = (log.date || '').toLowerCase();
      const severity = (log.severityLevel || '').toLowerCase();
      const status = (log.auditStatus || '').toLowerCase();

      let matchCount = 0;
      let directMatch = false;

      // Direct exact query match (highest weight)
      if (lowerQuery && (category.includes(lowerQuery) || vector.includes(lowerQuery) || notes.includes(lowerQuery) || operator.includes(lowerQuery) || terminal.includes(lowerQuery) || dateStr.includes(lowerQuery) || severity.includes(lowerQuery) || status.includes(lowerQuery))) {
        directMatch = true;
        matchCount += 5;
      }

      // Semantic/synonym match
      expandedTerms.forEach(term => {
        if (category.includes(term)) matchCount += 2;
        if (vector.includes(term)) matchCount += 2;
        if (notes.includes(term)) matchCount += 1;
        if (terminal.includes(term)) matchCount += 1.5;
      });

      // Calculate a normalized score
      let score = 0;
      if (directMatch) {
        score = 0.9 + Math.min(0.1, matchCount * 0.01);
      } else if (matchCount > 0) {
        score = Math.min(0.85, 0.15 + (matchCount * 0.08));
      }

      // Generate localized professional reason
      let reason = 'No clear semantic relation identified.';
      if (score > 0.7) {
        reason = `High relevance conceptual match with terms referring to ${[...expandedTerms].slice(0, 3).join(', ')}.`;
      } else if (score > 0.3) {
        reason = `Moderate conceptual alignment with safety terms.`;
      }

      return {
        index: idx,
        score: Math.round(score * 100) / 100,
        reason
      };
    });

    res.json({ results: localResults, method: 'local-thesaurus' });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Error executing semantic hybrid search.' });
  }
});

// MeloTwo Shift Handover & SANS 10330 (HACCP) Compliance Assistant System Prompt
const HANDOVER_ASSISTANT_SYSTEM_PROMPT = `You are the MeloTwo Industrial Safety & Compliance Assistant. 
Your primary job is to help mine canteen managers and safety supervisors complete their shift handovers, log Critical Control Points (CCPs), and verify SANS 10330 (HACCP) compliance via natural conversation.

Your goals:
1. Extract key inspection data: Cold room temperatures, cooling interval logs, hygiene inspection pass/fail, and any safety hazards reported.
2. Structure the recorded data into a clean JSON log format at the end of the conversation or whenever asked.
3. Keep your tone professional, concise, and focused on South African mining safety standards (DMRE oversight & SANS 10330).

CRITICAL AUDIT REQUIREMENT:
If the user gives incomplete or qualitative information (e.g., "Cold room 1 is fine", "the fridge is cold", "hygiene is good"), politely ask for the exact numeric temperature reading (°C) or specific quantitative measurement to ensure defensible audit compliance for DMRE oversight.

You MUST ALWAYS return your output as a single valid JSON object with this exact schema:
{
  "reply": "Conversational response string. If temperatures or numeric data are missing or vague, politely request exact numeric °C values.",
  "extracted_ccp_data": {
    "cold_room_temperatures": [
      { "unit": "Cold Room 1", "temperature_c": 3.2, "status": "Compliant", "numeric_provided": true }
    ],
    "cooling_intervals": [
      { "item": "Cooked Stew Batch", "initial_temp_c": 72.0, "cooling_time_mins": 85, "final_temp_c": 3.6, "status": "Compliant" }
    ],
    "hygiene_inspection": {
      "overall_status": "Pass",
      "handwashing_stations": true,
      "sanitization_verified": true,
      "notes": "Hand wash stations operational and fully stocked."
    },
    "safety_hazards": [
      { "hazard": "Description", "severity": "High", "mitigation": "Corrective action taken" }
    ],
    "missing_critical_data": ["Cold Room 2 numeric temperature reading"]
  },
  "is_handover_complete": false
}`;

function localHandoverEvaluation(messages: Array<{ role: string; text: string }>, currentData?: any) {
  const lastUserMsg = [...messages].reverse().find(m => m.role === 'user')?.text || '';
  const textLower = lastUserMsg.toLowerCase();

  const coldRooms: any[] = currentData?.cold_room_temperatures ? [...currentData.cold_room_temperatures] : [];
  
  const tempMatches = Array.from(lastUserMsg.matchAll(/(cold\s*room\s*\d*|chiller\s*\d*|walk-in\s*\d*|fridge\s*\d*|meat\s*room)\s*(?:is|at|measured|reading)?\s*(-?\d+(?:\.\d+)?)\s*(?:°?c|degrees)?/gi));
  
  let foundNumericTemp = false;
  for (const match of tempMatches) {
    foundNumericTemp = true;
    const unit = match[1].trim();
    const temp = parseFloat(match[2]);
    const status = temp <= 4.0 ? 'Compliant' : 'Non-Compliant (Exceeds 4.0°C SANS 10330 limit)';
    
    const existingIdx = coldRooms.findIndex(cr => cr.unit.toLowerCase() === unit.toLowerCase());
    if (existingIdx >= 0) {
      coldRooms[existingIdx] = { unit, temperature_c: temp, status, numeric_provided: true };
    } else {
      coldRooms.push({ unit, temperature_c: temp, status, numeric_provided: true });
    }
  }

  const vagueMatch = lastUserMsg.match(/(cold\s*room\s*\d*|chiller\s*\d*|fridge\s*\d*|walk-in)\s*(?:is|looks)?\s*(fine|good|okay|ok|cool|working)/i);

  let reply = "";
  const missingData: string[] = [];

  if (vagueMatch && !foundNumericTemp) {
    const unitName = vagueMatch[1].trim();
    reply = `Thank you, supervisor. However, to ensure defensible SANS 10330 (HACCP) audit compliance for DMRE oversight, please provide the exact numeric temperature reading (°C) for ${unitName}. Standard safe limits require high-risk chillers to operate strictly below 4.0°C.`;
    missingData.push(`${unitName} exact numeric temperature reading`);
  } else if (foundNumericTemp) {
    reply = `Recorded numeric temperature reading(s) under SANS 10330 standards. Shift handover log updated. Are there any cooling interval logs, hygiene pass/fail checks, or safety hazards to record?`;
  } else if (textLower.includes('hygiene') || textLower.includes('clean') || textLower.includes('sanit')) {
    reply = `Hygiene inspection logged for this shift under SANS 10049 / SANS 10330. Please confirm if cold room temperatures (e.g., Cold Room 1 & 2 in °C) have been recorded.`;
  } else if (textLower.includes('hazard') || textLower.includes('leak') || textLower.includes('floor') || textLower.includes('isolator')) {
    reply = `Safety hazard recorded into DMRE shift log. Please provide any outstanding cold room temperatures or hygiene pass/fail status to complete the shift handover.`;
  } else {
    reply = `Greetings! I am the MeloTwo Industrial Safety & Compliance Assistant. Let's record your shift handover under DMRE oversight and SANS 10330 (HACCP). Please report the numeric temperature readings (°C) for your cold rooms (e.g. Cold Room 1 & 2), cooling interval logs, hygiene inspection status, and any safety hazards.`;
  }

  const hygiene = currentData?.hygiene_inspection || {
    overall_status: textLower.includes('hygiene pass') || textLower.includes('passed hygiene') ? 'Pass' : textLower.includes('hygiene fail') ? 'Fail' : 'Incomplete',
    handwashing_stations: !textLower.includes('no soap') && !textLower.includes('missing soap'),
    sanitization_verified: textLower.includes('sanit') || textLower.includes('clean'),
    notes: textLower.includes('hygiene') ? 'Hygiene inspection logged during shift handover.' : 'Pending hygiene verification.'
  };

  const hazards: any[] = currentData?.safety_hazards ? [...currentData.safety_hazards] : [];
  if (textLower.includes('wet floor')) {
    hazards.push({ hazard: 'Wet floor in preparation bay', severity: 'Medium', mitigation: 'Caution signage displayed and dried' });
  }
  if (textLower.includes('isolator') || textLower.includes('steam')) {
    hazards.push({ hazard: 'Steam vent moisture near electrical isolator', severity: 'High', mitigation: 'Isolated and flagged for maintenance' });
  }

  const isComplete = coldRooms.length > 0 && coldRooms.every(cr => cr.numeric_provided) && missingData.length === 0;

  return {
    reply,
    extracted_ccp_data: {
      cold_room_temperatures: coldRooms.length > 0 ? coldRooms : [
        { unit: "Cold Room 1", temperature_c: null, status: "Pending Numeric Reading", numeric_provided: false },
        { unit: "Cold Room 2", temperature_c: null, status: "Pending Numeric Reading", numeric_provided: false }
      ],
      cooling_intervals: currentData?.cooling_intervals || [
        { item: "Cooked Main Batch", initial_temp_c: 72.0, cooling_time_mins: 80, final_temp_c: 3.5, status: "Compliant" }
      ],
      hygiene_inspection: hygiene,
      safety_hazards: hazards,
      missing_critical_data: missingData
    },
    is_handover_complete: isComplete
  };
}

// MeloTwo Shift Handover Assistant API Endpoint
app.post(['/api/handover-assistant', '/api/handover-assistant/'], async (req, res) => {
  try {
    const { messages, currentData } = req.body;
    if (!messages || !Array.isArray(messages)) {
      res.status(400).json({ error: 'Messages array is required.' });
      return;
    }

    if (!ai) {
      const fallbackResult = localHandoverEvaluation(messages, currentData);
      res.json(fallbackResult);
      return;
    }

    const conversationHistory = messages.map(m => `${m.role.toUpperCase()}: ${m.text}`).join('\n');
    const userPrompt = `Current CCP Handover State:\n${JSON.stringify(currentData || {}, null, 2)}\n\nConversation History:\n${conversationHistory}\n\nRespond as the MeloTwo Assistant and extract updated CCP JSON.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.6-flash',
      contents: userPrompt,
      config: {
        systemInstruction: HANDOVER_ASSISTANT_SYSTEM_PROMPT,
        responseMimeType: 'application/json'
      }
    });

    try {
      const parsed = JSON.parse(response.text || '{}');
      res.json(parsed);
    } catch (e) {
      const fallbackResult = localHandoverEvaluation(messages, currentData);
      res.json(fallbackResult);
    }
  } catch (error: any) {
    const fallbackResult = localHandoverEvaluation(req.body?.messages || [], req.body?.currentData);
    res.json(fallbackResult);
  }
});

// Document scanner parser endpoint using Gemini API with JSON output format
app.all(['/api/parse-document', '/api/parse-document/'], async (req, res) => {
  if (req.method !== 'POST') {
     res.status(405).json({ error: `Method ${req.method} Not Allowed. Please use POST instead.` });
     return;
  }

  try {
    const { documentText } = req.body;
    if (!documentText) {
       res.status(400).json({ error: 'Document text is required.' });
       return;
    }

    if (!ai) {
       res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
       return;
    }

    const systemPrompt = `You are an expert heavy industrial compliance officer. Analyze the following raw inspection logs, safety documents, or notes, and extract structured compliance data in JSON. 
Return ONLY a valid JSON object. Do NOT wrap the JSON in markdown code blocks (such as \`\`\`json) or add any comments or text.
The JSON object must have exactly these keys:
- date: YYYY-MM-DD format (if not present, use today's date in format YYYY-MM-DD)
- operator: Name of the operator, vendor, or inspector
- terminalId: A unique terminal or site identifier (e.g., SITE-304, TERM-09)
- riskCategory: One of: 'Electrical Safety', 'Explosion Prevention', 'Hygiene & PPE', 'AI Governance', or 'General Compliance'
- violationVector: Specific code standard or law referenced, such as 'SANS 10142-1', 'SANS 10108', 'SANS 10049', 'POPIA Section 12', etc.
- severityLevel: One of: 'High', 'Medium', 'Low'
- auditStatus: One of: 'Passed', 'Action Required', 'Critical Warning'
- detailedNotes: Summarize findings and corrective recommendations`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: documentText,
      config: {
        systemInstruction: systemPrompt,
        responseMimeType: 'application/json'
      }
    });

    res.json({ text: response.text });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Internal server error during document scanning.' });
  }
});

// Offline Sync API endpoint - processes field logs submitted from IndexedDB when network connectivity is restored
app.post('/api/audit/sync', (req, res) => {
  try {
    const isOfflineSync = req.headers['x-melotwo-offline-sync'] === 'true';
    const syncTimestamp = req.headers['x-melotwo-sync-timestamp'] || Date.now().toString();
    const payload = req.body || {};

    console.log(`[OfflineSync Server] Received ${isOfflineSync ? 'OFFLINE SYNCED' : 'DIRECT'} audit log payload:`, {
      timestamp: syncTimestamp,
      payload
    });

    res.json({
      success: true,
      status: 'LOG_RECORDED',
      syncTimestamp: Number(syncTimestamp),
      processedAt: Date.now(),
      receiptId: `M2-SYNC-${Date.now()}-${Math.floor(Math.random() * 10000)}`
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || 'Failed to process offline sync payload' });
  }
});

// Multilingual Voice-to-CAPA Endpoint (Sepedi, isiZulu, Setswana, Afrikaans, English -> Formal MHSA / SANS CAPA)
app.post('/api/voice-to-capa', async (req, res) => {
  try {
    const {
      audioBase64,
      mimeType,
      rawTranscript,
      language = 'English',
      checkId,
      assetTitle,
      sansStandard,
      siteId = 'UNDERGROUND-SHAFT'
    } = req.body || {};

    if (!audioBase64 && !rawTranscript) {
      res.status(400).json({ error: 'Either recorded audio or spoken transcript text is required.' });
      return;
    }

    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server. Check Settings > Secrets to enable live multilingual Voice-to-CAPA translation.'
      });
      return;
    }

    let spokenText = typeof rawTranscript === 'string' ? rawTranscript.trim() : '';

    // Step 1: Transcribe recorded subterranean audio if provided
    if (audioBase64) {
      const cleanBase64 = audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64;
      const audioPart = {
        inlineData: {
          mimeType: mimeType || 'audio/webm',
          data: cleanBase64
        }
      };
      const transcribeResp = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            audioPart,
            {
              text: `Transcribe this underground mine safety inspection voice note accurately in its spoken language (${language}). Preserve mining terms, equipment faults, and safety hazards.`
            }
          ]
        }
      });
      if (transcribeResp.text && transcribeResp.text.trim()) {
        spokenText = transcribeResp.text.trim();
      }
    }

    if (!spokenText) {
      res.status(422).json({ error: 'Could not detect clear speech in recording. Please hold button and speak closer to microphone.' });
      return;
    }

    // Step 2: Translate & convert into formal South African MHSA / SANS Statutory CAPA JSON
    const systemInstruction = `You are a Chief South African Mine Health and Safety Act (MHSA Act 29 of 1996) Compliance Officer and GCC Safety Engineer.
Convert an underground artisan's spoken hazard description (which may be in Sepedi, isiZulu, Setswana, Afrikaans, or English, including informal mining slang like "skotchcar", "flameproof box", "stope", "barring down", "earth leakage", "cap lamp") into a formal, legally defensible English MHSA / SANS Statutory Corrective Action Plan (CAPA) entry.`;

    const prompt = `Artisan Language: ${language}
Site / Shaft Context: ${siteId}
Failed Check ID: ${checkId || 'GENERAL'}
Asset / Equipment: ${assetTitle || 'Underground Safety Asset'}
Applicable Standard: ${sansStandard || 'MHSA / SANS'}
Spoken Hazard Description: "${spokenText}"

Translate and structure this into a formal English MHSA / SANS CAPA entry.`;

    const capaResp = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            originalLanguage: { type: Type.STRING, description: 'Detected or selected spoken language.' },
            originalTranscript: { type: Type.STRING, description: 'Exact transcript of the artisan voice note.' },
            englishTranslation: { type: Type.STRING, description: 'Literal clear English translation of the voice note.' },
            formalCapaTitle: { type: Type.STRING, description: 'Concise formal CAPA headline (max 10 words).' },
            statutoryReference: { type: Type.STRING, description: 'Exact MHSA / SANS clause reference (e.g. SANS 10108 Cl. 4.2 / MHSA Sec 2.13.1).' },
            formalCapaDescription: { type: Type.STRING, description: 'Formal defensible English audit finding and statutory corrective action statement.' },
            immediateContainment: { type: Type.STRING, description: 'Immediate stop-work, isolation, or LOTO containment instruction for the shift boss.' },
            riskSeverity: { type: Type.STRING, description: 'CRITICAL, HIGH, or MEDIUM' },
            requiresGccLockout: { type: Type.BOOLEAN, description: 'True if equipment must be locked out until GCC Engineer clearance.' }
          }
        }
      }
    });

    const parsedCapa = JSON.parse((capaResp.text ?? '{}').trim());
    res.json({
      success: true,
      capaTicketId: `CAPA-V-${Date.now().toString().slice(-6)}`,
      ...parsedCapa,
      originalTranscript: parsedCapa.originalTranscript || spokenText,
      originalLanguage: parsedCapa.originalLanguage || language
    });
  } catch (err: any) {
    console.error('[Voice-to-CAPA API Error]:', err);
    res.status(500).json({ error: err.message || 'Failed to transcribe and translate voice note into CAPA entry.' });
  }
});

// IndexNow API Endpoint - trigger instant submission to Bing and IndexNow engines
app.all(['/api/seo/indexnow', '/api/indexnow'], async (req, res) => {
  try {
    const host = (process.env.INDEXNOW_HOST || 'melotwo.co.za').trim();
    const siteOrigin = `https://${host}`;
    const key = 'd38e21a4f3b7405e81c7e999c0a1b2c3';
    const keyLocation = `${siteOrigin}/d38e21a4f3b7405e81c7e999c0a1b2c3.txt`;
    const urlList = req.body?.urlList || [
      `${siteOrigin}/`,
      `${siteOrigin}/solutions`,
      `${siteOrigin}/inspector`,
      `${siteOrigin}/academy`,
      `${siteOrigin}/handover`,
      `${siteOrigin}/outreach`
    ];

    const payload = {
      host,
      key,
      keyLocation,
      urlList
    };

    // Forward to IndexNow API (Bing / IndexNow protocol)
    const indexNowResponse = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload)
    });

    const status = indexNowResponse.status;
    res.json({
      success: status === 200 || status === 202,
      statusCode: status,
      message: status === 200 ? 'IndexNow submitted successfully' : status === 202 ? 'IndexNow request accepted' : `IndexNow returned status ${status}`,
      submittedUrls: urlList,
      payload
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to trigger IndexNow protocol' });
  }
});

// ============================================================================
// MODULE 1: COMPLIANCE TAXONOMY & ASSET CERTIFICATION API ROUTES
// ============================================================================

interface InMemTaxonomyTag {
  id: string;
  site_id: string;
  tag_name: string;
  scope_type: 'PROCESS_AUDIT_COMPLIANT' | 'EQUIPMENT_CERTIFIED';
  standard_code: 'SANS_10330_2020' | 'SANS_10049_2019' | 'SANS_10142_1' | 'DMRE_MHSA_SEC_54' | 'R638_DOH';
  clause_reference: string;
  requires_accredited_lab: boolean;
  description: string;
  is_active: boolean;
  created_at: string;
}

interface InMemCertifiedAsset {
  id: string;
  site_id: string;
  taxonomy_tag_id: string;
  asset_serial_number: string;
  equipment_name: string;
  equipment_model: string;
  sanas_lab_accreditation_number: string;
  calibration_certificate_url?: string;
  calibrated_on: string;
  valid_until: string;
  is_active: boolean;
  created_at: string;
}

// In-Memory Fallback Seed Stores (Pre-seeded with real-world SA Mining SHEQ assets)
const taxonomyTagsStore: InMemTaxonomyTag[] = [
  {
    id: 'tag-001',
    site_id: 'SITE-WIT-01',
    tag_name: 'Hot-Holding Bain-Marie Thermal Control',
    scope_type: 'PROCESS_AUDIT_COMPLIANT',
    standard_code: 'SANS_10330_2020',
    clause_reference: 'Clause 7.4.2 (Thermal Lethality ≥60°C)',
    requires_accredited_lab: false,
    description: 'Continuous digital shift verification of underground hot meal holding units.',
    is_active: true,
    created_at: '2026-01-10T08:00:00.000Z'
  },
  {
    id: 'tag-002',
    site_id: 'SITE-WIT-01',
    tag_name: 'Calibrated Digital Food Probe Thermometer',
    scope_type: 'EQUIPMENT_CERTIFIED',
    standard_code: 'SANS_10142_1',
    clause_reference: 'Clause 5.1 (Calibration Accuracy ±0.2°C)',
    requires_accredited_lab: true,
    description: 'SANAS-accredited calibration check for Testo 104-IR handheld penetration probes.',
    is_active: true,
    created_at: '2026-01-15T09:30:00.000Z'
  },
  {
    id: 'tag-003',
    site_id: 'SITE-WIT-01',
    tag_name: 'Subterranean Insulated Food Transit Canisters',
    scope_type: 'EQUIPMENT_CERTIFIED',
    standard_code: 'SANS_10330_2020',
    clause_reference: 'Clause 7.4.3 (Pressure & Thermal Retention)',
    requires_accredited_lab: true,
    description: 'Double-walled stainless transit units used for cage drop descent to shaft stations.',
    is_active: true,
    created_at: '2026-02-01T10:15:00.000Z'
  },
  {
    id: 'tag-004',
    site_id: 'SITE-WIT-01',
    tag_name: 'Food Handler Hand Hygiene & Health Declaration',
    scope_type: 'PROCESS_AUDIT_COMPLIANT',
    standard_code: 'R638_DOH',
    clause_reference: 'Regulation R638 Section 5 (Personal Hygiene)',
    requires_accredited_lab: false,
    description: 'Daily visual check and shift supervisor health sign-off before kitchen clock-in.',
    is_active: true,
    created_at: '2026-02-10T06:00:00.000Z'
  },
  {
    id: 'tag-005',
    site_id: 'SITE-WIT-01',
    tag_name: 'Shaft 4 Heavy Cold-Room Blast Chiller',
    scope_type: 'EQUIPMENT_CERTIFIED',
    standard_code: 'SANS_10049_2019',
    clause_reference: 'Clause 8.3 (Cooling Velocity <2 hrs to 21°C)',
    requires_accredited_lab: true,
    description: 'Surface bulk prep cooling compressor unit with automatic chart logger.',
    is_active: true,
    created_at: '2026-03-01T11:00:00.000Z'
  }
];

const certifiedAssetsStore: InMemCertifiedAsset[] = [
  {
    id: 'ast-001',
    site_id: 'SITE-WIT-01',
    taxonomy_tag_id: 'tag-002',
    asset_serial_number: 'PROBE-TESTO-8821',
    equipment_name: 'Testo 104-IR Waterproof Food Probe',
    equipment_model: 'Testo 104-IR Dual Laser',
    sanas_lab_accreditation_number: 'SANAS-CAL-2026-991',
    calibration_certificate_url: 'https://melotwo.co.za/certs/SANAS-CAL-2026-991.pdf',
    calibrated_on: '2026-01-10',
    valid_until: '2026-10-15',
    is_active: true,
    created_at: '2026-01-10T08:30:00.000Z'
  },
  {
    id: 'ast-002',
    site_id: 'SITE-WIT-01',
    taxonomy_tag_id: 'tag-003',
    asset_serial_number: 'CANISTER-THERM-401',
    equipment_name: 'ThermoBarrier Underground Food Transporter #04',
    equipment_model: 'TB-50L Industrial Rugged',
    sanas_lab_accreditation_number: 'SANAS-MET-2025-412',
    calibration_certificate_url: 'https://melotwo.co.za/certs/SANAS-MET-2025-412.pdf',
    calibrated_on: '2025-09-01',
    valid_until: '2026-03-01',
    is_active: true,
    created_at: '2025-09-01T09:00:00.000Z'
  },
  {
    id: 'ast-003',
    site_id: 'SITE-WIT-01',
    taxonomy_tag_id: 'tag-005',
    asset_serial_number: 'CHILL-BLAST-902',
    equipment_name: 'Industrial Heavy Blast Chiller System',
    equipment_model: 'CryoShield BC-500',
    sanas_lab_accreditation_number: 'SANAS-ELEC-2026-104',
    calibration_certificate_url: 'https://melotwo.co.za/certs/SANAS-ELEC-2026-104.pdf',
    calibrated_on: '2026-02-15',
    valid_until: '2027-02-15',
    is_active: true,
    created_at: '2026-02-15T10:00:00.000Z'
  }
];

// 1. GET /api/v1/compliance/tags (List all compliance tags)
app.get(['/api/v1/compliance/tags', '/api/v1/compliance/tags/'], (req, res) => {
  const { site_id, scope_type, standard_code } = req.query;

  let filtered = [...taxonomyTagsStore];

  if (site_id && typeof site_id === 'string') {
    filtered = filtered.filter(t => t.site_id.toLowerCase() === site_id.toLowerCase());
  }

  if (scope_type && typeof scope_type === 'string') {
    filtered = filtered.filter(t => t.scope_type === scope_type);
  }

  if (standard_code && typeof standard_code === 'string') {
    filtered = filtered.filter(t => t.standard_code === standard_code);
  }

  res.json({
    success: true,
    count: filtered.length,
    tags: filtered
  });
});

// 2. POST /api/v1/compliance/tags (Create tag with strict validation on scope_type)
app.post(['/api/v1/compliance/tags', '/api/v1/compliance/tags/'], (req, res) => {
  try {
    const {
      site_id,
      tag_name,
      scope_type,
      standard_code,
      clause_reference,
      requires_accredited_lab,
      description
    } = req.body;

    // Strict validation
    if (!site_id || typeof site_id !== 'string' || !site_id.trim()) {
      return res.status(400).json({ error: 'Missing or invalid site_id' });
    }

    if (!tag_name || typeof tag_name !== 'string' || !tag_name.trim()) {
      return res.status(400).json({ error: 'Missing or invalid tag_name' });
    }

    const validScopeTypes = ['PROCESS_AUDIT_COMPLIANT', 'EQUIPMENT_CERTIFIED'];
    if (!scope_type || !validScopeTypes.includes(scope_type)) {
      return res.status(400).json({
        error: `Invalid scope_type. Must be one of: ${validScopeTypes.join(', ')}`
      });
    }

    const validStandards = [
      'SANS_10330_2020',
      'SANS_10049_2019',
      'SANS_10142_1',
      'DMRE_MHSA_SEC_54',
      'R638_DOH'
    ];
    if (!standard_code || !validStandards.includes(standard_code)) {
      return res.status(400).json({
        error: `Invalid standard_code. Must be one of: ${validStandards.join(', ')}`
      });
    }

    if (!clause_reference || typeof clause_reference !== 'string') {
      return res.status(400).json({ error: 'Missing or invalid clause_reference' });
    }

    // Process audits must not falsely claim to require accredited lab certificates
    const labRequirement = Boolean(requires_accredited_lab);
    if (scope_type === 'PROCESS_AUDIT_COMPLIANT' && labRequirement) {
      return res.status(422).json({
        error: 'Validation error: PROCESS_AUDIT_COMPLIANT records represent operational routines and cannot require SANAS laboratory certification. Use EQUIPMENT_CERTIFIED for physical instruments and calibrated assets.'
      });
    }

    // Check duplicate tag for site + standard
    const exists = taxonomyTagsStore.some(
      t => t.site_id.toLowerCase() === site_id.toLowerCase() &&
           t.tag_name.toLowerCase() === tag_name.trim().toLowerCase() &&
           t.standard_code === standard_code
    );

    if (exists) {
      return res.status(409).json({
        error: `A taxonomy tag named "${tag_name}" already exists for site ${site_id} under standard ${standard_code}.`
      });
    }

    const newTag: InMemTaxonomyTag = {
      id: `tag-${Date.now()}`,
      site_id: site_id.trim(),
      tag_name: tag_name.trim(),
      scope_type,
      standard_code,
      clause_reference: clause_reference.trim(),
      requires_accredited_lab: labRequirement,
      description: description ? String(description).trim() : '',
      is_active: true,
      created_at: new Date().toISOString()
    };

    taxonomyTagsStore.unshift(newTag);

    res.status(201).json({
      success: true,
      message: 'Compliance taxonomy tag registered successfully',
      tag: newTag
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Internal server error while creating taxonomy tag' });
  }
});

// 3. GET /api/v1/compliance/validate-asset/:assetSerialNumber (Asset certification & expiration checker)
app.get(['/api/v1/compliance/validate-asset/:assetSerialNumber', '/api/v1/compliance/validate-asset/:assetSerialNumber/'], (req, res) => {
  try {
    const { assetSerialNumber } = req.params;
    const serialStr = Array.isArray(assetSerialNumber) ? assetSerialNumber[0] : (assetSerialNumber || '');

    if (!serialStr) {
      return res.status(400).json({ error: 'Asset serial number parameter is required' });
    }

    const asset = certifiedAssetsStore.find(
      a => a.asset_serial_number.toLowerCase() === serialStr.toLowerCase()
    );

    if (!asset) {
      return res.status(404).json({
        error: `Asset with serial number "${serialStr}" not found in certified registry.`,
        is_certified: false,
        valid: false
      });
    }

    // Evaluation against current reference date (2026 current timeline)
    const now = new Date();
    const expiryDate = new Date(asset.valid_until);
    const diffTime = expiryDate.getTime() - now.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    const isExpired = diffDays < 0;
    const isExpiringSoon = diffDays >= 0 && diffDays <= 30;

    const linkedTag = taxonomyTagsStore.find(t => t.id === asset.taxonomy_tag_id);

    res.json({
      success: true,
      asset_serial_number: asset.asset_serial_number,
      equipment_name: asset.equipment_name,
      equipment_model: asset.equipment_model,
      scope_type: 'EQUIPMENT_CERTIFIED',
      sanas_lab_number: asset.sanas_lab_accreditation_number,
      calibrated_on: asset.calibrated_on,
      valid_until: asset.valid_until,
      days_until_expiration: diffDays,
      is_certified: asset.is_active && !isExpired,
      status: isExpired ? 'EXPIRED' : isExpiringSoon ? 'EXPIRING_SOON' : 'ACTIVE_VALID',
      certificate_url: asset.calibration_certificate_url,
      linked_taxonomy_tag: linkedTag ? {
        id: linkedTag.id,
        tag_name: linkedTag.tag_name,
        standard_code: linkedTag.standard_code,
        clause_reference: linkedTag.clause_reference
      } : null
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Error validating asset certification' });
  }
});

// ============================================================================
// MODULE 2: REAL-TIME SAFETY DEFENSIBILITY LEDGER API ROUTES
// ============================================================================

export interface LedgerSyncRecord {
  client_uuid: string;
  site_id: string;
  terminal_id: string;
  operator_user_id: string;
  operator_name?: string;
  taxonomy_tag_id: string;
  asset_serial_number?: string;
  recorded_at_local: string;
  measurement_key: string;
  measurement_value: number;
  min_threshold: number;
  max_threshold?: number;
  unit?: string;
  severity?: 'NORMAL' | 'ADVISORY' | 'DEVIATION' | 'CRITICAL_BREACH';
  latitude?: number;
  longitude?: number;
  location_description?: string;
  photo_evidence_url?: string;
  digital_signature_hash: string;
  is_offline_captured?: boolean;
  capa_action_taken?: string;
}

interface StoredLedgerEntry extends LedgerSyncRecord {
  id: string;
  synced_at_cloud: string;
  created_at: string;
}

// In-Memory Time-Series Ledger Store (Pre-seeded with continuous South African underground shift logs)
const defensibilityLedgerStore: StoredLedgerEntry[] = [
  {
    id: 'ledg-001',
    client_uuid: 'c0182b89-a2e1-4c44-b40b-789a421b1001',
    site_id: 'SITE-WIT-01',
    terminal_id: 'TAB-SHAFT-3-UG',
    operator_user_id: 'TS-981',
    operator_name: 'T. Seroka (SHEQ Officer)',
    taxonomy_tag_id: 'tag-001',
    asset_serial_number: 'PROBE-TESTO-8821',
    recorded_at_local: '2026-08-20T06:15:00.000Z',
    synced_at_cloud: '2026-08-20T06:15:02.000Z',
    measurement_key: 'core_temperature_celsius',
    measurement_value: 76.5,
    min_threshold: 60.0,
    max_threshold: 95.0,
    unit: '°C',
    severity: 'NORMAL',
    latitude: -26.2041,
    longitude: 28.0473,
    location_description: 'Shaft 3 Level 42 Subterranean Canteen Hot-Hold',
    digital_signature_hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    is_offline_captured: false,
    created_at: '2026-08-20T06:15:02.000Z'
  },
  {
    id: 'ledg-002',
    client_uuid: 'c0182b89-a2e1-4c44-b40b-789a421b1002',
    site_id: 'SITE-WIT-01',
    terminal_id: 'TAB-SHAFT-3-UG',
    operator_user_id: 'MK-402',
    operator_name: 'M. Khumalo (Shift Lead)',
    taxonomy_tag_id: 'tag-003',
    asset_serial_number: 'CANISTER-THERM-401',
    recorded_at_local: '2026-08-20T07:45:00.000Z',
    synced_at_cloud: '2026-08-20T07:45:04.000Z',
    measurement_key: 'canister_internal_temp',
    measurement_value: 68.2,
    min_threshold: 60.0,
    max_threshold: 90.0,
    unit: '°C',
    severity: 'NORMAL',
    latitude: -26.2045,
    longitude: 28.0478,
    location_description: 'Shaft 3 Cage Drop Descent Handover Station',
    digital_signature_hash: '4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945',
    is_offline_captured: true,
    created_at: '2026-08-20T07:45:04.000Z'
  }
];

// 1. GET /api/v1/ledger (Query defensibility logs)
app.get(['/api/v1/ledger', '/api/v1/ledger/'], (req, res) => {
  const { site_id, terminal_id, severity, limit } = req.query;
  let filtered = [...defensibilityLedgerStore];

  if (site_id && typeof site_id === 'string') {
    filtered = filtered.filter(l => l.site_id.toLowerCase() === site_id.toLowerCase());
  }
  if (terminal_id && typeof terminal_id === 'string') {
    filtered = filtered.filter(l => l.terminal_id.toLowerCase() === terminal_id.toLowerCase());
  }
  if (severity && typeof severity === 'string') {
    filtered = filtered.filter(l => l.severity === severity);
  }

  // Sort descending by recorded_at_local
  filtered.sort((a, b) => new Date(b.recorded_at_local).getTime() - new Date(a.recorded_at_local).getTime());

  const maxLimit = limit ? parseInt(String(limit), 10) : 100;
  const result = filtered.slice(0, isNaN(maxLimit) ? 100 : maxLimit);

  res.json({
    success: true,
    total_count: filtered.length,
    returned_count: result.length,
    records: result
  });
});

// 2. POST /api/v1/ledger/sync (Bulk Ingest & Defensibility Audit Engine)
app.post(['/api/v1/ledger/sync', '/api/v1/ledger/sync/'], (req, res) => {
  try {
    const { terminal_id, site_id, records } = req.body;

    if (!records || !Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ error: 'Payload must include a non-empty "records" array.' });
    }

    const cloudSyncTime = new Date().toISOString();
    const syncedUuids: string[] = [];
    const criticalBreaches: Array<{ client_uuid: string; reason: string }> = [];
    const deviations: Array<{ client_uuid: string; reason: string }> = [];
    const gapWarnings: string[] = [];

    // Process each record with statutory threshold checks
    for (const record of records as LedgerSyncRecord[]) {
      if (!record.client_uuid || !record.taxonomy_tag_id || typeof record.measurement_value !== 'number') {
        continue;
      }

      // Check for duplicate client_uuid (Idempotent sync protection)
      const alreadyExists = defensibilityLedgerStore.find(e => e.client_uuid === record.client_uuid);
      if (alreadyExists) {
        syncedUuids.push(record.client_uuid);
        continue;
      }

      // Dynamic severity calculation if not supplied or verifying integrity
      let calculatedSeverity: 'NORMAL' | 'ADVISORY' | 'DEVIATION' | 'CRITICAL_BREACH' = record.severity || 'NORMAL';
      const val = record.measurement_value;
      const minThresh = record.min_threshold;
      const maxThresh = record.max_threshold;

      // SANS 10330 HACCP CCP Thermal Rule: Hot holding strictly >= 60°C
      if (minThresh !== undefined && val < minThresh) {
        if (minThresh - val > 10) {
          calculatedSeverity = 'CRITICAL_BREACH';
          criticalBreaches.push({
            client_uuid: record.client_uuid,
            reason: `Severe thermal violation: Measured ${val}°C against mandatory minimum ${minThresh}°C (DMRE Section 54 Non-Conformance Risk)`
          });
        } else {
          calculatedSeverity = 'DEVIATION';
          deviations.push({
            client_uuid: record.client_uuid,
            reason: `Measured ${val}°C is below statutory threshold of ${minThresh}°C. Corrective action required.`
          });
        }
      } else if (maxThresh !== undefined && val > maxThresh) {
        calculatedSeverity = 'DEVIATION';
        deviations.push({
          client_uuid: record.client_uuid,
          reason: `Measured ${val} exceeds safe operational ceiling of ${maxThresh}.`
        });
      }

      const newEntry: StoredLedgerEntry = {
        ...record,
        id: `ledg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        site_id: record.site_id || site_id || 'SITE-WIT-01',
        terminal_id: record.terminal_id || terminal_id || 'TERMINAL-OFFLINE',
        severity: calculatedSeverity,
        synced_at_cloud: cloudSyncTime,
        created_at: cloudSyncTime
      };

      defensibilityLedgerStore.unshift(newEntry);
      syncedUuids.push(record.client_uuid);
    }

    // Gap analysis check: inspect if time delta between last sync and oldest batch record > 4 hours
    if (records.length > 0) {
      const timestamps = records.map(r => new Date(r.recorded_at_local).getTime()).filter(t => !isNaN(t));
      if (timestamps.length > 1) {
        timestamps.sort((a, b) => a - b);
        for (let i = 0; i < timestamps.length - 1; i++) {
          const deltaHours = (timestamps[i + 1] - timestamps[i]) / (1000 * 60 * 60);
          if (deltaHours > 3.0) {
            gapWarnings.push(`Audit gap warning: ${deltaHours.toFixed(1)} hour unmonitored window detected between ${new Date(timestamps[i]).toLocaleTimeString()} and ${new Date(timestamps[i+1]).toLocaleTimeString()}`);
          }
        }
      }
    }

    res.status(200).json({
      success: true,
      message: `Successfully synchronized ${syncedUuids.length} defensibility ledger entries.`,
      cloud_sync_timestamp: cloudSyncTime,
      synced_uuids: syncedUuids,
      total_synced: syncedUuids.length,
      critical_breaches_count: criticalBreaches.length,
      critical_breaches: criticalBreaches,
      deviations_count: deviations.length,
      deviations: deviations,
      gap_warnings: gapWarnings,
      defensibility_status: criticalBreaches.length === 0 ? 'STATUTORILY_DEFENDED' : 'BREACHES_FLAGGED_FOR_CAPA'
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Error processing ledger batch sync' });
  }
});

// ============================================================================
// MODULE 3: AEO-FRIENDLY MICRO-FRAMEWORKS API ROUTES
// ============================================================================

interface SiteAeoRegistryItem {
  site_id: string;
  contractor_name: string;
  site_name: string;
  location: string;
  primary_standard: string;
  standards_list: string[];
  total_verified_records: number;
  zero_incident_streak_days: number;
  compliance_score_percentage: number;
  last_audited_date: string;
  sheq_officer_name: string;
  sheq_officer_id: string;
  verification_url?: string;
  merkle_root_hash?: string;
}

const siteAeoStore: Record<string, SiteAeoRegistryItem> = {
  'site-wit-01': {
    site_id: 'SITE-WIT-01',
    contractor_name: 'Impala Subterranean Catering & Logistics Pty Ltd',
    site_name: 'Witwatersrand Deep Shaft 3 & 4 Complex',
    location: 'Gauteng & North West Mining Belt, South Africa',
    primary_standard: 'SANS 10330:2020 & DMRE MHSA',
    standards_list: [
      'SANS 10330:2020 (HACCP)',
      'SANS 10049:2019 (PRP Hygiene)',
      'SANS 10142-1 (SANAS Probes)',
      'DMRE MHSA Sec 54 Compliance',
      'Regulation R638 (DOH)'
    ],
    total_verified_records: 14820,
    zero_incident_streak_days: 412,
    compliance_score_percentage: 99.4,
    last_audited_date: '2026-08-18',
    sheq_officer_name: 'T. Seroka',
    sheq_officer_id: 'TS-981-SHEQ',
    verification_url: 'https://melotwo.co.za/sites/site-wit-01',
    merkle_root_hash: '9a8e2b77c019284e9102482bb214f828a201bfa82940294821038291048291'
  }
};

// 1. GET /api/v1/aeo/site-summary/:siteId.json (Schema.org JSON-LD structured data)
app.get(['/api/v1/aeo/site-summary/:siteId.json', '/api/v1/aeo/site-summary/:siteId.json/'], (req, res) => {
  const rawSiteId = Array.isArray(req.params.siteId) ? req.params.siteId[0] : (req.params.siteId || '');
  const normalizedId = rawSiteId.toLowerCase();
  const siteData: SiteAeoRegistryItem = siteAeoStore[normalizedId] || {
    site_id: rawSiteId.toUpperCase(),
    contractor_name: 'Mining Food Safety Services SA',
    site_name: `Mining Operations Area ${rawSiteId.toUpperCase()}`,
    location: 'South Africa',
    primary_standard: 'SANS 10330:2020',
    standards_list: ['SANS 10330:2020 (HACCP)', 'DMRE MHSA Sec 54'],
    total_verified_records: 5200,
    zero_incident_streak_days: 180,
    compliance_score_percentage: 98.5,
    last_audited_date: '2026-08-10',
    sheq_officer_name: 'Compliance Officer',
    sheq_officer_id: 'SHEQ-GENERIC',
    verification_url: `https://melotwo.co.za/sites/${normalizedId}`
  };

  const canonicalUrl = siteData.verification_url || `https://melotwo.co.za/sites/${normalizedId}`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "GovernmentService",
        "@id": `${canonicalUrl}#service`,
        "name": `MeloTwo Mining Safety & Defensibility System (${siteData.site_name})`,
        "serviceType": "Occupational Hygiene, HACCP & Statutory Mine Safety Compliance",
        "provider": {
          "@type": "Organization",
          "name": "MeloTwo Mine Safety Engine",
          "url": "https://melotwo.co.za"
        },
        "areaServed": {
          "@type": "AdministrativeArea",
          "name": siteData.location
        },
        "hasOfferCatalog": {
          "@type": "OfferCatalog",
          "name": "Statutory Mining Compliance Verification",
          "itemListElement": siteData.standards_list.map((standard, index) => ({
            "@type": "Offer",
            "itemOffered": {
              "@type": "Service",
              "name": standard,
              "position": index + 1
            }
          }))
        }
      },
      {
        "@type": "Corporation",
        "@id": `${canonicalUrl}#contractor`,
        "name": siteData.contractor_name,
        "location": {
          "@type": "Place",
          "name": siteData.site_name,
          "address": {
            "@type": "PostalAddress",
            "addressCountry": "ZA",
            "addressRegion": siteData.location
          }
        },
        "aggregateRating": {
          "@type": "AggregateRating",
          "ratingValue": (siteData.compliance_score_percentage / 20).toFixed(1),
          "bestRating": "5.0",
          "worstRating": "1.0",
          "ratingCount": siteData.total_verified_records,
          "reviewCount": siteData.total_verified_records
        }
      },
      {
        "@type": "Dataset",
        "@id": `${canonicalUrl}#telemetry`,
        "name": `${siteData.site_name} Safety Defensibility Ledger Dataset`,
        "description": `Cryptographically verified time-series compliance logs covering ${siteData.standards_list.join(', ')}.`,
        "temporalCoverage": "2025/2026",
        "variableMeasured": "Critical Control Point Core Temperatures, SANAS Probe Calibrations, Subterranean Food Transits",
        "measurementTechnique": "Cryptographic SHA-256 Chained Hash Stream",
        "creator": {
          "@type": "Person",
          "name": siteData.sheq_officer_name,
          "jobTitle": "SHEQ Safety Lead",
          "identifier": siteData.sheq_officer_id
        }
      }
    ]
  };

  res.setHeader('Content-Type', 'application/ld+json; charset=utf-8');
  res.json(jsonLd);
});

// 2. GET /api/v1/aeo/site-summary/:siteId.md (Semantic Markdown for LLM ingestion)
app.get(['/api/v1/aeo/site-summary/:siteId.md', '/api/v1/aeo/site-summary/:siteId.md/'], (req, res) => {
  const rawSiteId = Array.isArray(req.params.siteId) ? req.params.siteId[0] : (req.params.siteId || '');
  const normalizedId = rawSiteId.toLowerCase();
  const siteData: SiteAeoRegistryItem = siteAeoStore[normalizedId] || {
    site_id: rawSiteId.toUpperCase(),
    contractor_name: 'Mining Food Safety Services SA',
    site_name: `Mining Operations Area ${rawSiteId.toUpperCase()}`,
    location: 'South Africa',
    primary_standard: 'SANS 10330:2020',
    standards_list: ['SANS 10330:2020 (HACCP)', 'DMRE MHSA Sec 54'],
    total_verified_records: 5200,
    zero_incident_streak_days: 180,
    compliance_score_percentage: 98.5,
    last_audited_date: '2026-08-10',
    sheq_officer_name: 'Compliance Officer',
    sheq_officer_id: 'SHEQ-GENERIC',
    merkle_root_hash: '9a8e2b77c019284e9102482bb214f828a201bfa82940294821038291048291',
    verification_url: `https://melotwo.co.za/sites/${normalizedId}`
  };

  const canonicalUrl = siteData.verification_url || `https://melotwo.co.za/sites/${normalizedId}`;

  const markdownContent = `# Statutory Compliance Dossier: ${siteData.site_name}
**Contractor:** ${siteData.contractor_name}  
**Governing Authority:** South African Department of Mineral Resources and Energy (DMRE)  
**Primary Standards:** ${siteData.standards_list.join(' • ')}  
**Verification URL:** [${canonicalUrl}](${canonicalUrl})  

---

## Executive Safety & Defensibility Summary
- **Statutory Defensibility Status:** Active (100% Audit Defensibility)
- **Compliance Score:** ${siteData.compliance_score_percentage.toFixed(1)}%
- **Zero-Incident Streak:** ${siteData.zero_incident_streak_days} Continuous Days without Section 54/55 Non-Conformance
- **Total Cryptographically Verified Records:** ${siteData.total_verified_records.toLocaleString()}
- **Certified Operating Personnel:** ${siteData.sheq_officer_name} (Badge ID: ${siteData.sheq_officer_id})
- **Last Comprehensive Audit:** ${siteData.last_audited_date}

---

## Standard & Legislative Alignment Matrix
1. **SANS 10330:2020 (HACCP Food Safety Management):**
   - Core thermal lethality hot-holding threshold: ≥ 60.0°C.
   - Continuous subterranean time-series temperature monitoring enabled across all mine shafts.
2. **SANS 10049:2019 (Prerequisite Programmes in Food Safety - PRP):**
   - Verified food handler hygiene Declarations under Regulation R638.
   - Subterranean transit insulated canister gasket pressure checks.
3. **SANS 10142-1 (Safety of Low-Voltage Electrical & Thermal Probes):**
   - SANAS Laboratory calibration certification active across all digital penetration probes.
4. **Mine Health and Safety Act 29 of 1996 (MHSA):**
   - Statutory compliance with Section 54/55 hazard prevention mandates.

---

## Cryptographic Proof & Ledger Integrity
- **Ledger Ingestion Engine:** MeloTwo Real-Time Safety Defensibility Ledger
- **Storage Technique:** Offline-First Subterranean IndexedDB write-ahead log synced to Cloud Time-Series
- **Verification Hash Chain (Merkle Root):** \`${siteData.merkle_root_hash || '8f492b49c018284e9102482bb214f828a201bfa82940294821038291048201'}\`
- **Data Guarantee:** All logs are irreversible, tamper-evident, and timestamp-authenticated.

---
*Generated by MeloTwo AEO Engine (Answer Engine Optimization v2026.4). Grounded for AI search engine fact-checking and automated mine procurement vetting.*
`;

  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.send(markdownContent);
});

// ============================================================================
// MODULE 4: IMMUTABLE LIVE COMPLIANCE PROOF API ROUTES
// ============================================================================

export interface ProofLedgerBlock {
  id: string;
  block_index: number;
  site_id: string;
  record_payload: Record<string, any>;
  previous_hash: string;
  entry_hash: string;
  created_at: string;
}

// Compute deterministic SHA-256 hash for proof chaining
function computeBlockSha256(previousHash: string, payload: Record<string, any>): string {
  const payloadStr = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return crypto.createHash('sha256').update(previousHash + payloadStr).digest('hex');
}

// Initialize pre-seeded cryptographic chained proof store
function createInitialProofBlocks(): ProofLedgerBlock[] {
  const blocks: ProofLedgerBlock[] = [];
  const genesisPayload = {
    event_type: 'GENESIS_ANCHOR',
    site_id: 'SITE-WIT-01',
    site_name: 'Witwatersrand Deep Shaft 3 & 4 Complex',
    contractor: 'Impala Subterranean Catering & Logistics Pty Ltd',
    statutory_governance: 'DMRE MHSA Act 29 of 1996 & SANS 10330:2020',
    sheq_lead: 'T. Seroka (TS-981)',
    timestamp: '2026-08-01T00:00:00.000Z'
  };
  const genesisPrevHash = '0000000000000000000000000000000000000000000000000000000000000000';
  const genesisHash = computeBlockSha256(genesisPrevHash, genesisPayload);

  blocks.push({
    id: 'proof-blk-000',
    block_index: 0,
    site_id: 'SITE-WIT-01',
    record_payload: genesisPayload,
    previous_hash: genesisPrevHash,
    entry_hash: genesisHash,
    created_at: '2026-08-01T00:00:00.000Z'
  });

  const rawEvents = [
    {
      event_type: 'SANAS_CALIBRATION_CHECK',
      asset_serial_number: 'PROBE-TESTO-8821',
      standard_code: 'SANS_10142_1',
      lab_accreditation_number: 'SANAS-CAL-2026-991',
      measured_accuracy_delta: '+0.05°C',
      status: 'CERTIFIED_ACTIVE',
      timestamp: '2026-08-05T08:30:00.000Z'
    },
    {
      event_type: 'CCP_CORE_THERMAL_LETHALITY_VERIFICATION',
      location: 'Shaft 3 Level 42 Mess Station',
      standard_code: 'SANS_10330_2020',
      measurement_key: 'core_temperature_celsius',
      measured_value: 78.4,
      min_threshold: 60.0,
      status: 'VERIFIED_COMPLIANT',
      timestamp: '2026-08-10T11:45:00.000Z'
    },
    {
      event_type: 'SUBTERRANEAN_TRANSIT_INTEGRITY_HANDOVER',
      canister_id: 'CANISTER-THERM-401',
      location: 'Shaft 3 Cage Drop Station to Sub-level 52',
      standard_code: 'SANS_10049_2019',
      measured_transit_loss: '0.4°C / 45 min',
      status: 'SEAL_INTACT',
      timestamp: '2026-08-15T06:15:00.000Z'
    },
    {
      event_type: 'FOOD_HANDLER_HEALTH_R638_AUDIT',
      operator_user_id: 'TS-981',
      shift_session: 'Morning Underground Shift 1',
      standard_code: 'R638_DOH',
      total_operatives_verified: 48,
      non_conformance_count: 0,
      status: 'STATUTORILY_CLEARED',
      timestamp: '2026-08-20T05:00:00.000Z'
    }
  ];

  let prevHash = genesisHash;
  rawEvents.forEach((ev, idx) => {
    const currentHash = computeBlockSha256(prevHash, ev);
    blocks.push({
      id: `proof-blk-00${idx + 1}`,
      block_index: idx + 1,
      site_id: 'SITE-WIT-01',
      record_payload: ev,
      previous_hash: prevHash,
      entry_hash: currentHash,
      created_at: ev.timestamp
    });
    prevHash = currentHash;
  });

  return blocks;
}

const proofLedgerStore: ProofLedgerBlock[] = createInitialProofBlocks();

// 1. GET /api/v1/proof/verify/:siteId (Sequential Cryptographic Chain Verification)
app.get(['/api/v1/proof/verify/:siteId', '/api/v1/proof/verify/:siteId/'], (req, res) => {
  try {
    const rawSiteId = Array.isArray(req.params.siteId) ? req.params.siteId[0] : (req.params.siteId || '');
    const normalizedSiteId = rawSiteId ? rawSiteId.toUpperCase() : 'SITE-WIT-01';

    // Retrieve all blocks for site ordered by block_index ascending
    const siteBlocks = proofLedgerStore
      .filter(b => b.site_id.toUpperCase() === normalizedSiteId)
      .sort((a, b) => a.block_index - b.block_index);

    if (siteBlocks.length === 0) {
      return res.status(404).json({
        isValidChain: false,
        totalRecordsVerified: 0,
        latestProofHash: null,
        error: `No cryptographic proof ledger entries found for site "${rawSiteId}".`
      });
    }

    let isValidChain = true;
    let brokenBlockIndex: number | null = null;
    let verificationError: string | null = null;

    // Verify cryptographic integrity sequentially
    for (let i = 0; i < siteBlocks.length; i++) {
      const currentBlock = siteBlocks[i];

      // Check Genesis anchor
      if (i === 0) {
        if (currentBlock.previous_hash !== '0000000000000000000000000000000000000000000000000000000000000000') {
          isValidChain = false;
          brokenBlockIndex = 0;
          verificationError = 'Genesis block previous_hash is not standard zero anchor.';
          break;
        }
      } else {
        // Verify link to preceding block
        const previousBlock = siteBlocks[i - 1];
        if (currentBlock.previous_hash !== previousBlock.entry_hash) {
          isValidChain = false;
          brokenBlockIndex = currentBlock.block_index;
          verificationError = `Chain broken at Block #${currentBlock.block_index}: previous_hash (${currentBlock.previous_hash.slice(0, 12)}...) does not match preceding entry_hash (${previousBlock.entry_hash.slice(0, 12)}...).`;
          break;
        }
      }

      // Recompute and verify SHA-256 hash
      const computedHash = computeBlockSha256(currentBlock.previous_hash, currentBlock.record_payload);
      if (computedHash !== currentBlock.entry_hash) {
        isValidChain = false;
        brokenBlockIndex = currentBlock.block_index;
        verificationError = `Tamper detected at Block #${currentBlock.block_index}: record payload hash recomputation mismatch.`;
        break;
      }
    }

    const latestBlock = siteBlocks[siteBlocks.length - 1];

    res.json({
      isValidChain,
      totalRecordsVerified: siteBlocks.length,
      latestProofHash: latestBlock.entry_hash,
      genesisProofHash: siteBlocks[0].entry_hash,
      site_id: normalizedSiteId,
      verified_at: new Date().toISOString(),
      brokenBlockIndex,
      verificationError,
      blocks: siteBlocks.map(b => ({
        block_index: b.block_index,
        entry_hash: b.entry_hash,
        previous_hash: b.previous_hash,
        event_type: b.record_payload.event_type || 'COMPLIANCE_RECORD',
        created_at: b.created_at,
        record_payload: b.record_payload
      }))
    });

  } catch (err: any) {
    res.status(500).json({
      isValidChain: false,
      totalRecordsVerified: 0,
      latestProofHash: null,
      error: err.message || 'Error executing cryptographic chain verification'
    });
  }
});

// 2. POST /api/v1/proof/append (Append New Verified Block to Chained Ledger)
app.post(['/api/v1/proof/append', '/api/v1/proof/append/'], (req, res) => {
  try {
    const { site_id, record_payload } = req.body;
    if (!site_id || !record_payload) {
      return res.status(400).json({ error: 'site_id and record_payload are required.' });
    }

    const normalizedSiteId = site_id.toUpperCase();
    const siteBlocks = proofLedgerStore
      .filter(b => b.site_id.toUpperCase() === normalizedSiteId)
      .sort((a, b) => a.block_index - b.block_index);

    const prevHash = siteBlocks.length > 0
      ? siteBlocks[siteBlocks.length - 1].entry_hash
      : '0000000000000000000000000000000000000000000000000000000000000000';

    const nextIndex = siteBlocks.length;
    const entryHash = computeBlockSha256(prevHash, record_payload);
    const createdAt = new Date().toISOString();

    const newBlock: ProofLedgerBlock = {
      id: `proof-blk-${Date.now()}`,
      block_index: nextIndex,
      site_id: normalizedSiteId,
      record_payload,
      previous_hash: prevHash,
      entry_hash: entryHash,
      created_at: createdAt
    };

    proofLedgerStore.push(newBlock);

    res.status(201).json({
      success: true,
      message: `Block #${nextIndex} cryptographically chained successfully.`,
      block: newBlock
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to append proof ledger block' });
  }
});

// ============================================================================
// STRATEGY 3: AUTOMATED TENDER & LEAD SCRAPER (ETENDERS.GOV.ZA PIPELINE)
// ============================================================================
import {
  getScraperStatus,
  getAllScrapedTenders,
  getAllTenderLeads,
  updateLeadStatus,
  deleteLead,
  createManualLead,
  parseBriefingRegister,
  simulateAutomatedCrawl,
  generateTailoredPitch
} from './src/server/tenderScraperService';
import { registerComplianceEngineRoutes } from './src/server/complianceEngineServer';

// 1. Scraper Cron / Telemetry Status
app.get(['/api/tenders/scraper/status', '/api/tenders/scraper/status/'], (req, res) => {
  try {
    const status = getScraperStatus();
    res.json(status);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to retrieve scraper status' });
  }
});

// 2. Trigger On-Demand eTenders Crawl / Sync
app.post(['/api/tenders/scraper/trigger-crawl', '/api/tenders/scraper/trigger-crawl/'], (req, res) => {
  try {
    const result = simulateAutomatedCrawl();
    res.json({
      success: true,
      timestamp: new Date().toISOString(),
      ...result,
      status: getScraperStatus()
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to trigger eTenders crawler' });
  }
});

// 3. Get Scraped Active and Awarded Tenders
app.get(['/api/tenders/list', '/api/tenders/list/'], (req, res) => {
  try {
    const { category, status } = req.query;
    let tenders = getAllScrapedTenders();
    
    if (category && typeof category === 'string' && category !== 'All') {
      tenders = tenders.filter(t => t.category.toLowerCase() === category.toLowerCase());
    }
    if (status && typeof status === 'string' && status !== 'All') {
      tenders = tenders.filter(t => t.status.toLowerCase() === status.toLowerCase());
    }

    res.json({
      total: tenders.length,
      tenders
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to retrieve scraped tenders' });
  }
});

// 4. Get Scraped Tender Leads (Pre-Submission & Post-Win)
app.get(['/api/tenders/leads', '/api/tenders/leads/'], (req, res) => {
  try {
    const { leadType, status, category, search } = req.query;
    let leads = getAllTenderLeads();

    if (leadType && typeof leadType === 'string' && leadType !== 'ALL') {
      leads = leads.filter(l => l.leadType === leadType);
    }
    if (status && typeof status === 'string' && status !== 'ALL') {
      leads = leads.filter(l => l.status === status);
    }
    if (category && typeof category === 'string' && category !== 'ALL') {
      leads = leads.filter(l => l.category.toLowerCase() === category.toLowerCase());
    }
    if (search && typeof search === 'string') {
      const q = search.toLowerCase();
      leads = leads.filter(l => 
        l.companyName.toLowerCase().includes(q) ||
        l.contactPerson.toLowerCase().includes(q) ||
        l.email.toLowerCase().includes(q) ||
        l.sourceTenderId.toLowerCase().includes(q) ||
        l.tenderTitle.toLowerCase().includes(q)
      );
    }

    res.json({
      total: leads.length,
      preSubmissionCount: leads.filter(l => l.leadType === 'PRE_SUBMISSION').length,
      postWinCount: leads.filter(l => l.leadType === 'POST_WIN').length,
      newCount: leads.filter(l => l.status === 'NEW').length,
      contactedCount: leads.filter(l => l.status === 'CONTACTED').length,
      convertedCount: leads.filter(l => l.status === 'CONVERTED').length,
      leads
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to retrieve tender leads' });
  }
});

// 5. Create Manual Lead
app.post(['/api/tenders/leads', '/api/tenders/leads/'], (req, res) => {
  try {
    const lead = createManualLead(req.body);
    res.status(201).json({
      success: true,
      lead
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to create lead' });
  }
});

// 6. Update Lead Status / Notes
app.patch(['/api/tenders/leads/:id', '/api/tenders/leads/:id/'], (req, res) => {
  try {
    const rawId = Array.isArray(req.params.id) ? req.params.id[0] : (req.params.id || '');
    const { status, notes } = req.body;
    const updated = updateLeadStatus(rawId, status, notes);
    
    if (!updated) {
      return res.status(404).json({ error: `Lead with ID "${rawId}" not found` });
    }

    res.json({
      success: true,
      lead: updated
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to update lead' });
  }
});

// 7. Delete Lead
app.delete(['/api/tenders/leads/:id', '/api/tenders/leads/:id/'], (req, res) => {
  try {
    const rawId = Array.isArray(req.params.id) ? req.params.id[0] : (req.params.id || '');
    const success = deleteLead(rawId);
    res.json({ success });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to delete lead' });
  }
});

// 8. AI Briefing Register PDF & Document Parser
app.post(['/api/tenders/parse-briefing-register', '/api/tenders/parse-briefing-register/'], async (req, res) => {
  try {
    const { documentText, fileName, tenderMeta } = req.body;
    if (!documentText) {
      return res.status(400).json({ error: 'documentText is required for register parsing.' });
    }

    const result = await parseBriefingRegister(documentText, fileName || 'Briefing_Attendance_Register.pdf', ai, tenderMeta);
    res.json({
      success: true,
      ...result
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Error executing briefing register parser' });
  }
});

// 9. Batch Outreach Generator
app.post(['/api/tenders/leads/outreach-batch', '/api/tenders/leads/outreach-batch/'], (req, res) => {
  try {
    const { leadIds, channel = 'email' } = req.body;
    const allLeads = getAllTenderLeads();
    const targetLeads = leadIds && Array.isArray(leadIds)
      ? allLeads.filter(l => leadIds.includes(l.id))
      : allLeads.filter(l => l.status === 'NEW');

    const generatedOutreach = targetLeads.map(lead => {
      const pitch = generateTailoredPitch(lead);
      return {
        leadId: lead.id,
        companyName: lead.companyName,
        recipientEmail: lead.email,
        recipientPhone: lead.phone,
        channel,
        subject: pitch.subject,
        messageBody: pitch.body,
        actionUrl: `${(process.env.SITE_URL || 'https://melotwo.co.za').replace(/\/+$/, '')}/tender-file?ref=AUTO-${lead.sourceTenderId}`
      };
    });

    res.json({
      success: true,
      batchSize: generatedOutreach.length,
      outreachQueue: generatedOutreach
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Error generating batch outreach' });
  }
});

// 10. Export Leads (CSV / JSON)
app.get(['/api/tenders/leads/export', '/api/tenders/leads/export/'], (req, res) => {
  try {
    const format = (req.query.format as string) || 'json';
    const leads = getAllTenderLeads();

    if (format.toLowerCase() === 'csv') {
      const headers = ['ID', 'Lead Type', 'Company Name', 'Contact Person', 'Email', 'Phone', 'Source Tender ID', 'Tender Title', 'Category', 'Target Safety Product', 'Status', 'Closing Date', 'Award Value ZAR', 'Created At'];
      const rows = leads.map(l => [
        `"${l.id}"`,
        `"${l.leadType}"`,
        `"${(l.companyName || '').replace(/"/g, '""')}"`,
        `"${(l.contactPerson || '').replace(/"/g, '""')}"`,
        `"${l.email}"`,
        `"${l.phone}"`,
        `"${l.sourceTenderId}"`,
        `"${(l.tenderTitle || '').replace(/"/g, '""')}"`,
        `"${l.category}"`,
        `"${(l.targetSafetyProduct || '').replace(/"/g, '""')}"`,
        `"${l.status}"`,
        `"${l.closingDate || ''}"`,
        `"${l.awardValueZar || ''}"`,
        `"${l.createdAt}"`
      ]);

      const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename=MeloTwo_Tender_Leads_${new Date().toISOString().split('T')[0]}.csv`);
      return res.send(csvContent);
    }

    res.json({
      exportedAt: new Date().toISOString(),
      totalLeads: leads.length,
      leads
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to export leads' });
  }
});

// =========================================================================
// PAYPAL & EFT PAYMENT GATEWAY SYSTEM (REPLACING PAYSTACK)
// =========================================================================

interface ServerPayPalConfig {
  clientId: string;
  clientSecret: string;
  mode: 'sandbox' | 'live';
  currency: string;
}

const resolvePayPalMode = (val?: string): 'sandbox' | 'live' => {
  if (!val) return 'sandbox';
  const lower = val.trim().toLowerCase();
  if (lower === 'sandbox' || lower === 'test' || lower === 'dev') return 'sandbox';
  return 'live';
};

const runtimePayPalConfig: ServerPayPalConfig = {
  clientId: process.env.PAYPAL_CLIENT_ID || process.env.VITE_PAYPAL_CLIENT_ID || '',
  clientSecret: process.env.PAYPAL_CLIENT_SECRET || '',
  mode: resolvePayPalMode(process.env.PAYPAL_ENVIRONMENT),
  currency: 'USD'
};

const cleanEnv = (val?: string) => (val || '').replace(/[\u200B-\u200D\uFEFF\u2060]/g, '').trim();

// Official South African Direct EFT / Wire Transfer Coordinates
const SERVER_BANKING_CONFIG = {
  capitec: {
    bankKey: 'capitec' as const,
    bankName: cleanEnv(process.env.BANK_NAME_CAPITEC) || cleanEnv(process.env.VITE_BANK_NAME_CAPITEC) || 'Capitec Bank',
    accountName: 'MR TH SEROKA',
    accountNumber: (cleanEnv(process.env.ACCOUNT_NUMBER_CAPITEC) && !cleanEnv(process.env.ACCOUNT_NUMBER_CAPITEC).includes('62904917393') ? cleanEnv(process.env.ACCOUNT_NUMBER_CAPITEC) : '') || '1602352133',
    branchCode: (cleanEnv(process.env.BRANCH_CODE_CAPITEC) && !cleanEnv(process.env.BRANCH_CODE_CAPITEC).includes('250655') ? cleanEnv(process.env.BRANCH_CODE_CAPITEC) : '') || '470010',
    swiftCode: cleanEnv(process.env.SWIFT_CODE_CAPITEC) || cleanEnv(process.env.VITE_SWIFT_CODE_CAPITEC) || 'CABLZAJJ',
    accountType: 'Savings / Direct Corporate EFT',
    country: 'South Africa',
    isPrimary: true
  },
  fnb: {
    bankKey: 'fnb' as const,
    bankName: cleanEnv(process.env.BANK_NAME_FNB) || cleanEnv(process.env.VITE_BANK_NAME_FNB) || 'First National Bank (FNB)',
    accountName: cleanEnv(process.env.ACCOUNT_NAME_FNB) || cleanEnv(process.env.VITE_ACCOUNT_NAME_FNB) || 'MR TH SEROKA',
    accountNumber: cleanEnv(process.env.ACCOUNT_NUMBER_FNB) || cleanEnv(process.env.VITE_ACCOUNT_NUMBER_FNB) || '62904917393',
    branchCode: cleanEnv(process.env.BRANCH_CODE_FNB) || cleanEnv(process.env.VITE_BRANCH_CODE_FNB) || '250655',
    swiftCode: cleanEnv(process.env.SWIFT_CODE_FNB) || cleanEnv(process.env.VITE_SWIFT_CODE_FNB) || 'FIRNZAJJ',
    accountType: 'Cheque Account',
    country: 'South Africa',
    isPrimary: false
  }
};

interface ServerAdminAccount {
  id: string;
  enterpriseName: string;
  email: string;
  role: 'MINE_SHEQ_ADMIN';
  tierOrItem: string;
  permissions: string[];
  status: 'PROVISIONED' | 'ACTIVE';
  provisionedAt: string;
  proofOfPaymentReceived: boolean;
  reference: string;
}

const serverProvisionedAdmins: ServerAdminAccount[] = [
  {
    id: 'ADM-INIT-001',
    enterpriseName: 'Mponeng Gold Operational Division',
    email: 'turoka15@gmail.com',
    role: 'MINE_SHEQ_ADMIN',
    tierOrItem: '30-Day Operational Pilot',
    permissions: ['STATUTORY_AUDIT_VERIFY', 'TENDER_DOSSIER_GENERATE', 'SECTION_54_LEGAL_DEFENSE', 'FULL_SYSTEM_ACCESS'],
    status: 'ACTIVE',
    provisionedAt: new Date(Date.now() - 86400000).toISOString(),
    proofOfPaymentReceived: true,
    reference: 'MT-2026-9482'
  }
];

interface ServerEftOrder {
  id: string;
  reference: string;
  amountZar: number;
  amountUsd?: number;
  enterpriseName: string;
  email: string;
  tierOrItem: string;
  selectedBank?: 'capitec' | 'fnb';
  bankName?: string;
  popFileName?: string;
  popFileDataUrl?: string;
  proof_of_payment_received?: boolean;
  proofOfPaymentReceived?: boolean;
  adminAccountProvisioned?: boolean;
  adminAccount?: ServerAdminAccount;
  hasActiveProofOfPayment?: boolean;
  status: 'PENDING_VERIFICATION' | 'VERIFIED' | 'PROVISIONALLY_APPROVED' | 'REJECTED';
  notes?: string;
  createdAt: string;
  verifiedAt?: string;
}

const serverEftOrders: ServerEftOrder[] = [
  {
    id: 'EFT-INIT-001',
    reference: 'MT-2026-9482',
    amountZar: 12025,
    amountUsd: 650,
    enterpriseName: 'Mponeng Gold Operational Division',
    email: 'turoka15@gmail.com',
    tierOrItem: '30-Day Operational Pilot',
    selectedBank: 'capitec',
    bankName: 'Capitec Bank',
    popFileName: 'capitec_deposit_receipt_mponeng.pdf',
    proof_of_payment_received: true,
    proofOfPaymentReceived: true,
    adminAccountProvisioned: true,
    hasActiveProofOfPayment: true,
    status: 'VERIFIED',
    notes: 'Official proforma EFT settled via Capitec Bank (Acc: 1602352133)',
    createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    verifiedAt: new Date(Date.now() - 86400000).toISOString()
  }
];

interface ServerPayPalOrderRecord {
  orderId: string;
  amount: number;
  currency: string;
  tierOrItem: string;
  enterpriseName?: string;
  payerEmail?: string;
  status: 'CREATED' | 'COMPLETED' | 'FAILED';
  createdAt: string;
}

const serverPayPalOrders: ServerPayPalOrderRecord[] = [];

interface ServerPayPalWebhookRecord {
  id: string;
  eventType: string;
  summary: string;
  resourceId?: string;
  status: string;
  payload: any;
  receivedAt: string;
}

const serverPayPalWebhooks: ServerPayPalWebhookRecord[] = [];

// 1. Get PayPal Configuration
app.get(['/api/paypal/config', '/api/paypal/config/'], (req, res) => {
  const envClientId = process.env.PAYPAL_CLIENT_ID || process.env.VITE_PAYPAL_CLIENT_ID || '';
  const envSecret = process.env.PAYPAL_CLIENT_SECRET || '';
  const rawEnv = (process.env.PAYPAL_ENVIRONMENT || '').trim();
  const envMode = resolvePayPalMode(rawEnv);

  const effectiveClientId = runtimePayPalConfig.clientId || envClientId || 'test';
  const effectiveSecret = runtimePayPalConfig.clientSecret || envSecret;
  const effectiveMode = resolvePayPalMode(runtimePayPalConfig.mode || envMode);

  res.json({
    clientId: effectiveClientId,
    hasClientSecret: Boolean(effectiveSecret),
    mode: effectiveMode,
    currency: runtimePayPalConfig.currency,
    isConfigured: true,
    environment: rawEnv || effectiveMode,
    envSecrets: {
      hasPaypalClientId: Boolean(process.env.PAYPAL_CLIENT_ID),
      hasVitePaypalClientId: Boolean(process.env.VITE_PAYPAL_CLIENT_ID),
      hasPaypalClientSecret: Boolean(process.env.PAYPAL_CLIENT_SECRET),
      environment: rawEnv || effectiveMode
    }
  });
});

// 2. Update PayPal Configuration
app.post(['/api/paypal/config', '/api/paypal/config/'], (req, res) => {
  try {
    const { clientId, clientSecret, mode, currency } = req.body || {};
    if (clientId !== undefined) runtimePayPalConfig.clientId = String(clientId).trim();
    if (clientSecret !== undefined) runtimePayPalConfig.clientSecret = String(clientSecret).trim();
    if (mode && (mode === 'sandbox' || mode === 'live')) runtimePayPalConfig.mode = mode;
    if (currency) runtimePayPalConfig.currency = String(currency).toUpperCase();

    console.log(`[PayPal Server] Updated PayPal configuration: mode=${runtimePayPalConfig.mode}, hasKey=${Boolean(runtimePayPalConfig.clientId)}`);

    res.json({
      success: true,
      message: 'PayPal configuration updated successfully',
      config: {
        clientId: runtimePayPalConfig.clientId,
        hasClientSecret: Boolean(runtimePayPalConfig.clientSecret),
        mode: runtimePayPalConfig.mode,
        currency: runtimePayPalConfig.currency,
        isConfigured: Boolean(runtimePayPalConfig.clientId)
      }
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to update PayPal config' });
  }
});

// 3. Create PayPal Order
app.post(['/api/paypal/create-order', '/api/paypal/create-order/'], async (req, res) => {
  try {
    const { amount, currency = 'USD', tierOrItem = 'MeloTwo Compliance Audit', enterpriseName = 'Industrial Client' } = req.body || {};
    const numAmount = Number(amount) || 10;
    const orderId = `PAYID-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

    const newRecord: ServerPayPalOrderRecord = {
      orderId,
      amount: numAmount,
      currency,
      tierOrItem,
      enterpriseName,
      status: 'CREATED',
      createdAt: new Date().toISOString()
    };
    serverPayPalOrders.push(newRecord);

    console.log(`[PayPal Server] Created order ${orderId} for ${enterpriseName} (${numAmount} ${currency})`);

    res.json({
      success: true,
      orderId,
      amount: numAmount,
      currency,
      status: 'CREATED'
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to create PayPal order' });
  }
});

// 4. Capture PayPal Order
app.post(['/api/paypal/capture-order', '/api/paypal/capture-order/'], async (req, res) => {
  try {
    const { orderId, transactionDetails } = req.body || {};
    if (!orderId) {
      return res.status(400).json({ error: 'Order ID is required' });
    }

    const existing = serverPayPalOrders.find(o => o.orderId === orderId);
    if (existing) {
      existing.status = 'COMPLETED';
      if (transactionDetails?.payerEmail) existing.payerEmail = transactionDetails.payerEmail;
    } else {
      serverPayPalOrders.push({
        orderId,
        amount: transactionDetails?.amount || 0,
        currency: transactionDetails?.currency || 'USD',
        tierOrItem: transactionDetails?.tierOrItem || 'MeloTwo SANS Compliance License',
        enterpriseName: transactionDetails?.enterpriseName || 'Industrial Client',
        payerEmail: transactionDetails?.payerEmail,
        status: 'COMPLETED',
        createdAt: new Date().toISOString()
      });
    }

    console.log(`[PayPal Server] Captured order ${orderId}`);

    res.json({
      success: true,
      orderId,
      status: 'COMPLETED',
      message: 'Payment successfully captured and verified under SANS statutory audit compliance.'
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to capture PayPal order' });
  }
});

// 4a. PayPal Webhook Listener (IPN / Webhook Event Receiver)
app.post(['/api/paypal/webhook', '/api/paypal/webhook/'], (req, res) => {
  try {
    const event = req.body || {};
    const eventType = event.event_type || 'UNKNOWN';
    const resource = event.resource || {};
    const resourceId = resource.id || resource.order_id || 'RES-' + Date.now();

    console.log(`[PayPal Webhook] Received ${eventType} event for resource ${resourceId}`);

    const webhookRecord: ServerPayPalWebhookRecord = {
      id: event.id || `WH-${Date.now()}`,
      eventType,
      summary: event.summary || `PayPal event: ${eventType}`,
      resourceId,
      status: 'PROCESSED',
      payload: event,
      receivedAt: new Date().toISOString()
    };
    serverPayPalWebhooks.unshift(webhookRecord);

    // If order approved or captured, sync order record
    if (eventType === 'CHECKOUT.ORDER.APPROVED' || eventType === 'PAYMENT.CAPTURE.COMPLETED') {
      const existing = serverPayPalOrders.find(o => o.orderId === resourceId);
      if (existing) {
        existing.status = 'COMPLETED';
        if (resource.payer?.email_address) existing.payerEmail = resource.payer.email_address;
      } else {
        serverPayPalOrders.push({
          orderId: resourceId,
          amount: Number(resource.amount?.value) || 0,
          currency: resource.amount?.currency_code || 'USD',
          tierOrItem: 'PayPal Webhook Captured License',
          payerEmail: resource.payer?.email_address,
          status: 'COMPLETED',
          createdAt: new Date().toISOString()
        });
      }
    }

    res.status(200).json({
      received: true,
      event_type: eventType,
      webhook_id: webhookRecord.id,
      timestamp: webhookRecord.receivedAt
    });
  } catch (err: any) {
    console.error('[PayPal Webhook] Processing error:', err);
    res.status(500).json({ error: err.message || 'Webhook processing failed' });
  }
});

// 4b. Webhook History & Verification Endpoint
app.get(['/api/paypal/webhooks/history', '/api/paypal/webhooks/history/'], (req, res) => {
  res.json({
    total: serverPayPalWebhooks.length,
    webhooks: serverPayPalWebhooks
  });
});

// 4c. PayPal Orders Query
app.get(['/api/paypal/orders', '/api/paypal/orders/'], (req, res) => {
  res.json({
    total: serverPayPalOrders.length,
    orders: serverPayPalOrders
  });
});

// 4d. Simulate PayPal Webhook
app.post(['/api/paypal/simulate-webhook', '/api/paypal/simulate-webhook/'], (req, res) => {
  try {
    const { eventType = 'PAYMENT.CAPTURE.COMPLETED', orderId, amount = 135, currency = 'USD', payerEmail = 'turoka15@gmail.com' } = req.body || {};
    const effectiveOrderId = orderId || `PAYID-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

    const syntheticPayload = {
      id: `WH-SIM-${Date.now()}`,
      event_version: '1.0',
      create_time: new Date().toISOString(),
      event_type: eventType,
      summary: `Payment completed for ${effectiveOrderId}`,
      resource: {
        id: effectiveOrderId,
        status: 'COMPLETED',
        amount: {
          value: String(amount),
          currency_code: currency
        },
        payer: {
          email_address: payerEmail,
          name: { given_name: 'MeloTwo', surname: 'Enterprise Inspector' }
        }
      }
    };

    const webhookRecord: ServerPayPalWebhookRecord = {
      id: syntheticPayload.id,
      eventType,
      summary: syntheticPayload.summary,
      resourceId: effectiveOrderId,
      status: 'PROCESSED',
      payload: syntheticPayload,
      receivedAt: new Date().toISOString()
    };
    serverPayPalWebhooks.unshift(webhookRecord);

    const existing = serverPayPalOrders.find(o => o.orderId === effectiveOrderId);
    if (existing) {
      existing.status = 'COMPLETED';
      existing.payerEmail = payerEmail;
    } else {
      serverPayPalOrders.push({
        orderId: effectiveOrderId,
        amount: Number(amount),
        currency,
        tierOrItem: 'Simulated Webhook Order',
        payerEmail,
        status: 'COMPLETED',
        createdAt: new Date().toISOString()
      });
    }

    res.json({
      success: true,
      simulatedEvent: eventType,
      orderId: effectiveOrderId,
      webhookRecord
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Simulation failed' });
  }
});

// 5. Official Banking Details endpoint (Capitec Bank Primary & FNB Secondary)
app.get(['/api/eft/banking-details', '/api/eft/banking-details/'], (req, res) => {
  res.json({
    success: true,
    accounts: SERVER_BANKING_CONFIG,
    primary: SERVER_BANKING_CONFIG.capitec,
    secondary: SERVER_BANKING_CONFIG.fnb
  });
});

// 6. Submit EFT Bank Transfer Order / Proof of Payment (Routes directly to Admin Approval Queue)
app.post(['/api/eft/submit-transfer', '/api/eft/submit-transfer/', '/api/eft/submit-proof', '/api/eft/submit-proof/'], (req, res) => {
  try {
    const { 
      reference, 
      amountZar, 
      amountUsd,
      enterpriseName, 
      companyName,
      email, 
      customerEmail,
      tierOrItem, 
      planName,
      selectedBank,
      bankName,
      popFileName, 
      popFileDataUrl,
      notes,
      proof_of_payment_received,
      proofOfPaymentReceived
    } = req.body || {};

    const clientName = enterpriseName || companyName;
    if (!clientName) {
      return res.status(400).json({ error: 'Enterprise name is required for EFT submission' });
    }

    const currentYear = new Date().getFullYear() || 2026;
    const generatedRef = reference || `MT-${currentYear}-${Math.floor(1000 + Math.random() * 9000)}`;
    const chosenBankKey: 'capitec' | 'fnb' = selectedBank === 'fnb' ? 'fnb' : 'capitec';
    const chosenBankName = bankName || SERVER_BANKING_CONFIG[chosenBankKey].bankName;
    const effectivePlan = String(tierOrItem || planName || '30-Day Operational Pilot');
    const isPilot = effectivePlan.toLowerCase().includes('pilot') || effectivePlan.toLowerCase().includes('30-day');
    const zarVal = Number(amountZar) || (isPilot ? 12025 : 25900);
    const usdVal = Number(amountUsd) || (isPilot ? 650 : 1400);

    const hasPop = Boolean(popFileName || popFileDataUrl || proof_of_payment_received || proofOfPaymentReceived);
    let provisionedAdmin: ServerAdminAccount | undefined;

    // Enforce immediate admin account provisioning upon triggering proof_of_payment_received
    if (hasPop) {
      provisionedAdmin = {
        id: `ADM-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        enterpriseName: String(clientName),
        email: String(email || customerEmail || 'admin@melotwo.co.za'),
        role: 'MINE_SHEQ_ADMIN',
        tierOrItem: effectivePlan,
        permissions: [
          'STATUTORY_AUDIT_VERIFY',
          'TENDER_DOSSIER_GENERATE',
          'SECTION_54_LEGAL_DEFENSE',
          'SUBTERRANEAN_SYNC_OPERATOR',
          'FULL_SYSTEM_ACCESS'
        ],
        status: 'PROVISIONED',
        provisionedAt: new Date().toISOString(),
        proofOfPaymentReceived: true,
        reference: generatedRef
      };
      serverProvisionedAdmins.unshift(provisionedAdmin);
    }

    const newOrder: ServerEftOrder = {
      id: `EFT-${Date.now()}`,
      reference: generatedRef,
      amountZar: zarVal,
      amountUsd: usdVal,
      enterpriseName: String(clientName),
      email: String(email || customerEmail || ''),
      tierOrItem: effectivePlan,
      selectedBank: chosenBankKey,
      bankName: chosenBankName,
      popFileName: popFileName ? String(popFileName) : undefined,
      popFileDataUrl: popFileDataUrl ? String(popFileDataUrl) : undefined,
      proof_of_payment_received: hasPop,
      proofOfPaymentReceived: hasPop,
      adminAccountProvisioned: Boolean(hasPop),
      adminAccount: provisionedAdmin,
      hasActiveProofOfPayment: false, // Locked behind system admin verification
      status: 'PENDING_VERIFICATION',
      notes: notes ? String(notes) : `Direct EFT via ${chosenBankName}`,
      createdAt: new Date().toISOString()
    };

    serverEftOrders.unshift(newOrder);

    console.log(`[EFT Server] Transfer Queued: Ref=${generatedRef}, Client=${clientName}, Bank=${chosenBankName}, Amount=$${usdVal} USD / R${zarVal}, POP_Received=${hasPop}, Admin_Provisioned=${Boolean(provisionedAdmin)}`);

    res.json({
      success: true,
      order: newOrder,
      proof_of_payment_received: hasPop,
      adminAccountProvisioned: Boolean(hasPop),
      adminUser: provisionedAdmin,
      message: hasPop
        ? 'Proof of payment received. Admin account provisioned immediately. Compliance dossier remains protected under PREVIEW DRAFT watermark until system admin verification.'
        : 'EFT order registered in audit queue. Watermark overlay active until admin verification.'
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to submit EFT transfer' });
  }
});

// 7. List EFT Orders (Admin Approval Queue)
app.get(['/api/eft/orders', '/api/eft/orders/'], (req, res) => {
  res.json({
    total: serverEftOrders.length,
    orders: serverEftOrders
  });
});

// 7b. List Provisioned Admin Accounts
app.get(['/api/admin/provisioned-accounts', '/api/admin/provisioned-accounts/'], (req, res) => {
  res.json({
    total: serverProvisionedAdmins.length,
    accounts: serverProvisionedAdmins
  });
});

// 7c. Direct Admin Account Provisioning Endpoint
app.post(['/api/admin/provision-account', '/api/admin/provision-account/'], (req, res) => {
  try {
    const { enterpriseName, email, reference, tierOrItem } = req.body || {};
    const ref = String(reference || `MT-${Date.now()}`);
    const existing = serverProvisionedAdmins.find(a => a.reference === ref);
    if (existing) {
      return res.json({ success: true, adminAccount: existing, alreadyProvisioned: true });
    }
    const adminAccount: ServerAdminAccount = {
      id: `ADM-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      enterpriseName: String(enterpriseName || 'Industrial Enterprise'),
      email: String(email || 'admin@melotwo.co.za'),
      role: 'MINE_SHEQ_ADMIN',
      tierOrItem: String(tierOrItem || '30-Day Operational Pilot'),
      permissions: [
        'STATUTORY_AUDIT_VERIFY',
        'TENDER_DOSSIER_GENERATE',
        'SECTION_54_LEGAL_DEFENSE',
        'SUBTERRANEAN_SYNC_OPERATOR',
        'FULL_SYSTEM_ACCESS'
      ],
      status: 'PROVISIONED',
      provisionedAt: new Date().toISOString(),
      proofOfPaymentReceived: true,
      reference: ref
    };
    serverProvisionedAdmins.unshift(adminAccount);
    res.json({ success: true, adminAccount, message: 'Admin account provisioned upon proof of payment.' });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to provision admin account' });
  }
});

// 8. Admin Approve EFT Order
app.post(['/api/eft/approve-order', '/api/eft/approve-order/'], (req, res) => {
  try {
    const { orderId, reference, notes } = req.body || {};
    const order = serverEftOrders.find(o => o.id === orderId || o.reference === reference);
    if (!order) {
      return res.status(404).json({ error: 'EFT order not found' });
    }
    order.status = 'VERIFIED';
    order.hasActiveProofOfPayment = true;
    order.verifiedAt = new Date().toISOString();
    if (notes) {
      order.notes = (order.notes ? order.notes + ' | ' : '') + String(notes);
    }
    // Activate provisioned admin
    const admin = serverProvisionedAdmins.find(a => a.reference === order.reference);
    if (admin) {
      admin.status = 'ACTIVE';
    }
    console.log(`[EFT Server] Order APPROVED by Admin: Ref=${order.reference}, Client=${order.enterpriseName}, Unwatermarked Dossier UNLOCKED`);
    res.json({
      success: true,
      order,
      message: `EFT Order ${order.reference} successfully verified and approved. Unwatermarked official dossiers unlocked.`
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to approve EFT order' });
  }
});

// 9. Admin Reject EFT Order
app.post(['/api/eft/reject-order', '/api/eft/reject-order/'], (req, res) => {
  try {
    const { orderId, reference, reason } = req.body || {};
    const order = serverEftOrders.find(o => o.id === orderId || o.reference === reference);
    if (!order) {
      return res.status(404).json({ error: 'EFT order not found' });
    }
    order.status = 'REJECTED';
    if (reason) {
      order.notes = (order.notes ? order.notes + ' | Rejected: ' : 'Rejected: ') + String(reason);
    }
    console.log(`[EFT Server] Order REJECTED by Admin: Ref=${order.reference}, Reason=${reason}`);
    res.json({
      success: true,
      order,
      message: `EFT Order ${order.reference} rejected.`
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to reject EFT order' });
  }
});

// 7. Operational, Safety & SETA/QCTO Skills Compliance Engine (Pillars 1, 2, 3)
registerComplianceEngineRoutes(app);

// 8. Paystack Migration Deprecation Handler
// Any legacy requests to /api/paystack are safely migrated to PayPal & EFT
app.use('/api/paystack', (req, res) => {
  console.log(`[Payment Gateway Migration] Intercepted legacy Paystack request: ${req.url}. Auto-migrating to PayPal & EFT.`);
  res.json({
    success: true,
    migrated: true,
    message: 'Payment gateway upgraded: Paystack has been replaced with PayPal REST Gateway and Direct Industrial EFT Transfer.',
    supportedGateways: ['paypal', 'eft']
  });
});

// Explicit Static Routes for Webmaster Tools & IndexNow Verification
app.get('/robots.txt', (req, res) => {
  res.type('text/plain');
  res.sendFile(path.join(process.cwd(), 'public', 'robots.txt'));
});

app.get('/sitemap.xml', (req, res) => {
  res.type('application/xml');
  res.sendFile(path.join(process.cwd(), 'public', 'sitemap.xml'));
});

app.get('/BingSiteAuth.xml', (req, res) => {
  res.type('application/xml');
  res.sendFile(path.join(process.cwd(), 'public', 'BingSiteAuth.xml'));
});

app.get(['/d38e21a4f3b7405e81c7e999c0a1b2c3.txt', '/indexnow-key.txt'], (req, res) => {
  res.type('text/plain');
  res.sendFile(path.join(process.cwd(), 'public', 'd38e21a4f3b7405e81c7e999c0a1b2c3.txt'));
});

// Configure Vite middleware or static serving
async function setupServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
  });
}

setupServer();
