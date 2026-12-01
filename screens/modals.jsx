// === Modals — Product detail (with parallel import), Add, Order ===

const Modal = ({ onClose, title, children, footer, width }) => (
  <div className="scrim" onClick={onClose}>
    <div className="modal" style={{ width, maxWidth: 'min(' + (width || '780px') + ', calc(100vw - 24px))' }} onClick={(e) => e.stopPropagation()}>
      <div className="modal-header">
        <div className="modal-title">{title}</div>
        <button className="icon-btn" onClick={onClose}><IClose size={16} /></button>
      </div>
      <div className="modal-body">{children}</div>
      {footer && <div className="modal-footer">{footer}</div>}
    </div>
  </div>
);

// === מכירות חודשיות + יחידות לפי מבצע (settings['product_monthly'], product_monthly_sales.py) ===
// נטען בעצלתיים בפתיחת כרטיס מוצר ראשונה (~280KB) — לא בטעינת האפליקציה.
// עיצוב: grid במחלקות pm-* (לא .tbl — במובייל יש לו min-width 540px; ולא grid-template-columns inline — נדרס ל-1fr).
const _PM_HE = ['ינו׳', 'פבר׳', 'מרץ', 'אפר׳', 'מאי', 'יוני', 'יולי', 'אוג׳', 'ספט׳', 'אוק׳', 'נוב׳', 'דצמ׳'];
const _pmLoad = () => {
  if (!window._pmPromise) {
    window._pmPromise = window.sb.from('settings').select('value').eq('key', 'product_monthly').maybeSingle()
      .then(({ data, error }) => {
        if (error) throw error;
        let v = data && data.value;
        if (typeof v === 'string') v = JSON.parse(v);
        return v || null;
      })
      .catch((e) => { window._pmPromise = null; throw e; });
  }
  return window._pmPromise;
};
const _pmNb = (b) => String(b || '').replace(/\D/g, '').replace(/^0+/, '');
const _pmFmt = (x) => (Math.round(x * 10) / 10).toLocaleString('he-IL');
const _pmPack = (mu) => ({ 1: 'בודד', 2: 'זוג', 4: 'רביעייה', 6: 'שישייה', 12: 'תריסר', 24: 'ארגז' }[mu] || `×${mu}`);

