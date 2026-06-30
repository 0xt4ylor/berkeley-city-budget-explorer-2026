import fs from "node:fs";

const FY = 2026;
const SCENARIO = "adopted";

function readNameValueCsv(path) {
  return fs.readFileSync(path, "utf8").trim().split(/\r?\n/).slice(1).map((line) => {
    const idx = line.lastIndexOf(",");
    return { name: line.slice(0, idx), amount: Number(line.slice(idx + 1)) };
  });
}

function readGeneralFundCsv(path) {
  return fs.readFileSync(path, "utf8").trim().split(/\r?\n/).slice(1).map((line) => {
    const parts = line.split(",");
    return {
      name: parts.slice(0, -2).join(","),
      fy2024: Number(parts.at(-2)),
      amount: Number(parts.at(-1)),
    };
  });
}

function readFundCategoryCsv(path) {
  return fs.readFileSync(path, "utf8").trim().split(/\r?\n/).slice(1).map((line) => {
    const [fundType, category, amount] = line.split(",");
    return { fundType, category, amount: Number(amount) };
  });
}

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
  const [headerLine, ...rows] = fs.readFileSync(path, "utf8").trim().split(/\r?\n/);
  const headers = parseCsvLine(headerLine);
  return rows.map((line) => Object.fromEntries(parseCsvLine(line).map((value, i) => [headers[i], value])));
}

function cleanMoney(value) {
  if (!value || value === "-" || value === "–" || value === "—") return 0;
  const negative = /^\(.+\)$/.test(value) || value.startsWith("-");
  const n = Number(value.replace(/[(),-]/g, ""));
  return negative ? -n : n;
}

function parseSummaryLine(line) {
  const parts = line.trim().split(/\s{2,}(?=[()\-–—\d])/);
  if (parts.length < 2) return null;
  const name = parts[0].trim();
  const values = parts.slice(1).flatMap((part) => part.trim().split(/\s+/)).filter(Boolean);
  if (!name || !values.length) return null;
  return [name, cleanMoney(values.at(-1))];
}

function parseFinancialSummary(summaryName, departmentName) {
  const text = fs.readFileSync("data/raw/FY-2025-2026-Budget.txt", "utf8");
  const start = text.indexOf(`${summaryName} Financial Summary`);
  if (start < 0) return null;
  const end = text.indexOf("\f", start + 1);
  const lines = text.slice(start, end).split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const detail = { types: [], divisions: [], funds: [] };
  let section = null;

  for (const line of lines) {
    if (/^By Type:/.test(line)) {
      section = "types";
      continue;
    }
    if (/^By Division:/.test(line) || /^By Dept\/Division:/.test(line)) {
      section = "divisions";
      continue;
    }
    if (/^By Fund:/.test(line)) {
      section = "funds";
      continue;
    }
    if (!section) continue;
    if (line.startsWith("*") || line.includes("Includes approved department requests")) break;
    if (/^(EXPENDITURES|FY 2022|Actual|Adopted|Total Expenditures|Annual Percentage Change)/.test(line)) continue;
    if (/^\d[\d,\s-]*$/.test(line)) continue;

    const parsed = parseSummaryLine(line);
    if (!parsed) continue;
    const [name, amount] = parsed;
    if (!name || amount === 0 && /^Adopted Tier 1 Funding/.test(name) === false && section !== "divisions") continue;
    detail[section].push([normalizeSummaryName(name, departmentName, section), amount]);
  }

  return detail;
}

function normalizeSummaryName(name, department, section) {
  const fixes = {
    "GF - Discreationary": "GF - Discretionary",
    "Eeo & Diversity": "EEO & Diversity",
    "Office of HR Director": "Office of Human Resources Director",
    "Office of IT Director": "Office of Information Technology Director",
    "Office of Plan. & Dev Dir": "Office of Planning & Development Director",
    "Office of the Fire Chief": "Office of Fire Chief",
    "Office of the Police Chief": "Office of Police Chief",
    "PW - Office of PW Director": "Office of Public Works Director",
    "PW - Transportation": "Transportation",
    "PW - General Engineering": "General Engineering",
    "PW - Facilities Mgmt": "Facilities Management",
    "PW - Streets & Sanitation": "Streets & Sanitation",
    "PW - Equipment Management": "Equipment Management",
    "PW - Zero Waste": "Zero Waste",
    "PRW - Director": "PRW Director",
    "PRW - Parks": "PRW Parks",
    "PRW - Recreation": "PRW Recreation",
    "PRW - Waterfront": "PRW Waterfront",
    "PRW - Capital Improvement": "PRW Capital Improvement",
    "Housing & Community Svc": "Housing & Community Services",
    "Economic Development 250 Econ": "Economic Development Admin",
    "Mental Health State Aid Realig": "Mental Health State Aid Realignment",
    "One-Time Grant:No Cap Exp": "One-Time Grant: No Capital Expense",
  };
  let cleaned = fixes[name] ?? name;
  cleaned = cleaned.replace(/\s+/g, " ").trim();
  if (/^Adopted Tier/.test(cleaned)) cleaned = "Adopted Tier 1 Funding";
  if (department === "Mayor and Council" && /^District [1-8]\b/.test(cleaned)) cleaned = cleaned.match(/^District [1-8]\b/)[0];
  if (section === "funds") cleaned = cleaned.replace(/\bMeas T\b/, "Measure T1");
  return cleaned;
}

