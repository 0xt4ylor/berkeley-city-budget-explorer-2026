import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const MANIFEST_PATH = path.join(ROOT, 'data/raw/source_manifest.json');
const OUT_PATH = path.join(ROOT, 'outputs/source_file_index.html');

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
const sources = manifest.sources || [];
const documentationSources = sources.filter((source) => source.source_type === 'local_documentation');
const externalSources = sources.filter((source) => source.source_type !== 'local_documentation');

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function sourceTypeLabel(type) {
  const labels = {
    local_documentation: 'Local documentation',
    official_city_web_page: 'Official City web page',
    official_city_budget_pdf: 'Official City budget PDF',
    official_city_pay_schedule_pdf: 'Official City pay schedule PDF',
    official_city_compensation_pdf: 'Official City compensation PDF',
    official_city_agenda_packet_pdf: 'Official City agenda packet PDF',
    official_state_controller_csv: 'Official State Controller CSV',
  };
  if (labels[type]) return labels[type];
  return String(type || 'unknown')
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function fileRole(file) {
  if (file.endsWith('source_manifest.json')) return 'Source manifest';
  if (file.endsWith('payroll_sources.json')) return 'Payroll source status';
  if (file.endsWith('hspe_sources.json')) return 'HSPE source inventory';
  if (file.endsWith('-links.json')) return 'Discovered links';
  if (file.endsWith('.html')) return 'Saved web page';
  if (file.endsWith('.pdf')) return 'Downloaded PDF';
  if (file.endsWith('.txt')) return 'Extracted text';
  if (file.endsWith('.csv')) return 'Downloaded CSV';
  if (file.endsWith('.json')) return 'Local data file';
  return 'Local file';
}

function sourceUsage(source) {
  const usage = {
    raw_source_documentation: {
      usedFor: 'Checking the project inventory: which raw files exist, where they came from, when they were retrieved, and which generated outputs depend on them.',
      notUsedFor: 'Do not treat this as a City or State budget source. It is a local index that documents other sources.',
    },
    berkeley_city_budget_page: {
      usedFor: 'Finding the official City budget document and preserving the public path back to it.',
      notUsedFor: 'Do not use this page for numeric budget amounts. The adopted budget PDF and extracted text are the numeric sources.',
    },
    berkeley_financial_information_page: {
      usedFor: 'General source discovery and context for Berkeley financial documents.',
      notUsedFor: 'Do not use this page for department totals, payroll, salary ranges, or nonprofit allocations.',
    },
    fy2025_2026_adopted_budget: {
      usedFor: 'FY2026 department totals, General Fund totals, fund/category flows, department financial summaries, division detail, spending types, FY2025 agency allocations, and FTE appendix rows.',
      notUsedFor: 'Do not use this as actual payroll or invoice-level vendor/nonprofit payment detail.',
    },
    berkeley_pay_and_compensation_page: {
      usedFor: 'Finding City salary schedules, benefit references, and the State Controller compensation portal link.',
      notUsedFor: 'Do not use this page as a payroll dataset or a position-count table.',
    },
    berkeley_benefited_pay_schedule_2026_03_24: {
      usedFor: 'Estimating base salary ranges for matched FY2026 position titles.',
      notUsedFor: 'Do not use this as actual payroll. It excludes benefits, overtime, vacancies, premium pays, and exact step placement.',
    },
    berkeley_non_benefited_pay_schedule: {
      usedFor: 'Salary-source context collected during pay-schedule discovery.',
      notUsedFor: 'Do not use this for the main FY2026 benefited position salary-range join; that join currently uses the benefited pay schedule.',
    },
    berkeley_benefits_compensation_matrix: {
      usedFor: 'Benefits and compensation policy context.',
      notUsedFor: 'Do not use this as actual payroll or as the source for salary-range estimates.',
    },
    state_controller_berkeley_exp_employees_2024: {
      usedFor: 'Calendar-year 2024 actual payroll and compensation rollups in the Actual Payroll view.',
      notUsedFor: 'Do not use this as FY2026 budget authority, FTE, or title-level budgeted salary range.',
    },
    hspe_page: {
      usedFor: 'Finding HSPE meeting materials, agenda packets, minutes, and attachments.',
      notUsedFor: 'Do not use this page as a numeric allocation table. Downloaded agenda packet PDFs are listed separately.',
    },
    hspe_full_agenda_package_2026_05_04: {
      usedFor: 'Supplemental homeless-program context: program budgets, descriptions, clients served, and nonprofit/service detail.',
      notUsedFor: 'Do not use this as invoice-level spending or as a replacement for adopted FY2025 agency allocation totals.',
    },
    hspe_full_agenda_package_2026_05_06: {
      usedFor: 'Measure P forecast context and motel emergency shelter expiration rows.',
      notUsedFor: 'Do not use this as a fully additive agency allocation table. It includes balances, totals, forecasts, and context rows.',
    },
  };
  return usage[source.id] || {
    usedFor: 'Source context for the generated explorer.',
    notUsedFor: 'Check Notes and Coverage / Caveats before using this source for a specific interpretation.',
  };
}

function localHref(localPath) {
  const normalized = String(localPath).replaceAll('\\', '/');
  if (normalized.startsWith('data/')) return `../${normalized}`;
  return `../${normalized}`;
}

const sourceTypeCounts = new Map();
let localFileCount = 0;
let publicUrlCount = 0;

for (const source of sources) {
  sourceTypeCounts.set(source.source_type, (sourceTypeCounts.get(source.source_type) || 0) + 1);
  localFileCount += (source.local_files || []).length;
  if (source.url) publicUrlCount += 1;
  if (source.landing_page_url) publicUrlCount += 1;
}

const sourceTypeSummary = [...sourceTypeCounts.entries()]
  .sort((a, b) => String(a[0]).localeCompare(String(b[0])))
  .map(([type, count]) => `<span class="pill">${escapeHtml(sourceTypeLabel(type))}: ${count}</span>`)
  .join('\n');

function renderCards(records, label) {
  return records.map((source, index) => {
  const localFiles = (source.local_files || []).length
    ? `<ul class="files">${source.local_files.map((file) => `<li><span class="file-role">${escapeHtml(fileRole(file))}</span><a href="${escapeHtml(localHref(file))}">${escapeHtml(file)}</a></li>`).join('')}</ul>`
    : '<p class="muted">No local file is attached to this source record.</p>';

  const publicLinks = [
    source.url ? `<a href="${escapeHtml(source.url)}">Original source</a>` : null,
    source.landing_page_url ? `<a href="${escapeHtml(source.landing_page_url)}">Landing page</a>` : null,
  ].filter(Boolean);
  const usage = sourceUsage(source);
  const retrievedRow = source.retrieved_date
    ? `<div><dt>Retrieved</dt><dd>${escapeHtml(source.retrieved_date)}</dd></div>`
    : '';
  const publicLinkRow = publicLinks.length
    ? `<div><dt>Public Link</dt><dd>${publicLinks.join(' <span aria-hidden="true">·</span> ')}</dd></div>`
    : '';

  return `
    <article class="source-card">
      <div class="source-head">
        <div>
          <div class="eyebrow">${escapeHtml(label)} ${index + 1}</div>
          <h2>${escapeHtml(source.title)}</h2>
        </div>
        <span class="badge">${escapeHtml(sourceTypeLabel(source.source_type))}</span>
      </div>
      <dl>
        ${retrievedRow}
        ${publicLinkRow}
        <div><dt>Local Files</dt><dd>${localFiles}</dd></div>
        <div><dt>Use This For</dt><dd>${escapeHtml(usage.usedFor)}</dd></div>
        <div><dt>Do Not Use This For</dt><dd>${escapeHtml(usage.notUsedFor)}</dd></div>
        <div><dt>Notes</dt><dd>${escapeHtml(source.notes || 'No notes recorded.')}</dd></div>
      </dl>
    </article>`;
  }).join('\n');
}

const documentationCards = renderCards(documentationSources, 'Documentation Record');
const externalCards = renderCards(externalSources, 'Source');

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Berkeley Budget Sources &amp; Files</title>
  <style>
    :root {
      color-scheme: light;
      --ink: #18232d;
      --muted: #5d6975;
      --line: #d8d1c6;
      --paper: #fffdfa;
      --bg: #f6f3ed;
      --panel: #ffffff;
      --accent: #2d5a87;
      --accent-soft: #e8f0f7;
      --warn: #775c16;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      line-height: 1.5;
    }
    main {
      max-width: 1180px;
      margin: 0 auto;
      padding: 26px 28px 44px;
    }
    h1 {
      margin: 0 0 8px;
      font-size: 32px;
      line-height: 1.12;
      letter-spacing: 0;
    }
    h2 {
      margin: 0;
      font-size: 16px;
      line-height: 1.2;
      letter-spacing: 0;
    }
    a { color: var(--accent); font-weight: 750; text-decoration: none; }
    a:hover { text-decoration: underline; }
    .lede {
      max-width: 920px;
      margin: 0 0 18px;
      color: var(--muted);
      font-size: 15px;
    }
    .topbar {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin: 18px 0 22px;
    }
    .button {
      display: inline-flex;
      align-items: center;
      border: 1px solid var(--line);
      border-radius: 7px;
      background: var(--panel);
      text-decoration: none;
      color: var(--ink);
      padding: 9px 12px;
      font-weight: 800;
    }
    .button.primary {
      background: var(--ink);
      border-color: var(--ink);
      color: white;
    }
    .summary {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
      margin: 0 0 18px;
    }
    .metric, .note, .source-card {
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 8px;
    }
    .metric { padding: 14px; }
    .metric strong { display: block; font-size: 20px; line-height: 1; }
    .metric span { display: block; margin-top: 6px; color: var(--muted); font-size: 11px; font-weight: 850; text-transform: uppercase; letter-spacing: 0.06em; }
    .note {
      padding: 14px 16px;
      margin: 0 0 20px;
      color: var(--muted);
    }
    .reading-note {
      padding: 14px 16px;
      margin: 0 0 14px;
      background: #fff;
      border: 1px solid var(--line);
      border-radius: 8px;
      color: var(--muted);
      font-size: 14px;
    }
    .reading-note strong {
      color: var(--ink);
    }
    .pills {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 0 0 20px;
    }
    .pill, .badge {
      display: inline-flex;
      align-items: center;
      border-radius: 999px;
      padding: 5px 9px;
      background: var(--accent-soft);
      color: #244b51;
      font-size: 11px;
      font-weight: 850;
    }
    .source-list {
      display: grid;
      grid-template-columns: 1fr;
      gap: 14px;
      min-width: 0;
    }
    .section-title {
      margin: 22px 0 10px;
      font-size: 21px;
    }
    .source-card { padding: 18px; min-width: 0; }
    .source-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 14px;
      margin: 0 0 14px;
      min-width: 0;
    }
    .eyebrow {
      color: var(--muted);
      font-size: 11px;
      font-weight: 850;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    dl {
      display: grid;
      grid-template-columns: 1fr;
      gap: 10px;
      margin: 0;
      min-width: 0;
    }
    dl > div {
      display: grid;
      grid-template-columns: 128px minmax(0, 1fr);
      gap: 12px;
      border-top: 1px solid #eee7dc;
      padding-top: 10px;
      min-width: 0;
    }
    dt {
      color: var(--muted);
      font-size: 11px;
      font-weight: 850;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    dd { margin: 0; min-width: 0; overflow-wrap: anywhere; }
    .files {
      margin: 0;
      padding-left: 18px;
    }
    .files li {
      margin: 0 0 6px;
      min-width: 0;
    }
    .file-role {
      display: block;
      color: var(--muted);
      font-size: 11px;
      font-weight: 850;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    .files a {
      overflow-wrap: anywhere;
    }
    .muted { color: var(--muted); }
    code {
      background: #f0ece5;
      border-radius: 5px;
      padding: 1px 5px;
    }
    @media (max-width: 720px) {
      main { padding: 20px 16px 34px; }
      .summary { grid-template-columns: 1fr; }
      .source-head { display: block; }
      .badge { margin-top: 10px; }
      dl > div { grid-template-columns: 1fr; gap: 4px; }
    }
  </style>
</head>
<body>
<main>
  <h1>Berkeley Budget Sources &amp; Files</h1>
  <p class="lede">This page lists the raw source files behind the Berkeley budget explorer. Use it to check whether a number came from an official City budget PDF, a City agenda packet, a City pay schedule, or the California State Controller payroll export. Local documentation manifests are included separately because they explain the source inventory but are not public web sources.</p>
  <div class="topbar">
    <a class="button primary" href="berkeley_budget_exploration_guide.html">Back to Guided FAQ</a>
    <a class="button" href="berkeley_fy2026_budget_explorer.html?view=coverage">Coverage / Caveats</a>
    <a class="button" href="../data/raw/source_manifest.json">Raw JSON Manifest</a>
  </div>
  <section class="summary" aria-label="Source summary">
    <div class="metric"><strong>${externalSources.length}</strong><span>external source records</span></div>
    <div class="metric"><strong>${documentationSources.length}</strong><span>local documentation records</span></div>
    <div class="metric"><strong>${localFileCount}</strong><span>local source files</span></div>
    <div class="metric"><strong>${publicUrlCount}</strong><span>public source links</span></div>
  </section>
  <p class="reading-note"><strong>How to read this page:</strong> Public Link is the original City or State source. Local Files are the downloaded or extracted copies used by this project. Use This For explains where the source contributes to the explorer; Do Not Use This For names common misreadings to avoid.</p>
  <p class="note">Last manifest update: <strong>${escapeHtml(manifest.updated_at || 'not recorded')}</strong>. This index is a readable view of <code>data/raw/source_manifest.json</code>; the JSON file remains the machine-readable source of truth.</p>
  <div class="pills" aria-label="Source type counts">
    ${sourceTypeSummary}
  </div>
  <h2 class="section-title">Local Documentation</h2>
  <section class="source-list" aria-label="Local documentation records">
    ${documentationCards}
  </section>
  <h2 class="section-title">External Sources</h2>
  <section class="source-list" aria-label="External source records">
    ${externalCards}
  </section>
</main>
</body>
</html>
`;

fs.writeFileSync(OUT_PATH, html);
console.log(`Wrote ${path.relative(ROOT, OUT_PATH)} with ${sources.length} source records.`);
