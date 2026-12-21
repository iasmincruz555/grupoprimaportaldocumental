/* js/app/portal.js — Componente raiz GrupoprimaPortal (estado, menu, roteamento de telas). */
function GrupoprimaPortal() {
  // confirmedDocs: documentos classificados automaticamente na sincronização
  // ou confirmados manualmente na fila de conferência (capability "db",
  // coleção "documentos_confirmados") — é o que faz esses documentos
  // aparecerem no perfil da empresa/Dashboard sem precisar reenviar o
  // arquivo aqui. null = ainda não sincronizado com o armazenamento
  // persistente (useDerived trata como lista vazia).
  const [confirmedDocs, setConfirmedDocs] = useState(null);
  // (a leitura de documentos_confirmados fica logo abaixo do estado de login — só começa com sessão válida e autorizada)
  // autoDrive: documentos localizados AGORA MESMO na pasta oficial do Google
  // Drive via o backend próprio, classificados na hora (ver
  // useAutoSyncedDriveDocuments) — garante que os documentos reais apareçam
  // para qualquer pessoa que abra o portal, mesmo sem "db" disponível (ex.:
  // a cópia publicada fora do claude.ai). Quando o MESMO arquivo já existir
  // em confirmedDocs (revisão/persistência administrativa real feita por um
  // administrador), a versão do "db" prevalece — nunca duplica nem
  // substitui uma classificação já confirmada por uma pessoa.
  // Sessão restaurada do localStorage (pedido explícito da Iasmin,
  // 2026-09-18) — se havia um login salvo, a usuária já entra autenticada,
  // sem precisar refazer o login a cada F5. (Declarado ANTES de autoDrive:
  // a leitura dos documentos do Drive só começa depois do login.)
  const [authenticated, setAuthenticated] = useState(() => !!loadPortalSession());
  const [currentUser, setCurrentUser] = useState(() => loadPortalSession());
  // Sessão guardada (F5) só é aceita depois de o SERVIDOR confirmar que ainda vale.
  const [sessaoVerificada, setSessaoVerificada] = useState(() => !loadPortalSession());
  const [erroVerificacao, setErroVerificacao] = useState("");
  const [avisoLogin, setAvisoLogin] = useState("");
  const ultimaAtividadeRef = useRef(Date.now());
  const handleLogoutRef = useRef(null);
  const pendente = currentUser?.status === "aguardando_autorizacao";
  useEffect(() => {
    if (!authenticated || !sessaoVerificada || pendente) return;
    let unsub = null;
    let cancelled = false;
    getDb().then((db) => {
      if (cancelled || !db) return;
      unsub = db.collection("documentos_confirmados").onSnapshot(
        (snap) => {
          if (!cancelled) setConfirmedDocs(snap.docs.map((d) => d.data()));
        },
        () => {
          if (!cancelled) setConfirmedDocs((prev) => prev || []);
        },
      );
    });
    return () => {
      cancelled = true;
      if (unsub) unsub();
    };
  }, [authenticated, sessaoVerificada, pendente]);
  const autoDrive = useAutoSyncedDriveDocuments(authenticated && sessaoVerificada && !pendente);
  const allDocuments = useMemo(() => {
    const base = confirmedDocs || [];
    const idsConhecidos = new Set(
      base.map((d) => d.arquivo && d.arquivo.driveFileId).filter(Boolean),
    );
    const extras = (autoDrive.docs || []).filter(
      (d) => !idsConhecidos.has(d.arquivo && d.arquivo.driveFileId),
    );
    const combinados = [...base, ...extras];
    return [...combinados, ...documentosEmbutidosParaPortal(combinados)];
  }, [confirmedDocs, autoDrive.docs]);
  const data = useDerived(allDocuments);
  // Migração automática de UMA VEZ SÓ: reextrai data de emissão/versão dos
  // documentos que já estavam no portal antes desta melhoria (pedido
  // explícito da Iasmin, 2026-09-28 — ver runReextracaoDataEmissaoVersaoUmaVez,
  // acima, pra detalhes de como ela nunca repete nem sobrescreve valores já
  // preenchidos). Só dispara com confirmedDocs já carregado de verdade
  // (nunca sobre `null`, que só significa "ainda carregando") e com uma
  // sessão de Administrador autenticada — mesma permissão que já governa
  // editar documentos, já que isto reescreve campos de registros
  // existentes. Best-effort: nunca bloqueia a UI, nunca lança.
  useEffect(() => {
    if (!confirmedDocs || confirmedDocs.length === 0) return;
    if (!currentUser || !can(currentUser, "editarDocumentos")) return;
    runReextracaoDataEmissaoVersaoUmaVez(confirmedDocs).catch(() => {});
  }, [confirmedDocs, currentUser]);
  // themePreference: o que está salvo ("light" | "dark" | "auto"). `theme`
  // (mais abaixo) é o valor JÁ RESOLVIDO pra "light"/"dark" que o resto do
  // portal usa (data-theme, ícones) — quando a preferência é "auto", ele
  // segue prefers-color-scheme do sistema em tempo real.
  const [themePreference, setThemePreference] = useState(() => loadPortalTheme());
  const [systemPrefersDark, setSystemPrefersDark] = useState(() => {
    try {
      return (
        typeof window !== "undefined" &&
        window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: dark)").matches
      );
    } catch (e) {
      return false;
    }
  });
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    let mq;
    try {
      mq = window.matchMedia("(prefers-color-scheme: dark)");
    } catch (e) {
      return;
    }
    const handler = (e) => setSystemPrefersDark(e.matches);
    if (mq.addEventListener) mq.addEventListener("change", handler);
    else if (mq.addListener) mq.addListener(handler);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener("change", handler);
      else if (mq.removeListener) mq.removeListener(handler);
    };
  }, []);
  const theme =
    themePreference === "auto"
      ? systemPrefersDark
        ? "dark"
        : "light"
      : themePreference;
  // toggleTheme: o botão manual da barra lateral — comportamento igual ao
  // de antes (alterna light/dark direto). Se a preferência era "auto",
  // sair dele é intencional aqui: a usuária está pedindo um tema fixo.
  function toggleTheme() {
    setThemePreference((prev) => {
      const atual = prev === "auto" ? theme : prev;
      const next = atual === "dark" ? "light" : "dark";
      savePortalTheme(next);
      return next;
    });
  }
  // setThemeChoice: usado só pelo seletor "Automático/Claro/Escuro" em Meu
  // Perfil → Preferências.
  function setThemeChoice(choice) {
    setThemePreference(choice);
    savePortalTheme(choice);
  }
  const [view, setView] = useState("dashboard");
  // registroAlvo: navegação direta entre Envio em Lote e Homologação
  // ({ view, id, fluxo }) — consumido pela view de destino ao abrir o registro.
  const [registroAlvo, setRegistroAlvo] = useState(null);
  // CRM Comercial -> Homologação: dados do negócio ganho para pré-preencher a nova solicitação.
  const [crmPrefill, setCrmPrefill] = useState(null);
  function irParaRegistro(viewDestino, id, fluxo) {
    setRegistroAlvo({ view: viewDestino, id, fluxo });
    setView(viewDestino);
  }
  // Link direto "?viagem=ID" (e-mail de nova solicitação): depois do login do
  // portal, abre o módulo Viagens e Despesas já na viagem. O módulo ainda
  // exige o login dele; nada é aberto sem o servidor autorizar.
  const [vgDeepLink, setVgDeepLink] = useState(() => {
    try {
      const v = new URLSearchParams(window.location.search).get("viagem");
      return v && /^[A-Za-z0-9_-]{1,40}$/.test(v) ? v : null;
    } catch (e) {
      return null;
    }
  });
  // Link direto "?reembolso=ID" (e-mails do fluxo de Reembolsos de Despesas Pontuais).
  const [rbDeepLink, setRbDeepLink] = useState(() => {
    try {
      const v = new URLSearchParams(window.location.search).get("reembolso");
      return v && /^[A-Za-z0-9_-]{1,40}$/.test(v) ? v : null;
    } catch (e) {
      return null;
    }
  });
  useEffect(() => {
    if (authenticated && (vgDeepLink || rbDeepLink)) setView("viagens");
  }, [authenticated, vgDeepLink, rbDeepLink]);
  // Link direto "?atualizar=ID" (botão "Atualizar agora" dos e-mails de aviso de vencimento):
  // depois do login, abre a renovação do documento (mesmo modal do botão "Atualizar").
  // Só administradores; documento já substituído ou que não admite renovação só avisa.
  const [atDeepLink, setAtDeepLink] = useState(() => {
    try {
      const v = new URLSearchParams(window.location.search).get("atualizar");
      return v && /^[A-Za-z0-9_.:-]{1,120}$/.test(v) ? v : null;
    } catch (e) {
      return null;
    }
  });
  const [atDocAberto, setAtDocAberto] = useState(null);
  function limparAtDeepLink() {
    setAtDeepLink(null);
    setAtDocAberto(null);
    try {
      const u = new URL(window.location.href);
      u.searchParams.delete("atualizar");
      window.history.replaceState(null, "", u.pathname + (u.search || "") + u.hash);
    } catch (e) {}
  }
  useEffect(() => {
    if (!atDeepLink || !authenticated || !sessaoVerificada || pendente || !currentUser || confirmedDocs === null) return;
    if (!can(currentUser, "atualizarDocumentos")) {
      notify("Apenas administradores podem atualizar documentos.", "error");
      limparAtDeepLink();
      return;
    }
    const doc = marcarVersoesSubstituidas(allDocuments).find((d) => d && d.id === atDeepLink);
    if (!doc) {
      notify("Documento não encontrado. Ele pode ter sido excluído.", "error");
      limparAtDeepLink();
      return;
    }
    if (docFoiSubstituido(doc) || !documentoAdmiteAtualizacao(doc)) {
      notify("Este documento já foi atualizado ou não admite atualização por aqui.", "info");
      limparAtDeepLink();
      return;
    }
    setAtDocAberto(doc);
    setAtDeepLink(null);
  }, [atDeepLink, authenticated, sessaoVerificada, pendente, currentUser, confirmedDocs, allDocuments]);
  // Viagens e Despesas: entrada + 1ª carga em segundo plano logo após o login (ver vgPrecarregar),
  // para a aba abrir já pronta. Falhas aqui são silenciosas — a aba tenta de novo ao abrir.
  useEffect(() => {
    if (!authenticated || !currentUser || !can(currentUser, "viagensDespesas")) return;
    const t = setTimeout(() => { try { vgPrecarregar(currentUser.email); } catch (e) {} }, 1200);
    return () => clearTimeout(t);
  }, [authenticated, currentUser && currentUser.email]);
  const [selectedId, setSelectedId] = useState(null);
  const [search, setSearch] = useState("");
  const [chatOpen, setChatOpen] = useState(false); // chatSeed: pergunta pronta enviada automaticamente quando o ChatDrawer é
  // aberto a partir de um atalho (Central de Operações, ações contextuais da
  // página da empresa etc.) — evita que a usuária precise redigitar a
  // pergunta que o próprio botão já deixa explícita.
  const [chatSeed, setChatSeed] = useState(null);
  function openChatWithQuery(text) {
    setChatOpen(true);
    setChatSeed(text);
  }
  // companiesOpenCorporate: mesmo padrão "semente consumida uma vez" do
  // chatSeed acima — pedido explícito da Iasmin, 2026-09-23: o card
  // "Grupoprima Logística" (documentações de abrangência empresarial) no
  // Dashboard deve abrir a tela de Empresas já com aquele bloco expandido,
  // mas SÓ quando é ESSE card específico que leva pra lá — qualquer outra
  // forma de chegar em Empresas (nav lateral, "Ver todas", busca) continua
  // abrindo fechado, como sempre. `setView("companies")` sozinho nunca
  // decide isso: só `goToCompaniesCorporate` liga a semente antes de trocar
  // de tela; CompaniesView consome e reseta via onCorporateAutoOpenConsumed
  // (mesmo mecanismo de onSeedConsumed do chat), então navegar de novo por
  // outro caminho não reabre o bloco sozinho.
  const [companiesOpenCorporate, setCompaniesOpenCorporate] = useState(false);
  function goToCompaniesCorporate() {
    setCompaniesOpenCorporate(true);
    setView("companies");
  }
  // companyDocTarget: mesmo padrão "semente consumida uma vez" de
  // companiesOpenCorporate acima — pedido explícito da Iasmin, 2026-09-25:
  // "ao clicar no título de uma documentação que foi solicitada pelo
  // assistente, você é encaminhado a onde ela está dentro do portal".
  // Carrega qual documento (docId/categoria) deve ficar em destaque assim
  // que a página da Base abrir — CompanyDetailView consome e reseta via
  // onDocTargetConsumed (mesmo mecanismo de onSeedConsumed/
  // onCorporateAutoOpenConsumed), então navegar de novo por outro caminho
  // (nav lateral, busca) não reabre/rola sozinho pra um documento antigo.
  const [companyDocTarget, setCompanyDocTarget] = useState(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  // Barra lateral recolhida (só no desktop): alternada exclusivamente ao arrastar a borda da barra.
  const SIDEBAR_LARGURA_CHEIA = 240;
  const SIDEBAR_LARGURA_RECOLHIDA = 72;
  const [sidebarRecolhida, setSidebarRecolhida] = useState(loadPortalSidebarRecolhida);
  const [sidebarArrasto, setSidebarArrasto] = useState(null); // largura (px) durante o arrasto; null = sem arrasto
  const sidebarArrastoRef = useRef(null);
  function sidebarArrastoInicio(e) {
    if (e.button != null && e.button !== 0) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (err) {}
    const larguraInicial = sidebarRecolhida ? SIDEBAR_LARGURA_RECOLHIDA : SIDEBAR_LARGURA_CHEIA;
    sidebarArrastoRef.current = { x: e.clientX, largura: larguraInicial, mexeu: false };
    setSidebarArrasto(larguraInicial);
  }
  function sidebarArrastoMove(e) {
    const a = sidebarArrastoRef.current;
    if (!a) return;
    const dx = e.clientX - a.x;
    if (Math.abs(dx) > 2) a.mexeu = true;
    const w = Math.max(SIDEBAR_LARGURA_RECOLHIDA, Math.min(SIDEBAR_LARGURA_CHEIA, a.largura + dx));
    a.atual = w;
    setSidebarArrasto(w);
  }
  function sidebarArrastoFim() {
    const a = sidebarArrastoRef.current;
    sidebarArrastoRef.current = null;
    setSidebarArrasto(null);
    if (!a || !a.mexeu) return; // clique sem arrastar não muda nada
    const meio = (SIDEBAR_LARGURA_CHEIA + SIDEBAR_LARGURA_RECOLHIDA) / 2;
    const recolher = (a.atual == null ? a.largura : a.atual) < meio;
    setSidebarRecolhida(recolher);
    savePortalSidebarRecolhida(recolher);
  }
  const sidebarVisualRecolhida = sidebarArrasto != null ? sidebarArrasto < (SIDEBAR_LARGURA_CHEIA + SIDEBAR_LARGURA_RECOLHIDA) / 2 : sidebarRecolhida;
  // Com a barra recolhida só os ícones aparecem: o nome de cada item vira dica (title).
  useEffect(() => {
    // (o botão de tema já tem o próprio title, controlado pelo React — não é tocado aqui)
    document.querySelectorAll(".sidebar .nav-item, .sidebar .profile-nav-btn").forEach((el) => {
      if (sidebarRecolhida) {
        const txt = (el.querySelector("span") || {}).textContent;
        if (txt) el.setAttribute("title", txt);
      } else {
        el.removeAttribute("title");
      }
    });
  });
  const [toast, setToast] = useState(null);
  const [docsModalCompanyId, setDocsModalCompanyId] = useState(null); // docsModalFilter: { type: "vencido"|"proximo"|"flagged", label } | null — setado
  // quando o modal de documentos é aberto a partir de um KPI/alerta do Dashboard,
  // para pré-filtrar exatamente aos documentos daquele indicador.
  const [docsModalFilter, setDocsModalFilter] = useState(null);
  const [viewer, setViewer] = useState(null); // { url, doc, company, mimeType } | null — ver ViewerModal
  const toastTimer = useRef(null);
  const selectedCompany = data.companies.find((c) => c.id === selectedId);
  const docsModalCompany =
    data.companies.find((c) => c.id === docsModalCompanyId) || null;
  function openDocumentsModal(companyId, filter) {
    setDocsModalCompanyId(companyId);
    setDocsModalFilter(filter || null);
  }
  function closeDocumentsModal() {
    setDocsModalCompanyId(null);
    setDocsModalFilter(null);
  }
  function closeViewer() {
    setViewer(null); // a revogação do blob URL é feita pelo próprio ViewerModal, no cleanup do efeito
  }
  function handleLogin(user) {
    ultimaAtividadeRef.current = Date.now();
    registrarAtividadeCompartilhada(ultimaAtividadeRef.current);
    setAvisoLogin("");
    setErroVerificacao("");
    setSessaoVerificada(true);
    setAuthenticated(true);
    setCurrentUser(user || null);
    savePortalSession(user || null);
  }
  /** updateCurrentUser: mescla um patch no usuário logado (usado depois de
   *  trocar a própria senha ou alterar as próprias preferências, em "Meu
   *  Perfil") — mantém o React state e a sessão persistida (localStorage)
   *  sincronizados, sem precisar refazer login. */ function updateCurrentUser(
    patch,
  ) {
    setCurrentUser((prev) => {
      const next = { ...(prev || {}), ...patch };
      savePortalSession(next);
      return next;
    });
  }
  /** aplicarUsuarioDoServidor: o servidor é a fonte da verdade do nível de
   *  acesso e do status (autorização, revogação, troca de perfil). */
  function aplicarUsuarioDoServidor(u) {
    if (!u) return;
    setCurrentUser((prev) => {
      if (!prev) return prev;
      if (
        prev.perfil === u.perfil &&
        prev.status === u.status &&
        prev.nome === u.nome &&
        !!prev.precisaTrocarSenha === !!u.precisaTrocarSenha
      )
        return prev;
      const next = {
        ...prev,
        perfil: u.perfil,
        status: u.status,
        nome: u.nome,
        precisaTrocarSenha: !!u.precisaTrocarSenha,
      };
      savePortalSession(next);
      return next;
    });
  }
  const MSGS_SESSAO_ENCERRADA = {
    inatividade: "Sua sessão foi encerrada por inatividade. Entre novamente.",
    sessao_expirada: "Sua sessão foi encerrada por inatividade. Entre novamente.",
    sessao_invalida: "Sua sessão não é mais válida. Entre novamente.",
    acesso_desativado: "Este acesso está desativado. Fale com o administrador do portal.",
  };
  function handleLogout(reason) {
    logDocumentAction("logout", reason ? { motivo: reason } : {});
    // encerra a sessão no servidor (best-effort) ANTES de apagar o token local
    if (getPortalSessionToken()) chamarAuth("/api/auth/sair", { body: {} }).catch(() => {});
    vgSair();
    definirTokenSessaoPortal(null);
    atualizarAvisoInatividade(null);
    setAuditSessionUser(null);
    setAvisoLogin(MSGS_SESSAO_ENCERRADA[reason] || "");
    setAuthenticated(false);
    setCurrentUser(null);
    setConfirmedDocs(null);
    setSessaoVerificada(true);
    savePortalSession(null);
    setView("dashboard");
    setChatOpen(false);
  }
  handleLogoutRef.current = handleLogout;
  // Valida no SERVIDOR a sessão guardada no navegador (F5 / aba reaberta):
  // enquanto isso nada do portal é mostrado.
  useEffect(() => {
    if (!authenticated || sessaoVerificada) return;
    let cancelado = false;
    (async () => {
      try {
        const { status, json } = await chamarAuth("/api/auth/sessao", { method: "GET" });
        if (cancelado) return;
        if (json.ok && json.user) {
          const restante = Number(json.restanteMs) || 0;
          ultimaAtividadeRef.current = Math.max(
            lerAtividadeCompartilhada(),
            Date.now() - (PORTAL_INATIVIDADE_LIMITE_MS - restante),
          );
          setCurrentUser((prev) => {
            const next = { ...(prev || {}), ...json.user };
            savePortalSession(next);
            return next;
          });
          setAuditSessionUser(json.user.nome || json.user.email || null);
          setErroVerificacao("");
          setSessaoVerificada(true);
        } else if (status === 401 || status === 403) {
          definirTokenSessaoPortal(null);
          savePortalSession(null);
          setAvisoLogin(MSGS_SESSAO_ENCERRADA[json.codigo] || MSGS_SESSAO_ENCERRADA.sessao_invalida);
          setAuthenticated(false);
          setCurrentUser(null);
          setSessaoVerificada(true);
        } else {
          setErroVerificacao("Não foi possível verificar sua sessão agora.");
        }
      } catch (e) {
        if (!cancelado) setErroVerificacao("Não foi possível conectar ao servidor do portal agora.");
      }
    })();
    return () => {
      cancelado = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authenticated, sessaoVerificada, erroVerificacao === ""]);
  // O servidor encerrou a sessão (inatividade, acesso desativado...): volta ao login.
  useEffect(() => {
    function aoEncerrar(e) {
      const codigo = e && e.detail && e.detail.codigo;
      if (codigo === "aguardando_autorizacao") {
        setCurrentUser((prev) => (prev && prev.status !== "aguardando_autorizacao" ? { ...prev, perfil: null, status: "aguardando_autorizacao" } : prev));
        return;
      }
      if (handleLogoutRef.current) handleLogoutRef.current(codigo || "sessao_invalida");
    }
    function aoMudarStorage(e) {
      if (e.key === PORTAL_ATIVIDADE_STORAGE_KEY) {
        const v = Number(e.newValue) || 0;
        if (v > ultimaAtividadeRef.current) ultimaAtividadeRef.current = v;
      } else if (e.key === PORTAL_TOKEN_STORAGE_KEY && !e.newValue && getPortalSessionToken()) {
        // saiu em outra aba do mesmo navegador
        portalSessionToken = null;
        if (handleLogoutRef.current) handleLogoutRef.current("manual");
      }
    }
    window.addEventListener("portal:sessao-encerrada", aoEncerrar);
    window.addEventListener("storage", aoMudarStorage);
    return () => {
      window.removeEventListener("portal:sessao-encerrada", aoEncerrar);
      window.removeEventListener("storage", aoMudarStorage);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // INATIVIDADE (30 min): só conta atividade REAL (clique, tecla, toque,
  // rolagem) — consultas automáticas e aba apenas aberta não renovam. A cada
  // atividade (no máx. a cada 30 s) o navegador avisa o servidor, que é quem
  // realmente encerra a sessão. Nos 2 últimos minutos aparece um aviso.
  useEffect(() => {
    if (!authenticated || !sessaoVerificada) return;
    let ultimoHeartbeat = 0;
    let enviando = false;
    async function heartbeat() {
      if (enviando) return;
      enviando = true;
      ultimoHeartbeat = Date.now();
      try {
        const { json } = await chamarAuth("/api/auth/atividade", { body: {} });
        if (json.ok && json.user) aplicarUsuarioDoServidor(json.user);
      } catch (e) {
        /* falha de rede: tenta de novo na próxima atividade */
      }
      enviando = false;
    }
    function aoInteragir() {
      const agora = Date.now();
      if (agora - ultimaAtividadeRef.current < 1000 && agora - ultimoHeartbeat < 30000) return;
      ultimaAtividadeRef.current = agora;
      registrarAtividadeCompartilhada(agora);
      atualizarAvisoInatividade(null);
      if (agora - ultimoHeartbeat >= 30000) heartbeat();
    }
    const eventos = ["pointerdown", "mousedown", "keydown", "touchstart", "wheel", "scroll"];
    eventos.forEach((n) => window.addEventListener(n, aoInteragir, { capture: true, passive: true }));
    const timer = setInterval(() => {
      const ult = Math.max(ultimaAtividadeRef.current, lerAtividadeCompartilhada());
      const ocioso = Date.now() - ult;
      if (ocioso >= PORTAL_INATIVIDADE_LIMITE_MS) {
        clearInterval(timer);
        if (handleLogoutRef.current) handleLogoutRef.current("inatividade");
        return;
      }
      if (ocioso >= PORTAL_INATIVIDADE_LIMITE_MS - PORTAL_INATIVIDADE_AVISO_MS) {
        atualizarAvisoInatividade(Math.max(0, Math.ceil((PORTAL_INATIVIDADE_LIMITE_MS - ocioso) / 1000)));
      } else {
        atualizarAvisoInatividade(null);
      }
    }, 1000);
    return () => {
      eventos.forEach((n) => window.removeEventListener(n, aoInteragir, { capture: true }));
      clearInterval(timer);
      atualizarAvisoInatividade(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authenticated, sessaoVerificada]);
  // Restaura o nome da usuária na Auditoria quando a sessão é retomada do
  // localStorage (um F5, por exemplo) — sem isso, currentSessionUser
  // (variável de módulo, reiniciada a cada carregamento de página) ficaria
  // no placeholder genérico mesmo com a usuária já autenticada.
  useEffect(() => {
    if (currentUser) setAuditSessionUser(currentUser.nome || currentUser.email || null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Usuário atual para a visibilidade por consultor (ver registroVisivelAoUsuario).
  definirUsuarioPortalAtual(currentUser);
  function openCompany(id) {
    setSelectedId(id);
    setView("company");
    setMobileNavOpen(false);
  }
  function goTo(nextView) {
    setView(nextView);
    setMobileNavOpen(false);
  }
  /** onOpenCompanyFromChat: permite que o Assistente leve o usuário direto
   *  para a empresa/documento encontrado, como pedido no item 2.4. */ function openCompanyFromChat(
    id,
  ) {
    openCompany(id);
    setChatOpen(false);
  }
  /** openDocumentFromChat: mesma ideia de openCompanyFromChat acima, mas
   *  leva direto ao DOCUMENTO específico clicado no título de um cartão do
   *  chat (pedido explícito da Iasmin, 2026-09-25) — abre a Base certa E já
   *  deixa a categoria daquele documento expandida, com a linha dele em
   *  destaque (ver companyDocTarget/CompanyDetailView). */
  function openDocumentFromChat(company, doc) {
    if (company && doc) {
      setCompanyDocTarget({
        companyId: company.id,
        docId: doc.id,
        categoria: doc.categoria,
      });
    }
    openCompany(company.id);
    setChatOpen(false);
  }
  function notify(text, tone = "error") {
    setToast({ text, tone });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  }
  if (!authenticated) {
    return /*#__PURE__*/ React.createElement(LoginScreen, {
      onLogin: handleLogin,
      aviso: avisoLogin,
    });
  }
  if (!sessaoVerificada) {
    return /*#__PURE__*/ React.createElement(
      "div",
      { className: "login-screen" },
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "login-card", style: { textAlign: "center" } },
        /*#__PURE__*/ React.createElement("p", { className: "login-sub" }, erroVerificacao || "Verificando seu acesso..."),
        erroVerificacao &&
          /*#__PURE__*/ React.createElement(
            "button",
            { className: "login-submit", type: "button", onClick: () => setErroVerificacao("") },
            "Tentar novamente",
          ),
        erroVerificacao &&
          /*#__PURE__*/ React.createElement(
            "button",
            { className: "login-alt-link", type: "button", onClick: () => handleLogout("manual") },
            "Sair",
          ),
      ),
    );
  }
  if (currentUser?.status === "aguardando_autorizacao") {
    return /*#__PURE__*/ React.createElement(AcessoPendenteScreen, {
      user: currentUser,
      onStatus: (u) => aplicarUsuarioDoServidor(u),
      onLogout: () => handleLogout("manual"),
    });
  }
  if (currentUser?.precisaTrocarSenha) {
    return /*#__PURE__*/ React.createElement(PrimeiroAcessoScreen, {
      user: currentUser,
      onSenhaTrocada: () => updateCurrentUser({ precisaTrocarSenha: false }),
    });
  }
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "portal-root", "data-theme": theme },
    /*#__PURE__*/ React.createElement("div", {
      className: "mobile-overlay" + (mobileNavOpen ? " visible" : ""),
      onClick: () => setMobileNavOpen(false),
    }),
    /*#__PURE__*/ React.createElement(
      "aside",
      {
        className:
          "sidebar" +
          (mobileNavOpen ? " open" : "") +
          (sidebarVisualRecolhida ? " recolhida" : "") +
          (sidebarArrasto != null ? " arrastando" : ""),
        style: sidebarArrasto != null ? { width: sidebarArrasto } : undefined,
      },
      /*#__PURE__*/ React.createElement(
        "button",
        {
          type: "button",
          className: "sidebar-logo-btn",
          onClick: () => goTo("dashboard"),
          "aria-label": "Ir para o Dashboard",
        },
        /*#__PURE__*/ React.createElement("img", {
          className: "sidebar-logo",
          src: GRUPOPRIMA_LOGO_WHITE,
          alt: "Grupoprima",
        }),
        /*#__PURE__*/ React.createElement("img", {
          className: "sidebar-logo-icone",
          src: GRUPOPRIMA_ICONE_BRANCO,
          alt: "Grupoprima",
        }),
      ),
      /*#__PURE__*/ React.createElement(
        "button",
        {
          className: "nav-item" + (view === "dashboard" ? " active" : ""),
          onClick: () => goTo("dashboard"),
        },
        /*#__PURE__*/ React.createElement(LayoutDashboard, { size: 16 }),
        " ",
        /*#__PURE__*/ React.createElement("span", null, "Dashboard"),
      ),
      /*#__PURE__*/ React.createElement(
        "button",
        {
          className:
            "nav-item" +
            (view === "companies" || view === "company" ? " active" : ""),
          onClick: () => goTo("companies"),
        },
        /*#__PURE__*/ React.createElement(Building2, { size: 16 }),
        " ",
        /*#__PURE__*/ React.createElement("span", null, "Empresas"),
      ),
      can(currentUser, "acompanhamentoDocumental") &&
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "nav-item" + (view === "acompanhamento" ? " active" : ""),
            onClick: () => goTo("acompanhamento"),
          },
          /*#__PURE__*/ React.createElement(KanbanSquareIcon, { size: 16 }),
          " ",
          /*#__PURE__*/ React.createElement("span", null, "Acompanhamento Documental"),
        ),
      can(currentUser, "homologacoes") &&
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "nav-item" + (view === "homologacao" ? " active" : ""),
            onClick: () => goTo("homologacao"),
          },
          /*#__PURE__*/ React.createElement(FileSearch, { size: 16 }),
          " ",
          /*#__PURE__*/ React.createElement("span", null, "Homologação"),
        ),
      /*#__PURE__*/ React.createElement(
        "button",
        {
          className: "nav-item" + (view === "envio_lote" ? " active" : ""),
          onClick: () => goTo("envio_lote"),
        },
        /*#__PURE__*/ React.createElement(FolderArchive, { size: 16 }),
        " ",
        /*#__PURE__*/ React.createElement("span", null, "Envio de Documentações em Lote"),
      ),
      /*#__PURE__*/ React.createElement(
        "button",
        {
          className: "nav-item" + (view === "analise_clausulas" ? " active" : ""),
          onClick: () => goTo("analise_clausulas"),
        },
        /*#__PURE__*/ React.createElement(Sparkles, { size: 16 }),
        " ",
        /*#__PURE__*/ React.createElement("span", null, "Análise Documental"),
      ),
      can(currentUser, "informacoesFinanceiras") &&
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "nav-item" + (view === "financeiro" ? " active" : ""),
            onClick: () => goTo("financeiro"),
          },
          /*#__PURE__*/ React.createElement(Banknote, { size: 16 }),
          " ",
          /*#__PURE__*/ React.createElement("span", null, "Termo de Abertura de Projeto"),
        ),
      can(currentUser, "informacoesLogisticas") &&
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "nav-item" + (view === "logistica" ? " active" : ""),
            onClick: () => goTo("logistica"),
          },
          /*#__PURE__*/ React.createElement(Fuel, { size: 16 }),
          " ",
          /*#__PURE__*/ React.createElement("span", null, "Informações Logísticas"),
        ),
      CRM_ABA_VISIVEL &&
        can(currentUser, "crmComercial") &&
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "nav-item" + (view === "crm" ? " active" : ""),
            "data-testid": "nav-crm",
            onClick: () => goTo("crm"),
          },
          /*#__PURE__*/ React.createElement(UserPlus, { size: 16 }),
          " ",
          /*#__PURE__*/ React.createElement("span", null, "CRM Comercial"),
        ),
      can(currentUser, "viagensDespesas") &&
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "nav-item" + (view === "viagens" ? " active" : ""),
            onMouseEnter: () => { try { vgPrecarregar(currentUser.email); } catch (e) {} },
            onFocus: () => { try { vgPrecarregar(currentUser.email); } catch (e) {} },
            onClick: () => goTo("viagens"),
          },
          /*#__PURE__*/ React.createElement(Plane, { size: 16 }),
          " ",
          /*#__PURE__*/ React.createElement("span", null, "Viagens e Despesas"),
        ),
      // "Assistente" tinha saído do painel lateral em 2026-09-28 (pedido
      // explícito da Iasmin), ficando acessível só pelo botão "Perguntar ao
      // assistente" na barra de topo (.chat-toggle). Voltou ao menu lateral
      // (pedido de 2026-09-29) — mesmo botão, agora também aqui: abre o
      // mesmo ChatDrawer (setChatOpen), nunca uma tela própria. Usa a chave
      // de permissão "assistente" (já existia na matriz de PERMISSOES_POR_PERFIL
      // desde 2026-09-25, mas não era usada em nenhum lugar até agora) —
      // hoje vale true pros 3 perfis, então aparece pra Administrador,
      // Comercial e Usuário igualmente. Sincronização com o Google Drive e
      // Auditoria continuam na nova ordem pedida (a primeira antes da
      // segunda), mas SEM nenhum agrupamento visual — Iasmin pediu o
      // retângulo verde ao redor dos dois, testou e voltou atrás porque
      // dava destaque demais a essas duas opções (2026-09-28, mesma
      // conversa); voltaram a ser nav-item comuns, iguais a todos os
      // outros itens deste menu.
      can(currentUser, "assistente") &&
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "nav-item",
            onClick: () => setChatOpen(true),
          },
          /*#__PURE__*/ React.createElement(MessageSquare, { size: 16 }),
          " ",
          /*#__PURE__*/ React.createElement("span", null, "Assistente"),
        ),
      can(currentUser, "sincronizarDrive") &&
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "nav-item" + (view === "conferencia" ? " active" : ""),
            onClick: () => goTo("conferencia"),
          },
          /*#__PURE__*/ React.createElement(FolderOpen, { size: 16 }),
          " ",
          /*#__PURE__*/ React.createElement(
            "span",
            null,
            "Sincronização com o Google Drive",
          ),
        ),
      can(currentUser, "auditoria") &&
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "nav-item" + (view === "auditoria" ? " active" : ""),
            onClick: () => goTo("auditoria"),
          },
          /*#__PURE__*/ React.createElement(ShieldCheck, { size: 16 }),
          " ",
          /*#__PURE__*/ React.createElement("span", null, "Auditoria"),
        ),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "sidebar-bottom" },
        /*#__PURE__*/ React.createElement(
          "button",
          {
            type: "button",
            className:
              "profile-nav-btn" + (view === "perfil" ? " active" : ""),
            onClick: () => goTo("perfil"),
          },
          /*#__PURE__*/ React.createElement(UserCircle, { size: 15 }),
          /*#__PURE__*/ React.createElement("span", null, "Meu Perfil"),
        ),
        /*#__PURE__*/ React.createElement(
          "button",
          {
            type: "button",
            className: "theme-toggle-btn",
            onClick: toggleTheme,
            "aria-pressed": theme === "dark",
            title: theme === "dark" ? "Mudar para modo claro" : "Mudar para modo escuro",
          },
          /*#__PURE__*/ React.createElement(theme === "dark" ? Sun : Moon, { size: 15 }),
          /*#__PURE__*/ React.createElement(
            "span",
            null,
            theme === "dark" ? "Modo claro" : "Modo escuro",
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "sidebar-contact" },
          "Identificou alguma inconsistência ou precisa de algum documento que não esteja disponível? Entre em contato com Iasmin Oliveira pelo e-mail",
          " ",
          /*#__PURE__*/ React.createElement(
            "a",
            { href: "mailto:iasmin.oliveira@grupoprimalog.com.br" },
            "iasmin.oliveira@grupoprimalog.com.br",
          ),
          ".",
        ),
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "sidebar-foot" },
          'Documentos servidos a partir da pasta oficial do Google Drive · "',
          DRIVE_ROOT_FOLDER_NAME,
          '"',
        ),
      ),
      /*#__PURE__*/ React.createElement("div", {
        className: "sidebar-resize-handle",
        role: "separator",
        "aria-orientation": "vertical",
        title: "Arraste para recolher ou expandir a barra lateral",
        onPointerDown: sidebarArrastoInicio,
        onPointerMove: sidebarArrastoMove,
        onPointerUp: sidebarArrastoFim,
        onPointerCancel: sidebarArrastoFim,
      }),
    ),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "main" },
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "topbar" },
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "mobile-menu-btn",
            onClick: () => setMobileNavOpen(true),
            "aria-label": "Abrir menu",
          },
          /*#__PURE__*/ React.createElement(Menu, { size: 18 }),
        ),
        view === "homologacao" || view === "financeiro" || view === "viagens" || view === "logistica" || view === "acompanhamento" || view === "crm"
          ? /*#__PURE__*/ React.createElement("div", {
              className: "search-box-spacer",
              style: { flex: 1 },
            })
          : /*#__PURE__*/ React.createElement(
              "div",
              { className: "search-box" },
              /*#__PURE__*/ React.createElement(Search, { size: 15 }),
              /*#__PURE__*/ React.createElement("input", {
                placeholder: "Buscar por base, CNPJ, município...",
                value: search,
                onChange: (e) => {
                  setSearch(e.target.value);
                  setView("companies");
                },
              }),
            ),
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "chat-toggle",
            onClick: () => setChatOpen(true),
            "aria-label": "Perguntar ao assistente",
          },
          /*#__PURE__*/ React.createElement(MessageSquare, { size: 14 }),
          " ",
          /*#__PURE__*/ React.createElement(
            "span",
            { className: "chat-toggle-label" },
            "Perguntar ao assistente",
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "user-badge" },
          currentUser &&
            /*#__PURE__*/ React.createElement(
              "span",
              { className: "user-badge-name" },
              currentUser.nome,
              // "usuario" não mostra selo de perfil (item 5 do pedido: esse
              // nível não precisa ser exibido ao lado do nome). Admin/
              // Comercial mostram, pra deixar claro qual conta está ativa.
              currentUser.perfil === "admin" &&
                /*#__PURE__*/ React.createElement(
                  "span",
                  { className: "user-badge-role" },
                  "Admin",
                ),
              currentUser.perfil === "comercial" &&
                /*#__PURE__*/ React.createElement(
                  "span",
                  { className: "user-badge-role" },
                  "Comercial",
                ),
            ),
          /*#__PURE__*/ React.createElement(
            "button",
            {
              className: "user-badge-logout",
              onClick: () => handleLogout("manual"),
              title: "Sair",
              "aria-label": "Sair da conta",
            },
            /*#__PURE__*/ React.createElement(LogOut, { size: 14 }),
            " ",
            /*#__PURE__*/ React.createElement(
              "span",
              { className: "user-badge-logout-label" },
              "Sair",
            ),
          ),
        ),
      ),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "content" },
        view === "dashboard" &&
          /*#__PURE__*/ React.createElement(DashboardView, {
            data: data,
            onOpenCompany: openCompany,
            onGoCompanies: () => setView("companies"),
            onGoCompaniesCorporate: goToCompaniesCorporate,
            onOpenDocuments: openDocumentsModal,
            onOpenChat: openChatWithQuery,
          }),
        view === "companies" &&
          /*#__PURE__*/ React.createElement(CompaniesView, {
            data: data,
            onOpenCompany: openCompany,
            search: search,
            setSearch: setSearch,
            onOpenDocuments: openDocumentsModal,
            onNotify: notify,
            onView: setViewer,
            // editarDocumentos/excluirDocumentos/classificarDocumentos têm o
            // mesmo valor por perfil na matriz de permissões (só admin) —
            // isAdmin aqui controla justamente esse trio de botões.
            isAdmin: can(currentUser, "editarDocumentos"),
            openCorporateOnMount: companiesOpenCorporate,
            onCorporateAutoOpenConsumed: () => setCompaniesOpenCorporate(false),
          }),
        view === "company" &&
          selectedCompany &&
          /*#__PURE__*/ React.createElement(CompanyDetailView, {
            company: selectedCompany,
            companies: data.companies,
            onBack: () => setView("companies"),
            onNotify: notify,
            onView: setViewer,
            onOpenChat: openChatWithQuery,
            isAdmin: can(currentUser, "editarDocumentos"),
            docTarget: companyDocTarget,
            onDocTargetConsumed: () => setCompanyDocTarget(null),
          }),
        view === "acompanhamento" &&
          can(currentUser, "acompanhamentoDocumental") &&
          /*#__PURE__*/ React.createElement(AcompanhamentoDocumentalView, {
            companies: data.companies,
            currentUser: currentUser,
            onNotify: notify,
            onView: setViewer,
            onOpenInBase: openDocumentFromChat,
          }),
        view === "homologacao" &&
          can(currentUser, "homologacoes") &&
          /*#__PURE__*/ React.createElement(HomologacaoView, {
            currentUser: currentUser,
            onNotify: notify,
            onView: setViewer,
            companies: data.companies,
            registroAlvo: registroAlvo,
            onRegistroAlvoConsumido: () => setRegistroAlvo(null),
            onIrParaRegistro: irParaRegistro,
            crmPrefill: crmPrefill,
            onCrmPrefillConsumed: () => setCrmPrefill(null),
            onCriadaDoCrm: (item) => {
              crmVincularHomologacao(item.origemCrm.negocioId, item, currentUser);
            },
          }),
        view === "envio_lote" &&
          /*#__PURE__*/ React.createElement(EnvioLoteView, {
            currentUser: currentUser,
            onNotify: notify,
            onView: setViewer,
            companies: data.companies,
            registroAlvo: registroAlvo,
            onRegistroAlvoConsumido: () => setRegistroAlvo(null),
            onIrParaRegistro: irParaRegistro,
          }),
        view === "analise_clausulas" &&
          /*#__PURE__*/ React.createElement(ClientAnalysisView, {
            currentUser: currentUser,
            onNotify: notify,
            onView: setViewer,
            companies: data.companies,
          }),
        view === "financeiro" &&
          can(currentUser, "informacoesFinanceiras") &&
          /*#__PURE__*/ React.createElement(FinanceiroView, {
            currentUser: currentUser,
            onNotify: notify,
            onView: setViewer,
          }),
        view === "logistica" &&
          can(currentUser, "informacoesLogisticas") &&
          /*#__PURE__*/ React.createElement(LogisticaView, {
            companies: data.companies,
            onNotify: notify,
          }),
        view === "crm" &&
          CRM_ABA_VISIVEL &&
          can(currentUser, "crmComercial") &&
          /*#__PURE__*/ React.createElement(CrmView, {
            currentUser: currentUser,
            onNotify: notify,
            onView: setViewer,
            onIrParaRegistro: irParaRegistro,
            onIniciarHomologacao: (dados) => {
              setCrmPrefill(dados);
              setView("homologacao");
            },
          }),
        view === "viagens" &&
          can(currentUser, "viagensDespesas") &&
          /*#__PURE__*/ React.createElement(ViagensView, {
            currentUser: currentUser,
            onNotify: notify,
            onView: setViewer,
            deepLinkId: vgDeepLink,
            reembolsoLinkId: rbDeepLink,
            onReembolsoLinkConsumed: () => {
              setRbDeepLink(null);
              try {
                const u = new URL(window.location.href);
                u.searchParams.delete("reembolso");
                window.history.replaceState({}, "", u.pathname + (u.search || "") + u.hash);
              } catch (e) {}
            },
            onDeepLinkConsumed: () => {
              setVgDeepLink(null);
              try {
                const u = new URL(window.location.href);
                u.searchParams.delete("viagem");
                window.history.replaceState({}, "", u.pathname + (u.search || "") + u.hash);
              } catch (e) {}
            },
          }),
        view === "auditoria" &&
          can(currentUser, "auditoria") &&
          /*#__PURE__*/ React.createElement(AuditLogView, {
            companies: data.companies,
          }),
        view === "conferencia" &&
          can(currentUser, "sincronizarDrive") &&
          /*#__PURE__*/ React.createElement(
            React.Fragment,
            null,
            /*#__PURE__*/ React.createElement(SyncView, {
              companies: data.companies,
              onNotify: notify,
            }),
            /*#__PURE__*/ React.createElement(ConferenceQueueView, {
              onNotify: notify,
              onView: setViewer,
              companies: data.companies,
            }),
          ),
        view === "perfil" &&
          /*#__PURE__*/ React.createElement(ProfileView, {
            currentUser: currentUser,
            themePreference: themePreference,
            onSetThemeChoice: setThemeChoice,
            onNotify: notify,
            onUpdateCurrentUser: updateCurrentUser,
            onLogout: () => handleLogout("manual"),
            onOpenUsersManagement: () => setView("usuarios"),
          }),
        view === "usuarios" &&
          can(currentUser, "gerenciarUsuarios") &&
          /*#__PURE__*/ React.createElement(UsersManagementView, {
            currentUser: currentUser,
            onNotify: notify,
            onBack: () => setView("perfil"),
          }),
      ),
    ),
    atDocAberto &&
      /*#__PURE__*/ React.createElement(AtualizarDocumentoModal, {
        doc: atDocAberto,
        company: data.companies.find((c) => c.id === atDocAberto.companyId) || null,
        companies: data.companies,
        onClose: limparAtDeepLink,
        onNotify: notify,
        onDone: limparAtDeepLink,
      }),
    /*#__PURE__*/ React.createElement(ChatDrawer, {
      open: chatOpen,
      onClose: () => setChatOpen(false),
      companies: data.companies,
      totals: data,
      onNotify: notify,
      onOpenCompany: openCompanyFromChat,
      onOpenDocument: openDocumentFromChat,
      onView: setViewer,
      screenContext: { view, company: view === "company" ? selectedCompany : null },
      seedQuery: chatSeed,
      onSeedConsumed: () => setChatSeed(null),
      isAdmin: can(currentUser, "editarDocumentos"),
    }),
    // Botão flutuante do Assistente (2026-10, pedido da Iasmin): visível em
    // qualquer tela do portal; só abre o MESMO ChatDrawer (setChatOpen) — não
    // mexe em filtros, formulários, página ou dados. Some enquanto o painel
    // está aberto (o painel já tem o próprio botão de fechar).
    can(currentUser, "assistente") &&
      !chatOpen &&
      /*#__PURE__*/ React.createElement(
        "button",
        {
          type: "button",
          className: "assistant-fab",
          onClick: () => setChatOpen(true),
          "aria-label": "Abrir o assistente",
          title: "Abrir o assistente",
        },
        /*#__PURE__*/ React.createElement(Sparkles, { size: 18 }),
        /*#__PURE__*/ React.createElement(
          "span",
          { className: "assistant-fab-label" },
          "Assistente",
        ),
      ),
    docsModalCompany &&
      /*#__PURE__*/ React.createElement(DocumentsModal, {
        company: docsModalCompany,
        statusFilter: docsModalFilter,
        onClose: closeDocumentsModal,
        onNotify: notify,
        onView: setViewer,
      }),
    /*#__PURE__*/ React.createElement(ViewerModal, {
      viewer: viewer,
      onClose: closeViewer,
    }),
    toast &&
      /*#__PURE__*/ React.createElement(
        "div",
        {
          className:
            "toast " + (toast.tone === "info" ? "toast-info" : "toast-error"),
        },
        toast.tone === "info"
          ? /*#__PURE__*/ React.createElement(HelpCircle, { size: 15 })
          : /*#__PURE__*/ React.createElement(AlertOctagon, { size: 15 }),
        toast.text,
      ),
  );
}
