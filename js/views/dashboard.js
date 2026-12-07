/* js/views/dashboard.js — Tela Dashboard (visão geral). */
/* BASES_MAP_BLOCK_END */
function DashboardView({
  data,
  onOpenCompany,
  onGoCompanies,
  onGoCompaniesCorporate,
  onOpenDocuments,
  onOpenChat,
}) {
  const {
    companies,
    totalDocumentos,
    totalEmpresas,
    semVencimento,
    vencidos,
    proximoVencimento,
    necessitaConferencia,
  } = data;
  const [breakdown, setBreakdown] = useState(null);
  function goToKpi(kpiKey, label) {
    const { matcher, filterType } = KPI_DOC_MATCHERS[kpiKey];
    const groups = companies
      .map((c) => ({ company: c, docs: c.documentos.filter(matcher) }))
      .filter((g) => g.docs.length > 0);
    const total = groups.reduce((s, g) => s + g.docs.length, 0);
    if (total === 0) return;
    if (total === 1) {
      onOpenDocuments(
        groups[0].company.id,
        filterType ? { type: filterType, label } : null,
      );
      return;
    }
    setBreakdown({ label, filterType, groups });
  }
  function abrirBlocoNaEmpresa(companyId, filterType, label) {
    setBreakdown(null);
    onOpenDocuments(companyId, filterType ? { type: filterType, label } : null);
  }
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "view dash-view" },
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "dash-overview" },
      /*#__PURE__*/ React.createElement(
        "header",
        { className: "view-header" },
        /*#__PURE__*/ React.createElement(
          "div",
          null,
          /*#__PURE__*/ React.createElement(
            "h1",
            { className: "dash-title" },
            "Visão geral",
          ),
          /*#__PURE__*/ React.createElement(
            "p",
            { className: "lede" },
            "Panorama consolidado da Grupoprima Logística — ",
            totalEmpresas,
            " bases e ",
            totalDocumentos,
            " documentos indexados no sistema institucional.",
          ),
        ),
      ),
      /*#__PURE__*/ React.createElement(
        "section",
        { className: "kpi-grid kpi-grid-5" },
        /*#__PURE__*/ React.createElement(KpiCard, {
          icon: FileText,
          label: "Total de documentos",
          value: totalDocumentos,
          sub: `${semVencimento} sem vencimento aplicável`,
          // Pedido da Iasmin (2026-10-20): clicar em "Total de documentos" abre a aba Empresas.
          onClick: onGoCompanies,
        }),
        /*#__PURE__*/ React.createElement(KpiCard, {
          icon: Clock,
          label: "Documentos vencidos",
          value: vencidos,
          tone: vencidos > 0 ? "danger" : "default",
          sub: "Vencimento já ultrapassado",
          onClick:
            vencidos > 0
              ? () => goToKpi("vencidos", "Documentos vencidos")
              : undefined,
        }),
        /*#__PURE__*/ React.createElement(KpiCard, {
          icon: AlertTriangle,
          label: "Próximos do vencimento",
          value: proximoVencimento,
          tone: proximoVencimento > 0 ? "accent" : "default",
          sub: "Atenção nos próximos dias",
          onClick:
            proximoVencimento > 0
              ? () => goToKpi("proximo", "Próximos do vencimento")
              : undefined,
        }),
        /*#__PURE__*/ React.createElement(KpiCard, {
          icon: HelpCircle,
          label: "Necessitam conferência",
          value: necessitaConferencia,
          tone: necessitaConferencia > 0 ? "accent" : "default",
          sub: "Divergências não resolvidas",
          onClick:
            necessitaConferencia > 0
              ? () => goToKpi("conferencia", "Necessitam conferência")
              : undefined,
        }),
        /*#__PURE__*/ React.createElement(KpiCard, {
          icon: Building2,
          label: "Bases cadastradas",
          value: totalEmpresas,
          sub: (() => {
            const m = (companies || []).filter((c) => c.tipo === "Matriz").length;
            const f = totalEmpresas - m;
            return `${m} matriz${m === 1 ? "" : "es"} · ${f} ${f === 1 ? "filial" : "filiais"}`;
          })(),
          onClick: onGoCompanies,
        }),
      ),
    ),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "dash-row-2" },
      /*#__PURE__*/ React.createElement(CentralOperacoes, {
        vencidos: vencidos,
        proximoVencimento: proximoVencimento,
        onOpenChat: onOpenChat,
      }),
      /*#__PURE__*/ React.createElement(
        "section",
        { className: "alert-list dash-alerts-card" },
        /*#__PURE__*/ React.createElement("h3", null, "Alertas"),
        /*#__PURE__*/ React.createElement(
          "button",
          {
            type: "button",
            className:
              "alert-row alert-amber" +
              (necessitaConferencia > 0 ? " alert-row-clickable" : ""),
            onClick:
              necessitaConferencia > 0
                ? () => goToKpi("conferencia", "Necessitam conferência")
                : undefined,
            disabled: necessitaConferencia === 0,
          },
          /*#__PURE__*/ React.createElement(AlertTriangle, { size: 16 }),
          /*#__PURE__*/ React.createElement(
            "span",
            null,
            /*#__PURE__*/ React.createElement(
              "strong",
              null,
              necessitaConferencia,
              " documento(s)",
            ),
            " ainda precisam de conferência manual.",
          ),
          necessitaConferencia > 0 &&
            /*#__PURE__*/ React.createElement(ChevronRight, {
              size: 15,
              className: "alert-row-arrow",
            }),
        ),
        /*#__PURE__*/ React.createElement(
          "button",
          {
            type: "button",
            className:
              "alert-row alert-blue" +
              (proximoVencimento > 0 ? " alert-row-clickable" : ""),
            onClick:
              proximoVencimento > 0
                ? () => goToKpi("proximo", "Próximos do vencimento")
                : undefined,
            disabled: proximoVencimento === 0,
          },
          /*#__PURE__*/ React.createElement(Clock, { size: 16 }),
          /*#__PURE__*/ React.createElement(
            "span",
            null,
            /*#__PURE__*/ React.createElement(
              "strong",
              null,
              proximoVencimento,
              " documento(s)",
            ),
            " estão próximos do vencimento.",
          ),
          proximoVencimento > 0 &&
            /*#__PURE__*/ React.createElement(ChevronRight, {
              size: 15,
              className: "alert-row-arrow",
            }),
        ),
        /*#__PURE__*/ React.createElement(
          "button",
          {
            type: "button",
            className: "alert-row alert-green alert-row-clickable",
            onClick: onGoCompanies,
          },
          /*#__PURE__*/ React.createElement(CheckCircle2, { size: 16 }),
          /*#__PURE__*/ React.createElement(
            "span",
            null,
            /*#__PURE__*/ React.createElement(
              "strong",
              null,
              totalEmpresas,
              " bases",
            ),
            " com Cartão CNPJ regular e situação cadastral ATIVA na Receita Federal.",
          ),
          /*#__PURE__*/ React.createElement(ChevronRight, {
            size: 15,
            className: "alert-row-arrow",
          }),
        ),
      ),
    ),
    /*#__PURE__*/ React.createElement(DashboardBasesPanel, {
      companies: companies,
      onOpenCompany: onOpenCompany,
      onOpenDocuments: onOpenDocuments,
      onGoCompanies: onGoCompanies,
    }),
    breakdown &&
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "docs-modal-overlay", onClick: () => setBreakdown(null) },
        /*#__PURE__*/ React.createElement(
          "div",
          {
            className: "docs-modal kpi-breakdown-modal",
            onClick: (e) => e.stopPropagation(),
          },
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "docs-modal-head" },
            /*#__PURE__*/ React.createElement(
              "div",
              null,
              /*#__PURE__*/ React.createElement(
                "div",
                { className: "docs-modal-title" },
                breakdown.label,
              ),
              /*#__PURE__*/ React.createElement(
                "div",
                { className: "docs-modal-sub" },
                breakdown.groups.reduce((s, g) => s + g.docs.length, 0),
                " documento(s) em ",
                breakdown.groups.length,
                " base(s) — selecione uma para ver onde estão",
              ),
            ),
            /*#__PURE__*/ React.createElement(
              "button",
              {
                className: "icon-btn-dark",
                onClick: () => setBreakdown(null),
                "aria-label": "Fechar",
              },
              /*#__PURE__*/ React.createElement(X, { size: 18 }),
            ),
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "docs-modal-body" },
            breakdown.groups.map((g) =>
              /*#__PURE__*/ React.createElement(
                "div",
                { key: g.company.id, className: "kpi-breakdown-block" },
                /*#__PURE__*/ React.createElement(
                  "div",
                  { className: "kpi-breakdown-block-head" },
                  /*#__PURE__*/ React.createElement(
                    "div",
                    null,
                    /*#__PURE__*/ React.createElement(
                      "span",
                      { className: "company-mini-tag" },
                      g.company.tipo === "Matriz"
                        ? "Matriz"
                        : `Filial ${g.company.id}`,
                      /*#__PURE__*/ React.createElement(
                        "span",
                        { className: "company-mini-name" },
                        " | ",
                        g.company.nomeFantasia || g.company.razaoSocial,
                      ),
                    ),
                    /*#__PURE__*/ React.createElement(
                      "div",
                      { className: "company-mini-city" },
                      /*#__PURE__*/ React.createElement(MapPin, { size: 13 }),
                      " ",
                      g.company.municipio,
                      "/",
                      g.company.uf,
                    ),
                  ),
                  /*#__PURE__*/ React.createElement(
                    "button",
                    {
                      className: "link-btn",
                      onClick: () =>
                        abrirBlocoNaEmpresa(
                          g.company.id,
                          breakdown.filterType,
                          breakdown.label,
                        ),
                    },
                    "Ver documentos ",
                    /*#__PURE__*/ React.createElement(ChevronRight, {
                      size: 14,
                    }),
                  ),
                ),
                /*#__PURE__*/ React.createElement(
                  "ul",
                  { className: "kpi-breakdown-doc-list" },
                  g.docs.map((d) => {
                    const catLabel =
                      CATEGORIES.find((c) => c.key === d.categoria)?.label ||
                      d.categoria;
                    return /*#__PURE__*/ React.createElement(
                      "li",
                      { key: d.id },
                      /*#__PURE__*/ React.createElement(
                        "span",
                        { className: "doc-badge" },
                        catLabel,
                      ),
                      " ",
                      d.tipo,
                    );
                  }),
                ),
              ),
            ),
          ),
        ),
      ),
  );
}
/** DocumentsModal: visão rápida dos documentos de uma empresa, sem precisar
 *  navegar para a página completa — abre centralizado na viewport, com
 *  rolagem interna própria (nunca cresce a página). */ function DocumentsModal({
  company,
  statusFilter,
  onClose,
  onNotify,
  onView,
}) {
  const [query, setQuery] = useState(""); // activeFilter: espelha a prop statusFilter (vinda de um KPI/alerta do
  // Dashboard), mas pode ser limpo pela usuária dentro do próprio modal sem
  // perder o filtro nas próximas aberturas — por isso ressincroniza sempre
  // que a empresa ou o filtro recebido mudam (o modal fica sempre montado).
  const [activeFilter, setActiveFilter] = useState(statusFilter || null);
  useEffect(() => {
    setActiveFilter(statusFilter || null);
  }, [statusFilter, company?.id]);
  if (!company) return null;
  const q = normalize(query);
  const filteredDocs = company.documentos.filter((d) => {
    if (activeFilter) {
      if (activeFilter.type === "flagged") {
        if (!(d.flag && d.flag.severity === "warning")) return false;
      } else if (d.status !== activeFilter.type) return false;
    }
    if (!q) return true;
    const catLabel = CATEGORIES.find((c) => c.key === d.categoria)?.label || "";
    return normalize(d.tipo).includes(q) || normalize(catLabel).includes(q);
  });
  const families = groupDocumentsByFamily(filteredDocs);
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "docs-modal-overlay", onClick: onClose },
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "docs-modal", onClick: (e) => e.stopPropagation() },
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "docs-modal-head" },
        /*#__PURE__*/ React.createElement(
          "div",
          null,
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "docs-modal-title" },
            "Documentos — ",
            company.tipo === "Matriz" ? "Matriz" : `Filial ${company.id}`,
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "docs-modal-sub" },
            company.nomeFantasia || company.razaoSocial,
            " · ",
            company.municipio,
            "/",
            company.uf,
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "icon-btn-dark",
            onClick: onClose,
            "aria-label": "Fechar",
          },
          /*#__PURE__*/ React.createElement(X, { size: 18 }),
        ),
      ),
      activeFilter &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "docs-modal-filter-banner" },
          /*#__PURE__*/ React.createElement(FileSearch, { size: 14 }),
          " Mostrando apenas: ",
          /*#__PURE__*/ React.createElement("strong", null, activeFilter.label),
          /*#__PURE__*/ React.createElement(
            "button",
            { className: "link-btn", onClick: () => setActiveFilter(null) },
            "Ver todos os documentos",
          ),
        ),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "docs-modal-search" },
        /*#__PURE__*/ React.createElement(Search, { size: 14 }),
        /*#__PURE__*/ React.createElement("input", {
          placeholder: "Pesquisar documento...",
          value: query,
          onChange: (e) => setQuery(e.target.value),
          autoFocus: true,
        }),
      ),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "docs-modal-body" },
        families.length === 0 &&
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "empty-state" },
            "Nenhum documento encontrado",
            query ? ` para "${query}"` : "",
            ".",
          ),
        families.map((fam) => {
          const doc = fam.versions[0];
          const catLabel =
            CATEGORIES.find((c) => c.key === doc.categoria)?.label ||
            doc.categoria;
          return /*#__PURE__*/ React.createElement(
            "div",
            { key: fam.key, className: "docs-modal-item" },
            /*#__PURE__*/ React.createElement(FileText, { size: 16 }),
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "docs-modal-item-body" },
              /*#__PURE__*/ React.createElement(
                "div",
                { className: "docs-modal-item-title" },
                fam.label,
              ),
              /*#__PURE__*/ React.createElement(
                "div",
                { className: "docs-modal-item-sub" },
                catLabel,
                " · ",
                STATUS_META[doc.status]?.label || doc.status,
                fam.versions.length > 1
                  ? ` · ${fam.versions.length} versões`
                  : "",
              ),
            ),
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "docs-modal-item-actions" },
              /*#__PURE__*/ React.createElement(
                "button",
                {
                  className: "mini-download-btn",
                  onClick: () =>
                    viewDocument(doc, { onNotify, company, onView }),
                  title: "Visualizar",
                },
                /*#__PURE__*/ React.createElement(Eye, { size: 13 }),
                " Ver",
              ),
              /*#__PURE__*/ React.createElement(
                "button",
                {
                  className: "mini-download-btn",
                  onClick: () => downloadDocument(company, doc, { onNotify }),
                  title: "Baixar",
                },
                /*#__PURE__*/ React.createElement(Download, { size: 13 }),
                " Baixar",
              ),
            ),
          );
        }),
      ),
    ),
  );
}
