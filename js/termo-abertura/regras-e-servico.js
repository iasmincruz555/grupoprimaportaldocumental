/* js/termo-abertura/regras-e-servico.js — Termo de Abertura de Projeto: etapas, regras e operações. */
/* =========================================================================
   TERMO DE ABERTURA DE PROJETO (2026-10-21, pedido da Iasmin) — antes
   "Informações Financeiras". Cada solicitação de abertura de cliente tem TRÊS
   etapas dentro do mesmo registro (nunca registros separados): Comercial,
   Operacional e Financeiro (Termo de Abertura de Projeto). Os campos vêm do
   modelo oficial "Questionamentos para início de operação V2" (abas Ficha
   Cadastral e Questionário). Cada etapa tem seu indicador de preenchimento
   (vermelho / amarelo / verde, sempre com percentual + texto) e o selo
   "Cliente apto para início!" só aparece com as três etapas verdes E todos os
   campos obrigatórios aplicáveis preenchidos.
   Toda a regra fica em funções PURAS (tap*), reaproveitadas pela lista, pelo
   detalhe e pelos testes — a tela só exibe o resultado.
   Respostas ficam em `item.tap = { comercial:{}, operacional:{}, financeiro:{} }`.
   Para editar a lista de campos: só TAP_ETAPAS abaixo.
   ========================================================================= */
