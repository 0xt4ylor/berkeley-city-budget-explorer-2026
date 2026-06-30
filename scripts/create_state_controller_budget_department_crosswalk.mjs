import fs from "node:fs";

const payrollDepartmentPath = "data/state_controller_payroll_2024_by_department.csv";
const allFundsDepartmentPath = "data/fy2026_expenditures_by_department.csv";
const staffingCompensationPath = "data/fy2026_staffing_compensation_by_department.csv";
const crosswalkOutputPath = "data/state_controller_department_crosswalk.csv";
const rollupOutputPath = "data/state_controller_payroll_2024_by_budget_department.csv";
const reviewOutputPath = "data/state_controller_department_crosswalk_review.csv";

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

function readCsvObjects(path) {
  return parseCsv(fs.readFileSync(path, "utf8"));
}

function readNameValueCsv(path) {
  return fs.readFileSync(path, "utf8").trim().split(/\r?\n/).slice(1).map((line) => {
    const idx = line.lastIndexOf(",");
    return { name: line.slice(0, idx), amount: Number(line.slice(idx + 1)) };
  });
}

function writeCsv(path, headers, rows) {
  fs.writeFileSync(path, `${headers.join(",")}\n${rows.map((row) => headers.map((h) => csvEscape(row[h])).join(",")).join("\n")}\n`);
}

function num(value) {
  return Number(value || 0) || 0;
}

function mapBudgetDepartment(label) {
  const text = label.trim();
  const lower = text.toLowerCase();
  const rules = [
    [/^(pd|police)\b|^pd\s*-/i, "Police", "prefix: Police Department"],
    [/^fd\b|^fd\s*-|^fire\b/i, "Fire & Emergency Services", "prefix: Fire Department"],
    [/^fd operations emergency medical services s-p$/i, "Fire & Emergency Services", "explicit EMS special-pay row"],
    [/^(pw|public works)\b|^pw\s*-|^pw-/i, "Public Works", "prefix: Public Works"],
    [/^pw director\b|^pw director-/i, "Public Works", "prefix: Public Works director"],
    [/^prw\b|^prw\s*-|^prw-/i, "Parks, Recreation & Waterfront", "prefix: Parks, Recreation, and Waterfront"],
    [/^plan\b|^planning\b/i, "Planning & Development", "prefix: Planning"],
    [/^hhcs\b|^hhcs-/i, "Health, Housing & Community Services", "prefix: Health, Housing & Community Services"],
    [/^bpl\b|^bpl\s*-/i, "Berkeley Public Library", "prefix: Berkeley Public Library"],
    [/^finance\b/i, "Finance", "prefix: Finance"],
    [/^it\b|^it-/i, "Information Technology", "prefix: Information Technology"],
    [/^hr\b|^hr\s*-/i, "Human Resources", "prefix: Human Resources"],
    [/^rb\b|^rb\s*-/i, "Rent Stabilization Board", "prefix: Rent Board"],
    [/^ca\b|^ca\s*-/i, "City Attorney", "prefix: City Attorney"],
    [/^cc\b|^cc\s*-/i, "City Clerk", "prefix: City Clerk"],
    [/^auditor\b|^office of the city auditor$/i, "City Auditor", "prefix/name: City Auditor"],
    [/^cmo\b|^cmo\s*-/i, "City Manager's Office", "prefix: City Manager's Office"],
    [/^cme\b|^cme\s*-/i, "City Manager's Office", "prefix likely City Manager/CMO typo"],
    [/^mayor|^council/i, "Mayor and Council", "Mayor/Council office or district"],
    [/^director of policy accountability$/i, "Police Accountability", "explicit Police Accountability department"],
    [/^non-departmental$|^non\b/i, "Non-Departmental", "explicit Non-Departmental"],
  ];
  for (const [pattern, budgetDepartment, method] of rules) {
    if (pattern.test(text)) {
      const reviewReasons = [];
      if (/police academy/i.test(text) && budgetDepartment !== "Police") reviewReasons.push("label mentions Police Academy but prefix maps to CMO");
      if (/animal services/i.test(text) && budgetDepartment === "City Manager's Office") reviewReasons.push("Animal Services sits under CMO in this export; verify against budget organization if comparing services");
      return {
        budgetDepartment,
        mapStatus: reviewReasons.length ? "review" : "mapped",
        mapMethod: method,
        mapNote: reviewReasons.join("; "),
      };
    }
  }
  return {
    budgetDepartment: "",
    mapStatus: "unmapped",
    mapMethod: "no_rule",
    mapNote: "No prefix/name rule matched this State Controller DepartmentOrSubdivision.",
  };
}

function emptyRollup(department) {
  return {
    budget_department: department,
    payroll_subdivision_count: 0,
    review_subdivision_count: 0,
    unmapped_subdivision_count: 0,
    employee_records: 0,
    position_count_sum: 0,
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
    fy2026_all_funds_budget: 0,
    fy2026_salaries_benefits: "",
    fy2026_total_fte: "",
    total_compensation_vs_all_funds_budget: "",
    total_compensation_vs_salaries_benefits: "",
    overtime_share_of_wages: "",
    retirement_health_share_of_total_compensation: "",
    mapping_status: "mapped",
    payroll_subdivision_examples: [],
  };
}

