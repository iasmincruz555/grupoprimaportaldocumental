/* js/viagens/solicitacao-e-acoes.js — Viagens e Despesas: assistente de solicitação e ações. */
/* ---------- Assistente de nova viagem / edição ---------- */
const VG_PASSOS = ["Dados da viagem", "Orçamento", "Adiantamento e anexos", "Revisão e envio"];
/** Janela exibida ao clicar em "Enviar para aprovação": pede o e-mail do gestor que
 *  receberá a planilha preenchida. Primeiro e-mail = destinatário; demais = cópia. */
function VgEnviarGestorModal({ me, ocupado, erro, onCancelar, onConfirmar }) {
  const [emails, setEmails] = useState(me.gestorEmail || "");
  const [mensagem, setMensagem] = useState("");
  const [erroLocal, setErroLocal] = useState(null);
  function submeter(ev) {
    ev.preventDefault();
    const r = finNormalizarEmails(emails);
    if (r.lista.length === 0) return setErroLocal("Informe o e-mail do gestor.");
    if (r.invalido) return setErroLocal(`E-mail inválido: ${r.invalido}`);
    if (r.lista.length > 10) return setErroLocal("Informe no máximo 10 e-mails.");
    setErroLocal(null);
    onConfirmar({ emails: r.texto, mensagem: mensagem.trim() });
  }
  return vgEl(
    FinModal,
    { titulo: "Enviar para aprovação", subtitulo: "A planilha preenchida será enviada por e-mail ao gestor", icon: vgEl(Send, { size: 16 }), onClose: ocupado ? () => {} : onCancelar },
    vgEl(
      "form",
      { onSubmit: submeter, "data-testid": "vg-modal-gestor" },
      vgEl(FinErro, { erro: erroLocal || erro }),
      vgEl(FinCampo, { rotulo: "E-mail do gestor", dica: me.gestorNome ? ` (gestor cadastrado: ${me.gestorNome})` : "" },
        vgEl("input", { type: "text", value: emails, onChange: (e) => setEmails(e.target.value), placeholder: "gestor@grupoprimalog.com.br", autoFocus: true, "data-testid": "vg-gestor-emails" })),
      vgEl("p", { className: "vg-muted" }, "Para mais de um e-mail, separe com ponto e vírgula (;). O primeiro recebe a solicitação e os demais ficam em cópia."),
      vgEl(FinCampo, { rotulo: "Mensagem ao gestor", dica: " (opcional)" },
        vgEl("textarea", { value: mensagem, onChange: (e) => setMensagem(e.target.value), maxLength: 2000, placeholder: "Ex.: Segue a solicitação da viagem para aprovação." })),
      vgEl(FinAcoesForm, { onCancel: onCancelar, ocupado, rotuloOk: "Enviar para aprovação", rotuloOcupado: "Enviando..." }),
    ),
  );
}
function VgWizard({ me, viagemId, onCancelar, onConcluido, onNotify, onView }) {
  const [passo, setPasso] = useState(0);
  const [form, setForm] = useState(vgFormVazio());
  const [id, setId] = useState(viagemId || null);
  const [anexos, setAnexos] = useState([]);
  const [motivoDevolucao, setMotivoDevolucao] = useState("");
  const [carregando, setCarregando] = useState(!!viagemId);
  const [erro, setErro] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [salvoEm, setSalvoEm] = useState(null);
  const [avisosImport, setAvisosImport] = useState([]);
  const [modalGestor, setModalGestor] = useState(false);
  useEffect(() => {
    if (!viagemId) return;
    let vivo = true;
    vgApi("GET", "/viagens/" + encodeURIComponent(viagemId))
      .then((r) => {
        if (!vivo) return;
        setForm(vgFormDaViagem(r.viagem));
        setAnexos(r.anexos || []);
        const dev = (r.aprovacoes || []).filter((a) => a.decisao === "devolvida").pop();
        if (r.viagem.status === "devolvida" && dev) setMotivoDevolucao(dev.motivo);
        setCarregando(false);
      })
      .catch((e) => { if (vivo) { setErro(e.message); setCarregando(false); } });
    return () => { vivo = false; };
  }, [viagemId]);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setItem = (i, k, v) => setForm((f) => ({ ...f, orcamento: f.orcamento.map((o, j) => (j === i ? { ...o, [k]: v } : o)) }));
  const total = vgTotalOrcamento(form);
  const dias = vgDias(form.dataSaida, form.dataRetorno);
  /** Salva o rascunho (cria na primeira vez). Devolve o id. */
  async function salvarRascunho() {
    const p = vgFormParaPayload(form);
    if (!p.ok) throw new Error(p.erro);
    if (!id) {
      const r = await vgApi("POST", "/viagens", { corpo: p.dados });
      setId(r.viagem.id);
      setSalvoEm(new Date());
      return r.viagem.id;
    }
    await vgApi("POST", `/viagens/${encodeURIComponent(id)}/acoes/salvar_rascunho`, { corpo: p.dados });
    setSalvoEm(new Date());
    return id;
  }
  async function proximo() {
    const e = vgValidarPasso(passo === 0 ? 1 : passo === 1 ? 2 : 3, form);
    if (e) return setErro(e);
    setErro(null); setOcupado(true);
    try {
      await salvarRascunho();
      setPasso((p) => Math.min(3, p + 1));
    } catch (err) { setErro(err.message); }
    setOcupado(false);
  }
  async function salvarESair() {
    setErro(null); setOcupado(true);
    try { await salvarRascunho(); onNotify?.("Rascunho salvo.", "info"); onConcluido(null); }
    catch (err) { setErro(err.message); setOcupado(false); }
  }
  // 1º clique: valida e abre a janela do e-mail do gestor.
  function enviar() {
    const e = vgValidarPasso(3, form);
    if (e) return setErro(e);
    const p = vgFormParaPayload(form);
    if (!p.ok) return setErro(p.erro);
    setErro(null); setModalGestor(true);
  }
  // 2º passo: envia para aprovação e manda a planilha preenchida ao e-mail informado.
  async function confirmarEnvio({ emails, mensagem }) {
    const p = vgFormParaPayload(form);
    if (!p.ok) { setModalGestor(false); return setErro(p.erro); }
    setErro(null); setOcupado(true);
    let vid;
    try {
      vid = await salvarRascunho();
      await vgApi("POST", `/viagens/${encodeURIComponent(vid)}/acoes/enviar`, { corpo: p.dados });
    } catch (err) { setErro(err.message); setOcupado(false); return; }
    try {
      await vgApi("POST", `/viagens/${encodeURIComponent(vid)}/enviar-planilha-email`, { corpo: { emails, mensagem } });
      onNotify?.("Solicitação enviada para aprovação e planilha enviada por e-mail ao gestor.", "info");
    } catch (err) {
      onNotify?.(`Solicitação enviada para aprovação, mas o e-mail não saiu: ${err.message}`, "error");
    }
    setModalGestor(false);
    onConcluido(vid);
  }
  async function exportarTela() {
    setErro(null);
    try {
      const { blob, nome } = await vgApi("POST", "/planilha.xlsx", { corpo: { dados: vgFormParaPlanilha(form) }, blob: true });
      await entregaArquivo(blob, nome || "Viagens e Despesas - Planilha.xlsx");
    } catch (e) { setErro(e.message); }
  }
  async function importarPlanilha(arq) {
    setErro(null);
    try {
      const bytes = await vgLerArquivoPlanilha(arq);
      const r = vgLerSolicitacao(vgAbaDaPlanilha(bytes, VG_ABA_SOLIC, 0), me);
      const temDados = form.motivo || form.cliente || form.destinoCidade || form.dataSaida || form.adiantamento || form.orcamento.some((o) => o.categoria || o.descricao || o.valor);
      if (temDados && !window.confirm("Importar a planilha substitui o que já está preenchido nesta solicitação. Continuar?")) return;
      setForm(r.form); setPasso(0); setAvisosImport(r.avisos);
      onNotify?.(`Planilha importada (${r.itens} item(ns) no orçamento). Revise os dados e continue.`, "info");
    } catch (e) { setErro(e.message); }
  }
  if (carregando) return vgEl("div", { className: "empty-state" }, "Carregando...");
  const campo = (rotulo, el, dica) => vgEl(FinCampo, { rotulo, dica }, el);
  return vgEl(
    "div",
    { className: "vg-wizard", "data-testid": "vg-wizard" },
    vgEl("button", { type: "button", className: "link-btn vg-voltar", onClick: onCancelar }, vgEl(ArrowLeft, { size: 14 }), " Voltar"),
    vgEl("h2", { className: "vg-h2" }, viagemId ? "Editar solicitação de viagem" : "Nova viagem"),
    vgEl(VgPlanilhaBarra, { onModelo: () => vgBaixarBlob("/modelo.xlsx", "Modelo - Viagens e Despesas.xlsx", onNotify), onExportar: exportarTela, onImportar: importarPlanilha, ocupado }),
    avisosImport.length > 0 && vgEl("div", { className: "vg-aviso-import", "data-testid": "vg-aviso-import" }, vgEl("strong", null, "Planilha importada — confira antes de continuar:"), vgEl("ul", null, avisosImport.map((a, i) => vgEl("li", { key: i }, a)))),
    vgEl("ol", { className: "vg-steps" }, VG_PASSOS.map((n, i) => vgEl("li", { key: n, className: "vg-step" + (i === passo ? " ativo" : i < passo ? " feito" : "") }, vgEl("span", { className: "vg-step-n" }, i < passo ? vgEl(CheckCircle2, { size: 12 }) : i + 1), vgEl("span", { className: "vg-step-t" }, n)))),
    motivoDevolucao && vgEl("div", { className: "vg-aviso-devolucao" }, vgEl(AlertTriangle, { size: 15 }), vgEl("div", null, vgEl("strong", null, "O gestor pediu ajustes: "), motivoDevolucao)),
    vgEl(FinErro, { erro }),
    modalGestor && vgEl(VgEnviarGestorModal, { me, ocupado, erro, onCancelar: () => { setModalGestor(false); setErro(null); }, onConfirmar: confirmarEnvio }),
    passo === 0 && vgEl(
      "div",
      { className: "vg-form-grid" },
      campo("Motivo da viagem", vgEl("input", { value: form.motivo, onChange: (e) => set("motivo", e.target.value), maxLength: 500, placeholder: "Ex.: Implantação, visita técnica, treinamento" })),
      campo("Cliente / projeto", vgEl("input", { value: form.cliente, onChange: (e) => set("cliente", e.target.value), maxLength: 200 })),
      campo("Cidade de destino", vgEl("input", { value: form.destinoCidade, onChange: (e) => set("destinoCidade", e.target.value), maxLength: 120 })),
      campo("UF", vgEl("select", { value: form.destinoUF, onChange: (e) => set("destinoUF", e.target.value) }, vgEl("option", { value: "" }, "Selecione"), (me.ufs || []).map((u) => vgEl("option", { key: u, value: u }, u)))),
      campo("Data de saída", vgEl("input", { type: "date", value: form.dataSaida, onChange: (e) => set("dataSaida", e.target.value) })),
      campo("Data de retorno", vgEl("input", { type: "date", value: form.dataRetorno, min: form.dataSaida || undefined, onChange: (e) => set("dataRetorno", e.target.value) })),
      campo("Quantidade de dias", vgEl("input", { value: dias ? `${dias} dia${dias > 1 ? "s" : ""}` : "—", readOnly: true, className: "vg-readonly", "data-testid": "vg-dias" }), " (calculado)"),
      vgEl("div", { className: "vg-span2" }, campo("Roteiro", vgEl("textarea", { value: form.roteiro, onChange: (e) => set("roteiro", e.target.value), placeholder: "Trechos, horários, deslocamentos previstos" }), " (opcional)")),
      vgEl("div", { className: "vg-span2" }, campo("Observações", vgEl("textarea", { value: form.observacoes, onChange: (e) => set("observacoes", e.target.value) }), " (opcional)")),
    ),
    passo === 1 && vgEl(
      "div",
      null,
      vgEl("p", { className: "vg-muted" }, "Liste o que você prevê gastar na viagem. Esse é o orçamento que o gestor vai aprovar."),
      vgEl("div", { className: "vg-orc-head" }, ["Item", "Categoria", "Valor estimado", "Descrição", "Observação", ""].map((t, i) => vgEl("span", { key: i }, t))),
      form.orcamento.map((o, i) =>
        vgEl(
          "div",
          { key: o.id, className: "vg-orc-row", "data-testid": "vg-orc-row" },
          vgEl("span", { className: "vg-orc-n" }, i + 1),
          vgEl("select", { value: o.categoria, onChange: (e) => setItem(i, "categoria", e.target.value), "aria-label": "Categoria" }, vgEl("option", { value: "" }, "Categoria"), (me.categorias || []).map((c) => vgEl("option", { key: c, value: c }, c))),
          vgEl(VgMoneyInput, { value: o.valor, onChange: (v) => setItem(i, "valor", v), "aria-label": "Valor estimado" }),
          vgEl("input", { value: o.descricao, onChange: (e) => setItem(i, "descricao", e.target.value), placeholder: "Descrição", "aria-label": "Descrição", maxLength: 300 }),
          vgEl("input", { value: o.observacao, onChange: (e) => setItem(i, "observacao", e.target.value), placeholder: "Observação", "aria-label": "Observação", maxLength: 500 }),
          vgEl("button", { type: "button", className: "vg-orc-x", "aria-label": "Remover item", disabled: form.orcamento.length === 1, onClick: () => setForm((f) => ({ ...f, orcamento: f.orcamento.filter((_, j) => j !== i) })) }, vgEl(Trash2, { size: 14 })),
        ),
      ),
      vgEl("button", { type: "button", className: "mini-download-btn vg-add", onClick: () => setForm((f) => ({ ...f, orcamento: [...f.orcamento, { id: vgIdLocal("o"), categoria: "", descricao: "", valor: "", observacao: "" }] })), "data-testid": "vg-add-item" }, vgEl(Plus, { size: 13 }), " Adicionar item"),
      vgEl("div", { className: "vg-total-linha" }, vgEl("span", null, "TOTAL ESTIMADO"), vgEl("strong", { "data-testid": "vg-total" }, vgBRL(total))),
    ),
    passo === 2 && vgEl(
      "div",
      null,
      vgEl("div", { className: "vg-form-grid" },
        campo("Valor total estimado", vgEl("input", { value: vgBRL(total), readOnly: true, className: "vg-readonly" })),
        campo("Adiantamento solicitado", vgEl(VgMoneyInput, { value: form.adiantamento, onChange: (v) => set("adiantamento", v) }), " (opcional — é separado do total)"),
        campo("Saldo anterior", vgEl(VgMoneyInput, { value: form.saldoAnterior, onChange: (v) => set("saldoAnterior", v) }), " (se houver valor pendente de outra viagem)"),
      ),
      vgEl("h4", { className: "vg-h4" }, "Documentos do orçamento (opcional)"),
      vgEl("p", { className: "vg-muted" }, "Anexe cotações, propostas ou outros documentos que justifiquem o orçamento. PDF, JPG ou PNG, até 8 MB cada."),
      id
        ? vgEl(VgAnexos, { viagemId: id, tipo: "orcamento", anexos, editavel: true, onAnexado: (a) => setAnexos((l) => [...l, a]), onRemovido: (a) => setAnexos((l) => l.filter((x) => x.id !== a.id)), onView, onNotify })
        : vgEl("p", { className: "vg-muted" }, "Os anexos ficam disponíveis assim que o rascunho for salvo."),
    ),
    passo === 3 && vgEl(
      "div",
      { className: "vg-revisao", "data-testid": "vg-revisao" },
      vgEl("p", { className: "vg-muted" }, "Confira os dados antes de enviar. Depois de enviada, a solicitação só pode ser alterada se o gestor devolvê-la para ajuste."),
      vgEl("dl", { className: "vg-dl" },
        [["Motivo", form.motivo], ["Cliente / projeto", form.cliente], ["Destino", `${form.destinoCidade}/${form.destinoUF}`], ["Período", `${vgDataBR(form.dataSaida)} a ${vgDataBR(form.dataRetorno)} (${dias} dia${dias > 1 ? "s" : ""})`], ["Total estimado", vgBRL(total)], ["Adiantamento solicitado", vgBRL(vgParseMoney(form.adiantamento) || 0)], ["Anexos do orçamento", String(anexos.filter((a) => a.tipo === "orcamento").length)]]
          .map(([k, v]) => vgEl(React.Fragment, { key: k }, vgEl("dt", null, k), vgEl("dd", null, v)))),
      vgEl("table", { className: "company-table vg-mini-table" }, vgEl("thead", null, vgEl("tr", null, ["Item", "Categoria", "Descrição", "Valor"].map((t) => vgEl("th", { key: t }, t)))), vgEl("tbody", null, form.orcamento.filter((o) => o.categoria || o.valor).map((o, i) => vgEl("tr", { key: o.id }, vgEl("td", null, i + 1), vgEl("td", null, o.categoria), vgEl("td", null, o.descricao), vgEl("td", { className: "mono" }, vgBRL(vgParseMoney(o.valor) || 0)))))),
    ),
    vgEl(
      "div",
      { className: "vg-wizard-acoes" },
      vgEl("button", { type: "button", className: "filters-clear-btn", style: { flex: "none" }, onClick: salvarESair, disabled: ocupado }, "Salvar rascunho e sair"),
      salvoEm && vgEl("span", { className: "vg-muted" }, "Salvo às " + salvoEm.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })),
      vgEl("span", { style: { flex: 1 } }),
      passo === 3 && vgEl("span", { className: "vg-muted", "data-testid": "vg-aviso-email-gestor" }, "Ao enviar, você informa o(s) e-mail(s) do gestor."),
      passo > 0 && vgEl("button", { type: "button", className: "filters-clear-btn", style: { flex: "none" }, onClick: () => { setErro(null); setPasso(passo - 1); }, disabled: ocupado }, "Voltar"),
      passo < 3 && vgEl("button", { type: "button", className: "doc-download-btn", onClick: proximo, disabled: ocupado, "data-testid": "vg-proximo" }, ocupado ? "Salvando..." : "Continuar"),
      passo === 3 && vgEl("button", { type: "button", className: "doc-download-btn vg-enviar", onClick: enviar, disabled: ocupado, "data-testid": "vg-enviar" }, ocupado ? "Enviando..." : "Enviar para aprovação"),
    ),
  );
}

