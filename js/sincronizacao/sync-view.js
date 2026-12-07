/* js/sincronizacao/sync-view.js — Tela de sincronização com o Google Drive. */
function SyncView({ companies, onNotify }) {
  const [state, setState] = useState("idle"); // idle | working | done | error | unavailable
  const [lastSync, setLastSync] = useState(null);
  const [result, setResult] = useState(null);
  const [progresso, setProgresso] = useState(null); // { atual, total } — feedback durante a leitura de conteúdo
  const knownDriveIds = useMemo(() => {
    const ids = new Set();
    companies.forEach((c) =>
      c.documentos.forEach((d) => {
        if (d.arquivo?.driveFileId) ids.add(d.arquivo.driveFileId);
      }),
    );
    CONFERENCE_QUEUE_SEED.forEach((it) => ids.add(it.driveFileId));
    return ids;
  }, [companies]);
  /** knownDriveFiles: um mapa driveFileId → registro já indexado (não só um
   *  Set de ids como `knownDriveIds`, mantido acima por compatibilidade) —
   *  usado para reconhecer não só arquivos NOVOS na pasta oficial, mas
   *  também arquivos JÁ conhecidos cujo conteúdo foi alterado no Drive
   *  desde a última sincronização (`modifiedTime` mudou), conforme pedido
   *  explicitamente pela usuária ("também deve considerar documentos
   *  atualizados e suas respectivas versões"). Documentos que nunca foram
   *  sincronizados (sem `driveModifiedTime` salvo — ex.: registros antigos)
   *  nunca são tratados como "atualizados" só por não terem essa data —
   *  ficam como estão até uma nova alteração real ser detectada. */
  const knownDriveFiles = useMemo(() => {
    const map = new Map();
    companies.forEach((c) =>
      c.documentos.forEach((d) => {
        if (d.arquivo?.driveFileId) map.set(d.arquivo.driveFileId, d);
      }),
    );
    return map;
  }, [companies]);
  async function handleSync() {
    setState("working");
    setProgresso(null);
    // Backend próprio (Cloud Run): tentado PRIMEIRO — createProxyMcpAdapter
    // e listDriveFilesViaProxy já existiam prontos para isso (mesmo formato
    // que crawlDriveFolder/mcp produzem), mas handleSync nunca chegava a
    // usá-los e exigia window.claude direto — por isso a sincronização
    // nunca funcionava fora do Artifact. Corrigido aqui: funciona em
    // qualquer hospedagem, inclusive fora do claude.ai; o conector "mcp" do
    // claude.ai continua como alternativa, só quando o backend não estiver
    // configurado/disponível agora.
    let mcp = null;
    let files = null;
    if (DRIVE_PROXY_URL) {
      try {
        files = await listDriveFilesViaProxy();
        mcp = createProxyMcpAdapter();
      } catch (e) {
        files = null;
        mcp = null;
      }
    }
    if (!files) {
      if (!window.claude || typeof window.claude.use !== "function") {
        setState("unavailable");
        return;
      }
      mcp = await window.claude.use("mcp").catch(() => null);
      if (!mcp) {
        setState("unavailable");
        return;
      }
    }
    try {
      if (!files) files = await crawlDriveFolder(mcp, DRIVE_ROOT_FOLDER_ID);
      // Redundante com o filtro já aplicado dentro de listDriveFilesViaProxy
      // quando `files` veio de lá (idempotente) — mas essencial pro caminho
      // alternativo via crawlDriveFolder/mcp, que não passa por aquela
      // função e por isso não seria filtrado sem esta linha.
      files = (files || []).filter(
        (f) => !isArquivoDeHomologacao(f) && !isArquivoDeEnvioLote(f) && !isArquivoDeAreaInternaDoPortal(f),
      );
      // Arquivos excluídos manualmente do portal (ver
      // ARQUIVOS_EXCLUIDOS_COLLECTION/registrarArquivoExcluido) nunca
      // voltam numa sincronização futura — pedido explícito da Iasmin,
      // 2026-09-21.
      const dbParaExclusoes = await getDb().catch(() => null);
      const excluidosSync = await fetchArquivosExcluidos(dbParaExclusoes);
      if (excluidosSync.ids.size > 0 || excluidosSync.chaves.size > 0) {
        files = files.filter((f) => !arquivoFoiExcluido(f, excluidosSync));
      }
      let filaPorId = new Map();
      if (dbParaExclusoes) {
        try {
          const snapFila = await dbParaExclusoes.collection("conference_queue").get();
          filaPorId = mapaFilaConferenciaPorDriveId(snapFila.docs.map((d) => d.data()));
        } catch (e) {
          /* sem a fila, segue como antes */
        }
      }
      const novos = files.filter((f) => !knownDriveIds.has(f.id) && !arquivoJaTratadoNaFila(f, filaPorId)); // atualizados: arquivo já indexado antes, mas cujo `modifiedTime` real no
      // Drive é diferente do salvo na última sincronização — sinal real de
      // conteúdo alterado (nunca presumido só pela passagem do tempo).
      const atualizados = files.filter((f) => {
        const conhecido = knownDriveFiles.get(f.id);
        return (
          conhecido &&
          conhecido.driveModifiedTime &&
          f.modifiedTime &&
          f.modifiedTime !== conhecido.driveModifiedTime
        );
      });
      const paraProcessar = [
        ...novos.map((f) => ({ file: f, atualizacaoDe: null })),
        ...atualizados.map((f) => ({
          file: f,
          atualizacaoDe: knownDriveFiles.get(f.id),
        })),
      ];
      const classificados = [];
      const paraConferencia = [];
      for (let i = 0; i < paraProcessar.length; i++) {
        const { file: f, atualizacaoDe } = paraProcessar[i];
        setProgresso({ atual: i + 1, total: paraProcessar.length });
        const analise = await classificarArquivo(
          mcp,
          f,
          f.folderPath,
          companies,
        );
        const { decisao } = analise;
        if (decisao.tipo === "classificado") {
          classificados.push({
            file: f,
            decisao,
            validacao: analise.validacao,
            atualizacaoDe,
          });
        } else {
          paraConferencia.push({
            id: `conf-sync-${f.id}`,
            driveFileId: f.id,
            driveModifiedTime: f.modifiedTime || null,
            atualizacaoDe: atualizacaoDe ? atualizacaoDe.id : null,
            nomeOriginal: f.title,
            mimeType: f.mimeType,
            tamanho: f.fileSize
              ? `${Math.round(Number(f.fileSize) / 1024)} KB`
              : "tamanho não informado",
            possivelCategoria: decisao.categoriaSugerida,
            possivelTipo: decisao.tipoSugerido || null,
            possivelSubcategoria: decisao.subcategoriaSugerida || null,
            versaoSugerida: decisao.versaoSugerida || null,
            historicoDetectado: decisao.historicoDetectado || null,
            razaoSocialMencionada: decisao.razaoSocialMencionada || null,
            empresaSugerida: decisao.empresaSugerida
              ? decisao.empresaSugerida.tipo === "Matriz"
                ? "Matriz"
                : `Filial ${decisao.empresaSugerida.id}`
              : null,
            empresaSugeridaId: decisao.empresaSugerida
              ? decisao.empresaSugerida.id
              : null,
            abrangencia: decisao.abrangencia || null,
            estabelecimentosRelacionados:
              decisao.estabelecimentosRelacionados || [],
            motivo: decisao.motivo,
            caso: decisao.caso,
            confianca: decisao.confianca,
            evidenciaUsada: decisao.evidenciaUsada,
            sugerirOcr: !!decisao.sugerirOcr,
            folderPathArr: f.folderPath || [],
            caminhoNaPasta:
              (f.folderPath || []).join(" → ") || "(raiz da pasta oficial)",
            detectadoEm: new Date().toLocaleDateString("pt-BR"),
            status: "pendente",
          });
        }
      }
      const now = new Date();
      setLastSync(now);
      setResult({
        totalNaPasta: files.length,
        novos: novos.length,
        atualizados: atualizados.length,
        classificados,
        paraConferencia,
      });
      const db = await getDb();
      if (db) {
        for (const item of paraConferencia)
          await db
            .collection("conference_queue")
            .doc(item.id)
            .set(item)
            .catch(() => {}); // Persiste os classificados automaticamente na coleção
        // "documentos_confirmados" — é isso que faz o arquivo aparecer no
        // perfil da empresa e nos indicadores do Dashboard sem precisar
        // enviar o arquivo no chat (useDerived mescla essa coleção).
        for (const {
          file: f,
          decisao,
          atualizacaoDe,
        } of classificados) {
          const record = buildConfirmedDocRecord({
            driveFileId: f.id,
            nomeOriginal: f.title,
            mimeType: f.mimeType,
            tamanho: f.fileSize
              ? `${Math.round(Number(f.fileSize) / 1024)} KB`
              : null,
            categoria: decisao.categoriaSugerida,
            subcategoria: decisao.subcategoriaSugerida,
            tipoSugerido: decisao.tipoSugerido,
            versaoSugerida: decisao.versaoSugerida,
            companyId: decisao.empresaSugerida
              ? decisao.empresaSugerida.id
              : null,
            abrangencia: decisao.abrangencia,
            estabelecimentosRelacionados: decisao.estabelecimentosRelacionados,
            numero: decisao.numero,
            orgao: decisao.orgao,
            emissao: decisao.dataEmissao,
            validade: decisao.dataValidade,
            origem: "sincronizacao_automatica",
            confianca: decisao.confianca,
            camposNaoIdentificados: decisao.camposNaoIdentificados,
            driveModifiedTime: f.modifiedTime || null,
          }); // Documento ATUALIZADO no Drive (mesmo driveFileId, `modifiedTime`
          // diferente): antes de sobrescrever o registro canônico
          // (`db-${driveFileId}`), arquiva uma cópia da versão anterior sob
          // um id próprio — assim ela continua aparecendo no histórico de
          // versões da mesma família (`docFamily`) em vez de ser perdida.
          // Nunca toca no arquivo físico no Drive, só no índice do portal.
          // Arquivo que veio de "Atualizar documento": o registro novo mantém o vínculo com a
          // versão anterior e a mesma família (nunca é reclassificado como documento solto).
          if (atualizacaoDe && (atualizacaoDe.substituiDocumentoId || atualizacaoDe.atualizadoEm)) {
            ["substituiDocumentoId", "atualizadoPor", "atualizadoEm", "observacaoAtualizacao", "docFamily", "familyLabel"].forEach((k) => {
              if (atualizacaoDe[k] !== undefined) record[k] = atualizacaoDe[k];
            });
          }
          if (atualizacaoDe) {
            const idArquivada = `${atualizacaoDe.id}-arquivada-${Date.now()}`;
            await db
              .collection("documentos_confirmados")
              .doc(idArquivada)
              .set({ ...atualizacaoDe, id: idArquivada, flag: "versao_anterior" })
              .catch(() => {});
          }
          await db
            .collection("documentos_confirmados")
            .doc(record.id)
            .set(record)
            .catch(() => {});
        }
      }
      logDocumentAction("sincronizou_documentos", {
        total: files.length,
        novos: novos.length,
        atualizados: atualizados.length,
        conferencia: paraConferencia.length,
        confirmados: classificados.length,
      });
      setState("done");
    } catch (e) {
      const code = e && e.code;
      if (
        code === "needs_reauth" ||
        code === "server_not_connected" ||
        code === "not_granted" ||
        code === "capability_disabled" ||
        code === "blocked_by_policy" ||
        code === "selection_required"
      ) {
        setState("unavailable");
      } else {
        setState("error");
        onNotify?.(
          "Não foi possível concluir a sincronização com o Google Drive agora.",
          "error",
        );
      }
    } finally {
      setProgresso(null);
    }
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
          "Sincronização com o Google Drive",
        ),
        /*#__PURE__*/ React.createElement(
          "p",
          { className: "lede" },
          'Relê a estrutura real da pasta oficial "',
          DRIVE_ROOT_FOLDER_NAME,
          '" no Google Drive — e apenas dela — analisando nome, pasta e conteúdo de cada arquivo novo antes de classificar.',
          lastSync &&
            /*#__PURE__*/ React.createElement(
              React.Fragment,
              null,
              " Última sincronização: ",
              lastSync.toLocaleDateString("pt-BR"),
              " — ",
              lastSync.toLocaleTimeString("pt-BR", {
                hour: "2-digit",
                minute: "2-digit",
              }),
              ".",
            ),
        ),
      ),
      /*#__PURE__*/ React.createElement(
        "button",
        {
          className: "chat-toggle",
          onClick: handleSync,
          disabled: state === "working",
        },
        state === "working"
          ? /*#__PURE__*/ React.createElement(Loader2, {
              size: 14,
              className: "spin",
            })
          : /*#__PURE__*/ React.createElement(FolderOpen, { size: 14 }),
        state === "working"
          ? progresso
            ? `Analisando ${progresso.atual}/${progresso.total}...`
            : "Sincronizando..."
          : "Sincronizar agora",
      ),
    ),
    state === "unavailable" &&
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "alert-row alert-amber" },
        /*#__PURE__*/ React.createElement(AlertTriangle, { size: 16 }),
        /*#__PURE__*/ React.createElement(
          "span",
          null,
          "Conecte o Google Drive em claude.ai → Configurações → Conectores para sincronizar.",
        ),
      ),
    state === "error" &&
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "alert-row alert-amber" },
        /*#__PURE__*/ React.createElement(AlertTriangle, { size: 16 }),
        /*#__PURE__*/ React.createElement(
          "span",
          null,
          "Não foi possível concluir a sincronização agora. Tente novamente em alguns instantes.",
        ),
      ),
    state === "done" &&
      result &&
      /*#__PURE__*/ React.createElement(
        "section",
        { className: "section-block" },
        /*#__PURE__*/ React.createElement(
          "h3",
          null,
          "Resultado da última sincronização",
        ),
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "kpi-grid kpi-grid-5" },
          /*#__PURE__*/ React.createElement(KpiCard, {
            icon: FolderOpen,
            label: "Arquivos na pasta oficial",
            value: result.totalNaPasta,
          }),
          /*#__PURE__*/ React.createElement(KpiCard, {
            icon: FileSearch,
            label: "Arquivos novos",
            value: result.novos,
            tone: result.novos > 0 ? "accent" : "default",
          }),
          /*#__PURE__*/ React.createElement(KpiCard, {
            icon: GitCompare,
            label: "Arquivos atualizados",
            value: result.atualizados || 0,
            tone: result.atualizados > 0 ? "accent" : "default",
          }),
          /*#__PURE__*/ React.createElement(KpiCard, {
            icon: CheckCircle2,
            label: "Classificados automaticamente",
            value: result.classificados.length,
          }),
          /*#__PURE__*/ React.createElement(KpiCard, {
            icon: AlertTriangle,
            label: "Enviados para conferência",
            value: result.paraConferencia.length,
            tone: result.paraConferencia.length > 0 ? "accent" : "default",
          }),
        ),
        result.novos === 0 &&
          (result.atualizados || 0) === 0 &&
          /*#__PURE__*/ React.createElement(
            "p",
            { className: "empty-note" },
            "Nenhum arquivo novo ou atualizado desde a última verificação — o índice do portal já reflete a pasta oficial do Drive.",
          ),
        result.classificados.length > 0 &&
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "conference-list", style: { marginTop: 14 } },
            result.classificados.map(({ file, decisao, atualizacaoDe }) =>
              /*#__PURE__*/ React.createElement(
                "div",
                {
                  key: file.id,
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
                    file.title,
                  ),
                  atualizacaoDe &&
                    /*#__PURE__*/ React.createElement(
                      "span",
                      {
                        className: "confianca-badge confianca-media",
                        style: { display: "inline-flex", gap: 3 },
                      },
                      /*#__PURE__*/ React.createElement(GitCompare, {
                        size: 11,
                      }),
                      " nova versão",
                    ),
                  /*#__PURE__*/ React.createElement(ConferenciaBadge, {
                    confianca: decisao.confianca,
                  }),
                ),
                /*#__PURE__*/ React.createElement(
                  "div",
                  { className: "conference-item-grid" },
                  /*#__PURE__*/ React.createElement("span", null, "Categoria"),
                  /*#__PURE__*/ React.createElement(
                    "span",
                    null,
                    CATEGORIES.find((c) => c.key === decisao.categoriaSugerida)
                      ?.label || decisao.categoriaSugerida,
                  ),
                  /*#__PURE__*/ React.createElement(
                    "span",
                    null,
                    "Abrangência",
                  ),
                  /*#__PURE__*/ React.createElement(
                    "span",
                    null,
                    ABRANGENCIAS.find((a) => a.key === decisao.abrangencia)
                      ?.label || "—",
                  ),
                  /*#__PURE__*/ React.createElement("span", null, "Base"),
                  /*#__PURE__*/ React.createElement(
                    "span",
                    null,
                    decisao.empresaSugerida
                      ? decisao.empresaSugerida.tipo === "Matriz"
                        ? "Matriz"
                        : `Filial ${decisao.empresaSugerida.id} — ${decisao.empresaSugerida.municipio}`
                      : "Empresa — Grupoprima Logística",
                  ),
                  decisao.camposNaoIdentificados &&
                    decisao.camposNaoIdentificados.length > 0 &&
                    /*#__PURE__*/ React.createElement(
                      React.Fragment,
                      null,
                      /*#__PURE__*/ React.createElement(
                        "span",
                        null,
                        "Não identificado",
                      ),
                      /*#__PURE__*/ React.createElement(
                        "span",
                        null,
                        decisao.camposNaoIdentificados.join(", "),
                      ),
                    ),
                ),
                /*#__PURE__*/ React.createElement(
                  "div",
                  {
                    className: "conference-item-motivo",
                    style: {
                      color: "#1B6B3E",
                      background: "rgba(107,254,156,0.10)",
                    },
                  },
                  /*#__PURE__*/ React.createElement(CheckCircle2, { size: 13 }),
                  " ",
                  decisao.motivo,
                ),
              ),
            ),
          ),
        /*#__PURE__*/ React.createElement(
          "p",
          { className: "empty-note", style: { marginTop: 10 } },
          result.classificados.length > 0
            ? 'Os itens "classificados automaticamente" já foram incluídos nos perfis das bases correspondentes (aba Empresas / Dashboard) — não é necessário enviar esses arquivos aqui. Os "enviados para conferência" ficam na fila de conferência até serem revisados.'
            : 'Os itens "enviados para conferência" ficam na fila de conferência até serem revisados.',
        ),
      ),
  );
}
