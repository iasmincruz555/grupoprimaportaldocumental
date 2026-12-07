/* js/documentos/visualizador.js — Visualizador do arquivo original (PDF/imagem/Office) em modal. */
/* =========================================================================
   VISUALIZADOR — abre o arquivo ORIGINAL (PDF/imagem) dentro do próprio
   portal, em um modal com o visualizador nativo do navegador (via URL de
   blob dos bytes reais recebidos do Google Drive). Nunca abre a pasta do
   Drive: a usuária vê o documento, não navega por uma pasta.
   ========================================================================= */ /** PdfCanvasViewer: renderiza o PDF real (bytes originais, sem conversão)
 *  página a página em <canvas>, via pdf.js. Existe porque um <iframe
 *  src="blob:...">, que dependeria do plugin nativo de PDF do navegador,
 *  fica em branco dentro do sandbox/CSP em que o Artifact publicado é
 *  exibido — pdf.js decodifica os bytes e desenha no canvas, sem depender
 *  de nenhum visualizador nativo. */ function PdfCanvasViewer({ bytes }) {
  const canvasRef = useRef(null);
  const textLayerRef = useRef(null);
  const wrapRef = useRef(null);
  const [pdfDoc, setPdfDoc] = useState(null);
  const [pageNum, setPageNum] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    setPdfDoc(null);
    setPageNum(1);
    setNumPages(0);
    if (!window.pdfjsLib) {
      setStatus("error");
      return;
    }
    const task = window.pdfjsLib.getDocument({ data: new Uint8Array(bytes) });
    task.promise.then(
      (pdf) => {
        if (cancelled) return;
        setPdfDoc(pdf);
        setNumPages(pdf.numPages);
        setStatus("ready");
      },
      () => {
        if (!cancelled) setStatus("error");
      },
    );
    return () => {
      cancelled = true;
    };
  }, [bytes]);
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;
    let textLayerTask = null;
    pdfDoc
      .getPage(pageNum)
      .then((page) => {
        if (cancelled) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        // containerWidth precisa vir do WRAP externo (.viewer-pdf-wrap,
        // largura real da área de visualização), nunca de
        // canvas.parentElement (.viewer-pdf-page) — esse div só existe pra
        // ancorar a camada de texto por cima do canvas (ver comentário
        // abaixo) e encolhe pro tamanho ATUAL do próprio canvas (flex +
        // align-items:center), o que criava um loop: o canvas nasce pequeno
        // (300px, tamanho padrão do HTML) → containerWidth lido do pai
        // encolhido fica pequeno → o canvas recalculado continua pequeno
        // para sempre. Bug real relatado pela Iasmin em 2026-09-25
        // ("as documentações estão minúsculas") logo depois da camada de
        // texto ser adicionada — corrigido lendo a largura do wrap, que
        // sempre ocupa 100% da área de visualização de verdade.
        const containerWidth = (wrapRef.current && wrapRef.current.clientWidth) || 800;
        const baseViewport = page.getViewport({ scale: 1 });
        const scale = Math.min(
          2.2,
          Math.max(0.4, (containerWidth - 32) / baseViewport.width),
        );
        const viewport = page.getViewport({ scale });
        // Nitidez no celular (2026-10-09, relato da Iasmin: "a qualidade é
        // péssima"): telas de celular têm 2–3 pixels físicos por pixel CSS
        // e antes o canvas era desenhado com 1 pixel por pixel CSS — o
        // navegador esticava a imagem e ela ficava borrada. Agora o canvas
        // é desenhado na resolução real da tela (devicePixelRatio, com teto
        // de 3x e de ~12 milhões de pixels por página para não estourar a
        // memória do celular) e só EXIBIDO no tamanho CSS de sempre — o
        // layout e a camada de texto (viewport CSS) continuam idênticos.
        let dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
        const maxPixels = 12000000;
        if (viewport.width * viewport.height * dpr * dpr > maxPixels) {
          dpr = Math.max(1, Math.sqrt(maxPixels / (viewport.width * viewport.height)));
        }
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = Math.floor(viewport.width) + "px";
        canvas.style.height = "auto";
        const ctx = canvas.getContext("2d");
        page
          .render({
            canvasContext: ctx,
            viewport,
            transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null,
          })
          .promise.catch(() => {});
        // Camada de texto selecionável por cima do canvas (pedido da
        // Iasmin, 2026-09-25: "possível copiar conteúdo de dentro dos
        // PDFs"). O canvas acima é só pixels desenhados — pdf.js nunca
        // deixaria copiar texto dali. `renderTextLayer` cria um <span>
        // invisível (cor transparente) posicionado exatamente sobre cada
        // palavra real do PDF, usando o texto de verdade embutido no
        // arquivo — mesma técnica do visualizador oficial do pdf.js, nunca
        // OCR (isso já existia só como apoio à classificação automática,
        // nunca visível aqui). Some sozinho, sem quebrar nada, se esta
        // versão da lib não expuser `renderTextLayer` (build antiga/CDN
        // fora do ar) — a pré-visualização continua funcionando, só sem
        // seleção de texto, exatamente como era antes desta mudança.
        const textLayerDiv = textLayerRef.current;
        if (
          textLayerDiv &&
          typeof window.pdfjsLib.renderTextLayer === "function"
        ) {
          textLayerDiv.innerHTML = "";
          page
            .getTextContent()
            .then((textContent) => {
              if (cancelled || textLayerRef.current !== textLayerDiv) return;
              textLayerTask = window.pdfjsLib.renderTextLayer({
                textContent,
                container: textLayerDiv,
                viewport,
                textDivs: [],
              });
              textLayerTask.promise.catch(() => {});
            })
            .catch(() => {}); // sem texto extraível (ex.: PDF só-imagem/escaneado) — canvas continua igual, só não fica selecionável
        }
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
      if (textLayerTask) textLayerTask.cancel();
    };
  }, [pdfDoc, pageNum]);
  if (status === "error") {
    return /*#__PURE__*/ React.createElement(
      "div",
      { className: "viewer-pdf-fallback" },
      'Não foi possível renderizar a pré-visualização deste PDF. Utilize "Baixar" para acessar o arquivo original.',
    );
  }
  if (status === "loading") {
    return /*#__PURE__*/ React.createElement(
      "div",
      { className: "viewer-pdf-fallback" },
      "Carregando documento…",
    );
  }
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "viewer-pdf-wrap", ref: wrapRef },
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "viewer-pdf-page" },
      /*#__PURE__*/ React.createElement("canvas", {
        ref: canvasRef,
        className: "viewer-pdf-canvas",
      }),
      /*#__PURE__*/ React.createElement("div", {
        ref: textLayerRef,
        className: "viewer-pdf-textlayer",
      }),
    ),
    numPages > 1 &&
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "viewer-pdf-pager" },
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "icon-btn-dark",
            disabled: pageNum <= 1,
            onClick: () => setPageNum((p) => Math.max(1, p - 1)),
            "aria-label": "Página anterior",
          },
          /*#__PURE__*/ React.createElement(ChevronLeft, { size: 16 }),
        ),
        /*#__PURE__*/ React.createElement(
          "span",
          null,
          "Página ",
          pageNum,
          " de ",
          numPages,
        ),
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "icon-btn-dark",
            disabled: pageNum >= numPages,
            onClick: () => setPageNum((p) => Math.min(numPages, p + 1)),
            "aria-label": "Próxima página",
          },
          /*#__PURE__*/ React.createElement(ChevronRight, { size: 16 }),
        ),
      ),
  );
}
/** OfficeSheetPreview: tabela de leitura para Excel/CSV convertidos por
 *  buildOfficePreview — nunca edita nada, é só leitura, com abas quando a
 *  planilha tem mais de uma aba real. */ function OfficeSheetPreview({ sheets }) {
  const [activeIdx, setActiveIdx] = useState(0);
  const sheet = sheets[activeIdx] || sheets[0] || { rows: [], truncated: false };
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "office-sheet-preview" },
    sheets.length > 1 &&
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "office-sheet-tabs" },
        sheets.map((s, i) =>
          /*#__PURE__*/ React.createElement(
            "button",
            {
              key: s.nome + i,
              type: "button",
              className: "office-sheet-tab" + (i === activeIdx ? " active" : ""),
              onClick: () => setActiveIdx(i),
            },
            s.nome,
          ),
        ),
      ),
    sheet.truncated &&
      /*#__PURE__*/ React.createElement(
        "p",
        { className: "office-preview-note" },
        `Planilha grande — mostrando só uma parte (até ${OFFICE_PREVIEW_MAX_ROWS} linhas / ${OFFICE_PREVIEW_MAX_COLS} colunas). Baixe o arquivo para ver tudo.`,
      ),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "office-sheet-table-wrap" },
      /*#__PURE__*/ React.createElement(
        "table",
        { className: "office-sheet-table" },
        /*#__PURE__*/ React.createElement(
          "tbody",
          null,
          sheet.rows.map((row, ri) =>
            /*#__PURE__*/ React.createElement(
              "tr",
              { key: ri },
              row.map((cell, ci) =>
                /*#__PURE__*/ React.createElement("td", { key: ci }, String(cell ?? "")),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}
/** OfficeSlidesPreview: só o TEXTO extraído de cada slide de um .pptx
 *  (nenhuma biblioteca client-side renderiza layout/imagens de slide de
 *  verdade sem depender de um serviço externo) — deixa isso explícito na
 *  interface em vez de fingir uma prévia visual completa. */ function OfficeSlidesPreview({
  slides,
}) {
  if (!slides || slides.length === 0) {
    return /*#__PURE__*/ React.createElement(
      "p",
      { className: "office-preview-note" },
      "Não foi possível extrair texto dos slides deste arquivo.",
    );
  }
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "office-slides-preview" },
    /*#__PURE__*/ React.createElement(
      "p",
      { className: "office-preview-note" },
      "Pré-visualização mostra só o texto de cada slide — layout, imagens e formas não aparecem aqui. Baixe o arquivo para ver o slide completo.",
    ),
    slides.map((texto, i) =>
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "office-slide-block", key: i },
        /*#__PURE__*/ React.createElement("h4", null, "Slide ", i + 1),
        /*#__PURE__*/ React.createElement(
          "p",
          null,
          texto || "(slide sem texto extraível)",
        ),
      ),
    ),
  );
}
function ViewerModal({ viewer, onClose }) {
  useEffect(() => {
    if (!viewer || !viewer.url) return;
    return () => URL.revokeObjectURL(viewer.url); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewer?.url]);
  if (!viewer) return null;
  const kind =
    viewer.kind ||
    ((viewer.mimeType || "").startsWith("image/")
      ? "image"
      : viewer.mimeType === "application/pdf"
        ? "pdf"
        : null);
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "viewer-overlay", onClick: onClose },
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "viewer-modal", onClick: (e) => e.stopPropagation() },
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "viewer-head" },
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "viewer-head-title" },
          /*#__PURE__*/ React.createElement(FileText, { size: 15 }),
          " ",
          docTituloExibido(viewer.doc),
          viewer.versaoLabel &&
            /*#__PURE__*/ React.createElement("span", { className: "fin-versao-tag fin-viewer-versao" }, viewer.versaoLabel),
        ),
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "viewer-head-actions" },
          /*#__PURE__*/ React.createElement(
            "button",
            {
              className: "mini-download-btn",
              onClick: () =>
                viewer.onDownload
                  ? viewer.onDownload()
                  : downloadDocument(viewer.company, viewer.doc, {}),
            },
            /*#__PURE__*/ React.createElement(Download, { size: 13 }),
            " Baixar",
          ),
          /*#__PURE__*/ React.createElement(
            "button",
            {
              className: "icon-btn-dark",
              onClick: onClose,
              "aria-label": "Fechar visualização",
            },
            /*#__PURE__*/ React.createElement(X, { size: 18 }),
          ),
        ),
      ),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "viewer-body" + (kind === "image" || kind === "pdf" ? "" : " viewer-body-doc") },
        kind === "image"
          ? /*#__PURE__*/ React.createElement("img", {
              src: viewer.url,
              alt: viewer.doc.tipo,
              className: "viewer-image",
            })
          : kind === "pdf"
            ? /*#__PURE__*/ React.createElement(PdfCanvasViewer, {
                bytes: viewer.bytes,
              })
            : kind === "xlsx" || kind === "csv"
              ? /*#__PURE__*/ React.createElement(OfficeSheetPreview, { sheets: viewer.sheets || [] })
              : kind === "docx"
                ? /*#__PURE__*/ React.createElement("div", {
                    className: "office-docx-preview",
                    dangerouslySetInnerHTML: { __html: viewer.html || "" },
                  })
                : kind === "txt"
                  ? /*#__PURE__*/ React.createElement("pre", { className: "office-txt-preview" }, viewer.text || "")
                  : kind === "pptx"
                    ? /*#__PURE__*/ React.createElement(OfficeSlidesPreview, { slides: viewer.slides || [] })
                    : viewer.url
                      ? /*#__PURE__*/ React.createElement("iframe", {
                          src: viewer.url,
                          title: viewer.doc.tipo,
                          className: "viewer-iframe",
                        })
                      : /*#__PURE__*/ React.createElement(
                          "p",
                          { className: "office-preview-note" },
                          "Pré-visualização indisponível. Utilize Baixar para acessar o arquivo.",
                        ),
      ),
    ),
  );
}
