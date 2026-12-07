/* js/assistente/central-ajuda.js — Central de ajuda do assistente. */
/* =========================================================================
   CENTRAL DE AJUDA DO ASSISTENTE
   ---------------------------------------------------------------------
   Base de instruções sobre as funcionalidades REAIS do portal. Nunca
   inventa botões/menus que não existem — cada resposta referencia algo
   que de fato está implementado nas telas atuais.
   ========================================================================= */ const HELP_TOPICS =
  [
    {
      match: /historico de vers|versoes anteriores|vers[aã]o anterior/,
      answer:
        'Abra a base desejada em Empresas e escolha a categoria do documento (ex.: Societária). Quando um documento tiver mais de uma versão, aparece uma linha do tempo: a versão mais recente fica destacada como ATUAL no topo, e as anteriores aparecem como ARQUIVADA abaixo, cada uma com botões de visualizar e baixar. Há também a opção "Comparar versões" para ver o que mudou entre duas versões.',
    },
    {
      match:
        /historico de atividade|historico de usuario|auditoria|quem (acessou|baixou|visualizou)/,
      answer:
        "As ações relevantes (login, visualização, download, geração de ZIP etc.) ficam registradas em um histórico de auditoria interno, associado ao usuário que realizou a ação. No momento essa base já está sendo alimentada; uma tela dedicada de consulta com filtros por usuário, período, empresa e tipo de ação está prevista para uma etapa administrativa futura do portal.",
    },
    {
      match:
        /encontr\w+ (um )?documento|localiz\w+ documento|onde (esta|fica|encontro)/,
      answer:
        'Você pode pesquisar por empresa/CNPJ/município na busca do topo, ou simplesmente me pedir aqui no chat — por exemplo, "onde está o contrato social da filial 0011?" — que eu localizo o documento e já ofereço visualizar/baixar.',
    },
    {
      match: /visualiz\w+ (um )?documento|abrir documento/,
      answer:
        'Todo documento tem um botão "Visualizar" (abre o arquivo original em nova aba, quando o formato permite — PDF ou imagem) e um botão "Baixar". Você encontra isso tanto na página da base quanto nos cartões de documento que eu mostro aqui no chat.',
    },
    {
      match: /baix\w+ (um |varios )?document|download/,
      answer:
        'Para baixar um documento: 1. Peça o documento diretamente aqui no chat, por exemplo "me envie o cartão CNPJ da filial 0004" (ou peça vários de uma vez: "CNPJ, contrato social e alvará", ou "toda a documentação da base X"). 2. Eu localizo o(s) arquivo(s) reais na base e mostro um cartão com os botões Visualizar e Baixar (ou um botão "Baixar ZIP", se for mais de um documento). 3. Clique em Baixar para salvar o arquivo original. Também dá para baixar direto pela página Empresas, sem passar pelo chat: abra a base, encontre o documento na categoria certa e use o botão Baixar dele.',
    },
    {
      match:
        /criar? (um )?zip|gerar? (um )?zip|pasta compactad|junta\w* (todos|esses) document/,
      answer:
        'Depois que eu localizar os documentos (um pedido com vários documentos, ou "toda a documentação da base X"), ofereço um botão "Baixar ZIP". Você também pode simplesmente dizer "junta esses documentos" ou "cria um ZIP com eles" logo depois que eu mostrar os resultados, que eu reúno os mesmos documentos em um pacote organizado por categoria.',
    },
    {
      match: /usar? (os )?filtro|como filtro/,
      answer:
        'Na página Empresas há um botão "Filtros" que abre as opções de UF, Status e Categoria com documento. Quando algum filtro está ativo, isso fica visível ao lado do botão, e há sempre um atalho para "Limpar filtros".',
    },
    {
      match: /document\w+ vencid|vencimento/,
      answer:
        'O Dashboard mostra a quantidade de documentos vencidos e próximos do vencimento. Você também pode me perguntar diretamente, por exemplo "quais documentos vencem nos próximos 30 dias?" ou "quais filiais possuem documentos vencidos?".',
    },
    {
      match: /document\w+ (de )?(uma )?filial|documentos da empresa/,
      answer:
        'Abra Empresas, entre na Grupoprima Logística e clique na base desejada — você verá as categorias documentais dele. Ou me pergunte aqui: "quais documentos a filial 0011 tem?".',
    },
    {
      match:
        /status\b.*document|o que significa (atualizado|vencido|arquivad|necessita)/,
      answer:
        'Os status são objetivos e não presumem irregularidade: Atualizado (documento vigente), Próximo do vencimento, Vencido, Necessita de conferência (alguma divergência a validar), Arquivado (versão antiga) e Não identificado (data não pôde ser lida). A ausência de uma categoria não é tratada como falta — apenas como "não localizado na base".',
    },
    {
      match: /voltar? (para|pro|ao) dashboard|ir para o dashboard/,
      answer:
        "Clique em Dashboard no menu lateral (ou no ícone de menu, no mobile) a qualquer momento para voltar à visão geral.",
    },
    {
      match:
        /consultar? informa[cç][aã]o\w* da empresa|dados da empresa|informa[cç][aã]o\w* cadastra/,
      answer:
        "Abra a base desejada em Empresas — o topo da página traz CNPJ, situação cadastral, endereço, contato e data de abertura, além das categorias documentais logo abaixo.",
    },
    {
      // Adicionado em 2026-09-17 (pedido explícito da Iasmin): instrução em
      // passo a passo pra enviar documentações em lote numa homologação —
      // antes não existia nenhum tópico de ajuda sobre isso. O regex cobre
      // tanto "documentações/documentos em lote" quanto "homologação em
      // lote" (forma como a própria Iasmin se referiu ao fluxo), já que o
      // botão real da tela se chama "Envio de documentações em lote" mas
      // as pessoas tendem a chamar de "homologação em lote" no dia a dia.
      // Correção (2026-09-17, mesmo dia — testado ao vivo no portal): a
      // frase real usada ("como eu faço um envio em lote?") não menciona
      // nem "documento" nem "homologação" — só "envio em lote" mesmo, por
      // isso caía no fallback genérico. Adicionado "envio em lote"/"enviar
      // em lote" soltos como alternativa própria.
      match:
        /envi\w+ document\w* em lote|envio de document\w* em lote|lote de document|document\w* em lote|homologa[cç][aã]o em lote|envi\w+ (uma )?homologa[cç][aã]o em lote|\benvi\w* em lote\b/,
      answer:
        'Para enviar documentações em lote: 1. Vá em Homologação (menu lateral). 2. Clique no botão "Envio de documentações em lote", logo abaixo dos indicadores no topo da tela. 3. Em "Documentações necessárias", cole ou digite a lista de documentos pedidos (um por linha) — ou envie um arquivo com o pedido do cliente (PDF, Word, Excel, TXT, CSV ou imagem). 4. Em "Filiais/Bases", selecione uma ou mais bases já cadastradas. 5. Preencha o "Nome do cliente" (vai nomear a pasta final do pacote). 6. Confira os três grupos que aparecem: Documentações encontradas, Documentações não encontradas e Necessita de conferência. 7. Clique em "Baixar ZIP" para gerar o pacote com todas as bases selecionadas, organizado por base.',
    },
    {
      // Adicionado em 2026-09-17 (pedido explícito da Iasmin): instrução em
      // passo a passo pra criar/subir uma nova homologação.
      // Correção (2026-09-17, mesmo dia — testado ao vivo no portal): "subir
      // (uma )?homolog" só reconhecia o infinitivo "subir", nunca formas
      // conjugadas como "subo" ("como eu SUBO uma homologação?", a frase
      // real que a Iasmin usou) — por isso caía no fallback genérico em vez
      // de dar a resposta em passo a passo. Trocado por radicais (\w*) em
      // "subir"/"abrir" pra cobrir qualquer conjugação comum (subo, sobe,
      // suba, abro, abre...), igual já era feito em "cri\w+"/"cadastr\w+".
      match:
        /sub\w* (uma )?homolog|cri\w+ (uma )?homolog|nova homolog|abr\w* (uma )?homolog|cadastr\w+ (uma )?homolog/,
      answer:
        'Para criar uma nova homologação: 1. Vá em Homologação (menu lateral). 2. Na aba "Homologação", clique no botão "Solicite sua homologação!", no alto da tela (para nova demanda documental de um cliente já cadastrado, use a aba "Atualização de Homologação" e o botão "Solicite uma atualização!"). 3. Informe o cliente e o prazo de retorno (campos obrigatórios). 4. Em "Quais bases serão cadastradas?", selecione a(s) base(s). 5. Escolha o formato de envio: "Direto ao consultor comercial" (padrão), "E-mail do cliente" (informe o e-mail do cliente e, se quiser, e-mails em cópia) ou "Plataforma do cliente" (informe a URL, o login e a senha). 6. Se quiser, registre as observações importantes e anexe RFI, NDA, prints de e-mail ou outros documentos (arraste e solte ou selecione). 7. Clique em salvar para criar a homologação — ela entra automaticamente com status "Nova", e você pode acompanhar e atualizar o status depois dentro do próprio registro.',
    },
  ];
