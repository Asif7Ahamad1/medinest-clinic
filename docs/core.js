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
