/* js/core/derivacoes.js — Derivações: totais, status e indicadores calculados a partir dos documentos. */
/* =========================================================================
   DERIVAÇÕES
   ========================================================================= */ /** useDerived: `extraDocuments` são documentos confirmados vindos da
 *  sincronização/conferência (capability "db", coleção
 *  "documentos_confirmados") — cada um já com `companyId` — mesclados aos
 *  documentos estáticos de cada empresa antes de ordenar/derivar KPIs. É
 *  assim que um documento classificado automaticamente (ou confirmado na
 *  fila de conferência) passa a aparecer no perfil da empresa e nos
 *  indicadores do Dashboard sem precisar editar o código do portal. *//** docAppliesToEstablishment: decide se um documento centralizado
 *  (`documentos_confirmados`) deve aparecer na lista de um estabelecimento
 *  específico, segundo sua Abrangência (item 8/9 da nova arquitetura):
 *   - "estabelecimento_especifico" → só na base vinculada;
 *   - "empresa"/"corporativa" → em TODAS as bases (documento da
 *     empresa como um todo, não pertence a uma base específica).
 *  Documentos antigos sem `abrangencia` explícita (compatibilidade) caem
 *  no comportamento anterior via `companyId`. */ function docAppliesToEstablishment(
  d,
  estabId,
) {
  if (!d) return false;
  const ab =
    d.abrangencia || (d.companyId ? "estabelecimento_especifico" : null);
  if (ab === "estabelecimento_especifico") return d.companyId === estabId;
  if (ab === "empresa" || ab === "corporativa") return true;
  return false;
}
/** computeGlobalDocStats: totais REAIS do sistema inteiro (Dashboard) — um
 *  documento é contado uma única vez, e uma família com várias versões
 *  arquivadas conta como 1 (a versão atual, mais recente), nunca uma por
 *  versão. Um documento corporativo/de abrangência "empresa" só existe uma
 *  vez em `extras`, então nunca é duplicado aqui mesmo aparecendo em várias
 *  bases; documentos específicos de uma base são agrupados só dentro dela
 *  (duas bases diferentes com "Cartão CNPJ" continuam sendo 2 documentos
 *  distintos, nunca fundidos entre si). Mesma regra de agrupamento por
 *  família (`docFamily`) já usada no total de cada base individual —
 *  2026-09-17, corrigindo a discrepância relatada pela Iasmin entre o total
 *  geral e a soma do que aparece em cada base. */ function computeGlobalDocStats(
  baseCompanies,
  extras,
) {
  const pool = [];
  (baseCompanies || []).forEach((c) => {
    (c.documentos || []).forEach((d) => pool.push({ ...d, __escopo: c.id }));
  });
  (extras || []).forEach((d) => {
    const escopo =
      d.abrangencia === "empresa" || d.abrangencia === "corporativa"
        ? "__corporativo__"
        : d.companyId || d.id;
    pool.push({ ...d, __escopo: escopo });
  });
  const grupos = new Map();
  pool.forEach((d) => {
    const key = `${d.__escopo}::${d.docFamily || d.id}`;
    if (!grupos.has(key)) grupos.set(key, []);
    grupos.get(key).push(d);
  });
  const atuais = Array.from(grupos.values()).map(
    (versions) => sortDocumentsByVersion(versions)[0],
  );
  return {
    total: atuais.length,
    semVencimento: atuais.filter((d) => d.status === "sem_vencimento").length,
    vencidos: atuais.filter((d) => d.status === "vencido").length,
    proximo: atuais.filter((d) => d.status === "proximo").length,
    necessitaConferencia: atuais.filter(
      (d) => d.flag && d.flag.severity === "warning",
    ).length,
  };
}
/** baseOnlyCurrentDocs: documentos REAIS (agrupados por família, só a
 *  versão atual) de abrangência ESPECÍFICA de uma base — nunca inclui
 *  documentos de abrangência empresarial/corporativa (Contratos Sociais,
 *  Contabilidade, Seguros gerais, Planos/Procedimentos/Manuais), que têm
 *  contagem e painel próprios ("Bases → Documentações de abrangência
 *  empresarial"), pra nunca serem contados uma vez por filial. Pedido
 *  explícito da Iasmin, 2026-09-18: o card de cada base ("33 doc(s)")
 *  precisa bater com o que ela vê ao abrir a base (que mostrava "13") — a
 *  causa era exatamente essa, `totalDocs` somava também os documentos
 *  corporativos (contados por família, então cada ano de Faturamento/DRE/
 *  Balanço conta à parte — SEM_SUBSTITUICAO_TIPOS — inflando bastante o
 *  total), enquanto a página da própria base sempre os excluiu de
 *  propósito. Mesma função usada tanto no total de cada base (`totalDocs`,
 *  abaixo) quanto no "Resumo documental" da tela de detalhe da base — nunca
 *  dois cálculos divergentes do mesmo número. */ function baseOnlyCurrentDocs(
  docs,
) {
  const baseOnly = (docs || []).filter(
    (d) => d.abrangencia !== "empresa" && d.abrangencia !== "corporativa",
  );
  return groupDocumentsByFamily(baseOnly).map((f) => f.versions[0]);
}
/** TIPOS_SEMPRE_EMPRESARIAIS: tipos que são SEMPRE documento de abrangência
 *  empresarial (Grupoprima Logística como um todo), nunca de uma filial —
 *  pedido da Iasmin, 2026-10-20 (Comprovante de pagamento pendente na Filial
 *  0004 no Envio em Lote): "leve como documento de abrangência empresarial,
 *  então qualquer filial pode solicitar". Pertencem à Contabilidade > Dados
 *  Bancários. */
