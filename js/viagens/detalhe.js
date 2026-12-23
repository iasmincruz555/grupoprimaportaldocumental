/* js/viagens/detalhe.js — Viagens e Despesas: detalhe, usuários e notificações. */
/* ---------- Detalhe da viagem ---------- */
function VgDetalhe({ id, me, onVoltar, onEditar, onNotify, onView, onMudou }) {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState(null);
  const [aba, setAba] = useState("resumo");
  const [modal, setModal] = useState(null);
  const carregar = React.useCallback(() => {
    return vgApi("GET", "/viagens/" + encodeURIComponent(id))
      .then((r) => { setDados(r); setErro(null); })
      .catch((e) => setErro(e.message));
  }, [id]);
  useEffect(() => { setDados(null); setAba("resumo"); carregar(); }, [carregar]);
  if (erro && !dados) return vgEl("div", null, vgEl("button", { type: "button", className: "link-btn vg-voltar", onClick: onVoltar }, vgEl(ArrowLeft, { size: 14 }), " Voltar"), vgEl("div", { className: "fin-banner" }, vgEl(AlertTriangle, { size: 15 }), " ", erro));
  if (!dados) return vgEl("div", { className: "empty-state" }, "Carregando...");
  const v = dados.viagem;
  const acoes = v.acoes || [];
  const temPrestacao = VG_STATUS_PRESTACAO.includes(v.status) || !!v.prestacao;
  const motivoAtual = (() => {
    const dec = { devolvida: "devolvida", ajuste_solicitado: "ajuste_solicitado", reprovada: "reprovada" }[v.status];
    const m = dec && (dados.aprovacoes || []).filter((a) => a.decisao === dec).pop();
    return m ? m.motivo : "";
  })();
  async function executar(acao, entrada) {
    await vgApi("POST", `/viagens/${encodeURIComponent(v.id)}/acoes/${acao}`, { corpo: entrada || {} });
    setModal(null);
    onNotify?.(VG_MSG_ACAO[acao] || "Pronto.", "info");
    onMudou?.();
    await carregar();
  }
  function abrir(acao) {
    const cfg = vgConfigModalAcao(v, acao);
    if (cfg) setModal({ ...cfg, onClose: () => setModal(null), onConfirmar: (x) => executar(acao, x) });
  }
  const botoes = [
    acoes.includes("salvar_rascunho") && ["editar", "Editar solicitação", "vg-btn-neutro", () => onEditar(v.id)],
    acoes.includes("aprovar") && ["aprovar", "Aprovar", "vg-btn-ok", () => abrir("aprovar")],
    acoes.includes("devolver") && ["devolver", "Devolver para ajuste", "vg-btn-neutro", () => abrir("devolver")],
    acoes.includes("reprovar") && ["reprovar", "Reprovar", "vg-btn-perigo", () => abrir("reprovar")],
    acoes.includes("registrar_adiantamento") && ["registrar_adiantamento", "Registrar adiantamento", "vg-btn-ok", () => abrir("registrar_adiantamento")],
    acoes.includes("aprovar_prestacao") && ["aprovar_prestacao", "Aprovar prestação", "vg-btn-ok", () => abrir("aprovar_prestacao")],
    acoes.includes("solicitar_ajuste") && ["solicitar_ajuste", "Solicitar ajuste", "vg-btn-neutro", () => abrir("solicitar_ajuste")],
    acoes.includes("registrar_acerto") && ["registrar_acerto", "Registrar acerto financeiro", "vg-btn-ok", () => abrir("registrar_acerto")],
    acoes.includes("cancelar") && ["cancelar", "Cancelar viagem", "vg-btn-perigo", () => abrir("cancelar")],
  ].filter(Boolean);
  // Explica por que o botão de aprovação não aparece (a regra vem do servidor; aqui só se informa).
  const avisoSemAprovacao = (() => {
    const emAnalise = v.status === "aguardando_aprovacao" || v.status === "prestacao_em_analise";
    if (!emAnalise || acoes.includes("aprovar") || acoes.includes("aprovar_prestacao")) return "";
    const etapa = v.status === "aguardando_aprovacao" ? "a aprovação da solicitação" : "a análise da prestação de contas";
    if (me.perfil === "administrador" && v.ehDono) return `Você é o solicitante desta viagem. Por regra de segregação, outro administrador precisa fazer ${etapa}.`;
    if (me.perfil === "consultor" && v.ehDono) return `Aguardando ${etapa} pelo gestor${v.gestorNome ? " (" + v.gestorNome + ")" : ""}.`;
    if (me.perfil === "financeiro") return "";
    if (me.perfil !== "administrador") return `Somente usuários com perfil Administrador no módulo podem fazer ${etapa}.`;
    return "";
  })();
  const docDisponivel = ["prestacao_em_analise", "finalizada"].includes(v.status);
  const tot = v.totais || {};
  const abaBtn = (k, t) => vgEl("button", { type: "button", className: "vg-tab" + (aba === k ? " ativo" : ""), onClick: () => setAba(k), "data-testid": "vg-aba-" + k }, t);
  return vgEl(
    "div",
    { className: "vg-detalhe", "data-testid": "vg-detalhe" },
    vgEl("button", { type: "button", className: "link-btn vg-voltar", onClick: onVoltar }, vgEl(ArrowLeft, { size: 14 }), " Voltar"),
    vgEl(
      "div",
      { className: "vg-detalhe-topo" },
      vgEl("div", null,
        vgEl("p", { className: "eyebrow-pill" }, `Viagem ${v.id}`),
        vgEl("h2", { className: "vg-h2" }, `${vgDestino(v)} · ${v.cliente || "(sem cliente)"}`),
        vgEl("p", { className: "vg-muted" }, `${v.consultorNome} · ${vgPeriodo(v)}${v.dias ? ` · ${v.dias} dia${v.dias > 1 ? "s" : ""}` : ""} · Gestor: ${v.gestorNome || "—"}`)),
      vgEl("div", { className: "vg-detalhe-status" }, vgEl(VgStatusBadge, { status: v.status, label: v.statusLabel })),
    ),
    motivoAtual && ["devolvida", "ajuste_solicitado", "reprovada"].includes(v.status) && vgEl("div", { className: "vg-aviso-devolucao", "data-testid": "vg-motivo" }, vgEl(AlertTriangle, { size: 15 }), vgEl("div", null, vgEl("strong", null, v.status === "reprovada" ? "Motivo da reprovação: " : "Ajuste solicitado: "), motivoAtual)),
    avisoSemAprovacao && vgEl("div", { className: "vg-aviso-info", "data-testid": "vg-aviso-aprovacao" }, vgEl(AlertTriangle, { size: 15 }), vgEl("div", null, avisoSemAprovacao)),
    (botoes.length > 0 || docDisponivel) && vgEl(
      "div",
      { className: "vg-acoes-barra", "data-testid": "vg-acoes" },
      botoes.map(([k, l, c, fn]) => vgEl("button", { key: k, type: "button", className: "vg-btn " + c, onClick: fn, "data-testid": "vg-acao-" + k }, l)),
      docDisponivel && vgEl("button", { type: "button", className: "mini-download-btn", onClick: () => vgBaixarBlob(`/viagens/${encodeURIComponent(v.id)}/documento.pdf`, "prestacao-de-contas.pdf", onNotify) }, vgEl(Download, { size: 13 }), " Documento final (PDF)"),
      docDisponivel && vgEl("button", { type: "button", className: "mini-download-btn", onClick: () => vgBaixarBlob(`/viagens/${encodeURIComponent(v.id)}/documento.xlsx`, "prestacao-de-contas.xlsx", onNotify) }, vgEl(Download, { size: 13 }), " Excel"),
      vgEl("button", { type: "button", className: "mini-download-btn", onClick: () => vgBaixarBlob(`/viagens/${encodeURIComponent(v.id)}/planilha.xlsx`, `Viagens e Despesas - ${v.id}.xlsx`, onNotify), "data-testid": "vg-planilha-viagem" }, vgEl(Download, { size: 13 }), " Planilha oficial"),
    ),
    vgEl(VgEnvioFinanceiroPainel, { viagem: v, onNotify, onMudou }),
    vgEl("div", { className: "vg-tabs" }, abaBtn("resumo", "Resumo"), temPrestacao && abaBtn("prestacao", "Prestação de contas"), abaBtn("historico", "Histórico")),
    aba === "resumo" && vgEl(
      "div",
      { className: "vg-resumo" },
      vgEl("dl", { className: "vg-dl" },
        [["Motivo", v.motivo], ["Cliente / projeto", v.cliente], ["Destino", vgDestino(v)], ["Período", vgPeriodo(v)], ["Roteiro", v.roteiro || "—"], ["Observações", v.observacoes || "—"]].map(([k, val]) => vgEl(React.Fragment, { key: k }, vgEl("dt", null, k), vgEl("dd", null, val)))),
      vgEl("h4", { className: "vg-h4" }, "Orçamento"),
      vgEl("div", { className: "table-wrap vg-table-scroll" }, vgEl("table", { className: "company-table vg-mini-table" }, vgEl("thead", null, vgEl("tr", null, ["Item", "Categoria", "Valor estimado", "Descrição", "Observação"].map((t) => vgEl("th", { key: t }, t)))), vgEl("tbody", null, (v.orcamento || []).map((o, i) => vgEl("tr", { key: o.id }, vgEl("td", null, i + 1), vgEl("td", null, o.categoria), vgEl("td", { className: "mono" }, vgBRL(o.valorEstimado)), vgEl("td", null, o.descricao || "—"), vgEl("td", null, o.observacao || "—")))))),
      vgEl("div", { className: "vg-total-linha" }, vgEl("span", null, "TOTAL ESTIMADO"), vgEl("strong", null, vgBRL(v.totalEstimado))),
      vgEl("h4", { className: "vg-h4" }, "Adiantamento"),
      vgEl("dl", { className: "vg-dl" },
        [["Adiantamento solicitado", vgBRL(v.adiantamentoSolicitado)], ["Saldo anterior", vgBRL(v.saldoAnterior)], ["Adiantamento recebido", v.adiantamentoRecebido === null || v.adiantamentoRecebido === undefined ? (v.adiantamentoSolicitado > 0 ? "Aguardando o Financeiro" : "—") : vgBRL(v.adiantamentoRecebido)]].map(([k, val]) => vgEl(React.Fragment, { key: k }, vgEl("dt", null, k), vgEl("dd", null, val)))),
      (dados.anexos || []).some((a) => a.tipo === "orcamento") && vgEl(React.Fragment, null, vgEl("h4", { className: "vg-h4" }, "Documentos do orçamento"), vgEl(VgAnexos, { viagemId: v.id, tipo: "orcamento", anexos: dados.anexos, editavel: false, onView, onNotify })),
      v.acertoFinanceiro && vgEl("p", { className: "vg-info" }, `Acerto financeiro registrado por ${v.acertoFinanceiro.porNome} em ${vgDataHoraBR(v.acertoFinanceiro.em)}.`),
    ),
    aba === "prestacao" && vgEl(VgPrestacao, {
      key: v.id + ":" + v.status,
      viagem: v, anexos: dados.anexos || [], editavel: acoes.includes("salvar_prestacao"), me, onView, onNotify,
      onAnexosChange: (fn) => setDados((d) => ({ ...d, anexos: fn(d.anexos || []) })),
      onAtualizou: (nv) => { onMudou?.(); if (nv === null) carregar(); else setDados((d) => ({ ...d, viagem: nv })); },
    }),
    aba === "historico" && vgEl(
      "ol",
      { className: "vg-timeline", "data-testid": "vg-historico" },
      (dados.historico || []).map((h, i) => vgEl("li", { key: i }, vgEl("span", { className: "vg-tl-dot" }), vgEl("div", null, vgEl("strong", null, VG_ACAO_ROTULO[h.acao] || h.acao), vgEl("span", { className: "vg-sub" }, ` · ${h.porNome} · ${vgDataHoraBR(h.em)}`), h.detalhe && h.acao !== "salvar_rascunho" && vgEl("div", { className: "vg-sub" }, h.detalhe)))),
    ),
    modal && vgEl(VgAcaoModal, modal),
  );
}

