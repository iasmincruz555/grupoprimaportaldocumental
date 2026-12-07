/* js/documentos/zip.js — Geração e download de ZIP e pacotes de documentos por base. */
function crc32(bytes) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++)
    crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
/** createZip: empacota { name, data(Uint8Array) }[] em um Blob .zip válido
 *  (método "store" — sem compressão, sem dependências externas).
 *
 *  UTF8_FLAG (bit 11 do "general purpose bit flag", 0x0800 — "Language
 *  encoding flag (EFS)" na especificação do ZIP): marca que o nome do
 *  arquivo está em UTF-8. Sem esse bit ligado, o Explorer do Windows (que
 *  não assume UTF-8 por padrão) decodifica o nome usando a codepage OEM do
 *  sistema, e todo caractere acentuado vira lixo — bug relatado pela
 *  Iasmin, 2026-09-21, com nomes como "Ap│lice" em vez de "Apólice" depois
 *  de extrair o ZIP. `encoder.encode` já gera os bytes em UTF-8; faltava só
 *  avisar isso no cabeçalho. */ const ZIP_UTF8_FLAG = 0x0800;
function createZip(
  files,
) {
  const encoder = new TextEncoder();
  const now = new Date();
  const dosTime =
    ((now.getHours() << 11) |
      (now.getMinutes() << 5) |
      (now.getSeconds() >> 1)) &
    0xffff;
  const dosDate =
    (((now.getFullYear() - 1980) << 9) |
      ((now.getMonth() + 1) << 5) |
      now.getDate()) &
    0xffff;
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;
  files.forEach((f) => {
    const nameBytes = encoder.encode(f.name);
    const data = f.data;
    const crc = crc32(data);
    const size = data.length;
    const local = new Uint8Array(30 + nameBytes.length);
    const dv = new DataView(local.buffer);
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(6, ZIP_UTF8_FLAG, true);
    dv.setUint16(8, 0, true);
    dv.setUint16(10, dosTime, true);
    dv.setUint16(12, dosDate, true);
    dv.setUint32(14, crc, true);
    dv.setUint32(18, size, true);
    dv.setUint32(22, size, true);
    dv.setUint16(26, nameBytes.length, true);
    dv.setUint16(28, 0, true);
    local.set(nameBytes, 30);
    const localOffset = offset;
    localChunks.push(local, data);
    offset += local.length + data.length;
    const central = new Uint8Array(46 + nameBytes.length);
    const dvc = new DataView(central.buffer);
    dvc.setUint32(0, 0x02014b50, true);
    dvc.setUint16(4, 20, true);
    dvc.setUint16(6, 20, true);
    dvc.setUint16(8, ZIP_UTF8_FLAG, true);
    dvc.setUint16(10, 0, true);
    dvc.setUint16(12, dosTime, true);
    dvc.setUint16(14, dosDate, true);
    dvc.setUint32(16, crc, true);
    dvc.setUint32(20, size, true);
    dvc.setUint32(24, size, true);
    dvc.setUint16(28, nameBytes.length, true);
    dvc.setUint32(42, localOffset, true);
    central.set(nameBytes, 46);
    centralChunks.push(central);
  });
  const centralStart = offset;
  let centralSize = 0;
  centralChunks.forEach((c) => (centralSize += c.length));
  const end = new Uint8Array(22);
  const dve = new DataView(end.buffer);
  dve.setUint32(0, 0x06054b50, true);
  dve.setUint16(8, files.length, true);
  dve.setUint16(10, files.length, true);
  dve.setUint32(12, centralSize, true);
  dve.setUint32(16, centralStart, true);
  return new Blob([...localChunks, ...centralChunks, end], {
    type: "application/zip",
  });
}
async function downloadZip(blob, filename) {
  await entregaArquivo(blob, filename);
}
/** allPdf: só oferece a unificação em PDF quando TODOS os documentos do
 *  conjunto forem realmente PDF — nunca força conversão de formatos
 *  diferentes (regra #16: quando não for possível, o caminho é o ZIP). */ function allPdf(
  docs,
) {
  return (
    docs.length > 1 &&
    docs.every((d) => (d.arquivo?.mimeType || "") === "application/pdf")
  );
}
/** mergePdfDocuments: gera uma CÓPIA unificada em PDF a partir dos arquivos
 *  ORIGINAIS reais (lê os bytes de cada um via fetchDocumentFile — nunca
 *  escreve nada de volta no Google Drive). Depende da biblioteca pdf-lib
 *  carregada na página publicada; se ela não estiver disponível, informa
 *  isso explicitamente em vez de simular um resultado. */ async function mergePdfDocuments(
  docs,
) {
  if (!(window.PDFLib && window.PDFLib.PDFDocument)) {
    throw new DocumentFileError(
      "A unificação em PDF não está disponível neste ambiente (biblioteca de PDF não carregada).",
    );
  }
  const { PDFDocument } = window.PDFLib;
  const merged = await PDFDocument.create();
  for (const d of docs) {
    const { blob } = await fetchDocumentFile(d);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const pages = await merged.copyPages(src, src.getPageIndices());
    pages.forEach((p) => merged.addPage(p));
  }
  const mergedBytes = await merged.save();
  return new Blob([mergedBytes], { type: "application/pdf" });
}
/** createDocumentPackage: busca os arquivos ORIGINAIS de cada documento e monta
 *  a estrutura de pastas por categoria. Documentos cujo arquivo original não
 *  for encontrado NÃO entram no ZIP — apenas são reportados em `failed`. */ async function createDocumentPackage(
  company,
  docs,
  opts = {},
) {
  const files = [];
  const failed = [];
  for (const d of docs) {
    try {
      const { blob, filename } = await fetchDocumentFile(d);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const catLabel =
        CATEGORIES.find((c) => c.key === d.categoria)?.label || "Outros";
      const catIndex = CATEGORIES.findIndex((c) => c.key === d.categoria) + 1;
      const folder = `${String(catIndex).padStart(2, "0")}_${safeFileSlug(catLabel)}`;
      files.push({ name: `${folder}/${filename}`, data: bytes });
    } catch (e) {
      failed.push({
        doc: d,
        message:
          e instanceof DocumentFileError
            ? e.message
            : "Falha ao obter o arquivo.",
      });
    }
  }
  const zipName =
    opts.zipName ||
    `Documentacao_${safeFileSlug(company.nomeFantasia || company.razaoSocial)}_${company.id}.zip`;
  return { files, failed, zipName };
}
/** sanitizeClientNameForFilename: troca só os caracteres realmente
 *  inválidos em nome de arquivo/pasta (\ / : * ? " < > | e quebras de
 *  linha) por um hífen, e normaliza espaços — preserva acentuação,
 *  maiúsculas/minúsculas e a forma como a pessoa digitou o nome do
 *  cliente, sem alterar o nome além do estritamente necessário (pedido
 *  explícito da Iasmin, 2026-09-17, campo 3 do fluxo em lote). */
