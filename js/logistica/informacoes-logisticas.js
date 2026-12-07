/* js/logistica/informacoes-logisticas.js — Informações Logísticas (acompanhamento do diesel S-10). */
/* =========================================================================
   INFORMAÇÕES LOGÍSTICAS (2026-10-19) — aba nova do portal. Hoje traz o
   acompanhamento do DIESEL S-10:
     1. "Informações mastigadas", atualizadas sozinhas: preço médio de
        revenda no Brasil, variação contra a semana anterior, semana de
        referência, preço nas UFs das bases da Grupoprima e as últimas
        semanas num gráfico. Os números vêm do backend (GET /logistica/diesel),
        que lê as planilhas oficiais semanais da ANP — nada digitado à mão.
     2. O painel completo do Power BI, embutido logo abaixo (link "Publicar na
        Web" — público por natureza; o endereço fica visível no código).
   Se o backend/ANP falhar, a aba mostra o aviso e continua exibindo o painel;
   nunca inventa um valor. Uma nova informação logística entra aqui como mais
   uma seção. */
const LG_POWERBI_URL =
  "https://app.powerbi.com/view?r=eyJrIjoiMGM0NDhhMTUtMjQwZi00N2RlLTk1M2UtYjkxZTlkNzM1YzE5IiwidCI6IjQ0OTlmNGZmLTI0YTYtNGI0Mi1iN2VmLTEyNGFmY2FkYzkxMyJ9";
const LG_ANP_URL =
  "https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/levantamento-de-precos-de-combustiveis-ultimas-semanas-pesquisadas";
const lgEl = React.createElement;
const Fuel = (p) =>
  lgEl(
    Icon,
    p,
    lgEl("path", { d: "M3 22V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v17" }),
    lgEl("path", { d: "M3 22h12" }),
    lgEl("rect", { x: "6", y: "6", width: "6", height: "5" }),
    lgEl("path", { d: "M15 12h2a2 2 0 0 1 2 2v3a1.5 1.5 0 0 0 3 0V9l-3-3" }),
  );
const LgArrowUp = (p) => lgEl(Icon, p, lgEl("line", { x1: "12", y1: "19", x2: "12", y2: "5" }), lgEl("polyline", { points: "5 12 12 5 19 12" }));
const LgArrowDown = (p) => lgEl(Icon, p, lgEl("line", { x1: "12", y1: "5", x2: "12", y2: "19" }), lgEl("polyline", { points: "19 12 12 19 5 12" }));
const LgRefresh = (p) =>
  lgEl(Icon, p, lgEl("path", { d: "M21 12a9 9 0 1 1-3-6.7" }), lgEl("polyline", { points: "21 3 21 9 15 9" }));
const LgExternal = (p) =>
  lgEl(
    Icon,
    p,
    lgEl("path", { d: "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" }),
    lgEl("polyline", { points: "15 3 21 3 21 9" }),
    lgEl("line", { x1: "10", y1: "14", x2: "21", y2: "3" }),
  );

function lgMoeda(n, casas = 2) {
  if (n == null || !Number.isFinite(n)) return "—";
  return "R$ " + n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
}
function lgSinal(n, casas, sufixo) {
  if (n == null || !Number.isFinite(n)) return "—";
  const abs = Math.abs(n).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
  return (n > 0 ? "+" : n < 0 ? "−" : "") + abs + (sufixo || "");
}
function lgDataBR(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "—";
}
function lgDataCurta(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? `${m[3]}/${m[2]}` : "";
}
/** Classe/ícone da variação: alta de combustível é custo maior (vermelho); queda, verde; igual, neutro. */
function lgTendencia(v) {
  if (v == null || !Number.isFinite(v) || Math.abs(v) < 0.005) return { cls: "lg-neutro", icon: null, texto: "estável" };
  return v > 0 ? { cls: "lg-alta", icon: LgArrowUp, texto: "alta" } : { cls: "lg-queda", icon: LgArrowDown, texto: "queda" };
}
function LgVariacao({ pct, abs, compacto }) {
  const t = lgTendencia(pct);
  return lgEl(
    "span",
    { className: "lg-var " + t.cls },
    t.icon ? lgEl(t.icon, { size: compacto ? 12 : 15 }) : null,
    lgEl("span", null, lgSinal(pct, 2, "%")),
    !compacto && abs != null ? lgEl("span", { className: "lg-var-abs" }, `(${lgSinal(abs, 2, "")} R$/l)`) : null,
  );
}

