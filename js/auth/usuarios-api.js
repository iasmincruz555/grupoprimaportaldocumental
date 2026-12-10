/* js/auth/usuarios-api.js — API de usuários (lista, cria, edita, autoriza, exclui) via servidor. */
/* =========================================================================
   Usuários — tudo passa pelo servidor (/api/usuarios, /api/auth/*). Só o
   Administrador lista/cria/edita/autoriza/exclui outros usuários; a própria
   pessoa só altera a própria senha e as próprias preferências.
   ========================================================================= */
async function listUsersDb() {
  try {
    const { json } = await chamarAuth("/api/usuarios", { method: "GET" });
    return json.ok ? json.usuarios || [] : [];
  } catch (e) {
    return [];
  }
}
/** listarResponsaveisCrm: quem pode ser responsável por um negócio do CRM (Administrador e Comercial ativos).
 *  Vale para os dois perfis — o consultor também precisa dela para transferir um negócio. */
async function listarResponsaveisCrm() {
  try {
    const { json } = await chamarAuth("/api/crm/responsaveis", { method: "GET" });
    return json.ok ? json.usuarios || [] : [];
  } catch (e) {
    return [];
  }
}
/** fetchMeuRegistro: dados da própria pessoa (Meu Perfil) — vale para qualquer perfil. */
async function fetchMeuRegistro() {
  try {
    const { json } = await chamarAuth("/api/usuarios/eu", { method: "GET" });
    return json.ok ? json.usuario : null;
  } catch (e) {
    return null;
  }
}
async function acaoUsuarioAdmin(caminho, method, body, msgErro) {
  try {
    const { json } = await chamarAuth(caminho, { method, body });
    if (json.ok) return { ok: true, usuario: json.usuario };
    return { ok: false, message: json.message || json.erro || msgErro };
  } catch (e) {
    return { ok: false, message: msgErro };
  }
}
function criarUsuarioAdmin({ nome, email, perfil }) {
  return acaoUsuarioAdmin("/api/usuarios", "POST", { nome, email, perfil }, "Não foi possível criar o usuário agora.");
}
function editarUsuarioAdmin(id, patch) {
  return acaoUsuarioAdmin(`/api/usuarios/${encodeURIComponent(id)}`, "PUT", patch, "Não foi possível salvar as alterações agora.");
}
function autorizarUsuarioAdmin(id, perfil) {
  return acaoUsuarioAdmin(`/api/usuarios/${encodeURIComponent(id)}/autorizar`, "POST", { perfil }, "Não foi possível autorizar o acesso agora.");
}
function redefinirSenhaUsuarioAdmin(id) {
  return acaoUsuarioAdmin(`/api/usuarios/${encodeURIComponent(id)}/redefinir-senha`, "POST", {}, "Não foi possível redefinir a senha agora.");
}
function excluirUsuarioAdmin(id) {
  return acaoUsuarioAdmin(`/api/usuarios/${encodeURIComponent(id)}`, "DELETE", undefined, "Não foi possível excluir o usuário agora.");
}
/** salvarPreferenciasProprias: preferências da própria pessoa (tema, notificações). */
async function salvarPreferenciasProprias(preferencias) {
  try {
    const { json } = await chamarAuth("/api/auth/preferencias", { method: "PUT", body: { preferencias } });
    return !!json.ok;
  } catch (e) {
    return false;
  }
}
/** ehArquivoPreenchimentoLegadoTexto: versões antigas guardavam o texto do cliente como um "arquivo"
 *  (Informações do cliente.txt) em Arquivos para preenchimento. Hoje o texto é só o campo "Texto de resposta". */
function ehArquivoPreenchimentoLegadoTexto(a) {
  return !!a && a.tipoItem === "texto" || /^informa[cç][õo]es do cliente\.txt$/i.test(String(a?.nome || "").trim());
}
/** prepararZipDoLoteParaEmail: o ZIP das documentações MAIS RECENTE do Envio em Lote, exatamente como foi gerado
 *  (o mesmo arquivo que se baixa no lote), vira o anexo "documentações" do e-mail de conclusão. Usa o arquivo já
 *  salvo no Drive (driveFileId); se o ZIP só existir fora do Drive, copia para a pasta de resposta antes.
 *  Devolve { ok, docs: [{ nome, driveFileId, tamanho, tipo }], erro }. */
