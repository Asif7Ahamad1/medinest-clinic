export const doctors = Object.freeze([
  {id:'d1',name:'Dr. Anaya Mehra',specialty:'General Medicine',initials:'AM',experience:'8 years',availability:'09:00–13:00',color:'sage',start:9,end:13},
  {id:'d2',name:'Dr. Rohan Iyer',specialty:'Cardiology',initials:'RI',experience:'12 years',availability:'10:00–15:00',color:'blue',start:10,end:15},
  {id:'d3',name:'Dr. Mira Sen',specialty:'Dermatology',initials:'MS',experience:'7 years',availability:'09:00–12:00',color:'peach',start:9,end:12},
  {id:'d4',name:'Dr. Kabir Shah',specialty:'Orthopedics',initials:'KS',experience:'10 years',availability:'11:00–16:00',color:'lavender',start:11,end:16},
  {id:'d5',name:'Dr. Tara Bose',specialty:'Pediatrics',initials:'TB',experience:'9 years',availability:'09:00–14:00',color:'blue',start:9,end:14},
  {id:'d6',name:'Dr. Nikhil Rao',specialty:'Neurology',initials:'NR',experience:'11 years',availability:'12:00–17:00',color:'sage',start:12,end:17}
]);
export function nextDate(days=0){
  const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+days);
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
export function validDate(date){
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<nextDate(1)||date>nextDate(30))return false;
  const parsed=new Date(date+'T12:00:00Z');
  return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===date;
}
export function availableTimes(doctorId,date,appointments=[]){
  const doctor=doctors.find(d=>d.id===doctorId);
  if(!doctor||!validDate(date))return [];
  const reserved=new Set(appointments.filter(a=>a.doctorId===doctorId&&a.date===date&&a.status!=='cancelled').map(a=>a.time));
  return Array.from({length:(doctor.end-doctor.start)*2},(_,i)=>String(doctor.start+Math.floor(i/2)).padStart(2,'0')+':'+(i%2?'30':'00')).filter(t=>!reserved.has(t));
}
export function validateBooking(input){
  if(!input||typeof input!=='object')return {ok:false,error:'Booking details are required.'};
  const {doctorId,date,time}=input, alias=typeof input.alias==='string'?input.alias.trim():'';
  if(!doctors.some(d=>d.id===doctorId))return {ok:false,error:'Choose an available doctor.'};
  if(!validDate(date))return {ok:false,error:'Select a valid date between tomorrow and 30 days ahead.'};
  if(!availableTimes(doctorId,date).includes(time))return {ok:false,error:'Choose a valid appointment slot.'};
  if(alias.length<2||alias.length>60||/[\x00-\x1f\x7f]/.test(alias))return {ok:false,error:'Enter a fictional patient name between 2 and 60 characters.'};
  return {ok:true,value:{doctorId,date,time,alias}};
}
export function displayDate(date){const d=new Date(date+'T12:00:00');return Number.isFinite(d.getTime())?new Intl.DateTimeFormat('en-IN',{weekday:'short',day:'numeric',month:'short',year:'numeric'}).format(d):date}
export function displayTime(time){const [h,m]=time.split(':').map(Number);return (h%12||12)+':'+String(m).padStart(2,'0')+(h<12?' AM':' PM')}

