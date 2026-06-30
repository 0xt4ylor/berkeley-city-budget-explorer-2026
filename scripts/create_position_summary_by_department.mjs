import fs from "node:fs";

const inputPath = "data/raw/FY-2025-2026-Budget.txt";
const outputPath = "data/fy2026_position_summary_by_department.csv";

const departmentNameFixes = new Map([
  ["City Attorney’s Office", "City Attorney"],
  ["City Attorney's Office", "City Attorney"],
  ["City Auditor’s Office", "City Auditor"],
  ["City Auditor's Office", "City Auditor"],
  ["City Clerk’s Office", "City Clerk"],
  ["City Clerk's Office", "City Clerk"],
  ["City Manager’s Office", "City Manager's Office"],
  ["City Manager's Office", "City Manager's Office"],
  ["Finance Department", "Finance"],
  ["Fire Department", "Fire & Emergency Services"],
  ["Health, Housing & Community Services", "Health, Housing & Community Services"],
  ["Human Resources Department", "Human Resources"],
  ["Human Resources", "Human Resources"],
  ["Information Technology", "Information Technology"],
  ["Library Department", "Berkeley Public Library"],
  ["Library Services", "Berkeley Public Library"],
  ["Mayor and Council", "Mayor and Council"],
  ["Mayor & Council", "Mayor and Council"],
  ["Office of the Director of Police Accountability", "Police Accountability"],
  ["Office of the Director of Police Accountability*", "Police Accountability"],
  ["Parks, Recreation & Waterfront", "Parks, Recreation & Waterfront"],
  ["Parks Recreation & Waterfront", "Parks, Recreation & Waterfront"],
  ["Planning & Development", "Planning & Development"],
  ["Planning & Development Department", "Planning & Development"],
  ["Police Department", "Police"],
  ["Public Works", "Public Works"],
  ["Rent Stabilization Board", "Rent Stabilization Board"],
]);

const totalNameFixes = new Map([
  ["Total City Attorney", "City Attorney"],
  ["Total City Auditor’s Office", "City Auditor"],
  ["Total City Auditor's Office", "City Auditor"],
  ["Total City Clerk’s Office", "City Clerk"],
  ["Total City Clerk's Office", "City Clerk"],
  ["Total City Manager’s Office", "City Manager's Office"],
  ["Total City Manager's Office", "City Manager's Office"],
  ["Total Finance Department", "Finance"],
  ["Total Fire Department", "Fire & Emergency Services"],
  ["Total Health, Housing & Community Services", "Health, Housing & Community Services"],
  ["Total Health, Housing & Community Services", "Health, Housing & Community Services"],
  ["Total Human Resources", "Human Resources"],
  ["Total Information Technology", "Information Technology"],
  ["Total Library", "Berkeley Public Library"],
  ["Total Library Services", "Berkeley Public Library"],
  ["Total Mayor and Council", "Mayor and Council"],
  ["Total Mayor And Council", "Mayor and Council"],
  ["Total Office of the Director of Police Accountability", "Police Accountability"],
  ["Total Parks, Recreation & Waterfront", "Parks, Recreation & Waterfront"],
  ["Total Parks Recreation & Waterfront", "Parks, Recreation & Waterfront"],
  ["Total Planning & Development", "Planning & Development"],
  ["Total Planning & Development Department", "Planning & Development"],
  ["Total Police Department", "Police"],
  ["Total Public Works", "Public Works"],
  ["Total Rent Stabilization Board", "Rent Stabilization Board"],
]);

