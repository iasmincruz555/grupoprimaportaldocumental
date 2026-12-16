/* js/viagens/tela.js — Tela Viagens e Despesas. */
/* ---------- Módulo (raiz) ---------- */
function ViagensView({ currentUser, onNotify, onView, deepLinkId, onDeepLinkConsumed, reembolsoLinkId, onReembolsoLinkConsumed }) {
  const donoInicial = vgNormEmail(currentUser && currentUser.email);
  const meEmCache = VG_FIREBASE_CONFIGURADO && vgCache.dono === donoInicial && vgDonoPortal === donoInicial && vgTemSessao() ? vgCache.me : null;
  const [fase, setFase] = useState(VG_FIREBASE_CONFIGURADO ? (meEmCache ? "pronto" : "carregando") : "sem_config");
  const [me, setMe] = useState(meEmCache);
  const [msgErro, setMsgErro] = useState("");
  const [tela, setTela] = useState({ nome: "lista" });
  const [refresh, setRefresh] = useState(0);
  const [usuarios, setUsuarios] = useState([]);
  async function carregarMe(promessa) {
    try {
      const m = await (promessa || vgApi("GET", "/me"));
      vgGuardarCache(vgDonoPortal, { me: m });
      setMe(m);
      setFase("pronto");
    } catch (e) {
      if (meEmCache && e.status !== 403) return; // já há dados na tela: uma falha passageira não derruba a aba
      if (e.status === 403) { setMsgErro(e.message); setFase("sem_acesso"); }
      else { setMsgErro(e.message); setFase("erro"); }
    }
  }
  useEffect(() => {
    if (!VG_FIREBASE_CONFIGURADO) return;
    let vivo = true;
    (async () => {
      const dono = vgNormEmail(currentUser && currentUser.email);
      // Usa a pré-carga (iniciada após o login ou ao passar o mouse no menu); sem ela, começa agora.
      const pre = vgPrecarregar(dono);
      try {
        if (pre) await pre.sessao;
        else if (!(vgTemSessao() && vgDonoPortal === dono)) { vgSair(); await vgEntrarComPortal(dono); }
      } catch (e) {
        if (!vivo) return;
        setMsgErro(e.message || "Não foi possível entrar no módulo agora.");
        setFase(e.status === 403 ? "sem_acesso" : "erro");
        return;
      }
      if (!vivo) return;
      // Com dados já em memória a tela está pronta; /me só atualiza em segundo plano.
      await carregarMe(meEmCache ? null : pre && pre.me);
    })();
    return () => { vivo = false; };
  }, []);
  useEffect(() => {
    if (fase !== "pronto") return;
    const t = setInterval(() => { vgApi("GET", "/me").then((m) => setMe((a) => (a ? { ...a, notificacoesNaoLidas: m.notificacoesNaoLidas } : m))).catch(() => {}); }, 60000);
    return () => clearInterval(t);
  }, [fase]);
  useEffect(() => {
    if (fase === "pronto" && me && me.perfil === "administrador") {
      vgApi("GET", "/usuarios").then((r) => setUsuarios(r.usuarios)).catch(() => {});
    }
  }, [fase, me && me.perfil]);
  useEffect(() => {
    if (fase === "pronto" && deepLinkId) {
      setTela({ nome: "detalhe", id: deepLinkId });
      onDeepLinkConsumed?.();
    }
  }, [fase, deepLinkId]);
  // Link direto "?reembolso=ID" (e-mail do fluxo de reembolsos): abre a subárea já na solicitação.
  useEffect(() => {
    if (fase === "pronto" && reembolsoLinkId) setTela({ nome: "reembolsos" });
  }, [fase, reembolsoLinkId]);
  function tentarDeNovo() {
    vgSair();
    setMe(null);
    setFase("carregando");
    setTela({ nome: "lista" });
    (async () => {
      try { await vgEntrarComPortal(currentUser && currentUser.email); await carregarMe(); }
      catch (e) { setMsgErro(e.message || "Não foi possível entrar no módulo agora."); setFase(e.status === 403 ? "sem_acesso" : "erro"); }
    })();
  }
  const mudou = () => setRefresh((r) => r + 1);
  const admin = me && me.perfil === "administrador";
  const abas = !me ? [] : admin
    ? [["lista", "Visão geral"], ["aprovacoes", "Aprovações"], ["minhas", "Minhas viagens"], ["reembolsos", "Reembolsos pontuais"], ["usuarios", "Usuários"]]
    : [["lista", me.perfil === "financeiro" ? "Viagens" : "Minhas viagens"], ["reembolsos", "Reembolsos pontuais"]];
  const naLista = ["lista", "aprovacoes", "minhas", "usuarios", "notificacoes", "reembolsos"].includes(tela.nome);
  let corpo = null;
  if (fase === "sem_config") corpo = vgEl(VgNaoConfigurado);
  else if (fase === "carregando") corpo = vgEl("div", { className: "empty-state" }, "Carregando...");
  else if (fase === "sem_acesso") corpo = vgEl("div", { className: "vg-setup" }, vgEl(Lock, { size: 20 }), vgEl("h2", null, "Acesso não liberado"), vgEl("p", null, msgErro), vgEl("button", { type: "button", className: "doc-download-btn", onClick: tentarDeNovo }, "Tentar novamente"));
  else if (fase === "erro") corpo = vgEl("div", { className: "vg-setup" }, vgEl(AlertTriangle, { size: 20 }), vgEl("h2", null, "Não foi possível carregar o módulo"), vgEl("p", null, msgErro), vgEl("button", { type: "button", className: "doc-download-btn", onClick: tentarDeNovo }, "Tentar novamente"));
  else if (fase === "pronto" && me) {
    if (tela.nome === "detalhe") corpo = vgEl(VgDetalhe, { key: tela.id, id: tela.id, me, onVoltar: () => setTela({ nome: "lista" }), onEditar: (id) => setTela({ nome: "editar", id }), onNotify, onView, onMudou: mudou });
    else if (tela.nome === "nova" || tela.nome === "editar") corpo = vgEl(VgWizard, { me, viagemId: tela.nome === "editar" ? tela.id : null, onNotify, onView, onCancelar: () => setTela(tela.id ? { nome: "detalhe", id: tela.id } : { nome: "lista" }), onConcluido: (vid) => { mudou(); setTela(vid ? { nome: "detalhe", id: vid } : { nome: "lista" }); } });
    else if (tela.nome === "reembolsos") corpo = vgEl(VgReembolsos, { me, onNotify, onView, abrirId: reembolsoLinkId, onAbrirConsumido: onReembolsoLinkConsumed });
    else if (tela.nome === "usuarios") corpo = vgEl(VgUsuarios, { me, onNotify, onMudou: setUsuarios });
    else if (tela.nome === "notificacoes") corpo = vgEl(VgNotificacoes, { onAbrir: (id) => setTela({ nome: "detalhe", id }), onLidas: () => vgApi("GET", "/me").then((m) => setMe((a) => ({ ...a, notificacoesNaoLidas: m.notificacoesNaoLidas }))).catch(() => {}), onNotify });
    else corpo = vgEl(VgLista, { key: tela.nome, me, escopo: tela.nome === "lista" ? "todas" : tela.nome, onAbrir: (id) => setTela({ nome: "detalhe", id }), onNova: () => setTela({ nome: "nova" }), onNotify, refreshKey: refresh, usuarios });
  }
  return vgEl(
    "div",
    { className: "view view-wide vg-view", "data-testid": "vg-view" },
    vgEl("header", { className: "view-header view-header-compact" },
      vgEl("div", null, vgEl("p", { className: "eyebrow-pill" }, "Comercial · Viagens"), vgEl("h1", null, "Viagens e Despesas"),
        vgEl("p", { className: "lede" }, "Solicitação de viagem, adiantamento e prestação de contas em um único registro — do pedido à aprovação final.")),
      fase === "pronto" && me && vgEl("div", { className: "vg-userchip" },
        vgEl("button", { type: "button", className: "vg-bell", "aria-label": "Notificações", onClick: () => setTela({ nome: "notificacoes" }), "data-testid": "vg-bell" }, vgEl(BellIcon, { size: 17 }), me.notificacoesNaoLidas > 0 && vgEl("span", { className: "vg-bell-badge" }, me.notificacoesNaoLidas > 9 ? "9+" : me.notificacoesNaoLidas)),
        vgEl("div", { className: "vg-userchip-txt" }, vgEl("strong", null, me.nome), vgEl("span", null, VG_PERFIL_LABEL[me.perfil])))),
    VG_PROCESSO_ANTIGO_URL && fase === "pronto" && vgEl("div", { className: "fin-banner vg-antigo-banner" }, "O processo antigo (Google Forms) continua disponível durante a transição: ", vgEl("a", { href: VG_PROCESSO_ANTIGO_URL, target: "_blank", rel: "noopener noreferrer" }, "abrir formulário"), "."),
    fase === "pronto" && me && naLista && vgEl("nav", { className: "vg-tabs vg-tabs-main" }, abas.map(([k, t]) => vgEl("button", { key: k, type: "button", className: "vg-tab" + (tela.nome === k ? " ativo" : ""), onClick: () => setTela({ nome: k }), "data-testid": "vg-tab-" + k }, t))),
    corpo,
  );
}
/* VG_BLOCK_END */

/* LG_BLOCK_START */
