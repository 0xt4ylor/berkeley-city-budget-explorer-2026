import fs from "node:fs";

const rows = [
  ["City Attorney", 20.00, 20.00, 0.00],
  ["City Auditor", 15.75, 15.25, 0.50],
  ["City Clerk", 10.00, 9.43, 0.57],
  ["City Manager's Office", 56.00, 54.12, 1.88],
  ["Finance", 56.00, 47.00, 9.00],
  ["Fire & Emergency Services", 202.00, 162.15, 39.85],
  ["Health, Housing & Community Services", 250.20, 81.44, 168.76],
  ["Human Resources", 26.00, 17.20, 8.80],
  ["Information Technology", 51.00, 0.00, 51.00],
  ["Berkeley Public Library", 133.05, 0.00, 133.05],
  ["Mayor and Council", 23.00, 23.00, 0.00],
  ["Police Accountability", 6.00, 6.00, 0.00],
  ["Parks, Recreation & Waterfront", 113.00, 25.84, 87.16],
  ["Planning & Development", 108.89, 16.59, 92.30],
  ["Police", 302.00, 281.00, 21.00],
  ["Public Works", 349.94, 25.58, 324.36],
  ["Rent Stabilization Board", 26.00, 0.00, 26.00],
];

function csvEscape(value) {
  const s = String(value ?? "");
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

const headers = ["department", "fy2026_total_fte", "fy2026_general_fund_fte", "fy2026_other_funds_fte"];
fs.mkdirSync("data", { recursive: true });
fs.writeFileSync(
  "data/fy2026_fte_by_department.csv",
  `${headers.join(",")}\n${rows.map((row) => row.map(csvEscape).join(",")).join("\n")}\n`,
);

const totalFte = rows.reduce((sum, row) => sum + row[1], 0);
const gfFte = rows.reduce((sum, row) => sum + row[2], 0);
const otherFte = rows.reduce((sum, row) => sum + row[3], 0);
console.log(`Wrote data/fy2026_fte_by_department.csv with ${rows.length} rows.`);
console.log(`FY2026 total FTE: ${totalFte.toFixed(2)}; General Fund FTE: ${gfFte.toFixed(2)}; Other Funds FTE: ${otherFte.toFixed(2)}.`);
