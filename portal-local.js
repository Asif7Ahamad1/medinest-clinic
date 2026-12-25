import {readFileSync} from 'node:fs';
import {randomBytes,pbkdf2Sync,timingSafeEqual} from 'node:crypto';
import worker from './hosted-api/worker.js';

export function createPortalLocal(db,adminPassword){
 db.exec('CREATE TABLE IF NOT EXISTS admin_config (id INTEGER PRIMARY KEY CHECK(id=1), salt TEXT NOT NULL, verifier TEXT NOT NULL); CREATE TABLE IF NOT EXISTS admin_sessions(token_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS api_rate(bucket TEXT NOT NULL, minute INTEGER NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(bucket,minute));');
 db.exec(readFileSync(new URL('./hosted-api/portal-schema.sql',import.meta.url),'utf8'));
 const photoMigration=readFileSync(new URL('./hosted-api/photo-schema.sql',import.meta.url),'utf8');
 if(db.prepare('PRAGMA table_info(portal_messages)').all().some(c=>c.name==='photo'))db.exec(photoMigration.replace(/ALTER TABLE portal_messages ADD COLUMN[^;]+;/,''));
 else db.exec(photoMigration);
 db.exec(readFileSync(new URL('./hosted-api/security-schema.sql',import.meta.url),'utf8'));
 const old=db.prepare('SELECT salt,verifier FROM admin_config WHERE id=1').get();
 if(adminPassword){
  const calc=salt=>pbkdf2Sync(adminPassword,salt,100000,32,'sha256').toString('hex');
  if(!old||!timingSafeEqual(Buffer.from(calc(old.salt)),Buffer.from(old.verifier))){
   const salt=randomBytes(16).toString('hex');
   db.prepare('INSERT INTO admin_config(id,salt,verifier) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET salt=excluded.salt, verifier=excluded.verifier').run(salt,calc(salt));
   db.exec('DELETE FROM admin_sessions');
  }
 }else if(old)db.exec('DELETE FROM admin_config; DELETE FROM admin_sessions;');
 const DB={
  prepare(sql){
   const prepared=db.prepare(sql);
   function binding(args){return {bind:(...a)=>binding(a),first:()=>prepared.get(...args)||null,all:()=>({results:prepared.all(...args)}),run:()=>({meta:{changes:Number(prepared.run(...args).changes)}})}}
   return binding([]);
  },
  batch(stmts){db.exec('BEGIN');try{const out=stmts.map(s=>s.run());db.exec('COMMIT');return out}catch(error){db.exec('ROLLBACK');throw error}}
 };
 return async (req,res,parsed,readBody)=>{
   const headers=new Headers();
   for(const name of ['origin','authorization','content-type'])if(req.headers[name])headers.set(name,String(req.headers[name]));
   // The local socket address is trusted, unlike a request-controlled forwarding header.
   headers.set('CF-Connecting-IP',req.socket.remoteAddress||'local');
   const content=req.method==='POST'?JSON.stringify(await readBody(req,parsed.pathname.endsWith('/messages')?92000:parsed.pathname.endsWith('/profile-photo')?25000:8192)):undefined;
   const url=new URL(parsed.pathname+parsed.search,'http://'+req.headers.host);
   const r=await worker.fetch(new Request(url,{method:req.method,headers,body:content}),{DB,MFA_ENCRYPTION_KEY:process.env.MFA_ENCRYPTION_KEY||''});
   res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));
 };
}
