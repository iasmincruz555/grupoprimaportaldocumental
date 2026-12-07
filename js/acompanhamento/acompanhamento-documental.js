/* js/acompanhamento/acompanhamento-documental.js — Acompanhamento Documental (Kanban de validade). */
/* =========================================================================
   ACOMPANHAMENTO DOCUMENTAL — painel Kanban de validade dos documentos.
   Cada documento ATUAL (só a versão mais recente de cada família; documento
   corporativo conta uma vez só, nunca uma por base) aparece em UMA única
   coluna. Regra de prioridade: vencido > necessita de conferência (data não
   confirmada ou alerta de conferência) > vence em até 7 dias > próximo do
   vencimento (8 a 30 dias) > atualizado (válido ou sem vencimento).
   Somente leitura sobre os dados existentes: nada é gravado aqui; ver/baixar/
   editar/excluir reaproveitam DocRowActions (mesmas permissões das outras telas).
   ========================================================================= */
const KanbanSquareIcon = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("rect", { x: "3", y: "3", width: "18", height: "18", rx: "2" }),
    /*#__PURE__*/ React.createElement("path", { d: "M8 7v7" }),
    /*#__PURE__*/ React.createElement("path", { d: "M12 7v4" }),
    /*#__PURE__*/ React.createElement("path", { d: "M16 7v9" }),
  );
