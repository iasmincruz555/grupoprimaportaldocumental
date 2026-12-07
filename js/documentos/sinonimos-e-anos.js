/* js/documentos/sinonimos-e-anos.js — Sinônimos de tipos de documento e detecção de anos. */
/** TIPO_LABEL_SINONIMOS_LEGADOS: quando o rótulo CANÔNICO de um tipo (o que
 *  aparece acima em DOC_TYPE_KEYWORDS, usado pro reconhecimento do PEDIDO)
 *  precisa mudar pra ficar mais claro ou consistente com os demais, um
 *  documento REAL já cadastrado ANTES da troca pode continuar com o campo
 *  `tipo` gravado com o rótulo ANTIGO — a busca (`d.tipo === label`) não
 *  pode simplesmente parar de achar esse documento por causa disso. Mesma
 *  causa raiz já corrigida pra "CND Federal" em 2026-09-21 (documentos reais
 *  gravados como "Certidão de Regularidade Fiscal", consolidados num único
 *  tipo); aqui, pro rótulo "CNDT" → "CND Trabalhista" (2026-09-22, bug real
 *  relatado pela Iasmin: o documento real já cadastrado da Matriz tem
 *  `tipo` gravado literalmente como "CND Trabalhista", nunca a sigla
 *  "CNDT" sozinha — ver comentário completo na entrada do tipo acima).
 *  Lista pensada pra crescer: uma troca de rótulo futura só precisa
 *  adicionar uma entrada aqui — tanto `searchDocuments` (chat) quanto
 *  `matchChecklistItemToCompany` (envio em lote) usam
 *  `tipoLabelsAceitos` para aceitar o rótulo antigo como sinônimo do
 *  atual, nunca só o mais recente. */
