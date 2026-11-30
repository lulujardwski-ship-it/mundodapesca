import {first,now} from './db.mjs';
export class Fault extends Error{constructor(code,message){super(message);this.code=code;}}
export function need(test,code,message){if(!test)throw new Fault(code,message);}
export const json=(body,status=200,headers={})=>Response.json(body,{status,headers:{'Cache-Control':'no-store',...headers}});
export const uid=()=>crypto.randomUUID();
export function textValue(v,min=1,max=160){
 need(typeof v==='string'&&v.trim().length>=min&&v.trim().length<=max,400,'Confira os campos informados.');return v.trim();
}
export function int(v,min,max,label='valor'){need(Number.isSafeInteger(v)&&v>=min&&v<=max,400,'Confira o campo '+label+'.');return v;}
export function email(v){const s=textValue(v,3,254).toLowerCase();need(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s),400,'Informe um e-mail válido.');return s;}
export function cep(v){need(typeof v==='string'&&/^\d{5}-?\d{3}$/.test(v.trim()),400,'Informe um CEP com oito dígitos.');return v.trim().replace('-','');}
export function flag(v){need(typeof v==='boolean',400,'Seleção inválida.');return Number(v);}
export function role(user,allowed){need(user,401,'Entre na sua conta para continuar.');need(!allowed||allowed.includes(user.role),403,'Área restrita à equipe autorizada.');return user;}
export const bytes=s=>new TextEncoder().encode(s);
export const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
export const digest=async s=>hex(await crypto.subtle.digest('SHA-256',bytes(s)));
export const rawToken=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
export const b64url=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
export const decode=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
export function equal(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0;}
export function cookie(req,key){return (req.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(key+'='))?.slice(key.length+1)||'';}
export function setCookie(req,key,value,age){return key+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+age+(new URL(req.url).protocol==='https:'?'; Secure':'');}
export const origin=(req,env)=>env.PUBLIC_ORIGIN?new URL(env.PUBLIC_ORIGIN).origin:new URL(req.url).origin;
export function redirect(to,cookies=[]){const headers=new Headers({Location:to,'Cache-Control':'no-store'});for(const c of cookies)headers.append('Set-Cookie',c);return new Response(null,{status:303,headers});}
export async function body(req,max=32000){
 need(req.headers.get('Content-Type')?.split(';')[0]==='application/json',415,'Envie os dados do formulário em JSON.');
 const reader=req.body?.getReader();need(reader,400,'Formulário vazio.');let size=0,content='';const dec=new TextDecoder();
 for(;;){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();throw new Fault(413,'Arquivo ou formulário muito grande.');}content+=dec.decode(value,{stream:true});}
 try{const data=JSON.parse(content+dec.decode());if(!data||typeof data!=='object'||Array.isArray(data))throw Error();return data;}catch{throw new Fault(400,'Formulário inválido.');}
}
export async function limit(db,key,count,seconds){
 const t=now(),window=Math.floor(t/seconds);const r=await first(db,'INSERT INTO attempts(id,hits,expires) VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET hits=hits+1 RETURNING hits',await digest(key+':'+window),(window+1)*seconds);
 if(r.hits===1 && Math.random()<0.02)await db.prepare('DELETE FROM attempts WHERE expires<=?').bind(t).run();
 need(r.hits<=count,429,'Muitas tentativas. Aguarde um pouco e tente de novo.');
}
