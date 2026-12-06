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
const chapters = [
  [1,"ส่วนนำ","ส่วนนำและสารบัญ"],[37,"1","บทที่ 1 นิยามและข้อกำหนดทั่วไป"],[65,"2","บทที่ 2 มาตรฐานสายไฟฟ้าและบริภัณฑ์ไฟฟ้า"],
  [73,"3","บทที่ 3 ตัวนำประธาน สายป้อน วงจรย่อย"],[87,"4","บทที่ 4 การต่อลงดิน"],[103,"5","บทที่ 5 ข้อกำหนดการเดินสายและวัสดุ"],
  [171,"6","บทที่ 6 บริภัณฑ์ไฟฟ้า"],[199,"7","บทที่ 7 บริเวณอันตราย"],[225,"8","บทที่ 8 สถานที่เฉพาะ"],
  [237,"9","บทที่ 9 อาคารชุด อาคารสูง อาคารขนาดใหญ่พิเศษ"],[249,"10","บทที่ 10 บริภัณฑ์เฉพาะงาน"],[275,"11","บทที่ 11 (ว่าง)"],
  [277,"12","บทที่ 12 วงจรไฟฟ้าช่วยชีวิต"],[283,"13","บทที่ 13 อาคารใต้ผิวดิน"],[287,"14","บทที่ 14 การติดตั้งไฟฟ้าชั่วคราว"],
  [291,"ผนวก","ภาคผนวก"]
];
const chapterOf = n => { let c = 0; chapters.forEach((ch,i) => { if (n >= ch[0]) c = i; }); return c; };
let T = null, query = "", active = null, standardPages = null, visiblePdf = 5, chapterFilter = null, hitsAll = [];
function buildSpine() {
  const total = standardPages.length;
  $("#spine").innerHTML = chapters.map((ch,i) => {
    const end = (chapters[i+1]?.[0] ?? total+1) - 1, count = end - ch[0] + 1;
    let bars = "";
    for (let p = ch[0]; p <= end; p++) bars += '<i data-p="' + p + '" style="--d:' + Math.round(p*1.6) + 'ms"></i>';
    return '<button type="button" class="seg" data-ch="' + i + '" style="flex-grow:' + count + '" aria-pressed="false" disabled aria-label="' + escapeHtml(ch[2] + ", หน้า " + ch[0] + "–" + end) + '"><span class="bars">' + bars + '</span><span class="seg-label">' + ch[1] + '</span></button>';
  }).join("");
}
function paintSpine() {
  const max = Math.max(1,...hitsAll.map(h => h.rank));
  const rank = new Map(hitsAll.map(h => [h.page.pdfPage,h.rank]));
  const perChapter = new Map();
  hitsAll.forEach(h => { const c = chapterOf(h.page.pdfPage); perChapter.set(c,(perChapter.get(c) || 0) + 1); });
  document.querySelectorAll("#spine i").forEach(bar => {
    const r = rank.get(Number(bar.dataset.p));
    bar.classList.toggle("hit",!!r);
    bar.style.setProperty("--h",r ? (0.45 + 0.55*r/max).toFixed(2) : "");
  });
  document.querySelectorAll("#spine .seg").forEach(seg => {
    const i = Number(seg.dataset.ch), n = perChapter.get(i) || 0;
    seg.disabled = !n;
    seg.setAttribute("aria-pressed",String(chapterFilter === i));
    seg.title = chapters[i][2] + (n ? ", พบ " + n + " หน้า" : "");
  });
  $("#spine").classList.toggle("searched",!!query);
  $("#spine").classList.toggle("filtered",chapterFilter !== null);
  const cap = $("#spineCaption");
  if (!query) return;
  if (!hitsAll.length) { cap.textContent = "ไม่พบคำนี้ในหน้าใดของมาตรฐาน"; return; }
  const top = [...perChapter.entries()].sort((a,b) => b[1]-a[1])[0];
  cap.textContent = chapterFilter !== null
    ? "แสดงเฉพาะ " + chapters[chapterFilter][2] + " (" + (perChapter.get(chapterFilter) || 0) + " หน้า) กดบทเดิมอีกครั้งเพื่อดูทุกบท"
    : "พบใน " + hitsAll.length + " หน้า มากที่สุดใน" + chapters[top[0]][2] + " (" + top[1] + " หน้า) กดที่บทเพื่อดูเฉพาะบทนั้น";
}
function renderPdf() {
  const root = $("#pdfResults");
  if (!standardPages) {
    $("#pdfCount").textContent = "ยังไม่มีดัชนี";
    root.innerHTML = '<div class="message">โหลดดัชนีข้อความมาตรฐานไม่ได้ ตรวจว่ามีไฟล์ data/standard-pages.json</div>';
    return;
  }
  if (!query) {
    hitsAll = []; paintSpine();
    $("#pdfCount").textContent = standardPages.length + " หน้า";
    root.innerHTML = '<div class="message">พิมพ์คำ เลขข้อ หรือเลขตารางในช่องค้นหา ผลจะแสดงที่นี่พร้อมเลขหน้า</div>';
    return;
  }
  const normalized = query.normalize("NFC").toLowerCase().replace(/ค้นหา|เมื่อทราบ|อยากทราบ|ต้องการทราบ/g, " ").trim();
  const terms = normalized.split(/\s+/).filter(word => word.length > 1);
  if (!terms.length && normalized) terms.push(normalized);
  hitsAll = standardPages.map(page => {
    const lower = page.text.toLowerCase();
    const matches = terms.filter(term => lower.includes(term));
    const phrase = normalized && lower.includes(normalized);
    return { page, rank: matches.length + (phrase ? 5 : 0), match: matches.sort((a,b) => b.length-a.length)[0] };
  }).filter(hit => hit.rank).sort((a,b) => b.rank-a.rank || a.page.pdfPage-b.page.pdfPage);
  if (chapterFilter !== null && !hitsAll.some(h => chapterOf(h.page.pdfPage) === chapterFilter)) chapterFilter = null;
  paintSpine();
  const hits = chapterFilter === null ? hitsAll : hitsAll.filter(h => chapterOf(h.page.pdfPage) === chapterFilter);
  $("#pdfCount").textContent = hits.length + " หน้า";
  if (!hits.length) {
    root.innerHTML = '<div class="message">ไม่พบข้อความนี้ในมาตรฐาน ลองใช้คำที่สั้นลง หรือค้นด้วยเลขตาราง เช่น 4-1</div>';
    return;
  }
  root.innerHTML = '<ol class="page-list">' + hits.slice(0,visiblePdf).map(({page,match}) => {
    const position = page.text.toLowerCase().indexOf(match);
    const start = Math.max(0,position-70), end = Math.min(page.text.length,position+match.length+145);
    const snippet = (start ? "…" : "") + page.text.slice(start,position);
    const tail = page.text.slice(position+match.length,end) + (end < page.text.length ? "…" : "");
    return '<li class="page-hit"><p class="folio"><span>หน้า</span>' + page.pdfPage + '</p><div class="page-body"><h3>' + escapeHtml(chapters[chapterOf(page.pdfPage)][2]) + '</h3><p>' + escapeHtml(snippet) + '<mark>' + escapeHtml(page.text.slice(position,position+match.length)) + '</mark>' + escapeHtml(tail) + '</p><details><summary>อ่านข้อความทั้งหน้า</summary><p class="page-text">' + escapeHtml(page.text) + '</p></details></div></li>';
  }).join("") + '</ol>' + (hits.length > visiblePdf ? '<button class="more" type="button" id="morePdf">แสดงอีก ' + Math.min(5,hits.length-visiblePdf) + ' หน้า (เหลือ ' + (hits.length-visiblePdf) + ')</button>' : "");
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
  if (id === "ground") return '<form id="groundForm" class="answer-form"><h4>ทราบข้อมูลอะไรอยู่?</h4><div class="guide-grid"><label>สายเมน / ตัวนำประธาน (ตร.มม.)<input name="main" type="number" min="0.1" step="any" inputmode="decimal" placeholder="เช่น 70"></label><label>เบรกเกอร์ / OCPD (A)<input name="breaker" type="number" min="0.1" step="any" inputmode="decimal" placeholder="เช่น 63"></label><label>ความยาววงจร (m) ถ้ามี<input name="length" type="number" min="0" step="any" inputmode="decimal" placeholder="เช่น 20"></label></div><p class="form-help">กรอกสายเมนเพื่อหาสายต่อหลักดิน หรือกรอกเบรกเกอร์เพื่อหาสายดินบริภัณฑ์</p><button class="btn" type="submit">ค้นขนาดสายดิน</button><div class="answer-output" role="status"></div></form>';
  const options = Object.entries(T.ampacity || {}).map(([k,t]) => '<option value="' + escapeHtml(k) + '">' + escapeHtml(k + ": " + t.title) + '</option>').join("");
  return '<form id="cableForm" class="answer-form"><h4>ระบุข้อมูลเพื่อเลือกสายไฟ</h4><div class="guide-grid"><label>โหลดที่ทราบ<input name="load" type="number" min="0.1" step="any" inputmode="decimal" placeholder="เช่น 38"></label><label>หน่วยโหลด<select name="unit"><option value="A">แอมแปร์ (A)</option><option value="kW">กิโลวัตต์ (kW)</option><option value="kVA">กิโลโวลต์แอมแปร์ (kVA)</option></select></label><label>เบรกเกอร์ / OCPD (A)<input name="breaker" type="number" min="0.1" step="any" inputmode="decimal" placeholder="เช่น 40"></label><label>ระบบไฟ<select name="phase"><option value="3">3 เฟส 400 V</option><option value="1">1 เฟส 230 V</option></select></label><label>Power factor (สำหรับ kW)<input name="pf" type="number" min="0.01" max="1" step="any" inputmode="decimal" value="0.85"></label><label>วิธีติดตั้ง / ชนิดสาย<select name="table">' + options + '</select></label><label>รูปแบบตัวนำ<select name="column"></select></label><label>อุณหภูมิโดยรอบ (°C)<input name="ambient" type="number" step="any" inputmode="decimal" value="40"></label><label>จำนวนวงจรในช่องเดินสาย<input name="circuits" type="number" min="1" step="1" inputmode="numeric" value="1"></label></div><p class="form-help">กรอกโหลดหรือเบรกเกอร์อย่างน้อยหนึ่งค่า และเลือกวิธีติดตั้งให้ตรงหน้างาน</p><button class="btn" type="submit">ค้นขนาดสายไฟ</button><div class="answer-output" role="status"></div></form>';
}
function render() {
  const rows = topics.map((t,i) => ({t,i,s:score(t)})).filter(x => x.s).sort((a,b) => b.s-a.s || a.i-b.i);
  $("#resultsTitle").textContent = query ? 'ผลค้นหา “' + query + '”' : 'หัวข้อและเครื่องมือ';
  $("#resultCount").textContent = rows.length + " หัวข้อ";
  $("#results").innerHTML = rows.length ? rows.map(({t,i}) => {
    const refs = t[3].split(",").map(ref => '<span class="' + (available(ref) ? '' : 'not-loaded') + '">ตาราง ' + escapeHtml(ref) + '</span>').join("");
    const action = ["ground","cable"].includes(t[0]) ? '<button type="button" class="topic-action" data-open="' + t[0] + '" aria-expanded="' + (active === t[0]) + '">' + (active === t[0] ? "ซ่อนแบบฟอร์ม" : "เปิดเครื่องมือ") + '</button>' : "";
    return '<article class="topic' + (action ? ' has-tool' : '') + (active === t[0] ? ' open' : '') + '"><div class="topic-head"><h3>' + escapeHtml(t[1]) + '</h3>' + action + '</div><p>' + escapeHtml(t[2]) + '</p><p class="refs">' + refs + '</p>' + (active === t[0] ? form(t[0]) : '') + '</article>';
  }).join("") : '<div class="message"><strong>ไม่มีหัวข้อเครื่องมือที่ตรงกับคำนี้</strong><p>ลองค้น “สายดิน”, “ขนาดสายไฟ”, “มิเตอร์” หรือเลขตาราง เช่น “4-1”</p></div>';
  if (active === "cable" && $("#cableForm")) columns($("#cableForm"));
  renderPdf();
}
function positive(value,label) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new Error("กรุณาระบุ" + label + "เป็นค่ามากกว่า 0");
  return n;
}
function answer(title,steps,ref,note) {
  return '<div class="answer-card"><h4>' + escapeHtml(title) + '</h4><ol>' + steps.map(s => '<li>' + escapeHtml(s) + '</li>').join("") + '</ol><p class="answer-ref">อ้างอิง วสท. 022001-22, ' + escapeHtml(ref) + '</p>' + (note ? '<p class="answer-note">' + escapeHtml(note) + '</p>' : '') + '</div>';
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
  const title = r.size ? "สายทองแดงอย่างน้อย " + r.size + " ตร.มม. ใช้เบรกเกอร์ " + r.ocpd + " A" : "ไม่พบขนาดสายที่รองรับในตาราง";
  const note = "เงื่อนไข: " + table.title + "; " + table.columns[column].label + "; " + phase + " เฟส " + voltage + " V; " + ambientC + "°C; " + circuits + " วงจร ยังไม่ได้ตรวจแรงดันตก ความยาวสาย และเงื่อนไขติดตั้งอื่น";
  return answer(title,r.steps,r.ref + ", ตาราง 5-8, 5-43/5-44",note);
}
$("#searchForm").addEventListener("submit",e => { e.preventDefault(); query = $("#searchInput").value.trim(); active = null; visiblePdf = 5; chapterFilter = null; render(); });
$("#spine").addEventListener("click",e => { const seg = e.target.closest(".seg"); if (!seg || seg.disabled) return; const i = Number(seg.dataset.ch); chapterFilter = chapterFilter === i ? null : i; visiblePdf = 5; renderPdf(); });
document.querySelectorAll("[data-query]").forEach(b => b.addEventListener("click",() => { query = b.dataset.query; $("#searchInput").value = query; active = query === "ขนาดสายดิน" ? "ground" : query === "ขนาดสายไฟ" ? "cable" : null; visiblePdf = 5; chapterFilter = null; render(); }));
$("#pdfResults").addEventListener("click",e => { if (e.target.id === "morePdf") { visiblePdf += 5; renderPdf(); } });
$("#results").addEventListener("click",e => { const b = e.target.closest("[data-open]"); if (!b) return; active = active === b.dataset.open ? null : b.dataset.open; render(); });
$("#results").addEventListener("change",e => { if (e.target.name === "table") columns(e.target.form); });
$("#results").addEventListener("submit",e => { e.preventDefault(); const output = e.target.querySelector(".answer-output"); try { output.innerHTML = e.target.id === "groundForm" ? groundingResult(e.target) : cableResult(e.target); } catch (error) { output.innerHTML = '<p class="inline-error">' + escapeHtml(error.message) + '</p>'; } });
const [loaded, book] = await Promise.all([loadTables(), fetch("data/standard-pages.json").then(r => r.ok ? r.json() : null).catch(() => null)]);
T = loaded.T;
standardPages = book?.pages || null;
if (standardPages) buildSpine();
$("#dataStatus").textContent = standardPages && T ? "พร้อมค้น " + standardPages.length + " หน้า" : "ข้อมูลบางส่วนโหลดไม่ได้";
$("#dataStatus").classList.add(standardPages && T ? "ok" : "bad");
render();
