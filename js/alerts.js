(() => {
const q = s => document.querySelector(s), page = document.body.dataset.page;
const digits = v => v.replace(/\D/g, '');

// Signature Ex-Rec ring
let ac, last = 0;
const unlock = () => { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); };
const ring = (times = 1) => {
  if (!ac) return;
  if (ac.state !== 'running') { ac.resume(); return; }
  if (times === 1 && Date.now() - last < 250) return;
  last = Date.now();
  for (let r = 0; r < times; r++) [1319, 988, 1319, 1661, 1976].forEach((f, i) => {
    const t = ac.currentTime + r * 1.2 + i * 0.13, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + (i === 4 ? 0.45 : 0.12));
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.5);
  });
};
const sw = /^https?:/.test(location.protocol) && navigator.serviceWorker;
if (sw) sw.register('sw.js').catch(() => {});
const notify = async (title, body, extra = {}) => {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const o = { body, icon: 'icon-192.png', badge: 'icon-192.png', vibrate: [200, 100, 200, 100, 400], tag: 'exrec', renotify: true, ...extra };
  try { const reg = sw && await sw.getRegistration(); reg ? reg.showNotification(title, o) : new Notification(title, o); } catch (e) {}
};
window.exNotify = notify; window.exRing = ring;
addEventListener('pointerdown', () => {
  unlock();
  if ('Notification' in window && Notification.permission === 'default' && !localStorage.getItem('exrec_asked')) { localStorage.setItem('exrec_asked', '1'); Notification.requestPermission(); }
});
if ('Notification' in window && Notification.permission === 'denied' && !localStorage.getItem('exrec_denied')) {
  localStorage.setItem('exrec_denied', '1');
  addEventListener('DOMContentLoaded', () => setTimeout(() => showToast('Notifications Blocked', 'Allow notifications for this site in your browser settings to get alerts when the app is in the background.', 'warning'), 1500));
}

// Endless alarm: while any station shows TIME UP, keep ringing until the owner deals with it
const hidden = () => document.hidden || !document.hasFocus();
const expiredTVs = () => { try { const u = page === 'app' && getCurrentUser(); return ((u && u.tvStations) || []).filter(t => t.remainingSec <= 0); } catch (e) { return []; } };
let nextRing = 0, nextPush = 0;
const alarmBeat = () => {
  const ex = expiredTVs();
  if (!ex.length) { nextRing = nextPush = 0; return; }
  const now = Date.now(), names = ex.map(t => t.name).join(', ');
  if (now >= nextRing) { nextRing = now + 3000; ring(2); navigator.vibrate?.([400, 150, 400, 150, 700]); }
  if (now >= nextPush) {
    const first = !nextPush; nextPush = now + 20000;
    if (first || hidden()) notify('🔔 Ex-Rec: ' + names + ' time up!', 'Time is up. Open Ex-Rec to confirm or record it.', { tag: 'exrec-timeup', requireInteraction: true });
  }
};
// Keeps counting while the tab is in the background (same logic as the main timer)
const backgroundTick = () => {
  if (!document.hidden || page !== 'app') return;
  const u = getCurrentUser(); if (!u || !u.tvStations) return;
  let changed = false;
  u.tvStations.forEach(tv => {
    if (!tv.running || tv.remainingSec <= 0) return;
    const passed = Math.floor((Date.now() - (tv.lastTick || Date.now() - 1000)) / 1000);
    if (passed < 1) return;
    tv.lastTick = (tv.lastTick || Date.now() - 1000) + passed * 1000;
    tv.remainingSec = Math.max(0, tv.remainingSec - passed); changed = true;
    if (tv.remainingSec === 0 && !tv.notified) {
      tv.running = false; tv.notified = true;
      showToast(`⏱ ${tv.name} (${tv.console}) Time Exhausted!`, `Player's ${tv.durationMins}-minute session has finished. Tap to confirm.`, 'warning');
      window.exAlarm(`${tv.name} time up!`, `${tv.name} has finished ${tv.durationMins} minutes.`);
    }
  });
  if (changed) { saveDB(); renderTVStations(); }
};
const heartbeat = () => { try { backgroundTick(); alarmBeat(); } catch (e) {} };
try {
  // A worker timer is not slowed down when the tab is hidden
  const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),1000)'], { type: 'text/javascript' })));
  w.onmessage = heartbeat;
} catch (e) { setInterval(heartbeat, 1000); }
window.exAlarm = (title, body) => {
  nextRing = Date.now() + 1200; nextPush = Date.now() + 20000; // the loop above carries on from here
  ring(); navigator.vibrate?.([300, 150, 300, 150, 600]);
  notify('🔔 Ex-Rec: ' + title, body, { tag: 'exrec-timeup', requireInteraction: true });
};
const toast = showToast;
showToast = (t, m, type) => { toast(t, m, type); ring(); if (hidden()) notify('🔔 Ex-Rec: ' + t, m); };