function sanitizeClientNameForFilename(nome) {
  return String(nome || "")
    .replace(/[\\/:*?"<>|\r\n\t]+/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}
/** createDocumentPackageMultiBase: mesma lógica de createDocumentPackage,
 *  mas reunindo documentos de VÁRIAS bases num único ZIP — usado pelo fluxo
 *  "Envio de Documentações em Lote" (pedido da Iasmin, 2026-09-17).
 *  `numerados` é uma lista ÚNICA e FLAT de {numero, doc} (quem monta a
 *  numeração — "N" pra uma documentação resolvida numa base só, "N.1",
 *  "N.2"... pra uma resolvida em várias bases/candidatos — é o chamador,
 *  hoje só `processarLote`). SEM nenhuma pasta por base (mudança de
 *  2026-09-23, pedido explícito da Iasmin: a segregação anterior em pastas
 *  "Matriz"/"Filial X" atrapalhava mais do que ajudava, mesmo pra
 *  solicitações pequenas — o título de cada documento já inclui
 *  "Matriz"/"Filial X" quando aplicável, então a pasta era redundante) — o
 *  ZIP final é uma lista única, "<número> - <documento>" direto na raiz,
 *  sempre com o arquivo ORIGINAL, nunca recriado; falhas pontuais não
 *  derrubam o resto do pacote. */
async function createDocumentPackageMultiBase(numerados, opts = {}) {
  const files = [];
  const failed = [];
  for (const num of numerados) {
    try {
      const { bytes, filename } = await fetchDocumentFile(num.doc);
      const ext = (filename || "").split(".").pop();
      // sanitizeClientNameForFilename (não safeFileSlug — esse tira
      // acento/vira snake_case, ilegível pra um nome de arquivo que a
      // Iasmin vai ler) tira só os caracteres realmente inválidos em
      // nome de arquivo/pasta. Essencial aqui porque alguns rótulos de
      // tipo documental têm "/" no nome (ex.: "ANTT/RNTRC", "ANTT/RNTRC -
      // Relação de Frotas") — sem isso, o "/" virava separador de pasta
      // DENTRO do zip, e o item aparecia como uma PASTA vazia em vez de
      // um arquivo (bug relatado pela Iasmin, 2026-09-21, com prints do
      // Explorer mostrando "1 - ANTT" e "8 - ANTT" como pastas).
      const nomeBase = `${num.numero} - ${sanitizeClientNameForFilename(docTituloExibido(num.doc))}`;
      const nomeArquivo =
        ext && ext !== filename ? `${nomeBase}.${ext}` : nomeBase;
      files.push({ name: nomeArquivo, data: bytes });
    } catch (e) {
      failed.push({
        doc: num.doc,
        message:
          e instanceof DocumentFileError
            ? e.message
            : "Falha ao obter o arquivo.",
      });
    }
  }
  return { files, failed, zipName: opts.zipName || "Documentacoes.zip" };
}
/* ---- Upload (estrutura preparada para conexão futura com API real) ---- */ /** uploadDocument: // API REAL AQUI: POST /api/documents/upload (multipart/form-data)
 *  Deve enviar arquivo original + metadados (empresa, categoria, tipo, versão,
 *  usuário responsável) e armazenar nome original, extensão, MIME, tamanho e
 *  data de upload. Ainda não conectado nesta demonstração de frontend. */ async function uploadDocument(/* company, categoria, tipo, file */) {
  throw new DocumentFileError(
    "Upload ainda não conectado a um repositório real. Estrutura pronta para integração com POST /api/documents/upload.",
  );
}
