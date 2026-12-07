/* js/documentos/alteracoes-contratuais.js — Seleção de alterações contratuais, anos e nomes históricos das empresas. */
/** detectSelecaoAlteracao: QUAIS documentos societários (contrato social e
 *  suas alterações) foram pedidos no chat/checklist, para além do padrão
 *  ("contrato social" sozinho = só a alteração vigente). Devolve `null` se
 *  nada além do padrão foi pedido; senão
 *  `{ numeros, incluiVigente, todas, anteriores, ultimas, primeiras,
 *  penultima, de, ate }`. Sem limite de quantidade — pedidos reais:
 *   - por número: "contrato social 22", "22ª alteração", "alteração 22",
 *     sequências de QUALQUER tamanho ("23, 22, 21, 20, 19...") e
 *     intervalos ("de 20 a 23", "20 até 23");
 *   - todas: "todos os contratos sociais", "todas as alterações", "todas as
 *     versões do contrato social", "histórico do contrato social", plural
 *     solto ("me manda os contratos sociais");
 *   - por posição: "as 5 últimas alterações", "as 3 mais recentes", "as 2
 *     primeiras", "a penúltima alteração", "alterações anteriores" (todas
 *     menos a vigente);
 *   - por faixa: "da 15 em diante", "a partir da 10ª", "até a 8ª";
 *   - "mais atualizado/recente/atual/vigente" soma a vigente à lista.
 *  Só vale com contexto societário; ignora anos ("2025"), datas, filiais,
 *  contagens ("2 filiais", "2 vias"). Pedidos da Iasmin, 2026-10-05. */
const NUMEROS_POR_EXTENSO = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12 };
function detectSelecaoAlteracao(text) {
  let t = normalize(text);
  const contexto =
    /contratos?\s+sociais?|contrato social|altera[c]ao|alteracoes|\bacs\b|historico|contratos?\s+(?:mais\s+)?(?:atualizad|atual\b|vigente|recente)/.test(t);
  if (!contexto) return null;
  const NUM = "(\\d{1,2}|" + Object.keys(NUMEROS_POR_EXTENSO).join("|") + ")";
  const valor = (v) => (/^\d+$/.test(v) ? parseInt(v, 10) : NUMEROS_POR_EXTENSO[v]);
  const sel = { numeros: [], incluiVigente: false, todas: false, anteriores: false, ultimas: null, primeiras: null, penultima: false, de: null, ate: null };
  // Remove do texto cada trecho já interpretado, para não virar "número de alteração" depois.
  const consome = (re, fn) => {
    t = t.replace(re, (...args) => {
      fn(args);
      return " ";
    });
  };
  consome(new RegExp(`\\b${NUM}\\s+(?:ultim[ao]s?|mais\\s+(?:recentes?|novas?|atuais))\\b`, "g"), (a) => (sel.ultimas = valor(a[1])));
  consome(new RegExp(`\\bultim[ao]s?\\s+${NUM}\\b(?!\\s*(?:filiais|bases|vias|copias))`, "g"), (a) => (sel.ultimas = valor(a[1])));
  consome(new RegExp(`\\b${NUM}\\s+primeir[ao]s?\\b|\\bprimeir[ao]s\\s+${NUM}\\b`, "g"), (a) => (sel.primeiras = valor(a[1] || a[2])));
  consome(/\bpenultim[ao]\b/g, () => (sel.penultima = true));
  consome(/(?:a\s+partir\s+d[aeo]s?|apartir\s+d[aeo]s?|desde\s+(?:a\s+|o\s+)?)\s*(\d{1,2})\s*[ªº°]?(?:\s+(?:em\s+diante|pra\s+frente|para\s+frente|ate\s+(?:a\s+)?(?:atual|vigente|ultima|mais\s+recente)))?/g, (a) => (sel.de = parseInt(a[1], 10)));
  consome(/(\d{1,2})\s*[ªº°]?\s+(?:em\s+diante|pra\s+frente|para\s+frente)\b/g, (a) => (sel.de = parseInt(a[1], 10)));
  // "até a 10ª" (limite superior) — mas "20 até 23" é intervalo, tratado abaixo.
  t = t.replace(/(^|[^\d\sªº°])(\s*)ate\s+(?:a\s+|o\s+)?(\d{1,2})\s*[ªº°]?(?![\d/])/g, (m0, pre, esp, n) => {
    sel.ate = parseInt(n, 10);
    return `${pre} `;
  });
  const tokens = [];
  const re = /\d+/g;
  let m;
  while ((m = re.exec(t))) {
    if (m[0].length > 2) continue; // anos, números de filial/CNPJ
    const ini = m.index;
    const fim = ini + m[0].length;
    const antes = t[ini - 1] || "";
    const depois = t[fim] || "";
    if (/[\d/.:]/.test(antes)) continue; // datas, decimais ("20-23" com hífen é intervalo, tratado abaixo)
    if (/[/:]/.test(depois) || (depois === "." && /\d/.test(t[fim + 1] || ""))) continue;
    const n = parseInt(m[0], 10);
    if (n < 1 || n > 99) continue;
    const prefixo = t.slice(Math.max(0, ini - 14), ini);
    if (/(filial|filiais|base|bases|cnpj|unidade|top)\s*$/.test(prefixo)) continue;
    const resto = t.slice(fim, fim + 14);
    if (/^\s*(filiais|filial|bases?|unidades?|vias?|copias?|paginas?|folhas?|anos?|dias?|mes(?:es)?|vezes|vez|pessoas?|socios?)\b/.test(resto)) continue;
    tokens.push({ n, ini, fim });
  }
  const add = (n) => {
    if (!sel.numeros.includes(n)) sel.numeros.push(n);
  };
  for (let k = 0; k < tokens.length; k++) {
    const a = tokens[k];
    const b = tokens[k + 1];
    if (b) {
      const meio = t.slice(a.fim, b.ini);
      const ehIntervalo = /^\s*[ªº°oa]?\s*(?:a|ate(?:\s+(?:a|o))?|ao|as|à)\s*$/.test(meio) || /^[ªº°]?-$/.test(meio);
      if (ehIntervalo && Math.abs(b.n - a.n) <= 60 && a.n !== b.n) {
        const lo = Math.min(a.n, b.n);
        const hi = Math.max(a.n, b.n);
        const crescente = a.n < b.n;
        for (let x = crescente ? lo : hi; crescente ? x <= hi : x >= lo; x += crescente ? 1 : -1) add(x);
        k++;
        continue;
      }
    }
    add(a.n);
  }
  sel.incluiVigente =
    /mais\s+(?:atualizad|recente|atual\b)|\b(?:vigente|atualizad[oa]s?|atual)\b|\bultim[ao]\b/.test(t);
  sel.anteriores = /(?:altera[c]oes|versoes|contratos?(?:\s+sociais?)?)\s+anteriores|\banteriores\b/.test(t);
  const temFaixa = sel.de !== null || sel.ate !== null;
  const temOutroCriterio = sel.numeros.length > 0 || sel.ultimas || sel.primeiras || sel.penultima || temFaixa || sel.anteriores;
  sel.todas =
    !temOutroCriterio &&
    (/\b(?:todos?|todas?)\b.{0,30}?(?:contratos?\s+sociais?|contrato social|altera[c]oes|altera[c]ao|versoes|versao|acs)/.test(t) ||
      /\bhistorico\b|contrato social completo|\bcompleto\b.{0,20}contrato/.test(t) ||
      /\bcontratos\s+sociais\b|\balteracoes\b(?!\s+(?:de|da|do)\s+\d)/.test(t));
  if (!(sel.numeros.length > 0 || sel.ultimas || sel.primeiras || sel.penultima || temFaixa || sel.anteriores || sel.todas)) return null;
  return sel;
}
/** filtrarPorSelecaoAlteracao: dos documentos societários recebidos, só os
 *  da seleção (ver detectSelecaoAlteracao). `faltantes` = números pedidos
 *  explicitamente que não existem no portal (nunca substitui por outra
 *  alteração). Devolve do mais recente para o mais antigo. */
