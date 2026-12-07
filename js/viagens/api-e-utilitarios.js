/* js/viagens/api-e-utilitarios.js — Viagens e Despesas: API, utilitários e formatação. */
/* =========================================================================
   VIAGENS E DESPESAS (2026-10) — módulo do portal que substitui o
   Google Forms + planilha de adiantamento e prestação de contas de viagem.
   UMA VIAGEM = UM REGISTRO, do pedido do consultor ao documento final.

   SEGURANÇA — LEIA ANTES DE MEXER:
   - Este arquivo NÃO decide nada sobre quem pode ver ou fazer o quê. Toda
     regra (perfis, status, cálculos, permissão por viagem) mora no servidor
     (viagens-core.js / viagens.js no Cloud Run). Aqui só se desenha a tela
     com o que o servidor devolveu — esconder um botão aqui nunca é
     proteção; o servidor recusa mesmo que alguém chame a API na mão.
   - O login é o do Firebase Authentication (e-mail + senha individuais). O
     navegador guarda só o token do próprio Firebase; o servidor o valida a
     cada chamada (header Authorization). Não existe senha, usuário ou
     "perfil" salvo aqui — nada em localStorage serve para autorizar algo.
   - A "Web API key" do Firebase abaixo NÃO é segredo (é um identificador
     público do projeto, exposto em qualquer site que use Firebase). Chaves
     secretas (Resend, conta de serviço) existem só no servidor.
   - Valores, comprovantes e dados pessoais NUNCA são gravados no GitHub nem
     nesta página: ficam no Firestore e no bucket privado, via API.
   ========================================================================= */
const VG_FIREBASE_API_KEY = "AIzaSyCih0bBKyIPFzXnxSxfdwRZDc35VjS1i4g";
const VG_FIREBASE_CONFIGURADO = !!VG_FIREBASE_API_KEY && !VG_FIREBASE_API_KEY.startsWith("COLE_AQUI");
/** Link do processo antigo (Google Forms), mantido em paralelo durante a transição. Deixe "" para ocultar. */
const VG_PROCESSO_ANTIGO_URL = "";
const VG_API = DRIVE_PROXY_URL + "/api/viagens";
const VG_SESSION_KEY = "vg_refresh_v1";
const vgEl = React.createElement;

const VG_STATUS_META = {
  rascunho: { label: "Rascunho", className: "status-cancelada" },
  aguardando_aprovacao: { label: "Aguardando aprovação do gestor", className: "status-proximo" },
  devolvida: { label: "Devolvida para ajuste", className: "status-vencido" },
  reprovada: { label: "Reprovada", className: "status-vencido" },
  cancelada: { label: "Cancelada", className: "status-cancelada" },
  aprovada: { label: "Aprovada", className: "status-ok" },
  adiantamento_solicitado: { label: "Adiantamento solicitado", className: "status-andamento" },
  adiantamento_liberado: { label: "Adiantamento liberado", className: "status-ok" },
  viagem_em_andamento: { label: "Viagem em andamento", className: "status-andamento" },
  aguardando_prestacao: { label: "Aguardando prestação", className: "status-proximo" },
  prestacao_em_analise: { label: "Prestação em análise", className: "status-conferencia" },
  ajuste_solicitado: { label: "Ajuste solicitado", className: "status-vencido" },
  finalizada: { label: "Finalizada", className: "status-ok" },
};
const VG_PERFIL_LABEL = { consultor: "Consultor", administrador: "Gestor / Administrador", financeiro: "Financeiro" };
const VG_STATUS_PRESTACAO = ["viagem_em_andamento", "aguardando_prestacao", "ajuste_solicitado", "prestacao_em_analise", "finalizada"];
const VG_ACAO_ROTULO = {
  salvar_rascunho: "Rascunho salvo", criar: "Viagem criada", enviar: "Enviada para aprovação", cancelar: "Cancelada", aprovar: "Aprovada",
  devolver: "Devolvida para ajuste", reprovar: "Reprovada", registrar_adiantamento: "Adiantamento registrado",
  salvar_prestacao: "Prestação salva", enviar_prestacao: "Prestação enviada", aprovar_prestacao: "Prestação aprovada",
  solicitar_ajuste: "Ajuste solicitado", registrar_acerto: "Acerto financeiro registrado", sincronizar_data: "Atualização automática",
  anexar: "Anexo enviado", remover_anexo: "Anexo removido",
};

