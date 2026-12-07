/* js/homologacao/detalhe.js — Detalhe da solicitação de homologação. */
function motivoParaTexto(motivo) {
  return (
    EXTRACAO_MOTIVO_LABEL[motivo] ||
    "Não foi possível gerar a checklist a partir deste arquivo agora."
  );
}
/** ITENS_SEM_PASTA_NO_PORTAL: itens de checklist que sabidamente NÃO têm
 *  pasta correspondente no Portal Documental hoje (nunca inventamos uma
 *  categoria/tipo pra eles) — quando um "não localizado" bate com um destes,
 *  a tela mostra de onde a pessoa costuma conseguir esse documento, em vez
 *  de só dizer "não identificado" sem contexto nenhum. Lista pequena e
 *  literal — nunca um chute genérico pra item desconhecido. */ const ITENS_SEM_PASTA_NO_PORTAL =
  [
    {
      // Estende pra "ANTT" também em 2026-09-18 (pedido explícito da
      // Iasmin: "ANTT, que pode ser ANTT ou RNTRC") — mesmo aviso serve
      // pros dois termos, já que é o mesmo documento/órgão emissor.
      match: /\brntrc\b|\bantt\b/i,
      aviso: "O RNTRC (ANTT) não tem pasta no Portal Documental — costuma ser emitido no site da ANTT.",
    },
    {
      match: /\bvisa\b/i,
      aviso:
        "\"Visa\" não tem pasta no Portal Documental — normalmente é emitido pela vigilância sanitária (ANVISA/estadual) ou pela alfândega, dependendo do contexto do pedido.",
    },
  ];
function avisoFonteExterna(descricao) {
  const alvo = ITENS_SEM_PASTA_NO_PORTAL.find((r) => r.match.test(descricao || ""));
  return alvo ? alvo.aviso : null;
}
/** buildResumoZipPlan: monta a numeração final do ZIP a partir da checklist
 *  já resolvida contra os documentos reais da base — segue a ORDEM da
 *  checklist (pedido explícito), com sub-numeração decimal (4, 4.1, 4.2...)
 *  quando um item pede a categoria inteira, e sub-numeração por letra (4a,
 *  4b...) quando o item bate com 2+ documentos válidos do MESMO tipo sem
 *  forma de desempatar ("ambíguo").
 *
 *  Regra de ambiguidade (pedido explícito da Iasmin, 2026-09-17): nunca
 *  escolhe um candidato sozinho, mas também nunca bloqueia — os dois (ou
 *  mais) entram automaticamente no ZIP, e ficam sinalizados à parte no
 *  relatório final pra ela conferir. `exclusoesAmbiguos` é só uma forma de
 *  ela tirar manualmente um candidato específico DEPOIS de ver a prévia
 *  (chave "itemId:docId" -> true quando excluído) — o padrão, sem nenhuma
 *  exclusão, é sempre incluir todos. */ function buildResumoZipPlan(
  itens,
  company,
  exclusoesAmbiguos,
) {
  const numerados = [];
  const ambiguosInformados = [];
  const naoLocalizados = [];
  let contador = 0;
  (itens || []).forEach((item) => {
    const r = matchChecklistItemToCompany(item, company);
    if (r.status === "encontrado") {
      contador++;
      numerados.push({ numero: String(contador), item, doc: r.doc });
    } else if (r.status === "grupo") {
      contador++;
      r.candidatos.forEach((doc, i) => {
        numerados.push({ numero: `${contador}.${i + 1}`, item, doc });
      });
    } else if (r.status === "ambiguo") {
      contador++;
      const incluidos = r.candidatos.filter(
        (doc) => !(exclusoesAmbiguos && exclusoesAmbiguos[`${item.id}:${doc.id}`]),
      );
      incluidos.forEach((doc, i) => {
        numerados.push({
          numero: `${contador}${String.fromCharCode(97 + i)}`,
          item,
          doc,
          ambiguo: true,
        });
      });
      ambiguosInformados.push({ item, candidatos: r.candidatos, incluidos });
    } else {
      naoLocalizados.push({ item, status: r.status });
    }
  });
  return { numerados, ambiguosInformados, naoLocalizados };
}
/** HomologacaoEnvioDetalhe: cartões do detalhe conforme a modalidade de
 *  envio — "E-mail do cliente" (destinatários registrados) e "Acesso à
 *  plataforma do cliente" (URL visível; login/senha mascarados, revelados só
 *  pela equipe responsável). */
