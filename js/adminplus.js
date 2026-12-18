(() => {
if (document.body.dataset.page !== 'admin') return;
const q = s => document.querySelector(s);
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAY = 864e5, MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const payTime = r => r.approvedAt || +String(r.id).split('_')[1] || 0;
const short = n => n >= 1e6 ? '₦' + +(n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? '₦' + +(n / 1e3).toFixed(1) + 'k' : '₦' + n;

// ---------- Same image uploaded twice ----------
const hashes = new Map();
const hash = (key, s) => {
  if (!s) return '';
  const h = hashes.get(key); if (h && h.len === s.length) return h.v;
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  const v = (4294967296 * (2097151 & b) + (a >>> 0)) + '_' + s.length;
  hashes.set(key, { len: s.length, v }); return v;
};
const uploads = () => [
  ...db.receipts.map(r => ({ id: r.id, hash: hash(r.id, r.fileData), label: `${r.bizName} (${r.planName})`, status: r.status, when: r.submittedAt })),
  ...(db.agents || []).map(a => ({ id: a.id, hash: hash(a.id, a.fileData), label: `${a.name} (sub-admin ₦500)`, status: a.status, when: '' }))
];
const dupes = (data, selfId) => {
  if (!data) return [];
  const h = hash(selfId, data);
  return uploads().filter(x => x.id !== selfId && x.hash === h);
};
const dupNote = (data, selfId) => {
  const d = dupes(data, selfId); if (!d.length) return '';
  return `<p class="ap-dup">⚠ Same image was uploaded before: ${d.map(x => `${esc(x.label)}, ${esc(x.status)}${x.when ? ', ' + esc(x.when) : ''}`).join(' · ')}. Check before approving.</p>`;
};
window.exDupNote = (data, selfId) => dupNote(data, selfId);

const basePreview = previewReceiptModal;
previewReceiptModal = id => {
  basePreview(id);
  const r = db.receipts.find(x => x.id === id), note = r && dupNote(r.fileData, r.id);
  if (note) q('#global-modal-card').insertAdjacentHTML('afterbegin', note);
};
const baseApprove = approveReceiptAndActivate;
approveReceiptAndActivate = id => {
  const r = db.receipts.find(x => x.id === id);
  if (r && r.status === 'pending' && dupes(r.fileData, r.id).length && !confirm('This receipt image was already uploaded before. Approve anyway?')) return;
  baseApprove(id);
};

// ---------- Home page sections ----------
const grid = q('#admin-total-users').closest('.grid');
const expiring = document.createElement('div'), revenue = document.createElement('div');
expiring.className = revenue.className = 'ios-glass rounded-3xl p-6 space-y-4 col-span-full';
grid.append(expiring, revenue);

function drawExpiring() {
  const now = Date.now();
  const soon = db.users.filter(u => !u.parent && u.subscriptionStatus === 'active').map(u => ({ u, ms: new Date(u.subscriptionExpiry) - now }))
    .filter(x => x.ms > 0 && x.ms <= 7 * DAY).sort((x, y) => x.ms - y.ms);
  expiring.innerHTML = `<div class="ap-head"><div><h3 class="font-display font-bold text-lg">Expiring this week${soon.length ? `<span class="ap-badge">${soon.length}</span>` : ''}</h3><p class="text-xs text-slate-500">Active accounts that lapse within 7 days. Follow up before they lock.</p></div></div>` +
    (soon.length ? soon.map(({ u, ms }) => {
      const days = Math.ceil(ms / DAY), left = ms < DAY ? 'Less than 1 day' : days + ' days';
      let num = String(u.phone || (String(u.email).includes('@') ? '' : u.email)).replace(/\D/g, ''); if (num.startsWith('0')) num = '234' + num.slice(1);
      const msg = `Hello ${u.owner || ''}, your Ex-Rec subscription (${u.planName}) expires on ${new Date(u.subscriptionExpiry).toLocaleDateString()}. Renew to keep recording your sales without interruption.`;
      return `<div class="ap-row"><div class="ap-left"><b>${esc(u.bizName)}</b><small>${esc(u.owner || '')} · ${esc(u.planName)} · ends ${new Date(u.subscriptionExpiry).toLocaleDateString()}${num ? '' : ' · ' + esc(u.email)}</small></div><div style="display:flex;gap:8px;align-items:center"><span class="ap-days ${days <= 2 ? 'hot' : ''}">${left}</span>${num.length > 6 ? `<a class="ap-wa" target="_blank" rel="noopener" href="https://wa.me/${num}?text=${encodeURIComponent(msg)}">💬 Follow up</a>` : ''}</div></div>`;
    }).join('') : '<p class="text-xs text-slate-400">No accounts expire in the next 7 days.</p>');
}

function drawRevenue() {
  const d = new Date(), end = d.getFullYear() * 12 + d.getMonth(), months = [];
  for (let k = end - 11; k <= end; k++) months.push({ k, y: Math.floor(k / 12), m: k % 12, sum: 0 });
  db.receipts.filter(r => r.status === 'approved').forEach(r => { const t = new Date(payTime(r)), k = t.getFullYear() * 12 + t.getMonth(), c = months.find(x => x.k === k); if (c) c.sum += Number(r.amount || 0); });
  const max = Math.max(1, ...months.map(x => x.sum)), total = months.reduce((s, x) => s + x.sum, 0), cur = months[11].sum, prev = months[10].sum;
  const chg = prev ? Math.round((cur - prev) / prev * 100) : null;
  revenue.innerHTML = `<div><h3 class="font-display font-bold text-lg">Monthly revenue</h3><p class="text-xs text-slate-500">Approved subscription payments, last 12 months.</p></div>
    <div class="ap-sums"><div><small>This month</small><b>${formatNaira(cur)}</b></div><div><small>Last month</small><b>${formatNaira(prev)}</b></div>${chg === null ? '' : `<div><small>Change</small><b class="${chg >= 0 ? 'ap-up' : 'ap-down'}">${chg >= 0 ? '▲' : '▼'} ${Math.abs(chg)}%</b></div>`}<div><small>12-month total</small><b>${formatNaira(total)}</b></div></div>
    <div class="ap-chart">${months.map((x, i) => `<div class="ap-col ${i === 11 ? 'now' : ''} ${x.sum ? '' : 'zero'}" title="${MONTHS[x.m]} ${x.y}: ${formatNaira(x.sum)}"><b>${x.sum ? short(x.sum) : ''}</b><i style="--h:${Math.round(x.sum / max * 130)}px;--d:${i * 0.05}s"></i><small>${MONTHS[x.m]}${x.m === 0 || i === 0 ? ' ' + String(x.y).slice(2) : ''}</small></div>`).join('')}</div>`;
}

function flagReceipts() {
  const list = q('#admin-receipts-list'); if (!list) return;
  const shown = shownAdminReceipts();
  [...list.children].forEach((card, i) => {
    const r = shown[i], note = r && dupNote(r.fileData, r.id);
    if (note) card.firstElementChild.insertAdjacentHTML('beforeend', note);
  });
}

// ---------- Filter chips above the Receipts and Accounts lists ----------
const CHIPS = {
  receipts: { host: '#admin-receipts-list', opts: [['all', 'All'], ['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected']] },
  accounts: { host: '#admin-users-list', opts: [['all', 'All'], ['active', 'Active'], ['locked', 'Locked']] }
};
const chipBars = {};
Object.entries(CHIPS).forEach(([k, c]) => {
  const bar = document.createElement('div'); bar.className = 'sa-seg'; bar.style.cssText = 'margin-bottom:12px;grid-template-columns:repeat(' + c.opts.length + ',1fr)';
  bar.onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; adminFilters[k] = b.dataset.f; renderAdminDashboard(); };
  q(c.host).before(bar); chipBars[k] = bar;
});
const drawChips = () => Object.entries(CHIPS).forEach(([k, c]) => {
  chipBars[k].innerHTML = c.opts.map(([v, l]) => `<button type="button" data-f="${v}" class="${adminFilters[k] === v ? 'on' : ''}">${l}</button>`).join('');
});

// ---------- Home cards: each one opens its own page ----------
const navBtn = name => [...document.querySelectorAll('.x-nav button')].find(b => b.textContent.trim() === name);
const goPage = (name, filters) => {
  const b = navBtn(name); if (!b) return;
  b.click();                                   // switching tabs clears the filters
  Object.assign(adminFilters, filters || {});  // then apply this card's filter
  renderAdminDashboard(); window.scrollTo({ top: 0, behavior: 'smooth' });
};
document.querySelectorAll('.x-nav button').forEach(b => b.addEventListener('click', () => { adminFilters.receipts = adminFilters.accounts = 'all'; if (chipBars.receipts) { drawChips(); } }));
const targets = [
  () => goPage('Accounts', { accounts: 'all' }),        // Registered Stores
  () => goPage('Receipts', { receipts: 'pending' }),    // Pending Receipts
  () => window.openSubAdmins && openSubAdmins(),         // Pending Sub-admins -> Pending tab
  () => window.openSubAdmins && openSubAdmins('approved'), // Pending Sub-admin Payouts -> Approved tab (payout requests first)
  () => goPage('Accounts', { accounts: 'active' }),     // Active Subscriptions
  () => goPage('Receipts', { receipts: 'approved' })    // Subscription Revenue
];
targets.forEach((fn, i) => {
  const c = grid.children[i]; if (!c) return;
  c.classList.add('ios-glass-hover', 'cursor-pointer'); c.setAttribute('role', 'button'); c.tabIndex = 0;
  c.onclick = fn; c.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } };
});

const baseRender = renderAdminDashboard;
renderAdminDashboard = () => { baseRender(); drawChips(); drawExpiring(); drawRevenue(); flagReceipts(); };
})();
