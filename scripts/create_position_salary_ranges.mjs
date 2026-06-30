import fs from "node:fs";

const positionsPath = "data/fy2026_position_summary_by_department.csv";
const schedulePath = "data/berkeley_pay_schedule_benefited.csv";
const outputPath = "data/fy2026_position_salary_ranges_by_department.csv";
const unmatchedOutputPath = "data/unmatched_position_salary_titles.csv";

function parseCsvLine(line) {
  const cells = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (c === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
    } else if (c === "," && !quoted) {
      cells.push(current);
      current = "";
    } else {
      current += c;
    }
  }
  cells.push(current);
  return cells;
}

function readCsvObjects(path) {
  const [headerLine, ...lines] = fs.readFileSync(path, "utf8").trim().split(/\r?\n/);
  const headers = parseCsvLine(headerLine);
  return lines.map((line) => Object.fromEntries(parseCsvLine(line).map((value, i) => [headers[i], value])));
}

function csvEscape(value) {
  const s = String(value ?? "");
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

function baseTitle(title) {
  return title
    .replace(/\s*\*+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const replacements = [
  [/\bAND\b/g, ""],
  [/\bOF\b/g, ""],
  [/\bTHE\b/g, ""],
  [/\bMGMT\b/g, "MANAGEMENT"],
  [/\bSVCS\b/g, "SERVICES"],
  [/\bSVC\b/g, "SERVICE"],
  [/\bSPEC\b/g, "SPECIALIST"],
  [/\bSUP\b/g, "SUPERVISOR"],
  [/\bSUPV\b/g, "SUPERVISOR"],
  [/\bSUPR\b/g, "SUPERVISOR"],
  [/\bSUPRV\b/g, "SUPERVISOR"],
  [/\bCOORD\b/g, "COORDINATOR"],
  [/\bCOORDINATR\b/g, "COORDINATOR"],
  [/\bPRG\b/g, "PROGRAM"],
  [/\bPRGM\b/g, "PROGRAM"],
  [/\bPROG\b/g, "PROGRAM"],
  [/\bPROJ\b/g, "PROJECT"],
  [/\bMGR\b/g, "MANAGER"],
  [/\bASST\b/g, "ASSISTANT"],
  [/\bDIR\b/g, "DIRECTOR"],
  [/\bADMIN\b/g, "ADMINISTRATIVE"],
  [/\bFISC\b/g, "FISCAL"],
  [/\bOFF\b/g, "OFFICE"],
  [/\bOPS\b/g, "OPERATIONS"],
  [/\bENV\b/g, "ENVIRONMENTAL"],
  [/\bPUB\b/g, "PUBLIC"],
  [/\bINFO\b/g, "INFORMATION"],
  [/\bTECH\b/g, "TECHNICIAN"],
  [/\bMAINT\b/g, "MAINTENANCE"],
  [/\bBLDG\b/g, "BUILDING"],
  [/\bREC\b/g, "RECREATION"],
  [/\bDEV\b/g, "DEVELOPMENT"],
  [/\bDEVEL\b/g, "DEVELOPMENT"],
  [/\bHR\b/g, "HUMAN RESOURCES"],
  [/\bMH\b/g, "MENTAL HEALTH"],
  [/\bQUAL\b/g, "QUALITY"],
  [/\bIMPROV\b/g, "IMPROVEMENT"],
  [/\bEDUC\b/g, "EDUCATION"],
  [/\bEXAM\b/g, "EXAMINER"],
  [/\bWRKR\b/g, "WORKER"],
  [/\bCERTIFIED\b/g, "CERT"],
  [/\bBEHAVIORAL\b/g, "BEHAVIOR"],
];

function normalizeTitle(title) {
  let s = baseTitle(title)
    .toUpperCase()
    .replace(/&/g, " AND ")
    .replace(/\bI\/II\b/g, "I II")
    .replace(/[^A-Z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  for (const [pattern, replacement] of replacements) s = s.replace(pattern, replacement);
  return s.replace(/\s+/g, " ").trim();
}

function compactTitle(title) {
  return normalizeTitle(title).replace(/\b(CERT|REG|CIVILIAN|SWORN)\b/g, "").replace(/\s+/g, " ").trim();
}

const manualTitleMap = new Map(Object.entries({
  "Applications Programmer/ Analyst I": "APP PROGRAMMER/ANALYST I",
  "Applications Programmer/ Analyst II": "APP PROGRAMMER/ANALYST II",
  "Aquatics Facilities Supervisor": "AQUATICS FACILITIES SUP",
  "Assistant Building & Safety Manager": "ASSISTANT BLDG & SAFETY MGR",
  "Assistant Manager of Mental Health": "ASSISTANT MANAGER MH SVCS",
  "Assistant Mental Health Clinician": "ASSISTANT MH CLINICIAN",
  "Assistant Recreation Coordinator": "ASSISTANT RECREATION COORD",
  "Assistant to Mayor": "ASSISTANT TO MAYOR",
  "Assistant Human Resources Analyst": "ASSISTANT HR ANALYST",
  "Assistant Traffic Engineer": "ASSISTANT TRANSPORATION ENGINEER",
  "Associate Human Resources Analyst": "ASSOCIATE HR ANALYST",
  "Associate Traffic Engineer": "ASSOCIATE TRANSPORATION ENGINEER",
  "Building Inspector I (certified)": "BUILDING INSPECTOR I (CERT)",
  "Building Inspector I (Cert)": "BUILDING INSPECTOR I (CERT)",
  "Building Inspector II (certified)": "BUILDING INSPECTOR II (CERT)",
  "Building Inspector II (Certified)": "BUILDING INSPECTOR II (CERT)",
  "Building Maintenance Mechanic": "BUILDING MAINTENANCE MECH",
  "Building Maintenance Mechanic Trainee": "BUILDING MAINT MECH TRAINEE",
  "Building Maintenance Supervisor": "BUILDING MAINTENANCE SUP",
  "Camps Manager": "CAMP MANAGER",
  "Capital Improvements Program Manager": "CAPITAL IMPROVEMENT PRG MGR",
  "Code Enforcement Supervisor": "CODE ENFORCEMENT SUPERVISOR",
  "Comunications Specialist": "COMMUNICATION SPECIALIST",
  "Community Development Project Coordinator": "COMM DEV PROJ COORDINATOR",
  "Community Health Worker Specialist": "COMMUNITY HEALTH WRKR SPEC",
  "Community Service Specialist I": "COMMUNITY SVCS SPECIALIST I",
  "Community Services Specialist I": "COMMUNITY SVCS SPECIALIST I",
  "Community Service Specialist II": "COMMUNITY SVCS SPECIALIST II",
  "Community Services Specialist II": "COMMUNITY SVCS SPECIALIST II",
  "Community Services Specialist III": "COMMUNITY SVCS SPECIALIST III",
  "Construction Equipment Operator": "CONSTRUCTION EQUIP OPERAT",
  "Customer Service Specialist II": "CUSTOMER SVC SPECIALIST II",
  "Customer Service Specialist III": "CUSTOMER SVC SPECIALIST III",
  "Customer Service Supervisor": "CUSTOMER SVC SUPERVISOR",
  "Deputy Auditor for Payroll Mgmt": "DEP CITY AUDITOR / PAYROLL MGMT",
  "Deputy Director of Health, Housing & Community Services": "DEPUTY DIR HHCS",
  "Deputy Director of Parks Recreation & Waterfront": "DEPUTY DIRECTOR OF PRW",
  "Director of Health, Housing & Community Services": "DIRECTOR HHCS",
  "Director of Information Technology": "DIRECTOR INFORMATION TECH",
  "Director of Library Services": "DIR LIBRY SVCS",
  "Director of Parks & Waterfront": "DIRECTOR OF PARKS/REC/WATERFRONT",
  "Economic Development Project Coordinator": "ECONOMIC DEVELOPMENT PROJECT COORD",
  "Emerg. Medical Svcs. Qual. Improv. & Educ. Coord.": "EMS QUALITY IMPRV & ED COORD",
  "Diversity, Equity and Inclusion (DEI) Officer": "DIVERSITY, EQUITY, AND INCLUSION OFFICER",
  "Equal Employment Opportunity & Diversity Officer": "EEO & DIVERSITY OFFICER",
  "Executive Director Rent Board": "EXECUTIVE DIRECTOR, RENT BOARD",
  "Fire Apparatus Operator": "FIRE APPARATUS OPERATOR",
  "Fire Captain I/II": "FIRE CAPTAIN I/II",
  "Fire and Life-Safety Plans Examiner": "FIRE LIFE SAFETY PLANS EXAM",
  "Fire Prevention Inspector (Sworn)": "FIRE PREVENTION INSPECTOR (SWN)",
  "Fire Prevention Inspector (Civilian)": "FIRE PREVENTION INSPECTOR (N-SWN)",
  "Firefighter": "FIREFIGHTER",
  "Hazardous Material Manager": "HAZARDOUS MAT MANAGER",
  "Hazardous Material Specialist I": "HAZARDOUS MAT SPECIALIST I",
  "Hazardous Material Specialist II": "HAZARDOUS MAT SPECIALIST II",
  "Health Nutrition Program Coordinator": "HEALTH NUTRITION PRG COORD",
  "Housing Inspector I (Certified)": "HOUSING INSPECTOR I",
  "Housing Inspector II (Certified)": "HOUSING INSPECTOR II",
  "Housing Inspector Supervisor": "HOUSNG INSPECTOR SUPERVISOR",
  "Junior Public Works Engineer": "JR PUBLIC WORKS ENGINEER",
  "Lead Communication Technician": "LEAD COMMUNICATIONS TECH",
  "Legal Office Supervisor": "LEGAL OFFICE SUPV",
  "Legislative Aides": "LEGISLATIVE AIDE",
  "Library Info Systems Administrator": "LIBRARY INFO SYSTEMS ADMIN",
  "Library Literacy Program Coordinator": "LIBRARY LIT PROGRAM COORDINATOR",
  "Library Services Manager": "LIBRARY SVC MGR",
  "Mail Services Aide": "MAIL AND COURIER SERVICES AIDE",
  "Manager of Economic Development": "MANAGER OF ECON DEVELOPMENT",
  "Manager of Environmental Health": "MANAGER OF ENVIRON HEALTH",
  "Manager of Public Health Services": "MANAGER PUBLIC HEALTH SERVICES",
  "Mental Health Clinical Supervisor": "MENTAL HEALTH CLINIC SUPERVISOR",
  "Mental Health Program Supervisor": "MENTAL HEALTH PROGRAM SUPERVISOR",
  "Occupational Health & Safety Officer": "OCC HEALTH & SAFETY OFFICER",
  "Occupational Health & Safety Specialist": "OCC HEALTH & SAFETY SPECIALIST",
  "Parking Meter Maint & Collection Suprv": "PARKING METER MAINT & COLLEC SUP",
  "Parking Meter Maintenance Worker": "PARKING METER MAINT WORKER",
  "Paramedic Supervisor I": "PARAMEDIC SUPERVISOR I",
  "Police Accountability Investigator": "POLICE ACCOUNTABILITY INVESTIGATOR",
  "Principal Program Manager": "PRINCIPAL PROGRAM MANAGER",
  "Public Works Maintenance Superintendent": "PUBLIC WORKS SUPERINTENDENT",
  "Public Works Operations Manager": "PUBLIC WORKS OPERATIONS MANAGER",
  "Recreation Activity Leader": "RECREATION ACTIVITY LEADER (R1)",
  "Recreation & Youth Svcs Manager": "RECREATION YOUTH SVCS MANAGER",
  "Registered Environmental Health Specialist": "REGISTERED ENV HEALTH SPECIALIST",
  "Senior Behavioral Health Clinician": "SENIOR BEHAVIORAL HEALTH CLINICIAN",
  "Senior Building Maintenance Supervisor": "SENIOR BUILDING MAINTENANCE SUP",
  "Senior Community Development Project Coordinator": "SENIOR COMM DEVEL PROJ COORD",
  "Senior Community Health Specialist": "SENIOR COMM HEALTH SPECIALIST",
  "Senior Drafting Technician": "SENIOR DRAFTING TECHNICIAN",
  "Senior Human Resources Analyst": "SENIOR HUMAN RESOURCES ANALYST",
  "Senior Information System Specialist": "SENIOR INFORMATION SYSTEMS SPECIALIST",
  "Senior Landscape Gardener Supervisor": "SENIOR LANDSCAPE GARDEN SUPERVISOR",
  "Senior Librarian": "SENIOR LIBRARIAN",
  "Senior Nutrition Program Supervisor": "SENIORS NUTRITION PROG SUPERVISOR",
  "Senior Solid Waste Supervisor": "SENIOR SOLID WASTE SUP",
  "Sewer Maintenance Assistant Supervisor": "SEWER MAINTENANCE ASSISTANT SUP",
  "Social Services Specialist": "SOCIAL SERVICES SPECIALIST",
  "Solid Waste/Recycling Manager": "SOLID WASTE RECYCLING MANAGER",
  "Sports Official": "SPORTS OFFICIAL",
  "Supervising Building Inspector": "SUPERIVISING BUILDING INSPECTOR",
  "Supervising Traffic Engineer": "SUPERVISING TRANSPORTATION ENGINEER",
  "Traffic Maintenance Supervisor": "TRAFFIC MAINTENANCE SUPERVISOR",
  "Traffic Maintenance Worker I": "TRAFFIC MAINTENANCE WORKER I",
  "Traffic Maintenance Worker II": "TRAFFIC MAINTENANCE WORKER II",
  "Transportation Services Coordinator": "TRANSPORTATION SVCS COORDINATOR",
  "Warehouse Operations Specialist": "WAREHOUSE OPERARATIONS SPECIALIST",
}));

function chooseRows(position, scheduleIndexes) {
  const manual = manualTitleMap.get(baseTitle(position.position_title));
  if (manual) {
    const rows = scheduleIndexes.byNormalized.get(normalizeTitle(manual)) ?? [];
    if (rows.length) return { rows, method: "manual" };
  }

  const normalized = normalizeTitle(position.position_title);
  const compact = compactTitle(position.position_title);
  const exact = scheduleIndexes.byNormalized.get(normalized);
  if (exact?.length) return { rows: exact, method: "exact_normalized" };

  const compactRows = scheduleIndexes.byCompact.get(compact);
  if (compactRows?.length) return { rows: compactRows, method: "compact_normalized" };

  if (normalized.endsWith(" I II")) {
    const base = normalized.replace(/\s+I II$/, "");
    const levelRows = [...(scheduleIndexes.byNormalized.get(`${base} I`) ?? []), ...(scheduleIndexes.byNormalized.get(`${base} II`) ?? [])];
    if (levelRows.length) return { rows: levelRows, method: "split_i_ii" };
    const variantRows = [...scheduleRowsByPrefix(`${base} I`, scheduleIndexes.scheduleRows), ...scheduleRowsByPrefix(`${base} II`, scheduleIndexes.scheduleRows)];
    if (variantRows.length) return { rows: variantRows, method: "split_i_ii_variant" };
  }

  const prefixRows = scheduleRowsByPrefix(normalized, scheduleIndexes.scheduleRows);
  if (prefixRows.length) return { rows: prefixRows, method: "prefix_variant" };

  return { rows: [], method: "unmatched" };
}

const scheduleRows = readCsvObjects(schedulePath);
const positions = readCsvObjects(positionsPath);
const scheduleIndexes = { byNormalized: new Map(), byCompact: new Map(), scheduleRows };

function scheduleRowsByPrefix(normalized, scheduleRows) {
  const rows = scheduleRows.filter((row) => {
    const scheduleNorm = normalizeTitle(row.classification_title);
    return scheduleNorm.startsWith(`${normalized} `) || normalized.startsWith(`${scheduleNorm} `);
  });
  return rows.filter((row) => {
    const scheduleNorm = normalizeTitle(row.classification_title);
    const suffix = scheduleNorm.startsWith(normalized)
      ? scheduleNorm.slice(normalized.length).trim()
      : normalized.slice(scheduleNorm.length).trim();
    return !suffix || /^\(?\d+\)?$/.test(suffix) || /^(R1|R2|40|56|CERT|REG|REGISTERED|SWN|N SWN)$/.test(suffix);
  });
}

for (const row of scheduleRows) {
  for (const [map, key] of [[scheduleIndexes.byNormalized, normalizeTitle(row.classification_title)], [scheduleIndexes.byCompact, compactTitle(row.classification_title)]]) {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  }
}

const rows = positions.map((position) => {
  const { rows: matches, method } = chooseRows(position, scheduleIndexes);
  const fte = Number(position.fy2026_adopted);
  const annualMins = matches.map((row) => Number(row.annual_min)).filter((n) => Number.isFinite(n));
  const annualMaxes = matches.map((row) => Number(row.annual_max)).filter((n) => Number.isFinite(n));
  const hourlyMins = matches.filter((row) => row.pay_basis === "H").map((row) => Number(row.min_rate));
  const hourlyMaxes = matches.filter((row) => row.pay_basis === "H").map((row) => Number(row.max_rate));
  const annualMin = annualMins.length ? Math.min(...annualMins) : null;
  const annualMax = annualMaxes.length ? Math.max(...annualMaxes) : null;
  const hourlyMin = hourlyMins.length ? Math.min(...hourlyMins) : null;
  const hourlyMax = hourlyMaxes.length ? Math.max(...hourlyMaxes) : null;

  return {
    department: position.department,
    position_title: position.position_title,
    fy2026_fte: fte,
    match_status: matches.length ? "matched" : "unmatched",
    match_method: method,
    matched_pay_schedule_titles: [...new Set(matches.map((row) => row.classification_title))].join("; "),
    matched_job_classes: [...new Set(matches.map((row) => row.job_class))].join("; "),
    matched_group_bus: [...new Set(matches.map((row) => row.group_bu))].join("; "),
    hourly_min: hourlyMin == null ? "" : hourlyMin.toFixed(4),
    hourly_max: hourlyMax == null ? "" : hourlyMax.toFixed(4),
    annual_min: annualMin ?? "",
    annual_max: annualMax ?? "",
    fte_salary_min: annualMin == null ? "" : Math.round(annualMin * fte),
    fte_salary_max: annualMax == null ? "" : Math.round(annualMax * fte),
    effective_dates: [...new Set(matches.map((row) => row.effective_date))].join("; "),
    match_note: matches.length > 1 ? "Multiple pay-schedule rows matched; range uses the lowest minimum and highest maximum across matched classifications/bargaining units." : matches.length ? "Matched to benefited pay schedule." : "No benefited pay-schedule match found.",
  };
});

const headers = [
  "department",
  "position_title",
  "fy2026_fte",
  "match_status",
  "match_method",
  "matched_pay_schedule_titles",
  "matched_job_classes",
  "matched_group_bus",
  "hourly_min",
  "hourly_max",
  "annual_min",
  "annual_max",
  "fte_salary_min",
  "fte_salary_max",
  "effective_dates",
  "match_note",
];

fs.mkdirSync("data", { recursive: true });
fs.writeFileSync(
  outputPath,
  `${headers.join(",")}\n${rows.map((row) => headers.map((h) => csvEscape(row[h])).join(",")).join("\n")}\n`,
);

const unmatchedRows = rows
  .filter((row) => row.match_status === "unmatched" && row.fy2026_fte > 0)
  .sort((a, b) => b.fy2026_fte - a.fy2026_fte || a.department.localeCompare(b.department) || a.position_title.localeCompare(b.position_title))
  .map((row) => ({
    department: row.department,
    position_title: row.position_title,
    fy2026_fte: row.fy2026_fte,
    normalized_title: normalizeTitle(row.position_title),
    note: "No benefited pay-schedule match found. Add a manual mapping in scripts/create_position_salary_ranges.mjs only when the pay-schedule equivalent is clear.",
  }));

const unmatchedHeaders = ["department", "position_title", "fy2026_fte", "normalized_title", "note"];
fs.writeFileSync(
  unmatchedOutputPath,
  `${unmatchedHeaders.join(",")}\n${unmatchedRows.map((row) => unmatchedHeaders.map((h) => csvEscape(row[h])).join(",")).join("\n")}\n`,
);

const matched = rows.filter((row) => row.match_status === "matched");
const matchedFte = matched.reduce((acc, row) => acc + row.fy2026_fte, 0);
const totalFte = rows.reduce((acc, row) => acc + row.fy2026_fte, 0);
const totalMin = matched.reduce((acc, row) => acc + Number(row.fte_salary_min || 0), 0);
const totalMax = matched.reduce((acc, row) => acc + Number(row.fte_salary_max || 0), 0);
console.log(`Wrote ${outputPath} with ${rows.length} rows.`);
console.log(`Wrote ${unmatchedOutputPath} with ${unmatchedRows.length} positive-FTE unmatched rows.`);
console.log(`Matched ${matched.length} rows / ${matchedFte.toFixed(2)} FTE of ${totalFte.toFixed(2)} FTE.`);
console.log(`Matched FY2026 base salary range: ${totalMin} to ${totalMax}.`);
