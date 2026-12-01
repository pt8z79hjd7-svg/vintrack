// === טעינת נתונים חיים מ-Supabase והתאמתם לשמות שהמסכים מצפים להם ===
// מחליף את data.jsx (הדמה). window.loadAllData() נקרא אחרי התחברות, לפני הרינדור.

const CATMAP = {
  'יין אדום': 'red', 'יין לבן': 'white', 'יין רוזה': 'rose', 'שמפניה': 'sparkle',
  'ויסקי': 'whisky', 'וודקה': 'vodka', "ג'ין": 'gin', 'רום': 'rum',
  'טקילה': 'tequila', 'ליקר': 'liqueur', 'בירה': 'beer', 'אחר': 'other',
};
const HEB_MON = { '01':'ינו','02':'פבר','03':'מרץ','04':'אפר','05':'מאי','06':'יונ',
                  '07':'יול','08':'אוג','09':'ספט','10':'אוק','11':'נוב','12':'דצמ' };
const mlabel = (m) => { const [y, mo] = String(m || '').split('-'); return `${HEB_MON[mo] || mo} ${y || ''}`.trim(); };
const n = (x) => Number(x) || 0;

// ─── נרמול עברי לפריטים כלליים (05) — זהה ל-norm_he ב-generic_match.py ───
// lowercase, הסרת ו/י, הסרת כל רווח. חייב להישאר מסונכרן עם צד ה-Python.
const _normGeneric = (s) => String(s || '').toLowerCase().replace(/[וי]/g, '').replace(/\s+/g, '');
// נרמול לקוחות-חיצוניים: lowercase + הסרת רווחים בלבד. ⚠️ לא מסירים ו/י! (זהה ל-external_match.norm_he ב-Python).
// בעבר השתמשנו ב-_normGeneric ש'וולט'→'לט' תפס פלטר/אלטמן/ליטאי — באג שהחריג מכירות אמיתיות.
const _normExt = (s) => String(s || '').toLowerCase().replace(/\s+/g, '');
const _COOLING_WORDS = ['קירור', 'קר', 'מקרר', 'קרה', 'קרר'];

// ─── זיהוי גודל אריזה לבירות מתוך שם המוצר ───
const detectPackSize = (name) => {
  const s = String(name || '');
  if (s.includes('ארגז'))    return { units: 24, label: 'ארגז' };
  if (s.includes('שישייה'))  return { units: 6,  label: 'שישייה' };
  if (s.includes('רביעייה')) return { units: 4,  label: 'רביעייה' };
  return { units: 1, label: 'בודד' };
};

// גודל-ארגז להזמנות (port של guess_case_size בפייתון): בירה 500מ״ל=20, בירה=24, אחר=6.
// fallback בלבד — כשאין case_size מהצינור (ORDER_RECS).
window.guessCaseSize = (name) => {
  const s = String(name || '');
  const isBeer = /בירה|לאגר|אייל|סטאוט|פילזנר|פחית/.test(s) ||
    /קרלסברג|הייניקן|גולדסטאר|מכבי|טובורג|אלכסנדר|פאולנר|נגב|מלכה|גינס|סטלה|ברוקלין|בודוויזר|קורונה|1664|ארדינגר|פרוני|ווייהנשטפן|אסאהי|בזלת|מיתוס/.test(s);
  if (!isBeer) return 6;
  if (/500|0\.5/.test(s)) return 20;
  return 24;
};

// אתחול גלובלים ריקים — כדי שאף מסך לא יקרוס לפני שהנתונים נטענים
Object.assign(window, {
  BRANCHES: [
    { id: 'mikado', name: 'מיקדו', color: 'oklch(0.52 0.10 220)' },
    { id: 'kohav', name: 'כוכב הצפון', color: 'oklch(0.62 0.14 60)' },
  ],
  CATEGORIES: [{ id: 'all', label: 'הכל' }], SUPPLIERS: [], PRODUCTS: [],
  MONTHLY: [], DAILY_SAMPLE: {}, DAILY_BY_DATE: {}, DAILY_DETAILS: {},
  ORDERS: [], TRANSFERS: [], PROMOTIONS: [],
  ACTIVITY: [], INVENTORY_VALUE_BY_MONTH: [], INVENTORY_VALUE_TOTAL: { value: 0, mikado: 0, kohav: 0 },
  PAST_ORDERS: {}, LAST_RECEIVED: {}, SENT_ORDERS: [], ORDER_RECS: {},
  APPROVED_PRODUCTS: new Set(),
  PROMO_CATEGORIES: [], PROMO_BY_BARCODE: {},
  SETTINGS: { profitTarget: 25, defaultMin: 3, categoryMin: {}, showInclVat: true },
  FINANCE: { byMonth: {}, current: { totalExpense: 0, totalIncome: 0, grossProfit: 0, revenue: 0, netProfit: 0, netMargin: 0 } },
  EMPLOYEES: [], EMPLOYEE_HOURS: {}, GENERIC_PRODUCTS: [], EXTERNAL_CLIENTS: [],
  SUPPLIER_PURCHASES: { byMonth: {}, all: [] }, SUPPLIER_TERMS: [],
  BARCODE_ALIAS: {},
  VARIANT_GROUPS: [], VARIANT_BY_BARCODE: {},
});

// Supabase PostgREST max_rows = 1000. טוענים בדפים עד שנגמר.
async function fetchAll(table, select = '*', opts = {}) {
  const sb = window.sb;
  const PAGE = 1000;
  let all = [], offset = 0;
  while (true) {
    let q = sb.from(table).select(select).range(offset, offset + PAGE - 1);
    if (opts.order) q = q.order(opts.order, { ascending: opts.asc ?? true });
    const { data, error } = await q;
    if (error) { console.warn(`fetchAll(${table}):`, error.message); break; }
    if (!data || data.length === 0) break;
    all = all.concat(data);
    if (data.length < PAGE) break;   // last page
    offset += PAGE;
  }
  return all;
}

