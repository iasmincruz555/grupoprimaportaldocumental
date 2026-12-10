/* js/crm/ui-areas.js — CRM Comercial: atividades, empresas, leads, visão geral e relatórios. */
/* ---------- modal de atividade (nova / editar / reagendar) ---------- */
function CrmAtividadeModal({ ctx, negocio, atividade, prefill, onClose }) {
  const h = crmH;
  const [f, setF] = useState(() => ({
    titulo: atividade ? atividade.titulo : (prefill && prefill.titulo) || "",
    categoria: atividade ? atividade.categoria : (prefill && prefill.categoria) || "ligacao",
    categoriaPersonalizada: atividade ? atividade.categoriaPersonalizada || "" : "",
    data: atividade ? atividade.data : (prefill && prefill.data) || ctx.hoje,
    hora: atividade ? atividade.hora || "" : (prefill && prefill.hora) || "",
    prazo: atividade ? atividade.prazo || "" : "",
    prioridade: atividade ? atividade.prioridade || "media" : "media",
    descricao: atividade ? atividade.descricao || "" : "",
    negocioId: atividade ? atividade.negocioId || "" : negocio ? negocio.id : "",
    contatoId: atividade ? atividade.contatoId || "" : negocio ? negocio.contatoId || "" : "",
    responsavelEmail: atividade ? (atividade.responsavel && atividade.responsavel.email) || ctx.currentUser.email : negocio && negocio.responsavel ? negocio.responsavel.email : ctx.currentUser.email,
  }));
  const [erro, setErro] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const negociosAbertos = ctx.negocios.filter((n) => n.status === "aberto" || n.id === f.negocioId);
  const neg = ctx.negocioPorId[f.negocioId] || null;
  const contatosOpc = neg ? (neg.contatosIds && neg.contatosIds.length ? neg.contatosIds : neg.contatoId ? [neg.contatoId] : []).map((id) => ctx.contatoPorId[id]).filter(Boolean) : [];
  async function enviar(e) {
    e.preventDefault();
    if (salvando) return;
    const v = crmValidarAtividade(f);
    if (v) return setErro({ campo: v.campo, msg: v.msg });
    setSalvando(true);
    const r = await ctx.ops.salvarAtividade({ editando: atividade, f });
    setSalvando(false);
    if (r && r.ok) onClose(r.atividade);
    else setErro({ campo: "geral", msg: (r && r.msg) || "Não foi possível salvar a atividade." });
  }
  const eC = erro && erro.campo;
  return h(
    CrmModal,
    { titulo: atividade ? "Editar atividade" : "Nova atividade", sub: neg ? crmNomeEmpresa(ctx.empresaPorId[neg.empresaId]) + " — " + neg.titulo : null, onClose: () => onClose(null) },
    h(
      "form",
      { onSubmit: enviar, noValidate: true, style: { display: "flex", flexDirection: "column", gap: 12 }, "data-testid": "crm-form-atividade" },
      h(CrmCampo, { rotulo: "O que precisa ser feito *", erro: eC === "titulo" }, h("input", { className: "crm-input", value: f.titulo, onChange: set("titulo"), maxLength: 160, "data-testid": "crm-ativ-titulo", autoFocus: true })),
      h(
        "div",
        { className: "crm-field" },
        h("span", null, "Categoria"),
        h("div", { className: "crm-cat-sel" }, CRM_CATEGORIAS_ATIVIDADE.map((c) => h("button", { type: "button", key: c.key, className: f.categoria === c.key ? "on" : "", onClick: () => setF({ ...f, categoria: c.key }) }, c.label))),
      ),
      f.categoria === "outra" && h(CrmCampo, { rotulo: "Nome da categoria", erro: eC === "categoria" }, h("input", { className: "crm-input", value: f.categoriaPersonalizada, onChange: set("categoriaPersonalizada"), maxLength: 60 })),
      h(
        "div",
        { className: "crm-grid3" },
        h(CrmCampo, { rotulo: "Data *", erro: eC === "data" }, h("input", { className: "crm-input", type: "date", value: f.data, onChange: set("data"), "data-testid": "crm-ativ-data" })),
        h(CrmCampo, { rotulo: "Horário", erro: eC === "hora" }, h("input", { className: "crm-input", type: "time", value: f.hora, onChange: set("hora") })),
        h(CrmCampo, { rotulo: "Prazo final", erro: eC === "prazo" }, h("input", { className: "crm-input", type: "date", value: f.prazo, onChange: set("prazo") })),
      ),
      h(
        "div",
        { className: "crm-grid2" },
        h(CrmCampo, { rotulo: "Prioridade" }, h("select", { className: "crm-select", value: f.prioridade, onChange: set("prioridade") }, CRM_PRIORIDADES.map((p) => h("option", { key: p.key, value: p.key }, p.label)))),
        h(
          "div",
          { className: "crm-field" },
          h("span", null, "Responsável"),
          ctx.admin ? h("select", { className: "crm-select", value: f.responsavelEmail, onChange: set("responsavelEmail") }, ctx.responsaveis.map((u) => h("option", { key: u.email, value: u.email }, u.nome))) : h("input", { className: "crm-input", disabled: true, value: ctx.currentUser.nome }),
        ),
      ),
      !negocio &&
        h(CrmCampo, { rotulo: "Negócio vinculado (opcional)" }, h("select", { className: "crm-select", value: f.negocioId, onChange: (e) => setF({ ...f, negocioId: e.target.value, contatoId: "" }) }, h("option", { value: "" }, "Sem vínculo"), negociosAbertos.map((n) => h("option", { key: n.id, value: n.id }, crmNomeEmpresa(ctx.empresaPorId[n.empresaId]) + " — " + n.titulo)))),
      contatosOpc.length > 0 && h(CrmCampo, { rotulo: "Contato" }, h("select", { className: "crm-select", value: f.contatoId, onChange: set("contatoId") }, h("option", { value: "" }, "—"), contatosOpc.map((c) => h("option", { key: c.id, value: c.id }, crmNomeContato(c))))),
      h(CrmCampo, { rotulo: "Descrição" }, h("textarea", { className: "crm-textarea", value: f.descricao, onChange: set("descricao"), maxLength: 2000 })),
      erro && h(CrmErro, { msg: erro.msg }),
      h("div", { className: "crm-form-actions" }, h("button", { type: "button", className: "crm-btn", onClick: () => onClose(null) }, "Cancelar"), h("button", { type: "submit", className: "crm-btn crm-btn-primary", disabled: salvando, "data-testid": "crm-ativ-salvar" }, salvando ? "Salvando…" : atividade ? "Salvar" : "Agendar atividade")),
    ),
  );
}
/* ---------- concluir atividade (+ próxima ação) ---------- */
function CrmConcluirModal({ ctx, atividade, onClose }) {
  const h = crmH;
  const neg = ctx.negocioPorId[atividade.negocioId] || null;
  const podeProxima = !!neg && neg.status === "aberto";
  const [resultado, setResultado] = useState("");
  const [agendar, setAgendar] = useState(podeProxima);
  const [prox, setProx] = useState({ titulo: "", categoria: "followup", data: crmSomarDias(ctx.hoje, 2), hora: "" });
  const [erro, setErro] = useState(null);
  const [salvando, setSalvando] = useState(false);
  async function enviar(e) {
    e.preventDefault();
    if (salvando) return;
    if (agendar) {
      const v = crmValidarAtividade({ ...prox, prazo: "" });
      if (v) return setErro(v.msg.replace("Descreva a atividade.", "Descreva a próxima ação ou desmarque o agendamento."));
    }
    setSalvando(true);
    const r = await ctx.ops.concluirAtividade(atividade, { resultado: resultado.trim(), proxima: agendar ? prox : null });
    setSalvando(false);
    if (r && r.ok) onClose(true);
  }
  return h(
    CrmModal,
    { titulo: "Concluir atividade", sub: atividade.titulo, onClose: () => onClose(false), tamanho: "sm" },
    h(
      "form",
      { onSubmit: enviar, noValidate: true, style: { display: "flex", flexDirection: "column", gap: 12 }, "data-testid": "crm-form-concluir" },
      h(CrmCampo, { rotulo: "Resultado / observação (opcional)" }, h("textarea", { className: "crm-textarea", value: resultado, onChange: (e) => setResultado(e.target.value), maxLength: 1500, "data-testid": "crm-resultado" })),
      podeProxima &&
        h(
          "div",
          { className: "crm-sec" },
          h("label", { style: { display: "flex", gap: 8, alignItems: "center", fontWeight: 700, fontSize: 14 } }, h("input", { type: "checkbox", checked: agendar, onChange: (e) => setAgendar(e.target.checked), "data-testid": "crm-agendar-proxima" }), "Agendar a próxima ação deste negócio"),
          agendar &&
            h(
              React.Fragment,
              null,
              h(CrmCampo, { rotulo: "Próxima ação" }, h("input", { className: "crm-input", value: prox.titulo, onChange: (e) => setProx({ ...prox, titulo: e.target.value }), maxLength: 160, "data-testid": "crm-prox-titulo" })),
              h(
                "div",
                { className: "crm-grid2" },
                h(CrmCampo, { rotulo: "Categoria" }, h("select", { className: "crm-select", value: prox.categoria, onChange: (e) => setProx({ ...prox, categoria: e.target.value }) }, CRM_CATEGORIAS_ATIVIDADE.filter((c) => c.key !== "outra").map((c) => h("option", { key: c.key, value: c.key }, c.label)))),
                h(CrmCampo, { rotulo: "Data" }, h("input", { className: "crm-input", type: "date", value: prox.data, onChange: (e) => setProx({ ...prox, data: e.target.value }) })),
              ),
            ),
        ),
      podeProxima && !agendar && h("div", { className: "crm-aviso" }, h(AlertTriangle, { size: 14 }), "Sem uma próxima atividade, o negócio ficará marcado como “sem próxima atividade”."),
      h(CrmErro, { msg: erro }),
      h("div", { className: "crm-form-actions" }, h("button", { type: "button", className: "crm-btn", onClick: () => onClose(false) }, "Voltar"), h("button", { type: "submit", className: "crm-btn crm-btn-ok", disabled: salvando, "data-testid": "crm-concluir-confirmar" }, salvando ? "Salvando…" : "Concluir")),
    ),
  );
}
/* ---------- área: Atividades ---------- */
function CrmAreaAtividades({ ctx }) {
  const h = crmH;
  const [busca, setBusca] = useState("");
  const [cat, setCat] = useState("");
  const [resp, setResp] = useState("");
  const [modo, setModo] = useState("pendentes");
  const lista = useMemo(() => {
    const b = crmNorm(busca);
    return ctx.atividades.filter((a) => {
      if (a.excluido) return false;
      if (cat && a.categoria !== cat) return false;
      if (resp && String((a.responsavel && a.responsavel.email) || "").toLowerCase() !== resp.toLowerCase()) return false;
      if (b) {
        const neg = ctx.negocioPorId[a.negocioId];
        const txt = crmNorm([a.titulo, a.descricao, neg && neg.titulo, neg && crmNomeEmpresa(ctx.empresaPorId[neg.empresaId])].join(" "));
        if (!txt.includes(b)) return false;
      }
      return true;
    });
  }, [ctx.atividades, busca, cat, resp, ctx.negocioPorId, ctx.empresaPorId]);
  const pend = crmOrdenarAtividades(lista.filter((a) => a.status === "agendada"));
  const atras = pend.filter((a) => crmSituacaoAtividade(a, ctx.hoje) === "atrasada");
  const hoje = pend.filter((a) => crmSituacaoAtividade(a, ctx.hoje) === "hoje");
  const futuras = pend.filter((a) => crmSituacaoAtividade(a, ctx.hoje) === "futura");
  const feitas = lista.filter((a) => a.status !== "agendada").sort((a, b) => String(b.concluidaEm || b.data).localeCompare(String(a.concluidaEm || a.data)));
  const grupo = (cls, titulo, itens) => (itens.length ? h("div", { key: titulo }, h("div", { className: "crm-grupo-t " + cls }, `${titulo} (${itens.length})`), itens.map((a) => h(CrmAtividadeLinha, { key: a.id, ctx, a, mostrarNegocio: true }))) : null);
  return h(
    "div",
    { "data-testid": "crm-area-atividades" },
    h(
      "div",
      { className: "crm-toolbar" },
      h("input", { className: "crm-input crm-grow", placeholder: "Buscar atividade, empresa ou negócio…", value: busca, onChange: (e) => setBusca(e.target.value), "aria-label": "Buscar atividade" }),
      h("select", { className: "crm-select", value: cat, onChange: (e) => setCat(e.target.value), "aria-label": "Categoria" }, h("option", { value: "" }, "Todas as categorias"), CRM_CATEGORIAS_ATIVIDADE.map((c) => h("option", { key: c.key, value: c.key }, c.label))),
      ctx.admin && h("select", { className: "crm-select", value: resp, onChange: (e) => setResp(e.target.value), "aria-label": "Responsável" }, h("option", { value: "" }, "Todos os responsáveis"), ctx.responsaveis.map((u) => h("option", { key: u.email, value: u.email }, u.nome))),
      h("div", { className: "crm-seg" }, [["pendentes", "Pendentes"], ["concluidas", "Encerradas"]].map(([k, r]) => h("button", { key: k, type: "button", className: modo === k ? "on" : "", onClick: () => setModo(k) }, r))),
      h("button", { className: "crm-btn crm-btn-primary", "data-testid": "crm-nova-atividade", onClick: () => ctx.ui.novaAtividade(null) }, h(Plus, { size: 14 }), " Nova atividade"),
    ),
    modo === "pendentes"
      ? pend.length === 0
        ? h("div", { className: "crm-vazio" }, "Nenhuma atividade pendente. Agende a próxima ação dos seus negócios para não perder o ritmo.")
        : h(React.Fragment, null, grupo("atrasada", "Atrasadas", atras), grupo("hoje", "Para hoje", hoje), grupo("", "Próximas", futuras))
      : feitas.length === 0
        ? h("div", { className: "crm-vazio" }, "Nenhuma atividade concluída ou cancelada.")
        : feitas.slice(0, 200).map((a) => h(CrmAtividadeLinha, { key: a.id, ctx, a, mostrarNegocio: true })),
  );
}
/* ---------- modais de empresa e contato ---------- */
function CrmEmpresaModal({ ctx, empresa, onClose }) {
  const h = crmH;
  const [v, setV] = useState(() => (empresa ? { ...CRM_EMPRESA_VAZIA, ...empresa, cnpj: crmMascararCnpj(empresa.cnpj) } : { ...CRM_EMPRESA_VAZIA }));
  const [erro, setErro] = useState(null);
  const [salvando, setSalvando] = useState(false);
  async function enviar(e) {
    e.preventDefault();
    if (salvando) return;
    const ve = crmValidarEmpresa(v);
    if (ve) return setErro(ve);
    const mudouIdentidade = !empresa || crmDigitos(empresa.cnpj) !== crmDigitos(v.cnpj) || crmNomeEmpresaChave(empresa.razaoSocial) !== crmNomeEmpresaChave(v.razaoSocial) || crmNomeEmpresaChave(empresa.nomeFantasia) !== crmNomeEmpresaChave(v.nomeFantasia);
    const dup = mudouIdentidade ? crmAcharEmpresaDuplicada(ctx.empresas, v, empresa && empresa.id) : null; // editar outros campos de uma empresa já existente não esbarra em duplicidade antiga
    if (dup) return setErro({ campo: "razaoSocial", msg: `Já existe a empresa “${crmNomeEmpresa(dup)}” cadastrada.` });
    setSalvando(true);
    const r = await ctx.ops.salvarEmpresa({ editando: empresa, v: { ...v, cnpj: crmDigitos(v.cnpj), site: crmNormalizarUrl(v.site) } });
    setSalvando(false);
    if (r && r.ok) onClose(r.empresa);
  }
  return h(
    CrmModal,
    { titulo: empresa ? "Editar empresa" : "Nova empresa", onClose: () => onClose(null) },
    h(
      "form",
      { onSubmit: enviar, noValidate: true, style: { display: "flex", flexDirection: "column", gap: 12 }, "data-testid": "crm-form-empresa" },
      h(CrmEmpresaCampos, { v, set: setV, ctx, ignorarId: empresa && empresa.id, erroCampo: erro && erro.campo }),
      erro && h(CrmErro, { msg: erro.msg }),
      h("div", { className: "crm-form-actions" }, h("button", { type: "button", className: "crm-btn", onClick: () => onClose(null) }, "Cancelar"), h("button", { type: "submit", className: "crm-btn crm-btn-primary", disabled: salvando, "data-testid": "crm-empresa-salvar" }, salvando ? "Salvando…" : "Salvar")),
    ),
  );
}
function CrmContatoModal({ ctx, contato, onClose }) {
  const h = crmH;
  const [v, setV] = useState(() => (contato ? { ...CRM_CONTATO_VAZIO, ...contato } : { ...CRM_CONTATO_VAZIO }));
  const [empresaId, setEmpresaId] = useState(contato ? contato.empresaId || "" : "");
  const [erro, setErro] = useState(null);
  const [salvando, setSalvando] = useState(false);
  async function enviar(e) {
    e.preventDefault();
    if (salvando) return;
    const vc = crmValidarContato(v);
    if (vc) return setErro(vc);
    const dup = crmAcharContatoDuplicado(ctx.contatos, { ...v, empresaId }, contato && contato.id);
    if (dup) return setErro({ campo: "nome", msg: `O contato “${crmNomeContato(dup)}” já está cadastrado.` });
    setSalvando(true);
    const r = await ctx.ops.salvarContato({ editando: contato, v: { ...v, telefone: crmDigitos(v.telefone), whatsapp: crmDigitos(v.whatsapp), empresaId: empresaId || null } });
    setSalvando(false);
    if (r && r.ok) onClose(r.contato);
  }
  return h(
    CrmModal,
    { titulo: contato ? "Editar contato" : "Novo contato", onClose: () => onClose(null), tamanho: "sm" },
    h(
      "form",
      { onSubmit: enviar, noValidate: true, style: { display: "flex", flexDirection: "column", gap: 12 }, "data-testid": "crm-form-contato" },
      h(CrmCampo, { rotulo: "Empresa" }, h("select", { className: "crm-select", value: empresaId, onChange: (e) => setEmpresaId(e.target.value) }, h("option", { value: "" }, "Sem empresa"), ctx.empresas.filter((e) => !e.excluido).map((e) => h("option", { key: e.id, value: e.id }, crmNomeEmpresa(e))))),
      h(CrmContatoCampos, { v, set: setV, ctx, empresaId, ignorarId: contato && contato.id, erroCampo: erro && erro.campo }),
      erro && h(CrmErro, { msg: erro.msg }),
      h("div", { className: "crm-form-actions" }, h("button", { type: "button", className: "crm-btn", onClick: () => onClose(null) }, "Cancelar"), h("button", { type: "submit", className: "crm-btn crm-btn-primary", disabled: salvando, "data-testid": "crm-contato-salvar" }, salvando ? "Salvando…" : "Salvar")),
    ),
  );
}
/* ---------- área: Empresas ---------- */
function CrmAreaEmpresas({ ctx }) {
  const h = crmH;
  const [busca, setBusca] = useState("");
  const lista = useMemo(() => {
    const b = crmNorm(busca);
    return ctx.empresas
      .filter((e) => !e.excluido)
      .filter((e) => !b || crmNorm([e.razaoSocial, e.nomeFantasia, e.cidade, e.segmento].join(" ")).includes(b) || (crmDigitos(busca) && crmDigitos(e.cnpj).includes(crmDigitos(busca))))
      .sort((a, c) => crmNomeEmpresa(a).localeCompare(crmNomeEmpresa(c), "pt-BR"));
  }, [ctx.empresas, busca]);
  return h(
    "div",
    { "data-testid": "crm-area-empresas" },
    h("div", { className: "crm-toolbar" }, h("input", { className: "crm-input crm-grow", placeholder: "Buscar empresa por nome, CNPJ, cidade ou segmento…", value: busca, onChange: (e) => setBusca(e.target.value), "aria-label": "Buscar empresa" }), h("button", { className: "crm-btn crm-btn-primary", "data-testid": "crm-btn-nova-empresa", onClick: () => ctx.ui.empresa(null) }, h(Plus, { size: 14 }), " Nova empresa")),
    lista.length === 0
      ? h("div", { className: "crm-vazio" }, "Nenhuma empresa cadastrada ainda. Elas são criadas junto com o primeiro negócio ou pelo botão acima.")
      : h(
          "div",
          { className: "crm-table-wrap" },
          h(
            "table",
            { className: "crm-table" },
            h("thead", null, h("tr", null, ["Empresa", "CNPJ", "Segmento", "Local", "Contatos", "Negócios", ""].map((t) => h("th", { key: t }, t)))),
            h(
              "tbody",
              null,
              lista.map((e) => {
                const ns = ctx.negocios.filter((n) => n.empresaId === e.id);
                const nc = ctx.contatos.filter((c) => !c.excluido && c.empresaId === e.id).length;
                const pode = crmPodeEditar(e, "criadoPor", ctx.currentUser);
                return h(
                  "tr",
                  { key: e.id, "data-testid": "crm-linha-empresa" },
                  h("td", null, h("b", null, crmNomeEmpresa(e)), e.razaoSocial && e.nomeFantasia && e.razaoSocial !== e.nomeFantasia ? h("div", { style: { fontSize: 12.5, color: "var(--carvao)" } }, e.razaoSocial) : null),
                  h("td", null, e.cnpj ? crmFormatarCnpj(e.cnpj) : "—"),
                  h("td", null, e.segmento || "—"),
                  h("td", null, [e.cidade, e.uf].filter(Boolean).join("/") || "—"),
                  h("td", null, nc),
                  h("td", null, ns.length ? h("button", { className: "crm-btn crm-btn-ghost crm-btn-sm", style: { textDecoration: "underline" }, onClick: () => ctx.filtrarNegociosPorEmpresa(e.id) }, `${ns.filter((n) => n.status === "aberto").length} abertos / ${ns.length}`) : "0"),
                  h("td", null, pode ? h("button", { className: "crm-btn crm-btn-sm", "aria-label": "Editar empresa", onClick: () => ctx.ui.empresa(e) }, h(Pencil, { size: 13 })) : null),
                );
              }),
            ),
          ),
        ),
  );
}
/* ---------- área: Leads e contatos ---------- */
function CrmAreaLeadsContatos({ ctx }) {
  const h = crmH;
  const [sub, setSub] = useState("leads");
  const [busca, setBusca] = useState("");
  const b = crmNorm(busca);
  const leads = useMemo(
    () =>
      ctx.negocios
        .filter((n) => {
          if (n.status !== "aberto") return false;
          const f = crmFunilPorId(ctx.config, n.funilId);
          const primeira = crmPrimeiraEtapaAberta(f);
          return primeira && n.etapaId === primeira.id;
        })
        .filter((n) => !b || crmNorm([n.titulo, crmNomeEmpresa(ctx.empresaPorId[n.empresaId]), crmNomeContato(ctx.contatoPorId[n.contatoId])].join(" ")).includes(b))
        .sort((a, c) => String(c.criadoEm).localeCompare(String(a.criadoEm))),
    [ctx.negocios, ctx.config, b, ctx.empresaPorId, ctx.contatoPorId],
  );
  const contatos = useMemo(
    () =>
      ctx.contatos
        .filter((c) => !c.excluido)
        .filter((c) => !b || crmNorm([c.nome, c.sobrenome, c.email, c.cargo, crmNomeEmpresa(ctx.empresaPorId[c.empresaId])].join(" ")).includes(b))
        .sort((a, c) => crmNomeContato(a).localeCompare(crmNomeContato(c), "pt-BR")),
    [ctx.contatos, b, ctx.empresaPorId],
  );
  return h(
    "div",
    { "data-testid": "crm-area-leads" },
    h(
      "div",
      { className: "crm-toolbar" },
      h("div", { className: "crm-seg" }, [["leads", `Leads (${leads.length})`], ["contatos", `Contatos (${contatos.length})`]].map(([k, r]) => h("button", { key: k, type: "button", className: sub === k ? "on" : "", "data-testid": "crm-sub-" + k, onClick: () => setSub(k) }, r))),
      h("input", { className: "crm-input crm-grow", placeholder: "Buscar…", value: busca, onChange: (e) => setBusca(e.target.value), "aria-label": "Buscar" }),
      sub === "leads" ? h("button", { className: "crm-btn crm-btn-primary", onClick: () => ctx.ui.novoNegocio() }, h(Plus, { size: 14 }), " Novo lead") : h("button", { className: "crm-btn crm-btn-primary", "data-testid": "crm-btn-novo-contato", onClick: () => ctx.ui.contato(null) }, h(Plus, { size: 14 }), " Novo contato"),
    ),
    sub === "leads"
      ? h(
          React.Fragment,
          null,
          h("p", { className: "crm-kpi-note" }, "Leads são os negócios abertos que ainda estão na primeira etapa do funil. Ao avançarem de etapa, passam a ser acompanhados em Negócios."),
          leads.length === 0
            ? h("div", { className: "crm-vazio" }, "Nenhum lead novo no momento.")
            : h(
                "div",
                { className: "crm-table-wrap" },
                h(
                  "table",
                  { className: "crm-table" },
                  h("thead", null, h("tr", null, ["Empresa", "Contato", "Origem", "Responsável", "Criado em", ""].map((t) => h("th", { key: t }, t)))),
                  h(
                    "tbody",
                    null,
                    leads.map((n) =>
                      h(
                        "tr",
                        { key: n.id, className: "clicavel", onClick: () => ctx.abrirNegocio(n.id) },
                        h("td", null, h("b", null, crmNomeEmpresa(ctx.empresaPorId[n.empresaId])), h("div", { style: { fontSize: 12.5, color: "var(--carvao)" } }, n.titulo)),
                        h("td", null, crmNomeContato(ctx.contatoPorId[n.contatoId])),
                        h("td", null, n.origem || "—"),
                        h("td", null, n.responsavel ? n.responsavel.nome : "—"),
                        h("td", null, crmDataBr(n.criadoEm)),
                        h("td", null, crmPodeEditar(n, "responsavel", ctx.currentUser) ? h("button", { className: "crm-btn crm-btn-sm", onClick: (e) => { e.stopPropagation(); const f = crmFunilPorId(ctx.config, n.funilId); const abertas = crmEtapasAbertas(f); const i = abertas.findIndex((x) => x.id === n.etapaId); if (abertas[i + 1]) ctx.moverPara(n, abertas[i + 1]); } }, "Avançar", h(ChevronRight, { size: 12 })) : null),
                      ),
                    ),
                  ),
                ),
              ),
        )
      : contatos.length === 0
        ? h("div", { className: "crm-vazio" }, "Nenhum contato cadastrado.")
        : h(
            "div",
            { className: "crm-table-wrap" },
            h(
              "table",
              { className: "crm-table" },
              h("thead", null, h("tr", null, ["Nome", "Cargo", "Empresa", "E-mail", "Telefone", "Negócios", ""].map((t) => h("th", { key: t }, t)))),
              h(
                "tbody",
                null,
                contatos.map((c) =>
                  h(
                    "tr",
                    { key: c.id, "data-testid": "crm-linha-contato" },
                    h("td", null, h("b", null, crmNomeContato(c))),
                    h("td", null, c.cargo || "—"),
                    h("td", null, c.empresaId ? crmNomeEmpresa(ctx.empresaPorId[c.empresaId]) : "—"),
                    h("td", null, c.email ? h("a", { href: "mailto:" + c.email, style: { color: "var(--crm-info)" } }, c.email) : "—"),
                    h("td", null, crmDigitos(c.telefone || c.whatsapp) || "—"),
                    h("td", null, ctx.negocios.filter((n) => (n.contatosIds || [n.contatoId]).includes(c.id)).length),
                    h("td", null, crmPodeEditar(c, "criadoPor", ctx.currentUser) ? h("button", { className: "crm-btn crm-btn-sm", "aria-label": "Editar contato", onClick: () => ctx.ui.contato(c) }, h(Pencil, { size: 13 })) : null),
                  ),
                ),
              ),
            ),
          ),
  );
}
/* ---------- área: Visão geral ---------- */
function CrmAreaVisaoGeral({ ctx }) {
  const h = crmH;
  const [per, setPer] = useState("mes");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [resp, setResp] = useState("");
  const periodo = per === "custom" ? { de: de || null, ate: ate || null } : crmPeriodoPreset(per, ctx.hoje);
  const ind = useMemo(
    () => crmCalcularIndicadores({ negocios: ctx.negocios, atividades: ctx.atividades, config: ctx.config, periodo, responsavelEmail: resp, funilId: ctx.funilId, hoje: ctx.hoje }),
    [ctx.negocios, ctx.atividades, ctx.config, per, de, ate, resp, ctx.funilId, ctx.hoje],
  );
  const pct = ind.taxaConversao == null ? "—" : Math.round(ind.taxaConversao * 100) + "%";
  const ir = (fn) => () => fn();
  const lemb = useMemo(() => {
    const pend = ctx.atividades.filter((a) => !a.excluido && a.status === "agendada" && (!resp || String((a.responsavel && a.responsavel.email) || "").toLowerCase() === resp.toLowerCase()));
    return {
      atrasadas: crmOrdenarAtividades(pend.filter((a) => crmSituacaoAtividade(a, ctx.hoje) === "atrasada")).slice(0, 8),
      hoje: crmOrdenarAtividades(pend.filter((a) => crmSituacaoAtividade(a, ctx.hoje) === "hoje")).slice(0, 8),
      parados: ctx.negocios
        .filter((n) => n.status === "aberto" && (!resp || String((n.responsavel && n.responsavel.email) || "").toLowerCase() === resp.toLowerCase()) && crmDiasSemMovimentacao(n, ctx.hoje) >= CRM_DIAS_PARADO_PADRAO)
        .sort((a, c) => crmDiasSemMovimentacao(c, ctx.hoje) - crmDiasSemMovimentacao(a, ctx.hoje))
        .slice(0, 8),
    };
  }, [ctx.atividades, ctx.negocios, ctx.hoje, resp]);
  const item = (key, titulo, sub, onClick) => h("button", { key, type: "button", className: "crm-lemb-item", onClick }, h("span", null, h("b", null, titulo), h("small", null, sub)));
  return h(
    "div",
    { "data-testid": "crm-area-visao" },
    h(
      "div",
      { className: "crm-toolbar" },
      h("select", { className: "crm-select", value: per, onChange: (e) => setPer(e.target.value), "aria-label": "Período", "data-testid": "crm-periodo" }, CRM_PERIODOS.map((p) => h("option", { key: p.key, value: p.key }, p.label))),
      per === "custom" && h(React.Fragment, null, h("input", { className: "crm-input", type: "date", value: de, onChange: (e) => setDe(e.target.value), "aria-label": "De" }), h("input", { className: "crm-input", type: "date", value: ate, onChange: (e) => setAte(e.target.value), "aria-label": "Até" })),
      ctx.admin && h("select", { className: "crm-select", value: resp, onChange: (e) => setResp(e.target.value), "aria-label": "Responsável" }, h("option", { value: "" }, "Todos os responsáveis"), ctx.responsaveis.map((u) => h("option", { key: u.email, value: u.email }, u.nome))),
      ctx.config.funis.length > 1 && h("select", { className: "crm-select", value: ctx.funilId, onChange: (e) => ctx.setFunilId(e.target.value), "aria-label": "Funil" }, ctx.config.funis.map((f) => h("option", { key: f.id, value: f.id }, f.nome))),
    ),
    h(
      "div",
      { className: "crm-kpis" },
      h(KpiCard, { icon: CircleDot, label: "Negócios em aberto", value: ind.emAberto, onClick: () => ctx.irParaNegocios({ situacao: "abertos" }) }),
      h(KpiCard, { icon: UserPlus, label: "Leads novos", value: ind.leadsNovos, sub: "criados no período" }),
      h(KpiCard, { icon: MessageSquare, label: "Em negociação", value: ind.emNegociacao, sub: "negociação / aguardando retorno" }),
      h(KpiCard, { icon: Banknote, label: "Valor em aberto", value: crmMoeda(ind.valorAberto), tone: "accent" }),
      h(KpiCard, { icon: Send, label: "Propostas enviadas", value: ind.propostasEnviadas, sub: "no período" }),
      h(KpiCard, { icon: CheckCircle2, label: "Negócios ganhos", value: ind.ganhos, onClick: () => ctx.irParaNegocios({ situacao: "ganhos" }) }),
      h(KpiCard, { icon: Banknote, label: "Valor ganho", value: crmMoeda(ind.valorGanho) }),
      h(KpiCard, { icon: XCircle, label: "Negócios perdidos", value: ind.perdidos, onClick: () => ctx.irParaNegocios({ situacao: "perdidos" }) }),
      h(KpiCard, { icon: Sparkles, label: "Taxa de conversão", value: pct, sub: "ganhos ÷ encerrados" }),
      h(KpiCard, { icon: AlertTriangle, label: "Atividades atrasadas", value: ind.atividadesAtrasadas, tone: ind.atividadesAtrasadas ? "danger" : "default", sub: `${ind.atividadesPendentes} pendentes · ${ind.atividadesHoje} para hoje`, onClick: () => ctx.irPara("atividades") }),
      h(KpiCard, { icon: Calendar, label: "Sem próxima atividade", value: ind.semProximaAtividade, tone: ind.semProximaAtividade ? "danger" : "default", onClick: () => ctx.irParaNegocios({ situacao: "abertos", atividade: "sem" }) }),
    ),
    h(
      "div",
      { className: "crm-graficos" },
      h("div", { className: "crm-grafico", "data-testid": "crm-g-funil" }, h("h3", null, "Funil de vendas"), h("p", null, "Negócios abertos por etapa"), h(CrmBarras, { itens: ind.porEtapa.map((e) => ({ chave: e.chave, rotulo: e.rotulo, valor: e.qtd, qtd: e.qtd, valorR: e.valor })), formatar: (i) => i.qtd, vazio: "Nenhum negócio aberto." })),
      h("div", { className: "crm-grafico" }, h("h3", null, "Valor por etapa"), h("p", null, "Soma dos valores estimados em aberto"), h(CrmBarras, { itens: ind.porEtapa.map((e) => ({ chave: e.chave, rotulo: e.rotulo, valor: e.valor })), formatar: (i) => crmMoedaCompacta(i.valor), cor: "var(--crm-info)", vazio: "Sem valores informados." })),
      h("div", { className: "crm-grafico" }, h("h3", null, "Por responsável"), h("p", null, "Negócios abertos e encerrados no período"), h(CrmBarras, { itens: ind.porResponsavel.map((r) => ({ chave: r.chave, rotulo: r.rotulo, valor: r.abertos })), formatar: (i) => { const r = ind.porResponsavel.find((x) => x.chave === i.chave); return `${r.abertos} abertos · ${r.ganhos} ganhos · ${r.perdidos} perdidos`; }, vazio: "Sem negócios." })),
      h("div", { className: "crm-grafico" }, h("h3", null, "Evolução por período"), h("p", null, "Novos, ganhos e perdidos por mês"), h(CrmColunas, { dados: ind.evolucao, series: [{ chave: "novos", rotulo: "Novos", cor: "#2E7DA6" }, { chave: "ganhos", rotulo: "Ganhos", cor: "#1F7A44" }, { chave: "perdidos", rotulo: "Perdidos", cor: "#D64545" }] })),
      h("div", { className: "crm-grafico" }, h("h3", null, "Origem dos leads"), h("p", null, "Negócios criados no período"), h(CrmBarras, { itens: ind.porOrigem.map((o) => ({ chave: o.chave, rotulo: o.rotulo, valor: o.qtd })), formatar: (i) => { const o = ind.porOrigem.find((x) => x.chave === i.chave); return `${o.qtd} (${o.ganhos} ganhos)`; }, cor: "#6B9AD1", vazio: "Sem negócios criados no período." })),
      h("div", { className: "crm-grafico" }, h("h3", null, "Ganhos x perdidos"), h("p", null, "Negócios encerrados no período"), h(CrmRosca, { centro: pct, partes: [{ chave: "g", rotulo: "Ganhos", valor: ind.ganhos, cor: "#1F7A44" }, { chave: "p", rotulo: "Perdidos", valor: ind.perdidos, cor: "#D64545" }] }), ind.motivosPerda.length > 0 && h("div", { style: { marginTop: 14 } }, h("div", { style: { fontSize: 13, fontWeight: 700, marginBottom: 6 } }, "Principais motivos de perda"), h(CrmBarras, { itens: ind.motivosPerda.slice(0, 5).map((m) => ({ chave: m.chave, rotulo: m.rotulo, valor: m.qtd })), formatar: (i) => i.valor, cor: "#D64545" }))),
    ),
    h(
      "div",
      { className: "crm-lembretes", "data-testid": "crm-lembretes" },
      h("div", { className: "crm-grafico" }, h("h3", { style: { color: "var(--crm-bad)" } }, `Atividades atrasadas (${ind.atividadesAtrasadas})`), lemb.atrasadas.length === 0 ? h("div", { style: { fontSize: 14, color: "var(--carvao)" } }, "Nada atrasado. Ótimo!") : lemb.atrasadas.map((a) => { const n = ctx.negocioPorId[a.negocioId]; return item(a.id, a.titulo, `${n ? crmNomeEmpresa(ctx.empresaPorId[n.empresaId]) + " · " : ""}${crmDataBr(a.prazo || a.data)}`, () => (n ? ctx.abrirNegocio(n.id) : ctx.irPara("atividades"))); })),
      h("div", { className: "crm-grafico" }, h("h3", { style: { color: "var(--crm-warn)" } }, `Para hoje (${ind.atividadesHoje})`), lemb.hoje.length === 0 ? h("div", { style: { fontSize: 14, color: "var(--carvao)" } }, "Nenhuma atividade para hoje.") : lemb.hoje.map((a) => { const n = ctx.negocioPorId[a.negocioId]; return item(a.id, a.titulo, `${n ? crmNomeEmpresa(ctx.empresaPorId[n.empresaId]) + " · " : ""}${a.hora || "sem horário"}`, () => (n ? ctx.abrirNegocio(n.id) : ctx.irPara("atividades"))); })),
      h("div", { className: "crm-grafico" }, h("h3", null, `Sem próxima atividade (${ind.semProximaAtividade})`), ind.listaSemProxima.length === 0 ? h("div", { style: { fontSize: 14, color: "var(--carvao)" } }, "Todos os negócios abertos têm próxima ação.") : ind.listaSemProxima.slice(0, 8).map((n) => item(n.id, crmNomeEmpresa(ctx.empresaPorId[n.empresaId]), n.titulo, () => ctx.abrirNegocio(n.id)))),
      h("div", { className: "crm-grafico" }, h("h3", null, `Sem movimentação há ${CRM_DIAS_PARADO_PADRAO}+ dias (${lemb.parados.length})`), lemb.parados.length === 0 ? h("div", { style: { fontSize: 14, color: "var(--carvao)" } }, "Nenhum negócio parado.") : lemb.parados.map((n) => item(n.id, crmNomeEmpresa(ctx.empresaPorId[n.empresaId]), `${crmDiasSemMovimentacao(n, ctx.hoje)} dias · ${crmNomeEtapa(ctx.config, n.funilId, n.etapaId)}`, () => ctx.abrirNegocio(n.id)))),
    ),
  );
}
/* ---------- área: Relatórios ---------- */
function CrmAreaRelatorios({ ctx }) {
  const h = crmH;
  const [tipo, setTipo] = useState("negocios");
  const [per, setPer] = useState("90d");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [resp, setResp] = useState("");
  const periodo = per === "custom" ? { de: de || null, ate: ate || null } : crmPeriodoPreset(per, ctx.hoje);
  const mesmoResp = (r) => !resp || String((r && r.email) || "").toLowerCase() === resp.toLowerCase();
  const rel = useMemo(() => {
    const emp = (id) => crmNomeEmpresa(ctx.empresaPorId[id]);
    if (tipo === "negocios") {
      const ns = ctx.negocios.filter((n) => mesmoResp(n.responsavel) && crmNoPeriodo(n.criadoEm, periodo));
      return { nome: "negocios", cab: ["Empresa", "Negócio", "Funil", "Etapa / situação", "Valor estimado", "Valor final", "Responsável", "Origem", "Tipo de operação", "Previsão", "Criado em", "Concluído em"], linhas: ns.map((n) => [emp(n.empresaId), n.titulo, crmFunilPorId(ctx.config, n.funilId).nome, n.status === "aberto" ? crmNomeEtapa(ctx.config, n.funilId, n.etapaId) : n.status === "ganho" ? "Ganho" : "Perdido", n.valor ?? "", n.valorFinal ?? "", n.responsavel ? n.responsavel.nome : "", n.origem || "", n.tipoOperacao || "", crmDataBr(n.previsaoFechamento), crmDataBr(n.criadoEm), n.dataConclusao ? crmDataBr(n.dataConclusao) : ""]) };
    }
    if (tipo === "atividades") {
      const as = ctx.atividades.filter((a) => !a.excluido && mesmoResp(a.responsavel) && crmNoPeriodo(a.data, periodo));
      return { nome: "atividades", cab: ["Atividade", "Categoria", "Data", "Horário", "Situação", "Prioridade", "Responsável", "Empresa", "Negócio", "Resultado"], linhas: as.map((a) => { const n = ctx.negocioPorId[a.negocioId]; return [a.titulo, crmCategoriaLabel(a), crmDataBr(a.data), a.hora || "", CRM_SITUACAO_META[crmSituacaoAtividade(a, ctx.hoje)].label, (CRM_PRIORIDADES.find((p) => p.key === a.prioridade) || {}).label || "", a.responsavel ? a.responsavel.nome : "", n ? emp(n.empresaId) : "", n ? n.titulo : "", a.resultado || ""]; }) };
    }
    const ns = ctx.negocios.filter((n) => (n.status === "ganho" || n.status === "perdido") && mesmoResp(n.responsavel) && crmNoPeriodo(n.dataConclusao, periodo));
    return { nome: "ganhos_perdidos", cab: ["Empresa", "Negócio", "Resultado", "Data", "Valor final / estimado", "Motivo da perda", "Responsável", "Origem"], linhas: ns.map((n) => [emp(n.empresaId), n.titulo, n.status === "ganho" ? "Ganho" : "Perdido", crmDataBr(n.dataConclusao), n.status === "ganho" ? (n.valorFinal ?? n.valor ?? "") : (n.valor ?? ""), n.motivoPerda ? n.motivoPerda.motivo : "", n.responsavel ? n.responsavel.nome : "", n.origem || ""]) };
  }, [tipo, per, de, ate, resp, ctx.negocios, ctx.atividades, ctx.config, ctx.empresaPorId, ctx.negocioPorId]);
  async function exportar() {
    const csv = crmCsv([rel.cab, ...rel.linhas.map((l) => l.map((c) => (typeof c === "number" ? String(c).replace(".", ",") : c)))]);
    await entregaArquivo(new Blob([csv], { type: "text/csv;charset=utf-8" }), `crm_${rel.nome}_${ctx.hoje}.csv`);
  }
  return h(
    "div",
    { "data-testid": "crm-area-relatorios" },
    h(
      "div",
      { className: "crm-toolbar" },
      h("select", { className: "crm-select", value: tipo, onChange: (e) => setTipo(e.target.value), "aria-label": "Relatório", "data-testid": "crm-rel-tipo" }, h("option", { value: "negocios" }, "Negócios"), h("option", { value: "atividades" }, "Atividades"), h("option", { value: "ganhos_perdidos" }, "Ganhos e perdidos")),
      h("select", { className: "crm-select", value: per, onChange: (e) => setPer(e.target.value), "aria-label": "Período" }, CRM_PERIODOS.map((p) => h("option", { key: p.key, value: p.key }, p.label))),
      per === "custom" && h(React.Fragment, null, h("input", { className: "crm-input", type: "date", value: de, onChange: (e) => setDe(e.target.value), "aria-label": "De" }), h("input", { className: "crm-input", type: "date", value: ate, onChange: (e) => setAte(e.target.value), "aria-label": "Até" })),
      ctx.admin && h("select", { className: "crm-select", value: resp, onChange: (e) => setResp(e.target.value), "aria-label": "Responsável" }, h("option", { value: "" }, "Todos os responsáveis"), ctx.responsaveis.map((u) => h("option", { key: u.email, value: u.email }, u.nome))),
      h("button", { className: "crm-btn crm-btn-primary", disabled: rel.linhas.length === 0, "data-testid": "crm-exportar", onClick: exportar }, h(Download, { size: 14 }), " Exportar CSV"),
    ),
    h("div", { className: "crm-summary" }, h("span", null, h("b", null, rel.linhas.length), " registro(s)"), tipo !== "atividades" && h("span", null, "Valor total: ", h("b", null, crmMoeda(rel.linhas.reduce((s, l) => s + (Number(tipo === "negocios" ? l[5] || l[4] : l[4]) || 0), 0))))),
    rel.linhas.length === 0
      ? h("div", { className: "crm-vazio" }, "Nenhum registro no período selecionado.")
      : h("div", { className: "crm-table-wrap" }, h("table", { className: "crm-table" }, h("thead", null, h("tr", null, rel.cab.map((c) => h("th", { key: c }, c)))), h("tbody", null, rel.linhas.slice(0, 100).map((l, i) => h("tr", { key: i }, l.map((c, j) => h("td", { key: j, className: typeof c === "number" ? "crm-num" : "" }, typeof c === "number" ? crmMoeda(c) : String(c)))))))),
    rel.linhas.length > 100 && h("p", { className: "crm-kpi-note" }, "Mostrando 100 linhas; o CSV traz todas."),
  );
}

