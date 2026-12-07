/* js/analise-documental/servico-e-relatorios.js — Análise documental de clientes: serviço, PDF e planilha financeira. */
/* =========================================================================
   ANÁLISE DOCUMENTAL (nome exibido na tela; renomeada de "Análise de
   Cláusulas" em 2026-09-22 e depois de "Análise Documental de Clientes"
   para "Análise Documental" em 2026-09-29, ambas pedido explícito da
   Iasmin — só o nome mudou, nenhum comportamento) — nova aba (pedido da Iasmin,
   2026-09-22): recebe documentos de clientes (contratos, anexos comerciais,
   manuais de fornecedor, planilhas de tarifa) e devolve um resumo
   estruturado dos pontos que a Grupoprima precisa conferir antes de
   aceitar/assinar/operar de acordo com aquela documentação — obrigações,
   riscos, prazos, valores, seguros, exigências documentais.

   FASE 1 (concluída 2026-09-22): frontend completo + Firestore + extração
   de texto REAL no navegador + geração de PDF REAL.

   FASE 2 (concluída 2026-09-22 — backend precisa ser reimplantado pela
   pessoa com acesso ao Cloud Run; ver LEIA-ME-DEPLOY entregue junto):
   processarAnaliseClausulas agora chama de fato o endpoint
   POST /api/client-analysis (callClientAnalysisBackend, abaixo), que roda
   no mesmo Cloud Run que já serve o resto do portal e chama a API da
   Anthropic de verdade — a chave nunca é exposta no navegador/GitHub
   Pages, só existe no ambiente do Cloud Run. Mesma linha de proteção que
   motivou a desativação total do Gemini em 2026-09-17 ("não quero uma IA
   decidindo livremente quais documentos utilizar"): a IA real só lê e
   resume o que foi enviado, nunca decide sozinha o que entregar, com
   disciplina anti-alucinação embutida no prompt do backend. A função
   mockClientAnalysis abaixo NÃO é mais chamada pelo pipeline real — fica
   só como referência do formato de dados e para os testes automatizados
   (mesmo formato que o endpoint real devolve).

   Reaproveita, sem alterar nenhuma linha: tryPersistUploadedFile (upload
   real pro Drive), extractTextForResumoSolicitacao (extração de texto —
   mesmas bibliotecas já usadas na classificação automática: pdf.js,
   Tesseract OCR em português, mammoth, SheetJS), viewHomologAnexo /
   downloadHomologAnexo (visualização/download — os documentos do cliente
   usam exatamente o mesmo formato de anexo já usado em Homologação),
   logDocumentAction (auditoria), motivoParaTexto (mensagens de falha de
   extração) e o padrão de coleção Firestore em tempo real já usado em
   HomologacaoView/AuditLogView (getDb().collection(x).onSnapshot/doc.set).
   ========================================================================= */
const CLIENT_ANALYSIS_STATUS_META = {
  processando: { label: "Processando", className: "status-andamento" },
  concluido: { label: "Concluído", className: "status-ok" },
  necessita_conferencia: {
    label: "Necessita de conferência",
    className: "status-conferencia",
  },
  erro: { label: "Erro no processamento", className: "status-vencido" },
};
/** MODO_ANALISE_CLAUSULAS_META: os dois modos de análise disponíveis na
 *  criação (NovaAnaliseClausulasModal) — "padrao" (resumo executivo, o
 *  comportamento de sempre) e "checklist" (exaustivo, só recomendado para
 *  documentos de compliance/requisitos — classifica cada exigência
 *  encontrada como Obrigatório/Condicional/Recomendado em vez de resumir).
 *  Adicionado como uma OPÇÃO dentro do mesmo modal já existente — a Iasmin
 *  pediu explicitamente para não criar outra aba (2026-09-29). */
const MODO_ANALISE_CLAUSULAS_META = {
  padrao: {
    label: "Resumo executivo",
    descricao: "Resumo curto e direto — ideal para contratos, anexos comerciais e manuais em geral.",
  },
  checklist: {
    label: "Checklist de compliance",
    descricao:
      "Lista completa de exigências, organizada pelos tópicos do próprio documento e classificada como Obrigatório/Condicional/Recomendado — use para documentos de compliance/requisitos (ex.: requisitos de segurança de um cliente).",
  },
};
const MODO_ANALISE_CLAUSULAS_CLASSIFICACAO_TAG_CLASS = {
  Obrigatório: "client-analysis-point-tag-critico",
  Condicional: "client-analysis-point-tag-atencao",
  Recomendado: "client-analysis-point-tag-recomendado",
};
const CLIENT_ANALYSIS_MAX_ANEXOS = 10;
const CLIENT_ANALYSIS_MAX_ANEXOS_BYTES = 200 * 1024 * 1024; // 200 MB no total — contratos/anexos comerciais, não precisa do teto de 10GB da Homologação
const CLIENT_ANALYSIS_ACCEPTED_EXT = ["pdf", "doc", "docx", "xls", "xlsx"];
let clientAnalysisSeq = 0;
function generateClientAnalysisId() {
  clientAnalysisSeq += 1;
  return `analise-clausulas-${Date.now().toString(36)}-${clientAnalysisSeq}`;
}
/** mockClientAnalysis: NÃO é mais chamado pelo pipeline real desde
 *  2026-09-22 (processarAnaliseClausulas agora chama
 *  callClientAnalysisBackend, que fala com o endpoint real
 *  /api/client-analysis). Mantido só como referência do formato de dados
 *  esperado (campo `mock: true`, nunca gerado pelo endpoint real) e para
 *  os testes automatizados continuarem cobrindo esse formato. Nunca finge
 *  ter lido o conteúdo real dos documentos (por isso relaciona só os
 *  nomes recebidos, nunca um conteúdo específico inventado). */
