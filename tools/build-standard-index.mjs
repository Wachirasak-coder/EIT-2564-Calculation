// Usage: node tools/build-standard-index.mjs /absolute/path/to/standard.pdf
// Generates the bundled, page-level search index from an authorized PDF copy.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

const source = process.argv[2];
if (!source) throw new Error("ระบุพาธ PDF ต้นฉบับ");
const raw = execFileSync("pdftotext", ["-layout", "-enc", "UTF-8", source, "-"], { maxBuffer: 32 * 1024 * 1024 }).toString("utf8");
const textPages = raw.split("\f");
if (!textPages.at(-1)?.trim()) textPages.pop();
const pages = textPages.map((text, i) => ({
  pdfPage: i + 1,
  text: text.normalize("NFC").replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim()
}));
if (pages.length !== 378) throw new Error("จำนวนหน้าไม่ตรงกับ PDF ที่คาดไว้: " + pages.length);
const empty = pages.filter(page => !page.text).map(page => page.pdfPage);
if (empty.some(page => page !== pages.length)) throw new Error("มีหน้าภายในที่อ่านข้อความไม่ได้: " + empty.join(", "));
const output = resolve("data/standard-pages.json");
writeFileSync(output, JSON.stringify({
  meta: { title: "มาตรฐานการติดตั้งทางไฟฟ้าสำหรับประเทศไทย พ.ศ. 2564", standard: "วสท. 022001-22", sourcePages: pages.length, pageNumbering: "PDF" },
  pages
}));
console.log("Indexed " + pages.length + " PDF pages; blank/unextractable pages: " + (empty.join(", ") || "none"));
