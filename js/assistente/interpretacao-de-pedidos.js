/* js/assistente/interpretacao-de-pedidos.js — Vocabulário, correção de digitação e interpretação de pedidos de documentos. */
/* ---- Tolerância a erros de digitação + busca livre por título (2026-10-06) ----
 * Pedido da Iasmin: "PSCMO" (letras trocadas) não era reconhecido, e documentos
 * cujo tipo ainda não existe na lista fixa (DOC_TYPE_KEYWORDS) só podiam ser
 * achados se alguém acrescentasse uma entrada nova. Aqui: (1) pequenas
 * digitações erradas de NOMES/SIGLAS de documentos são corrigidas antes do
 * reconhecimento (só contra um vocabulário conhecido — nunca "adivinha"
 * palavra qualquer); (2) quando nada é reconhecido, procura as palavras (ou a
 * SIGLA formada pelas iniciais do título, ex.: PCMSO = Programa de Controle
 * Médico de Saúde Ocupacional) nos títulos dos documentos reais. */
const TITULO_STOPWORDS = new Set(["de", "da", "do", "das", "dos", "e", "a", "o", "as", "os", "para", "por", "em", "no", "na", "nos", "nas", "com", "um", "uma", "me", "manda", "mande", "envia", "enviar", "quero", "preciso", "queria", "pode", "voce", "documento", "documentos", "arquivo", "arquivos", "da", "tem", "ter", "mostra", "mostrar", "favor", "por favor", "pfv", "pf", "matriz", "filial", "base", "mais", "recente", "atual", "ultimo", "ultima"]);
const DIGITACAO_VOCAB_EXTRA = ["pcmso", "sassmaq", "avcb", "cnpj", "ibama", "rctr", "cndt", "fgts", "alvara", "licenca", "sanitaria", "ambiental", "certidao", "negativa", "apolice", "contrato", "social", "alteracao", "contratual", "balanco", "balancete", "faturamento", "inscricao", "estadual", "municipal", "federal", "trabalhista", "falencia", "seguro", "matriz", "filial", "funcionamento", "bombeiros", "qualidade", "gerenciamento", "emergencia", "procuracao", "regularidade", "bombeiros", "titularidade", "bancaria", "bancarias", "bancario", "bancarios", "comprovante", "pagamento"];
let _vocabDigitacaoBase = null;
function vocabularioDigitacaoBase() {
  if (_vocabDigitacaoBase) return _vocabDigitacaoBase;
  const set = new Set(DIGITACAO_VOCAB_EXTRA);
  DOC_TYPE_KEYWORDS.forEach((k) => normalize(k.label).split(/[^a-z0-9]+/).forEach((w) => { if (w.length >= 4 && !TITULO_STOPWORDS.has(w)) set.add(w); }));
  _vocabDigitacaoBase = set;
  return set;
}
/** Distância de edição (inserção/remoção/troca) com troca de letras vizinhas contando 1. */
function distanciaDigitacao(a, b) {
  const d = [];
  for (let i = 0; i <= a.length; i++) { d[i] = [i]; }
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const custo = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + custo);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}
/** Sigla formada pelas iniciais das palavras de um título (sem "de/da/e..."). */
function siglaDoTitulo(titulo) {
  return normalize(titulo).split(/[^a-z0-9]+/).filter((w) => w && !TITULO_STOPWORDS.has(w) && w.length > 1).map((w) => w[0]).join("");
}
function vocabularioDosDocumentos(companies) {
  const set = new Set();
  (companies || []).forEach((c) => (c.documentos || []).forEach((d) => {
    const titulo = `${d.titulo || ""} ${d.tipo || ""}`;
    normalize(titulo).split(/[^a-z0-9]+/).forEach((w) => { if (w.length >= 4 && !TITULO_STOPWORDS.has(w)) set.add(w); });
    const sg = siglaDoTitulo(d.titulo || d.tipo || "");
    if (sg.length >= 4 && sg.length <= 8) set.add(sg);
  }));
  return set;
}
/** corrigirDigitacao: devolve { texto, correcoes:[{de,para}] }. Só troca uma
 *  palavra quando ela NÃO é uma palavra conhecida e há UM vocábulo conhecido a
 *  1 edição (2 para palavras longas); variações só de plural não contam. */
