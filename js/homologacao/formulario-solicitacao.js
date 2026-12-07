/* js/homologacao/formulario-solicitacao.js — Formulário de nova solicitação de homologação/atualização. */
/* ---- Formulário de Homologação: modalidades de envio, e-mails e cofre de credenciais (2026-10-20) ----
   formatoEnvio (seleção única):
     "consultor"     — Direto ao consultor comercial (padrão; mantém o fluxo atual).
     "email_cliente" — E-mail do cliente (+ CC opcionais): só REGISTRA os
                       destinatários na solicitação; nenhum e-mail ao cliente é
                       enviado por este cadastro (não existe essa integração).
     "plataforma"    — Plataforma do cliente: URL + login + senha.
     "email"         — valor ANTIGO ("E-mail", sem endereço): continua sendo exibido
                       como "E-mail"; ao editar, vira "consultor". Nada é migrado.
   Login e senha da plataforma ficam no cofre criptografado do backend
   (ver COFRE DE CREDENCIAIS em index.js); a solicitação guarda só a URL e
   `credenciaisProtegidas: true`. */
const HOMOLOGACAO_FORMATOS = [
  { key: "consultor", label: "Direto ao consultor comercial", dica: "A documentação e as orientações seguem para o consultor comercial responsável." },
  { key: "email_cliente", label: "E-mail do cliente", dica: "Informe quem recebe as documentações. Os endereços ficam registrados na solicitação." },
  { key: "plataforma", label: "Plataforma do cliente", dica: "Dados de acesso à plataforma onde as documentações serão enviadas." },
];
const HOMOLOGACAO_MAX_EMAILS_CC = 10;
function homologacaoFormatoLabel(formato) {
  if (formato === "consultor") return "Consultor comercial";
  if (formato === "email_cliente") return "E-mail do cliente";
  if (formato === "plataforma") return "Plataforma";
  return "E-mail"; // valor antigo
}
function isEmailValido(valor) {
  return /^[^\s@,;<>()[\]\\]+@[^\s@,;<>()[\]\\]+\.[^\s@,;<>()[\]\\]{2,}$/.test(String(valor || "").trim());
}
function parseListaEmails(texto) {
  return String(texto || "")
    .split(/[\s,;]+/)
    .map((x) => x.trim())
    .filter(Boolean);
}
/** normalizarUrlPlataforma: aceita "portal.cliente.com/login" (assume https),
 *  recusa qualquer esquema que não seja http/https (nunca javascript:). */
function normalizarUrlPlataforma(texto) {
  let bruto = String(texto || "").trim();
  if (!bruto) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(bruto)) bruto = "https://" + bruto;
  try {
    const u = new URL(bruto);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (!u.hostname || (u.hostname.indexOf(".") === -1 && u.hostname !== "localhost")) return null;
    return u.toString();
  } catch (err) {
    return null;
  }
}
/** homologacaoBasesOpcoes: bases oficiais da Grupoprima (as mesmas já
 *  cadastradas no portal). Bases antigas já gravadas numa solicitação
 *  (ex.: "Nextflow") continuam aparecendo APENAS nessa solicitação, para
 *  nunca serem apagadas sem querer ao editar. */
function homologacaoBasesOpcoes(companies, selecionadas) {
  const oficiais = HOMOLOGACAO_BASES.filter(
    (b) => !companies || companies.length === 0 || resolveCompanyFromHomologacaoBase(b, companies),
  );
  const extras = (selecionadas || []).filter((b) => !oficiais.includes(b));
  return [...oficiais, ...extras];
}
/** homologCredenciaisApi: cofre do backend. Nunca lança — devolve { ok } /
 *  { ok:false, motivo }. Login/senha nunca são logados. */
