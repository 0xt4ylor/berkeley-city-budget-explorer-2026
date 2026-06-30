import fs from "node:fs";

const INPUT = "data/raw/hspe/HSPE_Full_Agenda_Package_2026-05-04.txt";
const OUTPUT = "data/hspe/homeless_program_descriptions_2026-05-04.csv";
const SOURCE_URL = "https://berkeleyca.gov/sites/default/files/legislative-body-meeting-agendas/HSPE%20Full%20Agenda%20Package%205.4.26.pdf";
const SOURCE_PDF = "data/raw/hspe/HSPE_Full_Agenda_Package_2026-05-04.pdf";

function csvEscape(value) {
  const text = String(value ?? "");
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function cleanText(text) {
  return text
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:])/g, "$1")
    .trim();
}

function cleanProgramName(program) {
  const fixes = new Map([
    [
      "BACS - STAIR Pathways Center for Center)",
      "BACS - STAIR Pathways Center for Stability and Respite (STAIR Center)",
    ],
  ]);
  return fixes.get(program) ?? program;
}

function parseMoney(value) {
  return Number(value.replace(/[$,\s]/g, ""));
}

function splitDescriptionAndClients(text) {
  const match = text.match(/^(.*?)(?:\s{4,})([A-Za-z0-9][A-Za-z0-9 ]{0,24})$/);
  if (!match) return [text.trim(), ""];
  const clientCandidate = match[2].trim();
  if (!/^(?:\d[\d,]*|New project)$/i.test(clientCandidate)) return [text.trim(), ""];
  return [match[1].trim(), clientCandidate];
}

function finalize(programs, current) {
  if (!current) return;
  current.program = cleanProgramName(cleanText(current.programParts.join(" ")));
  current.description = cleanText(current.descriptionParts.join(" "));
  delete current.programParts;
  delete current.descriptionParts;
  const key = `${current.program}|${current.program_budget}|${current.clients_served}`;
  const existing = programs.get(key);
  if (existing) {
    existing.description = cleanText(`${existing.description} ${current.description}`);
    existing.source_lines = `${existing.source_lines}; ${current.source_lines}`;
  } else {
    programs.set(key, current);
  }
}

const text = fs.readFileSync(INPUT, "utf8");
const lines = text.split(/\r?\n/);
const start = lines.findIndex((line) => line.includes("Homeless Program Descriptions"));
const end = lines.findIndex((line, i) => i > start && line.includes("HOME TOGETHER YEAR 3 PROGRESS UPDATE"));
const section = lines.slice(start, end);
const programs = new Map();
let current = null;

for (let i = 0; i < section.length; i += 1) {
  const raw = section[i].replace(/\f/g, "");
  const trimmed = raw.trim();
  if (!trimmed) continue;
  if (
    trimmed === "Homeless Program Descriptions" ||
    /^Program\s+Program Budget\s+Program Description\s+Clients Served$/.test(trimmed) ||
    /^A Vibrant and Healthy Berkeley/.test(trimmed) ||
    /^2180 Milvia Street/.test(trimmed) ||
    /^E-mail:/.test(trimmed) ||
    /^Public$/.test(trimmed) ||
    /^\d+$/.test(trimmed)
  ) {
    continue;
  }

  const moneyMatch = raw.match(/\$\s*[\d,]+(?:\.\d{2})?/);
  const beforeMoney = moneyMatch ? raw.slice(0, moneyMatch.index).trim() : "";
  if (moneyMatch && beforeMoney && moneyMatch.index < 40) {
    finalize(programs, current);
    const after = raw.slice(moneyMatch.index + moneyMatch[0].length);
    const [description, clients] = splitDescriptionAndClients(after);
    current = {
      source_pdf: "HSPE Full Agenda Package 5.4.26.pdf",
      source_url: SOURCE_URL,
      local_pdf: SOURCE_PDF,
      source_line_start: start + i + 1,
      source_lines: String(start + i + 1),
      program: "",
      program_budget: parseMoney(moneyMatch[0]),
      clients_served: clients,
      programParts: [beforeMoney],
      descriptionParts: description ? [description] : [],
    };
    continue;
  }

  if (!current) continue;
  current.source_lines += `; ${start + i + 1}`;
  const left = raw.slice(0, 32).trim();
  const right = raw.slice(32).trim();
  if (left && !/[.!?:;]$/.test(current.descriptionParts.at(-1) ?? "") && current.programParts.length < 5) {
    current.programParts.push(left);
  }
  if (right) current.descriptionParts.push(right);
}
finalize(programs, current);

const rows = [...programs.values()].sort((a, b) => b.program_budget - a.program_budget || a.program.localeCompare(b.program));
const headers = ["program", "program_budget", "clients_served", "description", "source_pdf", "source_url", "local_pdf", "source_line_start", "source_lines"];
fs.writeFileSync(
  OUTPUT,
  [
    headers.join(","),
    ...rows.map((row) => headers.map((header) => csvEscape(row[header])).join(",")),
  ].join("\n") + "\n"
);

console.log(`Wrote ${OUTPUT} with ${rows.length} program descriptions.`);
