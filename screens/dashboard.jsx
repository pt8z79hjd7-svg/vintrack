// === Dashboard — wine store with 2 branches ===
const TARGETS = { revenue: 416667, get margin() { return (window.SETTINGS && Number(window.SETTINGS.profitTarget)) || 25; } };
const VAT_DEFAULT = money.VAT_M;  // fallback — בפועל משתמשים ב-window.vatMult() להחלפה דינמית

const fmtCurrency = (v) => `₪${v.toLocaleString('he-IL', { maximumFractionDigits: 0 })}`;
const fmtCompact = (v) => v >= 1000 ? `${(v / 1000).toFixed(0)}K` : `${v}`;

const Dashboard = ({ onNav, onOpen, activeBranch = 'both' }) => {
  useLiveData();   // re-render אחרי refreshData (manual/interval/realtime)
  // עזרי מע"מ — דינמיים, נקבעים לפי הגדרה (SETTINGS.showInclVat)
  const VAT     = window.vatMult    ? window.vatMult()    : VAT_DEFAULT;   // מכפיל לתצוגה הראשית
  const VAT_OPP = window.vatMultOpp ? window.vatMultOpp() : 1;             // שורה משנית (הפוך)
  const VAT_LBL = window.vatLabel    ? window.vatLabel()    : 'כולל מע״מ';
  const VAT_LBL_OPP = window.vatLabelOpp ? window.vatLabelOpp() : 'ללא מע״מ';
  // חודש נוכחי לפי תאריך (לא "האחרון במערך")
  const _curMonthISO = new Date().toISOString().slice(0, 7);
  const _curFound = MONTHLY.find(x => x.month === _curMonthISO);
  const _curFallback = MONTHLY[MONTHLY.length - 1] || { total: 0, mikado: 0, kohav: 0, margin: 0, days: 0, month: _curMonthISO, m: '' };
  const _cur = _curFound || _curFallback;
  const _hasCurData = !!_curFound && _curFound.total > 0;
  const _prev = MONTHLY[MONTHLY.length - (_curFound ? 2 : 1)] || _cur;
  // לפי בורר הסניף: 'both' = total, 'mikado' / 'kohav' = רק אותו סניף
  const branchVal = (m) => activeBranch === 'both' ? m.total
                        : activeBranch === 'mikado' ? m.mikado
                        : m.kohav;
  const current = { ..._cur, total: branchVal(_cur) };
  const prev = { ..._prev, total: branchVal(_prev) };

  // הכנסות חוץ-קופה (וולט/תן-ביס/אחר) — לתצוגה במחזור הראשי בלבד כש-activeBranch='both'
  // incomeNet = ללא מע"מ (הוזן כולל) — אחרת ×VAT למטה הכפיל מע"מ פעמיים
  const externalIncome = (activeBranch === 'both' && window.FINANCE?.current?.incomeNet) || 0;
  const revenueWithExternal = current.total + externalIncome;
  const revenueInclVat = Math.round(revenueWithExternal * VAT);
  const revenueStoreOnlyInclVat = Math.round(current.total * VAT);
  const externalInclVat = Math.round(externalIncome * VAT);
  const targetInclVat = Math.round(TARGETS.revenue * VAT * (activeBranch === 'both' ? 1 : 0.5));
  const revenueOK = revenueInclVat >= targetInclVat;
  const marginOK = current.margin >= TARGETS.margin;

  // שכר חודש נוכחי
  const curMonthKey = new Date().toISOString().slice(0, 7);
  const payroll = (window.totalPayrollForMonth ? window.totalPayrollForMonth(curMonthKey)
                  : { gross: 0, total: 0, withHours: 0, count: 0 });

  const openOrders = ORDERS.filter(o => o.status !== 'completed').length;
  const pendingTransfers = TRANSFERS.filter(t => t.status === 'pending').length;

  // מלאי שלילי מסונן לפי סניף
  const negativeItems = PRODUCTS.filter(p => {
    if (activeBranch === 'mikado') return p.stock.mikado < 0;
    if (activeBranch === 'kohav')  return p.stock.kohav < 0;
    return p.stock.mikado < 0 || p.stock.kohav < 0;
  });
  const negativeCats = new Set(negativeItems.map(p => p.cat)).size;

  const revDelta = prev.total ? ((current.total - prev.total) / prev.total) * 100 : 0;
  const marginDelta = current.margin - prev.margin;

  const [showSplitPie, toggleSplitPie] = useFold('dash-split-pie');
  const last6 = MONTHLY.slice(-6).map(m => ({
    label: m.m.split(' ')[0],
    mikado: m.mikado,
    kohav: m.kohav,
  }));

  const marginTrend = MONTHLY.slice(-6).map(m => ({
    label: m.m.split(' ')[0],
    v: m.margin,
  }));

  // ─── סיכום יומי + חודשי מעודכן (לפי בורר הסניף) ───
  const byDate = window.DAILY_BY_DATE || {};
  const datesSorted = Object.keys(byDate).sort();
  const latestDate = datesSorted[datesSorted.length - 1] || '';
  const todayISO = new Date().toISOString().slice(0, 10);
  // עדיפות: היום ב-daily_summary → אם חסר, נסה לבנות synthetic מ-daily_details (טרי יותר)
  // → אם גם זה ריק, fallback ל-latestDate (עם תווית "אתמול")
  const ddToday = (window.DAILY_DETAILS || {})[todayISO];
  const ddTodayIncl = ddToday ? Number(ddToday.total_revenue || 0) : 0;
  let dailyKey, dailyRaw;
  if (byDate[todayISO]) {
    dailyKey = todayISO;
    dailyRaw = byDate[todayISO];
  } else if (ddTodayIncl > 0) {
    // synthetic — daily_details כולל מע"מ, ממירים לערך EXCL כדי שיתאים לסכמת byDate
    dailyKey = todayISO;
    const exclT = Math.round(money.net(ddTodayIncl));
    dailyRaw = { date: todayISO, total: exclT, mikado: 0, kohav: 0, profit: 0, margin: 0, salesLines: Number(ddToday.receipts || 0) };
  } else {
    dailyKey = latestDate;
    dailyRaw = byDate[latestDate] || { date: '', total: 0, mikado: 0, kohav: 0, profit: 0, margin: 0, salesLines: 0 };
  }
  // נכון לעת ההורדה האחרונה (מתי הנתון של הסיכום היומי נכתב לאחרונה)
  const lastUpdate = window.LAST_REFRESH ? new Date(window.LAST_REFRESH) : new Date();
  const minsAgo = Math.round((Date.now() - lastUpdate.getTime()) / 60000);
  const dailyTotal = activeBranch === 'mikado' ? dailyRaw.mikado
                   : activeBranch === 'kohav'  ? dailyRaw.kohav
                   : dailyRaw.total;
  const dailyProfit = activeBranch === 'both' ? dailyRaw.profit
                    : Math.round(dailyRaw.profit * (dailyRaw.total ? dailyTotal / dailyRaw.total : 0));
  const dailyHasData = !!byDate[dailyKey] || (dailyKey === todayISO && ddTodayIncl > 0);
  const dailyIsToday = dailyKey === todayISO;
  // תווית הסבר כשהדשבורד מציג אתמול במקום היום (קובץ קופה של היום עדיין ריק)
  const _fmtDate = (s) => s ? `${s.slice(8, 10)}/${s.slice(5, 7)}` : '';
  const dailyDateNotice = !dailyIsToday && dailyKey
    ? `מציג ${_fmtDate(dailyKey)} (אתמול — קובץ קופה של היום עדיין ריק, יתעדכן עם סגירת יום)`
    : null;
  // השוואת היום מול ממוצע 7 ימים אחרונים
  const last7 = datesSorted.slice(-8, -1).map(d => byDate[d]);
  const avg7 = last7.length ? last7.reduce((a, b) => {
    const v = activeBranch === 'mikado' ? b.mikado : activeBranch === 'kohav' ? b.kohav : b.total;
    return a + v;
  }, 0) / last7.length : 0;
  const dailyVsAvg = avg7 ? ((dailyTotal - avg7) / avg7) * 100 : 0;

  // לקוחות חיצוניים (וולט/תן-ביס/פורטונה) — חשבוניות יומיות, לא נכלל במחזור החנות
  const dailyExtClients = ((window.DAILY_DETAILS || {})[dailyKey] || {}).external_clients || [];
  const dailyExtTotal = dailyExtClients.reduce((s, e) => s + (Number(e.expected_net) || 0), 0);

  // חודשי — של החודש הנוכחי
  const monthRaw = _cur;
  const monthTotal = activeBranch === 'mikado' ? monthRaw.mikado
                   : activeBranch === 'kohav'  ? monthRaw.kohav
                   : monthRaw.total;
  const monthProfit = activeBranch === 'both' ? monthRaw.profit
                    : Math.round(monthRaw.profit * (monthRaw.total ? monthTotal / monthRaw.total : 0));

  // ─── צפי סוף חודש: ימי עבודה בפועל (לא קלנדריים) ───
  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  // ימי עבודה משוערים: ממוצע ימי פעילות מ-6 חודשים אחרונים (מנטרל שבתות/חגים)
  const _recentWithDays = MONTHLY.filter(m => m.days > 0 && m.month !== _curMonthISO).slice(-6);
  const _avgWorkRatio = _recentWithDays.length > 0
    ? _recentWithDays.reduce((s, m) => {
        const dim = new Date(+m.month.slice(0,4), +m.month.slice(5,7), 0).getDate();
        return s + (m.days / dim);
      }, 0) / _recentWithDays.length
    : 0.84;
  const estWorkingDays = Math.round(daysInMonth * _avgWorkRatio);
  const daysActive = monthRaw.days || 0;

  let avgPerDay, projectedMonth, projectedProfit, workingDaysLeft;
  if (_hasCurData && daysActive > 0) {
    avgPerDay = monthTotal / daysActive;
    workingDaysLeft = Math.max(0, estWorkingDays - daysActive);
    projectedMonth = monthTotal + avgPerDay * workingDaysLeft;
    const avgProfitPerDay = monthProfit / daysActive;
    projectedProfit = monthProfit + avgProfitPerDay * workingDaysLeft;
  } else {
    // אין נתונים לחודש הנוכחי — צפי מממוצע חודשים אחרונים
    const _recent = MONTHLY.filter(m => m.total > 0 && m.month !== _curMonthISO).slice(-3);
    const _avgRev = _recent.length > 0 ? _recent.reduce((s, m) => s + branchVal(m), 0) / _recent.length : 0;
    const _avgProf = _recent.length > 0 ? _recent.reduce((s, m) => s + m.profit, 0) / _recent.length : 0;
    avgPerDay = estWorkingDays > 0 ? _avgRev / estWorkingDays : 0;
    workingDaysLeft = estWorkingDays;
    projectedMonth = _avgRev;
    projectedProfit = _avgProf;
  }

  return (
    <div className="page">
      <div className="between">
        <div>
          <div className="crumbs">סקירה כללית · {_cur.m || 'מאי 2026'}
            {activeBranch !== 'both' && ` · ${activeBranch === 'mikado' ? 'מיקדו' : 'כוכב הצפון'} בלבד`}
          </div>
          <div className="page-title" style={{ fontSize: 22, marginTop: 4 }}>בוקר טוב 👋</div>
          <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
            המחזור החודשי {revenueOK ? 'בקצב לעמידה ביעד' : 'מתחת ליעד'} · {openOrders} הזמנות פתוחות · {pendingTransfers} העברות ממתינות
          </div>
        </div>
        <div className="row">
          <button className="btn"><IDownload size={16} /> ייצוא דו"ח</button>
          <button className="btn btn-primary" onClick={() => onNav('orders')}>
            <IPlus size={16} /> הזמנה חדשה
          </button>
        </div>
      </div>

      {/* ─── סיכום מכירות יומי ─── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 14 }}>
        <Card
          title={`סיכום יומי · ${dailyKey || '—'}${dailyIsToday ? ' (היום)' : ''}`}
          sub={dailyHasData
            ? `${dailyRaw.salesLines} שורות מכירה · עודכן לפני ${minsAgo < 1 ? 'רגע' : minsAgo < 60 ? minsAgo + ' דק׳' : Math.round(minsAgo/60) + ' שע׳'}${dailyIsToday ? ' · הנתון חי, גדל לאורך היום' : ''}`
            : 'אין עדיין נתונים — יורד בריצה הבאה'}
          action={
            <div className="row" style={{ gap: 6 }}>
              <button className="btn btn-sm btn-ghost"
                      onClick={() => (window.requestFreshSync || window.refreshData)('dashboard-refresh')}
                      title="הוריד דוח טרי מ-CashOnTab ועדכן">
                ↻
              </button>
              <button className="btn btn-sm btn-ghost" onClick={() => onNav('daily')}>פירוט →</button>
            </div>
          }
        >
          <div style={{ padding: 18 }}>
            {dailyDateNotice && (
              <div style={{ padding: '8px 12px', marginBottom: 12, background: '#fff8e1', border: '1px solid #f0c674',
                            borderRadius: 'var(--r-md)', fontSize: 12.5, color: '#7a5b00', lineHeight: 1.4 }}>
                ⚠ {dailyDateNotice}
              </div>
            )}
            {dailyHasData ? (
              <>
                <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14 }}>
                  <div>
                    <div className="muted" style={{ fontSize: 11 }}>מחזור ({VAT_LBL})</div>
                    <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
                      {fmtCurrency(Math.round(dailyTotal * VAT))}
                    </div>
                    <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
                      {VAT_LBL_OPP}: <span style={{ color: 'var(--ink-2)', fontWeight: 600 }}>{fmtCurrency(Math.round(dailyTotal * VAT_OPP))}</span>
                    </div>
                  </div>
                  {avg7 > 0 && (
                    <div style={{ textAlign: 'end' }}>
                      <div className="muted" style={{ fontSize: 11 }}>מול ממוצע 7 ימים</div>
                      <div className={`row`} style={{ gap: 4, justifyContent: 'flex-end', fontWeight: 700,
                                                       color: dailyVsAvg >= 0 ? 'var(--ok)' : 'var(--danger)' }}>
                        {dailyVsAvg >= 0 ? <IArrowUp size={14} /> : <IArrowDown size={14} />}
                        {Math.abs(dailyVsAvg).toFixed(1)}%
                      </div>
                    </div>
                  )}
                </div>
                <div className="grid-2" style={{ gap: 10 }}>
                  {(activeBranch === 'both' || activeBranch === 'mikado') && (
                    <div style={{ padding: 10, background: 'var(--surface)', borderRadius: 'var(--r-md)' }}>
                      <div className="row" style={{ gap: 6, marginBottom: 4 }}>
                        <span className="branch-dot" style={{ background: BRANCHES[0].color }} />
                        <span className="muted" style={{ fontSize: 12 }}>מיקדו</span>
                      </div>
                      <div style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{fmtCurrency(Math.round(dailyRaw.mikado * VAT))}</div>
                    </div>
                  )}
                  {(activeBranch === 'both' || activeBranch === 'kohav') && (
                    <div style={{ padding: 10, background: 'var(--surface)', borderRadius: 'var(--r-md)' }}>
                      <div className="row" style={{ gap: 6, marginBottom: 4 }}>
                        <span className="branch-dot" style={{ background: BRANCHES[1].color }} />
                        <span className="muted" style={{ fontSize: 12 }}>כוכב הצפון</span>
                      </div>
                      <div style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{fmtCurrency(Math.round(dailyRaw.kohav * VAT))}</div>
                    </div>
                  )}
                </div>
                <div className="row" style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--line)', justifyContent: 'space-between' }}>
                  <div>
                    <div className="muted" style={{ fontSize: 11 }}>רווח גולמי</div>
                    <div style={{ fontWeight: 700, color: 'var(--ok)', fontVariantNumeric: 'tabular-nums' }}>{fmtCurrency(dailyProfit)}</div>
                  </div>
                  <div style={{ textAlign: 'end' }}>
                    <div className="muted" style={{ fontSize: 11 }}>מרווח</div>
                    <div style={{ fontWeight: 700 }}><span className={`badge ${dailyRaw.margin >= TARGETS.margin ? 'ok' : 'warn'}`}>{Number(dailyRaw.margin || 0).toFixed(1)}%</span></div>
                  </div>
                </div>
                {dailyExtClients.length > 0 && (
                  <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--line)' }}>
                    <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
                      <div className="muted" style={{ fontSize: 11 }}>📦 חשבוניות חיצוניות <span style={{ fontSize: 10 }}>(וולט/תן-ביס · לא נכלל במחזור)</span></div>
                      <div style={{ fontWeight: 800, color: 'var(--accent)', fontVariantNumeric: 'tabular-nums' }}>{fmtCurrency(Math.round(dailyExtTotal))}</div>
                    </div>
                    <div style={{ display: 'grid', gap: 6 }}>
                      {dailyExtClients.map((ec, i) => (
                        <div key={i} className="row" style={{ justifyContent: 'space-between', fontSize: 12.5, padding: '5px 9px', background: 'var(--surface)', borderRadius: 'var(--r-sm)' }}>
                          <span>{ec.name} <span className="muted" style={{ fontSize: 11 }}>· {ec.qty} פריטים</span></span>
                          <span style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{fmtCurrency(Math.round(Number(ec.expected_net) || 0))}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div style={{ textAlign: 'center', padding: 30, color: 'var(--ink-3)', fontSize: 13 }}>
                {dailyIsToday
                  ? 'הורדת המכירות תרוץ אוטומטית בשעה הקרובה (09/12/15/18/21).'
                  : 'אין נתונים לתאריך זה.'}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* KPI אופרטיביים — מחזור/רווח-גולמי כבר ב-TopStatsBar (בלי כפילות) */}
      <div className="kpi-grid kpi-3">
        <button className="kpi kpi-clickable" onClick={() => onNav('orders')}>
          <div className="kpi-label">
            <span className="kpi-icon"><ITruck size={16} /></span>
            הזמנות פתוחות
          </div>
          <div className="kpi-value">{openOrders}</div>
          <div className="kpi-foot">
            {ORDERS.filter(o => o.tone === 'warn').length} ממתינות לאישור · {ORDERS.filter(o => o.tone === 'danger').length} באיחור
          </div>
        </button>

        <button className="kpi kpi-clickable" onClick={() => onNav('transfers')}>
          <div className="kpi-label">
            <span className="kpi-icon"><ITransfer size={16} /></span>
            העברות ממתינות
          </div>
          <div className="kpi-value">{pendingTransfers}</div>
          <div className="kpi-foot">
            בין מיקדו ⇄ כוכב הצפון
          </div>
        </button>

        <button className="kpi kpi-clickable" onClick={() => onNav('inventory')}>
          <div className="kpi-label">
            <span className="kpi-icon danger"><IAlert size={16} /></span>
            מלאי שלילי
          </div>
          <div className="kpi-value">{negativeItems.length}</div>
          <div className="kpi-foot">
            ב-{negativeCats} קטגוריות · לחץ לפרטים
          </div>
        </button>
      </div>

      {/* ─── כרטיס שכר חודשי (רק אם הוזנו שעות) ─── */}
      {payroll.withHours > 0 && (
        <button onClick={() => onNav('employee-sales')} className="card"
                style={{ padding: '14px 18px', display: 'grid', gridTemplateColumns: '1fr auto 1fr auto 1fr',
                         alignItems: 'center', gap: 14, borderRight: '3px solid var(--accent-strong)',
                         cursor: 'pointer', background: 'var(--surface)', border: 0, textAlign: 'right',
                         font: 'inherit', width: '100%' }}>
          <div>
            <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>שכר עובדים — חודש נוכחי</div>
            <div style={{ fontSize: 22, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
              {fmtCurrency(payroll.gross)}
            </div>
            <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>סה״כ ברוטו לעובדים</div>
          </div>
          <div style={{ width: 1, height: 40, background: 'var(--line)' }} />
          <div>
            <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>עלות מעסיק כוללת</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--danger)', fontVariantNumeric: 'tabular-nums' }}>
              {fmtCurrency(payroll.total)}
            </div>
            <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>כולל הפרשות (פנסיה/פיצויים/קרן/בט״ל)</div>
          </div>
          <div style={{ width: 1, height: 40, background: 'var(--line)' }} />
          <div>
            <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>עובדים עם שעות</div>
            <div style={{ fontSize: 22, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
              {payroll.withHours} <span className="muted" style={{ fontSize: 14, fontWeight: 500 }}>/ {payroll.count}</span>
            </div>
            <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>לחץ לעדכון שעות →</div>
          </div>
        </button>
      )}

      {/* ─── צפי סוף חודש ─── */}
      {(() => {
        const projectedInclVat = Math.round(projectedMonth * VAT);
        const projectedProfitInclVat = Math.round(projectedProfit);
        const onTrack = projectedInclVat >= targetInclVat;
        const pctOfTarget = Math.min(120, (projectedInclVat / targetInclVat) * 100);
        const gap = targetInclVat - projectedInclVat;
        const avgDailyNeeded = workingDaysLeft > 0 ? Math.round(gap / workingDaysLeft) : 0;
        const projLabel = _hasCurData
          ? `${daysActive} ימי עבודה עד כה · ${workingDaysLeft} נותרו (מתוך ~${estWorkingDays})`
          : `צפי לפי ממוצע 3 חודשים אחרונים (~${estWorkingDays} ימי עבודה)`;
        return (
          <div className="card" style={{
            padding: '16px 20px',
            display: 'grid',
            gridTemplateColumns: '1fr auto 1fr auto 1fr',
            alignItems: 'center',
            gap: 16,
            borderRight: `3px solid ${onTrack ? 'var(--ok)' : 'var(--warn)'}`,
          }}>
            <div>
              <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>צפי סוף חודש ({VAT_LBL})</div>
              <div style={{ fontSize: 24, fontWeight: 800, color: onTrack ? 'var(--ok)' : 'var(--warn)', fontVariantNumeric: 'tabular-nums' }}>
                {fmtCurrency(projectedInclVat)}
              </div>
              <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
                {VAT_LBL_OPP}: {fmtCurrency(Math.round(projectedMonth * VAT_OPP))}
              </div>
            </div>
            <div style={{ width: 1, height: 40, background: 'var(--line)' }} />
            <div>
              <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>
                {onTrack ? '✅ בקצב לעמידה ביעד' : '⚠️ מתחת ליעד'}
              </div>
              <div style={{ position: 'relative', height: 8, borderRadius: 4, background: 'var(--surface)', overflow: 'hidden' }}>
                <div style={{
                  position: 'absolute', inset: '0 auto 0 0',
                  width: `${Math.min(100, pctOfTarget)}%`,
                  borderRadius: 4,
                  background: onTrack
                    ? 'linear-gradient(90deg, var(--ok), oklch(0.65 0.18 145))'
                    : 'linear-gradient(90deg, var(--warn), oklch(0.72 0.16 70))',
                  transition: 'width 0.6s ease'
                }} />
              </div>
              <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
                {pctOfTarget.toFixed(0)}% מהיעד ({fmtCurrency(targetInclVat)})
                {!onTrack && workingDaysLeft > 0 && ` · חסר ${fmtCurrency(Math.abs(gap))} (${fmtCurrency(avgDailyNeeded)}/יום עבודה)`}
              </div>
            </div>
            <div style={{ width: 1, height: 40, background: 'var(--line)' }} />
            <div>
              <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>צפי רווח גולמי</div>
              <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--ok)', fontVariantNumeric: 'tabular-nums' }}>
                {fmtCurrency(projectedProfitInclVat)}
              </div>
              <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
                {projLabel}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ─── רווח נטו (כלל החנות — הוצאות לא מפוצלות לסניף) ─── */}
      {(() => {
        const F = (window.FINANCE && window.FINANCE.current) || {};
        const gross = F.grossProfit || monthRaw.profit || 0;
        // P&L — הכל ללא מע"מ: חוץ-קופה נטו, הוצאות נטו (שכר/ארנונה כמו שהם)
        const inc = F.extContribution || 0;   // חוץ-קופה נטו: אחרי עלות סחורה ועמלת וולט/תן-ביס
        const exp = F.expenseNet || 0;
        const salariesCalc = F.salaries_calculated || 0;  // עלות מעסיק מחושבת
        const otherExp = exp - salariesCalc;              // הוצאות אחרות (שכ"ד/חשמל/וכו')
        const net = gross + inc - exp;
        const rev = F.revenue || monthRaw.total || 0;
        const netMargin = rev > 0 ? (net / rev) * 100 : 0;
        const hasFinance = exp > 0 || inc > 0;
        const netOK = net >= 0;
        return (
          <div className="card" style={{ padding: '16px 20px', borderRight: `3px solid ${netOK ? 'var(--ok)' : 'var(--danger)'}` }}>
            <div className="between" style={{ alignItems: 'flex-start', marginBottom: 12 }}>
              <div>
                <div className="muted" style={{ fontSize: 11 }}>רווח נטו אמיתי · {monthRaw.m || ''} · כלל החנות{F.fixed_partial ? ` · עד היום (הוצאות קבועות ${Math.round(F.fixed_partial * 100)}% מהחודש)` : ''}</div>
                <div style={{ fontSize: 26, fontWeight: 800, color: netOK ? 'var(--ok)' : 'var(--danger)', fontVariantNumeric: 'tabular-nums' }}>
                  {fmtCurrency(Math.round(net))}
                </div>
                <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
                  מרווח נטו {netMargin.toFixed(1)}% מהמחזור{hasFinance ? '' : ' (ללא הוצאות עדיין)'}
                </div>
              </div>
              <button className="btn btn-sm btn-ghost" onClick={() => onNav('settings')}>
                {hasFinance ? 'עדכן הוצאות →' : 'הזן הוצאות →'}
              </button>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 12.5, alignItems: 'center' }}>
              <span className="muted">רווח גולמי <b style={{ color: 'var(--ink-1)' }}>{fmtCurrency(Math.round(gross))}</b></span>
              <span style={{ color: 'var(--ink-3)' }}>+</span>
              <span className="muted">חוץ-קופה נטו <b style={{ color: 'var(--accent-strong)' }}>{fmtCurrency(Math.round(inc))}</b></span>
              <span style={{ color: 'var(--ink-3)' }}>−</span>
              <span className="muted">הוצאות <b style={{ color: 'var(--danger)' }}>{fmtCurrency(Math.round(otherExp))}</b></span>
              {salariesCalc > 0 && (
                <>
                  <span style={{ color: 'var(--ink-3)' }}>−</span>
                  <span className="muted">
                    שכר ({F.payroll_employees || 0} עובדים)
                    <b style={{ color: 'var(--danger)', marginInlineStart: 4 }}>{fmtCurrency(Math.round(salariesCalc))}</b>
                  </span>
                </>
              )}
            </div>
            {!hasFinance && (
              <div className="muted" style={{ fontSize: 11, marginTop: 10, lineHeight: 1.5 }}>
                💡 עדיין לא הוזנו הוצאות לחודש זה. לחישוב רווח נטו מדויק — הזן שכר, שכירות, חשמל וכו׳ בהגדרות.
              </div>
            )}
          </div>
        );
      })()}

      {/* ─── תזרים מזומנים (Cash Flow) — מכירות מול רכש ששולם מול הוצאות ─── */}
      {(() => {
        const F = (window.FINANCE && window.FINANCE.current) || {};
        // תזרים = כסף אמיתי → תמיד כולל מע"מ (לא לפי מתג התצוגה), פחות המע"מ שיועבר לרשות המסים
        const VM = money.VAT_M;
        const revExcl = F.revenue || monthRaw.total || 0;
        const purchExcl = F.purchases || 0;
        const revV = Math.round(revExcl * VM);
        const purchV = Math.round(F.purchPaid || 0);   // תשלומים לספקים החודש (מודל תשלום, לא חודש-קנייה)
        const inc = (F.totalIncome || 0) - (F.deliveryCommission || 0) * VM;   // נכנס בפועל (ברוטו − עמלה)
        const salCalc = F.salaries_calculated || 0;
        const exp = F.totalExpense || 0;
        const otherExp = exp - salCalc;
        const vatPay = Math.round(F.vatPaid || 0);      // מע"מ דו-חודשי שמשולם ב-15 לחודש זה
        const cashNet = revV + inc - purchV - exp - vatPay;
        const cashMargin = revV > 0 ? (cashNet / revV) * 100 : 0;
        const hasPurch = purchV > 0 || purchExcl > 0;
        const hasExp = exp > 0;
        const cashOK = cashNet >= 0;
        const lineS = { display: 'flex', justifyContent: 'space-between', padding: '5px 0', fontSize: 13 };
        const sepS = { borderTop: '1px solid var(--line)', margin: '4px 0' };
        const totS = { display: 'flex', justifyContent: 'space-between', padding: '6px 0', fontSize: 15, fontWeight: 800 };
        return (
          <div className="card" style={{ padding: '16px 20px', borderRight: '3px solid var(--accent-strong)' }}>
            <div className="between" style={{ alignItems: 'flex-start', marginBottom: 14 }}>
              <div>
                <div className="muted" style={{ fontSize: 11 }}>תזרים מזומנים · {monthRaw.m || ''} · כולל מע״מ</div>
                <div className="muted" style={{ fontSize: 10.5, marginTop: 2 }}>
                  מכירות + חוץ-קופה − תשלומים לספקים − הוצאות − מע״מ ששולם (כולל מע״מ, עד היום)
                </div>
              </div>
              <button className="btn btn-sm btn-ghost" onClick={() => onNav('monthly')}>סיכום חודשי →</button>
            </div>
            <div style={{ maxWidth: 440 }}>
              <div style={lineS}>
                <span>מחזור מכירות (כולל מע״מ)</span>
                <span style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{fmtCurrency(revV)}</span>
              </div>
              {inc > 0 && (
                <div style={lineS}>
                  <span style={{ color: 'var(--accent-strong)' }}>+ הכנסות חוץ-קופה (וולט/תן-ביס)</span>
                  <span style={{ fontWeight: 600, color: 'var(--accent-strong)', fontVariantNumeric: 'tabular-nums' }}>{fmtCurrency(Math.round(inc))}</span>
                </div>
              )}
              <div style={sepS} />
              <div style={lineS}>
                <span style={{ color: 'var(--danger)' }}>− תשלומים לספקים (אספיריט שבועי, ישירים חודשי)</span>
                <span style={{ fontWeight: 600, color: 'var(--danger)', fontVariantNumeric: 'tabular-nums' }}>
                  {hasPurch ? fmtCurrency(purchV) : <span className="muted">—</span>}
                </span>
              </div>
              {salCalc > 0 && (
                <div style={lineS}>
                  <span style={{ color: 'var(--danger)' }}>− שכר עובדים ({F.payroll_employees || 0} עובדים)</span>
                  <span style={{ fontWeight: 600, color: 'var(--danger)', fontVariantNumeric: 'tabular-nums' }}>{fmtCurrency(Math.round(salCalc))}</span>
                </div>
              )}
              {otherExp > 0 && (
                <div style={lineS}>
                  <span style={{ color: 'var(--danger)' }}>− הוצאות תפעוליות (שכ״ד/חשמל/ארנונה…)</span>
                  <span style={{ fontWeight: 600, color: 'var(--danger)', fontVariantNumeric: 'tabular-nums' }}>{fmtCurrency(Math.round(otherExp))}</span>
                </div>
              )}
              {vatPay !== 0 && (
                <div style={lineS}>
                  <span style={{ color: vatPay > 0 ? 'var(--danger)' : 'var(--ok)' }}>{vatPay > 0 ? '− מע״מ דו-חודשי (משולם ב-15)' : '+ החזר מע״מ'}</span>
                  <span style={{ fontWeight: 600, color: vatPay > 0 ? 'var(--danger)' : 'var(--ok)', fontVariantNumeric: 'tabular-nums' }}>{fmtCurrency(Math.abs(vatPay))}</span>
                </div>
              )}
              <div style={{ borderTop: '2px solid var(--ink-1)', margin: '6px 0' }} />
              <div style={totS}>
                <span>= תזרים נטו</span>
                <span style={{ color: cashOK ? 'var(--ok)' : 'var(--danger)', fontVariantNumeric: 'tabular-nums' }}>
                  {fmtCurrency(Math.round(cashNet))}
                  <span style={{ fontSize: 12, fontWeight: 500, marginInlineStart: 6 }}>({cashMargin.toFixed(1)}%)</span>
                </span>
              </div>
            </div>
            {!hasPurch && (
              <div className="muted" style={{ fontSize: 11, marginTop: 8 }}>
                ⚠ אין נתוני רכש לחודש זה — הרץ את המחזור כדי לסנכרן תעודות רכש.
              </div>
            )}
            {!hasExp && (
              <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
                💡 לחישוב מלא הזן הוצאות חודשיות בהגדרות.
              </div>
            )}
          </div>
        );
      })()}

      {/* ─── מע"מ לתשלום — דיווח דו-חודשי (VAT_PERIODS מ-data-live) ─── */}
      {activeBranch === 'both' && (() => {
        const P = window.VAT_PERIODS || [];
        if (!P.length) return null;
        const today = new Date().toISOString().slice(0, 10);
        const MN = ['ינו׳','פבר׳','מרץ','אפר׳','מאי','יוני','יולי','אוג׳','ספט׳','אוק׳','נוב׳','דצמ׳'];
        const pLabel = (p) => p.months.map(m => MN[+m.slice(5, 7) - 1]).join('–') + ' ' + p.key.slice(0, 4);
        const dueLabel = (p) => `${+p.due.slice(8, 10)}/${+p.due.slice(5, 7)}`;
        const toPay = P.filter(p => p.closed && p.due >= today).slice(-1)[0] || null;   // תקופה שנסגרה ועוד לא עבר המועד
        const open = P.filter(p => !p.closed).slice(-1)[0] || null;                      // תקופה פתוחה — צבירה
        const amt = (v) => (v < 0 ? 'החזר ' : '') + fmtCurrency(Math.abs(Math.round(v)));
        const box = (title, p, sub, strong) => (
          <div style={{ flex: '1 1 200px', padding: '10px 14px', borderRadius: 10, background: strong ? 'var(--accent-soft)' : 'transparent', border: '1px solid var(--line)' }}>
            <div className="muted" style={{ fontSize: 11 }}>{title}</div>
            <div style={{ fontSize: 22, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: p.vatPayable > 0 ? 'var(--danger)' : 'var(--ok)' }}>{amt(p.vatPayable)}</div>
            <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>{sub}</div>
            <div className="muted" style={{ fontSize: 10.5, marginTop: 4 }}>
              עסקאות {fmtCurrency(Math.round(p.vatOut))} − תשומות {fmtCurrency(Math.round(p.vatIn))}
            </div>
          </div>
        );
        return (
          <div className="card" style={{ padding: '16px 20px', borderRight: '3px solid var(--warn, #c98a00)' }}>
            <div className="muted" style={{ fontSize: 11, marginBottom: 10 }}>🧾 מע״מ לתשלום · דיווח דו-חודשי · הערכה מנתוני האפליקציה</div>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              {toPay && box(`לתשלום עד ${dueLabel(toPay)}`, toPay, `תקופה ${pLabel(toPay)} (סגורה)`, true)}
              {open && box(`מצטבר — ${pLabel(open)}`, open, `ישולם עד ${dueLabel(open)} · התקופה עוד פתוחה`, !toPay)}
            </div>
            <div className="muted" style={{ fontSize: 11, marginTop: 10, lineHeight: 1.5 }}>
              💡 מע״מ עסקאות (מכירות + וולט/תן-ביס/חיצוני) פחות מע״מ תשומות (רכש סחורה + הוצאות; שכר וארנונה ללא מע״מ).
              הדיווח בפועל אצל רו״ח עשוי להיות שונה (חשבוניות תשומות שלא הוקלדו, ציוד, רכב).
            </div>
          </div>
        );
      })()}

      {/* ─── סיכום מכירות חודשי ─── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 14 }}>
        <Card
          title={`סיכום חודשי · ${monthRaw.m || ''}`}
          sub={`${daysActive || 0} ימי פעילות${_hasCurData ? ` · ממוצע ${fmtCurrency(Math.round(avgPerDay || 0))}/יום` : ' · ממתין לנתונים'}`}
          action={<button className="btn btn-sm btn-ghost" onClick={() => onNav('monthly')}>פירוט →</button>}
        >
          <div style={{ padding: 18 }}>
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14 }}>
              <div>
                <div className="muted" style={{ fontSize: 11 }}>מחזור עד עכשיו ({VAT_LBL})</div>
                <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
                  {fmtCurrency(Math.round(monthTotal * VAT))}
                </div>
                <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
                  {VAT_LBL_OPP}: <span style={{ color: 'var(--ink-2)', fontWeight: 600 }}>{fmtCurrency(Math.round(monthTotal * VAT_OPP))}</span>
                </div>
              </div>
              <div style={{ textAlign: 'end' }}>
                <div className="muted" style={{ fontSize: 11 }}>קצב חודשי משוער</div>
                <div style={{ fontWeight: 700, color: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' }}>
                  {fmtCurrency(Math.round(projectedMonth * VAT))}
                </div>
                <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
                  {VAT_LBL_OPP}: {fmtCurrency(Math.round(projectedMonth * VAT_OPP))}
                </div>
              </div>
            </div>
            <div className="grid-2" style={{ gap: 10 }}>
              {(activeBranch === 'both' || activeBranch === 'mikado') && (
                <div style={{ padding: 10, background: 'var(--surface)', borderRadius: 'var(--r-md)' }}>
                  <div className="row" style={{ gap: 6, marginBottom: 4 }}>
                    <span className="branch-dot" style={{ background: BRANCHES[0].color }} />
                    <span className="muted" style={{ fontSize: 12 }}>מיקדו</span>
                  </div>
                  <div style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{fmtCurrency(Math.round(monthRaw.mikado * VAT))}</div>
                </div>
              )}
              {(activeBranch === 'both' || activeBranch === 'kohav') && (
                <div style={{ padding: 10, background: 'var(--surface)', borderRadius: 'var(--r-md)' }}>
                  <div className="row" style={{ gap: 6, marginBottom: 4 }}>
                    <span className="branch-dot" style={{ background: BRANCHES[1].color }} />
                    <span className="muted" style={{ fontSize: 12 }}>כוכב הצפון</span>
                  </div>
                  <div style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{fmtCurrency(Math.round(monthRaw.kohav * VAT))}</div>
                </div>
              )}
            </div>
            <div className="row" style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--line)', justifyContent: 'space-between' }}>
              <div>
                <div className="muted" style={{ fontSize: 11 }}>רווח גולמי</div>
                <div style={{ fontWeight: 700, color: 'var(--ok)', fontVariantNumeric: 'tabular-nums' }}>{fmtCurrency(monthProfit)}</div>
              </div>
              <div style={{ textAlign: 'end' }}>
                <div className="muted" style={{ fontSize: 11 }}>מרווח</div>
                <div style={{ fontWeight: 700 }}><span className={`badge ${monthRaw.margin >= TARGETS.margin ? 'ok' : 'warn'}`}>{Number(monthRaw.margin || 0).toFixed(1)}%</span></div>
              </div>
            </div>
            <div style={{ marginTop: 10, fontSize: 11, color: 'var(--ink-3)', textAlign: 'center' }}>
              עדכון אחרון: {latestDate || '—'}
            </div>
          </div>
        </Card>
      </div>

      {/* Bar chart + Pie */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 14 }}>
        <Card
          title="מחזור חודשי · 6 חודשים אחרונים"
          sub={`מפוצל לפי סניף · ${VAT_LBL}`}
          action={
            <div className="row" style={{ gap: 14, fontSize: 12 }}>
              <span className="row" style={{ gap: 6 }}>
                <span style={{ width: 10, height: 10, borderRadius: 3, background: BRANCHES[0].color }} />
                מיקדו
              </span>
              <span className="row" style={{ gap: 6 }}>
                <span style={{ width: 10, height: 10, borderRadius: 3, background: BRANCHES[1].color }} />
                כוכב הצפון
              </span>
            </div>
          }
        >
          <ChartFold id="dash-monthly" summary={
            <div className="fold-summary">
              {last6.map(m => (
                <div key={m.label}>
                  <div className="fs-l">{m.label}</div>
                  <div className="fs-v">{fmtCompact(Math.round((m.mikado + m.kohav) * VAT))}</div>
                  <div className="fs-s">מ׳ {fmtCompact(Math.round(m.mikado * VAT))} · כ׳ {fmtCompact(Math.round(m.kohav * VAT))}</div>
                </div>
              ))}
            </div>
          }>
            <div style={{ padding: 16 }}>
              <GroupedBarChart
                data={last6}
                keys={['mikado', 'kohav']}
                colors={[BRANCHES[0].color, BRANCHES[1].color]}
                fmt={(v) => fmtCompact(Math.round(v * VAT))}
              />
            </div>
          </ChartFold>
        </Card>

        <Card title="חלוקת מחזור · חודש זה" sub={fmtCurrency(revenueInclVat)}>
          <div style={{ padding: 22, display: 'flex', alignItems: 'center', gap: 18 }}>
            {showSplitPie && <div style={{ position: 'relative' }}>
              <PieSplit segments={[
                { v: current.mikado, color: BRANCHES[0].color },
                { v: current.kohav,  color: BRANCHES[1].color },
              ]} />
              <div style={{
                position: 'absolute', inset: 0, display: 'grid', placeItems: 'center',
                textAlign: 'center', lineHeight: 1.1
              }}>
                <div>
                  <div style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>
                    {((current.mikado / current.total) * 100).toFixed(0)}/{((current.kohav / current.total) * 100).toFixed(0)}
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--ink-3)', fontWeight: 500 }}>פיצול %</div>
                </div>
              </div>
            </div>}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, flex: 1, fontSize: 12.5 }}>
              {[
                ['מיקדו', current.mikado, BRANCHES[0].color],
                ['כוכב הצפון', current.kohav, BRANCHES[1].color],
              ].map(([n, v, c]) => (
                <div key={n}>
                  <div className="between">
                    <div className="row" style={{ gap: 6 }}>
                      <span style={{ width: 9, height: 9, borderRadius: 999, background: c }} />
                      <span style={{ color: 'var(--ink-2)' }}>{n}</span>
                    </div>
                    <span style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                      {fmtCurrency(Math.round(v * VAT))}
                      <span className="muted" style={{ fontWeight: 500, marginInlineStart: 6 }}>
                        {current.total ? ((v / current.total) * 100).toFixed(0) : 0}%
                      </span>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <FoldBtn open={showSplitPie} onClick={toggleSplitPie} label="הצג עוגה" />
        </Card>
      </div>

      {/* Margin line + Activity */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 14 }}>
        <Card
          title="מגמת רווח גולמי %"
          sub="6 חודשים אחרונים"
          action={<span className="badge accent">יעד: {TARGETS.margin}%</span>}
        >
          <ChartFold id="dash-margin" summary={
            <div className="fold-summary">
              {marginTrend.map(m => (
                <div key={m.label}>
                  <div className="fs-l">{m.label}</div>
                  <div className="fs-v" style={{ color: (m.v || 0) >= TARGETS.margin ? 'var(--ok)' : 'var(--warn)' }}>{Number(m.v || 0).toFixed(1)}%</div>
                </div>
              ))}
            </div>
          }>
            <div style={{ padding: 16 }}>
              <LineChart data={marginTrend} fmt={(v) => v.toFixed(1) + '%'} color="var(--ok)" />
            </div>
          </ChartFold>
        </Card>

        <Card title="פעילות אחרונה" sub="עדכוני מערכת">
          <div className="feed">
            {ACTIVITY.map(a => (
              <div key={a.id} className="feed-item">
                <div className={`feed-dot ${a.type === 'in' ? 'ok' : a.type === 'low' ? 'danger' : ''}`}>
                  {a.type === 'in' && <IDownload size={14} />}
                  {a.type === 'low' && <IAlert size={14} />}
                  {a.type === 'xfer' && <ITransfer size={14} />}
                  {a.type === 'edit' && <IEdit size={14} />}
                </div>
                <div className="feed-text">
                  <div>{a.text}</div>
                  <div className="feed-time">{a.time} · {a.user}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* === Inventory Value Analysis === */}
      <InventoryValueSection />
    </div>
  );
};

// === Inventory value: pie (current) + stacked area (per supplier over months) ===
const SUPPLIER_COLORS = {
  esprit:    'oklch(0.55 0.13 220)',
  hakerem:   'oklch(0.62 0.14 60)',
  aviv:      'oklch(0.58 0.14 160)',
  gold:      'oklch(0.65 0.15 30)',
  tiroshlu:  'oklch(0.55 0.14 290)',
  wine_plus: 'oklch(0.52 0.10 340)',
};

const InventoryValueSection = () => {
  // hidden set lets the user toggle suppliers off
  const [hidden, setHidden] = useState(new Set());
  const [showInvPie, toggleInvPie] = useFold('dash-inv-pie');
  const toggle = (id) => {
    const next = new Set(hidden);
    if (next.has(id)) next.delete(id); else next.add(id);
    setHidden(next);
  };

  // Series for stacked chart
  const series = SUPPLIERS.map(s => ({
    id: s.id,
    name: s.name,
    color: SUPPLIER_COLORS[s.id] || 'var(--ink-3)',
    hidden: hidden.has(s.id),
  }));

  // Current month snapshot for pie
  const current = INVENTORY_VALUE_BY_MONTH[INVENTORY_VALUE_BY_MONTH.length - 1];
  const first = INVENTORY_VALUE_BY_MONTH[0];

  const pieSegments = SUPPLIERS
    .filter(s => !hidden.has(s.id))
    .map(s => ({
      v: current.values[s.id] || 0,
      color: SUPPLIER_COLORS[s.id] || 'var(--ink-3)',
      id: s.id,
      name: s.name,
    }));

  const totalCurrent = pieSegments.reduce((a, b) => a + b.v, 0);
  const totalFirst = SUPPLIERS
    .filter(s => !hidden.has(s.id))
    .reduce((a, s) => a + (first.values[s.id] || 0), 0);
  const totalDelta = ((totalCurrent - totalFirst) / totalFirst) * 100;

  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="between" style={{ alignItems: 'flex-end' }}>
        <div>
          <div className="card-title" style={{ fontSize: 16 }}>ניתוח ערך מלאי</div>
          <div className="card-sub">חלוקה לפי ספק · נוב 2025 → מאי 2026</div>
        </div>
        <div className="muted" style={{ fontSize: 12 }}>
          לחץ על ספק בליגנדה כדי להחביא/להציג
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.6fr', gap: 14 }}>
        {/* Pie chart — current snapshot */}
        <Card title="חלוקה נוכחית · מאי 2026" sub={`${fmtCurrency(totalCurrent)} סה״כ`}>
          <div style={{ padding: 22, display: 'flex', alignItems: 'center', gap: 22 }}>
            {showInvPie && <div style={{ position: 'relative', flexShrink: 0 }}>
              <PieSplit segments={pieSegments} size={170} />
              <div style={{
                position: 'absolute', inset: 0, display: 'grid', placeItems: 'center',
                textAlign: 'center', lineHeight: 1.1, pointerEvents: 'none'
              }}>
                <div>
                  <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em' }}>
                    {fmtCompact(totalCurrent)}
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--ink-3)', fontWeight: 500 }}>
                    ערך כולל
                  </div>
                </div>
              </div>
            </div>}
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {SUPPLIERS.map(s => {
                const v = current.values[s.id] || 0;
                const pct = ((v / totalCurrent) * 100).toFixed(1);
                const isHidden = hidden.has(s.id);
                return (
                  <button
                    key={s.id}
                    onClick={() => toggle(s.id)}
                    className={`legend-row ${isHidden ? 'is-hidden' : ''}`}
                  >
                    <span className="legend-swatch" style={{ background: SUPPLIER_COLORS[s.id] }} />
                    <span className="legend-name">{s.name}</span>
                    <span className="legend-value">
                      {isHidden ? '—' : fmtCurrency(v)}
                    </span>
                    <span className="legend-pct">
                      {isHidden ? '' : `${pct}%`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <FoldBtn open={showInvPie} onClick={toggleInvPie} label="הצג עוגה" />
        </Card>

        {/* Stacked area — value over months */}
        <Card
          title="ערך מלאי לפי חודש"
          sub={`מ-${first.m} · 7 חודשים`}
          action={
            <div className="row" style={{ gap: 14, fontSize: 12 }}>
              <div style={{ textAlign: 'end' }}>
                <div className="muted" style={{ fontSize: 11 }}>שינוי מהחודש הראשון</div>
                <div className={`row`} style={{ gap: 4, justifyContent: 'flex-end', fontWeight: 700,
                                                 color: totalDelta >= 0 ? 'var(--ok)' : 'var(--danger)' }}>
                  {totalDelta >= 0 ? <IArrowUp size={12} /> : <IArrowDown size={12} />}
                  {Math.abs(totalDelta).toFixed(1)}%
                </div>
              </div>
            </div>
          }
        >
          <ChartFold id="dash-inv-area">
            <div style={{ padding: 16 }}>
              <StackedAreaChart
                data={INVENTORY_VALUE_BY_MONTH}
                series={series}
                fmt={(v) => fmtCompact(Math.round(v))}
                height={300}
              />
            </div>
          </ChartFold>
          {/* Per-supplier monthly comparison table */}
          <div style={{ borderTop: '1px solid var(--line)', overflow: 'auto' }}>
            <table className="tbl supplier-history-tbl">
              <thead>
                <tr>
                  <th>ספק</th>
                  {INVENTORY_VALUE_BY_MONTH.map(m => (
                    <th key={m.m} style={{ textAlign: 'end' }}>{m.m.split(' ')[0]}</th>
                  ))}
                  <th style={{ textAlign: 'end' }}>שינוי</th>
                </tr>
              </thead>
              <tbody>
                {SUPPLIERS.map(s => {
                  const firstV = first.values[s.id] || 0;
                  const lastV = current.values[s.id] || 0;
                  const delta = ((lastV - firstV) / firstV) * 100;
                  const isHidden = hidden.has(s.id);
                  return (
                    <tr key={s.id} onClick={() => toggle(s.id)}
                        style={{ opacity: isHidden ? 0.35 : 1, cursor: 'pointer' }}>
                      <td>
                        <span className="row" style={{ gap: 6 }}>
                          <span className="legend-swatch" style={{ background: SUPPLIER_COLORS[s.id] }} />
                          {s.name}
                        </span>
                      </td>
                      {INVENTORY_VALUE_BY_MONTH.map(m => (
                        <td key={m.m} style={{ textAlign: 'end', fontVariantNumeric: 'tabular-nums', fontSize: 12 }}>
                          {fmtCompact(m.values[s.id] || 0)}
                        </td>
                      ))}
                      <td style={{
                        textAlign: 'end', fontWeight: 700, fontVariantNumeric: 'tabular-nums',
                        color: delta >= 0 ? 'var(--ok)' : 'var(--danger)'
                      }}>
                        {delta >= 0 ? '+' : ''}{delta.toFixed(1)}%
                      </td>
                    </tr>
                  );
                })}
                <tr style={{ background: 'var(--surface)', fontWeight: 700 }}>
                  <td>סה״כ</td>
                  {INVENTORY_VALUE_BY_MONTH.map(m => {
                    const total = SUPPLIERS.reduce((a, s) => a + (m.values[s.id] || 0), 0);
                    return (
                      <td key={m.m} style={{ textAlign: 'end', fontVariantNumeric: 'tabular-nums' }}>
                        {fmtCompact(total)}
                      </td>
                    );
                  })}
                  <td style={{ textAlign: 'end', fontVariantNumeric: 'tabular-nums', color: 'var(--accent-strong)' }}>
                    {(() => {
                      const f = SUPPLIERS.reduce((a, s) => a + (first.values[s.id] || 0), 0);
                      const c = SUPPLIERS.reduce((a, s) => a + (current.values[s.id] || 0), 0);
                      return `+${(((c - f) / f) * 100).toFixed(1)}%`;
                    })()}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
};

Object.assign(window, { Dashboard, fmtCurrency, fmtCompact, TARGETS });