const TIPO_LABEL_SINONIMOS_LEGADOS = [
  { atual: "CND Trabalhista", legado: "CNDT" },
  // 2026-10-08: o documento real já cadastrado ficou com `tipo` "Carta
  // Bancária" (ver print da Iasmin); todas as variações de nome da carta de
  // titularidade valem como o MESMO tipo, tanto na busca quanto no
  // agrupamento "Dados Bancários" de Contabilidade.
  ...[
    "Carta Bancária",
    "Carta de Titularidade",
    "Titularidade Bancária",
    "Dados Bancários",
    "Informações Bancárias",
    "Dados do Banco",
    "Dados da Conta",
  ].map((legado) => ({ atual: "Carta de Titularidade Bancária", legado })),
];
function tipoLabelsAceitos(label) {
  const legados = TIPO_LABEL_SINONIMOS_LEGADOS.filter((s) => s.atual === label).map((s) => s.legado);
  return [label, ...legados];
}
/* CATEGORY_ALIASES — reconhecimento de categoria por nome de arquivo/pasta/
 * conteúdo. Além da própria palavra da categoria, inclui sinônimos REAIS já
 * usados nos documentos que a própria Iasmin cadastrou (Cartão CNPJ, Alvará,
 * Licença Sanitária, IBAMA, AVCB, CNDT, apólices...) — sem isso, o
 * reconhecimento por palavra-chave exige que o nome/conteúdo repita a
 * palavra exata da categoria, o que fazia documentos óbvios (ex.: um
 * certificado do IBAMA, que é claramente Ambiental) cair em "necessita de
 * conferência" só porque não continham literalmente a palavra "ambiental".
 * Cada padrão é específico o bastante para não colidir com outra categoria
 * (ex.: "licenca sanitaria" aqui, nunca "licenca" isolado). Reestruturada
 * em 2026-09-14 para a nova taxonomia de 11 categorias (7 por Base + 4 de
 * abrangência empresarial — ver BASE_CATEGORIES/EMPRESA_CATEGORIES); as
 * antigas "cadastral"/"fiscal_tributaria" foram divididas entre "cnpj",
 * "inscricoes" e "certidoes_negativas", e "societaria"/"contratos" foram
 * absorvidas por "contratos_sociais" (empresarial) — documentos de
 * contrato comercial comum (sem ser o contrato social em si) caem em
 * "outros" da Base, por não terem categoria própria nesta reestruturação
 * (nunca inventada além das 11 pedidas). */ const CATEGORY_ALIASES =
  [
    {
      // 2026-09-15: removida a alternativa solta "\bcnpj\b" — ela casava
      // qualquer menção incidental da palavra (ex.: "inscrita no CNPJ sob o
      // número..." em rodapés/boilerplate de QUALQUER documento), fazendo
      // documentos de outras categorias (ex.: Declaração de Faturamento)
      // serem classificados como "CNPJ" só por citar o próprio CNPJ da
      // empresa. As frases abaixo continuam cobrindo os documentos que são,
      // de fato, sobre o CNPJ (Cartão CNPJ, comprovante de inscrição e
      // situação cadastral).
      key: "cnpj",
      match:
        /cart[aã]o cnpj|comprovante de inscri[cç][aã]o e (de )?situa[cç][aã]o cadastral|situa[cç][aã]o cadastral/,
    },
    {
      key: "inscricoes",
      match:
        /inscri[cç][aã]o estadual|inscri[cç][aã]o municipal|cadastro de contribuinte|inscri[cç][aã]o no cadastro/,
    },
    {
      key: "certidoes_negativas",
      match:
        /certidao negativa|\bcnd\b|\bcndt\b|d[eé]bitos trabalhistas|regularidade fiscal/,
    },
    {
      key: "licencas_autorizacoes",
      match:
        /licen[cç]a|autoriza[cç][aã]o|alvar[aá]|\bafe\b|localiza[cç][aã]o e funcionamento|vigil[aâ]ncia sanit[aá]ria|funcionamento especial/,
    },
    {
      key: "ambiental",
      match:
        /ambiental|\bibama\b|\bcetesb\b|\bimasul\b|licen[cç]a operacional|licen[cç]a de opera[cç][aã]o|autoriza[cç][aã]o ambiental|cadastro t[eé]cnico federal|\bctf\b|declara[cç][aã]o ambiental/,
    },
    {
      key: "seguranca_qualidade_compliance",
      // "gerenciamento|gest[ãa]o de riscos?" adicionado em 2026-09-22 (mesmo
      // bug/pedido do PGR em DOC_TYPE_KEYWORDS acima: "gestão de riscos"
      // sozinho, sem a sigla "PGR" na frase, não batia nem com a categoria
      // inteira antes disso).
      match:
        /seguranca|qualidade|compliance|\bavcb\b|\bclcb\b|bombeiro|vistoria|sassmaq|brigada de inc[eê]ndio|\bpgr\b|\bpae\b|\bpcmso\b|controle medico( de)? saude ocupacional|auditoria|certifica[cç][aã]o|(gerenciamento|gest[aã]o) de riscos?/,
    },
    { key: "outros", match: /^outros/ },
    {
      key: "contratos_sociais",
      match:
        /societari|societ[a]ri|contrato social|altera[cç][aã]o contratual|consolida[cç][aã]o do contrato|junta comercial|\bjuce[a-z]*\b|estatuto social|distrato|requerimento de empresari|procura[cç][aã]o|\d+\s*[oaºª]?\s*altera[cç][aã]o/,
    },
    {
      key: "contabilidade",
      match:
        /contab[i]|balan[cç]o patrimonial|(?:^|[^a-z0-9])dre(?![a-z0-9])|(?:^|[^a-z0-9])dfc(?![a-z0-9])|fluxos? de caixa|demonstra[cç][aã]o (do resultado|cont[aá]bel)|relat[oó]rio cont[aá]bil|declara[cç][aã]o de faturamento|titularidade|carta (de |do |da )?banc|dados? (banc|do banco|da conta)|informa[cç](?:[aã]o|[oõ]es) banc|conta corrente|comprovantes? de pagamento/,
    },
    {
      key: "seguros",
      match:
        /seguro|apolice|ap[oó]lice|endosso|sinistro|corretora de seguros|condi[cç][oõ]es particulares/,
    },
    {
      key: "planos_procedimentos_manuais",
      match:
        /plano de conting[eê]ncia|procedimento operacional|\bpop\b|\bmanual\b|pol[i]tica (corporativa|interna)|instru[cç][aã]o de trabalho/,
    },
  ];
