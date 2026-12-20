// api:  URL ของ Apps Script (ไม่บังคับ) ถ้าใส่ จะอัปเดตถี่ขึ้นและดูหุ้นตัวไหนก็ได้
// data: ที่เก็บไฟล์ราคาที่ GitHub Actions ดึงไว้อัตโนมัติ (ใช้เมื่อไม่ได้ใส่ api)
window.STOCK_WALL_CONFIG = {
  api: "",
  data: "https://raw.githubusercontent.com/xarif09/stock-wall/data"
};
