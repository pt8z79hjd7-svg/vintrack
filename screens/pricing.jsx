// === 💲 תמחור — עורך מחיר מהיר, תור "חסר תמחור", מתחת לעלות, היסטוריית שינויים ===
// מחיר מכירה = כולל מע"מ · עלות = ללא מע"מ · מרווח = (מחיר÷1.18 − עלות) ÷ (מחיר÷1.18).
// שמירה = products.sell_price בסופאבייס → pull_from_supabase במחזור הבא → price_overrides.json + price_history.
const PR_VAT = 1.18;
const prNet = (price) => (Number(price) || 0) / PR_VAT;
const prMargin = (price, cost) => {
  const net = prNet(price);
  return net > 0 && cost > 0 ? (net - cost) / net * 100 : null;
};
const prFake = (p) => p.cost > 0 && p.price > 0 && Math.abs(p.price - p.cost * PR_VAT) < 0.05;
// מחיר מוצע ליעד מרווח: עיגול כלפי מעלה ל-X4.90/X9.90 מתחת ל-₪100, לעשרת השלמה מעל.
const prSuggest = (cost, target) => {
  if (!(cost > 0)) return 0;
  const raw = cost * PR_VAT / (1 - target / 100);
  if (raw < 100) return Math.ceil((raw + 0.1) / 5) * 5 - 0.1;
  return Math.ceil(raw / 10) * 10;
};
// כפתורי יעד: 20/יעד/30/35% — בלי כפילות מחיר אחרי עיגול
const prChips = (cost, target) => {
  const out = [];
  [target, 20, 30, 35].filter((t, i, a) => a.indexOf(t) === i).forEach((t) => {   // היעד קודם — הוא נשאר בכפילות
    const s = prSuggest(cost, t);
    if (!out.some((x) => x[1] === s)) out.push([t, s]);
  });
  return out.sort((a, b) => a[0] - b[0]);
};
// מחיר המדף בקופה (המחיר הנפוץ לפני הנחה/מבצע, 120 יום) — settings['register_prices'] מ-register_prices.py
const prRegister = (p) => {
  const R = (window.REGISTER_PRICES && window.REGISTER_PRICES.prices) || {};
  return R[String(p.sku || '').replace(/\D/g, '').replace(/^0+/, '')] || null;
};
const prTarget = () => (window.SETTINGS && window.SETTINGS.profitTarget) || 25;
const prFmt = (v) => `₪${(Number(v) || 0).toLocaleString('he-IL', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

async function prSave(product, newPrice) {
  const price = Math.round(Number(newPrice) * 100) / 100;
  const { error } = await window.sb.from('products')
    .update({ sell_price: price, updated_at: new Date().toISOString() })
    .eq('barcode', product.sku);
  if (error) { window.toast.error('שמירה נכשלה: ' + error.message); return false; }
  product.price = price;                                   // עדכון מיידי בזיכרון — הרענון יאשר
  window.toast.success(`✓ ${product.name}: ${prFmt(price)} · יעבור לצינור במחזור הבא`);
  setTimeout(() => window.refreshData && window.refreshData('price-save'), 600);
  return true;
}
window.prSave = prSave;

// ─── מדד מרווח חי (משותף לעורך ולתור) ───
const MarginReadout = ({ price, cost }) => {
  const m = prMargin(price, cost);
  const net = prNet(price);
  const profit = net - cost;
  const target = prTarget();
  const tone = m == null ? 'var(--ink-3)' : m < 0 ? 'var(--danger, #dc2626)' : m < 10 ? 'var(--warn, #d97706)' : m < target ? 'var(--ink-2)' : 'var(--ok, #059669)';
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 10 }}>
      <div><div className="muted" style={{ fontSize: 11 }}>נטו (ללא מע"מ)</div><div style={{ fontWeight: 600 }}>{prFmt(net.toFixed(2))}</div></div>
      <div><div className="muted" style={{ fontSize: 11 }}>רווח לבקבוק</div><div style={{ fontWeight: 600, color: tone }}>{cost > 0 ? prFmt(profit.toFixed(2)) : '—'}</div></div>
      <div><div className="muted" style={{ fontSize: 11 }}>מרווח</div><div style={{ fontWeight: 700, fontSize: 18, color: tone }}>{m == null ? '—' : `${m.toFixed(1)}%`}</div></div>
    </div>
  );
};

const priceWarning = (price, cost) => {
  const m = prMargin(price, cost);
  if (!(Number(price) > 0)) return { tone: 'danger', text: 'אין מחיר' };
  if (m == null) return { tone: 'warn', text: 'אין עלות למוצר — אי אפשר לחשב רווח' };
  if (m < 0) return { tone: 'danger', text: `מתחת לעלות — הפסד ${prFmt((cost - prNet(price)).toFixed(2))} לבקבוק` };
  if (Math.abs(Number(price) - cost * PR_VAT) < 0.05) return { tone: 'danger', text: 'מחיר = עלות + מע"מ — רווח אפס' };
  if (m < 10) return { tone: 'warn', text: 'מרווח נמוך מ-10%' };
  return null;
};

// ─── עורך מחיר (מודל) ───
const PriceEditor = ({ product, preset, onClose }) => {
  const p = product;
  const target = prTarget();
  const reg = prRegister(p);
  const sug = (reg && reg.p) || prSuggest(p.cost, target);
  const [val, setVal] = useState(String(preset != null ? preset : (prFake(p) || !(p.price > 0)) && sug ? sug : p.price || ''));
  const [busy, setBusy] = useState(false);
  const price = Number(val) || 0;
  const warn = priceWarning(price, p.cost);
  const changed = Math.abs(price - (p.price || 0)) > 0.004;
  const save = async () => {
    if (!changed || busy) return;
    if (warn && warn.tone === 'danger' && price > 0 && !window.confirm(`${warn.text}.\nלשמור בכל זאת?`)) return;
    setBusy(true);
    const ok = await prSave(p, price);
    setBusy(false);
    if (ok) onClose();
  };
  const bump = (d) => setVal(String(Math.max(0, Math.round((price + d) * 100) / 100)));
  const toneBg = { danger: 'rgba(220,38,38,.1)', warn: 'rgba(217,119,6,.12)' };
  return (
    <Modal onClose={onClose} title={`שינוי מחיר — ${p.name}`} width="460px"
      footer={
        <div className="row" style={{ justifyContent: 'space-between', width: '100%' }}>
          <button className="btn" onClick={onClose}>ביטול</button>
          <button className="btn btn-primary" onClick={save} disabled={!changed || busy || !(price > 0)}>
            {busy ? 'שומר…' : 'שמור מחיר'}
          </button>
        </div>
      }>
      <div className="muted" style={{ fontSize: 12 }}>
        {p.sku} · {p.supplier} · מלאי: מיקדו {p.stock.mikado} · כוכב הצפון {p.stock.kohav}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 12 }}>
        <div><div className="muted" style={{ fontSize: 11 }}>עלות (ללא מע"מ)</div><div style={{ fontWeight: 600 }}>{p.cost > 0 ? prFmt(p.cost) : '—'}</div></div>
        <div><div className="muted" style={{ fontSize: 11 }}>מחיר נוכחי (כולל מע"מ)</div><div style={{ fontWeight: 600 }}>{p.price > 0 ? prFmt(p.price) : '—'}{(() => { const m = prMargin(p.price, p.cost); return m == null ? null : <span className="muted" style={{ fontSize: 11 }}> · {m.toFixed(0)}%</span>; })()}</div></div>
      </div>
      <label className="field" style={{ marginTop: 14 }}>
        <span className="field-label">מחיר חדש (כולל מע"מ)</span>
        <div className="row" style={{ gap: 6 }}>
          <button className="btn" onClick={() => bump(-1)} aria-label="פחות שקל">−1</button>
          <input className="input" type="number" inputMode="decimal" step="0.1" min="0" value={val} autoFocus
                 onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save(); }}
                 style={{ fontSize: 20, fontWeight: 700, textAlign: 'center', flex: 1 }} />
          <button className="btn" onClick={() => bump(1)} aria-label="ועוד שקל">+1</button>
        </div>
      </label>
      {(p.cost > 0 || reg) && (
        <div className="row" style={{ gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
          {reg && <button className={`chip ${Math.abs(price - reg.p) < 0.01 ? 'active' : ''}`} onClick={() => setVal(String(reg.p))} title={`${reg.n} יח' נמכרו · אחרון ${reg.d}`}>🧾 בקופה → {prFmt(reg.p)}</button>}
          {p.cost > 0 && prChips(p.cost, target).map(([t, s]) => {
            return <button key={t} className={`chip ${Math.abs(price - s) < 0.01 ? 'active' : ''}`} onClick={() => setVal(String(s))}>{t}% → {prFmt(s)}</button>;
          })}
        </div>
      )}
      <MarginReadout price={price} cost={p.cost} />
      {warn && (
        <div style={{ marginTop: 10, padding: '8px 10px', borderRadius: 8, fontSize: 13, fontWeight: 600, background: toneBg[warn.tone] }}>
          ⚠ {warn.text}
        </div>
      )}
      <div className="muted" style={{ fontSize: 11, marginTop: 10 }}>
        השינוי נשמר מיד באפליקציה ועובר לצינור במחזור הבא. בקופה (CashOnTab) צריך לעדכן את המחיר בנפרד.
      </div>
    </Modal>
  );
};
window.PriceEditor = PriceEditor;