const TIPOS_SEMPRE_EMPRESARIAIS = ["Comprovante de Pagamento", "Carta de Titularidade Bancária", "Comprovante Bancário"];
/** normalizarDocEmpresarial: documento de categoria empresarial (Contratos
 *  Sociais, Contabilidade, Seguros, Planos/Procedimentos/Manuais) ou de um
 *  tipo sempre empresarial passa a valer como abrangência "empresa" mesmo que
 *  tenha sido gravado/classificado antes como de uma Base específica — assim
 *  aparece em TODAS as bases (Envio em Lote, chat, painel empresarial) e não
 *  é contado por filial. Não mexe em nenhum outro documento. */
function normalizarDocEmpresarial(d) {
  if (!d || d.abrangencia === "empresa" || d.abrangencia === "corporativa") return d;
  const categoriaEmpresarial = !!d.categoria && EMPRESA_CATEGORIES.some((c) => c.key === d.categoria);
  const tipoEmpresarial = !!d.tipo && TIPOS_SEMPRE_EMPRESARIAIS.some((lbl) => tipoLabelsAceitos(lbl).includes(d.tipo));
  if (!categoriaEmpresarial && !tipoEmpresarial) return d;
  return {
    ...d,
    abrangencia: "empresa",
    ...(tipoEmpresarial && !categoriaEmpresarial ? { categoria: "contabilidade" } : {}),
  };
}
/** corrigirTipoContabilPeloNome: documentos de Contabilidade já indexados
 *  com um tipo de OUTRA categoria (ex.: DFC lido como "Consolidação do
 *  Contrato Social" porque o texto cita consolidação) cujo NOME DE ARQUIVO diz
 *  claramente DFC/DRE/Balanço/Faturamento... passam a valer como esse tipo,
 *  com família própria por ano e título com o ano (ex.: "DFC 2025"). Só
 *  exibição/derivado, sem tocar no registro salvo; título editado à mão não
 *  é alterado. */
function corrigirTipoContabilPeloNome(d) {
  if (!d || d.categoria !== "contabilidade" || !d.arquivo?.nomeOriginal) return d;
  const tipoNome = docTypeLabelFor(normalize(d.arquivo.nomeOriginal));
  if (!tipoNome || !TIPOS_CONTABEIS_PERIODICOS.includes(tipoNome) || d.tipo === tipoNome) return d;
  const keyAtual = DOC_TYPE_KEYWORDS.find((k) => k.label === d.tipo)?.key || null;
  if (keyAtual === "contabilidade" && d.tipo !== "Tipo específico não identificado") return d;
  const tituloGenerico = !d.titulo || d.titulo === tituloCurtoParaTipo(d.tipo) || d.titulo === d.tipo;
  const gerado = generateDocumentTitle({
    categoria: d.categoria,
    tipo: tipoNome,
    companyId: d.companyId,
    abrangencia: d.abrangencia,
    versao: null,
    nomeArquivo: d.arquivo.nomeOriginal,
  });
  return {
    ...d,
    tipo: tipoNome,
    versao: null,
    docFamily: docFamilyFor(d.categoria, tipoNome, { docKey: d.id || d.arquivo?.driveFileId || d.arquivo?.nomeOriginal }),
    titulo: tituloGenerico ? gerado : d.titulo,
  };
}
/** statusPelaValidadeDeHoje: o status gravado junto do documento (válido / próximo do
 *  vencimento) vale só no dia em que foi calculado. Aqui ele é recalculado a partir da
 *  validade e da data de HOJE, para que um documento que venceu depois de gravado apareça
 *  como vencido. Só troca entre válido/próximo/vencido; qualquer outro status (sem
 *  vencimento, não identificado, necessita conferência) ou validade ilegível fica como está. */
