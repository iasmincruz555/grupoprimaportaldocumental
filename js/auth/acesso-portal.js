/* js/auth/acesso-portal.js — Acesso ao portal: e-mail + senha, perfis e cadastro. */
/* =========================================================================
   ACESSO AO PORTAL — e-mail + senha, usuários reais com perfil (admin /
   comercial / usuario), armazenados na coleção "users" (mesmo padrão
   getDb().collection(x) já usado em client_document_analysis/
   batch_document_submissions).
   ---------------------------------------------------------------------
   Evolução de uma etapa anterior em que só havia 1 usuário nomeado
   (Iasmin) e qualquer outro e-mail entrava com uma senha compartilhada.
   Depois, passou a só entrar quem tinha uma conta criada pelo
   Administrador. Agora (pedido da Iasmin, 2026-09-25) as duas formas
   coexistem: o Administrador continua podendo criar contas em "Gerenciar
   usuários" (perfil escolhido na hora, senha inicial padrão), E qualquer
   pessoa com e-mail @PORTAL_EMAIL_DOMAIN pode se autocadastrar direto na
   tela de login ("Primeiro acesso? Cadastre-se"), escolhendo a própria
   senha — ver `registrarNovoUsuario`. Autocadastro sempre entra como
   perfil "usuario" (o menos privilegiado) — só o Administrador pode
   elevar pra Comercial/Administrador depois, em "Gerenciar usuários".
   Senha: nunca gravada em texto puro — `hashSenha()` usa
   crypto.subtle.digest quando disponível (SHA-256), com um fallback
   simples (não criptográfico, mas nunca texto puro) para ambientes sem
   Web Crypto. A senha inicial padrão de conta criada pelo Administrador
   fica SOMENTE no servidor (variável de ambiente), nunca neste arquivo.
   // API REAL AQUI: quando houver backend de autenticação de verdade,
   // authenticate() passa a ser POST /api/auth/login com { email, senha }.
   ========================================================================= */
/** PORTAL_EMAIL_DOMAIN: único domínio aceito no autocadastro (pedido
 *  explícito da Iasmin: "o cadastro pode ser feito apenas por usuários com
 *  grupoprimalog.com.br"). Não afeta contas criadas pelo Administrador em
 *  "Gerenciar usuários" — lá o e-mail é sempre uma escolha do
 *  Administrador, sem essa restrição (ele pode cadastrar quem quiser). */ const PORTAL_EMAIL_DOMAIN =
  "grupoprimalog.com.br";
async function hashSenha(senha) {
  const texto = String(senha || "");
  if (
    typeof crypto !== "undefined" &&
    crypto &&
    crypto.subtle &&
    typeof crypto.subtle.digest === "function"
  ) {
    try {
      const bytes = new TextEncoder().encode(texto);
      const buf = await crypto.subtle.digest("SHA-256", bytes);
      return (
        "sha256:" +
        Array.from(new Uint8Array(buf))
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("")
      );
    } catch (e) {
      // segue para o fallback abaixo — nunca deixa a senha sem hash
    }
  }
  // Fallback não-criptográfico (ambientes sem Web Crypto, ex.: contexto não
  // seguro) — ainda assim nunca grava a senha em texto puro.
  let h1 = 0xdeadbeef ^ texto.length;
  let h2 = 0x41c6ce57 ^ texto.length;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (
    "fnv:" +
    (h1 >>> 0).toString(16).padStart(8, "0") +
    (h2 >>> 0).toString(16).padStart(8, "0")
  );
}
function slugUserId(email) {
  return (
    (email || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "_") || "usuario"
  );
}
const DEFAULT_PREFERENCIAS_USUARIO = { tema: "claro", notificacoes: true };
const MSG_LOGIN_SEM_CONEXAO =
  "Não foi possível conectar ao servidor do portal agora. Verifique a conexão e tente de novo — o seu e-mail não foi recusado.";
/** chamarAuth: chamada JSON ao backend (o X-Portal-Session é acrescentado
 *  pelo fetch instalado em instalarFetchComSessao). Nunca lança por erro de
 *  rede? Lança — quem chama decide a mensagem. */
