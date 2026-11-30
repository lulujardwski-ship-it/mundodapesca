import assert from 'node:assert/strict';
import {once} from 'node:events';
import {chromium} from 'playwright';
import {appServer,openDB} from '../local/runtime.mjs';
import {newMember} from '../src/auth.mjs';
const db=openDB(':memory:'),server=appServer({DB:db}),browser=await chromium.launch({headless:true});
try{
 const ready=once(server,'listening');server.listen(0,'127.0.0.1');await ready;
 const base='http://127.0.0.1:'+server.address().port;
 await newMember(db,{name:'Admin teste',email:'admin@example.test',password:'Senha de teste 536'},'admin');
 const page=await browser.newPage({viewport:{width:1365,height:900}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);await page.getByRole('heading',{name:/Aqui começa/i}).waitFor();assert.equal(await page.locator('.category').count(),6);
 await page.getByRole('link',{name:'Explorar catálogo'}).click();
 await page.getByRole('button',{name:'Adicionar Isca Lambari Meia-Água 7 cm ao carrinho'}).click();
 await page.getByRole('link',{name:'Carrinho, 1 itens'}).click();await page.getByRole('link',{name:'Finalizar compra'}).click();await page.getByRole('button',{name:'Cadastre-se'}).click();
 await page.getByLabel('Nome',{exact:true}).fill('Cliente teste');await page.getByLabel('E-mail',{exact:true}).fill('cliente@example.test');await page.getByLabel('Senha',{exact:true}).fill('Senha de teste 951');
 await page.getByRole('button',{name:'Criar conta',exact:true}).click();await page.waitForURL('**/checkout');await page.getByLabel('Telefone com DDD').fill('41988888888');
 await page.getByLabel('Entrega no endereço').check();await page.getByLabel('CEP',{exact:true}).fill('83411000');await page.getByRole('button',{name:'Calcular',exact:true}).click();
 await page.locator('#quote-result').filter({hasText:'14,90'}).waitFor();await page.getByLabel('Rua ou avenida').fill('Rua de Teste');await page.getByLabel('Número',{exact:true}).fill('14');await page.getByLabel('Bairro').fill('Centro');await page.getByLabel('Cidade').fill('Colombo');await page.getByLabel('Estado (UF)').fill('PR');
 await page.getByRole('button',{name:'Confirmar pedido de teste'}).click();await page.locator('#confirmation').filter({hasText:'registrado'}).waitFor();
 assert.equal(await page.getByText('Abrir área da equipe').count(),0);
 await page.getByRole('button',{name:'Sair',exact:true}).click();await page.waitForURL(base+'/');
 await page.goto(base+'/equipe');await page.getByLabel('E-mail',{exact:true}).fill('admin@example.test');await page.getByLabel('Senha',{exact:true}).fill('Senha de teste 536');
 await page.getByRole('button',{name:'Entrar',exact:true}).click();await page.getByRole('button',{name:'Novo produto'}).click();
 await page.getByLabel('Nome do produto').fill('Vara do navegador');await page.getByLabel('Descrição').fill('Produto cadastrado pelo navegador.');await page.getByLabel('Preço normal (R$)').fill('40,90');await page.getByLabel('Quantidade em estoque').fill('10');
 await page.getByRole('button',{name:'Salvar',exact:true}).click();await page.locator('td').filter({hasText:'Vara do navegador'}).waitFor();
 await page.getByRole('button',{name:'Pedidos',exact:true}).click();await page.locator('details.order summary').click();
 await page.getByRole('button',{name:'Marcar como em separação'}).click();await page.locator('summary').filter({hasText:'Em separação'}).waitFor();
 await page.setViewportSize({width:375,height:812});
 for(const path of ['/','/catalogo','/loja','/produto/isca-lambari','/conta']){
  await page.goto(base+path);await page.locator('main[aria-busy="false"]').waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'Tela móvel em '+path);
 }
 assert.deepEqual(errors,[]);console.log('Chromium: cadastro, entrega, atualização de pedido, painel e layout móvel OK.');
}finally{await browser.close();if(server.listening)await new Promise(r=>server.close(r));db.close();}
