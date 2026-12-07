/* js/homologacao/utilitarios-e-anexos.js — Status, pastas do Drive, ids, anexos e encaminhamento ao Termo de Abertura. */
/* =========================================================================
   HOMOLOGAÇÃO — acompanhamento do processo de homologação de novos
   clientes, da solicitação do consultor comercial até a conclusão pela
   equipe responsável. Estrutura conceitual de cada item:

     { id, cliente, consultor{ nome, email }, dataSolicitacao, prazoRetorno,
       bases[], formatoEnvio, acessoPlataforma{ login }, observacoes,
       anexos[], status, linkHomologacao, dataConclusao, historico[] }

   Permissões — reaproveitam os dois perfis já existentes no portal
   (nenhum perfil novo foi criado):
     - "usuario" (qualquer e-mail da empresa) = Consultor comercial:
       registra novas homologações e acompanha todas.
     - "admin" (hoje, só Iasmin) = Equipe responsável: além do acima,
       pode alterar o status e revelar credenciais mascaradas.

   Segurança do login/senha de acesso à plataforma do cliente (quando o
   formato de envio é "plataforma"):
     - A senha NUNCA é gravada em localStorage/sessionStorage/URL, nunca
       entra em auditoria/histórico/log, e nunca aparece na listagem
       geral ou no dashboard.
     - A senha NUNCA é persistida na capability "db" (documentada como
       "never store secrets" — é um armazenamento compartilhado e não é
       o lugar certo para segredos). Ela vive apenas em memória
       (`homologSenhasSessao`, abaixo), na sessão atual de quem
       cadastrou — soma ao recarregar a página. Sem um backend próprio
       com criptografia, não existe forma honesta de persistir isso, e
       o portal não finge que persiste.
     - Na tela de detalhe, aparece mascarada ("••••••••") e só é
       revelada por uma ação explícita, restrita à equipe responsável.

   Anexos: reaproveitam a MESMA arquitetura de referência a arquivo que
   os documentos das empresas usam (`arquivo.driveFileId` + `fetchDocumentFile`/
   `viewDocument`/`downloadDocument`) — nenhuma segunda arquitetura de
   upload foi criada. Como ainda não existe um backend real para receber
   o upload, os arquivos escolhidos no formulário ficam com
   `driveFileId: null` e `armazenamentoPendente: true`; o preview usa o
   arquivo real (bytes reais, escolhidos agora pela usuária) só nesta
   sessão/aba, via `URL.createObjectURL` — nunca inventa conteúdo. Ao
   recarregar a página, resta apenas o metadado (nome/tamanho/tipo),
   pronto para ser conectado a uma pasta real do Drive quando o backend
   existir.
   ========================================================================= */ /* Bases/unidades que podem ser solicitadas para homologação — substitui a
   antiga seção "Operações cadastradas" (removida a pedido de Iasmin: não
   fazia sentido para o processo real). Cada opção corresponde a uma
   unidade real do Grupoprima (mesmos município/número de filial usados no
   resto do portal), mais "Nextflow" como opção adicional de seleção. */ const HOMOLOGACAO_BASES =
  [
    "Mato Grosso do Sul (Matriz 0001)",
    "Minas Gerais (Filial 0011)",
    "Pernambuco (Filial 0004)",
    "Paraná (Filial 0005)",
    "Paraíba (Filial 0012)",
    "Bahia (Filial 0013)",
    "São Paulo (Filial 0007)",
    "Espírito Santo (Filial 0010)",
  ]; // "Nextflow" saiu da lista (2026-10-20): só as bases oficiais da Grupoprima podem ser escolhidas. Solicitações antigas que já o têm continuam exibindo-o.
