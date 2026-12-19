// Ex-Rec cloud sync (Supabase).
// The app keeps working from the phone's own storage (so it works offline). This file copies changes
// to Supabase when there is internet, and brings other people's changes (admin approvals, new sign-ups) back.
(() => {
'use strict';
const SB_URL = 'https://cvoekswlelsgnqxgqfyb.supabase.co';
const SB_KEY = 'sb_publishable_e0e3wKdEXC3r0Rc8_NUUAQ_wVBp7KHz';
const ADMIN_EMAIL = 'enebiae@gmail.com';
const DB_KEY = 'exrec_platform_db_v2', META_KEY = 'exrec_cloud_meta_v1', SES_KEY = 'exrec_cloud_session_v1';
const EV_KEY = 'exrec_ref_events_v1', BOARD_KEY = 'exrec_board_v1', OFF_KEY = 'exrec_cloud_offline_v1';
const PAGE = (location.pathname.split('/').pop() || 'index.html').replace(/\.html$/, '') || 'index';
if (PAGE === 'demo') return;

const origSet = Storage.prototype.setItem;
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { origSet.call(localStorage, k, v); return true; } catch (e) { return false; } };
const jget = (k, f) => { try { const v = JSON.parse(lsGet(k)); return v == null ? f : v; } catch (e) { return f; } };

const LISTS = ['receipts', 'announcements', 'agents', 'payouts', 'agentAlerts', 'prizeClaims'];
const ALL_LISTS = ['users'].concat(LISTS);
const PUSHABLE = {
  admin: ['users', 'receipts', 'announcements', 'agents', 'payouts', 'agentAlerts', 'prizeClaims', 'settings'],
  store: ['users', 'userdata', 'receipts', 'agentAlerts'],
  agent: ['agents', 'payouts', 'agentAlerts', 'prizeClaims']
};
const OWN = { store: ['users', 'userdata', 'receipts', 'agentAlerts'], agent: ['agents', 'payouts', 'prizeClaims'], admin: [] };
const VOLATILE = new Set(['remainingSec', 'running', 'lastTick', 'notified']);   // timers: not worth uploading on their own
const PROTECT = { receipts: ['status', 'approvedAt'], agents: ['status', 'code', 'paidOut', 'approvedAt'], payouts: ['status', 'paidAt'], prizeClaims: ['status', 'paidAt'] };

// ------------------------------------------------------------------ small helpers
const hash = s => { let h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); } h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36); };
const stable = o => JSON.stringify(o, (k, v) => VOLATILE.has(k) ? undefined : v);
const scalar = v => v === null || typeof v !== 'object';
const tsOf = o => +String(o && o.id).split('_').pop() || 0;
const toast = (t, m, type) => { try { if (typeof showToast === 'function') showToast(t, m, type || 'info'); } catch (e) {} };
const sha = async s => { try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); } catch (e) { return hash(s); } };
const digits = s => String(s).replace(/\D/g, '');
const authEmail = (id, kind) => {
  id = String(id || '').trim().toLowerCase();
  if (id === 'admin') return ADMIN_EMAIL;
  if (kind === 'admin') return id;
  if (id.includes('@')) return id;
  return digits(id) + (kind === 'agent' ? '@agent.exrec.ng' : '@store.exrec.ng');
};

// ------------------------------------------------------------------ local data
const readDB = () => { const d = jget(DB_KEY, {}) || {}; ALL_LISTS.forEach(k => { if (!Array.isArray(d[k])) d[k] = []; }); return d; };
let internal = 0;
function writeDB(d, notify) {
  const str = JSON.stringify(d);
  if (!lsSet(DB_KEY, str)) { toast('Phone storage full', 'Free some space on your phone so records can be saved.', 'danger'); return false; }
  if (notify) { try { dispatchEvent(new StorageEvent('storage', { key: DB_KEY, newValue: str, storageArea: localStorage })); } catch (e) {} }
  return true;
}
let meta = jget(META_KEY, null) || {};
meta.shadow = meta.shadow || {}; meta.bad = meta.bad || {}; meta.evSent = meta.evSent || {}; meta.approvedNotice = meta.approvedNotice || {};
const saveMeta = () => lsSet(META_KEY, JSON.stringify(meta));
const ses = () => jget(SES_KEY, null);
const role = () => (ses() && ses().role) || null;

