/* js/documentos/titulos.js — Títulos curtos, descrição e exibição editável dos documentos. */
/** TIPO_TITULO_CURTO: quando o rótulo do tipo documental já usado no
 *  restante do portal é mais longo do que o necessário para um título
 *  objetivo (ex.: "Cartão CNPJ" -> "CNPJ"), este mapa fornece a forma
 *  curta - nunca inventa um tipo novo, só encurta o rótulo já existente. */
const TIPO_TITULO_CURTO = {
  "Cartão CNPJ": "CNPJ",
  "Alvará de Localização e Funcionamento": "Alvará",
};
function tituloCurtoParaTipo(tipo) {
  return tipo ? TIPO_TITULO_CURTO[tipo] || tipo : null;
}
/** generateDocumentTitle: monta um título objetivo, curto e padronizado a
 *  partir da CLASSIFICAÇÃO real do documento (categoria/tipo/base) - nunca
 *  do nome do arquivo original. Ex.: tipo "Cartão CNPJ" + Matriz vira
 *  "CNPJ Matriz". É só o valor INICIAL sugerido; a pessoa pode sempre
 *  editar depois (item "título editável" da nova arquitetura).
 *  Exceção "contratos_sociais" (pedido da Iasmin, 2026-09-15): o `tipo`
 *  dessa categoria é sempre o rótulo GENÉRICO do subtipo (ex.: "Alteração
 *  Contratual", igual para as 24 alterações de uma empresa) — sem o número
 *  da alteração, os cartões do histórico ficavam todos com o mesmo título,
 *  impossíveis de diferenciar. Quando `versao` (vindo de
 *  `extractVersaoLabel`, ex.: "23ª Alteração") tem um número reconhecido e
 *  o `tipo` ainda não o contém, o número é prefixado ao título. Nunca
 *  inventa um número: sem `versao` reconhecida, o título continua só o
 *  rótulo genérico. */
function generateDocumentTitle({ categoria, tipo, companyId, abrangencia, versao, nomeArquivo }) {
  let base =
    tituloCurtoParaTipo(tipo) ||
    CATEGORIES.find((c) => c.key === categoria)?.label ||
    "Documento";
  if (nomeArquivo && TIPOS_CONTABEIS_PERIODICOS.includes(tipo)) {
    base = tituloComAnoContabil(base, nomeArquivo);
  }
  if (categoria === "contratos_sociais" && versao) {
    const m = /^(\d+)/.exec(String(versao).trim());
    if (m && !new RegExp(`(^|\\s)${m[1]}\\D`).test(base)) {
      base = `${m[1]}ª ${base}`;
    }
  }
  if (abrangencia === "estabelecimento_especifico" && companyId) {
    const c = companiesRaw.find((x) => x.id === companyId);
    if (c)
      return `${base} ${c.tipo === "Matriz" ? "Matriz" : `Filial ${c.id}`}`;
  }
  return base;
}
/** docTituloExibido: título mostrado na interface para um documento -
 *  usa o título já salvo/editado quando existir; para documentos antigos
 *  (sem `titulo` gravado) gera o mesmo título padronizado na hora, só
 *  para exibição, sem alterar o registro.
 *  Exceção "contratos_sociais" (pedido da Iasmin, 2026-09-15): documentos
 *  confirmados ANTES da melhoria de título numerado (acima) já têm um
 *  `titulo` gravado igual ao rótulo genérico do tipo (ex.: "Alteração
 *  Contratual", sem número) — nesse caso específico, o título recalculado
 *  agora (com o número da alteração, quando identificável) é usado em vez
 *  do salvo, só para exibição, sem tocar no registro. Qualquer título
 *  realmente diferente do rótulo genérico (editado à mão, ou já com
 *  número) continua prevalecendo — nunca sobrescreve uma edição real. */
