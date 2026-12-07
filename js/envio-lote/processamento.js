/* js/envio-lote/processamento.js — Envio em Lote: análise e processamento do lote (ZIP). */
/** listarDocumentosVencidosParaProcessar: dry-run do MESMO casamento
 *  item×base que processarLote() faz, só pra descobrir, ANTES de gerar o
 *  ZIP, se algum documento que entraria no pacote está vencido — pedido
 *  explícito da Iasmin (2026-09-30): "quando for solicitado algum
 *  documento que esteja vencido [...] adicione um aviso sobre o
 *  vencimento e pergunte ao usuário se ele ainda quer que a documentação
 *  seja adicionada a pasta zip ou não". Nunca decide sozinho: só levanta
 *  a lista pra a tela perguntar (ver LoteDocumentosVencidosModal em
 *  EnvioLoteDetailView) — quem decide incluir ou não cada documento
 *  vencido é sempre a pessoa usando o portal, nunca o código. Um mesmo
 *  documento (doc.id) aparece só uma vez na lista mesmo que case com mais
 *  de um item/base (ex.: documento de abrangência empresarial pedido pra
 *  "matriz e filiais") — mesma ideia de dedup por id já usada em
 *  processarLote() pra não duplicar entradas no ZIP. */
function listarDocumentosVencidosParaProcessar(solicitacao, companies) {
  const companiesPorId = new Map((companies || []).map((c) => [c.id, c]));
  const vistos = new Map(); // doc.id -> { doc, itemNome, baseLabel }
  (solicitacao.documentacoesSolicitadas || []).forEach((item) => {
    Object.keys(item.statusPorBase || {}).forEach((baseId) => {
      if (item.statusPorBase[baseId] === "nao_aplicavel") return;
      const company = companiesPorId.get(baseId);
      if (!company) return;
      const r = matchChecklistItemToCompany(loteItemParaMatch(item), company);
      const candidatos =
        r.status === "encontrado" ? [r.doc] : r.status === "grupo" || r.status === "ambiguo" ? r.candidatos : [];
      candidatos.forEach((doc) => {
        if (!doc || doc.status !== "vencido" || vistos.has(doc.id)) return;
        vistos.set(doc.id, { doc, itemNome: item.nome, baseLabel: companyLabelFor(company) });
      });
    });
  });
  return [...vistos.values()];
}
/** analisarLote: parte SÍNCRONA e sem efeitos colaterais de processarLote —
 *  decide, AO VIVO, quais documentos entram no ZIP e com que numeração
 *  (casamento item×base). Usada por processarLote (que gera o ZIP) e pela
 *  PRÉ-VISUALIZAÇÃO do ZIP na tela (pedido da Iasmin, 2026-10-07: "permitir
 *  pré-visualizar os arquivos que irão para a pasta em zip, podendo
 *  desmarcar algum arquivo") — as duas nunca divergem porque é o MESMO
 *  código. `excluirDocIds`: Set de `doc.id` (ou id de anexo manual)
 *  desmarcados pela pessoa; esses nunca entram, e a numeração já sai
 *  recalculada sem eles. `permitirVencidos`: ver processarLote. Cada entrada
 *  traz `itemNome`/`baseLabel` só para exibição. */
