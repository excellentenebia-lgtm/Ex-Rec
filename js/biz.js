(() => {
const q = s => document.querySelector(s), page = document.body.dataset.page;
// name: [emoji, unit for live timers, hero title, sale button, sample products]
const B = {
'Provision Store':['🛒','','Ready to record a sale?','Record Sale','Bread:500,Peak Milk:250,Indomie:450'],
'Supermarket':['🏬','','Checkout desk','New Checkout','Rice 1kg:1800,Cooking Oil:2500,Sugar:1200'],
'Game Center':['🎮','TV','Ready to play?','Record Sale',''],
'Pharmacy':['💊','Counter','Dispensing desk','Record Dispense','Paracetamol:300,Vitamin C:500,Cough Syrup:1500'],
'Restaurant':['🍲','Table','Take an order','New Order','Jollof Rice:1500,Chicken:2000,Water:200'],
'Bar & Lounge':['🍹','Table','Open a tab','New Order','Soft Drink:500,Malt:700,Small Chops:2000'],
'Salon & Barbing':['💈','Chair','Next client','Record Service','Haircut:1500,Braids:8000,Wash:2000'],
'Laundry':['🧺','Machine','Take in laundry','New Ticket','Shirt:500,Native Wear:1500,Duvet:4000'],
'Car Wash':['🚗','Wash Bay','Next vehicle','Record Wash','Car Wash:2000,SUV Wash:3000,Engine Wash:4000'],
'Cyber Café':['💻','PC','Start a session','Record Sale','Printing:100,Photocopy:50,Browsing 1hr:500'],
'Boutique':['👗','','Style a customer','Record Sale','T-Shirt:5000,Jeans:12000,Sneakers:20000'],
'Cosmetics':['💄','','Beauty counter','Record Sale','Body Cream:3500,Perfume:8000,Lipstick:2000'],
'Phones & Electronics':['📱','','Sales counter','Record Sale','Charger:3000,Earphones:2500,Screen Guard:1000'],
'Bakery':['🥖','','Fresh from the oven','Record Sale','Bread:1000,Meat Pie:700,Cake:6000'],
'Building Materials':['🧱','','Supply counter','Record Sale','Cement Bag:9500,Nails 1kg:2000,Paint:15000'],
'Auto Parts & Mechanic':['🔧','','Job desk','Record Job','Engine Oil:8000,Brake Pad:12000,Service:10000'],
'POS & Money Agent':['🏧','','Next transaction','Record Charge','Withdrawal Charge:100,Transfer Charge:100'],
'Farm Produce':['🌽','','Market stall','Record Sale','Yam Tuber:3000,Garri Paint:2500,Eggs Crate:5500'],
'Bookshop':['📚','','Book counter','Record Sale','Exercise Book:300,Pen:150,Textbook:4500'],
'Tailoring':['🧵','','New fitting','Record Order','Shirt Sewing:6000,Gown Sewing:12000,Amendment:1500'],
'Hotel & Guest House':['🏨','','Front desk','Record Booking','Standard Room:15000,Deluxe Room:25000'],
'Workshop':['🛠️','','Job desk','Record Job','Repair:5000,Welding:8000']};
createDefaultProducts = c => ((B[c] || [])[4] || (c === 'Game Center' ? 'PS4 Football:300,PS5 Football:500,Energy Drink:600' : '')).split(',').filter(Boolean)
  .map((x, i) => { const [name, price] = x.split(':'); return { id: 'p_' + Date.now() + i, name, price: +price, category: 'General' }; });

// Only one notification stays: the older one leaves 0.6s after a newer one
const toasts = q('#ios-toast-container');
if (toasts) new MutationObserver(m => m.forEach(r => r.addedNodes.forEach(n => setTimeout(() => { while (n.previousElementSibling) n.previousElementSibling.remove(); }, 600)))).observe(toasts, { childList: true });

if (page === 'index') {
  const first = q('.cat-btn');
  if (first) {
    const grid = first.parentElement; grid.classList.add('x-cats');
    grid.innerHTML = Object.entries(B).map(([n, v], i) => `<button type="button" onclick="selectCategory(this,'${n}')" class="cat-btn ios-glass${i ? '' : ' x-sel'}">${v[0]} ${n}</button>`).join('');
  }
}

const social = [['tiktok','TikTok',1],['whatsapp','WhatsApp Channel',1],['facebook','Facebook',1],['youtube','YouTube channel',1],['x','X',0],['instagram','Instagram',0]];
if (page === 'admin') {
  const site = [...q('#view-admin').children].find(c => c.textContent.includes('Portfolio link'));
  const f = document.createElement('form'); f.className = 'x-card';
  f.innerHTML = '<h3>Follow links for the free trial</h3>' + social.map(([k, n, m]) => `<label>${n}${m ? '' : ' (optional)'}<input class="x-in" type="url" name="${k}" placeholder="https://..."></label>`).join('') + '<button class="x-btn">Save links</button>';
  social.forEach(([k]) => f.elements[k].value = (db.social || {})[k] || '');
  f.onsubmit = e => { e.preventDefault(); db.social = Object.fromEntries(social.map(([k]) => [k, f.elements[k].value.trim()])); saveDB(); showToast('Saved', 'Follow links updated.', 'success'); };
  site.appendChild(f);
}
if (page !== 'app') return;

const eligible = u => !isAdminSession && !u.parent && !u.trialUsed && u.planName === 'Unpaid / Pending Activation' && !db.receipts.some(r => r.userId === u.id && r.status === 'approved');
const claim = () => {
  const u = getCurrentUser(), links = db.social || {}, opened = new Set();
  openModal(`<div class="x-card"><h3>7 days free</h3><p>Follow us, then start your trial.</p>${social.map(([k, n, m]) => /^https?:/i.test(links[k] || '') ? `<a class="x-row" data-k="${k}" href="${links[k]}" target="_blank" rel="noopener"><span>Follow on ${n}${m ? '' : ' (optional)'}</span><b>Open ↗</b></a>` : m ? `<p class="x-row">${n}: link not added yet</p>` : '').join('')}<button class="x-btn" id="x-go" disabled>Start free trial</button><button type="button" onclick="closeModal()">Cancel</button></div>`);
  const start = q('#x-go');
  document.querySelectorAll('[data-k]').forEach(a => a.onclick = () => { opened.add(a.dataset.k); a.lastChild.textContent = '✓ Opened'; start.disabled = !social.every(([k, , m]) => !m || opened.has(k)); });
  start.onclick = () => { if (!eligible(u)) return; Object.assign(u, { trialUsed: true, subscriptionStatus: 'active', planName: '7-Day Free Trial', subscriptionExpiry: new Date(Date.now() + 7 * 864e5).toISOString() }); saveDB(); location.hash = 'dashboard'; location.reload(); };
};
addEventListener('DOMContentLoaded', () => {
  const u = getCurrentUser(); if (!u || !eligible(u)) return;
  const grid = q('#view-subscription > .grid'), card = document.createElement('div');
  card.className = 'ios-glass x-plan';
  card.innerHTML = '<small>New users</small><h3>Free Trial</h3><strong>₦0</strong><span>7 days</span><ul><li>All features for 7 days</li><li>Follow our pages to unlock</li><li>Choose a paid plan after</li></ul><button class="x-btn">Start free</button>';
  card.querySelector('button').onclick = claim;
  grid.prepend(card); grid.classList.add('x-four');
});

// Each business gets its own home screen; timed businesses get live stations
const views = refreshAllViews;
refreshAllViews = () => {
  const u = getCurrentUser(), c = u && B[u.category];
  if (c && c[1] && u.category !== 'Game Center' && u.stationCat !== u.category) { u.stationCat = u.category; u.tvStations.forEach((t, i) => Object.assign(t, { name: `${c[1]} ${i + 1}`, console: 'Service', running: false })); saveDB(); }
  if (u && u.category === 'Game Center' && u.stationCat) { delete u.stationCat; u.tvStations = createDefaultTVStations(); saveDB(); }
  views();
  if (!c) return;
  const [icon, unit, title, label] = c, sec = q('#game-center-section');
  q('#view-dashboard h2').textContent = `${icon} ${title}`;
  q('#view-dashboard button[onclick="openRecordSaleModal()"] span').textContent = label;
  sec.classList.toggle('hidden', !unit);
  if (unit) { sec.querySelector('h3 span').textContent = `${u.category} ${unit}s`; sec.querySelector('p').textContent = 'Live timers for each ' + unit.toLowerCase(); sec.querySelector('button').textContent = '+ Add ' + unit; }
};
const rename = root => {
  const c = B[getCurrentUser()?.category]; if (!root || !c || !c[1] || c[1] === 'TV') return;
  const w = document.createTreeWalker(root, 4); let n;
  while ((n = w.nextNode())) { const t = n.data.replace(/\bTV\b/g, c[1]).replace(/\bTVs\b/g, c[1] + 's').replace(/\bGame\b/g, 'Session'); if (t !== n.data) n.data = t; }
};
const tvs = renderTVStations;
renderTVStations = () => { tvs(); rename(q('#tv-stations-grid')); rename(q('#header-timer-pill')); };
for (const name of ['openAddTvStationModal', 'editTVStation']) { const f = window[name]; window[name] = (...a) => { f(...a); rename(q('#global-modal-card')); }; }
// Category touches: Hotel room status and Tailoring measurements (on the home screen)
const kind = u => { const c = (u && u.category) || ''; return /hotel|guest/i.test(c) ? 'hotel' : /tailor/i.test(c) ? 'tailor' : ''; };
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ROOM_STATUS = [['Available', '#059669'], ['Occupied', '#dc2626'], ['Cleaning', '#d97706'], ['Maintenance', '#64748b']];
const MEASURES = [['neck', 'Neck'], ['shoulder', 'Shoulder'], ['chest', 'Chest / Bust'], ['waist', 'Waist'], ['hip', 'Hip'], ['sleeve', 'Sleeve'], ['top', 'Top length'], ['trouser', 'Trouser length']];
let measureSearch = '';
const holder = id => {
  let d = q('#' + id);
  if (!d) { d = document.createElement('section'); d.id = id; d.className = 'ios-glass rounded-3xl p-5 space-y-4 hidden'; q('#view-dashboard').appendChild(d); }
  return d;
};
const renderRooms = u => {
  const box = holder('x-rooms'), on = kind(u) === 'hotel';
  box.classList.toggle('hidden', !on);
  if (!on) return;
  const rooms = u.rooms || [], count = s => rooms.filter(r => r.status === s).length;
  box.innerHTML = `<div class="flex items-center justify-between gap-3"><div><h3 class="font-display font-bold text-lg">🛏 Rooms</h3><p class="text-xs text-slate-500">${rooms.length ? ROOM_STATUS.map(([s]) => `${count(s)} ${s.toLowerCase()}`).join(' · ') : 'Add your rooms to track their status'}</p></div><button type="button" onclick="addRoomModal()" class="btn-tactile px-4 py-2 rounded-xl bg-burgundy-800 text-white text-xs font-bold shrink-0">+ Add room</button></div>
  <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">${rooms.map(r => `<div class="rounded-2xl p-3 bg-white/60 dark:bg-white/5 space-y-2"><div class="flex items-start justify-between gap-2"><div><p class="font-bold text-sm">${esc(r.number)}</p><p class="text-[11px] text-slate-500">${esc(r.type)}</p></div><button type="button" onclick="deleteRoom('${r.id}')" aria-label="Delete room" class="text-xs">🗑</button></div><select class="x-in" style="border-left:6px solid ${(ROOM_STATUS.find(x => x[0] === r.status) || ROOM_STATUS[0])[1]}" onchange="setRoomStatus('${r.id}', this.value)">${ROOM_STATUS.map(([s]) => `<option ${s === r.status ? 'selected' : ''}>${s}</option>`).join('')}</select></div>`).join('')}</div>`;
};
const measureList = u => {
  const k = measureSearch.trim().toLowerCase(), list = (u.measurements || []).filter(m => !k || m.name.toLowerCase().includes(k));
  if (!list.length) return `<p class="text-xs text-slate-400">${(u.measurements || []).length ? 'No customer matches that name.' : 'No measurements saved yet.'}</p>`;
  return list.map(m => `<div class="rounded-2xl p-3 bg-white/60 dark:bg-white/5 space-y-1"><div class="flex items-start justify-between gap-2"><div><p class="font-bold text-sm">${esc(m.name)}</p><p class="text-[11px] text-slate-400">${esc(m.date)} · ${m.unit === 'cm' ? 'cm' : 'inches'}</p></div><div class="flex gap-2 shrink-0"><button type="button" onclick="measureModal('${m.id}')" aria-label="Edit">✎</button><button type="button" onclick="deleteMeasure('${m.id}')" aria-label="Delete">🗑</button></div></div><p class="text-xs">${MEASURES.filter(([k2]) => m.m && m.m[k2] !== undefined && m.m[k2] !== '').map(([k2, n]) => `${n}: <b>${esc(m.m[k2])}</b>`).join(' · ') || 'No measurements entered'}</p>${m.notes ? `<p class="text-[11px] text-slate-500">Note: ${esc(m.notes)}</p>` : ''}</div>`).join('');
};
const renderMeasures = u => {
  const box = holder('x-measure'), on = kind(u) === 'tailor';
  box.classList.toggle('hidden', !on);
  if (!on) return;
  box.innerHTML = `<div class="flex items-center justify-between gap-3"><div><h3 class="font-display font-bold text-lg">📏 Customer Measurements</h3><p class="text-xs text-slate-500">${(u.measurements || []).length} saved</p></div><button type="button" onclick="measureModal()" class="btn-tactile px-4 py-2 rounded-xl bg-burgundy-800 text-white text-xs font-bold shrink-0">+ Add</button></div>
  <input type="search" id="x-m-search" class="x-in" placeholder="Search customer name" value="${esc(measureSearch)}" oninput="searchMeasures(this.value)"><div id="x-m-list" class="space-y-2">${measureList(u)}</div>`;
};
const renderTouches = u => { renderRooms(u); renderMeasures(u); };
const refresh = () => { const u = getCurrentUser(); if (u) renderTouches(u); };
window.searchMeasures = v => { measureSearch = v; const u = getCurrentUser(), l = q('#x-m-list'); if (u && l) l.innerHTML = measureList(u); };
window.addRoomModal = () => {
  const u = getCurrentUser();
  openModal(`<form class="x-card"><h3>Add room</h3><input class="x-in" name="number" required maxlength="20" placeholder="Room number or name (e.g. 101)"><input class="x-in" name="type" list="x-room-types" maxlength="40" placeholder="Room type (e.g. Standard Room)"><datalist id="x-room-types">${u.products.map(p => `<option value="${esc(p.name)}"></option>`).join('')}</datalist><button class="x-btn">Save room</button><button type="button" onclick="closeModal()">Cancel</button></form>`);
  const f = q('#global-modal-card form');
  f.onsubmit = e => { e.preventDefault(); (u.rooms = u.rooms || []).push({ id: 'r_' + Date.now(), number: f.number.value.trim(), type: f.type.value.trim(), status: 'Available' }); saveDB(); closeModal(); refresh(); };
};
window.setRoomStatus = (id, status) => { const r = (getCurrentUser().rooms || []).find(x => x.id === id); if (!r) return; r.status = status; saveDB(); refresh(); };
window.deleteRoom = id => { const u = getCurrentUser(); u.rooms = (u.rooms || []).filter(x => x.id !== id); saveDB(); refresh(); };
window.measureModal = id => {
  const u = getCurrentUser(), rec = id && (u.measurements || []).find(x => x.id === id);
  openModal(`<form class="x-card"><h3>${rec ? 'Edit' : 'Add'} measurements</h3><input class="x-in" name="cust" required maxlength="60" placeholder="Customer name"><select class="x-in" name="unit"><option value="in">Inches</option><option value="cm">Centimetres</option></select>${MEASURES.map(([k, n]) => `<label class="block text-xs font-semibold">${n}</label><input class="x-in" name="${k}" type="number" min="0" step="any">`).join('')}<input class="x-in" name="notes" maxlength="200" placeholder="Notes (optional, e.g. style, fabric)"><button class="x-btn">Save</button><button type="button" onclick="closeModal()">Cancel</button></form>`);
  const f = q('#global-modal-card form');
  if (rec) { f.cust.value = rec.name; f.unit.value = rec.unit || 'in'; f.notes.value = rec.notes || ''; MEASURES.forEach(([k]) => { f[k].value = rec.m && rec.m[k] !== undefined ? rec.m[k] : ''; }); }
  f.onsubmit = e => {
    e.preventDefault();
    const data = { name: f.cust.value.trim(), unit: f.unit.value, notes: f.notes.value.trim(), m: Object.fromEntries(MEASURES.filter(([k]) => f[k].value !== '').map(([k]) => [k, +f[k].value])) };
    if (rec) Object.assign(rec, data); else (u.measurements = u.measurements || []).unshift({ id: 'm_' + Date.now(), date: getTodayISO(), ...data });
    saveDB(); closeModal(); refresh();
  };
};
window.deleteMeasure = id => { const u = getCurrentUser(); u.measurements = (u.measurements || []).filter(x => x.id !== id); saveDB(); refresh(); };
const prevViews = refreshAllViews;
refreshAllViews = () => { prevViews(); refresh(); };
})();
