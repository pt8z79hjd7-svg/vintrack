// === Daily and Monthly summary screens (חיים מ-Supabase) ===
// עזרי מע"מ — מחזירים ערך נוכחי לפי SETTINGS.showInclVat (נקראים בתוך render)
const _vatM       = () => money.vatMult();
const _vatMOpp    = () => (window.vatMultOpp  ? window.vatMultOpp()  : 1);
const _vatLbl     = () => (window.vatLabel    ? window.vatLabel()    : 'כולל מע״מ');
const _vatLblOpp  = () => (window.vatLabelOpp ? window.vatLabelOpp() : 'ללא מע״מ');
// top_sellers.revenue נשמר *כולל* מע"מ (סכום "סה״כ" מהחשבונית), בניגוד לשדות המחזור
// שנשמרים ללא מע"מ ומוכפלים ב-_vatM(). ההמרה הזו מתאימה ערך כולל-מע"מ לתצוגה הפעילה.
const _inclToDisp = (v) => money.dispIncl(v);

// פריט כללי (05) — קירור = 100% רווח (לא דורש עלות)
const _SUM_COOLING = ['קירור', 'קר', 'מקרר', 'קרה', 'קרר'];
const _isCoolingName = (nm) => String(nm || '').split(/[\s,\-]+/).some(w => _SUM_COOLING.includes(w));
// מחזיר עלות/רווח/מרווח לפריט 05 — מהפירוט המועשר (it.matched) או fallback ל-window.matchGeneric
const _genericEnrich = (it) => {
  const total = Number(it.total) || 0, qty = Number(it.qty) || 0;
  if (it.matched) return { matched: it.matched, cost: Number(it.cost) || 0, profit: Number(it.profit) || 0, margin: Number(it.margin) || 0 };
  const gm = window.matchGeneric ? window.matchGeneric(it.name) : null;
  if (!gm) return null;
  const cost = Number(gm.cost) || 0, revExcl = money.net(total);
  const profit = revExcl - cost * qty;
  return { matched: gm.name, cost, profit, margin: revExcl ? (profit / revExcl) * 100 : 0 };
};

