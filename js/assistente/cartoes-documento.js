/* js/assistente/cartoes-documento.js — Cartões de documento, download individual e barra de ZIP do assistente. */
/* =========================================================================
   ASSISTENTE LOCAL — cartões de documento, download individual e ZIP
   ========================================================================= */ function DocResultCard({
  company,
  doc,
  onNotify,
  onView,
  isAdmin,
  onOpenDocument,
}) {
  const [busy, setBusy] = useState(null);
  const catLabel =
    CATEGORIES.find((c) => c.key === doc.categoria)?.label || doc.categoria;
  // onOpenDocument (pedido explícito da Iasmin, 2026-09-25: "ao clicar no
  // título de uma documentação que foi solicitada pelo assistente, você é
  // encaminhado a onde ela está dentro do portal") — só existe quando este
  // card está sendo exibido dentro do chat (ChatDrawer o passa); em
  // qualquer outro contexto que reaproveite DocResultCard no futuro sem
  // fornecer essa função, o título simplesmente continua não-clicável, como
  // sempre foi.
  const canLocate = typeof onOpenDocument === "function";
  function handleLocate(e) {
    e.stopPropagation();
    onOpenDocument(company, doc);
  }
  async function handleDownload() {
    setBusy("download");
    await downloadDocument(company, doc, { onNotify });
    setBusy(null);
  }
  async function handleView() {
    setBusy("view");
    await viewDocument(doc, { onNotify, company, onView });
    setBusy(null);
  }
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "doc-card" },
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "doc-card-head" },
      /*#__PURE__*/ React.createElement(FileText, { size: 16 }),
      /*#__PURE__*/ React.createElement(
        "span",
        {
          className: "doc-card-title" + (canLocate ? " doc-card-title-link" : ""),
          onClick: canLocate ? handleLocate : undefined,
          role: canLocate ? "button" : undefined,
          tabIndex: canLocate ? 0 : undefined,
          title: canLocate ? "Ver esta documentação no portal" : undefined,
          onKeyDown: canLocate
            ? (e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleLocate(e);
                }
              }
            : undefined,
        },
        /*#__PURE__*/ React.createElement(DocTituloEditable, {
          doc: doc,
          onNotify: onNotify,
          isAdmin: isAdmin,
        }),
      ),
      " ",
      /*#__PURE__*/ React.createElement(DocScopeBadge, { doc: doc }),
    ),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "doc-card-grid" },
      /*#__PURE__*/ React.createElement("span", null, "Empresa"),
      /*#__PURE__*/ React.createElement(
        "span",
        null,
        company.nomeFantasia || company.razaoSocial,
        " · ",
        company.municipio,
        "/",
        company.uf,
      ),
      /*#__PURE__*/ React.createElement("span", null, "Filial"),
      /*#__PURE__*/ React.createElement(
        "span",
        null,
        // 2026-09-22 (pedido explícito da Iasmin, caso real do SASSMAQ: "é
        // de abrangência geral, não é da matriz, ou da filial PE, é geral,
        // não vale apenas para uma filial") — antes mostrava sempre a
        // Base consultada (ex.: "Matriz"), mesmo quando o documento
        // encontrado é corporativo (abrangência empresa/corporativa) e só
        // apareceu ali por já vir mesclado em toda Base — dava a entender
        // que o documento pertence só àquela Base. Documentos corporativos
        // mostram "Empresa — Grupoprima Logística" (mesmo texto usado no
        // resto do portal via docScopeLabel), nunca a Base consultada.
        doc.abrangencia === "empresa" || doc.abrangencia === "corporativa"
          ? "Empresa — Grupoprima Logística"
          : company.tipo === "Matriz"
            ? "Matriz"
            : company.id,
      ),
      /*#__PURE__*/ React.createElement("span", null, "Categoria"),
      /*#__PURE__*/ React.createElement(
        "span",
        null,
        /*#__PURE__*/ React.createElement(
          "span",
          { className: "doc-badge" },
          catLabel,
        ),
      ),
      /*#__PURE__*/ React.createElement("span", null, "Tipo"),
      /*#__PURE__*/ React.createElement("span", null, doc.tipo),
      /*#__PURE__*/ React.createElement("span", null, "Formato"),
      /*#__PURE__*/ React.createElement("span", null, doc.formato),
      /*#__PURE__*/ React.createElement("span", null, "Emitido em"),
      /*#__PURE__*/ React.createElement("span", null, doc.emissao),
      /*#__PURE__*/ React.createElement("span", null, "Validade"),
      // Documento vencido (2026-10-07, pedido da Iasmin): selo vermelho
      // "Vencido" (mesmo estilo dos demais status) + a frase de sempre, com
      // a data e há quantos dias venceu.
      doc.status === "vencido"
        ? /*#__PURE__*/ React.createElement(
            "span",
            { className: "doc-validade-vencida" },
            /*#__PURE__*/ React.createElement(
              "span",
              { className: "status-badge status-vencido", "data-testid": "doc-selo-vencido" },
              "Vencido",
            ),
            " ",
            /*#__PURE__*/ React.createElement(
              "span",
              { className: "doc-validade-vencida-txt" },
              formatValidadeResumo(doc),
            ),
          )
        : /*#__PURE__*/ React.createElement("span", null, formatValidadeResumo(doc)),
      /*#__PURE__*/ React.createElement("span", null, "Versão"),
      /*#__PURE__*/ React.createElement("span", null, doc.versao),
      /*#__PURE__*/ React.createElement("span", null, "Tamanho"),
      /*#__PURE__*/ React.createElement(
        "span",
        null,
        doc.arquivo?.tamanho || doc.tamanho || "não informado",
      ),
    ),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "doc-card-actions" },
      /*#__PURE__*/ React.createElement(
        "button",
        {
          className: "doc-view-btn",
          onClick: handleView,
          disabled: busy !== null,
        },
        busy === "view"
          ? /*#__PURE__*/ React.createElement(Loader2, {
              size: 14,
              className: "spin",
            })
          : /*#__PURE__*/ React.createElement(Eye, { size: 14 }),
        " Visualizar",
      ),
      /*#__PURE__*/ React.createElement(
        "button",
        {
          className: "doc-download-btn",
          onClick: handleDownload,
          disabled: busy !== null,
        },
        busy === "download"
          ? /*#__PURE__*/ React.createElement(Loader2, {
              size: 14,
              className: "spin",
            })
          : /*#__PURE__*/ React.createElement(Download, { size: 14 }),
        " Baixar documento",
      ),
    ),
  );
}
function DocMiniRow({ company, doc, onNotify }) {
  const [busy, setBusy] = useState(false);
  async function handleDownload() {
    setBusy(true);
    await downloadDocument(company, doc, { onNotify });
    setBusy(false);
  }
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "doc-mini-card" },
    /*#__PURE__*/ React.createElement(FileText, { size: 13 }),
    /*#__PURE__*/ React.createElement("span", null, docTituloExibido(doc)),
    /*#__PURE__*/ React.createElement(
      "button",
      {
        onClick: handleDownload,
        disabled: busy,
        title: "Baixar documento original",
      },
      busy
        ? /*#__PURE__*/ React.createElement(Loader2, {
            size: 12,
            className: "spin",
          })
        : /*#__PURE__*/ React.createElement(Download, { size: 12 }),
    ),
  );
}
/** DocMultiCompanyRow: mesma ideia do DocMiniRow acima, mas pra quando o
 *  mesmo pedido de documento reconheceu VÁRIAS bases na pergunta ("CNPJ
 *  matriz e filiais", "contrato social da filial 0004 e da matriz" — pedido
 *  explícito da Iasmin, 2026-09-23: antes disso cada base virava um card
 *  cheio (DocResultCard) empilhado um atrás do outro, ficando muito longo).
 *  Linha compacta por padrão (base + título + selo de abrangência + baixar
 *  direto), com um botão "Ver mais" que troca a própria linha pelo card
 *  completo de sempre (DocResultCard, sem duplicar nenhuma lógica de
 *  visualizar/baixar/editar título) — "Ver menos" volta pra linha compacta. */
