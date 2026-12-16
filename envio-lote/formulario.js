/* js/envio-lote/formulario.js — Envio em Lote: formulário e cartões de item. */
/** LoteAnexoInlinePicker: um único botão "Anexar arquivo" com input de
 *  arquivo escondido — usado linha a linha dentro de EnvioLoteDetailView
 *  (cada linha item×base tem o seu, porque cada anexo se associa a UM item
 *  e UMA base específicos). */
function LoteAnexoInlinePicker({ onFile, disabled, label }) {
  const inputRef = useRef(null);
  return React.createElement(
    React.Fragment,
    null,
    React.createElement(
      "button",
      {
        type: "button",
        className: "mini-download-btn",
        disabled: disabled,
        onClick: () => inputRef.current?.click(),
      },
      React.createElement(UploadCloud, { size: 13 }),
      " ",
      label || "Anexar arquivo recebido",
    ),
    React.createElement("input", {
      ref: inputRef,
      type: "file",
      accept: ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png",
      multiple: true,
      hidden: true,
      onChange: (e) => {
        const files = Array.from(e.target.files || []);
        e.target.value = "";
        if (files.length > 0) onFile(files);
      },
    }),
  );
}
/** EnvioLoteFormModal: "+ Nova solicitação" — mesmo molde de campos do
 *  antigo EnvioDocumentacaoLoteModal (cliente, bases, checklist por texto
 *  colado/arquivo, reaproveitando gerarChecklistViaRegras/
 *  extractTextForResumoSolicitacao sem alteração). Ao salvar, cria o
 *  registro já e abre o detalhe — nenhuma prévia de ZIP aqui dentro (isso
 *  agora é o "Processar documentação" na tela de detalhe). A entrada manual
 *  de item avulso (sem checklist) foi removida daqui a pedido da Iasmin em
 *  2026-09-28 ("não tem muito uso pra ele") — continua disponível dentro da
 *  solicitação já criada, em EnvioLoteDetailView ("+ Adicionar
 *  documentação a esta solicitação"). */