function docTituloExibido(doc) {
  if (!doc) return "";
  const gerado = generateDocumentTitle({
    categoria: doc.categoria,
    tipo: doc.tipo,
    companyId: doc.companyId,
    abrangencia: doc.abrangencia,
    versao: doc.versao,
    nomeArquivo: doc.arquivo?.nomeOriginal || null,
  });
  // Demonstrações contábeis por ano (DFC, DRE, Balanço, Faturamento...):
  // título salvo igual ao rótulo genérico do tipo (sem ano) passa a ser
  // exibido com o ano do nome do arquivo — só exibição; título editado à mão
  // nunca é trocado.
  if (
    doc.titulo &&
    gerado &&
    doc.titulo !== gerado &&
    TIPOS_CONTABEIS_PERIODICOS.includes(doc.tipo) &&
    doc.titulo === tituloCurtoParaTipo(doc.tipo)
  ) {
    return gerado;
  }
  if (
    doc.categoria === "contratos_sociais" &&
    doc.titulo &&
    gerado &&
    doc.titulo !== gerado &&
    doc.titulo === tituloCurtoParaTipo(doc.tipo)
  ) {
    return gerado;
  }
  return (
    doc.titulo ||
    gerado ||
    doc.tipo ||
    "Documento"
  );
}
/** formatDocDescricao: monta a descrição padronizada do documento, SEMPRE
 *  na ordem fixa [número] · [órgão] · emitido em [data] · válido até [data] ·
 *  [formato] · [tamanho] - cada parte só aparece quando o dado foi realmente
 *  identificado, nunca um segmento vazio (ex.: "· · emitido em ·"). A versão
 *  (`versao`) não entra aqui de propósito — já aparece em destaque ao lado
 *  do título (doc-row-version/timeline-meta), duplicar sobrecarregaria a
 *  linha sem agregar informação nova. */
function formatDocDescricao(doc) {
  if (!doc) return "";
  const partes = [];
  if (doc.numero) partes.push(doc.numero);
  if (doc.orgao) partes.push(doc.orgao);
  if (doc.emissao) partes.push(`emitido em ${doc.emissao}`);
  if (doc.validade) partes.push(`válido até ${doc.validade}`);
  if (doc.formato) partes.push(doc.formato);
  const tamanho = doc.arquivo?.tamanho || doc.tamanho;
  if (tamanho) partes.push(tamanho);
  return partes.join(" · ");
}
/** formatValidadeResumo: frase objetiva sobre a validade REAL de um
 *  documento, a partir só do que já está no cadastro (`doc.validade`/
 *  `doc.status`, preenchidos na indexação a partir do texto real do
 *  arquivo — `extractDataValidade`/`computeDocStatus` — nunca um valor
 *  inventado aqui). Fonte única tanto para o cartão do documento
 *  (DocResultCard) quanto para a resposta do assistente quando a pergunta
 *  é sobre a validade de um documento específico (pedido explícito da
 *  Iasmin, 2026-09-25: "quero que o assistente seja capaz de dizer a
 *  validade de qualquer documento que possua o registro no portal"). */
function formatValidadeResumo(doc) {
  if (!doc) return "não informado";
  if (!doc.validade) return "sem vencimento aplicável";
  const dias = daysUntil(doc.validade);
  if (doc.status === "vencido") {
    return `venceu em ${doc.validade}${dias !== null ? ` (há ${Math.abs(dias)} dia${Math.abs(dias) === 1 ? "" : "s"})` : ""}`;
  }
  if (doc.status === "proximo") {
    return `válido até ${doc.validade}${dias !== null ? ` (vence em ${dias} dia${dias === 1 ? "" : "s"})` : ""}`;
  }
  if (doc.status === "nao_identificado") {
    return `${doc.validade} — data não pôde ser confirmada, verifique o cadastro do documento`;
  }
  return `válido até ${doc.validade}`;
}
/** DocTituloEditable: título do documento (curto, objetivo, independente do
 *  nome do arquivo original — item 2/6) sempre editável pelo usuário. Salva
 *  diretamente no registro em `documentos_confirmados` (capability "db");
 *  como a tela já escuta essa coleção via onSnapshot, a alteração aparece
 *  em toda a interface assim que é salva, sem duplicar o documento. */
