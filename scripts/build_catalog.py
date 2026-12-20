"""สร้างไฟล์ catalog.json: รายชื่อหุ้นทั้งหมดของตลาดไทย (SET, mai) และสหรัฐ (Nasdaq, NYSE และอื่นๆ)
ใช้สำหรับช่องค้นหาในหน้าเว็บ รันโดย GitHub Actions สัปดาห์ละครั้ง ใช้เฉพาะ Python มาตรฐาน
ถ้าแหล่งไหนดึงไม่ได้ จะเก็บรายชื่อเดิมของแหล่งนั้นไว้
"""
import html, json, re, sys, time, urllib.request

OUT = "catalog.json"
UA = "stock-wall-catalog/1.0 (+https://github.com/xarif09/stock-wall)"
US_EXCH = {"A": "NYSE American", "N": "NYSE", "P": "NYSE Arca", "Z": "Cboe", "V": "IEX"}


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode("utf-8", "replace")


def clean_name(n):
    n = n.split(" - ")[0]
    n = re.sub(r"\s+(Common Stock|Ordinary Shares|Class [A-Z] (Common Stock|Ordinary Shares)|American Depositary Shares.*)$", "", n, flags=re.I)
    return n.strip()


def us():
    out = []
    rows = get("https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt").splitlines()[1:]
    for line in rows:
        f = line.split("|")
        if len(f) < 7 or line.startswith("File Creation") or f[3] == "Y":
            continue
        out.append([f[0], clean_name(f[1]), "Nasdaq"])
    rows = get("https://www.nasdaqtrader.com/dynamic/SymDir/otherlisted.txt").splitlines()[1:]
    for line in rows:
        f = line.split("|")
        if len(f) < 7 or line.startswith("File Creation") or f[6] == "Y":
            continue
        sym = f[0]
        if "$" in sym:          # หุ้นบุริมสิทธิ์ ข้าม
            continue
        out.append([sym.replace(".", "-"), clean_name(f[1]), US_EXCH.get(f[2], f[2])])
    return out


def thai():
    # แหล่งที่ 1: รายชื่อบริษัทจดทะเบียนของตลาดหลักทรัพย์ฯ (ไฟล์ตาราง HTML)
    try:
        page = get("https://www.set.or.th/dat/eod/listedcompany/static/listedCompanies_en_US.xls")
        out = []
        for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", page, flags=re.S | re.I):
            cells = [html.unescape(re.sub(r"<[^>]+>", "", c)).strip() for c in re.findall(r"<td[^>]*>(.*?)</td>", tr, flags=re.S | re.I)]
            if len(cells) >= 3 and re.fullmatch(r"[A-Z0-9&\-]{1,10}", cells[0]) and cells[2] in ("SET", "mai"):
                out.append([cells[0], cells[1], cells[2], cells[3] if len(cells) > 4 else "", cells[4] if len(cells) > 4 else ""])
        if len(out) > 300:
            return out
        print(f"thai source 1: only {len(out)} rows")
    except Exception as e:
        print("thai source 1 failed:", e)
    # แหล่งที่ 2: ข้อมูลรายชื่อหลักทรัพย์ที่หน้าเว็บตลาดหลักทรัพย์ฯ ใช้
    try:
        d = json.loads(get("https://www.set.or.th/api/set/stock/list"))
        out = [[x["symbol"], x.get("nameEN") or x.get("nameTH") or "", x.get("market", ""), x.get("industry", ""), x.get("sector", "")]
               for x in d.get("securitySymbols", []) if x.get("securityType") in (None, "S")]
        if len(out) > 300:
            return out
        print(f"thai source 2: only {len(out)} rows")
    except Exception as e:
        print("thai source 2 failed:", e)
    return None


try:
    with open(OUT, encoding="utf-8") as f:
        old = json.load(f)
except Exception:
    old = {}

result = {"at": int(time.time())}
for key, fn in (("th", thai), ("us", us)):
    try:
        rows = fn()
    except Exception as e:
        print(f"{key} failed:", e)
        rows = None
    if rows:
        rows = sorted({r[0]: r for r in rows}.values())
        print(f"{key}: {len(rows)} symbols")
        result[key] = rows
    else:
        print(f"{key}: keeping previous list ({len(old.get(key, []))})")
        result[key] = old.get(key, [])

if not result["th"] and not result["us"]:
    sys.exit("no data from any source")
with open(OUT, "w", encoding="utf-8") as f:
    json.dump(result, f, ensure_ascii=False, separators=(",", ":"))
