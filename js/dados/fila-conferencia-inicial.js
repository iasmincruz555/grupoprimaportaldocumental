/* js/dados/fila-conferencia-inicial.js — Documentos do Drive pendentes de conferência (carga inicial). */
/* =========================================================================
   FILA DE CONFERÊNCIA — documentos localizados na pasta oficial do Drive
   que NÃO puderam ser vinculados com segurança a nenhuma empresa
   cadastrada acima. Nunca são atribuídos "no chute" a uma filial: ficam
   aqui até um administrador confirmar o vínculo (ou descartar), na tela
   "Necessita de conferência". A sincronização (`syncWithDrive`, mais
   abaixo) acrescenta a este mesmo formato qualquer arquivo novo que ela
   não conseguir classificar com confiança.
   ========================================================================= */ const CONFERENCE_QUEUE_SEED =
  [];
// Cores via variável CSS (não hex fixo) de propósito — pedido explícito da
// Iasmin, 2026-09-24 (modo noturno): StatusPill aplica `color`/`background`
// como estilo INLINE a partir daqui, então só uma referência var(--pill-...)
// consegue mudar de tom junto com o tema (um hex/rgba literal aqui nunca
// reagiria à troca de tema, já que estilo inline vence qualquer CSS).
const STATUS_META = {
  valido: {
    label: "Válido",
    color: "var(--pill-valido-fg)",
    bg: "var(--pill-valido-bg)",
  },
  proximo: {
    label: "Próximo do vencimento",
    color: "var(--pill-proximo-fg)",
    bg: "var(--pill-proximo-bg)",
  },
  vencido: {
    label: "Vencido",
    color: "var(--pill-vencido-fg)",
    bg: "var(--pill-vencido-bg)",
  },
  nao_identificado: {
    label: "Não identificado",
    color: "var(--pill-naoident-fg)",
    bg: "var(--pill-naoident-bg)",
  },
  sem_vencimento: {
    label: "Sem vencimento",
    color: "var(--pill-semvenc-fg)",
    bg: "var(--pill-semvenc-bg)",
  },
};