function EnvioLoteFormModal({ companies, onClose, onCreate, clientesCadastrados = [] }) {
  // Arquivos enviados pelo cliente para preenchimento/assinatura (opcional;
  // só aparece quando a pessoa pede) — ficam separados dos documentos da
  // Grupoprima e vão para a pasta Arquivos_para_Preenchimento do ZIP.
  const [arquivosCliente, setArquivosCliente] = useState([]);
  const [mostrarArquivosCliente, setMostrarArquivosCliente] = useState(false);
  const [textoCliente, setTextoCliente] = useState("");
  const arquivosClienteInputRef = useRef(null);
  // tipoSolicitacao (2026-10-20): obrigatório — define em qual aba da
  // Homologação o acompanhamento comercial é registrado automaticamente.
  const [tipoSolicitacao, setTipoSolicitacao] = useState("");
  const [clienteOrigemId, setClienteOrigemId] = useState("");
  const [clienteNome, setClienteNome] = useState("");
  const [baseIds, setBaseIds] = useState([]);
  const [modoEntrada, setModoEntrada] = useState("texto");
  const [textoChecklist, setTextoChecklist] = useState("");
  const [arquivoInfo, setArquivoInfo] = useState(null);
  const arquivoRef = useRef(null);
  const fileInputRef = useRef(null);
  const [processando, setProcessando] = useState(false);
  const [erro, setErro] = useState(null);

  function baseLabel(c) {
    return c.tipo === "Matriz" ? "Matriz" : `Filial ${c.id} — ${c.municipio}/${c.uf}`;
  }
  function toggleBase(id) {
    setBaseIds((prev) => (prev.includes(id) ? prev.filter((b) => b !== id) : [...prev, id]));
  }
  async function handleArquivoSelecionado(file) {
    if (!file) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    arquivoRef.current = { bytes, mimeType: file.type, filename: file.name };
    setArquivoInfo({ nome: file.name, tamanho: file.size });
    setErro(null);
  }
  async function handleSubmit(e) {
    e.preventDefault();
    setErro(null);
    if (!tipoSolicitacao) {
      setErro("Selecione o tipo de solicitação: Lote de Documentos, Homologação ou Atualização de Homologação.");
      return;
    }
    const origemSel = tipoSolicitacao === "atualizacao" ? clientesCadastrados.find((c) => c.id === clienteOrigemId) : null;
    if (tipoSolicitacao === "atualizacao" && !origemSel) {
      setErro("Selecione o cliente já cadastrado.");
      return;
    }
    const clienteFinal = origemSel ? origemSel.nome : clienteNome.trim();
    if (!clienteFinal) {
      setErro(tipoSolicitacao === "coleta" ? "Informe o cliente ou a finalidade da solicitação." : "Informe o nome do cliente.");
      return;
    }
    if (baseIds.length === 0) {
      setErro("Selecione ao menos uma filial/base.");
      return;
    }
    let texto = "";
    if (modoEntrada === "texto") {
      texto = textoChecklist;
    } else if (arquivoRef.current) {
      setProcessando(true);
      const { bytes, mimeType, filename } = arquivoRef.current;
      const extraido = await extractTextForResumoSolicitacao(bytes, mimeType, filename);
      setProcessando(false);
      if (!extraido.ok) {
        setErro(motivoParaTexto(extraido.motivo));
        return;
      }
      texto = extraido.text;
    }
    let itensDoChecklist = [];
    if (texto.trim()) {
      const gerado = gerarChecklistViaRegras(texto);
      if (gerado.ok) {
        itensDoChecklist = gerado.itens.map((it) => ({ ...it, origem: "checklist" }));
      } else {
        setErro(motivoParaTexto(gerado.motivo));
        return;
      }
    }
    if (itensDoChecklist.length === 0) {
      setErro("Cole/digite a lista de documentações ou envie um arquivo com o pedido do cliente.");
      return;
    }
    // textoSolicitacaoOriginal/arquivoSolicitacaoOriginalNome (pedido
    // explícito da Iasmin, 2026-09-28: "adicione um botão pra que seja
    // possível também ver qual foi a solicitação do usuário") — guarda o
    // texto BRUTO exatamente como foi digitado/colado, ou o texto já
    // extraído do arquivo enviado (nunca os itens já interpretados pela
    // checklist), pra "Ver solicitação original" em EnvioLoteDetailView
    // mostrar o pedido real do cliente, sem depender da interpretação do
    // portal.
    setProcessando(true);
    await onCreate({
      arquivosClienteFiles: arquivosCliente,
      informacoesCliente: textoCliente.trim(),
      cliente: clienteFinal,
      tipoSolicitacao,
      clienteOrigemId: origemSel ? origemSel.id : null,
      baseIds,
      itens: itensDoChecklist,
      textoSolicitacaoOriginal: texto,
      arquivoSolicitacaoOriginalNome: modoEntrada === "arquivo" ? arquivoInfo?.nome || null : null,
    });
  }
  return React.createElement(
    "div",
    { className: "docs-modal-overlay", onClick: onClose },
    React.createElement(
      "div",
      { className: "docs-modal homolog-form-modal", onClick: (e) => e.stopPropagation() },
      React.createElement(
        "div",
        { className: "docs-modal-head" },
        React.createElement(
          "div",
          null,
          React.createElement(
            "div",
            { className: "docs-modal-title" },
            React.createElement(FolderArchive, { size: 16 }),
            " Solicite as Documentações",
          ),
          React.createElement(
            "div",
            { className: "docs-modal-sub" },
            "Escolha a modalidade, informe o cliente, as bases e os documentos necessários. A solicitação fica salva com histórico completo, mesmo antes de processar.",
          ),
        ),
        React.createElement(
          "button",
          { className: "icon-btn-dark", onClick: onClose, "aria-label": "Fechar" },
          React.createElement(X, { size: 18 }),
        ),
      ),
      React.createElement(
        "form",
        { className: "docs-modal-body", onSubmit: handleSubmit },
        erro &&
          React.createElement(
            "div",
            { className: "login-error" },
            React.createElement(AlertTriangle, { size: 14 }),
            " ",
            erro,
          ),
        React.createElement(
          "div",
          { className: "homolog-field" },
          React.createElement("label", null, "Tipo de solicitação"),
          React.createElement(
            "div",
            { className: "lote-tipo-grid", role: "radiogroup", "aria-label": "Tipo de solicitação" },
            Object.entries(LOTE_TIPOS_SOLICITACAO).map(([k, m]) =>
              React.createElement(
                "button",
                {
                  key: k,
                  type: "button",
                  role: "radio",
                  "aria-checked": tipoSolicitacao === k,
                  className: "lote-tipo-card" + (tipoSolicitacao === k ? " active" : ""),
                  onClick: () => {
                    setTipoSolicitacao(k);
                    setErro(null);
                  },
                },
                React.createElement("strong", null, m.label),
                React.createElement("span", null, m.sub),
              ),
            ),
          ),
          tipoSolicitacao &&
            LOTE_TIPOS_SOLICITACAO[tipoSolicitacao] &&
            React.createElement(
              "p",
              { className: "lote-tipo-nota", role: "status" },
              React.createElement(CheckCircle2, { size: 14 }),
              LOTE_TIPOS_SOLICITACAO[tipoSolicitacao].regra,
            ),
        ),
        tipoSolicitacao === "atualizacao"
          ? React.createElement(
              "div",
              { className: "homolog-field" },
              React.createElement("label", null, "Cliente já cadastrado"),
              clientesCadastrados.length === 0
                ? React.createElement(
                    "p",
                    { className: "homolog-bases-hint homolog-dup-hint" },
                    "Ainda não há clientes com homologação cadastrada. Escolha o tipo \u201cHomologação\u201d para o primeiro registro.",
                  )
                : React.createElement(
                    "select",
                    { value: clienteOrigemId, onChange: (e) => setClienteOrigemId(e.target.value) },
                    React.createElement("option", { value: "" }, "Selecione o cliente..."),
                    clientesCadastrados.map((c) =>
                      React.createElement("option", { key: c.id, value: c.id }, c.nome + " — " + (HOMOLOGACAO_STATUS_META[c.status]?.label || c.status)),
                    ),
                  ),
            )
          : React.createElement(
              "div",
              { className: "homolog-field" },
              React.createElement("label", null, tipoSolicitacao === "coleta" ? "Cliente ou finalidade" : "Nome do cliente"),
              React.createElement(
                "p",
                { className: "homolog-bases-hint" },
                "Usado para nomear a pasta e o ZIP final: ",
                React.createElement("strong", null, "Grupoprima & [Nome do Cliente] - Documentações"),
                ".",
              ),
              React.createElement("input", {
                type: "text",
                value: clienteNome,
                onChange: (e) => setClienteNome(e.target.value),
                placeholder:
                  tipoSolicitacao === "coleta"
                    ? "Cliente ou finalidade (ex.: Cadastro de fornecedor — Nestlé)"
                    : "Razão social ou nome fantasia do cliente",
              }),
              tipoSolicitacao === "homologacao" &&
                clienteNome.trim() &&
                clientesCadastrados.some((c) => normalize(c.nome) === normalize(clienteNome)) &&
                React.createElement(
                  "p",
                  { className: "homolog-bases-hint homolog-dup-hint" },
                  "Este cliente já está cadastrado. Para novas documentações ou atualizações dele, escolha \u201cAtualização de Homologação\u201d.",
                ),
            ),
        React.createElement(
          "div",
          { className: "homolog-field" },
          React.createElement("label", null, "Filiais/Bases"),
          React.createElement(
            "div",
            { className: "homolog-bases-grid" },
            companies.map((c) =>
              React.createElement(
                "label",
                { key: c.id, className: "homolog-base-chip" + (baseIds.includes(c.id) ? " active" : "") },
                React.createElement("input", {
                  type: "checkbox",
                  checked: baseIds.includes(c.id),
                  onChange: () => toggleBase(c.id),
                }),
                baseLabel(c),
              ),
            ),
          ),
        ),
        React.createElement(
          "div",
          { className: "homolog-field" },
          React.createElement("label", null, "Documentações necessárias"),
          React.createElement(
            "p",
            { className: "homolog-bases-hint" },
            'Digite ou cole a lista (uma documentação por linha) ou envie um arquivo com o pedido do cliente.',
          ),
          React.createElement(
            "div",
            { className: "homolog-radio-group" },
            React.createElement(
              "label",
              { className: "homolog-radio" + (modoEntrada === "texto" ? " active" : "") },
              React.createElement("input", {
                type: "radio",
                name: "modoEntradaLoteTab",
                checked: modoEntrada === "texto",
                onChange: () => setModoEntrada("texto"),
              }),
              " Digitar/colar lista",
            ),
            React.createElement(
              "label",
              { className: "homolog-radio" + (modoEntrada === "arquivo" ? " active" : "") },
              React.createElement("input", {
                type: "radio",
                name: "modoEntradaLoteTab",
                checked: modoEntrada === "arquivo",
                onChange: () => setModoEntrada("arquivo"),
              }),
              " Enviar arquivo",
            ),
          ),
          modoEntrada === "texto"
            ? React.createElement("textarea", {
                rows: 5,
                value: textoChecklist,
                onChange: (e) => setTextoChecklist(e.target.value),
                placeholder: "CNPJ\nContrato Social\nCertidão Federal\nLicença Ambiental\nAlvará\nSeguro",
              })
            : React.createElement(
                React.Fragment,
                null,
                React.createElement(
                  "div",
                  {
                    className: "homolog-dropzone",
                    onDragOver: (e) => e.preventDefault(),
                    onDrop: (e) => {
                      e.preventDefault();
                      handleArquivoSelecionado(e.dataTransfer.files?.[0]);
                    },
                    onClick: () => fileInputRef.current?.click(),
                    role: "button",
                    tabIndex: 0,
                  },
                  React.createElement(UploadCloud, { size: 20 }),
                  React.createElement("span", null, "Arraste o arquivo aqui ou clique para selecionar"),
                  React.createElement("input", {
                    ref: fileInputRef,
                    type: "file",
                    accept: ".pdf,.doc,.docx,.xls,.xlsx,.txt,.csv,image/*,application/pdf",
                    hidden: true,
                    onChange: (e) => {
                      handleArquivoSelecionado(e.target.files?.[0]);
                      e.target.value = "";
                    },
                  }),
                ),
                arquivoInfo &&
                  React.createElement(
                    "div",
                    { className: "homolog-anexo-item" },
                    React.createElement(FileText, { size: 14 }),
                    React.createElement("span", { className: "homolog-anexo-nome" }, arquivoInfo.nome),
                    React.createElement("span", { className: "homolog-anexo-tamanho" }, formatBytes(arquivoInfo.tamanho)),
                  ),
              ),
        ),
        React.createElement(
          "div",
          { className: "homolog-field" },
          !mostrarArquivosCliente && arquivosCliente.length === 0 && !textoCliente.trim()
            ? React.createElement(
                "button",
                { type: "button", className: "lote-add-cliente-btn", onClick: () => setMostrarArquivosCliente(true) },
                React.createElement(Plus, { size: 13 }),
                " O cliente enviou formulários, arquivos ou informações para preencher ou assinar?",
              )
            : React.createElement(
                React.Fragment,
                null,
                React.createElement("label", null, "Arquivos do cliente para preenchimento"),
                React.createElement(
                  "p",
                  { className: "homolog-bases-hint" },
                  "Formulários, RFIs, planilhas ou documentos para preencher/assinar. Vão no ZIP na pasta ",
                  React.createElement("strong", null, ZIP_PASTA_CLIENTE),
                  ", separados dos documentos da Grupoprima e sem alterar o original.",
                ),
                React.createElement(
                  "div",
                  {
                    className: "homolog-dropzone",
                    onDragOver: (e) => e.preventDefault(),
                    onDrop: (e) => {
                      e.preventDefault();
                      const fs = Array.from(e.dataTransfer.files || []);
                      if (fs.length) setArquivosCliente((prev) => [...prev, ...fs]);
                    },
                    onClick: () => arquivosClienteInputRef.current?.click(),
                    role: "button",
                    tabIndex: 0,
                  },
                  React.createElement(UploadCloud, { size: 20 }),
                  React.createElement("span", null, "Arraste os arquivos aqui ou clique para selecionar"),
                  React.createElement("input", {
                    ref: arquivosClienteInputRef,
                    type: "file",
                    multiple: true,
                    id: "lote-arquivos-cliente-input",
                    hidden: true,
                    onChange: (e) => {
                      const fs = Array.from(e.target.files || []);
                      e.target.value = "";
                      if (fs.length) setArquivosCliente((prev) => [...prev, ...fs]);
                    },
                  }),
                ),
                arquivosCliente.map((f, i) =>
                  React.createElement(
                    "div",
                    { key: f.name + i, className: "homolog-anexo-item" },
                    React.createElement(FileText, { size: 14 }),
                    React.createElement("span", { className: "homolog-anexo-nome" }, f.name),
                    React.createElement("span", { className: "homolog-anexo-tamanho" }, formatBytes(f.size)),
                    React.createElement(
                      "button",
                      {
                        type: "button",
                        className: "icon-btn-dark",
                        "aria-label": "Remover " + f.name,
                        onClick: () => setArquivosCliente((prev) => prev.filter((_, j) => j !== i)),
                      },
                      React.createElement(X, { size: 13 }),
                    ),
                  ),
                ),
                React.createElement(
                  "label",
                  { htmlFor: "lote-texto-cliente", style: { marginTop: 10 } },
                  "Ou escreva aqui as informações do cliente",
                ),
                React.createElement(
                  "p",
                  { className: "homolog-bases-hint" },
                  "O texto não vai no ZIP: aparece no campo “Texto de resposta” da Homologação e segue por e-mail ao consultor quando a homologação for concluída.",
                ),
                React.createElement("textarea", {
                  id: "lote-texto-cliente",
                  "data-testid": "lote-texto-cliente",
                  rows: 5,
                  maxLength: TEXTO_CLIENTE_MAX_CHARS,
                  value: textoCliente,
                  onChange: (e) => setTextoCliente(e.target.value),
                  placeholder: "Ex.: Dados do responsável pelo cadastro: nome completo, telefone, e-mail...",
                }),
              ),
        ),
        React.createElement(
          "div",
          { className: "homolog-form-actions" },
          React.createElement(
            "button",
            { type: "button", className: "filters-clear-btn", onClick: onClose, style: { flex: "none" } },
            "Cancelar",
          ),
          React.createElement(
            "button",
            { type: "submit", className: "doc-download-btn", disabled: processando },
            processando ? (arquivosCliente.length ? "Enviando arquivos..." : "Processando...") : "Criar solicitação",
          ),
        ),
      ),
    ),
  );
}
/** LoteItemBaseRow: uma linha item×base dentro de EnvioLoteDetailView.
 *  Recalcula o casamento AO VIVO contra company.documentos (nunca guarda um
 *  resultado "congelado") pra decidir se mostra "Usar documento
 *  encontrado"/"Ver" ou "Anexar arquivo recebido". O status mostrado
 *  (LoteItemStatusBadge) é sempre o persistido em statusPorBase — a busca
 *  ao vivo só informa os botões disponíveis, nunca substitui o status
 *  gravado. */
