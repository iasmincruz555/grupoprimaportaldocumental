/* js/termo-abertura/componentes.js — Termo de Abertura de Projeto: chips, esferas, campos e modais. */
/* ---- Termo de Abertura de Projeto: componentes ---- */
const TAP_COR_ROTULO = { vermelho: "vermelho", amarelo: "amarelo", verde: "verde" };
function TapChip({ e, compacto }) {
  return finEl(
    "span",
    { className: `tap-chip tap-cor-${e.cor}`, title: `${e.titulo}: ${e.pctTexto} — ${e.texto}`, "data-etapa": e.chave, "data-cor": e.cor },
    finEl("span", { className: "tap-chip-dot", "aria-hidden": "true" }),
    finEl("span", { className: "tap-chip-nome" }, e.titulo),
    finEl("strong", null, e.pctTexto),
    !compacto && finEl("span", { className: "tap-chip-texto" }, "· " + e.texto),
  );
}
function TapChips({ item, compacto }) {
  const r = tapResumo(item);
  return finEl("span", { className: "tap-chips" }, r.etapas.map((e) => finEl(TapChip, { key: e.chave, e, compacto })));
}
/** Esferas do dashboard (pedido da Iasmin, 2026-11-12): uma por etapa, na linha de
 *  cada cliente. Usam o MESMO percentual de preenchimento da solicitação
 *  (tapResumo → pctInt), mas com as faixas próprias do dashboard:
 *  0–60% vermelho · 61–79% amarelo · 80–100% verde. */
