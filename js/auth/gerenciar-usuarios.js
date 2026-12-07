/* js/auth/gerenciar-usuarios.js — Gerenciamento de usuários (Administrador). */
/* =========================================================================
   "GERENCIAR USUÁRIOS" — item 14 do pedido da Iasmin (2026-09-25), área
   exclusiva do Administrador. Alcançada a partir de Meu Perfil → seção
   "Gerenciar usuários" (não é um item novo na barra lateral — mantém o
   menu enxuto). Reaproveita company-table (mesmo padrão de listagem já
   usado no resto do portal) + docs-modal (formulário de criar/editar).
   ========================================================================= */ const USER_STATUS_META =
  {
    ativo: { label: "Ativo", className: "status-ok" },
    inativo: { label: "Inativo", className: "status-vencido" },
    aguardando_autorizacao: { label: "Aguardando autorização", className: "status-proximo" },
  };
/* Rótulos do histórico de acesso de cada usuário (quem autorizou/alterou, quando). */
const HISTORICO_ACESSO_LABELS = {
  cadastro_confirmado: "Cadastro confirmado por e-mail",
  acesso_autorizado: "Acesso autorizado",
  perfil_alterado: "Nível de acesso alterado",
  acesso_revogado: "Acesso revogado",
  acesso_reativado: "Acesso reativado",
  criado_pelo_administrador: "Cadastro criado pelo administrador",
  senha_redefinida: "Senha redefinida pelo administrador",
};
function descreverEventoHistoricoAcesso(ev) {
  const base = HISTORICO_ACESSO_LABELS[ev.evento] || ev.evento;
  if (ev.evento === "acesso_autorizado" && ev.perfil) return `${base} — nível ${PERFIL_LABELS[ev.perfil] || ev.perfil}`;
  if (ev.evento === "perfil_alterado") return `${base}: ${PERFIL_LABELS[ev.de] || ev.de || "—"} → ${PERFIL_LABELS[ev.para] || ev.para}`;
  if (ev.evento === "criado_pelo_administrador" && ev.perfil) return `${base} — nível ${PERFIL_LABELS[ev.perfil] || ev.perfil}`;
  return base;
}
function UserFormModal({ mode, initial, onClose, onSave }) {
  const [nome, setNome] = useState(initial?.nome || "");
  const [email, setEmail] = useState(initial?.email || "");
  const [perfil, setPerfil] = useState(initial?.perfil || "usuario");
  const [erro, setErro] = useState("");
  const [status, setStatus] = useState("idle");
  async function handleSubmit(e) {
    if (e) e.preventDefault();
    if (status !== "idle") return;
    setErro("");
    if (!nome.trim()) {
      setErro("Informe o nome completo.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErro("Informe um e-mail em formato válido.");
      return;
    }
    setStatus("loading");
    const result = await onSave({ nome: nome.trim(), email: email.trim(), perfil });
    if (result && result.ok === false) {
      setStatus("idle");
      setErro(result.message || "Não foi possível salvar o usuário.");
      return;
    }
    setStatus("success");
  }
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "docs-modal-overlay", onClick: onClose },
    /*#__PURE__*/ React.createElement(
      "div",
      {
        className: "docs-modal homolog-form-modal",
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
            /*#__PURE__*/ React.createElement(UserPlus, { size: 16 }),
            " ",
            mode === "editar" ? "Editar usuário" : "Novo usuário",
          ),
          mode === "novo" &&
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "docs-modal-sub" },
              "Entra com a senha inicial padrão do portal",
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
          /*#__PURE__*/ React.createElement("label", null, "Nome completo"),
          /*#__PURE__*/ React.createElement("input", {
            type: "text",
            value: nome,
            onChange: (e) => setNome(e.target.value),
            placeholder: "Nome e sobrenome",
            autoFocus: true,
          }),
        ),
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "homolog-field" },
          /*#__PURE__*/ React.createElement("label", null, "E-mail corporativo"),
          /*#__PURE__*/ React.createElement("input", {
            type: "email",
            value: email,
            onChange: (e) => setEmail(e.target.value),
            placeholder: "nome@grupoprimalog.com.br",
            disabled: mode === "editar",
          }),
        ),
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "homolog-field" },
          /*#__PURE__*/ React.createElement("label", null, "Perfil de acesso"),
          /*#__PURE__*/ React.createElement(
            "select",
            {
              value: perfil,
              onChange: (e) => setPerfil(e.target.value),
            },
            /*#__PURE__*/ React.createElement("option", { value: "admin" }, "Administrador"),
            /*#__PURE__*/ React.createElement("option", { value: "comercial" }, "Comercial"),
            /*#__PURE__*/ React.createElement("option", { value: "usuario" }, "Usuário"),
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "homolog-form-actions" },
          /*#__PURE__*/ React.createElement(
            "button",
            {
              type: "button",
              className: "filters-clear-btn",
              onClick: onClose,
              style: { flex: "none" },
            },
            "Cancelar",
          ),
          /*#__PURE__*/ React.createElement(
            "button",
            {
              type: "submit",
              className: "doc-download-btn",
              disabled: status !== "idle",
            },
            status === "loading" ? "Salvando..." : "Salvar",
          ),
        ),
      ),
    ),
  );
}
function UsersManagementView({ currentUser, onNotify, onBack }) {
  const [usuarios, setUsuarios] = useState(null);
  const [formMode, setFormMode] = useState(null); // null | "novo" | "editar"
  const [usuarioEditando, setUsuarioEditando] = useState(null);
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(null);
  const [autorizandoId, setAutorizandoId] = useState(null);
  const [perfilAutorizar, setPerfilAutorizar] = useState("usuario");
  const [historicoAbertoId, setHistoricoAbertoId] = useState(null);
  const [soPendentes, setSoPendentes] = useState(false);
  async function carregar() {
    const lista = await listUsersDb();
    // cadastros aguardando autorização aparecem primeiro; depois, ordem alfabética
    const pend = (u) => (u.status === "aguardando_autorizacao" ? 0 : 1);
    setUsuarios(lista.slice().sort((a, b) => pend(a) - pend(b) || (a.nome || "").localeCompare(b.nome || "")));
  }
  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Defesa em profundidade (item 15 do pedido): mesmo que alguém chegue
  // nesta view sem passar pelo botão (ex.: manipulando o estado da página
  // diretamente), a tela nunca renderiza a listagem/ações administrativas
  // pra quem não tem a permissão "gerenciarUsuarios".
  if (!can(currentUser, "gerenciarUsuarios")) {
    return /*#__PURE__*/ React.createElement(
      "div",
      { className: "view" },
      /*#__PURE__*/ React.createElement(
        "p",
        { className: "empty-note" },
        "Você não tem permissão para acessar esta área.",
      ),
    );
  }
  async function handleCriar({ nome, email, perfil }) {
    const r = await criarUsuarioAdmin({ nome, email, perfil });
    if (!r.ok) return { ok: false, message: r.message };
    logDocumentAction("criou_usuario", { usuarioCriado: email, perfil });
    onNotify && onNotify(`Usuário ${nome} criado com a senha inicial padrão.`, "info");
    setFormMode(null);
    carregar();
    return { ok: true };
  }
  async function handleEditar(userId, { nome, perfil }) {
    const anterior = usuarios.find((u) => u.id === userId);
    const r = await editarUsuarioAdmin(userId, { nome, perfil });
    if (!r.ok) return { ok: false, message: r.message };
    logDocumentAction("editou_usuario", { usuarioEditado: anterior?.email });
    if (anterior && anterior.perfil !== perfil) {
      logDocumentAction("alterou_perfil_usuario", {
        usuarioEditado: anterior.email,
        de: anterior.perfil,
        para: perfil,
      });
    }
    setFormMode(null);
    setUsuarioEditando(null);
    carregar();
    return { ok: true };
  }
  async function handleAlternarStatus(u) {
    if (u.id === currentUser.id) {
      onNotify && onNotify("Você não pode desativar o seu próprio acesso.");
      return;
    }
    const novoStatus = u.status === "inativo" ? "ativo" : "inativo";
    const r = await editarUsuarioAdmin(u.id, { status: novoStatus });
    if (!r.ok) {
      onNotify && onNotify(r.message || "Não foi possível atualizar o status agora.");
      return;
    }
    logDocumentAction(
      novoStatus === "inativo" ? "desativou_usuario" : "ativou_usuario",
      { usuarioAlvo: u.email },
    );
    carregar();
  }
  async function handleAutorizar(u) {
    const r = await autorizarUsuarioAdmin(u.id, perfilAutorizar);
    if (!r.ok) {
      onNotify && onNotify(r.message || "Não foi possível autorizar o acesso agora.");
      return;
    }
    logDocumentAction("autorizou_usuario", { usuarioAlvo: u.email, perfil: perfilAutorizar });
    onNotify && onNotify(`Acesso de ${u.nome} autorizado como ${PERFIL_LABELS[perfilAutorizar] || perfilAutorizar}.`, "info");
    setAutorizandoId(null);
    carregar();
  }
  async function handleRedefinirSenha(u) {
    const r = await redefinirSenhaUsuarioAdmin(u.id);
    if (!r.ok) {
      onNotify && onNotify(r.message || "Não foi possível redefinir a senha agora.");
      return;
    }
    logDocumentAction("redefiniu_senha_usuario", { usuarioAlvo: u.email });
    onNotify &&
      onNotify(
        `Senha de ${u.nome} redefinida para a senha inicial padrão.`,
        "info",
      );
    carregar();
  }
  async function handleExcluir(u) {
    if (u.id === currentUser.id) {
      onNotify && onNotify("Você não pode excluir o seu próprio usuário.");
      setConfirmandoExclusao(null);
      return;
    }
    const r = await excluirUsuarioAdmin(u.id);
    setConfirmandoExclusao(null);
    if (!r.ok) {
      onNotify && onNotify(r.message || "Não foi possível excluir o usuário agora.");
      return;
    }
    logDocumentAction("excluiu_usuario", { usuarioAlvo: u.email });
    carregar();
  }
  const pendentes = (usuarios || []).filter((u) => u.status === "aguardando_autorizacao");
  const listaVisivel = soPendentes ? pendentes : usuarios || [];
  const usuarioHistorico = (usuarios || []).find((u) => u.id === historicoAbertoId) || null;
  /** Ações de um cadastro AGUARDANDO AUTORIZAÇÃO: o administrador escolhe um dos
   *  níveis de acesso que já existem (Usuário, Comercial, Administrador). */
  function acoesPendente(u) {
    return /*#__PURE__*/ React.createElement(
      "div",
      { style: { display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" } },
      autorizandoId === u.id
        ? [
            /*#__PURE__*/ React.createElement(
              "select",
              {
                key: "sel",
                value: perfilAutorizar,
                onChange: (e) => setPerfilAutorizar(e.target.value),
                "aria-label": "Nível de acesso",
              },
              /*#__PURE__*/ React.createElement("option", { value: "usuario" }, "Usuário"),
              /*#__PURE__*/ React.createElement("option", { value: "comercial" }, "Comercial"),
              /*#__PURE__*/ React.createElement("option", { value: "admin" }, "Administrador"),
            ),
            /*#__PURE__*/ React.createElement(
              "button",
              { key: "ok", className: "doc-download-btn", onClick: () => handleAutorizar(u) },
              "Confirmar autorização",
            ),
            /*#__PURE__*/ React.createElement(
              "button",
              { key: "no", className: "doc-view-btn", onClick: () => setAutorizandoId(null) },
              "Cancelar",
            ),
          ]
        : /*#__PURE__*/ React.createElement(
            "button",
            {
              className: "doc-download-btn",
              onClick: () => {
                setPerfilAutorizar("usuario");
                setAutorizandoId(u.id);
              },
            },
            "Autorizar acesso",
          ),
      /*#__PURE__*/ React.createElement(
        "button",
        {
          className: "doc-view-btn",
          onClick: () => setHistoricoAbertoId(historicoAbertoId === u.id ? null : u.id),
        },
        "Histórico",
      ),
      confirmandoExclusao === u.id
        ? /*#__PURE__*/ React.createElement(
            "span",
            { className: "doc-row-delete-confirm" },
            /*#__PURE__*/ React.createElement(
              "button",
              { className: "doc-row-delete-btn", onClick: () => handleExcluir(u) },
              "Confirmar exclusão",
            ),
            /*#__PURE__*/ React.createElement(
              "button",
              { className: "doc-view-btn", onClick: () => setConfirmandoExclusao(null) },
              "Cancelar",
            ),
          )
        : /*#__PURE__*/ React.createElement(
            "button",
            { className: "doc-row-delete-btn", onClick: () => setConfirmandoExclusao(u.id) },
            /*#__PURE__*/ React.createElement(Trash2, { size: 12 }),
            " Excluir",
          ),
    );
  }
  function botaoHistorico(u) {
    return /*#__PURE__*/ React.createElement(
      "button",
      {
        className: "doc-view-btn",
        onClick: () => setHistoricoAbertoId(historicoAbertoId === u.id ? null : u.id),
      },
      "Histórico",
    );
  }
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "view" },
    /*#__PURE__*/ React.createElement(
      "header",
      { className: "view-header view-header-compact" },
      /*#__PURE__*/ React.createElement(
        "div",
        null,
        /*#__PURE__*/ React.createElement(
          "button",
          { className: "link-btn", onClick: onBack, style: { marginBottom: 8 } },
          /*#__PURE__*/ React.createElement(ArrowLeft, { size: 14 }),
          " Meu Perfil",
        ),
        /*#__PURE__*/ React.createElement("h1", null, "Gerenciar usuários"),
        /*#__PURE__*/ React.createElement(
          "p",
          { className: "lede" },
          "Crie contas, altere perfis de acesso e gerencie o status de cada usuário do portal.",
        ),
      ),
      /*#__PURE__*/ React.createElement(
        "button",
        {
          className: "doc-download-btn",
          onClick: () => setFormMode("novo"),
        },
        /*#__PURE__*/ React.createElement(UserPlus, { size: 14 }),
        " Novo usuário",
      ),
    ),
    pendentes.length > 0 &&
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "login-hint", role: "status", style: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" } },
        /*#__PURE__*/ React.createElement(
          "span",
          null,
          pendentes.length === 1
            ? "1 cadastro aguardando autorização de acesso."
            : `${pendentes.length} cadastros aguardando autorização de acesso.`,
        ),
        /*#__PURE__*/ React.createElement(
          "button",
          { className: "doc-view-btn", onClick: () => setSoPendentes((v) => !v) },
          soPendentes ? "Mostrar todos" : "Mostrar só os pendentes",
        ),
      ),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "table-wrap desktop-only" },
      /*#__PURE__*/ React.createElement(
        "table",
        { className: "company-table" },
        /*#__PURE__*/ React.createElement(
          "thead",
          null,
          /*#__PURE__*/ React.createElement(
            "tr",
            null,
            /*#__PURE__*/ React.createElement("th", null, "Nome"),
            /*#__PURE__*/ React.createElement("th", null, "E-mail"),
            /*#__PURE__*/ React.createElement("th", null, "Perfil"),
            /*#__PURE__*/ React.createElement("th", null, "Status"),
            /*#__PURE__*/ React.createElement("th", null, "Último acesso"),
            /*#__PURE__*/ React.createElement("th", null, "Criado em"),
            /*#__PURE__*/ React.createElement("th", null, "Ações"),
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "tbody",
          null,
          listaVisivel.map((u) =>
            /*#__PURE__*/ React.createElement(
              "tr",
              { key: u.id },
              /*#__PURE__*/ React.createElement("td", null, u.nome),
              /*#__PURE__*/ React.createElement("td", null, u.email),
              /*#__PURE__*/ React.createElement(
                "td",
                null,
                u.status === "aguardando_autorizacao" ? "—" : PERFIL_LABELS[u.perfil] || u.perfil,
              ),
              /*#__PURE__*/ React.createElement(
                "td",
                null,
                /*#__PURE__*/ React.createElement(
                  "span",
                  {
                    className:
                      "status-badge " +
                      (USER_STATUS_META[u.status]?.className || "status-ok"),
                  },
                  USER_STATUS_META[u.status]?.label || "Ativo",
                ),
              ),
              /*#__PURE__*/ React.createElement(
                "td",
                null,
                u.ultimoAcesso ? formatAuditWhen(new Date(u.ultimoAcesso)) : "—",
              ),
              /*#__PURE__*/ React.createElement(
                "td",
                null,
                u.criadoEm ? formatAuditWhen(new Date(u.criadoEm)) : "—",
              ),
              /*#__PURE__*/ React.createElement(
                "td",
                null,
                u.status === "aguardando_autorizacao"
                  ? acoesPendente(u)
                  : /*#__PURE__*/ React.createElement(
                  "div",
                  { style: { display: "flex", gap: 6, flexWrap: "wrap" } },
                  botaoHistorico(u),
                  /*#__PURE__*/ React.createElement(
                    "button",
                    {
                      className: "doc-view-btn",
                      onClick: () => {
                        setUsuarioEditando(u);
                        setFormMode("editar");
                      },
                    },
                    /*#__PURE__*/ React.createElement(Pencil, { size: 12 }),
                    " Editar",
                  ),
                  /*#__PURE__*/ React.createElement(
                    "button",
                    {
                      className: "doc-view-btn",
                      onClick: () => handleRedefinirSenha(u),
                      title: "Volta para a senha inicial padrão",
                    },
                    "Redefinir senha",
                  ),
                  /*#__PURE__*/ React.createElement(
                    "button",
                    {
                      className: "doc-view-btn",
                      disabled: u.id === currentUser.id,
                      title:
                        u.id === currentUser.id
                          ? "Você não pode desativar o seu próprio acesso"
                          : undefined,
                      onClick: () => handleAlternarStatus(u),
                    },
                    u.status === "inativo" ? "Ativar" : "Desativar",
                  ),
                  confirmandoExclusao === u.id
                    ? /*#__PURE__*/ React.createElement(
                        "span",
                        { className: "doc-row-delete-confirm" },
                        /*#__PURE__*/ React.createElement(
                          "button",
                          {
                            className: "doc-row-delete-btn",
                            onClick: () => handleExcluir(u),
                          },
                          "Confirmar exclusão",
                        ),
                        /*#__PURE__*/ React.createElement(
                          "button",
                          {
                            className: "doc-view-btn",
                            onClick: () => setConfirmandoExclusao(null),
                          },
                          "Cancelar",
                        ),
                      )
                    : /*#__PURE__*/ React.createElement(
                        "button",
                        {
                          className: "doc-row-delete-btn",
                          disabled: u.id === currentUser.id,
                          title:
                            u.id === currentUser.id
                              ? "Você não pode excluir o seu próprio usuário"
                              : undefined,
                          onClick: () => setConfirmandoExclusao(u.id),
                        },
                        /*#__PURE__*/ React.createElement(Trash2, { size: 12 }),
                        " Excluir",
                      ),
                ),
              ),
            ),
          ),
        ),
      ),
      usuarios && listaVisivel.length === 0 &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "empty-state" },
          soPendentes ? "Nenhum cadastro aguardando autorização." : "Nenhum usuário cadastrado ainda.",
        ),
    ),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "company-cards mobile-only" },
      listaVisivel.map((u) =>
        /*#__PURE__*/ React.createElement(
          "div",
          { key: u.id, className: "company-card-mobile" },
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "company-card-mobile-top" },
            /*#__PURE__*/ React.createElement("strong", null, u.nome),
            /*#__PURE__*/ React.createElement(
              "span",
              {
                className:
                  "status-badge " +
                  (USER_STATUS_META[u.status]?.className || "status-ok"),
              },
              USER_STATUS_META[u.status]?.label || "Ativo",
            ),
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "company-card-mobile-row" },
            /*#__PURE__*/ React.createElement("span", null, "E-mail"),
            /*#__PURE__*/ React.createElement("span", null, u.email),
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "company-card-mobile-row" },
            /*#__PURE__*/ React.createElement("span", null, "Perfil"),
            /*#__PURE__*/ React.createElement(
              "span",
              null,
              u.status === "aguardando_autorizacao" ? "—" : PERFIL_LABELS[u.perfil] || u.perfil,
            ),
          ),
          u.status === "aguardando_autorizacao"
            ? /*#__PURE__*/ React.createElement("div", { style: { marginTop: 8 } }, acoesPendente(u))
            : /*#__PURE__*/ React.createElement(
            "div",
            { style: { display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 } },
            botaoHistorico(u),
            /*#__PURE__*/ React.createElement(
              "button",
              {
                className: "doc-view-btn",
                onClick: () => {
                  setUsuarioEditando(u);
                  setFormMode("editar");
                },
              },
              "Editar",
            ),
            /*#__PURE__*/ React.createElement(
              "button",
              {
                className: "doc-view-btn",
                onClick: () => handleRedefinirSenha(u),
              },
              "Redefinir senha",
            ),
            /*#__PURE__*/ React.createElement(
              "button",
              {
                className: "doc-view-btn",
                disabled: u.id === currentUser.id,
                onClick: () => handleAlternarStatus(u),
              },
              u.status === "inativo" ? "Ativar" : "Desativar",
            ),
            // Excluir (2026-10-01, paridade mobile/desktop: faltava este
            // botão aqui — só existia na linha da tabela desktop, então no
            // celular não havia NENHUMA forma de excluir um usuário).
            // Mesmo fluxo de confirmação inline já usado na tabela.
            confirmandoExclusao === u.id
              ? /*#__PURE__*/ React.createElement(
                  "span",
                  { className: "doc-row-delete-confirm", style: { display: "flex", gap: 6, flexWrap: "wrap" } },
                  /*#__PURE__*/ React.createElement(
                    "button",
                    {
                      className: "doc-row-delete-btn",
                      onClick: () => handleExcluir(u),
                    },
                    "Confirmar exclusão",
                  ),
                  /*#__PURE__*/ React.createElement(
                    "button",
                    {
                      className: "doc-view-btn",
                      onClick: () => setConfirmandoExclusao(null),
                    },
                    "Cancelar",
                  ),
                )
              : /*#__PURE__*/ React.createElement(
                  "button",
                  {
                    className: "doc-row-delete-btn",
                    disabled: u.id === currentUser.id,
                    onClick: () => setConfirmandoExclusao(u.id),
                  },
                  /*#__PURE__*/ React.createElement(Trash2, { size: 12 }),
                  " Excluir",
                ),
          ),
        ),
      ),
    ),
    usuarioHistorico &&
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "login-hint", style: { display: "block", marginTop: 14 } },
        /*#__PURE__*/ React.createElement(
          "div",
          { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 6 } },
          /*#__PURE__*/ React.createElement("strong", null, `Histórico de acesso — ${usuarioHistorico.nome}`),
          /*#__PURE__*/ React.createElement(
            "button",
            { className: "doc-view-btn", onClick: () => setHistoricoAbertoId(null) },
            "Fechar",
          ),
        ),
        (usuarioHistorico.historicoAcesso || []).length === 0
          ? /*#__PURE__*/ React.createElement("div", null, "Nenhum evento de acesso registrado para este usuário.")
          : (usuarioHistorico.historicoAcesso || [])
              .slice()
              .reverse()
              .map((ev, i) =>
                /*#__PURE__*/ React.createElement(
                  "div",
                  { key: i, style: { padding: "3px 0", fontWeight: 500 } },
                  `${formatAuditWhen(new Date(ev.em))} — ${descreverEventoHistoricoAcesso(ev)}`,
                  ev.porNome ? ` · por ${ev.porNome}${ev.porEmail ? ` (${ev.porEmail})` : ""}` : "",
                ),
              ),
      ),
    formMode &&
      /*#__PURE__*/ React.createElement(UserFormModal, {
        mode: formMode,
        initial: formMode === "editar" ? usuarioEditando : null,
        onClose: () => {
          setFormMode(null);
          setUsuarioEditando(null);
        },
        onSave:
          formMode === "editar"
            ? (dados) => handleEditar(usuarioEditando.id, dados)
            : handleCriar,
      }),
  );
}