function corrigirDigitacao(texto, vocabExtra) {
  const vocab = vocabularioDigitacaoBase();
  const extra = vocabExtra || new Set();
  const correcoes = [];
  const out = (texto || "").replace(/[\p{L}\p{N}]+/gu, (palavra) => {
    const n = normalize(palavra);
    if (n.length < 4 || /\d/.test(n) || vocab.has(n) || extra.has(n) || TITULO_STOPWORDS.has(n)) return palavra;
    const tol = n.length >= 8 ? 2 : 1;
    let melhor = null;
    let melhorD = 99;
    let empate = false;
    const candidatos = [...vocab, ...extra];
    for (const v of candidatos) {
      if (Math.abs(v.length - n.length) > tol) continue;
      let dist = distanciaDigitacao(n, v);
      // letras embaralhadas (mesmas letras, outra ordem — ex.: PSCMO/PCMSO)
      const embaralhada = n.length >= 5 && n !== v && n.split("").sort().join("") === v.split("").sort().join("");
      if (embaralhada && dist > tol) dist = tol;
      if (dist === 0 || dist > tol) continue;
      if (n.replace(/(es|s)$/, "") === v.replace(/(es|s)$/, "")) return palavra; // só plural: não mexe
      if (n.slice(0, -1) === v.slice(0, -1) && /[aeo]/.test(n.slice(-1)) && /[aeo]/.test(v.slice(-1))) return palavra; // só a vogal final (gênero: sanitário/sanitária): variação válida, não é erro
      if (dist < melhorD) { melhor = v; melhorD = dist; empate = false; }
      else if (dist === melhorD && v !== melhor) empate = true;
    }
    if (!melhor || empate) return palavra;
    const para = palavra === palavra.toUpperCase() ? melhor.toUpperCase() : melhor;
    correcoes.push({ de: palavra, para });
    return para;
  });
  return { texto: out, correcoes };
}
/** buscarDocsPorTituloLivre: documentos cujo título/tipo/nome do arquivo contém
 *  TODAS as palavras relevantes do texto — ou cuja sigla (iniciais do título)
 *  é uma das palavras (ex.: "pcmso"). Devolve [] se o texto não tiver nada
 *  relevante (evita casar frases genéricas com qualquer documento). */
function buscarDocsPorTituloLivre(docs, texto) {
  const toks = normalize(texto).split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !TITULO_STOPWORDS.has(w));
  if (toks.length === 0 || !toks.some((w) => w.length >= 4)) return [];
  return (docs || []).filter((d) => {
    const base = normalize(`${d.titulo || ""} ${d.tipo || ""} ${(d.arquivo && d.arquivo.nome) || ""}`);
    const sigla = siglaDoTitulo(d.titulo || d.tipo || "");
    return toks.every((w) => base.includes(w) || (sigla.length >= 3 && w === sigla));
  });
}
/** dobrarPluralDeSiglas: "AFEs", "AFE's", "PGRs", "CNDs"... passam a valer como
 *  a sigla no singular (pedido da Iasmin, 2026-10-07: "afes" não era
 *  reconhecido, só "afe"). Só siglas de documentos conhecidas — nunca mexe em
 *  palavras comuns. Texto já normalizado (minúsculo, sem acento). */