/* ---------- configuração dos modais de ação (compartilhada entre lista e detalhe) ---------- */
function vgConfigModalAcao(v, acao) {
  const sub = `${v.consultorNome} · ${vgDestino(v)}`;
  const mapa = {
    aprovar: { titulo: "Aprovar solicitação", rotuloOk: "Aprovar", aviso: v.adiantamentoSolicitado > 0 ? `O adiantamento de ${vgBRL(v.adiantamentoSolicitado)} será encaminhado ao Financeiro.` : undefined },
    devolver: { titulo: "Devolver para ajuste", rotuloOk: "Devolver", motivo: true, motivoObrigatorio: true, motivoRotulo: "O que precisa ser ajustado?" },
    reprovar: { titulo: "Reprovar solicitação", rotuloOk: "Reprovar", motivo: true, motivoObrigatorio: true },
    aprovar_prestacao: { titulo: "Aprovar prestação de contas", rotuloOk: "Aprovar prestação" },
    solicitar_ajuste: { titulo: "Solicitar ajuste na prestação", rotuloOk: "Solicitar ajuste", motivo: true, motivoObrigatorio: true, motivoRotulo: "O que precisa ser corrigido?" },
    cancelar: { titulo: "Cancelar viagem", rotuloOk: "Cancelar viagem", motivo: true, motivoRotulo: "Motivo do cancelamento", aviso: "Esta ação não pode ser desfeita." },
    registrar_adiantamento: { titulo: "Registrar adiantamento pago", rotuloOk: "Registrar", valor: true, valorRotulo: "Valor pago ao consultor", valorInicial: v.adiantamentoSolicitado, motivo: true, motivoRotulo: "Observação" },
    registrar_acerto: { titulo: "Registrar acerto financeiro", rotuloOk: "Registrar acerto", motivo: true, motivoRotulo: "Observação (ex.: data do depósito/devolução)" },
  };
  return mapa[acao] ? { ...mapa[acao], subtitulo: sub } : null;
}
const VG_MSG_ACAO = {
  aprovar: "Viagem aprovada.", devolver: "Solicitação devolvida para ajuste.", reprovar: "Solicitação reprovada.", aprovar_prestacao: "Prestação aprovada.",
  solicitar_ajuste: "Ajuste solicitado ao consultor.", cancelar: "Viagem cancelada.", registrar_adiantamento: "Adiantamento registrado.", registrar_acerto: "Acerto financeiro registrado.",
  enviar_prestacao: "Prestação de contas enviada para análise.", salvar_prestacao: "Prestação salva.",
};

