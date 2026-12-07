/* js/documentos/tipos-de-documento.js — Expressões e regras para identificar os tipos de documento. */
/* Alvará Sanitário e AVCB (Corpo de Bombeiros) são documentos PRÓPRIOS — nunca
 * entram no tipo genérico "Alvará de Localização e Funcionamento" (pedido da
 * Iasmin, 2026-10-08, com print: "alvara sanitario" trouxe também o AVBC).
 * Padrões sobre texto normalizado (sem acento, minúsculo). "avbc" é a grafia
 * invertida que aparece em documentos reais cadastrados. */
const RE_TEXTO_SANITARIO = /licen[c]a sanitari[ao]|vigilancia sanitaria|alvara sanitari[ao]|\bsanitari[ao]s?\b/;
const RE_TEXTO_BOMBEIROS = /\bavcb\b|\bavbc\b|\bclcb\b|bombeiros?|atestado de vistoria/;
/* RE_COMPROVANTE_BANCARIO (pedido da Iasmin, 2026-11-24): "Comprovante Bancário" ("comprovante
   bancário", "comprovante de dados bancários", "comprovante de conta bancária", "comprovante de
   dados do banco") é um tipo PRÓPRIO, diferente da Carta de Titularidade Bancária. Texto já
   normalizado (sem acento, minúsculo). A Carta ignora estas frases (ver abaixo), para um pedido
   nunca trazer o documento do outro. */
const RE_COMPROVANTE_BANCARIO =
  /comprovantes? (?:(?:de|do|da|dos|das) )?(?:dados? |conta |contas |informacoes? )?(?:(?:de|do|da) )?banc\w*/;
