/* Viagens e Despesas — envio MANUAL de e-mail ao Financeiro (adiantamento / acerto).
   Mesmo processo dos reembolsos: o gestor abre a prévia, informa e-mails extras em cópia (opcional) e confirma. */
const VG_EF_ER_EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
const VG_EF_ROTULO = {
  adiantamento: { titulo: "Adiantamento aprovado", texto: "Envie ao Financeiro o e-mail com a aprovação da viagem para a liberação do adiantamento.", prova: "O e-mail leva a prova da aprovação da viagem: seus dados, data e hora, o código de verificação e o comprovante em PDF anexo." },
  acerto: { titulo: "Acerto financeiro", texto: "A prestação de contas foi aprovada e há acerto (devolução ou reembolso). Envie ao Financeiro o e-mail com a aprovação e os comprovantes.", prova: "O e-mail leva a prova da aprovação da prestação de contas: seus dados, data e hora, o código de verificação, o comprovante em PDF e os comprovantes da viagem." },
};

function VgEnvioFinModal({ viagemId, tipo, onConfirmar, onClose }) {
  const [previa, setPrevia] = useState(null);
  const [erro, setErro] = useState(null);
  const [cc, setCc] = useState([]);
  const [novo, setNovo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const base = `/envio-financeiro/${encodeURIComponent(viagemId)}/${tipo}`;
  useEffect(() => {
    vgApi("GET", base + "/previa").then(setPrevia).catch((e) => setErro(e.message || "Não foi possível montar a prévia."));
  }, [viagemId, tipo]);
  const jaTem = (e) => cc.includes(e) || (previa && (previa.ccPadrao || []).includes(e)) || (previa && previa.para && previa.para.email === e);
  const lerNovos = () => {
    const partes = novo.split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
    const invalido = partes.find((x) => !VG_EF_ER_EMAIL.test(x));
    if (invalido) return { erro: "E-mail inválido: " + invalido };
    return { lista: partes.filter((x, i) => !jaTem(x) && partes.indexOf(x) === i) };
  };
  function adicionar() {
    if (!novo.trim()) return;
    const r = lerNovos();
    if (r.erro) return setErro(r.erro);
    setCc((l) => [...l, ...r.lista]); setNovo(""); setErro(null);
  }
  async function enviar() {
    if (ocupado || !previa) return;
    let lista = cc;
    if (novo.trim()) { const r = lerNovos(); if (r.erro) return setErro(r.erro); lista = [...cc, ...r.lista]; }
    setErro(null); setOcupado(true);
    try { await onConfirmar({ confirmar: true, cc: lista }); }
    catch (e) { setErro(e.message || "Não foi possível enviar."); setOcupado(false); }
  }
  const para = previa && previa.para;
  return vgEl(FinModal, { titulo: "Enviar e-mail ao Financeiro", subtitulo: "Confira a prévia antes de enviar. Um único e-mail será enviado.", onClose },
    vgEl("div", { "data-testid": "vg-ef-modal" },
      vgEl(FinErro, { erro }),
      !previa && !erro && vgEl("p", { className: "vg-muted" }, "Montando prévia..."),
      previa && vgEl(React.Fragment, null,
        vgEl("dl", { className: "vg-dl" },
          vgEl("dt", null, "Para"), vgEl("dd", { "data-testid": "vg-ef-para" }, para.nome ? `${para.nome} <${para.email}>` : para.email),
          vgEl("dt", null, "Em cópia"), vgEl("dd", { "data-testid": "vg-ef-cc-lista" }, ((previa.ccPadrao || []).concat(cc)).join(", ") || "—"),
          vgEl("dt", null, "Assunto"), vgEl("dd", null, previa.assunto),
          vgEl("dt", null, "Anexos"), vgEl("dd", null, previa.anexos.join(", "), (previa.anexosPorLink || []).length > 0 && vgEl("div", { className: "vg-sub" }, "Acima do limite de e-mail (indicados por link no portal): " + previa.anexosPorLink.join(", ")))),
        vgEl("iframe", { title: "Prévia do e-mail ao Financeiro", sandbox: "", srcDoc: previa.html, className: "vg-rb-previa", "data-testid": "vg-ef-previa" }),
        vgEl("p", { className: "vg-muted" }, VG_EF_ROTULO[tipo].prova),
        vgEl(FinCampo, { rotulo: "Há mais algum e-mail a ser adicionado em cópia?", dica: " (opcional)" },
          vgEl("div", { className: "vg-anexos" }, cc.map((e) => vgEl("div", { key: e, className: "vg-anexo" }, vgEl("span", { className: "vg-anexo-nome" }, e),
            vgEl("button", { type: "button", className: "vg-anexo-x", "aria-label": "Remover " + e, onClick: () => setCc(cc.filter((x) => x !== e)) }, vgEl(X, { size: 12 }))))),
          vgEl("div", { className: "vg-rb-add-email" },
            vgEl("input", { type: "text", value: novo, onChange: (e) => setNovo(e.target.value), onKeyDown: (e) => { if (e.key === "Enter") { e.preventDefault(); adicionar(); } }, placeholder: "outro@empresa.com.br (separe vários por vírgula)", "data-testid": "vg-ef-cc-input" }),
            vgEl("button", { type: "button", className: "mini-download-btn", onClick: adicionar, "data-testid": "vg-ef-cc-add" }, vgEl(Plus, { size: 13 }), " Adicionar"))),
        vgEl("p", { className: "vg-muted" }, "Os e-mails adicionados vão em cópia (CC) no mesmo e-mail enviado ao Financeiro."),
        vgEl("div", { className: "vg-wizard-acoes vg-rb-fin-acoes" },
          vgEl("button", { type: "button", className: "vg-btn vg-btn-neutro", onClick: onClose, disabled: ocupado }, "Cancelar"),
          vgEl("button", { type: "button", className: "vg-btn vg-btn-ok", onClick: enviar, disabled: ocupado, "data-testid": "vg-ef-enviar" }, ocupado ? "Enviando..." : "Enviar e-mail ao Financeiro")))));
}

/** Painel no detalhe da viagem: mostra o que já foi enviado e o botão para o gestor (quando há algo a enviar). */
function VgEnvioFinanceiroPainel({ viagem, onNotify, onMudou }) {
  const [st, setSt] = useState(null);
  const [modal, setModal] = useState(null);
  const carregar = React.useCallback(() => vgApi("GET", `/envio-financeiro/${encodeURIComponent(viagem.id)}/status`).then(setSt).catch(() => setSt(null)), [viagem.id, viagem.status]);
  useEffect(() => { carregar(); }, [carregar]);
  if (!st || !st.momentos) return null;
  const itens = ["adiantamento", "acerto"].filter((t) => st.momentos[t] && st.momentos[t].disponivel);
  if (!itens.length) return null;
  async function confirmar(tipo, corpo) {
    await vgApi("POST", `/envio-financeiro/${encodeURIComponent(viagem.id)}/${tipo}/enviar`, { corpo });
    setModal(null);
    onNotify?.("E-mail enviado ao Financeiro.", "info");
    await carregar();
    onMudou?.();
  }
  return vgEl("div", { className: "vg-ef-painel", "data-testid": "vg-ef-painel" },
    itens.map((tipo) => {
      const m = st.momentos[tipo];
      return vgEl("div", { key: tipo, className: "vg-ef-linha" },
        vgEl("div", { className: "vg-ef-info" },
          vgEl("strong", null, "E-mail ao Financeiro · " + VG_EF_ROTULO[tipo].titulo),
          m.enviado
            ? vgEl("div", { className: "vg-sub", "data-testid": "vg-ef-enviado" }, `Enviado${m.enviadoEm ? " em " + vgDataHoraBR(m.enviadoEm) : ""}${m.enviadoPorNome ? " por " + m.enviadoPorNome : ""}. Para: ${(m.para || []).join(", ")}${(m.cc || []).length ? " · Em cópia: " + m.cc.join(", ") : ""}`)
            : m.podeEnviar
              ? vgEl("div", { className: "vg-sub" }, VG_EF_ROTULO[tipo].texto)
              : vgEl("div", { className: "vg-sub" }, "Aguardando o gestor responsável enviar o e-mail ao Financeiro."),
          m.falha && !m.enviado && vgEl("div", { className: "vg-sub", style: { color: "#b42318" } }, "A última tentativa falhou: " + (m.ultimoErro || "tente novamente."))),
        m.podeEnviar && vgEl("button", { type: "button", className: "vg-btn vg-btn-ok", onClick: () => setModal(tipo), "data-testid": "vg-ef-abrir-" + tipo }, vgEl(Mail, { size: 13 }), " Enviar e-mail ao Financeiro"));
    }),
    modal && vgEl(VgEnvioFinModal, { viagemId: viagem.id, tipo: modal, onClose: () => setModal(null), onConfirmar: (x) => confirmar(modal, x) }));
}
