/* js/homologacao/integracao-envio-lote.js — Integração entre Envio em Lote e Homologação. */
/* =========================================================================
   INTEGRAÇÃO ENVIO DE DOCUMENTAÇÕES EM LOTE ↔ HOMOLOGAÇÃO (2026-10-20)

   Cada solicitação em lote classificada (`tipoSolicitacao`: "homologacao" |
   "atualizacao") tem EXATAMENTE UM registro de acompanhamento comercial na
   coleção "homologacoes", com id DETERMINÍSTICO (`hm-<id do lote>`): gravar
   duas vezes o mesmo lote só sobrescreve o mesmo documento — nunca cria um
   segundo. O lote guarda `homologacaoId`; o registro guarda `loteId`,
   `origem: "envio_lote"`, `loteStatus` e `loteResumo`.

   Status — o lote continua DERIVADO dos itens (computeLoteStatusGeral) e
   nunca é sobrescrito pela Homologação. O lote empurra o status para a
   Homologação só quando o status DO LOTE muda (evento), assim uma decisão
   manual da equipe comercial não é desfeita a cada sincronização:
     pendente                       -> nova
     processando / com_pendencias / erro -> andamento
     concluido                      -> concluida
   Uma Homologação "cancelada" (decisão comercial) nunca é reaberta pelo lote.
   ========================================================================= */
const LOTE_TIPOS_SOLICITACAO = {
  // "Lote de Documentos" (2026-10-20): ferramenta independente de coleta
  // documental — usa o mesmo mecanismo de seleção/ZIP, mas NUNCA cria registro
  // em Homologação nem em Atualização de Homologação. A chave interna continua
  // "coleta" para preservar os registros já gravados com essa modalidade.
  // A ORDEM das chaves define a ordem dos cards no formulário.
  coleta: {
    label: "Lote de Documentos",
    sub: "Reúna os documentos necessários para cada cliente, confira os arquivos disponíveis, inclua documentos que precisam ser preenchidos e gere um pacote ZIP organizado para download.",
    curto: "Lote",
    regra: "Fica registrado somente nesta página — não cria registro em Homologação nem em Atualização de Homologação.",
  },
  homologacao: {
    label: "Homologação",
    sub: "Para iniciar o cadastro e a homologação de um novo cliente, reunindo as documentações exigidas para o processo.",
    curto: "Homologação",
    regra: "Também é registrada na aba Homologação, para acompanhar andamento, prazo e conclusão.",
  },
  atualizacao: {
    label: "Atualização de Homologação",
    sub: "Para atender a novas exigências documentais ou atualizar documentos de clientes que já passaram pelo processo de cadastro e homologação.",
    curto: "Atualização",
    regra: "Também é registrada na aba Atualização de Homologação, para acompanhar andamento, prazo e conclusão.",
  },
};
function loteGeraHomologacao(tipo) {
  return tipo === "homologacao" || tipo === "atualizacao";
}
const ZIP_PASTA_GRUPOPRIMA = "Documentos_Grupoprima";
const ZIP_PASTA_CLIENTE = "Arquivos_para_Preenchimento";
/** nomeUnicoNoZip: preserva o nome original; só acrescenta " (2)", " (3)"... antes
 *  da extensão quando já existe um arquivo com o mesmo nome (sem diferenciar
 *  maiúsculas/minúsculas) — nunca sobrescreve. */
function nomeUnicoNoZip(nome, usados) {
  const limpo = sanitizeClientNameForFilename(nome) || "arquivo";
  const ponto = limpo.lastIndexOf(".");
  const base = ponto > 0 ? limpo.slice(0, ponto) : limpo;
  const ext = ponto > 0 ? limpo.slice(ponto) : "";
  let candidato = base + ext;
  let n = 2;
  while (usados.has(candidato.toLowerCase())) {
    candidato = `${base} (${n})${ext}`;
    n++;
  }
  usados.add(candidato.toLowerCase());
  return candidato;
}
/** Informações escritas do cliente (2026-11-26): texto livre digitado no Envio em Lote no lugar de (ou
 *  junto com) arquivos. NÃO é arquivo: fica em `lote.informacoesCliente`, aparece no campo "Texto de
 *  resposta" da Homologação (ao lado de "Arquivos de resposta") e vai no corpo do e-mail de conclusão.
 *  Não entra no ZIP nem vira "arquivo para preenchimento". Itens `tipoItem: "texto"` de uma versão
 *  anterior (que viravam .txt) são tratados como esse mesmo texto e ignorados como arquivo. */
const TEXTO_CLIENTE_MAX_CHARS = 20000;
function ehItemTextoCliente(a) {
  return !!a && a.tipoItem === "texto" && typeof a.texto === "string";
}
function arquivosClienteReais(lista) {
  return (lista || []).filter((a) => !ehItemTextoCliente(a));
}
function informacoesClienteDoLote(lote) {
  if (!lote) return "";
  if (typeof lote.informacoesCliente === "string") return lote.informacoesCliente;
  return (lote.arquivosCliente || []).filter(ehItemTextoCliente).map((a) => a.texto).join("\n\n");
}
/** patchTextoRespostaDoLote: leva o texto escrito no Envio em Lote (`lote.informacoesCliente`) para o campo
 *  "Texto de resposta" da Homologação. Se a pessoa já editou o campo na Homologação (difere da última cópia
 *  vinda do lote), a edição é preservada; senão o campo acompanha o lote. Devolve só os campos que mudam
 *  (ou null quando não há nada a atualizar). */
