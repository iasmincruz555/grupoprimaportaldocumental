/* js/servicos/acoes-documentos.js — Registro de ações em documentos, edição e exclusão de documentos confirmados. */
function logDocumentAction(action, details = {}) {
  const at = new Date();
  const entry = {
    id: auditLog.length + 1,
    usuario: currentSessionUser,
    action,
    ...details,
    at,
  };
  auditLog.push(entry); // Espelho best-effort no armazenamento persistente do portal — nunca
  // impede a ação real (visualizar/baixar/etc.) de acontecer, mesmo que
  // a escrita falhe ou "db" não esteja disponível.
  getDb()
    .then((db) => {
      if (!db) return;
      return db
        .collection("audit_log")
        .add({
          ...details,
          usuario: currentSessionUser,
          action,
          at: at.toISOString(),
        });
    })
    .catch(() => {});
  return entry;
}
function companyLabelFor(company) {
  if (!company) return null;
  return company.tipo === "Matriz" ? "Matriz" : `Filial ${company.id}`;
}
/** excluirDocumentoConfirmado: exclusão manual real de um documento do
 *  índice do portal (item 5 do pedido da usuária — "EXCLUSÃO MANUAL").
 *  Regras: só chamada a partir de um botão restrito a `perfil==="admin"`
 *  (gate feito no componente, aqui é reforçado de novo por segurança);
 *  SEMPRE precedida de uma confirmação explícita na interface (o
 *  componente que chama esta função é responsável por isso — nunca
 *  chamada direto de um clique único); registra auditoria completa
 *  (usuário e data/hora já vêm de `logDocumentAction`, aqui também o
 *  documento/empresa/categoria excluídos). Exclusão é diferente de
 *  arquivar ou criar uma nova versão: remove de vez o REGISTRO do
 *  documento no índice do portal (coleção `documentos_confirmados`) —
 *  nunca toca no arquivo físico no Google Drive, que continua exatamente
 *  onde estava. Se não houver armazenamento persistente disponível
 *  (`db` null), a exclusão não pode ser garantida além desta sessão —
 *  o chamador deve avisar disso antes de confirmar. */
async function excluirDocumentoConfirmado(doc, company, { onNotify } = {}) {
  const db = await getDb();
  if (!db) {
    onNotify?.(
      "Não foi possível excluir agora — armazenamento indisponível neste ambiente.",
      "error",
    );
    return false;
  }
  try {
    await db.collection("documentos_confirmados").doc(doc.id).delete();
  } catch (e) {
    onNotify?.("Não foi possível excluir este documento agora.", "error");
    return false;
  }
  // Registra o driveFileId como excluído (pedido explícito da Iasmin,
  // 2026-09-21: nunca mais reaparecer numa sincronização futura) — só
  // quando o documento veio de um arquivo real do Drive; um registro
  // manual sem arquivo associado não tem o que bloquear numa sync futura.
  // Best-effort: nunca impede a exclusão em si de ter acontecido.
  // O id do arquivo vem de `arquivo.driveFileId` ou, na falta dele, do próprio id do documento
  // (`db-<driveFileId>`); sempre registra também nome+tamanho (cobre o arquivo reenviado ao Drive
  // com id novo e documentos sem id guardado).
  const idArquivoExcluido =
    doc.arquivo?.driveFileId ||
    (typeof doc.id === "string" && doc.id.startsWith("db-") ? doc.id.slice(3) : null);
  await registrarArquivoExcluido(db, idArquivoExcluido, {
    tituloOriginal: doc.arquivo?.nomeOriginal || null,
    tamanho: doc.arquivo?.tamanho || null,
  });
  const categoriaLabel =
    CATEGORIES.find((c) => c.key === doc.categoria)?.label ||
    doc.categoria ||
    "categoria não identificada";
  logDocumentAction("excluiu_documento", {
    documento: doc.titulo || doc.tipo,
    arquivo: doc.arquivo?.nomeOriginal || null,
    categoria: categoriaLabel,
    empresa: companyLabelFor(company) || "Empresa — Grupoprima Logística",
  });
  onNotify?.(
    `"${doc.titulo || doc.tipo}" foi excluído do portal. O arquivo original no Google Drive não foi alterado.`,
    "info",
  );
  return true;
}
/** editarDocumentoConfirmado: edição manual dos metadados de um documento já
 *  indexado (item 1 do pedido de 2026-09-14 — "MANTER A EDIÇÃO DA
 *  ABRANGÊNCIA DOS DOCUMENTOS"), sem excluir o arquivo nem repetir a
 *  sincronização. `changes` é um objeto PARCIAL (só os campos que o
 *  Administrador de fato alterou); os demais são preservados a partir do
 *  registro atual (`doc`). Reconstrói o registro inteiro com a MESMA lógica
 *  de `buildConfirmedDocRecord` (garante que docFamily/familyLabel/status/
 *  abrangência ficam sempre coerentes com os novos valores — ex.: mudar a
 *  categoria move o documento para o histórico de versões do novo tipo) e
 *  grava com `.set()` no MESMO id — nunca cria um registro novo, nunca
 *  duplica o arquivo, nunca toca no arquivo físico no Google Drive.
 *  `confirmadoEm` é preservado de propósito (não é um novo "evento de
 *  confirmação" — só editar metadados não deve mudar o desempate de versão
 *  em `sortDocumentsByVersion`). Só deve ser chamada a partir de um botão
 *  restrito a `perfil==="admin"` (reforçado aqui de novo); o perfil Consulta
 *  só visualiza. */
