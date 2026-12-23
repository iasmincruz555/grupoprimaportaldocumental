/* js/viagens/reembolsos.js — Viagens e Despesas › Reembolsos de Despesas Pontuais.
   Módulo independente do fluxo de viagens: usa só a sessão (vgApi) e os componentes
   visuais já existentes. Rotas: /api/viagens/reembolsos/*. Regras e e-mails ficam
   100% no servidor (backend: reembolsos.js); aqui só se exibe e se pede a ação. */

const VG_RB_STATUS = {
  rascunho: { label: "Rascunho", className: "status-cancelada" },
  aguardando_gestor: { label: "Aguardando aprovação do gestor", className: "status-proximo" },
  reprovado: { label: "Reprovado", className: "status-vencido" },
  aprovado_aguardando_financeiro: { label: "Aprovado — aguardando encaminhamento ao Financeiro", className: "status-ok" },
  encaminhado_financeiro: { label: "Encaminhado ao Financeiro", className: "status-andamento" },
  em_processamento: { label: "Em processamento", className: "status-conferencia" },
  pago: { label: "Pago", className: "status-ok" },
};
const VG_RB_CATEGORIAS = [["transporte", "Transporte"], ["materiais", "Materiais"], ["alimentacao", "Alimentação"], ["servicos", "Serviços"], ["outros", "Outros"]];
const VG_RB_FORMAS = [["cartao", "Cartão"], ["pix", "Pix"], ["dinheiro", "Dinheiro"], ["outro", "Outro"]];
const VG_RB_ROTULO_ACAO = {
  criar: "Solicitação criada", salvar: "Rascunho salvo", anexar: "Comprovante anexado", remover_anexo: "Comprovante removido",
  enviar: "Enviada ao gestor para aprovação", aprovar: "Aprovada pelo gestor", reprovar: "Reprovada pelo gestor",
  enviar_financeiro: "Envio ao Financeiro solicitado pelo gestor", encaminhar_financeiro: "Encaminhada ao Financeiro", marcar_em_processamento: "Em processamento (Financeiro)", registrar_pagamento: "Pagamento confirmado",
  email_enviado: "E-mail enviado", email_falha: "Falha no envio de e-mail",
};
const VG_RB_ROTULO_EMAIL = { enviado: "Enviado", falha: "Falha", enviando: "Enviando" };

function vgRbHojeBRT() { return new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10); }
function vgRbRotulo(lista, k) { const x = lista.find((i) => i[0] === k); return x ? x[1] : k || "—"; }
function VgRbStatus({ status, label }) {
  const m = VG_RB_STATUS[status] || { label: label || status, className: "status-ok" };
  return vgEl("span", { className: "status-badge " + m.className }, m.label);
}
function vgRbBytes(n) { return n >= 1048576 ? (n / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(n / 1024)) + " KB"; }

async function vgRbVerAnexo(id, anexo, { onView, onNotify }) {
  const base = `/reembolsos/${encodeURIComponent(id)}/anexos/${encodeURIComponent(anexo.id)}`;
  try {
    const { blob, tipo } = await vgApi("GET", base, { blob: true });
    const mime = anexo.mime || tipo;
    const kind = mime === "application/pdf" ? "pdf" : mime.startsWith("image/") ? "image" : null;
    if (!kind) return vgBaixarBlob(base + "?download=1", anexo.nome, onNotify);
    const bytes = await blob.arrayBuffer();
    onView?.({ url: URL.createObjectURL(blob), doc: { tipo: anexo.nome, arquivo: { mimeType: mime } }, company: null, mimeType: mime, bytes, kind, onDownload: () => vgBaixarBlob(base + "?download=1", anexo.nome, onNotify) });
  } catch (e) {
    onNotify?.(e.message || "Não foi possível abrir o arquivo.", "error");
  }
}