function patchTextoRespostaDoLote(h, lote) {
  const textoLote = informacoesClienteDoLote(lote).trim();
  const atual = typeof h.textoResposta === "string" ? h.textoResposta : "";
  const ultimoDoLote = typeof h.textoRespostaLote === "string" ? h.textoRespostaLote : null;
  const naoEditado = ultimoDoLote === null ? atual.trim() === "" : atual === ultimoDoLote;
  const patch = {};
  if ((ultimoDoLote === null ? "" : ultimoDoLote) !== textoLote) patch.textoRespostaLote = textoLote;
  if (naoEditado && atual !== textoLote) patch.textoResposta = textoLote;
  return Object.keys(patch).length > 0 ? patch : null;
}
function assinaturaTexto(t) {
  const s = String(t || "");
  let soma = 0;
  for (let i = 0; i < s.length; i++) soma = (soma + s.charCodeAt(i) * (i + 1)) % 1000003;
  return `${s.length}:${soma}`;
}
/** docDoArquivoCliente: adapta um arquivo do cliente ao formato de documento
 *  que fetchDocumentFile/viewDocument já entendem (nada de lógica nova). */
function docDoArquivoCliente(a) {
  return {
    id: a.id,
    categoria: null,
    tipo: a.nome,
    titulo: a.nome,
    arquivo: { driveFileId: a.driveFileId || null, assetId: a.assetId || null, mimeType: a.tipo || null, nomeOriginal: a.nome },
    __arquivoClienteLote: true,
  };
}
/** enviarArquivosClienteLote: sobe cada arquivo do cliente para a pasta da
 *  solicitação (mesma pasta/mecanismo dos anexos recebidos) e devolve os
 *  registros — nunca marcados como documento da Grupoprima. */