// ─── מסך תמחור ───
const Pricing = ({ activeBranch = 'both', onOpen }) => {
  useLiveData();
  const [tab, setTab] = useState('queue');
  const [idx, setIdx] = useState(0);
  const [skipped, setSkipped] = useState(() => new Set());
  const [val, setVal] = useState('');
  const [busy, setBusy] = useState(false);
  const P = (window.PRODUCTS || []).filter((p) => !p.isGeneric);
  const target = prTarget();
  const stk = (p) => (activeBranch === 'mikado' ? p.stock.mikado : activeBranch === 'kohav' ? p.stock.kohav : p.stock.mikado + p.stock.kohav);
  const locked = (p) => Math.max(0, stk(p)) * (p.cost || 0);

  const queue = P.filter((p) => stk(p) > 0 && p.cost > 0 && (prFake(p) || !(p.price > 0)) && !skipped.has(p.sku))
    .sort((a, b) => locked(b) - locked(a));
  const below = P.filter((p) => p.cost > 0 && p.price > 0 && !prFake(p) && prNet(p.price) < p.cost && (stk(p) > 0 || (p.weekly || 0) > 0))
    .sort((a, b) => (prMargin(a.price, a.cost) || 0) - (prMargin(b.price, b.cost) || 0));
  const low = P.filter((p) => p.cost > 0 && p.price > 0 && !prFake(p) && stk(p) > 0 && (() => { const m = prMargin(p.price, p.cost); return m >= 0 && m < 10; })())
    .sort((a, b) => (prMargin(a.price, a.cost) || 0) - (prMargin(b.price, b.cost) || 0));
  // מחיר באפליקציה שונה ממחיר המדף בקופה ביותר מ-5% (לא כולל תור חסר-תמחור)
  const regGap = P.filter((p) => { const r = prRegister(p); return r && p.price > 0 && !prFake(p) && Math.abs(r.p - p.price) / p.price > 0.05; })
    .sort((a, b) => Math.abs(prRegister(b).p - b.price) * (prRegister(b).n || 1) - Math.abs(prRegister(a).p - a.price) * (prRegister(a).n || 1));
  const H = window.PRICE_HISTORY || { items: [] };
  const hist = H.items || [];

  const cur = queue[Math.min(idx, Math.max(0, queue.length - 1))];
  const curReg = cur ? prRegister(cur) : null;
  const curSug = cur ? ((curReg && curReg.p) || prSuggest(cur.cost, target)) : 0;
  useEffect(() => { setVal(cur ? String(curSug) : ''); }, [cur && cur.sku]);
  const saveNext = async () => {
    if (!cur || busy || !(Number(val) > 0)) return;
    const w = priceWarning(Number(val), cur.cost);
    if (w && w.tone === 'danger' && !window.confirm(`${w.text}.\nלשמור בכל זאת?`)) return;
    setBusy(true);
    await prSave(cur, Number(val));                         // המוצר יוצא מהתור כי המחיר כבר לא = עלות
    setBusy(false);
  };
  const skip = () => { if (cur) setSkipped((s) => { const n = new Set(s); n.add(cur.sku); return n; }); };
  const te = { textAlign: 'end', fontVariantNumeric: 'tabular-nums' };
  const edit = (p, preset) => window.openPriceEditor && window.openPriceEditor(p, preset);

  const table = (rows, empty) => (
    <div className="table-wrap">
      <table className="tbl">
        <thead><tr><th>מוצר</th><th style={te}>מלאי</th><th style={te}>עלות</th><th style={te}>מחיר</th><th style={te}>מרווח</th><th style={te}>מוצע ({target}%)</th><th></th></tr></thead>
        <tbody>
          {rows.map((p) => {
            const m = prMargin(p.price, p.cost);
            return (
              <tr key={p.sku}>
                <td><div style={{ fontWeight: 600 }}>{p.name}</div><div className="muted" style={{ fontSize: 11 }}>{p.supplier} · {p.sku}</div></td>
                <td style={te}>{p.stock.mikado}/{p.stock.kohav}</td>
                <td style={te}>{prFmt(p.cost)}</td>
                <td style={te}>{prFmt(p.price)}</td>
                <td style={{ ...te, color: m < 0 ? 'var(--danger)' : 'var(--warn)', fontWeight: 600 }}>{m == null ? '—' : `${m.toFixed(1)}%`}</td>
                <td style={te}>{prFmt(prSuggest(p.cost, target))}</td>
                <td><button className="chip" onClick={() => edit(p)}>שנה</button></td>
              </tr>
            );
          })}
          {rows.length === 0 && <tr><td colSpan={7} className="muted" style={{ textAlign: 'center', padding: 24 }}>{empty}</td></tr>}
        </tbody>
      </table>
    </div>
  );

  const tabs = [
    { id: 'queue', label: `💸 חסר תמחור (${queue.length})` },
    { id: 'below', label: `🔻 מתחת לעלות (${below.length})` },
    { id: 'low', label: `⚠ מרווח נמוך (${low.length})` },
    { id: 'reg', label: `🧾 שונה מהקופה (${regGap.length})` },
    { id: 'hist', label: `🕘 היסטוריה (${hist.length})` },
  ];

  return (
    <div className="page">
      <div className="between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div>
          <div className="crumbs">מלאי · תמחור</div>
          <div className="page-title" style={{ fontSize: 22, marginTop: 4 }}>תמחור</div>
          <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
            יעד מרווח {target}% (הגדרות) · מחירים כולל מע"מ, עלות ללא מע"מ
            {activeBranch !== 'both' && ` · ${activeBranch === 'mikado' ? 'מיקדו' : 'כוכב הצפון'} בלבד`}
          </div>
        </div>
        {(tab === 'below' || tab === 'low') && (
          <ExportBtn onClick={() => exportCsv(tab === 'below' ? 'מתחת_לעלות' : 'מרווח_נמוך', PRODUCT_CSV_COLS, tab === 'below' ? below : low)} />
        )}
        {tab === 'reg' && regGap.length > 0 && (
          <ExportBtn onClick={() => exportCsv('שונה_מהקופה', PRODUCT_CSV_COLS.concat([['מחיר בקופה', (p) => prRegister(p).p], ['יח\' בקופה (120 יום)', (p) => prRegister(p).n]]), regGap)} />
        )}
        {tab === 'queue' && queue.length > 0 && (
          <ExportBtn onClick={() => exportCsv('חסר_תמחור', PRODUCT_CSV_COLS.concat([['מחיר בקופה', (p) => (prRegister(p) || {}).p || ''], [`מחיר מוצע (${target}%)`, (p) => prSuggest(p.cost, target)]]), queue)} />
        )}
      </div>

      <div className="chips" style={{ margin: '12px 0', flexWrap: 'wrap' }}>
        {tabs.map((t) => <button key={t.id} className={`chip ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>{t.label}</button>)}
      </div>

      {tab === 'queue' && (
        cur ? (
          <Card title={`מוצר ${Math.min(idx, queue.length - 1) + 1} מתוך ${queue.length}`}
                sub={`הון כלוא בתור: ${prFmt(Math.round(queue.reduce((s, p) => s + locked(p), 0)))} · ממוין לפי הון כלוא`}>
            <div style={{ padding: 16, maxWidth: 520 }}>
              <div style={{ fontSize: 18, fontWeight: 700 }}>{cur.name}</div>
              <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                {cur.supplier} · {cur.sku} · מלאי מיקדו {cur.stock.mikado} · כוכב הצפון {cur.stock.kohav}
                {cur.days_since_sale != null ? ` · נמכר לאחרונה לפני ${cur.days_since_sale} יום` : ''}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 12 }}>
                <div><div className="muted" style={{ fontSize: 11 }}>עלות (ללא מע"מ)</div><div style={{ fontWeight: 600 }}>{prFmt(cur.cost)}</div></div>
                <div><div className="muted" style={{ fontSize: 11 }}>מחיר היום (כולל מע"מ)</div><div style={{ fontWeight: 600, color: 'var(--danger)' }}>{cur.price > 0 ? `${prFmt(cur.price)} · 0%` : 'אין'}</div></div>
              </div>
              <div className="row" style={{ gap: 6, marginTop: 12 }}>
                <input className="input" type="number" inputMode="decimal" step="0.1" min="0" value={val}
                       onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') saveNext(); }}
                       style={{ fontSize: 20, fontWeight: 700, textAlign: 'center', flex: 1 }} />
              </div>
              {curReg && (
                <div style={{ marginTop: 10, padding: '8px 10px', borderRadius: 8, fontSize: 13, background: 'var(--accent-soft)' }}>
                  🧾 בקופה נמכר ב-<b>{prFmt(curReg.p)}</b> ({curReg.n} יח' ב-120 יום, אחרון {curReg.d.slice(8, 10)}/{curReg.d.slice(5, 7)}) — זה המחיר המוצע.
                </div>
              )}
              <div className="row" style={{ gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                {curReg && <button className={`chip ${Math.abs(Number(val) - curReg.p) < 0.01 ? 'active' : ''}`} onClick={() => setVal(String(curReg.p))}>🧾 בקופה → {prFmt(curReg.p)}</button>}
                {prChips(cur.cost, target).map(([t, s]) => {
                  return <button key={t} className={`chip ${Math.abs(Number(val) - s) < 0.01 ? 'active' : ''}`} onClick={() => setVal(String(s))}>{t}% → {prFmt(s)}</button>;
                })}
              </div>
              <MarginReadout price={Number(val)} cost={cur.cost} />
              <div className="row" style={{ gap: 8, marginTop: 14 }}>
                <button className="btn btn-primary" onClick={saveNext} disabled={busy || !(Number(val) > 0)} style={{ flex: 1 }}>
                  {busy ? 'שומר…' : 'שמור והבא ›'}
                </button>
                <button className="btn" onClick={skip}>דלג</button>
              </div>
              <div className="muted" style={{ fontSize: 11, marginTop: 10 }}>
                "דלג" מסתיר עד רענון הדף. לעדכן את המחיר גם בקופה.
              </div>
            </div>
          </Card>
        ) : (
          <Card><div className="muted" style={{ padding: 28, textAlign: 'center' }}>אין מוצרים במלאי שמחירם שווה לעלות ✓{skipped.size ? ` (${skipped.size} דולגו)` : ''}</div></Card>
        )
      )}

      {tab === 'below' && (
        <Card title="נמכרים מתחת לעלות" sub="מחיר נטו נמוך מעלות הספק — כל מכירה מפסידה">
          {table(below, 'אין מוצרים מתחת לעלות ✓')}
        </Card>
      )}
      {tab === 'low' && (
        <Card title="מרווח 0–10%" sub="מוצרים במלאי עם רווח נמוך מאוד">
          {table(low, 'אין מוצרים עם מרווח נמוך ✓')}
        </Card>
      )}

      {tab === 'reg' && (
        <Card title="מחיר באפליקציה שונה ממחיר הקופה" sub={`המחיר הנפוץ בקופה לפני הנחה/מבצע (120 יום)${window.REGISTER_PRICES ? ` · עודכן ${window.REGISTER_PRICES.updated}` : ''} · מסודר לפי השפעה`}>
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>מוצר</th><th style={te}>עלות</th><th style={te}>באפליקציה</th><th style={te}>בקופה</th><th style={te}>יח'</th><th style={te}>מרווח בקופה</th><th></th></tr></thead>
              <tbody>
                {regGap.map((p) => {
                  const r = prRegister(p);
                  const m = prMargin(r.p, p.cost);
                  return (
                    <tr key={p.sku}>
                      <td><div style={{ fontWeight: 600 }}>{p.name}</div><div className="muted" style={{ fontSize: 11 }}>{p.supplier} · {p.sku} · אחרון {r.d.slice(8, 10)}/{r.d.slice(5, 7)}</div></td>
                      <td style={te}>{p.cost > 0 ? prFmt(p.cost) : '—'}</td>
                      <td style={te}>{prFmt(p.price)}</td>
                      <td style={{ ...te, fontWeight: 600 }}>{prFmt(r.p)}</td>
                      <td style={te}>{r.n}</td>
                      <td style={{ ...te, color: m != null && m < 10 ? 'var(--warn)' : undefined }}>{m == null ? '—' : `${m.toFixed(0)}%`}</td>
                      <td><button className="chip" onClick={() => edit(p, r.p)}>עדכן לקופה</button></td>
                    </tr>
                  );
                })}
                {regGap.length === 0 && <tr><td colSpan={7} className="muted" style={{ textAlign: 'center', padding: 24 }}>{window.REGISTER_PRICES ? 'כל המחירים תואמים לקופה ✓' : 'מחירי הקופה עוד לא נטענו — יופיעו אחרי המחזור הבא.'}</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="muted" style={{ fontSize: 11, padding: '8px 14px' }}>
            "עדכן לקופה" פותח את העורך עם מחיר הקופה — אפשר לשנות לפני שמירה. אם דווקא הקופה טועה, יש לתקן אותה ב-CashOnTab.
          </div>
        </Card>
      )}

      {tab === 'hist' && (
        <Card title="היסטוריית שינויי מחיר ועלות" sub={`עריכות מהאפליקציה · נקלטות בכל מחזור${H.updated ? ` · עודכן ${H.updated}` : ''}`}>
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>מתי</th><th>מוצר</th><th>שדה</th><th style={te}>היה</th><th style={te}>עכשיו</th><th></th></tr></thead>
              <tbody>
                {hist.map((h, i) => {
                  const prod = P.find((x) => x.sku === h.bc || x.sku.replace(/^0+/, '') === h.bc);
                  const isPrice = h.field === 'sell_price';
                  return (
                    <tr key={i}>
                      <td style={{ whiteSpace: 'nowrap', fontSize: 12 }}>{h.t ? `${h.t.slice(8, 10)}/${h.t.slice(5, 7)} ${h.t.slice(11, 16)}` : ''}</td>
                      <td>{h.name}</td>
                      <td>{isPrice ? 'מחיר' : h.field === 'cost_price' ? 'עלות' : 'ספק'}</td>
                      <td style={te}>{typeof h.old === 'number' ? prFmt(h.old) : h.old}</td>
                      <td style={{ ...te, fontWeight: 600 }}>{typeof h.new === 'number' ? prFmt(h.new) : h.new}</td>
                      <td>{isPrice && prod && typeof h.old === 'number' && Math.abs(prod.price - h.old) > 0.004 ? (
                        <button className="chip" title="פותח את העורך עם המחיר הקודם" onClick={() => edit(prod, h.old)}>↶ החזר</button>
                      ) : null}</td>
                    </tr>
                  );
                })}
                {hist.length === 0 && (
                  <tr><td colSpan={6} className="muted" style={{ textAlign: 'center', padding: 24 }}>עוד אין שינויים רשומים — שינוי ראשון יופיע אחרי המחזור הבא.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
};
window.Pricing = Pricing;
Object.assign(window, { prMargin, prSuggest, prFake, priceWarning });
