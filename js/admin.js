const photoBox = u => u && u.photo ? `<div class="grid grid-cols-2 gap-2"><figure class="text-center"><img src="${u.photo}" alt="Owner photo" class="w-full max-h-48 object-cover rounded-xl" /><figcaption class="text-[10px] text-slate-500">Owner photo</figcaption></figure><figure class="text-center"><img src="${u.bizPhoto || ''}" alt="Business front" class="w-full max-h-48 object-cover rounded-xl" /><figcaption class="text-[10px] text-slate-500">Business front</figcaption></figure></div>` : '<p class="text-[11px] text-amber-600 font-semibold">No owner or business photo on file.</p>';
function openAdminLoginModal() {
      toggleMenuDrawer(false);
      openModal(`
        <div class="space-y-4 w-full max-w-md mx-auto" style="max-height:78dvh;overflow-y:auto;padding:2px 2px max(12px,env(safe-area-inset-bottom));-webkit-overflow-scrolling:touch">
          <div class="w-12 h-12 rounded-2xl bg-burgundy-800 text-white flex items-center justify-center text-xl">
            <i class="fa-solid fa-shield-halved"></i>
          </div>
          <h3 class="font-display font-extrabold text-xl">Ex-Rec Admin Login</h3>
          <p class="text-sm text-slate-500">Sign in securely from any phone, tablet, or computer with your admin account. Internet is required.</p>
          <form onsubmit="handleAdminLogin(event)" class="space-y-4" autocomplete="on">
            <div>
              <label for="admin-login-id" class="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Admin Email</label>
              <input type="email" id="admin-login-id" value="enebiae@gmail.com" inputmode="email" autocomplete="username" autocapitalize="none" spellcheck="false" required class="w-full min-w-0 px-4 py-4 rounded-2xl bg-white/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-base focus:outline-none focus:ring-2 focus:ring-burgundy-800" />
            </div>
            <div>
              <label for="admin-login-pass" class="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Admin Password</label>
              <input type="password" id="admin-login-pass" placeholder="Enter your password" autocomplete="current-password" required class="w-full min-w-0 px-4 py-4 rounded-2xl bg-white/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-base focus:outline-none focus:ring-2 focus:ring-burgundy-800" />
            </div>
            <div class="flex flex-col-reverse sm:flex-row gap-2 pt-2">
              <button type="button" onclick="closeModal()" class="btn-tactile w-full sm:w-auto px-4 py-4 rounded-2xl ios-glass text-sm font-bold">Cancel</button>
              <button type="submit" class="btn-tactile w-full sm:flex-1 py-4 rounded-2xl bg-burgundy-800 text-white text-sm font-bold shadow-lg">Enter Admin Dashboard</button>
            </div>
          </form>
        </div>
      `);
    }

    function handleAdminLogin(e) {
      e.preventDefault();
      const id = $id('admin-login-id').value.trim().toLowerCase();
      const pass = $id('admin-login-pass').value.trim();

      if (false) {
        isAdminSession = true;
        closeModal();
        if (!getCurrentUser() && db.users.length === 0) {
          loadDemoAccount();
        } else if (!getCurrentUser()) {
          db.currentUserId = db.users[0].id;
          launchAppForUser();
        }
        renderAdminDashboard();
        navigateTo('admin');
        showToast('Admin Authenticated', 'Welcome to Ex-Rec Control Center', 'success');
      } else {
        showToast('Access Denied', 'Invalid Admin ID or Password.', 'danger');
      }
    }

    // Which receipts / accounts the lists show. The home cards and filter chips set these.
    var adminFilters = { receipts: 'all', accounts: 'all' };
    function shownAdminReceipts() {
      return adminFilters.receipts === 'all' ? db.receipts : db.receipts.filter(r => r.status === adminFilters.receipts);
    }
    function adminAccountMatches(u) {
      if (adminFilters.accounts === 'all') return true;
      const live = u.subscriptionStatus === 'active' && new Date(u.subscriptionExpiry) > new Date();
      return adminFilters.accounts === 'active' ? live : !live;
    }

    function renderAdminDashboard() {
      $id('admin-total-users').innerText = db.users.length;
      $id('admin-pending-receipts').innerText = db.receipts.filter(r => r.status === 'pending').length;
      const psa = $id('admin-pending-subadmins'); if (psa) psa.innerText = (db.agents || []).filter(a => a.status === 'pending').length;
      const reqd = (db.payouts || []).filter(p => p.status === 'requested'), ppc = $id('admin-pending-payouts'), ppa = $id('admin-pending-payouts-amt');
      if (ppc) ppc.innerText = reqd.length; if (ppa) ppa.innerText = reqd.length ? formatNaira(reqd.reduce((t, p) => t + Number(p.amount || 0), 0)) + ' requested' : '';
      $id('admin-active-subs').innerText = db.users.filter(u => u.subscriptionStatus === 'active' && new Date(u.subscriptionExpiry) > new Date()).length;

      const approvedSubRevenue = db.receipts.filter(r => r.status === 'approved').reduce((sum, r) => sum + Number(r.amount || 0), 0);
      const revEl = $id('admin-sub-revenue');
      if (revEl) revEl.innerText = formatNaira(approvedSubRevenue);

      // Populate Recipient Dropdown for Admin Messages
      const targetSelect = $id('admin-msg-target');
      if (targetSelect) {
        const currentVal = targetSelect.value;
        targetSelect.innerHTML = `<option value="all">📢 All Registered Businesses (Global Broadcast)</option>` +
          db.users.map(u => `<option value="${u.id}">👤 ${u.bizName} (${u.owner})</option>`).join('');
        if ([...targetSelect.options].some(o => o.value === currentVal)) {
          targetSelect.value = currentVal;
        }
      }

      // Render Published Announcements
      const annList = $id('admin-announcements-list');
      const annCount = $id('admin-msg-count');
      if (annCount) annCount.innerText = `${db.announcements.length} sent`;
      if (annList) {
        if (db.announcements.length === 0) {
          annList.innerHTML = '<p class="text-xs text-slate-400">No announcements or direct messages sent yet.</p>';
        } else {
          annList.innerHTML = db.announcements.map(a => `
            <div class="p-3.5 rounded-2xl bg-white/60 dark:bg-white/5 flex items-start justify-between gap-2 text-xs">
              <div>
                <div class="flex items-center gap-1.5">
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-burgundy-800/10 text-burgundy-800 dark:text-rose-300">${a.targetLabel}</span>
                  <span class="text-[10px] text-slate-400">${a.createdAt}</span>
                </div>
                <p class="font-bold mt-1">${a.title}</p>
                <p class="text-slate-500 dark:text-slate-300 mt-0.5">${a.body}</p>
              </div>
              <button type="button" onclick="deleteAdminAnnouncement('${a.id}')" class="btn-tactile w-7 h-7 rounded-lg bg-crimson-600/10 text-crimson-600 hover:bg-crimson-600 hover:text-white flex items-center justify-center shrink-0">
                <i class="fa-solid fa-trash-can text-[11px]"></i>
              </button>
            </div>
          `).join('');
        }
      }

      // Render Receipts Queue (filter set by the home cards or the chips above the list)
      const rList = $id('admin-receipts-list');
      const shownReceipts = shownAdminReceipts();
      if (db.receipts.length === 0) {
        rList.innerHTML = '<p class="text-xs text-slate-400">No payment receipts submitted yet.</p>';
      } else if (shownReceipts.length === 0) {
        rList.innerHTML = '<p class="text-xs text-slate-400">No ' + adminFilters.receipts + ' receipts.</p>';
      } else {
        rList.innerHTML = shownReceipts.map(r => {
          const durationBadge = r.planName.includes('Weekly') ? '7 Days' : r.planName.includes('Yearly') ? '365 Days' : '31 Days';
          const statusColor = r.status === 'approved'
            ? 'bg-emerald-500/15 text-emerald-600'
            : (r.status === 'rejected' ? 'bg-crimson-600/15 text-crimson-600' : 'bg-amber-500/15 text-amber-600');

          return `
            <div class="p-4 rounded-2xl bg-white/60 dark:bg-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-bold text-sm">${r.bizName}</span>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${statusColor}">${r.status.toUpperCase()}</span>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-burgundy-800/10 text-burgundy-800 dark:text-rose-300">Auto-Expiry: ${durationBadge}</span>
                </div>
                <p class="text-xs text-slate-500 mt-0.5">${r.planName} (${formatNaira(r.amount)}) • File: ${r.fileName} • ${r.submittedAt}</p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <button type="button" onclick="previewReceiptModal('${r.id}')" class="btn-tactile px-3 py-2 rounded-xl ios-glass text-xs font-bold">
                  <i class="fa-solid fa-eye mr-1"></i> View Receipt
                </button>
                ${r.status === 'pending' ? `
                  <button type="button" onclick="rejectReceipt('${r.id}')" class="btn-tactile px-3 py-2 rounded-xl bg-crimson-600/15 text-crimson-600 hover:bg-crimson-600 hover:text-white text-xs font-bold">
                    Reject
                  </button>
                ` : ''}
              </div>
            </div>
          `;
        }).join('');
      }

      // Render All Users List
      const query = ($id('admin-user-search')?.value || '').toLowerCase();
      const filteredUsers = db.users.filter(u => adminAccountMatches(u) && (
        u.bizName.toLowerCase().includes(query) ||
        u.owner.toLowerCase().includes(query) ||
        u.email.toLowerCase().includes(query)
      ));

      const uList = $id('admin-users-list');
      if (filteredUsers.length === 0) {
        uList.innerHTML = '<p class="text-xs text-slate-400">No matching accounts found.</p>';
        return;
      }

      uList.innerHTML = filteredUsers.map(u => {
        const expDate = new Date(u.subscriptionExpiry);
        const isActuallyActive = u.subscriptionStatus === 'active' && expDate > new Date();
        const daysLeft = isActuallyActive ? Math.max(1, Math.ceil((expDate - new Date()) / 86400000)) : 0;
        const pending = db.receipts.find(r => r.userId === u.id && r.status === 'pending'); // Verify exists only while a purchase waits
        const userSalesTotal = u.sales.reduce((sum, s) => sum + Number(s.amount || 0), 0);

        return `
          <div class="p-4 rounded-2xl bg-white/60 dark:bg-white/5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div class="space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-bold text-sm">${u.bizName}</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${isActuallyActive ? 'bg-emerald-500/15 text-emerald-600' : 'bg-crimson-600/15 text-crimson-600'}">
                  ${isActuallyActive ? `ACTIVE (${daysLeft}d left)` : u.subscriptionStatus.toUpperCase()}
                </span>
                <span class="text-[11px] font-semibold text-burgundy-800 dark:text-rose-400">${u.planName || 'No Plan'}</span>
              </div>
              <p class="text-xs text-slate-500">${u.owner} (${u.email}) • ${u.category} • ${u.location}</p>
              <p class="text-[11px] text-slate-400">
                Sales Logged: <strong>${formatNaira(userSalesTotal)}</strong> (${u.sales.length} txns) •
                ${isActuallyActive ? `Auto-Deactivates: <strong>${expDate.toLocaleString()}</strong>` : 'Currently Locked'}
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              ${pending ? `<button type="button" onclick="previewReceiptModal('${pending.id}')" class="btn-tactile px-3 py-2 rounded-xl bg-emerald-600 text-white text-[11px] font-bold">
                <i class="fa-solid fa-receipt mr-1"></i> Verify
              </button>` : ''}
              <button type="button" onclick="adminLockUser('${u.id}')" class="btn-tactile px-2.5 py-2 rounded-xl bg-crimson-600/15 text-crimson-600 hover:bg-crimson-600 hover:text-white text-[11px] font-bold" title="Lock Account">
                Lock
              </button>
              <button type="button" onclick="adminInspectUserModal('${u.id}')" class="btn-tactile px-2.5 py-2 rounded-xl ios-glass text-[11px] font-bold" title="Inspect Store">
                <i class="fa-solid fa-chart-pie"></i>
              </button>
            </div>
          </div>
        `;
      }).join('');
    }

    function handleAdminSendAnnouncement(e) {
      e.preventDefault();
      const targetUserId = $id('admin-msg-target').value;
      const title = $id('admin-msg-title').value.trim();
      const body = $id('admin-msg-body').value.trim();

      let targetLabel = 'All Stores';
      if (targetUserId !== 'all') {
        const u = db.users.find(item => item.id === targetUserId);
        targetLabel = u ? u.bizName : 'Specific User';
      }

      db.announcements.unshift({
        id: 'ann_' + Date.now(),
        targetUserId,
        targetLabel,
        title,
        body,
        createdAt: new Date().toLocaleString()
      });

      saveDB();
      e.target.reset();
      renderAdminDashboard();
      renderUserAnnouncements();
      showToast('Message Published', `Delivered to ${targetLabel}`, 'success');
    }

    function deleteAdminAnnouncement(annId) {
      db.announcements = db.announcements.filter(a => a.id !== annId);
      saveDB();
      renderAdminDashboard();
      renderUserAnnouncements();
      showToast('Removed', 'Announcement deleted.', 'info');
    }

    function rejectReceipt(receiptId) {
      const r = db.receipts.find(item => item.id === receiptId);
      if (!r) return;
      r.status = 'rejected';
      const user = db.users.find(u => u.id === r.userId);
      if (user && user.subscriptionStatus !== 'active') {
        user.subscriptionStatus = 'pending_payment';
      }
      db.announcements.unshift({
        id: 'ann_' + Date.now(),
        targetUserId: r.userId,
        targetLabel: r.bizName,
        title: 'Payment Receipt Verification Notice',
        body: `Your uploaded receipt (${r.fileName}) could not be verified. Please upload a clear payment receipt or contact Admin on WhatsApp.`,
        createdAt: new Date().toLocaleString()
      });
      saveDB();
      renderAdminDashboard();
      updateSubscriptionUI();
      showToast('Receipt Rejected', `Sent notice to ${r.bizName}.`, 'warning');
    }

    function adminInspectUserModal(userId) {
      const u = db.users.find(item => item.id === userId);
      if (!u) return;
      const totalSales = u.sales.reduce((s, i) => s + Number(i.amount || 0), 0);
      const totalDebts = u.sales.filter(i => !i.paid).reduce((s, i) => s + Number(i.amount || 0), 0);
      const totalExp = u.expenses.reduce((s, i) => s + Number(i.amount || 0), 0);

      openModal(`
        <div class="space-y-4">
          <div class="flex items-center justify-between">
            <h3 class="font-display font-extrabold text-xl">${u.bizName}</h3>
            <button type="button" onclick="closeModal()" class="btn-tactile w-8 h-8 rounded-full ios-glass"><i class="fa-solid fa-xmark"></i></button>
          </div>
          ${photoBox(u)}
          <div class="grid grid-cols-2 gap-3 text-xs">
            <div class="p-3 rounded-2xl bg-slate-900/5 dark:bg-white/5">
              <p class="text-slate-400">Owner & Login</p>
              <p class="font-bold mt-0.5">${u.owner} (${u.email})</p>
            </div>
            <div class="p-3 rounded-2xl bg-slate-900/5 dark:bg-white/5">
              <p class="text-slate-400">Category & Location</p>
              <p class="font-bold mt-0.5">${u.category} • ${u.location}</p>
            </div>
            <div class="p-3 rounded-2xl bg-slate-900/5 dark:bg-white/5">
              <p class="text-slate-400">Total Sales Logged</p>
              <p class="font-extrabold text-burgundy-800 dark:text-rose-400 mt-0.5">${formatNaira(totalSales)}</p>
            </div>
            <div class="p-3 rounded-2xl bg-slate-900/5 dark:bg-white/5">
              <p class="text-slate-400">Unpaid Debts / Expenses</p>
              <p class="font-extrabold text-crimson-600 mt-0.5">${formatNaira(totalDebts)} / ${formatNaira(totalExp)}</p>
            </div>
          </div>
          <div class="flex gap-2 pt-2">
            <button type="button" onclick="adminDeleteUser('${u.id}'); closeModal();" class="btn-tactile px-4 py-2.5 rounded-xl bg-crimson-600 text-white text-xs font-bold">
              Delete Account
            </button>
            <button type="button" onclick="closeModal()" class="btn-tactile flex-1 py-2.5 rounded-xl ios-glass text-xs font-bold">
              Close
            </button>
          </div>
        </div>
      `);
    }

    function adminDeleteUser(userId) {
      db.users = db.users.filter(u => u.id !== userId);
      if (db.currentUserId === userId) db.currentUserId = null;
      saveDB();
      renderAdminDashboard();
      showToast('Account Deleted', 'Store account removed from platform.', 'info');
    }

    function previewReceiptModal(receiptId) {
      const r = db.receipts.find(item => item.id === receiptId);
      if (!r) return;
      const isImage = r.fileType.startsWith('image/');
      const durationBadge = r.planName.includes('Weekly') ? '7 Days' : r.planName.includes('Yearly') ? '365 Days' : '31 Days';
      openModal(`
        <div class="space-y-4">
          <div class="flex items-center justify-between">
            <h3 class="font-display font-extrabold text-lg">Receipt: ${r.bizName}</h3>
            <button type="button" onclick="closeModal()" class="btn-tactile w-8 h-8 rounded-full ios-glass"><i class="fa-solid fa-xmark"></i></button>
          </div>
          <p class="text-xs text-slate-500">${r.planName} — ${formatNaira(r.amount)} (${r.fileName})</p>
          ${photoBox(db.users.find(u => u.id === r.userId))}
          <div class="rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 max-h-96 flex items-center justify-center bg-black/5">
            ${isImage ? `<img src="${r.fileData}" alt="Payment Receipt" class="max-h-96 object-contain" />` : `<iframe src="${r.fileData}" class="w-full h-80"></iframe>`}
          </div>
          ${r.status === 'pending' ? `<button type="button" onclick="approveReceiptAndActivate('${r.id}'); closeModal();" class="btn-tactile w-full py-3 rounded-2xl bg-emerald-600 text-white font-bold text-sm">
            Verify Payment & Activate (${durationBadge} Auto-Expiry)
          </button>` : `<p class="text-center text-xs font-bold text-slate-500">This receipt was already ${r.status}.</p>`}
        </div>
      `);
    }

    // New plan days are ADDED on top of any days the user still has left
    function stackedExpiry(user, days) {
      const now = new Date();
      const current = new Date(user.subscriptionExpiry);
      const stillActive = current > now; // locked/expired/pending users always have a past expiry
      const exp = new Date(stillActive ? current : now);
      exp.setDate(exp.getDate() + days);
      return exp;
    }

    function approveReceiptAndActivate(receiptId) {
      const r = db.receipts.find(item => item.id === receiptId);
      if (!r || r.status !== 'pending') return;
      r.status = 'approved';

      const user = db.users.find(u => u.id === r.userId);
      const days = r.planName.includes('Weekly') ? 7 : r.planName.includes('Yearly') ? 365 : 31;
      if (user) {
        const exp = stackedExpiry(user, days);
        user.subscriptionStatus = 'active';
        user.subscriptionExpiry = exp.toISOString();
        user.planName = r.planName;

        db.announcements.unshift({
          id: 'ann_' + Date.now(),
          targetUserId: user.id,
          targetLabel: user.bizName,
          title: 'Account Verified & Activated!',
          body: `Your ${r.planName} (${formatNaira(r.amount)}) payment has been verified. ${days} days were added to your subscription, and it is now active until ${exp.toLocaleDateString()}.`,
          createdAt: new Date().toLocaleString()
        });
      }

      saveDB();
      renderAdminDashboard();
      updateSubscriptionUI();
      renderUserAnnouncements();
      showToast('Account Activated!', `${r.bizName}: ${days} days added (auto-expires on ${new Date(user.subscriptionExpiry).toLocaleDateString()}).`, 'success');
    }

    function adminActivatePlan(userId, planName, days) {
      const user = db.users.find(u => u.id === userId);
      if (!user) return;
      const exp = stackedExpiry(user, days);
      user.subscriptionStatus = 'active';
      user.planName = planName;
      user.subscriptionExpiry = exp.toISOString();

      saveDB();
      renderAdminDashboard();
      updateSubscriptionUI();
      showToast('Activated!', `${user.bizName}: ${planName} added (+${days} days, auto-expires ${exp.toLocaleDateString()}).`, 'success');
    }

    function adminLockUser(userId) {
      const user = db.users.find(u => u.id === userId);
      if (!user) return;
      user.subscriptionStatus = 'expired';
      user.subscriptionExpiry = new Date(Date.now() - 86400000).toISOString();
      saveDB();
      renderAdminDashboard();
      updateSubscriptionUI();
      showToast('Account Locked', `${user.bizName} has been suspended.`, 'warning');
    }

    