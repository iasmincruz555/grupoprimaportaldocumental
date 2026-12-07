/* js/documentos/extracao-de-campos.js — Extração de número, órgão, município, datas e validade de documentos. */
const UF_LIST = [
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
];
/** extractNumeroDocumento: numero/identificacao do documento (ex.: "5540/23",
 *  "Alvara no 118461/2026") - so aceita quando ha um rotulo real (no, numero,
 *  protocolo, processo, alvara, certificado, registro, apolice, licenca)
 *  logo antes do numero; nunca captura um numero solto do texto (evita CEP,
 *  telefone, CNPJ etc. por engano - nunca inventa). */
function extractNumeroDocumento(text) {
  if (!text) return null;
  const re =
    /(?:n[º°o]\.?|numero|n[uú]mero|protocolo|processo|alvar[áa]|certificado|registro|ap[óo]lice|licen[çc]a)\s*(?:n[º°o]\.?)?\s*:?\s*([0-9]{2,8}(?:[.\/\-][0-9]{2,8}){0,3})/i;
  const m = re.exec(text);
  if (!m) return null;
  const numero = m[1].trim();
  if (/^\d{2}\.\d{3}\.\d{3}$/.test(numero)) return null;
  return numero;
}
/** ORGAO_PATTERNS: reconhece orgaos emissores reais (prefeituras, secretarias,
 *  corpo de bombeiros, vigilancia sanitaria, Receita Federal, Junta
 *  Comercial, cartorios) - nunca infere um orgao que nao esta escrito no
 *  documento. */
const ORGAO_PATTERNS = [
  /Prefeitura(?: Municipal)? d[eao] [A-ZÀ-Ý][\wÀ-ÿ'-]*(?: [A-ZÀ-Ý][\wÀ-ÿ'-]*){0,3}/,
  /Munic[íi]pio de [A-ZÀ-Ý][\wÀ-ÿ'-]*(?: [A-ZÀ-Ý][\wÀ-ÿ'-]*){0,3}/,
  /Secretaria(?: Municipal| de Estado)? d[eao] [A-ZÀ-Ý][\wÀ-ÿ' -]{3,50}?(?=[\n\r.,;]|$)/,
  /Corpo de Bombeiros(?: Militar)?(?: d[eao] Estado d[eao] [A-ZÀ-Ý][\wÀ-ÿ]+(?: [A-ZÀ-Ý][\wÀ-ÿ]+){0,2})?/,
  /Vigil[âa]ncia Sanit[áa]ria(?: (?:Municipal|Estadual))?/,
  /Ag[êe]ncia Nacional de Vigil[âa]ncia Sanit[áa]ria/,
  /\bANVISA\b/,
  /Instituto Brasileiro do Meio Ambiente[^\n.,;]{0,10}/,
  /\bIBAMA\b/,
  /Junta Comercial(?: d[eao] Estado d[eao] [A-ZÀ-Ý][\wÀ-ÿ]+(?: [A-ZÀ-Ý][\wÀ-ÿ]+){0,2})?/,
  /Receita Federal(?: do Brasil)?/,
  /Cart[óo]rio[^\n.,;]{0,60}/,
  /Delegacia Regional[^\n.,;]{0,40}/,
];
function extractOrgaoEmissor(text) {
  if (!text) return null;
  for (const re of ORGAO_PATTERNS) {
    const m = re.exec(text);
    if (m)
      return m[0]
        .replace(/\s{2,}/g, " ")
        .trim()
        .replace(/[.,;]+$/, "");
  }
  return null;
}
/** extractMunicipioUf: casa o nome de um municipio REAL das bases do
 *  Grupoprima (ou uma UF entre parenteses ao lado do orgao) - nunca deduz
 *  um municipio que nao esta escrito no documento. */
function extractMunicipioUf(text, orgaoTexto, companies) {
  if (!text) return { municipio: null, uf: null };
  let uf = null,
    municipio = null;
  const parenMatch = /\(([A-Z]{2})\)/.exec(orgaoTexto || text);
  if (parenMatch && UF_LIST.includes(parenMatch[1])) uf = parenMatch[1];
  for (const c of companies || []) {
    if (!c.municipio) continue;
    const escaped = c.municipio.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const reMun = new RegExp(`\\b${escaped}\\b`, "i");
    if (reMun.test(orgaoTexto || "") || reMun.test(text)) {
      municipio = c.municipio;
      if (!uf) uf = c.uf;
      break;
    }
  }
  return { municipio, uf };
}
const MESES_EXTENSO = {
  janeiro: "01",
  fevereiro: "02",
  março: "03",
  marco: "03",
  abril: "04",
  maio: "05",
  junho: "06",
  julho: "07",
  agosto: "08",
  setembro: "09",
  outubro: "10",
  novembro: "11",
  dezembro: "12",
};
function extractDataPorExtenso(str) {
  const m = /(\d{1,2})\s*(?:de)?\s*([a-zà-ú]+)\s*(?:de)?\s*(\d{4})/i.exec(
    str || "",
  );
  if (!m) return null;
  const mes = MESES_EXTENSO[normalize(m[2])];
  if (!mes) return null;
  return `${m[1].padStart(2, "0")}/${mes}/${m[3]}`;
}
/** extractDataRotulada: so aceita uma data logo apos um rotulo especifico
 *  (emissao/emitido para a data de emissao; validade/vencimento para a data
 *  de validade) - nunca pega a primeira data solta do texto, que poderia
 *  ser qualquer coisa (data de nascimento de socio, data de abertura etc.). */