async function chamarAuth(caminho, { method = "POST", body } = {}) {
  const resp = await fetch(`${DRIVE_PROXY_URL}${caminho}`, {
    method,
    headers: { "Content-Type": "application/json", "X-Portal-Key": DRIVE_PROXY_KEY },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try {
    json = await resp.json();
  } catch (e) {
    json = null;
  }
  return { status: resp.status, json: json || {} };
}
/** authenticate: valida e-mail (formato) e senha no navegador só para dar
 *  uma resposta rápida; a conferência de verdade é feita no SERVIDOR
 *  (POST /api/auth/login), que devolve o usuário e o token da sessão.
 *  Retorna { ok: true, user } ou { ok: false, message }. `user.status` pode
 *  ser "aguardando_autorizacao" (cadastro novo ainda sem liberação). */ async function authenticate({
  email,
  senha,
}) {
  const trimmedEmail = (email || "").trim();
  if (!trimmedEmail)
    return { ok: false, message: "Informe seu e-mail corporativo." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail))
    return { ok: false, message: "Informe um e-mail em formato válido." };
  if (!senha) return { ok: false, message: "Informe sua senha." };
  try {
    const { json } = await chamarAuth("/api/auth/login", {
      body: { email: trimmedEmail, senha },
    });
    if (!json.ok || !json.token)
      return { ok: false, message: json.message || json.erro || "Não foi possível entrar agora. Tente novamente." };
    definirTokenSessaoPortal(json.token);
    return { ok: true, user: json.user };
  } catch (err) {
    return { ok: false, message: MSG_LOGIN_SEM_CONEXAO };
  }
}
/** authenticateWithGoogle: envia a credencial (ID token) do Google
 *  Identity Services pro backend verificar de verdade (assinatura,
 *  emissor, audiência) e casar o e-mail com um usuário já cadastrado em
 *  "users" — ver POST /api/auth/google em index.js. Devolve o mesmo
 *  formato de authenticate() ({ok:true,user} ou {ok:false,message}). */
async function authenticateWithGoogle(credential) {
  try {
    const { json } = await chamarAuth("/api/auth/google", { body: { credential } });
    if (json.ok && json.token) {
      definirTokenSessaoPortal(json.token);
      return { ok: true, user: json.user };
    }
    return { ok: false, message: json.message || "Não foi possível verificar seu acesso com o Google agora." };
  } catch (err) {
    return {
      ok: false,
      message: "Não foi possível verificar seu acesso com o Google agora.",
    };
  }
}
/* CADASTRO COM CÓDIGO POR E-MAIL (2026-11): só e-mails @PORTAL_EMAIL_DOMAIN.
   Passo 1 — iniciarCadastro: o servidor envia um código de 6 dígitos para o
   e-mail corporativo (vale 10 min, uso único, máx. 5 tentativas). NENHUM
   cadastro existe até o código ser confirmado.
   Passo 2 — confirmarCadastro: com o código correto o cadastro é criado com
   status "aguardando_autorizacao" e SEM nível de acesso — um administrador
   precisa autorizar em "Gerenciar usuários". */
async function iniciarCadastro({ nome, email, senha }) {
  const trimmedNome = (nome || "").trim();
  const trimmedEmail = (email || "").trim();
  if (!trimmedNome) return { ok: false, message: "Informe seu nome completo." };
  if (!trimmedEmail)
    return { ok: false, message: "Informe seu e-mail corporativo." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail))
    return { ok: false, message: "Informe um e-mail em formato válido." };
  if (!trimmedEmail.toLowerCase().endsWith("@" + PORTAL_EMAIL_DOMAIN))
    return {
      ok: false,
      message: `O cadastro é permitido apenas para e-mails @${PORTAL_EMAIL_DOMAIN}.`,
    };
  if (!senha) return { ok: false, message: "Crie uma senha." };
  if (!senhaAtendeRequisitoMinimo(senha))
    return { ok: false, message: REQUISITO_SENHA_MSG };
  try {
    const { json } = await chamarAuth("/api/auth/cadastro/iniciar", {
      body: { nome: trimmedNome, email: trimmedEmail, senha },
    });
    return json.ok ? { ok: true } : { ok: false, message: json.message || json.erro || "Não foi possível iniciar o cadastro agora." };
  } catch (err) {
    return { ok: false, message: MSG_LOGIN_SEM_CONEXAO };
  }
}
async function reenviarCodigoCadastro(email) {
  try {
    const { json } = await chamarAuth("/api/auth/cadastro/reenviar", { body: { email: (email || "").trim() } });
    return json.ok ? { ok: true } : { ok: false, message: json.message || "Não foi possível reenviar o código agora.", aguardarSegundos: json.aguardarSegundos };
  } catch (err) {
    return { ok: false, message: MSG_LOGIN_SEM_CONEXAO };
  }
}
async function confirmarCadastro({ email, codigo }) {
  try {
    const { json } = await chamarAuth("/api/auth/cadastro/confirmar", {
      body: { email: (email || "").trim(), codigo: String(codigo || "").trim() },
    });
    if (json.ok && json.token) {
      definirTokenSessaoPortal(json.token);
      return { ok: true, user: json.user };
    }
    return { ok: false, message: json.message || "Não foi possível confirmar o código agora.", expirado: !!json.expirado };
  } catch (err) {
    return { ok: false, message: MSG_LOGIN_SEM_CONEXAO };
  }
}
