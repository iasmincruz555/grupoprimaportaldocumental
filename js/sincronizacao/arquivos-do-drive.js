/* js/sincronizacao/arquivos-do-drive.js — Regras sobre arquivos do Drive (áreas internas, excluídos, fila). */
/** ARQUIVOS_HOMOLOGACAO_FOLDER_NAME: nome exato da pasta do Drive alimentada
 *  pelo fluxo de Homologação ("Enviados pelo Portal") — pedido explícito da
 *  Iasmin, 2026-09-21 ("ignorar completamente qualquer arquivo que esteja
 *  dentro da pasta 'Enviados pelo Portal' — nem entra na classificação, nem
 *  na fila de conferência, nem conta nos totais da tela de sincronização.
 *  Meu entendimento é que essa pasta é alimentada pelo fluxo de Homologação
 *  e nada dali deveria nunca aparecer nas documentações das bases. APENAS
 *  nas homologações, estando disponível pra visualização e para download
 *  conforme já funciona atualmente"). Verificado ao vivo em produção antes
 *  desta mudança: os únicos arquivos hoje presos em "ignorado" na fila de
 *  conferência (nunca reconhecidos como já conhecidos em nenhuma sync
 *  futura) são exatamente estes — cada novo sync reprocessava-os do zero
 *  para sempre. A própria pasta às vezes também aparece listada como se
 *  fosse um arquivo (lacuna de filtragem no backend) — por isso o segundo
 *  critério abaixo, pelo título exato. Esse filtro NUNCA afeta o módulo de
 *  Homologações em si (fetchHomologAnexoFile/tryPersistUploadedFile etc.
 *  usam outra fonte de dados, não `listDriveFilesViaProxy`) — visualização
 *  e download por lá continuam funcionando exatamente como hoje. */
const ARQUIVOS_HOMOLOGACAO_FOLDER_NAME = "Enviados pelo Portal";
function isArquivoDeHomologacao(arquivo) {
  if (!arquivo) return false;
  if (arquivo.title === ARQUIVOS_HOMOLOGACAO_FOLDER_NAME) return true;
  return (arquivo.folderPath || []).includes(
    ARQUIVOS_HOMOLOGACAO_FOLDER_NAME,
  );
}
/** isArquivoDeEnvioLote: mesmo raciocínio de isArquivoDeHomologacao acima
 *  (pedido original da Iasmin, 2026-09-21, sobre "Enviados pelo Portal"),
 *  agora para a pasta raiz do Drive alimentada pelo fluxo de "Envio de
 *  Documentações em Lote" — pedido explícito da Iasmin, 2026-09-28: "ao
 *  fazer a nova sincronização, elas aparecem [...] Isso não deve acontecer,
 *  tal como foi definido antes com os arquivos enviados na homologação.
 *  Eles não fazem parte dessa leva de documentos a serem analisados na
 *  sincronização". O ZIP final de cada solicitação e qualquer anexo
 *  recebido do cliente (ambos gravados via `tryPersistUploadedFile` com
 *  `opts.pasta` apontando pra dentro de `NOME_PASTA_ENVIO_LOTE_DRIVE/
 *  <cliente>/<id da solicitação>` — ver pastaLoteParaSolicitacao/
 *  processarLote, mais abaixo neste arquivo) nunca devem entrar na
 *  classificação, na fila de conferência nem nos totais de uma
 *  sincronização — só continuam acessíveis pela própria aba de Envio em
 *  Lote, exatamente como já acontece com os anexos de Homologação. Lê
 *  `NOME_PASTA_ENVIO_LOTE_DRIVE` (declarada mais abaixo, junto do resto do
 *  Envio em Lote) só dentro do corpo da função — nunca no nível do módulo —
 *  porque esta função é definida ANTES daquela constante no arquivo, e só é
 *  efetivamente chamada bem depois de todo o script já ter carregado (num
 *  clique de sincronização), quando a constante já está inicializada. */