async function loadAllData() {
  const sb = window.sb;
  const [products, monR, dayR, invRows, dealRows, transRows, ordRows, detR, appR, pcatR, ppromoR, setR, finR, empR, empHoursR, genR, extR, spR, supR, sentR, variantsCfg] = await Promise.all([
    fetchAll('products'),
    sb.from('monthly_summary').select('*'),
    sb.from('daily_summary').select('*').order('summary_date', { ascending: false }),
    fetchAll('supplier_inventory'),
    fetchAll('import_deals'),
    fetchAll('transfers'),
    fetchAll('order_recommendations'),
    sb.from('daily_details').select('*').order('summary_date', { ascending: false }).limit(60),
    sb.from('product_approvals').select('barcode'),
    sb.from('promo_categories').select('*').order('price_total'),
    sb.from('product_promos').select('*'),
    sb.from('settings').select('key,value').neq('key', 'product_monthly'),  // הגדרות גלובליות; product_monthly (~270KB) נטען בעצלתיים בכרטיס מוצר. (יעד רווח, מינ׳ לפי קטגוריה) — graceful אם הטבלה חסרה
    sb.from('monthly_finance').select('*'),    // הוצאות + הכנסות חוץ-קופה — graceful אם הטבלה חסרה
    sb.from('employees').select('*').eq('is_active', true).order('name'),  // עובדים פעילים — graceful אם הטבלה חסרה
    sb.from('employee_hours').select('*'),     // שעות לפי חודש — graceful אם הטבלה חסרה
    sb.from('generic_products').select('*').eq('is_active', true),  // פריטים כלליים (05) — graceful אם הטבלה חסרה
    sb.from('external_clients').select('*').eq('is_active', true),   // לקוחות חיצוניים (וולט/תן ביס/פורטונה) — graceful אם הטבלה חסרה
    sb.from('supplier_purchases').select('*'),   // רכש לפי ספק×חודש (נכתב ע"י הצינור) — graceful אם הטבלה חסרה
    sb.from('suppliers').select('*'),            // תנאי תשלום לספקים (מנוהל-אפליקציה) — graceful אם הטבלה חסרה
    sb.from('sent_orders').select('*').order('sent_at', { ascending: false }).limit(120),  // הזמנות שנשלחו — graceful אם הטבלה חסרה
    fetch('product_variants.json?v=' + Date.now()).then(r => r.ok ? r.json() : null).catch(() => null),  // קבוצות-גרסאות: ברקודים נפרדים שמייצגים אותו מוצר (שונה גודל/כשרות/וינטג')
  ]);

  // ─── אזהרה על טבלאות שנכשלו בטעינה (במקום silent || []) ───
  const _failedTables = [];
  [['monthly_summary', monR], ['daily_summary', dayR], ['daily_details', detR],
   ['product_approvals', appR], ['promo_categories', pcatR], ['product_promos', ppromoR],
   ['settings', setR], ['monthly_finance', finR], ['employees', empR], ['employee_hours', empHoursR],
  ].forEach(([name, res]) => {
    if (res && res.error) _failedTables.push(`${name}: ${res.error.message || res.error.code || 'unknown'}`);
  });
  if (_failedTables.length) {
    console.warn('[VinTrack] טבלאות שנכשלו בטעינה:', _failedTables);
    if (window.toast?.warn) window.toast.warn(`טעינה חלקית: ${_failedTables.length} טבלאות נכשלו (פתח קונסול)`, 5000);
  }
  // generic_products — טבלה אופציונלית/תוספתית: כשל (למשל טרם הורצה ה-SQL) נרשם לקונסול בלבד, ללא אזהרה מטרידה
  if (genR && genR.error) console.warn('[VinTrack] generic_products לא נטענה (אופציונלי):', genR.error.message || genR.error.code || 'unknown');
  if (extR && extR.error) console.warn('[VinTrack] external_clients לא נטענה (אופציונלי):', extR.error.message || extR.error.code || 'unknown');
  if (spR && spR.error) console.warn('[VinTrack] supplier_purchases לא נטענה (אופציונלי):', spR.error.message || spR.error.code || 'unknown');
  if (supR && supR.error) console.warn('[VinTrack] suppliers לא נטענה (אופציונלי):', supR.error.message || supR.error.code || 'unknown');

  // ─── מבצעי לקוחות (סוגי מבצעים + שיוך לכל מוצר) ───
  const PROMO_CATEGORIES = (pcatR.data || []).map((c) => {
    const u = n(c.units), pt = n(c.price_total), up = u > 0 ? pt / u : 0;
    return { id: c.id, name: c.name, units: u, price_total: pt,
             unit_price: up, unit_price_net: money.net(up), active: c.active !== false };
  });
  const PROMO_BY_BARCODE = {};
  (ppromoR.data || []).forEach((r) => {
    const u = n(r.units), pt = n(r.price_total), up = u > 0 ? pt / u : 0;
    PROMO_BY_BARCODE[String(r.barcode)] = {
      id: r.promo_id, name: r.promo_name, units: u, price_total: pt,
      unit_price: up,            // מחיר ליחידה כולל מע"מ
      unit_price_net: money.net(up), // נטו (להשוואה ל-effective_sell_price ולעלות)
    };
  });

  const BRANCHES = [
    { id: 'mikado', name: 'מיקדו', color: 'oklch(0.52 0.10 220)' },
    { id: 'kohav', name: 'כוכב הצפון', color: 'oklch(0.62 0.14 60)' },
  ];

  const PRODUCTS = products.map((p) => {
    const _cat = CATMAP[p.category] || 'other';
    const _pack = _cat === 'beer' ? detectPackSize(p.name) : { units: 1, label: '' };
    return {
      id: p.barcode || p.id,
      sku: p.barcode || '',
      name: p.name,
      cat: _cat,
      catLabel: p.category || 'אחר',
      supplier: p.supplier || 'לא ידוע',
      cost: n(p.cost_price),
      price: n(p.sell_price),
      stock: { mikado: n(p.stock_mikado), kohav: n(p.stock_kochav) },
      total: n(p.stock_mikado) + n(p.stock_kochav),
      parallel: p.has_parallel ? {
        sku: p.parallel_barcode || '', supplier: p.parallel_supplier || '',
        cost: n(p.parallel_cost),
        stock: { mikado: n(p.parallel_stock_mikado), kohav: n(p.parallel_stock_kochav) },
        unify: p.parallel_unify_sales || false,
      } : null,
      extra: p.extra_barcodes || [],
      weekly: n(p.weekly_velocity),
      // מרווח על נטו במחיר המדף (money.margin). profit_margin ב-DB = מרווח במחיר *מבצע* למוצרי-מבצע — לא להציג אותו כמרווח.
      margin: Math.round((money.margin(n(p.sell_price), n(p.cost_price)) || 0) * 10) / 10,
      is_promo: !!p.is_promo,
      min_stock: n(p.min_stock),
      effective_sell_price: p.effective_sell_price != null ? n(p.effective_sell_price) : null,
      // ימים מאז מכירה אחרונה — null כשאין נתון (העמודה טרם קיימת / מוצר שמעולם לא נמכר)
      last_sale_date: p.last_sale_date || null,
      days_since_sale: p.last_sale_date
        ? Math.floor((Date.now() - new Date(p.last_sale_date).getTime()) / 86400000)
        : null,
      promo: PROMO_BY_BARCODE[String(p.barcode)] || null,
      created_at: p.created_at || '',
      updated_at: p.updated_at || '',
      units_per_pack: _pack.units,
      pack_label: _pack.label,
    };
  });

  // ─── פריטים כלליים (ברקוד 05) — מרשם + סינתזה למוצרים ───
  // match_terms מנורמלים מראש כדי ש-window.matchGeneric יהיה זול. עלות מנוהלת מהאפליקציה.
  const GENERIC_PRODUCTS = (genR && genR.data ? genR.data : []).map((g) => {
    let terms = g.match_terms || [];
    if (typeof terms === 'string') { try { terms = JSON.parse(terms); } catch { terms = []; } }
    if (!Array.isArray(terms)) terms = [];
    const _normTerms = terms.map((t) => _normGeneric(t)).filter(Boolean);
    return {
      id: g.id, name: g.name, category: g.category || 'אחר',
      match_terms: terms, _normTerms,
      cost: n(g.cost), supplier: g.supplier || '',
      track_stock: !!g.track_stock,
      stock_mikado: n(g.stock_mikado), stock_kohav: n(g.stock_kohav),
      is_active: g.is_active !== false,
      weekly_qty: n(g.weekly_qty), month_qty: n(g.month_qty),
      month_revenue: n(g.month_revenue), month_profit: n(g.month_profit),
      updated_at: g.updated_at || '',
    };
  });

  // סינתזה לצורת-מוצר → מופיעים במלאי/מכירות באופן טבעי (sku ייחודי 'GEN-…', ללא נתיב כתיבה ל-products)
  GENERIC_PRODUCTS.forEach((g) => {
    const avgIncl = g.month_qty > 0 ? (g.month_revenue / g.month_qty) : 0;   // מחיר ממוצע כולל מע"מ
    const revExcl = money.net(g.month_revenue);
    const margin = revExcl > 0 ? Math.round((g.month_profit / revExcl) * 100) : 0;
    PRODUCTS.push({
      id: 'GEN-' + g.id,
      sku: 'GEN-' + String(g.id).slice(0, 8),
      name: g.name,
      cat: 'generic',
      catLabel: g.category,
      supplier: g.supplier || 'פריט כללי',
      cost: g.cost,
      price: avgIncl,
      stock: { mikado: g.stock_mikado, kohav: g.stock_kohav },
      total: g.track_stock ? (g.stock_mikado + g.stock_kohav) : 0,
      parallel: null,
      extra: [],
      weekly: g.weekly_qty,
      margin,
      is_promo: false,
      min_stock: 0,
      effective_sell_price: null,
      promo: null,
      created_at: '',
      updated_at: g.updated_at,
      units_per_pack: 1,
      pack_label: '',
      isGeneric: true,
      genId: g.id,
      trackStock: !!g.track_stock,
      matchTerms: g.match_terms || [],
      monthRevenue: g.month_revenue,
      monthProfit: g.month_profit,
    });
  });

  // ─── לקוחות חיצוניים (וולט / תן ביס / פורטונה) — זיהוי לפי "לקוח_ספק", הפרדה מ-KPI ───
  // match_terms מנורמלים מראש ל-window.matchExternal. סטטיסטיקות נכתבות ע"י הצינור (PATCH).
  const EXTERNAL_CLIENTS = (extR && extR.data ? extR.data : []).map((c) => {
    let terms = c.match_terms || [];
    if (typeof terms === 'string') { try { terms = JSON.parse(terms); } catch { terms = []; } }
    if (!Array.isArray(terms)) terms = [];
    const _normTerms = terms.map((t) => _normExt(t)).filter(Boolean);
    return {
      id: c.id, name: c.name, match_terms: terms, _normTerms,
      kind: c.kind || 'delivery',
      commission_pct: n(c.commission_pct),
      pays_at_cost: !!c.pays_at_cost,
      open_account: !!c.open_account,
      payment_terms: c.payment_terms || '',
      is_active: c.is_active !== false,
      month_qty: n(c.month_qty), month_retail_incl: n(c.month_retail_incl),
      month_cost: n(c.month_cost), month_expected_net: n(c.month_expected_net),
      updated_at: c.updated_at || '',
    };
  });

  // ─── רכש וחבות לפי ספק (חודש×ספק) + תנאי תשלום ───
  // SUPPLIER_TERMS = [{name, payment_terms_days, match_terms, _normTerms, active, notes}] — מנוהל-אפליקציה.
  // match_terms מנורמלים מראש ל-window.matchSupplier (שמות בת.מ. רכש = שמות מלאים/וריאנטים → קנוני).
  // SUPPLIER_PURCHASES.byMonth[month] = [{supplier, amount_incl,...}] ממוין יורד; .all = הכל.
  const SUPPLIER_TERMS = ((supR && supR.data) || []).map((s) => {
    let terms = s.match_terms || [];
    if (typeof terms === 'string') { try { terms = JSON.parse(terms); } catch { terms = []; } }
    if (!Array.isArray(terms)) terms = [];
    const _normTerms = terms.map((t) => _normGeneric(t)).filter(Boolean);
    let odays = s.order_days || [];
    if (typeof odays === 'string') { try { odays = JSON.parse(odays); } catch { odays = []; } }
    if (!Array.isArray(odays)) odays = [];
    return {
      name: s.name, payment_terms_days: n(s.payment_terms_days) || 30,
      match_terms: terms, _normTerms,
      active: s.active !== false, notes: s.notes || '',
      // לוח-זמנים (B1): ימי-הזמנה (Python weekday: שני=0..ראשון=6), טקסטים, סוכן
      order_days: odays.map(Number), order_text: s.order_text || '',
      delivery_text: s.delivery_text || '', order_via: s.order_via || '',
      agent_name: s.agent_name || '', agent_phone: s.agent_phone || '',
    };
  });
  const SUPPLIER_PURCHASES = { byMonth: {}, all: [] };
  ((spR && spR.data) || []).forEach((r) => {
    if (!r.month || !r.supplier) return;
    const rec = {
      month: r.month, month_label: r.month_label || mlabel(r.month), supplier: r.supplier,
      amount_incl: n(r.amount_incl), amount_excl: n(r.amount_excl), units: n(r.units),
      incl_mikado: n(r.incl_mikado), incl_kochav: n(r.incl_kochav),
      doc_count: n(r.doc_count), is_current: !!r.is_current,
    };
    SUPPLIER_PURCHASES.all.push(rec);
    (SUPPLIER_PURCHASES.byMonth[rec.month] = SUPPLIER_PURCHASES.byMonth[rec.month] || []).push(rec);
  });
  Object.keys(SUPPLIER_PURCHASES.byMonth).forEach((m) => {
    SUPPLIER_PURCHASES.byMonth[m].sort((a, b) => b.amount_incl - a.amount_incl);
  });

  // קטגוריות (לפי הקיימות בפועל)
  const seenCat = {};
  const CATEGORIES = [{ id: 'all', label: 'הכל' }];
  products.forEach((p) => {
    const id = CATMAP[p.category] || 'other';
    if (p.category && !seenCat[id]) { seenCat[id] = 1; CATEGORIES.push({ id, label: p.category }); }
  });

  // ספקים (id = שם)
  const supCount = {};
  products.forEach((p) => { if (p.supplier) supCount[p.supplier] = (supCount[p.supplier] || 0) + 1; });
  const SUPPLIERS = Object.keys(supCount).map((s) => ({ id: s, name: s, lead: '', items: supCount[s] }));

  // חודשי
  const curMonth = new Date().toISOString().slice(0, 7);
  const MONTHLY = (monR.data || [])
    .sort((a, b) => String(a.month).localeCompare(String(b.month)))
    .map((r) => ({
      month: r.month, m: mlabel(r.month), total: n(r.revenue_total), mikado: n(r.revenue_mikado), kohav: n(r.revenue_kochav),
      profit: n(r.profit_est), margin: n(r.margin_pct), days: n(r.days_active),
      purchases: n(r.purchases),
      extra: n(r.additional_income), current: r.month === curMonth,
    }));

  // יומי — כל הימים, לבחירה לפי תאריך
  const dailyRows = dayR.data || [];
  const mkDay = (r) => ({
    date: r.summary_date || '', total: n(r.revenue_total), mikado: n(r.revenue_mikado),
    kohav: n(r.revenue_kochav), profit: n(r.profit_est), margin: n(r.margin_pct),
    salesLines: n(r.sales_lines), lines: [],
  });
  const DAILY_BY_DATE = {};
  dailyRows.forEach((r) => { if (r.summary_date) DAILY_BY_DATE[r.summary_date] = mkDay(r); });
  const DAILY_SAMPLE = dailyRows[0] ? mkDay(dailyRows[0])
    : { date: '', total: 0, mikado: 0, kohav: 0, profit: 0, margin: 0, salesLines: 0, lines: [] };

  // שווי מלאי לפי ספק/חודש (+ פיצול סניפים לחודש האחרון — לפס ה-KPI העליון)
  const invMap = {};
  const invBranch = {};   // month -> {value, mikado, kohav}
  (invRows || []).forEach((r) => {
    if (!invMap[r.month]) invMap[r.month] = { m: mlabel(r.month), values: {} };
    invMap[r.month].values[r.supplier] = n(r.value);
    if (!invBranch[r.month]) invBranch[r.month] = { value: 0, mikado: 0, kohav: 0 };
    invBranch[r.month].value += n(r.value);
    invBranch[r.month].mikado += n(r.value_mikado);
    invBranch[r.month].kohav += n(r.value_kochav);
  });
  const _invMonths = Object.keys(invMap).sort();
  const INVENTORY_VALUE_BY_MONTH = _invMonths.map((k) => invMap[k]);
  const _lastInvMonth = _invMonths[_invMonths.length - 1];
  const INVENTORY_VALUE_TOTAL = _lastInvMonth ? invBranch[_lastInvMonth] : { value: 0, mikado: 0, kohav: 0 };

  // מבצעים
  const PROMOTIONS = (dealRows || []).map((d) => ({
    id: d.id, supplier: d.supplier || '', title: d.title || d.product_name || '', ends: d.valid_until || '',
    items: 0, barcode: d.barcode || '',
    deal_cost: d.deal_cost || 0, regular_cost: d.regular_cost || 0, sell_price: d.sell_price || 0,
    discount: (d.regular_cost && d.deal_cost) ? Math.round((1 - d.deal_cost / d.regular_cost) * 100) : 0,
    min_quantity: n(d.min_quantity) || 0,
    notes: d.notes || '', is_active: d.is_active !== false,
  }));

  // העברות
  const stMap = { 'ממתין': 'pending', 'בוצע': 'completed', 'בוטל': 'cancelled' };
  const TRANSFERS = (transRows || []).map((t, i) => ({
    id: 'T-' + (i + 1), from: t.from_branch === 'מיקדו' ? 'mikado' : 'kohav',
    to: t.to_branch === 'מיקדו' ? 'mikado' : 'kohav', items: 1, units: n(t.quantity),
    status: stMap[t.status] || 'pending', tone: t.status === 'בוצע' ? 'ok' : 'warn',
    date: '', user: '', name: t.product_name,
  }));

  // הזמנות (קיבוץ המלצות לפי ספק)
  const ordBySup = {};
  (ordRows || []).forEach((o) => { (ordBySup[o.supplier] = ordBySup[o.supplier] || []).push(o); });
  const ORDERS = Object.keys(ordBySup).map((sup, i) => ({
    id: '#' + (5100 + i), supplier: sup, branch: 'both', date: '', eta: '',
    items: ordBySup[sup].length, sum: 0, status: 'pending', tone: 'warn',
  }));

  // ─── ORDER_RECS (B1): המלצות הזמנה ממופתחות לפי ברקוד מנורמל ───
  // מקור: order_recommendations מהצינור (velocity-based). שימוש: badge ימי-מלאי,
  // עמודת "הצעה" חכמה, "מלא לפי המלצה", ועיגול-ארגז בבונה ההזמנות.
  const _nbc = (b) => String(b || '').replace(/\D/g, '').replace(/^0+/, '');
  const ORDER_RECS = {};
  (ordRows || []).forEach((o) => {
    const k = _nbc(o.barcode);
    if (!k) return;
    ORDER_RECS[k] = {
      order_qty: n(o.recommended_qty) || n(o.order_qty), weekly: n(o.weekly),
      case_size: n(o.case_size) || 6, urgency: o.urgency || 'בינוני', supplier: o.supplier || '',
    };
  });

  // ─── PAST_ORDERS + LAST_RECEIVED אמיתיים מ-sent_orders (B1) ───
  // PAST_ORDERS[supplier] = [{id, date, items:[{sku,qty,name,cost}], total, status, db_id}]
  // sku = ברקוד (= product.id באפליקציה) → "שכפל אחרונה" עובד ישירות.
  const PAST_ORDERS = {};
  const SENT_ORDERS = [];
  (((sentR && sentR.data) || [])).forEach((o) => {
    let its = o.items || [];
    if (typeof its === 'string') { try { its = JSON.parse(its); } catch { its = []; } }
    if (!Array.isArray(its)) its = [];
    const rec = {
      id: 'SO-' + String(o.id || '').slice(0, 8), db_id: o.id,
      supplier: o.supplier || '', branch: o.branch || 'both',
      date: o.sent_at ? String(o.sent_at).slice(0, 10) : '',
      sent_at: o.sent_at || null, received_at: o.received_at || null,
      status: o.status || 'נשלחה', notes: o.notes || '',
      items: its.map((x) => ({ sku: x.barcode || x.sku || '', qty: n(x.qty), name: x.name || '', cost: n(x.cost) })),
      total: n(o.total_excl),
    };
    SENT_ORDERS.push(rec);
    (PAST_ORDERS[rec.supplier] = PAST_ORDERS[rec.supplier] || []).push(rec);
  });
  const LAST_RECEIVED = {};
  SENT_ORDERS.forEach((o) => {
    if (o.status !== 'התקבלה') return;
    if (!LAST_RECEIVED[o.supplier]) {
      LAST_RECEIVED[o.supplier] = {
        date: o.received_at ? String(o.received_at).slice(0, 10) : o.date,
        total: Math.round(o.total), items: o.items.length,
      };
    }
  });

  // פרטי יום מורחבים (מובילים, 05, הנחות, חריגות, חדשים) — לטאב Daily
  const DAILY_DETAILS = {};
  (detR.data || []).forEach((r) => {
    if (!r.summary_date) return;
    const _jp = (v) => { try { return typeof v === 'string' ? JSON.parse(v) : (v || []); } catch { return []; } };
    DAILY_DETAILS[r.summary_date] = {
      top_sellers: _jp(r.top_sellers),
      generic_05: _jp(r.generic_05),
      club_discount_summary: typeof r.club_discount_summary === 'string' ? JSON.parse(r.club_discount_summary || '{}') : (r.club_discount_summary || {}),
      discount_anomalies: _jp(r.discount_anomalies),
      price_anomalies: _jp(r.price_anomalies),
      new_products: _jp(r.new_products),
      promo_stats: typeof r.promo_stats === 'string' ? JSON.parse(r.promo_stats || '{}') : (r.promo_stats || {}),
      incoming_purchases: _jp(r.incoming_purchases),
      incoming_transfers: _jp(r.incoming_transfers),
      cashier_stats: _jp(r.cashier_stats),
      returns: _jp(r.returns),
      returns_count: n(r.returns_count),
      returns_net_total: n(r.returns_net_total),
      total_revenue: n(r.total_revenue),
      receipts: n(r.receipts),
      avg_basket: n(r.avg_basket),
      purchase_count: n(r.purchase_count),
      transfer_count: n(r.transfer_count),
      external_clients: _jp(r.external_clients),
      coupons: _jp(r.coupons),
      coupons_count: n(r.coupons_count),
      coupons_cost_excl: n(r.coupons_cost_excl),
      coupons_value_incl: n(r.coupons_value_incl),
    };
  });

  // אישורי מוצרים — Set של ברקודים שאושרו (טבלה נפרדת, לא מושפעת מ-DELETE+INSERT)
  const APPROVED_PRODUCTS = new Set((appR.data || []).map(r => r.barcode));

  // ─── הגדרות גלובליות (settings: key→value jsonb) ───
  // נטען מ-Supabase; אם הטבלה חסרה (setR.error) — fallback ל-localStorage כדי שהמכשיר הראשי עדיין יעבוד.
  let ALERTS_LIVE = null;  // התראות מהצינור (settings['alerts_live']) — הנחות ספק שלא הוקלדו
  let COVERAGE_ATTENTION = [];  // ימים חסרים/חלקיים מול הקופה (settings['daily_coverage'].attention)
  let HEALTH_LIVE = null;      // בדיקות-אמת מהמחזור (settings['health_live'], health_check.py)
  let MERGE_CANDIDATES = null; // "אותו מוצר, ברקוד אחר" (settings['merge_candidates'], merge_candidates.py)
  let MERGE_DECISIONS = null;  // אישור/דחייה מהאפליקציה (settings['merge_decisions']) → product_merges.json במחזור
  let REGISTER_PRICES = null;  // מחיר מדף בקופה לכל ברקוד (settings['register_prices'], register_prices.py)
  let PRICE_HISTORY = null;  // שינויי מחיר/עלות מהאפליקציה (settings['price_history'], נכתב ע"י pull_from_supabase)
  let CLUB_LIVE = null;    // חברי מועדון (settings['club_live'], נכתב ע"י club_members.py)
  let BONUS_LIVE = null;   // בונוס צוות לפי סכום-קבלה (settings['bonus_live'], נכתב ע"י הצינור)
  let FIXED_EXPENSES = []; // הוצאות קבועות (settings['fixed_expenses'], נערך בהגדרות ← כספים)
  let PAYMENT_MODEL = null; // מודל תשלום לספקים לתזרים (settings['payment_model'], אופציונלי)
  let DELIVERY_COGS = {};   // עלות סחורה שנשלחה בוולט/תן-ביס לחודש (settings['delivery_cogs'], delivery_cogs.py)
  let PAYROLL_DEFAULTS = {}; // ברירות מחדל לשכר (settings['payroll_defaults'] = {monthly_bonus: {employee_id: ₪}})
  let PAYROLL_ACTUAL = {};  // עלות-מעסיק בפועל מתלושים לחודש (settings['payroll_actual'].months) — גוברת על המודל
  const SETTINGS = { profitTarget: 25, defaultMin: 3, categoryMin: {}, showInclVat: true };
  const setRows = (setR && setR.data) ? setR.data : [];
  if (setRows.length) {
    setRows.forEach((r) => {
      if (r.key === 'profit_target') SETTINGS.profitTarget = n(r.value) || 25;
      else if (r.key === 'default_min') SETTINGS.defaultMin = n(r.value) || 3;
      else if (r.key === 'show_incl_vat') SETTINGS.showInclVat = (r.value === true || r.value === 'true' || r.value === 1);
      else if (r.key === 'bonus_live') {
        let bv = r.value;
        try { if (typeof bv === 'string') bv = JSON.parse(bv); } catch { bv = null; }
        if (bv && typeof bv === 'object' && bv.months) BONUS_LIVE = bv;
      }
      else if (r.key === 'alerts_live' || r.key === 'daily_coverage') {
        let av = r.value;
        try { if (typeof av === 'string') av = JSON.parse(av); } catch { av = null; }
        if (av && typeof av === 'object') {
          if (r.key === 'alerts_live') ALERTS_LIVE = av;
          else if (Array.isArray(av.attention)) COVERAGE_ATTENTION = av.attention;
        }
      }
      else if (r.key === 'health_live') {
        let hv = r.value;
        try { if (typeof hv === 'string') hv = JSON.parse(hv); } catch { hv = null; }
        if (hv && Array.isArray(hv.checks)) HEALTH_LIVE = hv;
      }
      else if (r.key === 'merge_candidates' || r.key === 'merge_decisions') {
        let mv = r.value;
        try { if (typeof mv === 'string') mv = JSON.parse(mv); } catch { mv = null; }
        if (mv && typeof mv === 'object') {
          if (r.key === 'merge_candidates') MERGE_CANDIDATES = mv;
          else MERGE_DECISIONS = mv;
        }
      }
      else if (r.key === 'register_prices') {
        let rv = r.value;
        try { if (typeof rv === 'string') rv = JSON.parse(rv); } catch { rv = null; }
        if (rv && typeof rv === 'object' && rv.prices) REGISTER_PRICES = rv;
      }
      else if (r.key === 'price_history') {
        let hv = r.value;
        try { if (typeof hv === 'string') hv = JSON.parse(hv); } catch { hv = null; }
        if (hv && typeof hv === 'object' && Array.isArray(hv.items)) PRICE_HISTORY = hv;
      }
      else if (r.key === 'club_live') {
        let cv = r.value;
        try { if (typeof cv === 'string') cv = JSON.parse(cv); } catch { cv = null; }
        if (cv && typeof cv === 'object' && cv.months) CLUB_LIVE = cv;
      }
      else if (r.key === 'fixed_expenses') {
        let fv = r.value;
        try { if (typeof fv === 'string') fv = JSON.parse(fv); } catch { fv = null; }
        if (fv && Array.isArray(fv.items)) FIXED_EXPENSES = fv.items;
      }
      else if (r.key === 'delivery_cogs') {
        let dv = r.value;
        try { if (typeof dv === 'string') dv = JSON.parse(dv); } catch { dv = null; }
        if (dv && dv.months && typeof dv.months === 'object') DELIVERY_COGS = dv.months;
      }
      else if (r.key === 'payroll_defaults') {
        let dv2 = r.value;
        try { if (typeof dv2 === 'string') dv2 = JSON.parse(dv2); } catch { dv2 = null; }
        if (dv2 && typeof dv2 === 'object') PAYROLL_DEFAULTS = dv2;
      }
      else if (r.key === 'payroll_actual') {
        let av = r.value;
        try { if (typeof av === 'string') av = JSON.parse(av); } catch { av = null; }
        if (av && av.months && typeof av.months === 'object') PAYROLL_ACTUAL = av.months;
      }
      else if (r.key === 'payment_model') {
        let pv = r.value;
        try { if (typeof pv === 'string') pv = JSON.parse(pv); } catch { pv = null; }
        if (pv && typeof pv === 'object') PAYMENT_MODEL = pv;
      }
      else if (r.key === 'category_min') {
        let v = r.value;
        try { if (typeof v === 'string') v = JSON.parse(v); } catch { v = {}; }
        if (v && typeof v === 'object') SETTINGS.categoryMin = v;
      }
    });
  } else {
    try {
      const ls = JSON.parse(localStorage.getItem('vintrack_settings') || '{}');
      if (ls.profitTarget) SETTINGS.profitTarget = n(ls.profitTarget) || 25;
      if (ls.defaultMin) SETTINGS.defaultMin = n(ls.defaultMin) || 3;
      if (ls.categoryMin && typeof ls.categoryMin === 'object') SETTINGS.categoryMin = ls.categoryMin;
      if (typeof ls.showInclVat === 'boolean') SETTINGS.showInclVat = ls.showInclVat;
    } catch { /* noop */ }
  }

  // ─── עובדים + שעות (employees + employee_hours) ───
  const EMPLOYEES = ((empR && empR.data) ? empR.data : []).map((e) => {
    const mb = n(((PAYROLL_DEFAULTS || {}).monthly_bonus || {})[e.id]);
    return mb > 0 ? { ...e, monthly_bonus: mb } : e;   // בונוס קבוע חודשי לעובד (settings['payroll_defaults'])
  });
  const EMPLOYEE_HOURS = {};
  ((empHoursR && empHoursR.data) || []).forEach((h) => {
    EMPLOYEE_HOURS[`${h.employee_id}__${h.month}`] = h;
  });

  // ─── הוצאות + הכנסות חוץ-קופה לפי חודש (monthly_finance) — לחישוב רווח נטו ───
  // נטען מ-Supabase; אם הטבלה חסרה/ריקה — fallback ל-localStorage (מכשיר ראשי לפני SQL).
  const FIN_EXP = ['salaries', 'rent', 'electricity', 'water', 'arnona', 'management', 'other_expense'];
  const FIN_INC = ['wolt', 'tenbis', 'external_sales'];
  const mkFin = (row) => {
    const o = { month: row.month || '', notes: row.notes || '' };
    FIN_EXP.concat(FIN_INC).forEach((f) => { o[f] = n(row[f]); });
    o.totalExpense = FIN_EXP.reduce((a, f) => a + o[f], 0);
    o.totalIncome = FIN_INC.reduce((a, f) => a + o[f], 0);
    // lines = פירוק פר-סניף (מיקדו/כוכב/משותף) + שורות מותאמות — נשמר מהעורך בהגדרות
    o.lines = Array.isArray(row.lines) ? row.lines : [];
    o.fixed_total = n(row.fixed_total);   // סכום הוצאות קבועות שהוחלו על החודש (0 = אין)
    // פיצול מע"מ: הוצאות שאין בהן מע"מ = שכר + ארנונה + הוצאות קבועות שסומנו "פטור" (no_vat_amt)
    const _vm = (window.money && window.money.VAT_M) || 1.18;
    o.expNoVat = o.salaries + o.arnona + o.lines
      .filter((l) => l.type === 'expense' && l.k !== 'salaries' && l.k !== 'arnona')
      .reduce((a, l) => a + n(l.no_vat_amt), 0);
    o.expVatIncl = Math.max(0, o.totalExpense - o.expNoVat);
    o.expenseNet = o.expNoVat + o.expVatIncl / _vm;        // הוצאות ללא מע"מ — ל-P&L
    o.vatInExp = o.expVatIncl - o.expVatIncl / _vm;        // מע"מ תשומות על הוצאות
    o.incomeNet = o.totalIncome / _vm;                     // חוץ-קופה הוזן כולל מע"מ
    o.vatOutExt = o.totalIncome - o.incomeNet;
    o.expMik = o.lines.filter(l => l.type === 'expense').reduce((a, l) => a + n(l.mikado), 0);
    o.expKoc = o.lines.filter(l => l.type === 'expense').reduce((a, l) => a + n(l.kohav), 0);
    o.expShared = o.lines.filter(l => l.type === 'expense').reduce((a, l) => a + n(l.shared), 0);
    o.incMik = o.lines.filter(l => l.type === 'income').reduce((a, l) => a + n(l.mikado), 0);
    o.incKoc = o.lines.filter(l => l.type === 'income').reduce((a, l) => a + n(l.kohav), 0);
    o.incShared = o.lines.filter(l => l.type === 'income').reduce((a, l) => a + n(l.shared), 0);
    return o;
  };
  const FINANCE = { byMonth: {}, current: null };
  let finRows = (finR && finR.data) ? finR.data : [];
  if (!finRows.length) {
    try {
      const ls = JSON.parse(localStorage.getItem('vintrack_finance') || '{}');
      finRows = Object.keys(ls).map((m) => ({ month: m, ...ls[m] }));
    } catch { /* noop */ }
  }
  // ─── שכר משעות: לכל חודש עם שעות (employee_hours, מ-CashOnTab או הזנה ידנית) — עלות-מעסיק
  // מחושבת דורסת את שכר-העובדים הידני (בכל החודשים, לא רק הנוכחי). הידני נשמר ב-salaries_manual.
  const _payByMonth = {};
  EMPLOYEES.forEach((emp) => {
    Object.keys(EMPLOYEE_HOURS).forEach((key) => {
      if (!key.startsWith(emp.id + '__')) return;
      const h = EMPLOYEE_HOURS[key];
      const hrs = n(h.regular_hours) + n(h.extra_hours_125) + n(h.extra_hours_150);
      if (hrs + n(h.travel) + n(h.bonus) === 0) return;
      const p = window.calcPayroll(emp, h);   // מכויל מול תלושים (ראה calcPayroll)
      const pm = _payByMonth[h.month] || (_payByMonth[h.month] = { total: 0, gross: 0, hours: 0, emps: 0 });
      pm.total += p.total;
      pm.gross += p.gross + p.travel;
      pm.hours += hrs;
      pm.emps++;
    });
  });
  // עלות-מעסיק בפועל מתלושים (settings['payroll_actual'].months[YYYY-MM] = {total, gross, employees}) — גוברת על המודל
  Object.keys(PAYROLL_ACTUAL).forEach((mk) => {
    const a = PAYROLL_ACTUAL[mk];
    if (!a || !(n(a.total) > 0)) return;
    const pm = _payByMonth[mk] || (_payByMonth[mk] = { total: 0, gross: 0, hours: 0, emps: 0 });
    pm.model = pm.total;
    pm.total = n(a.total); pm.gross = n(a.gross) || pm.gross; pm.emps = n(a.employees) || pm.emps;
    pm.actual = true;
  });
  // ─── הוצאות קבועות (settings['fixed_expenses']) — חלות על כל חודש בטווח from..to (ריק = כל החודשים).
  // פריט = {id, label, cat, amount, incl_vat, branch: mikado|kohav|shared|half, from, to, replaces[]}.
  // cat סטנדרטי (rent/management/...) → מחליף את התא של אותו סניף בשורת הקטגוריה (ו"משותף" ידני נמחק
  //   כשהקבועות מכסות את שני הסניפים). cat='other' → שורה נפרדת (fixed:true) שנכנסת ל-other_expense.
  // סכומים נשמרים במסך כפי שהוזנו בהוצאות — כולל מע"מ (incl_vat=false → ×VAT_M).
  const _VM = (window.money && window.money.VAT_M) || 1.18;
  const FIN_STD = FIN_EXP.concat(FIN_INC);
  // no_vat = הוצאה פטורה ממע"מ (ביטוח, עמלות…) — הסכום כמו שהוא, ולא מורידים ממנו מע"מ ב-P&L
  // pct_rev = הוצאה כאחוז ממחזור הסניף (ללא מע"מ) — עמלות סליקת אשראי. הסכום נשמר כולל מע"מ (העמלה חייבת מע"מ).
  // חודש נוכחי = "עד היום": הוצאות קבועות (בסכום קבוע) מוכפלות בחלק החודש שעבר — אחרת ביום 1 רואים הפסד של חודש שלם
  const _nowD = new Date();
  const _dayFrac = _nowD.getDate() / new Date(_nowD.getFullYear(), _nowD.getMonth() + 1, 0).getDate();
  const _revByMonth = {};
  MONTHLY.forEach((x) => { _revByMonth[x.month] = { mikado: n(x.mikado), kohav: n(x.kohav), total: n(x.total) }; });
  const _fxIncl = (it, m) => {
    if (n(it.pct_rev) > 0) {
      const r = _revByMonth[m] || {};
      const base = it.branch === 'mikado' ? n(r.mikado) : it.branch === 'kohav' ? n(r.kohav) : n(r.total);
      return Math.round(base * n(it.pct_rev) / 100 * (it.no_vat ? 1 : _VM) * 100) / 100;
    }
    const f = m === curMonth ? _dayFrac : 1;
    return Math.round(n(it.amount) * (it.incl_vat === false && !it.no_vat ? _VM : 1) * f * 100) / 100;
  };
  const _fxCols = (it, m) => {
    const a = _fxIncl(it, m);
    if (it.branch === 'mikado') return { mikado: a, kohav: 0, shared: 0 };
    if (it.branch === 'kohav') return { mikado: 0, kohav: a, shared: 0 };
    if (it.branch === 'half') return { mikado: a / 2, kohav: a / 2, shared: 0 };
    return { mikado: 0, kohav: 0, shared: a };
  };
  const _fxActive = (it, m) => (!it.from || m >= it.from) && (!it.to || m <= it.to);
  function _applyFixed(raw) {
    const m = raw.month;
    const items = FIXED_EXPENSES.filter((it) => it && (n(it.amount) > 0 || n(it.pct_rev) > 0) && _fxActive(it, m));
    if (!items.length) return raw;
    // בסיס שורות: lines קיימות, או המרה מהפורמט הישן (סכום לשדה → "משותף")
    let lines = (Array.isArray(raw.lines) && raw.lines.length)
      ? raw.lines.map((l) => ({ ...l }))
      : FIN_STD.filter((k) => n(raw[k])).map((k) => ({ k, label: k, type: FIN_EXP.includes(k) ? 'expense' : 'income',
                                                        mikado: 0, kohav: 0, shared: n(raw[k]) }));
    const repl = new Set(items.flatMap((it) => it.replaces || []));
    lines = lines.filter((l) => !l.fixed && !(!l.k && repl.has(l.label)));
    // קטגוריות סטנדרטיות — החלפה פר-תא
    const byCat = {};
    items.filter((it) => FIN_EXP.includes(it.cat)).forEach((it) => { (byCat[it.cat] = byCat[it.cat] || []).push(it); });
    Object.keys(byCat).forEach((k) => {
      const fx = { mikado: 0, kohav: 0, shared: 0 }, cov = { mik: false, koc: false, sh: false };
      byCat[k].forEach((it) => {
        const c = _fxCols(it, m);
        fx.mikado += c.mikado; fx.kohav += c.kohav; fx.shared += c.shared;
        if (c.mikado) cov.mik = true; if (c.kohav) cov.koc = true; if (c.shared) cov.sh = true;
      });
      if (cov.mik && cov.koc) cov.sh = true;   // שני הסניפים מכוסים → "משותף" ידני היה אומדן — נמחק
      let ln = lines.find((l) => l.k === k);
      if (!ln) { ln = { k, label: k, type: 'expense', mikado: 0, kohav: 0, shared: 0 }; lines.push(ln); }
      if (cov.mik) ln.mikado = Math.round(fx.mikado * 100) / 100;
      if (cov.koc) ln.kohav = Math.round(fx.kohav * 100) / 100;
      if (cov.sh) ln.shared = Math.round(fx.shared * 100) / 100;
      ln.fixed_cells = cov;
      ln.fixed_items = byCat[k].map((it) => it.label);
      ln.no_vat_amt = byCat[k].filter((it) => it.no_vat).reduce((a, it) => a + _fxIncl(it, m), 0);
    });
    // שאר הפריטים — שורות נפרדות
    items.filter((it) => !FIN_EXP.includes(it.cat)).forEach((it) => {
      lines.push({ id: 'fx_' + it.id, label: it.label, type: 'expense', fixed: true, ..._fxCols(it, m),
                   ...(it.no_vat ? { no_vat_amt: _fxIncl(it, m) } : {}) });
    });
    // סכומי legacy מחדש (כמו saveFinance: שורות מותאמות → other_expense / external_sales)
    const row = { ...raw, lines };
    FIN_STD.forEach((k) => { row[k] = 0; });
    lines.forEach((l) => {
      const v = n(l.mikado) + n(l.kohav) + n(l.shared);
      if (l.k && FIN_STD.includes(l.k)) row[l.k] += v;
      else if (l.type === 'income') row.external_sales += v;
      else row.other_expense += v;
    });
    row.fixed_total = items.reduce((a, it) => a + _fxIncl(it, m), 0);
    if (m === curMonth) row.fixed_partial = _dayFrac;
    return row;
  }

  const _finByMonth = {};
  finRows.forEach((r) => { if (r.month) _finByMonth[r.month] = r; });
  const _allMonths = new Set([curMonth, ...Object.keys(_payByMonth), ...MONTHLY.map((x) => x.month).filter(Boolean)]);
  _allMonths.forEach((m) => { if (!_finByMonth[m]) _finByMonth[m] = { month: m }; });
  // שכר משוער לחודשים בלי שעות ובלי שכר ידני (נוב' 2025–אפר' 2026: העובדים עבדו — התלושים מתחילים 11/2025 —
  // אבל השעות לא נמשכו). ממוצע עלות-מעסיק של החודשים המלאים עם שעות/תלושים. מסומן salaries_source='estimate'.
  {
    const full = Object.keys(_payByMonth).filter((mk) => mk < curMonth && _payByMonth[mk].total > 0).sort();
    if (full.length) {
      const avg = (f) => full.reduce((a, mk) => a + n(_payByMonth[mk][f]), 0) / full.length;
      const est = { total: avg('total'), gross: avg('gross'), hours: 0, emps: Math.round(avg('emps')), estimated: true };
      MONTHLY.forEach((x) => {
        const mk = x.month;
        if (!mk || mk >= full[0] || mk >= curMonth || _payByMonth[mk]) return;
        if (n((_finByMonth[mk] || {}).salaries) > 0) return;   // יש שכר ידני — לא דורסים
        _payByMonth[mk] = { ...est };
      });
    }
  }
  Object.values(_finByMonth).forEach((raw0) => {
    const raw = _applyFixed(raw0);
    const pay = _payByMonth[raw.month];
    if (!pay || pay.total <= 0) { FINANCE.byMonth[raw.month] = mkFin(raw); return; }
    const calc = Math.round(pay.total);
    const row = { ...raw, salaries: calc };
    // שורת השכר בפיצול-הסניפים → "משותף" (השעות לא מפוצלות לסניף)
    if (Array.isArray(raw.lines) && raw.lines.length) {
      let hasSal = false;
      row.lines = raw.lines.map((l) => {
        if (l.k !== 'salaries') return l;
        hasSal = true;
        return { ...l, mikado: 0, kohav: 0, shared: calc };
      });
      if (!hasSal) row.lines = [{ k: 'salaries', label: 'שכר עובדים', type: 'expense', mikado: 0, kohav: 0, shared: calc }, ...row.lines];
    }
    const fm = mkFin(row);
    fm.salaries_manual = n(raw.salaries);
    fm.salaries_calculated = calc;
    fm.salaries_gross = Math.round(pay.gross);
    fm.payroll_hours = Math.round(pay.hours);
    fm.payroll_employees = pay.emps;
    fm.salaries_source = pay.actual ? 'payslip' : pay.estimated ? 'estimate' : 'hours';
    if (pay.actual) fm.salaries_model = Math.round(pay.model || 0);
    FINANCE.byMonth[raw.month] = fm;
  });
  FINANCE.current = FINANCE.byMonth[curMonth] || mkFin({ month: curMonth });
  // צירוף רווח גולמי + הכנסות חוץ-קופה − הוצאות = רווח נטו (לחודש הנוכחי)
  // רכש חודשי: monthly_summary.purchases (מקובץ ההיסטוריה); אם חסר (חודשים אחרונים שעדיין
  // לא נכנסו לקובץ) → fallback לסכום supplier_purchases (נבנה מהדוחות היומיים). amount_excl = ללא מע״מ.
  const _purchFor = (m) => {
    if (!m) return 0;
    if (m.purchases) return m.purchases;
    const sp = SUPPLIER_PURCHASES.byMonth[m.month] || [];
    return sp.reduce((a, r) => a + (r.amount_excl || 0), 0);
  };
  const _curM = MONTHLY.find((x) => x.current) || null;
  FINANCE.current.grossProfit = _curM ? _curM.profit : 0;
  FINANCE.current.revenue = _curM ? _curM.total : 0;
  FINANCE.current.purchases = _purchFor(_curM);
  // revenue/purchases/grossProfit = ללא מע"מ (monthly_summary). הוצאות/חוץ-קופה = כפי שהוזנו (כולל מע"מ).
  // P&L  = רווח גולמי + חוץ-קופה נטו − הוצאות נטו (מע"מ מורד רק מהוצאות שיש בהן מע"מ — לא שכר/ארנונה).
  // מע"מ = עסקאות (מכירות+חוץ-קופה) − תשומות (רכש+הוצאות) → לתשלום עד ה-15 בחודש הבא.
  // תזרים = מכירות כולל − רכש כולל − הוצאות כפי ששולמו + חוץ-קופה − מע"מ לתשלום.
  // וולט/תן-ביס: ההכנסה מוזנת ברוטו (מה שהלקוח שילם, כולל מע"מ). הסחורה יוצאת בתעודת משלוח ₪0 —
  // העלות שלה לא ברווח הגולמי → מורידים deliveryCogs (delivery_cogs.py) + עמלה (17% מהברוטו, + מע"מ על העמלה).
  // עמלה לפי ערוץ (ללא מע"מ, מהברוטו): וולט 17% (בעלים); תן ביס ~12% — דוחות ספט'-אוק' 2026: 1,329.66 כולל מע"מ
  // על 9,418 ברוטו (משלוחים ~26%, תשלום-במסעדה ~9%). דריסה: payment_model.delivery_commission = {wolt, tenbis}.
  // וולט 20% מהברוטו — מאזן בוחן ינו'-ספט' 2026: עמלות 40,177 על 203,969 כולל מע"מ (19.7%, כולל פרסום)
  const _COMM = Object.assign({ wolt: 0.20, tenbis: 0.12 }, (PAYMENT_MODEL || {}).delivery_commission || {});
  // עד יוני 2026 הזמנות וולט/תן-ביס לא נרשמו בקופה כלל (לא תעודות משלוח, לא מכירה) → אין עלות מתעודות.
  // בחודש כזה (פחות מ-5 תעודות לערוץ, אבל הוזנה הכנסה) — עלות משוערת = ברוטו × יחס עלות/ברוטו של יוני–נוב' 2026
  // (וולט: עלות ₪46,730 ÷ ברוטו ₪107,916 = 0.43). דריסה: payment_model.delivery_cost_ratio = {wolt, tenbis}.
  // מכירות חיצוניות (ניו בר B2B, אירועים/חתונות) — הסחורה יוצאת בתעודת משלוח / קבלה 100% הנחה (delivery_cogs 'external').
  // אוק' 2026: ניו בר ₪35,000 ברוטו מול עלות ₪24,510 (0.83 מהנטו). כשהעלות שנמצאה < 30% מההכנסה נטו —
  // הסחורה כנראה לא נרשמה → משוער 0.75 מההכנסה נטו.
  // וולט 0.52: עלות÷מחיר-וולט לפי השוואה מוצר-מוצר (125 מוצרים, 01/12/2026: מחיר וולט ≈ 1.105× מדף). תעודות המשלוח
  // מכסות רק ~68% ממכירות וולט (חלק מההזמנות לא מורדות מהמלאי) → העלות = המקסימום בין התעודות לבין 52% מהברוטו.
  const _COST_RATIO = Object.assign({ wolt: 0.52, tenbis: 0.43, external: 0.75 }, (PAYMENT_MODEL || {}).delivery_cost_ratio || {});
  function _chCogs(fin, dc, ch) {
    const key = ch === 'external' ? 'external' : ch;
    const rec = dc[key];
    const gross = n(ch === 'external' ? fin.external_sales : fin[ch]);
    const found = n(rec && rec.cost_excl);
    if (ch === 'external') {
      const net = gross / _VM;
      if (gross > 0 && found < net * 0.3) return { cost: Math.max(found, net * n(_COST_RATIO.external)), est: true };
      return { cost: found, est: false };
    }
    if (ch === 'wolt' && gross > 0) { const fl = gross * n(_COST_RATIO.wolt); return { cost: Math.max(found, fl), est: found < fl }; }
    if (rec && n(rec.docs) >= 5) return { cost: found, est: false };
    if (gross > 0) return { cost: Math.max(found, gross * n(_COST_RATIO[ch])), est: true };
    return { cost: found, est: false };
  }
  function _recalcPL(fin) {
    const dc = DELIVERY_COGS[fin.month] || {};
    const _cw = _chCogs(fin, dc, 'wolt'), _ct = _chCogs(fin, dc, 'tenbis'), _cx = _chCogs(fin, dc, 'external');
    fin.deliveryCogs = _cw.cost + _ct.cost + _cx.cost;
    fin.externalCogs = _cx.cost;
    fin.deliveryCogsEst = _cw.est || _ct.est || _cx.est;   // עלות משוערת (לא מתעודות משלוח)
    fin.deliveryCommission = n(fin.wolt) * n(_COMM.wolt) + n(fin.tenbis) * n(_COMM.tenbis);   // ללא מע"מ
    fin.extContribution = fin.incomeNet - fin.deliveryCogs - fin.deliveryCommission;   // תרומת חוץ-קופה נטו
    fin.vatOut = fin.revenue * (_VM - 1) + fin.vatOutExt;
    fin.vatIn = fin.purchases * (_VM - 1) + fin.vatInExp + fin.deliveryCommission * (_VM - 1);
    fin.vatPayable = fin.vatOut - fin.vatIn;   // שלילי = החזר מע"מ
    fin.netProfit = fin.grossProfit + fin.extContribution - fin.expenseNet;
    fin.netMargin = fin.revenue > 0 ? (fin.netProfit / fin.revenue) * 100 : 0;
    fin.cashNet = fin.revenue * _VM + fin.totalIncome - fin.deliveryCommission * _VM
                - fin.purchases * _VM - fin.totalExpense - fin.vatPayable;
    fin.plProfit = fin.cashNet;   // שם היסטורי — תזרים
    fin.plMargin = fin.revenue > 0 ? (fin.cashNet / (fin.revenue * _VM)) * 100 : 0;
  }
  _recalcPL(FINANCE.current);
  // P&L + מע"מ + תזרים לכל חודש
  MONTHLY.forEach(function(m) {
    const fm = FINANCE.byMonth[m.month] || (FINANCE.byMonth[m.month] = mkFin({ month: m.month }));
    const purch = _purchFor(m);
    m.purchases = purch;
    if (fm !== FINANCE.current) {
      fm.grossProfit = m.profit; fm.revenue = m.total; fm.purchases = purch;
      // רכש < 40% מעלות הסחורה שנמכרה = תעודות רכש חסרות (נוב'-דצמ' 2025) → תזרים ומע"מ לא אמינים
      fm.purchPartial = purch < 0.4 * Math.max(0, n(m.total) - n(m.profit));
      _recalcPL(fm);
    }
    m.plProfit = fm.cashNet;
    m.netProfit = fm.netProfit;
    m.vatPayable = fm.vatPayable;
  });
  // ─── תקופות מע"מ דו-חודשיות (ינו'-פבר', מרץ-אפר'…) — תשלום עד ה-15 בחודש שאחרי סוף התקופה ───
  const VAT_PERIODS = [];
  {
    const _byP = {};
    Object.values(FINANCE.byMonth).forEach((fm) => {
      if (!fm.month || fm.vatPayable == null || isNaN(fm.vatPayable)) return;
      const [y, mo] = fm.month.split('-').map(Number);
      const startMo = mo % 2 === 1 ? mo : mo - 1;
      const key = `${y}-${String(startMo).padStart(2, '0')}`;
      const p = _byP[key] || (_byP[key] = { key, months: [], vatOut: 0, vatIn: 0, vatPayable: 0 });
      p.months.push(fm.month);
      p.vatOut += fm.vatOut; p.vatIn += fm.vatIn; p.vatPayable += fm.vatPayable;
    });
    Object.values(_byP).forEach((p) => {
      const [y, s] = p.key.split('-').map(Number);
      const endMo = s + 1;
      const dueY = endMo === 12 ? y + 1 : y, dueMo = endMo === 12 ? 1 : endMo + 1;
      p.months.sort();
      p.endMonth = `${y}-${String(endMo).padStart(2, '0')}`;
      p.due = `${dueY}-${String(dueMo).padStart(2, '0')}-15`;
      p.closed = curMonth > p.endMonth;
      p.partial = p.months.some((mk) => (FINANCE.byMonth[mk] || {}).purchPartial);   // רכש חסר → מע"מ מנופח   // התקופה הסתיימה — הסכום סופי (בכפוף לנתונים)
      VAT_PERIODS.push(p);
    });
    VAT_PERIODS.sort((a, b) => a.key.localeCompare(b.key));
  }

  // ─── תזרים לפי מועד תשלום בפועל (לא לפי חודש הקנייה) ───
  // ספקים בחשבונית המרכזת של אספיריט (96% מהרכש) משולמים שבועית — פיגור ~10 ימים (כרטסת 140,
  // יוני-נוב' 2026: FIFO משוקלל 9.5 ימים). ספקים ישירים — בערך פעם בחודש (~30 ימים).
  // רכש החודש מפוזר אחיד על פני החודש ונדחה ב-lag ימים → חלק בחודש הזה, חלק בבא.
  // מע"מ — משולם ב-15 שאחרי סוף התקופה הדו-חודשית (VAT_PERIODS.due).
  // אפשר לדרוס מ-settings['payment_model'] = {central_lag, direct_lag, central_terms[]}.
  const PAY = Object.assign({
    central_lag: 10, direct_lag: 30,
    central_terms: ['אספיריט', 'טמפו', 'קסטל', 'אקרמן', 'קוקה', 'החברה המרכזית', 'פלטר', 'הכרם', 'רמת הגולן',
                    'צור', 'יורוסטנדרט', 'בינימינה', 'בנימינה', 'כרמל', 'פלם', 'הר אודם', 'ויתקין', 'ישרקו', 'היכל היין'],
  }, PAYMENT_MODEL || {});
  const _isCentral = (name) => PAY.central_terms.some((t) => t && String(name || '').includes(t));
  const _centralShare = (mk) => {
    let c = 0, t = 0;
    (SUPPLIER_PURCHASES.byMonth[mk] || []).forEach((r) => { t += r.amount_incl; if (_isCentral(r.supplier)) c += r.amount_incl; });
    return t > 0 ? c / t : 0.96;
  };
  const _addMonth = (mk, k) => {
    let [y, mo] = mk.split('-').map(Number); mo += k;
    while (mo > 12) { mo -= 12; y++; }
    return `${y}-${String(mo).padStart(2, '0')}`;
  };
  const _paidBy = {};
  const _spread = (mk, amt, lag) => {
    const q = Math.floor(lag / 30), r = lag % 30;
    const a = _addMonth(mk, q), b = _addMonth(mk, q + 1);
    _paidBy[a] = (_paidBy[a] || 0) + amt * (30 - r) / 30;
    if (r) _paidBy[b] = (_paidBy[b] || 0) + amt * r / 30;
  };
  MONTHLY.forEach((m) => {
    const tot = (m.purchases || 0) * _VM, sh = _centralShare(m.month);
    _spread(m.month, tot * sh, n(PAY.central_lag));
    _spread(m.month, tot * (1 - sh), n(PAY.direct_lag));
  });
  const _vatDueBy = {};
  VAT_PERIODS.forEach((p) => { const dm = p.due.slice(0, 7); _vatDueBy[dm] = (_vatDueBy[dm] || 0) + p.vatPayable; });
  const _firstM = MONTHLY.length ? MONTHLY[0].month : '';
  MONTHLY.forEach((m) => {
    const fm = FINANCE.byMonth[m.month];
    if (!fm) return;
    fm.purchPaid = (_paidBy[m.month] || 0) * (m.month === curMonth ? _dayFrac : 1);   // תשלומים לספקים (כולל מע"מ); נוכחי = עד היום
    fm.vatPaid = _vatDueBy[m.month] || 0;
    fm.vatPartial = VAT_PERIODS.some((p) => p.partial && p.due.slice(0, 7) === m.month);   // מע"מ ששולם על תקופה עם רכש חסר       // מע"מ ששולם/ישולם ב-15 לחודש זה
    fm.cashPartial = m.month === _firstM;       // חודש ראשון — חסרים תשלומים על רכש/מע"מ מלפני הנתונים
    fm.cashNet = fm.revenue * _VM + fm.totalIncome - (fm.deliveryCommission || 0) * _VM
               - fm.purchPaid - fm.totalExpense - fm.vatPaid;
    fm.plProfit = fm.cashNet;
    m.plProfit = fm.cashNet;
  });

  // ─── מיזוג ייבוא מקביל: ברקודים מאוחדים מסוכמים תחת המוצר הראשי ───
  const _barcodeAlias = {};
  const _byBarcode = {};
  PRODUCTS.forEach((p) => { _byBarcode[p.sku] = p; });
  PRODUCTS.forEach((p) => {
    if (p.parallel && p.parallel.sku && p.parallel.unify) {
      const parSku = p.parallel.sku;
      _barcodeAlias[parSku] = p.sku;
      const parProd = _byBarcode[parSku];
      if (parProd) {
        p.weekly = (p.weekly || 0) + (parProd.weekly || 0);
        p.total = p.total + parProd.total;
        p.stock.mikado += parProd.stock.mikado;
        p.stock.kohav  += parProd.stock.kohav;
      }
    }
  });
  const _aliasSet = new Set(Object.keys(_barcodeAlias));
  const PRODUCTS_FINAL = PRODUCTS.filter((p) => !_aliasSet.has(p.sku));

  // גיל-נתונים אמיתי: מתי הצינור דחף לאחרונה (max products.updated_at).
  // זה ה-heartbeat של הסנכרון — שונה מ-LAST_REFRESH (מתי האפליקציה משכה).
  let _lastSync = 0;
  for (const p of PRODUCTS_FINAL) {
    if (p.updated_at) { const t = Date.parse(p.updated_at); if (t > _lastSync) _lastSync = t; }
  }

  Object.assign(window, {
    BRANCHES, CATEGORIES, SUPPLIERS, PRODUCTS: PRODUCTS_FINAL, MONTHLY, DAILY_SAMPLE, DAILY_BY_DATE,
    ORDERS, TRANSFERS, PROMOTIONS, ACTIVITY: [], INVENTORY_VALUE_BY_MONTH, INVENTORY_VALUE_TOTAL,
    DAILY_DETAILS, APPROVED_PRODUCTS,
    PROMO_CATEGORIES, PROMO_BY_BARCODE, SETTINGS, FINANCE, BONUS_LIVE, CLUB_LIVE, ALERTS_LIVE, PRICE_HISTORY, REGISTER_PRICES, HEALTH_LIVE, COVERAGE_ATTENTION,
    MERGE_CANDIDATES, MERGE_DECISIONS,
    EMPLOYEES, EMPLOYEE_HOURS, GENERIC_PRODUCTS, EXTERNAL_CLIENTS, FIXED_EXPENSES, VAT_PERIODS,
    SUPPLIER_PURCHASES, SUPPLIER_TERMS,
    BARCODE_ALIAS: _barcodeAlias,
    PAST_ORDERS, LAST_RECEIVED, SENT_ORDERS, ORDER_RECS,
    VARIANT_GROUPS: (variantsCfg?.['קבוצות'] || []),
    VARIANT_BY_BARCODE: (() => {
      const m = {};
      for (const g of (variantsCfg?.['קבוצות'] || [])) {
        for (const mem of (g.members || [])) {
          m[String(mem.barcode)] = { group: g, label: mem.variant_label };
        }
      }
      return m;
    })(),
    LAST_REFRESH: Date.now(),
    LAST_DATA_SYNC: _lastSync || null,
  });
}