const FRONTEND='https://asif7ahamad1.github.io';
const enc=new TextEncoder();
const hex=bytes=>Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
const random=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const sha=async input=>hex(await crypto.subtle.digest('SHA-256',enc.encode(input)));
function equals(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let x=0;for(let i=0;i<a.length;i++)x|=a.charCodeAt(i)^b.charCodeAt(i);return x===0}
async function verifier(password,salt){
 const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(salt),iterations:100000},key,256));
}
const record=r=>r?{reference:r.reference,doctorId:r.doctor_id,date:r.date,time:r.time,alias:r.alias,status:r.status,createdAt:r.created_at}:null;
class HttpError extends Error{constructor(status,message){super(message);this.status=status}}
function headers(request){
 const h={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"};
 if(new URL(request.url).protocol==='https:')h['Strict-Transport-Security']='max-age=31536000';
 if(request.headers.get('Origin')===FRONTEND){h['Access-Control-Allow-Origin']=FRONTEND;h['Access-Control-Allow-Methods']='GET, POST, OPTIONS';h['Access-Control-Allow-Headers']='Content-Type, Authorization';h['Access-Control-Max-Age']='600'}
 return h;
}
function json(request,status,body){return new Response(JSON.stringify(body),{status,headers:headers(request)})}
function changes(r){return Number(r.meta?.changes??0)}
function sameOrigin(req){const o=req.headers.get('Origin');if(o&&o!==FRONTEND&&o!==new URL(req.url).origin)throw new HttpError(403,'Origin not allowed.')}
async function boundedText(req,max=8192){
 if(Number(req.headers.get('Content-Length')||0)>max)throw new HttpError(413,'Request too large.');
 if(!req.body)return '';
 const reader=req.body.getReader(),decoder=new TextDecoder();let size=0,out='';
 try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw new HttpError(413,'Request too large.')}out+=decoder.decode(value,{stream:true})}return out+decoder.decode()}finally{reader.releaseLock()}
}
async function body(req,max=8192){
 if(!String(req.headers.get('content-type')||'').startsWith('application/json'))throw new HttpError(415,'JSON required.');
 const txt=await boundedText(req,max);try{const v=JSON.parse(txt);if(!v||typeof v!=='object'||Array.isArray(v))throw Error();return v}catch{throw new HttpError(400,'Invalid JSON.')}
}
async function limit(db,bucket,max,windowMinutes=1){
 const currentMinute=Math.floor(Date.now()/60000),minute=Math.floor(currentMinute/windowMinutes)*windowMinutes;
 const r=await db.prepare('INSERT INTO api_rate(bucket,minute,count) VALUES(?,?,1) ON CONFLICT(bucket,minute) DO UPDATE SET count=count+1 RETURNING count').bind(bucket,minute).first();
 if(Number(r?.count)>max){const attack=bucket.match(/^portal:(register|login|admin-login):/);if(attack&&Number(r.count)===max+1)await securityEvent(db,'unknown',attack[1].replace('-','_')+'_rate_limit','denied');throw new HttpError(429,windowMinutes===1440?'Daily registration limit reached. Try again after 00:00 UTC.':'Too many requests; try again later.');}
 // Opportunistically prune old counter rows; the current request remains bounded.
 if(Number(r?.count)===1)await db.prepare('DELETE FROM api_rate WHERE minute<?').bind(currentMinute-1440).run();
}
async function verifyBooking(db,data){
 if(typeof data.reference!=='string'||typeof data.key!=='string'||data.reference.length>40||data.key.length>100)throw new HttpError(400,'Reference and access key are required.');
 const r=await db.prepare('SELECT * FROM appointments WHERE reference=?').bind(data.reference.trim().toUpperCase()).first();
 if(!r||!equals(await sha(data.key.trim()),r.secret_hash))throw new HttpError(404,'Appointment not found or access key is incorrect.');
 return r;
}
function tokenOf(req){const a=req.headers.get('Authorization')||'';return a.startsWith('Bearer ')?a.slice(7):''}
async function admin(req,db){
 const token=tokenOf(req);if(!/^[a-f0-9]{64}$/.test(token))throw new HttpError(401,'Sign in as administrator.');
 const digest=await sha(token),r=await db.prepare('SELECT expires FROM admin_sessions WHERE token_hash=?').bind(digest).first();
 if(!r||Number(r.expires)<Date.now())throw new HttpError(401,'Admin session expired. Sign in again.');
 return digest;
}
const ownerSignedIn=(req,env)=>!!req.headers.get('oai-authenticated-user-id')&&!!env.ADMIN_OWNER_EMAIL&&req.headers.get('oai-authenticated-user-email')?.toLowerCase()===String(env.ADMIN_OWNER_EMAIL).toLowerCase();
function setupPage(status,content){
 return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MediNest administrator setup</title><style>body{margin:0;min-height:100vh;background:#eff6f5;color:#172b30;font:16px system-ui;display:grid;place-items:center;padding:24px}main{box-sizing:border-box;background:white;border:1px solid #ccdfdc;border-radius:18px;padding:28px;width:min(100%,460px)}h1{font-size:25px;margin:0 0 14px}p{line-height:1.6}label{display:block;font-weight:700;margin-top:16px}input,button{box-sizing:border-box;width:100%;padding:12px;border-radius:8px;border:1px solid #bad2cd;font:inherit}button,a.button{display:block;text-align:center;text-decoration:none;background:#075b55;color:white;padding:12px;border:0;border-radius:8px;font-weight:700;margin-top:18px}small{color:#526a70}</style><main><h1>MediNest administrator</h1>'+content+'</main></html>',{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'self'; frame-ancestors 'none'"}});
}
async function setup(req,env){
 if(!req.headers.get('oai-authenticated-user-id')){
   if(req.method!=='GET')return setupPage(403,'<p>Owner sign-in required.</p>');
   return setupPage(200,'<p>Only the project owner can choose or reset the hosted administrator password.</p><a class="button" href="/signin-with-chatgpt?return_to=%2Fsetup">Sign in securely as owner</a>');
 }
 if(!ownerSignedIn(req,env))return setupPage(403,'<p>This page is restricted to the project owner.</p>');
 const ownerId=req.headers.get('oai-authenticated-user-id');
 if(req.method==='GET'){
   const csrf=random(32),now=Date.now();
   await env.DB.batch([env.DB.prepare('DELETE FROM admin_setup_nonces WHERE expires<?').bind(now),env.DB.prepare('INSERT INTO admin_setup_nonces(token_hash,owner_id,expires) VALUES(?,?,?)').bind(await sha(csrf),ownerId,now+10*60*1000)]);
   return setupPage(200,'<p>Choose a new strong password for the hosted MediNest administrator. This is separate from your local .env password.</p><form action="/setup" method="post"><input type="hidden" name="csrf" value="'+csrf+'"><label for="password">New password (12–128 characters)</label><input id="password" name="password" type="password" minlength="12" maxlength="128" required autocomplete="new-password"><label for="confirm">Confirm password</label><input id="confirm" name="confirm" type="password" minlength="12" maxlength="128" required autocomplete="new-password"><button type="submit">Save administrator password</button></form>');
 }
 const origin=req.headers.get('Origin');
 // Strict no-referrer policy can cause a same-origin form to send Origin: null.
 // Require a one-time nonce issued to the very same authenticated owner instead.
 if(req.method!=='POST'||(origin!==null&&origin!=='null'&&origin!==new URL(req.url).origin)||!String(req.headers.get('Content-Type')||'').startsWith('application/x-www-form-urlencoded'))return setupPage(403,'<p>Open this page directly to change the password.</p><a class="button" href="/setup">Try again</a>');
 const params=new URLSearchParams(await boundedText(req,4096)),password=params.get('password')||'',csrf=params.get('csrf')||'';
 if(!/^[a-f0-9]{64}$/.test(csrf))return setupPage(403,'<p>Refresh this page and submit again.</p><a class="button" href="/setup">Try again</a>');
 const consumed=await env.DB.prepare('DELETE FROM admin_setup_nonces WHERE token_hash=? AND owner_id=? AND expires>?').bind(await sha(csrf),ownerId,Date.now()).run();
 if(!changes(consumed))return setupPage(403,'<p>This setup form has expired or was already submitted.</p><a class="button" href="/setup">Try again</a>');
 if(password.length<12||password.length>128||password!==params.get('confirm'))return setupPage(400,'<p>Passwords must match and contain 12–128 characters.</p><a class="button" href="/setup">Try again</a>');
 await limit(env.DB,'owner-setup',5);
 const salt=random(16),digest=await verifier(password,salt);
 await env.DB.batch([env.DB.prepare('INSERT INTO admin_config(id,salt,verifier) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET salt=excluded.salt, verifier=excluded.verifier').bind(salt,digest),env.DB.prepare('DELETE FROM admin_sessions')]);
 return setupPage(200,'<p>Administrator password saved privately. Existing sessions have been signed out.</p><a class="button" href="https://asif7ahamad1.github.io/medinest-clinic/#admin">Open MediNest admin</a>');
}

// Role-based portal. Authorization checks are made against database identities, never UI roles.
const userPublic=u=>({id:u.id,role:u.role,name:u.name,approval:u.approval,specialty:u.specialty});
const specialties=['General Medicine','Cardiology','Dermatology','Orthopedics','Pediatrics','Neurology','Other'];
const emailOf=v=>typeof v==='string'?v.trim().toLowerCase():'';
const validEmail=v=>v.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const validPassword=v=>typeof v==='string'&&v.length>=12&&v.length<=128;
const cleanText=(v,min,max)=>typeof v==='string'&&v.trim().length>=min&&v.trim().length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v)?v.trim():null;
const photoLimit={profile:16384,chat:65536};
function checkedPhoto(value,kind){
 if(typeof value!=='string')throw new HttpError(400,'Upload a valid photo.');
 if(!value)return '';
 const max=photoLimit[kind],edge=kind==='profile'?192:640;
 if(value.length>Math.ceil(max/3)*4||value.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(value))throw new HttpError(400,'Photo exceeds the size limit or is invalid.');
 let bytes;try{bytes=atob(value)}catch{throw new HttpError(400,'Invalid photo.')}
 const byte=i=>bytes.charCodeAt(i),n=bytes.length;
 if(n>max||n<12||byte(0)!==255||byte(1)!==216||byte(n-2)!==255||byte(n-1)!==217)throw new HttpError(400,'Only compressed JPEG photos are accepted.');
 let found=false,scan=false,clean=bytes.slice(0,2);
 for(let i=2;i+4<n;){
  const begin=i;if(byte(i++)!==255)break;while(i<n&&byte(i)===255)i++;
  const marker=byte(i++);if(marker===217)break;
  if(i+1>=n)break;const size=(byte(i)<<8)|byte(i+1);if(size<2||i+size>n)break;
  if(marker===218){
   if(!found)throw new HttpError(400,'Invalid JPEG image.');
   // Only a baseline single scan, escaped bytes or restart markers, ending in EOI.
   for(let j=i+size;j<n-2;j++)if(byte(j)===255){
    while(j+1<n&&byte(j+1)===255)j++;
    const mark=byte(++j);
    if(mark!==0&&!(mark>=208&&mark<=215))throw new HttpError(400,'Unsupported JPEG scan or trailing data.');
   }
   clean+=bytes.slice(begin);scan=true;break;
  }
  if([192,193,194].includes(marker)&&size>=8){
   if(marker!==192)throw new HttpError(400,'Use a standard compressed JPEG.');
   const h=(byte(i+3)<<8)|byte(i+4),w=(byte(i+5)<<8)|byte(i+6);
   if(!w||!h||w>edge||h>edge)throw new HttpError(400,'Photo dimensions are too large.');
   found=true;
  }
  // Remove EXIF, ICC, arbitrary application markers and comments. Keep clean JFIF only.
  if(marker===224){if(size===16&&bytes.slice(i+2,i+7)==='JFIF\0')clean+=bytes.slice(begin,i+size)}
  else if(!(marker>=225&&marker<=239)&&marker!==254)clean+=bytes.slice(begin,i+size);
  i+=size;
 }
 if(!found||!scan)throw new HttpError(400,'Invalid JPEG image.');
 return btoa(clean);
}
const portalSlots=Array.from({length:16},(_,i)=>String(9+Math.floor(i/2)).padStart(2,'0')+':'+(i%2?'30':'00'));
async function portalVerifier(password,salt){
 const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(salt),iterations:100000},key,256));
}
async function portalThrottle(req,db,kind,account,max){
 const ip=req.headers.get('CF-Connecting-IP')||'unknown',hashedIp=await sha(ip);
 // Per-network/account checks first so one blocked source cannot consume the shared quota.
 await limit(db,'portal:'+kind+':ip:'+hashedIp,kind==='register'?15:30);
 if(account){const key='portal:'+kind+':account:'+await sha(account);await limit(db,key,max);await limit(db,key+':hour',kind==='register'?10:kind==='admin-login'?20:30,60);}
 if(kind==='register')await limit(db,'portal:register:ip:'+hashedIp+':day',10,1440);
 await limit(db,'portal:'+kind+':global',kind==='register'?30:100);
 if(kind==='register')await limit(db,'portal:register:global:day',100,1440);
}
async function portalIdentity(req,db){
 const token=tokenOf(req);if(!/^[a-f0-9]{64}$/.test(token))throw new HttpError(401,'Please sign in.');
 const digest=await sha(token),now=Date.now();
 // A single indexed lookup for both role types. Never select password verifiers.
 const u=await db.prepare("SELECT 'admin' AS id,'admin' AS role,'Administrator' AS name,'approved' AS approval,'' AS specialty FROM admin_sessions WHERE token_hash=? AND expires>? UNION ALL SELECT u.id,u.role,u.name,u.approval,u.specialty FROM portal_sessions s JOIN portal_users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>? LIMIT 1").bind(digest,now,digest,now).first();
 if(!u)throw new HttpError(401,'Session expired. Please sign in again.');
 return {...userPublic(u),digest};
}
function portalRole(u,role){if(u.role!==role)throw new HttpError(403,'You do not have permission for this action.')}
function portalActive(u){if(u.role==='doctor'&&u.approval!=='approved')throw new HttpError(403,'Your doctor account is awaiting administrator approval.')}
const requestSelect="SELECT r.*, p.name AS patient_name, d.name AS doctor_name, d.specialty AS specialty FROM portal_requests r JOIN portal_users p ON p.id=r.patient_id JOIN portal_users d ON d.id=r.doctor_id";
async function requestFor(db,u,id){
 if(typeof id!=='string'||!/^MN-[A-F0-9]{24}$/.test(id))throw new HttpError(404,'Request not found.');
 portalActive(u);
 const row=await db.prepare(requestSelect+' WHERE r.id=?').bind(id).first();
 if(!row||(u.role!=='admin'&&row.patient_id!==u.id&&row.doctor_id!==u.id))throw new HttpError(404,'Request not found.');
 return row;
}
const requestRecord=r=>({id:r.id,patientId:r.patient_id,doctorId:r.doctor_id,patientName:r.patient_name,doctorName:r.doctor_name,specialty:r.specialty,date:r.date,time:r.time,status:r.status,createdAt:r.created_at});
// MFA secrets are encrypted with a dedicated Worker secret, never committed.
const B32='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const mfaKeyAvailable=env=>typeof env.MFA_ENCRYPTION_KEY==='string'&&/^[a-f0-9]{64}$/i.test(env.MFA_ENCRYPTION_KEY);
const fromHex=s=>Uint8Array.from(s.match(/../g).map(v=>parseInt(v,16)));
function base32(bytes){let bits=0,n=0,out='';for(const b of bytes){n=(n<<8)|b;bits+=8;while(bits>=5){bits-=5;out+=B32[(n>>>bits)&31]}}if(bits)out+=B32[(n<<(5-bits))&31];return out}
function decode32(s){let bits=0,n=0,out=[];for(const c of s){const x=B32.indexOf(c);if(x<0)throw new HttpError(500,'Invalid authenticator configuration.');n=(n<<5)|x;bits+=5;if(bits>=8){bits-=8;out.push((n>>>bits)&255)}}return Uint8Array.from(out)}
async function mfaKey(env){if(!mfaKeyAvailable(env))throw new HttpError(503,'Authenticator service is not configured. Contact your administrator.');return crypto.subtle.importKey('raw',fromHex(env.MFA_ENCRYPTION_KEY),'AES-GCM',false,['encrypt','decrypt'])}
async function protectSecret(env,subject,secret){
 const iv=crypto.getRandomValues(new Uint8Array(12)),key=await mfaKey(env);
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(subject)},key,enc.encode(secret));return hex(iv)+'.'+hex(cipher);
}
async function revealSecret(env,subject,value){
 const [iv,cipher]=value.split('.');try{return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:fromHex(iv),additionalData:enc.encode(subject)},await mfaKey(env),fromHex(cipher)))}catch(e){if(e instanceof HttpError)throw e;throw new HttpError(503,'Authenticator configuration unavailable. Contact your administrator.')}
}
async function totp(secret,step){
 const counter=new Uint8Array(8);new DataView(counter.buffer).setBigUint64(0,BigInt(step));
 const key=await crypto.subtle.importKey('raw',decode32(secret),{name:'HMAC',hash:'SHA-1'},false,['sign']);
 const sig=new Uint8Array(await crypto.subtle.sign('HMAC',key,counter)),offset=sig.at(-1)&15;
 return String((new DataView(sig.buffer).getUint32(offset)&0x7fffffff)%1000000).padStart(6,'0');
}
async function matchingStep(secret,code){
 if(typeof code!=='string'||!/^\d{6}$/.test(code))return null;
 const current=Math.floor(Date.now()/30000);
 for(const step of [current,current-1,current+1])if(equals(await totp(secret,step),code))return step;
 return null;
}
async function securityEvent(db,actor,event,outcome){
 // No email, password, token, raw IP, message, image, secret or patient data.
 const now=Date.now();
 await db.batch([db.prepare('INSERT INTO portal_security_events(actor_id,event,outcome,created_at) VALUES(?,?,?,?)').bind(actor||'unknown',event,outcome,now),
 db.prepare('DELETE FROM portal_security_events WHERE created_at<? OR id<=(SELECT COALESCE(MAX(id),0)-1000 FROM portal_security_events)').bind(now-30*86400000)]);
}
async function verifyMfa(db,env,subject,code){
 const row=await db.prepare('SELECT * FROM portal_mfa WHERE subject=? AND enabled=1').bind(subject).first();
 if(!row)return;
 if(typeof code!=='string'||!code.trim())throw new HttpError(428,'Two-factor code required. Enter your authenticator or recovery code.');
 const value=code.trim();
 if(/^\d{6}$/.test(value)){
  const secret=await revealSecret(env,subject,row.encrypted_secret),step=await matchingStep(secret,value);
  if(step!==null&&step>row.last_step){
   const r=await db.prepare('UPDATE portal_mfa SET last_step=? WHERE subject=? AND enabled=1 AND last_step<?').bind(step,subject,step).run();if(changes(r))return;
  }
 }else if(/^[A-Fa-f0-9-]{24,32}$/.test(value)){
  const normalized=value.replace(/-/g,'').toUpperCase(),digest=await sha(normalized);
  const hashes=JSON.parse(row.recovery_hashes),index=hashes.findIndex(h=>equals(h,digest));
  if(index!==-1){hashes.splice(index,1);const r=await db.prepare('UPDATE portal_mfa SET recovery_hashes=? WHERE subject=? AND enabled=1 AND recovery_hashes=?').bind(JSON.stringify(hashes),subject,row.recovery_hashes).run();if(changes(r)){await securityEvent(db,subject,'recovery_code_used','success');return}}
 }
 await securityEvent(db,subject,'mfa_challenge','denied');
 throw new HttpError(401,'Incorrect or already used two-factor code. Try a fresh code.');
}
async function confirmAccountPassword(db,who,password){
 const cfg=who.role==='admin'?await db.prepare('SELECT salt,verifier FROM admin_config WHERE id=1').first():await db.prepare('SELECT salt,verifier FROM portal_users WHERE id=?').bind(who.id).first();
 if(!cfg||!validPassword(password)||!equals(await verifier(password,cfg.salt),cfg.verifier)){await securityEvent(db,who.id,'password_confirmation','denied');throw new HttpError(401,'Incorrect password.')}
}
async function revokeOtherSessions(db,who){
 if(who.role==='admin')await db.prepare('DELETE FROM admin_sessions WHERE token_hash<>?').bind(who.digest).run();
 else await db.prepare('DELETE FROM portal_sessions WHERE user_id=? AND token_hash<>?').bind(who.id,who.digest).run();
}