function isArquivoDeEnvioLote(arquivo) {
  if (!arquivo) return false;
  if (arquivo.title === NOME_PASTA_ENVIO_LOTE_DRIVE) return true;
  return (arquivo.folderPath || []).includes(NOME_PASTA_ENVIO_LOTE_DRIVE);
}
/** isArquivoDeAreaInternaDoPortal: pastas do Drive que o PRÓPRIO portal
 *  alimenta para uso de outras abas — nunca fazem parte da documentação das
 *  Bases e, portanto, NUNCA entram na sincronização, na fila "Necessita de
 *  conferência" nem nos totais (pedido explícito da Iasmin, 2026-10-05, com
 *  prints: ZIPs de resposta de homologação e a Ficha de Cadastro de
 *  "Informações Financeiras" apareciam na fila "sob nenhuma instância"):
 *   - "HOMOLOGAÇÃO - ARQUIVOS DE RESPOSTA" (anexos de resposta da
 *     Homologação — NOME_PASTA_HOMOLOGACAO_RESPOSTA_DRIVE);
 *   - "INFORMAÇÕES FINANCEIRAS" (respostas dos clientes na aba Informações
 *     Financeiras — FIN_NOME_PASTA_DRIVE).
 *  Os nomes ficam em AREAS_INTERNAS_PASTAS_DRIVE (literais, porque esta
 *  função roda também na carga da tela, antes de outras constantes do
 *  arquivo existirem). Compara sem acento/caixa, em qualquer nível do
 *  caminho — e a própria pasta, quando listada como se fosse arquivo. */
const AREAS_INTERNAS_PASTAS_DRIVE = ["HOMOLOGAÇÃO - ARQUIVOS DE RESPOSTA", "INFORMAÇÕES FINANCEIRAS", "PORTAL"];
function isArquivoDeAreaInternaDoPortal(arquivo) {
  if (!arquivo) return false;
  const alvos = AREAS_INTERNAS_PASTAS_DRIVE.map((n) => normalize(n).trim());
  const noCaminho = (txt) => alvos.includes(normalize(txt || "").trim());
  if (noCaminho(arquivo.title)) return true;
  return (arquivo.folderPath || []).some(noCaminho);
}
/** ARQUIVOS_EXCLUIDOS_COLLECTION: registra, pelo `driveFileId`, todo
 *  documento que a usuária excluiu manualmente do portal
 *  (`excluirDocumentoConfirmado`) — pedido explícito da Iasmin, 2026-09-21:
 *  "após um arquivo ser excluído, ele não deve retornar mais quando houver
 *  sincronização com o drive". Tratamento igual ao dado a "Enviados pelo
 *  Portal" acima: um arquivo aqui nunca reentra na classificação, na fila
 *  de conferência nem nos totais — nem pela sincronização administrativa
 *  (SyncView), nem pela reclassificação automática que roda sozinha em
 *  TODA carga de página (`useAutoSyncedDriveDocuments`, que sem isso
 *  faria o arquivo reaparecer na hora, sem nem precisar de uma
 *  sincronização explícita, já que ela reclassifica tudo do zero e só
 *  ignora o que já está em `documentos_confirmados` — de onde o arquivo
 *  acabou de ser removido). O arquivo original no Google Drive nunca é
 *  alterado — só para de ser indexado aqui; excluir de novo um arquivo já
 *  presente nesta lista é inofensivo (mesmo id, sobrescreve). */
const ARQUIVOS_EXCLUIDOS_COLLECTION = "arquivos_excluidos_drive";
/** Chave "nome + tamanho" de um arquivo (usada além do id: o mesmo arquivo reenviado ao Drive
 *  ganha id novo, mas continua com o mesmo nome e tamanho). Só existe quando o tamanho é
 *  conhecido dos dois lados — sem tamanho não há chave, para nunca bloquear arquivo diferente
 *  só por nome parecido (ex.: "CND MUNICIPAL.pdf" em pastas de filiais diferentes). */
