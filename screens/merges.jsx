// === 🔗 איחוד מוצרים — "אותו מוצר, ברקוד אחר" (01/12/2026) ===
// מקור: settings['merge_candidates'] (merge_candidates.py במחזור). אישור/דחייה → settings['merge_decisions']
// → merge_candidates.py --apply במחזור הבא → product_merges.json → המלאי מתאחד לראשי (עם מכפיל לאריזות).
// ברקוד קטוע מאושר אוטומטית בצינור; כל השאר מחכה כאן. "בטל" על מיזוג = מסיר אותו מהפנקס במחזור הבא.

const MC_KIND = { duplicate: 'כפילות ברקוד', vintage: 'בציר אחר', pack: 'אריזה', parallel: 'ייבוא מקביל', variant: 'גרסה' };
const MC_CONF = {
  auto: ['ok', 'ודאי'], high: ['ok', 'סביר מאוד'], pending: ['accent', 'הוצע בעבר'],
  medium: ['warn', 'לבדוק'], low: ['default', 'ספק — מחיר שונה'],
};
const mcNum = (v) => (v == null ? '—' : (Math.round(v * 10) / 10).toLocaleString('he-IL'));

async function mcSaveDecision(key, rec) {
  const sb = window.sb;
  const { data, error: e1 } = await sb.from('settings').select('value').eq('key', 'merge_decisions').maybeSingle();
  if (e1) throw e1;
  let v = data && data.value;
  try { if (typeof v === 'string') v = JSON.parse(v); } catch { v = null; }
  if (!v || typeof v !== 'object') v = {};
  v.items = v.items || {};
  v.items[key] = { ...rec, at: new Date().toISOString() };
  v.updated = new Date().toISOString();
  const { error } = await sb.from('settings').upsert({ key: 'merge_decisions', value: v }, { onConflict: 'key' });
  if (error) throw error;
  window.MERGE_DECISIONS = v;
}

const mcOpenCount = () => {
  const C = window.MERGE_CANDIDATES;
  const D = (window.MERGE_DECISIONS && window.MERGE_DECISIONS.items) || {};
  if (!C || !Array.isArray(C.candidates)) return 0;
  return C.candidates.filter((c) => !D[c.key] && c.conf !== 'low').length;
};
window.mcOpenCount = mcOpenCount;

const McItemRow = ({ it, role, mult }) => {
  const mk = it.mk, kh = it.kh;
  const tone = (x) => (x == null ? 'warn' : x < 0 ? 'danger' : x === 0 ? 'warn' : 'ok');
  return (
    <div className="row" style={{ justifyContent: 'space-between', gap: 8, padding: '6px 10px', borderRadius: 8,
                                   background: role === 'primary' ? 'var(--accent-soft)' : 'var(--surface)', flexWrap: 'wrap' }}>
      <div style={{ minWidth: 0, flex: '1 1 220px' }}>
        <div style={{ fontWeight: 600, fontSize: 13 }}>
          {role === 'primary' ? '★ ' : ''}{it.name}
          {mult > 1 && <span className="badge accent" style={{ marginInlineStart: 6 }}>×{mult}</span>}
        </div>
        <div className="muted" style={{ fontSize: 11 }}>
          {it.bc}{it.supplier ? ` · ${it.supplier}` : ''}{it.price ? ` · ₪${mcNum(it.price)}` : ''}
          {!it.in_app ? ' · רק בקופה' : ''}
        </div>
      </div>
      <div style={{ textAlign: 'end', fontSize: 12 }}>
        <span className={`stock-pill stock-${tone(mk)}`}>מ׳ {mcNum(mk)}</span>{' '}
        <span className={`stock-pill stock-${tone(kh)}`}>כ׳ {mcNum(kh)}</span>
        <div className="muted" style={{ fontSize: 10.5, marginTop: 2 }}>מאז הספירה: נמכר {mcNum(it.sold)} · נקנה {mcNum(it.bought)}</div>
      </div>
    </div>
  );
};

