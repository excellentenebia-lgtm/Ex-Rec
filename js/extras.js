(() => {
const q = s => document.querySelector(s), me = () => getCurrentUser();
const el = (h, t = 'div') => { const d = document.createElement(t); d.innerHTML = h; return d; };
const btn = 'class="x-btn"', box = 'class="x-in"';
const redraw = f => { saveDB(); f(); };

document.body.appendChild(el(`Ex-Rec developed by <button type="button">Exskcom Limited</button>`, 'footer')).className = 'x-foot';
q('.x-foot button').onclick = () => db.portfolioUrl ? window.open(db.portfolioUrl, '_blank', 'noopener') : showToast('Coming Soon', 'Portfolio link is not set yet.', 'info');

if (PAGE === 'admin') {
  const view = q('#view-admin'), [, stats, msgs, receipts, users] = view.children;
  const site = el(`<h3>Portfolio link</h3><input ${box} type="url" placeholder="https://..."><button ${btn}>Save</button>`);
  site.className = 'ios-glass x-card';
  site.querySelector('input').value = db.portfolioUrl || '';
  site.querySelector('button').onclick = () => { const v = site.querySelector('input').value.trim(); if (v && !/^https?:\/\//i.test(v)) return showToast('Check Link', 'Start with https://', 'warning'); db.portfolioUrl = v; saveDB(); showToast('Saved', 'Portfolio link updated.', 'success'); };
  view.appendChild(site);
  const pages = { Home: stats, Messages: msgs, Receipts: receipts, Accounts: users, Website: site };
  const nav = el(''); nav.className = 'x-nav';
  const show = n => { for (const k in pages) pages[k].style.display = k === n ? '' : 'none'; [...nav.children].forEach(b => b.classList.toggle('on', b.textContent === n)); };
  Object.keys(pages).forEach(n => { const b = el(n, 'button'); b.onclick = () => show(n); nav.appendChild(b); });
  const store = el('Store tools', 'button'); store.onclick = () => go('dashboard'); nav.appendChild(store);
  view.insertBefore(nav, stats);
  q('[onclick^="go("]:not(.x-nav button)')?.remove();
  return show('Home');
}
if (document.body.dataset.page !== 'app') return;

// Record Sale | Expenses
const sale = openRecordSaleModal;
openRecordSaleModal = () => {
  sale();
  const card = q('#global-modal-card'), a = card.firstElementChild;
  const b = el(`<form onsubmit="handleRecordExpense(event);closeModal()" class="x-card">
    <input ${box} id="expense-title" required placeholder="What was it for? e.g. Fuel">
    <input ${box} id="expense-amount" type="number" min="1" required placeholder="Amount (₦)">
    <button ${btn}>Record Expense</button></form>` +
    me().expenses.slice(0, 5).map(x => `<p class="x-row"><span>${x.title}</span><b>-${formatNaira(x.amount)}</b></p>`).join(''));
  const tabs = el('<button type="button">Record Sale</button><button type="button">Expenses (Money Out)</button>'); tabs.className = 'x-nav';
  const pick = i => { a.hidden = i === 1; b.hidden = i === 0; [...tabs.children].forEach((t, n) => t.classList.toggle('on', n === i)); };
  [...tabs.children].forEach((t, i) => t.onclick = () => pick(i));
  card.prepend(tabs); card.append(b); pick(0);
};

// Goods In: price each x quantity
const total = q('#goods-amount');
total.parentElement.parentElement.appendChild(el('<label>Price for each (₦)</label><input class="x-in" id="goods-each" type="number" min="0" step="any">'));
const calc = () => { const v = q('#goods-each').value * q('#goods-qty').value; if (v) total.value = v; };
q('#goods-each').oninput = q('#goods-qty').oninput = calc;

// Products and categories
const cats = u => [...new Set([...(u.categories || []), ...u.products.map(p => p.category || 'General')])];
let cat = '';
renderProductsPage = () => {
  const u = me(), grid = q('#products-list-grid'), s = q('#product-search-input').value.toLowerCase();
  let bar = q('#x-cats');
  if (!bar) { bar = el(''); bar.id = 'x-cats'; bar.className = 'x-nav'; grid.before(bar); }
  bar.innerHTML = '';
  ['', ...cats(u), '+ Add category'].forEach((c, i, all) => {
    const b = el(c || 'All', 'button'); b.type = 'button'; if (c === cat) b.className = 'on';
    b.onclick = () => {
      if (i < all.length - 1) { cat = c; return renderProductsPage(); }
      openModal(`<form class="x-card"><h3>New category</h3><input ${box} required maxlength="30"><button ${btn}>Add</button></form>`);
      q('#global-modal-card form').onsubmit = e => { e.preventDefault(); const v = e.target[0].value.trim(); if (v) u.categories = [...new Set([...(u.categories || []), v])]; closeModal(); redraw(renderProductsPage); };
    };
    bar.appendChild(b);
  });
  grid.innerHTML = '';
  u.products.filter(p => p.name.toLowerCase().includes(s) && (!cat || (p.category || 'General') === cat)).forEach(p => {
    const d = el(`<b>${p.name}</b><label>Price (₦)<input ${box} type="number" min="1" value="${p.price}"></label>
      <select ${box}>${cats(u).map(c => `<option ${c === (p.category || 'General') ? 'selected' : ''}>${c}</option>`).join('')}</select><button type="button" class="x-del">Delete</button>`);
    d.className = 'ios-glass x-card';
    d.querySelector('input').onchange = e => { const v = +e.target.value; if (v > 0) { p.price = v; redraw(renderProductsPage); showToast('Price Updated', p.name, 'success'); } else e.target.value = p.price; };
    d.querySelector('select').onchange = e => { p.category = e.target.value; redraw(renderProductsPage); };
    d.querySelector('button').onclick = () => deleteProduct(p.id);
    grid.appendChild(d);
  });
};

// Sales log: first item + "more"
const records = renderRecordsPage;
renderRecordsPage = () => {
  records();
  document.querySelectorAll('#records-table-body td:nth-child(2) > div').forEach(d => {
    const rest = [...d.children].filter(c => c.tagName === 'DIV').slice(1);
    if (!rest.length) return;
    const b = el('', 'button'); b.className = 'x-more';
    const set = open => { rest.forEach(r => r.style.display = open ? '' : 'none'); b.textContent = open ? 'Show less' : `+${rest.length} more`; b.onclick = () => set(!open); };
    set(false); d.appendChild(b);
  });
};

// TV timers: Game Center stores only
const views = refreshAllViews;
refreshAllViews = () => {
  const u = me(), gc = u && u.category === 'Game Center';
  if (u && !gc) u.showGameCenter = 'no'; else if (u && u.showGameCenter === 'no' && !u.gcChosen) u.showGameCenter = 'auto';
  views();
  q('#toggle-gc-btn').parentElement.style.display = gc ? '' : 'none';
};
const tog = toggleGameCenterVisibility;
toggleGameCenterVisibility = () => { me().gcChosen = true; tog(); };

// Plans (extra stores pay half)
const plans = () => {
  const u = me(); if (!u) return;
  const [w, m, y] = u.parent ? [300, 1000, 10000] : [600, 2000, 20000];
  q('#view-subscription > .grid').innerHTML = [['Weekly', w, '7 days', 'Pay as you go'], ['Monthly', m, '31 days', 'Save 17% · Most popular'], ['Yearly', y, '365 days', 'Save 36% · Best value']].map(([n, p, t, tag], i) =>
    `<div class="ios-glass x-plan ${i === 1 ? 'hot' : ''}"><small>${tag}</small><h3>${n}</h3><strong>${formatNaira(p)}</strong><span>${t}${i ? ` · <s>${formatNaira(w * (i === 1 ? 4 : 52))}</s>` : ''}</span>
    <ul><li>Unlimited sales records</li><li>Products and categories</li><li>Debts, expenses and goods in</li><li>PDF reports and analytics</li></ul>
    <button ${btn} onclick="selectSubscriptionPlan('${n} Plan',${p})">Choose ${n}</button></div>`).join('');
  chosenPlan = { name: 'Monthly Plan', price: m };
  q('#selected-plan-chip').textContent = `Selected: Monthly Plan (${formatNaira(m)})`;
  if (u.parent) q('#lock-overlay-desc').textContent = `Activate this store: ₦300 weekly, ₦1,000 monthly or ₦10,000 yearly.`;
};

// Extra stores: each has its own records and subscription
const use = id => { db.currentUserId = id; saveDB(); location.hash = 'dashboard'; location.reload(); };
const stores = () => {
  const u = me(), root = u.parent || u.id;
  openModal(`<div class="x-card"><h3>My Stores</h3><div id="x-list"></div><form class="x-card"><input ${box} required placeholder="New store name"><button ${btn}>Add store (₦300 weekly)</button></form></div>`);
  db.users.filter(s => s.id === root || s.parent === root).forEach(s => { const b = el('', 'button'); b.className = 'x-row'; b.textContent = s.bizName + (s.id === u.id ? ' (current)' : ''); b.onclick = () => use(s.id); q('#x-list').appendChild(b); });
  q('#global-modal-card form').onsubmit = e => {
    e.preventDefault(); const name = e.target[0].value.trim(); if (!name) return;
    const s = { ...u, id: 'user_' + Date.now(), parent: root, bizName: name, subscriptionStatus: 'pending_payment', subscriptionExpiry: new Date(0).toISOString(), planName: 'Pending Activation', products: createDefaultProducts(u.category), categories: [], sales: [], expenses: [], goodsIn: [], rooms: [], measurements: [], tvStations: createDefaultTVStations(), dismissedAnnouncements: [] };
    db.users.push(s); use(s.id);
  };
};
if (!isAdminSession) {
  const item = el('<i class="fa-solid fa-store w-5"></i> My Stores', 'button'); item.type = 'button'; item.className = 'nav-item w-full flex items-center gap-3.5 px-4 py-3 rounded-2xl text-sm font-semibold'; item.onclick = () => { toggleMenuDrawer(false); stores(); };
  q('#menu-drawer nav').appendChild(item);
}
window.addEventListener('DOMContentLoaded', plans);
})();