const AD_COLUNAS = [
  { key: "atualizados", titulo: "Documentos atualizados", tom: "verde", icone: CheckCircle2 },
  { key: "proximos", titulo: "Próximos do vencimento", tom: "amarelo", icone: Clock },
  { key: "sete_dias", titulo: "Vencimento em até 7 dias", tom: "laranja", icone: Calendar },
  { key: "vencidos", titulo: "Documentos vencidos", tom: "vermelho", icone: AlertOctagon },
  { key: "conferencia", titulo: "Necessita de conferência", tom: "cinza", icone: HelpCircle },
];
const AD_PAGINA = 8;
const AD_CORPORATIVO = "__corporativo__";
function adEhCorporativo(d) {
  return d.abrangencia === "empresa" || d.abrangencia === "corporativa";
}
/** adDocumentosAtuais: lista única de documentos atuais, cada um com a base a que pertence. */
function adDocumentosAtuais(companies) {
  const grupos = new Map();
  const matriz = (companies || []).find((c) => c.tipo === "Matriz") || (companies || [])[0] || null;
  (companies || []).forEach((c) => {
    (c.documentos || []).forEach((d) => {
      const escopo = adEhCorporativo(d) ? AD_CORPORATIVO : d.companyId || c.id;
      const key = `${escopo}::${d.docFamily || d.id}`;
      if (!grupos.has(key)) grupos.set(key, { escopo, versoes: [], company: adEhCorporativo(d) ? matriz : c });
      const g = grupos.get(key);
      if (!g.versoes.some((v) => v.id === d.id)) g.versoes.push(d);
    });
  });
  return Array.from(grupos.values()).map((g) => ({
    doc: sortDocumentsByVersion(g.versoes)[0],
    escopo: g.escopo,
    company: g.company,
  }));
}
function adColunaDe(d) {
  if (d.status === "vencido") return "vencidos";
  if (d.status === "nao_identificado" || (d.flag && d.flag.severity === "warning")) return "conferencia";
  if (d.status === "proximo") {
    const dias = daysUntil(d.validade);
    return dias !== null && dias <= 7 ? "sete_dias" : "proximos";
  }
  return "atualizados";
}
function adTextoPrazo(d, coluna) {
  const dias = daysUntil(d.validade);
  const plural = (n) => (Math.abs(n) === 1 ? "dia" : "dias");
  if (coluna === "vencidos") return dias !== null ? `Vencido há ${Math.abs(dias)} ${plural(dias)}` : "Vencido";
  if (coluna === "sete_dias" || coluna === "proximos") {
    if (dias === 0) return "Vence hoje";
    return dias !== null ? `Vence em ${dias} ${plural(dias)}` : "Próximo do vencimento";
  }
  if (coluna === "conferencia") return "Aguardando conferência";
  return d.validade ? "Em dia" : "Não expira";
}
function adBaseLabel(item) {
  if (item.escopo === AD_CORPORATIVO) return "Empresa — Grupoprima Logística";
  const c = item.company;
  if (!c) return "Base não identificada";
  return `${companyLabelFor(c)} · ${c.municipio}/${c.uf}`;
}
function adCategoriaLabel(d) {
  const cat = CATEGORIES.find((c) => c.key === d.categoria);
  return cat ? cat.label : "Outros";
}
function AcompanhamentoDocumentalView({ companies, currentUser, onNotify, onView, onOpenInBase }) {
  const [filtroBase, setFiltroBase] = useState("");
  const [filtroCategoria, setFiltroCategoria] = useState("");
  const [visiveis, setVisiveis] = useState({}); // coluna -> quantos cartões aparecem
  const [selecionadoId, setSelecionadoId] = useState(null);
  const todos = useMemo(() => {
    return adDocumentosAtuais(companies).map((it) => ({ ...it, coluna: adColunaDe(it.doc) }));
  }, [companies]);
  const categoriasPresentes = useMemo(() => {
    const keys = new Set(todos.map((it) => it.doc.categoria));
    return CATEGORIES.filter((c) => keys.has(c.key));
  }, [todos]);
  const filtrados = todos.filter((it) => {
    if (filtroBase === AD_CORPORATIVO && it.escopo !== AD_CORPORATIVO) return false;
    if (filtroBase && filtroBase !== AD_CORPORATIVO && it.escopo !== filtroBase) return false;
    if (filtroCategoria && it.doc.categoria !== filtroCategoria) return false;
    return true;
  });
  const total = filtrados.length;
  const porColuna = {};
  AD_COLUNAS.forEach((c) => (porColuna[c.key] = []));
  filtrados.forEach((it) => porColuna[it.coluna].push(it));
  AD_COLUNAS.forEach((c) => {
    porColuna[c.key].sort((a, b) => {
      const da = daysUntil(a.doc.validade);
      const db = daysUntil(b.doc.validade);
      if (da === null && db === null) return docTituloExibido(a.doc).localeCompare(docTituloExibido(b.doc), "pt-BR");
      if (da === null) return 1;
      if (db === null) return -1;
      return da - db;
    });
  });
  const h = React.createElement;
  const selecionado = selecionadoId ? todos.find((it) => it.doc.id === selecionadoId) : null;
  const filtrando = !!(filtroBase || filtroCategoria);
  const isAdmin = can(currentUser, "editarDocumentos");

  function renderCartao(it, coluna) {
    const d = it.doc;
    const abrir = () => setSelecionadoId(d.id);
    return h(
      "button",
      { key: d.id, type: "button", className: "ad-card", onClick: abrir, "data-testid": "ad-card" },
      h(
        "div",
        { className: "ad-card-topo" },
        h(FileText, { size: 17, className: "ad-card-ico" }),
        h("div", { className: "ad-card-titulo", title: docTituloExibido(d) }, docTituloExibido(d)),
      ),
      h("div", { className: "ad-card-meta" }, `Base: ${adBaseLabel(it)}`, h("br"), `Categoria: ${adCategoriaLabel(d)}`),
      h(
        "div",
        { className: "ad-card-rodape" },
        h("span", { className: "ad-chip" }, adTextoPrazo(d, coluna)),
        h(
          "span",
          { className: "ad-data" },
          h(Calendar, { size: 12 }),
          d.validade ? d.validade : "Não expira",
        ),
      ),
    );
  }

  function renderColuna(col) {
    const itens = porColuna[col.key];
    const mostrar = visiveis[col.key] || AD_PAGINA;
    const pct = total > 0 ? Math.round((itens.length / total) * 100) : 0;
    const Ico = col.icone;
    return h(
      "section",
      { key: col.key, className: `ad-col ad-tom-${col.tom}`, "data-testid": `ad-col-${col.key}` },
      h(
        "div",
        { className: "ad-col-head" },
        h("span", { className: "ad-col-ico" }, h(Ico, { size: 19 })),
        h(
          "div",
          null,
          h("div", { className: "ad-col-titulo" }, col.titulo),
          h("div", { className: "ad-col-sub" }, `${itens.length} documento${itens.length === 1 ? "" : "s"} · ${pct}%`),
        ),
      ),
      h(
        "div",
        { className: "ad-col-body" },
        itens.length === 0
          ? h("div", { className: "ad-vazio" }, "Nenhum documento nesta situação.")
          : itens.slice(0, mostrar).map((it) => renderCartao(it, col.key)),
        itens.length > mostrar &&
          h(
            "button",
            {
              type: "button",
              className: "ad-mais",
              onClick: () => setVisiveis((v) => ({ ...v, [col.key]: mostrar + AD_PAGINA })),
            },
            `Ver mais (${itens.length - mostrar})`,
          ),
      ),
    );
  }

  function renderDetalhe() {
    if (!selecionado) return null;
    const d = selecionado.doc;
    const coluna = selecionado.coluna;
    const company = selecionado.company;
    const linhas = [
      ["Base", adBaseLabel(selecionado)],
      ["Categoria", adCategoriaLabel(d)],
      d.tipo ? ["Tipo", d.tipo] : null,
      ["Vencimento", d.validade || "Não expira"],
      ["Situação", adTextoPrazo(d, coluna)],
      d.emissao ? ["Emissão", d.emissao] : null,
      d.versao ? ["Versão", d.versao] : null,
      d.numero ? ["Número", d.numero] : null,
      d.orgao ? ["Órgão emissor", d.orgao] : null,
    ].filter(Boolean);
    return h(
      "div",
      { className: "docs-modal-overlay", onClick: () => setSelecionadoId(null) },
      h(
        "div",
        { className: `docs-modal homolog-form-modal ad-tom-${AD_COLUNAS.find((c) => c.key === coluna).tom}`, onClick: (e) => e.stopPropagation(), style: { maxWidth: 560 } },
        h(
          "div",
          { className: "docs-modal-head" },
          h(
            "div",
            null,
            h("div", { className: "docs-modal-title" }, docTituloExibido(d)),
            h("div", { className: "docs-modal-sub" }, `${adBaseLabel(selecionado)} · ${adCategoriaLabel(d)}`),
          ),
          h("button", { className: "icon-btn-dark", onClick: () => setSelecionadoId(null), "aria-label": "Fechar" }, h(X, { size: 18 })),
        ),
        h(
          "div",
          { className: "docs-modal-body" },
          h(
            "dl",
            { className: "ad-detalhe-grade" },
            linhas.map(([k, v]) => [h("dt", { key: `k-${k}` }, k), h("dd", { key: `v-${k}` }, v)]),
          ),
          h(
            "div",
            { className: "ad-detalhe-acoes" },
            h(DocRowActions, { company, companies, doc: d, onNotify, onView, isAdmin, podeAtualizar: true, onAtualizado: () => setSelecionadoId(null) }),
            onOpenInBase &&
              h(
                "button",
                {
                  type: "button",
                  className: "mini-download-btn",
                  onClick: () => {
                    setSelecionadoId(null);
                    onOpenInBase(company, d);
                  },
                  title: "Abrir este documento na página da base",
                },
                "Abrir na base",
              ),
          ),
        ),
      ),
    );
  }

  return h(
    "div",
    { className: "view view-wide ad-view" },
    h(
      "header",
      { className: "view-header view-header-compact" },
      h(
        "div",
        null,
        h("h1", null, "Acompanhamento Documental"),
        h("p", { className: "lede" }, "Veja a situação de validade de cada documento e mantenha tudo em dia."),
      ),
    ),
    h(
      "div",
      { className: "ad-toolbar" },
      h(
        "div",
        { className: "ad-total", "data-testid": "ad-total" },
        h(FileText, { size: 22 }),
        h(
          "div",
          null,
          h("div", { className: "ad-total-label" }, filtrando ? "Documentos acompanhados (filtrados)" : "Total de documentos acompanhados"),
          h("div", { className: "ad-total-num" }, total),
        ),
      ),
      h(
        "label",
        { className: "ad-select-wrap" },
        h(Building2, { size: 16 }),
        h(
          "select",
          { className: "ad-select", value: filtroBase, onChange: (e) => setFiltroBase(e.target.value), "aria-label": "Filtrar por base" },
          h("option", { value: "" }, "Todas as bases"),
          h("option", { value: AD_CORPORATIVO }, "Empresa (documentos corporativos)"),
          (companies || []).map((c) => h("option", { key: c.id, value: c.id }, `${companyLabelFor(c)} · ${c.municipio}/${c.uf}`)),
        ),
      ),
      h(
        "label",
        { className: "ad-select-wrap" },
        h(FolderOpen, { size: 16 }),
        h(
          "select",
          { className: "ad-select", value: filtroCategoria, onChange: (e) => setFiltroCategoria(e.target.value), "aria-label": "Filtrar por categoria" },
          h("option", { value: "" }, "Todas as categorias"),
          categoriasPresentes.map((c) => h("option", { key: c.key, value: c.key }, c.label)),
        ),
      ),
      filtrando &&
        h(
          "button",
          { type: "button", className: "ad-limpar", onClick: () => { setFiltroBase(""); setFiltroCategoria(""); setVisiveis({}); } },
          "Limpar filtros",
        ),
    ),
    h("div", { className: "ad-board" }, AD_COLUNAS.map(renderColuna)),
    renderDetalhe(),
  );
}

