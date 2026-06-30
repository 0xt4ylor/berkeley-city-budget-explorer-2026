# Berkeley Budget Explorer: Question Guide

Use this guide to start with a question, then jump to the right explorer view. The explorer is strongest when it is treated as a sourced evidence browser, not as one fully reconciled accounting system.

Main explorer:

`outputs/berkeley_fy2026_budget_explorer.html`

Local-server URL pattern:

`http://127.0.0.1:8765/outputs/berkeley_fy2026_budget_explorer.html`

## Core Questions

| Question | Start Here | What It Answers | Caveat |
|---|---|---|---|
| Where does Berkeley spend money by department? | `Departments` tab | FY2026 all-funds department totals, with parsed child detail where available. | Not every department has the same depth of parsed financial-summary detail. |
| What is discretionary General Fund spending? | `General Fund` tab | FY2026 General Fund by department, including parsed General Fund division detail. | Excludes most restricted/enterprise/special revenue activity. |
| Which funds or restrictions control the money? | `Funding Control` tab | Interpretive grouping of fund types into discretionary, enterprise, special revenue, grants, capital, internal service, and other buckets. | This is an interpretive grouping derived from source fund types, not a separate City table. |
| How does money flow from fund type to spending category? | `Funds -> Categories` tab or Sankey output | FY2026 expenditure category by fund type. | Good for citywide composition; not department-specific. |
| What changed most from FY2024 to FY2026? | `FY24 -> FY26 Change` tab | Largest department budget movers and contextual notes. | Change notes are curated for major movers; not every small change has narrative explanation. |
| Where is Health, Housing & Community Services money spent? | `Where HHCS Money Goes` tab | HHCS division spending, Housing & Community Services General Fund/restricted split, HHCS-wide funds, spending types, and position context. | HHCS funds/types/positions are department-wide parallel tables; they are not allocated down to each division. |
| How do I drill into Housing & Community Services inside HHCS? | `Where HHCS Money Goes` -> `Divisions` -> `Housing & Community Services` | All-funds total plus General Fund and non-General-Fund/restricted remainder for that division. | No source table allocates every department-wide HHCS fund/type/position row specifically to this division. |
| Which nonprofits/community agencies get City money? | `FY25 Agency Allocations` tab | FY2025 adopted community-agency appendix allocations by recipient, program, and funding source. | FY2025 appendix data, not final FY2026 actual payments. The budget says later years may be adjusted. |
| Do we know how nonprofit money was spent at the program level? | `FY25 Agency Allocations`, expand an agency with HSPE evidence | Supplemental HSPE program descriptions, program budgets, clients served, Measure P forecast rows, and motel-expiration context where parsed. | HSPE rows are supplemental agenda-packet evidence, not invoice-level actuals, and may not reconcile to the adopted appendix. |
| What is in Measure P / Transfer Tax forecast detail? | `Measure P Forecast` tab | Fund balance/revenue/totals, personnel costs, program expenses, provider-linked rows, non-provider program rows, and motel shelter expiration context. | This table mixes balances, revenues, expenses, totals, and details. Do not sum every child row. |
| How much staffing/FTE does each department have? | `Staffing / FTE` tab | FY2026 adopted FTE by department, funding-source split, parsed Salaries & Benefits where available, and cost per FTE. | FTE excludes hourly non-benefitted positions. Salaries & Benefits is budgeted personnel cost, not exact salary. |
| What are the position titles and salary ranges? | `Position Titles` tab | FY2026 title-level FTE by department, FTE history, pay-schedule salary ranges, and FTE-weighted base salary ranges. | Salary ranges are estimates from pay schedules. They exclude benefits, overtime, vacancies, premium pays, and exact step placement. |
| What salary mappings are incomplete? | `Unmatched Titles` tab | Positive-FTE position titles that did not match the benefited pay schedule. | Only titles with clear pay-schedule equivalents should be manually mapped. |
| What is actual payroll, not budgeted salary range? | `Actual Payroll` tab | Calendar-year 2024 State Controller actual wages, retirement/health contributions, and total compensation. | 2024 actual compensation is a different time basis from FY2026 budget authority. |
| Which departments have the highest payroll relative to budget? | `Actual Payroll` tab, answer panel | Highest and lowest 2024 payroll / FY2026 all-funds budget ratios. Toggle `Total Comp` vs `Wages`. | Directional comparison only; not a fiscal-year reconciliation. |
| Which departments have payroll close to budgeted Salaries & Benefits? | `Actual Payroll` tab, `Payroll / salaries & benefits` card | 2024 payroll metric divided by parsed FY2026 Salaries & Benefits. | Only available where the FY2026 Salaries & Benefits line was parsed. |
| Which actual payroll labels had to be crosswalked? | `Actual Payroll` -> `Crosswalk Review Rows`, or `data/state_controller_department_crosswalk.csv` | Raw State Controller DepartmentOrSubdivision mapping to FY2026 budget departments. | Three rows are footnoted for review but kept mapped for now. |
| What data is missing, estimated, supplemental, or non-additive? | `Coverage / Caveats` tab | Source coverage, salary-match coverage, payroll source status, official vs supplemental evidence, and known gaps. | This is the best starting point before making strong claims. |

