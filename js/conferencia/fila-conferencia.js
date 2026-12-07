/* js/conferencia/fila-conferencia.js — Fila de conferência (administração de documentos sem vínculo seguro). */
/* =========================================================================
   FILA DE CONFERÊNCIA — administração dos documentos que a base (seed
   inicial ou sincronização com o Drive) não conseguiu vincular com
   segurança a uma empresa/categoria. Acesso restrito a perfil "admin".
   Usa a capability "db" quando disponível (persistente e compartilhada);
   sem ela, opera em memória para a sessão atual — nunca simula uma
   persistência que não existe.
   ========================================================================= */ function ConferenciaBadge({
  confianca,
}) {
  if (!confianca) return null;
  const label =
    confianca === "alta"
      ? "Confiança alta"
      : confianca === "media"
        ? "Confiança média"
        : "Confiança baixa";
  return /*#__PURE__*/ React.createElement(
    "span",
    { className: `confianca-badge confianca-${confianca}` },
    label,
  );
}
function formatCnpjDigits(digits) {
  if (!digits || digits.length !== 14) return digits || "";
  return digits.replace(
    /(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/,
    "$1.$2.$3/$4-$5",
  );
}
/** ClassificationModal: interface REAL do botão "Classificar" (antes não
 *  fazia nada perceptível). Ao abrir, relê o documento do zero — nome,
 *  pasta e conteúdo real (download_file_content + pdf.js), nunca confiando
 *  só no resultado antigo salvo na fila, que pode estar desatualizado (ex.:
 *  o dicionário de categorias pode ter mudado depois que o item entrou na
 *  fila). Mostra prévia real da 1ª página, CNPJ/razão social/histórico
 *  encontrados, categoria/tipo/empresa sugeridos com as evidências usadas,
 *  e só classifica de fato (grava em "documentos_confirmados") quando o
 *  administrador clica em "Confirmar classificação" — nunca automático. */ function ClassificationModal({
  item,
  companies,
  onClose,
  onNotify,
  onView,
  onConfirm,
}) {
  const [status, setStatus] = useState("analisando"); // analisando | pronto | erro
  const [analise, setAnalise] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [editMode, setEditMode] = useState(false);
  const [selCategoria, setSelCategoria] = useState(
    item.possivelCategoria || null,
  );
  const [selTipo, setSelTipo] = useState(item.possivelTipo || "");
  const [selSubcategoria, setSelSubcategoria] = useState(
    item.possivelSubcategoria || null,
  );
  const [selCompanyId, setSelCompanyId] = useState(
    item.empresaSugeridaId || "",
  );
  const [selAbrangencia, setSelAbrangencia] = useState(
    item.abrangencia ||
      (item.empresaSugeridaId ? "estabelecimento_especifico" : null),
  );
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let localPreviewUrl = null;
    (async () => {
      setStatus("analisando");
      try {
        // Itens vindos de "Adicionar documentação" (upload direto) nunca
        // vieram do Google Drive — o arquivo real, quando ainda disponível
        // nesta sessão, está em `uploadedFileRegistry` (mesma id do item).
        // Reanalisa a partir dele, sem exigir a capability "mcp". Só cai no
        // caminho do Drive (abaixo) quando NÃO há registro local — ou seja,
        // itens de sincronização automática de verdade.
        const localFile = uploadedFileRegistry.get(item.id);
        let filenameEv,
          folderEv,
          contentEv,
          bytes = null;
        if (localFile) {
          filenameEv = analyzeFilename(item.nomeOriginal, companies || []);
          folderEv = analyzeFolderPath([], companies || []);
          contentEv = {
            fonte: "conteudo_do_arquivo",
            lido: false,
            legivel: null,
            motivo: "formato_sem_leitura_automatica_de_texto_implementada",
          };
          if (item.mimeType === "application/pdf") {
            bytes = await localFile.arrayBuffer();
            contentEv = await analyzeContent(bytes, item.mimeType);
          }
        } else if (item.assetId) {
          // Arquivo real salvo de forma definitiva (capability "assets") —
          // permite reanalisar/confirmar o item mesmo quando quem está revendo
          // não é quem enviou, ou o arquivo não está mais em memória nesta aba.
          filenameEv = analyzeFilename(item.nomeOriginal, companies || []);
          folderEv = analyzeFolderPath([], companies || []);
          contentEv = {
            fonte: "conteudo_do_arquivo",
            lido: false,
            legivel: null,
            motivo: "formato_sem_leitura_automatica_de_texto_implementada",
          };
          if (item.mimeType === "application/pdf") {
            const resp = await fetch("/_blob/" + item.assetId);
            if (!resp.ok) throw new Error("arquivo_upload_indisponivel");
            bytes = new Uint8Array(await resp.arrayBuffer());
            contentEv = await analyzeContent(bytes, item.mimeType);
          }
        } else if (item.origem === "upload_manual") {
          // Upload desta sessão, mas o arquivo real não está mais em
          // memória nem foi salvo de forma definitiva (ex.: página recarregada
          // antes de haver `assetId`) — nunca finge reanalisar algo que não
          // tem mais; usa os dados já salvos como ponto de partida.
          throw new Error("arquivo_upload_indisponivel");
        } else {
          // Backend próprio (Cloud Run) tentado PRIMEIRO — mesmo padrão já
          // usado em fetchDocumentFile/handleSync; window.claude/"mcp" só
          // como alternativa (prévia dentro do Artifact).
          let mcp = DRIVE_PROXY_URL ? createProxyMcpAdapter() : null;
          if (!mcp) {
            if (!window.claude || typeof window.claude.use !== "function")
              throw new Error("claude_indisponivel");
            mcp = await window.claude.use("mcp").catch(() => null);
            if (!mcp) throw new Error("mcp_indisponivel");
          }
          const file = {
            id: item.driveFileId,
            title: item.nomeOriginal,
            mimeType: item.mimeType,
          };
          const folderPath = item.folderPathArr || [];
          filenameEv = analyzeFilename(file.title, companies || []);
          folderEv = analyzeFolderPath(folderPath, companies || []);
          contentEv = {
            fonte: "conteudo_do_arquivo",
            lido: false,
            legivel: null,
            motivo: "formato_sem_leitura_automatica_de_texto_implementada",
          };
          if (file.mimeType === "application/pdf") {
            bytes = await fetchDriveFileBytesById(mcp, file.id);
            contentEv = await analyzeContent(bytes, file.mimeType);
          }
        }
        const cruzamento = crossReferenceEvidence({
          filenameEv,
          folderEv,
          contentEv,
          companies: companies || [],
        });
        const decisao = decidirClassificacao({
          filenameEv,
          folderEv,
          contentEv,
          cruzamento,
        });
        const validacao = validarAntesDeIndexar({ decisao, contentEv });
        if (cancelled) return;
        setAnalise({
          filenameEv,
          folderEv,
          contentEv,
          cruzamento,
          decisao,
          validacao,
        });
        setSelCategoria(
          decisao.categoriaSugerida || item.possivelCategoria || null,
        );
        setSelTipo(decisao.tipoSugerido || item.possivelTipo || "");
        setSelSubcategoria(
          decisao.subcategoriaSugerida || item.possivelSubcategoria || null,
        );
        setSelCompanyId(
          (decisao.empresaSugerida && decisao.empresaSugerida.id) ||
            item.empresaSugeridaId ||
            "",
        );
        setSelAbrangencia(decisao.abrangencia || item.abrangencia || null);
        setSelEstabelecimentos(
          decisao.estabelecimentosRelacionados ||
            item.estabelecimentosRelacionados ||
            [],
        );
        setStatus("pronto");
        if (bytes) {
          try {
            const blob = await renderPdfFirstPageToBlob(bytes);
            if (!cancelled) {
              localPreviewUrl = URL.createObjectURL(blob);
              setPreviewUrl(localPreviewUrl);
            }
          } catch {
            /* prévia é best-effort — nunca bloqueia a classificação */
          }
        }
      } catch (e) {
        if (!cancelled) setStatus("erro");
      }
    })();
    return () => {
      cancelled = true;
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    }; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id]);
  const decisao = analise?.decisao;
  const cnpjsEncontrados = analise
    ? [
        ...new Set([
          ...(analise.filenameEv.cnpjs || []),
          ...(analise.contentEv.cnpjs || []),
        ]),
      ]
    : [];
  const empresaSelecionada =
    (companies || []).find((c) => c.id === selCompanyId) || null;
  const localizacaoOk =
    (selAbrangencia === "estabelecimento_especifico" && !!selCompanyId) ||
    selAbrangencia === "corporativa" ||
    selAbrangencia === "empresa";
  const podeConfirmar = !!(selCategoria && localizacaoOk) && !confirming;
  // tituloPreview: mesma conta que handleConfirmar faz na hora de salvar —
  // mostrada ao vivo aqui pra pessoa ver exatamente o título que vai ficar
  // gravado, sem precisar confirmar pra descobrir (item pedido por ela,
  // 2026-09-15: "os títulos... não são considerados na hora de subir").
  const tituloPreview = selCategoria
    ? generateDocumentTitle({
        categoria: selCategoria,
        tipo: selTipo || null,
        companyId:
          selAbrangencia === "estabelecimento_especifico"
            ? selCompanyId || null
            : null,
        abrangencia: selAbrangencia,
        versao: (decisao && decisao.versaoSugerida) || item.versaoSugerida || null,
        nomeArquivo: item.nomeOriginal || null,
      })
    : null;
  async function handleConfirmar() {
    setConfirming(true);
    try {
      const companyIdConfirmado =
        selAbrangencia === "estabelecimento_especifico"
          ? selCompanyId || null
          : null;
      // Título calculado AGORA, a partir do que está na tela no momento do
      // clique em "Classificar" — nunca recalculado depois a partir de um
      // `tipo` que pode ter sido salvo/lido em outro momento. Isso garante
      // que "Tipo documental" editado em "Editar classificação" sempre vira
      // o título do documento, sem depender de nenhuma outra função
      // recalcular a mesma coisa mais tarde.
      const versaoConfirmada =
        (decisao && decisao.versaoSugerida) || item.versaoSugerida || null;
      const tituloConfirmado = generateDocumentTitle({
        categoria: selCategoria,
        tipo: selTipo || null,
        companyId: companyIdConfirmado,
        abrangencia: selAbrangencia,
        versao: versaoConfirmada,
        nomeArquivo: item.nomeOriginal || null,
      });
      await onConfirm(item, {
        categoria: selCategoria,
        tipo: selTipo || null,
        subcategoria: selCategoria === "seguros" ? selSubcategoria || "geral" : null,
        companyId: companyIdConfirmado,
        abrangencia: selAbrangencia,
        estabelecimentosRelacionados:
          selAbrangencia === "estabelecimento_especifico" && selCompanyId
            ? [selCompanyId]
            : [],
        versaoSugerida: versaoConfirmada,
        titulo: tituloConfirmado,
      });
      onClose();
    } finally {
      setConfirming(false);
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
            "Classificar documento",
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "docs-modal-sub" },
            item.nomeOriginal,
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
        status === "analisando" &&
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "classify-loading" },
            /*#__PURE__*/ React.createElement(Loader2, {
              size: 16,
              className: "spin",
            }),
            " Relendo o documento — nome, pasta e conteúdo...",
          ),
        status === "erro" &&
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "alert-row alert-amber" },
            /*#__PURE__*/ React.createElement(AlertTriangle, { size: 16 }),
            /*#__PURE__*/ React.createElement(
              "span",
              null,
              item.origem === "upload_manual"
                ? 'Este documento foi enviado via "Adicionar documentação" nesta sessão, mas o arquivo original não está mais disponível para reanálise (por exemplo, se a página foi recarregada — não existe backend de armazenamento real integrado ainda). Os dados abaixo são os da análise feita no momento do envio; você ainda pode completá-los manualmente em "Editar classificação" e confirmar.'
                : "Não foi possível reanalisar o documento agora (Google Drive indisponível). Os dados abaixo são os da última sincronização, não uma nova leitura.",
            ),
          ),
        status !== "analisando" &&
          /*#__PURE__*/ React.createElement(
            React.Fragment,
            null,
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "classify-modal-grid" },
              /*#__PURE__*/ React.createElement(
                "div",
                { className: "classify-preview" },
                previewUrl
                  ? /*#__PURE__*/ React.createElement("img", {
                      src: previewUrl,
                      alt: "Prévia da 1ª página do documento",
                    })
                  : /*#__PURE__*/ React.createElement(
                      "div",
                      { className: "classify-preview-empty" },
                      /*#__PURE__*/ React.createElement(FileText, { size: 26 }),
                      /*#__PURE__*/ React.createElement(
                        "span",
                        null,
                        item.mimeType === "application/pdf"
                          ? "Prévia indisponível"
                          : "Sem prévia automática para este formato",
                      ),
                    ),
                /*#__PURE__*/ React.createElement(
                  "button",
                  {
                    className: "mini-download-btn",
                    onClick: () =>
                      viewDocument(
                        {
                          id: item.id,
                          arquivo: {
                            driveFileId: item.driveFileId,
                            assetId: item.assetId,
                            mimeType: item.mimeType,
                            nomeOriginal: item.nomeOriginal,
                          },
                          tipo: item.nomeOriginal,
                          status: "nao_identificado",
                          origem: item.origem,
                        },
                        { onNotify, onView },
                      ),
                  },
                  /*#__PURE__*/ React.createElement(Eye, { size: 13 }),
                  " Ver documento completo",
                ),
              ),
              /*#__PURE__*/ React.createElement(
                "div",
                { className: "classify-info" },
                /*#__PURE__*/ React.createElement(
                  "div",
                  { className: "classify-info-row" },
                  /*#__PURE__*/ React.createElement(
                    "span",
                    null,
                    "Pasta de origem",
                  ),
                  /*#__PURE__*/ React.createElement(
                    "span",
                    null,
                    (item.folderPathArr && item.folderPathArr.join(" → ")) ||
                      item.caminhoNaPasta ||
                      "(raiz da pasta oficial)",
                  ),
                ),
                /*#__PURE__*/ React.createElement(
                  "div",
                  { className: "classify-info-row" },
                  /*#__PURE__*/ React.createElement(
                    "span",
                    null,
                    "CNPJ encontrado",
                  ),
                  /*#__PURE__*/ React.createElement(
                    "span",
                    null,
                    cnpjsEncontrados.length > 0
                      ? cnpjsEncontrados.map(formatCnpjDigits).join(", ")
                      : "não encontrado",
                  ),
                ),
                /*#__PURE__*/ React.createElement(
                  "div",
                  { className: "classify-info-row" },
                  /*#__PURE__*/ React.createElement(
                    "span",
                    null,
                    "Razão social encontrada",
                  ),
                  /*#__PURE__*/ React.createElement(
                    "span",
                    null,
                    decisao?.razaoSocialMencionada ||
                      "não encontrada no texto do documento",
                  ),
                ),
                /*#__PURE__*/ React.createElement(
                  "div",
                  { className: "classify-info-row" },
                  /*#__PURE__*/ React.createElement(
                    "span",
                    null,
                    "Versão/ordem identificada",
                  ),
                  /*#__PURE__*/ React.createElement(
                    "span",
                    null,
                    decisao?.versaoSugerida || "não identificada",
                  ),
                ),
                /*#__PURE__*/ React.createElement(
                  "div",
                  { className: "classify-info-row" },
                  /*#__PURE__*/ React.createElement(
                    "span",
                    null,
                    "Motivo da conferência",
                  ),
                  /*#__PURE__*/ React.createElement(
                    "span",
                    null,
                    decisao?.motivo || item.motivo,
                  ),
                ),
              ),
            ),
            decisao?.evidenciaUsada?.length > 0 &&
              /*#__PURE__*/ React.createElement(
                "div",
                { className: "classify-evidencias" },
                /*#__PURE__*/ React.createElement(
                  "h4",
                  null,
                  "Evidências encontradas nesta reanálise",
                ),
                /*#__PURE__*/ React.createElement(
                  "ul",
                  null,
                  decisao.evidenciaUsada.map((ev, i) =>
                    /*#__PURE__*/ React.createElement("li", { key: i }, ev),
                  ),
                ),
              ),
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "classify-suggestion" },
              /*#__PURE__*/ React.createElement(
                "div",
                { className: "classify-suggestion-headrow" },
                /*#__PURE__*/ React.createElement(
                  "h4",
                  null,
                  editMode ? "Editar classificação" : "Classificação sugerida",
                ),
                decisao?.confianca &&
                  !editMode &&
                  /*#__PURE__*/ React.createElement(ConferenciaBadge, {
                    confianca: decisao.confianca,
                  }),
              ),
              /*#__PURE__*/ React.createElement(
                "div",
                { className: "classify-suggestion-grid" },
                /*#__PURE__*/ React.createElement(
                  "label",
                  null,
                  /*#__PURE__*/ React.createElement("span", null, "Categoria"),
                  editMode
                    ? /*#__PURE__*/ React.createElement(
                        "select",
                        {
                          value: selCategoria || "",
                          onChange: (e) => {
                            const novaCategoria = e.target.value || null;
                            setSelCategoria(novaCategoria);
                            if (novaCategoria !== "seguros")
                              setSelSubcategoria(null);
                          },
                        },
                        /*#__PURE__*/ React.createElement(
                          "option",
                          { value: "" },
                          "Selecione...",
                        ),
                        categoriasParaAbrangencia(selAbrangencia).map((c) =>
                          /*#__PURE__*/ React.createElement(
                            "option",
                            { key: c.key, value: c.key },
                            c.label,
                          ),
                        ),
                      )
                    : /*#__PURE__*/ React.createElement(
                        "span",
                        { className: "classify-readonly" },
                        CATEGORIES.find((c) => c.key === selCategoria)?.label ||
                          "Não identificada",
                      ),
                ),
                selCategoria === "seguros" &&
                  /*#__PURE__*/ React.createElement(
                    "label",
                    null,
                    /*#__PURE__*/ React.createElement(
                      "span",
                      null,
                      "Subcategoria",
                    ),
                    editMode
                      ? /*#__PURE__*/ React.createElement(
                          "select",
                          {
                            value: selSubcategoria || "geral",
                            onChange: (e) =>
                              setSelSubcategoria(e.target.value || "geral"),
                          },
                          SEGUROS_SUBCATEGORIAS.map((s) =>
                            /*#__PURE__*/ React.createElement(
                              "option",
                              { key: s.key, value: s.key },
                              s.label,
                            ),
                          ),
                        )
                      : /*#__PURE__*/ React.createElement(
                          "span",
                          { className: "classify-readonly" },
                          SEGUROS_SUBCATEGORIAS.find(
                            (s) => s.key === (selSubcategoria || "geral"),
                          )?.label || "Seguros gerais",
                        ),
                  ),
                /*#__PURE__*/ React.createElement(
                  "label",
                  null,
                  /*#__PURE__*/ React.createElement(
                    "span",
                    null,
                    "Tipo documental",
                  ),
                  editMode
                    ? /*#__PURE__*/ React.createElement("input", {
                        type: "text",
                        value: selTipo,
                        onChange: (e) => setSelTipo(e.target.value),
                        placeholder: "Ex.: Alteração Contratual",
                      })
                    : /*#__PURE__*/ React.createElement(
                        "span",
                        { className: "classify-readonly" },
                        selTipo || "Não identificado",
                      ),
                ),
                /*#__PURE__*/ React.createElement(
                  "label",
                  { className: "classify-titulo-preview" },
                  /*#__PURE__*/ React.createElement(
                    "span",
                    null,
                    "Título do documento (assim que salvo)",
                  ),
                  /*#__PURE__*/ React.createElement(
                    "span",
                    { className: "classify-readonly classify-titulo-valor" },
                    tituloPreview || "Selecione a base/categoria acima",
                  ),
                ),
                /*#__PURE__*/ React.createElement(
                  "label",
                  null,
                  /*#__PURE__*/ React.createElement(
                    "span",
                    null,
                    "Abrangência",
                  ),
                  editMode
                    ? /*#__PURE__*/ React.createElement(
                        "select",
                        {
                          value: selAbrangencia || "",
                          onChange: (e) => {
                            const novaAbrangencia = e.target.value || null;
                            setSelAbrangencia(novaAbrangencia);
                            if (
                              selCategoria &&
                              !categoriasParaAbrangencia(novaAbrangencia).some(
                                (c) => c.key === selCategoria,
                              )
                            ) {
                              setSelCategoria(null);
                              setSelSubcategoria(null);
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
                      )
                    : /*#__PURE__*/ React.createElement(
                        "span",
                        { className: "classify-readonly" },
                        ABRANGENCIAS.find((a) => a.key === selAbrangencia)
                          ?.label || "Não identificada",
                      ),
                ),
                selAbrangencia === "estabelecimento_especifico" &&
                  /*#__PURE__*/ React.createElement(
                    "label",
                    null,
                    /*#__PURE__*/ React.createElement("span", null, "Base"),
                    editMode
                      ? /*#__PURE__*/ React.createElement(
                          "select",
                          {
                            value: selCompanyId || "",
                            onChange: (e) =>
                              setSelCompanyId(e.target.value || null),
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
                        )
                      : /*#__PURE__*/ React.createElement(
                          "span",
                          { className: "classify-readonly" },
                          empresaSelecionada
                            ? `${empresaSelecionada.tipo === "Matriz" ? "Matriz" : `Filial ${empresaSelecionada.id}`} — ${empresaSelecionada.municipio}/${empresaSelecionada.uf}`
                            : "Não identificado com segurança",
                        ),
                  ),
              ),
              !(selCategoria && localizacaoOk) &&
                /*#__PURE__*/ React.createElement(
                  "p",
                  { className: "classify-warning" },
                  /*#__PURE__*/ React.createElement(AlertTriangle, {
                    size: 13,
                  }),
                  ' É preciso indicar categoria E abrangência (com a(s) base(s) correspondente(s) quando aplicável — use "Editar classificação") antes de confirmar — sem isso o documento não pode ser incluído em nenhum perfil.',
                ),
            ),
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "classify-drive-org" },
              /*#__PURE__*/ React.createElement(
                "button",
                {
                  className: "link-btn classify-drive-org-btn",
                  type: "button",
                  disabled: true,
                  title:
                    "Mover o arquivo de fato dentro do Google Drive exige uma capability de escrita ainda não habilitada/testada neste ambiente — por isso a classificação abaixo só organiza o repositório lógico do portal, nunca move o arquivo original sem essa etapa existir e sem confirmação separada.",
                },
                /*#__PURE__*/ React.createElement(FolderOpen, { size: 13 }),
                " Organizar no Google Drive (indisponível nesta versão)",
              ),
            ),
          ),
      ),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "classify-modal-actions" },
        /*#__PURE__*/ React.createElement(
          "button",
          { className: "doc-download-btn", onClick: onClose },
          "Cancelar",
        ),
        !editMode &&
          status !== "analisando" &&
          /*#__PURE__*/ React.createElement(
            "button",
            { className: "doc-view-btn", onClick: () => setEditMode(true) },
            "Editar classificação",
          ),
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "chat-toggle",
            disabled: !podeConfirmar || status === "analisando",
            onClick: handleConfirmar,
          },
          confirming
            ? /*#__PURE__*/ React.createElement(Loader2, {
                size: 14,
                className: "spin",
              })
            : /*#__PURE__*/ React.createElement(CheckCircle2, { size: 14 }),
          " Confirmar classificação",
        ),
      ),
    ),
  );
}
function ConferenceQueueView({ onNotify, onView, companies }) {
  const [items, setItems] = useState(CONFERENCE_QUEUE_SEED);
  const [dbBacked, setDbBacked] = useState(false); // classifyModalItem: item da fila atualmente aberto na interface real de
  // classificação assistida (botão "Classificar") — null = modal fechado.
  const [classifyModalItem, setClassifyModalItem] = useState(null); // analisandoId: id do item cuja análise visual por IA está em andamento
  // (uma chamada por vez, sempre disparada por clique explícito — nunca em
  // laço/automaticamente, conforme a capability "sample"). iaIndisponivel:
  // uma vez que uma chamada rejeita com not_granted/sampling_disabled/
  // images_unavailable, o botão desaparece para o resto da sessão — não
  // insiste numa funcionalidade que este ambiente não pode oferecer.
  const [analisandoId, setAnalisandoId] = useState(null);
  const [iaIndisponivel, setIaIndisponivel] = useState(false);
  useEffect(() => {
    let unsub = null;
    let cancelled = false;
    let exclusoesFilaPromessa = null;
    getDb().then((db) => {
      if (cancelled || !db) return;
      const col = db.collection("conference_queue"); // Garante que a semente inicial exista no armazenamento persistente,
      // sem sobrescrever decisões já tomadas por um administrador.
      CONFERENCE_QUEUE_SEED.forEach((seed) => {
        col
          .doc(seed.id)
          .get()
          .then((snap) => {
            if (!snap.exists)
              col
                .doc(seed.id)
                .set(seed)
                .catch(() => {});
          })
          .catch(() => {});
      });
      unsub = col.onSnapshot(
        (snap) => {
          if (cancelled) return;
          setDbBacked(true);
          const docs = snap.docs.map((d) => d.data());
          setItems(docs);
          // Limpeza retroativa de itens indevidos (pedido explícito da
          // Iasmin, 2026-09-28, com print mostrando o ZIP de "ENVIO DE
          // DOCUMENTAÇÕES EM LOTE → Interbrands" em "Necessita de
          // conferência", "Detectado em 25/09/2026") — a exclusão de
          // sincronização (isArquivoDeHomologacao/isArquivoDeEnvioLote, já
          // aplicada em listDriveFilesViaProxy/handleSync) só impede itens
          // NOVOS de entrarem na fila; ela nunca removeu os que já tinham
          // sido gravados numa sincronização ANTERIOR a essa exclusão
          // existir — exatamente o caso do print (25/09, 3 dias antes da
          // exclusão ter sido criada, 28/09). Aqui, a cada carga real da
          // fila (toda vez que a tela abre, sem depender de rodar
          // "Sincronizar agora" de novo), qualquer item ainda "pendente"
          // cujo nome/pasta bate com uma das duas pastas excluídas é
          // apagado de vez do Firestore — nunca mexe em itens já revisados
          // (ignorados/classificados), que ficam como estão.
          // Mesma limpeza para arquivos que a usuária excluiu do portal (lixeira): um item pendente
          // cujo arquivo consta em ARQUIVOS_EXCLUIDOS_COLLECTION (por id, ou por nome+tamanho) sai
          // da fila — cobre o que entrou na fila antes da exclusão ser registrada.
          if (!exclusoesFilaPromessa) exclusoesFilaPromessa = fetchArquivosExcluidos(db);
          exclusoesFilaPromessa.then((ex) => {
            if (cancelled) return;
            docs.forEach((it) => {
              if (it.status !== "pendente") return;
              const kb = String(it.tamanho || "").replace(/\s*KB.*/i, "");
              const fake = {
                id: it.driveFileId,
                title: it.nomeOriginal,
                fileSize: /^\d+$/.test(kb) ? Number(kb) * 1024 : null,
              };
              if (arquivoFoiExcluido(fake, ex)) col.doc(it.id).delete().catch(() => {});
            });
          });
          docs.forEach((it) => {
            if (it.status !== "pendente") return;
            const arquivoFake = { title: it.nomeOriginal, folderPath: it.folderPathArr || [] };
            if (isArquivoDeHomologacao(arquivoFake) || isArquivoDeEnvioLote(arquivoFake) || isArquivoDeAreaInternaDoPortal(arquivoFake)) {
              col.doc(it.id).delete().catch(() => {});
            }
          });
        },
        () => {},
      );
    });
    return () => {
      cancelled = true;
      if (unsub) unsub();
    };
  }, []);
  async function updateItem(id, patch) {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    );
    const db = await getDb();
    if (db)
      await db
        .collection("conference_queue")
        .doc(id)
        .set({ ...items.find((it) => it.id === id), ...patch })
        .catch(() => {});
  }
  /** confirmarClassificacao: ação REAL do botão "Classificar" — chamada
   *  pela interface de classificação assistida (`ClassificationModal`)
   *  depois que a categoria E a empresa/filial (sugeridas pela reanálise,
   *  ou ajustadas manualmente pelo administrador em "Editar classificação")
   *  estão definidas. Cria de fato o registro em "documentos_confirmados" —
   *  é isso que faz o documento: (1) sair de "Necessita de conferência",
   *  (2) ser relacionado à empresa/filial e receber categoria e tipo,
   *  (3) entrar no histórico/versionamento correspondente (docFamily),
   *  (4) atualizar Dashboard/Assistente automaticamente (ambos derivam de
   *  `useDerived`, que já assina essa coleção) — e regista a auditoria.
   *  Nunca escrito quando falta categoria OU empresa (não há perfil certo
   *  para colocar o documento sem os dois). */ async function confirmarClassificacao(
    item,
    overrides = {},
  ) {
    const categoria = overrides.categoria ?? item.possivelCategoria;
    const companyId = overrides.companyId ?? item.empresaSugeridaId ?? null;
    const abrangencia =
      overrides.abrangencia ??
      item.abrangencia ??
      (companyId ? "estabelecimento_especifico" : null);
    const estabelecimentosRelacionados =
      overrides.estabelecimentosRelacionados ?? (companyId ? [companyId] : []);
    const tipo = overrides.tipo ?? item.possivelTipo;
    const subcategoria =
      categoria === "seguros"
        ? (overrides.subcategoria ?? item.possivelSubcategoria ?? "geral")
        : null;
    const versaoSugerida =
      overrides.versaoSugerida ?? item.versaoSugerida ?? null;
    const numero = overrides.numero ?? item.numero ?? null;
    const orgao = overrides.orgao ?? item.orgao ?? null;
    const dataEmissao = overrides.dataEmissao ?? item.dataEmissao ?? null;
    const dataValidade = overrides.dataValidade ?? item.dataValidade ?? null;
    // titulo: quando o modal manda um valor explícito (calculado no momento
    // da confirmação, a partir do que a pessoa efetivamente editou em "Tipo
    // documental"/Base), ele é respeitado ao pé da letra — nunca recalculado
    // de novo aqui a partir de `tipo`, o que poderia divergir do que a
    // pessoa viu na tela e confirmou.
    const tituloConfirmado = overrides.titulo ?? null;
    const categoriaLabel =
      CATEGORIES.find((c) => c.key === categoria)?.label ||
      categoria ||
      "categoria não identificada"; // Um documento só pode ser incluído em algum perfil se tiver categoria E
    // uma localização real: estabelecimento específico, OU abrangência
    // corporativa/múltiplos estabelecimentos (item 8/9) — nunca os dois
    // ausentes ao mesmo tempo.
    const localizacaoOk =
      (abrangencia === "estabelecimento_especifico" && !!companyId) ||
      abrangencia === "corporativa" ||
      abrangencia === "empresa";
    if (!categoria || !localizacaoOk) {
      onNotify?.(
        `"${item.nomeOriginal}" não pode ser confirmado sem categoria E abrangência/base definidas.`,
        "error",
      );
      return;
    }
    const empresaLabel = companies?.find((c) => c.id === companyId);
    const empresaTexto = empresaLabel
      ? empresaLabel.tipo === "Matriz"
        ? "Matriz"
        : `Filial ${empresaLabel.id}`
      : "Empresa — Grupoprima Logística";
    const record = buildConfirmedDocRecord({
      // Itens vindos de "Adicionar documentação" (sem driveFileId) mantêm o
      // MESMO id que já tinham na fila de conferência — é a chave usada por
      // `uploadedFileRegistry` para continuar servindo Visualizar/Baixar
      // (nesta sessão) depois de confirmado, e evita colidir com outros
      // itens de upload (que, sem isso, cairiam todos em "db-null").
      id: item.driveFileId ? undefined : item.id,
      driveFileId: item.driveFileId,
      assetId: item.assetId || null,
      nomeOriginal: item.nomeOriginal,
      mimeType: item.mimeType,
      tamanho: item.tamanho,
      categoria,
      subcategoria,
      tipoSugerido: tipo,
      versaoSugerida,
      numero,
      orgao,
      emissao: dataEmissao,
      validade: dataValidade,
      titulo: tituloConfirmado,
      companyId,
      abrangencia,
      estabelecimentosRelacionados,
      origem:
        item.origem === "upload_manual"
          ? "upload_manual"
          : "conferencia_manual",
      confianca: "alta", // confirmado por um administrador humano
      camposNaoIdentificados: tipo ? [] : ["tipo específico do documento"],
      conteudoHash: item.conteudoHash || null,
    });
    const db = await getDb();
    if (db)
      await db
        .collection("documentos_confirmados")
        .doc(record.id)
        .set(record)
        .catch(() => {});
    await updateItem(item.id, {
      status: "classificado",
      possivelCategoria: categoria,
      possivelTipo: tipo,
      possivelSubcategoria: subcategoria,
      empresaSugeridaId: companyId,
      empresaSugerida: empresaTexto,
      abrangencia,
      estabelecimentosRelacionados,
    });
    logDocumentAction("classificou_documento", {
      documento: item.nomeOriginal,
      categoria: categoriaLabel,
      empresa: empresaTexto,
      abrangencia:
        ABRANGENCIAS.find((a) => a.key === abrangencia)?.label || abrangencia,
    });
    onNotify?.(
      `"${item.nomeOriginal}" classificado e incluído (${categoriaLabel} — ${empresaTexto}).`,
      "info",
    );
  }
  function handleIgnorar(item) {
    updateItem(item.id, { status: "ignorado" });
    logDocumentAction("ignorou_conferencia", { documento: item.nomeOriginal });
    onNotify?.(
      `"${item.nomeOriginal}" removido da fila de conferência.`,
      "info",
    );
  }
  /** handleAnalisarComIA: única chamada manual à capability "sample" com
   *  imagem — renderiza a 1ª página do PDF original (via pdf.js, mesmos
   *  bytes reais do Drive) num canvas e pede a Claude uma leitura visual
   *  objetiva, só do que estiver de fato visível na página. Não classifica
   *  nada automaticamente: o resultado é mostrado à usuária para ela
   *  decidir — mantém "necessita de conferência" como decisão humana. */ async function handleAnalisarComIA(
    item,
  ) {
    if (iaIndisponivel || analisandoId) return;
    setAnalisandoId(item.id);
    try {
      if (!window.claude || typeof window.claude.use !== "function")
        throw { code: "not_granted" };
      const sampleFn = await window.claude.use("sample").catch(() => null);
      if (!sampleFn) throw { code: "not_granted" };
      const limits = await sampleFn.limits().catch(() => null);
      if (!limits || !limits.images) throw { code: "images_unavailable" };
      const mcp = await window.claude.use("mcp").catch(() => null);
      if (!mcp) throw { code: "not_granted" };
      const bytes = await fetchDriveFileBytesById(mcp, item.driveFileId);
      const imgBlob = await renderPdfFirstPageToBlob(bytes);
      const resposta = await sampleFn(
        `Este documento pertence à pasta documental da empresa de logística Grupoprima e não pôde ser classificado automaticamente pelo nome do arquivo nem pelo texto extraído (arquivo: "${item.nomeOriginal}"). Veja a imagem da primeira página e responda, em português, só com o que estiver de fato visível na imagem — nunca invente nada que não consiga ler: 1) que tipo de documento é; 2) CNPJ e razão social, se aparecerem; 3) órgão emissor, se houver; 4) datas relevantes (emissão/validade), se houver. Se não conseguir ler algo, diga que não conseguiu ler, em vez de supor.`,
        { images: imgBlob, modelTier: "quick" },
      );
      await updateItem(item.id, { analiseIA: resposta.text });
      logDocumentAction("analisou_conferencia_com_ia", {
        documento: item.nomeOriginal,
      });
      onNotify?.(
        `Análise por IA concluída para "${item.nomeOriginal}".`,
        "info",
      );
    } catch (e) {
      const code = e && e.code;
      if (
        code === "not_granted" ||
        code === "sampling_disabled" ||
        code === "images_unavailable" ||
        code === "not_declared" ||
        code === "capability_disabled" ||
        code === "capability_removed"
      ) {
        setIaIndisponivel(true);
        onNotify?.(
          "A análise visual por IA não está disponível neste ambiente.",
          "error",
        );
      } else if (code === "rate_limited") {
        onNotify?.(
          "Muitas análises em sequência — aguarde um instante e tente novamente.",
          "error",
        );
      } else if (code !== "cancelled") {
        onNotify?.(
          "Não foi possível concluir a análise por IA agora.",
          "error",
        );
      }
    } finally {
      setAnalisandoId(null);
    }
  }
  // Pedido explícito da Iasmin, 2026-09-18: "uma vez que forem revisadas, os
  // cards podem sumir" — a fila de conferência mostra só o que ainda precisa
  // de revisão (pendente); um item já classificado/ignorado nunca volta a
  // aparecer aqui (o registro em si, e a decisão tomada, continuam
  // preservados em "conference_queue" e na Auditoria — só a listagem "Já
  // revisados" desta tela deixou de existir, pra não acumular indefinidamente).
  const pendentes = items.filter((it) => it.status === "pendente");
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
          "Administração",
        ),
        /*#__PURE__*/ React.createElement(
          "h1",
          null,
          "Necessita de conferência",
        ),
        /*#__PURE__*/ React.createElement(
          "p",
          { className: "lede" },
          "Documentos que passaram por análise de nome, pasta e conteúdo, mas cuja identificação ou classificação continua comprometida — casos excepcionais, nunca o resultado padrão da sincronização.",
          !dbBacked &&
            " Sem armazenamento persistente disponível neste ambiente, as decisões abaixo valem para a sessão atual.",
        ),
      ),
    ),
    pendentes.length === 0 &&
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "empty-state" },
        "Nenhum documento pendente de conferência.",
      ),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "conference-list" },
      pendentes.map((item) =>
        /*#__PURE__*/ React.createElement(
          "div",
          { key: item.id, className: "conference-item" },
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "conference-item-head" },
            /*#__PURE__*/ React.createElement(FileText, { size: 16 }),
            /*#__PURE__*/ React.createElement(
              "span",
              { className: "conference-item-name" },
              item.nomeOriginal,
            ),
            /*#__PURE__*/ React.createElement(
              "span",
              { className: "conference-item-size" },
              item.tamanho,
            ),
          ),
          item.caso &&
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "conference-item-caso" },
              item.caso,
              item.confianca &&
                /*#__PURE__*/ React.createElement(ConferenciaBadge, {
                  confianca: item.confianca,
                }),
            ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "conference-item-grid" },
            /*#__PURE__*/ React.createElement(
              "span",
              null,
              "Possível categoria",
            ),
            /*#__PURE__*/ React.createElement(
              "span",
              null,
              CATEGORIES.find((c) => c.key === item.possivelCategoria)?.label ||
                "Não identificada",
            ),
            /*#__PURE__*/ React.createElement("span", null, "Possível tipo"),
            /*#__PURE__*/ React.createElement(
              "span",
              null,
              item.possivelTipo || "Não identificado",
            ),
            /*#__PURE__*/ React.createElement("span", null, "Abrangência"),
            /*#__PURE__*/ React.createElement(
              "span",
              null,
              ABRANGENCIAS.find((a) => a.key === item.abrangencia)?.label ||
                "Não identificada",
            ),
            /*#__PURE__*/ React.createElement("span", null, "Base sugerida"),
            /*#__PURE__*/ React.createElement(
              "span",
              null,
              item.empresaSugerida || "Não identificado com segurança",
            ),
            /*#__PURE__*/ React.createElement("span", null, "Detectado em"),
            /*#__PURE__*/ React.createElement("span", null, item.detectadoEm),
          ),
          item.caminhoNaPasta &&
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "conference-item-path" },
              /*#__PURE__*/ React.createElement(FolderOpen, { size: 12 }),
              " ",
              item.caminhoNaPasta,
            ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "conference-item-motivo" },
            /*#__PURE__*/ React.createElement(HelpCircle, { size: 13 }),
            " ",
            item.motivo,
          ),
          item.evidenciaUsada &&
            item.evidenciaUsada.length > 0 &&
            /*#__PURE__*/ React.createElement(
              "ul",
              { className: "conference-item-evidencias" },
              item.evidenciaUsada.map((ev, i) =>
                /*#__PURE__*/ React.createElement("li", { key: i }, ev),
              ),
            ),
          item.analiseIA &&
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "conference-item-ia-result" },
              /*#__PURE__*/ React.createElement(Sparkles, { size: 13 }),
              " ",
              item.analiseIA,
            ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "conference-item-actions" },
            /*#__PURE__*/ React.createElement(
              "button",
              {
                className: "mini-download-btn",
                onClick: () =>
                  viewDocument(
                    {
                      arquivo: {
                        driveFileId: item.driveFileId,
                        assetId: item.assetId,
                        mimeType: item.mimeType,
                        nomeOriginal: item.nomeOriginal,
                      },
                      tipo: item.nomeOriginal,
                      status: "nao_identificado",
                    },
                    { onNotify, onView },
                  ),
              },
              /*#__PURE__*/ React.createElement(Eye, { size: 13 }),
              " Ver",
            ),
            item.sugerirOcr &&
              !iaIndisponivel &&
              item.mimeType === "application/pdf" &&
              !item.analiseIA &&
              /*#__PURE__*/ React.createElement(
                "button",
                {
                  className: "conference-item-ia-btn",
                  disabled: analisandoId === item.id,
                  onClick: () => handleAnalisarComIA(item),
                },
                analisandoId === item.id
                  ? /*#__PURE__*/ React.createElement(Loader2, {
                      size: 13,
                      className: "spin",
                    })
                  : /*#__PURE__*/ React.createElement(Sparkles, { size: 13 }),
                analisandoId === item.id ? "Analisando..." : "Analisar com IA",
              ),
            /*#__PURE__*/ React.createElement(
              "button",
              {
                className: "doc-view-btn",
                onClick: () => setClassifyModalItem(item),
              },
              "Classificar",
            ),
            /*#__PURE__*/ React.createElement(
              "button",
              {
                className: "doc-download-btn",
                onClick: () => handleIgnorar(item),
              },
              "Ignorar",
            ),
          ),
        ),
      ),
    ),
    classifyModalItem &&
      /*#__PURE__*/ React.createElement(ClassificationModal, {
        item: classifyModalItem,
        companies: companies,
        onClose: () => setClassifyModalItem(null),
        onNotify: onNotify,
        onView: onView,
        onConfirm: confirmarClassificacao,
      }),
  );
}