function analisarLote(solicitacao, { companies, permitirVencidos, excluirDocIds } = {}) {
  const companiesPorId = new Map((companies || []).map((c) => [c.id, c]));
  function vencidoPermitido(doc) {
    return !doc || doc.status !== "vencido" || permitirVencidos == null || permitirVencidos.has(doc.id);
  }
  function docPermitido(doc) {
    return vencidoPermitido(doc) && !(doc && excluirDocIds && excluirDocIds.has(doc.id));
  }
  const entradasNumeradas = [];
  const anexosConsumidos = new Set();
  let itemContador = 0;
  let algumRecebivel = false;
  const itensAtualizados = (solicitacao.documentacoesSolicitadas || []).map((item) => {
    const statusPorBase = { ...(item.statusPorBase || {}) };
    const resolvidosDoItem = [];
    // Documento de abrangência empresarial (Contratos Sociais, Contabilidade,
    // Seguros gerais, Planos/Procedimentos/Manuais, e qualquer outro marcado
    // "empresa"/"corporativa") é o MESMO arquivo físico repetido em
    // `company.documentos` de cada base a que se aplica (mesmo `id` — ver
    // useDerived/confirmados acima), nunca um documento diferente por base.
    // Sem esta deduplicação, pedir esse documento pra "Matriz e Filial 0004"
    // casava com ele 2x (uma vez por base) e ele entrava 2x no ZIP com
    // números diferentes, como se fossem arquivos distintos — bug real
    // relatado pela Iasmin, 2026-09-28 ("documentos abrangentes de toda
    // empresa [...] não precisam ser repetidos, só basta enviar uma vez pra
    // as filiais selecionadas"). `statusPorBase` continua sendo marcado pra
    // CADA base normalmente logo abaixo (cada base realmente "tem" esse
    // documento) — só a entrada no ZIP é que nunca duplica o mesmo `id`.
    // Seleção manual (2026-10-27, pedido da Iasmin): `item.docsEscolhidos` guarda os ids
    // dos documentos que ela escolheu ao editar a documentação solicitada (ex.: só UMA
    // alteração contratual em vez de todas). Vazio/ausente = automático (todos os
    // encontrados). Se nenhum dos escolhidos existir mais no catálogo, volta ao automático.
    const escolhidosDoItem = Array.isArray(item.docsEscolhidos) && item.docsEscolhidos.length > 0 ? new Set(item.docsEscolhidos) : null;
    const idsCorporativosJaIncluidos = new Set();
    function pushResolvido(doc, baseLabel) {
      const ehCorporativo = doc.abrangencia === "empresa" || doc.abrangencia === "corporativa";
      if (ehCorporativo) {
        if (idsCorporativosJaIncluidos.has(doc.id)) return;
        idsCorporativosJaIncluidos.add(doc.id);
      }
      resolvidosDoItem.push({ doc, baseLabel });
    }
    Object.keys(statusPorBase).forEach((baseId) => {
      const stAtual = statusPorBase[baseId];
      if (stAtual === "nao_aplicavel") return;
      const company = companiesPorId.get(baseId);
      // Vários arquivos podem ser anexados ao mesmo item×base (2026-10-27).
      const anexosDoItemBase = (solicitacao.anexosRecebidos || []).filter(
        (a) => a.itemAssociadoId === item.id && a.baseId === baseId,
      );
      if (anexosDoItemBase.length > 0) {
        algumRecebivel = true;
        anexosDoItemBase.forEach((anexo) => {
          anexosConsumidos.add(anexo.id);
          // Desmarcado na pré-visualização do ZIP: não entra no pacote, mas o
          // anexo continua registrado na solicitação (nada é apagado).
          if (excluirDocIds && excluirDocIds.has(anexo.id)) return;
          resolvidosDoItem.push({
            baseLabel: company ? companyLabelFor(company) : "",
            doc: {
              id: anexo.id,
              categoria: null,
              tipo: anexo.nome,
              titulo: anexo.nome,
              arquivo: {
                driveFileId: anexo.driveFileId || null,
                assetId: anexo.assetId || null,
                mimeType: anexo.tipo || null,
                nomeOriginal: anexo.nome,
              },
              __anexoManualLote: true,
            },
          });
        });
        return;
      }
      const r = company
        ? matchChecklistItemToCompany(loteItemParaMatch(item), company)
        : { status: "sem_base", candidatos: [] };
      if (r.status === "encontrado") {
        if (docPermitido(r.doc)) {
          algumRecebivel = true;
          pushResolvido(r.doc, company ? companyLabelFor(company) : "");
          statusPorBase[baseId] = stAtual === "conferido" ? "conferido" : "recebido";
        } else {
          statusPorBase[baseId] = "pendente";
        }
      } else if (r.status === "grupo" || r.status === "ambiguo") {
        let candidatosPermitidos = r.candidatos.filter(docPermitido);
        if (escolhidosDoItem) {
          const soEscolhidos = candidatosPermitidos.filter((d) => escolhidosDoItem.has(d.id));
          if (soEscolhidos.length > 0) candidatosPermitidos = soEscolhidos;
        }
        if (candidatosPermitidos.length > 0) {
          algumRecebivel = true;
          candidatosPermitidos.forEach((doc) => pushResolvido(doc, company ? companyLabelFor(company) : ""));
          statusPorBase[baseId] = stAtual === "conferido" ? "conferido" : "recebido";
        } else {
          statusPorBase[baseId] = "pendente";
        }
      } else if (stAtual === "recebido" || stAtual === "conferido") {
        algumRecebivel = true; // não é mais localizável agora, mas confia na confirmação anterior
      } else {
        statusPorBase[baseId] = "pendente";
      }
    });
    if (resolvidosDoItem.length === 1) {
      itemContador++;
      entradasNumeradas.push({ numero: String(itemContador), doc: resolvidosDoItem[0].doc, itemNome: item.nome, baseLabel: resolvidosDoItem[0].baseLabel || "" });
    } else if (resolvidosDoItem.length > 1) {
      itemContador++;
      resolvidosDoItem.forEach((r, i) => {
        entradasNumeradas.push({ numero: `${itemContador}.${i + 1}`, doc: r.doc, itemNome: item.nome, baseLabel: r.baseLabel || "" });
      });
    }
    return { ...item, statusPorBase };
  });

  // Rede de segurança: um anexo cujo item/base não bateu com nenhuma chave
  // de `statusPorBase` (não deveria acontecer no fluxo normal, já que todo
  // anexo é criado a partir de um item×base existente — mas nunca some um
  // arquivo já enviado por causa de uma inconsistência de dados) ainda
  // entra no ZIP, como uma entrada numerada própria.
  (solicitacao.anexosRecebidos || []).forEach((anexo) => {
    if (anexosConsumidos.has(anexo.id)) return;
    const company = companiesPorId.get(anexo.baseId);
    if (!company) return;
    algumRecebivel = true;
    if (excluirDocIds && excluirDocIds.has(anexo.id)) return;
    itemContador++;
    entradasNumeradas.push({
      itemNome: anexo.nome,
      baseLabel: companyLabelFor(company),
      numero: String(itemContador),
      doc: {
        id: anexo.id,
        categoria: null,
        tipo: anexo.nome,
        titulo: anexo.nome,
        arquivo: {
          driveFileId: anexo.driveFileId || null,
          assetId: anexo.assetId || null,
          mimeType: anexo.tipo || null,
          nomeOriginal: anexo.nome,
        },
        __anexoManualLote: true,
      },
    });
  });

  return { entradasNumeradas, itensAtualizados, algumRecebivel };
}
/** processarLote: pipeline REAL de processamento — 7 etapas
 *  (recebimento/upload/validação/organização-classificação/compactação/
 *  armazenamento/concluído), cada uma só marcada "ok" depois de
 *  efetivamente acontecer; um erro em qualquer etapa para o fluxo ali
 *  mesmo, nunca finge sucesso das seguintes. Sempre opera sobre o MESMO
 *  registro (nunca cria um novo) — reprocessar é seguro e nunca duplica
 *  histórico (etapasProcessamento acumula, versoesZip acumula). Casamento
 *  item×base é recalculado AO VIVO contra company.documentos a cada
 *  chamada (via matchChecklistItemToCompany/buildResumoZipPlan, sem
 *  nenhuma mudança nessas funções) — nunca um resultado "congelado" de
 *  quando o item foi criado ou processado da última vez. `deps` existe só
 *  para os testes automatizados injetarem tryPersistUploadedFile/
 *  createDocumentPackageMultiBase/createZip falsos, sem depender de rede
 *  real. `permitirVencidos` (2026-09-30, pedido da Iasmin): Set de
 *  `doc.id` que a pessoa usando o portal confirmou incluir mesmo estando
 *  vencidos (ver listarDocumentosVencidosParaProcessar acima) — `null`/
 *  `undefined` (comportamento padrão de quem chama sem saber desse
 *  parâmetro novo) inclui tudo normalmente, sem nenhuma restrição extra,
 *  exatamente como sempre foi. Um documento vencido fora desse conjunto
 *  nunca entra no ZIP — a base correspondente fica "pendente" em vez de
 *  "recebido", já que o documento foi localizado mas, por decisão de
 *  quem processou, não foi incluído. */
