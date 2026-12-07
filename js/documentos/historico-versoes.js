/* js/documentos/historico-versoes.js — Histórico de versões (timeline e comparação). */
/* =========================================================================
   HISTÓRICO DE VERSÕES — timeline + comparação de metadados
   ========================================================================= */ function VersionCompare({
  versions,
  onNotify,
}) {
  const [aId, setAId] = useState(versions[1]?.id || versions[0].id);
  const [bId, setBId] = useState(versions[0].id);
  const va = versions.find((v) => v.id === aId) || versions[1] || versions[0];
  const vb = versions.find((v) => v.id === bId) || versions[0];
  const fields = [
    { label: "Data de emissão", get: (d) => d.emissao },
    { label: "Número/Protocolo", get: (d) => d.numero },
    { label: "Órgão emissor", get: (d) => d.orgao },
    { label: "Versão", get: (d) => d.versao },
    { label: "Status", get: (d) => STATUS_META[d.status]?.label || d.status },
    { label: "Validade", get: (d) => d.validade || "—" },
  ];
  const bothViewable =
    isViewableMime(va.arquivo?.mimeType) &&
    isViewableMime(vb.arquivo?.mimeType);
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "version-compare" },
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "version-compare-selects" },
      /*#__PURE__*/ React.createElement(
        "select",
        { value: va.id, onChange: (e) => setAId(e.target.value) },
        versions.map((v) =>
          /*#__PURE__*/ React.createElement(
            "option",
            { key: v.id, value: v.id },
            v.versao,
            " — ",
            v.emissao,
          ),
        ),
      ),
      /*#__PURE__*/ React.createElement(
        "span",
        { className: "version-compare-vs" },
        "vs",
      ),
      /*#__PURE__*/ React.createElement(
        "select",
        { value: vb.id, onChange: (e) => setBId(e.target.value) },
        versions.map((v) =>
          /*#__PURE__*/ React.createElement(
            "option",
            { key: v.id, value: v.id },
            v.versao,
            " — ",
            v.emissao,
          ),
        ),
      ),
    ),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "compare-table-wrap" },
      /*#__PURE__*/ React.createElement(
        "table",
        { className: "compare-table" },
        /*#__PURE__*/ React.createElement(
          "thead",
          null,
          /*#__PURE__*/ React.createElement(
            "tr",
            null,
            /*#__PURE__*/ React.createElement("th", null, "Informação"),
            /*#__PURE__*/ React.createElement("th", null, va.versao),
            /*#__PURE__*/ React.createElement("th", null, vb.versao),
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "tbody",
          null,
          fields.map((f) => {
            const valA = f.get(va);
            const valB = f.get(vb);
            const changed = valA !== valB;
            return /*#__PURE__*/ React.createElement(
              "tr",
              { key: f.label, className: changed ? "compare-row-diff" : "" },
              /*#__PURE__*/ React.createElement("td", null, f.label),
              /*#__PURE__*/ React.createElement("td", null, valA),
              /*#__PURE__*/ React.createElement("td", null, valB),
            );
          }),
        ),
      ),
    ),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "compare-content-note" },
      bothViewable
        ? /*#__PURE__*/ React.createElement(
            "button",
            {
              className: "doc-view-btn",
              onClick: () =>
                onNotify(
                  "A comparação automática do conteúdo não está disponível para este formato. Você pode visualizar ou baixar as duas versões.",
                  "info",
                ),
            },
            /*#__PURE__*/ React.createElement(GitCompare, { size: 13 }),
            " Comparar conteúdo",
          )
        : /*#__PURE__*/ React.createElement(
            "span",
            { className: "compare-content-msg" },
            "A comparação automática do conteúdo não está disponível para este formato. Você pode visualizar ou baixar as duas versões.",
          ),
    ),
  );
} // Limite de documentos ANTIGOS mostrados de cada família antes do
// "Ver mais..." (pedido explícito: no máximo 5 antigos após o mais
// recente — nunca oculta de forma definitiva, nunca exclui do índice).
const DOC_FAMILY_OLDER_LIMIT = 5;
// Contrato Social é tratado à parte (pedido explícito da Iasmin,
// 2026-09-17): ao abrir a categoria, mostra só a versão mais recente — as
// demais (histórico de alterações, consolidações, distratos etc.) ficam
// escondidas atrás de "Ver mais...", só para efeito de registro/consulta,
// nunca excluídas do índice real. As outras famílias continuam com o
// limite de 5 antigos, como já era.
const CONTRATO_SOCIAL_FAMILY_KEY = "societaria_contrato_social";
function olderLimitFor(familyKey) {
  return familyKey === CONTRATO_SOCIAL_FAMILY_KEY ? 0 : DOC_FAMILY_OLDER_LIMIT;
}
function DocFamilyHistory({
  company,
  companies,
  family,
  onNotify,
  onView,
  isAdmin,
}) {
  const [compareOpen, setCompareOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const canCompare = family.versions.length >= 2;
  // Família que passou por "Atualizar documento": cada versão mostra quem/quando atualizou.
  const temCadeiaDeAtualizacao = family.versions.some((x) => x.substituiDocumentoId || x.substituidoPorId);
  const olderLimit = olderLimitFor(family.key);
  const visibleVersions = showAll
    ? family.versions
    : family.versions.slice(0, 1 + olderLimit);
  const hiddenCount = family.versions.length - visibleVersions.length;
  function toggleCompare() {
    setCompareOpen((o) => {
      const next = !o;
      if (next) {
        logDocumentAction("comparou_versoes", {
          empresa: companyLabelFor(company),
          documento: family.label,
          versoes: family.versions.map((v) => v.versao).join(" × "),
        });
      }
      return next;
    });
  }
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "version-family" },
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "version-family-head" },
      /*#__PURE__*/ React.createElement(
        "span",
        { className: "version-family-label" },
        family.label,
      ),
      canCompare &&
        /*#__PURE__*/ React.createElement(
          "button",
          { className: "compare-toggle-btn", onClick: toggleCompare },
          /*#__PURE__*/ React.createElement(GitCompare, { size: 12 }),
          " ",
          compareOpen ? "Fechar comparação" : "Comparar versões",
        ),
    ),
    /*#__PURE__*/ React.createElement(
      "div",
      { className: "timeline" },
      visibleVersions.map((v, i) =>
        /*#__PURE__*/ React.createElement(
          "div",
          {
            key: v.id,
            id: i === 0 ? "doc-anchor-" + v.id : undefined,
            className: "timeline-item",
          },
          /*#__PURE__*/ React.createElement("span", {
            className:
              "timeline-dot" + (i === 0 ? " timeline-dot-current" : ""),
          }),
          i < visibleVersions.length - 1 &&
            /*#__PURE__*/ React.createElement("span", {
              className: "timeline-line",
            }),
          /*#__PURE__*/ React.createElement(
            "div",
            { className: "timeline-content" },
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "timeline-title" },
              /*#__PURE__*/ React.createElement(DocTituloEditable, {
                doc: v,
                onNotify: onNotify,
                isAdmin: isAdmin,
              }),
              " ",
              /*#__PURE__*/ React.createElement(DocScopeBadge, { doc: v }),
            ),
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "timeline-meta" },
              /*#__PURE__*/ React.createElement(
                "span",
                {
                  className:
                    "timeline-badge" +
                    (i === 0 ? " timeline-badge-current" : ""),
                },
                i === 0 ? "ATUAL" : v.substituidoPorId ? "SUBSTITUÍDA" : "ARQUIVADA",
              ),
              /*#__PURE__*/ React.createElement(
                "span",
                { className: "timeline-date" },
                v.emissao || "data não identificada",
              ),
              " · ",
              v.versao || "versão não identificada",
            ),
            /*#__PURE__*/ React.createElement(
              "div",
              { className: "doc-row-sub timeline-sub" },
              formatDocDescricao(v),
            ),
            temCadeiaDeAtualizacao &&
              /*#__PURE__*/ React.createElement(
                "div",
                { className: "timeline-atualizacao", "data-testid": "historico-versao-detalhe" },
                /*#__PURE__*/ React.createElement(
                  "span",
                  null,
                  v.atualizadoEm
                    ? `Atualizado em ${formatAuditWhen(new Date(v.atualizadoEm))} por ${v.atualizadoPor || "—"}`
                    : "Versão original",
                ),
                /*#__PURE__*/ React.createElement(
                  "span",
                  null,
                  `Emissão: ${v.emissao || "—"} · Vencimento: ${v.validade || "sem vencimento"} · Situação: ${
                    i === 0 ? STATUS_META[v.status]?.label || v.status : v.substituidoPorId ? "Substituída" : "Arquivada"
                  }`,
                ),
                v.observacaoAtualizacao &&
                  /*#__PURE__*/ React.createElement("span", null, `Observação: ${v.observacaoAtualizacao}`),
              ),
            v.flag &&
              !(v.flag === "versao_anterior" && v.substituidoPorId) &&
              /*#__PURE__*/ React.createElement(
                "div",
                {
                  className:
                    "doc-row-flag" +
                    (v.flag.severity === "warning" ? " doc-row-flag-warn" : ""),
                },
                /*#__PURE__*/ React.createElement(HelpCircle, { size: 12 }),
                " ",
                v.flag.text,
              ),
            /*#__PURE__*/ React.createElement(DocRowActions, {
              company: company,
              companies: companies,
              doc: v,
              onNotify: onNotify,
              onView: onView,
              isAdmin: isAdmin,
              podeAtualizar: i === 0,
            }),
          ),
        ),
      ),
    ),
    hiddenCount > 0 &&
      /*#__PURE__*/ React.createElement(
        "button",
        {
          className: "version-family-more-btn",
          onClick: () => setShowAll(true),
        },
        /*#__PURE__*/ React.createElement(ChevronDown, { size: 13 }),
        " Ver mais... (",
        hiddenCount,
        " documento",
        hiddenCount > 1 ? "s" : "",
        " anterior",
        hiddenCount > 1 ? "es" : "",
        ")",
      ),
    showAll &&
      family.versions.length > 1 + olderLimit &&
      /*#__PURE__*/ React.createElement(
        "button",
        {
          className: "version-family-more-btn",
          onClick: () => setShowAll(false),
        },
        /*#__PURE__*/ React.createElement(ChevronRight, { size: 13 }),
        " Ver menos",
      ),
    canCompare &&
      compareOpen &&
      /*#__PURE__*/ React.createElement(VersionCompare, {
        versions: family.versions,
        onNotify: onNotify,
      }),
  );
}
function CompanyDetailView({
  company,
  companies,
  onBack,
  onNotify,
  onView,
  onOpenChat,
  isAdmin,
  docTarget,
  onDocTargetConsumed,
}) {
  const [expanded, setExpanded] = useState("cnpj");
  // docTarget: leva direto a um documento específico clicado no título de um
  // cartão do chat (pedido explícito da Iasmin, 2026-09-25) — expande a
  // categoria certa e rola/destaca a linha do documento (id "doc-anchor-" +
  // doc.id, escrito no doc-row de versão única e na versão ATUAL dentro de
  // DocFamilyHistory, mais abaixo). Semente consumida uma vez (mesmo
  // mecanismo de chatSeed/companiesOpenCorporate no App): só age quando o
  // alvo é desta mesma Base — abrir outra Base por outro caminho enquanto
  // um alvo antigo ainda não foi consumido nunca rola/destaca à toa.
  useEffect(() => {
    if (!docTarget || docTarget.companyId !== company.id) return;
    setExpanded(docTarget.categoria);
    const targetId = docTarget.docId;
    onDocTargetConsumed?.();
    const timer = setTimeout(() => {
      const el = document.getElementById("doc-anchor-" + targetId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.add("doc-anchor-highlight");
        setTimeout(() => el.classList.remove("doc-anchor-highlight"), 2400);
      }
    }, 80);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docTarget, company.id]);
  // Documentos de abrangência empresarial (válidos para todas as Bases) NÃO
  // devem ser contados/exibidos aqui como se fossem próprios desta Base —
  // eles têm seu próprio painel em "Bases" ("Documentações de abrangência
  // empresarial"). `company.documentos` continua incluindo-os (useDerived
  // não muda) só para as demais agregações do portal continuarem
  // funcionando; aqui, na apresentação por Base, são filtrados fora.
  const baseOnlyDocs = company.documentos.filter(
    (d) => d.abrangencia !== "empresa" && d.abrangencia !== "corporativa",
  );
  // Só a versão ATUAL de cada documento entra nas contagens do resumo
  // (2026-10-20, pedido da Iasmin: versões antigas não contam).
  const currentBaseDocs = baseOnlyCurrentDocs(company.documentos);
  return /*#__PURE__*/ React.createElement(
    "div",
    { className: "view" },
    /*#__PURE__*/ React.createElement(
      "button",
      { className: "back-btn", onClick: onBack },
      /*#__PURE__*/ React.createElement(ArrowLeft, { size: 15 }),
      " Voltar a Empresas",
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
          company.tipo === "Matriz" ? "MATRIZ" : `FILIAL ${company.id}`,
        ),
        // "Vencido" tratado à parte (pedido explícito da Iasmin, 2026-09-28
        // e ajustado no mesmo dia): o selo genérico de status generalizava a
        // Base inteira como "Vencido" só por ter UM documento vencido entre
        // vários — lido como se a Base toda estivesse irregular. A primeira
        // correção pôs um botão "Confira as documentações vencidas" bem
        // aqui no topo do card no lugar do selo — mas a Iasmin pediu pra
        // tirar também esse botão daqui (ainda chamava atenção demais nesse
        // lugar de destaque) e mover o atalho pra dentro da própria Base, em
        // algo mais discreto — ver o KpiCard "Vencidos" clicável logo abaixo,
        // em "Resumo documental". Aqui no topo, quando o status é "Vencido",
        // não sobra nenhum selo/botão — só a tag da Base à esquerda. Os
        // demais status (Próximo do vencimento, Necessita conferência,
        // Atualizado) continuam mostrando o selo normalmente.
        // Selos por quantidade (2026-10-20): total de documentos + vencidos + a
        // vencer, em vez de um status único que generalizava a Base inteira.
        /*#__PURE__*/ React.createElement(BaseDocBadges, { company: company }),
      ),
      /*#__PURE__*/ React.createElement(
        "h1",
        null,
        company.nomeFantasia || company.razaoSocial,
      ),
      /*#__PURE__*/ React.createElement(
        "p",
        { className: "company-header-legal" },
        company.razaoSocial,
      ),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "company-meta-grid" },
        /*#__PURE__*/ React.createElement(
          "div",
          null,
          /*#__PURE__*/ React.createElement(
            "span",
            { className: "meta-label" },
            "CNPJ",
          ),
          /*#__PURE__*/ React.createElement(
            "span",
            { className: "meta-value mono" },
            company.cnpj,
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "div",
          null,
          /*#__PURE__*/ React.createElement(
            "span",
            { className: "meta-label" },
            "Município/UF",
          ),
          /*#__PURE__*/ React.createElement(
            "span",
            { className: "meta-value" },
            company.municipio,
            "/",
            company.uf,
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "div",
          null,
          /*#__PURE__*/ React.createElement(
            "span",
            { className: "meta-label" },
            "Situação cadastral",
          ),
          /*#__PURE__*/ React.createElement(
            "span",
            { className: "meta-value" },
            company.situacao,
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "div",
          null,
          /*#__PURE__*/ React.createElement(
            "span",
            { className: "meta-label" },
            "Abertura",
          ),
          /*#__PURE__*/ React.createElement(
            "span",
            { className: "meta-value" },
            company.abertura,
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "div",
          null,
          /*#__PURE__*/ React.createElement(
            "span",
            { className: "meta-label" },
            "Endereço",
          ),
          /*#__PURE__*/ React.createElement(
            "span",
            { className: "meta-value" },
            company.endereco,
            ", CEP ",
            company.cep,
          ),
        ),
        /*#__PURE__*/ React.createElement(
          "div",
          null,
          /*#__PURE__*/ React.createElement(
            "span",
            { className: "meta-label" },
            "Contato",
          ),
          /*#__PURE__*/ React.createElement(
            "span",
            { className: "meta-value" },
            company.telefone,
            " · ",
            company.email,
          ),
        ),
      ),
      onOpenChat &&
        /*#__PURE__*/ React.createElement(
          "div",
          { className: "company-quick-actions" },
          /*#__PURE__*/ React.createElement(
            "button",
            {
              type: "button",
              className: "company-quick-action",
              onClick: () =>
                onOpenChat("Quais documentos desta base estão vencidos?"),
            },
            /*#__PURE__*/ React.createElement(Clock, { size: 13 }),
            " Consultar vencimentos",
          ),
          /*#__PURE__*/ React.createElement(
            "button",
            {
              type: "button",
              className: "company-quick-action",
              onClick: () =>
                onOpenChat("O que está faltando na documentação desta base?"),
            },
            /*#__PURE__*/ React.createElement(FileSearch, { size: 13 }),
            " Consultar pendências",
          ),
          /*#__PURE__*/ React.createElement(
            "button",
            {
              type: "button",
              className: "company-quick-action",
              onClick: () =>
                onOpenChat("Prepare toda a documentação desta base."),
            },
            /*#__PURE__*/ React.createElement(Package, { size: 13 }),
            " Preparar documentação",
          ),
        ),
    ),
    /*#__PURE__*/ React.createElement(
      "section",
      { className: "section-block" },
      /*#__PURE__*/ React.createElement("h3", null, "Resumo documental"),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "kpi-grid kpi-grid-4" },
        /*#__PURE__*/ React.createElement(KpiCard, {
          icon: FileText,
          label: "Documentos",
          // Mesmo número mostrado no card da base no Dashboard/Empresas
          // (`company.totalDocs`, via `baseOnlyCurrentDocs`) — nunca um
          // cálculo separado aqui. Antes, `baseOnlyDocs.length` contava CADA
          // versão (inclusive arquivadas) sem agrupar por família, o que
          // podia divergir do card mesmo depois de excluir os documentos
          // corporativos (pedido explícito da Iasmin, 2026-09-18: o número
          // do card precisa bater com o que ela vê ao abrir a base).
          value: company.totalDocs,
        }),
        /*#__PURE__*/ React.createElement(KpiCard, {
          icon: CheckCircle2,
          label: "Sem vencimento",
          value: currentBaseDocs.filter((d) => d.status === "sem_vencimento")
            .length,
        }),
        // "Confira as documentações vencidas" (pedido explícito da Iasmin,
        // 2026-09-28): já tinha ficado como um botão de destaque no topo do
        // card da Base, mas ela pediu algo mais discreto — este KpiCard já
        // existia mostrando a contagem de vencidos; agora, quando há pelo
        // menos 1, ele também vira clicável (mesmo mecanismo `onClick` que
        // KpiCard já suporta, usado em CentralOperacoes) e ganha esse texto
        // como `sub`, abrindo o assistente já filtrado nos vencidos desta
        // Base — sem nenhum selo/alerta solto no topo do card, só mais um
        // KpiCard dentro do "Resumo documental" de sempre.
        /*#__PURE__*/ React.createElement(KpiCard, {
          icon: Clock,
          label: "Vencidos",
          value: currentBaseDocs.filter((d) => d.status === "vencido").length,
          tone: currentBaseDocs.some((d) => d.status === "vencido")
            ? "danger"
            : "default",
          sub:
            onOpenChat && currentBaseDocs.some((d) => d.status === "vencido")
              ? "Confira as documentações vencidas"
              : undefined,
          onClick:
            onOpenChat && currentBaseDocs.some((d) => d.status === "vencido")
              ? () =>
                  onOpenChat(
                    `Quais documentos da ${company.tipo === "Matriz" ? "Matriz" : `Filial ${company.id}`} estão vencidos?`,
                  )
              : undefined,
        }),
        /*#__PURE__*/ React.createElement(KpiCard, {
          icon: AlertTriangle,
          label: "Necessitam conferência",
          value: company.flagged,
          tone: company.flagged > 0 ? "accent" : "default",
        }),
      ),
    ),
    /*#__PURE__*/ React.createElement(
      "section",
      { className: "section-block" },
      /*#__PURE__*/ React.createElement("h3", null, "Categorias documentais"),
      /*#__PURE__*/ React.createElement(
        "div",
        { className: "category-list" },
        BASE_CATEGORIES.map((cat) => {
          const docs = baseOnlyDocs.filter((d) => d.categoria === cat.key);
          const isOpen = expanded === cat.key;
          const Icon = cat.icon;
          return /*#__PURE__*/ React.createElement(
            "div",
            {
              key: cat.key,
              className:
                "category-item" + (docs.length ? "" : " category-empty"),
            },
            /*#__PURE__*/ React.createElement(
              "button",
              {
                className: "category-item-head",
                onClick: () => setExpanded(isOpen ? null : cat.key),
              },
              /*#__PURE__*/ React.createElement(
                "span",
                { className: "category-item-left" },
                /*#__PURE__*/ React.createElement(Icon, { size: 16 }),
                /*#__PURE__*/ React.createElement("span", null, cat.label),
              ),
              /*#__PURE__*/ React.createElement(
                "span",
                { className: "category-item-right" },
                /*#__PURE__*/ React.createElement(
                  "span",
                  { className: "category-count" },
                  groupDocumentsByFamily(docs).length,
                ),
                isOpen
                  ? /*#__PURE__*/ React.createElement(ChevronDown, { size: 15 })
                  : /*#__PURE__*/ React.createElement(ChevronRight, {
                      size: 15,
                    }),
              ),
            ),
            isOpen &&
              /*#__PURE__*/ React.createElement(
                "div",
                { className: "category-item-body" },
                docs.length === 0 &&
                  /*#__PURE__*/ React.createElement(
                    "p",
                    { className: "empty-note" },
                    "Documento não localizado na base. Isso não significa ausência — envie a documentação correspondente para indexação.",
                  ),
                groupDocumentsByFamily(docs).map((family) =>
                  family.versions.length > 1
                    ? /*#__PURE__*/ React.createElement(DocFamilyHistory, {
                        key: family.key,
                        company: company,
                        companies: companies,
                        family: family,
                        onNotify: onNotify,
                        onView: onView,
                        isAdmin: isAdmin,
                      })
                    : /*#__PURE__*/ React.createElement(
                        "div",
                        {
                          key: family.versions[0].id,
                          id: "doc-anchor-" + family.versions[0].id,
                          className: "doc-row",
                        },
                        /*#__PURE__*/ React.createElement(
                          "div",
                          { className: "doc-row-main" },
                          /*#__PURE__*/ React.createElement(FileText, {
                            size: 15,
                          }),
                          /*#__PURE__*/ React.createElement(
                            "div",
                            null,
                            /*#__PURE__*/ React.createElement(
                              "div",
                              { className: "doc-row-title" },
                              /*#__PURE__*/ React.createElement(
                                DocTituloEditable,
                                {
                                  doc: family.versions[0],
                                  onNotify: onNotify,
                                  isAdmin: isAdmin,
                                },
                              ),
                              " ",
                              /*#__PURE__*/ React.createElement(
                                "span",
                                { className: "doc-row-version" },
                                family.versions[0].versao,
                              ),
                              " ",
                              /*#__PURE__*/ React.createElement(DocScopeBadge, {
                                doc: family.versions[0],
                              }),
                            ),
                            /*#__PURE__*/ React.createElement(
                              "div",
                              { className: "doc-row-sub" },
                              formatDocDescricao(family.versions[0]),
                            ),
                            family.versions[0].flag &&
                              /*#__PURE__*/ React.createElement(
                                "div",
                                {
                                  className:
                                    "doc-row-flag" +
                                    (family.versions[0].flag.severity ===
                                    "warning"
                                      ? " doc-row-flag-warn"
                                      : ""),
                                },
                                /*#__PURE__*/ React.createElement(HelpCircle, {
                                  size: 13,
                                }),
                                " ",
                                family.versions[0].flag.text,
                              ),
                          ),
                        ),
                        /*#__PURE__*/ React.createElement(DocRowActions, {
                          company: company,
                          companies: companies,
                          doc: family.versions[0],
                          onNotify: onNotify,
                          onView: onView,
                          isAdmin: isAdmin,
                          podeAtualizar: true,
                        }),
                      ),
                ),
              ),
          );
        }),
      ),
    ),
  );
}
