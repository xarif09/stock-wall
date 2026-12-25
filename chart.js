"use strict";
/* เครื่องมือกราฟชุดเดียวที่ใช้ทุกหน้า (กระดาน กลุ่ม และหน้าวิเคราะห์): อินดิเคเตอร์ รูปแบบกราฟ ซูม/เลื่อน เครื่องมือวาด
   โหลดก่อนสคริปต์หลักใน index.html และใช้ตัวแปรกลางของหน้านั้น (state, cells, $, css, fmt ฯลฯ) ตอนทำงานจริง */

/* ---------- สูตรอินดิเคเตอร์ ---------- */
const nulls = n => new Array(n).fill(null);
function sma(v, n) { const o = nulls(v.length); let s = 0; for (let i = 0; i < v.length; i++) { s += v[i]; if (i >= n) s -= v[i - n]; if (i >= n - 1) o[i] = s / n; } return o; }
// ใช้สูตรกับช่วงที่มีค่าแล้วเท่านั้น (ช่วงต้นที่เป็น null คงไว้)
function onValid(v, f) { const k = v.findIndex(x => x != null); return k < 0 ? v.slice() : nulls(k).concat(f(v.slice(k))); }
function wilder(v, n) { const o = nulls(v.length); if (v.length < n) return o; let a = 0; for (let i = 0; i < n; i++) a += v[i]; a /= n; o[n - 1] = a; for (let i = n; i < v.length; i++) { a = (a * (n - 1) + v[i]) / n; o[i] = a; } return o; }
const rollMax = (v, n) => v.map((_, i) => i < n - 1 ? null : Math.max(...v.slice(i - n + 1, i + 1)));
const rollMin = (v, n) => v.map((_, i) => i < n - 1 ? null : Math.min(...v.slice(i - n + 1, i + 1)));
const trueRange = B => B.map((b, i) => i ? Math.max(b.high - b.low, Math.abs(b.high - B[i - 1].close), Math.abs(b.low - B[i - 1].close)) : b.high - b.low);
const atrOf = (B, n) => B.length < 2 ? nulls(B.length) : [null, ...wilder(trueRange(B).slice(1), n)];   // แท่งแรกไม่มีราคาปิดก่อนหน้า
function stochK(H, L, C, n) { const h = rollMax(H, n), l = rollMin(L, n); return C.map((c, i) => h[i] == null ? null : h[i] === l[i] ? 50 : (c - l[i]) / (h[i] - l[i]) * 100); }
function macdOf(C, f, s, g) {
  const a = ema(C, f), b = ema(C, s), line = C.map((_, i) => a[i] != null && b[i] != null ? a[i] - b[i] : null), sig = onValid(line, x => ema(x, g));
  return { line, sig, hist: line.map((x, i) => x != null && sig[i] != null ? x - sig[i] : null) };
}
function vwapOf(B, intra) {   // กราฟระดับนาที/ชั่วโมงเริ่มนับใหม่ทุกวัน กราฟวันขึ้นไปเริ่มใหม่ทุกปี
  let pv = 0, v = 0, key = null;
  return B.map(b => { const k = intra ? Math.floor(b.time / 86400) : new Date(b.time * 1000).getUTCFullYear(); if (k !== key) { key = k; pv = v = 0; } pv += (b.high + b.low + b.close) / 3 * b.volume; v += b.volume; return v ? pv / v : null; });
}
function supertrend(B, n, m) {
  const A = atrOf(B, n), up = nulls(B.length), dn = nulls(B.length); let u = null, l = null, dir = 1;
  B.forEach((b, i) => {
    if (A[i] == null) return; const mid = (b.high + b.low) / 2, bu = mid + m * A[i], bl = mid - m * A[i], pc = B[i - 1].close;
    u = u == null || bu < u || pc > u ? bu : u; l = l == null || bl > l || pc < l ? bl : l;
    if (dir > 0 && b.close < l) { dir = -1; u = bu; } else if (dir < 0 && b.close > u) { dir = 1; l = bl; }
    if (dir > 0) up[i] = l; else dn[i] = u;
  });
  return { up, dn };
}
function psar(B, st, mx) {
  const o = nulls(B.length); if (B.length < 3) return o;
  let up = B[1].close >= B[0].close, s = up ? B[0].low : B[0].high, ep = up ? B[0].high : B[0].low, a = st;
  for (let i = 1; i < B.length; i++) {
    const b = B[i], p = B[i - 1], q = B[i - 2] || p; s += a * (ep - s);
    s = up ? Math.min(s, p.low, q.low) : Math.max(s, p.high, q.high);
    if (up ? b.low < s : b.high > s) { up = !up; s = ep; ep = up ? b.high : b.low; a = st; }
    else if (up ? b.high > ep : b.low < ep) { ep = up ? b.high : b.low; a = Math.min(mx, a + st); }
    o[i] = s;
  }
  return o;
}
function adxOf(B, n) {
  const pd = [], md = [], tr = trueRange(B).slice(1);
  for (let i = 1; i < B.length; i++) { const u = B[i].high - B[i - 1].high, d = B[i - 1].low - B[i].low; pd.push(u > d && u > 0 ? u : 0); md.push(d > u && d > 0 ? d : 0); }
  const T = wilder(tr, n), P = wilder(pd, n), M = wilder(md, n), di = X => [null, ...X.map((x, i) => x == null ? null : T[i] ? x / T[i] * 100 : 0)], p = di(P), m = di(M);
  return { p, m, adx: onValid(p.map((x, i) => x == null ? null : x + m[i] ? Math.abs(x - m[i]) / (x + m[i]) * 100 : 0), x => wilder(x, n)) };
}
function cciOf(B, n) { const t = B.map(b => (b.high + b.low + b.close) / 3), m = sma(t, n); return t.map((x, i) => { if (m[i] == null) return null; let d = 0; for (let j = i - n + 1; j <= i; j++) d += Math.abs(t[j] - m[i]); return d ? (x - m[i]) / (0.015 * d / n) : 0; }); }
function mfiOf(B, n) {
  const t = B.map(b => (b.high + b.low + b.close) / 3);
  return t.map((_, i) => { if (i < n) return null; let p = 0, m = 0; for (let j = i - n + 1; j <= i; j++) { const f = t[j] * B[j].volume; if (t[j] > t[j - 1]) p += f; else if (t[j] < t[j - 1]) m += f; } return p + m ? p / (p + m) * 100 : 50; });
}
function obvOf(B) { let o = 0; return B.map((b, i) => { if (i) o += b.close > B[i - 1].close ? b.volume : b.close < B[i - 1].close ? -b.volume : 0; return o; }); }
function heikin(B) { let o, c; return B.map((b, i) => { const hc = (b.open + b.high + b.low + b.close) / 4, ho = i ? (o + c) / 2 : (b.open + b.close) / 2; o = ho; c = hc; return { time: b.time, open: ho, high: Math.max(b.high, ho, hc), low: Math.min(b.low, ho, hc), close: hc }; }); }