async function portal(req,env,u){
 const db=env.DB,m=req.method,p=u.pathname.slice('/api/portal'.length);
 const reply=(status,data)=>json(req,status,data);
 if(m==='POST'&&p==='/register'){
  const data=await body(req),role=data.role,email=emailOf(data.email),name=cleanText(data.name,2,60),pw=data.password;
  const specialty=role==='doctor'?data.specialty:'';
  if(!['patient','doctor'].includes(role)||!validEmail(email)||!name||!validPassword(pw)||(role==='doctor'&&!specialties.includes(specialty)))throw new HttpError(400,'Enter a valid name, email, role, specialty and a 12–128 character password.');
  await portalThrottle(req,db,'register',email,3);
  const id=random(16),salt=random(16),digest=await portalVerifier(pw,salt),approval=role==='doctor'?'pending':'approved';
  const result=await db.prepare('INSERT OR IGNORE INTO portal_users(id,role,name,email,salt,verifier,specialty,approval,created_at) VALUES(?,?,?,?,?,?,?,?,?)').bind(id,role,name,email,salt,digest,specialty,approval,new Date().toISOString()).run();
  if(!changes(result))throw new HttpError(409,'Unable to register with these details. Try signing in or use another email.');
  await securityEvent(db,id,'registration','success');return reply(201,{registered:true,approval});
 }
 if(m==='POST'&&p==='/login'){
  const data=await body(req),email=emailOf(data.email),role=data.role,pw=data.password;
  if(!['patient','doctor'].includes(role)||!validEmail(email)||!validPassword(pw))throw new HttpError(401,'Incorrect email, role or password.');
  await portalThrottle(req,db,'login',email,6);
  const account=await db.prepare('SELECT * FROM portal_users WHERE email=?').bind(email).first();
  const digest=await portalVerifier(pw,account?.salt||'00000000000000000000000000000000');
  if(!account||account.role!==role||!equals(digest,account.verifier)){await securityEvent(db,account?.id,'login','denied');throw new HttpError(401,'Incorrect email, role or password.')}
  await verifyMfa(db,env,account.id,data.otp);
  const token=random(32);
  await db.batch([db.prepare('DELETE FROM portal_sessions WHERE expires<?').bind(Date.now()),db.prepare('INSERT INTO portal_sessions(token_hash,user_id,expires) VALUES(?,?,?)').bind(await sha(token),account.id,Date.now()+8*3600000)]);
  await securityEvent(db,account.id,'login','success');
  return reply(200,{token,user:userPublic(account)});
 }
 if(m==='POST'&&p==='/admin-login'){
  await portalThrottle(req,db,'admin-login','administrator',6);
  // Existing administrator secret and sessions are shared with owner-only setup.
  const cfg=await db.prepare('SELECT salt,verifier FROM admin_config WHERE id=1').first();
  const {password,otp}=await body(req);
  if(!cfg)throw new HttpError(503,'Administrator password is not configured.');
  if(!validPassword(password)||!equals(await verifier(password,cfg.salt),cfg.verifier)){await securityEvent(db,'admin','admin_login','denied');throw new HttpError(401,'Incorrect administrator password.')}
  await verifyMfa(db,env,'admin',otp);
  const token=random(32);
  await db.batch([db.prepare('DELETE FROM admin_sessions WHERE expires<?').bind(Date.now()),db.prepare('INSERT INTO admin_sessions(token_hash,expires) VALUES(?,?)').bind(await sha(token),Date.now()+3600000)]);
  await securityEvent(db,'admin','admin_login','success');
  return reply(200,{token,user:{id:'admin',role:'admin',name:'Administrator',approval:'approved'}});
 }
 const who=await portalIdentity(req,db);
 if(m==='GET'&&p==='/me')return reply(200,{user:userPublic(who)});
 if(m==='GET'&&p==='/security'){
  const row=await db.prepare('SELECT enabled,recovery_hashes FROM portal_mfa WHERE subject=?').bind(who.id).first();
  return reply(200,{mfaAvailable:mfaKeyAvailable(env),mfaEnabled:!!row?.enabled,recoveryCodesRemaining:row?.enabled?JSON.parse(row.recovery_hashes).length:0,emailVerified:false,emailVerificationAvailable:false});
 }
 if(m==='POST'&&p==='/mfa/setup'){
  await limit(db,'mfa-setup:'+who.id,4,60);const {password}=await body(req);await confirmAccountPassword(db,who,password);
  const old=await db.prepare('SELECT enabled FROM portal_mfa WHERE subject=?').bind(who.id).first();
  if(old?.enabled)throw new HttpError(409,'Two-factor authentication is already enabled.');
  const secret=base32(crypto.getRandomValues(new Uint8Array(20))),encrypted=await protectSecret(env,who.id,secret);
  const result=await db.prepare("INSERT INTO portal_mfa(subject,encrypted_secret,enabled,pending_expires,last_step,recovery_hashes) VALUES(?,?,0,?,-1,'[]') ON CONFLICT(subject) DO UPDATE SET encrypted_secret=excluded.encrypted_secret,pending_expires=excluded.pending_expires,last_step=-1 WHERE portal_mfa.enabled=0").bind(who.id,encrypted,Date.now()+600000).run();
  if(!changes(result))throw new HttpError(409,'Authenticator already enabled.');
  return reply(200,{secret,issuer:'MediNest',account:who.role==='admin'?'Administrator':who.name});
 }
 if(m==='POST'&&p==='/mfa/confirm'){
  await limit(db,'mfa-confirm:'+who.id,10);const {otp}=await body(req);
  if(typeof otp!=='string'||!/^\d{6}$/.test(otp))throw new HttpError(400,'Enter the six-digit authenticator code.');
  const row=await db.prepare('SELECT * FROM portal_mfa WHERE subject=? AND enabled=0 AND pending_expires>?').bind(who.id,Date.now()).first();
  if(!row)throw new HttpError(409,'Setup expired. Start again.');
  const step=await matchingStep(await revealSecret(env,who.id,row.encrypted_secret),otp);
  if(step===null){await securityEvent(db,who.id,'mfa_enrollment','denied');throw new HttpError(400,'Incorrect authenticator code. Try again.')}
  const rawCodes=Array.from({length:8},()=>random(12).toUpperCase()),hashes=await Promise.all(rawCodes.map(sha));
  const result=await db.prepare('UPDATE portal_mfa SET enabled=1,last_step=?,pending_expires=0,recovery_hashes=? WHERE subject=? AND enabled=0 AND encrypted_secret=? AND pending_expires>?').bind(step,JSON.stringify(hashes),who.id,row.encrypted_secret,Date.now()).run();
  if(!changes(result))throw new HttpError(409,'Setup expired or changed.');
  await revokeOtherSessions(db,who);await securityEvent(db,who.id,'mfa_enabled','success');
  return reply(200,{enabled:true,recoveryCodes:rawCodes.map(c=>c.match(/.{4}/g).join('-'))});
 }
 if(m==='POST'&&p==='/mfa/disable'){
  await limit(db,'mfa-disable:'+who.id,5,60);const {password,otp}=await body(req);await confirmAccountPassword(db,who,password);
  const row=await db.prepare('SELECT enabled FROM portal_mfa WHERE subject=?').bind(who.id).first();
  if(!row?.enabled)throw new HttpError(409,'Two-factor authentication is not enabled.');
  await verifyMfa(db,env,who.id,otp);
  await db.prepare('DELETE FROM portal_mfa WHERE subject=?').bind(who.id).run();await revokeOtherSessions(db,who);await securityEvent(db,who.id,'mfa_disabled','success');
  return reply(200,{enabled:false});
 }
 if(m==='GET'&&p==='/security-traffic'){
  portalRole(who,'admin');const minute=Math.floor(Date.now()/60000)-59;
  const rows=(await db.prepare("SELECT bucket,COALESCE(SUM(count),0) AS hits,COALESCE(MAX(count),0) AS peak FROM api_rate WHERE minute>=? AND bucket IN ('portal:register:global','portal:login:global','portal:admin-login:global') GROUP BY bucket").bind(minute).all()).results||[];
  const network=(await db.prepare("SELECT COUNT(DISTINCT bucket) AS networks,COALESCE(MAX(count),0) AS peak FROM api_rate WHERE minute>=? AND bucket LIKE 'portal:register:ip:%' AND bucket NOT LIKE '%:day'").bind(minute).first());
  const today=await db.prepare("SELECT count FROM api_rate WHERE bucket='portal:register:global:day' AND minute=?").bind(Math.floor(Date.now()/86400000)*1440).first();
  const rateEvents=await db.prepare("SELECT count(*) AS total FROM portal_security_events WHERE created_at>? AND event LIKE '%_rate_limit'").bind(Date.now()-3600000).first();
  return reply(200,{windowMinutes:60,registrationsToday:today?.count||0,registrationDailyLimit:100,registrationNetworkDailyLimit:10,registrations:rows.find(r=>r.bucket==='portal:register:global')?.hits||0,logins:rows.find(r=>r.bucket==='portal:login:global')?.hits||0,adminLogins:rows.find(r=>r.bucket==='portal:admin-login:global')?.hits||0,registrationNetworks:network?.networks||0,registrationPeakPerNetworkMinute:network?.peak||0,rateLimitEvents:rateEvents?.total||0});
 }
 if(m==='GET'&&p==='/audit'){
  portalRole(who,'admin');
  const rows=(await db.prepare('SELECT id,actor_id AS actorId,event,outcome,created_at AS createdAt FROM portal_security_events WHERE created_at>? ORDER BY id DESC LIMIT 100').bind(Date.now()-30*86400000).all()).results||[];
  return reply(200,{events:rows});
 }

 if(m==='POST'&&p==='/logout'){
  await db.prepare(who.role==='admin'?'DELETE FROM admin_sessions WHERE token_hash=?':'DELETE FROM portal_sessions WHERE token_hash=?').bind(who.digest).run();
  return reply(200,{authenticated:false});
 }
 if(m==='GET'&&p==='/profile-photo'){
  const target=u.searchParams.get('userId')||who.id;
  if(!/^[a-f0-9]{32}$/.test(target))throw new HttpError(404,'Profile not found.');
  if(target!==who.id&&who.role!=='admin'){
   portalActive(who);
   const allowed=await db.prepare("SELECT 1 AS ok FROM portal_users WHERE id=? AND role='doctor' AND approval='approved' AND ?='patient' UNION ALL SELECT 1 AS ok FROM portal_requests WHERE (patient_id=? AND doctor_id=?) OR (patient_id=? AND doctor_id=?) LIMIT 1").bind(target,who.role,who.id,target,target,who.id).first();
   if(!allowed)throw new HttpError(404,'Profile not found.');
  }
  const row=await db.prepare('SELECT photo FROM portal_avatars WHERE user_id=?').bind(target).first();
  return reply(200,{photo:row?.photo||''});
 }
 if(m==='POST'&&p==='/profile-photo'){
  if(who.role==='admin')throw new HttpError(403,'Administrator cannot use this route.');
  await limit(db,'portal-avatar:'+who.id,6);
  const {photo}=await body(req,25000),value=checkedPhoto(photo,'profile');
  if(value)await db.prepare('INSERT INTO portal_avatars(user_id,photo,updated_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET photo=excluded.photo,updated_at=excluded.updated_at').bind(who.id,value,new Date().toISOString()).run();
  else await db.prepare('DELETE FROM portal_avatars WHERE user_id=?').bind(who.id).run();
  return reply(200,{photo:value});
 }
 if(m==='POST'&&p==='/delete-account'){
  if(who.role==='admin')throw new HttpError(403,'Administrator cannot use this route.');
  const data=await body(req);
  if(!validPassword(data.password))throw new HttpError(400,'Confirm your password.');
  await limit(db,'portal-delete:'+who.id,3);
  const acct=await db.prepare('SELECT salt,verifier FROM portal_users WHERE id=?').bind(who.id).first();
  if(!acct||!equals(await portalVerifier(data.password,acct.salt),acct.verifier))throw new HttpError(401,'Incorrect password.');
  await verifyMfa(db,env,who.id,data.otp);
  const related=await db.prepare('SELECT id FROM portal_requests WHERE patient_id=? OR doctor_id=? LIMIT 1').bind(who.id,who.id).first();
  if(related)throw new HttpError(409,'This account has appointment history. Contact the administrator.');
  await db.batch([db.prepare('DELETE FROM portal_mfa WHERE subject=?').bind(who.id),db.prepare('DELETE FROM portal_avatars WHERE user_id=?').bind(who.id),db.prepare('DELETE FROM portal_sessions WHERE user_id=?').bind(who.id),db.prepare('DELETE FROM portal_users WHERE id=?').bind(who.id)]);
  return reply(200,{deleted:true});
 }
 if(m==='GET'&&p==='/accounts'){
  portalRole(who,'admin');
  const offset=Math.max(0,Math.min(10000,Number(u.searchParams.get('offset'))||0));
  const rows=(await db.prepare("SELECT u.id,u.role,u.name,u.email,u.specialty,u.approval,u.created_at,COALESCE(a.photo,'') AS photo FROM portal_users u LEFT JOIN portal_avatars a ON a.user_id=u.id ORDER BY u.created_at DESC,u.id LIMIT 100 OFFSET ?").bind(Math.floor(offset)).all()).results||[];
  return reply(200,{accounts:rows});
 }
 if(m==='POST'&&p==='/approve'){
  portalRole(who,'admin');await limit(db,'portal-admin-write',60);
  const {id,approval}=await body(req);
  if(typeof id!=='string'||!['approved','rejected'].includes(approval))throw new HttpError(400,'Invalid approval.');
  const a=await db.prepare("UPDATE portal_users SET approval=? WHERE id=? AND role='doctor'").bind(approval,id).run();
  if(!changes(a))throw new HttpError(404,'Doctor not found.');
  await securityEvent(db,who.id,'doctor_approval_'+approval,'success');return reply(200,{approval});
 }
 portalActive(who);
 if(m==='GET'&&p==='/doctors'){
  portalRole(who,'patient');
  const rows=(await db.prepare("SELECT u.id,u.name,u.specialty,COALESCE(a.photo,'') AS photo FROM portal_users u LEFT JOIN portal_avatars a ON a.user_id=u.id WHERE u.role='doctor' AND u.approval='approved' ORDER BY u.name LIMIT 100").all()).results||[];
  return reply(200,{doctors:rows});
 }
 if(m==='GET'&&p==='/slots'){
  portalRole(who,'patient');
  const doctorId=u.searchParams.get('doctorId'),date=u.searchParams.get('date');
  const d=await db.prepare("SELECT id FROM portal_users WHERE id=? AND role='doctor' AND approval='approved'").bind(doctorId||'').first();
  if(!d||!validDate(date))throw new HttpError(400,'Choose an approved doctor and valid date.');
  const rows=(await db.prepare("SELECT time FROM portal_requests WHERE doctor_id=? AND date=? AND status IN ('pending','accepted','completed')").bind(doctorId,date).all()).results||[];
  const reserved=new Set(rows.map(r=>r.time));return reply(200,{slots:portalSlots.filter(t=>!reserved.has(t))});
 }
 if(m==='GET'&&p==='/requests'){
  const offset=Math.max(0,Math.min(10000,Number(u.searchParams.get('offset'))||0));
  const condition=who.role==='admin'?'':who.role==='doctor'?' WHERE r.doctor_id=?':' WHERE r.patient_id=?';
  const args=who.role==='admin'?[Math.floor(offset)]:[who.id,Math.floor(offset)];
  const rows=(await db.prepare(requestSelect+condition+' ORDER BY r.created_at DESC,r.id LIMIT 100 OFFSET ?').bind(...args).all()).results||[];
  return reply(200,{requests:rows.map(requestRecord)});
 }
 if(m==='POST'&&p==='/requests'){
  portalRole(who,'patient');await limit(db,'portal-request:'+who.id,10);
  const {doctorId,date,time}=await body(req);
  if(typeof doctorId!=='string'||!validDate(date)||!portalSlots.includes(time))throw new HttpError(400,'Select a valid doctor, date and time.');
  const id='MN-'+random(12).toUpperCase(),createdAt=new Date().toISOString();
  const r=await db.prepare("INSERT OR IGNORE INTO portal_requests(id,patient_id,doctor_id,date,time,status,created_at) SELECT ?,?,id,?,?,'pending',? FROM portal_users WHERE id=? AND role='doctor' AND approval='approved'").bind(id,who.id,date,time,createdAt,doctorId).run();
  if(!changes(r))throw new HttpError(409,'The doctor or slot is unavailable.');
  return reply(201,{request:requestRecord(await requestFor(db,who,id))});
 }
 if(m==='POST'&&p==='/status'){
  await limit(db,'portal-status:'+who.id,30);
  const {id,status}=await body(req),r=await requestFor(db,who,id);
  const allowed={patient:['cancelled'],doctor:['accepted','rejected','completed'],admin:['accepted','rejected','completed','cancelled']};
  if(!allowed[who.role]?.includes(status))throw new HttpError(403,'You may not set this status.');
  const transitions={pending:['accepted','rejected','cancelled'],accepted:['completed','cancelled','rejected']};
  if(!transitions[r.status]?.includes(status))throw new HttpError(409,'This request status cannot be changed.');
  const result=await db.prepare('UPDATE portal_requests SET status=? WHERE id=? AND status=?').bind(status,id,r.status).run();
  if(!changes(result))throw new HttpError(409,'The request changed. Refresh and try again.');
  return reply(200,{request:requestRecord(await requestFor(db,who,id))});
 }
 if(m==='GET'&&p==='/messages'){
  const id=u.searchParams.get('id');await requestFor(db,who,id);
  const after=Math.max(0,Math.min(Number.MAX_SAFE_INTEGER,Math.floor(Number(u.searchParams.get('after'))||0)));
  const rows=(await db.prepare('SELECT m.id,m.sender_id AS senderId,m.text,m.photo,m.created_at AS createdAt,u.name AS senderName,u.role AS senderRole FROM portal_messages m JOIN portal_users u ON u.id=m.sender_id WHERE m.request_id=? AND m.id>? ORDER BY m.id LIMIT 50').bind(id,after).all()).results||[];
  return reply(200,{messages:rows});
 }
 if(m==='POST'&&p==='/messages'){
  if(who.role==='admin')throw new HttpError(403,'Administrator has read-only conversation access.');
  await limit(db,'portal-message:'+who.id,30);
  const data=await body(req,92000),{id}=data,r=await requestFor(db,who,id);
  const photo=checkedPhoto(data.photo??'','chat'),message=typeof data.text==='string'&&data.text.trim()===''?'':cleanText(data.text??'',1,1000);
  if(message===null||(!message&&!photo))throw new HttpError(400,'Enter a message or attach a photo.');
  if(['rejected','cancelled'].includes(r.status))throw new HttpError(409,'This conversation is closed.');
  if(photo)await limit(db,'portal-photo:'+who.id,12,60);
  // The cap and insert are one atomic statement so concurrent sends cannot overrun storage.
  const result=await db.prepare("INSERT INTO portal_messages(request_id,sender_id,text,created_at,photo) SELECT id,?,?,?,? FROM portal_requests WHERE id=? AND status NOT IN ('rejected','cancelled') AND (?='' OR (SELECT count(*) FROM portal_messages WHERE request_id=? AND photo<>'')<20)").bind(who.id,message||'',new Date().toISOString(),photo,id,photo,id).run();
  if(!changes(result))throw new HttpError(409,'Conversation closed or photo limit reached (20 per appointment).');
  return reply(201,{sent:true});
 }
 throw new HttpError(404,'Not found.');
}

