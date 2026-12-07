/* js/auth/acesso-pendente.js — Tela de acesso pendente de autorização. */
/* =========================================================================
   ACESSO PENDENTE (2026-11) — cadastro concluído e confirmado por e-mail,
   mas ainda SEM autorização de um administrador. É a ÚNICA tela que a
   pessoa enxerga: nenhum documento, download, solicitação ou informação
   interna é carregado (e o servidor recusa essas chamadas de qualquer
   jeito). Confere o status a cada 30 s; ao ser autorizada, entra sozinha.
   ========================================================================= */
function AcessoPendenteScreen({ user, onStatus, onLogout }) {
  const [verificando, setVerificando] = useState(false);
  const [msg, setMsg] = useState("");
  async function verificar(manual) {
    if (verificando) return;
    setVerificando(true);
    try {
      const { json } = await chamarAuth("/api/auth/sessao", { method: "GET" });
      if (json.ok && json.user) {
        if (json.user.status !== "aguardando_autorizacao") onStatus(json.user);
        else if (manual) setMsg("Seu acesso ainda não foi autorizado.");
      }
    } catch (e) {
      if (manual) setMsg("Não foi possível verificar agora. Tente novamente.");
    }
    setVerificando(false);
  }
  useEffect(() => {
    const t = setInterval(() => verificar(false), 30000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "login-screen" },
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
      /*#__PURE__*/ React.createElement("h1", { className: "login-title" }, "Cadastro concluído"),
      /*#__PURE__*/ React.createElement(
        "p",
        { className: "login-sub" },
        user?.nome ? `Olá, ${user.nome}` : "Olá",
      ),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "login-hint", role: "status" },
        /*#__PURE__*/ React.createElement(Lock, { size: 14 }),
        " ",
        MSG_ACESSO_PENDENTE,
      ),
      /*#__PURE__*/ React.createElement(
        "div",
        { style: { textAlign: "center", marginBottom: 14 } },
        /*#__PURE__*/ React.createElement(
          "span",
          { className: "status-badge status-proximo" },
          "Acesso pendente de autorização",
        ),
      ),
      msg &&
        /*#__PURE__*/ React.createElement("div", { className: "login-hint" }, msg),
      /*#__PURE__*/ React.createElement(
        "button",
        {
          className: "login-submit",
          type: "button",
          onClick: () => {
            setMsg("");
            verificar(true);
          },
          disabled: verificando,
        },
        verificando ? "Verificando..." : "Verificar novamente",
      ),
      /*#__PURE__*/ React.createElement(
        "button",
        { type: "button", className: "login-alt-link", onClick: onLogout },
        "Sair",
      ),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "login-footer" },
        "Grupoprima Logística · Ambiente corporativo",
      ),
    ),
  );
}
/** atualizarAvisoInatividade: faixa (fora da árvore React, para valer em
 *  QUALQUER tela) que avisa, nos últimos 2 minutos, que a sessão vai expirar
 *  por inatividade. `segundos == null` remove a faixa. Qualquer clique/tecla
 *  já conta como atividade e a faixa some sozinha. */
function atualizarAvisoInatividade(segundos) {
  if (typeof document === "undefined") return;
  let el = document.getElementById("portal-aviso-inatividade");
  if (segundos == null) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement("div");
    el.id = "portal-aviso-inatividade";
    el.setAttribute("role", "alert");
    el.style.cssText =
      "position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:99999;background:#003753;color:#fff;padding:12px 18px;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,0.35);font:600 13px/1.3 inherit;display:flex;align-items:center;gap:12px;max-width:92vw;";
    const txt = document.createElement("span");
    txt.id = "portal-aviso-inatividade-txt";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "Continuar conectado";
    btn.style.cssText = "background:#6BFE9C;color:#003753;border:none;border-radius:8px;padding:6px 12px;font-weight:700;cursor:pointer;";
    el.appendChild(txt);
    el.appendChild(btn);
    document.body.appendChild(el);
  }
  const mm = Math.floor(segundos / 60);
  const ss = String(segundos % 60).padStart(2, "0");
  const txt = document.getElementById("portal-aviso-inatividade-txt");
  if (txt) txt.textContent = `Sua sessão expira em ${mm}:${ss} por inatividade.`;
}