## Suggested Reading Paths

### Citywide Budget Orientation

1. Open `Departments`.
2. Sort visually by the top rows in the table and summary panel.
3. Open `Funding Control` to separate discretionary General Fund from restricted or enterprise money.
4. Open `FY24 -> FY26 Change` for major movers.
5. Use `Coverage / Caveats` before quoting findings.

### HHCS / Housing / Homelessness

1. Open `Where HHCS Money Goes`.
2. Use the top answer cards for division spending.
3. Expand `Divisions` -> `Housing & Community Services`.
4. Open `FY25 Agency Allocations` and search provider names for nonprofit allocation evidence.
5. Open `Measure P Forecast` for Transfer Tax forecast context.
6. Keep the appendix, HSPE descriptions, and Measure P forecast as separate evidence layers.

### Personnel And Payroll

1. Open `Staffing / FTE` for FY2026 budget FTE and Salaries & Benefits.
2. Open `Position Titles` for title-level FTE and pay-schedule ranges.
3. Open `Actual Payroll` for 2024 State Controller actual compensation.
4. Use the `Total Comp` / `Wages` toggle to choose whether retirement/health contributions are included.
5. Treat payroll-vs-budget ratios as directional because 2024 actuals and FY2026 budget authority are not the same period.

### Nonprofits / Community Agencies

1. Open `FY25 Agency Allocations`.
2. Expand a recipient to see official FY2025 allocation programs.
3. Look for `HSPE program descriptions`, `FY25-26 Measure P forecast`, and `Motel shelter expirations` child groups.
4. Read source and evidence-type fields in the right-side detail panel.
5. Do not add supplemental HSPE rows to official allocation totals unless a source explicitly reconciles them.

## Useful Direct Links

These links assume a local server is running from the repo root on port `8765`.

- Explorer root: `http://127.0.0.1:8765/outputs/berkeley_fy2026_budget_explorer.html`
- HHCS answer view: `http://127.0.0.1:8765/outputs/berkeley_fy2026_budget_explorer.html?view=hhcs`
- Actual Payroll using wages: `http://127.0.0.1:8765/outputs/berkeley_fy2026_budget_explorer.html?view=payroll&metric=wages`
- Coverage / Caveats: `http://127.0.0.1:8765/outputs/berkeley_fy2026_budget_explorer.html?view=coverage`
- Community agencies: `http://127.0.0.1:8765/outputs/berkeley_fy2026_budget_explorer.html?view=communityAgencies`
- Measure P Forecast: `http://127.0.0.1:8765/outputs/berkeley_fy2026_budget_explorer.html?view=measureP`

## Source And Trust Rules

- Official budget totals come from the City budget PDF and parsed appendix tables.
- Payroll actuals come from the California State Controller 2024 `ExpEmployees` CSV.
- Pay-schedule salary ranges are estimates, not actual payroll.
- HSPE agenda-packet evidence is useful program context, not invoice-level actual spending.
- Crosswalked payroll-to-budget-department comparisons are useful for orientation but should not be presented as audit reconciliations.
- Use `outputs/source_file_index.html` as the readable Sources & Files page. In a browser served from this repo, open `http://127.0.0.1:8765/outputs/source_file_index.html` to see the raw PDFs, CSVs, and extracted text files used by the explorer, including local file paths, original public URLs when available, and use caveats. The underlying machine-readable manifest is still `data/raw/source_manifest.json`.
