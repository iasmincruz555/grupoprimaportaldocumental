/* js/analise-documental/componentes.js — Análise Documental: seletor de arquivos, modal e seções. */
function ClientAnalysisStatusBadge({ status }) {
  const meta = CLIENT_ANALYSIS_STATUS_META[status] || { label: status, className: "status-ok" };
  return /*#__PURE__*/ React.createElement(
    "span",
    { className: "status-badge " + meta.className },
    meta.label,
  );
}
/** ClientAnalysisFilePicker: mesmo padrão de seleção com drag-and-drop de
 *  HomologacaoAnexosPicker (upload real em paralelo via
 *  tryPersistUploadedFile — nenhuma lógica de upload duplicada), restrito
 *  aos formatos que o motor de extração de texto sabe ler (PDF/DOC/DOCX/
 *  XLS/XLSX — ver extractTextForResumoSolicitacao). */
function ClientAnalysisFilePicker({ anexos, setAnexos, onNotify }) {
  const inputRef = useRef(null);
  const totalBytes = anexos.reduce((s, a) => s + (a.tamanho || 0), 0);
  function handleFiles(fileList) {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;
    const aceitos = [];
    let totalProjetado = anexos.reduce((s, a) => s + (a.tamanho || 0), 0);
    let vagas = CLIENT_ANALYSIS_MAX_ANEXOS - anexos.length;
    for (const file of incoming) {
      if (vagas <= 0) {
        onNotify?.(`Máximo de ${CLIENT_ANALYSIS_MAX_ANEXOS} documentos por análise.`, "info");
        break;
      }
      const ext = (file.name || "").toLowerCase().split(".").pop();
      if (!CLIENT_ANALYSIS_ACCEPTED_EXT.includes(ext)) {
        onNotify?.(
          `"${file.name}" não é um formato aceito (PDF, DOC, DOCX, XLS ou XLSX).`,
          "info",
        );
        continue;
      }
      totalProjetado += file.size;
      if (totalProjetado > CLIENT_ANALYSIS_MAX_ANEXOS_BYTES) {
        onNotify?.(
          `O total de documentos não pode passar de ${formatBytes(CLIENT_ANALYSIS_MAX_ANEXOS_BYTES)}.`,
          "info",
        );
        break;
      }
      vagas--;
      aceitos.push(file);
    }
    if (aceitos.length === 0) return;
    const novosItens = aceitos.map((file) => ({
      id: `doc-cliente-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      nome: file.name,
      tamanho: file.size,
      tipo: file.type || "application/octet-stream",
      driveFileId: null,
      assetId: null,
      armazenamentoPendente: true,
      enviando: true,
      _localFile: file,
      _localUrl: URL.createObjectURL(file),
    }));
    setAnexos((prev) => [...prev, ...novosItens]);
    novosItens.forEach((item) => {
      tryPersistUploadedFile(item._localFile).then((res) => {
        setAnexos((prev) =>
          prev.map((a) =>
            a.id !== item.id
              ? a
              : {
                  ...a,
                  enviando: false,
                  driveFileId: res.ok ? res.driveFileId || null : null,
                  assetId: res.ok ? res.assetId || null : null,
                  armazenamentoPendente: !(res.ok && (res.driveFileId || res.assetId)),
                  assetIssue: res.ok ? null : res.reason,
                },
          ),
        );
      });
    });
  }
  function handleRemove(id) {
    setAnexos(
      anexos.filter((a) => {
        if (a.id === id && a._localUrl) URL.revokeObjectURL(a._localUrl);
        return a.id !== id;
      }),
    );
  }
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "homolog-field" },
    /*#__PURE__*/ React.createElement(
      "label",
      null,
      "Documentos do cliente ",
      /*#__PURE__*/ React.createElement(
        "span",
        { className: "homolog-field-hint" },
        "(até ",
        CLIENT_ANALYSIS_MAX_ANEXOS,
        " arquivos — PDF, DOC, DOCX, XLS ou XLSX, ",
        formatBytes(CLIENT_ANALYSIS_MAX_ANEXOS_BYTES),
        " no total)",
      ),
    ),
    /*#__PURE__*/ React.createElement(
      "div",
      {
        className: "homolog-dropzone",
        onDragOver: (e) => e.preventDefault(),
        onDrop: (e) => {
          e.preventDefault();
          handleFiles(e.dataTransfer.files);
        },
        onClick: () => inputRef.current?.click(),
        role: "button",
        tabIndex: 0,
      },
      /*#__PURE__*/ React.createElement(UploadCloud, { size: 20 }),
      /*#__PURE__*/ React.createElement(
        "span",
        null,
        "Arraste os documentos aqui ou clique para selecionar",
      ),
      /*#__PURE__*/ React.createElement("input", {
        ref: inputRef,
        type: "file",
        multiple: true,
        accept: ".pdf,.doc,.docx,.xls,.xlsx",
        hidden: true,
        onChange: (e) => {
          handleFiles(e.target.files);
          e.target.value = "";
        },
      }),
    ),
    anexos.length > 0 &&
      /*#__PURE__*/ React.createElement(
        "ul",
        { className: "homolog-anexos-list" },
        anexos.map((a) =>
          /*#__PURE__*/ React.createElement(
            "li",
            { key: a.id, className: "homolog-anexo-item" },
            /*#__PURE__*/ React.createElement(FileText, { size: 14 }),
            /*#__PURE__*/ React.createElement("span", { className: "homolog-anexo-nome" }, a.nome),
            /*#__PURE__*/ React.createElement(
              "span",
              { className: "homolog-anexo-tamanho" },
              formatBytes(a.tamanho),
            ),
            a.enviando &&
              /*#__PURE__*/ React.createElement(
                "span",
                { className: "homolog-anexo-tamanho", title: "Enviando para o repositório real..." },
                /*#__PURE__*/ React.createElement(Loader2, { size: 12 }),
                " enviando...",
              ),
            !a.enviando &&
              a.armazenamentoPendente &&
              /*#__PURE__*/ React.createElement(
                "span",
                {
                  className: "homolog-anexo-tamanho client-analysis-warn-amber",
                  title: assetIssueMessage(a.assetIssue),
                },
                /*#__PURE__*/ React.createElement(AlertTriangle, { size: 12 }),
                " não salvo",
              ),
            /*#__PURE__*/ React.createElement(
              "button",
              {
                type: "button",
                className: "icon-btn-dark",
                onClick: () => handleRemove(a.id),
                "aria-label": `Remover ${a.nome}`,
              },
              /*#__PURE__*/ React.createElement(X, { size: 14 }),
            ),
          ),
        ),
      ),
    anexos.length > 0 &&
      /*#__PURE__*/ React.createElement(
        "p",
        { className: "homolog-anexos-total" },
        anexos.length,
        " arquivo(s) · ",
        formatBytes(totalBytes),
        " no total",
      ),
  );
}
/** NovaAnaliseClausulasModal: formulário de solicitação — mesmo molde de
 *  NovaHomologacaoModal (mesmas classes CSS: docs-modal-*, homolog-field,
 *  homolog-form-actions). Solicitante preenchido automaticamente a partir
 *  de quem está logada, nunca um campo manual. */
function NovaAnaliseClausulasModal({ onClose, onCreate, currentUser }) {
  const [cliente, setCliente] = useState("");
  const [anexos, setAnexos] = useState([]);
  const [modo, setModo] = useState("padrao");
  // compilarAnexos: só tem efeito com mais de 1 anexo (pedido da Iasmin,
  // 2026-09-29) — por padrão (false) cada documento anexado vira sua
  // PRÓPRIA análise/PDF individual; só quando marcado é que todos os
  // anexos são enviados juntos e compilados num resumo único (o
  // comportamento único que existia até aqui). Com 1 anexo só, esse campo
  // não faz diferença nenhuma — a opção nem aparece no formulário.
  const [compilarAnexos, setCompilarAnexos] = useState(false);
  const [erro, setErro] = useState(null);
  function handleSubmit(e) {
    e.preventDefault();
    if (!cliente.trim()) {
      setErro("Informe o nome do cliente.");
      return;
    }
    if (anexos.length === 0) {
      setErro("Envie ao menos um documento do cliente.");
      return;
    }
    if (anexos.some((a) => a.enviando)) {
      setErro(
        "Aguarde o envio dos documentos terminar antes de enviar para análise (evita iniciar a análise antes do arquivo real ser confirmado).",
      );
      return;
    }
    setErro(null);
    onCreate({ cliente: cliente.trim(), anexos, modo, compilarAnexos });
  }
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "docs-modal-overlay", onClick: onClose },
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "docs-modal homolog-form-modal", onClick: (e) => e.stopPropagation() },
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "docs-modal-head" },
        /*#__PURE__*/ React.createElement(
          "div",
          null,
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "docs-modal-title" },
            /*#__PURE__*/ React.createElement(Sparkles, { size: 16 }),
            " Nova análise documental de cliente",
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "docs-modal-sub" },
            "Solicitante: ",
            currentUser?.nome,
            " · ",
            new Date().toLocaleDateString("pt-BR"),
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "button",
          { className: "icon-btn-dark", onClick: onClose, "aria-label": "Fechar" },
          /*#__PURE__*/ React.createElement(X, { size: 18 }),
        ),
      ),
      /*#__PURE__*/ React.createElement(
        "form",
        { className: "docs-modal-body", onSubmit: handleSubmit },
        erro &&
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "login-error" },
            /*#__PURE__*/ React.createElement(AlertTriangle, { size: 14 }),
            " ",
            erro,
          ),
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "homolog-field" },
          /*#__PURE__*/ React.createElement("label", null, "Cliente"),
          /*#__PURE__*/ React.createElement("input", {
            type: "text",
            value: cliente,
            onChange: (e) => setCliente(e.target.value),
            placeholder: "Razão social ou nome fantasia do cliente",
            autoFocus: true,
          }),
        ),
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "homolog-field" },
          /*#__PURE__*/ React.createElement("label", null, "Tipo de análise"),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "homolog-radio-group client-analysis-mode-group" },
            Object.keys(MODO_ANALISE_CLAUSULAS_META).map((m) =>
              /*#__PURE__*/ React.createElement(
                "label",
                {
                  key: m,
                  className: "homolog-radio client-analysis-mode-radio" + (modo === m ? " active" : ""),
                },
                /*#__PURE__*/ React.createElement("input", {
                  type: "radio",
                  name: "modoAnaliseClausulas",
                  checked: modo === m,
                  onChange: () => setModo(m),
                }),
                /*#__PURE__*/ React.createElement(
                  "div",
                  null,
                  /*#__PURE__*/ React.createElement(
                    "div",
                    { className: "client-analysis-mode-radio-label" },
                    MODO_ANALISE_CLAUSULAS_META[m].label,
                  ),
                  /*#__PURE__*/ React.createElement(
                    "div",
                    { className: "client-analysis-mode-radio-desc" },
                    MODO_ANALISE_CLAUSULAS_META[m].descricao,
                  ),
                ),
              ),
            ),
          ),
        ),
        /*#__PURE__*/ React.createElement(ClientAnalysisFilePicker, {
          anexos: anexos,
          setAnexos: setAnexos,
          onNotify: (msg) => setErro(msg),
        }),
        anexos.length > 1 &&
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "homolog-field" },
            /*#__PURE__*/ React.createElement("label", null, "Vários documentos anexados"),
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "homolog-radio-group client-analysis-mode-group" },
              /*#__PURE__*/ React.createElement(
                "label",
                { className: "homolog-radio client-analysis-mode-radio" + (!compilarAnexos ? " active" : "") },
                /*#__PURE__*/ React.createElement("input", {
                  type: "radio",
                  name: "compilarAnexosAnaliseClausulas",
                  checked: !compilarAnexos,
                  onChange: () => setCompilarAnexos(false),
                }),
                /*#__PURE__*/ React.createElement(
                  "div",
                  null,
                  /*#__PURE__*/ React.createElement(
                    "div",
                    { className: "client-analysis-mode-radio-label" },
                    "Analisar cada documento separadamente",
                  ),
                  /*#__PURE__*/ React.createElement(
                    "div",
                    { className: "client-analysis-mode-radio-desc" },
                    `Cada um dos ${anexos.length} documentos vira sua própria análise, com resultado e PDF individuais.`,
                  ),
                ),
              ),
              /*#__PURE__*/ React.createElement(
                "label",
                { className: "homolog-radio client-analysis-mode-radio" + (compilarAnexos ? " active" : "") },
                /*#__PURE__*/ React.createElement("input", {
                  type: "radio",
                  name: "compilarAnexosAnaliseClausulas",
                  checked: compilarAnexos,
                  onChange: () => setCompilarAnexos(true),
                }),
                /*#__PURE__*/ React.createElement(
                  "div",
                  null,
                  /*#__PURE__*/ React.createElement(
                    "div",
                    { className: "client-analysis-mode-radio-label" },
                    "Compilar tudo em um resumo único",
                  ),
                  /*#__PURE__*/ React.createElement(
                    "div",
                    { className: "client-analysis-mode-radio-desc" },
                    `Os ${anexos.length} documentos são analisados juntos, gerando um único resultado e um único PDF de resumo.`,
                  ),
                ),
              ),
            ),
          ),
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "homolog-form-actions" },
          /*#__PURE__*/ React.createElement(
            "button",
            { type: "button", className: "filters-clear-btn", onClick: onClose, style: { flex: "none" } },
            "Cancelar",
          ),
          /*#__PURE__*/ React.createElement(
            "button",
            {
              type: "submit",
              className: "doc-download-btn",
              disabled: anexos.some((a) => a.enviando),
            },
            anexos.some((a) => a.enviando)
              ? "Enviando documentos..."
              : "Enviar documentação para análise",
          ),
        ),
      ),
    ),
  );
}
function ClientAnalysisTextSection({ titulo, texto }) {
  if (!texto) return null;
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "client-analysis-section" },
    /*#__PURE__*/ React.createElement("h3", null, titulo),
    /*#__PURE__*/ React.createElement("p", null, texto),
  );
}
function ClientAnalysisListSection({ titulo, itens }) {
  if (!itens || itens.length === 0) return null;
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "client-analysis-section" },
    /*#__PURE__*/ React.createElement("h3", null, titulo),
    /*#__PURE__*/ React.createElement(
      "ul",
      { className: "client-analysis-list" },
      itens.map((t, i) => /*#__PURE__*/ React.createElement("li", { key: i }, t)),
    ),
  );
}
function clientAnalysisPointTagClass(classificacao) {
  const n = normalize(classificacao || "");
  if (n === "critico") return "client-analysis-point-tag-critico";
  if (n === "atencao") return "client-analysis-point-tag-atencao";
  return "client-analysis-point-tag-informativo";
}
function ClientAnalysisPointsSection({ pontos }) {
  if (!pontos || pontos.length === 0) return null;
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "client-analysis-section" },
    /*#__PURE__*/ React.createElement("h3", null, "Pontos de atenção"),
    pontos.map((pt, i) =>
      /*#__PURE__*/ React.createElement(
        "div",
        { key: i, className: "client-analysis-point" },
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "client-analysis-point-head" },
          /*#__PURE__*/ React.createElement(
            "span",
            { className: "client-analysis-point-tag " + clientAnalysisPointTagClass(pt.classificacao) },
            pt.classificacao || "—",
          ),
          /*#__PURE__*/ React.createElement("strong", null, pt.titulo || ""),
          typeof pt.confianca === "number" &&
            /*#__PURE__*/ React.createElement(
              "span",
              { className: "client-analysis-point-conf" },
              "confiança: ",
              Math.round(pt.confianca * 100),
              "%",
            ),
          pt.referencia &&
            /*#__PURE__*/ React.createElement(
              "span",
              { className: "client-analysis-point-conf" },
              "· ref.: ",
              pt.referencia,
            ),
        ),
        /*#__PURE__*/ React.createElement("p", { style: { margin: 0, fontSize: 12.5 } }, pt.descricao || ""),
      ),
    ),
  );
}
/** ClientAnalysisChecklistSecoesSection: renderização em tela do modo
 *  "checklist" (compliance/requisitos) — cada seção vem dos próprios
 *  tópicos do documento (nunca os nomes fixos do modo padrão), cada item
 *  mostra uma tag colorida (Obrigatório=vermelho/Condicional=laranja/
 *  Recomendado=verde, mesma tríade usada no PDF via
 *  MODO_ANALISE_CLAUSULAS_CLASSIFICACAO_TAG_CLASS) seguida da descrição e,
 *  quando existir, da referência no próprio documento. */
function ClientAnalysisChecklistSecoesSection({ secoes }) {
  if (!secoes || secoes.length === 0) return null;
  return /*#__PURE__*/ React.createElement(
    React.Fragment,
    null,
    secoes.map((secao, si) =>
      /*#__PURE__*/ React.createElement(
        "div",
        { key: si, className: "client-analysis-section" },
        /*#__PURE__*/ React.createElement("h3", null, secao.titulo || "Seção sem título"),
        secao.contexto &&
          /*#__PURE__*/ React.createElement("p", { style: { margin: "0 0 8px", color: "var(--carvao)", fontSize: 12.5 } }, secao.contexto),
        (!secao.itens || secao.itens.length === 0)
          ? /*#__PURE__*/ React.createElement("p", null, "Nenhum item identificado nesta seção.")
          : secao.itens.map((it, ii) =>
              /*#__PURE__*/ React.createElement(
                "div",
                { key: ii, className: "client-analysis-point" },
                /*#__PURE__*/ React.createElement(
                  "div",
                  { className: "client-analysis-point-head" },
                  /*#__PURE__*/ React.createElement(
                    "span",
                    {
                      className:
                        "client-analysis-point-tag " +
                        (MODO_ANALISE_CLAUSULAS_CLASSIFICACAO_TAG_CLASS[it.classificacao] ||
                          "client-analysis-point-tag-atencao"),
                    },
                    it.classificacao || "—",
                  ),
                  it.referencia &&
                    /*#__PURE__*/ React.createElement(
                      "span",
                      { className: "client-analysis-point-conf" },
                      "· ref.: ",
                      it.referencia,
                    ),
                ),
                /*#__PURE__*/ React.createElement("p", { style: { margin: 0, fontSize: 12.5 } }, it.descricao || ""),
              ),
            ),
      ),
    ),
  );
}
/** ClientAnalysisDocumentosSection: lista dos documentos ORIGINAIS enviados
 *  pelo cliente — "Ver"/"Baixar" reaproveitam viewHomologAnexo/
 *  downloadHomologAnexo sem nenhuma alteração (mesmo formato de anexo:
 *  {id, nome, tipo, driveFileId, assetId, _localFile}), exatamente a mesma
 *  visualização/download já usados em Homologação e no restante do portal. */
function ClientAnalysisDocumentosSection({ documentos, onView, onNotify }) {
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "client-analysis-section" },
    /*#__PURE__*/ React.createElement("h3", null, "Documentos enviados"),
    /*#__PURE__*/ React.createElement(
      "ul",
      { className: "client-analysis-docs-list" },
      (documentos || []).map((d) =>
        /*#__PURE__*/ React.createElement(
          "li",
          { key: d.id, className: "homolog-anexo-item" },
          /*#__PURE__*/ React.createElement(FileText, { size: 14 }),
          /*#__PURE__*/ React.createElement("span", { className: "homolog-anexo-nome" }, d.nome),
          /*#__PURE__*/ React.createElement(
            "span",
            { className: "homolog-anexo-tamanho" },
            formatBytes(d.tamanho),
          ),
          d.extraido === false &&
            /*#__PURE__*/ React.createElement(
              "span",
              {
                className: "homolog-anexo-tamanho client-analysis-warn-red",
                title: motivoParaTexto(d.motivoFalhaExtracao),
              },
              /*#__PURE__*/ React.createElement(AlertTriangle, { size: 12 }),
              " conteúdo não lido",
            ),
          /*#__PURE__*/ React.createElement(
            "button",
            { className: "mini-download-btn", onClick: () => viewHomologAnexo(d, { onView, onNotify }) },
            /*#__PURE__*/ React.createElement(Eye, { size: 13 }),
            " Ver",
          ),
          /*#__PURE__*/ React.createElement(
            "button",
            { className: "mini-download-btn", onClick: () => downloadHomologAnexo(d, { onNotify }) },
            /*#__PURE__*/ React.createElement(Download, { size: 13 }),
            " Baixar",
          ),
        ),
      ),
    ),
  );
}