/** Gráfico simples das últimas semanas (SVG próprio, sem biblioteca). */
function LgSerie({ serie }) {
  if (!serie || serie.length < 2) return null;
  const W = 560, H = 170, PX = 34, PT = 28, PB = 34;
  const precos = serie.map((s) => s.preco);
  const min = Math.min(...precos), max = Math.max(...precos);
  const folga = Math.max((max - min) * 0.25, 0.03);
  const lo = min - folga, hi = max + folga;
  const x = (i) => PX + (i * (W - 2 * PX)) / (serie.length - 1);
  const y = (v) => PT + ((hi - v) * (H - PT - PB)) / (hi - lo);
  const pts = serie.map((s, i) => `${x(i).toFixed(1)},${y(s.preco).toFixed(1)}`).join(" ");
  return lgEl(
    "svg",
    { className: "lg-serie", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Preço médio do diesel S-10 nas últimas semanas" },
    lgEl("polyline", { points: pts, fill: "none", stroke: "var(--texto)", strokeWidth: 2.2, strokeLinejoin: "round", strokeLinecap: "round" }),
    serie.map((s, i) => {
      const ultimo = i === serie.length - 1;
      return lgEl(
        "g",
        { key: s.inicio },
        lgEl("circle", { cx: x(i), cy: y(s.preco), r: ultimo ? 5 : 3.6, fill: ultimo ? "#2E7DA6" : "var(--card-bg)", stroke: ultimo ? "#2E7DA6" : "var(--texto)", strokeWidth: 2 }),
        lgEl("text", { x: x(i), y: y(s.preco) - 11, textAnchor: "middle", className: "lg-serie-valor" }, s.preco.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })),
        lgEl("text", { x: x(i), y: H - 12, textAnchor: "middle", className: "lg-serie-data" }, lgDataCurta(s.fim)),
      );
    }),
  );
}

