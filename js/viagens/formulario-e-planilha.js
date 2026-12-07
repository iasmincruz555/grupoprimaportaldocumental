/* js/viagens/formulario-e-planilha.js — Viagens e Despesas: formulário e planilha. */
/* ---------- formulário da solicitação (funções puras, testadas) ---------- */
function vgFormVazio() {
  return {
    motivo: "", cliente: "", destinoCidade: "", destinoUF: "", dataSaida: "", dataRetorno: "", roteiro: "", observacoes: "",
    orcamento: [{ id: vgIdLocal("o"), categoria: "", descricao: "", valor: "", observacao: "" }],
    adiantamento: "", saldoAnterior: "",
  };
}
function vgFormDaViagem(v) {
  if (!v) return vgFormVazio();
  const f = {
    motivo: v.motivo || "", cliente: v.cliente || "", destinoCidade: v.destinoCidade || "", destinoUF: v.destinoUF || "",
    dataSaida: v.dataSaida || "", dataRetorno: v.dataRetorno || "", roteiro: v.roteiro || "", observacoes: v.observacoes || "",
    orcamento: (v.orcamento || []).map((o) => ({ id: o.id, categoria: o.categoria, descricao: o.descricao || "", valor: vgMoneyInput(o.valorEstimado), observacao: o.observacao || "" })),
    adiantamento: vgMoneyInput(v.adiantamentoSolicitado), saldoAnterior: vgMoneyInput(v.saldoAnterior),
  };
  if (!f.orcamento.length) f.orcamento = vgFormVazio().orcamento;
  return f;
}
function vgTotalOrcamento(form) {
  return (form.orcamento || []).reduce((s, o) => s + (vgParseMoney(o.valor) || 0), 0);
}
/** Converte o formulário (textos) no payload que o servidor espera (centavos). */
function vgFormParaPayload(form) {
  const orc = [];
  for (let i = 0; i < form.orcamento.length; i++) {
    const o = form.orcamento[i];
    const vazia = !o.categoria && !o.descricao && !o.valor && !o.observacao;
    if (vazia) continue;
    const valor = vgParseMoney(o.valor);
    if (valor === null) return { ok: false, erro: `Orçamento, item ${i + 1}: valor inválido.` };
    orc.push({ id: o.id, categoria: o.categoria, descricao: o.descricao, valorEstimado: valor, observacao: o.observacao });
  }
  const adi = vgParseMoney(form.adiantamento);
  if (adi === null) return { ok: false, erro: "Valor de adiantamento inválido." };
  const sal = vgParseMoney(form.saldoAnterior);
  if (sal === null) return { ok: false, erro: "Saldo anterior inválido." };
  return {
    ok: true,
    dados: {
      motivo: form.motivo, cliente: form.cliente, destinoCidade: form.destinoCidade, destinoUF: form.destinoUF,
      dataSaida: form.dataSaida, dataRetorno: form.dataRetorno, roteiro: form.roteiro, observacoes: form.observacoes,
      orcamento: orc, adiantamentoSolicitado: adi, saldoAnterior: sal,
    },
  };
}
/** Validação amigável por etapa (o servidor valida tudo de novo). */
function vgValidarPasso(passo, form) {
  if (passo >= 1) {
    if (String(form.motivo).trim().length < 3) return "Informe o motivo da viagem.";
    if (!String(form.cliente).trim()) return "Informe o cliente ou projeto.";
    if (!String(form.destinoCidade).trim()) return "Informe a cidade de destino.";
    if (!form.destinoUF) return "Escolha a UF de destino.";
    if (!form.dataSaida) return "Informe a data de saída.";
    if (!form.dataRetorno) return "Informe a data de retorno.";
    if (form.dataRetorno < form.dataSaida) return "A data de retorno não pode ser anterior à saída.";
  }
  if (passo >= 2) {
    const itens = form.orcamento.filter((o) => o.categoria || o.descricao || o.valor);
    if (!itens.length) return "Inclua ao menos um item no orçamento.";
    for (let i = 0; i < itens.length; i++) {
      if (!itens[i].categoria) return `Orçamento, item ${i + 1}: escolha a categoria.`;
      const v = vgParseMoney(itens[i].valor);
      if (v === null) return `Orçamento, item ${i + 1}: valor inválido.`;
      if (v <= 0) return `Orçamento, item ${i + 1}: informe o valor estimado.`;
    }
  }
  if (passo >= 3) {
    const adi = vgParseMoney(form.adiantamento);
    if (adi === null) return "Valor de adiantamento inválido.";
    if (vgParseMoney(form.saldoAnterior) === null) return "Saldo anterior inválido.";
    if (adi > vgTotalOrcamento(form)) return "O adiantamento não pode ser maior que o total estimado.";
  }
  return null;
}

