/* js/documentos/previa-office.js — Tipos de arquivo visualizáveis e prévia de Excel/Word/PowerPoint. */
const OFFICE_MIME_BY_EXT = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xls: "application/vnd.ms-excel",
  csv: "text/csv",
  txt: "text/plain",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};
/** renderKindForMime: identifica o "tipo de pré-visualização" a partir do
 *  mimeType (com o nome do arquivo como reforço, já que alguns caminhos —
 *  ex. um upload antigo — podem trazer um mimeType genérico
 *  "application/octet-stream"). Retorna null quando não há nenhuma
 *  pré-visualização disponível para esse formato (aí só "Baixar" serve). */ function renderKindForMime(
  mime,
  filename,
) {
  const m = mime || "";
  if (m === "application/pdf") return "pdf";
  if (m.startsWith("image/")) return "image";
  const ext = (filename || "").toLowerCase().split(".").pop();
  if (
    m === OFFICE_MIME_BY_EXT.xlsx ||
    m === OFFICE_MIME_BY_EXT.xls ||
    m === "application/vnd.ms-excel.sheet.macroEnabled.12" ||
    ["xlsx", "xls"].includes(ext)
  )
    return "xlsx";
  if (m === OFFICE_MIME_BY_EXT.docx || ext === "docx") return "docx";
  if (m === OFFICE_MIME_BY_EXT.pptx || ext === "pptx") return "pptx";
  if (m === "text/csv" || ext === "csv") return "csv";
  if (m === "text/plain" || ext === "txt") return "txt";
  return null;
}
function isViewableMime(mime, filename) {
  return renderKindForMime(mime, filename) !== null;
}
/** parseCsvText: parser simples de CSV que respeita aspas ("campo, com
 *  vírgula") e quebras de linha dentro de campos entre aspas — suficiente
 *  para os arquivos reais do portal, sem precisar de mais uma dependência
 *  externa só para isso. */ function parseCsvText(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += c;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => !(r.length === 1 && r[0] === ""));
}
const OFFICE_PREVIEW_MAX_ROWS = 500;
const OFFICE_PREVIEW_MAX_COLS = 40;
/** buildOfficePreview: converte os bytes reais do arquivo (nunca inventa
 *  conteúdo) para uma forma pronta de renderizar em ViewerModal, de
 *  acordo com `kind` (ver renderKindForMime). Cada formato usa uma
 *  biblioteca carregada via CDN (ver <head>) — se ela não tiver carregado
 *  (rede bloqueada), lança um erro claro em vez de fingir uma
 *  pré-visualização que não existe; quem chama trata isso caindo em
 *  "Baixar". PDF e imagem não passam por aqui (já têm caminho próprio,
 *  nativo do navegador). */ async function buildOfficePreview(kind, bytes, filename) {
  if (kind === "xlsx") {
    if (!window.XLSX) throw new Error("Biblioteca de planilhas indisponível agora.");
    const wb = window.XLSX.read(bytes, { type: "array" });
    const sheets = wb.SheetNames.map((nome) => {
      const rowsFull = window.XLSX.utils.sheet_to_json(wb.Sheets[nome], {
        header: 1,
        raw: false,
        defval: "",
      });
      const truncatedRows = rowsFull.length > OFFICE_PREVIEW_MAX_ROWS;
      const rows = rowsFull
        .slice(0, OFFICE_PREVIEW_MAX_ROWS)
        .map((r) => r.slice(0, OFFICE_PREVIEW_MAX_COLS));
      const truncatedCols = rowsFull.some((r) => r.length > OFFICE_PREVIEW_MAX_COLS);
      return { nome, rows, truncated: truncatedRows || truncatedCols };
    });
    return { kind, sheets };
  }
  if (kind === "csv") {
    const text = new TextDecoder("utf-8").decode(bytes);
    const rowsFull = parseCsvText(text);
    const truncated = rowsFull.length > OFFICE_PREVIEW_MAX_ROWS;
    const rows = rowsFull
      .slice(0, OFFICE_PREVIEW_MAX_ROWS)
      .map((r) => r.slice(0, OFFICE_PREVIEW_MAX_COLS));
    return { kind, sheets: [{ nome: filename || "CSV", rows, truncated }] };
  }
  if (kind === "txt") {
    const text = new TextDecoder("utf-8").decode(bytes);
    return { kind, text };
  }
  if (kind === "docx") {
    if (!window.mammoth) throw new Error("Biblioteca de documentos Word indisponível agora.");
    const arrayBuffer = bytes.slice().buffer;
    const result = await window.mammoth.convertToHtml({ arrayBuffer });
    return { kind, html: result.value };
  }
  if (kind === "pptx") {
    if (!window.JSZip) throw new Error("Biblioteca de arquivos ZIP indisponível agora.");
    const zip = await window.JSZip.loadAsync(bytes);
    const slidePaths = Object.keys(zip.files)
      .filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))
      .sort((a, b) => {
        const na = parseInt(a.match(/slide(\d+)\.xml$/)[1], 10);
        const nb = parseInt(b.match(/slide(\d+)\.xml$/)[1], 10);
        return na - nb;
      });
    const slides = [];
    for (const path of slidePaths) {
      const xml = await zip.files[path].async("text");
      const textos = [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]);
      slides.push(
        textos
          .join(" ")
          .replace(/&amp;/g, "&")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&quot;/g, '"')
          .replace(/&apos;/g, "'")
          .trim(),
      );
    }
    return { kind, slides };
  }
  throw new Error("Formato sem pré-visualização.");
}
/** viewDocument: abre o arquivo original DENTRO do portal (modal com o
 *  visualizador nativo do navegador para PDF/imagem, ou uma
 *  pré-visualização convertida para Excel/Word/PowerPoint/CSV/texto — nunca
 *  a pasta do Google Drive) quando o formato permite. `onView`, passado
 *  pelas telas, recebe { url?, doc, company, mimeType, bytes, kind,
 *  sheets?/html?/text?/slides? } e é quem efetivamente abre o modal
 *  (`ViewerModal`, no componente raiz) — esta função só resolve o arquivo
 *  real e decide se ele é visualizável. */ async function viewDocument(
  doc,
  { onNotify, company, onView } = {},
) {
  const mime = doc.arquivo?.mimeType || "";
  const filename = doc.arquivo?.nomeOriginal || doc.tipo;
  const kind = renderKindForMime(mime, filename);
  if (!kind) {
    onNotify?.(
      "A visualização deste formato não está disponível. Utilize Baixar para acessar o arquivo original.",
      "info",
    );
    return;
  }
  try {
    const { blob, mimeType, bytes } = await fetchDocumentFile(doc);
    if (kind === "image" || kind === "pdf") {
      const url = URL.createObjectURL(blob);
      if (onView) {
        onView({ url, doc, company, mimeType, bytes, kind });
      } else {
        window.open(url, "_blank");
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
    } else {
      let preview;
      try {
        preview = await buildOfficePreview(kind, bytes, filename);
      } catch (e) {
        onNotify?.(
          "Não foi possível gerar a pré-visualização deste arquivo agora. Utilize Baixar para acessar o original.",
          "info",
        );
        return;
      }
      onView?.({ doc, company, mimeType, bytes, kind, ...preview, onDownload: () => downloadDocument(company, doc, {}) });
    }
    logDocumentAction("visualizou_documento", {
      empresa: companyLabelFor(company),
      documento: doc.tipo,
    });
  } catch (e) {
    onNotify?.(
      e instanceof DocumentFileError
        ? e.message
        : "Não foi possível abrir o documento.",
      "error",
    );
  }
}
/* ---- Empacotamento em ZIP com os arquivos ORIGINAIS (nativo, sem libs) ---- */ let crcTable =
  null;
