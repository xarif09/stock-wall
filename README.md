# กระดานกราฟหุ้น

หน้าเว็บดูกราฟหุ้นหลายตัวในจอเดียว (สูงสุด 24 กราฟ) มีแท่งเทียน, Volume, EMA 20/50/200, Bollinger Bands, RSI และ MACD

## แหล่งข้อมูล (ฟรีทั้งหมด)

| ประเภท | แหล่ง | ความสด |
| --- | --- | --- |
| คริปโต | Binance | เรียลไทม์ |
| หุ้นไทย | Yahoo Finance ผ่าน Apps Script | ดีเลย์ราว 15 นาที |
| หุ้นสหรัฐ ทองคำ ค่าเงิน | Yahoo Finance ผ่าน Apps Script | ใกล้เรียลไทม์ถึงดีเลย์เล็กน้อย |

## ตั้งค่าตัวดึงราคา (ทำครั้งเดียว)

1. เปิด <https://script.new> แล้ววางโค้ดทั้งหมดจาก `Code.gs`
2. กด Run ฟังก์ชัน `test` หนึ่งครั้ง แล้วกดอนุญาตสิทธิ์
3. Deploy › New deployment › Web app: Execute as **Me**, Who has access **Anyone**
4. คัดลอก URL ที่ลงท้ายด้วย `/exec` ไปวางที่ปุ่ม "ตั้งค่า" ในหน้าเว็บ (เก็บไว้ในเบราว์เซอร์ของเครื่องนั้นเท่านั้น ไม่เผยแพร่ใน repository)

## รายชื่อหุ้นสำหรับช่องค้นหา

`catalog.json` เก็บรายชื่อหุ้นทั้งหมดของ SET, mai และตลาดสหรัฐ (Nasdaq, NYSE และอื่นๆ)
GitHub Actions สร้างใหม่ทุกวันจันทร์ จากรายชื่อทางการของตลาดหลักทรัพย์ฯ และ Nasdaq Trader
ส่วนคริปโตดึงรายชื่อคู่เหรียญจาก Binance ตอนเปิดหน้าเว็บ

## รูปแบบชื่อหุ้น

- หุ้นไทย `SET:PTT` ดัชนี `SET:SET`
- หุ้นสหรัฐ `AAPL`
- คริปโต `BTCUSDT`
- ทองคำ `OANDA:XAUUSD` ค่าเงิน `FX:USDTHB`
- รหัส Yahoo ตรงๆ เช่น `^GSPC`, `GC=F`, `PTT.BK`

กราฟวาดด้วย [TradingView Lightweight Charts™](https://www.tradingview.com/lightweight-charts/) (Apache-2.0)