window.loadAllData = loadAllData;

// ─── חישובי שכר — מכויל מול תלושי 10/2026 (מיכפל, 6 עובדים, 01/12/2026) ───
// ב"ל מעסיק 2026: 4.51% עד ₪7,703 · 7.6% עד התקרה. בסיס = כל התשלומים (כולל נסיעות ובונוס).
//   (נבדק מול תלושים — זהה)
window.calcBituachLeumi = function (gross) {
  const LO = 7703, HI = 50695;
  if (gross <= 0) return 0;
  if (gross <= LO) return gross * 0.0451;
  if (gross <= HI) return LO * 0.0451 + (gross - LO) * 0.076;
  return LO * 0.0451 + (HI - LO) * 0.076;
};

// חישוב שכר מלא לעובד יחיד — ברוטו + הפרשות מעסיק. מקור יחיד גם ל-FINANCE (data-live) וגם למסך השכר.
// • פנסיה (pension_pct=6.5) + פיצויים (severance_pct=6) + קרן השתלמות — על "שכר מבוטח" = שעות × תעריף
//   (בתלוש: בלי פרמיית נוספות, בלי נסיעות, בלי בונוס.)
// • נסיעות: אם לא הוזנו — אומדן ₪12 ליום עבודה (~6 שעות ליום), עד ₪315 (כמו בתלושים).
const PAY_TRAVEL_DAY = 12, PAY_TRAVEL_MAX = 315, PAY_HOURS_PER_DAY = 6;
window.calcPayroll = function (emp, hours) {
  const r = Number(emp.hourly_rate) || 0;
  const reg  = Number(hours.regular_hours)    || 0;
  const e125 = Number(hours.extra_hours_125)  || 0;
  const e150 = Number(hours.extra_hours_150)  || 0;
  const allH = reg + e125 + e150;
  // בונוס: מה שהוזן לחודש, אחרת הבונוס הקבוע של העובד (רק בחודש שעבד בו)
  const bonus  = Number(hours.bonus) || (allH > 0 ? Number(emp.monthly_bonus) || 0 : 0);
  const travelIn = Number(hours.travel) || 0;
  const travelEst = !travelIn && allH > 0;
  const travel = travelIn || (allH > 0 ? Math.min(PAY_TRAVEL_MAX, Math.round(allH / PAY_HOURS_PER_DAY) * PAY_TRAVEL_DAY) : 0);
  const insured = allH * r;                                   // שכר מבוטח לפנסיה
  const hoursGross = reg * r + e125 * r * 1.25 + e150 * r * 1.5;
  const gross = hoursGross + bonus;
  const pension   = insured * (Number(emp.pension_pct)   || 0) / 100;
  const severance = insured * (Number(emp.severance_pct) || 0) / 100;
  const fund      = emp.include_fund ? insured * (Number(emp.fund_pct) || 0) / 100 : 0;
  const bituach   = window.calcBituachLeumi(gross + travel);
  const additions = pension + severance + fund + bituach;
  return { gross, hoursGross, bonus, travel, travelEst, pension, severance, fund, bituach, additions,
           total: gross + travel + additions };
};