function mockClientAnalysis({ cliente, documentos }) {
  const nomes = (documentos || []).map((d) => d.nome).join(", ") || "nenhum documento";
  const qtd = (documentos || []).length;
  return {
    mock: true,
    geradoEm: new Date().toISOString(),
    resumoExecutivo: `Resultado de exemplo (mock) para "${cliente}", com base em ${qtd} documento(s) enviado(s): ${nomes}. Este conteúdo ainda não foi gerado por uma IA real — aguardando o endpoint do backend (Fase 2). Use apenas como referência do FORMATO da análise final.`,
    principaisPontos: [
      "Ponto de exemplo — será substituído pelo conteúdo real assim que o endpoint de IA (Fase 2) estiver ativo.",
    ],
    pontosDeAtencao: [
      {
        titulo: "Exemplo de ponto de atenção",
        classificacao: "Atenção",
        confianca: 0.5,
        referencia: "Cláusula/página de exemplo",
        descricao:
          "Descrição de exemplo de um ponto de atenção identificado no documento — conteúdo real só existe depois da Fase 2.",
      },
    ],
    obrigacoesGrupoprima: ["Exemplo de obrigação da Grupoprima perante o cliente."],
    obrigacoesCliente: ["Exemplo de obrigação do cliente perante a Grupoprima."],
    condicoesComerciais: ["Exemplo de condição comercial identificada."],
    prazosEVigencias: ["Exemplo de prazo/vigência identificado."],
    segurosEGerenciamentoRisco: [
      "Exemplo de exigência de seguro/gerenciamento de risco identificada.",
    ],
    documentacoesExigidas: ["Exemplo de documentação exigida pelo cliente."],
    recomendacoesDeConferencia: [
      "Revisar manualmente antes de aceitar — este resultado é apenas um exemplo (mock).",
    ],
  };
}
/** callClientAnalysisBackend: chama de fato o endpoint real (Fase 2 —
 *  Cloud Run → API da Anthropic), reaproveitando o mesmo backend/chave já
 *  usados no resto do portal (DRIVE_PROXY_URL/DRIVE_PROXY_KEY, igual a
 *  createRestDb/fetchDocumentFile). Envia só o TEXTO já extraído no
 *  navegador (nunca o binário do documento) — o backend nunca vê o
 *  arquivo original. Nunca inventa um resultado: se o backend responder
 *  com falha, ou devolver algo sem `resultado`, lança erro — quem chama
 *  decide o status "erro" a partir disso, nunca finge sucesso. */
async function callClientAnalysisBackend({ id, cliente, documentos, modo }) {
  const resp = await fetch(`${DRIVE_PROXY_URL}/api/client-analysis`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(DRIVE_PROXY_KEY ? { "X-Portal-Key": DRIVE_PROXY_KEY } : {}),
    },
    body: JSON.stringify({
      id,
      clienteNome: cliente,
      documentos: documentos.map((d) => ({ nome: d.nome, textoExtraido: d.textoExtraido })),
      modo: modo === "checklist" ? "checklist" : "padrao",
    }),
  });
  if (!resp.ok) {
    let detalhe = "";
    try {
      const corpo = await resp.json();
      detalhe = corpo && corpo.erro ? corpo.erro : "";
    } catch (e) {
      // resposta sem JSON (ex.: erro de infraestrutura antes do handler) — segue sem detalhe extra.
    }
    throw new Error(detalhe || `O backend de análise respondeu com erro (${resp.status}).`);
  }
  const corpo = await resp.json();
  if (!corpo || !corpo.resultado) {
    throw new Error("O backend de análise não devolveu um resultado válido.");
  }
  return corpo.resultado;
}
/** processarAnaliseClausulas: pipeline real — extrai o texto de CADA
 *  documento enviado (mesmo motor já usado em "Envio de documentações em
 *  lote", extractTextForResumoSolicitacao) a partir do File ainda em
 *  memória nesta sessão (`_localFile`, preenchido pelo
 *  ClientAnalysisFilePicker), monta a lista de textos extraídos (só em
 *  memória — nunca gravada no Firestore, que continua guardando apenas
 *  metadados por documento) e chama o endpoint real (Fase 2,
 *  callClientAnalysisBackend). Nunca finge ter lido um documento cujo
 *  texto não pôde ser extraído nem finge ter concluído uma análise que o
 *  backend não devolveu de verdade: cada item guarda
 *  `extraido`/`motivoFalhaExtracao`, e o status final reflete isso —
 *  "erro" quando NENHUM documento pôde ser lido OU quando a chamada ao
 *  backend falhou, "necessita_conferencia" quando pelo menos um documento
 *  falhou a extração (mas a análise ainda foi gerada com o restante),
 *  "concluido" só quando todos os documentos foram lidos e a análise foi
 *  gerada com sucesso. */