// New messages from Admin (glass cards) also ring and notify
if (page === 'app' && typeof renderUserAnnouncements === 'function') {
  const baseAnn = renderUserAnnouncements; let seen = null;
  renderUserAnnouncements = () => {
    baseAnn();
    const n = document.querySelectorAll('#user-announcement-feed > *').length;
    if (seen !== null && n > seen) { ring(); navigator.vibrate?.([200, 100, 200]); if (hidden()) notify('📢 Ex-Rec: New message', 'You have a new message from Admin.'); }
    seen = n;
  };
}

// Subscription expiry reminders: banner + device notification at 7, 3 and 1 days left
if (page === 'app') {
  const expiryCheck = () => {
    try {
      const u = getCurrentUser(), old = q('#x-expiry-banner');
      const left = u && !isAdminSession && u.subscriptionStatus === 'active' ? Math.ceil((new Date(u.subscriptionExpiry) - Date.now()) / 86400000) : 0;
      if (left < 1 || left > 7) { old && old.remove(); return; }
      const label = left === 1 ? '1 day' : left + ' days', plan = u.planName ? (/plan/i.test(u.planName) ? u.planName : u.planName + ' plan') : 'subscription';
      let b = old;
      if (!b) { b = document.createElement('div'); b.id = 'x-expiry-banner'; q('main')?.prepend(b); }
      b.className = 'ios-glass rounded-2xl px-4 py-3 mb-4 flex items-center justify-between gap-3 border ' + (left === 1 ? 'border-crimson-600' : 'border-amber-500');
      const pend = db.receipts.some(r => r.userId === u.id && r.status === 'pending');
      if (pend) { b.innerHTML = `<p class="text-xs font-semibold">⏳ Your ${plan} ends in ${label}. ✅ Your renewal receipt is under review. We will notify you as soon as it is approved.</p>`; }
      else b.innerHTML = `<p class="text-xs font-semibold">⏳ Your ${plan} ends in ${label}. Renew now so your workspace is not paused.</p><button type="button" class="btn-tactile shrink-0 px-4 py-2 rounded-xl bg-crimson-600 text-white font-bold text-xs" onclick="exRenew()">Renew ${formatNaira(renewPrice(u, renewPlanFor(u)))}</button>`;
      // Notification once at each of 7, 3 and 1 days left (per subscription period)
      const step = left <= 1 ? 1 : left <= 3 ? 3 : 7, key = 'exrec_exp_' + (u.id || u.email) + '_' + u.subscriptionExpiry;
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      const sent = (localStorage.getItem(key) || '').split(',');
      if (sent.includes(String(step))) return;
      localStorage.setItem(key, sent.concat(step).filter(Boolean).join(','));
      notify('⏳ Ex-Rec: Subscription ends in ' + label, 'Renew your plan so your workspace is not paused.', { tag: 'exrec-expiry', requireInteraction: true });
    } catch (e) {}
  };
  window.exExpiryCheck = expiryCheck;
  addEventListener('DOMContentLoaded', () => setTimeout(expiryCheck, 1500));
  setInterval(expiryCheck, 60000);
}