/* ---- Intenção + busca de documentos (preservado) ---- */ const DOC_TYPE_KEYWORDS =
  [
    {
      // IBAMA é sempre seu próprio tipo — nunca deve ser confundido com
      // "Licença Ambiental"/LO nem cair no balde genérico "Documento
      // Ambiental" (regra explícita da Iasmin em 2026-09-18: "ibama vai ser
      // sempre ibama"). Movido para o TOPO do array em 2026-09-21 (era só
      // "antes de Documento Ambiental", mas ficava DEPOIS de "Licenças e
      // Autorizações" — inclusive "Alvará de Localização e Funcionamento",
      // cujo regex `alvar[a]` é bem solto): um certificado real do IBAMA
      // que mencione "alvará" em qualquer trecho do conteúdo (ex.: exigindo
      // alvará municipal em conjunto) fazia `docTypeLabelFor` (primeiro
      // match do array) devolver "Alvará de Localização e Funcionamento"
      // em vez de IBAMA — bug relatado pela Iasmin ao incluir um novo
      // certificado real via Drive. `\bibama\b` é específico o bastante
      // (a palavra "ibama" não aparece por acaso em nenhum outro tipo de
      // documento da Grupoprima) para sempre vencer qualquer outro match,
      // então fica em primeiro lugar, sem risco de "roubar" um tipo que
      // deveria genuinamente vencer.
      key: "ambiental",
      label: "IBAMA",
      match: /\bibama\b/,
    },
    // "\bcnpj\b" sozinho foi removido daqui de propósito: quase todo
    // documento brasileiro imprime um CNPJ em algum lugar (é só um dado do
    // documento, não o TIPO dele) — usar a palavra isolada como sinal fazia
    // certidões/certificados que citam um CNPJ (ex.: CNDT, AVCB) serem
    // rotulados incorretamente como "Cartão CNPJ". Mantém apenas frases que
    // realmente indicam esse tipo específico de documento (mesmo critério já
    // usado em CATEGORY_ALIASES para a categoria "cadastral").
    {
      key: "cnpj",
      label: "Cartão CNPJ",
      // "comprovante de inscrição ESTADUAL/MUNICIPAL" (ex.: item "h) Comprovante de
      // inscrição estadual;" de um checklist de cliente) é Inscrição Estadual/
      // Municipal, NÃO Cartão CNPJ — só o "comprovante de inscrição no CNPJ"
      // (ou sem qualificador) é o cartão. Bug relatado pela Iasmin, 2026-10-27.
      match: /cart[a]o cnpj|comprovante de inscri[c]ao(?! (estadual|municipal|no cadastro de contribuinte|no cadastro estadual|no cadastro municipal))|situa[c]ao cadastral/,
    }, // Documentos societários deixaram de ser tratados todos genericamente como
    // "Contrato Social" (pedido explícito): cada subtipo tem seu próprio
    // rótulo. Ordem importa — os mais específicos vêm ANTES do "Contrato
    // Social" genérico, porque frases reais como "ALTERAÇÃO E CONSOLIDAÇÃO DO
    // CONTRATO SOCIAL" contêm as duas palavras "contrato social" e não devem
    // cair no rótulo genérico.
    { key: "contratos_sociais", label: "Distrato Social", match: /distrato/ },
    {
      key: "contratos_sociais",
      label: "Requerimento de Empresário",
      match: /requerimento de empresari/,
    },
    {
      key: "contratos_sociais",
      label: "Consolidação do Contrato Social",
      match: /consolida[c]ao( do contrato social)?/,
    },
    {
      key: "contratos_sociais",
      label: "Alteração Contratual",
      // Correção (pedido da Iasmin, 2026-09-17 — "contratos sociais sem
      // título"): a Grupoprima também nomeia alterações reais como "ACS"
      // (ex.: "23- ACS GLOBAL LOGISTICA"), às vezes sem a palavra
      // "alteração" por extenso — sem isso, essas alterações caíam como
      // "Tipo específico não identificado" (mesma causa raiz do
      // extractVersaoLabel, corrigida junto). Mesmo alcance de separadores
      // (espaço, "_", "-", ".", "°"/"ª"/"º"/"o"/"a") entre o número e a
      // palavra-chave.
      match:
        /altera[c]ao contratual|\d+\s*[oaºª°]?[\s_.-]*(altera[c]ao|acs)/,
    },
    { key: "contratos_sociais", label: "Contrato Social", match: /contrato social/ },
    { key: "contratos_sociais", label: "Estatuto Social", match: /estatuto/ },
    { key: "contratos_sociais", label: "Ata Societária", match: /\bata\b/ },
    { key: "contratos_sociais", label: "Procuração", match: /procura[c]ao/ },
    // Certidão Simplificada/Certificada da Junta Comercial (Iasmin, 2026-10-14: pedir
    // "certidão simplificada" ou "junta comercial" devolvia TODOS os contratos sociais).
    // É UM documento só; o pedido "junta comercial" avulso é tratado em detectRequestedTypes.
    { key: "contratos_sociais", label: "Certidão Simplificada", match: /certid\w*\s+(simplificada|certificada)/ }, // Fiscal e Tributária — CNDs por esfera, sempre com o nome específico
    // (nunca genérico "certidão"), para não colidir com outras certidões.
    // "certid\w* negativ\w*" (em vez do antigo "certidao negativa" fixo, só
    // singular) corrigido em 2026-09-21: uma checklist real da Iasmin
    // ("Certidões negativas federal, estadual, municipal...", no PLURAL)
    // não batia com NENHUM destes tipos — "certidao" normalizado
    // (certid-a-o) não é substring de "certidoes" normalizado
    // (certid-o-e-s), então o prefixo exigia singular exato. \w* aceita as
    // duas formas sem exigir lista de variações.
    // `key` corrigido de "fiscal_tributaria" (categoria antiga, dividida em
    // 2026-09-14 — ver comentário grande acima de CATEGORY_ALIASES) para
    // "certidoes_negativas" (categoria real de hoje) em 2026-09-28: até
    // então era só um rótulo morto (nada em CATEGORIES bate com
    // "fiscal_tributaria"), mascarado porque searchDocuments zerava
    // globalmente toda categoria pedida sempre que QUALQUER tipo específico
    // era reconhecido — sem olhar se as chaves batiam. Ajustar essa regra
    // pra ser por categoria (mesmo pedido de 2026-09-28, ver comentário em
    // searchDocuments) expôs o rótulo morto: um pedido por "CND FGTS"
    // (tipo, key correta agora) deixou de zerar a categoria
    // "certidoes_negativas" (que "cnd" também aciona sozinho), voltando a
    // trazer as 4 CNDs juntas — regressão real pega pela suíte de testes
    // antes de qualquer entrega. Mesma causa raiz corrigida também para
    // "Cartão CNPJ" (era "cadastral") e toda a família societária (era
    // "societaria", agora "contratos_sociais").
    {
      key: "certidoes_negativas",
      label: "CND Federal",
      // "regularidade fiscal"/"certidao conjunta" incorporados em 2026-09-21
      // (bug real relatado pela Iasmin: "CND Federal está escrita, temos
      // disponível e não foi enviada") — os 2 documentos federais REAIS já
      // indexados (Matriz e Filial 0007) foram confirmados com o tipo
      // "Certidão de Regularidade Fiscal", nunca literalmente "CND Federal"
      // — é o MESMO documento (a certidão conjunta PGFN/Receita Federal de
      // débitos federais), só com o nome que a própria Receita usa no
      // arquivo. Antes disso existia uma entrada SEPARADA com esse rótulo
      // (removida abaixo) — mantinha os dois como tipos diferentes por
      // engano, então um pedido por "CND Federal" nunca batia com o
      // documento real (que a classificação automática rotulava só como
      // "Certidão de Regularidade Fiscal"). Consolidado num único tipo aqui.
      match:
        /certid\w* negativ\w*.*(federal|receita federal)|cnd federal|regularidade fiscal|certidao conjunta/,
    },
    {
      key: "certidoes_negativas",
      label: "CND Estadual",
      match: /certid\w* negativ\w*.*estadual|cnd estadual|\bsefaz\b|\bicms\b/,
    },
    {
      key: "certidoes_negativas",
      label: "CND Municipal",
      match: /certid\w* negativ\w*.*municipal|cnd municipal/,
    },
    {
      // CND FGTS adicionada em 2026-09-21 (pedido explícito da Iasmin: uma
      // checklist listando "certidões negativas federal, estadual,
      // municipal, FGTS e trabalhista" pede 5 documentos diferentes, não
      // um só) — hoje nenhum documento real desse tipo foi indexado ainda
      // no portal (mesmo caso de ANTT/RNTRC, ver comentário abaixo), então
      // um pedido por ela aparece corretamente como "não localizado" até
      // que um real venha a ser sincronizado. Nome oficial mais comum é
      // "Certificado de Regularidade do FGTS" (CRF), daí o segundo ramo.
      key: "certidoes_negativas",
      label: "CND FGTS",
      match:
        /certid\w* negativ\w*.*fgts|cnd (do )?fgts|regularidade.*fgts|\bcrf\b.*fgts|fgts.*\bcrf\b/,
    },
    {
      key: "certidoes_negativas",
      // Rótulo mudado de "CNDT" para "CND Trabalhista" em 2026-09-22 (bug
      // real relatado pela Iasmin: pedir "CND trabalhista" reconhecia o
      // TIPO certo — a correção do dia anterior, logo acima, já resolvia
      // isso — mas a busca por documento (`d.tipo === t.label`) continuava
      // devolvendo "não localizei", porque o documento REAL já cadastrado
      // no portal para a Matriz tem `tipo` gravado literalmente como "CND
      // Trabalhista" (visível no card da categoria "Certidões Negativas"),
      // nunca a sigla "CNDT" sozinha — mesmíssima causa raiz já corrigida
      // pra CND Federal em 2026-09-21 ("os 2 documentos federais REAIS já
      // indexados [...] foram confirmados com o tipo 'Certidão de
      // Regularidade Fiscal', nunca literalmente 'CND Federal'"): o rótulo
      // usado aqui pro RECONHECIMENTO DO PEDIDO (o que a pessoa digita) não
      // é obrigado a ser igual ao texto que os documentos reais realmente
      // usam no campo `tipo` — e é ESSE segundo texto que decide se a busca
      // encontra alguma coisa. "CND Trabalhista" também é consistente com o
      // padrão "CND <esfera>" já usado pelos outros 4 tipos desta família
      // (Federal/Estadual/Municipal/FGTS), então passa a ser o rótulo
      // canônico — a sigla "CNDT" continua reconhecida normalmente no
      // PEDIDO (regex abaixo, inalterada) e também é aceita como sinônimo
      // na BUSCA (ver `TIPO_LABEL_SINONIMOS_LEGADOS`, searchDocuments/
      // matchChecklistItemToCompany), para nunca deixar de achar um
      // documento antigo que por acaso tenha sido gravado só como "CNDT".
      label: "CND Trabalhista",
      // "certid\w* negativ\w*.*trabalhista" adicionado em 2026-09-21: mesma
      // correção de plural acima, mas também cobre a forma curta usada em
      // listas ("...municipal, FGTS e trabalhista"), que antes só era
      // reconhecida citando a sigla "CNDT" ou o nome completo por extenso.
      // "cnd trabalhista" adicionado em 2026-09-22 (bug real relatado pela
      // Iasmin: pedir "CND trabalhista" — a mesma forma curta "CND
      // <esfera>" já usada pra Federal/Estadual/Municipal/FGTS — não batia
      // com NENHUM tipo específico, porque "certid\w*" acima exige o
      // prefixo "certid...", nunca a sigla curta "cnd". Sem nenhum tipo
      // específico reconhecido, o pedido caía só no alias de CATEGORIA
      // "certidoes_negativas" (que reconhece `\bcnd\b` sozinho), trazendo
      // TODAS as certidões negativas da base junto — nunca só a Trabalhista
      // pedida. Mesmo padrão "cnd <esfera>" já usado pelos outros 4 tipos
      // (ver CND Federal/Estadual/Municipal/FGTS acima) agora replicado aqui.
      match:
        /\bcndt\b|certid\w* negativ\w* de debitos trabalhistas|certid\w* negativ\w*.*trabalhista|cnd trabalhista/,
    },
    {
      // CND Falência adicionada em 2026-09-30 (bug real relatado pela
      // Iasmin: pedir "CND Municipal, CND estadual, CND falência e
      // contrato social" numa linha só não reconhecia "CND falência" —
      // não existia NENHUMA entrada pra esse tipo no dicionário, então
      // `detectRequestedTypes` nunca podia encontrá-lo, independente de
      // como a linha fosse escrita. Mesmo padrão "CND <esfera>" já usado
      // pelos outros 5 tipos desta família (Federal/Estadual/Municipal/
      // FGTS/Trabalhista, ver acima). Hoje nenhum documento real desse
      // tipo foi indexado ainda no portal (mesmo caso de CND FGTS acima),
      // então um pedido por ela aparece corretamente como "não localizado"
      // até que um real venha a ser sincronizado.
      key: "certidoes_negativas",
      label: "CND Falência",
      match: /certid\w* negativ\w*.*falenc\w*|cnd (de )?falenc\w*/,
    },
    // Licenças e Autorizações — tipo específico dentro da categoria (regra
    // explícita: AFE não é uma categoria própria, é um TIPO aqui dentro).
    {
      key: "licencas_autorizacoes",
      label: "AFE",
      match: /\bafe\b|autorizacao de funcionamento especial/,
    },
    {
      // ANTT/RNTRC — recategorizado em 2026-09-21 (pedido explícito da
      // Iasmin) de "Licenças e Autorizações" para "Planos, Procedimentos e
      // Manuais": é onde os dois documentos REAIS já indexados hoje de
      // fato vivem (confirmado ao vivo em produção antes desta mudança —
      // quando este tipo foi criado em 2026-09-18 ainda não havia nenhum
      // documento real, só a Camada 2 pronta pra reconhecer o termo).
      // Também deixou de ser um tipo só: agora são DOIS ("ANTT, que pode
      // ser ANTT ou RNTRC" continua valendo pros dois) — o extrato normal
      // e a variante "Relação de Frotas", pedido explícito, 2026-09-21:
      // "Caso peça só ANTT/RNTRC você manda esse normal. Caso fale
      // relação de frotas, ou 'com frotas' você manda o outro." Ajustado no
      // mesmo dia após a Iasmin reportar que "Extrato do RNTRC com relação
      // de veículos" ainda caía no tipo normal: "veículos"/"placas" são
      // sinônimos reais que ela usa pra pedir a mesma variante (a lista de
      // veículos/frota vinculada ao RNTRC), não só a palavra "frota(s)"
      // literal — por isso o match cobre as duas palavras. Esta entrada (a
      // variante mais específica) vem ANTES da genérica "ANTT/RNTRC" logo
      // abaixo, e a genérica exclui explicitamente qualquer menção a
      // "frota(s)"/"veiculo(s)" no próprio match — nunca as duas batendo
      // juntas na mesma pergunta/linha.
      key: "planos_procedimentos_manuais",
      label: "ANTT/RNTRC - Relação de Frotas",
      match: /relacao de (frotas?|veiculos?|placas?)|com (frotas?|veiculos?)/,
    },
    {
      key: "planos_procedimentos_manuais",
      label: "ANTT/RNTRC",
      match: {
        test: (t) =>
          /\bantt\b|\brntrc\b/.test(t) &&
          !/\bfrotas?\b|\bveiculos?\b|relacao de placas?/.test(t),
      },
    },
    {
      key: "licencas_autorizacoes",
      // "alvara sanitario" adicionado em 2026-09-17 (pedido explícito da
      // Iasmin, a partir da planilha de controle real de documentação):
      // é o mesmo documento que "Licença Sanitária", só um sinônimo comum
      // usado por clientes/consultores — nunca deve cair como "não
      // identificado" só por não repetir a palavra exata "licença".
      label: "Licença Sanitária",
      match: /licen[c]a sanitari[ao]|vigilancia sanitaria|alvara sanitari[ao]|\bsanitari[ao]s?\b/,
    },
    {
      key: "licencas_autorizacoes",
      // "inscricao municipal" removido daqui em 2026-09-17: virou um tipo
      // próprio ("Inscrição Municipal", abaixo) — deixava de bater com ele
      // porque esta entrada vem antes no array e "ganhava" o match.
      label: "Alvará de Localização e Funcionamento",
      // 2026-10-08: o genérico NUNCA cobre Alvará Sanitário nem AVCB/Corpo de
      // Bombeiros ("alvará sanitário", "alvará bombeiros"...) — são tipos
      // próprios, reconhecidos só pelos seus nomes.
      match: {
        test: (t) =>
          /alvar[a]|localiza[c]ao e funcionamento/.test(t) &&
          !RE_TEXTO_SANITARIO.test(t) &&
          !RE_TEXTO_BOMBEIROS.test(t),
      },
    },
    {
      key: "licencas_autorizacoes",
      // "\bclf\b" adicionado em 2026-09-17: sigla real usada nos arquivos
      // da própria Iasmin para este documento ("Certificado de Licença de
      // Funcionamento — CLF", Polícia Federal/SIPROQUIM).
      label: "Licença de Funcionamento",
      match: /licen[c]a de funcionamento|\bclf\b/,
    }, // Inscrições — tipos específicos (2026-09-17, a partir da planilha real
    // de documentação: até então só existia reconhecimento por CATEGORIA
    // "inscricoes", sem distinguir Estadual de Municipal — um item de
    // checklist pedindo só "inscrição estadual" batia com o grupo inteiro
    // da categoria, incluindo a municipal junto).
    {
      key: "inscricoes",
      label: "Inscrição Estadual",
      match: /inscri[c]ao estadual|cadastro de contribuinte/,
    },
    {
      key: "inscricoes",
      label: "Inscrição Municipal",
      match: /inscri[c]ao municipal|ficha cadastral do mobiliario/,
    }, // Contratos (com clientes/fornecedores) — distinto de "Contratos Sociais"
    // (categoria societária); exige termos que indicam instrumento comercial.
    {
      key: "contratos",
      label: "Contrato de Prestação de Serviços",
      match: /contrato de presta[c]ao de servi[c]os/,
    },
    {
      key: "contratos",
      label: "Aditivo Contratual",
      match: /aditivo( contratual)?/,
    },
    {
      key: "contratos",
      label: "Termo de Contrato",
      match: /termo de (contrato|compromisso|acordo)/,
    }, // Seguros — RCTR-C e RC-DC adicionados em 2026-09-17 (pedido explícito
    // da Iasmin: "SEGUROS RCDC e SEGUROS RCTRC são seguros diferentes"), com
    // prioridade sobre a "Apólice" genérica abaixo (entram antes no array)
    // — sem isso, um pedido citando a sigla específica ainda cairia no tipo
    // genérico "Apólice", que hoje mistura as duas num histórico só e, pior,
    // um pedido de "seguro" só entregava UMA das duas (a mais recente),
    // descartando a outra sem avisar.
    {
      key: "seguros",
      label: "Apólice RCTR-C",
      match: /rctr[\s-]?c/,
    },
    {
      key: "seguros",
      label: "Apólice RC-DC",
      // "f?" opcional adicionado em 2026-09-21 (pedido explícito da Iasmin,
      // citando "Apólices RCTR-C e RCF-DC vigentes"): "RCF-DC" é a mesma
      // apólice de RC-DC (Responsabilidade Civil — Desvio de Carga), só
      // escrita com o "F" extra — sem isso, essa variação de grafia caía
      // como "tipo não identificado".
      match: /rc[\s-]?f?[\s-]?dc/,
    },
    {
      key: "seguros",
      label: "Apólice RC-V",
      // 2026-10-15 (Iasmin): RC-V (Responsabilidade Civil de Veículos) passa a ser a 3ª apólice
      // principal da Grupoprima, junto com RCTR-C e RC-DC. Grafias: "RC-V", "RC V", "RCV", "RCF-V".
      match: /\brc[\s-]?f?[\s-]?v\b|responsabilidade civil (facultativa )?(de |dos |do )?veiculos?/,
    },
    { key: "seguros", label: "Apólice", match: /ap[oó]lice/ },
    { key: "seguros", label: "Endosso", match: /endosso/ },
    {
      key: "seguros",
      label: "Certificado de Seguro",
      match: /certificado de seguro/,
    },
    {
      key: "seguros",
      label: "Condições Particulares",
      match: /condi[c]oes particulares/,
    }, // Segurança, Qualidade e Compliance
    {
      key: "seguranca_qualidade_compliance",
      label: "AVCB",
      // 2026-10-08 (Iasmin): AVCB também por "avbc", "bombeiros", "corpo de
      // bombeiros", "alvará (do corpo de) bombeiros", "licença bombeiros/avcb".
      match: /\bavcb\b|\bavbc\b|\bclcb\b|bombeiros?|atestado de vistoria/,
    },
    {
      key: "seguranca_qualidade_compliance",
      // "certificado de qualidade" adicionado em 2026-09-18 (pedido
      // explícito da Iasmin) — sinônimo real usado por clientes/consultores
      // pro SASSMAQ. "certificacao...qualidade/iso" e "\biso\b" soltos
      // incorporados em 2026-09-22 (pedido explícito da Iasmin: "caso
      // peçam qualquer ISO/certificado ISO, envie SASSMAQ") — existia uma
      // entrada SEPARADA "Certificação de Qualidade" (removida abaixo, ver
      // comentário) tratando pedidos de ISO como um tipo diferente por
      // engano; na Grupoprima o SASSMAQ É o certificado de qualidade do
      // grupo, então qualquer pedido de ISO/certificado ISO deve resolver
      // pra ele, nunca ficar sem tipo reconhecido.
      label: "SASSMAQ",
      match: /sassmaq|certificado de qualidade|certifica[c]ao.*(qualidade|iso)|\biso\b/,
    },
    {
      key: "seguranca_qualidade_compliance",
      // "gerenciamento de risco" (sem o "programa de" na frente) adicionado
      // em 2026-09-18 (pedido explícito da Iasmin: "PGR, Programa de
      // Gerenciamento de risco e também só Gerenciamento de risco").
      // "gest[ãa]o de risco(s)" adicionado em 2026-09-22 (bug real relatado
      // pela Iasmin: "Gestão de riscos" — sinônimo real de "gerenciamento de
      // risco" que ela/clientes usam — não batia com nada, porque o regex
      // exigia literalmente a palavra "gerenciamento"). Plural "riscos"
      // também passa a valer pras duas formas (só "risco" no singular
      // funcionava antes). "PGR BRK" não precisa de entrada própria: já bate
      // em `\bpgr\b` (fronteira de palavra não exige que "pgr" seja a
      // palavra inteira da frase, só que "pgr" apareça como palavra isolada
      // em algum ponto do texto).
      label: "PGR",
      match: /\bpgr\b|(programa de )?(gerenciamento|gest[aã]o) de riscos?/,
    },
    {
      key: "seguranca_qualidade_compliance",
      label: "PAE",
      match: /\bpae\b|plano de a[cç][aã]o de emerg[eê]ncia/,
    },
    {
      key: "seguranca_qualidade_compliance",
      // PCMSO adicionado em 2026-10-06 (bug real relatado pela Iasmin: pedir
      // "PCMSO" no chat não achava nada, embora o "Programa de Controle
      // Médico de Saúde Ocupacional" já estivesse cadastrado em Segurança,
      // Qualidade e Compliance — não existia nenhum tipo reconhecendo a
      // sigla nem o nome por extenso). Texto já chega normalizado (sem
      // acento): "controle medico de saude ocupacional".
      label: "PCMSO",
      match: /\bpcmso\b|controle medico( de)? saude ocupacional/,
    },
    // "Certificação de Qualidade" removida daqui em 2026-09-22 (pedido
    // explícito da Iasmin: "SASSMAQ é certificado de qualidade... caso
    // peçam qualquer ISO/certificado ISO, envie SASSMAQ") — era uma
    // entrada SEPARADA tratando "certificação de qualidade"/ISO como um
    // tipo diferente do SASSMAQ por engano (mesmo bug da fusão CND
    // Federal/Certidão de Regularidade Fiscal, 2026-09-21): unificada
    // dentro do SASSMAQ acima, que é o único documento real desse tipo já
    // indexado no portal. // Ambiental
    {
      // "LO" e "Licença Operacional" são sinônimos de "Licença Ambiental"
      // (confirmado pela Iasmin em 2026-09-18) — \blo\b é a forma abreviada
      // real usada em títulos/nomes de arquivo (ex.: "LO Filial 0004.pdf").
      key: "ambiental",
      label: "Licença Ambiental",
      match:
        /licen[c]a ambiental|licen[c]a de opera[c]ao|licen[c]a operacional|\blo\b/,
    },
    {
      key: "ambiental",
      label: "Autorização Ambiental",
      match: /autoriza[c]ao ambiental/,
    },
    {
      key: "ambiental",
      label: "Documento Ambiental",
      match: /\bcetesb\b|\bimasul\b|\bambiental\b/,
    }, // Contabilidade
    {
      key: "contabilidade",
      label: "Balanço",
      match: /balan[c]o( patrimonial)?/,
    },
    {
      key: "contabilidade",
      label: "DRE",
      // Sem \b: "_" conta como letra em regex, então "DRE_2025.pdf" não casava.
      match: /(?:^|[^a-z0-9])dre(?![a-z0-9])|demonstra[c]ao do resultado/,
    },
    {
      key: "contabilidade",
      // Pedido da Iasmin, 2026-10-21: DFC — Fluxo de Caixa (também
      // "Demonstração dos Fluxos de Caixa", "fluxo de caixa").
      label: "DFC",
      match: /(?:^|[^a-z0-9])dfc(?![a-z0-9])|fluxos? de caixa|demonstra[c]ao dos? fluxos?/,
    },
    {
      key: "contabilidade",
      label: "Demonstração Contábil",
      match: /demonstra[c]a[o0]es? contabe/,
    },
    {
      key: "contabilidade",
      // Adicionado em 2026-09-17 (planilha real de documentação): "balan[c]o"
      // sozinho não cobre "balancete" (falta o "o" logo após o "c") — sem
      // isso, um Balancete caía sem tipo específico, só na categoria.
      label: "Balancete",
      match: /balancete/,
    },
    {
      key: "contabilidade",
      // Rótulo generalizado de "Declaração de Faturamento" para
      // "Faturamento" em 2026-09-18 (pedido explícito da Iasmin, mesma
      // grafia do exemplo dela: "Faturamento 2025") — os arquivos reais
      // (ex.: "FATURAMENTO 2024.pdf") nunca dizem literalmente "declaração
      // de", só "faturamento"; o regex mais amplo continua cobrindo quem
      // realmente diz "declaração de faturamento" também (a palavra
      // "faturamento" está contida nela).
      label: "Faturamento",
      match: /faturamento/,
    }, // Planos, Procedimentos e Manuais — tipicamente corporativos, mas a
    // abrangência nunca é presumida daqui (regra explícita item 23).
    {
      key: "planos_procedimentos_manuais",
      label: "Plano de Contingência",
      match: /plano de conting[eê]ncia/,
    },
    {
      key: "planos_procedimentos_manuais",
      label: "Procedimento Operacional",
      match: /procedimento operacional|\bpop\b/,
    },
    {
      // "Código de Conduta" adicionada em 2026-09-22 (pedido explícito da
      // Iasmin: "ensine... a enviar 'Código de conduta' mesmo com essa
      // nomenclatura, ou 'código de ética' 'manual de ética' 'manual de
      // conduta'") — o documento real já indexado no portal tem tipo
      // literal "Código de Conduta", mas antes não existia NENHUMA entrada
      // reconhecendo esse tipo no checklist (só o genérico "Manual"
      // abaixo, que não bate com "código de..."). Vem ANTES do "Manual"
      // genérico, e o "Manual" abaixo exclui explicitamente "de
      // conduta"/"de ética" pra nunca bater os dois tipos juntos na mesma
      // pergunta/linha (mesmo padrão já usado pra ANTT/RNTRC vs a variante
      // de frotas).
      key: "planos_procedimentos_manuais",
      label: "Código de Conduta",
      match: /codigo de (conduta|etica)|manual de (conduta|etica)/,
    },
    {
      key: "planos_procedimentos_manuais",
      label: "Manual",
      match: {
        test: (t) =>
          /\bmanual\b/.test(t) && !/manual de (conduta|etica)/.test(t),
      },
    },
    {
      key: "planos_procedimentos_manuais",
      label: "Política Corporativa",
      match: /pol[i]tica (corporativa|interna|de)/,
    },
    {
      // Pedido da Iasmin, 2026-10-08 — Contabilidade > Dados Bancários.
      // Sinônimos aceitos: carta de titularidade, titularidade bancária,
      // dados/informações bancárias, dados do banco, dados de conta.
      // Fica no FIM da lista (primeiro match vence) para nunca roubar o
      // tipo de um documento que cite "dados bancários" no corpo.
      key: "contabilidade",
      label: "Carta de Titularidade Bancária",
      // Frases de "comprovante bancário" são removidas antes do teste: "comprovante de dados
      // bancários" cita "dados bancários", mas NÃO é a carta (2026-11-24).
      match: {
        test: (t) =>
          /titularidade|carta (de |do |da )?(banco|banc|conta)|(dados?|informa[c]oes|informa[c]ao) (do |de |da |para )?(banc|banco|conta|pagamento|deposito)|dados da conta|declaracao banc|ficha banc|domicilio banc|conta corrente/.test(
            String(t).replace(new RegExp(RE_COMPROVANTE_BANCARIO.source, "g"), " "),
          ),
      },
    },
    {
      key: "contabilidade",
      label: "Comprovante Bancário",
      match: RE_COMPROVANTE_BANCARIO,
    },
    {
      key: "contabilidade",
      label: "Comprovante de Pagamento",
      match:
        /comprovantes? (de |do |dos )?(pagamentos?|pagto|transferencia|pix|deposito|ted|doc)\b|recibos? de pagamento/,
    },
    { key: "outros", label: "Outro documento", match: /outros documentos/ },
  ];
