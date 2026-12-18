// Elements that live on other pages resolve to a harmless placeholder
const $id = id => document.getElementById(id) || document.createElement('select');
let PAGE = document.body.dataset.page === 'app' ? (location.hash.slice(1) || 'dashboard') : document.body.dataset.page;
let isAdminSession = sessionStorage.getItem('exrec_admin') === '1';
// =========================================================================
    // 2. DATABASE STATE, HELPERS & TACTILE BUTTON RIPPLES
    // =========================================================================
    const DB_KEY = 'exrec_platform_db_v2';
    const defaultDB = {
      users: [],
      receipts: [],
      announcements: [],
      currentUserId: null,
      darkMode: false
    };

    let db = JSON.parse(localStorage.getItem(DB_KEY) || 'null') || JSON.parse(JSON.stringify(defaultDB));
    if (!db.announcements) db.announcements = [];
    if (!db.receipts) db.receipts = [];
    if (!db.users) db.users = [];

    // Shrinks a camera photo to a small JPEG (about 50 KB) so it fits in browser storage
    function compressPhoto(file, max = 640) {
      return new Promise((resolve, reject) => {
        if (!file || !/^image\//.test(file.type)) return reject(new Error('Please choose a photo.'));
        const url = URL.createObjectURL(file), img = new Image();
        img.onload = () => {
          const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          URL.revokeObjectURL(url); resolve(c.toDataURL('image/jpeg', 0.7));
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That photo could not be read.')); };
        img.src = url;
      });
    }

    function saveDB() {
      try {
        localStorage.setItem(DB_KEY, JSON.stringify(db));
      } catch (err) {
        alert('Storage is full, so this change was NOT saved. Remove old data and try again.');
      }
    }

    function getCurrentUser() {
      if (PAGE === 'admin') return null;
      if (isAdminSession) return db.adminWorkspace || (db.adminWorkspace = {
        id: 'admin_workspace', bizName: 'Admin', owner: 'Admin', email: '', category: 'Admin', location: '',
        showGameCenter: 'yes', subscriptionStatus: 'active', subscriptionExpiry: '2999-12-31T00:00:00Z', planName: 'Unlimited',
        products: createDefaultProducts('Provision Store'), sales: [], expenses: [], goodsIn: [],
        tvStations: createDefaultTVStations(), dismissedAnnouncements: [] });
      return db.users.find(u => u.id === db.currentUserId) || null;
    }

    function getTodayISO() {
      const d = new Date();
      const offset = d.getTimezoneOffset() * 60000;
      return new Date(d.getTime() - offset).toISOString().split('T')[0];
    }

    function formatNaira(amount) {
      return '₦' + Number(amount || 0).toLocaleString();
    }

    function createDefaultProducts(category) {
      if (category === 'Game Center') {
        return [
          { id: 'p_1', name: 'PS3 Football (10 Mins)', price: 150, category: 'Gaming' },
          { id: 'p_2', name: 'PS4 Football (10 Mins)', price: 300, category: 'Gaming' },
          { id: 'p_3', name: 'PS5 Football (10 Mins)', price: 500, category: 'Gaming' },
          { id: 'p_4', name: 'Predator Energy Drink', price: 600, category: 'Drinks' },
          { id: 'p_5', name: 'Fanta / Coke 50cl', price: 400, category: 'Drinks' }
        ];
      }
      return [
        { id: 'p_1', name: 'Bread (Family Loaf)', price: 1200, category: 'Bakery' },
        { id: 'p_2', name: 'Bread (Small Loaf)', price: 500, category: 'Bakery' },
        { id: 'p_3', name: 'Indomie Noodles (Hungry Man)', price: 450, category: 'Groceries' },
        { id: 'p_4', name: 'Fanta 50cl PET', price: 400, category: 'Drinks' },
        { id: 'p_5', name: 'Predator Energy Drink', price: 600, category: 'Drinks' },
        { id: 'p_6', name: 'Peak Milk Sachet', price: 250, category: 'Dairy' }
      ];
    }

    function createDefaultTVStations() {
      return [
        { id: 1, name: 'TV 1', console: 'PS3', pricePerGame: 150, durationMins: 10, remainingSec: 600, running: false, notified: false },
        { id: 2, name: 'TV 2', console: 'PS3', pricePerGame: 150, durationMins: 10, remainingSec: 600, running: false, notified: false },
        { id: 3, name: 'TV 3', console: 'PS4', pricePerGame: 300, durationMins: 10, remainingSec: 600, running: false, notified: false },
        { id: 4, name: 'TV 4', console: 'PS4', pricePerGame: 300, durationMins: 10, remainingSec: 600, running: false, notified: false },
        { id: 5, name: 'TV 5', console: 'PS5', pricePerGame: 500, durationMins: 10, remainingSec: 600, running: false, notified: false }
      ];
    }

    // Global Tactile Ripple Click Effect
    document.addEventListener('click', function (e) {
      const btn = e.target.closest('.btn-tactile');
      if (!btn) return;
      const circle = document.createElement('span');
      const diameter = Math.max(btn.clientWidth, btn.clientHeight);
      const radius = diameter / 2;
      const rect = btn.getBoundingClientRect();
      circle.style.width = circle.style.height = `${diameter}px`;
      circle.style.left = `${e.clientX - rect.left - radius}px`;
      circle.style.top = `${e.clientY - rect.top - radius}px`;
      circle.classList.add('ripple-circle');
      const existing = btn.querySelector('.ripple-circle');
      if (existing) existing.remove();
      btn.appendChild(circle);
    });

    // =========================================================================
    // 3. TOAST NOTIFICATIONS & GLOBAL MODAL HELPERS
    // =========================================================================
    function showToast(title, message, type = 'info') {
      const container = $id('ios-toast-container');
      if (!container) return;

      const iconMap = {
        success: '<i class="fa-solid fa-circle-check text-emerald-500 text-lg"></i>',
        warning: '<i class="fa-solid fa-triangle-exclamation text-amber-500 text-lg"></i>',
        danger: '<i class="fa-solid fa-circle-xmark text-crimson-600 text-lg"></i>',
        info: '<i class="fa-solid fa-sparkles text-burgundy-700 dark:text-rose-400 text-lg"></i>'
      };

      const toast = document.createElement('div');
      toast.className = 'ios-glass pointer-events-auto w-full rounded-2xl p-3.5 shadow-xl flex items-start gap-3 animate-pop-in border border-burgundy-800/15';
      toast.innerHTML = `
        <div class="mt-0.5">${iconMap[type] || iconMap.info}</div>
        <div class="flex-1 min-w-0">
          <p class="font-bold text-xs sm:text-sm">${title}</p>
          <p class="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 mt-0.5">${message}</p>
        </div>
      `;
      container.appendChild(toast);
      setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(-8px)';
        toast.style.transition = 'all 0.25s ease';
        setTimeout(() => toast.remove(), 260);
      }, 3800);
    }

    function openModal(htmlContent) {
      const modal = $id('global-modal');
      const card = $id('global-modal-card');
      card.innerHTML = htmlContent;

      // Add one consistent, visible close button to every shared popup.
      // This deliberately leaves each popup's existing content and actions unchanged.
      const closeButton = document.createElement('button');
      closeButton.type = 'button';
      closeButton.setAttribute('aria-label', 'Close popup');
      closeButton.setAttribute('title', 'Close');
      closeButton.style.cssText = 'position:absolute;top:10px;right:10px;z-index:100;display:flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:9999px;background:rgba(15,23,42,.12);color:inherit;font-size:24px;font-weight:700;line-height:1;cursor:pointer;border:1px solid rgba(148,163,184,.35);';
      closeButton.textContent = '\u00d7';
      closeButton.addEventListener('click', closeModal);
      card.appendChild(closeButton);

      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }

    function closeModal() {
      const modal = $id('global-modal');
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }

    function logoutUser() {
      db.currentUserId = null;
      saveDB();
      toggleMenuDrawer(false);
      $id('expired-lock-overlay').classList.add('hidden');
      $id('app-shell').classList.add('hidden');
      $id('app-shell').classList.remove('flex');
      $id('auth-screen').classList.remove('hidden');
      showToast('Signed Out', 'You have securely logged out.', 'info');
    }

    // =========================================================================
    // 5. APP SHELL NAVIGATION, SUBSCRIPTION CHECK & VIEW REFRESH
    // =========================================================================
    

    function launchAppForUser() {
      const user = getCurrentUser();
      if (!user) return;

      $id('auth-screen').classList.add('hidden');
      $id('onboarding-screen').classList.add('hidden');
      const shell = $id('app-shell');
      shell.classList.remove('hidden');
      shell.classList.add('flex');

      $id('header-biz-name').innerText = user.bizName;
      $id('header-category-badge').innerText = user.category;
      $id('header-live-date').innerText = new Date().toLocaleDateString('en-NG', {
        weekday: 'short', year: 'numeric', month: 'short', day: 'numeric'
      });

      const datePicker = $id('records-date-picker');
      if (datePicker && !datePicker.value) datePicker.value = getTodayISO();

      const catSelect = $id('settings-category-select');
      if (catSelect) {
        if (![...catSelect.options].some(o => o.value === user.category)) {
          const opt = document.createElement('option');
          opt.value = user.category;
          opt.text = user.category;
          catSelect.add(opt);
        }
        catSelect.value = user.category;
      }

      const gcBtn = $id('toggle-gc-btn');
      if (gcBtn) {
        gcBtn.innerText = user.showGameCenter === 'yes' ? 'Visible' : (user.showGameCenter === 'no' ? 'Hidden' : 'Auto');
      }

      updateSubscriptionUI();
      refreshAllViews();

      const isLocked = !isAdminSession && (user.subscriptionStatus !== 'active' || new Date(user.subscriptionExpiry) < new Date());
      if (isLocked) {
        navigateTo('subscription');
      } else {
        navigateTo('dashboard');
      }
    }

    function toggleMenuDrawer(open) {
      const drawer = $id('menu-drawer');
      const backdrop = $id('menu-drawer-backdrop');
      if (open) {
        backdrop.classList.remove('hidden');
        drawer.classList.remove('-translate-x-full');
      } else {
        backdrop.classList.add('hidden');
        drawer.classList.add('-translate-x-full');
      }
    }

    // Dashboard cards: open the Daily Sales Record on today's date
    function openTodaysRecords() {
      const dp = $id('records-date-picker');
      if (dp) dp.value = getTodayISO();
      navigateTo('records');
    }

    function navigateTo(pageName) {
      toggleMenuDrawer(false);

      const user = getCurrentUser();
      const allowedWhenLocked = ['subscription', 'contact', 'settings', 'admin'];
      if (user && !isAdminSession && !allowedWhenLocked.includes(pageName)) {
        const isLocked = user.subscriptionStatus !== 'active' || new Date(user.subscriptionExpiry) < new Date();
        if (isLocked) {
          updateSubscriptionUI();
          showToast('Workspace Locked', 'Complete your subscription payment & Admin verification first.', 'warning');
          pageName = 'subscription';
        }
      }

      if (pageName === 'admin') {
        $id('expired-lock-overlay').classList.add('hidden');
      }

      document.querySelectorAll('.view-section').forEach(sec => sec.classList.remove('active'));
      const target = $id(`view-${pageName}`);
      if (target) target.classList.add('active');

      document.querySelectorAll('.nav-item').forEach(item => {
        if (item.dataset.nav === pageName) {
          item.className = 'nav-item btn-tactile w-full flex items-center gap-3.5 px-4 py-3 rounded-2xl text-sm font-bold bg-burgundy-800 text-white shadow-md';
        } else {
          item.className = 'nav-item btn-tactile w-full flex items-center justify-between px-4 py-3 rounded-2xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-burgundy-800/10';
        }
      });

      if (pageName === 'products') renderProductsPage();
      if (pageName === 'inventory') renderInventoryPage();
      if (pageName === 'debts') renderDebtsPage();
      if (pageName === 'records') renderRecordsPage();
      if (pageName === 'analytics') renderAnalyticsPage();
      if (pageName === 'admin') renderAdminDashboard();
    }

    function updateSubscriptionUI() {
      const user = getCurrentUser();
      if (!user) return;
      const isPendingPayment = user.subscriptionStatus === 'pending_payment';
      const isAwaitingApproval = user.subscriptionStatus === 'awaiting_approval';
      const isExpired = isPendingPayment || isAwaitingApproval || user.subscriptionStatus === 'expired' || new Date(user.subscriptionExpiry) < new Date();
      const badgeText = $id('header-sub-text');
      const badgeDot = $id('header-sub-dot');
      const lockOverlay = $id('expired-lock-overlay');
      const lockTitle = $id('lock-overlay-title');
      const lockDesc = $id('lock-overlay-desc');

      if (isExpired) {
        if (!isPendingPayment && !isAwaitingApproval) {
          user.subscriptionStatus = 'expired';
          saveDB();
        }
        badgeText.innerText = isAwaitingApproval ? 'Under Review (<24h)' : (isPendingPayment ? 'Payment Required' : 'Plan Expired');
        if (badgeDot) badgeDot.className = 'w-2 h-2 rounded-full bg-amber-500';
        if (lockTitle && lockDesc) {
          if (isAwaitingApproval) {
            lockTitle.innerText = 'Account Under Review (Within 24 Hours)';
            lockDesc.innerText = 'Thank you! Your payment receipt has been received and your account is currently under review. We will verify and respond to you within 24 hours.';
          } else if (isPendingPayment) {
            lockTitle.innerText = 'Complete Payment to Activate';
            lockDesc.innerText = 'Welcome to Ex-Rec! Please select a Weekly (₦600 • 7 Days), Monthly (₦2,000 • 31 Days), or Yearly (₦20,000 • 365 Days) plan and upload your payment receipt.';
          } else {
            lockTitle.innerText = 'Subscription Period Ended';
            lockDesc.innerText = 'Your Ex-Rec subscription duration has elapsed and your workspace has been automatically paused. Renew your Weekly, Monthly, or Yearly plan to continue.';
          }
        }
        if (!isAdminSession) {
          lockOverlay.classList.remove('hidden');
        }
      } else {
        const msLeft = new Date(user.subscriptionExpiry).getTime() - Date.now();
        const daysLeft = Math.max(1, Math.ceil(msLeft / 86400000));
        badgeText.innerText = `${user.planName || 'Active'} (${daysLeft}d left)`;
        if (badgeDot) badgeDot.className = 'w-2 h-2 rounded-full bg-emerald-500';
        lockOverlay.classList.add('hidden');
      }
    }

    function unlockToSubscriptionPage() {
      $id('expired-lock-overlay').classList.add('hidden');
      navigateTo('subscription');
    }

    function unlockToContactPage() {
      $id('expired-lock-overlay').classList.add('hidden');
      navigateTo('contact');
    }

    function renderUserAnnouncements() {
      const user = getCurrentUser();
      const feed = $id('user-announcement-feed');
      if (!user || !feed) return;

      const dismissed = user.dismissedAnnouncements || [];
      const visible = db.announcements.filter(a =>
        (a.targetUserId === 'all' || a.targetUserId === user.id) && !dismissed.includes(a.id)
      );

      if (visible.length === 0) {
        feed.innerHTML = '';
        return;
      }

      feed.innerHTML = visible.map(a => `
        <div class="ios-glass rounded-2xl p-4 border-l-4 border-burgundy-800 flex items-start justify-between gap-3 animate-pop-in">
          <div class="flex items-start gap-3">
            <div class="w-9 h-9 rounded-xl bg-burgundy-800/10 text-burgundy-800 dark:text-rose-400 flex items-center justify-center shrink-0 mt-0.5">
              <i class="fa-solid ${a.targetUserId === 'all' ? 'fa-bullhorn' : 'fa-envelope-open-text'}"></i>
            </div>
            <div>
              <div class="flex items-center gap-2">
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-burgundy-800 text-white">
                  ${a.targetUserId === 'all' ? 'ADMIN ANNOUNCEMENT' : 'DIRECT MESSAGE'}
                </span>
                <span class="text-[11px] text-slate-400">${a.createdAt}</span>
              </div>
              <h4 class="font-bold text-sm mt-1">${a.title}</h4>
              <p class="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">${a.body}</p>
            </div>
          </div>
          <button type="button" onclick="dismissUserAnnouncement('${a.id}')" class="btn-tactile w-7 h-7 rounded-lg bg-slate-200/70 dark:bg-white/10 text-xs flex items-center justify-center shrink-0" title="Dismiss">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>
      `).join('');
    }

    function dismissUserAnnouncement(annId) {
      const user = getCurrentUser();
      if (!user) return;
      if (!user.dismissedAnnouncements) user.dismissedAnnouncements = [];
      if (!user.dismissedAnnouncements.includes(annId)) {
        user.dismissedAnnouncements.push(annId);
        saveDB();
        renderUserAnnouncements();
      }
    }

    function refreshAllViews() {
      const user = getCurrentUser();
      if (!user) return;

      renderUserAnnouncements();

      const pc_ = $id('profile-card');
      if (pc_) {
        pc_.classList.toggle('hidden', !user.photo);
        if (user.photo) {
          $id('profile-photo').src = user.photo;
          $id('profile-bizphoto').src = user.bizPhoto || '';
          $id('profile-name').innerText = `${user.owner} • ${user.bizName}`;
        }
      }

      const today = getTodayISO();
      const todaysSales = user.sales.filter(s => s.date === today);
      const totalTodaySales = todaysSales.reduce((acc, s) => acc + Number(s.amount), 0);
      const totalTodayDebts = todaysSales.filter(s => !s.paid).reduce((acc, s) => acc + Number(s.amount), 0);
      const allUnpaidCount = user.sales.filter(s => !s.paid).length;

      $id('hero-next-customer-badge').innerText = `Next Up: Customer ${todaysSales.length + 1}`;
      $id('dash-today-sales').innerText = formatNaira(totalTodaySales);
      $id('dash-today-customers').innerText = todaysSales.length;
      $id('dash-today-debts').innerText = formatNaira(totalTodayDebts);
      $id('menu-debt-count').innerText = allUnpaidCount;

      const gcSection = $id('game-center-section');
      const showGC = user.showGameCenter === 'yes' || (user.showGameCenter !== 'no' && user.category === 'Game Center');
      if (gcSection) {
        gcSection.classList.toggle('hidden', !showGC);
      }

      renderTVStations();
      renderProductsPage();
      renderInventoryPage();
      renderDebtsPage();
      renderRecordsPage();
    }

    // =========================================================================
    // 6. RECORD SALE MODAL (MULTI-PRODUCT CART, QTY, UNIT PRICE, PAID/DEBT)
    // =========================================================================
    let currentSaleCart = [];

    function openRecordSaleModal() {
      const user = getCurrentUser();
      if (!user) return;

      currentSaleCart = [];
      const today = getTodayISO();
      const todaysSales = user.sales.filter(s => s.date === today);
      const customerNumber = todaysSales.length + 1;

      const productOptionsHTML = user.products.map(p => `
        <button type="button" onclick="quickAddProductToCart('${p.name.replace(/'/g, "\\'")}', ${p.price})"
          class="btn-tactile px-3 py-2 rounded-xl ios-glass text-left text-xs font-semibold flex items-center justify-between hover:border-burgundy-800 border border-transparent">
          <span class="truncate pr-2">${p.name}</span>
          <span class="font-bold text-burgundy-800 dark:text-rose-400 shrink-0">+ ${formatNaira(p.price)}</span>
        </button>
      `).join('');

      openModal(`
        <div class="space-y-4">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2.5">
              <span class="px-3 py-1 rounded-full bg-burgundy-800 text-white text-xs font-extrabold">Customer ${customerNumber}</span>
              <span class="text-xs text-slate-400">${today}</span>
            </div>
            <button type="button" onclick="closeModal()" class="btn-tactile w-8 h-8 rounded-full bg-slate-200/70 dark:bg-white/10 flex items-center justify-center">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>

          <h3 class="font-display font-extrabold text-xl">Record Sale • Customer ${customerNumber}</h3>

          <!-- Quick Search & Tap to Add Registered Products -->
          <div class="space-y-2">
            <label class="block text-[11px] font-bold uppercase tracking-wider text-slate-500">Tap Registered Product to Add to Cart</label>
            <input type="text" id="modal-prod-search" oninput="filterModalProducts(this.value)" placeholder="Search Bread, Noodles, Fanta, Predator..." class="w-full px-3.5 py-2 rounded-xl bg-white/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs focus:outline-none focus:ring-2 focus:ring-burgundy-800" />
            <div id="modal-prod-grid" class="grid grid-cols-2 gap-1.5 max-h-28 overflow-y-auto pr-1">
              ${productOptionsHTML}
            </div>
          </div>

          <!-- Manual / Custom Item Adder Row -->
          <div class="p-3 rounded-2xl bg-slate-900/5 dark:bg-white/5 space-y-2">
            <p class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Or Add Custom Product / Adjust Price & Qty</p>
            <div class="grid grid-cols-12 gap-2">
              <input type="text" id="sale-item-name" placeholder="Product name" class="col-span-5 px-3 py-2 rounded-xl bg-white/90 dark:bg-white/10 border border-slate-200 dark:border-white/10 text-xs focus:outline-none focus:ring-2 focus:ring-burgundy-800" />
              <input type="number" id="sale-item-price" min="1" placeholder="Price (₦)" class="col-span-4 px-3 py-2 rounded-xl bg-white/90 dark:bg-white/10 border border-slate-200 dark:border-white/10 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-burgundy-800" />
              <input type="number" id="sale-item-qty" min="1" value="1" placeholder="Qty" class="col-span-3 px-2.5 py-2 rounded-xl bg-white/90 dark:bg-white/10 border border-slate-200 dark:border-white/10 text-xs font-bold text-center focus:outline-none focus:ring-2 focus:ring-burgundy-800" />
            </div>
            <button type="button" onclick="addManualItemToCart()" class="btn-tactile w-full py-2 rounded-xl bg-burgundy-800/15 text-burgundy-800 dark:text-rose-300 hover:bg-burgundy-800 hover:text-white font-bold text-xs flex items-center justify-center gap-1.5 transition">
              <i class="fa-solid fa-cart-plus"></i> Add Item to Customer's List
            </button>
          </div>

          <!-- Customer's Multi-Product Cart List -->
          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold uppercase tracking-wider text-slate-500">Items in Cart (<span id="cart-item-count">0</span>)</span>
              <span class="text-xs font-extrabold text-burgundy-800 dark:text-rose-400">Grand Total: <span id="cart-grand-total">₦0</span></span>
            </div>
            <div id="sale-cart-items-list" class="space-y-2 max-h-40 overflow-y-auto pr-1">
              <div class="p-4 rounded-2xl border border-dashed border-slate-300 dark:border-white/15 text-center text-xs text-slate-400">
                No products added yet. Tap a product above or enter one manually.
              </div>
            </div>
          </div>

          <!-- Final Checkout Form -->
          <form onsubmit="submitSaleRecord(event, ${customerNumber})" class="space-y-3 pt-1 border-t border-slate-200/70 dark:border-white/10">
            <!-- Paid vs Not Paid (Debt) Toggle -->
            <div class="space-y-1.5">
              <label class="block text-xs font-semibold">Payment Status</label>
              <div class="grid grid-cols-2 gap-2.5">
                <button type="button" id="btn-status-paid" onclick="setSalePaidStatus(true)" class="btn-tactile py-2.5 rounded-2xl bg-emerald-600 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md">
                  <i class="fa-solid fa-circle-check"></i> Paid (Cash/Transfer)
                </button>
                <button type="button" id="btn-status-unpaid" onclick="setSalePaidStatus(false)" class="btn-tactile py-2.5 rounded-2xl ios-glass text-slate-600 dark:text-slate-300 font-bold text-xs flex items-center justify-center gap-2">
                  <i class="fa-solid fa-clock"></i> Not Paid (Debt)
                </button>
              </div>
            </div>

            <!-- Optional Debtor Name when Not Paid -->
            <div id="debtor-name-box" class="hidden animate-pop-in">
              <label class="block text-xs font-semibold text-crimson-600 mb-1">Customer Name / Note (For Debt Recovery)</label>
              <input type="text" id="sale-debtor-name" placeholder="e.g. Brother Tunde (will pay tomorrow)" class="w-full px-3.5 py-2 rounded-xl bg-crimson-500/5 border border-crimson-500/30 text-xs focus:outline-none" />
              <input type="tel" id="sale-debtor-phone" placeholder="Phone number (e.g. 08012345678)" class="w-full mt-2 px-3.5 py-2 rounded-xl bg-crimson-500/5 border border-crimson-500/30 text-xs focus:outline-none" />
            </div>

            <input type="hidden" id="sale-is-paid" value="true" />

            <button type="submit" class="btn-tactile w-full py-3.5 rounded-2xl bg-gradient-to-r from-burgundy-800 to-crimson-600 text-white font-display font-extrabold text-sm shadow-xl flex items-center justify-center gap-2">
              <i class="fa-solid fa-check-double"></i>
              <span>Record Sales (<span id="submit-btn-total">₦0</span>)</span>
            </button>
          </form>
        </div>
      `);
    }

    function filterModalProducts(query) {
      const user = getCurrentUser();
      const q = query.toLowerCase();
      const filtered = user.products.filter(p => p.name.toLowerCase().includes(q));
      const grid = $id('modal-prod-grid');
      grid.innerHTML = filtered.map(p => `
        <button type="button" onclick="quickAddProductToCart('${p.name.replace(/'/g, "\\'")}', ${p.price})"
          class="btn-tactile px-3 py-2 rounded-xl ios-glass text-left text-xs font-semibold flex items-center justify-between hover:border-burgundy-800 border border-transparent">
          <span class="truncate pr-2">${p.name}</span>
          <span class="font-bold text-burgundy-800 dark:text-rose-400 shrink-0">+ ${formatNaira(p.price)}</span>
        </button>
      `).join('');
    }

    function quickAddProductToCart(name, price) {
      const existing = currentSaleCart.find(item => item.name.toLowerCase() === name.toLowerCase() && item.unitPrice === Number(price));
      if (existing) {
        existing.qty += 1;
      } else {
        currentSaleCart.push({
          id: 'ci_' + Date.now() + Math.random(),
          name,
          unitPrice: Number(price),
          qty: 1
        });
      }
      renderSaleCartUI();
      showToast('Added to Cart', `${name} (${formatNaira(price)})`, 'info');
    }

    function addManualItemToCart() {
      const nameEl = $id('sale-item-name');
      const priceEl = $id('sale-item-price');
      const qtyEl = $id('sale-item-qty');

      const name = nameEl.value.trim();
      const unitPrice = Number(priceEl.value);
      const qty = Math.max(1, Number(qtyEl.value) || 1);

      if (!name || unitPrice <= 0) {
        showToast('Missing Details', 'Enter product name and valid unit price.', 'warning');
        return;
      }

      const existing = currentSaleCart.find(item => item.name.toLowerCase() === name.toLowerCase() && item.unitPrice === unitPrice);
      if (existing) {
        existing.qty += qty;
      } else {
        currentSaleCart.push({
          id: 'ci_' + Date.now() + Math.random(),
          name,
          unitPrice,
          qty
        });
      }

      nameEl.value = '';
      priceEl.value = '';
      qtyEl.value = '1';
      renderSaleCartUI();
    }

    function updateCartItemQty(idx, delta) {
      if (!currentSaleCart[idx]) return;
      currentSaleCart[idx].qty += delta;
      if (currentSaleCart[idx].qty <= 0) {
        currentSaleCart.splice(idx, 1);
      }
      renderSaleCartUI();
    }

    function updateCartItemPrice(idx, newPrice) {
      if (!currentSaleCart[idx]) return;
      currentSaleCart[idx].unitPrice = Math.max(0, Number(newPrice) || 0);
      renderSaleCartUI();
    }

    function removeCartItem(idx) {
      currentSaleCart.splice(idx, 1);
      renderSaleCartUI();
    }

    function renderSaleCartUI() {
      const listEl = $id('sale-cart-items-list');
      const countEl = $id('cart-item-count');
      const totalEl = $id('cart-grand-total');
      const btnTotalEl = $id('submit-btn-total');
      if (!listEl) return;

      const grandTotal = currentSaleCart.reduce((sum, item) => sum + (item.unitPrice * item.qty), 0);
      const totalUnits = currentSaleCart.reduce((sum, item) => sum + item.qty, 0);

      countEl.innerText = `${currentSaleCart.length} item${currentSaleCart.length !== 1 ? 's' : ''} (${totalUnits} qty)`;
      totalEl.innerText = formatNaira(grandTotal);
      btnTotalEl.innerText = formatNaira(grandTotal);

      if (currentSaleCart.length === 0) {
        listEl.innerHTML = `
          <div class="p-4 rounded-2xl border border-dashed border-slate-300 dark:border-white/15 text-center text-xs text-slate-400">
            No products added yet. Tap a product above or enter one manually.
          </div>
        `;
        return;
      }

      listEl.innerHTML = currentSaleCart.map((item, idx) => {
        const lineSubtotal = item.unitPrice * item.qty;
        return `
          <div class="p-2.5 rounded-2xl bg-white/80 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2 text-xs">
            <div class="min-w-0 flex-1">
              <p class="font-bold truncate">${item.name}</p>
              <div class="flex items-center gap-1.5 mt-1 text-[11px] text-slate-500">
                <span>₦</span>
                <input type="number" min="1" value="${item.unitPrice}" onchange="updateCartItemPrice(${idx}, this.value)" class="w-16 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 font-semibold text-slate-800 dark:text-white" />
                <span>each</span>
              </div>
            </div>

            <!-- Quantity Stepper -->
            <div class="flex items-center gap-1.5 shrink-0">
              <button type="button" onclick="updateCartItemQty(${idx}, -1)" class="w-6 h-6 rounded-lg bg-slate-200/80 dark:bg-white/10 font-bold flex items-center justify-center hover:bg-crimson-600 hover:text-white">-</button>
              <span class="w-6 text-center font-extrabold">${item.qty}</span>
              <button type="button" onclick="updateCartItemQty(${idx}, 1)" class="w-6 h-6 rounded-lg bg-slate-200/80 dark:bg-white/10 font-bold flex items-center justify-center hover:bg-emerald-600 hover:text-white">+</button>
            </div>

            <!-- Line Subtotal & Remove -->
            <div class="text-right shrink-0 ml-1">
              <p class="font-extrabold text-burgundy-800 dark:text-rose-400">${formatNaira(lineSubtotal)}</p>
              <button type="button" onclick="removeCartItem(${idx})" class="text-[10px] text-crimson-600 hover:underline">Remove</button>
            </div>
          </div>
        `;
      }).join('');
    }

    function setSalePaidStatus(isPaid) {
      $id('sale-is-paid').value = isPaid ? 'true' : 'false';
      const btnPaid = $id('btn-status-paid');
      const btnUnpaid = $id('btn-status-unpaid');
      const debtorBox = $id('debtor-name-box');

      if (isPaid) {
        btnPaid.className = 'btn-tactile py-2.5 rounded-2xl bg-emerald-600 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md';
        btnUnpaid.className = 'btn-tactile py-2.5 rounded-2xl ios-glass text-slate-600 dark:text-slate-300 font-bold text-xs flex items-center justify-center gap-2';
        debtorBox.classList.add('hidden');
      } else {
        btnUnpaid.className = 'btn-tactile py-2.5 rounded-2xl bg-crimson-600 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md';
        btnPaid.className = 'btn-tactile py-2.5 rounded-2xl ios-glass text-slate-600 dark:text-slate-300 font-bold text-xs flex items-center justify-center gap-2';
        debtorBox.classList.remove('hidden');
      }
    }

    function submitSaleRecord(e, customerNumber) {
      e.preventDefault();
      const user = getCurrentUser();

      const pendingName = $id('sale-item-name')?.value.trim();
      const pendingPrice = Number($id('sale-item-price')?.value || 0);
      const pendingQty = Math.max(1, Number($id('sale-item-qty')?.value) || 1);
      if (pendingName && pendingPrice > 0) {
        currentSaleCart.push({
          id: 'ci_' + Date.now(),
          name: pendingName,
          unitPrice: pendingPrice,
          qty: pendingQty
        });
      }

      if (currentSaleCart.length === 0) {
        showToast('Cart is Empty', 'Please add at least one product before recording the sale.', 'warning');
        return;
      }

      const amount = currentSaleCart.reduce((sum, item) => sum + (item.unitPrice * item.qty), 0);
      const summaryText = currentSaleCart.map(i => `${i.name} (${i.qty} × ${formatNaira(i.unitPrice)})`).join(', ');
      const paid = $id('sale-is-paid').value === 'true';
      const debtorName = $id('sale-debtor-name')?.value.trim() || '';
      const debtorPhone = $id('sale-debtor-phone')?.value.trim() || '';

      const sale = {
        id: 'sale_' + Date.now(),
        customerTag: `Customer ${customerNumber}`,
        items: currentSaleCart.map(i => {
          const prod = findProduct(user, i.name);
          return {
            name: i.name,
            unitPrice: i.unitPrice,
            qty: i.qty,
            subtotal: i.unitPrice * i.qty,
            ...(prod && typeof prod.cost === 'number' ? { cost: prod.cost } : {})
          };
        }),
        item: summaryText,
        amount,
        paid,
        debtorName,
        debtorPhone,
        date: getTodayISO(),
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      user.sales.push(sale);
      const soldProducts = [];
      currentSaleCart.forEach(i => {
        const prod = findProduct(user, i.name);
        if (prod && typeof prod.stock === 'number') {
          prod.stock = Math.max(0, prod.stock - i.qty);
          if (!soldProducts.includes(prod)) soldProducts.push(prod);
        }
      });
      currentSaleCart = [];
      saveDB();
      closeModal();
      refreshAllViews();

      showToast(
        paid ? `✓ Recorded: Customer ${customerNumber}` : `⚠ Debt Recorded: Customer ${customerNumber}`,
        `${sale.items.length} product(s) • Total ${formatNaira(amount)} (${paid ? 'Paid' : 'Added to Debts'})`,
        paid ? 'success' : 'warning'
      );
      soldProducts.forEach(stockAlert);
    }

    // =========================================================================
    // 7. GAME CENTER TV STATIONS (5 TVs: PS3, PS4, PS5 + 10-MIN NOTIFICATIONS)
    // =========================================================================
    function renderTVStations() {
      const user = getCurrentUser();
      if (!user) return;
      const grid = $id('tv-stations-grid');
      if (!grid) return;

      let activeCount = 0;

      grid.innerHTML = user.tvStations.map(tv => {
        if (tv.running) activeCount++;
        const mins = Math.floor(tv.remainingSec / 60);
        const secs = tv.remainingSec % 60;
        const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        const isExpired = tv.remainingSec <= 0;

        let cardBorder = 'border-transparent';
        if (isExpired) cardBorder = 'border-2 border-crimson-600 bg-crimson-600/10 animate-pulse';
        else if (tv.running) cardBorder = 'border-2 border-emerald-500/60';

        return `
          <div class="ios-glass rounded-3xl p-5 space-y-4 ${cardBorder}">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2.5">
                <div class="w-10 h-10 rounded-2xl ${isExpired ? 'bg-crimson-600 text-white' : 'bg-burgundy-800/10 text-burgundy-800 dark:text-rose-400'} flex items-center justify-center font-display font-extrabold text-sm">
                  ${tv.name}
                </div>
                <div>
                  <h4 class="font-bold text-sm">${tv.name} • <span class="text-burgundy-800 dark:text-rose-400">${tv.console}</span></h4>
                  <p class="text-[11px] text-slate-500">${formatNaira(tv.pricePerGame)} / ${tv.durationMins} mins</p>
                </div>
              </div>
              <button type="button" onclick="editTVStation(${tv.id})" class="btn-tactile w-8 h-8 rounded-xl ios-glass text-xs text-slate-500 hover:text-burgundy-800" title="Edit TV Rate">
                <i class="fa-solid fa-pen"></i>
              </button>
            </div>

            <!-- Countdown Display -->
            <div class="text-center py-2 rounded-2xl bg-slate-900/5 dark:bg-white/5">
              <p class="font-display font-extrabold text-3xl tracking-widest ${isExpired ? 'text-crimson-600' : ''}">
                ${isExpired ? 'TIME UP!' : timeStr}
              </p>
              <p class="text-[10px] uppercase tracking-wider font-bold text-slate-400 mt-0.5">
                ${isExpired ? 'Confirm completion & log sale' : (tv.running ? 'Session In Progress' : 'Ready for Player')}
              </p>
            </div>

            <!-- Action Controls -->
            <div class="flex gap-2">
              ${isExpired ? `
                <button type="button" onclick="confirmTVSessionDone(${tv.id})" class="btn-tactile flex-1 py-2.5 rounded-xl bg-crimson-600 text-white font-bold text-xs shadow-md">
                  <i class="fa-solid fa-check-circle mr-1"></i> Confirm Done & Log ${formatNaira(tv.pricePerGame)}
                </button>
              ` : `
                <button type="button" onclick="toggleTVTimer(${tv.id})" class="btn-tactile flex-1 py-2.5 rounded-xl ${tv.running ? 'bg-amber-500 text-white' : 'bg-burgundy-800 text-white'} font-bold text-xs shadow-sm">
                  <i class="fa-solid ${tv.running ? 'fa-pause' : 'fa-play'} mr-1"></i> ${tv.running ? 'Pause' : 'Start Session'}
                </button>
                <button type="button" onclick="resetTVTimer(${tv.id})" class="btn-tactile px-3 py-2.5 rounded-xl ios-glass text-xs font-bold" title="Reset Timer">
                  <i class="fa-solid fa-rotate-left"></i>
                </button>
              `}
            </div>
          </div>
        `;
      }).join('');

      const pill = $id('header-timer-pill');
      const countLabel = $id('header-active-tvs');
      if (pill && countLabel) {
        if (activeCount > 0) {
          pill.classList.remove('hidden');
          pill.classList.add('flex');
          countLabel.innerText = `${activeCount} TV${activeCount > 1 ? 's' : ''} Active`;
        } else {
          pill.classList.add('hidden');
          pill.classList.remove('flex');
        }
      }
    }

    function toggleTVTimer(tvId) {
      const user = getCurrentUser();
      const tv = user.tvStations.find(t => t.id === tvId);
      if (!tv) return;
      tv.running = !tv.running;
      tv.lastTick = tv.running ? Date.now() : null;
      saveDB();
      renderTVStations();
    }

    function resetTVTimer(tvId) {
      const user = getCurrentUser();
      const tv = user.tvStations.find(t => t.id === tvId);
      if (!tv) return;
      tv.running = false;
      tv.remainingSec = tv.durationMins * 60;
      tv.notified = false;
      saveDB();
      renderTVStations();
    }

    function confirmTVSessionDone(tvId) {
      const user = getCurrentUser();
      const tv = user.tvStations.find(t => t.id === tvId);
      if (!tv) return;

      const today = getTodayISO();
      const customerNumber = user.sales.filter(s => s.date === today).length + 1;

      user.sales.push({
        id: 'sale_tv_' + Date.now(),
        customerTag: `Customer ${customerNumber}`,
        items: [{
          name: `${tv.name} (${tv.console}) - ${tv.durationMins}m Game`,
          unitPrice: Number(tv.pricePerGame),
          qty: 1,
          subtotal: Number(tv.pricePerGame)
        }],
        item: `${tv.name} (${tv.console}) - ${tv.durationMins}m Game`,
        amount: Number(tv.pricePerGame),
        paid: true,
        date: today,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      });

      tv.running = false;
      tv.remainingSec = tv.durationMins * 60;
      tv.notified = false;
      saveDB();
      refreshAllViews();

      showToast(
        `${tv.name} Confirmed & Logged`,
        `Recorded as Customer ${customerNumber} (${formatNaira(tv.pricePerGame)})`,
        'success'
      );
    }

    function editTVStation(tvId) {
      const user = getCurrentUser();
      const tv = user.tvStations.find(t => t.id === tvId);
      if (!tv) return;

      openModal(`
        <div class="space-y-4">
          <h3 class="font-display font-extrabold text-xl">Configure ${tv.name}</h3>
          <form onsubmit="saveTVConfig(event, ${tv.id})" class="space-y-3">
            <div>
              <label class="block text-xs font-semibold mb-1">Console Type</label>
              <select id="edit-tv-console" class="w-full px-4 py-3 rounded-2xl bg-white/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-sm">
                <option value="PS3" ${tv.console === 'PS3' ? 'selected' : ''}>PS3</option>
                <option value="PS4" ${tv.console === 'PS4' ? 'selected' : ''}>PS4</option>
                <option value="PS5" ${tv.console === 'PS5' ? 'selected' : ''}>PS5</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold mb-1">Price Per Game (₦)</label>
              <input type="number" id="edit-tv-price" value="${tv.pricePerGame}" required min="50" class="w-full px-4 py-3 rounded-2xl bg-white/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-sm" />
            </div>
            <div>
              <label class="block text-xs font-semibold mb-1">Minutes Per Game</label>
              <input type="number" id="edit-tv-mins" value="${tv.durationMins}" required min="1" class="w-full px-4 py-3 rounded-2xl bg-white/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-sm" />
            </div>
            <div class="flex gap-2 pt-2">
              <button type="button" onclick="closeModal()" class="btn-tactile px-4 py-3 rounded-2xl ios-glass text-xs font-bold">Cancel</button>
              <button type="submit" class="btn-tactile flex-1 py-3 rounded-2xl bg-burgundy-800 text-white text-xs font-bold">Save TV Settings</button>
            </div>
          </form>
        </div>
      `);
    }

    function saveTVConfig(e, tvId) {
      e.preventDefault();
      const user = getCurrentUser();
      const tv = user.tvStations.find(t => t.id === tvId);
      tv.console = $id('edit-tv-console').value;
      tv.pricePerGame = Number($id('edit-tv-price').value);
      tv.durationMins = Number($id('edit-tv-mins').value);
      tv.remainingSec = tv.durationMins * 60;
      tv.running = false;
      tv.notified = false;
      saveDB();
      closeModal();
      renderTVStations();
      showToast('TV Updated', `${tv.name} configured to ${tv.console} @ ${formatNaira(tv.pricePerGame)}`, 'success');
    }

    function openAddTvStationModal() {
      const user = getCurrentUser();
      const nextNum = user.tvStations.length + 1;
      user.tvStations.push({
        id: Date.now(),
        name: `TV ${nextNum}`,
        console: 'PS4',
        pricePerGame: 300,
        durationMins: 10,
        remainingSec: 600,
        running: false,
        notified: false
      });
      saveDB();
      renderTVStations();
      showToast('TV Added', `TV ${nextNum} added to your Game Center.`, 'success');
    }

    // Global 1-Second Interval for TV Timers + Automatic Expiry Watcher
    setInterval(() => {
      const user = getCurrentUser();
      if (!user) return;
      let changed = false;

      if (user.tvStations) {
        user.tvStations.forEach(tv => {
          if (tv.running && tv.remainingSec > 0) {
            const passed = Math.floor((Date.now() - (tv.lastTick || Date.now() - 1000)) / 1000);
            if (passed < 1) return;
            tv.lastTick = (tv.lastTick || Date.now() - 1000) + passed * 1000;
            tv.remainingSec = Math.max(0, tv.remainingSec - passed);
            changed = true;
            if (tv.remainingSec === 0 && !tv.notified) {
              tv.running = false;
              tv.notified = true;
              showToast(
                `⏱ ${tv.name} (${tv.console}) Time Exhausted!`,
                `Player's ${tv.durationMins}-minute session has finished. Tap to confirm.`,
                'warning'
              );
              window.exAlarm?.(`${tv.name} time up!`, `${tv.name} has finished ${tv.durationMins} minutes.`);
            }
          }
        });
      }

      if (changed) {
        saveDB();
        renderTVStations();
      }

      // Automatic Subscription Expiry Watcher
      const isCurrentlyActive = user.subscriptionStatus === 'active';
      if (isCurrentlyActive && new Date(user.subscriptionExpiry).getTime() <= Date.now()) {
        user.subscriptionStatus = 'expired';
        saveDB();
        updateSubscriptionUI();
        showToast('Subscription Expired', 'Your subscription duration has ended. Please renew to continue.', 'warning');
      }
    }, 1000);

    // =========================================================================
    // STOCK HELPERS (stock count, cost price, low-stock alert)
    // =========================================================================
    const LOW_STOCK_AT = 5;
    const isPharmacy = u => /pharm/i.test((u && u.category) || '');
    function findProduct(user, name) {
      const n = String(name || '').trim().toLowerCase();
      return user.products.find(p => p.name.trim().toLowerCase() === n);
    }
    function stockAlert(p) {
      if (typeof p.stock !== 'number') return;
      if (p.stock <= 0) showToast('Out of Stock', `${p.name} is finished. Record new stock in Goods In.`, 'warning');
      else if (p.stock <= LOW_STOCK_AT) showToast('Low Stock', `${p.name}: only ${p.stock} left.`, 'warning');
    }

    // =========================================================================
    // 8. MY PRODUCTS & FIXED PRICES PAGE
    // =========================================================================
    function renderProductsPage() {
      const user = getCurrentUser();
      if (!user) return;
      const grid = $id('products-list-grid');
      if (!grid) return;

      const q = ($id('product-search-input')?.value || '').toLowerCase();
      const filtered = user.products.filter(p => p.name.toLowerCase().includes(q));

      if (filtered.length === 0) {
        grid.innerHTML = `<div class="col-span-full ios-glass rounded-3xl p-8 text-center text-sm text-slate-500">No matching products found. Click "Register New Product" to add items.</div>`;
        return;
      }

      grid.innerHTML = filtered.map(p => `
        <div class="ios-glass ios-glass-hover rounded-3xl p-5 flex items-center justify-between">
          <div>
            <span class="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-burgundy-800/10 text-burgundy-800 dark:text-rose-300">${p.category || 'General'}</span>
            <h4 class="font-bold text-base mt-1.5">${p.name}</h4>
            <p class="font-display font-extrabold text-lg text-burgundy-800 dark:text-rose-400">${formatNaira(p.price)}</p>
          </div>
          <button type="button" onclick="deleteProduct('${p.id}')" class="btn-tactile w-9 h-9 rounded-xl bg-crimson-600/10 text-crimson-600 hover:bg-crimson-600 hover:text-white flex items-center justify-center">
            <i class="fa-solid fa-trash-can text-xs"></i>
          </button>
        </div>
      `).join('');
    }

    function openAddProductModal() {
      openModal(`
        <div class="space-y-4">
          <h3 class="font-display font-extrabold text-xl">Register Product & Fixed Price</h3>
          <form onsubmit="handleAddProduct(event)" class="space-y-3.5">
            <div>
              <label class="block text-xs font-semibold mb-1">Product Name</label>
              <input type="text" id="new-prod-name" required placeholder="e.g. Peak Milk Tin, Predator, Bread" class="w-full px-4 py-3 rounded-2xl bg-white/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-sm" />
            </div>
            <div>
              <label class="block text-xs font-semibold mb-1">Fixed Selling Price (₦)</label>
              <input type="number" id="new-prod-price" required min="1" placeholder="e.g. 500" class="w-full px-4 py-3 rounded-2xl bg-white/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-sm font-bold" />
            </div>
            <div>
              <label class="block text-xs font-semibold mb-1">Cost Price per Unit (₦) <span class="text-slate-400 font-normal">optional</span></label>
              <input type="number" id="new-prod-cost" min="0" step="any" placeholder="e.g. 350" class="w-full px-4 py-3 rounded-2xl bg-white/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-sm font-bold" />
            </div>
            <div>
              <label class="block text-xs font-semibold mb-1">Stock on Hand <span class="text-slate-400 font-normal">optional</span></label>
              <input type="number" id="new-prod-stock" min="0" placeholder="e.g. 24" class="w-full px-4 py-3 rounded-2xl bg-white/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-sm font-bold" />
            </div>
            ${isPharmacy(user) ? `<div>
              <label class="block text-xs font-semibold mb-1">Expiry Date <span class="text-slate-400 font-normal">optional</span></label>
              <input type="date" id="new-prod-expiry" class="w-full px-4 py-3 rounded-2xl bg-white/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-sm font-bold" />
            </div>` : ''}
            <div>
              <label class="block text-xs font-semibold mb-1">Category Tag</label>
              <input type="text" id="new-prod-cat" placeholder="e.g. Drinks, Groceries, Gaming" class="w-full px-4 py-3 rounded-2xl bg-white/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-sm" />
            </div>
            <div class="flex gap-2 pt-2">
              <button type="button" onclick="closeModal()" class="btn-tactile px-4 py-3 rounded-2xl ios-glass text-xs font-bold">Cancel</button>
              <button type="submit" class="btn-tactile flex-1 py-3 rounded-2xl bg-burgundy-800 text-white text-xs font-bold">Save Product</button>
            </div>
          </form>
        </div>
      `);
    }

    function handleAddProduct(e) {
      e.preventDefault();
      const user = getCurrentUser();
      const name = $id('new-prod-name').value.trim();
      const price = Number($id('new-prod-price').value);
      const category = $id('new-prod-cat').value.trim() || 'General';

      const product = { id: 'p_' + Date.now(), name, price, category };
      const costVal = $id('new-prod-cost').value, stockVal = $id('new-prod-stock').value;
      if (costVal !== '') product.cost = Math.max(0, Number(costVal));
      if (stockVal !== '') product.stock = Math.max(0, Number(stockVal));
      const expiryVal = $id('new-prod-expiry').value;
      if (expiryVal) product.expiry = expiryVal;
      user.products.unshift(product);
      saveDB();
      closeModal();
      renderProductsPage();
      showToast('Product Registered', `${name} (${formatNaira(price)}) saved to catalog.`, 'success');
    }

    function deleteProduct(id) {
      const user = getCurrentUser();
      user.products = user.products.filter(p => p.id !== id);
      saveDB();
      renderProductsPage();
      showToast('Removed', 'Product removed from catalog.', 'info');
    }

    // =========================================================================
    // 9. MONEY OUT (EXPENSES) & GOODS IN
    // =========================================================================
    function handleRecordGoodsIn(e) {
      e.preventDefault();
      const user = getCurrentUser();
      const name = $id('goods-name').value.trim();
      const qty = Number($id('goods-qty').value);
      const amount = Number($id('goods-amount').value);

      user.goodsIn.unshift({ id: 'g_' + Date.now(), name, qty, amount, date: getTodayISO() });
      const product = findProduct(user, name);
      if (product) product.stock = (typeof product.stock === 'number' ? product.stock : 0) + qty;
      saveDB();
      e.target.reset();
      refreshAllViews();
      showToast('Goods In Recorded', `Added ${qty}x ${name} (${formatNaira(amount)})` + (product ? ` • Stock is now ${product.stock}` : ''), 'success');
    }

    function handleRecordExpense(e) {
      e.preventDefault();
      const user = getCurrentUser();
      const title = $id('expense-title').value.trim();
      const amount = Number($id('expense-amount').value);

      user.expenses.unshift({ id: 'e_' + Date.now(), title, amount, date: getTodayISO() });
      saveDB();
      e.target.reset();
      refreshAllViews();
      showToast('Expense Recorded', `${title} — ${formatNaira(amount)} logged.`, 'warning');
    }

    function renderInventoryPage() {
      const user = getCurrentUser();
      if (!user) return;
      const gList = $id('goods-in-list');
      const eList = $id('expenses-list');
      if (!gList || !eList) return;
      const nameList = $id('goods-name-list');
      if (nameList) nameList.innerHTML = user.products.map(p => `<option value="${p.name.replace(/"/g, '&quot;')}"></option>`).join('');

      gList.innerHTML = user.goodsIn.length === 0
        ? '<p class="text-xs text-slate-400">No goods imported yet.</p>'
        : user.goodsIn.map(g => `
          <div class="p-3 rounded-2xl bg-white/60 dark:bg-white/5 flex items-center justify-between text-xs">
            <div>
              <p class="font-bold">${g.name} <span class="text-emerald-600">(${g.qty} units)</span></p>
              <p class="text-[11px] text-slate-400">${g.date}</p>
            </div>
            <span class="font-extrabold">${formatNaira(g.amount)}</span>
          </div>
        `).join('');

      eList.innerHTML = user.expenses.length === 0
        ? '<p class="text-xs text-slate-400">No expenses recorded yet.</p>'
        : user.expenses.map(ex => `
          <div class="p-3 rounded-2xl bg-white/60 dark:bg-white/5 flex items-center justify-between text-xs">
            <div>
              <p class="font-bold">${ex.title}</p>
              <p class="text-[11px] text-slate-400">${ex.date}</p>
            </div>
            <span class="font-extrabold text-crimson-600">-${formatNaira(ex.amount)}</span>
          </div>
        `).join('');
    }

    // =========================================================================
    // 10. DEBTS MANAGEMENT PAGE
    // =========================================================================
    function renderDebtsPage() {
      const user = getCurrentUser();
      if (!user) return;
      const container = $id('debts-list-container');
      if (!container) return;

      const unpaid = user.sales.filter(s => !s.paid);
      const total = unpaid.reduce((acc, s) => acc + Number(s.amount), 0);
      $id('total-debts-banner').innerText = formatNaira(total);

      if (unpaid.length === 0) {
        container.innerHTML = `<div class="ios-glass rounded-3xl p-8 text-center text-sm text-slate-500">🎉 Zero unpaid debts! Every customer has settled.</div>`;
        return;
      }

      container.innerHTML = unpaid.map(s => {
        const itemsBreakdown = (s.items && s.items.length)
          ? s.items.map(i => `<span class="inline-block mr-2 mb-1 px-2 py-0.5 rounded-lg bg-slate-900/5 dark:bg-white/10 text-xs">${i.name}: <strong>${i.qty} × ${formatNaira(i.unitPrice)}</strong> = ${formatNaira(i.subtotal || i.qty * i.unitPrice)}</span>`).join('')
          : `<span class="text-sm font-semibold">${s.item}</span>`;

        return `
          <div class="ios-glass rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div class="space-y-1.5">
              <div class="debt-meta">
                <span class="px-2.5 py-0.5 rounded-full bg-crimson-600/15 text-crimson-600 text-xs font-bold">${s.customerTag}</span>
                ${s.debtorName ? `<span class="text-xs font-bold text-burgundy-800 dark:text-rose-400">• ${s.debtorName}</span>` : ''}
                <input type="tel" value="${s.debtorPhone || ''}" onchange="saveDebtorPhone('${s.id}', this.value)" placeholder="Customer phone number" class="debt-phone" />
                <span class="debt-when">${s.date} • ${s.time}</span>
              </div>
              <div class="flex flex-wrap pt-0.5">${itemsBreakdown}</div>
              <p class="font-display font-extrabold text-lg text-crimson-600">Total Owed: ${formatNaira(s.amount)}</p>
            </div>
            <div class="debt-actions">
              <button type="button" onclick="sendDebtReminder('${s.id}')" class="debt-btn debt-wa">
                <span class="debt-ic">💬</span><span>WhatsApp reminder</span>
              </button>
              <button type="button" onclick="markDebtAsPaid('${s.id}')" class="debt-btn debt-paid">
                <span class="debt-ic">✓</span><span>Mark as paid</span>
              </button>
            </div>
          </div>
        `;
      }).join('');
    }

    function downloadBackup() {
      const user = getCurrentUser();
      if (!user) return;
      const root = user.parent || user.id;
      const stores = db.users.filter(s => s.id === root || s.parent === root).map(s => { const { pass, ...rest } = s; return rest; });
      const file = { app: 'Ex-Rec', exportedAt: new Date().toISOString(), stores };
      const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `Ex-Rec_Backup_${(user.bizName || 'Business').replace(/\s+/g, '_')}_${getTodayISO()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      showToast('Backup Downloaded', 'Keep this file safe. It holds all your records.', 'success');
    }
    if (isAdminSession) $id('backup-row').classList.add('hidden');

    // Restore: load a downloaded backup file into the current store (login and subscription are not touched)
    const RESTORE_KEYS = ['products', 'categories', 'sales', 'expenses', 'goodsIn', 'tvStations', 'rooms', 'measurements'];
    let pendingRestore = null;
    function handleRestoreFile(input) {
      const file = input.files && input.files[0];
      input.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        let data = null;
        try { data = JSON.parse(reader.result); } catch (err) {}
        if (!data || data.app !== 'Ex-Rec' || !Array.isArray(data.stores) || !data.stores.length) {
          showToast('Not a Backup File', 'Choose a backup file downloaded from Ex-Rec.', 'warning');
          return;
        }
        pendingRestore = data;
        const user = getCurrentUser();
        const safe = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        const pick = Math.max(0, data.stores.findIndex(st => st.id === user.id));
        openModal(`
          <form onsubmit="confirmRestore(event)" class="space-y-3.5">
            <h3 class="font-display font-extrabold text-xl">Restore from Backup</h3>
            <p class="text-xs text-slate-500">Backup made on ${safe((data.exportedAt || '').slice(0, 10))}. Choose which store to load into <b>${safe(user.bizName)}</b>. This replaces its current products, sales, expenses and other records. Your login and subscription stay the same.</p>
            ${data.stores.map((st, i) => `
              <label class="flex items-center gap-3 p-3 rounded-2xl bg-slate-900/5 dark:bg-white/5 text-xs">
                <input type="radio" name="restore-store" value="${i}" ${i === pick ? 'checked' : ''} />
                <span><b>${safe(st.bizName || 'Store')}</b><br>${(st.products || []).length} products • ${(st.sales || []).length} sales • ${(st.expenses || []).length} expenses</span>
              </label>`).join('')}
            <div class="flex gap-2 pt-1">
              <button type="button" onclick="closeModal()" class="btn-tactile px-4 py-3 rounded-2xl ios-glass text-xs font-bold">Cancel</button>
              <button type="submit" class="btn-tactile flex-1 py-3 rounded-2xl bg-burgundy-800 text-white text-xs font-bold">Restore Now</button>
            </div>
          </form>`);
      };
      reader.readAsText(file);
    }

    function confirmRestore(e) {
      e.preventDefault();
      const user = getCurrentUser();
      const chosen = e.target.querySelector('input[name="restore-store"]:checked');
      const store = pendingRestore && chosen && pendingRestore.stores[Number(chosen.value)];
      if (!user || !store) return;
      RESTORE_KEYS.forEach(k => { if (Array.isArray(store[k])) user[k] = store[k]; });
      (user.tvStations || []).forEach(t => { if (t.running) t.lastTick = Date.now(); });
      pendingRestore = null;
      saveDB();
      closeModal();
      refreshAllViews();
      showToast('Backup Restored', `${(user.sales || []).length} sales and ${(user.products || []).length} products loaded.`, 'success');
    }

    function saveDebtorPhone(saleId, value) {
      const user = getCurrentUser();
      const sale = user.sales.find(x => x.id === saleId);
      if (!sale) return;
      sale.debtorPhone = value.trim();
      saveDB();
    }

    function sendDebtReminder(saleId) {
      const user = getCurrentUser();
      const sale = user.sales.find(x => x.id === saleId);
      if (!sale) return;

      // Clean the number: Nigerian numbers starting with 0 become 234...
      let phone = (sale.debtorPhone || '').replace(/\D/g, '');
      if (phone.startsWith('00')) phone = phone.slice(2);
      else if (phone.startsWith('0')) phone = '234' + phone.slice(1);
      if (phone.length < 10) {
        showToast('Phone number needed', 'Type the customer\'s phone number on this card first.', 'warning');
        return;
      }

      const unit = user.category === 'Game Center' ? 'game' : 'session';
      const what = sale.tabGames
        ? ` for ${sale.tabGames} ${unit}${sale.tabGames === 1 ? '' : 's'}`
        : (sale.items && sale.items.length ? ' for ' + sale.items.map(i => `${i.qty} × ${i.name}`).join(', ') : '');
      const name = sale.debtorName ? ' ' + sale.debtorName : '';
      const msg = `Hi${name}, you owe ${formatNaira(sale.amount)}${what}. Please pay when you can. Thank you.`;

      window.open('https://wa.me/' + phone + '?text=' + encodeURIComponent(msg), '_blank');
    }

    function markDebtAsPaid(saleId) {
      const user = getCurrentUser();
      const sale = user.sales.find(s => s.id === saleId);
      if (sale) {
        sale.paid = true;
        saveDB();
        refreshAllViews();
        showToast('Debt Settled!', `${sale.customerTag} (${formatNaira(sale.amount)}) marked as Paid.`, 'success');
      }
    }

    // =========================================================================
    // 11. TODAY'S RECORD & DAILY PDF DOWNLOAD
    // =========================================================================
    function renderRecordsPage() {
      const user = getCurrentUser();
      if (!user) return;
      const tbody = $id('records-table-body');
      if (!tbody) return;

      const selectedDate = $id('records-date-picker')?.value || getTodayISO();
      const daySales = user.sales.filter(s => s.date === selectedDate);

      const gross = daySales.reduce((a, s) => a + Number(s.amount), 0);
      const cash = daySales.filter(s => s.paid).reduce((a, s) => a + Number(s.amount), 0);
      const debt = daySales.filter(s => !s.paid).reduce((a, s) => a + Number(s.amount), 0);

      $id('rec-gross-sales').innerText = formatNaira(gross);
      $id('rec-cash-received').innerText = formatNaira(cash);
      $id('rec-unpaid-debt').innerText = formatNaira(debt);
      $id('rec-customer-count').innerText = daySales.length;

      if (daySales.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="py-8 text-center text-xs text-slate-400">No sales recorded for ${selectedDate}.</td></tr>`;
        return;
      }

      tbody.innerHTML = daySales.map(s => {
        const itemizedHtml = (s.items && s.items.length)
          ? `<div class="space-y-1">
              ${s.items.map(i => `
                <div class="flex items-center justify-between gap-3 text-xs bg-slate-900/5 dark:bg-white/5 px-2.5 py-1 rounded-lg">
                  <span class="font-semibold">${i.name}</span>
                  <span class="text-slate-500 dark:text-slate-300 shrink-0">${i.qty} × ${formatNaira(i.unitPrice)} = <strong class="text-slate-800 dark:text-white">${formatNaira(i.subtotal || i.qty * i.unitPrice)}</strong></span>
                </div>
              `).join('')}
              ${s.debtorName ? `<p class="text-[11px] text-crimson-600 font-semibold pt-0.5">Note: ${s.debtorName}</p>` : ''}
            </div>`
          : `<span class="font-medium">${s.item} ${s.debtorName ? `<span class="text-xs text-slate-400">(${s.debtorName})</span>` : ''}</span>`;

        return `
          <tr class="hover:bg-burgundy-800/5 transition align-top">
            <td class="py-3.5 px-4 font-bold text-burgundy-800 dark:text-rose-400 whitespace-nowrap">${s.customerTag}</td>
            <td class="py-3.5 px-4 min-w-[230px]">${itemizedHtml}</td>
            <td class="py-3.5 px-4 font-extrabold whitespace-nowrap">${formatNaira(s.amount)}</td>
            <td class="py-3.5 px-4 whitespace-nowrap">
              <span class="px-2.5 py-1 rounded-full text-[11px] font-bold ${s.paid ? 'bg-emerald-500/15 text-emerald-600' : 'bg-crimson-600/15 text-crimson-600'}">
                ${s.paid ? 'Paid' : 'Not Paid'}
              </span>
            </td>
            <td class="py-3.5 px-4 text-xs text-slate-400 whitespace-nowrap">${s.time}</td>
          </tr>
        `;
      }).join('');
    }

    function downloadDailyPDF() {
      const user = getCurrentUser();
      if (!user || !window.jspdf) return;
      const selectedDate = $id('records-date-picker').value || getTodayISO();
      const daySales = user.sales.filter(s => s.date === selectedDate);

      const { jsPDF } = window.jspdf;
      const doc = new jsPDF();

      doc.setFillColor(128, 0, 32);
      doc.rect(0, 0, 210, 32, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(18);
      doc.text(`Ex-Rec Daily Business Report`, 14, 15);
      doc.setFontSize(10);
      doc.text(`${user.bizName} (${user.category}) • Date: ${selectedDate}`, 14, 24);

      const gross = daySales.reduce((a, s) => a + Number(s.amount), 0);
      const cash = daySales.filter(s => s.paid).reduce((a, s) => a + Number(s.amount), 0);
      const debt = daySales.filter(s => !s.paid).reduce((a, s) => a + Number(s.amount), 0);

      doc.setTextColor(30, 30, 30);
      doc.setFontSize(11);
      doc.text(`Total Sales: NGN ${gross.toLocaleString()}   |   Cash Received: NGN ${cash.toLocaleString()}   |   Unpaid Debt: NGN ${debt.toLocaleString()}`, 14, 42);

      const rows = daySales.map(s => {
        const itemsFormatted = (s.items && s.items.length)
          ? s.items.map(i => `${i.name} (${i.qty} x NGN ${Number(i.unitPrice).toLocaleString()} = NGN ${Number(i.subtotal || i.qty * i.unitPrice).toLocaleString()})`).join('\n')
          : s.item;
        return [
          s.customerTag,
          itemsFormatted,
          `NGN ${Number(s.amount).toLocaleString()}`,
          s.paid ? 'Paid' : 'Not Paid (Debt)',
          s.time
        ];
      });

      doc.autoTable({
        startY: 48,
        head: [['Customer', 'Items Bought (Qty x Unit Price)', 'Total', 'Status', 'Time']],
        body: rows.length ? rows : [['-', 'No sales recorded for this date', '-', '-', '-']],
        headStyles: { fillColor: [128, 0, 32] }
      });

      doc.save(`Ex-Rec_${user.bizName.replace(/\s+/g, '_')}_${selectedDate}.pdf`);
      showToast('PDF Downloaded', `Saved daily report for ${selectedDate}`, 'success');
    }

    // =========================================================================
    // 12. ANALYTICS & CENTURIAL LEDGER + SCROLLABLE CHART.JS
    // =========================================================================
    let currentAnalyticsPeriod = 'today';
    let currentChartGranularity = 'week';
    let salesChartInstance = null;

    function setAnalyticsPeriod(period) {
      currentAnalyticsPeriod = period;
      document.querySelectorAll('.period-btn').forEach(btn => {
        if (btn.dataset.period === period) {
          btn.classList.add('bg-burgundy-800', 'text-white');
        } else {
          btn.classList.remove('bg-burgundy-800', 'text-white');
        }
      });
      renderAnalyticsPage();
    }

    function setChartGranularity(gran) {
      currentChartGranularity = gran;
      document.querySelectorAll('.gran-btn').forEach(btn => {
        if (btn.dataset.gran === gran) {
          btn.classList.add('bg-burgundy-800', 'text-white');
          btn.classList.remove('ios-glass');
        } else {
          btn.classList.remove('bg-burgundy-800', 'text-white');
          btn.classList.add('ios-glass');
        }
      });
      renderAnalyticsChart();
    }

    function isDateInPeriod(dateStr, period) {
      const target = new Date(dateStr);
      const now = new Date();
      const diffDays = (now - target) / (1000 * 60 * 60 * 24);

      if (period === 'today') return dateStr === getTodayISO();
      if (period === 'week') return diffDays >= -1 && diffDays <= 7;
      if (period === 'month') return target.getMonth() === now.getMonth() && target.getFullYear() === now.getFullYear();
      if (period === 'year') return target.getFullYear() === now.getFullYear();
      if (period === 'yesterday') { const y = new Date(Date.now() - 86400000); return dateStr === new Date(y - y.getTimezoneOffset() * 60000).toISOString().split('T')[0]; }
      if (period === 'decade') return target.getFullYear() > now.getFullYear() - 10;
      return true;
    }

    function renderAnalyticsPage() {
      const user = getCurrentUser();
      if (!user) return;

      const fSales = user.sales.filter(s => isDateInPeriod(s.date, currentAnalyticsPeriod));
      const fExp = user.expenses.filter(e => isDateInPeriod(e.date, currentAnalyticsPeriod));
      const fGoods = user.goodsIn.filter(g => isDateInPeriod(g.date, currentAnalyticsPeriod));

      const totalSales = fSales.reduce((a, s) => a + Number(s.amount), 0);
      const cashReceived = fSales.filter(s => s.paid).reduce((a, s) => a + Number(s.amount), 0);
      const debtOwed = fSales.filter(s => !s.paid).reduce((a, s) => a + Number(s.amount), 0);
      const totalExp = fExp.reduce((a, e) => a + Number(e.amount), 0);
      const totalGoods = fGoods.reduce((a, g) => a + Number(g.amount), 0);
      const leftAfterExpenses = cashReceived - totalExp;

      $id('ana-sales').innerText = formatNaira(totalSales);
      $id('ana-cash').innerText = formatNaira(cashReceived);
      $id('ana-expenses').innerText = formatNaira(totalExp);
      $id('ana-goods-in').innerText = formatNaira(totalGoods);
      $id('ana-debt').innerText = formatNaira(debtOwed);
      $id('ana-net').innerText = formatNaira(leftAfterExpenses);

      // Profit on paid sales = (selling price - cost price) x qty, for items that have a cost price
      let profit = 0;
      fSales.filter(s => s.paid).forEach(s => (s.items || []).forEach(i => {
        const cost = typeof i.cost === 'number' ? i.cost : findProduct(user, i.name)?.cost;
        if (typeof cost === 'number') profit += (Number(i.unitPrice) - cost) * Number(i.qty);
      }));
      $id('ana-profit').innerText = formatNaira(profit);

      renderAnalyticsChart();
    }

    function renderAnalyticsChart() {
      const canvas = $id('sales-progress-chart');
      if (!canvas || !canvas.getContext || typeof Chart === 'undefined') return;
      const user = getCurrentUser();
      if (!user) return;

      // Forex-style candles built from your running money position:
      //   paid sales push it UP; debts (unpaid sales), goods in and expenses push it DOWN.
      //   Open = where the previous candle closed. Every transaction in the period, in the order it
      //   happened, moves the line. High / Low = the highest / lowest it reached, Close = where it ended.
      const yr = new Date().getFullYear();
      let labels, bucketOf;
      if (currentChartGranularity === 'week') {
        labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
        bucketOf = s => (new Date(s.date).getDay() + 6) % 7;
      } else if (currentChartGranularity === 'month') {
        labels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        bucketOf = s => new Date(s.date).getMonth();
      } else if (currentChartGranularity === 'year') {
        labels = [yr - 4, yr - 3, yr - 2, yr - 1, yr].map(String);
        bucketOf = s => labels.indexOf(s.date.slice(0, 4));
      } else {
        labels = Array.from({length: 10}, (_, i) => String(yr - 9 + i));
        bucketOf = s => labels.indexOf(s.date.slice(0, 4));
      }

      const stamp = (id, date) => { const m = String(id || '').match(/(\d{12,})/); return m ? Number(m[1]) : new Date(date).getTime(); };
      const events = labels.map(() => []);
      const add = (list, kind, move) => list.forEach(x => {
        const i = bucketOf(x);
        if (i < 0) return;
        events[i].push({ kind, move: move(x), at: stamp(x.id, x.date) });
      });
      add(user.sales.filter(s => s.paid), 'paid', s => Number(s.amount) || 0);
      add(user.sales.filter(s => !s.paid), 'debt', s => -(Number(s.amount) || 0));
      add(user.goodsIn, 'goods', g => -(Number(g.amount) || 0));
      add(user.expenses, 'exp', e => -(Number(e.amount) || 0));

      let carry = 0;
      const candles = events.map(list => {
        list.sort((a, b) => a.at - b.at);
        const open = carry;
        let level = open, high = open, low = open;
        const sum = { paid: 0, debt: 0, goods: 0, exp: 0 };
        list.forEach(e => {
          level += e.move;
          sum[e.kind] += Math.abs(e.move);
          high = Math.max(high, level);
          low = Math.min(low, level);
        });
        carry = level;
        return { open, close: level, high, low, sum };
      });
      const bullish = c => c.close >= c.open;
      const BURGUNDY = '#800020';

      // Draws the thin high-low line (wick) behind each candle body
      const wickPlugin = {
        id: 'candleWicks',
        beforeDatasetsDraw(chart) {
          const { ctx, scales: { y } } = chart;
          ctx.save();
          ctx.strokeStyle = BURGUNDY;
          ctx.lineWidth = 2;
          chart.getDatasetMeta(0).data.forEach((bar, i) => {
            const c = candles[i];
            if (!c) return;
            ctx.beginPath();
            ctx.moveTo(bar.x, y.getPixelForValue(c.high));
            ctx.lineTo(bar.x, y.getPixelForValue(c.low));
            if (c.open === c.close) {
              const py = y.getPixelForValue(c.close);
              ctx.moveTo(bar.x - bar.width / 2, py);
              ctx.lineTo(bar.x + bar.width / 2, py);
            }
            ctx.stroke();
          });
          ctx.restore();
        }
      };

      if (salesChartInstance) salesChartInstance.destroy();

      salesChartInstance = new Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: {
          labels,
          datasets: [{
            label: 'Sales (₦)',
            data: candles.map(c => [Math.min(c.open, c.close), Math.max(c.open, c.close)]),
            backgroundColor: candles.map(c => bullish(c) ? '#ffffff' : BURGUNDY),
            borderColor: BURGUNDY,
            borderWidth: 2,
            borderSkipped: false,
            categoryPercentage: 0.8,
            barPercentage: 0.55
          }]
        },
        plugins: [wickPlugin],
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: ctx => {
                  const c = candles[ctx.dataIndex];
                  return [
                    `${bullish(c) ? '▲ Closed higher' : '▼ Closed lower'}`,
                    `Open: ${formatNaira(c.open)}   Close: ${formatNaira(c.close)}`,
                    `High: ${formatNaira(c.high)}   Low: ${formatNaira(c.low)}`,
                    `Paid sales: +${formatNaira(c.sum.paid)}`,
                    `Debts: -${formatNaira(c.sum.debt)}`,
                    `Goods in: -${formatNaira(c.sum.goods)}`,
                    `Expenses: -${formatNaira(c.sum.exp)}`
                  ];
                }
              }
            }
          },
          scales: {
            y: {
              grid: { color: ctx => ctx.tick.value === 0 ? 'rgba(128, 0, 32, 0.45)' : 'rgba(128, 0, 32, 0.08)' }
            },
            x: {
              grid: { display: false }
            }
          }
        }
      });
    }

    // =========================================================================
    // 13. SUBSCRIPTION PLANS, COPY ACCOUNT & RECEIPT UPLOAD
    // =========================================================================
    let chosenPlan = { name: 'Monthly Plan', price: 2000 };

    function selectSubscriptionPlan(name, price) {
      chosenPlan = { name, price };
      $id('selected-plan-chip').innerText = `Selected: ${name} (${formatNaira(price)})`;
      $id('payment-instruction-card').scrollIntoView({ behavior: 'smooth' });
      showToast('Plan Selected', `${name} (${formatNaira(price)}) ready for payment.`, 'info');
    }

    function copyAccountNumber() {
      const text = '7025278855';
      const tempInput = document.createElement('input');
      tempInput.value = text;
      document.body.appendChild(tempInput);
      tempInput.select();
      document.execCommand('copy');
      document.body.removeChild(tempInput);
      showToast('Copied Opay Number', '7025278855 (Excellent Enebia) copied to clipboard!', 'success');
    }

    function submitPaymentReceipt(e) {
      e.preventDefault();
      const user = getCurrentUser();
      if (!user) return;
      const fileInput = $id('receipt-file-input');
      if (!fileInput.files || !fileInput.files[0]) return;

      const file = fileInput.files[0];
      const reader = new FileReader();
      reader.onload = function (evt) {
        db.receipts.unshift({
          id: 'rcpt_' + Date.now(),
          userId: user.id,
          bizName: user.bizName,
          owner: user.owner,
          planName: chosenPlan.name,
          amount: chosenPlan.price,
          fileName: file.name,
          fileType: file.type,
          fileData: evt.target.result,
          status: 'pending',
          submittedAt: new Date().toLocaleString()
        });
        if (user && user.subscriptionStatus !== 'active') {
          user.subscriptionStatus = 'awaiting_approval';
        }
        saveDB();
        updateSubscriptionUI();
        fileInput.value = '';

        openModal(`
          <div class="text-center space-y-4 py-2">
            <div class="w-16 h-16 rounded-3xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center text-3xl mx-auto">
              <i class="fa-solid fa-clock-rotate-left"></i>
            </div>
            <h3 class="font-display font-extrabold text-2xl">Receipt Submitted Successfully!</h3>
            <p class="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Your account is now <strong>under review</strong>. Our team will verify your payment and respond to you <strong>within 24 hours</strong>.
            </p>
            <div class="p-3.5 rounded-2xl bg-burgundy-800/5 dark:bg-white/5 text-xs text-slate-500">
              Plan Requested: <strong>${chosenPlan.name} (${formatNaira(chosenPlan.price)})</strong>
            </div>
            ${window.approvalAlertBtn ? window.approvalAlertBtn() : ''}
            <button type="button" onclick="closeModal()" class="btn-tactile w-full py-3.5 rounded-2xl bg-burgundy-800 text-white font-bold text-sm">
              Got It
            </button>
          </div>
        `);
      };
      reader.readAsDataURL(file);
    }

    // =========================================================================
    // 14. CONTACT FORM -> DIRECT WHATSAPP (+2347025278855)
    // =========================================================================
    function sendToWhatsApp() {
      const sender = $id('contact-sender-name').value.trim();
      const msg = $id('contact-whatsapp-msg').value.trim();
      if (!msg) {
        showToast('Empty Message', 'Please write your message before sending.', 'warning');
        return;
      }

      const fullText = sender ? `Hello Ex-Rec Admin (from ${sender}):\n${msg}` : msg;

      const temp = document.createElement('textarea');
      temp.value = fullText;
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      document.body.removeChild(temp);

      const waUrl = `https://wa.me/2347025278855?text=${encodeURIComponent(fullText)}`;
      showToast('Opening WhatsApp...', 'Message copied & pre-filled in WhatsApp box!', 'success');
      window.open(waUrl, '_blank');
    }

    // =========================================================================
    // 15. SETTINGS (LIGHT DEFAULT / DARK TOGGLE / CATEGORY)
    // =========================================================================
    function toggleDarkMode() {
      const html = document.documentElement;
      const isDark = html.classList.toggle('dark');
      db.darkMode = isDark;
      saveDB();
      $id('dark-mode-toggle-btn').innerText = isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode';
      showToast('Theme Updated', isDark ? 'Dark Glass Mode enabled' : 'Light Glass Mode enabled', 'info');
    }

    function updateBusinessCategory(newCat) {
      const user = getCurrentUser();
      if (!user) return;
      user.category = newCat;
      saveDB();
      $id('header-category-badge').innerText = newCat;
      refreshAllViews();
      showToast('Category Changed', `Workspace switched to ${newCat}`, 'success');
    }

    function toggleGameCenterVisibility() {
      const user = getCurrentUser();
      if (!user) return;
      user.showGameCenter = user.showGameCenter === 'yes' ? 'no' : 'yes';
      saveDB();
      $id('toggle-gc-btn').innerText = user.showGameCenter === 'yes' ? 'Visible' : 'Hidden';
      refreshAllViews();
    }

    // =========================================================================
    // 16. ADMIN LOGIN & MANUAL PAYMENT VERIFICATION DASHBOARD
    // =========================================================================
    