/* js/servicos/auditoria.js — Registro de ações (auditoria) e usuário atual do portal. */
/* =========================================================================
   REGISTRO DE AÇÕES (Auditoria)
   ---------------------------------------------------------------------
   Cada ação relevante (login, visualização, download, geração de ZIP,
   comparação de versões, classificação de documento, sincronização) é
   registrada em `auditLog` (memória — cobre a sessão atual mesmo sem
   nenhuma capability disponível) E espelhada, de forma best-effort, na
   capability "db" (armazenamento persistente e compartilhado do próprio
   Artifact), quando ela estiver disponível — assim a Auditoria sobrevive a
   recarregamentos e é visível a quem mais tiver acesso ao portal. Se "db"
   não estiver disponível neste ambiente, a auditoria continua funcionando
   normalmente, apenas restrita à sessão atual — nunca falha silenciosamente
   nem finge estar persistindo. */ const CURRENT_USER_PLACEHOLDER =
  "Usuário do portal";
const auditLog = [];
/* Nome do usuário da sessão atual — atualizado pelo App a cada login/logout,
   para que cada entrada de auditoria já saia identificada com quem realizou
   a ação, sem precisar repassar o usuário por toda a árvore de componentes. */ let currentSessionUser =
  CURRENT_USER_PLACEHOLDER;
function setAuditSessionUser(nome) {
  currentSessionUser = nome || CURRENT_USER_PLACEHOLDER;
}
/* VISIBILIDADE POR CONSULTOR (2026-10-20): Envio de Documentações em Lote,
   Homologação e Atualização de Homologação — quem não é Administrador só vê
   as PRÓPRIAS solicitações/registros; só o perfil "admin" enxerga os de todos
   os consultores. Identificação do dono: e-mail (sem diferenciar maiúsculas)
   quando o registro tem e-mail; senão, o nome. Sem usuário logado, nada é
   visível (falha fechada).
   ATENÇÃO: o login do portal é feito no navegador e o backend identifica o
   portal por uma chave única (X-Portal-Key), não por usuário — então este
   filtro organiza o que cada pessoa VÊ na interface, mas não é uma barreira
   de segurança no servidor. */