/** SEGUROS_CLIENTES_ESPECIFICOS_CONHECIDOS: nomes de clientes que já têm
 *  apólice/endosso PRÓPRIO, dedicado só a eles (ex.: "Endosso Nestlé") —
 *  pedido explícito da Iasmin, 2026-09-17: "isso poderá acontecer mais
 *  vezes", então a lista foi pensada pra crescer conforme novos clientes
 *  específicos surgirem (é só adicionar uma entrada aqui). Usada em dois
 *  lugares: (1) classificação automática de um arquivo (Drive sync) — citar
 *  um desses nomes já marca subcategoria "clientes_especificos", mesmo sem
 *  nenhuma das frases genéricas abaixo ("apólice dedicada", "cliente
 *  específico" etc.); (2) reconhecimento do pedido no chat
 *  (detectSeguroClienteEspecificoNome) — "seguro da Nestlé" busca só os
 *  documentos desse cliente, nunca os gerais da empresa. */ const SEGUROS_CLIENTES_ESPECIFICOS_CONHECIDOS =
  [{ nome: "Nestlé", match: /nestle/ }];
/** detectSegurosSubcategoria: sinal fraco (melhor esforço, nunca bloqueia a
 *  classificação da categoria "Seguros" em si) para distinguir seguros
 *  gerais de seguros direcionados a um cliente/contrato/operação
 *  específicos (item 4 do pedido) — marca "clientes_especificos" quando o
 *  texto cita um cliente conhecido (SEGUROS_CLIENTES_ESPECIFICOS_CONHECIDOS,
 *  ex.: "Nestlé") OU quando diz isso explicitamente por uma frase genérica;
 *  por padrão (sem nenhum dos dois sinais) fica "geral", nunca presumido.
 *  Administrador sempre pode corrigir na edição manual. */ function detectSegurosSubcategoria(
  normText,
) {
  if (
    SEGUROS_CLIENTES_ESPECIFICOS_CONHECIDOS.some((c) => c.match.test(normText))
  )
    return "clientes_especificos";
  if (
    /direcionad[oa]s? a clientes? espec[ií]fic|cliente[s]? espec[ií]fico|apolice.{0,15}(dedicada|espec[ií]fica|exclusiva)|seguro.{0,15}(dedicado|espec[ií]fico|exclusivo).{0,12}(para|ao|do|de)|seguro.{0,12}(do|para o|para a) cliente|endosso espec[ií]fico|opera[cç][aã]o espec[ií]fica|contrato espec[ií]fico de seguro/.test(
      normText,
    )
  )
    return "clientes_especificos";
  return null;
}
/** detectSeguroClienteEspecificoNome: reconhece, num pedido do CHAT, se a
 *  pessoa está pedindo o seguro de um cliente específico conhecido (ex.:
 *  "seguro da Nestlé") — devolve o nome do cliente (pra localizar os
 *  documentos certos) ou null quando nenhum cliente conhecido foi citado
 *  (pedido genérico de "seguro", que deve trazer só os gerais da empresa).
 *  Mesma lista de SEGUROS_CLIENTES_ESPECIFICOS_CONHECIDOS — nunca inventa um
 *  cliente que não está cadastrado ali. */ function detectSeguroClienteEspecificoNome(
  text,
) {
  const norm = normalize(text);
  const found = SEGUROS_CLIENTES_ESPECIFICOS_CONHECIDOS.find((c) =>
    c.match.test(norm),
  );
  return found ? found.nome : null;
}
/** AFE_ATIVIDADES_CONHECIDAS: atividades/categorias de produto já vistas nas
 *  AFEs reais da Grupoprima (ex.: "AFE de Saneantes" vs "AFE de Cosméticos,
 *  Correlatos") — pedido explícito da Iasmin, 2026-09-18: "se eu pedir a AFE
 *  de saneantes, ele vai saber diferenciar da de cosméticos?". Ao contrário
 *  do Contrato Social (uma família, versões sequenciais), cada AFE é sua
 *  própria família (ver docFamilyFor) e pode haver mais de uma válida ao
 *  mesmo tempo — então o pedido no chat precisa dizer qual atividade quer,
 *  do mesmo jeito que SEGUROS_CLIENTES_ESPECIFICOS_CONHECIDOS já faz pra
 *  seguro de cliente específico. Lista pensada pra crescer: é só adicionar
 *  uma entrada aqui quando uma nova AFE de atividade diferente for
 *  cadastrada. */ const AFE_ATIVIDADES_CONHECIDAS =
  [
    { nome: "Cosméticos, Correlatos", match: /cosmetic/ },
    { nome: "Saneantes", match: /saneante/ },
  ];
