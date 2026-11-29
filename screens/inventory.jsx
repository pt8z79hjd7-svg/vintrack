// === Inventory screen — wine store, 2 branches, parallel imports ===

const PAGE_SIZE = 12;

const Inventory = ({ onOpen, onOpenScan, activeBranch = 'both' }) => {
  useLiveData();   // re-render אחרי refreshData
  const isMobile = useIsMobile();
  const [cat, setCat] = useState('all');
  const [sup, setSup] = useState('all');
  const [stock, setStock] = useState('all');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  React.useEffect(() => { setPage(1); }, [activeBranch]);

  // מלאי לפי סניף — לסינון/מיון/הצגה
  const branchStock = (p) => {
    if (activeBranch === 'mikado') return p.stock.mikado;
    if (activeBranch === 'kohav')  return p.stock.kohav;
    return p.stock.mikado + p.stock.kohav;
  };
  const branchNeg = (p) => {
    if (activeBranch === 'mikado') return p.stock.mikado < 0;
    if (activeBranch === 'kohav')  return p.stock.kohav < 0;
    return p.stock.mikado < 0 || p.stock.kohav < 0;
  };

  // Search matches main SKU OR parallel import SKU
  const filtered = useMemo(() => {
    return PRODUCTS.filter(p => {
      if (cat !== 'all' && p.cat !== cat) return false;
      if (sup !== 'all' && p.supplier !== sup && p.parallel?.supplier !== sup) return false;
      const bs = branchStock(p);
      if (stock === 'low' && bs >= 10) return false;
      if (stock === 'negative' && !branchNeg(p)) return false;
      // בסניף יחיד — לא להציג מוצרים שאין להם מלאי שם (לא פעיל / 0)
      if (activeBranch !== 'both' && bs === 0 && stock === 'all' && !q) return false;
      if (q) {
        const Q = q.toLowerCase();
        const matchMain = p.name.toLowerCase().includes(Q) || p.sku.includes(q);
        const matchPar = p.parallel && p.parallel.sku.includes(q);
        if (!matchMain && !matchPar) return false;
      }
      return true;
    });
  }, [cat, sup, stock, q, activeBranch]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // Negative items count — לפי סניף נבחר
  const negCount = PRODUCTS.filter(branchNeg).length;

  // שווי מלאי (לפי עלות, ללא מע״מ) + ספירת פריטים פעילים פר סניף
  const inv = window.INVENTORY_VALUE_TOTAL || { value: 0, mikado: 0, kohav: 0 };
  const activeMik = PRODUCTS.filter(p => (p.stock?.mikado || 0) > 0).length;
  const activeKoc = PRODUCTS.filter(p => (p.stock?.kohav  || 0) > 0).length;
  const fmt = (v) => `₪${Math.round(v || 0).toLocaleString('he-IL')}`;

  return (
    <div className="page">
      <div className="between">
        <div>
          <div className="crumbs">מלאי · 2 סניפים</div>
          <div className="page-title" style={{ fontSize: 22, marginTop: 4 }}>מלאי מוצרים</div>
          <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
            {filtered.length.toLocaleString('he-IL')} מוצרים תואמי סינון · {negCount} עם מלאי שלילי
            {activeBranch !== 'both' && ` · ${activeBranch === 'mikado' ? 'מיקדו' : 'כוכב הצפון'} בלבד`}
          </div>
        </div>
        <div className="row">
          <ExportBtn onClick={() => exportCsv('מלאי', PRODUCT_CSV_COLS, filtered)} />
          <button className="btn btn-primary" onClick={() => onOpen('add')}>
            <IPlus size={16} /> מוצר חדש
          </button>
        </div>
      </div>

      {/* 💰 שווי מלאי — סכום כספי + פיצול סניפים (לפי עלות, ללא מע״מ) */}
      <Card title="💰 שווי מלאי" sub="לפי עלות · ללא מע״מ">
        <div style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
          {(activeBranch === 'both') && (
            <div style={{ padding: 14, background: 'var(--accent-soft)', borderRadius: 10, border: '1px solid var(--line)' }}>
              <div style={{ fontSize: 12, color: 'var(--ink-3)', marginBottom: 4 }}>סה״כ שני סניפים</div>
              <div style={{ fontSize: 22, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{fmt(inv.value)}</div>
              <div style={{ fontSize: 11, color: 'var(--ink-3)', marginTop: 4 }}>ללא מע״מ · {(activeMik + activeKoc).toLocaleString('he-IL')} פריטים פעילים</div>
            </div>
          )}
          {(activeBranch === 'both' || activeBranch === 'mikado') && (
            <div style={{ padding: 14, background: 'var(--surface-2)', borderRadius: 10, border: '1px solid var(--line)' }}>
              <div style={{ fontSize: 12, color: 'var(--ink-3)', marginBottom: 4 }}>
                <span className="branch-dot" style={{ background: BRANCHES[0].color, display: 'inline-block', width: 8, height: 8, borderRadius: 2, marginInlineEnd: 6 }} />
                מיקדו
              </div>
              <div style={{ fontSize: 20, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{fmt(inv.mikado)}</div>
              <div style={{ fontSize: 11, color: 'var(--ink-3)', marginTop: 4 }}>ללא מע״מ · {activeMik.toLocaleString('he-IL')} פריטים פעילים</div>
            </div>
          )}
          {(activeBranch === 'both' || activeBranch === 'kohav') && (
            <div style={{ padding: 14, background: 'var(--surface-2)', borderRadius: 10, border: '1px solid var(--line)' }}>
              <div style={{ fontSize: 12, color: 'var(--ink-3)', marginBottom: 4 }}>
                <span className="branch-dot" style={{ background: BRANCHES[1].color, display: 'inline-block', width: 8, height: 8, borderRadius: 2, marginInlineEnd: 6 }} />
                כוכב הצפון
              </div>
              <div style={{ fontSize: 20, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{fmt(inv.kohav)}</div>
              <div style={{ fontSize: 11, color: 'var(--ink-3)', marginTop: 4 }}>ללא מע״מ · {activeKoc.toLocaleString('he-IL')} פריטים פעילים</div>
            </div>
          )}
        </div>
      </Card>

      <Card>
        {/* Toolbar */}
        <div style={{
          padding: 14, display: 'flex', gap: 12, alignItems: 'center',
          borderBottom: '1px solid var(--line)', flexWrap: 'wrap'
        }}>
          <div className="search-bar search-with-scan" style={{ maxWidth: 380, margin: 0 }}>
            <ISearch size={15} />
            <input
              value={q}
              onChange={(e) => { setQ(e.target.value); setPage(1); }}
              placeholder="חיפוש לפי שם, ברקוד ראשי או ייבוא מקביל…"
            />
            <button
              className="scan-trigger"
              onClick={onOpenScan}
              title="סריקה במצלמה"
              aria-label="סריקה במצלמה"
            >
              <ICamera size={16} />
            </button>
          </div>

          <div className="chips">
            {CATEGORIES.slice(0, 7).map(c => (
              <button
                key={c.id}
                className={`chip ${cat === c.id ? 'active' : ''}`}
                onClick={() => { setCat(c.id); setPage(1); }}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div style={{ marginInlineStart: 'auto' }} className="row">
            <select
              className="select"
              value={sup}
              onChange={(e) => { setSup(e.target.value); setPage(1); }}
              style={{ width: 140 }}
            >
              <option value="all">כל הספקים</option>
              {SUPPLIERS.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select
              className="select"
              value={stock}
              onChange={(e) => { setStock(e.target.value); setPage(1); }}
              style={{ width: 130 }}
            >
              <option value="all">כל המלאי</option>
              <option value="low">מלאי נמוך</option>
              <option value="negative">מלאי שלילי</option>
            </select>
          </div>
        </div>

        {/* Table / Mobile cards */}
        {isMobile ? (
          <div style={{ padding: '10px 12px' }}>
            <MobileCardList
              items={pageItems}
              keyOf={(p) => p.id}
              onTap={(p) => onOpen('detail', p)}
              empty="לא נמצאו מוצרים. נסה לשנות פילטרים."
              renderCard={(p) => {
                const catLabel = CATEGORIES.find(c => c.id === p.cat)?.label || p.catLabel;
                const supName = SUPPLIERS.find(s => s.id === p.supplier)?.name || p.supplier;
                const totalStock = activeBranch === 'mikado' ? p.stock.mikado
                                 : activeBranch === 'kohav'  ? p.stock.kohav
                                 : p.stock.mikado + p.stock.kohav + (p.parallel ? p.parallel.stock.mikado + p.parallel.stock.kohav : 0);
                const negative = branchNeg(p);
                return (
                  <React.Fragment>
                    <div className="mcard-head">
                      <div style={{ minWidth: 0 }}>
                        <div className="mcard-title">
                          {p.name}
                          {p.isGeneric && <span className="parallel-pill">כללי</span>}
                          {p.parallel && <span className="parallel-pill"><ISplit size={10} /> מקביל</span>}
                          {p.cat === 'beer' && p.units_per_pack > 1 && <span className="parallel-pill">🍺 {p.pack_label}</span>}
                          {negative && <span className="parallel-pill" style={{ background: 'var(--danger)', color: '#fff' }}>שלילי</span>}
                        </div>
                        <div className="mcard-sub">{p.sku} · {supName} · {catLabel}</div>
                      </div>
                      <div style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', textAlign: 'end' }}
                           onClick={p.isGeneric ? undefined : (e) => { e.stopPropagation(); window.openPriceEditor(p); }}>
                        ₪{p.price.toFixed(2)}
                        {!p.isGeneric && p.cost > 0 && p.price > 0 && (
                          <div style={{ fontSize: 10.5, color: p.margin < 0 ? 'var(--danger)' : p.margin < 10 ? 'var(--warn)' : 'var(--ink-3)' }}>{p.margin.toFixed(0)}% ✎</div>
                        )}
                      </div>
                    </div>
                    <div className="mcard-meta">
                      {(activeBranch === 'both' || activeBranch === 'mikado') && (
                        <div className="mcard-meta-item">
                          <div className="mcard-meta-label"><span className="branch-dot" style={{ background: BRANCHES[0].color, display: 'inline-block', width: 7, height: 7, borderRadius: 2, marginInlineEnd: 4 }} />מיקדו</div>
                          <div className="mcard-meta-value"><StockCell value={p.stock.mikado} /></div>
                        </div>
                      )}
                      {(activeBranch === 'both' || activeBranch === 'kohav') && (
                        <div className="mcard-meta-item">
                          <div className="mcard-meta-label"><span className="branch-dot" style={{ background: BRANCHES[1].color, display: 'inline-block', width: 7, height: 7, borderRadius: 2, marginInlineEnd: 4 }} />כוכב</div>
                          <div className="mcard-meta-value"><StockCell value={p.stock.kohav} /></div>
                        </div>
                      )}
                      <div className="mcard-meta-item">
                        <div className="mcard-meta-label">סה״כ</div>
                        <div className="mcard-meta-value">
                          {p.cat === 'beer' && p.units_per_pack > 1 ? `${totalStock * p.units_per_pack} בק׳ (${totalStock} ${p.pack_label})` : totalStock}
                        </div>
                      </div>
                    </div>
                  </React.Fragment>
                );
              }}
            />
          </div>
        ) : (
        <div className="table-wrap">
          <table className="tbl tbl-inventory">
            <thead>
              <tr>
                <th>מוצר</th>
                <th>ברקוד</th>
                <th>קטגוריה</th>
                <th>ספק</th>
                <th style={{ textAlign: 'end' }}>מחיר צרכן<br/><span style={{ fontSize: 10, fontWeight: 400, color: 'var(--ink-3)' }}>כולל מע״מ</span></th>
                {(activeBranch === 'both' || activeBranch === 'mikado') && (
                  <th style={{ textAlign: 'center' }}>
                    <span className="branch-dot" style={{ background: BRANCHES[0].color }} />
                    מיקדו
                  </th>
                )}
                {(activeBranch === 'both' || activeBranch === 'kohav') && (
                  <th style={{ textAlign: 'center' }}>
                    <span className="branch-dot" style={{ background: BRANCHES[1].color }} />
                    כוכב
                  </th>
                )}
                <th style={{ textAlign: 'center' }}>סה״כ</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map(p => {
                const isGen = !!p.isGeneric;
                const catLabel = CATEGORIES.find(c => c.id === p.cat)?.label || p.catLabel;
                const supName = SUPPLIERS.find(s => s.id === p.supplier)?.name || p.supplier;
                const totalStock = activeBranch === 'mikado' ? p.stock.mikado
                                : activeBranch === 'kohav'  ? p.stock.kohav
                                : p.stock.mikado + p.stock.kohav + (p.parallel ? p.parallel.stock.mikado + p.parallel.stock.kohav : 0);
                const negative = branchNeg(p);
                return (
                  <tr key={p.id} onClick={() => onOpen('detail', p)} className={negative ? 'row-neg' : ''}>
                    <td>
                      <div className="row-product">
                        <div className="bottle-thumb">
                          <div className="bottle-thumb-cap" />
                          <div className="bottle-thumb-body" data-cat={p.cat} />
                        </div>
                        <div>
                          <div className="row-product-name">
                            {p.name}
                            {isGen && (
                              <span className="parallel-pill" title="פריט כללי (05) — נוהל בהגדרות">כללי</span>
                            )}
                            {p.parallel && (
                              <span className="parallel-pill" title="ייבוא מקביל">
                                <ISplit size={10} /> מקביל
                              </span>
                            )}
                            {p.cat === 'beer' && p.units_per_pack > 1 && (
                              <span className="parallel-pill" title={`${p.units_per_pack} בקבוקים ליחידה`}>
                                🍺 {p.pack_label}
                              </span>
                            )}
                          </div>
                          <div className="row-product-sku">{catLabel}</div>
                        </div>
                      </div>
                    </td>
                    <td className="mono-tiny">{p.sku}</td>
                    <td><Badge tone="accent">{catLabel}</Badge></td>
                    <td>{supName}</td>
                    <td style={{ textAlign: 'end', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}
                        onClick={isGen ? undefined : (e) => { e.stopPropagation(); window.openPriceEditor(p); }}
                        title={isGen ? undefined : 'לחץ לשינוי מחיר'} className={isGen ? '' : 'price-edit-cell'}>
                      ₪{p.price.toFixed(2)}
                      {!isGen && p.cost > 0 && p.price > 0 && (
                        <div style={{ fontSize: 10.5, fontWeight: 600, color: p.margin < 0 ? 'var(--danger)' : p.margin < 10 ? 'var(--warn)' : 'var(--ink-3)' }}>
                          {p.margin.toFixed(0)}%{Math.abs(p.price - p.cost * 1.18) < 0.05 ? ' · חסר תמחור' : ''}
                        </div>
                      )}
                    </td>
                    {(activeBranch === 'both' || activeBranch === 'mikado') && (
                      <td style={{ textAlign: 'center' }}>
                        <StockCell value={p.stock.mikado} />
                      </td>
                    )}
                    {(activeBranch === 'both' || activeBranch === 'kohav') && (
                      <td style={{ textAlign: 'center' }}>
                        <StockCell value={p.stock.kohav} />
                      </td>
                    )}
                    <td style={{ textAlign: 'center', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                      {p.cat === 'beer' && p.units_per_pack > 1 ? (
                        <span title={`${totalStock} ${p.pack_label}`}>
                          {totalStock * p.units_per_pack}
                          <span style={{ fontSize: 10, fontWeight: 400, color: 'var(--ink-3)', display: 'block' }}>
                            {totalStock} {p.pack_label}
                          </span>
                        </span>
                      ) : totalStock}
                    </td>
                  </tr>
                );
              })}
              {pageItems.length === 0 && (
                <tr>
                  <td colSpan={activeBranch === 'both' ? 9 : 8} style={{ textAlign: 'center', padding: 40, color: 'var(--ink-3)' }}>
                    לא נמצאו מוצרים. נסה לשנות פילטרים.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        )}

        {/* סיכום בירות */}
        {cat === 'beer' && (() => {
          const beerItems = filtered.filter(p => p.cat === 'beer');
          const totalBottles = beerItems.reduce((s, p) => s + branchStock(p) * p.units_per_pack, 0);
          const byPack = {};
          beerItems.forEach(p => {
            if (p.units_per_pack > 1) {
              const lbl = p.pack_label;
              if (!byPack[lbl]) byPack[lbl] = 0;
              byPack[lbl] += branchStock(p);
            }
          });
          const packSummary = Object.entries(byPack).map(([lbl, cnt]) => `${cnt} ${lbl}`).join(' · ');
          return (
            <div style={{ padding: '10px 18px', borderTop: '1px solid var(--line)', fontSize: 12,
                          background: 'var(--surface-2)', display: 'flex', gap: 16, alignItems: 'center' }}>
              <span style={{ fontWeight: 700 }}>🍺 סה״כ: {totalBottles} בקבוקים</span>
              {packSummary && <span style={{ color: 'var(--ink-3)' }}>{packSummary}</span>}
            </div>
          );
        })()}

        {/* Pagination */}
        <div style={{
          padding: '12px 18px', borderTop: '1px solid var(--line)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          fontSize: 12, color: 'var(--ink-3)'
        }}>
          <span>
            מוצג {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filtered.length)} מתוך {filtered.length}
          </span>
          <div className="row">
            <button className="btn btn-sm btn-ghost"
                    disabled={page === 1}
                    onClick={() => setPage(p => Math.max(1, p - 1))}>
              <IChevronRight size={14} />
            </button>
            <span style={{ padding: '0 8px', fontVariantNumeric: 'tabular-nums' }}>
              {page} / {totalPages}
            </span>
            <button className="btn btn-sm btn-ghost"
                    disabled={page === totalPages}
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}>
              <IChevronLeft size={14} />
            </button>
          </div>
        </div>
      </Card>
    </div>
  );
};

const StockCell = ({ value }) => {
  let tone = 'ok';
  if (value < 0) tone = 'danger';
  else if (value === 0) tone = 'warn';
  else if (value < 4) tone = 'warn';
  return (
    <span className={`stock-pill stock-${tone}`}>
      {value}
    </span>
  );
};

Object.assign(window, { Inventory });
