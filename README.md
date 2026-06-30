# Berkeley Budget Explorer 2026

This workspace downloads the City of Berkeley budget source page/PDF, extracts the FY 2026 adopted expenditure cross-tab, and renders a local Sankey-style SVG/HTML diagram.

## Source

All raw source files under `data/raw` are cataloged in `data/raw/source_manifest.json`. The readable Sources & Files page is `outputs/source_file_index.html`; it separates local documentation manifests from external City/State sources, labels local file roles such as downloaded PDF, extracted text, and downloaded CSV, and includes `Use This For` / `Do Not Use This For` notes so source lineage and caveats are visible without reading JSON.

- City Budget page: https://berkeleyca.gov/your-government/financial-information/city-budget
- Downloaded PDF: `data/raw/FY-2025-2026-Proposed-Biennial-Budget.pdf`
- PDF metadata title: `Adopted Budget Fiscal Year 2025-2026`
- Extracted text: `data/raw/FY-2025-2026-Budget.txt`
- City pay-and-compensation page: https://berkeleyca.gov/your-government/jobs/pay-and-compensation
- Benefited pay schedule PDF: `data/raw/berkeley-pay-schedule-benefited-2026-03-24.pdf`
- Benefited pay schedule text: `data/raw/berkeley-pay-schedule-benefited-2026-03-24.txt`
- Benefits/compensation matrix PDF: `data/raw/berkeley-benefits-compensation-matrix-2023-11-21.pdf`
- HSPE source manifest: `data/raw/hspe/hspe_sources.json`
- HSPE example agenda packet: `data/raw/hspe/HSPE_Full_Agenda_Package_2026-05-04.pdf`
- HSPE example agenda packet text: `data/raw/hspe/HSPE_Full_Agenda_Package_2026-05-04.txt`
- HSPE Measure P agenda packet: `data/raw/hspe/HSPE_Full_Agenda_Package_2026-05-06.pdf`
- HSPE Measure P agenda packet text: `data/raw/hspe/HSPE_Full_Agenda_Package_2026-05-06.txt`
- Payroll source status manifest: `data/raw/payroll_sources.json`
- State Controller 2024 payroll export: `data/raw/payroll/berkeley_state_controller_exp_employees_2024.csv`
- State Controller 2024 payroll export URL: https://gcc.sco.ca.gov/Reports/GetReport.aspx?reportName=ExpEmployees&fileType=csv&parameterList=Year:2024;EntityID:61;

The Sankey uses the PDF table titled `Expenditure by Category and Fund Type Fiscal Year 2026`. It includes adopted FY 2026 expenditures plus operating transfers out by fund type. Total: `$783,017,116`, matching the PDF table total.

## Outputs

