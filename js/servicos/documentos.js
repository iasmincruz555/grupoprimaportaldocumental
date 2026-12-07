/* js/servicos/documentos.js — Camada de serviço de documentos (repositório, busca de arquivos, download). */
/* =========================================================================
   CAMADA DE SERVIÇO DE DOCUMENTOS (Document Service Layer / DocumentRepository)
   ---------------------------------------------------------------------
   Arquitetura (pedida explicitamente pela evolução do portal):

     PORTAL GRUPOPRIMA → Índice Documental (companiesRaw + CONFERENCE_QUEUE_SEED)
        → DocumentRepository → GOOGLE DRIVE ("PORTAL DOCUMENTAL | GRUPOPRIMA")
        → arquivos ORIGINAIS

   Hoje, o repositório de armazenamento é o Google Drive — especificamente
   a pasta oficial "PORTAL DOCUMENTAL | GRUPOPRIMA" e suas subpastas
   (nenhum outro local do Drive é consultado). Ponto único de integração
   real: fetchDocumentFile(doc). Ele chama o conector Google Drive que a
   própria usuária autorizou em claude.ai (capability "mcp", função
   window.claude.use("mcp") → callTool("Google Drive", "download_file_content", …)),
   usando a sessão da usuária — nenhuma credencial do Drive passa por este
   código. Quando o documento não tiver um `driveFileId` real vinculado
   (ver `arquivoRef`), a função nunca inventa um arquivo: informa
   claramente que o original não foi localizado na pasta oficial.

   SEGURANÇA / PREPARAÇÃO PARA UM BACKEND PRÓPRIO: esta é a ÚNICA função
   que sabe que o armazenamento de hoje é o Google Drive — nenhuma tela ou
   outra função do portal manipula IDs do Drive diretamente. Quando o
   Grupoprima tiver um backend/storage próprio, apenas o corpo desta
   função muda (por exemplo, para `GET /api/documents/:id/file`) — nenhum
   componente de tela precisa ser tocado. `DocumentRepository`, logo
   abaixo, nomeia essa mesma camada de forma explícita.
   ========================================================================= */ class DocumentFileError extends Error {}
/** uploadedFileRegistry: mesmo padrão já usado nos anexos de Homologação
 *  (`_localFile`/`_localUrl`) — quando um documento chega pela tela
 *  "Adicionar documentação", ainda não existe um backend real de
 *  armazenamento (item 17/28: nunca finge que salvou em algum lugar que
 *  não existe). O arquivo real (bytes reais, escolhidos pela usuária)
 *  fica disponível para Visualizar/Baixar só NESTA sessão/aba, em
 *  memória — nunca persistido no `db` (que guarda somente metadados).
 *  Ao recarregar a página, o registro esvazia e Visualizar/Baixar
 *  informam isso com clareza, em vez de inventar um arquivo. */ const uploadedFileRegistry =
  new Map();
function registerUploadedFile(docId, file) {
  uploadedFileRegistry.set(docId, file);
}
/** armazenamento REAL e definitivo dos arquivos enviados via "Adicionar
 *  documentação" — capability "assets" (ver skill artifact-capabilities).
 *  Ao contrário de `uploadedFileRegistry` (memória, só nesta aba),
 *  um asset persiste no artifact publicado e fica acessível para
 *  QUALQUER pessoa que abra o portal, em qualquer sessão — é isso que
 *  torna "Ver"/"Baixar" funcionais depois de publicado para a empresa.
 *  A capability é WRITER-ONLY (só quem tem permissão de edição sobre o
 *  artifact publicado recebe um objeto não-nulo de `use("assets")`) —
 *  hoje, na prática, só a conta que publicou o portal. Por isso todo
 *  upload tenta usar `assets` e, quando não disponível (ou o formato/
 *  tamanho não é aceito), cai no mesmo padrão honesto já usado no
 *  resto do portal: nunca finge que salvou, avisa com clareza que o
 *  arquivo só ficará disponível nesta aba. */ let assetsCapPromise = null;
