(() => {
const DB_KEY = 'exrec_platform_db_v2', SESSION = 'exrec_agent_id';
// Commission tiers: the rate rises slightly once a sub-admin has this many stores that have paid at least once
const TIERS = [{ min: 0, rate: 0.5, name: 'Starter' }, { min: 10, rate: 0.52, name: 'Bronze' }, { min: 20, rate: 0.55, name: 'Silver' }];
const PRIZES = [{ days: 93, label: '3 free months' }, { days: 62, label: '2 free months' }, { days: 31, label: '1 free month' }];
const MEDAL = ['🥇', '🥈', '🥉'];
const root = document.getElementById('ag-root');
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => '₦' + Math.round(Number(n) || 0).toLocaleString();
const EV_KEY = 'exrec_ref_events_v1';
const BANKS = ['Opay', 'Palmpay', 'Moniepoint', 'Kuda', 'GTBank', 'Access Bank', 'Zenith Bank', 'First Bank', 'UBA', 'Fidelity Bank', 'FCMB', 'Union Bank', 'Sterling Bank', 'Stanbic IBTC', 'Wema Bank', 'Polaris Bank', 'Ecobank', 'Keystone Bank', 'Providus Bank', 'Jaiz Bank'];
const events = () => { try { const e = JSON.parse(localStorage.getItem(EV_KEY)); return Array.isArray(e) ? e : []; } catch (e) { return []; } };
const load = () => { try { return JSON.parse(localStorage.getItem(DB_KEY)) || {}; } catch (e) { return {}; } };
const ensure = d => { ['agents', 'users', 'receipts', 'announcements', 'payouts', 'agentAlerts', 'prizeClaims'].forEach(k => d[k] = d[k] || []); return d; };
let db = ensure(load()), raw = localStorage.getItem(DB_KEY);
if (db.darkMode) document.documentElement.classList.add('dark');

const toast = (title, message, type = 'info') => {
  const c = document.getElementById('ios-toast-container'); if (!c) return;
  const t = document.createElement('div');
  t.className = 'ios-glass pointer-events-auto w-full rounded-2xl p-3.5 shadow-xl animate-pop-in border border-burgundy-800/15';
  t.innerHTML = `<p class="font-bold text-sm">${esc(title)}</p><p class="text-xs mt-0.5">${esc(message)}</p>`;
  c.appendChild(t); setTimeout(() => t.remove(), 4200);
};

// Notifications and the signature Ex-Rec ring (same sound as the rest of the app)
let ac;
const unlock = () => { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); };
const ring = () => {
  if (!ac || ac.state !== 'running') return;
  [1319, 988, 1319, 1661, 1976].forEach((f, i) => {
    const t = ac.currentTime + i * 0.13, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + (i === 4 ? 0.45 : 0.12));
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.5);
  });
};
const sw = /^https?:/.test(location.protocol) && navigator.serviceWorker;
if (sw) sw.register('sw.js').catch(() => {});
const notify = async (title, body) => {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const o = { body, icon: 'icon-192.png', badge: 'icon-192.png', vibrate: [200, 100, 200], tag: 'exrec-agent', renotify: true };
  try { const reg = sw && await sw.getRegistration(); reg ? reg.showNotification(title, o) : new Notification(title, o); } catch (e) {}
};
addEventListener('pointerdown', () => {
  unlock();
  if ('Notification' in window && Notification.permission === 'default' && !localStorage.getItem('exrec_asked')) { localStorage.setItem('exrec_asked', '1'); Notification.requestPermission(); }
});

// Data helpers
const me = () => db.agents.find(a => a.id === localStorage.getItem(SESSION) && a.status === 'approved' && a.code);
if (!me()) { location.replace('index.html'); return; }
const mutate = fn => { db = ensure(load()); fn(); localStorage.setItem(DB_KEY, JSON.stringify(db)); raw = localStorage.getItem(DB_KEY); render(); };

const referred = a => db.users.filter(u => u.agentCode === a.code && !u.parent);
const paidReceipts = a => db.receipts.filter(r => r.status === 'approved' && db.users.some(u => u.id === r.userId && u.agentCode === a.code));
// Commission: base 50% (rising with tiers) on each referred store's first two approved payments only
const PAID_LIMIT = 2, storeRoot = u => u.parent || u.id;
const firstTwo = (a, only) => {
  const by = {};
  paidReceipts(a).forEach(r => { const u = db.users.find(x => x.id === r.userId), k = storeRoot(u); if (!only || k === only) (by[k] = by[k] || []).push(r); });
  return Object.values(by).flatMap(l => l.sort((x, y) => payTime(x) - payTime(y)).slice(0, PAID_LIMIT));
};
const payingStores = a => new Set(paidReceipts(a).map(r => storeRoot(db.users.find(x => x.id === r.userId)))).size;
const tierOf = a => { const n = payingStores(a), i = TIERS.reduce((k, t, j) => n >= t.min ? j : k, 0); return { n, i, cur: TIERS[i], next: TIERS[i + 1] || null }; };
const pc = r => +(r * 100).toFixed(2) + '%';
const earned = a => firstTwo(a).reduce((s, r) => s + r.amount * tierOf(a).cur.rate, 0);
const storeEarned = (a, u) => firstTwo(a, u.id).reduce((t, r) => t + r.amount * tierOf(a).cur.rate, 0);
const storePays = (a, u) => paidReceipts(a).filter(r => { const x = db.users.find(y => y.id === r.userId); return x && storeRoot(x) === u.id; }).length;
const payTime = r => r.approvedAt || +String(r.id).split('_')[1] || 0;
const storeStatus = u => {
  if (u.subscriptionStatus === 'active' && new Date(u.subscriptionExpiry) > new Date()) return /free trial/i.test(u.planName) ? 'Trial' : 'Active';
  const had = u.trialUsed || u.subscriptionStatus === 'expired' || u.subscriptionStatus === 'active' || db.receipts.some(r => r.userId === u.id && r.status === 'approved');
  return had ? 'Expired' : 'Not started';
};