/* ---------- ทะเบียนอินดิเคเตอร์ : p = ค่าปรับได้, o = เส้นที่วาด, pane = แยกช่องล่าง ---------- */
const L_ = (k, color, x) => ({ k, color, ...x });
const INDS = [
  { id: "vol", name: "Vol", full: "ปริมาณซื้อขาย (Volume)", p: [], vol: true },
  ...[["ema20", 20, "#f2a900"], ["ema50", 50, "#4c9bf5"], ["ema200", 200, "#c678dd"]].map(([id, n, c]) => ({ id, name: "EMA", full: "เส้นค่าเฉลี่ย EMA", p: [["จำนวนแท่ง", n]], o: [L_("v", c)], f: (B, C, p) => ({ v: ema(C, p[0]) }) })),
  ...[["sma1", 10, "#e5707a"], ["sma2", 75, "#56b6c2"], ["sma3", 200, "#98c379"]].map(([id, n, c]) => ({ id, name: "SMA", full: "เส้นค่าเฉลี่ย SMA", p: [["จำนวนแท่ง", n]], o: [L_("v", c)], f: (B, C, p) => ({ v: sma(C, p[0]) }) })),
  { id: "bb", name: "BB", full: "Bollinger Bands", p: [["จำนวนแท่ง", 20], ["ความกว้าง", 2]], o: [L_("up", "#7f8ea3", { dash: 1 }), L_("mid", "#7f8ea3"), L_("lo", "#7f8ea3", { dash: 1 })], f: (B, C, p) => ({ ...bollinger(C, p[0], p[1]), mid: sma(C, p[0]) }) },
  { id: "kc", name: "KC", full: "Keltner Channel", p: [["จำนวนแท่ง", 20], ["ความกว้าง", 2], ["ATR", 10]], o: [L_("up", "#4aa3a2", { dash: 1 }), L_("mid", "#4aa3a2"), L_("lo", "#4aa3a2", { dash: 1 })], f: (B, C, p) => { const m = ema(C, p[0]), a = atrOf(B, p[2]), g = s => m.map((x, i) => x == null || a[i] == null ? null : x + s * p[1] * a[i]); return { up: g(1), mid: m, lo: g(-1) }; } },
  { id: "dc", name: "DC", full: "Donchian Channel", p: [["จำนวนแท่ง", 20]], o: [L_("up", "#5b8def"), L_("lo", "#5b8def")], f: (B, C, p) => ({ up: rollMax(B.map(b => b.high), p[0]), lo: rollMin(B.map(b => b.low), p[0]) }) },
  { id: "vwap", name: "VWAP", full: "VWAP ราคาเฉลี่ยถ่วงปริมาณ", p: [], o: [L_("v", "#f08a4b")], f: (B, C, p, intra) => ({ v: vwapOf(B, intra) }) },
  { id: "st", name: "Supertrend", full: "Supertrend", p: [["ATR", 10], ["ตัวคูณ", 3]], o: [L_("up", "#22ab7d", { gap: 1 }), L_("dn", "#ef5350", { gap: 1 })], f: (B, C, p) => supertrend(B, p[0], p[1]) },
  { id: "sar", name: "SAR", full: "Parabolic SAR", p: [["ก้าว", 0.02], ["สูงสุด", 0.2]], o: [L_("v", "#7aa2f7", { dots: 1 })], f: (B, C, p) => ({ v: psar(B, p[0], p[1]) }) },
  { id: "ichi", name: "Ichimoku", full: "Ichimoku Cloud", p: [["Tenkan", 9], ["Kijun", 26], ["Senkou B", 52]], o: [L_("t", "#4c9bf5"), L_("k", "#e5707a"), L_("a", "#22ab7d", { shift: 1 }), L_("b", "#ef5350", { shift: 1 }), L_("c", "#98a2b3", { shift: -1, dash: 1 })],
    f: (B, C, p) => { const H = B.map(b => b.high), L = B.map(b => b.low), m = n => { const h = rollMax(H, n), l = rollMin(L, n); return h.map((x, i) => x == null ? null : (x + l[i]) / 2); }, t = m(p[0]), k = m(p[1]); return { t, k, a: k.map((x, i) => x == null ? null : (x + t[i]) / 2), b: m(p[2]), c: C.slice() }; } },
  { id: "rsi", name: "RSI", full: "RSI", p: [["จำนวนแท่ง", 14]], pane: 1, lv: [70, 30], d: 1, o: [L_("v", "#b58cf0")], f: (B, C, p) => ({ v: rsi(C, p[0]) }) },
  { id: "macd", name: "MACD", full: "MACD", p: [["เร็ว", 12], ["ช้า", 26], ["สัญญาณ", 9]], pane: 1, o: [L_("hist", "", { hist: 1 }), L_("line", "#4c9bf5"), L_("sig", "#f08a4b")], f: (B, C, p) => macdOf(C, p[0], p[1], p[2]) },
  { id: "sto", name: "Stoch", full: "Stochastic", p: [["%K", 14], ["ทำให้เรียบ", 3], ["%D", 3]], pane: 1, lv: [80, 20], d: 1, o: [L_("k", "#4c9bf5"), L_("dd", "#f08a4b")], f: (B, C, p) => { const k = onValid(stochK(B.map(b => b.high), B.map(b => b.low), C, p[0]), x => sma(x, p[1])); return { k, dd: onValid(k, x => sma(x, p[2])) }; } },
  { id: "srsi", name: "StochRSI", full: "Stochastic RSI", p: [["RSI", 14], ["Stoch", 14], ["%K", 3], ["%D", 3]], pane: 1, lv: [80, 20], d: 1, o: [L_("k", "#4c9bf5"), L_("dd", "#f08a4b")], f: (B, C, p) => { const k = onValid(onValid(rsi(C, p[0]), x => stochK(x, x, x, p[1])), x => sma(x, p[2])); return { k, dd: onValid(k, x => sma(x, p[3])) }; } },
  { id: "adx", name: "ADX", full: "ADX / DMI ความแรงของแนวโน้ม", p: [["จำนวนแท่ง", 14]], pane: 1, lv: [25], d: 1, o: [L_("adx", "#f2a900"), L_("p", "#22ab7d"), L_("m", "#ef5350")], f: (B, C, p) => adxOf(B, p[0]) },
  { id: "atr", name: "ATR", full: "ATR ความแกว่งต่อแท่ง", p: [["จำนวนแท่ง", 14]], pane: 1, o: [L_("v", "#e5707a")], f: (B, C, p) => ({ v: atrOf(B, p[0]) }) },
  { id: "cci", name: "CCI", full: "CCI", p: [["จำนวนแท่ง", 20]], pane: 1, lv: [100, -100], d: 1, o: [L_("v", "#56b6c2")], f: (B, C, p) => ({ v: cciOf(B, p[0]) }) },
  { id: "mfi", name: "MFI", full: "Money Flow Index", p: [["จำนวนแท่ง", 14]], pane: 1, lv: [80, 20], d: 1, o: [L_("v", "#98c379")], f: (B, C, p) => ({ v: mfiOf(B, p[0]) }) },
  { id: "wr", name: "%R", full: "Williams %R", p: [["จำนวนแท่ง", 14]], pane: 1, lv: [-20, -80], d: 1, o: [L_("v", "#d19a66")], f: (B, C, p) => ({ v: stochK(B.map(b => b.high), B.map(b => b.low), C, p[0]).map(x => x == null ? null : x - 100) }) },
  { id: "roc", name: "ROC", full: "ROC อัตราเปลี่ยนแปลง %", p: [["จำนวนแท่ง", 12]], pane: 1, lv: [0], o: [L_("v", "#c678dd")], f: (B, C, p) => ({ v: C.map((c, i) => i < p[0] || !C[i - p[0]] ? null : (c / C[i - p[0]] - 1) * 100) }) },
  { id: "obv", name: "OBV", full: "On Balance Volume", p: [], pane: 1, big: 1, o: [L_("v", "#7aa2f7")], f: B => ({ v: obvOf(B) }) }
];
const IND_BY = Object.fromEntries(INDS.map(d => [d.id, d]));
const indP = d => d.p.map((q, i) => { const v = +((state.indP || {})[d.id] || [])[i]; return v > 0 ? v : q[1]; });
const indLabel = d => d.name + (d.name === "EMA" || d.name === "SMA" ? indP(d)[0] : "");
const STYLES = [["candle", "แท่งเทียน"], ["hollow", "แท่งเทียนโปร่ง"], ["ha", "Heikin Ashi"], ["bar", "แท่ง OHLC"], ["line", "เส้น"], ["area", "พื้นที่"], ["base", "เส้นฐาน"]];

/* ---------- สร้างกราฟ : cell เป็นช่องบนกระดาน หรือกราฟใหญ่ในหน้าวิเคราะห์ (cell.ana) ---------- */
function anaCfg() {
  const d = { interval: "1d", style: "candle", scale: 0, levels: true, ind: { vol: true, ema20: true, ema50: true, ema200: true, rsi: true } };
  if (!state.ana || typeof state.ana !== "object") state.ana = d; else for (const k in d) if (state.ana[k] == null) state.ana[k] = d[k];
  return state.ana;
}
const cfgOf = cell => cell.ana ? anaCfg() : state;
const symOf = cell => cell.ana ? cell.sym : curList[cell.idx];
const allCells = () => anaCell ? cells.concat(anaCell) : cells;
const shown = cell => cell.replay ? cell.bars.slice(0, cell.replay) : cell.bars;
const isIntra = iv => !["1d", "1w", "1M"].includes(iv);
let hot = null;   // กราฟล่าสุดที่เมาส์อยู่ ใช้กับคีย์ลัด

