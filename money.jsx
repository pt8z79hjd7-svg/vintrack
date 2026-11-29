// === money.jsx — המקום היחיד באפליקציה לחישובי מע"מ, נטו ומרווח (סידור שלב ב', 29/11/2026) ===
// כללים: מחיר מכירה = כולל מע"מ · עלות = ללא מע"מ · מרווח = (מחיר÷VAT_M − עלות) ÷ (מחיר÷VAT_M).
// ערכי מחזור ב-Supabase נשמרים ללא מע"מ; disp() ממיר לתצוגה לפי הגדרת "כולל/ללא מע"מ" (window.vatMult מ-data-live).
// מקביל ל-money.py בצינור — שינוי שיעור מע"מ = לשנות בשני הקבצים.
(function () {
  const VAT_RATE = 0.18;
  const VAT_M = 1 + VAT_RATE;
  const num = (v) => Number(v) || 0;
  const net = (incl) => num(incl) / VAT_M;                       // כולל → נטו
  const incl = (n) => num(n) * VAT_M;                            // נטו → כולל
  const profit = (priceIncl, costNet) => net(priceIncl) - num(costNet);
  const margin = (priceIncl, costNet) => {                       // % על נטו, null כשאין מחיר/עלות
    const n = net(priceIncl);
    return n > 0 && num(costNet) > 0 ? (n - num(costNet)) / n * 100 : null;
  };
  // מחיר = עלות + מע"מ בדיוק → לא הוגדר מחיר מדף (CLAUDE.md #33)
  const isFakePrice = (priceIncl, costNet) => num(costNet) > 0 && num(priceIncl) > 0
    && Math.abs(num(priceIncl) - num(costNet) * VAT_M) < 0.05;
  const vatMult = () => (window.vatMult ? window.vatMult() : VAT_M);
  const disp = (storedNet) => num(storedNet) * vatMult();          // ערך שנשמר נטו → תצוגה
  const dispIncl = (valIncl) => num(valIncl) * vatMult() / VAT_M;  // ערך שנשמר כולל → תצוגה

  window.money = { VAT_RATE, VAT_M, net, incl, profit, margin, isFakePrice, disp, dispIncl, vatMult };
  window.VAT_M = VAT_M;
})();
