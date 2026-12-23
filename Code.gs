/**
 * ตัวดึงราคาหุ้นสำหรับ "กระดานกราฟหุ้น"
 * หุ้นไทยดึงจาก Settrade Open API (ถ้าตั้งรหัสไว้) ตัวอื่นและกรณี Settrade ใช้ไม่ได้ ดึงจาก Yahoo Finance
 * รหัส Settrade ไม่ใส่ในโค้ดนี้ ให้ใส่ที่ Project Settings > Script Properties:
 *   ST_APP_ID, ST_APP_SECRET, ST_APP_CODE, ST_BROKER_ID
 * วิธีใช้: วางโค้ดนี้ใน script.new แล้ว Deploy > New deployment > Web app
 *          Execute as: Me, Who has access: Anyone แล้วคัดลอก URL ที่ลงท้ายด้วย /exec
 * เรียกใช้: .../exec?i=1d&s=PTT.BK,AAPL
 */
var RANGE = { '1m': '5d', '5m': '1mo', '15m': '1mo', '60m': '6mo', '1d': '2y', '1wk': '10y', '1mo': 'max' };
var MAX_BARS = 1200;
var CACHE_SECONDS = 45;

/* ---- ตัวนับจำนวนครั้งที่ดึงข้อมูลออกไปข้างนอก (โควตาของ Google คือ 20,000 ครั้งต่อวันต่อบัญชี) ---- */
var QUOTA_LIMIT = 20000, used_ = 0;
function fetch_(url, opt) { used_++; return UrlFetchApp.fetch(url, opt); }
function fetchAll_(reqs) { used_ += reqs.length; return UrlFetchApp.fetchAll(reqs); }
/** วันของโควตานับตามเวลาแปซิฟิก (ราวบ่าย 2-3 โมงเวลาไทย) ซึ่งเป็นช่วงที่ Google ล้างโควตาโดยประมาณ */
function quotaDay_() { return Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd'); }
function quotaFlush_() {
  if (!used_) return;
  var n = used_; used_ = 0;
  try {
    var lock = LockService.getScriptLock(); lock.waitLock(3000);
    var p = PropertiesService.getScriptProperties(), day = quotaDay_();
    var cur = p.getProperty('QUOTA_DAY') === day ? +(p.getProperty('QUOTA_USED') || 0) : 0;
    p.setProperties({ QUOTA_DAY: day, QUOTA_USED: String(cur + n) });
    lock.releaseLock();
  } catch (e) {}
}
function quota_() {
  var p = PropertiesService.getScriptProperties();
  return { quota: true, used: p.getProperty('QUOTA_DAY') === quotaDay_() ? +(p.getProperty('QUOTA_USED') || 0) : 0, limit: QUOTA_LIMIT };
}

function doGet(e) {
  try { return handle_(e); } finally { quotaFlush_(); }
}
function handle_(e) {
  var p = (e && e.parameter) || {};
  if (!authed_(p.k)) return json_({ auth: 'required' });
  if (p.quota) return json_(quota_());
  if (p.auth) return json_({ ok: true, password: !!authKey_() });
  if (p.q) return json_(search_(String(p.q)));
  if (p.st) return json_(stStatus_());
  if (p.cfg) return json_(cfgGet_());
  if (p.scan) return json_(scan_(p));
  var iv = RANGE[p.i] ? p.i : '1d';
  var syms = String(p.s || '').split(',')
    .map(function (s) { return s.trim(); })
    .filter(function (s) { return /^[A-Za-z0-9.^=\-]{1,20}$/.test(s); })
    .slice(0, 30);

  var cache = CacheService.getScriptCache();
  var out = {};
  var need = [];
  syms.forEach(function (s) {
    var hit = cache.get(iv + '|' + s);
    if (hit) { out[s] = JSON.parse(hit); } else { need.push(s); }
  });

  if (need.length && stConfig_()) {   // หุ้นไทย: ลอง Settrade ก่อน ตัวที่ไม่สำเร็จจะไปใช้ Yahoo ต่อ
    var thai = need.filter(function (s) { return /\.BK$/.test(s) && s.charAt(0) !== '^'; });
    var got = thai.length ? stCandles_(thai, iv) : {};
    need = need.filter(function (s) {
      if (!got[s]) return true;
      out[s] = got[s];
      try { cache.put(iv + '|' + s, JSON.stringify(got[s]), ST_CACHE_SECONDS); } catch (big) {}
      return false;
    });
  }

  if (need.length) {
    var reqs = need.map(function (s) {
      return {
        url: 'https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(s) +
             '?interval=' + iv + '&range=' + RANGE[iv] + '&includePrePost=false',
        muteHttpExceptions: true
      };
    });
    var res = fetchAll_(reqs);
    res.forEach(function (r, k) {
      var s = need[k];
      try {
        if (r.getResponseCode() !== 200) throw new Error('Yahoo ตอบ ' + r.getResponseCode());
        var data = parseChart_(JSON.parse(r.getContentText()));
        out[s] = data;
        try { cache.put(iv + '|' + s, JSON.stringify(data), CACHE_SECONDS); } catch (big) { /* ใหญ่เกิน cache ข้ามได้ */ }
      } catch (err) {
        out[s] = { error: String(err.message || err) };
      }
    });
  }
  return json_(out);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** ค้นหาหุ้นจากชื่อย่อหรือชื่อบริษัท: .../exec?q=gunkul */
function search_(q) {
  q = q.trim().slice(0, 40);
  if (!q) return { results: [] };
  var cache = CacheService.getScriptCache();
  var key = 'q|' + q.toLowerCase();
  var hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  var out = { results: [] };
  try {
    var r = fetch_('https://query1.finance.yahoo.com/v1/finance/search?q=' + encodeURIComponent(q) +
      '&quotesCount=12&newsCount=0&listsCount=0&enableFuzzyQuery=false', { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('Yahoo ตอบ ' + r.getResponseCode());
    var quotes = JSON.parse(r.getContentText()).quotes || [];
    out.results = quotes.filter(function (x) { return x.symbol; }).map(function (x) {
      return { s: x.symbol, n: x.shortname || x.longname || '', x: x.exchDisp || x.exchange || '', t: x.typeDisp || x.quoteType || '' };
    });
    cache.put(key, JSON.stringify(out), 21600);
  } catch (err) {
    out.error = String(err.message || err);
  }
  return out;
}

function parseChart_(j) {
  var r = j.chart && j.chart.result && j.chart.result[0];
  if (!r) throw new Error((j.chart && j.chart.error && j.chart.error.description) || 'ไม่พบข้อมูล');
  var ts = r.timestamp || [];
  var q = (r.indicators && r.indicators.quote && r.indicators.quote[0]) || {};
  var t = [], o = [], h = [], l = [], c = [], v = [];
  for (var i = Math.max(0, ts.length - MAX_BARS); i < ts.length; i++) {
    if (q.close[i] == null || q.open[i] == null) continue;
    t.push(ts[i]);
    o.push(round_(q.open[i])); h.push(round_(q.high[i]));
    l.push(round_(q.low[i])); c.push(round_(q.close[i]));
    v.push(q.volume && q.volume[i] ? q.volume[i] : 0);
  }
  var m = r.meta || {};
  return {
    t: t, o: o, h: h, l: l, c: c, v: v,
    price: m.regularMarketPrice,
    prev: m.previousClose != null ? m.previousClose : null,
    name: m.shortName || m.longName || m.symbol || '',
    cur: m.currency || ''
  };
}

function round_(x) { return Math.round(x * 100000) / 100000; }

/* ================= คัดกรองหุ้น ================= */
/* .../exec?scan=1&max=1800&s=PTT.BK,AOT.BK (ครั้งละไม่เกิน 40 ตัว)
 * ดึงแท่งรายวัน 2 ปีของแต่ละตัว แล้วคำนวณตัวเลขสรุปด้วยสูตรตายตัว เก็บผลไว้ 6 ชั่วโมง
 * max = อายุของผลที่เก็บไว้ที่ยอมรับได้ (วินาที) ถ้าเก่ากว่านั้นจึงดึงใหม่
 * ผลต่อตัว: [ปิดล่าสุด, ปิดวันก่อน, เปิด, สูง, ต่ำ, ปริมาณ, ปริมาณเฉลี่ย 20 วันก่อนหน้า, สูงสุด 20 วันก่อนหน้า, ต่ำสุด 20 วันก่อนหน้า,
 *             EMA20, EMA50, EMA200, RSI14, จำนวนวันที่ปิดลงติดกันก่อนวันล่าสุด, เวลาแท่งล่าสุด, เวลาที่คำนวณ] */
var SCAN_TTL = 21600;
function scan_(p) {
  var syms = String(p.s || '').split(',')
    .map(function (x) { return x.trim(); })
    .filter(function (x) { return /^[A-Za-z0-9.=\-]{1,20}$/.test(x); })
    .slice(0, 40);
  var max = Math.max(60, Math.min(SCAN_TTL, +p.max || 1800)) * 1000, now = Date.now();
  var cache = CacheService.getScriptCache(), out = {}, need = [];
  var hit = syms.length ? cache.getAll(syms.map(function (x) { return 'sc|' + x; })) : {};
  syms.forEach(function (x) {
    try { var a = JSON.parse(hit['sc|' + x] || 'null'); if (a && now - a[a.length - 1] <= max) { out[x] = a; return; } } catch (e) {}
    need.push(x);
  });
  if (need.length) {
    var res = fetchAll_(need.map(function (x) {
      return { url: 'https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(x) + '?interval=1d&range=2y&includePrePost=false', muteHttpExceptions: true };
    }));
    var put = {};
    res.forEach(function (r, k) {
      var x = need[k];
      try {
        if (r.getResponseCode() !== 200) throw new Error('x');
        var a = scanCalc_(parseChart_(JSON.parse(r.getContentText())));
        if (!a) { out[x] = null; return; }
        a.push(now); out[x] = a; put['sc|' + x] = JSON.stringify(a);
      } catch (err) { out[x] = null; }
    });
    try { cache.putAll(put, SCAN_TTL); } catch (e) {}
  }
  return { scan: true, at: now, m: out };
}
function scanCalc_(d) {
  var t = d.t, o = d.o, h = d.h, l = d.l, c = d.c, v = d.v, day = function (x) { return Math.floor((x + 25200) / 86400); };
  var n = t.length;
  if (n >= 2 && day(t[n - 1]) === day(t[n - 2])) {   // Yahoo บางครั้งให้แท่งของวันล่าสุดมาซ้ำ 2 แท่ง ใช้แท่งหลัง
    [t, o, h, l, c, v].forEach(function (a) { a.splice(n - 2, 1); }); n--;
  }
  if (n < 30) return null;
  var from = Math.max(0, n - 21), av = 0, hi = -Infinity, lo = Infinity, k = 0, i;
  for (i = from; i < n - 1; i++) { av += v[i]; if (h[i] > hi) hi = h[i]; if (l[i] < lo) lo = l[i]; k++; }
  av = av / k;
  var ema = function (p) {
    if (n < p) return null;
    var e = 0, a = 2 / (p + 1), j;
    for (j = 0; j < p; j++) e += c[j];
    e /= p;
    for (j = p; j < n; j++) e = c[j] * a + e * (1 - a);
    return round_(e);
  };
  var g = 0, ls = 0, rsi = null;
  for (i = 1; i <= 14; i++) { var df = c[i] - c[i - 1]; if (df > 0) g += df; else ls -= df; }
  g /= 14; ls /= 14;
  for (i = 15; i < n; i++) { var d2 = c[i] - c[i - 1]; g = (g * 13 + (d2 > 0 ? d2 : 0)) / 14; ls = (ls * 13 + (d2 < 0 ? -d2 : 0)) / 14; }
  rsi = ls === 0 ? 100 : Math.round((100 - 100 / (1 + g / ls)) * 10) / 10;
  var dn = 0;
  for (i = n - 2; i > 0 && c[i] < c[i - 1]; i--) dn++;
  return [c[n - 1], c[n - 2], o[n - 1], h[n - 1], l[n - 1], v[n - 1], Math.round(av), hi, lo, ema(20), ema(50), ema(200), rsi, dn, t[n - 1]];
}

/** กด Run ฟังก์ชันนี้ในหน้าแก้โค้ดเพื่อทดสอบและอนุญาตสิทธิ์ครั้งแรก */
function test() {
  var out = doGet({ parameter: { i: '1d', s: 'PTT.BK,AAPL' } }).getContent();
  Logger.log(out.slice(0, 400));
  Logger.log(JSON.stringify(search_('gunkul')).slice(0, 400));
}


/* ================= Settrade Open API (หุ้นไทย) ================= */
var ST_CACHE_SECONDS = 25;
var ST_IV = { '1m': '1m', '5m': '5m', '15m': '15m', '60m': '60m', '1d': '1d', '1wk': '1w', '1mo': '1M' };

function stConfig_() {
  var p = PropertiesService.getScriptProperties();
  var c = { id: p.getProperty('ST_APP_ID'), secret: p.getProperty('ST_APP_SECRET'), code: p.getProperty('ST_APP_CODE'), broker: p.getProperty('ST_BROKER_ID') };
  return c.id && c.secret && c.code && c.broker ? c : null;
}

/** เข้าระบบ Settrade แล้วเก็บ token ไว้ใช้ซ้ำจนใกล้หมดอายุ */
function stToken_(force) {
  var cache = CacheService.getScriptCache();
  var hit = !force && cache.get('st|token');
  if (hit) return hit;
  var c = stConfig_();
  var ts = String(Date.now());
  var res = fetch_('https://open-api.settrade.com/api/oam/v1/' + encodeURIComponent(c.broker) + '/broker-apps/' + encodeURIComponent(c.code) + '/login', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify({ apiKey: c.id, params: '', signature: stSign_(c.secret, c.id + '..' + ts), timestamp: ts })
  });
  var body = res.getContentText(), j = {};
  try { j = JSON.parse(body); } catch (e) {}
  if (res.getResponseCode() >= 300 || !j.access_token) throw new Error('เข้าระบบ Settrade ไม่ได้ (' + res.getResponseCode() + '): ' + (j.message || body.slice(0, 200)));
  var token = (j.token_type || 'Bearer') + ' ' + j.access_token;
  var ttl = Math.max(60, Math.min(21600, (j.expires_in || 600) - 120));
  cache.put('st|token', token, ttl);
  return token;
}

/** ดึงแท่งราคาหุ้นไทยหลายตัว คืนเฉพาะตัวที่สำเร็จ (ครั้งละ 5 ตัวต่อวินาที ตามเพดานของ Settrade) */
function stCandles_(syms, iv) {
  var out = {}, c = stConfig_(), token, relogged = false;
  try { token = stToken_(false); } catch (e) { return out; }
  var base = 'https://marketapi.settrade.com/api/techchart/v3/' + encodeURIComponent(c.broker) + '/candlesticks?interval=' + ST_IV[iv] + '&limit=1000&symbol=';
  for (var i = 0; i < syms.length; i += 5) {
    if (i) Utilities.sleep(1050);
    var part = syms.slice(i, i + 5);
    var res;
    try {
      res = fetchAll_(part.map(function (s) {
        return { url: base + encodeURIComponent(s.replace(/\.BK$/, '')), headers: { Authorization: token }, muteHttpExceptions: true };
      }));
    } catch (e) { break; }
    if (i === 0 && !relogged && res[0].getResponseCode() === 401) {   // token หมดอายุก่อนกำหนด: เข้าระบบใหม่หนึ่งครั้ง
      relogged = true;
      try { token = stToken_(true); } catch (e2) { return out; }
      i -= 5; continue;
    }
    res.forEach(function (r, k) {
      try {
        if (r.getResponseCode() !== 200) return;
        var d = stParse_(JSON.parse(r.getContentText()), iv);
        if (d) out[part[k]] = d;
      } catch (e) {}
    });
  }
  return out;
}

function stParse_(j, iv) {
  if (!j || !j.time || !j.close || !j.time.length) return null;
  var t = [], o = [], h = [], l = [], c = [], v = [];
  for (var i = Math.max(0, j.time.length - MAX_BARS); i < j.time.length; i++) {
    if (j.close[i] == null || j.open[i] == null) continue;
    var ts = +j.time[i]; if (ts > 1e11) ts = Math.floor(ts / 1000);
    t.push(ts); o.push(round_(+j.open[i])); h.push(round_(+j.high[i])); l.push(round_(+j.low[i])); c.push(round_(+j.close[i]));
    v.push(j.volume && j.volume[i] ? +j.volume[i] : 0);
  }
  if (!t.length) return null;
  var n = t.length - 1, prev = null;
  if (iv === '1d' || iv === '1wk' || iv === '1mo') prev = n > 0 ? c[n - 1] : null;
  else {   // แท่งย่อยในวัน: ราคาปิดก่อนหน้า = แท่งสุดท้ายของวันก่อน (นับวันตามเวลาไทย)
    var day = Math.floor((t[n] + 25200) / 86400);
    for (var k = n; k >= 0; k--) if (Math.floor((t[k] + 25200) / 86400) < day) { prev = c[k]; break; }
  }
  return { t: t, o: o, h: h, l: l, c: c, v: v, price: c[n], prev: prev, name: '', cur: 'THB', src: 'settrade' };
}

/** สถานะการเชื่อมต่อ Settrade: .../exec?st=1 (ไม่เปิดเผยรหัส) */
function stStatus_() {
  if (!stConfig_()) return { settrade: false, message: 'ยังไม่ได้ใส่รหัส Settrade ใน Script Properties หุ้นไทยใช้ Yahoo อยู่' };
  try { stToken_(true); } catch (e) { return { settrade: false, message: String(e.message || e) }; }
  var c = stConfig_();
  var r = fetch_('https://marketapi.settrade.com/api/techchart/v3/' + encodeURIComponent(c.broker) + '/candlesticks?interval=1d&limit=5&symbol=PTT',
    { headers: { Authorization: stToken_(false) }, muteHttpExceptions: true });
  var d = null; try { d = stParse_(JSON.parse(r.getContentText()), '1d'); } catch (e) {}
  if (!d) return { settrade: false, message: 'เข้าระบบได้ แต่ดึงราคา PTT ไม่ได้ (' + r.getResponseCode() + '): ' + r.getContentText().slice(0, 200) };
  return { settrade: true, message: 'เชื่อมต่อ Settrade ได้ ราคา PTT ล่าสุด ' + d.price };
}

/** กดรันฟังก์ชันนี้ในหน้า Apps Script เพื่อตรวจว่ารหัส Settrade ใช้ได้ */
function testSettrade() { Logger.log(JSON.stringify(stStatus_())); }

/* ---- ลายเซ็น ECDSA P-256 + SHA-256 (RFC 6979) ตามที่ Settrade กำหนด ---- */
var EC_ = (function () {
  var B = BigInt, Z = B(0), ONE = B(1), TWO = B(2), THREE = B(3);
  var P = B('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff');
  var N = B('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
  var G = [B('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'), B('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5')];
  function mod(a, m) { var r = a % m; return r < Z ? r + m : r; }
  function inv(a, m) { var lm = ONE, hm = Z, lo = mod(a, m), hi = m; while (lo > ONE) { var q = hi / lo, nm = hm - lm * q, nw = hi - lo * q; hm = lm; hi = lo; lm = nm; lo = nw; } return mod(lm, m); }
  function add(p, q) {
    if (!p) return q; if (!q) return p;
    var s;
    if (p[0] === q[0]) { if (mod(p[1] + q[1], P) === Z) return null; s = mod((THREE * p[0] * p[0] - THREE) * inv(TWO * p[1], P), P); }
    else s = mod((q[1] - p[1]) * inv(q[0] - p[0], P), P);
    var x = mod(s * s - p[0] - q[0], P);
    return [x, mod(s * (p[0] - x) - p[1], P)];
  }
  function mul(k, p) { var r = null; while (k > Z) { if (k & ONE) r = add(r, p); p = add(p, p); k >>= ONE; } return r; }
  return { N: N, G: G, mod: mod, inv: inv, mul: mul };
})();
function stBytes_(a) { return a.map(function (x) { return x & 255; }); }
function stHex_(a) { return a.map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join(''); }
function stNum_(a) { return a.length ? BigInt('0x' + stHex_(a)) : BigInt(0); }
function stPad32_(n) { var h = ('0'.repeat(64) + n.toString(16)).slice(-64), out = []; for (var i = 0; i < 64; i += 2) out.push(parseInt(h.substr(i, 2), 16)); return out; }
function stHmac_(key, data) { return stBytes_(Utilities.computeHmacSha256Signature(data.map(stSigned_), key.map(stSigned_))); }
function stSigned_(x) { return x > 127 ? x - 256 : x; }
function stSign_(secretB64, content) {
  var d = stNum_(stBytes_(Utilities.base64Decode(secretB64)));
  var h1 = stBytes_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, content, Utilities.Charset.UTF_8));
  var z = stNum_(h1), x = stPad32_(d), hz = stPad32_(EC_.mod(z, EC_.N));
  var V = [], K = [], i;
  for (i = 0; i < 32; i++) { V.push(1); K.push(0); }
  K = stHmac_(K, V.concat([0], x, hz)); V = stHmac_(K, V);
  K = stHmac_(K, V.concat([1], x, hz)); V = stHmac_(K, V);
  for (;;) {
    V = stHmac_(K, V);
    var k = stNum_(V);
    if (k > BigInt(0) && k < EC_.N) {
      var r = EC_.mod(EC_.mul(k, EC_.G)[0], EC_.N);
      var s = EC_.mod(EC_.inv(k, EC_.N) * (z + r * d), EC_.N);
      if (r > BigInt(0) && s > BigInt(0)) return stDer_(r, s);
    }
    K = stHmac_(K, V.concat([0])); V = stHmac_(K, V);
  }
}
function stDer_(r, s) {
  function int(n) { var h = n.toString(16); if (h.length % 2) h = '0' + h; if (parseInt(h.substr(0, 2), 16) > 127) h = '00' + h; return '02' + ('0' + (h.length / 2).toString(16)).slice(-2) + h; }
  var body = int(r) + int(s);
  return '30' + ('0' + (body.length / 2).toString(16)).slice(-2) + body;
}


/* ================= เก็บการตั้งค่าหน้าเว็บ เพื่อให้ทุกเครื่องเห็นเหมือนกัน ================= */
var CFG_CHUNK = 2500;
function cfgGet_() {
  var p = PropertiesService.getScriptProperties(), n = +(p.getProperty('CFG_N') || 0), out = '';
  for (var i = 0; i < n; i++) out += p.getProperty('CFG_' + i) || '';
  return { cfg: out, at: +(p.getProperty('CFG_AT') || 0) };
}
/** หน้าเว็บส่งการตั้งค่ามาเก็บ: POST เนื้อหาเป็น JSON { cfg: "...", at: เวลา } เก็บเฉพาะรุ่นที่ใหม่กว่า */
function doPost(e) {
  try {
    var b = JSON.parse(e.postData.contents);
    if (b.login != null) return json_(login_(String(b.login)));
    if (b.setpw != null) return json_(setPassword_(String(b.setpw), b.k));
    if (!authed_(b.k)) return json_({ auth: 'required' });
    if (typeof b.cfg !== 'string' || b.cfg.length > 200000 || !(b.at > 0)) throw new Error('ข้อมูลไม่ถูกต้อง');
    JSON.parse(b.cfg);
    var lock = LockService.getScriptLock(); lock.waitLock(5000);
    var p = PropertiesService.getScriptProperties(), old = +(p.getProperty('CFG_N') || 0);
    if (+(p.getProperty('CFG_AT') || 0) > b.at) { lock.releaseLock(); return json_({ ok: false, at: +p.getProperty('CFG_AT') }); }
    var set = { CFG_AT: String(b.at) }, n = 0;
    for (var i = 0; i < b.cfg.length; i += CFG_CHUNK) set['CFG_' + (n++)] = b.cfg.substr(i, CFG_CHUNK);
    set.CFG_N = String(n);
    p.setProperties(set);
    for (var k = n; k < old; k++) p.deleteProperty('CFG_' + k);
    lock.releaseLock();
    return json_({ ok: true, at: b.at });
  } catch (err) { return json_({ ok: false, error: String(err.message || err) }); }
}


/* ================= รหัสผ่านเข้าใช้งาน ================= */
/* ยังไม่ตั้งรหัสผ่าน = ใครมี URL ก็ใช้ได้ (เหมือนเดิม) ตั้งแล้ว = ทุกคำขอต้องแนบกุญแจที่ได้จากการเข้าสู่ระบบ */
function authKey_() { return PropertiesService.getScriptProperties().getProperty('AUTH_KEY'); }
function authed_(k) { var a = authKey_(); return !a || (k && String(k) === a); }
function pwHash_(salt, pw) { return stHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + pw, Utilities.Charset.UTF_8)); }
function login_(pw) {
  var p = PropertiesService.getScriptProperties(), cache = CacheService.getScriptCache();
  if (!p.getProperty('AUTH_KEY')) return { key: '' };
  var fails = +(cache.get('auth|fails') || 0);
  if (fails >= 5) return { error: 'ใส่รหัสผ่านผิดหลายครั้ง รอ 5 นาทีแล้วลองใหม่' };
  if (pwHash_(p.getProperty('AUTH_SALT'), pw) !== p.getProperty('AUTH_HASH')) {
    cache.put('auth|fails', String(fails + 1), 300);
    return { error: 'รหัสผ่านไม่ถูกต้อง' };
  }
  return { key: p.getProperty('AUTH_KEY') };
}
/** ตั้งรหัสผ่านครั้งแรก หรือเปลี่ยนรหัสผ่าน (ต้องเข้าสู่ระบบอยู่) เปลี่ยนแล้วเครื่องอื่นต้องเข้าสู่ระบบใหม่ */
function setPassword_(pw, k) {
  if (!authed_(k)) return { auth: 'required' };
  if (pw.length < 6) return { error: 'รหัสผ่านต้องยาวอย่างน้อย 6 ตัว' };
  var salt = Utilities.getUuid(), key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperties({ AUTH_SALT: salt, AUTH_HASH: pwHash_(salt, pw), AUTH_KEY: key });
  return { key: key };
}
