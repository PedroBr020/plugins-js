# Design

## Context

Ver `proposal.md` — Why. A investigação de 23/11/2026 observou o contrato público do Torrentio:

1. `GET https://torrentio.strem.fun/stream/movie/<imdbId>.json` e `GET https://torrentio.strem.fun/stream/series/<imdbId>:<temporada>:<episódio>.json` respondem `200` com `{ streams, cacheMaxAge, staleRevalidate, staleError }`.
2. Cada item de `streams` traz `name`, `title`, `infoHash`, `fileIdx`, `behaviorHints` (`bingeGroup` e `filename`) e `sources` (`tracker:...` e `dht:...`). Não há `url`: o cliente monta o magnet.
3. O `title` tem até quatro linhas: release; arquivo; `👤 <seeders> 💾 <tamanho> ⚙️ <tracker>`; idiomas/flags (`🇬🇧 / 🇷🇺`, `Dual Audio / 🇬🇧 / 🇵🇹`). Nem todo item traz todas as linhas.
4. "Matrix" devolveu 500 itens, com maioria russa/inglesa. O `limit` isolado não é confiável: `limit=10` devolveu 76, `limit=50` devolveu 284 e `limit=100` devolveu 395. Com `sort=seeders`, os mesmos limites devolveram 10, 50 e 100 exatos; `limit=500` devolveu 500 e `limit=999` também capa em 500. Por isso a consulta usa `limit=500|sort=seeders` para cobrir as qualidades antes da seleção.
5. Em série, o mesmo hash devolveu `fileIdx` 0, 1 e 2 para os episódios 1, 2 e 3, com `behaviorHints.filename` confirmando `S01E01`, `S01E02` e `S01E03`. O Torrentio calcula o índice do episódio no pacote.
6. `streams: []` é a resposta de ausência (HTTP 200). A fonte não publica legendas externas, peers nem URL direta sem debrid.
7. Os trackers PT do próprio Torrentio (`bludv`, `comando`, `micoleaodublado`) devolveram 3 a 6 itens em português; o filtro `language=portuguese` isolado não reduziu a lista global. O mantenedor escolheu o agregador global com saída restrita a português e inglês, uma opção por qualidade, não o recorte de trackers PT.

O script anexo usa uma chave TMDB fixa, `onSettings` com debrid e campos `name`/`title` próprios. Nenhum desses pontos entra: a chave é a `TMDB_API_KEY` do app, não há settings e a formatação é do bloco `custom-formatter`.

## Goals / Non-Goals

**Goals:**

1. Provedor P2P global com filmes e séries, sem filtro de tracker, com saída em português e inglês e no máximo uma opção por qualidade.
2. Usar o IMDb do TMDB e o índice de episódio publicado pelo Torrentio, sem baixar `.torrent`.
3. Classificar o idioma de cada stream com a evidência da release, sem promover português em `Dual`/`Multi`/`Tri Áudio`, e selecionar a melhor opção de cada qualidade.
4. Montar todo stream com `buildStream` e `format`, sem `name`/`title` próprios.
5. Cobrir com testes Node offline, build dos três formatos, documentação e rodada online.

**Non-Goals:**

1. Debrid, `onSettings`, `hasSettings`, conta, chave fixa ou `SCRAPER_SETTINGS`.
2. Restringir a consulta ao PT-BR ou selecionar trackers PT; a fonte continua global, mas a saída é filtrada para português e inglês.
3. Legendas externas, sonda de mídia, download de mídia ou reprodução P2P.
4. Alterar `src/_blocks/`, `docs/arch.md`, o build, o contrato global ou a convenção `Dual/Tri Áudio` de fontes PT-BR.
5. Usar `torrent-files` como fallback quando o `fileIdx` faltar: sem índice confirmado, a opção é descartada.

## Decisions

### 1. Identidade, manifest e entrada

O provedor entra como `torrentio`, nome `Torrentio`, versão `1.0.0`, `supportedTypes` `["movie", "tv"]`, `formats` `["magnet", "torrent"]`, `contentLanguage` `["pt", "en"]` e logo `https` do favicon do domínio. A descrição em pt-BR declara o acervo global com saída em português e inglês.

`contentLanguage` passa a `["pt", "en"]` porque a saída tem português e inglês. O campo é exigido pelo teste do manifest (que exige "pt") e o filtro da matriz usa `stream.language`; a lista ampliada descreve o recorte real. O uso do campo pelo app com mais de um idioma não foi verificado e fica registrado como risco.

`src/torrentio/index.js` segue o contrato: `PROVIDER_NAME = 'Torrentio'`, chamada a `extractStreams`, `sortByQuality` e único `console.error('[Torrentio] ...')` na fronteira. `src/torrentio/extractor.js` valida `tmdbId`, `mediaType` e, em série, temporada e episódio antes de qualquer requisição.

