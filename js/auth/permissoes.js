/* js/auth/permissoes.js — Permissões por perfil (Administrador / Comercial / Usuário). */
/* =========================================================================
   PERMISSÕES — 3 níveis de acesso (Administrador / Comercial / Usuário)
   ---------------------------------------------------------------------
   Pedido explícito da Iasmin, 2026-09-25. Fonte única de verdade: `can(user,
   chave)`. As 17 chaves abaixo são exatamente as linhas da matriz de
   permissões oficial que ela definiu — qualquer ponto do portal que
   precise decidir "esse perfil pode fazer X" chama `can()`, nunca mais uma
   comparação solta tipo `currentUser?.perfil === "admin"` (havia mais de
   10 pontos assim, espalhados, antes desta mudança).
   IMPORTANTE (limite real desta arquitetura, para ficar registrado): o
   portal roda inteiramente no navegador, publicado como Artifact — não há
   um servidor de autenticação próprio validando sessão a cada requisição
   (o único backend, o proxy do Google Drive, usa uma chave única
   compartilhada, não por usuário — ver comentário em index.js). `can()` é
   aplicado de forma consistente em TODA a lógica (não só em esconder
   botão), no mesmo nível de segurança em que o resto do portal já opera
   hoje — não é uma barreira de servidor inquebrável, porque esse servidor
   não existe. */ const PERMISSOES_POR_PERFIL =
  {
    admin: {
      consultarDocumentos: true,
      visualizarDocumentos: true,
      baixarDocumentos: true,
      editarDocumentos: true,
      excluirDocumentos: true,
      classificarDocumentos: true,
      sincronizarDrive: true,
      assistente: true,
      envioLote: true,
      homologacoes: true,
      homologacoesInterno: true,
      // Informações Financeiras (2026-10-05): visualizar a aba / operar (criar, anexar,
      // encaminhar, pendência, baixar modelo) / administrar (editar, status livre,
      // excluir, atualizar o modelo). "Consulta" = perfil "usuario".
      informacoesFinanceiras: true,
      informacoesLogisticas: true,
      viagensDespesas: true,
      crmComercial: true,
      financeiroOperar: true,
      financeiroAdmin: true,
      auditoria: true,
      acompanhamentoDocumental: true,
      atualizarDocumentos: true,
      gerenciarUsuarios: true,
      alterarPermissoes: true,
      configAdministrativa: true,
      alterarPropriaSenha: true,
      alterarPropriasPreferencias: true,
    },
    comercial: {
      consultarDocumentos: true,
      visualizarDocumentos: true,
      baixarDocumentos: true,
      editarDocumentos: false,
      excluirDocumentos: false,
      classificarDocumentos: false,
      sincronizarDrive: false,
      assistente: true,
      envioLote: true,
      homologacoes: true,
      homologacoesInterno: false,
      informacoesFinanceiras: true,
      informacoesLogisticas: true,
      viagensDespesas: true,
      crmComercial: true,
      financeiroOperar: true,
      financeiroAdmin: false,
      auditoria: false,
      acompanhamentoDocumental: false,
      atualizarDocumentos: false,
      gerenciarUsuarios: false,
      alterarPermissoes: false,
      configAdministrativa: false,
      alterarPropriaSenha: true,
      alterarPropriasPreferencias: true,
    },
    usuario: {
      consultarDocumentos: true,
      visualizarDocumentos: true,
      baixarDocumentos: true,
      editarDocumentos: false,
      excluirDocumentos: false,
      classificarDocumentos: false,
      sincronizarDrive: false,
      assistente: true,
      envioLote: true,
      homologacoes: false,
      homologacoesInterno: false,
      informacoesFinanceiras: true,
      informacoesLogisticas: true,
      viagensDespesas: true,
      crmComercial: false,
      financeiroOperar: false,
      financeiroAdmin: false,
      auditoria: false,
      acompanhamentoDocumental: false,
      atualizarDocumentos: false,
      gerenciarUsuarios: false,
      alterarPermissoes: false,
      configAdministrativa: false,
      alterarPropriaSenha: true,
      alterarPropriasPreferencias: true,
    },
  };
function can(user, chave) {
  const permissoes = user && PERMISSOES_POR_PERFIL[user.perfil];
  return !!(permissoes && permissoes[chave]);
}
