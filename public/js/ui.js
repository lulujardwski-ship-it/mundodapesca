export const cats={varas:'Varas',molinetes:'Molinetes',carretilhas:'Carretilhas',iscas:'Iscas',linhas:'Linhas',acessorios:'Acessórios'};
export const states={received:'Recebido',preparing:'Em separação',ready:'Pronto para retirada',sent:'Saiu para entrega',completed:'Concluído',cancelled:'Cancelado'};
export const $=(s,root=document)=>root.querySelector(s);
export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const brl=n=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(n/100);
export const formData=f=>Object.fromEntries(new FormData(f));
const shapes={
 pin:'<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',right:'<path d="M4 12h15m-6-6 6 6-6 6"/>',ne:'<path d="m6 18 12-12M8 6h10v10"/>',
 person:'<circle cx="12" cy="7" r="3.4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',bag:'<path d="M4 8h16l1 13H3L4 8Z"/><path d="M8 9V6a4 4 0 0 1 8 0v3"/>',
 grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',tag:'<path d="m3 11 9 10 9-9-10-9H4L3 11Z"/><circle cx="8" cy="8" r="1"/>',
 truck:'<path d="M2 5h12v12H2zM14 10h4l4 4v3h-8"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',shop:'<path d="M3 9h18l-2-5H5L3 9zm1 1v10h16V10M9 20v-6h6v6"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/>',
 box:'<path d="m12 2 9 5-9 5-9-5 9-5zM3 7v10l9 5 9-5V7M12 12v10"/>',lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
 plus:'<path d="M5 12h14M12 5v14"/>',chev:'<path d="m9 5 7 7-7 7"/>',close:'<path d="m5 5 14 14M19 5 5 19"/>',phone:'<path d="m4 3 4 1 2 5-2 2c1 3 2 4 5 5l2-2 5 2 1 4c-8 4-22-10-17-17Z"/>',check:'<path d="m4 12 5 5L20 6"/>'
};
export const icon=k=>'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">'+(shapes[k]||'')+'</svg>';
export function img(p){return '<img loading="lazy" '+(p.image?'class="custom" ':'')+'src="'+esc(p.image||'/img/'+p.category+'.webp')+'" alt="'+esc(p.name)+'">';}
export const price=p=>(p.sale?'<del>'+brl(p.price)+'</del> ':'')+'<strong>'+brl(p.sale??p.price)+'</strong>';
export function card(p){const href='/produto/'+encodeURIComponent(p.id);return '<article class="product"><a class="product-photo" href="'+href+'" aria-label="'+esc(p.name)+'">'+img(p)+(p.sale?'<b class="discount">−'+Math.round((1-p.sale/p.price)*100)+'%</b>':'')+'</a><div class="pcopy"><small class="smallcap">'+esc(cats[p.category])+'</small><h3><a href="'+href+'">'+esc(p.name)+'</a></h3><div class="pbottom"><div class="price">'+price(p)+'</div><button class="square" data-add="'+esc(p.id)+'" aria-label="Adicionar '+esc(p.name)+' ao carrinho" '+(p.stock?'':'disabled')+'>'+icon('plus')+'</button></div>'+(p.stock?'':'<small class="muted">Esgotado</small>')+'</div></article>';}
export function field(label,name,{type='text',value='',extra='',required=true}={}){return '<label class="field">'+esc(label)+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+(required?'required ':'')+extra+'></label>';}
export const errBox='<p class="error" role="alert" data-error hidden></p>';
export function feedback(form,msg){const b=$('[data-error]',form);if(!b){toast(msg);return;}b.textContent=msg;b.hidden=!msg;}
let timer;export function toast(s){const box=$('#toast');box.hidden=false;box.textContent=s;clearTimeout(timer);timer=setTimeout(()=>box.hidden=true,3400);}
export async function api(path,data,method){const opt=data===undefined?{credentials:'same-origin'}:{method:method||'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)};
 const r=await fetch('/api/'+path,opt);let result;try{result=await r.json();}catch{throw Error('O servidor da loja está indisponível.');}
 if(!r.ok){const e=new Error(result.error||'Operação indisponível.');e.status=r.status;throw e;}return result;}
export const heading=s=>'<h1 class="page-heading">'+esc(s)+'</h1>';
export const shell=(label,content)=>'<div class="wrap shell"><p class="crumb"><a href="/">Início</a>'+icon('chev')+esc(label)+'</p>'+content+'</div>';
export const shipForm=()=>'<form class="ship-form">'+field('CEP para entrega','cep',{extra:'inputmode="numeric" autocomplete="postal-code" maxlength="9" pattern="[0-9]{5}-?[0-9]{3}" placeholder="00000-000"'})+'<button class="outline">Calcular frete</button></form><p class="quote" role="status"></p>';
export function bindShip(root){root.querySelectorAll('.ship-form').forEach(f=>f.onsubmit=async e=>{e.preventDefault();const box=f.nextElementSibling,button=f.querySelector('button');button.disabled=true;box.textContent='Consultando…';try{const r=await api('shipping?cep='+encodeURIComponent(f.elements.cep.value));box.textContent=r.name+' · '+brl(r.fee)+' · até '+r.days+' dia(s) úteis.';}catch(err){box.textContent=err.message;}finally{button.disabled=false;}});}
