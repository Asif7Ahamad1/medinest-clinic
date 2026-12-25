const q=id=>document.getElementById(id);
const API=location.hostname.endsWith('github.io')?'https://medinest-api.hosted-api.workers.dev':'';
const ROOT='/api/portal';
let role='patient',register=false,token='',user=null,requests=[],activeTab='',offset=0,chatId='',chatAfter=0,chatTimer=null,chatBusy=false,chatDelay=5000,epoch=0;
let selectedDoctor=null,accountOffset=0;
const el=(tag,text='',cls='')=>{const n=document.createElement(tag);if(text!==null)n.textContent=text;if(cls)n.className=cls;return n};
const add=(parent,...nodes)=>{parent.append(...nodes);return parent};
const button=(text,fn,cls='secondary')=>{const n=el('button',text,cls);n.type='button';n.addEventListener('click',fn);return n};
function message(node,text,error=false){node.hidden=!text;node.textContent=text||'';node.classList.toggle('error',error)}
function formBusy(form,busy){for(const b of form.querySelectorAll('button[type=submit]'))b.disabled=busy}
async function api(path,body,authorized=true){
 const headers={};if(body!==undefined)headers['Content-Type']='application/json';if(authorized&&token)headers.Authorization='Bearer '+token;
 const res=await fetch(API+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});
 const data=await res.json().catch(()=>({error:'Backend temporarily unavailable.'}));
 if(!res.ok){if(res.status===401&&authorized&&token&&/session expired|please sign in|sign in as administrator/i.test(data.error||''))endSession('Your session expired. Please sign in again.');throw Error(data.error||'Request failed.')}
 return data;
}
const portal=(path,body,auth=true)=>api(ROOT+path,body,auth);
async function health(){
 try{const r=await api('/api/health',undefined,false);q('health').textContent=r.portalVersion>=2?'Connected database':'Connected';q('health').className='connection good'}catch{q('health').textContent='Connection unavailable';q('health').className='connection bad'}
}
function showField(id,show,required=false){const n=q(id);n.hidden=!show;const input=n.querySelector('input,select');input.disabled=!show;input.required=show&&required}
function authMode(){
 for(const b of document.querySelectorAll('[data-role]')){const on=b.dataset.role===role;b.classList.toggle('selected',on);b.setAttribute('aria-pressed',String(on))}
 if(role==='admin')register=false;
 q('auth-title').textContent=register?'Create your '+role+' account':'Sign in to your workspace';
 q('auth-sub').textContent=register?'Enter your account details.':'Choose your role to continue.';
 showField('name-field',register,true);showField('email-field',role!=='admin',true);showField('specialty-field',register&&role==='doctor',true);showField('confirm-field',register,true);showField('otp-field',!register);
 q('auth-form').elements.password.autocomplete=register?'new-password':'current-password';
 q('auth-submit').textContent=register?'Create '+role+' account':'Sign in as '+role;
 q('register-hint').hidden=!register;q('signup-line').hidden=role==='admin';q('toggle-auth').textContent=register?'Back to sign in':'Create an account';
 q('signup-line').firstChild.textContent=register?'Already registered? ':'New to MediNest? ';
 q('admin-hint').hidden=role!=='admin';message(q('auth-message'),'');
 if(!API)q('admin-hint').textContent='Local administrator password is configured in your private .env file.';
}
for(const b of document.querySelectorAll('[data-role]'))b.onclick=()=>{role=b.dataset.role;authMode()};
q('toggle-auth').onclick=()=>{register=!register;authMode()};
q('auth-form').onsubmit=async ev=>{
 ev.preventDefault();const form=ev.currentTarget,values=Object.fromEntries(new FormData(form));formBusy(form,true);message(q('auth-message'),'');
 try{
  if(register){
   if(values.password!==values.confirm)throw Error('Passwords do not match.');
   const data=await portal('/register',{...values,role},false);register=false;authMode();form.elements.password.value='';message(q('auth-message'),data.approval==='pending'?'Doctor account created. Sign in to view approval status.':'Account created. Sign in with your email and password.');
  }else{
   const data=role==='admin'?await portal('/admin-login',{password:values.password,otp:values.otp||''},false):await portal('/login',{role,email:values.email,password:values.password,otp:values.otp||''},false);
   token=data.token;user=data.user;form.reset();await startDashboard();
  }
 }catch(err){message(q('auth-message'),err.message,true)}finally{formBusy(form,false)}
};
q('legacy-toggle').onclick=()=>{q('legacy-form').hidden=!q('legacy-form').hidden};
q('legacy-form').onsubmit=async ev=>{ev.preventDefault();const f=ev.currentTarget;try{const r=await api('/api/appointments/lookup',Object.fromEntries(new FormData(f)),false);let a=r.appointment;message(q('legacy-result'),a.reference+' · '+a.date+' '+a.time+' · '+a.status)}catch(err){message(q('legacy-result'),err.message,true)}};
function stopChat(){if(chatTimer)clearTimeout(chatTimer);chatTimer=null;chatId='';chatAfter=0;chatBusy=false;chatDelay=5000}
function scheduleChat(){if(chatTimer)clearTimeout(chatTimer);chatTimer=null;if(chatId&&user&&!document.hidden)chatTimer=setTimeout(()=>{chatTimer=null;refreshChat()},chatDelay)}
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(chatTimer)clearTimeout(chatTimer);chatTimer=null}else if(chatId){chatDelay=5000;refreshChat()}});
function endSession(info='Signed out.'){epoch++;stopChat();token='';user=null;requests=[];activeTab='';q('dashboard').hidden=true;q('auth').hidden=false;q('signout').hidden=true;q('panel').replaceChildren();message(q('auth-message'),info)}
q('signout').onclick=async()=>{try{await portal('/logout',{})}catch{}finally{endSession()}};
function setStats(entries){const s=q('stats');s.replaceChildren();for(const [n,label] of entries)add(s,add(el('div',null,'stat'),el('strong',String(n)),el('span',label)))}
function updateStats(){setStats([[requests.length,offset?'Requests on page':'Recent requests'],[requests.filter(r=>r.status==='pending').length,'Pending'],[requests.filter(r=>r.status==='accepted').length,'Accepted']])}
function dashboardError(err){message(q('dash-message'),err.message,true)}
async function startDashboard(){
 epoch++;q('auth').hidden=true;q('dashboard').hidden=false;q('signout').hidden=false;q('role-label').textContent=user.role.toUpperCase()+' WORKSPACE';
 q('welcome').textContent='Welcome, '+user.name;q('welcome-sub').textContent=user.role==='patient'?'Find doctors, request a visit and keep your conversations together.':user.role==='doctor'?'Manage your assigned patients and respond to their requests.':'Review every request, approve clinicians and oversee conversations.';
 activeTab='';offset=0;accountOffset=0;requests=[];message(q('dash-message'),'');
 await showWorkspace();
}
async function showWorkspace(){
 if(!user)return;const stamp=epoch;
 try{
  const me=await portal('/me');if(stamp!==epoch)return;user=me.user;
  if(user.role==='doctor'&&user.approval!=='approved'){
   stopChat();q('tabs').replaceChildren(button('Account',()=>{activeTab='security';renderSecurity(q('panel'))},'tab'));setStats([[0,'Assigned requests'],[0,'Pending visits'],[0,'Conversations']]);
   const panel=q('panel');panel.replaceChildren(el('h2',user.approval==='rejected'?'Approval not granted':'Your approval is pending'),el('p','An administrator must approve your doctor profile before patients can request a visit. Select Refresh workspace after approval.'));
   return;
  }
  const tabs=user.role==='patient'?[['doctors','Find a doctor'],['requests','My requests'],['security','Account']]:user.role==='doctor'?[['requests','Assigned requests'],['security','Account']]:[['requests','All requests'],['accounts','Accounts & approvals'],['security','Security'],['legacy','Earlier bookings']];
  if(!activeTab||!tabs.some(x=>x[0]===activeTab))activeTab=tabs[0][0];
  const nav=q('tabs');nav.replaceChildren();for(const [id,label] of tabs){const b=button(label,()=>selectTab(id),'tab'+(id===activeTab?' selected':''));b.setAttribute('aria-pressed',String(id===activeTab));nav.append(b)}
  await loadRequests(false);if(stamp!==epoch)return;
  await renderTab();
 }catch(err){dashboardError(err)}
}
async function loadRequests(reset=false){
 if(reset)offset=0;const data=await portal('/requests?offset='+offset);requests=data.requests;updateStats();
}
async function selectTab(tab){
 stopChat();activeTab=tab;offset=0;accountOffset=0;selectedDoctor=null;message(q('dash-message'),'');
 for(const b of q('tabs').children){const selected=(tab==='doctors'&&b.textContent==='Find a doctor')||(tab==='requests'&&b.textContent.includes('requests'))||(tab==='accounts'&&b.textContent==='Accounts & approvals')||(tab==='legacy'&&b.textContent==='Earlier bookings')||(tab==='security'&&['Account','Security'].includes(b.textContent));b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected))}
 try{if(tab==='requests')await loadRequests(true);await renderTab()}catch(err){dashboardError(err)}
}
async function renderTab(){
 if(!user)return;const p=q('panel');
 if(activeTab==='doctors')await renderDoctors(p);
 if(activeTab==='requests')renderRequests(p);
 if(activeTab==='accounts')await renderAccounts(p);
 if(activeTab==='legacy')await renderLegacy(p);
 if(activeTab==='security')renderSecurity(p);
}
q('refresh').onclick=async()=>{message(q('dash-message'),'');if(chatId){await refreshChat();return}await showWorkspace()};
// Decode locally and re-encode to compact JPEG, discarding source metadata.
const initialsFor=name=>name.split(/\s+/).slice(0,2).map(x=>x[0]?.toUpperCase()).join('')||'MN';
function imageNode(photo,alt,cls){
 const node=el('img',null,cls);node.alt=alt;node.loading='lazy';node.decoding='async';node.src='data:image/jpeg;base64,'+photo;return node;
}
function userAvatar(name,photo=''){
 const node=el('div',null,'avatar');if(photo)node.append(imageNode(photo,name+' profile photo','avatar-img'));else node.textContent=initialsFor(name);return node;
}
const photoInput=()=>{const n=el('input');n.type='file';n.accept='image/jpeg,image/png,image/webp';return n};
async function compressPhoto(file,profile=false){
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose a JPG, PNG or WebP image.');
 if(file.size>8*1024*1024)throw Error('Choose a photo under 8 MB.');
 const bound=profile?192:640,max=profile?16384:65536;
 let bitmap,objectUrl;
 try{
  if(typeof createImageBitmap==='function')bitmap=await createImageBitmap(file);
  else{objectUrl=URL.createObjectURL(file);bitmap=new Image();bitmap.src=objectUrl;await bitmap.decode()}
  const width=bitmap.width||bitmap.naturalWidth,height=bitmap.height||bitmap.naturalHeight;
  if(!width||!height||width*height>25000000)throw Error('Choose a smaller image.');
  const canvas=document.createElement('canvas');
  let scale=Math.min(1,bound/Math.max(width,height));
  for(let attempt=0;attempt<6;attempt++){
   canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
   const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   for(const quality of [.82,.65,.48,.32]){
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
    if(blob&&blob.size<=max){
     const result=await new Promise((resolve,reject)=>{const fr=new FileReader();fr.onload=()=>resolve(String(fr.result).split(',')[1]);fr.onerror=reject;fr.readAsDataURL(blob)});
     return result;
    }
   }
   scale*=.75;
  }
  throw Error('Unable to compress this photo. Try a smaller image.');
 }finally{if(typeof bitmap?.close==='function')bitmap.close();if(objectUrl)URL.revokeObjectURL(objectUrl)}
}
function profileSection(panel){
 const person=user,stamp=epoch,section=el('section',null,'book-form photo-profile');
 const preview=userAvatar(person.name),status=el('div','','notice');status.hidden=true;
 const file=photoInput();file.setAttribute('aria-label','Profile photo');const save=el('button','Save profile photo','primary');save.type='submit';save.disabled=true;
 const remove=button('Remove photo',async()=>{try{await portal('/profile-photo',{photo:''});preview.replaceChildren();preview.textContent=initialsFor(person.name);remove.hidden=true;message(status,'Photo removed.')}catch(e){message(status,e.message,true)}},'danger');remove.hidden=true;
 const form=el('form');let pending='',revision=0;
 add(form,add(el('label','Choose a photo (JPG, PNG or WebP)'),file),el('p','Automatically resized to a small profile photo. Use a non-sensitive image.','muted'),add(el('div',null,'actions'),save,remove),status);
 add(section,el('h3','Profile photo'),preview,form);panel.append(section);
 portal('/profile-photo').then(r=>{if(stamp!==epoch||!section.isConnected||revision)return;if(r.photo){preview.replaceChildren(imageNode(r.photo,person.name+' profile photo','avatar-img'));remove.hidden=false}}).catch(e=>message(status,e.message,true));
 file.onchange=async()=>{const thisRevision=++revision;save.disabled=true;pending='';message(status,'Preparing photo…');try{const value=await compressPhoto(file.files[0],true);if(thisRevision!==revision)return;pending=value;preview.replaceChildren(imageNode(pending,'Selected photo','avatar-img'));save.disabled=false;message(status,'Photo ready to save.')}catch(e){if(thisRevision===revision)message(status,e.message,true)}};
 form.onsubmit=async e=>{e.preventDefault();if(!pending)return;save.disabled=true;try{await portal('/profile-photo',{photo:pending});pending='';file.value='';remove.hidden=false;message(status,'Profile photo saved.')}catch(err){save.disabled=false;message(status,err.message,true)}};
}
const dateString=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
function dateAfter(n){const d=new Date();d.setDate(d.getDate()+n);return dateString(d)}
function formatDate(date){return new Date(date+'T12:00:00').toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric',year:'numeric'})}
async function renderDoctors(panel){
 const stamp=epoch;panel.replaceChildren(el('h2','Find a doctor'),el('p','Choose an approved doctor and request a convenient appointment.'));
 const data=await portal('/doctors');if(stamp!==epoch||activeTab!=='doctors')return;
 if(!data.doctors.length){panel.append(el('p','No doctors have been approved yet. Registered doctors appear here once the administrator approves them.','empty'));return}
 const grid=el('div',null,'doctor-grid');for(const d of data.doctors){
 const card=add(el('article',null,'doctor-card'),userAvatar(d.name,d.photo),el('h3',d.name),el('p',d.specialty),button('Request appointment',()=>bookingForm(d,panel),'primary'));grid.append(card)}
 panel.append(grid);
}
function bookingForm(d,panel){
 selectedDoctor=d.id;
 const previous=panel.querySelector('.book-form');if(previous)previous.remove();
 const form=el('form',null,'book-form'),head=el('h3','Request with '+d.name),dates=el('input'),times=el('select');
 dates.type='date';dates.required=true;dates.min=dateAfter(1);dates.max=dateAfter(30);dates.value=dates.min;times.required=true;
 const label1=add(el('label','Date'),dates),label2=add(el('label','Time (local clinic schedule)'),times),row=add(el('div',null,'form-row'),label1,label2);
 const submit=el('button','Send appointment request','primary spacer');submit.type='submit';
 const notice=el('div','','notice');notice.hidden=true;
 add(form,head,row,submit,notice);panel.append(form);
 let seq=0;
 const slots=async()=>{const current=++seq;submit.disabled=true;times.replaceChildren(el('option','Loading…'));try{const r=await portal('/slots?doctorId='+encodeURIComponent(d.id)+'&date='+encodeURIComponent(dates.value));if(current!==seq)return;times.replaceChildren();for(const t of r.slots){const o=el('option',t);o.value=t;times.append(o)}submit.disabled=!r.slots.length;if(!r.slots.length)times.append(el('option','No available slots'))}catch(e){message(notice,e.message,true)}};
 dates.onchange=slots;slots();
 form.onsubmit=async ev=>{ev.preventDefault();submit.disabled=true;try{const r=await portal('/requests',{doctorId:d.id,date:dates.value,time:times.value});message(q('dash-message'),'Appointment request submitted. Your doctor can respond in chat.');await selectTab('requests');await openChat(r.request.id)}catch(e){message(notice,e.message,true);await slots()}finally{submit.disabled=false}};
 form.scrollIntoView({behavior:'smooth',block:'nearest'});
}
function renderRequests(panel){
 stopChat();panel.replaceChildren(el('h2',user.role==='admin'?'All appointment requests':user.role==='doctor'?'Your assigned requests':'Your appointment requests'),el('p','Open a request to read or send messages and see its current status.'));
 if(!requests.length){panel.append(el('p','No appointment requests here yet.','empty'));return}
 const list=el('div',null,'request-list');for(const r of requests){const label=user.role==='patient'?r.doctorName:user.role==='doctor'?r.patientName:r.patientName+' · '+r.doctorName;
 const card=el('article',null,'request-card'),title=add(el('div',null,'card-row'),add(el('div'),el('h3',label),el('p',r.specialty+' · '+formatDate(r.date)+' · '+r.time)),el('span',r.status,'chip '+r.status));
 const actions=add(el('div',null,'actions'),button(user.role==='admin'?'View conversation':'Open chat',()=>openChat(r.id),'primary'));
 const state=(s,label,cls)=>actions.append(button(label,()=>changeStatus(r.id,s),cls));
 if(r.status==='pending'){
  if(user.role!=='patient'){state('accepted','Accept');state('rejected','Decline','danger')}
  if(user.role!=='doctor')state('cancelled','Cancel','danger');
 }else if(r.status==='accepted'){
  if(user.role!=='patient'){state('completed','Complete');state('rejected','Decline','danger')}
  if(user.role!=='doctor')state('cancelled','Cancel','danger');
 }
 add(card,title,el('p',r.id,'muted'),actions);list.append(card)}
 panel.append(list);
 pageControls(panel,offset,requests.length,async n=>{offset=n;await loadRequests();renderRequests(panel)});
}
function pageControls(panel,current,length,fn){if(!current&&length<100)return;const row=el('div',null,'pager'),prev=button('Previous',()=>fn(Math.max(0,current-100)).catch(dashboardError)),next=button('Next',()=>fn(current+100).catch(dashboardError));prev.disabled=!current;next.disabled=length<100;add(row,prev,next);panel.append(row)}
async function changeStatus(id,status){if(!confirm('Set this request to '+status+'?'))return;try{await portal('/status',{id,status});await loadRequests();renderRequests(q('panel'));message(q('dash-message'),'Request updated.')}catch(e){dashboardError(e)}}
async function openChat(id){
 stopChat();chatId=id;chatAfter=0;
 const r=requests.find(x=>x.id===id);if(!r){chatId='';return}
 const panel=q('panel');panel.replaceChildren();const head=add(el('div',null,'card-row'),button('Back to requests',()=>{stopChat();renderRequests(panel)}),el('span',r.status,'chip '+r.status));
 add(panel,head,el('h2',user.role==='patient'?r.doctorName:user.role==='doctor'?r.patientName:r.patientName+' · '+r.doctorName,'spacer'),el('p','Private appointment conversation · refreshes automatically, pauses when hidden · use Refresh workspace for an immediate check'),el('div',null,'chat'));
 if(user.role!=='admin'){
  const person=user.role==='patient'?{id:r.doctorId,name:r.doctorName}:{id:r.patientId,name:r.patientName},avatar=userAvatar(person.name);
  head.prepend(avatar);
  portal('/profile-photo?userId='+encodeURIComponent(person.id)).then(data=>{if(chatId===id&&avatar.isConnected&&data.photo)avatar.replaceChildren(imageNode(data.photo,person.name+' profile photo','avatar-img'))}).catch(()=>{});
 }
 if(user.role!=='admin'&&!['rejected','cancelled'].includes(r.status)){
  const form=el('form',null,'composer photo-composer'),input=el('textarea');input.placeholder='Type a message…';input.maxLength=1000;input.setAttribute('aria-label','Message');const send=el('button','Send','primary');send.type='submit';
  const file=photoInput();file.setAttribute('aria-label','Attach photo');const preview=el('div',null,'attachment-preview');preview.hidden=true;let pending='',revision=0;
  const clear=()=>{revision++;pending='';file.value='';preview.replaceChildren();preview.hidden=true;send.disabled=false};
  const tools=add(el('div',null,'photo-controls'),add(el('label','Attach photo'),file),send);
  add(form,input,preview,tools,el('p','Photos are compressed automatically. Do not upload medical or identity documents. Maximum 20 photos per conversation.','muted'));panel.append(form);
  file.onchange=async()=>{const seq=++revision;send.disabled=true;pending='';preview.hidden=false;preview.replaceChildren(el('span','Preparing photo…'));try{const value=await compressPhoto(file.files[0]);if(seq!==revision)return;pending=value;preview.replaceChildren(imageNode(pending,'Selected attachment','chat-photo'),button('Remove',clear));send.disabled=false}catch(e){if(seq!==revision)return;clear();dashboardError(e)}};
  form.onsubmit=async e=>{e.preventDefault();const text=input.value.trim();if(!text&&!pending)return;send.disabled=true;try{await portal('/messages',{id,text,photo:pending});input.value='';clear();chatDelay=5000;await refreshChat()}catch(err){dashboardError(err)}finally{send.disabled=false}};
 }else panel.append(el('p',user.role==='admin'?'Administrator view: read only.':'This conversation is closed.','muted spacer'));
 await refreshChat();
}
async function refreshChat(){
 if(!chatId||chatBusy||!user||document.hidden)return;if(chatTimer)clearTimeout(chatTimer);chatTimer=null;const id=chatId,container=q('panel').querySelector('.chat');if(!container)return;chatBusy=true;let received=false;
 try{let page;do{page=await portal('/messages?id='+encodeURIComponent(id)+'&after='+chatAfter);if(chatId!==id||!container.isConnected)return;for(const m of page.messages){chatAfter=m.id;const mine=m.senderId===user.id,n=el('div',null,'bubble'+(mine?' mine':''));add(n,el('small',m.senderName+' · '+new Date(m.createdAt).toLocaleString()));if(m.text)n.append(el('div',m.text));if(m.photo)n.append(imageNode(m.photo,'Photo attachment','chat-photo'));container.append(n)}if(page.messages.length){received=true;container.scrollTop=container.scrollHeight}}while(page.messages.length===50&&chatId===id);if(!container.children.length)container.append(el('p','No messages yet.','empty'));else if(chatAfter)container.querySelector('.empty')?.remove()}
 catch(e){if(chatId===id)dashboardError(e)}finally{if(chatId===id){chatBusy=false;chatDelay=received?5000:Math.min(chatDelay*2,30000);scheduleChat()}}
}
async function renderAccounts(panel){
 const data=await portal('/accounts?offset='+accountOffset);if(activeTab!=='accounts')return;
 panel.replaceChildren(el('h2','Accounts & doctor approvals'),el('p','Review registrations. Approve only authorized doctor accounts. Email ownership and professional credentials are not verified by this application.'));
 const list=el('div',null,'request-list');
 for(const a of data.accounts){const card=el('article',null,'account-card');add(card,add(el('div',null,'card-row'),add(el('div',null,'account-identity'),userAvatar(a.name,a.photo),el('strong',a.name+' · '+a.role)),el('span',a.approval,'chip '+a.approval)),el('p',a.email+(a.specialty?' · '+a.specialty:'')));
 if(a.role==='doctor'){const act=el('div',null,'actions');for(const status of ['approved','rejected'])if(a.approval!==status){act.append(button(status==='approved'?'Approve doctor':'Reject / suspend',async()=>{if(!confirm('Change doctor approval to '+status+'?'))return;try{await portal('/approve',{id:a.id,approval:status});await renderAccounts(panel)}catch(e){dashboardError(e)}},status==='approved'?'primary':'danger'))}card.append(act)}
 list.append(card)}
 if(!data.accounts.length)list.append(el('p','No accounts registered yet.','empty'));panel.append(list);pageControls(panel,accountOffset,data.accounts.length,async n=>{accountOffset=n;await renderAccounts(panel)});
}
function passwordInput(){const input=el('input');input.type='password';input.required=true;input.minLength=12;input.maxLength=128;input.autocomplete='current-password';return input}
function otpInput(required=true){const input=el('input');input.type='text';input.required=required;input.maxLength=32;input.autocomplete='one-time-code';input.placeholder='6-digit code or recovery code';return input}
async function mfaSection(panel){
 const stamp=epoch,section=el('section',null,'book-form security-card');panel.append(section);section.append(el('h3','Two-factor authentication'),el('p','Checking security settings…'));
 const render=async()=>{
  const state=await portal('/security');if(!section.isConnected||epoch!==stamp)return;
  section.replaceChildren(el('h3','Two-factor authentication'),el('span',state.mfaEnabled?'Enabled':'Not enabled','chip '+(state.mfaEnabled?'approved':'pending')),el('p','Protect your account with a free time-based authenticator app such as Google Authenticator or Microsoft Authenticator.'));
  if(!state.mfaAvailable){section.append(el('p','Authenticator encryption key is not configured on this server.','muted'));return}
  const status=el('div','','notice');status.hidden=true;
  if(state.mfaEnabled){
   section.append(el('p',state.recoveryCodesRemaining+' unused recovery codes remaining. Each works once. Keep them somewhere private.'));
   const form=el('form'),password=passwordInput(),otp=otpInput(),submit=el('button','Disable two-factor authentication','danger spacer');submit.type='submit';
   add(form,add(el('label','Current password'),password),add(el('label','Authenticator or recovery code'),otp),submit,status);section.append(form);
   form.onsubmit=async e=>{e.preventDefault();if(!confirm('Disable two-factor authentication?'))return;submit.disabled=true;try{await portal('/mfa/disable',{password:password.value,otp:otp.value});await render()}catch(err){message(status,err.message,true)}finally{submit.disabled=false}};
   return;
  }
  const form=el('form'),password=passwordInput(),start=el('button','Enable two-factor authentication','primary spacer');start.type='submit';
  add(form,add(el('label','Confirm your current password'),password),start,status);section.append(form);
  form.onsubmit=async e=>{e.preventDefault();start.disabled=true;try{
   const setup=await portal('/mfa/setup',{password:password.value});if(!section.isConnected)return;
   section.replaceChildren(el('h3','Connect your authenticator'),el('p','In your authenticator app, add an account manually. Name it MediNest, choose Time based, and enter the setup key below. Do not share this key.'));
   const key=el('code',setup.secret,'mfa-key');section.append(key);
   const confirmForm=el('form'),otp=otpInput(),submit=el('button','Verify & enable','primary spacer'),msg=el('div','','notice');msg.hidden=true;submit.type='submit';otp.placeholder='6-digit code';
   add(confirmForm,add(el('label','Current authenticator code'),otp),submit,msg);section.append(confirmForm);
   confirmForm.onsubmit=async event=>{event.preventDefault();submit.disabled=true;try{
    const r=await portal('/mfa/confirm',{otp:otp.value});if(!section.isConnected)return;
    section.replaceChildren(el('h3','Two-factor authentication enabled'),el('p','Save these one-time recovery codes somewhere private. They are displayed only once. Wait for a fresh authenticator code before signing in again.'));
    const codes=el('pre',r.recoveryCodes.join('\n'),'mfa-recovery');section.append(codes,button('Back to security settings',()=>render().catch(dashboardError),'primary'));
   }catch(err){message(msg,err.message,true);submit.disabled=false}};
  }catch(err){message(status,err.message,true);start.disabled=false}};
 };
 try{await render()}catch(e){if(section.isConnected)section.replaceChildren(el('h3','Two-factor authentication'),el('p',e.message))}
}
async function auditSection(panel){
 const section=el('section',null,'book-form security-card');panel.append(section);section.append(el('h3','Security audit'),el('p','Loading security events…'));
 try{
  const [{events},traffic]=await Promise.all([portal('/audit'),portal('/security-traffic')]);if(!section.isConnected)return;
  section.replaceChildren(el('h3','Security audit'),el('p','Recent sign-in attempts, two-factor changes and doctor approvals. Passwords, photos and chat contents are never logged.'));
  const grid=el('div',null,'stats');for(const [n,label] of [[traffic.registrations,'Registration attempts · last hour'],[traffic.logins+traffic.adminLogins,'Login attempts · last hour'],[traffic.rateLimitEvents,'Rate limit alerts · last hour']])grid.append(add(el('div',null,'stat'),el('strong',String(n)),el('span',label)));section.append(grid);
  section.append(el('p',Math.min(traffic.registrationsToday,traffic.registrationDailyLimit)+' / '+traffic.registrationDailyLimit+' registration attempts today (UTC). Limit: '+traffic.registrationNetworkDailyLimit+' per network daily.','muted'));
  section.append(el('p',traffic.registrationNetworks+' networks attempted registration; the busiest network made '+traffic.registrationPeakPerNetworkMinute+' registration attempts in one minute. A burst can indicate abuse, but is not proof.','muted'));
  const denied=events.filter(e=>e.outcome==='denied').length;
  section.append(el('div',denied?denied+' denied security events among the recent records. Review unusually repeated attempts.':'No denied events among recent records.','notice'+(denied?' error':'')));
  if(!events.length){section.append(el('p','No security events recorded yet.','empty'));return}
  const list=el('div',null,'request-list');for(const e of events){list.append(add(el('article',null,'account-card'),add(el('div',null,'card-row'),el('strong',e.event.replaceAll('_',' ')),el('span',e.outcome,'chip '+(e.outcome==='denied'?'rejected':'approved'))),el('p',new Date(Number(e.createdAt)).toLocaleString()+' · '+e.actorId,'muted')))}section.append(list);
 }catch(e){if(section.isConnected)section.replaceChildren(el('h3','Security audit'),el('p',e.message))}
}
function renderSecurity(panel){
 panel.replaceChildren(el('h2','Account security'),el('p','Your password is never displayed or saved in readable form. Sign out when using a shared device.'));
 mfaSection(panel);if(user.role==='admin'){auditSection(panel);return}profileSection(panel);panel.append(el('p','Email ownership verification is not configured. Accounts are not verified by email.','muted'));const form=el('form',null,'book-form'),pass=passwordInput(),otp=otpInput(false);
 const submit=el('button','Delete unused account','danger spacer');submit.type='submit';
 add(form,el('h3','Remove unused account'),el('p','Accounts without appointment history can be deleted. This action cannot be undone.'),add(el('label','Confirm password'),pass),add(el('label','Two-factor code (if enabled)'),otp),submit);panel.append(form);
 form.onsubmit=async e=>{e.preventDefault();if(!confirm('Permanently delete this unused account?'))return;submit.disabled=true;try{await portal('/delete-account',{password:pass.value,otp:otp.value});endSession('Your unused account was deleted.')}catch(err){dashboardError(err)}finally{submit.disabled=false}};
}
async function renderLegacy(panel){
 const data=await api('/api/admin/appointments');if(activeTab!=='legacy')return;panel.replaceChildren(el('h2','Earlier bookings'),el('p','Legacy reference-based bookings from the previous version.'));
 for(const a of data.appointments){const card=add(el('article',null,'request-card'),el('strong',a.alias+' · '+a.reference),el('p',a.date+' '+a.time+' · '+a.status));panel.append(card)}
 if(!data.appointments.length)panel.append(el('p','No earlier bookings.','empty'));
}
authMode();health();
