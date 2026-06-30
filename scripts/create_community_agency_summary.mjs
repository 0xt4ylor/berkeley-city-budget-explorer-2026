import fs from "node:fs";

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

function readCsv(path) {
  const [headerLine, ...lines] = fs.readFileSync(path, "utf8").trim().split(/\r?\n/);
  const headers = parseCsvLine(headerLine);
  return lines.map((line) => Object.fromEntries(parseCsvLine(line).map((value, i) => [headers[i], value])));
}

function csvEscape(value) {
  const text = String(value ?? "");
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const rows = readCsv("data/community_agency_allocations.csv");
const agencies = new Map();

for (const row of rows) {
  const agency = row.agency || row.recipient_program;
  if (!agencies.has(agency)) {
    agencies.set(agency, {
      agency,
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
      program_count: 0,
      service_categories: new Set(),
      programs: new Set(),
    });
  }
  const out = agencies.get(agency);
  for (const field of [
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
  ]) {
    out[field] += Number(row[field] || 0);
  }
  out.program_count += 1;
  if (row.service_category) out.service_categories.add(row.service_category);
  if (row.program) out.programs.add(row.program);
}

const outputRows = [...agencies.values()]
  .sort((a, b) => b.fy2025_adopted - a.fy2025_adopted || a.agency.localeCompare(b.agency))
  .map((row) => ({
    agency: row.agency,
    fy2024_adopted: row.fy2024_adopted,
    fy2025_adopted: row.fy2025_adopted,
    cdbg: row.cdbg,
    csbg: row.csbg,
    esg: row.esg,
    gf_measure_p: row.gf_measure_p,
    gf_u1: row.gf_u1,
    general_fund: row.general_fund,
    gf_reimagining_public_safety: row.gf_reimagining_public_safety,
    other_funds: row.other_funds,
    program_count: row.program_count,
    service_categories: [...row.service_categories].sort().join("; "),
    programs: [...row.programs].sort().join("; "),
  }));

const headers = Object.keys(outputRows[0] ?? {
  agency: "",
  fy2024_adopted: "",
  fy2025_adopted: "",
  cdbg: "",
  csbg: "",
  esg: "",
  gf_measure_p: "",
  gf_u1: "",
  general_fund: "",
  gf_reimagining_public_safety: "",
  other_funds: "",
  program_count: "",
  service_categories: "",
  programs: "",
});

fs.writeFileSync(
  "data/community_agency_allocations_by_agency.csv",
  [
    headers.join(","),
    ...outputRows.map((row) => headers.map((header) => csvEscape(row[header])).join(",")),
  ].join("\n") + "\n"
);

console.log(`Wrote data/community_agency_allocations_by_agency.csv with ${outputRows.length} agencies.`);
console.log(`FY 2025 total: ${outputRows.reduce((acc, row) => acc + row.fy2025_adopted, 0)}`);