const HOMOLOGACAO_STATUS_META = {
  nova: { label: "Nova", className: "status-nova" },
  andamento: { label: "Em andamento", className: "status-andamento" },
  concluida: { label: "Concluída", className: "status-ok" },
  cancelada: { label: "Cancelada", className: "status-cancelada" },
};
/* Transições de status permitidas — só a equipe responsável (perfil
   "admin") pode acioná-las. concluída é estado final; cancelada só sai via "Reabrir homologação" (handleReabrir). */ const HOMOLOGACAO_TRANSICOES =
  {
    nova: ["andamento", "cancelada"],
    andamento: ["concluida", "cancelada"],
    concluida: [],
    cancelada: [],
  };
const HOMOLOGACAO_MAX_ANEXOS = 10;
const HOMOLOGACAO_MAX_ANEXOS_BYTES = 10 * 1024 * 1024 * 1024; // 10 GB
// pastaHomologacaoResposta (2026-10-01, pedido explícito da Iasmin: área pra
// anexar o arquivo final de devolução — formulário, PDF, pasta compactada
// etc. — pra entregar ao solicitante quando a homologação for concluída).
// Mesmo padrão já usado em pastaLoteParaSolicitacao (Envio em Lote): uma
// subpasta dedicada por cliente/solicitação dentro do Drive oficial, nunca
// solto na raiz.
const NOME_PASTA_HOMOLOGACAO_RESPOSTA_DRIVE = "HOMOLOGAÇÃO - ARQUIVOS DE RESPOSTA";
/* Pasta do CONSULTOR (2026-10-20): o nome vem do e-mail — parte antes do primeiro
   ponto/traço/número, em maiúsculas e sem acento ("iasmin.oliveira@..." -> IASMIN).
   Sem e-mail, usa o primeiro nome do usuário; sem nada, "SEM CONSULTOR". */
function nomePastaConsultor(consultor) {
  const semAcento = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const local = String((consultor && consultor.email) || "").split("@")[0];
  let nome = semAcento(local).split(/[._\-+0-9]/)[0];
  if (!nome) nome = semAcento((consultor && consultor.nome) || "").trim().split(/\s+/)[0];
  nome = nome.replace(/[^A-Za-z]/g, "").toUpperCase();
  return nome || "SEM CONSULTOR";
}
function nomePastaCliente(cliente) {
  return String(cliente || "").replace(/[\/\\]+/g, "-").replace(/\s+/g, " ").trim().slice(0, 120) || "Cliente sem nome";
}
/** Pasta do cliente: HOMOLOGAÇÃO - ARQUIVOS DE RESPOSTA / CONSULTOR / Cliente. */
function pastaHomologacaoCliente(cliente, consultor) {
  return `${NOME_PASTA_HOMOLOGACAO_RESPOSTA_DRIVE}/${nomePastaConsultor(consultor)}/${nomePastaCliente(cliente)}`;
}
function pastaHomologacaoResposta(cliente, id, consultor) {
  return `${pastaHomologacaoCliente(cliente, consultor)}/${id}`;
}
/** Cria (ou reaproveita) a pasta do cliente no Drive e devolve o link. Nunca lança:
 *  em qualquer falha devolve { ok:false } e o campo de link fica para preenchimento manual. */