/* ---------- planilha oficial: leitura (Importar) e montagem (Exportar) — funções puras, testadas ---------- */
const VG_ABA_SOLIC = "Solicitação de Adiantamento";
const VG_ABA_PREST = "Prestação de Contas";
function vgNorm(t) {
  return String(t === undefined || t === null ? "" : t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}
function vgCelTxt(v) {
  if (v === undefined || v === null) return "";
  if (typeof v === "number") return String(v);
  return String(v).replace(/\s+/g, " ").trim();
}
/** Serial do Excel (dias desde 30/12/1899) → "AAAA-MM-DD". */
function vgSerialParaIso(n) {
  const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86400000);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}
/** Data digitada ou formatada pelo Excel → "AAAA-MM-DD"; null se vazia; undefined se inválida. */
function vgDataDaCelula(v) {
  if (v === undefined || v === null || v === "") return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? undefined : v.toISOString().slice(0, 10);
  if (typeof v === "number") return v >= 36526 && v <= 73415 ? vgSerialParaIso(v) : undefined; // 2000..2100
  const t = String(v).trim();
  let m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(t);
  let y, mo, d;
  if (m) { d = +m[1]; mo = +m[2]; y = +m[3]; }
  else if ((m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else return undefined;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return undefined;
  return dt.toISOString().slice(0, 10);
}
/** Célula de valor → centavos; null se vazia; undefined se inválida/negativa. */
function vgDinheiroDaCelula(v) {
  if (v === undefined || v === null || (typeof v === "string" && v.trim() === "")) return null;
  if (typeof v === "number") {
    if (!Number.isFinite(v) || v < 0) return undefined;
    const c = Math.round(v * 100);
    return c <= 100000000000 ? c : undefined;
  }
  const c = vgParseMoney(v);
  return c === null ? undefined : c;
}
function vgCategoriaDe(texto, lista) {
  const n = vgNorm(texto);
  if (!n) return "";
  const achou = (lista || []).find((c) => vgNorm(c) === n);
  return achou || null; // null = preenchida, mas não reconhecida
}
/** Planilha (bytes) → linhas da aba pedida. Procura pelo nome (sem acento/maiúscula); senão pela posição. */
function vgAbaDaPlanilha(bytes, nomeAba, posicao) {
  if (!window.XLSX) throw new Error("A leitura de planilhas não está disponível agora. Recarregue a página e tente de novo.");
  let wb;
  try { wb = window.XLSX.read(bytes, { type: "array" }); } catch (e) { throw new Error("Não foi possível ler este arquivo. Use a planilha oficial em formato .xlsx."); }
  const nomes = wb.SheetNames || [];
  const alvo = nomes.find((n) => vgNorm(n) === vgNorm(nomeAba)) || nomes.filter((n) => vgNorm(n) !== "listas")[posicao];
  if (!alvo) throw new Error(`Não encontrei a aba “${nomeAba}” neste arquivo. Use a planilha oficial.`);
  const ws = wb.Sheets[alvo];
  if (!ws || !ws["!ref"]) return [];
  // sempre a partir de A1 (o Excel pode gravar a área usada começando em B2, e o índice das colunas mudaria)
  const area = window.XLSX.utils.decode_range(ws["!ref"]);
  area.s.r = 0; area.s.c = 0;
  return window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true, range: area });
}
/** Aba “Solicitação de Adiantamento” → campos do formulário. Procura pelos RÓTULOS da coluna B. */
function vgLerSolicitacao(linhas, me) {
  const avisos = [];
  const rotulos = {};
  linhas.forEach((l, i) => {
    const r = vgNorm(l && l[1]);
    if (r && rotulos[r] === undefined) rotulos[r] = i;
  });
  const valorDe = (rot, col = 3) => { const i = rotulos[rot]; return i === undefined ? undefined : linhas[i][col]; };
  const achou = (rot) => rotulos[rot] !== undefined;
  if (!achou("motivo da viagem") && !achou("data de saida")) throw new Error("Esta não parece ser a planilha oficial de Viagens e Despesas (aba “Solicitação de Adiantamento”).");
  const f = vgFormVazio();
  f.motivo = vgCelTxt(valorDe("motivo da viagem")).slice(0, 500);
  f.cliente = vgCelTxt(valorDe("cliente / projeto")).slice(0, 200);
  f.destinoCidade = vgCelTxt(valorDe("cidade de destino")).slice(0, 120);
  const uf = vgCelTxt(valorDe("uf")).toUpperCase();
  if (uf && (me.ufs || []).includes(uf)) f.destinoUF = uf;
  else if (uf) avisos.push(`UF “${uf}” não reconhecida — escolha na lista.`);
  const sai = vgDataDaCelula(valorDe("data de saida"));
  if (sai === undefined) avisos.push("Data de saída inválida — informe novamente.");
  else if (sai) f.dataSaida = sai;
  const ret = vgDataDaCelula(valorDe("data de retorno"));
  if (ret === undefined) avisos.push("Data de retorno inválida — informe novamente.");
  else if (ret) f.dataRetorno = ret;
  f.roteiro = vgCelTxt(valorDe("roteiro (opcional)")).slice(0, 3000);
  f.observacoes = vgCelTxt(valorDe("observacoes (opcional)")).slice(0, 3000);
  // orçamento: tabela com cabeçalho Item | Categoria | Descrição | Valor estimado | Observação
  const cab = linhas.findIndex((l) => l && vgNorm(l[1]) === "item" && vgNorm(l[2]) === "categoria" && vgNorm(l[4]).startsWith("valor estimado"));
  const itens = [];
  if (cab >= 0) {
    for (let i = cab + 1; i < linhas.length; i++) {
      const l = linhas[i] || [];
      if (vgNorm(l[1]).startsWith("total")) break;
      const catTxt = vgCelTxt(l[2]), desc = vgCelTxt(l[3]), obs = vgCelTxt(l[5]);
      const cent = vgDinheiroDaCelula(l[4]);
      if (!catTxt && !desc && !obs && (cent === null)) continue;
      const rot = `Orçamento, linha ${i + 1}`;
      let cat = vgCategoriaDe(catTxt, me.categorias);
      if (cat === null) { avisos.push(`${rot}: categoria “${catTxt}” não reconhecida — escolha na lista.`); cat = ""; }
      let valor = "";
      if (cent === undefined) avisos.push(`${rot}: valor inválido — informe novamente.`);
      else if (cent) valor = vgMoneyInput(cent);
      const idPl = vgCelTxt(l[7]);
      itens.push({ id: idPl && /^[A-Za-z0-9_-]{3,60}$/.test(idPl) ? idPl : vgIdLocal("o"), categoria: cat, descricao: desc.slice(0, 300), valor, observacao: obs.slice(0, 500) });
    }
  } else avisos.push("Não encontrei a tabela do orçamento.");
  if (itens.length) f.orcamento = itens;
  const adi = vgDinheiroDaCelula(valorDe("adiantamento solicitado (r$)", 4));
  if (adi === undefined) avisos.push("Adiantamento solicitado inválido — informe novamente.");
  else if (adi) f.adiantamento = vgMoneyInput(adi);
  const sal = vgDinheiroDaCelula(valorDe("saldo anterior (r$)", 4));
  if (sal === undefined) avisos.push("Saldo anterior inválido — informe novamente.");
  else if (sal) f.saldoAnterior = vgMoneyInput(sal);
  return { form: f, avisos, itens: itens.length };
}
/** Aba “Prestação de Contas” → despesas previstas (realizado/observação) e extras. */
function vgLerPrestacao(linhas, me) {
  const avisos = [];
  const previstos = [], extras = [];
  let modo = null;
  let achouTabela = false;
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i] || [];
    const b = vgNorm(l[1]);
    if (/^\d+ despesas nao previstas/.test(b)) { modo = "extra"; continue; }
    if (/^\d+ despesas previstas/.test(b)) { modo = "prev"; continue; }
    if (b.startsWith("subtotal") || /^\d+ (resumo financeiro|declaracao)/.test(b)) { modo = null; continue; }
    if (!modo || b === "item") { if (b === "item") achouTabela = true; continue; }
    const rot = `Linha ${i + 1}`;
    const real = vgDinheiroDaCelula(l[5]);
    const obs = vgCelTxt(l[7]).slice(0, 500);
    const idPl = vgCelTxt(l[9]);
    const id = idPl && /^[A-Za-z0-9_-]{3,60}$/.test(idPl) ? idPl : null;
    if (modo === "prev") {
      const n = parseInt(b, 10);
      if (!(n >= 1)) continue;
      if (real === undefined) { avisos.push(`${rot} (despesa prevista ${n}): valor realizado inválido — informe novamente.`); continue; }
      if (real === null && !obs) continue;
      previstos.push({ item: n, origemId: id, realizado: real, observacao: obs });
    } else {
      const catTxt = vgCelTxt(l[2]), desc = vgCelTxt(l[3]).slice(0, 300);
      if (!catTxt && !desc && real === null && !obs) continue;
      let cat = vgCategoriaDe(catTxt, me.categorias);
      if (cat === null || cat === "") { avisos.push(`${rot} (despesa extra): escolha uma categoria da lista — linha ignorada.`); continue; }
      if (real === undefined) { avisos.push(`${rot} (despesa extra): valor realizado inválido — linha ignorada.`); continue; }
      extras.push({ id, categoria: cat, descricao: desc, realizado: real, observacao: obs });
    }
  }
  if (!achouTabela) throw new Error("Esta não parece ser a planilha oficial de Viagens e Despesas (aba “Prestação de Contas”).");
  return { previstos, extras, avisos };
}
/** Aplica a leitura sobre as despesas da tela. Nunca apaga nada que já esteja lá. */
function vgAplicarPrestacao(itens, lido) {
  const novos = itens.map((i) => ({ ...i }));
  const naoExtras = novos.filter((i) => !i.extra);
  let atualizados = 0, adicionados = 0;
  const avisos = [...lido.avisos];
  lido.previstos.forEach((p) => {
    const alvo = (p.origemId && naoExtras.find((i) => i.origemId === p.origemId)) || naoExtras[p.item - 1];
    if (!alvo) { avisos.push(`Despesa prevista ${p.item}: não existe no orçamento desta viagem — ignorada.`); return; }
    if (p.realizado !== null) alvo.realizado = vgMoneyInput(p.realizado) || "0,00";
    if (p.observacao) alvo.observacao = p.observacao;
    atualizados++;
  });
  lido.extras.forEach((x) => {
    const existente = x.id && novos.find((i) => i.extra && i.id === x.id);
    const campos = { categoria: x.categoria, descricao: x.descricao, realizado: x.realizado === null ? "" : vgMoneyInput(x.realizado) || "0,00", observacao: x.observacao };
    if (existente) { Object.assign(existente, campos); atualizados++; }
    else { novos.push({ id: vgIdLocal("p"), origemId: null, extra: true, estimado: 0, ...campos }); adicionados++; }
  });
  return { itens: novos, atualizados, adicionados, avisos };
}
/** Formulário (textos) → dados da planilha, sem recusar valores incompletos (rascunho). */
function vgFormParaPlanilha(form) {
  const num = (t) => vgParseMoney(t) || 0;
  return {
    motivo: form.motivo, cliente: form.cliente, destinoCidade: form.destinoCidade, destinoUF: form.destinoUF,
    dataSaida: form.dataSaida, dataRetorno: form.dataRetorno, roteiro: form.roteiro, observacoes: form.observacoes,
    orcamento: (form.orcamento || []).filter((o) => o.categoria || o.descricao || o.valor || o.observacao).map((o) => ({ id: o.id, categoria: o.categoria, descricao: o.descricao, valorEstimado: num(o.valor), observacao: o.observacao })),
    adiantamentoSolicitado: num(form.adiantamento), saldoAnterior: num(form.saldoAnterior),
  };
}
/** Despesas da tela da prestação (+ a viagem) → corpo do POST /planilha.xlsx. */
function vgPrestacaoParaPlanilha(viagem, itens) {
  return {
    dados: {
      motivo: viagem.motivo, cliente: viagem.cliente, destinoCidade: viagem.destinoCidade, destinoUF: viagem.destinoUF,
      dataSaida: viagem.dataSaida, dataRetorno: viagem.dataRetorno, roteiro: viagem.roteiro, observacoes: viagem.observacoes,
      orcamento: (viagem.orcamento || []).map((o) => ({ id: o.id, categoria: o.categoria, descricao: o.descricao, valorEstimado: o.valorEstimado, observacao: o.observacao })),
      adiantamentoSolicitado: viagem.adiantamentoSolicitado, saldoAnterior: viagem.saldoAnterior,
    },
    prestacao: {
      adiantamentoRecebido: viagem.adiantamentoRecebido === undefined ? null : viagem.adiantamentoRecebido,
      itens: itens.map((i) => ({ id: i.id, origemId: i.origemId || "", extra: !!i.extra, categoria: i.categoria, descricao: i.descricao, valorEstimado: i.estimado || 0, valorRealizado: vgParseMoney(i.realizado) === null || i.realizado === "" ? null : vgParseMoney(i.realizado), observacao: i.observacao })),
    },
  };
}