function buildChart(cell) {
  const cfg = cfgOf(cell), keep = cell.chart && cell.fitted ? cell.chart.timeScale().getVisibleLogicalRange() : null;
  if (cell.chart) { cell.chart.remove(); cell.chart = null; }
  wireChart(cell);
  const up = css("--up"), down = css("--down"), acc = css("--accent"), st = cfg.style, s = {};
  const chart = LC.createChart(cell.box, {
    autoSize: true,
    layout: { background: { type: "solid", color: css("--panel") }, textColor: css("--muted"), fontSize: 11,
              attributionLogo: false, panes: { separatorColor: css("--line"), separatorHoverColor: css("--muted") } },
    grid: { vertLines: { color: css("--grid") }, horzLines: { color: css("--grid") } },
    rightPriceScale: { borderColor: css("--line") },
    timeScale: { borderColor: css("--line"), timeVisible: isIntra(cfg.interval), secondsVisible: false, rightOffset: 4, minBarSpacing: 0.3 },
    crosshair: { mode: 0 },
    handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },   // ลากขึ้นลงบนมือถือยังเลื่อนหน้าได้
    handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: true, axisDoubleClickReset: true },
    localization: { locale: "th-TH-u-ca-gregory" }
  });
  const quiet = { priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false };
  if (st === "line") s.main = chart.addSeries(LC.LineSeries, { color: acc, lineWidth: 2 });
  else if (st === "area") s.main = chart.addSeries(LC.AreaSeries, { lineColor: acc, lineWidth: 2, topColor: acc + "55", bottomColor: acc + "05" });
  else if (st === "base") s.main = chart.addSeries(LC.BaselineSeries, { topLineColor: up, bottomLineColor: down, topFillColor1: up + "44", topFillColor2: up + "08", bottomFillColor1: down + "08", bottomFillColor2: down + "44", lineWidth: 2 });
  else if (st === "bar") s.main = chart.addSeries(LC.BarSeries, { upColor: up, downColor: down, thinBars: false });
  else s.main = chart.addSeries(LC.CandlestickSeries, { upColor: st === "hollow" ? css("--panel") : up, downColor: down, borderVisible: st === "hollow", borderUpColor: up, borderDownColor: down, wickUpColor: up, wickDownColor: down });
  const mode = cell.cmp && cell.cmp.length ? 2 : +cfg.scale || 0;
  s.main.priceScale().applyOptions({ mode, scaleMargins: cfg.ind.vol ? { top: 0.08, bottom: 0.2 } : { top: 0.08, bottom: 0.06 } });
  if (cfg.ind.vol) {
    s.vol = chart.addSeries(LC.HistogramSeries, { priceFormat: { type: "volume" }, priceScaleId: "", ...quiet });
    s.vol.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
  }
  let pane = 1;
  cell.use = INDS.filter(d => d.o && cfg.ind[d.id]).map(d => {
    const at = d.pane ? pane++ : 0, ser = {};
    for (const o of d.o) {
      const fm = !at ? {} : { priceFormat: d.big ? { type: "volume" } : { type: "price", precision: d.d || 2, minMove: 1 / 10 ** (d.d || 2) } };
      ser[o.k] = o.hist ? chart.addSeries(LC.HistogramSeries, { ...quiet, ...fm }, at)
        : chart.addSeries(LC.LineSeries, { color: o.color, lineWidth: 1, ...quiet, ...fm, lineStyle: o.dash ? 2 : 0, ...(o.dots ? { lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 1.5 } : {}), lastValueVisible: !!at && d.o.length === 1 }, at);
    }
    if (at) ser[d.o[0].k].priceScale().applyOptions({ mode: 0, scaleMargins: { top: 0.1, bottom: 0.1 } });   // Log/% ใช้กับช่องราคาเท่านั้น
    if (d.lv) for (const lv of d.lv) ser[d.o[0].k].createPriceLine({ price: lv, color: css("--muted"), lineWidth: 1, lineStyle: 2, axisLabelVisible: false });
    return { d, ser };
  });
  s.cmp = (cell.cmp || []).map(c => chart.addSeries(LC.LineSeries, { color: c.color, lineWidth: 2, title: c.sym, priceLineVisible: false }));
  chart.panes().forEach((p, k) => p.setStretchFactor(k === 0 ? 3.4 : 1));
  chart.subscribeCrosshairMove(p => drawLegend(cell, p && p.time != null ? p.time : null));
  cell.chart = chart; cell.s = s; cell.fitted = !!keep;
  s.main.attachPrimitive(drawLayer(cell));
  portLine(cell);
  if (cell.bars.length) { paint(cell); if (keep) chart.timeScale().setVisibleLogicalRange(keep); }
}

function paint(cell) {
  const { s, info } = cell, bars = shown(cell); if (!cell.chart || !bars.length) return;
  const cfg = cfgOf(cell), up = css("--up"), down = css("--down"), closes = bars.map(b => b.close), n = bars.length;
  const prec = cell.prec = precisionFor(info, closes[n - 1]);
  s.main.applyOptions({ priceFormat: { type: "price", precision: prec, minMove: 1 / 10 ** prec }, ...(cfg.style === "base" ? { baseValue: { type: "price", price: closes[Math.max(0, n - 120)] } } : {}) });
  s.main.setData(["line", "area", "base"].includes(cfg.style) ? bars.map(b => ({ time: b.time, value: b.close })) : cfg.style === "ha" ? heikin(bars) : bars);
  if (s.vol) s.vol.setData(bars.map(b => ({ time: b.time, value: b.volume, color: (b.close >= b.open ? up : down) + "66" })));
  cell.calc = {};
  for (const { d, ser } of cell.use) {
    const p = indP(d), r = cell.calc[d.id] = d.f(bars, closes, p, isIntra(cfg.interval));
    for (const o of d.o) {
      const a = r[o.k]; let out;
      if (o.shift) { const k = o.shift * (p[1] - 1); out = []; for (let i = 0; i < n; i++) if (a[i] != null && i + k >= 0) out.push({ time: timeOf(cell, bars, i + k), value: a[i] }); }
      else if (o.gap) out = bars.map((b, i) => a[i] == null ? { time: b.time } : { time: b.time, value: a[i] });
      else out = toLine(bars, a);
      if (o.hist) out = out.map(q => ({ ...q, color: (q.value >= 0 ? up : down) + "88" }));
      ser[o.k].setData(out);
    }
  }
  (cell.cmp || []).forEach((c, k) => {   // จัดราคาของตัวเปรียบเทียบให้ตรงกับแท่งของตัวหลัก
    const out = []; let j = -1;
    for (let i = 0; i < n; i++) { const end = i + 1 < n ? bars[i + 1].time : timeOf(cell, bars, n); while (j + 1 < c.bars.length && c.bars[j + 1].time < end) j++; if (j >= 0) out.push({ time: bars[i].time, value: c.bars[j].close }); }
    s.cmp[k].setData(out);
  });
  if (!cell.fitted) { fitView(cell); cell.fitted = true; }
  if (cell.after) cell.after();
  if (!cell.ana) drawHead(cell); drawLegend(cell, null);
}
// ก่อนทิ้งกราฟชุดเดิม: ลืมสิ่งที่กำลังวาดหรือเลือกค้างไว้
function chartForget() { pend = null; ruler = null; drag = null; hot = null; if (tool) setToolQuiet(); if (sel) { sel = null; barSync(); } closeMenu(); }
function fitView(cell, count) {
  const n = shown(cell).length, vis = count || cell.span || Math.max(40, Math.min(160, Math.round(cell.box.clientWidth / 7)));
  cell.chart.timeScale().setVisibleLogicalRange({ from: Math.max(-1, n - vis), to: n + 3 });
}
function resetView(cell) { if (!cell.chart || !cell.bars.length) return; fitView(cell); cell.chart.panes().forEach((p, i) => { try { cell.chart.priceScale("right", i).applyOptions({ autoScale: true }); } catch (e) {} }); }
function zoomView(cell, k) { const ts = cell.chart && cell.chart.timeScale(), r = ts && ts.getVisibleLogicalRange(); if (!r) return; const w = Math.min(Math.max((r.to - r.from) * k, 8), cell.bars.length + 60); ts.setVisibleLogicalRange({ from: r.to - w, to: r.to }); }
function panView(cell, k) { const ts = cell.chart && cell.chart.timeScale(), r = ts && ts.getVisibleLogicalRange(); if (!r) return; const d = (r.to - r.from) * k; ts.setVisibleLogicalRange({ from: r.from + d, to: r.to + d }); }