/* ---------- Lista ---------- */
function VgRbLista({ me, onAbrir, onNova, onConfig, onNotify, refreshKey }) {
  const [lista, setLista] = useState(null);
  const [euSouGestor, setEuSouGestor] = useState(false);
  const [erro, setErro] = useState(null);
  const [fStatus, setFStatus] = useState("");
  const [busca, setBusca] = useState("");
  useEffect(() => {
    let vivo = true;
    vgApi("GET", "/reembolsos").then((r) => { if (vivo) { setLista(r.reembolsos); setEuSouGestor(!!r.euSouGestor); setErro(null); } }).catch((e) => { if (vivo) setErro(e.message); });
    return () => { vivo = false; };
  }, [refreshKey]);
  const admin = me.perfil === "administrador";
  const aguardandoMinha = (lista || []).filter((r) => (r.acoes || []).includes("aprovar")).length;
  const visiveis = (lista || []).filter((r) => (!fStatus || r.status === fStatus) && (!busca || (r.numero + " " + r.solicitanteNome + " " + r.descricao).toLowerCase().includes(busca.toLowerCase())));
  return vgEl(
    "div",
    { className: "vg-lista", "data-testid": "vg-rb-lista" },
    vgEl("div", { className: "vg-toolbar" },
      vgEl("h2", { className: "vg-h2" }, "Reembolsos de despesas pontuais"),
      vgEl("div", { className: "vg-toolbar-btns" },
        admin && vgEl("button", { type: "button", className: "mini-download-btn", onClick: onConfig, "data-testid": "vg-rb-config" }, "Destinatários do fluxo"),
        vgEl("button", { type: "button", className: "kpi-new-homolog-btn", onClick: onNova, "data-testid": "vg-rb-nova" }, vgEl(Plus, { size: 14 }), " Novo reembolso"))),
    vgEl("p", { className: "vg-muted" }, "Despesas em benefício da empresa sem relação com viagens: transporte, materiais, alimentação, serviços e outros. A aprovação é feita pelo gestor responsável, dentro do portal."),
    erro && vgEl("div", { className: "fin-banner" }, vgEl(AlertTriangle, { size: 15 }), " ", erro),
    euSouGestor && aguardandoMinha > 0 && vgEl("div", { className: "vg-aviso-info", "data-testid": "vg-rb-aguardando" }, vgEl(AlertTriangle, { size: 15 }), vgEl("div", null, `${aguardandoMinha} solicitação(ões) aguardando a sua aprovação.`)),
    vgEl("div", { className: "vg-filtros" },
      vgEl("input", { className: "vg-filtro-busca", placeholder: "Buscar por número, solicitante ou descrição...", value: busca, onChange: (e) => setBusca(e.target.value) }),
      vgEl("select", { value: fStatus, onChange: (e) => setFStatus(e.target.value), "aria-label": "Status" },
        vgEl("option", { value: "" }, "Todos os status"),
        Object.entries(VG_RB_STATUS).map(([k, m]) => vgEl("option", { key: k, value: k }, m.label)))),
    vgEl("div", { className: "table-wrap desktop-only" },
      vgEl("table", { className: "company-table vg-table" },
        vgEl("thead", null, vgEl("tr", null, ["Nº", "Solicitante", "Enviada em", "Descrição", "Valor", "Comprovantes", "Status", ""].map((t, i) => vgEl("th", { key: i }, t)))),
        vgEl("tbody", null, visiveis.map((r) =>
          vgEl("tr", { key: r.id, onClick: () => onAbrir(r.id), style: { cursor: "pointer" }, "data-testid": "vg-rb-linha" },
            vgEl("td", { className: "mono" }, r.numero || "—"),
            vgEl("td", null, r.solicitanteNome),
            vgEl("td", { className: "mono" }, r.enviadoEm ? vgDataHoraBR(r.enviadoEm) : "—"),
            vgEl("td", null, r.descricao, r.qtdDespesas > 1 && vgEl("div", { className: "vg-sub" }, r.qtdDespesas + " despesas")),
            vgEl("td", { className: "mono" }, vgBRL(r.total)),
            vgEl("td", { className: "mono" }, r.qtdComprovantes),
            vgEl("td", null, vgEl(VgRbStatus, { status: r.status, label: r.statusLabel })),
            vgEl("td", null, vgEl("button", { type: "button", className: "link-btn", onClick: (e) => { e.stopPropagation(); onAbrir(r.id); } }, r.status === "rascunho" ? "Continuar " : "Ver ", vgEl(ChevronRight, { size: 13 }))))))),
      ),
    vgEl("div", { className: "company-cards mobile-only", "data-testid": "vg-rb-cartoes" },
      visiveis.map((r) => vgEl("div", { key: r.id, className: "company-card-mobile", onClick: () => onAbrir(r.id), "data-testid": "vg-rb-cartao" },
        vgEl("div", { className: "company-card-mobile-top" }, vgEl("span", { className: "company-mini-tag" }, r.numero || "Rascunho"), vgEl(VgRbStatus, { status: r.status, label: r.statusLabel })),
        vgEl("div", { className: "company-card-mobile-row" }, vgEl("span", null, "Solicitante"), vgEl("span", null, r.solicitanteNome)),
        vgEl("div", { className: "company-card-mobile-row" }, vgEl("span", null, "Enviada em"), vgEl("span", null, r.enviadoEm ? vgDataHoraBR(r.enviadoEm) : "—")),
        vgEl("div", { className: "company-card-mobile-row vg-rb-cartao-desc" }, vgEl("span", null, "Descrição"), vgEl("span", null, r.descricao, r.qtdDespesas > 1 ? ` (${r.qtdDespesas} despesas)` : "")),
        vgEl("div", { className: "company-card-mobile-row" }, vgEl("span", null, "Valor"), vgEl("span", null, vgBRL(r.total))),
        vgEl("div", { className: "company-card-mobile-row" }, vgEl("span", null, "Comprovantes"), vgEl("span", null, r.qtdComprovantes)),
        vgEl("div", { className: "company-card-mobile-cta" }, r.status === "rascunho" ? "Continuar " : "Ver ", vgEl(ChevronRight, { size: 13 }))))),
    lista && visiveis.length === 0 && vgEl("div", { className: "empty-state" }, lista.length === 0 ? "Nenhum reembolso registrado ainda." : "Nenhum reembolso encontrado para os filtros."),
    !lista && !erro && vgEl("div", { className: "empty-state" }, "Carregando..."),
  );
}

