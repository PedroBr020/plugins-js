# Tasks

## 1. Base do provedor e manifest

- [x] 1.1 Criar `src/vizer/index.js` com `PROVIDER_NAME = 'Vizer'`, chamada a `extractStreams`, `sortByQuality` e captura única `console.error('[Vizer] ...')`; verificar com `node build.js vizer` que o pacote CommonJS é gerado sem erro.
- [x] 1.2 Criar `src/vizer/extractor.js` com o esqueleto de `extractStreams`, validação de `tmdbId`/`mediaType`/temporada/episódio e erro de entrada antes da rede; verificar com um caso em `test/vizer.test.js` que entrada inválida não chama `fetch`.
- [x] 1.3 Adicionar a entrada `vizer` ao fim de `src/manifest.json` (nome `Vizer`, versão `1.0.0`, tipos `movie`/`tv`, formato `mp4`, idioma `pt` e logo `https`) e a linha inicial em `providers.md` com `🟠 Não verificado` e `—` na data; verificar com `node --test test/manifest.test.js test/providers-catalog.test.js`.

## 2. Player, sessão e token

- [x] 2.1 Implementar a montagem da URL do player com `id`, `audio` e `s`/`e` em série, usando `URLSearchParams` como texto, e a requisição com `HEADER_PROFILES.page` e `Referer: https://vizer.courses/`; verificar no teste que a URL e o `Referer` são enviados.
- [x] 2.2 Ler `sourcesToken` com `extractScriptString`, capturar o `PHPSESSID` com `getSetCookie()` e fallback para `set-cookie`, e falhar quando o token ou o cookie faltarem; verificar testes de player 403, HTML sem token e resposta sem cookie.
- [x] 2.3 Consultar `sources.php` com `Referer` do player, `Cookie` capturado e token; classificar HTTP 404 como ausência e HTTP 403, JSON inválido ou `sources` fora de array como falha de contrato; verificar testes de 200, 404 e 403 `{"error":"invalid"}`.

## 3. Opções de áudio e resolução do MP4

- [x] 3.1 Implementar `dub` e `leg` como opções independentes, resolvidas em paralelo com captura individual; verificar testes de somente dublado, dublado e legendado, falha isolada, todas ausentes e todas falhando.
- [x] 3.2 Implementar a triagem de `sources` (`type` `video/mp4`, `file` HTTP(S), `label` `VOD DUB`/`VOD LEG`) e a resolução de `/player/vod-redirect.php?...` com `Range: bytes=0-0`, exigindo 200/206 e `response.url` HTTP(S); verificar testes de MP4 direto, redirecionamento, tipo não suportado e fonte malformada.
- [x] 3.3 Deduplicar pela URL final e agregar as causas quando nenhuma opção produzir stream; verificar teste de URL repetida e de erro agregado.

## 4. Stream, idioma, legendas e documentação

- [x] 4.1 Montar cada stream com `buildStream` e `format` (`FORMATTER.AUTO`, `addon` `Vizer`, temporada/episódio em série), `type` `mp4`, `provider` `Vizer`, idioma pelo rótulo e `subtitles` somente quando `subtitle` vier preenchido; verificar testes de filme, série, dublado, legendado, legenda e contrato.
- [x] 4.2 Conferir que `name` e `title` são gerados pelo formatador, que a lista é ordenada por qualidade e que `headers`, `size`, `seeders`, `peers` e `infoHash` não são inventados; verificar teste de contrato.
- [x] 4.3 Registrar o método em `docs/provider-investigation.md` com rotas, requisitos de `Referer`/cookie, formato de `sources`, resolução do redirecionamento, referências de código/teste e limites; verificar por leitura e confirmar que `docs/arch.md` e `src/_blocks/index.md` não mudaram.

## 5. Robustez e suíte offline

- [x] 5.1 Cobrir entrada inválida, player bloqueado, cookie ausente, `sources` vazio, tipo não suportado, URL inválida, redirecionamento 403 e logs sem URL/token/cookie; verificar com `node --test test/vizer.test.js`.
- [x] 5.2 Sanitizar as fixtures de `test/fixtures/vizer/` (`fixture`/`example`, sem token real, `PHPSESSID`, `X-Amz-` ou `Signature`) e conferir a regra de fixtures; verificar por busca no diretório e pela suíte do provedor.
- [x] 5.3 Rodar `npm run lint`, `npm test` e `node build.js vizer`; confirmar que não há novas falhas e que os três pacotes do provedor foram gerados.
- [x] 5.4 Conferir a linha `vizer` em `providers.md` contra `src/manifest.json`; verificar com `node --test test/providers-catalog.test.js`.

## 6. Validação online e fechamento

- [x] 6.1 Rodar `npm run build:min` e `npm run test:online -- --provider vizer --record`; registrar o resultado em `providers.md` e na seção Validation do `design.md`.
- [x] 6.2 Revisar o relatório em `test/artifacts/online/` e confirmar que nenhuma URL assinada, token ou cookie foi versionado; verificar com `git status` e com a leitura dos arquivos gerados.
- [x] 6.3 Confirmar que `providers/vizer.js`, `gdrive/providers/vizer.js` e `prism/providers/vizer.js` e os manifests foram regenerados pelo build; verificar com `git diff --stat` e `node --test test/manifest.test.js`.

## Workflow follow-up

- Arquivar a mudança somente depois da revisão e da evidência online, ou declarar explicitamente o que ficou fora.
- Depois de uma rodada online positiva, avaliar a inclusão de um único `@healthCheck` no JSDoc de `getStreams` em `src/vizer/index.js`, conforme `AGENTS.md`.