const McCard = ({ c, decided, onDecide }) => {
  const m0 = c.members[0] || {};
  const [kind, setKind] = useState(c.kind);
  const [mult, setMult] = useState(m0.mult || 1);
  const [busy, setBusy] = useState(false);
  const p = c.primary;
  const mm = kind === 'pack' ? mult : 1;
  const comb = (b) => (p[b] || 0) + c.members.reduce((s, m) => s + (m[b] || 0) * (c.members.length === 1 ? mm : (m.mult || 1)), 0);
  const [tone, label] = MC_CONF[c.conf] || ['default', c.conf];
  const go = async (action) => {
    setBusy(true);
    try {
      await onDecide(c, action, { kind, mult: mm });
    } finally { setBusy(false); }
  };
  return (
    <div className="card" style={{ background: 'var(--surface-2, var(--surface))' }}>
      <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <Badge tone="accent">{MC_KIND[kind] || kind}</Badge>
            <Badge tone={tone}>{label}</Badge>
            {c.fix_neg > 0 && <Badge tone="ok">מסדר {mcNum(c.fix_neg)} יח׳ שליליות</Badge>}
          </div>
          {decided && (
            <span className="muted" style={{ fontSize: 12 }}>
              {decided === 'approve' ? '✓ אושר — יאוחד במחזור הבא' : '✗ נדחה'}
            </span>
          )}
        </div>
        <McItemRow it={p} role="primary" />
        {c.members.map((m) => <McItemRow key={m.bc} it={m} mult={kind === 'pack' ? (c.members.length === 1 ? mm : m.mult) : 1} />)}
        {c.reasons && c.reasons.length > 0 && (
          <div className="muted" style={{ fontSize: 12, lineHeight: 1.5 }}>{c.reasons.join(' · ')}</div>
        )}
        {!decided && (
          <>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className="muted" style={{ fontSize: 12 }}>סוג:</span>
              {['duplicate', 'vintage', 'pack', 'parallel'].map((k) => (
                <button key={k} className={`chip ${kind === k ? 'active' : ''}`} onClick={() => setKind(k)}>{MC_KIND[k]}</button>
              ))}
            </div>
            {kind === 'pack' && c.members.length === 1 && (
              <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <span className="muted" style={{ fontSize: 12 }}>כמה בודדים ב„{m0.name}”:</span>
                {[2, 4, 6, 12, 24].map((x) => (
                  <button key={x} className={`chip ${mult === x ? 'active' : ''}`} onClick={() => setMult(x)}>×{x}</button>
                ))}
              </div>
            )}
            <div className="muted" style={{ fontSize: 12 }}>
              אחרי איחוד: מיקדו <b>{mcNum(comb('mk'))}</b> · כוכב <b>{mcNum(comb('kh'))}</b>
              {kind === 'pack' ? ' (בודדים)' : ''}
            </div>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => go('approve')}>
                <ICheck size={13} /> אותו מוצר — אחד
              </button>
              <button className="btn btn-sm" disabled={busy} onClick={() => go('reject')}>
                <IClose size={13} /> לא אותו מוצר
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

const Merges = ({ onOpen }) => {
  useLiveData();
  const [tab, setTab] = useState('open');
  const [kindF, setKindF] = useState('all');
  const [local, setLocal] = useState({});   // החלטות שנשמרו במסך הזה (לפני רענון)
  const C = window.MERGE_CANDIDATES || { candidates: [], auto: [], approved: [] };
  const D = Object.assign({}, (window.MERGE_DECISIONS && window.MERGE_DECISIONS.items) || {}, local);
  const cands = C.candidates || [];
  const open = cands.filter((c) => !D[c.key]);
  const waiting = cands.filter((c) => D[c.key]);
  const done = [...(C.auto || []).map((e) => ({ ...e, src: 'auto' })), ...(C.approved || []).map((e) => ({ ...e, src: e.source === 'review' ? 'review' : 'app' }))]
    .filter((e) => e.key && !(D[e.key] && D[e.key].action === 'reject'))
    .sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
  const shown = (tab === 'open' ? open : waiting).filter((c) => kindF === 'all' || c.kind === kindF);
  const kinds = ['all', 'duplicate', 'vintage', 'pack', 'parallel'];

  const decide = async (c, action, { kind, mult }) => {
    const rec = { action, primary: c.primary.bc, name: c.primary.name, kind,
                  members: c.members.map((m) => ({ bc: m.bc, mult: c.members.length === 1 ? mult : (m.mult || 1) })) };
    try {
      await mcSaveDecision(c.key, rec);
      setLocal((s) => ({ ...s, [c.key]: rec }));
      (window.toast?.success || alert)(action === 'approve' ? '✓ אושר — המלאי יתאחד במחזור הבא' : 'נדחה — לא יוצע שוב');
    } catch (e) {
      (window.toast?.error || alert)('שמירה נכשלה: ' + (e.message || e));
    }
  };
  const undo = async (e) => {
    if (!window.confirm(`לבטל את האיחוד של „${e.name}”?\nהברקודים יחזרו להיות מוצרים נפרדים במחזור הבא.`)) return;
    const rec = { action: 'reject', primary: e.primary, name: e.name, kind: e.kind,
                  members: (e.merged || []).map((b) => ({ bc: b, mult: (e.multipliers || {})[b] || 1 })) };
    try {
      await mcSaveDecision(e.key, rec);
      setLocal((s) => ({ ...s, [e.key]: rec }));
      (window.toast?.success || alert)('האיחוד יבוטל במחזור הבא');
    } catch (err) {
      (window.toast?.error || alert)('שמירה נכשלה: ' + (err.message || err));
    }
  };

  const tabs = [
    { id: 'open', label: `🔗 לאישור (${open.length})` },
    { id: 'waiting', label: `⏳ ממתין למחזור (${waiting.length})` },
    { id: 'done', label: `✓ אוחדו (${done.length})` },
  ];

  return (
    <div className="page">
      <div>
        <div className="crumbs">מלאי · איחוד מוצרים</div>
        <div className="page-title" style={{ fontSize: 22, marginTop: 4 }}>איחוד מוצרים</div>
        <div className="muted" style={{ fontSize: 13, marginTop: 4, lineHeight: 1.6 }}>
          אותו בקבוק תחת שני ברקודים יוצר מלאי שלילי באחד ו"תקוע" בשני. אישור כאן מאחד את המלאי לכרטיס אחד
          (אריזות — לפי מכפיל בבודדים). ברקוד קטוע מאוחד אוטומטית.
          {C.updated && <> · נסרק {C.updated}</>}
        </div>
      </div>

      <div className="chips" style={{ margin: '12px 0', flexWrap: 'wrap' }}>
        {tabs.map((t) => <button key={t.id} className={`chip ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>{t.label}</button>)}
      </div>

      {tab !== 'done' && (
        <>
          <div className="chips" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
            {kinds.map((k) => {
              const n = (tab === 'open' ? open : waiting).filter((c) => k === 'all' || c.kind === k).length;
              return <button key={k} className={`chip ${kindF === k ? 'active' : ''}`} onClick={() => setKindF(k)}>
                {k === 'all' ? 'הכל' : MC_KIND[k]} ({n})</button>;
            })}
          </div>
          {!window.MERGE_CANDIDATES && (
            <div className="muted" style={{ padding: 24, textAlign: 'center' }}>עדיין אין סריקה — תופיע אחרי המחזור הבא.</div>
          )}
          {window.MERGE_CANDIDATES && shown.length === 0 && (
            <div className="muted" style={{ padding: 24, textAlign: 'center' }}>
              {tab === 'open' ? 'אין מועמדים פתוחים 🎉' : 'אין החלטות שממתינות למחזור'}
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {shown.map((c) => <McCard key={c.key} c={c} decided={D[c.key] && D[c.key].action} onDecide={decide} />)}
          </div>
        </>
      )}

      {tab === 'done' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {done.length === 0 && <div className="muted" style={{ padding: 24, textAlign: 'center' }}>עדיין לא אוחדו מוצרים מהמסך הזה</div>}
          {done.map((e) => (
            <div key={e.key} className="card">
              <div className="row" style={{ padding: 12, justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600 }}>{e.name || e.primary}</div>
                  <div className="muted" style={{ fontSize: 11.5 }}>
                    {MC_KIND[e.kind] || e.kind} · ראשי {e.primary} ← {(e.merged || []).map((b) => {
                      const m = (e.multipliers || {})[b];
                      return m && m !== 1 ? `${b} ×${m}` : b;
                    }).join(', ')}
                    {' · '}{e.src === 'auto' ? 'אוטומטי' : e.src === 'review' ? 'סקירה ידנית' : 'אושר באפליקציה'}{e.at ? ` · ${e.at}` : ''}
                  </div>
                </div>
                <button className="btn btn-sm" onClick={() => undo(e)}>בטל</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
