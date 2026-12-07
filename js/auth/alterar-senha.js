/* js/auth/alterar-senha.js — Modal de alteração de senha. */
/* =========================================================================
   MODAL "ALTERAR SENHA" — item 9 do pedido da Iasmin (2026-09-25). Usado
   tanto em Meu Perfil → Dados de acesso (qualquer um dos 3 perfis, todos
   podem alterar a própria senha) quanto, indiretamente, pelo Administrador
   ao redefinir a senha de outra pessoa em "Gerenciar usuários" (nesse caso
   a senha simplesmente volta pra inicial — ver ResetPasswordUsuario em
   UsersManagementView, um fluxo mais simples que não passa por aqui).
   ========================================================================= */ function ChangePasswordModal(
  { user, onClose, onNotify, onChanged, contexto = "voluntaria" },
) {
  const [senhaAtual, setSenhaAtual] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [confirmarSenha, setConfirmarSenha] = useState("");
  const [showAtual, setShowAtual] = useState(false);
  const [showNova, setShowNova] = useState(false);
  const [showConfirmar, setShowConfirmar] = useState(false);
  const [erro, setErro] = useState("");
  const [status, setStatus] = useState("idle"); // idle | loading | success
  async function handleSubmit(e) {
    if (e) e.preventDefault();
    if (status !== "idle") return;
    setErro("");
    if (!senhaAtual) {
      setErro("Informe sua senha atual.");
      return;
    }
    if (!novaSenha) {
      setErro("Informe a nova senha.");
      return;
    }
    if (confirmarSenha !== novaSenha) {
      setErro("A confirmação deve ser exatamente igual à nova senha.");
      return;
    }
    if (novaSenha === senhaAtual) {
      setErro("A nova senha não pode ser igual à senha atual.");
      return;
    }
    if (!senhaAtendeRequisitoMinimo(novaSenha)) {
      setErro(REQUISITO_SENHA_MSG);
      return;
    }
    setStatus("loading");
    // A senha atual é conferida pelo SERVIDOR (POST /api/auth/alterar-senha).
    const result = await trocarSenhaUsuario(user.id, novaSenha, senhaAtual);
    if (!result.ok) {
      setStatus("idle");
      setErro(result.message);
      return;
    }
    logDocumentAction("trocou_senha", { contexto });
    setStatus("success");
    onNotify && onNotify("Senha alterada com sucesso.", "info");
    setTimeout(() => onChanged && onChanged(), 700);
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
            /*#__PURE__*/ React.createElement(Lock, { size: 16 }),
            " Alterar senha",
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "docs-modal-sub" },
            user?.nome,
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
        status === "success" &&
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "login-success-note" },
            /*#__PURE__*/ React.createElement(CheckCircle2, { size: 14 }),
            " Senha alterada com sucesso.",
          ),
        erro &&
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "login-error" },
            /*#__PURE__*/ React.createElement(AlertTriangle, { size: 14 }),
            " ",
            erro,
          ),
        renderCampoSenha({
          label: "Senha atual",
          value: senhaAtual,
          onChange: setSenhaAtual,
          show: showAtual,
          onToggleShow: () => setShowAtual((v) => !v),
          placeholder: "Digite sua senha atual",
          autoFocus: true,
          autoComplete: "current-password",
        }),
        renderCampoSenha({
          label: "Nova senha",
          value: novaSenha,
          onChange: setNovaSenha,
          show: showNova,
          onToggleShow: () => setShowNova((v) => !v),
          placeholder: "Digite a nova senha",
          autoComplete: "new-password",
        }),
        renderCampoSenha({
          label: "Confirmar nova senha",
          value: confirmarSenha,
          onChange: setConfirmarSenha,
          show: showConfirmar,
          onToggleShow: () => setShowConfirmar((v) => !v),
          placeholder: "Repita a nova senha",
          autoComplete: "new-password",
        }),
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "login-hint" },
          /*#__PURE__*/ React.createElement(Lock, { size: 14 }),
          " ",
          REQUISITO_SENHA_MSG,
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
            status === "loading" ? "Salvando..." : "Alterar senha",
          ),
        ),
      ),
    ),
  );
}