function mergeDetails(base, extra) {
  const merged = structuredClone(base ?? {});
  for (const [department, detail] of Object.entries(extra)) {
    merged[department] = {
      ...(merged[department] ?? {}),
      ...detail,
    };
  }
  return merged;
}

const allFundsChange = [
  ["Mayor and Council", 4772191, 5975686],
  ["City Auditor", 3231099, 3838168],
  ["Rent Stabilization Board", 8056460, 8597595],
  ["Police Accountability", 1142593, 1524120],
  ["City Manager's Office", 16889185, 18383457],
  ["Berkeley Public Library", 25024424, 29606293],
  ["City Attorney", 8106984, 9425305],
  ["City Clerk", 3159486, 3576397],
  ["Finance", 10607144, 11963574],
  ["Human Resources", 5442688, 6198864],
  ["Information Technology", 22237720, 23651297],
  ["Health, Housing & Community Services", 99683536, 138029239],
  ["Parks, Recreation & Waterfront", 53739243, 47713333],
  ["Planning & Development", 31267165, 33268672],
  ["Public Works", 188326169, 181881632],
  ["Police", 88188160, 94797598],
  ["Fire & Emergency Services", 62316808, 73060880],
  ["Non-Departmental", 101173999, 91525011],
];

const gfDivisionsByDepartment = {
  "Mayor and Council": [
    ["Mayor", 1535075],
    ["District 1", 394843],
    ["District 2", 394843],
    ["District 3", 394843],
    ["District 4", 394843],
    ["District 5", 394843],
    ["District 6", 394843],
    ["District 7", 394843],
    ["District 8", 394843],
    ["Council Offices", 1281869],
  ],
  "City Auditor": [
    ["Office of City Auditor", 760257],
    ["Performance Audit", 1175860],
    ["Payroll Audit", 1798498],
  ],
  "Rent Stabilization Board": [
    ["Office of the Director", 0, "FY 2026 General Fund support is zero; the department still has all-funds spending from non-General-Fund sources."],
  ],
  "Police Accountability": [
    ["Undefined", 1524120],
  ],
  "City Manager's Office": [
    ["Administration", 4704656],
    ["Neighborhood Services", 2070711],
    ["Animal Services", 2474032],
    ["Budget & Fiscal Management", 1237320],
    ["Economic Development Admin", 3832775],
    ["2020 Vision", 272335],
    ["Police Review Commission", 0],
  ],
  "City Attorney": [
    ["Administration", 778621],
    ["Legal Advice & Litigation", 4883646],
  ],
  "City Clerk": [
    ["Operations", 2412777],
    ["Record Management", 133600],
    ["Regular Elections", 372152],
    ["Administration", 0],
  ],
  "Finance": [
    ["Office of Finance Director", 1848478],
    ["Treasury", 2491442],
    ["Accounting", 2115188],
    ["Revenue Collection", 1884455],
    ["General Services", 1075702],
  ],
  "Human Resources": [
    ["Office of Human Resources Director", 695172],
    ["Personnel/Admin Services", 2277629],
    ["Employee Relations", 796759],
    ["EEO & Diversity", 269249],
    ["Training & Development", 35000],
    ["Safety", 0],
  ],
  "Information Technology": [
    ["Office of Information Technology Director", 93800],
    ["Enterprise and Business Solutions", 330750],
    ["Infrastructure and Security", 1156210],
  ],
  "Health, Housing & Community Services": [
    ["Office of HHCS Director", 7219739],
    ["Environmental Health", 1619770],
    ["Mental Health", 1515686],
    ["Housing & Community Services", 10583505],
    ["Aging Services", 3620058],
    ["Public Health", 4880486],
    ["Community Funding", 3843774],
  ],
  "Parks, Recreation & Waterfront": [
    ["PRW Director", 1683760],
    ["PRW Parks", 450000],
    ["PRW Recreation", 7586060],
    ["PRW Waterfront", 0],
    ["PRW Capital Improvement", 0],
  ],
  "Planning & Development": [
    ["Office of Planning & Development Director", 686134],
    ["Toxics Management", 242721],
    ["Energy & Sustainable Development", 1023066],
    ["Land Use Planning", 1713992],
    ["Building & Safety", 137032],
  ],
  "Public Works": [
    ["Office of Public Works Director", 665298],
    ["Transportation", 2798311],
    ["General Engineering", 698044],
    ["Facilities Management", 828845],
    ["Streets & Sanitation", 2219129],
  ],
  "Police": [
    ["Office of Police Chief", -2074429, "Negative budget line shown in the source table, likely reflecting internal allocations, savings, or contra-expense presentation."],
    ["Police Operations", 52715497],
    ["Police Investigations", 16701563],
    ["Professional Standards", 4009183],
    ["Support Services", 18497399],
  ],
  "Fire & Emergency Services": [
    ["Office of Fire Chief", 3663839],
    ["Fire Operations", 43009996],
    ["Fire Prevention", 1764091],
    ["Special Operations/OES", 190195],
  ],
  "Non-Departmental": [
    ["Non-Departmental", 54151147],
    ["Emergency Operations", 0],
  ],
  "Other General Fund": [
    ["General Fund Payroll Deduction Trust", 750000],
    ["U1 Housing", 5798189],
    ["Catastrophic Leave", 0],
    ["Climate Equity Action", 0],
    ["General Fund Catastrophic Reserves", 0],
  ],
};

