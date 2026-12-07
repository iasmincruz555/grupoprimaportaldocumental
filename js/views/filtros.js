/* js/views/filtros.js — Campos e modal de filtros. */
function FilterFields({ filters, setFilters, ufs }) {
  return /*#__PURE__*/ React.createElement(
    React.Fragment,
    null,
    /*#__PURE__*/ React.createElement(
      "label",
      { className: "filter-field" },
      /*#__PURE__*/ React.createElement("span", null, "UF"),
      /*#__PURE__*/ React.createElement(
        "select",
        {
          value: filters.uf,
          onChange: (e) => setFilters((f) => ({ ...f, uf: e.target.value })),
        },
        /*#__PURE__*/ React.createElement("option", { value: "" }, "Todas"),
        ufs.map((u) =>
          /*#__PURE__*/ React.createElement("option", { key: u, value: u }, u),
        ),
      ),
    ),
    /*#__PURE__*/ React.createElement(
      "label",
      { className: "filter-field" },
      /*#__PURE__*/ React.createElement("span", null, "Status"),
      /*#__PURE__*/ React.createElement(
        "select",
        {
          value: filters.status,
          onChange: (e) =>
            setFilters((f) => ({ ...f, status: e.target.value })),
        },
        /*#__PURE__*/ React.createElement("option", { value: "" }, "Todos"),
        /*#__PURE__*/ React.createElement(
          "option",
          { value: "Atualizado" },
          "Atualizado",
        ),
        /*#__PURE__*/ React.createElement(
          "option",
          { value: "Vencido" },
          "Vencido",
        ),
        /*#__PURE__*/ React.createElement(
          "option",
          { value: "Próximo do vencimento" },
          "Próximo do vencimento",
        ),
        /*#__PURE__*/ React.createElement(
          "option",
          { value: "Necessita conferência" },
          "Necessita conferência",
        ),
      ),
    ),
    /*#__PURE__*/ React.createElement(
      "label",
      { className: "filter-field" },
      /*#__PURE__*/ React.createElement(
        "span",
        null,
        "Categoria com documento",
      ),
      /*#__PURE__*/ React.createElement(
        "select",
        {
          value: filters.categoria,
          onChange: (e) =>
            setFilters((f) => ({ ...f, categoria: e.target.value })),
        },
        /*#__PURE__*/ React.createElement("option", { value: "" }, "Qualquer"),
        CATEGORIES.map((c) =>
          /*#__PURE__*/ React.createElement(
            "option",
            { key: c.key, value: c.key },
            c.label,
          ),
        ),
      ),
    ),
  );
}
function FiltersModal({ open, onClose, ufs, filters, setFilters, onClear }) {
  if (!open) return null;
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "filters-modal-overlay", onClick: onClose },
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "filters-modal", onClick: (e) => e.stopPropagation() },
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "filters-modal-head" },
        /*#__PURE__*/ React.createElement("span", null, "Filtros"),
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "icon-btn-dark",
            onClick: onClose,
            "aria-label": "Fechar filtros",
          },
          /*#__PURE__*/ React.createElement(X, { size: 16 }),
        ),
      ),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "filters-modal-body" },
        /*#__PURE__*/ React.createElement(FilterFields, {
          filters: filters,
          setFilters: setFilters,
          ufs: ufs,
        }),
      ),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "filters-modal-actions" },
        /*#__PURE__*/ React.createElement(
          "button",
          { className: "filters-clear-btn", onClick: onClear },
          "Limpar filtros",
        ),
        /*#__PURE__*/ React.createElement(
          "button",
          { className: "filters-apply-btn", onClick: onClose },
          "Aplicar filtros",
        ),
      ),
    ),
  );
}
/** CompareCompaniesModal: comparação lado a lado de 2 a 4 empresas
 *  selecionadas — situação, UF, quantidade de documentos, status e
 *  categorias com/sem documento cadastrado. */ function CompareCompaniesModal({
  companies,
  onClose,
}) {
  if (!companies || companies.length === 0) return null;
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "docs-modal-overlay", onClick: onClose },
    /*#__PURE__*/ React.createElement(
      "div",
      {
        className: "docs-modal compare-modal",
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
            /*#__PURE__*/ React.createElement(GitCompare, { size: 16 }),
            " Comparar bases",
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "docs-modal-sub" },
            companies.length,
            " base(s) selecionada(s)",
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "icon-btn-dark",
            onClick: onClose,
            "aria-label": "Fechar comparação",
          },
          /*#__PURE__*/ React.createElement(X, { size: 18 }),
        ),
      ),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "docs-modal-body compare-body" },
        /*#__PURE__*/ React.createElement(
          "table",
          { className: "compare-table" },
          /*#__PURE__*/ React.createElement(
            "thead",
            null,
            /*#__PURE__*/ React.createElement(
              "tr",
              null,
              /*#__PURE__*/ React.createElement("th", null, "Campo"),
              companies.map((c) =>
                /*#__PURE__*/ React.createElement(
                  "th",
                  { key: c.id },
                  c.tipo === "Matriz" ? "Matriz" : `Filial ${c.id}`,
                ),
              ),
            ),
          ),
          /*#__PURE__*/ React.createElement(
            "tbody",
            null,
            /*#__PURE__*/ React.createElement(
              "tr",
              null,
              /*#__PURE__*/ React.createElement("td", null, "Razão social"),
              companies.map((c) =>
                /*#__PURE__*/ React.createElement(
                  "td",
                  { key: c.id },
                  c.razaoSocial,
                ),
              ),
            ),
            /*#__PURE__*/ React.createElement(
              "tr",
              null,
              /*#__PURE__*/ React.createElement("td", null, "CNPJ"),
              companies.map((c) =>
                /*#__PURE__*/ React.createElement(
                  "td",
                  { key: c.id, className: "mono" },
                  c.cnpj,
                ),
              ),
            ),
            /*#__PURE__*/ React.createElement(
              "tr",
              null,
              /*#__PURE__*/ React.createElement("td", null, "Município/UF"),
              companies.map((c) =>
                /*#__PURE__*/ React.createElement(
                  "td",
                  { key: c.id },
                  c.municipio,
                  "/",
                  c.uf,
                ),
              ),
            ),
            /*#__PURE__*/ React.createElement(
              "tr",
              null,
              /*#__PURE__*/ React.createElement("td", null, "Situação (RFB)"),
              companies.map((c) =>
                /*#__PURE__*/ React.createElement(
                  "td",
                  { key: c.id },
                  c.situacao,
                ),
              ),
            ),
            /*#__PURE__*/ React.createElement(
              "tr",
              null,
              /*#__PURE__*/ React.createElement("td", null, "Abertura"),
              companies.map((c) =>
                /*#__PURE__*/ React.createElement(
                  "td",
                  { key: c.id },
                  c.abertura,
                ),
              ),
            ),
            /*#__PURE__*/ React.createElement(
              "tr",
              null,
              /*#__PURE__*/ React.createElement(
                "td",
                null,
                "Status documental",
              ),
              companies.map((c) =>
                /*#__PURE__*/ React.createElement(
                  "td",
                  { key: c.id },
                  /*#__PURE__*/ React.createElement(BaseDocBadges, { company: c }),
                ),
              ),
            ),
            /*#__PURE__*/ React.createElement(
              "tr",
              null,
              /*#__PURE__*/ React.createElement(
                "td",
                null,
                "Total de documentos",
              ),
              companies.map((c) =>
                /*#__PURE__*/ React.createElement(
                  "td",
                  { key: c.id },
                  c.totalDocs,
                ),
              ),
            ),
            CATEGORIES.map((cat) =>
              /*#__PURE__*/ React.createElement(
                "tr",
                { key: cat.key },
                /*#__PURE__*/ React.createElement("td", null, cat.label),
                companies.map((c) => {
                  const has = c.documentos.some((d) => d.categoria === cat.key);
                  return /*#__PURE__*/ React.createElement(
                    "td",
                    { key: c.id },
                    has
                      ? /*#__PURE__*/ React.createElement(CheckCircle2, {
                          size: 15,
                          color: "var(--verde)",
                        })
                      : /*#__PURE__*/ React.createElement(
                          "span",
                          { style: { color: "var(--carvao)", opacity: 0.5 } },
                          "—",
                        ),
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
