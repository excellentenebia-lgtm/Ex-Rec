// Local-only hidden admin entrance. No Supabase calls are made.
(() => {
  const init = () => {
    const title = document.getElementById('admin-gesture-target');
    const button = document.getElementById('admin-gesture-button');
    const status = document.getElementById('admin-gesture-status');
    if (!title || !button) return;

    let firstTimer = null, secondTimer = null, firstDone = false;
    const showStatus = message => {
      if (!status) return;
      status.textContent = message;
      status.style.display = 'block';
    };
    const clearFirst = () => { if (firstTimer) clearTimeout(firstTimer); firstTimer = null; };
    const clearSecond = () => { if (secondTimer) clearTimeout(secondTimer); secondTimer = null; };

    title.addEventListener('contextmenu', e => e.preventDefault());
    title.addEventListener('pointerdown', e => {
      if (e.button !== undefined && e.button !== 0) return;
      clearFirst();
      showStatus('Keep holding…');
      firstTimer = setTimeout(() => {
        firstDone = true;
        button.style.display = 'inline-flex';
        showStatus('Admin entrance revealed. Hold the button for 3 seconds.');
      }, 6000);
    });
    ['pointerup','pointerleave','pointercancel'].forEach(type => title.addEventListener(type, clearFirst));

    button.addEventListener('pointerdown', e => {
      if (e.button !== undefined && e.button !== 0) return;
      if (!firstDone) return;
      clearSecond();
      button.textContent = 'Keep holding…';
      secondTimer = setTimeout(() => {
        button.textContent = 'Opening Admin…';
        try { sessionStorage.setItem('exrec_admin', '1'); } catch (e) {}
        location.href = 'admin.html?local-admin=1';
      }, 3000);
    });
    ['pointerup','pointerleave','pointercancel'].forEach(type => button.addEventListener(type, () => {
      clearSecond();
      if (firstDone) button.textContent = 'Hold to open Admin';
    }));
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once:true});
  else init();
})();
