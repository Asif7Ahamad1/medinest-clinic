import {test,before,after,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../worker.js';
let raw,env;
const base='https://backend.example';
const origin='https://asif7ahamad1.github.io';
const owner='owner@example.invalid';
function mockD1(db){const prepare=sql=>{const st=db.prepare(sql);return make([]);function make(args){return{bind:(...a)=>make(a),first:async()=>st.get(...args)||null,all:async()=>({results:st.all(...args)}),run:async()=>({meta:{changes:Number(st.run(...args).changes)}})}}};return{prepare,batch:async stmts=>Promise.all(stmts.map(s=>s.run()))}}
before(()=>{raw=new DatabaseSync(':memory:');raw.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));raw.exec(readFileSync(new URL('../portal-schema.sql',import.meta.url),'utf8'));raw.exec(readFileSync(new URL('../setup-nonce-schema.sql',import.meta.url),'utf8'));raw.exec(readFileSync(new URL('../photo-schema.sql',import.meta.url),'utf8'));raw.exec(readFileSync(new URL('../security-schema.sql',import.meta.url),'utf8'));env={DB:mockD1(raw),MFA_ENCRYPTION_KEY:"01".repeat(32),ADMIN_OWNER_EMAIL:owner,LEGACY_BOOKING_ENABLED:"true"}});
beforeEach(()=>raw.exec('DELETE FROM api_rate'));
after(()=>raw.close());
const date=(()=>{let d=new Date();d.setDate(d.getDate()+1);return d.toISOString().slice(0,10)})();
const booking={doctorId:'d1',date,time:'09:00',alias:'Fictional Tester'};
async function api(path,body,token,other={}){const headers={Origin:origin,...other};if(body!==undefined)headers['Content-Type']='application/json';if(token)headers.Authorization='Bearer '+token;const res=await worker.fetch(new Request(base+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body)}),env);return{status:res.status,data:await res.json(),headers:res.headers}}
test('CORS and health, public API collision and key-protected lookup/cancel',async()=>{
 const pre=await worker.fetch(new Request(base+'/api/appointments',{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'POST'}}),env);assert.equal(pre.status,204);assert.equal(pre.headers.get('access-control-allow-origin'),origin);
 assert.equal((await api('/api/health')).data.mode,'hosted');
 assert.equal((await api('/api/appointments',booking,undefined,{Origin:'https://bad.example'})).status,403);
 const a=await api('/api/appointments',booking);assert.equal(a.status,201);assert.ok(a.data.key);
 assert.equal((await api('/api/appointments',booking)).status,409);
 assert.equal((await api('/api/appointments/lookup',{reference:a.data.reference,key:'wrong'})).status,404);
 assert.equal((await api('/api/appointments/lookup',{reference:a.data.reference,key:a.data.key})).data.appointment.status,'booked');
 assert.ok(!(await api('/api/slots?doctorId=d1&date='+date)).data.slots.includes('09:00'));
 assert.equal((await api('/api/appointments/cancel',{reference:a.data.reference,key:a.data.key})).status,200);
 assert.ok((await api('/api/slots?doctorId=d1&date='+date)).data.slots.includes('09:00'));
});
test('owner-only admin password setup, salted verifier, login and logout',async()=>{
 let p=await worker.fetch(new Request(base+'/setup'),env);assert.equal(p.status,200);assert.match(await p.text(),/Sign in/);
 const ownerHeaders={'oai-authenticated-user-id':'owner-id','oai-authenticated-user-email':owner};
 p=await worker.fetch(new Request(base+'/setup',{headers:ownerHeaders}),env);assert.equal(p.status,200);
 const csrf=(await p.text()).match(/name="csrf" value="([a-f0-9]{64})"/)?.[1];assert.ok(csrf,'owner setup must issue a single-use CSRF token');
 const form=new URLSearchParams({password:'fictional-test-secret-2026',confirm:'fictional-test-secret-2026',csrf});
 p=await worker.fetch(new Request(base+'/setup',{method:'POST',headers:{Origin:base,'oai-authenticated-user-id':'not-owner','oai-authenticated-user-email':'wrong@example.invalid'},body:form}),env);assert.equal(p.status,403);
 p=await worker.fetch(new Request(base+'/setup',{method:'POST',headers:{Origin:'https://evil.example',...ownerHeaders},body:form}),env);assert.equal(p.status,403);
 p=await worker.fetch(new Request(base+'/setup',{method:'POST',headers:{Origin:'null',...ownerHeaders},body:new URLSearchParams({password:'wrong-password-12345',confirm:'wrong-password-12345'})}),env);assert.equal(p.status,403);
 // The real owner browser sends Origin: null due to the page's strict no-referrer policy.
 p=await worker.fetch(new Request(base+'/setup',{method:'POST',headers:{Origin:'null',...ownerHeaders},body:form}),env);assert.equal(p.status,200);
 p=await worker.fetch(new Request(base+'/setup',{method:'POST',headers:{Origin:'null',...ownerHeaders},body:form}),env);assert.equal(p.status,403);
 assert.notEqual(raw.prepare('SELECT verifier FROM admin_config').get().verifier,'fictional-test-secret-2026');
 assert.equal((await api('/api/admin/appointments')).status,401);
 const login=await api('/api/admin/login',{password:'fictional-test-secret-2026'});assert.equal(login.status,200);assert.ok(login.data.token);
 const admin=await api('/api/admin/appointments',undefined,login.data.token);assert.equal(admin.status,200);assert.ok(!JSON.stringify(admin.data).includes('secret_hash'));
 assert.equal((await api('/api/admin/logout',{},login.data.token)).status,200);
 assert.equal((await api('/api/admin/appointments',undefined,login.data.token)).status,401);
});

