import fs from "node:fs";

const sourcePath = "data/raw/FY-2025-2026-Budget.txt";
const text = fs.readFileSync(sourcePath, "utf8");
const lines = text.split(/\r?\n/);

const startLine = 16869;
const endLine = 17282;
const categories = new Set([
  "Arts",
  "Childcare",
  "Community Facilities Improvements",
  "Community Media",
  "Disability Programs",
  "Economic Development",
  "Employment Training",
  "Health",
  "Homeless Services",
  "Housing Development & Rehabilitation",
  "Legal/Advocacy",
  "Other",
  "Recreation",
  "Seniors",
  "Youth",
]);

const numericColumns = [
  "fy2024_adopted",
  "fy2025_adopted",
  "cdbg",
  "csbg",
  "esg",
  "gf_measure_p",
  "gf_u1",
  "general_fund",
  "gf_reimagining_public_safety",
  "other_funds",
];

const manualNameCorrections = new Map([
  [16967, ["Bay Area Hispano Institute for Advancement", "Child Development Program"]],
  [16973, ["Big Oaks Learning Center Inc.", "Childcare Program"]],
  [16981, ["Nia House Learning Center", ""]],
  [16997, ["Berkeley Place", ""]],
  [16998, ["Easy Does It", ""]],
  [17039, ["Bonita House", "Berkeley Wellness Center"]],
  [17041, ["Lifelong Medical Care", "Access for Uninsured (BPC, WBFP, Uninsured, Acupuncture Detox Clinic)"]],
  [17043, ["Lifelong Medical Care", "Geriatric Care/Hypertension"]],
  [17046, ["Berkeley Unified School District", "Sugar-Sweetened Beverage"]],
  [17048, ["Sugar-Sweetened Beverage Panel of Experts", ""]],
  [17063, ["Alameda County Housing & Community Development Department", "HMIS Support"]],
  [17129, ["Options Recovery Services", "Detox Services & Day Treatment - Transitional Housing and Case Management"]],
  [17130, ["Telegraph Business Improvement District", "Berkeley Host Program"]],
  [17137, ["The Suitcase Clinic", ""]],
  [17138, ["Toolworks, Inc.", "Supportive Housing"]],
  [17173, ["Eden Council for Hope and Opportunity", ""]],
  [17183, ["Family Violence Law Center", "Domestic Violence & Homelessness Prevention Project"]],
  [17228, ["Bay Area Hispano Institute for Advancement", "Out of School Time Programs"]],
  [17230, ["Berkeley Community Scholars", ""]],
  [17231, ["Berkeley High School Bridge Program", ""]],
  [17249, ["Biotech Partners", "Biotech Academy at Berkeley High"]],
  [17250, ["Healthy Black Families", "Next Steps - Village Cultural Academy"]],
  [17260, ["McGee Ave. Baptist Church", "Voices Against Violence"]],
  [17261, ["Multicultural Institute", "Mentoring for Academic Success (MAS)"]],
  [17263, ["Pacific Center for Human Growth", "Safer Schools Project"]],
  [17265, ["RISE Program", ""]],
  [17266, ["Stiles Hall", ""]],
  [17267, ["SupplyBank.Org", "Formerly K to College"]],
  [17268, ["Through The Looking Glass", "Parenting Education and Kindergarten Readiness"]],
  [17273, ["YMCA of the East Bay", "Y-Scholars Program"]],
  [17274, ["YMCA of the East Bay", "Y-Scholars Program"]],
  [17280, ["YMCA of the East Bay", "School Readiness Program"]],
]);

function moneyValue(token) {
  if (!token || token === "-") return 0;
  const negative = /^\(.+\)$/.test(token) || token.startsWith("-");
  const n = Number(token.replace(/[$,()\s-]/g, ""));
  return negative ? -n : n;
}

