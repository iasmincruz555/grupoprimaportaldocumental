/* js/servicos/sessao.js — Sessão do portal: login conferido no servidor, token e cabeçalho de sessão. */
/* =========================================================================
   SESSÃO DO PORTAL (2026-11) — o login agora é conferido no SERVIDOR
   (POST /api/auth/login) e devolve um token assinado. Este token vai no
   cabeçalho X-Portal-Session de TODA chamada ao backend (o fetch abaixo
   faz isso sozinho, para nenhuma tela precisar saber disso). O servidor é
   quem decide: sessão válida, usuário ativo/autorizado e dono do registro.
   O que a interface esconde é só conveniência — a barreira é o servidor.
   ========================================================================= */
const PORTAL_TOKEN_STORAGE_KEY = "grupoprima_portal_token";
const PORTAL_ATIVIDADE_STORAGE_KEY = "grupoprima_portal_atividade";
const PORTAL_INATIVIDADE_LIMITE_MS = 30 * 60 * 1000; // logout após 30 min SEM atividade real
const PORTAL_INATIVIDADE_AVISO_MS = 2 * 60 * 1000; // aviso nos 2 min finais
const MSG_ACESSO_PENDENTE =
  "Seu cadastro foi realizado com sucesso e está aguardando autorização de acesso. Para liberar sua utilização da plataforma, entre em contato com o administrador responsável e informe que seu cadastro foi concluído.";
