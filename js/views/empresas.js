/* js/views/empresas.js — Tela Empresas. */
function CompaniesView({
  data,
  onOpenCompany,
  onOpenDocuments,
  search,
  setSearch,
  onNotify,
  onView,
  isAdmin,
  openCorporateOnMount,
  onCorporateAutoOpenConsumed,
}) {
  // Hierarquia definitiva (item 1/10): o portal tem UMA empresa (Grupoprima
  // Logística) — as unidades com CNPJ próprio são estabelecimentos dela,
  // nunca empresas independentes. "drilled" controla o drill-down real:
  // primeiro um cartão único da empresa, só então a lista de
  // estabelecimentos. Uma busca ativa (search global do topbar) já entra
  // direto na lista, para não esconder um resultado de busca atrás de um
  // clique extra.
  const [drilled, setDrilled] = useState(false);
  const showEstabelecimentos = drilled || search.trim().length > 0;
  // Pedido explícito da Iasmin, 2026-09-18: na tela única (cartão da
  // empresa), "Documentações de abrangência empresarial" deixou de aparecer
  // como um bloco solto embaixo do cartão — agora só existe DENTRO do
  // próprio "balão" (cartão) da Grupoprima Logística, atrás deste toggle.
  // Na lista de bases (drilled) o bloco continua aparecendo embaixo das
  // filiais, sem mudança — só a tela única foi alterada aqui.
  // `openCorporateOnMount` (pedido explícito da Iasmin, 2026-09-23): só
  // quando a navegação até aqui veio do card "Grupoprima Logística" do
  // Dashboard (`goToCompaniesCorporate`) é que este toggle já nasce aberto
  // — qualquer outra entrada nesta tela (nav lateral, "Ver todas", busca)
  // continua nascendo fechado, como sempre (valor default `false`).
  // 2026-10-20 (pedido da Iasmin): a tela de Empresas agora abre JÁ com as
  // documentações de abrangência empresarial expandidas (visão completa);
  // a setinha no canto do cartão recolhe para o formato compacto.
  const [showCorporateBlock, setShowCorporateBlock] = useState(true);
  // Consome a semente uma única vez, no mount (mesmo mecanismo de
  // onSeedConsumed do chat) — sem isso, `companiesOpenCorporate` ficaria
  // "true" pra sempre no componente pai, e a PRÓXIMA vez que a usuária
  // entrasse em Empresas por qualquer outro caminho o bloco reabriria
  // sozinho, o que nunca foi pedido.
  useEffect(() => {
    if (openCorporateOnMount) onCorporateAutoOpenConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // "Documentações de abrangência empresarial" (item 3 do pedido de
  // 2026-09-14): painel separado — NÃO é uma nova empresa/Base, só uma área
  // para organizar documentos cuja abrangência é "Empresa — Grupoprima
  // Logística" (válidos para todas as Bases, nunca duplicados por Base).
  const [expandedEmpresaCat, setExpandedEmpresaCat] = useState("contratos_sociais");
  const corporateDocRows = computeCorporateDocs(data.companies);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filters, setFilters] = useState({ uf: "", status: "", categoria: "" });
  const [compareIds, setCompareIds] = useState([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const ufs = [...new Set(data.companies.map((c) => c.uf))].sort();
  const activeFilterCount = Object.values(filters).filter(Boolean).length;
  function toggleCompare(id) {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return prev; // limite de 4 para a tabela caber na tela
      return [...prev, id];
    });
  }
  const compareCompanies = data.companies.filter((c) =>
    compareIds.includes(c.id),
  );
  const filtered = data.companies.filter((c) => {
    const s = search.toLowerCase();
    if (
      s &&
      ![c.razaoSocial, c.nomeFantasia, c.cnpj, c.municipio, c.uf, c.id]
        .filter(Boolean)
        .some((f) => f.toLowerCase().includes(s))
    )
      return false;
    if (filters.uf && c.uf !== filters.uf) return false;
    if (filters.status && c.status !== filters.status) return false;
    if (
      filters.categoria &&
      !c.documentos.some((d) => d.categoria === filters.categoria)
    )
      return false;
    return true;
  });
  function clearFilters() {
    setFilters({ uf: "", status: "", categoria: "" });
  }
  const chips = [];
  if (filters.uf) chips.push({ key: "uf", label: `UF: ${filters.uf}` });
  if (filters.status)
    chips.push({ key: "status", label: `Status: ${filters.status}` });
  if (filters.categoria)
    chips.push({
      key: "categoria",
      label: `Categoria: ${CATEGORIES.find((c) => c.key === filters.categoria)?.label}`,
    }); // NÍVEL 1 — cartão único da empresa (item 10 da nova arquitetura): o
  // portal nunca apresenta cada estabelecimento como se fosse uma empresa
  // independente. Só ao clicar em "Ver estabelecimentos" (ou ao buscar algo) é que a
  // lista real de estabelecimentos aparece.
  const corporateSectionElement =
      /*#__PURE__*/ React.createElement(
        "section",
        { className: "section-block", style: { marginTop: 20 } },
        /*#__PURE__*/ React.createElement(
          "h3",
          null,
          "Documentações de abrangência empresarial",
        ),
        /*#__PURE__*/ React.createElement(
          "p",
          { className: "lede", style: { marginTop: -6, marginBottom: 14 } },
          "Categorias de documentos que possuem validade para todas as Bases da Grupoprima Logística — não representam uma nova Base, só uma forma de organizar documentos de abrangência empresarial (sem duplicá-los em cada Base).",
        ),
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "category-list" },
          EMPRESA_CATEGORIES.map((cat) => {
            const rows = corporateDocRows.filter(
              (r) => r.doc.categoria === cat.key,
            );
            const isOpen = expandedEmpresaCat === cat.key;
            const Icon = cat.icon;
            const isSeguros = cat.key === "seguros";
            const seguraisGeral = isSeguros
              ? rows.filter((r) => (r.doc.subcategoria || "geral") === "geral")
              : [];
            const segurosClientes = isSeguros
              ? rows.filter((r) => r.doc.subcategoria === "clientes_especificos")
              : [];
            const isContabilidade = cat.key === "contabilidade";
            // Ver PLANOS_PROCEDIMENTOS_SUBGRUPOS: agrupamento só de exibição
            // ("Manuais Comerciais" separado do resto), pelo tipo/título.
            const isPlanos =
              cat.key === "planos_procedimentos_manuais" && rows.length > 0;
            const planosGrupos = isPlanos
              ? PLANOS_PROCEDIMENTOS_SUBGRUPOS.map((g) => ({
                  ...g,
                  rows: rows.filter((r) => g.pertence(r.doc)),
                }))
              : [];
            // Ver CONTABILIDADE_SUBGRUPOS: agrupamento só de exibição, pelo
            // `tipo` de cada documento — "resto" cobre qualquer tipo que não
            // esteja nomeado em nenhum dos 3 grupos (hoje nenhum; mantido só
            // pra nunca esconder um documento silenciosamente).
            const contabilidadeGrupos = isContabilidade
              ? CONTABILIDADE_SUBGRUPOS.map((g) => ({
                  ...g,
                  rows: rows.filter((r) => tipoNoGrupoContabil(g, r.doc.tipo)),
                }))
              : [];
            const contabilidadeResto = isContabilidade
              ? rows.filter(
                  (r) =>
                    !CONTABILIDADE_SUBGRUPOS.some((g) =>
                      tipoNoGrupoContabil(g, r.doc.tipo),
                    ),
                )
              : [];
            function renderDocRows(docRows, opts = {}) {
              let families = groupDocumentsByFamily(docRows.map((r) => r.doc));
              if (opts.ordenarPorAno) {
                // Contabilidade (pedido explícito da Iasmin, 2026-09-18):
                // cada ano de Balanço/DRE/Faturamento é a sua PRÓPRIA
                // família (SEM_SUBSTITUICAO_TIPOS), então groupDocumentsByFamily
                // sozinho não as ordena entre si — aqui sim, sempre do ano
                // mais recente pro mais antigo; sem ano reconhecível, fica
                // no fim (nunca embaralha os que têm ano certo).
                families = [...families].sort((a, b) => {
                  const anoA = anoDeDocumentoContabil(a.versions[0]);
                  const anoB = anoDeDocumentoContabil(b.versions[0]);
                  if (anoA !== null && anoB !== null && anoA !== anoB)
                    return anoB - anoA;
                  if (anoA !== null && anoB === null) return -1;
                  if (anoA === null && anoB !== null) return 1;
                  return 0;
                });
              }
              return families.map(
                (family) => {
                  const rowsFamily = family.versions.map(
                    (v) =>
                      docRows.find((r) => r.doc.id === v.id) || docRows[0],
                  );
                  return family.versions.length > 1
                    ? /*#__PURE__*/ React.createElement(DocFamilyHistory, {
                        key: family.key,
                        company: rowsFamily[0]?.company || null,
                        companies: data.companies,
                        family: family,
                        onNotify: onNotify,
                        onView: onView,
                        isAdmin: isAdmin,
                      })
                    : /*#__PURE__*/ React.createElement(
                        "div",
                        {
                          key: family.versions[0].id,
                          className: "doc-row",
                        },
                        /*#__PURE__*/ React.createElement(
                          "div",
                          { className: "doc-row-main" },
                          /*#__PURE__*/ React.createElement(FileText, {
                            size: 15,
                          }),
                          /*#__PURE__*/ React.createElement(
                            "div",
                            null,
                            /*#__PURE__*/ React.createElement(
                              "div",
                              { className: "doc-row-title" },
                              /*#__PURE__*/ React.createElement(
                                DocTituloEditable,
                                {
                                  doc: family.versions[0],
                                  onNotify: onNotify,
                                  isAdmin: isAdmin,
                                },
                              ),
                              " ",
                              /*#__PURE__*/ React.createElement(
                                "span",
                                { className: "doc-row-version" },
                                family.versions[0].versao,
                              ),
                              " ",
                              /*#__PURE__*/ React.createElement(DocScopeBadge, {
                                doc: family.versions[0],
                              }),
                            ),
                            /*#__PURE__*/ React.createElement(
                              "div",
                              { className: "doc-row-sub" },
                              formatDocDescricao(family.versions[0]),
                            ),
                          ),
                        ),
                        /*#__PURE__*/ React.createElement(DocRowActions, {
                          company: rowsFamily[0]?.company || null,
                          companies: data.companies,
                          doc: family.versions[0],
                          onNotify: onNotify,
                          onView: onView,
                          isAdmin: isAdmin,
                          podeAtualizar: true,
                        }),
                      );
                },
              );
            }
            return /*#__PURE__*/ React.createElement(
              "div",
              {
                key: cat.key,
                className:
                  "category-item" + (rows.length ? "" : " category-empty"),
              },
              /*#__PURE__*/ React.createElement(
                "button",
                {
                  className: "category-item-head",
                  onClick: () => setExpandedEmpresaCat(isOpen ? null : cat.key),
                },
                /*#__PURE__*/ React.createElement(
                  "span",
                  { className: "category-item-left" },
                  /*#__PURE__*/ React.createElement(Icon, { size: 16 }),
                  /*#__PURE__*/ React.createElement("span", null, cat.label),
                ),
                /*#__PURE__*/ React.createElement(
                  "span",
                  { className: "category-item-right" },
                  /*#__PURE__*/ React.createElement(
                    "span",
                    { className: "category-count" },
                    groupDocumentsByFamily(rows.map((r) => r.doc)).length,
                  ),
                  isOpen
                    ? /*#__PURE__*/ React.createElement(ChevronDown, {
                        size: 15,
                      })
                    : /*#__PURE__*/ React.createElement(ChevronRight, {
                        size: 15,
                      }),
                ),
              ),
              isOpen &&
                /*#__PURE__*/ React.createElement(
                  "div",
                  { className: "category-item-body" },
                  rows.length === 0 &&
                    /*#__PURE__*/ React.createElement(
                      "p",
                      { className: "empty-note" },
                      "Nenhum documento nesta categoria ainda.",
                    ),
                  !isSeguros &&
                    !isContabilidade &&
                    !isPlanos &&
                    renderDocRows(rows),
                  isPlanos &&
                    planosGrupos.flatMap((g) => [
                      /*#__PURE__*/ React.createElement(
                        "h4",
                        {
                          key: `h-${g.key}`,
                          className: "category-subgroup-title",
                        },
                        g.label,
                      ),
                      g.rows.length === 0
                        ? /*#__PURE__*/ React.createElement(
                            "p",
                            { key: `e-${g.key}`, className: "empty-note" },
                            "Nenhum documento nesta subcategoria ainda.",
                          )
                        : /*#__PURE__*/ React.createElement(
                            "div",
                            { key: `b-${g.key}` },
                            renderDocRows(g.rows),
                          ),
                    ]),
                  isSeguros && [
                    /*#__PURE__*/ React.createElement(
                      "h4",
                      { key: "h-geral", className: "category-subgroup-title" },
                      "Seguros gerais",
                    ),
                    seguraisGeral.length === 0
                      ? /*#__PURE__*/ React.createElement(
                          "p",
                          { key: "e-geral", className: "empty-note" },
                          "Nenhum documento nesta subcategoria ainda.",
                        )
                      : renderDocRows(seguraisGeral),
                    /*#__PURE__*/ React.createElement(
                      "h4",
                      {
                        key: "h-clientes",
                        className: "category-subgroup-title",
                      },
                      "Seguros direcionados a clientes específicos",
                    ),
                    segurosClientes.length === 0
                      ? /*#__PURE__*/ React.createElement(
                          "p",
                          { key: "e-clientes", className: "empty-note" },
                          "Nenhum documento nesta subcategoria ainda.",
                        )
                      : renderDocRows(segurosClientes),
                  ],
                  isContabilidade && [
                    ...contabilidadeGrupos.flatMap((g) => [
                      /*#__PURE__*/ React.createElement(
                        "h4",
                        {
                          key: `h-${g.key}`,
                          className: "category-subgroup-title",
                        },
                        g.label,
                      ),
                      g.rows.length === 0
                        ? /*#__PURE__*/ React.createElement(
                            "p",
                            { key: `e-${g.key}`, className: "empty-note" },
                            "Nenhum documento nesta subcategoria ainda.",
                          )
                        : renderDocRows(g.rows, { ordenarPorAno: true }),
                    ]),
                    contabilidadeResto.length > 0 &&
                      /*#__PURE__*/ React.createElement(
                        "h4",
                        {
                          key: "h-resto",
                          className: "category-subgroup-title",
                        },
                        "Outros documentos contábeis",
                      ),
                    contabilidadeResto.length > 0 &&
                      renderDocRows(contabilidadeResto, { ordenarPorAno: true }),
                  ],
                ),
            );
          }),
        ),
      );

  if (!showEstabelecimentos) {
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
            "Painel",
          ),
          /*#__PURE__*/ React.createElement("h1", null, "Empresas"),
          /*#__PURE__*/ React.createElement(
            "p",
            { className: "lede" },
            "O Grupoprima Logística possui uma única empresa registrada, organizada em bases.",
          ),
        ),
      ),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "empresa-card-unica" },
        /*#__PURE__*/ React.createElement(
          "button",
          {
            type: "button",
            className: "empresa-card-unica-collapse",
            "aria-expanded": showCorporateBlock,
            "aria-label": showCorporateBlock
              ? "Recolher documentações de abrangência empresarial"
              : "Expandir documentações de abrangência empresarial",
            title: showCorporateBlock ? "Recolher" : "Expandir",
            onClick: () => setShowCorporateBlock((v) => !v),
          },
          /*#__PURE__*/ React.createElement(ChevronDown, {
            size: 16,
            style: {
              transform: showCorporateBlock ? "rotate(180deg)" : "none",
              transition: "transform 0.2s",
            },
          }),
        ),
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "empresa-card-unica-head" },
          /*#__PURE__*/ React.createElement(Building2, { size: 22 }),
          /*#__PURE__*/ React.createElement(
            "div",
            null,
            /*#__PURE__*/ React.createElement(
              "h2",
              null,
              "GRUPOPRIMA LOGÍSTICA",
            ),
            /*#__PURE__*/ React.createElement(
              "p",
              null,
              data.companies[0]?.razaoSocial || "GPRIMA LOGISTICA LTDA",
            ),
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "empresa-card-unica-stats" },
          /*#__PURE__*/ React.createElement(
            "div",
            null,
            /*#__PURE__*/ React.createElement("strong", null, "1"),
            /*#__PURE__*/ React.createElement("span", null, "empresa"),
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            null,
            /*#__PURE__*/ React.createElement(
              "strong",
              null,
              data.totalEmpresas,
            ),
            /*#__PURE__*/ React.createElement("span", null, "base(s)"),
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            null,
            /*#__PURE__*/ React.createElement(
              "strong",
              null,
              data.totalDocumentos,
            ),
            /*#__PURE__*/ React.createElement("span", null, "documento(s)"),
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "empresa-card-unica-actions" },
          /*#__PURE__*/ React.createElement(
            "button",
            {
              className: "chat-toggle empresa-card-unica-btn",
              onClick: () => setDrilled(true),
            },
            "Ver bases ",
            /*#__PURE__*/ React.createElement(ChevronRight, { size: 14 }),
          ),
          /*#__PURE__*/ React.createElement(
            "button",
            {
              type: "button",
              className: "empresa-card-unica-corp-toggle",
              "aria-expanded": showCorporateBlock,
              onClick: () => setShowCorporateBlock((v) => !v),
            },
            /*#__PURE__*/ React.createElement(FolderArchive, { size: 14 }),
            " Documentações de abrangência empresarial",
            showCorporateBlock
              ? /*#__PURE__*/ React.createElement(ChevronDown, { size: 14 })
              : /*#__PURE__*/ React.createElement(ChevronRight, { size: 14 }),
          ),
        ),
        showCorporateBlock && corporateSectionElement,
      ),
    );
  }
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "view" },
    /*#__PURE__*/ React.createElement(
      "button",
      {
        className: "back-btn",
        onClick: () => {
          setDrilled(false);
          setSearch("");
        },
      },
      /*#__PURE__*/ React.createElement(ArrowLeft, { size: 15 }),
      " Grupoprima Logística",
    ),
    /*#__PURE__*/ React.createElement(
      "header",
      { className: "view-header" },
      /*#__PURE__*/ React.createElement(
        "div",
        null,
        /*#__PURE__*/ React.createElement(
          "p",
          { className: "eyebrow" },
          "Painel",
        ),
        /*#__PURE__*/ React.createElement("h1", null, "Bases"),
        /*#__PURE__*/ React.createElement(
          "p",
          { className: "lede" },
          "Todas as bases do Grupoprima Logística identificadas no sistema documental.",
        ),
      ),
      /*#__PURE__*/ React.createElement(
        "button",
        {
          className: "filters-btn mobile-only",
          onClick: () => setFiltersOpen(true),
        },
        /*#__PURE__*/ React.createElement(SlidersHorizontal, { size: 14 }),
        " Filtros (",
        activeFilterCount,
        ")",
      ),
    ),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "filters-bar desktop-only" },
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "filters-bar-head" },
        /*#__PURE__*/ React.createElement(SlidersHorizontal, { size: 15 }),
        " Filtros",
        activeFilterCount > 0 ? ` (${activeFilterCount} ativos)` : "",
      ),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "filters-bar-fields" },
        /*#__PURE__*/ React.createElement(FilterFields, {
          filters: filters,
          setFilters: setFilters,
          ufs: ufs,
        }),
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
    chips.length > 0 &&
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "active-filters-row" },
        chips.map((chip) =>
          /*#__PURE__*/ React.createElement(
            "span",
            { key: chip.key, className: "active-filter-chip" },
            chip.label,
            /*#__PURE__*/ React.createElement(
              "button",
              {
                onClick: () => setFilters((f) => ({ ...f, [chip.key]: "" })),
                "aria-label": `Remover filtro ${chip.label}`,
              },
              /*#__PURE__*/ React.createElement(X, { size: 11 }),
            ),
          ),
        ),
      ),
    // compare-bar (2026-10-01, paridade mobile/desktop: antes era
    // "desktop-only" — a comparação de bases ficava totalmente
    // indisponível em telas <1024px, já que o checkbox de seleção também
    // só existia na linha da tabela desktop). Agora aparece em qualquer
    // largura; os checkboxes equivalentes foram adicionados aos cards
    // mobile logo abaixo (mesmo estado `compareIds`/`toggleCompare`).
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "compare-bar" },
      /*#__PURE__*/ React.createElement(
        "span",
        { className: "compare-bar-hint" },
        compareIds.length === 0
          ? "Selecione 2 a 4 bases para comparar."
          : `${compareIds.length} selecionada(s)`,
      ),
      /*#__PURE__*/ React.createElement(
        "button",
        {
          className: "compare-toggle-btn",
          disabled: compareIds.length < 2,
          onClick: () => setCompareOpen(true),
        },
        /*#__PURE__*/ React.createElement(GitCompare, { size: 14 }),
        " Comparar",
      ),
      compareIds.length > 0 &&
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "filters-clear-btn filters-clear-inline",
            onClick: () => setCompareIds([]),
          },
          "Limpar seleção",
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
            /*#__PURE__*/ React.createElement("th", { style: { width: 32 } }),
            /*#__PURE__*/ React.createElement("th", null, "Base"),
            /*#__PURE__*/ React.createElement("th", null, "CNPJ"),
            /*#__PURE__*/ React.createElement("th", null, "Município/UF"),
            /*#__PURE__*/ React.createElement(
              "th",
              { style: { textAlign: "right" } },
              "Documentos",
            ),
            /*#__PURE__*/ React.createElement("th", null),
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "tbody",
          null,
          filtered.map((c) =>
            /*#__PURE__*/ React.createElement(
              "tr",
              { key: c.id, onClick: () => onOpenCompany(c.id) },
              /*#__PURE__*/ React.createElement(
                "td",
                { onClick: (e) => e.stopPropagation() },
                /*#__PURE__*/ React.createElement("input", {
                  type: "checkbox",
                  checked: compareIds.includes(c.id),
                  onChange: () => toggleCompare(c.id),
                  disabled:
                    !compareIds.includes(c.id) && compareIds.length >= 4,
                  "aria-label": `Selecionar ${c.razaoSocial} para comparação`,
                }),
              ),
              /*#__PURE__*/ React.createElement(
                "td",
                null,
                /*#__PURE__*/ React.createElement(
                  "div",
                  { className: "cell-company" },
                  /*#__PURE__*/ React.createElement(
                    "span",
                    { className: "cell-company-name" },
                    c.tipo === "Matriz"
                      ? "Matriz — " + c.municipio
                      : `Filial ${c.id}`,
                  ),
                  /*#__PURE__*/ React.createElement(
                    "span",
                    { className: "cell-company-sub" },
                    c.nomeFantasia || "Nome fantasia não identificado",
                  ),
                ),
              ),
              /*#__PURE__*/ React.createElement(
                "td",
                { className: "mono" },
                c.cnpj,
              ),
              /*#__PURE__*/ React.createElement(
                "td",
                null,
                c.municipio,
                "/",
                c.uf,
              ),
              /*#__PURE__*/ React.createElement(
                "td",
                { style: { textAlign: "right" } },
                c.totalDocs,
              ),
              /*#__PURE__*/ React.createElement(
                "td",
                { className: "company-table-actions" },
                /*#__PURE__*/ React.createElement(
                  "button",
                  {
                    className: "mini-download-btn",
                    onClick: (e) => {
                      e.stopPropagation();
                      onOpenDocuments(c.id);
                    },
                  },
                  /*#__PURE__*/ React.createElement(FileSearch, { size: 13 }),
                  " Documentos",
                ),
                /*#__PURE__*/ React.createElement(ChevronRight, {
                  size: 16,
                  color: "var(--carvao)",
                }),
              ),
            ),
          ),
        ),
      ),
      filtered.length === 0 &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "empty-state" },
          'Nenhuma base encontrada para "',
          search,
          '".',
        ),
    ),
    compareOpen &&
      /*#__PURE__*/ React.createElement(CompareCompaniesModal, {
        companies: compareCompanies,
        onClose: () => setCompareOpen(false),
      }),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "company-cards mobile-only" },
      filtered.map((c) =>
        /*#__PURE__*/ React.createElement(
          "div",
          {
            key: c.id,
            className: "company-card-mobile",
            role: "button",
            tabIndex: 0,
            onClick: () => onOpenCompany(c.id),
            onKeyDown: (e) => e.key === "Enter" && onOpenCompany(c.id),
          },
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "company-card-mobile-top" },
            /*#__PURE__*/ React.createElement(
              "span",
              { className: "company-mini-tag" },
              c.tipo === "Matriz" ? "MATRIZ" : `FILIAL ${c.id}`,
            ),
            /*#__PURE__*/ React.createElement(BaseDocBadges, { company: c, compact: true }),
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "company-mini-city" },
            /*#__PURE__*/ React.createElement(MapPin, { size: 13 }),
            " ",
            c.municipio,
            "/",
            c.uf,
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "company-card-mobile-row" },
            /*#__PURE__*/ React.createElement("span", null, "CNPJ"),
            /*#__PURE__*/ React.createElement(
              "span",
              { className: "mono" },
              c.cnpj,
            ),
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "company-card-mobile-row" },
            /*#__PURE__*/ React.createElement("span", null, "Documentos"),
            /*#__PURE__*/ React.createElement("span", null, c.totalDocs),
          ),
          // Checkbox "Comparar" (2026-10-01, paridade mobile/desktop —
          // equivalente ao checkbox da 1ª coluna da tabela desktop; sem
          // ele não havia nenhuma forma de selecionar bases pra comparação
          // no celular/tablet).
          /*#__PURE__*/ React.createElement(
            "label",
            {
              className: "company-card-mobile-row",
              style: { cursor: "pointer" },
              onClick: (e) => e.stopPropagation(),
            },
            /*#__PURE__*/ React.createElement(
              "span",
              { style: { display: "flex", alignItems: "center", gap: 7 } },
              /*#__PURE__*/ React.createElement("input", {
                type: "checkbox",
                checked: compareIds.includes(c.id),
                onChange: () => toggleCompare(c.id),
                disabled: !compareIds.includes(c.id) && compareIds.length >= 4,
                "aria-label": `Selecionar ${c.razaoSocial} para comparação`,
              }),
              "Comparar",
            ),
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "company-card-mobile-ctas" },
            /*#__PURE__*/ React.createElement(
              "button",
              {
                className:
                  "company-card-mobile-cta company-card-mobile-cta-secondary",
                onClick: (e) => {
                  e.stopPropagation();
                  onOpenDocuments(c.id);
                },
              },
              /*#__PURE__*/ React.createElement(FileSearch, { size: 14 }),
              " Documentos",
            ),
            /*#__PURE__*/ React.createElement(
              "button",
              {
                className: "company-card-mobile-cta",
                onClick: () => onOpenCompany(c.id),
              },
              "Ver base ",
              /*#__PURE__*/ React.createElement(ChevronRight, { size: 14 }),
            ),
          ),
        ),
      ),
      filtered.length === 0 &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "empty-state" },
          "Nenhuma base encontrada.",
        ),
    ),
    corporateSectionElement,
    /*#__PURE__*/ React.createElement(FiltersModal, {
      open: filtersOpen,
      onClose: () => setFiltersOpen(false),
      ufs: ufs,
      filters: filters,
      setFilters: setFilters,
      onClear: clearFilters,
    }),
  );
}
