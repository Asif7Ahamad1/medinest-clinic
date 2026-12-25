import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createClinicServer} from '../server.js';
test('local portal uses same role API and serves login page',async()=>{
 const {server,db}=createClinicServer({adminPassword:'test-admin-password-2026'});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;
 const send=async(path,data,token)=>{const headers={};if(data)headers['Content-Type']='application/json';if(token)headers.Authorization='Bearer '+token;const r=await fetch(base+path,{method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined});return{status:r.status,data:await r.json()}};
 try{
  assert.match(await (await fetch(base)).text(),/Sign in to your workspace/);
  assert.equal((await fetch(base+'/portal.js')).status,200);
  let a=await send('/api/portal/register',{role:'doctor',email:'demo-doctor@example.invalid',name:'Demo doctor',specialty:'General Medicine',password:'demo-password-12345'});
  assert.equal(a.status,201);
  const d=await send('/api/portal/login',{role:'doctor',email:'demo-doctor@example.invalid',password:'demo-password-12345'});
  assert.equal(d.data.user.approval,'pending');
  const admin=await send('/api/portal/admin-login',{password:'test-admin-password-2026'});
  assert.ok(admin.data.token);
  assert.equal((await send('/api/portal/approve',{id:d.data.user.id,approval:'approved'},admin.data.token)).status,200);
  assert.equal((await send('/api/portal/requests',undefined,d.data.token)).status,200);
  assert.equal((await send('/api/admin/appointments',undefined,admin.data.token)).status,200);
 }finally{await new Promise(r=>server.close(r));db.close()}
});
