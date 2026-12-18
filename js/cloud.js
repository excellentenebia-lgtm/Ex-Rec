/* Ex-Rec V27 cloud bridge. Keeps the V26 UI and local-first workflows. */
(() => {
  const say = (title, msg, type='warning') => { try { showToast(title,msg,type); } catch(_) { console.warn(title,msg); } };
  const ready = () => window.supabase && window.EXREC_SUPABASE_URL && window.EXREC_SUPABASE_PUBLISHABLE_KEY;
  let client=null, cloudBusy=false, syncQueued=false, lastCloudWrite=0, realtime=null, syncTimer=null, receiptBusy=false;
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
    if(cloudBusy){syncQueued=true;return false;}
    cloudBusy=true;let ok=true;
    try{await fn();}
    catch(e){ok=false;console.error('Ex-Rec cloud:',e);say('Cloud sync issue',e.message||'Your changes remain saved on this device and will retry when online.','warning');}
    finally{cloudBusy=false;if(syncQueued){syncQueued=false;scheduleSync(250);}}
    return ok;
  }
  function scheduleSync(delay=900){
    try{localStorage.setItem('exrec_v27_sync_pending','1');}catch(_){}
    if(!client || !navigator.onLine) return;
    clearTimeout(syncTimer);
    syncTimer=setTimeout(()=>withBusy(persistCurrent),delay);
  }
  function setupRealtime(){
    if(!client||realtime)return;
    realtime=client.channel('exrec-live-sync')
      .on('postgres_changes',{event:'*',schema:'public',table:'exrec_businesses'},()=>{if(Date.now()-lastCloudWrite>2000){if(localStorage.getItem('exrec_v27_sync_pending'))scheduleSync(300);else withBusy(fetchCloud);}})
      .on('postgres_changes',{event:'*',schema:'public',table:'exrec_pending_registrations'},()=>{if(Date.now()-lastCloudWrite>2000){if(localStorage.getItem('exrec_v27_sync_pending'))scheduleSync(300);else withBusy(fetchCloud);}})
      .subscribe();
  }
  async function init(){
    if(!ready()){say('Supabase unavailable','The Supabase client could not load. Check your internet connection.');return;}
    const boundedFetch=(input,init={})=>{const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);return fetch(input,{...init,signal:controller.signal}).finally(()=>clearTimeout(timer));};
    client=window.supabase.createClient(window.EXREC_SUPABASE_URL,window.EXREC_SUPABASE_PUBLISHABLE_KEY,{global:{fetch:boundedFetch},auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
    window.exrecSupabase=client; window.exrecCloudReady=true;
    try{const {data:{session},error}=await client.auth.getSession();if(error)throw error;if(session){if(localStorage.getItem('exrec_v27_sync_pending'))await persistCurrent();await fetchCloud();setupRealtime();}}
    catch(e){console.error(e);say('Cloud connection failed',e.message||'Could not load cloud data.');}
  }
  if(localSave){saveDB=function(){localSave();if(client)scheduleSync(1100);};}
  window.addEventListener('online',()=>{if(client){withBusy(async()=>{await persistCurrent();await fetchCloud();say('Back online','Your saved changes are synchronised.','success');});}});
  window.addEventListener('offline',()=>say('You are offline','Sales and records remain saved on this device. Payments and account actions need internet.','warning'));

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
      db.currentUserId=data.user.id;
      saveDB();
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
    try{const {error}=await client.auth.signInWithPassword({email,password});if(error)throw error;await fetchCloud();setupRealtime();launchAppForUser();say('Welcome back','Signed in securely.','success');}
    catch(err){say('Login failed',err.message||'Check your email and password.','danger');}
  };
  window.handleAdminLogin=async function(e){
    e.preventDefault();if(!client)return say('Cloud unavailable','Connect to the internet to sign in.');
    const email=$id('admin-login-id').value.trim().toLowerCase(),password=$id('admin-login-pass').value;
    if(email!==adminEmail)return say('Access denied','Use the administrator email configured for this system.','danger');
    try{const {error}=await client.auth.signInWithPassword({email,password});if(error)throw error;const user=await authUser();if((user?.email||'').toLowerCase()!==adminEmail)throw new Error('This account is not the configured administrator.');isAdminSession=true;sessionStorage.setItem('exrec_admin','1');await fetchCloud();setupRealtime();$id('admin-login-modal')?.classList.add('hidden');if(typeof showAdmin==='function')showAdmin();else if(typeof renderAdminDashboard==='function')renderAdminDashboard();say('Admin authenticated','Welcome to Ex-Rec Control Center.','success');}
    catch(err){say('Admin sign-in failed',err.message||'Check your administrator credentials.','danger');}
  };
  const oldLogout=window.logoutUser;
  window.logoutUser=async function(){if(client)await client.auth.signOut();sessionStorage.removeItem('exrec_admin');isAdminSession=false;if(oldLogout)oldLogout();else location.href='index.html';};
  // Receipt upload: compress images before storing, show immediate feedback, and never
  // block the UI while the cloud sync runs. PDFs are size-limited to protect local storage.
  function readFile(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(new Error('The selected file could not be read.'));r.readAsDataURL(file);});}
  function compressReceiptImage(file){return new Promise((resolve,reject)=>{const url=URL.createObjectURL(file),img=new Image();img.onload=()=>{try{const max=1400,k=Math.min(1,max/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*k));c.height=Math.max(1,Math.round(img.height*k));const ctx=c.getContext('2d');if(!ctx)throw new Error('Image processing is unavailable in this browser.');ctx.drawImage(img,0,0,c.width,c.height);const data=c.toDataURL('image/jpeg',0.72);URL.revokeObjectURL(url);resolve({data,type:'image/jpeg',name:file.name.replace(/\.[^.]+$/,'')+'.jpg'});}catch(e){URL.revokeObjectURL(url);reject(e);}};img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('This receipt image could not be opened.'));};img.src=url;});}
  window.submitPaymentReceipt=async function(e){
    e?.preventDefault();
    if(receiptBusy)return;
    if(!navigator.onLine)return say('Internet required','Connect to the internet before submitting a payment receipt.');
    if(!client)return say('Cloud unavailable','Wait for the secure cloud connection, then try again.');
    const user=typeof getCurrentUser==='function'?getCurrentUser():null;
    const input=$id('receipt-file-input'),file=input?.files?.[0];
    if(!user)return say('Sign in required','Sign in to your business account before submitting a receipt.');
    if(!file)return say('Choose a receipt','Select an image or PDF receipt first.');
    const isImage=/^image\/(jpeg|png|webp)$/i.test(file.type),isPdf=file.type==='application/pdf'||/\.pdf$/i.test(file.name);
    if(!isImage&&!isPdf)return say('Unsupported file','Choose a JPG, PNG, WebP image or PDF receipt.');
    if(isPdf&&file.size>1200*1024)return say('PDF too large','Please choose a PDF smaller than 1.2 MB, or upload a screenshot.');
    const form=input.closest('form'),button=form?.querySelector('button[type="submit"]'),label=button?.querySelector('span'),oldLabel=label?.textContent;
    receiptBusy=true;if(button){button.disabled=true;button.classList.add('opacity-60');}if(label)label.textContent='Preparing receipt…';
    try{
      const prepared=isImage?await compressReceiptImage(file):{data:await readFile(file),type:'application/pdf',name:file.name};
      const receipt={id:'rcpt_'+Date.now(),userId:user.id,bizName:user.bizName,owner:user.owner,planName:chosenPlan.name,amount:chosenPlan.price,fileName:prepared.name,fileType:prepared.type,fileData:prepared.data,status:'pending',submittedAt:new Date().toLocaleString()};
      db.receipts.unshift(receipt);if(user.subscriptionStatus!=='active')user.subscriptionStatus='awaiting_approval';
      saveDB();updateSubscriptionUI();input.value='';
      say('Receipt prepared','Your receipt is saved. Sending it securely for administrator verification…','info');
      clearTimeout(syncTimer);
      const synced=await withBusy(async()=>{await persistCurrent();});
      if(!synced){localStorage.setItem('exrec_v27_sync_pending','1');scheduleSync(1500);throw new Error('The receipt is saved on this device, but the cloud has not confirmed it yet. Keep internet connected; it will retry automatically.');}
      openModal(`<div class="text-center space-y-4 py-2"><div class="w-16 h-16 rounded-3xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center text-3xl mx-auto">✓</div><h3 class="font-display font-extrabold text-2xl">Receipt Submitted</h3><p class="text-sm text-slate-600 dark:text-slate-300">Your receipt has been securely sent. It is now waiting for administrator verification.</p><div class="p-3 rounded-2xl bg-burgundy-800/5 text-xs">${chosenPlan.name} Plan · ${formatNaira(chosenPlan.price)}</div><button type="button" onclick="closeModal()" class="btn-tactile w-full py-3 rounded-2xl bg-burgundy-800 text-white font-bold">OK</button></div>`);
    }catch(err){console.error('Receipt submission:',err);say('Receipt not fully submitted',err.message||'Please try a smaller receipt while connected to the internet.','danger');}
    finally{receiptBusy=false;if(button){button.disabled=false;button.classList.remove('opacity-60');}if(label)label.textContent=oldLabel||'Submit Receipt for Admin Verification';}
  };
  document.addEventListener('DOMContentLoaded',init,{once:true});if(document.readyState!=='loading')init();
})();
