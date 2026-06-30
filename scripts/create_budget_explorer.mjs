import fs from "node:fs";

function node({ id, name, amount, fy2024 = null, note = "", source = "", children = [], profile = null, unit = "money", badge = "" }) {
  return { id, name, amount, fy2024, note, source, children, profile, unit, badge };
}

function money(n) {
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  return `${sign}$${(abs / 1_000_000).toFixed(abs >= 10_000_000 ? 1 : 2)}M`;
}

function sum(rows) {
  return rows.reduce((acc, d) => acc + d.amount, 0);
}

function slug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

const model = JSON.parse(fs.readFileSync("data/budget_model.json", "utf8"));
const records = model.records;
const HHCS = "Health, Housing & Community Services";

const changeNotes = new Map(Object.entries({
  "Health, Housing & Community Services": "Largest all-funds increase. The FY 2026 composition is dominated by Housing & Community Services, Mental Health, Public Health, and housing/health restricted funds; do not read this as only discretionary General Fund growth.",
  "Fire & Emergency Services": "Large all-funds increase. FY 2026 Fire is still mostly General Fund, with visible restricted/public-safety and emergency-preparedness funding in the department financial summary.",
  "Police": "Police grows on an all-funds basis and remains overwhelmingly General Fund supported. In FY 2026 the biggest internal line is Police Operations.",
  "Berkeley Public Library": "Library grows on an all-funds basis. The library is not parsed into the same department financial-summary drilldown format in this source section, so this row stays at summary level.",
  "City Manager's Office": "Moderate all-funds increase. FY 2026 spending is spread across administration, economic development, animal services, neighborhood services, and business district funds.",
  "Parks, Recreation & Waterfront": "All-funds decline. Parks has meaningful restricted tax, marina, infrastructure, and capital components, so changes can reflect project/fund timing rather than only service-level changes.",
  "Public Works": "All-funds decline, but the department remains the largest citywide budget line. Public Works is heavily shaped by capital, enterprise, transportation, sewer, zero-waste, and infrastructure funds.",
  "Non-Departmental": "All-funds decline. This is not a normal operating department; it contains transfers, debt/insurance/allocation-like costs, reserves, and other citywide obligations.",
  "Rent Stabilization Board": "All-funds spending remains outside the General Fund view. This is why the Rent Stabilization Board can show $0 in General Fund but still appear as an all-funds department.",
}));

function recordsWhere(predicate) {
  return records.filter(predicate);
}

function groupedDepartmentChildren({ basis, department }) {
  const detailRows = recordsWhere((r) => r.basis === basis && r.parent === department && r.dimension !== "fund_type_to_category");
  const groups = new Map();
  for (const row of detailRows) {
    if (!groups.has(row.dimension)) groups.set(row.dimension, []);
    groups.get(row.dimension).push(row);
  }
  const labels = {
    divisions: "Divisions",
    funds: "Funding sources",
    types: "Spending types",
  };
  return [...groups.entries()].map(([dimension, rows]) => {
    const sorted = [...rows].sort((a, b) => b.amount - a.amount);
    const total = sum(rows);
    const adjustment = rows.find((x) => x.amount < 0);
    return node({
      id: `${basis}-${slug(department)}-${dimension}`,
      name: labels[dimension] ?? dimension,
      amount: total,
      note: adjustment ? `Includes ${money(adjustment.amount)} adjustment line from the source table.` : "",
      source: rows[0]?.source_table ?? "",
      children: sorted.map((x, i) => {
        if (basis === "all_funds" && department === HHCS && dimension === "divisions") {
          const gfRow = recordsWhere((r) =>
            r.basis === "general_fund" &&
            r.dimension === "divisions" &&
            r.department === HHCS &&
            r.name === x.name
          )[0];
          const gf = gfRow?.amount ?? 0;
          const other = x.amount - gf;
          const splitNote = gf
            ? `Funding source split: ${money(gf)} from the General Fund and ${money(other)} from non-General-Fund or restricted sources not further allocated by division in the parsed source.`
            : "No separate General Fund division row was parsed for this line.";
          return node({
            id: `${basis}-${slug(department)}-${dimension}-${i}`,
            name: x.name,
            amount: x.amount,
            note: [x.note, splitNote].filter(Boolean).join(" "),
            source: x.source_table ?? "",
            profile: {
              hhcsDivision: true,
              allFundsAmount: x.amount,
              generalFundAmount: gf,
              nonGeneralFundAmount: other,
              gfShare: x.amount ? gf / x.amount : null,
            },
            children: [
              node({
                id: `${basis}-${slug(department)}-${dimension}-${i}-gf`,
                name: "Funding source: General Fund",
                amount: gf,
                note: "Exact matching row from General Fund Expenditures by Division.",
                source: gfRow?.source_table ?? "General Fund Expenditures by Division",
              }),
              node({
                id: `${basis}-${slug(department)}-${dimension}-${i}-other`,
                name: "Funding source: non-General-Fund / restricted",
                amount: other,
                note: "Calculated as all-funds division total minus the General Fund funding source. The source does not break this restricted/non-General-Fund amount down by fund at the division level.",
                source: `${x.source_table ?? ""}; General Fund Expenditures by Division`,
              }),
            ].filter((child) => child.amount !== 0),
          });
        }
        return node({
          id: `${basis}-${slug(department)}-${dimension}-${i}`,
          name: x.name,
          amount: x.amount,
          note: x.note ?? "",
          source: x.source_table ?? "",
        });
      }),
    });
  }).sort((a, b) => {
    const order = ["Divisions", "Funding sources", "Spending types"];
    return order.indexOf(a.name) - order.indexOf(b.name);
  });
}

function departmentNodes(basis) {
  const allFundsByDepartment = new Map(recordsWhere((r) => r.basis === "all_funds" && r.level === "department").map((r) => [r.department, r]));
  const generalFundByDepartment = new Map(recordsWhere((r) => r.basis === "general_fund" && r.level === "department").map((r) => [r.department, r]));
  return recordsWhere((r) => r.basis === basis && r.level === "department")
    .sort((a, b) => b.amount - a.amount)
    .map((d, i) => {
      const children = groupedDepartmentChildren({ basis, department: d.name });
      const allFunds = allFundsByDepartment.get(d.name);
      const generalFund = generalFundByDepartment.get(d.name);
      const parsedDimensions = children.map((child) => child.name);
      return node({
        id: `${basis}-dept-${i}`,
        name: d.name,
        amount: d.amount,
        fy2024: d.fy2024_adopted,
        note: d.note || (parsedDimensions.length
          ? `Expand for parsed ${parsedDimensions.map((x) => x.toLowerCase()).join(", ")} from the department financial summary.`
          : "No department financial-summary drilldown page was parsed for this row in the source PDF section."),
        source: d.source_table,
        children,
        profile: {
          basis,
          allFundsAmount: allFunds?.amount ?? null,
          generalFundAmount: generalFund?.amount ?? null,
          gfShare: allFunds?.amount ? (generalFund?.amount ?? 0) / allFunds.amount : null,
          parsedDimensions,
        },
      });
    });
}

function fundCategoryNodes() {
  const rows = recordsWhere((r) => r.dimension === "fund_type_to_category").filter((r) => r.amount !== 0);
  const totals = new Map();
  for (const row of rows) totals.set(row.fund_type, (totals.get(row.fund_type) ?? 0) + row.amount);
  return [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([fund, amount], i) => node({
    id: `fund-${i}`,
    name: fund,
    amount,
    children: rows.filter((r) => r.fund_type === fund).sort((a, b) => b.amount - a.amount).map((r, j) => node({
      id: `fund-${i}-cat-${j}`,
      name: r.name,
      amount: r.amount,
      source: r.source_table,
    })),
  }));
}

const fundingControlGroups = [
  {
    name: "Discretionary General Fund",
    fundTypes: ["General Fund"],
    note: "The main Council-discretionary operating fund. This is the cleanest lens for tradeoffs across core services.",
  },
  {
    name: "Enterprise / User-Fee Funds",
    fundTypes: ["Enterprise Funds"],
    note: "Business-like funds supported by charges, fees, or dedicated operating revenues, not broad discretionary taxes.",
  },
  {
    name: "Special Revenue / Restricted Taxes",
    fundTypes: ["Special Revenue Funds"],
    note: "Special taxes, assessments, and dedicated revenues whose use is usually legally or programmatically restricted.",
  },
  {
    name: "Grant Funds",
    fundTypes: ["Grant Funds"],
    note: "Federal, state, county, and other grant-backed spending; often restricted to specific purposes and time windows.",
  },
  {
    name: "Capital Project Funds",
    fundTypes: ["Capital Projects Funds"],
    note: "Project and infrastructure spending. Year-to-year changes often reflect project timing rather than ongoing service levels.",
  },
  {
    name: "Internal Service / Allocation Funds",
    fundTypes: ["Internal Service Funds"],
    note: "Central services and cost-allocation funds that support departments internally.",
  },
  {
    name: "All Other Funds",
    fundTypes: ["All Other Funds"],
    note: "Other restricted or special-purpose funds that do not fit the primary fund-type buckets above.",
  },
];

function fundingControlNodes() {
  const byFundType = new Map(fundCategoryChildren.map((child) => [child.name, child]));
  return fundingControlGroups.map((group, i) => {
    const fundTypeChildren = group.fundTypes.map((fundType, j) => {
      const fundNode = byFundType.get(fundType);
      return node({
        id: `control-${i}-fund-${j}`,
        name: fundType,
        amount: fundNode?.amount ?? 0,
        note: fundNode?.note ?? "",
        source: "Expenditure by Category and Fund Type Fiscal Year 2026",
        children: fundNode?.children ?? [],
      });
    });
    return node({
      id: `control-${i}`,
      name: group.name,
      amount: sum(fundTypeChildren),
      note: group.note,
      source: "Derived grouping of source fund types from Expenditure by Category and Fund Type Fiscal Year 2026",
      children: fundTypeChildren,
    });
  }).sort((a, b) => b.amount - a.amount);
}

function communityAgencyNodes() {
  const allocations = recordsWhere((r) => r.basis === "community_agencies" && r.dimension === "community_agency_allocations");
  const agencies = recordsWhere((r) => r.basis === "community_agencies" && r.dimension === "community_agency_rollups");
  const hspePrograms = recordsWhere((r) => r.basis === "community_agencies" && r.dimension === "hspe_program_descriptions");
  const measurePForecast = recordsWhere((r) => r.basis === "community_agencies" && r.dimension === "hspe_measure_p_forecast" && r.agency);
  const motelExpiring = recordsWhere((r) => r.basis === "community_agencies" && r.dimension === "hspe_motel_expiring" && r.agency);
  const allocationsByAgency = new Map();
  const hspeByAgency = new Map();
  const measurePByAgency = new Map();
  const motelByAgency = new Map();
  for (const row of allocations) {
    if (!allocationsByAgency.has(row.agency)) allocationsByAgency.set(row.agency, []);
    allocationsByAgency.get(row.agency).push(row);
  }
  for (const row of hspePrograms) {
    if (!hspeByAgency.has(row.agency)) hspeByAgency.set(row.agency, []);
    hspeByAgency.get(row.agency).push(row);
  }
  for (const row of measurePForecast) {
    if (!measurePByAgency.has(row.agency)) measurePByAgency.set(row.agency, []);
    measurePByAgency.get(row.agency).push(row);
  }
  for (const row of motelExpiring) {
    if (!motelByAgency.has(row.agency)) motelByAgency.set(row.agency, []);
    motelByAgency.get(row.agency).push(row);
  }

  function fundingParts(row) {
    return [
      ["CDBG", row.cdbg],
      ["CSBG", row.csbg],
      ["ESG", row.esg],
      ["GF Measure P", row.gf_measure_p],
      ["GF U1", row.gf_u1],
      ["General Fund", row.general_fund],
      ["Public Safety", row.gf_reimagining_public_safety],
      ["Other Funds", row.other_funds],
    ].filter(([, amount]) => amount);
  }

  function hspeProgramNode(row, id) {
    const clientText = row.clients_served ? `${row.clients_served} clients served` : "clients served not parsed";
    const budgetPerClient = Number(row.clients_served) ? row.program_budget / Number(row.clients_served) : null;
    return node({
      id,
      name: row.program,
      amount: row.program_budget,
      badge: "HSPE detail",
      note: `${clientText}. ${row.description}`,
      source: `${row.source_table}; ${row.source_pdf}; text line ${row.source_line_start}`,
      profile: {
        hspeProgram: true,
        programBudget: row.program_budget,
        clientsServed: row.clients_served || "n/a",
        budgetPerClient,
        sourceUrl: row.source_url,
        localPdf: row.local_pdf,
        sourceLines: row.source_lines,
        evidenceType: row.evidence_type,
      },
    });
  }

  function measurePForecastNode(row, id) {
    return node({
      id,
      name: row.item,
      amount: row.fy2026_adopted ?? row.fy2025_adopted ?? row.amount,
      fy2024: row.fy2025_adopted,
      badge: "Measure P",
      note: "Measure P forecast row from the May 6, 2026 HSPE agenda packet. This is supplemental forecast/adopted-budget evidence, not invoice-level actual spending.",
      source: `${row.source_table}; ${row.source_pdf}; text line ${row.source_line_start}`,
      profile: {
        measurePForecast: true,
        item: row.item,
        agency: row.agency,
        fy2025Adopted: row.fy2025_adopted,
        fy2026Adopted: row.fy2026_adopted,
        sourceUrl: row.source_url,
        localPdf: row.local_pdf,
        sourceLines: row.source_lines,
        evidenceType: row.evidence_type,
      },
    });
  }

  function motelExpiringNode(row, id) {
    return node({
      id,
      name: `${row.motel} - ${row.program}`,
      amount: row.measure_p_amount,
      badge: "Measure P",
      note: `Motel emergency shelter program listed as expiring ${row.expires}. This is supplemental Measure P context, not invoice-level actual spending.`,
      source: `${row.source_table}; ${row.source_pdf}; text line ${row.source_line_start}`,
      profile: {
        motelExpiration: true,
        motel: row.motel,
        provider: row.provider,
        program: row.program,
        expires: row.expires,
        measurePAmount: row.measure_p_amount,
        sourceUrl: row.source_url,
        localPdf: row.local_pdf,
        sourceLines: row.source_lines,
        evidenceType: row.evidence_type,
      },
    });
  }

  const agencyNames = new Set(agencies.map((agency) => agency.agency));
  const agencyNodes = agencies.sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name)).map((agency, i) => {
    const agencyAllocations = (allocationsByAgency.get(agency.agency) ?? []).sort((a, b) => b.amount - a.amount);
    const agencyHspe = (hspeByAgency.get(agency.agency) ?? []).sort((a, b) => b.amount - a.amount);
    const agencyMeasureP = (measurePByAgency.get(agency.agency) ?? []).sort((a, b) => (b.fy2026_adopted ?? 0) - (a.fy2026_adopted ?? 0));
    const agencyMotels = (motelByAgency.get(agency.agency) ?? []).sort((a, b) => b.measure_p_amount - a.measure_p_amount);
    const allocationChildren = agencyAllocations.map((r, j) => {
      const fundingParts = [
        ["CDBG", r.cdbg],
        ["CSBG", r.csbg],
        ["ESG", r.esg],
        ["GF Measure P", r.gf_measure_p],
        ["GF U1", r.gf_u1],
        ["General Fund", r.general_fund],
        ["Public Safety", r.gf_reimagining_public_safety],
        ["Other Funds", r.other_funds],
      ].filter(([, amount]) => amount);
      const displayName = r.program ? `${r.agency} - ${r.program}` : r.agency || r.name;
      return node({
        id: `community-agency-${i}-allocation-${j}`,
        name: displayName,
        amount: r.amount,
        fy2024: r.fy2024_adopted,
        badge: "FY25 allocation",
        note: fundingParts.length
          ? `Funding sources: ${fundingParts.map(([label, amount]) => `${label} ${money(amount)}`).join("; ")}.`
          : "No FY 2025 funding-source column was populated for this allocation.",
        source: `${r.source_table}, text line ${r.source_line}`,
        profile: {
          communityAllocation: true,
          serviceCategory: r.service_category,
          agency: r.agency,
          program: r.program || "n/a",
          fy2024Adopted: r.fy2024_adopted,
          fy2025Adopted: r.amount,
          cdbg: r.cdbg,
          csbg: r.csbg,
          esg: r.esg,
          gfMeasureP: r.gf_measure_p,
          gfU1: r.gf_u1,
          generalFund: r.general_fund,
          publicSafety: r.gf_reimagining_public_safety,
          otherFunds: r.other_funds,
          evidenceType: "official_budget_appendix",
        },
      });
    });
    const allocationGroup = node({
      id: `community-agency-${i}-allocations`,
      name: "FY25 allocation programs",
      amount: sum(allocationChildren),
      fy2024: allocationChildren.reduce((acc, child) => acc + (child.fy2024 ?? 0), 0),
      note: "Official FY 2025 adopted community-agency allocation rows from the budget appendix.",
      source: "FY 2025 Adopted Community Agency Allocations",
      children: allocationChildren,
    });
    const hspeGroup = node({
      id: `community-agency-${i}-hspe`,
      name: "HSPE program descriptions",
      amount: agencyHspe.reduce((acc, row) => acc + row.program_budget, 0),
      note: "Program descriptions, budgets, service narratives, and clients-served figures parsed from an HSPE agenda packet. These are not invoice-level actual spending.",
      source: "HSPE Homeless Program Descriptions",
      children: agencyHspe.map((row, j) => hspeProgramNode(row, `community-agency-${i}-hspe-${j}`)),
    });
    const measurePGroup = node({
      id: `community-agency-${i}-measure-p`,
      name: "FY25-26 Measure P forecast",
      amount: agencyMeasureP.reduce((acc, row) => acc + (row.fy2026_adopted ?? row.fy2025_adopted ?? row.amount), 0),
      fy2024: agencyMeasureP.reduce((acc, row) => acc + (row.fy2025_adopted ?? 0), 0),
      note: "Provider-linked Measure P forecast/adopted-budget rows from the May 6, 2026 HSPE agenda packet. This is a separate supplemental evidence layer.",
      source: "HSPE Transfer Tax -- Measure P Forecast",
      children: agencyMeasureP.map((row, j) => measurePForecastNode(row, `community-agency-${i}-measure-p-${j}`)),
    });
    const motelGroup = node({
      id: `community-agency-${i}-motels`,
      name: "Motel shelter expirations",
      amount: agencyMotels.reduce((acc, row) => acc + row.measure_p_amount, 0),
      note: "Motel emergency shelter programs set to expire, from the May 6, 2026 HSPE agenda packet. This is a separate supplemental evidence layer.",
      source: "HSPE Motel Emergency Shelter Programs Set to Expire",
      children: agencyMotels.map((row, j) => motelExpiringNode(row, `community-agency-${i}-motels-${j}`)),
    });
    const parts = fundingParts(agency);
    return node({
      id: `community-agency-${i}`,
      name: agency.name,
      amount: agency.amount,
      fy2024: agency.fy2024_adopted,
      badge: agencyHspe.length || agencyMeasureP.length || agencyMotels.length ? "supplemental detail" : "",
      note: parts.length
        ? `FY 2025 adopted allocation rollup. Funding sources: ${parts.map(([label, amount]) => `${label} ${money(amount)}`).join("; ")}.`
        : "FY 2025 adopted allocation rollup. No funding-source column was populated for this recipient.",
      source: agency.source_table,
      profile: {
        communityAgency: true,
        programCount: agency.program_count,
        serviceCategories: agency.service_categories,
        programs: agency.programs,
        fy2024Adopted: agency.fy2024_adopted,
        fy2025Adopted: agency.amount,
        cdbg: agency.cdbg,
        csbg: agency.csbg,
        esg: agency.esg,
        gfMeasureP: agency.gf_measure_p,
        gfU1: agency.gf_u1,
        generalFund: agency.general_fund,
        publicSafety: agency.gf_reimagining_public_safety,
        otherFunds: agency.other_funds,
        hspeProgramCount: agencyHspe.length,
        hspeProgramBudget: agencyHspe.reduce((acc, row) => acc + row.program_budget, 0),
        measurePForecastCount: agencyMeasureP.length,
        measurePForecastAmount: agencyMeasureP.reduce((acc, row) => acc + (row.fy2026_adopted ?? row.fy2025_adopted ?? row.amount), 0),
        motelExpirationCount: agencyMotels.length,
        motelExpirationAmount: agencyMotels.reduce((acc, row) => acc + row.measure_p_amount, 0),
        evidenceType: agency.evidence_type,
      },
      children: [
        allocationGroup,
        agencyHspe.length ? hspeGroup : null,
        agencyMeasureP.length ? measurePGroup : null,
        agencyMotels.length ? motelGroup : null,
      ].filter(Boolean),
    });
  });
  const unmatchedHspe = hspePrograms
    .filter((row) => !agencyNames.has(row.agency))
    .sort((a, b) => a.agency.localeCompare(b.agency) || b.amount - a.amount);
  if (!unmatchedHspe.length) return agencyNodes;
  const byUnmatchedAgency = new Map();
  for (const row of unmatchedHspe) {
    if (!byUnmatchedAgency.has(row.agency || "Unclassified")) byUnmatchedAgency.set(row.agency || "Unclassified", []);
    byUnmatchedAgency.get(row.agency || "Unclassified").push(row);
  }
  const unmatchedChildren = [...byUnmatchedAgency.entries()].map(([agency, rows], i) => node({
    id: `community-unmatched-hspe-${i}`,
    name: agency,
    amount: rows.reduce((acc, row) => acc + row.program_budget, 0),
    badge: "supplemental",
    note: "HSPE program descriptions parsed from an agenda packet, but no matching FY25 community-agency allocation recipient was found in the adopted appendix rollup.",
    source: "HSPE Homeless Program Descriptions",
    children: rows.map((row, j) => hspeProgramNode(row, `community-unmatched-hspe-${i}-${j}`)),
  })).sort((a, b) => b.amount - a.amount);
  return [
    ...agencyNodes,
    node({
      id: "community-unmatched-hspe",
      name: "Supplemental HSPE rows without FY25 agency match",
      amount: sum(unmatchedChildren),
      badge: "supplemental",
      note: "These HSPE program-description rows are visible as supplemental evidence, but they do not have a matching recipient in the FY25 adopted community-agency allocation rollup. Do not add this group to the official FY25 allocation total.",
      source: "HSPE Homeless Program Descriptions",
      children: unmatchedChildren,
    }),
  ];
}

