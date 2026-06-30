import fs from "node:fs";

const model = JSON.parse(fs.readFileSync("data/budget_model.json", "utf8"));
const records = model.records;
const staffing = records.filter((r) => r.basis === "staffing" && r.dimension === "fte_by_department");
const salaryBenefits = new Map(records
  .filter((r) => r.basis === "all_funds" && r.dimension === "types" && r.name === "Salaries & Benefits")
  .map((r) => [r.department, r.amount]));

function csvEscape(value) {
  const s = String(value ?? "");
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

const rows = staffing.map((row) => {
  const salariesBenefits = salaryBenefits.get(row.department) ?? 0;
  return {
    department: row.department,
    fy2026_total_fte: row.total_fte,
    fy2026_general_fund_fte: row.general_fund_fte,
    fy2026_other_funds_fte: row.other_funds_fte,
    fy2026_salaries_benefits: salariesBenefits,
    fy2026_salaries_benefits_per_fte: row.total_fte && salariesBenefits ? Math.round(salariesBenefits / row.total_fte) : "",
    salary_benefits_parse_status: salariesBenefits ? "parsed" : "not_parsed",
  };
}).sort((a, b) => {
  const av = Number(a.fy2026_salaries_benefits_per_fte) || -1;
  const bv = Number(b.fy2026_salaries_benefits_per_fte) || -1;
  return bv - av;
});

const headers = [
  "department",
  "fy2026_total_fte",
  "fy2026_general_fund_fte",
  "fy2026_other_funds_fte",
  "fy2026_salaries_benefits",
  "fy2026_salaries_benefits_per_fte",
  "salary_benefits_parse_status",
];

fs.mkdirSync("data", { recursive: true });
fs.writeFileSync(
  "data/fy2026_staffing_compensation_by_department.csv",
  `${headers.join(",")}\n${rows.map((row) => headers.map((h) => csvEscape(row[h])).join(",")).join("\n")}\n`,
);

const totalFte = rows.reduce((sum, row) => sum + Number(row.fy2026_total_fte), 0);
const parsedSalariesBenefits = rows.reduce((sum, row) => sum + Number(row.fy2026_salaries_benefits), 0);
console.log(`Wrote data/fy2026_staffing_compensation_by_department.csv with ${rows.length} rows.`);
console.log(`FY2026 FTE: ${totalFte.toFixed(2)}; parsed Salaries & Benefits: ${parsedSalariesBenefits}.`);