const allFundsDetails = {
  "Health, Housing & Community Services": {
    divisions: [
      ["Housing & Community Services", 75290478, "Affordable housing, homelessness services, shelter, permanent housing support, community agency funding, and Shelter + Care."],
      ["Mental Health", 25908203, "Medi-Cal mental health services, assessment and linkage, treatment, Mobile Crisis Team, and crisis phone lines."],
      ["Office of HHCS Director", 11858970, "Department leadership, policy, administration, fiscal oversight, public health officer unit, and commission/community coordination."],
      ["Public Health", 11856656, "Health equity, public health planning/reporting, family and community health services, public health nursing, and disease prevention."],
      ["Aging Services", 6476695, "Senior services, nutrition, supportive social services, and aging-related programs."],
      ["Community Funding", 3857049, "Community agency allocations and related pass-through funding."],
      ["Environmental Health", 2781188, "Health-code enforcement, inspections, unhealthy building/neighborhood complaints, and nuisance abatement."],
      ["Adopted Tier 1 Funding", 776538, "Approved department requests and Council budget referrals shown in the HHCS financial summary."],
    ],
    types: [
      ["Salaries & Benefits", 51487206],
      ["Services & Materials", 34498527],
      ["Capital Outlay", 470834],
      ["Internal Services & All Other", 51572672],
      ["Adopted Tier 1 Funding", 776538],
    ],
    funds: [
      ["GF - Discretionary", 33283018],
      ["Affordable Housing Mitigation", 28708619],
      ["Mental Health Service Act", 11581045],
      ["Operating Grants - State", 7974529],
      ["Health (Short/Doyle)", 7552479],
      ["Shelter+Care HUD", 6693929],
      ["Measure O - Affordable Housing", 6445567],
      ["Mental Health State Aid Realignment", 5367256],
      ["U1 - Housing", 4825923],
      ["CDBG", 4418423],
      ["One-Time Grant: No Capital Expense", 2335379],
      ["Health (General)", 2482390],
      ["All other HHCS funds", 15343041],
    ],
  },
  "Public Works": {
    divisions: [
      ["General Engineering", 53867758],
      ["Zero Waste", 47659683],
      ["Transportation", 21286181],
      ["Streets & Sanitation", 19130391],
      ["Facilities Management", 15421840],
      ["Equipment Management", 14662339],
      ["Office of Public Works Director", 9853443],
    ],
    types: [
      ["Salaries & Benefits", 68485625],
      ["Services & Materials", 40684914],
      ["Capital Outlay", 52811558],
      ["Internal Services & All Other", 19899538],
    ],
  },
};

const parsedSummaryMap = {
  "City Attorney": "City Attorney",
  "City Auditor": "City Auditor",
  "City Clerk": "City Clerk",
  "City Manager's Office": "City Manager’s Office",
  "Finance": "Finance",
  "Fire & Emergency Services": "Fire & Emergency Services",
  "Human Resources": "Human Resources",
  "Information Technology": "Information Technology",
  "Mayor and Council": "Mayor and Council",
  "Planning & Development": "Planning & Development",
  "Police": "Police",
  "Police Accountability": "Police Accountability",
  "Parks, Recreation & Waterfront": "Parks, Recreation & Waterfront",
  "Public Works": "Public Works",
};

const parsedAllFundsDetails = {};
for (const [department, summaryName] of Object.entries(parsedSummaryMap)) {
  const parsed = parseFinancialSummary(summaryName, department);
  if (parsed) parsedAllFundsDetails[department] = parsed;
}

const completeAllFundsDetails = mergeDetails(allFundsDetails, parsedAllFundsDetails);

const records = [];

function add(record) {
  records.push({
    fiscal_year: FY,
    scenario: SCENARIO,
    ...record,
  });
}

const allFundsDepartments = readNameValueCsv("data/fy2026_expenditures_by_department.csv");
const gfDepartments = readGeneralFundCsv("data/fy2026_general_fund_by_department.csv");
const fundCategoryRows = readFundCategoryCsv("data/fy2026_expenditure_by_fund_category.csv");
const nonDeptFunds = readNameValueCsv("data/fy2026_non_departmental_by_fund.csv");
const nonDeptTypes = readNameValueCsv("data/fy2026_non_departmental_by_type.csv");
const communityAgencyRows = fs.existsSync("data/community_agency_allocations.csv")
  ? readCsvObjects("data/community_agency_allocations.csv")
  : [];
const communityAgencySummaryRows = fs.existsSync("data/community_agency_allocations_by_agency.csv")
  ? readCsvObjects("data/community_agency_allocations_by_agency.csv")
  : [];
const hspeProgramRows = fs.existsSync("data/hspe/homeless_program_descriptions_2026-05-04.csv")
  ? readCsvObjects("data/hspe/homeless_program_descriptions_2026-05-04.csv")
  : [];