function measurePNodes() {
  const forecastRows = recordsWhere((r) => r.basis === "community_agencies" && r.dimension === "hspe_measure_p_forecast");
  const motelRows = recordsWhere((r) => r.basis === "community_agencies" && r.dimension === "hspe_motel_expiring");
  const byItem = new Map(forecastRows.map((row) => [row.item, row]));
  const valueFor = (row) => row?.fy2026_adopted ?? row?.fy2025_adopted ?? row?.amount ?? 0;
  const changeFor = (row) => row?.fy2025_adopted ?? null;

  function forecastNode(row, id, extra = {}) {
    return node({
      id,
      name: row.item,
      amount: valueFor(row),
      fy2024: changeFor(row),
      badge: row.agency ? "provider" : "",
      note: row.note ?? "Measure P forecast/adopted-budget row from the May 6, 2026 HSPE agenda packet.",
      source: `${row.source_table}; ${row.source_pdf}; text line ${row.source_line_start}`,
      profile: {
        measurePForecast: true,
        item: row.item,
        agency: row.agency || "n/a",
        fy2025Adopted: row.fy2025_adopted,
        fy2026Adopted: row.fy2026_adopted,
        sourceUrl: row.source_url,
        localPdf: row.local_pdf,
        sourceLines: row.source_lines,
        evidenceType: row.evidence_type,
        ...extra,
      },
    });
  }

  function motelNode(row, id) {
    return node({
      id,
      name: `${row.motel} - ${row.program}`,
      amount: row.measure_p_amount,
      badge: row.provider_code,
      note: `Motel emergency shelter program listed as expiring ${row.expires}. Supplemental Measure P context from the May 6, 2026 HSPE agenda packet.`,
      source: `${row.source_table}; ${row.source_pdf}; text line ${row.source_line_start}`,
      profile: {
        motelExpiration: true,
        motel: row.motel,
        provider: row.provider,
        program: row.program,
        expires: row.expires,
        measurePAmount: row.measure_p_amount,
        sourceUrl: row.source_url,
        localPdf: row.local_pdf,
        sourceLines: row.source_lines,
        evidenceType: row.evidence_type,
      },
    });
  }

  const overviewNames = [
    "Beginning Fund Balance",
    "Measure P Revenues*",
    "Total Revenues and Balance of Funds",
    "LESS: Total Expenses",
    "Fiscal Year Surplus (Shortfall)",
    "Ending Fund Balance",
  ];
  const personnelNames = [
    "Personnel Costs",
    "CMO: Homeless Services Coordinator",
    "CMO: Social Service Specialists",
    "Finance Accountant II",
    "HHCS: 50% Senior Management Analyst",
    "HHCS: 2 Year Limited Term Community Services Specialist II",
  ];
  const programTotal = byItem.get("Program Expenses");
  const providerRows = forecastRows.filter((row) => row.agency).sort((a, b) => valueFor(b) - valueFor(a));
  const nonProviderProgramNames = [
    "Fire: 5150 Response & Transport",
    "Training and Evaluation",
    "Homeless Response Team-Neighborhood Services",
    "Portable Toilets",
  ];
  const motelChildren = motelRows.sort((a, b) => b.measure_p_amount - a.measure_p_amount).map((row, i) => motelNode(row, `measure-p-motel-${i}`));
  const programChildren = [
    ...providerRows.map((row, i) => forecastNode(row, `measure-p-provider-${i}`)),
    ...nonProviderProgramNames
      .map((name, i) => byItem.has(name) ? forecastNode(byItem.get(name), `measure-p-program-other-${i}`, { programContext: "non_provider_program" }) : null)
      .filter(Boolean),
  ].sort((a, b) => b.amount - a.amount);

  return {
    profile: {
      measurePRoot: true,
      beginningFundBalance: valueFor(byItem.get("Beginning Fund Balance")),
      revenues: valueFor(byItem.get("Measure P Revenues*")),
      totalAvailable: valueFor(byItem.get("Total Revenues and Balance of Funds")),
      totalExpenses: valueFor(byItem.get("LESS: Total Expenses")),
      personnelCosts: valueFor(byItem.get("Personnel Costs")),
      programExpenses: valueFor(programTotal),
      surplusShortfall: valueFor(byItem.get("Fiscal Year Surplus (Shortfall)")),
      endingFundBalance: valueFor(byItem.get("Ending Fund Balance")),
      providerForecastCount: providerRows.length,
      motelExpirationCount: motelRows.length,
      providerForecastAmount: providerRows.reduce((acc, row) => acc + valueFor(row), 0),
      motelExpirationAmount: sum(motelChildren),
    },
    children: [
      node({
        id: "measure-p-overview",
        name: "Fund Balance / Revenue / Totals",
        amount: valueFor(byItem.get("Total Revenues and Balance of Funds")),
        fy2024: byItem.get("Total Revenues and Balance of Funds")?.fy2025_adopted ?? null,
        note: "Top-level Measure P forecast rows. This group includes fund balance, revenues, total available funds, expenses, surplus/shortfall, and ending balance, so children are contextual rows rather than additive parts.",
        source: "HSPE Transfer Tax -- Measure P Forecast",
        children: overviewNames.map((name, i) => byItem.has(name) ? forecastNode(byItem.get(name), `measure-p-overview-${i}`, { programContext: "overview" }) : null).filter(Boolean),
      }),
      node({
        id: "measure-p-personnel",
        name: "Personnel Costs",
        amount: valueFor(byItem.get("Personnel Costs")),
        fy2024: byItem.get("Personnel Costs")?.fy2025_adopted ?? null,
        note: "Personnel-cost section of the Measure P forecast table. The first row is the section total; child detail rows show positions/roles.",
        source: "HSPE Transfer Tax -- Measure P Forecast",
        children: personnelNames.map((name, i) => byItem.has(name) ? forecastNode(byItem.get(name), `measure-p-personnel-${i}`, { programContext: i === 0 ? "section_total" : "personnel_detail" }) : null).filter(Boolean),
      }),
      node({
        id: "measure-p-programs",
        name: "Program Expenses",
        amount: valueFor(programTotal),
        fy2024: programTotal?.fy2025_adopted ?? null,
        note: "Program-expense section of the Measure P forecast table. Includes provider-linked rows and non-provider program rows. This total is the correct FY 2026 section total; child rows should be read as detail/context.",
        source: "HSPE Transfer Tax -- Measure P Forecast",
        children: programChildren,
      }),
      node({
        id: "measure-p-motels",
        name: "Motel Shelter Expirations",
        amount: sum(motelChildren),
        note: "Separate May 6, 2026 HSPE table listing motel emergency shelter programs set to expire and their Measure P amounts. This is not part of the Transfer Tax forecast table total.",
        source: "HSPE Motel Emergency Shelter Programs Set to Expire",
        children: motelChildren,
      }),
    ],
  };
}

function coverageNodes() {
  const count = (predicate) => recordsWhere(predicate).length;
  const sumField = (rows, field) => rows.reduce((acc, row) => acc + Number(row[field] || 0), 0);
  const positionRows = recordsWhere((r) => r.basis === "staffing" && r.dimension === "position_summary");
  const officialRows = recordsWhere((r) =>
    r.scenario === "adopted" &&
    (
      (r.basis === "all_funds" && r.dimension === "department") ||
      (r.basis === "general_fund" && r.dimension === "department") ||
      (r.basis === "community_agencies" && ["community_agency_rollups", "community_agency_allocations"].includes(r.dimension)) ||
      (r.basis === "staffing" && r.dimension === "position_summary")
    )
  );
  const matchedPositionRows = positionRows.filter((r) => r.salary_match_status === "matched");
  const unmatchedPositiveRows = positionRows.filter((r) => r.salary_match_status !== "matched" && r.fy2026_adopted > 0);
  const matchedFte = sumField(matchedPositionRows, "fy2026_adopted");
  const totalFte = sumField(positionRows, "fy2026_adopted");
  const salaryMin = sumField(matchedPositionRows, "fte_salary_min");
  const salaryMax = sumField(matchedPositionRows, "fte_salary_max");
  const hspePrograms = recordsWhere((r) => r.dimension === "hspe_program_descriptions");
  const agencyNames = new Set(recordsWhere((r) => r.dimension === "community_agency_rollups").map((r) => r.agency));
  const unmatchedHspe = hspePrograms.filter((r) => !agencyNames.has(r.agency));
  const measurePForecast = recordsWhere((r) => r.dimension === "hspe_measure_p_forecast");
  const providerMeasureP = measurePForecast.filter((r) => r.agency);
  const payrollRows = recordsWhere((r) => r.basis === "state_controller_payroll" && r.dimension === "payroll_department");
  const source = "Generated from normalized budget model and parsed source manifests";

  function coverageItem(id, name, amount, unit, note, profile = {}) {
    return node({
      id,
      name,
      amount,
      unit,
      note,
      source,
      profile: {
        coverageItem: true,
        evidenceType: profile.evidenceType || "derived_coverage_fact",
        coverageStatus: profile.coverageStatus || "context",
        ...profile,
      },
    });
  }

  return {
    profile: {
      coverageRoot: true,
      officialAgencyCount: count((r) => r.dimension === "community_agency_rollups"),
      officialAllocationRows: count((r) => r.dimension === "community_agency_allocations"),
      hspeProgramRows: hspePrograms.length,
      measurePForecastRows: measurePForecast.length,
      motelExpirationRows: count((r) => r.dimension === "hspe_motel_expiring"),
      payrollDepartmentRows: payrollRows.length,
      payrollEmployeeRecords: payrollRows.reduce((acc, row) => acc + Number(row.employee_records || 0), 0),
      payrollTotalCompensation: payrollRows.reduce((acc, row) => acc + Number(row.total_compensation || 0), 0),
      salaryMatchedFte: matchedFte,
      salaryTotalFte: totalFte,
      salaryCoverage: matchedFte / totalFte,
      unmatchedPositiveTitleRows: unmatchedPositiveRows.length,
      unmatchedPositiveFte: sumField(unmatchedPositiveRows, "fy2026_adopted"),
    },
    children: [
      node({
        id: "coverage-official",
        name: "Official Budget / Appendix Rows",
        amount: officialRows.length,
        unit: "count",
        note: "Rows parsed from the City budget PDF, adopted budget appendix, and official City pay schedule inputs.",
        source,
        children: [
          coverageItem("coverage-official-departments", "All-funds department totals", count((r) => r.basis === "all_funds" && r.dimension === "department"), "count", "Official FY 2026 all-funds department total rows.", { evidenceType: "official_budget_pdf" }),
          coverageItem("coverage-official-gf", "General Fund department totals", count((r) => r.basis === "general_fund" && r.dimension === "department"), "count", "Official FY 2026 General Fund department rows.", { evidenceType: "official_budget_pdf" }),
          coverageItem("coverage-official-agency", "FY25 community-agency allocation rows", count((r) => r.dimension === "community_agency_allocations"), "count", "Official FY 2025 adopted community-agency allocation appendix rows.", { evidenceType: "official_budget_appendix" }),
          coverageItem("coverage-official-staffing", "FY26 position-title rows", positionRows.length, "count", "Official FY 2026 position-title FTE rows parsed from the budget appendix.", { evidenceType: "official_budget_appendix" }),
          coverageItem("coverage-official-payroll", "State Controller 2024 payroll subdivisions", payrollRows.length, "count", `${payrollRows.length} DepartmentOrSubdivision rows and ${payrollRows.reduce((acc, row) => acc + Number(row.employee_records || 0), 0)} compensation records are parsed from the official State Controller export.`, { evidenceType: "official_state_controller_payroll", coverageStatus: "parsed" }),
        ],
      }),
      node({
        id: "coverage-supplemental",
        name: "Supplemental HSPE Evidence",
        amount: hspePrograms.length + measurePForecast.length + count((r) => r.dimension === "hspe_motel_expiring"),
        unit: "count",
        note: "External HSPE agenda-packet rows that add program, Measure P, and motel-expiration detail. These are not invoice-level actual spending.",
        source,
        children: [
          coverageItem("coverage-hspe-programs", "HSPE program-description rows", hspePrograms.length, "count", `${hspePrograms.length - unmatchedHspe.length} rows join to official FY25 agency recipients; ${unmatchedHspe.length} remain supplemental/unmatched.`, { evidenceType: "external_agenda_packet_program_description", coverageStatus: unmatchedHspe.length ? "partial_join" : "joined" }),
          coverageItem("coverage-hspe-measure-p", "HSPE Measure P forecast rows", measurePForecast.length, "count", `${providerMeasureP.length} provider-linked rows are shown under agencies and all ${measurePForecast.length} rows are shown in the Measure P Forecast tab.`, { evidenceType: "external_agenda_packet_measure_p_forecast" }),
          coverageItem("coverage-hspe-motels", "Motel shelter expiration rows", count((r) => r.dimension === "hspe_motel_expiring"), "count", "All parsed motel-expiration rows join to Dorothy Day or Insight Housing and also appear in the Measure P Forecast tab.", { evidenceType: "external_agenda_packet_motel_expiration_measure_p" }),
        ],
      }),
      node({
        id: "coverage-salary",
        name: "Salary-Range Coverage",
        amount: matchedFte,
        fy2024: totalFte,
        unit: "fte",
        note: "Position-title FTE joined to the City benefited pay schedule. Salary ranges are base pay only, not actual payroll.",
        source,
        children: [
          coverageItem("coverage-salary-matched", "Matched FTE", matchedFte, "fte", `${matchedPositionRows.length} of ${positionRows.length} position rows have pay-schedule matches.`, { evidenceType: "derived_pay_schedule_join", coverageStatus: "matched" }),
          coverageItem("coverage-salary-unmatched", "Unmatched positive FTE", sumField(unmatchedPositiveRows, "fy2026_adopted"), "fte", `${unmatchedPositiveRows.length} positive-FTE title rows remain unmatched: ${unmatchedPositiveRows.map((r) => r.name).join("; ")}.`, { evidenceType: "derived_pay_schedule_join", coverageStatus: "unmatched" }),
          coverageItem("coverage-salary-range", "Matched base salary range midpoint", (salaryMin + salaryMax) / 2, "money", `Matched base salary range is ${money(salaryMin)}-${money(salaryMax)}. Excludes benefits, overtime, vacancies, premium pays, and exact step placement.`, { evidenceType: "derived_pay_schedule_join", coverageStatus: "estimate" }),
        ],
      }),
      node({
        id: "coverage-known-gaps",
        name: "Known Data Gaps",
        amount: 4,
        unit: "count",
        note: "Known gaps that should not be hidden by the UI.",
        source,
        children: [
          coverageItem("coverage-gap-payroll", "Actual payroll parsed separately", 1, "count", "Calendar-year 2024 State Controller compensation is parsed into the Actual Payroll tab. It remains separate from FY 2026 budget/FTE estimates because the time period and definitions differ.", { coverageStatus: "parsed_separate_source", evidenceType: "official_state_controller_payroll" }),
          coverageItem("coverage-gap-rent-library", "Library and Rent Board financial-summary detail", 1, "count", "Berkeley Public Library and Rent Stabilization Board do not have ordinary department financial-summary pages parsed from the same budget section.", { coverageStatus: "source_shape_gap" }),
          coverageItem("coverage-gap-nonadditive", "Non-additive supplemental rows", 1, "count", "Measure P and HSPE supplemental rows include totals, balances, forecast rows, and context tables; they must not be summed into official agency allocation totals.", { coverageStatus: "non_additive" }),
          coverageItem("coverage-gap-unmatched", "Remaining unmatched salary titles", unmatchedPositiveRows.length, "count", "Only titles with clear pay-schedule equivalents should be manually mapped.", { coverageStatus: "partial_join" }),
        ],
      }),
    ],
  };
}