/** Barra “planilha oficial”: baixar modelo, exportar o que está na tela e importar. */
function VgPlanilhaBarra({ onModelo, onExportar, onImportar, ocupado, textoImportar }) {
  const ref = React.useRef(null);
  return vgEl(
    "div",
    { className: "vg-planilha-barra", "data-testid": "vg-planilha-barra" },
    vgEl("span", { className: "vg-muted" }, "Planilha oficial (Excel):"),
    vgEl("button", { type: "button", className: "mini-download-btn", onClick: onModelo, disabled: ocupado, "data-testid": "vg-baixar-modelo" }, vgEl(Download, { size: 13 }), " Baixar modelo"),
    vgEl("button", { type: "button", className: "mini-download-btn", onClick: onExportar, disabled: ocupado, "data-testid": "vg-exportar-planilha" }, vgEl(Download, { size: 13 }), " Exportar o que está na tela"),
    vgEl("button", { type: "button", className: "mini-download-btn", onClick: () => ref.current && ref.current.click(), disabled: ocupado, "data-testid": "vg-importar-planilha" }, vgEl(UploadCloud, { size: 13 }), " " + (textoImportar || "Importar planilha")),
    vgEl("input", {
      ref, type: "file", accept: ".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", style: { display: "none" }, "data-testid": "vg-importar-arquivo",
      onChange: (e) => { const arq = e.target.files && e.target.files[0]; e.target.value = ""; if (arq) onImportar(arq); },
    }),
  );
}
async function vgLerArquivoPlanilha(arq) {
  if (!/\.xlsx$/i.test(arq.name)) throw new Error("Use a planilha oficial no formato .xlsx.");
  if (arq.size > 5 * 1024 * 1024) throw new Error("A planilha passa de 5 MB.");
  return arq.arrayBuffer();
}