// סיכום שכר לכל החודש (לחישוב KPI/דשבורד)
window.totalPayrollForMonth = function (month) {
  let gross = 0, total = 0, withHours = 0;
  const emps = window.EMPLOYEES || [];
  const hrs = window.EMPLOYEE_HOURS || {};
  emps.forEach((emp) => {
    const h = hrs[`${emp.id}__${month}`];
    if (!h) return;
    const reg = Number(h.regular_hours) || 0;
    const e125 = Number(h.extra_hours_125) || 0;
    const e150 = Number(h.extra_hours_150) || 0;
    if (reg + e125 + e150 + (Number(h.travel) || 0) + (Number(h.bonus) || 0) === 0) return;
    withHours++;
    const p = window.calcPayroll(emp, h);
    gross += p.gross;
    total += p.total;
  });
  return { gross: Math.round(gross), total: Math.round(total), count: emps.length, withHours };
};

// ─── עזרי תצוגת מע"מ — תלוי בהגדרה SETTINGS.showInclVat (ברירת מחדל: כולל, כמו בקופה) ───
// ערכי מחזור מאוחסנים ב-Supabase ללא מע"מ. הכפלה ב-vatMult() נותנת את התצוגה הראשית.
window.vatOn       = () => (window.SETTINGS?.showInclVat !== false);  // true = מציגים כולל מע"מ
window.vatMult     = () => (window.vatOn() ? money.VAT_M : 1);              // מכפיל לערך הראשי
window.vatMultOpp  = () => (window.vatOn() ? 1 : money.VAT_M);             // מכפיל לשורה המשנית (הפוך)
window.vatLabel    = () => (window.vatOn() ? 'כולל מע״מ' : 'ללא מע״מ');
window.vatLabelOpp = () => (window.vatOn() ? 'ללא מע״מ' : 'כולל מע״מ');

