(() => {
const q = s => document.querySelector(s), page = document.body.dataset.page;
const el = (h, t = 'div', c = '') => { const d = document.createElement(t); d.innerHTML = h; d.className = c; return d; };
const inp = (n, ph, extra = 'type="text"') => `<input class="x-in" name="${n}" placeholder="${ph}" required ${extra}>`;
db.agents = db.agents || [];
const list = k => db[k] || (db[k] = []);
const PRIZES = [{ days: 93, label: '3 free months' }, { days: 62, label: '2 free months' }, { days: 31, label: '1 free month' }];
const MEDAL = ['🥇', '🥈', '🥉'];
const payTime = r => r.approvedAt || +String(r.id).split('_')[1] || 0;
const mk = t => { const d = new Date(t); return d.getFullYear() * 12 + d.getMonth(); };
const monthName = k => new Date(Math.floor(k / 12), k % 12, 1).toLocaleString('en', { month: 'long', year: 'numeric' });
// Monthly board: stores that paid during the month, then amount paid
const monthBoard = k => db.agents.filter(a => a.status === 'approved' && a.code).map(a => {
  const rs = db.receipts.filter(r => r.status === 'approved' && mk(payTime(r)) === k && db.users.some(u => u.id === r.userId && u.agentCode === a.code));
  return { a, stores: new Set(rs.map(r => r.userId)).size, amt: rs.reduce((t, r) => t + r.amount, 0) };
}).filter(x => x.stores > 0).sort((x, y) => y.stores - x.stores || y.amt - x.amt || String(x.a.id).localeCompare(String(y.a.id)));
const approved = () => db.agents.filter(a => a.status === 'approved');
const refs = a => db.users.filter(u => u.agentCode === a.code && !u.parent).length;
// A sub-admin earns 50% (up to 55% with tiers) on each referred store's first two approved payments only
const COMMISSION_PAYMENTS = 2, storeRoot = u => u.parent || u.id;
const commissioned = a => {
  const by = {};
  db.receipts.filter(r => r.status === 'approved').forEach(r => { const u = db.users.find(x => x.id === r.userId); if (u && u.agentCode === a.code) (by[storeRoot(u)] = by[storeRoot(u)] || []).push(r); });
  return Object.values(by).flatMap(l => l.sort((x, y) => payTime(x) - payTime(y)).slice(0, COMMISSION_PAYMENTS));
};
// Same tiers as the sub-admin dashboard: 52% at 10 paying stores, 55% at 20
const TIERS = [{ min: 0, rate: 0.5, name: 'Starter' }, { min: 10, rate: 0.52, name: 'Bronze' }, { min: 20, rate: 0.55, name: 'Silver' }];
const payingCount = a => new Set(db.receipts.filter(r => r.status === 'approved').map(r => db.users.find(x => x.id === r.userId)).filter(u => u && u.agentCode === a.code).map(storeRoot)).size;
const rateOf = a => TIERS.reduce((r, t) => payingCount(a) >= t.min ? t.rate : r, 0.5);
const tierOf = a => TIERS.reduce((r, t) => payingCount(a) >= t.min ? t : r, TIERS[0]);
const pc = r => +(r * 100).toFixed(2) + '%';
const earned = a => commissioned(a).reduce((s, r) => s + r.amount * rateOf(a), 0);

if (page === 'index') {
  const card = el(`<h3>🏆 Top sub-admins</h3><div></div>
  <h3>Become a sub-admin (₦500)</h3><p>Earn 50% of each referred store’s first two payments, rising to 55% as your paying stores grow. Send ₦500 to Opay 7025278855 (Excellent Enebia), then upload the receipt.</p>
  <form class="x-card">${inp('n', 'Full name')}${inp('l', 'Your location (city, state)')}${inp('p', 'Phone number', 'type="tel"')}${inp('w', 'Choose a password', 'type="password"')}<label class="x-lbl">Your photo (selfie)</label><input class="x-in" name="pic" type="file" accept="image/*" capture="user" required><label class="x-lbl">Payment receipt</label><input class="x-in" name="f" type="file" accept="image/*,.pdf" required><button class="x-btn">Register</button></form>
  <h3>Sub-admin dashboard</h3><form class="x-card">${inp('p', 'Phone number', 'type="tel"')}${inp('w', 'Password', 'type="password"')}<button class="x-btn">Open dashboard</button></form>`, 'section', 'ios-glass x-card x-agents');
  q('#auth-screen main').after(card);
  const board = card.children[1], [reg, check] = card.querySelectorAll('form');
  const panel = el('', 'div', 'x-card'); panel.append(...[...card.children].slice(2));
  const open = el('Sub-admin: register or check my code', 'button', 'x-btn'); card.appendChild(open);
  reg.addEventListener('submit', () => localStorage.setItem('exrec_agent', reg.p.value.trim()));
  open.onclick = () => { check.hidden = check.previousElementSibling.hidden = !db.agents.some(a => a.status === 'approved' && a.phone === localStorage.getItem('exrec_agent')); openModal('<button type="button" class="x-more" onclick="closeModal()">✕ Close</button>'); q('#global-modal-card').appendChild(panel); };
  ExLB.render(board, approved().sort((a, b) => refs(b) - refs(a)).slice(0, 10).map(a => ({ name: a.name, value: refs(a) })), { unit: n => n === 1 ? 'referral' : 'referrals', empty: 'No sub-admins yet. Be the first.' });
  const nowK = mk(Date.now()), month = el(`<h3>This month's race · ${monthName(nowK)}</h3><p class="x-prizes">Top three win free months of Ex-Rec for any store. Tap the podium to celebrate!</p><div></div>`, 'div');
  ExLB.render(month.lastChild, monthBoard(nowK).slice(0, 10).map((x, i) => ({ name: x.a.name, value: x.stores, prize: PRIZES[i] && PRIZES[i].label })), { unit: n => n === 1 ? 'paying store' : 'paying stores', empty: 'No paying stores yet this month. Be the first.' });
  board.after(month);
  reg.onsubmit = async e => {
    e.preventDefault(); const f = reg.f.files[0], phone = reg.p.value.trim();
    let photo; try { photo = await compressPhoto(reg.pic.files[0]); } catch (err) { return showToast('Photo Needed', err.message || 'Add your photo.', 'warning'); }
    if (f.size > 1.5e6) return showToast('File Too Large', 'Upload a receipt under 1.5 MB.', 'warning');
    if (db.agents.some(a => a.phone === phone && a.status !== 'rejected')) return showToast('Already Registered', 'Use the check form below.', 'warning');
    const r = new FileReader();
    r.onload = () => { db.agents.push({ id: 'a_' + Date.now(), name: reg.n.value.trim(), location: reg.l.value.trim(), phone, pass: reg.w.value, photo, fileData: r.result, status: 'pending', paidOut: 0 }); saveDB(); reg.reset(); showToast('Submitted', 'Admin will verify your payment.', 'success'); };
    r.readAsDataURL(f);
  };
  check.onsubmit = e => {
    e.preventDefault(); const a = db.agents.filter(x => x.phone === check.p.value.trim() && x.pass === check.w.value).pop();
    if (!a) return showToast('Not Found', 'Check the phone number and password.', 'danger');
    if (a.status === 'approved' && a.code) { localStorage.setItem('exrec_agent_id', a.id); location.href = 'agent.html'; return; }
    openModal(`<div class="x-card"><h3>${a.name}</h3><p>Status: ${a.status}</p><button class="x-btn" onclick="closeModal()">Close</button></div>`);
  };
  const box = el(inp('code', '6-character agent code', 'maxlength="6"'), 'div'); box.hidden = true;
  q('.ref-btn').parentElement.after(box);
  const pick = selectReferral, finish = finishOnboarding, code = box.firstChild;
  selectReferral = (b, s) => { pick(b, s); box.hidden = !s.startsWith('Field'); };
  finishOnboarding = () => {
    if (!box.hidden && pendingSignupUser) {
      const v = code.value.trim().toUpperCase();
      if (!approved().some(a => a.code === v)) { nextOnboardStep(1); return showToast('Code Not Found', 'Enter your field agent’s 6-character code.', 'warning'); }
      pendingSignupUser.agentCode = v;
    }
    const u = pendingSignupUser; finish();
    if (u && u.agentCode && db.users.includes(u)) {
      localStorage.removeItem('exrec_ref');
      const ag = db.agents.find(a => a.code === u.agentCode);
      if (ag) { list('agentAlerts').push({ id: 'al_' + Date.now(), agentId: ag.id, type: 'signup', title: 'New sign-up with your code', text: `${u.bizName} just signed up with your code.`, at: Date.now(), seen: false }); saveDB(); }
    }
  };
  // Referral link: ?ref=CODE selects "Field Agent" and fills the code
  const refCode = (new URLSearchParams(location.search).get('ref') || '').trim().toUpperCase();
  // Count the link open for the agent's referral funnel (own key, never touches store data; one count per visitor per 30 min)
  if (/^[A-Z0-9]{6}$/.test(refCode)) try {
    let vid = localStorage.getItem('exrec_vid'); if (!vid) localStorage.setItem('exrec_vid', vid = 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
    const K = 'exrec_ref_events_v1', ev = JSON.parse(localStorage.getItem(K) || '[]'), now = Date.now();
    if (!ev.some(e => e.code === refCode && e.kind === 'link' && e.vid === vid && now - e.at < 18e5)) { ev.push({ code: refCode, kind: 'link', vid, at: now }); localStorage.setItem(K, JSON.stringify(ev.slice(-3000))); }
  } catch (e) {}
  if (approved().some(a => a.code === refCode)) localStorage.setItem('exrec_ref', refCode);
  const saved = localStorage.getItem('exrec_ref');
  if (saved && approved().some(a => a.code === saved)) { code.value = saved; q('.ref-btn[onclick*="Field Agent"]').click(); }
}

// Fraud guards: all referrals share one phone number, or none of the referred stores ever used the app
const phoneKey = u => String(u.phone || (String(u.email).includes('@') ? '' : u.email)).replace(/\D/g, '').slice(-9);
const usedApp = u => [u, ...db.users.filter(x => x.parent === u.id)].some(x => (x.sales || []).length + (x.expenses || []).length + (x.goodsIn || []).length > 0);
const fraudFlags = a => {
  const out = [], stores = db.users.filter(u => u.agentCode === a.code && !u.parent);
  const phones = stores.map(phoneKey).filter(Boolean);
  if (stores.length >= 2 && phones.length === stores.length && new Set(phones).size === 1) out.push(`all ${stores.length} referrals share one phone number`);
  if (phoneKey(a) && stores.some(u => phoneKey(u) === phoneKey(a))) out.push('a referral uses the sub-admin’s own phone number');
  const aged = stores.filter(u => Date.now() - (+String(u.id).split('_')[1] || 0) > 3 * 864e5);
  if (aged.length >= 2 && aged.every(u => !usedApp(u))) out.push(`none of ${aged.length} referred stores (older than 3 days) has recorded anything in the app`);
  return out;
};

if (page === 'admin') {
  // A newly approved payment from a referred store alerts its sub-admin
  const baseApprove = approveReceiptAndActivate;
  approveReceiptAndActivate = id => {
    const r = db.receipts.find(x => x.id === id), was = r && r.status;
    const owner = r && db.users.find(x => x.id === r.userId), prior = owner ? db.receipts.filter(x => x.status === 'approved' && db.users.some(u => u.id === x.userId && storeRoot(u) === storeRoot(owner))).length : 0;
    baseApprove(id);
    if (!r || was !== 'pending' || r.status !== 'approved') return;
    r.approvedAt = Date.now();
    const u = db.users.find(x => x.id === r.userId), ag = u && u.agentCode && db.agents.find(a => a.code === u.agentCode);
    if (ag) list('agentAlerts').push({ id: 'al_' + Date.now(), agentId: ag.id, type: 'paid', title: 'A referral just paid', text: prior < COMMISSION_PAYMENTS ? `${r.bizName} paid for ${r.planName}. You earned ${formatNaira(r.amount * rateOf(ag))} at ${pc(rateOf(ag))} (payment ${prior + 1} of ${COMMISSION_PAYMENTS} that earn commission).` : `${r.bizName} paid for ${r.planName}. Only a store's first ${COMMISSION_PAYMENTS} payments earn commission, so this one earns nothing.`, at: Date.now(), seen: false });
    saveDB();
  };
  const view = q('#view-admin'), nav = q('.x-nav');
  const sec = el('', 'div', 'ios-glass x-card'); sec.style.display = 'none'; view.appendChild(sec);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const bankOf = a => a.bank && /^\d{10}$/.test(a.bank.number || '') ? a.bank : null;
  const when = a => { const t = +String(a.id).split('_')[1]; return t ? new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : ''; };
  const ini = n => esc(String(n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?');
  const PILL = { pending: ['Pending', 'sa-p-pending'], approved: ['Approved', 'sa-p-ok'], rejected: ['Rejected', 'sa-p-bad'] };
  let filter = null;
  const newCode = a => { const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; do a.code = Array.from({ length: 6 }, () => c[Math.random() * c.length | 0]).join(''); while (db.agents.some(x => x !== a && x.code === a.code)); };

  // The receipt must be opened first: Approve and Reject only exist inside the receipt view
  const viewReceipt = a => {
    const f = a.fileData || '', dn = window.exDupNote ? window.exDupNote(f, a.id) : '';
    const body = !f ? '<p class="sa-hint">No receipt file was uploaded.</p>' : f.startsWith('data:image') ? `<img class="sa-rimg" src="${f}" alt="Payment receipt">` : `<iframe class="sa-rpdf" src="${f}"></iframe>`;
    openModal(`<div class="sa-modal"><div class="sa-mh"><div><h3>Receipt: ${esc(a.name)}</h3><p>Sub-admin fee ₦500 · ${esc(a.phone)}${when(a) ? ' · applied ' + when(a) : ''}</p></div><button type="button" class="sa-x" onclick="closeModal()" aria-label="Close">✕</button></div>${dn}${a.photo ? `<div style="text-align:center;margin-bottom:10px"><img src="${a.photo}" alt="Sub-admin photo" style="max-height:200px;max-width:100%;border-radius:14px;object-fit:cover"><div class="sa-hint">Sub-admin photo: confirm it matches the person before approving.</div></div>` : '<p class="sa-hint">No photo on file.</p>'}<div class="sa-rbox">${body}</div>
      ${a.status === 'pending' ? `<p class="sa-hint">Check the amount (₦500), the account name (Excellent Enebia) and the date before you approve.</p><div class="sa-btns"><button type="button" id="sa-rej" class="sa-reject">Reject</button><button type="button" id="sa-ok" class="sa-approve">✓ Verify &amp; approve</button></div>` : `<p class="sa-hint">This application was already ${esc(a.status)}.</p>`}</div>`);
    const ok = q('#sa-ok'), rej = q('#sa-rej');
    if (ok) ok.onclick = () => {
      if (dn && !confirm('This receipt image was already uploaded before. Approve anyway?')) return;
      newCode(a); a.status = 'approved'; a.approvedAt = Date.now(); saveDB(); closeModal(); render(); showToast('Sub-admin approved', `${a.name} now has the code ${a.code}.`, 'success');
    };
    if (rej) rej.onclick = () => { if (!confirm(`Reject ${a.name}'s application?`)) return; a.status = 'rejected'; saveDB(); closeModal(); render(); showToast('Application rejected', `${a.name} was not approved.`, 'info'); };
  };

  const detail = a => {
    if (a.status === 'pending') {
      const dn = window.exDupNote ? window.exDupNote(a.fileData, a.id) : '';
      return `<div class="sa-det"><p class="sa-line">Applied to become a sub-admin and sent the ₦500 fee.</p>${dn}<button type="button" class="sa-view" data-a="view" data-id="${esc(a.id)}">👁 View receipt</button><p class="sa-hint">Open the receipt to verify the payment. Approve and Reject appear there.</p></div>`;
    }
    if (a.status !== 'approved' || !a.code) return `<div class="sa-det sa-muted"><p class="sa-line">This application was rejected.</p><button type="button" class="sa-view ghost" data-a="view" data-id="${esc(a.id)}">View receipt</button></div>`;
    const flags = fraudFlags(a), stores = db.users.filter(u => u.agentCode === a.code && !u.parent), active = stores.filter(usedApp).length;
    const due = earned(a) - a.paidOut, ask = list('payouts').find(p => p.agentId === a.id && p.status === 'requested'), bk = bankOf(a), t = tierOf(a);
    let h = `<div class="sa-det">
      <div class="sa-sub"><span class="sa-code">${esc(a.code)}</span><span class="sa-tier">${t.name} · ${pc(t.rate)}</span>${flags.length ? '<span class="sa-flag">⚠ Review</span>' : ''}${ask ? '<span class="sa-ask">💰 Payout requested</span>' : ''}</div>
      <div class="sa-stats"><div><b>${stores.length}</b><small>Referrals</small></div><div><b>${payingCount(a)}</b><small>Paying</small></div><div><b>${active}</b><small>Using app</small></div><div class="sa-owe"><b>${formatNaira(due)}</b><small>You owe</small></div></div>`;
    h += flags.length ? `<div class="sa-flags"><b>⚠ Fraud check: review before paying</b><ul>${flags.map(f => `<li>${esc(f)}</li>`).join('')}</ul></div>` : stores.length ? '<p class="sa-clear">✓ No fraud flags</p>' : '<p class="sa-line">No referrals yet.</p>';
    if (!bk) h += `<div class="sa-bank none">🏦 No bank details saved yet.${due > 0 ? ' Ask them to add their account before you pay.' : ''}</div>`;
    else {
      h += `<div class="sa-bank">🏦 <span><b>${esc(bk.bank)}</b> · <b class="ap-num">${esc(bk.number)}</b><br><small>${esc(bk.name)}</small></span><button type="button" class="sa-copy" data-a="copy" data-id="${esc(a.id)}">Copy number</button></div>`;
      if (ask && ask.bank && (ask.bank.number !== bk.number || ask.bank.bank !== bk.bank)) h += `<p class="ap-dup">⚠ Bank details were changed after this payout was requested. It was requested for ${esc(ask.bank.bank)} ${esc(ask.bank.number)} (${esc(ask.bank.name)}). Confirm with the sub-admin before paying.</p>`;
      else if (due > 0 && bk.updatedAt && Date.now() - bk.updatedAt < 3 * 864e5) h += `<p class="ap-dup">⚠ Bank details were changed on ${new Date(bk.updatedAt).toLocaleDateString()}. Check they are really theirs before paying.</p>`;
    }
    if (due > 0) h += `<button type="button" class="sa-pay" data-a="pay" data-id="${esc(a.id)}">${ask ? 'Mark requested payout as paid' : 'Mark as paid'} · ${formatNaira(due)}</button>`;
    return h + '</div>';
  };

  // List shows only name, location and phone. "More" opens everything else.
  const expanded = new Set();
  const card = a => {
    const open = expanded.has(a.id), pill = PILL[a.status] || [esc(a.status), 'sa-p-pending'], dt = when(a);
    const risk = a.status === 'approved' && a.code && fraudFlags(a).length;
    const av = a.photo ? `<img src="${a.photo}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:inherit">` : ini(a.name);
    return `<div class="sa-card${risk ? ' sa-risk' : ''}${a.status === 'rejected' ? ' sa-muted' : ''}">
      <div class="sa-top"><div class="sa-av">${av}</div><div class="sa-who"><b>${esc(a.name)}</b><small>📍 ${a.location ? esc(a.location) : '<i>Location not added</i>'}</small><small>📞 ${esc(a.phone)}</small></div><button type="button" class="sa-morebtn${open ? ' on' : ''}" data-a="more" data-id="${esc(a.id)}" aria-expanded="${open}">${open ? 'Less ▲' : 'More ▼'}</button></div>
      ${open ? `<div class="sa-more"><div class="sa-meta"><span class="sa-pill ${pill[1]}">${pill[0]}</span>${dt ? `<small>Applied ${dt}</small>` : ''}</div>${detail(a)}</div>` : ''}</div>`;
  };

  const render = () => {
    const psa = document.getElementById('admin-pending-subadmins'); if (psa) psa.innerText = db.agents.filter(a => a.status === 'pending').length;
    const reqd = list('payouts').filter(p => p.status === 'requested'), ppc = document.getElementById('admin-pending-payouts'), ppa = document.getElementById('admin-pending-payouts-amt');
    if (ppc) ppc.innerText = reqd.length; if (ppa) ppa.innerText = reqd.length ? formatNaira(reqd.reduce((t, p) => t + Number(p.amount || 0), 0)) + ' requested' : '';
    const by = s => db.agents.filter(a => a.status === s), counts = { pending: by('pending').length, approved: by('approved').length, rejected: by('rejected').length };
    if (!filter || !(filter in counts)) filter = counts.pending ? 'pending' : 'approved';
    const claims = list('prizeClaims').filter(c => c.status === 'pending');
    const owed = approved().reduce((t, a) => t + Math.max(0, earned(a) - a.paidOut), 0);
    const askIds = new Set(list('payouts').filter(p => p.status === 'requested').map(p => p.agentId));
    const shown = db.agents.filter(a => a.status === filter).sort((x, y) => (askIds.has(y.id) - askIds.has(x.id)) || ((+String(y.id).split('_')[1] || 0) - (+String(x.id).split('_')[1] || 0)));
    sec.innerHTML = `<div class="sa-head"><div><h3>Sub-admins</h3><p>Verify each ₦500 receipt, then manage earnings and payouts.</p></div><div class="sa-owed"><small>Total you owe</small><b>${formatNaira(owed)}</b></div></div>
      <div class="sa-seg">${[['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected']].map(([k, l]) => `<button type="button" data-f="${k}" class="${filter === k ? 'on' : ''}">${l}<i>${counts[k]}</i></button>`).join('')}</div>
      ${claims.length ? `<div class="sa-claims"><h4>🎁 Prize claims (${claims.length})</h4>${claims.map(c => `<div class="sa-claim"><div><b>${esc(c.agentName)}: ${esc(c.label)}</b><small>${esc(c.monthLabel)} · #${esc(c.rank)} · store: ${esc(c.bizName)}</small></div><button type="button" class="sa-pay" data-a="claim" data-id="${esc(c.id)}">Add ${esc(c.days)} days</button></div>`).join('')}</div>` : ''}
      <div class="sa-list">${shown.length ? shown.map(card).join('') : `<div class="sa-empty"><div>${filter === 'pending' ? '🎉' : '📭'}</div><b>${filter === 'pending' ? 'No applications waiting' : 'Nothing here yet'}</b><small>${filter === 'pending' ? 'New sub-admin applications will show up here.' : 'Sub-admins will appear here once they are ' + filter + '.'}</small></div>`}</div>`;
  };

  sec.addEventListener('click', e => {
    const f = e.target.closest('[data-f]'); if (f) { filter = f.dataset.f; return render(); }
    const b = e.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'more') { const id = b.dataset.id; expanded.has(id) ? expanded.delete(id) : expanded.add(id); return render(); }
    const a = db.agents.find(x => x.id === b.dataset.id);
    if (b.dataset.a === 'view' && a) return viewReceipt(a);
    if (b.dataset.a === 'copy' && a && bankOf(a)) { const bk = bankOf(a); return navigator.clipboard.writeText(bk.number).then(() => showToast('Copied', `${bk.bank} ${bk.number} (${bk.name})`, 'success'), () => showToast('Copy failed', 'Select the number and copy it.', 'warning')); }
    if (b.dataset.a === 'claim') {
      const c = list('prizeClaims').find(x => x.id === b.dataset.id); if (!c) return;
      const u = db.users.find(x => x.id === c.userId); if (!u) return showToast('Store Not Found', 'That account no longer exists.', 'danger');
      const live = u.subscriptionStatus === 'active' && new Date(u.subscriptionExpiry) > new Date(), exp = stackedExpiry(u, c.days);
      u.subscriptionStatus = 'active'; u.subscriptionExpiry = exp.toISOString(); if (!live) u.planName = 'Sub-admin Prize';
      c.status = 'granted'; c.grantedAt = Date.now();
      db.announcements.unshift({ id: 'ann_' + Date.now(), targetUserId: u.id, targetLabel: u.bizName, title: 'Free months added!', body: `${c.days} free days were added to your subscription as a sub-admin prize. It is now active until ${exp.toLocaleDateString()}.`, createdAt: new Date().toLocaleString() });
      saveDB(); render(); return showToast('Prize added', `${c.days} days added to ${c.bizName}.`, 'success');
    }
    if (b.dataset.a === 'pay' && a) {
      const flags = fraudFlags(a), due = earned(a) - a.paidOut, ask = list('payouts').find(p => p.agentId === a.id && p.status === 'requested'), bk = bankOf(a);
      if (due <= 0) return;
      if (!confirm(`${flags.length ? 'WARNING: ' + flags.join('; ') + '.\n\n' : ''}Have you sent ${formatNaira(due)}${bk ? ` to ${bk.bank} ${bk.number} (${bk.name})` : ''}?`)) return;
      const paidTo = bk ? { bank: bk.bank, number: bk.number, name: bk.name } : null;
      if (ask) Object.assign(ask, { status: 'paid', amount: due, paidAt: Date.now(), bank: paidTo });
      else list('payouts').unshift({ id: 'pay_' + Date.now(), agentId: a.id, amount: due, status: 'paid', requestedAt: null, paidAt: Date.now(), bank: paidTo });
      a.paidOut += due; saveDB(); render(); showToast('Marked as paid', `${formatNaira(due)} paid to ${a.name}.`, 'success');
    }
  });
  const tab = el('Sub-admins', 'button'); nav.insertBefore(tab, nav.lastChild);
  window.openSubAdmins = (f) => { filter = f === 'approved' ? 'approved' : 'pending'; tab.click(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  [...nav.children].forEach(b => { const old = b.onclick; b.onclick = () => { old?.(); sec.style.display = 'none'; if (b === tab) { [...view.children].slice(1).forEach(c => { if (c !== nav) c.style.display = 'none'; }); sec.style.display = ''; render(); [...nav.children].forEach(x => x.classList.toggle('on', x === tab)); } nav.classList.remove('open'); }; });
  nav.classList.add('x-drawer'); document.body.appendChild(nav);
  const out = el('Log out', 'button'); out.onclick = logoutUser; nav.appendChild(out);
  const menu = el('☰ Menu', 'button', 'x-btn x-menu'); menu.onclick = e => { e.stopPropagation(); nav.classList.toggle('open'); };
  view.prepend(menu);
  const icons = { Home: 'house', Messages: 'bullhorn', Receipts: 'receipt', Accounts: 'users', Website: 'globe', 'Sub-admins': 'user-tie', 'Store tools': 'store', 'Log out': 'right-from-bracket' };
  [...nav.children].forEach(b => b.insertAdjacentHTML('afterbegin', `<i class="fa-solid fa-${icons[b.textContent]}"></i>`));
  nav.prepend(el('<span>Rec.</span>Ex-Rec Menu', 'div', 'x-brand'));
  document.addEventListener('click', e => { if (!nav.contains(e.target)) nav.classList.remove('open'); });
}

if (page === 'app') {
  if (isAdminSession) { const b = el('<i class="fa-solid fa-shield-halved w-5"></i> Back to Admin Dashboard', 'button', 'x-btn flex items-center gap-3 px-4'); b.onclick = () => go('admin'); q('#menu-drawer nav').prepend(b); }
  // Original product cards, with an edit button beside delete
  const stockLine = p => {
    const tracked = typeof p.stock === 'number', costed = typeof p.cost === 'number';
        if (!tracked && !costed && !p.expiry) return '';
    const left = p.expiry ? Math.round((new Date(p.expiry) - new Date(getTodayISO())) / 864e5) : null;
    const low = (tracked && p.stock <= LOW_STOCK_AT) || (left !== null && left < 0);
    const expTxt = left === null ? '' : left < 0 ? 'EXPIRED' : left <= 30 ? `Expires in ${left} day${left === 1 ? '' : 's'}` : `Expires: ${p.expiry}`;
    const txt = [tracked ? (p.stock <= 0 ? 'OUT OF STOCK' : `Stock: ${p.stock}${p.stock <= LOW_STOCK_AT ? ' (LOW)' : ''}`) : '', costed ? `Cost: ${formatNaira(p.cost)}` : '', expTxt].filter(Boolean).join(' · ');
    const soon = !low && left !== null && left <= 30;
    return `<div style="font-size:11px;font-weight:700;margin-top:2px;color:${low ? '#b91c1c' : soon ? '#b45309' : '#64748b'}">${txt}</div>`;
  };
  const base = renderProductsPage;
  renderProductsPage = () => {
    base();
    const u = getCurrentUser(), grid = q('#products-list-grid'), cards = [...grid.children];
    cards.forEach(card => {
      const name = card.querySelector('b').textContent, p = u.products.find(x => x.name === name && x.price == card.querySelector('input').value);
      if (!p) return;
      card.className = 'ios-glass rounded-3xl p-5 x-prod';
      card.innerHTML = `<div><span class="x-tag">${p.category || 'General'}</span><h4>${p.name}</h4><p>${formatNaira(p.price)}</p>${stockLine(p)}</div><div class="x-acts"><button type="button" aria-label="Edit"><i class="fa-solid fa-pen"></i>✎</button><button type="button" aria-label="Delete">🗑</button></div>`;
      card.querySelector('i').remove();
      const [edit, del] = card.querySelectorAll('button');
      del.onclick = () => deleteProduct(p.id);
      edit.onclick = () => {
        const cats = [...new Set([...(u.categories || []), ...u.products.map(x => x.category || 'General')])];
        openModal(`<form class="x-card"><h3>Edit product</h3>${inp('n', 'Product name')}${inp('p', 'Price (₦)', 'type="number" min="1"')}<select class="x-in" name="c">${cats.map(c => `<option>${c}</option>`).join('')}</select><label class="block text-xs font-semibold">Cost price per unit (₦) <span style="font-weight:400">optional</span></label><input class="x-in" name="cost" type="number" min="0" step="any" placeholder="e.g. 350"><label class="block text-xs font-semibold">Stock on hand <span style="font-weight:400">optional</span></label><input class="x-in" name="stock" type="number" min="0" placeholder="e.g. 24">${isPharmacy(u) ? '<label class="block text-xs font-semibold">Expiry date <span style="font-weight:400">optional</span></label><input class="x-in" name="expiry" type="date">' : ''}<button class="x-btn">Save</button><button type="button" onclick="closeModal()">Cancel</button></form>`);
        const f = q('#global-modal-card form'); f.n.value = p.name; f.p.value = p.price; f.c.value = p.category || 'General'; f.cost.value = typeof p.cost === 'number' ? p.cost : ''; f.stock.value = typeof p.stock === 'number' ? p.stock : ''; if (f.expiry) f.expiry.value = p.expiry || '';
        f.onsubmit = e => {
          e.preventDefault(); Object.assign(p, { name: f.n.value.trim(), price: +f.p.value, category: f.c.value });
          if (f.cost.value === '') delete p.cost; else p.cost = Math.max(0, +f.cost.value);
          if (f.stock.value === '') delete p.stock; else p.stock = Math.max(0, +f.stock.value);
          if (f.expiry) { if (f.expiry.value) p.expiry = f.expiry.value; else delete p.expiry; }
          saveDB(); closeModal(); renderProductsPage();
        };
      };
    });
  };
}
// Show which button is chosen
const choose = (b, group) => { document.querySelectorAll(group).forEach(x => x.classList.remove('x-sel')); b.classList.add('x-sel'); };
document.querySelectorAll('.ref-btn.border-burgundy-800, .cat-btn.border-burgundy-800').forEach(b => b.classList.add('x-sel'));
document.addEventListener('click', e => {
  const b = e.target.closest('.ref-btn, .cat-btn'), plan = e.target.closest('.x-plan');
  if (b) choose(b, b.matches('.ref-btn') ? '.ref-btn' : '.cat-btn');
  if (plan) { document.querySelectorAll('.x-plan').forEach(x => x.classList.toggle('hot', x === plan)); }
}, true);
document.addEventListener('input', e => { if (e.target.id === 'custom-category-input') document.querySelectorAll('.cat-btn').forEach(x => x.classList.remove('x-sel')); });
})();
