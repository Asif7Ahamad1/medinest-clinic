import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile, mkdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createPortalLocal } from './portal-local.js';
import { doctors, availableTimes, validDate, validateBooking } from './docs/core.js';

const publicDirectory=fileURLToPath(new URL('./docs/',import.meta.url));
const hash=s=>createHash('sha256').update(s).digest('hex');
const safeEqual=(a,b)=>typeof a==='string'&&typeof b==='string'&&timingSafeEqual(Buffer.from(hash(a)),Buffer.from(hash(b)));
const makeKey=()=>randomBytes(16).toString('base64url');
const reference=()=> 'MN-'+randomBytes(6).toString('hex').toUpperCase();
const apiHeaders={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const publicHeaders={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"};
const staticFiles={'/':'index.html','/index.html':'index.html','/styles.css':'styles.css','/app.js':'app.js','/core.js':'core.js','/demo-store.js':'demo-store.js','/portal.js':'portal.js','/portal.css':'portal.css'};
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8'};
const plain=(res,status,data,extra={})=>{res.writeHead(status,{...apiHeaders,...extra});res.end(JSON.stringify(data));};
class HttpError extends Error{constructor(status,message){super(message);this.status=status}}
async function body(req,max=8192){
 if(!String(req.headers['content-type']||'').startsWith('application/json'))throw new HttpError(415,'JSON body required.');
 const chunks=[];let bytes=0;
 for await(const chunk of req){bytes+=chunk.length;if(bytes>max)throw new HttpError(413,'Request too large.');chunks.push(chunk)}
 try{const item=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!item||typeof item!=='object'||Array.isArray(item))throw Error();return item}catch{throw new HttpError(400,'Invalid JSON body.')}
}
const keyInput=input=>typeof input.reference==='string'&&input.reference.length<=40&&typeof input.key==='string'&&input.key.length<=60;
export function createClinicServer({database=':memory:',adminPassword='',trustedHttps=false}={}){
 const db=new DatabaseSync(database);
 db.exec(readFileSync(new URL('./db/schema.sql',import.meta.url),'utf8'));
 const handlePortal=createPortalLocal(db,adminPassword);
 const fromRow=r=>r?{reference:r.reference,doctorId:r.doctor_id,date:r.date,time:r.time,alias:r.alias,status:r.status,createdAt:r.created_at}:null;
 const find=db.prepare('SELECT * FROM appointments WHERE reference=?');
 const list=db.prepare('SELECT * FROM appointments ORDER BY date,time,created_at DESC');
 const slotQuery=db.prepare("SELECT * FROM appointments WHERE doctor_id=? AND date=? AND status!='cancelled'");
 const insert=db.prepare('INSERT INTO appointments(reference,secret_hash,doctor_id,date,time,alias,created_at) VALUES(?,?,?,?,?,?,?)');
 const change=db.prepare("UPDATE appointments SET status=? WHERE reference=? AND status='booked'");
 const sessions=new Map(), attempts=new Map();
 const cookieName='medinest_session';
 const cookie=(token,age=3600)=>cookieName+'='+token+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+age+(trustedHttps?'; Secure':'');
 const sessionToken=req=>String(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1)||'';
 function admin(req){
  const token=sessionToken(req),expires=sessions.get(token);
  if(!expires||expires<Date.now()){sessions.delete(token);throw new HttpError(401,'Sign in as administrator.')}
  return token;
 }
 function authorize(input){if(!keyInput(input))throw new HttpError(400,'Reference and access key are required.');const r=find.get(input.reference.trim().toUpperCase());if(!r||!safeEqual(hash(input.key.trim()),r.secret_hash))throw new HttpError(404,'Appointment not found or access key is incorrect.');return r}
 function sameOrigin(req){const origin=req.headers.origin;if(origin){let allowed;try{allowed=new URL(origin).host===req.headers.host}catch{}if(!allowed)throw new HttpError(403,'Cross-origin requests are not allowed.')}}
 const server=http.createServer(async(req,res)=>{
  try{
   const u=new URL(req.url,'http://localhost'),p=u.pathname,m=req.method;
   if(!p.startsWith('/api/')){
    if(m!=='GET'&&m!=='HEAD')throw new HttpError(405,'Method not allowed.');
    const file=staticFiles[p];if(!file)throw new HttpError(404,'Not found.');
    const bytes=await readFile(path.join(publicDirectory,file));res.writeHead(200,{...publicHeaders,'Content-Type':mime[path.extname(file)],'Content-Length':bytes.length});res.end(m==='HEAD'?undefined:bytes);return;
   }
   if(m==='POST')sameOrigin(req);
   if(p.startsWith('/api/portal/')||(p.startsWith('/api/admin/')&&(req.headers.authorization||db.prepare("SELECT enabled FROM portal_mfa WHERE subject='admin'").get()?.enabled)))return await handlePortal(req,res,u,body);
   if(m==='GET'&&p==='/api/health')return plain(res,200,{mode:'server',database:'connected',portalVersion:4,adminConfigured:!!adminPassword});
   if(m==='GET'&&p==='/api/doctors')return plain(res,200,{doctors});
   if(m==='GET'&&p==='/api/slots'){
    const doctorId=u.searchParams.get('doctorId'),date=u.searchParams.get('date');
    if(!doctors.some(d=>d.id===doctorId)||!validDate(date))throw new HttpError(400,'Choose a valid doctor and date.');
    return plain(res,200,{slots:availableTimes(doctorId,date,slotQuery.all(doctorId,date).map(fromRow))});
   }
   if(m==='POST'&&p==='/api/appointments'){
    const result=validateBooking(await body(req));if(!result.ok)throw new HttpError(400,result.error);
    const item=result.value,ref=reference(),key=makeKey();
    try{insert.run(ref,hash(key),item.doctorId,item.date,item.time,item.alias,new Date().toISOString());}
    catch(err){if(String(err.message).includes('UNIQUE constraint failed'))throw new HttpError(409,'That slot was booked. Choose another time.');throw err}
    return plain(res,201,{...fromRow(find.get(ref)),key});
   }
   if(m==='POST'&&p==='/api/appointments/lookup'){const r=authorize(await body(req));return plain(res,200,{appointment:fromRow(r)})}
   if(m==='POST'&&p==='/api/appointments/cancel'){const r=authorize(await body(req));if(r.status==='completed')throw new HttpError(409,'Completed appointments cannot be cancelled.');if(r.status==='booked')change.run('cancelled',r.reference);return plain(res,200,{appointment:fromRow(find.get(r.reference))})}
   if(m==='POST'&&p==='/api/admin/login'){
    if(!adminPassword)throw new HttpError(503,'Admin is disabled until ADMIN_PASSWORD is configured.');
    const input=await body(req),ip=req.socket.remoteAddress||'unknown',now=Date.now();
    for(const [k,v] of attempts)if(v.until<now)attempts.delete(k);
    for(const [k,v] of sessions)if(v<now)sessions.delete(k);
    const counter=attempts.get(ip)||{count:0,until:now+60000};
    if(counter.count>=6)throw new HttpError(429,'Too many attempts; try again in a minute.');
    if(!safeEqual(input.password,adminPassword)){counter.count++;attempts.set(ip,counter);throw new HttpError(401,'Incorrect administrator password.')}
    attempts.delete(ip);const token=makeKey();sessions.set(token,now+3600000);return plain(res,200,{authenticated:true},{'Set-Cookie':cookie(token)});
   }
   if(m==='GET'&&p==='/api/admin/appointments'){admin(req);return plain(res,200,{appointments:list.all().map(fromRow)})}
   if(m==='POST'&&p==='/api/admin/status'){admin(req);const {reference:ref,status}=await body(req);if(typeof ref!=='string'||!['completed','cancelled'].includes(status))throw new HttpError(400,'Invalid status selection.');if(!change.run(status,ref).changes)throw new HttpError(409,'Appointment no longer active.');return plain(res,200,{appointment:fromRow(find.get(ref))})}
   if(m==='POST'&&p==='/api/admin/logout'){sessions.delete(sessionToken(req));return plain(res,200,{authenticated:false},{'Set-Cookie':cookie('',0)})}
   throw new HttpError(404,'Not found.');
  }catch(err){if(!(err instanceof HttpError))console.error('Request failed:',err.message);if(!res.headersSent)plain(res,err.status||500,{error:err.status?err.message:'Unexpected server error.'});else res.end()}
 });
 server.requestTimeout=30000;server.headersTimeout=10000;
 return {server,db};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const database=process.env.DB_PATH||'./data/medinest.sqlite';
 await mkdir(path.dirname(database),{recursive:true});
 const adminPassword=process.env.ADMIN_PASSWORD||'';
 if(adminPassword&&adminPassword.length<12)throw new Error('ADMIN_PASSWORD must contain at least 12 characters.');
 const host=process.env.HOST||'127.0.0.1',port=Number(process.env.PORT||3000);
 const {server,db}=createClinicServer({database,adminPassword,trustedHttps:process.env.COOKIE_SECURE==='true'});
 server.listen(port,host,()=>{console.log(`MediNest running at http://${host}:${port}`);if(!adminPassword)console.log('Admin disabled: set ADMIN_PASSWORD in .env to enable.');});
 process.on('SIGINT',()=>server.close(()=>{db.close();process.exit(0)}));
}