async function prepararZipDoLoteParaEmail(registro, lote) {
  try {
    const zips = lote.versoesZip || [];
    if (zips.length === 0) return { ok: true, docs: [] };
    const ultima = zips[zips.length - 1];
    const nome = ultima.zipFileName || `Documentações v${ultima.versao || zips.length}.zip`;
    let driveFileId = ultima.driveFileId || null;
    let tamanho = ultima.tamanho || 0;
    if (!driveFileId) {
      const { bytes } = await fetchDocumentFile({
        id: `zip-${lote.id}-${ultima.versao}`,
        tipo: nome,
        arquivo: { driveFileId: null, assetId: ultima.assetId || null, mimeType: "application/zip", nomeOriginal: nome },
      });
      const r = await tryPersistUploadedFile(new File([bytes], nome, { type: "application/zip" }), {
        pasta: pastaHomologacaoResposta(registro.cliente, registro.id, registro.consultor),
      });
      driveFileId = r && r.ok ? r.driveFileId || null : null;
      tamanho = bytes.length;
    }
    if (!driveFileId) return { ok: false, erro: `Não foi possível preparar o ZIP “${nome}” para o e-mail.` };
    return { ok: true, docs: [{ nome, driveFileId, tamanho, tipo: "application/zip" }] };
  } catch (e) {
    return { ok: false, erro: `Não foi possível preparar o ZIP das documentações do lote${e && e.message ? ` (${e.message})` : ""}.` };
  }
}
/** enviarConclusaoHomologacao: envia o e-mail de conclusão e ESPERA a confirmação do backend (diferente do
 *  notificarHomologacao, "fire-and-forget"). A homologação só vira "Concluída" depois de { ok: true }.
 *  Devolve { ok, message }. Nunca lança. */
