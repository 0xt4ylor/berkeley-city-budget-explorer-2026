# Project Rebootstrap Prompt

Use this file when starting a new version of the Berkeley FY 2026 budget explorer from scratch or with a fresh AI agent. It is intentionally written as a prompt plus project notes, not as implementation documentation only.

## Copy/Paste Prompt

You are rebuilding a public, static, evidence-first explorer for the City of Berkeley FY 2026 budget. The goal is not to add generic dashboard features. The goal is to help a reader answer concrete civic-budget questions with visible source lineage, caveats, and enough drilldown to avoid misleading conclusions.

Build a static GitHub Pages-compatible site for `berkeley-city-budget-explorer-2026`. The public entry point should be `index.html`; generated analysis pages can live under `outputs/`; raw source files and manifests should live under `data/raw/`; scripts should live under `scripts/`.

The site should help answer, at minimum:

1. Where does Berkeley's FY 2026 budget go by department, fund type, and spending category?
2. What is in Health, Housing & Community Services, and where is that department's money spent?
3. Which nonprofit or outside agency allocations are visible, and what are the limits of that visibility?
4. What staffing/FTE and salary-range estimates are available by department and title?
5. What actual payroll context is available from the California State Controller data?
6. What is the budget and staffing context for the Rent Stabilization Board?
7. Which numbers are official budget rows, which are supplemental agenda-packet evidence, which are payroll actuals, and which are estimates?
8. For any claim, where can a reader find the source file and original public URL when available?

Use a guided/opinionated reading path, not just a dashboard. The best reader experience should start with a guide or FAQ-style page, then link into an explorer and source index. Put caveats near the numbers they qualify. Avoid hiding essential context behind hover-only interactions.

Default to static HTML/CSS/JS with no backend. Do not require Neo4j, a database, API keys, or a build server for the public site. Use generated JSON embedded in the HTML if needed. Keep the site usable from GitHub Pages.

Preserve source trust. Every raw source file should be represented in `data/raw/source_manifest.json` or an equivalent manifest. The public site should include an HTML-friendly Sources & Files page that maps source titles to local repo files and public URLs where available. Local manifests should be explained in plain language, not presented as mysterious JSON-only evidence.

Do not overstate the data. The city budget is mostly budget authority and aggregate tables, not invoice-level actual spending. FY 2026 budget data, FY 2025 agency allocations, calendar-year 2024 payroll actuals, pay-schedule salary ranges, and HSPE agenda-packet evidence are different evidence layers. Keep them distinct.

Prioritize clarity over feature count. Before adding a feature, ask: what reader question does this answer, and is it more trustworthy or clearer than the existing view?

## Current Product Shape

Recommended public pages:

- `index.html`: homepage with links to the guide, explorer, Sankey overview, and source index.
- `outputs/berkeley_budget_exploration_guide.html`: opinionated FAQ/guided path.
- `outputs/berkeley_fy2026_budget_explorer.html`: interactive drilldown explorer.
- `outputs/berkeley_fy2026_budget_sankey.html`: high-level fund-type to spending-category flow overview.
- `outputs/source_file_index.html`: human-readable source and local-file lineage index.

The explorer should be the primary analytical interface. The Sankey is useful for orientation, but it is not the best tool for department-level drilldown or source caveats.

## Current Data Layers

Expected data types include:

- FY 2026 adopted budget PDF and extracted text/tables.
- Department totals and drilldowns.
- Fund types and spending categories.
- General Fund vs restricted/non-General-Fund splits where available.
- Health, Housing & Community Services detail.
- FY 2025 Community Agency allocation table.
- Homeless Services Panel of Experts agenda/minutes packet evidence where useful.
- Rent Stabilization Board budget and position detail.
- Pay schedule / salary range data.
- Position title and FTE detail.
- California State Controller employee compensation export for Berkeley, year 2024.

Important State Controller source URL:

`https://gcc.sco.ca.gov/Reports/GetReport.aspx?reportName=ExpEmployees&fileType=csv&parameterList=Year:2024;EntityID:61;`

This source should map to the downloaded CSV in `data/raw/`, not be described as a user-supplied file. The public source index should document the public source URL and the destination file in the repo.

## Trust And Caveats

Use these distinctions consistently:

- FY 2026 budget: adopted budget authority, not actual expenditures.
- FY 2025 agency allocations: official allocation rows, but not invoice-level recipient spending.
- 2024 payroll actuals: calendar-year compensation actuals from the State Controller, not FY 2026 budgeted salary spending.
- Salary ranges: estimates based on title/range matching and FTE counts, not exact payroll for named employees.
- HSPE agenda packets: supplemental context for programs, allocations, forecasts, and discussions; not a complete accounting ledger.
- Nonprofit detail: the budget can show allocations to an outside agency, but usually cannot show how that nonprofit spent the money internally unless a separate contract, invoice, audit, or agenda packet provides it.

Never mix these layers as though they are one accounting table.

## Good Reader Questions To Support

Useful guided questions:

- Where does the money go citywide?
- How much of this is General Fund vs restricted money?
- What is inside Health, Housing & Community Services?
- Where does HHCS money go within its divisions?
- Which outside agencies receive visible allocations?
- What can and cannot be inferred about Bay Area Community Services or any other recipient?
- How much staffing is budgeted by department?
- What titles and FTE counts are visible?
- What salary range estimate does a set of positions imply?
- How do payroll actuals compare directionally with budgeted staffing?
- Why does a department appear in one evidence layer but not another?
- What source file supports this number?

## Implementation Notes

Prefer scripts that regenerate outputs deterministically from raw files and parsed intermediate data. If a generated page is edited manually, update the generator too.

Likely useful scripts:

- source download / extraction scripts
- budget table parsers
- payroll parser
- salary-range matcher
- source index generator
- explorer generator
- Sankey generator

Keep outputs static and committed if publishing with GitHub Pages from the repository root.

Use stable relative links:

- From root `index.html` to outputs: `outputs/<file>.html`
- From one output page to another output page: `<file>.html`

Include `.nojekyll` so GitHub Pages serves static files directly.

## Visualization Guidance

Best primary visualization: expandable drilldown tables with answer panels and small bar charts. They preserve exact values, hierarchy, caveats, and source notes better than a pure flow chart.

Useful secondary visualizations:

- Sankey overview for fund type to category flow.
- Ranked department bars for citywide comparison.
- HHCS-specific drilldown with General Fund vs restricted split clearly labeled.
- Agency allocation drilldown grouped by recipient and program/funding source.
- Staffing/FTE tables with salary-range estimate bands.
- Source/provenance index.

Avoid adding charts that do not answer a named reader question.

## Possible Future Improvement

A lightweight evidence graph could be useful later, but do not start with Neo4j or a backend. If needed, generate a static JSON graph such as:

```text
Question -> Claim -> Number -> Parsed row -> Source file -> Public URL -> Caveat
```

Render it statically with browser JavaScript only. The graph should help users understand source lineage, not become a decorative network diagram.

## Shipping Checklist

Before publishing:

- Root `index.html` links to guide, explorer, Sankey overview, and Sources & Files.
- README has concrete GitHub Pages URLs for `0xt4ylor.github.io/berkeley-city-budget-explorer-2026` if that is the repo owner/name.
- `outputs/source_file_index.html` is readable by non-technical users.
- Every raw source has a manifest entry or a documented reason it does not.
- Local links resolve.
- Mobile layout does not clip headings, buttons, or table labels.
- The explorer distinguishes budget authority, payroll actuals, allocation rows, and estimates.
- Known gaps are visible in the UI, not buried only in developer notes.
