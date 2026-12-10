/* js/crm/dados.js — CRM Comercial: períodos, indicadores, filtros, CSV e camada de dados. */
/* ---------- períodos e indicadores (tudo calculado a partir dos registros reais) ---------- */
const CRM_PERIODOS = [
  { key: "mes", label: "Mês atual" },
  { key: "mes_ant", label: "Mês anterior" },
  { key: "30d", label: "Últimos 30 dias" },
  { key: "90d", label: "Últimos 90 dias" },
  { key: "ano", label: "Ano atual" },
  { key: "tudo", label: "Todo o período" },
  { key: "custom", label: "Personalizado" },
];
function crmPeriodoPreset(key, hoje) {
  const [y, m] = hoje.split("-").map(Number);
  const p = (n) => String(n).padStart(2, "0");
  const ultimo = (ano, mes) => new Date(ano, mes, 0).getDate();
  switch (key) {
    case "mes":
      return { de: `${y}-${p(m)}-01`, ate: `${y}-${p(m)}-${p(ultimo(y, m))}` };
    case "mes_ant": {
      const ma = m === 1 ? 12 : m - 1;
      const ya = m === 1 ? y - 1 : y;
      return { de: `${ya}-${p(ma)}-01`, ate: `${ya}-${p(ma)}-${p(ultimo(ya, ma))}` };
    }
    case "30d":
      return { de: crmSomarDias(hoje, -29), ate: hoje };
    case "90d":
      return { de: crmSomarDias(hoje, -89), ate: hoje };
    case "ano":
      return { de: `${y}-01-01`, ate: `${y}-12-31` };
    default:
      return { de: null, ate: null };
  }
}
function crmNoPeriodo(iso, periodo) {
  if (!iso) return false;
  const d = String(iso).slice(0, 10);
  if (periodo && periodo.de && d < periodo.de) return false;
  if (periodo && periodo.ate && d > periodo.ate) return false;
  return true;
}
function crmMesesDoPeriodo(periodo, negocios, hoje) {
  let de = periodo.de;
  let ate = periodo.ate;
  if (!de) {
    const datas = negocios.map((n) => String(n.criadoEm || "").slice(0, 10)).filter(Boolean).sort();
    de = datas[0] || hoje;
  }
  if (!ate) ate = hoje;
  const meses = [];
  let [y, m] = de.split("-").map(Number);
  const [y2, m2] = ate.split("-").map(Number);
  while ((y < y2 || (y === y2 && m <= m2)) && meses.length < 24) {
    meses.push(`${y}-${String(m).padStart(2, "0")}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return meses.slice(-12);
}
function crmQuandoEntrouEmMarco(negocio, marco) {
  const datas = [];
  (negocio.historico || []).forEach((e) => {
    if ((e.evento === "etapa_alterada" && e.paraMarco === marco) || (e.evento === "criado" && e.etapaMarco === marco)) datas.push(e.at);
  });
  return datas;
}
function crmCalcularIndicadores({ negocios, atividades, config, periodo, responsavelEmail, funilId, hoje }) {
  const resp = String(responsavelEmail || "").trim().toLowerCase();
  const nsAll = negocios.filter((n) => !n.excluido && (!funilId || n.funilId === funilId) && (!resp || String((n.responsavel && n.responsavel.email) || "").toLowerCase() === resp));
  const ids = new Set(nsAll.map((n) => n.id));
  const asAll = atividades.filter((a) => !a.excluido && (!resp || String((a.responsavel && a.responsavel.email) || "").toLowerCase() === resp) && (!funilId || (a.negocioId && ids.has(a.negocioId))));
  const abertos = nsAll.filter((n) => n.status === "aberto");
  const ganhos = nsAll.filter((n) => n.status === "ganho" && crmNoPeriodo(n.dataConclusao, periodo));
  const perdidos = nsAll.filter((n) => n.status === "perdido" && crmNoPeriodo(n.dataConclusao, periodo));
  const marcoDe = (n) => {
    const f = crmFunilPorId(config, n.funilId);
    const e = crmEtapaPorId(f, n.etapaId);
    return e ? e.marco || null : null;
  };
  const pendentes = asAll.filter((a) => a.status === "agendada");
  const semProxima = abertos.filter((n) => crmSituacaoProximaAtividade(n, asAll, hoje).tipo === "sem");
  const propostas = nsAll.filter((n) => crmQuandoEntrouEmMarco(n, "proposta").some((d) => crmNoPeriodo(d, periodo)));
  const criadosNoPeriodo = nsAll.filter((n) => crmNoPeriodo(n.criadoEm, periodo));
  const fechados = ganhos.length + perdidos.length;
  const ind = {
    emAberto: abertos.length,
    leadsNovos: criadosNoPeriodo.length,
    emNegociacao: abertos.filter((n) => marcoDe(n) === "negociacao").length,
    valorAberto: abertos.reduce((s, n) => s + (Number(n.valor) || 0), 0),
    propostasEnviadas: propostas.length,
    ganhos: ganhos.length,
    valorGanho: ganhos.reduce((s, n) => s + (Number(n.valorFinal != null ? n.valorFinal : n.valor) || 0), 0),
    perdidos: perdidos.length,
    taxaConversao: fechados > 0 ? ganhos.length / fechados : null,
    atividadesPendentes: pendentes.length,
    atividadesAtrasadas: pendentes.filter((a) => crmSituacaoAtividade(a, hoje) === "atrasada").length,
    atividadesHoje: pendentes.filter((a) => crmSituacaoAtividade(a, hoje) === "hoje").length,
    semProximaAtividade: semProxima.length,
    listaSemProxima: semProxima,
  };
  ind.porFunil = config.funis
    .map((f) => {
      const ns = abertos.filter((n) => n.funilId === f.id);
      return { chave: f.id, rotulo: f.nome, qtd: ns.length, valor: ns.reduce((s, n) => s + (Number(n.valor) || 0), 0) };
    })
    .filter((x) => x.qtd > 0 || config.funis.length === 1);
  const funilBase = crmFunilPorId(config, funilId || (ind.porFunil[0] && ind.porFunil[0].chave) || CRM_FUNIL_PADRAO_ID);
  ind.funilEtapas = funilBase;
  ind.porEtapa = crmEtapas(funilBase, { inativas: true })
    .filter((e) => !e.tipo && (e.ativa !== false || abertos.some((n) => n.funilId === funilBase.id && n.etapaId === e.id)))
    .map((e) => {
      const ns = abertos.filter((n) => n.funilId === funilBase.id && n.etapaId === e.id);
      return { chave: e.id, rotulo: e.nome, qtd: ns.length, valor: ns.reduce((s, n) => s + (Number(n.valor) || 0), 0) };
    });
  const mapaResp = {};
  const chaveResp = (r) => String((r && r.email) || (r && r.nome) || "—").toLowerCase();
  nsAll.forEach((n) => {
    const k = chaveResp(n.responsavel);
    mapaResp[k] = mapaResp[k] || { chave: k, rotulo: (n.responsavel && n.responsavel.nome) || "—", abertos: 0, valor: 0, ganhos: 0, perdidos: 0 };
  });
  abertos.forEach((n) => {
    const r = mapaResp[chaveResp(n.responsavel)];
    r.abertos++;
    r.valor += Number(n.valor) || 0;
  });
  ganhos.forEach((n) => mapaResp[chaveResp(n.responsavel)].ganhos++);
  perdidos.forEach((n) => mapaResp[chaveResp(n.responsavel)].perdidos++);
  ind.porResponsavel = Object.values(mapaResp).sort((a, b) => b.abertos - a.abertos);
  const mapaOrig = {};
  criadosNoPeriodo.forEach((n) => {
    const k = n.origem || "Não informada";
    mapaOrig[k] = mapaOrig[k] || { chave: k, rotulo: k, qtd: 0, ganhos: 0 };
    mapaOrig[k].qtd++;
    if (n.status === "ganho") mapaOrig[k].ganhos++;
  });
  ind.porOrigem = Object.values(mapaOrig).sort((a, b) => b.qtd - a.qtd);
  const meses = crmMesesDoPeriodo(periodo, nsAll, hoje);
  ind.evolucao = meses.map((mes) => ({
    chave: mes,
    rotulo: mes.slice(5) + "/" + mes.slice(2, 4),
    novos: nsAll.filter((n) => String(n.criadoEm || "").slice(0, 7) === mes).length,
    ganhos: nsAll.filter((n) => n.status === "ganho" && String(n.dataConclusao || "").slice(0, 7) === mes).length,
    perdidos: nsAll.filter((n) => n.status === "perdido" && String(n.dataConclusao || "").slice(0, 7) === mes).length,
  }));
  const mapaMot = {};
  perdidos.forEach((n) => {
    const k = (n.motivoPerda && n.motivoPerda.motivo) || "Não informado";
    mapaMot[k] = (mapaMot[k] || 0) + 1;
  });
  ind.motivosPerda = Object.entries(mapaMot)
    .map(([rotulo, qtd]) => ({ chave: rotulo, rotulo, qtd }))
    .sort((a, b) => b.qtd - a.qtd);
  ind._ganhosLista = ganhos;
  ind._perdidosLista = perdidos;
  return ind;
}
/* ---------- filtros de negócios (Kanban / lista) ---------- */
const CRM_FILTROS_VAZIOS = { busca: "", responsavel: "", origem: "", etiqueta: "", etapa: "", valorMin: "", valorMax: "", previsaoDe: "", previsaoAte: "", situacao: "todos", atividade: "" };
function crmFiltrarNegocios(negocios, f, ctx) {
  const busca = crmNorm(f.busca);
  const vMin = crmParseValor(f.valorMin);
  const vMax = crmParseValor(f.valorMax);
  return negocios.filter((n) => {
    if (n.excluido) return false;
    if (f.situacao === "abertos" && n.status !== "aberto") return false;
    if (f.situacao === "ganhos" && n.status !== "ganho") return false;
    if (f.situacao === "perdidos" && n.status !== "perdido") return false;
    if (f.responsavel && String((n.responsavel && n.responsavel.email) || "").toLowerCase() !== f.responsavel.toLowerCase()) return false;
    if (f.origem && n.origem !== f.origem) return false;
    if (f.etiqueta && !(n.etiquetas || []).includes(f.etiqueta)) return false;
    if (f.etapa && n.etapaId !== f.etapa) return false;
    if (vMin != null && !Number.isNaN(vMin) && (Number(n.valor) || 0) < vMin) return false;
    if (vMax != null && !Number.isNaN(vMax) && (Number(n.valor) || 0) > vMax) return false;
    if (f.previsaoDe && (!n.previsaoFechamento || n.previsaoFechamento < f.previsaoDe)) return false;
    if (f.previsaoAte && (!n.previsaoFechamento || n.previsaoFechamento > f.previsaoAte)) return false;
    if (f.atividade) {
      const s = crmSituacaoProximaAtividade(n, ctx.atividades, ctx.hoje);
      if (!s || s.tipo !== f.atividade) return false;
    }
    if (busca) {
      const emp = ctx.empresaPorId[n.empresaId] || {};
      const con = ctx.contatoPorId[n.contatoId] || {};
      const txt = crmNorm([n.titulo, emp.razaoSocial, emp.nomeFantasia, emp.cnpj, con.nome, con.sobrenome, con.email, n.observacoes].join(" "));
      if (!txt.includes(busca)) return false;
    }
    return true;
  });
}
/* ---------- CSV (separador ";" e BOM, para abrir direto no Excel em português) ---------- */
function crmCsv(linhas) {
  const esc = (v) => {
    const t = v == null ? "" : String(v);
    return /[";\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  };
  return "﻿" + linhas.map((l) => l.map(esc).join(";")).join("\r\n");
}
/* ---------- camada de dados: coleções do CRM em tempo (quase) real ---------- */
function useCrmDados(currentUser, onNotify) {
  const [dados, setDados] = useState({ negocios: [], empresas: [], contatos: [], atividades: [], configDocs: [] });
  const [status, setStatus] = useState({ carregando: true, erro: null });
  const pendentes = useRef({}); // chave -> { id: registro } com gravação em andamento (o próximo snapshot não desfaz)
  const carregadas = useRef({});
  const chaves = ["negocios", "empresas", "contatos", "atividades", "config"];
  const nomeEstado = (k) => (k === "config" ? "configDocs" : k);
  useEffect(() => {
    let cancelado = false;
    const unsubs = [];
    carregadas.current = {};
    setStatus({ carregando: true, erro: null });
    getDb()
      .then((db) => {
        if (cancelado) return;
        if (!db) {
          setStatus({ carregando: false, erro: "O armazenamento de dados não está disponível agora. Tente novamente em instantes." });
          return;
        }
        chaves.forEach((k) => {
          const u = db.collection(CRM_COL[k]).onSnapshot(
            (snap) => {
              if (cancelado) return;
              const pend = pendentes.current[k] || {};
              const lista = snap.docs.map((d) => {
                const data = d.data();
                const id = data.id || d.id;
                return pend[id] ? pend[id] : { ...data, id };
              });
              Object.keys(pend).forEach((id) => {
                if (!lista.some((r) => r.id === id)) lista.push(pend[id]);
              });
              setDados((prev) => ({ ...prev, [nomeEstado(k)]: lista }));
              carregadas.current[k] = true;
              if (chaves.every((c) => carregadas.current[c])) setStatus({ carregando: false, erro: null });
            },
            () => {
              if (!cancelado) setStatus({ carregando: false, erro: "Não foi possível carregar os dados do CRM agora. Verifique a conexão e tente novamente." });
            },
          );
          unsubs.push(u);
        });
      })
      .catch(() => {
        if (!cancelado) setStatus({ carregando: false, erro: "Não foi possível acessar o armazenamento de dados." });
      });
    return () => {
      cancelado = true;
      unsubs.forEach((u) => {
        try {
          u && u();
        } catch (e) {}
      });
    };
  }, [currentUser && currentUser.email, currentUser && currentUser.perfil]);
  /** salvarVarios: grava uma lista de [chave, registro] na ordem; atualização local imediata; se algo falhar, volta ao estado anterior e avisa. */
  const salvarVarios = React.useCallback(
    async (itens) => {
      const anteriores = [];
      setDados((prev) => {
        const novo = { ...prev };
        itens.forEach(([k, reg]) => {
          const campo = nomeEstado(k);
          const lista = novo[campo].slice();
          const i = lista.findIndex((r) => r.id === reg.id);
          if (!anteriores.some((a) => a[0] === k && a[1] === reg.id)) anteriores.push([k, reg.id, i >= 0 ? lista[i] : null]);
          if (i >= 0) lista[i] = reg;
          else lista.unshift(reg);
          novo[campo] = lista;
        });
        return novo;
      });
      itens.forEach(([k, reg]) => {
        pendentes.current[k] = pendentes.current[k] || {};
        pendentes.current[k][reg.id] = reg;
      });
      const limpar = () =>
        itens.forEach(([k, reg]) => {
          if (pendentes.current[k]) delete pendentes.current[k][reg.id];
        });
      try {
        const db = await getDb();
        if (!db) throw new Error("sem banco");
        for (const [k, reg] of itens) {
          const limpo = JSON.parse(JSON.stringify(reg)); // remove undefined e campos não serializáveis
          await db.collection(CRM_COL[k]).doc(reg.id).set(limpo);
        }
        limpar();
        return { ok: true };
      } catch (e) {
        limpar();
        setDados((prev) => {
          const novo = { ...prev };
          anteriores.forEach(([k, id, antes]) => {
            const campo = nomeEstado(k);
            novo[campo] = antes ? novo[campo].map((r) => (r.id === id ? antes : r)) : novo[campo].filter((r) => r.id !== id);
          });
          return novo;
        });
        const proibido = e && /\(403\)/.test(String(e.message || ""));
        const duplicada = e && /\(409\)/.test(String(e.message || ""));
        onNotify?.(
          duplicada
            ? "Já existe uma empresa cadastrada com este CNPJ ou nome. Use a empresa existente — nada foi alterado."
            : proibido
              ? "Você não tem permissão para alterar este registro."
              : "Não foi possível salvar agora. Confira a conexão e tente novamente — nada foi alterado.",
          "error",
        );
        return { ok: false, proibido, duplicada };
      }
    },
    [onNotify],
  );
  const salvar = React.useCallback((k, reg) => salvarVarios([[k, reg]]), [salvarVarios]);
  return { dados, status, salvar, salvarVarios };
}