/* ---------- formatação / conversão (apenas exibição e entrada de dados) ---------- */
function vgBRL(centavos) {
  const n = Number(centavos || 0) / 100;
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
/** "1.234,56" | "1234,56" | "1234.56" | "R$ 10" → centavos inteiros; null se inválido/negativo. */
function vgParseMoney(texto) {
  let t = String(texto === undefined || texto === null ? "" : texto).replace(/R\$|\s/g, "");
  if (t === "") return 0;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const c = Math.round(parseFloat(t) * 100);
  return Number.isFinite(c) && c >= 0 && c <= 100000000000 ? c : null;
}
function vgMoneyInput(centavos) {
  if (!centavos) return "";
  return (centavos / 100).toFixed(2).replace(".", ",");
}
function vgDataBR(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}
function vgDataHoraBR(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
function vgDias(saida, retorno) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(saida || "") || !/^\d{4}-\d{2}-\d{2}$/.test(retorno || "")) return 0;
  const d = Math.round((Date.parse(retorno + "T00:00:00Z") - Date.parse(saida + "T00:00:00Z")) / 86400000) + 1;
  return d > 0 ? d : 0;
}
function vgPeriodo(v) {
  return v.dataSaida && v.dataRetorno ? `${vgDataBR(v.dataSaida)} a ${vgDataBR(v.dataRetorno)}` : "—";
}
function vgDestino(v) {
  return v.destinoCidade ? `${v.destinoCidade}${v.destinoUF ? "/" + v.destinoUF : ""}` : "—";
}
function vgIdLocal(prefixo) {
  return prefixo + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}
/** Mesma conta que o servidor faz — usada só para mostrar o total enquanto a pessoa digita. */
function vgCalcTotais(estimado, itens, adiantamentoRecebido) {
  const realizado = (itens || []).reduce((s, i) => s + (i.valorRealizado || 0), 0);
  const adi = adiantamentoRecebido || 0;
  const diff = adi - realizado;
  return { estimado: estimado || 0, realizado, adiantamentoRecebido: adi, saldoDevolver: diff > 0 ? diff : 0, reembolsar: diff < 0 ? -diff : 0 };
}
function VgStatusBadge({ status, label }) {
  const meta = VG_STATUS_META[status] || { label: label || status, className: "status-ok" };
  return vgEl("span", { className: "status-badge " + meta.className }, meta.label);
}
function vgLerArquivoBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] || "");
    r.onerror = () => reject(new Error("Não foi possível ler o arquivo."));
    r.readAsDataURL(file);
  });
}
function vgMimeDoArquivo(file) {
  const nome = (file.name || "").toLowerCase();
  if (file.type) return file.type === "image/jpg" ? "image/jpeg" : file.type;
  if (nome.endsWith(".pdf")) return "application/pdf";
  if (nome.endsWith(".png")) return "image/png";
  if (nome.endsWith(".jpg") || nome.endsWith(".jpeg")) return "image/jpeg";
  return "";
}