let portalUsuarioAtual = null;
function definirUsuarioPortalAtual(u) {
  portalUsuarioAtual = u || null;
}
function usuarioEhAdminPortal(u) {
  return !!u && u.perfil === "admin";
}
function registroPertenceAoUsuario(responsavel, u) {
  if (!u || !responsavel) return false;
  const emR = String(responsavel.email || "").trim().toLowerCase();
  const emU = String(u.email || "").trim().toLowerCase();
  if (emR && emU) return emR === emU;
  const nmR = String(responsavel.nome || "").trim().toLowerCase();
  const nmU = String(u.nome || "").trim().toLowerCase();
  return !!nmR && nmR === nmU;
}
function registroVisivelAoUsuario(responsavel, u) {
  return usuarioEhAdminPortal(u) || registroPertenceAoUsuario(responsavel, u);
}
const AUDIT_ACTION_LABELS = {
  atualizou_documento: "Atualizou documento (nova versão)",
  login: "Login",
  logout: "Logout",
  visualizou_documento: "Visualizou documento",
  baixou_documento: "Baixou documento",
  gerou_zip: "Gerou ZIP",
  comparou_versoes: "Comparou versões",
  classificou_documento: "Classificou documento (conferência)",
  ignorou_conferencia: "Ignorou item da conferência",
  sincronizou_documentos: "Sincronizou com o Google Drive",
  excluiu_documento: "Excluiu documento",
  criou_homologacao: "Registrou homologação",
  alterou_status_homologacao: "Alterou status de homologação",
  revelou_credenciais_homologacao: "Revelou credenciais (homologação)",
  excluiu_homologacao: "Excluiu homologação",
  encaminhou_homologacao_termo_abertura: "Encaminhou cliente da homologação ao Termo de Abertura de Projeto",
  reabriu_homologacao: "Reabriu homologação",
  editou_homologacao: "Editou homologação",
  editou_homologacao_atualizacao: "Editou atualização de homologação",
  gerou_pasta_drive_homologacao: "Gerou pasta do cliente no Drive (homologação)",
  publicou_lote_pasta_drive_homologacao: "Publicou as documentações do lote na pasta do Drive da homologação",
  gerou_pasta_drive_homologacao_atualizacao: "Gerou pasta do cliente no Drive (atualização de homologação)",
  anexou_arquivo_resposta_homologacao: "Anexou arquivo de resposta (homologação)",
  marcou_arquivo_preenchido_homologacao: "Marcou arquivo do cliente como preenchido (homologação)",
  marcou_arquivo_preenchido_homologacao_atualizacao: "Marcou arquivo do cliente como preenchido (atualização de homologação)",
  // Aba "Atualização de Homologação" (2026-10-20): mesmas ações, sufixo
  // "_atualizacao" (ver homologAuditAction) — nunca misturadas com as de
  // novos clientes na auditoria.
  criou_homologacao_atualizacao: "Registrou atualização de homologação",
  alterou_status_homologacao_atualizacao: "Alterou status de atualização de homologação",
  revelou_credenciais_homologacao_atualizacao: "Revelou credenciais (atualização de homologação)",
  excluiu_homologacao_atualizacao: "Excluiu atualização de homologação",
  reabriu_homologacao_atualizacao: "Reabriu atualização de homologação",
  anexou_arquivo_resposta_homologacao_atualizacao: "Anexou arquivo de resposta (atualização de homologação)",
  solicitou_analise_clausulas: "Solicitou análise documental de cliente",
  gerou_pdf_analise_clausulas: "Gerou PDF da análise documental",
  excluiu_analise_clausulas: "Excluiu análise documental de cliente",
  criou_solicitacao_lote: "Criou solicitação de envio de documentações em lote",
  adicionou_documentacao_lote: "Adicionou documentação à solicitação em lote",
  upload_arquivo_lote: "Enviou arquivo recebido (envio em lote)",
  removeu_arquivo_lote: "Removeu arquivo recebido (envio em lote)",
  alterou_status_documentacao_lote: "Alterou status de documentação (envio em lote)",
  processou_lote: "Processou solicitação de envio em lote",
  gerou_zip_lote: "Gerou ZIP da solicitação em lote",
  baixou_zip_lote: "Baixou ZIP da solicitação em lote",
  concluiu_lote: "Concluiu solicitação de envio em lote",
  atualizou_solicitacao_lote: "Atualizou solicitação de envio em lote",
  excluiu_solicitacao_lote: "Excluiu solicitação de envio em lote",
  adicionou_arquivo_cliente_lote: "Adicionou arquivo(s) do cliente para preenchimento (envio em lote)",
  removeu_arquivo_cliente_lote: "Removeu arquivo do cliente (envio em lote)",
  classificou_solicitacao_lote: "Classificou solicitação de envio em lote (Homologação / Atualização)",
  registrou_lote_em_homologacao: "Registrou solicitação de envio em lote na área de Homologação",
  sincronizou_status_lote_homologacao: "Sincronizou o status do envio em lote com a Homologação",
  desvinculou_lote_homologacao: "Homologação vinculada removida (envio em lote desvinculado)",
  excluiu_homologacao_vinculada_lote: "Excluiu a Homologação vinculada junto com a solicitação em lote",
  // Migração automática de uma vez só (pedido da Iasmin, 2026-09-28) — ver
  // runReextracaoDataEmissaoVersaoUmaVez.
  reextraiu_dados_documentos_existentes:
    "Reextraiu automaticamente data de emissão/versão de documentos já indexados",
  // Novas ações — "Meu Perfil" e sistema de permissões (pedido da Iasmin,
  // 2026-09-25).
  trocou_senha: "Alterou a própria senha",
  cadastrou_propria_conta: "Criou a própria conta (autocadastro)",
  atualizou_preferencias: "Atualizou preferências",
  criou_usuario: "Criou usuário",
  autorizou_usuario: "Autorizou acesso de usuário",
  editou_usuario: "Editou usuário",
  alterou_perfil_usuario: "Alterou perfil de usuário",
  ativou_usuario: "Ativou usuário",
  desativou_usuario: "Desativou usuário",
  redefiniu_senha_usuario: "Redefiniu senha de usuário",
  excluiu_usuario: "Excluiu usuário",
  // Termo de Abertura de Projeto (antes "Informações Financeiras", 2026-10-05; renomeado em 2026-10-21).
  atualizou_etapa_termo_abertura: "Atualizou etapa do Termo de Abertura de Projeto",
  criou_solicitacao_financeira: "Criou solicitação de abertura de cliente",
  editou_solicitacao_financeira: "Editou solicitação de abertura de cliente",
  alterou_status_solicitacao_financeira: "Alterou status de solicitação de abertura de cliente",
  registrou_envio_financeiro: "Registrou envio do modelo (Termo de Abertura de Projeto) ao cliente",
  anexou_resposta_financeira: "Anexou resposta do cliente (Termo de Abertura de Projeto)",
  encaminhou_financeiro: "Registrou encaminhamento ao Financeiro",
  sinalizou_pendencia_financeira: "Sinalizou pendência (Termo de Abertura de Projeto)",
  resolveu_pendencia_financeira: "Resolveu pendência (Termo de Abertura de Projeto)",
  observacao_solicitacao_financeira: "Registrou observação (Termo de Abertura de Projeto)",
  visualizou_arquivo_financeiro: "Visualizou arquivo (Termo de Abertura de Projeto)",
  baixou_arquivo_financeiro: "Baixou arquivo (Termo de Abertura de Projeto)",
  baixou_modelo_financeiro: "Baixou modelo do Termo de Abertura de Projeto",
  excluiu_solicitacao_financeira: "Excluiu solicitação de abertura de cliente",
};
/** RESTDB_POLL_INTERVAL_MS: fora do Artifact não existe um canal de tempo
 *  real (onSnapshot de verdade) sem adicionar uma dependência nova
 *  (WebSocket/Firestore SDK no navegador) — então createRestDb() reconsulta
 *  a coleção neste intervalo. É uma simplificação deliberada e honesta:
 *  atualizações de outra aba/pessoa aparecem em até este tempo, nunca
 *  instantaneamente como dentro do Artifact. Curto o bastante para parecer
 *  vivo, longo o bastante para não sobrecarregar o backend. */ const RESTDB_POLL_INTERVAL_MS = 8000;
