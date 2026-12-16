/* js/envio-lote/detalhe.js — Envio em Lote: edição de item e detalhe da solicitação. */
function LoteItemEditModal({ it, companiesPorId, baseIds, companies, onClose, onSalvar }) {
  const [nome, setNome] = useState(it.nome || "");
  const nomeAlterado = nome.trim() !== (it.nome || "").trim();
  // Texto alterado, ou item que nunca teve tipo/categoria reconhecidos (ex.: criado quando "BA" ainda não era
  // entendido como base): o texto é interpretado de novo.
  const reinterpretar = nomeAlterado || (!it.tipoSugerido && !it.categoriaSugerida);
  const tipoNovo = useMemo(() => {
    if (!reinterpretar) return it.tipoSugerido || null;
    const t = tiposDistintosParaChecklist(nome.trim());
    return (t[0] && t[0].label) || null;
  }, [nome, reinterpretar, it.tipoSugerido]);
  // Texto alterado: o pedido volta a valer para as bases escolhidas no início da solicitação, ou para todas
  // se o novo texto disser "matriz e filiais"/"todas as bases". Sem alteração, mantém as bases atuais do item.
  // Texto que cita bases (ex.: "CNPJ da matriz, SP, PE e BA") vale para essas bases mesmo sem o texto ter sido alterado
  // agora — assim um item criado antes desta regra também pode ser corrigido (Salvar e reprocessar).
  const basesCitadas = useMemo(() => basesCitadasNoPedido(nome.trim(), companies), [nome, companies]);
  const escopoNovo = useMemo(
    () => (nomeAlterado || basesCitadas.length > 0 || textoPedeTodasAsBases(nome.trim()) ? escopoDeBasesDoPedido(nome.trim(), baseIds, companies) : null),
    [nomeAlterado, basesCitadas, nome, baseIds, companies],
  );
  const categoriaNova = reinterpretar ? (tipoNovo ? null : categoriaSugeridaParaTrecho(nome.trim())) : it.categoriaSugerida || null;
  const candidatos = useMemo(() => {
    const porId = new Map();
    const idsEscopo = escopoNovo || Object.keys(it.statusPorBase || {}).filter((b) => it.statusPorBase[b] !== "nao_aplicavel");
    idsEscopo.forEach((baseId) => {
      if ((it.statusPorBase || {})[baseId] === "nao_aplicavel") return;
      const company = companiesPorId.get(baseId);
      if (!company) return;
      const r = matchChecklistItemToCompany(
        loteItemParaMatch({ ...it, nome: nome.trim() || it.nome, tipoSugerido: tipoNovo, categoriaSugerida: categoriaNova }),
        company,
      );
      const docs = r.status === "encontrado" ? [r.doc] : r.status === "grupo" || r.status === "ambiguo" ? r.candidatos : [];
      docs.forEach((d) => {
        const atual = porId.get(d.id) || { doc: d, bases: [] };
        const label = companyLabelFor(company);
        if (label && !atual.bases.includes(label)) atual.bases.push(label);
        porId.set(d.id, atual);
      });
    });
    return [...porId.values()];
  }, [it, nome, tipoNovo, nomeAlterado, companiesPorId, escopoNovo, categoriaNova]);
  const ehPedidoApolice = tipoNovo === "Apólice" || tipoNovo === "Apólice RCTR-C" || tipoNovo === "Apólice RC-DC" || tipoNovo === "Apólice RC-V" || it.categoriaSugerida === "seguros";
  const ignoradas = useMemo(() => {
    if (!ehPedidoApolice) return [];
    const ids = new Set(candidatos.map((c) => c.doc.id));
    const porId = new Map();
    Object.keys(it.statusPorBase || {}).forEach((baseId) => {
      const company = companiesPorId.get(baseId);
      if (company) apolicesNaoIncluidas(company, ids).forEach((x) => porId.set(x.doc.id, x));
    });
    return [...porId.values()];
  }, [ehPedidoApolice, candidatos, it, companiesPorId]);
  const [selecionados, setSelecionados] = useState(() => (Array.isArray(it.docsEscolhidos) && it.docsEscolhidos.length > 0 ? new Set(it.docsEscolhidos) : null));
  // null = automático (todos os encontrados marcados)
  useEffect(() => {
    // texto do pedido alterado: a escolha manual anterior de documentos deixa de valer (volta ao automático)
    if (nomeAlterado) setSelecionados(null);
  }, [nomeAlterado, nome]);
  const marcado = (id) => (selecionados === null ? true : selecionados.has(id));
  function alternar(id) {
    const base = selecionados === null ? new Set(candidatos.map((c) => c.doc.id)) : new Set(selecionados);
    if (base.has(id)) base.delete(id);
    else base.add(id);
    setSelecionados(base);
  }
  const idsMarcados = candidatos.map((c) => c.doc.id).filter(marcado);
  const todosMarcados = candidatos.length > 0 && idsMarcados.length === candidatos.length;
  const semNenhum = candidatos.length > 0 && idsMarcados.length === 0;
  const nomeVazio = nome.trim() === "";
  function salvar(reprocessar) {
    if (nomeVazio || semNenhum) return;
    onSalvar(
      {
        nome: nome.trim(),
        tipoSugerido: tipoNovo,
        categoriaSugerida: categoriaNova,
        docsEscolhidos: todosMarcados || candidatos.length === 0 ? null : idsMarcados,
        escopoBaseIds: escopoNovo,
      },
      reprocessar,
    );
  }
  return React.createElement(
    "div",
    { className: "docs-modal-overlay", onClick: onClose },
    React.createElement(
      "div",
      { className: "docs-modal homolog-form-modal lote-previa-modal", "data-testid": "lote-item-edit-modal", onClick: (e) => e.stopPropagation() },
      React.createElement(
        "div",
        { className: "docs-modal-head" },
        React.createElement(
          "div",
          null,
          React.createElement("div", { className: "docs-modal-title" }, React.createElement(Pencil, { size: 16 }), " Editar documentação solicitada"),
          React.createElement("div", { className: "docs-modal-sub" }, "Ajuste o pedido e escolha quais documentos encontrados entram no ZIP."),
        ),
        React.createElement("button", { className: "icon-btn-dark", onClick: onClose, "aria-label": "Fechar" }, React.createElement(X, { size: 18 })),
      ),
      React.createElement(
        "div",
        { className: "docs-modal-body" },
        React.createElement(
          "label",
          { className: "homolog-field" },
          React.createElement("span", null, "Descrição do pedido"),
          React.createElement("input", { type: "text", value: nome, onChange: (e) => setNome(e.target.value), "data-testid": "lote-item-edit-nome" }),
          reinterpretar && React.createElement("small", { className: "homolog-bases-hint" }, tipoNovo ? `Tipo reconhecido: ${tipoNovo}. A seleção de documentos é refeita.` : categoriaNova ? "Categoria reconhecida. A seleção de documentos é refeita." : "Tipo de documento não reconhecido neste texto."),
          (nomeAlterado || basesCitadas.length > 0) &&
            React.createElement(
              "small",
              { className: "homolog-bases-hint", "data-testid": "lote-item-edit-escopo" },
              textoPedeTodasAsBases(nome.trim())
                ? "Bases: todas as bases cadastradas (o texto diz “matriz e filiais”/“todas as bases”)."
                : basesCitadas.length > 0
                ? `Bases citadas no texto: ${basesCitadas.map((c) => (c.tipo === "Matriz" ? "Matriz" : `${c.uf} (Filial ${c.id})`)).join(", ")}.`
                : `Bases: as selecionadas no início da solicitação (${(baseIds || []).map((b) => { const c = companiesPorId.get(b); return c ? companyLabelFor(c) : b; }).join(", ") || "nenhuma"}).`,
            ),
        ),
        React.createElement(
          "div",
          { className: "lote-previa-toolbar", style: { marginTop: 10 } },
          React.createElement("span", { className: "lote-previa-contador" }, candidatos.length === 0 ? "Nenhum documento encontrado no catálogo para este pedido." : `${idsMarcados.length} de ${candidatos.length} documento(s) selecionado(s)${selecionados === null ? " (automático)" : ""}`),
          candidatos.length > 1 &&
            React.createElement("button", { type: "button", className: "mini-download-btn", onClick: () => setSelecionados(null) }, "Usar todos (automático)"),
          candidatos.length > 1 &&
            React.createElement("button", { type: "button", className: "mini-download-btn", onClick: () => setSelecionados(new Set()) }, "Desmarcar todos"),
        ),
        candidatos.map((c) =>
          React.createElement(
            "label",
            { key: c.doc.id, className: "lote-previa-linha" + (marcado(c.doc.id) ? "" : " desmarcado"), "data-testid": "lote-item-edit-doc" },
            React.createElement("input", { type: "checkbox", checked: marcado(c.doc.id), onChange: () => alternar(c.doc.id), "aria-label": `Usar ${docTituloExibido(c.doc)}` }),
            React.createElement(
              "div",
              { className: "lote-previa-info" },
              React.createElement("span", { className: "homolog-anexo-nome" }, docTituloExibido(c.doc)),
              React.createElement(
                "div",
                { className: "lote-previa-meta" },
                [c.bases.join(", "), c.doc.emissao ? `emissão ${c.doc.emissao}` : null, c.doc.versao || null, c.doc.status === "vencido" ? "vencido" : null].filter(Boolean).join(" · "),
              ),
            ),
          ),
        ),
        semNenhum && React.createElement("div", { className: "lote-previa-vencido lote-previa-naoenc" }, React.createElement(AlertTriangle, { size: 12 }), " Marque ao menos um documento."),
        ignoradas.length > 0 &&
          React.createElement(
            "div",
            { className: "lote-previa-ignoradas", "data-testid": "lote-item-edit-ignoradas" },
            React.createElement("div", { className: "lote-previa-meta", style: { fontWeight: 700, marginBottom: 4 } }, "Apólices da base que não entraram na seleção"),
            ignoradas.map((x) => React.createElement("div", { key: x.doc.id, className: "lote-previa-meta" }, docTituloExibido(x.doc), " — ", x.motivo)),
          ),
      ),
      React.createElement(
        "div",
        { className: "homolog-form-actions", style: { padding: "12px 16px" } },
        React.createElement("button", { type: "button", className: "filters-clear-btn", onClick: onClose, style: { flex: "none" } }, "Cancelar"),
        React.createElement("button", { type: "button", className: "mini-download-btn", disabled: nomeVazio || semNenhum, onClick: () => salvar(false), "data-testid": "lote-item-edit-salvar" }, "Salvar"),
        React.createElement("button", { type: "button", className: "doc-download-btn", disabled: nomeVazio || semNenhum, onClick: () => salvar(true), "data-testid": "lote-item-edit-reprocessar" }, "Salvar e reprocessar"),
      ),
    ),
  );
}
/** EnvioLoteDetailView: tela de UMA solicitação — documentações solicitadas
 *  (uma linha por item, expandida por base), compilado da documentação
 *  (contadores derivados ao vivo), etapas do último processamento,
 *  histórico de versões do ZIP e ação de processar/reprocessar. */