const TAP_ESFERA_AMARELO_A_PARTIR_DE = 61;
const TAP_ESFERA_VERDE_A_PARTIR_DE = 80;
function tapCorEsfera(pct) {
  if (pct >= TAP_ESFERA_VERDE_A_PARTIR_DE) return "verde";
  if (pct >= TAP_ESFERA_AMARELO_A_PARTIR_DE) return "amarelo";
  return "vermelho";
}
function TapEsfera({ e }) {
  const cor = tapCorEsfera(e.pctInt);
  const R = 15;
  const C = 2 * Math.PI * R;
  const cheia = e.pctInt >= 100;
  return finEl(
    "span",
    {
      className: `tap-esfera tap-cor-${cor}` + (cheia ? " tap-esfera-cheia" : ""),
      title: `${e.titulo}: ${e.pctInt}% — ${e.estadoTexto}`,
      role: "img",
      "aria-label": `${e.titulo}: ${e.pctInt}% preenchido`,
      "data-etapa": e.chave,
      "data-pct": e.pctInt,
      "data-cor": cor,
    },
    finEl(
      "span",
      { className: "tap-esfera-disco" },
      finEl(
        "svg",
        { viewBox: "0 0 40 40", "aria-hidden": "true" },
        finEl("circle", { className: "tap-esfera-miolo", cx: 20, cy: 20, r: R }),
        finEl("circle", { className: "tap-esfera-trilho", cx: 20, cy: 20, r: R, fill: "none", strokeWidth: 4 }),
        finEl("circle", { className: "tap-esfera-prog", cx: 20, cy: 20, r: R, fill: "none", strokeWidth: 4, strokeLinecap: "round", transform: "rotate(-90 20 20)", strokeDasharray: C, strokeDashoffset: C * (1 - Math.min(100, e.pctInt) / 100), style: { opacity: e.pctInt === 0 ? 0 : 1 } }),
      ),
      finEl("span", { className: "tap-esfera-pct" }, cheia ? finEl(CheckCircle2, { size: 16 }) : e.pctInt + "%"),
    ),
    finEl("span", { className: "tap-esfera-rotulo" }, e.titulo),
  );
}
function TapEsferas({ item }) {
  const r = tapResumo(item);
  return finEl("span", { className: "tap-esferas", role: "group", "aria-label": "Preenchimento das etapas: Comercial, Operacional e Financeiro" }, r.etapas.map((e) => finEl(TapEsfera, { key: e.chave, e })));
}
function TapSelo({ grande }) {
  return finEl(
    "span",
    { className: "tap-selo" + (grande ? " tap-selo-grande" : ""), role: "status", "data-testid": grande ? "tap-selo" : "tap-selo-lista" },
    finEl(CheckCircle2, { size: grande ? 20 : 13 }),
    "Cliente apto para início!",
  );
}
function TapAutoTexto(props) {
  const { value, onChange, inputMode, placeholder, disabled, id, ariaLabel, minRows, multilinha } = props;
  const ref = React.useRef(null);
  const ajustar = React.useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = el.scrollHeight + 2 + "px";
  }, []);
  React.useLayoutEffect(ajustar, [value]);
  React.useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    let larg = el.offsetWidth;
    const ro = new ResizeObserver(() => {
      if (el.offsetWidth !== larg) { larg = el.offsetWidth; ajustar(); }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ajustar]);
  return finEl("textarea", {
    ref,
    id,
    className: "tap-auto",
    rows: minRows || 1,
    value: value || "",
    disabled,
    inputMode,
    placeholder,
    "aria-label": ariaLabel,
    onChange: (e) => onChange(multilinha ? e.target.value : e.target.value.replace(/[\r\n]+/g, " ")),
    onKeyDown: multilinha ? undefined : (e) => { if (e.key === "Enter") e.preventDefault(); },
  });
}
function TapContatos({ valor, editavel, onChange }) {
  const lista = Array.isArray(valor) && valor.length ? valor : [{ nome: "", cargo: "", telefone: "", email: "" }];
  function set(i, campo, v) {
    onChange(lista.map((c, k) => (k === i ? { ...c, [campo]: v } : c)));
  }
  return finEl(
    "div",
    { className: "tap-contatos" },
    lista.map((c, i) =>
      finEl(
        "div",
        { key: i, className: "tap-contato-linha" },
        finEl(TapAutoTexto, { placeholder: "Nome", value: c.nome, disabled: !editavel, onChange: (v) => set(i, "nome", v), ariaLabel: "Nome do contato" }),
        finEl(TapAutoTexto, { placeholder: "Cargo / área", value: c.cargo, disabled: !editavel, onChange: (v) => set(i, "cargo", v), ariaLabel: "Cargo ou área" }),
        finEl(TapAutoTexto, { placeholder: "Telefone", inputMode: "tel", value: c.telefone, disabled: !editavel, onChange: (v) => set(i, "telefone", v), ariaLabel: "Telefone do contato" }),
        finEl(TapAutoTexto, { placeholder: "E-mail", inputMode: "email", value: c.email, disabled: !editavel, onChange: (v) => set(i, "email", v), ariaLabel: "E-mail do contato" }),
        editavel && lista.length > 1 && finEl("button", { type: "button", className: "mini-download-btn", onClick: () => onChange(lista.filter((_, k) => k !== i)), "aria-label": "Remover contato" }, finEl(Trash2, { size: 13 })),
      ),
    ),
    editavel && finEl("button", { type: "button", className: "mini-download-btn tap-add-contato", onClick: () => onChange([...lista, { nome: "", cargo: "", telefone: "", email: "" }]) }, finEl(Plus, { size: 13 }), " Adicionar contato"),
  );
}
const TAP_ERRO_TIPO = { cnpj: "CNPJ inválido.", cep: "CEP deve ter 8 dígitos.", telefone: "Telefone incompleto.", email: "E-mail inválido.", data: "Data inválida." };
function TapCampo({ campo, valor, editavel, onChange }) {
  const preenchido = tapValorValido(campo, valor);
  const temTexto = typeof valor === "string" && valor.trim() !== "";
  const erroTipo = !preenchido && temTexto && TAP_ERRO_TIPO[campo.tipo] ? TAP_ERRO_TIPO[campo.tipo] : null;
  const id = "tap-" + campo.id;
  let controle;
  if (campo.tipo === "contatos") controle = finEl(TapContatos, { valor, editavel, onChange });
  else if (campo.tipo === "longo") controle = finEl(TapAutoTexto, { id, value: valor, disabled: !editavel, minRows: 2, onChange: onChange, multilinha: true });
  else if (campo.tipo === "sn" || campo.tipo === "opcao") {
    const opcoes = campo.tipo === "sn" ? TAP_SIM_NAO : campo.opcoes;
    controle = finEl(
      "div",
      { className: "tap-opcoes", role: "radiogroup", "aria-label": campo.rotulo },
      opcoes.map((o) =>
        finEl("button", { key: o, type: "button", role: "radio", "aria-checked": valor === o, disabled: !editavel, className: "tap-opcao" + (valor === o ? " ativa" : ""), onClick: () => onChange(valor === o ? "" : o) }, o),
      ),
    );
  } else if (campo.tipo !== "data") {
    controle = finEl(TapAutoTexto, {
      id,
      value: valor,
      disabled: !editavel,
      inputMode: campo.tipo === "telefone" ? "tel" : campo.tipo === "email" ? "email" : undefined,
      placeholder: campo.tipo === "cnpj" ? "00.000.000/0000-00" : campo.tipo === "cep" ? "00000-000" : undefined,
      onChange: onChange,
    });
  } else {
    controle = finEl("input", { id, type: "date", value: valor || "", disabled: !editavel, onChange: (e) => onChange(e.target.value) });
  }
  return finEl(
    "div",
    { className: "tap-campo" + (campo.obrig && !preenchido ? " tap-campo-pend" : "") + (campo.tipo === "contatos" || campo.tipo === "longo" ? " tap-campo-larga" : ""), "data-campo": campo.id, "data-preenchido": preenchido ? "sim" : "nao" },
    finEl(
      "label",
      { htmlFor: id },
      campo.num ? finEl("span", { className: "tap-campo-num" }, campo.num) : null,
      campo.rotulo,
      campo.obrig ? finEl("span", { className: "tap-obrig", title: "Obrigatório" }, " *") : finEl("span", { className: "tap-opc" }, " (opcional)"),
    ),
    campo.dica && finEl("div", { className: "tap-dica" }, campo.dica),
    controle,
    erroTipo && finEl("div", { className: "tap-erro" }, erroTipo),
  );
}
function TapEditor({ etapa, valores, editavel, onChange }) {
  const r = valores || {};
  return finEl(
    "div",
    { className: "tap-editor", "data-testid": "tap-editor-" + etapa.key },
    etapa.grupos.map((g) =>
      finEl(
        "fieldset",
        { key: g.titulo, className: "tap-grupo" },
        finEl("legend", null, g.titulo),
        finEl(
          "div",
          { className: "tap-campos" },
          g.campos.filter((c) => tapCampoAplicavel(c, r)).map((c) => finEl(TapCampo, { key: c.id, campo: c, valor: r[c.id], editavel, onChange: (v) => onChange({ ...r, [c.id]: v }) })),
        ),
      ),
    ),
  );
}
function FinStatusBadge({ status }) {
  const meta = FIN_STATUS_META[status] || { label: status, className: "status-ok" };
  return finEl("span", { className: "status-badge " + meta.className }, meta.label);
}
function FinModal({ titulo, subtitulo, icon, onClose, children }) {
  return finEl(
    "div",
    { className: "docs-modal-overlay", onClick: onClose },
    finEl(
      "div",
      { className: "docs-modal homolog-form-modal", onClick: (e) => e.stopPropagation() },
      finEl(
        "div",
        { className: "docs-modal-head" },
        finEl(
          "div",
          null,
          finEl("div", { className: "docs-modal-title" }, icon, " ", titulo),
          subtitulo && finEl("div", { className: "docs-modal-sub" }, subtitulo),
        ),
        finEl("button", { className: "icon-btn-dark", onClick: onClose, "aria-label": "Fechar" }, finEl(X, { size: 18 })),
      ),
      finEl("div", { className: "docs-modal-body" }, children),
    ),
  );
}
function FinCampo({ rotulo, dica, children }) {
  return finEl(
    "div",
    { className: "homolog-field" },
    finEl("label", null, rotulo, dica && finEl("span", { className: "homolog-field-hint" }, dica)),
    children,
  );
}
function FinAcoesForm({ onCancel, ocupado, rotuloOk, rotuloOcupado }) {
  return finEl(
    "div",
    { className: "homolog-form-actions" },
    finEl("button", { type: "button", className: "filters-clear-btn", onClick: onCancel, disabled: ocupado, style: { flex: "none" } }, "Cancelar"),
    finEl("button", { type: "submit", className: "doc-download-btn", disabled: ocupado }, ocupado ? rotuloOcupado || "Salvando..." : rotuloOk),
  );
}
function FinErro({ erro }) {
  if (!erro) return null;
  return finEl("div", { className: "login-error" }, finEl(AlertTriangle, { size: 14 }), " ", erro);
}
function FinNovaSolicitacaoModal({ currentUser, modeloVersao, onClose, onCriar }) {
  const [cliente, setCliente] = useState("");
  const [raizCnpj, setRaizCnpj] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [erro, setErro] = useState(null);
  function handleSubmit(e) {
    e.preventDefault();
    const res = onCriar({ cliente, raizCnpj, observacoes });
    if (!res.ok) setErro(res.erro);
  }
  return finEl(
    FinModal,
    {
      titulo: "Nova solicitação de abertura de cliente",
      subtitulo: `Consultor responsável: ${currentUser?.nome || "—"} · ${new Date().toLocaleDateString("pt-BR")}`,
      icon: finEl(Plus, { size: 16 }),
      onClose,
    },
    finEl(
      "form",
      { onSubmit: handleSubmit },
      finEl(FinErro, { erro }),
      finEl(FinCampo, { rotulo: "Cliente" }, finEl("input", { type: "text", value: cliente, onChange: (e) => setCliente(e.target.value), placeholder: "Razão social ou nome fantasia do cliente", autoFocus: true })),
      finEl(
        FinCampo,
        { rotulo: "Raiz do CNPJ", dica: " (obrigatório — 8 primeiros dígitos, comuns a todas as filiais do cliente)" },
        finEl("input", { type: "text", inputMode: "numeric", value: raizCnpj, onChange: (e) => setRaizCnpj(finMascararRaizCnpj(e.target.value)), placeholder: "00.000.000", maxLength: 10, autoComplete: "off", "data-testid": "nova-raiz-cnpj" }),
      ),
      finEl(FinCampo, { rotulo: "Observações", dica: " (opcional)" }, finEl("textarea", { value: observacoes, onChange: (e) => setObservacoes(e.target.value), placeholder: "Contexto adicional sobre esta solicitação" })),
      finEl("p", { className: "homolog-bases-hint" }, modeloVersao ? `Modelo oficial em uso: versão ${modeloVersao}.` : "Ainda não há modelo oficial cadastrado — peça ao Administrador para enviá-lo."),
      finEl(FinAcoesForm, { onCancel: onClose, rotuloOk: "Registrar solicitação" }),
    ),
  );
}
function FinAnexarRespostaModal({ item, onClose, onConfirmar }) {
  const [arquivo, setArquivo] = useState(null);
  const [dataRecebimento, setDataRecebimento] = useState(finHojeIso());
  const [observacoes, setObservacoes] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(null);
  const inputRef = useRef(null);
  const proximaVersao = (item.respostas || []).length + 1;
  async function handleSubmit(e) {
    e.preventDefault();
    if (enviando) return;
    if (!arquivo) {
      setErro("Selecione o arquivo devolvido pelo cliente.");
      return;
    }
    if (!finDataIsoValida(dataRecebimento) || dataRecebimento > finHojeIso()) {
      setErro("Informe uma data de recebimento válida (não pode ser futura).");
      return;
    }
    setErro(null);
    setEnviando(true);
    const up = await finEnviarArquivo(arquivo, finPastaResposta(item.cliente, item.id));
    if (!up.ok) {
      setEnviando(false);
      setErro(up.erro);
      return;
    }
    const res = await onConfirmar({ arquivo: up.arquivo, dataRecebimento, observacoes });
    if (!res.ok) {
      setEnviando(false);
      setErro(res.erro);
    }
  }
  return finEl(
    FinModal,
    {
      titulo: proximaVersao > 1 ? "Anexar nova versão da resposta" : "Anexar resposta do cliente",
      subtitulo: `${item.cliente} · esta será a versão ${proximaVersao}`,
      icon: finEl(UploadCloud, { size: 16 }),
      onClose: enviando ? () => {} : onClose,
    },
    finEl(
      "form",
      { onSubmit: handleSubmit },
      finEl(FinErro, { erro }),
      proximaVersao > 1 && finEl("p", { className: "homolog-bases-hint" }, "As versões anteriores continuam guardadas no histórico — nada é substituído."),
      finEl(
        FinCampo,
        { rotulo: "Arquivo devolvido pelo cliente" },
        finEl(
          "div",
          { className: "homolog-dropzone", onClick: () => inputRef.current?.click(), role: "button", tabIndex: 0 },
          finEl(FolderArchive, { size: 20 }),
          finEl("span", null, arquivo ? `${arquivo.name} (${formatBytes(arquivo.size)})` : "Clique para selecionar o arquivo"),
          finEl("input", { ref: inputRef, type: "file", hidden: true, onChange: (e) => setArquivo(e.target.files?.[0] || null) }),
        ),
      ),
      finEl(FinCampo, { rotulo: "Data de recebimento" }, finEl("input", { type: "date", value: dataRecebimento, max: finHojeIso(), onChange: (e) => setDataRecebimento(e.target.value) })),
      finEl(FinCampo, { rotulo: "Observações", dica: " (opcional)" }, finEl("textarea", { value: observacoes, onChange: (e) => setObservacoes(e.target.value), placeholder: "Ex.: cliente corrigiu a tabela de prazos" })),
      finEl(FinAcoesForm, { onCancel: onClose, ocupado: enviando, rotuloOk: "Anexar resposta", rotuloOcupado: "Enviando arquivo..." }),
    ),
  );
}
function FinEncaminharModal({ item, onClose, onConfirmar }) {
  const respostas = item.respostas || [];
  const [emailFinanceiro, setEmailFinanceiro] = useState(item.emailFinanceiro || "");
  const [dataEncaminhamento, setDataEncaminhamento] = useState(finHojeIso());
  const [versaoResposta, setVersaoResposta] = useState(respostas.length ? respostas[respostas.length - 1].versao : 1);
  const [observacoes, setObservacoes] = useState("");
  const [erro, setErro] = useState(null);
  function handleSubmit(e) {
    e.preventDefault();
    const res = onConfirmar({ emailFinanceiro, dataEncaminhamento, versaoResposta, observacoes });
    if (!res.ok) setErro(res.erro);
  }
  return finEl(
    FinModal,
    { titulo: "Encaminhar ao Financeiro", subtitulo: `${item.cliente} · o e-mail será enviado ao Financeiro com a resposta do cliente em anexo`, icon: finEl(Send, { size: 16 }), onClose },
    finEl(
      "form",
      { onSubmit: handleSubmit },
      finEl(FinErro, { erro }),
      finEl(FinCampo, { rotulo: "E-mail(s) do Financeiro", dica: " (obrigatório — o 1º recebe o e-mail; os demais, separados por ponto e vírgula, vão em cópia)" }, finEl("input", { type: "text", inputMode: "email", value: emailFinanceiro, onChange: (e) => setEmailFinanceiro(e.target.value), placeholder: "E-mail(s) interno(s) para o qual a resposta foi encaminhada", autoComplete: "off", autoFocus: true })),
      finEl(FinCampo, { rotulo: "Data do encaminhamento" }, finEl("input", { type: "date", value: dataEncaminhamento, max: finHojeIso(), onChange: (e) => setDataEncaminhamento(e.target.value) })),
      respostas.length > 1 &&
        finEl(
          FinCampo,
          { rotulo: "Versão da resposta encaminhada" },
          finEl(
            "select",
            { value: versaoResposta, onChange: (e) => setVersaoResposta(Number(e.target.value)) },
            [...respostas].reverse().map((r) => finEl("option", { key: r.id, value: r.versao }, `Versão ${r.versao} — ${r.arquivo.nome}`)),
          ),
        ),
      finEl(FinCampo, { rotulo: "Observações", dica: " (opcional)" }, finEl("textarea", { value: observacoes, onChange: (e) => setObservacoes(e.target.value), placeholder: "Vai junto no corpo do e-mail ao Financeiro" })),
      finEl(FinAcoesForm, { onCancel: onClose, rotuloOk: "Enviar e registrar encaminhamento" }),
    ),
  );
}
function FinTextoModal({ titulo, subtitulo, icon, rotulo, dica, placeholder, rotuloBotao, onClose, onConfirmar }) {
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState(null);
  function handleSubmit(e) {
    e.preventDefault();
    const res = onConfirmar({ texto });
    if (!res.ok) setErro(res.erro);
  }
  return finEl(
    FinModal,
    { titulo, subtitulo, icon, onClose },
    finEl(
      "form",
      { onSubmit: handleSubmit },
      finEl(FinErro, { erro }),
      finEl(FinCampo, { rotulo, dica }, finEl("textarea", { value: texto, onChange: (e) => setTexto(e.target.value), placeholder, autoFocus: true })),
      finEl(FinAcoesForm, { onCancel: onClose, rotuloOk: rotuloBotao }),
    ),
  );
}
function FinEditarModal({ item, onClose, onConfirmar }) {
  const temEncaminhamento = (item.encaminhamentos || []).length > 0;
  const [v, setV] = useState({
    cliente: item.cliente || "",
    consultorNome: item.consultor?.nome || "",
    consultorEmail: item.consultor?.email || "",
    raizCnpj: finRaizCnpj(item),
    emailFinanceiro: item.emailFinanceiro || "",
    observacoes: item.observacoes || "",
  });
  const [erro, setErro] = useState(null);
  const set = (k) => (e) => setV((prev) => ({ ...prev, [k]: e.target.value }));
  function handleSubmit(e) {
    e.preventDefault();
    const res = onConfirmar(v);
    if (!res.ok) setErro(res.erro);
  }
  return finEl(
    FinModal,
    { titulo: "Editar dados da solicitação", subtitulo: "Administrador — cada correção fica registrada no histórico e na auditoria.", icon: finEl(Pencil, { size: 16 }), onClose },
    finEl(
      "form",
      { onSubmit: handleSubmit },
      finEl(FinErro, { erro }),
      finEl(FinCampo, { rotulo: "Cliente" }, finEl("input", { type: "text", value: v.cliente, onChange: set("cliente") })),
      finEl(FinCampo, { rotulo: "Consultor responsável" }, finEl("input", { type: "text", value: v.consultorNome, onChange: set("consultorNome") })),
      finEl(FinCampo, { rotulo: "E-mail do consultor", dica: " (opcional)" }, finEl("input", { type: "text", value: v.consultorEmail, onChange: set("consultorEmail") })),
      finEl(FinCampo, { rotulo: "Raiz do CNPJ", dica: " (8 dígitos)" }, finEl("input", { type: "text", inputMode: "numeric", value: v.raizCnpj, maxLength: 10, placeholder: "00.000.000", onChange: (e) => setV((prev) => ({ ...prev, raizCnpj: finMascararRaizCnpj(e.target.value) })) })),
      temEncaminhamento && finEl(FinCampo, { rotulo: "E-mail(s) do Financeiro (último encaminhamento)", dica: " (separe com ponto e vírgula)" }, finEl("input", { type: "text", value: v.emailFinanceiro, onChange: set("emailFinanceiro") })),
      finEl(FinCampo, { rotulo: "Observações" }, finEl("textarea", { value: v.observacoes, onChange: set("observacoes") })),
      finEl(FinAcoesForm, { onCancel: onClose, rotuloOk: "Salvar correções" }),
    ),
  );
}
function FinModeloCard({ podeBaixar, onBaixar }) {
  return finEl(
    "section",
    { className: "section-block homolog-detail-card fin-modelo-card" },
    finEl("h3", null, "Modelo oficial de preenchimento — Termo de Abertura de Projeto"),
    finEl(
      "p",
      { className: "homolog-bases-hint" },
      "Baixe o modelo e use-o como roteiro para reunir as informações das três etapas (Comercial, Operacional e Financeiro). O envio ao cliente continua sendo feito pelo seu e-mail corporativo — depois, registre a solicitação abaixo e preencha as etapas.",
    ),
    finEl(
      "div",
      { className: "fin-modelo-linha" },
      finEl(FileText, { size: 18 }),
      finEl(
        "div",
        { className: "fin-modelo-info" },
        finEl("div", { className: "fin-modelo-nome" }, FIN_MODELO_FIXO.nome, finEl("span", { className: "fin-versao-tag" }, `Versão ${FIN_MODELO_FIXO.versao}`)),
        finEl("div", { className: "fin-modelo-meta" }, `Modelo oficial da Grupoprima · ${formatBytes(FIN_MODELO_FIXO.tamanho)} · disponível somente para download`),
      ),
      finEl(
        "div",
        { className: "fin-modelo-acoes" },
        podeBaixar && finEl("button", { type: "button", className: "kpi-new-homolog-btn", onClick: onBaixar }, finEl(Download, { size: 14 }), " Baixar modelo"),
      ),
    ),
  );
}
// Retorno do cliente na tabela: a resposta mais recente (versão mais alta) com
// "Ver" e "Baixar" direto na linha — sem precisar abrir a solicitação.
function finRetornoCliente(it, { onView, onNotify } = {}) {
  const respostas = it.respostas || [];
  if (respostas.length === 0) return finEl("span", { className: "fin-retorno-vazio" }, "—");
  const r = respostas[respostas.length - 1];
  return finEl(
    "button",
    {
      type: "button",
      className: "mini-download-btn fin-retorno-btn",
      title: `${r.arquivo.nome} · versão ${r.versao}${respostas.length > 1 ? ` (mais recente de ${respostas.length})` : ""}`,
      onClick: () => finVerArquivo(r.arquivo, it, { onView, onNotify, versao: r.versao }),
    },
    finEl(Eye, { size: 13 }),
    " Visualizar arquivo",
  );
}
/** TapAnel: círculo com traçado de progresso ao redor da borda (SVG). A transição
 *  do traçado é por CSS (stroke-dashoffset) e começa em 0 ao montar. */
