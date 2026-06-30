import fs from "node:fs";

const inputPath = "data/raw/berkeley-pay-schedule-benefited-2026-03-24.txt";
const outputPath = "data/berkeley_pay_schedule_benefited.csv";

function csvEscape(value) {
  const s = String(value ?? "");
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

function parseScheduleLine(line) {
  const trimmed = line.trim();
  if (!/^\d{4}\s/.test(trimmed)) return null;
  const dateMatch = trimmed.match(/\b\d{1,2}\/\d{1,2}\/\d{4}\b/);
  if (!dateMatch) return null;

  const beforeDate = trimmed.slice(0, dateMatch.index).trim();
  const resolution = trimmed.slice(dateMatch.index + dateMatch[0].length).trim();
  const fields = beforeDate.split(/\s{2,}/).filter(Boolean);
  if (fields.length < 3) return null;

  const jobClass = fields[0];
  const classificationTitle = fields[1].replace(/\s+/g, " ").trim();
  const tail = fields.slice(2).join(" ").trim().split(/\s+/);
  const gradeIndex = tail.findIndex((token) => /^[A-Z]\d{3}$/.test(token));
  if (gradeIndex < 0) return null;

  const groupBu = tail[0] ?? "";
  const flsa = gradeIndex >= 2 ? tail[1] : "";
  const payBasis = tail[gradeIndex - 1] ?? "";
  const payGrade = tail[gradeIndex];
  const rates = tail
    .slice(gradeIndex + 1)
    .filter((token) => /^\d+\.\d+$/.test(token))
    .map(Number)
    .filter((n) => n > 0);
  if (!rates.length) return null;

  const minRate = Math.min(...rates);
  const maxRate = Math.max(...rates);
  const annualMin = payBasis === "H" ? Math.round(minRate * 2080) : Math.round(minRate);
  const annualMax = payBasis === "H" ? Math.round(maxRate * 2080) : Math.round(maxRate);

  return {
    job_class: jobClass,
    classification_title: classificationTitle,
    group_bu: groupBu,
    flsa,
    pay_basis: payBasis,
    pay_grade: payGrade,
    min_rate: minRate.toFixed(4),
    max_rate: maxRate.toFixed(4),
    annual_min: annualMin,
    annual_max: annualMax,
    effective_date: dateMatch[0],
    resolution,
  };
}

const text = fs.readFileSync(inputPath, "utf8");
const rows = text.split(/\r?\n/).map(parseScheduleLine).filter(Boolean);

const headers = [
  "job_class",
  "classification_title",
  "group_bu",
  "flsa",
  "pay_basis",
  "pay_grade",
  "min_rate",
  "max_rate",
  "annual_min",
  "annual_max",
  "effective_date",
  "resolution",
];

fs.mkdirSync("data", { recursive: true });
fs.writeFileSync(
  outputPath,
  `${headers.join(",")}\n${rows.map((row) => headers.map((h) => csvEscape(row[h])).join(",")).join("\n")}\n`,
);

console.log(`Wrote ${outputPath} with ${rows.length} benefited pay-schedule rows.`);
