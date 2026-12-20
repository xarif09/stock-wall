// ดึงราคาจาก Yahoo Finance ตามรายชื่อใน symbols.txt แล้วเขียนเป็นไฟล์ JSON (รันโดย GitHub Actions)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const OUT = process.argv[2] || "out";
const RANGE = { "5m": "1mo", "15m": "1mo", "60m": "6mo", "1d": "2y", "1wk": "10y", "1mo": "max" };
const MAX_BARS = 1200;
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

// ต้องตรงกับ resolve() และ safeName() ใน index.html
function resolve(raw) {
  const s = raw.toUpperCase().trim();
  const k = s.indexOf(":");
  const ex = k > 0 ? s.slice(0, k) : "", t = k > 0 ? s.slice(k + 1) : s;
  if (ex === "BINANCE" || (!ex && /^[A-Z0-9]{2,12}USDT$/.test(t))) return null;
  if (ex === "SET") return t === "SET" ? "^SET.BK" : t + ".BK";
  if (["OANDA", "FX", "FX_IDC", "FOREX", "TVC"].includes(ex)) {
    if (t === "XAUUSD" || t === "GOLD") return "GC=F";
    if (t === "XAGUSD" || t === "SILVER") return "SI=F";
    return t + "=X";
  }
  return t;
}
const safeName = code => code.replace(/[^A-Za-z0-9.\-]/g, "_");
const round = x => Math.round(x * 1e5) / 1e5;
const sleep = ms => new Promise(r => setTimeout(r, ms));

function parse(j) {
  const r = j.chart?.result?.[0];
  if (!r) throw new Error(j.chart?.error?.description || "no data");
  const ts = r.timestamp || [], q = r.indicators?.quote?.[0] || {};
  const d = { t: [], o: [], h: [], l: [], c: [], v: [] };
  for (let i = Math.max(0, ts.length - MAX_BARS); i < ts.length; i++) {
    if (q.close?.[i] == null || q.open?.[i] == null) continue;
    d.t.push(ts[i]); d.o.push(round(q.open[i])); d.h.push(round(q.high[i]));
    d.l.push(round(q.low[i])); d.c.push(round(q.close[i])); d.v.push(q.volume?.[i] || 0);
  }
  if (!d.t.length) throw new Error("empty");
  const m = r.meta || {};
  return { ...d, price: m.regularMarketPrice, prev: m.previousClose ?? null,
    name: m.shortName || m.longName || m.symbol || "", cur: m.currency || "", at: Math.floor(Date.now() / 1000) };
}

async function get(code, iv) {
  let lastErr;
  for (const host of ["query1", "query2", "query1"]) {
    try {
      const res = await fetch(`https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(code)}?interval=${iv}&range=${RANGE[iv]}&includePrePost=false`,
        { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return parse(await res.json());
    } catch (e) { lastErr = e; await sleep(1500); }
  }
  throw lastErr;
}

const codes = [...new Set(readFileSync("symbols.txt", "utf8").split("\n")
  .map(l => l.trim()).filter(l => l && !l.startsWith("#")).map(resolve).filter(Boolean))];

let ok = 0, fail = 0;
for (const iv of Object.keys(RANGE)) {
  mkdirSync(`${OUT}/${iv}`, { recursive: true });
  for (const code of codes) {
    try { writeFileSync(`${OUT}/${iv}/${safeName(code)}.json`, JSON.stringify(await get(code, iv))); ok++; }
    catch (e) { fail++; console.log(`fail ${iv} ${code}: ${e.message}`); }
    await sleep(120);
  }
}
writeFileSync(`${OUT}/status.json`, JSON.stringify({ at: Math.floor(Date.now() / 1000), ok, fail, symbols: codes }));
console.log(`done ok=${ok} fail=${fail}`);
if (ok === 0) process.exit(1);
