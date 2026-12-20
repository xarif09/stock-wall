/**
 * ตัวดึงราคาหุ้นจาก Yahoo Finance สำหรับ "กระดานกราฟหุ้น"
 * วิธีใช้: วางโค้ดนี้ใน script.new แล้ว Deploy > New deployment > Web app
 *          Execute as: Me, Who has access: Anyone แล้วคัดลอก URL ที่ลงท้ายด้วย /exec
 * เรียกใช้: .../exec?i=1d&s=PTT.BK,AAPL
 */
var RANGE = { '1m': '5d', '5m': '1mo', '15m': '1mo', '60m': '6mo', '1d': '2y', '1wk': '10y', '1mo': 'max' };
var MAX_BARS = 1200;
var CACHE_SECONDS = 45;

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.q) return json_(search_(String(p.q)));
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

  if (need.length) {
    var reqs = need.map(function (s) {
      return {
        url: 'https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(s) +
             '?interval=' + iv + '&range=' + RANGE[iv] + '&includePrePost=false',
        muteHttpExceptions: true
      };
    });
    var res = UrlFetchApp.fetchAll(reqs);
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
    var r = UrlFetchApp.fetch('https://query1.finance.yahoo.com/v1/finance/search?q=' + encodeURIComponent(q) +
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

/** กด Run ฟังก์ชันนี้ในหน้าแก้โค้ดเพื่อทดสอบและอนุญาตสิทธิ์ครั้งแรก */
function test() {
  var out = doGet({ parameter: { i: '1d', s: 'PTT.BK,AAPL' } }).getContent();
  Logger.log(out.slice(0, 400));
  Logger.log(JSON.stringify(search_('gunkul')).slice(0, 400));
}