// Monthly leaderboard: stores that paid during the month, then amount paid
const mk = t => { const d = new Date(t); return d.getFullYear() * 12 + d.getMonth(); };
const monthName = k => new Date(Math.floor(k / 12), k % 12, 1).toLocaleString('en', { month: 'long', year: 'numeric' });
const board = k => db.agents.filter(a => a.status === 'approved' && a.code).map(a => {
  const rs = paidReceipts(a).filter(r => mk(payTime(r)) === k);
  return { a, stores: new Set(rs.map(r => r.userId)).size, amt: rs.reduce((s, r) => s + r.amount, 0) };
}).filter(x => x.stores > 0).sort((x, y) => y.stores - x.stores || y.amt - x.amt || String(x.a.id).localeCompare(String(y.a.id)));

const link = a => new URL('index.html?ref=' + a.code, location.href).href;
const demoLink = a => new URL('demo.html?ref=' + a.code, location.href).href;
const shareText = a => `Hi! I use Ex-Rec to record my shop sales and expenses. Sign up with my link and my referral code is already filled in: ${link(a)}`;
const demoText = a => `See how Ex-Rec works. Tap the link and try it yourself, it takes 1 minute. Nothing to sign up for: ${demoLink(a)}`;

// Bank details (saved once; admin pays from these)
const bankOk = a => a.bank && /^\d{10}$/.test(a.bank.number || '') && a.bank.name;
const maskNum = n => '••••••' + String(n).slice(-4);
let editBank = false, showPhone = true, posterSize = 'flyer', menuOpen = false, pageId = 'home';
try { pageId = sessionStorage.getItem('exrec_ag_page') || 'home'; } catch (e) {}
const goTo = id => { pageId = id; menuOpen = false; try { sessionStorage.setItem('exrec_ag_page', id); } catch (e) {} render(); scrollTo({ top: 0 }); };
const openGuide = new Set();

// Referral funnel: opened link -> signed up -> started -> paid
const waNumber = u => { let d = String(u.phone || (String(u.email).includes('@') ? '' : u.email)).replace(/\D/g, ''); if (d.startsWith('0')) d = '234' + d.slice(1); else if (d.length === 10) d = '234' + d; return d.length >= 12 ? d : ''; };
const trialDays = u => Math.ceil((new Date(u.subscriptionExpiry) - Date.now()) / 864e5);
const stageOf = (a, u) => {
  const rs = db.receipts.filter(r => db.users.some(x => x.id === r.userId && storeRoot(x) === u.id));
  const paid = rs.some(r => r.status === 'approved'), wait = rs.some(r => r.status === 'pending'), st = storeStatus(u), left = trialDays(u);
  if (paid && st === 'Expired') return { n: 3, key: 'renew', label: 'Paid, now expired', hint: 'Subscription ended. Remind them to renew.', nudge: false };
  if (paid) return { n: 3, key: 'paid', label: 'Paid', hint: 'Paying customer.', nudge: false };
  if (wait) return { n: 2, key: 'wait', label: 'Receipt sent', hint: 'Payment receipt is waiting for admin to approve.', nudge: false };
  if (st === 'Trial') return { n: 2, key: 'trial', label: 'On free trial', hint: `${Math.max(left, 0)} day${left === 1 ? '' : 's'} left. Remind them before it ends.`, nudge: left <= 3, msg: 'trial' };
  if (st === 'Expired') return { n: 2, key: 'lost', label: 'Trial ended, not paid', hint: 'Used the trial but did not pay. This is where most stores drop off.', nudge: true, msg: 'lost' };
  return { n: 1, key: 'new', label: 'Signed up, not started', hint: 'Has not started the free trial yet.', nudge: true, msg: 'new' };
};
const nudgeText = (a, u, s) => {
  const nm = (u.owner || '').split(' ')[0] || 'there', me_ = a.name.split(' ')[0];
  if (s.msg === 'new') return `Hi ${nm}, it's ${me_} from Ex-Rec. I saw you signed up for ${u.bizName} but have not started your 7 days free yet. It takes about 1 minute. Want me to help you start it?`;
  if (s.msg === 'trial') return `Hi ${nm}, it's ${me_} from Ex-Rec. How is ${u.bizName} finding it so far? Your free trial ends soon. Weekly is ₦600, Monthly ₦2,000. Want me to help you continue?`;
  return `Hi ${nm}, it's ${me_} from Ex-Rec. Your free trial for ${u.bizName} has ended. Weekly is ₦600, Monthly ₦2,000. Can I help you continue so you do not lose your records?`;
};
const funnel = a => {
  const ev = events().filter(e => e.code === a.code), uniq = k => new Set(ev.filter(e => e.kind === k).map(e => e.vid)).size;
  const stores = referred(a), st = stores.map(u => ({ u, s: stageOf(a, u) }));
  const signed = stores.length, started = st.filter(x => x.s.n >= 2).length, paid = st.filter(x => x.s.n >= 3).length, opened = Math.max(uniq('link'), signed);
  return { opened, demo: uniq('demo'), signed, started, paid, st };
};