/* ---------- sessão e chamadas à API ---------- */
class VgErro extends Error {
  constructor(status, message, detalhes) {
    super(message);
    this.status = status;
    this.detalhes = detalhes || null;
  }
}
let vgSessao = { idToken: null, expira: 0, refreshToken: null };
/* ENTRADA AUTOMÁTICA (2026-10-20, pedido da Iasmin: "retirar 100% o segundo
   login em Viagens e Despesas"): não existe mais tela de e-mail/senha neste
   módulo. A identidade é a do login do PORTAL: o navegador pede ao backend
   (POST /api/viagens/sessao-portal, protegido pela chave do portal) um custom
   token do Firebase para o e-mail do usuário logado e o troca por um ID token
   normal. O resto do módulo (token verificado no servidor, perfil lido do
   banco, autorização viagem por viagem) segue igual. Nada de senha ou token é
   guardado no navegador: a cada abertura do portal a sessão é refeita sozinha. */
let vgDonoPortal = "";
let vgEntrando = null;
function vgNormEmail(e) { return String(e || "").trim().toLowerCase(); }
function vgTemSessao() {
  return !!vgSessao.refreshToken;
}
function vgSair() {
  vgSessao = { idToken: null, expira: 0, refreshToken: null };
  vgDonoPortal = "";
  vgEntrando = null;
  vgPre = null;
  vgCache = { dono: "", me: null, listas: {} };
  // Limpa o que as versões antigas deixavam guardado (refresh token do 2º login).
  try { localStorage.removeItem(VG_SESSION_KEY); } catch (e) {}
  try { sessionStorage.removeItem(VG_SESSION_KEY); } catch (e) {}
}
const VG_ERROS_FIREBASE = {
  EMAIL_NOT_FOUND: "E-mail ou senha incorretos.",
  INVALID_PASSWORD: "E-mail ou senha incorretos.",
  INVALID_LOGIN_CREDENTIALS: "E-mail ou senha incorretos.",
  INVALID_EMAIL: "Informe um e-mail válido.",
  USER_DISABLED: "Este acesso está desativado. Fale com o administrador.",
  TOO_MANY_ATTEMPTS_TRY_LATER: "Muitas tentativas. Aguarde alguns minutos e tente novamente.",
  MISSING_PASSWORD: "Informe a senha.",
};
async function vgFirebasePost(url, corpo, tipo) {
  let r;
  try {
    r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": tipo === "form" ? "application/x-www-form-urlencoded" : "application/json" },
      body: tipo === "form" ? new URLSearchParams(corpo).toString() : JSON.stringify(corpo),
    });
  } catch (e) {
    throw new VgErro(0, "Sem conexão. Verifique sua internet e tente novamente.");
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const cod = String((j && j.error && j.error.message) || "").split(" ")[0];
    throw new VgErro(r.status, VG_ERROS_FIREBASE[cod] || "Não foi possível entrar agora. Tente novamente.");
  }
  return j;
}
/** Entra no módulo com a identidade do portal (sem senha). */
function vgEntrarComPortal(emailPortal) {
  if (!VG_FIREBASE_CONFIGURADO) return Promise.reject(new VgErro(0, "O módulo ainda não foi configurado."));
  const mail = vgNormEmail(emailPortal);
  if (!mail) return Promise.reject(new VgErro(401, "Faça login no portal para usar este módulo."));
  if (vgEntrando && vgEntrando.mail === mail) return vgEntrando.p;
  const p = (async () => {
    let r;
    try {
      r = await fetch(VG_API + "/sessao-portal", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(DRIVE_PROXY_KEY ? { "X-Portal-Key": DRIVE_PROXY_KEY } : {}) },
        body: JSON.stringify({ email: mail }),
      });
    } catch (e) {
      throw new VgErro(0, "Sem conexão com o servidor. Verifique sua internet e tente novamente.");
    }
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.token) throw new VgErro(r.status || 500, (j && j.erro) || "Não foi possível entrar no módulo agora. Tente novamente.");
    const f = await vgFirebasePost(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${VG_FIREBASE_API_KEY}`,
      { token: j.token, returnSecureToken: true },
    );
    vgSessao = { idToken: f.idToken, expira: Date.now() + Number(f.expiresIn || 3600) * 1000, refreshToken: f.refreshToken };
    vgDonoPortal = mail;
  })();
  vgEntrando = { mail, p };
  const limpar = () => { if (vgEntrando && vgEntrando.p === p) vgEntrando = null; };
  p.then(limpar, limpar);
  return p;
}
/** Renova o ID token; se a renovação falhar, refaz a entrada pelo portal (nunca pede senha). */
async function vgRenovar() {
  const dono = vgDonoPortal;
  if (vgSessao.refreshToken) {
    try {
      const j = await vgFirebasePost(
        `https://securetoken.googleapis.com/v1/token?key=${VG_FIREBASE_API_KEY}`,
        { grant_type: "refresh_token", refresh_token: vgSessao.refreshToken },
        "form",
      );
      vgSessao = { idToken: j.id_token, expira: Date.now() + Number(j.expires_in || 3600) * 1000, refreshToken: j.refresh_token || vgSessao.refreshToken };
      return;
    } catch (e) {
      if (e.status === 0) throw e;
    }
  }
  if (!dono) throw new VgErro(401, "Sua sessão expirou. Recarregue a página.");
  await vgEntrarComPortal(dono);
}
/** Chamada autenticada. `blob: true` devolve { blob, tipo, nome } (comprovantes/PDF/Excel). */
async function vgApi(metodo, caminho, { corpo, blob } = {}, tentativa = 0) {
  if (!vgTemSessao()) { if (vgDonoPortal) await vgEntrarComPortal(vgDonoPortal); else throw new VgErro(401, "Faça login no portal para usar este módulo."); }
  if (!vgSessao.idToken || Date.now() > vgSessao.expira - 60000) await vgRenovar();
  let r;
  try {
    r = await fetch(VG_API + caminho, {
      method: metodo,
      headers: { Authorization: "Bearer " + vgSessao.idToken, ...(corpo !== undefined ? { "Content-Type": "application/json" } : {}) },
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
    });
  } catch (e) {
    throw new VgErro(0, "Sem conexão com o servidor. Tente novamente.");
  }
  if (r.status === 401 && tentativa === 0) {
    await vgRenovar();
    return vgApi(metodo, caminho, { corpo, blob }, 1);
  }
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    throw new VgErro(r.status, (j && j.erro) || "Não foi possível concluir a operação agora.", j && j.erros);
  }
  if (blob) {
    const cd = r.headers.get("Content-Disposition") || "";
    const m = /filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i.exec(cd);
    return { blob: await r.blob(), tipo: r.headers.get("Content-Type") || "", nome: m ? decodeURIComponent(m[1] || m[2]) : "arquivo" };
  }
  return r.json();
}
/* DESEMPENHO (2026-11, pedido da Iasmin: "o carregamento da aba está muito lento"):
   antes, ao clicar na aba o módulo fazia em fila — entrada (token do servidor +
   troca no Firebase) → /me → (espera de 200 ms) → /viagens + /painel. Agora:
   1) a entrada e a 1ª carga (/me, /viagens, /painel em paralelo) começam já
      depois do login no portal, em segundo plano (vgPrecarregar), e também ao
      passar o mouse no item do menu — quando a aba abre, normalmente tudo já
      está pronto;
   2) o último resultado fica em MEMÓRIA (nunca em localStorage: são dados de
      viagem/valores) e aparece na hora ao reabrir a aba, enquanto uma
      atualização roda em segundo plano;
   3) a 1ª busca da lista não espera mais os 200 ms de debounce (ele só vale
      para quem muda filtros). */
