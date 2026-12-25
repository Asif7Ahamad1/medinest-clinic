// Read a password from stdin, produce a private reset SQL file rather than printing secrets.
import {randomBytes,pbkdf2Sync} from 'node:crypto';
import {writeFileSync} from 'node:fs';
let password='';
process.stdin.setEncoding('utf8');
for await(const chunk of process.stdin)password+=chunk;
password=password.replace(/\r?\n$/,'');
if(password.length<12||password.length>128||/[\x00-\x1f\x7f]/.test(password))throw Error('Choose a unique 12–128 character password without control characters.');
const salt=randomBytes(16).toString('hex'),verifier=pbkdf2Sync(password,salt,100000,32,'sha256').toString('hex');
const sql="INSERT INTO admin_config(id,salt,verifier) VALUES(1,'"+salt+"','"+verifier+"') ON CONFLICT(id) DO UPDATE SET salt=excluded.salt,verifier=excluded.verifier;\nDELETE FROM admin_sessions;\nDELETE FROM portal_mfa WHERE subject='admin';\n";
writeFileSync('admin-reset.dump.sql',sql,{mode:0o600,flag:'wx'});
console.log('Created private admin-reset.dump.sql. Apply it to your own D1 database and delete it afterward. Never commit it.');
