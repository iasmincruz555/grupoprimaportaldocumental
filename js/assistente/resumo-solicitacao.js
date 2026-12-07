/* js/assistente/resumo-solicitacao.js — Resumo e checklist de solicitação de homologação a partir do pedido real. */
/* =========================================================================
   RESUMO DE SOLICITAÇÃO DE HOMOLOGAÇÃO — checklist a partir do pedido real
   de um cliente (BID, e-mail, formulário) e correspondência com os
   documentos reais do portal (pedido da Iasmin, 2026-09-16).
   ========================================================================= */
/** resolveCompanyFromHomologacaoBase: extrai o número da base (ex.: "0004")
 *  do rótulo escolhido no formulário de Homologação (ex.: "Pernambuco
 *  (Filial 0004)") e localiza a empresa real correspondente entre as bases
 *  já indexadas no portal. "Nextflow" e bases ainda sem documentos
 *  indexados (ex.: uma filial nova) devolvem null — nunca inventa uma
 *  correspondência. */
function resolveCompanyFromHomologacaoBase(baseLabel, companies) {
  const m = /(\d{4})/.exec(baseLabel || "");
  if (!m) return null;
  return (companies || []).find((c) => c.id === m[1]) || null;
}
/** CHECKLIST_STOPWORDS: palavras genéricas demais pra servir de pista de
 *  desempate por título (item 3 abaixo) — sobra só o que realmente
 *  distingue um documento do outro (ex.: "RCTR-C"). */
const CHECKLIST_STOPWORDS = new Set([
  "de", "da", "do", "das", "dos", "e", "ou", "a", "o", "as", "os", "para",
  "com", "em", "no", "na", "nos", "nas", "um", "uma", "por", "ao", "aos",
  "documento", "documentos", "atualizado", "atualizada", "atualizados",
  "ultimas", "ultima", "ultimo", "alteracoes", "alteracao", "negativas",
  "negativa", "certidao", "certidoes",
]);
/** extraKeywordsFromChecklistItem: pistas específicas do texto original do
 *  item (ex.: "RCTR-C" em "Apólices de seguro (RCTR-C / RCF-DC)"), usadas
 *  só como critério de DESEMPATE quando o tipo específico sozinho ainda
 *  deixa mais de um documento real na mesma empresa — nunca como critério
 *  primário. */
function extraKeywordsFromChecklistItem(item) {
  const norm = normalize(item.descricaoOriginal || "");
  return [
    ...new Set(
      norm
        .split(/[^a-z0-9-]+/)
        .filter((w) => w.length >= 3 && !CHECKLIST_STOPWORDS.has(w)),
    ),
  ];
}
/** currentDocsFor: reduz uma lista de documentos brutos (já filtrados por
 *  tipo/categoria) aos que contam como "um documento real" pra fins de
 *  ambiguidade — nunca histórico duplicado, mas também nunca escondendo
 *  documentos genuinamente diferentes.
 *  "contratos_sociais" é caso especial DE PROPÓSITO (mesmo critério de
 *  `sortDocumentsByVersion`/`groupDocumentsByFamily` usado no resto do
 *  portal): as alterações contratuais são o histórico de UM documento só,
 *  então colapsam pra só a versão atual — senão pedir "contrato social"
 *  devolveria as dezenas de alterações arquivadas juntas.
 *  Nas DEMAIS categorias, `groupDocumentsByFamily` NÃO é usado aqui de
 *  propósito: hoje a família de um documento é derivada do próprio `tipo`
 *  (ver `docFamilyFor`), e um tipo ainda genérico (ex.: "Apólice" cobrindo
 *  RCTR-C e RCF-DC ao mesmo tempo, enquanto a Camada 2 não distingue os
 *  dois) faria dois documentos REALMENTE diferentes colapsarem num só,
 *  escondendo um deles sem avisar — o oposto do que foi pedido. Aqui só se
 *  remove o que já foi EXPLICITAMENTE substituído (`flag === "versao_anterior"`,
 *  gravado quando o mesmo arquivo do Drive é reprocessado) — o resto conta
 *  como candidato próprio, inclusive pra virar "ambíguo" quando for o
 *  caso. */
