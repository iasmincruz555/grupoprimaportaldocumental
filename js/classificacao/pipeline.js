/* js/classificacao/pipeline.js — Pipeline de classificação de documentos (nome, pasta, conteúdo, OCR). */
/* =========================================================================
   PIPELINE DE CLASSIFICAÇÃO — análise real, em etapas, antes de qualquer
   "necessita de conferência" (regra explícita da usuária: esse status é
   EXCEÇÃO, nunca padrão/fallback). Ordem seguida para cada arquivo novo:

     ETAPA 1 — nome do arquivo (categoria, CNPJ, filial, data, versão)
     ETAPA 2 — estrutura de pastas (contexto, nunca decide sozinha contra
               uma evidência de conteúdo)
     ETAPA 3 — leitura do conteúdo real do arquivo (PDF: texto extraído via
               pdf.js — sem OCR automático; ver limitação abaixo)
     ETAPA 4 — cruzamento das evidências pela hierarquia de confiança:
               conteúdo > CNPJ/filial no conteúdo > nome do arquivo > pasta
     confiança (alta/média/baixa) → só cai em "necessita de conferência"
     nos 4 casos excepcionais da regra (sem identificação, conflito,
     ilegível, ambíguo) — nunca por uma informação secundária ausente.

   OCR AUTOMÁTICO (Tesseract.js, em português): quando o PDF não tem texto
   embutido (provável digitalização/scan) — ou quando o próprio arquivo já
   é uma imagem (JPG/PNG etc.) —, a pipeline tenta ler as primeiras
   páginas por OCR real, no próprio navegador, antes de desistir. Nunca
   inventa texto: só processa o que o OCR efetivamente reconheceu, pela
   MESMA hierarquia de evidências usada para texto embutido (ver
   `buildContentEvFromText`) — o campo `viaOcr` fica marcado no resultado
   para que quem revisar saiba que aquela evidência veio de uma leitura de
   imagem, não do texto original do arquivo. É best-effort: quando a
   biblioteca não carrega (ex.: rede bloqueada no ambiente) ou o
   reconhecimento falha, o documento cai em conferência com o motivo
   "provável digitalização sem texto", exatamente como antes de existir
   OCR automático — nunca um erro escondido. A fila de conferência ainda
   oferece o botão manual "Analisar com IA" (capability "sample" +
   imagem, disparado só por clique explícito de um administrador, só
   dentro do claude.ai) como uma segunda tentativa, mais robusta, para os
   casos em que o OCR automático também não conseguir ler a página.
   DOC/DOCX/XLS/XLSX: sem biblioteca de leitura de conteúdo disponível
   neste ambiente hoje — a classificação desses formatos usa nome+pasta
   apenas, e o motivo registrado no item deixa essa limitação explícita
   em vez de fingir uma leitura que não ocorreu.
   ========================================================================= */ /** extractCnpjs: todas as ocorrências de CNPJ (com ou sem máscara) num texto. */ function extractCnpjs(
  text,
) {
  const re = /(\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})/g;
  const out = [];
  let m;
  while ((m = re.exec(text || ""))) out.push(m[1].replace(/\D/g, ""));
  return [...new Set(out)];
}
function companyByCnpjDigits(digitsList, companies) {
  for (const digits of digitsList || []) {
    const c = companies.find((co) => co.cnpj.replace(/\D/g, "") === digits);
    if (c) return c;
  }
  return null;
}
/** companiesByCnpjDigits: TODOS os estabelecimentos cujo CNPJ aparece na
 *  lista de dígitos encontrados (nunca só o primeiro) — usado para
 *  detectar quando um documento (ex.: uma apólice) cita explicitamente
 *  mais de um CNPJ do Grupoprima, sinal real de Abrangência "Múltiplos
 *  estabelecimentos" (item 8/9 da nova arquitetura — nunca presumida,
 *  só quando o próprio conteúdo realmente cita os CNPJs). */ function companiesByCnpjDigits(
  digitsList,
  companies,
) {
  const found = [];
  const seen = new Set();
  for (const digits of digitsList || []) {
    const c = companies.find((co) => co.cnpj.replace(/\D/g, "") === digits);
    if (c && !seen.has(c.id)) {
      found.push(c);
      seen.add(c.id);
    }
  }
  return found;
}
/** detectCorporateWidePhrase: reconhece só MENÇÃO EXPLÍCITA no próprio
 *  texto de que o documento vale para toda a empresa/todas as unidades —
 *  nunca inferida a partir da categoria do documento (regra explícita
 *  item 23: "categoria não deve determinar abrangência"). */ function detectCorporateWidePhrase(
  text,
) {
  const norm = normalize(text || "");
  return /todas as filiais|todos os estabelecimentos|todas as unidades|abrangencia corporativa|aplicavel a (todo o )?grupo|grupo grupoprima( inteiro)?|matriz e (todas as )?filiais|nivel corporativo|corporativo\b/.test(
    norm,
  );
}
function companyByFilialMention(normText, companies) {
  for (const c of companies) {
    if (
      normText.includes(`filial ${c.id}`) ||
      normText.includes(`filial_${c.id}`) ||
      normText.includes(`filial${c.id}`)
    )
      return c;
    if (c.tipo === "Matriz" && /matriz/.test(normText)) return c;
  }
  return null;
}
function categoriaKeywordMatches(normText) {
  return CATEGORY_ALIASES.filter((a) => a.match.test(normText)).map(
    (a) => a.key,
  );
}
/** docTypeLabelFor: rótulo de TIPO documental mais específico que a
 *  categoria (reaproveita DOC_TYPE_KEYWORDS, já usado pelo Assistente para
 *  reconhecer o mesmo texto em perguntas livres — nenhum dicionário novo). */ function docTypeLabelFor(
  normText,
) {
  const hit = DOC_TYPE_KEYWORDS.find((k) => k.match.test(normText));
  return hit ? hit.label : null;
}
/** refinarTipoContabilPorPosicao: um DFC cita "balanço patrimonial" e "resultado"
 *  no corpo; quando o tipo achado é uma demonstração contábil, vale a que
 *  aparece primeiro no texto (o título do relatório fica no topo), não a
 *  primeira da lista de palavras-chave. */
function refinarTipoContabilPorPosicao(normText, tipo) {
  if (!tipo || !TIPOS_CONTABEIS_PERIODICOS.includes(tipo)) return tipo;
  let melhor = tipo;
  let melhorPos = Infinity;
  DOC_TYPE_KEYWORDS.forEach((k) => {
    if (!TIPOS_CONTABEIS_PERIODICOS.includes(k.label) || !(k.match instanceof RegExp)) return;
    const pos = normText.search(k.match);
    if (pos >= 0 && pos < melhorPos) {
      melhorPos = pos;
      melhor = k.label;
    }
  });
  return melhor;
}
/** ETAPA 1 — análise do nome do arquivo. */ function analyzeFilename(
  title,
  companies,
) {
  const norm = normalize(title);
  const categorias = categoriaKeywordMatches(norm);
  const cnpjs = extractCnpjs(title);
  const empresaPorCnpj = companyByCnpjDigits(cnpjs, companies);
  const empresaPorFilial = companyByFilialMention(norm, companies);
  const categoriaResolvida = categorias.length === 1 ? categorias[0] : null;
  return {
    fonte: "nome_do_arquivo",
    categorias,
    categoria: categoriaResolvida,
    subcategoriaSeguros:
      categoriaResolvida === "seguros" ? detectSegurosSubcategoria(norm) : null,
    categoriaAmbigua: categorias.length > 1,
    tipo: docTypeLabelFor(norm),
    versaoSugerida: extractVersaoLabel(categoriaResolvida, title),
    historicoDetectado: matchHistoricalCompanyName(title),
    numero: extractNumeroDocumento(title),
    cnpjs,
    empresa: empresaPorCnpj || empresaPorFilial || null,
    empresaFonte: empresaPorCnpj
      ? "cnpj_no_nome_do_arquivo"
      : empresaPorFilial
        ? "filial_mencionada_no_nome"
        : null,
    possuiData: /(\d{2}[\/\-]\d{2}[\/\-]\d{4})|\b(19|20)\d{2}\b/.test(title),
    possuiVersao: /\bv\.?\s?\d+\b|\balteracao\s?\d+|\d+\s?a\s?alteracao/.test(
      norm,
    ),
    corporativoDetectado: detectCorporateWidePhrase(title),
  };
}
/** ETAPA 2 — análise da estrutura de pastas (nomes das pastas até o arquivo,
 *  sem incluir a raiz "PORTAL DOCUMENTAL | GRUPOPRIMA"). Contexto adicional
 *  — nunca decide sozinha contra uma evidência explícita do conteúdo. Além
 *  da categoria, também reconhece CNPJ ou menção de filial/matriz no nome
 *  de alguma pasta do caminho — usado só como ÚLTIMO recurso para a
 *  empresa/filial (sempre depois de CNPJ no conteúdo, CNPJ no nome do
 *  arquivo e menção de filial no nome do arquivo — nunca sobrepõe nenhuma
 *  dessas evidências, só preenche quando elas faltam). */ const FOLDER_NAME_CATEGORY_HINTS =
  { alvaras: "licencas_autorizacoes", cnpj: "cnpj" };
