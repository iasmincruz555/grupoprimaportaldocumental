/* js/envio-lote/constantes-e-badges.js — Envio em Lote: constantes, status e badges. */
/* =========================================================================
   ENVIO DE DOCUMENTAÇÕES EM LOTE (2026-09-23) — aba própria e persistente,
   extraída do antigo modal efêmero EnvioDocumentacaoLoteModal (que vivia
   dentro de Homologação e não gravava nada no Firestore — fechar o modal
   descartava tudo). Reaproveita SEM MODIFICAR o motor de checklist/
   cruzamento já usado ali: gerarChecklistViaRegras,
   extractTextForResumoSolicitacao, tiposDistintosParaChecklist,
   textoPedeTodasAsBases, matchChecklistItemToCompany, buildResumoZipPlan,
   createDocumentPackageMultiBase, createZip, sanitizeClientNameForFilename,
   companyLabelFor, tryPersistUploadedFile (que ganhou um `opts.pasta`
   opcional — ver acima), logDocumentAction. Só adiciona o que faltava:
   persistência real (Firestore, coleção "batch_document_submissions"),
   upload de arquivos recebidos do cliente que ainda não existem no
   catálogo oficial, processamento em etapas de verdade (nunca uma barra de
   progresso decorativa) e histórico completo com auditoria.
   O botão antigo dentro de Homologação é removido só depois desta aba
   testada e funcionando (pedido explícito da Iasmin).
   ========================================================================= */
const LOTE_STATUS_META = {
  pendente: { label: "Pendente", className: "status-conferencia" },
  processando: { label: "Processando", className: "status-andamento" },
  concluido: { label: "Concluído", className: "status-ok" },
  com_pendencias: { label: "Com pendências", className: "status-conferencia" },
  erro: { label: "Com erro", className: "status-vencido" },
};
const LOTE_ITEM_STATUS_META = {
  solicitado: { label: "Solicitado", className: "status-conferencia" },
  recebido: { label: "Recebido", className: "status-ok" },
  em_processamento: { label: "Em processamento", className: "status-andamento" },
  conferido: { label: "Conferido", className: "status-ok" },
  pendente: { label: "Pendente", className: "status-vencido" },
  nao_aplicavel: { label: "Não aplicável", className: "status-cancelada" },
};
let loteSeq = 0;
function generateLoteId() {
  loteSeq += 1;
  return `lote-${Date.now().toString(36)}-${loteSeq}`;
}
const NOME_PASTA_ENVIO_LOTE_DRIVE = "ENVIO DE DOCUMENTAÇÕES EM LOTE";
/** pastaLoteParaSolicitacao: caminho de pastas dedicado a CADA solicitação
 *  (Cliente/ID da solicitação), passado como `pasta` para
 *  tryPersistUploadedFile — hierarquia confirmada com a Iasmin via
 *  AskUserQuestion em 2026-09-23. A raiz ("PORTAL DOCUMENTAL | GRUPOPRIMA")
 *  já é o DRIVE_FOLDER_ID configurado no backend — não entra aqui. */
function pastaLoteParaSolicitacao(cliente, id) {
  return `${NOME_PASTA_ENVIO_LOTE_DRIVE}/${cliente || "Cliente sem nome"}/${id}`;
}
/** loteItemParaMatch: adapta um item já persistido (campo `nome`) para o
 *  formato que matchChecklistItemToCompany espera (`descricaoOriginal`) —
 *  nenhuma lógica de cruzamento é duplicada, só um adaptador de campo. */
function loteItemParaMatch(item) {
  // Itens já salvos antes da correção de 2026-10-27 podem ter "Cartão CNPJ" gravado
  // para "Comprovante de inscrição estadual/municipal": reavalia o tipo pelo texto
  // do pedido quando ele NÃO sustenta "Cartão CNPJ" mas sustenta outro tipo.
  if (item.tipoSugerido === "Cartão CNPJ" && item.nome) {
    const tipos = detectRequestedTypes(item.nome);
    if (tipos.length > 0 && !tipos.some((t) => t.label === "Cartão CNPJ")) {
      item = { ...item, tipoSugerido: tipos[0].label };
    }
  }
  return {
    tipoSugerido: item.tipoSugerido,
    categoriaSugerida: item.categoriaSugerida,
    descricaoOriginal: item.nome,
  };
}
/** computeLoteStatusGeral: status GERAL da solicitação, sempre DERIVADO a
 *  partir de statusPorBase — nunca digitado à mão (mesma exigência da
 *  Iasmin de que usuário/data/hora são sempre automáticos vale para o
 *  status): nenhum par item×base resolvido ainda -> pendente; pelo menos
 *  um recebido/conferido/não aplicável mas ainda sobra algo solicitado/
 *  pendente/em processamento -> com_pendencias; tudo resolvido ->
 *  concluído. "processando" só existe como estado transitório, gravado no
 *  início de processarLote — nunca calculado aqui. */
function computeLoteStatusGeral(documentacoesSolicitadas) {
  const pares = [];
  (documentacoesSolicitadas || []).forEach((item) => {
    Object.values(item.statusPorBase || {}).forEach((st) => pares.push(st));
  });
  if (pares.length === 0) return "pendente";
  const resolvido = (st) => st === "recebido" || st === "conferido" || st === "nao_aplicavel";
  const algumResolvido = pares.some(resolvido);
  const algumPendente = pares.some((st) => !resolvido(st));
  if (!algumResolvido) return "pendente";
  if (algumPendente) return "com_pendencias";
  return "concluido";
}
function LoteStatusBadge({ status }) {
  const meta = LOTE_STATUS_META[status] || { label: status, className: "status-ok" };
  return React.createElement("span", { className: "status-badge " + meta.className }, meta.label);
}
function LoteItemStatusBadge({ status }) {
  const meta = LOTE_ITEM_STATUS_META[status] || { label: status, className: "status-ok" };
  return React.createElement("span", { className: "status-badge " + meta.className }, meta.label);
}
/** LoteItemStatusSelect: UM único controle pra ver e mudar o status de um
 *  item×base — antes existiam DOIS (o selo LoteItemStatusBadge mostrando o
 *  status, mais um <select> logo ao lado mostrando o MESMO status de novo,
 *  só pra permitir trocar). Reclamação direta da Iasmin (2026-09-23, com
 *  print): a lista ficava "muito extensa, grande e pouco estética" — a
 *  duplicação era uma das causas. Aqui o próprio <select> já é o selo
 *  colorido (herda as classes .status-badge + a cor do status atual). */
function LoteItemStatusSelect({ status, onChange }) {
  const meta = LOTE_ITEM_STATUS_META[status] || { label: status, className: "status-ok" };
  return React.createElement(
    "span",
    { className: "lote-status-select-wrap" },
    React.createElement(
      "select",
      {
        value: status,
        onChange: (e) => onChange(e.target.value),
        className: "lote-status-select status-badge " + meta.className,
      },
      Object.entries(LOTE_ITEM_STATUS_META).map(([k, m]) => React.createElement("option", { key: k, value: k }, m.label)),
    ),
    React.createElement(ChevronDown, { size: 10, className: "lote-status-select-caret" }),
  );
}