/* ---------- Usuários do módulo (somente administrador) ---------- */
function VgUsuarioModal({ usuario, administradores, onClose, onSalvo, onNotify }) {
  const novo = !usuario;
  const [nome, setNome] = useState(usuario ? usuario.nome : "");
  const [email, setEmail] = useState(usuario ? usuario.email : "");
  const [perfil, setPerfil] = useState(usuario ? usuario.perfil : "consultor");
  const [gestorId, setGestorId] = useState(usuario ? usuario.gestorId || "" : "");
  const [ativo, setAtivo] = useState(usuario ? usuario.ativo : true);
  const [erro, setErro] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [resultado, setResultado] = useState(null);
  async function salvar(e) {
    e.preventDefault();
    if (ocupado) return;
    if (nome.trim().length < 2) return setErro("Informe o nome.");
    if (novo && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) return setErro("Informe um e-mail válido.");
    if (perfil === "consultor" && !gestorId) return setErro("Escolha o gestor responsável por este consultor.");
    setErro(null); setOcupado(true);
    try {
      const corpo = { nome: nome.trim(), perfil, gestorId: perfil === "consultor" ? gestorId : undefined, ...(novo ? { email: email.trim() } : { ativo }) };
      const r = novo ? await vgApi("POST", "/usuarios", { corpo }) : await vgApi("POST", "/usuarios/" + encodeURIComponent(usuario.uid), { corpo });
      onSalvo();
      if (novo) setResultado(r);
      else { onNotify?.("Usuário atualizado.", "info"); onClose(); }
    } catch (err) { setErro(err.message); }
    setOcupado(false);
  }
  if (resultado) {
    return vgEl(FinModal, { titulo: "Usuário criado", icon: vgEl(UserPlus, { size: 16 }), onClose },
      vgEl("p", null, resultado.emailEnviado ? "Enviamos um e-mail para o usuário definir a própria senha." : "O e-mail automático não pôde ser enviado. Envie o link abaixo ao usuário por um canal seguro (ele vale por pouco tempo e dá acesso à conta)."),
      resultado.linkSenha && vgEl("textarea", { readOnly: true, value: resultado.linkSenha, onFocus: (e) => e.target.select(), style: { minHeight: 90 } }),
      vgEl("div", { className: "homolog-form-actions" }, vgEl("button", { type: "button", className: "doc-download-btn", onClick: onClose }, "Concluir")));
  }
  return vgEl(FinModal, { titulo: novo ? "Novo usuário" : "Editar usuário", subtitulo: novo ? "O usuário recebe um e-mail para definir a senha." : usuario.email, icon: vgEl(UserPlus, { size: 16 }), onClose },
    vgEl("form", { onSubmit: salvar },
      vgEl(FinErro, { erro }),
      vgEl(FinCampo, { rotulo: "Nome" }, vgEl("input", { value: nome, onChange: (e) => setNome(e.target.value), autoFocus: true })),
      novo && vgEl(FinCampo, { rotulo: "E-mail corporativo" }, vgEl("input", { type: "email", value: email, onChange: (e) => setEmail(e.target.value), autoComplete: "off" })),
      vgEl(FinCampo, { rotulo: "Perfil" }, vgEl("select", { value: perfil, onChange: (e) => setPerfil(e.target.value) }, Object.entries(VG_PERFIL_LABEL).map(([k, l]) => vgEl("option", { key: k, value: k }, l)))),
      perfil === "consultor" && vgEl(FinCampo, { rotulo: "Gestor responsável" }, vgEl("select", { value: gestorId, onChange: (e) => setGestorId(e.target.value) }, vgEl("option", { value: "" }, "Selecione"), administradores.map((a) => vgEl("option", { key: a.uid, value: a.uid }, a.nome)))),
      !novo && vgEl("label", { className: "fin-check-field" }, vgEl("input", { type: "checkbox", checked: ativo, onChange: (e) => setAtivo(e.target.checked) }), vgEl("span", null, "Acesso ativo")),
      vgEl(FinAcoesForm, { onCancel: onClose, ocupado, rotuloOk: novo ? "Criar usuário" : "Salvar" })));
}
function VgUsuarios({ me, onNotify, onMudou }) {
  const [lista, setLista] = useState(null);
  const [erro, setErro] = useState(null);
  const [modal, setModal] = useState(null);
  const carregar = () => vgApi("GET", "/usuarios").then((r) => { setLista(r.usuarios); onMudou?.(r.usuarios); setErro(null); }).catch((e) => setErro(e.message));
  useEffect(() => { carregar(); }, []);
  const admins = (lista || []).filter((u) => u.perfil === "administrador" && u.ativo);
  // Gestor geral: Sinval é o gestor responsável de todos (e o único sem gestor) — mesmo e-mail definido no backend.
  const gestorGeral = admins.find((u) => String(u.email || "").toLowerCase() === "sinval@grupoprimalog.com.br");
  return vgEl("div", { className: "vg-lista", "data-testid": "vg-usuarios" },
    vgEl("div", { className: "vg-toolbar" }, vgEl("h2", { className: "vg-h2" }, "Usuários do módulo")),
    vgEl("p", { className: "vg-muted" }, "O acesso vem do login do portal: cada pessoa aparece aqui na primeira vez que abre o módulo (administrador do portal entra como administrador; os demais, como consultor). Aqui você ajusta perfil, gestor responsável e situação."),
    erro && vgEl("div", { className: "fin-banner" }, vgEl(AlertTriangle, { size: 15 }), " ", erro),
    vgEl("div", { className: "table-wrap desktop-only" },
      vgEl("table", { className: "company-table vg-table" },
        vgEl("thead", null, vgEl("tr", null, ["Nome", "E-mail corporativo", "Perfil", "Gestor responsável", "Situação", "Ação"].map((t) => vgEl("th", { key: t }, t)))),
        vgEl("tbody", null, (lista || []).map((u) => vgEl("tr", { key: u.uid },
          vgEl("td", null, u.nome), vgEl("td", null, u.email), vgEl("td", null, VG_PERFIL_LABEL[u.perfil] || u.perfil), vgEl("td", null, (gestorGeral && u.uid !== gestorGeral.uid && u.perfil !== "financeiro" ? gestorGeral.nome : u.gestorNome) || "—"),
          vgEl("td", null, vgEl("span", { className: "status-badge " + (u.ativo ? "status-ok" : "status-cancelada") }, u.ativo ? "Ativo" : "Inativo")),
          vgEl("td", { className: "vg-acoes-cell" },
            vgEl("button", { type: "button", className: "link-btn", onClick: () => setModal({ usuario: u }) }, vgEl(Pencil, { size: 12 }), " Editar")))))),
      lista && lista.length === 0 && vgEl("div", { className: "empty-state" }, "Nenhum usuário cadastrado.")),
    vgEl("div", { className: "company-cards mobile-only", "data-testid": "vg-usuarios-cartoes" },
      (lista || []).map((u) => vgEl("div", { key: u.uid, className: "company-card-mobile" },
        vgEl("div", { className: "company-card-mobile-top" }, vgEl("strong", null, u.nome), vgEl("span", { className: "status-badge " + (u.ativo ? "status-ok" : "status-cancelada") }, u.ativo ? "Ativo" : "Inativo")),
        vgEl("div", { className: "company-card-mobile-row vg-uc-email" }, vgEl("span", null, "E-mail"), vgEl("span", null, u.email)),
        vgEl("div", { className: "company-card-mobile-row" }, vgEl("span", null, "Perfil"), vgEl("span", null, VG_PERFIL_LABEL[u.perfil] || u.perfil)),
        vgEl("div", { className: "company-card-mobile-row" }, vgEl("span", null, "Gestor responsável"), vgEl("span", null, (gestorGeral && u.uid !== gestorGeral.uid && u.perfil !== "financeiro" ? gestorGeral.nome : u.gestorNome) || "—")),
        vgEl("button", { type: "button", className: "company-card-mobile-cta", onClick: () => setModal({ usuario: u }) }, vgEl(Pencil, { size: 13 }), " Editar")))),
    modal && vgEl(VgUsuarioModal, { usuario: modal.usuario, administradores: admins, onClose: () => setModal(null), onSalvo: carregar, onNotify }));
}