function answerPortalQuestion(text) {
  const t = normalize(text);
  const topic = HELP_TOPICS.find((h) => h.match.test(t));
  if (topic) return topic.answer;
  return "Posso te orientar sobre: localizar e baixar documentos, consultar histórico de versões, comparar versões, usar os filtros, entender os status dos documentos, gerar um ZIP com vários documentos, criar uma nova homologação, enviar documentações em lote, ou navegar entre Dashboard e Empresas. O que você gostaria de saber?";
}
/** Reconhece se a mensagem é um pedido de instrução sobre o próprio portal
 *  ("como faço para...", "onde vejo...") em vez de uma busca/consulta de dado.
 *  "homolog"/"lote" adicionados em 2026-09-17 (pedido explícito da Iasmin):
 *  antes, uma pergunta como "como enviar uma homologação em lote?" não caía
 *  aqui — faltava homologação na lista de palavras-chave, então a pergunta
 *  nunca chegava nos novos tópicos de ajuda acima. */ function isHelpQuestion(
  text,
) {
  const t = normalize(text);
  return (
    /^(como|onde)\b/.test(t.trim()) &&
    /portal|historico|filtro|document|vers[aã]o|zip|dashboard|status|empresa|auditoria|assistente|homolog|lote/.test(
      t,
    )
  );
}
function answerQuery(query, companies, totals) {
  const q = query.toLowerCase();
  const company = findCompanyInQuery(query, companies);
  if (/quantas empresas|total de empresas/.test(q)) {
    return `O Grupoprima possui atualmente ${totals.totalEmpresas} bases cadastradas (1 matriz e ${totals.totalEmpresas - 1} filiais), totalizando ${totals.totalDocumentos} documentos indexados.`;
  }
  if (/vencid/.test(q) && !company) {
    return totals.vencidos > 0
      ? `Foram identificados ${totals.vencidos} documentos vencidos na base.`
      : `Não há documentos vencidos identificados. Os Cartões CNPJ não possuem vencimento aplicável, e os documentos societários também são de natureza permanente.`;
  }
  if (/pendenc|falta|irregular/.test(q) && !company) {
    return `Ainda não há uma matriz de documentos obrigatórios configurada, então não posso afirmar que uma base está "irregular" pela ausência de uma categoria. O que identifico objetivamente: ${totals.necessitaConferencia} documento(s) marcado(s) como "necessita de conferência" em toda a base.`;
  }
  if (!company) {
    return `Não identifiquei essa informação na documentação disponível. Recomendo conferência. Você pode citar o nome do município, "matriz" ou o número da filial (ex.: "0004") para eu localizar a base certa.`;
  }
  if (/cnpj/.test(q))
    return `O CNPJ de ${company.tipo === "Matriz" ? "Matriz" : `Filial ${company.id}`} (${company.municipio}/${company.uf}) é ${company.cnpj}.`;
  if (/endere|localiza|onde fica/.test(q))
    return `${company.tipo} ${company.id} — ${company.endereco}, CEP ${company.cep}, ${company.municipio}/${company.uf}.`;
  if (/telefone|contato/.test(q))
    return `O telefone cadastrado para essa unidade é ${company.telefone}.`;
  if (/e-?mail/.test(q)) return `O e-mail cadastrado é ${company.email}.`;
  if (/abertura|desde quando|data de abertura/.test(q))
    return `A abertura consta em ${company.abertura}, conforme o Cartão CNPJ.`;
  if (/situa[cç][aã]o/.test(q))
    return `A situação cadastral está ${company.situacao} na Receita Federal.`;
  if (/recente|atualizad|vers[aã]o/.test(q)) {
    const societarios = company.documentos.filter(
      (d) => d.categoria === "contratos_sociais",
    );
    if (societarios.length > 0) {
      const maisRecente =
        societarios.find((d) => d.versao?.includes("mais recente")) ||
        societarios[0];
      return `O documento societário mais recente é "${maisRecente.tipo}", registrado em ${maisRecente.emissao}. ${maisRecente.flag ? maisRecente.flag.text : ""}`;
    }
    if (company.documentos.length > 1) {
      const mostRecent =
        company.documentos.find((d) => d.versao?.includes("mais recente")) ||
        company.documentos[0];
      return `Existem ${company.documentos.length} versões do Cartão CNPJ dessa filial. A mais recente foi emitida em ${mostRecent.emissao}. ${mostRecent.flag ? mostRecent.flag.text : ""}`;
    }
    return `Há apenas uma versão de documento dessa base, emitida em ${company.documentos[0].emissao}.`;
  }
  if (/documento|categoria/.test(q)) {
    const cats = [
      ...new Set(
        company.documentos.map(
          (d) => CATEGORIES.find((c) => c.key === d.categoria)?.label,
        ),
      ),
    ];
    return `Essa base possui ${company.totalDocs} documento(s), nas categorias: ${cats.join(", ")}. As demais categorias ainda não possuem documentos enviados — "documento não localizado na base", não necessariamente ausente.`;
  }
  return `Localizei ${company.tipo} ${company.id} (${company.municipio}/${company.uf}), CNPJ ${company.cnpj}, situação ${company.situacao}. Pergunte por CNPJ, endereço, telefone, e-mail, data de abertura, documentos ou versões — ou peça para eu enviar/baixar documentos.`;
}
/** fetchHomologacoesRaw: única leitura pontual (não uma assinatura contínua)
 *  da coleção "homologacoes" na capability "db" — usada por
 *  fetchHomologacoesTool E fetchHomologacaoStatsTool, nunca duas consultas
 *  paralelas à mesma coleção. Devolve `null` quando "db" não está disponível
 *  nesta sessão ou a leitura falhou (nunca inventa homologações); os
 *  registros crus (sem nenhum corte/limite de exibição) — quem usa decide o
 *  que fazer com eles (filtrar, contar, ou cortar para uma lista curta). */ async function fetchHomologacoesRaw() {
  const db = await getDb();
  if (!db) return null;
  try {
    const snap = await db
      .collection("homologacoes")
      .orderBy("dataSolicitacao", "desc")
      .limit(200)
      .get();
    // Só o fluxo "Homologação" (novos clientes): as atualizações de clientes
    // já cadastrados têm aba própria e não entram nas contagens/consultas
    // do assistente sobre homologações (registros antigos, sem `fluxo`,
    // sempre foram novos clientes).
    return snap.docs
      .map((d) => d.data())
      .filter((it) => it && it.fluxo !== "atualizacao")
      .filter((it) => registroVisivelAoUsuario(it.consultor, portalUsuarioAtual)); // consultor só conversa sobre as próprias
  } catch {
    return null;
  }
}
/** fetchHomologacoesTool / fetchHomologacaoStatsTool: leitura pontual, para
 *  o assistente conversar sobre esse módulo com dados reais. Nunca lê nem
 *  expõe `acessoPlataforma` (login/senha) — esse campo fica de fora da
 *  resposta mesmo que exista no documento, por segurança. Quando "db" não
 *  está disponível nesta sessão, retorna `disponivel: false` (nunca inventa
 *  homologações).
 *  `consultorEmail` (pedido explícito da Iasmin, 2026-09-18): além do nome
 *  do consultor, expõe também o e-mail de quem solicitou — não é dado
 *  sensível (diferente de `acessoPlataforma`) e é o que permite ao
 *  assistente reconhecer com segurança quando quem solicitou é a própria
 *  Iasmin (ver `primeiroNomeSolicitante`), mesmo que o nome tenha sido salvo
 *  de forma diferente.
 *  `totalCorrespondente` (mesmo pedido): total de homologações que batem com
 *  o filtro ANTES do corte de exibição (as 30 mais recentes) — a lista
 *  (`homologacoes`) continua curta para não sobrecarregar a conversa, mas a
 *  contagem real nunca fica presa a esse corte. */ async function fetchHomologacoesTool(
  filtro,
) {
  const items0 = await fetchHomologacoesRaw();
  if (items0 === null) return { disponivel: false, homologacoes: [] };
  let items = items0;
  if (filtro?.cliente) {
    const q = normalize(filtro.cliente);
    items = items.filter((h) => normalize(h.cliente || "").includes(q));
  }
  if (filtro?.status) items = items.filter((h) => h.status === filtro.status);
  if (filtro?.consultor) {
    const q = normalize(filtro.consultor);
    items = items.filter((h) =>
      normalize(h.consultor?.nome || "").includes(q),
    );
  }
  return {
    disponivel: true,
    totalCorrespondente: items.length,
    homologacoes: items.slice(0, 30).map((h) => ({
      cliente: h.cliente,
      consultor: h.consultor?.nome || null,
      consultorEmail: h.consultor?.email || null,
      status: h.status,
      dataSolicitacao: h.dataSolicitacao,
      prazoRetorno: h.prazoRetorno,
      dataConclusao: h.dataConclusao || null,
      bases: h.bases || [],
      atrasada: computePrazoInfo(h.prazoRetorno, h.status).atrasada,
      linkHomologacao: h.linkHomologacao || null,
    })),
  };
}
/** fetchHomologacaoStatsTool: totais REAIS por status — usa
 *  `fetchHomologacoesRaw` diretamente (nunca a lista já cortada em 30 de
 *  `fetchHomologacoesTool`, que antes fazia o total/contagem por status
 *  ficar errado sempre que existissem mais de 30 homologações registradas —
 *  bug corrigido em 2026-09-18, junto do pedido da Iasmin de o assistente
 *  informar corretamente "quantas homologações já foram logadas"). */ async function fetchHomologacaoStatsTool() {
  const items = await fetchHomologacoesRaw();
  if (items === null) return { disponivel: false };
  const porStatus = {};
  let atrasadas = 0;
  items.forEach((h) => {
    porStatus[h.status] = (porStatus[h.status] || 0) + 1;
    if (computePrazoInfo(h.prazoRetorno, h.status).atrasada) atrasadas++;
  });
  return { disponivel: true, total: items.length, porStatus, atrasadas };
}