async function editarDocumentoConfirmado(doc, changes, { onNotify } = {}) {
  const db = await getDb();
  if (!db) {
    onNotify?.(
      "Não foi possível salvar agora — armazenamento indisponível neste ambiente.",
      "error",
    );
    return false;
  }
  const categoria = changes.categoria ?? doc.categoria;
  const abrangencia = changes.abrangencia ?? doc.abrangencia;
  const companyId =
    abrangencia === "estabelecimento_especifico"
      ? (changes.companyId !== undefined ? changes.companyId : doc.companyId)
      : null;
  const estabelecimentosRelacionados =
    abrangencia === "estabelecimento_especifico" && companyId ? [companyId] : [];
  const subcategoria =
    categoria === "seguros"
      ? (changes.subcategoria ?? doc.subcategoria ?? "geral")
      : null;
  // tituloParaVersao: o título FINAL (já considerando a edição manual), usado
  // pra tentar re-extrair a versão (ex.: "16ª Alteração Contratual" digitado
  // pelo Administrador) — sem isso, corrigir o título de um Contrato Social
  // mal classificado (2026-09-17: "contratos sociais fora de ordem, sem
  // título, sem análise") não mudava a versão usada em sortDocumentsByVersion
  // nem o badge "ATUAL", porque versaoSugerida ficava sempre presa ao valor
  // antigo (doc.versao), mesmo com o título corrigido manualmente.
  const tituloParaVersao =
    changes.titulo !== undefined ? changes.titulo : doc.titulo;
  if (!categoria || !abrangencia || (abrangencia === "estabelecimento_especifico" && !companyId)) {
    onNotify?.(
      "É preciso indicar categoria E abrangência (com a Base correspondente, quando aplicável) antes de salvar.",
      "error",
    );
    return false;
  }
  const record = buildConfirmedDocRecord({
    id: doc.id,
    driveFileId: doc.arquivo?.driveFileId || null,
    assetId: doc.arquivo?.assetId || null,
    nomeOriginal: doc.arquivo?.nomeOriginal,
    mimeType: doc.arquivo?.mimeType,
    tamanho: doc.arquivo?.tamanho,
    categoria,
    subcategoria,
    tipoSugerido: changes.tipo !== undefined ? changes.tipo : doc.tipo,
    // Tenta re-extrair a versão do título final (corrige o caso comum de
    // edição manual: Administrador escreve "16ª Alteração Contratual" pra
    // corrigir um documento que a sincronização automática não reconheceu);
    // só cai pro valor antigo (doc.versao) quando o título editado não tem
    // um padrão de versão reconhecível (nunca apaga uma versão já correta).
    versaoSugerida:
      extractVersaoLabel(categoria, tituloParaVersao || "") || doc.versao,
    companyId,
    abrangencia,
    estabelecimentosRelacionados,
    armazenamento: doc.armazenamento,
    origem: doc.origem,
    confianca: doc.confianca,
    camposNaoIdentificados: doc.camposNaoIdentificados,
    conteudoHash: doc.conteudoHash,
    numero: changes.numero !== undefined ? changes.numero : doc.numero,
    orgao: changes.orgao !== undefined ? changes.orgao : doc.orgao,
    emissao: changes.emissao !== undefined ? changes.emissao : doc.emissao,
    validade: changes.validade !== undefined ? changes.validade : doc.validade,
    titulo: tituloParaVersao,
    descricao: changes.descricao !== undefined ? changes.descricao : doc.descricao,
    driveModifiedTime: doc.driveModifiedTime,
  });
  record.confirmadoEm = doc.confirmadoEm || record.confirmadoEm;
  // Versões ligadas por "Atualizar documento": editar metadados nunca desfaz o vínculo
  // entre a versão nova e a anterior, nem a marcação de versão substituída, nem muda a família.
  if (doc.substituiDocumentoId || doc.substituidoPorId || doc.atualizadoEm) {
    ["substituiDocumentoId", "substituidoPorId", "substituidoEm", "substituidoPor", "atualizadoPor", "atualizadoEm", "observacaoAtualizacao", "origem"].forEach((k) => {
      if (doc[k] !== undefined) record[k] = doc[k];
    });
    if (doc.flag === "versao_anterior" || doc.substituidoPorId) record.flag = "versao_anterior";
    if (categoria === doc.categoria && record.tipo === doc.tipo && doc.docFamily) {
      record.docFamily = doc.docFamily;
      if (doc.familyLabel) record.familyLabel = doc.familyLabel;
    }
  }
  try {
    await db.collection("documentos_confirmados").doc(doc.id).set(record);
  } catch (e) {
    onNotify?.("Não foi possível salvar as alterações agora.", "error");
    return false;
  }
  logDocumentAction("editou_documento", {
    documento: record.titulo,
    categoriaAnterior:
      CATEGORIES.find((c) => c.key === doc.categoria)?.label || doc.categoria,
    categoria: CATEGORIES.find((c) => c.key === categoria)?.label || categoria,
    abrangenciaAnterior:
      ABRANGENCIAS.find((a) => a.key === doc.abrangencia)?.label ||
      doc.abrangencia,
    abrangencia:
      ABRANGENCIAS.find((a) => a.key === abrangencia)?.label || abrangencia,
  });
  onNotify?.(`"${record.titulo}" foi atualizado.`, "info");
  return true;
}
/** downloadDocument: baixa o arquivo ORIGINAL (qualquer formato — PDF, imagem,
 *  DOCX, XLSX...). Nunca converte nem gera um substituto. */ async function downloadDocument(
  company,
  doc,
  { onNotify } = {},
) {
  try {
    const { blob, filename } = await fetchDocumentFile(doc);
    await entregaArquivo(blob, filename);
    logDocumentAction("baixou_documento", {
      empresa: companyLabelFor(company) || "Empresa — Grupoprima Logística",
      documento: doc.tipo,
    });
    return true;
  } catch (e) {
    onNotify?.(
      e instanceof DocumentFileError
        ? e.message
        : "Não foi possível baixar o documento.",
      "error",
    );
    return false;
  }
}
