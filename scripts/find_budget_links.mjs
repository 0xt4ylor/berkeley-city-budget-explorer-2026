import fs from "node:fs";

const pageUrl = process.argv[2] ?? "https://berkeleyca.gov/your-government/financial-information";
const name = new URL(pageUrl).pathname.split("/").filter(Boolean).pop() || "index";
const html = await (await fetch(pageUrl)).text();
fs.writeFileSync(`data/raw/${name}.html`, html);

const links = [];
const re = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
for (const match of html.matchAll(re)) {
  const href = match[1].startsWith("http")
    ? match[1]
    : new URL(match[1], pageUrl).href;
  const text = match[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (/budget|financial|annual|caf?fr|audit|pdf|xlsx|csv/i.test(`${href} ${text}`)) {
    links.push({ text, href });
  }
}

fs.writeFileSync(`data/raw/${name}-links.json`, JSON.stringify(links, null, 2));
console.log(JSON.stringify(links, null, 2));