// ─── תשלומים קרובים לספקים (B6) — חבות חודש×ספק + תאריך-יעד (סוף-חודש + שוטף) ───
// אותו חישוב כמו כרטיס "רכש וחבות לפי ספק" בסיכום החודשי, חתוך לתשלומים הבאים.
window.upcomingPayments = function (maxItems) {
  const byMonth = (window.SUPPLIER_PURCHASES || {}).byMonth || {};
  const out = [];
  Object.keys(byMonth).forEach((mk) => {
    const parts = String(mk).split('-').map(Number);
    const yy = parts[0], mm = parts[1];
    if (!yy || !mm) return;
    const monthEnd = new Date(yy, mm, 0);
    const groups = {};
    byMonth[mk].forEach((r) => {
      const m = window.matchSupplier && window.matchSupplier(r.supplier);
      const key = m ? m.name : r.supplier;
      const g = groups[key] || (groups[key] = { name: key, days: m ? (m.payment_terms_days || 30) : 30, incl: 0 });
      g.incl += r.amount_incl || 0;
    });
    Object.keys(groups).forEach((k) => {
      const g = groups[k];
      const due = new Date(monthEnd);
      due.setDate(due.getDate() + g.days);
      out.push({ supplier: g.name, month: mk, amount_incl: g.incl, due });
    });
  });
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return out.filter((x) => x.due >= today && x.amount_incl > 50)
            .sort((a, b) => a.due - b.due)
            .slice(0, maxItems || 3);
};