function DocTituloEditable({ doc, onNotify, className, isAdmin }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  function startEdit(e) {
    e.stopPropagation();
    setValue(docTituloExibido(doc));
    setEditing(true);
  }
  function cancelEdit(e) {
    e?.stopPropagation();
    setEditing(false);
  }
  async function save(e) {
    e?.stopPropagation();
    const novo = value.trim();
    if (!novo) {
      onNotify?.("O título não pode ficar vazio.", "error");
      return;
    }
    if (novo === docTituloExibido(doc)) {
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      const db = await getDb();
      if (db && doc?.id) {
        const tituloAnterior = docTituloExibido(doc);
        await db
          .collection("documentos_confirmados")
          .doc(doc.id)
          .set({ ...doc, titulo: novo });
        logDocumentAction("editou_titulo_documento", {
          documento: novo,
          tituloAnterior,
        });
        onNotify?.("Título atualizado.", "info");
        setEditing(false);
      } else {
        onNotify?.(
          "Sem armazenamento persistente disponível nesta sessão — a alteração de título não pôde ser salva.",
          "error",
        );
      }
    } catch (err) {
      onNotify?.("Não foi possível salvar o novo título agora.", "error");
    } finally {
      setSaving(false);
    }
  }
  if (editing && isAdmin) {
    return /*#__PURE__*/ React.createElement(
      "span",
      { className: "doc-titulo-edit", onClick: (e) => e.stopPropagation() },
      /*#__PURE__*/ React.createElement("input", {
        type: "text",
        className: "doc-titulo-edit-input",
        value: value,
        autoFocus: true,
        disabled: saving,
        onChange: (e) => setValue(e.target.value),
        onKeyDown: (e) => {
          if (e.key === "Enter") save(e);
          if (e.key === "Escape") cancelEdit(e);
        },
      }),
      /*#__PURE__*/ React.createElement(
        "button",
        {
          type: "button",
          className: "doc-titulo-edit-btn",
          title: "Salvar título",
          disabled: saving,
          onClick: save,
        },
        saving
          ? /*#__PURE__*/ React.createElement(Loader2, {
              size: 12,
              className: "spin",
            })
          : /*#__PURE__*/ React.createElement(CheckCircle2, { size: 12 }),
      ),
      /*#__PURE__*/ React.createElement(
        "button",
        {
          type: "button",
          className: "doc-titulo-edit-btn",
          title: "Cancelar",
          disabled: saving,
          onClick: cancelEdit,
        },
        /*#__PURE__*/ React.createElement(X, { size: 12 }),
      ),
    );
  }
  return /*#__PURE__*/ React.createElement(
    "span",
    { className: (className || "") + " doc-titulo-editable" },
    docTituloExibido(doc),
    isAdmin &&
      [
        " ",
        /*#__PURE__*/ React.createElement(
          "button",
          {
            key: "pencil",
            type: "button",
            className: "doc-titulo-edit-pencil",
            title: "Editar título",
            onClick: startEdit,
          },
          /*#__PURE__*/ React.createElement(Pencil, { size: 11 }),
        ),
      ],
  );
}

/** extractVersaoLabel: só para documentos societários — extrai o número/
 *  ordem da alteração contratual quando ele aparece explicitamente no nome
 *  ou conteúdo (ex.: "15ª alteração" → "15ª Alteração"). Nunca inventa um
 *  número quando ele não está escrito; nesse caso retorna null e o campo
 *  fica como "não identificado" em vez de um valor fabricado.
 *  Correção (pedido da Iasmin, 2026-09-17 — "contratos sociais fora de
 *  ordem"): a Grupoprima também nomeia alterações reais com "ACS"
 *  (ex.: "23- ACS GLOBAL LOGISTICA", "22ª ACS ...", "20ª ACS_RODOPRIMA"),
 *  às vezes sem a palavra "alteração" por extenso, às vezes com "°" (grau)
 *  em vez de "ª", às vezes com "_" ou "-" no lugar de espaço. A versão
 *  antiga só reconhecia "Nª alteração" com espaço — por isso justamente as
 *  alterações mais recentes (22ª/23ª, nomeadas "ACS") não eram reconhecidas
 *  e uma alteração mais antiga (mas com o texto certinho) acabava marcada
 *  como ATUAL. Agora aceita "alteração" OU "acs" como indicador, com
 *  qualquer separador comum entre o número e a palavra. */ function extractVersaoLabel(
  categoria,
  text,
) {
  if (categoria !== "contratos_sociais") return null;
  const norm = normalize(text);
  const m = /(\d+)\s*[oaºª°]?[\s_.-]*(altera[c]ao|acs)/.exec(norm);
  if (m) return `${m[1]}ª Alteração`;
  if (/consolida[c]ao/.test(norm)) return "Consolidação";
  if (/distrato/.test(norm)) return "Distrato";
  return null;
}
/** CHAT_ONLY_CATEGORY_ALIASES: sinônimos que só valem quando é a PESSOA
 *  pedindo um documento no chat — nunca usados pelo classificador
 *  (CATEGORY_ALIASES/DOC_TYPE_KEYWORDS continuam sem "cnpj" isolado, de
 *  propósito, porque quase todo documento brasileiro imprime um CNPJ em
 *  algum lugar, e um ARQUIVO não deve ser classificado como "Cartão CNPJ"
 *  só por citar o número). Mas quando alguém digita "CNPJ de PE" no chat,
 *  a intenção real é quase sempre pedir o próprio Cartão CNPJ — por isso
 *  esse alias existe só aqui, restrito ao reconhecimento de pedidos do
 *  chat (detectRequestedCategories), nunca à análise de conteúdo de um
 *  arquivo enviado. */ const CHAT_ONLY_CATEGORY_ALIASES = [
  { key: "cnpj", match: /\bcnpj\b/ },
];