### 2. Consulta por IMDb

A identidade vem de `getMediaInfo` (`tmdb-info`), que entrega o IMDb e os metadados do TMDB. Sem IMDb, o provedor devolve `[]` sem consultar o Torrentio; não usa o ID do TMDB como se fosse IMDb.

A URL é montada como texto, sem depender de `searchParams.set` atualizar `href`:

1. Filme: `https://torrentio.strem.fun/limit=500|sort=seeders/stream/movie/<imdbId>.json`.
2. Série: `https://torrentio.strem.fun/limit=500|sort=seeders/stream/series/<imdbId>:<temporada>:<episódio>.json`.

A requisição usa `fetchJson` do bloco `http` com o perfil `api`. HTTP fora de 2xx, JSON inválido, `streams` ausente ou fora de array são falha de contrato. `streams: []` é ausência. O provedor não impõe timeout.

### 3. Leitura do item

Cada item é validado antes de virar opção:

1. `infoHash` deve ser hexadecimal de 40 caracteres. Hash fora desse formato descarta o item.
2. `title` é dividido em linhas. A primeira é a release; `behaviorHints.filename` é o nome do arquivo e, quando ausente, a segunda linha é usada se tiver extensão de vídeo.
3. Seeders vêm de `👤\s*(\d+)`; o tamanho, de `💾\s*([\d.,]+\s*[KMGT]B)`; o tracker, de `⚙️\s*([^\n]+)`; a linha de idiomas é a que contém bandeiras ou termos como `Dual Audio`.
4. `sources` é lido apenas para `tracker:`; `dht:` não entra no magnet.
5. O tamanho em texto é preservado como `size`. O `xl` do magnet é calculado a partir do tamanho em GB/MB; sem tamanho parseável, `xl` é omitido. `seeders` é inteiro não negativo; `peers` não é inventado.
6. O tracker vira `provider`; sem tracker, o campo é omitido.

### 4. Magnet

O magnet é montado com query textual, porque o `URLSearchParams` dos apps substitui chaves repetidas e não itera:

1. `xt=urn:btih:<infoHash>` com hash em minúsculas.
2. `dn=<release codificada>`.
3. `xl=<bytes>` quando o tamanho é parseável.
4. `tr=<tracker codificado>` para cada tracker de `sources`, sem repetir.

O magnet é passado por `readMagnet` (`torrent-release`), que normaliza o hash e acrescenta os trackers públicos de reserva quando não há `tr`. `buildStream` valida o magnet e preenche `infoHash`; o provedor não informa `headers` em P2P.

### 5. Episódio em série

O Torrentio entrega o índice do arquivo do episódio. Em série, o provedor exige `fileIdx` inteiro maior ou igual a zero e confirma a temporada e o episódio em `behaviorHints.filename` com `episodeTarget` (`torrent-release`):

1. Temporada ausente no nome do arquivo não invalida, mas temporada presente precisa ser a pedida.
2. O episódio pedido precisa constar na lista de episódios do nome.
3. Confirmado, o stream aponta para `torrent://<hash>/<fileIdx>`; o mesmo hash pode aparecer com índices diferentes em pedidos diferentes.
4. `fileIdx` ausente ou nome sem confirmação descarta a opção. Não há magnet de pacote para episódio e não há leitura de `.torrent`.

Em filme, o stream usa magnet. `isCollectionTitle(release)` descarta coleções de filmes; um filme individual com vários arquivos segue como magnet e o app toca o maior arquivo.

### 6. Idioma e seleção por qualidade

A classificação é local e específica do acervo global. A ordem é:

1. **Português explícito.** `Dublado`, `Dublada`, `Nacional`, `PT-BR`, `PTBR`, `POB`, `Brasil` ou `Brazil` comprovam áudio português. `Dublado` explícito sai `Dublado`; `Português`/`Portuguese` sem região, `🇵🇹` ou `Portugal` saem `Dublado (Não PT-BR?)`. `Legendado`/`Legenda`/`Legendas` seguem a mesma regra para `Legendado` e `Legendado (Não PT-BR?)`. `🇧🇷` confirma região brasileira. Os quatro valores PT contam como português na prioridade.
2. **Inglês.** `English`, `Inglês`, `ENG` ou `🇬🇧` sem português saem `Gringo` e ficam marcados internamente como inglês.
3. **Outro idioma estrangeiro.** Russo, espanhol, japonês e os demais idiomas do bloco `language-discovery` saem `Gringo` e ficam marcados como outro idioma.
4. **Dual/Multi/Tri Áudio sem português.** `Dual Audio`, `Tri Áudio` e `Multi Audio` não comprovam português em fonte global; saem `Gringo` e ficam como outro idioma.
5. **Sem evidência.** Nenhum termo ou flag reconhecido sai `Idioma Desconhecido`.

