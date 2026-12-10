/* js/crm/ui-raiz.js — CRM Comercial: configuração, vínculo com Homologação e view raiz. */
/* ---------- confirmação genérica ---------- */
function CrmConfirmModal({ titulo, texto, rotulo, perigo, onConfirm, onClose, children }) {
  const h = crmH;
  const [ocupado, setOcupado] = useState(false);
  return h(
    CrmModal,
    { titulo, onClose, tamanho: "sm" },
    h("p", { style: { margin: 0, fontSize: 14, lineHeight: 1.5 } }, texto),
    children,
    h(
      "div",
      { className: "crm-form-actions" },
      h("button", { className: "crm-btn", onClick: onClose }, "Voltar"),
      h("button", { className: "crm-btn " + (perigo ? "crm-btn-bad" : "crm-btn-primary"), disabled: ocupado, "data-testid": "crm-confirmar", onClick: async () => { setOcupado(true); const r = await onConfirm(); setOcupado(false); if (r !== false) onClose(); } }, rotulo || "Confirmar"),
    ),
  );
}
function CrmReabrirModal({ ctx, negocio, onClose }) {
  const h = crmH;
  const funil = crmFunilPorId(ctx.config, negocio.funilId);
  const abertas = crmEtapas(funil, { inativas: true }).filter((e) => !e.tipo && (e.ativa !== false || e.id === negocio.etapaId));
  const [etapaId, setEtapaId] = useState(abertas.some((e) => e.id === negocio.etapaId) ? negocio.etapaId : (abertas[0] || {}).id);
  const [obs, setObs] = useState("");
  const [ocupado, setOcupado] = useState(false);
  return h(
    CrmModal,
    { titulo: "Reabrir negócio", sub: negocio.titulo, onClose: () => onClose(false), tamanho: "sm" },
    h("div", { className: "crm-aviso" }, h(AlertTriangle, { size: 14 }), `O negócio voltará ao funil como aberto. O fechamento anterior (${negocio.status === "ganho" ? "ganho" : "perdido"}) fica preservado no histórico.`),
    h(CrmCampo, { rotulo: "Voltar para a etapa" }, h("select", { className: "crm-select", value: etapaId, onChange: (e) => setEtapaId(e.target.value) }, abertas.map((e) => h("option", { key: e.id, value: e.id }, e.nome)))),
    h(CrmCampo, { rotulo: "Justificativa (opcional)" }, h("textarea", { className: "crm-textarea", value: obs, onChange: (e) => setObs(e.target.value), maxLength: 600 })),
    h("div", { className: "crm-form-actions" }, h("button", { className: "crm-btn", onClick: () => onClose(false) }, "Cancelar"), h("button", { className: "crm-btn crm-btn-primary", disabled: ocupado, "data-testid": "crm-confirmar-reabrir", onClick: async () => { setOcupado(true); const r = await ctx.ops.reabrir(negocio, { etapaId, obs: obs.trim() }); setOcupado(false); if (r && r.ok) onClose(true); } }, "Reabrir negócio")),
  );
}
/* ---------- configuração (somente Administrador) ---------- */
function CrmConfigModal({ ctx, onClose }) {
  const h = crmH;
  const [aba, setAba] = useState("funis");
  const [funis, setFunis] = useState(() => JSON.parse(JSON.stringify(ctx.config.funis)));
  const [motivos, setMotivos] = useState(() => JSON.parse(JSON.stringify(ctx.config.motivos)));
  const [listas, setListas] = useState(() => JSON.parse(JSON.stringify(ctx.config.listas)));
  const [funilSel, setFunilSel] = useState(ctx.funilId);
  const [erro, setErro] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const funil = funis.find((f) => f.id === funilSel) || funis[0];
  const setFunil = (patch) => setFunis((prev) => prev.map((f) => (f.id === funil.id ? { ...f, ...patch } : f)));
  const setEtapa = (id, patch) => setFunil({ etapas: funil.etapas.map((e) => (e.id === id ? { ...e, ...patch } : e)) });
  function mover(id, dir) {
    const abertas = funil.etapas.filter((e) => !e.tipo);
    const fim = funil.etapas.filter((e) => e.tipo);
    const i = abertas.findIndex((e) => e.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= abertas.length) return;
    const c = abertas.slice();
    [c[i], c[j]] = [c[j], c[i]];
    setFunil({ etapas: [...c, ...fim] });
  }
  function addEtapa() {
    const abertas = funil.etapas.filter((e) => !e.tipo);
    const fim = funil.etapas.filter((e) => e.tipo);
    setFunil({ etapas: [...abertas, { id: crmUid("e"), nome: "Nova etapa", ativa: true }, ...fim] });
  }
  function addFunil() {
    const id = crmUid("f");
    const e = (nome, extra) => ({ id: crmUid("e"), nome, ativa: true, ...(extra || {}) });
    setFunis((prev) => [...prev, { id, nome: "Novo funil", ativo: true, etapas: [e("Lead identificado"), e("Qualificação"), e("Proposta enviada", { marco: "proposta" }), e("Negociação", { marco: "negociacao" }), e("Ganho", { tipo: "ganho" }), e("Perdido", { tipo: "perdido" })] }]);
    setFunilSel(id);
  }
  function validar() {
    for (const f of funis) {
      if (!String(f.nome || "").trim()) return "Todo funil precisa de um nome.";
      const abertas = f.etapas.filter((e) => !e.tipo && e.ativa !== false);
      if (f.ativo !== false && abertas.length === 0) return `O funil “${f.nome}” precisa de ao menos uma etapa ativa.`;
      const nomes = f.etapas.map((e) => crmNorm(e.nome));
      if (f.etapas.some((e) => !String(e.nome || "").trim())) return `Há etapa sem nome no funil “${f.nome}”.`;
      if (new Set(nomes).size !== nomes.length) return `Há etapas com o mesmo nome no funil “${f.nome}”.`;
    }
    if (funis.every((f) => f.ativo === false)) return "Mantenha ao menos um funil ativo.";
    if (motivos.some((m) => !String(m.nome || "").trim())) return "Há motivo de perda sem nome.";
    if (!motivos.some((m) => m.ativo !== false)) return "Mantenha ao menos um motivo de perda ativo.";
    return null;
  }
  async function salvar() {
    const v = validar();
    if (v) return setErro(v);
    setErro(null);
    setSalvando(true);
    const meta = { atualizadoEm: crmAgoraIso(), atualizadoPor: crmUsuarioRef(ctx.currentUser) };
    const limpaLista = (l) => l.map((s) => String(s).trim()).filter(Boolean);
    const r = await ctx.salvarConfig([
      { id: "funis", itens: funis, ...meta },
      { id: "motivos", itens: motivos.map((m) => ({ ...m, nome: m.nome.trim() })), ...meta },
      { id: "listas", origens: limpaLista(listas.origens), tiposOperacao: limpaLista(listas.tiposOperacao), segmentos: limpaLista(listas.segmentos), etiquetas: listas.etiquetas.filter((t) => String(t.nome || "").trim()), ...meta },
    ]);
    setSalvando(false);
    if (r && r.ok) {
      ctx.onNotify("Configuração do CRM salva.", "info");
      onClose();
    }
  }
  const linhaLista = (chave, rotulo) =>
    h(CrmCampo, { rotulo, dica: "Um item por linha. Itens já usados em negócios antigos continuam visíveis neles.", key: chave }, h("textarea", { className: "crm-textarea", style: { minHeight: 110 }, value: listas[chave].join("\n"), onChange: (e) => setListas({ ...listas, [chave]: e.target.value.split("\n") }) }));
  return h(
    CrmModal,
    { titulo: "Configurar CRM", sub: "Funis, etapas, motivos de perda e listas. Alterações não afetam o histórico dos negócios.", onClose, tamanho: "lg" },
    h("div", { className: "crm-sub-tabs" }, [["funis", "Funis e etapas"], ["motivos", "Motivos de perda"], ["listas", "Listas e etiquetas"]].map(([k, r]) => h("button", { key: k, className: aba === k ? "on" : "", "data-testid": "crm-cfg-" + k, onClick: () => setAba(k) }, r))),
    aba === "funis" &&
      h(
        "div",
        { style: { display: "flex", flexDirection: "column", gap: 12 } },
        h("div", { className: "crm-toolbar", style: { margin: 0 } }, h("select", { className: "crm-select", value: funil.id, onChange: (e) => setFunilSel(e.target.value), "aria-label": "Funil" }, funis.map((f) => h("option", { key: f.id, value: f.id }, f.nome + (f.ativo === false ? " (inativo)" : "")))), h("button", { className: "crm-btn crm-btn-sm", "data-testid": "crm-cfg-novo-funil", onClick: addFunil }, h(Plus, { size: 13 }), " Novo funil")),
        h("div", { className: "crm-grid2" }, h(CrmCampo, { rotulo: "Nome do funil" }, h("input", { className: "crm-input", value: funil.nome, onChange: (e) => setFunil({ nome: e.target.value }), "data-testid": "crm-cfg-funil-nome" })), h("label", { style: { display: "flex", gap: 8, alignItems: "center", fontSize: 14, paddingTop: 20 } }, h("input", { type: "checkbox", checked: funil.ativo !== false, onChange: (e) => setFunil({ ativo: e.target.checked }) }), "Funil ativo (aparece ao criar negócios)")),
        h("div", null, funil.etapas.map((e, i) => {
          const abertas = funil.etapas.filter((x) => !x.tipo);
          const idx = abertas.findIndex((x) => x.id === e.id);
          return h(
            "div",
            { key: e.id, className: "crm-etapa-row" + (e.ativa === false ? " inativa" : ""), "data-testid": "crm-cfg-etapa" },
            h("span", { style: { display: "flex", gap: 2 } }, !e.tipo ? h(React.Fragment, null, h("button", { className: "crm-btn crm-btn-sm crm-btn-ghost", disabled: idx <= 0, "aria-label": "Subir etapa", onClick: () => mover(e.id, -1) }, h(LgArrowUp, { size: 13 })), h("button", { className: "crm-btn crm-btn-sm crm-btn-ghost", disabled: idx >= abertas.length - 1, "aria-label": "Descer etapa", onClick: () => mover(e.id, 1) }, h(LgArrowDown, { size: 13 }))) : null),
            h("input", { className: "crm-input", value: e.nome, "aria-label": "Nome da etapa", onChange: (ev) => setEtapa(e.id, { nome: ev.target.value }) }),
            h("span", { style: { fontSize: 13, color: "var(--carvao)" } }, e.tipo === "ganho" ? "Etapa final: ganho" : e.tipo === "perdido" ? "Etapa final: perdido" : e.marco === "proposta" ? "Conta como proposta enviada" : e.marco === "negociacao" ? "Conta como em negociação" : ""),
            !e.tipo ? h("label", { style: { fontSize: 13, display: "flex", gap: 6, alignItems: "center" } }, h("input", { type: "checkbox", checked: e.ativa !== false, onChange: (ev) => setEtapa(e.id, { ativa: ev.target.checked }) }), "Ativa") : h("span", null),
          );
        })),
        h("div", null, h("button", { className: "crm-btn crm-btn-sm", "data-testid": "crm-cfg-nova-etapa", onClick: addEtapa }, h(Plus, { size: 13 }), " Adicionar etapa")),
        h("p", { className: "crm-kpi-note", style: { margin: 0 } }, "Etapas desativadas deixam de aparecer para novos negócios, mas os negócios que já estão nelas e todo o histórico são mantidos. Etapas nunca são apagadas."),
      ),
    aba === "motivos" &&
      h(
        "div",
        { style: { display: "flex", flexDirection: "column", gap: 8 } },
        motivos.map((m, i) => h("div", { key: m.id, className: "crm-etapa-row", style: { gridTemplateColumns: "1fr auto" } }, h("input", { className: "crm-input", value: m.nome, "aria-label": "Motivo", onChange: (e) => setMotivos(motivos.map((x, j) => (j === i ? { ...x, nome: e.target.value } : x))) }), h("label", { style: { fontSize: 13, display: "flex", gap: 6, alignItems: "center" } }, h("input", { type: "checkbox", checked: m.ativo !== false, onChange: (e) => setMotivos(motivos.map((x, j) => (j === i ? { ...x, ativo: e.target.checked } : x))) }), "Ativo"))),
        h("div", null, h("button", { className: "crm-btn crm-btn-sm", onClick: () => setMotivos([...motivos, { id: crmUid("m"), nome: "Novo motivo", ativo: true }]) }, h(Plus, { size: 13 }), " Adicionar motivo")),
      ),
    aba === "listas" &&
      h(
        "div",
        { style: { display: "flex", flexDirection: "column", gap: 12 } },
        h("div", { className: "crm-grid3" }, linhaLista("origens", "Origens do lead"), linhaLista("tiposOperacao", "Tipos de operação"), linhaLista("segmentos", "Segmentos")),
        h("div", { className: "crm-field" }, h("span", null, "Etiquetas"), listas.etiquetas.map((t, i) => h("div", { key: t.id, className: "crm-etapa-row", style: { gridTemplateColumns: "1fr 54px auto" } }, h("input", { className: "crm-input", value: t.nome, "aria-label": "Etiqueta", onChange: (e) => setListas({ ...listas, etiquetas: listas.etiquetas.map((x, j) => (j === i ? { ...x, nome: e.target.value } : x)) }) }), h("input", { type: "color", value: t.cor || "#5C5F61", "aria-label": "Cor", style: { width: 44, height: 34, border: "none", background: "none" }, onChange: (e) => setListas({ ...listas, etiquetas: listas.etiquetas.map((x, j) => (j === i ? { ...x, cor: e.target.value } : x)) }) }), h("label", { style: { fontSize: 13, display: "flex", gap: 6, alignItems: "center" } }, h("input", { type: "checkbox", checked: t.ativo !== false, onChange: (e) => setListas({ ...listas, etiquetas: listas.etiquetas.map((x, j) => (j === i ? { ...x, ativo: e.target.checked } : x)) }) }), "Ativa"))), h("div", null, h("button", { className: "crm-btn crm-btn-sm", onClick: () => setListas({ ...listas, etiquetas: [...listas.etiquetas, { id: crmUid("t"), nome: "Nova etiqueta", cor: "#5C5F61", ativo: true }] }) }, h(Plus, { size: 13 }), " Adicionar etiqueta"))),
      ),
    h(CrmErro, { msg: erro }),
    h("div", { className: "crm-form-actions" }, h("button", { className: "crm-btn", onClick: onClose }, "Cancelar"), h("button", { className: "crm-btn crm-btn-primary", disabled: salvando, "data-testid": "crm-cfg-salvar", onClick: salvar }, salvando ? "Salvando…" : "Salvar configuração")),
  );
}
/* ---------- vínculo CRM -> Homologação (chamado pelo App depois que a solicitação é criada) ---------- */
async function crmVincularHomologacao(negocioId, homologacao, usuario) {
  try {
    const db = await getDb();
    if (!db) return false;
    const snap = await db.collection(CRM_COL.negocios).get();
    const doc = snap.docs.map((d) => ({ ...d.data(), id: d.data().id || d.id })).find((n) => n.id === negocioId);
    if (!doc) return false;
    const novo = {
      ...doc,
      homologacao: { id: homologacao.id, fluxo: homologacao.fluxo || "homologacao", criadoEm: crmAgoraIso(), criadoPor: (usuario && usuario.nome) || "" },
      ultimaMovimentacaoEm: crmAgoraIso(),
      historico: [...(doc.historico || []), crmEvento(usuario, "homologacao_iniciada", { homologacaoId: homologacao.id })],
    };
    await db.collection(CRM_COL.negocios).doc(negocioId).set(JSON.parse(JSON.stringify(novo)));
    return true;
  } catch (e) {
    return false;
  }
}
function crmPastaArquivo(empresaNome, negocioId) {
  const seguro = String(empresaNome || "Sem empresa").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) || "Sem empresa";
  return `CRM COMERCIAL/${seguro}/${negocioId}`;
}
/* ---------- view raiz do módulo ---------- */
const CRM_AREAS = [
  { key: "visao", label: "Visão geral", icone: () => LayoutDashboard },
  { key: "negocios", label: "Negócios", icone: () => KanbanSquareIcon },
  { key: "leads", label: "Leads e contatos", icone: () => UserPlus },
  { key: "atividades", label: "Atividades", icone: () => Calendar },
  { key: "empresas", label: "Empresas", icone: () => Building2 },
  { key: "relatorios", label: "Relatórios", icone: () => FileText },
];
function CrmView({ currentUser, onNotify, onView, onIniciarHomologacao, onIrParaRegistro }) {
  const h = crmH;
  const admin = crmEhAdmin(currentUser);
  const notify = React.useCallback((t, tom) => onNotify && onNotify(t, tom || "error"), [onNotify]);
  const { dados, status, salvar, salvarVarios } = useCrmDados(currentUser, notify);
  const [area, setArea] = useState("visao");
  const [negocioId, setNegocioId] = useState(null);
  const [modo, setModo] = useState("kanban");
  const [filtros, setFiltros] = useState({ ...CRM_FILTROS_VAZIOS, empresa: "" });
  const [painelFiltros, setPainelFiltros] = useState(false);
  const [funilIdSel, setFunilIdSel] = useState(CRM_FUNIL_PADRAO_ID);
  const [modal, setModal] = useState(null);
  const [usuarios, setUsuarios] = useState([]);
  const [hoje, setHoje] = useState(crmHojeIso());
  useEffect(() => {
    const t = setInterval(() => setHoje((x) => (x === crmHojeIso() ? x : crmHojeIso())), 60000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    let vivo = true;
    listarResponsaveisCrm().then((l) => {
      if (vivo) setUsuarios(l);
    });
    return () => {
      vivo = false;
    };
  }, [admin]);
  const config = useMemo(() => crmMontarConfig(dados.configDocs), [dados.configDocs]);
  const funilId = config.funis.some((f) => f.id === funilIdSel) ? funilIdSel : crmFunilPorId(config, funilIdSel).id;
  const negocios = useMemo(() => dados.negocios.filter((n) => !n.excluido), [dados.negocios]);
  const empresas = useMemo(() => dados.empresas.filter((e) => !e.excluido), [dados.empresas]);
  const contatos = useMemo(() => dados.contatos.filter((c) => !c.excluido), [dados.contatos]);
  const negocioPorId = useMemo(() => Object.fromEntries(dados.negocios.map((n) => [n.id, n])), [dados.negocios]);
  const empresaPorId = useMemo(() => Object.fromEntries(dados.empresas.map((e) => [e.id, e])), [dados.empresas]);
  const contatoPorId = useMemo(() => Object.fromEntries(dados.contatos.map((c) => [c.id, c])), [dados.contatos]);
  const atividades = useMemo(() => dados.atividades.filter((a) => !a.excluido && (!a.negocioId || (negocioPorId[a.negocioId] && !negocioPorId[a.negocioId].excluido))), [dados.atividades, negocioPorId]);
  const proxima = useMemo(() => {
    const m = {};
    negocios.forEach((n) => {
      if (n.status === "aberto") m[n.id] = crmSituacaoProximaAtividade(n, atividades, hoje);
    });
    return m;
  }, [negocios, atividades, hoje]);
  const responsaveis = useMemo(() => {
    const mapa = {};
    const add = (u) => {
      if (u && u.email) mapa[String(u.email).toLowerCase()] = { nome: u.nome || u.email, email: u.email };
    };
    add(currentUser);
    if (admin) {
      usuarios.filter((u) => (u.status === "ativo" || u.ativo) && ["admin", "comercial", "administrador"].includes(u.perfil)).forEach(add);
      negocios.forEach((n) => add(n.responsavel));
    }
    return Object.values(mapa).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [usuarios, negocios, currentUser, admin]);
  /** destinosResponsavel: todos os usuários ativos que podem receber um negócio (Administrador e Comercial) — vale para qualquer perfil. */
  const destinosResponsavel = useMemo(() => {
    const mapa = {};
    const add = (u) => {
      if (u && u.email) mapa[String(u.email).toLowerCase()] = { nome: u.nome || u.email, email: u.email };
    };
    add(currentUser);
    usuarios.filter((u) => (u.status === "ativo" || u.ativo) && ["admin", "comercial", "administrador"].includes(u.perfil)).forEach(add);
    return Object.values(mapa).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [usuarios, currentUser]);
  const eu = crmUsuarioRef(currentUser);
  const refResp = (email) => destinosResponsavel.find((u) => String(u.email).toLowerCase() === String(email || "").toLowerCase()) || eu;
  const ctxEntidades = (extra) => ({
    etiquetas: config.listas.etiquetas,
    nomeEmpresa: (id) => crmNomeEmpresa(empresaPorId[id]),
    nomeContato: (id) => crmNomeContato(contatoPorId[id]),
    ...(extra || {}),
  });
  /* ----- operações (toda gravação passa por aqui; o servidor reaplica as regras de acesso) ----- */
  const ops = {
    async salvarNegocioForm({ editando, f, empresa, contatos: refs }) {
      const itens = [];
      const agora = crmAgoraIso();
      let empresaId;
      if (empresa.novo) {
        const e = { id: crmUid("emp"), ...empresa.novo, criadoPor: eu, criadoEm: agora, excluido: false };
        itens.push(["empresas", e]);
        empresaId = e.id;
      } else empresaId = empresa.id;
      const idsContatos = [];
      let principalId = null;
      refs.forEach((r) => {
        let id = r.id;
        if (r.novo) {
          const c = { id: crmUid("con"), ...r.novo, empresaId, criadoPor: eu, criadoEm: agora, excluido: false };
          itens.push(["contatos", c]);
          id = c.id;
        }
        idsContatos.push(id);
        if (r.principal) principalId = id;
      });
      if (!principalId && idsContatos.length) principalId = idsContatos[0];
      const nomeEmp = crmNomeEmpresa(empresa.novo || empresaPorId[empresaId]);
      const titulo = f.titulo.trim() || (f.tipoOperacao ? `${nomeEmp} — ${f.tipoOperacao}` : nomeEmp);
      const resp = refResp(f.responsavelEmail);
      let negocio;
      let transferidoPara = null;
      if (editando) {
        const base = { ...editando, titulo, valor: f.valor, previsaoFechamento: f.previsao || null, origem: f.origem, tipoOperacao: f.tipoOperacao, observacoes: f.observacoes.trim(), etiquetas: f.etiquetas, empresaId, contatoId: principalId, contatosIds: idsContatos, responsavel: resp, atualizadoEm: agora };
        const novoCtx = ctxEntidades({ nomeEmpresa: (id) => (id === empresaId && empresa.novo ? nomeEmp : crmNomeEmpresa(empresaPorId[id])) });
        const ev = crmEventosDeAlteracao(editando, base, novoCtx, currentUser);
        if (ev.length === 0 && JSON.stringify(idsContatos) === JSON.stringify(editando.contatosIds || [])) {
          return { ok: true, negocio: editando };
        }
        negocio = { ...base, historico: [...(editando.historico || []), ...ev], ultimaMovimentacaoEm: agora };
        if (!crmMesmoUsuario(editando.responsavel, resp)) {
          // transferência: as atividades ainda pendentes deste negócio passam para o novo responsável (as concluídas ficam no histórico)
          atividades
            .filter((a) => a.negocioId === editando.id && a.status === "agendada" && !crmMesmoUsuario(a.responsavel, resp))
            .forEach((a) => itens.push(["atividades", { ...a, responsavel: resp, atualizadoEm: agora }]));
          transferidoPara = resp;
        }
      } else {
        const funilN = crmFunilPorId(config, f.funilId);
        const et = crmEtapaPorId(funilN, f.etapaId) || crmPrimeiraEtapaAberta(funilN);
        negocio = {
          id: crmUid("neg"),
          titulo,
          funilId: funilN.id,
          etapaId: et.id,
          status: "aberto",
          valor: f.valor,
          previsaoFechamento: f.previsao || null,
          origem: f.origem,
          tipoOperacao: f.tipoOperacao,
          observacoes: f.observacoes.trim(),
          etiquetas: f.etiquetas,
          empresaId,
          contatoId: principalId,
          contatosIds: idsContatos,
          responsavel: resp,
          criadoPor: eu,
          criadoEm: agora,
          atualizadoEm: agora,
          ultimaMovimentacaoEm: agora,
          anexos: [],
          excluido: false,
          historico: [crmEvento(currentUser, "criado", { etapaId: et.id, etapaNome: et.nome, etapaMarco: et.marco || null })],
        };
      }
      itens.push(["negocios", negocio]);
      const r = await salvarVarios(itens);
      if (!r.ok) return { ok: false };
      if (transferidoPara && !admin) notify(`Negócio transferido para ${transferidoPara.nome}. Ele deixa de aparecer na sua lista.`, "info");
      else notify(editando ? "Negócio atualizado." : "Negócio criado.", "info");
      return { ok: true, negocio };
    },
    async moverEtapa(n, etapaId) {
      const funilN = crmFunilPorId(config, n.funilId);
      const de = crmEtapaPorId(funilN, n.etapaId);
      const para = crmEtapaPorId(funilN, etapaId);
      if (!para || n.etapaId === etapaId) return { ok: true };
      const agora = crmAgoraIso();
      const novo = { ...n, etapaId, atualizadoEm: agora, ultimaMovimentacaoEm: agora, historico: [...(n.historico || []), crmEvento(currentUser, "etapa_alterada", { de: de && de.id, para: para.id, deNome: de ? de.nome : "—", paraNome: para.nome, paraMarco: para.marco || null })] };
      const r = await salvarVarios([["negocios", novo]]);
      if (r.ok) notify(`Movido para “${para.nome}”.`, "info");
      return r;
    },
    async encerrar(n, patch, evento) {
      const agora = crmAgoraIso();
      const itens = [];
      const pend = atividades.filter((a) => a.negocioId === n.id && a.status === "agendada");
      const evs = [evento];
      pend.forEach((a) => {
        itens.push(["atividades", { ...a, status: "cancelada", canceladaEm: agora, motivoCancelamento: "Negócio encerrado" }]);
        evs.push(crmEvento(currentUser, "atividade_cancelada", { titulo: a.titulo }));
      });
      const novo = { ...n, ...patch, atualizadoEm: agora, ultimaMovimentacaoEm: agora, historico: [...(n.historico || []), ...evs] };
      itens.push(["negocios", novo]);
      const r = await salvarVarios(itens);
      return r.ok ? { ok: true, negocio: novo } : { ok: false };
    },
    async fecharGanho(n, { data, valorFinal, obs }) {
      const vf = valorFinal != null ? valorFinal : n.valor != null ? n.valor : null;
      const r = await ops.encerrar(n, { status: "ganho", dataConclusao: data, valorFinal: vf, motivoPerda: null, observacaoFechamento: obs || null }, crmEvento(currentUser, "ganho", { valorFinal: vf, observacao: obs || null }));
      if (r.ok) notify("Negócio marcado como ganho. Você já pode iniciar a Homologação a partir dele.", "info");
      return r;
    },
    async fecharPerdido(n, { motivo, motivoId, obs, data }) {
      const r = await ops.encerrar(n, { status: "perdido", dataConclusao: data || hoje, valorFinal: null, motivoPerda: { motivo, motivoId, observacao: obs || null } }, crmEvento(currentUser, "perdido", { motivo, observacao: obs || null }));
      if (r.ok) notify("Negócio marcado como perdido.", "info");
      return r;
    },
    async reabrir(n, { etapaId, obs }) {
      if (!admin) {
        notify("Somente o Administrador pode reabrir um negócio encerrado.");
        return { ok: false };
      }
      const agora = crmAgoraIso();
      const novo = { ...n, status: "aberto", etapaId: etapaId || n.etapaId, dataConclusao: null, valorFinal: null, motivoPerda: null, atualizadoEm: agora, ultimaMovimentacaoEm: agora, historico: [...(n.historico || []), crmEvento(currentUser, "reaberto", { statusAnterior: n.status, motivoAnterior: n.motivoPerda ? n.motivoPerda.motivo : null, observacao: obs || null })] };
      const r = await salvarVarios([["negocios", novo]]);
      if (r.ok) notify("Negócio reaberto.", "info");
      return r.ok ? { ok: true, negocio: novo } : r;
    },
    async anotar(n, texto) {
      const agora = crmAgoraIso();
      const novo = { ...n, atualizadoEm: agora, historico: [...(n.historico || []), crmEvento(currentUser, "anotacao", { texto })] };
      return salvarVarios([["negocios", novo]]);
    },
    async anexar(n, files) {
      const novos = [];
      const pasta = crmPastaArquivo(crmNomeEmpresa(empresaPorId[n.empresaId]), n.id);
      for (const file of files) {
        const res = await tryPersistUploadedFile(file, { pasta });
        if (res.ok && (res.driveFileId || res.assetId)) {
          novos.push({ id: crmUid("anexo"), nome: file.name, tamanho: file.size, tipo: file.type || "application/octet-stream", driveFileId: res.driveFileId || null, assetId: res.assetId || null, enviadoPor: currentUser.nome, enviadoEm: crmAgoraIso() });
        } else {
          notify(`Não foi possível anexar “${file.name}”: ${res.reason === "arquivo_grande_demais" ? "o arquivo passa de 20 MB." : res.reason === "formato_nao_suportado" ? "formato não aceito (use PDF ou imagem)." : "falha ao salvar o arquivo. Tente novamente."}`);
        }
      }
      if (novos.length === 0) return { ok: false };
      const agora = crmAgoraIso();
      const novo = { ...n, anexos: [...(n.anexos || []), ...novos], atualizadoEm: agora, ultimaMovimentacaoEm: agora, historico: [...(n.historico || []), ...novos.map((a) => crmEvento(currentUser, "arquivo_anexado", { nome: a.nome }))] };
      const r = await salvarVarios([["negocios", novo]]);
      if (r.ok) notify(novos.length === 1 ? "Arquivo anexado." : `${novos.length} arquivos anexados.`, "info");
      return r;
    },
    async removerAnexo(n, a) {
      const novo = { ...n, anexos: (n.anexos || []).filter((x) => x.id !== a.id), atualizadoEm: crmAgoraIso(), historico: [...(n.historico || []), crmEvento(currentUser, "arquivo_removido", { nome: a.nome })] };
      return salvarVarios([["negocios", novo]]);
    },
    async excluirNegocio(n) {
      const agora = crmAgoraIso();
      const itens = atividades.filter((a) => a.negocioId === n.id).map((a) => ["atividades", { ...a, excluido: true }]);
      itens.push(["negocios", { ...n, excluido: true, excluidoEm: agora, excluidoPor: eu, atualizadoEm: agora, historico: [...(n.historico || []), crmEvento(currentUser, "excluido", {})] }]);
      const r = await salvarVarios(itens);
      if (r.ok) notify("Negócio excluído.", "info");
      return r;
    },
    async salvarAtividade({ editando, f }) {
      const neg = f.negocioId ? negocioPorId[f.negocioId] : null;
      const resp = admin ? refResp(f.responsavelEmail) : eu;
      const agora = crmAgoraIso();
      const base = { titulo: f.titulo.trim(), categoria: f.categoria, categoriaPersonalizada: f.categoria === "outra" ? f.categoriaPersonalizada.trim() : "", data: f.data, hora: f.hora || "", prazo: f.prazo || "", prioridade: f.prioridade, descricao: f.descricao.trim(), negocioId: f.negocioId || null, empresaId: neg ? neg.empresaId : null, contatoId: f.contatoId || null, responsavel: resp };
      const itens = [];
      let ativ;
      if (editando) {
        ativ = { ...editando, ...base, atualizadoEm: agora };
        if (neg && editando.data !== f.data) itens.push(["negocios", { ...neg, atualizadoEm: agora, ultimaMovimentacaoEm: agora, historico: [...(neg.historico || []), crmEvento(currentUser, "atividade_reagendada", { titulo: base.titulo, de: editando.data, para: f.data })] }]);
      } else {
        ativ = { id: crmUid("ativ"), ...base, status: "agendada", criadoPor: eu, criadoEm: agora, excluido: false };
        if (neg) itens.push(["negocios", { ...neg, atualizadoEm: agora, ultimaMovimentacaoEm: agora, historico: [...(neg.historico || []), crmEvento(currentUser, "atividade_criada", { titulo: base.titulo, data: f.data })] }]);
      }
      itens.unshift(["atividades", ativ]);
      const r = await salvarVarios(itens);
      if (r.ok) notify(editando ? "Atividade atualizada." : "Atividade agendada.", "info");
      return r.ok ? { ok: true, atividade: ativ } : { ok: false };
    },
    async concluirAtividade(a, { resultado, proxima: prox }) {
      const agora = crmAgoraIso();
      const feita = { ...a, status: "concluida", concluidaEm: agora, concluidaPor: eu, resultado: resultado || "" };
      const itens = [["atividades", feita]];
      const neg = a.negocioId ? negocioPorId[a.negocioId] : null;
      if (neg) {
        const evs = [crmEvento(currentUser, "atividade_concluida", { titulo: a.titulo, resultado: resultado || "" })];
        if (prox && neg.status === "aberto") {
          const nova = { id: crmUid("ativ"), titulo: prox.titulo.trim(), categoria: prox.categoria, categoriaPersonalizada: "", data: prox.data, hora: prox.hora || "", prazo: "", prioridade: a.prioridade || "media", descricao: "", negocioId: neg.id, empresaId: neg.empresaId, contatoId: a.contatoId || null, responsavel: a.responsavel || eu, status: "agendada", criadoPor: eu, criadoEm: agora, excluido: false };
          itens.push(["atividades", nova]);
          evs.push(crmEvento(currentUser, "atividade_criada", { titulo: nova.titulo, data: nova.data }));
        }
        itens.push(["negocios", { ...neg, atualizadoEm: agora, ultimaMovimentacaoEm: agora, historico: [...(neg.historico || []), ...evs] }]);
      }
      const r = await salvarVarios(itens);
      if (r.ok) notify(prox ? "Atividade concluída e próxima ação agendada." : "Atividade concluída.", "info");
      return r;
    },
    async cancelarAtividade(a) {
      const agora = crmAgoraIso();
      const itens = [["atividades", { ...a, status: "cancelada", canceladaEm: agora }]];
      const neg = a.negocioId ? negocioPorId[a.negocioId] : null;
      if (neg) itens.push(["negocios", { ...neg, atualizadoEm: agora, historico: [...(neg.historico || []), crmEvento(currentUser, "atividade_cancelada", { titulo: a.titulo })] }]);
      const r = await salvarVarios(itens);
      if (r.ok) notify("Atividade cancelada.", "info");
      return r;
    },
    async salvarEmpresa({ editando, v }) {
      const agora = crmAgoraIso();
      const e = editando ? { ...editando, ...v, atualizadoEm: agora } : { id: crmUid("emp"), ...v, criadoPor: eu, criadoEm: agora, excluido: false };
      const r = await salvarVarios([["empresas", e]]);
      if (r.ok) notify(editando ? "Empresa atualizada." : "Empresa cadastrada.", "info");
      return r.ok ? { ok: true, empresa: e } : { ok: false };
    },
    async salvarContato({ editando, v }) {
      const agora = crmAgoraIso();
      const c = editando ? { ...editando, ...v, atualizadoEm: agora } : { id: crmUid("con"), ...v, criadoPor: eu, criadoEm: agora, excluido: false };
      const r = await salvarVarios([["contatos", c]]);
      if (r.ok) notify(editando ? "Contato atualizado." : "Contato cadastrado.", "info");
      return r.ok ? { ok: true, contato: c } : { ok: false };
    },
  };
  async function salvarConfig(docs) {
    return salvarVarios(docs.map((d) => ["config", d]));
  }
  function moverPara(n, etapa) {
    if (!etapa) return;
    if (!crmPodeEditar(n, "responsavel", currentUser)) return notify("Você só pode alterar os seus próprios negócios.");
    if (n.status !== "aberto") {
      if (etapa.tipo && etapa.tipo === n.status) return;
      if (!admin) return notify("Negócios encerrados só podem ser reabertos pelo Administrador.");
      return setModal({ tipo: "reabrir", negocio: n });
    }
    if (etapa.tipo === "ganho") return setModal({ tipo: "fechamento", negocio: n, como: "ganho" });
    if (etapa.tipo === "perdido") return setModal({ tipo: "fechamento", negocio: n, como: "perdido" });
    if (etapa.id !== n.etapaId) ops.moverEtapa(n, etapa.id);
  }
  const ui = {
    novoNegocio: (prefill) => setModal({ tipo: "negocio", prefill }),
    editarNegocio: (n) => setModal({ tipo: "negocio", editando: n }),
    ganho: (n) => setModal({ tipo: "fechamento", negocio: n, como: "ganho" }),
    perdido: (n) => setModal({ tipo: "fechamento", negocio: n, como: "perdido" }),
    reabrir: (n) => setModal({ tipo: "reabrir", negocio: n }),
    novaAtividade: (n) => setModal({ tipo: "atividade", negocio: n }),
    editarAtividade: (a) => setModal({ tipo: "atividade", atividade: a, negocio: a.negocioId ? negocioPorId[a.negocioId] : null }),
    concluir: (a) => setModal({ tipo: "concluir", atividade: a }),
    cancelarAtividade: (a) => setModal({ tipo: "cancelar", atividade: a }),
    empresa: (e) => setModal({ tipo: "empresa", empresa: e }),
    contato: (c) => setModal({ tipo: "contato", contato: c }),
  };
  function irParaNegocios(patch) {
    setFiltros({ ...CRM_FILTROS_VAZIOS, empresa: "", ...(patch || {}) });
    setModo("lista");
    setNegocioId(null);
    setArea("negocios");
  }
  const ctx = {
    config, currentUser, admin, hoje, funilId, setFunilId: setFunilIdSel,
    negocios, empresas, contatos, atividades, empresaPorId, contatoPorId, negocioPorId, proxima, responsaveis, destinosResponsavel,
    ops, ui, moverPara, onView, onNotify: notify, salvarConfig,
    abrirNegocio: (id) => setNegocioId(id),
    voltar: () => setNegocioId(null),
    irPara: (a) => { setNegocioId(null); setArea(a); },
    irParaNegocios,
    irParaEmpresa: (id) => { setNegocioId(null); setArea("empresas"); },
    filtrarNegociosPorEmpresa: (id) => irParaNegocios({ empresa: id, situacao: "todos" }),
    iniciarHomologacao: (n) => setModal({ tipo: "homologacao", negocio: n }),
    abrirHomologacao: (id) => onIrParaRegistro && onIrParaRegistro("homologacao", id, "homologacao"),
  };
  /* ----- derivados da área Negócios ----- */
  const funil = crmFunilPorId(config, funilId);
  const negociosFiltrados = useMemo(() => {
    const base = negocios.filter((n) => n.funilId === funil.id);
    return crmFiltrarNegocios(base, filtros, { atividades, hoje, empresaPorId, contatoPorId }).filter((n) => !filtros.empresa || n.empresaId === filtros.empresa);
  }, [negocios, funil.id, filtros, atividades, hoje, empresaPorId, contatoPorId]);
  const empresasOpcoes = useMemo(() => {
    const ids = new Set(negocios.map((n) => n.empresaId));
    return empresas.filter((e) => ids.has(e.id)).sort((a, b) => crmNomeEmpresa(a).localeCompare(crmNomeEmpresa(b), "pt-BR"));
  }, [negocios, empresas]);
  const abertosFunil = negociosFiltrados.filter((n) => n.status === "aberto");
  const totalAberto = abertosFunil.reduce((s, n) => s + (Number(n.valor) || 0), 0);
  const nAtrasadas = negocios.filter((n) => n.status === "aberto" && proxima[n.id] && proxima[n.id].tipo === "atrasada").length;
  const nSem = negocios.filter((n) => n.status === "aberto" && proxima[n.id] && proxima[n.id].tipo === "sem").length;
  const nFiltrosAtivos = ["responsavel", "origem", "etiqueta", "etapa", "valorMin", "valorMax", "previsaoDe", "previsaoAte", "atividade", "empresa"].filter((k) => filtros[k]).length;
  /* ----- render ----- */
  const corpoArea = () => {
    if (area === "visao") return h(CrmAreaVisaoGeral, { ctx });
    if (area === "leads") return h(CrmAreaLeadsContatos, { ctx });
    if (area === "atividades") return h(CrmAreaAtividades, { ctx });
    if (area === "empresas") return h(CrmAreaEmpresas, { ctx });
    if (area === "relatorios") return h(CrmAreaRelatorios, { ctx });
    return h(
      "div",
      { "data-testid": "crm-area-negocios" },
      (nAtrasadas > 0 || nSem > 0) &&
        h(
          "div",
          { className: "crm-quick" },
          nAtrasadas > 0 && h("button", { className: "crm-chip-alert bad", onClick: () => setFiltros({ ...filtros, atividade: "atrasada", situacao: "abertos" }) }, h(AlertTriangle, { size: 12 }), `${nAtrasadas} com atividade atrasada`),
          nSem > 0 && h("button", { className: "crm-chip-alert warn", onClick: () => setFiltros({ ...filtros, atividade: "sem", situacao: "abertos" }) }, h(Calendar, { size: 12 }), `${nSem} sem próxima atividade`),
        ),
      h(
        "div",
        { className: "crm-toolbar" },
        config.funis.filter((f) => f.ativo !== false || f.id === funil.id).length > 1 && h("select", { className: "crm-select", value: funil.id, onChange: (e) => setFunilIdSel(e.target.value), "aria-label": "Funil", "data-testid": "crm-funil-sel" }, config.funis.filter((f) => f.ativo !== false || f.id === funil.id).map((f) => h("option", { key: f.id, value: f.id }, f.nome))),
        h("input", { className: "crm-input crm-grow", placeholder: "Buscar por empresa, negócio, contato…", value: filtros.busca, onChange: (e) => setFiltros({ ...filtros, busca: e.target.value }), "aria-label": "Buscar negócios", "data-testid": "crm-busca" }),
        h("button", { className: "crm-btn", "aria-expanded": painelFiltros, "data-testid": "crm-btn-filtros", onClick: () => setPainelFiltros(!painelFiltros) }, h(SlidersHorizontal, { size: 14 }), nFiltrosAtivos ? ` Filtros (${nFiltrosAtivos})` : " Filtros"),
        modo === "lista" && h("select", { className: "crm-select", value: filtros.situacao, onChange: (e) => setFiltros({ ...filtros, situacao: e.target.value }), "aria-label": "Situação" }, h("option", { value: "todos" }, "Todos"), h("option", { value: "abertos" }, "Abertos"), h("option", { value: "ganhos" }, "Ganhos"), h("option", { value: "perdidos" }, "Perdidos")),
        h("div", { className: "crm-seg" }, [["kanban", "Funil"], ["lista", "Lista"]].map(([k, r]) => h("button", { key: k, type: "button", className: modo === k ? "on" : "", "data-testid": "crm-modo-" + k, onClick: () => setModo(k) }, r))),
      ),
      painelFiltros && h(CrmFiltrosPainel, { ctx, filtros, setFiltros, etapasOpcoes: crmEtapas(funil, { inativas: true }), empresasOpcoes }),
      h("div", { className: "crm-summary" }, h("span", null, h("b", null, abertosFunil.length), " em aberto"), h("span", null, "Valor em aberto: ", h("b", null, crmMoeda(totalAberto)))),
      modo === "kanban" ? h(CrmKanban, { ctx, funil, negocios: negociosFiltrados }) : h(CrmListaNegocios, { ctx, funil, negocios: negociosFiltrados }),
    );
  };
  const fecharModal = () => setModal(null);
  const renderModal = () => {
    if (!modal) return null;
    switch (modal.tipo) {
      case "negocio":
        return h(CrmFormNegocio, { ctx, editando: modal.editando, prefill: modal.prefill, onClose: () => fecharModal() });
      case "fechamento":
        return h(CrmFechamentoModal, { ctx, negocio: modal.negocio, tipo: modal.como, onClose: fecharModal });
      case "reabrir":
        return h(CrmReabrirModal, { ctx, negocio: modal.negocio, onClose: fecharModal });
      case "atividade":
        return h(CrmAtividadeModal, { ctx, negocio: modal.negocio, atividade: modal.atividade, onClose: fecharModal });
      case "concluir":
        return h(CrmConcluirModal, { ctx, atividade: modal.atividade, onClose: fecharModal });
      case "cancelar":
        return h(CrmConfirmModal, { titulo: "Cancelar atividade", texto: `Cancelar “${modal.atividade.titulo}”? Ela deixa de contar como pendente e o cancelamento fica no histórico.`, rotulo: "Cancelar atividade", perigo: true, onClose: fecharModal, onConfirm: async () => (await ops.cancelarAtividade(modal.atividade)).ok });
      case "empresa":
        return h(CrmEmpresaModal, { ctx, empresa: modal.empresa, onClose: fecharModal });
      case "contato":
        return h(CrmContatoModal, { ctx, contato: modal.contato, onClose: fecharModal });
      case "config":
        return h(CrmConfigModal, { ctx, onClose: fecharModal });
      case "homologacao": {
        const n = modal.negocio;
        const emp = empresaPorId[n.empresaId];
        const con = contatoPorId[n.contatoId];
        return h(CrmConfirmModal, {
          titulo: "Iniciar Homologação",
          texto: `Abrir uma nova solicitação de Homologação para ${crmNomeEmpresa(emp)} usando os dados deste negócio. Você poderá revisar tudo antes de salvar; nada é enviado ao cliente automaticamente.`,
          rotulo: "Abrir solicitação",
          onClose: fecharModal,
          onConfirm: async () => {
            if (!onIniciarHomologacao) return false;
            onIniciarHomologacao({ negocioId: n.id, cliente: emp ? emp.razaoSocial || emp.nomeFantasia || "" : "", emailCliente: con && con.email ? con.email : "", observacoes: n.observacoes || "", titulo: n.titulo });
            return true;
          },
        });
      }
      default:
        return null;
    }
  };
  const AreaTab = ({ a }) => {
    const Icone = a.icone();
    const ativo = area === a.key && !negocioId;
    return h("button", { type: "button", role: "tab", "aria-selected": ativo, id: "crm-tab-" + a.key, className: "homolog-tab" + (ativo ? " active" : ""), "data-testid": "crm-tab-" + a.key, onClick: () => { setNegocioId(null); setArea(a.key); } }, h(Icone, { size: 16 }), h("span", { className: "homolog-tab-label" }, a.label));
  };
  return h(
    "div",
    { className: "view crm-view", "data-testid": "crm-view" },
    negocioId
      ? h(CrmNegocioDetalhe, { ctx, negocioId })
      : h(
          React.Fragment,
          null,
          h(
            "header",
            { className: "view-header view-header-compact" },
            h("div", null, h("p", { className: "eyebrow-pill" }, "Comercial"), h("h1", null, "CRM Comercial"), h("p", { className: "lede" }, admin ? "Funil de prospecção, negócios, atividades e indicadores de toda a equipe comercial." : "Seu funil de prospecção, seus negócios e suas atividades. Você vê apenas o que é seu.")),
            h("div", { className: "crm-head-actions" }, admin && h("button", { className: "crm-btn", "data-testid": "crm-btn-config", onClick: () => setModal({ tipo: "config" }) }, h(SlidersHorizontal, { size: 14 }), " Configurar"), h("button", { className: "crm-btn crm-btn-primary", "data-testid": "crm-btn-novo-negocio", onClick: () => ui.novoNegocio() }, h(Plus, { size: 14 }), " Novo negócio")),
          ),
          status.erro && h("div", { className: "crm-erro-banner", role: "alert" }, h(AlertTriangle, { size: 16 }), status.erro),
          h("div", { className: "homolog-tabs", role: "tablist", "aria-label": "Áreas do CRM" }, CRM_AREAS.map((a) => h(AreaTab, { key: a.key, a }))),
          status.carregando ? h("div", { className: "crm-vazio" }, "Carregando dados do CRM…") : corpoArea(),
        ),
    renderModal(),
  );
}

/* CRM_BLOCK_END */
/* VG_BLOCK_START */