function filtrarPorSelecaoAlteracao(docs, selecao) {
  const vigentes = new Set(currentDocsFor(docs).map((d) => d.id));
  const numerados = docs
    .filter((d) => docNumeroAlteracao(d) !== null)
    .sort((a, b) => docNumeroAlteracao(b) - docNumeroAlteracao(a));
  const escolhidos = new Set();
  const incluir = (d) => d && escolhidos.add(d.id);
  if (selecao.todas) docs.forEach(incluir);
  if (selecao.anteriores) docs.filter((d) => !vigentes.has(d.id)).forEach(incluir);
  docs.filter((d) => selecao.numeros.includes(docNumeroAlteracao(d))).forEach(incluir);
  if (selecao.incluiVigente) docs.filter((d) => vigentes.has(d.id)).forEach(incluir);
  if (selecao.ultimas) numerados.slice(0, selecao.ultimas).forEach(incluir);
  if (selecao.primeiras) numerados.slice(-selecao.primeiras).forEach(incluir);
  if (selecao.penultima) incluir(numerados[1]);
  if (selecao.de !== null || selecao.ate !== null) {
    numerados
      .filter((d) => {
        const n = docNumeroAlteracao(d);
        return (selecao.de === null || n >= selecao.de) && (selecao.ate === null || n <= selecao.ate);
      })
      .forEach(incluir);
  }
  const out = sortDocumentsByVersion(docs.filter((d) => escolhidos.has(d.id)));
  const achados = new Set(out.map(docNumeroAlteracao));
  const faltantes = selecao.numeros.filter((n) => !achados.has(n));
  return { docs: out, faltantes };
}
/** docNumeroAlteracao: número da alteração de UM documento societário
 *  (campo `versao` "23ª Alteração"; senão tenta o título/nome do arquivo,
 *  com a mesma regra de extractVersaoLabel). null quando não identificável. */
