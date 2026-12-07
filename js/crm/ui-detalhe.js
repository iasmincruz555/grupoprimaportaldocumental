/* js/crm/ui-detalhe.js — CRM Comercial: detalhe do negócio. */
/* ---------- linha de atividade (usada no detalhe e na aba Atividades) ---------- */
function CrmAtividadeLinha({ ctx, a, mostrarNegocio }) {
  const h = crmH;
  const sit = crmSituacaoAtividade(a, ctx.hoje);
  const meta = CRM_SITUACAO_META[sit];
  const neg = ctx.negocioPorId[a.negocioId];
  const pendente = a.status === "agendada";
  const pode = crmPodeEditar(a, "responsavel", ctx.currentUser);
  const con = ctx.contatoPorId[a.contatoId];
  return h(
    "div",
    { className: "crm-ativ-linha", "data-testid": "crm-atividade" },
    h(
      "button",
      { type: "button", className: "crm-check" + (a.status === "concluida" ? " feito" : ""), disabled: !pendente || !pode, title: pendente ? "Concluir atividade" : meta.label, "aria-label": "Concluir atividade", "data-testid": "crm-concluir", onClick: () => ctx.ui.concluir(a) },
      a.status === "concluida" ? h(CheckCircle2, { size: 14 }) : null,
    ),
    h(
      "div",
      { className: "corpo" },
      h("div", { className: "tit", style: a.status === "cancelada" ? { textDecoration: "line-through", color: "var(--carvao)" } : undefined }, a.titulo),
      h(
        "div",
        { className: "meta" },
        h("span", { className: "crm-ativ " + meta.cls }, meta.label),
        h("span", null, crmCategoriaLabel(a)),
        h("span", null, crmDataBr(a.data) + (a.hora ? " às " + a.hora : "")),
        a.prazo ? h("span", null, "Prazo " + crmDataBr(a.prazo)) : null,
        a.prioridade && a.prioridade !== "media" ? h("span", { className: "crm-pill " + a.prioridade }, "Prioridade " + (a.prioridade === "alta" ? "alta" : "baixa")) : null,
        a.responsavel ? h("span", null, a.responsavel.nome) : null,
        con ? h("span", null, crmNomeContato(con)) : null,
        mostrarNegocio && neg ? h("button", { type: "button", className: "crm-btn crm-btn-ghost crm-btn-sm", style: { padding: 0, textDecoration: "underline" }, onClick: () => ctx.abrirNegocio(neg.id) }, crmNomeEmpresa(ctx.empresaPorId[neg.empresaId]) + " — " + neg.titulo) : null,
      ),
      a.descricao ? h("div", { style: { fontSize: 12.5, color: "var(--carvao)", marginTop: 3, whiteSpace: "pre-wrap" } }, a.descricao) : null,
      a.resultado ? h("div", { className: "crm-tl-nota" }, "Resultado: " + a.resultado) : null,
    ),
    pendente && pode
      ? h(
          "div",
          { style: { display: "flex", gap: 4 } },
          h("button", { type: "button", className: "crm-btn crm-btn-sm", title: "Editar ou reagendar", "aria-label": "Editar atividade", onClick: () => ctx.ui.editarAtividade(a) }, h(Pencil, { size: 13 })),
          h("button", { type: "button", className: "crm-btn crm-btn-sm crm-btn-bad", title: "Cancelar atividade", "aria-label": "Cancelar atividade", onClick: () => ctx.ui.cancelarAtividade(a) }, h(XCircle, { size: 13 })),
        )
      : null,
  );
}
function CrmTimeline({ ctx, negocio }) {
  const h = crmH;
  const eventos = (negocio.historico || []).slice().sort((a, b) => String(b.at).localeCompare(String(a.at)));
  if (eventos.length === 0) return h("div", { className: "crm-vazio" }, "Sem eventos registrados.");
  return h(
    "div",
    { className: "crm-timeline", "data-testid": "crm-timeline" },
    eventos.map((e) => {
      const cls = e.evento === "anotacao" ? "nota" : /^atividade/.test(e.evento) ? "ativ" : e.evento === "ganho" ? "ganho" : e.evento === "perdido" ? "perdido" : "";
      return h(
        "div",
        { key: e.id, className: "crm-tl-item " + cls },
        e.evento === "anotacao" ? h("div", null, "Anotação adicionada.", h("div", { className: "crm-tl-nota" }, e.texto)) : h("div", null, crmTextoEvento(e, ctx.config, negocio)),
        h("div", { className: "crm-tl-meta" }, `${e.usuario || "—"} · ${crmDataHoraBr(e.at)}`),
      );
    }),
  );
}
function CrmArquivosAba({ ctx, negocio, podeEditar }) {
  const h = crmH;
  const inputRef = useRef(null);
  const [enviando, setEnviando] = useState(false);
  const anexos = negocio.anexos || [];
  async function escolher(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setEnviando(true);
    await ctx.ops.anexar(negocio, files);
    setEnviando(false);
  }
  return h(
    "div",
    null,
    podeEditar &&
      h(
        "div",
        { style: { marginBottom: 12 } },
        h("input", { ref: inputRef, type: "file", multiple: true, style: { display: "none" }, onChange: escolher, "data-testid": "crm-input-arquivo" }),
        h("button", { type: "button", className: "crm-btn", disabled: enviando, onClick: () => inputRef.current && inputRef.current.click() }, h(UploadCloud, { size: 14 }), enviando ? " Enviando…" : " Anexar arquivos"),
        h("span", { style: { fontSize: 12, color: "var(--carvao)", marginLeft: 10 } }, "Propostas, cotações, contratos, apresentações (até 20 MB cada)."),
      ),
    anexos.length === 0
      ? h("div", { className: "crm-vazio" }, "Nenhum arquivo anexado.")
      : anexos.map((a) =>
          h(
            "div",
            { key: a.id, className: "crm-arquivo", "data-testid": "crm-arquivo" },
            h("div", null, h("b", null, a.nome), h("div", { style: { fontSize: 11.5, color: "var(--carvao)" } }, `${a.tamanho ? formatBytes(a.tamanho) + " · " : ""}${a.enviadoPor || "—"} · ${crmDataHoraBr(a.enviadoEm)}${a.armazenamentoPendente ? " · salvo só nesta sessão" : ""}`)),
            h(
              "div",
              { style: { display: "flex", gap: 6 } },
              h("button", { type: "button", className: "crm-btn crm-btn-sm", onClick: () => viewHomologAnexo(a, { onView: ctx.onView, onNotify: ctx.onNotify }) }, h(Eye, { size: 13 }), " Ver"),
              h("button", { type: "button", className: "crm-btn crm-btn-sm", onClick: () => downloadHomologAnexo(a, { onNotify: ctx.onNotify }) }, h(Download, { size: 13 }), " Baixar"),
              podeEditar && h("button", { type: "button", className: "crm-btn crm-btn-sm crm-btn-bad", onClick: () => ctx.ops.removerAnexo(negocio, a), "aria-label": "Remover arquivo" }, h(Trash2, { size: 13 })),
            ),
          ),
        ),
  );
}
function CrmNegocioDetalhe({ ctx, negocioId }) {
  const h = crmH;
  const [aba, setAba] = useState("atividades");
  const [nota, setNota] = useState("");
  const [salvandoNota, setSalvandoNota] = useState(false);
  const [confirmaExcluir, setConfirmaExcluir] = useState(false);
  const n = ctx.negocioPorId[negocioId];
  if (!n || n.excluido) {
    return h("div", { className: "view" }, h("button", { className: "crm-btn", onClick: ctx.voltar }, h(ArrowLeft, { size: 14 }), " Voltar"), h("div", { className: "crm-vazio", style: { marginTop: 14 } }, "Este negócio não está disponível (foi removido ou você não tem acesso a ele)."));
  }
  const funil = crmFunilPorId(ctx.config, n.funilId);
  const emp = ctx.empresaPorId[n.empresaId];
  const pode = crmPodeEditar(n, "responsavel", ctx.currentUser);
  const aberto = n.status === "aberto";
  const atividades = crmOrdenarAtividades(crmAtividadesDoNegocio(n.id, ctx.atividades));
  const pend = atividades.filter((a) => a.status === "agendada");
  const feitas = atividades.filter((a) => a.status !== "agendada").reverse();
  const contatosIds = n.contatosIds && n.contatosIds.length ? n.contatosIds : n.contatoId ? [n.contatoId] : [];
  const sit = aberto ? ctx.proxima[n.id] : null;
  const etapasAbertas = crmEtapas(funil, { inativas: true }).filter((e) => !e.tipo && (e.ativa !== false || e.id === n.etapaId));
  const idxAtual = etapasAbertas.findIndex((e) => e.id === n.etapaId);
  const notas = (n.historico || []).filter((e) => e.evento === "anotacao").sort((a, b) => String(b.at).localeCompare(String(a.at)));
  async function addNota(e) {
    e.preventDefault();
    if (!nota.trim() || salvandoNota) return;
    setSalvandoNota(true);
    const r = await ctx.ops.anotar(n, nota.trim());
    setSalvandoNota(false);
    if (r && r.ok) setNota("");
  }
  const kv = (rot, val) => h("div", null, h("small", null, rot), h("span", null, val == null || val === "" ? "—" : val));
  return h(
    "div",
    { className: "view crm-view", "data-testid": "crm-detalhe" },
    h("button", { className: "crm-btn crm-btn-sm", style: { marginBottom: 12 }, onClick: ctx.voltar }, h(ArrowLeft, { size: 13 }), " Voltar aos negócios"),
    h(
      "div",
      { className: "crm-det-head" },
      h(
        "div",
        null,
        h("h2", null, crmNomeEmpresa(emp)),
        h("div", { style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", color: "var(--carvao)", fontSize: 13 } }, h("span", null, n.titulo), h("span", { className: "crm-pill " + (aberto ? "aberto" : n.status) }, aberto ? crmNomeEtapa(ctx.config, n.funilId, n.etapaId) : n.status === "ganho" ? "Ganho" : "Perdido"), sit ? h(CrmIndicadorAtividade, { situacao: sit }) : null),
      ),
      h(
        "div",
        { className: "crm-det-actions" },
        aberto && pode && h("button", { className: "crm-btn crm-btn-ok", "data-testid": "crm-btn-ganho", onClick: () => ctx.ui.ganho(n) }, "Ganho"),
        aberto && pode && h("button", { className: "crm-btn crm-btn-bad", "data-testid": "crm-btn-perdido", onClick: () => ctx.ui.perdido(n) }, "Perdido"),
        aberto && pode && h("button", { className: "crm-btn", "data-testid": "crm-btn-agendar", onClick: () => ctx.ui.novaAtividade(n) }, h(Plus, { size: 14 }), " Atividade"),
        pode && h("button", { className: "crm-btn", "data-testid": "crm-btn-editar", onClick: () => ctx.ui.editarNegocio(n) }, h(Pencil, { size: 14 }), " Editar"),
        n.status === "ganho" && pode && !n.homologacao && h("button", { className: "crm-btn crm-btn-primary", "data-testid": "crm-btn-homologacao", onClick: () => ctx.iniciarHomologacao(n) }, h(ShieldCheck, { size: 14 }), " Iniciar Homologação"),
        !aberto && ctx.admin && h("button", { className: "crm-btn", "data-testid": "crm-btn-reabrir", onClick: () => ctx.ui.reabrir(n) }, h(RefreshCw, { size: 14 }), " Reabrir"),
        pode && h("button", { className: "crm-btn crm-btn-bad", "aria-label": "Excluir negócio", onClick: () => setConfirmaExcluir(true) }, h(Trash2, { size: 14 })),
      ),
    ),
    n.status !== "aberto"
      ? h("div", { className: "crm-aviso " + (n.status === "ganho" ? "info" : ""), style: { marginBottom: 14 } }, n.status === "ganho" ? `Negócio ganho em ${crmDataBr(n.dataConclusao)}${n.valorFinal != null ? " — valor final " + crmMoeda(n.valorFinal) : ""}.` : `Negócio perdido em ${crmDataBr(n.dataConclusao)}. Motivo: ${(n.motivoPerda && n.motivoPerda.motivo) || "—"}${n.motivoPerda && n.motivoPerda.observacao ? " — " + n.motivoPerda.observacao : ""}`)
      : null,
    h(
      "div",
      { className: "crm-prog", "data-testid": "crm-progresso" },
      etapasAbertas.map((e, i) =>
        h("button", { key: e.id, type: "button", className: !aberto ? "feita" : i < idxAtual ? "feita" : i === idxAtual ? "atual" : "", disabled: !aberto || !pode || i === idxAtual, title: aberto && pode ? "Mover para " + e.nome : e.nome, onClick: () => ctx.moverPara(n, e) }, e.nome),
      ),
    ),
    h(
      "div",
      { className: "crm-det-grid" },
      h(
        "div",
        null,
        h(
          "div",
          { className: "crm-painel" },
          h("h3", null, "Resumo"),
          h(
            "div",
            { className: "crm-kv" },
            kv("Valor estimado", n.valor != null ? crmMoeda(n.valor) : "—"),
            n.status === "ganho" && n.valorFinal != null ? kv("Valor final", crmMoeda(n.valorFinal)) : null,
            kv("Previsão de fechamento", n.previsaoFechamento ? crmDataBr(n.previsaoFechamento) : "—"),
            kv("Origem do lead", n.origem),
            kv("Tipo de operação", n.tipoOperacao),
            kv("Responsável", n.responsavel && n.responsavel.nome),
            kv("Criado por", `${(n.criadoPor && n.criadoPor.nome) || "—"} em ${crmDataBr(n.criadoEm)}`),
            kv("Última movimentação", crmDataBr(n.ultimaMovimentacaoEm || n.criadoEm)),
            n.etiquetas && n.etiquetas.length ? h("div", null, h("small", null, "Etiquetas"), h(CrmEtiquetas, { ids: n.etiquetas, etiquetas: ctx.config.listas.etiquetas })) : null,
            n.observacoes ? kv("Observações", h("span", { style: { whiteSpace: "pre-wrap" } }, n.observacoes)) : null,
          ),
        ),
        h(
          "div",
          { className: "crm-painel" },
          h("h3", null, "Empresa", emp && h("button", { className: "crm-btn crm-btn-ghost crm-btn-sm", onClick: () => ctx.irParaEmpresa(emp.id) }, "Ver")),
          emp
            ? h("div", { className: "crm-kv" }, kv("Razão social", emp.razaoSocial), kv("CNPJ", emp.cnpj ? crmFormatarCnpj(emp.cnpj) : "—"), kv("Segmento", emp.segmento), kv("Local", [emp.cidade, emp.uf].filter(Boolean).join("/")), emp.site ? kv("Site", h("a", { href: crmNormalizarUrl(emp.site), target: "_blank", rel: "noopener noreferrer", style: { color: "var(--crm-info)" } }, emp.site)) : null)
            : h("div", { className: "crm-vazio" }, "Empresa não disponível."),
        ),
        h(
          "div",
          { className: "crm-painel" },
          h("h3", null, "Contatos"),
          contatosIds.length === 0
            ? h("div", { style: { fontSize: 13, color: "var(--carvao)" } }, "Nenhum contato vinculado.")
            : contatosIds.map((id) => {
                const c = ctx.contatoPorId[id];
                if (!c) return null;
                return h(
                  "div",
                  { key: id, className: "crm-contato" },
                  h("b", null, crmNomeContato(c)),
                  id === n.contatoId ? h("span", { className: "crm-pill aberto", style: { marginLeft: 6 } }, "Principal") : null,
                  c.cargo ? h("div", null, c.cargo) : null,
                  c.email ? h("div", null, h("a", { href: "mailto:" + c.email }, c.email)) : null,
                  c.telefone ? h("div", null, crmDigitos(c.telefone)) : null,
                  c.whatsapp ? h("div", null, "WhatsApp: " + crmDigitos(c.whatsapp)) : null,
                );
              }),
        ),
        n.homologacao
          ? h(
              "div",
              { className: "crm-painel", "data-testid": "crm-homologacao-vinculada" },
              h("h3", null, "Homologação vinculada"),
              h("div", { style: { fontSize: 13, display: "flex", flexDirection: "column", gap: 8 } }, h("span", null, `Iniciada em ${crmDataBr(n.homologacao.criadoEm)} por ${n.homologacao.criadoPor || "—"}.`), h("button", { className: "crm-btn crm-btn-sm", onClick: () => ctx.abrirHomologacao(n.homologacao.id) }, "Abrir na Homologação")),
            )
          : null,
      ),
      h(
        "div",
        null,
        h(
          "div",
          { className: "crm-tabs-mini", role: "tablist" },
          [["atividades", "Atividades (" + pend.length + ")"], ["historico", "Histórico"], ["notas", "Anotações (" + notas.length + ")"], ["arquivos", "Arquivos (" + (n.anexos || []).length + ")"]].map(([k, r]) => h("button", { key: k, role: "tab", "aria-selected": aba === k, className: aba === k ? "on" : "", "data-testid": "crm-aba-" + k, onClick: () => setAba(k) }, r)),
        ),
        aba === "atividades" &&
          h(
            "div",
            null,
            aberto && pode && pend.length === 0 ? h("div", { className: "crm-aviso", style: { marginBottom: 10 } }, h(AlertTriangle, { size: 14 }), "Este negócio está sem próxima atividade.", h("button", { className: "crm-btn crm-btn-sm", onClick: () => ctx.ui.novaAtividade(n) }, "Agendar agora")) : null,
            pend.map((a) => h(CrmAtividadeLinha, { key: a.id, ctx, a })),
            feitas.length > 0 && h("div", { className: "crm-grupo-t" }, "Encerradas"),
            feitas.map((a) => h(CrmAtividadeLinha, { key: a.id, ctx, a })),
            pend.length === 0 && feitas.length === 0 ? h("div", { className: "crm-vazio" }, "Nenhuma atividade registrada.") : null,
          ),
        aba === "historico" && h(CrmTimeline, { ctx, negocio: n }),
        aba === "notas" &&
          h(
            "div",
            null,
            pode &&
              h(
                "form",
                { onSubmit: addNota, style: { display: "flex", flexDirection: "column", gap: 8, marginBottom: 14 } },
                h("textarea", { className: "crm-textarea", placeholder: "Escreva uma anotação sobre este negócio…", value: nota, onChange: (e) => setNota(e.target.value), maxLength: 4000, "data-testid": "crm-nota-texto" }),
                h("div", null, h("button", { type: "submit", className: "crm-btn crm-btn-primary", disabled: !nota.trim() || salvandoNota, "data-testid": "crm-nota-salvar" }, "Adicionar anotação")),
              ),
            notas.length === 0 ? h("div", { className: "crm-vazio" }, "Nenhuma anotação.") : notas.map((e) => h("div", { key: e.id, style: { marginBottom: 12 } }, h("div", { className: "crm-tl-nota" }, e.texto), h("div", { className: "crm-tl-meta" }, `${e.usuario} · ${crmDataHoraBr(e.at)}`))),
          ),
        aba === "arquivos" && h(CrmArquivosAba, { ctx, negocio: n, podeEditar: pode }),
      ),
    ),
    confirmaExcluir &&
      h(
        CrmModal,
        { titulo: "Excluir negócio", onClose: () => setConfirmaExcluir(false), tamanho: "sm" },
        h("p", { style: { margin: 0, fontSize: 13.5 } }, "O negócio deixará de aparecer nas telas e nos indicadores. O registro é mantido no banco (exclusão lógica) e a exclusão fica registrada no histórico."),
        h(
          "div",
          { className: "crm-form-actions" },
          h("button", { className: "crm-btn", onClick: () => setConfirmaExcluir(false) }, "Cancelar"),
          h("button", { className: "crm-btn crm-btn-bad", "data-testid": "crm-confirmar-exclusao", onClick: async () => { const r = await ctx.ops.excluirNegocio(n); if (r && r.ok) { setConfirmaExcluir(false); ctx.voltar(); } } }, "Excluir"),
        ),
      ),
  );
}

