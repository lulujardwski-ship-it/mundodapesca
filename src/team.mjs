import {stmt,first,all,run,cats} from './db.mjs';
import {need,flag,uid,int,textValue,cep,role} from './util.mjs';
import {newMember,staffPassword} from './auth.mjs';
import {changeOrder} from './orders.mjs';
const updateOk=r=>need(r.meta.changes===1,409,'Outra pessoa atualizou este registro. Reabra o formulário.');
export async function teamData(db,user){
 role(user,['admin','staff']);
 const [products,rates,settings]=await Promise.all([all(db,'SELECT * FROM products ORDER BY rowid DESC'),all(db,'SELECT * FROM shipping ORDER BY low'),first(db,'SELECT * FROM settings WHERE id=1')]);
 const members=user.role==='admin'?await all(db,"SELECT id,name,email,role,active FROM users WHERE role!='customer' ORDER BY name"):undefined;
 return {products,rates,settings,members};
}
function upload(b){
 const match=typeof b==='string'&&b.match(/^data:image\/(webp|jpeg|png);base64,([A-Za-z0-9+/]+={0,2})$/);
 need(match&&match[2].length<=370000,400,'Envie uma foto JPG, PNG ou WebP de até 270 KB após a conversão.');
 let raw;try{raw=atob(match[2]);}catch{}need(raw&&raw.length>15,400,'Arquivo inválido.');
 const mime=match[1],valid=mime==='webp'?raw.startsWith('RIFF')&&raw.slice(8,12)==='WEBP':mime==='png'?raw.startsWith('\x89PNG\r\n\x1a\n'):raw.startsWith('\xff\xd8\xff');need(valid,400,'Formato de foto inválido.');return {id:uid(),mime:'image/'+mime,bytes:match[2]};
}
export async function teamWrite(db,user,kind,id,b,method){
 role(user,['admin','staff']);
 if(kind==='products'){
  const name=textValue(b.name,2,110),category=textValue(b.category),desc=textValue(b.description,3,1400);need(cats.includes(category),400,'Selecione uma categoria.');
  const price=int(b.price,1,99999999,'preço'),sale=b.sale==null?null:int(b.sale,1,price-1,'preço promocional'),stock=int(b.stock,0,999999,'estoque'),active=flag(b.active);
  const previous=id?await first(db,'SELECT * FROM products WHERE id=?',id):null;if(id)need(previous,404,'Produto não encontrado.');
  const file=b.upload?upload(b.upload):null, image=file?'/midia/'+file.id:b.removePhoto?'':previous?.image||'';
  const commands=[];
  if(id)commands.push(stmt(db,'INSERT INTO transaction_guard(ok) SELECT CASE WHEN EXISTS(SELECT 1 FROM products WHERE id=? AND version=?) THEN 1 ELSE 0 END',id,int(b.version,1,2147483647)));
  if(file)commands.push(stmt(db,'INSERT INTO media(id,mime,bytes) VALUES(?,?,?)',file.id,file.mime,file.bytes));
  if(id)commands.push(stmt(db,'UPDATE products SET name=?,category=?,description=?,price=?,sale=?,stock=?,active=?,image=?,version=version+1 WHERE id=?',name,category,desc,price,sale,stock,active,image,id));
  else commands.push(stmt(db,'INSERT INTO products(name,category,description,price,sale,stock,active,image,id) VALUES(?,?,?,?,?,?,?,?,?)',name,category,desc,price,sale,stock,active,image,uid()));
  if(previous?.image&&previous.image!==image)commands.push(stmt(db,'DELETE FROM media WHERE id=?',previous.image.slice(7)));
  if(id)commands.push(stmt(db,'DELETE FROM transaction_guard'));
  try{await db.batch(commands);}catch(e){if(/current_values|CHECK constraint/.test(String(e)+' '+String(e?.cause)))need(false,409,'O produto mudou. Reabra o formulário.');throw e;}return;
 }
 if(kind==='shipping'){
  if(method==='DELETE'){need(id,400,'Selecione a faixa.');updateOk(await run(db,'DELETE FROM shipping WHERE id=? AND version=?',id,int(b.version,1,2147483647)));return;}
  const name=textValue(b.name,2,90),low=cep(b.low),high=cep(b.high);need(low<=high,400,'O CEP inicial deve ser menor ou igual ao final.');
  const fee=int(b.fee,0,9999999,'frete'),days=int(b.days,0,90,'prazo');
  if(id)updateOk(await run(db,'UPDATE shipping SET name=?,low=?,high=?,fee=?,days=?,version=version+1 WHERE id=? AND version=?',name,low,high,fee,days,id,int(b.version,1,2147483647)));
  else await run(db,'INSERT INTO shipping(name,low,high,fee,days,id) VALUES(?,?,?,?,?,?)',name,low,high,fee,days,uid());return;
 }
 if(kind==='orders'&&id)return changeOrder(db,user,id,b.action,true);
 role(user,['admin']);
 if(kind==='settings'){
  const phone=textValue(b.phone,10,25);need(/^\d{10,13}$/.test(phone.replace(/\D/g,'')),400,'Informe o telefone com DDD.');
  updateOk(await run(db,'UPDATE settings SET live=?,address=?,phone=?,version=version+1 WHERE id=1 AND version=?',flag(b.live),textValue(b.address,8,250),phone,int(b.version,1,2147483647)));return;
 }
 if(kind==='members'){
  if(!id){await newMember(db,b,'staff');return;}
  need(await first(db,"SELECT id FROM users WHERE id=? AND role='staff'",id),404,'Funcionário não encontrado.');
  const queries=[stmt(db,"UPDATE users SET active=? WHERE id=? AND role='staff'",flag(b.active),id)];
  if(b.password)queries.push(await staffPassword(db,id,b.password));
  await db.batch([...queries,stmt(db,'DELETE FROM sessions WHERE user_id=?',id)]);return;
 }
 need(false,404,'Operação não encontrada.');
}
