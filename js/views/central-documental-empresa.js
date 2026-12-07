/* js/views/central-documental-empresa.js — Central documental da empresa. */
/* =========================================================================
   CENTRAL DOCUMENTAL DA EMPRESA
   ========================================================================= */ function DocRowActions({
  company,
  companies,
  doc,
  onNotify,
  onView,
  isAdmin,
  podeAtualizar = false,
  onAtualizado,
}) {
  const [busy, setBusy] = useState(null); // 'download' | 'view' | 'delete' | null
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [editing, setEditing] = useState(false);
  const [atualizando, setAtualizando] = useState(false);
  const mostrarAtualizar =
    isAdmin && podeAtualizar && documentoAdmiteAtualizacao(doc) && !docFoiSubstituido(doc);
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
  async function handleConfirmDelete() {
    setBusy("delete");
    await excluirDocumentoConfirmado(doc, company, { onNotify });
    setBusy(null);
    setConfirmingDelete(false);
  }
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "doc-row-actions" },
    /*#__PURE__*/ React.createElement(StatusPill, { statusKey: doc.status }),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "doc-row-btns" },
      /*#__PURE__*/ React.createElement(
        "button",
        {
          className: "mini-download-btn",
          onClick: handleView,
          disabled: busy !== null,
          title: "Visualizar documento",
        },
        busy === "view"
          ? /*#__PURE__*/ React.createElement(Loader2, {
              size: 13,
              className: "spin",
            })
          : /*#__PURE__*/ React.createElement(Eye, { size: 13 }),
        " Ver",
      ),
      /*#__PURE__*/ React.createElement(
        "button",
        {
          className: "mini-download-btn",
          onClick: handleDownload,
          disabled: busy !== null,
          title: "Baixar documento original",
        },
        busy === "download"
          ? /*#__PURE__*/ React.createElement(Loader2, {
              size: 13,
              className: "spin",
            })
          : /*#__PURE__*/ React.createElement(Download, { size: 13 }),
        " Baixar",
      ),
      isAdmin &&
        !confirmingDelete &&
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "mini-download-btn",
            onClick: () => setEditing(true),
            disabled: busy !== null,
            title: "Editar metadados do documento (Administrador)",
          },
          /*#__PURE__*/ React.createElement(Pencil, { size: 13 }),
          " Editar",
        ),
      mostrarAtualizar &&
        !confirmingDelete &&
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "mini-download-btn",
            onClick: () => setAtualizando(true),
            disabled: busy !== null,
            title: "Enviar uma nova versão deste documento (Administrador)",
            "data-testid": "btn-atualizar-documento",
          },
          /*#__PURE__*/ React.createElement(RefreshCw, { size: 13 }),
          " Atualizar",
        ),
      isAdmin &&
        !confirmingDelete &&
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "mini-download-btn doc-row-delete-btn",
            onClick: () => setConfirmingDelete(true),
            disabled: busy !== null,
            title: "Excluir documento do portal (Administrador)",
          },
          /*#__PURE__*/ React.createElement(XCircle, { size: 13 }),
          " Excluir",
        ),
    ),
    isAdmin &&
      confirmingDelete &&
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "doc-row-delete-confirm" },
        /*#__PURE__*/ React.createElement(
          "span",
          null,
          `Excluir "${doc.titulo || doc.tipo}" do portal? Isso remove o registro definitivamente (diferente de arquivar ou de criar uma nova versão) e não pode ser desfeito. O arquivo original no Google Drive não é afetado.`,
        ),
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "doc-row-delete-confirm-actions" },
          /*#__PURE__*/ React.createElement(
            "button",
            {
              className: "doc-row-delete-confirm-btn",
              disabled: busy === "delete",
              onClick: handleConfirmDelete,
            },
            busy === "delete"
              ? /*#__PURE__*/ React.createElement(Loader2, {
                  size: 12,
                  className: "spin",
                })
              : null,
            "Confirmar exclusão",
          ),
          /*#__PURE__*/ React.createElement(
            "button",
            {
              className: "filters-clear-btn filters-clear-inline",
              disabled: busy === "delete",
              onClick: () => setConfirmingDelete(false),
            },
            "Cancelar",
          ),
        ),
      ),
    mostrarAtualizar &&
      atualizando &&
      /*#__PURE__*/ React.createElement(AtualizarDocumentoModal, {
        doc: doc,
        company: company,
        companies: companies || (company ? [company] : []),
        onClose: () => setAtualizando(false),
        onNotify: onNotify,
        onDone: onAtualizado,
      }),
    isAdmin &&
      editing &&
      /*#__PURE__*/ React.createElement(DocumentEditModal, {
        doc: doc,
        companies: companies || (company ? [company] : []),
        onClose: () => setEditing(false),
        onNotify: onNotify,
      }),
  );
}
