# กระดานกราฟหุ้น

หน้าเว็บดูกราฟหุ้นหลายตัวในจอเดียว (สูงสุด 24 กราฟ) มีแท่งเทียน, Volume, EMA 20/50/200, Bollinger Bands, RSI และ MACD

## แหล่งข้อมูล (ฟรีทั้งหมด)

| ประเภท | แหล่ง | ความสด |
| --- | --- | --- |
| คริปโต | Binance | เรียลไทม์ |
| หุ้นไทย | Yahoo Finance ผ่าน Apps Script | ดีเลย์ราว 15 นาที |
| หุ้นสหรัฐ ทองคำ ค่าเงิน | Yahoo Finance ผ่าน Apps Script | ใกล้เรียลไทม์ถึงดีเลย์เล็กน้อย |

## ราคาหุ้นอัปเดตอัตโนมัติ

GitHub Actions ดึงราคาจาก Yahoo Finance ทุกราว 10 นาที ตามรายชื่อในไฟล์ `symbols.txt` แล้วเก็บไว้ที่ branch `data`
อยากเพิ่มหรือลดหุ้น ให้แก้ `symbols.txt` แล้ว Commit (ช่วง 1 นาทีมีเฉพาะคริปโต)

## ตั้งค่าตัวดึงราคาของตัวเอง (ไม่บังคับ อัปเดตถี่ขึ้นและดูหุ้นตัวไหนก็ได้)

1. เปิด <https://script.new> แล้ววางโค้ดทั้งหมดจาก `Code.gs`
2. กด Run ฟังก์ชัน `test` หนึ่งครั้ง แล้วกดอนุญาตสิทธิ์
3. Deploy › New deployment › Web app: Execute as **Me**, Who has access **Anyone**
4. คัดลอก URL ที่ลงท้ายด้วย `/exec` ไปใส่ใน `config.js` (ใช้ได้ทุกเครื่อง) หรือกดปุ่ม "ตั้งค่า" ในหน้าเว็บ (เฉพาะเครื่องนั้น)

## รูปแบบชื่อหุ้น

- หุ้นไทย `SET:PTT` ดัชนี `SET:SET`
- หุ้นสหรัฐ `AAPL`
- คริปโต `BTCUSDT`
- ทองคำ `OANDA:XAUUSD` ค่าเงิน `FX:USDTHB`
- รหัส Yahoo ตรงๆ เช่น `^GSPC`, `GC=F`, `PTT.BK`

กราฟวาดด้วย [TradingView Lightweight Charts™](https://www.tradingview.com/lightweight-charts/) (Apache-2.0)
