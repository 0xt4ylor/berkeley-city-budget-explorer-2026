import fs from "node:fs";

const inputPath = "data/raw/payroll/berkeley_state_controller_exp_employees_2024.csv";
const departmentOutputPath = "data/state_controller_payroll_2024_by_department.csv";
const positionOutputPath = "data/state_controller_payroll_2024_by_position.csv";

function csvEscape(value) {
  const s = String(value ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (c === '"') {
      if (quoted && s[i + 1] === '"') {
        field += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
    } else if (c === "," && !quoted) {
      row.push(field);
      field = "";
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && s[i + 1] === "\n") i += 1;
      row.push(field);
      if (row.some((x) => x !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += c;
    }
  }
  if (field || row.length) {
    row.push(field);
    if (row.some((x) => x !== "")) rows.push(row);
  }
  const headers = rows.shift();
  return rows.map((values) => Object.fromEntries(headers.map((h, i) => [h, values[i] ?? ""])));
}

function num(value) {
  return Number(String(value ?? "").replaceAll(",", "")) || 0;
}

function bucket() {
  return {
    employee_records: 0,
    regular_pay: 0,
    overtime_pay: 0,
    lump_sum_pay: 0,
    other_pay: 0,
    total_wages: 0,
    defined_benefit_plan_contribution: 0,
    employees_retirement_cost_covered: 0,
    deferred_compensation_plan: 0,
    health_dental_vision: 0,
    total_retirement_health_contribution: 0,
    total_compensation: 0,
    min_position_salary_min: null,
    max_position_salary_max: null,
  };
}

function addPay(target, row) {
  target.employee_records += 1;
  target.regular_pay += num(row.RegularPay);
  target.overtime_pay += num(row.OvertimePay);
  target.lump_sum_pay += num(row.LumpSumPay);
  target.other_pay += num(row.OtherPay);
  target.total_wages += num(row.TotalWages);
  target.defined_benefit_plan_contribution += num(row.DefinedBenefitPlanContribution);
  target.employees_retirement_cost_covered += num(row.EmployeesRetirementCostCovered);
  target.deferred_compensation_plan += num(row.DeferredCompensationPlan);
  target.health_dental_vision += num(row.HealthDentalVision);
  target.total_retirement_health_contribution += num(row.TotalRetirementAndHealthContribution);
  target.total_compensation = target.total_wages + target.total_retirement_health_contribution;
  const minSalary = num(row.MinPositionSalary);
  const maxSalary = num(row.MaxPositionSalary);
  if (minSalary) target.min_position_salary_min = target.min_position_salary_min == null ? minSalary : Math.min(target.min_position_salary_min, minSalary);
  if (maxSalary) target.max_position_salary_max = target.max_position_salary_max == null ? maxSalary : Math.max(target.max_position_salary_max, maxSalary);
}

function writeCsv(path, headers, rows) {
  fs.writeFileSync(path, `${headers.join(",")}\n${rows.map((row) => headers.map((h) => csvEscape(row[h])).join(",")).join("\n")}\n`);
}

const rows = parseCsv(fs.readFileSync(inputPath, "utf8"));
const byDepartment = new Map();
const byPosition = new Map();

for (const row of rows) {
  const department = row.DepartmentOrSubdivision || "(blank)";
  const position = row.Position || "(blank)";
  if (!byDepartment.has(department)) byDepartment.set(department, { year: row.Year, department_or_subdivision: department, ...bucket(), position_count: new Set() });
  if (!byPosition.has(position)) byPosition.set(position, { year: row.Year, position, ...bucket(), department_count: new Set() });
  const departmentBucket = byDepartment.get(department);
  const positionBucket = byPosition.get(position);
  departmentBucket.position_count.add(position);
  positionBucket.department_count.add(department);
  addPay(departmentBucket, row);
  addPay(positionBucket, row);
}

const moneyFields = [
  "regular_pay",
  "overtime_pay",
  "lump_sum_pay",
  "other_pay",
  "total_wages",
  "defined_benefit_plan_contribution",
  "employees_retirement_cost_covered",
  "deferred_compensation_plan",
  "health_dental_vision",
  "total_retirement_health_contribution",
  "total_compensation",
  "min_position_salary_min",
  "max_position_salary_max",
];

const departmentRows = [...byDepartment.values()].map((row) => ({
  ...row,
  position_count: row.position_count.size,
}));
const positionRows = [...byPosition.values()].map((row) => ({
  ...row,
  department_count: row.department_count.size,
}));
for (const row of [...departmentRows, ...positionRows]) {
  for (const field of moneyFields) row[field] = row[field] == null ? "" : Math.round(row[field]);
}

departmentRows.sort((a, b) => b.total_compensation - a.total_compensation || a.department_or_subdivision.localeCompare(b.department_or_subdivision));
positionRows.sort((a, b) => b.total_compensation - a.total_compensation || a.position.localeCompare(b.position));

fs.mkdirSync("data", { recursive: true });
writeCsv(departmentOutputPath, ["year", "department_or_subdivision", "employee_records", "position_count", ...moneyFields], departmentRows);
writeCsv(positionOutputPath, ["year", "position", "employee_records", "department_count", ...moneyFields], positionRows);

const total = rows.reduce((acc, row) => {
  addPay(acc, row);
  return acc;
}, bucket());
console.log(`Wrote ${departmentOutputPath} with ${departmentRows.length} rows.`);
console.log(`Wrote ${positionOutputPath} with ${positionRows.length} rows.`);
console.log(`State Controller 2024 payroll rows: ${rows.length}; total wages ${Math.round(total.total_wages)}; total compensation ${Math.round(total.total_compensation)}.`);
