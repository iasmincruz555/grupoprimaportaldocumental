/* js/homologacao/fluxos.js — Fluxos de homologação (novo cliente e atualização). */
/* =========================================================================
   HOMOLOGAÇÃO — DOIS FLUXOS (2026-10-20)
   A mesma coleção "homologacoes" guarda os dois processos, separados pelo
   campo `fluxo`:
     "homologacao" — entrada de NOVOS clientes (padrão; todo registro antigo,
                     sem o campo, é tratado assim — nenhuma migração).
     "atualizacao" — nova demanda documental de um cliente JÁ cadastrado
                     (certidão, licença, renovação, exigência nova...).
                     Guarda `clienteOrigemId` (id da homologação do cliente
                     no fluxo "homologacao") e `tipoAtualizacao`.
   Indicadores, filtros, listagens, consultas do assistente e auditoria
   usam sempre `homologacaoFluxoDe(item)`.
   ========================================================================= */
const RefreshCw = (p) =>
  /*#__PURE__*/ React.createElement(
    Icon,
    p,
    /*#__PURE__*/ React.createElement("path", { d: "M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" }),
    /*#__PURE__*/ React.createElement("path", { d: "M21 3v5h-5" }),
    /*#__PURE__*/ React.createElement("path", { d: "M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" }),
    /*#__PURE__*/ React.createElement("path", { d: "M8 16H3v5" }),
  );
/** GoogleDriveIcon: logotipo oficial do Google Drive (três cores). */
function GoogleDriveIcon({ size = 15 }) {
  const e = React.createElement;
  return e(
    "svg",
    { viewBox: "0 0 87.3 78", width: size, height: size, "aria-hidden": "true", focusable: "false", className: "gdrive-icon" },
    e("path", { d: "m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z", fill: "#0066da" }),
    e("path", { d: "m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0-1.2 4.5h27.5z", fill: "#00ac47" }),
    e("path", { d: "m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z", fill: "#ea4335" }),
    e("path", { d: "m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z", fill: "#00832d" }),
    e("path", { d: "m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z", fill: "#2684fc" }),
    e("path", { d: "m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z", fill: "#ffba00" }),
  );
}
/** isGoogleDriveLink: só marca como Drive quem realmente é do Google
 *  (drive.google.com / docs.google.com etc.) — o endereço salvo nunca é
 *  alterado, só decide qual ícone acompanha o "Abrir". */
function isGoogleDriveLink(url) {
  if (!url || typeof url !== "string") return false;
  try {
    const host = new URL(url.trim()).hostname.toLowerCase();
    return (
      host === "drive.google.com" ||
      host === "docs.google.com" ||
      host === "drive.usercontent.google.com" ||
      host.endsWith(".drive.google.com")
    );
  } catch (err) {
    return false;
  }
}
/** HomologacaoLinkCell: coluna "Link" das tabelas — "[ícone Drive] Abrir"
 *  quando o link é do Google Drive, "Abrir ›" para qualquer outro endereço
 *  e "—" quando não há link. Abre em nova aba; o clique nunca abre o
 *  detalhe da linha. */
function HomologacaoLinkCell({ link }) {
  const e = React.createElement;
  if (!link) return e("span", { className: "homolog-link-empty", "aria-label": "Sem link" }, "—");
  const drive = isGoogleDriveLink(link);
  return e(
    "a",
    {
      href: link,
      target: "_blank",
      rel: "noopener noreferrer",
      className: "homolog-link",
      title: drive ? "Abrir no Google Drive" : "Abrir link",
      onClick: (ev) => ev.stopPropagation(),
    },
    drive ? e(GoogleDriveIcon, { size: 15 }) : null,
    e("span", null, "Abrir"),
    drive ? null : e(ChevronRight, { size: 13 }),
  );
}
const HOMOLOGACAO_FLUXOS = {
  homologacao: {
    key: "homologacao",
    tab: "Homologação",
    titulo: "Homologação",
    descricao: "Cadastro e acompanhamento de novos clientes.",
    botao: "Solicite sua homologação!",
    vazio: "Nenhuma homologação encontrada para os filtros selecionados.",
    voltar: "Voltar às homologações",
    tag: "HOMOLOGAÇÃO",
  },
  atualizacao: {
    key: "atualizacao",
    tab: "Atualização de Homologação",
    tabCurta: "Atualização",
    titulo: "Atualização de Homologação",
    descricao: "Novas demandas documentais de clientes já cadastrados.",
    botao: "Solicite uma atualização!",
    vazio: "Nenhuma atualização encontrada para os filtros selecionados.",
    voltar: "Voltar às atualizações",
    tag: "ATUALIZAÇÃO DE HOMOLOGAÇÃO",
  },
};
const HOMOLOGACAO_TIPOS_ATUALIZACAO = [
  "Atualização de documentação",
  "Novo formulário",
  "Outros",
];
/** Tipos antigos (cadastrados antes da simplificação) continuam aparecendo
 *  em registros existentes, edição e filtro, sem entrar na lista de novas opções. */
function homologacaoTiposComLegado(extras) {
  const lista = [...HOMOLOGACAO_TIPOS_ATUALIZACAO];
  (extras || []).forEach((t) => {
    if (t && !lista.includes(t)) lista.push(t);
  });
  return lista;
}
function homologacaoFluxoDe(item) {
  return item && item.fluxo === "atualizacao" ? "atualizacao" : "homologacao";
}
/** homologAuditAction: nome da ação de auditoria do fluxo correto. */
function homologAuditAction(fluxo, base) {
  return fluxo === "atualizacao" ? base + "_atualizacao" : base;
}
/** clientesHomologadosDe: clientes que já existem no fluxo "Homologação"
 *  (sem duplicar o nome; ignora canceladas). Cada cliente aponta para o
 *  registro mais recente dele — é o vínculo `clienteOrigemId` das
 *  atualizações. */
function clientesHomologadosDe(items) {
  const porNome = new Map();
  (items || []).forEach((it) => {
    if (homologacaoFluxoDe(it) !== "homologacao" || it.status === "cancelada") return;
    const chave = normalize(it.cliente || "");
    if (!chave) return;
    const atual = porNome.get(chave);
    if (!atual || String(it.dataSolicitacao) > String(atual.dataSolicitacao)) porNome.set(chave, it);
  });
  return [...porNome.values()]
    .map((it) => ({ id: it.id, nome: it.cliente, status: it.status }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