function currentDocsFor(docsFiltrados) {
  if (docsFiltrados.length > 0 && docsFiltrados[0].categoria === "contratos_sociais") {
    return groupDocumentsByFamily(docsFiltrados).map((f) => f.versions[0]);
  }
  return soVigentesPorFamilia(docsFiltrados.filter((d) => d.flag !== "versao_anterior"));
}
/** soVigentesPorFamilia: pedido explícito da Iasmin (2026-10-07, caso IBAMA
 *  no Envio em Lote: vieram junto as versões vencidas) — quando um documento
 *  tem versões vencidas E ao menos uma versão não vencida na MESMA família
 *  (`docFamily`), as vencidas ficam de fora; só a vigente é enviada.
 *  Salvaguardas: (1) só descarta o que está vencido, nunca outra versão
 *  vigente (famílias genéricas podem cobrir documentos realmente diferentes —
 *  ver comentário de currentDocsFor); (2) se TODAS as versões da família
 *  estão vencidas, mantém só a mais recente (nunca devolve "nada" por causa
 *  de validade); (3) documento sem validade conta como vigente; (4) a ordem
 *  original da lista é preservada. Tipos SEM_SUBSTITUICAO (cada documento é a
 *  própria família) e contratos sociais não são afetados. */
/** apolicesGeraisVigentes (2026-10-20, pedido da Iasmin: "ao solicitar apólices no
 *  lote ele só envia 2, enquanto o assistente envia as 3"): para o pedido GENÉRICO
 *  de apólices (RCTR-C, RC-DC e RC-V), garante UMA seleção por tipo — nunca perde
 *  um tipo inteiro. O chat não aplica o colapso de `currentDocsFor`
 *  (`flag: "versao_anterior"` e "vencida na mesma família"), e é esse colapso que
 *  fazia a RC-V sumir do lote. Regra: dentro de cada tipo, ignora as marcadas como
 *  versão anterior (a menos que sejam as únicas), prefere as não vencidas e, se
 *  todas estiverem vencidas, mantém só a mais recente. A ordem original é preservada. */
const APOLICES_GERAIS_LABELS = ["Apólice RCTR-C", "Apólice RC-DC", "Apólice RC-V"];
/** apoliceGeralLabelDoDoc: a qual apólice geral (RCTR-C, RC-DC ou RC-V) um documento
 *  pertence. Primeiro pelo `tipo` gravado; se o tipo ainda está genérico ("Apólice",
 *  vazio ou "não identificado" — caso de apólices cadastradas antes do tipo RC-V
 *  existir), decide pelo título/nome do arquivo, como o assistente faz. Devolve
 *  "Apólice" (grupo genérico) quando é uma apólice sem sigla reconhecível, e null
 *  quando não é apólice geral. */
