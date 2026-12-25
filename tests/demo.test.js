import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createDemoStore} from '../docs/demo-store.js';
import {nextDate} from '../docs/core.js';
function memory(){const map=new Map();return{getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)}}
const data={doctorId:'d1',date:nextDate(1),time:'09:00',alias:'Sample Person'};
test('browser demo books, persists, and prevents duplicate slots',()=>{
 const storage=memory(), store=createDemoStore(storage);
 const a=store.book(data);assert.match(a.reference,/^MN-[A-F0-9]+$/);
 assert.ok(a.key.length>=24);
 assert.throws(()=>store.book(data),/slot was just booked/);
 const reopened=createDemoStore(storage);
 assert.equal(reopened.lookup(a.reference,a.key).alias,'Sample Person');
 assert.throws(()=>reopened.lookup(a.reference,'wrong'),/not found/);
 assert.ok(!reopened.slots(data.doctorId,data.date).includes(data.time));
});
test('demo cancellation releases slot and admin view does not expose keys',()=>{
 const store=createDemoStore(memory()),a=store.book(data);
 assert.equal(store.list()[0].key,undefined);
 assert.throws(()=>store.cancel(a.reference,'wrong'),/not found/);
 assert.equal(store.cancel(a.reference,a.key).status,'cancelled');
 assert.ok(store.slots(data.doctorId,data.date).includes(data.time));
 const b=store.book(data);
 assert.equal(store.adminStatus(b.reference,'completed').status,'completed');
 assert.throws(()=>store.cancel(b.reference,b.key),/Completed/);
});
