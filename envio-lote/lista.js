/* js/envio-lote/lista.js — Tela Envio de Documentações em Lote. */
/** EnvioLoteView: ponto de entrada da aba — lista/histórico com KPIs,
 *  filtros e paginação (mesmo molde de ClientAnalysisView/AuditLogView),
 *  detalhe (EnvioLoteDetailView) quando uma solicitação está selecionada.
 *  Firestore em tempo real na coleção "batch_document_submissions" — mesmo
 *  padrão getDb().collection(...).onSnapshot/.doc(id).set já usado no resto
 *  do portal. Nenhum campo não serializável é guardado nos itens desta aba
 *  (uploads são aguardados ANTES de entrar no registro), então, ao
 *  contrário de ClientAnalysisView, não precisa de uma cópia "em memória"
 *  à parte para sobreviver ao onSnapshot. */
function EnvioLoteView({ currentUser, onNotify, onView, companies, registroAlvo, onRegistroAlvoConsumido, onIrParaRegistro }) {
  const [items, setItems] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [filtroCliente, setFiltroCliente] = useState("");
  const [filtroUsuario, setFiltroUsuario] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("");
  const [filtroBase, setFiltroBase] = useState("");
  const [filtroInicio, setFiltroInicio] = useState("");
  const [filtroFim, setFiltroFim] = useState("");
  const [pagina, setPagina] = useState(1);
  const [listaCarregada, setListaCarregada] = useState(false);
  const [clientesCadastrados, setClientesCadastrados] = useState([]);
  const sincAssinaturaRef = useRef({});
  const companiesPorId = useMemo(() => new Map(companies.map((c) => [c.id, c])), [companies]);

  useEffect(() => {
    setPagina(1);
  }, [filtroCliente, filtroUsuario, filtroStatus, filtroBase, filtroInicio, filtroFim]);
  // Clientes já cadastrados em Homologação (para "Atualização de Homologação")
  useEffect(() => {
    if (!modalOpen) return;
    let cancel = false;
    getDb().then(async (db) => {
      if (!db) return;
      try {
        const snap = await db.collection("homologacoes").get();
        if (!cancel)
          setClientesCadastrados(
            clientesHomologadosDe(snap.docs.map((d) => d.data()).filter((d) => registroVisivelAoUsuario(d.consultor, currentUser))),
          );
      } catch (e) {}
    });
    return () => {
      cancel = true;
    };
  }, [modalOpen]);
  // Abrir direto uma solicitação (vindo do detalhe da Homologação)
  useEffect(() => {
    if (!registroAlvo || registroAlvo.view !== "envio_lote") return;
    const alvo = items.find((it) => it.id === registroAlvo.id);
    if (!alvo) {
      if (listaCarregada) {
        onNotify?.("A solicitação em lote vinculada não foi encontrada.", "info");
        onRegistroAlvoConsumido?.();
      }
      return;
    }
    setSelectedId(alvo.id);
    onRegistroAlvoConsumido?.();
  }, [registroAlvo, items, listaCarregada]);

  useEffect(() => {
    let unsub = null;
    let cancelled = false;
    getDb().then((db) => {
      if (cancelled || !db) return;
      const col = db.collection("batch_document_submissions");
      unsub = col.onSnapshot(
        (snap) => {
          if (cancelled) return;
          setListaCarregada(true);
          setItems(snap.docs.map((d) => d.data()).filter((d) => registroVisivelAoUsuario(d.usuarioSolicitante, currentUser))); // consultor só vê as próprias
        },
        () => {},
      );
    });
    return () => {
      cancelled = true;
      if (unsub) unsub();
    };
  }, [currentUser && currentUser.email, currentUser && currentUser.perfil]);

  /** agendarSync: mantém o registro de Homologação vinculado em dia. Só
   *  dispara quando algo relevante mudou (tipo, status, contagem de itens
   *  resolvidos ou anexos); a criação do registro é idempotente (id
   *  determinístico), então reabrir/regravar nunca duplica. */
  function agendarSync(item, onDone) {
    if (!item || !loteGeraHomologacao(item.tipoSolicitacao) || item.homologacaoDesvinculada) return;
    const r = resumoDoLote(item);
    const sig = [item.tipoSolicitacao, item.status, r.itensBase, r.resolvidos, r.anexos, arquivosClienteReais(item.arquivosCliente).length, assinaturaTexto(informacoesClienteDoLote(item)), (item.versoesZip || []).length].join("|");
    if (!onDone && sincAssinaturaRef.current[item.id] === sig) return;
    sincAssinaturaRef.current[item.id] = sig;
    sincronizarLoteComHomologacao(item, companies, { usuario: currentUser?.nome }).then((res) => {
      if (onDone) onDone(res);
    });
  }
  function persist(item, onSyncDone) {
    setItems((prev) => {
      const exists = prev.some((it) => it.id === item.id);
      return exists ? prev.map((it) => (it.id === item.id ? item : it)) : [item, ...prev];
    });
    getDb()
      .then((db) => {
        if (!db) return;
        return db.collection("batch_document_submissions").doc(item.id).set(item).catch(() => {});
      })
      .catch(() => {});
    agendarSync(item, onSyncDone);
    return item;
  }
  function handleUpdate(id, patch) {
    const atual = items.find((it) => it.id === id);
    if (!atual) return;
    persist({ ...atual, ...patch });
  }
  /** handleDelete: exclusão manual real de uma solicitação de envio em
   *  lote (pedido explícito da Iasmin, 2026-09-28: "dê também a
   *  possibilidade de excluir uma solicitação de envio em lote") — mesmo
   *  padrão exato de `handleDelete` em HomologacaoView: a UI (`items`) é a
   *  única fonte de verdade, a escrita em "db" é só um espelho best-effort
   *  (nunca bloqueia a exclusão), e a confirmação explícita fica a cargo de
   *  EnvioLoteDetailView (nunca um clique único). */
  function handleDelete(id) {
    const item = items.find((it) => it.id === id);
    setItems((prev) => prev.filter((it) => it.id !== id));
    setSelectedId(null);
    getDb()
      .then((db) => {
        if (!db) return;
        return db.collection("batch_document_submissions").doc(id).delete().catch(() => {});
      })
      .catch(() => {});
    if (loteGeraHomologacao(item?.tipoSolicitacao)) {
      excluirHomologacaoDoLote(id);
      logDocumentAction("excluiu_homologacao_vinculada_lote", { cliente: item.cliente });
    }
    logDocumentAction("excluiu_solicitacao_lote", {
      cliente: item?.cliente || "(sem cliente)",
    });
    onNotify?.(
      `Solicitação de "${item?.cliente || "cliente"}" foi excluída.`,
      "info",
    );
  }
  async function handleCreate({ cliente, tipoSolicitacao, clienteOrigemId, baseIds, itens, textoSolicitacaoOriginal, arquivoSolicitacaoOriginalNome, arquivosClienteFiles, informacoesCliente }) {
    const id = generateLoteId();
    let arquivosCliente = [];
    if (arquivosClienteFiles && arquivosClienteFiles.length > 0) {
      const envio = await enviarArquivosClienteLote(arquivosClienteFiles, { cliente, loteId: id, usuarioNome: currentUser?.nome });
      arquivosCliente = envio.entradas;
      if (envio.falhas.length > 0) {
        onNotify?.(`${envio.falhas.length} arquivo(s) do cliente não puderam ser salvos no repositório agora (${envio.falhas.join(", ")}). Reenvie-os na solicitação antes de gerar o ZIP.`, "error");
      }
    }
    const agora = new Date().toISOString();
    const documentacoesSolicitadas = itens.map((it) => {
      const basesAplicaveis = it.valePorTodasAsBases ? companies.map((c) => c.id) : escopoDeBasesDoPedido(it.descricaoOriginal, baseIds, companies);
      const statusPorBase = {};
      basesAplicaveis.forEach((bId) => {
        statusPorBase[bId] = "solicitado";
      });
      return {
        id: it.id,
        nome: it.descricaoOriginal,
        tipoSugerido: it.tipoSugerido || null,
        categoriaSugerida: it.categoriaSugerida || null,
        origem: it.origem || "checklist",
        statusPorBase,
        observacao: null,
      };
    });
    const item = {
      id,
      cliente,
      baseIds,
      documentacoesSolicitadas,
      anexosRecebidos: [],
      status: "pendente",
      etapasProcessamento: [],
      versoesZip: [],
      usuarioSolicitante: { nome: currentUser?.nome || "Usuário do portal", email: currentUser?.email || "" },
      criadoEm: agora,
      usuarioProcessamento: null,
      processadoEm: null,
      concluidoEm: null,
      observacoes: null,
      // textoSolicitacaoOriginal/arquivoSolicitacaoOriginalNome (pedido da
      // Iasmin, 2026-09-28) — texto bruto digitado/colado ou extraído do
      // arquivo enviado, guardado tal como veio (nunca os itens já
      // interpretados), pra "Ver solicitação original" em
      // EnvioLoteDetailView. Uma solicitação criada antes desta função
      // existir simplesmente não tem este campo — tratado à parte lá.
      textoSolicitacaoOriginal: textoSolicitacaoOriginal || "",
      arquivoSolicitacaoOriginalNome: arquivoSolicitacaoOriginalNome || null,
      // Integração com Homologação (2026-10-20): `tipoSolicitacao` decide a
      // aba; `homologacaoId` é o id determinístico do registro vinculado.
      tipoSolicitacao,
      clienteOrigemId: clienteOrigemId || null,
      ...(loteGeraHomologacao(tipoSolicitacao) ? { homologacaoId: homologacaoIdDoLote(id) } : {}),
      arquivosCliente,
      informacoesCliente: String(informacoesCliente || "").slice(0, TEXTO_CLIENTE_MAX_CHARS),
    };
    if (arquivosCliente.length > 0) {
      logDocumentAction("adicionou_arquivo_cliente_lote", { cliente, quantidade: arquivosCliente.length });
    }
    if (!loteGeraHomologacao(tipoSolicitacao)) {
      persist(item);
      onNotify?.(`Solicitação de coleta "${cliente}" criada com ${documentacoesSolicitadas.length} documentação(ões).`, "info");
    } else
    persist(item, (res) => {
      if (res && res.ok) {
        onNotify?.(
          `Acompanhamento registrado também na aba "${LOTE_TIPOS_SOLICITACAO[tipoSolicitacao].label}" de Homologação.`,
          "info",
        );
      } else {
        onNotify?.("A solicitação foi criada, mas o registro em Homologação não pôde ser confirmado agora. Abra a solicitação para tentar novamente.", "info");
      }
    });
    setModalOpen(false);
    setSelectedId(id);
    logDocumentAction("criou_solicitacao_lote", {
      cliente,
      tipo: LOTE_TIPOS_SOLICITACAO[tipoSolicitacao]?.label,
      bases: baseIds.map((bId) => companyLabelFor(companiesPorId.get(bId))),
      quantidade: documentacoesSolicitadas.length,
    });
    onNotify?.(`Solicitação de "${cliente}" criada com ${documentacoesSolicitadas.length} documentação(ões).`, "info");
  }

  const usuarios = useMemo(
    () => [...new Set(items.map((it) => it.usuarioSolicitante?.nome).filter(Boolean))].sort(),
    [items],
  );
  const filtered = items.filter((it) => {
    if (filtroCliente && !normalize(it.cliente || "").includes(normalize(filtroCliente))) return false;
    if (filtroUsuario && it.usuarioSolicitante?.nome !== filtroUsuario) return false;
    if (filtroStatus && it.status !== filtroStatus) return false;
    if (filtroBase && !(it.baseIds || []).includes(filtroBase)) return false;
    if (filtroInicio && new Date(it.criadoEm) < new Date(filtroInicio + "T00:00:00")) return false;
    if (filtroFim && new Date(it.criadoEm) > new Date(filtroFim + "T23:59:59")) return false;
    return true;
  })
    // Mais recentes primeiro (data de criação decrescente); a paginação abaixo já usa esta ordem.
    .sort((a, b) => (Date.parse(b.criadoEm) || 0) - (Date.parse(a.criadoEm) || 0));
  function clearFilters() {
    setFiltroCliente("");
    setFiltroUsuario("");
    setFiltroStatus("");
    setFiltroBase("");
    setFiltroInicio("");
    setFiltroFim("");
  }
  const totais = useMemo(() => {
    let processando = 0,
      concluidas = 0,
      comPendencias = 0;
    items.forEach((it) => {
      if (it.status === "processando") processando++;
      if (it.status === "concluido") concluidas++;
      if (it.status === "com_pendencias") comPendencias++;
    });
    return { processando, concluidas, comPendencias, total: items.length };
  }, [items]);

  const LOTE_PAGE_SIZE = 20;
  const totalPaginas = Math.max(1, Math.ceil(filtered.length / LOTE_PAGE_SIZE));
  const paginaAtual = Math.min(pagina, totalPaginas);
  const inicioIntervalo = filtered.length === 0 ? 0 : (paginaAtual - 1) * LOTE_PAGE_SIZE + 1;
  const fimIntervalo = Math.min(paginaAtual * LOTE_PAGE_SIZE, filtered.length);
  const filteredPagina = filtered.slice((paginaAtual - 1) * LOTE_PAGE_SIZE, paginaAtual * LOTE_PAGE_SIZE);

  const selected = items.find((it) => it.id === selectedId);
  if (selected) {
    return React.createElement(EnvioLoteDetailView, {
      item: selected,
      companies: companies,
      onBack: () => setSelectedId(null),
      onNotify: onNotify,
      onView: onView,
      onUpdate: (patch) => handleUpdate(selected.id, patch),
      onDelete: handleDelete,
      currentUser: currentUser,
      onAbrirHomologacao: (hid, fluxo) => onIrParaRegistro?.("homologacao", hid, fluxo),
    });
  }
  function baseLabelFilter(c) {
    return c.tipo === "Matriz" ? "Matriz" : `Filial ${c.id} — ${c.municipio}/${c.uf}`;
  }
  return React.createElement(
    "div",
    { className: "view view-wide" },
    React.createElement(
      "header",
      { className: "view-header view-header-compact" },
      React.createElement(
        "div",
        null,
        React.createElement("h1", null, "Envio de Documentações em Lote"),
        React.createElement(
          "p",
          { className: "lede" },
          "Selecione os documentos necessários para cada cliente, confira os arquivos disponíveis, inclua documentos que precisam ser preenchidos e reúna tudo em um pacote ZIP organizado para download.",
        ),
      ),
      React.createElement(
        "button",
        { type: "button", className: "homolog-cta lote-cta", onClick: () => setModalOpen(true), "data-testid": "lote-nova" },
        React.createElement(Plus, { size: 16, strokeWidth: 2.5 }),
        "Solicite as Documentações",
      ),
    ),
    React.createElement(
      "div",
      { className: "kpi-grid kpi-grid-3 lote-kpis" },
      React.createElement(KpiCard, { icon: Loader2, label: "Em processamento", value: totais.processando }),
      React.createElement(KpiCard, { icon: CheckCircle2, label: "Concluídas", value: totais.concluidas }),
      React.createElement(KpiCard, {
        icon: AlertTriangle,
        label: "Com pendências",
        value: totais.comPendencias,
        tone: totais.comPendencias > 0 ? "danger" : "default",
      }),
    ),
    React.createElement(
      "button",
      {
        type: "button",
        className: "filters-btn mobile-only",
        "aria-expanded": mobileFiltersOpen,
        onClick: () => setMobileFiltersOpen((v) => !v),
      },
      React.createElement(SlidersHorizontal, { size: 15 }),
      " Filtros",
    ),
    React.createElement(
      "div",
      { className: "filters-bar homolog-filters-bar lote-filters-bar" + (mobileFiltersOpen ? " mobile-open" : "") },
      React.createElement(
        "div",
        { className: "filters-bar-head" },
        React.createElement(SlidersHorizontal, { size: 15 }),
        " Filtros",
      ),
      React.createElement(
        "div",
        { className: "filters-bar-fields" },
        React.createElement(
          "label",
          { className: "filter-field" },
          React.createElement("span", null, "Cliente"),
          React.createElement("input", {
            placeholder: "Filtrar por cliente...",
            value: filtroCliente,
            onChange: (e) => setFiltroCliente(e.target.value),
          }),
        ),
        usuarioEhAdminPortal(currentUser) &&
          React.createElement(
            "label",
            { className: "filter-field" },
            React.createElement("span", null, "Usuário"),
            React.createElement(
              "select",
              { value: filtroUsuario, onChange: (e) => setFiltroUsuario(e.target.value) },
              React.createElement("option", { value: "" }, "Todos"),
              usuarios.map((u) => React.createElement("option", { key: u, value: u }, u)),
            ),
          ),
        React.createElement(
          "label",
          { className: "filter-field" },
          React.createElement("span", null, "Status"),
          React.createElement(
            "select",
            { value: filtroStatus, onChange: (e) => setFiltroStatus(e.target.value) },
            React.createElement("option", { value: "" }, "Todos"),
            Object.entries(LOTE_STATUS_META).map(([k, m]) => React.createElement("option", { key: k, value: k }, m.label)),
          ),
        ),
        React.createElement(
          "label",
          { className: "filter-field" },
          React.createElement("span", null, "Base"),
          React.createElement(
            "select",
            { value: filtroBase, onChange: (e) => setFiltroBase(e.target.value) },
            React.createElement("option", { value: "" }, "Todas"),
            companies.map((c) => React.createElement("option", { key: c.id, value: c.id }, baseLabelFilter(c))),
          ),
        ),
        React.createElement(
          "label",
          { className: "filter-field filter-field-date" },
          React.createElement("span", null, "Solicitada de"),
          React.createElement("input", { type: "date", value: filtroInicio, onChange: (e) => setFiltroInicio(e.target.value) }),
        ),
        React.createElement(
          "label",
          { className: "filter-field filter-field-date" },
          React.createElement("span", null, "até"),
          React.createElement("input", { type: "date", value: filtroFim, onChange: (e) => setFiltroFim(e.target.value) }),
        ),
      ),
      React.createElement(
        "button",
        { className: "filters-clear-btn filters-clear-inline", onClick: clearFilters },
        "Limpar filtros",
      ),
    ),
    React.createElement(
      "div",
      { className: "table-wrap desktop-only" },
      React.createElement(
        "table",
        { className: "company-table" },
        React.createElement(
          "thead",
          null,
          React.createElement(
            "tr",
            null,
            React.createElement("th", null, "Data"),
            React.createElement("th", null, "Usuário"),
            React.createElement("th", null, "Cliente"),
            React.createElement("th", null, "Bases"),
            React.createElement("th", null, "Documentos"),
            React.createElement("th", null, "Status"),
            React.createElement("th", null, "Ação"),
          ),
        ),
        React.createElement(
          "tbody",
          null,
          filteredPagina.map((it) =>
            React.createElement(
              "tr",
              { key: it.id, onClick: () => setSelectedId(it.id), style: { cursor: "pointer" } },
              React.createElement("td", { className: "mono" }, isoDateToBR(it.criadoEm.slice(0, 10))),
              React.createElement("td", null, it.usuarioSolicitante?.nome),
              React.createElement("td", null, it.cliente, it.tipoSolicitacao && React.createElement(LoteTipoTag, { tipo: it.tipoSolicitacao })),
              React.createElement("td", null, (it.baseIds || []).map((bId) => companyLabelFor(companiesPorId.get(bId))).filter(Boolean).join(", ")),
              React.createElement("td", null, (it.documentacoesSolicitadas || []).length),
              React.createElement("td", null, React.createElement(LoteStatusBadge, { status: it.status })),
              React.createElement(
                "td",
                { onClick: (e) => e.stopPropagation() },
                React.createElement("button", { className: "link-btn", onClick: () => setSelectedId(it.id) }, "Ver solicitação"),
              ),
            ),
          ),
        ),
      ),
      filtered.length === 0 &&
        React.createElement("div", { className: "empty-state" }, "Nenhuma solicitação encontrada para os filtros selecionados."),
    ),
    React.createElement(
      "div",
      { className: "company-cards mobile-only" },
      filteredPagina.map((it) =>
        React.createElement(
          "div",
          { key: it.id, className: "company-card-mobile", onClick: () => setSelectedId(it.id) },
          React.createElement(
            "div",
            { className: "company-card-mobile-top" },
            React.createElement("span", { className: "company-mini-tag" }, it.cliente),
            React.createElement(LoteStatusBadge, { status: it.status }),
          ),
          it.tipoSolicitacao &&
            React.createElement(
              "div",
              { className: "company-card-mobile-row" },
              React.createElement("span", null, "Tipo"),
              React.createElement("span", null, LOTE_TIPOS_SOLICITACAO[it.tipoSolicitacao]?.label),
            ),
          React.createElement(
            "div",
            { className: "company-card-mobile-row" },
            React.createElement("span", null, "Usuário"),
            React.createElement("span", null, it.usuarioSolicitante?.nome),
          ),
          React.createElement(
            "div",
            { className: "company-card-mobile-row" },
            React.createElement("span", null, "Data"),
            React.createElement("span", null, isoDateToBR(it.criadoEm.slice(0, 10))),
          ),
          // Bases + contagem de documentos (2026-10-01, paridade
          // mobile/desktop — colunas "Bases"/"Documentos" da tabela
          // desktop).
          React.createElement(
            "div",
            { className: "company-card-mobile-row" },
            React.createElement("span", null, "Bases"),
            React.createElement(
              "span",
              null,
              (it.baseIds || []).map((bId) => companyLabelFor(companiesPorId.get(bId))).filter(Boolean).join(", ") || "—",
            ),
          ),
          React.createElement(
            "div",
            { className: "company-card-mobile-row" },
            React.createElement("span", null, "Documentos"),
            React.createElement("span", null, (it.documentacoesSolicitadas || []).length),
          ),
        ),
      ),
      filtered.length === 0 && React.createElement("div", { className: "empty-state" }, "Nenhuma solicitação encontrada."),
    ),
    filtered.length > 0 &&
      React.createElement(
        "div",
        { className: "audit-pagination" },
        React.createElement(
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
          React.createElement(
            "div",
            { className: "audit-pagination-nav" },
            React.createElement(
              "button",
              {
                className: "icon-btn-dark",
                disabled: paginaAtual <= 1,
                onClick: () => setPagina((p) => Math.max(1, p - 1)),
                "aria-label": "Página anterior",
              },
              React.createElement(ChevronLeft, { size: 16 }),
            ),
            React.createElement("span", null, "Página ", paginaAtual, " de ", totalPaginas),
            React.createElement(
              "button",
              {
                className: "icon-btn-dark",
                disabled: paginaAtual >= totalPaginas,
                onClick: () => setPagina((p) => Math.min(totalPaginas, p + 1)),
                "aria-label": "Próxima página",
              },
              React.createElement(ChevronRight, { size: 16 }),
            ),
          ),
      ),
    modalOpen &&
      React.createElement(EnvioLoteFormModal, {
        clientesCadastrados: clientesCadastrados,
        companies: companies,
        onClose: () => setModalOpen(false),
        onCreate: handleCreate,
      }),
  );
}