function drawLegend(cell, time) {
  const bars = shown(cell), { calc } = cell; if (!bars.length) { cell.legend.textContent = ""; return; }
  let i = bars.length - 1; if (time != null) i = Math.max(0, Math.min(i, floorIdx(bars, time)));
  const b = bars[i], d = cell.prec, col = b.close >= b.open ? css("--up") : css("--down");
  const part = (label, val, color) => "<span>" + label + " <b" + (color ? ' style="color:' + color + '"' : "") + ">" + val + "</b></span>";
  let h = part("O", fmt(b.open, d), col) + part("H", fmt(b.high, d), col) + part("L", fmt(b.low, d), col) + part("C", fmt(b.close, d), col);
  if (i) h += part("", pct((b.close / bars[i - 1].close - 1) * 100), b.close >= bars[i - 1].close ? css("--up") : css("--down"));
  if (cfgOf(cell).ind.vol) h += part("Vol", fmtVol(b.volume));
  for (const { d: q } of cell.use || []) {
    const r = calc[q.id]; if (!r) continue;
    const vals = q.o.filter(o => !o.shift && r[o.k][i] != null).map(o => '<b style="color:' + (o.color || css("--text")) + '">' + (q.big ? (r[o.k][i] < 0 ? "-" : "") + fmtVol(Math.abs(r[o.k][i])) : fmt(r[o.k][i], q.d || d)) + "</b>");
    if (vals.length) h += "<span>" + indLabel(q) + " " + vals.join(" ") + "</span>";
  }
  cell.legend.innerHTML = h;
}

/* ---------- เวลา <-> ตำแหน่งแท่ง (รวมอนาคตที่ยังไม่มีแท่ง) ---------- */
function stepOf(cell) { const u = { "1m": 60, "5m": 300, "15m": 900, "1h": 3600, "4h": 14400, "1d": cell.info.src === "binance" ? 86400 : 120960, "1w": 604800, "1M": 2626560 }; return u[cfgOf(cell).interval] || 86400; }
function floorIdx(B, t) { let lo = 0, hi = B.length; while (lo < hi) { const m = (lo + hi) >> 1; if (B[m].time <= t) lo = m + 1; else hi = m; } return lo - 1; }
function timeOf(cell, B, i) { const n = B.length - 1, st = stepOf(cell); return i < 0 ? B[0].time + i * st : i > n ? B[n].time + (i - n) * st : B[i].time; }
function idxOf(cell, t) { const B = cell.bars, n = B.length - 1, st = stepOf(cell); if (t < B[0].time) return Math.ceil((t - B[0].time) / st - 1e-6); const i = floorIdx(B, t); return i < n ? i : n + Math.floor((t - B[n].time) / st + 1e-6); }

/* ---------- เครื่องมือวาด ---------- */
// ภาพวาดเก็บตามชื่อหุ้นใน state.draw จึงเห็นเหมือนกันทุกหน้า ทุกช่วงเวลา และทุกเครื่องที่เข้าสู่ระบบ
const TOOLS = [["", "เลือก / เลื่อนกราฟ (Esc)", "M5 3l12 8-5 1 3 6-2 1-3-6-4 4z"], ["trend", "เส้นแนวโน้ม (Alt+T)", "M4 17L18 5M3 18h2M17 4h2"], ["ray", "เส้นรังสี", "M4 17L20 4M3 18h2"], ["ext", "เส้นต่อสองด้าน", "M2 20L20 2M7 15h1M14 8h1"], ["arrow", "ลูกศร", "M4 18L17 5M10 5h7v7"],
  ["hline", "เส้นแนวนอน (Alt+H)", "M2 11h18M10 9h3v4h-3z"], ["hray", "เส้นแนวนอนไปทางขวา", "M5 11h15M3 9h3v4H3z"], ["vline", "เส้นแนวตั้ง (Alt+V)", "M11 2v18M9 9h4v4H9z"], ["channel", "ช่องขนาน (คลิก 3 จุด)", "M3 13L16 3M6 19L19 9"],
  ["fib", "Fibonacci Retracement (Alt+F)", "M3 4h16M3 9h16M3 13h16M3 18h16"], ["rect", "สี่เหลี่ยม", "M4 6h14v10H4z"], ["ellipse", "วงรี", "M11 5c5 0 8 3 8 6s-3 6-8 6-8-3-8-6 3-6 8-6z"], ["brush", "แปรงวาดอิสระ", "M3 17c4 0 3-6 6-6s2 5 5 4 2-8 5-10"], ["text", "ข้อความ", "M5 5h12M11 5v13"],
  ["long", "แผนซื้อ (เป้า/ตัดขาดทุน)", "M4 13h14M4 5h14v8M4 17h14M8 9l3-3 3 3"], ["short", "แผนขาย (เป้า/ตัดขาดทุน)", "M4 9h14M4 17h14V9M4 5h14M8 13l3 3 3-3"], ["measure", "ไม้บรรทัด วัดราคาและเวลา (Shift+ลาก)", "M3 15L15 3l4 4L7 19zM8 10l2 2M11 7l2 2"]];
const NPTS = { hline: 1, hray: 1, vline: 1, text: 1, long: 1, short: 1, channel: 3 };
const FIB = [[0, "#8b95a5"], [0.236, "#ef5350"], [0.382, "#f2a900"], [0.5, "#22ab7d"], [0.618, "#26a69a"], [0.786, "#4c9bf5"], [1, "#8b95a5"], [1.618, "#c678dd"]];
const DRAW_MAX = 120000;   // รวมทุกหุ้น กันเกินพื้นที่ซิงก์ข้ามเครื่อง (200,000 ตัวอักษร)
let tool = "", magnet = false, hideDraw = false, lockDraw = false, pend = null, ruler = null, sel = null, drag = null, undoS = [], redoS = [];
const drawsOf = sym => (state.draw && state.draw[sym]) || [];
const redrawAll = sym => allCells().forEach(c => { if (c.redraw && (!sym || symOf(c) === sym)) c.redraw(); });
function drawEdit(sym, fn) {   // ทุกการแก้ไขผ่านตรงนี้ จึงย้อนกลับได้
  const before = JSON.stringify(drawsOf(sym)), list = JSON.parse(before), next = fn(list) || list;
  if (!state.draw || typeof state.draw !== "object" || Array.isArray(state.draw)) state.draw = {};
  const prev = state.draw[sym]; state.draw[sym] = next;
  if (JSON.stringify(state.draw).length > DRAW_MAX && JSON.stringify(next).length > before.length) { state.draw[sym] = prev || []; if (!prev) delete state.draw[sym]; toast("ภาพวาดเต็มพื้นที่เก็บแล้ว ลบของเก่าออกก่อน"); redrawAll(sym); return false; }
  if (!next.length) delete state.draw[sym];
  undoS.push([sym, before]); if (undoS.length > 60) undoS.shift(); redoS = [];
  save(); redrawAll(sym); return true;
}
function drawStep(from, to) { const u = from.pop(); if (!u) return; to.push([u[0], JSON.stringify(drawsOf(u[0]))]); const l = JSON.parse(u[1]); if (!state.draw) state.draw = {}; if (l.length) state.draw[u[0]] = l; else delete state.draw[u[0]]; pick(null); save(); redrawAll(u[0]); }
let toastT = null;
function toast(t) { const e = $("toast"); e.textContent = t; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { e.hidden = true; }, 3000); }

