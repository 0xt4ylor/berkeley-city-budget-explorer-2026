import fs from "node:fs";

function readCsv(path) {
  return fs.readFileSync(path, "utf8").trim().split(/\r?\n/).slice(1).map((line) => {
    const idx = line.lastIndexOf(",");
    return { name: line.slice(0, idx), value: Number(line.slice(idx + 1)) };
  });
}

function readDeptCsv(path) {
  return fs.readFileSync(path, "utf8").trim().split(/\r?\n/).slice(1).map((line) => {
    const parts = line.split(",");
    return {
      department: parts.slice(0, -2).join(","),
      fy2024: Number(parts.at(-2)),
      fy2026: Number(parts.at(-1)),
    };
  });
}

// The all-funds CSV only has FY 2026, so use the source table values here to support the change view.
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
].map(([department, fy2024, fy2026]) => ({ department, fy2024, fy2026, delta: fy2026 - fy2024 }));

const generalFund = readDeptCsv("data/fy2026_general_fund_by_department.csv")
  .sort((a, b) => b.fy2026 - a.fy2026);
const nonDeptFunds = readCsv("data/fy2026_non_departmental_by_fund.csv");
const nonDeptTypes = readCsv("data/fy2026_non_departmental_by_type.csv");

const palette = ["#1f6f8b", "#2a9d8f", "#8a5a44", "#6d597a", "#d17a22", "#5f7f3f", "#536878", "#b56576", "#3a6ea5", "#6b705c", "#9c6644", "#577590", "#bc6c25", "#4d908e", "#7f5539", "#355070", "#6a994e", "#495057"];

function esc(s) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

function money(n) {
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  return `${sign}$${(abs / 1_000_000).toFixed(abs >= 10_000_000 ? 1 : 2)}M`;
}

function pct(n, total) {
  return `${(n / total * 100).toFixed(1)}%`;
}

function horizontalBars({ rows, valueKey, total, width = 1160, labelWidth = 330, rowHeight = 32 }) {
  const valueWidth = 150;
  const barWidth = width - labelWidth - valueWidth - 70;
  const max = Math.max(...rows.map((d) => Math.max(0, d[valueKey])));
  const height = rows.length * rowHeight + 34;
  const markup = rows.map((d, i) => {
    const y = 26 + i * rowHeight;
    const value = d[valueKey];
    const bw = max > 0 ? value / max * barWidth : 0;
    return `<g>
      <text x="${labelWidth - 12}" y="${y + 17}" text-anchor="end" class="label">${esc(d.department ?? d.name)}</text>
      <rect x="${labelWidth}" y="${y}" width="${barWidth}" height="21" rx="4" fill="#ece8df"></rect>
      <rect x="${labelWidth}" y="${y}" width="${Math.max(0, bw)}" height="21" rx="4" fill="${palette[i % palette.length]}"></rect>
      <text x="${labelWidth + Math.max(0, bw) + 8}" y="${y + 15}" class="value">${money(value)}${total ? ` (${pct(value, total)})` : ""}</text>
    </g>`;
  }).join("\n");
  return `<svg viewBox="0 0 ${width} ${height}" role="img">${markup}</svg>`;
}

function deltaBars(rows) {
  const sorted = [...rows].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  const width = 1160;
  const labelWidth = 330;
  const rowHeight = 32;
  const axisX = 650;
  const scaleWidth = 420;
  const maxAbs = Math.max(...sorted.map((d) => Math.abs(d.delta)));
  const height = sorted.length * rowHeight + 42;
  const markup = sorted.map((d, i) => {
    const y = 28 + i * rowHeight;
    const len = Math.abs(d.delta) / maxAbs * scaleWidth;
    const x = d.delta >= 0 ? axisX : axisX - len;
    const color = d.delta >= 0 ? "#1f6f8b" : "#9c6644";
    const tx = d.delta >= 0 ? x + len + 8 : x - 8;
    const anchor = d.delta >= 0 ? "start" : "end";
    return `<g>
      <text x="${labelWidth - 12}" y="${y + 17}" text-anchor="end" class="label">${esc(d.department)}</text>
      <text x="${labelWidth}" y="${y + 17}" class="small">${money(d.fy2024)} to ${money(d.fy2026)}</text>
      <rect x="${x}" y="${y}" width="${Math.max(1, len)}" height="21" rx="4" fill="${color}"></rect>
      <text x="${tx}" y="${y + 15}" text-anchor="${anchor}" class="value">${d.delta >= 0 ? "+" : ""}${money(d.delta)}</text>
    </g>`;
  }).join("\n");
  return `<svg viewBox="0 0 ${width} ${height}" role="img">
    <line x1="${axisX}" y1="18" x2="${axisX}" y2="${height - 8}" stroke="#6b7280" stroke-width="1"></line>
    ${markup}
  </svg>`;
}

function topPlusOther(rows, limit = 14) {
  const sorted = [...rows].sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  const top = sorted.slice(0, limit);
  const rest = sorted.slice(limit).reduce((sum, d) => sum + d.value, 0);
  return rest ? [...top, { name: "All smaller funds", value: rest }] : top;
}

const gfTotal = generalFund.reduce((sum, d) => sum + d.fy2026, 0);
const gfBars = horizontalBars({ rows: generalFund, valueKey: "fy2026", total: gfTotal });
const changeBars = deltaBars(allFundsChange);
const nonDeptPositiveTotal = nonDeptFunds.filter((d) => d.value > 0).reduce((sum, d) => sum + d.value, 0);
const nonDeptBars = horizontalBars({
  rows: topPlusOther(nonDeptFunds.filter((d) => d.value > 0), 16),
  valueKey: "value",
  total: nonDeptPositiveTotal,
  labelWidth: 420,
});
const nonDeptTypeBars = horizontalBars({
  rows: nonDeptTypes.map((d) => ({ name: d.name, value: Math.max(0, d.value) })).filter((d) => d.value > 0),
  valueKey: "value",
  total: nonDeptTypes.filter((d) => d.value > 0).reduce((sum, d) => sum + d.value, 0),
  labelWidth: 300,
  rowHeight: 34,
});

