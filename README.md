# Mundo da Pesca • Colombo

Loja virtual da Mundo da Pesca, em Colombo (PR), com as fotos da fachada e a marca fornecidas pela loja. A vitrine tem busca, categorias, filtros de preço e ofertas, páginas de produto, carrinho e consulta de frete. Para enviar um pedido, o cliente precisa estar cadastrado e conectado.

## Abrir a loja

A [loja azul publicada](https://mundo-da-pesca-azul.lulujardwski.chatgpt.site/) tem seis produtos de demonstração e um banco próprio para cadastros e pedidos. Entre com a conta proprietária do ChatGPT para [ativar o administrador da loja azul](https://mundo-da-pesca-azul.lulujardwski.chatgpt.site/equipe/ativar). O código dessa publicação está na [branch loja-azul-privada](https://github.com/lulujardwski-ship-it/mundodapesca/tree/loja-azul-privada).

A [versão privada do endereço original](https://mundo-da-pesca-colombo.lulujardwski.chatgpt.site) começa em demonstração. Para ativar a administração nessa versão, abra [Ativar administrador](https://mundo-da-pesca-colombo.lulujardwski.chatgpt.site/equipe/ativar) com a conta proprietária do site e escolha seu e-mail e senha de equipe. Use um e-mail ainda não cadastrado como cliente. A ativação inicial só pode acontecer uma vez.

Depois, entre em **/admin**. Funcionários entram em **/equipe**. Os clientes encontram a vitrine e a própria conta. O painel e suas operações exigem a permissão de funcionário ou administrador no servidor.

| Perfil | Operações |
| --- | --- |
| Cliente | Cadastro, login, entrega ou retirada, histórico pessoal, consulta do Pix e cancelamento de pedido recebido que ainda aguarda pagamento |
| Funcionário | Cadastrar e editar produtos, enviar fotos, publicar ou ocultar itens, ajustar preço, promoção e estoque, configurar faixas de CEP, atendimentos de pedidos e confirmação de pagamento |
| Administrador | Todas as operações da equipe, criação e desativação de funcionários, redefinição de suas senhas, dados de contato, endereço de retirada e ativação das vendas reais |

## Testar uma compra

1. No catálogo, adicione um produto ao carrinho. Clique em **Finalizar compra** e faça seu cadastro. Você volta ao checkout com os itens preservados.
2. Selecione **Retirada na loja** ou **Entrega no endereço**. Para experimentar a faixa de CEP inicial de Colombo, use **83411-000** e dados fictícios. O resumo mostra o frete antes da confirmação.
3. Confirme **Pedido de teste** e abra **Minha conta → Meus pedidos**. A equipe encontra o mesmo pedido em **/equipe → Pedidos**.
4. Abra o pedido para registrar separação, saída para entrega ou liberação para retirada. Confirme o recebimento do pagamento antes de concluir. Os testes locais automatizados usam um banco descartável.

A instalação contém seis produtos, preços e estoque ilustrativos e uma faixa de entrega de exemplo. No modo de demonstração os pedidos recebem a indicação **Teste**, sem cobrança. Os pedidos de teste movimentam o estoque da instalação que está sendo usada. Antes de abrir vendas, confira as quantidades finais, substitua os exemplos em **Produtos**, revise **Fretes** e **Loja** e ative **Aceitar pedidos reais**. O acesso da hospedagem determina quem pode visitar a loja. A versão privada de revisão tem acesso apenas para o proprietário.

## Rodar no computador

Instale o Node.js 24 LTS, abra o terminal na pasta do projeto e execute:

```sh
npm start
```

Abra **http://localhost:3000**. O servidor cria o banco e prepara os itens de demonstração. O programa usa o SQLite incluído no Node. Nenhum pacote externo é necessário para iniciar a aplicação, construir o Worker ou executar os testes da API.

Para criar uma conta administrativa no banco local, abra outro terminal nessa pasta:

```sh
npm run admin -- seu@email.com "Seu nome"
```

O comando mostra a senha inicial gerada aleatoriamente. Entre em **http://localhost:3000/equipe** e troque a senha em **Minha conta**. O banco local fica em `.dados/loja.sqlite`. O banco local e o da hospedagem são independentes.

## Google e pagamentos

**Login Google.** No [Google Cloud Console](https://console.cloud.google.com/apis/credentials), crie um cliente OAuth do tipo aplicativo da Web e configure o público da tela de consentimento. Cadastre o endereço de retorno exato em cada ambiente.

| Ambiente | Retorno autorizado |
| --- | --- |
| Computador | `http://localhost:3000/auth/google/callback` |
| Versão privada deste projeto | `https://mundo-da-pesca-colombo.lulujardwski.chatgpt.site/auth/google/callback` |
| Domínio próprio | `https://SEU-DOMINIO/auth/google/callback` |

Defina **GOOGLE_CLIENT_ID** e **GOOGLE_CLIENT_SECRET** nas variáveis protegidas da hospedagem. No computador, copie `.env.example` para `.env`, preencha esses campos e reinicie o processo. A loja libera o botão quando as duas credenciais estão presentes. A primeira autenticação válida cria um cliente. Um endereço já cadastrado com senha continua usando a senha. A integração usa state, PKCE, nonce e validação do token assinado. [Guia OpenID Connect do Google](https://developers.google.com/identity/openid-connect/openid-connect)

**Pagamento no recebimento.** Disponível na entrega e na retirada. O funcionário registra a confirmação após conferir o valor recebido.

**Pix online.** Configure **PIX_KEY**, **PIX_NAME** e **PIX_CITY** no ambiente de produção e ative as vendas reais. Cada pedido Pix gera um código Copia e Cola com o total calculado no servidor e uma referência do pedido. O cliente pode voltar à própria conta para consultá-lo. A equipe confirma o crédito no banco e marca o pedido como pago. Cartão online, conciliação bancária automática e estornos automáticos ficam fora desta versão.

## Hospedagem própria

O servidor Node funciona em uma hospedagem com disco persistente. Defina **HOST**, **PORT**, **PUBLIC_ORIGIN** (origem HTTPS pública) e **DATA_DIR** (diretório do volume). Mantenha backup consistente do SQLite. O endereço em **PUBLIC_ORIGIN** deve coincidir com o domínio utilizado pelo cliente.

O projeto também gera um Cloudflare Worker com banco D1:

```sh
npx wrangler@4 login
npx wrangler@4 d1 create mundo-da-pesca
```

Coloque o identificador retornado no campo `database_id` do item `d1_databases[0]` em `wrangler.jsonc`. Preserve o nome de binding **DB**. Aplique o esquema e publique o Worker.

```sh
npx wrangler@4 d1 migrations apply DB --remote
npx wrangler@4 deploy
```

Use as variáveis e segredos do Worker para o domínio, Google e Pix. Para a primeira ativação em hospedagem própria, gere uma chave longa no seu computador com `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` e configure **ADMIN_SETUP_KEY** como segredo. Abra **/equipe/ativar**, informe a chave, escolha seu login e depois remova o segredo de ativação. As variáveis **TRUSTED_SITE_ORIGIN** e **SITE_OWNER_EMAIL** são exclusivas da versão privada hospedada em Sites, cujo gateway fornece a identidade autenticada do proprietário. Deixe essas variáveis ausentes na hospedagem própria. [Documentação D1](https://developers.cloudflare.com/d1/get-started/)

## Testes e imagens

```sh
npm test
npm run build
```

Os testes exercitam autorização, imagem de produto, estoque concorrente, repetição de checkout, frete, cancelamento e Pix. O teste de OAuth usa chaves RSA de teste e respostas simuladas do Google. O roteiro em **tests/navegador.mjs** usa o Chromium para percorrer o checkout e o painel da equipe. Para executá-lo, instale Playwright e o navegador conforme o fluxo em **.github/workflows/verificar.yml**.

A logo e as fotos da unidade foram fornecidas para este projeto. A capa e as imagens iniciais dos equipamentos são ilustrativas. A organização por departamentos e ofertas usa a [Bass Pro Shops](https://www.basspro.com/home) como referência. As licenças das fontes acompanham os arquivos em `public/fonts`.
