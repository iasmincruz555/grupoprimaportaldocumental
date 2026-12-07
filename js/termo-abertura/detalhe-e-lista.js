/* js/termo-abertura/detalhe-e-lista.js — Termo de Abertura de Projeto: detalhe e lista (FinanceiroView). */
function FinDetalheView({ item, currentUser, onBack, onExecutar, onExcluir, onSalvarTap, onView, onNotify }) {
  const [modal, setModal] = useState(null);
  const [novoStatus, setNovoStatus] = useState("");
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false);
  // Termo de Abertura de Projeto: rascunho da etapa aberta + salvamento automático
  // (700 ms após a última digitação; também ao trocar de etapa e ao sair da tela).
  const [tapAberta, setTapAberta] = useState(null);
  const [tapDraft, setTapDraft] = useState(null);
  const [tapSalvo, setTapSalvo] = useState(true);
  const tapTimerRef = useRef(null);
  const tapRef = useRef({ chave: null, valores: null, item });
  const salvarTapRef = useRef(onSalvarTap);
  tapRef.current.item = item;
  salvarTapRef.current = onSalvarTap;
  function tapPersistir(chave, valores) {
    if (!chave || !valores) return;
    const atual = tapEfetivo(tapRef.current.item, chave);
    if (JSON.stringify(atual) !== JSON.stringify(valores)) salvarTapRef.current?.(tapRef.current.item.id, chave, valores);
    setTapSalvo(true);
  }
  useEffect(
    () => () => {
      clearTimeout(tapTimerRef.current);
      tapPersistir(tapRef.current.chave, tapRef.current.valores);
    },
    [],
  );
  function tapAbrir(chave) {
    clearTimeout(tapTimerRef.current);
    tapPersistir(tapRef.current.chave, tapRef.current.valores);
    if (tapAberta === chave) {
      tapRef.current.chave = null;
      tapRef.current.valores = null;
      setTapAberta(null);
      setTapDraft(null);
      return;
    }
    const v = { ...tapEfetivo(item, chave) };
    tapRef.current.chave = chave;
    tapRef.current.valores = v;
    setTapAberta(chave);
    setTapDraft(v);
    setTapSalvo(true);
  }
  function tapAlterar(v) {
    tapRef.current.valores = v;
    setTapDraft(v);
    setTapSalvo(false);
    clearTimeout(tapTimerRef.current);
    const chave = tapAberta;
    tapTimerRef.current = setTimeout(() => tapPersistir(chave, tapRef.current.valores), 700);
  }
  const itemEfetivo = tapAberta && tapDraft ? { ...item, tap: { ...(item.tap || {}), [tapAberta]: tapDraft } } : item;
  const resumoTap = tapResumo(itemEfetivo);
  const operar = can(currentUser, "financeiroOperar");
  const admin = can(currentUser, "financeiroAdmin");
  const concluido = item.status === "concluido";
  const emPendencia = item.status === "pendencia";
  const respostas = item.respostas || [];
  const encaminhamentos = item.encaminhamentos || [];
  // Etapas já cumpridas (o retângulo da etapa deixa de ficar verde): 1 = há ao
  // menos uma resposta anexada; 2 = já encaminhado ao Financeiro; 3 = registro
  // concluído. Registro concluído encerra todas as etapas.
  const feito1 = respostas.length > 0 || concluido;
  const feito2 = encaminhamentos.length > 0 || concluido;
  const feito3 = concluido;
  const opcoesStatus = Object.keys(FIN_STATUS_META).filter((k) => k !== item.status && k !== "pendencia");
  function executar(chave, args) {
    const res = onExecutar(item.id, chave, args);
    if (res.ok) setModal(null);
    return res;
  }
  function dado(rotulo, valor, larga, ehEmail) {
    return finEl(
      "div",
      { className: "fin-dado" + (larga ? " fin-dado-larga" : ""), key: rotulo },
      finEl("span", { className: "fin-dado-rotulo" }, rotulo),
      finEl("span", { className: "fin-dado-valor" }, typeof valor === "string" ? (ehEmail ? finEmailsEl(valor) : valor || "—") : valor || "—"),
    );
  }
  const modeloUsado = item.modeloVersao ? `Versão ${item.modeloVersao}` : null;
  const modeloAtualVersao = finModeloAtual().versao;
  return finEl(
    "div",
    { className: "view view-wide" },
    finEl("button", { className: "back-btn", onClick: onBack }, finEl(ArrowLeft, { size: 15 }), " Voltar ao Termo de Abertura de Projeto"),
    finEl(TapSecao, {
      cliente: item.cliente,
      resumo: resumoTap,
      aberta: tapAberta,
      draft: tapDraft,
      editavel: operar,
      salvo: tapSalvo,
      onAbrir: tapAbrir,
      onAlterar: tapAlterar,
      onBaixarModelo: operar ? () => finBaixarModelo({ onNotify }) : null,
      intermedio: finEl(
        "div",
        { className: "tap-solic", "data-testid": "tap-solic" },
        finEl(
          "div",
          { className: "tap-solic-linha" },
          finEl(
            "div",
            { className: "tap-solic-info" },
            finEl("div", { className: "tap-solic-nome" }, item.cliente),
            finEl(
              "div",
              { className: "tap-solic-meta" },
              "Consultor: ",
              item.consultor?.nome,
              item.consultor?.email ? ` (${item.consultor.email})` : "",
              " · Data de criação: ",
              formatAuditWhen(new Date(item.criadoEm)),
            ),
          ),
          admin &&
            !confirmandoExclusao &&
            finEl(
              "div",
              { className: "tap-solic-acoes" },
              finEl("button", { type: "button", className: "doc-view-btn", onClick: () => setModal("editar") }, finEl(Pencil, { size: 13 }), " Editar dados"),
              finEl("button", { type: "button", className: "doc-view-btn homolog-delete-btn", onClick: () => setConfirmandoExclusao(true) }, finEl(XCircle, { size: 13 }), " Excluir solicitação"),
            ),
        ),
        emPendencia &&
          finEl(
            "div",
            { className: "fin-pendencia-box" },
            finEl(AlertTriangle, { size: 15 }),
            finEl(
              "div",
              null,
              finEl("strong", null, "Pendência aberta"),
              finEl("div", null, item.pendencia?.motivo || "—"),
            ),
          ),
        admin &&
          confirmandoExclusao &&
          finEl(
            "div",
            { className: "doc-row-delete-confirm homolog-delete-confirm" },
            finEl("span", null, `Excluir a solicitação de abertura de cliente de "${item.cliente}"? Isso remove o registro e o histórico definitivamente (os arquivos já salvos no Drive não são apagados) e não pode ser desfeito.`),
            finEl(
              "div",
              { className: "doc-row-delete-confirm-actions" },
              finEl("button", { className: "doc-row-delete-confirm-btn", onClick: () => onExcluir(item.id) }, "Confirmar exclusão"),
              finEl("button", { className: "filters-clear-btn filters-clear-inline", onClick: () => setConfirmandoExclusao(false) }, "Cancelar"),
            ),
          ),
      ),
    }),
    finEl(
      "section",
      { className: "section-block homolog-detail-card" },
      finEl("h3", null, "Histórico"),
      finEl(
        "div",
        { className: "homolog-historico" },
        [...(item.historico || [])].reverse().map((ev, i) => {
          const d = finDescreverEvento(ev);
          return finEl(
            "div",
            { key: i, className: "homolog-historico-item" },
            ev.evento === "criada" ? finEl(Plus, { size: 14 }) : ev.evento === "pendencia_sinalizada" ? finEl(AlertTriangle, { size: 14 }) : ev.evento === "resposta_recebida" ? finEl(UploadCloud, { size: 14 }) : ev.evento === "encaminhado_financeiro" ? finEl(Send, { size: 14 }) : finEl(CheckCircle2, { size: 14 }),
            finEl(
              "div",
              null,
              finEl("div", null, d.titulo),
              d.detalhe && finEl("div", { className: "fin-historico-detalhe" }, d.detalhe),
              finEl("div", { className: "homolog-historico-when" }, formatAuditWhen(new Date(ev.at))),
            ),
          );
        }),
      ),
    ),
    modal === "resposta" && finEl(FinAnexarRespostaModal, { item, onClose: () => setModal(null), onConfirmar: (v) => executar("anexarResposta", v) }),
    modal === "encaminhar" && finEl(FinEncaminharModal, { item, onClose: () => setModal(null), onConfirmar: (v) => executar("encaminhar", v) }),
    modal === "pendencia" &&
      finEl(FinTextoModal, {
        titulo: "Sinalizar pendência",
        subtitulo: item.cliente,
        icon: finEl(AlertTriangle, { size: 16 }),
        rotulo: "O que está faltando ou precisa de retorno",
        placeholder: "Ex.: cliente não informou o prazo de pagamento",
        rotuloBotao: "Sinalizar pendência",
        onClose: () => setModal(null),
        onConfirmar: (v) => executar("sinalizarPendencia", v),
      }),
    modal === "resolver" &&
      finEl(FinTextoModal, {
        titulo: "Resolver pendência",
        subtitulo: item.cliente,
        icon: finEl(CheckCircle2, { size: 16 }),
        rotulo: "Como foi resolvida",
        dica: " (opcional)",
        placeholder: "Ex.: cliente reenviou o arquivo corrigido",
        rotuloBotao: "Resolver pendência",
        onClose: () => setModal(null),
        onConfirmar: (v) => executar("resolverPendencia", v),
      }),
    modal === "observacao" &&
      finEl(FinTextoModal, {
        titulo: "Adicionar observação",
        subtitulo: item.cliente,
        icon: finEl(FileText, { size: 16 }),
        rotulo: "Observação",
        placeholder: "Registre aqui qualquer informação relevante deste processo",
        rotuloBotao: "Registrar observação",
        onClose: () => setModal(null),
        onConfirmar: (v) => executar("observacao", v),
      }),
    modal === "editar" && finEl(FinEditarModal, { item, onClose: () => setModal(null), onConfirmar: (v) => executar("editar", v) }),
  );
}
function FinanceiroView({ currentUser, onNotify, onView }) {
  const [items, setItems] = useState([]);
  const [dbDisponivel, setDbDisponivel] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [modalNova, setModalNova] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [filtroCliente, setFiltroCliente] = useState("");
  const [filtroConsultor, setFiltroConsultor] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("");
  const [filtroFinanceiro, setFiltroFinanceiro] = useState("");
  const [filtroInicio, setFiltroInicio] = useState("");
  const [filtroFim, setFiltroFim] = useState("");
  const [soPendencias, setSoPendencias] = useState(false);
  // pendentesRef: registros com gravação em andamento — o próximo "poll" do
  // servidor pode chegar ANTES da gravação terminar e não deve apagar a
  // alteração que a pessoa acabou de fazer (nem fazer a tela "piscar" de
  // volta ao estado antigo). removidosRef: mesma ideia para exclusões.
  const pendentesRef = useRef({});
  const removidosRef = useRef({});
  const itemsRef = useRef(items);
  itemsRef.current = items;
  useEffect(() => {
    let unsubA = null;
    let cancelled = false;
    getDb().then((db) => {
      if (cancelled) return;
      if (!db) {
        setDbDisponivel(false);
        return;
      }
      setDbDisponivel(true);
      unsubA = db.collection(FIN_COLECAO_SOLICITACOES).onSnapshot(
        (snap) => {
          if (cancelled) return;
          const doServidor = snap.docs.map((d) => d.data()).filter(Boolean);
          const ids = new Set(doServidor.map((x) => x.id));
          const mesclado = doServidor.map((x) => pendentesRef.current[x.id] || x);
          Object.values(pendentesRef.current).forEach((p) => {
            if (!ids.has(p.id)) mesclado.push(p);
          });
          setItems(mesclado.filter((x) => !removidosRef.current[x.id]));
        },
        () => {},
      );
    });
    return () => {
      cancelled = true;
      if (unsubA) unsubA();
    };
  }, []);
  function persist(item) {
    pendentesRef.current[item.id] = item;
    setItems((prev) => (prev.some((it) => it.id === item.id) ? prev.map((it) => (it.id === item.id ? item : it)) : [item, ...prev]));
    return getDb()
      .then((db) => {
        if (!db) return;
        return db.collection(FIN_COLECAO_SOLICITACOES).doc(item.id).set(item).then((r) => {
          if (pendentesRef.current[item.id] === item) delete pendentesRef.current[item.id];
          // Data de criação: vale a do servidor (primeira gravação) — espelha na tela já.
          if (r && r.criadoEm && r.criadoEm !== item.criadoEm) {
            setItems((prev) => prev.map((it) => (it.id === item.id && it.criadoEm !== r.criadoEm ? { ...it, criadoEm: r.criadoEm } : it)));
          }
        });
      })
      .catch(() => {
        if (pendentesRef.current[item.id] === item) delete pendentesRef.current[item.id];
        onNotify?.("Não foi possível salvar esta alteração agora. Atualize a página e tente novamente.", "error");
      });
  }
  const visiveis = useMemo(() => finOrdenar(items.filter((it) => finPodeVerRegistro(currentUser, it))), [items, currentUser]);
  const consultores = useMemo(() => [...new Set(visiveis.map((it) => it.consultor?.nome).filter(Boolean))].sort(), [visiveis]);
  const totais = useMemo(() => finTotais(visiveis), [visiveis]);
  const filtrados = finFiltrar(visiveis, {
    cliente: filtroCliente,
    consultor: filtroConsultor,
    status: filtroStatus,
    emailFinanceiro: filtroFinanceiro,
    inicio: filtroInicio,
    fim: filtroFim,
    soPendencias,
  });
  function limparFiltros() {
    setFiltroCliente("");
    setFiltroConsultor("");
    setFiltroStatus("");
    setFiltroFinanceiro("");
    setFiltroInicio("");
    setFiltroFim("");
    setSoPendencias(false);
  }
  function aplicarResultado(res) {
    if (!res.ok) return res;
    persist(res.item);
    logDocumentAction(res.audit.action, res.audit.details);
    if (res.mensagem) onNotify?.(res.mensagem, "info");
    return res;
  }
  function handleExecutar(id, chave, args) {
    const atual = pendentesRef.current[id] || items.find((it) => it.id === id);
    const resultado = aplicarResultado(finExecutarOperacao(atual, chave, args, currentUser));
    if (resultado.ok && chave === "encaminhar") {
      // Envia o e-mail ao Financeiro (1º e-mail = destinatário, demais = cópia,
      // com observações e o arquivo da resposta em anexo). O registro já foi
      // salvo acima — falha de envio só avisa, nunca desfaz.
      enviarEmailEncaminhamentoFinanceiro(resultado.item, currentUser).then((r) => {
        if (r && r.ok) {
          onNotify?.(r.anexado === false ? "E-mail enviado ao Financeiro (sem anexo — veja a mensagem do e-mail)." : "E-mail enviado ao Financeiro com a resposta do cliente em anexo.", "info");
        } else {
          onNotify?.(`Encaminhamento registrado, mas o e-mail não foi enviado: ${(r && r.message) || "tente novamente."}`, "error");
        }
      });
    }
    return resultado;
  }
  /** handleSalvarTap: grava as respostas de UMA etapa no mesmo registro (salvamento
   *  automático da tela de detalhe). Auditoria só quando a faixa de cor da etapa
   *  ou o selo mudam — salvar a cada digitação não enche o log. */
  function handleSalvarTap(id, etapa, respostas) {
    const atual = pendentesRef.current[id] || itemsRef.current.find((it) => it.id === id);
    if (!atual || !finPodeVerRegistro(currentUser, atual) || !can(currentUser, "financeiroOperar")) return { ok: false, erro: "Sem permissão." };
    const res = finSalvarTap(atual, { etapa, respostas }, currentUser?.nome);
    if (!res.ok) {
      onNotify?.(res.erro, "error");
      return res;
    }
    persist(res.item);
    if (res.eventos.length) {
      const e = res.resumo.etapas.find((x) => x.chave === etapa);
      logDocumentAction("atualizou_etapa_termo_abertura", { cliente: atual.cliente, etapa: e.titulo, preenchimento: e.pctInt + "% (" + e.estadoTexto + ")", apto: res.resumo.apto ? "sim" : "não" });
      if (res.eventos.some((ev) => ev.evento === "tap_apto")) onNotify?.(`“Cliente apto para início!” — ${atual.cliente}`, "info");
    }
    return res;
  }
  function handleCriar(campos) {
    const res = finExecutarCriacao(campos, currentUser, finModeloAtual().versao || null);
    if (!res.ok) return res;
    aplicarResultado(res);
    setModalNova(false);
    setSelectedId(res.item.id);
    onNotify?.(`Solicitação de "${res.item.cliente}" registrada.`, "info");
    return res;
  }
  function handleExcluir(id) {
    const item = items.find((it) => it.id === id);
    if (!item || !can(currentUser, "financeiroAdmin")) {
      onNotify?.("Seu perfil não tem permissão para excluir solicitações.", "error");
      return;
    }
    removidosRef.current[id] = true;
    delete pendentesRef.current[id];
    setItems((prev) => prev.filter((it) => it.id !== id));
    setSelectedId(null);
    getDb()
      .then((db) => {
        if (!db) return;
        return db.collection(FIN_COLECAO_SOLICITACOES).doc(id).delete().then(() => {
          delete removidosRef.current[id];
        });
      })
      .catch(() => {
        delete removidosRef.current[id];
        onNotify?.("Não foi possível excluir agora. Atualize a página e tente novamente.", "error");
      });
    logDocumentAction("excluiu_solicitacao_financeira", { cliente: item.cliente, raizCnpj: finRaizCnpj(item) });
    onNotify?.(`Solicitação de "${item.cliente}" foi excluída.`, "info");
  }
  const selecionado = selectedId ? items.find((it) => it.id === selectedId) : null;
  if (selecionado && finPodeVerRegistro(currentUser, selecionado)) {
    return finEl(FinDetalheView, {
      item: selecionado,
      currentUser,
      onBack: () => setSelectedId(null),
      onExecutar: handleExecutar,
      onExcluir: handleExcluir,
      onSalvarTap: handleSalvarTap,
      onView,
      onNotify,
    });
  }
  const operar = can(currentUser, "financeiroOperar");
  const admin = can(currentUser, "financeiroAdmin");
  return finEl(
    "div",
    { className: "view view-wide" },
    finEl(
      "header",
      { className: "view-header view-header-compact" },
      finEl(
        "div",
        null,
        finEl("p", { className: "eyebrow-pill" }, "Comercial · Operacional · Financeiro"),
        finEl("h1", null, "Termo de Abertura de Projeto"),
        finEl("p", { className: "lede" }, "Abertura de novos clientes em um só lugar: as informações Comerciais, Operacionais e Financeiras, o acompanhamento do modelo enviado ao cliente e o encaminhamento ao Financeiro."),
      ),
    ),
    dbDisponivel === false &&
      finEl("div", { className: "fin-banner" }, finEl(AlertTriangle, { size: 15 }), " O armazenamento persistente não está disponível agora: o que você registrar nesta tela fica só nesta sessão e se perde ao recarregar a página."),
    finEl(FinModeloCard, {
      podeBaixar: operar,
      onBaixar: () => finBaixarModelo({ onNotify }),
    }),
    finEl(
      "div",
      { className: "fin-kpi-grid" },
      finEl(KpiCard, { icon: Clock, label: "Em andamento", value: totais.emAndamento, tone: "accent" }),
      finEl(KpiCard, { icon: Mail, label: "Aguardando cliente", value: totais.aguardandoCliente }),
      finEl(KpiCard, { icon: FileText, label: "Respostas recebidas", value: totais.respostasRecebidas }),
      finEl(KpiCard, { icon: Send, label: "Encaminhadas ao Financeiro", value: totais.encaminhadas }),
      finEl(KpiCard, { icon: AlertTriangle, label: "Pendências", value: totais.pendencias, tone: totais.pendencias > 0 ? "danger" : "default" }),
      finEl(KpiCard, { icon: CheckCircle2, label: "Concluídas", value: totais.concluidas }),
      finEl(KpiCard, { icon: CheckCircle2, label: "Aptos para início", value: totais.aptos, tone: totais.aptos > 0 ? "accent" : "default" }),
    ),
    operar &&
      finEl(
        "div",
        { className: "fin-toolbar" },
        finEl("button", { type: "button", className: "kpi-new-homolog-btn", onClick: () => setModalNova(true) }, finEl(Plus, { size: 14 }), " Nova solicitação de abertura de cliente"),
      ),
    finEl("button", { type: "button", className: "filters-btn mobile-only", "aria-expanded": mobileFiltersOpen, onClick: () => setMobileFiltersOpen((v) => !v) }, finEl(SlidersHorizontal, { size: 15 }), " Filtros"),
    finEl(
      "div",
      { className: "filters-bar fin-filters-bar" + (mobileFiltersOpen ? " mobile-open" : "") },
      finEl("div", { className: "filters-bar-head" }, finEl(SlidersHorizontal, { size: 15 }), " Filtros"),
      finEl(
        "div",
        { className: "filters-bar-fields" },
        finEl("label", { className: "filter-field" }, finEl("span", null, "Cliente"), finEl("input", { placeholder: "Filtrar por cliente...", value: filtroCliente, onChange: (e) => setFiltroCliente(e.target.value) })),
        finEl(
          "label",
          { className: "filter-field" },
          finEl("span", null, "Consultor"),
          finEl("select", { value: filtroConsultor, onChange: (e) => setFiltroConsultor(e.target.value) }, finEl("option", { value: "" }, "Todos"), consultores.map((c) => finEl("option", { key: c, value: c }, c))),
        ),
        finEl(
          "label",
          { className: "filter-field" },
          finEl("span", null, "Status"),
          finEl("select", { value: filtroStatus, onChange: (e) => setFiltroStatus(e.target.value) }, finEl("option", { value: "" }, "Todos"), Object.entries(FIN_STATUS_META).map(([k, m]) => finEl("option", { key: k, value: k }, m.label))),
        ),
        finEl("label", { className: "filter-field" }, finEl("span", null, "E-mail do Financeiro"), finEl("input", { placeholder: "Filtrar por e-mail...", value: filtroFinanceiro, onChange: (e) => setFiltroFinanceiro(e.target.value) })),
        finEl("label", { className: "filter-field filter-field-date" }, finEl("span", null, "Solicitada de"), finEl("input", { type: "date", value: filtroInicio, onChange: (e) => setFiltroInicio(e.target.value) })),
        finEl("label", { className: "filter-field filter-field-date" }, finEl("span", null, "até"), finEl("input", { type: "date", value: filtroFim, onChange: (e) => setFiltroFim(e.target.value) })),
        finEl("label", { className: "fin-check-field" }, finEl("input", { type: "checkbox", checked: soPendencias, onChange: (e) => setSoPendencias(e.target.checked) }), finEl("span", null, "Só pendências")),
      ),
      finEl("button", { className: "filters-clear-btn filters-clear-inline", onClick: limparFiltros }, "Limpar"),
    ),
    finEl(
      "div",
      { className: "table-wrap desktop-only" },
      finEl(
        "table",
        { className: "company-table fin-table" },
        finEl(
          "thead",
          null,
          finEl("tr", null, ["Data de criação", "Cliente", "Consultor", "Raiz do CNPJ", "Status", "Etapas", "Retorno do cliente", "Financeiro", "Última atualização", "Ação"].map((t) => finEl("th", { key: t }, t))),
        ),
        finEl(
          "tbody",
          null,
          filtrados.map((it) =>
            finEl(
              "tr",
              { key: it.id, onClick: () => setSelectedId(it.id), style: { cursor: "pointer" } },
              finEl("td", { className: "mono", "data-testid": "fin-data-criacao" }, it.criadoEm ? formatAuditWhen(new Date(it.criadoEm)) : "—"),
              finEl("td", null, it.cliente),
              finEl("td", null, it.consultor?.nome),
              finEl("td", { className: "mono", "data-testid": "fin-raiz-cnpj" }, finRaizCnpj(it) || "—"),
              finEl("td", null, finEl(FinStatusBadge, { status: it.status })),
              finEl("td", { className: "fin-cell-esferas", "data-testid": "fin-esferas" }, finEl(TapEsferas, { item: it })),
              finEl("td", { className: "fin-cell-retorno", onClick: (e) => e.stopPropagation() }, finRetornoCliente(it, { onView, onNotify })),
              finEl("td", { className: "fin-cell-email", title: it.emailFinanceiro || "" }, finEmailsEl(it.emailFinanceiro)),
              finEl("td", { className: "mono" }, formatAuditWhen(new Date(finUltimaAtualizacao(it)))),
              finEl("td", { onClick: (e) => e.stopPropagation() }, finEl("button", { type: "button", className: "link-btn", onClick: () => setSelectedId(it.id) }, "Ver solicitação ", finEl(ChevronRight, { size: 13 }))),
            ),
          ),
        ),
      ),
      filtrados.length === 0 &&
        finEl("div", { className: "empty-state" }, visiveis.length === 0 ? "Nenhuma solicitação de abertura de cliente registrada ainda." : "Nenhuma solicitação encontrada para os filtros selecionados."),
    ),
    finEl(
      "div",
      { className: "company-cards mobile-only" },
      filtrados.map((it) =>
        finEl(
          "div",
          { key: it.id, className: "company-card-mobile", onClick: () => setSelectedId(it.id) },
          finEl("div", { className: "company-card-mobile-top" }, finEl("span", { className: "company-mini-tag" }, it.cliente), finEl(FinStatusBadge, { status: it.status })),
          finEl("div", { className: "company-card-mobile-row" }, finEl("span", null, "Consultor"), finEl("span", null, it.consultor?.nome)),
          finEl("div", { className: "company-card-mobile-row" }, finEl("span", null, "Data de criação"), finEl("span", { className: "mono" }, it.criadoEm ? formatAuditWhen(new Date(it.criadoEm)) : "—")),
          finEl("div", { className: "company-card-mobile-row" }, finEl("span", null, "Raiz do CNPJ"), finEl("span", { className: "mono" }, finRaizCnpj(it) || "—")),
          finEl("div", { className: "company-card-mobile-row company-card-mobile-esferas" }, finEl("span", null, "Etapas"), finEl(TapEsferas, { item: it })),
          finEl("div", { className: "company-card-mobile-row", onClick: (e) => e.stopPropagation() }, finEl("span", null, "Retorno do cliente"), finEl("span", { className: "fin-cell-retorno" }, finRetornoCliente(it, { onView, onNotify }))),
          finEl("div", { className: "company-card-mobile-row" }, finEl("span", null, "Financeiro"), finEl("span", { className: "fin-cell-email" }, finEmailsEl(it.emailFinanceiro))),
          finEl("div", { className: "company-card-mobile-row" }, finEl("span", null, "Atualizada"), finEl("span", null, formatAuditWhen(new Date(finUltimaAtualizacao(it))))),
          finEl("div", { className: "company-card-mobile-cta" }, "Ver solicitação ", finEl(ChevronRight, { size: 13 })),
        ),
      ),
      filtrados.length === 0 && finEl("div", { className: "empty-state" }, "Nenhuma solicitação encontrada."),
    ),
    modalNova && finEl(FinNovaSolicitacaoModal, { currentUser, modeloVersao: finModeloAtual().versao || null, onClose: () => setModalNova(false), onCriar: handleCriar }),
  );
}