let vgPre = null; // { dono, criadoEm, sessao, me, lista, listaUsada }
let vgCache = { dono: "", me: null, listas: {} };
const VG_CHAVE_VAZIA = JSON.stringify({ consultorId: "", destino: "", de: "", ate: "", status: "" });
function vgGuardarCache(dono, parte) {
  if (vgCache.dono !== dono) vgCache = { dono, me: null, listas: {} };
  if (parte.me) vgCache.me = parte.me;
  if (parte.lista) vgCache.listas[parte.chave] = parte.lista;
}
function vgPrecarregar(emailPortal) {
  const dono = vgNormEmail(emailPortal);
  if (!dono || !VG_FIREBASE_CONFIGURADO) return null;
  if (vgPre && vgPre.dono === dono && !vgPre.falhou) return vgPre;
  const pre = { dono, criadoEm: Date.now(), falhou: false, listaUsada: false };
  pre.sessao = (async () => {
    if (!(vgTemSessao() && vgDonoPortal === dono)) { vgSair(); await vgEntrarComPortal(dono); }
  })();
  pre.me = pre.sessao.then(() => vgApi("GET", "/me")).then((m) => { vgGuardarCache(dono, { me: m }); return m; });
  pre.lista = pre.sessao
    .then(() => Promise.all([vgApi("GET", "/viagens"), vgApi("GET", "/painel")]))
    .then(([a, b]) => { const l = { viagens: a.viagens, resumo: b.resumo }; vgGuardarCache(dono, { lista: l, chave: VG_CHAVE_VAZIA }); return l; });
  const falhou = () => { pre.falhou = true; };
  pre.me.catch(falhou);
  pre.lista.catch(falhou);
  vgPre = pre;
  return pre;
}
/** Busca viagens + painel: reaproveita a pré-carga (uma vez, se recente) quando os filtros estão vazios. */
function vgBuscarLista(filtros, chave) {
  const pre = vgPre;
  if (chave === VG_CHAVE_VAZIA && pre && pre.dono === vgDonoPortal && !pre.listaUsada && !pre.falhou && Date.now() - pre.criadoEm < 20000) {
    pre.listaUsada = true;
    return pre.lista;
  }
  return Promise.all([vgApi("GET", "/viagens" + vgQuery(filtros)), vgApi("GET", "/painel" + vgQuery(filtros))]).then(([a, b]) => {
    const l = { viagens: a.viagens, resumo: b.resumo };
    if (vgDonoPortal) vgGuardarCache(vgDonoPortal, { lista: l, chave });
    return l;
  });
}
function vgQuery(obj) {
  const p = Object.entries(obj || {}).filter(([, v]) => v !== "" && v !== null && v !== undefined);
  return p.length ? "?" + p.map(([k, v]) => encodeURIComponent(k) + "=" + encodeURIComponent(v)).join("&") : "";
}
async function vgBaixarBlob(caminho, nomeFallback, onNotify) {
  try {
    const { blob, nome } = await vgApi("GET", caminho, { blob: true });
    await entregaArquivo(blob, nome || nomeFallback);
  } catch (e) {
    onNotify?.(e.message || "Não foi possível baixar agora.", "error");
  }
}
async function vgVerAnexo(viagemId, anexo, { onView, onNotify }) {
  try {
    const { blob, tipo } = await vgApi("GET", `/viagens/${encodeURIComponent(viagemId)}/anexos/${encodeURIComponent(anexo.id)}`, { blob: true });
    const mime = anexo.mime || tipo;
    const kind = mime === "application/pdf" ? "pdf" : mime.startsWith("image/") ? "image" : null;
    if (!kind) return vgBaixarBlob(`/viagens/${encodeURIComponent(viagemId)}/anexos/${encodeURIComponent(anexo.id)}?download=1`, anexo.nome, onNotify);
    const bytes = await blob.arrayBuffer();
    onView?.({
      url: URL.createObjectURL(blob),
      doc: { tipo: anexo.nome, arquivo: { mimeType: mime } },
      company: null,
      mimeType: mime,
      bytes,
      kind,
      onDownload: () => vgBaixarBlob(`/viagens/${encodeURIComponent(viagemId)}/anexos/${encodeURIComponent(anexo.id)}?download=1`, anexo.nome, onNotify),
    });
  } catch (e) {
    onNotify?.(e.message || "Não foi possível abrir o arquivo.", "error");
  }
}

