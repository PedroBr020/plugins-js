# Tasks

## 1. Catálogo `pomfy.my` e seleção do player Flyfile

- [x] 1.1 Atualizar `src/pomfy/extractor.js` e `src/pomfy/index.js` para consultar `https://pomfy.my/assistir/<id>/__data.json` (`tipo=filme` para filme; `tipo=serie&temporada=<t>&episodio=<e>` para série), decodificar o payload SvelteKit (`__data.json`) sem `cheerio-without-node-native` nem `script-extract`, validar `id`, `tipo` e `watch.sources`, tratar redirect de ausência (`{"type":"redirect","location":"/"}`), `watch.sources` vazio e Byse-only como ausência reconhecida, e selecionar o embed Flyfile (`flyfile.app` ou `flyf.lat` em `/embed/<id>`), preservando `X-Embed-Referrer: https://api.pomfy.stream/` e a cadeia Flyfile atual. Verificação: `npm run lint` passa em `src/pomfy/` e `node build.js pomfy` empacota sem erro e sem `require('cheerio-without-node-native')`.
- [x] 1.2 Substituir as fixtures antigas de `api.pomfy.stream` em `test/fixtures/pomfy/` por fixtures sanitizadas do `__data.json` (`data-movie-dual.json`, `data-series-flyfile.json`, `data-movie-byse.json`, `data-episode-empty.json`, `data-redirect.json`) e atualizar `test/pomfy.test.js` cobrindo filme com Flyfile + Byse, série com Flyfile em `flyf.lat`, Byse-only, redirect de ausência, episódio sem fontes, JSON/SvelteKit inválido, `tipo`/`id` divergente, HTTP 500, contrato Flyfile e sanitização de logs e fixtures. Verificação: `node --test test/pomfy.test.js` passa integralmente.

## 2. Manifest, documentação de método e pacotes publicados

- [x] 2.1 Atualizar `pomfy.version` para `1.1.0` em `src/manifest.json` e atualizar a seção 3.19 de `docs/provider-investigation.md` com o fluxo `pomfy.my/__data.json`, a manutenção de `X-Embed-Referrer: https://api.pomfy.stream/` no Flyfile e a confirmação de `"captcha_required": true` no Byse. Verificação: `node --test test/manifest.test.js` passa e a seção 3.19 referencia `src/pomfy/extractor.js` e `test/pomfy.test.js`.
- [x] 2.2 Gerar os pacotes de publicação com `npm run build:min` e validar toda a suíte offline. Verificação: `npm run lint` e `npm test` passam com código de saída 0.

## 3. Verificação online e registro público

- [x] 3.1 Executar a verificação online do pacote publicado com registro (`npm run test:online -- --provider pomfy --record`) para atualizar a linha `pomfy` em `providers.md` no formato vigente da tabela. Verificação: relatório gerado em `test/artifacts/online/` sem timeouts em `pomfy.my` e `node --test test/providers-catalog.test.js` passa.

## Workflow follow-up

- Arquivar a change `migrar-pomfy-para-pomfy-my` com `/opsx:archive` após concluir todas as tarefas e validações.
- Conferir o resultado arquivado com `openspec validate --strict`.