/* ---------- Formulário (nova solicitação / rascunho) ---------- */
function vgRbDespesaVazia() { return { id: undefined, data: "", categoria: "", descricao: "", justificativa: "", valor: "", forma: "", novos: [], existentes: [] }; }
function VgRbFormulario({ me, id, onNotify, onCancelar, onConcluido }) {
  const [carregando, setCarregando] = useState(!!id);
  const [rascunhoId, setRascunhoId] = useState(id || null);
  const [despesas, setDespesas] = useState([vgRbDespesaVazia()]);
  const [observacoes, setObservacoes] = useState("");
  const [erro, setErro] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const hoje = vgRbHojeBRT();
  useEffect(() => {
    if (!id) return;
    vgApi("GET", "/reembolsos/" + encodeURIComponent(id)).then((r) => {
      const rb = r.reembolso;
      setDespesas(rb.despesas.map((d) => ({ id: d.id, data: d.data, categoria: d.categoria, descricao: d.descricao, justificativa: d.justificativa, valor: vgMoneyInput(d.valor), forma: d.formaPagamento, novos: [], existentes: (r.anexos || []).filter((a) => a.despesaId === d.id) })));
      setObservacoes(rb.observacoes || "");
      setCarregando(false);
    }).catch((e) => { setErro(e.message); setCarregando(false); });
  }, [id]);
  const set = (i, campo, v) => setDespesas((l) => l.map((d, k) => (k === i ? { ...d, [campo]: v } : d)));
  const totalCent = despesas.reduce((s, d) => s + (vgParseMoney(d.valor) || 0), 0);
  function escolherArquivos(i, files) {
    const ok = [];
    for (const f of Array.from(files || [])) {
      const mime = vgMimeDoArquivo(f);
      if (!["application/pdf", "image/jpeg", "image/png"].includes(mime)) { onNotify?.(`"${f.name}": formato não permitido. Envie PDF, JPG ou PNG.`, "error"); continue; }
      if (f.size > 8 * 1024 * 1024) { onNotify?.(`"${f.name}": arquivo muito grande (máximo 8 MB).`, "error"); continue; }
      ok.push(f);
    }
    if (ok.length) set(i, "novos", [...despesas[i].novos, ...ok]);
  }
  async function removerExistente(i, a) {
    try {
      await vgApi("DELETE", `/reembolsos/${encodeURIComponent(rascunhoId)}/anexos/${encodeURIComponent(a.id)}`);
      set(i, "existentes", despesas[i].existentes.filter((x) => x.id !== a.id));
    } catch (e) { onNotify?.(e.message || "Não foi possível remover.", "error"); }
  }
  function validar() {
    for (let i = 0; i < despesas.length; i++) {
      const d = despesas[i], n = `Despesa ${i + 1}: `;
      if (!d.data) return n + "informe a data da despesa.";
      if (d.data > hoje) return n + "a data da despesa não pode ser futura.";
      if (!d.categoria) return n + "escolha a categoria.";
      if (d.descricao.trim().length < 3) return n + "descreva a despesa.";
      if (d.justificativa.trim().length < 3) return n + "informe a justificativa.";
      const v = vgParseMoney(d.valor);
      if (v === null || v <= 0) return n + "informe o valor.";
      if (!d.forma) return n + "escolha a forma de pagamento.";
    }
    return null;
  }
  async function salvar(enviar) {
    if (ocupado) return;
    const e = validar();
    if (e) return setErro(e);
    setErro(null);
    setOcupado(true);
    let rid = rascunhoId;
    try {
      const corpo = { observacoes, despesas: despesas.map((d) => ({ id: d.id, data: d.data, categoria: d.categoria, descricao: d.descricao.trim(), justificativa: d.justificativa.trim(), valor: vgParseMoney(d.valor), formaPagamento: d.forma })) };
      const r = rid ? await vgApi("PUT", "/reembolsos/" + encodeURIComponent(rid), { corpo }) : await vgApi("POST", "/reembolsos", { corpo });
      rid = r.reembolso.id;
      setRascunhoId(rid);
      const comId = despesas.map((d, i) => ({ ...d, id: r.reembolso.despesas[i].id }));
      setDespesas(comId);
      for (let i = 0; i < comId.length; i++) {
        for (const f of [...comId[i].novos]) {
          const conteudoBase64 = await vgLerArquivoBase64(f);
          const a = await vgApi("POST", `/reembolsos/${encodeURIComponent(rid)}/anexos`, { corpo: { despesaId: comId[i].id, nome: f.name, mime: vgMimeDoArquivo(f), conteudoBase64 } });
          comId[i] = { ...comId[i], novos: comId[i].novos.filter((x) => x !== f), existentes: [...comId[i].existentes, a.anexo] };
          setDespesas([...comId]);
        }
      }
      if (enviar) {
        await vgApi("POST", `/reembolsos/${encodeURIComponent(rid)}/acoes/enviar`, { corpo: {} });
        onNotify?.("Solicitação enviada ao gestor para aprovação.", "info");
      } else onNotify?.("Rascunho salvo.", "info");
      onConcluido(rid);
    } catch (err) {
      setErro(err.message || "Não foi possível concluir.");
      setOcupado(false);
    }
  }
  if (carregando) return vgEl("div", { className: "empty-state" }, "Carregando...");
  return vgEl(
    "div",
    { className: "vg-wizard", "data-testid": "vg-rb-form" },
    vgEl("button", { type: "button", className: "link-btn vg-voltar", onClick: onCancelar }, vgEl(ArrowLeft, { size: 14 }), " Voltar"),
    vgEl("h2", { className: "vg-h2" }, rascunhoId ? "Reembolso (rascunho)" : "Novo reembolso de despesa pontual"),
    vgEl("p", { className: "vg-muted" }, `Solicitante: ${me.nome}. Data, horário e usuário do envio são registrados automaticamente.`),
    vgEl(FinErro, { erro }),
    despesas.map((d, i) =>
      vgEl("div", { key: i, className: "vg-rb-despesa", "data-testid": "vg-rb-despesa" },
        vgEl("div", { className: "vg-rb-despesa-topo" }, vgEl("h4", { className: "vg-h4" }, `Despesa ${i + 1}`),
          despesas.length > 1 && vgEl("button", { type: "button", className: "link-btn", onClick: () => setDespesas((l) => l.filter((_, k) => k !== i)), "aria-label": "Remover despesa " + (i + 1) }, "Remover despesa")),
        vgEl("div", { className: "vg-form-grid" },
          vgEl(FinCampo, { rotulo: "Data da despesa" }, vgEl("input", { type: "date", max: hoje, value: d.data, onChange: (e) => set(i, "data", e.target.value), "data-testid": "vg-rb-data" })),
          vgEl(FinCampo, { rotulo: "Categoria" }, vgEl("select", { value: d.categoria, onChange: (e) => set(i, "categoria", e.target.value), "data-testid": "vg-rb-categoria" }, vgEl("option", { value: "" }, "Selecione..."), VG_RB_CATEGORIAS.map(([k, l]) => vgEl("option", { key: k, value: k }, l)))),
          vgEl("div", { className: "vg-span2" }, vgEl(FinCampo, { rotulo: "Descrição" }, vgEl("input", { type: "text", maxLength: 1000, placeholder: "Ex.: Uber até reunião com cliente", value: d.descricao, onChange: (e) => set(i, "descricao", e.target.value), "data-testid": "vg-rb-descricao" }))),
          vgEl("div", { className: "vg-span2" }, vgEl(FinCampo, { rotulo: "Justificativa" }, vgEl("textarea", { rows: 2, maxLength: 1000, placeholder: "Por que a despesa foi necessária para a empresa", value: d.justificativa, onChange: (e) => set(i, "justificativa", e.target.value), "data-testid": "vg-rb-justificativa" }))),
          vgEl(FinCampo, { rotulo: "Valor solicitado (R$)" }, vgEl(VgMoneyInput, { value: d.valor, onChange: (v) => set(i, "valor", v), "data-testid": "vg-rb-valor" })),
          vgEl(FinCampo, { rotulo: "Forma de pagamento" }, vgEl("select", { value: d.forma, onChange: (e) => set(i, "forma", e.target.value), "data-testid": "vg-rb-forma" }, vgEl("option", { value: "" }, "Selecione..."), VG_RB_FORMAS.map(([k, l]) => vgEl("option", { key: k, value: k }, l))))),
        vgEl("div", { className: "vg-anexos vg-rb-anexos" },
          d.existentes.map((a) => vgEl("div", { key: a.id, className: "vg-anexo" }, vgEl(FileText, { size: 13 }), " ", vgEl("span", { className: "vg-anexo-nome" }, a.nome), vgEl("button", { type: "button", className: "vg-anexo-x", "aria-label": "Remover " + a.nome, onClick: () => removerExistente(i, a) }, vgEl(X, { size: 12 })))),
          d.novos.map((f, k) => vgEl("div", { key: "n" + k, className: "vg-anexo" }, vgEl(FileText, { size: 13 }), " ", vgEl("span", { className: "vg-anexo-nome" }, f.name + " (" + vgRbBytes(f.size) + ")"), vgEl("button", { type: "button", className: "vg-anexo-x", "aria-label": "Remover " + f.name, onClick: () => set(i, "novos", d.novos.filter((x) => x !== f)) }, vgEl(X, { size: 12 })))),
          vgEl("label", { className: "mini-download-btn vg-anexar" }, vgEl(UploadCloud, { size: 13 }), " Anexar comprovante (nota fiscal, recibo — PDF, JPG, PNG)",
            vgEl("input", { type: "file", multiple: true, hidden: true, accept: ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png", onChange: (e) => { escolherArquivos(i, e.target.files); e.target.value = ""; }, "data-testid": "vg-rb-arquivo" }))))),
    vgEl("button", { type: "button", className: "mini-download-btn vg-add", onClick: () => setDespesas((l) => [...l, vgRbDespesaVazia()]), "data-testid": "vg-rb-add" }, vgEl(Plus, { size: 13 }), " Adicionar outra despesa"),
    vgEl(FinCampo, { rotulo: "Observações adicionais", dica: " (opcional)" }, vgEl("textarea", { rows: 2, maxLength: 2000, value: observacoes, onChange: (e) => setObservacoes(e.target.value) })),
    vgEl("div", { className: "vg-total-linha", "data-testid": "vg-rb-total" }, vgEl("span", null, "TOTAL SOLICITADO"), vgEl("strong", null, vgBRL(totalCent))),
    vgEl("div", { className: "vg-wizard-acoes" },
      vgEl("button", { type: "button", className: "filters-clear-btn", style: { flex: "none" }, onClick: onCancelar, disabled: ocupado }, "Cancelar"),
      vgEl("button", { type: "button", className: "mini-download-btn", onClick: () => salvar(false), disabled: ocupado, "data-testid": "vg-rb-salvar" }, ocupado ? "Salvando..." : "Salvar rascunho"),
      vgEl("button", { type: "button", className: "doc-download-btn vg-enviar", onClick: () => salvar(true), disabled: ocupado, "data-testid": "vg-rb-enviar" }, ocupado ? "Enviando..." : "Enviar para aprovação do gestor")),
  );
}

/* ---------- Modal de pagamento ---------- */
function VgRbPagamentoModal({ total, onConfirmar, onClose }) {
  const [data, setData] = useState(vgRbHojeBRT());
  const [valor, setValor] = useState(vgMoneyInput(total));
  const [obs, setObs] = useState("");
  const [erro, setErro] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  async function enviar(e) {
    e.preventDefault();
    if (ocupado) return;
    const c = vgParseMoney(valor);
    if (!data || data > vgRbHojeBRT()) return setErro("Informe uma data de pagamento válida (não futura).");
    if (c === null || c <= 0) return setErro("Informe o valor efetivamente pago.");
    setErro(null); setOcupado(true);
    try { await onConfirmar({ dataPagamento: data, valorPago: c, observacao: obs.trim() }); }
    catch (err) { setErro(err.message || "Não foi possível concluir."); setOcupado(false); }
  }
  return vgEl(FinModal, { titulo: "Registrar pagamento", subtitulo: "Confirma que o reembolso foi pago ao colaborador.", onClose },
    vgEl("form", { onSubmit: enviar },
      vgEl(FinErro, { erro }),
      vgEl(FinCampo, { rotulo: "Data do pagamento" }, vgEl("input", { type: "date", max: vgRbHojeBRT(), value: data, onChange: (e) => setData(e.target.value), "data-testid": "vg-rb-pg-data" })),
      vgEl(FinCampo, { rotulo: "Valor efetivamente pago (R$)" }, vgEl(VgMoneyInput, { value: valor, onChange: setValor, "data-testid": "vg-rb-pg-valor" })),
      vgEl(FinCampo, { rotulo: "Observações", dica: " (opcional)" }, vgEl("textarea", { value: obs, onChange: (e) => setObs(e.target.value), maxLength: 500 })),
      vgEl(FinAcoesForm, { onCancel: onClose, ocupado, rotuloOk: "Confirmar pagamento", rotuloOcupado: "Registrando..." })));
}

/* ---------- Envio ao Financeiro (gestor, após aprovar): prévia + e-mails em cópia ---------- */
const VG_RB_ER_EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
function VgRbFinanceiroModal({ reembolsoId, onConfirmar, onClose }) {
  const [previa, setPrevia] = useState(null);
  const [erro, setErro] = useState(null);
  const [cc, setCc] = useState([]);
  const [novo, setNovo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    vgApi("GET", `/reembolsos/${encodeURIComponent(reembolsoId)}/financeiro/previa`).then(setPrevia).catch((e) => setErro(e.message || "Não foi possível montar a prévia."));
  }, [reembolsoId]);
  const jaTem = (e) => cc.includes(e) || (previa && (previa.ccPadrao || []).includes(e)) || (previa && previa.para && previa.para.email === e);
  function adicionar() {
    const partes = novo.split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
    if (!partes.length) return true;
    const invalido = partes.find((x) => !VG_RB_ER_EMAIL.test(x));
    if (invalido) { setErro("E-mail inválido: " + invalido); return false; }
    const novos = partes.filter((x, i) => !jaTem(x) && partes.indexOf(x) === i);
    setCc((l) => [...l, ...novos]); setNovo(""); setErro(null);
    return novos;
  }
  async function enviar() {
    if (ocupado || !previa) return;
    let lista = cc;
    if (novo.trim()) { // e-mail digitado e ainda não adicionado: entra junto
      const partes = novo.split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
      const invalido = partes.find((x) => !VG_RB_ER_EMAIL.test(x));
      if (invalido) return setErro("E-mail inválido: " + invalido);
      lista = [...cc, ...partes.filter((x, i) => !jaTem(x) && partes.indexOf(x) === i)];
    }
    setErro(null); setOcupado(true);
    try { await onConfirmar({ confirmar: true, cc: lista }); }
    catch (e) { setErro(e.message || "Não foi possível enviar."); setOcupado(false); }
  }
  const para = previa && previa.para;
  return vgEl(FinModal, { titulo: "Enviar e-mail ao Financeiro", subtitulo: "Confira a prévia antes de enviar. Um único e-mail será enviado.", onClose },
    vgEl("div", { "data-testid": "vg-rb-fin-modal" },
      vgEl(FinErro, { erro }),
      !previa && !erro && vgEl("p", { className: "vg-muted" }, "Montando prévia..."),
      previa && vgEl(React.Fragment, null,
        vgEl("dl", { className: "vg-dl" },
          vgEl("dt", null, "Para"), vgEl("dd", { "data-testid": "vg-rb-fin-para" }, para.nome ? `${para.nome} <${para.email}>` : para.email),
          vgEl("dt", null, "Em cópia"), vgEl("dd", { "data-testid": "vg-rb-fin-cc-lista" }, ((previa.ccPadrao || []).concat(cc)).join(", ") || "—"),
          vgEl("dt", null, "Assunto"), vgEl("dd", null, previa.assunto),
          vgEl("dt", null, "Anexos"), vgEl("dd", { "data-testid": "vg-rb-fin-anexos" }, previa.anexos.join(", "), (previa.anexosPorLink || []).length > 0 && vgEl("div", { className: "vg-sub" }, "Acima do limite de e-mail (indicados por link no portal): " + previa.anexosPorLink.join(", ")))),
        vgEl("iframe", { title: "Prévia do e-mail ao Financeiro", sandbox: "", srcDoc: previa.html, "data-testid": "vg-rb-fin-previa", className: "vg-rb-previa" }),
        vgEl("p", { className: "vg-muted" }, "O e-mail leva a prova da sua aprovação: seus dados, data e hora, o código de verificação e o comprovante em PDF anexo."),
        vgEl(FinCampo, { rotulo: "Há mais algum e-mail a ser adicionado em cópia?", dica: " (opcional)" },
          vgEl("div", { className: "vg-anexos" }, cc.map((e) => vgEl("div", { key: e, className: "vg-anexo" }, vgEl("span", { className: "vg-anexo-nome" }, e),
            vgEl("button", { type: "button", className: "vg-anexo-x", "aria-label": "Remover " + e, onClick: () => setCc(cc.filter((x) => x !== e)) }, vgEl(X, { size: 12 }))))),
          vgEl("div", { className: "vg-rb-add-email" },
            vgEl("input", { type: "text", value: novo, onChange: (e) => setNovo(e.target.value), onKeyDown: (e) => { if (e.key === "Enter") { e.preventDefault(); adicionar(); } }, placeholder: "outro@empresa.com.br (separe vários por vírgula)", "data-testid": "vg-rb-fin-cc-novo" }),
            vgEl("button", { type: "button", className: "mini-download-btn", onClick: adicionar, "data-testid": "vg-rb-fin-cc-add" }, vgEl(Plus, { size: 13 }), " Adicionar"))),
        vgEl("p", { className: "vg-muted" }, "Os e-mails adicionados vão em cópia (CC) no mesmo e-mail enviado ao Financeiro."),
        vgEl("div", { className: "vg-wizard-acoes vg-rb-fin-acoes" },
          vgEl("button", { type: "button", className: "vg-btn vg-btn-neutro", onClick: onClose, disabled: ocupado }, "Cancelar"),
          vgEl("button", { type: "button", className: "vg-btn vg-btn-ok", onClick: enviar, disabled: ocupado, "data-testid": "vg-rb-fin-enviar" }, ocupado ? "Enviando..." : "Enviar e-mail ao Financeiro")))));
}

/* ---------- Detalhe ---------- */
function VgRbDetalhe({ id, me, onVoltar, onEditar, onNotify, onView, onMudou }) {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState(null);
  const [aba, setAba] = useState("resumo");
  const [modal, setModal] = useState(null);
  const [reenviando, setReenviando] = useState(false);
  const carregar = React.useCallback(() => vgApi("GET", "/reembolsos/" + encodeURIComponent(id)).then((r) => { setDados(r); setErro(null); }).catch((e) => setErro(e.message)), [id]);
  useEffect(() => { setDados(null); setAba("resumo"); carregar(); }, [carregar]);
  if (erro && !dados) return vgEl("div", null, vgEl("button", { type: "button", className: "link-btn vg-voltar", onClick: onVoltar }, vgEl(ArrowLeft, { size: 14 }), " Voltar"), vgEl("div", { className: "fin-banner" }, vgEl(AlertTriangle, { size: 15 }), " ", erro));
  if (!dados) return vgEl("div", { className: "empty-state" }, "Carregando...");
  const r = dados.reembolso;
  const acoes = r.acoes || [];
  const admin = me.perfil === "administrador";
  async function executar(acao, corpo, msg) {
    const resp = await vgApi("POST", `/reembolsos/${encodeURIComponent(r.id)}/acoes/${acao}`, { corpo: corpo || {} });
    setModal(null);
    onNotify?.(resp.avisoEmail || msg || "Pronto.", resp.avisoEmail ? "error" : "info");
    onMudou?.();
    await carregar();
  }
  async function reenviar() {
    setReenviando(true);
    try {
      await vgApi("POST", `/reembolsos/${encodeURIComponent(r.id)}/emails/reenviar`, { corpo: {} });
      onNotify?.("Reenvio concluído.", "info");
      await carregar();
    } catch (e) { onNotify?.(e.message || "Não foi possível reenviar.", "error"); }
    setReenviando(false);
  }
  const abrirModal = (k) => {
    if (k === "aprovar") setModal({ nome: "vg", titulo: "Aprovar reembolso", subtitulo: `${r.numero} · ${r.solicitanteNome} · ${vgBRL(r.total)}`, rotuloOk: "Confirmar aprovação", motivo: true, motivoObrigatorio: false, motivoRotulo: "Observações do gestor",
      aviso: "Esta decisão é única e definitiva: depois de confirmada não poderá ser alterada. Depois dela, você poderá enviar o e-mail ao Financeiro por aqui; o solicitante será avisado da aprovação.", onConfirmar: (x) => executar("aprovar", { confirmar: true, observacao: x.observacao }, "Reembolso aprovado."), onClose: () => setModal(null) });
    else if (k === "reprovar") setModal({ nome: "vg", titulo: "Reprovar reembolso", subtitulo: `${r.numero} · ${r.solicitanteNome} · ${vgBRL(r.total)}`, rotuloOk: "Confirmar reprovação", motivo: true, motivoObrigatorio: true, motivoRotulo: "Motivo da reprovação",
      aviso: "Esta decisão é definitiva e não poderá ser alterada. O motivo ficará visível ao solicitante, que será avisado por e-mail. A solicitação não será encaminhada ao Financeiro.", onConfirmar: (x) => executar("reprovar", { confirmar: true, motivo: x.motivo }, "Reembolso reprovado."), onClose: () => setModal(null) });
    else if (k === "financeiro") setModal({ nome: "fin" });
    else if (k === "pagar") setModal({ nome: "pg" });
    else if (k === "processar") setModal({ nome: "vg", titulo: "Marcar em processamento", subtitulo: r.numero, rotuloOk: "Confirmar", motivo: true, motivoObrigatorio: false, motivoRotulo: "Observações", onConfirmar: (x) => executar("marcar_em_processamento", { observacao: x.observacao }, "Status atualizado."), onClose: () => setModal(null) });
  };
  const pendentes_fin = (dados.emailsPendentes || []).includes("financeiro");
  const botoes = [];
  if (acoes.includes("enviar") && r.ehDono) botoes.push(["editar", "Editar / enviar", "vg-btn-ok", () => onEditar(r.id)]);
  if (acoes.includes("aprovar")) botoes.push(["aprovar", "Aprovar reembolso", "vg-btn-ok", () => abrirModal("aprovar")]);
  if (acoes.includes("reprovar")) botoes.push(["reprovar", "Reprovar reembolso", "vg-btn-perigo", () => abrirModal("reprovar")]);
  if (acoes.includes("enviar_financeiro")) botoes.push(["financeiro", pendentes_fin ? "Reenviar e-mail ao Financeiro" : "Enviar e-mail ao Financeiro", "vg-btn-ok", () => abrirModal("financeiro")]);
  if (acoes.includes("marcar_em_processamento")) botoes.push(["processar", "Marcar em processamento", "vg-btn-neutro", () => abrirModal("processar")]);
  if (acoes.includes("registrar_pagamento")) botoes.push(["pagar", "Registrar pagamento", "vg-btn-ok", () => abrirModal("pagar")]);
  const dec = r.decisao;
  const pendentes = dados.emailsPendentes || [];
  const anexosDe = (did) => (dados.anexos || []).filter((a) => a.despesaId === did);
  return vgEl(
    "div",
    { className: "vg-detalhe", "data-testid": "vg-rb-detalhe" },
    vgEl("button", { type: "button", className: "link-btn vg-voltar", onClick: onVoltar }, vgEl(ArrowLeft, { size: 14 }), " Voltar"),
    vgEl("div", { className: "vg-detalhe-topo" },
      vgEl("div", null, vgEl("p", { className: "eyebrow-pill" }, r.numero ? `Reembolso ${r.numero}` : "Reembolso (rascunho)"),
        vgEl("h2", { className: "vg-h2" }, `${vgBRL(r.total)} · ${r.solicitanteNome}`),
        vgEl("p", { className: "vg-muted" }, r.enviadoEm ? `Enviado em ${vgDataHoraBR(r.enviadoEm)}` : `Criado em ${vgDataHoraBR(r.criadoEm)}`)),
      vgEl("div", { className: "vg-detalhe-status" }, vgEl(VgRbStatus, { status: r.status, label: r.statusLabel }))),
    dec && dec.tipo === "reprovado" && vgEl("div", { className: "vg-aviso-devolucao", "data-testid": "vg-rb-motivo" }, vgEl(AlertTriangle, { size: 15 }), vgEl("div", null, vgEl("strong", null, `Reprovado por ${dec.porNome} em ${vgDataHoraBR(dec.em)}`), vgEl("div", null, "Motivo: " + dec.motivo))),
    dec && dec.tipo === "aprovado" && vgEl("div", { className: "vg-aviso-info", "data-testid": "vg-rb-aprovacao" }, vgEl("div", null, vgEl("strong", null, `Aprovado por ${dec.porNome} em ${vgDataHoraBR(dec.em)}`), dec.observacao && vgEl("div", null, "Observação do gestor: " + dec.observacao))),
    admin && pendentes.length > 0 && vgEl("div", { className: "vg-aviso-devolucao", "data-testid": "vg-rb-emails-pendentes" }, vgEl(AlertTriangle, { size: 15 }),
      vgEl("div", null, vgEl("strong", null, "Há e-mails deste fluxo que não foram enviados."), vgEl("div", null, "A solicitação e as decisões continuam registradas. Reenviar não repete nenhuma decisão nem e-mails já entregues."),
        vgEl("button", { type: "button", className: "vg-btn vg-btn-neutro", style: { marginTop: 8 }, disabled: reenviando, onClick: reenviar, "data-testid": "vg-rb-reenviar" }, reenviando ? "Reenviando..." : "Reenviar e-mails pendentes"))),
    botoes.length > 0 && vgEl("div", { className: "vg-acoes-barra", "data-testid": "vg-rb-acoes" }, botoes.map(([k, l, c, fn]) => vgEl("button", { key: k, type: "button", className: "vg-btn " + c, onClick: fn, "data-testid": "vg-rb-acao-" + k }, l))),
    vgEl("nav", { className: "vg-tabs" }, [["resumo", "Resumo"], ["historico", "Histórico"], admin && ["emails", "E-mails"]].filter(Boolean).map(([k, t]) => vgEl("button", { key: k, type: "button", className: "vg-tab" + (aba === k ? " ativo" : ""), onClick: () => setAba(k), "data-testid": "vg-rb-tab-" + k }, t))),
    aba === "resumo" && vgEl("div", null,
      vgEl("dl", { className: "vg-dl" }, [["Solicitante", r.solicitanteNome], ["Número", r.numero || "—"], ["Observações", r.observacoes || "—"],
        r.pagamento ? ["Pagamento", `${vgDataBR(r.pagamento.data)} · ${vgBRL(r.pagamento.valorPago)} · registrado por ${r.pagamento.porNome}${r.pagamento.observacao ? " · " + r.pagamento.observacao : ""}`] : null].filter(Boolean)
        .map(([k, v]) => vgEl(React.Fragment, { key: k }, vgEl("dt", null, k), vgEl("dd", null, v)))),
      vgEl("h4", { className: "vg-h4" }, "Despesas"),
      (r.despesas || []).map((d, i) => vgEl("div", { key: d.id, className: "vg-rb-despesa" },
        vgEl("div", { className: "vg-rb-despesa-topo" }, vgEl("h4", { className: "vg-h4" }, `Despesa ${i + 1} · ${vgDataBR(d.data)} · ${vgRbRotulo(VG_RB_CATEGORIAS, d.categoria)}`), vgEl("strong", null, vgBRL(d.valor))),
        vgEl("dl", { className: "vg-dl" }, [["Descrição", d.descricao], ["Justificativa", d.justificativa], ["Forma de pagamento", vgRbRotulo(VG_RB_FORMAS, d.formaPagamento)]].map(([k, v]) => vgEl(React.Fragment, { key: k }, vgEl("dt", null, k), vgEl("dd", null, v)))),
        vgEl("div", { className: "vg-anexos vg-rb-anexos" }, anexosDe(d.id).length ? anexosDe(d.id).map((a) => vgEl("div", { key: a.id, className: "vg-anexo" }, vgEl("button", { type: "button", className: "vg-anexo-nome", title: a.nome, onClick: () => vgRbVerAnexo(r.id, a, { onView, onNotify }), "data-testid": "vg-rb-anexo" }, vgEl(FileText, { size: 13 }), " ", a.nome))) : vgEl("span", { className: "vg-vazio" }, "Sem comprovantes")))),
      vgEl("div", { className: "vg-total-linha" }, vgEl("span", null, "TOTAL SOLICITADO"), vgEl("strong", null, vgBRL(r.total)))),
    aba === "historico" && vgEl("ol", { className: "vg-timeline", "data-testid": "vg-rb-historico" }, (dados.historico || []).map((h, i) => vgEl("li", { key: i }, vgEl("span", { className: "vg-tl-dot" }), vgEl("div", null, vgEl("strong", null, VG_RB_ROTULO_ACAO[h.acao] || h.acao), vgEl("span", { className: "vg-sub" }, ` · ${h.porNome} · ${vgDataHoraBR(h.em)}`), h.detalhe && vgEl("div", { className: "vg-sub" }, h.detalhe))))),
    aba === "emails" && admin && vgEl("div", { className: "table-wrap desktop-only" }, vgEl("table", { className: "company-table vg-mini-table", "data-testid": "vg-rb-emails" },
      vgEl("thead", null, vgEl("tr", null, ["E-mail", "Para", "CC", "Resultado", "Tentativas"].map((t) => vgEl("th", { key: t }, t)))),
      vgEl("tbody", null, (dados.emails || []).map((e) => vgEl("tr", { key: e.tipo }, vgEl("td", null, e.rotulo), vgEl("td", null, (e.para || []).join(", ")), vgEl("td", null, (e.cc || []).join(", ") || "—"),
        vgEl("td", null, VG_RB_ROTULO_EMAIL[e.status] || e.status, e.ultimoErro && e.status === "falha" && vgEl("div", { className: "vg-sub" }, e.ultimoErro), e.enviadoEm && vgEl("div", { className: "vg-sub" }, vgDataHoraBR(e.enviadoEm))), vgEl("td", { className: "mono" }, e.tentativas)))),
      (dados.emails || []).length === 0 && vgEl("tbody", null, vgEl("tr", null, vgEl("td", { colSpan: 5 }, "Nenhum e-mail disparado ainda."))))),
    aba === "emails" && admin && vgEl("div", { className: "company-cards mobile-only", "data-testid": "vg-rb-emails-cartoes" },
      (dados.emails || []).map((e) => vgEl("div", { key: e.tipo, className: "company-card-mobile" },
        vgEl("div", { className: "company-card-mobile-top" }, vgEl("strong", null, e.rotulo), vgEl("span", { className: "status-badge " + (e.status === "enviado" ? "status-ok" : e.status === "falha" ? "status-cancelada" : "status-andamento") }, VG_RB_ROTULO_EMAIL[e.status] || e.status)),
        vgEl("div", { className: "company-card-mobile-row" }, vgEl("span", null, "Para"), vgEl("span", null, (e.para || []).join(", ") || "—")),
        (e.cc || []).length > 0 && vgEl("div", { className: "company-card-mobile-row" }, vgEl("span", null, "CC"), vgEl("span", null, e.cc.join(", "))),
        e.ultimoErro && e.status === "falha" && vgEl("div", { className: "vg-sub" }, e.ultimoErro),
        vgEl("div", { className: "vg-sub" }, (e.enviadoEm ? vgDataHoraBR(e.enviadoEm) + " · " : "") + e.tentativas + " tentativa(s)"))),
      (dados.emails || []).length === 0 && vgEl("div", { className: "empty-state" }, "Nenhum e-mail disparado ainda.")),
    modal && modal.nome === "vg" && vgEl(VgAcaoModal, modal),
    modal && modal.nome === "fin" && vgEl(VgRbFinanceiroModal, { reembolsoId: r.id, onClose: () => setModal(null), onConfirmar: (x) => executar("enviar_financeiro", x, "E-mail enviado ao Financeiro.") }),
    modal && modal.nome === "pg" && vgEl(VgRbPagamentoModal, { total: r.total, onClose: () => setModal(null), onConfirmar: (x) => executar("registrar_pagamento", x, "Pagamento registrado.") }),
  );
}

/* ---------- Destinatários do fluxo (administrador) ---------- */
function VgRbConfig({ onVoltar, onNotify }) {
  const [gestor, setGestor] = useState("");
  const [fin, setFin] = useState([]);
  const [novo, setNovo] = useState("");
  const [meta, setMeta] = useState(null);
  const [emailOk, setEmailOk] = useState(true);
  const [erro, setErro] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [carregado, setCarregado] = useState(false);
  useEffect(() => {
    vgApi("GET", "/reembolsos/config/destinatarios").then((r) => { setGestor(r.config.gestorEmail || ""); setFin(r.config.financeiroEmails || []); setMeta(r.config); setEmailOk(!!r.emailConfigurado); setCarregado(true); }).catch((e) => { setErro(e.message); setCarregado(true); });
  }, []);
  const ER = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  function adicionar() {
    const e = novo.trim().toLowerCase();
    if (!e) return;
    if (!ER.test(e)) return setErro("E-mail do Financeiro inválido.");
    if (fin.includes(e)) return setErro("Este e-mail já está na lista.");
    setErro(null); setFin([...fin, e]); setNovo("");
  }
  async function salvar() {
    if (ocupado) return;
    if (!ER.test(gestor.trim())) return setErro("Informe um e-mail válido para o gestor.");
    const lista = novo.trim() && ER.test(novo.trim()) && !fin.includes(novo.trim().toLowerCase()) ? [...fin, novo.trim().toLowerCase()] : fin;
    setErro(null); setOcupado(true);
    try {
      const r = await vgApi("PUT", "/reembolsos/config/destinatarios", { corpo: { gestorEmail: gestor.trim(), financeiroEmails: lista } });
      setGestor(r.config.gestorEmail); setFin(r.config.financeiroEmails); setNovo(""); setMeta(r.config);
      onNotify?.("Destinatários salvos.", "info");
    } catch (e) { setErro(e.message); }
    setOcupado(false);
  }
  if (!carregado) return vgEl("div", { className: "empty-state" }, "Carregando...");
  return vgEl("div", { className: "vg-wizard", "data-testid": "vg-rb-config-tela" },
    vgEl("button", { type: "button", className: "link-btn vg-voltar", onClick: onVoltar }, vgEl(ArrowLeft, { size: 14 }), " Voltar"),
    vgEl("h2", { className: "vg-h2" }, "Destinatários do fluxo de reembolsos"),
    !emailOk && vgEl("div", { className: "vg-aviso-devolucao" }, vgEl(AlertTriangle, { size: 15 }), vgEl("div", null, "O envio de e-mails ainda não está configurado no servidor. Enquanto isso, os e-mails do fluxo ficam registrados como falha e podem ser reenviados depois.")),
    vgEl(FinErro, { erro }),
    vgEl(FinCampo, { rotulo: "Gestor responsável pela aprovação", dica: " (e-mail corporativo)" },
      vgEl("input", { type: "email", value: gestor, onChange: (e) => setGestor(e.target.value), placeholder: "gestor@grupoprimalog.com.br", "data-testid": "vg-rb-gestor" })),
    vgEl("p", { className: "vg-muted" }, "O gestor precisa estar cadastrado em Usuários com o perfil Administrador. Somente ele aprova ou reprova — uma única vez — e nunca a própria solicitação."),
    vgEl(FinCampo, { rotulo: "Financeiro — destinatários (opcional)", dica: " — sem lista, o envio vai para Cláudio R L <financeiro.recife@grupoprimalog.com.br>, com o solicitante e o gestor em cópia" },
      vgEl("div", { className: "vg-anexos" }, fin.map((e) => vgEl("div", { key: e, className: "vg-anexo" }, vgEl("span", { className: "vg-anexo-nome" }, e), vgEl("button", { type: "button", className: "vg-anexo-x", "aria-label": "Remover " + e, onClick: () => setFin(fin.filter((x) => x !== e)) }, vgEl(X, { size: 12 }))))),
      vgEl("div", { className: "vg-rb-add-email" },
        vgEl("input", { type: "email", value: novo, onChange: (e) => setNovo(e.target.value), onKeyDown: (e) => { if (e.key === "Enter") { e.preventDefault(); adicionar(); } }, placeholder: "financeiro@grupoprimalog.com.br", "data-testid": "vg-rb-fin-novo" }),
        vgEl("button", { type: "button", className: "mini-download-btn", onClick: adicionar, "data-testid": "vg-rb-fin-add" }, vgEl(Plus, { size: 13 }), " Adicionar"))),
    vgEl("p", { className: "vg-muted" }, "O e-mail ao Financeiro é enviado manualmente pelo gestor, depois da aprovação, em uma única mensagem: o primeiro endereço da lista (ou o padrão acima) vai em “Para” e os demais em “CC”."),
    meta && meta.atualizadoEm && vgEl("p", { className: "vg-sub" }, `Última alteração: ${meta.atualizadoPorNome || "—"} em ${vgDataHoraBR(meta.atualizadoEm)}`),
    vgEl("div", { className: "vg-wizard-acoes" }, vgEl("button", { type: "button", className: "doc-download-btn vg-enviar", onClick: salvar, disabled: ocupado, "data-testid": "vg-rb-config-salvar" }, ocupado ? "Salvando..." : "Salvar destinatários")));
}

/* ---------- Raiz da subárea ---------- */
function VgReembolsos({ me, onNotify, onView, abrirId, onAbrirConsumido }) {
  const [tela, setTela] = useState(abrirId ? { nome: "detalhe", id: abrirId } : { nome: "lista" });
  const [refresh, setRefresh] = useState(0);
  useEffect(() => { if (abrirId) { setTela({ nome: "detalhe", id: abrirId }); onAbrirConsumido?.(); } }, [abrirId]);
  const mudou = () => setRefresh((x) => x + 1);
  const lista = () => setTela({ nome: "lista" });
  if (tela.nome === "nova" || tela.nome === "editar") return vgEl(VgRbFormulario, { key: tela.id || "nova", me, id: tela.nome === "editar" ? tela.id : null, onNotify, onCancelar: () => (tela.id ? setTela({ nome: "detalhe", id: tela.id }) : lista()), onConcluido: (rid) => { mudou(); setTela({ nome: "detalhe", id: rid }); } });
  if (tela.nome === "detalhe") return vgEl(VgRbDetalhe, { key: tela.id, id: tela.id, me, onVoltar: () => { mudou(); lista(); }, onEditar: (rid) => setTela({ nome: "editar", id: rid }), onNotify, onView, onMudou: mudou });
  if (tela.nome === "config") return vgEl(VgRbConfig, { onVoltar: lista, onNotify });
  return vgEl(VgRbLista, { me, onAbrir: (rid) => setTela({ nome: "detalhe", id: rid }), onNova: () => setTela({ nome: "nova" }), onConfig: () => setTela({ nome: "config" }), onNotify, refreshKey: refresh });
}
