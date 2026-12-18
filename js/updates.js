// Update 1: pay-later "customer tabs"
// A station (TV, PC, Table, Chair...) can be put on a customer's unpaid tab when its time is up.
// Several customers can have open tabs at the same time. Each tab is one unpaid "Customer N" record
// on the Debts page, listing every station and its price. A normal Record Sale can also join a tab.
(() => {
if (document.body.dataset.page !== 'app') return;
const q = s => document.querySelector(s), me = () => getCurrentUser();
const today = () => getTodayISO();
const num = s => +String(s.customerTag || '').replace(/\D/g, '') || 0;
const isGame = () => me().category === 'Game Center';
const word = () => (isGame() ? 'game' : 'session');
const plural = n => `${n} ${word()}${n === 1 ? '' : 's'}`;

// Unpaid records of today = open tabs
const openTabs = u => u.sales.filter(s => !s.paid && s.date === today()).sort((a, b) => num(a) - num(b));
const nextCustomerNo = u => {
  const t = u.sales.filter(s => s.date === today());
  return Math.max(t.length, ...t.map(num)) + 1;
};
const tabInfo = s => (s.tabGames ? plural(s.tabGames) : `${(s.items || []).reduce((a, i) => a + (i.qty || 1), 0) || 1} item(s)`);

// Add items to a record, merging identical lines (so 3 games on TV 2 shows as 3 x price)
const addItems = (sale, items) => {
  if (!(sale.items && sale.items.length)) sale.items = sale.item ? [{ name: sale.item, unitPrice: Number(sale.amount), qty: 1, subtotal: Number(sale.amount) }] : [];
  items.forEach(i => {
    const m = sale.items.find(x => x.name === i.name && Number(x.unitPrice) === Number(i.unitPrice));
    if (m) { m.qty = (m.qty || 1) + i.qty; m.subtotal = Number(m.unitPrice) * m.qty; }
    else sale.items.push({ name: i.name, unitPrice: Number(i.unitPrice), qty: i.qty, subtotal: Number(i.unitPrice) * i.qty });
  });
  sale.amount = sale.items.reduce((a, i) => a + Number(i.subtotal || i.unitPrice * i.qty), 0);
  sale.item = sale.items.map(i => `${i.name} (${i.qty} × ${formatNaira(i.unitPrice)})`).join(', ');
};

// 1) "Not Paid" button on every station whose time is up
const stations = renderTVStations;
renderTVStations = () => {
  stations();
  document.querySelectorAll('#tv-stations-grid button[onclick^="confirmTVSessionDone("]').forEach(b => {
    const id = b.getAttribute('onclick').match(/\((.+?)\)/)[1];
    const n = document.createElement('button');
    n.type = 'button';
    n.setAttribute('onclick', `openTabModal(${id})`);
    n.className = 'btn-tactile py-2.5 rounded-xl bg-amber-500 text-white font-bold text-xs shadow-md';
    n.style.cssText = 'flex:1 0 100%';
    n.innerHTML = '<i class="fa-solid fa-user-clock mr-1"></i> Not Paid: Add to a Customer';
    b.parentElement.style.flexWrap = 'wrap';
    b.parentElement.appendChild(n);
  });
};

// 2) Pick the customer, then the station is reset and ready for the next game
window.openTabModal = id => {
  const u = me(), tv = u.tvStations.find(t => t.id === id);
  if (!tv) return;
  const open = openTabs(u), price = formatNaira(tv.pricePerGame);
  openModal(`<form class="x-card" id="x-tab-form">
    <h3 class="font-display font-extrabold text-xl">${tv.name}: Not Paid</h3>
    <p class="text-xs text-slate-500">${price} for this ${word()}. Choose the customer it belongs to. You will see their full total on the Debts page.</p>
    ${open.map(s => `<label class="x-row"><span><input type="radio" name="x-tab" value="${s.id}" required> ${s.customerTag}${s.debtorName ? ' · ' + s.debtorName : ''}</span><b>${tabInfo(s)} · ${formatNaira(s.amount)}</b></label>`).join('')}
    <label class="x-row"><span><input type="radio" name="x-tab" value="new" required> New customer: Customer ${nextCustomerNo(u)}</span></label>
    <input class="x-in" name="who" maxlength="40" placeholder="Name or note (optional, e.g. Tunde in red)">
    <button class="x-btn">Add ${price} to unpaid</button>
    <button type="button" onclick="closeModal()">Cancel</button>
  </form>`);
  const f = q('#x-tab-form');
  f.onsubmit = e => {
    e.preventDefault();
    const pick = f.elements['x-tab'].value, who = f.elements.who.value.trim();
    let sale = pick === 'new' ? null : u.sales.find(s => s.id === pick);
    if (!sale) {
      sale = { id: 'sale_tab_' + Date.now(), customerTag: `Customer ${nextCustomerNo(u)}`, items: [], item: '', amount: 0, paid: false, debtorName: who, date: today(), time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), tabGames: 0 };
      u.sales.push(sale);
    } else if (who && !sale.debtorName) sale.debtorName = who;
    addItems(sale, [{ name: `${tv.name}${isGame() && tv.console ? ` (${tv.console})` : ''} - ${tv.durationMins}m ${isGame() ? 'Game' : 'Session'}`, unitPrice: Number(tv.pricePerGame), qty: 1 }]);
    sale.tabGames = (sale.tabGames || 0) + 1;
    Object.assign(tv, { running: false, remainingSec: tv.durationMins * 60, notified: false });
    saveDB(); closeModal(); refreshAllViews();
    showToast(`${tv.name} added to ${sale.customerTag}`, `${plural(sale.tabGames)} so far · owes ${formatNaira(sale.amount)}`, 'warning');
  };
};

// 3) Debts page: show how many games each customer has on their tab
const debts = renderDebtsPage;
renderDebtsPage = () => {
  debts();
  const box = q('#debts-list-container'), unpaid = me().sales.filter(s => !s.paid);
  if (!box || box.children.length !== unpaid.length) return;
  [...box.children].forEach((card, i) => {
    const s = unpaid[i], tag = card.querySelector('span');
    if (!s.tabGames || !tag) return;
    const b = document.createElement('span');
    b.className = 'px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 text-xs font-bold';
    b.textContent = '🎮 ' + plural(s.tabGames);
    tag.after(b);
  });
};

// 4) Record Sale (all businesses): a "Not Paid" sale can join a customer's existing unpaid tab
const sale = openRecordSaleModal;
openRecordSaleModal = () => {
  sale();
  const box = q('#debtor-name-box'), open = me() ? openTabs(me()) : [];
  if (!box || !open.length) return;
  box.insertAdjacentHTML('afterbegin', `<label class="block text-xs font-semibold mb-1">Add to a customer who already owes today?</label>
    <select id="x-tab-pick" class="x-in" style="margin-bottom:10px"><option value="">No, record as a new customer</option>
    ${open.map(s => `<option value="${s.id}">${s.customerTag}${s.debtorName ? ' · ' + s.debtorName : ''} (owes ${formatNaira(s.amount)})</option>`).join('')}</select>`);
};
const submit = submitSaleRecord;
submitSaleRecord = (e, n) => {
  const u = me(), pick = q('#x-tab-pick')?.value, paid = q('#sale-is-paid')?.value === 'true';
  const target = !paid && pick && u.sales.find(s => s.id === pick);
  if (!target) return submit(e, n);
  const before = u.sales.length;
  submit(e, num(target) || n);
  if (u.sales.length !== before + 1) return; // nothing was recorded (empty cart)
  const added = u.sales.pop();
  addItems(target, added.items);
  saveDB(); refreshAllViews();
};
})();