const TAP_LIMITE_AMARELO = 50; // % mínimo (inclusive) para amarelo
const TAP_LIMITE_VERDE = 85; // verde = ACIMA deste % (85% exato ainda é amarelo)
const tapNaoPaga = (v) => /^\s*(n[aã]o|nenhum|nenhuma|n\/a|sem\b)/i.test(String(v || ""));
const TAP_SIM_NAO = ["Sim", "Não"];
const TAP_ETAPAS = [
  {
    key: "comercial",
    titulo: "Comercial",
    origem: "Ficha Cadastral",
    grupos: [
      {
        titulo: "Dados cadastrais",
        campos: [
          { id: "razaoSocial", rotulo: "Razão Social", tipo: "texto", obrig: true },
          { id: "nomeFantasia", rotulo: "Nome Fantasia", tipo: "texto", obrig: false },
          { id: "cnpj", rotulo: "CNPJ", tipo: "cnpj", obrig: true },
          { id: "inscricaoEstadual", rotulo: "Inscrição Estadual", tipo: "texto", obrig: true, dica: "Se for isento, escreva “Isento”." },
          { id: "inscricaoMunicipal", rotulo: "Inscrição Municipal", tipo: "texto", obrig: true, dica: "Se for isento, escreva “Isento”." },
          { id: "atividadePrincipal", rotulo: "Atividade Principal", tipo: "texto", obrig: true },
          { id: "endereco", rotulo: "Endereço", tipo: "texto", obrig: true },
          { id: "cidadeEstado", rotulo: "Cidade/Estado", tipo: "texto", obrig: true },
          { id: "cep", rotulo: "CEP", tipo: "cep", obrig: true },
          { id: "telefone", rotulo: "Telefone", tipo: "telefone", obrig: true },
          { id: "email", rotulo: "E-mail", tipo: "email", obrig: true },
        ],
      },
      {
        titulo: "Situação do cliente",
        campos: [
          { id: "temContrato", rotulo: "Tem contrato?", tipo: "sn", obrig: true },
          { id: "participouBid", rotulo: "Participou de BID?", tipo: "sn", obrig: true },
          { id: "fezHomologacao", rotulo: "Fez homologação no cliente?", tipo: "sn", obrig: true },
          { id: "respOperacionalGrupoprima", rotulo: "Responsável operacional Grupoprima", tipo: "texto", obrig: true },
        ],
      },
      {
        titulo: "Contatos na empresa — Comercial / Compras / Logística",
        campos: [{ id: "contatosComercial", rotulo: "Contatos Comercial / Compras / Logística", tipo: "contatos", obrig: true, dica: "Informe ao menos um contato com nome e telefone ou e-mail." }],
      },
      {
        titulo: "Informações complementares",
        campos: [
          { id: "dataInicioPrevista", rotulo: "Data prevista para início das operações", tipo: "data", obrig: true },
          { id: "tipoProduto", rotulo: "Tipo de produto transportado", tipo: "texto", obrig: true },
          { id: "localColeta", rotulo: "Local de coleta", tipo: "texto", obrig: true },
          { id: "regiaoAtuacao", rotulo: "Região de atuação", tipo: "texto", obrig: true },
          { id: "volumeMedio", rotulo: "Volume médio de cargas / mês", tipo: "texto", obrig: true },
          { id: "observacoes", rotulo: "Observações / particularidades do cliente", tipo: "longo", obrig: false },
        ],
      },
    ],
  },
  {
    key: "operacional",
    titulo: "Operacional",
    origem: "Questionário — seções 1 e 2",
    grupos: [
      {
        titulo: "Contatos na empresa — Operações",
        campos: [{ id: "contatosOperacoes", rotulo: "Contatos Operações", tipo: "contatos", obrig: true, dica: "Informe ao menos um contato com nome e telefone ou e-mail. Inclua aqui o responsável operacional do cliente." }],
      },
      {
        titulo: "1. Acionamento do cliente",
        campos: [
          { id: "q1_1", num: "1.1", rotulo: "Como é o fluxo de acionamento de carga?", dica: "D+1, D+0, sob demanda, para a semana seguinte…", tipo: "longo", obrig: true },
          { id: "q1_2", num: "1.2", rotulo: "A carga é rastreada?", tipo: "sn", obrig: true },
          { id: "q1_3", num: "1.3", rotulo: "Qual o perfil do veículo utilizado/aceito no carregamento?", tipo: "texto", obrig: true },
          { id: "q1_4", num: "1.4", rotulo: "Há requisito de cubagem e tamanho do veículo?", tipo: "texto", obrig: true },
          { id: "q1_5", num: "1.5", rotulo: "Seguro por conta da Transportadora ou do Embarcador?", tipo: "opcao", opcoes: ["Transportadora", "Embarcador"], obrig: true },
          { id: "q1_5_1", num: "1.5.1", rotulo: "Por conta do Transportador: o cliente paga GRIS e Ad Valorem? Já tem definido ou é passado pela Transportadora?", tipo: "texto", obrig: true, aplicaSe: (r) => r.q1_5 === "Transportadora" },
          { id: "q1_5_2", num: "1.5.2", rotulo: "Por conta do Embarcador: qual a PGR?", tipo: "texto", obrig: true, aplicaSe: (r) => r.q1_5 === "Embarcador" },
          { id: "q1_6", num: "1.6", rotulo: "Qual o valor médio de nota fiscal da carga?", tipo: "texto", obrig: true },
          { id: "q1_7", num: "1.7", rotulo: "O XML das NFs será enviado por e-mail ou por algum portal?", tipo: "texto", obrig: true },
          { id: "q1_8", num: "1.8", rotulo: "O cliente possui algum layout de CONEMB para envio dos CT-es?", tipo: "texto", obrig: true },
          { id: "q1_9", num: "1.9", rotulo: "Depois de carregado, o veículo pode aguardar o envio dos CT-es dentro da fábrica ou precisa sair?", tipo: "opcao", opcoes: ["Pode aguardar dentro da fábrica", "Precisa sair"], obrig: true },
          { id: "q1_10", num: "1.10", rotulo: "As cargas serão enviadas já com agenda de descarga ou nós precisamos agendar?", tipo: "opcao", opcoes: ["Já enviadas com agenda de descarga", "Nós agendamos"], obrig: true },
          { id: "q1_10_1", num: "1.10.1", rotulo: "Sendo nós quem agendamos a descarga, qual o meio de solicitação?", tipo: "opcao", opcoes: ["E-mail", "TMS"], obrig: true, aplicaSe: (r) => r.q1_10 === "Nós agendamos" },
          { id: "q1_11", num: "1.11", rotulo: "O cliente tem isenção de ICMS dentro do Estado?", tipo: "sn", obrig: true },
          { id: "q1_12", num: "1.12", rotulo: "Carga paletizada ou batida?", tipo: "opcao", opcoes: ["Paletizada", "Batida"], obrig: true },
          { id: "q1_13", num: "1.13", rotulo: "Os palets precisam ser devolvidos?", tipo: "sn", obrig: true, aplicaSe: (r) => r.q1_12 === "Paletizada" },
          { id: "q1_14", num: "1.14", rotulo: "Quais as exigências para o carregamento (insumos utilizados)?", tipo: "longo", obrig: true },
        ],
      },
      {
        titulo: "2. Carregamento e descarga",
        campos: [
          { id: "q2_1", num: "2.1", rotulo: "Precisamos pagar carregamento ou descarga (livre de carga e descarga)?", tipo: "sn", obrig: true },
          { id: "q2_1_1", num: "2.1.1", rotulo: "Qual a forma de cobrar carregamento/descarga?", tipo: "opcao", opcoes: ["NF de serviço", "CT-e complementar"], obrig: true, aplicaSe: (r) => r.q2_1 === "Sim" },
          { id: "q2_1_2", num: "2.1.2", rotulo: "Em casos de carregamento/descarga, qual canal/contato devemos informar e pedir a validação?", tipo: "texto", obrig: true, aplicaSe: (r) => r.q2_1 === "Sim" },
          { id: "q2_2", num: "2.2", rotulo: "Em casos de devolução / avarias / falta de produto, qual canal/contato devemos informar e pedir a validação?", tipo: "texto", obrig: true },
          { id: "q2_2_1", num: "2.2.1", rotulo: "Pagam frete de devolução?", tipo: "sn", obrig: true },
          { id: "q2_2_2", num: "2.2.2", rotulo: "Qual valor ou porcentagem do frete de devolução?", tipo: "texto", obrig: true, aplicaSe: (r) => r.q2_2_1 === "Sim" },
          { id: "q2_2_3", num: "2.2.3", rotulo: "Qual a forma de cobrança dos fretes de devolução?", tipo: "opcao", opcoes: ["CT-e complementar", "CT-e normal com nota de devolução"], obrig: true, aplicaSe: (r) => r.q2_2_1 === "Sim" },
          { id: "q2_3", num: "2.3", rotulo: "Os comprovantes/recibos de entrega/descarga precisam ser enviados físicos ou pode ser foto?", tipo: "opcao", opcoes: ["Físicos", "Pode ser foto"], obrig: true },
          { id: "q2_5", num: "2.5", rotulo: "Pagam diárias a partir de quantas horas de veículo parado?", dica: "Se não pagam diárias, escreva “Não paga”.", tipo: "texto", obrig: true },
          { id: "q2_5_1", num: "2.5.1", rotulo: "Qual o valor das diárias?", tipo: "texto", obrig: true, aplicaSe: (r) => !tapNaoPaga(r.q2_5) },
          { id: "q2_5_2", num: "2.5.2", rotulo: "Qual a forma de cobrança das diárias?", tipo: "opcao", opcoes: ["NF de serviço", "CT-e complementar"], obrig: true, aplicaSe: (r) => !tapNaoPaga(r.q2_5) },
          { id: "q2_5_3", num: "2.5.3", rotulo: "Em casos de diárias, qual canal/contato devemos informar e pedir a validação?", tipo: "texto", obrig: true, aplicaSe: (r) => !tapNaoPaga(r.q2_5) },
        ],
      },
    ],
  },
  {
    key: "financeiro",
    titulo: "Financeiro — Termo de Abertura de Projeto",
    curto: "Financeiro",
    origem: "Questionário — seção 3",
    grupos: [
      {
        titulo: "Contatos na empresa — Financeiro",
        campos: [{ id: "contatosFinanceiro", rotulo: "Contatos Financeiro", tipo: "contatos", obrig: true, dica: "Informe ao menos um contato com nome e telefone ou e-mail. Inclua aqui o responsável financeiro do cliente." }],
      },
      {
        titulo: "3. Faturamento e pagamento",
        campos: [
          { id: "q3_1", num: "3.1", rotulo: "Como é a composição do frete?", dica: "CT-e, ICMS, pedágio, seguro, carga e descarga.", tipo: "longo", obrig: true },
          { id: "q3_2", num: "3.2", rotulo: "Como é feita a composição de pagamento de diárias, descarga e custos extras? Há cálculo de PIS/COFINS?", tipo: "longo", obrig: true },
          { id: "q3_3", num: "3.3", rotulo: "O pedágio é incluído no valor do CT-e ou pago via Tag?", tipo: "opcao", opcoes: ["Incluído no valor do CT-e", "Pago via Tag"], obrig: true },
          { id: "q3_3_1", num: "3.3.1", rotulo: "Se pela Tag, quais são aceitas pelo Embarcador?", tipo: "texto", obrig: true, aplicaSe: (r) => r.q3_3 === "Pago via Tag" },
          { id: "q3_4", num: "3.4", rotulo: "O pagamento é feito pela capacidade do veículo ou pelas toneladas ocupadas?", tipo: "opcao", opcoes: ["Capacidade do veículo", "Toneladas ocupadas"], obrig: true },
          { id: "q3_5", num: "3.5", rotulo: "Prazo de pagamento?", tipo: "texto", obrig: true },
          { id: "q3_5_1", num: "3.5.1", rotulo: "O prazo de pagamento conta de que momento?", dica: "Da emissão, do recebimento do canhoto, do descarregamento…", tipo: "texto", obrig: true },
          { id: "q3_6", num: "3.6", rotulo: "O cliente disponibiliza portal para antecipação?", tipo: "sn", obrig: true },
          { id: "q3_6_1", num: "3.6.1", rotulo: "Qual o processo para habilitar a antecipação?", tipo: "texto", obrig: true, aplicaSe: (r) => r.q3_6 === "Sim" },
        ],
      },
    ],
  },
];
function tapEtapaPorChave(chave) {
  return TAP_ETAPAS.find((e) => e.key === chave) || null;
}
function tapCamposDaEtapa(etapa) {
  return etapa.grupos.flatMap((g) => g.campos);
}
function tapContatoValido(c) {
  return !!c && String(c.nome || "").trim() !== "" && (String(c.telefone || "").trim() !== "" || String(c.email || "").trim() !== "");
}
function tapCnpjValido(v) {
  const d = String(v || "").replace(/\D/g, "");
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
  const calc = (base) => {
    let soma = 0;
    let peso = base.length - 7;
    for (let i = 0; i < base.length; i++) {
      soma += Number(base[i]) * peso--;
      if (peso < 2) peso = 9;
    }
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(d.slice(0, 12)) === Number(d[12]) && calc(d.slice(0, 13)) === Number(d[13]);
}
/** tapValorValido: o campo conta como PREENCHIDO só se tem conteúdo válido para
 *  o seu tipo (não basta abrir a seção nem digitar espaços). */
function tapValorValido(campo, valor) {
  switch (campo.tipo) {
    case "contatos":
      return Array.isArray(valor) && valor.some(tapContatoValido);
    case "sn":
    case "opcao":
      return (campo.tipo === "sn" ? TAP_SIM_NAO : campo.opcoes).includes(valor);
    case "cnpj":
      return tapCnpjValido(valor);
    case "cep":
      return String(valor || "").replace(/\D/g, "").length === 8;
    case "telefone":
      return String(valor || "").replace(/\D/g, "").length >= 8;
    case "email":
      return finEmailValido(valor);
    case "data":
      return finDataIsoValida(valor);
    default:
      return String(valor == null ? "" : valor).trim() !== "";
  }
}
function tapCampoAplicavel(campo, respostas) {
  return typeof campo.aplicaSe === "function" ? !!campo.aplicaSe(respostas || {}) : true;
}
function tapCorDoPercentual(pct) {
  if (pct > TAP_LIMITE_VERDE) return "verde";
  if (pct >= TAP_LIMITE_AMARELO) return "amarelo";
  return "vermelho";
}
const TAP_ESTADO_ROTULO = { nao_iniciado: "Não iniciado", andamento: "Em andamento", concluido: "Concluído" };
function tapTextoStatus(cor, pct, faltam) {
  if (pct === 0) return "Não iniciado";
  if (cor === "verde") return faltam === 0 ? "Completo" : "Praticamente concluído";
  if (cor === "amarelo") return "Preenchimento parcial";
  return "Preenchimento insuficiente";
}
/** tapCalcularEtapa: percentual = campos OBRIGATÓRIOS APLICÁVEIS válidos ÷
 *  campos obrigatórios aplicáveis. Opcionais e perguntas que não se aplicam
 *  (ex.: 1.5.2 quando o seguro é da transportadora) ficam fora da conta. */
function tapCalcularEtapa(chaveOuEtapa, respostas) {
  const etapa = typeof chaveOuEtapa === "string" ? tapEtapaPorChave(chaveOuEtapa) : chaveOuEtapa;
  const r = respostas || {};
  const aplicaveis = tapCamposDaEtapa(etapa).filter((c) => c.obrig && tapCampoAplicavel(c, r));
  const faltando = aplicaveis.filter((c) => !tapValorValido(c, r[c.id]));
  const total = aplicaveis.length;
  const preenchidos = total - faltando.length;
  // Faixa de cor decidida pelo valor EXATO (verde = acima de 85%; amarelo a partir
  // de 50%). O número exibido é arredondado; se o arredondamento cruzaria a
  // fronteira da faixa (ex.: 85,2% → "85%" verde), mostra uma casa decimal para
  // nunca contradizer a cor.
  const exato = total === 0 ? 0 : (preenchidos / total) * 100;
  const cor = tapCorDoPercentual(exato);
  let pct = preenchidos === 0 ? 0 : Math.max(1, Math.round(exato));
  const pctTexto = tapCorDoPercentual(pct) !== cor ? `${exato.toFixed(1).replace(".", ",")}%` : `${pct}%`;
  // Estado do fluxo visual (círculos): concluído SÓ com todos os obrigatórios aplicáveis
  // válidos; o número inteiro nunca mostra 100% antes disso (99% no máximo).
  const concluido = total > 0 && faltando.length === 0;
  const estado = concluido ? "concluido" : preenchidos === 0 ? "nao_iniciado" : "andamento";
  const pctInt = concluido ? 100 : preenchidos === 0 ? 0 : Math.min(99, Math.max(1, Math.round(exato)));
  return {
    chave: etapa.key,
    titulo: etapa.curto || etapa.titulo,
    total,
    preenchidos,
    faltando,
    pct,
    pctTexto,
    cor,
    texto: tapTextoStatus(cor, pct, faltando.length),
    estado,
    estadoTexto: TAP_ESTADO_ROTULO[estado],
    pctInt,
  };
}
/** tapEfetivo: as respostas de UMA etapa já com os dados que o portal JÁ tem
 *  (pedido da Iasmin, 2026-11-12: nada é perguntado duas vezes). Valor salvo
 *  sempre vence; o dado compartilhado só entra quando a chave ainda não existe
 *  nas respostas da etapa. Perguntas retiradas do formulário continuam
 *  gravadas nos registros antigos e alimentam o campo que as substituiu:
 *    · Razão Social ← Cliente da solicitação; CNPJ ← começa pela Raiz do CNPJ;
 *      Observações ← observações da solicitação; Fez homologação ← "Sim" quando
 *      a abertura veio de uma Homologação concluída;
 *    · "Responsável operacional/financeiro do cliente" (Comercial) → contatos
 *      de Operações/Financeiro; "A carga é rastreada?" (2.4) → pergunta 1.2. */
function tapEfetivo(item, chave) {
  const tap = (item && item.tap) || {};
  const r = { ...(tap[chave] || {}) };
  const com = tap.comercial || {};
  const op = tap.operacional || {};
  const padrao = {};
  const txt = (v) => (typeof v === "string" ? v.trim() : "");
  const contatoDe = (nome) => [{ nome: txt(nome), cargo: "", telefone: "", email: "" }];
  if (chave === "comercial" && item) {
    if (txt(item.cliente)) padrao.razaoSocial = txt(item.cliente);
    const raiz = finRaizCnpj(item);
    if (raiz) padrao.cnpj = raiz + "/";
    if (txt(item.observacoes)) padrao.observacoes = txt(item.observacoes);
    if (item.origemHomologacao) padrao.fezHomologacao = "Sim";
  }
  if (chave === "operacional") {
    if (op.q2_4 === "Sim" || op.q2_4 === "Não") padrao.q1_2 = op.q2_4;
    if (txt(com.respOperacionalCliente)) padrao.contatosOperacoes = contatoDe(com.respOperacionalCliente);
  }
  if (chave === "financeiro" && txt(com.respFinanceiroCliente)) padrao.contatosFinanceiro = contatoDe(com.respFinanceiroCliente);
  Object.keys(padrao).forEach((k) => {
    if (r[k] === undefined || r[k] === null) r[k] = padrao[k];
  });
  return r;
}
/** tapResumo: as três etapas + selo. "Apto" = as TRÊS verdes E nenhum campo
 *  obrigatório aplicável faltando em nenhuma delas (percentual sozinho não basta). */
function tapResumo(item) {
  const tap = (item && item.tap) || {};
  const etapas = TAP_ETAPAS.map((e) => tapCalcularEtapa(e, tapEfetivo(item, e.key)));
  const todasVerdes = etapas.every((e) => e.cor === "verde");
  const semFaltas = etapas.every((e) => e.faltando.length === 0);
  return { etapas, apto: todasVerdes && semFaltas, todasVerdes, semFaltas };
}
/** finSalvarTap: grava as respostas de UMA etapa no mesmo registro. Devolve o
 *  registro novo; o histórico só ganha evento quando a faixa de cor da etapa ou
 *  o selo mudam (salvar a cada digitação não polui o histórico). */
function finSalvarTap(item, campos, usuarioNome) {
  const etapa = tapEtapaPorChave(campos && campos.etapa);
  if (!etapa) return { ok: false, erro: "Etapa desconhecida." };
  const respostas = campos.respostas && typeof campos.respostas === "object" ? campos.respostas : {};
  const antesResumo = tapResumo(item);
  const novoTap = { ...(item.tap || {}), [etapa.key]: respostas };
  const proximo = { ...item, tap: novoTap };
  const depoisResumo = tapResumo(proximo);
  const antesE = antesResumo.etapas.find((e) => e.chave === etapa.key);
  const depoisE = depoisResumo.etapas.find((e) => e.chave === etapa.key);
  const eventos = [];
  if (antesE.cor !== depoisE.cor || antesE.estado !== depoisE.estado) {
    eventos.push(finEvento(usuarioNome, "tap_etapa_atualizada", { etapa: etapa.key, de: antesE.cor, para: depoisE.cor, deEstado: antesE.estado, paraEstado: depoisE.estado, pct: depoisE.pctInt }));
  }
  if (antesResumo.apto !== depoisResumo.apto) {
    eventos.push(finEvento(usuarioNome, depoisResumo.apto ? "tap_apto" : "tap_apto_removido", {}));
  }
  const patchTap = { tap: novoTap };
  if (etapa.key === "comercial" && !finRaizCnpjValida(item.raizCnpj) && tapCnpjValido(respostas.cnpj)) patchTap.raizCnpj = finMascararRaizCnpj(respostas.cnpj);
  return { ok: true, item: finAplicar(item, patchTap, eventos, usuarioNome), eventos, resumo: depoisResumo };
}
/* Raiz do CNPJ (8 primeiros dígitos) do cliente, lida do CNPJ informado na etapa
   Comercial do TAP. Identifica a empresa mesmo quando surgirem novas filiais. */
/** finMascararRaizCnpj: aplica a máscara 00.000.000 enquanto digita (aceita colar o CNPJ
 *  completo — usa os 8 primeiros dígitos). */
function finMascararRaizCnpj(texto) {
  const d = String(texto || "").replace(/\D/g, "").slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 5) return d.slice(0, 2) + "." + d.slice(2);
  return d.slice(0, 2) + "." + d.slice(2, 5) + "." + d.slice(5);
}
function finRaizCnpjValida(texto) {
  return String(texto || "").replace(/\D/g, "").length === 8;
}
function finRaizCnpj(it) {
  const bruto = (it && (it.raizCnpj || (it.tap && it.tap.comercial && it.tap.comercial.cnpj) || it.cnpj)) || "";
  const d = String(bruto).replace(/\D/g, "");
  if (d.length < 8) return "";
  return d.slice(0, 2) + "." + d.slice(2, 5) + "." + d.slice(5, 8);
}
function finFiltrar(items, f) {
  const filtro = f || {};
  return (items || []).filter((it) => {
    if (filtro.cliente) {
      const q = normalize(filtro.cliente);
      const qDig = filtro.cliente.replace(/\D/g, "");
      const porNome = normalize(it.cliente || "").includes(q);
      const porRaiz = qDig.length >= 2 && finRaizCnpj(it).replace(/\D/g, "").includes(qDig);
      if (!porNome && !porRaiz) return false;
    }
    if (filtro.consultor && it.consultor?.nome !== filtro.consultor) return false;
    if (filtro.status && it.status !== filtro.status) return false;
    if (filtro.emailFinanceiro && !normalize(it.emailFinanceiro || "").includes(normalize(filtro.emailFinanceiro))) return false;
    if (filtro.soPendencias && it.status !== "pendencia") return false;
    if (filtro.inicio && new Date(it.criadoEm) < new Date(filtro.inicio + "T00:00:00")) return false;
    if (filtro.fim && new Date(it.criadoEm) > new Date(filtro.fim + "T23:59:59")) return false;
    return true;
  });
}
function finTotais(items) {
  const t = { emAndamento: 0, aguardandoCliente: 0, respostasRecebidas: 0, encaminhadas: 0, pendencias: 0, concluidas: 0, aptos: 0, total: 0 };
  (items || []).forEach((it) => {
    t.total++;
    if (tapResumo(it).apto) t.aptos++;
    if (it.status !== "concluido") t.emAndamento++;
    if (it.status === "aguardando_cliente") t.aguardandoCliente++;
    if (it.status === "resposta_recebida") t.respostasRecebidas++;
    if (it.status === "encaminhado_financeiro" || it.status === "em_analise_financeiro") t.encaminhadas++;
    if (it.status === "pendencia") t.pendencias++;
    if (it.status === "concluido") t.concluidas++;
  });
  return t;
}
function finOrdenar(items) {
  return [...(items || [])].sort((a, b) => String(finUltimaAtualizacao(b) || "").localeCompare(String(finUltimaAtualizacao(a) || "")));
}
function finModeloAtual() {
  return FIN_MODELO_FIXO;
}
function finDescreverEvento(ev) {
  const quem = ev.usuario || "Usuário do portal";
  const dataBR = (iso) => (iso ? isoDateToBR(iso) : "—");
  const statusLabel = (k) => FIN_STATUS_META[k]?.label || k;
  switch (ev.evento) {
    case "criada":
      return { titulo: `${quem} criou a solicitação.`, detalhe: ev.observacoes || null };
    case "modelo_disponibilizado":
      return { titulo: `Modelo oficial (versão ${ev.versao}) disponibilizado ao consultor.`, detalhe: null };
    case "origem_homologacao":
      return { titulo: `${quem} encaminhou o cliente ao Termo de Abertura de Projeto após a conclusão da Homologação.`, detalhe: null };
    case "enviado_ao_cliente":
      return { titulo: `${quem} registrou o envio do modelo ao cliente${ev.email ? ` (${ev.email})` : ""} em ${dataBR(ev.data)}.`, detalhe: null };
    case "resposta_recebida":
      return {
        titulo: `${quem} anexou a resposta do cliente (versão ${ev.versao}): “${ev.arquivo}” — recebida em ${dataBR(ev.data)}.${ev.reabriuStatus ? " O status voltou para “Resposta recebida”." : ""}`,
        detalhe: ev.observacoes || null,
      };
    case "encaminhado_financeiro":
      return {
        titulo: `${quem} encaminhou a resposta (versão ${ev.versaoResposta}) ao Financeiro (${ev.email}) em ${dataBR(ev.data)}.`,
        detalhe: ev.observacoes || null,
      };
    case "status_alterado":
      return { titulo: `${quem} alterou o status de “${statusLabel(ev.de)}” para “${statusLabel(ev.para)}”.`, detalhe: null };
    case "pendencia_sinalizada":
      return { titulo: `${quem} sinalizou uma pendência.`, detalhe: ev.motivo || null };
    case "pendencia_resolvida":
      return { titulo: `${quem} resolveu a pendência — status voltou para “${statusLabel(ev.para)}”.`, detalhe: ev.nota || null };
    case "dados_editados":
      return {
        titulo: `${quem} corrigiu dados da solicitação: ${(ev.alteracoes || []).map((a) => a.campo).join(", ")}.`,
        detalhe: (ev.alteracoes || []).map((a) => `${a.campo}: ${a.de || "—"} → ${a.para || "—"}`).join("\n") || null,
      };
    case "observacao_adicionada":
      return { titulo: `${quem} registrou uma observação.`, detalhe: ev.texto || null };
    case "tap_etapa_atualizada": {
      const nomeEtapa = tapEtapaPorChave(ev.etapa)?.titulo || ev.etapa;
      if (ev.paraEstado) {
        return { titulo: `${quem} atualizou a etapa ${nomeEtapa}: ${TAP_ESTADO_ROTULO[ev.deEstado] || ev.deEstado} → ${TAP_ESTADO_ROTULO[ev.paraEstado] || ev.paraEstado} (${ev.pct}%).`, detalhe: null };
      }
      return { titulo: `${quem} atualizou a etapa ${nomeEtapa}: indicador ${TAP_COR_ROTULO[ev.de] || ev.de} → ${TAP_COR_ROTULO[ev.para] || ev.para} (${ev.pct}%).`, detalhe: null };
    }
    case "tap_apto":
      return { titulo: `As três etapas atingiram o critério: “Cliente apto para início!”.`, detalhe: null };
    case "tap_apto_removido":
      return { titulo: `O selo “Cliente apto para início!” foi removido (alguma etapa deixou de atender ao critério).`, detalhe: null };
    default:
      return { titulo: `${quem} · ${ev.evento}`, detalhe: null };
  }
}
/** finEnviarArquivo: upload real (mesmo tryPersistUploadedFile do resto do
 *  portal). Só devolve ok quando o arquivo foi salvo de verdade — nunca
 *  registra um "recebido" com um arquivo que só existe na memória da aba. */
