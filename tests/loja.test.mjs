import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {openDB,assets} from '../local/runtime.mjs';
import {serveRequest} from '../src/worker.mjs';
import {google} from '../src/auth.mjs';
import {readFile} from 'node:fs/promises';
const base='https://loja.example',key='chave-de-teste-com-mais-de-trinta-e-dois-caracteres',pw='Senha de teste 497';
let db,env,client,admin,staff;
const req=(p,c='',data,method,headers={})=>new Request(base+p,{method:method||(data===undefined?'GET':'POST'),headers:{cookie:c,origin:base,'Content-Type':'application/json',...headers},...(data===undefined?{}:{body:JSON.stringify(data)})});
async function http(p,c='',data,method,h){
 const r=await serveRequest(req(p,c,data,method,h),env,assets),mime=r.headers.get('content-type')||'';
 return {s:r.status,d:mime.includes('json')?await r.json():await r.text(),c:r.headers.get('set-cookie')?.split(';')[0],h:r.headers};
}
const payload=(nonce,changes={})=>({key:nonce,items:[{id:'isca-lambari',qty:2,unit:2990}],mode:'pickup',method:'receipt',demo:true,receiver:'Pessoa Teste',phone:'41999999999',total:5980,...changes});
before(()=>{db=openDB(':memory:');env={DB:db,ADMIN_SETUP_KEY:key};});after(()=>db.close());
test('vitrine, imagens, preços e checkout protegido',async()=>{
 assert.equal((await http('/api/store')).d.products.length,6);assert.equal((await http('/img/marca.webp')).s,200);
 assert.equal((await http('/api/team')).s,401);assert.equal((await http('/js/equipe.js')).s,401);assert.equal((await http('/api/orders','',payload('primeiro-pedido'))).s,401);
 assert.equal((await http('/api/auth/login','',{},'POST',{origin:'https://outra.example'})).s,403);
});
test('ativação única, cliente e funcionário têm permissões diferentes',async()=>{
 const data={name:'Pessoa Admin',email:'admin@example.test',password:pw};assert.equal((await http('/api/auth/setup','',data)).s,403);
 const setup=await http('/api/auth/setup','',{...data,key});assert.equal(setup.s,200);admin=setup.c;
 assert.equal((await http('/api/auth/setup','',{...data,email:'outra@example.test',key})).s,409);
 const reg=await http('/api/auth/register','',{name:'Cliente',email:'cliente@example.test',password:pw,role:'admin'});client=reg.c;assert.equal(reg.d.user.role,'customer');
 assert.equal((await http('/api/team',client)).s,403);assert.equal((await http('/js/equipe.js',client)).s,403);
 assert.equal((await http('/api/team/members',admin,{name:'Funcionário',email:'staff@example.test',password:pw})).s,200);
 staff=(await http('/api/auth/login','',{team:true,email:'staff@example.test',password:pw})).c;
 assert.equal((await http('/api/auth/login','',{email:'staff@example.test',password:pw,adminOnly:true})).s,403);
 assert.equal((await http('/api/team/settings',staff,{live:true})).s,403);assert.equal((await http('/api/team/members',staff,{})).s,403);
 assert.equal((await http('/api/team',staff)).d.members,undefined);
});
test('foto, preço promocional, versão concorrente e ocultação de produto',async()=>{
 const upload='data:image/webp;base64,'+(await readFile(new URL('../public/img/iscas.webp',import.meta.url))).toString('base64');
 const p={name:'Isca do teste',category:'iscas',description:'Item de teste',price:3500,sale:2390,stock:5,active:true,upload};
 assert.equal((await http('/api/team/products',staff,p)).s,200);
 const row=(await http('/api/store')).d.products.find(x=>x.name===p.name);assert.equal(row.sale,2390);assert.ok(row.image.startsWith('/midia/'));
 assert.equal((await http(row.image)).h.get('content-type'),'image/webp');
 const update={...p,upload:null,removePhoto:true,active:false,sale:null,version:row.version};
 assert.equal((await http('/api/team/products/'+row.id,staff,update)).s,200);
 assert.equal((await http('/api/team/products/'+row.id,staff,update)).s,409);assert.equal((await http(row.image)).s,404);
 assert.ok(!(await http('/api/store')).d.products.some(x=>x.id===row.id));
});
test('frete por CEP com faixa prioritária, edição e exclusão',async()=>{
 assert.equal((await http('/api/shipping?cep=83411-000')).d.fee,1490);assert.equal((await http('/api/shipping?cep=01001000')).s,422);
 const b={name:'Centro',low:'83411000',high:'83411999',fee:500,days:1};assert.equal((await http('/api/team/shipping',staff,b)).s,200);
 const specific=(await http('/api/shipping?cep=83411000')).d;assert.equal(specific.fee,500);
 assert.equal((await http('/api/team/shipping/'+specific.id,staff,{...specific,fee:600})).s,200);
 assert.equal((await http('/api/team/shipping/'+specific.id,staff,{version:specific.version+1},'DELETE')).s,200);
 assert.equal((await http('/api/shipping?cep=83411000')).d.fee,1490);
});
test('pedido repetido reserva uma única vez, histórico é individual e cancelamento repõe estoque',async()=>{
 const stock=()=>db.prepare("SELECT stock FROM products WHERE id='isca-lambari'").first().stock,old=stock();
 assert.equal((await http('/api/orders',client,payload('um-pedido-invalido',{total:1}))).s,409);
 const orders=await Promise.all([http('/api/orders',client,payload('pedido-unico-01')),http('/api/orders',client,payload('pedido-unico-01'))]);const id=orders[0].d.id;
 assert.ok(id);assert.equal(orders[1].d.id,id);assert.equal(stock(),old-2);
 assert.equal((await http('/api/orders',admin)).d.orders.length,0);assert.equal((await http('/api/orders/'+id+'/cancel',admin,{})).s,404);
 assert.equal((await http('/api/orders/'+id+'/cancel',client,{})).s,200);assert.equal((await http('/api/orders/'+id+'/cancel',client,{})).s,409);assert.equal(stock(),old);
});
test('disputa de última unidade impede venda duplicada',async()=>{
 db.prepare("UPDATE products SET stock=1 WHERE id='molinete-corrente'").run();const b={items:[{id:'molinete-corrente',unit:19990,qty:1}],total:19990};
 const results=await Promise.all([http('/api/orders',client,payload('ultima-unidade-a',b)),http('/api/orders',client,payload('ultima-unidade-b',b))]);
 assert.deepEqual(results.map(x=>x.s).sort(),[201,409]);assert.equal(db.prepare("SELECT stock FROM products WHERE id='molinete-corrente'").first().stock,0);
 assert.equal(db.prepare("SELECT count(*) AS n FROM orders WHERE nonce LIKE 'ultima-%'").first().n,1);
});
test('entrega soma o frete e segue o andamento correto',async()=>{
 const address={cep:'83411000',street:'Rua de Teste',number:'12',city:'Colombo',state:'PR',district:'Centro'};
 const p=payload('pedido-entrega-001',{mode:'delivery',address,rule:'colombo',days:3,total:7470});
 assert.equal((await http('/api/orders',client,{...p,total:5980})).s,409);
 const placed=await http('/api/orders',client,p);assert.equal(placed.s,201);const act=action=>http('/api/team/orders/'+placed.d.id,staff,{action});
 assert.equal((await act('ready')).s,409);assert.equal((await act('preparing')).s,200);assert.equal((await act('sent')).s,200);
 assert.equal((await act('completed')).s,409);assert.equal((await act('paid')).s,200);assert.equal((await act('completed')).s,200);
});
test('Pix usa o valor do servidor, chave da loja, referência do pedido e CRC válido',async()=>{
 const settings=(await http('/api/team',admin)).d.settings;assert.equal((await http('/api/team/settings',admin,{...settings,live:true})).s,200);
 const p=payload('pix-de-teste-001',{demo:false,method:'pix'});assert.equal((await http('/api/orders',client,p)).s,400);
 env.PIX_KEY='pix@example.test';env.PIX_NAME='Mundo da Pesca';const placed=await http('/api/orders',client,p);assert.equal(placed.s,201);
 const o=(await http('/api/orders',client)).d.orders.find(x=>x.id===placed.d.id);
 assert.equal(o.paid,0);assert.ok(o.pix.includes('540559.80'));assert.ok(o.pix.includes('pix@example.test'));
 let crc=65535;for(const b of Buffer.from(o.pix.slice(0,-4))){let value=(crc>>>8)^b;value^=value>>>4;crc=((crc<<8)^(value<<12)^(value<<5)^value)&65535;}
 assert.equal(o.pix.slice(-4),crc.toString(16).toUpperCase().padStart(4,'0'));
 assert.equal((await http('/api/team/orders/'+o.id,staff,{action:'preparing'})).s,409);
});
test('Google vincula identificador confirmado e ignora callback repetido',async()=>{
 env.GOOGLE_CLIENT_ID='fixture.apps.googleusercontent.com';env.GOOGLE_CLIENT_SECRET='fixture-secret';
 const start=await http('/auth/google?next=%2Fcheckout');const u=new URL(start.h.get('location'));assert.equal(u.searchParams.get('code_challenge_method'),'S256');
 const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});const jwk={...publicKey.export({format:'jwk'}),kid:'test'};
 const enc=o=>Buffer.from(JSON.stringify(o)).toString('base64url'),t=Math.floor(Date.now()/1000);
 const message=enc({alg:'RS256',kid:'test'})+'.'+enc({iss:'https://accounts.google.com',aud:env.GOOGLE_CLIENT_ID,exp:t+120,iat:t,nonce:u.searchParams.get('nonce'),sub:'google123',email_verified:true,email:'google@example.test',name:'Google Test'});
 const id_token=message+'.'+sign('RSA-SHA256',Buffer.from(message),privateKey).toString('base64url');
 const net=async endpoint=>Response.json(endpoint.includes('certs')?{keys:[jwk]}:{id_token});
 const callback=req('/auth/google/callback?code=123&state='+u.searchParams.get('state'),start.c);
 const ok=await google(callback,env,net);assert.equal(ok.headers.get('location'),'/checkout');
 const c=ok.headers.getSetCookie().find(x=>x.startsWith('mdp_session=')).split(';')[0];
 assert.equal((await http('/api/me',c)).d.user.role,'customer');assert.ok((await google(callback,env,net)).headers.get('location').includes('erro=google'));
});
test('desativação revoga a sessão da equipe',async()=>{
 const user=(await http('/api/team',admin)).d.members.find(u=>u.role==='staff');
 assert.equal((await http('/api/team/members/'+user.id,admin,{active:false})).s,200);assert.equal((await http('/api/team',staff)).s,401);
 assert.equal((await http('/api/auth/login','',{email:user.email,password:pw})).s,401);
});
test('primeiro administrador do site privado exige identidade da proprietária confirmada',async()=>{
 const isolated=openDB(':memory:');try{
 const e={DB:isolated,TRUSTED_SITE_ORIGIN:base,SITE_OWNER_EMAIL:'owner@example.test'};
 const data={name:'Dono do Site',email:'owner@example.test',password:pw};
 const send=async headers=>serveRequest(req('/api/auth/setup','',data,'POST',headers),e,assets);
 assert.equal((await send({'oai-authenticated-user-email':'owner@example.test'})).status,403);
 assert.equal((await send({'oai-authenticated-user-id':'uid','oai-authenticated-user-email':'outra@example.test'})).status,403);
 assert.equal((await send({'oai-authenticated-user-id':'uid','oai-authenticated-user-email':'owner@example.test'})).status,200);
 }finally{isolated.close();}
});