const hspeMeasurePForecastRows = fs.existsSync("data/hspe/measure_p_forecast_2026-05-06.csv")
  ? readCsvObjects("data/hspe/measure_p_forecast_2026-05-06.csv")
  : [];
const hspeMotelRows = fs.existsSync("data/hspe/motel_emergency_shelter_expiring_2026-05-06.csv")
  ? readCsvObjects("data/hspe/motel_emergency_shelter_expiring_2026-05-06.csv")
  : [];
const staffingRows = fs.existsSync("data/fy2026_fte_by_department.csv")
  ? readCsvObjects("data/fy2026_fte_by_department.csv")
  : [];
const positionSummaryRows = fs.existsSync("data/fy2026_position_summary_by_department.csv")
  ? readCsvObjects("data/fy2026_position_summary_by_department.csv")
  : [];
const positionSalaryRows = fs.existsSync("data/fy2026_position_salary_ranges_by_department.csv")
  ? readCsvObjects("data/fy2026_position_salary_ranges_by_department.csv")
  : [];
const positionPayRows = fs.existsSync("data/rent_board_fy2026_position_pay_ranges.csv")
  ? readCsvObjects("data/rent_board_fy2026_position_pay_ranges.csv")
  : [];
const payrollDepartmentRows = fs.existsSync("data/state_controller_payroll_2024_by_department.csv")
  ? readCsvObjects("data/state_controller_payroll_2024_by_department.csv")
  : [];
const payrollPositionRows = fs.existsSync("data/state_controller_payroll_2024_by_position.csv")
  ? readCsvObjects("data/state_controller_payroll_2024_by_position.csv")
  : [];
const payrollBudgetDepartmentRows = fs.existsSync("data/state_controller_payroll_2024_by_budget_department.csv")
  ? readCsvObjects("data/state_controller_payroll_2024_by_budget_department.csv")
  : [];
const payrollCrosswalkReviewRows = fs.existsSync("data/state_controller_department_crosswalk_review.csv")
  ? readCsvObjects("data/state_controller_department_crosswalk_review.csv")
  : [];
const allFundsHistory = new Map(allFundsChange.map(([name, fy2024, fy2026]) => [name, { fy2024, fy2026 }]));

for (const row of allFundsDepartments) {
  const history = allFundsHistory.get(row.name);
  add({
    basis: "all_funds",
    level: "department",
    dimension: "department",
    name: row.name,
    department: row.name,
    amount: row.amount,
    fy2024_adopted: history?.fy2024 ?? null,
    source_table: "Summary of Expenditures by Department - All Funds",
  });
}

for (const row of gfDepartments) {
  add({
    basis: "general_fund",
    level: "department",
    dimension: "department",
    name: row.name,
    department: row.name,
    amount: row.amount,
    fy2024_adopted: row.fy2024,
    source_table: "Summary of Expenditures by Department - General Fund",
    note: row.name === "Rent Stabilization Board" ? "FY 2026 General Fund amount is zero. The all-funds table still reports Rent Stabilization Board spending from other fund sources." : "",
  });
}

for (const [department, divisions] of Object.entries(gfDivisionsByDepartment)) {
  for (const [name, amount, note = ""] of divisions) {
    add({
      basis: "general_fund",
      level: "division",
      dimension: "divisions",
      department,
      parent: department,
      name,
      amount,
      source_table: "General Fund Expenditures by Division",
      note,
    });
  }
}

for (const [department, detail] of Object.entries(completeAllFundsDetails)) {
  for (const [dimension, rows] of Object.entries(detail)) {
    for (const [name, amount, note = ""] of rows) {
      add({
        basis: "all_funds",
        level: dimension.slice(0, -1),
        dimension,
        department,
        parent: department,
        name,
        amount,
        source_table: `${department} Financial Summary`,
        note,
      });
    }
  }
}

for (const row of nonDeptFunds) {
  add({
    basis: "all_funds",
    level: "fund",
    dimension: "funds",
    department: "Non-Departmental",
    parent: "Non-Departmental",
    name: row.name,
    amount: row.amount,
    source_table: "Non-Departmental Financial Summary by Fund",
  });
}

for (const row of nonDeptTypes) {
  add({
    basis: "all_funds",
    level: "type",
    dimension: "types",
    department: "Non-Departmental",
    parent: "Non-Departmental",
    name: row.name,
    amount: row.amount,
    source_table: "Non-Departmental Financial Summary by Type",
  });
}

for (const row of fundCategoryRows) {
  add({
    basis: "all_funds",
    level: "category",
    dimension: "fund_type_to_category",
    parent: row.fundType,
    fund_type: row.fundType,
    name: row.category,
    amount: row.amount,
    source_table: "Expenditure by Category and Fund Type Fiscal Year 2026",
  });
}

for (const row of communityAgencyRows) {
  add({
    fiscal_year: 2025,
    basis: "community_agencies",
    level: "allocation",
    dimension: "community_agency_allocations",
    service_category: row.service_category,
    agency: row.agency,
    program: row.program,
    name: row.recipient_program,
    amount: Number(row.fy2025_adopted),
    fy2024_adopted: Number(row.fy2024_adopted),
    cdbg: Number(row.cdbg),
    csbg: Number(row.csbg),
    esg: Number(row.esg),
    gf_measure_p: Number(row.gf_measure_p),
    gf_u1: Number(row.gf_u1),
    general_fund: Number(row.general_fund),
    gf_reimagining_public_safety: Number(row.gf_reimagining_public_safety),
    other_funds: Number(row.other_funds),
    source_line: Number(row.source_line),
    source_table: "FY 2025 Adopted Community Agency Allocations",
    note: "FY 2025 allocation from the community agency appendix. The budget states FY 2026-2028 amounts may be adjusted based on available funds.",
  });
}

