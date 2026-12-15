/* js/crm/nucleo.js — CRM Comercial: constantes, configuração padrão, utilitários, validações e histórico. */
/* ---- INTERRUPTOR VISUAL DO CRM (2026-12-15) ----------------------------------
   false = a aba "CRM Comercial" NÃO aparece no menu e a tela não abre.
   true  = tudo volta exatamente como estava. Todo o código do CRM (js/crm,
   css/modulos/crm.css, rotas do servidor e permissões) segue no projeto, sem
   nenhuma alteração; só a exibição foi desligada. Para reativar: trocar para true. */
const CRM_ABA_VISIVEL = false;
/* =========================================================================
   CRM COMERCIAL (2026-12) — módulo novo do portal: funis, negócios, empresas,
   contatos, atividades, histórico, indicadores e relatórios.
   ---------------------------------------------------------------------
   - Usa a MESMA sessão/autenticação do portal (nenhum login novo) e a mesma
     camada de dados (getDb -> /api/db/<coleção>), com 5 coleções próprias:
     crm_negocios, crm_empresas, crm_contatos, crm_atividades, crm_config.
   - Quem pode ver/editar o quê é decidido NO SERVIDOR (index.js do Cloud
     Run): consultor só enxerga e altera os próprios negócios/atividades;
     Administrador enxerga todos; empresas e contatos são cadastros
     compartilhados (evita duplicidade) editáveis só por quem os criou ou pelo
     Administrador; funis/etapas/motivos só o Administrador grava.
   - Exclusão é LÓGICA (campo "excluido"); nada é apagado do banco.
   - Este bloco não altera nenhum outro módulo; os únicos pontos de contato
     são o item de menu, a vista "crm" e o encaminhamento a Homologação.
   ========================================================================= */