A implementação remove `Dual|Tri|Multi Audio` dos textos antes de consultar `languageFromTexts`, para impedir que a convenção PT-BR classifique o item como português. Depois, separa o resultado em `pt`, `en`, `other` ou `unknown`: PT usa um dos quatro valores do enum; inglês e outros usam `Gringo`; sem evidência usa `Idioma Desconhecido`. `Portugal`/`PT-PT` prevalece sobre `Dublado` explícito para a região; `🇧🇷`, `PT-BR`, `Brasil` e `POB` confirmam Brasil.

A seleção agrupa por qualidade normalizada e mantém no máximo um stream por grupo:

1. Em cada qualidade, candidatos `pt` vencem candidatos `en`.
2. Se não houver `pt`, o melhor `en` preenche a qualidade.
3. `other` e `unknown` são descartados.
4. Dentro do mesmo grupo e da mesma qualidade, fica o de mais seeders; empate preserva a ordem da fonte.
5. O resultado tem no máximo uma entrada por qualidade (`4K`, `1080p`, `720p`, `480p`, `CAM` e `Desconhecida`).

O stream final recebe o valor PT ou `Gringo`; `buildStream` não refaz a descoberta. `other` e `unknown` não chegam a `buildStream` porque são descartados na seleção. O grupo `en` é reconhecido por termo ou flag de inglês; sem esse indício, um `Gringo` é `other`.

### 7. Montagem e metadados

Cada stream é montado com:

1. `format`: `FORMATTER.AUTO`, `addon` `Torrentio`, título e ano do TMDB, temporada e episódio em série, `filename` do arquivo, `folderName` da release em série, `folderSize` do pacote quando o tamanho for do pacote, `source` do tracker e detalhes observados (`visualTags` para HDR/DV, `encode` para HEVC/x265, `releaseGroup` do bracket quando não for qualidade/codec).
2. `provider`: tracker; `type`: `magnet` em filme e `torrent` em série; `seeders`; `size`; `infoHash` preenchido pelo `buildStream`.
3. Sem `headers`, `subtitles`, `peers` ou `name`/`title` próprios.

O `folderSize` é o tamanho do torrent, não o tamanho exato do arquivo do episódio; a fonte não publica o tamanho por arquivo sem baixar o `.torrent`. O campo é informativo e o stream usa o mesmo tamanho como `size`. A lista final é selecionada por qualidade e ordenada na fronteira.

### 8. Limite, mesclagem, seleção e falhas

1. A consulta usa `limit=500|sort=seeders` para cobrir as qualidades; depois do parsing, o provedor mantém no máximo 500 candidatos e a seleção final fica em no máximo um por qualidade.
2. Duplicatas são mescladas: em filme, por `infoHash`; em série, por `infoHash` + `fileIdx`. A mesclagem une os `tr` de `sources` e mantém seeders, tamanho, qualidade e detalhes da ocorrência com mais seeders (desempate por qualidade). Assim, o mesmo torrent vindo de indexadores diferentes vira um único stream com mais trackers.
3. A seleção agrupa os candidatos por qualidade normalizada e mantém no máximo um por grupo: `pt` vence `en`; sem `pt`, o melhor `en` preenche a qualidade; `other` e `unknown` são descartados; dentro do mesmo grupo, fica o de mais seeders.
4. Item malformado gera `console.warn('[Torrentio] Opção <rótulo> descartada: <causa>')` e não interrompe os demais.
5. Se nenhum stream sair e algum item falhar, o erro agregado sobe; se nenhum item falhar, `[]` é ausência.
6. `getStreams` captura a falha fatal, registra `console.error('[Torrentio] ...')` e devolve `[]`.

### 9. Sem debrid, settings ou chave

O script anexo não é copiado. Ficam de fora `getDebridSettings`, `onSettings`, os provedores de debrid, a chave TMDB fixa e a leitura de `SCRAPER_SETTINGS`. O manifest não declara `hasSettings`. A única chave é a `TMDB_API_KEY` do app, usada pelo bloco `tmdb-info`.

### 10. Testes, documentação e verificação online