function LoteItemBaseRow({ item, baseId, company, statusAtual, anexos, onUsarEncontrado, onAnexar, onRemoverAnexo, onAlterarStatus, onVer, onBaixar, enviandoAnexo }) {
  const match = company ? matchChecklistItemToCompany(loteItemParaMatch(item), company) : { status: "sem_base", candidatos: [] };
  const podeUsarEncontrado =
    (match.status === "encontrado" || match.status === "grupo" || match.status === "ambiguo") &&
    statusAtual !== "recebido" &&
    statusAtual !== "conferido" &&
    statusAtual !== "nao_aplicavel";
  return React.createElement(
    "div",
    { className: "lote-item-base-row" },
    React.createElement("span", { className: "lote-item-base-nome" }, company ? companyLabelFor(company) : baseId),
    React.createElement(LoteItemStatusSelect, { status: statusAtual, onChange: onAlterarStatus }),
    React.createElement(
      "div",
      { className: "lote-item-base-actions" },
      podeUsarEncontrado &&
        React.createElement(
          "button",
          { type: "button", className: "mini-download-btn", onClick: onUsarEncontrado },
          React.createElement(CheckCircle2, { size: 13 }),
          " Usar encontrado",
        ),
      podeUsarEncontrado &&
        match.status === "encontrado" &&
        React.createElement(
          React.Fragment,
          null,
          React.createElement(
            "button",
            { type: "button", className: "mini-download-btn", onClick: () => onVer(match.doc), "aria-label": "Ver documento encontrado" },
            React.createElement(Eye, { size: 13 }),
          ),
          React.createElement(
            "button",
            { type: "button", className: "mini-download-btn", onClick: () => onBaixar(match.doc), "aria-label": "Baixar documento encontrado" },
            React.createElement(Download, { size: 13 }),
          ),
        ),
      !podeUsarEncontrado &&
        statusAtual !== "recebido" &&
        statusAtual !== "conferido" &&
        statusAtual !== "nao_aplicavel" &&
        (anexos || []).length === 0 &&
        React.createElement(LoteAnexoInlinePicker, { onFile: onAnexar, disabled: enviandoAnexo, label: enviandoAnexo ? "Enviando..." : "Anexar arquivo(s)" }),
      (anexos || []).map((anexo) => {
        const docAnexo = { id: anexo.id, tipo: anexo.tipo, titulo: anexo.nome, categoria: null, arquivo: { driveFileId: anexo.driveFileId, assetId: anexo.assetId, mimeType: anexo.tipo, nomeOriginal: anexo.nome } };
        return React.createElement(
          "div",
          { key: anexo.id, className: "lote-anexo-linha", "data-testid": "lote-anexo-linha" },
          React.createElement("span", { className: "homolog-anexo-nome" }, anexo.nome),
          React.createElement(
            "button",
            { type: "button", className: "mini-download-btn", onClick: () => onVer(docAnexo), "aria-label": "Ver anexo" },
            React.createElement(Eye, { size: 13 }),
          ),
          React.createElement(
            "button",
            { type: "button", className: "mini-download-btn", onClick: () => onBaixar(docAnexo), "aria-label": "Baixar anexo" },
            React.createElement(Download, { size: 13 }),
          ),
          React.createElement(
            "button",
            { type: "button", className: "icon-btn-dark", onClick: () => onRemoverAnexo(anexo), "aria-label": `Remover ${anexo.nome}` },
            React.createElement(X, { size: 13 }),
          ),
        );
      }),
      (anexos || []).length > 0 &&
        statusAtual !== "nao_aplicavel" &&
        React.createElement(LoteAnexoInlinePicker, { onFile: onAnexar, disabled: enviandoAnexo, label: enviandoAnexo ? "Enviando..." : "Anexar mais" }),
    ),
  );
}
/** LoteItemCard: um item de "documentações solicitadas" (título + suas
 *  bases). Recolhido por padrão quando TODAS as bases já estão resolvidas
 *  (recebido/conferido/não aplicável) — só os itens que ainda precisam de
 *  atenção abrem expandidos de cara. Pedido direto da Iasmin (2026-09-23,
 *  com print): a lista ficava grande e repetitiva quando praticamente tudo
 *  já tinha sido recebido — não faz sentido mostrar 7 linhas de "Recebido"
 *  por extenso quando um resumo de uma linha já diz tudo. */
