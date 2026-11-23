# Tasks

## 1. Provedor filme-only

- [x] 1.1 Ajustar `src/manifest.json` para `supportedTypes: ["movie"]`, versão `1.4.0` e descrição de filmes; sincronizar a célula `tv` da linha de `providers.md` para `❌`, sem tocar no resultado de filme nem na data; verificar com `node --test test/manifest.test.js test/providers-catalog.test.js`.
- [x] 1.2 Ajustar `src/baixarfilmestorrent123/index.js` para devolver `[]` em `mediaType` diferente de `movie` antes do `try`, sem rede e sem log, e retirar a validação de temporada e episódio; verificar com o caso `tv` sem `fetch` e sem `console.error` em `test/baixarfilmestorrent123.test.js`.
- [x] 1.3 Remover de `src/baixarfilmestorrent123/extractor.js` o caminho de série (`checkSingleEpisode`, `fetchTorrentFiles`, `findEpisodeFile`, `buildTorrentFileUrl` e o ramo de temporada em `matchesEntry`); verificar com `node build.js baixarfilmestorrent123` e com os casos de filme da suíte.
- [x] 1.4 Remover de `test/baixarfilmestorrent123.test.js` os casos e helpers de série (`seriesPayload`, `encode`, `torrent`, `BIGBANG_*`, 1.3 de temporada, 3.1 e 3.2) e manter o caso de post de temporada recusado em filme; verificar com `node --test test/baixarfilmestorrent123.test.js`.
- [x] 1.5 Conferir que os três pacotes do provedor foram regenerados e não contêm o caminho de série; verificar com `node build.js baixarfilmestorrent123` e `git diff --stat -- providers gdrive/providers prism/providers`.

## 2. Catálogo e perfil anos-2mil

- [x] 2.1 Adicionar os nove filmes de 2000 a 2015 ao fim de `test/online/catalogs/movie.json` (IDs `312221`, `306819`, `68726`, `286217`, `283445`, `290751`, `361263`, `319924` e `339853`), todos com `tags: ["anos-2mil"]`, e aplicar a tag ao `150540` (*Divertida Mente*) já existente; verificar com `node --test test/online-catalog.test.js`.
- [x] 2.2 Aplicar a tag `anos-2mil` às séries `1396`, `2316`, `1399`, `60059` e `60574` em `test/online/catalogs/tv.json`, sem adicionar título novo; verificar com `node --test test/online-catalog.test.js`.
- [x] 2.3 Atualizar `test/online/profiles.json` para `revision` `2026-11-23.1`, `curatedAt` `2026-11-23` e a entrada `baixarfilmestorrent123` com `exclusiveTag` `anos-2mil`; verificar com `node --test test/online-catalog.test.js test/online-sampling.test.js`.
- [x] 2.4 Conferir que não há `tmdbId` repetido, que os dez filmes com a tag são elegíveis e que o perfil passa na validação; verificar com `node --test test/online-catalog.test.js` e leitura do relatório de erro, se houver.

## 3. Coluna anos-2mil em providers.md

- [x] 3.1 Incluir `anos-2mil` em `NICHES` de `test/online/lib/providers-document.mjs`, depois de `donghua`, e conferir que `HEADERS`, `HEADER` e `SEPARATOR` derivam a nova coluna; verificar com `node --test test/online-report.test.js test/online-record.test.js`.
- [x] 3.2 Atualizar o fixture `DOC` de `test/online-record.test.js` e o `TEMP_DOC` de `test/providers-catalog.test.js` com o novo cabeçalho, a célula `—` em cada linha e o cenário de nicho `anos-2mil`; verificar com `node --test test/online-record.test.js test/providers-catalog.test.js`.
- [x] 3.3 Atualizar o cabeçalho de `providers.md` e acrescentar a célula `—` em todas as linhas; a linha de `baixarfilmestorrent123` recebe o resultado da rodada com `--record`; verificar com `node --test test/providers-catalog.test.js`.
- [x] 3.4 Conferir que a coluna não altera o status nem os indicativos de `movie`/`tv` e que uma linha sem casos da tag exibe `—`; verificar com `node --test test/online-record.test.js test/providers-catalog.test.js`.

## 4. Documentação

- [x] 4.1 Registrar em `docs/tests.md` e `test/README.md` o perfil `anos-2mil`, a faixa 2000–2015 e a nova coluna `anos-2mil` na lista de colunas da tabela; verificar por leitura e com `node --test test/providers-catalog.test.js`.
- [x] 4.2 Atualizar a seção 3.3 de `docs/provider-investigation.md` para o exemplo filme-only, retirando a exigência de temporada e registrando que o blog do exemplo parou de publicar em 2017; verificar por leitura.
- [x] 4.3 Confirmar que `docs/arch.md` e `src/_blocks/index.md` não mudaram, porque nenhum bloco ou regra global foi alterado; verificar com `git diff --name-only`.

## 5. Verificação offline

- [x] 5.1 Rodar `npm run lint` e confirmar que não há novas falhas.
- [x] 5.2 Rodar `npm test` e confirmar que a suíte completa passa.
- [x] 5.3 Rodar `npm run build` e `npm run build:min` e confirmar os pacotes de todos os formatos.
- [x] 5.4 Conferir que `test/baixarfilmestorrent123.test.js` cobre filme, identidade por IMDb, identidade por título e ano, tamanho, qualidade, ausência e `tv` sem rede; verificar pela lista de casos da suíte.

## 6. Rodada online e fechamento

- [x] 6.1 Rodar `npm run test:online -- --provider baixarfilmestorrent123 --record` e conferir a identidade do relatório com o perfil `anos-2mil`; registrar o resultado em `providers.md`, inclusive a coluna `anos-2mil`.
- [x] 6.2 Conferir que o relatório em `test/artifacts/online/` não contém URL de mídia, magnet, hash de arquivo ou credencial; verificar por leitura do `result.json`.
- [x] 6.3 Conferir a linha de `providers.md` contra o manifest e as colunas de nicho, inclusive `anos-2mil`; verificar com `node --test test/providers-catalog.test.js test/manifest.test.js`.
- [x] 6.4 Registrar a data, a semente, a amostra e o resultado da rodada na seção `## Validation` do `design.md`; verificar por leitura.

## Workflow follow-up

- Arquivar a mudança somente depois da revisão e da evidência online, ou declarar explicitamente o que ficou fora.
- Manter o `@healthCheck movie 188927`; revalidar o caso depois da mudança.
