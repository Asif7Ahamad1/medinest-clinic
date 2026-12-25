import { validateBooking, availableTimes } from './core.js';
export const STORAGE_KEY='medinest-clinic-demo-v1';
const randomHex=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
const publicRecord=({key,...record})=>record;
export function createDemoStore(storage){
 let memory=[], persistent=!!storage;
 try{if(persistent){const probe=STORAGE_KEY+'-probe';storage.setItem(probe,'1');storage.removeItem?.(probe)}}catch{persistent=false}
 function read(){if(!persistent)return [...memory];try{const parsed=JSON.parse(storage.getItem(STORAGE_KEY)||'[]');return Array.isArray(parsed)?parsed:[]}catch{return []}}
 function write(items){memory=items;if(persistent)try{storage.setItem(STORAGE_KEY,JSON.stringify(items))}catch{persistent=false}}
 function verify(reference,key){const all=read(),r=all.find(a=>a.reference===reference.trim().toUpperCase()&&a.key===key.trim());if(!r)throw new Error('Appointment not found or access key is incorrect.');return {all,r}}
 return {
  get persistent(){return persistent},
  slots:(id,date)=>availableTimes(id,date,read()),
  list:()=>read().map(publicRecord),
  book(data){
   const result=validateBooking(data);if(!result.ok)throw new Error(result.error);
   const all=read(),v=result.value;if(!availableTimes(v.doctorId,v.date,all).includes(v.time))throw new Error('This slot was just booked. Select another.');
   const r={...v,reference:'MN-'+randomHex(6),key:randomHex(16),status:'booked',createdAt:new Date().toISOString()};
   all.push(r);write(all);return {...r};
  },
  lookup(reference,key){return publicRecord(verify(reference,key).r)},
  cancel(reference,key){const {all,r}=verify(reference,key);if(r.status==='completed')throw new Error('Completed appointments cannot be cancelled.');r.status='cancelled';write(all);return publicRecord(r)},
  adminStatus(reference,status){if(!['completed','cancelled'].includes(status))throw new Error('Invalid status.');const all=read(),r=all.find(a=>a.reference===reference);if(!r||r.status!=='booked')throw new Error('Appointment no longer active.');r.status=status;write(all);return publicRecord(r)}
 };
}