async function processarLote(solicitacao, { companies, usuarioProcessamento, deps, permitirVencidos, excluirDocIds } = {}) {
  const _fetchDocumentFile = (deps && deps.fetchDocumentFile) || fetchDocumentFile;
  // Arquivos enviados PELO CLIENTE (formulários/RFIs/planilhas a preencher):
  // nunca entram no cruzamento com o catálogo nem contam como documento da
  // Grupoprima — só são anexados ao ZIP, numa pasta própria, sem alteração.
  const arquivosClienteAtivos = arquivosClienteReais(solicitacao.arquivosCliente).filter(
    (a) => !(excluirDocIds && excluirDocIds.has(a.id)),
  );
  const _tryPersistUploadedFile = (deps && deps.tryPersistUploadedFile) || tryPersistUploadedFile;
  const _createDocumentPackageMultiBase =
    (deps && deps.createDocumentPackageMultiBase) || createDocumentPackageMultiBase;
  const _createZip = (deps && deps.createZip) || createZip;
  const companiesPorId = new Map((companies || []).map((c) => [c.id, c]));
  // `permitirVencidos` (2026-09-30): Set de `doc.id` liberados mesmo estando
  // vencidos, confirmado pela pessoa que processou (ver
  // listarDocumentosVencidosParaProcessar acima). `null`/`undefined` mantém
  // o comportamento de sempre — inclui qualquer documento casado, vencido ou
  // não.
  function vencidoPermitido(doc) {
    return !doc || doc.status !== "vencido" || permitirVencidos == null || permitirVencidos.has(doc.id);
  }
  const etapas = [];
  function marcarEtapa(chave, status, detalhe) {
    etapas.push({ etapa: chave, status, em: new Date().toISOString(), ...(detalhe ? { detalhe } : {}) });
  }
  function falhar(chave, detalhe, itensAtualizados) {
    marcarEtapa(chave, "erro", detalhe);
    return {
      ...solicitacao,
      documentacoesSolicitadas: itensAtualizados || solicitacao.documentacoesSolicitadas,
      etapasProcessamento: [...(solicitacao.etapasProcessamento || []), ...etapas],
      status: "erro",
      usuarioProcessamento: usuarioProcessamento || solicitacao.usuarioProcessamento || null,
      processadoEm: new Date().toISOString(),
    };
  }

  // Passo único de análise: para cada (item x base) ainda não não-aplicável,
  // tenta casar AO VIVO com o catálogo real da base A CADA processamento —
  // mesmo que o item já estivesse "recebido"/"conferido" de uma vez
  // anterior — porque é assim que reprocessar/gerar uma nova versão do ZIP
  // volta a incluir esse documento de novo (senão a 2ª versão do ZIP saía
  // sem os itens que só foram casados automaticamente, nunca anexados).
  // QUAL documento casou nunca é gravado "congelado". Quando o casamento
  // entra de fato no ZIP gerado, o STATUS passa a refletir isso (nunca
  // rebaixa um "conferido" manual pra um simples "recebido"); quando não é
  // mais localizável mas já estava recebido/conferido antes, mantém a
  // confirmação anterior (confia no que já foi confirmado por alguém).
  //
  // Numeração do ZIP (pedido explícito da Iasmin, 2026-09-23, após ver o
  // resultado real: todo arquivo saía numerado "1 -" e os arquivos vinham
  // segregados em pastas "Matriz"/"Filial X"): o número principal (1, 2,
  // 3...) segue a ORDEM das documentações solicitadas — nunca reinicia por
  // base, e só avança para uma documentação que de fato resultou em algo
  // (recebido/casado). Quando essa documentação resolve em UMA única
  // base/documento, o arquivo fica só "N - <documento>"; quando resolve em
  // VÁRIAS bases (ex.: "CNPJ de matriz e filiais") ou em vários candidatos
  // dentro da mesma base (categoria inteira/ambíguo), cada um vira
  // "N.1 - <documento>", "N.2 - <documento>"... SEMPRE com sub-número,
  // mesmo a primeira base (nunca um "N -" bruto seguido de "N.1 -" só nas
  // demais) — o nome de cada documento já inclui "Matriz"/"Filial X" quando
  // aplicável (mesmo título mostrado na tela), então isso sozinho já
  // distingue as bases. E o ZIP fica SEMPRE em lista única, na raiz do
  // pacote — sem nenhuma pasta por base — pedido explícito da Iasmin:
  // pastas "Matriz"/"Filial X" atrapalhavam mais do que ajudavam, mesmo
  // quando a solicitação tinha só 2 documentações.
  const { entradasNumeradas, itensAtualizados, algumRecebivel } = analisarLote(solicitacao, {
    companies,
    permitirVencidos,
    excluirDocIds,
  });
  if (!algumRecebivel && arquivosClienteAtivos.length === 0) {
    return falhar(
      "recebimento",
      "Nenhuma documentação recebida (anexada) nem localizada automaticamente no catálogo — anexe ao menos um documento, marque algum item como recebido, ou aguarde a chegada de algum.",
      itensAtualizados,
    );
  }
  marcarEtapa("recebimento", "ok");

  const anexosPendentes = [...(solicitacao.anexosRecebidos || []), ...arquivosClienteAtivos].filter(
    (a) => !a.driveFileId && !a.assetId,
  );
  if (anexosPendentes.length > 0) {
    return falhar(
      "upload",
      `${anexosPendentes.length} arquivo(s) recebido(s) ainda não terminou(aram) de subir para o repositório — aguarde e tente novamente.`,
      itensAtualizados,
    );
  }
  marcarEtapa("upload", "ok");
  marcarEtapa("validacao", "ok");

  if (entradasNumeradas.length === 0 && arquivosClienteAtivos.length === 0) {
    return falhar(
      "organizacao_classificacao",
      "Não foi possível organizar nenhum documento para compactar.",
      itensAtualizados,
    );
  }
  marcarEtapa("organizacao_classificacao", "ok");

  const zipName = `Grupoprima & ${sanitizeClientNameForFilename(solicitacao.cliente)} - Documentações.zip`;
  let pkg;
  try {
    pkg = await _createDocumentPackageMultiBase(entradasNumeradas, { zipName });
  } catch (e) {
    return falhar("compactacao", (e && e.message) || "Falha ao montar o pacote de documentos.", itensAtualizados);
  }
  if (!pkg || (pkg.files.length === 0 && arquivosClienteAtivos.length === 0)) {
    return falhar(
      "compactacao",
      "Nenhum dos arquivos originais foi encontrado no repositório para compactar.",
      itensAtualizados,
    );
  }
  // Arquivos do cliente: pasta própria, nome original preservado, nunca
  // sobrescreve um arquivo de mesmo nome (acrescenta " (2)"...). Com arquivos
  // do cliente, os documentos da Grupoprima passam para a pasta
  // Documentos_Grupoprima; sem eles, o ZIP segue como sempre (lista única na raiz).
  let arquivosZip = pkg.files;
  const falhasCliente = [];
  if (arquivosClienteAtivos.length > 0) {
    const usados = new Set();
    const extras = [];
    for (const a of arquivosClienteAtivos) {
      try {
        const { bytes, filename } = await _fetchDocumentFile(docDoArquivoCliente(a));
        extras.push({ name: `${ZIP_PASTA_CLIENTE}/${nomeUnicoNoZip(filename || a.nome, usados)}`, data: bytes });
      } catch (e) {
        falhasCliente.push(a.nome);
      }
    }
    if (extras.length > 0) {
      arquivosZip = [...pkg.files.map((f) => ({ ...f, name: `${ZIP_PASTA_GRUPOPRIMA}/${f.name}` })), ...extras];
    }
  }
  if (arquivosZip.length === 0) {
    return falhar("compactacao", "Nenhum dos arquivos originais foi encontrado no repositório para compactar.", itensAtualizados);
  }
  const detalhesCompactacao = [
    pkg.failed.length > 0 ? `${pkg.failed.length} arquivo(s) não puderam ser incluídos.` : null,
    falhasCliente.length > 0 ? `${falhasCliente.length} arquivo(s) do cliente não puderam ser incluídos (${falhasCliente.join(", ")}).` : null,
  ].filter(Boolean);
  marcarEtapa("compactacao", "ok", detalhesCompactacao.length > 0 ? detalhesCompactacao.join(" ") : undefined);

  let blob;
  try {
    blob = _createZip(arquivosZip);
  } catch (e) {
    return falhar("compactacao", (e && e.message) || "Falha ao compactar os documentos.", itensAtualizados);
  }
  const zipFile = new File([blob], pkg.zipName, { type: "application/zip" });
  const uploadRes = await _tryPersistUploadedFile(zipFile, {
    pasta: pastaLoteParaSolicitacao(solicitacao.cliente, solicitacao.id),
    maxBytes: 30 * 1024 * 1024,
    tentativas: 3,
  });
  if (!uploadRes.ok) {
    const mb = (zipFile.size / (1024 * 1024)).toFixed(1).replace(".", ",");
    let motivo;
    if (uploadRes.reason === "arquivo_grande_demais" || uploadRes.status === 413) {
      motivo = `O ZIP gerado tem ${mb} MB e passa do limite de envio ao repositório (30 MB). Divida as documentações em dois envios menores.`;
    } else if (uploadRes.status === 401 || uploadRes.status === 403) {
      motivo = "O servidor recusou o envio (chave de acesso do portal inválida ou expirada).";
    } else if (uploadRes.status === 0) {
      motivo = "Sem conexão com o servidor do repositório. Verifique a internet e tente novamente.";
    } else if (uploadRes.status) {
      motivo = `O Drive/servidor retornou erro (HTTP ${uploadRes.status}${uploadRes.detalhe ? ": " + uploadRes.detalhe : ""}) ao salvar o ZIP de ${mb} MB, mesmo após 3 tentativas. Tente novamente em alguns minutos.`;
    } else {
      motivo = "Não foi possível salvar o ZIP gerado no repositório agora — tente novamente em instantes.";
    }
    return falhar("armazenamento", motivo, itensAtualizados);
  }
  marcarEtapa("armazenamento", "ok");
  const novaVersao = {
    versao: (solicitacao.versoesZip || []).length + 1,
    driveFileId: uploadRes.driveFileId || null,
    assetId: uploadRes.assetId || null,
    zipFileName: pkg.zipName,
    geradoEm: new Date().toISOString(),
    geradoPor: usuarioProcessamento || null,
  };
  marcarEtapa("concluido", "ok");
  const statusGeral = computeLoteStatusGeral(itensAtualizados);
  return {
    ...solicitacao,
    documentacoesSolicitadas: itensAtualizados,
    etapasProcessamento: [...(solicitacao.etapasProcessamento || []), ...etapas],
    versoesZip: [...(solicitacao.versoesZip || []), novaVersao],
    status: statusGeral,
    usuarioProcessamento: usuarioProcessamento || solicitacao.usuarioProcessamento || null,
    processadoEm: new Date().toISOString(),
    concluidoEm: statusGeral === "concluido" ? new Date().toISOString() : solicitacao.concluidoEm || null,
  };
}