// ─── התאמת פריט כללי (05) לפי שם — זהה ל-match_generic ב-generic_match.py ───
// מחזיר את רשומת ה-GENERIC_PRODUCTS עם ה-term הארוך ביותר שהוא substring בשם המנורמל,
// או null. מילות קירור → תמיד null (נשמרות 100% רווח).
window.matchGeneric = function (name) {
  const reg = window.GENERIC_PRODUCTS || [];
  if (!reg.length || !name) return null;
  const words = String(name).split(/[\s,\-]+/);
  if (words.some((w) => _COOLING_WORDS.includes(w))) return null;
  const nn = _normGeneric(name);
  if (!nn) return null;
  let best = null, bestLen = 0;
  for (const g of reg) {
    for (const nt of (g._normTerms || [])) {
      if (nt && nn.includes(nt) && nt.length > bestLen) { best = g; bestLen = nt.length; }
    }
  }
  return best;
};

// ─── התאמת לקוח חיצוני לפי שם (חייב להישאר מסונכרן עם external_match.match_external ב-Python) ───
// אין מושג "קירור" כאן — מתאים על שם הלקוח/ספק, ה-term הארוך ביותר שהוא substring מנצח.
window.matchExternal = function (customer) {
  const reg = window.EXTERNAL_CLIENTS || [];
  if (!reg.length || !customer) return null;
  const nn = _normExt(customer);
  if (!nn) return null;
  let best = null, bestLen = 0;
  for (const c of reg) {
    for (const nt of (c._normTerms || [])) {
      if (nt && nn.includes(nt) && nt.length > bestLen) { best = c; bestLen = nt.length; }
    }
  }
  return best;
};