function bankHtml(a) {
  if (bankOk(a) && !editBank) return `<p class="ag-sub">Saved once. Admin pays your commission to this account, so you never have to send it again.</p>
    <div class="ag-bank"><b>${esc(a.bank.bank)}</b><span class="ag-acct">${esc(maskNum(a.bank.number))}</span><small>${esc(a.bank.name)}</small></div>
    <button class="ag-ghost" data-act="bankedit">Change bank details</button>`;
  const known = BANKS.includes((a.bank || {}).bank), cur = a.bank || {};
  return `<p class="ag-sub">Add your account once and admin will pay your commission straight to it. Check the account number carefully: a wrong number sends your money to someone else.</p>
    <form class="ag-bankform" id="ag-bankform" autocomplete="off">
      <label>Bank<select class="x-in" name="bank" required><option value="">Choose your bank</option>${BANKS.map(b => `<option${known && cur.bank === b ? ' selected' : ''}>${b}</option>`).join('')}<option value="__other"${cur.bank && !known ? ' selected' : ''}>Other bank</option></select></label>
      <label id="ag-bank-o" ${cur.bank && !known ? '' : 'hidden'}>Bank name<input class="x-in" name="other" maxlength="30" placeholder="Type your bank name" value="${esc(!known ? cur.bank || '' : '')}"></label>
      <label>Account number<input class="x-in" name="number" inputmode="numeric" maxlength="14" placeholder="10 digits" required value="${esc(cur.number || '')}"></label>
      <label>Account name<input class="x-in" name="name" maxlength="60" placeholder="Name on the account" required value="${esc(cur.name || '')}"></label>
      <p class="ag-sub">Opay, Palmpay and Moniepoint: use your phone number without the first 0.</p>
      <button class="x-btn">Save bank details</button>${bankOk(a) ? '<button type="button" class="ag-ghost" data-act="bankcancel">Cancel</button>' : ''}
    </form>`;
}

function pitchHtml(a) {
  const det = (k, t, body) => `<details data-g="${k}"${openGuide.has(k) ? ' open' : ''}><summary>${t}</summary><div class="ag-g">${body}</div></details>`;
  const guide = [
    det('pitch', '🗣 Your 20-second pitch', `<p>“Oga / Madam, do you know exactly how much your shop made today, and who still owes you? Ex-Rec records every sale, expense and debt on your phone, and adds it all up for you. You can try it free for 7 days.”</p><p class="ag-tip">Say it, then straight away show the demo on your phone. Seeing it works better than explaining it.</p>`),
    det('show', '📱 What to show them (2 minutes)', `<ol><li>Open the <b>demo link</b> on your phone and hand the phone to the shopkeeper.</li><li>Let them tap a product and press <b>Record sale</b>. They see the day’s total change.</li><li>Open <b>Debts</b>. Ask: “How do you remember who owes you now?”</li><li>Show the <b>Today</b> tab: sales, expenses and cash left, with no calculator.</li></ol><p class="ag-tip">Also tell them the daily record can be downloaded as a PDF.</p>`),
    det('obj', '💬 When they say…', `<p><b>“I use a notebook.”</b><br>Great. Ex-Rec does the adding for you, and a phone is harder to lose than a notebook page. Keep both for a week and compare.</p><p><b>“It is too expensive.”</b><br>Weekly is ₦600, Monthly ₦2,000. One forgotten debt costs more than that. And the first 7 days are free.</p><p><b>“I don’t understand phone things.”</b><br>Sit with them and sign them up on the spot. Selling is just tapping the product.</p><p><b>“Let me think about it.”</b><br>“Start the 7 days free now, you lose nothing. I will check on you in 3 days.”</p>`),
    det('close', '✅ How to close and keep them', `<ol><li>Have them sign up using <b>your link or QR code</b>, so your code is filled in automatically.</li><li>Help them choose their shop type and <b>start the 7-day free trial</b> before you leave.</li><li>Check in on <b>day 3</b>: “Did you record today’s sales?” Stores that record every day are the ones that pay.</li><li>On <b>day 6</b> remind them the trial ends tomorrow. Plans: Weekly ₦600, Monthly ₦2,000, Yearly ₦20,000.</li><li>The <b>Referral funnel</b> below shows who needs a nudge and gives you a ready WhatsApp message.</li></ol><p class="ag-tip">You earn ${pc(tierOf(a).cur.rate)} of a store’s first two payments, and the rate rises as more of your stores pay.</p>`),
    det('where', '📍 Where to find stores', `<p>Provision stores, game centres, boutiques, workshops, bakeries, pharmacies, salons: any shop that sells things every day and lets customers owe. Ask the owner, not the attendant.</p>`)
  ].join('');
  return `<section class="ios-glass ag-card" id="ag-pitch"><h2>📣 Pitch tools</h2>
    <h3>How to sell Ex-Rec</h3><div class="ag-guide">${guide}</div>
    <h3>Demo link for the shopkeeper</h3>
    <p class="ag-sub">Opens a sample shop they can try in one tap, with nothing to sign up for. Your code is already inside it.</p>
    <div class="ag-link"><input class="x-in" readonly value="${esc(demoLink(a))}"><button class="ag-ghost" data-act="copydemo">Copy</button></div>
    <div class="ag-row2"><button class="x-btn" data-act="opendemo">▶ Open demo</button><button class="x-btn ag-wa" data-act="wademo">💬 Send on WhatsApp</button></div>
    <h3>Poster / flyer with your code</h3>
    <p class="ag-sub">Print it, stick it up, or post it as a WhatsApp status. It carries your QR code and referral code.</p>
    <div class="ag-seg"><button data-size="flyer" class="${posterSize === 'flyer' ? 'on' : ''}">Print flyer (A4)</button><button data-size="status" class="${posterSize === 'status' ? 'on' : ''}">WhatsApp status</button></div>
    <label class="ag-chk"><input type="checkbox" id="ag-phone" ${showPhone ? 'checked' : ''}> Show my name and phone number on it</label>
    <div class="ag-poster"><canvas id="ag-poster-cv"></canvas></div>
    <div class="ag-row2"><button class="x-btn" data-act="posterdl">⬇ Save image</button>${posterSize === 'flyer' ? '<button class="ag-ghost ag-solid" data-act="posterprint">🖨 Print</button>' : ''}</div></section>`;
}