for (const row of communityAgencySummaryRows) {
  add({
    fiscal_year: 2025,
    basis: "community_agencies",
    level: "agency",
    dimension: "community_agency_rollups",
    agency: row.agency,
    name: row.agency,
    amount: Number(row.fy2025_adopted),
    fy2024_adopted: Number(row.fy2024_adopted),
    cdbg: Number(row.cdbg),
    csbg: Number(row.csbg),
    esg: Number(row.esg),
    gf_measure_p: Number(row.gf_measure_p),
    gf_u1: Number(row.gf_u1),
    general_fund: Number(row.general_fund),
    gf_reimagining_public_safety: Number(row.gf_reimagining_public_safety),
    other_funds: Number(row.other_funds),
    program_count: Number(row.program_count),
    service_categories: row.service_categories,
    programs: row.programs,
    source_table: "FY 2025 Adopted Community Agency Allocations, rolled up by agency",
    source_file: "data/community_agency_allocations_by_agency.csv",
    evidence_type: "official_budget_appendix_rollup",
    note: "Agency-level rollup of FY 2025 adopted community-agency allocation rows. This is a rollup of official appendix rows, not invoice-level actual spending.",
  });
}

function inferHspeAgency(row) {
  const text = `${row.program} ${row.description}`;
  const prefix = row.program.split(/\s+[-–]\s+/)[0].trim();
  const prefixMap = new Map([
    ["BACS", "Bay Area Community Services"],
    ["BOSS", "Building Opportunities for Self Sufficiency:"],
    ["CoB", "City of Berkeley"],
    ["DDH", "Dorothy Day"],
    ["IH", "Insight Housing"],
    ["HAC", "Alameda County Homeless Action Center"],
    ["LLMC", "Lifelong Medical Care"],
    ["LSYS", "Larkin Street Youth Services"],
    ["VoL", "The Village of Love"],
    ["WDDC", "Women’s Daytime Drop-In Center"],
  ]);
  if (prefixMap.has(prefix)) return prefixMap.get(prefix);
  if (/Bay Area Community Services/i.test(text)) return "Bay Area Community Services";
  if (/Building Opportunities for Self[- ]Sufficiency|BOSS/i.test(text)) return "Building Opportunities for Self Sufficiency:";
  if (/Dorothy Day/i.test(text)) return "Dorothy Day";
  if (/Insight Housing/i.test(text)) return "Insight Housing";
  if (/Homeless Action Center/i.test(text)) return "Alameda County Homeless Action Center";
  if (/Larkin Street/i.test(text)) return "Larkin Street Youth Services";
  if (/LifeLong|Lifelong Medical/i.test(text)) return "Lifelong Medical Care";
  if (/Village of Love/i.test(text)) return "The Village of Love";
  if (/Women’s Daytime Drop-In Center|Women's Daytime Drop-In Center/i.test(text)) return "Women’s Daytime Drop-In Center";
  return prefix || row.program;
}

for (const row of hspeProgramRows) {
  add({
    fiscal_year: 2025,
    basis: "community_agencies",
    level: "program_description",
    dimension: "hspe_program_descriptions",
    agency: inferHspeAgency(row),
    name: row.program,
    program: row.program,
    amount: Number(row.program_budget),
    program_budget: Number(row.program_budget),
    clients_served: row.clients_served,
    description: row.description,
    source_table: "HSPE Homeless Program Descriptions",
    source_pdf: row.source_pdf,
    source_url: row.source_url,
    local_pdf: row.local_pdf,
    source_line_start: Number(row.source_line_start),
    source_lines: row.source_lines,
    evidence_type: "external_agenda_packet_program_description",
    note: "HSPE agenda-packet program description. This adds program/service and clients-served visibility, but is not invoice-level actual spending.",
  });
}

function inferMeasurePAgency(row) {
  const text = row.item ?? row.program ?? "";
  if (/BACS|Bay Area Community Services/i.test(text)) return "Bay Area Community Services";
  if (/Dorothy Day|Beyond Horizon/i.test(text)) return "Dorothy Day";
  if (/LifeLong|Lifelong Medical/i.test(text)) return "Lifelong Medical Care";
  if (/BOSS|Building Opportunities/i.test(text)) return "Building Opportunities for Self Sufficiency:";
  if (/Insight Housing/i.test(text)) return "Insight Housing";
  if (/Downtown Streets Team|DBA|Downtown Berkeley Association/i.test(text)) return "Downtown Berkeley Association";
  if (/Larkin Street/i.test(text)) return "Larkin Street Youth Services";
  if (/Homeless Action Center|HAC/i.test(text)) return "Alameda County Homeless Action Center";
  return "";
}

for (const row of hspeMeasurePForecastRows) {
  const fy2025 = row.fy2025_adopted === "" ? null : Number(row.fy2025_adopted);
  const fy2026 = row.fy2026_adopted === "" ? null : Number(row.fy2026_adopted);
  add({
    fiscal_year: 2026,
    basis: "community_agencies",
    level: "measure_p_forecast",
    dimension: "hspe_measure_p_forecast",
    agency: inferMeasurePAgency(row),
    name: row.item,
    item: row.item,
    amount: fy2026 ?? fy2025 ?? 0,
    fy2025_adopted: fy2025,
    fy2026_adopted: fy2026,
    source_table: "HSPE Transfer Tax -- Measure P Forecast",
    source_pdf: row.source_pdf,
    source_url: row.source_url,
    local_pdf: row.local_pdf,
    source_line_start: Number(row.source_line_start),
    source_line_end: Number(row.source_line_end),
    source_lines: row.source_lines,
    evidence_type: "external_agenda_packet_measure_p_forecast",
    note: "HSPE agenda-packet Measure P forecast row. This is supplemental budget/forecast evidence and is not invoice-level actual spending.",
  });
}

for (const row of hspeMotelRows) {
  add({
    fiscal_year: 2026,
    basis: "community_agencies",
    level: "motel_expiration",
    dimension: "hspe_motel_expiring",
    agency: row.provider,
    name: `${row.motel} - ${row.program}`,
    motel: row.motel,
    provider_code: row.provider_code,
    provider: row.provider,
    program: row.program,
    expires: row.expires,
    amount: Number(row.measure_p_amount),
    measure_p_amount: Number(row.measure_p_amount),
    source_table: "HSPE Motel Emergency Shelter Programs Set to Expire",
    source_pdf: row.source_pdf,
    source_url: row.source_url,
    local_pdf: row.local_pdf,
    source_line_start: Number(row.source_line_start),
    source_line_end: Number(row.source_line_end),
    source_lines: row.source_lines,
    evidence_type: "external_agenda_packet_motel_expiration_measure_p",
    note: "HSPE agenda-packet motel emergency shelter expiration row. This is supplemental Measure P context and is not invoice-level actual spending.",
  });
}

for (const row of staffingRows) {
  add({
    basis: "staffing",
    level: "department",
    dimension: "fte_by_department",
    department: row.department,
    name: row.department,
    amount: Number(row.fy2026_total_fte),
    total_fte: Number(row.fy2026_total_fte),
    general_fund_fte: Number(row.fy2026_general_fund_fte),
    other_funds_fte: Number(row.fy2026_other_funds_fte),
    source_table: "FY 2025 & FY 2026 Staffing by Funding Source",
    note: "FY 2026 adopted FTE. The budget states this includes benefitted career full-time and/or part-time equivalent positions and excludes hourly, non-benefitted positions.",
  });
}

function occurrenceKeys(rows, titleKey) {
  const seen = new Map();
  return rows.map((row) => {
    const base = `${row.department}||${row[titleKey]}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return `${base}||${n}`;
  });
}

const salaryKeys = occurrenceKeys(positionSalaryRows, "position_title");
const salaryByPosition = new Map(positionSalaryRows.map((row, i) => [salaryKeys[i], row]));
const positionKeys = occurrenceKeys(positionSummaryRows, "position_title");
for (let i = 0; i < positionSummaryRows.length; i += 1) {
  const row = positionSummaryRows[i];
  const salary = salaryByPosition.get(positionKeys[i]);
  add({
    basis: "staffing",
    level: "position",
    dimension: "position_summary",
    department: row.department,
    parent: row.department,
    name: row.position_title,
    amount: Number(row.fy2026_adopted),
    fy2021_actual: Number(row.fy2021_actual),
    fy2022_actual: Number(row.fy2022_actual),
    fy2023_actual: Number(row.fy2023_actual),
    fy2024_actual: Number(row.fy2024_actual),
    fy2024_adopted: Number(row.fy2024_adopted),
    fy2025_adopted: Number(row.fy2025_adopted),
    fy2026_adopted: Number(row.fy2026_adopted),
    salary_match_status: salary?.match_status ?? "not_joined",
    salary_match_method: salary?.match_method ?? "",
    pay_schedule_titles: salary?.matched_pay_schedule_titles ?? "",
    job_classes: salary?.matched_job_classes ?? "",
    group_bus: salary?.matched_group_bus ?? "",
    hourly_min: salary?.hourly_min !== "" && salary?.hourly_min != null ? Number(salary.hourly_min) : null,
    hourly_max: salary?.hourly_max !== "" && salary?.hourly_max != null ? Number(salary.hourly_max) : null,
    annual_min: salary?.annual_min !== "" && salary?.annual_min != null ? Number(salary.annual_min) : null,
    annual_max: salary?.annual_max !== "" && salary?.annual_max != null ? Number(salary.annual_max) : null,
    fte_salary_min: salary?.fte_salary_min !== "" && salary?.fte_salary_min != null ? Number(salary.fte_salary_min) : null,
    fte_salary_max: salary?.fte_salary_max !== "" && salary?.fte_salary_max != null ? Number(salary.fte_salary_max) : null,
    salary_effective_dates: salary?.effective_dates ?? "",
    salary_match_note: salary?.match_note ?? "",
    source_table: "FY 2025 and FY 2026 Position Summary by Department",
    note: "Position-title FTE row from the staffing appendix. Counts are benefitted career full-time and/or part-time equivalent positions and exclude hourly non-benefitted positions.",
  });
}

for (const row of positionPayRows) {
  const fteAnnualMin = Number(row.fte_annual_min || 0);
  const fteAnnualMax = Number(row.fte_annual_max || 0);
  add({
    basis: "staffing",
    level: "position",
    dimension: "position_pay_ranges",
    department: row.department,
    parent: row.department,
    name: row.position_title,
    amount: (fteAnnualMin + fteAnnualMax) / 2,
    fte: Number(row.fte),
    pay_schedule_title: row.pay_schedule_title,
    job_class: row.job_class,
    group_bu: row.group_bu,
    flsa: row.flsa,
    pay_basis: row.pay_basis,
    pay_grade: row.pay_grade,
    hourly_min: row.hourly_min ? Number(row.hourly_min) : null,
    hourly_max: row.hourly_max ? Number(row.hourly_max) : null,
    annual_min: row.annual_min ? Number(row.annual_min) : null,
    annual_max: row.annual_max ? Number(row.annual_max) : null,
    fte_annual_min: fteAnnualMin || null,
    fte_annual_max: fteAnnualMax || null,
    effective_date: row.effective_date,
    source_table: "Rent Board FY 2026 Adopted Position Detail PDF; City of Berkeley Publicly Available Pay Schedule [Benefited], approved 03/24/2026",
    note: `${row.match_note} This is a base-pay range annualized at 2,080 hours for hourly rows; it is not actual payroll and excludes benefits, overtime, vacancies, and exact step placement.`,
  });
}

for (const row of payrollDepartmentRows) {
  add({
    fiscal_year: Number(row.year),
    basis: "state_controller_payroll",
    level: "department_or_subdivision",
    dimension: "payroll_department",
    department: row.department_or_subdivision,
    name: row.department_or_subdivision,
    amount: Number(row.total_compensation),
    employee_records: Number(row.employee_records),
    position_count: Number(row.position_count),
    regular_pay: Number(row.regular_pay),
    overtime_pay: Number(row.overtime_pay),
    lump_sum_pay: Number(row.lump_sum_pay),
    other_pay: Number(row.other_pay),
    total_wages: Number(row.total_wages),
    defined_benefit_plan_contribution: Number(row.defined_benefit_plan_contribution),
    employees_retirement_cost_covered: Number(row.employees_retirement_cost_covered),
    deferred_compensation_plan: Number(row.deferred_compensation_plan),
    health_dental_vision: Number(row.health_dental_vision),
    total_retirement_health_contribution: Number(row.total_retirement_health_contribution),
    total_compensation: Number(row.total_compensation),
    min_position_salary_min: row.min_position_salary_min === "" ? null : Number(row.min_position_salary_min),
    max_position_salary_max: row.max_position_salary_max === "" ? null : Number(row.max_position_salary_max),
    source_table: "California State Controller Government Compensation in California, ExpEmployees CSV",
    source_file: "data/raw/payroll/berkeley_state_controller_exp_employees_2024.csv",
    note: "Calendar-year 2024 State Controller compensation records aggregated by reported DepartmentOrSubdivision. This is actual reported compensation, not FY 2026 budget authority or FTE.",
  });
}

for (const row of payrollPositionRows) {
  add({
    fiscal_year: Number(row.year),
    basis: "state_controller_payroll",
    level: "position",
    dimension: "payroll_position",
    name: row.position,
    amount: Number(row.total_compensation),
    employee_records: Number(row.employee_records),
    department_count: Number(row.department_count),
    regular_pay: Number(row.regular_pay),
    overtime_pay: Number(row.overtime_pay),
    lump_sum_pay: Number(row.lump_sum_pay),
    other_pay: Number(row.other_pay),
    total_wages: Number(row.total_wages),
    defined_benefit_plan_contribution: Number(row.defined_benefit_plan_contribution),
    employees_retirement_cost_covered: Number(row.employees_retirement_cost_covered),
    deferred_compensation_plan: Number(row.deferred_compensation_plan),
    health_dental_vision: Number(row.health_dental_vision),
    total_retirement_health_contribution: Number(row.total_retirement_health_contribution),
    total_compensation: Number(row.total_compensation),
    min_position_salary_min: row.min_position_salary_min === "" ? null : Number(row.min_position_salary_min),
    max_position_salary_max: row.max_position_salary_max === "" ? null : Number(row.max_position_salary_max),
    source_table: "California State Controller Government Compensation in California, ExpEmployees CSV",
    source_file: "data/raw/payroll/berkeley_state_controller_exp_employees_2024.csv",
    note: "Calendar-year 2024 State Controller compensation records aggregated by reported Position. This is actual reported compensation, not FY 2026 budget authority or FTE.",
  });
}

for (const row of payrollBudgetDepartmentRows) {
  add({
    fiscal_year: 2024,
    basis: "state_controller_payroll",
    level: "budget_department",
    dimension: "payroll_budget_department",
    department: row.budget_department,
    name: row.budget_department,
    amount: Number(row.total_compensation),
    payroll_subdivision_count: Number(row.payroll_subdivision_count),
    review_subdivision_count: Number(row.review_subdivision_count),
    unmapped_subdivision_count: Number(row.unmapped_subdivision_count),
    employee_records: Number(row.employee_records),
    position_count_sum: Number(row.position_count_sum),
    regular_pay: Number(row.regular_pay),
    overtime_pay: Number(row.overtime_pay),
    lump_sum_pay: Number(row.lump_sum_pay),
    other_pay: Number(row.other_pay),
    total_wages: Number(row.total_wages),
    defined_benefit_plan_contribution: Number(row.defined_benefit_plan_contribution),
    employees_retirement_cost_covered: Number(row.employees_retirement_cost_covered),
    deferred_compensation_plan: Number(row.deferred_compensation_plan),
    health_dental_vision: Number(row.health_dental_vision),
    total_retirement_health_contribution: Number(row.total_retirement_health_contribution),
    total_compensation: Number(row.total_compensation),
    fy2026_all_funds_budget: Number(row.fy2026_all_funds_budget),
    fy2026_salaries_benefits: row.fy2026_salaries_benefits === "" ? null : Number(row.fy2026_salaries_benefits),
    fy2026_total_fte: row.fy2026_total_fte === "" ? null : Number(row.fy2026_total_fte),
    total_compensation_vs_all_funds_budget: row.total_compensation_vs_all_funds_budget === "" ? null : Number(row.total_compensation_vs_all_funds_budget),
    total_compensation_vs_salaries_benefits: row.total_compensation_vs_salaries_benefits === "" ? null : Number(row.total_compensation_vs_salaries_benefits),
    overtime_share_of_wages: row.overtime_share_of_wages === "" ? null : Number(row.overtime_share_of_wages),
    retirement_health_share_of_total_compensation: row.retirement_health_share_of_total_compensation === "" ? null : Number(row.retirement_health_share_of_total_compensation),
    mapping_status: row.mapping_status,
    payroll_subdivision_examples: row.payroll_subdivision_examples,
    source_table: "State Controller payroll crosswalk to FY2026 budget departments",
    source_file: "data/state_controller_payroll_2024_by_budget_department.csv",
    note: "Calendar-year 2024 State Controller compensation mapped to FY2026 budget departments through data/state_controller_department_crosswalk.csv. This comparison is directional because time period and definitions differ.",
  });
}

for (const row of payrollCrosswalkReviewRows) {
  add({
    fiscal_year: 2024,
    basis: "state_controller_payroll",
    level: "crosswalk_review",
    dimension: "payroll_crosswalk_review",
    department: row.budget_department,
    name: row.payroll_department_or_subdivision,
    amount: Number(row.total_compensation),
    budget_department: row.budget_department,
    payroll_department_or_subdivision: row.payroll_department_or_subdivision,
    map_status: row.map_status,
    map_method: row.map_method,
    map_note: row.map_note,
    employee_records: Number(row.employee_records),
    position_count: Number(row.position_count),
    total_wages: Number(row.total_wages),
    total_retirement_health_contribution: Number(row.total_retirement_health_contribution),
    total_compensation: Number(row.total_compensation),
    source_table: "State Controller payroll crosswalk review rows",
    source_file: "data/state_controller_department_crosswalk_review.csv",
    note: "Crosswalk row flagged for review before using payroll-vs-budget comparisons as final analysis.",
  });
}

const model = {
  metadata: {
    title: "Berkeley FY 2026 Adopted Budget normalized model",
    source: "City of Berkeley Adopted Budget Fiscal Year 2025-2026",
    generated_at: new Date().toISOString(),
    notes: [
      "All amount fields are whole dollars.",
      "Department all-funds and General Fund totals come from summary tables.",
      "Division, fund, and spending-type rows are parsed from department financial summary tables and can differ from high-level totals when source tables show adjustments or Tier 1 funding separately.",
      "Community agency allocations are FY 2025 rows from the appendix; the budget states later years in the four-year cycle may be adjusted.",
      "Staffing rows are FY 2026 adopted FTE by department and funding source; FTE excludes hourly non-benefitted positions.",
      "Position-summary rows provide position-title FTE counts by department for FY 2021 actual through FY 2026 adopted.",
      "Position salary ranges join FY 2026 title FTE counts to the City benefited pay schedule; joined ranges are base salary schedule ranges, not actual payroll or total compensation.",
      "Rent Stabilization Board position pay ranges join the external Rent Board FY 2026 position-detail PDF to the City pay schedule approved 03/24/2026; those ranges are base-pay ranges, not actual payroll.",
      "State Controller payroll rows are calendar-year 2024 actual compensation records from the Government Compensation in California ExpEmployees CSV. They are kept separate from FY 2026 budget/FTE records.",
      "State Controller payroll budget-department rows use a local reviewable crosswalk from raw DepartmentOrSubdivision labels to FY 2026 budget departments. Crosswalk review rows should be checked before treating comparisons as final.",
    ],
  },
  records,
};

fs.mkdirSync("data", { recursive: true });
fs.writeFileSync("data/budget_model.json", `${JSON.stringify(model, null, 2)}\n`);
console.log(`Wrote data/budget_model.json with ${records.length} records.`);