function staffingNodes() {
  const staffing = recordsWhere((r) => r.basis === "staffing" && r.dimension === "fte_by_department");
  const positionsByDepartment = new Map();
  for (const row of recordsWhere((r) => r.basis === "staffing" && r.dimension === "position_pay_ranges")) {
    if (!positionsByDepartment.has(row.department)) positionsByDepartment.set(row.department, []);
    positionsByDepartment.get(row.department).push(row);
  }
  const salaryBenefits = new Map(recordsWhere((r) =>
    r.basis === "all_funds" &&
    r.dimension === "types" &&
    r.name === "Salaries & Benefits"
  ).map((r) => [r.department, r.amount]));
  return staffing.map((row, i) => {
    const salariesBenefits = salaryBenefits.get(row.department) ?? 0;
    const positionRows = (positionsByDepartment.get(row.department) ?? []).sort((a, b) => (b.fte ?? 0) - (a.fte ?? 0));
    const positionBasePayMin = positionRows.reduce((acc, x) => acc + (x.fte_annual_min ?? 0), 0);
    const positionBasePayMax = positionRows.reduce((acc, x) => acc + (x.fte_annual_max ?? 0), 0);
    const positionBasePayMid = positionBasePayMin && positionBasePayMax ? (positionBasePayMin + positionBasePayMax) / 2 : 0;
    const perFte = row.total_fte && salariesBenefits ? salariesBenefits / row.total_fte : null;
    return node({
      id: `staffing-${i}`,
      name: row.department,
      amount: salariesBenefits || positionBasePayMid,
      note: salariesBenefits
        ? `FY 2026 Salaries & Benefits divided by FY 2026 adopted FTE. This is budgeted salary-plus-benefits cost per FTE, not average salary.`
        : positionRows.length
          ? `FY 2026 department Salaries & Benefits was not parsed, but external position detail can be joined to the City pay schedule for a base-pay range. City budget appendix shows ${row.total_fte.toFixed(2)} FTE; the external Rent Board position-detail PDF totals ${positionRows.reduce((acc, x) => acc + (x.fte ?? 0), 0).toFixed(2)} FTE.`
        : `FY 2026 FTE is available, but this department's all-funds Salaries & Benefits line was not parsed from an ordinary department financial-summary page.`,
      source: `${row.source_table}; Salaries & Benefits from department financial summaries where parsed`,
      children: positionRows.map((x, j) => node({
        id: `staffing-${i}-position-${j}`,
        name: x.name,
        amount: x.amount,
        note: x.note ?? "",
        source: x.source_table ?? "",
        profile: {
          positionPay: true,
          fte: x.fte,
          payScheduleTitle: x.pay_schedule_title,
          jobClass: x.job_class,
          groupBu: x.group_bu,
          hourlyMin: x.hourly_min,
          hourlyMax: x.hourly_max,
          annualMin: x.annual_min,
          annualMax: x.annual_max,
          fteAnnualMin: x.fte_annual_min,
          fteAnnualMax: x.fte_annual_max,
          effectiveDate: x.effective_date,
        },
      })),
      profile: {
        staffing: true,
        totalFte: row.total_fte,
        generalFundFte: row.general_fund_fte,
        otherFundsFte: row.other_funds_fte,
        salariesBenefits,
        salariesBenefitsPerFte: perFte,
        positionDetailFte: positionRows.length ? positionRows.reduce((acc, x) => acc + (x.fte ?? 0), 0) : null,
        positionBasePayMin: positionBasePayMin || null,
        positionBasePayMax: positionBasePayMax || null,
      },
    });
  }).sort((a, b) => {
    const aPer = a.profile?.salariesBenefitsPerFte ?? -1;
    const bPer = b.profile?.salariesBenefitsPerFte ?? -1;
    return bPer - aPer;
  });
}

function payrollNodes() {
  const budgetDepartments = recordsWhere((r) => r.basis === "state_controller_payroll" && r.dimension === "payroll_budget_department")
    .sort((a, b) => b.total_compensation - a.total_compensation);
  const departments = recordsWhere((r) => r.basis === "state_controller_payroll" && r.dimension === "payroll_department")
    .sort((a, b) => b.total_compensation - a.total_compensation);
  const positions = recordsWhere((r) => r.basis === "state_controller_payroll" && r.dimension === "payroll_position")
    .sort((a, b) => b.total_compensation - a.total_compensation);
  const reviewRows = recordsWhere((r) => r.basis === "state_controller_payroll" && r.dimension === "payroll_crosswalk_review")
    .sort((a, b) => b.total_compensation - a.total_compensation);
  const totals = departments.reduce((acc, row) => {
    acc.employeeRecords += Number(row.employee_records || 0);
    acc.regularPay += Number(row.regular_pay || 0);
    acc.overtimePay += Number(row.overtime_pay || 0);
    acc.lumpSumPay += Number(row.lump_sum_pay || 0);
    acc.otherPay += Number(row.other_pay || 0);
    acc.totalWages += Number(row.total_wages || 0);
    acc.definedBenefit += Number(row.defined_benefit_plan_contribution || 0);
    acc.employeeRetirementCost += Number(row.employees_retirement_cost_covered || 0);
    acc.deferredComp += Number(row.deferred_compensation_plan || 0);
    acc.healthDentalVision += Number(row.health_dental_vision || 0);
    acc.retirementHealth += Number(row.total_retirement_health_contribution || 0);
    acc.totalCompensation += Number(row.total_compensation || 0);
    return acc;
  }, {
    employeeRecords: 0,
    regularPay: 0,
    overtimePay: 0,
    lumpSumPay: 0,
    otherPay: 0,
    totalWages: 0,
    definedBenefit: 0,
    employeeRetirementCost: 0,
    deferredComp: 0,
    healthDentalVision: 0,
    retirementHealth: 0,
    totalCompensation: 0,
  });

  const payrollChild = (row, id, profileType) => node({
    id,
    name: row.name,
    amount: row.total_compensation,
    badge: `${row.employee_records} records`,
    note: row.note,
    source: `${row.source_table}; ${row.source_file}`,
    profile: {
      [profileType]: true,
      employeeRecords: row.employee_records,
      positionCount: row.position_count,
      departmentCount: row.department_count,
      regularPay: row.regular_pay,
      overtimePay: row.overtime_pay,
      lumpSumPay: row.lump_sum_pay,
      otherPay: row.other_pay,
      totalWages: row.total_wages,
      definedBenefit: row.defined_benefit_plan_contribution,
      employeeRetirementCost: row.employees_retirement_cost_covered,
      deferredComp: row.deferred_compensation_plan,
      healthDentalVision: row.health_dental_vision,
      retirementHealth: row.total_retirement_health_contribution,
      totalCompensation: row.total_compensation,
      minPositionSalary: row.min_position_salary_min,
      maxPositionSalary: row.max_position_salary_max,
      fiscalYear: row.fiscal_year,
    },
  });

  const budgetDepartmentChild = (row, id) => node({
    id,
    name: row.name,
    amount: row.total_compensation,
    badge: row.mapping_status === "mapped" ? `${row.employee_records} records` : `${row.mapping_status}`,
    note: row.note,
    source: `${row.source_table}; ${row.source_file}`,
    profile: {
      payrollBudgetDepartment: true,
      employeeRecords: row.employee_records,
      payrollSubdivisionCount: row.payroll_subdivision_count,
      reviewSubdivisionCount: row.review_subdivision_count,
      unmappedSubdivisionCount: row.unmapped_subdivision_count,
      positionCountSum: row.position_count_sum,
      regularPay: row.regular_pay,
      overtimePay: row.overtime_pay,
      lumpSumPay: row.lump_sum_pay,
      otherPay: row.other_pay,
      totalWages: row.total_wages,
      retirementHealth: row.total_retirement_health_contribution,
      totalCompensation: row.total_compensation,
      fy2026AllFundsBudget: row.fy2026_all_funds_budget,
      fy2026SalariesBenefits: row.fy2026_salaries_benefits,
      fy2026TotalFte: row.fy2026_total_fte,
      compVsAllFundsBudget: row.total_compensation_vs_all_funds_budget,
      compVsSalariesBenefits: row.total_compensation_vs_salaries_benefits,
      overtimeShare: row.overtime_share_of_wages,
      retirementHealthShare: row.retirement_health_share_of_total_compensation,
      mappingStatus: row.mapping_status,
      subdivisionExamples: row.payroll_subdivision_examples,
    },
  });

  const reviewChild = (row, id) => node({
    id,
    name: row.name,
    amount: row.total_compensation,
    badge: row.map_status,
    note: row.note,
    source: `${row.source_table}; ${row.source_file}`,
    profile: {
      payrollCrosswalkReview: true,
      budgetDepartment: row.budget_department,
      payrollSubdivision: row.payroll_department_or_subdivision,
      mapStatus: row.map_status,
      mapMethod: row.map_method,
      mapNote: row.map_note,
      employeeRecords: row.employee_records,
      positionCount: row.position_count,
      totalWages: row.total_wages,
      retirementHealth: row.total_retirement_health_contribution,
      totalCompensation: row.total_compensation,
    },
  });

  return {
    profile: {
      payrollRoot: true,
      year: 2024,
      departmentCount: departments.length,
      positionCount: positions.length,
      budgetDepartmentCount: budgetDepartments.length,
      crosswalkReviewCount: reviewRows.length,
      crosswalkMappedCompensation: budgetDepartments.reduce((acc, row) => acc + Number(row.total_compensation || 0), 0),
      ...totals,
    },
    children: [
      node({
        id: "payroll-budget-departments",
        name: "By FY2026 Budget Department",
        amount: totals.totalCompensation,
        note: "State Controller 2024 compensation mapped from raw DepartmentOrSubdivision labels to FY2026 budget departments. Use this for payroll-vs-budget comparisons, subject to crosswalk review flags.",
        source: "data/state_controller_department_crosswalk.csv; data/state_controller_payroll_2024_by_budget_department.csv",
        children: budgetDepartments.map((row, i) => budgetDepartmentChild(row, `payroll-budget-department-${i}`)),
      }),
      node({
        id: "payroll-departments",
        name: "By State Controller Department / Subdivision",
        amount: totals.totalCompensation,
        note: "Actual calendar-year 2024 compensation grouped by the DepartmentOrSubdivision field reported to the State Controller. These labels are more granular and less normalized than the FY 2026 budget department names.",
        source: "California State Controller Government Compensation in California, ExpEmployees CSV",
        children: departments.map((row, i) => payrollChild(row, `payroll-department-${i}`, "payrollDepartment")),
      }),
      node({
        id: "payroll-positions",
        name: "By Position",
        amount: totals.totalCompensation,
        note: "Actual calendar-year 2024 compensation grouped by reported State Controller position title/code. This is a parallel rollup of the same compensation records, not additional spending.",
        source: "California State Controller Government Compensation in California, ExpEmployees CSV",
        children: positions.map((row, i) => payrollChild(row, `payroll-position-${i}`, "payrollPosition")),
      }),
      node({
        id: "payroll-components",
        name: "Pay Components",
        amount: totals.totalCompensation,
        note: "Wage and retirement/health components from the State Controller export. Total compensation equals Total Wages plus Total Retirement and Health Contribution.",
        source: "California State Controller Government Compensation in California, ExpEmployees CSV",
        children: [
          node({
            id: "payroll-total-wages",
            name: "Total Wages",
            amount: totals.totalWages,
            note: "Regular pay, overtime, lump sum, and other pay.",
            source: "California State Controller Government Compensation in California, ExpEmployees CSV",
            children: [
              node({ id: "payroll-regular", name: "Regular Pay", amount: totals.regularPay }),
              node({ id: "payroll-overtime", name: "Overtime Pay", amount: totals.overtimePay }),
              node({ id: "payroll-lump", name: "Lump Sum Pay", amount: totals.lumpSumPay }),
              node({ id: "payroll-other", name: "Other Pay", amount: totals.otherPay }),
            ],
          }),
          node({
            id: "payroll-retirement-health",
            name: "Retirement and Health Contributions",
            amount: totals.retirementHealth,
            note: "Defined benefit, employee retirement cost covered, deferred compensation, and health/dental/vision contributions.",
            source: "California State Controller Government Compensation in California, ExpEmployees CSV",
            children: [
              node({ id: "payroll-defined-benefit", name: "Defined Benefit Plan Contribution", amount: totals.definedBenefit }),
              node({ id: "payroll-employee-retirement", name: "Employees Retirement Cost Covered", amount: totals.employeeRetirementCost }),
              node({ id: "payroll-deferred-comp", name: "Deferred Compensation Plan", amount: totals.deferredComp }),
              node({ id: "payroll-health", name: "Health / Dental / Vision", amount: totals.healthDentalVision }),
            ],
          }),
        ],
      }),
      node({
        id: "payroll-crosswalk-review",
        name: "Crosswalk Review Rows",
        amount: reviewRows.reduce((acc, row) => acc + row.amount, 0),
        note: "Rows mapped by prefix but flagged for human review before final analysis.",
        source: "data/state_controller_department_crosswalk_review.csv",
        children: reviewRows.map((row, i) => reviewChild(row, `payroll-crosswalk-review-${i}`)),
      }),
    ],
  };
}