function TapAnel({ pct, estado }) {
  const [vis, setVis] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setVis(pct));
    return () => cancelAnimationFrame(id);
  }, [pct]);
  const R = 44;
  const C = 2 * Math.PI * R;
  return finEl(
    "div",
    { className: "tap-anel-wrap" },
    finEl(
      "svg",
      { className: "tap-anel", viewBox: "0 0 100 100", "aria-hidden": "true" },
      finEl("circle", { className: "tap-anel-fundo", cx: 50, cy: 50, r: R }),
      finEl("circle", { className: "tap-anel-trilho", cx: 50, cy: 50, r: R, fill: "none", strokeWidth: 5 }),
      finEl("circle", {
        className: "tap-anel-prog",
        cx: 50,
        cy: 50,
        r: R,
        fill: "none",
        strokeWidth: 5,
        strokeLinecap: "round",
        transform: "rotate(-90 50 50)",
        strokeDasharray: C,
        strokeDashoffset: C * (1 - vis / 100),
        style: { opacity: pct === 0 ? 0 : 1 },
      }),
    ),
    finEl(
      "div",
      { className: "tap-anel-centro" },
      estado === "concluido" ? finEl(CheckCircle2, { size: 28 }) : finEl("span", { className: "tap-anel-pct" }, pct + "%"),
    ),
  );
}
/** TapSecao: fluxo horizontal Comercial → Operacional → Financeiro (círculos de
 *  progresso) + painel da etapa escolhida. A ordem é só visual: qualquer etapa
 *  abre e edita a qualquer momento, sem bloqueio pelas anteriores. */
