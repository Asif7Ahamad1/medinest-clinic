import { doctors as demoDoctors, nextDate, validDate, validateBooking, displayDate, displayTime } from './core.js';
import { createDemoStore, STORAGE_KEY } from './demo-store.js';
const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node};
const hosted=location.hostname.endsWith('.github.io');
const demo=new URLSearchParams(location.search).has('demo');
const remote=hosted&&!demo;
const apiBase=remote?'https://medinest-api.axialbatch1024.chatgpt.site/api/':'./api/';
let adminToken='';
let storage;try{storage=localStorage}catch{}
const demoStore=createDemoStore(storage);
async function request(path,method='GET',data){
  const headers=data?{'Content-Type':'application/json'}:{};
  if(remote&&adminToken&&path.startsWith('admin/'))headers.Authorization='Bearer '+adminToken;
  let res;
  try{res=await fetch(apiBase+path,{method,credentials:remote?'omit':'same-origin',headers,body:data?JSON.stringify(data):undefined});}catch{throw new Error('Could not reach the shared backend. Check your connection and try again.')}
  let value;try{value=await res.json()}catch{throw new Error('Backend is temporarily unavailable.')}
  if(!res.ok){const err=new Error(value.error||'Request failed.');err.status=res.status;if(remote&&res.status===401)adminToken='';throw err}return value;
}
function withDemoLock(callback){return navigator.locks?.request?navigator.locks.request('medinest-appointments',callback):Promise.resolve(callback())}
const api={
 doctors:async()=>demo?demoDoctors:(await request('doctors')).doctors,
 slots:async(doctorId,date)=>demo?demoStore.slots(doctorId,date):(await request('slots?'+new URLSearchParams({doctorId,date}))).slots,
 book:async(data)=>demo?withDemoLock(()=>demoStore.book(data)):request('appointments','POST',data),
 lookup:async(reference,key)=>demo?demoStore.lookup(reference,key):(await request('appointments/lookup','POST',{reference,key})).appointment,
 cancel:async(reference,key)=>demo?withDemoLock(()=>demoStore.cancel(reference,key)):(await request('appointments/cancel','POST',{reference,key})).appointment,
 list:async()=>demo?demoStore.list():(await request('admin/appointments')).appointments,
 setStatus:async(reference,status)=>demo?withDemoLock(()=>demoStore.adminStatus(reference,status)):(await request('admin/status','POST',{reference,status})).appointment,
 login:async(password)=>{const result=await request('admin/login','POST',{password});if(remote)adminToken=result.token||'';return result},
 logout:async()=>{try{return await request('admin/logout','POST',{})}finally{adminToken=''}}
};
let doctors=[], selectedDoctor=null, chosenTime=null, slots=[], fetching=0, booking=false, adminRecords=[], tracked=null, trackingCredentials=null;
const doctorById=id=>doctors.find(d=>d.id===id)||demoDoctors.find(d=>d.id===id);
const doctorName=id=>doctorById(id)?.name||id;
function createAvatar(doctor){return el('div','avatar '+doctor.color,doctor.initials)}
function message(id,text){$(id).textContent=text}
function renderDoctors(){
 const term=$('doctor-search').value.trim().toLowerCase(),specialty=$('specialty').value;
 const found=doctors.filter(d=>(!specialty||d.specialty===specialty)&&(!term||[d.name,d.specialty].some(v=>v.toLowerCase().includes(term))));
 $('doctors').replaceChildren();message('results-summary',found.length+' specialist'+(found.length===1?'':'s'));
 if(!found.length){$('doctors').append(el('div','empty','No doctors match your search. Try another specialty.'));return}
 for(const doctor of found){
  const card=el('article','doctor-card'+(selectedDoctor===doctor.id?' is-selected':''));
  const top=el('div','doctor-top'),info=el('div');info.append(el('h3','',doctor.name),el('p','specialty',doctor.specialty));top.append(createAvatar(doctor),info);
  const meta=el('div','doctor-meta'),experience=el('div'),hours=el('div');experience.append(el('strong','',doctor.experience),el('span','','Experience (demo)'));hours.append(el('strong','',doctor.availability),el('span','','Hours'));meta.append(experience,hours);
  const button=el('button','button outline full',selectedDoctor===doctor.id?'Selected':'Book appointment');button.type='button';button.setAttribute('aria-pressed',String(selectedDoctor===doctor.id));button.addEventListener('click',()=>selectDoctor(doctor.id));
  card.append(top,meta,button);$('doctors').append(card);
 }
}
async function selectDoctor(id){
 selectedDoctor=id;chosenTime=null;
 const doctor=doctorById(id),box=$('selected-doctor'),details=el('div');details.append(el('strong','',doctor.name),el('span','small',doctor.specialty));box.replaceChildren(createAvatar(doctor),details);
 renderDoctors();$('book-result').hidden=true;await refreshSlots();
 if(window.matchMedia('(max-width:900px)').matches)$('booking-heading').scrollIntoView({block:'start'});
}
function updateBookButton(){$('book-button').disabled=booking||!selectedDoctor||!chosenTime}
async function refreshSlots(){
 const epoch=++fetching;chosenTime=null;slots=[];updateBookButton();$('slots').replaceChildren(el('p','small','Checking availability…'));message('slot-count','');
 const id=selectedDoctor,date=$('date').value;
 if(!id||!validDate(date)){$('slots').replaceChildren(el('p','small','Choose a doctor and valid date.'));return}
 try{const result=await api.slots(id,date);if(epoch!==fetching)return;slots=result;renderSlots()}catch(e){if(epoch!==fetching)return;$('slots').replaceChildren(el('p','small',e.message||'Could not load slots.'));updateBookButton()}
}
function renderSlots(){
 $('slots').replaceChildren();message('slot-count',slots.length+' available');
 if(!slots.length){$('slots').append(el('p','small','No free slots. Try another date.'));return}
 for(const time of slots){const btn=el('button','slot',displayTime(time));btn.type='button';btn.setAttribute('aria-pressed',String(time===chosenTime));btn.addEventListener('click',()=>{chosenTime=time;for(const b of $('slots').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===btn));updateBookButton()});$('slots').append(btn)}
}
function setResult(error,text){
 const box=$('book-result');box.hidden=false;box.className='result'+(error?' error':'');box.replaceChildren(el('p','',text));return box;
}
function copyButton(text,label){
 const b=el('button','copy-btn','Copy '+label);b.type='button';b.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(text);b.textContent='Copied'}catch{b.textContent='Copy manually from above'}});return b;
}
function showBooking(record){
 const box=setResult(false,'Appointment booked! Save these details to track or cancel it.');
 const r=el('p'),k=el('p');r.append('Reference: ',el('code','',record.reference));k.append('Access key: ',el('code','',record.key));box.append(r,k,copyButton(record.reference,'reference'),copyButton(record.key,'key'));
 const track=el('button','copy-btn','Track booking');track.type='button';track.addEventListener('click',()=>{$('ref').value=record.reference;$('key').value=record.key;location.hash='track';$('track-form').requestSubmit()});box.append(track);
}
$('book-form').addEventListener('submit',async e=>{
 e.preventDefault();if(booking)return;const payload={doctorId:selectedDoctor,date:$('date').value,time:chosenTime,alias:$('alias').value};
 const check=validateBooking(payload);if(!check.ok){setResult(true,check.error);return}
 booking=true;updateBookButton();$('book-button').textContent='Booking…';
 try{const record=await api.book(check.value);showBooking(record);$('alias').value='';await refreshSlots()}catch(err){setResult(true,err.message||'Booking failed');await refreshSlots()}finally{booking=false;$('book-button').textContent='Confirm appointment';updateBookButton()}
});
function statusBadge(status){return el('span','status-pill '+status,status)}
function showTracked(r){
 tracked=r;const box=$('tracked');box.replaceChildren(el('h2','','Appointment details'),statusBadge(r.status));const detail=el('dl','detail-list');
 for(const [title,value] of [['Booking reference',r.reference],['Fictional patient',r.alias],['Doctor',doctorName(r.doctorId)],['Date & time',displayDate(r.date)+' · '+displayTime(r.time)]]){const block=el('div');block.append(el('dt','',title),el('dd','',value));detail.append(block)}box.append(detail);
 if(r.status==='booked'){const cancel=el('button','button danger','Cancel appointment');cancel.type='button';cancel.addEventListener('click',async()=>{if(!window.confirm('Cancel this fictional appointment?'))return;cancel.disabled=true;try{const updated=await api.cancel(trackingCredentials.reference,trackingCredentials.key);showTracked(updated);message('track-message','Appointment cancelled. The time slot is available again.')}catch(e){message('track-message',e.message);cancel.disabled=false}});box.append(cancel)}
}
$('track-form').addEventListener('submit',async e=>{e.preventDefault();trackingCredentials={reference:$('ref').value,key:$('key').value};message('track-message','Looking up…');try{showTracked(await api.lookup(trackingCredentials.reference,trackingCredentials.key));message('track-message','')}catch(e){tracked=null;$('tracked').replaceChildren(el('h2','','Booking details'),el('p','small','No appointment to show.'));message('track-message',e.message)}});
function renderAdmin(){
 $('metrics').replaceChildren();for(const [label,n] of [['Total',adminRecords.length],['Booked',adminRecords.filter(a=>a.status==='booked').length],['Completed',adminRecords.filter(a=>a.status==='completed').length],['Cancelled',adminRecords.filter(a=>a.status==='cancelled').length]]){const card=el('div','metric');card.append(el('span','',label),el('strong','',String(n)));$('metrics').append(card)}
 const filter=$('status-filter').value,rows=adminRecords.filter(r=>!filter||r.status===filter).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
 $('appointments').replaceChildren();if(!rows.length){const tr=el('tr'),td=el('td','','No appointments yet. Book one in the doctor directory.');td.colSpan=5;tr.append(td);$('appointments').append(tr);return}
 for(const r of rows){
  const tr=el('tr'),patient=el('td'),doctor=el('td','',doctorName(r.doctorId)),date=el('td'),status=el('td'),actions=el('td');
  patient.append(el('strong','',r.reference),el('small','',r.alias));date.append(el('strong','',displayDate(r.date)),el('small','',displayTime(r.time)));status.append(statusBadge(r.status));
  if(r.status==='booked'){
   const wrap=el('div','table-actions');for(const [label,value,cls] of [['Complete','completed','outline'],['Cancel','cancelled','danger']]){const b=el('button','button '+cls,label);b.type='button';b.addEventListener('click',async()=>{if(!window.confirm(label+' this fictional appointment?'))return;b.disabled=true;try{await api.setStatus(r.reference,value);await loadAdmin();message('admin-message','Appointment updated.')}catch(err){message('admin-message',err.message);b.disabled=false}});wrap.append(b)}actions.append(wrap);
  }else actions.textContent='—';
  tr.append(patient,doctor,date,status,actions);$('appointments').append(tr);
 }
}
async function loadAdmin(){
 try{adminRecords=await api.list();$('admin-login').hidden=true;$('admin-dashboard').hidden=false;$('logout').hidden=demo;
 message('admin-notice',demo?'Demo admin: fictional appointments are visible only in this browser.':remote?'Signed in · shared database records':'Signed in · local SQLite records');
 renderAdmin()}catch(e){$('admin-dashboard').hidden=true;$('admin-login').hidden=false;message('login-message',e.status===401?'':e.message)}
}
$('login-form').addEventListener('submit',async e=>{e.preventDefault();try{await api.login($('password').value);$('password').value='';message('login-message','');await loadAdmin()}catch(err){message('login-message',err.message)}});
$('logout').addEventListener('click',async()=>{try{await api.logout();await loadAdmin()}catch(e){message('admin-message',e.message)}});
$('admin-refresh').addEventListener('click',loadAdmin);$('status-filter').addEventListener('change',renderAdmin);
$('doctor-search').addEventListener('input',renderDoctors);$('specialty').addEventListener('change',renderDoctors);$('date').addEventListener('change',refreshSlots);
$('date').min=nextDate(1);$('date').max=nextDate(30);$('date').value=nextDate(1);
function navigate(){
 const hash=location.hash.slice(1),view=['track','admin'].includes(hash)?hash:'home';
 for(const panel of document.querySelectorAll('[data-panel]'))panel.hidden=panel.dataset.panel!==view;
 for(const link of document.querySelectorAll('[data-view]')){const active=link.dataset.view===view;link.classList.toggle('active',active);if(active)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current')}
 if(view==='admin')loadAdmin();
 if(view==='home'&&selectedDoctor)refreshSlots();
 if(hash==='directory')$('directory').scrollIntoView();else window.scrollTo(0,0);
}
window.addEventListener('hashchange',navigate);
if(demo)window.addEventListener('storage',e=>{if(e.key===STORAGE_KEY&&location.hash==='#admin')loadAdmin();else if(e.key===STORAGE_KEY&&selectedDoctor)refreshSlots()});
$('mode-label').textContent=demo?(demoStore.persistent?'Browser demo':'Temporary demo'):remote?'Connecting…':'Local database';
async function init(){
 try{if(remote){const health=await request('health');if(health.database!=='connected')throw new Error('Database unavailable');$('mode-label').textContent='Connected database';if(!health.adminConfigured)$('admin-login').querySelector('p').textContent='For hosted administration, the owner must first configure a password privately.';}doctors=await api.doctors();for(const specialty of [...new Set(doctors.map(d=>d.specialty))].sort()){const option=el('option','',specialty);option.value=specialty;$('specialty').append(option)}renderDoctors();navigate()}
 catch(e){if(remote)$('mode-label').textContent='Backend unavailable';$('doctors').replaceChildren(el('div','empty','Could not load doctors: '+e.message));message('results-summary','Unable to load')}
}
init();
