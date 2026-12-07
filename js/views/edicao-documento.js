/* js/views/edicao-documento.js — Modal de edição de documento. */
/** DocumentEditModal: edição de metadados de um documento JÁ indexado, pelo
 *  Administrador (item 1 do pedido de 2026-09-14) — sem excluir o arquivo
 *  nem repetir a sincronização. Campos editáveis: título, categoria,
 *  subcategoria (só quando categoria = Seguros), tipo documental,
 *  abrangência, Base vinculada (só quando abrangência = Base específica),
 *  descrição e validade. Salva via `editarDocumentoConfirmado`, que
 *  preserva o arquivo original, o histórico de versões e registra a
 *  auditoria. Só é aberto a partir de um botão restrito a
 *  `perfil==="admin"` (DocRowActions) — o perfil Consulta nunca chega
 *  aqui. */
function DocumentEditModal({ doc, companies, onClose, onNotify, onSaved }) {
  const [titulo, setTitulo] = useState(docTituloExibido(doc) || "");
  const [categoria, setCategoria] = useState(doc.categoria || null);
  const [subcategoria, setSubcategoria] = useState(doc.subcategoria || "geral");
  const [tipo, setTipo] = useState(doc.tipo || "");
  const [abrangencia, setAbrangencia] = useState(
    doc.abrangencia || (doc.companyId ? "estabelecimento_especifico" : null),
  );
  const [companyId, setCompanyId] = useState(doc.companyId || "");
  const [descricao, setDescricao] = useState(doc.descricao || "");
  const [validade, setValidade] = useState(doc.validade || "");
  const [saving, setSaving] = useState(false);
  const localizacaoOk =
    (abrangencia === "estabelecimento_especifico" && !!companyId) ||
    abrangencia === "empresa";
  const podeSalvar = !!(titulo.trim() && categoria && localizacaoOk) && !saving;
  async function handleSalvar() {
    setSaving(true);
    try {
      const ok = await editarDocumentoConfirmado(
        doc,
        {
          titulo: titulo.trim(),
          categoria,
          subcategoria: categoria === "seguros" ? subcategoria || "geral" : null,
          tipo: tipo.trim() || null,
          abrangencia,
          companyId:
            abrangencia === "estabelecimento_especifico"
              ? companyId || null
              : null,
          descricao: descricao.trim() || null,
          validade: validade.trim() || null,
        },
        { onNotify },
      );
      if (ok) {
        onSaved?.();
        onClose();
      }
    } finally {
      setSaving(false);
    }
  }
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "docs-modal-overlay", onClick: onClose },
    /*#__PURE__*/ React.createElement(
      "div",
      {
        className: "docs-modal classify-modal",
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
            "Editar documento",
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "docs-modal-sub" },
            doc.arquivo?.nomeOriginal || doc.titulo,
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
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "docs-modal-body classify-modal-body" },
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "classify-suggestion-grid" },
          /*#__PURE__*/ React.createElement(
            "label",
            null,
            /*#__PURE__*/ React.createElement("span", null, "Título"),
            /*#__PURE__*/ React.createElement("input", {
              type: "text",
              value: titulo,
              onChange: (e) => setTitulo(e.target.value),
            }),
          ),
          /*#__PURE__*/ React.createElement(
            "label",
            null,
            /*#__PURE__*/ React.createElement("span", null, "Categoria"),
            /*#__PURE__*/ React.createElement(
              "select",
              {
                value: categoria || "",
                onChange: (e) => {
                  const nova = e.target.value || null;
                  setCategoria(nova);
                  if (nova !== "seguros") setSubcategoria("geral");
                },
              },
              /*#__PURE__*/ React.createElement(
                "option",
                { value: "" },
                "Selecione...",
              ),
              categoriasParaAbrangencia(abrangencia).map((c) =>
                /*#__PURE__*/ React.createElement(
                  "option",
                  { key: c.key, value: c.key },
                  c.label,
                ),
              ),
            ),
          ),
          categoria === "seguros" &&
            /*#__PURE__*/ React.createElement(
              "label",
              null,
              /*#__PURE__*/ React.createElement("span", null, "Subcategoria"),
              /*#__PURE__*/ React.createElement(
                "select",
                {
                  value: subcategoria || "geral",
                  onChange: (e) => setSubcategoria(e.target.value || "geral"),
                },
                SEGUROS_SUBCATEGORIAS.map((s) =>
                  /*#__PURE__*/ React.createElement(
                    "option",
                    { key: s.key, value: s.key },
                    s.label,
                  ),
                ),
              ),
            ),
          /*#__PURE__*/ React.createElement(
            "label",
            null,
            /*#__PURE__*/ React.createElement("span", null, "Tipo documental"),
            /*#__PURE__*/ React.createElement("input", {
              type: "text",
              value: tipo,
              onChange: (e) => setTipo(e.target.value),
              placeholder: "Ex.: Alteração Contratual",
            }),
          ),
          /*#__PURE__*/ React.createElement(
            "label",
            null,
            /*#__PURE__*/ React.createElement("span", null, "Abrangência"),
            /*#__PURE__*/ React.createElement(
              "select",
              {
                value: abrangencia || "",
                onChange: (e) => {
                  const nova = e.target.value || null;
                  setAbrangencia(nova);
                  if (
                    categoria &&
                    !categoriasParaAbrangencia(nova).some(
                      (c) => c.key === categoria,
                    )
                  ) {
                    setCategoria(null);
                    setSubcategoria("geral");
                  }
                },
              },
              /*#__PURE__*/ React.createElement(
                "option",
                { value: "" },
                "Selecione...",
              ),
              ABRANGENCIAS.map((a) =>
                /*#__PURE__*/ React.createElement(
                  "option",
                  { key: a.key, value: a.key },
                  a.label,
                ),
              ),
            ),
          ),
          abrangencia === "estabelecimento_especifico" &&
            /*#__PURE__*/ React.createElement(
              "label",
              null,
              /*#__PURE__*/ React.createElement("span", null, "Base"),
              /*#__PURE__*/ React.createElement(
                "select",
                {
                  value: companyId || "",
                  onChange: (e) => setCompanyId(e.target.value || null),
                },
                /*#__PURE__*/ React.createElement(
                  "option",
                  { value: "" },
                  "Selecione...",
                ),
                (companies || []).map((c) =>
                  /*#__PURE__*/ React.createElement(
                    "option",
                    { key: c.id, value: c.id },
                    c.tipo === "Matriz" ? "Matriz" : `Filial ${c.id}`,
                    " — ",
                    c.municipio,
                    "/",
                    c.uf,
                  ),
                ),
              ),
            ),
          /*#__PURE__*/ React.createElement(
            "label",
            null,
            /*#__PURE__*/ React.createElement("span", null, "Validade"),
            /*#__PURE__*/ React.createElement("input", {
              type: "text",
              value: validade,
              onChange: (e) => setValidade(e.target.value),
              placeholder: "DD/MM/AAAA",
            }),
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "label",
          { style: { display: "block", marginTop: 10 } },
          /*#__PURE__*/ React.createElement("span", null, "Descrição"),
          /*#__PURE__*/ React.createElement("textarea", {
            value: descricao,
            onChange: (e) => setDescricao(e.target.value),
            rows: 3,
            placeholder: "Observações adicionais sobre este documento (opcional).",
          }),
        ),
        !(titulo.trim() && categoria && localizacaoOk) &&
          /*#__PURE__*/ React.createElement(
            "p",
            { className: "classify-warning" },
            /*#__PURE__*/ React.createElement(AlertTriangle, { size: 13 }),
            ' É preciso indicar título, categoria E abrangência (com a Base correspondente quando aplicável) antes de salvar.',
          ),
      ),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "doc-card-actions", style: { padding: "0 20px 18px" } },
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "doc-view-btn",
            disabled: !podeSalvar,
            onClick: handleSalvar,
          },
          saving
            ? /*#__PURE__*/ React.createElement(Loader2, {
                size: 13,
                className: "spin",
              })
            : /*#__PURE__*/ React.createElement(CheckCircle2, { size: 13 }),
          " Salvar alterações",
        ),
        /*#__PURE__*/ React.createElement(
          "button",
          { className: "filters-clear-btn filters-clear-inline", onClick: onClose },
          "Cancelar",
        ),
      ),
    ),
  );
}
