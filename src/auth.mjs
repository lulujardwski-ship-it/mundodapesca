import {stmt,first,run,now} from './db.mjs';
import {Fault,need,json,uid,textValue,email,rawToken,bytes,hex,decode,b64url,equal,digest,cookie,setCookie,limit,origin,role,redirect} from './util.mjs';
const lifetime=7*86400;
const iterations=100000;
function checkPass(v){need(typeof v==='string'&&v.length>=10&&v.length<=128,400,'Use uma senha de 10 a 128 caracteres.');return v;}
async function passwordHash(password,salt=rawToken()){
 const key=await crypto.subtle.importKey('raw',bytes(password),'PBKDF2',false,['deriveBits']);
 const derived=await crypto.subtle.deriveBits({name:'PBKDF2',salt:bytes(salt),iterations,hash:'SHA-256'},key,256);
 return salt+':'+hex(derived);
}
async function verifyPass(p,stored){
 if(typeof p!=='string'||p.length>128)return false;
 const record=stored||'0'.repeat(64)+':'+'0'.repeat(64);
 return equal(await passwordHash(p,record.split(':')[0]),record)&&Boolean(stored);
}
export async function newMember(db,{name,email:mail,password},profile='customer',firstAdmin=false){
 const id=uid(),label=textValue(name,2,100),addr=email(mail),encoded=await passwordHash(checkPass(password));
 const condition=firstAdmin?" WHERE NOT EXISTS(SELECT 1 FROM users WHERE role='admin')":"";
 let result;try{result=await run(db,'INSERT INTO users(id,name,email,password,role) SELECT ?,?,?,?,?'+condition,id,label,addr,encoded,profile);}
 catch(err){if(String(err).includes('UNIQUE')||String(err.cause).includes('UNIQUE'))throw new Fault(409,'Este e-mail já está cadastrado.');throw err;}
 need(result.meta.changes===1,409,'O administrador já foi ativado. Entre com sua conta.');
 return {id,name:label,email:addr,role:profile};
}
export async function member(req,db){
 const key=cookie(req,'mdp_session');if(!key)return null;
 return first(db,'SELECT u.id,u.name,u.email,u.role FROM users u JOIN sessions s ON u.id=s.user_id WHERE s.token=? AND s.expires>? AND u.active=1',await digest(key),now());
}
async function session(req,db,user){
 const t=rawToken();
 await db.batch([stmt(db,'DELETE FROM sessions WHERE token=? OR expires<=?',await digest(cookie(req,'mdp_session')),now()),
 stmt(db,'INSERT INTO sessions(token,user_id,expires) VALUES(?,?,?)',await digest(t),user.id,now()+lifetime)]);
 return setCookie(req,'mdp_session',t,lifetime);
}
// Dispatch supplies these headers after authenticating a visitor on the private Site.
// Standalone hosts use a one-time setup key. The local HTTP adapter drops identity headers.
export function trustedOwner(req,env){
 const trusted=env.TRUSTED_SITE_ORIGIN, owner=env.SITE_OWNER_EMAIL;
 return Boolean(trusted && owner && new URL(req.url).origin===trusted &&
  req.headers.get('oai-authenticated-user-id') &&
  req.headers.get('oai-authenticated-user-email')?.toLowerCase()===owner.toLowerCase());
}
export async function auth(req,env,action,b,user){
 const db=env.DB,ip=req.headers.get('CF-Connecting-IP')||'local';
 if(action==='logout'){await run(db,'DELETE FROM sessions WHERE token=?',await digest(cookie(req,'mdp_session')));return json({ok:true},200,{'Set-Cookie':setCookie(req,'mdp_session','',0)});}
 if(action==='password'){
  role(user);await limit(db,'pw:'+user.id,9,900);const current=await first(db,'SELECT password FROM users WHERE id=?',user.id);
  need(current.password,400,'Sua conta utiliza o acesso pelo Google.');
  need(await verifyPass(b.current,current.password),400,'A senha atual está incorreta.');
  await db.batch([stmt(db,'UPDATE users SET password=? WHERE id=?',await passwordHash(checkPass(b.password)),user.id),stmt(db,'DELETE FROM sessions WHERE user_id=?',user.id)]);
  return json({ok:true},200,{'Set-Cookie':await session(req,db,user)});
 }
 need(['login','register','setup'].includes(action),404,'Página não encontrada.');
 await limit(db,'auth:'+ip,50,600);
 let person;
 if(action==='setup'){
  const keyValid=typeof env.ADMIN_SETUP_KEY==='string'&&env.ADMIN_SETUP_KEY.length>=32&&typeof b.key==='string'&&equal(await digest(env.ADMIN_SETUP_KEY),await digest(b.key));
  need(trustedOwner(req,env)||keyValid,403,'Entre com a conta proprietária do site ou use a chave de ativação.');
  person=await newMember(db,b,'admin',true);
 }else if(action==='register'){
  await limit(db,'signup:'+ip,10,1800);person=await newMember(db,b);
 }else{
  const mail=email(b.email);await limit(db,'login:'+mail,15,600);
  const row=await first(db,'SELECT * FROM users WHERE email=?',mail);
  need(await verifyPass(b.password,row?.password)&&row?.active,401,'E-mail ou senha incorretos.');
  if(b.adminOnly===true)role(row,['admin']);else if(b.team===true)role(row,['staff','admin']);
  person={id:row.id,name:row.name,email:row.email,role:row.role};
 }
 return json({user:person},200,{'Set-Cookie':await session(req,db,person)});
}
export async function staffPassword(db,id,pass){
 return stmt(db,"UPDATE users SET password=? WHERE id=? AND role='staff'",await passwordHash(checkPass(pass)),id);
}
export const hasGoogle=env=>Boolean(env.GOOGLE_CLIENT_ID&&env.GOOGLE_CLIENT_SECRET);
let signingKeys={until:0,keys:[]};
async function identity(jwt,env,nonce,net){
 const [h,c,s]=String(jwt).split('.');need(h&&c&&s,401,'Resposta inválida do Google.');
 const parse=value=>JSON.parse(new TextDecoder().decode(decode(value)));
 const header=parse(h),claims=parse(c);need(header.alg==='RS256'&&header.kid,401,'Resposta Google inválida.');
 if(signingKeys.until<now()||!signingKeys.keys.some(k=>k.kid===header.kid)){
  const res=await net('https://www.googleapis.com/oauth2/v3/certs',{signal:AbortSignal.timeout(8000)});
  need(res.ok,503,'Google indisponível.');signingKeys={keys:(await res.json()).keys,until:now()+Math.min(21600,Number(res.headers.get('cache-control')?.match(/max-age=(\d+)/)?.[1]||300))};
 }
 const jwk=signingKeys.keys.find(k=>k.kid===header.kid&&k.kty==='RSA');need(jwk,401,'Assinatura inválida.');
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 need(await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(s),bytes(h+'.'+c)),401,'Assinatura inválida.');
 need(['accounts.google.com','https://accounts.google.com'].includes(claims.iss)&&claims.aud===env.GOOGLE_CLIENT_ID&&
 (!claims.azp||claims.azp===env.GOOGLE_CLIENT_ID)&&Number.isFinite(claims.exp)&&claims.exp>now()&&Number.isFinite(claims.iat)&&claims.iat<=now()+120&&claims.sub&&claims.nonce===nonce&&claims.email_verified===true,401,'O Google não confirmou a identidade.');
 return claims;
}
export async function google(req,env,net=fetch){
 const url=new URL(req.url),db=env.DB,callback=origin(req,env)+'/auth/google/callback';
 const fail=code=>redirect('/conta?erro='+code,[setCookie(req,'mdp_google','',0)]);
 if(!hasGoogle(env))return fail('config');
 if(url.pathname==='/auth/google'){
  const state=rawToken(),verifier=rawToken(),nonce=rawToken(),next=url.searchParams.get('next')==='/checkout'?'/checkout':'/conta';
  await limit(db,'google:'+(req.headers.get('CF-Connecting-IP')||'local'),80,600);
  await db.batch([stmt(db,'DELETE FROM oauth WHERE expires<=?',now()),stmt(db,'INSERT INTO oauth(state,nonce,verifier,destination,expires) VALUES(?,?,?,?,?)',await digest(state),nonce,verifier,next,now()+600)]);
  const params=new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,redirect_uri:callback,scope:'openid email profile',response_type:'code',state,nonce,prompt:'select_account',code_challenge_method:'S256',code_challenge:b64url(await crypto.subtle.digest('SHA-256',bytes(verifier)))});
  return redirect('https://accounts.google.com/o/oauth2/v2/auth?'+params,[setCookie(req,'mdp_google',state,600)]);
 }
 const state=url.searchParams.get('state');if(!state||!equal(state,cookie(req,'mdp_google')))return fail('google');
 const flow=await first(db,'DELETE FROM oauth WHERE state=? AND expires>? RETURNING *',await digest(state),now());
 if(!flow||!url.searchParams.get('code'))return fail('google');
 try{
  const res=await net('https://oauth2.googleapis.com/token',{method:'POST',signal:AbortSignal.timeout(8000),body:new URLSearchParams({grant_type:'authorization_code',client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,redirect_uri:callback,code:url.searchParams.get('code'),code_verifier:flow.verifier})});
  if(!res.ok)return fail('google');
  const claims=await identity((await res.json()).id_token,env,flow.nonce,net),mail=email(claims.email);
  let u=await first(db,'SELECT id,active FROM users WHERE google_sub=?',claims.sub);
  if(!u){
   if(await first(db,'SELECT id FROM users WHERE email=?',mail))return fail('email');
   await run(db,"INSERT INTO users(id,name,email,google_sub) VALUES(?,?,?,?) ON CONFLICT DO NOTHING",uid(),String(claims.name||mail.split('@')[0]).slice(0,100),mail,claims.sub);
   u=await first(db,'SELECT id,active FROM users WHERE google_sub=?',claims.sub);
  }
  if(!u?.active)return fail('google');
  return redirect(flow.destination,[setCookie(req,'mdp_google','',0),await session(req,db,u)]);
 }catch{return fail('google');}
}