function analyzeFolderPath(folderPath, companies) {
  const path = folderPath || [];
  const categorias = new Set();
  const folderCnpjs = [];
  let empresaPorPasta = null;
  let empresaPastaFonte = null;
  path.forEach((name) => {
    const norm = normalize(name);
    categoriaKeywordMatches(norm).forEach((k) => categorias.add(k));
    if (FOLDER_NAME_CATEGORY_HINTS[norm])
      categorias.add(FOLDER_NAME_CATEGORY_HINTS[norm]);
    const cnpjsNaPasta = extractCnpjs(name);
    cnpjsNaPasta.forEach((c) => folderCnpjs.push(c));
    if (!empresaPorPasta) {
      const porCnpj = companyByCnpjDigits(cnpjsNaPasta, companies || []);
      if (porCnpj) {
        empresaPorPasta = porCnpj;
        empresaPastaFonte = "cnpj_na_estrutura_de_pastas";
      } else {
        const porFilial = companyByFilialMention(norm, companies || []);
        if (porFilial) {
          empresaPorPasta = porFilial;
          empresaPastaFonte = "filial_mencionada_na_estrutura_de_pastas";
        }
      }
    }
  });
  const list = [...categorias];
  return {
    fonte: "estrutura_de_pastas",
    caminho: path,
    categorias: list,
    categoria: list.length === 1 ? list[0] : null,
    categoriaAmbigua: list.length > 1,
    cnpjs: folderCnpjs,
    empresa: empresaPorPasta,
    empresaFonte: empresaPastaFonte,
  };
}
/** extractPdfText: texto REAL já embutido no PDF, via pdf.js (mesma
 *  biblioteca já usada no visualizador do portal) — nunca OCR: um PDF
 *  escaneado (imagem) retorna pouco ou nenhum texto, o que o pipeline usa
 *  como sinal de "provável digitalização", não como erro silencioso. */ async function extractPdfText(
  bytes,
  maxPages = 5,
) {
  if (!window.pdfjsLib) return { ok: false, motivo: "pdfjs_indisponivel" };
  let pdf = null;
  try {
    pdf = await window.pdfjsLib.getDocument({
      data: new Uint8Array(bytes),
    }).promise;
    const n = Math.min(pdf.numPages, maxPages);
    let text = "";
    for (let i = 1; i <= n; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      text += content.items.map((it) => it.str).join(" ") + "\n";
      if (page.cleanup) page.cleanup();
    }
    return { ok: true, text, paginasLidas: n, totalPaginas: pdf.numPages };
  } catch (e) {
    return { ok: false, motivo: "erro_ao_processar_pdf" };
  } finally {
    // Libera o PDF carregado (memória do worker do pdf.js) — sem isto,
    // cada PDF lido ficava retido até fechar a aba.
    if (pdf && pdf.destroy) {
      try {
        await pdf.destroy();
      } catch (e) {
        /* best-effort */
      }
    }
  }
}
/** ETAPA 3 — leitura do conteúdo. Só PDF tem leitura de texto implementada
 *  hoje; PDF e imagem têm leitura de texto (embutido e/ou via OCR)
 *  implementada; outros formatos retornam `lido:false` com o motivo
 *  explícito. */ function buildContentEvFromText(
  text,
  { viaOcr = false } = {},
  companies,
) {
  const normText = normalize(text);
  const categorias = categoriaKeywordMatches(normText);
  const categoriaResolvida = categorias.length === 1 ? categorias[0] : null;
  const camposExtraidos = extractDocumentFields(text, companies);
  return {
    fonte: "conteudo_do_arquivo",
    lido: true,
    legivel: true,
    viaOcr,
    cnpjs: extractCnpjs(text),
    categorias,
    categoria: categoriaResolvida,
    subcategoriaSeguros:
      categoriaResolvida === "seguros"
        ? detectSegurosSubcategoria(normText)
        : null,
    categoriaAmbigua: categorias.length > 1,
    tipo: refinarTipoContabilPorPosicao(normText, docTypeLabelFor(normText)),
    versaoSugerida: extractVersaoLabel(categoriaResolvida, text),
    historicoDetectado: matchHistoricalCompanyName(text),
    razaoSocialMencionada: extractRazaoSocialMencionada(text),
    corporativoDetectado: detectCorporateWidePhrase(text),
    numero: camposExtraidos.numero,
    orgao: camposExtraidos.orgao,
    municipioDetectado: camposExtraidos.municipio,
    ufDetectado: camposExtraidos.uf,
    dataEmissao: camposExtraidos.dataEmissao,
    dataValidade: camposExtraidos.dataValidade,
  };
}
/** extractTextViaOcrFromPdf: OCR real (Tesseract.js, em português) sobre as
 *  páginas renderizadas do PDF — usado só quando o PDF não tem texto
 *  embutido (provável digitalização/scan). Limitado a poucas páginas
 *  porque OCR é bem mais lento que ler texto embutido. Roda inteiramente
 *  no navegador — nenhum arquivo é enviado a um servidor de IA para isso.
 *  Nunca finge sucesso: se o Tesseract não estiver disponível (script não
 *  carregou, ex.: rede bloqueada) ou o reconhecimento falhar, devolve
 *  ok:false com o motivo — quem chama já sabe cair de volta em
 *  "necessita de conferência", nunca inventa texto. */ async function extractTextViaOcrFromPdf(
  bytes,
  maxPages = 2,
) {
  if (!window.Tesseract || !window.pdfjsLib)
    return { ok: false, motivo: "ocr_indisponivel_neste_ambiente" };
  let worker = null;
  let pdf = null;
  try {
    pdf = await window.pdfjsLib.getDocument({
      data: new Uint8Array(bytes),
    }).promise;
    const n = Math.min(pdf.numPages, maxPages);
    worker = await window.Tesseract.createWorker("por");
    let text = "";
    for (let i = 1; i <= n; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext("2d");
      await page.render({ canvasContext: ctx, viewport }).promise;
      const { data } = await worker.recognize(canvas);
      text += ((data && data.text) || "") + "\n";
      // Libera o bitmap da página (no Safari/Mac canvases grandes são o
      // maior consumo de memória do OCR).
      canvas.width = 0;
      canvas.height = 0;
      if (page.cleanup) page.cleanup();
    }
    return { ok: true, text, paginasLidas: n };
  } catch (e) {
    return { ok: false, motivo: "ocr_falhou_ou_bloqueado" };
  } finally {
    if (pdf && pdf.destroy) {
      try {
        await pdf.destroy();
      } catch (e) {
        /* best-effort */
      }
    }
    if (worker) {
      try {
        await worker.terminate();
      } catch (e) {
        /* liberar recursos é best-effort */
      }
    }
  }
}
/** extractTextViaOcrFromImage: mesmo OCR, para arquivos que já são imagem
 *  (JPG/PNG etc.) em vez de PDF — sem etapa de renderização via pdf.js. */ async function extractTextViaOcrFromImage(
  bytes,
  mimeType,
) {
  if (!window.Tesseract)
    return { ok: false, motivo: "ocr_indisponivel_neste_ambiente" };
  let worker = null;
  try {
    const blob = new Blob([bytes], { type: mimeType || "image/png" });
    worker = await window.Tesseract.createWorker("por");
    const { data } = await worker.recognize(blob);
    return { ok: true, text: (data && data.text) || "" };
  } catch (e) {
    return { ok: false, motivo: "ocr_falhou_ou_bloqueado" };
  } finally {
    if (worker) {
      try {
        await worker.terminate();
      } catch (e) {
        /* liberar recursos é best-effort */
      }
    }
  }
}
/** extractTextForResumoSolicitacao: extrai texto de um arquivo de pedido de
 *  cliente (Word, txt, Excel, PDF ou imagem) para alimentar a geração da
 *  checklist via IA (pedido da Iasmin, 2026-09-16 — "esses arquivos podem
 *  vir como word, docs, txt, excel, pdf, png, etc."). Recebe os bytes já
 *  resolvidos (nunca um File direto) — funciona tanto para um anexo recém
 *  escolhido no picker (File real) quanto para um anexo já salvo, buscado
 *  via `fetchHomologAnexoFile`/`fetchDocumentFile` (que devolvem
 *  {bytes, mimeType, filename}, não um File). Reaproveita as MESMAS
 *  bibliotecas já usadas na classificação automática de documentos
 *  (mammoth, XLSX, pdf.js, Tesseract OCR em português) — nenhuma extração
 *  nova foi inventada, só um novo ponto de entrada para elas. Nunca finge
 *  sucesso: formato não suportado ou falha real de leitura devolvem
 *  ok:false com o motivo, nunca um texto vazio disfarçado de sucesso. */
