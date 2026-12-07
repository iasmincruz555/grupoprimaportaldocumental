/* js/servicos/banco-de-dados.js — Camada de dados REST (getDb): coleções, snapshots por polling, gravação. */
/** RESTDB_POLL_INTERVAL_OVERRIDES: coleções que não precisam de
 *  atualização quase-instantânea ganham um intervalo maior (2026-09-30,
 *  pedido da Iasmin: reduzir o custo de Firestore/Cloud Run conforme mais
 *  gente usa o portal, sem mudar nada perceptível). audit_log é um
 *  histórico só de consulta — nunca precisa refletir em segundos, e só
 *  cresce com o tempo, então cada leitura fica mais cara conforme o
 *  portal envelhece. conference_queue é uma fila de trabalho do
 *  Administrador, que muda pouco no dia a dia. As demais coleções
 *  (documentos, homologações, usuários, análises) continuam no intervalo
 *  padrão, por serem telas onde "quase em tempo real" importa mais. */
const RESTDB_POLL_INTERVAL_OVERRIDES = {
  audit_log: 30000,
  conference_queue: 20000,
  // Informações Financeiras (2026-10-05): mesma lógica de custo — fluxo por e-mail,
  // ninguém precisa ver a alteração de outra pessoa em poucos segundos.
  financeiro_solicitacoes: 20000,
};
function pollIntervalFor(nome) {
  return RESTDB_POLL_INTERVAL_OVERRIDES[nome] || RESTDB_POLL_INTERVAL_MS;
}
/** createRestDb: implementa a MESMA interface que o resto do portal já
 *  espera da capability "db" do Artifact (collection(nome).onSnapshot/
 *  doc(id).set/delete, collection(nome).add) — só que falando com as rotas
 *  novas do backend próprio (/api/db/:collection) em vez do sandbox do
 *  Claude. Nenhuma tela ou função além de getDb() precisa saber disso —
 *  mesma ideia já usada em DocumentRepository/fetchDocumentFile. */ function createRestDb() {
  function authHeaders(extra) {
    return { ...(DRIVE_PROXY_KEY ? { "X-Portal-Key": DRIVE_PROXY_KEY } : {}), ...extra };
  }
  function collection(nome, queryOpts = {}) {
    async function fetchDocsOrdenados() {
      const resp = await fetch(
        `${DRIVE_PROXY_URL}/api/db/${encodeURIComponent(nome)}?t=${Date.now()}`,
        { headers: authHeaders(), cache: "no-store" },
      );
      if (!resp.ok) throw new Error(`falha ao ler "${nome}" (${resp.status})`);
      const data = await resp.json();
      let docs = (data.docs || []).map((d) => ({ id: d.id, data: () => d.data }));
      // orderBy/limit: o backend (GET /api/db/:collection) sempre devolve TODOS
      // os documentos sem ordenação — a ordenação/corte pedidos via
      // .orderBy()/.limit() (equivalentes ao que a capability "db" do Artifact
      // já suportava nativamente) são replicados aqui no cliente, depois de
      // buscar tudo, para manter o mesmo contrato em qualquer hospedagem.
      if (queryOpts.orderByField) {
        const dir = queryOpts.orderByDir === "desc" ? -1 : 1;
        docs = docs.slice().sort((a, b) => {
          const av = a.data()[queryOpts.orderByField];
          const bv = b.data()[queryOpts.orderByField];
          if (av == null && bv == null) return 0;
          if (av == null) return 1;
          if (bv == null) return -1;
          if (av < bv) return -1 * dir;
          if (av > bv) return 1 * dir;
          return 0;
        });
      }
      if (queryOpts.limitN != null) docs = docs.slice(0, queryOpts.limitN);
      return docs;
    }
    return {
      orderBy(field, dir) {
        return collection(nome, { ...queryOpts, orderByField: field, orderByDir: dir || "asc" });
      },
      limit(n) {
        return collection(nome, { ...queryOpts, limitN: n });
      },
      async get() {
        return { docs: await fetchDocsOrdenados() };
      },
      onSnapshot(onNext, onError) {
        let cancelled = false;
        let intervalId = null;
        // Assinatura do último conteúdo entregue: se a coleção não mudou
        // desde a última consulta, NÃO chama onNext de novo. Antes, a cada
        // 8 s (por coleção) o portal inteiro era redesenhado e todos os
        // documentos recalculados mesmo sem nenhuma alteração — um dos
        // maiores consumos de memória/GC (principalmente no Safari/Mac).
        let ultimaAssinatura = null;
        async function poll() {
          try {
            const docs = await fetchDocsOrdenados();
            if (cancelled) return;
            let assinatura = null;
            try {
              assinatura = JSON.stringify(docs.map((d) => [d.id, d.data()]));
            } catch (e) {
              assinatura = null;
            }
            if (assinatura !== null && assinatura === ultimaAssinatura) return;
            ultimaAssinatura = assinatura;
            onNext({ docs });
          } catch (e) {
            if (!cancelled && onError) onError(e);
          }
        }
        function abaVisivel() {
          // Sem `document` (ex.: harness de teste em Node) trata como
          // sempre visível — nunca muda o comportamento já testado ali.
          return typeof document === "undefined" || !document.hidden;
        }
        function iniciarIntervalo() {
          if (intervalId != null) return;
          intervalId = setInterval(poll, pollIntervalFor(nome));
        }
        function pararIntervalo() {
          if (intervalId == null) return;
          clearInterval(intervalId);
          intervalId = null;
        }
        // Pausa de polling em aba oculta (2026-09-30, pedido da Iasmin):
        // ninguém olhando a aba não precisa de dado fresco, então pausar
        // aqui evita gastar leitura do Firestore/tráfego do Cloud Run à
        // toa — o maior fator de custo que cresce junto com o número de
        // pessoas usando o portal ao mesmo tempo. Zero diferença
        // perceptível: ao voltar pra aba, consulta imediatamente, antes
        // de qualquer re-render.
        function onVisibilityChange() {
          if (abaVisivel()) {
            poll();
            iniciarIntervalo();
          } else {
            pararIntervalo();
          }
        }
        // Atualização imediata pedida pelo próprio portal (ex.: depois de "Atualizar documento",
        // que grava pelo backend) — sem esperar o próximo ciclo de consulta.
        function onRefreshPedido(ev) {
          if (!ev || !ev.detail || ev.detail.collection === nome) poll();
        }
        poll();
        if (abaVisivel()) iniciarIntervalo();
        if (typeof document !== "undefined" && document.addEventListener) {
          document.addEventListener("visibilitychange", onVisibilityChange);
        }
        if (typeof window !== "undefined" && window.addEventListener) {
          window.addEventListener("portal-db-refresh", onRefreshPedido);
        }
        return () => {
          cancelled = true;
          pararIntervalo();
          if (typeof window !== "undefined" && window.removeEventListener) {
            window.removeEventListener("portal-db-refresh", onRefreshPedido);
          }
          if (typeof document !== "undefined" && document.removeEventListener) {
            document.removeEventListener("visibilitychange", onVisibilityChange);
          }
        };
      },
      doc(id) {
        return {
          async set(dataObj) {
            const resp = await fetch(
              `${DRIVE_PROXY_URL}/api/db/${encodeURIComponent(nome)}/${encodeURIComponent(id)}`,
              {
                method: "PUT",
                headers: authHeaders({ "Content-Type": "application/json" }),
                body: JSON.stringify(dataObj),
              },
            );
            if (!resp.ok) throw new Error(`falha ao salvar em "${nome}" (${resp.status})`);
            return resp.json();
          },
          async delete() {
            const resp = await fetch(
              `${DRIVE_PROXY_URL}/api/db/${encodeURIComponent(nome)}/${encodeURIComponent(id)}`,
              { method: "DELETE", headers: authHeaders() },
            );
            if (!resp.ok) throw new Error(`falha ao excluir em "${nome}" (${resp.status})`);
            return resp.json();
          },
        };
      },
      async add(dataObj) {
        const resp = await fetch(`${DRIVE_PROXY_URL}/api/db/${encodeURIComponent(nome)}`, {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify(dataObj),
        });
        if (!resp.ok) throw new Error(`falha ao criar em "${nome}" (${resp.status})`);
        return resp.json();
      },
    };
  }
  return { collection };
}
/* dbPromise: resolve o armazenamento persistente uma única vez (memoizado)
   — nunca bloqueia a UI: qualquer chamador usa `.catch(() => null)` e segue
   sem persistência quando ele não estiver disponível. Prioridade: (1) o
   backend próprio (createRestDb, via DRIVE_PROXY_URL) — funciona em
   qualquer hospedagem, inclusive fora do claude.ai, é o caminho real hoje;
   (2) capability "db" do Artifact — só como alternativa, quando este
   arquivo é reaberto como prévia dentro do claude.ai sem o backend
   configurado. */ let dbPromise = null;
function getDb() {
  if (!dbPromise) {
    dbPromise = DRIVE_PROXY_URL
      ? Promise.resolve(createRestDb())
      : window.claude && typeof window.claude.use === "function"
        ? window.claude.use("db").catch(() => null)
        : Promise.resolve(null);
  }
  return dbPromise;
}