const crmH = React.createElement;
const CRM_COL = {
  negocios: "crm_negocios",
  empresas: "crm_empresas",
  contatos: "crm_contatos",
  atividades: "crm_atividades",
  config: "crm_config",
};
const CRM_DIAS_PARADO_PADRAO = 14;
/* ---------- configuração padrão (usada enquanto o Administrador não personalizar) ---------- */
const CRM_FUNIL_PADRAO_ID = "prospeccao";
function crmFunilPadrao() {
  const e = (id, nome, extra) => ({ id, nome, ativa: true, ...(extra || {}) });
  return {
    id: CRM_FUNIL_PADRAO_ID,
    nome: "Prospecção Grupoprima",
    ativo: true,
    etapas: [
      e("e-lead", "Lead identificado"),
      e("e-primeiro", "Primeiro contato"),
      e("e-contato", "Contato realizado"),
      e("e-qualif", "Qualificação"),
      e("e-apres", "Apresentação comercial"),
      e("e-cotacao", "Cotação solicitada"),
      e("e-proposta", "Proposta enviada", { marco: "proposta" }),
      e("e-negoc", "Negociação", { marco: "negociacao" }),
      e("e-aguard", "Aguardando retorno", { marco: "negociacao" }),
      e("e-ganho", "Ganho", { tipo: "ganho" }),
      e("e-perdido", "Perdido", { tipo: "perdido" }),
    ],
  };
}
const CRM_MOTIVOS_PADRAO = [
  { id: "m-preco", nome: "Preço", ativo: true },
  { id: "m-concorrencia", nome: "Concorrência", ativo: true },
  { id: "m-desistiu", nome: "Cliente desistiu", ativo: true },
  { id: "m-operacao", nome: "Operação não atendida", ativo: true },
  { id: "m-prazo", nome: "Prazo", ativo: true },
  { id: "m-sem-retorno", nome: "Ausência de retorno", ativo: true },
  { id: "m-outro", nome: "Outro", ativo: true },
];
const CRM_LISTAS_PADRAO = {
  origens: ["Indicação", "Prospecção ativa", "Site", "LinkedIn", "Evento ou feira", "E-mail marketing", "Cliente existente", "Outro"],
  tiposOperacao: ["Lotação (FTL)", "Line haul", "Last mile", "Armazenagem sob demanda", "Operação dedicada", "Outro"],
  segmentos: ["Alimentos", "Açúcar", "Higiene e saneantes", "Cosméticos", "Alumínio", "Pré-formas", "Madeira", "Materiais de construção", "Fertilizantes e químicos", "Outro"],
  etiquetas: [
    { id: "t-quente", nome: "Quente", cor: "#D64545", ativo: true },
    { id: "t-morno", nome: "Morno", cor: "#C98A00", ativo: true },
    { id: "t-frio", nome: "Frio", cor: "#2E7DA6", ativo: true },
  ],
};
const CRM_CATEGORIAS_ATIVIDADE = [
  { key: "ligacao", label: "Ligação" },
  { key: "reuniao", label: "Reunião" },
  { key: "visita", label: "Visita" },
  { key: "tarefa", label: "Tarefa" },
  { key: "email", label: "E-mail enviado" },
  { key: "apresentacao", label: "Apresentação comercial" },
  { key: "followup", label: "Follow-up" },
  { key: "outra", label: "Outra" },
];
const CRM_PRIORIDADES = [
  { key: "baixa", label: "Baixa" },
  { key: "media", label: "Média" },
  { key: "alta", label: "Alta" },
];
const CRM_UFS = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];
/** crmMontarConfig: junta o que está gravado em crm_config com os padrões. */
function crmMontarConfig(docs) {
  const porId = {};
  (docs || []).forEach((d) => {
    if (d && d.id) porId[d.id] = d;
  });
  const funis = porId.funis && Array.isArray(porId.funis.itens) && porId.funis.itens.length ? porId.funis.itens : [crmFunilPadrao()];
  const motivos = porId.motivos && Array.isArray(porId.motivos.itens) && porId.motivos.itens.length ? porId.motivos.itens : CRM_MOTIVOS_PADRAO;
  const l = porId.listas || {};
  const listas = {
    origens: Array.isArray(l.origens) && l.origens.length ? l.origens : CRM_LISTAS_PADRAO.origens,
    tiposOperacao: Array.isArray(l.tiposOperacao) && l.tiposOperacao.length ? l.tiposOperacao : CRM_LISTAS_PADRAO.tiposOperacao,
    segmentos: Array.isArray(l.segmentos) && l.segmentos.length ? l.segmentos : CRM_LISTAS_PADRAO.segmentos,
    etiquetas: Array.isArray(l.etiquetas) ? l.etiquetas : CRM_LISTAS_PADRAO.etiquetas,
  };
  return { funis, motivos, listas, personalizada: { funis: !!porId.funis, motivos: !!porId.motivos, listas: !!porId.listas } };
}
/* ---------- utilitários ---------- */
function crmUid(prefixo) {
  return `${prefixo || "crm"}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
function crmAgoraIso() {
  return new Date().toISOString();
}
function crmHojeIso(d) {
  const x = d || new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`;
}
function crmSomarDias(iso, dias) {
  const [y, m, d] = iso.split("-").map(Number);
  return crmHojeIso(new Date(y, m - 1, d + dias));
}
function crmDiasEntre(isoA, isoB) {
  const a = new Date(isoA.slice(0, 10) + "T00:00:00");
  const b = new Date(isoB.slice(0, 10) + "T00:00:00");
  return Math.round((b - a) / 86400000);
}
function crmDigitos(t) {
  return String(t || "").replace(/\D/g, "");
}
function crmNorm(t) {
  return String(t || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
function crmNomeEmpresaChave(t) {
  return crmNorm(t)
    .replace(/\b(ltda|sa|s a|me|epp|eireli|ss|cia|companhia|comercio|industria)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
function crmCnpjValido(valor) {
  const c = crmDigitos(valor);
  if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const calc = (base) => {
    let soma = 0;
    let pos = base.length - 7;
    for (let i = 0; i < base.length; i++) {
      soma += Number(base[i]) * pos--;
      if (pos < 2) pos = 9;
    }
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(c.slice(0, 12)) === Number(c[12]) && calc(c.slice(0, 13)) === Number(c[13]);
}
function crmFormatarCnpj(valor) {
  const c = crmDigitos(valor).slice(0, 14);
  if (c.length !== 14) return c;
  return `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12)}`;
}
function crmMascararCnpj(valor) {
  const c = crmDigitos(valor).slice(0, 14);
  let o = c.slice(0, 2);
  if (c.length > 2) o += "." + c.slice(2, 5);
  if (c.length > 5) o += "." + c.slice(5, 8);
  if (c.length > 8) o += "/" + c.slice(8, 12);
  if (c.length > 12) o += "-" + c.slice(12);
  return o;
}
function crmEmailValido(v) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || "").trim());
}
function crmTelefoneValido(v) {
  const d = crmDigitos(v);
  return d.length >= 10 && d.length <= 13;
}
function crmUrlValida(v) {
  const t = String(v || "").trim();
  if (!t) return true;
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : "https://" + t);
    return /\./.test(u.hostname);
  } catch (e) {
    return false;
  }
}
function crmNormalizarUrl(v) {
  const t = String(v || "").trim();
  if (!t) return "";
  return /^https?:\/\//i.test(t) ? t : "https://" + t;
}
/** crmParseValor: aceita "12.500,50", "12500.5", "R$ 12.500" -> número (ou null se vazio / NaN se inválido). */
function crmParseValor(texto) {
  if (texto == null) return null;
  if (typeof texto === "number") return Number.isFinite(texto) ? texto : NaN;
  const bruto = String(texto).trim().replace(/^R\$\s*/i, "");
  if (bruto === "") return null;
  if (!/^-?[\d.,\s]+$/.test(bruto)) return NaN;
  let t = bruto.replace(/[^\d,.\-]/g, "");
  if (!t) return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if ((t.match(/\./g) || []).length > 1) t = t.replace(/\./g, "");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}
