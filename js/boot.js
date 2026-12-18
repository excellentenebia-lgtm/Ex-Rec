// Page routing, separate admin area, and cross-tab sync
const USER_PAGES = ['dashboard','products','inventory','debts','records','analytics','subscription','contact','settings'];
const OPEN_WHEN_LOCKED = ['subscription','contact','settings'];
const RENDER = { products:'renderProductsPage', inventory:'renderInventoryPage', debts:'renderDebtsPage', records:'renderRecordsPage', analytics:'renderAnalyticsPage' };
const go = p => { location.href = USER_PAGES.includes(p) ? 'app.html#' + p : p + '.html'; };
const locked = u => u.subscriptionStatus !== 'active' || new Date(u.subscriptionExpiry) <= new Date();
const clean = (k, v) => typeof v === 'string' && k !== 'fileData' && k !== 'pass' ? v.replace(/[<>"`]/g, '') : v;
db = JSON.parse(JSON.stringify(db), clean);

// Strip characters that could inject code into the admin screen
document.addEventListener('input', e => {
  const t = e.target;
  if ((t.tagName === 'INPUT' && t.type === 'text') || t.tagName === 'TEXTAREA') t.value = t.value.replace(/[<>"`]/g, '');
}, true);

// Keep a toast visible across a page change
const baseToast = showToast;
showToast = function (title, message, type) {
  baseToast(title, message, type);
  sessionStorage.setItem('exrec_toast', JSON.stringify({ title, message, type, at: Date.now() }));
};

function navigateTo(page) {
  toggleMenuDrawer(false);
  if (page === 'admin') return go('admin');
  const u = getCurrentUser();
  if (!u) return go('index');
  if (isAdminSession && page === 'subscription') return;
  if (!isAdminSession && locked(u) && !OPEN_WHEN_LOCKED.includes(page)) {
    showToast('Workspace Locked', 'Your payment must be approved by Admin first.', 'warning');
    page = 'subscription';
  }
  if (!USER_PAGES.includes(PAGE)) return go(page);
  showView(page);
}

function showView(page) {
  PAGE = page;
  history.replaceState(null, '', '#' + page);
  document.querySelectorAll('.view-section').forEach(s => s.classList.toggle('active', s.id === 'view-' + page));
  document.querySelectorAll('.nav-item').forEach(i => {
    const on = i.dataset.nav === page;
    i.classList.toggle('bg-burgundy-800', on);
    i.classList.toggle('text-white', on);
    if (isAdminSession && i.dataset.nav === 'subscription') i.classList.add('hidden');
  });
  updateSubscriptionUI();
  if (RENDER[page]) window[RENDER[page]]();
  if (page === 'analytics') loadLib(LIBS.chart).then(renderAnalyticsPage);
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', () => {
  const page = location.hash.slice(1);
  if (USER_PAGES.includes(PAGE) && USER_PAGES.includes(page)) navigateTo(page);
});

// Heavy libraries download only when they are needed
const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/';
const LIBS = {
  chart: [CDN + 'Chart.js/4.4.1/chart.umd.min.js'],
  pdf: [CDN + 'jspdf/2.5.1/jspdf.umd.min.js', CDN + 'jspdf-autotable/3.5.31/jspdf.plugin.autotable.min.js'],
  three: [CDN + 'three.js/r128/three.min.js']
};
const loaded = {};
const loadOne = src => loaded[src] || (loaded[src] = new Promise((ok, fail) => {
  const el = document.createElement('script');
  el.src = src; el.onload = ok;
  el.onerror = () => { delete loaded[src]; el.remove(); fail(); };
  document.head.appendChild(el);
}));
const loadLib = list => list.reduce((p, src) => p.then(() => loadOne(src)), Promise.resolve())
  .catch(() => { showToast('No Connection', 'Check your internet and try again.', 'warning'); throw new Error('offline'); });
if (typeof downloadDailyPDF === 'function') {
  const basePDF = downloadDailyPDF;
  downloadDailyPDF = (...a) => loadLib(LIBS.pdf).then(() => basePDF(...a));
}

const baseSubUI = updateSubscriptionUI;
updateSubscriptionUI = function () {
  if (PAGE === 'admin') return;
  if (isAdminSession) {
    $id('header-sub-badge').classList.add('hidden');
    $id('expired-lock-overlay').classList.add('hidden');
    return;
  }
  baseSubUI();
  if (OPEN_WHEN_LOCKED.includes(PAGE)) $id('expired-lock-overlay').classList.add('hidden');
};

const baseLaunch = launchAppForUser;
launchAppForUser = function () {
  const u = getCurrentUser();
  if (!u) return go('index');
  const isLocked = !isAdminSession && locked(u);
  if (!USER_PAGES.includes(PAGE)) return go(isLocked ? 'subscription' : 'dashboard');
  if (isLocked && !OPEN_WHEN_LOCKED.includes(PAGE)) PAGE = 'subscription';
  if (isAdminSession && PAGE === 'subscription') PAGE = 'dashboard';
  const nav = navigateTo;
  navigateTo = () => {};
  baseLaunch();
  navigateTo = nav;
  showView(PAGE);
};

function logoutUser() {
  if (!isAdminSession) { db.currentUserId = null; saveDB(); }
  sessionStorage.removeItem('exrec_admin');
  go('index');
}

const baseReceipt = submitPaymentReceipt;
submitPaymentReceipt = function (e) {
  e.preventDefault();
  const f = $id('receipt-file-input').files?.[0];
  if (f && f.size > 1.5 * 1024 * 1024) return showToast('File Too Large', 'Upload a receipt under 1.5 MB (a screenshot works well).', 'warning');
  baseReceipt(e);
};

if (PAGE === 'admin') {
  const askLogin = openAdminLoginModal;
  const baseClose = closeModal;
  const baseRender = renderAdminDashboard;
  renderAdminDashboard = () => { if (isAdminSession) baseRender(); };
  closeModal = () => { baseClose(); if (!isAdminSession) go('index'); };
  handleAdminLogin = function (e) {
    e.preventDefault();
    const id = $id('admin-login-id').value.trim().toLowerCase();
    const pass = $id('admin-login-pass').value.trim();
    if (!['admin@exrec.ng', 'admin'].includes(id) || !['7025278855', 'admin123'].includes(pass))
      return showToast('Access Denied', 'Invalid Admin ID or Password.', 'danger');
    sessionStorage.setItem('exrec_admin', '1');
    isAdminSession = true;
    closeModal();
    showAdmin();
  };
  var showAdmin = () => { $id('admin-root').classList.remove('hidden'); renderAdminDashboard(); };
  const baseDelete = adminDeleteUser;
  adminDeleteUser = id => { if (confirm('Delete this account permanently?')) baseDelete(id); };
  var startAdmin = () => isAdminSession ? showAdmin() : askLogin();
} else {
  openAdminLoginModal = () => go('admin');
}

// Another tab saved (for example, Admin approved a payment): reload the data
window.addEventListener('storage', e => {
  if (e.key !== DB_KEY || !e.newValue) return;
  db = JSON.parse(e.newValue, clean);
  if (PAGE === 'admin') return renderAdminDashboard();
  if (USER_PAGES.includes(PAGE) && getCurrentUser()) {
    updateSubscriptionUI();
    refreshAllViews();
    if (RENDER[PAGE]) window[RENDER[PAGE]]();
  }
});

window.addEventListener('DOMContentLoaded', () => {
  // Decorative background: large screens only, after everything else has loaded
  window.addEventListener('load', () => {
    if (innerWidth > 900) setTimeout(() => loadLib(LIBS.three).then(initThreeBackground), 1200);
  });
  if (db.darkMode) {
    document.documentElement.classList.add('dark');
    $id('dark-mode-toggle-btn').innerText = 'Switch to Light Mode';
  }
  const t = JSON.parse(sessionStorage.getItem('exrec_toast') || 'null');
  if (t && Date.now() - t.at < 2500) baseToast(t.title, t.message, t.type);

  if (PAGE === 'admin') return startAdmin();
  if (PAGE === 'index') {
    sessionStorage.removeItem('exrec_admin');
    isAdminSession = false;
    if (getCurrentUser()) launchAppForUser();
  } else launchAppForUser();
});
