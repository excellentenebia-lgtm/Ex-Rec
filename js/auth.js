// =========================================================================
    // 4. AUTHENTICATION & ONBOARDING INTERVIEW FLOW
    // =========================================================================
    let pendingSignupUser = null;
    let selectedReferralSource = 'WhatsApp / Friend';
    let selectedBizCategory = 'Provision Store';

    function switchAuthTab(tab) {
      const signupForm = $id('form-signup');
      const loginForm = $id('form-login');
      const tabSignup = $id('tab-signup');
      const tabLogin = $id('tab-login');

      if (tab === 'signup') {
        signupForm.classList.remove('hidden');
        loginForm.classList.add('hidden');
        tabSignup.className = 'btn-tactile py-2.5 rounded-xl text-sm font-bold bg-burgundy-800 text-white shadow-md transition';
        tabLogin.className = 'btn-tactile py-2.5 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 transition';
      } else {
        loginForm.classList.remove('hidden');
        signupForm.classList.add('hidden');
        tabLogin.className = 'btn-tactile py-2.5 rounded-xl text-sm font-bold bg-burgundy-800 text-white shadow-md transition';
        tabSignup.className = 'btn-tactile py-2.5 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 transition';
      }
    }

    async function handleSignup(e) {
      e.preventDefault();
      if (!navigator.onLine) { showToast('Internet Required', 'Connect to the internet before registering. Your account must be created and verified online.', 'warning'); return; }
      let photo, bizPhoto;
      try {
        [photo, bizPhoto] = await Promise.all([compressPhoto($id('signup-photo').files[0]), compressPhoto($id('signup-bizphoto').files[0])]);
      } catch (err) {
        showToast('Photo Needed', err.message || 'Add your photo and a photo of your business front.', 'warning');
        return;
      }
      const bizName = $id('signup-bizname').value.trim();
      const owner = $id('signup-owner').value.trim();
      const email = $id('signup-email').value.trim();
      const pass = $id('signup-pass').value;

      if (db.users.some(u => u.email.toLowerCase() === email.toLowerCase())) {
        showToast('Account Exists', 'An account with this email/phone already exists. Please sign in.', 'warning');
        switchAuthTab('login');
        return;
      }

      pendingSignupUser = {
        id: 'user_' + Date.now(),
        bizName,
        owner,
        email,
        pass,
        photo,
        bizPhoto,
        location: 'Lagos, Nigeria',
        referral: selectedReferralSource,
        category: selectedBizCategory,
        showGameCenter: 'auto',
        subscriptionStatus: 'pending_payment',
        subscriptionExpiry: new Date(Date.now() - 1000).toISOString(),
        planName: 'Unpaid / Pending Activation',
        products: [],
        sales: [],
        expenses: [],
        goodsIn: [],
        tvStations: createDefaultTVStations(),
        dismissedAnnouncements: []
      };
      // Expose the in-progress registration to the cloud bridge (the original variable is module-scoped).
      window.pendingSignupUser = pendingSignupUser;

      $id('auth-screen').classList.add('hidden');
      const onb = $id('onboarding-screen');
      onb.classList.remove('hidden');
      onb.classList.add('flex');
      nextOnboardStep(1);
    }

    function nextOnboardStep(step) {
      [1, 2, 3].forEach(s => {
        $id(`onboard-step-${s}`).classList.toggle('hidden', s !== step);
      });
      $id('onboard-step-label').innerText = `Step ${step} of 3`;
      $id('onboard-progress').style.width = `${(step / 3) * 100}%`;
    }

    function selectReferral(btn, source) {
      selectedReferralSource = source;
      document.querySelectorAll('.ref-btn').forEach(b => b.classList.remove('border-burgundy-800', 'bg-burgundy-800/5'));
      btn.classList.add('border-burgundy-800', 'bg-burgundy-800/5');
    }

    function selectCategory(btn, cat) {
      selectedBizCategory = cat;
      $id('custom-category-input').value = '';
      document.querySelectorAll('.cat-btn').forEach(b => b.classList.remove('border-burgundy-800', 'bg-burgundy-800/5'));
      btn.classList.add('border-burgundy-800', 'bg-burgundy-800/5');
    }

    function handleCustomCategoryInput(val) {
      if (val.trim()) {
        selectedBizCategory = val.trim();
        document.querySelectorAll('.cat-btn').forEach(b => b.classList.remove('border-burgundy-800', 'bg-burgundy-800/5'));
      }
    }

    function finishOnboarding() {
      if (!pendingSignupUser) return;
      const loc = $id('onboard-location').value.trim() || 'Nigeria';
      pendingSignupUser.location = loc;
      pendingSignupUser.referral = selectedReferralSource;
      pendingSignupUser.category = selectedBizCategory;
      pendingSignupUser.products = createDefaultProducts(selectedBizCategory);

      db.users.push(pendingSignupUser);
      db.currentUserId = pendingSignupUser.id;
      pendingSignupUser = null;
      window.pendingSignupUser = null;
      saveDB();

      $id('onboarding-screen').classList.add('hidden');
      $id('onboarding-screen').classList.remove('flex');
      launchAppForUser();
      showToast('Payment Required', 'Please select a plan and upload your payment receipt to unlock your workspace.', 'warning');
    }

    function handleLogin(e) {
      e.preventDefault();
      const email = $id('login-email').value.trim().toLowerCase();
      const pass = $id('login-pass').value;
      const user = db.users.find(u => u.email.toLowerCase() === email && u.pass === pass);
      if (!user) {
        showToast('Login Failed', 'Invalid email/phone or password.', 'danger');
        return;
      }
      db.currentUserId = user.id;
      saveDB();
      launchAppForUser();
      showToast('Welcome Back!', `Signed in to ${user.bizName}`, 'success');
    }

    