const MonthlySalesCard = ({ product }) => {
  const [pm, setPm] = React.useState(null);
  const [err, setErr] = React.useState('');
  const [showAll, setShowAll] = React.useState(false);
  const [promoPeriod, setPromoPeriod] = React.useState('all');   // 'all' = 13 ח׳ · 'l3' = 3 ח׳ + החודש
  React.useEffect(() => {
    let live = true;
    _pmLoad().then((v) => { if (live) setPm(v || false); })
             .catch((e) => { if (live) setErr(e.message || String(e)); });
    return () => { live = false; };
  }, []);

  // 13 חודשים אחורה מהחודש הנוכחי (החדש למעלה)
  const months = React.useMemo(() => {
    const out = [], d = new Date();
    for (let i = 0; i < 13; i++) {
      const dt = new Date(d.getFullYear(), d.getMonth() - i, 1);
      out.push({ key: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`,
                 label: `${_PM_HE[dt.getMonth()]} ${String(dt.getFullYear()).slice(2)}`, current: i === 0 });
    }
    return out;
  }, []);

  const rec = React.useMemo(() => {
    if (!pm || !pm.products) return null;
    const keys = [product.sku].concat(product.extra || []);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i] && typeof keys[i] === 'object' ? keys[i].barcode : keys[i];
      const r = pm.products[_pmNb(k)];
      if (r) return r;
    }
    return null;
  }, [pm, product.sku]);

  const wrap = (body) => (
    <div className="card" style={{ background: 'var(--surface)' }}>
      <div className="pm-card">
        <div className="between" style={{ marginBottom: 10, gap: 8 }}>
          <div style={{ fontWeight: 700, fontSize: 13 }}>📈 מכירות לפי חודש</div>
          {pm && <div className="muted" style={{ fontSize: 10 }}>עודכן {String(pm.updated || '').slice(5).replace('-', '/')}</div>}
        </div>
        {body}
      </div>
    </div>
  );
  if (err) return wrap(<div className="muted" style={{ fontSize: 12 }}>טעינה נכשלה: {err}</div>);
  if (pm === null) return wrap(<div className="muted" style={{ fontSize: 12 }}>טוען…</div>);
  if (pm === false) return wrap(<div className="muted" style={{ fontSize: 12 }}>הנתונים יופיעו אחרי המחזור הבא.</div>);
  if (!rec) return wrap(<div className="muted" style={{ fontSize: 12 }}>לא נמכר ב-13 החודשים האחרונים.</div>);

  const M = rec.m || {}, P = rec.p || {};
  const rows = months.map((mo) => {
    const a = M[mo.key] || [0, 0, 0, 0];
    let promo = 0;
    Object.keys(P).forEach((name) => { const v = P[name][mo.key]; if (v) promo += v[0] + v[1]; });
    const ext = (a[2] || 0) + (a[3] || 0);
    return { key: mo.key, label: mo.label, current: mo.current,
             mik: a[0], koh: a[1], ext: ext, total: a[0] + a[1] + ext, promo: promo };
  });
  const hasExt = rows.some(r => r.ext);
  const hasPromo = Object.keys(P).length > 0;
  const max = Math.max(1, ...rows.map(r => r.total));
  const full = rows.filter(r => !r.current);
  const last3 = full.slice(0, 3);
  const avg3 = last3.reduce((s, r) => s + r.total, 0) / 3;
  const avg3m = last3.reduce((s, r) => s + r.mik, 0) / 3;
  const avg3k = last3.reduce((s, r) => s + r.koh, 0) / 3;
  const sum12 = full.reduce((s, r) => s + r.total, 0);
  let best = null;
  full.forEach((r) => { if (!best || r.total > best.total) best = r; });
  const recentKeys = new Set([months[0].key].concat(last3.map(r => r.key)));
  const shown = showAll ? rows : rows.slice(0, 6);

  const inPeriod = (ym) => promoPeriod === 'all' || recentKeys.has(ym);
  const periodUnits = rows.filter(r => inPeriod(r.key)).reduce((s, r) => s + r.total, 0);
  const promoRows = Object.keys(P).map((name) => {
    let m = 0, k = 0;
    Object.keys(P[name]).forEach((ym) => { if (inPeriod(ym)) { m += P[name][ym][0]; k += P[name][ym][1]; } });
    return { name: name, m: m, k: k, total: m + k };
  }).filter(r => r.total).sort((a, b) => b.total - a.total);
  const promoUnits = promoRows.reduce((s, r) => s + r.total, 0);
  // אופן מכירה (מוצר עם אריזות — בירה): rec.k = {מכפיל: {ym: [יח' מיקדו, יח' כוכב, ₪ כולל מע"מ]}}
  const K = rec.k || {};
  const vatDisp = money.vatMult() / money.VAT_M;
  const packRows = Object.keys(K).map((mu) => {
    let m = 0, k = 0, rev = 0;
    Object.keys(K[mu]).forEach((ym) => { if (inPeriod(ym)) { const v = K[mu][ym]; m += v[0]; k += v[1]; rev += v[2]; } });
    return { mu: Number(mu), name: _pmPack(Number(mu)), m: m, k: k, total: m + k, unit: (m + k) > 0 ? rev / (m + k) * vatDisp : 0 };
  }).filter(r => r.total).sort((a, b) => a.mu - b.mu);
  const isPack = packRows.length > 0;
  const pct = (x) => (periodUnits > 0 ? Math.round(x / periodUnits * 100) + '%' : '—');
  const cell = (x) => (x ? _pmFmt(x) : <span className="pm-dash">—</span>);

  return wrap(<>
    <div className="pm-stats">
      <div className="pm-stat">
        <div className="pm-l">ממוצע לחודש</div>
        <div className="pm-v">{_pmFmt(avg3)}</div>
        <div className="pm-s">3 ח׳ · מ׳ {_pmFmt(avg3m)} · כ׳ {_pmFmt(avg3k)}</div>
      </div>
      <div className="pm-stat">
        <div className="pm-l">12 חודשים</div>
        <div className="pm-v">{_pmFmt(sum12)}</div>
        <div className="pm-s">{_pmFmt(sum12 / 12)} לחודש</div>
      </div>
      <div className="pm-stat">
        <div className="pm-l">חודש שיא</div>
        <div className="pm-v">{best && best.total ? best.label : '—'}</div>
        <div className="pm-s">{best && best.total ? `${_pmFmt(best.total)} יח׳` : ''}</div>
      </div>
    </div>

    <div className={'pm-grid pm-cols-' + (4 + (hasExt ? 1 : 0) + (hasPromo ? 1 : 0))}>
      <div className="pm-h pm-first">חודש</div>
      <div className="pm-h">מיקדו</div>
      <div className="pm-h">כוכב</div>
      {hasExt && <div className="pm-h" title="וולט / תן-ביס / B2B / טעימות">חיצוני</div>}
      <div className="pm-h">סה״כ</div>
      {hasPromo && <div className="pm-h" title="מתוך הסה״כ — יחידות שנמכרו במבצע">במבצע</div>}
      {shown.map((r) => (
        <React.Fragment key={r.key}>
          <div className="pm-first">{r.label}{r.current && <span className="pm-dash">*</span>}</div>
          <div>{cell(r.mik)}</div>
          <div>{cell(r.koh)}</div>
          {hasExt && <div>{cell(r.ext)}</div>}
          <div className="pm-total">
            {r.total ? _pmFmt(r.total) : <span className="pm-dash">0</span>}
            <div className="pm-bar"><i style={{ width: `${Math.max(0, r.total) / max * 100}%`, opacity: r.current ? 0.45 : 1 }} /></div>
          </div>
          {hasPromo && <div>{cell(r.promo)}</div>}
        </React.Fragment>
      ))}
    </div>
    <div className="between" style={{ marginTop: 6, gap: 8 }}>
      <span className="pm-dash" style={{ fontSize: 10 }}>* החודש — עד היום</span>
      <button className="btn btn-sm btn-ghost" onClick={() => setShowAll(v => !v)} style={{ fontSize: 11 }}>
        {showAll ? 'הצג פחות ▴' : 'כל 13 החודשים ▾'}
      </button>
    </div>

    <div className="between" style={{ margin: '14px 0 8px', gap: 8 }}>
      <div style={{ fontWeight: 700, fontSize: 13 }}>{isPack ? '🍺 אופן מכירה' : '🏷️ נמכר במבצעים'}</div>
      <div className="pm-seg">
        <button className={promoPeriod === 'all' ? 'on' : ''} onClick={() => setPromoPeriod('all')}>13 ח׳</button>
        <button className={promoPeriod === 'l3' ? 'on' : ''} onClick={() => setPromoPeriod('l3')}>3 ח׳</button>
      </div>
    </div>
    {isPack && (
      <div className="pm-grid pm-cols-promo" style={{ marginBottom: promoRows.length ? 12 : 0 }}>
        <div className="pm-h pm-first">אריזה</div>
        <div className="pm-h">מיקדו</div>
        <div className="pm-h">כוכב</div>
        <div className="pm-h">סה״כ יח׳</div>
        <div className="pm-h" title="מחיר ממוצע ליחידה בודדת בפועל">₪/יח׳</div>
        {packRows.map((r) => (
          <React.Fragment key={r.mu}>
            <div className="pm-first"><span className="pm-tag">{r.name}</span></div>
            <div>{cell(r.m)}</div>
            <div>{cell(r.k)}</div>
            <div className="pm-total">{_pmFmt(r.total)}</div>
            <div className="pm-dim">{r.unit ? r.unit.toFixed(1) : '—'}</div>
          </React.Fragment>
        ))}
      </div>
    )}
    {promoRows.length === 0 ? (
      isPack ? null : <div className="muted" style={{ fontSize: 12 }}>לא נמכר במבצע כמותי (3 ב-110, 2 ב-100 וכו׳) בתקופה.</div>
    ) : (
      <div className="pm-grid pm-cols-promo">
        <div className="pm-h pm-first">מבצע</div>
        <div className="pm-h">מיקדו</div>
        <div className="pm-h">כוכב</div>
        <div className="pm-h">סה״כ</div>
        <div className="pm-h">%</div>
        {promoRows.map((r) => (
          <React.Fragment key={r.name}>
            <div className="pm-first"><span className="pm-tag">{r.name}</span></div>
            <div>{cell(r.m)}</div>
            <div>{cell(r.k)}</div>
            <div className="pm-total">{_pmFmt(r.total)}</div>
            <div className="pm-dim">{pct(r.total)}</div>
          </React.Fragment>
        ))}
        <div className="pm-first pm-dim">ללא מבצע</div>
        <div></div><div></div>
        <div className="pm-total">{_pmFmt(periodUnits - promoUnits)}</div>
        <div className="pm-dim">{pct(periodUnits - promoUnits)}</div>
      </div>
    )}
    <div className="pm-dash" style={{ fontSize: 10, marginTop: 8, lineHeight: 1.5 }}>
      יחידות נטו (מכירות פחות החזרות){hasExt ? ' · חיצוני = וולט/תן-ביס/B2B' : ''} · אריזות ממוזגות ביחידות בודדות · מבצעי N-ב-X = יינות בלבד · הממוצע בלי החודש הנוכחי.
    </div>
  </>);
};

// === Product detail with parallel import ===
const ProductDetailModal = ({ product, onClose }) => {
  const cat = CATEGORIES.find(c => c.id === product.cat)?.label;
  const [editing, setEditing] = useState(false);
  const [price, setPrice] = useState(product.price);
  const [cost, setCost] = useState(product.cost);
  const [supplier, setSupplier] = useState(product.supplier);
  const [minStock, setMinStock] = useState(product.min_stock ?? 3);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [parallel, setParallel] = useState(product.parallel);
  // ─── פריט כללי (05) — שדות עריכה ייעודיים ל-generic_products ───
  const isGen = !!product.isGeneric;
  const [trackStock, setTrackStock] = useState(!!product.trackStock);
  const [stockMikado, setStockMikado] = useState(product.stock?.mikado || 0);
  const [stockKohav, setStockKohav] = useState(product.stock?.kohav || 0);
  const supName = SUPPLIERS.find(s => s.id === supplier)?.name || supplier;

  // ─── מיזוג עם מוצר קיים ───
  const [showMergeSearch, setShowMergeSearch] = useState(false);
  const [mergeQuery, setMergeQuery] = useState('');
  // ─── יצירת מוצר עצמאי מייבוא מקביל ───
  const [createStandalone, setCreateStandalone] = useState(false);
  const [standaloneName, setStandaloneName] = useState('');

  // נורמליזציית עברית — מסיר ו/י נפרדים (לטיפול ב"נועם"/"נעם")
  const _normHe = (s) => (s || '').replace(/[וי]/g, '').replace(/\s+/g, '').toLowerCase();

  const mergeCandidates = React.useMemo(() => {
    const q = _normHe(mergeQuery);
    if (!q || q.length < 2) return [];
    const list = (window.PRODUCTS || [])
      .filter(p => p.sku !== product.sku && _normHe(p.name).includes(q))
      .slice(0, 8);
    return list;
  }, [mergeQuery, product.sku]);

  const parallelAsExistingProduct = React.useMemo(() => {
    if (!parallel || !parallel.sku) return null;
    return (window.PRODUCTS || []).find(p => p.sku === parallel.sku) || null;
  }, [parallel]);

  const pickMergeTarget = (other) => {
    setParallel({
      sku: other.sku,
      supplier: other.supplier,
      cost: other.cost,
      stock: { mikado: other.stock.mikado, kohav: other.stock.kohav },
      unify: true,
    });
    setShowMergeSearch(false);
    setMergeQuery('');
  };

  // ─── מבצע לקוחות ───
  const [cats, setCats] = useState(window.PROMO_CATEGORIES || []);
  const [promoId, setPromoId] = useState(product.promo?.id || '');
  const [promoBusy, setPromoBusy] = useState(false);
  const [showNewPromo, setShowNewPromo] = useState(false);
  const [npName, setNpName] = useState('');
  const [npUnits, setNpUnits] = useState('');
  const [npTotal, setNpTotal] = useState('');
  const selPromo = cats.find(c => c.id === promoId) || null;

  const removePromo = async () => {
    setPromoBusy(true);
    const { error } = await window.sb.from('product_promos').delete().eq('barcode', product.sku);
    setPromoBusy(false); setPromoId('');
    if (error) { (window.toast?.error || alert)('הסרה נכשלה: ' + error.message); return; }
    (window.toast?.success || alert)('המבצע הוסר');
    setTimeout(() => window.refreshData && window.refreshData('promo-remove'), 400);
  };

  const savePromo = async () => {
    if (!promoId) return removePromo();
    const cat = cats.find(c => c.id === promoId);
    if (!cat) return;
    setPromoBusy(true);
    const { error } = await window.sb.from('product_promos').upsert({
      barcode: product.sku, promo_id: cat.id, promo_name: cat.name,
      units: cat.units, price_total: cat.price_total, updated_at: new Date().toISOString(),
    }, { onConflict: 'barcode' });
    setPromoBusy(false);
    if (error) { (window.toast?.error || alert)('שמירת מבצע נכשלה: ' + error.message); return; }
    (window.toast?.success || alert)('✓ המבצע שויך למוצר');
    setTimeout(() => window.refreshData && window.refreshData('promo-save'), 400);
  };

  const addNewPromo = async () => {
    const units = Number(npUnits) || 0, total = Number(npTotal) || 0;
    const name = (npName.trim()) || (units && total ? `${units} ב-${total}` : '');
    if (!units || !total || !name) { (window.toast?.warn || alert)('מלא שם, כמות יחידות ומחיר כולל'); return; }
    setPromoBusy(true);
    const { data, error } = await window.sb.from('promo_categories')
      .insert({ name, units, price_total: total }).select().single();
    setPromoBusy(false);
    if (error) { (window.toast?.error || alert)('יצירת מבצע נכשלה: ' + error.message); return; }
    (window.toast?.success || alert)('✓ סוג מבצע נוצר');
    const nc = { id: data.id, name: data.name, units: data.units, price_total: data.price_total,
                 unit_price: data.units > 0 ? data.price_total / data.units : 0, active: true };
    setCats([...cats, nc]); setPromoId(nc.id);
    setShowNewPromo(false); setNpName(''); setNpUnits(''); setNpTotal('');
    window.refreshData && window.refreshData('promo-cat-add');
  };

  const saveProduct = async () => {
    setSaving(true);
    // ─── פריט כללי (05) → טבלת generic_products (לא products) ───
    if (isGen) {
      const payload = {
        cost: Math.round((Number(cost) || 0) * 100) / 100,
        supplier: (supplier || '').trim(),
        track_stock: trackStock,
        stock_mikado: trackStock ? (Number(stockMikado) || 0) : 0,
        stock_kohav: trackStock ? (Number(stockKohav) || 0) : 0,
        updated_at: new Date().toISOString(),
      };
      const { error: gErr } = await window.sb.from('generic_products').update(payload).eq('id', product.genId);
      setSaving(false);
      if (gErr) { (window.toast?.error || alert)('שמירה נכשלה: ' + gErr.message); return; }
      setSaved(true); setEditing(false);
      (window.toast?.success || alert)('✓ פריט כללי עודכן');
      setTimeout(() => window.refreshData && window.refreshData('gen-save'), 500);
      return;
    }
    const parallelUpdate = parallel ? {
      has_parallel: true,
      parallel_barcode: parallel.sku || null,
      parallel_supplier: parallel.supplier || null,
      parallel_cost: parallel.cost || null,
      parallel_unify_sales: parallel.unify || false,
    } : {
      has_parallel: false,
      parallel_barcode: null,
      parallel_supplier: null,
      parallel_cost: null,
      parallel_unify_sales: false,
    };
    const { error } = await window.sb.from('products')
      .update({ sell_price: Number.isFinite(price) ? price : 0,
                cost_price: Number.isFinite(cost) ? cost : 0,
                supplier,
                min_stock: Math.max(0, Number(minStock) || 0),
                updated_at: new Date().toISOString(),
                ...parallelUpdate })
      .eq('barcode', product.sku);
    if (error) {
      setSaving(false);
      (window.toast?.error || alert)('שמירה נכשלה: ' + error.message);
      return;
    }
    // יצירת מוצר עצמאי מהייבוא המקביל (אם נבחר ולא קיים כבר)
    if (parallel && createStandalone && parallel.sku && !parallelAsExistingProduct) {
      const nm = (standaloneName || product.name + ' (משני)').trim();
      const { error: sErr } = await window.sb.from('products').insert({
        barcode: parallel.sku, name: nm,
        category: product.catLabel || null,
        supplier: parallel.supplier || null,
        cost_price: Number(parallel.cost) || 0,
        sell_price: Number(price) || 0,
        is_active: true, min_stock: Math.max(0, Number(minStock) || 0),
        stock_mikado: Number(parallel?.stock?.mikado) || 0,
        stock_kochav: Number(parallel?.stock?.kohav) || 0,
      });
      if (sErr) {
        setSaving(false);
        (window.toast?.error || alert)('המוצר הראשי נשמר אבל יצירת מוצר עצמאי נכשלה: ' + sErr.message);
        return;
      }
    }
    setSaving(false);
    setSaved(true); setEditing(false);
    (window.toast?.success || alert)('✓ נשמר. יעבור לצינור עד 5 דק׳');
    setTimeout(() => window.refreshData && window.refreshData('post-save'), 500);
  };

  const mainStock = product.stock.mikado + product.stock.kohav;
  const parStock = parallel ? parallel.stock.mikado + parallel.stock.kohav : 0;
  const totalStock = mainStock + parStock;

  const addParallel = () => setParallel({
    sku: '',
    supplier: (SUPPLIERS[0] && SUPPLIERS[0].id) || '',
    cost: 0,
    stock: { mikado: 0, kohav: 0 },
    unify: false,
  });

  const updPar = (k, v) => setParallel({ ...parallel, [k]: v });
  const updParStock = (b, v) => setParallel({ ...parallel, stock: { ...parallel.stock, [b]: v } });

  return (
    <Modal
      onClose={onClose}
      title="כרטיס מוצר"
      width="780px"
      footer={
        <>
          <button className="btn" onClick={onClose}>סגור</button>
          {!isGen && <button className="btn"><IEdit size={14} /> ערוך מלא</button>}
          {!isGen && (
            <button className="btn btn-primary">
              <IPlus size={16} /> הזמן מספק
            </button>
          )}
        </>
      }
    >
      <div className="col" style={{ gap: 22 }}>
        {/* Header */}
        <div className="row" style={{ alignItems: 'flex-start', gap: 18 }}>
          <div className="bottle-thumb" style={{ width: 56, height: 76 }}>
            <div className="bottle-thumb-cap" style={{ width: 16, height: 10 }} />
            <div className="bottle-thumb-body" data-cat={product.cat} style={{ width: 36 }} />
          </div>
          <div style={{ flex: 1 }}>
            <div className="row">
              <Badge tone="accent">{cat || product.catLabel}</Badge>
              {isGen && <Badge tone="default">🧩 פריט כללי (ללא ברקוד)</Badge>}
              {parallel && <Badge tone="default"><ISplit size={11} /> ייבוא מקביל</Badge>}
            </div>
            <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em', marginTop: 6 }}>
              {product.name}
            </div>
            <div className="mono-tiny" style={{ marginTop: 4 }}>
              {product.sku} · עודכן {product.updated}
            </div>
          </div>
        </div>

        {/* Pricing — editable */}
        <div className="card" style={{ background: 'var(--surface)' }}>
          <div style={{ padding: 16 }}>
            <div className="between" style={{ marginBottom: 14 }}>
              <div style={{ fontWeight: 700, fontSize: 13 }}>תמחור</div>
              {editing ? (
                <button className="btn btn-sm btn-primary" onClick={saveProduct} disabled={saving}>
                  {saving ? 'שומר…' : <><ICheck size={13} /> שמור</>}
                </button>
              ) : (
                <button className="btn btn-sm btn-ghost" onClick={() => setEditing(true)}>
                  <IEdit size={13} /> ערוך {saved && <span style={{ color: 'var(--ok)' }}>· נשמר ✓</span>}
                </button>
              )}
            </div>
            <div className="grid-3">
              <div>
                <div className="muted" style={{ fontSize: 11 }}>מחיר עלות (ללא מע״מ)</div>
                {editing ? (
                  <>
                    <input className="input" type="number" step="0.01" value={cost}
                           onChange={(e) => setCost(+e.target.value)}
                           style={{ fontSize: 18, fontWeight: 700, padding: '4px 8px' }} />
                    <span className="field-hint">כולל מע״מ: ₪{money.incl(cost).toFixed(2)}</span>
                  </>
                ) : (
                  <div style={{ fontSize: 20, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                    ₪{Number(cost || 0).toFixed(2)}
                  </div>
                )}
              </div>
              <div>
                <div className="muted" style={{ fontSize: 11 }}>
                  {isGen ? 'מחיר ממוצע (ממכירות הקופה)' : 'מחיר צרכן (כולל מע״מ)'}
                </div>
                {(editing && !isGen) ? (
                  <input className="input" type="number" step="0.01"
                         value={price} onChange={(e) => setPrice(+e.target.value)}
                         style={{ fontSize: 18, fontWeight: 700, padding: '4px 8px' }} />
                ) : (
                  <div style={{ fontSize: 20, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: 'var(--accent-strong)' }}>
                    ₪{Number(price || 0).toFixed(2)}
                  </div>
                )}
                {isGen && (
                  <div className="muted" style={{ fontSize: 10, marginTop: 2 }}>
                    מחושב מ-CashOnTab — לא ניתן לעריכה
                  </div>
                )}
              </div>
              <div>
                <div className="muted" style={{ fontSize: 11 }}>מרווח (נטו)</div>
                <div style={{ fontSize: 20, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: 'var(--ok)' }}>
                  {(money.margin(price, cost) || 0).toFixed(0)}%
                </div>
              </div>
            </div>
            {/* מינימום מלאי — מתי להזמין (לא רלוונטי לפריט כללי) */}
            {!isGen && (
              <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--line)',
                            display: 'flex', alignItems: 'center', gap: 12, justifyContent: 'space-between' }}>
                <div>
                  <div className="muted" style={{ fontSize: 11 }}>מינימום מלאי להתראה</div>
                  <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
                    אם מלאי כולל מתחת לזה — תופיע התראה להזמנה
                  </div>
                </div>
                {editing ? (
                  <input className="input" type="number" min="0" step="1" value={minStock}
                         onChange={(e) => setMinStock(+e.target.value)}
                         style={{ width: 80, fontSize: 16, fontWeight: 700, padding: '4px 8px', textAlign: 'center' }} />
                ) : (
                  <div style={{ fontSize: 18, fontWeight: 700, fontVariantNumeric: 'tabular-nums',
                                padding: '4px 14px', background: 'var(--surface)', borderRadius: 'var(--r-md)' }}>
                    {minStock} יח׳
                  </div>
                )}
              </div>
            )}
            {/* פריט כללי — toggle מלאי + עריכת כמות לסניף */}
            {isGen && (
              <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--line)' }}>
                <label className="row" style={{ gap: 8, cursor: 'pointer', alignItems: 'center' }}>
                  <input type="checkbox" checked={trackStock}
                         onChange={(e) => setTrackStock(e.target.checked)}
                         disabled={!editing} />
                  <span style={{ fontSize: 13, fontWeight: 600 }}>עקוב מלאי (פריט פיזי)</span>
                </label>
                {trackStock && (
                  <div className="row" style={{ gap: 14, marginTop: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                    <div>
                      <div className="muted" style={{ fontSize: 11 }}>מלאי מיקדו</div>
                      {editing ? (
                        <input className="input" type="number" min="0" step="1" value={stockMikado}
                               onChange={(e) => setStockMikado(+e.target.value)}
                               style={{ width: 100, padding: '6px 10px', textAlign: 'center', fontWeight: 700 }} />
                      ) : (
                        <div style={{ fontSize: 18, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{stockMikado} יח׳</div>
                      )}
                    </div>
                    <div>
                      <div className="muted" style={{ fontSize: 11 }}>מלאי כוכב הצפון</div>
                      {editing ? (
                        <input className="input" type="number" min="0" step="1" value={stockKohav}
                               onChange={(e) => setStockKohav(+e.target.value)}
                               style={{ width: 100, padding: '6px 10px', textAlign: 'center', fontWeight: 700 }} />
                      ) : (
                        <div style={{ fontSize: 18, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{stockKohav} יח׳</div>
                      )}
                    </div>
                  </div>
                )}
                <div className="muted" style={{ fontSize: 11, marginTop: 8, lineHeight: 1.5 }}>
                  פריטים פיזיים (סיגרים/אביזרים) — סמן מעקב והזן כמויות. אביזרים שאינם פיזיים (קר/קירור) — השאר ללא מעקב.
                </div>
              </div>
            )}
          </div>
        </div>

        {/* מכירות חודשיות + מבצעים — לצורך הזמנה */}
        {!isGen && <MonthlySalesCard product={product} />}

        {/* מבצע לקוחות — שיוך + חישוב רווח אמיתי במחיר מבצע (לא רלוונטי לפריט כללי) */}
        {!isGen && (<>
        <div className="card" style={{ background: 'var(--surface)' }}>
          <div style={{ padding: 16 }}>
            <div className="between" style={{ marginBottom: 12 }}>
              <div style={{ fontWeight: 700, fontSize: 13 }}>🏷️ מבצע לקוחות</div>
              {selPromo && (
                <button className="btn btn-sm btn-ghost" onClick={removePromo} disabled={promoBusy}
                        style={{ color: 'var(--danger)' }}>הסר ממבצע</button>
              )}
            </div>
            <div className="row" style={{ gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <select className="select" value={promoId} onChange={(e) => setPromoId(e.target.value)}
                      style={{ fontSize: 13, minWidth: 150 }}>
                <option value="">ללא מבצע</option>
                {cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <button className="btn btn-sm btn-primary" onClick={savePromo} disabled={promoBusy}>
                {promoBusy ? 'שומר…' : 'שמור מבצע'}
              </button>
              <button className="btn btn-sm btn-ghost" onClick={() => setShowNewPromo(v => !v)}>
                <IPlus size={13} /> מבצע חדש
              </button>
            </div>

            {showNewPromo && (
              <div className="row" style={{ gap: 8, marginTop: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                <div>
                  <div className="muted" style={{ fontSize: 11 }}>שם</div>
                  <input className="input" value={npName} placeholder="3 ב-120"
                         onChange={(e) => setNpName(e.target.value)} style={{ width: 100, padding: '4px 8px' }} />
                </div>
                <div>
                  <div className="muted" style={{ fontSize: 11 }}>כמות יח׳</div>
                  <input className="input" type="number" value={npUnits} placeholder="3"
                         onChange={(e) => setNpUnits(e.target.value)} style={{ width: 64, padding: '4px 8px' }} />
                </div>
                <div>
                  <div className="muted" style={{ fontSize: 11 }}>מחיר כולל ₪</div>
                  <input className="input" type="number" value={npTotal} placeholder="120"
                         onChange={(e) => setNpTotal(e.target.value)} style={{ width: 84, padding: '4px 8px' }} />
                </div>
                <button className="btn btn-sm btn-primary" onClick={addNewPromo} disabled={promoBusy}>צור</button>
              </div>
            )}

            {selPromo && (() => {
              const unitIncl = selPromo.unit_price;       // כולל מע"מ
              const net = money.net(unitIncl);
              const profit = net - (cost || 0);
              const margin = net > 0 ? (profit / net) * 100 : 0;
              return (
                <div className="grid-3" style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--line)' }}>
                  <div>
                    <div className="muted" style={{ fontSize: 11 }}>מחיר ליחידה במבצע</div>
                    <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--accent-strong)', fontVariantNumeric: 'tabular-nums' }}>
                      ₪{unitIncl.toFixed(2)}
                    </div>
                    <div className="muted" style={{ fontSize: 10 }}>{selPromo.units} יח׳ ב-₪{selPromo.price_total}</div>
                  </div>
                  <div>
                    <div className="muted" style={{ fontSize: 11 }}>רווח ליחידה (נטו)</div>
                    <div style={{ fontSize: 20, fontWeight: 700, color: profit >= 0 ? 'var(--ok)' : 'var(--danger)', fontVariantNumeric: 'tabular-nums' }}>
                      ₪{profit.toFixed(2)}
                    </div>
                    <div className="muted" style={{ fontSize: 10 }}>מחיר רגיל: ₪{Number(price || 0).toFixed(0)}</div>
                  </div>
                  <div>
                    <div className="muted" style={{ fontSize: 11 }}>מרווח במבצע</div>
                    <div style={{ fontSize: 20, fontWeight: 700, fontVariantNumeric: 'tabular-nums',
                                  color: margin >= 25 ? 'var(--ok)' : margin >= 0 ? 'var(--warn)' : 'var(--danger)' }}>
                      {margin.toFixed(0)}%
                    </div>
                    <div className="muted" style={{ fontSize: 10 }}>
                      {margin < 0 ? '⚠️ הפסד!' : margin < 15 ? 'נמוך' : 'תקין'}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
        </>)}

        {/* פריט כללי — שדה ספק פשוט (אין SUPPLIERS-id) */}
        {isGen && (
          <div className="card" style={{ background: 'var(--surface)' }}>
            <div style={{ padding: 16 }}>
              <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 10 }}>ספק</div>
              {editing ? (
                <input className="input" value={supplier || ''}
                       onChange={(e) => setSupplier(e.target.value)}
                       placeholder="שם ספק (חופשי)"
                       style={{ width: '100%', padding: '6px 10px', fontSize: 13 }} />
              ) : (
                <div style={{ fontSize: 14, fontWeight: 600 }}>{supplier || <span className="muted">—</span>}</div>
              )}
            </div>
          </div>
        )}

        {/* Main supplier + stock — מוצר רגיל בלבד */}
        {!isGen && (
        <div>
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 10 }}>ספק ראשי</div>
          <div className="parallel-card">
            <div className="parallel-card-header">
              <div className="row">
                <div className="avatar" style={{ width: 32, height: 32, borderRadius: 8, fontSize: 12 }}>
                  {supName?.[0]}
                </div>
                <div>
                  {editing ? (
                    <select className="select" value={supplier} onChange={(e) => setSupplier(e.target.value)} style={{ fontSize: 13 }}>
                      {SUPPLIERS.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  ) : (
                    <div style={{ fontWeight: 600, fontSize: 13.5 }}>{supName}</div>
                  )}
                  <div className="mono-tiny">{product.sku}</div>
                </div>
              </div>
              <div className="row" style={{ gap: 18 }}>
                <div>
                  <div className="muted" style={{ fontSize: 10.5 }}>עלות</div>
                  <div style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>₪{product.cost.toFixed(2)}</div>
                </div>
              </div>
            </div>
            <div className="parallel-card-body">
              <BranchStockRow branch="mikado" value={product.stock.mikado} />
              <BranchStockRow branch="kohav" value={product.stock.kohav} />
            </div>
          </div>
        </div>
        )}

        {/* Parallel import section — only shown if exists (לא רלוונטי לפריט כללי) */}
        {!isGen && (parallel ? (
          <div>
            <div className="between" style={{ marginBottom: 10 }}>
              <div className="row">
                <div style={{ fontWeight: 700, fontSize: 13 }}>ייבוא מקביל</div>
                <Badge tone="default"><ISplit size={11} /> ספק משני</Badge>
              </div>
              <button className="btn btn-sm btn-ghost" onClick={() => setParallel(null)}
                      style={{ color: 'var(--danger)' }}>
                <ITrash size={13} /> מחק
              </button>
            </div>
            <div className="parallel-card parallel-card-secondary">
              <div className="parallel-card-header">
                <div className="row" style={{ flex: 1, gap: 10 }}>
                  <div className="field" style={{ flex: 1 }}>
                    <label className="field-label" style={{ fontSize: 10.5 }}>ברקוד משני</label>
                    <input className="input" value={parallel.sku}
                           onChange={(e) => updPar('sku', e.target.value)}
                           placeholder="7290000000000"
                           style={{ fontFamily: 'JetBrains Mono', fontSize: 12 }} />
                  </div>
                  <div className="field" style={{ flex: 1 }}>
                    <label className="field-label" style={{ fontSize: 10.5 }}>ספק משני</label>
                    <select className="select" value={parallel.supplier}
                            onChange={(e) => updPar('supplier', e.target.value)}>
                      {SUPPLIERS.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </div>
                  <div className="field" style={{ width: 110 }}>
                    <label className="field-label" style={{ fontSize: 10.5 }}>עלות משנית</label>
                    <input className="input" type="number" step="0.01"
                           value={parallel.cost}
                           onChange={(e) => updPar('cost', +e.target.value)} />
                  </div>
                  <div className="field" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', paddingBottom: 2 }}>
                    <label className="row" style={{ gap: 6, fontSize: 11, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                      <input type="checkbox" checked={parallel.unify || false}
                             onChange={(e) => updPar('unify', e.target.checked)} />
                      <span className="muted">אחד מכירות</span>
                    </label>
                    {parallel.unify && (
                      <div className="muted" style={{ fontSize: 10, marginTop: 3, color: 'var(--ok)' }}>
                        ✓ מכירות שני הברקודים יסוכמו יחד
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <div className="parallel-card-body">
                <BranchStockRow
                  branch="mikado"
                  value={parallel.stock.mikado}
                  editable
                  onChange={(v) => updParStock('mikado', v)}
                />
                <BranchStockRow
                  branch="kohav"
                  value={parallel.stock.kohav}
                  editable
                  onChange={(v) => updParStock('kohav', v)}
                />
              </div>
            </div>
            {parallel.cost > 0 && (
              <div className="muted" style={{ fontSize: 11.5, marginTop: 6, textAlign: 'end' }}>
                חיסכון של ₪{(product.cost - parallel.cost).toFixed(2)} ליחידה לעומת הספק הראשי
              </div>
            )}
            {/* "צור גם כמוצר עצמאי" — רק אם הברקוד חדש (לא כבר במערכת) */}
            {parallel.sku && (
              parallelAsExistingProduct ? (
                <div className="muted" style={{ fontSize: 11.5, marginTop: 8, padding: 6,
                                                background: 'var(--accent-soft)', borderRadius: 6 }}>
                  ℹ️ ברקוד {parallel.sku} כבר קיים כמוצר: <b>{parallelAsExistingProduct.name}</b>
                  {parallel.unify && ' · יאוחד תחת המוצר הראשי'}
                </div>
              ) : (
                <div style={{ marginTop: 10, padding: 10, border: '1px dashed var(--line)', borderRadius: 6 }}>
                  <label className="row" style={{ gap: 8, cursor: 'pointer', alignItems: 'flex-start' }}>
                    <input type="checkbox" checked={createStandalone}
                           onChange={e => setCreateStandalone(e.target.checked)}
                           style={{ marginTop: 2 }} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 12, fontWeight: 600 }}>צור גם כמוצר עצמאי במלאי</div>
                      <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
                        הברקוד {parallel.sku} יתווסף ל-products. שימושי כדי שהסורק/דוחות יזהו אותו.
                      </div>
                    </div>
                  </label>
                  {createStandalone && (
                    <div style={{ marginTop: 8 }}>
                      <div className="muted" style={{ fontSize: 11 }}>שם המוצר העצמאי</div>
                      <input className="input" value={standaloneName}
                             onChange={e => setStandaloneName(e.target.value)}
                             placeholder={product.name + ' (משני)'}
                             style={{ width: '100%', padding: '6px 8px', fontSize: 12, marginTop: 3 }} />
                    </div>
                  )}
                </div>
              )
            )}
          </div>
        ) : (
          <div>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button className="add-parallel-btn" onClick={addParallel} style={{ flex: 1, minWidth: 200 }}>
                <IPlus size={14} /> הוסף ייבוא מקביל
                <span className="muted" style={{ fontSize: 11, marginInlineStart: 6 }}>
                  ברקוד חדש מספק נוסף
                </span>
              </button>
              <button className="add-parallel-btn" onClick={() => setShowMergeSearch(v => !v)}
                      style={{ flex: 1, minWidth: 200 }}>
                🔗 אחד עם מוצר קיים
                <span className="muted" style={{ fontSize: 11, marginInlineStart: 6 }}>
                  שני שמות → מוצר אחד
                </span>
              </button>
            </div>
            {showMergeSearch && (
              <div className="card" style={{ marginTop: 10, padding: 12, background: 'var(--surface-2, rgba(0,0,0,0.03))' }}>
                <input className="input" autoFocus placeholder="חפש מוצר לפי שם (לדוגמה: נעם)"
                       value={mergeQuery} onChange={e => setMergeQuery(e.target.value)}
                       style={{ width: '100%', padding: '8px 10px', fontSize: 13 }} />
                <div style={{ marginTop: 8 }}>
                  {mergeQuery.length < 2 && (
                    <div className="muted" style={{ fontSize: 12, textAlign: 'center', padding: 8 }}>
                      הקלד לפחות 2 תווים — החיפוש מתעלם מ-ו/י (נעם=נועם)
                    </div>
                  )}
                  {mergeQuery.length >= 2 && mergeCandidates.length === 0 && (
                    <div className="muted" style={{ fontSize: 12, textAlign: 'center', padding: 8 }}>
                      לא נמצא מוצר תואם
                    </div>
                  )}
                  {mergeCandidates.map(c => (
                    <button key={c.sku} onClick={() => pickMergeTarget(c)}
                            className="btn btn-ghost"
                            style={{ display: 'flex', justifyContent: 'space-between', width: '100%',
                                     padding: '8px 10px', marginBottom: 4, textAlign: 'right',
                                     border: '1px solid var(--line)', borderRadius: 6 }}>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{c.name}</div>
                        <div className="muted mono-tiny" style={{ marginTop: 2 }}>
                          {c.sku} · ספק: {SUPPLIERS.find(s => s.id === c.supplier)?.name || c.supplier} · מלאי: {c.total}
                        </div>
                      </div>
                      <span className="badge ok">בחר</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}

        {/* ברקודים מאוחדים (product_merges.json) — המלאי של הכרטיס כבר כולל אותם; כאן הפירוט לכל ברקוד. */}
        {!isGen && Array.isArray(product.extra) && product.extra.length > 0 && (() => {
          const KH = { duplicate: 'כפילות', vintage: 'בציר', pack: 'אריזה', parallel: 'ייבוא מקביל', variant: 'גרסה' };
          const ex = product.extra.map((e) => ({ ...e, mult: Number(e.multiplier) || 1,
            mk: Number(e.stock_mikado) || 0, kc: Number(e.stock_kochav) || 0 }));
          const ownMk = Math.round((product.stock.mikado - ex.reduce((s, e) => s + e.mk * e.mult, 0)) * 10) / 10;
          const ownKc = Math.round((product.stock.kohav - ex.reduce((s, e) => s + e.kc * e.mult, 0)) * 10) / 10;
          const rows = [{ barcode: product.sku, name: product.name, mk: ownMk, kc: ownKc, mult: 1, main: true }].concat(ex);
          const anyPack = ex.some((e) => e.mult > 1);
          return (
            <div style={{ background: 'var(--surface-2, #f6f7f9)', borderRadius: 12, padding: 12, marginBottom: 12 }}>
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: 4, flexWrap: 'wrap', gap: 6 }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>🔗 {rows.length} ברקודים בכרטיס הזה</div>
                <div style={{ fontWeight: 700, fontSize: 13 }}>
                  סה״כ מיקדו {product.stock.mikado} · כוכב {product.stock.kohav}{anyPack ? ' (בודדים)' : ''}
                </div>
              </div>
              <div className="muted" style={{ fontSize: 11.5, marginBottom: 8 }}>
                כל מכירה/רכש תחת אחד הברקודים נספרים לכרטיס הזה. ביטול: מלאי ← איחוד מוצרים ← אוחדו.
              </div>
              <div style={{ display: 'grid', gap: 6 }}>
                {rows.map((x) => (
                  <div key={x.barcode} className="row" style={{ justifyContent: 'space-between', padding: '6px 10px', gap: 8,
                    background: x.main ? 'var(--accent-soft, #e7f5ee)' : 'var(--surface, #fff)', borderRadius: 8, fontSize: 13 }}>
                    <div style={{ minWidth: 0 }}>
                      <span style={{ fontWeight: 600 }}>{x.main ? '★ ' : ''}{x.name}</span>
                      {!x.main && <span className="muted" style={{ marginInlineStart: 6, fontSize: 11 }}>{KH[x.kind] || x.kind}{x.mult > 1 ? ` ×${x.mult}` : ''}</span>}
                      <div className="muted" style={{ fontSize: 11 }}>{x.barcode}{x.supplier ? ` · ${x.supplier}` : ''}</div>
                    </div>
                    <div style={{ textAlign: 'end', whiteSpace: 'nowrap' }}>
                      <span className={`stock-pill stock-${(x.mk + x.kc) < 0 ? 'danger' : (x.mk + x.kc) === 0 ? 'warn' : 'ok'}`}>מ׳{x.mk} · כ׳{x.kc}</span>
                      {x.mult > 1 && (x.mk + x.kc) !== 0 && <div className="muted" style={{ fontSize: 10.5 }}>= {(x.mk + x.kc) * x.mult} בודדים</div>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {/* גרסאות — מוצרים נפרדים של אותו פריט (אריזה/כשרות). סך משולב בבודדים לפי unit_multiplier. */}
        {!isGen && (() => {
          const v = (window.VARIANT_BY_BARCODE || {})[String(product.sku || product.id)];
          if (!v) return null;
          const all = (v.group.members || []).map(m => {
            const p = (window.PRODUCTS || []).find(x => String(x.sku || x.id) === String(m.barcode));
            const mult = Number(m.unit_multiplier) || 1;
            const mk = p ? p.stock.mikado : 0;
            const kc = p ? p.stock.kohav : 0;
            return { barcode: m.barcode, label: m.variant_label, mult, mk, kc,
                     units: (mk + kc) * mult,
                     isCurrent: String(m.barcode) === String(product.sku || product.id) };
          });
          const combMk = all.reduce((s, x) => s + x.mk * x.mult, 0);
          const combKc = all.reduce((s, x) => s + x.kc * x.mult, 0);
          const unit = v.group.unified_unit || 'בודדים';
          return (
            <div style={{ background: 'var(--surface-2, #f6f7f9)', borderRadius: 12, padding: 12, marginBottom: 12 }}>
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>🍷 גרסאות של {v.group.group_name}</div>
                <div style={{ fontWeight: 800, fontSize: 14 }}>
                  סך משולב: <span style={{ color: 'var(--ok)' }}>{combMk + combKc}</span> {unit}
                </div>
              </div>
              <div className="muted" style={{ fontSize: 11.5, marginBottom: 8 }}>
                מיקדו {combMk} · כוכב {combKc} ({unit})
              </div>
              <div style={{ display: 'grid', gap: 6 }}>
                {all.map(x => (
                  <div key={x.barcode} className="row" style={{
                    justifyContent: 'space-between', padding: '6px 10px',
                    background: x.isCurrent ? 'var(--accent-soft, #e7f5ee)' : 'var(--surface, #fff)',
                    borderRadius: 8, fontSize: 13,
                  }}>
                    <div>
                      {x.isCurrent && <span style={{ marginInlineEnd: 6 }}>▶</span>}
                      <span style={{ fontWeight: 600 }}>{x.label}</span>
                      {x.mult > 1 && <span className="muted" style={{ marginInlineStart: 6, fontSize: 11 }}>(×{x.mult})</span>}
                      <span className="muted" style={{ marginInlineStart: 8, fontSize: 11 }}>{x.barcode}</span>
                    </div>
                    <div style={{ textAlign: 'end' }}>
                      <span className={`stock-pill stock-${(x.mk + x.kc) < 0 ? 'danger' : (x.mk + x.kc) === 0 ? 'warn' : 'ok'}`}>
                        מ׳{x.mk} · כ׳{x.kc}
                      </span>
                      {x.mult > 1 && (x.mk + x.kc) !== 0 && (
                        <div className="muted" style={{ fontSize: 10.5 }}>= {x.units} {unit}</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {/* Totals — לא רלוונטי לפריט כללי */}
        {!isGen && (
          <div className="total-strip">
            <div>
              <div className="muted" style={{ fontSize: 11 }}>סה״כ מלאי כולל</div>
              <div style={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                {totalStock} יח׳
              </div>
            </div>
            <div className="total-strip-divider" />
            <div>
              <div className="muted" style={{ fontSize: 11 }}>ערך מלאי</div>
              <div style={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                ₪{(mainStock * product.cost + parStock * (parallel?.cost || 0)).toLocaleString('he-IL', { maximumFractionDigits: 0 })}
              </div>
            </div>
            <div className="total-strip-divider" />
            <div>
              <div className="muted" style={{ fontSize: 11 }}>פוטנציאל מכירה</div>
              <div style={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: 'var(--ok)' }}>
                ₪{(totalStock * price).toLocaleString('he-IL', { maximumFractionDigits: 0 })}
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};

const BranchStockRow = ({ branch, value, editable = false, onChange }) => {
  const b = BRANCHES.find(x => x.id === branch);
  const tone = value < 0 ? 'danger' : value === 0 ? 'warn' : 'ok';
  return (
    <div className="branch-stock-row">
      <div className="row" style={{ flex: 1 }}>
        <span className="branch-dot" style={{ background: b.color, width: 10, height: 10 }} />
        <span style={{ fontWeight: 600, fontSize: 13 }}>{b.name}</span>
      </div>
      {editable ? (
        <input
          type="number"
          className="input"
          value={value}
          onChange={(e) => onChange(+e.target.value)}
          style={{ width: 80, textAlign: 'center', padding: '4px 8px', fontWeight: 700 }}
        />
      ) : (
        <span className={`stock-pill stock-${tone}`} style={{ minWidth: 48 }}>{value}</span>
      )}
    </div>
  );
};

// === Add product modal ===
const AddProductModal = ({ onClose, initialBarcode }) => {
  const [form, setForm] = useState({
    name: '', sku: initialBarcode || '', cat: 'red', price: '', cost: '',
    supplier: '', mikado: 0, kohav: 0
  });
  const set = (k, v) => setForm({ ...form, [k]: v });
  const [saving, setSaving] = React.useState(false);
  const [costInclVat, setCostInclVat] = React.useState(false);  // אם דלוק — העלות שהוזנה כוללת מע"מ, תומר ל-÷1.18

  const saveProduct = async () => {
    if (!form.name || !form.sku) {
      (window.toast?.warn || alert)('שם וברקוד הם שדות חובה');
      return;
    }
    setSaving(true);
    const catLabel = (CATEGORIES.find((c) => c.id === form.cat) || {}).label || form.cat;
    const { error } = await window.sb.from('products').insert({
      name: form.name, barcode: String(form.sku), category: catLabel,
      supplier: form.supplier || 'לא ידוע',
      cost_price: Number((costInclVat ? money.net(form.cost) : (Number(form.cost) || 0)).toFixed(2)),
      sell_price: Number(form.price) || 0,
      stock_mikado: Number(form.mikado) || 0, stock_kochav: Number(form.kohav) || 0,
      is_active: true,
    });
    setSaving(false);
    if (error) {
      (window.toast?.error || alert)('שמירה נכשלה: ' + error.message);
      return;
    }
    (window.toast?.success || alert)('✓ המוצר נוסף');
    setTimeout(() => window.refreshData && window.refreshData('post-add'), 500);
    onClose();
  };

  return (
    <Modal
      onClose={onClose}
      title="הוספת מוצר חדש"
      width="640px"
      footer={
        <>
          <button className="btn" onClick={onClose}>ביטול</button>
          <button className="btn btn-primary" onClick={saveProduct} disabled={saving}>
            <ICheck size={16} /> {saving ? 'שומר…' : 'הוסף מוצר'}
          </button>
        </>
      }
    >
      <div className="col" style={{ gap: 16 }}>
        <div className="grid-2">
          <div className="field">
            <label className="field-label">שם מוצר *</label>
            <input className="input" placeholder="יקב רקנאטי קברנה סוביניון 2021"
                   value={form.name} onChange={(e) => set('name', e.target.value)} />
          </div>
          <div className="field">
            <label className="field-label">ברקוד *</label>
            <input className="input" placeholder="7290000000000"
                   value={form.sku} onChange={(e) => set('sku', e.target.value)}
                   style={{ fontFamily: 'JetBrains Mono, monospace' }} />
          </div>
        </div>
        <div className="grid-2">
          <div className="field">
            <label className="field-label">קטגוריה</label>
            <select className="select" value={form.cat} onChange={(e) => set('cat', e.target.value)}>
              {CATEGORIES.filter(c => c.id !== 'all').map(c => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field-label">ספק</label>
            <select className="select" value={form.supplier} onChange={(e) => set('supplier', e.target.value)}>
              <option value="">— בחר —</option>
              {SUPPLIERS.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
        </div>
        <div className="grid-2">
          <div className="field">
            <label className="field-label">מחיר עלות {costInclVat ? '(כולל מע״מ)' : '(ללא מע״מ)'}</label>
            <input className="input" type="number" step="0.01" placeholder="0.00"
                   value={form.cost} onChange={(e) => set('cost', e.target.value)} />
            <label className="row" style={{ gap: 6, marginTop: 6, fontSize: 11, cursor: 'pointer' }}>
              <input type="checkbox" checked={costInclVat}
                     onChange={(e) => setCostInclVat(e.target.checked)} />
              <span className="muted">הזנתי כולל מע״מ — יומר אוטומטית לעלות נטו (÷1.18)</span>
            </label>
            {form.cost > 0 && (
              <span className="field-hint">
                {costInclVat
                  ? `עלות נטו שתישמר: ₪${money.net(form.cost).toFixed(2)}`
                  : `כולל מע״מ: ₪${money.incl(form.cost).toFixed(2)}`}
              </span>
            )}
          </div>
          <div className="field">
            <label className="field-label">מחיר צרכן (כולל מע״מ ₪)</label>
            <input className="input" type="number" step="0.01" placeholder="0.00"
                   value={form.price} onChange={(e) => set('price', e.target.value)} />
            {form.cost > 0 && form.price > 0 && (() => {
              const costExcl = costInclVat ? money.net(form.cost) : Number(form.cost);
              const priceNet = money.net(form.price);
              const mg = priceNet > 0 ? ((priceNet - costExcl) / priceNet) * 100 : 0;
              return (
                <span className="field-hint">
                  מרווח: {mg.toFixed(0)}% · מחיר נטו ₪{priceNet.toFixed(2)}
                </span>
              );
            })()}
          </div>
        </div>
        <div>
          <div className="field-label" style={{ marginBottom: 6 }}>מלאי התחלתי לפי סניף</div>
          <div className="grid-2">
            {BRANCHES.map(b => (
              <div key={b.id} className="field"
                   style={{ background: 'var(--surface)', padding: 12, borderRadius: 'var(--r-md)' }}>
                <div className="row">
                  <span className="branch-dot" style={{ background: b.color, width: 10, height: 10 }} />
                  <span style={{ fontWeight: 600 }}>{b.name}</span>
                </div>
                <input className="input" type="number" value={form[b.id]}
                       onChange={(e) => set(b.id, +e.target.value)} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
};

// === Quick supplier order modal ===
const OrderModal = ({ product, onClose }) => {
  const [qty, setQty] = useState(24);
  return (
    <Modal
      onClose={onClose}
      title="הזמנה מהירה מספק"
      width="520px"
      footer={
        <>
          <button className="btn" onClick={onClose}>ביטול</button>
          <button className="btn btn-primary" onClick={onClose}>
            <ICheck size={16} /> שלח הזמנה ({qty} יח׳)
          </button>
        </>
      }
    >
      <div className="col" style={{ gap: 16 }}>
        <div className="row" style={{ background: 'var(--surface)', padding: 14, borderRadius: 'var(--r-md)' }}>
          <div className="bottle-thumb">
            <div className="bottle-thumb-cap" />
            <div className="bottle-thumb-body" data-cat={product.cat} />
          </div>
          <div>
            <div style={{ fontWeight: 600 }}>{product.name}</div>
            <div className="row-product-sku">{product.sku}</div>
          </div>
        </div>
        <div className="grid-2">
          <div className="field">
            <label className="field-label">ספק</label>
            <select className="select" defaultValue={product.supplier}>
              {SUPPLIERS.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="field-label">סניף יעד</label>
            <select className="select">
              <option>מיקדו</option>
              <option>כוכב הצפון</option>
              <option>שני הסניפים</option>
            </select>
          </div>
        </div>
        <div className="field">
          <label className="field-label">כמות להזמנה</label>
          <input className="input" type="number" value={qty} onChange={(e) => setQty(+e.target.value)} />
        </div>
        <div style={{ padding: 14, background: 'var(--accent-soft)', borderRadius: 'var(--r-md)', fontSize: 13 }}>
          <div className="between">
            <span>עלות משוערת:</span>
            <span style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
              ₪{(qty * product.cost).toFixed(2)}
            </span>
          </div>
        </div>
      </div>
    </Modal>
  );
};

Object.assign(window, { Modal, ProductDetailModal, AddProductModal, OrderModal });
