// === TableFit — התאמת כל טבלה בעמוד לרוחב המסך + כותרת דביקה ===
// רץ אוטומטית על כל <table> (בלי שינוי במסכים). לכל טבלה נבחר מצב (data-fit):
//   ""        — נכנסת כמו שהיא.
//   "compact" — ריפוד/גופן מצומצמים, טקסט נשבר לשורות. במחשב: כשהרגילה רחבה מדי; במובייל: תמיד (מינימום).
//   "stack"   — (מובייל בלבד) כל שורה = כרטיס: עמודה ראשונה = כותרת, השאר "תווית: ערך".
//               נבחר כשגם הקומפקטית רחבה מדי, או כשיש יותר מ-STACK_COLS עמודות.
//   "scroll"  — (מחשב בלבד, מוצא אחרון) גלילה בתוך מסגרת בגובה המסך — הכותרת נשארת.
// כותרת דביקה: thead נדבק מתחת לכותרת האפליקציה (--sticky-top, נמדד חי).
// כדי שזה יעבוד, אבות שחוסמים sticky (overflow auto/hidden שלא גוללים אנכית) הופכים ל-overflow:clip.
// טבלה בתוך מכל גלילה אנכית אמיתי (מודל, רשימה עם max-height) — נדבקת לראש המכל (data-sticky="local").
// ביטול לטבלה ספציפית: <table data-nofit>.
(function () {
  'use strict';
  var MOBILE_MAX = 820;     // תואם ל-@media במובייל
  var STACK_COLS = 6;       // במובייל: יותר עמודות מזה → כרטיסים גם אם "נכנס"
  var root = document.documentElement;

  function isMobile() { return window.innerWidth <= MOBILE_MAX; }

  // ── גובה הכותרת הדביקה של האפליקציה ──
  function measureHeader() {
    var bottom = 0;
    var els = document.querySelectorAll('.topbar-v2, .topstats, .nav-strip');
    for (var i = 0; i < els.length; i++) {
      var el = els[i], cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.position !== 'sticky') continue;
      bottom = Math.max(bottom, (parseFloat(cs.top) || 0) + el.offsetHeight);
    }
    var v = bottom + 'px';
    if (root.style.getPropertyValue('--sticky-top') !== v) root.style.setProperty('--sticky-top', v);
  }

  // ── תוויות עמודות מה-thead (כולל rowspan/colspan) ──
  function headerLabels(table) {
    var thead = table.tHead;
    if (!thead || !thead.rows.length) return null;
    var grid = [];
    for (var r = 0; r < thead.rows.length; r++) {
      grid[r] = grid[r] || [];
      var c = 0, cells = thead.rows[r].cells;
      for (var k = 0; k < cells.length; k++) {
        while (grid[r][c] !== undefined) c++;
        var th = cells[k], txt = (th.textContent || '').replace(/\s+/g, ' ').trim();
        var rs = th.rowSpan || 1, csn = th.colSpan || 1;
        for (var dr = 0; dr < rs; dr++) {
          grid[r + dr] = grid[r + dr] || [];
          for (var dc = 0; dc < csn; dc++) grid[r + dr][c + dc] = txt;
        }
        c += csn;
      }
    }
    var n = 0;
    grid.forEach(function (row) { n = Math.max(n, row.length); });
    var labels = [];
    for (var col = 0; col < n; col++) {
      var parts = [];
      grid.forEach(function (row) { var t = row[col]; if (t && parts.indexOf(t) < 0) parts.push(t); });
      labels.push(parts.join(' · '));
    }
    return labels;
  }

  function setAttr(el, name, val) {
    if (val == null) { if (el.hasAttribute(name)) el.removeAttribute(name); }
    else if (el.getAttribute(name) !== val) el.setAttribute(name, val);
  }

  // ── עמודת-הכותרת לכרטיס: הראשונה שיש בה טקסט (לא רק מספר/סימון) ──
  function titleColumn(table, labels) {
    var body = table.tBodies[0];
    if (!body) return 0;
    var n = labels.length;
    for (var col = 0; col < Math.min(n, 3); col++) {
      var lab = labels[col] || '';
      if (lab === '#' || lab === '' ) continue;
      var hasWord = false, rows = Math.min(body.rows.length, 5);
      for (var r = 0; r < rows; r++) {
        var cell = cellAt(body.rows[r], col);
        if (cell && /[A-Za-z֐-׿]{2,}/.test(cell.textContent || '')) { hasWord = true; break; }
      }
      if (hasWord) return col;
    }
    return 0;
  }
  function cellAt(tr, col) {
    var c = 0;
    for (var i = 0; i < tr.cells.length; i++) {
      var td = tr.cells[i];
      if (c === col) return td;
      c += td.colSpan || 1;
      if (c > col) return null;
    }
    return null;
  }

  function applyLabels(table, labels, titleCol) {
    var sections = [];
    for (var b = 0; b < table.tBodies.length; b++) sections.push(table.tBodies[b]);
    if (table.tFoot) sections.push(table.tFoot);
    sections.forEach(function (sec) {
      for (var r = 0; r < sec.rows.length; r++) {
        var tr = sec.rows[r], c = 0;
        var single = tr.cells.length === 1;
        for (var i = 0; i < tr.cells.length; i++) {
          var td = tr.cells[i], span = td.colSpan || 1;
          if (span > 1 || single) {
            setAttr(td, 'data-label', null); setAttr(td, 'data-wide', '1'); setAttr(td, 'data-title', null);
          } else {
            setAttr(td, 'data-wide', null);
            setAttr(td, 'data-empty', (!td.children.length && !(td.textContent || '').trim()) ? '1' : null);
            setAttr(td, 'data-label', labels[c] || '');
            setAttr(td, 'data-title', c === titleCol ? '1' : null);
          }
          c += span;
        }
      }
    });
  }

  // ── האם הטבלה רחבה מהמכל שלה ──
  function overflows(table) {
    var p = table.parentElement;
    return p && table.offsetWidth > p.clientWidth + 1;
  }

  // ── אבות שחוסמים sticky ──
  var BOUNDARY = '.main-v2, .main, body';
  function isRealScroller(el, cs) {
    if (cs.overflowY !== 'auto' && cs.overflowY !== 'scroll') return false;
    if (el.matches('.modal-body, .modal, .cart-sheet')) return true;
    if (cs.maxHeight !== 'none') return true;
    if (el.style.height) return true;
    return el.scrollHeight > el.clientHeight + 1;
  }
  // מחזיר 'local' אם יש מכל גלילה אנכי, אחרת 'page'. מנקה חוסמים בדרך.
  function fixAncestors(table, keepScrollEl) {
    var el = table.parentElement;
    while (el && !el.matches(BOUNDARY)) {
      var cs = getComputedStyle(el);
      if (el === keepScrollEl) return 'local';
      if (isRealScroller(el, cs)) return 'local';
      var blocks = (cs.overflowX !== 'visible' && cs.overflowX !== 'clip') ||
                   (cs.overflowY !== 'visible' && cs.overflowY !== 'clip');
      if (blocks) {
        // clip רק אם אין גלישה אופקית אמיתית (אחרת היינו חותכים תוכן)
        if (el.scrollWidth <= el.clientWidth + 1) {
          if (!el.hasAttribute('data-tfit-orig')) el.setAttribute('data-tfit-orig', el.style.overflow || '');
          el.style.overflow = 'clip';
        } else {
          return 'local';   // לא ניתן לנקות — נדבק לפחות בתוך המכל
        }
      }
      el = el.parentElement;
    }
    return 'page';
  }

  function fitTable(table) {
    if (table.hasAttribute('data-nofit')) return;
    if (!table.getClientRects().length) return;   // מוסתרת
    var labels = headerLabels(table);
    var nCols = labels ? labels.length : 0;
    if (labels) applyLabels(table, labels, titleColumn(table, labels));

    var wrap = table.parentElement;
    var mobile = isMobile();
    // דילוג על מדידה כשדבר לא השתנה (מונע קפיצות-גלילה ועבודה מיותרת בכל עדכון חי)
    var rowsN = 0;
    for (var b = 0; b < table.tBodies.length; b++) rowsN += table.tBodies[b].rows.length;
    var sig = [wrap ? wrap.clientWidth : 0, nCols, rowsN, mobile ? 1 : 0].join('|');
    if (table.getAttribute('data-tfit-sig') === sig && table.hasAttribute('data-sticky')) {
      return;
    }
    table.setAttribute('data-tfit-sig', sig);
    if (wrap && wrap.hasAttribute('data-tfit-scroll')) wrap.removeAttribute('data-tfit-scroll');

    // מדידה: רגיל → קומפקטי → (מובייל: כרטיסים | מחשב: גלילה פנימית)
    var mode = '';
    if (mobile && labels && nCols > STACK_COLS) mode = 'stack';
    else setAttr(table, 'data-fit', null);
    if (mode) { /* הוחלט בלי מדידה */ }
    else if (mobile) {
      // במובייל תמיד לפחות קומפקטי (ריפוד 18px לכל תא גוזל את רוחב המסך)
      setAttr(table, 'data-fit', 'compact');
      mode = (overflows(table) && labels) ? 'stack' : 'compact';
    }
    else if (overflows(table)) {
      setAttr(table, 'data-fit', 'compact');
      if (overflows(table)) mode = (mobile && labels) ? 'stack' : 'scroll';
      else mode = 'compact';
    }
    setAttr(table, 'data-fit', mode || null);

    var keep = null;
    if (mode === 'scroll' && wrap) { wrap.setAttribute('data-tfit-scroll', ''); keep = wrap; }
    var where = (mode === 'stack') ? 'page' : fixAncestors(table, keep);
    setAttr(table, 'data-sticky', where);

    // thead רב-שורתי: כל שורה נדבקת מתחת לקודמת
    var th = table.tHead;
    if (th && th.rows.length > 1 && mode !== 'stack') {
      var off = 0;
      for (var r = 0; r < th.rows.length; r++) {
        var row = th.rows[r], v = off + 'px';
        for (var k = 0; k < row.cells.length; k++) {
          if (row.cells[k].style.getPropertyValue('--th-off') !== v) row.cells[k].style.setProperty('--th-off', v);
        }
        off += row.offsetHeight;
      }
    }
  }

  var busy = false;
  function run() {
    busy = true;
    try {
      measureHeader();
      var sy = window.scrollY;
      var tables = document.querySelectorAll('#root table');
      for (var i = 0; i < tables.length; i++) {
        try { fitTable(tables[i]); } catch (e) { /* טבלה אחת לא תפיל את השאר */ }
      }
      if (Math.abs(window.scrollY - sy) > 1) window.scrollTo(0, sy);   // מדידה זמנית לא תזיז את הגלילה
    } finally {
      // שינויי-תכונות שלנו לא אמורים להפעיל ריצה חוזרת
      setTimeout(function () { busy = false; }, 0);
    }
  }

  var timer = null;
  function schedule(delay) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(function () { timer = null; requestAnimationFrame(run); }, delay == null ? 80 : delay);
  }

  function start() {
    var rootEl = document.getElementById('root');
    if (!rootEl) return;
    new MutationObserver(function () { if (!busy) schedule(); })
      .observe(rootEl, { childList: true, subtree: true, characterData: true });
    window.addEventListener('resize', function () { schedule(120); });
    window.addEventListener('orientationchange', function () { schedule(200); });
    schedule(0);
  }
  window.TableFit = { run: run, schedule: schedule };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
