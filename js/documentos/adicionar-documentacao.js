/* js/documentos/adicionar-documentacao.js — Adicionar documentação (upload real de arquivos). */
/* =========================================================================
   ADICIONAR DOCUMENTAÇÃO — upload real de arquivos (item 9 da nova
   arquitetura: substitui, NA INTERFACE, a antiga sincronização automática
   do Google Drive — "Atualizar documentos" deixa de ser um item de menu
   alcançável). O Google Drive nunca é tocado aqui: é a própria usuária quem
   escolhe o(s) arquivo(s) no dispositivo dela. Mesma hierarquia de
   evidências (classificarArquivoUpload → nome > pasta > conteúdo >
   cruzamento) de qualquer outro caminho de classificação do portal — nunca
   um critério diferente só porque a origem é upload. Como ainda não existe
   um backend real de armazenamento (item 17/28), cada documento nasce com
   `armazenamento: "pendente"` — nunca finge ter salvo em algum lugar que
   não existe; ver `uploadedFileRegistry` para o que continua disponível
   (Visualizar/Baixar) só nesta sessão. */ function AddDocumentResultCard({
  item,
  companies,
  onIndexar,
  onConferencia,
  onRemove,
}) {
  const decisao = item.analise?.decisao;
  const [categoria, setCategoria] = useState(
    decisao?.categoriaSugerida || null,
  );
  const [tipo, setTipo] = useState(decisao?.tipoSugerido || "");
  const [subcategoria, setSubcategoria] = useState(
    decisao?.subcategoriaSugerida || null,
  );
  const [companyId, setCompanyId] = useState(
    (decisao?.empresaSugerida && decisao.empresaSugerida.id) || "",
  );
  const [abrangencia, setAbrangencia] = useState(decisao?.abrangencia || null);
  const [estabelecimentos, setEstabelecimentos] = useState(
    decisao?.estabelecimentosRelacionados || [],
  );
  const [busy, setBusy] = useState(false);
  const localizacaoOk =
    (abrangencia === "estabelecimento_especifico" && !!companyId) ||
    abrangencia === "corporativa" ||
    abrangencia === "empresa";
  const podeConfirmar = !!(categoria && localizacaoOk);
  async function handleConfirmar() {
    setBusy(true);
    try {
      await onIndexar({
        categoria,
        tipo: tipo || null,
        subcategoria: categoria === "seguros" ? subcategoria || "geral" : null,
        companyId:
          abrangencia === "estabelecimento_especifico"
            ? companyId || null
            : null,
        abrangencia,
        estabelecimentosRelacionados: companyId ? [companyId] : [],
        numero: decisao?.numero || null,
        orgao: decisao?.orgao || null,
        dataEmissao: decisao?.dataEmissao || null,
        dataValidade: decisao?.dataValidade || null,
      });
    } finally {
      setBusy(false);
    }
  }
  if (item.status === "duplicado") {
    return /*#__PURE__*/ React.createElement(
      "div",
      {
        className: "conference-item",
        style: { borderLeftColor: "var(--texto)" },
      },
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "conference-item-head" },
        /*#__PURE__*/ React.createElement(AlertTriangle, { size: 15 }),
        /*#__PURE__*/ React.createElement(
          "span",
          { className: "conference-item-name" },
          item.file.name,
        ),
      ),
      /*#__PURE__*/ React.createElement(
        "p",
        { className: "empty-note" },
        "Este arquivo (mesmo conteúdo binário) já está indexado na base, em",
        " ",
        item.dup?.doc
          ? `"${CATEGORIES.find((c) => c.key === item.dup.doc.categoria)?.label || item.dup.doc.categoria}" — ${docScopeLabel(item.dup.doc, companies)}`
          : "outro registro",
        ". Não foi enviado novamente (item 22: nunca duplica o mesmo arquivo).",
      ),
      /*#__PURE__*/ React.createElement(
        "button",
        {
          className: "filters-clear-btn filters-clear-inline",
          onClick: onRemove,
        },
        "Remover da lista",
      ),
    );
  }
  if (item.status === "analisando") {
    return /*#__PURE__*/ React.createElement(
      "div",
      { className: "conference-item" },
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "conference-item-head" },
        /*#__PURE__*/ React.createElement(Loader2, {
          size: 15,
          className: "spin",
        }),
        /*#__PURE__*/ React.createElement(
          "span",
          { className: "conference-item-name" },
          item.file.name,
        ),
      ),
      /*#__PURE__*/ React.createElement(
        "p",
        { className: "empty-note" },
        "Analisando nome, conteúdo (quando necessário) e cruzando com as bases cadastradas...",
      ),
    );
  }
  if (item.status === "erro") {
    return /*#__PURE__*/ React.createElement(
      "div",
      {
        className: "conference-item",
        style: { borderLeftColor: "var(--vermelho, #b3261e)" },
      },
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "conference-item-head" },
        /*#__PURE__*/ React.createElement(XCircle, { size: 15 }),
        /*#__PURE__*/ React.createElement(
          "span",
          { className: "conference-item-name" },
          item.file.name,
        ),
      ),
      /*#__PURE__*/ React.createElement(
        "p",
        { className: "empty-note" },
        "Não foi possível analisar este arquivo (",
        item.erro === "arquivo_upload_indisponivel"
          ? "arquivo não pôde ser lido"
          : item.erro || "erro inesperado",
        "). Tente enviar novamente.",
      ),
      /*#__PURE__*/ React.createElement(
        "button",
        {
          className: "filters-clear-btn filters-clear-inline",
          onClick: onRemove,
        },
        "Remover da lista",
      ),
    );
  }
  if (item.status === "indexado" || item.status === "conferencia") {
    return /*#__PURE__*/ React.createElement(
      "div",
      {
        className: "conference-item",
        style: { borderLeftColor: "var(--verde)" },
      },
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "conference-item-head" },
        /*#__PURE__*/ React.createElement(CheckCircle2, { size: 15 }),
        /*#__PURE__*/ React.createElement(
          "span",
          { className: "conference-item-name" },
          item.file.name,
        ),
      ),
      /*#__PURE__*/ React.createElement(
        "p",
        { className: "empty-note" },
        item.status === "indexado"
          ? "Incluído na base documental — já aparece no perfil da base correspondente (ou no nível corporativo) e no Dashboard."
          : 'Enviado para a fila "Necessita de conferência" — um administrador precisa revisar e completar a classificação.',
      ),
      item.assetIssue &&
        /*#__PURE__*/ React.createElement(
          "p",
          {
            className: "empty-note",
            style: { color: "var(--vermelho, #b3261e)" },
          },
          assetIssueMessage(item.assetIssue),
        ),
    );
  } // status "analisado": resultado real da análise, pronta para revisão/edição.
  const cnpjsEncontrados = item.analise
    ? [
        ...new Set([
          ...(item.analise.filenameEv.cnpjs || []),
          ...(item.analise.contentEv.cnpjs || []),
        ]),
      ]
    : [];
  return /*#__PURE__*/ React.createElement(
    "div",
    {
      className: "conference-item",
      style: {
        borderLeftColor:
          decisao?.tipo === "classificado"
            ? "var(--verde)"
            : "var(--laranja, #b06a00)",
      },
    },
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "conference-item-head" },
      decisao?.tipo === "classificado"
        ? /*#__PURE__*/ React.createElement(CheckCircle2, { size: 15 })
        : /*#__PURE__*/ React.createElement(AlertTriangle, { size: 15 }),
      /*#__PURE__*/ React.createElement(
        "span",
        { className: "conference-item-name" },
        item.file.name,
      ),
      /*#__PURE__*/ React.createElement(ConferenciaBadge, {
        confianca: decisao?.confianca,
      }),
    ),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "classify-info-row" },
      /*#__PURE__*/ React.createElement("span", null, "CNPJ encontrado"),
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
      {
        className: "conference-item-motivo",
        style: {
          color: decisao?.tipo === "classificado" ? "#1B6B3E" : "#7a5400",
          background:
            decisao?.tipo === "classificado"
              ? "rgba(107,254,156,0.10)"
              : "rgba(255,193,7,0.12)",
        },
      },
      /*#__PURE__*/ React.createElement(HelpCircle, { size: 13 }),
      " ",
      decisao?.motivo || "Revise/complete os campos abaixo antes de confirmar.",
    ),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "classify-suggestion-grid", style: { marginTop: 10 } },
      /*#__PURE__*/ React.createElement(
        "label",
        null,
        /*#__PURE__*/ React.createElement("span", null, "Categoria"),
        /*#__PURE__*/ React.createElement(
          "select",
          {
            value: categoria || "",
            onChange: (e) => {
              const novaCategoria = e.target.value || null;
              setCategoria(novaCategoria);
              if (novaCategoria !== "seguros") setSubcategoria(null);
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
              const novaAbrangencia = e.target.value || null;
              setAbrangencia(novaAbrangencia);
              if (
                categoria &&
                !categoriasParaAbrangencia(novaAbrangencia).some(
                  (c) => c.key === categoria,
                )
              ) {
                setCategoria(null);
                setSubcategoria(null);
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
    ),
    !podeConfirmar &&
      /*#__PURE__*/ React.createElement(
        "p",
        { className: "classify-warning" },
        /*#__PURE__*/ React.createElement(AlertTriangle, { size: 13 }),
        " Indique categoria E abrangência (com a(s) base(s) quando aplicável) para indexar diretamente — ou envie para a fila de conferência.",
      ),
    decisao?.evidenciaUsada?.length > 0 &&
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "classify-evidencias", style: { marginTop: 8 } },
        /*#__PURE__*/ React.createElement(
          "h4",
          null,
          "Evidências usadas nesta análise",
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
      { className: "doc-card-actions", style: { marginTop: 10 } },
      /*#__PURE__*/ React.createElement(
        "button",
        {
          className: "doc-view-btn",
          disabled: !podeConfirmar || busy,
          onClick: handleConfirmar,
        },
        busy
          ? /*#__PURE__*/ React.createElement(Loader2, {
              size: 13,
              className: "spin",
            })
          : /*#__PURE__*/ React.createElement(CheckCircle2, { size: 13 }),
        " Confirmar e indexar",
      ),
      /*#__PURE__*/ React.createElement(
        "button",
        {
          className: "mini-download-btn",
          disabled: busy,
          onClick: onConferencia,
        },
        /*#__PURE__*/ React.createElement(AlertTriangle, { size: 13 }),
        " Enviar para conferência",
      ),
      /*#__PURE__*/ React.createElement(
        "button",
        {
          className: "filters-clear-btn filters-clear-inline",
          onClick: onRemove,
        },
        "Remover da lista",
      ),
    ),
  );
}
function AddDocumentView({ companies, onNotify }) {
  const [pending, setPending] = useState([]); // { id, file, status, hash, analise, dup, erro, assetId, assetIssue }
  const inputRef = useRef(null);
  const [canPersistFiles, setCanPersistFiles] = useState(null); // null=verificando; true/false depois
  useEffect(() => {
    let cancelled = false;
    getAssetsCapability().then((assets) => {
      if (!cancelled) setCanPersistFiles(!!assets);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  async function handleFiles(fileList) {
    const arr = [...fileList];
    for (const file of arr) {
      const id = `up-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      setPending((prev) => [{ id, file, status: "analisando" }, ...prev]);
      try {
        const bytes = await file.arrayBuffer();
        const hash = await sha256Hex(bytes);
        const dup = findDuplicateByHash(companies, hash);
        if (dup) {
          setPending((prev) =>
            prev.map((p) =>
              p.id === id ? { ...p, status: "duplicado", hash, dup } : p,
            ),
          );
          continue;
        } // Registra o arquivo real (bytes) em memória ANTES de classificar —
        // assim Visualizar/Baixar continuam funcionando nesta sessão mesmo
        // que o item seja depois enviado para a fila de conferência.
        registerUploadedFile(id, file); // NOVO: tenta salvar o arquivo real de forma DEFINITIVA (capability
        // "assets") — sem isso, Visualizar/Baixar só funcionariam nesta mesma
        // sessão/aba, nunca para outras pessoas depois do portal publicado.
        const assetResult = await tryPersistUploadedFile(file);
        const analise = await classificarArquivoUpload(file, companies);
        setPending((prev) =>
          prev.map((p) =>
            p.id === id
              ? {
                  ...p,
                  status: "analisado",
                  hash,
                  analise,
                  assetId: assetResult.ok ? assetResult.assetId || null : null,
                  driveFileId: assetResult.ok
                    ? assetResult.driveFileId || null
                    : null,
                  assetIssue: assetResult.ok ? null : assetResult.reason,
                }
              : p,
          ),
        );
      } catch (e) {
        setPending((prev) =>
          prev.map((p) =>
            p.id === id ? { ...p, status: "erro", erro: e.message } : p,
          ),
        );
      }
    }
  }
  async function handleIndexar(item, overrides) {
    const { file, hash } = item;
    const categoriaLabel =
      CATEGORIES.find((c) => c.key === overrides.categoria)?.label ||
      overrides.categoria;
    const empresaObj = overrides.companyId
      ? (companies || []).find((c) => c.id === overrides.companyId)
      : null;
    const empresaLabel = empresaObj
      ? empresaObj.tipo === "Matriz"
        ? "Matriz"
        : `Filial ${empresaObj.id}`
      : "Empresa — Grupoprima Logística";
    const record = buildConfirmedDocRecord({
      id: item.id,
      driveFileId: item.driveFileId || null,
      assetId: item.assetId || null,
      nomeOriginal: file.name,
      mimeType: file.type,
      tamanho: file.size ? `${Math.round(file.size / 1024)} KB` : null,
      categoria: overrides.categoria,
      subcategoria: overrides.subcategoria || null,
      tipoSugerido: overrides.tipo,
      versaoSugerida: item.analise?.decisao?.versaoSugerida || null,
      companyId: overrides.companyId,
      abrangencia: overrides.abrangencia,
      estabelecimentosRelacionados: overrides.estabelecimentosRelacionados,
      numero: overrides.numero ?? item.analise?.decisao?.numero ?? null,
      orgao: overrides.orgao ?? item.analise?.decisao?.orgao ?? null,
      emissao:
        overrides.dataEmissao ?? item.analise?.decisao?.dataEmissao ?? null,
      validade:
        overrides.dataValidade ?? item.analise?.decisao?.dataValidade ?? null,
      origem: "upload_manual",
      confianca: item.analise?.decisao?.confianca || "media",
      camposNaoIdentificados: overrides.tipo
        ? []
        : ["tipo específico do documento"],
      conteudoHash: hash,
    });
    const db = await getDb();
    if (db)
      await db
        .collection("documentos_confirmados")
        .doc(record.id)
        .set(record)
        .catch(() => {});
    logDocumentAction("adicionou_documento", {
      documento: file.name,
      categoria: categoriaLabel,
      empresa: empresaLabel,
      abrangencia:
        ABRANGENCIAS.find((a) => a.key === overrides.abrangencia)?.label ||
        overrides.abrangencia,
    });
    const avisoArmazenamento = item.assetIssue
      ? " " + assetIssueMessage(item.assetIssue)
      : "";
    onNotify?.(
      `"${file.name}" classificado e incluído (${categoriaLabel} — ${empresaLabel}).${avisoArmazenamento}`,
      item.assetIssue ? "error" : "info",
    );
    setPending((prev) =>
      prev.map((p) => (p.id === item.id ? { ...p, status: "indexado" } : p)),
    );
  }
  async function handleEnviarParaConferencia(item) {
    const { file, hash, analise } = item;
    const decisao = analise?.decisao || {};
    const queueItem = {
      id: item.id,
      driveFileId: item.driveFileId || null,
      assetId: item.assetId || null,
      nomeOriginal: file.name,
      mimeType: file.type,
      tamanho: file.size
        ? `${Math.round(file.size / 1024)} KB`
        : "tamanho não informado",
      possivelCategoria: decisao.categoriaSugerida || null,
      possivelTipo: decisao.tipoSugerido || null,
      possivelSubcategoria: decisao.subcategoriaSugerida || null,
      versaoSugerida: decisao.versaoSugerida || null,
      historicoDetectado: decisao.historicoDetectado || null,
      razaoSocialMencionada: decisao.razaoSocialMencionada || null,
      numero: decisao.numero || null,
      orgao: decisao.orgao || null,
      dataEmissao: decisao.dataEmissao || null,
      dataValidade: decisao.dataValidade || null,
      empresaSugerida: decisao.empresaSugerida
        ? decisao.empresaSugerida.tipo === "Matriz"
          ? "Matriz"
          : `Filial ${decisao.empresaSugerida.id}`
        : null,
      empresaSugeridaId: decisao.empresaSugerida
        ? decisao.empresaSugerida.id
        : null,
      abrangencia: decisao.abrangencia || null,
      estabelecimentosRelacionados: decisao.estabelecimentosRelacionados || [],
      motivo:
        decisao.motivo ||
        'Enviado manualmente para conferência a partir de "Adicionar documentação".',
      caso: decisao.caso || null,
      confianca: decisao.confianca || "baixa",
      evidenciaUsada: decisao.evidenciaUsada || [],
      sugerirOcr: !!decisao.sugerirOcr,
      folderPathArr: [],
      caminhoNaPasta: "(enviado diretamente via Adicionar documentação)",
      detectadoEm: new Date().toLocaleDateString("pt-BR"),
      status: "pendente",
      origem: "upload_manual",
      conteudoHash: hash,
    };
    const db = await getDb();
    if (db)
      await db
        .collection("conference_queue")
        .doc(queueItem.id)
        .set(queueItem)
        .catch(() => {});
    logDocumentAction("enviou_documento_para_conferencia", {
      documento: file.name,
      motivo: queueItem.motivo,
    });
    {
      const avisoArmazenamento = item.assetIssue
        ? " " + assetIssueMessage(item.assetIssue)
        : "";
      onNotify?.(
        `"${file.name}" enviado para a fila "Necessita de conferência".${avisoArmazenamento}`,
        item.assetIssue ? "error" : "info",
      );
    }
    setPending((prev) =>
      prev.map((p) => (p.id === item.id ? { ...p, status: "conferencia" } : p)),
    );
  }
  function handleRemove(id) {
    setPending((prev) => prev.filter((p) => p.id !== id));
  }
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
          "Adicionar documentação",
        ),
        /*#__PURE__*/ React.createElement(
          "p",
          { className: "lede" },
          "Envie um ou mais arquivos diretamente do seu dispositivo. Cada arquivo é analisado — nome, pasta (quando aplicável) e conteúdo real, quando necessário — e cruzado com o CNPJ/razão social das bases cadastradas antes de decidir onde ele deve ficar. O Google Drive não é usado nesta tela.",
        ),
      ),
    ),
    canPersistFiles === false &&
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "alert-row alert-amber", style: { marginBottom: 14 } },
        /*#__PURE__*/ React.createElement(AlertTriangle, { size: 16 }),
        /*#__PURE__*/ React.createElement(
          "span",
          null,
          "Esta sessão não tem permissão de edição sobre o portal publicado: os arquivos enviados aqui ficarão disponíveis para Ver/Baixar somente nesta aba, enquanto ela estiver aberta — nunca para outras pessoas, nem depois de fechar a página. Para que fiquem disponíveis para toda a empresa, envie pela sessão/conta que publicou o portal.",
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
      /*#__PURE__*/ React.createElement(UploadCloud, { size: 22 }),
      /*#__PURE__*/ React.createElement(
        "span",
        null,
        "Arraste arquivos aqui ou clique para selecionar",
      ),
      /*#__PURE__*/ React.createElement("input", {
        ref: inputRef,
        type: "file",
        multiple: true,
        hidden: true,
        onChange: (e) => {
          handleFiles(e.target.files);
          e.target.value = "";
        },
      }),
    ),
    pending.length === 0
      ? /*#__PURE__*/ React.createElement(
          "p",
          { className: "empty-note", style: { marginTop: 14 } },
          "Nenhum arquivo enviado nesta sessão ainda.",
        )
      : /*#__PURE__*/ React.createElement(
          "div",
          { className: "conference-list", style: { marginTop: 16 } },
          pending.map(
            (
              item /*#__PURE__*/, // A key muda quando `analise` chega (mesmo item.id) para forçar
            ) =>
              // uma remontagem — o estado local do card (categoria/abrangência
              // etc.) é inicializado a partir de `item.analise.decisao`, que
              // só existe DEPOIS do status "analisando"; sem isso os campos
              // ficariam sempre vazios (useState só roda o inicializador uma
              // vez, na primeira montagem, não a cada nova prop).
              React.createElement(AddDocumentResultCard, {
                key: item.id + (item.analise ? "-pronto" : ""),
                item: item,
                companies: companies,
                onIndexar: (overrides) => handleIndexar(item, overrides),
                onConferencia: () => handleEnviarParaConferencia(item),
                onRemove: () => handleRemove(item.id),
              }),
          ),
        ),
  );
}