function chaveNomeTamanhoArquivo(nome, tamanho) {
  const n = normalize(nome || "").trim();
  const t = String(tamanho || "").trim();
  if (!n || !t || /nao informado|não informado/i.test(t)) return null;
  return `${n}|${t}`;
}
function chaveNomeTamanhoDoDriveFile(f) {
  if (!f || !f.fileSize) return null;
  return chaveNomeTamanhoArquivo(f.title, `${Math.round(Number(f.fileSize) / 1024)} KB`);
}
function hashCurtoChave(txt) {
  let h = 5381;
  for (let i = 0; i < txt.length; i++) h = ((h * 33) ^ txt.charCodeAt(i)) >>> 0;
  return h.toString(16);
}
async function registrarArquivoExcluido(db, driveFileId, info = {}) {
  if (!db) return;
  const chave = chaveNomeTamanhoArquivo(info.tituloOriginal, info.tamanho);
  if (!driveFileId && !chave) return;
  const idDoc = driveFileId || `nt-${hashCurtoChave(chave)}`;
  await db
    .collection(ARQUIVOS_EXCLUIDOS_COLLECTION)
    .doc(idDoc)
    .set({
      driveFileId: driveFileId || null,
      excluidoEm: new Date().toISOString(),
      tituloOriginal: info.tituloOriginal || null,
      chaveNomeTamanho: chave,
    })
    .catch(() => {});
}
/** fetchArquivosExcluidos: { ids, chaves } — ids de arquivos do Drive e chaves nome+tamanho
 *  excluídos manualmente. `arquivoFoiExcluido(f, ex)` decide por qualquer um dos dois. */
async function fetchArquivosExcluidos(db) {
  const vazio = { ids: new Set(), chaves: new Set() };
  if (!db) return vazio;
  try {
    const snap = await db.collection(ARQUIVOS_EXCLUIDOS_COLLECTION).get();
    const ids = new Set();
    const chaves = new Set();
    snap.docs.forEach((d) => {
      const dados = (d.data && d.data()) || {};
      if (dados.driveFileId) ids.add(dados.driveFileId);
      else if (!String(d.id).startsWith("nt-")) ids.add(d.id);
      if (dados.chaveNomeTamanho) chaves.add(dados.chaveNomeTamanho);
    });
    return { ids, chaves };
  } catch (e) {
    return vazio;
  }
}
async function fetchArquivosExcluidosIds(db) {
  return (await fetchArquivosExcluidos(db)).ids;
}
function arquivoFoiExcluido(f, ex) {
  if (!ex || !f) return false;
  if (ex.ids && ex.ids.has(f.id)) return true;
  const k = chaveNomeTamanhoDoDriveFile(f);
  return !!(k && ex.chaves && ex.chaves.has(k));
}
/** Arquivos que já passaram pela fila de conferência (pendentes OU já revisados/ignorados) não
 *  são "novos": sem isso, um arquivo marcado como "Ignorar" voltava a ser analisado — e a
 *  entrar de novo na fila como pendente — em TODA sincronização (Iasmin, 2026-10-14). Só volta
 *  a ser analisado se o `modifiedTime` dele mudou no Drive desde a última análise. */
