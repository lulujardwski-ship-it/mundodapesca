import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,readFileSync,readdirSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer} from 'node:http';
import {serveRequest} from '../src/worker.mjs';
export const root=fileURLToPath(new URL('../',import.meta.url));
export const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.woff':'font/woff','.txt':'text/plain; charset=utf-8'};
export function databasePath(){const dir=resolve(process.env.DATA_DIR||resolve(root,'.dados'));mkdirSync(dir,{recursive:true});return resolve(dir,'loja.sqlite');}
export function openDB(filename){
 const db=new DatabaseSync(filename);db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS local_migrations(name TEXT PRIMARY KEY NOT NULL);');
 for(const name of readdirSync(resolve(root,'drizzle')).filter(n=>n.endsWith('.sql')).sort()){
  if(db.prepare('SELECT 1 FROM local_migrations WHERE name=?').get(name))continue;
  db.exec('BEGIN IMMEDIATE');try{db.exec(readFileSync(resolve(root,'drizzle',name),'utf8'));db.prepare('INSERT INTO local_migrations VALUES(?)').run(name);db.exec('COMMIT');}
  catch(e){db.exec('ROLLBACK');throw e;}
 }
 function prepare(query,args=[]){const s=db.prepare(query);return {bind:(...v)=>prepare(query,v),first:()=>s.get(...args)||null,all:()=>({results:s.all(...args)}),run:()=>({meta:{changes:Number(s.run(...args).changes)}})};}
 return {prepare,batch(statements){db.exec('BEGIN IMMEDIATE');try{const result=statements.map(s=>s.run());db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}},close:()=>db.close()};
}
export async function assets(path,method){
 const pub=resolve(root,'public'),file=resolve(pub,'.'+path);if(!file.startsWith(pub+sep))return new Response(null,{status:404});
 try{const contents=await readFile(file);return new Response(method==='HEAD'?null:contents,{headers:{'Content-Type':mime[extname(path)]||'application/octet-stream'}});}
 catch{return new Response('Página não encontrada.',{status:404});}
}
export function appServer(env){
 return createServer(async(incoming,out)=>{
  try{
   const url=new URL(incoming.url,env.PUBLIC_ORIGIN||'http://'+incoming.headers.host),method=incoming.method||'GET',headers=new Headers();
   for(const [k,v] of Object.entries(incoming.headers))if(v!==undefined&&!k.startsWith('oai-authenticated-'))headers.set(k,Array.isArray(v)?v.join(', '):v);
   headers.set('CF-Connecting-IP',incoming.socket.remoteAddress||'local');
   const init={method,headers};if(!['GET','HEAD'].includes(method)){init.body=incoming;init.duplex='half';}
   const r=await serveRequest(new Request(url,init),env,assets);out.statusCode=r.status;
   for(const [k,v] of r.headers)if(k!=='set-cookie')out.setHeader(k,v);
   const cookies=r.headers.getSetCookie();if(cookies.length)out.setHeader('Set-Cookie',cookies);
   out.end(method==='HEAD'?undefined:Buffer.from(await r.arrayBuffer()));
  }catch{out.statusCode=500;out.end('Serviço indisponível.');}
 });
}
