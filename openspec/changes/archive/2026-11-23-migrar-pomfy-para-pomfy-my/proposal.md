# Proposal

## Why

As rotas de catálogo de `api.pomfy.stream` (`/filme/<id>`, `/serie/<id>/<temporada>/<episódio>`, `/lista` e `/api/stats`) passaram a travar indefinidamente (> 110 s sem resposta), deixando todos os 10 casos da rodada online de 2026-11-23 inconclusivos por timeout de 120 s e o provedor `pomfy` como `🟠 Não verificado`. O portal oficial do serviço (`pomfy.stream/play` → `pomfy.online` → `pomfy.my`) continua operacional (~480 ms) e expõe por ID do TMDB os metadados e os endereços de embed do Flyfile em JSON, permitindo restaurar a resolução de HLS sem depender das rotas travadas de `api.pomfy.stream`.

## What Changes

1. Substituir a leitura da página HTML de iframe e a troca de `statusToken` em `api.pomfy.stream` pela consulta direta ao payload JSON de `https://pomfy.my/assistir/<tmdbId>/__data.json` (com `tipo=filme` para filmes e `tipo=serie&temporada=<S>&episodio=<E>` para séries).
2. Decodificar localmente o payload SvelteKit (`__data.json`) para ler título, ano, tipo e `watch.sources`, removendo a dependência de `cheerio-without-node-native` e do bloco `script-extract` no provedor.
3. Selecionar a opção Flyfile (`kind === "flyfile"` e `embedUrl` em `flyfile.app` ou `flyf.lat` no caminho `/embed/<id>`) diretamente de `watch.sources`; manter ausência reconhecida para redirect de título inexistente (`{"type":"redirect","location":"/"}`), episódio sem fontes (`watch.mode === "none"` ou `sources` vazio) e títulos publicados apenas no Byse (que continua exigindo captcha/PoW com `"captcha_required": true`).
4. Preservar a resolução de HLS no Flyfile (`api.flyfile.app/api/public/file/<id>` e `api.flyfile.app/api/streaming/assign/<id>`) com `X-Embed-Referrer: https://api.pomfy.stream/`, valor exigido pelo `videoSettings.embedWhitelist` da fonte, além de qualidade, idioma, legendas e formatação de stream atuais.
5. Atualizar os testes Node e fixtures em `test/pomfy.test.js` e `test/fixtures/pomfy/`, reconstruir os pacotes publicados (`providers/pomfy.js`, `gdrive/providers/pomfy.js`, `prism/providers/pomfy.js`), atualizar `docs/provider-investigation.md` (seção 3.19) e revalidar online em `providers.md`.

## Capabilities

### New Capabilities

### Modified Capabilities
- `pomfy-catalog`: Substitui a consulta de página HTML e troca de `statusToken` em `api.pomfy.stream` pela consulta direta ao `__data.json` de `pomfy.my`, mantendo a seleção de embed Flyfile, a triagem de Byse-only como ausência reconhecida, a resolução HLS na API do Flyfile e o contrato de streams.

## Impact

1. Código do provedor: `src/pomfy/extractor.js`, `src/pomfy/index.js` e saída empacotada em `providers/pomfy.js`, `gdrive/providers/pomfy.js` e `prism/providers/pomfy.js`.
2. Manifest: `src/manifest.json` (atualização de versão do `pomfy` para `1.1.0`, preservando ID, tipos suportados e formatos) e manifests gerados pelo build.
3. Testes e fixtures: `test/pomfy.test.js` e `test/fixtures/pomfy/` (troca das fixtures de página HTML e `play-token` pelas fixtures sanitizadas de `__data.json`).
4. Documentação: `docs/provider-investigation.md` (seção 3.19) e `providers.md` (após rodada online do pacote final).
5. Sem alteração de blocos em `src/_blocks/`, sem mudança de contrato global em `docs/arch.md` e sem novas dependências externas.