function apoliceGeralLabelDoDoc(d) {
  if (!d) return null;
  for (const label of APOLICES_GERAIS_LABELS) {
    if (tipoLabelsAceitos(label).includes(d.tipo)) return label;
  }
  // Tipo "genérico" = vazio, "Apólice", "não identificado" OU qualquer texto que não seja um tipo
  // conhecido do portal (ex.: grafia diferente, hífen especial) — nesses casos decide o título/arquivo.
  const tiposConhecidos = new Set([
    ...DOC_TYPE_KEYWORDS.map((k) => k.label),
    ...TIPO_LABEL_SINONIMOS_LEGADOS.map((x) => x.legado),
  ]);
  const tipoGenerico = !d.tipo || d.tipo === "Apólice" || /nao identificado/.test(normalize(d.tipo)) || !tiposConhecidos.has(d.tipo);
  if (!tipoGenerico) return null;
  const t = normalize(`${d.tipo || ""} ${d.titulo || ""} ${(d.arquivo && (d.arquivo.nome || d.arquivo.nomeOriginal)) || ""}`).replace(/[\u2010-\u2015\u2212]/g, "-");
  if (/rctr[\s-]?c/.test(t)) return "Apólice RCTR-C";
  if (/\brc[\s-]?f?[\s-]?dc\b/.test(t)) return "Apólice RC-DC";
  if (/\brc[\s-]?f?[\s-]?v\b|responsabilidade civil (facultativa )?(de |dos |do )?veiculos?/.test(t)) return "Apólice RC-V";
  if (d.tipo === "Apólice" || (d.categoria === "seguros" && /ap[oó]lice/.test(t))) return "Apólice";
  return null;
}
function apolicesGeraisVigentes(docs) {
  // UMA apólice por tipo (RCTR-C, RC-DC, RC-V). O grupo "Apólice" genérico (sem sigla
  // reconhecível) só entra quando nenhuma RC-V foi identificada — nunca como um 4º documento.
  const escolhidos = new Set();
  const escolherUm = (doTipo) => {
    const semArquivada = doTipo.filter((d) => d.flag !== "versao_anterior");
    const pool = semArquivada.length > 0 ? semArquivada : doTipo;
    const vigentes = pool.filter((d) => computeDocStatus(d.validade) !== "vencido");
    escolhidos.add(sortDocumentsByVersion(vigentes.length > 0 ? vigentes : pool)[0]);
  };
  const porLabel = (label) => docs.filter((d) => apoliceGeralLabelDoDoc(d) === label);
  APOLICES_GERAIS_LABELS.forEach((label) => {
    const doTipo = porLabel(label);
    if (doTipo.length > 0) escolherUm(doTipo);
  });
  const genericas = porLabel("Apólice");
  if (genericas.length > 0 && porLabel("Apólice RC-V").length === 0) escolherUm(genericas);
  return docs.filter((d) => escolhidos.has(d));
}
function soVigentesPorFamilia(docs) {
  const porFamilia = new Map();
  docs.forEach((d) => {
    const key = d.docFamily || d.id;
    if (!porFamilia.has(key)) porFamilia.set(key, []);
    porFamilia.get(key).push(d);
  });
  const descartar = new Set();
  porFamilia.forEach((versoes) => {
    if (versoes.length < 2) return;
    const vencidas = versoes.filter((d) => computeDocStatus(d.validade) === "vencido");
    if (vencidas.length === 0) return;
    if (vencidas.length < versoes.length) {
      vencidas.forEach((d) => descartar.add(d));
    } else {
      const maisRecente = sortDocumentsByVersion(versoes)[0];
      vencidas.forEach((d) => { if (d !== maisRecente) descartar.add(d); });
    }
  });
  return descartar.size === 0 ? docs : docs.filter((d) => !descartar.has(d));
}
/** refinarMatchesPorRegraDeTipoEspecifico: mesma regra de refinamento usada
 *  tanto pela busca do chat (`searchDocuments`) quanto pelo "Envio de
 *  documentações em lote" (`matchChecklistItemToCompany`) para os tipos que
 *  precisam de um critério além do `tipo` puro — nunca duas implementações
 *  divergentes da mesma regra (bug relatado pela Iasmin, 2026-09-18: "Seguro
 *  RCDC" no envio em lote virava ambíguo contra o RC-DC da Nestlé porque o
 *  fluxo em lote não aplicava esse mesmo filtro já usado no chat).
 *   - AFE: restringe à atividade citada (`afeAtividade`), quando houver;
 *     sem atividade citada, todas as AFEs continuam valendo.
 *   - Apólice RCTR-C / Apólice RC-DC: sem cliente citado, exclui os
 *     direcionados a um cliente específico (ex.: Nestlé) — nunca ambíguo
 *     contra o geral da empresa; com um cliente conhecido citado, inverte e
 *     traz só os documentos daquele cliente.
 *   - Qualquer tipo de SEM_SUBSTITUICAO_TIPOS (Faturamento, DRE, Balanço,
 *     Balancete, Demonstração Contábil): quando um ano é citado (ex.:
 *     "Faturamento 2025"), filtra só os documentos daquele ano — sem ano
 *     citado, todos os anos continuam valendo.
 *  Devolve os matches já refinados e um sufixo para compor o rótulo de "não
 *  encontrado" (ex.: "Apólice RC-DC Nestlé", "Faturamento 2025"). */