function extractDataRotulada(text, labelsRegex) {
  if (!text) return null;
  const re = new RegExp(
    `(?:${labelsRegex})[^0-9A-Za-zÀ-ÿ]{0,15}(\\d{2}\\/\\d{2}\\/\\d{4}|\\d{1,2}\\s*(?:de)?\\s*[A-Za-zà-ú]+\\s*(?:de)?\\s*\\d{4})`,
    "i",
  );
  const m = re.exec(text);
  if (!m) return null;
  const raw = m[1];
  if (raw.includes("/")) return raw;
  return extractDataPorExtenso(raw);
}
/** extractDataEmissaoDateline: fallback usado só quando não há nenhum
 *  rótulo explícito de emissão (extractDataRotulada acima não achou nada) —
 *  reconhece o padrão de "local e data" tradicionalmente usado no
 *  rodapé/assinatura de documentos brasileiros (ex.: "Campo Grande, 15 de
 *  março de 2024" ou "Campo Grande - MS, 15 de março de 2024"), restrito ao
 *  ÚLTIMO TERÇO do texto extraído — aproxima "perto da assinatura" e reduz
 *  (sem eliminar) o risco de pegar uma data solta do meio do documento.
 *  Pedido explícito da Iasmin (2026-09-28): ampliar a detecção automática
 *  de data de emissão mesmo sabendo desse risco pequeno — ela concordou
 *  explicitamente em aceitá-lo. Só reconhece data POR EXTENSO (nunca
 *  DD/MM/AAAA solto sem rótulo): um número separado por barras aparece
 *  demais em outros contextos — CNPJ mal formatado, número de processo
 *  etc. — pra arriscar sem um rótulo por perto. */
function extractDataEmissaoDateline(text) {
  if (!text) return null;
  const trimmed = text.trim();
  if (!trimmed) return null;
  const trecho = trimmed.slice(Math.floor((trimmed.length * 2) / 3));
  const re =
    /[A-ZÀ-Ý][A-Za-zà-ÿ]+(?:\s[A-ZÀ-Ý][A-Za-zà-ÿ]+){0,3}(?:\s*[-\/]\s*[A-Z]{2})?\s*,\s*(\d{1,2}\s*(?:de)?\s*[A-Za-zà-ú]+\s*(?:de)?\s*\d{4})\b/;
  const m = re.exec(trecho);
  if (!m) return null;
  return extractDataPorExtenso(m[1]);
}
function extractDataEmissao(text) {
  return (
    extractDataRotulada(
      text,
      "data de emiss[ãa]o|emiss[ãa]o|emitid[oa]|expedid[oa]|expedi[çc][ãa]o",
    ) || extractDataEmissaoDateline(text)
  );
}
function extractDataValidade(text) {
  return extractDataRotulada(
    text,
    "data de validade|validade|v[áa]lid[oa] at[ée]|vencimento|vence em|v[áa]lido por at[ée]",
  );
}
/** extractDocumentFields: reune numero, orgao emissor (com UF entre
 *  parenteses quando identificado), municipio, UF, data de emissao e data
 *  de validade a partir do texto REAL do documento (extraido ou via OCR) -
 *  cada campo so e preenchido quando ha evidencia textual real; nunca um
 *  valor fabricado (item "nunca inventa" da arquitetura). */
function extractDocumentFields(text, companies) {
  const orgao = extractOrgaoEmissor(text);
  const { municipio, uf } = extractMunicipioUf(text, orgao, companies);
  let orgaoFinal = orgao;
  if (orgao && uf && !/\([A-Z]{2}\)/.test(orgao))
    orgaoFinal = `${orgao} (${uf})`;
  return {
    numero: extractNumeroDocumento(text),
    orgao: orgaoFinal,
    municipio,
    uf,
    dataEmissao: extractDataEmissao(text),
    dataValidade: extractDataValidade(text),
  };
}