// ------------------------------------------------------------------ network
async function api(path, o = {}) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), o.timeout || 25000);
  const h = Object.assign({ apikey: SB_KEY, 'Content-Type': 'application/json' }, o.headers || {});
  if (o.ses) h.Authorization = 'Bearer ' + o.ses.access_token;
  let r;
  try { r = await fetch(SB_URL + path, { method: o.method || 'GET', headers: h, body: o.body == null ? undefined : JSON.stringify(o.body), signal: ctl.signal }); }
  catch (e) { const er = new Error('network'); er.net = true; throw er; }
  finally { clearTimeout(t); }
  if (!r.ok) { let j = null; try { j = await r.json(); } catch (e) {} const er = new Error((j && (j.message || j.msg || j.error_description || j.error)) || ('HTTP ' + r.status)); er.status = r.status; er.body = j; throw er; }
  if (r.status === 204) return null;
  const txt = await r.text(); return txt ? JSON.parse(txt) : null;
}
async function reachable() {
  if (!navigator.onLine) return false;
  try { await api('/auth/v1/health', { timeout: 6000 }); return true; } catch (e) { return !e.net; }
}
function saveSession(r, rl) {
  const u = r.user || {};
  const s = { access_token: r.access_token, refresh_token: r.refresh_token, expires_at: r.expires_at || (Math.floor(Date.now() / 1000) + (r.expires_in || 3600)), uid: u.id || (ses() && ses().uid), email: u.email || (ses() && ses().email), role: rl || (ses() && ses().role) };
  lsSet(SES_KEY, JSON.stringify(s)); return s;
}
let refreshing = null;
async function getSession() {
  const s = ses(); if (!s) return null;
  if (s.expires_at - 90 > Date.now() / 1000 || !navigator.onLine) return s;
  if (!refreshing) refreshing = (async () => {
    try { const r = await api('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh_token } }); return saveSession(r, s.role); }
    catch (e) { if (e.net) return s; if (e.status === 400 || e.status === 401 || e.status === 403) { try { localStorage.removeItem(SES_KEY); } catch (x) {} meta.needLogin = true; saveMeta(); return null; } return s; }
    finally { setTimeout(() => { refreshing = null; }, 0); }
  })();
  return refreshing;
}
const friendly = e => {
  const m = String(e && e.message || '');
  if (e && e.net) return 'No internet. Connect and try again.';
  if (/already registered|already been registered|user_already_exists/i.test(m)) return 'ALREADY';
  if (/invalid login|invalid_credentials/i.test(m)) return 'Wrong phone/email or password.';
  if (/at least \d+ char|weak/i.test(m)) return 'Password must be at least 6 characters.';
  if (/rate limit/i.test(m)) return 'Too many tries. Wait a minute and try again.';
  return m || 'Something went wrong. Try again.';
};
async function signUp(email, pass, rl) {
  const r = await api('/auth/v1/signup', { method: 'POST', body: { email, password: pass } });
  if (!r || !r.access_token) { const er = new Error('Account created, but Supabase still wants email confirmation. Turn off "Confirm email" in Supabase > Authentication > Sign In / Providers > Email.'); throw er; }
  return saveSession(r, rl);
}
async function signIn(email, pass, rl) {
  const r = await api('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password: pass } });
  return saveSession(r, rl);
}

// ------------------------------------------------------------------ Supabase password recovery
function showPasswordRecovery() {
  if (PAGE !== 'index') return;
  const hashText = location.hash.replace(/^#/, '');
  const params = new URLSearchParams(hashText);
  if (params.get('type') !== 'recovery') return;
  const token = params.get('access_token');
  const root = document.createElement('div');
  root.id = 'exrec-password-recovery';
  root.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#12080b;display:flex;align-items:center;justify-content:center;padding:20px;font-family:Arial,sans-serif';
  root.innerHTML = '<form id="exrec-recovery-form" style="background:#fff;color:#222;width:100%;max-width:420px;padding:28px;border-radius:18px;box-sizing:border-box"><h2 style="margin:0 0 8px">Set a new password</h2><p style="color:#555;font-size:14px">Choose a new password for your Ex-Rec account.</p><label style="display:block;margin:18px 0 6px;font-size:13px">New password</label><input id="exrec-new-pass" type="password" minlength="6" required autocomplete="new-password" style="width:100%;box-sizing:border-box;padding:12px;border:1px solid #ccc;border-radius:9px"><label style="display:block;margin:14px 0 6px;font-size:13px">Confirm new password</label><input id="exrec-confirm-pass" type="password" minlength="6" required autocomplete="new-password" style="width:100%;box-sizing:border-box;padding:12px;border:1px solid #ccc;border-radius:9px"><button id="exrec-recovery-submit" type="submit" style="width:100%;margin-top:20px;padding:13px;border:0;border-radius:9px;background:#64152b;color:#fff;font-weight:bold">Update password</button><p id="exrec-recovery-message" role="status" style="font-size:13px;margin:14px 0 0"></p></form>';
  document.body.appendChild(root);
  const form = document.getElementById('exrec-recovery-form');
  const message = document.getElementById('exrec-recovery-message');
  const submit = document.getElementById('exrec-recovery-submit');
  if (!token) {
    message.textContent = 'This recovery link is incomplete or expired. Request a new password recovery email and open the newest link.';
    submit.disabled = true;
    return;
  }
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const password = document.getElementById('exrec-new-pass').value;
    const confirm = document.getElementById('exrec-confirm-pass').value;
    if (password.length < 6) { message.textContent = 'Use at least 6 characters.'; return; }
    if (password !== confirm) { message.textContent = 'The passwords do not match.'; return; }
    submit.disabled = true; submit.textContent = 'Updating…'; message.textContent = '';
    try {
      await api('/auth/v1/user', { method: 'PUT', ses: { access_token: token }, body: { password } });
      history.replaceState(null, '', location.pathname + location.search);
      form.innerHTML = '<h2>Password updated</h2><p>Your password has been changed successfully. You can now close this message and sign in to Ex-Rec.</p><button type="button" id="exrec-recovery-done" style="width:100%;margin-top:16px;padding:13px;border:0;border-radius:9px;background:#64152b;color:#fff;font-weight:bold">Go to sign in</button>';
      document.getElementById('exrec-recovery-done').addEventListener('click', () => root.remove());
    } catch (err) {
      message.textContent = /same_password|different from the old password/i.test(err.message || '') ? 'Choose a different password. This account is already using the password you entered.' : 'Password update failed: ' + (err.message || 'Please request a fresh recovery email and try again.');
      submit.disabled = false; submit.textContent = 'Update password';
    }
  });
}
showPasswordRecovery();

// ------------------------------------------------------------------ snapshot: every record as a cloud document
function splitUser(u) { const p = {}, x = {}; for (const k in u) { if (k === 'pass' || k === '_stub' || u[k] === undefined) continue; (scalar(u[k]) ? p : x)[k] = u[k]; } return { p, x }; }
function snapshot(d, rl, uid) {
  const m = new Map();
  const add = (c, id, data) => m.set(c + ':' + id, { c, id: String(id), data, h: hash(stable(data)) });
  const own = c => (OWN[rl] || []).includes(c);
  (d.users || []).forEach(u => {
    if (!u || u._stub || !u.id) return;
    const { p, x } = splitUser(u);
    if (own('users') && !p._uid && uid) p._uid = uid;
    add('users', u.id, p); add('userdata', u.id, x);
  });
  LISTS.forEach(c => (d[c] || []).forEach(o => {
    if (!o || o._stub || !o.id) return;
    const r = {}; for (const k in o) if (k !== 'pass' && o[k] !== undefined) r[k] = o[k];
    if (own(c) && !r._uid && uid) r._uid = uid;
    add(c, o.id, r);
  }));
  if (rl === 'admin') add('settings', 'global', { shopUrl: d.shopUrl || null, social: d.social || null, portfolioUrl: d.portfolioUrl || null });
  return m;
}
const canPush = (rl, c) => !!rl && (PUSHABLE[rl] || []).includes(c);
function wantsPush(rl, uid, v) {
  if (!canPush(rl, v.c)) return false;
  if (rl === 'admin' && v.c === 'userdata') return false;
  if (rl === 'store' && v.data._uid && v.data._uid !== uid) return false;
  if (meta.shadow[v.c + ':' + v.id] === v.h) return false;
  if (meta.bad[v.c + ':' + v.id] === v.h) return false;
  return true;
}
let pendCache = { raw: null, rl: null, n: 0 };
function pendingCount() {
  const rl = role(); if (!rl) return 0;
  const raw = lsGet(DB_KEY) || '';
  if (pendCache.raw === raw && pendCache.rl === rl) return pendCache.n;
  const s = ses(), snap = snapshot(readDB(), rl, s && s.uid); let n = 0;
  snap.forEach(v => { if (wantsPush(rl, s && s.uid, v)) n++; });
  pendCache = { raw, rl, n }; return n;
}

// ------------------------------------------------------------------ pull (cloud -> phone)
function applyRows(d, rl, rows, snap0) {
  const replaced = [], isDirty = k => { const v = snap0.get(k); return !!v && canPush(rl, v.c) && !(rl === 'admin' && v.c === 'userdata') && meta.shadow[k] !== v.h; };
  let changed = false;
  rows.forEach(row => {
    const c = row.collection, id = row.id, key = c + ':' + id, dirty = isDirty(key);
    if (row.deleted) {
      if (c === 'users') { d.users = d.users.filter(u => u.id !== id); delete meta.shadow['users:' + id]; delete meta.shadow['userdata:' + id]; changed = true; if (d.currentUserId === id) d.currentUserId = null; }
      else if (c !== 'userdata' && c !== 'settings' && Array.isArray(d[c])) { d[c] = d[c].filter(o => o.id !== id); delete meta.shadow[key]; changed = true; }
      return;
    }
    const data = row.data || {};
    if (c === 'settings') { if (!dirty) { ['shopUrl', 'social', 'portfolioUrl'].forEach(k => { if (data[k] != null) d[k] = data[k]; }); replaced.push(key); changed = true; } return; }
    if (c === 'users' || c === 'userdata') {
      let u = d.users.find(x => x.id === id);
      if (!u) { u = { id, products: [], sales: [], expenses: [], goodsIn: [], tvStations: [], dismissedAnnouncements: [] }; d.users.push(u); }
      else if (u._stub) { const i = d.users.indexOf(u); u = { id, products: [], sales: [], expenses: [], goodsIn: [], tvStations: [], dismissedAnnouncements: [] }; d.users[i] = u; }
      if (c === 'users') {
        if (dirty) {                                  // phone has newer edits: keep them, but admin-controlled fields come from the cloud
          const keepTrial = u.trialUsed && !data.trialUsed && u.planName === '7-Day Free Trial';
          if (!keepTrial) ['subscriptionStatus', 'subscriptionExpiry', 'planName', 'trialUsed'].forEach(k => { if (data[k] === undefined) delete u[k]; else u[k] = data[k]; });
          u._uid = data._uid || u._uid; if (data.agentCode) u.agentCode = data.agentCode;
        } else {
          for (const k of Object.keys(u)) if (scalar(u[k])) delete u[k];
          Object.assign(u, data); replaced.push(key);
        }
      } else if (!dirty) {
        for (const k of Object.keys(u)) if (!scalar(u[k])) delete u[k];
        Object.assign(u, data); replaced.push(key);
      }
      if (c === 'users' && data.subscriptionStatus === 'active' && !meta.approvedNotice[id]) {
        meta.approvedNotice[id] = 1; saveMeta();
        toast('Account approved', 'Your Ex-Rec workspace is now active. Save or install this site on your phone so you can reopen it offline.', 'success');
      }
      changed = true; return;
    }
    if (!Array.isArray(d[c])) d[c] = [];
    const i = d[c].findIndex(o => o.id === id), cur = i >= 0 ? d[c][i] : null;
    if (cur && !cur._stub && dirty) {
      const keep = PROTECT[c];
      if (keep) keep.forEach(k => { if (data[k] === undefined) delete cur[k]; else cur[k] = data[k]; });
      changed = true; return;
    }
    const o = Object.assign({}, data);
    if (i >= 0) d[c][i] = o; else d[c].push(o);
    replaced.push(key); changed = true;
  });
  ['receipts', 'announcements', 'payouts', 'agentAlerts', 'prizeClaims'].forEach(c => d[c].sort((a, b) => tsOf(b) - tsOf(a)));
  return { changed, replaced };
}
async function pullAll(s, rl, full) {
  if (full || meta.uid !== s.uid) meta.cursor = null;
  const rows = []; let cur = meta.cursor;
  for (let guard = 0; guard < 400; guard++) {
    let q = '/rest/v1/docs?select=collection,id,data,deleted,updated_at&order=updated_at.asc&limit=100';
    if (cur) q += '&updated_at=gt.' + encodeURIComponent(cur);
    const part = await api(q, { ses: s }) || [];
    rows.push(...part);
    if (part.length) cur = part[part.length - 1].updated_at;
    if (part.length < 100) break;
  }
  const d = readDB();
  if (rl === 'admin' || rl === 'store') { ['users', 'receipts', 'agents'].forEach(k => { d[k] = d[k].filter(o => !o._stub); }); }
  if (!rows.length) { meta.cursor = cur; saveMeta(); return false; }
  const snap0 = snapshot(d, rl, s.uid);
  const res = applyRows(d, rl, rows, snap0);
  const snap1 = snapshot(d, rl, s.uid);
  res.replaced.forEach(k => { const v = snap1.get(k); if (v) meta.shadow[k] = v.h; });
  meta.cursor = cur; saveMeta();
  if (res.changed) writeDB(d, true);
  return res.changed;
}

// ------------------------------------------------------------------ push (phone -> cloud)
async function pushAll(s, rl) {
  const d = readDB(), snap = snapshot(d, rl, s.uid), jobs = [];
  snap.forEach((v, key) => { if (wantsPush(rl, s.uid, v)) jobs.push({ key, h: v.h, row: { collection: v.c, id: v.id, data: v.data, deleted: false } }); });
  if (rl === 'admin') {
    const gone = Object.keys(meta.shadow).filter(k => !snap.has(k) && !k.startsWith('settings:'));
    const total = Object.keys(meta.shadow).length;
    if (gone.length && !(gone.length > 5 && gone.length > total * 0.3)) {      // safety: never mass-delete
      gone.forEach(k => { const i = k.indexOf(':'); jobs.push({ key: k, h: null, del: true, row: { collection: k.slice(0, i), id: k.slice(i + 1), data: {}, deleted: true } }); });
    } else if (gone.length) { gone.forEach(k => delete meta.shadow[k]); saveMeta(); }
  }
  if (!jobs.length) return { ok: true };
  let failed = false;
  const send = async list => {
    await api('/rest/v1/docs?on_conflict=collection,id', { method: 'POST', ses: s, timeout: 90000, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: list.map(j => j.row) });
    list.forEach(j => { if (j.del) delete meta.shadow[j.key]; else meta.shadow[j.key] = j.h; });
    saveMeta();
  };
  let batch = [], size = 0; const batches = [];
  jobs.forEach(j => { const n = JSON.stringify(j.row).length; if (batch.length && (size + n > 900000 || batch.length >= 25)) { batches.push(batch); batch = []; size = 0; } batch.push(j); size += n; });
  if (batch.length) batches.push(batch);
  for (const b of batches) {
    try { await send(b); }
    catch (e) {
      if (e.net) throw e;
      if (e.status === 401) throw e;
      for (const j of b) {                                   // find the one record the cloud refuses
        try { await send([j]); } catch (e2) { if (e2.net) throw e2; if (e2.status === 401) throw e2; if (!j.del) meta.bad[j.key] = j.h; failed = true; console.warn('Cloud refused', j.key, e2.message); }
      }
      saveMeta();
    }
  }
  return { ok: !failed };
}

// ------------------------------------------------------------------ link-open events and public leaderboard
async function syncEvents(s, rl) {
  const ev = jget(EV_KEY, []); if (!Array.isArray(ev)) return;
  const keyOf = e => [e.code, e.kind, e.vid, e.at].join('|');
  let n = 0;
  for (const e of ev) {
    if (n >= 40) break; const k = keyOf(e);
    if (meta.evSent[k] || !e.code || !e.kind || !e.vid) continue;
    await api('/rest/v1/rpc/log_ref_event', { method: 'POST', ses: s, body: { p_code: String(e.code), p_kind: String(e.kind), p_vid: String(e.vid), p_at: Math.round(e.at) } });
    meta.evSent[k] = 1; n++;
  }
  const keys = Object.keys(meta.evSent); if (keys.length > 4000) keys.slice(0, keys.length - 3000).forEach(k => delete meta.evSent[k]);
  if (s && (rl === 'agent' || rl === 'admin') && Date.now() - (meta.evAt || 0) > 45000) {
    const rows = await api('/rest/v1/ref_events?select=code,kind,vid,at&order=at.desc&limit=5000', { ses: s }) || [];
    const have = new Set(ev.map(keyOf)), add = rows.filter(r => !have.has(keyOf(r)));
    if (add.length) lsSet(EV_KEY, JSON.stringify(ev.concat(add).sort((a, b) => a.at - b.at).slice(-5000)));
    add.forEach(r => { meta.evSent[keyOf(r)] = 1; }); meta.evAt = Date.now();
  }
  saveMeta();
}
function mergeBoard(d, b) {
  if (!b) return false;
  const before = JSON.stringify([d.agents, d.users, d.receipts]);
  ['agents', 'users', 'receipts'].forEach(k => { d[k] = (d[k] || []).filter(o => !o._stub); });
  (b.agents || []).forEach(a => { if (!d.agents.some(x => x.id === a.id)) d.agents.push(Object.assign({ phone: '' }, a, { _stub: true })); });
  (b.users || []).forEach(u => { if (!d.users.some(x => x.id === u.id)) d.users.push(Object.assign({}, u, { _stub: true })); });
  (b.receipts || []).forEach(r => { if (!d.receipts.some(x => x.id === r.id)) d.receipts.push(Object.assign({}, r, { _stub: true })); });
  return before !== JSON.stringify([d.agents, d.users, d.receipts]);
}
async function syncBoard(s, rl) {
  if (!(PAGE === 'index' || PAGE === 'agent') || rl === 'admin') return;
  if (Date.now() - (meta.boardAt || 0) < 90000 && jget(BOARD_KEY, null)) return;
  const b = await api('/rest/v1/rpc/public_board', { method: 'POST', ses: s, body: {} });
  lsSet(BOARD_KEY, JSON.stringify(b)); meta.boardAt = Date.now(); saveMeta();
  const d = readDB(); if (mergeBoard(d, b)) writeDB(d, true);
}

// ------------------------------------------------------------------ the sync cycle
let busy = null, again = false, timer = null, online = navigator.onLine, lastFail = false, lastPushAt = 0;
function syncNow(opts) {
  opts = opts || {};
  if (busy) { again = true; return busy; }
  busy = (async () => {
    const s = await getSession(), rl = s && s.role;
    try {
      if (s && rl) {
        if (meta.uid && meta.uid !== s.uid) { meta.uid = s.uid; meta.cursor = null; meta.shadow = {}; }
        meta.uid = s.uid;
        await pullAll(s, rl, opts.full);
        const r = await pushAll(s, rl); lastPushAt = Date.now(); lastFail = !r.ok;
      }
      await syncEvents(s, rl); await syncBoard(s, rl);
      meta.lastOk = Date.now(); online = true; saveMeta();
    } catch (e) {
      if (e.net) online = false;
      else { lastFail = true; console.warn('Sync problem:', e.message); if (e.status === 401 && s) { s.expires_at = 0; lsSet(SES_KEY, JSON.stringify(s)); } }
    } finally { busy = null; pendCache.raw = null; render(); if (again) { again = false; schedule(800); } }
  })();
  return busy;
}
function schedule(ms) { if (timer) return; timer = setTimeout(() => { timer = null; syncNow(); }, ms); }
Storage.prototype.setItem = function (k, v) {
  origSet.call(this, k, v);
  if (this === localStorage && (k === DB_KEY || k === EV_KEY)) { pendCache.raw = null; schedule(Math.max(1500, 12000 - (Date.now() - lastPushAt))); }
};

// ------------------------------------------------------------------ sign-in helpers used by the pages
function wipeLocal() {
  const d = readDB(); ALL_LISTS.forEach(k => { d[k] = []; }); d.currentUserId = null; delete d.adminWorkspace;
  writeDB(d, true); meta.shadow = {}; meta.bad = {}; meta.cursor = null; saveMeta();
}
async function flushPrevious(nextEmail) {
  const s = ses();
  if (s && s.email === nextEmail) return;
  if (s) { await syncNow(); }
  if (pendingCount() > 0) throw new Error('This phone still has records that have not uploaded yet. Sign in to the account you used before (with internet on) so they upload, then switch accounts.');
}
function adopt(s, rl) {
  if ((meta.uid && meta.uid !== s.uid) || (rl === 'admin' && !meta.uid)) wipeLocal();
  meta.uid = s.uid; meta.needLogin = false; lsSet(SES_KEY, JSON.stringify(Object.assign({}, s, { role: rl }))); saveMeta();
}
async function rememberOffline(email, pass, uid) { const o = jget(OFF_KEY, {}); o[email] = { uid, h: await sha(email + '|' + pass) }; lsSet(OFF_KEY, JSON.stringify(o)); }
async function offlineOK(email, pass) { const r = jget(OFF_KEY, {})[email]; return r && r.h === await sha(email + '|' + pass) ? r : null; }

// ------------------------------------------------------------------ status pill, night reminder
let pill, night;
function mkUI() {
  if (pill || !document.body) return;
  pill = document.createElement('div'); pill.id = 'exrec-sync';
  pill.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:75;font:700 11px system-ui,sans-serif;padding:7px 11px;border-radius:999px;color:#fff;box-shadow:0 4px 14px #0004;max-width:78vw;display:none;pointer-events:none';
  night = document.createElement('div'); night.id = 'exrec-night';
  night.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:95;background:#b91c1c;color:#fff;font:700 13px system-ui,sans-serif;padding:10px 14px;display:none;text-align:center';
  night.innerHTML = '<span id="exrec-night-t"></span> <button type="button" style="margin-left:8px;background:#fff;color:#b91c1c;border:0;border-radius:999px;padding:5px 12px;font:800 12px system-ui">Upload now</button>';
  night.querySelector('button').onclick = () => { syncNow().then(() => toast(lastFail || !online ? 'Not uploaded yet' : 'Uploaded', lastFail || !online ? 'Turn on your mobile data or Wi-Fi and try again.' : 'Your records are saved online.', lastFail || !online ? 'warning' : 'success')); };
  document.body.append(pill, night);
}
let hideT;
function render() {
  mkUI(); if (!pill) return;
  const rl = role(), n = pendingCount(), off = !navigator.onLine || !online;
  let txt = '', bg = '#475569';
  if (meta.needLogin && !ses()) { txt = '🔒 Please sign in again (with internet) to keep saving online.'; bg = '#b45309'; }
  else if (!rl) { if (off && PAGE !== 'index') { txt = '📴 Offline'; } }
  else if (off) { txt = '📴 Offline. You can keep working' + (n ? ` · ${n} waiting to upload` : ''); bg = '#b45309'; }
  else if (n > 0) { txt = (lastFail ? '⚠ ' : '⏫ ') + (lastFail ? `${n} not uploaded yet` : `Uploading ${n}…`); bg = lastFail ? '#b91c1c' : '#1d4ed8'; }
  else { txt = '☁ Saved online'; bg = '#15803d'; clearTimeout(hideT); hideT = setTimeout(() => { if (pill.textContent.startsWith('☁')) pill.style.display = 'none'; }, 3500); }
  pill.textContent = txt; pill.style.background = bg; pill.style.display = txt ? 'block' : 'none';
  const hr = new Date().getHours(), old = meta.firstPendingAt && Date.now() - meta.firstPendingAt > 864e5;
  if (n > 0 && !meta.firstPendingAt) { meta.firstPendingAt = Date.now(); saveMeta(); } else if (!n && meta.firstPendingAt) { meta.firstPendingAt = 0; saveMeta(); }
  const showNight = rl === 'store' && n > 0 && (hr >= 19 || hr < 4 || old);
  night.style.display = showNight ? 'block' : 'none';
  if (showNight) { night.querySelector('#exrec-night-t').textContent = off ? `🌙 Turn on your data now. ${n} records from today must upload to the site.` : `🌙 Uploading ${n} records…`; nightNotify(n); }
  const pay = document.getElementById('exrec-offline-pay');
  if (pay) pay.style.display = off ? 'block' : 'none';
}
function nightNotify(n) {
  const day = new Date().toDateString();
  if (meta.nightDay === day || !('Notification' in window) || Notification.permission !== 'granted' || navigator.onLine) return;
  meta.nightDay = day; saveMeta();
  try { navigator.serviceWorker.getRegistration().then(r => r && r.showNotification('Ex-Rec: turn on your data', { body: `${n} records from today are waiting. Turn on data to upload them.`, icon: 'icon-192.png', tag: 'exrec-night' })); } catch (e) {}
}

// ------------------------------------------------------------------ page wiring (after every script has loaded)
function offlineBlock(what) {
  toast('You are offline', `Connect to the internet to ${what}. Your sales records are safe on this phone.`, 'danger');
  try { const el = document.getElementById('exrec-offline-pay'); if (el) el.style.display = 'block'; } catch (e) {}
}
function wire() {
  mkUI(); render();
  addEventListener('offline', () => { online = false; render(); toast('You are offline', 'Keep recording sales. Turn on your data later and they upload automatically. Payments need internet.', 'warning'); });
  addEventListener('online', () => { online = true; render(); if (ses()) toast('Back online', 'Saving your records…', 'success'); syncNow(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow(); });
  const sub = document.getElementById('view-subscription');
  if (sub && !document.getElementById('exrec-offline-pay')) { const n = document.createElement('div'); n.id = 'exrec-offline-pay'; n.style.cssText = 'display:none;margin:0 0 12px;padding:12px 14px;border-radius:16px;background:#fef3c7;color:#92400e;font:700 13px system-ui'; n.textContent = '📴 You are offline. Connect to the internet to pay or send your receipt.'; sub.prepend(n); render(); }

  // ---- payments need internet
  if (typeof submitPaymentReceipt === 'function') {
    const base = submitPaymentReceipt;
    submitPaymentReceipt = async function (e) { e.preventDefault(); if (!(await reachable())) return offlineBlock('send your payment receipt'); const r = base.apply(this, [e]); setTimeout(() => syncNow(), 1500); return r; };
  }
  document.addEventListener('click', async e => {
    const b = e.target.closest && e.target.closest('#rn-send'); if (!b || b.dataset.exOk) return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (!(await reachable())) return offlineBlock('send your renewal receipt');
    b.dataset.exOk = '1'; b.click(); setTimeout(() => { delete b.dataset.exOk; syncNow(); }, 1500);
  }, true);

  // ---- simple password recovery for accounts registered with a real email address
  const forgot = document.getElementById('exrec-forgot-password');
  if (forgot && !forgot.dataset.cloudWired) {
    forgot.dataset.cloudWired = '1';
    forgot.addEventListener('click', async () => {
      const raw = document.getElementById('login-email').value.trim();
      if (!raw.includes('@')) return toast('Email address needed', 'Phone-only accounts cannot receive a reset email. Contact the Ex-Rec administrator to reset that account.', 'warning');
      if (!(await reachable())) return offlineBlock('request a password reset');
      forgot.disabled = true;
      try {
        const redirect = 'https://excellentenebia-lgtm.github.io/Ex-Rec/';
        await api('/auth/v1/recover?redirect_to=' + encodeURIComponent(redirect), { method: 'POST', body: { email: authEmail(raw, 'store') } });
        toast('Check your email', 'If an account exists for that email, Supabase has sent a password-reset link. Open the newest email and choose a new password.', 'success');
      } catch (err) {
        toast('Could not send reset link', friendly(err), 'danger');
      } finally { forgot.disabled = false; }
    });
  }

  // ---- store sign up and sign in
  if (typeof handleSignup === 'function') {
    const base = handleSignup;
    handleSignup = function (e) {
      const p = document.getElementById('signup-pass').value;
      if (p.length < 6) { e.preventDefault(); return toast('Password too short', 'Use at least 6 characters.', 'warning'); }
      if (!navigator.onLine) { e.preventDefault(); return offlineBlock('create your account'); }
      return base.apply(this, arguments);
    };
  }
  if (typeof finishOnboarding === 'function') {
    const base = finishOnboarding;
    finishOnboarding = async function () {
      const u = typeof pendingSignupUser !== 'undefined' ? pendingSignupUser : null; if (!u) return;
      if (!(await reachable())) return offlineBlock('create your account');
      const codeIn = document.querySelector('input[name="code"]'), box = codeIn && codeIn.parentElement;
      if (box && !box.hidden) {                                   // a field-agent code was typed: check it before creating the account
        try { await syncBoard(null, null); } catch (e) {}
        const v = codeIn.value.trim().toUpperCase();
        if (!(db.agents || []).some(a => a.status === 'approved' && a.code === v)) return base();   // original code shows "Code Not Found"
      }
      const em = authEmail(u.email, 'store');
      try {
        await flushPrevious(em);
        const s = await signUp(em, u.pass, 'store');
        adopt(s, 'store'); u._uid = s.uid; await rememberOffline(em, u.pass, s.uid); delete u.pass;
      } catch (err) {
        const m = friendly(err);
        if (m === 'ALREADY') { toast('Account exists', 'This phone/email already has an account. Please sign in.', 'warning'); document.getElementById('onboarding-screen').classList.add('hidden'); document.getElementById('auth-screen').classList.remove('hidden'); if (typeof switchAuthTab === 'function') switchAuthTab('login'); }
        else toast('Could not create account', m, 'danger');
        return;
      }
      base(); syncNow();
    };
  }
  if (typeof handleLogin === 'function') {
    handleLogin = async function (e) {
      e.preventDefault();
      const raw = document.getElementById('login-email').value.trim(), pass = document.getElementById('login-pass').value, em = authEmail(raw, 'store');
      if (em === ADMIN_EMAIL) return toast('Admin', 'Admins sign in on the admin page.', 'warning');
      if (!(await reachable())) {
        const rec = await offlineOK(em, pass), u = rec && (db.users || []).find(x => x._uid === rec.uid && !x.parent && !x._stub);
        if (u) { db.currentUserId = u.id; saveDB(); launchAppForUser(); return toast('Welcome back', `Offline mode: ${u.bizName}`, 'success'); }
        return toast('No internet', 'The first sign-in on a phone needs internet.', 'warning');
      }
      try {
        await flushPrevious(em);
        let s;
        try { s = await signIn(em, pass, 'store'); }
        catch (err) {
          const legacy = (db.users || []).find(x => !x._stub && x.pass === pass && String(x.email).toLowerCase() === raw.toLowerCase());
          if (!legacy || !/invalid login|invalid_credentials/i.test(err.message)) throw err;
          s = await signUp(em, pass, 'store'); legacy._uid = s.uid; delete legacy.pass; saveDB();   // old local-only account: move it to the cloud
        }
        adopt(s, 'store'); await rememberOffline(em, pass, s.uid);
        await syncNow({ full: true });
        const u = (db.users || []).find(x => x._uid === s.uid && !x.parent && !x._stub) || (db.users || []).find(x => x._uid === s.uid && !x._stub);
        if (!u) return toast('No store found', 'This login has no store on it. Check the phone number/email, or register.', 'danger');
        db.currentUserId = u.id; saveDB(); launchAppForUser(); toast('Welcome Back!', `Signed in to ${u.bizName}`, 'success');
      } catch (err) { const m = friendly(err); toast('Login Failed', m === 'ALREADY' ? 'Account problem. Try again.' : m, 'danger'); }
    };
  }

  // ---- admin sign in
  if (PAGE === 'admin' && typeof handleAdminLogin === 'function') {
    handleAdminLogin = async function (e) {
      e.preventDefault();
      const id = document.getElementById('admin-login-id').value.trim(), pass = document.getElementById('admin-login-pass').value, em = authEmail(id, 'admin');
      if (!(await reachable())) return toast('No internet', 'Admin sign-in needs internet so you see live data.', 'danger');
      try {
        await flushPrevious(em);
        const s = await signIn(em, pass, 'admin');
        const yes = await api('/rest/v1/rpc/is_admin', { method: 'POST', ses: s, body: {} });
        if (yes !== true) { try { localStorage.removeItem(SES_KEY); } catch (x) {} throw new Error('This account is not an admin. Finish the last step in supabase-setup.sql.'); }
        adopt(s, 'admin'); toast('Loading live data…', 'One moment.', 'info');
        await syncNow({ full: true });
        sessionStorage.setItem('exrec_admin', '1'); isAdminSession = true; closeModal(); showAdmin();
      } catch (err) { toast('Access Denied', friendly(err), 'danger'); }
    };
    if (sessionStorage.getItem('exrec_admin') === '1' && role() !== 'admin') { sessionStorage.removeItem('exrec_admin'); location.reload(); return; }
  }

  // ---- sub-admin (agent) register and sign in: captured before the old local-only code sees them
  document.addEventListener('submit', async e => {
    const f = e.target; if (!f || !f.elements) return;
    const isReg = f.elements.pic && f.elements.f && f.elements.w, isChk = !isReg && f.elements.p && f.elements.w && f.closest && f.closest('.x-agents, #global-modal-card');
    if (!isReg && !isChk) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const phone = f.elements.p.value.trim(), pass = f.elements.w.value, em = authEmail(phone, 'agent');
    if (!(await reachable())) {
      if (isChk) { const rec = await offlineOK(em, pass), a = rec && (db.agents || []).find(x => x._uid === rec.uid && !x._stub); if (a && a.status === 'approved' && a.code) { localStorage.setItem('exrec_agent_id', a.id); location.href = 'agent.html'; return; } }
      return offlineBlock(isReg ? 'register as a sub-admin' : 'sign in the first time');
    }
    try {
      if (isReg) {
        const file = f.elements.f.files[0]; let photo;
        try { photo = await compressPhoto(f.elements.pic.files[0]); } catch (err) { return toast('Photo Needed', err.message || 'Add your photo.', 'warning'); }
        if (!file) return toast('Receipt needed', 'Attach your ₦500 payment receipt.', 'warning');
        if (file.size > 1.5e6) return toast('File Too Large', 'Upload a receipt under 1.5 MB.', 'warning');
        if (pass.length < 6) return toast('Password too short', 'Use at least 6 characters.', 'warning');
        await flushPrevious(em);
        let s; try { s = await signUp(em, pass, 'agent'); } catch (err) { if (friendly(err) === 'ALREADY') return toast('Already Registered', 'Use the sign-in form below.', 'warning'); throw err; }
        adopt(s, 'agent'); await rememberOffline(em, pass, s.uid);
        const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(file); });
        db.agents.push({ id: 'a_' + Date.now(), _uid: s.uid, name: f.elements.n.value.trim(), location: f.elements.l.value.trim(), phone, photo, fileData: data, status: 'pending', paidOut: 0 });
        saveDB(); f.reset(); await syncNow(); toast('Submitted', 'Admin will verify your payment. Sign in later to check.', 'success');
      } else {
        await flushPrevious(em);
        const s = await signIn(em, pass, 'agent'); adopt(s, 'agent'); await rememberOffline(em, pass, s.uid);
        await syncNow({ full: true });
        const a = (db.agents || []).find(x => x._uid === s.uid && !x._stub);
        if (!a) return toast('Not Found', 'No sub-admin application on this login.', 'danger');
        if (a.status === 'approved' && a.code) { localStorage.setItem('exrec_agent_id', a.id); location.href = 'agent.html'; return; }
        openModal(`<div class="x-card"><h3>${a.name}</h3><p>Status: ${a.status}</p><button class="x-btn" onclick="closeModal()">Close</button></div>`);
      }
    } catch (err) { toast(isReg ? 'Could not register' : 'Not Found', friendly(err), 'danger'); }
  }, true);
}

// ------------------------------------------------------------------ start
// Board stubs (other people's counts for the leaderboard) must never leak into a store's or the admin's own lists.
try {
  const d0 = readDB();
  if (PAGE === 'index' || PAGE === 'agent') { if (role() !== 'admin' && mergeBoard(d0, jget(BOARD_KEY, null))) { lsSet(DB_KEY, JSON.stringify(d0)); if (typeof db !== 'undefined') { db.agents = d0.agents; db.users = d0.users; db.receipts = d0.receipts; } } }
  else if (['users', 'receipts', 'agents'].some(k => d0[k].some(o => o._stub))) { ['users', 'receipts', 'agents'].forEach(k => { d0[k] = d0[k].filter(o => !o._stub); if (typeof db !== 'undefined') db[k] = (db[k] || []).filter(o => !o._stub); }); lsSet(DB_KEY, JSON.stringify(d0)); }
} catch (e) {}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
let lastTick = 0;
setInterval(() => {
  const rl = role();
  const every = rl === 'admin' ? 6000 : rl === 'agent' ? 12000 : rl === 'store' ? (readDB().receipts.some(r => r.status === 'pending') ? 8000 : 25000) : 60000;
  if (!navigator.onLine) { render(); return; }
  if (Date.now() - lastTick >= every - 500 && (document.visibilityState === 'visible' || rl === 'admin')) { lastTick = Date.now(); syncNow(); }
  else render();
}, 3000);
setTimeout(syncNow, 800);
window.ExCloud = { syncNow, reachable, pendingCount, status: () => ({ online, role: role(), pending: pendingCount(), lastOk: meta.lastOk }) };
})();