export default {
 async fetch(req,env){
  const u=new URL(req.url),p=u.pathname,m=req.method,db=env.DB;
  try{
   if(p==='/setup'){if(!env.ADMIN_OWNER_EMAIL)return setupPage(403,'<p>The standalone administrator is managed through the Cloudflare dashboard and database console. No public password reset is enabled.</p>');return await setup(req,env);}
   if(p==='/')return setupPage(200,'<p>MediNest appointment API is running. This educational service accepts fictional test data only.</p><a class="button" href="https://asif7ahamad1.github.io/medinest-clinic/">Open MediNest</a>');
   if(!p.startsWith('/api/'))throw new HttpError(404,'Not found.');
   sameOrigin(req);
   if(m==='OPTIONS')return new Response(null,{status:204,headers:headers(req)});
   if(!db)throw new HttpError(503,'Database not configured.');
   if(p.startsWith('/api/portal/'))return await portal(req,env,u);
   if(m==='GET'&&p==='/api/health'){const cfg=await db.prepare('SELECT id FROM admin_config WHERE id=1').first();return json(req,200,{mode:'hosted',database:'connected',portalVersion:4,mfaAvailable:mfaKeyAvailable(env),adminConfigured:!!cfg})}
   if(m==='GET'&&p==='/api/doctors')return json(req,200,{doctors});
   if(m==='GET'&&p==='/api/slots'){
    const id=u.searchParams.get('doctorId'),date=u.searchParams.get('date');if(!doctors.some(d=>d.id===id)||!validDate(date))throw new HttpError(400,'Choose a valid doctor and date.');
    const rows=(await db.prepare("SELECT * FROM appointments WHERE doctor_id=? AND date=? AND status!='cancelled'").bind(id,date).all()).results||[];
    return json(req,200,{slots:availableTimes(id,date,rows.map(record))});
   }
   if(m==='POST'&&p==='/api/appointments'){
    if(env.LEGACY_BOOKING_ENABLED!=='true')throw new HttpError(403,'Sign in to the MediNest portal to request appointments.');
    await limit(db,'booking',35);
    const checked=validateBooking(await body(req));if(!checked.ok)throw new HttpError(400,checked.error);
    const a=checked.value,reference='MN-'+random(6).toUpperCase(),key=random(16).toUpperCase(),createdAt=new Date().toISOString();
    const r=await db.prepare('INSERT OR IGNORE INTO appointments(reference,secret_hash,doctor_id,date,time,alias,created_at) VALUES(?,?,?,?,?,?,?)').bind(reference,await sha(key),a.doctorId,a.date,a.time,a.alias,createdAt).run();
    if(!changes(r))throw new HttpError(409,'That slot was just booked. Choose another time.');
    return json(req,201,{...a,reference,key,status:'booked',createdAt});
   }
   if(m==='POST'&&p==='/api/appointments/lookup'){await limit(db,'lookup',120);return json(req,200,{appointment:record(await verifyBooking(db,await body(req)))})}
   if(m==='POST'&&p==='/api/appointments/cancel'){
    await limit(db,'cancel',60);const a=await verifyBooking(db,await body(req));
    if(a.status==='completed')throw new HttpError(409,'Completed appointments cannot be cancelled.');
    await db.prepare("UPDATE appointments SET status='cancelled' WHERE reference=? AND status='booked'").bind(a.reference).run();
    return json(req,200,{appointment:record(await db.prepare('SELECT * FROM appointments WHERE reference=?').bind(a.reference).first())});
   }
   if(m==='POST'&&p==='/api/admin/login'){
    await portalThrottle(req,db,'admin-login','administrator',6);const cfg=await db.prepare('SELECT salt,verifier FROM admin_config WHERE id=1').first();
    if(!cfg)throw new HttpError(503,'Hosted admin password has not been configured. Ask the project owner to set it privately.');
    const {password,otp}=await body(req);
    if(!validPassword(password)||!equals(await verifier(password,cfg.salt),cfg.verifier)){await securityEvent(db,'admin','admin_login','denied');throw new HttpError(401,'Incorrect administrator password.')}
    await verifyMfa(db,env,'admin',otp);
    const token=random(32),digest=await sha(token),expires=Date.now()+3600000;
    await db.batch([db.prepare('DELETE FROM admin_sessions WHERE expires<?').bind(Date.now()),db.prepare('INSERT INTO admin_sessions(token_hash,expires) VALUES(?,?)').bind(digest,expires)]);
    await securityEvent(db,'admin','admin_login','success');return json(req,200,{authenticated:true,token});
   }
   if(m==='GET'&&p==='/api/admin/appointments'){await admin(req,db);const result=await db.prepare('SELECT * FROM appointments ORDER BY date,time,created_at DESC LIMIT 1000').all();return json(req,200,{appointments:(result.results||[]).map(record)})}
   if(m==='POST'&&p==='/api/admin/status'){
    await admin(req,db);const {reference,status}=await body(req);
    if(typeof reference!=='string'||!['completed','cancelled'].includes(status))throw new HttpError(400,'Invalid status selection.');
    const result=await db.prepare("UPDATE appointments SET status=? WHERE reference=? AND status='booked'").bind(status,reference).run();if(!changes(result))throw new HttpError(409,'Appointment no longer active.');
    return json(req,200,{appointment:record(await db.prepare('SELECT * FROM appointments WHERE reference=?').bind(reference).first())});
   }
   if(m==='POST'&&p==='/api/admin/logout'){const token=await admin(req,db);await db.prepare('DELETE FROM admin_sessions WHERE token_hash=?').bind(token).run();return json(req,200,{authenticated:false})}
   throw new HttpError(404,'Not found.');
  }catch(err){
    if(!(err instanceof HttpError))console.error('MediNest backend request failed',err.message);
    if(p==='/setup')return setupPage(err.status||500,'<p>Unable to process setup. Please try again.</p>');
    return json(req,err.status||500,{error:err.status?err.message:'Backend error.'});
  }
 }
};