async function processarAnaliseClausulas(item, { onDone }) {
  const documentosAtualizados = [];
  const documentosParaAnalise = [];
  for (const docMeta of item.documentos || []) {
    const base = {
      id: docMeta.id,
      nome: docMeta.nome,
      tamanho: docMeta.tamanho,
      tipo: docMeta.tipo,
      driveFileId: docMeta.driveFileId,
      assetId: docMeta.assetId,
      _localFile: docMeta._localFile,
      _localUrl: docMeta._localUrl,
    };
    const file = docMeta._localFile;
    if (!file) {
      documentosAtualizados.push({
        ...base,
        extraido: false,
        motivoFalhaExtracao: "erro_ao_ler_arquivo",
      });
      continue;
    }
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const extraido = await extractTextForResumoSolicitacao(bytes, file.type, file.name);
      if (extraido.ok) {
        documentosAtualizados.push({ ...base, extraido: true, textoExtraidoChars: extraido.text.length });
        documentosParaAnalise.push({ nome: docMeta.nome, textoExtraido: extraido.text });
      } else {
        documentosAtualizados.push({ ...base, extraido: false, motivoFalhaExtracao: extraido.motivo });
      }
    } catch (e) {
      documentosAtualizados.push({
        ...base,
        extraido: false,
        motivoFalhaExtracao: "erro_ao_ler_arquivo",
      });
    }
  }
  const algumExtraido = documentosAtualizados.some((d) => d.extraido);
  const todosExtraidos = documentosAtualizados.every((d) => d.extraido);
  if (!algumExtraido) {
    onDone({
      ...item,
      documentos: documentosAtualizados,
      status: "erro",
      erro:
        "Não foi possível extrair o conteúdo de nenhum dos documentos enviados — confira os formatos (PDF, DOC, DOCX, XLS ou XLSX) e tente novamente.",
      dataConclusao: new Date().toISOString(),
    });
    return;
  }
  let resultado;
  try {
    resultado = await callClientAnalysisBackend({
      id: item.id,
      cliente: item.cliente,
      documentos: documentosParaAnalise,
      modo: item.modo,
    });
  } catch (e) {
    onDone({
      ...item,
      documentos: documentosAtualizados,
      status: "erro",
      erro: `Não foi possível concluir a análise por IA agora: ${e.message || "erro desconhecido"}. Tente novamente em alguns instantes.`,
      dataConclusao: new Date().toISOString(),
    });
    return;
  }
  onDone({
    ...item,
    documentos: documentosAtualizados,
    resultado,
    status: todosExtraidos ? "concluido" : "necessita_conferencia",
    dataConclusao: new Date().toISOString(),
  });
}
/** gerarPdfAnaliseClausulas: monta um PDF novo do zero via pdf-lib —
 *  primeira vez que o código usa a biblioteca para CRIAR um PDF (até aqui,
 *  mergePdfDocuments só MESCLA PDFs existentes). Usa o PAPEL TIMBRADO
 *  OFICIAL (`GRUPOPRIMA_PAPEL_TIMBRADO`, arquivo enviado pela Iasmin em
 *  2026-09-22 — pendência conhecida desde a Fase 1) como FUNDO de cada
 *  página, em vez de redesenhar o cabeçalho/rodapé à mão com formas
 *  geométricas: a imagem oficial já traz o logo, as faixas e a marca
 *  d'água exatamente como aprovado, então só o TEXTO (título/cliente/data
 *  no cabeçalho; aviso legal/paginação no rodapé) é desenhado por cima,
 *  posicionado pra nunca colidir com o que já está na imagem — nem com o
 *  logo (canto superior esquerdo), nem com a faixa escura do rodapé (onde
 *  já está "www.grupoprimalog.com.br"). Corpo nas mesmas seções da tela de
 *  resultado, rodapé com paginação real ("Página X de Y") e o aviso de que
 *  o conteúdo não substitui revisão humana. */
