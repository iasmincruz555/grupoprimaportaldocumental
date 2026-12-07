/* js/analise-documental/telas.js — Análise Documental: telas de detalhe e lista. */
/** ClientAnalysisDetailView: tela de resultado de UMA análise — banner de
 *  mock sempre visível enquanto `resultado.mock` for true, todas as seções
 *  pedidas, documentos originais e geração/download de PDF. */
function ClientAnalysisDetailView({ item, onBack, onNotify, onView, onUpdate, onDelete, currentUser, onNovaAnalise }) {
  const [gerandoPdf, setGerandoPdf] = useState(false);
  // Excluir: pedido explícito da Iasmin (2026-09-29: "permita que seja
  // possível também deletar solicitações de análise"), mesmo padrão visual
  // e mesmo gate de Administrador já usados em "Excluir homologação" e
  // "Excluir solicitação" (Envio em Lote) — nunca um clique único, sempre
  // com confirmação explícita antes.
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const isAdmin = can(currentUser, "excluirDocumentos");
  async function handleExcluir() {
    setExcluindo(true);
    await onDelete?.(item.id);
  }
  async function handleGerarPdf() {
    if (!item.resultado) return;
    setGerandoPdf(true);
    try {
      const blob = await gerarPdfAnaliseClausulas(item);
      const filename = `Analise Documental de Cliente - ${item.cliente} - ${new Date().toISOString().slice(0, 10)}.pdf`;
      const pdfFile = new File([blob], filename, { type: "application/pdf" });
      const res = await tryPersistUploadedFile(pdfFile);
      onUpdate({
        pdfGerado: {
          id: `pdf-analise-${item.id}`,
          nome: filename,
          tipo: "application/pdf",
          driveFileId: res.ok ? res.driveFileId || null : null,
          assetId: res.ok ? res.assetId || null : null,
          _localFile: pdfFile,
          _localUrl: URL.createObjectURL(pdfFile),
          geradoEm: new Date().toISOString(),
        },
      });
      logDocumentAction("gerou_pdf_analise_clausulas", { cliente: item.cliente });
      onNotify?.(
        res.ok
          ? `PDF da análise de "${item.cliente}" gerado e salvo.`
          : `PDF da análise de "${item.cliente}" gerado (disponível apenas nesta sessão — não foi possível salvá-lo no repositório agora).`,
        "info",
      );
    } catch (e) {
      onNotify?.(
        e instanceof DocumentFileError ? e.message : "Não foi possível gerar o PDF da análise agora.",
        "error",
      );
    } finally {
      setGerandoPdf(false);
    }
  }
  const r = item.resultado;
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "view" },
    /*#__PURE__*/ React.createElement(
      "button",
      { className: "back-btn", onClick: onBack },
      /*#__PURE__*/ React.createElement(ArrowLeft, { size: 15 }),
      " Voltar ao histórico",
    ),
    /*#__PURE__*/ React.createElement(
      "header",
      { className: "company-header" },
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "company-header-top" },
        /*#__PURE__*/ React.createElement(
          "span",
          { className: "company-header-tag" },
          r?.modo === "checklist" ? "CHECKLIST DE COMPLIANCE" : "ANÁLISE DOCUMENTAL DE CLIENTE",
        ),
        /*#__PURE__*/ React.createElement(ClientAnalysisStatusBadge, { status: item.status }),
      ),
      /*#__PURE__*/ React.createElement("h1", null, item.cliente),
      /*#__PURE__*/ React.createElement(
        "p",
        { className: "company-header-legal" },
        "Solicitado por ",
        item.usuario?.nome,
        " · em ",
        formatAuditWhen(new Date(item.dataSolicitacao)),
        item.dataConclusao ? ` · concluído em ${formatAuditWhen(new Date(item.dataConclusao))}` : "",
      ),
      isAdmin &&
        !confirmandoExclusao &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "client-analysis-status-actions" },
          /*#__PURE__*/ React.createElement(
            "button",
            {
              className: "doc-view-btn client-analysis-delete-btn",
              onClick: () => setConfirmandoExclusao(true),
              title: "Excluir esta análise documental de cliente (Administrador)",
            },
            /*#__PURE__*/ React.createElement(XCircle, { size: 14 }),
            " Excluir análise",
          ),
        ),
      isAdmin &&
        confirmandoExclusao &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "doc-row-delete-confirm client-analysis-delete-confirm" },
          /*#__PURE__*/ React.createElement(
            "span",
            null,
            `Excluir a análise de "${item.cliente}"? Isso remove o registro definitivamente (resultado, histórico e referência ao PDF gerado) e não pode ser desfeito. Os arquivos já enviados ao Drive (documentos originais e o PDF) não são apagados.`,
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "doc-row-delete-confirm-actions" },
            /*#__PURE__*/ React.createElement(
              "button",
              {
                className: "doc-row-delete-confirm-btn",
                disabled: excluindo,
                onClick: handleExcluir,
              },
              excluindo
                ? /*#__PURE__*/ React.createElement(Loader2, { size: 12, className: "spin" })
                : null,
              "Confirmar exclusão",
            ),
            /*#__PURE__*/ React.createElement(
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
    item.status === "processando" &&
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "client-analysis-empty-status" },
        /*#__PURE__*/ React.createElement(Loader2, { size: 18 }),
        " Processando os documentos enviados...",
      ),
    item.status === "erro" &&
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "login-error" },
        /*#__PURE__*/ React.createElement(AlertTriangle, { size: 14 }),
        " ",
        item.erro || "Não foi possível concluir esta análise.",
      ),
    (item.status === "concluido" || item.status === "necessita_conferencia") &&
      r &&
      /*#__PURE__*/ React.createElement(
        React.Fragment,
        null,
        r.mock &&
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "client-analysis-mock-banner" },
            /*#__PURE__*/ React.createElement(AlertTriangle, { size: 14 }),
            /*#__PURE__*/ React.createElement(
              "span",
              null,
              "Resultado de exemplo (mock) — aguardando o endpoint real do backend (Fase 2). Nenhuma IA real gerou este conteúdo ainda.",
            ),
          ),
        item.status === "necessita_conferencia" &&
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "homolog-security-note" },
            /*#__PURE__*/ React.createElement(AlertTriangle, { size: 13 }),
            /*#__PURE__*/ React.createElement(
              "span",
              null,
              "Um ou mais documentos enviados não puderam ter o conteúdo lido — revise manualmente os itens marcados abaixo antes de usar esta análise.",
            ),
          ),
        r.modo === "checklist"
          ? /*#__PURE__*/ React.createElement(
              React.Fragment,
              null,
              /*#__PURE__*/ React.createElement(ClientAnalysisTextSection, {
                titulo: "Objetivo do documento",
                texto: r.objetivoResumo,
              }),
              /*#__PURE__*/ React.createElement(ClientAnalysisTextSection, {
                titulo: "Identificação do documento",
                texto: r.identificacaoDocumento,
              }),
              /*#__PURE__*/ React.createElement(ClientAnalysisChecklistSecoesSection, { secoes: r.secoes }),
            )
          : /*#__PURE__*/ React.createElement(
              React.Fragment,
              null,
              /*#__PURE__*/ React.createElement(ClientAnalysisTextSection, {
                titulo: "Resumo executivo",
                texto: r.resumoExecutivo,
              }),
              /*#__PURE__*/ React.createElement(ClientAnalysisListSection, {
                titulo: "Principais pontos",
                itens: r.principaisPontos,
              }),
              /*#__PURE__*/ React.createElement(ClientAnalysisPointsSection, { pontos: r.pontosDeAtencao }),
              /*#__PURE__*/ React.createElement(ClientAnalysisListSection, {
                titulo: "Obrigações da Grupoprima",
                itens: r.obrigacoesGrupoprima,
              }),
              /*#__PURE__*/ React.createElement(ClientAnalysisListSection, {
                titulo: "Obrigações do cliente",
                itens: r.obrigacoesCliente,
              }),
              /*#__PURE__*/ React.createElement(ClientAnalysisListSection, {
                titulo: "Condições comerciais",
                itens: r.condicoesComerciais,
              }),
              /*#__PURE__*/ React.createElement(ClientAnalysisListSection, {
                titulo: "Prazos e vigências",
                itens: r.prazosEVigencias,
              }),
              /*#__PURE__*/ React.createElement(ClientAnalysisListSection, {
                titulo: "Seguros e gerenciamento de risco",
                itens: r.segurosEGerenciamentoRisco,
              }),
              /*#__PURE__*/ React.createElement(ClientAnalysisListSection, {
                titulo: "Documentações exigidas",
                itens: r.documentacoesExigidas,
              }),
              /*#__PURE__*/ React.createElement(ClientAnalysisListSection, {
                titulo: "Recomendações de conferência",
                itens: r.recomendacoesDeConferencia,
              }),
            ),
        /*#__PURE__*/ React.createElement(ClientAnalysisDocumentosSection, {
          documentos: item.documentos,
          onView: onView,
          onNotify: onNotify,
        }),
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "homolog-form-actions" },
          /*#__PURE__*/ React.createElement(
            "button",
            {
              type: "button",
              className: "doc-download-btn",
              onClick: handleGerarPdf,
              disabled: gerandoPdf,
            },
            /*#__PURE__*/ React.createElement(FileText, { size: 14 }),
            " ",
            gerandoPdf ? "Gerando PDF..." : "Gerar PDF da análise",
          ),
          item.pdfGerado &&
            /*#__PURE__*/ React.createElement(
              "button",
              {
                type: "button",
                className: "doc-download-btn",
                onClick: () => downloadHomologAnexo(item.pdfGerado, { onNotify }),
              },
              /*#__PURE__*/ React.createElement(Download, { size: 14 }),
              " Baixar PDF",
            ),
          /*#__PURE__*/ React.createElement(
            "button",
            { type: "button", className: "filters-clear-btn", style: { flex: "none" }, onClick: onNovaAnalise },
            /*#__PURE__*/ React.createElement(Plus, { size: 14 }),
            " Nova análise",
          ),
        ),
      ),
  );
}
/** ClientAnalysisView: ponto de entrada da aba — lista/histórico com
 *  filtros e paginação (molde: AuditLogView) quando nenhum item está
 *  selecionado, detalhe (ClientAnalysisDetailView) quando está. Mesmo
 *  padrão de coleção Firestore em tempo real de HomologacaoView
 *  (getDb().collection("client_document_analysis").onSnapshot/doc.set),
 *  com a mesma cópia local (`itemsMemoriaRef`) preservando os arquivos com
 *  bytes reais desta sessão (_localFile/_localUrl), que "db" nunca guarda. */