// ---- One-tap renewal: opens a pay-and-upload sheet with the store's current plan already chosen ----
const PLAN_DAYS = { Weekly: 7, Monthly: 31, Yearly: 365 };
const renewPlanFor = u => /weekly/i.test(u.planName || '') ? 'Weekly' : /yearly/i.test(u.planName || '') ? 'Yearly' : 'Monthly';
const renewPrice = (u, plan) => ({ Weekly: u.parent ? 300 : 600, Monthly: u.parent ? 1000 : 2000, Yearly: u.parent ? 10000 : 20000 })[plan];
if (page === 'app') {
  window.exRenew = (preset) => {
    const u = getCurrentUser(); if (!u || isAdminSession) return;
    let plan = preset || renewPlanFor(u);
    if (db.receipts.some(r => r.userId === u.id && r.status === 'pending')) return openModal(`<div class="text-center space-y-4 py-2"><div class="text-4xl">⏳</div><h3 class="font-display font-extrabold text-xl">Receipt already under review</h3><p class="text-sm text-slate-600 dark:text-slate-300">You already sent a payment receipt. We will notify you as soon as it is approved.</p><button type="button" onclick="closeModal()" class="btn-tactile w-full py-3.5 rounded-2xl bg-burgundy-800 text-white font-bold text-sm">OK</button></div>`);
    const draw = () => {
      const price = renewPrice(u, plan), left = Math.ceil((new Date(u.subscriptionExpiry) - Date.now()) / 864e5);
      openModal(`<div class="space-y-4">
        <div><h3 class="font-display font-extrabold text-xl">Renew in 1 minute</h3><p class="text-xs text-slate-500 mt-1">${left > 0 && u.subscriptionStatus === 'active' ? `Your plan ends in ${left} day${left === 1 ? '' : 's'}. Renewing now adds days on top, you lose nothing.` : 'Pay, attach your receipt, and we will reactivate you.'}</p></div>
        <div class="grid grid-cols-3 gap-2">${Object.keys(PLAN_DAYS).map(n => `<button type="button" data-plan="${n}" class="btn-tactile py-3 rounded-2xl text-xs font-bold border ${n === plan ? 'bg-burgundy-800 text-white border-burgundy-800' : 'border-slate-300 dark:border-white/15'}">${n}<br><span class="font-extrabold text-sm">${formatNaira(renewPrice(u, n))}</span></button>`).join('')}</div>
        <div class="p-4 rounded-2xl bg-burgundy-800/5 dark:bg-white/5 space-y-1 text-sm"><p class="text-xs text-slate-500">1. Send <b>${formatNaira(price)}</b> to:</p><p class="font-display font-extrabold text-lg tracking-wide">7025278855</p><p class="text-xs">Opay · Excellent Enebia</p><button type="button" id="rn-copy" class="btn-tactile mt-1 px-4 py-2 rounded-xl bg-burgundy-800 text-white font-bold text-xs">Copy account number</button></div>
        <label class="block text-xs font-bold">2. Attach your transfer receipt (screenshot or photo)<input id="rn-file" type="file" accept="image/*,.pdf" class="mt-2 block w-full text-xs"></label>
        <button type="button" id="rn-send" class="btn-tactile w-full py-3.5 rounded-2xl bg-gradient-to-r from-burgundy-800 to-crimson-600 text-white font-bold text-sm">3. Send receipt for ${formatNaira(price)}</button>
        <button type="button" onclick="closeModal()" class="w-full text-xs text-slate-500 py-1">Not now</button></div>`);
      document.querySelectorAll('[data-plan]').forEach(b => b.onclick = () => { plan = b.dataset.plan; draw(); });
      q('#rn-copy').onclick = () => copyAccountNumber();
      q('#rn-send').onclick = () => {
        const f = q('#rn-file').files[0]; if (!f) return showToast('Attach your receipt', 'Choose the screenshot of your transfer first.', 'warning');
        if (f.size > 2e6) return showToast('File too large', 'Use a receipt image under 2 MB.', 'warning');
        const btn = q('#rn-send'); btn.disabled = true; btn.textContent = 'Sending…';
        const rd = new FileReader();
        rd.onload = () => {
          db.receipts.unshift({ id: 'rcpt_' + Date.now(), userId: u.id, bizName: u.bizName, owner: u.owner, planName: plan + ' Plan', amount: price, fileName: f.name, fileType: f.type, fileData: rd.result, status: 'pending', submittedAt: new Date().toLocaleString() });
          if (u.subscriptionStatus !== 'active') u.subscriptionStatus = 'awaiting_approval';
          saveDB(); updateSubscriptionUI(); window.exExpiryCheck && window.exExpiryCheck();
          openModal(`<div class="text-center space-y-4 py-2"><div class="text-5xl">✅</div><h3 class="font-display font-extrabold text-2xl">Receipt sent!</h3><p class="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">We will verify your <b>${plan} Plan (${formatNaira(price)})</b> within 24 hours. Turn on alerts and we will notify you the moment it is approved.</p>${approvalAlertBtn()}<button type="button" onclick="closeModal()" class="btn-tactile w-full py-3.5 rounded-2xl bg-burgundy-800 text-white font-bold text-sm">Got it</button></div>`);
        };
        rd.onerror = () => { btn.disabled = false; btn.textContent = 'Try again'; };
        rd.readAsDataURL(f);
      };
    };
    draw();
  };
}