function getAssetsCapability() {
  if (!window.claude || typeof window.claude.use !== "function")
    return Promise.resolve(null);
  if (!assetsCapPromise)
    assetsCapPromise = window.claude.use("assets").catch(() => null);
  return assetsCapPromise;
}
function guessAssetMimeType(file) {
  if (file.type) return file.type;
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  const map = {
    pdf: "application/pdf",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
  };
  return map[ext] || null;
}
function assetIssueMessage(reason) {
  switch (reason) {
    case "sem_permissao":
      return "Atenção: esta sessão não tem permissão de edição sobre o portal publicado — o arquivo original ficará disponível para Ver/Baixar somente nesta aba, enquanto ela estiver aberta. Peça a quem publicou o portal para reenviar este documento.";
    case "formato_nao_suportado":
      return "Atenção: este formato de arquivo ainda não é aceito para armazenamento permanente no portal (hoje: PDF e imagens) — o original ficará disponível somente nesta aba.";
    case "arquivo_grande_demais":
      return "Atenção: o arquivo passa de 20 MB e não pôde ser salvo de forma permanente — o original ficará disponível somente nesta aba.";
    case "falha_upload":
      return "Atenção: não foi possível salvar o arquivo original de forma permanente agora — o original ficará disponível somente nesta aba. Tente reenviar em instantes.";
    default:
      return "Atenção: o arquivo original ficará disponível somente nesta aba.";
  }
}
async function tryPersistUploadedFile(file, opts) {
  const MAX_BYTES = opts && opts.maxBytes ? opts.maxBytes : 20 * 1024 * 1024;
  const pastaDestino = opts && opts.pasta ? String(opts.pasta) : null;
  const tentativas = opts && opts.tentativas ? opts.tentativas : 1;
  if (file.size > MAX_BYTES)
    return { ok: false, reason: "arquivo_grande_demais", tamanho: file.size, limite: MAX_BYTES };
  // Backend próprio (Cloud Run): tentado PRIMEIRO — sobe o binário de
  // verdade para a pasta oficial do Drive via POST /api/documents/upload-file
  // e devolve um driveFileId real, que passa a ser o identificador
  // definitivo do arquivo (fetchDocumentFile já sabe buscar por
  // driveFileId, via este mesmo backend, para QUALQUER pessoa). Funciona
  // em qualquer hospedagem, inclusive fora do claude.ai — é o caminho real
  // hoje. `backendTentado` só ajusta a mensagem de erro final quando não
  // há nenhum caminho disponível (ver abaixo). */ let backendTentado = false;
  let falhaBackend = null;
  if (DRIVE_PROXY_URL) {
    backendTentado = true;
    for (let tentativa = 1; tentativa <= tentativas; tentativa++) {
      try {
        const formData = new FormData();
        formData.append("arquivo", file, file.name);
        // Nome em UTF-8 como campo próprio: o nome no cabeçalho do multipart pode
        // chegar ao servidor lido como latin1 ("AlteraÃ§Ã£o"), com acento quebrado.
        if (file.name) formData.append("nomeArquivo", file.name);
        if (pastaDestino) formData.append("pasta", pastaDestino);
        const resp = await fetch(`${DRIVE_PROXY_URL}/api/documents/upload-file`, {
          method: "POST",
          headers: DRIVE_PROXY_KEY ? { "X-Portal-Key": DRIVE_PROXY_KEY } : {},
          body: formData,
        });
        if (resp.ok) {
          const data = await resp.json();
          return {
            ok: true,
            driveFileId: data.driveFileId,
            mimeType: data.mimeType,
            sizeBytes: data.tamanho,
          };
        }
        if (resp.status === 400) return { ok: false, reason: "formato_nao_suportado" };
        let detalhe = "";
        try {
          const j = await resp.json();
          detalhe = (j && (j.detalhe || j.erro)) || "";
        } catch (e2) {}
        falhaBackend = { reason: "falha_upload", status: resp.status, detalhe };
        if (resp.status === 413 || resp.status < 500) break;
      } catch (e) {
        falhaBackend = { reason: "falha_upload", status: 0, detalhe: "sem conexão com o servidor" };
      }
      if (tentativa < tentativas) await new Promise((r) => setTimeout(r, 1500 * tentativa));
    }
    if (falhaBackend && !(await getAssetsCapability())) return { ok: false, ...falhaBackend };
  }
  // Capability "assets" do Artifact: só como alternativa, quando este
  // arquivo é reaberto como prévia dentro do claude.ai (ou o backend
  // próprio falhou agora e não há outro caminho).
  const assets = await getAssetsCapability();
  if (!assets)
    return { ok: false, reason: backendTentado ? "falha_upload" : "sem_permissao" };
  const mimeType = guessAssetMimeType(file);
  if (!mimeType) return { ok: false, reason: "formato_nao_suportado" };
  try {
    const res = await assets.upload(file, { type: mimeType });
    return {
      ok: true,
      assetId: res.id,
      mimeType: res.contentType,
      sizeBytes: res.sizeBytes,
    };
  } catch (e) {
    const code = e && e.code;
    if (code === "unsupported_type")
      return { ok: false, reason: "formato_nao_suportado" };
    if (code === "too_large")
      return { ok: false, reason: "arquivo_grande_demais" };
    if (code === "not_granted" || code === "capability_disabled")
      return { ok: false, reason: "sem_permissao" };
    return { ok: false, reason: "falha_upload" };
  }
}
/** Pasta oficial e única no Google Drive de onde o portal lê documentos —
 *  REGRA FUNDAMENTAL: nenhuma outra pasta do Drive é pesquisada ou usada,
 *  mesmo que existam cópias/variações de um documento em outro lugar.
 *  `DRIVE_KNOWN_SUBFOLDERS` são as subpastas já mapeadas por
 *  `syncWithDrive` (mais abaixo); uma nova subpasta criada dentro da
 *  pasta oficial entra automaticamente na próxima sincronização. */ const DRIVE_ROOT_FOLDER_ID =
  "1n3uwQkMA6qCGaBi7g2kcHSsE2TIi8uSN";
