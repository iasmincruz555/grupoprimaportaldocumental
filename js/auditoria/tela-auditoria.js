/* js/auditoria/tela-auditoria.js — Tela de Auditoria (registro de ações). */
/* =========================================================================
   APP
   ========================================================================= */ /* =========================================================================
   AUDITORIA — consulta ao log de ações (login, visualização, download,
   geração de ZIP) com filtros por usuário, ação, empresa e período.
   Acesso restrito a perfis "admin". Lê o array `auditLog` em memória —
   quando houver backend, essa tela passa a consultar GET /api/audit-log.
   ========================================================================= */ function formatAuditWhen(
  date,
) {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
    }).format(date);
  } catch {
    return String(date);
  }
}
function auditActionLabel(action) {
  return AUDIT_ACTION_LABELS[action] || action;
}
function auditEntryDetails(entry) {
  const parts = [];
  if (entry.email) parts.push(entry.email);
  if (entry.empresa) parts.push(entry.empresa);
  if (entry.documento) parts.push(entry.documento);
  if (entry.arquivo) parts.push(entry.arquivo);
  if (entry.homologacao) parts.push(entry.homologacao);
  if (entry.consultor) parts.push(entry.consultor);
  if (entry.cliente) parts.push(entry.cliente);
  if (entry.emailCliente) parts.push(`cliente: ${entry.emailCliente}`);
  if (entry.financeiro) parts.push(`Financeiro: ${entry.financeiro}`);
  if (entry.versaoModelo) parts.push(`modelo v${entry.versaoModelo}`);
  if (entry.campos) parts.push(`campos: ${entry.campos}`);
  if (entry.de && entry.para) parts.push(`${entry.de} → ${entry.para}`);
  if (entry.action === "atualizou_documento") parts.push(`validade ${entry.validadeAnterior || "sem vencimento"} → ${entry.validadeNova || "sem vencimento"}`);
  if (entry.action === "atualizou_documento" && entry.observacao) parts.push(`obs.: ${entry.observacao}`);
  if (entry.motivo === "inatividade")
    parts.push("sessão encerrada por inatividade");
  return parts.join(" · ") || "—";
}
function AuditLogView({ companies }) {
  const [filtroUsuario, setFiltroUsuario] = useState("");
  const [filtroAcao, setFiltroAcao] = useState("");
  const [filtroEmpresa, setFiltroEmpresa] = useState("");
  const [filtroInicio, setFiltroInicio] = useState("");
  const [filtroFim, setFiltroFim] = useState(""); // No mobile os filtros da auditoria ficam numa seção recolhível (mesmos
  // campos do desktop) em vez de ocultos por completo — preserva a
  // funcionalidade de filtrar, só muda a apresentação por tamanho de tela.
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  // Paginação (pedido explícito da Iasmin, 2026-09-18: "mostre apenas 20
  // resultados e o restante adicione no fim da página a quantia de
  // registros do 1 ao último") — volta pra página 1 sempre que um filtro
  // muda, pra nunca ficar "presa" numa página vazia depois de filtrar.
  const [pagina, setPagina] = useState(1);
  useEffect(() => {
    setPagina(1);
  }, [filtroUsuario, filtroAcao, filtroEmpresa, filtroInicio, filtroFim]); // dbEntries: histórico persistente (capability "db"), quando disponível —
  // permite que a Auditoria sobreviva a recarregamentos e mostre ações de
  // outras sessões. null = ainda não sincronizado/indisponível; nesse caso
  // a tela usa só o histórico em memória desta sessão (comportamento
  // idêntico ao anterior).
  const [dbEntries, setDbEntries] = useState(null);
  useEffect(() => {
    let unsub = null;
    let cancelled = false;
    getDb().then((db) => {
      if (cancelled || !db) return;
      unsub = db
        .collection("audit_log")
        .orderBy("at", "desc")
        .limit(300)
        .onSnapshot(
          (snap) => {
            setDbEntries(
              snap.docs.map((d) => {
                const data = d.data() || {};
                return {
                  id: "db-" + d.id,
                  ...data,
                  at: data.at ? new Date(data.at) : new Date(),
                };
              }),
            );
          },
          () => {
            if (!cancelled) setDbEntries((prev) => prev || []);
          },
        );
    });
    return () => {
      cancelled = true;
      if (unsub) unsub();
    };
  }, []);
  const allEntries = useMemo(() => {
    if (!dbEntries || dbEntries.length === 0) return [...auditLog].reverse();
    const keyOf = (e) =>
      `${e.usuario}|${e.action}|${e.documento || ""}|${e.arquivo || ""}|${Math.floor((e.at?.getTime?.() || 0) / 2000)}`;
    const seen = new Set(dbEntries.map(keyOf));
    const extra = auditLog.filter((e) => !seen.has(keyOf(e)));
    return [...extra, ...dbEntries].sort((a, b) => b.at - a.at);
  }, [dbEntries]);
  const usuarios = [...new Set(allEntries.map((e) => e.usuario))].sort();
  const acoes = [...new Set(allEntries.map((e) => e.action))].sort();
  const entries = [...allEntries].filter((e) => {
    if (filtroUsuario && e.usuario !== filtroUsuario) return false;
    if (filtroAcao && e.action !== filtroAcao) return false;
    if (
      filtroEmpresa &&
      !normalize(e.empresa || "").includes(normalize(filtroEmpresa))
    )
      return false;
    if (filtroInicio && e.at < new Date(filtroInicio + "T00:00:00"))
      return false;
    if (filtroFim && e.at > new Date(filtroFim + "T23:59:59")) return false;
    return true;
  });
  // AUDIT_LOG_PAGE_SIZE: 20 por página — `paginaAtual` nunca passa de
  // `totalPaginas` (ex.: filtro reduziu o total depois da página já ter
  // avançado), sempre recalculado a partir de `entries.length` atual.
  const AUDIT_LOG_PAGE_SIZE = 20;
  const totalPaginas = Math.max(1, Math.ceil(entries.length / AUDIT_LOG_PAGE_SIZE));
  const paginaAtual = Math.min(pagina, totalPaginas);
  const inicioIntervalo = entries.length === 0 ? 0 : (paginaAtual - 1) * AUDIT_LOG_PAGE_SIZE + 1;
  const fimIntervalo = Math.min(paginaAtual * AUDIT_LOG_PAGE_SIZE, entries.length);
  const entriesPagina = entries.slice(
    (paginaAtual - 1) * AUDIT_LOG_PAGE_SIZE,
    paginaAtual * AUDIT_LOG_PAGE_SIZE,
  );
  function clearFilters() {
    setFiltroUsuario("");
    setFiltroAcao("");
    setFiltroEmpresa("");
    setFiltroInicio("");
    setFiltroFim("");
  }
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "view" },
    /*#__PURE__*/ React.createElement(
      "header",
      { className: "view-header" },
      /*#__PURE__*/ React.createElement(
        "div",
        null,
        /*#__PURE__*/ React.createElement(
          "p",
          { className: "eyebrow" },
          "Segurança",
        ),
        /*#__PURE__*/ React.createElement("h1", null, "Auditoria"),
        /*#__PURE__*/ React.createElement(
          "p",
          { className: "lede" },
          "Histórico de ações realizadas no portal — ",
          allEntries.length,
          " evento(s) ",
          dbEntries && dbEntries.length > 0
            ? "registrados (persistente)"
            : "registrados nesta sessão",
          ".",
        ),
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
    ),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "filters-bar" + (mobileFiltersOpen ? " mobile-open" : "") },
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
          /*#__PURE__*/ React.createElement("span", null, "Usuário"),
          /*#__PURE__*/ React.createElement(
            "select",
            {
              value: filtroUsuario,
              onChange: (e) => setFiltroUsuario(e.target.value),
            },
            /*#__PURE__*/ React.createElement("option", { value: "" }, "Todos"),
            usuarios.map((u) =>
              /*#__PURE__*/ React.createElement(
                "option",
                { key: u, value: u },
                u,
              ),
            ),
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "label",
          { className: "filter-field" },
          /*#__PURE__*/ React.createElement("span", null, "Ação"),
          /*#__PURE__*/ React.createElement(
            "select",
            {
              value: filtroAcao,
              onChange: (e) => setFiltroAcao(e.target.value),
            },
            /*#__PURE__*/ React.createElement("option", { value: "" }, "Todas"),
            acoes.map((a) =>
              /*#__PURE__*/ React.createElement(
                "option",
                { key: a, value: a },
                auditActionLabel(a),
              ),
            ),
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "label",
          { className: "filter-field" },
          /*#__PURE__*/ React.createElement("span", null, "Base"),
          /*#__PURE__*/ React.createElement("input", {
            placeholder: "Buscar base...",
            value: filtroEmpresa,
            onChange: (e) => setFiltroEmpresa(e.target.value),
          }),
        ),
        /*#__PURE__*/ React.createElement(
          "label",
          { className: "filter-field" },
          /*#__PURE__*/ React.createElement("span", null, "De"),
          /*#__PURE__*/ React.createElement("input", {
            type: "date",
            value: filtroInicio,
            onChange: (e) => setFiltroInicio(e.target.value),
          }),
        ),
        /*#__PURE__*/ React.createElement(
          "label",
          { className: "filter-field" },
          /*#__PURE__*/ React.createElement("span", null, "Até"),
          /*#__PURE__*/ React.createElement("input", {
            type: "date",
            value: filtroFim,
            onChange: (e) => setFiltroFim(e.target.value),
          }),
        ),
      ),
      /*#__PURE__*/ React.createElement(
        "button",
        {
          className: "filters-clear-btn filters-clear-inline",
          onClick: clearFilters,
        },
        "Limpar filtros",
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
            /*#__PURE__*/ React.createElement("th", null, "Data/hora"),
            /*#__PURE__*/ React.createElement("th", null, "Usuário"),
            /*#__PURE__*/ React.createElement("th", null, "Ação"),
            /*#__PURE__*/ React.createElement("th", null, "Detalhes"),
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "tbody",
          null,
          entriesPagina.map((e) =>
            /*#__PURE__*/ React.createElement(
              "tr",
              { key: e.id },
              /*#__PURE__*/ React.createElement(
                "td",
                { className: "mono" },
                formatAuditWhen(e.at),
              ),
              /*#__PURE__*/ React.createElement("td", null, e.usuario),
              /*#__PURE__*/ React.createElement(
                "td",
                null,
                auditActionLabel(e.action),
              ),
              /*#__PURE__*/ React.createElement(
                "td",
                null,
                auditEntryDetails(e),
              ),
            ),
          ),
        ),
      ),
      entries.length === 0 &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "empty-state" },
          "Nenhum evento encontrado para os filtros selecionados.",
        ),
    ),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "company-cards mobile-only" },
      entriesPagina.map((e) =>
        /*#__PURE__*/ React.createElement(
          "div",
          { key: e.id, className: "company-card-mobile" },
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "company-card-mobile-top" },
            /*#__PURE__*/ React.createElement(
              "span",
              { className: "company-mini-tag" },
              auditActionLabel(e.action),
            ),
            /*#__PURE__*/ React.createElement(
              "span",
              { className: "mono", style: { fontSize: 12 } },
              formatAuditWhen(e.at),
            ),
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "company-card-mobile-row" },
            /*#__PURE__*/ React.createElement("span", null, "Usuário"),
            /*#__PURE__*/ React.createElement("span", null, e.usuario),
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "company-card-mobile-row" },
            /*#__PURE__*/ React.createElement("span", null, "Detalhes"),
            /*#__PURE__*/ React.createElement(
              "span",
              null,
              auditEntryDetails(e),
            ),
          ),
        ),
      ),
      entries.length === 0 &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "empty-state" },
          "Nenhum evento encontrado.",
        ),
    ),
    // Paginação (pedido explícito da Iasmin, 2026-09-18): 20 por página, com
    // a quantidade de registros "<início> a <fim> de <total>" ao final da
    // página — mesmo intervalo pro desktop e pro mobile (não duplicado por
    // tela). Só aparece quando há pelo menos 1 resultado.
    entries.length > 0 &&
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
          entries.length,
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
            /*#__PURE__*/ React.createElement(
              "span",
              null,
              "Página ",
              paginaAtual,
              " de ",
              totalPaginas,
            ),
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
  );
}
