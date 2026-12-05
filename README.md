## Cozinha Inteligente

Sistema web para controle de entradas, saidas, estoque e cadastros de uma cozinha.

## Onde encontrar o sistema

O sistema fica neste projeto:

```text
cozinha-app/
```

O arquivo principal da aplicacao e:

```text
index.html
```

As telas ficam em:

```text
assets/pages/
```

Principais telas:

- `assets/pages/dashboard.js`: tela inicial.
- `assets/pages/entradas.js`: registro de entradas de alimentos.
- `assets/pages/saidas.js`: registro de saidas para cozinhas ou doacoes.
- `assets/pages/estoque.js`: visualizacao do estoque atual.
- `assets/pages/cadastros.js`: cadastro de fornecedores, doadores, destinos e beneficiados.
- `assets/pages/relatorio.js`: area de relatorios.

## Como executar

O sistema roda em um computador da cozinha, que funciona como servidor.
Os outros aparelhos (celulares, notebooks) acessam pelo navegador, pela rede Wi-Fi.
Nao ha custo: nao e preciso contratar servidor.

1. Baixe ou clone este repositorio no computador da cozinha.
2. No Windows, de duplo clique em `abrir.bat`. Ou rode `npm start` no terminal (veja abaixo).
3. Deixe a janela do servidor aberta enquanto o sistema estiver em uso.

Abrir o `index.html` direto por duplo clique nao funciona mais, porque os dados
ficam no servidor.

## O que precisa ter instalado

Para rodar com servidor local, e necessario ter:

- Node.js instalado.
- npm instalado.
- Navegador atualizado, como Chrome, Edge ou Firefox.
- Conexao com a internet para carregar Bootstrap e SheetJS via CDN.

As dependencias do projeto ficam no `package.json`.

## Como rodar com servidor local

Abra o terminal dentro da pasta do projeto:

```bash
cd c:\xampp\htdocs\cozinha-app
```

Instale as dependencias:

```bash
npm install
```

Inicie o servidor:

```bash
npm start
```

Depois acesse no navegador:

```text
http://localhost:3000/
```

Ao iniciar, o terminal mostra tambem os enderecos para os outros aparelhos, por exemplo:

```text
Outros aparelhos na mesma rede Wi-Fi:
  http://192.168.0.10:3000
```

## Acesso de outros aparelhos

1. O celular ou notebook precisa estar na mesma rede Wi-Fi do computador da cozinha.
2. Abra no navegador o endereco mostrado no terminal (ex.: `http://192.168.0.10:3000`).
3. Na primeira vez, o Windows pode perguntar se o Node.js pode usar a rede.
   Marque **Redes privadas** e clique em **Permitir**.
4. Se o endereco mudar quando o roteador reiniciar, veja o novo no terminal. Para ele
   ficar fixo, configure um IP reservado para o computador no roteador.

O login, os perfis e a senha de confirmacao sao conferidos no servidor. Por isso o
login funciona por IP da rede, sem precisar de HTTPS.

### Acesso de fora da cozinha (opcional, gratuito)

Para acessar fora da rede da cozinha, use um tunel gratuito em vez de abrir portas no roteador:

- **Tailscale** (plano gratuito): instale no computador da cozinha e nos aparelhos das
  pessoas autorizadas. Cada aparelho acessa pelo endereco Tailscale do computador.
- **Cloudflare Tunnel** (gratuito): cria um endereco `https://...` publico que leva ao
  computador da cozinha. Qualquer pessoa com o link ve a tela de login.

Nos dois casos o computador da cozinha precisa estar ligado.

## Como usar

### Autenticação e perfis

Abra `http://localhost:3000/#/login`. Na primeira execução, use “Primeira configuração”
para criar o usuário `admin` com uma senha escolhida por você. Essa conta não é redefinida
ao iniciar o app. Novos membros podem solicitar acesso pelo link de cadastro; o administrador
aprova ou bloqueia solicitações em **Usuários**. A sessão dura até o fechamento da aba.

Administradores podem alterar dados. Edições e exclusões pedem a senha adicional `8080`;
novos registros não pedem essa confirmação. Membros têm acesso de consulta e aos relatórios.
Os relatórios permitem exportar as movimentações mostradas para Excel ou imprimir/salvar em PDF
pela função do navegador.

Login, perfis e a senha de confirmação são conferidos no servidor (`servidor/api.js`).
A senha `8080` pode ser trocada iniciando o servidor com a variável `CONFIRMACAO_ADMIN`.
A sessão expira em 12 horas e também ao reiniciar o servidor.

**Limite de segurança:** na rede local a comunicação é feita sem HTTPS. Use uma rede
Wi-Fi com senha. Para acesso de fora da cozinha, use um dos túneis indicados acima.

Na barra superior do sistema existem os atalhos principais:

- `Estoque`: mostra o saldo atual calculado pelas entradas e saidas.
- `Entradas`: registra alimentos recebidos por compra ou doacao.
- `Saidas`: registra alimentos enviados para cozinhas/destinos ou doacoes.
- `Cadastros`: cadastra fornecedores, doadores, destinos e beneficiados.
- `Relatorios`: area reservada para consultas e relatorios.

Antes de registrar entradas e saidas, e recomendado conferir a tela `Cadastros`, pois os campos de fornecedor, doador, destino e beneficiado usam essas listas.

## Dados salvos

Os dados de todos os aparelhos ficam em um unico arquivo, no computador da cozinha:

```text
dados/cozinha.json
```

- **Faca backup**: copie esse arquivo regularmente para um pendrive ou para a nuvem.
  O servidor tambem guarda a versao anterior em `dados/cozinha.json.bak`.
- Para usar outro local, inicie com a variavel `ARQUIVO_DADOS`
  (ex.: `ARQUIVO_DADOS=D:\backup\cozinha.json`).
- A pasta `dados/` nao vai para o Git.
- Na primeira execucao, o sistema cria alguns fornecedores e destinos iniciais.

### Trazer os dados da versao antiga

Antes, os dados ficavam no navegador de cada aparelho. Para nao perder o que ja foi
cadastrado no computador da cozinha:

1. Inicie o servidor novo, ainda sem criar o admin.
2. No **mesmo navegador** que era usado antes, abra `http://localhost:3000/#/login`.
3. Aparece o aviso "Este navegador tem dados da versao antiga". Clique em
   **Enviar dados deste navegador ao servidor**.
4. Entre com o mesmo usuario e senha de antes.

Isso so pode ser feito uma vez, enquanto o servidor ainda nao tem usuarios.

## Importacao de planilhas

As telas de entradas e saidas aceitam importacao de arquivos:

```text
.xlsx, .xls, .csv
```

A importacao usa a biblioteca SheetJS carregada no `index.html`.

## Estrutura resumida

```text
cozinha-app/
  index.html
  server.js            # servidor: entrega o app e a API
  servidor/
    api.js             # login, perfis e rotas de dados
    banco.js           # leitura e gravacao de dados/cozinha.json
  dados/               # criado ao iniciar (nao vai para o Git)
  package.json
  README.md
  assets/
    js/
      app.js
      db.js
      router.js
    pages/
      dashboard.js
      entradas.js
      saidas.js
      estoque.js
      cadastros.js
      relatorio.js
    services/
      estoqueService.js
    utils/
      excel.js
      importador.js
```