function refinarMatchesPorRegraDeTipoEspecifico(
  matches,
  tipoLabel,
  { seguroCliente = null, afeAtividade = null, anoDocumento = null, selecaoAlteracao = null } = {},
) {
  let out = matches;
  let sufixo = "";
  if (tipoLabel === "AFE" && afeAtividade) {
    out = out.filter((d) => afeDocMatchesAtividade(d, afeAtividade));
    sufixo += ` ${afeAtividade}`;
  }
  if (tipoLabel === "Apólice RCTR-C" || tipoLabel === "Apólice RC-DC" || tipoLabel === "Apólice RC-V") {
    const clientePrefix = seguroCliente
      ? `seguro_cliente_${slugifyDocFamily(seguroCliente)}`
      : null;
    out = clientePrefix
      ? out.filter((d) => (d.docFamily || "").startsWith(clientePrefix))
      : out.filter((d) => (d.subcategoria || "geral") !== "clientes_especificos");
    if (seguroCliente) sufixo += ` ${seguroCliente}`;
  }
  let faltantes = [];
  if (selecaoAlteracao && TIPOS_ALTERACAO_CONTRATUAL.has(tipoLabel)) {
    const f = filtrarPorSelecaoAlteracao(out, selecaoAlteracao);
    out = f.docs;
    faltantes = f.faltantes;
    sufixo = ` ${selecaoAlteracao.numeros.map((n) => `${n}ª`).join(", ")} alteração`;
  }
  if (SEM_SUBSTITUICAO_TIPOS.has(tipoLabel) && anoDocumento) {
    out = out.filter((d) => docTextMentionsAno(d, anoDocumento));
    sufixo += ` ${formatAnosLabel(anoDocumento)}`;
  }
  return { matches: out, sufixo, faltantes };
}
/** matchChecklistItemToCompany: resolve um item da checklist a documento(s)
 *  real(is) de UMA empresa, em camadas — nunca "chuta" quando há mais de
 *  uma possibilidade real (pedido explícito da Iasmin: "cada documento é
 *  único e não pode ser enviado junto com vários"):
 *   1) tipo específico identificado (`item.tipoSugerido`) é o critério
 *      primário — nunca a categoria inteira;
 *   2) `currentDocsFor` primeiro, pra comparar só documentos REAIS e atuais
 *      (nunca histórico/arquivadas contando como "mais um documento
 *      diferente" — ver comentário da função acima);
 *   3) se sobrar mais de um documento real e atual com o mesmo tipo
 *      específico, tenta desempatar comparando palavras próprias do texto
 *      do item (ex.: "RCTR-C") com o título de cada candidato;
 *   4) só a CATEGORIA foi identificada (`item.categoriaSugerida`, sem tipo
 *      específico) — todos os documentos atuais dessa categoria entram como
 *      um "grupo": cada um vira um arquivo numerado à parte no ZIP (item
 *      6 do prompt combinado), nunca escondidos atrás de um só;
 *   5) sem tipo nem categoria identificados, ou tipo/categoria sem nenhum
 *      documento real: devolve o status correspondente para a tela mostrar
 *      como "não localizado" — nunca inventa um documento. */