test('portal authorizes roles and participant-only requests/chat with admin oversight', async()=>{
 const prefix='/api/portal';
 const register=(role,name,email)=>api(prefix+'/register',{role,name,email,password:'fake-password-12345',specialty:'General Medicine'});
 const login=async(role,email)=>(await api(prefix+'/login',{role,email,password:'fake-password-12345'})).data;
 assert.equal((await register('admin','Invalid Admin','invalid@example.invalid')).status,400);
 assert.equal((await register('patient','Patient One','patient1@example.invalid')).status,201);
 assert.equal((await register('patient','Patient Two','patient2@example.invalid')).status,201);
 assert.equal((await register('doctor','Doctor One','doctor1@example.invalid')).status,201);
 assert.equal((await register('doctor','Doctor Two','doctor2@example.invalid')).status,201);
 const pt=await login('patient','patient1@example.invalid'), pt2=await login('patient','patient2@example.invalid');
 const doc=await login('doctor','doctor1@example.invalid'), doc2=await login('doctor','doctor2@example.invalid');
 assert.ok(doc.token && pt.token); assert.equal(doc.user.approval,'pending');
 assert.equal((await api(prefix+'/doctors',undefined,pt.token)).data.doctors.length,0);
 assert.equal((await api(prefix+'/requests',undefined,doc.token)).status,403);
 const adm=(await api(prefix+'/admin-login',{password:'fictional-test-secret-2026'})).data.token;
 assert.ok(adm);
 for(const d of [doc,doc2])assert.equal((await api(prefix+'/approve',{id:d.user.id,approval:'approved'},adm)).status,200);
 assert.equal((await api(prefix+'/doctors',undefined,pt.token)).data.doctors.length,2);
 const request={doctorId:doc.user.id,date,time:'09:00'};
 assert.equal((await api(prefix+'/requests',request)).status,401);
 const book=await api(prefix+'/requests',request,pt.token);assert.equal(book.status,201);
 assert.equal((await api(prefix+'/requests',request,pt2.token)).status,409);
 const id=book.data.request.id;
 assert.equal((await api(prefix+'/requests',undefined,doc.token)).data.requests.length,1);
 assert.equal((await api(prefix+'/requests',undefined,doc2.token)).data.requests.length,0);
 assert.equal((await api(prefix+'/requests',undefined,pt2.token)).data.requests.length,0);
 assert.equal((await api(prefix+'/messages?id='+id,undefined,doc2.token)).status,404);
 assert.equal((await api(prefix+'/messages',{id,text:'Unauthorized'},pt2.token)).status,404);
 assert.equal((await api(prefix+'/messages',{id,text:'Hello doctor (fictional test)'},pt.token)).status,201);
 assert.equal((await api(prefix+'/messages',{id,text:'Hello patient (fictional test)'},doc.token)).status,201);
 assert.equal((await api(prefix+'/messages?id='+id,undefined,adm)).data.messages.length,2);
 assert.equal((await api(prefix+'/status',{id,status:'accepted'},pt.token)).status,403);
 assert.equal((await api(prefix+'/status',{id,status:'accepted'},doc.token)).status,200);
 assert.equal((await api(prefix+'/status',{id,status:'completed'},doc2.token)).status,404);
 assert.equal((await api(prefix+'/requests',undefined,adm)).data.requests.length,1);
 assert.equal((await api(prefix+'/status',{id,status:'completed'},doc.token)).status,200);
 assert.equal((await api(prefix+'/logout',{},pt.token)).status,200);
 assert.equal((await api(prefix+'/requests',undefined,pt.token)).status,401);
});