// ---- Real notification when the account is approved (device notification + ring + celebration card) ----
const approvalAlertBtn = () => ('Notification' in window && Notification.permission !== 'granted') ? `<button type="button" onclick="enableApprovalAlerts(this)" class="btn-tactile w-full py-3.5 rounded-2xl bg-emerald-600 text-white font-bold text-sm">🔔 Notify me when approved</button>` : '';
window.approvalAlertBtn = approvalAlertBtn;
window.enableApprovalAlerts = async btn => {
  if (!('Notification' in window)) return showToast('Not supported', 'This browser cannot show notifications. Keep the app open to see the approval.', 'warning');
  if (Notification.permission === 'denied') return showToast('Notifications blocked', 'Allow notifications for this site in your browser settings, then tap again.', 'warning');
  const r = await Notification.requestPermission();
  if (r === 'granted') { btn && (btn.remove()); showToast('Alerts on', 'We will notify you when your payment is approved.', 'success'); notify('🔔 Ex-Rec alerts are on', 'You will be notified when your payment is approved.'); }
};
if (page === 'app') {
  const approvalCheck = () => {
    try {
      const u = getCurrentUser(); if (!u || isAdminSession) return;
      const fresh = db.receipts.filter(r => r.userId === u.id && r.status === 'approved' && !localStorage.getItem('exrec_appr_' + r.id) && Date.now() - (r.approvedAt || +String(r.id).split('_')[1] || 0) < 7 * 864e5);
      if (!fresh.length) return;
      fresh.forEach(r => localStorage.setItem('exrec_appr_' + r.id, '1'));
      const r = fresh[0], exp = new Date(u.subscriptionExpiry), first = db.receipts.filter(x => x.userId === u.id && x.status === 'approved').length === fresh.length && !u.trialUsed;
      const title = first ? '✅ Ex-Rec: Account approved!' : '✅ Ex-Rec: Renewal approved!', body = `${r.planName} is active until ${exp.toLocaleDateString()}. Tap to open Ex-Rec.`;
      ring(2); navigator.vibrate?.([200, 100, 200, 100, 500]);
      notify(title, body, { tag: 'exrec-approved', requireInteraction: true });
      if (!hidden()) openModal(`<div class="text-center space-y-4 py-2"><div class="text-5xl">🎉</div><h3 class="font-display font-extrabold text-2xl">${first ? 'Your account is approved!' : 'Renewal approved!'}</h3><p class="text-sm text-slate-600 dark:text-slate-300 leading-relaxed"><b>${r.planName}</b> is now active until <b>${exp.toLocaleDateString()}</b>.</p><button type="button" onclick="closeModal()" class="btn-tactile w-full py-3.5 rounded-2xl bg-gradient-to-r from-burgundy-800 to-crimson-600 text-white font-bold text-sm">Start recording</button></div>`);
    } catch (e) {}
  };
  const baseSub = updateSubscriptionUI;
  updateSubscriptionUI = () => { baseSub(); setTimeout(() => { approvalCheck(); window.exExpiryCheck && window.exExpiryCheck(); }, 0); };
  addEventListener('DOMContentLoaded', () => setTimeout(approvalCheck, 1200));
  setInterval(approvalCheck, 5000);
  addEventListener('visibilitychange', () => { if (!document.hidden) approvalCheck(); });
}

