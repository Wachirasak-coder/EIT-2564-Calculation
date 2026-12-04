import { loadTables } from "./data.js";
import { current } from "./calc/lib.js";
import { groundingElectrodeConductor, equipmentGroundingConductor } from "./calc/ground.js";
import { sizeCable } from "./calc/cable.js";

const $ = s => document.querySelector(s);
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[c]);
const topics = [
  ["ground","ขนาดสายดินและสายต่อหลักดิน","หาสายต่อหลักดินจากสายเมน หรือสายดินบริภัณฑ์จากพิกัดเบรกเกอร์","4-1,4-2","สายดิน สายเมน ตัวนำประธาน หลักดิน earth ground"],
  ["cable","ขนาดสายไฟฟ้าและพิกัดกระแส","เลือกสายไฟจากโหลด เบรกเกอร์ วิธีติดตั้ง อุณหภูมิ และจำนวนวงจร","5-20,5-21,5-23,5-27,5-29,5-8,5-43,5-44","สายไฟ ขนาดสาย เบรกเกอร์ breaker cable ampacity โหลด กระแส"],
  ["demand","โหลดและดีมานด์แฟกเตอร์","ตารางโหลดแสงสว่าง เต้ารับ และเครื่องใช้ไฟฟ้า","3-1,3-2,3-3,10-2","โหลด ดีมานด์ demand แสงสว่าง เต้ารับ"],
  ["vd","แรงดันตกในวงจร","ตารางแรงดันตกและเกณฑ์แรงดันตกรวม","ฐ.1,ฐ.2,ฐ.3,ฐ.4","แรงดันตก voltage drop vd"],
  ["service","มิเตอร์และตัวนำประธาน","ตารางการเลือกมิเตอร์ตามการไฟฟ้า","3-4,3-5","มิเตอร์ meter เมน mea pea"],
  ["conduit","ขนาดท่อร้อยสาย","พื้นที่หน้าตัดสายรวมเทียบพื้นที่ท่อ","5-3","ท่อร้อยสาย conduit emt imc"],
  ["motor","วงจรมอเตอร์","สายวงจรย่อย สายป้อน และเครื่องป้องกันมอเตอร์","6-1,6-3","มอเตอร์ motor flc"],
  ["transformer","เครื่องป้องกันหม้อแปลง","พิกัดอุปกรณ์ป้องกันกระแสเกินหม้อแปลง","6-5","หม้อแปลง transformer"],
  ["condo","โหลดและมิเตอร์อาคารชุด","โหลดห้องชุด มิเตอร์ และโคอินซิเดนต์แฟกเตอร์","9-1,9-2,9-3,9-4,9-5,9-6","อาคารชุด ห้องชุด condo"]
];
let T = null, query = "", active = null, standardPages = null, visiblePdf = 5;
function renderPdf() {
  const root = $("#pdfResults");
  if (!standardPages) {
    $("#pdfCount").textContent = "ยังไม่มีดัชนี";
    root.innerHTML = '<div class="fulltext-message">ยังโหลดดัชนีข้อความมาตรฐานไม่ได้</div>';
    return;
  }
  $("#pdfCount").textContent = standardPages.length + " หน้า PDF";
  if (!query) {
    root.innerHTML = '<div class="fulltext-message">พิมพ์คำหรือเลขข้อด้านบนเพื่อค้นข้อความจากทุกหน้าในมาตรฐาน</div>';
    return;
  }
  const normalized = query.normalize("NFC").toLowerCase().replace(/ค้นหา|เมื่อทราบ|อยากทราบ|ต้องการทราบ/g, " ").trim();
  const terms = normalized.split(/\s+/).filter(word => word.length > 1);
  if (!terms.length && normalized) terms.push(normalized);
  const hits = standardPages.map(page => {
    const lower = page.text.toLowerCase();
    const matches = terms.filter(term => lower.includes(term));
    const phrase = normalized && lower.includes(normalized);
    return { page, rank: matches.length + (phrase ? 5 : 0), match: matches.sort((a,b) => b.length-a.length)[0] };
  }).filter(hit => hit.rank).sort((a,b) => b.rank-a.rank || a.page.pdfPage-b.page.pdfPage);
  if (!hits.length) {
    root.innerHTML = '<div class="fulltext-message">ไม่พบข้อความที่ตรงกับคำค้นใน PDF ลองใช้คำสั้นลงหรือเลขตาราง</div>';
    return;
  }
  root.innerHTML = hits.slice(0,visiblePdf).map(({page,match}) => {
    const position = page.text.toLowerCase().indexOf(match);
    const start = Math.max(0,position-70), end = Math.min(page.text.length,position+match.length+145);
    const snippet = (start ? "…" : "") + page.text.slice(start,position);
    const tail = page.text.slice(position+match.length,end) + (end < page.text.length ? "…" : "");
    return '<article class="fulltext-card"><h3>หน้า PDF ' + page.pdfPage + '</h3><p>' + escapeHtml(snippet) + '<mark>' + escapeHtml(page.text.slice(position,position+match.length)) + '</mark>' + escapeHtml(tail) + '</p><details><summary>อ่านข้อความทั้งหน้านี้</summary><p class="page-text">' + escapeHtml(page.text) + '</p></details></article>';
  }).join("") + (hits.length > visiblePdf ? '<button class="fulltext-more" type="button" id="morePdf">แสดงผลเพิ่มเติม (' + (hits.length-visiblePdf) + ' หน้า)</button>' : "");
}
function score(t) {
  if (!query) return 1;
  const hay = t.slice(1).join(" ").toLowerCase();
  const q = query.toLowerCase();
  if (hay.includes(q)) return 10;
  const words = q.split(/\s+/).filter(Boolean);
  const direct = words.reduce((n,w) => n + (hay.includes(w) ? 1 : 0), 0);
  const fragments = t[4].toLowerCase().split(/\s+/).filter(w => w.length >= 4);
  return direct + fragments.reduce((n,w) => n + (q.includes(w) ? 1 : 0), 0);
}
function available(ref) { return Object.values(T || {}).some(g => g && typeof g === "object" && Object.hasOwn(g,ref)); }
function columns(form) {
  const table = T?.ampacity?.[form.elements.table.value];
  form.elements.column.innerHTML = (table?.columns || []).map((c,i) => '<option value="' + i + '"' + (i === 6 ? ' selected' : '') + '>' + escapeHtml(c.label) + '</option>').join("");
}
function form(id) {
  if (!T) return '<p class="inline-error">ยังไม่มีข้อมูลตาราง กรุณาตรวจสอบ data/tables.json</p>';
  if (id === "ground") return '<form id="groundForm" class="answer-form"><h4>ทราบข้อมูลอะไรอยู่?</h4><div class="guide-grid"><label>สายเมน / ตัวนำประธาน (ตร.มม.)<input name="main" type="number" min="0.1" step="any" inputmode="decimal" placeholder="เช่น 70"></label><label>เบรกเกอร์ / OCPD (A)<input name="breaker" type="number" min="0.1" step="any" inputmode="decimal" placeholder="เช่น 63"></label><label>ความยาววงจร (m) — ไม่บังคับ<input name="length" type="number" min="0" step="any" inputmode="decimal" placeholder="เช่น 20"></label></div><p class="form-help">กรอกสายเมนเพื่อหาสายต่อหลักดิน หรือกรอกเบรกเกอร์เพื่อหาสายดินบริภัณฑ์</p><button class="btn" type="submit">ค้นขนาดสายดิน →</button><div class="answer-output" role="status"></div></form>';
  const options = Object.entries(T.ampacity || {}).map(([k,t]) => '<option value="' + escapeHtml(k) + '">' + escapeHtml(k + " — " + t.title) + '</option>').join("");
  return '<form id="cableForm" class="answer-form"><h4>ระบุข้อมูลเพื่อเลือกสายไฟ</h4><div class="guide-grid"><label>โหลดที่ทราบ<input name="load" type="number" min="0.1" step="any" inputmode="decimal" placeholder="เช่น 38"></label><label>หน่วยโหลด<select name="unit"><option value="A">แอมแปร์ (A)</option><option value="kW">กิโลวัตต์ (kW)</option><option value="kVA">กิโลโวลต์แอมแปร์ (kVA)</option></select></label><label>เบรกเกอร์ / OCPD (A)<input name="breaker" type="number" min="0.1" step="any" inputmode="decimal" placeholder="เช่น 40"></label><label>ระบบไฟ<select name="phase"><option value="3">3 เฟส · 400 V</option><option value="1">1 เฟส · 230 V</option></select></label><label>Power factor (สำหรับ kW)<input name="pf" type="number" min="0.01" max="1" step="any" inputmode="decimal" value="0.85"></label><label>วิธีติดตั้ง / ชนิดสาย<select name="table">' + options + '</select></label><label>รูปแบบตัวนำ<select name="column"></select></label><label>อุณหภูมิโดยรอบ (°C)<input name="ambient" type="number" step="any" inputmode="decimal" value="40"></label><label>จำนวนวงจรในช่องเดินสาย<input name="circuits" type="number" min="1" step="1" inputmode="numeric" value="1"></label></div><p class="form-help">กรอกโหลดหรือเบรกเกอร์อย่างน้อยหนึ่งค่า และเลือกวิธีติดตั้งให้ตรงหน้างาน</p><button class="btn" type="submit">ค้นขนาดสายไฟ →</button><div class="answer-output" role="status"></div></form>';
}
function render() {
  const rows = topics.map((t,i) => ({t,i,s:score(t)})).filter(x => x.s).sort((a,b) => b.s-a.s || a.i-b.i);
  $("#resultsTitle").textContent = query ? 'ผลค้นหา “' + query + '”' : 'หัวข้อที่ค้นหาบ่อย';
  $("#resultCount").textContent = rows.length + " หัวข้อ";
  $("#results").innerHTML = rows.length ? rows.map(({t,i}) => {
    const refs = t[3].split(",").map(ref => '<span class="' + (available(ref) ? '' : 'not-loaded') + '">ตาราง ' + escapeHtml(ref) + '</span>').join("");
    const action = ["ground","cable"].includes(t[0]) ? '<button type="button" class="topic-action" data-open="' + t[0] + '" aria-expanded="' + (active === t[0]) + '">' + (active === t[0] ? "ซ่อนข้อมูล" : "ดูคำตอบ") + ' →</button>' : "";
    return '<article class="topic-card"><div class="topic-icon">' + String(i+1).padStart(2,"0") + '</div><div class="topic-body"><div class="topic-head"><div><span class="section-eyebrow">STANDARD REFERENCE</span><h3>' + escapeHtml(t[1]) + '</h3></div>' + action + '</div><p>' + escapeHtml(t[2]) + '</p><div class="ref-chips">' + refs + '</div>' + (active === t[0] ? form(t[0]) : '') + '</div></article>';
  }).join("") : '<div class="empty-state"><strong>ไม่พบหัวข้อที่ตรงกับคำค้น</strong><p>ลองค้น “สายดิน”, “ขนาดสายไฟ”, “มิเตอร์” หรือเลขตาราง เช่น “4-1”</p></div>';
  if (active === "cable" && $("#cableForm")) columns($("#cableForm"));
  renderPdf();
}
function positive(value,label) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new Error("กรุณาระบุ" + label + "เป็นค่ามากกว่า 0");
  return n;
}
function answer(title,steps,ref,note) {
  return '<div class="answer-card"><span class="section-eyebrow">คำตอบจากข้อมูลตาราง</span><h4>' + escapeHtml(title) + '</h4><ol>' + steps.map(s => '<li>' + escapeHtml(s) + '</li>').join("") + '</ol><p class="answer-ref">อ้างอิง: วสท. 022001-22 · ' + escapeHtml(ref) + '</p>' + (note ? '<p class="answer-note">' + escapeHtml(note) + '</p>' : '') + '</div>';
}
function groundingResult(f) {
  const d = new FormData(f), main = d.get("main"), breaker = d.get("breaker");
  if (!main && !breaker) throw new Error("กรุณากรอกขนาดสายเมนหรือพิกัดเบรกเกอร์");
  const length = d.get("length") ? Number(d.get("length")) : 0;
  if (!Number.isFinite(length) || length < 0) throw new Error("ความยาววงจรต้องไม่ติดลบ");
  let html = "";
  if (main) { const r = groundingElectrodeConductor(T,positive(main,"ขนาดสายเมน")); if (r.sizeMm2 == null) throw new Error("สายเมนอยู่นอกช่วงตาราง 4-1"); html += answer("สายต่อหลักดิน ≥ " + r.sizeMm2 + " ตร.มม.",r.steps,r.ref); }
  if (breaker) { const r = equipmentGroundingConductor(T,positive(breaker,"พิกัดเบรกเกอร์"),length); if (r.sizeMm2 == null) throw new Error("เบรกเกอร์อยู่นอกช่วงตาราง 4-2"); html += answer("สายดินบริภัณฑ์ ≥ " + r.sizeMm2 + " ตร.มม.",r.steps,r.ref,r.warn); }
  return html;
}
function cableResult(f) {
  const d = new FormData(f), load = d.get("load"), breaker = d.get("breaker");
  if (!load && !breaker) throw new Error("กรุณากรอกโหลดหรือพิกัดเบรกเกอร์");
  const phase = Number(d.get("phase")), voltage = phase === 3 ? 400 : 230;
  const unit = d.get("unit"), pf = unit === "kW" ? positive(d.get("pf"),"Power factor") : 1;
  if (pf > 1) throw new Error("Power factor ต้องไม่เกิน 1");
  const raw = load ? positive(load,"โหลด") : positive(breaker,"พิกัดเบรกเกอร์");
  const designA = load ? unit === "A" ? raw : current(raw*1000/(unit === "kW" ? pf : 1),voltage,phase) : raw;
  const ocpdA = breaker ? positive(breaker,"พิกัดเบรกเกอร์") : undefined;
  if (ocpdA && ocpdA < designA) throw new Error("เบรกเกอร์ " + ocpdA + " A ต่ำกว่ากระแสโหลด " + designA.toFixed(2) + " A");
  const tableId = d.get("table"), table = T.ampacity?.[tableId], column = Number(d.get("column"));
  if (!table?.columns?.[column]) throw new Error("กรุณาเลือกวิธีติดตั้งและรูปแบบตัวนำ");
  const ambientC = Number(d.get("ambient")), circuits = positive(d.get("circuits"),"จำนวนวงจร");
  if (!Number.isFinite(ambientC) || !Number.isInteger(circuits)) throw new Error("อุณหภูมิหรือจำนวนวงจรไม่ถูกต้อง");
  const r = sizeCable(T,{tableId,column,designA,ocpdA,ambientC,circuits});
  const title = r.size ? "สายทองแดงอย่างน้อย " + r.size + " ตร.มม. · เบรกเกอร์ " + r.ocpd + " A" : "ไม่พบขนาดสายที่รองรับในตาราง";
  const note = "เงื่อนไข: " + table.title + "; " + table.columns[column].label + "; " + phase + " เฟส " + voltage + " V; " + ambientC + "°C; " + circuits + " วงจร · ยังไม่ได้ตรวจแรงดันตก ความยาวสาย และเงื่อนไขติดตั้งอื่น";
  return answer(title,r.steps,r.ref + ", ตาราง 5-8, 5-43/5-44",note);
}
$("#searchForm").addEventListener("submit",e => { e.preventDefault(); query = $("#searchInput").value.trim(); active = null; visiblePdf = 5; render(); });
document.querySelectorAll("[data-query]").forEach(b => b.addEventListener("click",() => { query = b.dataset.query; $("#searchInput").value = query; active = query === "ขนาดสายดิน" ? "ground" : query === "ขนาดสายไฟ" ? "cable" : null; visiblePdf = 5; render(); }));
$("#pdfResults").addEventListener("click",e => { if (e.target.id === "morePdf") { visiblePdf += 5; renderPdf(); } });
$("#results").addEventListener("click",e => { const b = e.target.closest("[data-open]"); if (!b) return; active = active === b.dataset.open ? null : b.dataset.open; render(); });
$("#results").addEventListener("change",e => { if (e.target.name === "table") columns(e.target.form); });
$("#results").addEventListener("submit",e => { e.preventDefault(); const output = e.target.querySelector(".answer-output"); try { output.innerHTML = e.target.id === "groundForm" ? groundingResult(e.target) : cableResult(e.target); } catch (error) { output.innerHTML = '<p class="inline-error">' + escapeHtml(error.message) + '</p>'; } });
const [loaded, book] = await Promise.all([loadTables(), fetch("data/standard-pages.json").then(r => r.ok ? r.json() : null).catch(() => null)]);
T = loaded.T;
standardPages = book?.pages || null;
$("#dataStatus").textContent = standardPages && T ? "มาตรฐาน " + standardPages.length + " หน้า พร้อมใช้งาน" : "ข้อมูลมาตรฐานบางส่วนไม่พร้อม";
$("#dataStatus").classList.add(standardPages && T ? "ok" : "bad");
render();