function statusPelaValidadeDeHoje(d) {
  if (!d || !d.validade) return d;
  if (d.status !== "valido" && d.status !== "proximo" && d.status !== "vencido") return d;
  const novo = computeDocStatus(d.validade);
  if (novo !== "vencido" && novo !== "proximo" && novo !== "valido") return d;
  return novo === d.status ? d : { ...d, status: novo };
}
function useDerived(extraDocuments) {
  // Muda uma vez por dia: força o recálculo dos status por validade quando a data vira,
  // mesmo com o portal aberto desde o dia anterior.
  const diaAtual = new Date().toDateString();
  return useMemo(() => {
    const extras = marcarVersoesSubstituidas(extraDocuments || []).map(normalizarDocEmpresarial).map(corrigirTipoContabilPeloNome).map(statusPelaValidadeDeHoje);
    const companies = companiesRaw.map((c) => {
      const confirmados = extras.filter((d) =>
        docAppliesToEstablishment(d, c.id),
      );
      const todosDocumentos =
        confirmados.length > 0
          ? [...c.documentos, ...confirmados]
          : c.documentos;
      const docs = sortDocumentsByVersion(todosDocumentos).map((d, i) => ({
        ...d,
        id: d.id || `${c.id}-${d.categoria}-${i}`,
      })); // totalDocs conta DOCUMENTOS REAIS (famílias/tipos documentais) de
      // abrangência ESPECÍFICA desta base, não cada versão individual — um
      // Contrato Social com 24 alterações arquivadas ao longo do tempo é 1
      // documento com histórico, não 24 documentos (pedido explícito da
      // Iasmin, 2026-09-15); e nunca inclui documentos de abrangência
      // empresarial/corporativa, que têm seu próprio total e painel (pedido
      // explícito da Iasmin, 2026-09-18 — ver `baseOnlyCurrentDocs`). O
      // número exibido deve bater com o que a pessoa vê ao abrir a base.
      // `docs` continua completo (todas as versões, todas as abrangências)
      // para a tela de detalhe/histórico — só a CONTAGEM muda.
      const totalDocs = baseOnlyCurrentDocs(docs).length;
      const flagged = docs.filter(
        (d) => d.flag && d.flag.severity === "warning",
      ).length;
      const temVencido = docs.some((d) => d.status === "vencido");
      const temProximo = docs.some((d) => d.status === "proximo"); // Status objetivo, baseado apenas no que está efetivamente cadastrado — nunca
      // "incompleto"/"irregular" por ausência de alguma categoria documental.
      let status = "Atualizado";
      if (temVencido) status = "Vencido";
      else if (temProximo) status = "Próximo do vencimento";
      else if (flagged > 0) status = "Necessita conferência";
      return { ...c, documentos: docs, totalDocs, flagged, status };
    });
    const totalEmpresas = companies.length; // Totais globais (Dashboard) — corrigido em 2026-09-17 (a Iasmin relatou
    // discrepância entre o total de cada base e o total geral). A conta
    // antiga somava toda VERSÃO ARQUIVADA de cada documento como se fosse
    // um documento a mais (ex.: 24 versões de Contrato Social = 24 no total
    // geral), enquanto o card de cada base já mostrava só 1 (agrupado por
    // família, pedido de 2026-09-15) — os dois nunca podiam bater. Agora o
    // total geral usa a MESMA regra: agrupa por família e conta só a versão
    // atual, exatamente como o total de cada base. `computeGlobalDocStats`
    // continua evitando o outro problema (documento corporativo contado uma
    // vez só, nunca uma vez por base em que aparece).
    const globalStats = computeGlobalDocStats(companiesRaw, extras);
    const totalDocumentos = globalStats.total;
    const semVencimento = globalStats.semVencimento;
    const vencidos = globalStats.vencidos;
    const proximoVencimento = globalStats.proximo;
    const necessitaConferencia = globalStats.necessitaConferencia;
    return {
      companies,
      totalDocumentos,
      totalEmpresas,
      semVencimento,
      vencidos,
      proximoVencimento,
      necessitaConferencia,
    };
  }, [extraDocuments, diaAtual]);
}
/** companyStatusMeta: aparência (rótulo + classe CSS) de cada status objetivo de empresa. */ function companyStatusMeta(
  status,
) {
  switch (status) {
    case "Vencido":
      return { className: "status-vencido" };
    case "Próximo do vencimento":
      return { className: "status-proximo" };
    case "Necessita conferência":
      return { className: "status-conferencia" };
    default:
      return { className: "status-ok" };
  }
}