function crmMoeda(v) {
  const n = Number(v);
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number.isFinite(n) ? n : 0);
}
function crmMoedaCompacta(v) {
  const n = Number(v) || 0;
  if (Math.abs(n) >= 1e6) return "R$ " + (n / 1e6).toFixed(1).replace(".", ",") + " mi";
  if (Math.abs(n) >= 1e3) return "R$ " + (n / 1e3).toFixed(0) + " mil";
  return crmMoeda(n);
}
function crmDataBr(iso) {
  if (!iso) return "—";
  const s = String(iso).slice(0, 10);
  const [y, m, d] = s.split("-");
  return y && m && d ? `${d}/${m}/${y}` : s;
}
function crmDataHoraBr(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d)) return String(iso);
  return d.toLocaleDateString("pt-BR") + " " + d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}
function crmIniciais(nome) {
  const p = String(nome || "?").trim().split(/\s+/);
  return ((p[0] || "?")[0] + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
}
function crmMesmoUsuario(a, b) {
  if (!a || !b) return false;
  const ea = String(a.email || "").trim().toLowerCase();
  const eb = String(b.email || "").trim().toLowerCase();
  if (ea && eb) return ea === eb;
  const na = String(a.nome || "").trim().toLowerCase();
  const nb = String(b.nome || "").trim().toLowerCase();
  return !!na && na === nb;
}
function crmEhAdmin(u) {
  return !!u && u.perfil === "admin";
}
/** crmPodeEditarRegistro: negócios/atividades (campo responsavel) e empresas/contatos (campo criadoPor). */
function crmPodeEditar(registro, campoDono, usuario) {
  if (!registro || !usuario) return false;
  if (crmEhAdmin(usuario)) return true;
  return crmMesmoUsuario(registro[campoDono], usuario);
}
function crmUsuarioRef(u) {
  return { nome: (u && u.nome) || "Usuário do portal", email: (u && u.email) || "" };
}
function crmEvento(usuario, evento, extra) {
  return { id: crmUid("ev"), at: crmAgoraIso(), usuario: (usuario && usuario.nome) || "Usuário do portal", evento, ...(extra || {}) };
}
/* ---------- funis e etapas ---------- */
function crmFunilPorId(config, id) {
  return config.funis.find((f) => f.id === id) || config.funis.find((f) => f.id === CRM_FUNIL_PADRAO_ID) || config.funis[0];
}
function crmEtapas(funil, { inativas } = {}) {
  return (funil ? funil.etapas : []).filter((e) => inativas || e.ativa !== false);
}
function crmEtapaPorId(funil, id) {
  return funil ? funil.etapas.find((e) => e.id === id) || null : null;
}
function crmEtapaGanho(funil) {
  return funil.etapas.find((e) => e.tipo === "ganho") || null;
}
function crmEtapaPerdido(funil) {
  return funil.etapas.find((e) => e.tipo === "perdido") || null;
}
function crmPrimeiraEtapaAberta(funil) {
  return crmEtapas(funil).find((e) => !e.tipo) || null;
}
function crmEtapasAbertas(funil, { inativas } = {}) {
  return crmEtapas(funil, { inativas }).filter((e) => !e.tipo);
}
/** crmNomeEtapa: nome da etapa mesmo que ela tenha sido desativada ou o funil alterado (histórico preservado). */
function crmNomeEtapa(config, funilId, etapaId) {
  const f = config.funis.find((x) => x.id === funilId);
  const e = f && f.etapas.find((x) => x.id === etapaId);
  return e ? e.nome : etapaId || "—";
}
/* ---------- atividades ---------- */
function crmCategoriaLabel(a) {
  if (a.categoria === "outra" && a.categoriaPersonalizada) return a.categoriaPersonalizada;
  const c = CRM_CATEGORIAS_ATIVIDADE.find((x) => x.key === a.categoria);
  return c ? c.label : a.categoria || "Atividade";
}
/** crmSituacaoAtividade: concluida | cancelada | atrasada | hoje | futura (atrasada/hoje/futura são sempre calculadas, nunca gravadas). */
function crmSituacaoAtividade(a, hoje) {
  if (a.status === "concluida") return "concluida";
  if (a.status === "cancelada") return "cancelada";
  const ref = a.prazo || a.data;
  if (!ref) return "futura";
  if (ref < hoje) return "atrasada";
  if (ref === hoje || (a.data && a.data === hoje)) return "hoje";
  return "futura";
}
const CRM_SITUACAO_META = {
  futura: { label: "Agendada", cls: "futura" },
  hoje: { label: "Hoje", cls: "hoje" },
  atrasada: { label: "Atrasada", cls: "atrasada" },
  concluida: { label: "Concluída", cls: "concluida" },
  cancelada: { label: "Cancelada", cls: "cancelada" },
};
function crmOrdenarAtividades(lista) {
  return lista.slice().sort((a, b) => ((a.data || "9999") + (a.hora || "00:00")).localeCompare((b.data || "9999") + (b.hora || "00:00")));
}
function crmAtividadesDoNegocio(negocioId, atividades) {
  return atividades.filter((a) => a.negocioId === negocioId && !a.excluido);
}
/** crmSituacaoProximaAtividade: o que o cartão do negócio mostra — sem | atrasada | hoje | futura (+ a atividade que dá a data). */
function crmSituacaoProximaAtividade(negocio, atividades, hoje) {
  if (negocio.status && negocio.status !== "aberto") return null;
  const pend = crmOrdenarAtividades(crmAtividadesDoNegocio(negocio.id, atividades).filter((a) => a.status === "agendada"));
  if (pend.length === 0) return { tipo: "sem", data: null, atividade: null };
  const atras = pend.find((a) => crmSituacaoAtividade(a, hoje) === "atrasada");
  const alvo = atras || pend[0];
  return { tipo: crmSituacaoAtividade(alvo, hoje), data: alvo.data || alvo.prazo, atividade: alvo, total: pend.length };
}
function crmDiasSemMovimentacao(negocio, hoje) {
  const base = negocio.ultimaMovimentacaoEm || negocio.criadoEm;
  if (!base) return 0;
  return Math.max(0, crmDiasEntre(String(base).slice(0, 10), hoje));
}
/* ---------- duplicidade ---------- */
function crmAcharEmpresaDuplicada(empresas, { cnpj, razaoSocial, nomeFantasia }, ignorarId) {
  const dig = crmDigitos(cnpj);
  const chaves = [razaoSocial, nomeFantasia].map(crmNomeEmpresaChave).filter((c) => c.length >= 3);
  return (
    empresas.find((e) => {
      if (e.excluido || e.id === ignorarId) return false;
      if (dig.length === 14 && crmDigitos(e.cnpj) === dig) return true;
      const k = [e.razaoSocial, e.nomeFantasia].map(crmNomeEmpresaChave).filter(Boolean);
      return chaves.some((c) => k.includes(c));
    }) || null
  );
}
function crmAcharContatoDuplicado(contatos, { email, nome, sobrenome, empresaId }, ignorarId) {
  const em = String(email || "").trim().toLowerCase();
  const nomeCompleto = crmNorm(`${nome || ""} ${sobrenome || ""}`);
  return (
    contatos.find((c) => {
      if (c.excluido || c.id === ignorarId) return false;
      if (em && String(c.email || "").trim().toLowerCase() === em) return true;
      return !!empresaId && c.empresaId === empresaId && nomeCompleto.length > 3 && crmNorm(`${c.nome || ""} ${c.sobrenome || ""}`) === nomeCompleto;
    }) || null
  );
}
/* ---------- validação (devolve mensagem ou null) ---------- */
function crmValidarEmpresa(d) {
  if (!String(d.razaoSocial || "").trim() && !String(d.nomeFantasia || "").trim()) return { campo: "razaoSocial", msg: "Informe a razão social ou o nome fantasia da empresa." };
  if (String(d.cnpj || "").trim() && !crmCnpjValido(d.cnpj)) return { campo: "cnpj", msg: "O CNPJ informado não é válido. Confira os 14 dígitos ou deixe em branco." };
  if (!crmUrlValida(d.site)) return { campo: "site", msg: "O site informado não parece válido (ex.: www.empresa.com.br)." };
  return null;
}
function crmValidarContato(d) {
  if (!String(d.nome || "").trim()) return { campo: "nome", msg: "Informe o nome do contato." };
  if (String(d.email || "").trim() && !crmEmailValido(d.email)) return { campo: "email", msg: "O e-mail do contato não está em um formato válido." };
  if (String(d.telefone || "").trim() && !crmTelefoneValido(d.telefone)) return { campo: "telefone", msg: "O telefone deve ter DDD e número (10 a 13 dígitos)." };
  if (String(d.whatsapp || "").trim() && !crmTelefoneValido(d.whatsapp)) return { campo: "whatsapp", msg: "O WhatsApp deve ter DDD e número (10 a 13 dígitos)." };
  return null;
}
function crmValidarAtividade(d) {
  if (!String(d.titulo || "").trim()) return { campo: "titulo", msg: "Descreva a atividade." };
  if (!d.data) return { campo: "data", msg: "Informe a data da atividade." };
  if (d.hora && !/^\d{2}:\d{2}$/.test(d.hora)) return { campo: "hora", msg: "Horário inválido." };
  if (d.prazo && d.prazo < d.data) return { campo: "prazo", msg: "O prazo não pode ser anterior à data da atividade." };
  if (d.categoria === "outra" && !String(d.categoriaPersonalizada || "").trim()) return { campo: "categoria", msg: "Informe o nome da categoria personalizada." };
  return null;
}
/* ---------- histórico: diferenças relevantes entre duas versões do negócio ---------- */
function crmEventosDeAlteracao(antes, depois, ctx, usuario) {
  const ev = [];
  const nomeUsuario = (r) => (r && r.nome) || "—";
  if (antes.titulo !== depois.titulo) ev.push(crmEvento(usuario, "campo_alterado", { campo: "Título", de: antes.titulo || "—", para: depois.titulo || "—" }));
  if (Number(antes.valor || 0) !== Number(depois.valor || 0)) ev.push(crmEvento(usuario, "valor_alterado", { de: antes.valor ?? null, para: depois.valor ?? null }));
  if ((antes.previsaoFechamento || "") !== (depois.previsaoFechamento || "")) ev.push(crmEvento(usuario, "previsao_alterada", { de: antes.previsaoFechamento || null, para: depois.previsaoFechamento || null }));
  if (!crmMesmoUsuario(antes.responsavel, depois.responsavel)) ev.push(crmEvento(usuario, "responsavel_alterado", { de: nomeUsuario(antes.responsavel), para: nomeUsuario(depois.responsavel) }));
  if ((antes.origem || "") !== (depois.origem || "")) ev.push(crmEvento(usuario, "campo_alterado", { campo: "Origem do lead", de: antes.origem || "—", para: depois.origem || "—" }));
  if ((antes.tipoOperacao || "") !== (depois.tipoOperacao || "")) ev.push(crmEvento(usuario, "campo_alterado", { campo: "Tipo de operação", de: antes.tipoOperacao || "—", para: depois.tipoOperacao || "—" }));
  if (JSON.stringify((antes.etiquetas || []).slice().sort()) !== JSON.stringify((depois.etiquetas || []).slice().sort())) {
    const nome = (id) => (ctx.etiquetas.find((t) => t.id === id) || { nome: id }).nome;
    ev.push(crmEvento(usuario, "campo_alterado", { campo: "Etiquetas", de: (antes.etiquetas || []).map(nome).join(", ") || "—", para: (depois.etiquetas || []).map(nome).join(", ") || "—" }));
  }
  if ((antes.empresaId || "") !== (depois.empresaId || "")) ev.push(crmEvento(usuario, "campo_alterado", { campo: "Empresa", de: ctx.nomeEmpresa(antes.empresaId), para: ctx.nomeEmpresa(depois.empresaId) }));
  if ((antes.contatoId || "") !== (depois.contatoId || "")) ev.push(crmEvento(usuario, "campo_alterado", { campo: "Contato principal", de: ctx.nomeContato(antes.contatoId), para: ctx.nomeContato(depois.contatoId) }));
  if ((antes.observacoes || "") !== (depois.observacoes || "")) ev.push(crmEvento(usuario, "campo_alterado", { campo: "Observações iniciais", de: "(texto anterior)", para: "(texto atualizado)" }));
  return ev;
}
function crmTextoEvento(e, config, negocio) {
  const v = (x) => (x == null || x === "" ? "—" : x);
  switch (e.evento) {
    case "criado":
      return `Negócio criado${e.etapaNome ? " na etapa “" + e.etapaNome + "”" : ""}.`;
    case "etapa_alterada":
      return `Etapa alterada: ${v(e.deNome)} → ${v(e.paraNome)}.`;
    case "responsavel_alterado":
      return `Responsável alterado: ${v(e.de)} → ${v(e.para)}.`;
    case "valor_alterado":
      return `Valor estimado alterado: ${e.de == null ? "—" : crmMoeda(e.de)} → ${e.para == null ? "—" : crmMoeda(e.para)}.`;
    case "previsao_alterada":
      return `Previsão de fechamento alterada: ${crmDataBr(e.de)} → ${crmDataBr(e.para)}.`;
    case "campo_alterado":
      return `${e.campo} alterado: ${v(e.de)} → ${v(e.para)}.`;
    case "ganho":
      return `Negócio marcado como GANHO${e.valorFinal != null ? " (valor final " + crmMoeda(e.valorFinal) + ")" : ""}.`;
    case "perdido":
      return `Negócio marcado como PERDIDO. Motivo: ${v(e.motivo)}${e.observacao ? " — " + e.observacao : ""}.`;
    case "reaberto":
      return `Negócio reaberto (estava ${e.statusAnterior === "ganho" ? "ganho" : "perdido"}${e.motivoAnterior ? ": " + e.motivoAnterior : ""}).`;
    case "atividade_criada":
      return `Atividade agendada: ${v(e.titulo)} (${crmDataBr(e.data)}).`;
    case "atividade_concluida":
      return `Atividade concluída: ${v(e.titulo)}${e.resultado ? " — " + e.resultado : ""}`;
    case "atividade_cancelada":
      return `Atividade cancelada: ${v(e.titulo)}.`;
    case "atividade_reagendada":
      return `Atividade reagendada: ${v(e.titulo)} (${crmDataBr(e.de)} → ${crmDataBr(e.para)}).`;
    case "arquivo_anexado":
      return `Arquivo anexado: ${v(e.nome)}.`;
    case "arquivo_removido":
      return `Arquivo removido: ${v(e.nome)}.`;
    case "anotacao":
      return "Anotação adicionada.";
    case "homologacao_iniciada":
      return `Homologação iniciada a partir deste negócio (${v(e.homologacaoId)}).`;
    case "contato_adicionado":
      return `Contato adicionado: ${v(e.nome)}.`;
    default:
      return e.evento || "Alteração registrada.";
  }
}