/* ---------- Notificações ---------- */
function VgNotificacoes({ onAbrir, onLidas, onNotify }) {
  const [lista, setLista] = useState(null);
  const carregar = () => vgApi("GET", "/notificacoes").then((r) => setLista(r.notificacoes)).catch((e) => onNotify?.(e.message, "error"));
  useEffect(() => { carregar(); }, []);
  async function abrir(n) {
    if (!n.lida) { vgApi("POST", `/notificacoes/${encodeURIComponent(n.id)}/lida`).then(() => onLidas?.()).catch(() => {}); }
    if (n.viagemId) onAbrir(n.viagemId);
  }
  async function todas() {
    try { await vgApi("POST", "/notificacoes/lidas"); await carregar(); onLidas?.(); } catch (e) { onNotify?.(e.message, "error"); }
  }
  return vgEl("div", { className: "vg-lista", "data-testid": "vg-notificacoes" },
    vgEl("div", { className: "vg-toolbar" }, vgEl("h2", { className: "vg-h2" }, "Notificações"), vgEl("button", { type: "button", className: "mini-download-btn", onClick: todas }, "Marcar todas como lidas")),
    vgEl("ul", { className: "vg-notifs" }, (lista || []).map((n) => vgEl("li", { key: n.id, className: "vg-notif" + (n.lida ? "" : " nova"), onClick: () => abrir(n) },
      vgEl("span", { className: "vg-dot vg-dot-" + n.cor }), vgEl("div", null, vgEl("strong", null, n.titulo), vgEl("div", { className: "vg-sub" }, n.mensagem), vgEl("div", { className: "vg-sub" }, vgDataHoraBR(n.criadoEm)))))),
    lista && lista.length === 0 && vgEl("div", { className: "empty-state" }, "Nenhuma notificação por enquanto."));
}