test('login attempts are throttled and client cannot self-promote',async()=>{
 const route='/api/portal';
 const email='brute@example.invalid';
 for(let attempt=0;attempt<6;attempt++){
  const bad=await api(route+'/login',{role:'patient',email,password:'incorrect-secret-123'});
  assert.equal(bad.status,401);
 }
 assert.equal((await api(route+'/login',{role:'patient',email,password:'incorrect-secret-123'})).status,429);
 assert.equal((await api(route+'/register',{role:'patient',email:'hacker@example.invalid',name:'Fake Admin',password:'fake-password-12345',approval:'approved',isAdmin:true})).status,201);
 const fake=(await api(route+'/login',{role:'patient',email:'hacker@example.invalid',password:'fake-password-12345'})).data;
 assert.equal(fake.user.role,'patient');assert.equal((await api(route+'/accounts',undefined,fake.token)).status,403);
 assert.equal((await api(route+'/approve',{id:fake.user.id,approval:'approved'},fake.token)).status,403);
 assert.equal((await api(route+'/requests',undefined,'a'.repeat(64))).status,401);
});

test('public legacy booking is disabled and unused demo account can be removed',async()=>{
 delete env.LEGACY_BOOKING_ENABLED;
 assert.equal((await api('/api/appointments',booking)).status,403);
 const email='delete-test@example.invalid',password='fictional-password-1234';
 assert.equal((await api('/api/portal/register',{role:'patient',name:'QA demo',email,password})).status,201);
 const login=(await api('/api/portal/login',{role:'patient',email,password})).data;
 assert.equal((await api('/api/portal/delete-account',{password},login.token)).status,200);
 assert.equal((await api('/api/portal/me',undefined,login.token)).status,401);
});

test('standalone Cloudflare workers do not trust replayed Sites identity headers',async()=>{
 const p=await worker.fetch(new Request(base+'/setup',{headers:{'oai-authenticated-user-id':'owner-id','oai-authenticated-user-email':owner}}),{DB:env.DB});
 assert.equal(p.status,403);
 assert.match(await p.text(),/Cloudflare dashboard/);
});

