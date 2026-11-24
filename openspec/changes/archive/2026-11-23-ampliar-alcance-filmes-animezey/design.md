# Design

## Context

Ver `proposal.md` — Why. A rodada online de 2026-11-23 (semente `20261123`, pacote `prism/all/all/all`) reproduziu `movie 2/5` e `tv 0/5`, todos os casos sem resultado e sem falha. A investigação de 2026-11-23/24 consultou o worker em uso e o TMDB com os mesmos cinco filmes e cinco séries do catálogo de anime:

1. O índice é majoritariamente de filmes de anime. As séries indexadas são live-action/Western (`True Blood`, `One Piece` Netflix, `Yu Yu Hakusho` Netflix); nenhuma série de anime da amostra aparece.
2. `Akira` (149): `Akira 1988 Penta Bluray1080p.mkv` existe e foi descartado com similaridade 0,286 contra `Akira`. O ano 1988 é lido corretamente; o título limpo mantém `1988 Penta Bluray1080p`.
3. `Princesa Mononoke` (128): o termo PT-BR devolve apenas uma pasta do Drive (`application/vnd.google-apps.folder`), sem vídeo. O arquivo real só aparece pelo romaji `Mononoke Hime`, que a busca de filme não consulta. O nome `Mononoke Hime BD (1920x1040) Dual Audio 5.1.mkv` teria `1920` lido como ano e seria descartado antes do título.
4. `Demon Slayer: Mugen Train - O Filme` (635302): o arquivo existe com o nome em inglês e japonês; a similaridade fica em 0,447 mesmo depois dos ajustes previstos.
5. `A Viagem de Chihiro` (129) e `Your Name.` (372058) resolvem hoje.
6. `animeq` também está `🔵 Parcial` (`movie 0/5`, `tv 5/5`), mas os cinco filmes não existem no site e o caminho de filme foi confirmado (`Jujutsu Kaisen 0`, TMDB 810693). Fica fora desta mudança.

## Goals / Non-Goals

**Goals:**

1. Aumentar a resolução de filmes do `animezey` corrigindo apenas a busca e a validação locais.
2. Manter a tolerância de ano e as garantias contra obra ou temporada erradas.
3. Cobrir cada caso com fixture sanitizada e cenário na spec.

**Non-Goals:**

1. Alterar o tipo TV, o manifest ou o status do provedor; o tipo TV continua sem acervo de anime.
2. Criar ou alterar blocos em `src/_blocks/` ou o `title-match` compartilhado.
3. Resolver `Mugen Train` com regra nova de correspondência de tokens.
4. Mexer no `animeq` ou no catálogo de referência.

## Decisions

1. **Consultar romaji também em filme.** Em pedido de filme, somar aos termos atuais o título romaji e o romaji com ano, como a série já faz. Medi: `Mononoke Hime 1997` devolve zero arquivos e `Mononoke Hime` devolve o `.mkv`; por isso as duas formas entram. Teto de seis termos preservado; a ordem continua título com ano, título, original com ano, romaji, romaji com ano.
2. **Ano válido é qualquer token compatível com o TMDB.** A leitura do ano passa a ignorar pares `NNNNxNNNN` (resolução) e a considerar todos os tokens de quatro dígitos do nome, aceitando o primeiro cuja diferença para o ano do TMDB seja de no máximo um. Nome com anos e nenhum compatível continua sendo descartado. Alternativa descartada: remover token por token com uma lista de metadados; `Bluray1080p` é um token colado e exigiria regex sem fronteira, ampliando o risco.
3. **Cortar o título no ano de lançamento.** Para filme, o título comparado é o trecho anterior ao ano escolhido em (2). Sem ano no nome, o nome inteiro continua sendo comparado. Isso resolve `Akira 1988 Penta Bluray1080p` e `Princesa Mononoke 1997 1080 Dual Audio 5 1` sem mexer no limiar de 0,80. Alternativa descartada: baixar o limiar, que aceitaria resultados fuzzy de outra obra.
4. **Remover resolução do título comparado.** O limpador de título passa a remover `\d{3,4}x\d{3,4}`, o que também impede que `1920x1040` entre na similaridade. Áudio `5.1`, que vira `5 1` antes da limpeza, permanece: com o romaji e o corte, `Mononoke Hime ( ) 5 1` ainda passa do limiar.
5. **Sem regra de tokens nesta mudança.** `Demon Slayer Kimetsu no Yaiba The Movie Mugen Train` reflete outro idioma de título; exigiria uma regra de contenção de tokens com risco de falso positivo. Fica registrado como pergunta em aberto e o esperado é `movie 4/5`.
6. **Semântica de erro inalterada.** Cada consulta e cada arquivo continuam isolados; lista vazia é ausência; falha agregada sobe para `getStreams`.

