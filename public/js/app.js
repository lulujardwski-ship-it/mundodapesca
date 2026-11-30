import {$,esc,cats,brl,icon,img,card,price,api,field,heading,shell,shipForm,bindShip,toast} from './ui.js';
import {account,checkout,myOrders} from './cliente.js';
const main=$('#principal'),url=new URL(location.href),params=url.searchParams,path=url.pathname.replace(/\/+$/,'')||'/';
let store,user,cart=[];
try{const data=JSON.parse(localStorage.getItem('mdp.cart.v1')||'[]');if(Array.isArray(data))cart=data.filter(x=>x&&typeof x.id==='string'&&Number.isInteger(x.qty)&&x.qty>0&&x.qty<=99).slice(0,40);}catch{}
function count(){const n=cart.reduce((s,v)=>s+v.qty,0);$('#count').textContent=n;$('#cart-link').setAttribute('aria-label','Carrinho, '+n+' itens');}
function persist(){try{localStorage.setItem('mdp.cart.v1',JSON.stringify(cart));sessionStorage.removeItem('mdp.attempt');}catch{}count();}
const lines=()=>cart.map(v=>({...v,p:store.products.find(p=>p.id===v.id)}));
function adjust(id,change,notify=true){
 const p=store.products.find(v=>v.id===id),current=cart.find(v=>v.id===id),qty=(current?.qty??0)+change;
 if(change>0&&(!p||qty>Math.min(99,p.stock)))return toast('Quantidade indisponível no estoque.');
 if(qty<=0)cart=cart.filter(v=>v.id!==id);else if(current)current.qty=qty;else if(cart.length<40)cart.push({id,qty});else return toast('Limite de 40 produtos diferentes.');
 persist();if(notify)toast('Produto adicionado ao carrinho.');
}
const products=items=>'<div class="products">'+items.map(card).join('')+'</div>';
function home(){
 const cat=Object.entries(cats).map(([k,v])=>'<a class="category" href="/catalogo?cat='+k+'"><span class="cat-photo"><img src="/img/'+k+'.webp" alt=""></span><span class="cat-name">'+v+icon('ne')+'</span></a>').join('');
 const picks=[...store.products.filter(p=>p.sale),...store.products.filter(p=>!p.sale)].slice(0,4);
 main.innerHTML='<section class="hero"><div class="wrap"><span class="eyebrow">Pesca esportiva</span><h1>Aqui começa<br><em>sua pescaria.</em></h1><p>Varas, carretilhas e iscas para montar seu conjunto e voltar à água.</p><div class="actions"><a href="/catalogo" class="btn gold">Explorar catálogo '+icon('right')+'</a><a class="link" href="/catalogo?ofertas=1">Ver ofertas '+icon('ne')+'</a></div></div></section>'+
 '<div class="services"><div class="wrap"><a href="/loja#entrega">'+icon('truck')+' Frete por CEP</a><a href="/loja#retirada">'+icon('shop')+' Retirada em Colombo</a><a href="/conta">'+icon('box')+' Acompanhe seu pedido</a></div></div>'+
 '<section class="wrap homeblock"><div class="section-head"><h2>Compre por categoria</h2><a class="link" href="/catalogo">Ver todas '+icon('right')+'</a></div><div class="categories">'+cat+'</div></section>'+
 (picks.length?'<section class="wrap homeblock"><div class="section-head"><h2>Destaques da loja</h2><a class="link" href="/catalogo">Ver catálogo '+icon('right')+'</a></div>'+products(picks)+'</section>':'')+
 '<section class="wrap location"><div><span class="eyebrow">Loja física</span><h2>Retire em Colombo</h2><p>Compre online e passe na loja quando seu pedido estiver pronto para retirada.</p><a class="outline" href="/loja">Conhecer a loja '+icon('ne')+'</a></div><img loading="lazy" src="/img/loja-colombo.webp" alt="Fachada da Mundo da Pesca em Colombo"></section>';
}
const norm=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function catalog(){
 const category=Object.hasOwn(cats,params.get('cat'))?params.get('cat'):'',offers=params.get('ofertas')==='1',q=(params.get('q')||'').trim(),sort=params.get('ordem')||'',max=Number(params.get('ate')||0);
 const link=(k,v)=>{const par=new URLSearchParams(params);if(v)par.set(k,v);else par.delete(k);return '/catalogo?'+par.toString();};
 const title=q?'Busca por “'+q+'”':offers?'Ofertas de pesca':category?cats[category]:'Catálogo de pesca';
 const items=store.products.filter(p=>(!category||category===p.category)&&(!offers||p.sale)&&(!max||(p.sale??p.price)<=max*100)&&(!q||norm(p.name+' '+cats[p.category]+' '+p.description).includes(norm(q))));
 if(sort==='menor'||sort==='maior')items.sort((a,b)=>((a.sale??a.price)-(b.sale??b.price))*(sort==='menor'?1:-1));if(sort==='nome')items.sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
 const filter=(label,k,v,active)=>'<a class="pill '+(active?'active':'')+'" href="'+esc(link(k,v))+'">'+esc(label)+'</a>';
 const options=(o,v)=>Object.entries(o).map(([key,s])=>'<option value="'+key+'" '+(String(v)===key?'selected':'')+'>'+s+'</option>').join('');
 main.innerHTML=shell('Catálogo',heading(title)+'<div class="chips">'+filter('Todas','cat','',!category)+Object.entries(cats).map(([k,v])=>filter(v,'cat',k,category===k)).join('')+filter('Ofertas','ofertas',offers?'':'1',offers)+'</div><div class="sortrow"><span>'+items.length+' produto(s)</span><div class="row"><label>Preço <select id="budget" class="sortselect">'+options({'0':'Qualquer valor','50':'Até R$ 50','100':'Até R$ 100','250':'Até R$ 250','500':'Até R$ 500'},max)+'</select></label><label>Ordenar <select id="sort" class="sortselect">'+options({'':'Destaques',menor:'Menor preço',maior:'Maior preço',nome:'Nome A–Z'},sort)+'</select></label></div></div>'+
 (items.length?products(items):'<div class="empty"><h2>Nenhum produto encontrado</h2><p>Tente outro termo ou remova os filtros.</p><a class="outline" href="/catalogo">Limpar filtros</a></div>'));
 $('#sort').onchange=e=>location.assign(link('ordem',e.target.value));$('#budget').onchange=e=>location.assign(link('ate',+e.target.value||''));$('.search input').value=q;
}
function product(){
 const p=store.products.find(v=>v.id===path.split('/').pop());
 if(!p){main.innerHTML=shell('Produto','<div class="empty"><h2>Produto indisponível</h2><a class="btn" href="/catalogo">Voltar ao catálogo</a></div>');return;}
 document.title=p.name+' | Mundo da Pesca';
 main.innerHTML=shell(p.name,'<div class="split"><div class="detail-photo">'+img(p)+'</div><section class="detailcopy"><a class="smallcap" href="/catalogo?cat='+p.category+'">'+esc(cats[p.category])+'</a><h1>'+esc(p.name)+'</h1><div class="price">'+price(p)+'</div><p>'+esc(p.description)+'</p><p class="hint">'+(p.stock?p.stock+' unidade(s) em estoque':'Produto esgotado')+'</p><div class="actions">'+field('Quantidade','qty',{type:'number',value:1,extra:'min="1" max="'+Math.min(99,p.stock)+'"'})+'<button class="btn" id="add-detail" '+(p.stock?'':'disabled')+'>'+icon('bag')+' Adicionar ao carrinho</button></div><hr>'+shipForm()+'</section></div>');
 $('#add-detail').onclick=()=>{const q=$('[name=qty]');if(q.reportValidity())adjust(p.id,q.valueAsNumber);};bindShip(main);
}
function cartPage(){
 const rows=lines(),sum=rows.reduce((n,v)=>n+(v.p?(v.p.sale??v.p.price)*v.qty:0),0),invalid=rows.some(v=>!v.p||v.qty>v.p.stock);
 const step=(v,d,label,cls='')=>'<button class="'+cls+'" data-step="'+d+'" data-id="'+esc(v.id)+'" aria-label="'+esc(label)+'">'+(d===-1?'−':d===1?'+':'Remover')+'</button>';
 main.innerHTML=shell('Carrinho',heading('Meu carrinho')+(rows.length?'<div class="split"><section class="panel">'+rows.map(v=>'<div class="cartrow"><div class="mini">'+(v.p?img(v.p):icon('box'))+'</div><div><strong>'+esc(v.p?.name||'Produto indisponível')+'</strong><div><span class="qty">'+step(v,-1,'Diminuir quantidade')+'<output>'+v.qty+'</output>'+step(v,1,'Aumentar quantidade')+'</span>'+step(v,-99,'Remover produto','plain')+'</div>'+(!v.p||v.qty>v.p.stock?'<small class="error">Estoque insuficiente</small>':'')+'</div><b>'+(v.p?brl((v.p.sale??v.p.price)*v.qty):'—')+'</b></div>').join('')+'<p class="hint"><a class="link" href="/catalogo">Continuar comprando '+icon('right')+'</a></p></section><aside class="panel summary"><h2>Resumo do carrinho</h2><div class="sumline"><span>Subtotal</span><b>'+brl(sum)+'</b></div><hr>'+shipForm()+'<p class="hint">A retirada na loja é gratuita.</p>'+(invalid?'<p class="note">Ajuste os itens indisponíveis para continuar.</p>':'<a class="btn wide" href="/checkout">'+icon('lock')+' Finalizar compra</a>')+'</aside></div>':'<div class="empty">'+icon('bag')+'<h2>Seu carrinho está vazio</h2><p>Escolha um equipamento para começar.</p><a class="btn" href="/catalogo">Explorar catálogo</a></div>'));
 main.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>{adjust(b.dataset.id,+b.dataset.step,false);cartPage();});bindShip(main);
}
function loja(){
 const s=store.settings,map='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent('Mundo da Pesca '+s.address),num=s.phone.replace(/\D/g,'');
 main.innerHTML=shell('Loja em Colombo',heading('Loja em Colombo')+'<div class="split"><section class="panel locpanel" id="retirada"><img class="shelfphoto" src="/img/fachada.webp" alt="Entrada e letreiro da Mundo da Pesca em Colombo"><h2>Retirada na loja</h2><p>'+esc(s.address)+'</p><p>Escolha a retirada no checkout. Aguarde o status “Pronto para retirada” em Meus pedidos e apresente o número do pedido no balcão.</p><div class="actions"><a href="'+esc(map)+'" target="_blank" rel="noopener" class="btn">'+icon('pin')+' Ver no mapa</a><a class="outline" href="tel:+'+(num.length>11?num:'55'+num)+'">'+icon('phone')+' '+esc(s.phone)+'</a></div></section><section class="panel" id="entrega"><h2>Entrega por CEP</h2><p class="hint">Consulte o valor e o prazo para o seu endereço.</p>'+shipForm()+'</section></div>');bindShip(main);
}
function privacy(){main.innerHTML=shell('Privacidade',heading('Privacidade')+'<div class="panel"><h2>Dados usados na compra</h2><p>A loja utiliza nome, e-mail, telefone e informações do pedido para identificar o cliente e atender à compra. O endereço é solicitado quando você escolhe entrega.</p><p>O acesso Google compartilha o identificador da conta, nome e e-mail confirmado. Um cookie mantém a sessão e o navegador guarda os itens do carrinho.</p><p>A equipe autorizada consulta os pedidos para separar os produtos e organizar a entrega ou retirada. Fale com a <a href="/loja" class="plain">loja em Colombo</a> para tratar dos seus dados.</p></div>');}
for(const place of document.querySelectorAll('[data-i]'))place.outerHTML=icon(place.dataset.i);
count();main.addEventListener('click',e=>{const b=e.target.closest('[data-add]');if(b&&store)adjust(b.dataset.add,1);});
async function start(){
 const [s,me]=await Promise.all([api('store'),api('me')]);store=s;user=me.user;
 if(user)$('#account-name').textContent=user.name.split(' ')[0];
 const ctx={main,store,user,lines,clear:()=>{cart=[];persist();}};
 const titles={'/catalogo':'Catálogo','/conta':'Minha conta','/carrinho':'Carrinho','/checkout':'Finalizar compra','/equipe':'Equipe','/admin':'Administração','/loja':'Loja em Colombo'};
 if(titles[path])document.title=titles[path]+' | Mundo da Pesca';
 if(path==='/')home();else if(path==='/catalogo')catalog();else if(path.startsWith('/produto/'))product();else if(path==='/carrinho')cartPage();else if(path==='/loja')loja();else if(path==='/privacidade')privacy();
 else if(path==='/checkout')await checkout(ctx);else if(path==='/conta')user?await myOrders(ctx):await account(ctx);
 else if(['/admin','/equipe','/equipe/ativar'].includes(path)){if(path==='/equipe/ativar'||!user||user.role==='customer'||(path==='/admin'&&user.role!=='admin'))await account(ctx,true,path==='/equipe/ativar',path==='/admin');else{const {team}=await import('./equipe.js');await team(ctx);}}
 else{main.innerHTML=shell('Página','<div class="empty"><h2>Página não encontrada</h2><a class="btn" href="/">Início</a></div>');}
 main.setAttribute('aria-busy','false');if(['#retirada','#entrega'].includes(location.hash))document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
start().catch(e=>{main.setAttribute('aria-busy','false');main.innerHTML=shell('Loja','<div class="empty"><h2>Não foi possível abrir a loja</h2><p>'+esc(e.message)+'</p><button class="outline" id="retry">Tentar novamente</button></div>');$('#retry').onclick=()=>location.reload();});
