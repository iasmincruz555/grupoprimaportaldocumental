/* js/viagens/componentes.js — Viagens e Despesas: componentes e lista. */
/* ---------- componentes básicos ---------- */
function VgMoneyInput({ value, onChange, placeholder, disabled, ...resto }) {
  return vgEl("input", {
    type: "text", inputMode: "decimal", className: "vg-input-money", value, disabled, autoComplete: "off",
    placeholder: placeholder || "0,00",
    onChange: (e) => onChange(e.target.value.replace(/[^\d.,]/g, "")),
    onBlur: () => { const c = vgParseMoney(value); if (c !== null && value !== "") onChange(vgMoneyInput(c)); },
    ...resto,
  });
}
function VgAcaoModal({ titulo, subtitulo, icon, rotuloOk, motivo, motivoObrigatorio, motivoRotulo, valor, valorRotulo, valorInicial, onConfirmar, onClose, aviso }) {
  const [texto, setTexto] = useState("");
  const [dinheiro, setDinheiro] = useState(valorInicial ? vgMoneyInput(valorInicial) : "");
  const [erro, setErro] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  async function enviar(e) {
    e.preventDefault();
    if (ocupado) return;
    if (motivo && motivoObrigatorio && texto.trim().length < 3) return setErro("Informe o motivo.");
    let cents;
    if (valor) {
      cents = vgParseMoney(dinheiro);
      if (cents === null || cents <= 0) return setErro("Informe um valor válido.");
    }
    setErro(null);
    setOcupado(true);
    try {
      await onConfirmar({ motivo: texto.trim(), observacao: texto.trim(), valor: cents });
    } catch (err) {
      setErro(err.message || "Não foi possível concluir.");
      setOcupado(false);
    }
  }
  return vgEl(
    FinModal,
    { titulo, subtitulo, icon, onClose },
    vgEl(
      "form",
      { onSubmit: enviar },
      vgEl(FinErro, { erro }),
      aviso && vgEl("p", { className: "homolog-bases-hint" }, aviso),
      valor && vgEl(FinCampo, { rotulo: valorRotulo || "Valor" }, vgEl(VgMoneyInput, { value: dinheiro, onChange: setDinheiro })),
      motivo && vgEl(FinCampo, { rotulo: motivoRotulo || "Motivo", dica: motivoObrigatorio ? " (obrigatório)" : " (opcional)" }, vgEl("textarea", { value: texto, onChange: (e) => setTexto(e.target.value), autoFocus: true, maxLength: 1000 })),
      vgEl(FinAcoesForm, { onCancel: onClose, ocupado, rotuloOk, rotuloOcupado: "Enviando..." }),
    ),
  );
}
function VgAnexos({ viagemId, tipo, itemId, anexos, editavel, onAnexado, onRemovido, onView, onNotify, antesDeAnexar, compacto }) {
  const [enviando, setEnviando] = useState(false);
  const inputRef = useRef(null);
  const lista = (anexos || []).filter((a) => a.tipo === tipo && (a.itemId || null) === (itemId || null));
  async function escolher(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    const mime = vgMimeDoArquivo(file);
    if (!["application/pdf", "image/jpeg", "image/png"].includes(mime)) return onNotify?.("Formato não permitido. Envie PDF, JPG, JPEG ou PNG.", "error");
    if (file.size > 8 * 1024 * 1024) return onNotify?.("Arquivo muito grande (máximo 8 MB).", "error");
    setEnviando(true);
    try {
      if (antesDeAnexar) await antesDeAnexar();
      const conteudoBase64 = await vgLerArquivoBase64(file);
      const r = await vgApi("POST", `/viagens/${encodeURIComponent(viagemId)}/anexos`, { corpo: { tipo, itemId: itemId || undefined, nome: file.name, mime, conteudoBase64 } });
      onAnexado?.(r.anexo);
    } catch (err) {
      onNotify?.(err.message || "Não foi possível enviar o arquivo.", "error");
    }
    setEnviando(false);
  }
  async function remover(a) {
    try {
      await vgApi("DELETE", `/viagens/${encodeURIComponent(viagemId)}/anexos/${encodeURIComponent(a.id)}`);
      onRemovido?.(a);
    } catch (err) {
      onNotify?.(err.message || "Não foi possível remover.", "error");
    }
  }
  return vgEl(
    "div",
    { className: "vg-anexos" + (compacto ? " vg-anexos-compacto" : "") },
    lista.map((a) =>
      vgEl(
        "div",
        { key: a.id, className: "vg-anexo" },
        vgEl("button", { type: "button", className: "vg-anexo-nome", title: a.nome, onClick: () => vgVerAnexo(viagemId, a, { onView, onNotify }) }, vgEl(FileText, { size: 13 }), " ", a.nome),
        editavel && vgEl("button", { type: "button", className: "vg-anexo-x", "aria-label": "Remover " + a.nome, onClick: () => remover(a) }, vgEl(X, { size: 12 })),
      ),
    ),
    editavel &&
      vgEl(
        "label",
        { className: "mini-download-btn vg-anexar" + (enviando ? " vg-desabilitado" : "") },
        vgEl(UploadCloud, { size: 13 }),
        enviando ? " Enviando..." : lista.length ? " Anexar outro" : " Anexar arquivo",
        vgEl("input", { ref: inputRef, type: "file", accept: ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png", onChange: escolher, disabled: enviando, hidden: true }),
      ),
    !editavel && lista.length === 0 && vgEl("span", { className: "vg-vazio" }, "—"),
  );
}

/* ---------- estados do módulo ---------- */
function VgNaoConfigurado() {
  return vgEl(
    "div",
    { className: "vg-setup", "data-testid": "vg-setup" },
    vgEl(AlertTriangle, { size: 20 }),
    vgEl("h2", null, "Módulo ainda não configurado"),
    vgEl("p", null, "O módulo Viagens e Despesas já está instalado no portal, mas ainda falta ligar o Firebase. Nada é simulado: enquanto isso, a tela não permite entrar nem registrar viagens."),
    vgEl("p", { className: "vg-muted" }, "Siga o passo a passo do arquivo LEIA-ME-VIAGENS.md (Firebase Authentication → copiar a “Web API key” para a constante VG_FIREBASE_API_KEY → publicar o portal)."),
  );
}

/* ---------- Lista / painel ---------- */
const VG_GRUPOS = {
  emAnalise: { label: "Em análise", status: ["aguardando_aprovacao"], icon: Clock },
  aprovadas: { label: "Aprovadas", status: ["aprovada", "adiantamento_solicitado", "adiantamento_liberado"], icon: CheckCircle2 },
  emAndamento: { label: "Em andamento", status: ["viagem_em_andamento"], icon: MapPin },
  prestacoesPendentes: { label: "Prestações pendentes", status: ["aguardando_prestacao", "ajuste_solicitado"], icon: AlertTriangle },
  prestacoesEnviadas: { label: "Prestações enviadas", status: ["prestacao_em_analise"], icon: Send },
  concluidas: { label: "Concluídas", status: ["finalizada"], icon: CheckCircle2 },
};
function vgFiltrarLista(lista, { escopo, grupo, busca }) {
  let l = lista;
  if (escopo === "minhas") l = l.filter((v) => v.ehDono);
  if (escopo === "aprovacoes") l = l.filter((v) => ["aguardando_aprovacao", "prestacao_em_analise"].includes(v.status));
  if (grupo && VG_GRUPOS[grupo]) l = l.filter((v) => VG_GRUPOS[grupo].status.includes(v.status));
  const q = String(busca || "").trim().toLowerCase();
  if (q) l = l.filter((v) => `${v.consultorNome} ${v.cliente} ${v.destinoCidade} ${v.destinoUF} ${v.motivo}`.toLowerCase().includes(q));
  return l;
}
function VgLista({ me, escopo, onAbrir, onNova, onNotify, refreshKey, usuarios, tituloFixo }) {
  const admin = me.perfil === "administrador";
  const chaveInicial = JSON.stringify({ consultorId: escopo === "minhas" ? me.uid : "", destino: "", de: "", ate: "", status: "" });
  const emCache = vgCache.dono === vgDonoPortal ? vgCache.listas[chaveInicial] : null;
  const primeiraBusca = useRef(true);
  const [lista, setLista] = useState(emCache ? emCache.viagens : null);
  const [resumo, setResumo] = useState(emCache ? emCache.resumo : null);
  const [grupo, setGrupo] = useState(null);
  const [busca, setBusca] = useState("");
  const [fConsultor, setFConsultor] = useState("");
  const [fDestino, setFDestino] = useState("");
  const [fDe, setFDe] = useState("");
  const [fAte, setFAte] = useState("");
  const [fStatus, setFStatus] = useState("");
  const [erro, setErro] = useState(null);
  const [modal, setModal] = useState(null);
  const [tick, setTick] = useState(0);
  // Escopo "minhas" (inclui a Visão geral): o servidor já devolve — e o painel já soma — só as viagens da própria pessoa.
  const filtrosServidor = { consultorId: escopo === "minhas" ? me.uid : (admin ? fConsultor : ""), destino: fDestino, de: fDe, ate: fAte, status: fStatus };
  const chave = JSON.stringify(filtrosServidor);
  useEffect(() => {
    let vivo = true;
    // 1ª busca da tela: sem espera (o debounce de 200 ms é só para quem digita/muda filtros).
    const espera = primeiraBusca.current ? 0 : 200;
    primeiraBusca.current = false;
    const t = setTimeout(() => {
      vgBuscarLista(filtrosServidor, chave)
        .then((l) => { if (vivo) { setLista(l.viagens); setResumo(l.resumo); setErro(null); } })
        .catch((e) => { if (vivo) setErro(e.message); });
    }, espera);
    return () => { vivo = false; clearTimeout(t); };
  }, [chave, refreshKey, tick]);
  const visiveis = lista ? vgFiltrarLista(lista, { escopo, grupo, busca }) : [];
  const titulo = tituloFixo || (escopo === "aprovacoes" ? "Aprovações" : escopo === "minhas" ? "Minhas viagens" : admin ? "Visão geral" : me.perfil === "financeiro" ? "Viagens na etapa financeira" : "Minhas viagens");
  const R = resumo || {};
  const cards = admin && escopo !== "minhas"
    ? [
        ["emAnalise", "Aguardando aprovação", R.emAnalise], ["emAndamento", "Em andamento", R.emAndamento],
        ["prestacoesPendentes", "Prestações pendentes", R.prestacoesPendentes], ["prestacoesEnviadas", "Prestações em análise", R.prestacoesEnviadas], ["concluidas", "Concluídas", R.concluidas],
      ]
    : Object.entries(VG_GRUPOS).map(([k, g]) => [k, g.label, { emAnalise: R.emAnalise, aprovadas: R.aprovadas, emAndamento: R.emAndamento, prestacoesPendentes: R.prestacoesPendentes, prestacoesEnviadas: R.prestacoesEnviadas, concluidas: R.concluidas }[k]]);
  async function executar(v, acao, entrada) {
    await vgApi("POST", `/viagens/${encodeURIComponent(v.id)}/acoes/${acao}`, { corpo: entrada || {} });
    setModal(null);
    setTick((t) => t + 1);
    onNotify?.(VG_MSG_ACAO[acao] || "Pronto.", "info");
  }
  function acoesRapidas(v) {
    const a = v.acoes || [];
    const btns = [];
    if (a.includes("aprovar")) btns.push(["aprovar", "Aprovar", "vg-btn-ok"]);
    if (a.includes("devolver")) btns.push(["devolver", "Devolver para ajuste", "vg-btn-neutro"]);
    if (a.includes("reprovar")) btns.push(["reprovar", "Reprovar", "vg-btn-perigo"]);
    if (a.includes("aprovar_prestacao")) btns.push(["aprovar_prestacao", "Aprovar prestação", "vg-btn-ok"]);
    if (a.includes("solicitar_ajuste")) btns.push(["solicitar_ajuste", "Solicitar ajuste", "vg-btn-neutro"]);
    return btns;
  }
  function abrirModal(v, acao) {
    const cfg = vgConfigModalAcao(v, acao);
    if (cfg) setModal({ ...cfg, onClose: () => setModal(null), onConfirmar: (x) => executar(v, acao, x) });
  }
  const colunasAdmin = admin || me.perfil === "financeiro";
  return vgEl(
    "div",
    { className: "vg-lista", "data-testid": "vg-lista" },
    vgEl(
      "div",
      { className: "vg-toolbar" },
      vgEl("h2", { className: "vg-h2" }, titulo),
      vgEl(
        "div",
        { className: "vg-toolbar-btns" },
        admin && escopo !== "minhas" && vgEl("button", { type: "button", className: "mini-download-btn", onClick: () => vgBaixarBlob("/exportar.xlsx" + vgQuery(filtrosServidor), "viagens-e-despesas.xlsx", onNotify) }, vgEl(Download, { size: 13 }), " Exportar Excel"),
        me.podeCriar && escopo !== "aprovacoes" && vgEl("button", { type: "button", className: "mini-download-btn", onClick: () => vgBaixarBlob("/modelo.xlsx", "Modelo - Viagens e Despesas.xlsx", onNotify), "data-testid": "vg-modelo-lista" }, vgEl(Download, { size: 13 }), " Baixar planilha modelo"),
        me.podeCriar && escopo !== "aprovacoes" && vgEl("button", { type: "button", className: "kpi-new-homolog-btn", onClick: onNova, "data-testid": "vg-nova" }, vgEl(Plus, { size: 14 }), " Nova viagem"),
      ),
    ),
    erro && vgEl("div", { className: "fin-banner" }, vgEl(AlertTriangle, { size: 15 }), " ", erro),
    escopo !== "aprovacoes" &&
      vgEl("div", { className: "fin-kpi-grid vg-kpis" }, cards.map(([k, label, valor]) => vgEl(KpiCard, { key: k, icon: VG_GRUPOS[k].icon, label, value: valor === undefined ? "—" : valor, tone: grupo === k ? "accent" : "default", onClick: () => setGrupo(grupo === k ? null : k) }))),
    admin && escopo === "todas" && resumo &&
      vgEl("div", { className: "vg-money-kpis", "data-testid": "vg-money-kpis" },
        [["Total de viagens", resumo.total, true], ["Adiantamentos", vgBRL(resumo.totalAdiantamentos)], ["Realizado (finalizadas)", vgBRL(resumo.totalRealizado)], ["A devolver", vgBRL(resumo.totalDevolver)], ["A reembolsar", vgBRL(resumo.totalReembolsar)]]
          .map(([l, v]) => vgEl("div", { key: l, className: "vg-money-kpi" }, vgEl("span", null, l), vgEl("strong", null, v)))),
    vgEl(
      "div",
      { className: "vg-filtros" },
      vgEl("input", { className: "vg-filtro-busca", placeholder: "Buscar por cliente, destino, motivo...", value: busca, onChange: (e) => setBusca(e.target.value) }),
      admin && escopo !== "minhas" && vgEl("select", { value: fConsultor, onChange: (e) => setFConsultor(e.target.value), "aria-label": "Consultor" }, vgEl("option", { value: "" }, "Todos os consultores"), (usuarios || []).filter((u) => u.ativo).map((u) => vgEl("option", { key: u.uid, value: u.uid }, u.nome))),
      vgEl("select", { value: fStatus, onChange: (e) => setFStatus(e.target.value), "aria-label": "Status" }, vgEl("option", { value: "" }, "Todos os status"), Object.entries(VG_STATUS_META).filter(([k]) => k !== "rascunho" || me.podeCriar).map(([k, m]) => vgEl("option", { key: k, value: k }, m.label))),
      vgEl("input", { placeholder: "Destino", value: fDestino, onChange: (e) => setFDestino(e.target.value) }),
      vgEl("label", { className: "vg-filtro-data" }, vgEl("span", null, "Saída de"), vgEl("input", { type: "date", value: fDe, onChange: (e) => setFDe(e.target.value) })),
      vgEl("label", { className: "vg-filtro-data" }, vgEl("span", null, "até"), vgEl("input", { type: "date", value: fAte, onChange: (e) => setFAte(e.target.value) })),
      (grupo || busca || fConsultor || fDestino || fDe || fAte || fStatus) && vgEl("button", { type: "button", className: "filters-clear-btn filters-clear-inline", onClick: () => { setGrupo(null); setBusca(""); setFConsultor(""); setFDestino(""); setFDe(""); setFAte(""); setFStatus(""); } }, "Limpar"),
    ),
    vgEl(
      "div",
      { className: "table-wrap desktop-only" },
      vgEl(
        "table",
        { className: "company-table vg-table" },
        vgEl("thead", null, vgEl("tr", null, ["Viagem", colunasAdmin && "Consultor", "Destino", "Período", escopo === "aprovacoes" ? "Valor / Adiantamento" : "Valor", "Status", "Última atualização", "Ação"].filter(Boolean).map((t) => vgEl("th", { key: t }, t)))),
        vgEl(
          "tbody",
          null,
          visiveis.map((v) =>
            vgEl(
              "tr",
              { key: v.id, onClick: () => onAbrir(v.id), style: { cursor: "pointer" } },
              vgEl("td", null, vgEl("strong", null, v.cliente || "(sem cliente)"), vgEl("div", { className: "vg-sub" }, v.motivo)),
              colunasAdmin && vgEl("td", null, v.consultorNome),
              vgEl("td", null, vgDestino(v)),
              vgEl("td", { className: "mono" }, vgPeriodo(v)),
              vgEl("td", { className: "mono" }, vgBRL(v.totalEstimado), escopo === "aprovacoes" && vgEl("div", { className: "vg-sub" }, "Adiant.: " + vgBRL(v.adiantamentoSolicitado))),
              vgEl("td", null, vgEl(VgStatusBadge, { status: v.status, label: v.statusLabel })),
              vgEl("td", { className: "mono" }, vgDataHoraBR(v.atualizadoEm)),
              vgEl(
                "td",
                { onClick: (e) => e.stopPropagation(), className: "vg-acoes-cell" },
                escopo === "aprovacoes" ? acoesRapidas(v).map(([a, l, c]) => vgEl("button", { key: a, type: "button", className: "vg-btn " + c, onClick: () => abrirModal(v, a) }, l)) : null,
                vgEl("button", { type: "button", className: "link-btn", onClick: () => onAbrir(v.id) }, v.status === "rascunho" || v.status === "devolvida" ? "Continuar " : "Ver ", vgEl(ChevronRight, { size: 13 })),
              ),
            ),
          ),
        ),
      ),
      lista && visiveis.length === 0 && vgEl("div", { className: "empty-state" }, lista.length === 0 ? (escopo === "aprovacoes" ? "Nenhuma solicitação aguardando sua análise." : "Nenhuma viagem registrada ainda.") : "Nenhuma viagem encontrada para os filtros."),
      !lista && !erro && vgEl("div", { className: "empty-state" }, "Carregando..."),
    ),
    vgEl(
      "div",
      { className: "company-cards mobile-only" },
      visiveis.map((v) =>
        vgEl(
          "div",
          { key: v.id, className: "company-card-mobile", onClick: () => onAbrir(v.id) },
          vgEl("div", { className: "company-card-mobile-top" }, vgEl("span", { className: "company-mini-tag" }, vgDestino(v)), vgEl(VgStatusBadge, { status: v.status, label: v.statusLabel })),
          colunasAdmin && vgEl("div", { className: "company-card-mobile-row" }, vgEl("span", null, "Consultor"), vgEl("span", null, v.consultorNome)),
          vgEl("div", { className: "company-card-mobile-row" }, vgEl("span", null, "Cliente"), vgEl("span", null, v.cliente)),
          vgEl("div", { className: "company-card-mobile-row" }, vgEl("span", null, "Período"), vgEl("span", null, vgPeriodo(v))),
          vgEl("div", { className: "company-card-mobile-row" }, vgEl("span", null, "Valor"), vgEl("span", null, vgBRL(v.totalEstimado))),
          escopo === "aprovacoes" && vgEl("div", { className: "vg-acoes-cell", onClick: (e) => e.stopPropagation() }, acoesRapidas(v).map(([a, l, c]) => vgEl("button", { key: a, type: "button", className: "vg-btn " + c, onClick: () => abrirModal(v, a) }, l))),
          vgEl("div", { className: "company-card-mobile-cta" }, "Abrir ", vgEl(ChevronRight, { size: 13 })),
        ),
      ),
      lista && visiveis.length === 0 && vgEl("div", { className: "empty-state" }, "Nenhuma viagem encontrada."),
    ),
    modal && vgEl(VgAcaoModal, modal),
  );
}