const biggestIncrease = allFundsChange.reduce((best, d) => d.delta > best.delta ? d : best, allFundsChange[0]);
const biggestDecrease = allFundsChange.reduce((best, d) => d.delta < best.delta ? d : best, allFundsChange[0]);
const nonDeptAdjusted = nonDeptTypes.reduce((sum, d) => sum + d.value, 0);

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Berkeley Budget Spending Insights</title>
  <style>
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #182028; background: #f7f6f2; }
    main { max-width: 1260px; margin: 0 auto; padding: 28px 32px 44px; }
    h1 { margin: 0 0 8px; font-size: 30px; line-height: 1.15; letter-spacing: 0; }
    h2 { margin: 34px 0 10px; font-size: 21px; letter-spacing: 0; }
    p { color: #46525f; line-height: 1.45; }
    .lede { max-width: 1040px; margin: 0 0 18px; font-size: 15px; }
    .stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin: 20px 0 22px; }
    .stat { background: #fff; border: 1px solid #d9d6cc; border-radius: 8px; padding: 14px 16px; }
    .stat-label { color: #66717b; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; }
    .stat-value { margin-top: 6px; color: #172026; font-size: 21px; font-weight: 800; }
    .chart { overflow-x: auto; background: #fff; border: 1px solid #d9d6cc; border-radius: 8px; box-shadow: 0 8px 24px rgba(23, 32, 38, 0.08); padding: 18px; }
    svg { display: block; min-width: 1160px; }
    .label { font-size: 13px; font-weight: 700; fill: #1f2933; }
    .value { font-size: 12px; fill: #3d4852; }
    .small { font-size: 12px; fill: #66717b; }
    .note { margin: 13px 2px 0; color: #5c6670; font-size: 13px; }
    code { color: #263238; }
    @media (max-width: 760px) {
      main { padding: 20px 16px 34px; }
      .stats { grid-template-columns: 1fr 1fr; }
      h1 { font-size: 25px; }
    }
  </style>
</head>
<body>
<main>
  <h1>Berkeley FY 2026 Budget: Spending Insights</h1>
  <p class="lede">These views answer three different questions: what Council-discretionary General Fund spending looks like, which departments changed most since FY 2024 adopted, and what sits inside the large Non-Departmental bucket.</p>
  <section class="stats">
    <div class="stat"><div class="stat-label">General Fund Total</div><div class="stat-value">${money(gfTotal)}</div></div>
    <div class="stat"><div class="stat-label">Largest GF Department</div><div class="stat-value">${esc(generalFund[0].department)}</div></div>
    <div class="stat"><div class="stat-label">Biggest Increase</div><div class="stat-value">${esc(biggestIncrease.department)} ${money(biggestIncrease.delta)}</div></div>
    <div class="stat"><div class="stat-label">Biggest Decrease</div><div class="stat-value">${esc(biggestDecrease.department)} ${money(biggestDecrease.delta)}</div></div>
  </section>

  <h2>General Fund by Department</h2>
  <div class="chart">${gfBars}</div>
  <p class="note">General Fund excludes Measure U1. Rent Stabilization Board is $0 here because it is not funded from the discretionary General Fund in FY 2026.</p>

  <h2>All-Funds Change: FY 2024 Adopted to FY 2026 Adopted</h2>
  <div class="chart">${changeBars}</div>
  <p class="note">This emphasizes movement, not size. Positive bars grew since FY 2024 adopted; negative bars shrank.</p>

  <h2>Non-Departmental: FY 2026 by Fund</h2>
  <div class="chart">${nonDeptBars}</div>
  <p class="note">Shows positive fund lines before the negative adopted Tier 1 adjustment. The explicit adjustment is ${money(-8_464_635)}; the adjusted financial-summary total is ${money(nonDeptAdjusted)}. The high-level all-funds department table separately reports Non-Departmental as ${money(91_525_011)}.</p>

  <h2>Non-Departmental: FY 2026 by Type</h2>
  <div class="chart">${nonDeptTypeBars}</div>
  <p class="note">Most Non-Departmental spending is classified as Internal Services &amp; All Other, which includes transfers, debt-service-like obligations, insurance/overhead, and allocations that are not attributable to one operating department.</p>

  <p class="note">Source: City of Berkeley, <em>Adopted Budget Fiscal Year 2025-2026</em>, tables “Summary of Expenditures by Department – General Fund,” “Summary of Expenditures by Department – All Funds,” and “Non-Departmental Financial Summary.”</p>
</main>
</body>
</html>`;

fs.mkdirSync("outputs", { recursive: true });
fs.writeFileSync("outputs/berkeley_fy2026_spending_insights.html", html);
const svgs = [...html.matchAll(/<svg[\s\S]*?<\/svg>/g)].map((m) => m[0]);
fs.writeFileSync("outputs/berkeley_fy2026_general_fund_departments.svg", svgs[0]);
fs.writeFileSync("outputs/berkeley_fy2026_department_change.svg", svgs[1]);
fs.writeFileSync("outputs/berkeley_fy2026_non_departmental_by_fund.svg", svgs[2]);
fs.writeFileSync("outputs/berkeley_fy2026_non_departmental_by_type.svg", svgs[3]);
console.log(`Wrote spending insights. GF total ${gfTotal}; non-dept adjusted ${nonDeptAdjusted}.`);
