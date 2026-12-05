import 'dotenv/config';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
const [action,argument,...flags]=process.argv.slice(2);
if(!process.env.DATABASE_URL||!process.env.BACKUP_KEY)throw new Error('DATABASE_URL et BACKUP_KEY sont obligatoires.');
const key=Buffer.from(process.env.BACKUP_KEY,'base64');if(key.length!==32)throw new Error('BACKUP_KEY doit contenir 32 octets encodés en base64.');
const url=new URL(process.env.DATABASE_URL);
const env={...process.env,PGHOST:url.hostname,PGPORT:url.port||'5432',PGUSER:decodeURIComponent(url.username),PGPASSWORD:decodeURIComponent(url.password),PGDATABASE:decodeURIComponent(url.pathname.slice(1)),PGSSLMODE:url.searchParams.get('sslmode')||'prefer'};
function run(command,args,input){const result=spawnSync(command,args,{env,input,maxBuffer:1024*1024*1024});if(result.error)throw result.error;if(result.status!==0)throw new Error(`${command} a échoué : ${result.stderr.toString()}`);return result.stdout;}
if(action==='backup'){
 const folder=resolve(process.env.BACKUP_DIR||'private-backups');const name=argument?resolve(argument):resolve(folder,`yirou-${new Date().toISOString().replaceAll(':','-')}.ytf`);
 if(name.startsWith(resolve('public')+'/'))throw new Error('Une sauvegarde ne doit jamais être stockée sous public/.');
 const plain=run('pg_dump',['--format=custom','--no-owner','--no-acl']);const iv=randomBytes(12);const cipher=createCipheriv('aes-256-gcm',key,iv);const encrypted=Buffer.concat([cipher.update(plain),cipher.final()]);
 await mkdir(dirname(name),{recursive:true,mode:0o700});await writeFile(name,Buffer.concat([Buffer.from('YTFB1'),iv,cipher.getAuthTag(),encrypted]),{mode:0o600,flag:'wx'});
 console.log(`Sauvegarde chiffrée créée : ${name}`);
}else if(action==='restore'){
 if(!argument||!flags.includes('--confirm-restore'))throw new Error('Restauration destructive : fournir le fichier et --confirm-restore, avec DATABASE_URL pointant sur une base isolée.');
 const file=await readFile(resolve(argument));if(file.subarray(0,5).toString()!=='YTFB1')throw new Error('Format de sauvegarde inconnu.');
 const decipher=createDecipheriv('aes-256-gcm',key,file.subarray(5,17));decipher.setAuthTag(file.subarray(17,33));const plain=Buffer.concat([decipher.update(file.subarray(33)),decipher.final()]);
 run('pg_restore',['--clean','--if-exists','--no-owner','--no-acl','--dbname',env.PGDATABASE],plain);console.log('Restauration terminée. Vérifiez les comptes, montants et droits avant réouverture.');
}else throw new Error('Usage : node scripts/backup.mjs backup [fichier] | restore fichier --confirm-restore');