async function enviarConclusaoHomologacao(item) {
  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 120000) : null;
  try {
    const resp = await fetch(`${DRIVE_PROXY_URL}/api/homologacao/notify`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Portal-Key": DRIVE_PROXY_KEY },
      signal: ctrl ? ctrl.signal : undefined,
      body: JSON.stringify({
        tipo: "concluida",
        homologacaoId: item?.id,
        cliente: item?.cliente,
        consultor: item?.consultor,
        status: "concluida",
        dataSolicitacao: item?.dataSolicitacao,
        dataConclusao: item?.dataConclusao,
        bases: item?.bases,
        fluxo: item?.fluxo === "atualizacao" ? "atualizacao" : "homologacao",
        tipoAtualizacao: item?.tipoAtualizacao,
        textoResposta: String(item?.textoResposta || "").trim() || undefined,
        // B. arquivos de resposta (preenchidos pela Grupoprima)
        anexosResposta: (item?.anexosResposta || []).map((a) => ({ nome: a.nome, driveFileId: a.driveFileId || null, tamanho: a.tamanho, tipo: a.tipo })),
        // A. ZIP das documentações do Envio em Lote, como foi gerado
        anexosLote: (item?.anexosLote || []).map((a) => ({ nome: a.nome, driveFileId: a.driveFileId || null, tamanho: a.tamanho, tipo: a.tipo })),
      }),
    });
    let json = null;
    try {
      json = await resp.json();
    } catch (e) {
      json = null;
    }
    if (resp.ok && json && json.ok === true) return { ok: true };
    return { ok: false, message: (json && (json.message || json.erro)) || `O servidor respondeu com erro (${resp.status}).` };
  } catch (e) {
    return {
      ok: false,
      message: e && e.name === "AbortError" ? "O envio demorou mais do que o esperado." : "Não foi possível falar com o servidor de e-mail agora.",
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
/** notificarHomologacao: dispara o e-mail de notificação de Homologação
 *  (POST /api/homologacao/notify, ver index.js) em "fire-and-forget" — o
 *  mesmo estilo de registrarAcessoUsuario acima: nunca aguardado de um jeito
 *  que trave a tela, e uma falha (rede, e-mail não configurado no servidor
 *  etc.) nunca impede salvar/atualizar a homologação de verdade.
 *  `tipo`: "nova_solicitacao" (avisa os admins ativos) | "em_andamento" |
 *  "concluida" (avisam consultor.email da própria homologação). NUNCA
 *  chamada para "cancelada" — não foi pedido. */
function notificarHomologacao(tipo, item) {
  fetch(`${DRIVE_PROXY_URL}/api/homologacao/notify`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Portal-Key": DRIVE_PROXY_KEY },
    body: JSON.stringify({
      tipo,
      homologacaoId: item?.id,
      cliente: item?.cliente,
      consultor: item?.consultor,
      status: item?.status,
      dataSolicitacao: item?.dataSolicitacao,
      dataConclusao: item?.dataConclusao,
      bases: item?.bases,
      // fluxo/tipoAtualizacao (2026-10-20): só ajustam o texto do e-mail
      // (backend retrocompatível: sem eles, o e-mail é o de sempre).
      fluxo: item?.fluxo === "atualizacao" ? "atualizacao" : "homologacao",
      tipoAtualizacao: item?.tipoAtualizacao,
      // anexosResposta (2026-10-01, pedido explícito da Iasmin): só nos
      // e-mails de "concluida" o backend anexa de verdade esses arquivos
      // (ver /api/homologacao/notify em index.js) — manda só os campos que
      // o backend precisa pra baixar do Drive, nunca o objeto inteiro
      // (nunca _localFile/_localUrl, que não existem mais depois que o
      // upload real termina, nem enviadoPor/enviadoEm, irrelevantes aqui).
      // IMPORTANTE (corrigido em 2026-10-01, depois da Iasmin reportar que
      // anexos não chegaram num e-mail de verdade): manda TODOS os
      // anexosResposta aqui, mesmo os que não têm driveFileId (upload
      // ainda pendente/falhou) — antes esse filtro acontecia aqui no
      // frontend, então um anexo sem driveFileId nunca nem chegava a ser
      // visto pelo backend, e o e-mail saía em silêncio, sem anexo e sem
      // nenhum aviso. Agora é o backend quem decide o que consegue
      // realmente anexar, e lista no corpo do e-mail qualquer um que não
      // conseguiu — nunca mais some sem explicação nenhuma.
      // textoResposta (2026-11-26): texto de resposta escrito na Homologação; só vai no e-mail de "concluida".
      textoResposta: tipo === "concluida" ? String(item?.textoResposta || "").trim() || undefined : undefined,
      anexosResposta:
        tipo === "concluida"
          ? (item?.anexosResposta || []).map((a) => ({
              nome: a.nome,
              driveFileId: a.driveFileId || null,
              tamanho: a.tamanho,
              tipo: a.tipo,
            }))
          : undefined,
    }),
  }).catch(() => {});
}
/** enviarEmailEncaminhamentoFinanceiro (2026-10-09, pedido da Iasmin): na
 *  etapa "Encaminhar ao Financeiro" o portal agora ENVIA o e-mail (antes só
 *  registrava). Mesma lógica de notificarHomologacao: chamada ao backend
 *  (POST /api/financeiro/encaminhar-email) depois que o encaminhamento já foi
 *  salvo — uma falha de envio nunca desfaz o registro, só avisa. O 1º e-mail
 *  do campo vai como destinatário e os demais (depois do ";") em cópia; as
 *  observações vão no corpo; o arquivo da versão da resposta encaminhada vai
 *  em anexo (o backend baixa do Drive). Devolve { ok, message? }. */
function finMontarPayloadEncaminhamentoEmail(item, usuario) {
  const encs = (item && item.encaminhamentos) || [];
  const enc = encs[encs.length - 1];
  if (!enc) return null;
  const resposta = ((item && item.respostas) || []).find((r) => r.versao === enc.versaoResposta);
  const arq = resposta && resposta.arquivo;
  return {
    cliente: item.cliente,
    consultor: item.consultor,
    emailCliente: item.emailCliente,
    emailsFinanceiro: enc.email,
    dataEncaminhamento: enc.data,
    versaoResposta: enc.versaoResposta,
    observacoes: enc.observacoes || "",
    encaminhadoPor: enc.encaminhadoPor,
    remetente: usuario ? { nome: usuario.nome, email: usuario.email } : undefined,
    anexo: arq
      ? { nome: arq.nome, driveFileId: arq.driveFileId || null, tamanho: arq.tamanho, tipo: arq.tipo }
      : undefined,
  };
}
async function enviarEmailEncaminhamentoFinanceiro(item, usuario) {
  const payload = finMontarPayloadEncaminhamentoEmail(item, usuario);
  if (!payload) return { ok: false, message: "Encaminhamento não encontrado." };
  try {
    const res = await fetch(`${DRIVE_PROXY_URL}/api/financeiro/encaminhar-email`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Portal-Key": DRIVE_PROXY_KEY },
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch (e) {
    return { ok: false, message: "Não foi possível enviar o e-mail agora." };
  }
}
/* Requisito mínimo de segurança da nova senha (item 9 do pedido: "atender
   ao requisito mínimo de segurança definido pelo sistema") — definido aqui
   como regra única, usada tanto no primeiro acesso quanto na troca de
   senha normal e na criação de usuário pelo Administrador. */ const REQUISITO_SENHA_MSG =
  "A nova senha deve ter pelo menos 6 caracteres, incluindo ao menos 1 letra e 1 número.";
function senhaAtendeRequisitoMinimo(senha) {
  const s = String(senha || "");
  return s.length >= 6 && /[a-zA-Z]/.test(s) && /[0-9]/.test(s);
}
/** trocarSenhaUsuario: valida e troca a senha NO SERVIDOR
 *  (POST /api/auth/alterar-senha). `senhaAtual` é conferida pelo servidor;
 *  no primeiro acesso (senha inicial) o servidor dispensa — a pessoa acabou
 *  de digitá-la para entrar. Retorna { ok, message? }. */ async function trocarSenhaUsuario(
  userId,
  novaSenha,
  senhaAtual,
) {
  if (!novaSenha)
    return { ok: false, message: "Informe a nova senha." };
  if (!senhaAtendeRequisitoMinimo(novaSenha))
    return { ok: false, message: REQUISITO_SENHA_MSG };
  try {
    const { json } = await chamarAuth("/api/auth/alterar-senha", {
      body: { novaSenha, senhaAtual },
    });
    if (json.ok) return { ok: true };
    return {
      ok: false,
      message: json.message || "Não foi possível alterar a senha. Verifique os dados informados.",
    };
  } catch (e) {
    return {
      ok: false,
      message: "Não foi possível alterar a senha. Verifique os dados informados.",
    };
  }
}
/* Sessão persistida no navegador (pedido explícito da Iasmin, 2026-09-18):
   antes, um simples F5 derrubava o login (o estado `authenticated` vivia só
   em memória) e obrigava a refazer a autenticação. Guardamos apenas o
   objeto `user` já retornado por authenticate() (nome/e-mail/perfil — nunca
   a senha) no localStorage, e restauramos essa sessão ao carregar a página.
   Não expira sozinha por tempo: só termina quando a própria usuária clica
   em "Sair" (ver handleLogout). Leitura/escrita falhando (ex.: modo
   privado do navegador, quota estourada) nunca quebra o login — o portal
   simplesmente segue funcionando sem persistir entre recarregamentos. */ const PORTAL_SESSION_STORAGE_KEY =
  "grupoprima_portal_session";
function loadPortalSession() {
  try {
    const raw = localStorage.getItem(PORTAL_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    // Sem token de sessão (ex.: sessão guardada antes desta versão) não há login válido.
    return parsed && parsed.email && getPortalSessionToken() ? parsed : null;
  } catch (e) {
    return null;
  }
}
function savePortalSession(user) {
  try {
    if (user) {
      localStorage.setItem(PORTAL_SESSION_STORAGE_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(PORTAL_SESSION_STORAGE_KEY);
    }
  } catch (e) {
    // localStorage indisponível — segue sem persistir, sem quebrar o login/logout
  }
}
/* Modo noturno (pedido explícito da Iasmin, 2026-09-24; ampliado em
   2026-09-25 com a opção "Automático" em Meu Perfil → Preferências): botão
   manual na barra lateral continua controlando o tema diretamente — nunca
   acompanhava automaticamente o sistema/navegador, e isso não muda pra
   quem nunca mexeu na preferência (o padrão salvo continua sendo o tema
   atual, "light", exatamente como antes). "Automático" é uma opção NOVA
   que a usuária escolhe explicitamente em Meu Perfil; só a partir daí o
   portal passa a seguir `prefers-color-scheme` do sistema. A escolha é
   guardada no navegador (mesmo padrão de PORTAL_SESSION_STORAGE_KEY
   acima) e persiste entre recarregamentos; leitura/escrita falhando nunca
   quebra o portal, só não lembra a preferência entre sessões. */ const PORTAL_THEME_STORAGE_KEY =
  "grupoprima_portal_tema";
/** Barra lateral recolhida: só muda quando a pessoa arrasta a borda da barra com o mouse;
 *  a escolha fica guardada no navegador (falha de leitura/escrita nunca quebra o portal). */
const PORTAL_SIDEBAR_STORAGE_KEY = "grupoprima_portal_sidebar_recolhida";
function loadPortalSidebarRecolhida() {
  try {
    return localStorage.getItem(PORTAL_SIDEBAR_STORAGE_KEY) === "1";
  } catch (e) {
    return false;
  }
}
function savePortalSidebarRecolhida(recolhida) {
  try {
    localStorage.setItem(PORTAL_SIDEBAR_STORAGE_KEY, recolhida ? "1" : "0");
  } catch (e) {}
}
function loadPortalTheme() {
  try {
    const raw = localStorage.getItem(PORTAL_THEME_STORAGE_KEY);
    return raw === "dark" || raw === "auto" ? raw : "light";
  } catch (e) {
    return "light";
  }
}
function savePortalTheme(theme) {
  try {
    localStorage.setItem(PORTAL_THEME_STORAGE_KEY, theme);
  } catch (e) {
    // localStorage indisponível — segue sem persistir, sem quebrar o portal
  }
}