const payrollRows = readCsvObjects(payrollDepartmentPath);
const allFundsDepartments = readNameValueCsv(allFundsDepartmentPath);
const budgetDepartments = allFundsDepartments.map((row) => row.name);
const allFundsByDepartment = new Map(allFundsDepartments.map((row) => [row.name, row.amount]));
const staffingByDepartment = new Map(readCsvObjects(staffingCompensationPath).map((row) => [row.department, row]));

const crosswalkRows = payrollRows.map((row) => {
  const mapped = mapBudgetDepartment(row.department_or_subdivision);
  return {
    payroll_department_or_subdivision: row.department_or_subdivision,
    budget_department: mapped.budgetDepartment,
    map_status: mapped.mapStatus,
    map_method: mapped.mapMethod,
    map_note: mapped.mapNote,
    employee_records: row.employee_records,
    position_count: row.position_count,
    total_wages: row.total_wages,
    total_retirement_health_contribution: row.total_retirement_health_contribution,
    total_compensation: row.total_compensation,
  };
});

const rollups = new Map(budgetDepartments.map((department) => [department, emptyRollup(department)]));
for (const row of crosswalkRows) {
  const department = row.budget_department || "(unmapped)";
  if (!rollups.has(department)) rollups.set(department, emptyRollup(department));
  const target = rollups.get(department);
  const source = payrollRows.find((x) => x.department_or_subdivision === row.payroll_department_or_subdivision);
  target.payroll_subdivision_count += 1;
  if (row.map_status === "review") target.review_subdivision_count += 1;
  if (row.map_status === "unmapped") target.unmapped_subdivision_count += 1;
  target.employee_records += num(source.employee_records);
  target.position_count_sum += num(source.position_count);
  for (const field of [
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
  ]) {
    target[field] += num(source[field]);
  }
  if (target.payroll_subdivision_examples.length < 5) target.payroll_subdivision_examples.push(row.payroll_department_or_subdivision);
}

const rollupRows = [...rollups.values()].map((row) => {
  const staffing = staffingByDepartment.get(row.budget_department);
  row.fy2026_all_funds_budget = allFundsByDepartment.get(row.budget_department) ?? 0;
  row.fy2026_salaries_benefits = staffing?.fy2026_salaries_benefits ?? "";
  row.fy2026_total_fte = staffing?.fy2026_total_fte ?? "";
  row.total_compensation_vs_all_funds_budget = row.fy2026_all_funds_budget ? (row.total_compensation / row.fy2026_all_funds_budget).toFixed(4) : "";
  row.total_compensation_vs_salaries_benefits = num(row.fy2026_salaries_benefits) ? (row.total_compensation / num(row.fy2026_salaries_benefits)).toFixed(4) : "";
  row.overtime_share_of_wages = row.total_wages ? (row.overtime_pay / row.total_wages).toFixed(4) : "";
  row.retirement_health_share_of_total_compensation = row.total_compensation ? (row.total_retirement_health_contribution / row.total_compensation).toFixed(4) : "";
  row.mapping_status = row.unmapped_subdivision_count ? "unmapped_rows" : row.review_subdivision_count ? "review_rows" : "mapped";
  row.payroll_subdivision_examples = row.payroll_subdivision_examples.join("; ");
  return row;
}).sort((a, b) => b.total_compensation - a.total_compensation || a.budget_department.localeCompare(b.budget_department));

const crosswalkHeaders = [
  "payroll_department_or_subdivision",
  "budget_department",
  "map_status",
  "map_method",
  "map_note",
  "employee_records",
  "position_count",
  "total_wages",
  "total_retirement_health_contribution",
  "total_compensation",
];
const rollupHeaders = [
  "budget_department",
  "payroll_subdivision_count",
  "review_subdivision_count",
  "unmapped_subdivision_count",
  "employee_records",
  "position_count_sum",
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
  "fy2026_all_funds_budget",
  "fy2026_salaries_benefits",
  "fy2026_total_fte",
  "total_compensation_vs_all_funds_budget",
  "total_compensation_vs_salaries_benefits",
  "overtime_share_of_wages",
  "retirement_health_share_of_total_compensation",
  "mapping_status",
  "payroll_subdivision_examples",
];

writeCsv(crosswalkOutputPath, crosswalkHeaders, crosswalkRows);
writeCsv(rollupOutputPath, rollupHeaders, rollupRows);
writeCsv(reviewOutputPath, crosswalkHeaders, crosswalkRows.filter((row) => row.map_status !== "mapped"));

const totalComp = rollupRows.reduce((acc, row) => acc + num(row.total_compensation), 0);
const reviewCount = crosswalkRows.filter((row) => row.map_status === "review").length;
const unmappedCount = crosswalkRows.filter((row) => row.map_status === "unmapped").length;
console.log(`Wrote ${crosswalkOutputPath} with ${crosswalkRows.length} rows.`);
console.log(`Wrote ${rollupOutputPath} with ${rollupRows.length} rows.`);
console.log(`Wrote ${reviewOutputPath} with ${reviewCount + unmappedCount} rows.`);
console.log(`Mapped payroll compensation ${Math.round(totalComp)}; review rows ${reviewCount}; unmapped rows ${unmappedCount}.`);
