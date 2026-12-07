/* js/auth/primeiro-acesso.js — Troca de senha obrigatória no primeiro acesso. */
/* =========================================================================
   PRIMEIRO ACESSO — troca de senha obrigatória (item 10 do pedido da
   Iasmin, 2026-09-25). Toda conta nova entra com a senha inicial padrão
   (definida no servidor) e `precisaTrocarSenha: true`.
   Enquanto esse campo for true, GrupoprimaPortal mostra esta tela no lugar
   do portal (mesmo esquema visual do login, reaproveitando css/login.css)
   — tornando a troca obrigatória antes de continuar, como pedido
   explicitamente ("se tecnicamente possível... tornar obrigatório").
   Não pede "senha atual": a usuária acabou de digitá-la pra entrar. */ function PrimeiroAcessoScreen(
  { user, onSenhaTrocada },
) {
  const [novaSenha, setNovaSenha] = useState("");
  const [confirmarSenha, setConfirmarSenha] = useState("");
  const [showSenha, setShowSenha] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("idle"); // idle | loading | success
  async function handleSubmit() {
    if (status !== "idle") return;
    setError("");
    if (!novaSenha) {
      setError("Informe a nova senha.");
      return;
    }
    if (confirmarSenha !== novaSenha) {
      setError("A confirmação deve ser exatamente igual à nova senha.");
      return;
    }
    setStatus("loading");
    const result = await trocarSenhaUsuario(user?.id, novaSenha).catch(() => ({
      ok: false,
      message: "Não foi possível alterar a senha. Verifique os dados informados.",
    }));
    if (!result.ok) {
      setStatus("idle");
      setError(result.message);
      return;
    }
    logDocumentAction("trocou_senha", { contexto: "primeiro_acesso" });
    setStatus("success");
    setTimeout(() => onSenhaTrocada(), 500);
  }
  function handleKeyDown(e) {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSubmit();
    }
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
        "Atualize sua senha",
      ),
      /*#__PURE__*/ React.createElement(
        "p",
        { className: "login-sub" },
        "Por segurança, recomendamos alterar sua senha inicial antes de continuar.",
      ),
      status === "success"
        ? /*#__PURE__*/ React.createElement(
            "div",
            { className: "login-success-note" },
            /*#__PURE__*/ React.createElement(CheckCircle2, { size: 14 }),
            " Senha alterada com sucesso.",
          )
        : null,
      error &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "login-error" },
          /*#__PURE__*/ React.createElement(AlertOctagon, { size: 14 }),
          " ",
          error,
        ),
      !error &&
        status !== "success" &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "login-hint" },
          /*#__PURE__*/ React.createElement(Lock, { size: 14 }),
          " ",
          REQUISITO_SENHA_MSG,
        ),
      /*#__PURE__*/ React.createElement(
        "div",
        null,
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "login-field" },
          /*#__PURE__*/ React.createElement("label", null, "Nova senha"),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "login-field-input-wrap" },
            /*#__PURE__*/ React.createElement(Lock, { size: 15 }),
            /*#__PURE__*/ React.createElement("input", {
              type: showSenha ? "text" : "password",
              "data-pwvisible": showSenha ? "true" : "false",
              autoComplete: "new-password",
              autoFocus: true,
              value: novaSenha,
              onChange: (e) => setNovaSenha(e.target.value),
              onKeyDown: handleKeyDown,
              placeholder: "Digite a nova senha",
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
          /*#__PURE__*/ React.createElement(
            "label",
            null,
            "Confirmar nova senha",
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "login-field-input-wrap" },
            /*#__PURE__*/ React.createElement(Lock, { size: 15 }),
            /*#__PURE__*/ React.createElement("input", {
              type: showSenha ? "text" : "password",
              "data-pwvisible": showSenha ? "true" : "false",
              autoComplete: "new-password",
              value: confirmarSenha,
              onChange: (e) => setConfirmarSenha(e.target.value),
              onKeyDown: handleKeyDown,
              placeholder: "Repita a nova senha",
            }),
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
          status !== "idle" ? "Salvando..." : "Definir nova senha",
        ),
      ),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "login-footer" },
        "Grupoprima Logística · Ambiente corporativo",
      ),
    ),
  );
}
/** PasswordFieldWithToggle: campo de senha com ícone de mostrar/ocultar —
 *  pedido explícito no modal "Alterar senha" (item 9) pros 3 campos. Função
 *  auxiliar (não componente próprio) pra evitar remount a cada tecla. */ function renderCampoSenha(
  { label, value, onChange, show, onToggleShow, placeholder, autoFocus, autoComplete },
) {
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "login-field" },
    /*#__PURE__*/ React.createElement("label", null, label),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "login-field-input-wrap", style: { width: "100%" } },
      /*#__PURE__*/ React.createElement("input", {
        type: show ? "text" : "password",
        "data-pwvisible": show ? "true" : "false",
        value: value,
        onChange: (e) => onChange(e.target.value),
        placeholder: placeholder,
        autoFocus: !!autoFocus,
        autoComplete: autoComplete || "off",
        style: { paddingLeft: 14 },
      }),
      /*#__PURE__*/ React.createElement(
        "button",
        {
          type: "button",
          className: "login-password-toggle",
          onClick: onToggleShow,
          "aria-label": show ? "Ocultar senha" : "Mostrar senha",
          "aria-pressed": show,
        },
        show
          ? /*#__PURE__*/ React.createElement(EyeOff, { size: 15 })
          : /*#__PURE__*/ React.createElement(Eye, { size: 15 }),
      ),
    ),
  );
}