function matchChecklistItemToCompany(item, company) {
  if (!company) return { status: "sem_base", candidatos: [] };
  const docs = company.documentos || [];
  // Pedido da Iasmin, 2026-10-08 (print: "apólice de seguro" no Envio em Lote
  // trazia só 1 apólice; "é importante que envie as duas, assim como
  // acontece no assistente"). "Apólice" solta (sem RCTR-C/RC-DC) é o rótulo
  // genérico — nenhum documento real tem esse `tipo`; no chat ele cai na
  // categoria Seguros (só RCTR-C + RC-DC, gerais da empresa). Aqui tratamos
  // igual: vira pedido da categoria "seguros" (ramo mais abaixo), em vez de
  // achar as apólices pelo título e escolher só a mais recente.
  if (item.tipoSugerido === "Apólice") {
    item = { ...item, tipoSugerido: null, categoriaSugerida: "seguros" };
  }
  if (item.tipoSugerido) {
    // "Contrato Social" é o rótulo GENÉRICO que a checklist reconhece a
    // partir do texto do pedido (ex.: "Contrato social mais recente") — mas
    // o `tipo` REAL gravado em cada alteração é sempre "Alteração
    // Contratual" (ver generateDocumentTitle/docTituloExibido), nunca
    // literalmente "Contrato Social". Filtrar por `d.tipo === "Contrato
    // Social"` nunca batia com nada (bug relatado pela Iasmin, 2026-09-18:
    // "Contrato social mais recente" voltava "não encontrado nesta base"
    // mesmo havendo 23 alterações reais). Aqui, esse rótulo genérico busca
    // pela CATEGORIA "contratos_sociais" inteira e reaproveita o mesmo
    // colapso de `currentDocsFor` (abaixo, já usado por
    // DOWNLOAD_ALL_DOCUMENTS/chat) para devolver só a alteração vigente —
    // "a análise de qual o contrato social atual", nunca as arquivadas
    // junto.
    // "Cartão CNPJ" tem o mesmo problema estrutural do Contrato Social
    // acima, mas por um motivo diferente: não é um rótulo genérico —  é o
    // rótulo certo — só que documentos REAIS de CNPJ às vezes chegam ao
    // banco com o campo `tipo` fora do padrão ("CNPJ" sem "Cartão", ou até
    // "Tipo específico não identificado" quando a classificação automática
    // não reconheceu o arquivo) mesmo já estando na categoria certa
    // (`categoria: "cnpj"`) — bug relatado pela Iasmin, 2026-09-21: "Faltando
    // o CNPJ da Matriz! [...] Mas reconhecendo os demais cnpjs corretamente"
    // (Matriz/Filial 0010/Filial 0011 nunca tiveram o tipo reconhecido;
    // Filial 0005/0007 foram salvos como só "CNPJ"). Também corrigido nos
    // registros já salvos (ver editarDocumentoConfirmado), mas esta busca por
    // categoria é a rede de segurança pra qualquer novo CNPJ sincronizado que
    // a classificação automática não rotule perfeitamente — mesmo raciocínio
    // do Contrato Social: nunca depender só do `tipo` bater exatamente.
    const brutosIniciais =
      item.tipoSugerido === "Contrato Social"
        ? docs.filter((d) => d.categoria === "contratos_sociais")
        : item.tipoSugerido === "Cartão CNPJ"
          ? docs.filter((d) => d.categoria === "cnpj" || d.tipo === "Cartão CNPJ")
          : docsDoTipoPedido(docs, item.tipoSugerido, DOC_TYPE_KEYWORDS.find((k) => k.label === item.tipoSugerido));
    // Mesmo refinamento já usado pelo chat (searchDocuments) — sem isso, um
    // item de checklist com tipo específico reconhecido (ex.: "Seguro
    // RCDC" → "Apólice RC-DC") batia com TODOS os documentos daquele tipo,
    // inclusive os direcionados a um cliente específico (ex.: a Apólice
    // RC-DC da Nestlé), virando "ambíguo" por engano contra o geral da
    // empresa (bug relatado pela Iasmin, 2026-09-18). Mesma lógica para AFE
    // por atividade e Contabilidade/Seguros por ano (ex.: "Faturamento
    // 2025").
    const seguroCliente = detectSeguroClienteEspecificoNome(
      item.descricaoOriginal || "",
    );
    const afeAtividade = detectAfeAtividade(item.descricaoOriginal || "");
    const anoDocumento = detectAnoDocumento(item.descricaoOriginal || "");
    const selecaoAlteracao = detectSelecaoAlteracao(item.descricaoOriginal || "");
    const brutos = refinarMatchesPorRegraDeTipoEspecifico(
      brutosIniciais,
      item.tipoSugerido,
      { seguroCliente, afeAtividade, anoDocumento, selecaoAlteracao },
    ).matches;
    // Seleção por número ("contrato social 23, 22 e 21"): nunca colapsa pra
    // alteração vigente — cada alteração pedida é um documento próprio.
    const porNumero = selecaoAlteracao && TIPOS_ALTERACAO_CONTRATUAL.has(item.tipoSugerido);
    const atuais = porNumero ? brutos : currentDocsFor(brutos);
    if (atuais.length === 0) return { status: "nao_localizado", candidatos: [] };
    if (atuais.length === 1)
      return { status: "encontrado", doc: atuais[0], candidatos: atuais };
    if (porNumero) return { status: "grupo", candidatos: atuais };
    // Tipo de SEM_SUBSTITUICAO_TIPOS (Faturamento, DRE, Balanço, Balancete,
    // Demonstração Contábil, AFE, Apólice RCTR-C/RC-DC) com mais de um
    // documento restante: NUNCA ambíguo — é exatamente o mesmo raciocínio
    // já aplicado pelo chat (searchDocuments/`semSubstituicao`, ver
    // comentário lá): documentos desses tipos não se "arquivam" uns aos
    // outros (cada ano de Faturamento/Balanço é seu próprio documento
    // válido, cada AFE de atividade diferente idem), então mais de um
    // candidato aqui nunca significa incerteza sobre QUAL documento a
    // pessoa quer — significa que ela quer TODOS os que sobraram depois do
    // refinamento acima (todos os anos, quando nenhum foi citado; só os
    // anos citados, quando foram — refinarMatchesPorRegraDeTipoEspecifico
    // já filtrou isso). Cada um vira seu próprio arquivo no ZIP (mesmo
    // padrão de "grupo" já usado pra categoria inteira). Antes deste ajuste
    // (pedido explícito da Iasmin, 2026-09-28), SÓ o chat tinha esse
    // comportamento — o Envio em Lote caía na heurística de desempate
    // abaixo, que quase sempre falhava pra este caso (nenhuma pista
    // distingue "2025" de "2024" sozinha, já que cada uma bate em só um
    // candidato) e devolvia "ambíguo": tanto um pedido explícito de vários
    // anos ("Faturamento 2025 e 2024", que antes só trazia 2025 — bug
    // relatado com prints) quanto um pedido SEM ano nenhum, quando já
    // existe mais de um ano cadastrado (ex.: só "Faturamento", que deveria
    // trazer todos os anos automaticamente, igual ao chat, nunca pedir
    // confirmação manual).
    if (SEM_SUBSTITUICAO_TIPOS.has(item.tipoSugerido)) {
      return { status: "grupo", candidatos: atuais };
    }
    // Só palavras que aparecem em ALGUNS títulos, não em TODOS, servem de
    // desempate — uma palavra comum a todos os candidatos (ex.: "apólice",
    // quando o próprio tipo já é "Apólice") não distingue nada, e contá-la
    // faria dois documentos diferentes empatarem por engano.
    const titulosNorm = atuais.map((d) => normalize(docTituloExibido(d)));
    const pistas = extraKeywordsFromChecklistItem(item).filter((p) => {
      const ocorrencias = titulosNorm.filter((t) => t.includes(p)).length;
      return ocorrencias > 0 && ocorrencias < atuais.length;
    });
    if (pistas.length > 0) {
      const bateram = atuais.filter((d, i) => pistas.some((p) => titulosNorm[i].includes(p)));
      if (bateram.length === 1)
        return { status: "encontrado", doc: bateram[0], candidatos: atuais };
    }
    // Pedido de um TIPO (ex.: "IBAMA") que resultou em vários documentos do
    // mesmo tipo e que nenhuma pista do texto distingue: mesma regra do chat
    // (searchDocuments) — vale a versão mais recente (sortDocumentsByVersion),
    // as outras são versões antigas do mesmo documento. Pedido explícito da
    // Iasmin (2026-10-07, caso IBAMA: 4.1/4.2/4.3 iam todos pro ZIP): "enviar
    // apenas a versão vigente". Antes devolvia "ambiguo", e o ZIP incluía TODOS
    // os candidatos. `candidatos` continua trazendo todos (a tela pode listar).
    const maisRecente = sortDocumentsByVersion(atuais)[0];
    return { status: "encontrado", doc: maisRecente, candidatos: atuais };
  }
  if (item.categoriaSugerida) {
    // Pedido de "seguros"/"apólices": o pool inclui qualquer documento que seja uma
    // apólice geral mesmo cadastrado fora da categoria Seguros (ex.: tipo "Apólice"
    // gravado antes da classificação), como o assistente já encontra pelo tipo.
    let brutos = docs.filter((d) => d.categoria === item.categoriaSugerida || (item.categoriaSugerida === "seguros" && !!apoliceGeralLabelDoDoc(d)));
    let apolicesGerais = false;
    // Seguros (pedido explícito da Iasmin, 2026-09-17): um item de checklist
    // que só identificou a CATEGORIA "seguros" (ex.: linha "seguro", sem
    // RCTR-C/RC-DC nem cliente citado) nunca deve incluir um seguro
    // direcionado a um cliente específico (ex.: "Endosso Nestlé") no grupo —
    // só os gerais da empresa. Só quando o próprio texto do item cita um
    // cliente conhecido a busca inverte para esse cliente especificamente.
    if (item.categoriaSugerida === "seguros") {
      const clienteNome = detectSeguroClienteEspecificoNome(
        item.descricaoOriginal || "",
      );
      if (clienteNome) {
        brutos = brutos.filter((d) =>
          (d.docFamily || "").startsWith(
            `seguro_cliente_${slugifyDocFamily(clienteNome)}`,
          ),
        );
      } else {
        // Pedido genérico da categoria inteira "seguros" (sem cliente
        // específico): mesma regra já aplicada no chat (searchDocuments,
        // pedido explícito da Iasmin, 2026-09-28 — "ao solicitar 'apólices'/
        // 'seguros'/'apólice de seguro'... somente o RCTR-C, o RC-DC e o RC-V devem
        // ser enviados") — nunca a categoria inteira como cadastrada (que
        // pode trazer PGR por particularidade do cadastro real, ou Endosso/
        // Certificado de Seguro/Condições Particulares, que só devem
        // aparecer quando pedidos pelo próprio tipo/item, nunca por
        // checklist genérico de "seguro"). Regressão real: um item de
        // checklist "Seguros" trazia PGR + RCTR-C + RC-DC juntos no Envio em
        // Lote, mesmo já corrigido no chat — as duas implementações não
        // podem divergir (mesma regra documentada acima, no topo de
        // matchChecklistItemToCompany).
        brutos = brutos.filter(
          (d) =>
            (d.subcategoria || "geral") !== "clientes_especificos" &&
            !!apoliceGeralLabelDoDoc(d),
        );
        apolicesGerais = true;
      }
    }
    const atuais = apolicesGerais ? apolicesGeraisVigentes(brutos) : currentDocsFor(brutos);
    if (atuais.length === 0) return { status: "nao_localizado", candidatos: [] };
    return { status: "grupo", candidatos: atuais };
  }
  // Nenhum tipo/categoria reconhecido: tenta pelo TÍTULO (palavras ou sigla
  // formada pelas iniciais) dos documentos reais da base.
  if (item.descricaoOriginal) {
    const atuaisTitulo = currentDocsFor(buscarDocsPorTituloLivre(docs, item.descricaoOriginal));
    if (atuaisTitulo.length === 1) return { status: "encontrado", doc: atuaisTitulo[0], candidatos: atuaisTitulo };
    if (atuaisTitulo.length > 1) return { status: "ambiguo", candidatos: atuaisTitulo };
  }
  return { status: "tipo_nao_identificado", candidatos: [] };
}