function funnelHtml(a) {
  const f = funnel(a), top = f.opened, pct = (n, d) => d ? Math.round(n / d * 100) + '%' : '0%';
  const steps = [['👆', 'Opened your link', f.opened, null], ['📝', 'Signed up', f.signed, f.opened], ['🚀', 'Started (trial or receipt)', f.started, f.signed], ['💵', 'Paid', f.paid, f.started]];
  // Biggest leak = the step with the most people lost
  let leak = null; steps.slice(1).forEach((s, i) => { const lost = steps[i][2] - s[2]; if (lost > 0 && (!leak || lost > leak.lost)) leak = { lost, from: steps[i][1], to: s[1], prev: steps[i][2] }; });
  const advice = { 'Signed up': 'Most people open the link but never sign up. Sit with them and sign them up on the spot.', 'Started (trial or receipt)': 'Stores sign up but never start the free trial. Help them start it the same day.', 'Paid': 'Stores try Ex-Rec but do not pay. Check in on day 3 and day 6 of their trial.' };
  const todo = f.st.filter(x => x.s.nudge), rest = f.st.filter(x => !x.s.nudge);
  const row = ({ u, s }) => { const num = waNumber(u); return `<div class="ag-store"><div><b>${esc(u.bizName)}</b><small>${esc(s.hint)}</small></div><div class="ag-right"><span class="ag-pill st-${s.key}">${s.label}</span>${s.nudge && num ? `<button class="ag-nudge" data-nudge="${esc(u.id)}">💬 Nudge</button>` : ''}</div></div>`; };
  return `<section class="ios-glass ag-card" id="ag-funnel"><h2>🔻 Referral funnel</h2>
    <p class="ag-sub">See how far your leads get, and where they drop off.</p>
    <div class="ag-fn">${steps.map(([ic, t, n, prev], i) => `<div class="ag-fs"><div class="ag-fbar" style="--w:${top ? Math.max(n / top * 100, n ? 8 : 0) : 0}%"><span>${ic} ${t}</span><b>${n}</b></div>${prev != null ? `<small>${pct(n, prev)} of ${i === 1 ? 'those who opened' : i === 2 ? 'sign-ups' : 'those who started'}</small>` : ''}</div>`).join('')}</div>
    ${f.demo ? `<p class="ag-sub">🎬 ${f.demo} ${f.demo === 1 ? 'person' : 'people'} also tried your demo.</p>` : ''}
    ${leak ? `<p class="ag-note">📉 Biggest drop: ${leak.lost} of ${leak.prev} did not make it from “${esc(leak.from)}” to “${esc(leak.to)}”. ${advice[leak.to] || ''}</p>` : f.signed ? '<p class="ag-note">👍 Nobody has dropped off so far. Keep it up!</p>' : '<p class="ag-note">Share your link, QR code or demo to get your first lead.</p>'}
    ${todo.length ? `<h3>Follow up now (${todo.length})</h3>${todo.map(row).join('')}` : ''}
    ${rest.length ? `<h3>${todo.length ? 'Everyone else' : 'Your stores'} (${rest.length})</h3>${rest.map(row).join('')}` : ''}</section>`;
}

function drawPoster() {
  const cv = document.getElementById('ag-poster-cv'), a = me(); if (!cv || !a || !window.ExPitch) return;
  const out = ExPitch.poster({ size: posterSize, code: a.code, link: link(a), footer: showPhone ? `${a.name}${a.phone ? '  ·  ' + a.phone : ''}` : '' });
  cv.width = out.width; cv.height = out.height; cv.getContext('2d').drawImage(out, 0, 0);
}