function LoteItemCard({ it, companiesPorId, anexosRecebidos, enviandoAnexoChave, onUsarEncontrado, onAnexar, onRemoverAnexo, onAlterarStatus, onVer, onBaixar, onEditar }) {
  const baseIds = Object.keys(it.statusPorBase || {});
  const resolvido = (st) => st === "recebido" || st === "conferido" || st === "nao_aplicavel";
  const statuses = baseIds.map((b) => it.statusPorBase[b]);
  const todasResolvidas = statuses.length > 0 && statuses.every(resolvido);
  const [expanded, setExpanded] = useState(!todasResolvidas);
  const recebidas = statuses.filter(resolvido).length;
  const resumo =
    baseIds.length <= 1
      ? (LOTE_ITEM_STATUS_META[statuses[0]] || {}).label || ""
      : `${recebidas}/${baseIds.length} resolvidas`;
  return React.createElement(
    "div",
    { className: "lote-item-row" },
    React.createElement(
      "div",
      { className: "lote-item-headline" },
      React.createElement(
        "button",
        { type: "button", className: "lote-item-row-head", onClick: () => setExpanded((v) => !v) },
        React.createElement(expanded ? ChevronDown : ChevronRight, { size: 14, className: "lote-item-chevron" }),
        React.createElement("span", { className: "lote-item-titulo" }, it.nome),
        React.createElement("span", { className: "lote-item-origem" }, it.origem === "manual" ? "manual" : "checklist"),
        Array.isArray(it.docsEscolhidos) && it.docsEscolhidos.length > 0 && React.createElement("span", { className: "lote-item-origem lote-item-selmanual", title: "Documentos escolhidos manualmente" }, "seleção manual"),
        React.createElement("span", { className: "lote-item-resumo" }, resumo),
      ),
      onEditar &&
        React.createElement(
          "button",
          { type: "button", className: "mini-download-btn lote-item-edit-btn", onClick: () => onEditar(it.id), "aria-label": `Editar ${it.nome}`, "data-testid": "lote-item-editar" },
          React.createElement(Pencil, { size: 12 }),
          " Editar",
        ),
    ),
    expanded &&
      React.createElement(
        "div",
        { className: "lote-item-bases" },
        baseIds.map((baseId) => {
          const anexos = (anexosRecebidos || []).filter((a) => a.itemAssociadoId === it.id && a.baseId === baseId);
          return React.createElement(LoteItemBaseRow, {
            key: baseId,
            item: it,
            baseId,
            company: companiesPorId.get(baseId),
            statusAtual: it.statusPorBase[baseId],
            anexos,
            enviandoAnexo: enviandoAnexoChave === `${it.id}:${baseId}`,
            onUsarEncontrado: () => onUsarEncontrado(it.id, baseId),
            onAnexar: (file) => onAnexar(it.id, baseId, file),
            onRemoverAnexo: (a) => a && onRemoverAnexo(a),
            onAlterarStatus: (novoStatus) => onAlterarStatus(it.id, baseId, novoStatus),
            onVer,
            onBaixar,
          });
        }),
      ),
  );
}
/** LoteItemEditModal: edita UMA documentação solicitada de um envio em lote —
 *  (1) descrição do pedido e (2) quais dos documentos encontrados entram (ex.:
 *  só uma alteração contratual). Pedido da Iasmin, 2026-10-27. Os candidatos são
 *  recalculados AO VIVO com a mesma função do processamento
 *  (matchChecklistItemToCompany). Salvar grava `nome`/`tipoSugerido`/`docsEscolhidos`
 *  no item; "Salvar e reprocessar" abre em seguida a pré-visualização do ZIP. */