const roundP = p => +p.toPrecision(8);
function toXY(cell, q) { const x = cell.chart.timeScale().logicalToCoordinate(idxOf(cell, q[0] + TZ_SHIFT)), y = cell.s.main.priceToCoordinate(q[1]); return x == null || y == null ? null : [x, y]; }
function fromXY(cell, x, y, snap) {
  const i = cell.chart.timeScale().coordinateToLogical(x); let p = cell.s.main.coordinateToPrice(y); if (i == null || p == null) return null;
  const b = cell.bars[i];
  if (snap && magnet && b) { let best = 24; for (const k of ["open", "high", "low", "close"]) { const d = Math.abs(cell.s.main.priceToCoordinate(b[k]) - y); if (d < best) { best = d; p = b[k]; } } }
  return [Math.round(timeOf(cell, cell.bars, i) - TZ_SHIFT), roundP(p)];
}
const plotSize = cell => [cell.chart.timeScale().width(), cell.chart.panes()[0].getHeight()];
// รูปร่างบนจอของภาพวาดหนึ่งชิ้น: ใช้ทั้งวาดและตรวจว่าคลิกโดนหรือไม่
function geom(cell, d, W, H) {
  const P = d.p.map(q => toXY(cell, q)); if (P.some(q => !q)) return null;
  const [a, b, c] = P, seg = [], g = { P, seg, h: P };
  const ext = (p, q, back) => { const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1, k = (W + H) * 4 / L; seg.push([back ? p[0] - dx * k : p[0], back ? p[1] - dy * k : p[1], p[0] + dx * k, p[1] + dy * k]); };
  if (d.k === "trend" || d.k === "arrow") seg.push([...a, ...b]);
  else if (d.k === "ray") ext(a, b); else if (d.k === "ext") ext(a, b, true);
  else if (d.k === "hline") seg.push([0, a[1], W, a[1]]); else if (d.k === "hray") seg.push([a[0], a[1], W, a[1]]); else if (d.k === "vline") seg.push([a[0], 0, a[0], H]);
  else if (d.k === "channel") { const y = c[1] - (a[1] + (b[1] - a[1]) * (b[0] === a[0] ? 0 : (c[0] - a[0]) / (b[0] - a[0]))); g.off = y; seg.push([...a, ...b], [a[0], a[1] + y, b[0], b[1] + y]); }
  else if (d.k === "fib") { const x1 = Math.min(a[0], b[0]), x2 = Math.max(a[0], b[0]); g.lv = FIB.map(([r, col]) => { const p = d.p[1][1] + (d.p[0][1] - d.p[1][1]) * r; return [r, col, p, cell.s.main.priceToCoordinate(p)]; }); g.lv.forEach(l => seg.push([x1, l[3], x2, l[3]])); seg.push([...a, ...b]); }
  else if (d.k === "rect" || d.k === "ellipse" || d.k === "measure") { const x = [Math.min(a[0], b[0]), Math.max(a[0], b[0])], y = [Math.min(a[1], b[1]), Math.max(a[1], b[1])]; g.box = [x[0], y[0], x[1] - x[0], y[1] - y[0]]; }
  else if (d.k === "long" || d.k === "short") { const y1 = Math.min(b[1], c[1]), y2 = Math.max(b[1], c[1]), x1 = Math.min(a[0], b[0]), x2 = Math.max(a[0], b[0], x1 + 4); g.box = [x1, y1, x2 - x1, y2 - y1]; g.h = [a, b, [b[0], c[1]]]; }
  else if (d.k === "brush") { for (let i = 1; i < P.length; i++) seg.push([...P[i - 1], ...P[i]]); g.h = [P[0], P[P.length - 1]]; g.noH = true; }
  else if (d.k === "text") { const lines = String(d.x || "ข้อความ").split("\n"), fs = 11 + (d.w || 1) * 2; g.box = [a[0], a[1] - fs, Math.max(...lines.map(t => t.length)) * fs * 0.62 + 6, lines.length * fs * 1.35 + 4]; }
  return g;
}
function hitDraw(cell, x, y) {
  if (hideDraw || !cell.bars.length) return null;
  const [W, H] = plotSize(cell), L = drawsOf(symOf(cell)); if (x > W || y > H) return null;
  if (sel && sel.sym === symOf(cell) && L[sel.i]) { const g = geom(cell, L[sel.i], W, H); if (g && !g.noH) { const k = g.h.findIndex(q => Math.hypot(q[0] - x, q[1] - y) < 9); if (k >= 0) return { i: sel.i, h: k }; } }
  for (let i = L.length - 1; i >= 0; i--) {
    const g = geom(cell, L[i], W, H); if (!g) continue;
    if (g.box) { const [bx, by, bw, bh] = g.box, inn = x > bx - 5 && x < bx + bw + 5 && y > by - 5 && y < by + bh + 5, edge = x < bx + 6 || x > bx + bw - 6 || y < by + 6 || y > by + bh - 6; if (inn && (edge || !["rect", "ellipse"].includes(L[i].k))) return { i, h: -1 }; }
    for (const [x1, y1, x2, y2] of g.seg) { const dx = x2 - x1, dy = y2 - y1, t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1))); if (Math.hypot(x - x1 - t * dx, y - y1 - t * dy) < 6) return { i, h: -1 }; }
  }
  return null;
}
function drawLayer(cell) {
  let ask = null;
  const draw = target => target.useMediaCoordinateSpace(({ context: x, mediaSize: { width: W, height: H } }) => {
    if (!cell.chart || !cell.bars.length) return;
    const sym = symOf(cell);
    if (!hideDraw) drawsOf(sym).forEach((d, i) => paintShape(cell, x, d, W, H, sel && sel.sym === sym && sel.i === i));
    if (pend && pend.cell === cell) paintShape(cell, x, pend.d, W, H, true);
    if (ruler && ruler.cell === cell) paintShape(cell, x, ruler.d, W, H, false);
  });
  const view = { zOrder: () => "top", renderer: () => ({ draw }) };
  cell.redraw = () => { if (ask) ask(); };
  return { attached: p => { ask = p.requestUpdate; }, detached: () => { ask = null; }, updateAllViews() {}, paneViews: () => [view],
    hitTest: (x, y) => { const h = !tool && cell.chart && hitDraw(cell, x, y); return h ? { cursorStyle: h.h >= 0 ? "nwse-resize" : "pointer", externalId: "draw", zOrder: "top" } : null; } };
}
function paintShape(cell, x, d, W, H, on) {
  const g = geom(cell, d, W, H); if (!g) return;
  const col = d.c || css("--accent"), up = css("--up"), dn = css("--down"), f = v => fmt(v, cell.prec), P = g.P;
  const tag = (t, tx, ty, bg, al) => { x.font = "11px " + (css("--font") || "sans-serif"); const L = [].concat(t), w = Math.max(...L.map(s => x.measureText(s).width)) + 10, h = L.length * 15 + 5; tx = Math.max(2, Math.min(W - w - 2, al === "c" ? tx - w / 2 : tx)); ty = Math.max(2, Math.min(H - h - 2, ty)); x.fillStyle = bg; x.fillRect(tx, ty, w, h); x.fillStyle = "#fff"; x.textBaseline = "top"; L.forEach((s, i) => x.fillText(s, tx + 5, ty + 4 + i * 15)); };
  x.save(); x.beginPath(); x.rect(0, 0, W, H); x.clip();
  x.strokeStyle = col; x.lineWidth = d.w || 1; x.lineCap = "round"; x.lineJoin = "round"; x.setLineDash(d.d === 1 ? [7, 5] : d.d === 2 ? [2, 4] : []);
  const line = s => { x.beginPath(); x.moveTo(s[0], s[1]); x.lineTo(s[2], s[3]); x.stroke(); };
  if (d.k === "brush") { x.beginPath(); P.forEach((q, i) => { if (!i) x.moveTo(...q); else if (i < P.length - 1) x.quadraticCurveTo(q[0], q[1], (q[0] + P[i + 1][0]) / 2, (q[1] + P[i + 1][1]) / 2); else x.lineTo(...q); }); x.stroke(); }
  else if (d.k === "fib") {
    const x1 = Math.min(P[0][0], P[1][0]), x2 = Math.max(P[0][0], P[1][0]); x.font = "11px " + (css("--font") || "sans-serif"); x.textBaseline = "bottom";
    g.lv.forEach((l, i) => { if (i && i < 7) { x.fillStyle = l[1] + "1c"; x.fillRect(x1, Math.min(l[3], g.lv[i - 1][3]), x2 - x1, Math.abs(l[3] - g.lv[i - 1][3])); } x.strokeStyle = l[1]; line([x1, l[3], x2, l[3]]); x.fillStyle = l[1]; x.fillText(l[0] + " (" + f(l[2]) + ")", x1 + 4, l[3] - 1); });
    x.strokeStyle = col; x.setLineDash([4, 4]); line([...P[0], ...P[1]]);
  }
  else if (d.k === "rect") { x.fillStyle = col + "22"; x.fillRect(...g.box); x.strokeRect(...g.box); }
  else if (d.k === "ellipse") { const [a, b, w, h] = g.box; x.beginPath(); x.ellipse(a + w / 2, b + h / 2, w / 2, h / 2, 0, 0, 7); x.fillStyle = col + "22"; x.fill(); x.stroke(); }
  else if (d.k === "text") { const fs = 11 + (d.w || 1) * 2; x.font = "600 " + fs + "px " + (css("--font") || "sans-serif"); x.textBaseline = "top"; x.fillStyle = col; String(d.x || "ข้อความ").split("\n").forEach((t, i) => x.fillText(t, P[0][0] + 3, P[0][1] - fs + 3 + i * fs * 1.35)); }
  else if (d.k === "measure") {
    const [p, q] = d.p, good = q[1] >= p[1], c = good ? up : dn, [bx, by, bw, bh] = g.box, i1 = idxOf(cell, p[0] + TZ_SHIFT), i2 = idxOf(cell, q[0] + TZ_SHIFT); x.fillStyle = c + "26"; x.fillRect(...g.box); x.strokeStyle = c; x.setLineDash([]); line([bx + bw / 2, P[0][1], bx + bw / 2, P[1][1]]); line([P[0][0], by + bh / 2, P[1][0], by + bh / 2]);
    let v = 0; for (let i = Math.max(0, Math.min(i1, i2)); i <= Math.max(i1, i2) && i < cell.bars.length; i++) v += cell.bars[i].volume;
    tag([(good ? "+" : "") + f(q[1] - p[1]) + " (" + pct((q[1] / p[1] - 1) * 100) + ")", Math.abs(i2 - i1) + " แท่ง · " + Math.round(Math.abs(q[0] - p[0]) / 8640) / 10 + " วัน", "Vol " + fmtVol(v)], bx + bw / 2, good ? by - 56 : by + bh + 6, c, "c");
  }
  else if (d.k === "long" || d.k === "short") {
    const [e, t, s] = d.p.map(q => q[1]), [ye, yt, ys] = P.map(q => q[1]), [bx, , bw] = g.box, sg = d.k === "long" ? 1 : -1, risk = (e - s) * sg, gain = (t - e) * sg; x.setLineDash([]);
    x.fillStyle = up + "33"; x.fillRect(bx, Math.min(ye, yt), bw, Math.abs(ye - yt)); x.fillStyle = dn + "33"; x.fillRect(bx, Math.min(ye, ys), bw, Math.abs(ye - ys)); x.strokeStyle = css("--muted"); line([bx, ye, bx + bw, ye]);
    tag("เป้า " + f(t) + " (" + pct((t / e - 1) * 100) + ")", bx + bw / 2, yt < ye ? yt - 21 : yt + 1, up, "c"); tag("ตัดขาดทุน " + f(s) + " (" + pct((s / e - 1) * 100) + ")", bx + bw / 2, ys < ye ? ys - 21 : ys + 1, dn, "c");
    tag("เข้า " + f(e) + " · ได้:เสีย " + (risk > 0 && gain > 0 ? (gain / risk).toFixed(2) + " : 1" : "–"), bx + bw / 2, ye - 10, "#5b6676", "c");
  }
  else {
    if (d.k === "channel") { x.fillStyle = col + "1c"; x.beginPath(); x.moveTo(...P[0]); x.lineTo(...P[1]); x.lineTo(P[1][0], P[1][1] + g.off); x.lineTo(P[0][0], P[0][1] + g.off); x.fill(); }
    g.seg.forEach(line);
    if (d.k === "arrow") { const [a, b] = P, r = Math.atan2(b[1] - a[1], b[0] - a[0]), z = 9 + (d.w || 1) * 2; x.setLineDash([]); for (const k of [2.6, -2.6]) line([b[0], b[1], b[0] + z * Math.cos(r + k), b[1] + z * Math.sin(r + k)]); }
    if (d.k === "hline" || d.k === "hray") tag(f(d.p[0][1]), W, P[0][1] - 20, col);
  }
  if (on && !g.noH) { x.setLineDash([]); x.lineWidth = 2; for (const q of g.h) { x.beginPath(); x.arc(q[0], q[1], 4.5, 0, 7); x.fillStyle = css("--panel"); x.fill(); x.strokeStyle = "#4c9bf5"; x.stroke(); } }
  x.restore();
}
function setTool(k) { tool = tool === k ? "" : k; pend = null; ruler = null; if (tool) pick(null); document.body.classList.toggle("drawing", !!tool); railSync(); redrawAll(); }
function pick(s) { sel = s; barSync(); redrawAll(); }
function finishDraw() {
  const { cell, d } = pend, sym = symOf(cell); pend = null;
  if (d.k === "measure") { ruler = { cell, d }; setToolQuiet(); return; }
  if (d.k !== "brush" && NPTS[d.k] !== 1) { const a = toXY(cell, d.p[0]), b = toXY(cell, d.p[1]); if (a && b && Math.hypot(a[0] - b[0], a[1] - b[1]) < 3) { redrawAll(sym); return; } }
  if (drawEdit(sym, l => { l.push(d); }) && d.k !== "brush") { setToolQuiet(); pick({ sym, i: drawsOf(sym).length - 1, cell }); if (d.k === "text") { const t = $("db-text"); t.focus(); t.select(); } }
}
function setToolQuiet() { tool = ""; document.body.classList.remove("drawing"); railSync(); redrawAll(); }

