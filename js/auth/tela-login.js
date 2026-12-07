/* js/auth/tela-login.js — Tela de login. */
function LoginScreen({
  onLogin,
  aviso,
}) {
  const [mode, setMode] = useState("login"); // "login" | "cadastro" | "codigo" (confirmação por e-mail) — item pedido pela Iasmin, 2026-09-25
  const [codigo, setCodigo] = useState("");
  const [reenvioLiberadoEm, setReenvioLiberadoEm] = useState(0);
  const [agoraMs, setAgoraMs] = useState(Date.now());
  const [infoCodigo, setInfoCodigo] = useState("");
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmarSenha, setConfirmarSenha] = useState("");
  const [showSenha, setShowSenha] = useState(false);
  const [showConfirmarSenha, setShowConfirmarSenha] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("idle"); // idle | loading | success
  const googleBtnRef = useRef(null); // "Entrar com Google" (2026-09-29) — ver useEffect abaixo
  function entrarComoLogado(result) {
    setStatus("success");
    setAuditSessionUser(result.user?.nome || result.user?.email || null);
    setTimeout(() => onLogin(result.user), 260);
  }
  // authenticate() agora é assíncrona (consulta a coleção "users" + calcula
  // o hash da senha) — "loading" cobre esse intervalo sem travar a UI.
  async function handleSubmit() {
    if (status === "loading" || status === "success") return;
    setError("");
    setStatus("loading");
    const result = await authenticate({ email, senha }).catch(() => ({
      ok: false,
      message: "Não foi possível verificar seu acesso agora. Tente novamente.",
    }));
    if (!result.ok) {
      setStatus("idle");
      setError(result.message);
      return;
    }
    if (result.user?.status === "ativo") logDocumentAction("login", { email: email.trim() }); // pequena transição antes de revelar o portal, conforme pedido
    entrarComoLogado(result);
  }
  // Cadastro em DUAS etapas (2026-11): 1) nome/e-mail/senha -> o servidor
  // envia um código de 6 dígitos ao e-mail corporativo; 2) o cadastro só
  // passa a existir quando o código é confirmado. Quem confirma entra com
  // status "aguardando autorização" (sem nenhum acesso até um administrador
  // liberar).
  async function handleCadastro() {
    if (status === "loading" || status === "success") return;
    setError("");
    if (senha !== confirmarSenha) {
      setError("A confirmação deve ser exatamente igual à senha.");
      return;
    }
    setStatus("loading");
    const result = await iniciarCadastro({ nome, email, senha }).catch(() => ({
      ok: false,
      message: "Não foi possível iniciar o cadastro agora. Tente novamente.",
    }));
    setStatus("idle");
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setCodigo("");
    setInfoCodigo(`Enviamos um código de 6 dígitos para ${email.trim()}. Ele vale por 10 minutos.`);
    setReenvioLiberadoEm(Date.now() + 60000);
    setMode("codigo");
  }
  async function handleConfirmarCodigo() {
    if (status === "loading" || status === "success") return;
    setError("");
    if (!/^\d{6}$/.test(codigo.trim())) {
      setError("Digite o código de 6 dígitos enviado ao seu e-mail.");
      return;
    }
    setStatus("loading");
    const result = await confirmarCadastro({ email, codigo }).catch(() => ({
      ok: false,
      message: "Não foi possível confirmar o código agora. Tente novamente.",
    }));
    if (!result.ok) {
      setStatus("idle");
      setError(result.message);
      return;
    }
    entrarComoLogado(result);
  }
  async function handleReenviarCodigo() {
    if (status === "loading" || status === "success" || Date.now() < reenvioLiberadoEm) return;
    setError("");
    setStatus("loading");
    const result = await reenviarCodigoCadastro(email).catch(() => ({
      ok: false,
      message: "Não foi possível reenviar o código agora.",
    }));
    setStatus("idle");
    if (!result.ok) {
      setError(result.message);
      if (result.aguardarSegundos) setReenvioLiberadoEm(Date.now() + result.aguardarSegundos * 1000);
      return;
    }
    setCodigo("");
    setInfoCodigo(`Enviamos um novo código para ${email.trim()}. Ele vale por 10 minutos.`);
    setReenvioLiberadoEm(Date.now() + 60000);
  }
  useEffect(() => {
    if (mode !== "codigo") return;
    const t = setInterval(() => setAgoraMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [mode]);
  // "Entrar com Google" (2026-09-29, pedido da Iasmin) — ADICIONAL ao login
  // por senha, nunca substitui. Só funciona pra um e-mail que já é usuário
  // cadastrado no portal (o backend confere isso em /api/auth/google);
  // nunca cria conta nova sozinho.
  async function handleGoogleCredential({ credential }) {
    if (status === "loading" || status === "success") return;
    setError("");
    setStatus("loading");
    const result = await authenticateWithGoogle(credential).catch(() => ({
      ok: false,
      message: "Não foi possível verificar seu acesso com o Google agora.",
    }));
    if (!result.ok) {
      setStatus("idle");
      setError(result.message);
      return;
    }
    logDocumentAction("login_google", { email: result.user?.email });
    entrarComoLogado(result);
  }
  // Inicializa e desenha o botão do Google Identity Services só quando o
  // script carregou, o Client ID já foi configurado (GOOGLE_OAUTH_CONFIGURADO)
  // e estamos no modo "login" (o botão só existe nesse modo — ver render
  // abaixo). Se qualquer uma dessas condições faltar, não faz nada — a tela
  // de login continua funcionando normalmente só com e-mail/senha.
  useEffect(() => {
    if (mode !== "login" || !GOOGLE_OAUTH_CONFIGURADO) return;
    if (!window.google?.accounts?.id || !googleBtnRef.current) return;
    try {
      window.google.accounts.id.initialize({
        client_id: GOOGLE_OAUTH_CLIENT_ID,
        callback: handleGoogleCredential,
      });
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: "outline",
        size: "large",
        text: "continue_with",
        locale: "pt-BR",
        width: 320,
      });
    } catch (e) {
      /* Google Identity Services indisponível — botão simplesmente não aparece. */
    }
  }, [mode]);
  function handleFieldKeyDown(e) {
    if (e.key === "Enter") {
      e.preventDefault();
      mode === "codigo" ? handleConfirmarCodigo() : mode === "cadastro" ? handleCadastro() : handleSubmit();
    }
  }
  function toggleMode() {
    if (status === "loading" || status === "success") return;
    setError("");
    setSenha("");
    setConfirmarSenha("");
    setMode((m) => (m === "login" ? "cadastro" : "login"));
  }
  return /*#__PURE__*/ React.createElement(
    "div",
    {
      className:
        "login-screen" + (status === "success" ? " login-screen-leaving" : ""),
    },
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "login-card" },
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "login-logo-wrap" },
        /*#__PURE__*/ React.createElement("img", {
          className: "login-logo",
          src: GRUPOPRIMA_LOGO,
          alt: "Grupoprima",
        }),
      ),
      /*#__PURE__*/ React.createElement(
        "h1",
        { className: "login-title" },
        mode === "codigo" ? "Confirme seu e-mail" : mode === "cadastro" ? "Criar conta" : "Portal Documental",
      ),
      /*#__PURE__*/ React.createElement(
        "p",
        { className: "login-sub" },
        mode === "codigo"
          ? "Falta pouco para concluir o cadastro"
          : mode === "cadastro"
            ? `Cadastro disponível para e-mails @${PORTAL_EMAIL_DOMAIN}`
            : "Acesse o ambiente corporativo",
      ),
      aviso && mode === "login" &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "login-hint", role: "status" },
          /*#__PURE__*/ React.createElement(Lock, { size: 14 }),
          " ",
          aviso,
        ),
      error &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "login-error" },
          /*#__PURE__*/ React.createElement(AlertOctagon, { size: 14 }),
          " ",
          error,
        ),
      mode === "codigo"
        ? /*#__PURE__*/ React.createElement(
            "div",
            null,
            infoCodigo &&
              /*#__PURE__*/ React.createElement(
                "div",
                { className: "login-hint" },
                /*#__PURE__*/ React.createElement(Mail, { size: 14 }),
                " ",
                infoCodigo,
              ),
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "login-field" },
              /*#__PURE__*/ React.createElement("label", null, "Código de confirmação"),
              /*#__PURE__*/ React.createElement(
                "div",
                { className: "login-field-input-wrap" },
                /*#__PURE__*/ React.createElement(Lock, { size: 15 }),
                /*#__PURE__*/ React.createElement("input", {
                  type: "text",
                  inputMode: "numeric",
                  autoComplete: "one-time-code",
                  autoFocus: true,
                  maxLength: 6,
                  value: codigo,
                  onChange: (e) => setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6)),
                  onKeyDown: handleFieldKeyDown,
                  placeholder: "000000",
                }),
              ),
            ),
            /*#__PURE__*/ React.createElement(
              "button",
              {
                className: "login-submit",
                type: "button",
                onClick: handleConfirmarCodigo,
                disabled: status !== "idle",
              },
              status !== "idle" ? "Confirmando..." : "Confirmar cadastro",
            ),
            /*#__PURE__*/ React.createElement(
              "button",
              {
                type: "button",
                className: "login-alt-link",
                onClick: handleReenviarCodigo,
                disabled: status !== "idle" || agoraMs < reenvioLiberadoEm,
                style: agoraMs < reenvioLiberadoEm ? { opacity: 0.6, cursor: "default" } : undefined,
              },
              agoraMs < reenvioLiberadoEm
                ? `Reenviar código (aguarde ${Math.ceil((reenvioLiberadoEm - agoraMs) / 1000)}s)`
                : "Reenviar código",
            ),
            /*#__PURE__*/ React.createElement(
              "button",
              {
                type: "button",
                className: "login-alt-link",
                onClick: () => {
                  setError("");
                  setCodigo("");
                  setMode("cadastro");
                },
              },
              "Voltar e corrigir meus dados",
            ),
          )
        : mode === "cadastro"
        ? /*#__PURE__*/ React.createElement(
            "div",
            null,
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "login-field" },
              /*#__PURE__*/ React.createElement("label", null, "Nome completo"),
              /*#__PURE__*/ React.createElement(
                "div",
                { className: "login-field-input-wrap" },
                /*#__PURE__*/ React.createElement(UserCircle, { size: 15 }),
                /*#__PURE__*/ React.createElement("input", {
                  type: "text",
                  autoComplete: "name",
                  autoFocus: true,
                  value: nome,
                  onChange: (e) => setNome(e.target.value),
                  onKeyDown: handleFieldKeyDown,
                  placeholder: "Digite seu nome",
                }),
              ),
            ),
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "login-field" },
              /*#__PURE__*/ React.createElement("label", null, "E-mail corporativo"),
              /*#__PURE__*/ React.createElement(
                "div",
                { className: "login-field-input-wrap" },
                /*#__PURE__*/ React.createElement(Mail, { size: 15 }),
                /*#__PURE__*/ React.createElement("input", {
                  type: "email",
                  autoComplete: "username",
                  value: email,
                  onChange: (e) => setEmail(e.target.value),
                  onKeyDown: handleFieldKeyDown,
                  placeholder: `nome@${PORTAL_EMAIL_DOMAIN}`,
                }),
              ),
              /*#__PURE__*/ React.createElement(
                "div",
                { className: "login-domain-hint" },
                `Apenas e-mails @${PORTAL_EMAIL_DOMAIN} podem se cadastrar.`,
              ),
            ),
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "login-field" },
              /*#__PURE__*/ React.createElement("label", null, "Senha"),
              /*#__PURE__*/ React.createElement(
                "div",
                { className: "login-field-input-wrap" },
                /*#__PURE__*/ React.createElement(Lock, { size: 15 }),
                /*#__PURE__*/ React.createElement("input", {
                  type: showSenha ? "text" : "password",
                  "data-pwvisible": showSenha ? "true" : "false",
                  autoComplete: "new-password",
                  value: senha,
                  onChange: (e) => setSenha(e.target.value),
                  onKeyDown: handleFieldKeyDown,
                  placeholder: "Crie uma senha",
                }),
                /*#__PURE__*/ React.createElement(
                  "button",
                  {
                    type: "button",
                    className: "login-password-toggle",
                    onClick: () => setShowSenha((v) => !v),
                    "aria-label": showSenha ? "Ocultar senha" : "Mostrar senha",
                    "aria-pressed": showSenha,
                  },
                  showSenha
                    ? /*#__PURE__*/ React.createElement(EyeOff, { size: 15 })
                    : /*#__PURE__*/ React.createElement(Eye, { size: 15 }),
                ),
              ),
            ),
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "login-field" },
              /*#__PURE__*/ React.createElement("label", null, "Confirmar senha"),
              /*#__PURE__*/ React.createElement(
                "div",
                { className: "login-field-input-wrap" },
                /*#__PURE__*/ React.createElement(Lock, { size: 15 }),
                /*#__PURE__*/ React.createElement("input", {
                  type: showConfirmarSenha ? "text" : "password",
                  "data-pwvisible": showConfirmarSenha ? "true" : "false",
                  autoComplete: "new-password",
                  value: confirmarSenha,
                  onChange: (e) => setConfirmarSenha(e.target.value),
                  onKeyDown: handleFieldKeyDown,
                  placeholder: "Repita a senha",
                }),
                /*#__PURE__*/ React.createElement(
                  "button",
                  {
                    type: "button",
                    className: "login-password-toggle",
                    onClick: () => setShowConfirmarSenha((v) => !v),
                    "aria-label": showConfirmarSenha ? "Ocultar senha" : "Mostrar senha",
                    "aria-pressed": showConfirmarSenha,
                  },
                  showConfirmarSenha
                    ? /*#__PURE__*/ React.createElement(EyeOff, { size: 15 })
                    : /*#__PURE__*/ React.createElement(Eye, { size: 15 }),
                ),
              ),
            ),
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "login-hint" },
              /*#__PURE__*/ React.createElement(Lock, { size: 14 }),
              " ",
              REQUISITO_SENHA_MSG,
            ),
            /*#__PURE__*/ React.createElement(
              "button",
              {
                className: "login-submit",
                type: "button",
                onClick: handleCadastro,
                disabled: status !== "idle",
              },
              status !== "idle" ? "Criando conta..." : "Criar conta",
            ),
            /*#__PURE__*/ React.createElement(
              "button",
              { type: "button", className: "login-alt-link", onClick: toggleMode },
              "Já tem conta? Entrar",
            ),
          )
        : /*#__PURE__*/ React.createElement(
            "div",
            null,
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "login-field" },
              /*#__PURE__*/ React.createElement(
                "label",
                null,
                "E-mail corporativo",
              ),
              /*#__PURE__*/ React.createElement(
                "div",
                { className: "login-field-input-wrap" },
                /*#__PURE__*/ React.createElement(Mail, { size: 15 }),
                /*#__PURE__*/ React.createElement("input", {
                  type: "email",
                  autoComplete: "username",
                  autoFocus: true,
                  value: email,
                  onChange: (e) => setEmail(e.target.value),
                  onKeyDown: handleFieldKeyDown,
                  placeholder: "Digite seu e-mail",
                }),
              ),
            ),
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "login-field" },
              /*#__PURE__*/ React.createElement("label", null, "Senha"),
              /*#__PURE__*/ React.createElement(
                "div",
                { className: "login-field-input-wrap" },
                /*#__PURE__*/ React.createElement(Lock, { size: 15 }),
                /*#__PURE__*/ React.createElement("input", {
                  type: showSenha ? "text" : "password",
                  "data-pwvisible": showSenha ? "true" : "false",
                  autoComplete: "current-password",
                  value: senha,
                  onChange: (e) => setSenha(e.target.value),
                  onKeyDown: handleFieldKeyDown,
                  placeholder: "Digite sua senha",
                }),
                /*#__PURE__*/ React.createElement(
                  "button",
                  {
                    type: "button",
                    className: "login-password-toggle",
                    onClick: () => setShowSenha((v) => !v),
                    "aria-label": showSenha ? "Ocultar senha" : "Mostrar senha",
                    "aria-pressed": showSenha,
                  },
                  showSenha
                    ? /*#__PURE__*/ React.createElement(EyeOff, { size: 15 })
                    : /*#__PURE__*/ React.createElement(Eye, { size: 15 }),
                ),
              ),
            ),
            /*#__PURE__*/ React.createElement(
              "button",
              {
                className: "login-submit",
                type: "button",
                onClick: handleSubmit,
                disabled: status !== "idle",
              },
              status !== "idle" ? "Entrando..." : "Entrar",
            ),
            /*#__PURE__*/ React.createElement(
              "button",
              { type: "button", className: "login-alt-link", onClick: toggleMode },
              "Primeiro acesso? Cadastre-se",
            ),
          ),
      mode === "login" &&
        GOOGLE_OAUTH_CONFIGURADO &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "login-google-block" },
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "login-google-divider" },
            /*#__PURE__*/ React.createElement("span", null, "ou"),
          ),
          /*#__PURE__*/ React.createElement("div", { ref: googleBtnRef }),
        ),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "login-footer" },
        "Grupoprima Logística · Ambiente corporativo",
      ),
    ),
  );
}