async function garantirPastaDriveHomologacao(cliente, consultor) {
  if (!DRIVE_PROXY_URL) return { ok: false };
  const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), 12000) : null;
  try {
    const r = await fetch(`${DRIVE_PROXY_URL}/api/documents/pasta`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(DRIVE_PROXY_KEY ? { "X-Portal-Key": DRIVE_PROXY_KEY } : {}) },
      body: JSON.stringify({ pasta: pastaHomologacaoCliente(cliente, consultor) }),
      signal: ctl ? ctl.signal : undefined,
    });
    if (!r.ok) return { ok: false };
    const j = await r.json();
    return j && j.link ? { ok: true, link: j.link } : { ok: false };
  } catch (e) {
    return { ok: false };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
/* Ver nota de segurança no cabeçalho deste bloco: propositalmente NUNCA
   persistidas, nem espelhadas em auditoria — só em memória, nesta aba. */ const homologSenhasSessao =
  {};
let homologSeq = 0;
function generateHomologacaoId() {
  homologSeq += 1;
  return `homolog-${Date.now().toString(36)}-${homologSeq}`;
}
function formatBytes(bytes) {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return "—";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let val = bytes;
  let i = -1;
  do {
    val /= 1024;
    i++;
  } while (val >= 1024 && i < units.length - 1);
  return `${val.toFixed(val >= 10 ? 0 : 1)} ${units[i]}`;
}
function isoDateToBR(iso) {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}
/** computePrazoInfo: "atrasada" é sempre calculado a partir do prazo real
 *  e do status atual — nunca um campo gravado à mão, para nunca ficar
 *  desatualizado. Homologações concluídas/canceladas nunca são "atrasadas". */ function computePrazoInfo(
  prazoRetornoIso,
  status,
) {
  if (!prazoRetornoIso) return { atrasada: false, diasRestantes: null };
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const prazo = new Date(prazoRetornoIso + "T00:00:00");
  const diasRestantes = Math.round((prazo - hoje) / 86400000);
  const finalizada = status === "concluida" || status === "cancelada";
  return { atrasada: !finalizada && diasRestantes < 0, diasRestantes };
}
/** fetchHomologAnexoFile: busca o binário REAL de um anexo de homologação —
 *  mesma prioridade já usada em fetchDocumentFile, reaproveitando a própria
 *  função (nenhuma lógica de rede duplicada): (1) `driveFileId` — o anexo
 *  foi salvo de verdade na pasta oficial do Drive (via backend próprio, na
 *  hora do upload) e funciona para QUALQUER pessoa, em QUALQUER sessão,
 *  depois de recarregar a página; (2) `_localFile` — o upload real falhou
 *  ou o backend não estava configurado no momento do envio, e o arquivo só
 *  existe em memória, nesta mesma aba, desta mesma sessão (ainda assim
 *  funciona ENQUANTO a aba não for fechada/recarregada — nunca inventa nem
 *  finge um arquivo que não tem mais). */ async function fetchHomologAnexoFile(
  anexo,
) {
  if (anexo.driveFileId || anexo.assetId) {
    try {
      return await fetchDocumentFile({
        id: anexo.id,
        arquivo: {
          driveFileId: anexo.driveFileId || null,
          assetId: anexo.assetId || null,
          mimeType: anexo.tipo,
          nomeOriginal: anexo.nome,
        },
      });
    } catch (e) {
      // Repositório real falhou agora (rede, backend fora do ar) — cai
      // para o arquivo em memória desta sessão, se ainda existir, em vez
      // de recusar de cara. Nunca finge que o repositório real funcionou
      // quando não funcionou (por isso o catch aqui não silencia nada
      // além disso — se também não houver `_localFile`, o erro real
      // aparece na mensagem final abaixo).
    }
  }
  if (anexo._localFile) {
    const bytes = await anexo._localFile.arrayBuffer();
    return {
      blob: anexo._localFile,
      filename: anexo.nome,
      mimeType: anexo.tipo,
      bytes,
    };
  }
  throw new DocumentFileError(
    "Este anexo não está mais disponível: o upload real não chegou a ser salvo de forma permanente (backend fora do ar no momento do envio) e o arquivo não está mais em memória nesta aba — peça para reenviar o anexo.",
  );
}
/** viewHomologAnexo / downloadHomologAnexo: equivalentes a viewDocument/
 *  downloadDocument, mas para anexos do formulário de homologação. */ async function viewHomologAnexo(
  anexo,
  { onView, onNotify, onAuditDownload, versaoLabel } = {},
) {
  const kind = renderKindForMime(anexo.tipo, anexo.nome);
  if (!kind) {
    onNotify?.(
      "A visualização deste formato não está disponível. Utilize Baixar para acessar o arquivo.",
      "info",
    );
    return;
  }
  try {
    const { blob, mimeType, bytes } = await fetchHomologAnexoFile(anexo);
    const baseDoc = { tipo: anexo.nome, arquivo: { mimeType: mimeType || anexo.tipo } };
    if (kind === "image" || kind === "pdf") {
      const url = URL.createObjectURL(blob);
      onView?.({
        url,
        doc: baseDoc,
        company: null,
        mimeType: mimeType || anexo.tipo,
        bytes,
        kind,
        versaoLabel,
        onDownload: () => downloadHomologAnexo(anexo, { onNotify, onAuditDownload }),
      });
    } else {
      let preview;
      try {
        preview = await buildOfficePreview(kind, bytes, anexo.nome);
      } catch (e) {
        onNotify?.(
          "Não foi possível gerar a pré-visualização deste anexo agora. Utilize Baixar para acessar o original.",
          "info",
        );
        return;
      }
      onView?.({
        doc: baseDoc,
        company: null,
        mimeType: mimeType || anexo.tipo,
        bytes,
        kind,
        versaoLabel,
        ...preview,
        onDownload: () => downloadHomologAnexo(anexo, { onNotify, onAuditDownload }),
      });
    }
  } catch (e) {
    onNotify?.(
      e instanceof DocumentFileError
        ? e.message
        : "Não foi possível abrir este anexo.",
      "error",
    );
  }
}
async function downloadHomologAnexo(anexo, { onNotify, onAuditDownload } = {}) {
  try {
    const { blob, filename } = await fetchHomologAnexoFile(anexo);
    await entregaArquivo(blob, filename || anexo.nome);
    onAuditDownload?.();
  } catch (e) {
    onNotify?.(
      e instanceof DocumentFileError
        ? e.message
        : "Não foi possível baixar o anexo.",
      "error",
    );
  }
}
/** HomologTapEncaminhamento: botão de check (✓) que encaminha o cliente de uma
 *  Homologação CONCLUÍDA ao Termo de Abertura de Projeto. Só aparece para o
 *  consultor que criou a solicitação (tapEstadoEncaminhamento); depois de
 *  usado vira o selo "Encaminhado" (visível a quem enxerga o registro). */
function HomologTapEncaminhamento({ h: hm, currentUser, onEncaminhar, variante }) {
  const [aberto, setAberto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const est = tapEstadoEncaminhamento(hm, currentUser);
  if (est.encaminhado) {
    const t = hm.encaminhadoTap || {};
    return React.createElement(
      "span",
      { className: "homolog-tap-enc", "data-testid": "homolog-tap-encaminhado", title: `Encaminhado ao Termo de Abertura de Projeto por ${t.por || "—"} em ${t.em ? formatAuditWhen(new Date(t.em)) : "—"}` },
      React.createElement(CheckCircle2, { size: 13 }),
      " Encaminhado ao Termo de Abertura",
    );
  }
  if (!est.acionavel) return null;
  async function confirmar() {
    if (enviando) return;
    setEnviando(true);
    try {
      const r = await onEncaminhar(hm.id);
      if (r && r.ok) setAberto(false);
    } finally {
      setEnviando(false);
    }
  }
  const rotulo = "Encaminhar cliente ao Termo de Abertura de Projeto";
  return React.createElement(
    React.Fragment,
    null,
    React.createElement(
      "button",
      { type: "button", className: variante === "linha" ? "homolog-tap-check" : "doc-view-btn homolog-tap-check-detalhe", title: rotulo, "aria-label": rotulo, "data-testid": "homolog-tap-check", onClick: (e) => { e.stopPropagation(); setAberto(true); } },
      React.createElement(CheckCircle2, { size: variante === "linha" ? 18 : 14 }),
      variante === "linha" ? null : " Encaminhar ao Termo de Abertura de Projeto",
    ),
    aberto &&
      React.createElement(
        FinModal,
        { titulo: "Encaminhar ao Termo de Abertura de Projeto", subtitulo: hm.cliente, icon: React.createElement(CheckCircle2, { size: 16 }), onClose: () => (enviando ? null : setAberto(false)) },
        React.createElement("p", { className: "homolog-tap-confirma", "data-testid": "homolog-tap-confirma" }, `Confirma o encaminhamento de "${hm.cliente}" ao Termo de Abertura de Projeto? Será criada uma nova solicitação de abertura de cliente (etapas Comercial, Operacional e Financeiro), vinculada a esta homologação. Isso só pode ser feito uma vez.`),
        React.createElement(
          "div",
          { className: "doc-row-delete-confirm-actions homolog-tap-confirma-acoes" },
          React.createElement("button", { type: "button", className: "kpi-new-homolog-btn", disabled: enviando, "data-testid": "homolog-tap-confirmar", onClick: confirmar }, enviando ? "Encaminhando..." : "Confirmar encaminhamento"),
          React.createElement("button", { type: "button", className: "filters-clear-btn filters-clear-inline", disabled: enviando, onClick: () => setAberto(false) }, "Cancelar"),
        ),
      ),
  );
}
function HomologacaoStatusBadge({ status, atrasada }) {
  const meta = HOMOLOGACAO_STATUS_META[status] || {
    label: status,
    className: "status-ok",
  };
  return /*#__PURE__*/ React.createElement(
    React.Fragment,
    null,
    /*#__PURE__*/ React.createElement(
      "span",
      { className: "status-badge " + meta.className },
      meta.label,
    ),
    atrasada &&
      /*#__PURE__*/ React.createElement(
        "span",
        { className: "status-badge status-vencido", style: { marginLeft: 6 } },
        "Atrasada",
      ),
  );
}
/** HomologacaoAnexosPicker: seleção de arquivos com drag-and-drop. Cada
 *  anexo aparece na lista imediatamente (nunca trava a seleção esperando a
 *  rede) e sobe de verdade em paralelo via tryPersistUploadedFile — MESMA
 *  função já usada em "Adicionar documentação" (backend próprio primeiro,
 *  capability "assets" do Artifact só como alternativa) — nenhuma lógica
 *  de upload duplicada. `enviando` controla o selo visual enquanto isso
 *  acontece; `armazenamentoPendente` só vira false quando o repositório
 *  real (driveFileId ou assetId) de fato confirmar. */ function HomologacaoAnexosPicker({
  anexos,
  setAnexos,
  onNotify,
}) {
  const inputRef = useRef(null);
  const totalBytes = anexos.reduce((s, a) => s + (a.tamanho || 0), 0);
  function handleFiles(fileList) {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;
    const aceitos = [];
    let totalProjetado = anexos.reduce((s, a) => s + (a.tamanho || 0), 0);
    let vagas = HOMOLOGACAO_MAX_ANEXOS - anexos.length;
    for (const file of incoming) {
      if (vagas <= 0) {
        onNotify?.(
          `Máximo de ${HOMOLOGACAO_MAX_ANEXOS} anexos por homologação.`,
          "info",
        );
        break;
      }
      totalProjetado += file.size;
      if (totalProjetado > HOMOLOGACAO_MAX_ANEXOS_BYTES) {
        onNotify?.(
          `O total de anexos não pode passar de ${formatBytes(HOMOLOGACAO_MAX_ANEXOS_BYTES)}.`,
          "info",
        );
        break;
      }
      vagas--;
      aceitos.push(file);
    }
    if (aceitos.length === 0) return;
    const novosItens = aceitos.map((file) => ({
      id: `anexo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      nome: file.name,
      tamanho: file.size,
      tipo: file.type || "application/octet-stream",
      driveFileId: null,
      assetId: null,
      armazenamentoPendente: true,
      enviando: true,
      _localFile: file,
      _localUrl: URL.createObjectURL(file),
    }));
    setAnexos((prev) => [...prev, ...novosItens]);
    novosItens.forEach((item) => {
      tryPersistUploadedFile(item._localFile).then((res) => {
        setAnexos((prev) =>
          prev.map((a) =>
            a.id !== item.id
              ? a
              : {
                  ...a,
                  enviando: false,
                  driveFileId: res.ok ? res.driveFileId || null : null,
                  assetId: res.ok ? res.assetId || null : null,
                  armazenamentoPendente: !(
                    res.ok &&
                    (res.driveFileId || res.assetId)
                  ),
                  assetIssue: res.ok ? null : res.reason,
                },
          ),
        );
      });
    });
  }
  function handleRemove(id) {
    setAnexos(
      anexos.filter((a) => {
        if (a.id === id && a._localUrl) URL.revokeObjectURL(a._localUrl);
        return a.id !== id;
      }),
    );
  }
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "homolog-field" },
    /*#__PURE__*/ React.createElement(
      "label",
      null,
      "Anexos ",
      /*#__PURE__*/ React.createElement(
        "span",
        { className: "homolog-field-hint" },
        "(até ",
        HOMOLOGACAO_MAX_ANEXOS,
        " arquivos, ",
        formatBytes(HOMOLOGACAO_MAX_ANEXOS_BYTES),
        " no total — opcional)",
      ),
    ),
    /*#__PURE__*/ React.createElement(
      "p",
      { className: "homolog-bases-hint" },
      "Existe algum RFI, NDA, print de e-mail ou outro documento relevante para a homologação? Anexe aqui para manter todas as informações importantes reunidas na solicitação.",
    ),
    /*#__PURE__*/ React.createElement(
      "div",
      {
        className: "homolog-dropzone",
        onDragOver: (e) => e.preventDefault(),
        onDrop: (e) => {
          e.preventDefault();
          handleFiles(e.dataTransfer.files);
        },
        onClick: () => inputRef.current?.click(),
        role: "button",
        tabIndex: 0,
      },
      /*#__PURE__*/ React.createElement(FolderArchive, { size: 20 }),
      /*#__PURE__*/ React.createElement(
        "span",
        null,
        "Arraste arquivos aqui ou clique para selecionar",
      ),
      /*#__PURE__*/ React.createElement("input", {
        ref: inputRef,
        type: "file",
        multiple: true,
        hidden: true,
        onChange: (e) => {
          handleFiles(e.target.files);
          e.target.value = "";
        },
      }),
    ),
    anexos.length > 0 &&
      /*#__PURE__*/ React.createElement(
        "ul",
        { className: "homolog-anexos-list" },
        anexos.map((a) =>
          /*#__PURE__*/ React.createElement(
            "li",
            { key: a.id, className: "homolog-anexo-item" },
            /*#__PURE__*/ React.createElement(FileText, { size: 14 }),
            /*#__PURE__*/ React.createElement(
              "span",
              { className: "homolog-anexo-nome" },
              a.nome,
            ),
            /*#__PURE__*/ React.createElement(
              "span",
              { className: "homolog-anexo-tamanho" },
              formatBytes(a.tamanho),
            ),
            a.enviando &&
              /*#__PURE__*/ React.createElement(
                "span",
                { className: "homolog-anexo-tamanho", title: "Enviando para o repositório real..." },
                /*#__PURE__*/ React.createElement(Loader2, { size: 12 }),
                " enviando...",
              ),
            !a.enviando &&
              a.armazenamentoPendente &&
              /*#__PURE__*/ React.createElement(
                "span",
                {
                  className: "homolog-anexo-tamanho",
                  style: { color: "#b45309" },
                  title: assetIssueMessage(a.assetIssue),
                },
                /*#__PURE__*/ React.createElement(AlertTriangle, { size: 12 }),
                " não salvo",
              ),
            /*#__PURE__*/ React.createElement(
              "button",
              {
                type: "button",
                className: "icon-btn-dark",
                onClick: () => handleRemove(a.id),
                "aria-label": `Remover ${a.nome}`,
              },
              /*#__PURE__*/ React.createElement(X, { size: 14 }),
            ),
          ),
        ),
      ),
    anexos.length > 0 &&
      /*#__PURE__*/ React.createElement(
        "p",
        { className: "homolog-anexos-total" },
        anexos.length,
        " arquivo(s) · ",
        formatBytes(totalBytes),
        " no total",
      ),
  );
}