function render() {
  const a = me(); if (!a) { location.replace('index.html'); return; }
  const tier = tierOf(a), earn = earned(a), pending = Math.max(0, earn - (a.paidOut || 0)), stores = referred(a);
  const open = db.payouts.find(p => p.agentId === a.id && p.status === 'requested');
  const hist = db.payouts.filter(p => p.agentId === a.id).sort((x, y) => (y.paidAt || y.requestedAt) - (x.paidAt || x.requestedAt));
  const legacy = (a.paidOut || 0) - hist.filter(p => p.status === 'paid').reduce((s, p) => s + p.amount, 0);
  const alerts = db.agentAlerts.filter(x => x.agentId === a.id).sort((x, y) => y.at - x.at).slice(0, 30);
  const unread = alerts.filter(x => !x.seen).length;
  const nowK = mk(Date.now()), cur = board(nowK), prev = board(nowK - 1), pos = cur.findIndex(x => x.a.id === a.id);
  const won = prev.slice(0, 3).findIndex(x => x.a.id === a.id), claim = db.prizeClaims.find(c => c.agentId === a.id && c.month === nowK - 1);

  const rows = (list, fn, empty) => list.length ? list.map(fn).join('') : `<p class="ag-empty">${empty}</p>`;
  const PAGES = [['home', '🏠', 'Overview'], ['bank', '🏦', 'Bank details'], ['share', '🔗', 'Share link & QR'], ['pitch', '📣', 'Pitch tools'], ['funnel', '🔻', 'Referral funnel'], ['stores', '🏪', 'My stores'], ['alerts', '🔔', 'Alerts'], ['payouts', '💵', 'Payouts'], ['board', '🏆', 'Leaderboard']];
  if (!PAGES.some(x => x[0] === pageId)) pageId = 'home';
  const badge = { alerts: unread || '', stores: stores.length || '', payouts: open ? '1' : '' };
  const tiles = [['share', '🔗', 'Share your link'], ['pitch', '📣', 'Pitch tools'], ['funnel', '🔻', 'Referral funnel'], ['bank', '🏦', bankOk(a) ? 'Bank details' : 'Add bank details']];
  const S = {
    home: `<div class="ag-hello"><span class="ag-tag">SUB-ADMIN</span>${a.photo ? `<img src="${a.photo}" alt="" style="width:64px;height:64px;border-radius:50%;object-fit:cover;margin-bottom:6px">` : ''}<h1>Hi, ${esc(a.name.split(' ')[0])} 👋</h1><p>Your code <b class="ag-code">${esc(a.code)}</b></p></div>
    <section class="ios-glass ag-card"><div class="ag-stats">
    <div><small>Total earned</small><b>${fmt(earn)}</b></div>
    <div><small>Pending</small><b class="ag-warn">${fmt(pending)}</b></div>
    <div><small>Paid</small><b class="ag-ok">${fmt(a.paidOut)}</b></div></div>
    <p class="ag-sub">You earn ${pc(tier.cur.rate)} on each referred store's first two payments.</p>
    <div class="ag-tier"><div class="ag-tier-h"><b>${tier.cur.name} tier · ${pc(tier.cur.rate)}</b><span>${tier.n} paying store${tier.n === 1 ? '' : 's'}</span></div>
      ${tier.next ? `<div class="ag-tier-bar"><i style="width:${Math.min(100, Math.round((tier.n - tier.cur.min) / (tier.next.min - tier.cur.min) * 100))}%"></i></div><small>${tier.next.min - tier.n} more paying store${tier.next.min - tier.n === 1 ? '' : 's'} to reach ${tier.next.name} (${pc(tier.next.rate)}). The higher rate applies to all your earnings.</small>` : '<small>🏅 Top tier reached. Thank you for growing Ex-Rec!</small>'}
      <div class="ag-tiers">${TIERS.map((t, i) => `<span class="${i <= tier.i ? 'on' : ''}">${t.name}<b>${pc(t.rate)}</b><small>${t.min ? t.min + '+ paying' : 'start'}</small></span>`).join('')}</div></div>
    ${open ? `<p class="ag-note">💰 Payout of ${fmt(open.amount)} requested on ${new Date(open.requestedAt).toLocaleDateString()}. Waiting for admin to pay.</p>` : ''}
    <button class="x-btn" data-act="${!open && pending > 0 && !bankOk(a) ? 'needbank' : 'request'}" ${pending <= 0 || open ? 'disabled' : ''}>${open ? 'Payout requested' : !bankOk(a) && pending > 0 ? 'Add bank details to request payout' : 'Request payout' + (pending > 0 ? ' (' + fmt(pending) + ')' : '')}</button></section>
  <div class="ag-tiles">${tiles.map(([k, ic, t]) => `<button type="button" class="ios-glass ag-tilebtn" data-go="${k}"><span>${ic}</span><b>${t}</b></button>`).join('')}</div>`,
    bank: `  <section class="ios-glass ag-card" id="ag-bank"><h2>🏦 My bank details</h2>${bankHtml(a)}</section>`,
    share: `  <section class="ios-glass ag-card"><h2>Share your link</h2>
    <p class="ag-sub">Anyone who signs up from your link or QR code gets your code filled in automatically.</p>
    <div class="ag-link"><input class="x-in" readonly value="${esc(link(a))}"><button class="ag-ghost" data-act="copy">Copy</button></div>
    <button class="x-btn ag-wa" data-act="wa">💬 Share on WhatsApp</button>
    <div class="ag-qr" id="ag-qr"></div></section>`,
    pitch: `${pitchHtml(a)}`,
    funnel: `${funnelHtml(a)}`,
    alerts: `  <section class="ios-glass ag-card"><h2>Alerts ${unread ? `<span class="ag-badge">${unread}</span>` : ''}</h2>
    ${rows(alerts, x => `<div class="ag-alert ${x.seen ? '' : 'new'}"><span>${x.type === 'paid' ? '💵' : '🎉'}</span><div><b>${esc(x.title)}</b><p>${esc(x.text)}</p><small>${new Date(x.at).toLocaleString()}</small></div></div>`, 'No alerts yet. You will be notified here when someone signs up with your code or a referral pays.')}
    ${unread ? '<button class="ag-ghost" data-act="seen">Mark all as read</button>' : ''}</section>`,
    stores: `  <section class="ios-glass ag-card"><h2>My referred stores (${stores.length})</h2>
    ${rows(stores, u => { const s = storeStatus(u); return `<div class="ag-store"><div><b>${esc(u.bizName)}</b><small>${esc(u.location || '')}${u.planName && s !== 'Not started' ? ' · ' + esc(u.planName) : ''}</small></div><div class="ag-right"><span class="ag-pill ${s.replace(' ', '-').toLowerCase()}">${s}</span><small>You earned ${fmt(storeEarned(a, u))} · ${Math.min(storePays(a, u), PAID_LIMIT)}/${PAID_LIMIT} paid payments</small></div></div>`; }, 'No stores yet. Share your link to get your first one.')}
    ${stores.length ? '<button class="ag-ghost" data-act="csv">⬇ Download referral log</button>' : ''}</section>`,
    payouts: `  <section class="ios-glass ag-card"><h2>Payout history</h2>
    ${rows(hist, p => `<div class="ag-store"><div><b>${fmt(p.amount)}</b><small>${p.status === 'paid' ? 'Paid on ' + new Date(p.paidAt).toLocaleDateString() + (p.bank ? ' to ' + esc(p.bank.bank) + ' ' + esc(maskNum(p.bank.number)) : '') : 'Requested on ' + new Date(p.requestedAt).toLocaleDateString()}</small></div><span class="ag-pill ${p.status === 'paid' ? 'active' : 'trial'}">${p.status === 'paid' ? 'Paid' : 'Requested'}</span></div>`, legacy > 0.5 ? '' : 'No payouts yet.')}
    ${legacy > 0.5 ? `<div class="ag-store"><div><b>${fmt(legacy)}</b><small>Earlier payments</small></div><span class="ag-pill active">Paid</span></div>` : ''}</section>`,
    board: `  <section class="ios-glass ag-card"><h2>🏆 Monthly leaderboard</h2>
    <p class="ag-sub">Ranked by stores that paid during the month. Prize for the top three: free Ex-Rec months for any store you choose, your own or a store you want to gift.</p>
    <div class="ag-prizes">${PRIZES.map((p, i) => `<span>${MEDAL[i]} ${p.label}</span>`).join('')}</div>
    <h3>${monthName(nowK)} so far</h3><div id="ag-lb"></div>
    ${pos > 2 ? `<p class="ag-note">You are #${pos + 1}. ${cur[2].stores - cur[pos].stores + 1} more paying store${cur[2].stores - cur[pos].stores ? 's' : ''} would put you in the top three.</p>` : pos >= 0 ? `<p class="ag-note">You are #${pos + 1}. Keep going!</p>` : ''}
    ${prev.length ? `<h3>${monthName(nowK - 1)} winners</h3><div id="ag-lbp"></div>` : ''}
    ${won >= 0 ? (claim ? `<p class="ag-note">${claim.status === 'granted' ? '✅ Your prize was added to ' : '⏳ Prize claimed for '}<b>${esc(claim.bizName)}</b>${claim.status === 'granted' ? '.' : '. Admin will add it soon.'}</p>` : `<button class="x-btn" data-act="claim">🎁 Claim your ${PRIZES[won].label}</button>`) : ''}</section>`
  };
  const cur_ = PAGES.find(x => x[0] === pageId);
  root.innerHTML = `
  <header class="ag-bar"><button type="button" class="ag-burger" data-menu="open" aria-label="Open menu">☰</button><div class="ag-bar-t"><small>SUB-ADMIN</small><b>${cur_[1]} ${cur_[2]}</b></div><span class="ag-codechip">${esc(a.code)}</span></header>
  <div class="ag-scrim ${menuOpen ? 'on' : ''}" data-menu="close"></div>
  <aside class="ag-drawer ios-glass ${menuOpen ? 'on' : ''}" aria-label="Menu">
    <div class="ag-dh"><div class="ag-logo">Rec.</div><span>Ex-Rec Menu</span><button type="button" class="ag-x" data-menu="close" aria-label="Close menu">✕</button></div>
    <div class="ag-me"><b>${esc(a.name)}</b><small>Code ${esc(a.code)} · ${tier.cur.name} ${pc(tier.cur.rate)}</small></div>
    <nav>${PAGES.map(([k, ic, t]) => `<button type="button" class="${k === pageId ? 'on' : ''}" data-go="${k}"><span>${ic}</span><em>${t}</em>${badge[k] ? `<i>${badge[k]}</i>` : ''}</button>`).join('')}</nav>
    <div class="ag-df"><button type="button" data-act="out">↩ Log out</button></div>
  </aside>
  <div class="ag-page">${S[pageId]}</div>`;

  const lbu = n => n === 1 ? 'paying store' : 'paying stores';
  const lbEl = document.getElementById('ag-lb'); if (lbEl) ExLB.render(lbEl, cur.slice(0, 10).map((x, i) => ({ name: x.a.name, value: x.stores, me: x.a.id === a.id, prize: PRIZES[i] && PRIZES[i].label })), { unit: lbu, empty: 'No paying stores yet this month. Be the first.' });
  const lp = document.getElementById('ag-lbp'); if (lp) ExLB.render(lp, prev.slice(0, 3).map((x, i) => ({ name: x.a.name, value: x.stores, me: x.a.id === a.id, prize: PRIZES[i].label })), { unit: lbu });
  try { const q = qrcode(0, 'M'); q.addData(link(a)); q.make(); document.getElementById('ag-qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 3, scalable: true }); } catch (e) {}
  drawPoster();
  if (document.fonts && document.fonts.load) Promise.all([document.fonts.load('800 40px "Plus Jakarta Sans"'), document.fonts.load('700 40px "Plus Jakarta Sans"')]).then(drawPoster, () => {});
}

// Menu and page navigation
root.addEventListener('click', e => {
  const g = e.target.closest('[data-go]'); if (g) return goTo(g.dataset.go);
  const m = e.target.closest('[data-menu]'); if (m) { menuOpen = m.dataset.menu === 'open'; render(); }
});
addEventListener('keydown', e => { if (e.key === 'Escape' && menuOpen) { menuOpen = false; render(); } });

// Buttons
root.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = me(), act = b.dataset.act;
  if (act === 'out') { localStorage.removeItem(SESSION); location.href = 'index.html'; }
  if (act === 'needbank') { editBank = true; goTo('bank'); toast('Add your bank details', 'Save them once, then you can request payouts.', 'info'); return; }
  if (act === 'bankedit') { editBank = true; render(); return; }
  if (act === 'bankcancel') { editBank = false; render(); return; }
  if (act === 'copydemo') navigator.clipboard?.writeText(demoLink(a)).then(() => toast('Demo link copied', 'Send it to a shopkeeper so they can try Ex-Rec.', 'success'), () => { b.previousElementSibling.select(); toast('Copy it manually', 'Select the link and copy it.', 'warning'); });
  if (act === 'opendemo') window.open(demoLink(a), '_blank', 'noopener');
  if (act === 'wademo') window.open('https://wa.me/?text=' + encodeURIComponent(demoText(a)), '_blank', 'noopener');
  if (act === 'posterdl') { const cv = ExPitch.poster({ size: posterSize, code: a.code, link: link(a), footer: showPhone ? `${a.name}${a.phone ? '  ·  ' + a.phone : ''}` : '' }); ExPitch.save(cv, `ex-rec-${ExPitch.SIZES[posterSize].name}-${a.code}.png`); }
  if (act === 'posterprint') ExPitch.print(ExPitch.poster({ size: 'flyer', code: a.code, link: link(a), footer: showPhone ? `${a.name}${a.phone ? '  ·  ' + a.phone : ''}` : '' }));
  if (act === 'copy') navigator.clipboard?.writeText(link(a)).then(() => toast('Link copied', 'Paste it anywhere to share.', 'success'), () => { b.previousElementSibling.select(); toast('Copy it manually', 'Select the link and copy it.', 'warning'); });
  if (act === 'wa') window.open('https://wa.me/?text=' + encodeURIComponent(shareText(a)), '_blank', 'noopener');
  if (act === 'seen') mutate(() => db.agentAlerts.forEach(x => { if (x.agentId === a.id) x.seen = true; }));
  if (act === 'request') mutate(() => {
    const ag = db.agents.find(x => x.id === a.id), due = Math.max(0, earned(ag) - (ag.paidOut || 0));
    if (due <= 0 || db.payouts.some(p => p.agentId === ag.id && p.status === 'requested')) return;
    if (!bankOk(ag)) return toast('Add your bank details', 'Save your bank account first so admin knows where to pay you.', 'warning');
    db.payouts.unshift({ id: 'pay_' + Date.now(), agentId: ag.id, amount: due, status: 'requested', requestedAt: Date.now(), paidAt: null, bank: { bank: ag.bank.bank, number: ag.bank.number, name: ag.bank.name } });
    toast('Payout requested', `${fmt(due)} requested. Admin has been notified in the dashboard.`, 'success');
  });
  if (act === 'csv') {
    const cell = v => '"' + String(v || '').replace(/^([=+\-@])/, '\t$1').replace(/"/g, '""') + '"';
    const rows = [['Store name', 'Location', 'Phone number', 'Plan chosen', 'Status', 'Registered']].concat(referred(a).map(u => [u.bizName, u.location, u.phone || (String(u.email).includes('@') ? '' : u.email), u.planName, storeStatus(u), new Date(+String(u.id).split('_')[1]).toLocaleString()]));
    const l = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' })), download: `referrals-${a.code}.csv` });
    l.click();
  }
  if (act === 'claim') {
    const k = mk(Date.now()) - 1, i = board(k).slice(0, 3).findIndex(x => x.a.id === a.id); if (i < 0) return;
    const m = document.createElement('div'); m.className = 'ag-modal';
    m.innerHTML = `<form class="ios-glass ag-card"><h2>🎁 Claim ${PRIZES[i].label}</h2><p class="ag-sub">Enter the sign-in email or phone of the Ex-Rec store account that should receive it. It can be your own store or one you want to gift.</p><input class="x-in" name="s" placeholder="Store email or phone" required><button class="x-btn">Claim</button><button type="button" class="ag-ghost" data-close>Cancel</button></form>`;
    document.body.appendChild(m);
    m.onclick = ev => { if (ev.target === m || ev.target.hasAttribute('data-close')) m.remove(); };
    m.querySelector('form').onsubmit = ev => {
      ev.preventDefault();
      const v = ev.target.s.value.trim().toLowerCase(), fresh = ensure(load());
      const dg = v.replace(/\D/g, '').replace(/^0+/, ''), u = fresh.users.find(x => !x.parent && (String(x.email).toLowerCase() === v || (dg.length > 5 && !v.includes('@') && String(x.phone || x.email).replace(/\D/g, '').endsWith(dg))));
      if (!u) return toast('Account not found', 'Check the email or phone the store signs in with.', 'danger');
      m.remove();
      mutate(() => { if (!db.prizeClaims.some(c => c.agentId === a.id && c.month === k)) db.prizeClaims.unshift({ id: 'prz_' + Date.now(), agentId: a.id, agentName: a.name, month: k, monthLabel: monthName(k), rank: i + 1, days: PRIZES[i].days, label: PRIZES[i].label, userId: u.id, bizName: u.bizName, status: 'pending', claimedAt: Date.now() }); });
      toast('Prize claimed', 'Admin will add it to ' + u.bizName + '.', 'success');
    };
  }
});

// Bank form, poster options, guide state, WhatsApp nudges
root.addEventListener('change', e => {
  const t = e.target;
  if (t.name === 'bank') { const o = document.getElementById('ag-bank-o'); o.hidden = t.value !== '__other'; if (!o.hidden) o.querySelector('input').focus(); }
  if (t.id === 'ag-phone') { showPhone = t.checked; drawPoster(); }
});
root.addEventListener('click', e => {
  const sz = e.target.closest('[data-size]'); if (sz) { posterSize = sz.dataset.size; render(); return; }
  const n = e.target.closest('[data-nudge]'); if (!n) return;
  const a = me(), u = db.users.find(x => x.id === n.dataset.nudge); if (!a || !u) return;
  const s = stageOf(a, u), num = waNumber(u); if (!num) return toast('No phone number', 'This store did not sign up with a phone number.', 'warning');
  window.open(`https://wa.me/${num}?text=${encodeURIComponent(nudgeText(a, u, s))}`, '_blank', 'noopener');
});
root.addEventListener('toggle', e => { const d = e.target; if (d.dataset && d.dataset.g) d.open ? openGuide.add(d.dataset.g) : openGuide.delete(d.dataset.g); }, true);
root.addEventListener('submit', e => {
  if (e.target.id !== 'ag-bankform') return; e.preventDefault();
  const f = e.target.elements, a = me(), bank = f.bank.value === '__other' ? f.other.value.trim() : f.bank.value, number = f.number.value.replace(/\s/g, ''), name = f.name.value.trim().replace(/\s+/g, ' ');
  if (!bank) return toast('Choose your bank', 'Pick your bank from the list, or choose Other bank and type it.', 'warning');
  if (!/^\d{10}$/.test(number)) return toast('Check the account number', /^0\d{10}$/.test(number) ? 'That is 11 digits. For Opay, Palmpay and Moniepoint remove the first 0 from your phone number.' : 'It must be exactly 10 digits.', 'warning');
  if (name.length < 3) return toast('Add the account name', 'Type the name exactly as it shows on the account.', 'warning');
  const changed = !a.bank || a.bank.number !== number || a.bank.bank !== bank;
  editBank = false;
  mutate(() => { const ag = db.agents.find(x => x.id === a.id); ag.bank = { bank, number, name, updatedAt: changed ? Date.now() : (ag.bank && ag.bank.updatedAt) || Date.now() }; });
  toast('Bank details saved', 'Admin will pay your commission to this account.', 'success');
});

// New alerts: sound and phone notification while this page is open
const known = new Set(db.agentAlerts.map(x => x.id));
let evRaw = localStorage.getItem(EV_KEY), held = false;
const typing = () => { const x = document.activeElement; return x && root.contains(x) && /^(INPUT|SELECT|TEXTAREA)$/.test(x.tagName) && !x.readOnly && x.type !== 'checkbox'; };
addEventListener('focusout', () => { if (held) setTimeout(() => { if (!typing()) { held = false; render(); } }, 120); });
const refresh = () => {
  const now = localStorage.getItem(DB_KEY), ev = localStorage.getItem(EV_KEY); if (now === raw && ev === evRaw) return;
  raw = now; evRaw = ev; db = ensure(load()); const a = me(); if (!a) return location.replace('index.html');
  db.agentAlerts.filter(x => x.agentId === a.id && !known.has(x.id)).forEach(x => { known.add(x.id); notify(x.title, x.text); ring(); toast(x.title, x.text, 'success'); });
  if (typing()) { held = true; return; }
  render();
};
addEventListener('storage', e => { if (e.key === DB_KEY || e.key === EV_KEY) refresh(); });
setInterval(refresh, 4000);
render();
})();
