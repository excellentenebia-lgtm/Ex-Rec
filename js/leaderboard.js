// Animated sub-admin leaderboard: podium, count-up numbers, confetti, sliding rows
(() => {
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const initials = n => String(n).trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '?';
const MEDAL = ['🥇', '🥈', '🥉'], COLORS = ['#fbbf24', '#f472b6', '#60a5fa', '#34d399', '#f87171', '#a78bfa', '#fff'];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

const avatar = n => `<i class="lb-av" style="--h:${hue(n)}">${esc(initials(n))}</i>`;
const tag = e => e.me ? '<em class="lb-you">you</em>' : '';

function confetti(stage) {
  if (still || !stage.isConnected) return;
  const burst = document.createElement('div'); burst.className = 'lb-confetti';
  for (let i = 0; i < 34; i++) {
    const s = document.createElement('s');
    s.style.cssText = `left:${35 + Math.random() * 30}%;background:${COLORS[i % COLORS.length]};--x:${(Math.random() - 0.5) * 220}px;--r:${Math.random() * 720 - 360}deg;animation-delay:${Math.random() * 0.25}s;animation-duration:${1.6 + Math.random() * 1.2}s`;
    burst.appendChild(s);
  }
  stage.appendChild(burst); setTimeout(() => burst.remove(), 3300);
}

function countUp(host) {
  host.querySelectorAll('[data-count]').forEach(n => {
    const to = +n.dataset.count; if (still || to < 2) { n.textContent = to; return; }
    const t0 = performance.now();
    const tick = t => { const p = Math.min(1, (t - t0) / 1100); n.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
}

// entries: [{ name, value, me, prize }] already sorted best first. opts: { unit(n), empty }
function render(host, entries, opts = {}) {
  const unit = opts.unit || (n => ''), top = entries.slice(0, 3), rest = entries.slice(3);
  const order = [1, 0, 2];
  const slot = i => {
    const e = top[i], delay = (i === 0 ? 0.55 : i === 1 ? 0.25 : 0.05) + 's';
    if (!e) return `<div class="lb-place p${i + 1} ghost" style="--d:${delay}"><i class="lb-av">?</i><b class="lb-name">Open spot</b><span class="lb-val">&nbsp;</span><div class="lb-pillar"><span class="lb-medal">${MEDAL[i]}</span></div></div>`;
    return `<div class="lb-place p${i + 1}${e.me ? ' me' : ''}" style="--d:${delay}">${i === 0 ? '<span class="lb-crown">👑</span>' : ''}${avatar(e.name)}<b class="lb-name">${esc(e.name)}${tag(e)}</b><span class="lb-val"><span data-count="${e.value}">0</span> ${esc(unit(e.value))}</span><div class="lb-pillar"><span class="lb-medal">${MEDAL[i]}</span>${e.prize ? `<small>${esc(e.prize)}</small>` : ''}</div></div>`;
  };
  host.classList.add('lb');
  host.innerHTML = `<div class="lb-stage">${order.map(slot).join('')}</div>` +
    (rest.length ? `<div class="lb-rows">${rest.map((e, i) => `<div class="lb-row${e.me ? ' me' : ''}" style="--d:${1.1 + i * 0.07}s"><span class="lb-rank">${i + 4}</span>${avatar(e.name)}<b>${esc(e.name)}${tag(e)}</b><span class="lb-val"><span data-count="${e.value}">0</span> ${esc(unit(e.value))}</span></div>`).join('')}</div>` : '') +
    (!entries.length && opts.empty ? `<p class="lb-empty">${esc(opts.empty)}</p>` : '');
  const stage = host.querySelector('.lb-stage');
  stage.title = 'Tap to celebrate';
  stage.onclick = () => { if (top[0]) confetti(stage); };
  const go = () => { countUp(host); if (top[0]) setTimeout(() => confetti(stage), 900); };
  if (!('IntersectionObserver' in window)) return go();
  host.classList.add('lb-wait');
  const io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { io.disconnect(); host.classList.remove('lb-wait'); go(); } }, { threshold: 0.25 });
  io.observe(host);
}

window.ExLB = { render };
})();