test('compact photos are role-scoped, validated, and chat supports simultaneous image messages',async()=>{
 const prefix='/api/portal',password='photo-test-password-2026',photo='/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAIAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDnaKKK7T5M/9k=';
 const register=(role,email)=>api(prefix+'/register',{role,email,name:'Photo QA '+role,password,specialty:'General Medicine'});
 for(const [role,email] of [['patient','picture-p@example.invalid'],['patient','picture-other@example.invalid'],['doctor','picture-d@example.invalid']])assert.equal((await register(role,email)).status,201);
 const login=async(role,email)=>(await api(prefix+'/login',{role,email,password})).data;
 const patient=await login('patient','picture-p@example.invalid'),other=await login('patient','picture-other@example.invalid'),doctor=await login('doctor','picture-d@example.invalid');
 const adm=(await api(prefix+'/admin-login',{password:'fictional-test-secret-2026'})).data.token;
 assert.ok(adm);
 assert.equal((await api(prefix+'/profile-photo',{photo:'PHN2Zz4='},patient.token)).status,400);
 // User-uploaded JPEG metadata must be removed at the backend, even if a client bypasses canvas.
 const original=Buffer.from(photo,'base64'),tag=Buffer.from('Exif\0\0private-metadata'),header=Buffer.from([255,225,0,tag.length+2]);
 const withExif=Buffer.concat([original.subarray(0,2),header,tag,original.subarray(2)]).toString('base64');
 const sanitized=await api(prefix+'/profile-photo',{photo:withExif},patient.token);
 assert.equal(sanitized.status,200);assert.equal(sanitized.data.photo,photo);

 assert.equal((await api(prefix+'/profile-photo',{photo},patient.token)).status,200);
 assert.equal((await api(prefix+'/profile-photo',undefined,patient.token)).data.photo,photo);
 assert.equal((await api(prefix+'/profile-photo?userId='+patient.user.id,undefined,other.token)).status,404);
 assert.equal((await api(prefix+'/profile-photo',{photo},doctor.token)).status,200);
 assert.equal((await api(prefix+'/doctors',undefined,patient.token)).data.doctors.some(d=>d.id===doctor.user.id),false);
 assert.equal((await api(prefix+'/approve',{id:doctor.user.id,approval:'approved'},adm)).status,200);
 assert.equal((await api(prefix+'/doctors',undefined,patient.token)).data.doctors.find(d=>d.id===doctor.user.id).photo,photo);
 const booking=(await api(prefix+'/requests',{doctorId:doctor.user.id,date,time:'10:00'},patient.token)).data.request;
 assert.ok(booking);
 const id=booking.id;
 assert.equal((await api(prefix+'/profile-photo?userId='+patient.user.id,undefined,doctor.token)).data.photo,photo);
 assert.equal((await api(prefix+'/messages',{id,text:'',photo:'PHN2Zz4='},patient.token)).status,400);
 const results=await Promise.all([api(prefix+'/messages',{id,text:'',photo},patient.token),api(prefix+'/messages',{id,text:'Reply',photo},doctor.token)]);
 assert.deepEqual(results.map(x=>x.status),[201,201]);
 assert.equal((await api(prefix+'/messages?id='+id,undefined,other.token)).status,404);
 const messages=(await api(prefix+'/messages?id='+id,undefined,adm)).data.messages;
 assert.equal(messages.length,2);assert.equal(messages[0].photo,photo);assert.equal(messages[1].photo,photo);
 assert.equal((await api(prefix+'/profile-photo',{photo:''},patient.token)).status,200);
 assert.equal((await api(prefix+'/profile-photo',undefined,patient.token)).data.photo,'');
});

