# Tasks

## 1. Catálogo e perfil GL

- [x] 1.1 Adicionar os sete filmes GL ao fim de `test/online/catalogs/movie.json` (`37636`, `568467`, `15647`, `20770`, `848987`, `506281` e `741011`), todos com `tags: ["gl"]`; verificar com `node --test test/online-catalog.test.js`.
- [x] 1.2 Adicionar as cinco séries GL ao fim de `test/online/catalogs/tv.json` (`320695`, `307427`, `307831`, `261846` e `292256`), com `tags: ["gl"]`, temporada 1 e episódio 1; verificar com `node --test test/online-catalog.test.js`.
- [x] 1.3 Atualizar `test/online/profiles.json` para `revision` `2026-11-23.2`, `curatedAt` `2026-11-23` e a entrada `amyflix` com `exclusiveTag` `gl`; verificar com `node --test test/online-catalog.test.js test/online-sampling.test.js`.
- [x] 1.4 Conferir que não há `tmdbId` repetido, que os sete filmes e as cinco séries com a tag são elegíveis e que o perfil passa na validação; verificar com `node --test test/online-catalog.test.js`.

## 2. Coluna gl em providers.md

- [x] 2.1 Incluir `gl` em `NICHES` de `test/online/lib/providers-document.mjs`, depois de `anos-2mil`, e conferir que `HEADERS`, `HEADER` e `SEPARATOR` derivam a coluna; verificar com `node --test test/online-report.test.js test/online-record.test.js`.
- [x] 2.2 Atualizar o fixture `DOC` de `test/online-record.test.js` e o `TEMP_DOC` de `test/providers-catalog.test.js` com o novo cabeçalho, a célula `—` em cada linha e o cenário de nicho `gl`; verificar com `node --test test/online-record.test.js test/providers-catalog.test.js`.
- [x] 2.3 Atualizar o cabeçalho de `providers.md` e acrescentar a célula `—` em todas as linhas; a linha do `amyflix` recebe o resultado da rodada com `--record`; verificar com `node --test test/providers-catalog.test.js`.
- [x] 2.4 Conferir que a coluna não altera o status nem os indicativos de `movie`/`tv` e que uma linha sem casos da tag exibe `—`; verificar com `node --test test/online-record.test.js test/providers-catalog.test.js`.

## 3. Documentação

- [x] 3.1 Registrar em `docs/tests.md` e `test/README.md` o perfil `gl` e a coluna `gl` na lista de colunas da tabela; verificar por leitura e com `node --test test/providers-catalog.test.js`.
- [x] 3.2 Confirmar que nenhum arquivo em `src/`, `providers/`, `gdrive/` e `prism/` mudou, porque o código e o manifest do AmyFlix ficam intactos; verificar com `git diff --name-only`.

## 4. Verificação offline

- [x] 4.1 Rodar `npm run lint` e confirmar que não há novas falhas.
- [x] 4.2 Rodar `npm test` e confirmar que a suíte completa passa.
- [x] 4.3 Conferir que os catálogos têm pelo menos cinco filmes e cinco séries com a tag `gl` e que o perfil do `amyflix` aponta para essa tag; verificar com `node --test test/online-catalog.test.js test/online-sampling.test.js`.

## 5. Rodada online e fechamento

- [x] 5.1 Rodar `npm run test:online -- --provider amyflix --record` e conferir a identidade do relatório com o perfil `gl`; registrar o resultado em `providers.md`, inclusive a coluna `gl`.
- [x] 5.2 Conferir que o relatório em `test/artifacts/online/` não contém URL de mídia, magnet, hash de arquivo ou credencial; verificar por leitura do `result.json`.
- [x] 5.3 Conferir a linha do `amyflix` contra o manifest e as colunas de nicho, inclusive `gl`; verificar com `node --test test/providers-catalog.test.js test/manifest.test.js`.
- [x] 5.4 Registrar a data, a semente, a amostra e o resultado da rodada na seção `## Validation` do `design.md`; verificar por leitura.

## Workflow follow-up

- Arquivar a mudança somente depois da revisão e da evidência online, ou declarar explicitamente o que ficou fora.
- Manter o `@healthCheck movie 1075813`; revalidar o caso depois da mudança.
- Planejar uma rodada completa dos provedores quando a extensão aditiva dos catálogos justificar a revisão pública nova.