function docNumeroAlteracao(d) {
  const m = /^(\d+)(?!\.\d)/.exec(String(d.versao || "").trim());
  if (m) return parseInt(m[1], 10);
  const v = extractVersaoLabel("contratos_sociais", [d.titulo, d.arquivo?.nomeOriginal].filter(Boolean).join(" "));
  const m2 = v && /^(\d+)/.exec(v);
  return m2 ? parseInt(m2[1], 10) : null;
}
const TIPOS_ALTERACAO_CONTRATUAL = new Set(["Contrato Social", "Alteração Contratual"]);
/** docTextMentionsAno: testa se UM DOCUMENTO (título/nome do arquivo/
 *  descrição) cita ALGUM dos anos pedidos — usado junto com
 *  detectAnoDocumento pra filtrar documentos de Contabilidade (e, quando
 *  aplicável, Seguros) pelo(s) ano(s) pedido(s) no chat/checklist. Aceita
 *  tanto um ano só (string) quanto uma lista de anos (array) — um documento
 *  basta citar QUALQUER UM deles pra contar (é assim que "2025 e 2024" traz
 *  os dois documentos, cada um citando só o seu próprio ano). */
function docTextMentionsAno(d, anoOuAnos) {
  const texto = [d.titulo, d.arquivo?.nomeOriginal, d.descricao]
    .filter(Boolean)
    .join(" ");
  const anos = Array.isArray(anoOuAnos) ? anoOuAnos : [anoOuAnos];
  return anos.some((ano) => ano && texto.includes(ano));
}
/** anoDeDocumentoContabil: extrai o ano (número) de UM documento de
 *  Contabilidade, para ordenar os subgrupos "Balanços Patrimoniais/DREs/
 *  Faturamento" sempre do ano mais recente para o mais antigo (pedido
 *  explícito da Iasmin, 2026-09-18: "sempre que chegar um ano mais recente
 *  você põe em prioridade") — mesma fonte de texto de `docTextMentionsAno`
 *  (título/nome do arquivo/descrição); sem ano no texto, cai pro ano da
 *  data de emissão, se houver. Sem ano algum reconhecível, devolve null —
 *  nunca inventa um ano; esses ficam no fim do grupo, sem embaralhar a
 *  ordem dos que têm ano certo. */
function anoDeDocumentoContabil(d) {
  const texto = [d.titulo, d.arquivo?.nomeOriginal, d.descricao]
    .filter(Boolean)
    .join(" ");
  const { anos } = periodoContabilDoTexto(texto);
  if (anos.length > 0) return anos[0];
  const emissaoMs = parseDateBR(d.emissao);
  if (emissaoMs) return new Date(emissaoMs).getFullYear();
  return null;
}
/* COMPANY_HISTORICAL_NAMES — evolução histórica REAL da razão social do
 * grupo (Cortez & Andrade → Global Logística → Rodoprima → Gprima, razão
 * social atual), informada explicitamente pela Iasmin. Usada só como
 * CONTEXTO INTERNO para o cruzamento de evidências — documentos antigos
 * emitidos com um nome anterior não são de "outra empresa", são a mesma
 * linha societária. NUNCA usada para alterar o nome original
 * impresso/exibido de um documento (isso é proibido pela regra dela) — só
 * para ajudar a reconhecer que o documento pertence ao Grupoprima quando
 * não há CNPJ ou menção de filial suficiente. IMPORTANTE (pedido explícito
 * da Iasmin, 2026-09-17): esse histórico de mudança de razão social é só
 * para uso interno da lógica — NUNCA deve ser mencionado ou exibido em
 * nenhum campo/tela do portal (nem o nome antigo específico, nem a cadeia
 * de mudanças). Qualquer texto voltado ao usuário deve ficar genérico. */ const COMPANY_HISTORICAL_NAMES =
  [
    "cortez & andrade",
    "cortez e andrade",
    "global log",
    "rodoprima",
    "gprima",
    "grupoprima",
  ];
function matchHistoricalCompanyName(text) {
  const norm = normalize(text).replace(/&/g, "e");
  for (const nome of COMPANY_HISTORICAL_NAMES) {
    if (norm.includes(normalize(nome).replace(/&/g, "e"))) return nome;
  }
  return null;
}
/** extractRazaoSocialMencionada: tenta capturar o TRECHO literal da razão
 *  social citada no texto (ex.: "RAZÃO SOCIAL: RODOPRIMA TRANSPORTES LTDA"),
 *  para exibir de forma honesta na conferência/classificação — nunca infere
 *  ou completa o nome, só recorta o que já está escrito no documento. */ function extractRazaoSocialMencionada(
  text,
) {
  const m = /raz[aã]o social[:\s]+([^\n\r]{3,80})/i.exec(text || "");
  if (!m) return null;
  return m[1]
    .replace(/\s{2,}/g, " ")
    .trim()
    .replace(/[.,;]+$/, "");
}