function DocMultiCompanyRow({ company, doc, onNotify, onView, isAdmin, onOpenDocument }) {
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const baseLabel = rotuloBaseComEstado(company);
  if (expanded) {
    return /*#__PURE__*/ React.createElement(
      "div",
      { className: "doc-multi-company-expanded" },
      /*#__PURE__*/ React.createElement(
        "button",
        {
          className: "doc-multi-company-collapse",
          onClick: () => setExpanded(false),
        },
        "▴ Ver menos — ",
        baseLabel,
      ),
      /*#__PURE__*/ React.createElement(DocResultCard, {
        company,
        doc,
        onNotify,
        onView,
        isAdmin,
        onOpenDocument,
      }),
    );
  }
  async function handleDownload() {
    setBusy(true);
    await downloadDocument(company, doc, { onNotify });
    setBusy(false);
  }
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "doc-mini-card" },
    /*#__PURE__*/ React.createElement(FileText, { size: 13 }),
    /*#__PURE__*/ React.createElement(
      "span",
      { className: "doc-multi-company-base" },
      baseLabel,
    ),
    /*#__PURE__*/ React.createElement("span", null, docTituloExibido(doc)),
    /*#__PURE__*/ React.createElement(DocScopeBadge, { doc }),
    /*#__PURE__*/ React.createElement(
      "button",
      {
        className: "doc-mini-expand-btn",
        onClick: () => setExpanded(true),
        title: "Ver detalhes completos deste documento",
      },
      "Ver mais",
    ),
    /*#__PURE__*/ React.createElement(
      "button",
      {
        onClick: handleDownload,
        disabled: busy,
        title: "Baixar documento original",
      },
      busy
        ? /*#__PURE__*/ React.createElement(Loader2, {
            size: 12,
            className: "spin",
          })
        : /*#__PURE__*/ React.createElement(Download, { size: 12 }),
    ),
  );
}
function ZipBar({ label, sub, state, onClick }) {
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "zip-bar" },
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "zip-bar-info" },
      /*#__PURE__*/ React.createElement(FolderArchive, { size: 18 }),
      /*#__PURE__*/ React.createElement(
        "div",
        null,
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "zip-bar-label" },
          label,
        ),
        sub &&
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "zip-bar-sub" },
            sub,
          ),
      ),
    ),
    /*#__PURE__*/ React.createElement(
      "button",
      {
        className:
          "zip-bar-btn" + (state === "done" ? " zip-bar-btn-done" : ""),
        onClick: onClick,
        disabled: state === "working",
      },
      state === "working" &&
        /*#__PURE__*/ React.createElement(Loader2, {
          size: 14,
          className: "spin",
        }),
      state === "idle" &&
        /*#__PURE__*/ React.createElement(
          React.Fragment,
          null,
          /*#__PURE__*/ React.createElement(Package, { size: 14 }),
          " Baixar ZIP",
        ),
      state === "working" && "Buscando arquivos...",
      state === "done" &&
        /*#__PURE__*/ React.createElement(
          React.Fragment,
          null,
          /*#__PURE__*/ React.createElement(CheckCircle2, { size: 14 }),
          " Baixar novamente",
        ),
      state === "error" &&
        /*#__PURE__*/ React.createElement(
          React.Fragment,
          null,
          /*#__PURE__*/ React.createElement(XCircle, { size: 14 }),
          " Tentar novamente",
        ),
    ),
  );
}
/** MergeBar: oferece a unificação em PDF (cópia gerada para o usuário —
 *  nunca altera os originais no Drive), somente quando o conjunto de
 *  documentos é 100% PDF (ver `allPdf`). Quando não é o caso, nenhum
 *  botão de unificação é exibido — o caminho passa a ser o ZIP. */ function MergeBar({
  label,
  state,
  onClick,
}) {
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "zip-bar" },
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "zip-bar-info" },
      /*#__PURE__*/ React.createElement(FileText, { size: 18 }),
      /*#__PURE__*/ React.createElement(
        "div",
        null,
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "zip-bar-label" },
          label,
        ),
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "zip-bar-sub" },
          "Cópia unificada — os arquivos originais no Google Drive não são alterados",
        ),
      ),
    ),
    /*#__PURE__*/ React.createElement(
      "button",
      {
        className:
          "zip-bar-btn" + (state === "done" ? " zip-bar-btn-done" : ""),
        onClick: onClick,
        disabled: state === "working",
      },
      state === "working" &&
        /*#__PURE__*/ React.createElement(Loader2, {
          size: 14,
          className: "spin",
        }),
      state === "idle" &&
        /*#__PURE__*/ React.createElement(
          React.Fragment,
          null,
          /*#__PURE__*/ React.createElement(FileText, { size: 14 }),
          " Baixar PDF único",
        ),
      state === "working" && "Unificando PDF...",
      state === "done" &&
        /*#__PURE__*/ React.createElement(
          React.Fragment,
          null,
          /*#__PURE__*/ React.createElement(CheckCircle2, { size: 14 }),
          " Baixar novamente",
        ),
      state === "error" &&
        /*#__PURE__*/ React.createElement(
          React.Fragment,
          null,
          /*#__PURE__*/ React.createElement(XCircle, { size: 14 }),
          " Tentar novamente",
        ),
    ),
  );
}
