/* js/componentes/apoio.js — Componentes de apoio compartilhados. */
/* =========================================================================
   COMPONENTES DE APOIO
   ========================================================================= */ function StatusPill({
  statusKey,
}) {
  const meta = STATUS_META[statusKey] || STATUS_META.nao_identificado;
  return /*#__PURE__*/ React.createElement(
    "span",
    { className: "pill", style: { color: meta.color, background: meta.bg } },
    /*#__PURE__*/ React.createElement("span", {
      className: "pill-dot",
      style: { background: meta.color },
    }),
    meta.label,
  );
}
function KpiCard({ icon: Icon, label, value, tone = "default", sub, onClick }) {
  const className =
    "kpi-card" +
    (tone === "accent" ? " kpi-accent" : "") +
    (tone === "danger" ? " kpi-danger" : "") +
    (onClick ? " kpi-card-clickable" : "");
  const inner = /*#__PURE__*/ React.createElement(
    React.Fragment,
    null,
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "kpi-top" },
      /*#__PURE__*/ React.createElement(Icon, { size: 18, strokeWidth: 2.25 }),
      /*#__PURE__*/ React.createElement(
        "span",
        { className: "kpi-label" },
        label,
      ),
    ),
    /*#__PURE__*/ React.createElement("div", { className: "kpi-value" }, value),
    sub &&
      /*#__PURE__*/ React.createElement("div", { className: "kpi-sub" }, sub),
  );
  if (onClick) {
    return /*#__PURE__*/ React.createElement(
      "button",
      { type: "button", className: className, onClick: onClick },
      inner,
    );
  }
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: className },
    inner,
  );
}
/** CentralOperacoes: bloco de destaque do Dashboard que reúne, num único
 *  lugar, os números reais mais urgentes (vencidos, próximos do vencimento,
 *  homologações em andamento) e um atalho para o assistente em linguagem
 *  natural. Não duplica lógica nenhuma: os contadores de documentos vêm dos
 *  mesmos totais já calculados em `data` (useDerived), e tanto os botões de
 *  atalho quanto a caixa de texto livre apenas abrem o ChatDrawer já
 *  existente com uma pergunta pronta — quem responde de fato, com dados
 *  reais e as mesmas ferramentas, continua sendo o assistente. "Homologações
 *  em andamento" é uma leitura pontual real via fetchHomologacaoStatsTool();
 *  se a capability "db" não estiver disponível nesta sessão, mostra
 *  "indisponível" em vez de inventar um número. */ function CentralOperacoes({
  vencidos,
  proximoVencimento,
  onOpenChat,
}) {
  const [homStats, setHomStats] = useState(null); // null = carregando
  useEffect(() => {
    let cancelled = false;
    fetchHomologacaoStatsTool().then((r) => {
      if (!cancelled) setHomStats(r);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const [query, setQuery] = useState("");
  function submitQuery(e) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    onOpenChat(q);
    setQuery("");
  }
  const homDisponivel = !!homStats?.disponivel;
  const homAndamento = homDisponivel
    ? homStats.porStatus?.andamento || 0
    : null;
  return /*#__PURE__*/ React.createElement(
    "section",
    { className: "central-operacoes" },
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "central-operacoes-head" },
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "central-operacoes-title" },
        /*#__PURE__*/ React.createElement(Sparkles, { size: 16 }),
        /*#__PURE__*/ React.createElement("h3", null, "Central de Operações"),
      ),
      /*#__PURE__*/ React.createElement(
        "p",
        { className: "central-operacoes-sub" },
        "Pergunte em linguagem natural ou use um atalho — os números abaixo vêm da base real.",
      ),
    ),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "central-operacoes-counts" },
      /*#__PURE__*/ React.createElement(
        "button",
        {
          type: "button",
          className: "central-op-count",
          onClick: () => onOpenChat("Quais documentos estão vencidos?"),
          disabled: vencidos === 0,
        },
        /*#__PURE__*/ React.createElement(Clock, { size: 14 }),
        " ",
        /*#__PURE__*/ React.createElement("strong", null, vencidos),
        " vencido(s)",
      ),
      /*#__PURE__*/ React.createElement(
        "button",
        {
          type: "button",
          className: "central-op-count",
          onClick: () =>
            onOpenChat("Quais documentos estão próximos do vencimento?"),
          disabled: proximoVencimento === 0,
        },
        /*#__PURE__*/ React.createElement(AlertTriangle, { size: 14 }),
        " ",
        /*#__PURE__*/ React.createElement("strong", null, proximoVencimento),
        " próximo(s) do vencimento",
      ),
      /*#__PURE__*/ React.createElement(
        "button",
        {
          type: "button",
          className: "central-op-count",
          onClick: () => onOpenChat("Quais homologações estão em andamento?"),
          disabled: !homDisponivel || homAndamento === 0,
        },
        /*#__PURE__*/ React.createElement(ShieldCheck, { size: 14 }),
        " ",
        /*#__PURE__*/ React.createElement(
          "strong",
          null,
          homDisponivel ? homAndamento : "indisponível",
        ),
        " homologação(ões) em andamento",
      ),
    ),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "central-operacoes-actions" },
      /*#__PURE__*/ React.createElement(
        "button",
        {
          type: "button",
          className: "central-op-action",
          onClick: () => onOpenChat("Quais documentos estão vencidos?"),
        },
        /*#__PURE__*/ React.createElement(Clock, { size: 13 }),
        " Consultar vencimentos",
      ),
      /*#__PURE__*/ React.createElement(
        "button",
        {
          type: "button",
          className: "central-op-action",
          onClick: () => onOpenChat("O que está faltando na documentação?"),
        },
        /*#__PURE__*/ React.createElement(FileSearch, { size: 13 }),
        " Consultar pendências",
      ),
      /*#__PURE__*/ React.createElement(
        "button",
        {
          type: "button",
          className: "central-op-action",
          onClick: () => onOpenChat("Quais homologações estão em andamento?"),
        },
        /*#__PURE__*/ React.createElement(ShieldCheck, { size: 13 }),
        " Consultar homologações",
      ),
    ),
    /*#__PURE__*/ React.createElement(
      "form",
      { className: "central-operacoes-input", onSubmit: submitQuery },
      /*#__PURE__*/ React.createElement(MessageSquare, { size: 14 }),
      /*#__PURE__*/ React.createElement("input", {
        placeholder: "Ex.: quais documentos da Filial 0004 estão vencidos?",
        value: query,
        onChange: (e) => setQuery(e.target.value),
      }),
      /*#__PURE__*/ React.createElement(
        "button",
        {
          type: "submit",
          className: "central-op-send",
          "aria-label": "Perguntar ao assistente",
          disabled: !query.trim(),
        },
        /*#__PURE__*/ React.createElement(Send, { size: 13 }),
      ),
    ),
  );
}