test('MFA enrollment, encrypted secret, replay rejection, recovery and admin-only audit',async()=>{
 const {createHmac}=await import('node:crypto');
 const prefix='/api/portal',email='mfa-qa@example.invalid',password='mfa-test-password-2026';
 const otp=(secret,offset=0)=>{
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bits='';
  for(const c of secret)bits+=alphabet.indexOf(c).toString(2).padStart(5,'0');
  const key=Buffer.from(bits.match(/.{8}/g).map(b=>parseInt(b,2)));
  const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)+offset));
  const h=createHmac('sha1',key).update(counter).digest(),i=h.at(-1)&15;
  return String((h.readUInt32BE(i)&0x7fffffff)%1000000).padStart(6,'0');
 };
 assert.equal((await api(prefix+'/register',{role:'patient',email,name:'MFA QA',password})).status,201);
 const login=async(code)=>api(prefix+'/login',{role:'patient',email,password,otp:code});
 const a=(await login('')).data;assert.ok(a.token);
 assert.equal((await api(prefix+'/audit',undefined,a.token)).status,403);assert.equal((await api(prefix+'/security-traffic',undefined,a.token)).status,403);
 assert.equal((await api(prefix+'/mfa/setup',{password:'wrong-password-1234'},a.token)).status,401);
 const setup=await api(prefix+'/mfa/setup',{password},a.token);assert.equal(setup.status,200);assert.match(setup.data.secret,/^[A-Z2-7]+$/);
 const secret=setup.data.secret;
 assert.equal((await api(prefix+'/mfa/confirm',{otp:'invalid'},a.token)).status,400);
 const finish=await api(prefix+'/mfa/confirm',{otp:otp(secret)},a.token);assert.equal(finish.status,200);assert.equal(finish.data.recoveryCodes.length,8);
 const record=raw.prepare('SELECT * FROM portal_mfa WHERE subject=?').get(a.user.id);
 assert.ok(record.encrypted_secret&&!record.encrypted_secret.includes(secret));
 assert.ok(!record.recovery_hashes.includes(finish.data.recoveryCodes[0]));
 assert.equal((await login('')).status,428);
 const next=otp(secret,1);assert.equal((await login(next)).status,200);
 assert.equal((await login(next)).status,401);
 const recovered=await login(finish.data.recoveryCodes[0]);assert.equal(recovered.status,200);
 assert.equal((await login(finish.data.recoveryCodes[0])).status,401);
 raw.exec('DELETE FROM api_rate');
 const admin=(await api(prefix+'/admin-login',{password:'fictional-test-secret-2026'})).data;
 const audit=await api(prefix+'/audit',undefined,admin.token);assert.equal(audit.status,200);const traffic=await api(prefix+'/security-traffic',undefined,admin.token);assert.equal(traffic.status,200);assert.equal(traffic.data.windowMinutes,60);
 assert.ok(audit.data.events.some(x=>x.event==='mfa_enabled'));assert.ok(!JSON.stringify(audit.data).includes(secret));
 const adminSetup=await api(prefix+'/mfa/setup',{password:'fictional-test-secret-2026'},admin.token);assert.equal(adminSetup.status,200);
 const adminFinish=await api(prefix+'/mfa/confirm',{otp:otp(adminSetup.data.secret)},admin.token);assert.equal(adminFinish.status,200);
 assert.equal((await api('/api/admin/login',{password:'fictional-test-secret-2026'})).status,428);
 assert.equal((await api(prefix+'/admin-login',{password:'fictional-test-secret-2026',otp:adminFinish.data.recoveryCodes[0]})).status,200);
});

test('daily IP and website registration limits reject bursts but permit other networks',async()=>{
 const {createHash}=await import('node:crypto');
 raw.exec('DELETE FROM api_rate'); // independent fixture for day-long counters
 const day=Math.floor(Date.now()/86400000)*1440,ip='198.51.100.12',digest=createHash('sha256').update(ip).digest('hex');
 const route='/api/portal/register',password='daily-test-password-2026';
 raw.prepare('INSERT INTO api_rate(bucket,minute,count) VALUES(?,?,?)').run('portal:register:ip:'+digest+':day',day,10);
 const reg=(email,ip)=>api(route,{role:'patient',name:'Daily limit QA',email,password},undefined,{'CF-Connecting-IP':ip});
 assert.equal((await reg('daily-block@example.invalid',ip)).status,429);
 assert.equal((await reg('daily-allow@example.invalid','198.51.100.13')).status,201);
 raw.prepare('INSERT INTO api_rate(bucket,minute,count) VALUES(?,?,?) ON CONFLICT(bucket,minute) DO UPDATE SET count=excluded.count').run('portal:register:global:day',day,100);
 assert.equal((await reg('daily-global-block@example.invalid','198.51.100.14')).status,429);
});