// รับเมาส์/นิ้วก่อนตัวกราฟ เฉพาะตอนที่กำลังวาดหรือกดโดนภาพวาด นอกนั้นปล่อยให้กราฟซูมและเลื่อนตามปกติ
function wireChart(cell) {
  if (cell.wired) return; cell.wired = true;
  const box = cell.box; let grab = false, fresh = false, down = null;
  const at = e => { const r = cell.chart && cell.chart.chartElement().getBoundingClientRect(); return r ? [e.clientX - r.left, e.clientY - r.top] : [0, 0]; };
  const inside = (e, x, y) => { if (!cell.chart || !cell.bars.length || !cell.chart.chartElement().contains(e.target)) return false; const [W, H] = plotSize(cell); return x >= 0 && y >= 0 && x <= W && y <= H; };
  const nav = document.createElement("div"); nav.className = "nav";
  nav.innerHTML = [["−", "ซูมออก"], ["+", "ซูมเข้า"], ["‹", "เลื่อนไปอดีต"], ["›", "เลื่อนไปล่าสุด"], ["⟲", "คืนมุมมองเดิม (Alt+R)"]].map(([t, n]) => '<button type="button" title="' + n + '" aria-label="' + n + '">' + t + "</button>").join("");
  [() => zoomView(cell, 1.3), () => zoomView(cell, 0.77), () => panView(cell, -0.3), () => panView(cell, 0.3), () => resetView(cell)].forEach((f, i) => nav.children[i].addEventListener("click", f));
  box.append(nav);
  box.addEventListener("pointerenter", () => { hot = cell; });
  box.addEventListener("pointerdown", e => {
    const [x, y] = at(e); grab = false; hot = cell; closeMenu(); if (ruler) { ruler = null; redrawAll(); }
    if (e.button || !inside(e, x, y)) return;
    if (document.activeElement && document.activeElement.tagName === "INPUT") document.activeElement.blur();
    const q = fromXY(cell, x, y, true); if (!q) return;
    if (e.shiftKey && !tool && !pend) { tool = "measure"; }
    if (tool) {
      grab = true; down = [x, y];
      if (pend && pend.cell !== cell) pend = null;
      if (!pend) {
        fresh = true; const d = { k: tool, p: [q, q.slice()], c: css("--accent"), w: tool === "text" ? 1 : 2 }; if (tool === "channel") d.p = [q, q.slice(), q.slice()]; pend = { cell, d, n: 1 };
        if (tool === "brush") d.p = [q];
        else if (NPTS[tool] === 1) {
          d.p = [q];
          if (tool === "text") d.x = "ข้อความ";
          if (tool === "long" || tool === "short") { const A = atrOf(cell.bars, 14).pop() || q[1] * 0.02, k = tool === "long" ? 1 : -1, t2 = Math.round(timeOf(cell, cell.bars, idxOf(cell, q[0] + TZ_SHIFT) + 20) - TZ_SHIFT); d.p = [q, [t2, roundP(q[1] + k * 3 * A)], [t2, roundP(Math.max(q[1] - k * 1.5 * A, q[1] * 0.01))]]; }
          finishDraw(); grab = true; down = null;
        }
      } else { fresh = false; for (let i = pend.n; i < pend.d.p.length; i++) pend.d.p[i] = q.slice(); }
      redrawAll();
    } else {
      const h = hitDraw(cell, x, y), sym = symOf(cell);
      if (h) {
        grab = true; pick({ sym, i: h.i, cell }); const d = drawsOf(sym)[h.i];
        if (!lockDraw && !d.l) drag = { cell, sym, i: h.i, h: h.h, x, y, o: d.p.map(p => toXY(cell, p)), before: JSON.stringify(drawsOf(sym)), moved: false };
      } else if (sel) pick(null);
    }
    if (grab && e.pointerId != null) try { box.setPointerCapture(e.pointerId); } catch (er) {}
  }, true);
  box.addEventListener("pointermove", e => {
    if (!pend && !drag) return; const [x, y] = at(e);
    if (pend && pend.cell === cell) {
      const [W, H] = plotSize(cell), q = fromXY(cell, Math.max(0, Math.min(W, x)), Math.max(0, Math.min(H, y)), pend.d.k !== "brush"); if (!q) return; const p = pend.d.p;
      if (pend.d.k === "brush") { const l = toXY(cell, p[p.length - 1]); if (p.length < 80 && l && Math.hypot(l[0] - x, l[1] - y) > 7) p.push(q); }
      else for (let i = pend.n; i < p.length; i++) p[i] = q.slice();
      cell.redraw();
    } else if (drag && drag.cell === cell) {
      if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) < 3) return; drag.moved = true;
      const d = drawsOf(drag.sym)[drag.i]; if (!d) return;
      if (drag.h >= 0) {
        const q = fromXY(cell, x, y, true); if (!q) return;
        if (d.k === "long" || d.k === "short") { if (drag.h === 0) d.p[0] = q; else { d.p[drag.h] = q; d.p[3 - drag.h][0] = q[0]; } } else d.p[drag.h] = q;
      } else { const np = drag.o.map(o => fromXY(cell, o[0] + x - drag.x, o[1] + y - drag.y)); if (np.every(Boolean)) d.p = np; }
      redrawAll(drag.sym); barSync();
    }
  }, true);
  const end = e => {
    if (drag && drag.cell === cell) { if (drag.moved) { undoS.push([drag.sym, drag.before]); redoS = []; save(); } drag = null; }
    if (pend && pend.cell === cell && down) {
      const [x, y] = at(e), moved = Math.hypot(x - down[0], y - down[1]) > 6; down = null;
      if (pend.d.k === "brush") { if (pend.d.p.length > 1) finishDraw(); else { pend = null; } }
      else if (!fresh || moved) { pend.n++; if (pend.n >= pend.d.p.length) finishDraw(); }
    }
  };
  box.addEventListener("pointerup", end, true);
  box.addEventListener("pointercancel", () => { drag = null; pend = null; down = null; redrawAll(); }, true);
  for (const t of ["mousedown", "touchstart"]) box.addEventListener(t, e => { if (grab) { e.stopPropagation(); if (e.cancelable) e.preventDefault(); } }, { capture: true, passive: false });
  box.addEventListener("dblclick", e => { const [x, y] = at(e); if (inside(e, x, y) && !hitDraw(cell, x, y) && !tool) resetView(cell); });
  box.addEventListener("contextmenu", e => { const [x, y] = at(e); if (!inside(e, x, y)) return; e.preventDefault(); if (pend || tool) { setToolQuiet(); pend = null; redrawAll(); return; } openMenu(cell, e, fromXY(cell, x, y)); });
}

