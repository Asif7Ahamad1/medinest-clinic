import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../worker.js';
let raw,env;
const base='https://backend.example';
const origin='https://asif7ahamad1.github.io';
const owner='owner@example.invalid';
function mockD1(db){const prepare=sql=>{const st=db.prepare(sql);return make([]);function make(args){return{bind:(...a)=>make(a),first:async()=>st.get(...args)||null,all:async()=>({results:st.all(...args)}),run:async()=>({meta:{changes:Number(st.run(...args).changes)}})}}};return{prepare,batch:async stmts=>Promise.all(stmts.map(s=>s.run()))}}
before(()=>{raw=new DatabaseSync(':memory:');raw.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));env={DB:mockD1(raw),ADMIN_OWNER_EMAIL:owner}});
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
 const form=new URLSearchParams({password:'fictional-test-secret-2026',confirm:'fictional-test-secret-2026'});
 p=await worker.fetch(new Request(base+'/setup',{method:'POST',headers:{Origin:base,'oai-authenticated-user-id':'not-owner','oai-authenticated-user-email':'wrong@example.invalid'},body:form}),env);assert.equal(p.status,403);
 p=await worker.fetch(new Request(base+'/setup',{method:'POST',headers:{Origin:base,'oai-authenticated-user-id':'owner-id','oai-authenticated-user-email':owner},body:form}),env);assert.equal(p.status,200);
 assert.notEqual(raw.prepare('SELECT verifier FROM admin_config').get().verifier,'fictional-test-secret-2026');
 assert.equal((await api('/api/admin/appointments')).status,401);
 const login=await api('/api/admin/login',{password:'fictional-test-secret-2026'});assert.equal(login.status,200);assert.ok(login.data.token);
 const admin=await api('/api/admin/appointments',undefined,login.data.token);assert.equal(admin.status,200);assert.ok(!JSON.stringify(admin.data).includes('secret_hash'));
 assert.equal((await api('/api/admin/logout',{},login.data.token)).status,200);
 assert.equal((await api('/api/admin/appointments',undefined,login.data.token)).status,401);
});
