import fs from "node:fs";

const csv = fs.readFileSync("data/fy2026_expenditure_by_fund_category.csv", "utf8").trim();
const rows = csv.split(/\r?\n/).slice(1).map((line) => {
  const [source, target, amount] = line.split(",");
  return { source, target, amount: Number(amount) };
}).filter((d) => d.amount > 0);

const fundOrder = [
  "General Fund",
  "Enterprise Funds",
  "Special Revenue Funds",
  "Internal Service Funds",
  "Grant Funds",
  "Capital Projects Funds",
  "All Other Funds",
];
const categoryOrder = [
  "Salaries & Benefits",
  "Internal Services & All Other",
  "Services & Materials",
  "Capital Outlay",
  "Operating Transfers Out",
];
const colors = {
  "General Fund": "#1f6f8b",
  "Enterprise Funds": "#2a9d8f",
  "Special Revenue Funds": "#8a5a44",
  "Internal Service Funds": "#6d597a",
  "Grant Funds": "#d17a22",
  "Capital Projects Funds": "#5f7f3f",
  "All Other Funds": "#6c757d",
};

const sourceTotals = Object.fromEntries(fundOrder.map((name) => [
  name,
  rows.filter((d) => d.source === name).reduce((sum, d) => sum + d.amount, 0),
]));
const targetTotals = Object.fromEntries(categoryOrder.map((name) => [
  name,
  rows.filter((d) => d.target === name).reduce((sum, d) => sum + d.amount, 0),
]));
const grandTotal = rows.reduce((sum, d) => sum + d.amount, 0);

const width = 1280;
const height = 820;
const margin = { top: 90, right: 310, bottom: 120, left: 270 };
const gap = 18;
const nodeWidth = 20;
const usableHeight = height - margin.top - margin.bottom;
const scale = (usableHeight - gap * (fundOrder.length - 1)) / grandTotal;

function layout(order, totals, x) {
  let y = margin.top;
  return Object.fromEntries(order.map((name) => {
    const h = totals[name] * scale;
    const node = { name, x, y, h, offset: 0, total: totals[name] };
    y += h + gap;
    return [name, node];
  }));
}

const sources = layout(fundOrder, sourceTotals, margin.left);
const targets = layout(categoryOrder, targetTotals, width - margin.right);
const pathRows = [];
for (const source of fundOrder) {
  const outgoing = rows.filter((d) => d.source === source)
    .sort((a, b) => categoryOrder.indexOf(a.target) - categoryOrder.indexOf(b.target));
  for (const d of outgoing) {
    const s = sources[d.source];
    const t = targets[d.target];
    const thickness = d.amount * scale;
    const y0 = s.y + s.offset + thickness / 2;
    const y1 = t.y + t.offset + thickness / 2;
    s.offset += thickness;
    t.offset += thickness;
    pathRows.push({ ...d, thickness, y0, y1 });
  }
}

function money(n) {
  return `$${(n / 1_000_000).toFixed(n >= 10_000_000 ? 1 : 2)}M`;
}

function esc(s) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

const links = pathRows.map((d) => {
  const s = sources[d.source];
  const t = targets[d.target];
  const x0 = s.x + nodeWidth;
  const x1 = t.x;
  const c0 = x0 + (x1 - x0) * 0.48;
  const c1 = x0 + (x1 - x0) * 0.52;
  return `<path class="link" d="M ${x0} ${d.y0} C ${c0} ${d.y0}, ${c1} ${d.y1}, ${x1} ${d.y1}" stroke="${colors[d.source]}" stroke-width="${Math.max(1, d.thickness)}">
    <title>${esc(d.source)} to ${esc(d.target)}: ${money(d.amount)}</title>
  </path>`;
}).join("\n");

function nodeMarkup(nodes, side) {
  return Object.values(nodes).map((d) => {
    const labelX = side === "left" ? d.x - 12 : d.x + nodeWidth + 12;
    const anchor = side === "left" ? "end" : "start";
    return `<g>
      <rect x="${d.x}" y="${d.y}" width="${nodeWidth}" height="${Math.max(1, d.h)}" rx="3" fill="${side === "left" ? colors[d.name] : "#263238"}"></rect>
      <text x="${labelX}" y="${d.y + Math.max(14, d.h / 2 - 6)}" text-anchor="${anchor}" class="node-label">${esc(d.name)}</text>
      <text x="${labelX}" y="${d.y + Math.max(30, d.h / 2 + 13)}" text-anchor="${anchor}" class="node-value">${money(d.total)}</text>
    </g>`;
  }).join("\n");
}

const topFunds = fundOrder.map((name) => `${name}: ${money(sourceTotals[name])}`).join(" | ");

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>City of Berkeley FY 2026 Budget Sankey</title>
  <style>
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #172026; background: #f7f6f2; }
    main { max-width: 1360px; margin: 0 auto; padding: 28px 32px 36px; }
    h1 { margin: 0 0 8px; font-size: 30px; line-height: 1.15; letter-spacing: 0; }
    .subtitle { margin: 0 0 18px; max-width: 960px; color: #4b5560; font-size: 15px; line-height: 1.45; }
    .chart-wrap { overflow-x: auto; border: 1px solid #d9d6cc; background: #fff; border-radius: 8px; box-shadow: 0 8px 24px rgba(23, 32, 38, 0.08); }
    svg { display: block; min-width: 1280px; }
    .link { fill: none; opacity: 0.35; mix-blend-mode: multiply; }
    .link:hover { opacity: 0.72; }
    .node-label { font-size: 14px; font-weight: 700; fill: #172026; }
    .node-value { font-size: 12px; fill: #52616b; }
    .axis-label { font-size: 13px; font-weight: 800; fill: #39434d; text-transform: uppercase; letter-spacing: 0.08em; }
    .note { margin: 14px 2px 0; color: #5c6670; font-size: 13px; line-height: 1.45; }
    .note code { color: #263238; }
  </style>
</head>
<body>
<main>
  <h1>City of Berkeley FY 2026 Adopted Budget: Expenditures by Fund Type</h1>
  <p class="subtitle">Flows show FY 2026 adopted expenditures plus operating transfers out by fund type and spending category. Total shown: <strong>${money(grandTotal)}</strong>. ${esc(topFunds)}</p>
  <div class="chart-wrap">
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Sankey diagram of City of Berkeley FY 2026 adopted budget expenditures by fund type and spending category">
      <text x="${margin.left}" y="45" class="axis-label">Fund Type</text>
      <text x="${width - margin.right}" y="45" class="axis-label">Spending Category</text>
      ${links}
      ${nodeMarkup(sources, "left")}
      ${nodeMarkup(targets, "right")}
    </svg>
  </div>
  <p class="note">Source: City of Berkeley, <em>Adopted Budget Fiscal Year 2025-2026</em>, “Expenditure by Category and Fund Type Fiscal Year 2026.” The source PDF was downloaded from the City Budget page to <code>data/raw/FY-2025-2026-Proposed-Biennial-Budget.pdf</code>; extracted text is in <code>data/raw/FY-2025-2026-Budget.txt</code>.</p>
</main>
</body>
</html>`;

fs.mkdirSync("outputs", { recursive: true });
fs.writeFileSync("outputs/berkeley_fy2026_budget_sankey.html", html);
fs.writeFileSync("outputs/berkeley_fy2026_budget_sankey.svg", html.match(/<svg[\s\S]*<\/svg>/)[0]);
console.log(`Wrote outputs/berkeley_fy2026_budget_sankey.html and .svg (${money(grandTotal)} total).`);