function ClientAnalysisView({ currentUser, onNotify, onView, companies }) {
  const [items, setItems] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [filtroCliente, setFiltroCliente] = useState("");
  const [filtroUsuario, setFiltroUsuario] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("");
  const [filtroInicio, setFiltroInicio] = useState("");
  const [filtroFim, setFiltroFim] = useState("");
  const [pagina, setPagina] = useState(1);
  const itemsMemoriaRef = useRef({});
  useEffect(() => {
    setPagina(1);
  }, [filtroCliente, filtroUsuario, filtroStatus, filtroInicio, filtroFim]);
  useEffect(() => {
    let unsub = null;
    let cancelled = false;
    getDb().then((db) => {
      if (cancelled || !db) return;
      const col = db.collection("client_document_analysis");
      unsub = col.onSnapshot(
        (snap) => {
          if (cancelled) return;
          setItems(
            snap.docs.map((d) => {
              const data = d.data();
              const mem = itemsMemoriaRef.current[data.id];
              return mem
                ? { ...data, documentos: mem.documentos || data.documentos, pdfGerado: mem.pdfGerado || data.pdfGerado }
                : data;
            }),
          );
        },
        () => {},
      );
    });
    return () => {
      cancelled = true;
      if (unsub) unsub();
    };
  }, []);
  function persist(item) {
    itemsMemoriaRef.current[item.id] = item;
    setItems((prev) => {
      const exists = prev.some((it) => it.id === item.id);
      return exists ? prev.map((it) => (it.id === item.id ? item : it)) : [item, ...prev];
    });
    getDb()
      .then((db) => {
        if (!db) return;
        const toSave = { ...item };
        toSave.documentos = (item.documentos || []).map(({ _localFile, _localUrl, ...meta }) => meta);
        if (toSave.pdfGerado) {
          const { _localFile, _localUrl, ...metaPdf } = toSave.pdfGerado;
          toSave.pdfGerado = metaPdf;
        }
        return db.collection("client_document_analysis").doc(item.id).set(toSave).catch(() => {});
      })
      .catch(() => {});
  }
  function handleUpdate(id, patch) {
    const atual = items.find((it) => it.id === id) || itemsMemoriaRef.current[id];
    if (!atual) return;
    persist({ ...atual, ...patch });
  }
  /** handleDelete: exclusão manual real de uma análise documental de cliente
   *  (pedido explícito da Iasmin, 2026-09-29: "permita que seja possível
   *  também deletar solicitações de análise") — mesmo padrão exato já usado
   *  em HomologacaoView/EnvioLoteView.handleDelete: a UI (`items` +
   *  `itemsMemoriaRef`) é a única fonte de verdade, a escrita em "db" é só
   *  um espelho best-effort (nunca bloqueia a exclusão), e a confirmação
   *  explícita fica a cargo de ClientAnalysisDetailView (nunca um clique
   *  único). Não apaga os arquivos já enviados ao Drive (documentos
   *  originais nem o PDF gerado), só o registro da análise em si — mesma
   *  ressalva já feita em "Excluir solicitação" de Envio em Lote. */
  function handleDelete(id) {
    const item = items.find((it) => it.id === id) || itemsMemoriaRef.current[id];
    delete itemsMemoriaRef.current[id];
    setItems((prev) => prev.filter((it) => it.id !== id));
    setSelectedId(null);
    getDb()
      .then((db) => {
        if (!db) return;
        return db.collection("client_document_analysis").doc(id).delete().catch(() => {});
      })
      .catch(() => {});
    logDocumentAction("excluiu_analise_clausulas", {
      cliente: item?.cliente || "(sem cliente)",
    });
    onNotify?.(
      `Análise de "${item?.cliente || "cliente"}" foi excluída.`,
      "info",
    );
  }
  /** handleCreate: até 2026-09-29, sempre criava 1 único item por
   *  solicitação, não importa quantos anexos — todos os documentos eram
   *  mandados juntos pra IA num resultado/PDF só. Pedido da Iasmin
   *  (2026-09-29): isso agora é opcional. Com 1 anexo só, ou com
   *  `compilarAnexos: true`, continua exatamente como sempre (1 item, todos
   *  os documentos compilados num resultado/PDF único). Com mais de 1
   *  anexo e `compilarAnexos: false` (o novo padrão do modal), cada
   *  documento vira sua PRÓPRIA análise — item, resultado e PDF
   *  independentes — processadas em paralelo, cada uma aparecendo como sua
   *  própria linha no histórico. */
  function criarESolicitarAnaliseClausulas({ cliente, modo, documentosDoItem }) {
    const id = generateClientAnalysisId();
    const agora = new Date().toISOString();
    const item = {
      id,
      cliente,
      modo,
      usuario: { nome: currentUser?.nome || "Usuário do portal", email: currentUser?.email || "" },
      dataSolicitacao: agora,
      documentos: documentosDoItem.map((a) => ({ ...a })),
      status: "processando",
      dataConclusao: null,
      resultado: null,
      erro: null,
      pdfGerado: null,
    };
    persist(item);
    logDocumentAction("solicitou_analise_clausulas", { cliente, documentos: item.documentos.length, modo });
    processarAnaliseClausulas(item, { onDone: (atualizado) => persist(atualizado) });
    return item;
  }
  function handleCreate({ cliente, anexos, modo, compilarAnexos }) {
    const modoFinal = modo === "checklist" ? "checklist" : "padrao";
    const deveCompilar = anexos.length <= 1 || compilarAnexos === true;
    setModalOpen(false);
    if (deveCompilar) {
      const item = criarESolicitarAnaliseClausulas({ cliente, modo: modoFinal, documentosDoItem: anexos });
      setSelectedId(item.id);
      onNotify?.(`Análise de "${cliente}" enviada — processando ${item.documentos.length} documento(s).`, "info");
    } else {
      anexos.forEach((anexo) =>
        criarESolicitarAnaliseClausulas({ cliente, modo: modoFinal, documentosDoItem: [anexo] }),
      );
      setSelectedId(null);
      onNotify?.(
        `${anexos.length} documentos de "${cliente}" enviados — cada um sendo analisado separadamente.`,
        "info",
      );
    }
  }
  const usuarios = useMemo(
    () => [...new Set(items.map((it) => it.usuario?.nome).filter(Boolean))].sort(),
    [items],
  );
  const filtered = items.filter((it) => {
    if (filtroCliente && !normalize(it.cliente || "").includes(normalize(filtroCliente))) return false;
    if (filtroUsuario && it.usuario?.nome !== filtroUsuario) return false;
    if (filtroStatus && it.status !== filtroStatus) return false;
    if (filtroInicio && new Date(it.dataSolicitacao) < new Date(filtroInicio + "T00:00:00")) return false;
    if (filtroFim && new Date(it.dataSolicitacao) > new Date(filtroFim + "T23:59:59")) return false;
    return true;
  });
  function clearFilters() {
    setFiltroCliente("");
    setFiltroUsuario("");
    setFiltroStatus("");
    setFiltroInicio("");
    setFiltroFim("");
  }
  // handleExportarFinanceiro: gera a planilha de dados financeiros a
  // partir das análises que estão sob os filtros ATUAIS da tela (pedido
  // explícito da Iasmin, 2026-10-02) — assim dá pra recortar por cliente
  // ou por período antes de mandar pro financeiro, sem precisar de uma
  // tela nova só pra isso.
  function handleExportarFinanceiro() {
    const res = exportarPlanilhaFinanceiraAnaliseClausulas(filtered);
    if (!res.ok) {
      onNotify?.(
        res.motivo === "sem_dados"
          ? "Nenhuma análise concluída encontrada para os filtros atuais — ajuste os filtros ou aguarde as análises terminarem de processar."
          : "Não foi possível gerar a planilha agora (biblioteca de planilhas indisponível neste momento).",
        "error",
      );
      return;
    }
    logDocumentAction("exportou_dados_financeiros_analise_clausulas", {
      quantidade: res.total,
    });
    onNotify?.(
      `Planilha com ${res.total} análise(s) gerada — confira seus downloads.`,
      "info",
    );
  }
  const totais = useMemo(() => {
    let processando = 0,
      concluidas = 0,
      conferencia = 0;
    items.forEach((it) => {
      if (it.status === "processando") processando++;
      if (it.status === "concluido") concluidas++;
      if (it.status === "necessita_conferencia") conferencia++;
    });
    return { processando, concluidas, conferencia, total: items.length };
  }, [items]);
  const CLIENT_ANALYSIS_PAGE_SIZE = 20;
  const totalPaginas = Math.max(1, Math.ceil(filtered.length / CLIENT_ANALYSIS_PAGE_SIZE));
  const paginaAtual = Math.min(pagina, totalPaginas);
  const inicioIntervalo = filtered.length === 0 ? 0 : (paginaAtual - 1) * CLIENT_ANALYSIS_PAGE_SIZE + 1;
  const fimIntervalo = Math.min(paginaAtual * CLIENT_ANALYSIS_PAGE_SIZE, filtered.length);
  const filteredPagina = filtered.slice(
    (paginaAtual - 1) * CLIENT_ANALYSIS_PAGE_SIZE,
    paginaAtual * CLIENT_ANALYSIS_PAGE_SIZE,
  );
  const selected = items.find((it) => it.id === selectedId) || (selectedId ? itemsMemoriaRef.current[selectedId] : null);
  if (selected) {
    return /*#__PURE__*/ React.createElement(
      React.Fragment,
      null,
      /*#__PURE__*/ React.createElement(ClientAnalysisDetailView, {
        item: selected,
        onBack: () => setSelectedId(null),
        onNotify: onNotify,
        onView: onView,
        onUpdate: (patch) => handleUpdate(selected.id, patch),
        onDelete: handleDelete,
        currentUser: currentUser,
        onNovaAnalise: () => {
          setSelectedId(null);
          setModalOpen(true);
        },
      }),
    );
  }
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "view" },
    /*#__PURE__*/ React.createElement(
      "header",
      { className: "view-header view-header-compact" },
      /*#__PURE__*/ React.createElement(
        "div",
        null,
        /*#__PURE__*/ React.createElement("p", { className: "eyebrow-pill" }, "Comercial"),
        /*#__PURE__*/ React.createElement("h1", null, "Análise Documental"),
        /*#__PURE__*/ React.createElement(
          "p",
          { className: "lede" },
          "Envie a documentação de um cliente e receba um resumo estruturado dos pontos que a Grupoprima precisa conferir antes de aceitar, assinar ou operar.",
        ),
      ),
    ),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "kpi-grid kpi-grid-4" },
      /*#__PURE__*/ React.createElement(
        "button",
        { type: "button", className: "kpi-new-homolog-btn", onClick: () => setModalOpen(true) },
        /*#__PURE__*/ React.createElement(Plus, { size: 14 }),
        " Nova análise",
      ),
      /*#__PURE__*/ React.createElement(KpiCard, { icon: Loader2, label: "Processando", value: totais.processando }),
      /*#__PURE__*/ React.createElement(KpiCard, { icon: CheckCircle2, label: "Concluídas", value: totais.concluidas }),
      /*#__PURE__*/ React.createElement(KpiCard, {
        icon: AlertTriangle,
        label: "Necessita conferência",
        value: totais.conferencia,
        tone: totais.conferencia > 0 ? "danger" : "default",
      }),
    ),
    /*#__PURE__*/ React.createElement(
      "button",
      {
        type: "button",
        className: "filters-btn mobile-only",
        "aria-expanded": mobileFiltersOpen,
        onClick: () => setMobileFiltersOpen((v) => !v),
      },
      /*#__PURE__*/ React.createElement(SlidersHorizontal, { size: 15 }),
      " Filtros",
    ),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "filters-bar homolog-filters-bar" + (mobileFiltersOpen ? " mobile-open" : "") },
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "filters-bar-head" },
        /*#__PURE__*/ React.createElement(SlidersHorizontal, { size: 15 }),
        " Filtros",
      ),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "filters-bar-fields" },
        /*#__PURE__*/ React.createElement(
          "label",
          { className: "filter-field" },
          /*#__PURE__*/ React.createElement("span", null, "Cliente"),
          /*#__PURE__*/ React.createElement("input", {
            placeholder: "Filtrar por cliente...",
            value: filtroCliente,
            onChange: (e) => setFiltroCliente(e.target.value),
          }),
        ),
        /*#__PURE__*/ React.createElement(
          "label",
          { className: "filter-field" },
          /*#__PURE__*/ React.createElement("span", null, "Usuário"),
          /*#__PURE__*/ React.createElement(
            "select",
            { value: filtroUsuario, onChange: (e) => setFiltroUsuario(e.target.value) },
            /*#__PURE__*/ React.createElement("option", { value: "" }, "Todos"),
            usuarios.map((u) => /*#__PURE__*/ React.createElement("option", { key: u, value: u }, u)),
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "label",
          { className: "filter-field" },
          /*#__PURE__*/ React.createElement("span", null, "Status"),
          /*#__PURE__*/ React.createElement(
            "select",
            { value: filtroStatus, onChange: (e) => setFiltroStatus(e.target.value) },
            /*#__PURE__*/ React.createElement("option", { value: "" }, "Todos"),
            Object.entries(CLIENT_ANALYSIS_STATUS_META).map(([k, m]) =>
              /*#__PURE__*/ React.createElement("option", { key: k, value: k }, m.label),
            ),
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "label",
          { className: "filter-field filter-field-date" },
          /*#__PURE__*/ React.createElement("span", null, "Solicitada de"),
          /*#__PURE__*/ React.createElement("input", {
            type: "date",
            value: filtroInicio,
            onChange: (e) => setFiltroInicio(e.target.value),
          }),
        ),
        /*#__PURE__*/ React.createElement(
          "label",
          { className: "filter-field filter-field-date" },
          /*#__PURE__*/ React.createElement("span", null, "até"),
          /*#__PURE__*/ React.createElement("input", {
            type: "date",
            value: filtroFim,
            onChange: (e) => setFiltroFim(e.target.value),
          }),
        ),
      ),
      /*#__PURE__*/ React.createElement(
        "button",
        { className: "filters-clear-btn filters-clear-inline", onClick: clearFilters },
        "Limpar filtros",
      ),
      // Exportar para o Financeiro: pedido explícito da Iasmin
      // (2026-10-02) — compila, numa planilha pra baixar, as condições
      // comerciais/prazos/pontos críticos já extraídos pelas análises
      // (respeitando os filtros acima, pra dar pra recortar por
      // cliente/período). Mesmo visual do botão "Limpar filtros" ao lado.
      /*#__PURE__*/ React.createElement(
        "button",
        {
          className: "filters-clear-btn filters-clear-inline",
          onClick: handleExportarFinanceiro,
          title: "Gera uma planilha com as condições comerciais, prazos e pontos críticos das análises concluídas (considerando os filtros acima), pronta para encaminhar ao financeiro.",
        },
        /*#__PURE__*/ React.createElement(Download, { size: 14 }),
        " Exportar para o Financeiro",
      ),
    ),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "table-wrap desktop-only" },
      /*#__PURE__*/ React.createElement(
        "table",
        { className: "company-table" },
        /*#__PURE__*/ React.createElement(
          "thead",
          null,
          /*#__PURE__*/ React.createElement(
            "tr",
            null,
            /*#__PURE__*/ React.createElement("th", null, "Usuário"),
            /*#__PURE__*/ React.createElement("th", null, "Data"),
            /*#__PURE__*/ React.createElement("th", null, "Cliente"),
            /*#__PURE__*/ React.createElement("th", null, "Documentos"),
            /*#__PURE__*/ React.createElement("th", null, "Status"),
            /*#__PURE__*/ React.createElement("th", null, "Ação"),
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "tbody",
          null,
          filteredPagina.map((it) =>
            /*#__PURE__*/ React.createElement(
              "tr",
              { key: it.id, onClick: () => setSelectedId(it.id), style: { cursor: "pointer" } },
              /*#__PURE__*/ React.createElement("td", null, it.usuario?.nome),
              /*#__PURE__*/ React.createElement("td", { className: "mono" }, isoDateToBR(it.dataSolicitacao.slice(0, 10))),
              /*#__PURE__*/ React.createElement("td", null, it.cliente),
              /*#__PURE__*/ React.createElement("td", null, (it.documentos || []).length),
              /*#__PURE__*/ React.createElement(
                "td",
                null,
                /*#__PURE__*/ React.createElement(ClientAnalysisStatusBadge, { status: it.status }),
              ),
              /*#__PURE__*/ React.createElement(
                "td",
                { onClick: (e) => e.stopPropagation() },
                /*#__PURE__*/ React.createElement(
                  "button",
                  { className: "link-btn", onClick: () => setSelectedId(it.id) },
                  "Ver análise",
                ),
              ),
            ),
          ),
        ),
      ),
      filtered.length === 0 &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "empty-state" },
          "Nenhuma análise encontrada para os filtros selecionados.",
        ),
    ),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "company-cards mobile-only" },
      filteredPagina.map((it) =>
        /*#__PURE__*/ React.createElement(
          "div",
          { key: it.id, className: "company-card-mobile", onClick: () => setSelectedId(it.id) },
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "company-card-mobile-top" },
            /*#__PURE__*/ React.createElement("span", { className: "company-mini-tag" }, it.cliente),
            /*#__PURE__*/ React.createElement(ClientAnalysisStatusBadge, { status: it.status }),
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "company-card-mobile-row" },
            /*#__PURE__*/ React.createElement("span", null, "Usuário"),
            /*#__PURE__*/ React.createElement("span", null, it.usuario?.nome),
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "company-card-mobile-row" },
            /*#__PURE__*/ React.createElement("span", null, "Data"),
            /*#__PURE__*/ React.createElement("span", null, isoDateToBR(it.dataSolicitacao.slice(0, 10))),
          ),
          // Contagem de documentos (2026-10-01, paridade mobile/desktop —
          // coluna "Documentos" da tabela desktop).
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "company-card-mobile-row" },
            /*#__PURE__*/ React.createElement("span", null, "Documentos"),
            /*#__PURE__*/ React.createElement("span", null, (it.documentos || []).length),
          ),
        ),
      ),
      filtered.length === 0 &&
        /*#__PURE__*/ React.createElement("div", { className: "empty-state" }, "Nenhuma análise encontrada."),
    ),
    filtered.length > 0 &&
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "audit-pagination" },
        /*#__PURE__*/ React.createElement(
          "span",
          { className: "audit-pagination-info" },
          inicioIntervalo,
          " a ",
          fimIntervalo,
          " de ",
          filtered.length,
          " registro(s)",
        ),
        totalPaginas > 1 &&
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "audit-pagination-nav" },
            /*#__PURE__*/ React.createElement(
              "button",
              {
                className: "icon-btn-dark",
                disabled: paginaAtual <= 1,
                onClick: () => setPagina((p) => Math.max(1, p - 1)),
                "aria-label": "Página anterior",
              },
              /*#__PURE__*/ React.createElement(ChevronLeft, { size: 16 }),
            ),
            /*#__PURE__*/ React.createElement("span", null, "Página ", paginaAtual, " de ", totalPaginas),
            /*#__PURE__*/ React.createElement(
              "button",
              {
                className: "icon-btn-dark",
                disabled: paginaAtual >= totalPaginas,
                onClick: () => setPagina((p) => Math.min(totalPaginas, p + 1)),
                "aria-label": "Próxima página",
              },
              /*#__PURE__*/ React.createElement(ChevronRight, { size: 16 }),
            ),
          ),
      ),
    modalOpen &&
      /*#__PURE__*/ React.createElement(NovaAnaliseClausulasModal, {
        onClose: () => setModalOpen(false),
        onCreate: handleCreate,
        currentUser: currentUser,
      }),
  );
}
