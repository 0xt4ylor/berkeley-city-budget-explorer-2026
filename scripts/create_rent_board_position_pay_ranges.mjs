import fs from "node:fs";

const positionsPath = "data/rent_board_fy2026_position_detail.csv";
const schedulePath = "data/berkeley_pay_schedule_benefited.csv";
const outputPath = "data/rent_board_fy2026_position_pay_ranges.csv";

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

const titleMap = {
  "Accounting Office Specialist II": { title: "ACCOUNTING OFF SPEC II", groupBu: "UNR2", note: "Mapped to UNR2 row; pay schedule also has an MC01 row." },
  "Accounting Office Specialist III": { title: "ACCOUNTING OFF SPEC III", groupBu: "UNR2", note: "Mapped to UNR2 row; pay schedule also has an MC01 row." },
  "Administrative and Fiscal Services Manager": { title: "ADMIN FISCAL SVCS MGR", groupBu: "UNR2", note: "Mapped to UNR2 row; pay schedule also has a PEU0 row." },
  "Assistant Management Analyst": { title: "ASSISTANT MGMT ANALYST", groupBu: "UNR2", note: "Mapped to UNR2 row; pay schedule also has a CSU0 row." },
  "Administrative Staff Assistant": { title: "ADMIN STAFF ASSISTANT", groupBu: "UNR2", note: "Exact abbreviated pay-schedule title." },
  "Associate Management Analyst": { title: "ASSOCIATE MGMT ANALYST", groupBu: "UNR2", note: "Mapped to UNR2 row; pay schedule also has a CSU0 row." },
  "Associate Planner": { title: "ASSOCIATE PLANNER", groupBu: "CSU0", note: "Only benefited pay-schedule row found for this title." },
  "Digital Communications Coordinator": { title: "DIGITAL COMMUNICATIONS COORD", groupBu: "UNR2", note: "Exact abbreviated pay-schedule title." },
  "Community Development Program Coordinator": { title: "COMMUNITY DEV PROJECT COORD", groupBu: "CSU0", note: "Closest city pay-schedule title; position-detail PDF says Community Development Program Coordinator." },
  "Community Service Specialist II": { title: "COMMUNITY SVCS SPECIALIST II", groupBu: "CSU0", note: "Pay schedule abbreviates Services as SVCS." },
  "Community Service Specialist III": { title: "COMMUNITY SVCS SPECIALIST III", groupBu: "PEU1", note: "Pay schedule abbreviates Services as SVCS." },
  "Executive Director": { title: "EXECUTIVE DIRECTOR, RENT BOARD", groupBu: "UNR3", note: "Mapped to Rent Board-specific executive director row." },
  "General Counsel": { title: "GENERAL COUNSEL", groupBu: "UNR3", note: "Exact pay-schedule title." },
  "Office Specialist II": { title: "OFFICE SPECIALIST II", groupBu: "UNR2", note: "Mapped to UNR2 row; pay schedule also has an MC01 row." },
  "Office Specialist III": { title: "OFFICE SPECIALIST III", groupBu: "UNR2", note: "Mapped to UNR2 row; pay schedule also has an MC01 row." },
  "Legal Secretary": { title: "LEGAL SECRETARY", groupBu: "UNR2", note: "Exact pay-schedule title." },
  "Principal Program Manager": { title: "PRINCIPAL PROGRAM MANAGER", groupBu: "PEU0", note: "Only benefited pay-schedule row found for this title." },
  "Senior Hearing Examiner": { title: "SENIOR HEARING EXAMINER", groupBu: "PEU1", note: "Exact pay-schedule title." },
  "Senior Management Analyst": { title: "SENIOR MANAGEMENT ANALYST", groupBu: "UNR2", note: "Mapped to UNR2 row; pay schedule also has a PEU1 row." },
  "Senior Planner": { title: "SENIOR PLANNER", groupBu: "CSU0", note: "Only benefited pay-schedule row found for this title." },
  "Staff Attorney II": { title: "STAFF ATTORNEY II", groupBu: "UNR2", note: "Exact pay-schedule title." },
};

const schedule = readCsvObjects(schedulePath);
const byTitleGroup = new Map(schedule.map((row) => [`${row.classification_title}||${row.group_bu}`, row]));

const rows = readCsvObjects(positionsPath).map((position) => {
  const mapping = titleMap[position.position_title];
  const pay = mapping ? byTitleGroup.get(`${mapping.title}||${mapping.groupBu}`) : null;
  const fte = Number(position.fte);
  const annualMin = pay ? Number(pay.annual_min) : 0;
  const annualMax = pay ? Number(pay.annual_max) : 0;
  return {
    department: "Rent Stabilization Board",
    position_title: position.position_title,
    fte: fte.toFixed(2),
    pay_schedule_title: mapping?.title ?? "",
    job_class: pay?.job_class ?? "",
    group_bu: pay?.group_bu ?? "",
    flsa: pay?.flsa ?? "",
    pay_basis: pay?.pay_basis ?? "",
    pay_grade: pay?.pay_grade ?? "",
    hourly_min: pay?.pay_basis === "H" ? pay.min_rate : "",
    hourly_max: pay?.pay_basis === "H" ? pay.max_rate : "",
    annual_min: annualMin || "",
    annual_max: annualMax || "",
    fte_annual_min: annualMin ? Math.round(annualMin * fte) : "",
    fte_annual_max: annualMax ? Math.round(annualMax * fte) : "",
    effective_date: pay?.effective_date ?? "",
    match_note: mapping?.note ?? "No mapping defined.",
    source_document: position.source_document,
    source_note: position.source_note,
  };
});

const headers = [
  "department",
  "position_title",
  "fte",
  "pay_schedule_title",
  "job_class",
  "group_bu",
  "flsa",
  "pay_basis",
  "pay_grade",
  "hourly_min",
  "hourly_max",
  "annual_min",
  "annual_max",
  "fte_annual_min",
  "fte_annual_max",
  "effective_date",
  "match_note",
  "source_document",
  "source_note",
];

fs.mkdirSync("data", { recursive: true });
fs.writeFileSync(
  outputPath,
  `${headers.join(",")}\n${rows.map((row) => headers.map((h) => csvEscape(row[h])).join(",")).join("\n")}\n`,
);

const totalFte = rows.reduce((acc, row) => acc + Number(row.fte), 0);
const totalMin = rows.reduce((acc, row) => acc + Number(row.fte_annual_min || 0), 0);
const totalMax = rows.reduce((acc, row) => acc + Number(row.fte_annual_max || 0), 0);
console.log(`Wrote ${outputPath} with ${rows.length} rows.`);
console.log(`Rent Board position-detail FTE: ${totalFte.toFixed(2)}; annual salary range: ${totalMin} to ${totalMax}.`);