// === Daily — בחירת תאריך מביאה את נתוני אותו יום ===
const Daily = ({ activeBranch = 'both', onOpen }) => {
  useLiveData();   // re-render אחרי refreshData
  const byDate = window.DAILY_BY_DATE || {};
  const dates = Object.keys(byDate).sort().reverse();
  const allDatesAsc = Object.keys(byDate).sort();
  const todayISO = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(todayISO);
  const lastAvailable = dates[0] || '';
  const isStale = lastAvailable && lastAvailable < todayISO;
  const daysBehind = lastAvailable ? Math.floor((new Date(todayISO) - new Date(lastAvailable)) / 86400000) : 0;
  const raw = byDate[date] || { date, total: 0, mikado: 0, kohav: 0, profit: 0, margin: 0, salesLines: 0, lines: [] };
  const branchTotal = activeBranch === 'mikado' ? raw.mikado
                    : activeBranch === 'kohav'  ? raw.kohav
                    : raw.total;
  const branchProfit = activeBranch === 'both' ? raw.profit
                     : Math.round(raw.profit * (raw.total ? branchTotal / raw.total : 0));
  const d = { ...raw, total: branchTotal, profit: branchProfit };
  const pct = (x) => raw.total ? ((x / raw.total) * 100).toFixed(0) : '0';
  const hasData = !!byDate[date];

  // ניווט בין תאריכים — חיצי קדימה/אחורה
  const goDay = (delta) => {
    const cur = new Date(date + 'T00:00:00');
    cur.setDate(cur.getDate() + delta);
    setDate(cur.toISOString().slice(0, 10));
  };
  const goPrevAvail = () => {
    const prev = allDatesAsc.filter(d => d < date).pop();
    if (prev) setDate(prev);
  };
  const goNextAvail = () => {
    const next = allDatesAsc.find(d => d > date);
    if (next) setDate(next);
  };
  const fmtHeb = (iso) => {
    try { return new Date(iso + 'T00:00:00').toLocaleDateString('he-IL', { weekday: 'short', day: 'numeric', month: 'short' }); }
    catch { return iso; }
  };

  return (
    <div className="page">
      <div className="between">
        <div>
          <div className="crumbs">סיכום יומי
            {date === todayISO && hasData && <span style={{ marginInlineStart: 8, color: 'var(--ok)' }}>● חי (יתעדכן בשעה הקרובה)</span>}
          </div>
          <div className="page-title" style={{ fontSize: 22, marginTop: 4 }}>
            סיכום יומי — {fmtHeb(date)}
            {date === todayISO && hasData && <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--ok)', marginInlineStart: 8 }}>● חי</span>}
          </div>
          <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
            {dates.length} ימי פעילות · השתמש בחצים לניווט
            {activeBranch !== 'both' && ` · ${activeBranch === 'mikado' ? 'מיקדו' : 'כוכב הצפון'} בלבד`}
          </div>
        </div>
        <div className="row" style={{ gap: 6, alignItems: 'center' }}>
          <button className="btn btn-sm btn-ghost" onClick={goPrevAvail} title="יום קודם עם נתונים"
                  style={{ padding: '6px 8px', fontSize: 16 }}>⏮</button>
          <button className="btn btn-sm btn-ghost" onClick={() => goDay(-1)} title="יום קודם"
                  style={{ padding: '6px 10px', fontSize: 16 }}>◀</button>
          <div className="date-picker" style={{ minWidth: 140, textAlign: 'center' }}>
            <ICalendar size={15} />
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <button className="btn btn-sm btn-ghost" onClick={() => goDay(1)} title="יום הבא"
                  disabled={date >= todayISO} style={{ padding: '6px 10px', fontSize: 16 }}>▶</button>
          <button className="btn btn-sm btn-ghost" onClick={goNextAvail} title="יום הבא עם נתונים"
                  disabled={date >= todayISO} style={{ padding: '6px 8px', fontSize: 16 }}>⏭</button>
          <button className="btn btn-sm" onClick={() => setDate(todayISO)} title="היום"
                  style={{ padding: '6px 12px', fontSize: 12 }}>היום</button>
        </div>
      </div>

      {isStale && (
        <Card>
          <div style={{ padding: 14, background: 'var(--warn-soft)', borderRadius: 'var(--r-md)',
                        display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
            <span style={{ fontSize: 20 }}>⚠️</span>
            <div style={{ flex: 1 }}>
              <strong>נתונים לא עדכניים.</strong> הקובץ האחרון שעובד הוא {lastAvailable} ({daysBehind} ימים אחורה).
              <br />
              <span className="muted">המחזור הבא של הורדת מסמכים מ-CashOnTab יקרה בשעה הקרובה (תזמון: 09/12/15/18/21).</span>
            </div>
            <button className="btn btn-sm" onClick={() => setDate(lastAvailable)}>קפוץ ליום עם נתונים</button>
          </div>
        </Card>
      )}
      {!hasData && date && (
        <Card>
          <div style={{ padding: 28, textAlign: 'center', color: 'var(--ink-3)' }}>
            {date === todayISO
              ? 'אין עדיין נתונים להיום (הורדת המסמכים תרוץ אוטומטית בשעה הקרובה).'
              : 'אין נתונים לתאריך זה (יום סגור / טרם נקלט). נסה תאריך אחר.'}
          </div>
        </Card>
      )}

      {/* Totals */}
      <div className="kpi-grid">
        <div className="kpi">
          <div className="kpi-label"><span className="kpi-icon"><ICoin size={16} /></span>
            {activeBranch === 'both' ? 'מחזור כולל' : (activeBranch === 'mikado' ? 'מחזור מיקדו' : 'מחזור כוכב')} ({_vatLbl()})
          </div>
          <div className="kpi-value">{fmtCurrency(Math.round(d.total * _vatM()))}</div>
          <div className="kpi-foot">
            <span style={{ color: 'var(--ink-2)' }}>{_vatLblOpp()}: ₪{Math.round(d.total * _vatMOpp()).toLocaleString('he-IL')}</span>
            <span className="muted"> · {d.salesLines} שורות</span>
          </div>
        </div>
        {(activeBranch === 'both' || activeBranch === 'mikado') && (
          <div className="kpi">
            <div className="kpi-label">
              <span className="kpi-icon" style={{ background: 'color-mix(in oklch, ' + BRANCHES[0].color + ' 18%, transparent)', color: BRANCHES[0].color }}><IBox size={16} /></span>
              מיקדו
            </div>
            <div className="kpi-value">{fmtCurrency(Math.round(raw.mikado * _vatM()))}</div>
            <div className="kpi-foot">{pct(raw.mikado)}% מהמחזור</div>
          </div>
        )}
        {(activeBranch === 'both' || activeBranch === 'kohav') && (
          <div className="kpi">
            <div className="kpi-label">
              <span className="kpi-icon" style={{ background: 'color-mix(in oklch, ' + BRANCHES[1].color + ' 18%, transparent)', color: BRANCHES[1].color }}><IBox size={16} /></span>
              כוכב הצפון
            </div>
            <div className="kpi-value">{fmtCurrency(Math.round(raw.kohav * _vatM()))}</div>
            <div className="kpi-foot">{pct(raw.kohav)}% מהמחזור</div>
          </div>
        )}
        <div className="kpi">
          <div className="kpi-label"><span className="kpi-icon ok"><IPercent size={16} /></span>
            רווח גולמי{activeBranch !== 'both' && ' (מחושב יחסית)'}
          </div>
          <div className="kpi-value">{fmtCurrency(d.profit)}</div>
          <div className="kpi-foot" style={{ color: 'var(--ok)', fontWeight: 600 }}>מרווח {Number(d.margin).toFixed(1)}%</div>
        </div>
      </div>

      {/* ─── פרטי יום מורחבים (מ-daily_details) ─── */}
      <DailyExpanded date={date} hasData={hasData} activeBranch={activeBranch} />
    </div>
  );
};

// === DailyExpanded — מובילים, 05, הנחות, חריגות, חדשים ===
const DailyExpanded = ({ date, hasData, activeBranch = 'both' }) => {
  const det = (window.DAILY_DETAILS || {})[date];

  if (!hasData) return null;
  if (!det) return (
    <Card title="פירוט מורחב">
      <div style={{ padding: 24, textAlign: 'center', color: 'var(--ink-3)', fontSize: 13 }}>
        אין עדיין פרטים מורחבים ליום זה. הם ייווצרו בריצה הבאה של הצינור.
      </div>
    </Card>
  );

  const { top_sellers = [], generic_05 = [], club_discount_summary = {}, discount_anomalies = [], price_anomalies = [],
    new_products = [], promo_stats = {}, incoming_purchases = [], incoming_transfers = [],
    purchase_count = 0, transfer_count = 0,
    returns = [], returns_count = 0, returns_net_total = 0,
    external_clients = [],
    coupons = [], coupons_count = 0, coupons_cost_excl = 0, coupons_value_incl = 0 } = det;
  // promo_stats תומך בשני פורמטים:
  //   ישן (עד 07/2026): שם → מספר שורות (דו-משמעי — שורה בכמות 3 נספרה כ-1)
  //   חדש:              שם → {deals, units}
  // ההיסטוריה ב-Supabase שמורה בפורמט הישן, ולכן שניהם חייבים להיתמך.
  const promoEntries = Object.entries(promo_stats).map(function (e) {
    const name = e[0];
    const v = e[1];
    if (v && typeof v === 'object') return { name: name, deals: v.deals || 0, units: v.units || 0 };
    return { name: name, deals: 0, units: Number(v) || 0 };   // ישן: אין ספירת עסקאות
  }).filter(function (p) { return p.deals > 0 || p.units > 0; });
  // הנחות מועדון — סיכום פר סניף (₪ + עסקאות)
  const _cds = club_discount_summary || {};
  const _clubMik = _cds.mikado || { total: 0, count: 0 };
  const _clubKoc = _cds.kochav || _cds.kohav || { total: 0, count: 0 };
  const _clubTot = (_clubMik.total || 0) + (_clubKoc.total || 0);
  // חריגות הנחה >5% — מסונן לפי בורר הסניף
  const _branchHe = activeBranch === 'mikado' ? 'מיקדו' : activeBranch === 'kohav' ? 'כוכב הצפון' : null;
  const _discAnom = (discount_anomalies || []).filter(x => !_branchHe || x.branch === _branchHe);
  // חריגות מחיר: עד 29/11/2026 "רשמי" נלקח מעמ' G באקסל, שב-671 מוצרים = עלות×1.18 → "גבוה ב-50%" שקרי.
  // לימים שנשמרו כך: מחליפים את הרשמי במחיר המדף מהאפליקציה, ומסירים מה שבטווח ±5% ממנו.
  const _paFixed = (price_anomalies || []).map((pa) => {
    const prod = (window.PRODUCTS || []).find((p) => p.name && pa.name && (p.name === pa.name || p.name.startsWith(pa.name) || pa.name.startsWith(p.name)));
    if (!prod || !(prod.cost > 0) || !(Number(pa.official) <= money.incl(prod.cost) * 1.02 + 0.5)) return pa;
    const shelfOk = prod.price > money.incl(prod.cost) * 1.02;
    if (!shelfOk) return null;                      // אין מחיר מדף אמיתי — לא חריגה, זה "חסר תמחור"
    const _m = String(pa.note || '').match(/\(([\d.]+) במקום/);   // מחיר הקופה לפני הנחה (כך הושווה בצינור)
    const sold = _m ? Number(_m[1]) : Number(pa.actual);
    const d = (sold - prod.price) / prod.price;
    if (Math.abs(d) <= 0.05) return null;
    return { ...pa, official: Math.round(prod.price * 10) / 10,
             note: `מחיר ${d > 0 ? 'גבוה' : 'נמוך'} ב-${Math.abs(d * 100).toFixed(1)}% (${sold} במקום ${prod.price})` };
  }).filter(Boolean).filter((x) => !_branchHe || !x.branch || x.branch === _branchHe);

  // התאמה לקופה: מחזור-נטו (אפליקציה) + הקפה B2B (פורטונה) + שוברים = גולמי קופה (דוח-Z)
  const _b2b = (external_clients || [])
    .filter(e => e.kind === 'related' || (e.pays_at_cost && e.kind !== 'delivery'))
    .reduce((a, e) => a + (Number(e.doc_total) || Number(e.retail_incl) || 0), 0);
  const _net = det.total_revenue || 0;
  const _grossCashier = _net + _b2b + (coupons_value_incl || 0);

  return (
    <>
      {/* 🧾 התאמה לקופה — מחזור-נטו → גולמי דוח-Z */}
      {(_b2b > 0 || coupons_value_incl > 0) && (
        <Card title="🧾 התאמה לקופה" sub="מחזור-החנות (נטו) → גולמי דוח-Z של הקופה">
          <div style={{ padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14 }}>
            <div className="between"><span>מחזור-חנות נטו (אפליקציה)</span><b style={{ fontVariantNumeric: 'tabular-nums' }}>₪{Math.round(_net).toLocaleString('he-IL')}</b></div>
            {_b2b > 0 && (
              <div className="between" style={{ color: 'var(--accent-strong)' }}>
                <span>+ פורטונה / הקפה B2B <span className="muted" style={{ fontSize: 11 }}>(תשלום סוף-חודש)</span></span>
                <b style={{ fontVariantNumeric: 'tabular-nums' }}>₪{Math.round(_b2b).toLocaleString('he-IL')}</b>
              </div>
            )}
            {coupons_value_incl > 0 && (
              <div className="between" style={{ color: 'var(--accent-strong)' }}>
                <span>+ שוברים <span className="muted" style={{ fontSize: 11 }}>(זיכוי אספיריט)</span></span>
                <b style={{ fontVariantNumeric: 'tabular-nums' }}>₪{Math.round(coupons_value_incl).toLocaleString('he-IL')}</b>
              </div>
            )}
            <div className="between" style={{ borderTop: '2px solid var(--line)', paddingTop: 6, marginTop: 2, fontWeight: 800 }}>
              <span>= גולמי קופה (דוח-Z)</span>
              <span style={{ fontVariantNumeric: 'tabular-nums' }}>₪{Math.round(_grossCashier).toLocaleString('he-IL')}</span>
            </div>
          </div>
          <div className="muted" style={{ fontSize: 12, padding: '0 14px 10px', lineHeight: 1.5 }}>
            ℹ️ האפליקציה מציגה <b>מחזור-נטו</b> — רק כסף שנכנס היום. פורטונה (הקפה) ושוברים נכנסים סוף-חודש ולכן מופרדים. דוח-Z של הקופה מציג את הגולמי.
          </div>
        </Card>
      )}

      {/* 🏆 מובילי היום */}
      {top_sellers.length > 0 && (
        <Card title="🏆 מובילי היום" sub={`${top_sellers.length} מוצרים מובילים לפי הכנסה`}
              action={<ExportBtn onClick={() => exportCsv('מובילי_היום', [
                ['ברקוד', (x) => x.barcode || ''], ['מוצר', (x) => x.name], ['כמות', (x) => x.qty],
                ['הכנסה (כולל מע"מ)', (x) => Math.round(x.revenue)],
                ['מחיר ליחידה בפועל (כולל מע"מ)', (x) => (x.qty > 0 ? (x.revenue / x.qty).toFixed(1) : '')],
              ], top_sellers)} />}>
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>#</th>
                  <th>מוצר</th>
                  <th style={{ textAlign: 'end' }}>כמות</th>
                  <th style={{ textAlign: 'end' }}>הכנסה ({_vatLbl()})</th>
                  <th style={{ textAlign: 'end' }}>מחיר ליח׳ בפועל</th>
                </tr>
              </thead>
              <tbody>
                {top_sellers.map((s, i) => {
                  const promo = s.barcode ? (window.PROMO_BY_BARCODE || {})[String(s.barcode)] : null;
                  const prod = s.barcode ? (window.PRODUCTS || []).find(p => p.sku === String(s.barcode)) : null;
                  const cost = prod?.cost || 0;
                  // המחיר שנגבה בפועל — כולל כל הנחה/מבצע. revenue כולל מע"מ, qty יחידות.
                  // לא להשתמש ב-promo.unit_price: זה מחיר *מוגדר* מ-product_promos, ולמוצרי
                  // מבצע-עלות הוא שווה לעלות — משם הגיע הבאג של "מחיר עלות בדוח היומי".
                  const unitIncl = s.qty > 0 ? s.revenue / s.qty : null;
                  const unitNet = unitIncl != null ? money.net(unitIncl) : null;
                  const realProfit = unitNet != null && cost ? (unitNet - cost) : null;
                  const realMargin = unitNet && unitNet > 0 && cost ? ((unitNet - cost) / unitNet * 100) : null;
                  return (
                    <tr key={i}>
                      <td style={{ fontWeight: 700, color: i < 3 ? 'var(--accent)' : 'var(--ink-3)' }}>{i + 1}</td>
                      <td>
                        {s.name}
                        {promo && <span className="badge accent" style={{ marginInlineStart: 6, fontSize: 10 }}>🏷️ {promo.name}</span>}
                      </td>
                      <td style={{ textAlign: 'end', fontVariantNumeric: 'tabular-nums' }}>{s.qty}</td>
                      <td style={{ textAlign: 'end', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>₪{Math.round(_inclToDisp(s.revenue)).toLocaleString('he-IL')}</td>
                      <td style={{ textAlign: 'end', fontSize: 12 }}>
                        {unitIncl != null ? (
                          <span title={`מחיר ממוצע ליח׳ שנגבה בפועל (${_vatLbl()})` + (cost ? ` | עלות: ₪${cost.toFixed(2)} | רווח ליח׳: ₪${realProfit?.toFixed(1)} | מרווח: ${realMargin?.toFixed(0)}%` : ' | אין עלות במערכת')}>
                            <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>₪{_inclToDisp(unitIncl).toFixed(0)}</span>
                            {realMargin != null && <span className={`badge ${realMargin >= 25 ? 'ok' : 'warn'}`} style={{ marginInlineStart: 4 }}>{realMargin.toFixed(0)}%</span>}
                          </span>
                        ) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 🏷️ מבצעים שזוהו + מבצעי לקוחות */}
      {(promoEntries.length > 0 || (window.PROMO_CATEGORIES || []).length > 0) && (() => {
        const promoProds = (window.PRODUCTS || []).filter(p => p.promo);
        const promoSummary = {};
        promoProds.forEach(p => {
          const k = p.promo.name;
          promoSummary[k] = (promoSummary[k] || 0) + 1;
        });
        const promoSumEntries = Object.entries(promoSummary).filter(([, v]) => v > 0);
        return (
          <Card title="🏷️ מבצעים" sub="זוהו אוטומטית מחשבוניות + מבצעי לקוחות ידניים">
            {promoEntries.length > 0 && (
              <div style={{ padding: '12px 16px 4px', fontSize: 12, color: 'var(--ink-3)', fontWeight: 600 }}>זוהו בחשבוניות:</div>
            )}
            <div style={{ padding: '4px 16px 12px', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {promoEntries.map(p => (
                <div key={p.name} style={{
                  padding: '8px 14px', borderRadius: 'var(--r-md)', background: 'var(--accent-soft)',
                  color: 'var(--accent)', fontWeight: 600, fontSize: 13
                }}>
                  {p.name}: {p.deals > 0 ? `${p.deals} מבצעים · ${p.units} בקבוקים` : `${p.units} פריטים`}
                </div>
              ))}
              {promoEntries.length === 0 && <span className="muted" style={{ fontSize: 13 }}>לא זוהו מבצעים אוטומטיים ביום זה</span>}
            </div>
            {promoSumEntries.length > 0 && (
              <>
                <div style={{ padding: '4px 16px', fontSize: 12, color: 'var(--ink-3)', fontWeight: 600, borderTop: '1px solid var(--line)' }}>
                  מבצעי לקוחות פעילים ({promoProds.length} מוצרים):
                </div>
                <div style={{ padding: '4px 16px 12px', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {promoSumEntries.map(([name, count]) => (
                    <div key={name} style={{
                      padding: '8px 14px', borderRadius: 'var(--r-md)', background: 'var(--ok-soft, oklch(0.95 0.04 145))',
                      color: 'var(--ok)', fontWeight: 600, fontSize: 13
                    }}>
                      {name}: {count} מוצרים
                    </div>
                  ))}
                </div>
              </>
            )}
          </Card>
        );
      })()}

      {/* ☕ פריטי 05 (כלליים) */}
      {generic_05.length > 0 && (
        <Card title="☕ פריטים כלליים (05)" sub={`${generic_05.length} חשבוניות עם פריט כללי בעל שם`}>
          <div style={{ padding: 14 }}>
            {generic_05.map((g, gi) => (
              <div key={gi} style={{
                marginBottom: 12, padding: 12, background: 'var(--surface)',
                borderRadius: 'var(--r-md)', border: '1px solid var(--line)'
              }}>
                <div className="row" style={{ gap: 8, marginBottom: 8, fontSize: 12, color: 'var(--ink-3)' }}>
                  <span>👤 {g.worker || '—'}</span>
                  <span>·</span>
                  <span>{g.branch || '—'}</span>
                  <span>·</span>
                  <span>{g.time || '—'}</span>
                </div>
                {(g.items || []).map((it, ii) => {
                  const enr = it.is_generic ? _genericEnrich(it) : null;
                  const cooling = it.is_generic && !enr && _isCoolingName(it.name);
                  return (
                    <div key={ii} style={{ padding: '4px 0', borderTop: ii > 0 ? '1px solid var(--line)' : 'none' }}>
                      <div className="row" style={{
                        justifyContent: 'space-between',
                        fontWeight: it.is_generic ? 700 : 400,
                        color: it.is_generic ? 'var(--accent)' : 'var(--ink-1)'
                      }}>
                        <span>{it.is_generic ? '☕ ' : '  · '}{it.name} ×{it.qty}</span>
                        <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                          ₪{it.total}
                          {it.discount > 0 && <span className="muted" style={{ fontSize: 11 }}> (-{it.discount}%)</span>}
                        </span>
                      </div>
                      {it.is_generic && enr && (
                        <div className="row" style={{ gap: 8, marginTop: 2, fontSize: 11, fontWeight: 400 }}>
                          <span className="badge ok" style={{ fontSize: 10 }}>✓ עלות</span>
                          <span className="muted">עלות ₪{enr.cost.toFixed(2)} · רווח <b style={{ color: enr.profit >= 0 ? 'var(--ok)' : 'var(--danger)' }}>₪{Math.round(enr.profit)}</b> · {Math.round(enr.margin)}%</span>
                        </div>
                      )}
                      {it.is_generic && cooling && (
                        <div className="row" style={{ gap: 8, marginTop: 2, fontSize: 11, fontWeight: 400 }}>
                          <span className="badge" style={{ fontSize: 10 }}>🧊 100% רווח</span>
                          <span className="muted">קירור — אין עלות</span>
                        </div>
                      )}
                      {it.is_generic && !enr && !cooling && (
                        <div className="row" style={{ gap: 8, marginTop: 2, fontSize: 11, fontWeight: 400 }}>
                          <span className="badge" onClick={() => window.vintrackNav && window.vintrackNav('settings')}
                                style={{ fontSize: 10, cursor: 'pointer', background: 'var(--warn-soft, rgba(220,150,0,0.15))', color: 'var(--warn, #b8860b)' }}>
                            ❓ חסר עלות — הוסף
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* 🎫 סיכום הנחות מועדון יין בעיר (5%) */}
      {_clubTot > 0 && (
        <Card title="🎫 הנחות מועדון יין בעיר" sub={`סה"כ ₪${_clubTot.toLocaleString()} הנחה ניתנה למועדון`}>
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>סניף</th>
                  <th style={{ textAlign: 'end' }}>₪ הנחה</th>
                  <th style={{ textAlign: 'end' }}>עסקאות</th>
                </tr>
              </thead>
              <tbody>
                {activeBranch !== 'kohav' && (
                  <tr>
                    <td>מיקדו</td>
                    <td style={{ textAlign: 'end', fontWeight: 600 }}>₪{(_clubMik.total || 0).toLocaleString()}</td>
                    <td style={{ textAlign: 'end' }}>{_clubMik.count || 0}</td>
                  </tr>
                )}
                {activeBranch !== 'mikado' && (
                  <tr>
                    <td>כוכב הצפון</td>
                    <td style={{ textAlign: 'end', fontWeight: 600 }}>₪{(_clubKoc.total || 0).toLocaleString()}</td>
                    <td style={{ textAlign: 'end' }}>{_clubKoc.count || 0}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 🏷️ הנחות מעל 5% — דורש אישור (חריגות) */}
      {_discAnom.length > 0 && (
        <Card title="🏷️ הנחות מעל 5% — דורש אישור" sub={`${_discAnom.length} שורות בהנחה גבוהה מ-5%`}>
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>מוצר</th>
                  <th style={{ textAlign: 'end' }}>הנחה</th>
                  <th style={{ textAlign: 'end' }}>₪ הנחה</th>
                  <th style={{ textAlign: 'end' }}>מחיר</th>
                  <th>סניף</th>
                  <th>עובד</th>
                  <th>שעה</th>
                </tr>
              </thead>
              <tbody>
                {_discAnom.map((da, i) => (
                  <tr key={i}>
                    <td>{da.name}</td>
                    <td style={{ textAlign: 'end', color: da.discount_pct > 20 ? 'var(--danger)' : 'var(--warn)', fontWeight: 600 }}>
                      {da.discount_pct}%
                    </td>
                    <td style={{ textAlign: 'end', fontWeight: 600 }}>₪{da.discount_amt}</td>
                    <td style={{ textAlign: 'end', fontVariantNumeric: 'tabular-nums' }}>
                      <span className="muted" style={{ textDecoration: 'line-through' }}>₪{da.price_before}</span>
                      {' → '}₪{da.price_after}
                    </td>
                    <td>{da.branch}</td>
                    <td>{da.worker}</td>
                    <td>{da.time}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* ⚠️ חריגות מחיר */}
      {_paFixed.length > 0 && (
        <Card title="⚠️ חריגות מחיר" sub={`${_paFixed.length} מוצרים נמכרו במחיר שונה מהרגיל`}>
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>מוצר</th>
                  <th style={{ textAlign: 'end' }}>בפועל</th>
                  <th style={{ textAlign: 'end' }}>רשמי</th>
                  <th>הערה</th>
                  <th>סניף</th>
                  <th>עובד</th>
                </tr>
              </thead>
              <tbody>
                {_paFixed.map((pa, i) => (
                  <tr key={i}>
                    <td>{pa.name}</td>
                    <td style={{ textAlign: 'end', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>₪{pa.actual}</td>
                    <td style={{ textAlign: 'end', fontVariantNumeric: 'tabular-nums', color: 'var(--ink-3)' }}>₪{pa.official}</td>
                    <td style={{ fontSize: 12, color: 'var(--warn)' }}>{pa.note}</td>
                    <td>{pa.branch}</td>
                    <td>{pa.worker}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* ↩️ חשבוניות זיכוי / החזרות */}
      {returns.length > 0 && (
        <Card title="↩️ חשבוניות זיכוי" sub={`${returns.length} חשבוניות · סכום נטו ₪${Math.round(returns_net_total).toLocaleString('he-IL')}`}>
          <div style={{ padding: 0 }}>
            {returns.map((ret, ri) => (
              <div key={ri} style={{ borderBottom: ri < returns.length - 1 ? '1px solid var(--line)' : 'none', padding: '12px 18px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <div style={{ fontSize: 13 }}>
                    <strong>👤 {ret.worker}</strong>
                    <span style={{ color: 'var(--ink-3)', marginInlineStart: 8 }}>{ret.branch} · {ret.time}</span>
                  </div>
                  <div style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums',
                                color: ret.net_total < 0 ? 'var(--danger)' : 'var(--ok)' }}>
                    נטו: ₪{Math.round(ret.net_total).toLocaleString('he-IL')}
                  </div>
                </div>
                <div className="table-wrap">
                  <table className="tbl" style={{ fontSize: 12 }}>
                    <thead>
                      <tr>
                        <th style={{ width: 20 }}></th>
                        <th>מוצר</th>
                        <th className="mono-tiny">ברקוד</th>
                        <th style={{ textAlign: 'end' }}>כמות</th>
                        <th style={{ textAlign: 'end' }}>סה״כ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ret.items.map((it, ii) => {
                        const isReturn = it.qty < 0;
                        return (
                          <tr key={ii}>
                            <td>{isReturn ? '↩' : '+'}</td>
                            <td style={{ fontWeight: isReturn ? 600 : 400 }}>{it.name}</td>
                            <td className="mono-tiny" style={{ color: 'var(--ink-3)' }}>{it.barcode}</td>
                            <td style={{ textAlign: 'end', fontVariantNumeric: 'tabular-nums',
                                         color: isReturn ? 'var(--danger)' : 'inherit' }}>
                              {it.qty > 0 ? '+' : ''}{it.qty}
                            </td>
                            <td style={{ textAlign: 'end', fontVariantNumeric: 'tabular-nums',
                                         color: isReturn ? 'var(--danger)' : 'inherit', fontWeight: 600 }}>
                              ₪{Math.round(it.total).toLocaleString('he-IL')}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
          <div style={{ padding: '10px 18px', borderTop: '1px solid var(--line)', fontSize: 12, color: 'var(--ink-3)' }}>
            ℹ️ פריטים שהוחזרו (↩) חזרו אוטומטית למלאי במחזור הבא. פריטים שניתנו בהחלפה (+) ירדו מהמלאי.
          </div>
        </Card>
      )}

      {/* 🎟️ קופונים (זיכוי-עתיד מאספיריט) */}
      {coupons_count > 0 && (
        <Card title="🎟️ שוברים — זיכוי-עתיד מאספיריט"
              sub={`${coupons_count} בקבוקים מומשו · שווי-מכירה ₪${Math.round(coupons_value_incl).toLocaleString('he-IL')} · עלות ₪${Math.round(coupons_cost_excl).toLocaleString('he-IL')} (יזוכה בסוף חודש)`}>
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>מוצר</th>
                  <th style={{ textAlign: 'end' }}>כמות</th>
                  <th style={{ textAlign: 'end' }}>עלות ליחידה (ללא מע״מ)</th>
                  <th style={{ textAlign: 'end' }}>סה״כ עלות</th>
                  <th>סניף</th>
                </tr>
              </thead>
              <tbody>
                {(coupons || []).map((c, i) => (
                  <tr key={i}>
                    <td style={{ fontWeight: 500 }}>{c.name}</td>
                    <td style={{ textAlign: 'end', fontVariantNumeric: 'tabular-nums' }}>{c.qty}</td>
                    <td style={{ textAlign: 'end', fontVariantNumeric: 'tabular-nums' }}>₪{(c.cost_excl_per_unit || 0).toFixed(2)}</td>
                    <td style={{ textAlign: 'end', fontVariantNumeric: 'tabular-nums', fontWeight: 700, color: 'var(--ok)' }}>
                      ₪{((c.cost_excl_per_unit || 0) * (c.qty || 0)).toFixed(0)}
                    </td>
                    <td>{c.branch}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="muted" style={{ fontSize: 12, padding: 8 }}>
            ℹ️ שוברים = לקוחות שקיבלו בקבוק בחינם. הכסף לא נכנס לקופה היום — נקבל זיכוי מאספיריט לפי מחיר-עלות בסוף חודש. (מופיע ב"התאמה לקופה" למעלה.)
          </div>
        </Card>
      )}

      {/* 📦 כניסות סחורה (ת.מ. רכש) */}
      {incoming_purchases.length > 0 && (
        <Card title="📦 כניסות סחורה" sub={`${incoming_purchases.length} פריטים התקבלו מספקים`}>
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>מוצר</th>
                  <th style={{ textAlign: 'end' }}>כמות</th>
                  <th>ספק</th>
                  <th style={{ textAlign: 'end' }}>עלות בדוח</th>
                  <th style={{ textAlign: 'end' }}>עלות בקובץ</th>
                  <th>סניף</th>
                </tr>
              </thead>
              <tbody>
                {incoming_purchases.map((ip, i) => {
                  const diff = ip.cost_doc && ip.cost_file ? (ip.cost_doc - ip.cost_file) : 0;
                  const hasDiff = Math.abs(diff) > 1;
                  return (
                    <tr key={i}>
                      <td style={{ fontWeight: 500 }}>{ip.name}</td>
                      <td style={{ textAlign: 'end', fontVariantNumeric: 'tabular-nums' }}>{ip.qty}</td>
                      <td style={{ fontSize: 12 }}>{ip.supplier}</td>
                      <td style={{ textAlign: 'end', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                        {ip.cost_doc ? `₪${ip.cost_doc.toFixed(0)}` : '—'}
                      </td>
                      <td style={{ textAlign: 'end', fontVariantNumeric: 'tabular-nums', color: hasDiff ? 'var(--warn)' : 'var(--ink-3)' }}>
                        {ip.cost_file ? `₪${ip.cost_file.toFixed(0)}` : '—'}
                        {hasDiff && <span style={{ fontSize: 10, marginRight: 4 }}>{diff > 0 ? `+${diff.toFixed(0)}` : diff.toFixed(0)}</span>}
                      </td>
                      <td>{ip.branch}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 🔄 העברות בין סניפים */}
      {incoming_transfers.length > 0 && (
        <Card title="🔄 העברות בין סניפים" sub={`${incoming_transfers.length} פריטים הועברו`}>
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>מוצר</th>
                  <th style={{ textAlign: 'end' }}>כמות</th>
                  <th>מסניף</th>
                  <th>לסניף</th>
                </tr>
              </thead>
              <tbody>
                {incoming_transfers.map((it, i) => (
                  <tr key={i}>
                    <td style={{ fontWeight: 500 }}>{it.name}</td>
                    <td style={{ textAlign: 'end', fontVariantNumeric: 'tabular-nums' }}>{it.qty}</td>
                    <td style={{ fontSize: 12 }}>{it.source}</td>
                    <td>{it.branch}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 🆕 מוצרים חדשים */}
      {new_products.length > 0 && (
        <Card title="🆕 מוצרים חדשים" sub={`${new_products.length} מוצרים שנוספו לקובץ היום`}>
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>ברקוד</th>
                  <th>שם</th>
                  <th>ספק</th>
                </tr>
              </thead>
              <tbody>
                {new_products.map((np, i) => (
                  <tr key={i}>
                    <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{np.barcode}</td>
                    <td>{np.name}</td>
                    <td>{np.supplier}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 📦 לקוחות חיצוניים (וולט / תן ביס / פורטונה) — מופרד מ-KPI החנות */}
      {external_clients.length > 0 && (
        <Card title="📦 לקוחות חיצוניים" sub={`${external_clients.length} ערוצים · לא נכלל במחזור החנות`}>
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>לקוח</th>
                  <th style={{ textAlign: 'end' }}>יח׳</th>
                  <th style={{ textAlign: 'end' }}>שווי קמעונאי ({_vatLbl()})</th>
                  <th style={{ textAlign: 'end' }}>עלות סחורה</th>
                  <th style={{ textAlign: 'end' }}>צפי כניסה</th>
                </tr>
              </thead>
              <tbody>
                {external_clients.map((ec, i) => {
                  const isRel = ec.kind === 'related' || ec.pays_at_cost;
                  return (
                    <tr key={i}>
                      <td style={{ fontWeight: 500 }}>
                        {ec.name}
                        <span style={{ marginInlineStart: 6, fontSize: 11, padding: '1px 6px', borderRadius: 6,
                          background: isRel ? 'var(--warn-bg, #fef3c7)' : 'var(--accent-bg, #e0f2fe)',
                          color: isRel ? 'var(--warn, #b45309)' : 'var(--accent, #0369a1)' }}>
                          {isRel ? 'עלות' : `עמלה ${Math.round(ec.commission_pct || 0)}%`}
                        </span>
                      </td>
                      <td style={{ textAlign: 'end', fontVariantNumeric: 'tabular-nums' }}>{ec.qty}</td>
                      <td style={{ textAlign: 'end', fontVariantNumeric: 'tabular-nums' }}>₪{Math.round(ec.retail_incl || 0).toLocaleString('he-IL')}</td>
                      <td style={{ textAlign: 'end', fontVariantNumeric: 'tabular-nums', color: 'var(--ink-2)' }}>₪{Math.round(ec.cost_excl || 0).toLocaleString('he-IL')}</td>
                      <td style={{ textAlign: 'end', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>₪{Math.round(ec.expected_net || 0).toLocaleString('he-IL')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* אם הכל ריק */}
      {top_sellers.length === 0 && generic_05.length === 0 && _discAnom.length === 0 && _clubTot === 0
        && _paFixed.length === 0 && new_products.length === 0 && promoEntries.length === 0
        && incoming_purchases.length === 0 && incoming_transfers.length === 0
        && external_clients.length === 0 && (
        <Card>
          <div style={{ padding: 24, textAlign: 'center', color: 'var(--ok)', fontSize: 14, fontWeight: 600 }}>
            ✅ אין חריגות או אירועים מיוחדים היום
          </div>
        </Card>
      )}
    </>
  );
};

// === Monthly — בחירת טווח חודשים ===
const Monthly = ({ activeBranch = 'both' }) => {
  useLiveData();   // re-render אחרי refreshData
  const isMobileM = useIsMobile();   // A4: P&L+תזרים ככרטיסי-חודש במובייל
  const all = window.MONTHLY || [];
  const [from, setFrom] = useState(0);
  const [to, setTo] = useState(Math.max(0, all.length - 1));
  const lo = Math.min(from, to), hi = Math.max(from, to);
  const sel = all.slice(lo, hi + 1);
  // בורר חודש בודד לכרטיסים המפורטים (רכש לפי ספק + רווח אמיתי) — ברירת מחדל: החודש הנוכחי
  const curIdx = (() => { const i = all.findIndex((m) => m.current); return i >= 0 ? i : Math.max(0, all.length - 1); })();
  const [detail, setDetail] = useState(curIdx);
  const detailIdx = Math.min(detail, Math.max(0, all.length - 1));
  const curM = all[detailIdx] || null;
  // אם MONTHLY עוד ריק בעת ה-mount (hard-refresh ישירות למסך החודשי) — אתחל פעם אחת כשהדאטה מגיע,
  // אחרת to/detail נתקעים על 0 (חודש ישן/טווח ריק). לא דורס בחירה ידנית בריענונים הבאים.
  const seeded = useRef(false);
  useEffect(() => {
    if (!seeded.current && all.length > 0) {
      seeded.current = true;
      setTo(all.length - 1);
      setDetail(curIdx);
    }
  }, [all.length]);
  // לפי בורר הסניף — הגרף מציג את העמודה הרלוונטית בלבד
  const keys = activeBranch === 'mikado' ? ['mikado']
             : activeBranch === 'kohav'  ? ['kohav']
             : ['mikado', 'kohav'];
  const colors = activeBranch === 'mikado' ? [BRANCHES[0].color]
               : activeBranch === 'kohav'  ? [BRANCHES[1].color]
               : [BRANCHES[0].color, BRANCHES[1].color];
  const data = sel.map((m) => ({ label: m.m.split(' ')[0], mikado: m.mikado, kohav: m.kohav }));

  return (
    <div className="page">
      <div className="between">
        <div>
          <div className="crumbs">סיכום חודשי</div>
          <div className="page-title" style={{ fontSize: 22, marginTop: 4 }}>השוואה חודשית</div>
          <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
            {all.length} חודשים זמינים · בחר טווח להצגה
          </div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <div className="date-picker">
            <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>מ-</span>
            <select className="select" value={from} onChange={(e) => setFrom(+e.target.value)} style={{ border: 0, background: 'transparent' }}>
              {all.map((m, i) => <option key={i} value={i}>{m.m}</option>)}
            </select>
          </div>
          <div className="date-picker">
            <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>עד</span>
            <select className="select" value={to} onChange={(e) => setTo(+e.target.value)} style={{ border: 0, background: 'transparent' }}>
              {all.map((m, i) => <option key={i} value={i}>{m.m}</option>)}
            </select>
          </div>
        </div>
      </div>

      <Card title={`מחזור חודשי${activeBranch === 'both' ? ' לפי סניף' : (activeBranch === 'mikado' ? ' — מיקדו בלבד' : ' — כוכב הצפון בלבד')}`} sub={`${_vatLbl()} · ₪`}
        action={
          <div className="row" style={{ gap: 14, fontSize: 12 }}>
            {(activeBranch === 'both' || activeBranch === 'mikado') && (
              <span className="row" style={{ gap: 6 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: BRANCHES[0].color }} />מיקדו</span>
            )}
            {(activeBranch === 'both' || activeBranch === 'kohav') && (
              <span className="row" style={{ gap: 6 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: BRANCHES[1].color }} />כוכב הצפון</span>
            )}
          </div>
        }>
        {data.length ? (
          <ChartFold id="monthly-bars" label="הצג גרף (הנתונים בטבלה למטה)">
            <div style={{ padding: 16 }}>
              <GroupedBarChart data={data} keys={keys} colors={colors} fmt={(v) => fmtCompact(Math.round(v * _vatM()))} height={260} />
            </div>
          </ChartFold>
        ) : <div style={{ padding: 30, textAlign: 'center', color: 'var(--ink-3)' }}>אין נתונים בטווח.</div>}
      </Card>

      {(() => {
        // עמודות "חוץ-קופה" + "סה״כ" מוצגות רק כשבאמת יש הכנסה חוץ-קופתית (וולט/תן-ביס/אחר/הכנסה נוספת)
        // בטווח הנבחר — אחרת הן זהות ל"מחזור חנות" ורק מכפילות מידע.
        const extOf = (m) => {
          const fr = (window.FINANCE?.byMonth || {})[m.month] || {};
          return (Number(fr.wolt) || 0) + (Number(fr.tenbis) || 0) + (Number(fr.external_sales) || 0);
        };
        const hasExt = sel.some((m) => (extOf(m) + (Number(m.extra) || 0)) > 0);
        return (
          <Card title="טבלת סיכום חודשי" sub={`${sel.length} חודשים · ${_vatLbl()}${hasExt ? ' · כולל הכנסות חוץ-קופה' : ''}`}>
            <div className="table-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>חודש</th>
                    <th style={{ textAlign: 'end' }}>מחזור חנות</th>
                    <th style={{ textAlign: 'end' }}>מיקדו</th>
                    <th style={{ textAlign: 'end' }}>כוכב</th>
                    <th style={{ textAlign: 'end' }} title="רווח גולמי תמיד ללא מע״מ (מע״מ אינו רווח)">רווח גולמי <span className="muted" style={{ fontWeight: 400, fontSize: 10 }}>ללא מע״מ</span></th>
                    <th style={{ textAlign: 'end' }}>מרווח %</th>
                    <th style={{ textAlign: 'center' }}>ימים</th>
                    {hasExt && <th style={{ textAlign: 'end' }}>חוץ-קופה</th>}
                    {hasExt && <th style={{ textAlign: 'end' }}>סה״כ</th>}
                  </tr>
                </thead>
                <tbody>
                  {[...sel].reverse().map((m) => {
                    const ext = extOf(m) / money.VAT_M;   // וולט/תן-ביס/חיצוני מוזנים כולל מע"מ → ללא מע"מ, כמו m.total (אחר כך ×_vatM לתצוגה)
                    const total = m.total + m.extra + ext;
                    const marginGood = m.margin >= 25;
                    return (
                      <tr key={m.m} style={m.current ? { background: 'var(--accent-soft)' } : {}}>
                        <td style={{ fontWeight: 700 }}>{m.m}{m.current && <Badge tone="accent" style={{ marginInlineStart: 6 }}>נוכחי</Badge>}</td>
                        <td style={{ textAlign: 'end', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>₪{Math.round(m.total * _vatM()).toLocaleString('he-IL')}</td>
                        <td style={{ textAlign: 'end', fontVariantNumeric: 'tabular-nums' }}>₪{Math.round(m.mikado * _vatM()).toLocaleString('he-IL')}</td>
                        <td style={{ textAlign: 'end', fontVariantNumeric: 'tabular-nums' }}>₪{Math.round(m.kohav * _vatM()).toLocaleString('he-IL')}</td>
                        <td style={{ textAlign: 'end', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>₪{m.profit.toLocaleString('he-IL')}</td>
                        <td style={{ textAlign: 'end' }}><span className={`badge ${marginGood ? 'ok' : 'warn'}`}>{m.margin.toFixed(1)}%</span></td>
                        <td style={{ textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{m.days}</td>
                        {hasExt && <td style={{ textAlign: 'end', fontVariantNumeric: 'tabular-nums', color: ext > 0 ? 'var(--accent-strong)' : 'var(--ink-3)' }}>{ext > 0 ? `₪${Math.round(ext * _vatM()).toLocaleString('he-IL')}` : '—'}</td>}
                        {hasExt && <td style={{ textAlign: 'end', fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: 'var(--accent-strong)' }}>₪{Math.round(total * _vatM()).toLocaleString('he-IL')}</td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        );
      })()}

      {/* 🧾 התאמה לקופה — חודשי (מחזור-נטו → גולמי דוח-Z) */}
      {(() => {
        if (!curM) return null;
        const dd = window.DAILY_DETAILS || {};
        let net = 0, b2b = 0, coup = 0;
        Object.keys(dd).forEach((dt) => {
          if (dt.slice(0, 7) !== curM.month) return;
          const d = dd[dt];
          net += d.total_revenue || 0;
          coup += d.coupons_value_incl || 0;
          (d.external_clients || []).forEach((e) => {
            if (e.kind === 'related' || (e.pays_at_cost && e.kind !== 'delivery')) {
              b2b += Number(e.doc_total) || Number(e.retail_incl) || 0;
            }
          });
        });
        if (b2b <= 0 && coup <= 0) return null;
        const gross = net + b2b + coup;
        const line = (label, val, color, hint) => (
          <div className="between" style={{ fontSize: 14, ...(color ? { color } : {}) }}>
            <span>{label}{hint && <span className="muted" style={{ fontSize: 11, marginInlineStart: 4 }}>{hint}</span>}</span>
            <b style={{ fontVariantNumeric: 'tabular-nums' }}>₪{Math.round(val).toLocaleString('he-IL')}</b>
          </div>
        );
        return (
          <Card title="🧾 התאמה לקופה — חודשי" sub={`${curM.m} · מחזור-נטו ↔ גולמי דוח-Z`}>
            <div style={{ padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {line('מחזור-חנות נטו (אפליקציה)', net)}
              {b2b > 0 && line('+ פורטונה / הקפה B2B', b2b, 'var(--accent-strong)', '(תשלום סוף-חודש)')}
              {coup > 0 && line('+ שוברים', coup, 'var(--accent-strong)', '(זיכוי אספיריט)')}
              <div className="between" style={{ borderTop: '2px solid var(--line)', paddingTop: 6, marginTop: 2, fontWeight: 800, fontSize: 15 }}>
                <span>= גולמי קופה (דוח-Z)</span>
                <span style={{ fontVariantNumeric: 'tabular-nums' }}>₪{Math.round(gross).toLocaleString('he-IL')}</span>
              </div>
            </div>
            <div className="muted" style={{ fontSize: 12, padding: '0 14px 10px', lineHeight: 1.5 }}>
              ℹ️ הפער מול דוח-Z = פורטונה (הקפה, נכנס סוף-חודש) + שוברים (זיכוי אספיריט). שניהם כסף אמיתי שלא נכנס לקופה ביום המכירה.
            </div>
          </Card>
        );
      })()}

      {/* 🎫 הנחות מועדון יין בעיר — סיכום חודשי (מ-daily_details של החודש הנבחר) */}
      {(() => {
        if (!curM) return null;
        const dd = window.DAILY_DETAILS || {};
        let mk = 0, kc = 0, cmk = 0, ckc = 0;
        Object.keys(dd).forEach((dt) => {
          if (dt.slice(0, 7) !== curM.month) return;
          const s = dd[dt].club_discount_summary || {};
          const m = s.mikado || {}, k = s.kochav || s.kohav || {};
          mk += m.total || 0; cmk += m.count || 0;
          kc += k.total || 0; ckc += k.count || 0;
        });
        const showMik = activeBranch !== 'kohav', showKoc = activeBranch !== 'mikado';
        const tot = (showMik ? mk : 0) + (showKoc ? kc : 0);
        if (tot <= 0) return null;
        return (
          <Card title="🎫 הנחות מועדון יין בעיר — חודשי" sub={`${curM.m} · סה"כ ₪${tot.toLocaleString('he-IL')} הנחה למועדון`}>
            <div className="table-wrap">
              <table className="tbl">
                <thead><tr><th>סניף</th><th style={{ textAlign: 'end' }}>₪ הנחה</th><th style={{ textAlign: 'end' }}>עסקאות</th></tr></thead>
                <tbody>
                  {showMik && <tr><td>מיקדו</td><td style={{ textAlign: 'end', fontWeight: 600 }}>₪{mk.toLocaleString('he-IL')}</td><td style={{ textAlign: 'end' }}>{cmk}</td></tr>}
                  {showKoc && <tr><td>כוכב הצפון</td><td style={{ textAlign: 'end', fontWeight: 600 }}>₪{kc.toLocaleString('he-IL')}</td><td style={{ textAlign: 'end' }}>{ckc}</td></tr>}
                </tbody>
              </table>
            </div>
          </Card>
        );
      })()}

      {/* 🎟️ שוברים — סיכום חודשי (זיכוי-עתיד מאספיריט, מ-daily_details של החודש) */}
      {(() => {
        if (!curM) return null;
        const dd = window.DAILY_DETAILS || {};
        let cnt = 0, cost = 0, val = 0;
        const byProd = {};
        Object.keys(dd).forEach((dt) => {
          if (dt.slice(0, 7) !== curM.month) return;
          const d = dd[dt];
          cnt += d.coupons_count || 0;
          cost += d.coupons_cost_excl || 0;
          val += d.coupons_value_incl || 0;
          (d.coupons || []).forEach((c) => {
            const k = c.barcode || c.name;
            if (!byProd[k]) byProd[k] = { name: c.name, qty: 0, cost: 0 };
            byProd[k].qty += c.qty || 0;
            byProd[k].cost += (c.cost_excl_per_unit || 0) * (c.qty || 0);
          });
        });
        if (cnt <= 0) return null;
        const rows = Object.keys(byProd).map(k => byProd[k]).sort((a, b) => b.qty - a.qty);
        return (
          <Card title="🎟️ שוברים — חודשי"
                sub={`${curM.m} · ${cnt} בקבוקים · שווי-מכירה ₪${Math.round(val).toLocaleString('he-IL')} · זיכוי-צפוי מאספיריט ₪${Math.round(cost).toLocaleString('he-IL')} (עלות)`}>
            <div className="table-wrap">
              <table className="tbl">
                <thead><tr><th>מוצר</th><th style={{ textAlign: 'end' }}>כמות</th><th style={{ textAlign: 'end' }}>זיכוי-צפוי (עלות)</th></tr></thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i}>
                      <td style={{ fontWeight: 500 }}>{r.name}</td>
                      <td style={{ textAlign: 'end', fontVariantNumeric: 'tabular-nums' }}>{r.qty}</td>
                      <td style={{ textAlign: 'end', fontVariantNumeric: 'tabular-nums', fontWeight: 600, color: 'var(--ok)' }}>₪{Math.round(r.cost).toLocaleString('he-IL')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="muted" style={{ fontSize: 12, padding: 8 }}>
              ℹ️ הזיכוי מאספיריט מגיע באמצע/סוף חודש לפי מחיר-עלות. השווה מול הזיכוי בחשבונית הספק.
            </div>
          </Card>
        );
      })()}

      {/* ─── טבלה 1: רווח והפסד (P&L) — גישת רווחיות: מחזור − עלות הסחורה שנמכרה (COGS) − הוצאות ─── */}
      <Card title="📊 רווח והפסד (P&L)" sub="גישת רווחיות · מחזור − עלות הסחורה שנמכרה (COGS) − הוצאות · כל הסכומים ללא מע״מ">
        {isMobileM ? (
          <div className="mcard-list" style={{ padding: '10px 12px' }}>
            {[...sel].reverse().map((m) => {
              const finRow = (window.FINANCE?.byMonth || {})[m.month] || {};
              const ext = Number(finRow.extContribution) || 0;   // חוץ-קופה נטו: הכנסה ÷ מע"מ − עלות סחורה (וולט/תן-ביס) − עמלה
              const exp = Number(finRow.expenseNet) || 0;   // הוצאות ללא מע"מ (שכר/ארנונה כמו שהם)
              const rev = Math.round(m.total);
              const gross = Math.round(m.profit);
              const cogs = rev - gross;
              const net = gross + ext - exp;
              const pct = rev > 0 ? (net / rev) * 100 : 0;
              const cell = (label, val, color) => (
                <div className="mcard-meta-item">
                  <div className="mcard-meta-label">{label}</div>
                  <div className="mcard-meta-value" style={color ? { color } : undefined}>{val}</div>
                </div>
              );
              return (
                <div key={`plm-${m.m}`} className="mcard" style={m.current ? { borderColor: 'var(--accent)' } : undefined}>
                  <div className="mcard-head">
                    <div className="mcard-title">{m.m} {m.current && <Badge tone="accent">נוכחי</Badge>} {finRow.salaries_source === 'estimate' && <span title='אין שעות לחודש זה — שכר = ממוצע חודשים עם שעות'><Badge tone="warn">שכר משוער</Badge></span>}</div>
                    <div style={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: net >= 0 ? 'var(--ok)' : 'var(--danger)' }}>
                      ₪{Math.round(net).toLocaleString('he-IL')}
                    </div>
                  </div>
                  <div className="mcard-meta">
                    {cell('מחזור', `₪${rev.toLocaleString('he-IL')}`)}
                    {cell('עלות סחורה', cogs > 0 ? `₪${cogs.toLocaleString('he-IL')}` : '—', 'var(--danger)')}
                    {cell('רווח גולמי', `₪${gross.toLocaleString('he-IL')}`, 'var(--ok)')}
                    {cell('חוץ-קופה נטו', ext ? `₪${Math.round(ext).toLocaleString('he-IL')}` : '—', ext < 0 ? 'var(--danger)' : undefined)}
                    {cell('הוצאות', exp > 0 ? `₪${Math.round(exp).toLocaleString('he-IL')}` : '—', 'var(--danger)')}
                    {cell('מרווח', `${pct.toFixed(1)}%`, pct >= 0 ? 'var(--ok)' : 'var(--danger)')}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>חודש</th>
                <th style={{ textAlign: 'end' }}>מחזור</th>
                <th style={{ textAlign: 'end' }}>עלות סחורה שנמכרה</th>
                <th style={{ textAlign: 'end' }}>רווח גולמי</th>
                <th style={{ textAlign: 'end' }}>חוץ-קופה נטו</th>
                <th style={{ textAlign: 'end' }}>הוצאות</th>
                <th style={{ textAlign: 'end' }}>רווח נטו</th>
                <th style={{ textAlign: 'end' }}>מרווח %</th>
              </tr>
            </thead>
            <tbody>
              {[...sel].reverse().map((m) => {
                const finRow = (window.FINANCE?.byMonth || {})[m.month] || {};
                const ext = Number(finRow.extContribution) || 0;   // חוץ-קופה נטו: הכנסה ÷ מע"מ − עלות סחורה (וולט/תן-ביס) − עמלה
                const exp = Number(finRow.expenseNet) || 0;   // הוצאות ללא מע"מ (שכר/ארנונה כמו שהם)
                const rev = Math.round(m.total);        // ללא מע״מ
                const gross = Math.round(m.profit);     // = מחזור − COGS
                const cogs = rev - gross;               // עלות הסחורה שנמכרה בפועל
                const net = gross + ext - exp;          // רווח נטו (P&L)
                const pct = rev > 0 ? (net / rev) * 100 : 0;
                const netOK = net >= 0;
                const numS = { textAlign: 'end', fontVariantNumeric: 'tabular-nums' };
                return (
                  <tr key={`pl-${m.m}`} style={m.current ? { background: 'var(--accent-soft)' } : {}}>
                    <td style={{ fontWeight: 700 }}>{m.m}{m.current && <Badge tone="accent" style={{ marginInlineStart: 6 }}>נוכחי</Badge>} {finRow.salaries_source === 'estimate' && <span title='אין שעות לחודש זה — שכר = ממוצע חודשים עם שעות'><Badge tone="warn">שכר משוער</Badge></span>}</td>
                    <td style={{ ...numS, fontWeight: 700 }}>₪{rev.toLocaleString('he-IL')}</td>
                    <td style={{ ...numS, color: cogs > 0 ? 'var(--danger)' : 'var(--ink-3)' }}>
                      {cogs > 0 ? `₪${cogs.toLocaleString('he-IL')}` : '—'}
                    </td>
                    <td style={{ ...numS, fontWeight: 600, color: 'var(--ok)' }}>₪{gross.toLocaleString('he-IL')}</td>
                    <td style={{ ...numS, color: ext > 0 ? 'var(--accent-strong)' : ext < 0 ? 'var(--danger)' : 'var(--ink-3)' }}
                        title={`הכנסה ₪${Math.round(finRow.incomeNet || 0).toLocaleString('he-IL')} − עלות סחורה וולט/תן-ביס/חיצוני ₪${Math.round(finRow.deliveryCogs || 0).toLocaleString('he-IL')}${finRow.deliveryCogsEst ? ' (משוערת — לא נרשם בקופה)' : ''} − עמלה ₪${Math.round(finRow.deliveryCommission || 0).toLocaleString('he-IL')} (ללא מע״מ)`}>
                      {ext ? `₪${Math.round(ext).toLocaleString('he-IL')}` : '—'}
                    </td>
                    <td style={{ ...numS, color: exp > 0 ? 'var(--danger)' : 'var(--ink-3)' }}
                        title={(finRow.expMik || finRow.expKoc) ?
                          `מיקדו ₪${Math.round(finRow.expMik).toLocaleString('he-IL')} · כוכב ₪${Math.round(finRow.expKoc).toLocaleString('he-IL')} · משותף ₪${Math.round(finRow.expShared).toLocaleString('he-IL')}` : undefined}>
                      {exp > 0 ? `₪${Math.round(exp).toLocaleString('he-IL')}` : '—'}
                      {(finRow.expMik > 0 || finRow.expKoc > 0) && (
                        <div className="muted" style={{ fontSize: 10 }}>
                          מ׳ {Math.round(finRow.expMik / 1000)}K · כ׳ {Math.round(finRow.expKoc / 1000)}K
                        </div>
                      )}
                    </td>
                    <td style={{ ...numS, fontWeight: 800, color: netOK ? 'var(--ok)' : 'var(--danger)' }}>
                      ₪{Math.round(net).toLocaleString('he-IL')}
                    </td>
                    <td style={{ textAlign: 'end' }}>
                      <span className={`badge ${pct >= 10 ? 'ok' : pct >= 0 ? 'warn' : 'danger'}`}>{pct.toFixed(1)}%</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        )}
        <div className="muted" style={{ fontSize: 11, padding: 14, lineHeight: 1.5 }}>
          💡 <b>גישת רווחיות (P&L):</b> נמדדת רק <b>עלות הסחורה שנמכרה</b> בפועל (COGS) מול המכירות — לא כל הרכש.
          <b>חוץ-קופה נטו</b> = הכנסות וולט/תן-ביס/חיצוני ללא מע״מ − עלות הסחורה שיצאה (תעודות משלוח לוולט/תן-ביס/ניו בר/אירועים) − עמלה (וולט 17%, תן ביס ~12% — לפי הדוחות).
          <br />רווח נטו = רווח גולמי + חוץ-קופה נטו − הוצאות (שכר/שכ״ד/חשמל…). כל הסכומים ללא מע״מ — מחוץ-קופה ומההוצאות מורד המע״מ, חוץ משכר, ארנונה והוצאות שסומנו פטורות.
        </div>
      </Card>

      {/* ─── טבלה 2: תזרים מזומנים (Cash Flow) — גישת מזומן: כסף שנכנס − כל הרכש ששולם − הוצאות ─── */}
      <Card title="💵 תזרים מזומנים (Cash Flow)" sub="גישת מזומן · מכירות + חוץ-קופה − רכש ששולם לספקים − הוצאות · כל הסכומים כולל מע״מ">
        {isMobileM ? (
          <div className="mcard-list" style={{ padding: '10px 12px' }}>
            {[...sel].reverse().map((m) => {
              const finRow = (window.FINANCE?.byMonth || {})[m.month] || {};
              const ext = (Number(finRow.totalIncome) || 0) - (Number(finRow.deliveryCommission) || 0) * money.VAT_M;   // נכנס בפועל: ברוטו − עמלה כולל מע"מ
              const exp = (finRow.totalExpense || 0);
              const salesIncl = Math.round(money.incl(m.total));
              const purchIncl = Math.round(Number(finRow.purchPaid) || 0);   // תשלומים לספקים החודש (מודל תשלום)
              const vat = Math.round(Number(finRow.vatPaid) || 0);          // מע"מ ששולם ב-15 לחודש זה
              const cashNet = salesIncl + ext - purchIncl - exp - vat;
              const cell = (label, val, color) => (
                <div className="mcard-meta-item">
                  <div className="mcard-meta-label">{label}</div>
                  <div className="mcard-meta-value" style={color ? { color } : undefined}>{val}</div>
                </div>
              );
              return (
                <div key={`cfm-${m.m}`} className="mcard" style={m.current ? { borderColor: 'var(--accent)' } : undefined}>
                  <div className="mcard-head">
                    <div className="mcard-title">{m.m} {m.current && <Badge tone="accent">נוכחי</Badge>} {(finRow.purchPartial || finRow.cashPartial || finRow.vatPartial) && <span title='נוב׳-דצמ׳ 2025: רכש החודש נמוך מאוד מעלות הסחורה שנמכרה — תעודות רכש חסרות בקופה. התזרים והמע״מ (ששולם בינואר) לא אמינים'><Badge tone="warn">רכש חלקי</Badge></span>}</div>
                    <div style={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: cashNet >= 0 ? 'var(--ok)' : 'var(--danger)' }}>
                      ₪{Math.round(cashNet).toLocaleString('he-IL')}
                    </div>
                  </div>
                  <div className="mcard-meta">
                    {cell('מכירות', `₪${salesIncl.toLocaleString('he-IL')}`)}
                    {cell('חוץ-קופה', ext > 0 ? `₪${Math.round(ext).toLocaleString('he-IL')}` : '—')}
                    {cell('תשלום לספקים', purchIncl > 0 ? `₪${purchIncl.toLocaleString('he-IL')}` : '—', 'var(--danger)')}
                    {cell('הוצאות', exp > 0 ? `₪${Math.round(exp).toLocaleString('he-IL')}` : '—', 'var(--danger)')}
                    {cell(vat >= 0 ? 'מע״מ ששולם' : 'החזר מע״מ', vat ? `₪${Math.abs(vat).toLocaleString('he-IL')}` : '—', vat > 0 ? 'var(--danger)' : 'var(--ok)')}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>חודש</th>
                <th style={{ textAlign: 'end' }}>מכירות</th>
                <th style={{ textAlign: 'end' }}>חוץ-קופה</th>
                <th style={{ textAlign: 'end' }} title="אספיריט (חשבונית מרכזת, ~96% מהרכש) ≈ 10 ימים אחרי הקנייה · ספקים ישירים ≈ חודש">תשלום לספקים</th>
                <th style={{ textAlign: 'end' }}>הוצאות</th>
                <th style={{ textAlign: 'end' }} title="מע״מ דו-חודשי ששולם ב-15 לחודש זה (על התקופה הקודמת)">מע״מ ששולם</th>
                <th style={{ textAlign: 'end' }}>תזרים נטו</th>
                <th style={{ textAlign: 'end' }}>% מהמכירות</th>
              </tr>
            </thead>
            <tbody>
              {[...sel].reverse().map((m) => {
                const finRow = (window.FINANCE?.byMonth || {})[m.month] || {};
                const ext = (Number(finRow.totalIncome) || 0) - (Number(finRow.deliveryCommission) || 0) * money.VAT_M;   // נכנס בפועל: ברוטו − עמלה כולל מע"מ
                const exp = (finRow.totalExpense || 0);
                const salesIncl = Math.round(money.incl(m.total));          // מזומן שנכנס = כולל מע״מ
                const purchIncl = Math.round(Number(finRow.purchPaid) || 0);   // תשלומים לספקים החודש (מודל תשלום)
                const vat = Math.round(Number(finRow.vatPaid) || 0);          // מע"מ ששולם ב-15 לחודש זה
                const cashNet = salesIncl + ext - purchIncl - exp - vat;
                const pct = salesIncl > 0 ? (cashNet / salesIncl) * 100 : 0;
                const cashOK = cashNet >= 0;
                const numS = { textAlign: 'end', fontVariantNumeric: 'tabular-nums' };
                return (
                  <tr key={`cf-${m.m}`} style={m.current ? { background: 'var(--accent-soft)' } : {}}>
                    <td style={{ fontWeight: 700 }}>{m.m}{m.current && <Badge tone="accent" style={{ marginInlineStart: 6 }}>נוכחי</Badge>} {(finRow.purchPartial || finRow.cashPartial || finRow.vatPartial) && <span title='נוב׳-דצמ׳ 2025: רכש החודש נמוך מאוד מעלות הסחורה שנמכרה — תעודות רכש חסרות בקופה. התזרים והמע״מ (ששולם בינואר) לא אמינים'><Badge tone="warn">רכש חלקי</Badge></span>}</td>
                    <td style={{ ...numS, fontWeight: 700 }}>₪{salesIncl.toLocaleString('he-IL')}</td>
                    <td style={{ ...numS, color: ext > 0 ? 'var(--accent-strong)' : 'var(--ink-3)' }}>
                      {ext > 0 ? `₪${Math.round(ext).toLocaleString('he-IL')}` : '—'}
                    </td>
                    <td style={{ ...numS, color: purchIncl > 0 ? 'var(--danger)' : 'var(--ink-3)' }}
                        title={`נקנה החודש ₪${Math.round(money.incl(m.purchases)).toLocaleString('he-IL')} (כולל מע״מ)`}>
                      {purchIncl > 0 ? `₪${purchIncl.toLocaleString('he-IL')}` : '—'}
                    </td>
                    <td style={{ ...numS, color: exp > 0 ? 'var(--danger)' : 'var(--ink-3)' }}>
                      {exp > 0 ? `₪${Math.round(exp).toLocaleString('he-IL')}` : '—'}
                    </td>
                    <td style={{ ...numS, color: vat > 0 ? 'var(--danger)' : vat < 0 ? 'var(--ok)' : 'var(--ink-3)' }}
                        title={`עסקאות ₪${Math.round(finRow.vatOut || 0).toLocaleString('he-IL')} − תשומות ₪${Math.round(finRow.vatIn || 0).toLocaleString('he-IL')}`}>
                      {vat ? (vat < 0 ? `החזר ₪${(-vat).toLocaleString('he-IL')}` : `₪${vat.toLocaleString('he-IL')}`) : '—'}
                    </td>
                    <td style={{ ...numS, fontWeight: 800, color: cashOK ? 'var(--ok)' : 'var(--danger)' }}>
                      ₪{Math.round(cashNet).toLocaleString('he-IL')}
                    </td>
                    <td style={{ textAlign: 'end' }}>
                      <span className={`badge ${pct >= 10 ? 'ok' : pct >= 0 ? 'warn' : 'danger'}`}>{pct.toFixed(1)}%</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        )}
        <div className="muted" style={{ fontSize: 11, padding: 14, lineHeight: 1.5 }}>
          💡 <b>גישת מזומן (Cash Flow):</b> כסף שנכנס פחות כסף שיצא בפועל באותו חודש — כולל תשלום על <b>כל הרכש</b> (גם סחורה שעוד לא נמכרה), שכר, הוצאות ותשלום המע״מ. כולל מע״מ.
          <br /><b>תשלום לספקים</b> = לפי מועד תשלום, לא לפי חודש הקנייה: ספקי החשבונית המרכזת של אספיריט (~96% מהרכש — טמפו, קסטל, אקרמן, קוקה קולה, פלטר, הכרם…) משולמים שבועית, ~10 ימים אחרי הקנייה (נבדק מול כרטסת אספיריט יוני–נוב'); ספקים ישירים ~חודש. ריחוף מעל העמודה מציג כמה נקנה החודש.
          <br /><b>מע״מ ששולם</b> = התשלום הדו-חודשי ב-15 לחודש (עסקאות − תשומות של התקופה הקודמת). החודש הנוכחי = עד היום (המכירות חלקיות, התשלומים על רכש החודש הקודם כבר יוצאים).
        </div>
      </Card>

      {/* ─── בורר חודש בודד — מזין את שני הכרטיסים המפורטים שלמטה ─── */}
      {all.length > 0 && (
        <div className="between" style={{ marginTop: 8 }}>
          <div>
            <div className="page-title" style={{ fontSize: 16 }}>תצוגה חודשית מפורטת</div>
            <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>רכש לפי ספק + רווח אמיתי — לחודש הנבחר</div>
          </div>
          <div className="date-picker">
            <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>חודש</span>
            <select className="select" value={detailIdx} onChange={(e) => setDetail(+e.target.value)} style={{ border: 0, background: 'transparent' }}>
              {all.map((m, i) => <option key={i} value={i}>{m.m}{m.current ? ' (נוכחי)' : ''}</option>)}
            </select>
          </div>
        </div>
      )}

      {/* ─── רכש וחבות לפי ספק — תזרים: כמה לשלם לכל ספק ומתי (לחודש הנבחר) ─── */}
      {(() => {
        const cur = curM;
        if (!cur) return null;
        const rows = ((window.SUPPLIER_PURCHASES?.byMonth) || {})[cur.month] || [];
        const [yy, mm] = String(cur.month).split('-').map(Number);
        const monthEnd = new Date(yy, mm, 0);   // יום אחרון של החודש (mm 1-מבוסס → אינדקס JS = החודש הבא, יום 0)
        const payDate = (d) => { const x = new Date(monthEnd); x.setDate(x.getDate() + d); return x.toLocaleDateString('he-IL'); };
        // קיבוץ לפי ספק מותאם (matchSupplier) — מאחד שמות מלאים/וריאנטים לרשומה קנונית.
        // לא-מותאם נשאר בשם הגולמי ומסומן ❓ (הוסף מילת-זיהוי בהגדרות כדי לאחד).
        const groups = {};
        rows.forEach((r) => {
          const m = window.matchSupplier && window.matchSupplier(r.supplier);
          const key = m ? m.name : r.supplier;
          const g = groups[key] || (groups[key] = { name: key, matched: !!m, days: m ? m.payment_terms_days : 30, incl: 0, mik: 0, koc: 0 });
          g.incl += r.amount_incl; g.mik += r.incl_mikado; g.koc += r.incl_kochav;
        });
        const grouped = Object.keys(groups).map((k) => groups[k]).sort((a, b) => b.incl - a.incl);
        const tot = grouped.reduce((a, g) => ({ incl: a.incl + g.incl, mik: a.mik + g.mik, koc: a.koc + g.koc }), { incl: 0, mik: 0, koc: 0 });
        const numS = { textAlign: 'end', fontVariantNumeric: 'tabular-nums' };
        return (
          <Card title={`💸 רכש וחבות לפי ספק · ${cur.m}`} sub="כמה לשלם לכל ספק + תאריך תשלום צפוי (סוף חודש + תנאי תשלום) · כולל מע״מ">
            {grouped.length ? (
              <div className="table-wrap">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>ספק</th>
                      <th style={{ textAlign: 'end' }}>מיקדו</th>
                      <th style={{ textAlign: 'end' }}>כוכב</th>
                      <th style={{ textAlign: 'end' }}>לתשלום (כולל מע״מ)</th>
                      <th style={{ textAlign: 'center' }}>תנאי</th>
                      <th style={{ textAlign: 'end' }}>תאריך תשלום צפוי</th>
                    </tr>
                  </thead>
                  <tbody>
                    {grouped.map((g) => (
                      <tr key={`sp-${g.name}`}>
                        <td style={{ fontWeight: 700 }}>{g.name}</td>
                        <td style={{ ...numS, color: g.mik > 0 ? 'var(--ink-1)' : 'var(--ink-3)' }}>{g.mik > 0 ? `₪${Math.round(g.mik).toLocaleString('he-IL')}` : '—'}</td>
                        <td style={{ ...numS, color: g.koc > 0 ? 'var(--ink-1)' : 'var(--ink-3)' }}>{g.koc > 0 ? `₪${Math.round(g.koc).toLocaleString('he-IL')}` : '—'}</td>
                        <td style={{ ...numS, fontWeight: 800, color: 'var(--danger)' }}>₪{Math.round(g.incl).toLocaleString('he-IL')}</td>
                        <td style={{ textAlign: 'center' }}>
                          {g.matched
                            ? <span className="badge">שוטף {g.days}</span>
                            : <span className="badge warn" style={{ cursor: 'pointer' }} title="הגדר ספק + מילת-זיהוי בהגדרות" onClick={() => window.vintrackNav && window.vintrackNav('settings')}>❓ הגדר</span>}
                        </td>
                        <td style={{ ...numS, color: g.matched ? 'var(--ink-1)' : 'var(--ink-3)' }}>{payDate(g.days)}</td>
                      </tr>
                    ))}
                    <tr style={{ borderTop: '2px solid var(--line)', fontWeight: 800 }}>
                      <td>סה״כ</td>
                      <td style={numS}>₪{Math.round(tot.mik).toLocaleString('he-IL')}</td>
                      <td style={numS}>₪{Math.round(tot.koc).toLocaleString('he-IL')}</td>
                      <td style={{ ...numS, color: 'var(--danger)' }}>₪{Math.round(tot.incl).toLocaleString('he-IL')}</td>
                      <td colSpan={2} />
                    </tr>
                  </tbody>
                </table>
              </div>
            ) : <div style={{ padding: 30, textAlign: 'center', color: 'var(--ink-3)' }}>אין רכש רשום לחודש זה.</div>}
            <div className="muted" style={{ fontSize: 11, padding: 14, lineHeight: 1.5 }}>
              💡 הסכומים <b>כולל מע״מ</b> = הסכום שמשולם בפועל לספק. תאריך תשלום צפוי = סוף החודש + תנאי התשלום.
              <br />חודשים אחרונים מתבססים על הדוחות היומיים — ייתכן פער קל מול "רכש סחורה" ב-P&L עד עדכון קובץ ההיסטוריה.
            </div>
          </Card>
        );
      })()}

      {/* ─── לקוחות חיצוניים — סיכום חודשי (אגרגציה מ-DAILY_DETAILS לחודש הנבחר) ─── */}
      {(() => {
        const cur = curM;
        if (!cur) return null;
        const dd = window.DAILY_DETAILS || {};
        const prefix = String(cur.month) + '-';
        const agg = {};
        Object.keys(dd).forEach((dk) => {
          if (!dk.startsWith(prefix)) return;
          (dd[dk].external_clients || []).forEach((ec) => {
            const key = ec.id || ec.name;
            const g = agg[key] || (agg[key] = {
              name: ec.name, kind: ec.kind, commission_pct: ec.commission_pct,
              pays_at_cost: ec.pays_at_cost, qty: 0, retail_incl: 0, cost_excl: 0, expected_net: 0, days: 0,
            });
            g.qty += Number(ec.qty) || 0;
            g.retail_incl += Number(ec.retail_incl) || 0;
            g.cost_excl += Number(ec.cost_excl) || 0;
            g.expected_net += Number(ec.expected_net) || 0;
            g.days += 1;
          });
        });
        const rows = Object.values(agg).sort((a, b) => b.expected_net - a.expected_net);
        if (!rows.length) return null;
        const tot = rows.reduce((a, g) => ({
          qty: a.qty + g.qty, retail: a.retail + g.retail_incl,
          cost: a.cost + g.cost_excl, net: a.net + g.expected_net,
        }), { qty: 0, retail: 0, cost: 0, net: 0 });
        const numS = { textAlign: 'end', fontVariantNumeric: 'tabular-nums' };
        return (
          <Card title={`📦 לקוחות חיצוניים · ${cur.m}`}
            sub={`וולט / תן-ביס / פורטונה · ${rows.length} ערוצים · לא נכלל במחזור החנות`}>
            <div className="table-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>לקוח</th>
                    <th style={{ textAlign: 'end' }}>ימים</th>
                    <th style={{ textAlign: 'end' }}>יח׳</th>
                    <th style={{ textAlign: 'end' }}>שווי קמעונאי ({_vatLbl()})</th>
                    <th style={{ textAlign: 'end' }}>עלות סחורה</th>
                    <th style={{ textAlign: 'end' }}>צפי כניסה</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((g, i) => {
                    const isRel = g.kind === 'related' || g.pays_at_cost;
                    return (
                      <tr key={i}>
                        <td style={{ fontWeight: 500 }}>
                          {g.name}
                          <span style={{ marginInlineStart: 6, fontSize: 11, padding: '1px 6px', borderRadius: 6,
                            background: isRel ? 'var(--warn-bg, #fef3c7)' : 'var(--accent-bg, #e0f2fe)',
                            color: isRel ? 'var(--warn, #b45309)' : 'var(--accent, #0369a1)' }}>
                            {isRel ? 'עלות' : `עמלה ${Math.round(g.commission_pct || 0)}%`}
                          </span>
                        </td>
                        <td style={numS}>{g.days}</td>
                        <td style={numS}>{g.qty}</td>
                        <td style={numS}>₪{Math.round(g.retail_incl).toLocaleString('he-IL')}</td>
                        <td style={{ ...numS, color: 'var(--ink-2)' }}>₪{Math.round(g.cost_excl).toLocaleString('he-IL')}</td>
                        <td style={{ ...numS, fontWeight: 600 }}>₪{Math.round(g.expected_net).toLocaleString('he-IL')}</td>
                      </tr>
                    );
                  })}
                  <tr style={{ borderTop: '2px solid var(--line)', fontWeight: 800 }}>
                    <td>סה״כ</td>
                    <td />
                    <td style={numS}>{tot.qty}</td>
                    <td style={numS}>₪{Math.round(tot.retail).toLocaleString('he-IL')}</td>
                    <td style={numS}>₪{Math.round(tot.cost).toLocaleString('he-IL')}</td>
                    <td style={{ ...numS, color: 'var(--ok)' }}>₪{Math.round(tot.net).toLocaleString('he-IL')}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="muted" style={{ fontSize: 11, padding: 14, lineHeight: 1.5 }}>
              💡 "צפי כניסה" = הכסף שנכנס בפועל: משלוחים (וולט/תן-ביס) = שווי קמעונאי פחות עמלה; פורטונה = לפי עלות.
              נסרק מהפירוט היומי — דורש הרצת הצינור/backfill לימים חדשים.
            </div>
          </Card>
        );
      })()}

      {/* ─── רווח אמיתי — לחודש הנבחר ─── */}
      {(() => {
        const cur = curM;
        if (!cur) return null;
        const finRow = (window.FINANCE?.byMonth || {})[cur.month] || {};
        // הכל ללא מע"מ (P&L): חוץ-קופה ÷ מע"מ; הוצאות נטו (שכר/ארנונה ללא מע"מ — כמו שהם)
        const ext = Number(finRow.extContribution) || 0;   // אחרי עלות סחורה ועמלת וולט/תן-ביס
        const salaries = Number(finRow.salaries) || 0;   // משעות העובדים (data-live), אחרת ידני
        const otherExp = (Number(finRow.expenseNet) || 0) - salaries;
        const salLabel = finRow.salaries_source === 'estimate'
          ? '− עלות שכר (משוער — ממוצע חודשים עם שעות; אין שעות לחודש זה)'
          : finRow.salaries_source === 'payslip'
          ? `− עלות שכר (מתלושים בפועל · ${finRow.payroll_employees} עובדים)`
          : finRow.salaries_source === 'hours'
          ? `− עלות שכר (משעות · ${finRow.payroll_employees} עובדים · ${finRow.payroll_hours} ש׳)`
          : '− עלות שכר (הזנה ידנית)';
        const gross = cur.profit || 0;
        const net = gross + ext - otherExp - salaries;
        const margin = cur.total > 0 ? (net / cur.total) * 100 : 0;
        const netOK = net >= 0;
        const row = (label, val, color) => (
          <div className="row" style={{ justifyContent: 'space-between', padding: '4px 0' }}>
            <span className="muted">{label}</span>
            <span style={{ fontWeight: 700, color, fontVariantNumeric: 'tabular-nums' }}>
              ₪{Math.round(val).toLocaleString('he-IL')}
            </span>
          </div>
        );
        return (
          <Card title={`💎 רווח אמיתי — ${cur.m}`} sub="כולל שכר + כל ההוצאות + הכנסות חוץ-קופה · ללא מע״מ">
            <div style={{ padding: 18 }}>
              <div style={{ marginBottom: 14, paddingBottom: 14, borderBottom: '2px solid var(--line)' }}>
                <div className="muted" style={{ fontSize: 11 }}>רווח נטו</div>
                <div style={{ fontSize: 30, fontWeight: 800, color: netOK ? 'var(--ok)' : 'var(--danger)', fontVariantNumeric: 'tabular-nums' }}>
                  ₪{Math.round(net).toLocaleString('he-IL')}
                </div>
                <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                  {margin.toFixed(1)}% מהמחזור
                </div>
              </div>
              {row('רווח גולמי מהקופה', gross, 'var(--ok)')}
              {ext !== 0 && row('+ חוץ-קופה נטו (אחרי עלות סחורה ועמלה)', ext, ext > 0 ? 'var(--accent-strong)' : 'var(--danger)')}
              {otherExp > 0 && row('− הוצאות חודשיות (שכ״ד/חשמל/ארנונה…)', -otherExp, 'var(--danger)')}
              {salaries > 0 && row(salLabel, -salaries, 'var(--danger)')}
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--line)' }}>
                {row('= רווח נטו', net, netOK ? 'var(--ok)' : 'var(--danger)')}
              </div>
            </div>
          </Card>
        );
      })()}
    </div>
  );
};

Object.assign(window, { Daily, Monthly });
