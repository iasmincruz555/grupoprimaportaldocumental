/* js/auth/meu-perfil.js — Tela Meu Perfil. */
/* =========================================================================
   "MEU PERFIL" — pedido explícito da Iasmin, 2026-09-25. Segue a mesma
   composição de header+section-block das demais telas (nunca um estilo
   visual novo) — ver docs de arquitetura no início do arquivo. */ const PERFIL_LABELS =
  {
    admin: "Administrador",
    comercial: "Comercial",
    usuario: "Usuário",
  };
function iniciaisNome(nome) {
  const partes = (nome || "").trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}
/** descreverSessaoAtual: leitura best-effort do navigator.userAgent — não
 *  há (nem poderia haver, sem um backend de sessões real) uma lista de
 *  dispositivos/sessões de verdade; é só a sessão local atual, como pedido
 *  no item 13 ("Dispositivo", "Navegador"). */ function descreverSessaoAtual() {
  const ua = (typeof navigator !== "undefined" && navigator.userAgent) || "";
  let navegador = "Navegador";
  if (/Edg\//.test(ua)) navegador = "Microsoft Edge";
  else if (/Chrome\//.test(ua) && !/Chromium/.test(ua)) navegador = "Google Chrome";
  else if (/Firefox\//.test(ua)) navegador = "Mozilla Firefox";
  else if (/Safari\//.test(ua) && !/Chrome/.test(ua)) navegador = "Safari";
  let dispositivo = "Computador";
  if (/iPhone|iPad|iPod/.test(ua)) dispositivo = "iPhone/iPad";
  else if (/Android/.test(ua)) dispositivo = /Mobile/.test(ua) ? "Celular Android" : "Tablet Android";
  else if (/Macintosh/.test(ua)) dispositivo = "Mac";
  else if (/Windows/.test(ua)) dispositivo = "Windows";
  else if (/Linux/.test(ua)) dispositivo = "Linux";
  return { navegador, dispositivo };
}
/* Ações de auditoria relevantes pro card "Atividade recente" — item 12 do
   pedido explicitamente lista os exemplos abaixo ("apenas informações
   relevantes de segurança e acesso"). Não é a Auditoria completa (essa
   continua exclusiva do Administrador) — é só o subconjunto relacionado a
   login/senha/preferências/documentos, filtrado pro PRÓPRIO usuário. */ const ATIVIDADE_PERFIL_ACOES =
  new Set([
    "login",
    "logout",
    "trocou_senha",
    "cadastrou_propria_conta",
    "atualizou_preferencias",
    "visualizou_documento",
    "baixou_documento",
  ]);
function ProfileView({
  currentUser,
  themePreference,
  onSetThemeChoice,
  onNotify,
  onUpdateCurrentUser,
  onLogout,
  onOpenUsersManagement,
}) {
  const [registro, setRegistro] = useState(null);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [notificacoes, setNotificacoes] = useState(
    currentUser?.preferencias?.notificacoes !== false,
  );
  const [atividade, setAtividade] = useState([]);
  const [mostrarTudoAtividade, setMostrarTudoAtividade] = useState(false);
  async function carregarRegistro() {
    setRegistro(await fetchMeuRegistro());
  }
  useEffect(() => {
    carregarRegistro();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id]);
  useEffect(() => {
    let unsub = null;
    let cancelled = false;
    getDb().then((db) => {
      if (cancelled || !db) return;
      unsub = db.collection("audit_log").onSnapshot(
        (snap) => {
          if (cancelled) return;
          const meu = ((snap && snap.docs) || [])
            .map((d) => d.data())
            .filter(
              (e) =>
                e &&
                e.usuario === currentUser?.nome &&
                ATIVIDADE_PERFIL_ACOES.has(e.action),
            )
            .sort((a, b) => new Date(b.at) - new Date(a.at));
          setAtividade(meu);
        },
        () => {},
      );
    });
    return () => {
      cancelled = true;
      if (unsub) unsub();
    };
  }, [currentUser?.nome]);
  function handleToggleNotificacoes() {
    const next = !notificacoes;
    setNotificacoes(next);
    const novasPreferencias = {
      ...(registro?.preferencias || DEFAULT_PREFERENCIAS_USUARIO),
      notificacoes: next,
    };
    salvarPreferenciasProprias(novasPreferencias).then(
      (ok) => {
        if (ok) {
          onUpdateCurrentUser({ preferencias: novasPreferencias });
          setRegistro((prev) =>
            prev ? { ...prev, preferencias: novasPreferencias } : prev,
          );
          logDocumentAction("atualizou_preferencias", {
            campo: "notificacoes",
            valor: next,
          });
        } else {
          setNotificacoes(!next);
          onNotify &&
            onNotify("Não foi possível salvar a preferência agora.");
        }
      },
    );
  }
  function handleThemeChoice(choice) {
    if (choice === themePreference) return;
    onSetThemeChoice(choice);
    logDocumentAction("atualizou_preferencias", { campo: "tema", valor: choice });
  }
  const perfilLabel = PERFIL_LABELS[currentUser?.perfil] || currentUser?.perfil;
  const sessao = descreverSessaoAtual();
  const atividadeExibida = atividade.slice(0, mostrarTudoAtividade ? 50 : 5);
  const THEME_OPTIONS = [
    { value: "auto", label: "Automático" },
    { value: "light", label: "Claro" },
    { value: "dark", label: "Escuro" },
  ];
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "view profile-view" },
    /*#__PURE__*/ React.createElement(
      "header",
      { className: "view-header view-header-compact" },
      /*#__PURE__*/ React.createElement(
        "div",
        null,
        /*#__PURE__*/ React.createElement("p", { className: "eyebrow-pill" }, "Conta"),
        /*#__PURE__*/ React.createElement("h1", null, "Meu Perfil"),
        /*#__PURE__*/ React.createElement(
          "p",
          { className: "lede" },
          "Gerencie suas informações de acesso e preferências do portal.",
        ),
      ),
    ),
    /*#__PURE__*/ React.createElement(
      "section",
      { className: "section-block" },
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "section-block-head" },
        /*#__PURE__*/ React.createElement(
          "h3",
          { className: "dash-title" },
          "Informações do usuário",
        ),
      ),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "profile-user-card" },
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "profile-avatar" },
          iniciaisNome(currentUser?.nome),
        ),
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "profile-user-info" },
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "profile-user-name" },
            currentUser?.nome,
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "profile-user-email" },
            currentUser?.email,
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "profile-user-meta" },
            /*#__PURE__*/ React.createElement(
              "span",
              {
                className:
                  "status-badge " +
                  (registro?.status === "inativo" ? "status-vencido" : "status-ok"),
              },
              registro?.status === "inativo" ? "Inativo" : "Ativo",
            ),
            /*#__PURE__*/ React.createElement(
              "span",
              { className: "profile-user-meta-item" },
              "Perfil: ",
              perfilLabel,
            ),
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "profile-user-meta profile-user-meta-secondary" },
            /*#__PURE__*/ React.createElement(
              "span",
              null,
              "Criado em ",
              registro?.criadoEm
                ? formatAuditWhen(new Date(registro.criadoEm))
                : "—",
            ),
            /*#__PURE__*/ React.createElement(
              "span",
              null,
              "Último acesso ",
              registro?.ultimoAcesso
                ? formatAuditWhen(new Date(registro.ultimoAcesso))
                : "—",
            ),
          ),
        ),
      ),
    ),
    can(currentUser, "alterarPropriaSenha") &&
      /*#__PURE__*/ React.createElement(
        "section",
        { className: "section-block" },
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "section-block-head" },
          /*#__PURE__*/ React.createElement(
            "h3",
            { className: "dash-title" },
            "Dados de acesso",
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "profile-access-row" },
          /*#__PURE__*/ React.createElement(
            "div",
            null,
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "profile-field-label" },
              "Senha",
            ),
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "profile-field-value" },
              "Senha definida",
            ),
          ),
          /*#__PURE__*/ React.createElement(
            "button",
            {
              className: "doc-download-btn",
              onClick: () => setChangePasswordOpen(true),
            },
            /*#__PURE__*/ React.createElement(Lock, { size: 14 }),
            " Alterar senha",
          ),
        ),
      ),
    can(currentUser, "alterarPropriasPreferencias") &&
      /*#__PURE__*/ React.createElement(
        "section",
        { className: "section-block" },
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "section-block-head" },
          /*#__PURE__*/ React.createElement(
            "h3",
            { className: "dash-title" },
            "Preferências",
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "profile-pref-row" },
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "profile-field-label" },
            "Tema",
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "pref-choice-group" },
            THEME_OPTIONS.map((opt) =>
              /*#__PURE__*/ React.createElement(
                "button",
                {
                  key: opt.value,
                  type: "button",
                  className:
                    "pref-choice" +
                    (themePreference === opt.value ? " active" : ""),
                  onClick: () => handleThemeChoice(opt.value),
                },
                opt.label,
              ),
            ),
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "profile-pref-row" },
          /*#__PURE__*/ React.createElement(
            "div",
            null,
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "profile-field-label" },
              "Notificações",
            ),
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "profile-field-hint" },
              "Receber notificações do portal",
            ),
          ),
          /*#__PURE__*/ React.createElement(
            "button",
            {
              type: "button",
              className: "toggle-switch" + (notificacoes ? " on" : ""),
              onClick: handleToggleNotificacoes,
              role: "switch",
              "aria-checked": notificacoes,
              "aria-label": "Receber notificações do portal",
            },
            /*#__PURE__*/ React.createElement("span", {
              className: "toggle-switch-knob",
            }),
          ),
        ),
      ),
    /*#__PURE__*/ React.createElement(
      "section",
      { className: "section-block" },
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "section-block-head" },
        /*#__PURE__*/ React.createElement(
          "h3",
          { className: "dash-title" },
          "Atividade recente",
        ),
      ),
      atividadeExibida.length === 0
        ? /*#__PURE__*/ React.createElement(
            "p",
            { className: "empty-note" },
            "Nenhuma atividade registrada ainda.",
          )
        : /*#__PURE__*/ React.createElement(
            "div",
            { className: "profile-activity-list" },
            atividadeExibida.map((e, i) =>
              /*#__PURE__*/ React.createElement(
                "div",
                { key: i, className: "profile-activity-item" },
                /*#__PURE__*/ React.createElement(
                  "span",
                  { className: "profile-activity-action" },
                  AUDIT_ACTION_LABELS[e.action] || e.action,
                ),
                /*#__PURE__*/ React.createElement(
                  "span",
                  { className: "profile-activity-when" },
                  formatAuditWhen(new Date(e.at)),
                ),
              ),
            ),
          ),
      atividade.length > 5 &&
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "link-btn",
            style: { marginTop: 10 },
            onClick: () => setMostrarTudoAtividade((v) => !v),
          },
          mostrarTudoAtividade ? "Ver menos" : "Ver atividade completa",
        ),
    ),
    /*#__PURE__*/ React.createElement(
      "section",
      { className: "section-block" },
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "section-block-head" },
        /*#__PURE__*/ React.createElement(
          "h3",
          { className: "dash-title" },
          "Sessão atual",
        ),
      ),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "profile-session-row" },
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "profile-session-info" },
          /*#__PURE__*/ React.createElement(Monitor, { size: 18 }),
          /*#__PURE__*/ React.createElement(
            "div",
            null,
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "profile-field-value" },
              sessao.dispositivo,
              " · ",
              sessao.navegador,
            ),
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "profile-field-hint" },
              "Acesso em ",
              registro?.ultimoAcesso
                ? formatAuditWhen(new Date(registro.ultimoAcesso))
                : "agora",
              " · ",
              /*#__PURE__*/ React.createElement(
                "span",
                { className: "status-badge status-ok" },
                "Sessão atual",
              ),
            ),
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "filters-clear-btn",
            style: { flex: "none" },
            onClick: onLogout,
          },
          /*#__PURE__*/ React.createElement(LogOut, { size: 14 }),
          " Sair da conta",
        ),
      ),
    ),
    can(currentUser, "gerenciarUsuarios") &&
      /*#__PURE__*/ React.createElement(
        "section",
        { className: "section-block" },
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "section-block-head" },
          /*#__PURE__*/ React.createElement(
            "h3",
            { className: "dash-title" },
            "Gerenciar usuários",
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "p",
          { className: "lede", style: { margin: "0 0 12px" } },
          "Crie contas, altere perfis de acesso e gerencie o status de cada usuário do portal.",
        ),
        /*#__PURE__*/ React.createElement(
          "button",
          { className: "doc-download-btn", onClick: onOpenUsersManagement },
          /*#__PURE__*/ React.createElement(UserPlus, { size: 14 }),
          " Gerenciar usuários",
        ),
      ),
    changePasswordOpen &&
      /*#__PURE__*/ React.createElement(ChangePasswordModal, {
        user: currentUser,
        onClose: () => setChangePasswordOpen(false),
        onNotify: onNotify,
        onChanged: () => {
          setChangePasswordOpen(false);
          carregarRegistro();
        },
      }),
  );
}