- Interactive/local HTML: `outputs/berkeley_fy2026_budget_sankey.html`
- Standalone SVG fragment: `outputs/berkeley_fy2026_budget_sankey.svg`
- Cleaned flow data: `data/fy2026_expenditure_by_fund_category.csv`
- Department budget HTML: `outputs/berkeley_fy2026_department_budget.html`
- Department bar SVG: `outputs/berkeley_fy2026_department_budget_bars.svg`
- Department treemap SVG: `outputs/berkeley_fy2026_department_budget_treemap.svg`
- Department data: `data/fy2026_expenditures_by_department.csv`
- Spending insights dashboard: `outputs/berkeley_fy2026_spending_insights.html`
- General Fund department SVG: `outputs/berkeley_fy2026_general_fund_departments.svg`
- FY 2024 to FY 2026 department change SVG: `outputs/berkeley_fy2026_department_change.svg`
- Non-Departmental by fund SVG: `outputs/berkeley_fy2026_non_departmental_by_fund.svg`
- Non-Departmental by type SVG: `outputs/berkeley_fy2026_non_departmental_by_type.svg`
- Interactive drilldown explorer: `outputs/berkeley_fy2026_budget_explorer.html`
- Guided exploration FAQ: `outputs/berkeley_budget_exploration_guide.html`
- Sources & Files page: `outputs/source_file_index.html`
- Sankey overview: `outputs/berkeley_fy2026_budget_sankey.html`
- Exploration question guide: `EXPLORATION_GUIDE.md`
- Normalized drilldown data model: `data/budget_model.json`
- Community agency allocation data: `data/community_agency_allocations.csv`
- Community agency allocation rollup by recipient/agency: `data/community_agency_allocations_by_agency.csv`
- FY 2026 FTE by department: `data/fy2026_fte_by_department.csv`
- FY 2026 position-title FTE by department: `data/fy2026_position_summary_by_department.csv`
- FY 2026 position-title salary ranges by department: `data/fy2026_position_salary_ranges_by_department.csv`
- Positive-FTE unmatched position salary titles: `data/unmatched_position_salary_titles.csv`
- FY 2026 staffing/compensation join: `data/fy2026_staffing_compensation_by_department.csv`
- State Controller 2024 payroll by department/subdivision: `data/state_controller_payroll_2024_by_department.csv`
- State Controller 2024 payroll by position: `data/state_controller_payroll_2024_by_position.csv`
- State Controller payroll-to-budget-department crosswalk: `data/state_controller_department_crosswalk.csv`
- State Controller payroll crosswalk review rows: `data/state_controller_department_crosswalk_review.csv`
- State Controller 2024 payroll by FY2026 budget department: `data/state_controller_payroll_2024_by_budget_department.csv`
- City benefited pay schedule data: `data/berkeley_pay_schedule_benefited.csv`
- Rent Board FY 2026 position detail: `data/rent_board_fy2026_position_detail.csv`
- Rent Board FY 2026 position pay ranges: `data/rent_board_fy2026_position_pay_ranges.csv`
- HSPE homeless program descriptions parsed from the example agenda packet: `data/hspe/homeless_program_descriptions_2026-05-04.csv`
- HSPE Measure P forecast rows parsed from the May 6, 2026 agenda packet: `data/hspe/measure_p_forecast_2026-05-06.csv`
- HSPE motel emergency shelter expiration rows parsed from the May 6, 2026 agenda packet: `data/hspe/motel_emergency_shelter_expiring_2026-05-06.csv`

The data model contains department, fund, category, type, and parsed division records. It includes General Fund division detail for the operating departments shown in the source text, plus all-funds division/type/fund detail for the departments with ordinary financial-summary pages in the PDF. Berkeley Public Library and Rent Stabilization Board are present in the high-level all-funds table, but their detailed budget pages are not presented in the same department financial-summary format in this source section.

The drilldown explorer includes:

- Department and General Fund drilldowns
- FY 2024 to FY 2026 change notes for the largest movers
- A funding-control view that separates discretionary General Fund from enterprise, special revenue, grant, capital project, internal service, and other fund buckets
- A `Where HHCS Money Goes` view for Health, Housing & Community Services. It opens with answer cards for division spending, the Housing & Community Services General Fund/restricted split, HHCS-wide funding sources, and HHCS-wide spending types. The expandable tree underneath keeps exact all-funds division totals and expandable General Fund vs non-General-Fund/restricted remainder for each division. Department-wide HHCS funds, spending types, and position titles are shown as parallel context rather than falsely allocated to individual divisions.
- A FY25 Agency Allocations view for the FY 2025 appendix of nonprofit/community-agency allocations. It starts with recipient/agency rollups, then expands into official FY25 allocation programs and supplemental HSPE evidence where parsed from agenda packets: program descriptions, FY25/FY26 Measure P forecast rows, and motel emergency shelter expiration rows. HSPE rows that do not match a FY25 allocation recipient are shown in a separate supplemental group so they remain visible without changing the official allocation total.
- A Measure P Forecast view for the May 6, 2026 HSPE Transfer Tax forecast. It separates fund balance/revenue/totals, personnel costs, program expenses, and motel shelter expiration context so non-additive forecast rows are visible without being forced into agency totals.
- A Data Coverage / Caveats view that makes source coverage visible in-app: official budget rows, supplemental HSPE rows, salary-range match coverage, actual payroll parsed separately, and known remaining gaps.
- An Actual Payroll view for calendar-year 2024 State Controller compensation. It shows total wages, retirement/health contributions, total compensation, employee-record counts, payroll mapped to FY2026 budget departments, highest/lowest payroll-vs-budget ratios, payroll-vs-Salaries & Benefits ratios, raw State Controller department/subdivision rollups, raw position rollups, pay components, and crosswalk review rows. A toolbar metric toggle switches payroll rankings and displayed payroll rollup values between Total Compensation and Total Wages, with `metric=wages` preserved in shareable URLs. This is kept separate from FY 2026 budget/FTE views because the time period and definitions differ.
- A Staffing / FTE view joining FY 2026 FTE counts to parsed FY 2026 Salaries & Benefits and deriving budgeted salary-plus-benefits cost per FTE. The top answer panel calls out the Rent Board source split: 26.00 FTE in the City budget appendix versus 29.00 FTE in the separate Rent Board position-detail PDF, with a base-pay range estimate from the City pay schedule.
- A Position Titles view with department-to-title FY 2026 FTE counts, FY 2021-FY 2026 title history, salary schedule ranges, FTE-weighted base salary ranges, and department salary-match coverage badges where pay-schedule matching is available
- An Unmatched Titles view showing positive-FTE titles that did not match the City benefited pay schedule, sorted by FY 2026 FTE
- A top-of-view summary strip, active-view search, Expand All / Collapse controls, Flat Table mode, and active-view CSV download button. The active tab, search text, selected row, expanded rows, and Flat Table mode are reflected in the URL so a drilldown state can be shared or reloaded. Search covers row labels, notes, sources, badges, and embedded profile fields; the CSV export preserves hierarchy, source notes, and embedded profile fields such as salary range, FTE history, evidence type, and salary-match status.
- Rent Stabilization Board classification-level drilldown joined to City pay-schedule ranges. This uses base-pay ranges only and excludes benefits, overtime, vacancies, and exact step placement. The City budget appendix shows 26.00 Rent Board FTE, while the separate Rent Board FY 2026 position-detail PDF totals 29.00 FTE.
- Department profile facts: All Funds, General Fund, General Fund share, parsed detail coverage, and child drilldowns

The FY25 Agency Allocations view separates official allocation data from supplemental evidence layers:

- Official budget appendix allocations: FY 2025 adopted community-agency allocation rows, rolled up by recipient/agency. These answer which outside agencies were budgeted in the appendix and how much was allocated by funding source.
- Supplemental HSPE agenda-packet detail: 37 parsed program descriptions, program budgets, clients served, source URLs, local PDF paths, and text-line references from the available Homeless Services Panel of Experts agenda packet. Of those rows, 34 currently join to FY25 allocation recipients and 3 appear in the unmatched supplemental group. These add service visibility, but they are not invoice-level actuals and are not guaranteed to reconcile exactly to the FY25 adopted appendix. For example, Bay Area Community Services has `$4.50M` in FY25 appendix allocations and `$4.75M` across the parsed HSPE program-budget rows, so the explorer shows both as separate evidence layers rather than forcing them to sum.
- Supplemental Measure P evidence: 29 rows from the May 6, 2026 Transfer Tax -- Measure P Forecast table and 6 rows from the Motel Emergency Shelter Programs Set to Expire table. Provider-linked rows appear under matching agencies as separate supplemental groups. Non-provider forecast rows such as fund balances, personnel lines, totals, surplus/shortfall, and internal city operations remain in the normalized model but are not added to official agency allocation totals.

The Measure P Forecast view uses FY 2026 `LESS: Total Expenses` as the root amount (`$13.18M`) and shows FY 2025 adopted comparison where available (`$9.43M`). The forecast table includes fund-balance and subtotal rows, so the view deliberately treats children as context sections rather than a single additive hierarchy.

