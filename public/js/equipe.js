import {$,esc,brl,icon,cats,api,field,formData,errBox,feedback,toast,shell,heading} from './ui.js';
import {ordersList} from './cliente.js';
const moneyField=(label,name,cents,required=true)=>field(label,name,{value:cents==null?'':(cents/100).toFixed(2).replace('.',','),required,extra:'inputmode="decimal" maxlength="13" placeholder="0,00"'});
function cents(v,optional=false){const s=String(v).trim().replace(',','.');if(!s&&optional)return null;if(!/^\d+(\.\d{1,2})?$/.test(s))throw Error('Use até duas casas decimais para os valores.');const [r,c='']=s.split('.');return Number(r)*100+Number((c+'00').slice(0,2));}
const checkbox=(label,name,value)=>'<label class="radio"><input type="checkbox" name="'+name+'" '+(value?'checked':'')+'> '+esc(label)+'</label>';
const select=(label,name,options,value)=>'<label class="field">'+label+'<select name="'+name+'">'+Object.entries(options).map(([k,v])=>'<option value="'+esc(k)+'" '+(k===value?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>';
const editButton=(label,kind,id='',cls='plain')=>'<button class="'+cls+'" data-edit="'+kind+'" data-id="'+esc(id)+'">'+label+'</button>';
const table=(head,rows)=>'<div class="scrollbox"><table><thead><tr>'+head.map(s=>'<th>'+esc(s)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+(!rows.length?'<p class="hint">Nenhum registro.</p>':'')+'</div>';
async function photoData(file){
 if(!file||!file.size)return null;if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024)throw Error('Escolha uma foto JPG, PNG ou WebP de até 12 MB.');
 const bitmap=await createImageBitmap(file);try{
  let longest=Math.min(960,Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');
  for(let n=0;n<5;n++){const ratio=longest/Math.max(bitmap.width,bitmap.height);canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));const g=canvas.getContext('2d');g.fillStyle='#ffffff';g.fillRect(0,0,canvas.width,canvas.height);g.drawImage(bitmap,0,0,canvas.width,canvas.height);
   const data=canvas.toDataURL('image/webp',.82);if(data.length<365000)return data;longest=Math.floor(longest*.75);}
  throw Error('Escolha uma foto menor.');
 }finally{bitmap.close();}
}
export async function team(ctx){
 let data=await api('team'),tab='products',search='';
 const admin=ctx.user.role==='admin',tabs={products:'Produtos',shipping:'Fretes',orders:'Pedidos',...(admin?{members:'Funcionários',settings:'Loja'}:{})};
 function productTable(){const filtered=data.products.filter(p=>(p.name+' '+cats[p.category]).toLowerCase().includes(search.toLowerCase()));
  return table(['Produto','Categoria','Preço','Promoção','Estoque','Situação',''],filtered.map(p=>[esc(p.name),esc(cats[p.category]),brl(p.price),p.sale?brl(p.sale):'—',String(p.stock),p.active?'Publicado':'Oculto',editButton('Editar','products',p.id)]));}
 function pane(){
  if(tab==='products')return '<div class="between"><h2 class="title2">Catálogo da loja</h2>'+editButton('Novo produto','products','','btn')+'</div>'+field('Buscar produto','search',{required:false,value:search,extra:'id="team-search" placeholder="Nome ou categoria"'})+'<div id="product-table">'+productTable()+'</div>';
  if(tab==='shipping')return '<div class="between"><h2 class="title2">Faixas de CEP</h2>'+editButton('Nova faixa','shipping','','btn')+'</div><p class="hint">Em caso de sobreposição, vale a faixa mais específica. Se o intervalo for igual, vale o menor preço.</p>'+
   table(['Região','CEP inicial','CEP final','Frete','Prazo',''],data.rates.map(r=>[esc(r.name),esc(r.low),esc(r.high),brl(r.fee),r.days+' dia(s) úteis',editButton('Editar','shipping',r.id)]));
  if(tab==='orders')return '<div class="between"><h2 class="title2">Pedidos da loja</h2><button class="outline" id="reload">Atualizar</button></div><div id="team-orders"></div>';
  if(tab==='members')return '<div class="between"><h2 class="title2">Acesso da equipe</h2>'+editButton('Novo funcionário','members','','btn')+'</div>'+
   table(['Nome','E-mail','Perfil','Acesso',''],data.members.map(m=>[esc(m.name),esc(m.email),m.role==='admin'?'Administrador':'Funcionário',m.active?'Ativo':'Desativado',m.role==='staff'?editButton('Gerenciar','members',m.id):'—']));
  const s=data.settings;return '<div class="panel"><h2>Dados da loja</h2><p>Modo atual · <b>'+(s.live?'Vendas reais':'Demonstração')+'</b></p><p>'+esc(s.address)+'</p><p>'+esc(s.phone)+'</p><hr>'+editButton('Editar configurações','settings','','outline')+'</div>';
 }
 async function refresh(){data=await api('team');await draw();}
 async function draw(){
  ctx.main.innerHTML=shell('Equipe','<div class="between teamtop">'+heading(admin?'Administração da loja':'Área da equipe')+'<a class="outline" href="/conta">Minha conta</a></div><div class="tabs">'+Object.entries(tabs).map(([k,v])=>'<button data-tab="'+k+'" aria-pressed="'+(k===tab)+'" class="'+(k===tab?'active':'')+'">'+v+'</button>').join('')+'</div><section class="teamarea">'+pane()+'</section><dialog id="editor" class="dialog" aria-labelledby="dialog-title"><div class="modal"></div></dialog>');
  ctx.main.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;draw().catch(e=>toast(e.message));});
  $('.teamarea').onclick=e=>{const b=e.target.closest('[data-edit]');if(b)edit(b.dataset.edit,b.dataset.id);};
  const input=$('#team-search');if(input)input.oninput=()=>{search=input.value;$('#product-table').innerHTML=productTable();};
  if(tab==='orders'){const area=$('#team-orders');$('#reload').onclick=()=>ordersList(area,true).catch(e=>toast(e.message));await ordersList(area,true);}
 }
 function edit(kind,id){
  const rec=kind==='settings'?data.settings:(kind==='shipping'?data.rates:data[kind]).find(r=>r.id===id)||{};
  let fields,title;
  if(kind==='products'){
   title=id?'Editar produto':'Novo produto';fields=field('Nome do produto','name',{value:rec.name,extra:'minlength="2" maxlength="110"'})+select('Categoria','category',cats,rec.category)+
   '<label class="field">Descrição<textarea name="description" minlength="3" maxlength="1400" required>'+esc(rec.description)+'</textarea></label><div class="two">'+moneyField('Preço normal (R$)','price',rec.price)+moneyField('Preço promocional (R$)','sale',rec.sale,false)+'</div>'+
   field('Quantidade em estoque','stock',{value:rec.stock??0,type:'number',extra:'min="0" max="999999" step="1"'})+field('Foto do produto','photo',{type:'file',required:false,extra:'accept="image/jpeg,image/webp,image/png"'})+(rec.image?checkbox('Voltar à imagem da categoria','removePhoto',false):'')+'<p class="hint">Deixe o preço promocional vazio para encerrar a oferta.</p>'+checkbox('Visível no catálogo','active',rec.active??true);
  }else if(kind==='shipping'){
   title=id?'Editar faixa de entrega':'Nova faixa de entrega';fields=field('Nome da região','name',{value:rec.name,extra:'minlength="2" maxlength="90"'})+
   '<div class="two">'+field('CEP inicial','low',{value:rec.low,extra:'inputmode="numeric" pattern="[0-9]{5}-?[0-9]{3}" maxlength="9"'})+field('CEP final','high',{value:rec.high,extra:'inputmode="numeric" pattern="[0-9]{5}-?[0-9]{3}" maxlength="9"'})+moneyField('Valor do frete (R$)','fee',rec.fee)+field('Prazo em dias úteis','days',{type:'number',value:rec.days??1,extra:'min="0" max="90"'})+'</div>';
  }else if(kind==='members'){
   title=id?'Gerenciar funcionário':'Novo funcionário';fields=id?'<p>'+esc(rec.name)+' · '+esc(rec.email)+'</p>'+checkbox('Acesso ativo','active',rec.active)+field('Redefinir senha (opcional)','password',{type:'password',required:false,extra:'minlength="10" maxlength="128" autocomplete="new-password"'}):
   field('Nome do funcionário','name',{extra:'minlength="2" maxlength="100"'})+field('E-mail profissional','email',{type:'email'})+field('Senha inicial','password',{type:'password',extra:'minlength="10" maxlength="128" autocomplete="new-password"'})+'<p class="hint">O funcionário entra em /equipe e pode alterar a senha em Minha conta.</p>';
  }else{
   title='Configurações da loja';fields=field('Endereço de retirada','address',{value:rec.address,extra:'minlength="8" maxlength="250"'})+field('Telefone para atendimento','phone',{value:rec.phone,type:'tel'})+checkbox('Aceitar pedidos reais','live',rec.live)+'<p class="note">Ao ativar, os clientes podem comprar pelos preços e fretes publicados.</p>';
  }
  const dlg=$('#editor');$('.modal',dlg).innerHTML='<div class="between"><h2 id="dialog-title">'+title+'</h2><button id="x" aria-label="Fechar" class="square">'+icon('close')+'</button></div><form id="editform">'+fields+errBox+'<div class="actions"><button type="submit" class="btn">Salvar</button><button id="back" type="button" class="outline">Voltar</button>'+(kind==='shipping'&&id?'<button type="button" class="plain" id="remove">Excluir faixa</button>':'')+'</div></form>';
  dlg.showModal();$('#x').onclick=$('#back').onclick=()=>dlg.close();const f=$('#editform');
  f.onsubmit=async e=>{e.preventDefault();const submit=$('[type=submit]',f);submit.disabled=true;feedback(f,'');
   try{const b=formData(f);if(rec.version)b.version=rec.version;
    if(kind==='products'){b.price=cents(b.price);b.sale=cents(b.sale,true);b.stock=Number(b.stock);b.active=f.elements.active.checked;b.removePhoto=!!f.elements.removePhoto?.checked;b.upload=await photoData(b.photo);delete b.photo;}
    if(kind==='shipping'){b.fee=cents(b.fee);b.days=Number(b.days);}
    if(kind==='members'&&id)b.active=f.elements.active.checked;
    if(kind==='settings'){b.live=f.elements.live.checked;if(b.live&&!rec.live&&!confirm('Ativar vendas reais com os valores e estoques publicados?')){submit.disabled=false;return;}}
    await api('team/'+kind+(id?'/'+id:''),b);dlg.close();await refresh();toast('Alterações salvas.');
   }catch(err){feedback(f,err.message);submit.disabled=false;}};
  const remove=$('#remove');if(remove)remove.onclick=async()=>{if(!confirm('Excluir esta faixa de entrega?'))return;remove.disabled=true;try{await api('team/shipping/'+id,{version:rec.version},'DELETE');dlg.close();await refresh();toast('Faixa excluída.');}catch(err){feedback(f,err.message);remove.disabled=false;}};
 }
 await draw();
}
