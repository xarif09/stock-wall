"use strict";
/* พอร์ตที่ผู้ใช้คัดลอกมาจาก Streaming: ดูสถานะอย่างเดียว ไม่ได้เชื่อมต่อกับโบรกเกอร์และส่งคำสั่งซื้อขายไม่ได้
   เก็บใน state.port = { at, items: [{ s: "SET:PTT", q: จำนวน, c: ต้นทุนเฉลี่ย, m: ราคาตลาดตอนนำเข้า }], added: [ตัวที่การนำเข้าเพิ่มลงกระดาน] } */
const portItems = () => state.port && Array.isArray(state.port.items) ? state.port.items : [];
const portOf = sym => portItems().find(x => x.s === sym);
const portPx = {};   // ราคาล่าสุดจากกราฟที่โหลดแล้ว

/* ---------- อ่านข้อความที่วาง ---------- */
const PORT_SKIP = new Set(["TOTAL", "SUM", "SET", "SET50", "SET100", "MAI", "CASH", "NAV", "THB", "PORT", "PORTFOLIO", "SYMBOL", "VOLUME", "VOL", "AVG", "COST", "MARKET", "PRICE", "AMOUNT", "VALUE", "PL", "UPL", "RPL", "NVDR"]);
function portNum(t) {
  if (!/^[(+\-−]?\d[\d,]*(\.\d+)?\)?%?$|^[+\-−]?\.\d+%?$/.test(t)) return null;
  const v = +t.replace(/[^\d.]/g, ""); return { v: /^[(\-−]/.test(t) ? -v : v, pct: t.endsWith("%") };
}
// ชื่อที่อ่านจากรูปเพี้ยนไปหนึ่งแบบที่พบบ่อย (O/0, I/1, S/5, B/8) ให้เทียบกับชื่อหุ้นจริงในตลาด
const portLook = t => t.replace(/[0QD]/g, "O").replace(/[1L|]/g, "I").replace(/5/g, "S").replace(/8/g, "B");
function portFix(t) { if (THAI.has(t) || t.length < 2) return t; const k = portLook(t), hit = [...THAI].filter(x => x.length === t.length && portLook(x) === k); return hit.length === 1 ? hit[0] : t; }
function portParse(text, img) {
  const rows = []; let cur = null;
  for (const line of String(text).split(/\n/)) {
    const tk = line.trim().split(/[\s|]+/).filter(Boolean);
    tk.forEach((t, i) => {
      const n = portNum(t); if (n) { if (cur) cur.n.push(n); return; }
      const raw0 = (i === 0 ? t.toUpperCase() : t).replace(/^SET:/, "").replace(/\.BK$/, "").replace(/-[RF]$/, ""), fix = img && i === 0 ? portFix(raw0) : raw0, raw = fix, next = tk[i + 1];
      if (!/^[A-Z0-9][A-Z0-9&.\-]*$/.test(raw) || !/[A-Z]/.test(raw)) { if (/^(total|sum|รวม)/i.test(t)) cur = null; return; }
      if (PORT_SKIP.has(raw)) { cur = null; return; }
      const known = THAI.has(raw), alone = tk.length === 1;
      if (known && (t === raw0 || i === 0) || (i === 0 && !known && t === raw0 && (alone || next && portNum(next)))) rows.push(cur = { s: raw, t, n: [], known });
    });
  }
  const out = [], seen = new Set(), got = rows.filter(r => r.known || r.n.length).map(r => ({ r, x: { s: "SET:" + r.s, known: r.known, ...portSolve(r.n.filter(k => !k.pct).map(k => k.v)) } }));
  // คัดลอกมาทั้งหน้า: มีแถวที่ยอดเงินตรงกันพอดี (คือตารางพอร์ต) ก็ใช้เฉพาะแถวพวกนั้น ไม่เอารายการราคาส่วนอื่นของจอ
  const strict = got.some(g => g.x.sure), skip = [];
  for (const { r, x } of got) {
    if (img) {   // จากรูป: เชื่อเองเฉพาะแถวที่ยอดเงินตรงกัน แถวอื่นให้ผู้ใช้ตรวจ และแถวที่ซ้ำจากรูปที่เลื่อนต่อกันนับครั้งเดียว
      if (!x.sure && r.n.length < (strict ? 3 : 2)) { if (r.known) skip.push(r.s); continue; } x.ok = !!x.sure;
      const dup = out.find(o => o.t === r.t); if (dup) { if (x.sure && !dup.sure) Object.assign(dup, x); continue; }
      x.t = r.t;
    }
    if (!img && strict && !x.sure) { skip.push(r.s); continue; }
    const id = [r.t, x.q, x.c].join(); if (x.q && seen.has(id)) continue; seen.add(id);   // แถวเดิมแสดงซ้ำบนจอ
    const old = out.find(o => o.s === x.s);
    if (!old) out.push(x);
    else if (x.q) { old.c = old.q ? (old.c * old.q + x.c * x.q) / (old.q + x.q) : x.c; old.q += x.q; old.ok = old.ok && x.ok; }   // PTT กับ PTT-R รวมกัน
  }
  out.skip = [...new Set(skip)].filter(n => !out.some(o => o.s === "SET:" + n)); out.strict = strict; return out;
}
// หาว่าตัวเลขไหนคือจำนวนและต้นทุน โดยเช็กว่า จำนวน × ราคา ตรงกับยอดเงินในแถวเดียวกัน จึงไม่ขึ้นกับลำดับคอลัมน์
function portSolve(n) {
  if (!n.length) return { q: 0, c: 0, ok: true };
  const near = (a, b, tol) => Math.abs(a - b) <= Math.max(tol, Math.abs(b) * 0.002);
  if (n.length > 3) for (let i = 0; i < n.length; i++) {
    const q = n[i]; if (!(q > 0) || q % 1) continue; const px = [];
    for (let j = 0; j < n.length; j++) if (j !== i && n[j] > 0) for (let k = 0; k < n.length; k++) if (k !== i && k !== j && !px.some(p => p.j === j || p.k === k) && near(q * n[j], n[k], 1)) px.push({ j, k, p: n[j] });
    if (px.length > 1) { let [a, b] = [px[0].p, px[1].p]; const has = v => n.some(z => Math.abs(z) > 1 && near(v, z, 1)); if (has(q * (a - b)) && !has(q * (b - a))) [a, b] = [b, a]; return { q, c: a, m: b, ok: true, sure: true }; }
    if (px.length === 1) { const { j, k, p } = px[0]; for (let c = 0; c < n.length; c++) if (![i, j, k].includes(c) && n[c] > 0 && n.some((z, zi) => ![i, j, k, c].includes(zi) && Math.abs(z) > 1 && near(q * (p - n[c]), z, 1))) return { q, c: n[c], m: p, ok: true, sure: true }; }
  }
  return { q: n[0] > 0 ? Math.round(n[0]) : 0, c: n[1] > 0 ? n[1] : 0, m: n.length === 3 ? n[2] : undefined, ok: n.length === 2 || n.length === 3 };
}

/* ---------- คำนวณสถานะ ---------- */
function portPrice(x) { const m = scan.m[resolve(x.s).code]; return portPx[x.s] || (m && m[0] > 0 ? m[0] : 0) || x.m || 0; }
function portStat(x) { const p = portPrice(x), cost = x.q * x.c; return { p, cost, val: x.q * p, pl: p && x.c ? x.q * p - cost : null, pc: p && x.c ? (p / x.c - 1) * 100 : null }; }
const portMoney = v => (v > 0 ? "+" : "") + fmt(v, 0), portCls = v => v > 0 ? "up" : v < 0 ? "down" : "";
function portTotal() {
  let cost = 0, val = 0, n = 0, miss = 0; for (const x of portItems()) { if (!x.q) continue; const s = portStat(x); if (s.pl == null) { miss++; continue; } n++; cost += s.cost; val += s.val; }
  return { cost, val, n, miss, pl: val - cost, pc: cost ? (val / cost - 1) * 100 : 0 };
}
const portWhen = () => new Date(state.port.at).toLocaleString("th-TH-u-ca-gregory", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
function portBar() {   // แถบเหนือกระดานของฉัน
  const el = $("portbar"), on = state.view.t === "board"; el.hidden = !on; if (!on) return;
  const has = portItems().length, t = has && portTotal();
  $("port-sum").innerHTML = !has ? "ยังไม่ได้นำเข้าพอร์ตจาก Streaming" : "<b>พอร์ต " + has + " ตัว</b>" + (t.n ? "<span>มูลค่า <b>" + fmt(t.val, 0) + '</b> บาท</span><span>กำไร/ขาดทุน <b class="' + portCls(t.pl) + '">' + portMoney(t.pl) + " (" + pct(t.pc) + ")</b></span>" : "") + (t.miss ? "<span>ยังไม่มีราคาหรือต้นทุน " + t.miss + " ตัว</span>" : "") + "<span>นำเข้า " + portWhen() + "</span>";
  $("port-import").textContent = has ? "อัปเดตจาก Streaming" : "นำเข้าจาก Streaming"; $("port-table").hidden = !has;
}
let portT = null;
function portTick(cell, price) {   // เรียกทุกครั้งที่ราคาในช่องเปลี่ยน
  const sym = curList[cell.idx], x = portOf(sym); if (!x) { if (cell.posEl) { cell.posEl.remove(); cell.posEl = null; } return; }
  portPx[sym] = price; clearTimeout(portT); portT = setTimeout(portBar, 200);
  if (state.view.t !== "board" || !x.q) return;
  if (!cell.posEl) { cell.posEl = document.createElement("div"); cell.posEl.className = "pos"; cell.box.append(cell.posEl); }
  const s = portStat(x); cell.posEl.innerHTML = "ถือ " + fmt(x.q, 0) + (x.c ? " · ทุน " + fmt(x.c, 2) + ' · <b class="' + portCls(s.pl) + '">' + pct(s.pc) + " (" + portMoney(s.pl) + ")</b>" : "");
}
function portLine(cell) { const x = portOf(symOf(cell)); if (x && x.q && x.c) cell.s.main.createPriceLine({ price: x.c, color: css("--accent"), lineWidth: 1, lineStyle: 1, axisLabelVisible: true, title: "ทุน" }); }

/* ---------- หน้าต่างนำเข้า ---------- */
let portDraft = [], portImg = false, portBusy = false;
function portOpen() { $("port-text").value = ""; portImg = false; portDraft = portItems().map(x => ({ ...x, ok: true, known: true })); portDrawDraft(); $("dlg-port").showModal(); portClip(false); }
// กดปุ่มแล้วอ่านสิ่งที่คัดลอกไว้ให้เลย ใช้เฉพาะเมื่อเป็นตารางพอร์ตจริง ข้อความอื่นไม่แตะต้อง
async function portClip(tell) {
  let t = "";
  try {
    for (const it of await navigator.clipboard.read()) {
      const k = it.types.find(x => x.startsWith("image/")); if (k) return portShot(await it.getType(k), !tell);
      if (it.types.includes("text/plain")) t = await (await it.getType("text/plain")).text();
    }
  } catch (e) { if (tell) toast("เบราว์เซอร์ไม่ให้อ่าน กด Ctrl+V ในหน้าต่างนี้แทน"); return; }
  if (!$("dlg-port").open || $("port-text").value.trim()) return;
  const d = portParse(t); if (!d.length || !d.strict) { if (tell) toast("สิ่งที่คัดลอกไว้ไม่มีตารางพอร์ต"); return; }
  $("port-text").value = t; portDraft = d; portDrawDraft();
}
/* ---------- อ่านรูปหน้าจอ : ตัวอ่านตัวอักษร Tesseract ทำงานในเบราว์เซอร์นี้ รูปไม่ถูกส่งไปไหน ---------- */
let ocrOn = null;
function ocrStart() {
  if (!ocrOn) ocrOn = (async () => {
    if (!window.Tesseract) await new Promise((ok, no) => { const e = document.createElement("script"); e.src = "ocr/tesseract.min.js"; e.onload = ok; e.onerror = () => no(new Error("โหลดตัวอ่านรูปไม่ได้")); document.head.append(e); });
    const at = new URL("ocr/", location.href.split("#")[0]).href, w = await Tesseract.createWorker("eng", 1, { workerPath: at + "worker.min.js", corePath: at + "tesseract-core-simd-lstm.wasm.js", langPath: at, workerBlobURL: false });
    await w.setParameters({ tessedit_pageseg_mode: "11", preserve_interword_spaces: "1", user_defined_dpi: "220" }); return w;
  })().catch(e => { ocrOn = null; throw e; });
  return ocrOn;
}
async function ocrPrep(blob) {   // ขยายและแปลงเป็นตัวดำบนพื้นขาว อ่านแม่นขึ้นทั้งธีมมืดและสว่าง รวมตัวเลขสีเขียว/แดง
  const im = await createImageBitmap(blob), k = Math.max(1, Math.min(3, 4800 / im.width, 4800 / im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
  const x = c.getContext("2d", { willReadFrequently: true }); x.imageSmoothingQuality = "high"; x.drawImage(im, 0, 0, c.width, c.height); const d = x.getImageData(0, 0, c.width, c.height), a = d.data, n = a.length / 4;
  let sum = 0; for (let i = 0; i < a.length; i += 4) sum += a[i] + a[i + 1] + a[i + 2]; const dark = sum / n / 3 < 128, g = new Uint8Array(n), h = new Uint32Array(256);
  for (let i = 0; i < n; i++) { const q = i * 4, v = dark ? 255 - Math.max(a[q], a[q + 1], a[q + 2]) : Math.min(a[q], a[q + 1], a[q + 2]); g[i] = v; h[v]++; }
  const at = f => { let s = 0; for (let v = 0; v < 256; v++) { s += h[v]; if (s >= n * f) return v; } return 255; }, lo = at(0.005), hi = Math.max(lo + 30, at(0.5));
  for (let i = 0; i < n; i++) { const v = Math.max(0, Math.min(255, (g[i] - lo) / (hi - lo) * 255)); a[i * 4] = a[i * 4 + 1] = a[i * 4 + 2] = v; a[i * 4 + 3] = 255; }
  x.putImageData(d, 0, 0); return c;
}
function ocrRows(blocks) {   // เรียงคำกลับเป็นแถวตามตำแหน่งบนจอ
  const W = (blocks || []).flatMap(b => b.paragraphs).flatMap(p => p.lines).flatMap(l => l.words).filter(w => w.text.trim()).map(w => ({ t: w.text.trim(), x: w.bbox.x0, y: (w.bbox.y0 + w.bbox.y1) / 2, h: w.bbox.y1 - w.bbox.y0 })).sort((a, b) => a.y - b.y), rows = [];
  const mh = W.map(w => w.h).sort((a, b) => a - b)[W.length >> 1] || 1;
  for (const w of W) { const r = rows[rows.length - 1]; if (r && Math.abs(w.y - r.y) < mh * 0.7) { r.w.push(w); r.y = r.w.reduce((s, q) => s + q.y, 0) / r.w.length; } else rows.push({ y: w.y, w: [w] }); }
  return rows.map(r => r.w.sort((a, b) => a.x - b.x).map(w => w.t.replace(/[—–]/g, "-").replace(/^[|'"‘’“”`~_]+|[|'"‘’“”`~_;:]+$/g, "")).filter(Boolean).join(" ")).join("\n");
}
async function portShot(blob, quiet) {
  if (portBusy) return; portBusy = true; $("port-msg").textContent = "กำลังอ่านรูป… ครั้งแรกใช้เวลานานกว่าปกติ";
  try {
    const w = await ocrStart(), { data } = await w.recognize(await ocrPrep(blob), {}, { blocks: true, text: false }), t = ocrRows(data.blocks), d = portParse(t, true);
    if (!d.length) { portDrawDraft(); $("port-msg").textContent = quiet ? "" : "อ่านไม่พบตารางพอร์ตในรูป ลองถ่ายให้เห็นชื่อหุ้น จำนวน และราคาเฉลี่ยชัดๆ โดยไม่ย่อหน้าจอ"; return; }
    const old = portImg ? $("port-text").value.trimEnd() + "\n" : ""; portImg = true; $("port-text").value = old + t; portDraft = portParse($("port-text").value, true); portDrawDraft();
  } catch (e) { $("port-msg").textContent = "อ่านรูปไม่ได้: " + (e && e.message || e); } finally { portBusy = false; }
}
function portDrawDraft() {
  const box = $("port-prev"), old = portItems(), pasted = !!$("port-text").value.trim(); box.innerHTML = "";
  const gone = old.filter(x => !portDraft.some(d => d.s === x.s)).map(x => x.s.slice(4)), fresh = portDraft.filter(d => !old.some(x => x.s === d.s)).length, bad = portDraft.filter(d => !d.ok).length, unk = portDraft.filter(d => !d.known).map(d => d.s.slice(4));
  $("port-msg").textContent = pasted && !portDraft.length ? "อ่านไม่พบชื่อหุ้นในข้อความที่วาง" : !portDraft.length ? "" : "พบ " + portDraft.length + " ตัว" + (old.length ? " · ใหม่ " + fresh + (gone.length ? " · จะเอาออก: " + gone.join(", ") : "") : "") + (bad ? " · แถวที่มี ⚠ อ่านไม่ชัด ตรวจจำนวนกับทุนก่อน" : "") + (unk.length ? " · ไม่รู้จักชื่อ: " + unk.join(", ") : "") + ((portDraft.skip || []).length ? " · ข้ามเพราะยอดเงินไม่ตรงแบบแถวพอร์ต: " + portDraft.skip.slice(0, 8).join(", ") + (portDraft.skip.length > 8 ? " และอื่นๆ" : "") + " (ถ้าถืออยู่ ให้พิมพ์เพิ่มเอง)" : "");
  $("port-save").disabled = !portDraft.length;
  if (!portDraft.length) return;
  const t = document.createElement("table"); t.className = "scan-table port-table"; t.innerHTML = "<tr><th></th><th>หุ้น</th><th>จำนวนที่ซื้อ</th><th>ราคาที่ซื้อ (เฉลี่ย)</th><th></th></tr>";
  portDraft.forEach(d => {
    const r = t.insertRow(); r.insertCell().textContent = d.ok ? "" : "⚠"; r.insertCell().textContent = d.s.slice(4);
    for (const [k, lab] of [["q", "จำนวนที่ซื้อ "], ["c", "ราคาที่ซื้อ "]]) { const i = document.createElement("input"); i.type = "number"; i.min = 0; i.step = "any"; i.value = d[k] ? +(+d[k]).toFixed(4) : ""; i.setAttribute("aria-label", lab + d.s.slice(4)); i.addEventListener("input", () => { d[k] = Math.max(0, +i.value || 0); }); r.insertCell().append(i); }
    const x = document.createElement("button"); x.type = "button"; x.textContent = "✕"; x.title = "ไม่นำเข้าตัวนี้"; x.addEventListener("click", () => { portDraft = portDraft.filter(q => q !== d); portDrawDraft(); }); r.insertCell().append(x);
  });
  box.append(t);
}
function portSave(items) {
  const had = (state.port && state.port.added) || [], held = items.map(x => x.s), was = state.symbols, rest = was.filter(s => !held.includes(s) && !had.includes(s));   // ตัวที่ขายแล้วออกจากกระดาน เฉพาะตัวที่การนำเข้าเคยเพิ่มให้
  state.symbols = [...held, ...rest];
  state.port = items.length ? { at: Date.now(), items: items.map(({ s, q, c, m }) => ({ s, q, c, ...(m ? { m } : {}) })), added: held.filter(s => had.includes(s) || !was.includes(s)) } : null;
  page = 0; save(); $("dlg-port").close(); render(); renderSide();
}
function portTable() {
  const t = portTotal(), rows = portItems().map(x => ({ x, s: portStat(x) })).sort((a, b) => b.s.val - a.s.val);
  $("scan-title").textContent = "สถานะพอร์ต";
  $("scan-body").innerHTML = '<table class="scan-table port-table"><tr><th></th><th>หุ้น</th><th>จำนวน</th><th>ทุน</th><th>ล่าสุด</th><th>มูลค่า</th><th>กำไร/ขาดทุน</th><th>%</th></tr>' + rows.map(({ x, s }) => '<tr><td></td><td><a href="' + anaHref(x.s) + '">' + esc(x.s.slice(4)) + "</a></td><td>" + (x.q ? fmt(x.q, 0) : "–") + "</td><td>" + (x.c ? fmt(x.c, 2) : "–") + "</td><td>" + (s.p ? fmt(s.p, 2) : "–") + "</td><td>" + (s.p && x.q ? fmt(s.val, 0) : "–") + '</td><td class="' + portCls(s.pl) + '">' + (s.pl == null || !x.q ? "–" : portMoney(s.pl)) + '</td><td class="' + portCls(s.pl) + '">' + (s.pc == null || !x.q ? "–" : pct(s.pc)) + "</td></tr>").join("") +
    '<tr class="sum"><td></td><td>รวม</td><td></td><td></td><td></td><td>' + fmt(t.val, 0) + '</td><td class="' + portCls(t.pl) + '">' + portMoney(t.pl) + '</td><td class="' + portCls(t.pl) + '">' + pct(t.pc) + "</td></tr></table><p>หน่วยเป็นบาท ยังไม่หักค่าธรรมเนียม ราคาช้ากว่าตลาดราว 15 นาที จำนวนและทุนเป็นของตอนนำเข้า " + portWhen() + (t.miss ? " · ยอดรวมไม่นับ " + t.miss + " ตัวที่ยังไม่มีราคาหรือต้นทุน" : "") + "</p>";
  $("scan-body").querySelectorAll("a").forEach(a => a.addEventListener("click", () => $("dlg-scan").close())); $("dlg-scan").showModal();
}
function portInit() {
  $("port-import").addEventListener("click", portOpen); $("port-table").addEventListener("click", portTable);
  $("port-text").addEventListener("input", () => { const v = $("port-text").value; if (!v.trim()) portImg = false; portDraft = v.trim() ? portParse(v, portImg) : portItems().map(x => ({ ...x, ok: true, known: true })); portDrawDraft(); });
  $("port-save").addEventListener("click", () => portSave(portDraft));
  $("port-clip").addEventListener("click", () => { if (!portImg) $("port-text").value = ""; portClip(true); });
  $("dlg-port").addEventListener("paste", e => { const f = [...(e.clipboardData ? e.clipboardData.items : [])].find(i => i.type.startsWith("image/")); if (f) { e.preventDefault(); portShot(f.getAsFile()); } });
  $("port-file").addEventListener("change", async e => { for (const f of [...e.target.files]) await portShot(f); e.target.value = ""; });
  $("port-clear").addEventListener("click", () => { if (confirm("ลบข้อมูลพอร์ตที่นำเข้าไว้ออกจากระบบนี้? (ไม่กระทบพอร์ตจริงใน Streaming)")) portSave([]); });
}