const DRIVE_ROOT_FOLDER_NAME = "PORTAL DOCUMENTAL | GRUPOPRIMA";
const DRIVE_ROOT_FOLDER_URL = `https://drive.google.com/drive/folders/${DRIVE_ROOT_FOLDER_ID}`;
const DRIVE_KNOWN_SUBFOLDERS = [
  { id: "1WAK-txadlksFMd79WgxBcUVxk1GKUgW1", nome: "ALVARÁS" },
  { id: "1cZR-lMAgF8e5gC5BODHLZ1QLz8Mj5mgf", nome: "CNPJ" },
];
/** Backend próprio (Cloud Run) que serve os arquivos da pasta oficial do
 *  Drive via uma conta de serviço do Google — ao contrário do caminho via
 *  capability "mcp" logo abaixo (que só funciona dentro do claude.ai e
 *  exige que CADA pessoa conecte sua própria conta do Google Drive em
 *  claude.ai → Configurações → Conectores), este backend funciona para
 *  QUALQUER pessoa, em QUALQUER hospedagem do portal (inclusive fora do
 *  claude.ai), sem exigir login ou conexão individual — é o que torna os
 *  documentos realmente acessíveis para toda a empresa. Ele é tentado
 *  PRIMEIRO em fetchDocumentFile; o caminho via "mcp" continua como
 *  alternativa (ex.: se o backend estiver fora do ar). */ const DRIVE_PROXY_URL =
  "https://grupoprima-drive-proxy-350155686890.southamerica-east1.run.app";
const DRIVE_PROXY_KEY = "Z8ib8D02tbTvCsc4O54KjMbdTU1WGSBsx14m9Ng8";