function csvEscape(value) {
  const s = String(value ?? "");
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

function cleanLabel(s) {
  return s
    .replace(/\f/g, "")
    .replace(/\s+/g, " ")
    .replace(/^\$+\s*/, "")
    .trim();
}

function splitAgencyProgram(label, currentAgency) {
  if (currentAgency) return { agency: currentAgency, program: label };
  const sep = label.indexOf(" - ");
  if (sep > 0) {
    return {
      agency: label.slice(0, sep).trim(),
      program: label.slice(sep + 3).trim(),
    };
  }
  return { agency: label, program: "" };
}

function tokenMatches(line, minStart) {
  const tokens = [];
  const re = /\$?\s*(?:\(?-?\d[\d,]*\)?|-)/g;
  for (const match of line.matchAll(re)) {
    const raw = match[0].trim();
    const offset = match[0].search(/[$\d(-]/);
    const start = (match.index ?? 0) + Math.max(0, offset);
    if (start < minStart) continue;
    if (raw === "-" || /\d/.test(raw)) tokens.push({ raw, start });
  }
  return tokens;
}

function columnAnchors(line) {
  const adopted = [...line.matchAll(/Adopted/g)].map((m) => m.index ?? 0);
  if (adopted.length < 2 || !line.includes("Agency/Individual Name")) return null;
  return {
    fy2024_adopted: adopted[0],
    fy2025_adopted: adopted[1],
    cdbg: line.indexOf("CDBG"),
    csbg: line.indexOf("CSBG"),
    esg: line.indexOf("ESG"),
    gf_measure_p: line.indexOf("Measure P"),
    gf_u1: line.indexOf("U1"),
    general_fund: line.indexOf("Fund (GF)"),
    gf_reimagining_public_safety: line.indexOf("Safety"),
    other_funds: line.lastIndexOf("Funds"),
  };
}

function nearestColumn(start, anchors) {
  let best = null;
  let bestDistance = Infinity;
  for (const column of numericColumns) {
    const anchor = anchors[column];
    if (anchor == null || anchor < 0) continue;
    const distance = Math.abs(start - anchor);
    if (distance < bestDistance) {
      best = column;
      bestDistance = distance;
    }
  }
  return best;
}

const rows = [];
let anchors = null;
let category = "";
let currentAgency = "";

for (let lineNo = startLine; lineNo <= endLine; lineNo += 1) {
  const rawLine = lines[lineNo - 1] ?? "";
  const line = rawLine.replace(/\f/g, "");
  const trimmed = cleanLabel(line);
  if (!trimmed) continue;
  const maybeAnchors = columnAnchors(line);
  if (maybeAnchors) {
    anchors = maybeAnchors;
    currentAgency = "";
    continue;
  }
  if (!anchors) continue;
  if (
    trimmed.includes("City of Berkeley, California") ||
    trimmed.includes("aPPendIceS") ||
    trimmed.includes("FY 2025 Community Agency Allocations") ||
    trimmed.includes("Agency/Individual Name")
  ) continue;
  if (categories.has(trimmed)) {
    category = trimmed;
    currentAgency = "";
    continue;
  }
  if (!category) continue;

  const tokens = tokenMatches(line, Math.max(0, anchors.fy2024_adopted - 8));
  if (!tokens.length) {
    if (!/^(CHDO Programs|HTF\/CHDO|Solviing|Host Program|services|Kindegarten Readiness)$/i.test(trimmed)) {
      currentAgency = trimmed;
    }
    continue;
  }

  const firstTokenStart = Math.min(...tokens.map((t) => t.start));
  const label = cleanLabel(line.slice(0, firstTokenStart));
  if (!label || /\bTotal\b/i.test(label) || /^FY$/i.test(label) || /^TOTAL COMMUNITY AGENCY ALLOCATIONS$/i.test(label)) {
    continue;
  }

  const record = {
    service_category: category,
    agency: "",
    program: "",
    recipient_program: label,
    fy2024_adopted: 0,
    fy2025_adopted: 0,
    cdbg: 0,
    csbg: 0,
    esg: 0,
    gf_measure_p: 0,
    gf_u1: 0,
    general_fund: 0,
    gf_reimagining_public_safety: 0,
    other_funds: 0,
    source_line: lineNo,
  };

  const names = splitAgencyProgram(label, currentAgency);
  record.agency = names.agency;
  record.program = names.program;
  const manualNames = manualNameCorrections.get(lineNo);
  if (manualNames) {
    record.agency = manualNames[0];
    record.program = manualNames[1];
    record.recipient_program = manualNames[1] ? `${manualNames[0]} - ${manualNames[1]}` : manualNames[0];
  }

  for (const token of tokens) {
    const column = nearestColumn(token.start, anchors);
    if (column) record[column] = moneyValue(token.raw);
  }
  record.fy2025_funding_sources_total =
    record.cdbg +
    record.csbg +
    record.esg +
    record.gf_measure_p +
    record.gf_u1 +
    record.general_fund +
    record.gf_reimagining_public_safety +
    record.other_funds;

  rows.push(record);
}

const headers = [
  "service_category",
  "agency",
  "program",
  "recipient_program",
  "fy2024_adopted",
  "fy2025_adopted",
  "cdbg",
  "csbg",
  "esg",
  "gf_measure_p",
  "gf_u1",
  "general_fund",
  "gf_reimagining_public_safety",
  "other_funds",
  "fy2025_funding_sources_total",
  "source_line",
];

fs.mkdirSync("data", { recursive: true });
fs.writeFileSync(
  "data/community_agency_allocations.csv",
  `${headers.join(",")}\n${rows.map((row) => headers.map((h) => csvEscape(row[h])).join(",")).join("\n")}\n`,
);

const fy2025Total = rows.reduce((sum, row) => sum + row.fy2025_adopted, 0);
const sourceTotal = rows.reduce((sum, row) => sum + row.fy2025_funding_sources_total, 0);
console.log(`Wrote ${rows.length} rows to data/community_agency_allocations.csv`);
console.log(`FY2025 adopted total: ${fy2025Total}`);
console.log(`FY2025 funding-source total: ${sourceTotal}`);
