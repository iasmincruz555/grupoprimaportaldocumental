/* js/crm/ui-base.js — CRM Comercial: modal, campos e gráficos. */
/* ---------- componentes pequenos ---------- */
function CrmModal({ titulo, sub, onClose, tamanho, children, icone }) {
  const h = crmH;
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose && onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return h(
    "div",
    { className: "docs-modal-overlay", onClick: onClose },
    h(
      "div",
      { className: "docs-modal crm-modal " + (tamanho || ""), role: "dialog", "aria-modal": "true", "aria-label": titulo, onClick: (e) => e.stopPropagation() },
      h(
        "div",
        { className: "docs-modal-head" },
        h("div", null, h("div", { className: "docs-modal-title" }, icone || null, " " + titulo), sub ? h("div", { className: "docs-modal-sub" }, sub) : null),
        h("button", { className: "icon-btn-dark", onClick: onClose, "aria-label": "Fechar", type: "button" }, h(X, { size: 18 })),
      ),
      h("div", { className: "docs-modal-body" }, children),
    ),
  );
}
function CrmCampo({ rotulo, erro, dica, children, className }) {
  return crmH("label", { className: "crm-field" + (erro ? " err" : "") + (className ? " " + className : "") }, rotulo ? crmH("span", null, rotulo) : null, children, dica ? crmH("span", { className: "crm-hint" }, dica) : null);
}
function CrmErro({ msg }) {
  if (!msg) return null;
  return crmH("div", { className: "login-error", role: "alert" }, crmH(AlertTriangle, { size: 14 }), " ", msg);
}
function CrmAvatar({ nome, title }) {
  return crmH("span", { className: "crm-avatar", title: title || nome }, crmIniciais(nome));
}
function CrmEtiquetas({ ids, etiquetas }) {
  const lista = (ids || []).map((id) => etiquetas.find((t) => t.id === id)).filter(Boolean);
  if (lista.length === 0) return null;
  return crmH("div", { className: "crm-etiquetas" }, lista.map((t) => crmH("span", { key: t.id, className: "crm-etq", style: { background: t.cor || "#5C5F61" } }, t.nome)));
}
function CrmIndicadorAtividade({ situacao, compacto }) {
  const h = crmH;
  if (!situacao) return null;
  if (situacao.tipo === "sem") return h("span", { className: "crm-ativ sem", title: "Nenhuma atividade agendada para este negócio" }, h(AlertTriangle, { size: 11 }), "Sem próxima atividade");
  const rot = situacao.tipo === "atrasada" ? "Atrasada" : situacao.tipo === "hoje" ? "Hoje" : "Agendada";
  const titulo = situacao.atividade ? `${crmCategoriaLabel(situacao.atividade)}: ${situacao.atividade.titulo}` : "";
  return h("span", { className: "crm-ativ " + situacao.tipo, title: titulo }, h(Calendar, { size: 11 }), compacto ? crmDataBr(situacao.data) : `${rot} · ${crmDataBr(situacao.data)}`);
}
function CrmBarras({ itens, formatar, cor, vazio }) {
  const h = crmH;
  if (!itens || itens.length === 0 || itens.every((i) => !i.valor)) return h("div", { className: "crm-vazio" }, vazio || "Sem dados no período.");
  const max = Math.max(...itens.map((i) => i.valor), 1);
  return h(
    "div",
    null,
    itens.map((i) =>
      h(
        "div",
        { key: i.chave, className: "crm-barra-l" },
        h("span", { className: "rot", title: i.rotulo }, i.rotulo),
        h("div", { className: "crm-barra-trilho" }, h("div", { className: "crm-barra-fill", style: { width: Math.max(2, (i.valor / max) * 100) + "%", background: i.cor || cor || undefined } })),
        h("span", { className: "val" }, formatar ? formatar(i) : i.valor),
      ),
    ),
  );
}
function CrmColunas({ dados, series }) {
  const h = crmH;
  if (!dados || dados.length === 0) return h("div", { className: "crm-vazio" }, "Sem dados no período.");
  const max = Math.max(1, ...dados.flatMap((d) => series.map((s) => d[s.chave] || 0)));
  const W = Math.max(320, dados.length * (series.length * 16 + 20) + 40);
  const H = 190;
  const base = H - 28;
  const grupoW = (W - 30) / dados.length;
  const barW = Math.min(18, (grupoW - 8) / series.length);
  return h(
    "div",
    { style: { overflowX: "auto" } },
    h(
      "svg",
      { viewBox: `0 0 ${W} ${H}`, width: "100%", style: { minWidth: Math.min(W, 560), maxHeight: 220 }, role: "img", "aria-label": "Gráfico de colunas por mês" },
      [0, 0.5, 1].map((p) => h("line", { key: p, x1: 26, x2: W - 4, y1: base - p * (base - 14), y2: base - p * (base - 14), stroke: "currentColor", strokeOpacity: 0.12 })),
      h("text", { x: 2, y: base - (base - 14) + 4, fontSize: 10, fill: "currentColor", opacity: 0.6 }, String(max)),
      dados.map((d, gi) => {
        const gx = 28 + gi * grupoW + (grupoW - barW * series.length) / 2;
        return h(
          "g",
          { key: d.chave },
          series.map((s, si) => {
            const v = d[s.chave] || 0;
            const bh = (v / max) * (base - 14);
            return h(
              "g",
              { key: s.chave },
              h("rect", { x: gx + si * barW, y: base - bh, width: barW - 2, height: Math.max(bh, v ? 1 : 0), rx: 2, fill: s.cor }, h("title", null, `${s.rotulo}: ${v}`)),
              v ? h("text", { x: gx + si * barW + (barW - 2) / 2, y: base - bh - 3, fontSize: 9.5, textAnchor: "middle", fill: "currentColor", opacity: 0.8 }, String(v)) : null,
            );
          }),
          h("text", { x: 28 + gi * grupoW + grupoW / 2, y: H - 10, fontSize: 10.5, textAnchor: "middle", fill: "currentColor", opacity: 0.7 }, d.rotulo),
        );
      }),
    ),
    h("div", { className: "crm-legenda" }, series.map((s) => h("span", { key: s.chave }, h("i", { style: { background: s.cor } }), s.rotulo))),
  );
}
function CrmRosca({ partes, centro }) {
  const h = crmH;
  const total = partes.reduce((s, p) => s + p.valor, 0);
  if (total === 0) return h("div", { className: "crm-vazio" }, "Sem negócios encerrados no período.");
  const R = 54;
  const C = 2 * Math.PI * R;
  let acum = 0;
  return h(
    "div",
    { style: { display: "flex", gap: 18, alignItems: "center", flexWrap: "wrap" } },
    h(
      "svg",
      { viewBox: "0 0 140 140", width: 140, height: 140, role: "img", "aria-label": "Ganhos e perdidos" },
      h("circle", { cx: 70, cy: 70, r: R, fill: "none", stroke: "currentColor", strokeOpacity: 0.1, strokeWidth: 22 }),
      partes.map((p) => {
        const len = (p.valor / total) * C;
        const el = h("circle", { key: p.chave, cx: 70, cy: 70, r: R, fill: "none", stroke: p.cor, strokeWidth: 22, strokeDasharray: `${len} ${C - len}`, strokeDashoffset: -acum, transform: "rotate(-90 70 70)" }, h("title", null, `${p.rotulo}: ${p.valor}`));
        acum += len;
        return el;
      }),
      h("text", { x: 70, y: 70, textAnchor: "middle", fontSize: 20, fontWeight: 800, fill: "currentColor" }, centro),
      h("text", { x: 70, y: 86, textAnchor: "middle", fontSize: 9.5, fill: "currentColor", opacity: 0.65 }, "conversão"),
    ),
    h("div", { className: "crm-legenda", style: { flexDirection: "column", gap: 6, marginTop: 0 } }, partes.map((p) => h("span", { key: p.chave }, h("i", { style: { background: p.cor } }), `${p.rotulo}: ${p.valor}`))),
  );
}