/** detectAfeAtividade: reconhece, num pedido do CHAT, se a pessoa está
 *  pedindo a AFE de uma atividade/categoria de produto conhecida (ex.: "AFE
 *  de saneantes") — devolve o nome dessa atividade (pra restringir a busca
 *  só à AFE correspondente) ou null quando nenhuma atividade conhecida foi
 *  citada (pedido genérico de "AFE", que — como nenhuma AFE é "arquivada"
 *  em relação à outra — deve trazer TODAS as AFEs válidas, não escolher uma
 *  só). Mesma lista de AFE_ATIVIDADES_CONHECIDAS — nunca inventa uma
 *  atividade que não está cadastrada ali. */ function detectAfeAtividade(
  text,
) {
  const norm = normalize(text);
  const found = AFE_ATIVIDADES_CONHECIDAS.find((a) => a.match.test(norm));
  return found ? found.nome : null;
}
/** afeDocMatchesAtividade: testa se UM DOCUMENTO (não o texto do pedido) é a
 *  AFE daquela atividade — usa o mesmo regex de AFE_ATIVIDADES_CONHECIDAS,
 *  mas contra o título/nome do arquivo/descrição do próprio documento
 *  (docFamily da AFE não é legível — é baseada no id/driveFileId — então não
 *  dá pra comparar por família como se faz com seguroCliente). */ function afeDocMatchesAtividade(
  d,
  nomeAtividade,
) {
  const atividade = AFE_ATIVIDADES_CONHECIDAS.find(
    (a) => a.nome === nomeAtividade,
  );
  if (!atividade) return false;
  const texto = normalize(
    [d.titulo, d.arquivo?.nomeOriginal, d.descricao].filter(Boolean).join(" "),
  );
  return atividade.match.test(texto);
}
/** detectAnoDocumento: extrai os anos de 4 dígitos (20xx) citados num pedido
 *  (chat ou linha de checklist do Envio em Lote) — usado pra diferenciar
 *  documentos de tipos em SEM_SUBSTITUICAO_TIPOS que se repetem ano a ano
 *  sem se substituir (ex.: "DRE de 2024", "Balanço de 2023"). Sem ano
 *  citado, devolve null (o pedido genérico do tipo, ex.: "me manda o DRE",
 *  deve trazer TODOS os anos disponíveis, nunca só o mais recente — nenhum
 *  é "o atual"). Com UM ano citado, devolve esse ano como STRING (contrato
 *  original, mantido de propósito — outros pontos do código comparam
 *  `anoDocumento === "2024"` diretamente). Estendido em 2026-09-28 (pedido
 *  explícito da Iasmin) pra reconhecer MAIS DE UM ano na mesma frase
 *  ("Faturamento 2025 e 2024", "Balanço patrimonial 2025, 2024 e 2023") —
 *  antes só o primeiro ano citado era reconhecido, e os demais eram
 *  silenciosamente ignorados (bug real: pedir "2025 e 2024" só trazia
 *  2025): nesse caso (2+ anos), devolve um ARRAY com cada ano, na ordem em
 *  que aparecem no texto, sem repetição — todo chamador que precisa dessa
 *  distinção usa `Array.isArray(anoDocumento)` (ver
 *  matchChecklistItemToCompany); os demais (docTextMentionsAno,
 *  formatAnosLabel) aceitam string OU array igualmente. */
function detectAnoDocumento(text) {
  const anos = [
    ...new Set((String(text || "").match(/\b20\d{2}\b/g) || [])),
  ];
  if (anos.length === 0) return null;
  return anos.length === 1 ? anos[0] : anos;
}
/** formatAnosLabel: um ano só (string) ou uma lista de anos
 *  (`detectAnoDocumento`) formatado por extenso pra compor rótulos de "não
 *  encontrado" — "2025", "2025 e 2024", "2025, 2024 e 2023". */
function formatAnosLabel(anoOuAnos) {
  const lista = Array.isArray(anoOuAnos) ? anoOuAnos : anoOuAnos ? [anoOuAnos] : [];
  if (lista.length <= 1) return lista[0] || "";
  return `${lista.slice(0, -1).join(", ")} e ${lista[lista.length - 1]}`;
}
