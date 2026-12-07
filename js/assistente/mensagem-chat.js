/* js/assistente/mensagem-chat.js — Mensagem do chat do assistente. */
function ChatMessage({
  msg,
  onZipClick,
  onPdfMergeClick,
  onNotify,
  onOpenCompany,
  onOpenDocument,
  onView,
  isAdmin,
}) {
  if (msg.type === "text") {
    return /*#__PURE__*/ React.createElement(
      "div",
      {
        className:
          "chat-msg " +
          (msg.role === "user" ? "chat-msg-user" : "chat-msg-assistant"),
      },
      msg.text,
    );
  }
  if (msg.type === "doc-result") {
    return /*#__PURE__*/ React.createElement(
      "div",
      { className: "chat-msg chat-msg-assistant chat-msg-rich" },
      msg.text &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "chat-msg-lead" },
          msg.text,
        ),
      /*#__PURE__*/ React.createElement(DocResultCard, {
        company: msg.company,
        doc: msg.doc,
        onNotify: onNotify,
        onView: onView,
        isAdmin: isAdmin,
        onOpenDocument: onOpenDocument,
      }),
    );
  }
  if (msg.type === "doc-multi") {
    return /*#__PURE__*/ React.createElement(
      "div",
      { className: "chat-msg chat-msg-assistant chat-msg-rich" },
      msg.text &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "chat-msg-lead" },
          msg.text,
        ),
      /*#__PURE__*/ React.createElement(
        "ul",
        { className: "found-list" },
        msg.found.map((d) =>
          /*#__PURE__*/ React.createElement(
            "li",
            { key: d.id, className: "found-ok" },
            /*#__PURE__*/ React.createElement(CheckCircle2, { size: 13 }),
            " ",
            d.tipo,
            " ",
            /*#__PURE__*/ React.createElement(DocScopeBadge, { doc: d }),
          ),
        ),
        msg.notFound.map((label) =>
          /*#__PURE__*/ React.createElement(
            "li",
            { key: label, className: "found-missing" },
            /*#__PURE__*/ React.createElement(XCircle, { size: 13 }),
            " ",
            label,
            " — não localizada",
          ),
        ),
      ),
      msg.found.length > 0 &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "doc-mini-cards" },
          msg.found.map((d) =>
            /*#__PURE__*/ React.createElement(DocMiniRow, {
              key: d.id,
              company: msg.company,
              doc: d,
              onNotify: onNotify,
            }),
          ),
        ),
      msg.found.length > 1 &&
        /*#__PURE__*/ React.createElement(ZipBar, {
          label: `Baixar ${msg.found.length} documentos (.ZIP)`,
          sub:
            msg.notFound.length > 0
              ? `${msg.notFound.length} documento(s) não incluído(s) por não terem sido localizados`
              : null,
          state: msg.zipState || "idle",
          onClick: () => onZipClick(msg.id),
        }),
      allPdf(msg.found) &&
        /*#__PURE__*/ React.createElement(MergeBar, {
          label: `Baixar PDF único (${msg.found.length} documentos unidos)`,
          state: msg.pdfState || "idle",
          onClick: () => onPdfMergeClick(msg.id),
        }),
    );
  }
  if (msg.type === "doc-multi-empresas") {
    // Pedido de um documento pra VÁRIAS bases na mesma pergunta ("CNPJ
    // matriz e filiais", "contrato social da filial 0004 e da matriz" —
    // pedido explícito da Iasmin, 2026-09-23). Antes, cada base virava uma
    // mensagem própria com um DocResultCard inteiro empilhado (bem longo
    // pra 3+ bases); aqui é UMA mensagem só, com uma linha compacta por
    // item (DocMultiCompanyRow, com "Ver mais" pra expandir pro card
    // completo individualmente) e um único ZIP reunindo todas as bases.
    return /*#__PURE__*/ React.createElement(
      "div",
      { className: "chat-msg chat-msg-assistant chat-msg-rich" },
      msg.text &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "chat-msg-lead" },
          msg.text,
        ),
      msg.items.length > 0 &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "doc-mini-cards" },
          msg.items.map((it) =>
            /*#__PURE__*/ React.createElement(DocMultiCompanyRow, {
              key: `${it.company.id}-${it.doc.id}`,
              company: it.company,
              doc: it.doc,
              onNotify: onNotify,
              onView: onView,
              isAdmin: isAdmin,
              onOpenDocument: onOpenDocument,
            }),
          ),
        ),
      msg.notFoundItems.length > 0 &&
        /*#__PURE__*/ React.createElement(
          "ul",
          { className: "found-list" },
          msg.notFoundItems.map((nf, i) =>
            /*#__PURE__*/ React.createElement(
              "li",
              { key: `${nf.company.id}-${nf.label}-${i}`, className: "found-missing" },
              /*#__PURE__*/ React.createElement(XCircle, { size: 13 }),
              " ",
              nf.label,
              " — não localizado(a) para ",
              nf.company.tipo === "Matriz" ? "a Matriz" : `a ${rotuloBaseComEstado(nf.company)}`,
            ),
          ),
        ),
      msg.items.length > 1 &&
        /*#__PURE__*/ React.createElement(ZipBar, {
          label: `Baixar ${msg.items.length} documentos de ${new Set(msg.items.map((it) => it.company.id)).size} bases (.ZIP)`,
          sub:
            msg.notFoundItems.length > 0
              ? `${msg.notFoundItems.length} documento(s) não incluído(s) por não terem sido localizados`
              : null,
          state: msg.zipState || "idle",
          onClick: () => onZipClick(msg.id),
        }),
    );
  }
  if (msg.type === "category-summary") {
    return /*#__PURE__*/ React.createElement(
      "div",
      { className: "chat-msg chat-msg-assistant chat-msg-rich" },
      msg.text &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "chat-msg-lead" },
          msg.text,
        ),
      /*#__PURE__*/ React.createElement(
        "ul",
        { className: "found-list" },
        msg.groups.map((g) =>
          /*#__PURE__*/ React.createElement(
            "li",
            { key: g.key, className: "found-ok" },
            /*#__PURE__*/ React.createElement(FolderOpen, { size: 13 }),
            " ",
            g.label,
            " — ",
            g.count,
            " documento(s)",
          ),
        ),
      ),
      /*#__PURE__*/ React.createElement(ZipBar, {
        label: `Baixar documentação completa (.ZIP · ${msg.total} arquivos)`,
        state: msg.zipState || "idle",
        onClick: () => onZipClick(msg.id),
      }),
      allPdf(msg.docs) &&
        /*#__PURE__*/ React.createElement(MergeBar, {
          label: `Baixar PDF único (${msg.docs.length} documentos unidos)`,
          state: msg.pdfState || "idle",
          onClick: () => onPdfMergeClick(msg.id),
        }),
    );
  }
  if (msg.type === "analytic-list") {
    return /*#__PURE__*/ React.createElement(
      "div",
      { className: "chat-msg chat-msg-assistant chat-msg-rich" },
      msg.text &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "chat-msg-lead" },
          msg.text,
        ),
      msg.rows.length > 0 &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "analytic-rows" },
          msg.rows.map((r, idx) => [
            r.group && (idx === 0 || msg.rows[idx - 1].group !== r.group)
              ? /*#__PURE__*/ React.createElement(
                  "div",
                  { key: "g-" + idx + r.group, className: "analytic-group-title" },
                  r.group,
                )
              : null,
            /*#__PURE__*/ React.createElement(
              "div",
              { key: r.id, className: "analytic-row" },
              /*#__PURE__*/ React.createElement("span", {
                className: "analytic-dot analytic-dot-" + r.tone,
              }),
              /*#__PURE__*/ React.createElement(
                "div",
                { className: "analytic-row-body" },
                /*#__PURE__*/ React.createElement(
                  "div",
                  { className: "analytic-row-label" },
                  r.label,
                ),
                r.sub &&
                  /*#__PURE__*/ React.createElement(
                    "div",
                    { className: "analytic-row-sub" },
                    r.sub,
                  ),
              ),
              /*#__PURE__*/ React.createElement(
                "div",
                { className: "analytic-row-actions" },
                r.companyId &&
                  /*#__PURE__*/ React.createElement(
                    "button",
                    {
                      className: "mini-download-btn",
                      onClick: () => onOpenCompany(r.companyId),
                    },
                    "Ver base",
                  ),
                r.doc &&
                  r.company &&
                  /*#__PURE__*/ React.createElement(
                    React.Fragment,
                    null,
                    /*#__PURE__*/ React.createElement(
                      "button",
                      {
                        className: "mini-download-btn",
                        onClick: () =>
                          viewDocument(r.doc, {
                            onNotify,
                            company: r.company,
                            onView,
                          }),
                        title: "Visualizar documento",
                      },
                      /*#__PURE__*/ React.createElement(Eye, { size: 12 }),
                    ),
                    /*#__PURE__*/ React.createElement(
                      "button",
                      {
                        className: "mini-download-btn",
                        onClick: () =>
                          downloadDocument(r.company, r.doc, { onNotify }),
                        title: "Baixar documento original",
                      },
                      /*#__PURE__*/ React.createElement(Download, { size: 12 }),
                    ),
                  ),
              ),
            ),
          ],
          ),
        ),
    );
  }
  return null;
}
