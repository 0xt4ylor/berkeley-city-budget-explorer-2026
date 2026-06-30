import fs from "node:fs";

const INPUT = "data/raw/hspe/HSPE_Full_Agenda_Package_2026-05-06.txt";
const FORECAST_OUTPUT = "data/hspe/measure_p_forecast_2026-05-06.csv";
const MOTEL_OUTPUT = "data/hspe/motel_emergency_shelter_expiring_2026-05-06.csv";
const SOURCE_URL = "https://berkeleyca.gov/sites/default/files/legislative-body-meeting-agendas/Full%20agenda%20package%205.6.26.pdf";
const SOURCE_PDF = "data/raw/hspe/HSPE_Full_Agenda_Package_2026-05-06.pdf";
const SOURCE_TITLE = "HSPE Full Agenda Package 5.6.26.pdf";

function csvEscape(value) {
  const text = String(value ?? "");
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function cleanText(text) {
  return text.replace(/\s+/g, " ").replace(/\s+([,.;:])/g, "$1").trim();
}

function parseMoney(value) {
  if (!value) return "";
  const sign = value.trim().startsWith("-") ? -1 : 1;
  return sign * Number(value.replace(/[-$,\s]/g, ""));
}

function writeCsv(path, rows, headers) {
  fs.mkdirSync("data/hspe", { recursive: true });
  fs.writeFileSync(
    path,
    [
      headers.join(","),
      ...rows.map((row) => headers.map((header) => csvEscape(row[header])).join(",")),
    ].join("\n") + "\n"
  );
}

const lines = fs.readFileSync(INPUT, "utf8").split(/\r?\n/);

function parseForecastRows() {
  const start = lines.findIndex((line) => line.includes("TRANSFER TAX -- MEASURE P FORECAST"));
  const motelStart = lines.findIndex((line, i) => i > start && line.includes("Motel Emergency Shelter Programs Set to Expire"));
  const rows = [];
  let block = null;

  function finish() {
    if (!block) return;
    const label = cleanText(block.labelParts.join(" "));
    if (!label || label.includes("TRANSFER TAX -- MEASURE P FORECAST") || /^FY 202[56]|^Adopted$/i.test(label) || /^Page \d+ of \d+$/i.test(label)) {
      block = null;
      return;
    }
    const fy2025 = block.money.find((x) => x.column === "fy2025")?.amount ?? "";
    const fy2026 = block.money.find((x) => x.column === "fy2026")?.amount ?? "";
    if (fy2025 === "" && fy2026 === "") {
      block = null;
      return;
    }
    rows.push({
      item: label,
      fy2025_adopted: fy2025,
      fy2026_adopted: fy2026,
      source_pdf: SOURCE_TITLE,
      source_url: SOURCE_URL,
      local_pdf: SOURCE_PDF,
      source_line_start: block.start,
      source_line_end: block.end,
      source_lines: Array.from(new Set(block.lines)).join("; "),
    });
    block = null;
  }

  function ensureBlock(lineNumber) {
    if (!block) block = { labelParts: [], money: [], lines: [], start: lineNumber, end: lineNumber };
    block.end = lineNumber;
    block.lines.push(lineNumber);
  }

  function isContinuationAfterMoney(text) {
    return /^(&|Services(?:\s|$)|Storm Shelter|Housing \(NPLH\)|University Avenue\*|Services \(ERF match\))/i.test(text);
  }

  for (let i = start; i < motelStart; i += 1) {
    const lineNumber = i + 1;
    const raw = lines[i].replace(/\f/g, "");
    const trimmed = raw.trim();
    if (
      !trimmed ||
      trimmed === "Internal" ||
      /^Page \d+ of \d+$/.test(trimmed) ||
      /^FY 202[56]\s+FY 202[56]$/.test(trimmed) ||
      /^Adopted\s+Adopted$/.test(trimmed)
    ) {
      finish();
      continue;
    }

    const matches = [...raw.matchAll(/-?\$[\d,]+(?:\.\d{2})?/g)];
    if (!matches.length) {
      if (block?.money.length && !isContinuationAfterMoney(trimmed)) {
        finish();
      }
      ensureBlock(lineNumber);
      block.labelParts.push(trimmed);
      continue;
    }

    if (block?.money.length) finish();
    ensureBlock(lineNumber);
    const labelPart = raw.replace(/-?\$[\d,]+(?:\.\d{2})?/g, " ").trim();
    if (labelPart) block.labelParts.push(labelPart);
    for (const match of matches) {
      block.money.push({
        column: match.index < 68 ? "fy2025" : "fy2026",
        amount: parseMoney(match[0]),
      });
    }
  }
  finish();
  return rows;
}

function parseMotelRows() {
  const start = lines.findIndex((line) => line.includes("Motel Emergency Shelter Programs Set to Expire"));
  const rows = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    const lineNumber = i + 1;
    const raw = lines[i].replace(/\f/g, "");
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (/^Motel\s+Provider\s+Program/i.test(trimmed)) continue;
    const match = raw.match(/^(\S+(?:\s+\S+)?)\s+(DDH|IH)\s+(.+?)\s+(\d{1,2}\/\d{1,2}\/\d{4})\s+(-?\$[\d,]+(?:\.\d{2})?)/);
    if (!match) {
      if (rows.length) break;
      continue;
    }
    rows.push({
      motel: cleanText(match[1]),
      provider_code: match[2],
      provider: match[2] === "DDH" ? "Dorothy Day" : "Insight Housing",
      program: cleanText(match[3]),
      expires: match[4],
      measure_p_amount: parseMoney(match[5]),
      source_pdf: SOURCE_TITLE,
      source_url: SOURCE_URL,
      local_pdf: SOURCE_PDF,
      source_line_start: lineNumber,
      source_line_end: lineNumber,
      source_lines: String(lineNumber),
    });
  }
  return rows;
}

const forecastRows = parseForecastRows();
const motelRows = parseMotelRows();

writeCsv(FORECAST_OUTPUT, forecastRows, [
  "item",
  "fy2025_adopted",
  "fy2026_adopted",
  "source_pdf",
  "source_url",
  "local_pdf",
  "source_line_start",
  "source_line_end",
  "source_lines",
]);

writeCsv(MOTEL_OUTPUT, motelRows, [
  "motel",
  "provider_code",
  "provider",
  "program",
  "expires",
  "measure_p_amount",
  "source_pdf",
  "source_url",
  "local_pdf",
  "source_line_start",
  "source_line_end",
  "source_lines",
]);

console.log(`Wrote ${FORECAST_OUTPUT} with ${forecastRows.length} Measure P forecast rows.`);
console.log(`Wrote ${MOTEL_OUTPUT} with ${motelRows.length} motel emergency shelter rows.`);