function EnvioLoteDetailView({ item, companies, onBack, onNotify, onView, onUpdate, onDelete, currentUser, onAbrirHomologacao }) {
  const [processando, setProcessando] = useState(false);
  const [novoItemNome, setNovoItemNome] = useState("");
  const [enviandoAnexoChave, setEnviandoAnexoChave] = useState(null);
  const [observacoes, setObservacoes] = useState(item.observacoes || "");
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  // verOriginalOpen: modal com o texto BRUTO da solicitação original do
  // usuário (pedido explícito da Iasmin, 2026-09-28: "adicione um botão pra
  // que seja possível também ver qual foi a solicitação do usuário pra o
  // envio das documentações em lote") — mostra `textoSolicitacaoOriginal`
  // tal como foi digitado/colado ou extraído do arquivo enviado, nunca a
  // interpretação já feita pelo portal (que já aparece em "Documentações
  // solicitadas" logo abaixo). Disponível pra qualquer perfil que já pode
  // ver a solicitação (não é uma ação administrativa como excluir).
  const [verOriginalOpen, setVerOriginalOpen] = useState(false);
  // itemEditandoId: documentação solicitada aberta no modal "Editar" (2026-10-27);
  // reprocessarAposRef: depois de "Salvar e reprocessar", espera o registro atualizado
  // chegar e então abre a pré-visualização do ZIP (handleProcessar).
  const [itemEditandoId, setItemEditandoId] = useState(null);
  const reprocessarAposRef = useRef(null);
  // vencidosPendentes/vencidosSelecionados (2026-09-30, pedido explícito da
  // Iasmin: "quando for solicitado algum documento que esteja vencido no
  // envio de documentação em lote, adicione um aviso sobre o vencimento e
  // pergunte ao usuário se ele ainda quer que a documentação seja
  // adicionada a pasta zip ou não") — `vencidosPendentes` é `null` quando o
  // modal de confirmação está fechado, ou a lista (vinda de
  // listarDocumentosVencidosParaProcessar) quando handleProcessar encontrou
  // ao menos 1 documento vencido casado e precisa perguntar antes de gerar
  // o ZIP. `vencidosSelecionados` guarda os `doc.id` que a pessoa deixou
  // marcados pra incluir mesmo vencidos (começa com todos marcados — mesmo
  // comportamento de sempre, só que agora com aviso explícito).
  const [vencidosPendentes, setVencidosPendentes] = useState(null);
  const [vencidosSelecionados, setVencidosSelecionados] = useState(new Set());
  // Pré-visualização do ZIP (2026-10-07, pedido da Iasmin): `previaAberta`
  // abre o modal com TODOS os arquivos que entrariam no pacote;
  // `previaDesmarcados` guarda os `doc.id` que a pessoa tirou da seleção.
  const [previaAberta, setPreviaAberta] = useState(false);
  const [previaDesmarcados, setPreviaDesmarcados] = useState(new Set());
  const [mostrarAddCliente, setMostrarAddCliente] = useState(false);
  const [enviandoArquivosCliente, setEnviandoArquivosCliente] = useState(false);
  const arquivosClienteDetalheRef = useRef(null);
  // `arquivosClienteBrutos` preserva qualquer item antigo "tipoItem: texto" ao regravar a lista; a tela só
  // lida com os arquivos de verdade (`arquivosCliente`).
  const arquivosClienteBrutos = item.arquivosCliente || [];
  const arquivosCliente = arquivosClienteReais(arquivosClienteBrutos);
  const informacoesSalvas = informacoesClienteDoLote(item);
  const [informacoesEdit, setInformacoesEdit] = useState(informacoesSalvas);
  useEffect(() => {
    setInformacoesEdit(informacoesSalvas);
  }, [informacoesSalvas]);
  // isAdmin: exclusão da solicitação restrita a Administrador (pedido
  // explícito da Iasmin, 2026-09-28), mesmo gate já usado pra excluir um
  // documento do catálogo (DocRowActions) — nunca aberto pros perfis
  // Comercial/Consulta, mesmo que eles possam criar/processar solicitações
  // de envio em lote normalmente.
  const isAdmin = can(currentUser, "excluirDocumentos");
  const companiesPorId = useMemo(() => new Map(companies.map((c) => [c.id, c])), [companies]);

  function persistPatch(patch) {
    onUpdate(patch);
  }
  function handleSalvarItemEditado(itemId, campos, reprocessar) {
    const documentacoesSolicitadas = item.documentacoesSolicitadas.map((it) => {
      if (it.id !== itemId) return it;
      const novo = { ...it, nome: campos.nome, tipoSugerido: campos.tipoSugerido, categoriaSugerida: campos.categoriaSugerida };
      if (Array.isArray(campos.escopoBaseIds)) {
        novo.statusPorBase = statusPorBaseParaEscopo(
          it.statusPorBase,
          campos.escopoBaseIds,
          (item.anexosRecebidos || []).filter((a) => a.itemAssociadoId === it.id),
        );
      }
      if (campos.docsEscolhidos && campos.docsEscolhidos.length > 0) novo.docsEscolhidos = campos.docsEscolhidos;
      else delete novo.docsEscolhidos;
      return novo;
    });
    persistPatch({ documentacoesSolicitadas, status: computeLoteStatusGeral(documentacoesSolicitadas) });
    logDocumentAction("editou_documentacao_lote", {
      cliente: item.cliente,
      documento: campos.nome,
      selecao: campos.docsEscolhidos && campos.docsEscolhidos.length > 0 ? `${campos.docsEscolhidos.length} documento(s) escolhido(s)` : "automática",
    });
    setItemEditandoId(null);
    if (reprocessar) reprocessarAposRef.current = { itemId, sig: JSON.stringify([campos.nome, campos.docsEscolhidos || null]) };
    else onNotify?.("Documentação atualizada. Use \"Processar\" para gerar o ZIP novamente com a nova seleção.", "info");
  }
  useEffect(() => {
    const pend = reprocessarAposRef.current;
    if (!pend) return;
    const atual = (item.documentacoesSolicitadas || []).find((x) => x.id === pend.itemId);
    if (atual && JSON.stringify([atual.nome, atual.docsEscolhidos || null]) === pend.sig) {
      reprocessarAposRef.current = null;
      handleProcessar();
    }
  }, [item]);
  async function handleExcluir() {
    setExcluindo(true);
    await onDelete?.(item.id);
  }
  function alterarStatus(itemId, baseId, novoStatus) {
    const documentacoesSolicitadas = item.documentacoesSolicitadas.map((it) =>
      it.id !== itemId ? it : { ...it, statusPorBase: { ...it.statusPorBase, [baseId]: novoStatus } },
    );
    persistPatch({ documentacoesSolicitadas, status: computeLoteStatusGeral(documentacoesSolicitadas) });
    const itemRef = item.documentacoesSolicitadas.find((it) => it.id === itemId);
    logDocumentAction("alterou_status_documentacao_lote", {
      cliente: item.cliente,
      documento: itemRef?.nome,
      base: companyLabelFor(companiesPorId.get(baseId)),
      status: novoStatus,
    });
  }
  async function handleAnexarArquivo(itemId, baseId, arquivos) {
    const files = (Array.isArray(arquivos) ? arquivos : [arquivos]).filter(Boolean);
    if (files.length === 0) return;
    const chave = `${itemId}:${baseId}`;
    setEnviandoAnexoChave(chave);
    const novos = [];
    let falhas = 0;
    for (const file of files) {
      const res = await tryPersistUploadedFile(file, { pasta: pastaLoteParaSolicitacao(item.cliente, item.id) });
      if (!res.ok) falhas++;
      novos.push({
        id: `anexo-lote-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        nome: file.name,
        tamanho: file.size,
        tipo: file.type || "application/octet-stream",
        driveFileId: res.ok ? res.driveFileId || null : null,
        assetId: res.ok ? res.assetId || null : null,
        itemAssociadoId: itemId,
        baseId,
        enviadoPor: currentUser?.nome || "Usuário do portal",
        enviadoEm: new Date().toISOString(),
      });
    }
    const documentacoesSolicitadas = item.documentacoesSolicitadas.map((it) =>
      it.id !== itemId ? it : { ...it, statusPorBase: { ...it.statusPorBase, [baseId]: "recebido" } },
    );
    persistPatch({
      documentacoesSolicitadas,
      anexosRecebidos: [...(item.anexosRecebidos || []), ...novos],
      status: computeLoteStatusGeral(documentacoesSolicitadas),
    });
    setEnviandoAnexoChave(null);
    novos.forEach((n) =>
      logDocumentAction("upload_arquivo_lote", {
        cliente: item.cliente,
        arquivo: n.nome,
        base: companyLabelFor(companiesPorId.get(baseId)),
      }),
    );
    onNotify?.(
      falhas === 0
        ? files.length === 1
          ? `"${files[0].name}" anexado.`
          : `${files.length} arquivos anexados.`
        : `${files.length} arquivo(s) anexado(s); ${falhas} não pôde(ram) ser salvo(s) no repositório agora — tente reenviar depois.`,
      falhas === 0 ? "info" : "error",
    );
  }
  function handleRemoverAnexo(anexo) {
    // Só volta a "solicitado" quando não sobrar nenhum outro anexo do mesmo item×base.
    const sobram = (item.anexosRecebidos || []).some((a) => a.id !== anexo.id && a.itemAssociadoId === anexo.itemAssociadoId && a.baseId === anexo.baseId);
    const documentacoesSolicitadas = item.documentacoesSolicitadas.map((it) =>
      it.id !== anexo.itemAssociadoId || sobram ? it : { ...it, statusPorBase: { ...it.statusPorBase, [anexo.baseId]: "solicitado" } },
    );
    persistPatch({
      documentacoesSolicitadas,
      anexosRecebidos: (item.anexosRecebidos || []).filter((a) => a.id !== anexo.id),
      status: computeLoteStatusGeral(documentacoesSolicitadas),
    });
    logDocumentAction("removeu_arquivo_lote", { cliente: item.cliente, arquivo: anexo.nome });
  }
  async function handleAdicionarArquivosCliente(files) {
    if (!files || files.length === 0) return;
    setEnviandoArquivosCliente(true);
    const envio = await enviarArquivosClienteLote(files, { cliente: item.cliente, loteId: item.id, usuarioNome: currentUser?.nome });
    persistPatch({ arquivosCliente: [...arquivosClienteBrutos, ...envio.entradas] });
    setEnviandoArquivosCliente(false);
    logDocumentAction("adicionou_arquivo_cliente_lote", { cliente: item.cliente, quantidade: envio.entradas.length });
    onNotify?.(
      envio.falhas.length
        ? `${envio.entradas.length} arquivo(s) adicionado(s); ${envio.falhas.length} não pôde(ram) ser salvo(s) no repositório agora — remova e reenvie antes de gerar o ZIP.`
        : `${envio.entradas.length} arquivo(s) do cliente adicionado(s).`,
      envio.falhas.length ? "error" : "info",
    );
  }
  function handleSalvarInformacoesCliente() {
    const texto = String(informacoesEdit || "").trim().slice(0, TEXTO_CLIENTE_MAX_CHARS);
    // grava no campo próprio e remove qualquer item antigo "texto" da lista de arquivos
    persistPatch({ informacoesCliente: texto, arquivosCliente: arquivosClienteReais(arquivosClienteBrutos) });
    logDocumentAction("atualizou_solicitacao_lote", { cliente: item.cliente, campo: "informacoes_cliente" });
    onNotify?.("Informações do cliente salvas.", "info");
  }
  function handleRemoverArquivoCliente(a) {
    persistPatch({ arquivosCliente: arquivosClienteBrutos.filter((x) => x.id !== a.id) });
    logDocumentAction("removeu_arquivo_cliente_lote", { cliente: item.cliente, arquivo: a.nome });
  }
  function handleAdicionarItem() {
    if (!novoItemNome.trim()) return;
    const tipos = tiposDistintosParaChecklist(novoItemNome.trim());
    const basesAplicaveis = escopoDeBasesDoPedido(novoItemNome.trim(), item.baseIds, companies);
    const statusPorBase = {};
    basesAplicaveis.forEach((bId) => {
      statusPorBase[bId] = "solicitado";
    });
    const novoItem = {
      id: `chk-manual-${Date.now().toString(36)}`,
      nome: novoItemNome.trim(),
      tipoSugerido: tipos[0]?.label || null,
      categoriaSugerida: null,
      origem: "manual",
      statusPorBase,
      observacao: null,
    };
    const documentacoesSolicitadas = [...item.documentacoesSolicitadas, novoItem];
    persistPatch({ documentacoesSolicitadas, status: computeLoteStatusGeral(documentacoesSolicitadas) });
    logDocumentAction("adicionou_documentacao_lote", { cliente: item.cliente, documento: novoItem.nome });
    setNovoItemNome("");
    onNotify?.(`"${novoItem.nome}" adicionado à solicitação.`, "info");
  }
  async function executarProcessamento(permitirVencidos, excluirDocIds) {
    setProcessando(true);
    const usuarioProcessamento = { nome: currentUser?.nome || "Usuário do portal", email: currentUser?.email || "" };
    const atualizado = await processarLote(item, { companies, usuarioProcessamento, permitirVencidos, excluirDocIds });
    persistPatch(atualizado);
    setProcessando(false);
    logDocumentAction("processou_lote", { cliente: item.cliente, status: atualizado.status });
    if (atualizado.status === "erro") {
      const ultimaEtapa = (atualizado.etapasProcessamento || []).slice(-1)[0];
      onNotify?.(
        `Erro no processamento (${ultimaEtapa?.etapa || "?"}): ${ultimaEtapa?.detalhe || "tente novamente."}`,
        "error",
      );
    } else {
      const versaoAtual = (atualizado.versoesZip || []).length;
      logDocumentAction("gerou_zip_lote", { cliente: item.cliente, versao: versaoAtual });
      if (atualizado.status === "concluido") logDocumentAction("concluiu_lote", { cliente: item.cliente });
      onNotify?.(
        atualizado.status === "concluido"
          ? `Processamento concluído — ZIP gerado (versão ${versaoAtual}).`
          : `Processamento concluído com pendências — ZIP gerado (versão ${versaoAtual}).`,
        "info",
      );
    }
  }
  // handleProcessar: antes de gerar o ZIP de fato, verifica se algum
  // documento que seria incluído está vencido — se estiver, abre o modal de
  // confirmação (vencidosPendentes) em vez de processar direto; só quando
  // não há nenhum vencido casado (ou depois que a pessoa já respondeu ao
  // modal) é que o processamento acontece de verdade via
  // executarProcessamento.
  function handleProcessar() {
    // Pré-visualização (2026-10-07): sempre que houver ao menos um arquivo
    // para o ZIP, a pessoa confere/desmarca antes de gerar. Vencidos já
    // aparecem sinalizados na própria lista (substitui o modal separado de
    // vencidos neste fluxo). Sem nenhum arquivo, segue direto pra
    // processarLote, que devolve a mensagem de erro de sempre.
    const previa = analisarLote(item, { companies }).entradasNumeradas;
    if (previa.length === 0 && arquivosCliente.length === 0) {
      executarProcessamento(null, null);
      return;
    }
    setPreviaDesmarcados(new Set());
    setPreviaAberta(true);
  }
  function handleCancelarPrevia() {
    setPreviaAberta(false);
  }
  function togglePreviaDoc(docId) {
    setPreviaDesmarcados((prev) => {
      const next = new Set(prev);
      if (next.has(docId)) next.delete(docId);
      else next.add(docId);
      return next;
    });
  }
  function handleConfirmarPrevia() {
    const todas = analisarLote(item, { companies }).entradasNumeradas;
    const excluir = new Set(previaDesmarcados);
    const permitirVencidos = new Set(
      todas.filter((e) => e.doc && e.doc.status === "vencido" && !excluir.has(e.doc.id)).map((e) => e.doc.id),
    );
    setPreviaAberta(false);
    executarProcessamento(permitirVencidos, excluir);
  }
  function handleCancelarVencidos() {
    setVencidosPendentes(null);
  }
  function handleConfirmarVencidos() {
    const permitir = new Set(vencidosSelecionados);
    setVencidosPendentes(null);
    executarProcessamento(permitir);
  }
  function toggleVencidoSelecionado(docId) {
    setVencidosSelecionados((prev) => {
      const next = new Set(prev);
      if (next.has(docId)) next.delete(docId);
      else next.add(docId);
      return next;
    });
  }
  async function handleBaixarZip() {
    const ultimaVersao = (item.versoesZip || []).slice(-1)[0];
    if (!ultimaVersao) return;
    const doc = {
      id: `zip-lote-${item.id}-v${ultimaVersao.versao}`,
      nome: ultimaVersao.zipFileName,
      tipo: "application/zip",
      driveFileId: ultimaVersao.driveFileId,
      assetId: ultimaVersao.assetId,
    };
    await downloadHomologAnexo(doc, { onNotify });
    logDocumentAction("baixou_zip_lote", { cliente: item.cliente, versao: ultimaVersao.versao });
  }
  function handleSalvarObservacoes() {
    persistPatch({ observacoes });
    logDocumentAction("atualizou_solicitacao_lote", { cliente: item.cliente, campo: "observacoes" });
    onNotify?.("Observações salvas.", "info");
  }
  async function handleVer(doc) {
    await viewDocument(doc, { onNotify, company: null, onView });
  }
  async function handleBaixar(doc) {
    await downloadDocument(null, doc, { onNotify });
  }

  // Linhas da pré-visualização do ZIP: lista COMPLETA (nada desmarcado) +
  // a numeração que cada arquivo terá DEPOIS das exclusões (mesma função que
  // gera o ZIP — ver analisarLote).
  const previaLinhas = useMemo(() => {
    if (!previaAberta) return [];
    const todas = analisarLote(item, { companies }).entradasNumeradas;
    const finais = analisarLote(item, { companies, excluirDocIds: previaDesmarcados }).entradasNumeradas;
    const numeroFinal = new Map(finais.map((e) => [e.doc.id, e.numero]));
    return todas.map((e) => ({ ...e, numeroFinal: numeroFinal.get(e.doc.id) || null }));
  }, [previaAberta, previaDesmarcados, item, companies]);
  // Documentações pedidas que NÃO foram encontradas no catálogo (sem anexo
  // manual): avisadas claramente na pré-visualização do ZIP.
  const previaNaoEncontrados = useMemo(() => {
    if (!previaAberta) return [];
    const r = analisarLote(item, { companies }).itensAtualizados;
    const lista = [];
    r.forEach((it) => {
      Object.entries(it.statusPorBase || {}).forEach(([baseId, st]) => {
        if (st === "pendente") lista.push(`${it.nome} (${companyLabelFor(companiesPorId.get(baseId)) || baseId})`);
      });
    });
    return lista;
  }, [previaAberta, item, companies]);
  const compilado = useMemo(() => {
    let solicitados = 0,
      recebidos = 0,
      pendentes = 0,
      naoAplicaveis = 0;
    (item.documentacoesSolicitadas || []).forEach((it) => {
      Object.values(it.statusPorBase || {}).forEach((st) => {
        solicitados++;
        if (st === "recebido" || st === "conferido") recebidos++;
        else if (st === "pendente") pendentes++;
        else if (st === "nao_aplicavel") naoAplicaveis++;
      });
    });
    const processados = (item.versoesZip || []).length > 0 ? recebidos : 0;
    return { solicitados, recebidos, pendentes, naoAplicaveis, processados };
  }, [item]);

  return React.createElement(
    "div",
    { className: "view" },
    React.createElement(
      "button",
      { className: "back-btn", onClick: onBack },
      React.createElement(ArrowLeft, { size: 15 }),
      " Voltar ao histórico",
    ),
    React.createElement(
      "header",
      { className: "company-header" },
      React.createElement(
        "div",
        { className: "company-header-top" },
        React.createElement(
          "div",
          { className: "integ-header-tags" },
          React.createElement("span", { className: "company-header-tag" }, "ENVIO DE DOCUMENTAÇÕES EM LOTE"),
          item.tipoSolicitacao && React.createElement(LoteTipoTag, { tipo: item.tipoSolicitacao }),
        ),
        React.createElement(LoteStatusBadge, { status: item.status }),
      ),
      React.createElement("h1", null, item.cliente),
      React.createElement(
        "p",
        { className: "company-header-legal" },
        "Solicitado por ",
        item.usuarioSolicitante?.nome,
        " · em ",
        formatAuditWhen(new Date(item.criadoEm)),
        " · bases: ",
        (item.baseIds || []).map((bId) => companyLabelFor(companiesPorId.get(bId))).filter(Boolean).join(", "),
        item.concluidoEm ? ` · concluído em ${formatAuditWhen(new Date(item.concluidoEm))}` : "",
      ),
      React.createElement(
        "div",
        { className: "lote-status-actions" },
        // Ver solicitação original: pedido explícito da Iasmin
        // (2026-09-28) — mostra o texto BRUTO digitado/colado ou extraído
        // do arquivo enviado na criação, nunca a interpretação já feita
        // pelo portal. Disponível pra qualquer perfil (não é ação
        // administrativa).
        React.createElement(
          "button",
          {
            className: "doc-view-btn",
            onClick: () => setVerOriginalOpen(true),
            title: "Ver o texto original da solicitação feita pelo usuário",
          },
          React.createElement(Eye, { size: 14 }),
          " Ver solicitação original",
        ),
        // Excluir: pedido explícito da Iasmin (2026-09-28), mesmo padrão
        // de "Excluir homologação" — sempre disponível (independente do
        // status da solicitação), nunca um clique único.
        isAdmin &&
          !confirmandoExclusao &&
          React.createElement(
            "button",
            {
              className: "doc-view-btn lote-delete-btn",
              onClick: () => setConfirmandoExclusao(true),
              title: "Excluir esta solicitação de envio em lote (Administrador)",
            },
            React.createElement(XCircle, { size: 14 }),
            " Excluir solicitação",
          ),
      ),
      isAdmin &&
        confirmandoExclusao &&
        React.createElement(
          "div",
          { className: "doc-row-delete-confirm lote-delete-confirm" },
          React.createElement(
            "span",
            null,
            `Excluir a solicitação de "${item.cliente}"? Isso remove o registro definitivamente (checklist, anexos recebidos e histórico de processamento)${loteGeraHomologacao(item.tipoSolicitacao) && !item.homologacaoDesvinculada ? " e também o acompanhamento vinculado na área de Homologação" : ""} e não pode ser desfeito. Os arquivos já enviados ao Drive não são apagados.`,
          ),
          React.createElement(
            "div",
            { className: "doc-row-delete-confirm-actions" },
            React.createElement(
              "button",
              {
                className: "doc-row-delete-confirm-btn",
                disabled: excluindo,
                onClick: handleExcluir,
              },
              excluindo ? React.createElement(Loader2, { size: 12, className: "spin" }) : null,
              "Confirmar exclusão",
            ),
            React.createElement(
              "button",
              {
                className: "filters-clear-btn filters-clear-inline",
                disabled: excluindo,
                onClick: () => setConfirmandoExclusao(false),
              },
              "Cancelar",
            ),
          ),
        ),
    ),
    React.createElement(LoteHomologacaoCard, {
      item: item,
      companies: companies,
      onUpdate: persistPatch,
      onAbrir: onAbrirHomologacao,
      currentUser: currentUser,
    }),
    // Modal "Ver solicitação original" (pedido explícito da Iasmin,
    // 2026-09-28) — mesmo padrão visual dos outros modais do portal
    // (docs-modal-overlay/docs-modal). Só mostra o texto BRUTO guardado em
    // `item.textoSolicitacaoOriginal`; nunca reconstrói ou reinterpreta a
    // partir de `documentacoesSolicitadas` (que já é a versão processada).
    verOriginalOpen &&
      React.createElement(
        "div",
        { className: "docs-modal-overlay", onClick: () => setVerOriginalOpen(false) },
        React.createElement(
          "div",
          { className: "docs-modal homolog-form-modal", onClick: (e) => e.stopPropagation() },
          React.createElement(
            "div",
            { className: "docs-modal-head" },
            React.createElement(
              "div",
              null,
              React.createElement(
                "div",
                { className: "docs-modal-title" },
                React.createElement(Eye, { size: 16 }),
                " Solicitação original",
              ),
              React.createElement(
                "div",
                { className: "docs-modal-sub" },
                `Texto exatamente como foi digitado/colado (ou extraído do arquivo enviado) ao criar esta solicitação para "${item.cliente}" — nunca a interpretação que o portal fez dele.`,
              ),
            ),
            React.createElement(
              "button",
              { className: "icon-btn-dark", onClick: () => setVerOriginalOpen(false), "aria-label": "Fechar" },
              React.createElement(X, { size: 18 }),
            ),
          ),
          React.createElement(
            "div",
            { className: "docs-modal-body" },
            item.arquivoSolicitacaoOriginalNome &&
              React.createElement(
                "div",
                { className: "homolog-anexo-item", style: { marginBottom: 10 } },
                React.createElement(FileText, { size: 14 }),
                React.createElement("span", { className: "homolog-anexo-nome" }, "Enviado via arquivo: ", item.arquivoSolicitacaoOriginalNome),
              ),
            (item.textoSolicitacaoOriginal || "").trim()
              ? React.createElement(
                  "pre",
                  {
                    style: {
                      whiteSpace: "pre-wrap",
                      wordBreak: "break-word",
                      fontFamily: "inherit",
                      fontSize: 14,
                      lineHeight: 1.5,
                      margin: 0,
                      background: "rgba(15,30,45,0.03)",
                      border: "1px solid var(--cinza-frio)",
                      borderRadius: 8,
                      padding: 12,
                    },
                  },
                  item.textoSolicitacaoOriginal,
                )
              : React.createElement(
                  "p",
                  { className: "homolog-bases-hint" },
                  "Não há registro do texto original desta solicitação — ela foi criada antes desta função existir, ou as documentações foram adicionadas manualmente, uma a uma.",
                ),
          ),
        ),
      ),
    // Modal "Documentos vencidos encontrados" (pedido explícito da Iasmin,
    // 2026-09-30: "quando for solicitado algum documento que esteja vencido
    // no envio de documentação em lote, adicione um aviso sobre o
    // vencimento e pergunte ao usuário se ele ainda quer que a
    // documentação seja adicionada a pasta zip ou não") — aparece só
    // quando handleProcessar encontra, ao vivo, algum documento vencido
    // que seria incluído no ZIP. Mesmo padrão visual dos outros modais do
    // portal (docs-modal-overlay/docs-modal homolog-form-modal). Cada
    // documento vem com um checkbox (todos marcados por padrão, mesmo
    // comportamento de sempre); desmarcar um exclui só aquele documento do
    // ZIP (a base correspondente fica "pendente" em vez de "recebido").
    vencidosPendentes &&
      React.createElement(
        "div",
        { className: "docs-modal-overlay", onClick: handleCancelarVencidos },
        React.createElement(
          "div",
          { className: "docs-modal homolog-form-modal", onClick: (e) => e.stopPropagation() },
          React.createElement(
            "div",
            { className: "docs-modal-head" },
            React.createElement(
              "div",
              null,
              React.createElement(
                "div",
                { className: "docs-modal-title" },
                React.createElement(AlertTriangle, { size: 16 }),
                " Documentos vencidos encontrados",
              ),
              React.createElement(
                "div",
                { className: "docs-modal-sub" },
                `${vencidosPendentes.length === 1 ? "1 documento localizado está vencido" : `${vencidosPendentes.length} documentos localizados estão vencidos`} para esta solicitação de "${item.cliente}". Confira abaixo e escolha quais devem entrar no ZIP mesmo assim.`,
              ),
            ),
            React.createElement(
              "button",
              { className: "icon-btn-dark", onClick: handleCancelarVencidos, "aria-label": "Fechar" },
              React.createElement(X, { size: 18 }),
            ),
          ),
          React.createElement(
            "div",
            { className: "docs-modal-body" },
            vencidosPendentes.map((v) =>
              React.createElement(
                "label",
                {
                  key: v.doc.id,
                  className: "homolog-anexo-item",
                  style: { marginBottom: 8, cursor: "pointer", alignItems: "flex-start" },
                },
                React.createElement("input", {
                  type: "checkbox",
                  checked: vencidosSelecionados.has(v.doc.id),
                  onChange: () => toggleVencidoSelecionado(v.doc.id),
                  style: { marginTop: 3 },
                }),
                React.createElement(
                  "div",
                  null,
                  React.createElement(
                    "span",
                    { className: "homolog-anexo-nome" },
                    docTituloExibido(v.doc),
                    ` — ${v.baseLabel}`,
                  ),
                  React.createElement(
                    "div",
                    { style: { fontSize: 13, color: "var(--vermelho-alerta, #c0392b)" } },
                    formatValidadeResumo(v.doc),
                  ),
                ),
              ),
            ),
            React.createElement(
              "p",
              { className: "homolog-bases-hint", style: { marginTop: 8 } },
              "Documentos desmarcados não entram no ZIP — a base correspondente fica com pendência em vez de recebida.",
            ),
          ),
          React.createElement(
            "div",
            { className: "homolog-form-actions" },
            React.createElement(
              "button",
              { type: "button", className: "filters-clear-btn", onClick: handleCancelarVencidos, style: { flex: "none" } },
              "Cancelar",
            ),
            React.createElement(
              "button",
              { type: "button", className: "doc-download-btn", onClick: handleConfirmarVencidos },
              "Confirmar e processar",
            ),
          ),
        ),
      ),
    // Modal "Pré-visualização do ZIP" (2026-10-07, pedido da Iasmin): lista
    // todos os arquivos que irão para o ZIP, com checkbox (todos marcados),
    // botão de visualizar e aviso de vencido; desmarcar tira o arquivo do
    // pacote (a documentação correspondente fica "pendente").
    previaAberta &&
      React.createElement(
        "div",
        { className: "docs-modal-overlay", onClick: handleCancelarPrevia },
        React.createElement(
          "div",
          { className: "docs-modal homolog-form-modal lote-previa-modal", onClick: (e) => e.stopPropagation() },
          React.createElement(
            "div",
            { className: "docs-modal-head" },
            React.createElement(
              "div",
              null,
              React.createElement(
                "div",
                { className: "docs-modal-title" },
                React.createElement(FolderArchive, { size: 16 }),
                " Pré-visualização do ZIP",
              ),
              React.createElement(
                "div",
                { className: "docs-modal-sub" },
                `Confira os arquivos que serão incluídos no ZIP de "${item.cliente}". Desmarque o que não deve ir.`,
              ),
            ),
            React.createElement(
              "button",
              { className: "icon-btn-dark", onClick: handleCancelarPrevia, "aria-label": "Fechar" },
              React.createElement(X, { size: 18 }),
            ),
          ),
          React.createElement(
            "div",
            { className: "docs-modal-body" },
            React.createElement(
              "div",
              { className: "lote-previa-toolbar" },
              React.createElement(
                "span",
                { className: "lote-previa-contador" },
                `${previaLinhas.filter((l) => !previaDesmarcados.has(l.doc.id)).length + arquivosCliente.filter((a) => !previaDesmarcados.has(a.id)).length} de ${previaLinhas.length + arquivosCliente.length} arquivo(s) selecionado(s)`,
              ),
              React.createElement(
                "button",
                {
                  type: "button",
                  className: "mini-download-btn",
                  onClick: () => setPreviaDesmarcados(new Set()),
                },
                "Marcar todos",
              ),
              React.createElement(
                "button",
                {
                  type: "button",
                  className: "mini-download-btn",
                  onClick: () => setPreviaDesmarcados(new Set([...previaLinhas.map((l) => l.doc.id), ...arquivosCliente.map((a) => a.id)])),
                },
                "Desmarcar todos",
              ),
            ),
            previaNaoEncontrados.length > 0 &&
              React.createElement(
                "div",
                { className: "lote-previa-vencido lote-previa-naoenc" },
                React.createElement(AlertTriangle, { size: 12 }),
                ` Não encontrado(s) no catálogo (ficam como pendentes): ${previaNaoEncontrados.join("; ")}.`,
              ),
            arquivosCliente.length > 0 &&
              previaLinhas.length > 0 &&
              React.createElement("div", { className: "lote-previa-grupo" }, `Pasta ${ZIP_PASTA_GRUPOPRIMA}`),
            previaLinhas.map((l, idx) => {
              const marcado = !previaDesmarcados.has(l.doc.id);
              const vencido = l.doc.status === "vencido";
              return React.createElement(
                "div",
                {
                  key: `${l.numero}-${l.doc.id}-${idx}`,
                  className: "lote-previa-linha" + (marcado ? "" : " desmarcado"),
                },
                React.createElement("input", {
                  type: "checkbox",
                  checked: marcado,
                  onChange: () => togglePreviaDoc(l.doc.id),
                  "aria-label": `Incluir ${docTituloExibido(l.doc)} no ZIP`,
                }),
                React.createElement("span", { className: "lote-previa-num" }, marcado && l.numeroFinal ? l.numeroFinal : "—"),
                React.createElement(
                  "div",
                  { className: "lote-previa-info" },
                  React.createElement("span", { className: "homolog-anexo-nome" }, docTituloExibido(l.doc)),
                  React.createElement(
                    "div",
                    { className: "lote-previa-meta" },
                    [
                      l.baseLabel,
                      l.itemNome ? `pedido como "${l.itemNome}"` : null,
                      l.doc.emissao ? `emissão ${l.doc.emissao}` : null,
                      l.doc.validade ? `validade ${l.doc.validade}` : l.doc.__anexoManualLote ? null : "sem validade cadastrada",
                    ].filter(Boolean).join(" · "),
                  ),
                  vencido
                    ? React.createElement(
                        "div",
                        { className: "lote-previa-vencido" },
                        React.createElement(AlertTriangle, { size: 12 }),
                        " ",
                        formatValidadeResumo(l.doc),
                      )
                    : null,
                ),
                React.createElement(
                  "button",
                  {
                    type: "button",
                    className: "mini-download-btn",
                    onClick: () => handleVer(l.doc),
                    title: "Visualizar arquivo",
                  },
                  React.createElement(Eye, { size: 13 }),
                  " Ver",
                ),
              );
            }),
            arquivosCliente.length > 0 &&
              React.createElement("div", { className: "lote-previa-grupo" }, `Pasta ${ZIP_PASTA_CLIENTE} (arquivos do cliente)`),
            arquivosCliente.map((a) => {
              const marcado = !previaDesmarcados.has(a.id);
              return React.createElement(
                "div",
                { key: a.id, className: "lote-previa-linha" + (marcado ? "" : " desmarcado") },
                React.createElement("input", {
                  type: "checkbox",
                  checked: marcado,
                  onChange: () => togglePreviaDoc(a.id),
                  "aria-label": `Incluir ${a.nome} no ZIP`,
                }),
                React.createElement("span", { className: "lote-previa-num" }, "—"),
                React.createElement(
                  "div",
                  { className: "lote-previa-info" },
                  React.createElement("span", { className: "homolog-anexo-nome" }, a.nome),
                  React.createElement("div", { className: "lote-previa-meta" }, `arquivo do cliente · ${formatBytes(a.tamanho)} · nome original preservado`),
                ),
                React.createElement(
                  "button",
                  { type: "button", className: "mini-download-btn", onClick: () => handleVer(docDoArquivoCliente(a)), title: "Visualizar arquivo" },
                  React.createElement(Eye, { size: 13 }),
                  " Ver",
                ),
              );
            }),
            React.createElement(
              "p",
              { className: "homolog-bases-hint", style: { marginTop: 8 } },
              "Arquivos desmarcados não entram no ZIP e a documentação correspondente fica com pendência. A numeração dos arquivos é refeita sem eles." +
                (arquivosCliente.length > 0 ? ` Documentos da Grupoprima vão para ${ZIP_PASTA_GRUPOPRIMA} e arquivos do cliente para ${ZIP_PASTA_CLIENTE}.` : ""),
            ),
          ),
          React.createElement(
            "div",
            { className: "homolog-form-actions" },
            React.createElement(
              "button",
              { type: "button", className: "filters-clear-btn", onClick: handleCancelarPrevia, style: { flex: "none" } },
              "Cancelar",
            ),
            React.createElement(
              "button",
              {
                type: "button",
                className: "doc-download-btn",
                onClick: handleConfirmarPrevia,
                disabled:
                  previaLinhas.every((l) => previaDesmarcados.has(l.doc.id)) &&
                  arquivosCliente.every((a) => previaDesmarcados.has(a.id)),
              },
              `Gerar ZIP com ${previaLinhas.filter((l) => !previaDesmarcados.has(l.doc.id)).length + arquivosCliente.filter((a) => !previaDesmarcados.has(a.id)).length} arquivo(s)`,
            ),
          ),
        ),
      ),
    React.createElement(
      "div",
      { className: "lote-section" },
      React.createElement("h3", null, "Compilado da documentação"),
      React.createElement(
        "div",
        { className: "lote-compilado-grid" },
        React.createElement("div", { className: "lote-compilado-card" }, React.createElement("strong", null, compilado.solicitados), React.createElement("span", null, "Solicitados")),
        React.createElement("div", { className: "lote-compilado-card" }, React.createElement("strong", null, compilado.recebidos), React.createElement("span", null, "Recebidos")),
        React.createElement("div", { className: "lote-compilado-card" }, React.createElement("strong", null, compilado.processados), React.createElement("span", null, "Processados")),
        React.createElement("div", { className: "lote-compilado-card" }, React.createElement("strong", null, compilado.pendentes), React.createElement("span", null, "Pendentes")),
      ),
    ),
    React.createElement(
      "div",
      { className: "lote-section" },
      React.createElement("h3", null, "Documentações solicitadas"),
      (item.documentacoesSolicitadas || []).map((it) =>
        React.createElement(LoteItemCard, {
          key: it.id,
          it,
          companiesPorId,
          anexosRecebidos: item.anexosRecebidos,
          enviandoAnexoChave,
          onUsarEncontrado: (itemId, baseId) => alterarStatus(itemId, baseId, "recebido"),
          onAnexar: handleAnexarArquivo,
          onRemoverAnexo: handleRemoverAnexo,
          onAlterarStatus: alterarStatus,
          onVer: handleVer,
          onBaixar: handleBaixar,
          onEditar: item.status === "processando" ? null : setItemEditandoId,
        }),
      ),
      itemEditandoId &&
        (item.documentacoesSolicitadas || []).some((x) => x.id === itemEditandoId) &&
        React.createElement(LoteItemEditModal, {
          key: itemEditandoId,
          it: item.documentacoesSolicitadas.find((x) => x.id === itemEditandoId),
          companiesPorId,
          baseIds: item.baseIds || [],
          companies,
          onClose: () => setItemEditandoId(null),
          onSalvar: (campos, reprocessar) => handleSalvarItemEditado(itemEditandoId, campos, reprocessar),
        }),
      React.createElement(
        "div",
        { style: { display: "flex", gap: 8, marginTop: 8 } },
        React.createElement("input", {
          type: "text",
          value: novoItemNome,
          onChange: (e) => setNovoItemNome(e.target.value),
          placeholder: "+ Adicionar documentação a esta solicitação",
          onKeyDown: (e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleAdicionarItem();
            }
          },
        }),
        React.createElement(
          "button",
          { type: "button", className: "filters-clear-btn", style: { flex: "none" }, onClick: handleAdicionarItem },
          React.createElement(Plus, { size: 14 }),
          " Adicionar",
        ),
      ),
    ),
    !mostrarAddCliente && arquivosCliente.length === 0 && !informacoesSalvas.trim()
      ? React.createElement(
          "div",
          { className: "lote-section" },
          React.createElement(
            "button",
            { type: "button", className: "lote-add-cliente-btn", onClick: () => setMostrarAddCliente(true) },
            React.createElement(Plus, { size: 13 }),
            " O cliente enviou formulários, arquivos ou informações para preencher ou assinar?",
          ),
        )
      : React.createElement(
          "div",
          { className: "lote-section", id: "lote-arquivos-cliente" },
          React.createElement("h3", null, "Arquivos do cliente para preenchimento"),
          React.createElement(
            "p",
            { className: "homolog-bases-hint" },
            "Formulários, RFIs, planilhas ou documentos enviados pelo cliente. Ficam identificados à parte dos documentos da Grupoprima e vão no ZIP na pasta ",
            React.createElement("strong", null, ZIP_PASTA_CLIENTE),
            ", com o nome e o conteúdo originais.",
          ),
          arquivosCliente.map((a) =>
            React.createElement(
              "div",
              { key: a.id, className: "homolog-anexo-item" },
              React.createElement(FileText, { size: 14 }),
              React.createElement("span", { className: "homolog-anexo-nome" }, a.nome),
              React.createElement("span", { className: "homolog-anexo-tamanho" }, formatBytes(a.tamanho)),
              !a.driveFileId && !a.assetId &&
                React.createElement("span", { className: "lote-previa-vencido" }, "não salvo no repositório — remova e reenvie"),
              React.createElement(
                "button",
                { type: "button", className: "mini-download-btn", onClick: () => handleVer(docDoArquivoCliente(a)) },
                React.createElement(Eye, { size: 13 }),
                " Ver",
              ),
              React.createElement(
                "button",
                { type: "button", className: "mini-download-btn", onClick: () => handleBaixar(docDoArquivoCliente(a)) },
                React.createElement(Download, { size: 13 }),
                " Baixar",
              ),
              React.createElement(
                "button",
                { type: "button", className: "icon-btn-dark", "aria-label": "Remover " + a.nome, onClick: () => handleRemoverArquivoCliente(a) },
                React.createElement(X, { size: 13 }),
              ),
            ),
          ),
          React.createElement(
            "div",
            { style: { marginTop: 8 } },
            React.createElement(
              "button",
              {
                type: "button",
                className: "mini-download-btn",
                disabled: enviandoArquivosCliente,
                onClick: () => arquivosClienteDetalheRef.current?.click(),
              },
              enviandoArquivosCliente ? React.createElement(Loader2, { size: 13, className: "spin" }) : React.createElement(UploadCloud, { size: 13 }),
              " ",
              enviandoArquivosCliente ? "Enviando..." : "Adicionar arquivos do cliente",
            ),
            React.createElement(
              "label",
              { htmlFor: "lote-texto-cliente-detalhe", style: { display: "block", marginTop: 12 } },
              "Ou escreva aqui as informações do cliente",
            ),
            React.createElement(
              "p",
              { className: "homolog-bases-hint" },
              "Não vai no ZIP: aparece no campo “Texto de resposta” da Homologação e segue por e-mail ao consultor quando a homologação for concluída.",
            ),
            React.createElement("textarea", {
              id: "lote-texto-cliente-detalhe",
              "data-testid": "lote-texto-cliente-detalhe",
              rows: 4,
              maxLength: TEXTO_CLIENTE_MAX_CHARS,
              value: informacoesEdit,
              onChange: (e) => setInformacoesEdit(e.target.value),
              placeholder: "Ex.: Dados do responsável pelo cadastro: nome completo, telefone, e-mail...",
            }),
            React.createElement(
              "button",
              {
                type: "button",
                className: "mini-download-btn",
                "data-testid": "lote-texto-cliente-salvar",
                style: { marginTop: 6 },
                disabled: informacoesEdit.trim() === informacoesSalvas.trim(),
                onClick: handleSalvarInformacoesCliente,
              },
              " Salvar informações",
            ),
            React.createElement("input", {
              ref: arquivosClienteDetalheRef,
              id: "lote-arquivos-cliente-detalhe-input",
              type: "file",
              multiple: true,
              hidden: true,
              onChange: (e) => {
                const fs = Array.from(e.target.files || []);
                e.target.value = "";
                handleAdicionarArquivosCliente(fs);
              },
            }),
          ),
        ),
    (item.etapasProcessamento || []).length > 0 &&
      React.createElement(
        "div",
        { className: "lote-section" },
        React.createElement("h3", null, "Último processamento"),
        React.createElement(
          "ul",
          { className: "lote-etapas-list" },
          item.etapasProcessamento.slice(-7).map((et, i) =>
            React.createElement(
              "li",
              { key: i, className: "lote-etapa-item " + et.status },
              et.status === "ok" ? React.createElement(CheckCircle2, { size: 14 }) : React.createElement(AlertTriangle, { size: 14 }),
              " ",
              et.etapa,
              " — ",
              formatAuditWhen(new Date(et.em)),
              et.detalhe ? `: ${et.detalhe}` : "",
            ),
          ),
        ),
      ),
    (item.versoesZip || []).length > 0 &&
      React.createElement(
        "div",
        { className: "lote-section" },
        React.createElement("h3", null, "Versões do ZIP gerado"),
        item.versoesZip
          .slice()
          .reverse()
          .map((v) =>
            React.createElement(
              "div",
              { key: v.versao, className: "lote-versao-zip" },
              React.createElement("span", null, `Versão ${v.versao} — ${formatAuditWhen(new Date(v.geradoEm))}`),
              v.versao === item.versoesZip.length &&
                React.createElement(
                  "button",
                  { type: "button", className: "mini-download-btn", onClick: handleBaixarZip },
                  React.createElement(Download, { size: 13 }),
                  " Baixar ZIP",
                ),
            ),
          ),
      ),
    React.createElement(
      "div",
      { className: "homolog-field" },
      React.createElement("label", null, "Observações"),
      React.createElement("textarea", {
        rows: 3,
        value: observacoes,
        onChange: (e) => setObservacoes(e.target.value),
        placeholder: "Observações internas sobre esta solicitação (opcional)",
      }),
      React.createElement(
        "button",
        { type: "button", className: "filters-clear-btn", style: { flex: "none", marginTop: 6 }, onClick: handleSalvarObservacoes },
        "Salvar observações",
      ),
    ),
    React.createElement(
      "div",
      { className: "homolog-form-actions" },
      React.createElement(
        "button",
        { type: "button", className: "doc-download-btn", onClick: handleProcessar, disabled: processando },
        processando
          ? React.createElement(Loader2, { size: 14 })
          : React.createElement(FolderArchive, { size: 14 }),
        " ",
        processando ? "Processando..." : item.status === "erro" ? "Tentar novamente" : "Processar documentação",
      ),
      (item.versoesZip || []).length > 0 &&
        React.createElement(
          "button",
          { type: "button", className: "doc-download-btn", onClick: handleBaixarZip },
          React.createElement(Download, { size: 14 }),
          " Baixar ZIP",
        ),
    ),
  );
}
