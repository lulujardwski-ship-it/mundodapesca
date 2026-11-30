import {seed,all,first} from './db.mjs';
import {Fault,need,json,role,body,origin} from './util.mjs';
import {member,auth,google,hasGoogle,trustedOwner} from './auth.mjs';
import {hasPix} from './pix.mjs';
import {shipping,createOrder,listOrders,changeOrder} from './orders.mjs';
import {teamData,teamWrite} from './team.mjs';
const pages=['/','/catalogo','/carrinho','/checkout','/conta','/loja','/equipe','/admin','/equipe/ativar','/privacidade'];
export async function handle(req,env,assets){
 const url=new URL(req.url),p=url.pathname.replace(/\/+$/,'')||'/',m=req.method,db=env.DB;
 if(m==='GET'&&['/auth/google','/auth/google/callback'].includes(p))return google(req,env);
 if(!p.startsWith('/api/')){
  need(m==='GET'||m==='HEAD',405,'Método inválido.');
  if(p.startsWith('/midia/')){
   const file=await first(db,'SELECT mime,bytes FROM media WHERE id=?',p.slice(7));need(file,404,'Foto não encontrada.');
   return new Response(m==='HEAD'?null:Uint8Array.from(atob(file.bytes),c=>c.charCodeAt(0)),{headers:{'Content-Type':file.mime,'Cache-Control':'public,max-age=31536000,immutable'}});
  }
  if(p==='/js/equipe.js')role(await member(req,db),['staff','admin']);
  const path=pages.includes(p)||/^\/produto\/[a-z0-9-]+$/.test(p)?'/index.html':p;
  return assets(path,m);
 }
 await seed(db);
 if(m!=='GET')need(req.headers.get('origin')===origin(req,env),403,'Origem inválida. Reabra a loja.');
 if(m==='GET'&&p==='/api/store'){
  const [products,settings]=await Promise.all([all(db,'SELECT * FROM products WHERE active=1 ORDER BY rowid'),first(db,'SELECT address,phone,live FROM settings WHERE id=1')]);
  return json({products,settings,google:hasGoogle(env),pix:!!settings.live&&hasPix(env)});
 }
 if(m==='GET'&&p==='/api/shipping')return json(await shipping(db,url.searchParams.get('cep')));
 const user=await member(req,db);
 if(m==='GET'&&p==='/api/activation'){
  const owner=trustedOwner(req,env),admin=await first(db,"SELECT 1 AS exists_flag FROM users WHERE role='admin' LIMIT 1");
  return json({activated:!!admin,owner,email:owner?req.headers.get('oai-authenticated-user-email'):undefined});
 }
 if(m==='GET'&&p==='/api/me')return json({user});
 if(p.startsWith('/api/auth/')&&m==='POST')return auth(req,env,p.split('/').pop(),await body(req),user);
 if(p.startsWith('/api/team')){
  role(user,['staff','admin']);
  if(m==='GET'&&p==='/api/team')return json(await teamData(db,user));
  if(m==='GET'&&p==='/api/team/orders')return json(await listOrders(db,user,true,Number(url.searchParams.get('page')||1)));
  const match=p.match(/^\/api\/team\/(products|shipping|orders|settings|members)(?:\/([a-zA-Z0-9-]+))?$/);
  if(match&&(m==='POST'||(match[1]==='shipping'&&m==='DELETE'))){await teamWrite(db,user,match[1],match[2],await body(req,match[1]==='products'?390000:32000),m);return json({ok:true});}
 }
 role(user);
 if(m==='GET'&&p==='/api/orders')return json(await listOrders(db,user,false,Number(url.searchParams.get('page')||1)));
 if(m==='POST'&&p==='/api/orders')return json(await createOrder(db,env,user,await body(req)),201);
 const cancel=p.match(/^\/api\/orders\/([a-zA-Z0-9-]+)\/cancel$/);
 if(m==='POST'&&cancel){await body(req);await changeOrder(db,user,cancel[1],'cancelled',false);return json({ok:true});}
 throw new Fault(404,'Página não encontrada.');
}
export async function serveRequest(req,env,assets){
 let r;try{r=await handle(req,env,assets);}catch(e){
  if(!(e instanceof Fault))console.error('store-request-failed',String(e?.name||'Error'),String(e?.cause?.message||e?.message||'').slice(0,160));
  r=json({error:e instanceof Fault?e.message:'Não foi possível concluir agora. Tente novamente.'},e instanceof Fault?e.code:500);}
 const out=new Response(r.body,{status:r.status,headers:r.headers});
 out.headers.set('X-Content-Type-Options','nosniff');out.headers.set('Referrer-Policy','strict-origin-when-cross-origin');
 out.headers.set('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'");
 if(new URL(req.url).pathname==='/js/equipe.js')out.headers.set('Cache-Control','private,no-store');
 return out;
}