async function extractTextForResumoSolicitacao(bytesIn, mimeTypeIn, filenameIn) {
  const bytes = bytesIn instanceof Uint8Array ? bytesIn : new Uint8Array(bytesIn);
  const mimeType = mimeTypeIn || "";
  const ext = (filenameIn || "").toLowerCase().split(".").pop();
  const isPdf = mimeType === "application/pdf" || ext === "pdf";
  const isImage = mimeType.startsWith("image/") || ["png", "jpg", "jpeg"].includes(ext);
  const isDocx = mimeType === OFFICE_MIME_BY_EXT.docx || ext === "docx";
  const isXlsx =
    mimeType === OFFICE_MIME_BY_EXT.xlsx ||
    mimeType === OFFICE_MIME_BY_EXT.xls ||
    ["xlsx", "xls"].includes(ext);
  const isTxt = mimeType === "text/plain" || ext === "txt";
  const isCsv = mimeType === "text/csv" || ext === "csv";
  try {
    if (isPdf) {
      const direto = await extractPdfText(bytes, 30);
      if (direto.ok && direto.text && direto.text.trim().length > 40) {
        return { ok: true, text: direto.text };
      } // PDF sem texto embutido (provável digitalização) — cai para OCR real,
      // igual já acontece na classificação automática.
      const viaOcr = await extractTextViaOcrFromPdf(bytes, 8);
      if (viaOcr.ok && viaOcr.text && viaOcr.text.trim().length > 0)
        return { ok: true, text: viaOcr.text };
      return { ok: false, motivo: "pdf_sem_texto_reconhecivel" };
    }
    if (isImage) {
      const viaOcr = await extractTextViaOcrFromImage(bytes, mimeType);
      if (viaOcr.ok && viaOcr.text && viaOcr.text.trim().length > 0)
        return { ok: true, text: viaOcr.text };
      return { ok: false, motivo: viaOcr.motivo || "ocr_sem_texto_reconhecivel" };
    }
    if (isDocx) {
      if (!window.mammoth) return { ok: false, motivo: "biblioteca_word_indisponivel" };
      const result = await window.mammoth.extractRawText({
        arrayBuffer: bytes.slice().buffer,
      });
      return { ok: true, text: result.value || "" };
    }
    if (isXlsx) {
      if (!window.XLSX) return { ok: false, motivo: "biblioteca_planilha_indisponivel" };
      const wb = window.XLSX.read(bytes, { type: "array" });
      const partes = wb.SheetNames.map(
        (nome) => `--- ${nome} ---\n${window.XLSX.utils.sheet_to_csv(wb.Sheets[nome])}`,
      );
      return { ok: true, text: partes.join("\n\n") };
    }
    if (isTxt || isCsv) {
      return { ok: true, text: new TextDecoder("utf-8").decode(bytes) };
    }
    return { ok: false, motivo: "formato_nao_suportado" };
  } catch (e) {
    return { ok: false, motivo: "erro_ao_ler_arquivo" };
  }
}
async function analyzeContent(bytes, mimeType, companies) {
  const isPdf = mimeType === "application/pdf";
  const isImage =
    typeof mimeType === "string" && mimeType.indexOf("image/") === 0;
  if (!isPdf && !isImage) {
    return {
      fonte: "conteudo_do_arquivo",
      lido: false,
      legivel: null,
      motivo: "formato_sem_leitura_automatica_de_texto_implementada",
    };
  }
  if (isImage) {
    const ocr = await extractTextViaOcrFromImage(bytes, mimeType);
    if (!ocr.ok || ocr.text.replace(/\s+/g, "").length < 20) {
      return {
        fonte: "conteudo_do_arquivo",
        lido: true,
        legivel: false,
        motivo: ocr.ok ? "imagem_sem_texto_legivel_via_ocr" : ocr.motivo,
      };
    }
    return buildContentEvFromText(ocr.text, { viaOcr: true }, companies);
  }
  const extracted = await extractPdfText(bytes);
  if (!extracted.ok) {
    return {
      fonte: "conteudo_do_arquivo",
      lido: false,
      legivel: null,
      motivo: extracted.motivo,
    };
  }
  const text = extracted.text || "";
  const meaningfulLength = text.replace(/\s+/g, "").length;
  if (meaningfulLength < 20) {
    const ocr = await extractTextViaOcrFromPdf(bytes);
    if (ocr.ok && ocr.text.replace(/\s+/g, "").length >= 20) {
      return {
        ...buildContentEvFromText(ocr.text, { viaOcr: true }, companies),
        paginasLidas: ocr.paginasLidas,
        totalPaginas: extracted.totalPaginas,
      };
    }
    return {
      fonte: "conteudo_do_arquivo",
      lido: true,
      legivel: false,
      motivo: "provavel_documento_escaneado_sem_texto_extraivel",
      paginasLidas: extracted.paginasLidas,
    };
  }
  return {
    ...buildContentEvFromText(text, {}, companies),
    paginasLidas: extracted.paginasLidas,
    totalPaginas: extracted.totalPaginas,
  };
}
/** extractTextoParaReextracao: extrai só o TEXTO real do arquivo (texto
 *  embutido do PDF via pdf.js, com OCR como fallback para PDF escaneado;
 *  OCR direto para imagem) — mesmo caminho de leitura já usado por
 *  analyzeContent acima, mas SEM reclassificar categoria/tipo/empresa.
 *  Usada só pela migração de reextração de data de emissão/versão
 *  (runReextracaoDataEmissaoVersaoUmaVez, pedido da Iasmin, 2026-09-28):
 *  ali a categoria do documento já é conhecida — é o registro já
 *  confirmado — e nunca deve ser re-derivada do conteúdo, o que poderia
 *  divergir da classificação já confirmada por um administrador. Devolve
 *  `null` quando não há texto legível (mesmos critérios de
 *  analyzeContent), nunca um texto vazio fingindo sucesso. */
async function extractTextoParaReextracao(bytes, mimeType) {
  const isPdf = mimeType === "application/pdf";
  const isImage =
    typeof mimeType === "string" && mimeType.indexOf("image/") === 0;
  if (!isPdf && !isImage) return null;
  if (isImage) {
    const ocr = await extractTextViaOcrFromImage(bytes, mimeType);
    if (!ocr.ok || ocr.text.replace(/\s+/g, "").length < 20) return null;
    return ocr.text;
  }
  const extracted = await extractPdfText(bytes);
  if (extracted.ok && extracted.text.replace(/\s+/g, "").length >= 20)
    return extracted.text;
  const ocr = await extractTextViaOcrFromPdf(bytes);
  if (ocr.ok && ocr.text.replace(/\s+/g, "").length >= 20) return ocr.text;
  return null;
}
/** REEXTRACAO_DATA_VERSAO_FLAG_KEY: chave de localStorage usada só como
 *  atalho pra não repetir a migração abaixo no MESMO navegador a cada
 *  carregamento — nunca é o que garante que ela só faz efeito uma vez
 *  (isso quem garante é ela mesma só processar documentos com
 *  emissao/versao ainda faltando: uma vez corrigidos, rodar de novo, de
 *  qualquer navegador, não encontra mais nada a fazer). */
const REEXTRACAO_DATA_VERSAO_FLAG_KEY =
  "grupoprima_reextracao_data_versao_2026_09_28";
/** runReextracaoDataEmissaoVersaoUmaVez: migração automática de UMA VEZ SÓ
 *  (pedido explícito da Iasmin, 2026-09-28: "Faça automaticamente os que
 *  já estão no portal, só dessa vez. E os novos já vao ser analisados
 *  dessa nova forma") — reprocessa documentos JÁ indexados em
 *  "documentos_confirmados" cuja data de emissão (ou, para contratos
 *  societários, o número de versão/alteração) não foi identificada na
 *  classificação original, agora que extractDataEmissao reconhece também
 *  o padrão de dateline sem rótulo explícito (extractDataEmissaoDateline).
 *  Reaproveita a MESMA extração de texto/campos já usada pela
 *  sincronização normal (extractTextoParaReextracao +
 *  extractDocumentFields/extractVersaoLabel) — nunca uma lógica paralela.
 *  Nunca toca em nenhum outro campo do registro (categoria, tipo, base,
 *  abrangência, título etc.) — só emissao/versao, e só quando estavam
 *  vazios; documentos que já têm um valor NUNCA são sobrescritos. Nunca
 *  lança, nunca bloqueia a UI — falha de um documento (arquivo
 *  indisponível, formato sem leitura automática etc.) nunca impede os
 *  demais. */
