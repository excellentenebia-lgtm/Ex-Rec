// Ex-Rec sub-admin pitch tools: printable flyer / WhatsApp status image carrying the agent's code and QR.
// Drawn on a canvas with no outside images, so the PNG can always be saved (even when opened from a file).
(() => {
const SIZES = { flyer: { w: 1240, h: 1754, name: 'flyer-A4' }, status: { w: 1080, h: 1920, name: 'whatsapp-status' } };
const FONT = '"Plus Jakarta Sans", Inter, "Segoe UI", Roboto, Arial, sans-serif';

const wrap = (c, text, maxW) => {
  const out = []; let line = '';
  String(text).split(/\s+/).forEach(w => { const t = line ? line + ' ' + w : w; if (c.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; });
  if (line) out.push(line); return out;
};
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };

function poster(o) {
  const S = SIZES[o.size] || SIZES.flyer, W = S.w, H = S.h, k = W / 1240, tall = H / W > 1.5;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'); c.textBaseline = 'alphabetic';
  const f = (wt, px) => c.font = `${wt} ${Math.round(px * k)}px ${FONT}`;

  // Background
  const g = c.createLinearGradient(0, 0, W * .6, H); g.addColorStop(0, '#9b0a2b'); g.addColorStop(.55, '#800020'); g.addColorStop(1, '#3d000e');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(255,255,255,.05)'; c.beginPath(); c.arc(W * .95, H * .06, 330 * k, 0, 7); c.fill(); c.beginPath(); c.arc(-60 * k, H * .62, 280 * k, 0, 7); c.fill();

  const pad = 90 * k; let y = (tall ? 130 : 100) * k;
  // Wordmark badge
  c.fillStyle = '#fff'; rr(c, pad, y, 74 * k, 74 * k, 20 * k); c.fill();
  c.fillStyle = '#800020'; f(800, 34); c.textAlign = 'center'; c.fillText('Rec.', pad + 37 * k, y + 49 * k);
  c.textAlign = 'left'; c.fillStyle = '#fff'; f(800, 54); c.fillText('Ex-Rec', pad + 96 * k, y + 56 * k);
  y += (tall ? 190 : 170) * k;

  // Headline
  c.fillStyle = '#fff'; f(800, tall ? 104 : 98);
  const head = wrap(c, 'Do you know your shop’s profit today?', W - pad * 2);
  head.forEach(l => { c.fillText(l, pad, y); y += 112 * k; });
  y += 6 * k; c.fillStyle = 'rgba(255,255,255,.88)'; f(600, 38);
  wrap(c, 'Record every sale, expense and debt on your phone. Ex-Rec adds it up for you.', W - pad * 2).forEach(l => { c.fillText(l, pad, y); y += 54 * k; });
  y += (tall ? 40 : 28) * k;

  // Benefits
  ['See your sales and profit every day', 'Know who owes you, and how much', 'Keep track of new stock coming in'].forEach(t => {
    c.fillStyle = '#fbbf24'; c.beginPath(); c.arc(pad + 22 * k, y - 12 * k, 22 * k, 0, 7); c.fill();
    c.strokeStyle = '#4a0012'; c.lineWidth = 6 * k; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(pad + 11 * k, y - 12 * k); c.lineTo(pad + 19 * k, y - 3 * k); c.lineTo(pad + 34 * k, y - 22 * k); c.stroke();
    c.fillStyle = '#fff'; f(700, 40); c.fillText(t, pad + 64 * k, y); y += (tall ? 84 : 74) * k;
  });
  y += (tall ? 26 : 8) * k;

  // White card with QR + code
  const cardH = H - y - (o.footer ? 210 : 150) * k, cardW = W - pad * 2;
  c.save(); c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 40 * k; c.shadowOffsetY = 14 * k; c.fillStyle = '#fff'; rr(c, pad, y, cardW, cardH, 44 * k); c.fill(); c.restore();
  let qy = y + 36 * k;
  c.textAlign = 'center'; c.fillStyle = '#800020'; f(800, 44); c.fillText('Scan to start 7 days FREE', W / 2, qy + 40 * k); qy += 68 * k;
  const qsz = Math.min(cardW - 120 * k, cardH - 330 * k);
  try {
    const q = qrcode(0, 'M'); q.addData(o.link); q.make();
    const n = q.getModuleCount(), cell = qsz / (n + 2), ox = W / 2 - qsz / 2, oy = qy;
    c.fillStyle = '#fff'; c.fillRect(ox, oy, qsz, qsz); c.fillStyle = '#16000a';
    for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) if (q.isDark(r, col)) c.fillRect(Math.floor(ox + (col + 1) * cell), Math.floor(oy + (r + 1) * cell), Math.ceil(cell), Math.ceil(cell));
  } catch (e) {}
  qy += qsz + 56 * k;
  c.fillStyle = '#475569'; f(600, 32); c.fillText('When you sign up, enter my code:', W / 2, qy); qy += 78 * k;
  c.fillStyle = '#800020'; f(800, 84);
  const code = String(o.code).split('').join('\u2009'), spaced = c.measureText(code).width < cardW - 60 * k ? code : String(o.code);
  c.fillText(spaced, W / 2, qy);

  // Footer: prices and agent
  let fy = y + cardH + 62 * k;
  c.fillStyle = '#fff'; f(700, 34); c.fillText('Weekly ₦600  ·  Monthly ₦2,000  ·  Yearly ₦20,000', W / 2, fy);
  if (o.footer) { fy += 56 * k; c.fillStyle = 'rgba(255,255,255,.9)'; f(600, 32); c.fillText(o.footer, W / 2, fy); }
  return cv;
}

const save = (cv, name) => cv.toBlob(b => { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(b), download: name }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, 'image/png');
const print = cv => {
  const fr = document.createElement('iframe'); fr.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
  document.body.appendChild(fr);
  const d = fr.contentWindow.document; d.open(); d.write(`<!doctype html><title>Ex-Rec flyer</title><style>@page{size:A4;margin:0}html,body{margin:0}img{display:block;width:210mm;height:297mm}</style><img src="${cv.toDataURL('image/png')}">`); d.close();
  const img = d.querySelector('img'), go = () => { fr.contentWindow.focus(); fr.contentWindow.print(); setTimeout(() => fr.remove(), 2000); };
  img.complete ? go() : (img.onload = go);
};

window.ExPitch = { poster, save, print, SIZES };
})();