function csvEscape(value) {
  const s = String(value ?? "");
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

function cleanTitle(title) {
  return title
    .replace(/\s+\*+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseNumericRow(line) {
  const values = [...line.matchAll(/-?\d{1,4}(?:,\d{3})*(?:\.\d{2})/g)];
  if (values.length < 7) return null;
  const lastSeven = values.slice(-7);
  const title = cleanTitle(line.slice(0, lastSeven[0].index));
  if (!title) return null;
  return {
    title,
    values: lastSeven.map((m) => Number(m[0].replaceAll(",", ""))),
  };
}

function isJunkLine(line) {
  return !line ||
    line === "aPPendIceS" ||
    /^City of Berkeley, California/.test(line) ||
    /^FY 2025 and FY 2026 Position Summary/.test(line) ||
    /^(FY 2021|Actual|Adopted)\b/.test(line) ||
    /^Staffng$/.test(line) ||
    /^Notes:/.test(line) ||
    /^\*+$/.test(line) ||
    /^Project Based Position/.test(line) ||
    /^Police Review Commission has become/.test(line) ||
    /^\d+\s+Staffng/.test(line) ||
    /^\f/.test(line);
}

function normalizedDepartment(line) {
  const cleaned = cleanTitle(line);
  return departmentNameFixes.get(cleaned) ?? null;
}

function normalizedTotalDepartment(title) {
  const cleaned = cleanTitle(title);
  return totalNameFixes.get(cleaned) ?? null;
}

const text = fs.readFileSync(inputPath, "utf8");
const start = text.indexOf("FY 2025 and FY 2026 Position Summary by Department");
const end = text.indexOf("Full Time Equivalent Employee (FTE) Total", start);
if (start < 0 || end < 0) throw new Error("Could not locate position-summary appendix section.");

const lines = text.slice(start, end).split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
const records = [];
let department = null;
let lastRecord = null;
let pendingTotalTitle = null;
let pendingHeading = null;

for (const rawLine of lines) {
  const line = rawLine.replace(/\f/g, "").trim();
  if (isJunkLine(line)) continue;

  const parsed = parseNumericRow(line);
  if (parsed) {
    const parsedTitle = pendingTotalTitle ? cleanTitle(`${pendingTotalTitle} ${parsed.title}`) : parsed.title;
    pendingTotalTitle = null;
    pendingHeading = null;
    const totalDepartment = normalizedTotalDepartment(parsedTitle);
    if (totalDepartment) {
      department = null;
      lastRecord = null;
      continue;
    }
    if (!department) continue;
    const [fy2021, fy2022, fy2023, fy2024Actual, fy2024Adopted, fy2025Adopted, fy2026Adopted] = parsed.values;
    lastRecord = {
      department,
      position_title: parsedTitle,
      fy2021_actual: fy2021,
      fy2022_actual: fy2022,
      fy2023_actual: fy2023,
      fy2024_actual: fy2024Actual,
      fy2024_adopted: fy2024Adopted,
      fy2025_adopted: fy2025Adopted,
      fy2026_adopted: fy2026Adopted,
    };
    records.push(lastRecord);
    continue;
  }

  if (/^Total\b/.test(line)) {
    pendingTotalTitle = line;
    lastRecord = null;
    continue;
  }

  const headingCandidate = pendingHeading ? cleanTitle(`${pendingHeading} ${line}`) : line;
  const newDepartment = normalizedDepartment(headingCandidate) ?? normalizedDepartment(line);
  if (newDepartment) {
    department = newDepartment;
    lastRecord = null;
    pendingHeading = null;
    continue;
  }

  if (department && lastRecord) {
    lastRecord.position_title = cleanTitle(`${lastRecord.position_title} ${line}`);
  } else {
    pendingHeading = headingCandidate;
  }
}

const headers = [
  "department",
  "position_title",
  "fy2021_actual",
  "fy2022_actual",
  "fy2023_actual",
  "fy2024_actual",
  "fy2024_adopted",
  "fy2025_adopted",
  "fy2026_adopted",
];

fs.mkdirSync("data", { recursive: true });
fs.writeFileSync(
  outputPath,
  `${headers.join(",")}\n${records.map((row) => headers.map((h) => csvEscape(row[h])).join(",")).join("\n")}\n`,
);

const totals = new Map();
for (const row of records) totals.set(row.department, (totals.get(row.department) ?? 0) + row.fy2026_adopted);
console.log(`Wrote ${outputPath} with ${records.length} position rows across ${totals.size} departments.`);
console.log(`FY2026 total parsed position FTE: ${[...totals.values()].reduce((acc, x) => acc + x, 0).toFixed(2)}.`);