/* ---------- Prestação de contas (dentro da mesma viagem) ---------- */
function vgItensDaViagem(v) {
  const base = v.prestacao && v.prestacao.itens ? v.prestacao.itens : (v.orcamento || []).map((o) => ({ id: vgIdLocal("p"), origemId: o.id, extra: false, categoria: o.categoria, descricao: o.descricao, valorEstimado: o.valorEstimado, valorRealizado: 0, observacao: "" }));
  return base.map((i) => ({ id: i.id, origemId: i.origemId || null, extra: !!i.extra, categoria: i.categoria, descricao: i.descricao || "", estimado: i.valorEstimado || 0, realizado: vgMoneyInput(i.valorRealizado), observacao: i.observacao || "" }));
}
function vgPayloadPrestacao(itens, declaracao) {
  const out = [];
  for (let i = 0; i < itens.length; i++) {
    const it = itens[i];
    const v = vgParseMoney(it.realizado);
    if (v === null) return { ok: false, erro: `Despesa ${i + 1} (${it.categoria || "sem categoria"}): valor realizado inválido.` };
    if (!it.categoria) return { ok: false, erro: `Despesa ${i + 1}: escolha a categoria.` };
    out.push({ id: it.id, origemId: it.origemId || undefined, categoria: it.categoria, descricao: it.descricao, valorRealizado: v, observacao: it.observacao });
  }
  return { ok: true, corpo: { itens: out, declaracao: !!declaracao } };
}
function VgPrestacao({ viagem, anexos, editavel, me, onAtualizou, onAnexosChange, onNotify, onView }) {
  const [itens, setItens] = useState(() => vgItensDaViagem(viagem));
  const [declaracao, setDeclaracao] = useState(!!(viagem.prestacao && viagem.prestacao.declaracao));
  const [erro, setErro] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [novaCat, setNovaCat] = useState("");
  const [novaDesc, setNovaDesc] = useState("");
  const [avisosImport, setAvisosImport] = useState([]);
  const setIt = (i, k, v) => setItens((l) => l.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const totais = editavel
    ? vgCalcTotais(viagem.totalEstimado, itens.map((i) => ({ valorRealizado: vgParseMoney(i.realizado) || 0 })), viagem.adiantamentoRecebido)
    : viagem.totais;
  async function salvar(silencioso) {
    const p = vgPayloadPrestacao(itens, declaracao);
    if (!p.ok) throw new Error(p.erro);
    const r = await vgApi("POST", `/viagens/${encodeURIComponent(viagem.id)}/acoes/salvar_prestacao`, { corpo: p.corpo });
    if (!silencioso) onNotify?.(VG_MSG_ACAO.salvar_prestacao, "info");
    onAtualizou?.(r.viagem);
    return r.viagem;
  }
  async function clicarSalvar() {
    setErro(null); setOcupado(true);
    try { await salvar(false); } catch (e) { setErro(e.message); }
    setOcupado(false);
  }
  async function enviar() {
    if (!declaracao) return setErro("Marque a declaração para enviar a prestação de contas.");
    const p = vgPayloadPrestacao(itens, declaracao);
    if (!p.ok) return setErro(p.erro);
    setErro(null); setOcupado(true);
    try {
      await vgApi("POST", `/viagens/${encodeURIComponent(viagem.id)}/acoes/enviar_prestacao`, { corpo: p.corpo });
      onNotify?.(VG_MSG_ACAO.enviar_prestacao, "info");
      onAtualizou?.(null);
    } catch (e) { setErro(e.message); setOcupado(false); }
  }
  function adicionarExtra() {
    if (!novaCat) return setErro("Escolha a categoria da despesa extra.");
    setErro(null);
    setItens((l) => [...l, { id: vgIdLocal("p"), origemId: null, extra: true, categoria: novaCat, descricao: novaDesc, estimado: 0, realizado: "", observacao: "" }]);
    setNovaCat(""); setNovaDesc("");
  }
  async function exportarPlanilha() {
    setErro(null);
    try {
      const { blob, nome } = await vgApi("POST", "/planilha.xlsx", { corpo: vgPrestacaoParaPlanilha(viagem, itens), blob: true });
      await entregaArquivo(blob, nome || "prestacao-de-contas.xlsx");
    } catch (e) { setErro(e.message); }
  }
  async function importarPlanilha(arq) {
    setErro(null); setAvisosImport([]);
    try {
      const bytes = await vgLerArquivoPlanilha(arq);
      const lido = vgLerPrestacao(vgAbaDaPlanilha(bytes, VG_ABA_PREST, 1), me);
      const r = vgAplicarPrestacao(itens, lido);
      setItens(r.itens); setAvisosImport(r.avisos);
      onNotify?.(`Planilha importada: ${r.atualizados} despesa(s) atualizada(s) e ${r.adicionados} extra(s) adicionada(s). Revise e salve a prestação.`, "info");
    } catch (e) { setErro(e.message); }
  }
  const caixa = vgEl(
    "div",
    { className: "vg-resumo-fin", "data-testid": "vg-resumo-fin" },
    [["Total estimado", vgBRL(totais.estimado)], ["Total realizado", vgBRL(totais.realizado)], ["Adiantamento recebido", vgBRL(totais.adiantamentoRecebido)], ["Saldo a devolver", vgBRL(totais.saldoDevolver), totais.saldoDevolver > 0 ? "vg-destaque-devolver" : ""], ["Valor adicional a reembolsar", vgBRL(totais.reembolsar), totais.reembolsar > 0 ? "vg-destaque-reembolso" : ""]]
      .map(([k, v, c]) => vgEl("div", { key: k, className: "vg-resumo-item " + (c || "") }, vgEl("span", null, k), vgEl("strong", null, v))),
  );
  return vgEl(
    "div",
    { className: "vg-prestacao", "data-testid": "vg-prestacao" },
    editavel && vgEl("p", { className: "vg-muted" }, "Informe o valor realizado de cada despesa e anexe o comprovante (PDF, JPG ou PNG). Se não houver comprovante, explique na observação. Os totais são calculados automaticamente."),
    vgEl(FinErro, { erro }),
    editavel && vgEl(VgPlanilhaBarra, { onModelo: () => vgBaixarBlob("/modelo.xlsx", "Modelo - Viagens e Despesas.xlsx", onNotify), onExportar: exportarPlanilha, onImportar: importarPlanilha, ocupado, textoImportar: "Importar prestação" }),
    avisosImport.length > 0 && vgEl("div", { className: "vg-aviso-import", "data-testid": "vg-aviso-import" }, vgEl("strong", null, "Planilha importada — confira:"), vgEl("ul", null, avisosImport.map((a, i) => vgEl("li", { key: i }, a)))),
    vgEl(
      "div",
      { className: "table-wrap vg-table-scroll" },
      vgEl(
        "table",
        { className: "company-table vg-table vg-prest-table" },
        vgEl("thead", null, vgEl("tr", null, ["Categoria", "Valor estimado", "Valor realizado", !editavel && "Diferença", "Descrição", "Comprovante", "Observação", editavel && ""].filter((x) => x !== false).map((t, i) => vgEl("th", { key: i }, t)))),
        vgEl(
          "tbody",
          null,
          itens.map((it, i) => {
            const real = vgParseMoney(it.realizado) || 0;
            return vgEl(
              "tr",
              { key: it.id, "data-testid": "vg-prest-row" },
              vgEl("td", null, it.categoria, it.extra && vgEl("span", { className: "vg-tag-extra" }, "extra")),
              vgEl("td", { className: "mono" }, vgBRL(it.estimado)),
              vgEl("td", { className: "mono" }, editavel ? vgEl(VgMoneyInput, { value: it.realizado, onChange: (v) => setIt(i, "realizado", v), "aria-label": "Valor realizado" }) : vgBRL(real)),
              !editavel && vgEl("td", { className: "mono " + (real > it.estimado ? "vg-neg" : "") }, vgBRL(real - it.estimado)),
              vgEl("td", null, editavel && it.extra ? vgEl("input", { value: it.descricao, onChange: (e) => setIt(i, "descricao", e.target.value), maxLength: 300 }) : it.descricao || "—"),
              vgEl("td", null, vgEl(VgAnexos, { viagemId: viagem.id, tipo: "comprovante", itemId: it.id, anexos, editavel, compacto: true, onView, onNotify, antesDeAnexar: () => salvar(true), onAnexado: (a) => { setErro(null); onAnexosChange?.((l) => [...l, a]); }, onRemovido: (a) => onAnexosChange?.((l) => l.filter((x) => x.id !== a.id)) })),
              vgEl("td", null, editavel ? vgEl("input", { value: it.observacao, onChange: (e) => setIt(i, "observacao", e.target.value), maxLength: 500, placeholder: "Observação" }) : it.observacao || "—"),
              editavel && vgEl("td", null, it.extra && vgEl("button", { type: "button", className: "vg-orc-x", "aria-label": "Remover despesa extra", onClick: () => setItens((l) => l.filter((_, j) => j !== i)) }, vgEl(Trash2, { size: 14 }))),
            );
          }),
        ),
      ),
    ),
    editavel && vgEl("div", { className: "vg-extra" }, vgEl("span", { className: "vg-muted" }, "Despesa não prevista:"), vgEl("select", { value: novaCat, onChange: (e) => setNovaCat(e.target.value), "aria-label": "Categoria da despesa extra" }, vgEl("option", { value: "" }, "Categoria"), (me.categorias || []).map((c) => vgEl("option", { key: c, value: c }, c))), vgEl("input", { value: novaDesc, onChange: (e) => setNovaDesc(e.target.value), placeholder: "Descrição", maxLength: 300 }), vgEl("button", { type: "button", className: "mini-download-btn", onClick: adicionarExtra }, vgEl(Plus, { size: 13 }), " Adicionar despesa")),
    caixa,
    editavel && vgEl(
      "div",
      { className: "vg-declaracao" },
      vgEl("label", { className: "fin-check-field" }, vgEl("input", { type: "checkbox", checked: declaracao, onChange: (e) => setDeclaracao(e.target.checked), "data-testid": "vg-declaracao" }), vgEl("span", null, me.declaracao)),
      vgEl("div", { className: "vg-wizard-acoes" },
        vgEl("button", { type: "button", className: "filters-clear-btn", style: { flex: "none" }, onClick: clicarSalvar, disabled: ocupado }, "Salvar prestação"),
        vgEl("span", { style: { flex: 1 } }),
        vgEl("button", { type: "button", className: "doc-download-btn vg-enviar", onClick: enviar, disabled: ocupado, "data-testid": "vg-enviar-prestacao" }, ocupado ? "Enviando..." : "ENVIAR PRESTAÇÃO DE CONTAS")),
    ),
  );
}