async function runReextracaoDataEmissaoVersaoUmaVez(confirmedDocs) {
  try {
    if (localStorage.getItem(REEXTRACAO_DATA_VERSAO_FLAG_KEY) === "concluido")
      return;
  } catch (e) {}
  const pendentes = (confirmedDocs || []).filter(
    (d) => !d.emissao || (d.categoria === "contratos_sociais" && !d.versao),
  );
  if (pendentes.length === 0) {
    try {
      localStorage.setItem(REEXTRACAO_DATA_VERSAO_FLAG_KEY, "concluido");
    } catch (e) {}
    return;
  }
  const db = await getDb().catch(() => null);
  if (!db) return;
  let algumCorrigido = false;
  for (const doc of pendentes) {
    try {
      const arquivo = await fetchDocumentFile(doc);
      const mimeType = arquivo.mimeType || doc.arquivo?.mimeType;
      const text = await extractTextoParaReextracao(arquivo.bytes, mimeType);
      if (!text) continue;
      const patch = {};
      if (!doc.emissao) {
        const dataEmissao = extractDataEmissao(text);
        if (dataEmissao) patch.emissao = dataEmissao;
      }
      if (doc.categoria === "contratos_sociais" && !doc.versao) {
        const versaoSugerida = extractVersaoLabel(doc.categoria, text);
        if (versaoSugerida) patch.versao = versaoSugerida;
      }
      if (Object.keys(patch).length === 0) continue;
      await db
        .collection("documentos_confirmados")
        .doc(doc.id)
        .set({ ...doc, ...patch });
      algumCorrigido = true;
    } catch (e) {
      // best-effort — segue para o próximo documento.
    }
  }
  try {
    localStorage.setItem(REEXTRACAO_DATA_VERSAO_FLAG_KEY, "concluido");
  } catch (e) {}
  if (algumCorrigido) {
    logDocumentAction("reextraiu_dados_documentos_existentes", {
      quantidade: pendentes.length,
    });
  }
}
/** ETAPA 4 — cruzamento das evidências pela hierarquia de confiança:
 *  1) informação explícita no conteúdo; 2) CNPJ/razão social no conteúdo;
 *  3) filial no conteúdo; 4) nome do arquivo; 5) estrutura de pastas.
 *  Detecta conflito (CASO 2) quando o CNPJ do nome do arquivo e o CNPJ do
 *  conteúdo apontam para empresas diferentes. */ function crossReferenceEvidence({
  filenameEv,
  folderEv,
  contentEv,
  companies,
}) {
  const evidenciaUsada = [];
  let empresa = null,
    empresaFonte = null;
  let categoria = null,
    categoriaFonte = null;
  let conflito = false,
    conflitoDetalhe = null;
  const contentLegivel = contentEv.lido && contentEv.legivel;
  const contentCnpjEmpresa = contentLegivel
    ? companyByCnpjDigits(contentEv.cnpjs, companies)
    : null;
  const filenameCnpjEmpresa = companyByCnpjDigits(filenameEv.cnpjs, companies); // empresa que o NOME do arquivo indica, seja por CNPJ explícito, seja por
  // menção de filial/matriz — usada para detectar conflito com o conteúdo
  // mesmo quando o nome não traz o CNPJ completo, só "Filial 00XX".
  const filenameEmpresaIndicada = filenameCnpjEmpresa || filenameEv.empresa;
  if (contentCnpjEmpresa) {
    empresa = contentCnpjEmpresa;
    empresaFonte = "cnpj_no_conteudo_do_documento";
    evidenciaUsada.push(
      contentEv.viaOcr
        ? "CNPJ identificado via leitura de imagem (OCR) do documento"
        : "CNPJ identificado no conteúdo do documento",
    );
    if (
      filenameEmpresaIndicada &&
      filenameEmpresaIndicada.id !== contentCnpjEmpresa.id
    ) {
      conflito = true;
      conflitoDetalhe = `O nome do arquivo indica ${filenameEmpresaIndicada.tipo === "Matriz" ? "Matriz" : "Filial " + filenameEmpresaIndicada.id}, mas o CNPJ encontrado no conteúdo do documento aponta para ${contentCnpjEmpresa.tipo === "Matriz" ? "Matriz" : "Filial " + contentCnpjEmpresa.id}.`;
    }
  } else if (filenameCnpjEmpresa) {
    empresa = filenameCnpjEmpresa;
    empresaFonte = "cnpj_no_nome_do_arquivo";
    evidenciaUsada.push("CNPJ identificado no nome do arquivo");
    if (
      contentLegivel &&
      (contentEv.cnpjs || []).length > 0 &&
      contentEv.cnpjs[0] !== filenameCnpjEmpresa.cnpj.replace(/\D/g, "")
    ) {
      conflito = true;
      conflitoDetalhe = `O CNPJ encontrado no conteúdo do documento (${contentEv.cnpjs[0]}) não corresponde a nenhuma empresa cadastrada e diverge do CNPJ do nome do arquivo — o documento pode pertencer a terceiros (ex.: condomínio, fornecedor), não a uma empresa do Grupoprima.`;
    }
  } else if (filenameEv.empresa) {
    empresa = filenameEv.empresa;
    empresaFonte = filenameEv.empresaFonte;
    evidenciaUsada.push(
      "Filial/empresa mencionada explicitamente no nome do arquivo",
    );
  } else if (folderEv.empresa) {
    // Último recurso: nenhuma evidência de CNPJ (conteúdo ou nome do
    // arquivo) nem menção de filial no nome do arquivo — usa a estrutura de
    // pastas (CNPJ ou "Filial NNNN"/"Matriz" no nome de alguma pasta do
    // caminho) só para não deixar a base vazia quando a própria organização
    // das pastas já indica a empresa. Nunca chega aqui se qualquer uma das
    // evidências acima existir.
    empresa = folderEv.empresa;
    empresaFonte = folderEv.empresaFonte;
    evidenciaUsada.push(
      `Empresa/filial identificada pela estrutura de pastas (${folderEv.caminho.join(" → ") || "raiz"}) — sinal mais fraco, usado só na ausência de CNPJ ou menção de filial no arquivo`,
    );
  } // Histórico de razão social: não resolve por si só QUAL filial/matriz é
  // (isso continua exigindo CNPJ ou menção de filial), mas evita tratar um
  // documento antigo como "de terceiros"/não relacionado só porque o nome
  // impresso não é o atual. Uso estritamente interno (pedido explícito da
  // Iasmin, 2026-09-17) — o texto de evidência registrado abaixo nunca
  // nomeia o nome histórico específico nem a cadeia de mudanças, só indica
  // de forma genérica que o vínculo foi reconhecido.
  const historicoDetectado =
    (contentLegivel && contentEv.historicoDetectado) ||
    filenameEv.historicoDetectado ||
    null;
  if (historicoDetectado) {
    if (!empresa) {
      evidenciaUsada.push(
        "Razão social anterior do Grupoprima reconhecida no documento — mesma linha societária, mas sem CNPJ/filial explícita para confirmar a empresa específica",
      );
    } else {
      evidenciaUsada.push(
        "Razão social anterior do Grupoprima reconhecida no documento — não é uma empresa diferente",
      );
    }
  }
  const razaoSocialMencionada =
    (contentLegivel && contentEv.razaoSocialMencionada) || null;
  const versaoSugerida =
    (contentLegivel && contentEv.versaoSugerida) ||
    filenameEv.versaoSugerida ||
    null; // Campos complementares (numero, orgao emissor, datas) - so vem do
  // CONTEUDO real (extraido ou via OCR) quando legivel, com o nome do
  // arquivo como segundo recurso apenas para o numero (que as vezes esta
  // no proprio nome, ex.: "5540-23.pdf") - nunca fabricados.
  const numero =
    (contentLegivel && contentEv.numero) || filenameEv.numero || null;
  const orgao = (contentLegivel && contentEv.orgao) || null;
  const dataEmissao = (contentLegivel && contentEv.dataEmissao) || null;
  const dataValidade = (contentLegivel && contentEv.dataValidade) || null;
  if (orgao)
    evidenciaUsada.push(
      contentEv.viaOcr
        ? `Órgão emissor identificado via leitura de imagem (OCR): "${orgao}"`
        : `Órgão emissor identificado no conteúdo do documento: "${orgao}"`,
    );
  if (numero)
    evidenciaUsada.push(
      `Número/identificação do documento encontrado: "${numero}"`,
    );
  if (dataEmissao)
    evidenciaUsada.push(
      `Data de emissão identificada no documento: ${dataEmissao}`,
    );
  if (dataValidade)
    evidenciaUsada.push(
      `Data de validade identificada no documento: ${dataValidade}`,
    );
  // categoria — reestruturado em 2026-09-15 a pedido da usuária: o Drive
  // agora está organizado exatamente segundo a mesma taxonomia de
  // categorias do portal (uma subpasta por categoria dentro de cada Base),
  // então a estrutura de pastas passa a ser usada como REFERÊNCIA INICIAL
  // da classificação — sem nunca dispensar a leitura do conteúdo, que
  // continua sendo feita sempre e é o que confirma/valida a categoria (ou,
  // quando diverge de verdade da pasta, é o que manda o caso para
  // conferência manual em vez de decidir sozinho por um termo incidental
  // do conteúdo, como uma menção de rotina ao próprio CNPJ da empresa).
  const contentCategoriaDivergeDaPasta =
    !!folderEv.categoria &&
    contentLegivel &&
    !!contentEv.categoria &&
    contentEv.categoria !== folderEv.categoria;
  if (folderEv.categoria && contentLegivel && contentEv.categoria === folderEv.categoria) {
    categoria = folderEv.categoria;
    categoriaFonte = "pasta_e_conteudo";
    evidenciaUsada.push(
      `Categoria confirmada tanto pela estrutura de pastas (${folderEv.caminho.join(" → ") || "raiz"}) quanto pela leitura do conteúdo do documento — maior grau de confiança.`,
    );
  } else if (folderEv.categoria && !contentCategoriaDivergeDaPasta) {
    categoria = folderEv.categoria;
    categoriaFonte = "estrutura_de_pastas";
    evidenciaUsada.push(
      contentLegivel
        ? `Categoria identificada pela pasta (${folderEv.caminho.join(" → ") || "raiz"}), já organizada segundo a mesma estrutura de categorias do portal — usada como referência inicial; a leitura do conteúdo do documento não encontrou nenhum termo que contrariasse essa categoria.`
        : `Categoria identificada pela pasta (${folderEv.caminho.join(" → ") || "raiz"}), já organizada segundo a mesma estrutura de categorias do portal — usada como referência inicial (não foi possível ler o conteúdo do documento para confirmar).`,
    );
  } else if (folderEv.categoria && contentCategoriaDivergeDaPasta) {
    // Divergência real entre pasta e conteúdo (não apenas silêncio do
    // conteúdo): aqui a análise documental é o que evita confiar cegamente
    // na pasta — o caso segue para conferência manual (ver
    // decidirClassificacao) em vez de decidir sozinho por qualquer um dos
    // dois lados.
    categoria = folderEv.categoria;
    categoriaFonte = "estrutura_de_pastas";
    evidenciaUsada.push(
      `Categoria identificada pela pasta (${folderEv.caminho.join(" → ") || "raiz"}), mas a leitura do conteúdo do documento sugeriu uma categoria diferente ("${CATEGORIES.find((c) => c.key === contentEv.categoria)?.label || contentEv.categoria}") — divergência que precisa de conferência manual antes de confirmar.`,
    );
  } else if (contentLegivel && contentEv.categoria) {
    categoria = contentEv.categoria;
    categoriaFonte = "conteudo_do_documento";
    evidenciaUsada.push(
      contentEv.viaOcr
        ? "Categoria identificada por termos via leitura de imagem (OCR) do documento"
        : "Categoria identificada por termos no conteúdo do documento",
    );
  } else if (filenameEv.categoria) {
    categoria = filenameEv.categoria;
    categoriaFonte = "nome_do_arquivo";
    evidenciaUsada.push("Categoria identificada por termos no nome do arquivo");
  } // subcategoria (só existe para "seguros" hoje — item 4 do pedido de
  // 2026-09-14): mesma hierarquia de confiança da categoria; nunca
  // presumida quando a categoria não é "seguros". Sinal fraco — não
  // bloqueia a classificação da categoria em si, só complementa.
  const subcategoria =
    categoria === "seguros"
      ? (contentLegivel && contentEv.subcategoriaSeguros) ||
        filenameEv.subcategoriaSeguros ||
        "geral"
      : null;
  const categoriaAmbigua =
    !categoria &&
    ((contentLegivel && contentEv.categoriaAmbigua) ||
      folderEv.categoriaAmbigua ||
      filenameEv.categoriaAmbigua); // Tipo específico do documento (ex.: "Cartão CNPJ", "AVCB / Segurança e
  // Qualidade") — mesma hierarquia de confiança da categoria: conteúdo lido
  // vale mais que o nome do arquivo; a pasta não indica tipo específico.
  // Exceção deliberada: IBAMA (regra explícita, "ibama vai ser sempre
  // ibama") nunca é sobreposto por um tipo diferente vindo da outra fonte —
  // nem um "Alvará"/"Documento Ambiental" pego por acaso no conteúdo
  // (menção incidental, ex.: "válido em conjunto com o alvará municipal")
  // sobre um nome de arquivo que já dizia IBAMA, nem o inverso (conteúdo
  // legível confirma IBAMA mas o nome do arquivo, por algum motivo, não).
  // Bug relatado pela Iasmin, 2026-09-21: um certificado real do IBAMA foi
  // classificado como "Alvará Matriz" na sincronização.
  // Pedido da Iasmin, 2026-10-21 (4 DFCs classificados como "Consolidação do
  // Contrato Social"): o tipo vindo do CONTEÚDO é só a primeira palavra-chave
  // achada no texto inteiro (um DFC cita "consolidação"), então um tipo
  // explícito no NOME do arquivo prevalece quando (a) é uma demonstração
  // contábil por período (DFC, DRE, Balanço...) ou (b) é da mesma categoria
  // já resolvida e o tipo do conteúdo é de outra categoria.
  const categoriaDoTipo = (lbl) => DOC_TYPE_KEYWORDS.find((k) => k.label === lbl)?.key || null;
  const nomeManda =
    !!filenameEv.tipo &&
    (TIPOS_CONTABEIS_PERIODICOS.includes(filenameEv.tipo) ||
      (contentLegivel &&
        !!contentEv.tipo &&
        contentEv.tipo !== filenameEv.tipo &&
        !!categoria &&
        categoriaDoTipo(filenameEv.tipo) === categoria &&
        categoriaDoTipo(contentEv.tipo) !== categoria));
  const tipoSugerido =
    filenameEv.tipo === "IBAMA" || contentEv.tipo === "IBAMA"
      ? "IBAMA"
      : nomeManda
        ? filenameEv.tipo
        : contentLegivel && contentEv.tipo
          ? contentEv.tipo
          : filenameEv.tipo || null; // ABRANGÊNCIA — dimensão independente da categoria (item 8/23: nunca
  // presumida pela categoria do documento). Determinada só por evidência
  // REAL no próprio documento: (1) mais de um CNPJ oficial citado no
  // conteúdo/nome → "Múltiplos estabelecimentos", documento único
  // relacionado a cada um deles (item 9 — nunca duplicado); (2) exatamente
  // um estabelecimento identificado (CNPJ ou menção de filial/matriz) →
  // "Estabelecimento específico"; (3) nenhum estabelecimento específico,
  // mas o texto diz explicitamente que vale para toda a empresa/todas as
  // unidades → "Corporativa"; (4) nenhuma das evidências acima → não
  // determinada (segue o fluxo normal de conferência por identificação
  // insuficiente, nunca uma resposta inventada).
  const todosCnpjsTexto = [
    ...(filenameEv.cnpjs || []),
    ...((contentLegivel ? contentEv.cnpjs : []) || []),
  ];
  const estabelecimentosCitados = companiesByCnpjDigits(
    todosCnpjsTexto,
    companies,
  );
  const corporativoDetectado = !!(
    (contentLegivel && contentEv.corporativoDetectado) ||
    filenameEv.corporativoDetectado
  ); // categoriaEscopo: reestruturação de 2026-09-14 — cada uma das 11
  // categorias agora pertence a um painel fixo (7 "por Base" ou 4 "de
  // abrangência empresarial", ver BASE_CATEGORIES/EMPRESA_CATEGORIES), e a
  // categoria já determinada acima decide a abrangência diretamente
  // (Contratos Sociais/Contabilidade/Seguros/Planos são SEMPRE da empresa
  // como um todo, mesmo que o documento cite o CNPJ da Matriz — é o CNPJ
  // da própria empresa, não torna o documento exclusivo de uma Base). Isso
  // substitui, só para estas 4 categorias, a regra antiga "categoria nunca
  // determina abrangência" — decisão explícita da usuária. Para as 7
  // categorias de Base, a abrangência continua determinada só por
  // evidência real (CNPJ/filial) no documento, como antes.
  const categoriaEscopo = categoria
    ? EMPRESA_CATEGORIES.some((c) => c.key === categoria)
      ? "empresa"
      : "base"
    : null;
  let abrangencia = null;
  let estabelecimentosRelacionados = [];
  if (categoriaEscopo === "empresa") {
    abrangencia = "empresa";
    evidenciaUsada.push(
      `A categoria identificada ("${(EMPRESA_CATEGORIES.find((c) => c.key === categoria) || {}).label || categoria}") é de abrangência empresarial — aplica-se à Grupoprima Logística como um todo, não a uma Base específica.`,
    );
  } else if (estabelecimentosCitados.length > 1) {
    evidenciaUsada.push(
      `Mais de um CNPJ oficial do Grupoprima citado no documento (${estabelecimentosCitados.map((c) => (c.tipo === "Matriz" ? "Matriz" : `Filial ${c.id}`)).join(", ")}) — não é possível decidir com segurança entre "Base específica" e "Empresa", necessita conferência.`,
    );
  } else if (empresa) {
    abrangencia = "estabelecimento_especifico";
    estabelecimentosRelacionados = [empresa.id];
  } else if (corporativoDetectado && categoriaEscopo !== "base") {
    abrangencia = "empresa";
    evidenciaUsada.push(
      "O documento menciona explicitamente que se aplica a toda a empresa/todas as unidades — abrangência: Empresa.",
    );
  }
  return {
    empresa,
    empresaFonte,
    categoria,
    categoriaFonte,
    categoriaConteudoDivergente: contentCategoriaDivergeDaPasta,
    subcategoria,
    categoriaAmbigua,
    tipoSugerido,
    versaoSugerida,
    historicoDetectado,
    razaoSocialMencionada,
    numero,
    orgao,
    dataEmissao,
    dataValidade,
    abrangencia,
    estabelecimentosRelacionados,
    conflito,
    conflitoDetalhe,
    evidenciaUsada,
  };
}
/** Decisão final — só cai em "conferência" nos casos excepcionais da regra
 *  (conflito, ambiguidade, ilegibilidade sem outra evidência, ou nenhuma
 *  identificação possível); categoria OU empresa ausente sozinha também
 *  vai para conferência (o documento não pode ser arquivado no perfil
 *  certo sem os dois), mas com motivo específico — nunca o fallback
 *  genérico de antes. */ function decidirClassificacao({
  filenameEv,
  folderEv,
  contentEv,
  cruzamento,
}) {
  const {
    empresa,
    categoria,
    categoriaFonte,
    categoriaConteudoDivergente,
    subcategoria,
    categoriaAmbigua,
    tipoSugerido,
    versaoSugerida,
    historicoDetectado,
    razaoSocialMencionada,
    numero,
    orgao,
    dataEmissao,
    dataValidade,
    abrangencia,
    estabelecimentosRelacionados,
    conflito,
    conflitoDetalhe,
    evidenciaUsada,
  } = cruzamento;
  const conteudoIlegivel =
    contentEv.lido === true && contentEv.legivel === false;
  const extras = {
    versaoSugerida,
    historicoDetectado,
    razaoSocialMencionada,
    numero,
    orgao,
    dataEmissao,
    dataValidade,
    subcategoriaSugerida: subcategoria,
  }; // Abrangência resolvida (Empresa/múltiplos estabelecimentos) supre a
  // ausência de um estabelecimento específico — só falta identificação
  // quando NENHUMA das duas evidências existe. Desde 2026-09-14, a
  // categoria pode determinar diretamente a abrangência "empresa" (ver
  // categoriaEscopo em crossReferenceEvidence); para as categorias de
  // Base, a abrangência continua vindo só de evidência real (CNPJ/filial).
  const localizacaoResolvida =
    !!empresa || abrangencia === "empresa" || abrangencia === "corporativa";
  if (conflito) {
    return {
      tipo: "conferencia",
      caso: "CASO 2 — Conflito de informações",
      confianca: "baixa",
      motivo: conflitoDetalhe,
      categoriaSugerida: categoria,
      empresaSugerida: empresa,
      tipoSugerido,
      abrangencia,
      estabelecimentosRelacionados,
      ...extras,
      evidenciaUsada,
    };
  }
  if (categoriaAmbigua) {
    return {
      tipo: "conferencia",
      caso: "CASO 4 — Documento ambíguo",
      confianca: "baixa",
      motivo:
        "Mais de uma categoria plausível foi identificada (pelo conteúdo, pela pasta ou pelo nome do arquivo) e não há evidência suficiente para escolher uma delas com segurança.",
      categoriaSugerida: null,
      empresaSugerida: empresa,
      tipoSugerido,
      abrangencia,
      estabelecimentosRelacionados,
      ...extras,
      evidenciaUsada,
    };
  }
  if (!localizacaoResolvida && !categoria) {
    return {
      tipo: "conferencia",
      caso: "CASO 1 — Documento sem identificação",
      confianca: "baixa",
      motivo: conteudoIlegivel
        ? "O arquivo parece ser um documento digitalizado (imagem), sem texto extraível automaticamente, e nem o nome do arquivo nem a pasta permitiram identificar sua natureza com segurança."
        : "Após analisar o nome do arquivo, a estrutura de pastas e o conteúdo do documento (quando foi possível lê-lo), não foi possível identificar título, CNPJ, razão social, estabelecimento, abrangência ou categoria com segurança.",
      categoriaSugerida: null,
      empresaSugerida: null,
      tipoSugerido,
      abrangencia: null,
      estabelecimentosRelacionados: [],
      ...extras,
      evidenciaUsada,
      sugerirOcr: conteudoIlegivel,
    };
  }
  if (!localizacaoResolvida) {
    return {
      tipo: "conferencia",
      caso: "Estabelecimento/abrangência não identificado",
      confianca: "baixa",
      motivo:
        `A categoria do documento foi identificada com segurança (${CATEGORIES.find((c) => c.key === categoria)?.label || categoria}), mas não foi possível identificar a base responsável, após analisar o nome do arquivo, a pasta e o conteúdo.` +
        (historicoDetectado
          ? " O documento menciona uma razão social anterior do Grupoprima, mas isso por si só não indica qual estabelecimento específico, é necessário CNPJ, menção de filial, ou uma menção explícita de abrangência corporativa."
          : ""),
      categoriaSugerida: categoria,
      empresaSugerida: null,
      tipoSugerido,
      abrangencia: null,
      estabelecimentosRelacionados: [],
      ...extras,
      evidenciaUsada,
      sugerirOcr: conteudoIlegivel,
    };
  }
  if (!categoria) {
    return {
      tipo: "conferencia",
      caso: "Categoria documental não identificada",
      confianca: "baixa",
      motivo: `${empresa ? `O estabelecimento foi identificado com segurança (${empresa.tipo === "Matriz" ? "Matriz" : "Filial " + empresa.id})` : `A abrangência foi identificada como ${ABRANGENCIAS.find((a) => a.key === abrangencia)?.label || abrangencia}`}, mas não foi possível identificar a categoria do documento após analisar o nome do arquivo, a pasta e o conteúdo.`,
      categoriaSugerida: null,
      empresaSugerida: empresa,
      tipoSugerido,
      abrangencia,
      estabelecimentosRelacionados,
      ...extras,
      evidenciaUsada,
      sugerirOcr: conteudoIlegivel,
    };
  } // Categoria e localização (estabelecimento OU abrangência) identificadas
  // com segurança — classifica. A ausência de campos SECUNDÁRIOS (data,
  // versão específica etc.) não rebaixa isso a "necessita de conferência"
  // — vira "não identificado" no próprio registro, conforme a distinção
  // pedida.
  // confirmadoPeloConteudo — reestruturado em 2026-09-15 junto com
  // crossReferenceEvidence: agora a estrutura de pastas (já organizada
  // pela usuária segundo a mesma taxonomia do portal) também confirma a
  // categoria sozinha, contanto que a leitura do conteúdo não tenha
  // encontrado uma categoria DIFERENTE (silêncio do conteúdo não é
  // contradição — nem todo documento repete no texto uma palavra-chave da
  // sua própria categoria, ex.: uma Declaração de Faturamento). A leitura
  // do conteúdo continua indispensável: é ela que detecta uma divergência
  // real e impede a classificação automática nesse caso.
  const categoriaConfirmada =
    categoriaFonte === "pasta_e_conteudo" ||
    categoriaFonte === "conteudo_do_documento" ||
    (categoriaFonte === "estrutura_de_pastas" && !categoriaConteudoDivergente);
  const camposNaoIdentificados = [];
  if (!dataEmissao && !dataValidade)
    camposNaoIdentificados.push("data de emissão/validade");
  if (!tipoSugerido)
    camposNaoIdentificados.push("tipo específico do documento");
  if (categoria === "contratos_sociais" && !versaoSugerida)
    camposNaoIdentificados.push("número/ordem da alteração contratual");
  if (!numero) camposNaoIdentificados.push("número/identificação do documento");
  if (!orgao) camposNaoIdentificados.push("órgão emissor"); // Regra final do fluxo: analise sempre; classificação automática é o
  // padrão; confiança ALTA é o resultado esperado (quando o conteúdo real
  // do documento - extraído ou via OCR - confirma categoria e localização,
  // OU quando a estrutura de pastas já organizada pela usuária identifica a
  // categoria sem que o conteúdo a contrarie); média e baixa são SEMPRE
  // exceção e vão para conferência manual, nunca classificadas
  // automaticamente (a ausência de campos secundários como número/órgão/
  // datas fica registrada em camposNaoIdentificados, mas por si só não
  // rebaixa a confiança quando categoria e localização já foram
  // confirmadas).
  if (categoriaFonte === "estrutura_de_pastas" && categoriaConteudoDivergente) {
    return {
      tipo: "conferencia",
      caso: "Divergência entre a pasta e o conteúdo do documento",
      confianca: "media",
      motivo:
        `O documento está organizado na pasta da categoria "${CATEGORIES.find((c) => c.key === categoria)?.label || categoria}", mas a leitura do conteúdo do documento (inclusive após tentativa de leitura via OCR, quando aplicável) sugeriu uma categoria diferente ("${CATEGORIES.find((c) => c.key === contentEv.categoria)?.label || contentEv.categoria}"). Como a pasta e o conteúdo divergem, este caso segue para conferência manual em vez de decidir automaticamente por um dos dois lados.`,
      categoriaSugerida: categoria,
      empresaSugerida: empresa,
      tipoSugerido,
      abrangencia,
      estabelecimentosRelacionados,
      ...extras,
      evidenciaUsada,
      camposNaoIdentificados,
      sugerirOcr: conteudoIlegivel,
    };
  }
  if (!categoriaConfirmada) {
    return {
      tipo: "conferencia",
      caso: "Confiança insuficiente para classificação automática",
      confianca: "media",
      motivo:
        "A categoria e a base foram identificadas apenas pelo nome do arquivo — nem a estrutura de pastas nem o conteúdo do documento (inclusive após tentativa de leitura via OCR, quando aplicável) confirmaram essa informação. Classificação automática exige confirmação pela estrutura de pastas já organizada ou pelo conteúdo real do documento — este caso segue para conferência manual.",
      categoriaSugerida: categoria,
      empresaSugerida: empresa,
      tipoSugerido,
      abrangencia,
      estabelecimentosRelacionados,
      ...extras,
      evidenciaUsada,
      camposNaoIdentificados,
      sugerirOcr: conteudoIlegivel,
    };
  }
  return {
    tipo: "classificado",
    confianca: "alta",
    categoriaSugerida: categoria,
    empresaSugerida: empresa,
    tipoSugerido,
    abrangencia,
    estabelecimentosRelacionados,
    ...extras,
    evidenciaUsada,
    camposNaoIdentificados,
    motivo:
      categoriaFonte === "pasta_e_conteudo"
        ? "Categoria confirmada tanto pela estrutura de pastas quanto pelo conteúdo real do documento, e localização (base/abrangência) identificada com segurança — classificação automática."
        : categoriaFonte === "estrutura_de_pastas"
          ? "Categoria confirmada pela estrutura de pastas (já organizada pela usuária segundo a mesma taxonomia do portal), sem contradição encontrada na leitura do conteúdo do documento, e localização (base/abrangência) identificada com segurança — classificação automática."
          : "Categoria e localização (base/abrangência) confirmadas pelo conteúdo real do documento — classificação automática.",
  };
}
/** validarAntesDeIndexar: checklist mínimo de validação pré-inserção
 *  (item 9 da regra) — aplicado a cada arquivo classificado antes de
 *  contá-lo como pronto para o índice documental definitivo. */ function validarAntesDeIndexar({
  decisao,
  contentEv,
}) {
  const checklist = [
    { item: "Arquivo acessível", ok: true },
    {
      item: "Arquivo não corrompido",
      ok: contentEv.motivo !== "erro_ao_processar_pdf",
    },
    {
      item: "Categoria documental identificada",
      ok: !!decisao.categoriaSugerida,
    },
    {
      item: "Base ou abrangência identificadas",
      ok:
        !!decisao.empresaSugerida ||
        decisao.abrangencia === "empresa" ||
        decisao.abrangencia === "corporativa",
    },
    {
      item: "Conflitos verificados",
      ok: decisao.caso !== "CASO 2 — Conflito de informações",
    },
  ];
  return { ok: checklist.every((c) => c.ok), checklist };
}
/** classificarArquivo: orquestra as 4 etapas para um arquivo. Só baixa e lê
 *  o conteúdo quando nome + pasta ainda não bastam para uma classificação seguras
 *  e inequívoca — evita baixar todo PDF bem nomeado a cada sincronização,
 *  mas nunca marca conferência sem tentar o conteúdo quando o nome não é
 *  suficiente (regra explícita da ETAPA 3). */ async function classificarArquivo(
  mcp,
  file,
  folderPath,
  companies,
) {
  const filenameEv = analyzeFilename(file.title, companies);
  const folderEv = analyzeFolderPath(folderPath, companies);
  let contentEv = {
    fonte: "conteudo_do_arquivo",
    lido: false,
    legivel: null,
    motivo: "formato_sem_leitura_automatica_de_texto_implementada",
  }; // A análise de conteúdo é SEMPRE executada (nunca pulada só porque o
  // nome do arquivo já "parece" suficiente) — é o que permite que a
  // classificação automática alcance de fato confiança ALTA, em vez de um
  // palpite baseado só no nome do arquivo.
  if (
    file.mimeType === "application/pdf" ||
    (typeof file.mimeType === "string" && file.mimeType.indexOf("image/") === 0)
  ) {
    try {
      const bytes = await fetchDriveFileBytesById(mcp, file.id);
      contentEv = await analyzeContent(bytes, file.mimeType, companies);
    } catch (e) {
      contentEv = {
        fonte: "conteudo_do_arquivo",
        lido: false,
        legivel: null,
        motivo: "erro_ao_baixar_arquivo",
      };
    }
  }
  const cruzamento = crossReferenceEvidence({
    filenameEv,
    folderEv,
    contentEv,
    companies,
  });
  const decisao = decidirClassificacao({
    filenameEv,
    folderEv,
    contentEv,
    cruzamento,
  });
  const validacao = validarAntesDeIndexar({ decisao, contentEv });
  return { filenameEv, folderEv, contentEv, cruzamento, decisao, validacao };
}
/** classificarArquivoUpload: mesma orquestração de `classificarArquivo`
 *  (nome > pasta > conteúdo > cruzamento > decisão > validação — nunca uma
 *  hierarquia de evidências diferente para um caminho diferente), mas para
 *  um arquivo enviado diretamente pela usuária na tela "Adicionar
 *  documentação", não descoberto numa sincronização do Google Drive. Nunca
 *  há `folderPath` real aqui — o arquivo não veio de uma estrutura de
 *  pastas navegada, só foi selecionado/arrastado — e os bytes vêm do
 *  próprio `File` do navegador (`file.arrayBuffer()`), nunca de uma
 *  chamada ao Drive. */ async function classificarArquivoUpload(
  file,
  companies,
) {
  const filenameEv = analyzeFilename(file.name, companies);
  const folderEv = analyzeFolderPath([], companies);
  let contentEv = {
    fonte: "conteudo_do_arquivo",
    lido: false,
    legivel: null,
    motivo: "formato_sem_leitura_automatica_de_texto_implementada",
  };
  if (
    file.type === "application/pdf" ||
    (typeof file.type === "string" && file.type.indexOf("image/") === 0)
  ) {
    try {
      const bytes = await file.arrayBuffer();
      contentEv = await analyzeContent(bytes, file.type, companies);
    } catch (e) {
      contentEv = {
        fonte: "conteudo_do_arquivo",
        lido: false,
        legivel: null,
        motivo: "erro_ao_ler_arquivo",
      };
    }
  }
  const cruzamento = crossReferenceEvidence({
    filenameEv,
    folderEv,
    contentEv,
    companies,
  });
  const decisao = decidirClassificacao({
    filenameEv,
    folderEv,
    contentEv,
    cruzamento,
  });
  const validacao = validarAntesDeIndexar({ decisao, contentEv });
  return { filenameEv, folderEv, contentEv, cruzamento, decisao, validacao };
} /** buildConfirmedDocRecord: monta o registro persistido em
 *  `documentos_confirmados` (capability "db") a partir de uma decisão real
 *  do pipeline (classificação automática na sincronização) ou de uma
 *  confirmação manual na fila de conferência — mesmo formato de item usado
 *  em `companiesRaw`, para que `useDerived` possa mesclar sem tratamento
 *  especial. `driveFileId` é usado como id do documento no `db` — assim,
 *  reprocessar o mesmo arquivo sempre atualiza o mesmo registro, nunca
 *  duplica. Nenhum campo é inventado: o que o pipeline não identificou
 *  fica `null` e listado em `camposNaoIdentificados`. */ // Mapeia rótulos de tipo já usados nos documentos estáticos cadastrados