function positionNodes() {
  const rows = recordsWhere((r) => r.basis === "staffing" && r.dimension === "position_summary");
  const byDepartment = new Map();
  for (const row of rows) {
    if (!byDepartment.has(row.department)) byDepartment.set(row.department, []);
    byDepartment.get(row.department).push(row);
  }
  return [...byDepartment.entries()].map(([department, departmentRows], i) => {
    const total = departmentRows.reduce((acc, row) => acc + row.fy2026_adopted, 0);
    const matchedSalaryRows = departmentRows.filter((row) => row.salary_match_status === "matched" && row.fte_salary_min != null && row.fte_salary_max != null);
    const matchedFte = matchedSalaryRows.reduce((acc, row) => acc + row.fy2026_adopted, 0);
    const salaryMin = matchedSalaryRows.reduce((acc, row) => acc + row.fte_salary_min, 0);
    const salaryMax = matchedSalaryRows.reduce((acc, row) => acc + row.fte_salary_max, 0);
    return node({
      id: `positions-${i}`,
      name: department,
      amount: total,
      fy2024: departmentRows.reduce((acc, row) => acc + row.fy2024_adopted, 0),
      unit: "fte",
      badge: `${(matchedFte / total * 100).toFixed(1)}% salary matched`,
      note: `FY 2026 adopted position-title FTE for ${department}. Expand for individual titles. Salary ranges are base pay schedule ranges where matched; they exclude benefits, overtime, vacancies, and exact step placement.`,
      source: "FY 2025 and FY 2026 Position Summary by Department",
      profile: {
        positionDepartment: true,
        totalFte: total,
        matchedSalaryFte: matchedFte,
        salaryMin,
        salaryMax,
      },
      children: departmentRows
        .sort((a, b) => b.fy2026_adopted - a.fy2026_adopted || a.name.localeCompare(b.name))
        .map((row, j) => node({
          id: `positions-${i}-title-${j}`,
          name: row.name,
          amount: row.fy2026_adopted,
          fy2024: row.fy2024_adopted,
          unit: "fte",
          note: row.salary_match_status === "matched"
            ? `${row.note ?? ""} Salary range uses the City benefited pay schedule and is multiplied by FY 2026 adopted FTE. ${row.salary_match_note ?? ""}`.trim()
            : `${row.note ?? ""} No benefited pay-schedule salary range was matched for this title.`.trim(),
          source: row.source_table ?? "",
          profile: {
            positionSummary: true,
            fy2021Actual: row.fy2021_actual,
            fy2022Actual: row.fy2022_actual,
            fy2023Actual: row.fy2023_actual,
            fy2024Actual: row.fy2024_actual,
            fy2024Adopted: row.fy2024_adopted,
            fy2025Adopted: row.fy2025_adopted,
            fy2026Adopted: row.fy2026_adopted,
            salaryMatchStatus: row.salary_match_status,
            salaryMatchMethod: row.salary_match_method,
            payScheduleTitles: row.pay_schedule_titles,
            jobClasses: row.job_classes,
            groupBus: row.group_bus,
            hourlyMin: row.hourly_min,
            hourlyMax: row.hourly_max,
            annualMin: row.annual_min,
            annualMax: row.annual_max,
            fteSalaryMin: row.fte_salary_min,
            fteSalaryMax: row.fte_salary_max,
            salaryEffectiveDates: row.salary_effective_dates,
            salaryMatchNote: row.salary_match_note,
          },
        })),
    });
  }).sort((a, b) => b.amount - a.amount);
}

function unmatchedSalaryNodes() {
  return recordsWhere((r) =>
    r.basis === "staffing" &&
    r.dimension === "position_summary" &&
    r.salary_match_status !== "matched" &&
    r.fy2026_adopted > 0
  )
    .sort((a, b) => b.fy2026_adopted - a.fy2026_adopted || a.department.localeCompare(b.department) || a.name.localeCompare(b.name))
    .map((row, i) => node({
      id: `unmatched-${i}`,
      name: `${row.department} - ${row.name}`,
      amount: row.fy2026_adopted,
      fy2024: row.fy2024_adopted,
      unit: "fte",
      badge: "unmatched",
      note: "No benefited pay-schedule salary range was matched for this positive-FTE title. Add a manual mapping in scripts/create_position_salary_ranges.mjs only when the pay-schedule equivalent is clear.",
      source: `${row.source_table}; City benefited pay schedule approved 03/24/2026`,
      profile: {
        positionSummary: true,
        fy2021Actual: row.fy2021_actual,
        fy2022Actual: row.fy2022_actual,
        fy2023Actual: row.fy2023_actual,
        fy2024Actual: row.fy2024_actual,
        fy2024Adopted: row.fy2024_adopted,
        fy2025Adopted: row.fy2025_adopted,
        fy2026Adopted: row.fy2026_adopted,
        salaryMatchStatus: row.salary_match_status,
        salaryMatchMethod: row.salary_match_method,
        payScheduleTitles: row.pay_schedule_titles,
        jobClasses: row.job_classes,
        groupBus: row.group_bus,
        hourlyMin: row.hourly_min,
        hourlyMax: row.hourly_max,
        annualMin: row.annual_min,
        annualMax: row.annual_max,
        fteSalaryMin: row.fte_salary_min,
        fteSalaryMax: row.fte_salary_max,
        salaryEffectiveDates: row.salary_effective_dates,
        salaryMatchNote: row.salary_match_note,
      },
    }));
}

function positionSummaryChild(row, id) {
  return node({
    id,
    name: row.name,
    amount: row.fy2026_adopted,
    fy2024: row.fy2024_adopted,
    unit: "fte",
    note: row.salary_match_status === "matched"
      ? `${row.note ?? ""} Salary range uses the City benefited pay schedule and is multiplied by FY 2026 adopted FTE. ${row.salary_match_note ?? ""}`.trim()
      : `${row.note ?? ""} No benefited pay-schedule salary range was matched for this title.`.trim(),
    source: row.source_table ?? "",
    profile: {
      positionSummary: true,
      fy2021Actual: row.fy2021_actual,
      fy2022Actual: row.fy2022_actual,
      fy2023Actual: row.fy2023_actual,
      fy2024Actual: row.fy2024_actual,
      fy2024Adopted: row.fy2024_adopted,
      fy2025Adopted: row.fy2025_adopted,
      fy2026Adopted: row.fy2026_adopted,
      salaryMatchStatus: row.salary_match_status,
      salaryMatchMethod: row.salary_match_method,
      payScheduleTitles: row.pay_schedule_titles,
      jobClasses: row.job_classes,
      groupBus: row.group_bus,
      hourlyMin: row.hourly_min,
      hourlyMax: row.hourly_max,
      annualMin: row.annual_min,
      annualMax: row.annual_max,
      fteSalaryMin: row.fte_salary_min,
      fteSalaryMax: row.fte_salary_max,
      salaryEffectiveDates: row.salary_effective_dates,
      salaryMatchNote: row.salary_match_note,
    },
  });
}

function hhcsFocusNodes() {
  const allFundsDepartment = recordsWhere((r) => r.basis === "all_funds" && r.level === "department" && r.department === HHCS)[0];
  const generalFundDepartment = recordsWhere((r) => r.basis === "general_fund" && r.level === "department" && r.department === HHCS)[0];
  const allDivisions = recordsWhere((r) => r.basis === "all_funds" && r.dimension === "divisions" && r.department === HHCS)
    .sort((a, b) => b.amount - a.amount);
  const gfDivisions = new Map(recordsWhere((r) => r.basis === "general_fund" && r.dimension === "divisions" && r.department === HHCS)
    .map((r) => [r.name, r]));
  const funds = recordsWhere((r) => r.basis === "all_funds" && r.dimension === "funds" && r.department === HHCS)
    .sort((a, b) => b.amount - a.amount);
  const types = recordsWhere((r) => r.basis === "all_funds" && r.dimension === "types" && r.department === HHCS)
    .sort((a, b) => b.amount - a.amount);
  const positions = recordsWhere((r) => r.basis === "staffing" && r.dimension === "position_summary" && r.department === HHCS)
    .sort((a, b) => b.fy2026_adopted - a.fy2026_adopted || a.name.localeCompare(b.name));
  const positionFte = positions.reduce((acc, row) => acc + row.fy2026_adopted, 0);
  const matchedPositions = positions.filter((row) => row.salary_match_status === "matched" && row.fte_salary_min != null && row.fte_salary_max != null);
  const matchedFte = matchedPositions.reduce((acc, row) => acc + row.fy2026_adopted, 0);
  const salaryMin = matchedPositions.reduce((acc, row) => acc + row.fte_salary_min, 0);
  const salaryMax = matchedPositions.reduce((acc, row) => acc + row.fte_salary_max, 0);

  const divisionChildren = allDivisions.map((row, i) => {
    const gf = gfDivisions.get(row.name)?.amount ?? 0;
    const other = row.amount - gf;
    return node({
      id: `hhcs-division-${i}`,
      name: row.name,
      amount: row.amount,
      note: gf
        ? `Exact all-funds division amount from the HHCS financial summary. Funding source split: ${money(gf)} from the General Fund and ${money(other)} from non-General-Fund or restricted sources not further allocated by division in the parsed source.`
        : "Exact all-funds division amount from the HHCS financial summary. No separate General Fund division row was parsed for this line.",
      source: row.source_table,
      profile: {
        hhcsDivision: true,
        allFundsAmount: row.amount,
        generalFundAmount: gf,
        nonGeneralFundAmount: other,
        gfShare: row.amount ? gf / row.amount : null,
      },
      children: [
        node({
          id: `hhcs-division-${i}-gf`,
          name: "Funding source: General Fund",
          amount: gf,
          note: "Exact matching row from General Fund Expenditures by Division.",
          source: gfDivisions.get(row.name)?.source_table ?? "General Fund Expenditures by Division",
        }),
        node({
          id: `hhcs-division-${i}-other`,
          name: "Funding source: non-General-Fund / restricted",
          amount: other,
          note: "Calculated as all-funds division total minus the General Fund funding source. The source does not break this restricted/non-General-Fund amount down by fund at the division level.",
          source: `${row.source_table}; General Fund Expenditures by Division`,
        }),
      ].filter((child) => child.amount !== 0),
    });
  });

  return {
    rootProfile: {
      hhcsFocus: true,
      allFundsAmount: allFundsDepartment?.amount ?? sum(allDivisions),
      generalFundAmount: generalFundDepartment?.amount ?? 0,
      nonGeneralFundAmount: (allFundsDepartment?.amount ?? sum(allDivisions)) - (generalFundDepartment?.amount ?? 0),
      positionFte,
      matchedSalaryFte: matchedFte,
      salaryMin,
      salaryMax,
    },
    children: [
      node({
        id: "hhcs-divisions",
        name: "Where spent: divisions",
        amount: sum(divisionChildren),
        note: "Exact all-funds HHCS division totals. Expand each division for funding-source split: General Fund and non-General-Fund/restricted.",
        source: "Health, Housing & Community Services Financial Summary; General Fund Expenditures by Division",
        children: divisionChildren,
      }),
      node({
        id: "hhcs-funds",
        name: "Funds / Revenue Restrictions",
        amount: sum(funds),
        note: "Department-wide HHCS fund table. These funds are not allocated to individual divisions in the parsed source, so do not treat them as children of Housing & Community Services alone.",
        source: "Health, Housing & Community Services Financial Summary",
        children: funds.map((row, i) => node({
          id: `hhcs-fund-${i}`,
          name: row.name,
          amount: row.amount,
          note: row.note ?? "",
          source: row.source_table,
        })),
      }),
      node({
        id: "hhcs-types",
        name: "Spending Types",
        amount: sum(types),
        note: "Department-wide HHCS spending-type table. This is a parallel view, not a division-level type breakout.",
        source: "Health, Housing & Community Services Financial Summary",
        children: types.map((row, i) => node({
          id: `hhcs-type-${i}`,
          name: row.name,
          amount: row.amount,
          note: row.note ?? "",
          source: row.source_table,
        })),
      }),
      node({
        id: "hhcs-positions",
        name: "Position Titles",
        amount: positionFte,
        fy2024: positions.reduce((acc, row) => acc + row.fy2024_adopted, 0),
        unit: "fte",
        badge: `${(matchedFte / positionFte * 100).toFixed(1)}% salary matched`,
        note: "Department-wide HHCS position-title FTE. The budget appendix does not allocate these position titles to HHCS divisions.",
        source: "FY 2025 and FY 2026 Position Summary by Department; City benefited pay schedule approved 03/24/2026",
        profile: {
          positionDepartment: true,
          totalFte: positionFte,
          matchedSalaryFte: matchedFte,
          unmatchedSalaryFte: positionFte - matchedFte,
          salaryMin,
          salaryMax,
        },
        children: positions.map((row, i) => positionSummaryChild(row, `hhcs-position-${i}`)),
      }),
    ],
  };
}

const allFundsDepartments = recordsWhere((r) => r.basis === "all_funds" && r.level === "department");
const generalFundDepartments = recordsWhere((r) => r.basis === "general_fund" && r.level === "department");
const allFundsTotal = sum(allFundsDepartments);
const generalFundTotal = sum(generalFundDepartments);
const fundCategoryChildren = fundCategoryNodes();
const fundingControlChildren = fundingControlNodes();
const communityAgencyChildren = communityAgencyNodes();
const communityAgencyOfficialTotal = communityAgencyChildren
  .filter((child) => child.profile?.communityAgency)
  .reduce((acc, child) => acc + child.amount, 0);
const communityAgencyOfficialFy2024Total = communityAgencyChildren
  .filter((child) => child.profile?.communityAgency)
  .reduce((acc, child) => acc + (child.fy2024 ?? 0), 0);
const measurePFocus = measurePNodes();
const coverageFocus = coverageNodes();
const staffingChildren = staffingNodes();
const payrollFocus = payrollNodes();
const rentBoardStaffing = staffingChildren.find((child) => child.name === "Rent Stabilization Board");
const positionChildren = positionNodes();
const unmatchedSalaryChildren = unmatchedSalaryNodes();
const hhcsFocus = hhcsFocusNodes();
const positionMatchedFte = positionChildren.reduce((acc, child) => acc + (child.profile?.matchedSalaryFte ?? 0), 0);
const positionSalaryMin = positionChildren.reduce((acc, child) => acc + (child.profile?.salaryMin ?? 0), 0);
const positionSalaryMax = positionChildren.reduce((acc, child) => acc + (child.profile?.salaryMax ?? 0), 0);
const positionTotalFte = sum(positionChildren);
const positionUnmatchedFte = positionTotalFte - positionMatchedFte;

const data = {
  views: {
    departments: node({
      id: "departments-root",
      name: "All Funds by Department",
      amount: allFundsTotal,
      note: "Citywide all-funds department view. Expand HHCS, Public Works, and Non-Departmental for parsed subdetail.",
      source: "Summary of Expenditures by Department - All Funds",
      children: departmentNodes("all_funds"),
    }),
    generalFund: node({
      id: "gf-root",
      name: "General Fund by Department",
      amount: generalFundTotal,
      note: "Discretionary General Fund view; excludes most restricted funds. Expand departments for parsed division detail. Rent Stabilization Board is $0 in FY 2026 here.",
      source: "Summary of Expenditures by Department - General Fund",
      children: departmentNodes("general_fund"),
    }),
    fundCategory: node({
      id: "fund-root",
      name: "Fund Types to Spending Categories",
      amount: sum(fundCategoryChildren),
      note: "Cross-tab from Expenditure by Category and Fund Type Fiscal Year 2026.",
      source: "Expenditure by Category and Fund Type Fiscal Year 2026",
      children: fundCategoryChildren,
    }),
    fundingControl: node({
      id: "control-root",
      name: "Funding Control / Restriction",
      amount: sum(fundingControlChildren),
      note: "Interpretive grouping of the source fund types. This view separates money that is broadly discretionary from money constrained by enterprise operations, special revenues, grants, capital projects, or internal-service accounting.",
      source: "Derived from Expenditure by Category and Fund Type Fiscal Year 2026",
      children: fundingControlChildren,
    }),
    hhcs: node({
      id: "hhcs-root",
      name: "Where HHCS Money Goes",
      amount: hhcsFocus.rootProfile.allFundsAmount,
      note: "Purpose-built answer view for Health, Housing & Community Services. Division totals are exact; funds, spending types, and position titles are department-wide parallel tables unless explicitly labeled as a General Fund division component.",
      source: "Health, Housing & Community Services Financial Summary; General Fund Expenditures by Division; FY 2025 and FY 2026 Position Summary by Department",
      profile: hhcsFocus.rootProfile,
      children: hhcsFocus.children,
    }),
    communityAgencies: node({
      id: "community-root",
      name: "FY25 Agency Allocations",
      amount: communityAgencyOfficialTotal,
      fy2024: communityAgencyOfficialFy2024Total,
      note: "Agency-level rollup of the FY 2025 adopted community-agency appendix. Expand recipients for official program allocations and supplemental HSPE evidence, including program descriptions, Measure P forecast rows, and motel expiration rows where parsed. Supplemental rows are not part of the official allocation total. The budget states FY 2026-2028 amounts may be adjusted based on available funds.",
      source: "FY 2025 Adopted Community Agency Allocations appendix; HSPE agenda packets where available",
      badge: "FY25",
      children: communityAgencyChildren,
    }),
    measureP: node({
      id: "measure-p-root",
      name: "Measure P Forecast",
      amount: measurePFocus.profile.totalExpenses,
      fy2024: recordsWhere((r) => r.basis === "community_agencies" && r.dimension === "hspe_measure_p_forecast" && r.item === "LESS: Total Expenses")[0]?.fy2025_adopted ?? null,
      note: "Citywide Measure P forecast from the May 6, 2026 HSPE agenda packet. This view shows fund balance, revenue, expenses, provider-linked program rows, non-provider program rows, surplus/shortfall, and motel-expiration context without forcing non-additive rows into agency totals.",
      source: "HSPE Transfer Tax -- Measure P Forecast; HSPE Motel Emergency Shelter Programs Set to Expire",
      badge: "HSPE",
      profile: measurePFocus.profile,
      children: measurePFocus.children,
    }),
    coverage: node({
      id: "coverage-root",
      name: "Data Coverage / Caveats",
      amount: coverageFocus.profile.officialAllocationRows + coverageFocus.profile.hspeProgramRows + coverageFocus.profile.measurePForecastRows + coverageFocus.profile.motelExpirationRows + coverageFocus.profile.payrollDepartmentRows,
      unit: "count",
      note: "Coverage, source, and caveat index for the explorer. Use this view to see what is official, supplemental, estimated, joined, unmatched, or missing.",
      source: "Derived from normalized budget model, parsed source files, and source manifests",
      badge: `${(coverageFocus.profile.salaryCoverage * 100).toFixed(1)}% FTE salary matched`,
      profile: coverageFocus.profile,
      children: coverageFocus.children,
    }),
    payroll: node({
      id: "payroll-root",
      name: "2024 Actual Payroll / Compensation",
      amount: payrollFocus.profile.totalCompensation,
      note: "Calendar-year 2024 actual compensation records from the California State Controller Government Compensation export. This is separate from FY 2026 budget authority, FTE, and pay-schedule estimates.",
      source: "California State Controller Government Compensation in California, ExpEmployees CSV; data/raw/payroll/berkeley_state_controller_exp_employees_2024.csv",
      badge: "2024 actuals",
      profile: payrollFocus.profile,
      children: payrollFocus.children,
    }),
    staffing: node({
      id: "staffing-root",
      name: "FY 2026 Staffing / Compensation",
      amount: sum(staffingChildren),
      note: "Joins FY 2026 adopted FTE by department to parsed FY 2026 Salaries & Benefits. Per-FTE values are budgeted salary-plus-benefits cost per FTE, not average employee salary. Rent Board also includes classification-level base-pay ranges from the City pay schedule because its department Salaries & Benefits line was not parsed from the ordinary financial-summary pages.",
      source: "FY 2025 & FY 2026 Staffing by Funding Source; department financial summaries; City pay schedule approved 03/24/2026",
      profile: {
        staffingRoot: true,
        departmentCount: staffingChildren.length,
        rentBoardBudgetFte: rentBoardStaffing?.profile?.totalFte ?? null,
        rentBoardPositionDetailFte: rentBoardStaffing?.profile?.positionDetailFte ?? null,
        rentBoardPositionBasePayMin: rentBoardStaffing?.profile?.positionBasePayMin ?? null,
        rentBoardPositionBasePayMax: rentBoardStaffing?.profile?.positionBasePayMax ?? null,
      },
      children: staffingChildren,
    }),
    positions: node({
      id: "positions-root",
      name: "FY 2026 Position Titles / FTE",
      amount: positionTotalFte,
      fy2024: positionChildren.reduce((acc, child) => acc + (child.fy2024 ?? 0), 0),
      unit: "fte",
      note: "Department-to-title staffing appendix view. These are benefitted career full-time and/or part-time equivalent positions and exclude hourly non-benefitted positions.",
      source: "FY 2025 and FY 2026 Position Summary by Department",
      badge: `${(positionMatchedFte / positionTotalFte * 100).toFixed(1)}% salary matched`,
      profile: {
        positionDepartment: true,
        totalFte: positionTotalFte,
        matchedSalaryFte: positionMatchedFte,
        unmatchedSalaryFte: positionUnmatchedFte,
        salaryMin: positionSalaryMin,
        salaryMax: positionSalaryMax,
      },
      children: positionChildren,
    }),
    unmatchedSalaries: node({
      id: "unmatched-root",
      name: "Unmatched Salary Titles",
      amount: sum(unmatchedSalaryChildren),
      fy2024: unmatchedSalaryChildren.reduce((acc, child) => acc + (child.fy2024 ?? 0), 0),
      unit: "fte",
      badge: `${unmatchedSalaryChildren.length} titles`,
      note: "Positive-FTE position titles that did not match the City benefited pay schedule. These rows explain the salary-match coverage gap in the Position Titles view.",
      source: "FY 2025 and FY 2026 Position Summary by Department; City benefited pay schedule approved 03/24/2026",
      profile: {
        unmatchedSalaryRoot: true,
        unmatchedTitleCount: unmatchedSalaryChildren.length,
        unmatchedFte: sum(unmatchedSalaryChildren),
        totalFte: positionTotalFte,
        matchedSalaryFte: positionMatchedFte,
        salaryCoverage: positionMatchedFte / positionTotalFte,
      },
      children: unmatchedSalaryChildren,
    }),
    change: node({
      id: "change-root",
      name: "FY 2024 Adopted to FY 2026 Adopted Change",
      amount: allFundsTotal,
      note: "Department movement from FY 2024 adopted to FY 2026 adopted. Expand rows to compare old and new values in the detail panel.",
      source: "Summary of Expenditures by Department - All Funds",
      children: [...allFundsDepartments].sort((a, b) => Math.abs(b.amount - b.fy2024_adopted) - Math.abs(a.amount - a.fy2024_adopted)).map((d, i) => node({
        id: `change-${i}`,
        name: d.name,
        amount: d.amount,
        fy2024: d.fy2024_adopted,
        note: `Change: ${money(d.amount - d.fy2024_adopted)}. ${changeNotes.get(d.name) ?? "Use the department profile and drilldowns to separate discretionary General Fund exposure from restricted all-funds spending."}`,
        source: d.source_table,
        children: groupedDepartmentChildren({ basis: "all_funds", department: d.name }),
      })),
    }),
  },
};