// ─── התאמת ספק לפי שם (שמות בת.מ. רכש = שמות מלאים/וריאנטים) → רשומה קנונית ───
// ה-term הארוך ביותר שהוא substring מנצח. מאחד וריאנטים (גרש/גרשיים, בעמ/בע"מ) לספק אחד.
window.matchSupplier = function (name) {
  const reg = window.SUPPLIER_TERMS || [];
  if (!reg.length || !name) return null;
  const nn = _normGeneric(name);
  if (!nn) return null;
  let best = null, bestLen = 0;
  for (const s of reg) {
    for (const nt of (s._normTerms || [])) {
      if (nt && nn.includes(nt) && nt.length > bestLen) { best = s; bestLen = nt.length; }
    }
  }
  return best;
};

// ─── רענון אוטומטי: בכל חזרה לטאב + ברקע כל 90 שניות + Supabase realtime ───
// כל אלה מעדכנים את window.PRODUCTS/MONTHLY/DAILY וכו'. הקומפוננטות
// משתמשות בהם דרך גישה ישירה ל-window, אבל כדי לרענן UI גם בלי re-render
// טבעי — אנחנו מפעילים אירוע 'vintrack:data-updated' שקומפוננטות יכולות להאזין.
let _refreshing = false;
async function refreshData(reason = 'manual') {
  if (_refreshing) return;
  _refreshing = true;
  window.dispatchEvent(new CustomEvent('vintrack:refresh-start', { detail: { reason, at: Date.now() } }));
  // Timeout — אם loadAllData נתקע (realtime מקולקל וכו') — לעבור הלאה אחרי 15 שניות
  const timeoutPromise = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout 15s')), 15000));
  try {
    await Promise.race([loadAllData(), timeoutPromise]);
    window.dispatchEvent(new CustomEvent('vintrack:data-updated', { detail: { reason, at: Date.now() } }));
    console.log('[VinTrack] רענון נתונים:', reason);
  } catch (e) {
    console.warn('[VinTrack] רענון נכשל:', e?.message);
    window.dispatchEvent(new CustomEvent('vintrack:refresh-error', { detail: { reason, message: e?.message || 'unknown' } }));
  } finally {
    _refreshing = false;
  }
}
window.refreshData = refreshData;