let portalSessionToken = null;
try {
  portalSessionToken = localStorage.getItem(PORTAL_TOKEN_STORAGE_KEY) || null;
} catch (e) {
  portalSessionToken = null;
}
function getPortalSessionToken() {
  return portalSessionToken;
}
function definirTokenSessaoPortal(token) {
  portalSessionToken = token || null;
  try {
    if (token) localStorage.setItem(PORTAL_TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(PORTAL_TOKEN_STORAGE_KEY);
  } catch (e) {
    /* sem localStorage: a sessão vale só nesta aba */
  }
}
/* fetch com sessão: acrescenta X-Portal-Session nas chamadas ao backend do
   portal e avisa o App (evento) quando o servidor encerra a sessão
   (inatividade, acesso desativado) ou quando o cadastro volta a ficar
   pendente. Chamadas a outros domínios passam intactas. */
(function instalarFetchComSessao() {
  if (typeof window === "undefined" || typeof window.fetch !== "function" || window.__portalFetchComSessao) return;
  window.__portalFetchComSessao = true;
  const fetchOriginal = window.fetch.bind(window);
  window.fetch = function fetchComSessao(input, init) {
    let url = "";
    try {
      url = typeof input === "string" ? input : (input && input.url) || String(input || "");
    } catch (e) {
      url = "";
    }
    const doBackend = !!DRIVE_PROXY_URL && url.indexOf(DRIVE_PROXY_URL) === 0;
    const tokenEnviado = doBackend ? portalSessionToken : null;
    let initFinal = init;
    if (tokenEnviado) {
      try {
        const h = new Headers((init && init.headers) || (typeof input !== "string" && input && input.headers) || undefined);
        if (!h.has("X-Portal-Session")) h.set("X-Portal-Session", tokenEnviado);
        initFinal = { ...(init || {}), headers: h };
      } catch (e) {
        initFinal = init;
      }
    }
    const promessa = fetchOriginal(input, initFinal);
    if (!doBackend) return promessa;
    return promessa.then((resp) => {
      if ((resp.status === 401 || resp.status === 403) && tokenEnviado && tokenEnviado === portalSessionToken) {
        resp
          .clone()
          .json()
          .then((j) => {
            const codigo = j && j.codigo;
            if (codigo === "sessao_invalida" || codigo === "sessao_expirada" || codigo === "acesso_desativado" || codigo === "aguardando_autorizacao") {
              window.dispatchEvent(new CustomEvent("portal:sessao-encerrada", { detail: { codigo } }));
            }
          })
          .catch(() => {});
      }
      return resp;
    });
  };
})();
function registrarAtividadeCompartilhada(ts) {
  try {
    localStorage.setItem(PORTAL_ATIVIDADE_STORAGE_KEY, String(ts));
  } catch (e) {
    /* ignora */
  }
}
function lerAtividadeCompartilhada() {
  try {
    const v = Number(localStorage.getItem(PORTAL_ATIVIDADE_STORAGE_KEY));
    return Number.isFinite(v) && v > 0 ? v : 0;
  } catch (e) {
    return 0;
  }
}

/** Login com Google (2026-09-29, pedido da Iasmin) — ADICIONAL ao login por
 *  e-mail/senha, nunca substitui. Client ID OAuth tipo "Web application",
 *  criado no Console do Google Cloud (ver NOTAS DE DEPLOY em index.js,
 *  passo 5). Enquanto for o placeholder abaixo, o botão "Entrar com
 *  Google" fica oculto — nunca quebra a tela de quem ainda não configurou. */
const GOOGLE_OAUTH_CLIENT_ID =
  "COLE_AQUI_O_CLIENT_ID_DO_GOOGLE.apps.googleusercontent.com";
const GOOGLE_OAUTH_CONFIGURADO =
  !!GOOGLE_OAUTH_CLIENT_ID && !GOOGLE_OAUTH_CLIENT_ID.startsWith("COLE_AQUI");
/** parseDateBR: converte "DD/MM/AAAA" em timestamp; retorna 0 se não reconhecer. */ function parseDateBR(
  s,
) {
  const m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(s || "");
  if (!m) return 0;
  return new Date(`${m[3]}-${m[2]}-${m[1]}`).getTime();
}
/** docSortValue: extrai um número de versão comparável a partir de `versao`
 *  (aceita "23", "3/3 — mais recente", "10.1" etc.). Não assume formato fixo. */ function docSortValue(
  d,
) {
  const m = /^(\d+(?:\.\d+)?)/.exec((d.versao || "").trim());
  if (m) return parseFloat(m[1]);
  return null;
}
/** sortDocumentsByVersion: ordena do mais recente para o mais antigo, NUNCA
 *  alfabeticamente. Ordem de prioridade EXPLÍCITA (item 19 da nova
 *  arquitetura — nunca outra ordem, nem um critério só porque "parece"
 *  funcionar num caso específico):
 *   1) data de emissão (`emissao`);
 *   2) data de assinatura/vigência — hoje representada por `validade`, a
 *      única segunda data real do modelo (nenhuma data é inventada quando
 *      o documento não tem uma);
 *   3) número de versão/ordem (ex.: "15ª Alteração" > "14ª Alteração") —
 *      decide quando as duas datas acima estão ausentes ou empatadas, o
 *      caso mais comum hoje (a maioria dos documentos ainda não tem data
 *      de emissão extraída automaticamente);
 *   4) qualquer outra data disponível (mantido pelo desempate de `emissao`
 *      acima, que já cobre isso — não há um terceiro campo de data no
 *      modelo atual além de `emissao`/`validade`);
 *   5) como último recurso, quando NENHUM critério anterior desempata, o
 *      timestamp de quando o registro foi confirmado no portal
 *      (`confirmadoEm`) — o mais próximo que o portal tem de um "mtime de
 *      arquivo" real, já que não existe backend de armazenamento com
 *      metadados de arquivo. Documentos estáticos antigos sem
 *      `confirmadoEm` simplesmente não desempatam por aqui (mantêm a
 *      ordem relativa anterior), nunca um valor inventado.
 *  Esta é a ÚNICA função de ordenação de documentos do portal — reutilizada
 *  em toda a exibição/lista/busca/ZIP, para não duplicar a lógica em cada
 *  tela.
 *
 *  Exceção deliberada (pedido da Iasmin, 2026-09-15): "contratos_sociais"
 *  prioriza o número da alteração (23ª → 1ª) sobre emissao/validade. Motivo:
 *  a maioria das alterações contratuais não tem data de emissão extraída
 *  automaticamente, então misturar documentos com e sem data embaralhava a
 *  ordem (ex.: a 5ª Alteração, sem data, pulava pra depois da 20ª só porque
 *  a 20ª tinha uma data reconhecida) — o número da alteração já é, por si
 *  só, um identificador de ordem cronológica mais confiável que datas
 *  parcialmente extraídas, e dois itens numerados NUNCA são comparados por
 *  data (só pelo número).
 *  Revisão (pedido da Iasmin, 2026-09-17: "a organização precisa estar
 *  coerente com a realidade"): Consolidação, Distrato e Requerimento de
 *  Empresário fazem parte da MESMA linha do tempo (docFamilyFor) mas nunca
 *  recebem um número de alteração (extractVersaoLabel não numera esses
 *  subtipos) — antes, isso jogava TODOS eles para o fim da lista, como se
 *  fossem sempre os mais antigos, mesmo quando a data de emissão real
 *  mostra que um deles é, na verdade, o documento mais recente da empresa
 *  (uma Consolidação, por natureza, normalmente sucede a última alteração
 *  que ela consolida). Agora, quando pelo menos um dos dois lados não tem
 *  número, a emissão real (quando reconhecida nos dois) decide a posição —
 *  só cai para "numerado sempre antes de não-numerado" quando a data
 *  também não ajuda a desempatar, preservando a garantia original de
 *  2026-09-15 (23ª → 1ª nunca embaralhada por data ausente/parcial) para
 *  os pares onde isso de fato se aplicava. */ function sortDocumentsByVersion(
  docs,
) {
  return [...docs].sort((a, b) => {
    // Controle explícito de versão vigente (atualização de documento): uma versão já
    // substituída nunca fica à frente da que a substituiu, qualquer que seja a emissão.
    const subA = a.substituidoPorId ? 1 : 0;
    const subB = b.substituidoPorId ? 1 : 0;
    if (subA !== subB) return subA - subB;
    const isContratoSocial =
      a.categoria === "contratos_sociais" && b.categoria === "contratos_sociais";
    if (!isContratoSocial) {
      const ea = parseDateBR(a.emissao);
      const eb = parseDateBR(b.emissao);
      if (ea !== eb) return eb - ea;
      const vaDate = parseDateBR(a.validade);
      const vbDate = parseDateBR(b.validade);
      if (vaDate !== vbDate) return vbDate - vaDate;
    } else {
      const va = docSortValue(a);
      const vb = docSortValue(b);
      if (va !== null && vb !== null && va !== vb) return vb - va;
      if (va === null || vb === null) {
        // Pelo menos um dos dois não tem número (Consolidação/Distrato/
        // Requerimento/item não identificado) — usa a emissão real pra
        // achar a posição verdadeira na linha do tempo em vez de sempre
        // jogar pro fim. Só recai no "numerado sempre antes" (regra
        // original de 2026-09-15) quando a data também não resolve.
        const ea = parseDateBR(a.emissao);
        const eb = parseDateBR(b.emissao);
        if (ea && eb && ea !== eb) return eb - ea;
        if (va !== null && vb === null) return -1;
        if (va === null && vb !== null) return 1;
      }
    }
    // Cauda ÚNICA, igual pra ambos os ramos (comportamento original
    // preservado): quando os critérios acima não desempataram, usa o
    // número de versão como último critério antes de confirmadoEm — nunca
    // duplicado aqui, mesma lógica de sempre.
    const va = docSortValue(a);
    const vb = docSortValue(b);
    if (va !== null && vb === null) return -1;
    if (va === null && vb !== null) return 1;
    if (va !== null && vb !== null && va !== vb) return vb - va;
    const ca = a.confirmadoEm ? new Date(a.confirmadoEm).getTime() : 0;
    const cb = b.confirmadoEm ? new Date(b.confirmadoEm).getTime() : 0;
    if (ca !== cb) return cb - ca;
    return 0;
  });
}
/** groupDocumentsByFamily: agrupa documentos da mesma "família" (ex.: todas as
 *  alterações do Contrato Social, ou as diferentes emissões do Cartão CNPJ)
 *  para permitir o Histórico de Versões, mesmo quando o rótulo (`tipo`) muda
 *  entre versões (ex.: "21ª Alteração..." → "23ª Alteração..."). Cada grupo
 *  já sai ordenado do mais recente para o mais antigo. */ function groupDocumentsByFamily(
  docs,
) {
  const map = new Map();
  docs.forEach((d) => {
    const key = d.docFamily || d.id;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(d);
  });
  return Array.from(map.entries()).map(([key, versions]) => ({
    key,
    label: versions[0].familyLabel || versions[0].tipo,
    versions: sortDocumentsByVersion(versions),
  }));
}
