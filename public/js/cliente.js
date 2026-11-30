import {$,esc,brl,states,api,icon,field,formData,feedback,errBox,toast,shell,heading} from './ui.js';
const params=new URLSearchParams(location.search);
const errors={config:'O acesso pelo Google aguarda a configuração da loja.',email:'Este e-mail já possui cadastro com senha. Entre com sua senha.',google:'O acesso pelo Google não foi concluído. Tente novamente.'};
export async function account(ctx,team=false,setup=false,adminOnly=false){
 const info=setup?await api('activation'):{};if(setup&&info.activated){location.replace('/admin');return;}
 let mode=setup?'setup':'login';const next=adminOnly||setup?'/admin':team?'/equipe':params.get('next')==='/checkout'?'/checkout':'/conta';
 const activation=new URLSearchParams(location.hash.slice(1)).get('chave')||'';
 if(setup&&activation)history.replaceState(null,'',location.pathname);
 function draw(){
  const reg=mode==='register',bootstrap=mode==='setup',title=bootstrap?'Ativar administrador':adminOnly?'Acesso do administrador':team?'Acesso da equipe':reg?'Criar minha conta':'Entrar na minha conta';
  ctx.main.innerHTML='<div class="wrap"><section class="auth"><h1>'+title+'</h1>'+(!team?'<div class="tabs"><button data-mode="login" class="'+(!reg?'active':'')+'">Entrar</button><button data-mode="register" class="'+(reg?'active':'')+'">Cadastre-se</button></div>':'')+
  (next==='/checkout'?'<p class="hint">Entre para concluir a compra. Os produtos continuam no carrinho.</p>':'')+(team&&ctx.user?.role==='customer'?'<p class="note">'+(adminOnly?'Use sua conta de administrador.':'Use uma conta de funcionário ou administrador.')+'</p>':'')+
  (errors[params.get('erro')]?'<p class="error">'+errors[params.get('erro')]+'</p>':'')+'<form id="loginform">'+(bootstrap&&!info.owner?field('Chave de ativação','key',{type:'password',value:activation,extra:'autocomplete="off" minlength="32"'}):'')+((reg||bootstrap)?field('Nome','name',{extra:'autocomplete="name" minlength="2" maxlength="100"'}):'')+
  field('E-mail','email',{type:'email',value:bootstrap?info.email:'',extra:'autocomplete="username" maxlength="254"'})+field('Senha','password',{type:'password',extra:(reg||bootstrap?'minlength="10" autocomplete="new-password"':'autocomplete="current-password"')+' maxlength="128"'})+
  (reg||bootstrap?'<p class="hint">Escolha uma senha com pelo menos 10 caracteres.</p>':'')+errBox+'<button class="btn wide">'+(bootstrap?'Ativar conta administrativa':reg?'Criar conta':'Entrar')+' '+icon('right')+'</button></form>'+
  (!team?'<div class="divider">ou</div>'+(ctx.store.google?'<a class="btn google wide" href="/auth/google?next='+encodeURIComponent(next)+'"><b aria-hidden="true">G</b> Continuar com Google</a>':'<button class="btn google wide" disabled><b aria-hidden="true">G</b> Continuar com Google</button><p class="hint">Esta opção aguarda a configuração do Google pela loja.</p>'):'')+
  (bootstrap?'<p class="hint"><a class="link" href="/equipe">Já tenho acesso à equipe</a></p>':'')+'</section></div>';
  ctx.main.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;draw();});
  const f=$('#loginform');f.onsubmit=async e=>{e.preventDefault();const btn=$('button',f);btn.disabled=true;feedback(f,'');try{await api('auth/'+mode,{...formData(f),team,adminOnly});location.assign(next);}catch(err){feedback(f,err.message);btn.disabled=false;}};
 }draw();
}
export async function checkout(ctx){
 const rows=ctx.lines();
 if(!rows.length){ctx.main.innerHTML=shell('Finalizar compra','<div class="empty"><h2>Seu carrinho está vazio</h2><a class="btn" href="/catalogo">Ver catálogo</a></div>');return;}
 if(!ctx.user){location.replace('/conta?next=%2Fcheckout');return;}
 if(rows.some(v=>!v.p||v.qty>v.p.stock)){ctx.main.innerHTML=shell('Finalizar compra','<div class="note">O estoque mudou. <a href="/carrinho" class="plain">Ajustar carrinho</a></div>');return;}
 const s=ctx.store.settings,subtotal=rows.reduce((v,l)=>v+(l.p.sale??l.p.price)*l.qty,0);
 ctx.main.innerHTML=shell('Finalizar compra',heading('Finalizar compra')+(s.live?'':'<p class="note"><strong>Pedido de teste.</strong> A loja está em demonstração. Use dados fictícios de entrega. Nenhum valor será cobrado.</p>')+
 '<form id="checkout"><div class="split"><div class="stack"><section class="panel"><h2>Quem recebe</h2><div class="two">'+field('Nome completo','receiver',{value:ctx.user.name,extra:'autocomplete="name" minlength="2" maxlength="100"'})+field('Telefone com DDD','phone',{type:'tel',extra:'autocomplete="tel" minlength="10" maxlength="25"'})+'</div></section>'+
 '<section class="panel"><h2>Como deseja receber?</h2><label class="radio"><input type="radio" name="mode" value="pickup" checked> Retirada na loja · grátis</label><p class="hint" id="pickup">'+esc(s.address)+'</p><label class="radio"><input type="radio" name="mode" value="delivery"> Entrega no endereço</label>'+
 '<fieldset id="address" hidden disabled><legend>Endereço de entrega</legend><div class="ship-form">'+field('CEP','cep',{extra:'autocomplete="postal-code" inputmode="numeric" pattern="[0-9]{5}-?[0-9]{3}" maxlength="9" placeholder="00000-000"'})+'<button type="button" class="outline" id="quote-btn">Calcular</button></div><p class="hint" role="status" id="quote-result">Informe o CEP para calcular o frete.</p>'+
 field('Rua ou avenida','street',{extra:'autocomplete="address-line1" minlength="2" maxlength="110"'})+'<div class="two">'+field('Número','number',{extra:'maxlength="14"'})+field('Complemento','extra',{required:false,extra:'maxlength="80"'})+field('Bairro','district',{extra:'minlength="2" maxlength="70"'})+field('Cidade','city',{extra:'autocomplete="address-level2" minlength="2" maxlength="70"'})+'</div>'+field('Estado (UF)','state',{extra:'minlength="2" maxlength="2" placeholder="PR" autocomplete="address-level1"'})+'</fieldset></section>'+
 '<section class="panel"><h2>Pagamento</h2><label class="radio"><input type="radio" name="method" value="receipt" checked><span id="method-label"></span></label>'+(ctx.store.pix?'<label class="radio"><input type="radio" name="method" value="pix"> Pix Copia e Cola</label><p class="hint">O código aparece depois da confirmação do pedido.</p>':'')+'</section></div>'+
 '<aside class="panel summary"><h2>Resumo do pedido</h2>'+rows.map(l=>'<div class="sumline"><span>'+l.qty+' × '+esc(l.p.name)+'</span><b>'+brl(l.qty*(l.p.sale??l.p.price))+'</b></div>').join('')+'<div class="sumline"><span>Subtotal</span><b>'+brl(subtotal)+'</b></div><div class="sumline"><span>Frete</span><b id="fee"></b></div><div class="sumline total"><span>Total</span><b id="total"></b></div>'+errBox+'<button id="place" class="btn wide">'+icon('lock')+' '+(s.live?'Confirmar pedido':'Confirmar pedido de teste')+'</button></aside></div></form>');
 const f=$('#checkout'),fieldset=$('#address'),btn=$('#place'),msg=$('#quote-result');
 let rule=null,revision=0,busy=false,attempt=null;
 const isDelivery=()=>f.elements.mode.value==='delivery';
 function update(){
  const d=isDelivery();fieldset.hidden=!d;fieldset.disabled=!d;$('#pickup').hidden=d;$('#method-label').textContent=d?'Pagar ao receber a entrega':'Pagar na retirada';
  $('#fee').textContent=d?(rule?brl(rule.fee):'A calcular'):'Grátis';$('#total').textContent=d&&!rule?'A calcular':brl(subtotal+(d?rule.fee:0));btn.disabled=busy||(d&&!rule);
 }
 f.querySelectorAll('[name=mode]').forEach(el=>el.onchange=update);update();
 f.elements.cep.oninput=()=>{revision++;rule=null;msg.textContent='Calcule o frete para este CEP.';update();};
 $('#quote-btn').onclick=async()=>{if(!f.elements.cep.reportValidity())return;const n=++revision;rule=null;msg.textContent='Consultando…';update();
  try{const value=await api('shipping?cep='+encodeURIComponent(f.elements.cep.value));if(n!==revision)return;rule=value;msg.textContent=rule.name+' • '+brl(rule.fee)+' • até '+rule.days+' dia(s) úteis.';}
  catch(err){if(n===revision)msg.textContent=err.message;}finally{if(n===revision)update();}};
 f.onsubmit=async e=>{
  e.preventDefault();if(busy||isDelivery()&&!rule)return;busy=true;update();feedback(f,'');
  const v=formData(f),d=isDelivery(),data={demo:!s.live,receiver:v.receiver,phone:v.phone,mode:v.mode,method:v.method,items:rows.map(l=>({id:l.id,qty:l.qty,unit:l.p.sale??l.p.price})),total:subtotal+(d?rule.fee:0),rule:d?rule.id:null,days:d?rule.days:0,address:d?Object.fromEntries(['cep','street','number','extra','district','city','state'].map(k=>[k,v[k]||''])):null};
  const payload=new TextEncoder().encode(ctx.user.id+JSON.stringify(data));const fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',payload)),x=>x.toString(16).padStart(2,'0')).join('');
  try{attempt=JSON.parse(sessionStorage.getItem('mdp.attempt'))||attempt;}catch{}
  if(attempt?.fingerprint!==fingerprint)attempt={fingerprint,key:crypto.randomUUID()};try{sessionStorage.setItem('mdp.attempt',JSON.stringify(attempt));}catch{}
  try{const order=await api('orders',{...data,key:attempt.key});ctx.clear();location.assign('/conta?pedido='+encodeURIComponent(order.id));}
  catch(err){busy=false;update();feedback(f,err.message);if(err.status===401)location.assign('/conta?next=%2Fcheckout');if(err.status===409&&!$('#revisar')){const a=document.createElement('a');a.id='revisar';a.className='plain';a.href='/carrinho';a.textContent='Revisar carrinho e valores';btn.after(a);}}
 };
}
function orderCard(o,team){
 const actions=[],next={received:'preparing',preparing:o.mode==='pickup'?'ready':'sent',ready:'completed',sent:'completed'};
 if(team&&o.status!=='cancelled'&&!o.paid)actions.push(['paid','Confirmar pagamento']);
 if(team&&next[o.status]&&(o.method!=='pix'||o.paid)&&(next[o.status]!=='completed'||o.paid))actions.push([next[o.status],'Marcar como '+states[next[o.status]].toLowerCase()]);
 if(!o.paid&&(o.status==='received'||(team&&['preparing','ready'].includes(o.status))))actions.push(['cancelled','Cancelar pedido']);
 return '<details class="order" '+(o.id===params.get('pedido')?'open':'')+'><summary>Pedido #'+esc(o.id.slice(0,8).toUpperCase())+' · '+brl(o.subtotal+o.fee)+' <span class="badge">'+esc(states[o.status])+'</span>'+(o.demo?' <span class="badge">Teste</span>':'')+'</summary><p class="hint">'+esc(new Date(o.created*1000).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}))+' · Horário de Brasília</p>'+
 '<p><b>'+(o.mode==='pickup'?'Retirada na loja':'Entrega')+'</b> · '+esc(o.address)+'</p><p>Recebedor: '+esc(o.receiver)+' · '+esc(o.phone)+(team?' · '+esc(o.email):'')+'</p><ul>'+o.items.map(l=>'<li>'+l.qty+' × '+esc(l.name)+' · '+brl(l.unit*l.qty)+'</li>').join('')+'</ul><p>Frete: '+brl(o.fee)+(o.mode==='delivery'?' · até '+o.days+' dia(s) úteis':'')+'</p><p>Pagamento: '+(o.method==='pix'?'Pix':'No recebimento')+' · '+(o.paid?'Confirmado':o.status==='cancelled'?'Pedido cancelado':'Aguardando confirmação')+'</p>'+
 (o.method==='pix'&&!team&&!o.paid&&o.status!=='cancelled'?'<p>Confira o favorecido e o valor no aplicativo do banco.</p><code class="pixcode">'+esc(o.pix)+'</code><button type="button" class="plain" data-copy>Copiar código Pix</button>':'')+
 '<div class="actions">'+actions.map(([action,label])=>'<button type="button" class="outline" data-order="'+esc(o.id)+'" data-action="'+action+'">'+label+'</button>').join('')+'</div></details>';
}
export async function ordersList(root,team=false,page=1){
 const prefix=team?'team/orders':'orders';const result=await api(prefix+'?page='+page);
 root.innerHTML='<div class="stack">'+(result.orders.length?result.orders.map(o=>orderCard(o,team)).join(''):'<div class="empty"><h2>Ainda não há pedidos</h2>'+(team?'':'<a class="btn" href="/catalogo">Ver catálogo</a>')+'</div>')+'</div><div class="actions sectiongap">'+(page>1?'<button class="outline" data-page="'+(page-1)+'">Anteriores</button>':'')+(result.more?'<button class="outline" data-page="'+(page+1)+'">Próximos</button>':'')+'</div>';
 root.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>ordersList(root,team,+b.dataset.page).catch(e=>toast(e.message)));
 root.querySelectorAll('[data-copy]').forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(b.previousElementSibling.textContent);toast('Código Pix copiado.');}catch{toast('Selecione e copie o código exibido.');}});
 root.querySelectorAll('[data-order]').forEach(b=>b.onclick=async()=>{const a=b.dataset.action,id=b.dataset.order;
  if(a==='paid'&&!confirm('Você conferiu o recebimento integral do pagamento?'))return;
  if(a==='cancelled'&&!confirm('Cancelar o pedido e devolver os produtos ao estoque?'))return;
  b.disabled=true;try{await api(team?'team/orders/'+id:'orders/'+id+'/cancel',{action:a});await ordersList(root,team,page);toast('Pedido atualizado.');}catch(err){b.disabled=false;toast(err.message);}
 });return result;
}
export async function myOrders(ctx){
 const u=ctx.user;ctx.main.innerHTML=shell('Minha conta',heading('Minha conta')+'<div class="between"><div><strong>'+esc(u.name)+'</strong><p class="hint">'+esc(u.email)+'</p></div><button class="outline" id="logout">Sair</button></div>'+
 (['staff','admin'].includes(u.role)?'<a class="link" href="/equipe">Abrir área da equipe '+icon('right')+'</a>':'')+'<p id="confirmation" class="ok" role="status" hidden></p><h2 class="title2 sectiongap">Meus pedidos</h2><section id="orders"></section>'+
 '<details class="panel"><summary>Alterar senha</summary><form id="password">'+field('Senha atual','current',{type:'password',extra:'autocomplete="current-password"'})+field('Nova senha','password',{type:'password',extra:'autocomplete="new-password" minlength="10" maxlength="128"'})+errBox+'<button class="btn">Salvar nova senha</button></form></details>');
 $('#logout').onclick=async()=>{try{await api('auth/logout',{});location.assign('/');}catch(err){toast(err.message);}};
 const f=$('#password');f.onsubmit=async e=>{e.preventDefault();try{await api('auth/password',formData(f));f.reset();feedback(f,'');toast('Senha atualizada.');}catch(err){feedback(f,err.message);}};
 const result=await ordersList($('#orders'));const order=result.orders.find(o=>o.id===params.get('pedido'));
 if(order){const el=$('#confirmation');el.hidden=false;el.textContent='Pedido '+(order.demo?'de teste ':'')+'#'+order.id.slice(0,8).toUpperCase()+' registrado.';}
}