// ---- Sub-admin application approved: tell the applicant on this device ----
if (page === 'index') {
  const agentCheck = () => {
    try {
      const ph = localStorage.getItem('exrec_agent'); if (!ph) return;
      const a = db.agents.find(x => x.phone === ph && x.status === 'approved' && x.code), key = a && 'exrec_agent_appr_' + a.id;
      if (!a || localStorage.getItem(key)) return;
      localStorage.setItem(key, '1'); ring(2); navigator.vibrate?.([200, 100, 200, 100, 500]);
      notify('✅ Ex-Rec: Sub-admin approved!', `Your referral code is ${a.code}. Sign in with your phone number and password to open your dashboard.`, { tag: 'exrec-agent-approved', requireInteraction: true });
      if (!hidden()) openModal(`<div class="text-center space-y-4 py-2"><div class="text-5xl">🎉</div><h3 class="font-display font-extrabold text-2xl">You are approved!</h3><p class="text-sm text-slate-600 dark:text-slate-300">Your sub-admin code is <b class="tracking-widest">${a.code}</b>. Sign in with your phone number and password to open your dashboard.</p><button type="button" onclick="closeModal()" class="btn-tactile w-full py-3.5 rounded-2xl bg-burgundy-800 text-white font-bold text-sm">Great</button></div>`);
    } catch (e) {}
  };
  addEventListener('DOMContentLoaded', () => setTimeout(agentCheck, 1500));
  addEventListener('storage', () => setTimeout(agentCheck, 200));
  setInterval(agentCheck, 5000);
}

// Pharmacy: daily alert for expired and soon-to-expire products
if (page === 'app') {
  const pharmacyExpiry = () => {
    try {
      const u = getCurrentUser();
      if (!u || isAdminSession || !/pharm/i.test(u.category || '')) return;
      const t0 = new Date(getTodayISO()), days = p => Math.round((new Date(p.expiry) - t0) / 864e5);
      const dated = u.products.filter(p => p.expiry), gone = dated.filter(p => days(p) < 0), soon = dated.filter(p => days(p) >= 0 && days(p) <= 30);
      if (!gone.length && !soon.length) return;
      const key = 'exrec_pharmexp_' + u.id + '_' + getTodayISO();
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, '1');
      const names = gone.concat(soon).map(p => p.name), shown = names.slice(0, 3).join(', ') + (names.length > 3 ? ` and ${names.length - 3} more` : '');
      showToast('Expiry Alert', [gone.length && `${gone.length} expired`, soon.length && `${soon.length} expiring within 30 days`].filter(Boolean).join(', ') + ': ' + shown, 'warning');
    } catch (e) {}
  };
  addEventListener('DOMContentLoaded', () => setTimeout(pharmacyExpiry, 2500));
  setInterval(pharmacyExpiry, 3600000);
}