// para a MESMA chave de família que eles já usam — assim um documento
// classificado automaticamente do mesmo tipo entra no histórico de versões
// já existente, em vez de abrir um grupo paralelo duplicado.
const TIPO_LABEL_TO_DOC_FAMILY = {
  "Cartão CNPJ": "cartao_cnpj",
  "Alvará de Localização e Funcionamento": "alvara_funcionamento",
  "Licença de Funcionamento": "alvara_funcionamento",
  "Licença Sanitária": "licenca_sanitaria",
  // "AFE" removido deste mapa em 2026-09-18 (pedido explícito da Iasmin:
  // "as AFEs não há nenhuma arquivada, ambas são importantes" — diferente do
  // Contrato Social, que tem versões). Cada AFE autoriza uma
  // atividade/categoria de produto diferente e todas continuam válidas ao
  // mesmo tempo; teria a chave FIXA "afe" aqui juntava todas numa única
  // família de "versão atual vs arquivada", exatamente o que não deve
  // acontecer — ver o caso especial em docFamilyFor, abaixo.
  "Licença Ambiental": "licenca_ambiental",
  "Autorização Ambiental": "licenca_ambiental",
  AVCB: "avcb",
  // Apólice genérica removida deste mapa em 2026-09-17 (pedido explícito da
  // Iasmin: "RCDC e RCTRC são seguros diferentes") — RCTR-C e RC-DC agora
  // têm família PRÓPRIA cada uma (abaixo), nunca a mesma "apolice_seguro"
  // compartilhada; sem isso, uma virava "versão arquivada" da outra na
  // timeline, e um pedido de "seguro" no chat só entregava a mais recente
  // das duas, descartando a outra silenciosamente.
  // "Apólice RCTR-C"/"Apólice RC-DC" removidas deste mapa em 2026-09-18
  // (pedido explícito da Iasmin: a mesma lógica de "um arquivo mais novo não
  // substitui o outro" — já aplicada à AFE — também vale pra seguros; cada
  // vigência/endosso, de qualquer ano, continua sendo prova de cobertura
  // válida, nunca "arquivada" pela renovação seguinte). Ver
  // SEM_SUBSTITUICAO_TIPOS, abaixo, e o caso especial em docFamilyFor.
  "Plano de Contingência": "plano_contingencia",
};
/** SEM_SUBSTITUICAO_TIPOS: tipos documentais em que um documento mais novo
 *  NUNCA substitui/arquiva um mais antigo do mesmo tipo — cada um continua
 *  sendo um registro oficial próprio e independente, ao contrário do
 *  Contrato Social (que tem uma linha de versões de verdade). Pedido
 *  explícito da Iasmin, 2026-09-18:
 *  - AFE: cada uma autoriza uma atividade/categoria de produto diferente
 *    ("as AFEs não há nenhuma arquivada, ambas são importantes").
 *  - Contabilidade (Balanço, DRE, Demonstração Contábil, Balancete,
 *    Faturamento): cada ano/período é um registro contábil oficial daquele
 *    ano — o DRE de 2025 não "substitui" o de 2024.
 *  - Seguros (Apólice RCTR-C, Apólice RC-DC), tanto gerais da empresa
 *    quanto de cliente específico (ex.: Nestlé): "essa lógica... também se
 *    aplica nesse caso dos arquivos de seguro" — cada vigência/endosso
 *    continua sendo prova de cobertura válida daquele período.
 *  Cada documento com um desses tipos ganha SUA PRÓPRIA família (nunca
 *  compartilhada com outro do mesmo tipo), usando um identificador estável
 *  do documento (`opts.docKey`, normalmente id/driveFileId) — mesmo
 *  mecanismo já usado antes só pra AFE, agora generalizado. */ const SEM_SUBSTITUICAO_TIPOS =
  new Set([
    "AFE",
    "Balanço",
    "DRE",
    "DFC",
    "Demonstração Contábil",
    "Balancete",
    "Faturamento",
    "Carta de Titularidade Bancária",
    "Carta Bancária",
    "Carta de Titularidade",
    "Titularidade Bancária",
    "Dados Bancários",
    "Informações Bancárias",
    "Dados do Banco",
    "Dados da Conta",
    "Comprovante de Pagamento",
    "Comprovante Bancário",
    "Apólice RCTR-C",
    "Apólice RC-DC",
    "Apólice RC-V",
  ]);