The explorer's FY 2026 position salary numbers are not actual payroll. The current model uses the City benefited pay schedule to estimate base-pay ranges from position-title FTE. Actual calendar-year 2024 compensation is available separately in the `Actual Payroll` tab from the State Controller export: 2,753 compensation records, `$199.77M` total wages, `$114.42M` retirement/health contributions, and `$314.19M` total compensation. See `data/raw/payroll_sources.json` for source URLs and access status.

## Regenerate

```sh
node scripts/find_budget_links.mjs 'https://berkeleyca.gov/your-government/financial-information/city-budget'
pdftotext -layout data/raw/FY-2025-2026-Proposed-Biennial-Budget.pdf data/raw/FY-2025-2026-Budget.txt
node scripts/create_sankey.mjs
node scripts/create_department_visualization.mjs
node scripts/create_spending_insights.mjs
node scripts/create_community_agency_allocations.mjs
node scripts/create_community_agency_summary.mjs
node scripts/create_hspe_program_descriptions.mjs
node scripts/create_hspe_measure_p_allocations.mjs
node scripts/create_staffing_fte.mjs
node scripts/create_position_summary_by_department.mjs
pdftotext -layout data/raw/berkeley-pay-schedule-benefited-2026-03-24.pdf data/raw/berkeley-pay-schedule-benefited-2026-03-24.txt
node scripts/create_pay_schedule.mjs
node scripts/create_position_salary_ranges.mjs
node scripts/create_rent_board_position_pay_ranges.mjs
node scripts/create_state_controller_payroll.mjs
node scripts/create_state_controller_budget_department_crosswalk.mjs
node scripts/create_budget_model.mjs
node scripts/create_staffing_compensation.mjs
node scripts/create_source_file_index.mjs
node scripts/create_budget_explorer.mjs
```

To view locally:

```sh
python3 -m http.server 8765
```

Then open:

- Home: `http://127.0.0.1:8765/`
- Sankey Overview: `http://127.0.0.1:8765/outputs/berkeley_fy2026_budget_sankey.html`
- Drilldown explorer: `http://127.0.0.1:8765/outputs/berkeley_fy2026_budget_explorer.html`
- Guided exploration FAQ: `http://127.0.0.1:8765/outputs/berkeley_budget_exploration_guide.html`
- Sources & Files: `http://127.0.0.1:8765/outputs/source_file_index.html`

The Sources & Files page is generated from `data/raw/source_manifest.json` by `scripts/create_source_file_index.mjs`. Update the manifest when adding raw sources, then regenerate the page so public links, local destination files, `Use This For`, and `Do Not Use This For` guidance stay aligned.

## GitHub Pages

This repo is ready to serve as a static GitHub Pages site from the repository root. The root `index.html` is the public entry point and links to the guide, explorer, and Sources & Files page.

Recommended Pages URLs after publishing from the `main` branch root:

- Home: `https://0xt4ylor.github.io/berkeley-city-budget-explorer-2026/`
- Guide: `https://0xt4ylor.github.io/berkeley-city-budget-explorer-2026/outputs/berkeley_budget_exploration_guide.html`
- Explorer: `https://0xt4ylor.github.io/berkeley-city-budget-explorer-2026/outputs/berkeley_fy2026_budget_explorer.html`
- Sankey Overview: `https://0xt4ylor.github.io/berkeley-city-budget-explorer-2026/outputs/berkeley_fy2026_budget_sankey.html`
- Sources & Files: `https://0xt4ylor.github.io/berkeley-city-budget-explorer-2026/outputs/source_file_index.html`

Keep `data/raw` published with the site. The Sources & Files page links to raw official PDFs, CSVs, extracted text, and source manifests so readers can verify lineage without needing the repo UI. `.nojekyll` is present so GitHub Pages serves the static files directly.