/* ---------- แถบเครื่องมือวาด / แถบแก้ภาพวาด / เมนูคลิกขวา ---------- */
const icon = p => '<svg viewBox="0 0 22 22" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + p + '"/></svg>';
function railBuild() {
  const r = $("rail"); r.innerHTML = "";
  const add = (id, name, path, run) => { const b = document.createElement("button"); b.type = "button"; b.title = name; b.setAttribute("aria-label", name); b.innerHTML = icon(path); b.dataset.k = id; b.addEventListener("click", run); r.append(b); };
  TOOLS.forEach(([k, name, p]) => add("t:" + k, name, p, () => k ? setTool(k) : (pend = null, ruler = null, setToolQuiet())));
  r.append(document.createElement("hr"));
  add("magnet", "แม่เหล็ก: ดูดเข้าหาราคาเปิด สูง ต่ำ ปิด", "M5 4v7a6 6 0 0012 0V4h-4v7a2 2 0 01-4 0V4zM5 7h4M13 7h4", () => { magnet = !magnet; railSync(); });
  add("lock", "ล็อกภาพวาดทั้งหมด", "M6 10h10v8H6zM8 10V7a3 3 0 016 0v3", () => { lockDraw = !lockDraw; railSync(); });
  add("hide", "ซ่อน/แสดงภาพวาด", "M2 11c4-6 14-6 18 0-4 6-14 6-18 0zM11 9a2 2 0 100 4 2 2 0 000-4", () => { hideDraw = !hideDraw; pick(null); railSync(); });
  add("undo", "ย้อนกลับ (Ctrl+Z)", "M4 9h9a4 4 0 010 8H8M7 6L4 9l3 3", () => drawStep(undoS, redoS));
  add("redo", "ทำซ้ำ (Ctrl+Y)", "M18 9H9a4 4 0 000 8h5M15 6l3 3-3 3", () => drawStep(redoS, undoS));
  railSync();
}
function railSync() {
  $("rail").hidden = state.rail === false; $("btn-rail").setAttribute("aria-pressed", state.rail !== false);
  for (const b of $("rail").querySelectorAll("button")) { const k = b.dataset.k; b.setAttribute("aria-pressed", k === "t:" + tool || k === "magnet" && magnet || k === "lock" && lockDraw || k === "hide" && hideDraw); }
}
const DCOL = ["#f2a900", "#ef5350", "#22ab7d", "#4c9bf5", "#c678dd", "#56b6c2", "#98a2b3"];
function barSync() {
  const b = $("drawbar"), d = sel && drawsOf(sel.sym)[sel.i]; b.hidden = !d; if (!d) { b.innerHTML = ""; delete b.dataset.id; return; }
  const id = sel.sym + "/" + sel.i, r = sel.cell.box.getBoundingClientRect();
  if (b.dataset.id !== id) {
    b.dataset.id = id;
    b.innerHTML = (d.k === "text" ? '<input id="db-text" maxlength="200" aria-label="ข้อความ">' : "") + DCOL.map(c => '<button type="button" class="dot" data-c="' + c + '" style="background:' + c + '" aria-label="สี ' + c + '"></button>').join("") +
      '<button type="button" data-a="w" title="ความหนา"></button><button type="button" data-a="d" title="แบบเส้น"></button><button type="button" data-a="l"></button><button type="button" data-a="copy" title="ทำสำเนา">⧉</button><button type="button" data-a="del" title="ลบ (Delete)">ลบ</button>';
    if (d.k === "text") { const t = $("db-text"); t.value = d.x || ""; t.addEventListener("input", () => { const q = sel && drawsOf(sel.sym)[sel.i]; if (q) { q.x = t.value; save(); redrawAll(sel.sym); } }); t.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); e.stopPropagation(); t.blur(); pick(null); } }); }
    b.querySelectorAll("button").forEach(q => q.addEventListener("click", () => {
      const s = sel; if (!s) return; const a = q.dataset.a;
      if (a === "del") return delSel();
      drawEdit(s.sym, l => { const o = l[s.i]; if (q.dataset.c) o.c = q.dataset.c; if (a === "w") o.w = (o.w || 1) % 4 + 1; if (a === "d") o.d = ((o.d || 0) + 1) % 3; if (a === "l") o.l = o.l ? 0 : 1; if (a === "copy") { const n = JSON.parse(JSON.stringify(o)), xy = n.p.map(p => toXY(s.cell, p)); n.p = xy.map((p, i) => p && fromXY(s.cell, p[0] + 20, p[1] + 20) || n.p[i]); l.push(n); } });
      if (a === "copy") pick({ ...s, i: drawsOf(s.sym).length - 1 }); else barSync();
    }));
  }
  b.querySelectorAll(".dot").forEach(q => q.classList.toggle("on", q.dataset.c === d.c));
  b.querySelector('[data-a="w"]').textContent = (d.w || 1) + "px"; b.querySelector('[data-a="d"]').textContent = ["───", "╌╌╌", "┈┈┈"][d.d || 0]; b.querySelector('[data-a="l"]').textContent = d.l ? "🔒" : "🔓"; b.querySelector('[data-a="l"]').title = d.l ? "ปลดล็อก" : "ล็อก";
  const w = b.offsetWidth; b.style.left = Math.max(4, Math.min(innerWidth - w - 4, r.left + r.width / 2 - w / 2)) + "px"; b.style.top = Math.max(4, r.top - b.offsetHeight - 2) + "px";
}
function delSel() { const s = sel; if (!s) return; pick(null); drawEdit(s.sym, l => { l.splice(s.i, 1); }); }
function closeMenu() { $("ctxmenu").hidden = true; }
function openMenu(cell, e, q) {
  const m = $("ctxmenu"), sym = symOf(cell), cfg = cfgOf(cell), n = drawsOf(sym).length; m.innerHTML = "";
  const item = (t, f, on) => { const b = document.createElement("button"); b.type = "button"; b.textContent = (on ? "✓ " : "") + t; b.addEventListener("click", () => { closeMenu(); f(); }); m.append(b); };
  item("คืนมุมมองเดิม", () => resetView(cell));
  if (q) { item("เส้นแนวนอนที่ " + fmt(q[1], cell.prec), () => drawEdit(sym, l => { l.push({ k: "hline", p: [q], c: css("--accent"), w: 1 }); })); item("คัดลอกราคา " + fmt(q[1], cell.prec), () => navigator.clipboard && navigator.clipboard.writeText(String(+q[1].toFixed(cell.prec))).catch(() => {})); }
  [["สเกลปกติ", 0], ["สเกล Log", 1], ["สเกล %", 2]].forEach(([t, v]) => item(t, () => { cfg.scale = v; save(); cell.ana ? buildChart(cell) : cells.forEach(buildChart); if (cell.ana) anaBarSync(); }, (+cfg.scale || 0) === v));
  item("อินดิเคเตอร์…", () => openInds(cell)); item("บันทึกรูปกราฟ", () => shotChart(cell));
  if (!cell.ana) item("เปิดหน้าวิเคราะห์", () => { location.hash = anaHref(sym); });
  if (n) item("ลบภาพวาดของตัวนี้ (" + n + ")", () => { pick(null); drawEdit(sym, () => []); toast("ลบแล้ว กด Ctrl+Z เพื่อเอากลับ"); });
  m.hidden = false; m.style.left = Math.min(e.clientX, innerWidth - m.offsetWidth - 6) + "px"; m.style.top = Math.max(4, Math.min(e.clientY, innerHeight - m.offsetHeight - 6)) + "px";
}
function shotChart(cell) {
  if (!cell.chart) return; const src = cell.chart.takeScreenshot(true), k = src.width / cell.box.clientWidth, c = document.createElement("canvas"), pad = Math.round(26 * k); c.width = src.width; c.height = src.height + pad;
  const x = c.getContext("2d"); x.fillStyle = css("--panel"); x.fillRect(0, 0, c.width, c.height); x.drawImage(src, 0, pad); x.fillStyle = css("--text"); x.font = Math.round(13 * k) + "px sans-serif"; x.textBaseline = "middle"; x.fillText(symOf(cell) + " · " + (INTERVALS.find(i => i[0] === cfgOf(cell).interval) || ["", ""])[1] + " · " + dmy(cell.bars[cell.bars.length - 1].time), 8 * k, pad / 2);
  c.toBlob(b => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = symOf(cell).replace(/[^\w]+/g, "_") + "_" + cfgOf(cell).interval + ".png"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); });
}

