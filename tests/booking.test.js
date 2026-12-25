import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createClinicServer } from '../server.js';
import { nextDate, validateBooking, availableTimes, doctors } from '../docs/core.js';

const date=nextDate(1), data={doctorId:'d1',date,time:'09:00',alias:'Demo Patient'};
let app,base;
before(async()=>{
  app=createClinicServer({database:':memory:',adminPassword:'test-only-fixture-2026'});
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  base='http://127.0.0.1:'+app.server.address().port;
});
after(async()=>{await new Promise(resolve=>app.server.close(resolve));app.db.close()});
const request=async(path,method='GET',body,headers={})=>{
  const r=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...headers},body:body?JSON.stringify(body):undefined});
  return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')};
};
test('catalog and calendar validation',async()=>{
  const result=await request('/api/doctors');
  assert.equal(result.status,200);assert.equal(result.data.doctors.length,doctors.length);
  assert.equal(validateBooking({...data,doctorId:'missing'}).ok,false);
  assert.equal(validateBooking({...data,date:nextDate(0)}).ok,false);
  assert.equal(validateBooking({...data,time:'25:00'}).ok,false);
  assert.equal(validateBooking(data).ok,true);
  assert.ok(availableTimes('d1',date,[]).includes('09:00'));
});
test('database prevents double booking under concurrent requests and cancellation releases slot',async()=>{
  const responses=await Promise.all([request('/api/appointments','POST',data),request('/api/appointments','POST',{...data,alias:'Other Demo'})]);
  assert.deepEqual(responses.map(x=>x.status).sort(),[201,409]);
  const booking=responses.find(x=>x.status===201).data;
  const slots=await request('/api/slots?doctorId=d1&date='+date);
  assert.ok(!slots.data.slots.includes('09:00'));
  assert.equal((await request('/api/appointments/lookup','POST',{reference:booking.reference,key:'wrong'})).status,404);
  const record=await request('/api/appointments/lookup','POST',{reference:booking.reference,key:booking.key});
  assert.equal(record.data.appointment.status,'booked');
  assert.equal((await request('/api/appointments/cancel','POST',{reference:booking.reference,key:'wrong'})).status,404);
  assert.equal((await request('/api/appointments/cancel','POST',{reference:booking.reference,key:booking.key})).status,200);
  assert.ok((await request('/api/slots?doctorId=d1&date='+date)).data.slots.includes('09:00'));
});
test('admin requires correct authentication and can complete a booking',async()=>{
  assert.equal((await request('/api/admin/appointments')).status,401);
  assert.equal((await request('/api/admin/login','POST',{password:'wrong'})).status,401);
  const login=await request('/api/admin/login','POST',{password:'test-only-fixture-2026'});
  assert.equal(login.status,200);assert.match(login.cookie,/HttpOnly/i);
  const cookie=login.cookie.split(';')[0],header={cookie};
  const booked=(await request('/api/appointments','POST',{...data,time:'10:00'})).data;
  const list=await request('/api/admin/appointments','GET',undefined,header);
  assert.ok(list.data.appointments.some(x=>x.reference===booked.reference));
  assert.ok(!JSON.stringify(list.data).includes('secret_hash'));
  const completed=await request('/api/admin/status','POST',{reference:booked.reference,status:'completed'},header);
  assert.equal(completed.status,200);
  assert.equal((await request('/api/appointments/lookup','POST',{reference:booked.reference,key:booked.key})).data.appointment.status,'completed');
  assert.equal((await request('/api/admin/logout','POST',{},header)).status,200);
  assert.equal((await request('/api/admin/appointments','GET',undefined,header)).status,401);
});
test('rejects malformed input and does not expose configuration',async()=>{
  assert.equal((await request('/api/appointments','POST',{...data,alias:''})).status,400);
  const res=await fetch(base+'/.env');assert.equal(res.status,404);
  assert.equal((await request('/api/appointments/cancel','POST',{reference:1,key:3})).status,400);
  const root=await fetch(base+'/');assert.equal(root.status,200);assert.match(await root.text(),/MediNest/);
});