// ─── triggerSync — בקשה לסנכרון מהקופה (INSERT ל-pipeline_triggers) ───
// pipeline_watchdog.py על המחשב המקומי בודק כל דקה, מריץ vintrack_quick_cycle.py
// (~2 דק׳), ומסמן status='done'. אנחנו עושים polling זמני לראות שה-heartbeat
// (LAST_DATA_SYNC) התעדכן, ואז מרעננים. Throttle 30s למניעת spam.
let _lastTriggerAt = 0;
async function triggerSync(reason = 'manual') {
  if (Date.now() - _lastTriggerAt < 30000) {
    console.log('[VinTrack] טריגר נדחה (throttle 30s)');
    return false;
  }
  if (!window.sb) return false;
  _lastTriggerAt = Date.now();
  try {
    const { error } = await window.sb.from('pipeline_triggers').insert({
      requested_by: 'app:' + reason.slice(0, 30),
      status: 'pending',
    });
    if (error) {
      console.warn('[VinTrack] triggerSync נכשל:', error.message);
      refreshData('fallback-' + reason);
      return false;
    }
    console.log('[VinTrack] טריגר סנכרון נשלח:', reason);
    if (window.toast?.info) window.toast.info('🔔 מסנכרן עם הקופה… (~2 דקות)', 5000);
    // Polling: כל 15s במשך עד 150s — אם heartbeat התעדכן, refreshData + toast הצלחה
    const startHB = window.LAST_DATA_SYNC || 0;
    let polls = 0;
    const iv = setInterval(async () => {
      polls++;
      await refreshData('sync-poll');
      const nowHB = window.LAST_DATA_SYNC || 0;
      if (nowHB > startHB) {
        if (window.toast?.ok) window.toast.ok('✓ נתונים עדכניים מהקופה', 3000);
        clearInterval(iv);
      } else if (polls >= 10) {   // 150 שניות
        if (window.toast?.warn) window.toast.warn('⏳ הסנכרון מתעכב — נסה שוב בעוד דקה', 4000);
        clearInterval(iv);
      }
    }, 15000);
    return true;
  } catch (e) {
    console.warn('[VinTrack] triggerSync exception:', e?.message);
    refreshData('fallback-' + reason);
    return false;
  }
}
window.triggerSync = triggerSync;
// תאימות לאחור: גם השם הישן זמין (אם משהו עוד קורא לו)
window.requestFreshSync = triggerSync;

// ─── Auto-trigger בכניסה: אם heartbeat ישן >5 דק' — סנכרון אוטומטי בלי לחיצה ───
let _autoTriggerChecked = false;
function maybeAutoTrigger() {
  if (_autoTriggerChecked) return;             // פעם אחת בעמוד (לא בכל refresh)
  const hb = window.LAST_DATA_SYNC || 0;
  if (!hb) return;                              // אין heartbeat — אל תטריג בצורה עיוורת
  const ageMin = (Date.now() - hb) / 60000;
  if (ageMin > 5) {
    _autoTriggerChecked = true;
    console.log(`[VinTrack] heartbeat ישן (${ageMin.toFixed(1)} דק׳) — טריגר אוטומטי`);
    triggerSync('auto-stale-on-load');
  } else {
    _autoTriggerChecked = true;                 // לא צריך טריגר — נתונים טריים
  }
}
window.addEventListener('vintrack:data-updated', maybeAutoTrigger);

// 1) חזרה לטאב = רענון (אם עברו לפחות 20 שניות מהטעינה האחרונה)
let _lastLoadAt = Date.now();
window.addEventListener('vintrack:data-updated', () => { _lastLoadAt = Date.now(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && Date.now() - _lastLoadAt > 20000) {
    refreshData('visibilitychange');
  }
});
// פוקוס לחלון (קליק חזרה מהדפדפן) — אותו דבר
window.addEventListener('focus', () => {
  if (Date.now() - _lastLoadAt > 20000) refreshData('focus');
});

// 2) רענון בניווט — נקרא מ-app.jsx בכל מעבר דף/האב.
// אין יותר polling-רקע ואין Realtime — כדי לא לבזבז שימוש (Supabase) כשלא נכנסים לאפליקציה.
// מודל: רענון בכניסה (visibilitychange/focus למעלה) + בכל ניווט. throttle קל למניעת ספאם בלחיצות רצופות.
window.refreshOnNav = function () {
  if (Date.now() - _lastLoadAt < 3000) return;   // נטען זה עתה — דלג כדי לא לכפול
  refreshData('nav');
};
