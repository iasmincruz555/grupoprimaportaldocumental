/* js/crm/ui-negocios.js — CRM Comercial: formulários, Kanban e lista de negócios. */
/* ---------- campos reutilizáveis: empresa e contato ---------- */
const CRM_EMPRESA_VAZIA = { razaoSocial: "", nomeFantasia: "", cnpj: "", segmento: "", cidade: "", uf: "", site: "", telefone: "" };
const CRM_CONTATO_VAZIO = { nome: "", sobrenome: "", cargo: "", email: "", telefone: "", whatsapp: "" };
function crmNomeEmpresa(e) {
  if (!e) return "—";
  return e.nomeFantasia || e.razaoSocial || "—";
}
function crmNomeContato(c) {
  if (!c) return "—";
  return [c.nome, c.sobrenome].filter(Boolean).join(" ") || "—";
}
function CrmEmpresaCampos({ v, set, ctx, ignorarId, erroCampo, onUsarExistente }) {
  const h = crmH;
  const dup = useMemo(
    () => (v.razaoSocial || v.nomeFantasia || v.cnpj ? crmAcharEmpresaDuplicada(ctx.empresas, v, ignorarId) : null),
    [v.razaoSocial, v.nomeFantasia, v.cnpj, ctx.empresas, ignorarId],
  );
  const upd = (k) => (e) => set({ ...v, [k]: k === "cnpj" ? crmMascararCnpj(e.target.value) : e.target.value });
  return h(
    "div",
    { style: { display: "flex", flexDirection: "column", gap: 10 } },
    dup &&
      h(
        "div",
        { className: "crm-aviso", role: "alert" },
        h(AlertTriangle, { size: 14 }),
        h("span", null, `Já existe uma empresa parecida cadastrada: ${crmNomeEmpresa(dup)}${dup.cnpj ? " (" + crmFormatarCnpj(dup.cnpj) + ")" : ""}.`),
        onUsarExistente && h("button", { type: "button", className: "crm-btn crm-btn-sm", onClick: () => onUsarExistente(dup) }, "Usar esta empresa"),
      ),
    h(
      "div",
      { className: "crm-grid2" },
      h(CrmCampo, { rotulo: "Razão social", erro: erroCampo === "razaoSocial" }, h("input", { className: "crm-input", value: v.razaoSocial, onChange: upd("razaoSocial"), maxLength: 160 })),
      h(CrmCampo, { rotulo: "Nome fantasia" }, h("input", { className: "crm-input", value: v.nomeFantasia, onChange: upd("nomeFantasia"), maxLength: 120 })),
    ),
    h(
      "div",
      { className: "crm-grid2" },
      h(CrmCampo, { rotulo: "CNPJ", erro: erroCampo === "cnpj" }, h("input", { className: "crm-input", value: v.cnpj, onChange: upd("cnpj"), placeholder: "00.000.000/0000-00", inputMode: "numeric" })),
      h(
        CrmCampo,
        { rotulo: "Segmento" },
        h(
          "select",
          { className: "crm-select", value: v.segmento, onChange: upd("segmento") },
          h("option", { value: "" }, "—"),
          ctx.config.listas.segmentos.map((s) => h("option", { key: s, value: s }, s)),
        ),
      ),
    ),
    h(
      "div",
      { className: "crm-grid3" },
      h(CrmCampo, { rotulo: "Cidade" }, h("input", { className: "crm-input", value: v.cidade, onChange: upd("cidade"), maxLength: 80 })),
      h(
        CrmCampo,
        { rotulo: "UF" },
        h(
          "select",
          { className: "crm-select", value: v.uf, onChange: upd("uf") },
          h("option", { value: "" }, "—"),
          CRM_UFS.map((u) => h("option", { key: u, value: u }, u)),
        ),
      ),
      h(CrmCampo, { rotulo: "Telefone" }, h("input", { className: "crm-input", value: v.telefone, onChange: upd("telefone"), inputMode: "tel" })),
    ),
    h(CrmCampo, { rotulo: "Site", erro: erroCampo === "site" }, h("input", { className: "crm-input", value: v.site, onChange: upd("site"), placeholder: "www.empresa.com.br" })),
  );
}
function CrmContatoCampos({ v, set, ctx, empresaId, ignorarId, erroCampo, onUsarExistente }) {
  const h = crmH;
  const dup = useMemo(
    () => (v.email || v.nome ? crmAcharContatoDuplicado(ctx.contatos, { ...v, empresaId }, ignorarId) : null),
    [v.email, v.nome, v.sobrenome, empresaId, ctx.contatos, ignorarId],
  );
  const upd = (k) => (e) => set({ ...v, [k]: e.target.value });
  return h(
    "div",
    { style: { display: "flex", flexDirection: "column", gap: 10 } },
    dup &&
      h(
        "div",
        { className: "crm-aviso", role: "alert" },
        h(AlertTriangle, { size: 14 }),
        h("span", null, `Já existe um contato com estes dados: ${crmNomeContato(dup)}${dup.email ? " (" + dup.email + ")" : ""}.`),
        onUsarExistente && h("button", { type: "button", className: "crm-btn crm-btn-sm", onClick: () => onUsarExistente(dup) }, "Usar este contato"),
      ),
    h(
      "div",
      { className: "crm-grid2" },
      h(CrmCampo, { rotulo: "Nome", erro: erroCampo === "nome" }, h("input", { className: "crm-input", value: v.nome, onChange: upd("nome"), maxLength: 80 })),
      h(CrmCampo, { rotulo: "Sobrenome" }, h("input", { className: "crm-input", value: v.sobrenome, onChange: upd("sobrenome"), maxLength: 80 })),
    ),
    h(
      "div",
      { className: "crm-grid2" },
      h(CrmCampo, { rotulo: "Cargo" }, h("input", { className: "crm-input", value: v.cargo, onChange: upd("cargo"), maxLength: 80 })),
      h(CrmCampo, { rotulo: "E-mail", erro: erroCampo === "email" }, h("input", { className: "crm-input", type: "email", value: v.email, onChange: upd("email") })),
    ),
    h(
      "div",
      { className: "crm-grid2" },
      h(CrmCampo, { rotulo: "Telefone", erro: erroCampo === "telefone" }, h("input", { className: "crm-input", value: v.telefone, onChange: upd("telefone"), inputMode: "tel" })),
      h(CrmCampo, { rotulo: "WhatsApp", erro: erroCampo === "whatsapp" }, h("input", { className: "crm-input", value: v.whatsapp, onChange: upd("whatsapp"), inputMode: "tel" })),
    ),
  );
}
/* ---------- formulário do negócio (criar / editar) ---------- */
function CrmFormNegocio({ ctx, editando, prefill, onClose }) {
  const h = crmH;
  const { config, currentUser, admin } = ctx;
  const funilIni = crmFunilPorId(config, (editando && editando.funilId) || ctx.funilId);
  const [f, setF] = useState(() => ({
    titulo: editando ? editando.titulo || "" : (prefill && prefill.titulo) || "",
    funilId: funilIni.id,
    etapaId: editando ? editando.etapaId : (crmPrimeiraEtapaAberta(funilIni) || {}).id,
    valor: editando && editando.valor != null ? String(editando.valor).replace(".", ",") : "",
    previsao: editando ? editando.previsaoFechamento || "" : "",
    origem: editando ? editando.origem || "" : "",
    tipoOperacao: editando ? editando.tipoOperacao || "" : "",
    observacoes: editando ? editando.observacoes || "" : "",
    etiquetas: editando ? editando.etiquetas || [] : [],
    responsavelEmail: editando ? (editando.responsavel && editando.responsavel.email) || currentUser.email : currentUser.email,
  }));
  const [empresaId, setEmpresaId] = useState(editando ? editando.empresaId || "" : (prefill && prefill.empresaId) || "");
  const [novaEmpresa, setNovaEmpresa] = useState(null); // null = usa existente
  const [buscaEmp, setBuscaEmp] = useState("");
  const [contatos, setContatos] = useState(() => {
    if (editando) {
      const ids = editando.contatosIds && editando.contatosIds.length ? editando.contatosIds : editando.contatoId ? [editando.contatoId] : [];
      return ids.map((id) => ({ k: id, id, principal: id === editando.contatoId }));
    }
    return [];
  });
  const [buscaCon, setBuscaCon] = useState("");
  const [erro, setErro] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const funil = crmFunilPorId(config, f.funilId);
  const empresaSel = ctx.empresaPorId[empresaId] || null;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const empresasFiltradas = useMemo(() => {
    const b = crmNorm(buscaEmp);
    if (b.length < 2 && crmDigitos(buscaEmp).length < 2) return []; // sem lista fixa: as empresas só aparecem quando a pessoa digita a busca
    const lista = ctx.empresas.filter((e) => !e.excluido);
    const r = b ? lista.filter((e) => crmNorm([e.razaoSocial, e.nomeFantasia, e.cnpj].join(" ")).includes(b) || crmDigitos(e.cnpj).includes(crmDigitos(buscaEmp) || "x")) : lista;
    return r.slice(0, 8);
  }, [buscaEmp, ctx.empresas]);
  const contatosFiltrados = useMemo(() => {
    const b = crmNorm(buscaCon);
    const usados = new Set(contatos.filter((c) => c.id).map((c) => c.id));
    let lista = ctx.contatos.filter((c) => !c.excluido && !usados.has(c.id));
    if (empresaId && !novaEmpresa) {
      const daEmpresa = lista.filter((c) => c.empresaId === empresaId);
      if (!b) lista = daEmpresa;
    }
    if (b) lista = lista.filter((c) => crmNorm([c.nome, c.sobrenome, c.email].join(" ")).includes(b));
    return lista.slice(0, 8);
  }, [buscaCon, ctx.contatos, contatos, empresaId, novaEmpresa]);
  function addContatoExistente(c) {
    setContatos((prev) => [...prev, { k: c.id, id: c.id, principal: prev.length === 0 }]);
    setBuscaCon("");
  }
  function addContatoNovo() {
    setContatos((prev) => [...prev, { k: crmUid("novo"), novo: { ...CRM_CONTATO_VAZIO }, principal: prev.length === 0 }]);
  }
  function remContato(k) {
    setContatos((prev) => {
      const r = prev.filter((c) => c.k !== k);
      if (r.length && !r.some((c) => c.principal)) r[0] = { ...r[0], principal: true };
      return r;
    });
  }
  function tornarPrincipal(k) {
    setContatos((prev) => prev.map((c) => ({ ...c, principal: c.k === k })));
  }
  async function enviar(e) {
    e.preventDefault();
    if (salvando) return;
    setErro(null);
    // empresa
    let empresaRef;
    if (novaEmpresa) {
      const ve = crmValidarEmpresa(novaEmpresa);
      if (ve) return setErro(ve);
      const dup = crmAcharEmpresaDuplicada(ctx.empresas, novaEmpresa);
      if (dup) return setErro({ campo: "razaoSocial", msg: `Já existe a empresa “${crmNomeEmpresa(dup)}” cadastrada. Use a empresa existente em vez de criar outra.` });
      empresaRef = { novo: { ...novaEmpresa, cnpj: crmDigitos(novaEmpresa.cnpj), site: crmNormalizarUrl(novaEmpresa.site) } };
    } else if (empresaSel) {
      empresaRef = { id: empresaSel.id };
    } else {
      return setErro({ campo: "empresa", msg: "Escolha uma empresa existente ou cadastre uma nova." });
    }
    // contatos
    const refs = [];
    for (const c of contatos) {
      if (c.id) {
        refs.push({ id: c.id, principal: c.principal });
      } else {
        const vc = crmValidarContato(c.novo);
        if (vc) return setErro({ campo: "contato", msg: vc.msg });
        const dc = crmAcharContatoDuplicado(ctx.contatos, { ...c.novo, empresaId: empresaRef.id || null });
        if (dc) return setErro({ campo: "contato", msg: `O contato “${crmNomeContato(dc)}” já está cadastrado. Selecione-o na lista em vez de criar outro.` });
        refs.push({ novo: { ...c.novo, telefone: crmDigitos(c.novo.telefone), whatsapp: crmDigitos(c.novo.whatsapp) }, principal: c.principal });
      }
    }
    const valor = crmParseValor(f.valor);
    if (Number.isNaN(valor) || (valor != null && valor < 0)) return setErro({ campo: "valor", msg: "O valor estimado não é válido. Use apenas números (ex.: 25.000,00)." });
    setSalvando(true);
    const r = await ctx.ops.salvarNegocioForm({ editando, f: { ...f, valor }, empresa: empresaRef, contatos: refs });
    setSalvando(false);
    if (r && r.ok) onClose(r.negocio);
    else if (r && r.msg) setErro({ campo: "geral", msg: r.msg });
  }
  const eCampo = erro && erro.campo;
  const novoNegocio = !editando;
  return h(
    CrmModal,
    { titulo: editando ? "Editar negócio" : "Novo negócio", sub: editando ? crmNomeEmpresa(ctx.empresaPorId[editando.empresaId]) : "Preencha o que já souber — só a empresa é necessária.", onClose, tamanho: "lg" },
    h(
      "form",
      { onSubmit: enviar, noValidate: true, style: { display: "flex", flexDirection: "column", gap: 14 }, "data-testid": "crm-form-negocio" },
      /* empresa */
      h(
        "div",
        { className: "crm-sec" },
        h("h3", null, "Empresa"),
        novaEmpresa
          ? h(
              React.Fragment,
              null,
              h(CrmEmpresaCampos, {
                v: novaEmpresa,
                set: setNovaEmpresa,
                ctx,
                erroCampo: eCampo,
                onUsarExistente: (e2) => {
                  setEmpresaId(e2.id);
                  setNovaEmpresa(null);
                },
              }),
              h("div", null, h("button", { type: "button", className: "crm-btn crm-btn-sm", onClick: () => setNovaEmpresa(null) }, "Escolher empresa já cadastrada")),
            )
          : empresaSel
            ? h(
                "div",
                { className: "crm-sel-box" },
                h("div", null, h("b", null, crmNomeEmpresa(empresaSel)), h("div", { style: { fontSize: 13, color: "var(--carvao)" } }, [empresaSel.cnpj ? crmFormatarCnpj(empresaSel.cnpj) : null, empresaSel.cidade && empresaSel.uf ? `${empresaSel.cidade}/${empresaSel.uf}` : null].filter(Boolean).join(" · "))),
                h("button", { type: "button", className: "crm-btn crm-btn-sm", onClick: () => setEmpresaId("") }, "Trocar"),
              )
            : h(
                React.Fragment,
                null,
                h("input", { className: "crm-input", placeholder: "Buscar empresa por nome ou CNPJ…", value: buscaEmp, onChange: (e) => setBuscaEmp(e.target.value), "aria-label": "Buscar empresa", "data-testid": "crm-busca-empresa" }),
                empresasFiltradas.length > 0 &&
                  h(
                    "div",
                    { className: "crm-lista-sel" },
                    empresasFiltradas.map((e) =>
                      h("button", { type: "button", key: e.id, onClick: () => { setEmpresaId(e.id); setBuscaEmp(""); } }, h("span", null, crmNomeEmpresa(e)), h("small", null, e.cnpj ? crmFormatarCnpj(e.cnpj) : e.cidade || "")),
                    ),
                  ),
                crmNorm(buscaEmp).length >= 2 && empresasFiltradas.length === 0 && h("small", { style: { color: "var(--carvao)" }, "data-testid": "crm-sem-empresa" }, "Nenhuma empresa encontrada com esse nome ou CNPJ. Se for nova, cadastre abaixo."),
                h("div", null, h("button", { type: "button", className: "crm-btn crm-btn-sm", "data-testid": "crm-nova-empresa", onClick: () => setNovaEmpresa({ ...CRM_EMPRESA_VAZIA, razaoSocial: buscaEmp.trim() }) }, h(Plus, { size: 13 }), " Cadastrar nova empresa")),
              ),
        eCampo === "empresa" && h(CrmErro, { msg: erro.msg }),
      ),
      /* contatos */
      h(
        "div",
        { className: "crm-sec" },
        h("h3", null, "Contatos"),
        contatos.length === 0 && h("div", { style: { fontSize: 13, color: "var(--carvao)" } }, "Nenhum contato vinculado (opcional)."),
        contatos.map((c) => {
          const ex = c.id ? ctx.contatoPorId[c.id] : null;
          return h(
            "div",
            { key: c.k, className: "crm-sel-box", style: c.novo ? { flexDirection: "column", alignItems: "stretch" } : undefined },
            c.novo
              ? h(
                  React.Fragment,
                  null,
                  h(CrmContatoCampos, {
                    v: c.novo,
                    set: (nv) => setContatos((prev) => prev.map((x) => (x.k === c.k ? { ...x, novo: nv } : x))),
                    ctx,
                    empresaId: novaEmpresa ? null : empresaId,
                    erroCampo: eCampo === "contato" ? "nome" : null,
                    onUsarExistente: (d) => setContatos((prev) => prev.map((x) => (x.k === c.k ? { k: d.id, id: d.id, principal: x.principal } : x))),
                  }),
                  h(
                    "div",
                    { style: { display: "flex", gap: 8, justifyContent: "space-between", flexWrap: "wrap" } },
                    h("label", { style: { fontSize: 13, display: "flex", gap: 6, alignItems: "center" } }, h("input", { type: "radio", name: "crm-principal", checked: !!c.principal, onChange: () => tornarPrincipal(c.k) }), "Contato principal"),
                    h("button", { type: "button", className: "crm-btn crm-btn-sm crm-btn-bad", onClick: () => remContato(c.k) }, "Remover"),
                  ),
                )
              : h(
                  React.Fragment,
                  null,
                  h("div", null, h("b", null, crmNomeContato(ex)), h("div", { style: { fontSize: 13, color: "var(--carvao)" } }, [ex && ex.cargo, ex && ex.email].filter(Boolean).join(" · "))),
                  h(
                    "div",
                    { style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" } },
                    h("label", { style: { fontSize: 13, display: "flex", gap: 6, alignItems: "center" } }, h("input", { type: "radio", name: "crm-principal", checked: !!c.principal, onChange: () => tornarPrincipal(c.k) }), "Principal"),
                    h("button", { type: "button", className: "crm-btn crm-btn-sm crm-btn-bad", onClick: () => remContato(c.k) }, "Remover"),
                  ),
                ),
          );
        }),
        eCampo === "contato" && h(CrmErro, { msg: erro.msg }),
        h("input", { className: "crm-input", placeholder: "Buscar contato já cadastrado…", value: buscaCon, onChange: (e) => setBuscaCon(e.target.value), "aria-label": "Buscar contato" }),
        contatosFiltrados.length > 0 &&
          h("div", { className: "crm-lista-sel" }, contatosFiltrados.map((c) => h("button", { type: "button", key: c.id, onClick: () => addContatoExistente(c) }, h("span", null, crmNomeContato(c)), h("small", null, c.email || (ctx.empresaPorId[c.empresaId] ? crmNomeEmpresa(ctx.empresaPorId[c.empresaId]) : ""))))),
        h("div", null, h("button", { type: "button", className: "crm-btn crm-btn-sm", "data-testid": "crm-novo-contato", onClick: addContatoNovo }, h(Plus, { size: 13 }), " Novo contato")),
      ),
      /* negócio */
      h(
        "div",
        { className: "crm-sec" },
        h("h3", null, "Negócio"),
        h(CrmCampo, { rotulo: "Título do negócio", dica: "Se ficar em branco, usamos o nome da empresa." }, h("input", { className: "crm-input", value: f.titulo, onChange: set("titulo"), maxLength: 140, "data-testid": "crm-titulo" })),
        novoNegocio &&
          h(
            "div",
            { className: "crm-grid2" },
            ctx.config.funis.filter((x) => x.ativo !== false).length > 1
              ? h(
                  CrmCampo,
                  { rotulo: "Funil" },
                  h(
                    "select",
                    {
                      className: "crm-select",
                      value: f.funilId,
                      onChange: (e) => {
                        const fn = crmFunilPorId(config, e.target.value);
                        setF({ ...f, funilId: fn.id, etapaId: (crmPrimeiraEtapaAberta(fn) || {}).id });
                      },
                    },
                    ctx.config.funis.filter((x) => x.ativo !== false).map((x) => h("option", { key: x.id, value: x.id }, x.nome)),
                  ),
                )
              : null,
            h(
              CrmCampo,
              { rotulo: "Etapa inicial" },
              h("select", { className: "crm-select", value: f.etapaId, onChange: set("etapaId") }, crmEtapasAbertas(funil).map((et) => h("option", { key: et.id, value: et.id }, et.nome))),
            ),
          ),
        h(
          "div",
          { className: "crm-grid3" },
          h(CrmCampo, { rotulo: "Valor estimado (R$)", erro: eCampo === "valor" }, h("input", { className: "crm-input", value: f.valor, onChange: set("valor"), inputMode: "decimal", placeholder: "0,00", "data-testid": "crm-valor" })),
          h(CrmCampo, { rotulo: "Previsão de fechamento" }, h("input", { className: "crm-input", type: "date", value: f.previsao, onChange: set("previsao") })),
          h(
            "div",
            { className: "crm-field" },
            h("span", null, "Responsável"),
            h("select", { className: "crm-select", value: f.responsavelEmail, onChange: set("responsavelEmail"), "data-testid": "crm-responsavel" }, ctx.destinosResponsavel.map((u) => h("option", { key: u.email, value: u.email }, u.nome))),
          ),
        ),
        h(
          "div",
          { className: "crm-grid2" },
          h(
            CrmCampo,
            { rotulo: "Origem do lead" },
            h("select", { className: "crm-select", value: f.origem, onChange: set("origem") }, h("option", { value: "" }, "—"), config.listas.origens.map((o) => h("option", { key: o, value: o }, o))),
          ),
          h(
            CrmCampo,
            { rotulo: "Tipo de operação" },
            h("select", { className: "crm-select", value: f.tipoOperacao, onChange: set("tipoOperacao") }, h("option", { value: "" }, "—"), config.listas.tiposOperacao.map((o) => h("option", { key: o, value: o }, o))),
          ),
        ),
        config.listas.etiquetas.filter((t) => t.ativo !== false || f.etiquetas.includes(t.id)).length > 0 &&
          h(
            "div",
            { className: "crm-field" },
            h("span", null, "Etiquetas"),
            h(
              "div",
              { className: "crm-etq-sel" },
              config.listas.etiquetas
                .filter((t) => t.ativo !== false || f.etiquetas.includes(t.id))
                .map((t) => {
                  const on = f.etiquetas.includes(t.id);
                  return h("button", { type: "button", key: t.id, className: on ? "on" : "", style: on ? { background: t.cor } : { color: t.cor, borderColor: t.cor }, onClick: () => setF({ ...f, etiquetas: on ? f.etiquetas.filter((x) => x !== t.id) : [...f.etiquetas, t.id] }) }, t.nome);
                }),
            ),
          ),
        h(CrmCampo, { rotulo: "Observações" }, h("textarea", { className: "crm-textarea", value: f.observacoes, onChange: set("observacoes"), maxLength: 2000 })),
        novoNegocio && h("div", { style: { fontSize: 13, color: "var(--carvao)" } }, `Data de criação e usuário (${currentUser.nome}) são registrados automaticamente.`),
      ),
      eCampo && !["empresa", "contato"].includes(eCampo) && h(CrmErro, { msg: erro.msg }),
      h(
        "div",
        { className: "crm-form-actions" },
        h("button", { type: "button", className: "crm-btn", onClick: () => onClose(null) }, "Cancelar"),
        h("button", { type: "submit", className: "crm-btn crm-btn-primary", disabled: salvando, "data-testid": "crm-salvar-negocio" }, salvando ? "Salvando…" : editando ? "Salvar alterações" : "Criar negócio"),
      ),
    ),
  );
}
/* ---------- fechamento: Ganho / Perdido ---------- */
function CrmFechamentoModal({ ctx, negocio, tipo, onClose }) {
  const h = crmH;
  const ganho = tipo === "ganho";
  const [data, setData] = useState(ctx.hoje);
  const [valorFinal, setValorFinal] = useState(negocio.valor != null ? String(negocio.valor).replace(".", ",") : "");
  const [motivoId, setMotivoId] = useState("");
  const [obs, setObs] = useState("");
  const [erro, setErro] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const motivos = ctx.config.motivos.filter((m) => m.ativo !== false);
  async function enviar(e) {
    e.preventDefault();
    if (salvando) return;
    setErro(null);
    if (ganho) {
      if (!data) return setErro("Informe a data de fechamento.");
      const v = crmParseValor(valorFinal);
      if (Number.isNaN(v) || (v != null && v < 0)) return setErro("O valor final não é válido.");
      setSalvando(true);
      const r = await ctx.ops.fecharGanho(negocio, { data, valorFinal: v, obs: obs.trim() });
      setSalvando(false);
      if (r && r.ok) onClose(r.negocio);
    } else {
      const m = motivos.find((x) => x.id === motivoId);
      if (!m) return setErro("Escolha o motivo da perda — ele é obrigatório.");
      if (/^outro/i.test(m.nome) && !obs.trim()) return setErro("Descreva o motivo no campo de observação.");
      setSalvando(true);
      const r = await ctx.ops.fecharPerdido(negocio, { motivo: m.nome, motivoId: m.id, obs: obs.trim(), data });
      setSalvando(false);
      if (r && r.ok) onClose(r.negocio);
    }
  }
  return h(
    CrmModal,
    { titulo: ganho ? "Marcar como ganho" : "Marcar como perdido", sub: `${crmNomeEmpresa(ctx.empresaPorId[negocio.empresaId])} — ${negocio.titulo}`, onClose: () => onClose(null), tamanho: "sm" },
    h(
      "form",
      { onSubmit: enviar, noValidate: true, style: { display: "flex", flexDirection: "column", gap: 12 }, "data-testid": ganho ? "crm-form-ganho" : "crm-form-perdido" },
      ganho
        ? h(
            React.Fragment,
            null,
            h(CrmCampo, { rotulo: "Data de fechamento" }, h("input", { className: "crm-input", type: "date", value: data, max: ctx.hoje, onChange: (e) => setData(e.target.value) })),
            h(CrmCampo, { rotulo: "Valor final (R$)", dica: "Pode ser diferente do valor estimado." }, h("input", { className: "crm-input", value: valorFinal, onChange: (e) => setValorFinal(e.target.value), inputMode: "decimal", "data-testid": "crm-valor-final" })),
          )
        : h(
            CrmCampo,
            { rotulo: "Motivo da perda *" },
            h("select", { className: "crm-select", value: motivoId, onChange: (e) => setMotivoId(e.target.value), "data-testid": "crm-motivo" }, h("option", { value: "" }, "Selecione…"), motivos.map((m) => h("option", { key: m.id, value: m.id }, m.nome))),
          ),
      h(CrmCampo, { rotulo: ganho ? "Observações (opcional)" : "Observação" }, h("textarea", { className: "crm-textarea", value: obs, onChange: (e) => setObs(e.target.value), maxLength: 1000 })),
      ganho && h("div", { className: "crm-aviso info" }, "Depois de ganho, você poderá iniciar a Homologação deste cliente a partir do negócio — nada é criado automaticamente."),
      h(CrmErro, { msg: erro }),
      h(
        "div",
        { className: "crm-form-actions" },
        h("button", { type: "button", className: "crm-btn", onClick: () => onClose(null) }, "Cancelar"),
        h("button", { type: "submit", className: "crm-btn " + (ganho ? "crm-btn-ok" : "crm-btn-bad"), disabled: salvando, "data-testid": "crm-confirmar-fechamento" }, salvando ? "Salvando…" : ganho ? "Confirmar ganho" : "Confirmar perda"),
      ),
    ),
  );
}
/* ---------- filtros ---------- */
function CrmFiltrosPainel({ ctx, filtros, setFiltros, etapasOpcoes, empresasOpcoes }) {
  const h = crmH;
  const set = (k) => (e) => setFiltros({ ...filtros, [k]: e.target.value });
  return h(
    "div",
    { className: "crm-filters", "data-testid": "crm-filtros" },
    ctx.admin &&
      h(CrmCampo, { rotulo: "Responsável" }, h("select", { className: "crm-select", value: filtros.responsavel, onChange: set("responsavel") }, h("option", { value: "" }, "Todos"), ctx.responsaveis.map((u) => h("option", { key: u.email, value: u.email }, u.nome)))),
    h(CrmCampo, { rotulo: "Empresa" }, h("select", { className: "crm-select", value: filtros.empresa || "", onChange: set("empresa") }, h("option", { value: "" }, "Todas"), empresasOpcoes.map((e) => h("option", { key: e.id, value: e.id }, crmNomeEmpresa(e))))),
    h(CrmCampo, { rotulo: "Origem" }, h("select", { className: "crm-select", value: filtros.origem, onChange: set("origem") }, h("option", { value: "" }, "Todas"), ctx.config.listas.origens.map((o) => h("option", { key: o, value: o }, o)))),
    h(CrmCampo, { rotulo: "Etiqueta" }, h("select", { className: "crm-select", value: filtros.etiqueta, onChange: set("etiqueta") }, h("option", { value: "" }, "Todas"), ctx.config.listas.etiquetas.map((t) => h("option", { key: t.id, value: t.id }, t.nome)))),
    h(CrmCampo, { rotulo: "Etapa" }, h("select", { className: "crm-select", value: filtros.etapa, onChange: set("etapa") }, h("option", { value: "" }, "Todas"), etapasOpcoes.map((et) => h("option", { key: et.id, value: et.id }, et.nome)))),
    h(CrmCampo, { rotulo: "Próxima atividade" }, h("select", { className: "crm-select", value: filtros.atividade, onChange: set("atividade") }, h("option", { value: "" }, "Qualquer"), h("option", { value: "atrasada" }, "Atrasada"), h("option", { value: "hoje" }, "Para hoje"), h("option", { value: "futura" }, "Agendada"), h("option", { value: "sem" }, "Sem próxima atividade"))),
    h(CrmCampo, { rotulo: "Valor mínimo" }, h("input", { className: "crm-input", value: filtros.valorMin, onChange: set("valorMin"), inputMode: "decimal", placeholder: "0" })),
    h(CrmCampo, { rotulo: "Valor máximo" }, h("input", { className: "crm-input", value: filtros.valorMax, onChange: set("valorMax"), inputMode: "decimal" })),
    h(CrmCampo, { rotulo: "Previsão de" }, h("input", { className: "crm-input", type: "date", value: filtros.previsaoDe, onChange: set("previsaoDe") })),
    h(CrmCampo, { rotulo: "Previsão até" }, h("input", { className: "crm-input", type: "date", value: filtros.previsaoAte, onChange: set("previsaoAte") })),
    h("div", { style: { display: "flex", alignItems: "flex-end" } }, h("button", { type: "button", className: "crm-btn crm-btn-sm", onClick: () => setFiltros({ ...CRM_FILTROS_VAZIOS, situacao: filtros.situacao, busca: filtros.busca }) }, "Limpar filtros")),
  );
}
/* ---------- cartão do Kanban ---------- */
function CrmCartao({ ctx, n, arrastavel, onDragStart, onDragEnd, onMover, etapasMover }) {
  const h = crmH;
  const emp = ctx.empresaPorId[n.empresaId];
  const con = ctx.contatoPorId[n.contatoId];
  const sit = n.status === "aberto" ? ctx.proxima[n.id] : null;
  const parado = n.status === "aberto" ? crmDiasSemMovimentacao(n, ctx.hoje) : 0;
  return h(
    "div",
    {
      className: "crm-card",
      role: "button",
      tabIndex: 0,
      draggable: !!arrastavel,
      "data-testid": "crm-cartao",
      "data-id": n.id,
      onDragStart: (e) => {
        e.dataTransfer.setData("text/plain", n.id);
        e.dataTransfer.effectAllowed = "move";
        onDragStart && onDragStart(n);
      },
      onDragEnd: () => onDragEnd && onDragEnd(),
      onClick: () => ctx.abrirNegocio(n.id),
      onKeyDown: (e) => {
        if (e.key === "Enter") ctx.abrirNegocio(n.id);
      },
    },
    h("div", { className: "crm-card-emp" }, crmNomeEmpresa(emp)),
    n.titulo && n.titulo !== crmNomeEmpresa(emp) ? h("div", { className: "crm-card-tit" }, n.titulo) : null,
    h(CrmEtiquetas, { ids: n.etiquetas, etiquetas: ctx.config.listas.etiquetas }),
    h("div", { className: "crm-card-linha" }, h("span", { className: "crm-card-valor" }, n.valor != null ? crmMoeda(n.status === "ganho" && n.valorFinal != null ? n.valorFinal : n.valor) : "Sem valor"), h(CrmAvatar, { nome: n.responsavel && n.responsavel.nome })),
    con ? h("div", { className: "crm-card-linha" }, h("span", null, crmNomeContato(con) + (con.cargo ? " · " + con.cargo : ""))) : null,
    n.status === "aberto" && sit ? h("div", null, h(CrmIndicadorAtividade, { situacao: sit })) : null,
    n.status === "aberto" && parado >= CRM_DIAS_PARADO_PADRAO ? h("div", { className: "crm-parado", title: "Sem movimentação" }, h(Clock, { size: 11 }), `Parado há ${parado} dias`) : null,
    n.status !== "aberto" ? h("div", { className: "crm-card-fechado", style: { color: n.status === "ganho" ? "var(--crm-ok)" : "var(--crm-bad)" } }, (n.status === "ganho" ? "Ganho em " : "Perdido em ") + crmDataBr(n.dataConclusao) + (n.status === "perdido" && n.motivoPerda ? " · " + n.motivoPerda.motivo : "")) : null,
    n.previsaoFechamento && n.status === "aberto" ? h("div", { className: "crm-parado" }, h(Calendar, { size: 11 }), "Previsão " + crmDataBr(n.previsaoFechamento)) : null,
    onMover && n.status === "aberto"
      ? h(
          "select",
          { className: "crm-select crm-card-mover", "aria-label": "Mover para etapa", value: "", onClick: (e) => e.stopPropagation(), onChange: (e) => e.target.value && onMover(n, e.target.value) },
          h("option", { value: "" }, "Mover para…"),
          etapasMover.filter((et) => et.id !== n.etapaId).map((et) => h("option", { key: et.id, value: et.id }, et.nome)),
        )
      : null,
  );
}
/* ---------- Kanban ---------- */
function CrmKanban({ ctx, funil, negocios }) {
  const h = crmH;
  const [arrastando, setArrastando] = useState(null);
  const [sobre, setSobre] = useState(null);
  const limite = crmSomarDias(ctx.hoje, -30);
  const etapasAbertas = crmEtapas(funil, { inativas: true }).filter((e) => !e.tipo && (e.ativa !== false || negocios.some((n) => n.status === "aberto" && n.etapaId === e.id)));
  const etapaGanho = crmEtapaGanho(funil);
  const etapaPerdido = crmEtapaPerdido(funil);
  const colunas = [
    ...etapasAbertas.map((e) => ({ etapa: e, itens: negocios.filter((n) => n.status === "aberto" && n.etapaId === e.id) })),
    ...(etapaGanho ? [{ etapa: etapaGanho, itens: negocios.filter((n) => n.status === "ganho" && String(n.dataConclusao || "") >= limite), nota: "últimos 30 dias" }] : []),
    ...(etapaPerdido ? [{ etapa: etapaPerdido, itens: negocios.filter((n) => n.status === "perdido" && String(n.dataConclusao || "") >= limite), nota: "últimos 30 dias" }] : []),
  ];
  function soltar(col) {
    const n = arrastando;
    setArrastando(null);
    setSobre(null);
    if (!n) return;
    ctx.moverPara(n, col.etapa);
  }
  const mover = (n, etapaId) => ctx.moverPara(n, crmEtapaPorId(funil, etapaId));
  return h(
    "div",
    { className: "crm-board", "data-testid": "crm-kanban" },
    colunas.map((col) => {
      const total = col.itens.reduce((s, n) => s + (Number(n.status === "ganho" && n.valorFinal != null ? n.valorFinal : n.valor) || 0), 0);
      const cls = "crm-col" + (col.etapa.tipo ? " " + col.etapa.tipo : "") + (col.etapa.ativa === false ? " inativa" : "") + (sobre === col.etapa.id ? " over" : "");
      return h(
        "div",
        {
          key: col.etapa.id,
          className: cls,
          "data-testid": "crm-coluna",
          "data-etapa": col.etapa.id,
          onDragOver: (e) => {
            if (arrastando) {
              e.preventDefault();
              if (sobre !== col.etapa.id) setSobre(col.etapa.id);
            }
          },
          onDragLeave: (e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setSobre(null);
          },
          onDrop: (e) => {
            e.preventDefault();
            soltar(col);
          },
        },
        h(
          "div",
          { className: "crm-col-head" },
          h("div", { className: "crm-col-title" }, h("span", null, col.etapa.nome + (col.etapa.ativa === false ? " (desativada)" : "")), h("span", { className: "crm-pill" }, col.itens.length)),
          h("div", { className: "crm-col-sub" }, crmMoeda(total) + (col.nota ? " · " + col.nota : "")),
        ),
        h(
          "div",
          { className: "crm-col-body" },
          col.itens.length === 0 && h("div", { className: "crm-col-vazio" }, col.etapa.tipo ? "Nenhum negócio" : "Arraste um negócio para cá"),
          col.itens.map((n) =>
            h(CrmCartao, {
              key: n.id,
              ctx,
              n,
              arrastavel: n.status === "aberto" || ctx.admin,
              onDragStart: setArrastando,
              onDragEnd: () => {
                setArrastando(null);
                setSobre(null);
              },
              onMover: mover,
              etapasMover: crmEtapas(funil),
            }),
          ),
        ),
      );
    }),
  );
}
/* ---------- lista de negócios ---------- */
function CrmListaNegocios({ ctx, funil, negocios }) {
  const h = crmH;
  const [ord, setOrd] = useState({ k: "criadoEm", dir: -1 });
  const valorOrd = (n, k) => {
    switch (k) {
      case "empresa": return crmNorm(crmNomeEmpresa(ctx.empresaPorId[n.empresaId]));
      case "titulo": return crmNorm(n.titulo);
      case "etapa": return n.status === "aberto" ? crmNomeEtapa(ctx.config, n.funilId, n.etapaId) : n.status;
      case "valor": return Number(n.valor) || 0;
      case "responsavel": return crmNorm(n.responsavel && n.responsavel.nome);
      case "previsao": return n.previsaoFechamento || "9999";
      case "criadoEm": return n.criadoEm || "";
      default: return "";
    }
  };
  const lista = negocios.slice().sort((a, b) => {
    const va = valorOrd(a, ord.k);
    const vb = valorOrd(b, ord.k);
    return (va < vb ? -1 : va > vb ? 1 : 0) * ord.dir;
  });
  const th = (k, rotulo, cls) => h("th", { className: "ord " + (cls || ""), onClick: () => setOrd(ord.k === k ? { k, dir: -ord.dir } : { k, dir: 1 }), "aria-sort": ord.k === k ? (ord.dir === 1 ? "ascending" : "descending") : "none" }, rotulo + (ord.k === k ? (ord.dir === 1 ? " ▲" : " ▼") : ""));
  if (lista.length === 0) return h("div", { className: "crm-vazio" }, "Nenhum negócio encontrado com estes filtros.");
  return h(
    "div",
    { className: "crm-table-wrap", "data-testid": "crm-lista" },
    h(
      "table",
      { className: "crm-table" },
      h("thead", null, h("tr", null, th("empresa", "Empresa"), th("titulo", "Negócio"), th("etapa", "Etapa"), th("valor", "Valor", "crm-num"), th("responsavel", "Responsável"), th("previsao", "Previsão"), h("th", null, "Próxima atividade"), th("criadoEm", "Criado em"))),
      h(
        "tbody",
        null,
        lista.map((n) => {
          const sit = n.status === "aberto" ? ctx.proxima[n.id] : null;
          return h(
            "tr",
            { key: n.id, className: "clicavel", onClick: () => ctx.abrirNegocio(n.id), "data-testid": "crm-linha-negocio" },
            h("td", null, h("b", null, crmNomeEmpresa(ctx.empresaPorId[n.empresaId]))),
            h("td", null, n.titulo),
            h("td", null, h("span", { className: "crm-pill " + (n.status === "aberto" ? "aberto" : n.status) }, n.status === "aberto" ? crmNomeEtapa(ctx.config, n.funilId, n.etapaId) : n.status === "ganho" ? "Ganho" : "Perdido")),
            h("td", { className: "crm-num" }, n.valor != null ? crmMoeda(n.status === "ganho" && n.valorFinal != null ? n.valorFinal : n.valor) : "—"),
            h("td", null, n.responsavel ? n.responsavel.nome : "—"),
            h("td", null, crmDataBr(n.previsaoFechamento)),
            h("td", null, sit ? h(CrmIndicadorAtividade, { situacao: sit, compacto: true }) : "—"),
            h("td", null, crmDataBr(n.criadoEm)),
          );
        }),
      ),
    ),
  );
}