function mapaFilaConferenciaPorDriveId(itens) {
  const mapa = new Map();
  (itens || []).forEach((it) => {
    if (it && it.driveFileId) mapa.set(it.driveFileId, it);
  });
  return mapa;
}
function arquivoJaTratadoNaFila(f, mapaFila) {
  const it = mapaFila && mapaFila.get(f.id);
  if (!it) return false;
  if (it.driveModifiedTime && f.modifiedTime && it.driveModifiedTime !== f.modifiedTime) return false;
  return true;
}
/** listDriveFilesViaProxy: lista, via o backend próprio, todos os
 *  documentos reais dentro da pasta oficial (já navegando recursivamente
 *  por dentro das subpastas — ver GET /files no backend) — no MESMO
 *  formato que `crawlDriveFolder` produz a partir do conector "mcp"
 *  (`id`,`title`,`mimeType`,`fileSize`,`folderPath`), para que
 *  `classificarArquivo` e o restante da pipeline funcionem sem distinguir
 *  a origem dos dados. Arquivos (e a própria pasta, quando listada por
 *  engano como arquivo) dentro de "Enviados pelo Portal" OU de
 *  "ENVIO DE DOCUMENTAÇÕES EM LOTE" nunca entram aqui — ver
 *  ARQUIVOS_HOMOLOGACAO_FOLDER_NAME/isArquivoDeHomologacao/
 *  isArquivoDeEnvioLote acima. */ async function listDriveFilesViaProxy() {
  const resp = await fetch(`${DRIVE_PROXY_URL}/files?t=${Date.now()}`, {
    headers: DRIVE_PROXY_KEY ? { "X-Portal-Key": DRIVE_PROXY_KEY } : {},
    cache: "no-store",
  });
  if (!resp.ok)
    throw new Error(
      `listDriveFilesViaProxy: falha ao listar documentos (${resp.status})`,
    );
  const data = await resp.json();
  const arquivos = (data && data.arquivos) || [];
  return arquivos
    .map((a) => ({
      id: a.driveFileId,
      title: a.nomeOriginal,
      mimeType: a.mimeType,
      fileSize: a.tamanho || null,
      folderPath: a.pasta ? a.pasta.split(" / ") : [],
      // modificadoEm (nome diferente de `modifiedTime` de propósito: a
      // sincronização administrativa trata `modifiedTime` como "arquivo
      // atualizado no Drive") — usado só pelo cache de classificação.
      modificadoEm: a.modificadoEm || null,
    }))
    .filter((a) => !isArquivoDeHomologacao(a) && !isArquivoDeEnvioLote(a) && !isArquivoDeAreaInternaDoPortal(a));
}
/** renderPdfFirstPageToBlob: renderiza a 1ª página do PDF (bytes reais) num
 *  canvas e devolve um PNG — usado só pelo botão manual "Analisar com IA"
 *  para dar a Claude uma imagem real da página, nunca inventada. */ async function renderPdfFirstPageToBlob(
  bytes,
) {
  if (!window.pdfjsLib) throw new Error("pdf.js indisponível.");
  const pdf = await window.pdfjsLib.getDocument({ data: new Uint8Array(bytes) })
    .promise;
  const page = await pdf.getPage(1);
  const viewport = page.getViewport({ scale: 1.6 });
  const canvas = document.createElement("canvas");
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext("2d");
  await page.render({ canvasContext: ctx, viewport }).promise;
  return await new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error("Não foi possível gerar a imagem da página.")),
      "image/png",
    );
  });
}
/** crawlDriveFolder: recrawl recursivo real da pasta oficial — agora
 *  também carrega, em cada arquivo, o caminho de pastas percorrido
 *  (`folderPath`, do nível abaixo da raiz até a pasta do arquivo), para a
 *  ETAPA 2 (estrutura de pastas como contexto). Antes esse caminho era
 *  descartado. */ async function crawlDriveFolder(
  mcp,
  folderId,
  folderPath = [],
  depth = 0,
  maxDepth = 3,
) {
  const found = [];
  let pageToken;
  do {
    const result = await mcp.callTool("Google Drive", "search_files", {
      query: `parentId = '${folderId}'`,
      pageSize: 100,
      ...(pageToken ? { pageToken } : {}),
    });
    const payload = result && result.payload;
    const files = (payload && payload.files) || [];
    for (const f of files) {
      if (f.mimeType === "application/vnd.google-apps.folder") {
        if (depth < maxDepth)
          found.push(
            ...(await crawlDriveFolder(
              mcp,
              f.id,
              [...folderPath, f.title],
              depth + 1,
              maxDepth,
            )),
          );
      } else {
        found.push({ ...f, folderPath });
      }
    }
    pageToken = payload && payload.nextPageToken;
  } while (pageToken);
  return found;
}
