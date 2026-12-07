/* js/sincronizacao/autodrive-cache.js — Cache e compartilhamento da classificação automática do Drive. */
/** Cache local da classificação automática dos arquivos do Drive (ver
 *  useAutoSyncedDriveDocuments). Cada arquivo guarda o resultado já
 *  calculado junto com a "impressão digital" dele (modificadoEm, nome,
 *  pasta, tamanho): se nada disso mudou, o portal NÃO baixa nem lê o PDF
 *  de novo. Mudou a lista de bases/CNPJs ou a lógica (AUTODRIVE_LOGICA_VERSAO)
 *  → o cache inteiro é descartado e tudo é reclassificado uma vez. */
const AUTODRIVE_CACHE_KEY = "pd_autodrive_cache_v1";
const AUTODRIVE_LOGICA_VERSAO = 2;
function hashCurtoAutoDrive(texto) {
  let h = 5381;
  const t = String(texto || "");
  for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
function autoDriveAssinatura(companies) {
  return (
    AUTODRIVE_LOGICA_VERSAO +
    ":" +
    hashCurtoAutoDrive(
      (companies || [])
        .map((c) => [c.id, c.cnpj, c.municipio, c.uf].join("~"))
        .join("|"),
    )
  );
}
function lerCacheAutoDrive(assinatura) {
  try {
    const raw = localStorage.getItem(AUTODRIVE_CACHE_KEY);
    if (!raw) return {};
    const o = JSON.parse(raw);
    if (!o || o.assinatura !== assinatura || !o.itens) return {};
    return o.itens;
  } catch (e) {
    return {};
  }
}
function gravarCacheAutoDrive(assinatura, itens) {
  try {
    localStorage.setItem(
      AUTODRIVE_CACHE_KEY,
      JSON.stringify({ assinatura, itens }),
    );
  } catch (e) {
    /* sem espaço / localStorage indisponível: segue sem cache, sem quebrar */
  }
}
function autoDriveEntradaValida(entrada, f) {
  return (
    !!entrada &&
    !!f.modificadoEm &&
    entrada.mt === f.modificadoEm &&
    entrada.nome === f.title &&
    entrada.pasta === (f.folderPath || []).join(" / ") &&
    (entrada.tam || null) === (f.fileSize || null)
  );
}
/* Cache COMPARTILHADO (Firestore, coleção "autodrive_cache") — 2026-10-09,
   pedido da Iasmin: tudo precisa estar 100% sincronizado entre aparelhos. O
   cache local (localStorage) continua existindo como atalho, mas o resultado
   da classificação de cada arquivo também é gravado aqui, então o celular (ou
   qualquer outro PC) mostra tudo na hora, sem reler nenhum PDF. Se a coleção
   ainda não existir no backend (400) ou a rede falhar, tudo segue como antes. */
const AUTODRIVE_SHARED_COLLECTION = "autodrive_cache";
async function lerCacheCompartilhadoAutoDrive(db, assinatura) {
  if (!db) return {};
  try {
    const snap = await db.collection(AUTODRIVE_SHARED_COLLECTION).get();
    const out = {};
    for (const d of snap.docs) {
      const e = d.data();
      if (e && e.assinatura === assinatura) out[d.id] = e;
    }
    return out;
  } catch (e) {
    return {};
  }
}
async function gravarEntradaCompartilhadaAutoDrive(db, assinatura, id, entrada) {
  if (!db || !id || !entrada) return false;
  try {
    await db
      .collection(AUTODRIVE_SHARED_COLLECTION)
      .doc(id)
      .set({ ...entrada, assinatura, atualizadoEm: new Date().toISOString() });
    return true;
  } catch (e) {
    return false;
  }
}
/** Devolve o registro do cache com o status RECALCULADO (um documento que
 *  estava vigente quando foi guardado pode ter vencido desde então). */
function autoDriveRegistroDoCache(entrada) {
  if (!entrada || !entrada.reg) return null;
  const reg = { ...entrada.reg };
  reg.status = computeDocStatus(reg.validade || null);
  return reg;
}
/** useAutoSyncedDriveDocuments: torna os documentos da pasta oficial do
 *  Google Drive visíveis para QUALQUER pessoa que abra o portal — mesmo
 *  sem conta/conector do Google conectada, e mesmo fora do claude.ai (ex.:
 *  a cópia publicada no GitHub Pages) — sem depender da tela "Atualizar
 *  documentos" (acima, hoje fora do menu) nem de um administrador clicar
 *  em "Sincronizar". Roda uma vez, ao carregar o portal, usando o backend
 *  próprio (DRIVE_PROXY_URL) e a MESMA pipeline de classificação (nome >
 *  pasta > conteúdo > cruzamento > decisão) já usada no resto do portal —
 *  nunca um critério diferente só por rodar aqui. Só entra na lista o que
 *  a pipeline classificou com segurança (decisao.tipo==="classificado"):
 *  um arquivo que caia em "necessita de conferência" nunca é atribuído
 *  "no chute" a uma empresa/abrangência — fica de fora aqui (nunca
 *  inventa o vínculo) e só aparece depois que um administrador revisar
 *  manualmente, quando houver armazenamento persistente disponível
 *  (aba "Atualizar documentos", com "db"). Resultado mantido só em
 *  memória desta aba — nunca grava no `db` (isso continua sendo papel
 *  exclusivo da sincronização administrativa) — por isso é recalculado a
 *  cada carregamento; aceitável porque a pipeline só baixa/lê o conteúdo
 *  dos arquivos cujo nome+pasta ainda não bastam. */ function useAutoSyncedDriveDocuments(habilitado = true) {
  const [state, setState] = useState({
    status: DRIVE_PROXY_URL ? "carregando" : "indisponivel",
    docs: [],
  });
  useEffect(() => {
    if (!DRIVE_PROXY_URL) return;
    // Só começa depois do login (antes, a tela de login já disparava o
    // download e a leitura de TODOS os PDFs do Drive à toa) e com um pequeno
    // atraso, para o portal desenhar a tela primeiro.
    if (!habilitado) return;
    let cancelled = false;
    const assinatura = autoDriveAssinatura(companiesRaw);
    const cache = lerCacheAutoDrive(assinatura);
    // Mostra NA HORA o que já foi classificado numa visita anterior (sem
    // rede, sem baixar nenhum arquivo); a conferência com o Drive vem em
    // seguida e substitui este resultado.
    const docsDoCache = Object.values(cache)
      .map((e) => autoDriveRegistroDoCache(e))
      .filter(Boolean);
    if (docsDoCache.length > 0) {
      setState({ status: "carregando", docs: docsDoCache });
    }
    const timer = setTimeout(() => {
      (async () => {
        try {
          let arquivos = await listDriveFilesViaProxy();
          // Mesma exclusão permanente aplicada em SyncView — sem isso, um
          // documento excluído manualmente do portal reaparecia aqui
          // sozinho, em TODA carga de página, mesmo sem uma sincronização
          // administrativa explícita (pedido explícito da Iasmin,
          // 2026-09-21).
          const dbParaExclusoes = await getDb().catch(() => null);
          const excluidosAuto = await fetchArquivosExcluidos(dbParaExclusoes);
          if (excluidosAuto.ids.size > 0 || excluidosAuto.chaves.size > 0) {
            arquivos = arquivos.filter((f) => !arquivoFoiExcluido(f, excluidosAuto));
          }
          const proxyMcp = createProxyMcpAdapter();
          const docs = [];
          const novoCache = {};
          // Cache compartilhado entre TODOS os aparelhos (ver acima).
          const compartilhado = await lerCacheCompartilhadoAutoDrive(
            dbParaExclusoes,
            assinatura,
          );
          const paraCompartilhar = []; // [id, entrada] já sabidos aqui, a subir ao banco
          // Publica cada arquivo recém-classificado NA HORA (em segundo plano):
          // se a pessoa fechar a aba no meio, o que já foi lido não se perde.
          // A 1ª falha (ex.: coleção ainda não liberada no backend) desliga as
          // próximas tentativas — sem insistir à toa.
          let compartilhadoAtivo = true;
          const publicar = (id, entrada) => {
            if (!compartilhadoAtivo) return;
            gravarEntradaCompartilhadaAutoDrive(
              dbParaExclusoes,
              assinatura,
              id,
              entrada,
            ).then((ok) => {
              if (!ok) compartilhadoAtivo = false;
            });
          };
          // 1ª passada: tudo que já foi classificado (neste aparelho OU em
          // qualquer outro) entra na tela de uma vez, sem baixar nem ler nada.
          const pendentes = [];
          for (const f of arquivos) {
            const local = cache[f.id];
            const remoto = compartilhado[f.id];
            const localOk = autoDriveEntradaValida(local, f);
            const remotoOk = autoDriveEntradaValida(remoto, f);
            const guardado = localOk ? local : remotoOk ? remoto : null;
            if (!guardado) {
              pendentes.push(f);
              continue;
            }
            novoCache[f.id] = {
              mt: guardado.mt,
              nome: guardado.nome,
              pasta: guardado.pasta,
              tam: guardado.tam,
              reg: guardado.reg,
            };
            const reg = autoDriveRegistroDoCache(guardado);
            if (reg) docs.push(reg);
            // este aparelho já sabia, o banco compartilhado ainda não:
            // sobe uma vez, para os demais aparelhos aproveitarem.
            if (localOk && !remotoOk) paraCompartilhar.push([f.id, novoCache[f.id]]);
          }
          if (!cancelled && docs.length > 0) {
            setState({ status: "carregando", docs: [...docs] });
          }
          // 2ª passada: só o que é novo/mudou é baixado e lido — e a tela vai
          // sendo atualizada a cada poucos arquivos (antes só aparecia no fim).
          let desdeUltimaAtualizacao = 0;
          for (const f of pendentes) {
            if (cancelled) return;
            try {
              const { decisao, contentEv } = await classificarArquivo(
                proxyMcp,
                f,
                f.folderPath,
                companiesRaw,
              ); // Fora do ambiente da Claude não existe fila de conferência persistente
              // (não há "db") — então um documento real que caiu em conferência só por
              // não ter sido CONFIRMADO pelo conteúdo (ainda assim com categoria e base
              // já identificadas com segurança pelo nome/pasta) precisa aparecer aqui
              // mesmo assim, com um aviso visível, em vez de simplesmente sumir; os
              // outros casos de conferência (conflito, ambíguo, sem identificação, sem
              // base) continuam de fora, porque aí o problema é real, não só falta de
              // confirmação pelo conteúdo.
              const podeExibirComRevisao =
                decisao.tipo === "conferencia" &&
                decisao.caso ===
                  "Confiança insuficiente para classificação automática";
              let registro = null;
              if (decisao.tipo === "classificado" || podeExibirComRevisao) {
                registro = buildConfirmedDocRecord({
                  driveFileId: f.id,
                  nomeOriginal: f.title,
                  mimeType: f.mimeType,
                  tamanho: f.fileSize || null,
                  categoria: decisao.categoriaSugerida,
                  subcategoria: decisao.subcategoriaSugerida,
                  tipoSugerido: decisao.tipoSugerido,
                  versaoSugerida: decisao.versaoSugerida,
                  companyId: decisao.empresaSugerida
                    ? decisao.empresaSugerida.id
                    : null,
                  abrangencia: decisao.abrangencia,
                  estabelecimentosRelacionados:
                    decisao.estabelecimentosRelacionados,
                  numero: decisao.numero,
                  orgao: decisao.orgao,
                  emissao: decisao.dataEmissao,
                  validade: decisao.dataValidade,
                  armazenamento: "drive",
                  origem: "sincronizacao_automatica",
                  confianca: decisao.confianca,
                  camposNaoIdentificados: decisao.camposNaoIdentificados,
                });
                if (podeExibirComRevisao) {
                  registro.flag = {
                    severity: "warning",
                    text: "Categoria e base identificadas pelo nome do arquivo/pasta — o conteúdo não confirmou. Revise se estiver correto.",
                  };
                }
                docs.push(registro);
              }
              // Só guarda no cache quando o arquivo foi realmente lido: uma
              // falha de download não pode virar "resultado definitivo".
              if (!(contentEv && contentEv.motivo === "erro_ao_baixar_arquivo")) {
                novoCache[f.id] = {
                  mt: f.modificadoEm || null,
                  nome: f.title,
                  pasta: (f.folderPath || []).join(" / "),
                  tam: f.fileSize || null,
                  reg: registro,
                };
                publicar(f.id, novoCache[f.id]);
              }
            } catch (e) {
              /* um arquivo individual com falha (ex.: download) nunca derruba os demais */
            }
            desdeUltimaAtualizacao += 1;
            if (!cancelled && desdeUltimaAtualizacao >= 3) {
              desdeUltimaAtualizacao = 0;
              setState({ status: "carregando", docs: [...docs] });
            }
            // respiro entre arquivos novos: deixa o navegador liberar memória
            // e atender cliques antes do próximo download/leitura.
            await new Promise((r) => setTimeout(r, 40));
          }
          if (!cancelled) {
            setState({ status: "pronto", docs });
            gravarCacheAutoDrive(assinatura, novoCache);
            // Sobe ao banco o que ESTE aparelho já sabia e o banco ainda não
            // (uma vez só, em segundo plano — nunca bloqueia a tela).
            (async () => {
              for (const [id, entrada] of paraCompartilhar) {
                if (!compartilhadoAtivo) break;
                publicar(id, entrada);
                await new Promise((r) => setTimeout(r, 60));
              }
            })();
          }
        } catch (e) {
          if (!cancelled)
            setState((atual) => ({
              status: "erro",
              docs: atual && atual.docs ? atual.docs : [],
            }));
        }
      })();
    }, 800);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [habilitado]);
  return state;
}
