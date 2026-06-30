import fs from "node:fs";

const csv = fs.readFileSync("data/fy2026_expenditures_by_department.csv", "utf8").trim();
const rows = csv.split(/\r?\n/).slice(1).map((line) => {
  const idx = line.lastIndexOf(",");
  return {
    department: line.slice(0, idx),
    amount: Number(line.slice(idx + 1)),
  };
}).sort((a, b) => b.amount - a.amount);

const total = rows.reduce((sum, d) => sum + d.amount, 0);
const max = Math.max(...rows.map((d) => d.amount));
const palette = [
  "#1f6f8b", "#2a9d8f", "#8a5a44", "#6d597a", "#d17a22", "#5f7f3f",
  "#536878", "#b56576", "#3a6ea5", "#6b705c", "#9c6644", "#577590",
  "#bc6c25", "#4d908e", "#7f5539", "#355070", "#6a994e", "#495057",
];

function money(n) {
  return `$${(n / 1_000_000).toFixed(n >= 10_000_000 ? 1 : 2)}M`;
}

function pct(n) {
  return `${(n / total * 100).toFixed(1)}%`;
}

function esc(s) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

function treemap(items, x, y, w, h, horizontal = w >= h) {
  if (items.length === 0) return [];
  if (items.length === 1) return [{ ...items[0], x, y, w, h }];
  const sum = items.reduce((acc, d) => acc + d.amount, 0);
  let acc = 0;
  let split = 0;
  for (; split < items.length - 1; split += 1) {
    acc += items[split].amount;
    if (acc >= sum / 2) break;
  }
  split = Math.min(split, items.length - 2);
  const left = items.slice(0, split + 1);
  const right = items.slice(split + 1);
  const leftSum = left.reduce((s, d) => s + d.amount, 0);
  if (horizontal) {
    const ww = w * leftSum / sum;
    return [
      ...treemap(left, x, y, ww, h, false),
      ...treemap(right, x + ww, y, w - ww, h, false),
    ];
  }
  const hh = h * leftSum / sum;
  return [
    ...treemap(left, x, y, w, hh, true),
    ...treemap(right, x, y + hh, w, h - hh, true),
  ];
}

const chartWidth = 1160;
const rowHeight = 34;
const labelWidth = 330;
const valueWidth = 130;
const barWidth = chartWidth - labelWidth - valueWidth - 60;
const barSvgHeight = rows.length * rowHeight + 38;
const barRows = rows.map((d, i) => {
  const y = 28 + i * rowHeight;
  const bw = d.amount / max * barWidth;
  const color = palette[i % palette.length];
  return `<g>
    <text x="${labelWidth - 12}" y="${y + 18}" text-anchor="end" class="dept">${esc(d.department)}</text>
    <rect x="${labelWidth}" y="${y}" width="${barWidth}" height="22" rx="4" fill="#ece8df"></rect>
    <rect x="${labelWidth}" y="${y}" width="${bw}" height="22" rx="4" fill="${color}"></rect>
    <text x="${labelWidth + bw + 8}" y="${y + 16}" class="bar-value">${money(d.amount)} (${pct(d.amount)})</text>
  </g>`;
}).join("\n");

const treeW = 1160;
const treeH = 520;
const rects = treemap(rows, 0, 0, treeW, treeH).map((d, i) => {
  const pad = 3;
  const x = d.x + pad;
  const y = d.y + pad;
  const w = Math.max(0, d.w - pad * 2);
  const h = Math.max(0, d.h - pad * 2);
  const showLabel = w > 110 && h > 54;
  const showSmall = w > 78 && h > 34;
  const color = palette[rows.findIndex((r) => r.department === d.department) % palette.length];
  return `<g>
    <rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" rx="5" fill="${color}"></rect>
    <title>${esc(d.department)}: ${money(d.amount)} (${pct(d.amount)})</title>
    ${showLabel ? `<text x="${x + 10}" y="${y + 22}" class="tile-title">${esc(d.department)}</text>
    <text x="${x + 10}" y="${y + 42}" class="tile-value">${money(d.amount)} | ${pct(d.amount)}</text>` : ""}
    ${!showLabel && showSmall ? `<text x="${x + 8}" y="${y + 22}" class="tile-value">${money(d.amount)}</text>` : ""}
  </g>`;
}).join("\n");