## Risks / Trade-offs

1. **Corte no ano aceitar outra obra** → o ano só é usado quando compatível com o TMDB e o título continua no limiar de 0,80; o cenário de ano divergente permanece na spec.
2. **Ano dentro do título** (`Blade Runner 2049`, `2012`) → o ano compatível com o TMDB prevalece; cenário dedicado na spec e teste com dois anos no nome.
3. **Cota do worker com duas consultas a mais em filme** → as consultas só ocorrem quando os termos anteriores não bastam; `429` continua falha, não ausência, e o teto de seis termos limita o custo.
4. **Índice fuzzy trazer pasta em vez de arquivo** → pasta não tem MIME de vídeo nem extensão; continua descartada, e o romaji é o caminho para o arquivo real.
5. **`providers.md` em transição** → a mudança `remover-tipo-e-status-do-catalogo-de-provedores` altera o formato da tabela; o registro desta rodada usa o formato vigente na implementação.
6. **Rodada online com semente diferente** → a semente `20261123` repete a amostra investigada; o registro em `providers.md` usa a rodada completa de cinco títulos por tipo.

## Evidência online

1. **AnimeZeY, 2026-11-23/24** — `prism/all/all/all`, semente `20261123`: `movie 2/5` e `tv 0/5`, sem falhas. Casos de filme: `Your Name` e `A Viagem de Chihiro` resolvidos; `Princesa Mononoke`, `Akira` e `Mugen Train` sem resultado. Casos de TV: `Demon Slayer`, `Jujutsu Kaisen`, `Bleach`, `Attack on Titan` e `One Piece` sem resultado. Nenhuma URL de mídia registrada.
2. **AnimeQ, 2026-11-24** — `prism/all/all/all`, semente `20261123`: `movie 0/5` sem resultado e `tv 5/5`. `Jujutsu Kaisen 0` (movie 810693) resolveu 1 MP4 no pacote, confirmando o caminho de filme; os cinco filmes da amostra não existem no site.
3. **Simulação local do ajuste** — mesmas consultas reais ao worker e ao TMDB, com a validação proposta: `movie 4/5` (`A Viagem de Chihiro`, `Princesa Mononoke`, `Akira`, `Your Name`); `Mugen Train` permanece ausente. A simulação não substitui teste Node nem rodada online e serve só para dimensionar o ganho.

## Migration Plan

1. Alterar `src/animezey/extractor.js`: termos romaji em filme, escaneamento de ano com resolução ignorada e corte do título no ano compatível.
2. Adicionar fixtures sanitizadas e casos em `test/animezey.test.js`; rodar `node --test test/animezey.test.js`, `npm run lint` e `npm test`.
3. Reconstruir `providers/animezey.js`, `gdrive/providers/animezey.js` e `prism/providers/animezey.js` com `node build.js animezey` e `npm run build:min`.
4. Rodar `npm run test:online -- --provider animezey` e registrar a rodada em `providers.md` conforme o formato vigente; atualizar `docs/provider-investigation.md` (seção 3.28).
5. Rollback: reverter `src/animezey/extractor.js`, remover fixtures e casos novos e reconstruir; a spec volta ao texto anterior e o status registrado continua o da última rodada válida.

## Open Questions

1. Vale uma regra de contenção de tokens (todos os termos do título do TMDB presentes no nome, ignorando conectivos e `filme`/`movie`) para cobrir nomes como `Demon Slayer Kimetsu no Yaiba The Movie Mugen Train`? A decisão pode aguardar uma nova mudança com evidência de falso positivo.