/** apolicesNaoIncluidas: para pedidos de apólice/seguro, lista as apólices da base que NÃO entraram
 *  na seleção, com o motivo — para a pessoa ver por que uma apólice conhecida ficou de fora. */
function apolicesNaoIncluidas(company, idsIncluidos) {
  const docs = (company && company.documentos) || [];
  const ehApolice = (d) => {
    const t = normalize(`${d.tipo || ""} ${d.titulo || ""} ${(d.arquivo && (d.arquivo.nome || d.arquivo.nomeOriginal)) || ""}`);
    return /apolice/.test(t) && d.tipo !== "Endosso";
  };
  return docs
    .filter((d) => ehApolice(d) && !idsIncluidos.has(d.id))
    .map((d) => {
      let motivo = "não reconhecida como apólice geral (tipo \"" + (d.tipo || "vazio") + "\")";
      if ((d.subcategoria || "geral") === "clientes_especificos") motivo = "apólice de cliente específico";
      else if (d.flag === "versao_anterior") motivo = "versão anterior";
      else if (apoliceGeralLabelDoDoc(d)) motivo = "há outra apólice vigente do mesmo tipo";
      else if (d.categoria !== "seguros") motivo = "cadastrada na categoria \"" + (d.categoria || "sem categoria") + "\", não em Seguros";
      return { doc: d, motivo };
    });
}
/** basesCitadasNoPedido: as bases que o PRÓPRIO texto do pedido cita ("CNPJ da matriz, SP, PE, MG, PR e BA",
 *  "alvará de MG", "filial 0005"...). Usa o mesmo reconhecimento do assistente (`findCompaniesInQuery`: matriz,
 *  id, município, nome do estado e sigla da UF). Lista vazia = o texto não cita nenhuma base. */
