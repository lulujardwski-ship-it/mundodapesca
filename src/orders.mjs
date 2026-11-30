import {stmt,first,all,run,now} from './db.mjs';
import {need,Fault,uid,cep,int,textValue} from './util.mjs';
import {hasPix,pixCode} from './pix.mjs';
const ruleQuery='SELECT * FROM shipping WHERE low<=? AND high>=? ORDER BY (CAST(high AS INTEGER)-CAST(low AS INTEGER)),fee,id LIMIT 1';
export async function shipping(db,postal){
 const code=cep(postal),rule=await first(db,ruleQuery,code,code);
 need(rule,422,'Ainda não entregamos neste CEP. Escolha a retirada em Colombo.');return rule;
}
function destination(a,postal){
 const state=textValue(a?.state,2,2).toUpperCase();need(/^(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$/.test(state),400,'Confira o estado de entrega.');
 return [textValue(a.street,2,110),textValue(a.number,1,14),a.extra?textValue(a.extra,1,80):'',textValue(a.district,2,70),textValue(a.city,2,70)+' – '+state,'CEP '+postal.slice(0,5)+'-'+postal.slice(5)].filter(Boolean).join(', ');
}
const guard=(db,predicate,...v)=>stmt(db,'INSERT INTO transaction_guard(ok) SELECT CASE WHEN '+predicate+' THEN 1 ELSE 0 END',...v);
const cleanup=db=>stmt(db,'DELETE FROM transaction_guard');
const guardFailure=e=>/current_values|CHECK constraint/.test(String(e)+' '+String(e?.cause));
export async function createOrder(db,env,user,b){
 const nonce=textValue(b.key,12,95);need(/^[a-z0-9-]+$/i.test(nonce),400,'Identificação de compra inválida.');
 const prior=()=>first(db,'SELECT id FROM orders WHERE customer=? AND nonce=?',user.id,nonce);
 const existing=await prior();if(existing)return existing;
 need(Array.isArray(b.items)&&b.items.length>=1&&b.items.length<=40,400,'Confira os itens do carrinho.');
 const ids=b.items.map(v=>textValue(v?.id,1,80));need(new Set(ids).size===ids.length,400,'O carrinho contém um item repetido.');
 const products=await all(db,'SELECT * FROM products WHERE id IN ('+ids.map(()=>'?').join(',')+')',...ids);
 const lines=b.items.map(v=>{
  const p=products.find(x=>x.id===v.id),qty=int(v.qty,1,99,'quantidade');
  need(p&&p.active&&p.stock>=qty,409,'O estoque mudou. Revise o carrinho.');
  const unit=p.sale??p.price;need(unit===v.unit,409,'O preço mudou. Revise o carrinho.');return {id:p.id,name:p.name,unit,qty};
 });
 const s=await first(db,'SELECT * FROM settings WHERE id=1'),demo=s.live?0:1;
 need(b.demo===Boolean(demo),409,'O modo da loja mudou. Reabra a compra.');
 const mode=b.mode;need(['pickup','delivery'].includes(mode),400,'Escolha entrega ou retirada.');
 const delivery=mode==='delivery',postal=delivery?cep(b.address?.cep):'';
 const rule=delivery?await shipping(db,postal):null, addr=delivery?destination(b.address,postal):s.address;
 const receiver=textValue(b.receiver,2,100),phone=textValue(b.phone,10,25).replace(/\D/g,'');
 need(/^\d{10,13}$/.test(phone),400,'Informe o telefone com DDD.');
 need(b.method==='receipt'||(b.method==='pix'&&!demo&&hasPix(env)),400,'Escolha um meio de pagamento disponível.');
 const subtotal=lines.reduce((n,l)=>n+l.unit*l.qty,0),fee=rule?.fee??0,id=uid();
 need(subtotal+fee===b.total&&(rule==null||(b.rule===rule.id&&b.days===rule.days)),409,'O preço, prazo ou frete mudou. Confira o resumo.');
 const pix=b.method==='pix'?pixCode(env,subtotal+fee,id):null;
 const queries=[guard(db,'(SELECT version FROM settings WHERE id=1)=?',s.version)];
 if(rule)queries.push(guard(db,'EXISTS(SELECT 1 FROM ('+ruleQuery+') WHERE id=? AND version=?)',postal,postal,rule.id,rule.version));
 queries.push(stmt(db,'INSERT INTO orders(id,customer,nonce,receiver,phone,mode,address,fee,days,subtotal,method,pix,demo,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',id,user.id,nonce,receiver,phone,mode,addr,fee,rule?.days??0,subtotal,b.method,pix,demo,now()));
 for(const l of lines){
  queries.push(guard(db,'EXISTS(SELECT 1 FROM products WHERE id=? AND active=1 AND stock>=? AND coalesce(sale,price)=?)',l.id,l.qty,l.unit),
   stmt(db,'UPDATE products SET stock=stock-?,version=version+1 WHERE id=?',l.qty,l.id),
   stmt(db,'INSERT INTO lines(order_id,product,name,unit,qty) VALUES(?,?,?,?,?)',id,l.id,l.name,l.unit,l.qty));
 }
 queries.push(cleanup(db));
 try{await db.batch(queries);}catch(e){const saved=await prior();if(saved)return saved;if(guardFailure(e))throw new Fault(409,'Os dados da compra mudaram. Atualize o carrinho.');throw e;}
 return {id};
}
export async function listOrders(db,user,team,page=1){
 int(page,1,1000000,'página');const where=team?'':' WHERE o.customer=?',args=team?[]:[user.id],size=24;
 const found=await all(db,'SELECT o.id,o.receiver,o.phone,o.mode,o.address,o.fee,o.days,o.subtotal,o.method,o.paid,o.pix,o.demo,o.status,o.created,u.email FROM orders o JOIN users u ON u.id=o.customer'+where+' ORDER BY o.created DESC,o.rowid DESC LIMIT ? OFFSET ?',...args,size+1,(page-1)*size);
 const rows=found.slice(0,size);
 const lines=rows.length?await all(db,'SELECT order_id,name,qty,unit FROM lines WHERE order_id IN ('+rows.map(()=>'?').join(',')+')',...rows.map(r=>r.id)):[];
 return {orders:rows.map(o=>({...o,items:lines.filter(l=>l.order_id===o.id)})),more:found.length>size,page};
}
export async function changeOrder(db,user,id,action,team){
 const o=await first(db,'SELECT * FROM orders WHERE id=?'+(team?'':' AND customer=?'),...(team?[id]:[id,user.id]));need(o,404,'Pedido não encontrado.');
 if(action==='paid'){
  need(team&&o.status!=='cancelled',409,'Não é possível confirmar este pagamento.');
  const r=await run(db,"UPDATE orders SET paid=1 WHERE id=? AND status!='cancelled'",id);need(r.meta.changes,409,'O pedido mudou.');return;
 }
 const next={received:['preparing','cancelled'],preparing:[o.mode==='delivery'?'sent':'ready','cancelled'],ready:['completed','cancelled'],sent:['completed'],completed:[],cancelled:[]};
 need(team?next[o.status]?.includes(action):action==='cancelled'&&o.status==='received',409,'Esta alteração não está disponível.');
 if(action==='cancelled')need(!o.paid,409,'Pagamento confirmado. Fale com a loja para tratar o estorno.');
 if(action==='completed'||(o.method==='pix'&&action!=='cancelled'))need(o.paid,409,'Confira o recebimento do pagamento primeiro.');
 const items=[guard(db,'EXISTS(SELECT 1 FROM orders WHERE id=? AND status=? AND paid=?)',id,o.status,o.paid),stmt(db,'UPDATE orders SET status=? WHERE id=?',action,id)];
 if(action==='cancelled')items.push(stmt(db,'UPDATE products SET stock=stock+(SELECT qty FROM lines WHERE order_id=? AND product=products.id),version=version+1 WHERE id IN (SELECT product FROM lines WHERE order_id=?)',id,id));
 try{await db.batch([...items,cleanup(db)]);}catch(e){if(guardFailure(e))throw new Fault(409,'O pedido já foi atualizado.');throw e;}
}