let lgCacheDiesel = null; // { em, dados } — evita rebuscar a cada troca de aba (o backend também tem cache)
function LogisticaView({ companies, onNotify }) {
  const [estado, setEstado] = useState(() => (lgCacheDiesel ? "ok" : "carregando")); // carregando | ok | erro
  const [dados, setDados] = useState(() => (lgCacheDiesel ? lgCacheDiesel.dados : null));
  const [erro, setErro] = useState(null);
  const [atualizando, setAtualizando] = useState(false);
  const [painelAberto, setPainelAberto] = useState(false); // painel Power BI começa recolhido (pedido 2026-10-19)

  async function buscar(forcar) {
    setAtualizando(true);
    try {
      const resp = await fetch(`${DRIVE_PROXY_URL}/logistica/diesel${forcar ? "?atualizar=1" : ""}`, {
        headers: DRIVE_PROXY_KEY ? { "X-Portal-Key": DRIVE_PROXY_KEY } : {},
        cache: "no-store",
      });
      const json = await resp.json().catch(() => null);
      if (!resp.ok || !json) throw new Error(`HTTP ${resp.status}`);
      if (!json.ok) {
        setErro(json);
        if (!lgCacheDiesel) setEstado("erro");
        if (forcar) onNotify?.("A ANP não respondeu agora. Mantive o último valor.", "error");
        return;
      }
      lgCacheDiesel = { em: Date.now(), dados: json };
      setDados(json);
      setErro(null);
      setEstado("ok");
      if (forcar) onNotify?.("Preço do diesel atualizado.", "info");
    } catch (e) {
      setErro({ erro: "Não foi possível falar com o servidor agora.", motivo: String((e && e.message) || e) });
      if (!lgCacheDiesel) setEstado("erro");
      if (forcar) onNotify?.("Não foi possível atualizar agora.", "error");
    } finally {
      setAtualizando(false);
    }
  }
  useEffect(() => {
    // Usa o que já está em memória se for recente (< 15 min); senão busca de novo.
    if (lgCacheDiesel && Date.now() - lgCacheDiesel.em < 15 * 60 * 1000) return;
    buscar(false);
  }, []);

  // UFs das bases da Grupoprima (Matriz + filiais), na ordem do cadastro.
  const bases = useMemo(
    () => (companies || []).map((c) => ({ id: c.id, rotulo: c.tipo === "Matriz" ? "Matriz" : `Filial ${c.id}`, municipio: c.municipio, uf: c.uf })),
    [companies],
  );
  const porUf = useMemo(() => {
    const m = {};
    ((dados && dados.estados) || []).forEach((e) => {
      m[e.uf] = e;
    });
    return m;
  }, [dados]);

  const br = dados && dados.brasil;
  const tBr = br ? lgTendencia(br.variacaoPct) : null;
  const semana = dados && dados.semana ? `${lgDataCurta(dados.semana.inicio)} a ${lgDataBR(dados.semana.fim)}` : "—";
  const atualizadoEm = dados && dados.atualizadoEm ? new Date(dados.atualizadoEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : null;

  const cabecalho = lgEl(
    "header",
    { className: "view-header view-header-compact" },
    lgEl(
      "div",
      null,
      lgEl("p", { className: "eyebrow-pill" }, "Comercial · Logística"),
      lgEl("h1", null, "Diesel S-10"),
      lgEl("p", { className: "lede" }, "Preço médio de revenda e variação semanal, atualizados automaticamente a partir do levantamento oficial da ANP."),
    ),
    lgEl(
      "button",
      { className: "filters-clear-btn lg-refresh", onClick: () => buscar(true), disabled: atualizando, title: "Buscar de novo na ANP" },
      lgEl(LgRefresh, { size: 14, className: atualizando ? "spin" : "" }),
      " ",
      atualizando ? "Atualizando…" : "Atualizar",
    ),
  );

  let resumo;
  if (estado === "carregando") {
    resumo = lgEl("div", { className: "lg-aviso lg-aviso-info" }, "Buscando o preço mais recente na ANP… (a primeira consulta do dia pode levar alguns segundos)");
  } else if (estado === "erro" || !dados) {
    resumo = lgEl(
      "div",
      { className: "lg-aviso lg-aviso-erro" },
      lgEl("strong", null, (erro && erro.erro) || "Não foi possível obter o preço do diesel agora."),
      " O painel do Power BI abaixo continua disponível. ",
      lgEl("a", { href: (erro && erro.fonteUrl) || LG_ANP_URL, target: "_blank", rel: "noopener noreferrer" }, "Ver levantamento da ANP"),
      ".",
      erro && erro.motivo ? lgEl("div", { className: "lg-aviso-motivo" }, `Detalhe técnico: ${erro.motivo}`) : null,
      erro && erro.diagnostico ? lgEl("details", { className: "lg-aviso-motivo" }, lgEl("summary", null, "Diagnóstico (para o suporte)"), lgEl("pre", null, JSON.stringify(erro.diagnostico, null, 1))) : null,
    );
  } else {
    resumo = lgEl(
      React.Fragment,
      null,
      dados.desatualizado ? lgEl("div", { className: "lg-aviso lg-aviso-erro" }, "Não consegui consultar a ANP agora — mostrando o último valor obtido. Tente “Atualizar” mais tarde.") : null,
      lgEl(
        "div",
        { className: "lg-cards" },
        lgEl(
          "div",
          { className: "kpi-card lg-card-hero" },
          lgEl("div", { className: "kpi-top" }, lgEl(Fuel, { size: 15 }), lgEl("span", { className: "kpi-label" }, "Preço médio — Brasil")),
          lgEl("div", { className: "kpi-value lg-valor" }, lgMoeda(br.preco), lgEl("small", null, " /litro")),
          lgEl("div", { className: "kpi-sub" }, "Diesel S-10, preço médio de revenda ao consumidor"),
        ),
        lgEl(
          "div",
          { className: "kpi-card lg-card-hero" },
          lgEl("div", { className: "kpi-top" }, tBr.icon ? lgEl(tBr.icon, { size: 15 }) : lgEl(Fuel, { size: 15 }), lgEl("span", { className: "kpi-label" }, "Última variação publicada")),
          lgEl("div", { className: "kpi-value lg-valor " + tBr.cls }, lgSinal(br.variacaoPct, 2, "%")),
          lgEl(
            "div",
            { className: "kpi-sub" },
            br.variacaoAbs != null
              ? `${lgSinal(br.variacaoAbs, 2, "")} R$/l vs. semana anterior (${lgMoeda(br.anterior)})`
              : "Sem semana anterior para comparar",
          ),
        ),
        lgEl(
          "div",
          { className: "kpi-card" },
          lgEl("div", { className: "kpi-top" }, lgEl(Calendar, { size: 15 }), lgEl("span", { className: "kpi-label" }, "Semana de referência")),
          lgEl("div", { className: "kpi-value lg-valor-sm" }, semana),
          lgEl("div", { className: "kpi-sub" }, "Publicada pela ANP (levantamento semanal)"),
        ),
        lgEl(
          "div",
          { className: "kpi-card" },
          lgEl("div", { className: "kpi-top" }, lgEl(Fuel, { size: 15 }), lgEl("span", { className: "kpi-label" }, "Faixa de preços no país")),
          lgEl("div", { className: "kpi-value lg-valor-sm" }, br.minimo != null && br.maximo != null ? `${lgMoeda(br.minimo)} a ${lgMoeda(br.maximo)}` : "—"),
          lgEl("div", { className: "kpi-sub" }, br.postos ? `${br.postos.toLocaleString("pt-BR")} postos pesquisados` : "Mínimo e máximo observados"),
        ),
      ),
      lgEl(
        "div",
        { className: "lg-grade" },
        lgEl(
          "section",
          { className: "lg-bloco" },
          lgEl("h3", null, "Nas nossas bases"),
          (dados.estados || []).length === 0
            ? lgEl(
                "div",
                { className: "lg-aviso lg-aviso-erro" },
                "Os preços por estado não vieram nesta consulta da ANP.",
                dados.diagnosticoEstados ? lgEl("details", { className: "lg-aviso-motivo" }, lgEl("summary", null, "Diagnóstico (para o suporte)"), lgEl("pre", null, JSON.stringify(dados.diagnosticoEstados, null, 1))) : null,
              )
            : null,
          lgEl(
            "div",
            { className: "lg-tabela-wrap" },
            lgEl(
              "table",
              { className: "lg-tabela" },
              lgEl("thead", null, lgEl("tr", null, ["Base", "UF", "Preço médio", "Variação semanal"].map((h) => lgEl("th", { key: h }, h)))),
              lgEl(
                "tbody",
                null,
                bases.map((b) => {
                  const e = porUf[b.uf];
                  return lgEl(
                    "tr",
                    { key: b.id },
                    lgEl("td", null, lgEl("strong", null, b.rotulo), lgEl("span", { className: "lg-muted" }, ` · ${b.municipio}`)),
                    lgEl("td", null, b.uf),
                    lgEl("td", { className: "mono" }, e ? lgMoeda(e.preco) : "—"),
                    lgEl("td", null, e ? lgEl(LgVariacao, { pct: e.variacaoPct, abs: e.variacaoAbs, compacto: true }) : "—"),
                  );
                }),
              ),
            ),
          ),
        ),
        lgEl(
          "section",
          { className: "lg-bloco" },
          lgEl("h3", null, "Últimas semanas — Brasil"),
          lgEl(LgSerie, { serie: dados.serie }),
          (dados.regioes || []).length > 0
            ? lgEl(
                "div",
                { className: "lg-regioes" },
                dados.regioes.map((r) =>
                  lgEl(
                    "div",
                    { key: r.nome, className: "lg-regiao" },
                    lgEl("span", { className: "lg-muted" }, r.nome),
                    lgEl("strong", null, lgMoeda(r.preco)),
                    lgEl(LgVariacao, { pct: r.variacaoPct, compacto: true }),
                  ),
                ),
              )
            : null,
        ),
      ),
      lgEl(
        "p",
        { className: "lg-fonte" },
        "Fonte: ",
        lgEl("a", { href: dados.fonteUrl || LG_ANP_URL, target: "_blank", rel: "noopener noreferrer" }, "ANP — Levantamento de Preços de Combustíveis"),
        ". Preço médio de revenda (postos), todas as regiões; alta de preço aparece em vermelho (custo maior) e queda em verde.",
        atualizadoEm ? ` Consulta feita em ${atualizadoEm}.` : "",
      ),
    );
  }

  return lgEl(
    "div",
    { className: "view view-wide" },
    cabecalho,
    resumo,
    lgEl(
      "section",
      { className: "lg-bloco lg-bi" },
      lgEl(
        "div",
        { className: "lg-bi-head" },
        lgEl("h3", null, "Painel completo da ANP — Power BI"),
        lgEl(
          "div",
          { className: "lg-bi-acoes" },
          lgEl("a", { className: "lg-link-ext", href: LG_POWERBI_URL, target: "_blank", rel: "noopener noreferrer" }, lgEl(LgExternal, { size: 13 }), " Abrir em nova aba"),
          lgEl("button", { type: "button", className: "filters-clear-btn lg-bi-toggle", onClick: () => setPainelAberto((v) => !v), "aria-expanded": painelAberto }, painelAberto ? "Recolher" : "Mostrar painel"),
        ),
      ),
      painelAberto
        ? lgEl("iframe", {
            className: "lg-bi-frame",
            title: "Painel Power BI — Diesel S-10",
            src: LG_POWERBI_URL,
            allowFullScreen: true,
            referrerPolicy: "no-referrer",
          })
        : null,
    ),
  );
}
/* LG_BLOCK_END */
