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
 const h={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin'};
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
async function body(req){
 if(!String(req.headers.get('content-type')||'').startsWith('application/json'))throw new HttpError(415,'JSON required.');
 const txt=await boundedText(req);try{const v=JSON.parse(txt);if(!v||typeof v!=='object'||Array.isArray(v))throw Error();return v}catch{throw new HttpError(400,'Invalid JSON.')}
}
async function limit(db,bucket,max){
 const minute=Math.floor(Date.now()/60000);
 const r=await db.prepare('INSERT INTO api_rate(bucket,minute,count) VALUES(?,?,1) ON CONFLICT(bucket,minute) DO UPDATE SET count=count+1 RETURNING count').bind(bucket,minute).first();
 if(Number(r?.count)>max)throw new HttpError(429,'Too many requests; try again in a minute.');
 // Opportunistically prune old counter rows; the current request remains bounded.
 if(Number(r?.count)===1)await db.prepare('DELETE FROM api_rate WHERE minute<?').bind(minute-60).run();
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
 if(req.method==='GET')return setupPage(200,'<p>Choose a new strong password for the hosted MediNest administrator. This is separate from your local .env password.</p><form action="/setup" method="post"><label for="password">New password (12–128 characters)</label><input id="password" name="password" type="password" minlength="12" maxlength="128" required autocomplete="new-password"><label for="confirm">Confirm password</label><input id="confirm" name="confirm" type="password" minlength="12" maxlength="128" required autocomplete="new-password"><button type="submit">Save administrator password</button></form>');
 if(req.method!=='POST'||req.headers.get('Origin')!==new URL(req.url).origin||!String(req.headers.get('Content-Type')||'').startsWith('application/x-www-form-urlencoded'))return setupPage(403,'<p>Open this page directly to change the password.</p>');
 const params=new URLSearchParams(await boundedText(req,4096)),password=params.get('password')||'';
 if(password.length<12||password.length>128||password!==params.get('confirm'))return setupPage(400,'<p>Passwords must match and contain 12–128 characters.</p><a class="button" href="/setup">Try again</a>');
 await limit(env.DB,'owner-setup',5);
 const salt=random(16),digest=await verifier(password,salt);
 await env.DB.batch([env.DB.prepare('INSERT INTO admin_config(id,salt,verifier) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET salt=excluded.salt, verifier=excluded.verifier').bind(salt,digest),env.DB.prepare('DELETE FROM admin_sessions')]);
 return setupPage(200,'<p>Administrator password saved privately. Existing sessions have been signed out.</p><a class="button" href="https://asif7ahamad1.github.io/medinest-clinic/#admin">Open MediNest admin</a>');
}

export default {
 async fetch(req,env){
  const u=new URL(req.url),p=u.pathname,m=req.method,db=env.DB;
  try{
   if(p==='/setup')return await setup(req,env);
   if(p==='/')return setupPage(200,'<p>MediNest appointment API is running. This educational service accepts fictional test data only.</p><a class="button" href="https://asif7ahamad1.github.io/medinest-clinic/">Open MediNest</a>');
   if(!p.startsWith('/api/'))throw new HttpError(404,'Not found.');
   sameOrigin(req);
   if(m==='OPTIONS')return new Response(null,{status:204,headers:headers(req)});
   if(!db)throw new HttpError(503,'Database not configured.');
   if(m==='GET'&&p==='/api/health'){const cfg=await db.prepare('SELECT id FROM admin_config WHERE id=1').first();return json(req,200,{mode:'hosted',database:'connected',adminConfigured:!!cfg})}
   if(m==='GET'&&p==='/api/doctors')return json(req,200,{doctors});
   if(m==='GET'&&p==='/api/slots'){
    const id=u.searchParams.get('doctorId'),date=u.searchParams.get('date');if(!doctors.some(d=>d.id===id)||!validDate(date))throw new HttpError(400,'Choose a valid doctor and date.');
    const rows=(await db.prepare("SELECT * FROM appointments WHERE doctor_id=? AND date=? AND status!='cancelled'").bind(id,date).all()).results||[];
    return json(req,200,{slots:availableTimes(id,date,rows.map(record))});
   }
   if(m==='POST'&&p==='/api/appointments'){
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
    await limit(db,'login',12);const cfg=await db.prepare('SELECT salt,verifier FROM admin_config WHERE id=1').first();
    if(!cfg)throw new HttpError(503,'Hosted admin password has not been configured. Ask the project owner to set it privately.');
    const {password}=await body(req);
    if(typeof password!=='string'||password.length>128||!equals(await verifier(password,cfg.salt),cfg.verifier))throw new HttpError(401,'Incorrect administrator password.');
    const token=random(32),digest=await sha(token),expires=Date.now()+3600000;
    await db.batch([db.prepare('DELETE FROM admin_sessions WHERE expires<?').bind(Date.now()),db.prepare('INSERT INTO admin_sessions(token_hash,expires) VALUES(?,?)').bind(digest,expires)]);
    return json(req,200,{authenticated:true,token});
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
