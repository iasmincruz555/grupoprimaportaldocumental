# Portal Gestão | Grupoprima

Portal estático (React 18 via CDN, sem etapa de build) publicado no GitHub Pages. O código está separado em
**design** (`css/`) e **funcionalidades** (`js/`), sempre carregados pelo `index.html`.

## Estrutura

```
index.html          Casca da página: metadados, fonte, bibliotecas (CDN), <link> dos estilos e <script> dos módulos
css/                DESIGN — somente aparência, nenhuma regra de negócio
  base.css            reset mínimo e fundo da página
  login.css           login, acesso pendente, primeiro acesso, alterar senha
  portal/             portal principal, em partes por assunto (01 … 11)
  tipografia.css      legibilidade do texto (fonte Inter, linha, números); carrega por último
  modulos/            estilos próprios de Acompanhamento Documental, Análise Documental, Envio em Lote e CRM
js/                 FUNCIONALIDADE — dados, regras, serviços, ações e telas
  js/core/                núcleo (hooks do React, ícones, derivações) — 4 arquivo(s)
  js/dados/               dados de base — 3 arquivo(s)
  js/servicos/            serviços (documentos, sessão, auditoria, banco de dados) — 5 arquivo(s)
  js/assistente/          assistente (chat, consultas, interpretação de pedidos) — 8 arquivo(s)
  js/auth/                acesso, perfis, permissões e usuários — 9 arquivo(s)
  js/documentos/          documentos (prévia, ZIP, tipos, extração, versões, upload) — 11 arquivo(s)
  js/componentes/         componentes compartilhados — 1 arquivo(s)
  js/views/               telas principais — 6 arquivo(s)
  js/homologacao/         módulo Homologação — 5 arquivo(s)
  js/conferencia/         fila de conferência — 1 arquivo(s)
  js/classificacao/       classificação automática — 1 arquivo(s)
  js/sincronizacao/       sincronização com o Google Drive — 3 arquivo(s)
  js/analise-documental/  módulo Análise Documental — 3 arquivo(s)
  js/envio-lote/          módulo Envio de Documentações em Lote — 5 arquivo(s)
  js/auditoria/           tela de Auditoria — 1 arquivo(s)
  js/financeiro/          Informações Financeiras — 1 arquivo(s)
  js/termo-abertura/      Termo de Abertura de Projeto — 3 arquivo(s)
  js/crm/                 módulo CRM Comercial — 7 arquivo(s)
  js/viagens/             módulo Viagens e Despesas — 6 arquivo(s)
  js/logistica/           Informações Logísticas — 1 arquivo(s)
  js/acompanhamento/      Acompanhamento Documental — 1 arquivo(s)
  js/app/                 componente raiz do portal (menu, estado, roteamento) — 1 arquivo(s)
  js/main.js              ponto de entrada: monta o React depois que a fonte carrega
```

## Tipografia

Texto em **Inter** (`--fonte-texto`, definida em `css/base.css`); títulos e números grandes em **Archivo** (identidade Grupoprima).
Nenhum texto abaixo de 12px; corpo em 14px. Para mudar a fonte do portal inteiro, altere só `--fonte-texto`.

## Como funciona o carregamento

Não há `import`/`export` nem bundler: cada arquivo de `js/` é um script clássico e todos compartilham o mesmo
escopo global. Por isso **a ordem das tags `<script>` no `index.html` importa** (de baixo nível para cima:
núcleo → dados → serviços → telas → app → `main.js`). A mesma regra vale para os `<link>` em `css/`: a ordem
mantém a cascata do CSS original.

## Como publicar (GitHub Pages)

1. Envie **a pasta inteira** (`index.html`, `css/`, `js/`, `.nojekyll`) para o repositório — não apenas o `index.html`.
2. Em Settings → Pages, aponte para a branch/pasta onde o `index.html` está na raiz.
3. Para forçar o navegador a baixar a versão nova, troque o valor de `?v=` nas tags do `index.html`
   (busca e substituição em um único passo) e use Cmd+Shift+R ao testar.

## Como alterar

- **Só visual** (cores, espaçamento, responsividade): edite o arquivo correspondente em `css/`.
- **Regra, ação ou tela**: edite o arquivo do módulo em `js/` — o nome do arquivo diz o assunto.
- **Novo arquivo JS ou CSS**: crie o arquivo e registre a tag no `index.html` na posição certa da ordem.

## Backend

O servidor (Cloud Run, `grupoprima-drive-proxy`) é um projeto separado e não faz parte desta pasta.