/* ---------- หน้าต่างอินดิเคเตอร์ ---------- */
function openInds(cell) {
  const cfg = cell && cell.ana ? anaCfg() : state, box = $("inds-body"), apply = () => { save(); if (cfg === state) { cells.forEach(buildChart); if (anaCell) buildChart(anaCell); } else { buildChart(anaCell); cells.forEach(buildChart); } syncButtons(); if (anaCell) anaBarSync(); };
  $("inds-title").textContent = "อินดิเคเตอร์" + (cfg === state ? " · ทุกช่องบนกระดาน" : " · หน้าวิเคราะห์"); box.innerHTML = "";
  for (const [t, pane] of [["ซ้อนบนกราฟราคา", 0], ["ช่องแยกด้านล่าง", 1]]) {
    const h = document.createElement("h3"); h.textContent = t; box.append(h);
    INDS.filter(d => (d.pane || 0) === pane).forEach(d => {
      const r = document.createElement("div"); r.className = "ind-row"; const lab = document.createElement("label"), c = document.createElement("input"); c.type = "checkbox"; c.checked = !!cfg.ind[d.id]; c.dataset.id = d.id;
      c.addEventListener("change", () => { cfg.ind[d.id] = c.checked; apply(); }); lab.append(c, " " + d.full); r.append(lab);
      indP(d).forEach((v, i) => { const w = document.createElement("label"), n = document.createElement("input"); n.type = "number"; n.value = v; n.min = d.p[i][1] < 1 ? 0.01 : 1; n.max = 500; n.step = d.p[i][1] < 1 ? 0.01 : /กว้าง|คูณ/.test(d.p[i][0]) ? 0.1 : 1; w.append(d.p[i][0] + " ", n); r.append(w);
        n.addEventListener("change", () => { let x = +n.value; if (!(x >= +n.min && x <= 500)) x = d.p[i][1]; if (+n.step === 1) x = Math.round(x); n.value = x; if (!state.indP || typeof state.indP !== "object") state.indP = {}; const a = indP(d); a[i] = x; state.indP[d.id] = a; apply(); }); });
      box.append(r);
    });
  }
  $("dlg-inds").showModal();
}
document.addEventListener("pointerdown", e => { if (!e.target.closest("#ctxmenu")) closeMenu(); }, true);
window.addEventListener("resize", () => { if (sel) barSync(); });
document.addEventListener("keydown", e => {
  if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || document.querySelector("dialog[open]") || document.body.classList.contains("locked")) return;
  const k = e.key, code = e.code, stop = () => { e.preventDefault(); }; const c = hot && hot.chart ? hot : anaCell;
  if (k === "Escape") { if (!$("ctxmenu").hidden) { closeMenu(); return stop(); } if (tool || pend || ruler || sel) { pend = null; ruler = null; setToolQuiet(); pick(null); return stop(); } if (document.body.classList.contains("big")) { anaBig(false); return stop(); } return; }
  if ((k === "Delete" || k === "Backspace") && sel) { delSel(); return stop(); }
  if ((e.ctrlKey || e.metaKey) && code === "KeyZ") { e.shiftKey ? drawStep(redoS, undoS) : drawStep(undoS, redoS); return stop(); }
  if ((e.ctrlKey || e.metaKey) && code === "KeyY") { drawStep(redoS, undoS); return stop(); }
  if (e.altKey && !e.ctrlKey) { const t = { KeyT: "trend", KeyH: "hline", KeyV: "vline", KeyF: "fib" }[code]; if (t) { setTool(t); return stop(); } if (code === "KeyR" && c) { resetView(c); return stop(); } return; }
  if (e.ctrlKey || e.metaKey || !c) return;
  if (k === "ArrowLeft") { panView(c, -0.1); stop(); } else if (k === "ArrowRight") { panView(c, 0.1); stop(); } else if (k === "+" || k === "=") { zoomView(c, 0.8); stop(); } else if (k === "-") { zoomView(c, 1.25); stop(); }
});