const rent = rows.find((d) => d.department === "Rent Stabilization Board");
const topFive = rows.slice(0, 5).reduce((sum, d) => sum + d.amount, 0);

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>City of Berkeley FY 2026 Department Budget</title>
  <style>
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #182028; background: #f7f6f2; }
    main { max-width: 1260px; margin: 0 auto; padding: 28px 32px 40px; }
    h1 { margin: 0 0 8px; font-size: 30px; line-height: 1.15; letter-spacing: 0; }
    h2 { margin: 30px 0 12px; font-size: 20px; letter-spacing: 0; }
    p { color: #46525f; line-height: 1.45; }
    .lede { max-width: 970px; margin: 0 0 18px; font-size: 15px; }
    .stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin: 20px 0 22px; }
    .stat { background: #fff; border: 1px solid #d9d6cc; border-radius: 8px; padding: 14px 16px; }
    .stat-label { color: #66717b; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; }
    .stat-value { margin-top: 6px; color: #172026; font-size: 22px; font-weight: 800; }
    .chart { overflow-x: auto; background: #fff; border: 1px solid #d9d6cc; border-radius: 8px; box-shadow: 0 8px 24px rgba(23, 32, 38, 0.08); padding: 18px; }
    svg { display: block; min-width: 1160px; }
    .dept { font-size: 13px; font-weight: 700; fill: #1f2933; }
    .bar-value { font-size: 12px; fill: #3d4852; }
    .tile-title { font-size: 13px; font-weight: 800; fill: white; }
    .tile-value { font-size: 12px; fill: white; opacity: 0.96; }
    .note { margin: 14px 2px 0; color: #5c6670; font-size: 13px; }
    code { color: #263238; }
    @media (max-width: 760px) {
      main { padding: 20px 16px 32px; }
      .stats { grid-template-columns: 1fr 1fr; }
      h1 { font-size: 25px; }
    }
  </style>
</head>
<body>
<main>
  <h1>City of Berkeley FY 2026 Adopted Budget by Department</h1>
  <p class="lede">The most defensible department-level view is a sorted bar chart: it preserves exact comparisons and makes smaller departments, including the Rent Stabilization Board, visible instead of burying them in an aggregate Sankey flow. The treemap below adds the part-to-whole picture.</p>
  <section class="stats" aria-label="Budget summary">
    <div class="stat"><div class="stat-label">All Funds Total</div><div class="stat-value">${money(total)}</div></div>
    <div class="stat"><div class="stat-label">Largest Department</div><div class="stat-value">${esc(rows[0].department)}</div></div>
    <div class="stat"><div class="stat-label">Top 5 Share</div><div class="stat-value">${pct(topFive)}</div></div>
    <div class="stat"><div class="stat-label">Rent Board</div><div class="stat-value">${money(rent.amount)} (${pct(rent.amount)})</div></div>
  </section>
  <h2>Precise Comparison</h2>
  <div class="chart">
    <svg viewBox="0 0 ${chartWidth} ${barSvgHeight}" role="img" aria-label="Sorted horizontal bar chart of City of Berkeley FY 2026 adopted all-funds expenditures by department">
      ${barRows}
    </svg>
  </div>
  <h2>Share of Total</h2>
  <div class="chart">
    <svg viewBox="0 0 ${treeW} ${treeH}" role="img" aria-label="Treemap of City of Berkeley FY 2026 adopted all-funds expenditures by department">
      ${rects}
    </svg>
  </div>
  <p class="note">Source: City of Berkeley, <em>Adopted Budget Fiscal Year 2025-2026</em>, “Summary of Expenditures by Department – All Funds.” Clean data: <code>data/fy2026_expenditures_by_department.csv</code>.</p>
</main>
</body>
</html>`;

fs.mkdirSync("outputs", { recursive: true });
fs.writeFileSync("outputs/berkeley_fy2026_department_budget.html", html);
const svgs = [...html.matchAll(/<svg[\s\S]*?<\/svg>/g)].map((match) => match[0]);
fs.writeFileSync("outputs/berkeley_fy2026_department_budget_bars.svg", svgs[0]);
fs.writeFileSync("outputs/berkeley_fy2026_department_budget_treemap.svg", svgs[1]);
console.log(`Wrote department visualization. Total ${total}. Rent Stabilization Board ${rent.amount}.`);