1. Fixtures sanitizadas em `test/fixtures/torrentio/`: filme global, série avulsa, pacote com o mesmo hash em índices diferentes, ausência, item malformado e um conjunto com PT, inglês, russo e duas opções PT na mesma qualidade. Sem magnet real, URL assinada, token ou chave.
2. `test/torrentio.test.js` cobre filme, episódio avulso, episódio em pacote, ausência, idioma PT/inglês/russo/Dual/desconhecido, seleção de um por qualidade, preferência PT sobre inglês, fallback de inglês na qualidade sem PT, descarte de russo, coleção, `fileIdx` ausente, item malformado, mesclagem e erro HTTP.
3. `docs/provider-investigation.md` recebe a seção 3.52 com o método do addon Stremio, as rotas, as linhas do `title`, o `fileIdx` por episódio, o magnet, a mesclagem por hash e a seleção de um por qualidade com português/inglês.
4. `providers.md` recebe a linha `torrentio` com `P2P` e `🟠 Não verificado`; a data fica `—` até a rodada online.
5. A evidência de funcionamento é `npm run build:min` seguido de `npm run test:online -- --provider torrentio --record`, com `TMDB_API_KEY` no ambiente. A tag `@healthCheck` só entra depois de uma rodada positiva.

## Risks / Trade-offs

1. **Acervo global com saída curta.** A fonte é global, mas a saída é filtrada para português e inglês e limitada a um stream por qualidade; títulos sem esses idiomas ficam vazios. A mitigação é a seleção por qualidade e o fallback de inglês.
2. **`fileIdx` incorreto na fonte.** A mitigação é exigir `behaviorHints.filename` com temporada e episódio confirmados; sem confirmação, a opção é descartada.
3. **Índice de tracker e disponibilidade de peers.** O Torrentio agrega trackers de terceiros; seeders mudam e não são garantia de reprodução. A rodada online comprova o contrato, não o P2P.
4. **`limit` e ordenação da fonte.** A configuração `limit=500|sort=seeders` foi observada, mas a fonte pode mudar o comportamento. O provedor também limita localmente a 500 candidatos, mescla e seleciona um por qualidade.
5. **Duplicidade entre trackers.** O mesmo hash pode vir de mais de um tracker; a mesclagem por hash evita repetição e une os trackers, mantendo como `provider` o da ocorrência com mais seeders.
6. **Tamanho do pacote.** O `size` de um episódio em pacote é o tamanho do torrent, não do arquivo; o campo é informativo. Se a precisão for necessária, uma mudança posterior pode ler o `.torrent`, mas isso adiciona uma requisição por item.
7. **Idioma sem evidência.** O acervo global não permite assumir português; a mitigação é descartar `other` e `unknown` e só preencher a qualidade com `pt` ou `en`. A classificação pode errar quando a release não descreve o idioma.
8. **Inglês no enum.** O enum não tem "English": o stream inglês sai como `Gringo`, que é o valor de não PT-BR. A seleção usa uma marca interna de inglês, não o texto exibido.
9. **Um por qualidade esconde alternativas.** Se o melhor torrent de uma qualidade falhar no P2P, não há um segundo stream daquela qualidade. A mitigação é manter o de mais seeders e mesclar os trackers das duplicatas.
10. **`contentLanguage` `["pt", "en"]`.** O campo agora declara os dois idiomas da saída; o app não foi verificado com uma lista ampliada. O filtro da matriz continua usando `stream.language`.

## Validation

1. `openspec validate adicionar-provedor-torrentio --strict`: change válida.
2. `npm run lint`: sem erros.
3. `npm test`: suíte completa sem falhas depois da tag de saúde (o único caso pendente era a cobertura de `@healthCheck`, resolvida após a rodada online).
4. `node build.js torrentio` e `npm run build:min` geraram `providers/torrentio.js`, `gdrive/providers/torrentio.js`, `prism/providers/torrentio.js` e os manifests de instalação.
5. `npm run test:online -- --provider torrentio --record` em 23/11/2026: status `🟢 Estável`, `movie 5/5` e `tv 3/5`, sem inconclusivos. Relatório em `test/artifacts/online/2026-11-23T22-59-04-046Z-torrentio-eddd77a0-2008/result.json`; `providers.md` recebeu `✅ 5/5`, `✅ 3/5`, `✅ 2/2` em dorama e `❌ 0/2` em novela.
6. As duas falhas de novela (`Avenida Brasil` e `A Usurpadora`) são nomes de arquivo sem temporada e episódio (`001.avi`, `AVB-001.avi`, `001.mp4`), descartados pela confirmação exigida no design; novela não é tipo suportado e o status continua `Estável`.
7. `@healthCheck movie 24428` (`Os Vingadores`, 6 streams) foi adicionada ao JSDoc de `getStreams` somente depois da rodada positiva.
8. Nenhuma chave, magnet real, URL assinada ou token entrou em fixture, log, relatório ou documentação; o relatório sanitizado não guarda streams nem URLs.