let homologCofreConfigurado = null;
const homologCredenciaisApi = {
  _headers() {
    return { "Content-Type": "application/json", "X-Portal-Key": DRIVE_PROXY_KEY };
  },
  async status() {
    if (homologCofreConfigurado !== null) return homologCofreConfigurado;
    try {
      const r = await fetch(`${DRIVE_PROXY_URL}/api/homologacao/credenciais/status`, { headers: this._headers() });
      const j = await r.json();
      homologCofreConfigurado = !!(j && j.ok && j.configurado);
    } catch (err) {
      return false; // não memoriza falha de rede
    }
    return homologCofreConfigurado;
  },
  async salvar(id, { login, senha }) {
    try {
      const r = await fetch(`${DRIVE_PROXY_URL}/api/homologacao/${encodeURIComponent(id)}/credenciais`, {
        method: "PUT",
        headers: this._headers(),
        body: JSON.stringify({ login: login || undefined, senha: senha || undefined }),
      });
      const j = await r.json().catch(() => ({}));
      return r.ok && j.ok ? { ok: true } : { ok: false, motivo: j.motivo || "falha" };
    } catch (err) {
      return { ok: false, motivo: "rede" };
    }
  },
  async revelar(id, solicitanteEmail) {
    try {
      const r = await fetch(`${DRIVE_PROXY_URL}/api/homologacao/${encodeURIComponent(id)}/credenciais/revelar`, {
        method: "POST",
        headers: this._headers(),
        body: JSON.stringify({ solicitanteEmail }),
      });
      const j = await r.json().catch(() => ({}));
      return r.ok && j.ok ? { ok: true, login: j.login || "", senha: j.senha || "" } : { ok: false, motivo: j.motivo || "falha", message: j.message };
    } catch (err) {
      return { ok: false, motivo: "rede" };
    }
  },
  async remover(id) {
    try {
      await fetch(`${DRIVE_PROXY_URL}/api/homologacao/${encodeURIComponent(id)}/credenciais`, {
        method: "DELETE",
        headers: this._headers(),
      });
    } catch (err) {
      /* best-effort */
    }
  },
};
/** HomologacaoEmailsCopia: campo de e-mails em cópia (CC) — digite e
 *  Enter/vírgula/ponto e vírgula/espaço (ou cole vários de uma vez), cada
 *  endereço vira uma etiqueta removível. */