function HomologacaoEnvioDetalhe({ homolog: h, isAdmin, revelando, credRevelada, senhaRevelada, onRevelar, onOcultar }) {
  const e = React.createElement;
  const linha = (rotulo, conteudo) =>
    e("div", { className: "homolog-credenciais-row" }, e("span", null, rotulo), e("span", null, conteudo));
  if (h.formatoEnvio === "email_cliente") {
    const cc = h.emailsCopia || [];
    return e(
      "section",
      { className: "section-block homolog-detail-card" },
      e("h3", null, "Envio por e-mail do cliente"),
      e(
        "div",
        { className: "homolog-credenciais" },
        linha("E-mail do cliente", h.emailCliente || "—"),
        linha("Em cópia (CC)", cc.length ? cc.join(", ") : "—"),
        e(
          "div",
          { className: "homolog-security-note" },
          e(Mail, { size: 13 }),
          e(
            "span",
            null,
            "Destinatários registrados nesta solicitação. Nenhum e-mail ao cliente é enviado automaticamente por este cadastro.",
          ),
        ),
      ),
    );
  }
  const ac = h.acessoPlataforma;
  if (h.formatoEnvio !== "plataforma" || !ac) return null;
  const protegidas = !!ac.credenciaisProtegidas;
  const revelado = protegidas ? !!credRevelada : senhaRevelada;
  const loginTxt = protegidas ? (credRevelada ? credRevelada.login || "—" : "••••••••") : ac.login || "—";
  const senhaTxt = revelado
    ? protegidas
      ? credRevelada.senha || "—"
      : homologSenhasSessao[h.id] ||
        "(não disponível nesta sessão — foi definida em outra sessão, ou a página foi recarregada)"
    : "••••••••";
  return e(
    "section",
    { className: "section-block homolog-detail-card" },
    e("h3", null, "Acesso à plataforma do cliente"),
    e(
      "div",
      { className: "homolog-credenciais" },
      linha(
        "URL",
        ac.url
          ? e(
              "a",
              { href: ac.url, target: "_blank", rel: "noopener noreferrer", className: "homolog-link" },
              e("span", null, ac.url),
              e(ChevronRight, { size: 13 }),
            )
          : "—",
      ),
      linha("Login", loginTxt),
      linha("Senha", senhaTxt),
      isAdmin &&
        !revelado &&
        e(
          "button",
          { className: "mini-download-btn", style: { alignSelf: "flex-start" }, onClick: onRevelar, disabled: revelando },
          revelando ? e(Loader2, { size: 13, className: "spin" }) : e(Eye, { size: 13 }),
          " Revelar credenciais",
        ),
      isAdmin &&
        revelado &&
        e(
          "button",
          { className: "mini-download-btn", style: { alignSelf: "flex-start" }, onClick: onOcultar },
          e(EyeOff, { size: 13 }),
          " Ocultar credenciais",
        ),
      !isAdmin &&
        e("p", { className: "empty-note", style: { margin: 0 } }, "Somente a equipe responsável pode revelar login e senha."),
      e(
        "div",
        { className: "homolog-security-note" },
        e(Lock, { size: 13 }),
        e(
          "span",
          null,
          protegidas
            ? "Login e senha ficam criptografados no servidor. Reveladas ou não, nunca aparecem em auditoria, histórico ou na listagem geral."
            : "Esta senha nunca fica salva de forma permanente — só em memória, nesta sessão de quem cadastrou (o cofre de credenciais não estava disponível). Reveladas ou não, nunca aparecem em auditoria, histórico ou na listagem geral.",
        ),
      ),
    ),
  );
}
/** HomologacaoDetailView: espelha o padrão visual de CompanyDetailView
 *  (back-btn + company-header). `onUpdate` grava um objeto TOTALMENTE
 *  MESCLADO (mesmo padrão de ConferenceQueueView) — nunca um patch parcial. */ function HomologacaoDetailView({
  homolog: h,
  currentUser,
  onBack,
  onUpdate,
  onDelete,
  onNotify,
  onView,
  companies,
  onAbrirLote,
  onPublicadoLote,
  onEncaminharTap,
}) {
  // Solicitação vinda do Envio em Lote com ZIP gerado e ainda sem as documentações
  // (todas, na versão mais recente) na pasta de resposta do Drive: copia ao abrir o detalhe.
  // Registros concluídos antes deste recurso continuam sendo atendidos pela primeira condição.
  useEffect(() => {
    if (h.origem !== "envio_lote" || !h.loteId || h.status === "cancelada") return;
    const zipsN = (h.loteResumo && h.loteResumo.zips) || 0;
    const concluidaLegado = h.status === "concluida" && !(h.lotePublicado && h.lotePublicado.completo);
    const pendenteNovo = zipsN > 0 && !(h.lotePublicado && h.lotePublicado.versao === zipsN && h.lotePublicado.completo);
    if (concluidaLegado || pendenteNovo) {
      publicarLoteConcluidoNaPasta(h, currentUser?.nome, onPublicadoLote, onNotify);
    }
  }, [h.id, h.status, h.lotePublicado && h.lotePublicado.versao, h.loteResumo && h.loteResumo.zips]);
  const [senhaRevelada, setSenhaRevelada] = useState(false);
  const [credRevelada, setCredRevelada] = useState(null);
  const [revelando, setRevelando] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [linkEdit, setLinkEdit] = useState(h.linkHomologacao || "");
  // Texto de resposta (2026-11-26): informações escritas (vindas do Envio em Lote ou digitadas aqui) que
  // seguem no corpo do e-mail de conclusão, ao lado dos "Arquivos de resposta".
  const textoRespostaSalvo = typeof h.textoResposta === "string" ? h.textoResposta : "";
  const [textoRespostaEdit, setTextoRespostaEdit] = useState(textoRespostaSalvo);
  useEffect(() => {
    setTextoRespostaEdit(textoRespostaSalvo);
  }, [textoRespostaSalvo]);
  const textoRespostaAlterado = textoRespostaEdit.trim() !== textoRespostaSalvo.trim();
  // Ao abrir uma Homologação vinda do Envio em Lote, traz o texto escrito lá (se o campo ainda não foi
  // editado aqui) — cobre registros criados antes do campo existir, sem depender de abrir o lote.
  useEffect(() => {
    if (h.origem !== "envio_lote" || !h.loteId) return undefined;
    let cancel = false;
    (async () => {
      try {
        const db = await getDb();
        if (!db) return;
        const snap = await db.collection("batch_document_submissions").get();
        const d = snap.docs.find((x) => x.id === h.loteId);
        if (cancel || !d) return;
        const patch = patchTextoRespostaDoLote(h, d.data()) || {};
        // limpa o "Informações do cliente.txt" gravado por versões antigas como arquivo para preencher
        if ((h.arquivosPreenchimento || []).some(ehArquivoPreenchimentoLegadoTexto)) {
          patch.arquivosPreenchimento = mesclarArquivosPreenchimento(d.data().arquivosCliente, h.arquivosPreenchimento);
        }
        if (Object.keys(patch).length > 0) onUpdate(h.id, patch);
      } catch (e) {
        /* sem acesso ao lote agora: o campo segue como está */
      }
    })();
    return () => {
      cancel = true;
    };
  }, [h.id, h.loteId]);
  const [editandoBases, setEditandoBases] = useState(false);
  const [basesEdit, setBasesEdit] = useState(h.bases || []);
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  // anexosResposta (2026-10-01, pedido explícito da Iasmin: "adicione...
  // uma area pra adicionar arquivos, essa area será util para finalizar a
  // homologação caso hajam formulários, pdfs, pasta compactada ou
  // qualquer que seja o arquivo a ser devolvido respondido ao
  // solicitante") — `enviandoAnexoResposta` só controla o selo visual
  // "enviando..." enquanto o upload real acontece; a lista em si vive
  // direto em `h.anexosResposta` (persistida via onUpdate), nunca em
  // estado local solto, pelo mesmo motivo de `alterarStatus`/anexos do
  // Envio em Lote: precisa sobreviver a reabrir a tela.
  const [enviandoAnexoResposta, setEnviandoAnexoResposta] = useState(false);
  const anexoRespostaInputRef = useRef(null);
  // homologacoesInterno: mudar status, excluir a solicitação e revelar as
  // credenciais da plataforma do cliente são a "área interna/restrita"
  // que o Comercial não deve acessar (item 4 do pedido de permissões) —
  // sempre foi exclusivo do Administrador, mesmo antes de existir o
  // perfil Comercial.
  const isAdmin = can(currentUser, "homologacoesInterno");
  // Editar a solicitação: Administrador sempre; o consultor que a criou, enquanto ainda não estiver finalizada.
  const ehDono =
    !!h.consultor?.email &&
    !!currentUser?.email &&
    h.consultor.email.trim().toLowerCase() === currentUser.email.trim().toLowerCase();
  const podeEditar =
    isAdmin || (ehDono && (h.status === "nova" || h.status === "andamento"));
  const fluxoH = homologacaoFluxoDe(h);
  const fluxoMeta = HOMOLOGACAO_FLUXOS[fluxoH];
  const ehAtu = fluxoH === "atualizacao";
  const auditA = (base) => homologAuditAction(fluxoH, base);
  const { atrasada, diasRestantes } = computePrazoInfo(
    h.prazoRetorno,
    h.status,
  );
  const transicoes = HOMOLOGACAO_TRANSICOES[h.status] || [];
  const arquivosPre = (h.arquivosPreenchimento || []).filter((a) => !ehArquivoPreenchimentoLegadoTexto(a));
  const arquivosAguardando = arquivosPre.filter((a) => a.status === "aguardando");
  const [concluindo, setConcluindo] = useState(false);
  const [erroConclusao, setErroConclusao] = useState("");
  function pushHistorico(evento, extra = {}) {
    const entry = {
      at: new Date().toISOString(),
      usuario: currentUser?.nome || "Usuário do portal",
      evento,
      ...extra,
    };
    return [...(h.historico || []), entry];
  }
  // handleConcluir (2026-11-26): a homologação SÓ vira "Concluída" depois que o e-mail de resposta
  // (texto no corpo + anexos) for enviado com sucesso. Qualquer erro: mantém o status e mostra o motivo.
  async function handleConcluir() {
    if (concluindo) return;
    setErroConclusao("");
    const falha = (msg) => {
      setErroConclusao(msg);
      onNotify?.(msg, "error");
      logDocumentAction(auditA("falha_conclusao_homologacao"), { homologacao: h.cliente, motivo: String(msg).slice(0, 200) });
    };
    // 1) validações
    if (enviandoAnexoResposta) return falha("Aguarde o envio dos arquivos de resposta terminar para concluir.");
    if (!h.consultor?.email) {
      return falha("Esta solicitação não tem o e-mail do solicitante registrado, então a resposta não pode ser enviada. Edite a solicitação e informe o consultor.");
    }
    if (arquivosAguardando.length > 0) {
      return falha(
        `Ainda há ${arquivosAguardando.length} arquivo(s) do cliente aguardando preenchimento. Anexe o arquivo preenchido em “Arquivos de resposta” (ou marque como preenchido) antes de concluir.`,
      );
    }
    // 2-3) arquivos da resposta: todos precisam estar salvos no repositório para seguir no e-mail
    const anexosResp = h.anexosResposta || [];
    const respSemRepo = anexosResp.filter((a) => !a.driveFileId);
    if (respSemRepo.length > 0) {
      return falha(
        `${respSemRepo.length === 1 ? "O arquivo" : "Os arquivos"} ${respSemRepo.map((a) => `“${a.nome}”`).join(", ")} não ${respSemRepo.length === 1 ? "foi salvo" : "foram salvos"} no repositório. Remova e anexe novamente em “Arquivos de resposta”.`,
      );
    }
    const agora = new Date().toISOString();
    const textoFinal = textoRespostaEdit.trim().slice(0, TEXTO_CLIENTE_MAX_CHARS);
    // 4) ZIP das documentações do Envio em Lote (vai como anexo, como foi gerado)
    setConcluindo(true);
    let docsLote = [];
    if (h.origem === "envio_lote" && h.loteId) {
      let lote = null;
      try {
        const db = await getDb();
        const snap = db ? await db.collection("batch_document_submissions").get() : null;
        const d = snap ? snap.docs.find((x) => x.id === h.loteId) : null;
        lote = d ? { id: d.id, ...d.data() } : null;
      } catch (e) {
        lote = null;
      }
      if (!lote) {
        setConcluindo(false);
        return falha("Não foi possível ler o Envio em Lote desta homologação para montar os anexos. Tente novamente.");
      }
      const prep = await prepararZipDoLoteParaEmail(h, lote);
      if (!prep.ok) {
        setConcluindo(false);
        return falha(`A homologação não foi concluída. ${prep.erro || ""}`.trim());
      }
      docsLote = prep.docs;
    }
    // 5) envia o e-mail (o backend organiza ZIP x anexos individuais) e espera a confirmação
    const r = await enviarConclusaoHomologacao({
      ...h,
      dataConclusao: agora,
      textoResposta: textoFinal,
      anexosLote: docsLote,
    });
    if (!r.ok) {
      setConcluindo(false);
      return falha(`A homologação não foi concluída porque o e-mail de resposta não foi enviado. ${r.message || ""}`.trim());
    }
    // 6) e-mail confirmado: registra a conclusão
    const patch = {
      status: "concluida",
      dataConclusao: agora,
      ...(textoFinal !== String(h.textoResposta || "") ? { textoResposta: textoFinal } : {}),
      historico: [
        ...pushHistorico("status_alterado", { de: h.status, para: "concluida" }),
        {
          at: agora,
          usuario: currentUser?.nome || "Usuário do portal",
          evento: "email_resposta_enviado",
          para: h.consultor.email,
          anexos: anexosResp.length + docsLote.length,
        },
      ],
    };
    onUpdate(h.id, patch);
    logDocumentAction(auditA("alterou_status_homologacao"), { homologacao: h.cliente, de: h.status, para: "concluida" });
    // cópia das documentações para a pasta de resposta do Drive (como já era): em segundo plano, não bloqueia
    if (h.origem === "envio_lote" && h.loteId) {
      publicarLoteConcluidoNaPasta({ ...h, ...patch }, currentUser?.nome, onPublicadoLote, onNotify);
    }
    setConcluindo(false);
    onNotify?.(`Homologação de "${h.cliente}" concluída. E-mail de resposta enviado para ${h.consultor.email}.`, "info");
  }
  function handleStatusChange(novoStatus) {
    if (novoStatus === "concluida") {
      handleConcluir();
      return;
    }
    const patch = {
      status: novoStatus,
      dataConclusao:
        novoStatus === "concluida" ? new Date().toISOString() : h.dataConclusao,
      historico: pushHistorico("status_alterado", {
        de: h.status,
        para: novoStatus,
      }),
      // texto digitado e ainda não salvo vale ao concluir (vai no e-mail)
      ...(novoStatus === "concluida" && textoRespostaAlterado
        ? { textoResposta: textoRespostaEdit.trim() }
        : {}),
    };
    onUpdate(h.id, patch);
    logDocumentAction(auditA("alterou_status_homologacao"), {
      homologacao: h.cliente,
      de: h.status,
      para: novoStatus,
    });
    // Homologação vinda do Envio em Lote concluída à mão: copia as
    // documentações do lote para a pasta do Drive (em segundo plano).
    if (novoStatus === "concluida" && h.origem === "envio_lote" && h.loteId) {
      publicarLoteConcluidoNaPasta({ ...h, ...patch }, currentUser?.nome, onPublicadoLote, onNotify);
    }
    // Notifica o consultor (pedido da Iasmin, 2026-09-29) só nas transições
    // "em andamento" e "concluída" — de propósito NÃO em "cancelada".
    if (novoStatus === "andamento" || novoStatus === "concluida") {
      notificarHomologacao(novoStatus === "andamento" ? "em_andamento" : "concluida", {
        ...h,
        ...patch,
      });
    }
    onNotify?.(
      `Status de "${h.cliente}" alterado para "${HOMOLOGACAO_STATUS_META[novoStatus]?.label}".`,
      "info",
    );
  }
  // handleReabrir (pedido da Iasmin, 2026-10-08): homologação cancelada pode
  // ser reaberta. Volta para o status em que estava ANTES de ser cancelada
  // (lido do histórico; "nova" se não houver registro), registra o evento
  // "reaberta" no histórico e NÃO dispara e-mail (reabrir não é "em andamento"
  // novo para o consultor — só mudanças de status normais notificam).
  function handleReabrir() {
    if (h.status !== "cancelada") return;
    const hist = h.historico || [];
    let anterior = "nova";
    for (let i = hist.length - 1; i >= 0; i--) {
      const ev = hist[i];
      if (ev && ev.evento === "status_alterado" && ev.para === "cancelada") {
        if (ev.de === "nova" || ev.de === "andamento") anterior = ev.de;
        break;
      }
    }
    const patch = {
      status: anterior,
      historico: pushHistorico("reaberta", { de: "cancelada", para: anterior }),
    };
    onUpdate(h.id, patch);
    logDocumentAction(auditA("reabriu_homologacao"), {
      homologacao: h.cliente,
      de: "cancelada",
      para: anterior,
    });
    onNotify?.(
      `Homologação de "${h.cliente}" reaberta (status: "${HOMOLOGACAO_STATUS_META[anterior]?.label}").`,
      "info",
    );
  }
  async function handleRevelar() {
    if (h.acessoPlataforma && h.acessoPlataforma.credenciaisProtegidas) {
      // Credenciais no cofre criptografado do backend (ver COFRE DE CREDENCIAIS em index.js).
      setRevelando(true);
      const r = await homologCredenciaisApi.revelar(h.id, currentUser?.email);
      setRevelando(false);
      if (!r.ok) {
        onNotify?.(
          r.motivo === "nao_configurado"
            ? "O cofre de credenciais não está configurado no servidor."
            : r.motivo === "inexistente"
              ? "Não há credenciais guardadas para esta solicitação."
              : r.message || "Não foi possível revelar as credenciais agora.",
          "error",
        );
        return;
      }
      setCredRevelada({ login: r.login, senha: r.senha });
    } else {
      setSenhaRevelada(true);
    }
    onUpdate(h.id, { historico: pushHistorico("credenciais_reveladas") });
    logDocumentAction(auditA("revelou_credenciais_homologacao"), {
      homologacao: h.cliente,
    });
  }
  function handleOcultarCredenciais() {
    setSenhaRevelada(false);
    setCredRevelada(null);
  }
  function handleSalvarEdicao(id, patch) {
    onUpdate(id, patch);
    logDocumentAction(auditA("editou_homologacao"), { homologacao: h.cliente });
    setCredRevelada(null);
    setSenhaRevelada(false);
    setEditOpen(false);
    onNotify?.("Solicitação atualizada.", "info");
  }
  const [gerandoPasta, setGerandoPasta] = useState(false);
  async function handleGerarPasta() {
    if (gerandoPasta) return;
    setGerandoPasta(true);
    const r = await garantirPastaDriveHomologacao(h.cliente, h.consultor);
    setGerandoPasta(false);
    if (!r.ok) return onNotify?.("Não foi possível criar a pasta no Drive agora. Tente novamente ou cole o link manualmente.", "error");
    setLinkEdit(r.link);
    onUpdate(h.id, { linkHomologacao: r.link });
    logDocumentAction(auditA("gerou_pasta_drive_homologacao"), { homologacao: h.cliente });
    onNotify?.("Pasta do cliente criada no Drive e link preenchido.", "info");
  }
  function handleSalvarLink() {
    onUpdate(h.id, { linkHomologacao: linkEdit.trim() });
    onNotify?.(ehAtu ? "Link da atualização atualizado." : "Link da homologação atualizado.", "info");
  }
  // handleAnexarArquivosResposta: mesmo upload real já usado em todo o
  // portal (tryPersistUploadedFile — sobe pro Drive oficial, numa subpasta
  // dedicada desta solicitação, via pastaHomologacaoResposta). Acumula num
  // array LOCAL (`atual`) em vez de reler `h.anexosResposta` a cada volta
  // do loop — `h` é a prop desta renderização e NÃO muda sozinha entre os
  // `await`s, então reler `h.anexosResposta` depois do 1º upload perderia
  // esse mesmo arquivo ao persistir o 2º (mesmo cuidado já tomado em
  // EnvioLoteDetailView.handleAnexarArquivo, que só lida com 1 arquivo por
  // vez — aqui precisa valer pra vários arquivos selecionados de uma vez).
  async function handleAnexarArquivosResposta(fileList) {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;
    let atual = [...(h.anexosResposta || [])];
    let preAtual = [...arquivosPre];
    const substituidos = [];
    const aceitos = [];
    let totalProjetado = atual.reduce((s, a) => s + (a.tamanho || 0), 0);
    let vagas = HOMOLOGACAO_MAX_ANEXOS - atual.length;
    for (const file of incoming) {
      if (vagas <= 0) {
        onNotify?.(`Máximo de ${HOMOLOGACAO_MAX_ANEXOS} arquivos de resposta por homologação.`, "info");
        break;
      }
      totalProjetado += file.size;
      if (totalProjetado > HOMOLOGACAO_MAX_ANEXOS_BYTES) {
        onNotify?.(`O total de arquivos de resposta não pode passar de ${formatBytes(HOMOLOGACAO_MAX_ANEXOS_BYTES)}.`, "info");
        break;
      }
      vagas--;
      aceitos.push(file);
    }
    if (aceitos.length === 0) return;
    setEnviandoAnexoResposta(true);
    for (const file of aceitos) {
      const res = await tryPersistUploadedFile(file, {
        pasta: pastaHomologacaoResposta(h.cliente, h.id, h.consultor),
      });
      const novoItem = {
        id: `anexo-resp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        nome: file.name,
        tamanho: file.size,
        tipo: file.type || "application/octet-stream",
        driveFileId: res.ok ? res.driveFileId || null : null,
        assetId: res.ok ? res.assetId || null : null,
        armazenamentoPendente: !(res.ok && (res.driveFileId || res.assetId)),
        assetIssue: res.ok ? null : res.reason,
        enviadoPor: currentUser?.nome || "Usuário do portal",
        enviadoEm: new Date().toISOString(),
      };
      atual = [...atual, novoItem];
      const patchResp = { anexosResposta: atual };
      // Versão preenchida de um arquivo do cliente: marca o arquivo em branco
      // como preenchido (o preenchido passa a ser o que fica na pasta do Drive).
      const corresp = res.ok ? arquivoPreenchimentoCorrespondente(file.name, preAtual) : null;
      if (corresp) {
        preAtual = preAtual.map((a) =>
          a.id === corresp.id
            ? { ...a, status: "preenchido", preenchidoEm: new Date().toISOString(), preenchidoPor: currentUser?.nome || "Usuário do portal", respostaNome: file.name }
            : a,
        );
        patchResp.arquivosPreenchimento = preAtual;
        substituidos.push(corresp.nome);
      }
      onUpdate(h.id, patchResp);
      if (!res.ok) {
        onNotify?.(
          `"${file.name}" anexado (não foi possível salvá-lo no repositório agora — tente reenviar depois).`,
          "error",
        );
      }
    }
    setEnviandoAnexoResposta(false);
    logDocumentAction(auditA("anexou_arquivo_resposta_homologacao"), {
      homologacao: h.cliente,
      quantidade: aceitos.length,
    });
    onNotify?.(
      (aceitos.length === 1 ? "1 arquivo de resposta anexado." : `${aceitos.length} arquivos de resposta anexados.`) +
        (substituidos.length ? ` Arquivo(s) do cliente marcado(s) como preenchido(s): ${substituidos.join(", ")}.` : ""),
      "info",
    );
  }
  function handleSalvarTextoResposta() {
    const texto = textoRespostaEdit.trim().slice(0, TEXTO_CLIENTE_MAX_CHARS);
    onUpdate(h.id, { textoResposta: texto });
    logDocumentAction(auditA("atualizou_texto_resposta_homologacao"), { homologacao: h.cliente });
    onNotify?.("Texto de resposta salvo.", "info");
  }
  function handleMarcarPreenchimento(a, preenchido) {
    onUpdate(h.id, {
      arquivosPreenchimento: arquivosPre.map((x) =>
        x.id === a.id
          ? preenchido
            ? { ...x, status: "preenchido", preenchidoEm: new Date().toISOString(), preenchidoPor: currentUser?.nome || "Usuário do portal" }
            : { ...x, status: "aguardando", preenchidoEm: null, preenchidoPor: null, respostaNome: null }
          : x,
      ),
    });
    logDocumentAction(auditA("marcou_arquivo_preenchido_homologacao"), { homologacao: h.cliente, arquivo: a.nome, preenchido: !!preenchido });
  }
  function handleRemoverAnexoResposta(anexo) {
    onUpdate(h.id, {
      anexosResposta: (h.anexosResposta || []).filter((a) => a.id !== anexo.id),
    });
    logDocumentAction("removeu_arquivo_resposta_homologacao", {
      homologacao: h.cliente,
      arquivo: anexo.nome,
    });
    onNotify?.(`"${anexo.nome}" removido.`, "info");
  }
  function toggleBaseEdit(base) {
    setBasesEdit((prev) =>
      prev.includes(base) ? prev.filter((b) => b !== base) : [...prev, base],
    );
  }
  function handleSalvarBases() {
    onUpdate(h.id, {
      bases: basesEdit,
      historico: pushHistorico("bases_alteradas"),
    });
    setEditandoBases(false);
    onNotify?.("Bases solicitadas atualizadas.", "info");
  }
  function handleCancelarEdicaoBases() {
    setBasesEdit(h.bases || []);
    setEditandoBases(false);
  }
  async function handleExcluir() {
    setExcluindo(true);
    await onDelete?.(h.id);
  }
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "view" },
    /*#__PURE__*/ React.createElement(
      "button",
      { className: "back-btn", onClick: onBack },
      /*#__PURE__*/ React.createElement(ArrowLeft, { size: 15 }),
      " " + fluxoMeta.voltar,
    ),
    /*#__PURE__*/ React.createElement(
      "header",
      { className: "company-header" },
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "company-header-top" },
        /*#__PURE__*/ React.createElement(
          "span",
          { className: "company-header-tag" },
          fluxoMeta.tag,
        ),
        /*#__PURE__*/ React.createElement(HomologacaoStatusBadge, {
          status: h.status,
          atrasada: atrasada,
        }),
      ),
      /*#__PURE__*/ React.createElement("h1", null, h.cliente),
      ehAtu &&
        h.tipoAtualizacao &&
        /*#__PURE__*/ React.createElement(
          "p",
          { className: "company-header-legal homolog-tipo-line" },
          "Tipo de atualização: ",
          /*#__PURE__*/ React.createElement("strong", null, h.tipoAtualizacao),
        ),
      /*#__PURE__*/ React.createElement(
        "p",
        { className: "company-header-legal" },
        "Consultor: ",
        h.consultor?.nome,
        h.consultor?.email ? ` (${h.consultor.email})` : "",
        " · Solicitada em ",
        formatAuditWhen(new Date(h.dataSolicitacao)),
      ),
      !ehAtu &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "homolog-tap-bloco" },
          /*#__PURE__*/ React.createElement(HomologTapEncaminhamento, { h, currentUser, onEncaminhar: onEncaminharTap, variante: "detalhe" }),
        ),
      !isAdmin &&
        podeEditar &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "homolog-status-actions" },
          /*#__PURE__*/ React.createElement(
            "button",
            { className: "doc-view-btn", onClick: () => setEditOpen(true) },
            /*#__PURE__*/ React.createElement(Pencil, { size: 14 }),
            " Editar solicitação",
          ),
        ),
      isAdmin &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "homolog-status-actions" },
          podeEditar &&
            /*#__PURE__*/ React.createElement(
              "button",
              { className: "doc-view-btn", onClick: () => setEditOpen(true) },
              /*#__PURE__*/ React.createElement(Pencil, { size: 14 }),
              " Editar solicitação",
            ),
          transicoes.map((t) =>
            /*#__PURE__*/ React.createElement(
              "button",
              {
                key: t,
                className: "doc-view-btn",
                // Trava durante o envio dos arquivos de resposta (2026-10-01,
                // corrigindo o relato da Iasmin de um e-mail de "Concluída"
                // sem os anexos): evita marcar como concluída NO MEIO do
                // upload, antes do arquivo ganhar o driveFileId que o e-mail
                // precisa pra anexar de verdade.
                disabled: enviandoAnexoResposta || concluindo,
                title: enviandoAnexoResposta
                  ? "Aguarde o envio dos arquivos de resposta terminar."
                  : undefined,
                onClick: () => handleStatusChange(t),
              },
              t === "concluida" && concluindo ? "Enviando e-mail de resposta…" : ["Marcar como ", HOMOLOGACAO_STATUS_META[t]?.label],
            ),
          ),
          // Reabrir: só quando cancelada (pedido da Iasmin, 2026-10-08).
          h.status === "cancelada" &&
            /*#__PURE__*/ React.createElement(
              "button",
              {
                className: "doc-view-btn homolog-reopen-btn",
                onClick: handleReabrir,
                title: "Reabrir esta homologação cancelada (Administrador)",
              },
              ehAtu ? "Reabrir atualização" : "Reabrir homologação",
            ),
          // Excluir: pedido explícito da Iasmin (2026-09-18) — botão só na
          // área interna de cada homologação, restrito a Administrador
          // (mesmo gate de excluirDocumentoConfirmado), sempre disponível
          // (mesmo em status final, sem transições de status restantes),
          // nunca um clique único — abre a confirmação abaixo primeiro.
          !confirmandoExclusao &&
            /*#__PURE__*/ React.createElement(
              "button",
              {
                className: "doc-view-btn homolog-delete-btn",
                onClick: () => setConfirmandoExclusao(true),
                title: "Excluir esta solicitação de homologação (Administrador)",
              },
              /*#__PURE__*/ React.createElement(XCircle, { size: 14 }),
              ehAtu ? " Excluir atualização" : " Excluir homologação",
            ),
        ),
      isAdmin &&
        confirmandoExclusao &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "doc-row-delete-confirm homolog-delete-confirm" },
          /*#__PURE__*/ React.createElement(
            "span",
            null,
            `Excluir ${ehAtu ? "a atualização de homologação" : "a homologação"} de "${h.cliente}"? Isso remove o registro definitivamente e não pode ser desfeito.`,
          ),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "doc-row-delete-confirm-actions" },
            /*#__PURE__*/ React.createElement(
              "button",
              {
                className: "doc-row-delete-confirm-btn",
                disabled: excluindo,
                onClick: handleExcluir,
              },
              excluindo
                ? /*#__PURE__*/ React.createElement(Loader2, {
                    size: 12,
                    className: "spin",
                  })
                : null,
              "Confirmar exclusão",
            ),
            /*#__PURE__*/ React.createElement(
              "button",
              {
                className: "filters-clear-btn filters-clear-inline",
                disabled: excluindo,
                onClick: () => setConfirmandoExclusao(false),
              },
              "Cancelar",
            ),
          ),
        ),
      erroConclusao &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "homolog-conclusao-erro", role: "alert", "data-testid": "erro-conclusao" },
          /*#__PURE__*/ React.createElement(XCircle, { size: 16 }),
          /*#__PURE__*/ React.createElement("span", null, erroConclusao),
        ),
    ),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "kpi-grid kpi-grid-4" },
      /*#__PURE__*/ React.createElement(KpiCard, {
        icon: Calendar,
        label: "Prazo de retorno",
        value: isoDateToBR(h.prazoRetorno),
        sub:
          diasRestantes === null
            ? undefined
            : atrasada
              ? `${Math.abs(diasRestantes)} dia(s) em atraso`
              : `${diasRestantes} dia(s) restante(s)`,
        tone: atrasada ? "danger" : "default",
      }),
      /*#__PURE__*/ React.createElement(KpiCard, {
        icon: Mail,
        label: "Formato de envio",
        value: homologacaoFormatoLabel(h.formatoEnvio),
      }),
      /*#__PURE__*/ React.createElement(KpiCard, {
        icon: Package,
        label: ehAtu ? "Bases envolvidas" : "Bases solicitadas",
        value: h.bases?.length || 0,
      }),
      /*#__PURE__*/ React.createElement(KpiCard, {
        icon: FolderArchive,
        label: "Anexos",
        value: h.anexos?.length || 0,
      }),
    ),
    /*#__PURE__*/ React.createElement(HomologacaoLoteCard, {
      homolog: h,
      onAbrirLote: onAbrirLote,
      currentUser: currentUser,
    }),
    /*#__PURE__*/ React.createElement(
      "section",
      { className: "section-block homolog-detail-card" },
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "homolog-bases-section-head" },
        /*#__PURE__*/ React.createElement("h3", null, ehAtu ? "Bases envolvidas" : "Bases para homologação"),
        !editandoBases &&
          /*#__PURE__*/ React.createElement(
            "button",
            {
              type: "button",
              className: "mini-download-btn",
              onClick: () => {
                setBasesEdit(h.bases || []);
                setEditandoBases(true);
              },
            },
            "Editar",
          ),
      ),
      !editandoBases
        ? h.bases && h.bases.length > 0
          ? /*#__PURE__*/ React.createElement(
              "div",
              { className: "homolog-bases-badges" },
              h.bases.map((base) =>
                /*#__PURE__*/ React.createElement(
                  "span",
                  { key: base, className: "homolog-base-badge" },
                  base,
                ),
              ),
            )
          : /*#__PURE__*/ React.createElement(
              "p",
              { className: "empty-note", style: { margin: 0 } },
              "Nenhuma base selecionada ainda.",
            )
        : /*#__PURE__*/ React.createElement(
            React.Fragment,
            null,
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "homolog-bases-grid" },
              HOMOLOGACAO_BASES.map((base) =>
                /*#__PURE__*/ React.createElement(
                  "label",
                  {
                    key: base,
                    className:
                      "homolog-base-chip" +
                      (basesEdit.includes(base) ? " active" : ""),
                  },
                  /*#__PURE__*/ React.createElement("input", {
                    type: "checkbox",
                    checked: basesEdit.includes(base),
                    onChange: () => toggleBaseEdit(base),
                  }),
                  base,
                ),
              ),
            ),
            /*#__PURE__*/ React.createElement(
              "div",
              {
                className: "homolog-form-actions",
                style: {
                  borderTop: "none",
                  paddingTop: 12,
                  position: "static",
                },
              },
              /*#__PURE__*/ React.createElement(
                "button",
                {
                  type: "button",
                  className: "filters-clear-btn",
                  style: { flex: "none" },
                  onClick: handleCancelarEdicaoBases,
                },
                "Cancelar",
              ),
              /*#__PURE__*/ React.createElement(
                "button",
                {
                  type: "button",
                  className: "doc-download-btn",
                  onClick: handleSalvarBases,
                },
                "Salvar bases",
              ),
            ),
          ),
    ),
    h.formatoEnvio === "plataforma" &&
      /*#__PURE__*/ React.createElement(HomologacaoEnvioDetalhe, {
        homolog: h,
        isAdmin: isAdmin,
        revelando: revelando,
        credRevelada: credRevelada,
        senhaRevelada: senhaRevelada,
        onRevelar: handleRevelar,
        onOcultar: handleOcultarCredenciais,
      }),
    arquivosPre.length > 0 &&
      /*#__PURE__*/ React.createElement(
        "section",
        { className: "section-block homolog-detail-card", "data-testid": "arquivos-preenchimento" },
        /*#__PURE__*/ React.createElement("h3", null, "Arquivos para preenchimento"),
        /*#__PURE__*/ React.createElement(
          "p",
          { className: "homolog-bases-hint" },
          arquivosAguardando.length > 0
            ? "O cliente enviou arquivo(s) para preenchimento. As documentações já foram processadas, mas esta solicitação só pode ser concluída depois que o arquivo for preenchido. Baixe, preencha e anexe a versão preenchida em “Arquivos de resposta” — ela substitui a versão em branco."
            : "Todos os arquivos do cliente foram preenchidos. A versão preenchida está em “Arquivos de resposta” e na pasta do Drive desta solicitação.",
        ),
        /*#__PURE__*/ React.createElement(
          "ul",
          { className: "homolog-anexos-list" },
          arquivosPre.map((a) =>
            /*#__PURE__*/ React.createElement(
              "li",
              { key: a.id, className: "homolog-anexo-item", "data-testid": "arquivo-preenchimento" },
              /*#__PURE__*/ React.createElement(FileText, { size: 14 }),
              /*#__PURE__*/ React.createElement("span", { className: "homolog-anexo-nome" }, a.nome),
              /*#__PURE__*/ React.createElement(
                "span",
                { className: "status-badge " + (a.status === "preenchido" ? "status-ok" : "status-andamento") },
                a.status === "preenchido" ? "Preenchido" : "Aguardando preenchimento",
              ),
              /*#__PURE__*/ React.createElement(
                "button",
                { className: "mini-download-btn", onClick: () => viewHomologAnexo(a, { onView, onNotify }) },
                /*#__PURE__*/ React.createElement(Eye, { size: 13 }),
                " Ver",
              ),
              /*#__PURE__*/ React.createElement(
                "button",
                { className: "mini-download-btn", onClick: () => downloadHomologAnexo(a, { onNotify }) },
                /*#__PURE__*/ React.createElement(Download, { size: 13 }),
                " Baixar",
              ),
              /*#__PURE__*/ React.createElement(
                "button",
                { className: "mini-download-btn", "data-testid": "marcar-preenchido", onClick: () => handleMarcarPreenchimento(a, a.status !== "preenchido") },
                a.status === "preenchido" ? "Reabrir" : "Marcar como preenchido",
              ),
            ),
          ),
        ),
      ),
    // Arquivos de resposta (2026-10-01, pedido explícito da Iasmin): área
    // pra anexar o que será devolvido ao solicitante pra finalizar a
    // homologação — formulário preenchido, PDF, pasta compactada, ou
    // qualquer outro arquivo. Fica ACIMA de "Link da homologação", como
    // pedido. Ao marcar a homologação como "Concluída", estes arquivos vão
    // em anexo no e-mail enviado ao consultor (ver handleStatusChange
    // acima + notificarHomologacao + /api/homologacao/notify em index.js).
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "homolog-resposta-grid" },
    /*#__PURE__*/ React.createElement(
      "section",
      { className: "section-block homolog-detail-card" },
      /*#__PURE__*/ React.createElement("h3", null, "Arquivos de resposta"),
      /*#__PURE__*/ React.createElement(
        "p",
        { className: "homolog-bases-hint" },
        "Anexe aqui o que deve ser devolvido ao solicitante para finalizar esta homologação — formulário preenchido, PDF, pasta compactada etc. Ao marcar como “Concluída”, estes arquivos vão automaticamente em anexo no e-mail enviado ao consultor.",
      ),
      /*#__PURE__*/ React.createElement(
        "div",
        {
          className: "homolog-dropzone",
          onDragOver: (e) => e.preventDefault(),
          onDrop: (e) => {
            e.preventDefault();
            handleAnexarArquivosResposta(e.dataTransfer.files);
          },
          onClick: () => anexoRespostaInputRef.current?.click(),
          role: "button",
          tabIndex: 0,
        },
        enviandoAnexoResposta
          ? /*#__PURE__*/ React.createElement(Loader2, { size: 20, className: "spin" })
          : /*#__PURE__*/ React.createElement(FolderArchive, { size: 20 }),
        /*#__PURE__*/ React.createElement(
          "span",
          null,
          enviandoAnexoResposta
            ? "Enviando..."
            : "Arraste arquivos aqui ou clique para selecionar",
        ),
        /*#__PURE__*/ React.createElement("input", {
          ref: anexoRespostaInputRef,
          type: "file",
          multiple: true,
          hidden: true,
          onChange: (e) => {
            handleAnexarArquivosResposta(e.target.files);
            e.target.value = "";
          },
        }),
      ),
      (!h.anexosResposta || h.anexosResposta.length === 0) &&
        !enviandoAnexoResposta &&
        /*#__PURE__*/ React.createElement(
          "p",
          { className: "empty-note" },
          "Nenhum arquivo de resposta anexado ainda.",
        ),
      h.anexosResposta &&
        h.anexosResposta.length > 0 &&
        /*#__PURE__*/ React.createElement(
          "ul",
          { className: "homolog-anexos-list" },
          h.anexosResposta.map((a) =>
            /*#__PURE__*/ React.createElement(
              "li",
              { key: a.id, className: "homolog-anexo-item" },
              /*#__PURE__*/ React.createElement(FileText, { size: 14 }),
              /*#__PURE__*/ React.createElement(
                "span",
                { className: "homolog-anexo-nome" },
                a.nome,
              ),
              /*#__PURE__*/ React.createElement(
                "span",
                { className: "homolog-anexo-tamanho" },
                formatBytes(a.tamanho),
              ),
              /*#__PURE__*/ React.createElement(
                "button",
                {
                  className: "mini-download-btn",
                  onClick: () => viewHomologAnexo(a, { onView, onNotify }),
                },
                /*#__PURE__*/ React.createElement(Eye, { size: 13 }),
                " Ver",
              ),
              /*#__PURE__*/ React.createElement(
                "button",
                {
                  className: "mini-download-btn",
                  onClick: () => downloadHomologAnexo(a, { onNotify }),
                },
                /*#__PURE__*/ React.createElement(Download, { size: 13 }),
                " Baixar",
              ),
              /*#__PURE__*/ React.createElement(
                "button",
                {
                  className: "mini-download-btn",
                  onClick: () => handleRemoverAnexoResposta(a),
                },
                /*#__PURE__*/ React.createElement(Trash2, { size: 13 }),
                " Remover",
              ),
            ),
          ),
        ),
      h.anexosResposta &&
        h.anexosResposta.some((a) => a.armazenamentoPendente) &&
        /*#__PURE__*/ React.createElement(
          "p",
          { className: "empty-note" },
          "Um ou mais arquivos não foram salvos de forma permanente agora (backend indisponível no momento do envio) — continuam disponíveis para Ver/Baixar só enquanto esta página não recarrega, e não serão incluídos no e-mail de conclusão. Reenvie o arquivo para tentar salvar de verdade.",
        ),
    ),
    /*#__PURE__*/ React.createElement(
      "section",
      { className: "section-block homolog-detail-card", "data-testid": "texto-resposta-card" },
      /*#__PURE__*/ React.createElement("h3", null, "Texto de resposta"),
      /*#__PURE__*/ React.createElement(
        "p",
        { className: "homolog-bases-hint" },
        "Texto escrito no Envio de Documentações em Lote para este cliente. Edite como um texto normal. Ao marcar como “Concluída”, ele vai no corpo do e-mail enviado ao consultor, junto com os arquivos de resposta.",
      ),
      /*#__PURE__*/ React.createElement("textarea", {
        className: "homolog-texto-resposta",
        "data-testid": "texto-resposta",
        rows: 8,
        maxLength: TEXTO_CLIENTE_MAX_CHARS,
        value: textoRespostaEdit,
        onChange: (e) => setTextoRespostaEdit(e.target.value),
        placeholder: "Nenhum texto escrito ainda. Digite aqui o texto de resposta ao solicitante.",
      }),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "homolog-texto-resposta-acoes" },
        /*#__PURE__*/ React.createElement(
          "button",
          {
            type: "button",
            className: "mini-download-btn",
            "data-testid": "texto-resposta-salvar",
            disabled: !textoRespostaAlterado,
            onClick: handleSalvarTextoResposta,
          },
          "Salvar texto",
        ),
        textoRespostaAlterado &&
          /*#__PURE__*/ React.createElement("span", { className: "homolog-bases-hint" }, "Alterações não salvas"),
      ),
    ),
    ),
    /*#__PURE__*/ React.createElement(
      "section",
      { className: "section-block homolog-detail-card" },
      /*#__PURE__*/ React.createElement("h3", null, ehAtu ? "Link da atualização" : "Link da homologação"),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "homolog-link-row" },
        /*#__PURE__*/ React.createElement("input", {
          type: "text",
          value: linkEdit,
          onChange: (e) => setLinkEdit(e.target.value),
          placeholder: "Link da pasta/homologação (ex.: Google Drive)",
        }),
        /*#__PURE__*/ React.createElement(
          "button",
          { className: "mini-download-btn", onClick: handleSalvarLink },
          "Salvar link",
        ),
        !h.linkHomologacao &&
          /*#__PURE__*/ React.createElement(
            "button",
            { type: "button", className: "mini-download-btn", onClick: handleGerarPasta, disabled: gerandoPasta, "data-testid": "gerar-pasta-drive" },
            gerandoPasta ? "Criando pasta..." : "Gerar pasta no Drive",
          ),
        h.linkHomologacao &&
          /*#__PURE__*/ React.createElement(
            "a",
            {
              className: "mini-download-btn",
              href: h.linkHomologacao,
              target: "_blank",
              rel: "noreferrer",
            },
            /*#__PURE__*/ React.createElement(Send, { size: 13 }),
            " Abrir homologação",
          ),
      ),
    ),
    h.observacoes &&
      /*#__PURE__*/ React.createElement(
        "section",
        { className: "section-block homolog-detail-card" },
        /*#__PURE__*/ React.createElement("h3", null, "Observações"),
        /*#__PURE__*/ React.createElement(
          "p",
          { className: "lede", style: { maxWidth: "none" } },
          h.observacoes,
        ),
      ),
    /*#__PURE__*/ React.createElement(
      "section",
      { className: "section-block homolog-detail-card" },
      /*#__PURE__*/ React.createElement("h3", null, "Anexos recebidos do solicitante"),
      (!h.anexos || h.anexos.length === 0) &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "empty-state" },
          "Nenhum anexo enviado.",
        ),
      h.anexos &&
        h.anexos.length > 0 &&
        /*#__PURE__*/ React.createElement(
          "ul",
          { className: "homolog-anexos-list" },
          h.anexos.map((a) =>
            /*#__PURE__*/ React.createElement(
              "li",
              { key: a.id, className: "homolog-anexo-item" },
              /*#__PURE__*/ React.createElement(FileText, { size: 14 }),
              /*#__PURE__*/ React.createElement(
                "span",
                { className: "homolog-anexo-nome" },
                a.nome,
              ),
              /*#__PURE__*/ React.createElement(
                "span",
                { className: "homolog-anexo-tamanho" },
                formatBytes(a.tamanho),
              ),
              /*#__PURE__*/ React.createElement(
                "button",
                {
                  className: "mini-download-btn",
                  onClick: () => viewHomologAnexo(a, { onView, onNotify }),
                },
                /*#__PURE__*/ React.createElement(Eye, { size: 13 }),
                " Ver",
              ),
              /*#__PURE__*/ React.createElement(
                "button",
                {
                  className: "mini-download-btn",
                  onClick: () => downloadHomologAnexo(a, { onNotify }),
                },
                /*#__PURE__*/ React.createElement(Download, { size: 13 }),
                " Baixar",
              ),
            ),
          ),
        ),
      h.anexos &&
        h.anexos.some((a) => a.armazenamentoPendente) &&
        /*#__PURE__*/ React.createElement(
          "p",
          { className: "empty-note" },
          "Um ou mais anexos não foram salvos de forma permanente agora (backend indisponível no momento do envio) — continuam disponíveis para Ver/Baixar só enquanto esta página não recarrega. Reenvie o anexo para tentar salvar de verdade.",
        ),
    ),
    /*#__PURE__*/ React.createElement(
      "section",
      { className: "section-block homolog-detail-card" },
      /*#__PURE__*/ React.createElement("h3", null, "Histórico"),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "homolog-historico" },
        [...(h.historico || [])]
          .reverse()
          .map((ev, i) =>
            /*#__PURE__*/ React.createElement(
              "div",
              { key: i, className: "homolog-historico-item" },
              ev.evento === "criada"
                ? /*#__PURE__*/ React.createElement(Plus, { size: 14 })
                : ev.evento === "credenciais_reveladas"
                  ? /*#__PURE__*/ React.createElement(Eye, { size: 14 })
                  : ev.evento === "editada"
                    ? /*#__PURE__*/ React.createElement(Pencil, { size: 14 })
                    : ev.evento === "bases_alteradas"
                    ? /*#__PURE__*/ React.createElement(FileSearch, {
                        size: 14,
                      })
                    : /*#__PURE__*/ React.createElement(CheckCircle2, {
                        size: 14,
                      }),
              /*#__PURE__*/ React.createElement(
                "div",
                null,
                /*#__PURE__*/ React.createElement(
                  "div",
                  null,
                  ev.evento === "criada" &&
                    (ev.origem === "envio_lote"
                      ? `${ev.usuario} registrou esta solicitação pelo Envio de Documentações em Lote.`
                      : `${ev.usuario} registrou esta homologação.`),
                  ev.evento === "status_alterado" &&
                    `${ev.usuario} alterou o status de "${HOMOLOGACAO_STATUS_META[ev.de]?.label || ev.de}" para "${HOMOLOGACAO_STATUS_META[ev.para]?.label || ev.para}"${ev.origem === "envio_lote" ? (ev.motivo === "arquivos_para_preencher" ? " (automático: há arquivo do cliente aguardando preenchimento)" : " (automático, acompanhando o envio em lote)") : ""}.`,
                  ev.evento === "email_resposta_enviado" &&
                    `${ev.usuario} enviou o e-mail de resposta para ${ev.para}${ev.anexos > 0 ? ` (${ev.anexos} arquivo(s))` : ""}.`,
                  ev.evento === "reaberta" &&
                    `${ev.usuario} reabriu a homologação (voltou para "${HOMOLOGACAO_STATUS_META[ev.para]?.label || ev.para}").`,
                  ev.evento === "lote_publicado_drive" &&
                    `${ev.usuario} publicou as documentações do lote${ev.versaoZip ? ` (ZIP versão ${ev.versaoZip})` : ""} na pasta de resposta do Drive (${ev.arquivos} arquivo(s))${ev.documentos && ev.documentos.length > 0 ? `: ${ev.documentos.slice(0, 6).join("; ")}${ev.documentos.length > 6 ? `; e mais ${ev.documentos.length - 6}` : ""}` : ""}${ev.falhas > 0 ? `; ${ev.falhas} não puderam ser enviados e serão tentados de novo` : ""}.`,
                  ev.evento === "credenciais_reveladas" &&
                    `${ev.usuario} revelou as credenciais de acesso.`,
                  ev.evento === "bases_alteradas" &&
                    `${ev.usuario} atualizou as bases solicitadas.`,
                  ev.evento === "editada" &&
                    `${ev.usuario} editou os dados da solicitação.`,
                  ev.evento === "encaminhado_tap" &&
                    `${ev.usuario} encaminhou o cliente ao Termo de Abertura de Projeto.`,
                ),
                /*#__PURE__*/ React.createElement(
                  "div",
                  { className: "homolog-historico-when" },
                  formatAuditWhen(new Date(ev.at)),
                ),
              ),
            ),
          ),
      ),
    ),
    editOpen &&
      /*#__PURE__*/ React.createElement(NovaHomologacaoModal, {
        editando: h,
        onSave: handleSalvarEdicao,
        onClose: () => setEditOpen(false),
        onNotify: onNotify,
        currentUser: currentUser,
        companies: companies,
      }),
  );
}
/** HomologacaoView: tela de nível superior do módulo — mantém toda a
 *  navegação interna (aba ↔ aba, lista ↔ detalhe, abrir/fechar modal) em
 *  estado próprio, sem tocar no roteamento do GrupoprimaPortal. Mesmo padrão
 *  de persistência best-effort de ConferenceQueueView/AuditLogView: usa a
 *  capability "db" quando disponível; em memória, para a sessão atual,
 *  quando não.
 *
 *  Duas abas (2026-10-20), sobre a MESMA coleção "homologacoes", separadas
 *  pelo campo `fluxo` (ver homologacaoFluxoDe): "Homologação" (novos
 *  clientes) e "Atualização de Homologação" (nova demanda documental de
 *  cliente já cadastrado). Indicadores, filtros e listagem de cada aba só
 *  enxergam os registros do próprio fluxo. */ function HomologacaoView({ currentUser, onNotify, onView, companies, registroAlvo, onRegistroAlvoConsumido, onIrParaRegistro, crmPrefill, onCrmPrefillConsumed, onCriadaDoCrm }) {
  const h = React.createElement;
  const [items, setItems] = useState([]);
  const [dbBacked, setDbBacked] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [aba, setAba] = useState("homologacao");
  const [modalFluxo, setModalFluxo] = useState(null);
  // CRM Comercial: negócio ganho -> abre a solicitação já preenchida (a pessoa revisa e confirma; nada é criado sozinho).
  const [dadosCrm, setDadosCrm] = useState(null);
  useEffect(() => {
    if (!crmPrefill) return;
    setDadosCrm(crmPrefill);
    setAba("homologacao");
    setModalFluxo("homologacao");
    onCrmPrefillConsumed?.();
  }, [crmPrefill]);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const FILTROS_VAZIOS = { cliente: "", consultor: "", status: "", tipo: "", inicio: "", fim: "" };
  const [filtrosPorAba, setFiltrosPorAba] = useState({
    homologacao: { ...FILTROS_VAZIOS },
    atualizacao: { ...FILTROS_VAZIOS },
  });
  const filtros = filtrosPorAba[aba];
  function setFiltro(campo, valor) {
    setFiltrosPorAba((prev) => ({ ...prev, [aba]: { ...prev[aba], [campo]: valor } }));
  } // itemsMemoria: cópia local que preserva os anexos com bytes reais desta
  // sessão (_localFile/_localUrl) — a versão em "db" nunca carrega esses
  // campos (não são serializáveis nem devem ser compartilhados).
  const itemsMemoriaRef = useRef({});
  // Abrir direto um registro (vindo do detalhe do Envio em Lote)
  useEffect(() => {
    if (!registroAlvo || registroAlvo.view !== "homologacao") return;
    const alvo = items.find((it) => it.id === registroAlvo.id);
    if (!alvo) {
      if (dbBacked) {
        onNotify?.("O registro de Homologação vinculado não foi encontrado.", "info");
        onRegistroAlvoConsumido?.();
      }
      return;
    }
    setAba(homologacaoFluxoDe(alvo));
    setSelectedId(alvo.id);
    onRegistroAlvoConsumido?.();
  }, [registroAlvo, items, dbBacked]);
  useEffect(() => {
    let unsub = null;
    let cancelled = false;
    getDb().then((db) => {
      if (cancelled || !db) return;
      const col = db.collection("homologacoes");
      unsub = col.onSnapshot(
        (snap) => {
          if (cancelled) return;
          setDbBacked(true);
          setItems(
            snap.docs
              .map((d) => {
                const data = d.data();
                const mem = itemsMemoriaRef.current[data.id];
                return mem ? { ...data, anexos: mem.anexos } : data;
              })
              .filter((data) => registroVisivelAoUsuario(data.consultor, currentUser)), // consultor só vê os próprios
          );
        },
        () => {},
      );
    });
    return () => {
      cancelled = true;
      if (unsub) unsub();
    };
  }, [currentUser && currentUser.email, currentUser && currentUser.perfil]);
  function persist(item) {
    itemsMemoriaRef.current[item.id] = item;
    setItems((prev) => {
      const exists = prev.some((it) => it.id === item.id);
      return exists
        ? prev.map((it) => (it.id === item.id ? item : it))
        : [item, ...prev];
    });
    getDb()
      .then((db) => {
        if (!db) return;
        const { ...toSave } = item; // remove qualquer campo local não serializável dos anexos antes de gravar
        toSave.anexos = (item.anexos || []).map(
          ({ _localFile, _localUrl, enviando, ...meta }) => meta,
        );
        return db
          .collection("homologacoes")
          .doc(item.id)
          .set(toSave)
          .catch(() => {});
      })
      .catch(() => {});
  }
  function handleCreate(item) {
    persist(item);
    setModalFluxo(null);
    setDadosCrm(null);
    if (item.origemCrm) onCriadaDoCrm?.(item);
    const fluxoItem = homologacaoFluxoDe(item);
    logDocumentAction(homologAuditAction(fluxoItem, "criou_homologacao"), {
      homologacao: item.cliente,
      consultor: item.consultor?.nome,
      ...(fluxoItem === "atualizacao" ? { tipoAtualizacao: item.tipoAtualizacao } : {}),
    });
    // Avisa por e-mail (pedido da Iasmin, 2026-09-29) — fire-and-forget,
    // nunca bloqueia a criação em si.
    notificarHomologacao("nova_solicitacao", item);
    onNotify?.(
      fluxoItem === "atualizacao"
        ? `Atualização de homologação de "${item.cliente}" registrada.`
        : `Homologação de "${item.cliente}" registrada.`,
      "info",
    );
  }
  function handleUpdate(id, patch) {
    const atual =
      items.find((it) => it.id === id) || itemsMemoriaRef.current[id];
    if (!atual) return;
    persist({ ...atual, ...patch });
  }
  /** handleEncaminharTap: cria a abertura de cliente no Termo de Abertura de
   *  Projeto a partir de uma Homologação concluída (confirmação feita no botão).
   *  Id fixo da abertura + marcador no registro + checagem na coleção = nunca
   *  duplica, nem com clique duplo, nem em duas abas. */
  const encaminhandoTapRef = useRef({});
  async function handleEncaminharTap(id) {
    const atual = itemsMemoriaRef.current[id] || items.find((it) => it.id === id);
    if (!atual) return { ok: false, erro: "Homologação não encontrada." };
    if (encaminhandoTapRef.current[id]) return { ok: false, erro: "Encaminhamento em andamento." };
    const res = finCriarSolicitacaoDeHomologacao(atual, currentUser, finModeloAtual().versao || null);
    if (!res.ok) {
      onNotify?.(res.erro, "error");
      return res;
    }
    encaminhandoTapRef.current[id] = true;
    try {
      const db = await getDb();
      if (!db) {
        onNotify?.("O armazenamento persistente não está disponível agora; não foi possível encaminhar. Tente novamente em instantes.", "error");
        return { ok: false, erro: "Armazenamento indisponível." };
      }
      const col = db.collection(FIN_COLECAO_SOLICITACOES);
      const snap = await col.get();
      const existente = snap.docs
        .map((d) => d.data())
        .find((x) => x && (x.id === res.item.id || (x.origemHomologacao && x.origemHomologacao.homologacaoId === id)));
      const tapId = existente ? existente.id : res.item.id;
      if (!existente) await col.doc(res.item.id).set(res.item);
      const agora = new Date().toISOString();
      const ultimo = itemsMemoriaRef.current[id] || atual;
      persist({
        ...ultimo,
        encaminhadoTap: { tapId, em: agora, por: currentUser?.nome || "Usuário do portal", porEmail: currentUser?.email || "" },
        historico: [...(ultimo.historico || []), { at: agora, usuario: currentUser?.nome || "Usuário do portal", evento: "encaminhado_tap", tapId }],
      });
      logDocumentAction("encaminhou_homologacao_termo_abertura", { homologacao: atual.cliente, consultor: atual.consultor?.nome });
      onNotify?.(`"${atual.cliente}" foi encaminhado ao Termo de Abertura de Projeto.`, "info");
      return { ok: true, tapId };
    } catch (e) {
      onNotify?.("Não foi possível encaminhar o cliente agora. Tente novamente.", "error");
      return { ok: false, erro: "Falha ao gravar." };
    } finally {
      delete encaminhandoTapRef.current[id];
    }
  }
  /** registrarPublicacaoLote: grava no registro (versão MAIS RECENTE, pelo ref —
   *  nunca a cópia antiga de um clique) que as documentações do lote foram
   *  copiadas para a pasta do Drive. */
  function registrarPublicacaoLote(id, lotePublicado, evento) {
    const atual = itemsMemoriaRef.current[id] || items.find((it) => it.id === id);
    if (!atual) return;
    persist({
      ...atual,
      lotePublicado,
      ...(evento ? { historico: [...(atual.historico || []), evento] } : {}),
    });
  }
  /** handleDelete: exclusão manual real de uma solicitação de homologação
   *  (pedido explícito da Iasmin, 2026-09-18: "coloca a opção de apagar
   *  solicitações de homologação"). Mesmo padrão de best-effort já usado
   *  por `persist` acima (única fonte de verdade da UI é o estado local
   *  `items`; a escrita em "db" é só um espelho persistente, nunca bloqueia
   *  a ação) — diferente de `excluirDocumentoConfirmado`, que exige "db"
   *  disponível, porque aqui o restante do fluxo de homologação (criar,
   *  atualizar status) já funciona sem "db" também. Sempre precedida de uma
   *  confirmação explícita na interface (HomologacaoDetailView é quem
   *  garante isso, nunca um clique único). */
  function handleDelete(id) {
    const item = items.find((it) => it.id === id) || itemsMemoriaRef.current[id];
    delete itemsMemoriaRef.current[id];
    delete homologSenhasSessao[id];
    if (item?.acessoPlataforma?.credenciaisProtegidas) homologCredenciaisApi.remover(id); // não deixa segredo órfão no cofre
    if (item?.loteId) desvincularLoteDaHomologacao(item.loteId); // o envio em lote segue funcionando, sem recriar o registro sozinho
    setItems((prev) => prev.filter((it) => it.id !== id));
    setSelectedId(null);
    getDb()
      .then((db) => {
        if (!db) return;
        return db.collection("homologacoes").doc(id).delete().catch(() => {});
      })
      .catch(() => {});
    const fluxoItem = homologacaoFluxoDe(item);
    logDocumentAction(homologAuditAction(fluxoItem, "excluiu_homologacao"), {
      homologacao: item?.cliente || "(sem cliente)",
    });
    onNotify?.(
      fluxoItem === "atualizacao"
        ? `Atualização de "${item?.cliente || "cliente"}" foi excluída.`
        : `Homologação de "${item?.cliente || "cliente"}" foi excluída.`,
      "info",
    );
  }
  const fluxoMeta = HOMOLOGACAO_FLUXOS[aba];
  // Só os registros do fluxo da aba ativa alimentam indicadores, filtros e tabela.
  const itemsAba = useMemo(
    () => items.filter((it) => homologacaoFluxoDe(it) === aba),
    [items, aba],
  );
  const contagemPorAba = useMemo(() => {
    const c = { homologacao: 0, atualizacao: 0 };
    items.forEach((it) => {
      c[homologacaoFluxoDe(it)]++;
    });
    return c;
  }, [items]);
  const clientesCadastrados = useMemo(() => clientesHomologadosDe(items), [items]);
  const consultores = useMemo(
    () =>
      [
        ...new Set(itemsAba.map((it) => it.consultor?.nome).filter(Boolean)),
      ].sort(),
    [itemsAba],
  );
  const filtered = itemsAba
    .filter((it) => {
      if (filtros.cliente && !normalize(it.cliente).includes(normalize(filtros.cliente)))
        return false;
      if (filtros.consultor && it.consultor?.nome !== filtros.consultor) return false;
      if (filtros.status && it.status !== filtros.status) return false;
      if (aba === "atualizacao" && filtros.tipo && it.tipoAtualizacao !== filtros.tipo)
        return false;
      if (
        filtros.inicio &&
        new Date(it.dataSolicitacao) < new Date(filtros.inicio + "T00:00:00")
      )
        return false;
      if (
        filtros.fim &&
        new Date(it.dataSolicitacao) > new Date(filtros.fim + "T23:59:59")
      )
        return false;
      return true;
    })
    .sort((a, b) => String(b.dataSolicitacao).localeCompare(String(a.dataSolicitacao)));
  function clearFilters() {
    setFiltrosPorAba((prev) => ({ ...prev, [aba]: { ...FILTROS_VAZIOS } }));
  }
  const filtrosAtivos = Object.values(filtros).some(Boolean);
  const totais = useMemo(() => {
    let andamento = 0,
      concluidas = 0,
      atrasadas = 0;
    itemsAba.forEach((it) => {
      const { atrasada } = computePrazoInfo(it.prazoRetorno, it.status);
      if (it.status === "andamento") andamento++;
      if (it.status === "concluida") concluidas++;
      if (atrasada) atrasadas++;
    });
    return { andamento, concluidas, atrasadas, total: itemsAba.length };
  }, [itemsAba]);
  const selected =
    items.find((it) => it.id === selectedId) ||
    (selectedId ? itemsMemoriaRef.current[selectedId] : null);
  if (selected) {
    return h(HomologacaoDetailView, {
      homolog: selected,
      currentUser: currentUser,
      onBack: () => setSelectedId(null),
      onUpdate: handleUpdate,
      onDelete: handleDelete,
      onNotify: onNotify,
      onView: onView,
      companies: companies,
      onAbrirLote: (loteId) => onIrParaRegistro?.("envio_lote", loteId),
      onPublicadoLote: registrarPublicacaoLote,
      onEncaminharTap: handleEncaminharTap,
    });
  }
  const ehAtu = aba === "atualizacao";
  const abaIcones = { homologacao: UserPlus, atualizacao: RefreshCw };
  function onTabKeyDown(ev) {
    if (ev.key !== "ArrowRight" && ev.key !== "ArrowLeft") return;
    ev.preventDefault();
    const proxima = aba === "homologacao" ? "atualizacao" : "homologacao";
    setAba(proxima);
    setMobileFiltersOpen(false);
    const el = document.getElementById("homolog-tab-" + proxima);
    if (el) el.focus();
  }
  return h(
    "div",
    { className: "view homolog-view" },
    h(
      "header",
      { className: "view-header view-header-compact homolog-page-head" },
      h(
        "div",
        null,
        h("p", { className: "eyebrow-pill" }, "Comercial"),
        h("h1", null, "Homologação"),
        h(
          "p",
          { className: "lede" },
          usuarioEhAdminPortal(currentUser)
            ? "Novos clientes e atualizações documentais de clientes já cadastrados, em um só lugar."
            : "Novos clientes e atualizações documentais de clientes já cadastrados, em um só lugar. Você vê apenas as suas solicitações.",
        ),
      ),
    ),
    h(
      "div",
      { className: "homolog-tabs", role: "tablist", "aria-label": "Processos de homologação", onKeyDown: onTabKeyDown },
      Object.values(HOMOLOGACAO_FLUXOS).map((f) => {
        const ativo = f.key === aba;
        const TabIcon = abaIcones[f.key];
        return h(
          "button",
          {
            key: f.key,
            type: "button",
            role: "tab",
            id: "homolog-tab-" + f.key,
            "aria-selected": ativo,
            "aria-controls": "homolog-panel",
            tabIndex: ativo ? 0 : -1,
            className: "homolog-tab" + (ativo ? " active" : ""),
            onClick: () => {
              setAba(f.key);
              setMobileFiltersOpen(false);
            },
          },
          h(TabIcon, { size: 16 }),
          f.tabCurta
            ? h(
                "span",
                { className: "homolog-tab-label" },
                h("span", { className: "homolog-tab-full" }, f.tab),
                h("span", { className: "homolog-tab-short", "aria-hidden": "true" }, f.tabCurta),
              )
            : h("span", { className: "homolog-tab-label" }, f.tab),
          h("span", { className: "homolog-tab-count" }, contagemPorAba[f.key]),
        );
      }),
    ),
    h(
      "div",
      { id: "homolog-panel", role: "tabpanel", "aria-labelledby": "homolog-tab-" + aba, className: "homolog-panel homolog-panel-" + aba },
      h(
        "div",
        { className: "homolog-section-head" },
        h(
          "div",
          { className: "homolog-section-title" },
          h("h2", null, fluxoMeta.titulo),
          h("p", null, fluxoMeta.descricao),
        ),
        h(
          "button",
          {
            type: "button",
            className: "homolog-cta",
            onClick: () => setModalFluxo(aba),
          },
          h(Plus, { size: 16, strokeWidth: 2.5 }),
          fluxoMeta.botao,
        ),
      ),
      h(
        "div",
        { className: "kpi-grid kpi-grid-5 homolog-kpis" },
        h(KpiCard, {
          icon: Clock,
          label: "Em andamento",
          value: totais.andamento,
          tone: "accent",
        }),
        h(KpiCard, {
          icon: CheckCircle2,
          label: "Concluídas",
          value: totais.concluidas,
        }),
        h(KpiCard, {
          icon: AlertOctagon,
          label: "Atrasadas",
          value: totais.atrasadas,
          tone: totais.atrasadas > 0 ? "danger" : "default",
        }),
        h(KpiCard, {
          icon: Package,
          label: ehAtu ? "Total de atualizações" : "Total",
          value: totais.total,
        }),
        h(KpiCard, {
          icon: Building2,
          label: "Consultores ativos",
          value: consultores.length,
        }),
      ),
      h(
        "button",
        {
          type: "button",
          className: "filters-btn mobile-only",
          "aria-expanded": mobileFiltersOpen,
          onClick: () => setMobileFiltersOpen((v) => !v),
        },
        h(SlidersHorizontal, { size: 15 }),
        " Filtros",
      ),
      h(
        "div",
        {
          className:
            "filters-bar homolog-filters-bar" +
            (mobileFiltersOpen ? " mobile-open" : ""),
        },
        h(
          "div",
          { className: "filters-bar-head" },
          h(SlidersHorizontal, { size: 15 }),
          " Filtros",
        ),
        h(
          "div",
          { className: "filters-bar-fields" },
          h(
            "label",
            { className: "filter-field" },
            h("span", null, "Cliente"),
            h("input", {
              placeholder: "Filtrar por cliente...",
              value: filtros.cliente,
              onChange: (e) => setFiltro("cliente", e.target.value),
            }),
          ),
          usuarioEhAdminPortal(currentUser) &&
            h(
              "label",
              { className: "filter-field" },
              h("span", null, "Consultor"),
              h(
                "select",
                {
                  value: filtros.consultor,
                  onChange: (e) => setFiltro("consultor", e.target.value),
                },
                h("option", { value: "" }, "Todos"),
                consultores.map((c) => h("option", { key: c, value: c }, c)),
              ),
            ),
          h(
            "label",
            { className: "filter-field" },
            h("span", null, "Status"),
            h(
              "select",
              {
                value: filtros.status,
                onChange: (e) => setFiltro("status", e.target.value),
              },
              h("option", { value: "" }, "Todos"),
              Object.entries(HOMOLOGACAO_STATUS_META).map(([k, m]) =>
                h("option", { key: k, value: k }, m.label),
              ),
            ),
          ),
          ehAtu &&
            h(
              "label",
              { className: "filter-field" },
              h("span", null, "Tipo"),
              h(
                "select",
                {
                  value: filtros.tipo,
                  onChange: (e) => setFiltro("tipo", e.target.value),
                },
                h("option", { value: "" }, "Todos"),
                homologacaoTiposComLegado(itemsAba.map((it) => it.tipoAtualizacao)).map((t) =>
                  h("option", { key: t, value: t }, t),
                ),
              ),
            ),
          h(
            "label",
            { className: "filter-field filter-field-date" },
            h("span", null, "Solicitada de"),
            h("input", {
              type: "date",
              value: filtros.inicio,
              onChange: (e) => setFiltro("inicio", e.target.value),
            }),
          ),
          h(
            "label",
            { className: "filter-field filter-field-date" },
            h("span", null, "até"),
            h("input", {
              type: "date",
              value: filtros.fim,
              onChange: (e) => setFiltro("fim", e.target.value),
            }),
          ),
        ),
        h(
          "button",
          {
            className: "filters-clear-btn filters-clear-inline",
            onClick: clearFilters,
            disabled: !filtrosAtivos,
          },
          "Limpar filtros",
        ),
      ),
      h(
        "div",
        { className: "table-wrap desktop-only homolog-table-wrap" },
        h(
          "table",
          { className: "company-table homolog-table" },
          h(
            "thead",
            null,
            h(
              "tr",
              null,
              h("th", null, "Data solicitação"),
              h("th", null, "Consultor"),
              h("th", null, "Cliente"),
              ehAtu && h("th", null, "Tipo de atualização"),
              h("th", null, "Status"),
              h("th", null, "Prazo"),
              h("th", null, "Link"),
              !ehAtu && h("th", null, "Abertura de cliente"),
            ),
          ),
          h(
            "tbody",
            null,
            filtered.map((it) => {
              const { atrasada } = computePrazoInfo(it.prazoRetorno, it.status);
              return h(
                "tr",
                {
                  key: it.id,
                  onClick: () => setSelectedId(it.id),
                  style: { cursor: "pointer" },
                },
                h(
                  "td",
                  { className: "mono" },
                  isoDateToBR(it.dataSolicitacao.slice(0, 10)),
                ),
                h("td", null, it.consultor?.nome),
                h(
                  "td",
                  { className: "homolog-cell-cliente" },
                  it.cliente,
                  it.loteId &&
                    h("span", { className: "lote-origem-chip", title: "Registrada pelo Envio de Documentações em Lote" }, "Via envio em lote"),
                ),
                ehAtu && h("td", null, it.tipoAtualizacao || "—"),
                h(
                  "td",
                  null,
                  h(HomologacaoStatusBadge, {
                    status: it.status,
                    atrasada: atrasada,
                  }),
                ),
                h("td", { className: "mono" }, isoDateToBR(it.prazoRetorno)),
                h(
                  "td",
                  { onClick: (e) => e.stopPropagation() },
                  h(HomologacaoLinkCell, { link: it.linkHomologacao }),
                ),
                !ehAtu &&
                  h(
                    "td",
                    { className: "homolog-cell-tap", onClick: (e) => e.stopPropagation() },
                    (() => {
                      const est = tapEstadoEncaminhamento(it, currentUser);
                      return est.acionavel || est.encaminhado
                        ? h(HomologTapEncaminhamento, { h: it, currentUser, onEncaminhar: handleEncaminharTap, variante: "linha" })
                        : "—";
                    })(),
                  ),
              );
            }),
          ),
        ),
        filtered.length === 0 &&
          h(
            "div",
            { className: "empty-state" },
            itemsAba.length === 0
              ? ehAtu
                ? "Nenhuma atualização registrada ainda. Use “Solicite uma atualização!” para criar a primeira."
                : "Nenhuma homologação registrada ainda."
              : fluxoMeta.vazio,
          ),
      ),
      h(
        "div",
        { className: "company-cards mobile-only" },
        filtered.map((it) => {
          const { atrasada } = computePrazoInfo(it.prazoRetorno, it.status);
          return h(
            "div",
            {
              key: it.id,
              className: "company-card-mobile",
              onClick: () => setSelectedId(it.id),
            },
            h(
              "div",
              { className: "company-card-mobile-top" },
              h("span", { className: "company-mini-tag" }, it.cliente),
              h(HomologacaoStatusBadge, {
                status: it.status,
                atrasada: atrasada,
              }),
            ),
            ehAtu &&
              h(
                "div",
                { className: "company-card-mobile-row" },
                h("span", null, "Tipo"),
                h("span", null, it.tipoAtualizacao || "—"),
              ),
            h(
              "div",
              { className: "company-card-mobile-row" },
              h("span", null, "Consultor"),
              h("span", null, it.consultor?.nome),
            ),
            h(
              "div",
              { className: "company-card-mobile-row" },
              h("span", null, "Solicitada"),
              h("span", null, isoDateToBR(it.dataSolicitacao.slice(0, 10))),
            ),
            h(
              "div",
              { className: "company-card-mobile-row" },
              h("span", null, "Prazo"),
              h("span", null, isoDateToBR(it.prazoRetorno)),
            ),
            // Link "Abrir" (2026-10-01, paridade mobile/desktop).
            it.linkHomologacao &&
              h(
                "div",
                { className: "company-card-mobile-row" },
                h("span", null, "Link"),
                h(HomologacaoLinkCell, { link: it.linkHomologacao }),
              ),
            !ehAtu &&
              (tapEstadoEncaminhamento(it, currentUser).acionavel || tapEstadoEncaminhamento(it, currentUser).encaminhado) &&
              h(
                "div",
                { className: "company-card-mobile-row", onClick: (e) => e.stopPropagation() },
                h("span", null, "Abertura de cliente"),
                h(HomologTapEncaminhamento, { h: it, currentUser, onEncaminhar: handleEncaminharTap, variante: "detalhe" }),
              ),
          );
        }),
        filtered.length === 0 &&
          h(
            "div",
            { className: "empty-state" },
            ehAtu ? "Nenhuma atualização encontrada." : "Nenhuma homologação encontrada.",
          ),
      ),
    ),
    modalFluxo &&
      h(NovaHomologacaoModal, {
        key: modalFluxo,
        fluxo: modalFluxo,
        dadosIniciais: dadosCrm,
        clientesCadastrados: clientesCadastrados,
        onClose: () => {
          setModalFluxo(null);
          setDadosCrm(null);
        },
        onCreate: handleCreate,
        onNotify: onNotify,
        companies: companies,
        currentUser: currentUser,
      }),
  );
}