async function enviarArquivosClienteLote(files, { cliente, loteId, usuarioNome }) {
  const entradas = [];
  const falhas = [];
  for (const file of files) {
    const res = await tryPersistUploadedFile(file, { pasta: pastaLoteParaSolicitacao(cliente, loteId) });
    if (!res.ok) falhas.push(file.name);
    entradas.push({
      id: `arq-cli-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      nome: file.name,
      tamanho: file.size,
      tipo: file.type || "application/octet-stream",
      driveFileId: res.ok ? res.driveFileId || null : null,
      assetId: res.ok ? res.assetId || null : null,
      origem: "cliente",
      enviadoPor: usuarioNome || "Usuário do portal",
      enviadoEm: new Date().toISOString(),
    });
  }
  return { entradas, falhas };
}
function homologacaoIdDoLote(loteId) {
  return "hm-" + loteId;
}
function statusHomologacaoDoLote(statusLote, temArquivosParaPreencher) {
  // Lote com "Arquivos do cliente para preenchimento" nunca é dado como
  // concluído automaticamente: as documentações já estão processadas, mas o
  // arquivo ainda precisa ser preenchido internamente (pedido da Iasmin,
  // 2026-10-20). A conclusão passa a ser sempre manual nesse caso.
  if (statusLote === "concluido") return temArquivosParaPreencher ? "andamento" : "concluida";
  if (!statusLote || statusLote === "pendente") return "nova";
  return "andamento";
}
/** mesclarArquivosPreenchimento: espelha lote.arquivosCliente no registro da
 *  Homologação, preservando o andamento (aguardando/preenchido) já registrado. */
function mesclarArquivosPreenchimento(arquivosCliente, existentes) {
  const porId = new Map((existentes || []).map((a) => [a.id, a]));
  return arquivosClienteReais(arquivosCliente).map((a) => {
    const e = porId.get(a.id) || {};
    return {
      id: a.id,
      nome: a.nome,
      tamanho: a.tamanho || 0,
      tipo: a.tipo || "application/octet-stream",
      driveFileId: a.driveFileId || null,
      assetId: a.assetId || null,
      status: e.status === "preenchido" ? "preenchido" : "aguardando",
      preenchidoEm: e.preenchidoEm || null,
      preenchidoPor: e.preenchidoPor || null,
      respostaNome: e.respostaNome || null,
    };
  });
}
/** nomeBaseArquivoPreenchimento: nome sem extensão, acento, "preenchido"/"final"
 *  e numeração "(2)" — para reconhecer a versão preenchida de um arquivo em branco. */
function nomeBaseArquivoPreenchimento(nome) {
  return String(nome || "")
    .replace(/\.[A-Za-z0-9]{1,5}$/, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\(\d+\)/g, " ")
    .replace(/\b(preenchid[oa]s?|final|finalizad[oa]|assinad[oa]|revisad[oa]|ok)\b/g, " ")
    .replace(/[^a-z0-9]+/g, "");
}
function arquivoPreenchimentoCorrespondente(nomeResposta, arquivos) {
  const base = nomeBaseArquivoPreenchimento(nomeResposta);
  if (!base) return null;
  const pend = (arquivos || []).filter((a) => a.status === "aguardando");
  const exato = pend.find((a) => nomeBaseArquivoPreenchimento(a.nome) === base);
  if (exato) return exato;
  return (
    pend.find((a) => {
      const b = nomeBaseArquivoPreenchimento(a.nome);
      return b.length >= 5 && base.length >= 5 && (b.startsWith(base) || base.startsWith(b));
    }) || null
  );
}
function resumoDoLote(lote) {
  let itensBase = 0;
  let resolvidos = 0;
  (lote.documentacoesSolicitadas || []).forEach((it) => {
    Object.values(it.statusPorBase || {}).forEach((st) => {
      itensBase++;
      if (st === "recebido" || st === "conferido" || st === "nao_aplicavel") resolvidos++;
    });
  });
  return {
    documentacoes: (lote.documentacoesSolicitadas || []).length,
    itensBase,
    resolvidos,
    pendentes: itensBase - resolvidos,
    anexos: (lote.anexosRecebidos || []).length,
    zips: (lote.versoesZip || []).length,
  };
}
function homologacaoBaseDaCompany(company, companies) {
  if (!company) return null;
  const oficial = HOMOLOGACAO_BASES.find((b) => {
    const c = resolveCompanyFromHomologacaoBase(b, companies);
    return c && c.id === company.id;
  });
  if (oficial) return oficial;
  return company.tipo === "Matriz" ? "Matriz" : `Filial ${company.id} — ${company.municipio}/${company.uf}`;
}
const sincLotePendentes = {};
const lotesDesvinculadosSessao = new Set();
/** sincronizarLoteComHomologacao: cria (uma única vez) ou atualiza o registro
 *  vinculado. Serializada por lote (nunca duas gravações concorrentes) e
 *  conservadora: se a leitura falhar NÃO grava (evita duplicar/sobrescrever). */
function sincronizarLoteComHomologacao(lote, companies, ctx) {
  const fila = sincLotePendentes[lote.id] || Promise.resolve();
  const p = fila.catch(() => {}).then(() => sincronizarLoteInterno(lote, companies, ctx || {}));
  sincLotePendentes[lote.id] = p;
  return p;
}
/* ---- Publicação das documentações do lote na pasta do Drive da Homologação ----
   Pedido da Iasmin, 2026-10-21: ao concluir a homologação, as documentações
   enviadas em lote ficam disponíveis no link do Drive da Homologação (a pasta
   do cliente, HOMOLOGAÇÃO - ARQUIVOS DE RESPOSTA / CONSULTOR / Cliente):
   o ZIP na raiz da pasta e os documentos individuais em "Documentações em
   lote". Arquivos que o cliente enviou para preenchimento não entram aqui.
   Idempotente: `lotePublicado` guarda a versão do ZIP já publicada e os nomes
   já enviados (o upload do Drive nunca sobrescreve — repetir duplicaria). */
const NOME_SUBPASTA_DOCS_LOTE_HOMOLOGACAO = "Documentações em lote";
const publicandoLotesSessao = new Set();
function mimePorExtensaoLote(nome) {
  const ext = (String(nome).split(".").pop() || "").toLowerCase();
  const mapa = {
    pdf: "application/pdf",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    zip: "application/zip",
  };
  return mapa[ext] || "application/octet-stream";
}
/** publicacaoLotePendente: há ZIP gerado que ainda não foi (totalmente) copiado? */
function publicacaoLotePendente(registro, lote) {
  if (!registro || !lote || registro.origem !== "envio_lote") return false;
  if (registro.status === "cancelada") return false;
  const zips = lote.versoesZip || [];
  if (zips.length === 0) return false;
  const pub = registro.lotePublicado;
  return !(pub && pub.versao === zips.length && pub.completo);
}
/** hashDeBytes: impressão digital do conteúdo (SHA-256; sem suporte do navegador,
 *  usa tamanho + FNV-1a). Serve só para reconhecer um arquivo IDÊNTICO já
 *  publicado e não enviá-lo de novo. */
async function hashDeBytes(bytes) {
  try {
    if (window.crypto && window.crypto.subtle) {
      const buf = await window.crypto.subtle.digest("SHA-256", bytes);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
  } catch (e) {}
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `fnv:${h.toString(16)}:${bytes.length}`;
}
/** nomeComVersaoLote: "1 - CNPJ.pdf" + 2 -> "1 - CNPJ (v2).pdf" (nunca substitui o anterior). */
function nomeComVersaoLote(nome, n) {
  const ponto = nome.lastIndexOf(".");
  return ponto > 0 ? `${nome.slice(0, ponto)} (v${n})${nome.slice(ponto)}` : `${nome} (v${n})`;
}
/** publicarLoteNaPastaDrive: copia o conteúdo do ZIP MAIS RECENTE do lote para a
 *  pasta de resposta DESTA solicitação no Drive (pastaHomologacaoResposta:
 *  Cliente/<id da solicitação> — a mesma dos arquivos de resposta, uma por
 *  solicitação, então duas solicitações do mesmo cliente nunca se misturam):
 *    <pasta>/<ZIP>                         o pacote (versões novas: "(v2)", "(v3)"...)
 *    <pasta>/Documentos_Grupoprima/...     documentos institucionais
 *    <pasta>/Arquivos_para_Preenchimento/  arquivos do cliente (preencher/assinar)
 *  Não duplica nem substitui: um arquivo de conteúdo IDÊNTICO ao já publicado é
 *  pulado; um arquivo de mesmo nome com conteúdo diferente entra como nova versão
 *  ("nome (v2).ext"), preservando o anterior. O razão `lotePublicado.arquivos`
 *  registra o que foi publicado, quando e de qual versão do ZIP. Registros que
 *  já tinham publicação no layout antigo (sem `arquivos`) não têm seus
 *  documentos reenviados. Devolve { ok, lotePublicado, enviados, falhas,
 *  documentos, loteId }. Nunca lança. Não grava o registro — quem chama grava. */
async function publicarLoteNaPastaDrive(registro, lote) {
  const base = { ok: false, lotePublicado: null, enviados: 0, falhas: 0, documentos: [], loteId: lote && lote.id };
  if (!DRIVE_PROXY_URL || !window.JSZip) return { ...base, motivo: "indisponivel" };
  if (!publicacaoLotePendente(registro, lote)) return { ...base, ok: true, motivo: "nada_a_fazer" };
  if (publicandoLotesSessao.has(lote.id)) return { ...base, motivo: "em_andamento" };
  publicandoLotesSessao.add(lote.id);
  try {
    const zips = lote.versoesZip || [];
    const ultima = zips[zips.length - 1];
    const anterior = registro.lotePublicado || null;
    const razao = Array.isArray(anterior && anterior.arquivos) ? [...anterior.arquivos] : [];
    const enviadosAntigos = Array.isArray(anterior && anterior.enviados) ? [...anterior.enviados] : [];
    const layoutAntigo = !!anterior && !Array.isArray(anterior.arquivos);
    const chavesAntigas = new Set(layoutAntigo && anterior.versao === zips.length ? enviadosAntigos : []);
    const pastaReq = pastaHomologacaoResposta(registro.cliente, registro.id, registro.consultor);
    const { bytes } = await fetchDocumentFile({
      id: `zip-${lote.id}-${ultima.versao}`,
      tipo: ultima.zipFileName,
      arquivo: {
        driveFileId: ultima.driveFileId || null,
        assetId: ultima.assetId || null,
        mimeType: "application/zip",
        nomeOriginal: ultima.zipFileName,
      },
    });
    const tarefas = [];
    const zipJaPublicado =
      razao.some((a) => a.grupo === "zip" && a.versaoZip === ultima.versao) ||
      (layoutAntigo && chavesAntigas.has(`zip:${ultima.zipFileName}`));
    if (!zipJaPublicado) {
      tarefas.push({
        grupo: "zip",
        caminho: `zip/v${ultima.versao}`,
        nome: ultima.versao > 1 ? nomeComVersaoLote(ultima.zipFileName, ultima.versao) : ultima.zipFileName,
        bytes,
        pasta: pastaReq,
      });
    }
    const zip = await window.JSZip.loadAsync(bytes);
    zip.forEach((caminho, entrada) => {
      if (entrada.dir) return;
      const partes = caminho.split("/").filter(Boolean);
      const nome = partes[partes.length - 1];
      if (!nome) return;
      const grupo = partes[0] === ZIP_PASTA_CLIENTE ? ZIP_PASTA_CLIENTE : ZIP_PASTA_GRUPOPRIMA;
      if (layoutAntigo && chavesAntigas.has(`doc:${caminho}`)) return; // já publicado no layout antigo
      tarefas.push({ grupo, caminho: `${grupo}/${nome}`, nome, entrada, pasta: `${pastaReq}/${grupo}` });
    });
    let falhas = 0;
    const novos = [];
    for (const t of tarefas) {
      try {
        const dados = t.bytes || (await t.entrada.async("uint8array"));
        const hash = await hashDeBytes(dados);
        if (t.grupo !== "zip" && razao.some((a) => a.grupo === t.grupo && a.hash === hash)) continue; // idêntico: já está na pasta
        const versoesDoNome = razao.filter((a) => a.grupo === t.grupo && a.caminho === t.caminho).length;
        const nomeDrive = t.grupo !== "zip" && versoesDoNome > 0 ? nomeComVersaoLote(t.nome, versoesDoNome + 1) : t.nome;
        const arquivo = new File([dados], nomeDrive, { type: mimePorExtensaoLote(nomeDrive) });
        const r = await tryPersistUploadedFile(arquivo, { pasta: t.pasta });
        if (r && r.ok && r.driveFileId) {
          razao.push({
            grupo: t.grupo,
            caminho: t.caminho,
            nome: nomeDrive,
            hash,
            tamanho: dados.length,
            driveFileId: r.driveFileId,
            versaoZip: ultima.versao,
            em: new Date().toISOString(),
          });
          novos.push(nomeDrive);
        } else falhas++;
      } catch (err) {
        falhas++;
      }
    }
    return {
      ok: true,
      loteId: lote.id,
      enviados: novos.length,
      falhas,
      documentos: novos,
      lotePublicado: {
        layout: 2,
        versao: zips.length,
        em: new Date().toISOString(),
        enviados: enviadosAntigos,
        arquivos: razao,
        completo: falhas === 0,
        pasta: pastaReq,
      },
    };
  } catch (e) {
    return { ...base, motivo: "erro", erro: e && e.message };
  } finally {
    publicandoLotesSessao.delete(lote.id);
  }
}
/** publicarLoteConcluidoNaPasta: caminho da conclusão manual na Homologação.
 *  Lê o lote, copia os arquivos e devolve o resultado por `onPublicado`. */
async function publicarLoteConcluidoNaPasta(registro, usuarioNome, onPublicado, onNotify) {
  try {
    const db = await getDb().catch(() => null);
    if (!db) return;
    const snap = await db.collection("batch_document_submissions").get();
    const d = snap.docs.find((x) => x.id === registro.loteId);
    const lote = d ? { id: d.id, ...d.data() } : null;
    if (!lote || !publicacaoLotePendente(registro, lote)) return;
    const pub = await publicarLoteNaPastaDrive(registro, lote);
    if (!pub.lotePublicado) return;
    onPublicado?.(registro.id, pub.lotePublicado, pub.enviados > 0 ? eventoPublicacaoLote(usuarioNome, pub) : null);
    if (pub.enviados > 0) {
      logDocumentAction("publicou_lote_pasta_drive_homologacao", {
        cliente: registro.cliente,
        arquivos: pub.enviados,
        versaoZip: pub.lotePublicado.versao,
        lote: registro.loteId,
      });
      onNotify?.(`Documentações de "${registro.cliente}" copiadas para a pasta de resposta do Drive.`, "info");
    }
  } catch (e) {}
}
function eventoPublicacaoLote(usuario, pub) {
  return {
    at: new Date().toISOString(),
    usuario: usuario || "Usuário do portal",
    evento: "lote_publicado_drive",
    arquivos: pub.enviados,
    falhas: pub.falhas,
    // Registro do que entrou na pasta: quais arquivos, de qual versão do ZIP e de qual solicitação em lote.
    ...(pub.lotePublicado ? { versaoZip: pub.lotePublicado.versao, pasta: pub.lotePublicado.pasta } : {}),
    ...(pub.loteId ? { loteId: pub.loteId } : {}),
    ...(pub.documentos && pub.documentos.length > 0 ? { documentos: pub.documentos.slice(0, 40) } : {}),
  };
}
/** sincronizarLoteInterno: sincroniza o registro e copia as documentações do lote
 *  (ZIP gerado) para a pasta de resposta do Drive — em qualquer status da
 *  solicitação, exceto cancelada — sempre que houver versão nova a publicar. */
async function sincronizarLoteInterno(lote, companies, ctx) {
  const r = await sincronizarLoteBase(lote, companies, ctx);
  try {
    if (r && r.ok && r.registro && publicacaoLotePendente(r.registro, lote)) {
      const pub = await publicarLoteNaPastaDrive(r.registro, lote);
      if (pub.lotePublicado) {
        const db = await getDb().catch(() => null);
        if (db) {
          const usuario = (ctx && ctx.usuario) || "Usuário do portal";
          const novo = {
            ...r.registro,
            lotePublicado: pub.lotePublicado,
            ...(pub.enviados > 0
              ? { historico: [...(r.registro.historico || []), eventoPublicacaoLote(usuario, pub)] }
              : {}),
          };
          await db.collection("homologacoes").doc(r.registro.id).set(novo);
          if (pub.enviados > 0) {
            logDocumentAction("publicou_lote_pasta_drive_homologacao", {
              cliente: lote.cliente,
              arquivos: pub.enviados,
              versaoZip: pub.lotePublicado.versao,
              lote: lote.id,
            });
          }
          return { ...r, registro: novo };
        }
      }
    }
  } catch (e) {}
  return r;
}
async function sincronizarLoteBase(lote, companies, ctx) {
  if (!lote || !loteGeraHomologacao(lote.tipoSolicitacao)) return { ok: false, motivo: "sem_tipo" };
  if (lote.homologacaoDesvinculada || lotesDesvinculadosSessao.has(lote.id)) return { ok: false, motivo: "desvinculado" };
  const db = await getDb().catch(() => null);
  if (!db) return { ok: false, motivo: "sem_db" };
  const hid = homologacaoIdDoLote(lote.id);
  let existente = null;
  try {
    const snap = await db.collection("homologacoes").get();
    const d = snap.docs.find((x) => x.id === hid);
    existente = d ? d.data() : null;
  } catch (e) {
    return { ok: false, motivo: "falha_leitura" };
  }
  const agora = new Date().toISOString();
  const usuario = ctx.usuario || lote.usuarioSolicitante?.nome || "Usuário do portal";
  const resumo = resumoDoLote(lote);
  const arquivosPre = mesclarArquivosPreenchimento(lote.arquivosCliente, existente ? existente.arquivosPreenchimento : null);
  // Texto escrito no Envio em Lote -> campo "Texto de resposta" da Homologação. Se a pessoa já editou o
  // campo na Homologação (difere da última cópia vinda do lote), a edição é preservada.
  const textoLote = informacoesClienteDoLote(lote).trim();
  const statusMapeado = statusHomologacaoDoLote(lote.status, arquivosPre.length > 0);
  const ehAtu = lote.tipoSolicitacao === "atualizacao";
  let registro;
  let eventoAuditoria = null;
  if (!existente) {
    const porId = new Map((companies || []).map((c) => [c.id, c]));
    const bases = (lote.baseIds || []).map((id) => homologacaoBaseDaCompany(porId.get(id), companies)).filter(Boolean);
    const nomes = (lote.documentacoesSolicitadas || []).map((it) => it.nome).filter(Boolean);
    const listaTxt = nomes.slice(0, 25).join("; ") + (nomes.length > 25 ? `; … (+${nomes.length - 25})` : "");
    const consultorLote = { nome: lote.usuarioSolicitante?.nome || usuario, email: lote.usuarioSolicitante?.email || "" };
    const pastaDriveLote = await garantirPastaDriveHomologacao(lote.cliente, consultorLote);
    registro = {
      id: hid,
      fluxo: lote.tipoSolicitacao,
      ...(ehAtu ? { clienteOrigemId: lote.clienteOrigemId || null, tipoAtualizacao: "Atualização de documentação" } : {}),
      loteId: lote.id,
      origem: "envio_lote",
      consultor: { nome: lote.usuarioSolicitante?.nome || usuario, email: lote.usuarioSolicitante?.email || "" },
      dataSolicitacao: lote.criadoEm || agora,
      cliente: lote.cliente,
      prazoRetorno: "",
      bases,
      formatoEnvio: "consultor",
      emailCliente: null,
      emailsCopia: [],
      acessoPlataforma: null,
      observacoes:
        "Registrada automaticamente a partir do Envio de Documentações em Lote." +
        (listaTxt ? ` Documentações solicitadas: ${listaTxt}.` : ""),
      anexos: [],
      status: statusMapeado,
      linkHomologacao: pastaDriveLote.ok ? pastaDriveLote.link : "",
      dataConclusao: statusMapeado === "concluida" ? lote.concluidoEm || agora : null,
      loteStatus: lote.status,
      loteResumo: resumo,
      arquivosPreenchimento: arquivosPre,
      textoResposta: textoLote,
      textoRespostaLote: textoLote,
      historico: [
        { at: lote.criadoEm || agora, usuario: lote.usuarioSolicitante?.nome || usuario, evento: "criada", de: null, para: statusMapeado, origem: "envio_lote" },
      ],
    };
    eventoAuditoria = "registrou_lote_em_homologacao";
  } else {
    const mudouResumo = JSON.stringify(existente.loteResumo || null) !== JSON.stringify(resumo);
    const mudouStatusLote = existente.loteStatus !== lote.status;
    registro = { ...existente };
    const mudouArquivos = JSON.stringify(existente.arquivosPreenchimento || []) !== JSON.stringify(arquivosPre);
    const patchTexto = patchTextoRespostaDoLote(existente, lote);
    const mudouTexto = !!patchTexto;
    let mudou = mudouResumo || mudouStatusLote || mudouArquivos || mudouTexto;
    if (patchTexto) Object.assign(registro, patchTexto);
    const ultimoEvStatus = [...(existente.historico || [])].reverse().find((ev) => ev.evento === "status_alterado" || ev.evento === "criada");
    // Só reabre uma homologação já "concluída" por causa dos arquivos quando
    // a conclusão foi automática (envio em lote) — nunca uma conclusão manual.
    const bloqueiaPorConclusaoManual =
      !mudouStatusLote && existente.status === "concluida" && !(ultimoEvStatus && ultimoEvStatus.origem === "envio_lote");
    if (
      (mudouStatusLote || mudouArquivos) &&
      !bloqueiaPorConclusaoManual &&
      existente.status !== "cancelada" &&
      statusMapeado !== existente.status
    ) {
      registro.status = statusMapeado;
      registro.dataConclusao = statusMapeado === "concluida" ? lote.concluidoEm || agora : null;
      registro.historico = [
        ...(existente.historico || []),
        {
          at: agora,
          usuario,
          evento: "status_alterado",
          de: existente.status,
          para: statusMapeado,
          origem: "envio_lote",
          ...(arquivosPre.length > 0 && lote.status === "concluido" ? { motivo: "arquivos_para_preencher" } : {}),
        },
      ];
      eventoAuditoria = "sincronizou_status_lote_homologacao";
    }
    registro.arquivosPreenchimento = arquivosPre;
    if (!mudou) return { ok: true, criado: false, registro: existente };
    registro.loteStatus = lote.status;
    registro.loteResumo = resumo;
  }
  try {
    await db.collection("homologacoes").doc(hid).set(registro);
  } catch (e) {
    return { ok: false, motivo: "falha_gravacao" };
  }
  if (eventoAuditoria) {
    logDocumentAction(eventoAuditoria, {
      cliente: lote.cliente,
      tipo: LOTE_TIPOS_SOLICITACAO[lote.tipoSolicitacao]?.label,
      homologacao: hid,
      ...(existente ? { de: existente.status, para: registro.status } : {}),
    });
  }
  return { ok: true, criado: !existente, registro };
}
/** Homologação vinculada foi excluída na própria Homologação: o lote passa a
 *  "desvinculado" (não é recriada sozinha ao reabrir o lote). */
async function desvincularLoteDaHomologacao(loteId) {
  lotesDesvinculadosSessao.add(loteId);
  try {
    const db = await getDb();
    if (!db) return;
    const snap = await db.collection("batch_document_submissions").get();
    const d = snap.docs.find((x) => x.id === loteId);
    if (!d) return;
    await db
      .collection("batch_document_submissions")
      .doc(loteId)
      .set({ ...d.data(), homologacaoDesvinculada: true, homologacaoDesvinculadaEm: new Date().toISOString() });
    logDocumentAction("desvinculou_lote_homologacao", { cliente: d.data().cliente });
  } catch (e) {}
}
/** Lote excluído: leva junto o acompanhamento vinculado (sem órfãos). */
async function excluirHomologacaoDoLote(loteId) {
  lotesDesvinculadosSessao.add(loteId);
  try {
    const db = await getDb();
    if (!db) return;
    await db.collection("homologacoes").doc(homologacaoIdDoLote(loteId)).delete();
  } catch (e) {}
}
function LoteTipoTag({ tipo }) {
  const meta = LOTE_TIPOS_SOLICITACAO[tipo];
  if (!meta) return null;
  return React.createElement("span", { className: "lote-tipo-tag lote-tipo-tag-" + tipo }, meta.curto);
}
/** LoteHomologacaoCard: dentro do detalhe do lote — mostra/recupera o registro
 *  vinculado (idempotente) ou permite classificar um lote antigo. */
function LoteHomologacaoCard({ item, companies, onUpdate, onAbrir, currentUser }) {
  const h = React.createElement;
  const [reg, setReg] = useState(null);
  const [clientes, setClientes] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [tentativa, setTentativa] = useState(0);
  const [escolhendoAtu, setEscolhendoAtu] = useState(false);
  const [clienteSel, setClienteSel] = useState("");
  const [erro, setErro] = useState(null);
  const podeAbrir = can(currentUser, "homologacoes");
  const ehColeta = item.tipoSolicitacao === "coleta";
  const resumo = resumoDoLote(item);
  const assinatura = [item.tipoSolicitacao || "", item.homologacaoDesvinculada ? 1 : 0, item.status, resumo.itensBase, resumo.resolvidos, resumo.anexos, arquivosClienteReais(item.arquivosCliente).length, assinaturaTexto(informacoesClienteDoLote(item)), (item.versoesZip || []).length, tentativa].join("|");
  useEffect(() => {
    let cancel = false;
    if (ehColeta) {
      setCarregando(false);
      return;
    }
    setCarregando(true);
    (async () => {
      const db = await getDb().catch(() => null);
      let lista = [];
      if (db) {
        try {
          const snap = await db.collection("homologacoes").get();
          lista = snap.docs.map((d) => d.data());
        } catch (e) {}
      }
      if (cancel) return;
      setClientes(clientesHomologadosDe(lista.filter((d) => registroVisivelAoUsuario(d.consultor, currentUser))));
      if (loteGeraHomologacao(item.tipoSolicitacao) && !item.homologacaoDesvinculada) {
        const r = await sincronizarLoteComHomologacao(item, companies, { usuario: currentUser?.nome });
        if (!cancel) setReg(r.ok ? r.registro : lista.find((x) => x.id === homologacaoIdDoLote(item.id)) || null);
      } else if (!cancel) {
        setReg(null);
      }
      if (!cancel) setCarregando(false);
    })();
    return () => {
      cancel = true;
    };
  }, [assinatura]);
  function classificar(tipo) {
    setErro(null);
    if (tipo === "coleta") {
      onUpdate({ tipoSolicitacao: "coleta", homologacaoDesvinculada: false });
    } else if (tipo === "atualizacao") {
      const origem = clientes.find((c) => c.id === clienteSel);
      if (!origem) return setErro("Selecione o cliente já cadastrado.");
      lotesDesvinculadosSessao.delete(item.id);
      onUpdate({ tipoSolicitacao: "atualizacao", clienteOrigemId: origem.id, homologacaoId: homologacaoIdDoLote(item.id), homologacaoDesvinculada: false });
    } else {
      lotesDesvinculadosSessao.delete(item.id);
      onUpdate({ tipoSolicitacao: "homologacao", homologacaoId: homologacaoIdDoLote(item.id), homologacaoDesvinculada: false });
    }
    logDocumentAction("classificou_solicitacao_lote", { cliente: item.cliente, tipo: LOTE_TIPOS_SOLICITACAO[tipo].label });
  }
  function registrarNovamente() {
    lotesDesvinculadosSessao.delete(item.id);
    onUpdate({ homologacaoDesvinculada: false });
  }
  const titulo = h(
    "div",
    { className: "integ-card-head" },
    ehColeta ? h(FolderArchive, { size: 15 }) : h(UserPlus, { size: 15 }),
    h("span", null, ehColeta ? "Lote de Documentos" : "Acompanhamento em Homologação"),
  );
  let corpo;
  if (ehColeta) {
    corpo = h("p", { className: "integ-card-text" }, "Lote de Documentos: esta solicitação fica registrada somente aqui, não gera registro nas abas Homologação ou Atualização de Homologação e não entra nos indicadores delas.");
  } else if (!item.tipoSolicitacao) {
    corpo = h(
      "div",
      null,
      h("p", { className: "integ-card-text" }, "Esta solicitação foi criada antes da integração e ainda não está classificada. Classifique para definir a finalidade (as demais funções não mudam)."),
      escolhendoAtu
        ? h(
            "div",
            { className: "integ-card-row" },
            h(
              "select",
              { value: clienteSel, onChange: (e) => setClienteSel(e.target.value), "aria-label": "Cliente já cadastrado" },
              h("option", { value: "" }, clientes.length ? "Selecione o cliente já cadastrado..." : "Nenhum cliente com homologação cadastrada"),
              clientes.map((c) => h("option", { key: c.id, value: c.id }, c.nome + " — " + (HOMOLOGACAO_STATUS_META[c.status]?.label || c.status))),
            ),
            h("button", { type: "button", className: "doc-download-btn", onClick: () => classificar("atualizacao") }, "Confirmar"),
            h("button", { type: "button", className: "filters-clear-btn", style: { flex: "none" }, onClick: () => setEscolhendoAtu(false) }, "Cancelar"),
          )
        : h(
            "div",
            { className: "integ-card-row" },
            h("button", { type: "button", className: "doc-view-btn", onClick: () => classificar("homologacao") }, "Classificar como Homologação"),
            h("button", { type: "button", className: "doc-view-btn", onClick: () => setEscolhendoAtu(true) }, "Classificar como Atualização de Homologação"),
            h("button", { type: "button", className: "doc-view-btn", onClick: () => classificar("coleta") }, "Classificar como Lote de Documentos (sem Homologação)"),
          ),
      erro && h("p", { className: "integ-card-erro" }, erro),
    );
  } else if (item.homologacaoDesvinculada) {
    corpo = h(
      "div",
      null,
      h("p", { className: "integ-card-text" }, "O registro desta solicitação na área de Homologação foi removido. Ela segue funcionando normalmente aqui."),
      h("div", { className: "integ-card-row" }, h("button", { type: "button", className: "doc-view-btn", onClick: registrarNovamente }, "Registrar novamente em Homologação")),
    );
  } else if (reg) {
    const aba = LOTE_TIPOS_SOLICITACAO[item.tipoSolicitacao].label;
    corpo = h(
      "div",
      null,
      h(
        "div",
        { className: "integ-card-line" },
        h(LoteTipoTag, { tipo: item.tipoSolicitacao }),
        h("span", { className: "integ-card-text" }, `Registrada na aba "${aba}" · status comercial:`),
        h(HomologacaoStatusBadge, { status: reg.status }),
        podeAbrir &&
          h(
            "button",
            { type: "button", className: "link-btn integ-card-link", onClick: () => onAbrir && onAbrir(reg.id, reg.fluxo || item.tipoSolicitacao) },
            "Abrir em Homologação ",
            h(ChevronRight, { size: 13 }),
          ),
      ),
      h("p", { className: "integ-card-hint" }, "O status comercial acompanha este envio automaticamente. Cancelamentos feitos na Homologação não alteram o envio em lote."),
    );
  } else if (carregando) {
    corpo = h("p", { className: "integ-card-text" }, h(Loader2, { size: 13, className: "spin" }), " Verificando o vínculo com Homologação...");
  } else {
    corpo = h(
      "div",
      null,
      h("p", { className: "integ-card-text" }, "Não foi possível confirmar o registro em Homologação agora."),
      h("div", { className: "integ-card-row" }, h("button", { type: "button", className: "doc-view-btn", onClick: () => setTentativa((t) => t + 1) }, "Tentar novamente")),
    );
  }
  return h("section", { className: "section-block integ-card" }, titulo, corpo);
}
/** HomologacaoLoteCard: no detalhe da Homologação — mostra o resumo do envio
 *  em lote vinculado e leva até ele. */
function HomologacaoLoteCard({ homolog, onAbrirLote, currentUser }) {
  const h = React.createElement;
  if (!homolog || !homolog.loteId) return null;
  const r = homolog.loteResumo || {};
  const podeAbrir = can(currentUser, "envioLote");
  return h(
    "section",
    { className: "section-block integ-card" },
    h("div", { className: "integ-card-head" }, h(FolderArchive, { size: 15 }), h("span", null, "Envio de Documentações em Lote vinculado")),
    h(
      "div",
      { className: "integ-card-line" },
      h("span", { className: "integ-card-text" }, "Status do envio:"),
      h(LoteStatusBadge, { status: homolog.loteStatus || "pendente" }),
      h(
        "span",
        { className: "integ-card-text" },
        `${r.documentacoes ?? 0} documentação(ões) · ${r.resolvidos ?? 0} de ${r.itensBase ?? 0} item(ns) por base resolvido(s) · ${r.anexos ?? 0} arquivo(s) recebido(s)`,
      ),
      podeAbrir &&
        h(
          "button",
          { type: "button", className: "link-btn integ-card-link", onClick: () => onAbrirLote && onAbrirLote(homolog.loteId) },
          "Abrir solicitação em lote ",
          h(ChevronRight, { size: 13 }),
        ),
    ),
    h("p", { className: "integ-card-hint" }, "Documentos, pendências, ZIP e histórico documental ficam no envio em lote; o status desta homologação acompanha esse processo."),
    homolog.lotePublicado &&
      Array.isArray(homolog.lotePublicado.arquivos) &&
      homolog.lotePublicado.arquivos.length > 0 &&
      h(
        "p",
        { className: "integ-card-hint" },
        `Pasta de resposta no Drive: ${homolog.lotePublicado.arquivos.length} arquivo(s) publicado(s) do envio em lote (ZIP versão ${homolog.lotePublicado.versao})${homolog.lotePublicado.completo ? "" : " — publicação parcial, será concluída automaticamente"}.`,
      ),
  );
}
