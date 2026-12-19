// Offline app setup and post-approval save-to-device prompt.
(() => {
  if (/^https?:/.test(location.protocol) && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  let installEvent = null, button = null;
  const approved = () => {
    try {
      const db = JSON.parse(localStorage.getItem('exrec_platform_db_v2') || '{}');
      const u = (db.users || []).find(x => x.id === db.currentUserId);
      return !!u && u.subscriptionStatus === 'active' && new Date(u.subscriptionExpiry) > new Date();
    } catch (e) { return false; }
  };
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const showSave = () => {
    if (!approved() || standalone() || button || !document.body) return;
    button = document.createElement('button');
    button.id = 'x-install'; button.type = 'button';
    button.textContent = installEvent ? '⬇ Save Ex-Rec to phone' : '☆ Bookmark Ex-Rec';
    button.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:16px;z-index:80;padding:12px 20px;border-radius:999px;background:#800020;color:#fff;font:700 13px system-ui;box-shadow:0 8px 24px #0004;border:0';
    button.onclick = async () => {
      if (installEvent) {
        const e = installEvent; installEvent = null;
        try { await e.prompt(); } catch (x) {}
        button?.remove(); button = null;
      } else {
        const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
        const android = /android/i.test(navigator.userAgent);
        alert(ios
          ? 'To save Ex-Rec: tap Share, then Add to Home Screen.'
          : android
            ? 'To save Ex-Rec: tap the browser menu (⋮), then Add to Home screen or Bookmark.'
            : 'To bookmark Ex-Rec, press Ctrl + D (Windows) or use your browser Bookmarks menu.');
      }
    };
    document.body.appendChild(button);
  };
  addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); installEvent = e;
    if (button) { button.textContent = '⬇ Save Ex-Rec to phone'; }
    else showSave();
  });
  addEventListener('appinstalled', () => { button?.remove(); button = null; });
  addEventListener('storage', e => { if (e.key === 'exrec_platform_db_v2') showSave(); });
  setInterval(showSave, 4000);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', showSave, {once:true});
  else showSave();
})();
