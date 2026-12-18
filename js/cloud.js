/* Ex-Rec V27 cloud bridge. Keeps the V26 UI and local-first workflows. */
(() => {
  const say = (title, msg, type='warning') => { try { showToast(title,msg,type); } catch(_) { console.warn(title,msg); } };
  const ready = () => window.supabase && window.EXREC_SUPABASE_URL && window.EXREC_SUPABASE_PUBLISHABLE_KEY;
  let client=null, cloudBusy=false, syncQueued=false, lastCloudWrite=0, realtime=null;
  const adminEmail = String(window.EXREC_ADMIN_EMAIL || 'enebiae@gmail.com').toLowerCase();
  const localSave = typeof saveDB === 'function' ? saveDB : null;
  const uuidLike = v => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(v||''));
  function userPayload(u){ const copy=JSON.parse(JSON.stringify(u||{})); delete copy.pass; delete copy.password; return copy; }
  async function authUser(){ const {data:{user},error}=await client.auth.getUser(); if(error) throw error; return user; }
  async function fetchCloud(){
    if(!client) return;
    const user=await authUser(); if(!user) return;
    if((user.email||'').toLowerCase()===adminEmail){
      const [{data:businesses,error:be},{data:pending,error:pe}]=await Promise.all([
        client.from('exrec_businesses').select('user_id,email,payload,updated_at').order('updated_at',{ascending:false}),
        client.from('exrec_pending_registrations').select('user_id,email,payload,created_at').order('created_at',{ascending:false})
      ]);
      if(be) throw be; if(pe) throw pe;
      const byId=new Map(), receipts=[];
      (businesses||[]).forEach(row=>{const p=row.payload||{}; if(p.user) byId.set(row.user_id,{...p.user,id:row.user_id,email:row.email}); if(Array.isArray(p.receipts)) receipts.push(...p.receipts);});
      (pending||[]).forEach(row=>{if(!byId.has(row.user_id)){const p=row.payload||{}; const u=p.user||p; byId.set(row.user_id,{...u,id:row.user_id,email:row.email,cloudRegistrationStatus:'pending'});}});
      db.users=Array.from(byId.values()); db.receipts=receipts; db.currentUserId=null;
    } else {
      const {data,error}=await client.from('exrec_businesses').select('user_id,email,payload').eq('user_id',user.id).maybeSingle();
      if(error) throw error;
      if(data?.payload?.user){
        db.users=[{...data.payload.user,id:user.id,email:user.email}];
        db.receipts=Array.isArray(data.payload.receipts)?data.payload.receipts:[];
      } else {
        // Recover the registration on a different device after email verification/sign-in.
        const {data:pending,error:pendingError}=await client.from('exrec_pending_registrations').select('payload').eq('user_id',user.id).maybeSingle();
        if(pendingError) throw pendingError;
        if(pending?.payload?.user){
          const recovered={...pending.payload.user,id:user.id,email:user.email};
          const {error:insertError}=await client.from('exrec_businesses').upsert({user_id:user.id,email:user.email,payload:{user:userPayload(recovered),receipts:[]},updated_at:new Date().toISOString()},{onConflict:'user_id'});
          if(insertError) throw insertError;
          await client.from('exrec_pending_registrations').delete().eq('user_id',user.id);
          db.users=[recovered]; db.receipts=[];
        } else {
          const candidate=(db.users||[]).find(x=>(x.email||'').toLowerCase()===(user.email||'').toLowerCase());
          if(candidate){candidate.id=user.id;candidate.email=user.email;delete candidate.pass;db.users=[candidate];db.receipts=[];await persistCurrent();}
        }
      }
      db.currentUserId=user.id;
    }
    if(localSave) localSave();
    if(PAGE==='admin' && typeof renderAdminDashboard==='function') renderAdminDashboard();
    else if(typeof refreshAllViews==='function') refreshAllViews();
  }
  async function persistCurrent(){
    if(!client) return;
    const user=await authUser(); if(!user) return;
    if((user.email||'').toLowerCase()===adminEmail){
      for(const biz of (db.users||[])){
        if(!uuidLike(biz.id)) continue;
        const receipts=(db.receipts||[]).filter(r=>r.userId===biz.id);
        const {error}=await client.from('exrec_businesses').upsert({user_id:biz.id,email:biz.email,payload:{user:userPayload(biz),receipts},updated_at:new Date().toISOString()},{onConflict:'user_id'});
        if(error) throw error;
        await client.from('exrec_pending_registrations').delete().eq('user_id',biz.id);
      }
    } else {
      const biz=(db.users||[]).find(x=>x.id===user.id)||(db.users||[]).find(x=>(x.email||'').toLowerCase()===(user.email||'').toLowerCase());
      if(!biz) return;
      biz.id=user.id; biz.email=user.email;
      const receipts=(db.receipts||[]).filter(r=>r.userId===user.id);
      const {error}=await client.from('exrec_businesses').upsert({user_id:user.id,email:user.email,payload:{user:userPayload(biz),receipts},updated_at:new Date().toISOString()},{onConflict:'user_id'});
      if(error) throw error;
    }
    lastCloudWrite=Date.now(); localStorage.removeItem('exrec_v27_sync_pending');
  }
  async function withBusy(fn){
    if(cloudBusy){syncQueued=true;return;}
    cloudBusy=true;
    try{await fn();}
    catch(e){console.error('Ex-Rec cloud:',e);say('Cloud sync issue',e.message||'Your changes remain saved on this device and will retry when online.','warning');}
    finally{cloudBusy=false;if(syncQueued){syncQueued=false;withBusy(async()=>{await persistCurrent();});}}
  }
  function setupRealtime(){
    if(!client||realtime)return;
    realtime=client.channel('exrec-live-sync')
      .on('postgres_changes',{event:'*',schema:'public',table:'exrec_businesses'},()=>{if(Date.now()-lastCloudWrite>2000)withBusy(fetchCloud);})
      .on('postgres_changes',{event:'*',schema:'public',table:'exrec_pending_registrations'},()=>{if(Date.now()-lastCloudWrite>2000)withBusy(fetchCloud);})
      .subscribe();
  }
  async function init(){
    if(!ready()){say('Supabase unavailable','The Supabase client could not load. Check your internet connection.');return;}
    client=window.supabase.createClient(window.EXREC_SUPABASE_URL,window.EXREC_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
    window.exrecSupabase=client; window.exrecCloudReady=true;
    try{const {data:{session},error}=await client.auth.getSession();if(error)throw error;if(session){await fetchCloud();setupRealtime();}}
    catch(e){console.error(e);say('Cloud connection failed',e.message||'Could not load cloud data.');}
  }
  if(localSave){saveDB=function(){localSave();if(client){if(navigator.onLine)withBusy(persistCurrent);else localStorage.setItem('exrec_v27_sync_pending','1');}};}
  window.addEventListener('online',()=>{if(client)withBusy(async()=>{await persistCurrent();await fetchCloud();say('Back online','Cloud synchronisation completed.','success');});});
  window.addEventListener('offline',()=>say('You are offline','Sales and records remain saved on this device. Payments and account actions need internet.','warning'));

  // Consistent shared-modal dismissal across admin, business-owner and sub-admin screens.
  document.addEventListener('keydown',event=>{if(event.key==='Escape'){const modal=$id('global-modal');if(modal&&!modal.classList.contains('hidden')&&typeof closeModal==='function')closeModal();}});
  document.addEventListener('click',event=>{const modal=$id('global-modal');if(modal&&event.target===modal&&typeof closeModal==='function')closeModal();});

  const oldFinish=window.finishOnboarding;
  window.finishOnboarding=async function(){
    if(!client)return say('Connection required','Connect to the internet before creating an account.');
    const pending=window.pendingSignupUser;
    if(!pending)return;
    if(!navigator.onLine)return say('Internet required','Connect to the internet before creating an account.');
    try{
      const {data,error}=await client.auth.signUp({email:pending.email,password:pending.pass,options:{data:{business_name:pending.bizName,owner_name:pending.owner}}});
      if(error)throw error;
      if(!data.user?.id)throw new Error('Supabase did not return a user ID. Check your email confirmation settings.');
      pending.id=data.user.id; pending.email=data.user.email||pending.email;
      // Finish the original V26 onboarding, preserving its existing setup and UI.
      oldFinish();
      const saved=(db.users||[]).find(x=>x.id===pending.id)||(db.users||[]).find(x=>(x.email||'').toLowerCase()===pending.email.toLowerCase());
      if(!saved)throw new Error('The business profile could not be saved locally.');
      saved.id=data.user.id; saved.email=pending.email; delete saved.pass;
      const payload={user:userPayload(saved)};
      // Admin can see the pending registration even when email verification is required and no session exists yet.
      const {error:queueError}=await client.from('exrec_pending_registrations').insert({user_id:data.user.id,email:pending.email,payload});
      if(queueError)throw queueError;
      if(data.session){await persistCurrent();setupRealtime();say('Registration received','Your registration is online and awaiting administrator review.','success');}
      else say('Verify your email','Registration has been submitted. Verify your email, then sign in to access your business account.','success');
    }catch(e){console.error(e);say('Registration failed',e.message||'Could not submit your online registration.','danger');}
  };
  window.handleLogin=async function(e){
    e.preventDefault();if(!client)return say('Cloud unavailable','Connect to the internet to sign in.');
    const email=$id('login-email').value.trim().toLowerCase(),password=$id('login-pass').value;
    try{const {error}=await client.auth.signInWithPassword({email,password});if(error)throw error;await fetchCloud();setupRealtime();if(typeof closeModal==='function')closeModal();launchAppForUser();say('Welcome back','Signed in securely.','success');}
    catch(err){say('Login failed',err.message||'Check your email and password.','danger');}
  };
  window.handleAdminLogin=async function(e){
    e.preventDefault();if(!client)return say('Cloud unavailable','Connect to the internet to sign in.');
    const email=$id('admin-login-id').value.trim().toLowerCase(),password=$id('admin-login-pass').value;
    if(email!==adminEmail)return say('Access denied','Use the administrator email configured for this system.','danger');
    try{const {error}=await client.auth.signInWithPassword({email,password});if(error)throw error;const user=await authUser();if((user?.email||'').toLowerCase()!==adminEmail)throw new Error('This account is not the configured administrator.');isAdminSession=true;sessionStorage.setItem('exrec_admin','1');await fetchCloud();setupRealtime();if(typeof closeModal==='function')closeModal();const globalModal=$id('global-modal');if(globalModal){globalModal.classList.add('hidden');globalModal.classList.remove('flex');}if(typeof showAdmin==='function')showAdmin();else if(typeof renderAdminDashboard==='function')renderAdminDashboard();say('Admin authenticated','Welcome to Ex-Rec Control Center.','success');}
    catch(err){say('Admin sign-in failed',err.message||'Check your administrator credentials.','danger');}
  };
  const oldLogout=window.logoutUser;
  window.logoutUser=async function(){if(client)await client.auth.signOut();sessionStorage.removeItem('exrec_admin');isAdminSession=false;if(oldLogout)oldLogout();else location.href='index.html';};
  const oldReceipt=window.submitPaymentReceipt;
  window.submitPaymentReceipt=function(e){if(!navigator.onLine){e?.preventDefault();return say('Internet required','Connect to the internet before submitting a payment receipt.');}return oldReceipt(e);};
  document.addEventListener('DOMContentLoaded',init,{once:true});if(document.readyState!=='loading')init();
})();
