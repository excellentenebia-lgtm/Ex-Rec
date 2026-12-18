// Registers the offline worker and shows an "Install app" button when the browser allows it
(() => {
  if (/^https?:/.test(location.protocol) && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  let ev;
  addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); ev = e;
    if (matchMedia('(display-mode: standalone)').matches || document.getElementById('x-install')) return;
    const b = document.createElement('button');
    b.id = 'x-install'; b.type = 'button'; b.textContent = '⬇ Install app';
    b.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:16px;z-index:80;padding:12px 20px;border-radius:999px;background:#800020;color:#fff;font:700 13px system-ui;box-shadow:0 8px 24px #0004;border:0';
    b.onclick = () => { b.remove(); ev.prompt(); ev = null; };
    document.body.appendChild(b);
  });
  addEventListener('appinstalled', () => document.getElementById('x-install')?.remove());
})();
