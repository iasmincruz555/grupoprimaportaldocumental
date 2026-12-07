/* js/assistente/painel-chat.js — Painel lateral do assistente (ChatDrawer) e motor de respostas. */
/* Rótulo do contexto atual para o Assistente (faixa abaixo do cabeçalho do
   painel): onde a pessoa está no portal e, na página de uma Base, qual Base. */
const ASSISTANT_VIEW_LABELS = {
  dashboard: "Dashboard",
  companies: "Empresas",
  homologacao: "Homologação",
  envio_lote: "Envio de Documentações em Lote",
  analise_clausulas: "Análise Documental",
  financeiro: "Termo de Abertura de Projeto",
  logistica: "Informações Logísticas",
  viagens: "Viagens e Despesas",
  conferencia: "Sincronização com o Google Drive",
  auditoria: "Auditoria",
  perfil: "Meu Perfil",
  usuarios: "Gerenciar usuários",
};
function assistantContextLabel(screenContext) {
  const view = screenContext && screenContext.view;
  const company = screenContext && screenContext.company;
  if (view === "company" && company) {
    return {
      kind: "base",
      text:
        (company.tipo === "Matriz" ? "Matriz" : "Filial " + company.id) +
        " · " +
        company.municipio +
        "/" +
        company.uf,
    };
  }
  return { kind: "tela", text: ASSISTANT_VIEW_LABELS[view] || "Portal Documental" };
}
function ChatDrawer({
  open,
  onClose,
  companies,
  totals,
  onNotify,
  onOpenCompany,
  onOpenDocument,
  onView,
  screenContext,
  seedQuery,
  onSeedConsumed,
  isAdmin,
}) {
  const [messages, setMessages] = useState([
    {
      id: "welcome",
      role: "assistant",
      type: "text",
      text: "Sou o assistente do portal Grupoprima. Posso consultar dados (CNPJ, endereço, situação), localizar documentos e homologações, entregar os arquivos ORIGINAIS para download ou visualização — individualmente ou em ZIP —, explicar como usar o portal e também bater um papo mais livre, se você quiser. O que você precisa?",
    },
  ]);
  const [input, setInput] = useState("");
  const endRef = useRef(null);
  const inputRef = useRef(null);
  const idCounter = useRef(1); // Memória de curto prazo do que foi encontrado por último, para permitir
  // frases contextuais como "junta esses documentos" / "cria um ZIP com eles".
  const lastFoundRef = useRef({ company: null, docs: [] });
  // Memória da conversa ATIVA (some ao recarregar a página): quando a última
  // resposta do assistente (IA) terminou numa pergunta, a próxima mensagem
  // curta da pessoa é a resposta a ela e segue para a IA com o histórico —
  // em vez de ser lida isoladamente pelo motor de regras (ex.: "matriz").
  const aguardandoIARef = useRef(false);
  // "IA primeiro": toda mensagem vai primeiro para o Claude (com o histórico
  // da conversa); o motor de regras só entra como reserva quando a IA não
  // está disponível. Vira false quando o servidor informa que a IA não está
  // configurada (evita tentar de novo a cada mensagem).
  const iaDisponivelRef = useRef(true);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, open]);
  // Ao abrir, o cursor já cai no campo de mensagem (só em telas com mouse/
  // teclado — no celular isso abriria o teclado sem a pessoa pedir).
  useEffect(() => {
    if (!open) return;
    let coarse = false;
    try {
      coarse = !!(window.matchMedia && window.matchMedia("(hover: none)").matches);
    } catch (e) {}
    if (!coarse && inputRef.current) inputRef.current.focus();
  }, [open]);
  /** seedQuery: permite que uma ação rápida fora do chat (Central de
   *  Operações no Dashboard, sugestões na página da empresa) abra o
   *  assistente já perguntando algo — sem precisar a usuária digitar.
   *  Dispara só quando o drawer está de fato aberto, e consome a semente
   *  (via onSeedConsumed) para não reenviar a mesma pergunta de novo. */ useEffect(() => {
    if (open && seedQuery) {
      send(seedQuery);
      onSeedConsumed?.();
    } // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, seedQuery]);
  /** resolveContextualCompany: prioridade de resolução de empresa numa
   *  pergunta do chat — (1) menção explícita no texto ("filial 0004",
   *  "matriz", município); (2) empresa da tela atual (screenContext),
   *  quando a pergunta não parece claramente sobre TODAS as empresas
   *  (ex.: "empresas com pendências" continua uma consulta global mesmo
   *  dentro da página de uma empresa); (3) última empresa encontrada na
   *  própria conversa. Implementa o item 23 da evolução pedida: "Quais
   *  estão vencidos?" dentro da página de uma empresa já assume aquela
   *  empresa, sem obrigar a usuária a repetir o nome. */ function resolveContextualCompany(
    text,
    explicitCompany,
  ) {
    if (explicitCompany) return explicitCompany;
    const t = normalize(text);
    const looksGlobal =
      /\bempresas\b|\bfiliais\b|\btodas\b|\btoda a base\b|\btotal de\b|\bquantas\b/.test(
        t,
      );
    if (looksGlobal) return null;
    return screenContext?.company || lastFoundRef.current.company || null;
  }
  function nextId() {
    return `m${idCounter.current++}`;
  }
  function pushMessage(m) {
    setMessages((prev) => [...prev, { id: nextId(), ...m }]);
  }
  function updateMessage(id, patch) {
    setMessages((prev) =>
      prev.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    );
  }
  async function handleZipClick(msgId) {
    const msg = messages.find((m) => m.id === msgId);
    if (!msg) return;
    updateMessage(msgId, { zipState: "working" });
    // "doc-multi-empresas" (pedido explícito da Iasmin, 2026-09-23: ZIP
    // pro pedido de um documento em VÁRIAS bases, ex.: "CNPJ matriz e
    // filiais") reaproveita `createDocumentPackageMultiBase` — já usada
    // pelo "Envio de documentações em lote" — organizando o ZIP por Base
    // (uma pasta por empresa/filial), nunca por categoria (que só faz
    // sentido dentro de UMA base, os outros dois tipos de mensagem acima).
    let pkg;
    let docsCount;
    let empresaLogLabel;
    let docsForLog;
    if (msg.type === "doc-multi-empresas") {
      docsCount = msg.items.length;
      docsForLog = msg.items.map((it) => it.doc);
      empresaLogLabel = [
        ...new Set(msg.items.map((it) => companyLabelFor(it.company))),
      ].join(", ");
      // Mesma regra de numeração/organização do "Envio de Documentações em
      // Lote" (pedido explícito da Iasmin, 2026-09-23, mesmo print mostrando
      // pasta por base e numeração incorreta): aqui `msg.items` é sempre UMA
      // única documentação (ex.: "CNPJ") resolvida em várias bases, então
      // vira "1.1 -, 1.2 -, 1.3 -..." — sub-número em TODAS as bases,
      // inclusive a 1ª (nunca um "1 -" cru seguido só de ".2"/".3" nas
      // demais); com só 1 base encontrada, fica "1 -" direto (não faz
      // sentido sub-numerar uma única base). SEM nenhuma pasta por base — o
      // título de cada documento já inclui "Matriz"/"Filial X" quando
      // aplicável, então a pasta era redundante.
      const numerados = msg.items.map((it, i) => ({
        numero: msg.items.length > 1 ? `1.${i + 1}` : "1",
        doc: it.doc,
      }));
      pkg = await createDocumentPackageMultiBase(numerados, {
        zipName: msg.zipName,
      });
    } else {
      const docs = msg.type === "category-summary" ? msg.docs : msg.found;
      docsCount = docs.length;
      docsForLog = docs;
      empresaLogLabel = companyLabelFor(msg.company);
      pkg = await createDocumentPackage(msg.company, docs, {
        zipName: msg.zipName,
      });
    }
    if (pkg.files.length === 0) {
      updateMessage(msgId, { zipState: "error" });
      pushMessage({
        role: "assistant",
        type: "text",
        text: "Nenhum dos arquivos originais foi encontrado no repositório para compactar. Assim que os documentos forem anexados ao armazenamento, o ZIP poderá ser gerado normalmente.",
      });
      return;
    }
    const blob = createZip(pkg.files);
    try {
      await downloadZip(blob, pkg.zipName);
    } catch (e) {
      updateMessage(msgId, { zipState: "error" });
      onNotify(
        e instanceof DocumentFileError
          ? e.message
          : "Não foi possível baixar o ZIP.",
        "error",
      );
      return;
    }
    updateMessage(msgId, { zipState: "done" });
    logDocumentAction("gerou_zip", {
      empresa: empresaLogLabel,
      quantidade: pkg.files.length,
      documentos: docsForLog.slice(0, pkg.files.length).map((d) => d.tipo),
      arquivo: pkg.zipName,
    });
    // "por categoria" só faz sentido pros outros dois tipos de mensagem
    // (agrupamento dentro de UMA base); "doc-multi-empresas" não tem mais
    // organização por pasta nenhuma (mudança de 2026-09-23, pedido da
    // Iasmin) — cada arquivo já sai numerado (1 -, 1.1 -, 1.2 -...) direto
    // no nome, então a frase não precisa mais qualificar "por base".
    let resultText = `Pronto — ${pkg.files.length} de ${docsCount} documento(s) reunidos em "${pkg.zipName}"${msg.type === "doc-multi-empresas" ? "" : ", organizados por categoria"}. O download deve iniciar automaticamente.`;
    if (pkg.failed.length > 0) {
      resultText +=
        `\n\n${pkg.failed.length} documento(s) não puderam ser incluídos:\n` +
        pkg.failed.map((f) => `• ${f.doc.tipo} — ${f.message}`).join("\n");
    }
    pushMessage({ role: "assistant", type: "text", text: resultText });
  }
  /** handlePdfMergeClick: gera a cópia unificada em PDF (nunca altera os
   *  originais no Drive) e entrega para download. Só aparece quando o
   *  conjunto é 100% PDF (allPdf) — para conjuntos mistos, o caminho é o
   *  ZIP (handleZipClick), que já cobre esse caso com os arquivos originais. */ async function handlePdfMergeClick(
    msgId,
  ) {
    const msg = messages.find((m) => m.id === msgId);
    if (!msg) return;
    updateMessage(msgId, { pdfState: "working" });
    const docs = msg.type === "category-summary" ? msg.docs : msg.found;
    try {
      const blob = await mergePdfDocuments(docs);
      const mergedName = `${safeFileSlug(msg.company.nomeFantasia || msg.company.razaoSocial)}_${msg.company.id}_unificado.pdf`;
      await entregaArquivo(blob, mergedName);
      updateMessage(msgId, { pdfState: "done" });
      logDocumentAction("uniu_documentos_pdf", {
        empresa: companyLabelFor(msg.company),
        quantidade: docs.length,
        documentos: docs.map((d) => d.tipo),
        arquivo: mergedName,
      });
      pushMessage({
        role: "assistant",
        type: "text",
        text: `Pronto — ${docs.length} documento(s) unificados em um único PDF ("${mergedName}"). É uma cópia gerada para você: os arquivos originais no Google Drive não foram alterados.`,
      });
    } catch (e) {
      updateMessage(msgId, { pdfState: "error" });
      onNotify(
        e instanceof DocumentFileError
          ? e.message
          : "Não foi possível gerar o PDF unificado.",
        "error",
      );
    }
  }
  function handleDocumentIntent(rawText, parsed, company) {
    const { found, notFoundLabels } = searchDocuments({
      company,
      wantedTypeKeys: parsed.types,
      wantedCategoryKeys: parsed.categories,
      seguroCliente: parsed.seguroCliente || null,
      afeAtividade: parsed.afeAtividade || null,
      anoDocumento: parsed.anoDocumento || null,
      selecaoAlteracao: parsed.selecaoAlteracao || null,
    });
    if (found.length === 0) {
      // Segurança, Qualidade e Compliance (PCMSO, PGR, PAE, SASSMAQ...): se a
      // base consultada não tem o documento, procura nas DEMAIS bases e
      // mostra onde ele está (pedido da Iasmin, 2026-10-06: "de todas as
      // filiais"). Só para esta categoria — outros documentos (CND, alvará)
      // são específicos de cada CNPJ e nunca devem ser trocados por os de
      // outra base.
      const pedeSeguranca =
        (parsed.types || []).some((t) => t.key === "seguranca_qualidade_compliance") ||
        (parsed.categories || []).includes("seguranca_qualidade_compliance");
      if (pedeSeguranca) {
        const outras = companies.filter((c) => c.id !== company.id).filter((c) =>
          searchDocuments({ company: c, wantedTypeKeys: parsed.types, wantedCategoryKeys: parsed.categories, seguroCliente: null, afeAtividade: null, anoDocumento: parsed.anoDocumento || null, selecaoAlteracao: null }).found.length > 0,
        );
        if (outras.length > 0) {
          pushMessage({
            role: "assistant",
            type: "text",
            text: `Não localizei ${notFoundLabels.length > 0 ? notFoundLabels.join(", ") : "o documento solicitado"} para ${company.tipo === "Matriz" ? "a Matriz" : `a Filial ${company.id}`}, mas há em outra(s) base(s):`,
          });
          const multi = handleDocumentIntentMultiCompany(rawText, parsed, outras);
          return { found: multi.items.map((i) => i.doc), notFoundLabels: multi.notFoundItems.map((x) => x.label) };
        }
      }
      pushMessage({
        role: "assistant",
        type: "text",
        text: `Não localizei ${notFoundLabels.length > 0 ? notFoundLabels.join(", ") : "o documento solicitado"} para ${company.tipo === "Matriz" ? "a Matriz" : `a Filial ${company.id}`} no sistema atual. Os demais documentos dessa base continuam disponíveis — pergunte "quais documentos essa base tem?" para ver o que já foi indexado.`,
      });
      return { found, notFoundLabels };
    }
    // 2026-09-22 (pedido explícito da Iasmin, caso real do SASSMAQ: "é de
    // abrangência geral, não é da matriz, ou da filial PE, é geral, não
    // vale apenas para uma filial") — quando TODOS os documentos
    // encontrados são de abrangência empresa/corporativa (mesclados na
    // Base consultada, nunca duplicados de verdade), a introdução não deve
    // dizer "para a Matriz"/"para a Filial X": o card/lista já mostra
    // "Empresa — Grupoprima Logística" via DocScopeBadge, mas a frase
    // também precisa deixar isso claro. Base mista (alguns corporativos,
    // outros específicos da Base) mantém a frase de sempre — o selo por
    // item já diferencia cada um.
    const localLabel = company.tipo === "Matriz" ? "a Matriz" : `a Filial ${company.id}`;
    const todosCorporativos =
      found.length > 0 &&
      found.every(
        (d) => d.abrangencia === "empresa" || d.abrangencia === "corporativa",
      );
    const intro = todosCorporativos
      ? found.length === 1
        ? `Encontrei o documento solicitado — é de abrangência corporativa (Empresa — Grupoprima Logística), aplica-se a todas as Bases, não só ${localLabel}:`
        : `Encontrei ${found.length} de ${found.length + notFoundLabels.length} documentos solicitados — são de abrangência corporativa (Empresa — Grupoprima Logística), aplicam-se a todas as Bases, não só ${localLabel}:`
      : found.length === 1
        ? `Encontrei o documento solicitado para ${localLabel}:`
        : `Encontrei ${found.length} de ${found.length + notFoundLabels.length} documentos solicitados para ${localLabel}:`;
    if (found.length === 1 && notFoundLabels.length === 0) {
      pushMessage({
        role: "assistant",
        type: "doc-result",
        text: intro,
        company,
        doc: found[0],
      });
      lastFoundRef.current = { company, docs: found };
      return { found, notFoundLabels };
    }
    const zipName = `Documentos_${safeFileSlug(company.nomeFantasia || company.razaoSocial)}_${company.id}.zip`;
    pushMessage({
      role: "assistant",
      type: "doc-multi",
      text: intro,
      company,
      found,
      notFound: notFoundLabels,
      zipState: "idle",
      zipName,
    });
    lastFoundRef.current = { company, docs: found };
    return { found, notFoundLabels };
  }
  /** handleValidadeIntent: pergunta de puro DADO sobre a validade/vencimento
   *  de um documento específico (ex.: "qual a validade da CND Federal",
   *  "quando vence o alvará de MG", "a apólice RCTR-C está vencida?") —
   *  pedido explícito da Iasmin, 2026-09-25: antes disso, esse tipo de
   *  pergunta caía no fluxo normal de entrega (`handleDocumentIntent`), que
   *  exibe o cartão do documento — mas o cartão nem chegava a mostrar a
   *  validade, então a pergunta nunca era respondida de verdade. Reaproveita
   *  a MESMA busca já usada para entrega (searchDocuments) — nunca uma
   *  lógica paralela de localizar documento — mas responde em TEXTO com a
   *  validade real de cada documento encontrado (via `formatValidadeResumo`,
   *  a mesma função que agora também aparece no cartão do documento), sem
   *  entregar o arquivo — a pessoa pediu o dado, não o arquivo. */
  function handleValidadeIntent(rawText, parsed, company) {
    const { found, notFoundLabels } = searchDocuments({
      company,
      wantedTypeKeys: parsed.types,
      wantedCategoryKeys: parsed.categories,
      seguroCliente: parsed.seguroCliente || null,
      afeAtividade: parsed.afeAtividade || null,
      anoDocumento: parsed.anoDocumento || null,
      selecaoAlteracao: parsed.selecaoAlteracao || null,
    });
    const localLabel = company.tipo === "Matriz" ? "a Matriz" : `a Filial ${company.id}`;
    if (found.length === 0) {
      pushMessage({
        role: "assistant",
        type: "text",
        text: `Não localizei ${notFoundLabels.length > 0 ? notFoundLabels.join(", ") : "o documento solicitado"} para ${localLabel} no sistema atual, então não tenho como informar a validade.`,
      });
      return { found, notFoundLabels };
    }
    const linhas = found.map(
      (d) => `${docTituloExibido(d)}${d.abrangencia === "empresa" || d.abrangencia === "corporativa" ? " (Empresa — Grupoprima Logística)" : ""}: ${formatValidadeResumo(d)}.`,
    );
    const intro =
      found.length === 1
        ? `Validade do documento encontrado para ${localLabel}:`
        : `Validade dos ${found.length} documentos encontrados para ${localLabel}:`;
    pushMessage({
      role: "assistant",
      type: "text",
      text:
        `${intro}\n${linhas.join("\n")}` +
        (notFoundLabels.length > 0
          ? `\nNão localizado no sistema atual: ${notFoundLabels.join(", ")}.`
          : ""),
    });
    lastFoundRef.current = { company, docs: found };
    return { found, notFoundLabels };
  }
  /** handleDocumentIntentMultiCompany: mesma busca de handleDocumentIntent
   *  (searchDocuments), uma vez por base reconhecida na pergunta — mas
   *  reunindo o resultado de TODAS as bases numa única mensagem "doc-multi-
   *  empresas" (linhas compactas + "Ver mais" por item + um ZIP só), em vez
   *  de uma mensagem cheia por base (o que fazia "CNPJ matriz e filiais"
   *  virar uma tela enorme, pedido explícito da Iasmin, 2026-09-23). */
  function handleDocumentIntentMultiCompany(rawText, parsed, multiCompanies, grupos = null) {
    const items = [];
    const notFoundItems = [];
    // `grupos` (opcional): cada trecho do pedido com as suas próprias bases — os
    // trechos sem base citada vêm só com a Matriz (ver agruparPedidoPorBase).
    const buscas = grupos
      ? grupos.flatMap((g) => g.companies.map((company) => ({ company, types: g.types, categories: g.categories, titulo: g.titulo || null })))
      : multiCompanies.map((company) => ({ company, types: parsed.types, categories: parsed.categories }));
    const jaTem = new Set();
    buscas.forEach(({ company, types, categories, titulo }) => {
      if (titulo) {
        // Trecho sem tipo cadastrado: busca pelo título (mesmo critério do pedido isolado).
        const porTitulo = currentDocsFor(buscarDocsPorTituloLivre(company.documentos || [], titulo));
        if (porTitulo.length === 0) notFoundItems.push({ company, label: titulo });
        porTitulo.forEach((doc) => {
          const chave = `${company.id}|${doc.id || doc.titulo}|${doc.versao || ""}`;
          if (jaTem.has(chave)) return;
          jaTem.add(chave);
          items.push({ company, doc });
        });
        return;
      }
      const { found, notFoundLabels } = searchDocuments({
        company,
        wantedTypeKeys: types,
        wantedCategoryKeys: categories,
        seguroCliente: parsed.seguroCliente || null,
        afeAtividade: parsed.afeAtividade || null,
        anoDocumento: parsed.anoDocumento || null,
        selecaoAlteracao: parsed.selecaoAlteracao || null,
      });
      found.forEach((doc) => {
        const chave = `${company.id}|${doc.id || doc.titulo}|${doc.versao || ""}`;
        if (jaTem.has(chave)) return;
        jaTem.add(chave);
        items.push({ company, doc });
      });
      notFoundLabels.forEach((label) => notFoundItems.push({ company, label }));
    });
    const basesUsadas = [];
    buscas.forEach(({ company }) => { if (!basesUsadas.includes(company)) basesUsadas.push(company); });
    const basesLabel = basesUsadas
      .map((c) => rotuloBaseComEstado(c))
      .join(", ");
    if (items.length === 0) {
      pushMessage({
        role: "assistant",
        type: "text",
        text: `Não localizei ${notFoundItems.length > 0 ? [...new Set(notFoundItems.map((nf) => nf.label))].join(", ") : "o documento solicitado"} em nenhuma das bases citadas (${basesLabel}) no sistema atual. Pergunte "quais documentos essa base tem?" para ver o que já foi indexado em cada uma.`,
      });
      return { items, notFoundItems };
    }
    const totalPedidos = items.length + notFoundItems.length;
    const numBases = new Set(basesUsadas.map((c) => c.id)).size;
    const intro =
      items.length === totalPedidos
        ? `Encontrei ${items.length} documento(s) em ${numBases} base(s) (${basesLabel}):`
        : `Encontrei ${items.length} de ${totalPedidos} documento(s) solicitados em ${numBases} base(s) (${basesLabel}):`;
    const zipName = `Documentos_${safeFileSlug(basesLabel)}.zip`;
    pushMessage({
      role: "assistant",
      type: "doc-multi-empresas",
      text: intro,
      items,
      notFoundItems,
      zipState: "idle",
      zipName,
    });
    return { items, notFoundItems };
  }
  function handleAllDocumentsIntent(company) {
    const docs = company.documentos;
    if (docs.length === 0) {
      pushMessage({
        role: "assistant",
        type: "text",
        text: `Ainda não há documentos indexados para ${company.tipo === "Matriz" ? "a Matriz" : `a Filial ${company.id}`}.`,
      });
      return { found: [] };
    }
    const groupsMap = {};
    docs.forEach((d) => {
      groupsMap[d.categoria] = (groupsMap[d.categoria] || 0) + 1;
    });
    const groups = CATEGORIES.filter((c) => groupsMap[c.key]).map((c) => ({
      key: c.key,
      label: c.label,
      count: groupsMap[c.key],
    }));
    const zipName = `Documentacao_${safeFileSlug(company.nomeFantasia || company.razaoSocial)}_${company.id}_completa.zip`;
    pushMessage({
      role: "assistant",
      type: "category-summary",
      text: `Encontrei ${docs.length} documentos indexados para ${company.tipo === "Matriz" ? "a Matriz" : `a Filial ${company.id}`}:`,
      company,
      docs,
      groups,
      total: docs.length,
      zipState: "idle",
      zipName,
    });
    lastFoundRef.current = { company, docs };
    return { found: docs };
  }
  function handleListDocuments(company) {
    if (!company) {
      pushMessage({
        role: "assistant",
        type: "text",
        text: 'Para listar os documentos, diga de qual base — cite o município, "matriz" ou o número da filial.',
      });
      return;
    }
    const groupsMap = {};
    company.documentos.forEach((d) => {
      groupsMap[d.categoria] = (groupsMap[d.categoria] || 0) + 1;
    });
    const lines = CATEGORIES.map(
      (c) =>
        `${c.label}: ${groupsMap[c.key] || 0} documento(s)`,
    );
    pushMessage({
      role: "assistant",
      type: "text",
      text: `${company.tipo === "Matriz" ? "Matriz" : `Filial ${company.id}`} possui ${company.totalDocs} documento(s):\n${lines.join("\n")}\n\nPeça um tipo específico (ex.: "contrato social") ou "toda a documentação" para receber os arquivos.`,
    });
  }
  const companyLabel = (c) => rotuloBaseComEstado(c);
  /** tryAnalyticQuery: consultas que cruzam os dados reais (vencimentos,
   *  categorias ausentes, pendências, conferência, atualizações por ano...).
   *  Retorna true se a pergunta foi respondida aqui, para não cair no
   *  fallback informativo genérico. Nunca inventa: quando não há
   *  resultado, informa isso explicitamente. */ function tryAnalyticQuery(
    text,
    company,
    explicitCompany = null,
  ) {
    const t = normalize(text);
    if (
      /sem documenta[c]ao|nao possu\w* documenta[c]ao|falta[m]? documenta[c]ao/.test(
        t,
      )
    ) {
      const catKey =
        detectRequestedCategories(text)[0] ||
        (detectRequestedTypes(text)[0] || {}).key;
      if (catKey) {
        const catLabel =
          CATEGORIES.find((c) => c.key === catKey)?.label || catKey;
        const missing = computeMissingCategoryCompanies(companies, catKey);
        pushMessage({
          role: "assistant",
          type: "analytic-list",
          text:
            missing.length > 0
              ? `Encontrado(s) ${missing.length} base(s) sem documentos de ${catLabel}:`
              : `Todas as bases possuem ao menos um documento de ${catLabel} indexado.`,
          rows: missing.map((c) => ({
            id: c.id,
            label: companyLabel(c),
            sub: `${c.municipio}/${c.uf}`,
            tone: "warn",
            companyId: c.id,
          })),
        });
        return true;
      }
    }
    if (
      // Ampliado em 2026-09-17: "próximo de vencer"/"perto de vencer"/"vai
      // vencer"/"a vencer"/"vence nos próximos" (singular, sem "vencem") não
      // batiam antes (só "próximo DO VENCIMENTO" e "VENCEM nos próximos"),
      // então perguntas naturais como "tem documento próximo de vencer?" ou
      // "o que vence nos próximos 15 dias?" caíam sem resposta específica.
      // Mesma consulta real (computeExpiringDocs), só mais sinônimos de entrada.
      /vencendo|vence[m]? nos proximos|proximo[s]? (do vencimento|de vencer)|perto de vencer|quase vencendo|vai vencer|a vencer\b|vence[m]? em \d/.test(
        t,
      )
    ) {
      const dm = /(\d+)\s*dias/.exec(t);
      const days = dm ? parseInt(dm[1], 10) : 30;
      const rows = computeExpiringDocs(companies, days);
      pushMessage({
        role: "assistant",
        type: "analytic-list",
        text:
          rows.length > 0
            ? `Encontrados ${rows.length} documento(s) vencendo nos próximos ${days} dias:`
            : `Não encontrei documentos com vencimento nos próximos ${days} dias. A base atual só possui documentos sem data de validade aplicável (Cartões CNPJ e Contratos Sociais).`,
        rows: rows.map((r) => ({
          id: r.doc.id,
          label: `${docScopeLabel(r.doc, companies)} — ${r.doc.tipo}`,
          sub: `Vence em ${r.days} dia(s)`,
          tone: r.days <= 7 ? "danger" : r.days <= 15 ? "warn" : "info",
          companyId: r.company.id,
          doc: r.doc,
          company: r.company,
        })),
      });
      return true;
    } // Item 23: "quais documentos estão vencidos?" dentro do contexto de uma
    // empresa (explícita ou da tela atual) responde só por ELA — a variante
    // sem empresa (abaixo) continua cruzando todas as empresas da base.
    // Pedido da Iasmin, 2026-10-08: "quando pergunto documentos vencidos no
    // assistente, ele só fornece os da filial da aba aberta — diga de TODAS
    // ao mesmo tempo ao perguntar generalizado; só se for da matriz (ou outra
    // base citada), aí filtra". A base da tela/conversa (`company`) NÃO
    // restringe mais uma pergunta genérica de vencidos: só uma base CITADA no
    // texto (`explicitCompany`) restringe. Pedido de um tipo/categoria
    // específico ("apólice vencida?") mantém o comportamento antigo.
    if (
      /vencid/.test(t) &&
      !explicitCompany &&
      detectRequestedTypes(text).length === 0 &&
      detectRequestedCategories(text).length === 0
    ) {
      const rows = computeExpiredDocsAllBases(companies);
      const nBases = new Set(rows.map((r) => docScopeLabel(r.doc, companies))).size;
      pushMessage({
        role: "assistant",
        type: "analytic-list",
        text:
          rows.length > 0
            ? `Encontrei ${rows.length} documento(s) vencido(s) em ${nBases} ${nBases === 1 ? "base" : "bases"} (todas as bases consideradas):`
            : "Não encontrei documentos vencidos em nenhuma base no sistema atual.",
        rows: rows.map((r) => ({
          id: r.doc.id,
          group: docScopeLabel(r.doc, companies),
          label: r.doc.tipo,
          sub: `Vencido${r.doc.validade ? ` em ${r.doc.validade}` : ""}${r.days !== null && r.days < 0 ? ` (há ${-r.days} dia(s))` : ""}`,
          tone: "danger",
          companyId: r.company.id,
          doc: r.doc,
          company: r.company,
        })),
      });
      return true;
    }
    if ((explicitCompany || company) && /vencid/.test(t)) {
      company = explicitCompany || company;
      const vencidos = company.documentos.filter((d) => d.status === "vencido");
      const proximos = company.documentos.filter((d) => d.status === "proximo");
      const rows = [...vencidos, ...proximos];
      pushMessage({
        role: "assistant",
        type: "analytic-list",
        text:
          rows.length > 0
            ? `${companyLabel(company)} possui ${vencidos.length} documento(s) vencido(s)${proximos.length > 0 ? ` e ${proximos.length} próximo(s) do vencimento` : ""}:`
            : `Não encontrei documentos vencidos ou próximos do vencimento para ${companyLabel(company)}.`,
        rows: rows.map((d) => ({
          id: d.id,
          label: d.tipo,
          sub: d.status === "vencido" ? "Vencido" : "Próximo do vencimento",
          tone: d.status === "vencido" ? "danger" : "warn",
          companyId: company.id,
          doc: d,
          company,
        })),
      });
      return true;
    }
    if (!company && /vencid/.test(t) && /document|filia|empresa/.test(t)) {
      const expired = computeExpiredCompanies(companies);
      pushMessage({
        role: "assistant",
        type: "analytic-list",
        text:
          expired.length > 0
            ? `${expired.length} base(s) possuem documentos vencidos:`
            : "Não encontrei nenhuma base com documentos vencidos no sistema atual.",
        rows: expired.map((c) => ({
          id: c.id,
          label: companyLabel(c),
          sub: `${c.municipio}/${c.uf}`,
          tone: "danger",
          companyId: c.id,
        })),
      });
      return true;
    }
    if (/empresas com pendenc|quais empresas.*pendenc/.test(t) && !company) {
      const rows = companies.filter((c) => c.flagged > 0);
      pushMessage({
        role: "assistant",
        type: "analytic-list",
        text:
          rows.length > 0
            ? `Encontrado(s) ${rows.length} base(s) com pendências documentais:`
            : "Não encontrei bases com pendências no sistema atual.",
        rows: rows.map((c) => ({
          id: c.id,
          label: companyLabel(c),
          sub: `${c.flagged} documento(s) para conferência`,
          tone: "warn",
          companyId: c.id,
        })),
      });
      return true;
    }
    if (
      /precisam de conferencia|necessitam de conferencia/.test(t) &&
      !company
    ) {
      const rows = computeConferenceRows(companies);
      pushMessage({
        role: "assistant",
        type: "analytic-list",
        text:
          rows.length > 0
            ? `Encontrados ${rows.length} documento(s) que precisam de conferência:`
            : 'Não há documentos marcados como "necessita conferência" na base atual.',
        rows: rows.map((r) => ({
          id: r.doc.id,
          label: `${docScopeLabel(r.doc, companies)} — ${r.doc.tipo}`,
          sub: r.doc.flag?.text || "Necessita conferência",
          tone: "warn",
          companyId: r.company.id,
          doc: r.doc,
          company: r.company,
        })),
      });
      return true;
    }
    const ym = /(?:atualizad\w*|emitid\w*).*(\d{4})/.exec(t);
    if (/atualizad/.test(t) && ym) {
      const year = parseInt(ym[1], 10);
      const rows = computeUpdatedDocsByYear(companies, year);
      pushMessage({
        role: "assistant",
        type: "analytic-list",
        text:
          rows.length > 0
            ? `Encontrados ${rows.length} documento(s) atualizados em ${year}:`
            : `Não encontrei documentos com emissão registrada em ${year}.`,
        rows: rows.map((r) => ({
          id: r.doc.id,
          label: `${docScopeLabel(r.doc, companies)} — ${r.doc.tipo}`,
          sub: `${r.doc.emissao} · ${CATEGORIES.find((c) => c.key === r.doc.categoria)?.label}`,
          tone: "info",
          companyId: r.company.id,
          doc: r.doc,
          company: r.company,
        })),
      });
      return true;
    } // Item 12/23 da evolução: "o que está faltando?"/"o que falta?" dentro do
    // contexto de uma empresa (explícita ou da tela atual) — nunca trata
    // ausência de categoria como irregularidade, só como "não localizado".
    if (/pendenc|\bfalta/.test(t) && company) {
      const p = computeCompanyPendencies(company);
      const lines = [
        `Situação documental de ${companyLabel(company)}:`,
        `Categorias com documentos: ${p.existentes.map((c) => c.label).join(", ") || "nenhuma"}`,
        `Categorias sem documentos na base: ${p.ausentes.map((c) => c.label).join(", ") || "nenhuma"}`,
        `Vencidos: ${p.vencidos.length}`,
        `Próximos do vencimento: ${p.proximos.length}`,
        `Necessitam conferência: ${p.conferencia.length}`,
      ];
      pushMessage({ role: "assistant", type: "text", text: lines.join("\n") });
      if (p.conferencia.length > 0) {
        pushMessage({
          role: "assistant",
          type: "analytic-list",
          text: "Documentos que precisam de conferência:",
          rows: p.conferencia.map((d) => ({
            id: d.id,
            label: d.tipo,
            sub: d.flag.text,
            tone: "warn",
            companyId: company.id,
            doc: d,
            company,
          })),
        });
      }
      return true;
    }
    if (
      /qual empresa.*mais (documentos )?pendente|empresa que possui mais pendenc/.test(
        t,
      )
    ) {
      const best = computeMostPendingCompany(companies);
      pushMessage({
        role: "assistant",
        type: "text",
        text: best
          ? `A base com mais pendências é ${best.tipo === "Matriz" ? "a Matriz" : `a Filial ${best.id}`} (${best.municipio}/${best.uf}), com ${best.flagged} documento(s) marcado(s) para conferência.`
          : "Não identifiquei nenhuma base com pendências no sistema atual.",
      });
      return true;
    }
    if (/mais recente/.test(t) && company) {
      const catKey =
        detectRequestedCategories(text)[0] ||
        (detectRequestedTypes(text)[0] || {}).key ||
        "contratos_sociais";
      const doc = computeMostRecentInCategory(company, catKey);
      const catLabel =
        CATEGORIES.find((c) => c.key === catKey)?.label || catKey;
      if (!doc) {
        pushMessage({
          role: "assistant",
          type: "text",
          text: `Não encontrei essa informação na base documental disponível para ${companyLabel(company)}.`,
        });
      } else {
        pushMessage({
          role: "assistant",
          type: "doc-result",
          text: `O documento mais recente de ${catLabel} de ${companyLabel(company)} é:`,
          company,
          doc,
        });
      }
      return true;
    } // Documentos corporativos (abrangência "empresa"/"corporativa") — nunca
    // presumidos pela categoria, só pelo campo já determinado na classificação
    // real (item 23). Cobre perguntas como "quais documentos são corporativos?".
    if (/corporativ|abrangencia empresarial/.test(t) && !company) {
      const rows = computeCorporateDocs(companies);
      pushMessage({
        role: "assistant",
        type: "analytic-list",
        text:
          rows.length > 0
            ? `Encontrados ${rows.length} documento(s) de abrangência empresarial (Empresa — Grupoprima Logística — aplicam-se a todas as Bases, sem duplicação):`
            : "Não encontrei documentos marcados como de abrangência empresarial na base atual.",
        rows: rows.map((r) => ({
          id: r.doc.id,
          label: r.doc.tipo,
          sub:
            CATEGORIES.find((c) => c.key === r.doc.categoria)?.label ||
            r.doc.categoria,
          tone: "info",
          companyId: r.company.id,
          doc: r.doc,
          company: r.company,
        })),
      });
      return true;
    } // Categoria/tipo pedido sem empresa citada (ex.: "quais seguros temos?",
    // "tem licença sanitária?", "existe apólice vigente?") — cruza TODOS os
    // estabelecimentos em vez de pedir para a pessoa escolher um, que era o
    // comportamento antigo (motor de regras tratava isso como pedido de
    // entrega de um único estabelecimento e ficava travado perguntando qual).
    if (!company) {
      const catKey = detectRequestedCategories(text)[0] || null;
      const typeHit = detectRequestedTypes(text)[0] || null;
      const targetKey = catKey || (typeHit && typeHit.key) || null;
      if (
        targetKey &&
        /quais|\btem\b|\btemos\b|existe|\bha\b|possui|algum/.test(t)
      ) {
        const catLabel =
          CATEGORIES.find((c) => c.key === targetKey)?.label || targetKey;
        const apenasVigentes = /vigente|em dia|ativ[oa]|v[aá]lid[oa]/.test(t);
        const rows = computeDocsByCategory(companies, targetKey, {
          apenasVigentes,
        });
        pushMessage({
          role: "assistant",
          type: "analytic-list",
          text:
            rows.length > 0
              ? `Encontrados ${rows.length} documento(s) de ${catLabel}${apenasVigentes ? " vigentes" : ""} na base:`
              : `Não encontrei documentos de ${catLabel}${apenasVigentes ? " vigentes" : ""} na base atual.`,
          rows: rows.map((r) => ({
            id: r.doc.id,
            label: `${docScopeLabel(r.doc, companies)} — ${r.doc.tipo}`,
            sub: STATUS_META[r.doc.status]?.label || r.doc.status,
            tone:
              r.doc.status === "vencido"
                ? "danger"
                : r.doc.status === "proximo"
                  ? "warn"
                  : "info",
            companyId: r.company.id,
            doc: r.doc,
            company: r.company,
          })),
        });
        return true;
      }
    } // "Atualizado recentemente" sem um ano explícito (a variante com ano já é
    // tratada acima, via `ym`) — mostra os documentos com emissão mais recente
    // de toda a base, nunca uma estimativa de data.
    if (/atualizad|recente/.test(t) && /document/.test(t) && !company && !ym) {
      const rows = computeRecentlyUpdatedDocs(companies, 10);
      pushMessage({
        role: "assistant",
        type: "analytic-list",
        text:
          rows.length > 0
            ? `Os ${rows.length} documento(s) atualizados mais recentemente na base são:`
            : "Não encontrei documentos com data de emissão reconhecida na base atual.",
        rows: rows.map((r) => ({
          id: r.doc.id,
          label: `${docScopeLabel(r.doc, companies)} — ${r.doc.tipo}`,
          sub: `${r.doc.emissao} · ${CATEGORIES.find((c) => c.key === r.doc.categoria)?.label}`,
          tone: "info",
          companyId: r.company.id,
          doc: r.doc,
          company: r.company,
        })),
      });
      return true;
    }
    return false;
  }
  async function send(q) {
    const textoDigitado = (q ?? input).trim();
    if (!textoDigitado) return;
    pushMessage({ role: "user", type: "text", text: textoDigitado });
    setInput("");
    // Pequenos erros de digitação em nomes/siglas de documentos ("PSCMO" →
    // "PCMSO"): corrigidos antes de qualquer reconhecimento; a mensagem da
    // pessoa continua exibida como foi digitada e a correção é avisada.
    const { texto: text, correcoes: correcoesDigitacao } = corrigirDigitacao(textoDigitado, vocabularioDosDocumentos(companies));
    if (correcoesDigitacao.length > 0) {
      pushMessage({
        role: "assistant",
        type: "text",
        text: `Entendi ${correcoesDigitacao.map((c) => `"${c.de}" como "${c.para}"`).join(" e ")}.`,
      });
    }
    const seguirConversaIA =
      aguardandoIARef.current && textoDigitado.split(/\s+/).length <= 8;
    aguardandoIARef.current = false;
    if (seguirConversaIA) {
      await responderComIA(text);
      return;
    }
    // IA primeiro (exceto perguntas de "como usar o portal", que têm resposta
    // pronta): se a IA responder, acabou; se não puder, segue para o motor de regras.
    let iaTentada = false;
    if (iaDisponivelRef.current && !isHelpQuestion(text)) {
      iaTentada = true;
      const r = await responderComIA(text, { aoFalharContinuar: true });
      if (r !== "fallback") return;
    }
    const explicitCompany = findCompanyInQuery(text, companies);
    const company = resolveContextualCompany(text, explicitCompany);
    if (isHelpQuestion(text)) {
      pushMessage({
        role: "assistant",
        type: "text",
        text: answerPortalQuestion(text),
      });
      return;
    }
    // Lista das filiais (só cidade/UF) — "quais são nossas filiais", "bases
    // filiais"... (pedido da Iasmin, 2026-10-27); endereço/CNPJ/documentos
    // continuam nos fluxos abaixo.
    if (isListaFiliaisQuery(text) && companies && companies.length > 0) {
      pushMessage({ role: "assistant", type: "text", text: formatListaFiliaisResposta(companies) });
      return;
    }
    // Endereço das bases (pedido explícito da Iasmin, 2026-09-23) — checado
    // ANTES do motor de regras genérico (`answerQuery`, mais abaixo) porque
    // esse só resolvia UMA base por vez; aqui reconhece 1, algumas ou todas.
    if (isEnderecoQuery(text)) {
      const basesEndereco = findBaseEnderecosInQuery(text);
      if (basesEndereco.length > 0) {
        pushMessage({
          role: "assistant",
          type: "text",
          text: formatEnderecosResposta(basesEndereco),
        });
        return;
      }
    }
    // CNPJ das bases (mesmo espírito do endereço acima, pedido explícito da
    // Iasmin, 2026-09-24) — reaproveita `findCompaniesInQuery` (a mesma
    // função já usada pro reconhecimento de múltiplas bases em pedidos de
    // documento) porque ela já resolve "matriz e filiais"/"todas as
    // bases"/uma base específica corretamente. `isCnpjQuery` cede o lugar
    // pro motor de documentos sempre que a frase já é um pedido do
    // DOCUMENTO ("cartão cnpj"), então isso nunca disputa com a entrega do
    // arquivo real, mais abaixo.
    if (isCnpjQuery(text)) {
      const empresasCnpj = findCompaniesInQuery(text, companies);
      if (empresasCnpj.length > 0) {
        pushMessage({
          role: "assistant",
          type: "text",
          text: formatCnpjsResposta(empresasCnpj),
        });
        // Uma base só ("cnpj ba"): além do número, já entrega o Cartão CNPJ
        // (visualizar/baixar), se ele existir — sem pedir de novo.
        if (empresasCnpj.length === 1) {
          const tiposCartao = DOC_TYPE_KEYWORDS.filter((k) => k.label === "Cartão CNPJ");
          const achou = searchDocuments({
            company: empresasCnpj[0],
            wantedTypeKeys: tiposCartao,
            wantedCategoryKeys: [],
            seguroCliente: null,
            afeAtividade: null,
            anoDocumento: null,
            selecaoAlteracao: null,
          });
          if (achou.found.length > 0) {
            handleDocumentIntent(
              text,
              { intent: "DOWNLOAD_DOCUMENT", types: tiposCartao, categories: [] },
              empresasCnpj[0],
            );
          }
        } else if (empresasCnpj.length <= 4) {
          // Poucas bases citadas ("cnpj ba e ms"): além dos números, entrega os
          // Cartões CNPJ de cada uma numa mensagem só (Iasmin, 2026-10-09).
          const tiposCartao = DOC_TYPE_KEYWORDS.filter((k) => k.label === "Cartão CNPJ");
          const algumCartao = empresasCnpj.some((c) =>
            searchDocuments({
              company: c, wantedTypeKeys: tiposCartao, wantedCategoryKeys: [], seguroCliente: null,
              afeAtividade: null, anoDocumento: null, selecaoAlteracao: null,
            }).found.length > 0,
          );
          if (algumCartao) {
            handleDocumentIntentMultiCompany(
              text,
              { intent: "DOWNLOAD_DOCUMENT", types: tiposCartao, categories: [] },
              empresasCnpj,
            );
          }
        }
        return;
      }
    }
    if (isHomologacaoQuery(text)) {
      if (await tryHomologacaoQuery(text, pushMessage)) return;
    }
    if (tryAnalyticQuery(text, company, explicitCompany)) return;
    const parsed = parseIntent(text);
    // Reconhecimento de MÚLTIPLAS bases na mesma pergunta (pedido explícito
    // da Iasmin, 2026-09-22: "Cnpj matriz e filiais também deve causar
    // efeito similar ao de envio em lote de documentações. Assim como caso
    // seja dito só uma filial + matriz, ou afins, deve haver reconhecimento
    // e envio dos documentos respectivos solicitados"). `findCompanyInQuery`
    // (singular, usada acima pra "empresa atual da conversa") só resolve UMA
    // base — pra "CNPJ matriz e filiais" ela achava só a Matriz e ignorava
    // "e filiais" por completo. `findCompaniesInQuery` reconhece TODAS as
    // bases citadas; só entra em ação quando reconhece mais de uma (uma base
    // só continua seguindo o fluxo de sempre, abaixo, sem nenhuma mudança de
    // comportamento) e quando o pedido é claramente de entrega de
    // documento(s) — reaproveita a MESMA `searchDocuments` já usada pra uma
    // base, uma vez por base encontrada, nunca uma lógica paralela (mesmo
    // princípio já seguido em todo o resto do motor de regras). A partir de
    // 2026-09-23 (pedido explícito da Iasmin: ficava muito longo empilhar
    // um card cheio por base) as várias bases entram numa ÚNICA mensagem
    // compacta (`handleDocumentIntentMultiCompany`), não mais uma mensagem
    // inteira por base.
    const multiCompanies = findCompaniesInQuery(text, companies);
    if (multiCompanies.length > 1) {
      if (
        parsed.intent === "DOWNLOAD_DOCUMENT" ||
        parsed.intent === "DOWNLOAD_MULTIPLE_DOCUMENTS" ||
        parsed.intent === "SEARCH_DOCUMENT"
      ) {
        handleDocumentIntentMultiCompany(text, parsed, multiCompanies, agruparPedidoPorBase(text, companies));
        return;
      }
      if (parsed.intent === "DOWNLOAD_ALL_DOCUMENTS") {
        multiCompanies.forEach((c) => handleAllDocumentsIntent(c));
        return;
      }
    }
    if (parsed.intent === "DOCUMENT_FIELD_VALIDADE") {
      // Mesmo padrão de default-para-Matriz já usado para entrega de
      // documento sem base citada (pedido explícito da Iasmin, 2026-09-22):
      // sem base identificada nem pelo texto nem pelo contexto da
      // conversa, assume a Matriz em vez de travar pedindo esclarecimento.
      const alvo = company || companies.find((c) => c.tipo === "Matriz") || null;
      if (!alvo) {
        pushMessage({
          role: "assistant",
          type: "text",
          text: 'Encontrei o tipo de documento, mas preciso saber de qual base — cite o município, "matriz" ou o número da filial (ex.: "0004").',
        });
        return;
      }
      handleValidadeIntent(text, parsed, alvo);
      return;
    }
    if (
      parsed.intent === "LIST_COMPANY_DOCUMENTS" ||
      parsed.intent === "LIST_DOCUMENT_CATEGORIES"
    ) {
      handleListDocuments(company);
      return;
    }
    if (parsed.intent === "DOWNLOAD_ALL_DOCUMENTS") {
      if (!company) {
        pushMessage({
          role: "assistant",
          type: "text",
          text: 'Para reunir toda a documentação, diga de qual base — cite o município, "matriz" ou o número da filial.',
        });
        return;
      }
      handleAllDocumentsIntent(company);
      return;
    }
    if (
      parsed.intent === "DOWNLOAD_DOCUMENT" ||
      parsed.intent === "DOWNLOAD_MULTIPLE_DOCUMENTS" ||
      parsed.intent === "SEARCH_DOCUMENT"
    ) {
      // 2026-09-22 (pedido explícito da Iasmin: "sempre que pedirem só uma
      // documentação solta, que não seja de abrangência da empresa mesmo,
      // sempre envie da matriz") — antes, um pedido de documento SEM base
      // citada (ex.: só "CND trabalhista", sem "matriz"/UF/filial) sempre
      // parava aqui pedindo pra pessoa esclarecer de qual base, mesmo
      // quando a intenção mais comum é simplesmente a Matriz. Quando
      // nenhuma base foi identificada na pergunta, cai na Matriz por
      // padrão em vez de perguntar — documentos de abrangência
      // empresa/corporativa continuam aparecendo normalmente (já são
      // mesclados em toda base, inclusive a Matriz — ver
      // `docAppliesToEstablishment`/`useDerived`), e a própria resposta do
      // `handleDocumentIntent` deixa claro que a busca foi na Matriz
      // ("...para a Matriz:"), então a pessoa sempre sabe de onde veio e
      // pode pedir outra base explicitamente se não era essa a intenção.
      // Só entra aqui quando `company` não foi possível resolver nem pelo
      // texto da pergunta nem pelo contexto da conversa
      // (`resolveContextualCompany`) — uma base já citada/contextual
      // continua sendo respeitada normalmente, nunca sobrescrita pela
      // Matriz.
      const alvo = company || companies.find((c) => c.tipo === "Matriz") || null;
      if (!alvo) {
        pushMessage({
          role: "assistant",
          type: "text",
          text: 'Encontrei o(s) tipo(s) de documento, mas preciso saber de qual base — cite o município, "matriz" ou o número da filial (ex.: "0004").',
        });
        return;
      }
      handleDocumentIntent(text, parsed, alvo);
      return;
    }
    if (parsed.intent === "CREATE_ZIP") {
      const ctx = lastFoundRef.current;
      if (!ctx.company || ctx.docs.length === 0) {
        pushMessage({
          role: "assistant",
          type: "text",
          text: 'Ainda não tenho um conjunto de documentos em conversa para compactar. Peça primeiro os documentos (ex.: "cartão CNPJ e contrato social da filial 0004") e depois eu ofereço o ZIP.',
        });
        return;
      }
      const zipName = `Documentos_${safeFileSlug(ctx.company.nomeFantasia || ctx.company.razaoSocial)}_${ctx.company.id}.zip`;
      pushMessage({
        role: "assistant",
        type: "doc-multi",
        text: `Reunindo os ${ctx.docs.length} documento(s) da conversa em um pacote:`,
        company: ctx.company,
        found: ctx.docs,
        notFound: [],
        zipState: "idle",
        zipName,
      });
      return;
    } // Última instância: motor de regras. Quando ele só consegue devolver a
    // resposta genérica de "não identifiquei", tenta uma consulta real via
    // "sample" (grounded nas mesmas ferramentas/dados reais) antes de
    // desistir — nunca ao contrário, e nunca troca uma resposta específica
    // do motor de regras por uma resposta de IA.
    const ruleAnswer = answerQuery(text, companies, totals);
    if (
      !/não identifiquei essa informação na documentação disponível/i.test(
        ruleAnswer,
      )
    ) {
      pushMessage({ role: "assistant", type: "text", text: ruleAnswer });
      return;
    }
    // O motor de regras também não soube responder: procura as palavras (ou a sigla)
    // nos TÍTULOS dos documentos reais — assim documentos de tipos ainda não
    // cadastrados na lista fixa também são achados, sem mexer no código.
    {
      const alvoTitulo = company || companies.find((c) => c.tipo === "Matriz") || null;
      const emBase = (c) => currentDocsFor(buscarDocsPorTituloLivre((c && c.documentos) || [], text));
      let baseAchada = alvoTitulo;
      let achados = alvoTitulo ? emBase(alvoTitulo) : [];
      let intro = "";
      if (achados.length === 0) {
        const outra = companies.find((c) => alvoTitulo && c.id !== alvoTitulo.id && emBase(c).length > 0);
        if (outra) { baseAchada = outra; achados = emBase(outra); intro = `Não localizei na ${alvoTitulo.tipo === "Matriz" ? "Matriz" : `Filial ${alvoTitulo.id}`}, mas encontrei ${achados.length === 1 ? "o documento" : "os documentos"} ${outra.tipo === "Matriz" ? "da Matriz" : `da Filial ${outra.id}`}:`; }
      }
      if (achados.length > 0 && baseAchada) {
        if (!intro) intro = achados.length === 1 ? `Encontrei o documento solicitado ${baseAchada.tipo === "Matriz" ? "da Matriz" : `da Filial ${baseAchada.id}`}:` : `Encontrei ${achados.length} documentos ${baseAchada.tipo === "Matriz" ? "da Matriz" : `da Filial ${baseAchada.id}`}:`;
        if (achados.length === 1) {
          pushMessage({ role: "assistant", type: "doc-result", text: intro, company: baseAchada, doc: achados[0] });
        } else {
          pushMessage({ role: "assistant", type: "doc-multi", text: intro, company: baseAchada, found: achados, notFound: [], zipState: "idle", zipName: `Documentos_${safeFileSlug(baseAchada.nomeFantasia || baseAchada.razaoSocial)}_${baseAchada.id}.zip` });
        }
        lastFoundRef.current = { company: baseAchada, docs: achados };
        return;
      }
    }
    return responderComIA(text, { pularChamada: iaTentada });
  }
  /** responderComIA: conversa com a IA (Claude) usando o histórico da
   *  conversa ativa. É a PRIMEIRA etapa de toda mensagem (opts.aoFalharContinuar:
   *  se a IA não puder responder e nada foi entregue, devolve "fallback" e o
   *  motor de regras assume), e também o fim do motor de regras. */
  async function responderComIA(text, opts = {}) {
    if (opts.pularChamada) {
      // A IA já foi tentada nesta mensagem e falhou; o motor de regras também
      // não soube responder.
      pushMessage({
        role: "assistant",
        type: "text",
        text: "Não encontrei essa informação na base documental, e a conversa por IA não está disponível agora. Consultas diretas à base (documentos, homologações, vencimentos, pendências) e dúvidas sobre o uso do portal continuam funcionando normalmente.",
      });
      return "erro";
    }
    const pendingId = nextId();
    setMessages((prev) => [
      ...prev,
      { id: pendingId, role: "assistant", type: "text", text: "Pensando..." },
    ]);
    const history = messages
      .filter((m) => m.text && (m.role === "user" || m.role === "assistant"))
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.text })); // actions: ponte para o Claude conectado (capability "sample") EXECUTAR
    // a entrega real de documentos pelos mesmos mecanismos do motor de
    // regras (handleDocumentIntent/handleAllDocumentsIntent) — nunca uma
    // lógica paralela. Ver comentário de trySampleAnswer.
    const deliverActions = {
      deliverDocument: (referencia, tipoOuCategoria) => {
        const c = findCompanyInQuery(referencia, companies);
        if (!c)
          return {
            entregue: false,
            motivo:
              "Não identifiquei a empresa/base mencionada — peça para a pessoa citar o município, 'matriz', o número da filial ou a UF.",
          };
        const wantedTypes = detectRequestedTypes(tipoOuCategoria);
        const wantedCategories = detectRequestedCategories(tipoOuCategoria);
        if (wantedTypes.length === 0 && wantedCategories.length === 0) {
          return {
            entregue: false,
            motivo:
              "Não reconheci esse tipo/categoria entre os documentos indexados no portal.",
          };
        } // seguroCliente: mesma regra do motor de regras (searchDocuments) —
        // "seguro" sem cliente citado só traz os gerais da empresa; um
        // cliente conhecido citado (ex.: "seguro da Nestlé") restringe a
        // busca só aos documentos daquele cliente.
        const seguroCliente = detectSeguroClienteEspecificoNome(tipoOuCategoria);
        // afeAtividade: mesma regra, mas pra diferenciar AFE por
        // atividade/categoria de produto (ex.: "AFE de saneantes").
        const afeAtividade = detectAfeAtividade(tipoOuCategoria);
        // anoDocumento: mesma regra, mas pra diferenciar Contabilidade por
        // ano (ex.: "DRE de 2024").
        const anoDocumento = detectAnoDocumento(tipoOuCategoria);
        const selecaoAlteracao = detectSelecaoAlteracao(tipoOuCategoria);
        const result = handleDocumentIntent(
          tipoOuCategoria,
          { types: wantedTypes, categories: wantedCategories, seguroCliente, afeAtividade, anoDocumento, selecaoAlteracao },
          c,
        );
        const found = result?.found || [];
        return {
          entregue: found.length > 0,
          quantidadeEntregue: found.length,
          documentosEntregues: found.map((d) => d.tipo),
          naoEncontrados: result?.notFoundLabels || [],
          aviso:
            found.length > 0
              ? "O(s) documento(s) já foram exibidos na conversa com os botões Visualizar/Baixar — não repita os dados do documento em texto, apenas confirme em poucas palavras."
              : undefined,
        };
      },
      deliverAll: (referencia) => {
        const c = findCompanyInQuery(referencia, companies);
        if (!c)
          return {
            entregue: false,
            motivo:
              "Não identifiquei a empresa/base mencionada — peça para a pessoa citar o município, 'matriz', o número da filial ou a UF.",
          };
        const result = handleAllDocumentsIntent(c);
        const found = result?.found || [];
        return {
          entregue: found.length > 0,
          quantidade: found.length,
          aviso:
            found.length > 0
              ? "Os documentos já foram exibidos na conversa, agrupados por categoria, com opção de ZIP — apenas confirme em poucas palavras."
              : undefined,
        };
      },
    };
    let houveEntrega = false;
    {
      const docOrig = deliverActions.deliverDocument;
      const todosOrig = deliverActions.deliverAll;
      deliverActions.deliverDocument = (a, b) => {
        const r = docOrig(a, b);
        if (r && r.entregue) houveEntrega = true;
        return r;
      };
      deliverActions.deliverAll = (a) => {
        const r = todosOrig(a);
        if (r && r.entregue) houveEntrega = true;
        return r;
      };
    }
    let { text: aiText, unavailable, erro: aiErro } = await trySampleAnswer(
      history,
      text,
      companies,
      totals,
      deliverActions,
    ); // trySampleAnswer só funciona dentro do claude.ai (capability
    // "sample"); em qualquer outra hospedagem (GitHub Pages incluso) ele
    // sempre devolve unavailable:true. Desativação total do Gemini (pedido
    // da Iasmin, 2026-09-17): não há mais nenhum fallback residual de IA
    // aqui — fora do claude.ai, a conversa livre fica indisponível e a
    // mensagem abaixo explica isso, mas todo o motor de regras (consultas,
    // entrega de documento, ZIP, homologações) continua funcionando normalmente.
    if (aiText) {
      // A IA está esperando uma resposta quando a mensagem faz pergunta ou pede
      // uma escolha ("qual base", "é só dizer", "me diga"...), mesmo sem "?" no fim.
      aguardandoIARef.current =
        /\?|\b(qual|quais)\b|[eé] s[oó] (dizer|avisar)|\bme (diga|informe|avise|confirme)\b|pode me (dizer|informar)|\bse quiser\b/i.test(
          aiText.trim().slice(-400),
        );
      // A resposta final entra sempre no FIM da conversa (depois de qualquer
      // cartão/aviso que as ferramentas tenham exibido enquanto a IA trabalhava).
      setMessages((prev) => prev.filter((m) => m.id !== pendingId));
      pushMessage({ role: "assistant", type: "text", text: aiText });
      return "ok";
    }
    if (unavailable) iaDisponivelRef.current = false;
    if (houveEntrega) {
      setMessages((prev) => prev.filter((m) => m.id !== pendingId));
      pushMessage({ role: "assistant", type: "text", text: "Pronto — o(s) documento(s) acima atendem ao seu pedido." });
      return "ok";
    }
    if (opts.aoFalharContinuar) {
      // Nada foi entregue: tira o "Pensando..." e deixa o motor de regras responder.
      setMessages((prev) => prev.filter((m) => m.id !== pendingId));
      if (aiErro) pushMessage({ role: "assistant", type: "text", text: `${aiErro} Seguindo no modo básico.` });
      return "fallback";
    }
    if (unavailable) {
      updateMessage(pendingId, {
        text: "Não encontrei essa informação na base documental, e a conversa livre do assistente não está disponível agora. Consultas diretas à base (documentos, homologações, vencimentos, pendências) e dúvidas sobre o uso do portal continuam funcionando normalmente.",
      });
    } else {
      updateMessage(pendingId, {
        text:
          aiErro ||
          "Não consegui obter uma resposta agora. Pode tentar reformular a pergunta ou perguntar de novo em um instante?",
      });
    }
    return "erro";
  }
  const baseCtx = screenContext && screenContext.view === "company" && screenContext.company;
  const suggestions = [
    ...(baseCtx
      ? [
          "Quais documentos desta base estão vencidos?",
          "O que está faltando na documentação desta base?",
        ]
      : []),
    "Como faço para gerar um ZIP?",
    "Documentos vencendo nos próximos 30 dias",
    "Bases com pendências",
    "Contrato social mais recente da matriz",
    "Documentos que precisam de conferência",
    "Quais documentos são corporativos?",
    "Quais seguros temos?",
    "Como uso os filtros?",
    "Todos os endereços das bases",
  ];
  if (!open) return null;
  // 2026-09-25 (pedido da Iasmin: uso simultâneo do assistente e do resto
  // da página): o .chat-overlay não tem mais fundo escurecido nem captura
  // cliques (CSS: pointer-events: none) — por isso não há mais onClick de
  // "fechar ao clicar fora" aqui; fechar é só pelo botão "X" no cabeçalho.
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "chat-overlay" },
    /*#__PURE__*/ React.createElement(
      "div",
      {
        className: "chat-drawer",
        role: "dialog",
        "aria-label": "Assistente",
        onKeyDown: (e) => {
          // Esc fecha só quando o foco está dentro do painel (nunca fecha
          // por baixo de um visualizador/modal aberto sobre ele).
          if (e.key === "Escape") onClose();
        },
      },
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "chat-header" },
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "chat-header-title" },
          /*#__PURE__*/ React.createElement(Sparkles, { size: 16 }),
          " Assistente",
        ),
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "icon-btn",
            onClick: onClose,
            "aria-label": "Fechar assistente",
          },
          /*#__PURE__*/ React.createElement(X, { size: 16 }),
        ),
      ),
      (() => {
        const ctx = assistantContextLabel(screenContext);
        return /*#__PURE__*/ React.createElement(
          "div",
          { className: "chat-context", "data-testid": "assistente-contexto" },
          ctx.kind === "base"
            ? /*#__PURE__*/ React.createElement(MapPin, { size: 12 })
            : /*#__PURE__*/ React.createElement(Sparkles, { size: 12 }),
          /*#__PURE__*/ React.createElement(
            "span",
            null,
            ctx.kind === "base" ? "Base em foco: " : "Você está em: ",
            /*#__PURE__*/ React.createElement("strong", null, ctx.text),
          ),
        );
      })(),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "chat-body" },
        messages.map((m) =>
          /*#__PURE__*/ React.createElement(ChatMessage, {
            key: m.id,
            msg: m,
            onZipClick: handleZipClick,
            onPdfMergeClick: handlePdfMergeClick,
            onNotify: onNotify,
            onOpenCompany: onOpenCompany,
            onOpenDocument: onOpenDocument,
            onView: onView,
            isAdmin: isAdmin,
          }),
        ),
        /*#__PURE__*/ React.createElement("div", { ref: endRef }),
      ),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "chat-suggestions" },
        suggestions.map((s) =>
          /*#__PURE__*/ React.createElement(
            "button",
            { key: s, className: "chip", onClick: () => send(s) },
            s,
          ),
        ),
      ),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "chat-input-row" },
        /*#__PURE__*/ React.createElement("input", {
          ref: inputRef,
          value: input,
          onChange: (e) => setInput(e.target.value),
          onKeyDown: (e) => e.key === "Enter" && send(),
          placeholder: "Pergunte, ou peça para enviar/baixar documentos...",
          "aria-label": "Mensagem para o assistente",
          enterKeyHint: "send",
        }),
        /*#__PURE__*/ React.createElement(
          "button",
          {
            className: "icon-btn-accent",
            onClick: () => send(),
            "aria-label": "Enviar mensagem",
          },
          /*#__PURE__*/ React.createElement(Send, { size: 15 }),
        ),
      ),
    ),
  );
}