// Shop link
if (page === 'app' && /^https?:/i.test(db.shopUrl || '')) {
  const a = document.createElement('a');
  a.href = db.shopUrl; a.target = '_blank'; a.rel = 'noopener';
  a.className = 'btn-tactile w-full sm:w-auto px-6 py-4 rounded-2xl ios-glass font-bold text-sm text-center'; a.textContent = '🛍 Visit Shop ↗';
  q('#view-dashboard button[onclick*="records"]')?.after(a);
}
if (page === 'admin') {
  const site = [...q('#view-admin').children].find(c => c.textContent.includes('Portfolio link'));
  const f = document.createElement('form'); f.className = 'x-card';
  f.innerHTML = '<h3>Shop (e-commerce) link</h3><input class="x-in" type="url" placeholder="https://..."><button class="x-btn">Save shop link</button>';
  f[0].value = db.shopUrl || '';
  f.onsubmit = e => { e.preventDefault(); db.shopUrl = f[0].value.trim(); saveDB(); showToast('Saved', 'Shop link updated.', 'success'); };
  site.appendChild(f);
}

// Sign up: email and/or phone, simple password with strength bar
if (page !== 'index' || !q('#form-signup')) return;
const id = q('#signup-email'), pass = q('#signup-pass');
id.required = false; id.parentElement.style.display = 'none';
const box = document.createElement('div'); box.className = 'x-card';
box.innerHTML = `<label>Email<input class="x-in" id="x-email" type="email" placeholder="owner@store.com"></label>
<label>Phone number<span class="x-phone"><select class="x-in" id="x-cc">${['🇳🇬 +234','🇬🇭 +233','🇰🇪 +254','🇿🇦 +27','🇺🇬 +256','🇹🇿 +255','🇨🇲 +237','🇺🇸 +1','🇬🇧 +44','🇦🇪 +971','🇮🇳 +91','🇨🇳 +86','🇩🇪 +49','🇫🇷 +33'].map(c => `<option value="${c.split(' ')[1]}">${c}</option>`).join('')}</select><input class="x-in" id="x-phone" type="tel" inputmode="numeric" placeholder="8012345678"></span></label><small>Enter email, phone or both.</small>`;
id.parentElement.after(box);
const email = q('#x-email'), phone = q('#x-phone');
phone.oninput = () => phone.value = digits(phone.value).replace(/^0+/, '').slice(0, 12);
Object.assign(pass, { minLength: 4, placeholder: 'at least 4: a-z, 0-9', autocapitalize: 'none' });
const meter = document.createElement('div'); meter.innerHTML = '<div class="x-bar"><i></i></div><small></small>'; pass.after(meter);
pass.addEventListener('input', () => {
  const v = pass.value = pass.value.toLowerCase().replace(/[^a-z0-9]/g, '');
  const s = v.length < 4 ? 0 : 1 + (v.length >= 6) + (v.length >= 8) + (/[a-z]/.test(v) && /\d/.test(v));
  const [w, c, t] = [['10%','#dc2626','Too short'],['30%','#dc2626','Weak'],['55%','#f59e0b','Fair'],['80%','#84cc16','Good'],['100%','#16a34a','Strong']][s];
  Object.assign(meter.querySelector('i').style, { width: v ? w : 0, background: c }); meter.querySelector('small').textContent = v ? t : '';
});
const signup = handleSignup, login = handleLogin;
handleSignup = async e => {
  e.preventDefault();
  const m = email.value.trim(), p = phone.value ? q('#x-cc').value + phone.value : '';
  const bad = (!m && !p) ? 'Enter an email or phone number.' : (m && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(m)) ? 'That email is not valid.' : (p && phone.value.length < 6) ? 'That phone number is too short.' : pass.value.length < 4 ? 'Password needs at least 4 characters.' : p && db.users.some(u => u.phone === p) ? 'That phone number already has an account.' : '';
  if (bad) return showToast('Check Details', bad, 'warning');
  id.value = m || p; await signup(e);
  if (pendingSignupUser) Object.assign(pendingSignupUser, { phone: p });
};
handleLogin = e => {
  const f = q('#login-email'), pw = q('#login-pass'), v = f.value.trim(), n = digits(v).replace(/^0+/, '');
  const u = db.users.find(u => u.email.toLowerCase() === v.toLowerCase() || (n.length > 5 && !v.includes('@') && u.phone && digits(u.phone).endsWith(n)));
  if (u) { f.value = u.email; if (u.pass !== pw.value) pw.value = pw.value.toLowerCase(); }
  login(e);
};
})();