function HomologacaoEmailsCopia({ valor, onAdicionar, onRemover, texto, setTexto, invalido }) {
  const h = React.createElement;
  function onKeyDown(ev) {
    if (ev.key === "Enter" || ev.key === "," || ev.key === ";") {
      ev.preventDefault();
      onAdicionar(texto);
    } else if (ev.key === "Backspace" && !texto && valor.length > 0) {
      onRemover(valor[valor.length - 1]);
    }
  }
  return h(
    "div",
    { className: "homolog-cc" },
    h(
      "div",
      { className: "homolog-cc-row" },
      h("input", {
        type: "text",
        inputMode: "email",
        autoComplete: "off",
        value: texto,
        placeholder: "email@cliente.com — Enter para adicionar",
        "aria-label": "Adicionar e-mail em cópia",
        "aria-invalid": invalido ? "true" : undefined,
        onChange: (e) => setTexto(e.target.value),
        onKeyDown: onKeyDown,
        onPaste: (e) => {
          const t = e.clipboardData && e.clipboardData.getData("text");
          if (t && /[\s,;]/.test(t.trim())) {
            e.preventDefault();
            onAdicionar(t);
          }
        },
      }),
      h(
        "button",
        { type: "button", className: "homolog-cc-add", onClick: () => onAdicionar(texto), disabled: !texto.trim() },
        h(Plus, { size: 14 }),
        " Adicionar",
      ),
    ),
    valor.length > 0 &&
      h(
        "ul",
        { className: "homolog-cc-chips", "aria-label": "E-mails em cópia" },
        valor.map((em) =>
          h(
            "li",
            { key: em, className: "homolog-cc-chip" },
            h("span", null, em),
            h(
              "button",
              { type: "button", onClick: () => onRemover(em), "aria-label": "Remover " + em },
              h(X, { size: 12 }),
            ),
          ),
        ),
      ),
  );
}
/** NovaHomologacaoModal: formulário de solicitação (criar) e de edição
 *  (`editando` = registro existente, `onSave` = grava o patch). `consultor`
 *  (nome + e-mail) e `dataSolicitacao` são preenchidos automaticamente a
 *  partir de quem está logada — nunca pedidos por campo. */ function NovaHomologacaoModal({
  onClose,
  onCreate,
  onSave,
  onNotify,
  currentUser,
  fluxo = "homologacao",
  dadosIniciais = null,
  clientesCadastrados = [],
  editando = null,
  companies = [],
}) {
  const h = React.createElement;
  const ehEdicao = !!editando;
  const ehAtualizacao = (editando ? homologacaoFluxoDe(editando) : fluxo) === "atualizacao";
  const acAnt = (editando && editando.acessoPlataforma) || null;
  const formatoAnterior = editando ? editando.formatoEnvio : null;
  const formatoInicial =
    !editando || formatoAnterior === "email" || !formatoAnterior ? "consultor" : formatoAnterior;
  // Já havia acesso à plataforma nesta solicitação: login/senha ficam "mantidos"
  // (em branco = não mudar). Para registros antigos, a senha nunca foi guardada
  // e o login aparece pré-preenchido; nada é exigido de novo só para editar bases.
  const credenciaisAnteriores = !!(editando && formatoAnterior === "plataforma" && acAnt);
  const [tipoAtualizacao, setTipoAtualizacao] = useState(editando?.tipoAtualizacao || "");
  const [clienteOrigemId, setClienteOrigemId] = useState(editando?.clienteOrigemId || "");
  const [cliente, setCliente] = useState(editando?.cliente || dadosIniciais?.cliente || "");
  const [prazoRetorno, setPrazoRetorno] = useState(editando?.prazoRetorno || "");
  const [bases, setBases] = useState(editando?.bases || []);
  const [formatoEnvio, setFormatoEnvio] = useState(formatoInicial);
  const [emailCliente, setEmailCliente] = useState(editando?.emailCliente || dadosIniciais?.emailCliente || "");
  const [emailsCopia, setEmailsCopia] = useState(editando?.emailsCopia || []);
  const [emailCopiaTexto, setEmailCopiaTexto] = useState("");
  const [urlPlataforma, setUrlPlataforma] = useState(acAnt?.url || "");
  const [login, setLogin] = useState(acAnt && !acAnt.credenciaisProtegidas ? acAnt.login || "" : "");
  const [senha, setSenha] = useState("");
  const [senhaVisivel, setSenhaVisivel] = useState(false);
  const [observacoes, setObservacoes] = useState(editando?.observacoes || dadosIniciais?.observacoes || "");
  const [anexos, setAnexos] = useState(editando?.anexos || []);
  const [erroInfo, setErroInfo] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [cofreOk, setCofreOk] = useState(homologCofreConfigurado);
  const erroRef = useRef(null);
  const fluxoMeta = HOMOLOGACAO_FLUXOS[ehAtualizacao ? "atualizacao" : "homologacao"];
  const opcoesBases = useMemo(() => homologacaoBasesOpcoes(companies, editando?.bases), [companies, editando]);
  useEffect(() => {
    if (formatoEnvio !== "plataforma" || cofreOk !== null) return;
    let cancelado = false;
    homologCredenciaisApi.status().then((ok) => {
      if (!cancelado) setCofreOk(ok);
    });
    return () => {
      cancelado = true;
    };
  }, [formatoEnvio, cofreOk]);
  useEffect(() => {
    if (erroInfo && erroRef.current && erroRef.current.scrollIntoView) {
      erroRef.current.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [erroInfo]);
  function falha(msg, campo) {
    setErroInfo({ msg, campo: campo || null });
  }
  function toggleBase(base) {
    setBases((prev) =>
      prev.includes(base) ? prev.filter((b) => b !== base) : [...prev, base],
    );
  }
  /** adicionarCopias: aceita um ou vários endereços; devolve false se algum for inválido. */
  function adicionarCopias(texto) {
    const partes = parseListaEmails(texto);
    if (partes.length === 0) return true;
    const invalido = partes.find((x) => !isEmailValido(x));
    if (invalido) {
      falha(`O e-mail em cópia "${invalido}" não está em um formato válido.`, "cc");
      return false;
    }
    const novos = [];
    const baseSet = new Set(emailsCopia.map((e) => e.toLowerCase()));
    partes.forEach((p) => {
      const em = p.toLowerCase();
      if (!baseSet.has(em)) {
        baseSet.add(em);
        novos.push(em);
      }
    });
    if (emailsCopia.length + novos.length > HOMOLOGACAO_MAX_EMAILS_CC) {
      falha(`Máximo de ${HOMOLOGACAO_MAX_EMAILS_CC} e-mails em cópia.`, "cc");
      return false;
    }
    setEmailsCopia((prev) => [...prev, ...novos]);
    setEmailCopiaTexto("");
    setErroInfo(null);
    return true;
  }
  async function handleSubmit(e) {
    e.preventDefault();
    if (salvando) return;
    const origem = ehAtualizacao
      ? clientesCadastrados.find((c) => c.id === clienteOrigemId)
      : null;
    if (ehAtualizacao && !ehEdicao) {
      if (!origem) return falha("Selecione um cliente já cadastrado.", "cliente");
    }
    if (ehAtualizacao) {
      if (!tipoAtualizacao) return falha("Informe o tipo de atualização.", "tipo");
    } else if (!cliente.trim()) {
      return falha("Informe o cliente.", "cliente");
    }
    if (!prazoRetorno) return falha("Informe o prazo de retorno.", "prazo");
    if (anexos.some((a) => a.enviando)) {
      return falha(
        "Aguarde o envio dos anexos terminar antes de salvar (evita gravar a homologação antes do arquivo real ser confirmado).",
        "anexos",
      );
    }
    // ---- validação por modalidade (só a escolhida é exigida) ----
    let emailPrincipal = null;
    let copiaFinal = [];
    let urlFinal = null;
    if (formatoEnvio === "email_cliente") {
      emailPrincipal = emailCliente.trim().toLowerCase();
      if (!emailPrincipal) return falha("Informe o e-mail do cliente.", "emailCliente");
      if (!isEmailValido(emailPrincipal)) return falha("O e-mail do cliente não está em um formato válido.", "emailCliente");
      copiaFinal = [...emailsCopia];
      const pendentes = parseListaEmails(emailCopiaTexto);
      const invalidoPend = pendentes.find((x) => !isEmailValido(x));
      if (invalidoPend) return falha(`O e-mail em cópia "${invalidoPend}" não está em um formato válido.`, "cc");
      pendentes.forEach((p) => {
        const em = p.toLowerCase();
        if (!copiaFinal.includes(em)) copiaFinal.push(em);
      });
      if (copiaFinal.length > HOMOLOGACAO_MAX_EMAILS_CC) return falha(`Máximo de ${HOMOLOGACAO_MAX_EMAILS_CC} e-mails em cópia.`, "cc");
    }
    if (formatoEnvio === "plataforma") {
      const legadoSemUrl = ehEdicao && formatoAnterior === "plataforma" && !acAnt?.url;
      urlFinal = normalizarUrlPlataforma(urlPlataforma);
      if (!urlFinal && !(legadoSemUrl && !urlPlataforma.trim())) {
        return falha(
          urlPlataforma.trim()
            ? "Informe uma URL válida para a plataforma (ex.: https://portal.cliente.com)."
            : "Informe a URL da plataforma do cliente.",
          "url",
        );
      }
      if (!credenciaisAnteriores) {
        if (!login.trim()) return falha("Informe o login ou usuário de acesso à plataforma.", "login");
        if (!senha) return falha("Informe a senha de acesso à plataforma.", "senha");
      }
    }
    setErroInfo(null);
    setSalvando(true);
    try {
      const id = editando ? editando.id : generateHomologacaoId();
      const agora = new Date();
      // ---- credenciais (cofre do backend) ----
      let acessoPlataforma = null;
      let avisoCofre = null;
      if (formatoEnvio === "plataforma") {
        let protegidas = !!acAnt?.credenciaisProtegidas;
        let loginRegistro = acAnt && !acAnt.credenciaisProtegidas ? acAnt.login || "" : "";
        let temSenha = !!acAnt?.temSenha || protegidas;
        const loginAnterior = acAnt && !acAnt.credenciaisProtegidas ? acAnt.login || "" : "";
        const trocou = !!((login.trim() && login.trim() !== loginAnterior) || senha);
        if (trocou) {
          const r = await homologCredenciaisApi.salvar(id, { login: login.trim(), senha });
          if (r.ok) {
            temSenha = !!senha || protegidas;
            protegidas = true;
            loginRegistro = "";
            delete homologSenhasSessao[id];
          } else if (protegidas) {
            // Já havia credenciais no cofre e a atualização falhou: não troca por um estado pior.
            setSalvando(false);
            return falha("Não foi possível atualizar as credenciais agora. Tente novamente em instantes.", "senha");
          } else {
            // Sem cofre (não configurado/fora do ar): comportamento antigo, avisado.
            if (login.trim()) loginRegistro = login.trim();
            if (senha) {
              homologSenhasSessao[id] = senha;
              temSenha = true;
            }
            avisoCofre =
              "O cofre de credenciais não está disponível: a senha ficou apenas em memória nesta sessão e some ao recarregar a página.";
          }
        }
        acessoPlataforma = {
          ...(urlFinal ? { url: urlFinal } : {}),
          ...(protegidas ? { credenciaisProtegidas: true } : { login: loginRegistro }),
          temSenha,
        };
      } else if (credenciaisAnteriores) {
        // Saiu da modalidade "Plataforma": não deixa segredo sobrando.
        if (acAnt?.credenciaisProtegidas) homologCredenciaisApi.remover(id);
        delete homologSenhasSessao[id];
      }
      const anexosMeta = anexos;
      const campos = {
        cliente: ehAtualizacao ? (origem ? origem.nome : editando.cliente) : cliente.trim(),
        prazoRetorno,
        bases,
        formatoEnvio,
        emailCliente: formatoEnvio === "email_cliente" ? emailPrincipal : null,
        emailsCopia: formatoEnvio === "email_cliente" ? copiaFinal : [],
        acessoPlataforma,
        observacoes: observacoes.trim(),
        anexos: anexosMeta,
        ...(ehAtualizacao ? { tipoAtualizacao } : {}),
      };
      if (ehEdicao) {
        onSave?.(editando.id, {
          ...campos,
          historico: [
            ...(editando.historico || []),
            { at: agora.toISOString(), usuario: currentUser?.nome || "Usuário do portal", evento: "editada" },
          ],
        });
        if (avisoCofre) onNotify?.(avisoCofre, "info");
        return;
      }
      const consultorItem = { nome: currentUser?.nome || "Usuário do portal", email: currentUser?.email || "" };
      const pastaDrive = await garantirPastaDriveHomologacao(campos.cliente, consultorItem);
      const item = {
        id,
        fluxo: ehAtualizacao ? "atualizacao" : "homologacao",
        ...(ehAtualizacao ? { clienteOrigemId: origem.id } : {}),
        consultor: {
          nome: currentUser?.nome || "Usuário do portal",
          email: currentUser?.email || "",
        },
        dataSolicitacao: agora.toISOString(),
        ...campos,
        anexos: anexosMeta.map(({ _localFile, _localUrl, enviando, ...meta }) => meta), // nunca persiste o File/blob URL, nem o selo transitório "enviando"
        status: "nova",
        linkHomologacao: pastaDrive.ok ? pastaDrive.link : "",
        ...(dadosIniciais && dadosIniciais.negocioId ? { origemCrm: { negocioId: dadosIniciais.negocioId, titulo: dadosIniciais.titulo || "" } } : {}),
        dataConclusao: null,
        historico: [
          {
            at: agora.toISOString(),
            usuario: currentUser?.nome || "Usuário do portal",
            evento: "criada",
            de: null,
            para: "nova",
          },
        ],
      }; // anexos com bytes reais desta sessão continuam disponíveis para Ver/Baixar
      // enquanto a página não recarrega — mantidos só na cópia em memória (`onCreate`
      // grava a versão completa localmente; a versão persistida em "db" usa `item.anexos`,
      // já sem os campos locais).
      onCreate({ ...item, anexos: anexosMeta });
      if (avisoCofre) onNotify?.(avisoCofre, "info");
    } finally {
      setSalvando(false);
    }
  }
  const campoErro = (campo) => (erroInfo && erroInfo.campo === campo ? " homolog-field-error" : "");
  const formatoMeta = HOMOLOGACAO_FORMATOS.find((f) => f.key === formatoEnvio);
  const tituloModal = ehEdicao
    ? ehAtualizacao
      ? "Editar atualização de homologação"
      : "Editar homologação"
    : ehAtualizacao
      ? "Nova atualização de homologação"
      : "Nova homologação";
  const rotuloSubmit = salvando
    ? "Salvando..."
    : anexos.some((a) => a.enviando)
      ? "Enviando anexos..."
      : ehEdicao
        ? "Salvar alterações"
        : ehAtualizacao
          ? "Registrar atualização"
          : "Registrar homologação";
  return h(
    "div",
    { className: "docs-modal-overlay", onClick: onClose },
    h(
      "div",
      {
        className: "docs-modal homolog-form-modal homolog-new-modal",
        role: "dialog",
        "aria-modal": "true",
        "aria-label": tituloModal,
        onClick: (e) => e.stopPropagation(),
      },
      h(
        "div",
        { className: "docs-modal-head" },
        h(
          "div",
          null,
          h("div", { className: "docs-modal-title" }, h(ehEdicao ? Pencil : Plus, { size: 16 }), " " + tituloModal),
          h(
            "div",
            { className: "docs-modal-sub" },
            "Consultor: ",
            ehEdicao ? editando.consultor?.nome : currentUser?.nome,
            " · ",
            (ehEdicao ? new Date(editando.dataSolicitacao) : new Date()).toLocaleDateString("pt-BR"),
          ),
        ),
        h(
          "button",
          { className: "icon-btn-dark", onClick: onClose, "aria-label": "Fechar", type: "button" },
          h(X, { size: 18 }),
        ),
      ),
      h(
        "form",
        {
          className: "docs-modal-body",
          onSubmit: handleSubmit,
          noValidate: true,
          // Corrigiu algo: o aviso/realce de erro anterior sai do caminho.
          onChange: () => {
            if (erroInfo) setErroInfo(null);
          },
        },
        erroInfo &&
          h(
            "div",
            { className: "login-error", role: "alert", ref: erroRef },
            h(AlertTriangle, { size: 14 }),
            " ",
            erroInfo.msg,
          ),
        ehAtualizacao
          ? h(
              React.Fragment,
              null,
              h(
                "div",
                { className: "homolog-field" + campoErro("cliente") },
                h("label", null, "Cliente já cadastrado"),
                ehEdicao
                  ? h("input", { type: "text", value: editando.cliente, disabled: true })
                  : h(
                      "select",
                      {
                        value: clienteOrigemId,
                        onChange: (e) => setClienteOrigemId(e.target.value),
                        autoFocus: true,
                      },
                      h("option", { value: "" }, "Selecione o cliente..."),
                      clientesCadastrados.map((c) =>
                        h(
                          "option",
                          { key: c.id, value: c.id },
                          c.nome + " — " + (HOMOLOGACAO_STATUS_META[c.status]?.label || c.status),
                        ),
                      ),
                    ),
                !ehEdicao &&
                  clientesCadastrados.length === 0 &&
                  h(
                    "p",
                    { className: "homolog-bases-hint" },
                    "Nenhum cliente cadastrado ainda. Registre o cliente primeiro na aba Homologação.",
                  ),
              ),
              h(
                "div",
                { className: "homolog-field" + campoErro("tipo") },
                h("label", null, "Tipo de atualização"),
                h(
                  "select",
                  { value: tipoAtualizacao, onChange: (e) => setTipoAtualizacao(e.target.value) },
                  h("option", { value: "" }, "Selecione..."),
                  homologacaoTiposComLegado([tipoAtualizacao]).map((t) =>
                    h("option", { key: t, value: t }, t),
                  ),
                ),
              ),
            )
          : h(
              "div",
              { className: "homolog-field" + campoErro("cliente") },
              h("label", null, "Cliente"),
              h("input", {
                type: "text",
                value: cliente,
                onChange: (e) => setCliente(e.target.value),
                placeholder: "Razão social ou nome fantasia do cliente",
                autoFocus: !ehEdicao,
              }),
              !ehEdicao &&
                cliente.trim() &&
                clientesCadastrados.some((c) => normalize(c.nome) === normalize(cliente)) &&
                h(
                  "p",
                  { className: "homolog-bases-hint homolog-dup-hint" },
                  "Este cliente já está cadastrado. Para novos documentos ou atualizações dele, use a aba Atualização de Homologação.",
                ),
            ),
        h(
          "div",
          { className: "homolog-field" + campoErro("prazo") },
          h("label", null, "Prazo de retorno"),
          h("input", { type: "date", value: prazoRetorno, onChange: (e) => setPrazoRetorno(e.target.value) }),
        ),
        h(
          "div",
          { className: "homolog-field" },
          h("label", null, ehAtualizacao ? "Quais bases serão atualizadas?" : "Quais bases serão cadastradas?"),
          h(
            "p",
            { className: "homolog-bases-hint" },
            "Selecione uma ou mais bases.",
          ),
          h(
            "div",
            { className: "homolog-bases-grid" },
            opcoesBases.map((base) =>
              h(
                "label",
                { key: base, className: "homolog-base-chip" + (bases.includes(base) ? " active" : "") },
                h("input", { type: "checkbox", checked: bases.includes(base), onChange: () => toggleBase(base) }),
                base,
              ),
            ),
          ),
        ),
        h(
          "div",
          { className: "homolog-field" },
          h("label", { id: "homolog-formato-label" }, "Formato de envio"),
          h(
            "div",
            { className: "homolog-radio-group homolog-radio-group-3", role: "radiogroup", "aria-labelledby": "homolog-formato-label" },
            HOMOLOGACAO_FORMATOS.map((f) =>
              h(
                "label",
                { key: f.key, className: "homolog-radio" + (formatoEnvio === f.key ? " active" : "") },
                h("input", {
                  type: "radio",
                  name: "formatoEnvio",
                  checked: formatoEnvio === f.key,
                  onChange: () => {
                    setFormatoEnvio(f.key);
                    setErroInfo(null);
                  },
                }),
                f.label,
              ),
            ),
          ),
          formatoMeta && h("p", { className: "homolog-bases-hint homolog-formato-dica" }, formatoMeta.dica),
        ),
        formatoEnvio === "email_cliente" &&
          h(
            "div",
            { className: "homolog-envio-panel" },
            h(
              "div",
              { className: "homolog-field" + campoErro("emailCliente") },
              h("label", null, "E-mail do cliente"),
              h("input", {
                type: "text",
                inputMode: "email",
                autoComplete: "off",
                value: emailCliente,
                onChange: (e) => setEmailCliente(e.target.value),
                placeholder: "contato@cliente.com.br",
                "aria-invalid": erroInfo && erroInfo.campo === "emailCliente" ? "true" : undefined,
              }),
            ),
            h(
              "div",
              { className: "homolog-field" + campoErro("cc") },
              h(
                "label",
                null,
                "E-mails em cópia (CC) ",
                h("span", { className: "homolog-field-hint" }, "(opcional)"),
              ),
              h(HomologacaoEmailsCopia, {
                valor: emailsCopia,
                texto: emailCopiaTexto,
                setTexto: setEmailCopiaTexto,
                onAdicionar: adicionarCopias,
                onRemover: (em) => setEmailsCopia((prev) => prev.filter((x) => x !== em)),
                invalido: erroInfo && erroInfo.campo === "cc",
              }),
            ),
            h(
              "p",
              { className: "homolog-bases-hint homolog-panel-nota" },
              "Os endereços ficam registrados nesta solicitação. Este cadastro não envia e-mail ao cliente.",
            ),
          ),
        formatoEnvio === "plataforma" &&
          h(
            "div",
            { className: "homolog-envio-panel" },
            h(
              "div",
              { className: "homolog-field" + campoErro("url") },
              h("label", null, "URL da plataforma"),
              h("input", {
                type: "text",
                inputMode: "url",
                autoComplete: "off",
                value: urlPlataforma,
                onChange: (e) => setUrlPlataforma(e.target.value),
                placeholder: "https://portal.cliente.com.br",
                "aria-invalid": erroInfo && erroInfo.campo === "url" ? "true" : undefined,
              }),
            ),
            h(
              "div",
              { className: "homolog-panel-grid" },
              h(
                "div",
                { className: "homolog-field" + campoErro("login") },
                h("label", null, "Login ou usuário"),
                h("input", {
                  type: "text",
                  value: login,
                  onChange: (e) => setLogin(e.target.value),
                  placeholder: credenciaisAnteriores ? "Mantido — preencha para substituir" : "Usuário na plataforma",
                  autoComplete: "off",
                }),
              ),
              h(
                "div",
                { className: "homolog-field" + campoErro("senha") },
                h("label", null, "Senha"),
                h(
                  "div",
                  { className: "homolog-pass-wrap" },
                  h("input", {
                    type: senhaVisivel ? "text" : "password",
                    value: senha,
                    onChange: (e) => setSenha(e.target.value),
                    placeholder: credenciaisAnteriores ? "Mantida — preencha para substituir" : "Senha na plataforma",
                    autoComplete: "new-password",
                  }),
                  h(
                    "button",
                    {
                      type: "button",
                      className: "homolog-pass-toggle",
                      onClick: () => setSenhaVisivel((v) => !v),
                      "aria-label": senhaVisivel ? "Ocultar senha" : "Mostrar senha",
                      "aria-pressed": senhaVisivel,
                    },
                    senhaVisivel ? h(EyeOff, { size: 15 }) : h(Eye, { size: 15 }),
                  ),
                ),
              ),
            ),
            h(
              "div",
              { className: "homolog-security-note" },
              h(Lock, { size: 13 }),
              h(
                "span",
                null,
                cofreOk === false
                  ? "O cofre de credenciais não está configurado no servidor: a senha fica só em memória nesta sessão e some ao recarregar a página. Peça ao responsável técnico para ativá-lo."
                  : "Login e senha são criptografados no servidor e nunca aparecem em listas, indicadores ou histórico. Só a equipe responsável consegue revelá-los.",
              ),
            ),
          ),
        h(
          "div",
          { className: "homolog-field" },
          h(
            "label",
            null,
            "Observações importantes ",
            h("span", { className: "homolog-field-hint" }, "(opcional)"),
          ),
          h("textarea", {
            value: observacoes,
            onChange: (e) => setObservacoes(e.target.value),
            placeholder: "Envie tudo o que for relevante para a homologação.",
          }),
        ),
        h(HomologacaoAnexosPicker, {
          anexos: anexos,
          setAnexos: setAnexos,
          onNotify: (msg) => falha(msg, "anexos"),
        }),
        h(
          "div",
          { className: "homolog-form-actions" },
          h(
            "button",
            { type: "button", className: "filters-clear-btn", onClick: onClose, style: { flex: "none" } },
            "Cancelar",
          ),
          h(
            "button",
            {
              type: "submit",
              className: "doc-download-btn",
              disabled: salvando || anexos.some((a) => a.enviando) || (ehAtualizacao && !ehEdicao && clientesCadastrados.length === 0),
            },
            rotuloSubmit,
          ),
        ),
      ),
    ),
  );
}
/** EXTRACAO_MOTIVO_LABEL / motivoParaTexto: traduz os códigos internos de
 *  falha (extração de texto do arquivo OU geração da checklist via IA)
 *  em mensagens claras para quem está usando o portal — nunca mostra um
 *  código técnico cru na tela. */ const EXTRACAO_MOTIVO_LABEL = {
  pdf_sem_texto_reconhecivel:
    "Não foi possível reconhecer texto neste PDF (nem no texto do arquivo, nem via OCR). Tente enviar uma versão mais nítida ou outro formato.",
  ocr_sem_texto_reconhecivel:
    "Não foi possível reconhecer texto nesta imagem. Tente uma foto ou scan mais nítido.",
  biblioteca_word_indisponivel:
    "A leitura de arquivos Word não está disponível neste momento.",
  biblioteca_planilha_indisponivel:
    "A leitura de planilhas Excel não está disponível neste momento.",
  formato_nao_suportado:
    "Este formato de arquivo não é suportado. Envie Word, PDF, Excel, imagem (PNG/JPG) ou texto (TXT/CSV).",
  erro_ao_ler_arquivo: "Não foi possível ler este arquivo agora.",
  texto_vazio: "Não há texto para analisar neste arquivo.",
  nenhum_item_identificado:
    "Não foi possível identificar nenhum item de documentação neste texto/arquivo — confira se a lista está em linhas separadas, uma documentação por linha.",
};
