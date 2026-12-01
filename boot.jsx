// === Bootstrap: התחברות → טעינת נתונים → רינדור ===
// עמיד לסדר-טעינה: ממתין שכל סקריפט (sb / Login / loadAllData / App) ייטען,
// כדי שלא ייכשל ברשת איטית (טלפון/מנהרה) שבה הקבצים מגיעים בקצב שונה.

async function waitFor(name, ms = 20000) {
  const t0 = Date.now();
  while (typeof window[name] === 'undefined') {
    if (Date.now() - t0 > ms) throw new Error('טעינה איטית — רענן את הדף (' + name + ')');
    await new Promise((r) => setTimeout(r, 150));
  }
  return window[name];
}

// ─── גרסה חדשה? GitHub Pages שומר index.html בקאש עד 10 דק' (ואפליקציית מסך-הבית יותר).
// בודקים version.json בלי קאש; אם שונה מ-APP_VERSION — מרעננים את index.html בקאש וטוענים מחדש.
// פעם אחת לכל גרסה (sessionStorage) כדי שלא ייווצר לולאת רענון.
async function checkNewVersion() {
  try {
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), 2500);
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store', signal: ctl.signal });
    clearTimeout(to);
    if (!r.ok) return false;
    const remote = (await r.json()).v;
    if (!remote || remote === window.APP_VERSION) return false;
    const flag = 'vt-upd-' + remote;
    if (sessionStorage.getItem(flag)) return false;
    sessionStorage.setItem(flag, '1');
    await fetch('index.html', { cache: 'reload' }).catch(() => {});
    await fetch('./', { cache: 'reload' }).catch(() => {});
    location.reload();
    return true;
  } catch (e) { return false; }
}
// חזרה לאפליקציה שהייתה פתוחה ברקע (טלפון) — בדיקה שוב, רק אם לא מקלידים כרגע
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const a = document.activeElement;
  if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
  checkNewVersion();
});

async function start() {
  if (await checkNewVersion()) return;
  const root = ReactDOM.createRoot(document.getElementById('root'));
  try {
    await waitFor('sb');
    const { data: { session } } = await window.sb.auth.getSession();

    if (!session) {
      const Login = await waitFor('Login');
      root.render(React.createElement(Login, { onLogin: start }));
      return;
    }

    root.render(React.createElement('div',
      { style: { padding: 40, textAlign: 'center', color: '#888', fontSize: 15 } },
      'טוען נתונים…'));

    await waitFor('loadAllData');
    await window.loadAllData();

    const App = await waitFor('App');
    root.render(React.createElement(App));

    // ─── בכניסה לאפליקציה: לבקש דוח טרי מהמחשב ───
    // ההורדה תרוץ ברקע (30-60 שניות). כשתסתיים — realtime יעדכן את התצוגה אוטומטית.
    setTimeout(() => {
      if (window.requestFreshSync) window.requestFreshSync('app-open');
    }, 1500);
  } catch (e) {
    root.render(React.createElement('div',
      { style: { padding: 40, color: '#c0392b', fontSize: 15, lineHeight: 1.6 } },
      'שגיאה: ' + (e && e.message || e)));
  }
}

start();