function basesCitadasNoPedido(nome, companies) {
  const lista = companies || [];
  if (!String(nome || "").trim() || lista.length === 0) return [];
  try {
    return findCompaniesInQuery(nome, lista);
  } catch (e) {
    return [];
  }
}
/** escopoDeBasesDoPedido: a QUAIS bases uma documentação vale, a partir do texto do pedido.
 *  Ordem: (1) "matriz e filiais"/"todas as bases" -> todas as bases cadastradas; (2) o texto cita bases
 *  (matriz, UF, filial) -> SÓ elas (2026-12-16: "CNPJ da matriz, SP, PE, MG, PR e BA" ficava só na Matriz);
 *  (3) sem menção -> as bases selecionadas no início da solicitação (`baseIds`). */
function escopoDeBasesDoPedido(nome, baseIds, companies) {
  if (textoPedeTodasAsBases(nome)) return (companies || []).map((c) => c.id);
  const citadas = basesCitadasNoPedido(nome, companies);
  if (citadas.length > 0) return citadas.map((c) => c.id);
  return [...(baseIds || [])];
}
/** statusPorBaseParaEscopo: ajusta as bases de um item ao novo escopo. Acrescenta as que faltam ("solicitado"),
 *  mantém as que já existem dentro do escopo e remove as de fora que ainda não tiveram andamento (solicitado /
 *  não aplicável, sem arquivo anexado). Base de fora com andamento (recebido/conferido ou com anexo) é mantida. */
function statusPorBaseParaEscopo(statusAtual, escopoIds, anexosDoItem) {
  const dentro = new Set(escopoIds);
  const out = {};
  Object.keys(statusAtual || {}).forEach((b) => {
    const st = statusAtual[b];
    const temAnexo = (anexosDoItem || []).some((a) => a.baseId === b);
    if (dentro.has(b) || !(st === "solicitado" || st === "nao_aplicavel") || temAnexo) out[b] = st;
  });
  escopoIds.forEach((b) => {
    if (!(b in out)) out[b] = "solicitado";
  });
  return out;
}