async function gerarPdfAnaliseClausulas(analise) {
  if (!(window.PDFLib && window.PDFLib.PDFDocument)) {
    throw new DocumentFileError(
      "A geração de PDF não está disponível neste ambiente (biblioteca de PDF não carregada).",
    );
  }
  const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
  const doc = await PDFDocument.create();
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  // sanitizeForPdf: as fontes padrão do PDF (Helvetica/WinAnsi) só conseguem
  // codificar um subconjunto de caracteres (basicamente Latin-1) — qualquer
  // coisa fora disso (ex.: "≥", "≤", emojis, símbolos matemáticos raros)
  // faz `drawText`/`widthOfTextAtSize` LANÇAR UMA EXCEÇÃO e travar a
  // geração do PDF inteiro, não só aquela linha. Como o conteúdo de
  // resumoExecutivo/pontosDeAtencao/etc. vem da IA (texto livre, nunca sob
  // nosso controle total), não dá pra confiar numa lista fixa de caracteres
  // "seguros" — por isso cada caractere é testado de verdade contra a
  // própria fonte (a prova definitiva de que ele é codificável) e só o que
  // realmente falha vira "?", nunca trava nada. Alguns símbolos comuns
  // ganham uma troca melhor que "?" antes desse teste.
  //
  // IMPORTANTE: nem todo caractere problemático LANÇA exceção — alguns
  // (confirmado por teste real de renderização: "²"/"³"/"¹", os dígitos
  // sobrescritos de "m²", "km³" etc.) passam pelo teste de largura sem
  // erro, mas saem em BRANCO na página (nenhuma exceção, nenhum aviso, só
  // o texto sumindo silenciosamente — pior que travar, porque ninguém
  // percebe). Por isso eles entram aqui expandidos pro dígito normal
  // ("m²" -> "m2"), nunca dependendo só do teste automático.
  const SANITIZE_MAP = {
    "≥": ">=",
    "≤": "<=",
    "≠": "!=",
    "→": "->",
    "←": "<-",
    "²": "2",
    "³": "3",
    "¹": "1",
  };
  const sanitizeCharCache = new Map();
  function sanitizeForPdf(text) {
    const s = text == null ? "" : String(text);
    let out = "";
    for (const ch of s) {
      const candidate = SANITIZE_MAP[ch] !== undefined ? SANITIZE_MAP[ch] : ch;
      let safe = sanitizeCharCache.get(candidate);
      if (safe === undefined) {
        try {
          fontRegular.widthOfTextAtSize(candidate, 10);
          safe = candidate;
        } catch (e) {
          safe = "?";
        }
        sanitizeCharCache.set(candidate, safe);
      }
      out += safe;
    }
    return out;
  }
  let papelTimbradoImg = null;
  try {
    papelTimbradoImg = await doc.embedPng(base64ToBytes(GRUPOPRIMA_PAPEL_TIMBRADO.split(",")[1]));
  } catch (e) {
    papelTimbradoImg = null; // segue sem o papel timbrado se a imagem não puder ser embutida — nunca trava a geração do PDF
  }
  const PAGE_W = 595.28,
    PAGE_H = 841.89; // A4
  const MARGIN = 44;
  const CONTENT_W = PAGE_W - MARGIN * 2;
  // Medidas calibradas a partir do arquivo oficial (logo e faixas do papel
  // timbrado, convertidas de pixel pra ponto — a imagem tem a MESMA
  // proporção do A4): o logo ocupa até ~236pt a partir da esquerda e desce
  // até ~97pt a partir do topo; a faixa escura do rodapé começa a ~53,5pt
  // do fim da página. HEADER_H/FOOTER_H reservam espaço extra pra nunca
  // encostar em nenhum dos dois.
  const HEADER_TEXT_X = 255;
  const HEADER_H = 112;
  const FOOTER_H = 100;
  const FOOTER_SAFE_TOP_Y = 92; // topo da zona clara acima da faixa escura do rodapé
  const AZUL_MARCA = rgb(0.129, 0.322, 0.451); // #21 52 73, extraído do próprio papel timbrado
  // MAX_USABLE_H: altura máxima de conteúdo que CABE numa página totalmente
  // em branco (do topo útil, logo abaixo do cabeçalho, até o começo do
  // rodapé) — é o mesmo cálculo que `ensureSpace` já usa implicitamente
  // (newPage() começa em y = PAGE_H - HEADER_H; ensureSpace quebra página
  // quando y - h < MARGIN + FOOTER_H). Serve só como limite de segurança
  // pras caixas de destaque abaixo: se um bloco de conteúdo for tão grande
  // que nem numa página vazia ele caberia inteiro, a caixa é abandonada e o
  // conteúdo cai pro desenho simples (parágrafo/lista linha a linha), que
  // já pagina sozinho e por isso NUNCA sobrepõe nada — pedido explícito da
  // Iasmin (2026-09-29): "não fiquem com nada sobrepondo os textos e
  // impedindo a leitura em qualquer instância".
  const MAX_USABLE_H = PAGE_H - HEADER_H - FOOTER_H - MARGIN;
  // Tons de destaque — reaproveitam EXATAMENTE as cores já usadas na tela
  // (.client-analysis-point-tag-informativo/-atencao/-critico, linha
  // ~18792) pra "Pontos de atenção", e criam só 2 tons novos: `destaque`
  // (azul da própria marca, pra "Principais pontos") e `obrigatorio` (um
  // dourado/bronze deliberadamente diferente do amarelo de "Atenção", pra
  // nunca confundir "isto é uma obrigatoriedade do documento" com "isto é
  // um risco/atenção") — usado em "Obrigações da Grupoprima" e
  // "Documentações exigidas", que são as obrigatoriedades apontadas no
  // documento que a Iasmin pediu pra sempre vir destacadas.
  const TONES = {
    destaque: { bg: rgb(0.925, 0.941, 0.953), bar: AZUL_MARCA, text: AZUL_MARCA },
    obrigatorio: { bg: rgb(0.976, 0.945, 0.898), bar: rgb(0.6, 0.42, 0.05), text: rgb(0.5, 0.35, 0.02) },
    critico: { bg: rgb(0.976, 0.925, 0.925), bar: rgb(0.631, 0.2, 0.2), text: rgb(0.631, 0.2, 0.2) },
    atencao: { bg: rgb(1, 0.976, 0.878), bar: rgb(0.478, 0.329, 0), text: rgb(0.478, 0.329, 0) },
    informativo: { bg: rgb(0.929, 0.961, 0.976), bar: rgb(0.114, 0.353, 0.478), text: rgb(0.114, 0.353, 0.478) },
    // "recomendado" — só usado no modo checklist (ver abaixo), reaproveita
    // exatamente o mesmo tom verde já usado na tela
    // (.client-analysis-point-tag-recomendado) pro item "Recomendado".
    recomendado: { bg: rgb(0.929, 0.965, 0.945), bar: rgb(0.122, 0.478, 0.267), text: rgb(0.122, 0.478, 0.267) },
    neutro: { bg: rgb(0.94, 0.94, 0.94), bar: rgb(0.4, 0.4, 0.4), text: rgb(0.3, 0.3, 0.3) },
  };
  function toneForClassificacao(classificacao) {
    const n = String(classificacao || "").toLowerCase();
    if (n.includes("crít") || n.includes("crit")) return TONES.critico;
    if (n.includes("atenç") || n.includes("atenc")) return TONES.atencao;
    if (n.includes("informativ")) return TONES.informativo;
    return TONES.neutro;
  }
  // Modo "checklist" (compliance/requisitos) — Obrigatório vira vermelho
  // (mesmo tom de "Crítico"), Condicional vira laranja (mesmo tom de
  // "Atenção") e Recomendado vira verde — a mesma tríade de cores já usada
  // na tela (clientAnalysisPointTagClass/MODO_ANALISE_CLAUSULAS_CLASSIFICACAO_TAG_CLASS).
  function toneForChecklistClassificacao(classificacao) {
    const n = String(classificacao || "").toLowerCase();
    if (n.includes("obrigat")) return TONES.critico;
    if (n.includes("recomend")) return TONES.recomendado;
    return TONES.atencao; // "Condicional" e qualquer valor inesperado — nunca aparenta ser obrigatório sem certeza
  }
  const pages = [];
  let pg = null;
  let y = 0;
  function drawBackground(p) {
    if (papelTimbradoImg) {
      p.drawImage(papelTimbradoImg, { x: 0, y: 0, width: PAGE_W, height: PAGE_H });
    }
  }
  function drawHeaderText(p) {
    const tituloHeader =
      analise.resultado?.modo === "checklist" ? "Checklist de Compliance — Análise de Cliente" : "Análise Documental de Cliente";
    p.drawText(tituloHeader, {
      x: HEADER_TEXT_X,
      y: PAGE_H - 72,
      size: 14,
      font: fontBold,
      color: AZUL_MARCA,
    });
    p.drawText(sanitizeForPdf(`Cliente: ${analise.cliente || "—"}`), {
      x: HEADER_TEXT_X,
      y: PAGE_H - 87,
      size: 10,
      font: fontRegular,
      color: rgb(0.22, 0.22, 0.22),
    });
    p.drawText(
      sanitizeForPdf(`Gerado em ${new Date().toLocaleString("pt-BR")} · solicitado por ${analise.usuario?.nome || "—"}`),
      { x: HEADER_TEXT_X, y: PAGE_H - 100, size: 9, font: fontRegular, color: rgb(0.35, 0.35, 0.35) },
    );
  }
  function newPage() {
    pg = doc.addPage([PAGE_W, PAGE_H]);
    pages.push(pg);
    y = PAGE_H - HEADER_H;
    drawBackground(pg);
    drawHeaderText(pg); // repetido em toda página — cada folha já é o papel timbrado oficial completo
  }
  function wrapText(text, font, size, maxWidth) {
    const words = sanitizeForPdf(text || "").split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = "";
    for (const w of words) {
      const test = cur ? cur + " " + w : w;
      if (font.widthOfTextAtSize(test, size) > maxWidth && cur) {
        lines.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [""];
  }
  function ensureSpace(h) {
    if (y - h < MARGIN + FOOTER_H) newPage();
  }
  // PDF COMPACTO (pedido da Iasmin, 2026-12-03: "enviar no mínimo de folhas
  // possível, mantendo apenas as informações mais importantes"): tipografia
  // mais densa (9pt, entrelinha 11,5), títulos menores, caixas com pouco
  // respiro, listas limitadas aos itens mais relevantes e seções de menor
  // prioridade fora do PDF — o resultado completo continua na tela do portal.
  const FS = 9;
  const LEAD = 11.5;
  function drawSectionTitle(title) {
    ensureSpace(24 + 36); // título nunca fica sozinho no fim da página
    y -= 3;
    pg.drawText(sanitizeForPdf(title), { x: MARGIN, y, size: 10.5, font: fontBold, color: rgb(0, 0.216, 0.325) });
    y -= 13;
  }
  function drawParagraph(text, { bold = false, size = FS, color = null } = {}) {
    const lines = wrapText(text, bold ? fontBold : fontRegular, size, CONTENT_W);
    for (const line of lines) {
      ensureSpace(size + 3);
      pg.drawText(line, {
        x: MARGIN,
        y,
        size,
        font: bold ? fontBold : fontRegular,
        color: color || rgb(0.15, 0.15, 0.15),
      });
      y -= size + 2.5;
    }
    y -= 3;
  }
  /** limita uma lista aos `max` primeiros itens e avisa quantos ficaram só no portal */
  function limitarLista(items, max, maxChars) {
    let list = Array.isArray(items) ? items.filter((x) => x && String(x).trim()) : [];
    if (maxChars) list = list.map((x) => resumirTexto(x, maxChars));
    if (!max || list.length <= max) return list;
    return list.slice(0, max);
  }
  /** encurta um texto no fim de uma frase (nunca no meio), até ~`max` caracteres */
  function resumirTexto(text, max) {
    const t = String(text || "").replace(/\s+/g, " ").trim();
    if (t.length <= max) return t;
    // fim de frase = ponto/!/? seguido de espaço e início de nova frase (nunca o ponto de "250.000,00")
    const frases = t.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ0-9\[(])/);
    let out = "";
    for (const f of frases) {
      if (out && (out + " " + f).length > max) break;
      out = out ? out + " " + f : f;
    }
    return out;
  }
  function drawBulletList(items, emptyText, max, maxChars) {
    const list = limitarLista(items, max, maxChars);
    const final = list.length ? list : [emptyText || "Nenhum item identificado."];
    final.forEach((it) => {
      const lines = wrapText(`•  ${it}`, fontRegular, FS, CONTENT_W - 10);
      lines.forEach((line, i) => {
        ensureSpace(LEAD);
        pg.drawText(line, {
          x: MARGIN + (i === 0 ? 0 : 10),
          y,
          size: FS,
          font: fontRegular,
          color: rgb(0.15, 0.15, 0.15),
        });
        y -= LEAD;
      });
    });
    y -= 3;
  }
  // ---- Caixas de destaque (highlight boxes) --------------------------------
  // Pedido explícito da Iasmin (2026-09-29): pontos mais importantes e
  // obrigatoriedades apontadas no documento devem SEMPRE ser destacados no
  // PDF, com otimização de leitura e SEM QUALQUER sobreposição de texto, em
  // qualquer instância/tamanho de conteúdo.
  //
  // Estratégia de 2 passadas ("medir, depois desenhar"): `flattenBoxContent`
  // primeiro transforma os blocos de conteúdo (parágrafo ou lista com
  // marcadores) numa lista plana de linhas já quebradas, cada uma já com o
  // avanço vertical (`advance`) que ela vai consumir — a MESMA lógica de
  // quebra usada em `wrapText`, então a altura medida bate exatamente com o
  // que será desenhado (nunca uma estimativa aproximada que poderia ficar
  // curta e cortar texto). `drawHighlightBox` soma essa altura, chama
  // `ensureSpace` ANTES de desenhar qualquer coisa (garantindo que a caixa
  // inteira sempre cai numa única página, nunca é cortada no meio por uma
  // quebra de página) e só então desenha o retângulo de fundo, a barra
  // colorida à esquerda e o texto por cima. Se o conteúdo for grande demais
  // pra caber mesmo numa página em branco (MAX_USABLE_H), a caixa é
  // abandonada e cai pro desenho simples já existente — que pagina linha a
  // linha e por isso nunca sobrepõe nada.
  function flattenBoxContent(blocks, innerWidth) {
    const lines = [];
    (blocks || []).forEach((b) => {
      if (b.kind === "paragraph") {
        const size = b.size || FS;
        const font = b.bold ? fontBold : fontRegular;
        const wrapped = wrapText(b.text, font, size, innerWidth);
        wrapped.forEach((line, i) => {
          lines.push({ text: line, indent: 0, size, font, color: b.color || rgb(0.15, 0.15, 0.15), advance: size + 2.5 });
        });
        if (wrapped.length) lines[lines.length - 1].advance += 2;
      } else if (b.kind === "bullets") {
        const base = limitarLista(b.items, b.max, b.maxChars);
        const items = base.length ? base : [b.emptyText || "Nenhum item identificado."];
        items.forEach((it) => {
          const wrapped = wrapText(`•  ${it}`, fontRegular, FS, innerWidth - 10);
          wrapped.forEach((line, i) => {
            lines.push({ text: line, indent: i === 0 ? 0 : 10, size: FS, font: fontRegular, color: b.color || rgb(0.15, 0.15, 0.15), advance: LEAD });
          });
        });
        if (lines.length) lines[lines.length - 1].advance += 2;
      }
    });
    const height = lines.reduce((s, l) => s + l.advance, 0);
    return { lines, height };
  }
  function drawHighlightBox(title, blocks, tone) {
    const PAD_X = 8,
      PAD_Y = 5,
      BAR_W = 3,
      TITLE_H = title ? 13 : 0,
      GAP_AFTER = 6;
    const textX = MARGIN + BAR_W + PAD_X;
    const innerWidth = CONTENT_W - BAR_W - PAD_X * 2;
    const { lines, height: bodyHeight } = flattenBoxContent(blocks, innerWidth);
    const boxHeight = PAD_Y * 2 + TITLE_H + bodyHeight;
    if (boxHeight > MAX_USABLE_H) {
      // Rede de segurança: conteúdo grande demais até pra uma página em
      // branco — nunca força a caixa (poderia obrigar um corte no meio e
      // sobrepor cabeçalho/rodapé). Cai pro desenho linha a linha, que já
      // pagina sozinho.
      if (title) drawSectionTitle(title);
      (blocks || []).forEach((b) => {
        if (b.kind === "paragraph") drawParagraph(b.text, { bold: b.bold, size: b.size });
        else drawBulletList(b.items, b.emptyText, b.max, b.maxChars);
      });
      return;
    }
    // Caixa que não cabe no resto da página: em vez de pular a página inteira
    // (deixando um vazio grande), divide ENTRE linhas — cada trecho vira uma
    // caixa completa na sua página (nunca texto cortado/sobreposto). Trecho
    // com menos de 2 linhas não é desenhado: vai para a página seguinte.
    let restantes = lines.slice();
    let primeiro = true;
    while (restantes.length) {
      const disponivel = y - (MARGIN + FOOTER_H) - GAP_AFTER;
      const cabeTudo = PAD_Y * 2 + (primeiro ? TITLE_H : 0) + restantes.reduce((t, l) => t + l.advance, 0) <= disponivel;
      let trecho = [];
      const alturaRestante = PAD_Y * 2 + (primeiro ? TITLE_H : 0) + restantes.reduce((t, l) => t + l.advance, 0);
      if (cabeTudo) {
        trecho = restantes;
      } else if (alturaRestante <= 90) {
        newPage(); // caixa pequena: inteira na página seguinte, nunca partida
        continue;
      } else {
        let h = PAD_Y * 2 + (primeiro ? TITLE_H : 0);
        for (const ln of restantes) {
          if (h + ln.advance > disponivel) break;
          h += ln.advance;
          trecho.push(ln);
        }
        if (trecho.length < 2 || (primeiro && trecho.length < 2)) {
          newPage();
          continue;
        }
      }
      const altura = PAD_Y * 2 + (primeiro ? TITLE_H : 0) + trecho.reduce((t, l) => t + l.advance, 0);
      const boxTop = y;
      const boxBottom = y - altura;
      pg.drawRectangle({ x: MARGIN, y: boxBottom, width: CONTENT_W, height: altura, color: tone.bg });
      pg.drawRectangle({ x: MARGIN, y: boxBottom, width: BAR_W, height: altura, color: tone.bar });
      let ly = boxTop - PAD_Y - 6;
      if (title && primeiro) {
        pg.drawText(sanitizeForPdf(title), { x: textX, y: ly, size: 9.5, font: fontBold, color: tone.text });
        ly -= TITLE_H;
      }
      trecho.forEach((ln) => {
        pg.drawText(sanitizeForPdf(ln.text), { x: textX + ln.indent, y: ly, size: ln.size, font: ln.font, color: ln.color });
        ly -= ln.advance;
      });
      y = boxBottom - GAP_AFTER;
      restantes = restantes.slice(trecho.length);
      primeiro = false;
      if (restantes.length) newPage();
    }
  }
  newPage();
  const r = analise.resultado || {};
  if (r.modo === "checklist") {
    // ---- Modo checklist (compliance/requisitos) ----------------------------
    // Pedido da Iasmin (2026-09-29): reorganizar pelos próprios tópicos do
    // documento e destacar cada exigência — mas, ao contrário do modo padrão
    // (poucas caixas grandes, conteúdo já resumido), aqui o conteúdo é
    // EXAUSTIVO por natureza (uma seção pode ter dezenas de itens), então
    // cada item usa um tratamento mais leve — uma tag colorida (sem caixa de
    // fundo, sem medição de bloco inteiro) seguida do texto — pra nunca
    // pesar demais a página nem gerar um número exagerado de páginas.
    function drawChecklistItem(item) {
      const tone = toneForChecklistClassificacao(item.classificacao);
      const tagLinha = `${String(item.classificacao || "—").toUpperCase()}${
        item.referencia ? "  ·  ref.: " + item.referencia : ""
      }`;
      ensureSpace(36);
      pg.drawRectangle({ x: MARGIN, y: y - 6.5, width: 6, height: 6, color: tone.bar });
      pg.drawText(sanitizeForPdf(tagLinha), {
        x: MARGIN + 11,
        y: y - 6,
        size: 8,
        font: fontBold,
        color: tone.text,
      });
      y -= 18;
      drawParagraph(item.descricao || "—");
    }
    // Versão compacta: itens "Recomendado" (os de menor prioridade) ficam
    // só no portal — o PDF traz o que é Obrigatório e Condicional.
    const ehRecomendado = (it) => String(it.classificacao || "").toLowerCase().includes("recomend");
    let recomendadosOmitidos = 0;
    drawSectionTitle("Objetivo do documento");
    drawParagraph(r.objetivoResumo || "—");
    if (r.identificacaoDocumento && String(r.identificacaoDocumento).trim()) {
      drawSectionTitle("Identificação do documento");
      drawParagraph(r.identificacaoDocumento);
    }
    if (!(r.secoes && r.secoes.length)) {
      drawSectionTitle("Exigências identificadas");
      drawParagraph("Nenhuma seção de exigências identificada.");
    } else {
      r.secoes.forEach((secao) => {
        drawSectionTitle(secao.titulo || "Seção sem título");
        if (secao.contexto && String(secao.contexto).trim()) {
          drawParagraph(resumirTexto(secao.contexto, 220), { size: 8.5, color: rgb(0.4, 0.4, 0.4) });
        }
        const itensSecao = (secao.itens || []).filter((it) => {
          if (ehRecomendado(it)) {
            recomendadosOmitidos += 1;
            return false;
          }
          return true;
        });
        if (!itensSecao.length) {
          drawParagraph((secao.itens || []).length ? "Somente itens recomendados nesta seção (ver análise completa no portal)." : "Nenhum item identificado nesta seção.");
        } else {
          itensSecao.forEach((item) => drawChecklistItem(item));
        }
      });
    }
  } else {
    // ---- Modo padrão (resumo executivo) -------------------------------------
    // Versão COMPACTA: só o que mais importa para decidir/operar — resumo,
    // principais pontos, pontos críticos e de atenção, obrigações da
    // Grupoprima, condições comerciais, prazos, seguros e documentações
    // exigidas. Ficam só no portal: pontos meramente informativos,
    // obrigações do cliente e recomendações além das 3 primeiras.
    drawSectionTitle("Resumo executivo");
    drawParagraph(resumirTexto(r.resumoExecutivo || "—", 480));

    drawSectionTitle("Principais pontos");
    drawHighlightBox(
      null,
      [{ kind: "bullets", items: r.principaisPontos, emptyText: "Nenhum ponto principal identificado.", max: 4, maxChars: 150 }],
      TONES.destaque,
    );

    // Pontos de atenção: Crítico primeiro, depois Atenção; "Informativo" só no portal.
    const ordemClass = (c) => (String(c || "").toLowerCase().includes("cr") ? 0 : String(c || "").toLowerCase().includes("aten") ? 1 : 2);
    const todosPontos = r.pontosDeAtencao || [];
    const pontosPdf = todosPontos.filter((pt) => ordemClass(pt.classificacao) < 2).sort((a, b) => ordemClass(a.classificacao) - ordemClass(b.classificacao));
    const informativosOmitidos = todosPontos.length - pontosPdf.length;
    drawSectionTitle("Pontos de atenção");
    if (!todosPontos.length) {
      drawParagraph("Nenhum ponto de atenção identificado.");
    } else {
      // referência curta ("Cláusula 6ª", não o parêntese/lista que vem depois)
      const refCurta = (ref) => String(ref || "").split(/[;(,]/)[0].trim().slice(0, 40);
      pontosPdf.forEach((pt) => {
        const tone = toneForClassificacao(pt.classificacao);
        const baixaConf = typeof pt.confianca === "number" && pt.confianca <= 0.5;
        const ref = refCurta(pt.referencia);
        const critico = ordemClass(pt.classificacao) === 0;
        const titulo = `[${pt.classificacao || "—"}] ${pt.titulo || ""}${ref ? " (" + ref + ")" : ""}${baixaConf ? " - conferir" : ""}`;
        // Crítico: título + descrição curta; Atenção: uma frase só (título + 1ª frase)
        const blocos = critico
          ? [
              { kind: "paragraph", text: titulo, bold: true, color: tone.text },
              { kind: "paragraph", text: resumirTexto(pt.descricao || "—", 170) },
            ]
          : [{ kind: "paragraph", text: `${titulo}: ${resumirTexto(pt.descricao || "", 120)}` }];
        drawHighlightBox(null, blocos, tone);
      });
    }

    // Obrigatoriedades apontadas no documento — sempre destacadas (tom dourado).
    drawSectionTitle("Obrigações da Grupoprima (obrigatoriedade conforme o documento)");
    drawHighlightBox(
      null,
      [{ kind: "bullets", items: r.obrigacoesGrupoprima, emptyText: "Nenhuma obrigação da Grupoprima identificada.", max: 5, maxChars: 150 }],
      TONES.obrigatorio,
    );

    drawSectionTitle("Condições comerciais");
    drawBulletList(r.condicoesComerciais, "Nenhuma condição comercial identificada.", 4, 150);
    drawSectionTitle("Prazos e vigências");
    drawBulletList(r.prazosEVigencias, "Nenhum prazo/vigência identificado.", 4, 150);
    drawSectionTitle("Seguros e gerenciamento de risco");
    drawBulletList(r.segurosEGerenciamentoRisco, "Nenhum item de seguro/gerenciamento de risco identificado.", 3, 150);

    drawSectionTitle("Documentações exigidas (obrigatoriedade conforme o documento)");
    drawHighlightBox(
      null,
      [{ kind: "bullets", items: r.documentacoesExigidas, emptyText: "Nenhuma documentação exigida identificada.", max: 6, maxChars: 120 }],
      TONES.obrigatorio,
    );

    if ((r.recomendacoesDeConferencia || []).length) {
      drawSectionTitle("Pontos a conferir");
      drawBulletList(r.recomendacoesDeConferencia, "", 2, 130);
    }
  }
  const avisoObrigatorio =
    "Documento gerado a partir de uma análise automatizada; não substitui a revisão jurídica/comercial humana antes de qualquer aceite, assinatura ou início de operação. Versão resumida: a análise completa está no Portal Documental.";
  // Rodapé desenhado na zona CLARA acima da faixa escura do papel timbrado
  // (que já tem "www.grupoprimalog.com.br" impresso) — nunca dentro dela,
  // senão o texto cinza ficaria ilegível sobre o fundo escuro e brigaria
  // com o que já está na imagem. FOOTER_SAFE_TOP_Y é o topo dessa zona
  // clara; as linhas descem a partir dali, sempre acima de onde a faixa
  // escura começa.
  const paginaLabelWidth = fontRegular.widthOfTextAtSize(`Página ${pages.length} de ${pages.length}`, 8);
  pages.forEach((p, i) => {
    const avisoLinhas = wrapText(avisoObrigatorio, fontRegular, 7.5, CONTENT_W - paginaLabelWidth - 12);
    let fy = FOOTER_SAFE_TOP_Y;
    avisoLinhas.forEach((line) => {
      p.drawText(line, { x: MARGIN, y: fy, size: 7.5, font: fontRegular, color: rgb(0.4, 0.4, 0.4) });
      fy -= 10;
    });
    const paginaLabel = `Página ${i + 1} de ${pages.length}`;
    p.drawText(paginaLabel, {
      x: PAGE_W - MARGIN - fontRegular.widthOfTextAtSize(paginaLabel, 8),
      y: FOOTER_SAFE_TOP_Y,
      size: 8,
      font: fontRegular,
      color: rgb(0.35, 0.35, 0.35),
    });
  });
  const bytes = await doc.save();
  return new Blob([bytes], { type: "application/pdf" });
}
/** montarLinhasFinanceirasAnaliseClausulas: compila, a partir de uma lista
 *  de análises de documentos de cliente, os dados comerciais/financeiros
 *  relevantes pro financeiro da empresa (pedido explícito da Iasmin,
 *  2026-10-02: "adicione uma função a mais na Análise de documentação
 *  destinada a compilar dados relevantes a ser direcionado para o
 *  financeiro"). Reaproveita os campos que a IA já extrai em CADA análise
 *  (condicoesComerciais, prazosEVigencias, e os pontosDeAtencao
 *  classificados como "Crítico" — com frequência o que carrega risco
 *  financeiro de verdade: multa, reajuste, cobrança) em vez de fazer uma
 *  chamada nova à IA só pra essa planilha — ZERO custo adicional de API
 *  (relevante dado o cuidado da Iasmin com custo de infraestrutura), e os
 *  mesmos dados que a pessoa já vê na tela de resultado da análise, só
 *  organizados em linha/coluna. Itens sem `resultado` (ainda
 *  "processando", ou terminados com "erro") são ignorados — nunca viram
 *  uma linha vazia/quebrada na planilha. Função pura — só monta os dados;
 *  quem decide o resto (gerar o arquivo, disparar o download) é
 *  exportarPlanilhaFinanceiraAnaliseClausulas, logo abaixo. */
function montarLinhasFinanceirasAnaliseClausulas(items) {
  return (items || [])
    .filter((it) => it && it.resultado)
    .map((it) => {
      const r = it.resultado;
      const pontosCriticos = (r.pontosDeAtencao || [])
        .filter((p) => p.classificacao === "Crítico")
        .map((p) => `${p.titulo}: ${p.descricao}`);
      return {
        Cliente: it.cliente || "",
        "Documento(s)": (it.documentos || []).map((d) => d.nome).filter(Boolean).join("; "),
        "Data da análise": it.dataConclusao ? isoDateToBR(it.dataConclusao.slice(0, 10)) : "",
        "Solicitado por": it.usuario?.nome || "",
        "Condições comerciais": (r.condicoesComerciais || []).join(" | ") || "Nenhuma identificada",
        "Prazos e vigências": (r.prazosEVigencias || []).join(" | ") || "Nenhum identificado",
        "Pontos críticos (financeiro/risco)": pontosCriticos.join(" | ") || "Nenhum",
        Status: CLIENT_ANALYSIS_STATUS_META[it.status]?.label || it.status || "",
      };
    });
}
/** exportarPlanilhaFinanceiraAnaliseClausulas: gera e baixa um .xlsx com
 *  as linhas de montarLinhasFinanceirasAnaliseClausulas — reaproveita a
 *  MESMA biblioteca (SheetJS/window.XLSX) que o portal já carrega pra LER
 *  planilhas enviadas pelo usuário (ver downloadDocument), agora pra
 *  ESCREVER uma nova. Download direto no navegador (nunca sobe pro
 *  Drive): é um compilado ad-hoc pro financeiro, não um documento do
 *  histórico de uma análise específica (esse já existe — "Gerar PDF" em
 *  ClientAnalysisDetailView). */
function exportarPlanilhaFinanceiraAnaliseClausulas(items) {
  const linhas = montarLinhasFinanceirasAnaliseClausulas(items);
  if (linhas.length === 0) return { ok: false, motivo: "sem_dados" };
  if (!(window.XLSX && window.XLSX.utils && window.XLSX.writeFile)) {
    return { ok: false, motivo: "biblioteca_indisponivel" };
  }
  const planilha = window.XLSX.utils.json_to_sheet(linhas);
  planilha["!cols"] = [
    { wch: 24 },
    { wch: 30 },
    { wch: 14 },
    { wch: 20 },
    { wch: 50 },
    { wch: 50 },
    { wch: 50 },
    { wch: 22 },
  ];
  const livro = window.XLSX.utils.book_new();
  window.XLSX.utils.book_append_sheet(livro, planilha, "Dados Financeiros");
  const nomeArquivo = `Dados Financeiros - Analise Documental - ${new Date().toISOString().slice(0, 10)}.xlsx`;
  window.XLSX.writeFile(livro, nomeArquivo);
  return { ok: true, total: linhas.length };
}