function escJson(obj) {
  return JSON.stringify(obj).replace(/</g, "\\u003c");
}

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Berkeley Budget Explorer</title>
  <style>
    :root { color-scheme: light; --ink: #172026; --muted: #596673; --line: #d9d6cc; --paper: #fff; --bg: #f7f6f2; --blue: #1f6f8b; --green: #2a9d8f; --rust: #9c6644; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: var(--bg); color: var(--ink); }
    main { max-width: 1460px; margin: 0 auto; padding: 24px 28px 36px; }
    h1 { margin: 0 0 8px; font-size: 30px; line-height: 1.15; letter-spacing: 0; }
    .title-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
    .title-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
    .source-index-link { display: inline-flex; align-items: center; min-height: 36px; padding: 7px 11px; border: 1px solid var(--line); border-radius: 8px; background: #fff; color: #26313b; text-decoration: none; font-size: 13px; font-weight: 850; white-space: nowrap; }
    .source-index-link:hover { background: #eef6f8; }
    .lede { margin: 0 0 18px; max-width: 1060px; color: var(--muted); font-size: 15px; line-height: 1.45; }
    .tabs { display: flex; flex-wrap: wrap; gap: 8px; margin: 18px 0 14px; }
    button, input { font: inherit; }
    .tab { border: 1px solid var(--line); background: var(--paper); color: var(--ink); border-radius: 7px; padding: 8px 11px; cursor: pointer; }
    .tab[aria-pressed="true"] { background: var(--ink); color: white; border-color: var(--ink); }
    .toolbar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 14px; }
    .search { width: min(520px, 100%); border: 1px solid var(--line); border-radius: 7px; padding: 9px 11px; background: white; }
    .export, .tool-button { border: 1px solid var(--line); background: white; color: var(--ink); border-radius: 7px; padding: 9px 11px; cursor: pointer; font-weight: 700; }
    .export:hover, .tool-button:hover { background: #eef6f8; }
    .tool-button[aria-pressed="true"] { background: var(--ink); color: white; border-color: var(--ink); }
    .metric-toggle { display: none; align-items: center; gap: 4px; border: 1px solid var(--line); border-radius: 7px; padding: 3px; background: white; }
    .metric-toggle.visible { display: inline-flex; }
    .metric-option { border: 0; background: transparent; border-radius: 5px; padding: 6px 9px; color: var(--ink); cursor: pointer; font-size: 13px; font-weight: 800; }
    .metric-option[aria-pressed="true"] { background: var(--ink); color: white; }
    .summary-strip { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin: 0 0 14px; }
    .summary-card { border: 1px solid var(--line); border-radius: 8px; background: white; padding: 10px 12px; min-width: 0; }
    .summary-label { color: var(--muted); font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; }
    .summary-value { margin-top: 4px; font-size: 17px; font-weight: 850; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .answer-panel { margin: 0 0 14px; }
    .answer-panel:empty { display: none; }
    .answer-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
    .answer-card { border: 1px solid var(--line); border-radius: 8px; background: white; padding: 12px; min-width: 0; }
    .answer-title { margin: 0 0 8px; font-size: 14px; font-weight: 850; }
    .answer-note { margin-top: 8px; color: var(--muted); font-size: 12px; line-height: 1.35; }
    .answer-list { display: grid; gap: 6px; }
    .answer-line { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; align-items: baseline; font-size: 12px; }
    .answer-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #26313b; }
    .answer-value { font-variant-numeric: tabular-nums; font-weight: 800; }
    .answer-link { display: inline-flex; align-items: center; min-height: 32px; margin-top: 10px; padding: 7px 10px; border: 1px solid var(--line); border-radius: 7px; color: #26313b; background: #fbfaf7; text-decoration: none; font-size: 12px; font-weight: 850; }
    .answer-link:hover { background: #eef6f8; }
    .layout { display: grid; grid-template-columns: minmax(600px, 1.1fr) minmax(420px, 0.9fr); gap: 16px; align-items: start; }
    .panel { background: white; border: 1px solid var(--line); border-radius: 8px; box-shadow: 0 8px 24px rgba(23, 32, 38, 0.07); overflow: hidden; }
    .panel-head { display: grid; grid-template-columns: 1fr 130px 110px 110px; gap: 8px; padding: 11px 14px; border-bottom: 1px solid var(--line); color: var(--muted); font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; }
    .rows { max-height: 740px; overflow: auto; }
    .row { display: grid; grid-template-columns: 1fr 130px 110px 110px; gap: 8px; align-items: center; min-height: 34px; padding: 6px 14px; border-bottom: 1px solid #eeeae2; cursor: pointer; }
    .row.flat-row { align-items: start; }
    .row:hover, .row.selected { background: #eef6f8; }
    .name { display: flex; align-items: center; gap: 7px; min-width: 0; font-weight: 650; }
    .name-stack { min-width: 0; display: grid; gap: 2px; }
    .path-text { color: var(--muted); font-size: 11px; font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .chev { width: 18px; height: 18px; border: 1px solid var(--line); border-radius: 4px; display: inline-grid; place-items: center; color: #34404a; background: #fff; flex: 0 0 auto; font-size: 12px; }
    .blank { width: 18px; flex: 0 0 auto; }
    .indent { display: inline-block; flex: 0 0 auto; }
    .label-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .num { text-align: right; font-variant-numeric: tabular-nums; color: #26313b; }
    .muted { color: var(--muted); }
    .detail { padding: 18px; }
    .detail h2 { margin: 0 0 4px; font-size: 24px; letter-spacing: 0; }
    .detail-note { color: var(--muted); line-height: 1.45; min-height: 22px; }
    .stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin: 16px 0; }
    .stat { border: 1px solid var(--line); border-radius: 8px; padding: 12px; background: #fbfaf7; }
    .stat-label { color: var(--muted); font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.07em; }
    .stat-value { margin-top: 6px; font-size: 20px; font-weight: 850; }
    .profile-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin: 0 0 16px; }
    .profile-fact { border: 1px solid #e6e1d8; border-radius: 7px; padding: 9px 10px; background: #fff; }
    .profile-label { color: var(--muted); font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; }
    .profile-value { margin-top: 4px; font-size: 13px; font-weight: 750; line-height: 1.25; }
    .callout { margin: 0 0 14px; border-left: 4px solid var(--blue); background: #eef6f8; padding: 10px 12px; color: #26313b; font-size: 13px; line-height: 1.42; }
    .callout:empty { display: none; }
    .chart-title { margin: 18px 0 8px; font-weight: 800; }
    .bars { display: grid; gap: 8px; }
    .bar-row { display: grid; grid-template-columns: 210px 1fr 84px; gap: 10px; align-items: center; min-height: 28px; }
    .bar-name { font-size: 13px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .badge { flex: 0 0 auto; border: 1px solid #c8dedf; border-radius: 4px; padding: 2px 5px; color: #245f66; background: #eef8f8; font-size: 11px; font-weight: 800; white-space: nowrap; }
    .track { height: 18px; border-radius: 4px; background: #ece8df; overflow: hidden; }
    .fill { height: 100%; border-radius: 4px; background: var(--blue); min-width: 1px; }
    .bar-value { font-size: 12px; text-align: right; color: #34404a; font-variant-numeric: tabular-nums; }
    .source { margin-top: 16px; color: var(--muted); font-size: 12px; line-height: 1.4; }
    @media (max-width: 980px) {
      main { padding: 18px 14px 28px; }
      .title-row { display: block; }
      .title-actions { justify-content: flex-start; margin: 8px 0 0; }
      .source-index-link { margin: 0; }
      .layout { grid-template-columns: 1fr; }
      .panel-head, .row { grid-template-columns: 1fr 105px 84px; }
      .panel-head .hide-sm, .row .hide-sm { display: none; }
      .bar-row { grid-template-columns: 1fr; gap: 4px; }
      .bar-value { text-align: left; }
      .stats { grid-template-columns: 1fr; }
      .profile-grid { grid-template-columns: 1fr; }
      .summary-strip { grid-template-columns: 1fr 1fr; }
      .answer-grid { grid-template-columns: 1fr 1fr; }
    }
    @media (max-width: 560px) {
      .summary-strip { grid-template-columns: 1fr; }
      .answer-grid { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
<main>
  <div class="title-row">
    <h1>Berkeley FY 2026 Budget Explorer</h1>
    <div class="title-actions">
      <a class="source-index-link" href="berkeley_fy2026_budget_sankey.html">Sankey Overview</a>
      <a class="source-index-link" href="source_file_index.html">Sources &amp; Files</a>
    </div>
  </div>
  <p class="lede">Expand rows to move from citywide totals into departments, General Fund, fund types, spending categories, and parsed department detail. The right panel updates from the selected row.</p>
  <div class="tabs" role="group" aria-label="Budget views">
    <button class="tab" data-view="departments" aria-pressed="true">Departments</button>
    <button class="tab" data-view="generalFund" aria-pressed="false">General Fund</button>
    <button class="tab" data-view="fundCategory" aria-pressed="false">Funds → Categories</button>
    <button class="tab" data-view="fundingControl" aria-pressed="false">Funding Control</button>
    <button class="tab" data-view="hhcs" aria-pressed="false">Where HHCS Money Goes</button>
    <button class="tab" data-view="communityAgencies" aria-pressed="false">FY25 Agency Allocations</button>
    <button class="tab" data-view="measureP" aria-pressed="false">Measure P Forecast</button>
    <button class="tab" data-view="coverage" aria-pressed="false">Coverage / Caveats</button>
    <button class="tab" data-view="payroll" aria-pressed="false">Actual Payroll</button>
    <button class="tab" data-view="staffing" aria-pressed="false">Staffing / FTE</button>
    <button class="tab" data-view="positions" aria-pressed="false">Position Titles</button>
    <button class="tab" data-view="unmatchedSalaries" aria-pressed="false">Unmatched Titles</button>
    <button class="tab" data-view="change" aria-pressed="false">FY24 → FY26 Change</button>
  </div>
  <div class="toolbar">
    <input id="search" class="search" type="search" placeholder="Search departments, funds, categories, or programs">
    <button id="expand-all" class="tool-button" type="button">Expand All</button>
    <button id="collapse-all" class="tool-button" type="button">Collapse</button>
    <button id="flat-mode" class="tool-button" type="button" aria-pressed="false">Flat Table</button>
    <div id="payroll-metric" class="metric-toggle" role="group" aria-label="Payroll metric">
      <button class="metric-option" data-metric="comp" type="button" aria-pressed="true">Total Comp</button>
      <button class="metric-option" data-metric="wages" type="button" aria-pressed="false">Wages</button>
    </div>
    <button id="export" class="export" type="button">Download CSV</button>
  </div>
  <div id="view-summary" class="summary-strip" aria-label="Current view summary"></div>
  <div id="view-answer" class="answer-panel" aria-label="Current view answer"></div>
  <div class="layout">
    <section class="panel" aria-label="Expandable budget table">
      <div class="panel-head">
        <div>Name</div><div>FY 2026</div><div class="hide-sm">% Parent</div><div class="hide-sm">Change</div>
      </div>
      <div id="rows" class="rows"></div>
    </section>
    <aside class="panel detail" aria-label="Selected budget detail">
      <h2 id="detail-title"></h2>
      <div id="detail-note" class="detail-note"></div>
      <div class="stats">
        <div class="stat"><div class="stat-label">FY 2026</div><div id="stat-amount" class="stat-value"></div></div>
        <div class="stat"><div class="stat-label">Share of Parent</div><div id="stat-parent" class="stat-value"></div></div>
        <div class="stat"><div class="stat-label">FY24 to FY26</div><div id="stat-change" class="stat-value"></div></div>
      </div>
      <div id="profile" class="profile-grid"></div>
      <div id="callout" class="callout"></div>
      <div class="chart-title">Children</div>
      <div id="bars" class="bars"></div>
      <div id="source" class="source"></div>
    </aside>
  </div>
</main>
<script>
const DATA = ${escJson(data)};
const fmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const money = (n) => {
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  return sign + "$" + (abs / 1000000).toFixed(abs >= 10000000 ? 1 : 2) + "M";
};
const fte = (n) => Number(n).toFixed(2) + " FTE";
const countValue = (n) => Number(n).toLocaleString("en-US");
const value = (node, n = node.amount) => node.unit === "fte" ? fte(n) : node.unit === "count" ? countValue(n) : money(n);
const pct = (n, d) => d ? (n / d * 100).toFixed(1) + "%" : "n/a";
const payrollMetricLabel = () => payrollMetric === "wages" ? "Total Wages" : "Total Compensation";
const payrollMetricNote = () => payrollMetric === "wages" ? "Using Total Wages only; retirement and health contributions remain visible in detail." : "Using Total Compensation: Total Wages plus retirement/health contributions.";
function payrollMetricValue(node) {
  const profile = node?.profile || {};
  if (payrollMetric === "wages") {
    if (profile.totalWages != null) return Number(profile.totalWages);
    if (profile.payrollRoot && profile.totalWages != null) return Number(profile.totalWages);
  }
  if (profile.totalCompensation != null) return Number(profile.totalCompensation);
  return Number(node?.amount || 0);
}
function payrollMetricRatio(node, denominatorKey) {
  const denominator = Number(node.profile?.[denominatorKey] || 0);
  return denominator ? payrollMetricValue(node) / denominator : null;
}
function payrollMetricTotal(nodes) {
  return nodes.reduce((acc, node) => acc + payrollMetricValue(node), 0);
}
function displayAmount(node) {
  if (activeView === "payroll" && payrollMetric === "wages") {
    const profile = node.profile || {};
    if (profile.totalWages != null) return Number(profile.totalWages);
    if (node.id === "payroll-root") return DATA.views.payroll.profile.totalWages;
    if (["payroll-budget-departments", "payroll-departments", "payroll-positions"].includes(node.id)) return payrollMetricTotal(node.children || []);
  }
  return Number(node.amount || 0);
}
let activeView = "departments";
let expanded = new Set(["departments-root"]);
let selected = DATA.views.departments;
let flatMode = false;
let payrollMetric = "comp";
const rowsEl = document.getElementById("rows");
const searchEl = document.getElementById("search");
const exportEl = document.getElementById("export");
const expandAllEl = document.getElementById("expand-all");
const collapseAllEl = document.getElementById("collapse-all");
const flatModeEl = document.getElementById("flat-mode");
const payrollMetricEl = document.getElementById("payroll-metric");
const summaryEl = document.getElementById("view-summary");
const answerEl = document.getElementById("view-answer");

function flatten(node, depth = 0, parent = null, out = []) {
  out.push({ node, depth, parent, path: [] });
  if (expanded.has(node.id)) {
    for (const child of node.children || []) flatten(child, depth + 1, node, out);
  }
  return out;
}

function flattenAllRows(node, depth = 0, parent = null, path = [], out = []) {
  out.push({ node, depth, parent, path });
  for (const child of node.children || []) flattenAllRows(child, depth + 1, node, [...path, node.name], out);
  return out;
}

function collectExpandableIds(node, out = []) {
  if ((node.children || []).length) out.push(node.id);
  for (const child of node.children || []) collectExpandableIds(child, out);
  return out;
}

function searchableText(node) {
  const profile = node.profile || {};
  const profileText = Object.entries(profile).flatMap(([key, value]) => Array.isArray(value) ? [key, ...value] : [key, value ?? ""]);
  return [node.name, node.badge, node.note, node.source, ...profileText].join(" ").toLowerCase();
}

function matches(node, q) {
  if (!q) return true;
  if (searchableText(node).includes(q)) return true;
  return (node.children || []).some((child) => matches(child, q));
}

function renderRows() {
  const root = DATA.views[activeView];
  const q = searchEl.value.trim().toLowerCase();
  const flat = (flatMode ? flattenAllRows(root) : flatten(root)).filter((x) => matches(x.node, q));
  rowsEl.innerHTML = flat.map(({ node, depth, parent, path }) => {
    const hasChildren = (node.children || []).length > 0;
    const nodeAmount = displayAmount(node);
    const parentAmount = parent ? displayAmount(parent) : null;
    const change = node.fy2024 == null ? "" : node.unit === "fte" ? fte(nodeAmount - node.fy2024) : money(nodeAmount - node.fy2024);
    const pathText = flatMode && path.length ? path.join(" > ") : "";
    return '<div class="row ' + (flatMode ? 'flat-row ' : '') + (node.id === selected.id ? 'selected' : '') + '" data-id="' + node.id + '">' +
      '<div class="name"><span class="indent" style="width:' + (depth * 18) + 'px"></span>' +
      (flatMode ? '<span class="blank"></span>' : (hasChildren ? '<span class="chev">' + (expanded.has(node.id) ? '−' : '+') + '</span>' : '<span class="blank"></span>')) +
      '<span class="name-stack"><span class="label-text">' + escapeHtml(node.name) + '</span>' +
      (pathText ? '<span class="path-text" title="' + escapeHtml(pathText) + '">' + escapeHtml(pathText) + '</span>' : '') + '</span>' +
      (node.badge ? '<span class="badge">' + escapeHtml(node.badge) + '</span>' : '') + '</div>' +
      '<div class="num">' + value(node, nodeAmount) + '</div>' +
      '<div class="num hide-sm">' + (parent ? (node.unit === parent.unit ? pct(nodeAmount, parentAmount) : 'n/a') : '100%') + '</div>' +
      '<div class="num hide-sm ' + ((nodeAmount - (node.fy2024 || nodeAmount)) < 0 ? 'muted' : '') + '">' + (node.unit === "fte" && node.fy2024 != null ? fte(nodeAmount - node.fy2024) : change) + '</div>' +
      '</div>';
  }).join("");
}

function summaryCards() {
  const root = DATA.views[activeView];
  if (root.profile?.positionDepartment) {
    return [
      ["FY 2026 FTE", fte(root.profile.totalFte)],
      ["Salary Match", pct(root.profile.matchedSalaryFte, root.profile.totalFte)],
      ["Unmatched FTE", fte(root.profile.unmatchedSalaryFte ?? root.profile.totalFte - root.profile.matchedSalaryFte)],
      ["Base Salary Range", root.profile.salaryMin ? money(root.profile.salaryMin) + "-" + money(root.profile.salaryMax) : "n/a"],
    ];
  }
  if (root.profile?.hhcsFocus) {
    return [
      ["HHCS All Funds", money(root.profile.allFundsAmount)],
      ["General Fund", money(root.profile.generalFundAmount)],
      ["Non-GF / Restricted", money(root.profile.nonGeneralFundAmount)],
      ["Position FTE", fte(root.profile.positionFte)],
    ];
  }
  if (root.profile?.staffingRoot) {
    return [
      ["Departments", String(root.profile.departmentCount)],
      ["Rent Board Budget FTE", root.profile.rentBoardBudgetFte == null ? "n/a" : fte(root.profile.rentBoardBudgetFte)],
      ["Rent Board Detail FTE", root.profile.rentBoardPositionDetailFte == null ? "n/a" : fte(root.profile.rentBoardPositionDetailFte)],
      ["Rent Board Base Pay", root.profile.rentBoardPositionBasePayMin == null ? "n/a" : money(root.profile.rentBoardPositionBasePayMin) + "-" + money(root.profile.rentBoardPositionBasePayMax)],
    ];
  }
  if (root.profile?.measurePRoot) {
    return [
      ["FY 2026 Expenses", money(root.profile.totalExpenses)],
      ["Revenue", money(root.profile.revenues)],
      ["Shortfall", money(root.profile.surplusShortfall)],
      ["Ending Balance", money(root.profile.endingFundBalance)],
    ];
  }
  if (root.profile?.coverageRoot) {
    return [
      ["Salary Match", pct(root.profile.salaryMatchedFte, root.profile.salaryTotalFte)],
      ["Unmatched FTE", fte(root.profile.unmatchedPositiveFte)],
      ["HSPE Rows", String(root.profile.hspeProgramRows + root.profile.measurePForecastRows + root.profile.motelExpirationRows)],
      ["Payroll Records", countValue(root.profile.payrollEmployeeRecords)],
    ];
  }
  if (root.profile?.payrollRoot) {
    return [
      [payrollMetricLabel(), money(payrollMetricValue(root))],
      [payrollMetric === "wages" ? "Total Comp" : "Total Wages", payrollMetric === "wages" ? money(root.profile.totalCompensation) : money(root.profile.totalWages)],
      ["Retirement / Health", money(root.profile.retirementHealth)],
      ["Crosswalk Review", countValue(root.profile.crosswalkReviewCount)],
    ];
  }
  if (root.profile?.unmatchedSalaryRoot) {
    return [
      ["Unmatched Titles", String(root.profile.unmatchedTitleCount)],
      ["Unmatched FTE", fte(root.profile.unmatchedFte)],
      ["Coverage Gap", pct(root.profile.unmatchedFte, root.profile.totalFte)],
      ["Overall Match", pct(root.profile.matchedSalaryFte, root.profile.totalFte)],
    ];
  }
  const children = root.children || [];
  const largest = [...children].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))[0];
  return [
    ["FY 2026 Total", value(root)],
    ["Top-Level Rows", String(children.length)],
    ["Largest Row", largest ? largest.name : "n/a"],
    ["Largest Value", largest ? value(largest) : "n/a"],
  ];
}

function renderSummary() {
  summaryEl.innerHTML = summaryCards().map(([label, value]) =>
    '<div class="summary-card"><div class="summary-label">' + escapeHtml(label) + '</div><div class="summary-value" title="' + escapeHtml(value) + '">' + escapeHtml(value) + '</div></div>'
  ).join("");
}

function answerRows(nodes, total, limit = 6) {
  return nodes.slice(0, limit).map((node) =>
    '<div class="answer-line"><div class="answer-name" title="' + escapeHtml(node.name) + '">' + escapeHtml(node.name) + '</div><div class="answer-value">' + value(node) + ' · ' + pct(node.amount, total) + '</div></div>'
  ).join("");
}

function payrollMetricRows(nodes, total, limit = 6) {
  return nodes.slice(0, limit).map((node) =>
    '<div class="answer-line"><div class="answer-name" title="' + escapeHtml(node.name) + '">' + escapeHtml(node.name) + '</div><div class="answer-value">' + money(payrollMetricValue(node)) + ' · ' + pct(payrollMetricValue(node), total) + '</div></div>'
  ).join("");
}

function payrollRatioRows(nodes, denominatorKey, limit = 6) {
  return nodes
    .filter((node) => payrollMetricRatio(node, denominatorKey) != null)
    .slice(0, limit)
    .map((node) => {
      const ratio = payrollMetricRatio(node, denominatorKey);
      const flag = node.profile.reviewSubdivisionCount ? " *" : "";
      return '<div class="answer-line"><div class="answer-name" title="' + escapeHtml(node.name) + '">' + escapeHtml(node.name) + flag + '</div><div class="answer-value">' + (ratio * 100).toFixed(1) + '% · ' + money(payrollMetricValue(node)) + '</div></div>';
    }).join("");
}

function renderAnswer() {
  if (activeView === "coverage") {
    const root = DATA.views.coverage;
    answerEl.innerHTML = '<div class="answer-grid">' +
      '<div class="answer-card"><h3 class="answer-title">Salary coverage</h3><div class="answer-list">' +
        '<div class="answer-line"><div class="answer-name">Matched FTE</div><div class="answer-value">' + fte(root.profile.salaryMatchedFte) + '</div></div>' +
        '<div class="answer-line"><div class="answer-name">Total FTE</div><div class="answer-value">' + fte(root.profile.salaryTotalFte) + '</div></div>' +
        '<div class="answer-line"><div class="answer-name">Coverage</div><div class="answer-value">' + pct(root.profile.salaryMatchedFte, root.profile.salaryTotalFte) + '</div></div>' +
        '<div class="answer-line"><div class="answer-name">Unmatched positive FTE</div><div class="answer-value">' + fte(root.profile.unmatchedPositiveFte) + '</div></div>' +
      '</div><div class="answer-note">Salary ranges are base-pay schedule estimates, not actual payroll.</div></div>' +
      '<div class="answer-card"><h3 class="answer-title">Official rows</h3><div class="answer-list">' +
        '<div class="answer-line"><div class="answer-name">Agency allocation rows</div><div class="answer-value">' + root.profile.officialAllocationRows + '</div></div>' +
        '<div class="answer-line"><div class="answer-name">Agency rollups</div><div class="answer-value">' + root.profile.officialAgencyCount + '</div></div>' +
      '</div><div class="answer-note">Official FY25 appendix rows remain separate from supplemental HSPE evidence.</div></div>' +
      '<div class="answer-card"><h3 class="answer-title">Supplemental rows</h3><div class="answer-list">' +
        '<div class="answer-line"><div class="answer-name">HSPE descriptions</div><div class="answer-value">' + root.profile.hspeProgramRows + '</div></div>' +
        '<div class="answer-line"><div class="answer-name">Measure P forecast</div><div class="answer-value">' + root.profile.measurePForecastRows + '</div></div>' +
        '<div class="answer-line"><div class="answer-name">Motel expirations</div><div class="answer-value">' + root.profile.motelExpirationRows + '</div></div>' +
      '</div><div class="answer-note">Supplemental rows provide context and are not invoice-level actual spending.</div></div>' +
      '<div class="answer-card"><h3 class="answer-title">Known gaps</h3><div class="answer-list">' +
        '<div class="answer-line"><div class="answer-name">Actual payroll</div><div class="answer-value">parsed separately</div></div>' +
        '<div class="answer-line"><div class="answer-name">Exact step placement</div><div class="answer-value">missing</div></div>' +
        '<div class="answer-line"><div class="answer-name">Non-additive rows</div><div class="answer-value">flagged</div></div>' +
      '</div><div class="answer-note">Expand the gaps group for the concrete caveats that still matter.</div></div>' +
      '<div class="answer-card"><h3 class="answer-title">Sources &amp; Files</h3><div class="answer-list">' +
        '<div class="answer-line"><div class="answer-name">Original links</div><div class="answer-value">City / State</div></div>' +
        '<div class="answer-line"><div class="answer-name">Local copies</div><div class="answer-value">PDF / CSV / text</div></div>' +
        '<div class="answer-line"><div class="answer-name">Use caveats</div><div class="answer-value">included</div></div>' +
      '</div><div class="answer-note">Open the lineage page to see each source, its local file path, and what it should or should not be used for.</div><a class="answer-link" href="source_file_index.html">Open Sources &amp; Files</a></div>' +
    '</div>';
    return;
  }
  if (activeView === "payroll") {
    const root = DATA.views.payroll;
    const budgetDepartments = root.children.find((child) => child.id === "payroll-budget-departments")?.children || [];
    const departments = root.children.find((child) => child.id === "payroll-departments")?.children || [];
    const positions = root.children.find((child) => child.id === "payroll-positions")?.children || [];
    const components = root.children.find((child) => child.id === "payroll-components")?.children || [];
    const reviewRows = root.children.find((child) => child.id === "payroll-crosswalk-review")?.children || [];
    const activePayrollTotal = payrollMetricValue(root);
    const byMetric = [...budgetDepartments].sort((a, b) => payrollMetricValue(b) - payrollMetricValue(a));
    const byCompVsBudgetHigh = [...budgetDepartments].sort((a, b) => (payrollMetricRatio(b, 'fy2026AllFundsBudget') ?? -1) - (payrollMetricRatio(a, 'fy2026AllFundsBudget') ?? -1));
    const byCompVsBudgetLow = [...budgetDepartments].filter((node) => payrollMetricRatio(node, 'fy2026AllFundsBudget') != null && payrollMetricValue(node) > 0).sort((a, b) => payrollMetricRatio(a, 'fy2026AllFundsBudget') - payrollMetricRatio(b, 'fy2026AllFundsBudget'));
    const byCompVsSalariesBenefits = [...budgetDepartments].sort((a, b) => (payrollMetricRatio(b, 'fy2026SalariesBenefits') ?? -1) - (payrollMetricRatio(a, 'fy2026SalariesBenefits') ?? -1));
    const footnote = reviewRows.length ? ' * Includes crosswalk rows currently kept as mapped but footnoted for review: ' + reviewRows.map((row) => row.name).join('; ') + '.' : '';
    answerEl.innerHTML = '<div class="answer-grid">' +
      '<div class="answer-card"><h3 class="answer-title">2024 actual compensation</h3><div class="answer-list">' +
        '<div class="answer-line"><div class="answer-name">Employee records</div><div class="answer-value">' + countValue(root.profile.employeeRecords) + '</div></div>' +
        '<div class="answer-line"><div class="answer-name">Total wages</div><div class="answer-value">' + money(root.profile.totalWages) + '</div></div>' +
        '<div class="answer-line"><div class="answer-name">Retirement / health</div><div class="answer-value">' + money(root.profile.retirementHealth) + '</div></div>' +
        '<div class="answer-line"><div class="answer-name">Total compensation</div><div class="answer-value">' + money(root.profile.totalCompensation) + '</div></div>' +
      '</div><div class="answer-note">' + payrollMetricNote() + ' Calendar-year State Controller actuals; keep separate from FY 2026 budget/FTE.</div></div>' +
      '<div class="answer-card"><h3 class="answer-title">Budget department crosswalk</h3><div class="answer-list">' + payrollMetricRows(byMetric, activePayrollTotal, 6) + '</div><div class="answer-note">' + countValue(root.profile.crosswalkReviewCount) + ' crosswalk rows are flagged for review; no compensation is currently unmapped.</div></div>' +
      '<div class="answer-card"><h3 class="answer-title">Highest payroll / budget</h3><div class="answer-list">' + payrollRatioRows(byCompVsBudgetHigh, 'fy2026AllFundsBudget', 6) + '</div><div class="answer-note">2024 ' + payrollMetricLabel().toLowerCase() + ' divided by FY2026 all-funds budget.' + footnote + '</div></div>' +
      '<div class="answer-card"><h3 class="answer-title">Lowest payroll / budget</h3><div class="answer-list">' + payrollRatioRows(byCompVsBudgetLow, 'fy2026AllFundsBudget', 6) + '</div><div class="answer-note">Low ratios usually mean non-payroll programs, pass-throughs, capital, debt/reserve, or enterprise costs dominate the FY2026 budget. Non-Departmental is expected to be low.</div></div>' +
      '<div class="answer-card"><h3 class="answer-title">Payroll / salaries & benefits</h3><div class="answer-list">' + payrollRatioRows(byCompVsSalariesBenefits, 'fy2026SalariesBenefits', 6) + '</div><div class="answer-note">2024 ' + payrollMetricLabel().toLowerCase() + ' divided by parsed FY2026 Salaries & Benefits where that budget line exists.</div></div>' +
      '<div class="answer-card"><h3 class="answer-title">Top subdivisions</h3><div class="answer-list">' + payrollMetricRows([...departments].sort((a, b) => payrollMetricValue(b) - payrollMetricValue(a)), activePayrollTotal, 6) + '</div><div class="answer-note">Grouped by raw DepartmentOrSubdivision labels from the State Controller export.</div></div>' +
      '<div class="answer-card"><h3 class="answer-title">Top positions</h3><div class="answer-list">' + payrollMetricRows([...positions].sort((a, b) => payrollMetricValue(b) - payrollMetricValue(a)), activePayrollTotal, 6) + '</div><div class="answer-note">Grouped by raw State Controller position title/code.</div></div>' +
      '<div class="answer-card"><h3 class="answer-title">Pay components</h3><div class="answer-list">' + answerRows(components, root.profile.totalCompensation, 4) + '</div><div class="answer-note">Total compensation equals Total Wages plus Retirement and Health Contributions.</div></div>' +
    '</div>';
    return;
  }
  if (activeView === "measureP") {
    const root = DATA.views.measureP;
    const overview = root.children.find((child) => child.id === "measure-p-overview")?.children || [];
    const programs = root.children.find((child) => child.id === "measure-p-programs")?.children || [];
    const motels = root.children.find((child) => child.id === "measure-p-motels")?.children || [];
    const personnel = root.children.find((child) => child.id === "measure-p-personnel")?.children || [];
    const topPrograms = programs.filter((node) => node.name !== "Program Expenses").slice(0, 6);
    answerEl.innerHTML = '<div class="answer-grid">' +
      '<div class="answer-card"><h3 class="answer-title">Measure P frame</h3><div class="answer-list">' +
        '<div class="answer-line"><div class="answer-name">Beginning balance</div><div class="answer-value">' + money(root.profile.beginningFundBalance) + '</div></div>' +
        '<div class="answer-line"><div class="answer-name">Revenue</div><div class="answer-value">' + money(root.profile.revenues) + '</div></div>' +
        '<div class="answer-line"><div class="answer-name">Total available</div><div class="answer-value">' + money(root.profile.totalAvailable) + '</div></div>' +
        '<div class="answer-line"><div class="answer-name">Total expenses</div><div class="answer-value">' + money(root.profile.totalExpenses) + '</div></div>' +
        '<div class="answer-line"><div class="answer-name">Ending balance</div><div class="answer-value">' + money(root.profile.endingFundBalance) + '</div></div>' +
      '</div><div class="answer-note">This forecast mixes balance, revenue, expense, and residual rows; do not sum every row.</div></div>' +
      '<div class="answer-card"><h3 class="answer-title">Program expenses</h3><div class="answer-list">' + answerRows(topPrograms, root.profile.programExpenses, 6) + '</div><div class="answer-note">Provider-linked and non-provider program rows from the Transfer Tax forecast table.</div></div>' +
      '<div class="answer-card"><h3 class="answer-title">Personnel</h3><div class="answer-list">' + answerRows(personnel.slice(1), root.profile.personnelCosts, 5) + '</div><div class="answer-note">Personnel section detail under the Measure P forecast table.</div></div>' +
      '<div class="answer-card"><h3 class="answer-title">Motel expirations</h3><div class="answer-list">' + answerRows(motels, root.profile.motelExpirationAmount, 6) + '</div><div class="answer-note">Separate HSPE table; useful context, not part of the forecast-table total.</div></div>' +
    '</div>';
    return;
  }
  if (activeView === "staffing") {
    const root = DATA.views.staffing;
    const rentBoard = root.children.find((child) => child.name === "Rent Stabilization Board");
    const parsedRows = root.children.filter((child) => child.profile?.salariesBenefits);
    const missingRows = root.children.filter((child) => !child.profile?.salariesBenefits);
    const largestPerFte = [...parsedRows].sort((a, b) => (b.profile.salariesBenefitsPerFte || 0) - (a.profile.salariesBenefitsPerFte || 0))[0];
    const rentBoardFacts = rentBoard?.profile;
    answerEl.innerHTML = '<div class="answer-grid">' +
      '<div class="answer-card"><h3 class="answer-title">What this view measures</h3><div class="answer-list">' +
        '<div class="answer-line"><div class="answer-name">Parsed departments</div><div class="answer-value">' + parsedRows.length + '</div></div>' +
        '<div class="answer-line"><div class="answer-name">Without parsed S&B</div><div class="answer-value">' + missingRows.length + '</div></div>' +
        '<div class="answer-line"><div class="answer-name">Highest parsed cost/FTE</div><div class="answer-value">' + (largestPerFte ? fmt.format(Math.round(largestPerFte.profile.salariesBenefitsPerFte)) : 'n/a') + '</div></div>' +
      '</div><div class="answer-note">Salaries & Benefits includes benefits and other personnel costs; it is not a pay-schedule salary range.</div></div>' +
      '<div class="answer-card"><h3 class="answer-title">Rent Board source split</h3><div class="answer-list">' +
        '<div class="answer-line"><div class="answer-name">Budget appendix FTE</div><div class="answer-value">' + (rentBoardFacts?.totalFte == null ? 'n/a' : fte(rentBoardFacts.totalFte)) + '</div></div>' +
        '<div class="answer-line"><div class="answer-name">Position-detail FTE</div><div class="answer-value">' + (rentBoardFacts?.positionDetailFte == null ? 'n/a' : fte(rentBoardFacts.positionDetailFte)) + '</div></div>' +
        '<div class="answer-line"><div class="answer-name">Base-pay range</div><div class="answer-value">' + (rentBoardFacts?.positionBasePayMin == null ? 'n/a' : money(rentBoardFacts.positionBasePayMin) + '-' + money(rentBoardFacts.positionBasePayMax)) + '</div></div>' +
      '</div><div class="answer-note">No department-level FY 2026 Salaries & Benefits line was parsed for Rent Board. The base-pay range is estimated from the separate 29.00 FTE position-detail PDF joined to the City pay schedule.</div></div>' +
      '<div class="answer-card"><h3 class="answer-title">What it is not</h3><div class="answer-list">' +
        '<div class="answer-line"><div class="answer-name">Actual payroll</div><div class="answer-value">No</div></div>' +
        '<div class="answer-line"><div class="answer-name">Exact step placement</div><div class="answer-value">No</div></div>' +
        '<div class="answer-line"><div class="answer-name">Benefits in range</div><div class="answer-value">No</div></div>' +
      '</div><div class="answer-note">Position-detail ranges exclude benefits, overtime, vacancies, premium pays, and exact employee step placement.</div></div>' +
    '</div>';
    return;
  }
  if (activeView !== "hhcs") {
    answerEl.innerHTML = "";
    return;
  }
  const root = DATA.views.hhcs;
  const divisions = root.children.find((child) => child.id === "hhcs-divisions")?.children || [];
  const funds = root.children.find((child) => child.id === "hhcs-funds")?.children || [];
  const types = root.children.find((child) => child.id === "hhcs-types")?.children || [];
  const positions = root.children.find((child) => child.id === "hhcs-positions");
  const housing = divisions.find((child) => child.name === "Housing & Community Services");
  const housingGf = housing?.children.find((child) => child.name === "Funding source: General Fund");
  const housingOther = housing?.children.find((child) => child.name === "Funding source: non-General-Fund / restricted");
  answerEl.innerHTML = '<div class="answer-grid">' +
    '<div class="answer-card"><h3 class="answer-title">Where the money is spent</h3><div class="answer-list">' + answerRows(divisions, root.amount, 8) + '</div></div>' +
    '<div class="answer-card"><h3 class="answer-title">Housing & Community Services split</h3><div class="answer-list">' +
      '<div class="answer-line"><div class="answer-name">All funds</div><div class="answer-value">' + value(housing) + '</div></div>' +
      '<div class="answer-line"><div class="answer-name">General Fund</div><div class="answer-value">' + value(housingGf) + '</div></div>' +
      '<div class="answer-line"><div class="answer-name">Non-GF / restricted</div><div class="answer-value">' + value(housingOther) + '</div></div>' +
      '<div class="answer-line"><div class="answer-name">GF share</div><div class="answer-value">' + pct(housingGf.amount, housing.amount) + '</div></div>' +
      '</div><div class="answer-note">This split is exact for General Fund and calculated for the restricted/non-GF remainder.</div></div>' +
    '<div class="answer-card"><h3 class="answer-title">HHCS-wide funding sources</h3><div class="answer-list">' + answerRows(funds, root.amount, 6) + '</div><div class="answer-note">These fund rows are department-wide, not allocated to individual divisions.</div></div>' +
    '<div class="answer-card"><h3 class="answer-title">HHCS-wide spending types</h3><div class="answer-list">' + answerRows(types, root.amount, 5) +
      '<div class="answer-line"><div class="answer-name">Position titles</div><div class="answer-value">' + fte(positions.amount) + '</div></div>' +
      '</div><div class="answer-note">Types and positions are department-wide context, not division-level detail.</div></div>' +
    '</div>';
}

function findNode(id, node = DATA.views[activeView]) {
  if (node.id === id) return node;
  for (const child of node.children || []) {
    const found = findNode(id, child);
    if (found) return found;
  }
  return null;
}

function findParent(id, node = DATA.views[activeView], parent = null) {
  if (node.id === id) return parent;
  for (const child of node.children || []) {
    const found = findParent(id, child, node);
    if (found) return found;
  }
  return null;
}

function viewRoot(view = activeView) {
  return DATA.views[view] || DATA.views.departments;
}

function setActiveTabState() {
  document.querySelectorAll(".tab").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.view === activeView));
  });
}

function setFlatMode(nextFlatMode) {
  flatMode = Boolean(nextFlatMode);
  flatModeEl.setAttribute("aria-pressed", String(flatMode));
}

function setPayrollMetric(nextMetric) {
  payrollMetric = nextMetric === "wages" ? "wages" : "comp";
  payrollMetricEl.classList.toggle("visible", activeView === "payroll");
  payrollMetricEl.querySelectorAll(".metric-option").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.metric === payrollMetric));
  });
}

function expandedStateValue(root = viewRoot()) {
  const expandableIds = collectExpandableIds(root);
  if (expandableIds.length && expandableIds.every((id) => expanded.has(id))) return "all";
  const ids = [...expanded].filter((id) => findNode(id, root));
  return ids.length === 1 && ids[0] === root.id ? "" : ids.join(",");
}

function syncUrlState() {
  if (!window.history || !window.location) return;
  const root = viewRoot();
  const params = new URLSearchParams();
  if (activeView !== "departments") params.set("view", activeView);
  const q = searchEl.value.trim();
  if (q) params.set("q", q);
  if (selected?.id && selected.id !== root.id) params.set("selected", selected.id);
  const expandedValue = expandedStateValue(root);
  if (expandedValue) params.set("expanded", expandedValue);
  if (flatMode) params.set("flat", "1");
  if (activeView === "payroll" && payrollMetric === "wages") params.set("metric", "wages");
  const query = params.toString();
  const nextUrl = window.location.pathname + (query ? "?" + query : "") + window.location.hash;
  window.history.replaceState(null, "", nextUrl);
}

function applyUrlState() {
  const params = new URLSearchParams(window.location.search);
  const requestedView = params.get("view");
  activeView = requestedView && DATA.views[requestedView] ? requestedView : "departments";
  const root = viewRoot();
  searchEl.value = params.get("q") || "";
  const expandedParam = params.get("expanded");
  if (expandedParam === "all") {
    expanded = new Set(collectExpandableIds(root));
  } else if (expandedParam) {
    expanded = new Set(expandedParam.split(",").filter((id) => findNode(id, root)));
    expanded.add(root.id);
  } else {
    expanded = new Set([root.id]);
  }
  selected = findNode(params.get("selected"), root) || root;
  setFlatMode(params.get("flat") === "1");
  setPayrollMetric(activeView === "payroll" ? params.get("metric") : "comp");
  setActiveTabState();
}

function flattenForExport(node, depth = 0, parent = null, path = [], out = []) {
  const profile = node.profile || {};
  const metricValue = displayAmount(node);
  const parentMetricValue = parent ? displayAmount(parent) : null;
  out.push({
    view: activeView,
    depth,
    path: [...path, node.name].join(" > "),
    parent: parent?.name || "",
    name: node.name,
    fy2026_value: node.amount,
    active_payroll_metric: activeView === "payroll" ? payrollMetricLabel() : "",
    active_payroll_metric_value: activeView === "payroll" ? metricValue : "",
    active_metric_share_of_parent: activeView === "payroll" && parentMetricValue ? metricValue / parentMetricValue : "",
    unit: node.unit || "money",
    fy2024_value: node.fy2024 ?? "",
    share_of_parent: parent ? node.amount / parent.amount : 1,
    badge: node.badge || "",
    note: node.note || "",
    source: node.source || "",
    ...Object.fromEntries(Object.entries(profile).map(([key, value]) => ["profile_" + key, Array.isArray(value) ? value.join("; ") : value ?? ""])),
  });
  for (const child of node.children || []) flattenForExport(child, depth + 1, node, [...path, node.name], out);
  return out;
}

function csvEscape(value) {
  const text = String(value ?? "");
  return /[",\\n\\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

function downloadActiveViewCsv() {
  const rows = flattenForExport(DATA.views[activeView]);
  const headers = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const csv = [
    headers.join(","),
    ...rows.map((row) => headers.map((header) => csvEscape(row[header])).join(",")),
  ].join("\\n") + "\\n";
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "berkeley-fy2026-" + activeView.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()) + ".csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function renderDetail() {
  const parent = findParent(selected.id);
  document.getElementById("detail-title").textContent = selected.name;
  document.getElementById("detail-note").textContent = selected.note || "";
  const selectedAmount = displayAmount(selected);
  const parentAmount = parent ? displayAmount(parent) : null;
  document.getElementById("stat-parent").textContent = parent ? pct(selectedAmount, parentAmount) : "100%";
  document.getElementById("stat-amount").textContent = value(selected, selectedAmount);
  document.getElementById("stat-change").textContent = selected.fy2024 == null ? "n/a" : selected.unit === "fte" ? fte(selected.amount - selected.fy2024) : money(selected.amount - selected.fy2024);
  const profileEl = document.getElementById("profile");
  if (selected.profile) {
    const fundingFacts = (profile) => [
      ["CDBG", profile.cdbg ? money(profile.cdbg) : "$0.00M"],
      ["CSBG", profile.csbg ? money(profile.csbg) : "$0.00M"],
      ["ESG", profile.esg ? money(profile.esg) : "$0.00M"],
      ["GF Measure P", profile.gfMeasureP ? money(profile.gfMeasureP) : "$0.00M"],
      ["GF U1", profile.gfU1 ? money(profile.gfU1) : "$0.00M"],
      ["General Fund", profile.generalFund ? money(profile.generalFund) : "$0.00M"],
      ["Public Safety", profile.publicSafety ? money(profile.publicSafety) : "$0.00M"],
      ["Other Funds", profile.otherFunds ? money(profile.otherFunds) : "$0.00M"],
    ];
    const facts = selected.profile.positionDepartment ? [
      ["FY 2026 FTE", fte(selected.profile.totalFte)],
      ["Salary Matched FTE", fte(selected.profile.matchedSalaryFte)],
      ["Salary Unmatched FTE", fte(selected.profile.unmatchedSalaryFte ?? selected.profile.totalFte - selected.profile.matchedSalaryFte)],
      ["Matched Coverage", pct(selected.profile.matchedSalaryFte, selected.profile.totalFte)],
      ["Base Salary Range", selected.profile.salaryMin ? money(selected.profile.salaryMin) + "–" + money(selected.profile.salaryMax) : "n/a"],
    ] : selected.profile.hhcsFocus ? [
      ["All Funds", money(selected.profile.allFundsAmount)],
      ["General Fund", money(selected.profile.generalFundAmount)],
      ["Non-GF / Restricted", money(selected.profile.nonGeneralFundAmount)],
      ["GF Share", pct(selected.profile.generalFundAmount, selected.profile.allFundsAmount)],
      ["Position FTE", fte(selected.profile.positionFte)],
      ["Salary Coverage", pct(selected.profile.matchedSalaryFte, selected.profile.positionFte)],
      ["Base Salary Range", selected.profile.salaryMin ? money(selected.profile.salaryMin) + "–" + money(selected.profile.salaryMax) : "n/a"],
    ] : selected.profile.staffingRoot ? [
      ["Departments", String(selected.profile.departmentCount)],
      ["Rent Board Budget FTE", selected.profile.rentBoardBudgetFte == null ? "n/a" : fte(selected.profile.rentBoardBudgetFte)],
      ["Rent Board Detail FTE", selected.profile.rentBoardPositionDetailFte == null ? "n/a" : fte(selected.profile.rentBoardPositionDetailFte)],
      ["Rent Board Base Pay", selected.profile.rentBoardPositionBasePayMin == null ? "n/a" : money(selected.profile.rentBoardPositionBasePayMin) + "–" + money(selected.profile.rentBoardPositionBasePayMax)],
    ] : selected.profile.measurePRoot ? [
      ["Beginning Balance", money(selected.profile.beginningFundBalance)],
      ["Revenue", money(selected.profile.revenues)],
      ["Total Available", money(selected.profile.totalAvailable)],
      ["Total Expenses", money(selected.profile.totalExpenses)],
      ["Personnel Costs", money(selected.profile.personnelCosts)],
      ["Program Expenses", money(selected.profile.programExpenses)],
      ["Surplus / Shortfall", money(selected.profile.surplusShortfall)],
      ["Ending Balance", money(selected.profile.endingFundBalance)],
      ["Provider Rows", String(selected.profile.providerForecastCount)],
      ["Motel Expiration Rows", String(selected.profile.motelExpirationCount)],
    ] : selected.profile.coverageRoot ? [
      ["Salary Match", pct(selected.profile.salaryMatchedFte, selected.profile.salaryTotalFte)],
      ["Matched FTE", fte(selected.profile.salaryMatchedFte)],
      ["Total FTE", fte(selected.profile.salaryTotalFte)],
      ["Unmatched FTE", fte(selected.profile.unmatchedPositiveFte)],
      ["Unmatched Title Rows", String(selected.profile.unmatchedPositiveTitleRows)],
      ["Official Agency Rows", String(selected.profile.officialAllocationRows)],
      ["HSPE Rows", String(selected.profile.hspeProgramRows + selected.profile.measurePForecastRows + selected.profile.motelExpirationRows)],
    ] : selected.profile.payrollRoot ? [
      ["Year", String(selected.profile.year)],
      ["Employee Records", countValue(selected.profile.employeeRecords)],
      ["Budget Departments", countValue(selected.profile.budgetDepartmentCount)],
      ["Subdivisions", countValue(selected.profile.departmentCount)],
      ["Positions", countValue(selected.profile.positionCount)],
      ["Crosswalk Review Rows", countValue(selected.profile.crosswalkReviewCount)],
      ["Total Wages", money(selected.profile.totalWages)],
      ["Retirement / Health", money(selected.profile.retirementHealth)],
      ["Total Compensation", money(selected.profile.totalCompensation)],
    ] : selected.profile.payrollBudgetDepartment ? [
      ["Employee Records", countValue(selected.profile.employeeRecords)],
      ["Payroll Subdivisions", countValue(selected.profile.payrollSubdivisionCount)],
      ["Review Subdivisions", countValue(selected.profile.reviewSubdivisionCount)],
      [payrollMetricLabel(), money(payrollMetricValue(selected))],
      ["FY2026 All-Funds Budget", money(selected.profile.fy2026AllFundsBudget)],
      ["FY2026 Salaries & Benefits", selected.profile.fy2026SalariesBenefits == null ? "not parsed" : money(selected.profile.fy2026SalariesBenefits)],
      ["FY2026 FTE", selected.profile.fy2026TotalFte == null ? "n/a" : fte(selected.profile.fy2026TotalFte)],
      ["2024 " + payrollMetricLabel() + " / FY2026 Budget", payrollMetricRatio(selected, "fy2026AllFundsBudget") == null ? "n/a" : (payrollMetricRatio(selected, "fy2026AllFundsBudget") * 100).toFixed(1) + "%"],
      ["2024 " + payrollMetricLabel() + " / FY2026 S&B", payrollMetricRatio(selected, "fy2026SalariesBenefits") == null ? "n/a" : (payrollMetricRatio(selected, "fy2026SalariesBenefits") * 100).toFixed(1) + "%"],
      ["Overtime Share of Wages", selected.profile.overtimeShare == null ? "n/a" : (selected.profile.overtimeShare * 100).toFixed(1) + "%"],
      ["Retirement / Health Share", selected.profile.retirementHealthShare == null ? "n/a" : (selected.profile.retirementHealthShare * 100).toFixed(1) + "%"],
      ["Mapping Status", selected.profile.mappingStatus || "n/a"],
      ["Subdivision Examples", selected.profile.subdivisionExamples || "n/a"],
    ] : selected.profile.payrollDepartment || selected.profile.payrollPosition ? [
      ["Employee Records", countValue(selected.profile.employeeRecords)],
      [selected.profile.payrollDepartment ? "Positions" : "Subdivisions", countValue(selected.profile.payrollDepartment ? selected.profile.positionCount : selected.profile.departmentCount)],
      ["Regular Pay", money(selected.profile.regularPay)],
      ["Overtime Pay", money(selected.profile.overtimePay)],
      ["Lump Sum Pay", money(selected.profile.lumpSumPay)],
      ["Other Pay", money(selected.profile.otherPay)],
      ["Total Wages", money(selected.profile.totalWages)],
      ["Retirement / Health", money(selected.profile.retirementHealth)],
      ["Total Compensation", money(selected.profile.totalCompensation)],
      ["Reported Position Range", selected.profile.minPositionSalary == null ? "n/a" : money(selected.profile.minPositionSalary) + "–" + money(selected.profile.maxPositionSalary)],
    ] : selected.profile.payrollCrosswalkReview ? [
      ["Budget Department", selected.profile.budgetDepartment || "n/a"],
      ["Map Status", selected.profile.mapStatus || "n/a"],
      ["Map Method", selected.profile.mapMethod || "n/a"],
      ["Map Note", selected.profile.mapNote || "n/a"],
      ["Employee Records", countValue(selected.profile.employeeRecords)],
      ["Position Count", countValue(selected.profile.positionCount)],
      ["Total Wages", money(selected.profile.totalWages)],
      ["Retirement / Health", money(selected.profile.retirementHealth)],
      ["Total Compensation", money(selected.profile.totalCompensation)],
    ] : selected.profile.hhcsDivision ? [
      ["All Funds", money(selected.profile.allFundsAmount)],
      ["General Fund", money(selected.profile.generalFundAmount)],
      ["Non-GF / Restricted", money(selected.profile.nonGeneralFundAmount)],
      ["GF Share", pct(selected.profile.generalFundAmount, selected.profile.allFundsAmount)],
    ] : selected.profile.communityAgency ? [
      ["FY 2025 Adopted", money(selected.profile.fy2025Adopted)],
      ["FY 2024 Adopted", money(selected.profile.fy2024Adopted)],
      ["Program Rows", String(selected.profile.programCount)],
      ["Service Categories", selected.profile.serviceCategories || "n/a"],
      ["HSPE Rows", String(selected.profile.hspeProgramCount)],
      ["HSPE Program Budgets", selected.profile.hspeProgramBudget ? money(selected.profile.hspeProgramBudget) : "n/a"],
      ["Measure P Forecast Rows", String(selected.profile.measurePForecastCount || 0)],
      ["FY26 Measure P Forecast", selected.profile.measurePForecastAmount ? money(selected.profile.measurePForecastAmount) : "n/a"],
      ["Motel Expiration Rows", String(selected.profile.motelExpirationCount || 0)],
      ["Motel Measure P Amount", selected.profile.motelExpirationAmount ? money(selected.profile.motelExpirationAmount) : "n/a"],
      ["Evidence Type", selected.profile.evidenceType || "n/a"],
      ...fundingFacts(selected.profile),
    ] : selected.profile.communityAllocation ? [
      ["FY 2025 Adopted", money(selected.profile.fy2025Adopted)],
      ["FY 2024 Adopted", money(selected.profile.fy2024Adopted)],
      ["Service Category", selected.profile.serviceCategory || "n/a"],
      ["Agency", selected.profile.agency || "n/a"],
      ["Program", selected.profile.program || "n/a"],
      ["Evidence Type", selected.profile.evidenceType || "n/a"],
      ...fundingFacts(selected.profile),
    ] : selected.profile.hspeProgram ? [
      ["Program Budget", money(selected.profile.programBudget)],
      ["Clients Served", String(selected.profile.clientsServed)],
      ["Budget / Client", selected.profile.budgetPerClient == null ? "n/a" : fmt.format(Math.round(selected.profile.budgetPerClient))],
      ["Evidence Type", selected.profile.evidenceType || "n/a"],
      ["Source URL", selected.profile.sourceUrl || "n/a"],
      ["Local PDF", selected.profile.localPdf || "n/a"],
      ["Text Lines", selected.profile.sourceLines || "n/a"],
    ] : selected.profile.measurePForecast ? [
      ["FY 2025 Adopted", selected.profile.fy2025Adopted == null ? "n/a" : money(selected.profile.fy2025Adopted)],
      ["FY 2026 Adopted", selected.profile.fy2026Adopted == null ? "n/a" : money(selected.profile.fy2026Adopted)],
      ["Agency", selected.profile.agency || "n/a"],
      ["Evidence Type", selected.profile.evidenceType || "n/a"],
      ["Source URL", selected.profile.sourceUrl || "n/a"],
      ["Local PDF", selected.profile.localPdf || "n/a"],
      ["Text Lines", selected.profile.sourceLines || "n/a"],
    ] : selected.profile.motelExpiration ? [
      ["Motel", selected.profile.motel || "n/a"],
      ["Provider", selected.profile.provider || "n/a"],
      ["Program", selected.profile.program || "n/a"],
      ["Expires", selected.profile.expires || "n/a"],
      ["Measure P Amount", money(selected.profile.measurePAmount)],
      ["Evidence Type", selected.profile.evidenceType || "n/a"],
      ["Source URL", selected.profile.sourceUrl || "n/a"],
      ["Local PDF", selected.profile.localPdf || "n/a"],
      ["Text Lines", selected.profile.sourceLines || "n/a"],
    ] : selected.profile.coverageItem ? [
      ["Coverage Status", selected.profile.coverageStatus || "n/a"],
      ["Evidence Type", selected.profile.evidenceType || "n/a"],
      ["Value Type", selected.unit || "money"],
      ["Displayed Value", value(selected)],
    ] : selected.profile.unmatchedSalaryRoot ? [
      ["Unmatched Titles", String(selected.profile.unmatchedTitleCount)],
      ["Unmatched FTE", fte(selected.profile.unmatchedFte)],
      ["Matched FTE", fte(selected.profile.matchedSalaryFte)],
      ["Total FTE", fte(selected.profile.totalFte)],
      ["Overall Match", pct(selected.profile.matchedSalaryFte, selected.profile.totalFte)],
    ] : selected.profile.positionSummary ? [
      ["FY 2021 Actual", fte(selected.profile.fy2021Actual)],
      ["FY 2022 Actual", fte(selected.profile.fy2022Actual)],
      ["FY 2023 Actual", fte(selected.profile.fy2023Actual)],
      ["FY 2024 Actual", fte(selected.profile.fy2024Actual)],
      ["FY 2024 Adopted", fte(selected.profile.fy2024Adopted)],
      ["FY 2025 Adopted", fte(selected.profile.fy2025Adopted)],
      ["FY 2026 Adopted", fte(selected.profile.fy2026Adopted)],
      ["Annual Salary Range", selected.profile.annualMin == null ? "not matched" : fmt.format(selected.profile.annualMin) + "–" + fmt.format(selected.profile.annualMax)],
      ["FTE Salary Range", selected.profile.fteSalaryMin == null ? "not matched" : money(selected.profile.fteSalaryMin) + "–" + money(selected.profile.fteSalaryMax)],
      ["Hourly Range", selected.profile.hourlyMin == null ? "n/a" : "$" + selected.profile.hourlyMin.toFixed(2) + "–$" + selected.profile.hourlyMax.toFixed(2)],
      ["Pay Schedule", selected.profile.payScheduleTitles || "not matched"],
      ["Job Class / BU", selected.profile.jobClasses ? selected.profile.jobClasses + " / " + selected.profile.groupBus : "not matched"],
      ["Salary Source Date", selected.profile.salaryEffectiveDates || "n/a"],
    ] : selected.profile.positionPay ? [
      ["Position FTE", selected.profile.fte == null ? "n/a" : selected.profile.fte.toFixed(2)],
      ["Hourly Range", selected.profile.hourlyMin == null ? "n/a" : "$" + selected.profile.hourlyMin.toFixed(2) + "–$" + selected.profile.hourlyMax.toFixed(2)],
      ["Annual Range", selected.profile.annualMin == null ? "n/a" : fmt.format(selected.profile.annualMin) + "–" + fmt.format(selected.profile.annualMax)],
      ["FTE Base Pay Range", selected.profile.fteAnnualMin == null ? "n/a" : fmt.format(selected.profile.fteAnnualMin) + "–" + fmt.format(selected.profile.fteAnnualMax)],
      ["Pay Schedule Title", selected.profile.payScheduleTitle || "n/a"],
      ["Job Class / BU", selected.profile.jobClass ? selected.profile.jobClass + " / " + selected.profile.groupBu : "n/a"],
      ["Effective Date", selected.profile.effectiveDate || "n/a"],
    ] : selected.profile.staffing ? [
      ["FY 2026 Budget FTE", selected.profile.totalFte == null ? "n/a" : selected.profile.totalFte.toFixed(2)],
      ["GF / Other FTE", selected.profile.generalFundFte == null ? "n/a" : selected.profile.generalFundFte.toFixed(2) + " / " + selected.profile.otherFundsFte.toFixed(2)],
      ["Salaries & Benefits", selected.profile.salariesBenefits ? money(selected.profile.salariesBenefits) : "not parsed"],
      ["Cost per FTE", selected.profile.salariesBenefitsPerFte == null ? "n/a" : fmt.format(Math.round(selected.profile.salariesBenefitsPerFte))],
      ["Position Detail FTE", selected.profile.positionDetailFte == null ? "n/a" : selected.profile.positionDetailFte.toFixed(2)],
      ["FTE Source Difference", selected.profile.positionDetailFte == null ? "n/a" : (selected.profile.positionDetailFte - selected.profile.totalFte).toFixed(2)],
      ["Base Pay Range", selected.profile.positionBasePayMin == null ? "n/a" : money(selected.profile.positionBasePayMin) + "–" + money(selected.profile.positionBasePayMax)],
    ] : [
      ["All Funds", selected.profile.allFundsAmount == null ? "n/a" : money(selected.profile.allFundsAmount)],
      ["General Fund", selected.profile.generalFundAmount == null ? "n/a" : money(selected.profile.generalFundAmount)],
      ["GF Share", selected.profile.gfShare == null ? "n/a" : pct(selected.profile.generalFundAmount, selected.profile.allFundsAmount)],
      ["Parsed Detail", selected.profile.parsedDimensions.length ? selected.profile.parsedDimensions.join(", ") : "none parsed"],
    ];
    profileEl.innerHTML = facts.map(([label, value]) => '<div class="profile-fact"><div class="profile-label">' + escapeHtml(label) + '</div><div class="profile-value">' + escapeHtml(value) + '</div></div>').join("");
  } else {
    profileEl.innerHTML = "";
  }
  const calloutEl = document.getElementById("callout");
  const showCallout = activeView === "change" || activeView === "fundingControl" || activeView === "hhcs" || activeView === "communityAgencies" || activeView === "measureP" || activeView === "coverage" || activeView === "payroll" || activeView === "staffing" || activeView === "unmatchedSalaries";
  calloutEl.textContent = showCallout ? (selected.note || "") : "";
  document.getElementById("source").textContent = selected.source ? "Source: " + selected.source : "Source: derived from parsed FY 2025-2026 budget tables.";
  const kids = [...(selected.children || [])].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  const max = Math.max(1, ...kids.map((d) => Math.max(0, d.amount)));
  document.getElementById("bars").innerHTML = kids.length ? kids.map((d) => {
    const w = Math.max(1, Math.max(0, d.amount) / max * 100);
    return '<div class="bar-row"><div class="bar-name" title="' + escapeHtml(d.name) + '">' + escapeHtml(d.name) + '</div>' +
      '<div class="track"><div class="fill" style="width:' + w + '%"></div></div>' +
      '<div class="bar-value">' + value(d) + '</div></div>';
  }).join("") : '<div class="muted">No deeper parsed detail for this row yet.</div>';
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

rowsEl.addEventListener("click", (event) => {
  const row = event.target.closest(".row");
  if (!row) return;
  const n = findNode(row.dataset.id);
  if (!n) return;
  selected = n;
  if (!flatMode && (n.children || []).length) {
    if (expanded.has(n.id)) expanded.delete(n.id);
    else expanded.add(n.id);
  }
  renderRows();
  renderDetail();
  syncUrlState();
});

document.querySelectorAll(".tab").forEach((button) => {
  button.addEventListener("click", () => {
    activeView = button.dataset.view;
    setActiveTabState();
    selected = DATA.views[activeView];
    expanded = new Set([selected.id]);
    setFlatMode(false);
    setPayrollMetric(activeView === "payroll" ? payrollMetric : "comp");
    searchEl.value = "";
    renderSummary();
    renderAnswer();
    renderRows();
    renderDetail();
    syncUrlState();
  });
});
searchEl.addEventListener("input", () => {
  if (searchEl.value.trim()) {
    const addMatching = (node) => {
      if (matches(node, searchEl.value.trim().toLowerCase())) expanded.add(node.id);
      for (const child of node.children || []) addMatching(child);
    };
    addMatching(DATA.views[activeView]);
  }
  renderRows();
  syncUrlState();
});
expandAllEl.addEventListener("click", () => {
  expanded = new Set(collectExpandableIds(DATA.views[activeView]));
  renderRows();
  renderDetail();
  syncUrlState();
});
collapseAllEl.addEventListener("click", () => {
  expanded = new Set([DATA.views[activeView].id]);
  renderRows();
  renderDetail();
  syncUrlState();
});
flatModeEl.addEventListener("click", () => {
  setFlatMode(!flatMode);
  renderRows();
  renderDetail();
  syncUrlState();
});
payrollMetricEl.querySelectorAll(".metric-option").forEach((button) => {
  button.addEventListener("click", () => {
    setPayrollMetric(button.dataset.metric);
    renderSummary();
    renderAnswer();
    renderRows();
    renderDetail();
    syncUrlState();
  });
});
exportEl.addEventListener("click", downloadActiveViewCsv);
applyUrlState();
renderSummary();
renderAnswer();
renderRows();
renderDetail();
</script>
</body>
</html>`;

fs.mkdirSync("outputs", { recursive: true });
fs.writeFileSync("outputs/berkeley_fy2026_budget_explorer.html", html);
console.log("Wrote outputs/berkeley_fy2026_budget_explorer.html");