function slugifyDocFamily(label) {
  return normalize(label)
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}
/** docFamilyFor: chave estável de agrupamento por tipo documental. Tipos
 *  reais (identificados com segurança) já são específicos o bastante para
 *  não colidir entre categorias diferentes (ex.: só "seguranca" tem AVCB).
 *  Só o rótulo genérico "não identificado" leva o prefixo da categoria,
 *  para não misturar documentos de categorias diferentes cujo tipo
 *  específico não pôde ser determinado num único grupo.
 *  CASO ESPECIAL — societária: Contrato Social, Alterações Contratuais,
 *  Consolidações, Distratos e Requerimentos de Empresário são etapas da
 *  MESMA história societária da empresa (pedido explícito), então
 *  compartilham uma única família/linha do tempo — cada item mantém seu
 *  próprio `tipo` específico (ex.: "15ª Alteração Contratual"), só o
 *  AGRUPAMENTO e o título do grupo ("Contrato Social") são únicos.
 *  CASO ESPECIAL — seguros de cliente específico (pedido explícito da
 *  Iasmin, 2026-09-17): um seguro/endosso vinculado a um cliente (ex.:
 *  "Endosso Nestlé") NUNCA compartilha família com os seguros gerais da
 *  empresa nem com a de outro cliente — cada cliente tem sua própria linha
 *  de versões, isolada (`opts.clienteNome`, quando reconhecido via
 *  SEGUROS_CLIENTES_ESPECIFICOS_CONHECIDOS). Sem cliente reconhecido
 *  (subcategoria marcada manualmente, sem bater com a lista conhecida),
 *  cai num grupo neutro só pra não se misturar com os gerais — nunca junta
 *  com "apolice_rctrc"/"apolice_rcdc". */ function docFamilyFor(
  categoria,
  tipoFinal,
  opts = {},
) {
  if (categoria === "contratos_sociais") return "societaria_contrato_social";
  const semSubstituicao = SEM_SUBSTITUICAO_TIPOS.has(tipoFinal);
  const chaveDoc = opts.docKey ? slugifyDocFamily(String(opts.docKey)) : null;
  if (categoria === "seguros" && opts.subcategoria === "clientes_especificos") {
    const cliente = opts.clienteNome
      ? slugifyDocFamily(opts.clienteNome)
      : "nao_identificado";
    const base = `seguro_cliente_${cliente}__${slugifyDocFamily(tipoFinal)}`;
    // RCTR-C/RC-DC de cliente específico também estão em
    // SEM_SUBSTITUICAO_TIPOS: sem o docKey aqui, o endosso deste ano
    // continuaria "arquivando" o do ano passado DENTRO da família do
    // cliente — exatamente o bug que essa mudança corrige.
    return semSubstituicao ? `${base}__${chaveDoc || "sem_identificador"}` : base;
  }
  if (tipoFinal === "Tipo específico não identificado")
    return `${categoria || "sem_categoria"}__tipo_nao_identificado`;
  // Ver SEM_SUBSTITUICAO_TIPOS, acima: cada documento desses tipos é a sua
  // PRÓPRIA família (nunca compartilhada com outro do mesmo tipo), usando
  // um identificador estável do documento (id/driveFileId) quando
  // disponível; sem isso, cai no nome do arquivo/título como último
  // recurso — nunca funde dois documentos diferentes na mesma linha de
  // "atual vs arquivada".
  if (semSubstituicao) {
    return `${slugifyDocFamily(tipoFinal)}__${chaveDoc || "sem_identificador"}`;
  }
  return TIPO_LABEL_TO_DOC_FAMILY[tipoFinal] || slugifyDocFamily(tipoFinal);
}
function familyLabelFor(categoria, tipoFinal, opts = {}) {
  if (categoria === "contratos_sociais") return "Contrato Social";
  if (
    categoria === "seguros" &&
    opts.subcategoria === "clientes_especificos" &&
    opts.clienteNome
  )
    return `${tipoFinal} ${opts.clienteNome}`;
  return tipoFinal;
}
function buildConfirmedDocRecord({
  id,
  driveFileId,
  assetId,
  nomeOriginal,
  mimeType,
  tamanho,
  categoria,
  subcategoria = null,
  tipoSugerido,
  versaoSugerida,
  companyId,
  abrangencia,
  estabelecimentosRelacionados,
  armazenamento,
  origem,
  confianca,
  camposNaoIdentificados,
  conteudoHash,
  numero = null,
  orgao = null,
  emissao = null,
  validade = null,
  titulo = null,
  descricao = null,
  driveModifiedTime = null,
}) {
  const formato =
    mimeType === "application/pdf"
      ? "PDF"
      : (mimeType || "").split("/").pop()?.toUpperCase() || "Arquivo";
  const tipoFinal = tipoSugerido || "Tipo específico não identificado"; // Cliente específico do seguro (ex.: "Nestlé"), só quando reconhecido pela
  // lista conhecida (SEGUROS_CLIENTES_ESPECIFICOS_CONHECIDOS) — usado pra
  // isolar a família/timeline desse documento das apólices gerais da
  // empresa (2026-09-17, pedido explícito da Iasmin).
  const clienteEspecificoNome =
    categoria === "seguros" && subcategoria === "clientes_especificos"
      ? detectSeguroClienteEspecificoNome(
          `${titulo || ""} ${descricao || ""} ${tipoFinal}`,
        )
      : null; // docFamily agrupa versões do MESMO tipo documental (ex.: todas as
  // "Alteração Contratual", independente do número de cada uma) — nunca
  // null, senão cada documento confirmado viraria seu próprio grupo isolado
  // em vez de entrar no histórico de versões do tipo a que pertence.
  const docFamily = docFamilyFor(categoria, tipoFinal, {
    subcategoria,
    clienteNome: clienteEspecificoNome,
    // docKey: usado pelos tipos de SEM_SUBSTITUICAO_TIPOS (cada documento é
    // sua própria família) — mesma lógica do id final do registro, pra
    // ficar estável entre reprocessamentos do mesmo arquivo.
    docKey: id || driveFileId || nomeOriginal || null,
  }); // abrangência/estabelecimentos relacionados: quando não vierem explícitos
  // (ex.: chamadores antigos que só conheciam "companyId"), deriva de
  // companyId — nunca fica indefinido, para useDerived sempre saber onde
  // exibir o documento sem duplicar o arquivo (item 9 da arquitetura).
  const abrangenciaFinal =
    abrangencia || (companyId ? "estabelecimento_especifico" : null);
  const estabelecimentosFinal =
    estabelecimentosRelacionados && estabelecimentosRelacionados.length > 0
      ? estabelecimentosRelacionados
      : companyId
        ? [companyId]
        : [];
  return {
    // id explícito (ex.: para uploads sem driveFileId) tem prioridade;
    // senão, `db-${driveFileId}` como antes — mantém idempotência ao
    // reprocessar o mesmo arquivo do Drive (nunca duplica).
    id: id || `db-${driveFileId}`,
    companyId: companyId || null,
    abrangencia: abrangenciaFinal,
    estabelecimentosRelacionados: estabelecimentosFinal,
    categoria,
    // subcategoria: hoje só usada por "seguros" (item 4 do pedido de
    // 2026-09-14) — "geral" por padrão quando a categoria é seguros e
    // nenhuma subcategoria foi sugerida/escolhida; null para as outras
    // categorias (nunca inventa subcategoria onde não existe o conceito).
    subcategoria: categoria === "seguros" ? subcategoria || "geral" : null,
    tipo: tipoFinal,
    titulo:
      titulo ||
      generateDocumentTitle({
        categoria,
        tipo: tipoFinal,
        companyId: companyId || null,
        abrangencia: abrangenciaFinal,
        versao: versaoSugerida,
        nomeArquivo: nomeOriginal || null,
      }),
    numero: numero || null,
    orgao: orgao || null,
    emissao: emissao || null,
    validade: validade || null,
    // descricao: campo livre, só preenchido quando um Administrador edita
    // manualmente (item 1 do pedido de 2026-09-14) — nunca gerado
    // automaticamente pela classificação (isso continua sendo
    // formatDocDescricao, a partir de numero/orgao/emissao/formato).
    descricao: descricao || null,
    status: computeDocStatus(validade || null), // Nunca fabrica "1/1" quando a ordem/versão real não foi identificada —
    // fica null (exibido como "não identificado"), nunca um número inventado.
    versao: versaoSugerida || null,
    formato,
    tamanho: tamanho || null,
    flag: null,
    docFamily,
    familyLabel: familyLabelFor(categoria, tipoFinal, {
      subcategoria,
      clienteNome: clienteEspecificoNome,
    }),
    arquivo: {
      nomeOriginal,
      mimeType,
      tamanho: tamanho || null,
      driveFileId: driveFileId || null,
      assetId: assetId || null,
    }, // driveModifiedTime: `modifiedTime` real (RFC3339) do arquivo no Drive
    // no momento em que este registro foi indexado — é comparando este
    // valor com o `modifiedTime` mais recente do mesmo `driveFileId` que a
    // sincronização decide se o arquivo foi alterado (nunca por presunção
    // de tempo). Fica `null` para registros antigos ou que não vieram do
    // Drive (upload manual / conferência sem essa informação).
    driveModifiedTime: driveModifiedTime || null,
    // armazenamento: camada separada da classificação (item 28) — nunca
    // finge que um arquivo está salvo em algum repositório real quando não
    // está. "drive" = já localizado na pasta oficial do Google Drive
    // (driveFileId real); "asset" = enviado via "Adicionar documentação" e
    // salvo de forma definitiva na capability "assets" (funciona para
    // qualquer pessoa, em qualquer sessão); "pendente" = enviado nesta
    // sessão via "Adicionar documentação" mas sem armazenamento definitivo
    // (sem permissão de edição no artifact, formato não aceito, ou falha).
    armazenamento:
      armazenamento || (driveFileId ? "drive" : assetId ? "asset" : "pendente"),
    origem, // "sincronizacao_automatica" | "conferencia_manual" | "upload_manual"
    confianca,
    camposNaoIdentificados: camposNaoIdentificados || [], // conteudoHash: SHA-256 real do conteúdo do arquivo (ver sha256Hex) —
    // usado só para detectar reenvio do MESMO arquivo antes de indexar
    // (item 22: nunca duplica um documento já indexado). null quando a
    // origem não calculou hash (ex.: registros antigos).
    conteudoHash: conteudoHash || null,
    confirmadoEm: new Date().toISOString(),
  };
}
/** sha256Hex: hash real do conteúdo do arquivo (Web Crypto — sempre
 *  disponível em contexto seguro), usado exclusivamente para detectar
 *  reenvio do MESMO arquivo antes de indexar (item 22). Nunca usado como
 *  identificador de conteúdo textual nem para decidir categoria/empresa —
 *  só para comparar "este binário já foi indexado antes?". */ async function sha256Hex(
  bytes,
) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes),
  );
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
/** findDuplicateByHash: procura, entre os documentos já indexados de TODAS
 *  as empresas, um registro com o mesmo `conteudoHash` — mesmo arquivo
 *  binário, não apenas mesmo nome. Usado pela tela "Adicionar
 *  documentação" para nunca reindexar o mesmo arquivo duas vezes. */ function findDuplicateByHash(
  companies,
  hash,
) {
  if (!hash) return null;
  for (const c of companies) {
    const found = (c.documentos || []).find((d) => d.conteudoHash === hash);
    if (found) return { doc: found, company: c };
  }
  return null;
}
/** fetchDriveFileBytesById: mesmo caminho real já validado em
 *  fetchDocumentFile (download_file_content → base64 → bytes), só que a
 *  partir do id bruto do Drive (durante a sincronização ainda não existe
 *  um registro `doc` no índice do portal). */ async function fetchDriveFileBytesById(
  mcp,
  fileId,
) {
  const result = await mcp.callTool("Google Drive", "download_file_content", {
    fileId,
  });
  const payload = result && result.payload;
  const b64 = payload && payload.content;
  if (!b64) throw new Error("Google Drive não retornou o conteúdo do arquivo.");
  return base64ToBytes(b64);
}
/** createProxyMcpAdapter: adapta o backend próprio (Cloud Run) para a MESMA
 *  interface que classificarArquivo/fetchDriveFileBytesById já esperam de
 *  `mcp` (callTool(servidor,ferramenta,params) → {payload:{content}}) —
 *  assim a pipeline de classificação (nome > pasta > conteúdo > cruzamento
 *  > decisão > validação) roda SEM NENHUMA alteração, usando o backend
 *  universal em vez do conector "mcp" do claude.ai (que só existe para
 *  quem está dentro do claude.ai e conectou sua própria conta do Google).
 *  Só implementa a ferramenta realmente usada por essa pipeline
 *  (download_file_content) — qualquer outra chamada é um erro claro,
 *  nunca um resultado inventado. */ function createProxyMcpAdapter() {
  return {
    callTool: async (servidor, ferramenta, params) => {
      if (ferramenta !== "download_file_content")
        throw new Error(
          `proxyMcpAdapter: ferramenta não suportada (${ferramenta})`,
        );
      const resp = await fetch(
        `${DRIVE_PROXY_URL}/api/documents/${encodeURIComponent(params.fileId)}/file?t=${Date.now()}`,
        {
          headers: DRIVE_PROXY_KEY ? { "X-Portal-Key": DRIVE_PROXY_KEY } : {},
          cache: "no-store",
        },
      );
      if (!resp.ok)
        throw new Error(
          `proxyMcpAdapter: falha ao baixar arquivo (${resp.status})`,
        );
      const bytes = new Uint8Array(await resp.arrayBuffer());
      let binary = "";
      for (let i = 0; i < bytes.length; i++)
        binary += String.fromCharCode(bytes[i]);
      return { payload: { content: btoa(binary) } };
    },
  };
}