async function finEnviarArquivo(file, pasta) {
  const res = await tryPersistUploadedFile(file, { pasta });
  if (!res.ok || !(res.driveFileId || res.assetId)) {
    const motivos = {
      arquivo_grande_demais: "O arquivo passa de 20 MB e não pôde ser salvo.",
      formato_nao_suportado: "Este formato de arquivo não é aceito para armazenamento.",
    };
    return { ok: false, erro: motivos[res.reason] || "Não foi possível salvar o arquivo no repositório agora. Tente novamente em instantes." };
  }
  return {
    ok: true,
    arquivo: {
      id: finIdCurto("fin-arq"),
      nome: file.name,
      tamanho: file.size,
      tipo: file.type || "application/octet-stream",
      driveFileId: res.driveFileId || null,
      assetId: res.assetId || null,
    },
  };
}
/** FIN_OPERACOES: tabela única das operações que mudam um registro — cada
 *  uma diz qual permissão exige, qual ação de auditoria registra e qual
 *  mensagem mostra. `finExecutarOperacao` é o ÚNICO caminho que a tela usa
 *  pra alterar um registro, então permissão/visibilidade são checadas aqui
 *  (na lógica), nunca só escondendo um botão. */
const FIN_OPERACOES = {
  anexarResposta: {
    fn: finAnexarResposta,
    exigir: "operar",
    audit: "anexou_resposta_financeira",
    msg: "Resposta do cliente anexada.",
    detalhes: (novo, args) => ({ arquivo: args.arquivo?.nome }),
  },
  encaminhar: {
    fn: finEncaminhar,
    exigir: "operar",
    audit: "encaminhou_financeiro",
    msg: "Encaminhamento ao Financeiro registrado.",
    detalhes: (novo, args) => ({ financeiro: String(args.emailFinanceiro || "").trim() }),
  },
  sinalizarPendencia: {
    fn: finSinalizarPendencia,
    exigir: "operar",
    audit: "sinalizou_pendencia_financeira",
    msg: "Pendência sinalizada.",
  },
  resolverPendencia: {
    fn: finResolverPendencia,
    exigir: "operar",
    audit: "resolveu_pendencia_financeira",
    msg: "Pendência resolvida.",
  },
  observacao: {
    fn: finAdicionarObservacao,
    exigir: "operar",
    audit: "observacao_solicitacao_financeira",
    msg: "Observação registrada.",
  },
  editar: {
    fn: finEditarDados,
    exigir: "admin",
    audit: "editou_solicitacao_financeira",
    msg: "Dados da solicitação atualizados.",
    detalhes: (novo, args, antes) => ({
      campos: (novo.historico[novo.historico.length - 1].alteracoes || []).map((a) => a.campo).join(", "),
    }),
  },
  alterarStatus: {
    fn: finAlterarStatus,
    exigir: "admin",
    audit: "alterou_status_solicitacao_financeira",
    msg: "Status atualizado.",
    detalhes: (novo, args, antes) => ({
      de: FIN_STATUS_META[antes.status]?.label || antes.status,
      para: FIN_STATUS_META[novo.status]?.label || novo.status,
    }),
  },
};
function finExecutarOperacao(item, chave, args, user) {
  const op = FIN_OPERACOES[chave];
  if (!op) return { ok: false, erro: "Operação desconhecida." };
  if (!item || !finPodeVerRegistro(user, item)) return { ok: false, erro: "Você não tem acesso a esta solicitação." };
  if (!can(user, op.exigir === "admin" ? "financeiroAdmin" : "financeiroOperar")) {
    return { ok: false, erro: "Seu perfil não tem permissão para esta ação." };
  }
  const res = op.fn(item, args || {}, user?.nome);
  if (!res.ok) return res;
  return {
    ok: true,
    item: res.item,
    mensagem: op.msg,
    audit: {
      action: op.audit,
      details: {
        cliente: item.cliente,
        raizCnpj: finRaizCnpj(item),
        ...(op.detalhes ? op.detalhes(res.item, args || {}, item) : {}),
      },
    },
  };
}
function finExecutarCriacao(campos, user, modeloVersao) {
  if (!can(user, "financeiroOperar")) return { ok: false, erro: "Seu perfil não tem permissão para criar solicitações." };
  const res = finCriarSolicitacao(campos, user, modeloVersao);
  if (!res.ok) return res;
  return {
    ok: true,
    item: res.item,
    audit: {
      action: "criou_solicitacao_financeira",
      details: { cliente: res.item.cliente, raizCnpj: res.item.raizCnpj, consultor: res.item.consultor.nome },
    },
  };
}
function finVerArquivo(arq, item, { onView, onNotify, versao } = {}) {
  logDocumentAction("visualizou_arquivo_financeiro", { cliente: item.cliente, arquivo: arq.nome });
  return viewHomologAnexo(arq, {
    onView,
    onNotify,
    versaoLabel: versao ? `Versão ${versao}` : undefined,
    onAuditDownload: () => logDocumentAction("baixou_arquivo_financeiro", { cliente: item.cliente, arquivo: arq.nome }),
  });
}
function finBaixarArquivo(arq, item, { onNotify } = {}) {
  return downloadHomologAnexo(arq, {
    onNotify,
    onAuditDownload: () => logDocumentAction("baixou_arquivo_financeiro", { cliente: item.cliente, arquivo: arq.nome }),
  });
}
function finModeloComoBlob() {
  const bin = atob(FIN_MODELO_BASE64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: FIN_MODELO_FIXO.tipo });
}
function finBaixarModelo({ onNotify } = {}) {
  try {
    const url = URL.createObjectURL(finModeloComoBlob());
    const a = document.createElement("a");
    a.href = url;
    a.download = FIN_MODELO_FIXO.nome;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  } catch (e) {
    onNotify?.("Não foi possível baixar o modelo agora. Tente novamente.", "error");
    return false;
  }
  logDocumentAction("baixou_modelo_financeiro", { arquivo: FIN_MODELO_FIXO.nome, versaoModelo: FIN_MODELO_FIXO.versao });
  return true;
}