const SIGLAS_PLURALIZAVEIS = /\b(afe|pgr|pae|pcmso|cnd|cndt|crf|ctf|rntrc|sassmaq|ltcat|pcmat)(?:'s|s)\b/g;
function dobrarPluralDeSiglas(t) {
  return t.replace(SIGLAS_PLURALIZAVEIS, "$1");
}
/** PEDE_ARQUIVO_NO_TEXTO: palavras que mostram que a pessoa quer o ARQUIVO
 *  (e não só o número) — "arquivo cnpj ba", "me manda o cnpj de PE",
 *  "baixar cnpj", "cnpj em pdf". Pedido da Iasmin, 2026-10-08: "arquivo
 *  cnpj ba" respondia só o número do CNPJ, sem entregar o documento. */
const PEDE_ARQUIVO_NO_TEXTO =
  /\b(arquivos?|documentos?|pdf|copia|via|anexo|mand\w*|envi\w*|baix\w*|download|visualiz\w*|abr(e|ir)|mostr\w*|ver|cartao|comprovante)\b/;
/** pedeCertidaoSimplificada: "certidão simplificada/certificada" ou "junta comercial" avulso
 *  (sem falar em contrato, alteração, consolidação etc.) — é a Certidão da Junta, não os
 *  contratos sociais. Texto já normalizado. */
const RE_CERT_SIMPLIFICADA_NOME = /certid\w*\s+(simplificada|certificada)/;
const RE_CERT_SIMPLIFICADA_FRASE = /certid\w*\s+(simplificada|certificada)|\bjunta comercial\b/g;
function pedeCertidaoSimplificada(t) {
  if (RE_CERT_SIMPLIFICADA_NOME.test(t)) return true;
  return /\bjunta comercial\b/.test(t) && !/altera|contrat|consolida|distrato|estatuto|\bata\b|registr|arquiv|requerimento|societ/.test(t);
}
const LABEL_CERT_SIMPLIFICADA = "Certidão Simplificada";
/** Documento da Certidão Simplificada/Certificada, seja qual for o tipo/categoria gravado:
 *  o título ou o nome do arquivo decide. */
function ehCertidaoSimplificadaDoc(d) {
  const t = normalize(`${d.titulo || ""} ${(d.arquivo && d.arquivo.nome) || ""}`);
  return d.tipo === LABEL_CERT_SIMPLIFICADA || RE_CERT_SIMPLIFICADA_NOME.test(t) || /certid\w*.{0,60}\bjunta comercial\b|\bjunta comercial\b.{0,60}certid/.test(t);
}
/** singularizarPedido: aceita plurais e a sigla "IE" nos pedidos do chat
 *  ("inscrições estaduais", "certidões negativas", "procurações") — antes só
 *  o singular exato era reconhecido e a frase caía na consulta genérica da
 *  base. Texto já normalizado (sem acento, minúsculo). */
function singularizarPedido(t) {
  return t
    .replace(/\binscricoes\b/g, "inscricao")
    .replace(/\bestaduais\b/g, "estadual")
    .replace(/\bmunicipais\b/g, "municipal")
    .replace(/\bfederais\b/g, "federal")
    .replace(/\b(certidoes|procuracoes|alteracoes|consolidacoes)\b/g, (m) => m.replace(/oes$/, "ao"))
    .replace(/\bcontratos sociais\b/g, "contrato social")
    .replace(/\bie\b/g, "inscricao estadual");
}
function detectRequestedTypes(text) {
  const t = singularizarPedido(dobrarPluralDeSiglas(normalize(text)));
  const tipos = DOC_TYPE_KEYWORDS.filter((k) => k.match.test(t));
  if (pedeCertidaoSimplificada(t) && !tipos.some((k) => k.label === LABEL_CERT_SIMPLIFICADA)) {
    const cert = DOC_TYPE_KEYWORDS.find((k) => k.label === LABEL_CERT_SIMPLIFICADA);
    if (cert) tipos.push(cert);
  }
  // "cnpj" sozinho nunca é tipo (quase todo documento imprime um CNPJ), mas
  // "cnpj" + palavra de pedir arquivo/enviar é o Cartão CNPJ.
  if (tipos.length === 0 && /\bcnpjs?\b/.test(t) && PEDE_ARQUIVO_NO_TEXTO.test(t)) {
    const cartao = DOC_TYPE_KEYWORDS.find((k) => k.label === "Cartão CNPJ");
    if (cartao) return [cartao];
  }
  return tipos;
}
function detectRequestedCategories(text) {
  let t = singularizarPedido(dobrarPluralDeSiglas(normalize(text)));
  // "certidão simplificada"/"junta comercial" avulso é UM documento, não a categoria inteira
  // de Contratos Sociais.
  if (pedeCertidaoSimplificada(t)) t = t.replace(RE_CERT_SIMPLIFICADA_FRASE, " ");
  const base = CATEGORY_ALIASES.filter((k) => k.match.test(t)).map(
    (k) => k.key,
  );
  const extra = CHAT_ONLY_CATEGORY_ALIASES.filter(
    (k) => k.match.test(t) && !base.includes(k.key),
  ).map((k) => k.key);
  return [...base, ...extra];
}
/** NOMES_DE_ESTADO_POR_UF: nome por extenso do estado de cada base ("Bahia",
 *  "Pernambuco"...), já normalizado (sem acento, minúsculo). Pedido da
 *  Iasmin, 2026-10-08: "cartão CNPJ da Bahia" precisa achar a Filial 0013 —
 *  antes só valiam id, município, CNPJ e a sigla da UF. */
const NOMES_DE_ESTADO_POR_UF = {
  MS: "mato grosso do sul",
  PE: "pernambuco",
  PR: "parana",
  SP: "sao paulo",
  ES: "espirito santo",
  MG: "minas gerais",
  PB: "paraiba",
  BA: "bahia",
};
/** rotuloBaseComEstado: "Filial 0005 · Paraná" — o nome do estado ao lado do número da
 *  filial, para identificar a base de relance (Iasmin, 2026-10-13). A Matriz fica "Matriz". */
const NOMES_EXIBICAO_ESTADO_POR_UF = {
  MS: "Mato Grosso do Sul", PE: "Pernambuco", PR: "Paraná", SP: "São Paulo",
  ES: "Espírito Santo", MG: "Minas Gerais", PB: "Paraíba", BA: "Bahia",
};
function rotuloBaseComEstado(c) {
  if (!c) return "";
  if (c.tipo === "Matriz") return "Matriz";
  const estado = NOMES_EXIBICAO_ESTADO_POR_UF[c.uf];
  return estado ? `Filial ${c.id} · ${estado}` : `Filial ${c.id}`;
}
function citaNomeDoEstadoDaBase(nq, c) {
  const nome = NOMES_DE_ESTADO_POR_UF[c.uf];
  if (!nome) return false;
  return new RegExp(`(^|[^a-z0-9])${nome}([^a-z0-9]|$)`).test(nq);
}
/** findCompanyInQuery: resolve a empresa/estabelecimento citado numa
 *  pergunta em linguagem natural. Critérios em ordem de prioridade — id da
 *  filial, município e CNPJ primeiro (mais específicos); a sigla de UF
 *  (ex.: "CNPJ de PE", "alvará de MG") entra por último, delimitada por
 *  palavra inteira, para não colidir com palavras comuns que sobrem após a
 *  normalização (ex.: "pé"). Cada estabelecimento real do Grupoprima tem
 *  uma UF distinta, então esse critério é seguro como último recurso. */ function findCompanyInQuery(
  q,
  companies,
) {
  const nq = normalize(q);
  if (nq.includes("matriz")) return companies.find((c) => c.tipo === "Matriz");
  for (const c of companies) {
    if (nq.includes(c.id)) return c;
    if (nq.includes(normalize(c.municipio))) return c;
    if (nq.includes(normalize(c.cnpj.replace(/\D/g, "")))) return c;
  }
  for (const c of companies) {
    if (citaNomeDoEstadoDaBase(nq, c)) return c;
  }
  for (const c of companies) {
    const re = new RegExp(`\\b${normalize(c.uf)}\\b`);
    if (re.test(nq)) return c;
  }
  return null;
}
/** findCompaniesInQuery: versão em LOTE de `findCompanyInQuery` — reconhece,
 *  numa única pergunta, TODAS as bases citadas (não só a primeira/mais
 *  prioritária), pedido explícito da Iasmin, 2026-09-22: "Cnpj matriz e
 *  filiais também deve causar efeito similar ao de envio em lote de
 *  documentações. Assim como caso seja dito só uma filial + matriz, ou
 *  afins, deve haver reconhecimento e envio dos documentos respectivos
 *  solicitados." Antes disso, só existia `findCompanyInQuery` (singular,
 *  usada em todo o resto do chat/contexto — preservada sem nenhuma
 *  alteração, continua a única fonte pra "empresa atual da conversa"), que
 *  para "CNPJ matriz e filiais" resolvia só a Matriz (primeira prioridade:
 *  a palavra "matriz") e ignorava "e filiais" por completo.
 *  Reconhece:
 *   - "matriz" citada → inclui a Matriz;
 *   - cada filial citada individualmente por id, município, CNPJ ou UF
 *     (mesmos critérios de `findCompanyInQuery`, mas aplicados a TODAS as
 *     empresas, não só a primeira que bater) → inclui cada uma;
 *   - "todas as filiais"/"todas as bases"/"todos os estabelecimentos"
 *     (explícito) → inclui todas as filiais, mesmo sem nenhuma citada por
 *     nome;
 *   - "filiais" no plural, genérico, sem nenhuma filial específica
 *     reconhecida junto (ex.: "matriz e filiais") → mesmo efeito acima,
 *     entendendo que "filiais" ali quer dizer "todas elas", não uma
 *     ambiguidade sem resposta.
 *  Devolve uma lista (nunca duplica a mesma empresa). Lista com 0 ou 1
 *  empresa não é tratada como "múltiplas bases" por quem chama esta função
 *  — o fluxo de uma empresa só (já existente, via `findCompanyInQuery`)
 *  continua valendo normalmente nesses casos, sem nenhuma mudança de
 *  comportamento. */
function findCompaniesInQuery(q, companies) {
  const nq = normalize(q);
  const matriz = companies.find((c) => c.tipo === "Matriz") || null;
  const filiais = companies.filter((c) => c.tipo !== "Matriz");
  const found = [];
  const addUnique = (c) => {
    if (c && !found.includes(c)) found.push(c);
  };
  const pediuTodasAsFiliais =
    /todas?\s+as\s+filiais|todas?\s+as\s+bases|todos\s+os\s+estabelecimentos/.test(
      nq,
    );
  if (nq.includes("matriz")) addUnique(matriz);
  if (pediuTodasAsFiliais) filiais.forEach(addUnique);
  // Id/município/CNPJ/nome do estado/UF valem para TODAS as bases, inclusive a
  // Matriz (Iasmin, 2026-10-09: "cnpj ba e ms" devolvia só a Bahia porque a
  // sigla "MS" só era procurada nas filiais — e a única base de MS é a Matriz).
  // "filial"/"filiais" sem "matriz" continua NÃO incluindo a Matriz por UF.
  const todasAsBases = matriz ? [matriz, ...filiais] : filiais;
  const pediuSoFilial = /\bfilia(l|is)\b/.test(nq) && !nq.includes("matriz");
  const candidatas = pediuSoFilial ? filiais : todasAsBases;
  for (const c of candidatas) {
    if (found.includes(c)) continue;
    if (nq.includes(c.id)) addUnique(c);
    else if (nq.includes(normalize(c.municipio))) addUnique(c);
    else if (nq.includes(normalize(c.cnpj.replace(/\D/g, "")))) addUnique(c);
  }
  for (const c of candidatas) {
    if (found.includes(c)) continue;
    if (citaNomeDoEstadoDaBase(nq, c)) addUnique(c);
  }
  for (const c of candidatas) {
    if (found.includes(c)) continue;
    const re = new RegExp(`\\b${normalize(c.uf)}\\b`);
    if (re.test(nq)) addUnique(c);
  }
  // "filiais" no plural, sem nenhuma filial específica reconhecida acima —
  // "matriz e filiais"/"cnpj das filiais" quer dizer todas, não nenhuma.
  const nenhumaFilialEspecificaCitada = found.every((c) => c === matriz);
  if (!pediuTodasAsFiliais && nenhumaFilialEspecificaCitada && /\bfiliais\b/.test(nq)) {
    filiais.forEach(addUnique);
  }
  // "bases" no plural genérico, sem "matriz" nem nenhuma filial específica
  // reconhecida (nem por id, município, UF ou CNPJ) — "cnpjs das bases"/
  // "documentos das bases" quer dizer todas, mesmo sem "todas" explícito
  // (bug relatado pela Iasmin, 2026-09-24, com print: "cnpjs das bases"
  // caía no fallback genérico por devolver uma lista vazia aqui).
  if (found.length === 0 && /\bbases\b/.test(nq)) {
    addUnique(matriz);
    filiais.forEach(addUnique);
  }
  return found;
}
/** agruparPedidoPorBase: "cnpj ms e ba, carta de titularidade, inscrição municipal" —
 *  as bases citadas valem só para o trecho (separado por vírgula/ponto e vírgula/ponto)
 *  em que aparecem; os trechos SEM base citada seguem só com a Matriz (Iasmin,
 *  2026-10-09: o assistente mandava tudo das duas bases). Devolve null quando o pedido
 *  não tem essa forma (nenhum trecho com base, trecho só de base, "tudo da..."),
 *  e o fluxo de sempre continua. Cada grupo: { types, categories, companies }. */
function agruparPedidoPorBase(text, companies) {
  const matriz = companies.find((c) => c.tipo === "Matriz") || null;
  if (!matriz) return null;
  const partes = String(text || "")
    .replace(/([\p{L}\p{N}]{2})\.(\s+)/gu, "$1;$2")
    .split(/\s*[;\n]+\s*|\s*,\s*/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (partes.length < 2) return null;
  const grupos = [];
  let comBase = 0, semBase = 0;
  for (const parte of partes) {
    const p = parseIntent(parte);
    const types = p.types || [], categories = p.categories || [];
    const bases = findCompaniesInQuery(parte, companies);
    if (p.intent === "DOWNLOAD_ALL_DOCUMENTS") return null;
    if (types.length === 0 && categories.length === 0) {
      if (bases.length > 0) return null; // trecho só de base: ambíguo, mantém o fluxo de sempre
      // Trecho sem tipo conhecido e sem base (ex.: "comprovante bancário"): procura pelo
      // título dos documentos, só na Matriz, como o pedido isolado já faz.
      const palavras = normalize(parte).split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !TITULO_STOPWORDS.has(w));
      if (palavras.length > 0) grupos.push({ types: [], categories: [], companies: [matriz], titulo: parte });
      continue;
    }
    if (bases.length > 0) comBase++; else semBase++;
    grupos.push({ types, categories, companies: bases.length > 0 ? bases : [matriz] });
  }
  if (comBase === 0) return null; // ninguém citou base: o fluxo de sempre cuida
  return grupos;
}
/** docsDoTipoPedido: documentos de um TIPO pedido. Primeiro pelo `tipo`
 *  gravado (regra de sempre); só se NADA bater, cai na rede de segurança —
 *  documentos da MESMA categoria do tipo cujo título/nome do arquivo casa
 *  com o mesmo padrão de reconhecimento (DOC_TYPE_KEYWORDS). Cobre
 *  documentos já cadastrados com tipo vazio/diferente (ex.: "Programa de
 *  Controle Médico de Saúde Ocupacional" salvo antes de existir o tipo
 *  PCMSO), sem alterar nenhum pedido que já encontrava documentos. */
const TIPOS_GENERICOS_NO_FALLBACK = new Set(["Alvará de Localização e Funcionamento", "Outro documento", "Apólice"]);
function docsDoTipoPedido(docs, label, keyword) {
  const labels = tipoLabelsAceitos(label);
  const textoDoc = (d) => normalize(`${d.titulo || ""} ${(d.arquivo && d.arquivo.nome) || ""}`);
  // Alvará Sanitário e AVCB/Bombeiros nunca fazem parte do tipo genérico
  // "Alvará de Localização e Funcionamento", mesmo que o `tipo` gravado do
  // documento esteja genérico: o título/arquivo decide (2026-10-08).
  if (label === LABEL_CERT_SIMPLIFICADA) return docs.filter(ehCertidaoSimplificadaDoc);
  const ehGenericoAlvara = label === "Alvará de Localização e Funcionamento";
  const proprioDeOutroTipo = (d) => {
    const t = textoDoc(d);
    return RE_TEXTO_SANITARIO.test(t) || RE_TEXTO_BOMBEIROS.test(t) || d.tipo === "AVCB" || d.tipo === "Licença Sanitária";
  };
  const porTipo = docs.filter((d) => labels.includes(d.tipo) && !(ehGenericoAlvara && proprioDeOutroTipo(d)));
  if (porTipo.length > 0 || !keyword || !keyword.match) return porTipo;
  // AVCB: o documento real pode estar cadastrado em "Licenças e Alvarás".
  const categoriasAceitas = keyword.label === "AVCB" ? [keyword.key, "licencas_autorizacoes"] : [keyword.key];
  const outrosLabels = new Set(DOC_TYPE_KEYWORDS.map((k) => k.label).filter((l) => l !== keyword.label));
  return docs.filter((d) => {
    if (!categoriasAceitas.includes(d.categoria)) return false;
    // Já tem um tipo específico próprio (ex.: Licença Sanitária): não é
    // puxado para outro tipo só porque o título cita uma palavra parecida.
    if (d.tipo && !TIPOS_GENERICOS_NO_FALLBACK.has(d.tipo) && outrosLabels.has(d.tipo) && !labels.includes(d.tipo)) return false;
    if (ehGenericoAlvara && proprioDeOutroTipo(d)) return false;
    return keyword.match.test(textoDoc(d));
  });
}
/** searchDocuments: localiza documentos de uma empresa por tipo/categoria.
 *  Pedido de TIPO específico (`wantedTypeKeys`, ex.: "CND municipal") filtra
 *  por `d.tipo === t.label` — o tipo específico, nunca a categoria inteira
 *  (`t.key`) (pedido explícito da Iasmin, 2026-09-16: "CND municipal de MS"
 *  não pode devolver a Federal e a Estadual junto, só porque as três
 *  compartilham a categoria "Fiscal e Tributária"). Quando ninguém tem
 *  exatamente esse tipo, NUNCA cai de volta para a categoria inteira como
 *  substituto — isso reintroduziria o mesmo problema (mandar documentos que
 *  não foram pedidos); fica como "não encontrado" mesmo. Pedido de
 *  CATEGORIA inteira (`wantedCategoryKeys`, ex.: "toda a documentação de
 *  seguros") continua filtrando por `d.categoria`, propositalmente — é um
 *  pedido diferente, que realmente quer tudo daquela categoria.
 *  `seguroCliente` (opcional, pedido explícito da Iasmin, 2026-09-17): um
 *  pedido de categoria "seguros" SEM cliente citado ("me manda o seguro")
 *  nunca inclui seguros direcionados a um cliente específico (ex.: "Endosso
 *  Nestlé") — só os gerais da empresa. Só quando `seguroCliente` é
 *  informado (ex.: "seguro da Nestlé") a busca INVERTE: traz só os
 *  documentos daquele cliente, nunca os gerais junto.
 *  `afeAtividade` (opcional, pedido explícito da Iasmin, 2026-09-18): mesma
 *  ideia aplicada à AFE — "AFE" sozinho no pedido pega TODAS as AFEs válidas
 *  (nenhuma é "a mais atual", todas continuam valendo); quando uma atividade
 *  conhecida é citada (ex.: "AFE de saneantes"), filtra só a(s) AFE(s)
 *  daquela atividade. `anoDocumento` (opcional, mesmo pedido): idem para
 *  Contabilidade — "DRE" sozinho traz todos os anos; "DRE de 2024" filtra só
 *  aquele ano. Tipos de Seguros sem substituição (Apólice RCTR-C/RC-DC)
 *  reaproveitam `seguroCliente` aqui também (o mesmo filtro já aplicado
 *  abaixo pro pedido de categoria "seguros" inteira). */ function searchDocuments({
  company,
  wantedTypeKeys = [],
  wantedCategoryKeys = [],
  seguroCliente = null,
  afeAtividade = null,
  anoDocumento = null,
  selecaoAlteracao = null,
}) {
  const found = [];
  const notFoundLabels = [];
  const seenIds = new Set();
  // 2026-09-22 (bug real relatado pela Iasmin: pedir "CND FGTS"/"CND
  // trabalhista" devolvia TODAS as certidões negativas juntas; pedir "Ibama"
  // devolvia também a Licença Ambiental e duplicava o próprio IBAMA) — o
  // texto de um pedido de TIPO específico quase sempre também bate,
  // incidentalmente, com o alias mais genérico da CATEGORIA daquele mesmo
  // tipo (ex.: "CND FGTS" contém a palavra "cnd", que sozinha já é alias da
  // categoria inteira "Certidões Negativas"; "Ibama" contém "ibama", que
  // também é alias da categoria "Ambiental", onde mora a Licença Ambiental).
  // Isso fazia `wantedCategoryKeys` vir preenchido JUNTO com
  // `wantedTypeKeys` mesmo quando a pessoa nunca pediu a categoria inteira —
  // e o laço de categoria abaixo, que traz TODOS os documentos daquela
  // categoria (proposital pra um pedido genuíno de categoria, ex.: "toda a
  // documentação de seguros"), sem nenhuma seleção de "mais recente",
  // acabava se somando ao resultado do tipo específico: documentos de
  // outros tipos da mesma categoria entravam junto, e até uma versão mais
  // antiga do MESMO tipo (que o laço de tipo já tinha escolhido só a mais
  // recente) podia entrar de novo pelo laço de categoria, com um id
  // diferente. Mesma regra já documentada acima ("tipo específico ... nunca
  // a categoria inteira") e já aplicada no envio em lote
  // (`matchChecklistItemToCompany`, item 1: tipo específico é sempre o
  // critério primário) — quando um TIPO específico DA MESMA categoria foi
  // reconhecido no pedido, a expansão daquela categoria é ignorada nesta
  // busca (a categoria só volta a valer quando NENHUM tipo específico DELA
  // foi identificado — pedido de categoria de verdade, ex.: "quais licenças
  // temos", "toda a documentação de seguros"). Ajustado em 2026-09-28
  // (pedido explícito da Iasmin) pra ser POR CATEGORIA, não global: antes,
  // reconhecer QUALQUER tipo (de qualquer categoria) zerava a expansão de
  // TODAS as categorias pedidas na mesma frase — o que quebrava "seguro e
  // PGR" (a PGR é reconhecida como tipo de uma categoria diferente,
  // "Segurança, Qualidade e Compliance", e zerava a categoria "seguros"
  // sem motivo, sumindo com as apólices). Agora só a categoria à qual o
  // tipo reconhecido pertence é zerada — preserva o comportamento original
  // pros casos que motivaram a regra (CND FGTS, Ibama), porque ali o tipo e
  // a categoria batida são exatamente a mesma. O rótulo genérico "Apólice"
  // (sem RCTR-C/RC-DC) nunca conta como "tipo específico" aqui — ele só bate
  // por causa da palavra solta "apólice(s)" no próprio pedido de categoria
  // ("apólices de seguro e PGR" também reconhece esse rótulo à toa) e nunca
  // corresponde a nenhum documento real cadastrado.
  const categoryKeysEfetivos = wantedCategoryKeys.filter(
    (catKey) =>
      !wantedTypeKeys.some((t) => t.key === catKey && t.label !== "Apólice"),
  );
  wantedTypeKeys.forEach((t) => {
    let matches = docsDoTipoPedido(company.documentos, t.label, t);
    // Pedido de UMA alteração específica ("contrato social 22"): busca na
    // categoria societária inteira, já que o `tipo` gravado varia ("Contrato
    // Social" x "Alteração Contratual") entre os documentos reais.
    if (selecaoAlteracao && TIPOS_ALTERACAO_CONTRATUAL.has(t.label)) {
      matches = company.documentos.filter((d) => d.categoria === "contratos_sociais");
    }
    const semSubstituicao = SEM_SUBSTITUICAO_TIPOS.has(t.label);
    // Refinamento de AFE/seguro-cliente/ano — mesma regra reaproveitada pelo
    // "Envio de documentações em lote" (`matchChecklistItemToCompany`), via
    // `refinarMatchesPorRegraDeTipoEspecifico`, para nunca haver duas
    // implementações divergentes da mesma regra entre o chat e o lote.
    const refinado = refinarMatchesPorRegraDeTipoEspecifico(matches, t.label, {
      seguroCliente,
      afeAtividade,
      anoDocumento,
      selecaoAlteracao,
    });
    matches = refinado.matches;
    if (selecaoAlteracao && TIPOS_ALTERACAO_CONTRATUAL.has(t.label)) {
      // Seleção por número (uma ou várias alterações, ex.: "contrato social
      // 23, 22 e 21"): traz TODAS as pedidas, cada uma como documento
      // próprio, e avisa individualmente quais números não existem.
      refinado.faltantes.forEach((n) => notFoundLabels.push(`${n}ª Alteração Contratual`));
      if (matches.length === 0 && refinado.faltantes.length === 0) notFoundLabels.push("Contrato Social (alterações pedidas)");
      matches.forEach((d) => {
        if (!seenIds.has(d.id)) {
          found.push(d);
          seenIds.add(d.id);
        }
      });
      return;
    }
    let notFoundLabel = `${t.label}${refinado.sufixo}`;
    if (matches.length === 0) {
      // "Apólice" genérico sem nenhum documento com esse tipo exato: as apólices reais
      // (RCTR-C, RC-DC, RC-V) vêm pela categoria Seguros — não conta como "não encontrado".
      if (t.label === "Apólice" && wantedCategoryKeys.includes("seguros")) return;
      notFoundLabels.push(notFoundLabel);
      return;
    }
    if (semSubstituicao) {
      // Ver SEM_SUBSTITUICAO_TIPOS: nenhum documento desses tipos "arquiva"
      // outro do mesmo tipo (pedido explícito da Iasmin, 2026-09-18) — ao
      // contrário dos demais tipos abaixo, aqui NUNCA se pega só
      // sortDocumentsByVersion(matches)[0]: traz todos os que bateram nos
      // filtros acima (um só, quando atividade/cliente/ano restringiu a
      // exatamente um; todos, se o pedido foi genérico) — nunca "escolhe o
      // mais recente" como se um substituísse o outro.
      matches.forEach((d) => {
        if (!seenIds.has(d.id)) {
          found.push(d);
          seenIds.add(d.id);
        }
      });
      return;
    } // company.documentos já vem ordenado do mais recente para o mais antigo (sortDocumentsByVersion),
    // então o primeiro elemento do filtro é sempre a versão mais atual deste tipo.
    const best = sortDocumentsByVersion(matches)[0];
    if (!seenIds.has(best.id)) {
      found.push(best);
      seenIds.add(best.id);
    }
  });
  categoryKeysEfetivos.forEach((catKey) => {
    let matches = company.documentos.filter((d) => d.categoria === catKey);
    let notFoundLabel = CATEGORIES.find((c) => c.key === catKey)?.label || catKey;
    if (catKey === "contratos_sociais" && selecaoAlteracao) {
      const f = filtrarPorSelecaoAlteracao(matches, selecaoAlteracao);
      f.faltantes.forEach((n) => {
        const l = `${n}ª Alteração Contratual`;
        if (!notFoundLabels.includes(l)) notFoundLabels.push(l);
      });
      if (f.docs.length === 0 && f.faltantes.length === 0) notFoundLabels.push("Contrato Social (alterações pedidas)");
      f.docs.forEach((d) => {
        if (!seenIds.has(d.id)) {
          found.push(d);
          seenIds.add(d.id);
        }
      });
      return;
    }
    if (catKey === "seguros") {
      const clientePrefix = seguroCliente
        ? `seguro_cliente_${slugifyDocFamily(seguroCliente)}`
        : null;
      if (clientePrefix) {
        matches = matches.filter((d) => (d.docFamily || "").startsWith(clientePrefix));
        notFoundLabel = `Seguro ${seguroCliente}`;
      } else {
        // Pedido GENÉRICO da categoria inteira "seguros" (sem cliente
        // específico, sem tipo específico reconhecido — senão nem chegaria
        // aqui, ver categoryKeysEfetivos acima): pedido explícito da Iasmin,
        // 2026-09-28 — "ao solicitar 'apólices'/'seguros'/'apólice de
        // seguro'... somente o RCTR-C, o RC-DC e o RC-V devem ser enviados".
        // Restringe às duas apólices reais, nunca a categoria inteira como
        // cadastrada no portal (que pode incluir a PGR por particularidade
        // do cadastro real — ela é de "Segurança, Qualidade e Compliance",
        // nunca deveria aparecer aqui — e outros tipos avulsos como Endosso/
        // Certificado de Seguro/Condições Particulares, que só devem
        // aparecer quando pedidos pelo próprio tipo, nunca por tabela). A
        // PGR entra junto só quando citada explicitamente na MESMA
        // pergunta — nesse caso ela chega pelo laço de TIPO acima (categoria
        // diferente, nunca zerada por esta regra — ver comentário de
        // categoryKeysEfetivos).
        matches = apolicesGeraisVigentes(
          matches.filter(
            (d) =>
              (d.subcategoria || "geral") !== "clientes_especificos" &&
              !!apoliceGeralLabelDoDoc(d),
          ),
        );
      }
    }
    if (matches.length === 0) {
      if (!notFoundLabels.includes(`Documentos ${notFoundLabel}`))
        notFoundLabels.push(`Documentos ${notFoundLabel}`);
      return;
    }
    matches.forEach((d) => {
      if (!seenIds.has(d.id)) {
        found.push(d);
        seenIds.add(d.id);
      }
    });
  }); // Garante mais-recente-primeiro dentro de cada tipo/categoria, sem embaralhar
  // a ordem relativa entre tipos diferentes solicitados na mesma pergunta.
  const sortedFound = [...found].sort((a, b) => {
    if (a.categoria !== b.categoria) return 0; // sort estável preserva ordem original entre categorias
    return (docSortValue(b) ?? 0) - (docSortValue(a) ?? 0);
  });
  return { found: sortedFound, notFoundLabels };
}
function getDocument(company, docId) {
  return company.documentos.find((d) => d.id === docId) || null;
}