function TapSecao({ cliente, resumo, aberta, draft, editavel, salvo, onAbrir, onAlterar, onBaixarModelo, intermedio }) {
  const etapaAberta = aberta ? tapEtapaPorChave(aberta) : null;
  const resAberta = aberta ? resumo.etapas.find((e) => e.chave === aberta) : null;
  const passos = [];
  resumo.etapas.forEach((e, i) => {
    const etapa = TAP_ETAPAS[i];
    if (i > 0) passos.push(finEl("div", { key: "lig" + i, className: "tap-lig", "aria-hidden": "true" }, finEl(ChevronRight, { size: 18 })));
    const restam = Math.max(0, 100 - e.pctInt);
    passos.push(
      finEl(
        "button",
        {
          key: e.chave,
          type: "button",
          className: `tap-passo tap-est-${e.estado}` + (aberta === e.chave ? " aberta" : ""),
          "aria-expanded": aberta === e.chave,
          "aria-label": `${e.titulo}: ${e.pctInt}% — ${e.estadoTexto}`,
          "data-testid": "tap-etapa-" + e.chave,
          "data-pct": e.pctInt,
          "data-estado": e.estado,
          onClick: () => onAbrir(e.chave),
        },
        finEl(TapAnel, { pct: e.pctInt, estado: e.estado }),
        finEl("div", { className: "tap-passo-nome" }, finEl("span", { className: "tap-etapa-num" }, String(i + 1)), finEl("span", null, e.titulo)),
        finEl("div", { className: "tap-passo-status", "data-testid": "tap-pct-" + e.chave }, e.estadoTexto),
        finEl(
          "div",
          { className: "tap-passo-sub" },
          e.estado === "concluido" ? "Obrigatórios completos" : `Faltam ${restam}% · ${e.faltando.length} ${e.faltando.length === 1 ? "campo" : "campos"}`,
        ),
      ),
    );
  });
  return finEl(
    React.Fragment,
    null,
    finEl(
    "section",
    { className: "section-block homolog-detail-card tap-secao", "data-testid": "tap-secao" },
    finEl(
      "div",
      { className: "tap-secao-topo" },
      finEl(
        "div",
        null,
        finEl("h3", null, cliente ? `Etapas do Termo de Abertura de Projeto — ${cliente}` : "Etapas do Termo de Abertura de Projeto"),
        finEl("p", { className: "homolog-bases-hint" }, "Preencha em qualquer ordem: cada etapa avança de forma independente."),
      ),
      finEl(
        "div",
        { className: "tap-secao-acoes" },
        resumo.apto && finEl(TapSelo, { grande: true }),
        onBaixarModelo && finEl("button", { type: "button", className: "kpi-new-homolog-btn", onClick: onBaixarModelo }, finEl(Download, { size: 14 }), " Baixar modelo"),
      ),
    ),
    finEl("div", { className: "tap-fluxo", role: "group", "aria-label": "Etapas do Termo de Abertura de Projeto" }, passos),
    ),
    intermedio || null,
    etapaAberta &&
      finEl(
        "section",
        { className: "section-block homolog-detail-card tap-secao tap-secao-painel" },
      finEl(
        "div",
        { className: "tap-painel", "data-testid": "tap-painel" },
        finEl(
          "div",
          { className: "tap-painel-topo" },
          finEl("div", null, finEl("strong", null, `Etapa — ${etapaAberta.titulo}`), finEl("span", { className: "tap-origem" }, ` · modelo: ${etapaAberta.origem}`)),
          finEl("span", { className: `tap-painel-estado tap-est-${resAberta.estado}` }, `${resAberta.pctInt}% · ${resAberta.estadoTexto}`),
        ),
        resAberta.faltando.length > 0 &&
          finEl(
            "div",
            { className: "tap-faltando", "data-testid": "tap-faltando" },
            finEl("strong", null, `Faltam ${resAberta.faltando.length} campo(s) obrigatório(s): `),
            resAberta.faltando.slice(0, 8).map((c) => (c.num ? c.num + " " : "") + c.rotulo).join(" · "),
            resAberta.faltando.length > 8 ? ` · … (+${resAberta.faltando.length - 8})` : "",
          ),
        finEl(TapEditor, { etapa: etapaAberta, valores: draft, editavel, onChange: onAlterar }),
        finEl("p", { className: "tap-salvo", "aria-live": "polite" }, editavel ? (salvo ? "Alterações salvas automaticamente." : "Salvando…") : "Seu perfil é de consulta: as respostas são somente para leitura."),
      ),
      ),
  );
}
