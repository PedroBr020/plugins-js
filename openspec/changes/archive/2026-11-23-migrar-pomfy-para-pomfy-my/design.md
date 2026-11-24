# Design

## Context

Ver `proposal.md` — Why. A investigação ao vivo de 23/11/2026 confirmou três fatos:

1. **Falha em `api.pomfy.stream`:** páginas estáticas (`/`, `/changelog`, `/catalogo`) e rotas sem banco (`/api/play-token?t=invalid` → `400`, `/filme/680` sem `Sec-Fetch-Dest: iframe` → `403`) respondem em 100–550 ms, mas todas as rotas dinâmicas de catálogo (`/filme/<id>` e `/serie/<id>/<t>/<e>` com `Sec-Fetch-Dest: iframe`, `/lista?tipo=filmes`, `/lista?tipo=series`, `/api/stats`) travam por mais de 110 s, fazendo todos os 10 casos da rodada online de 2026-11-23 expirarem em 120 s.
2. **Catálogo vivo em `pomfy.my`:** `https://pomfy.stream/play` redireciona (`308`) para `https://pomfy.online`, que redireciona (`301`) para `https://pomfy.my/`. O site SvelteKit responde em ~480 ms tanto em `/assistir/<id>/__data.json` quanto em `/api/watch-sources`, sem exigir `Sec-Fetch-Dest: iframe`, cookies ou `TMDB_API_KEY`.
3. **Players e cobertura:** nos catálogos completos de `test/online/catalogs/` (69 filmes e 53 séries), `pomfy.my` tem 30 filmes e 20 séries (todos com `byse`), sendo **9 filmes (13,0%)** e **3 séries (5,7%: `1622`, `87108`, `94997`)** com opção `flyfile`. Todos os **12/12** embeds Flyfile responderam `200 READY` na API pública do Flyfile (com `X-Embed-Referrer: https://api.pomfy.stream/`), `assign` `200` e `master.m3u8` `200` com `#EXTM3U`. Já o `byse` (`pomfy-cdn.shop`) retornou `"captcha_required": true` em `/api/videos/<code>/embed/settings` e exige desafio PoW/captcha no bundle (`pow-*.js` + `/embed/captcha`), mantendo-se fora de escopo.

## Goals / Non-Goals

**Goals:**

1. Restaurar o provedor `pomfy` migrando a descoberta do catálogo de `api.pomfy.stream` para `https://pomfy.my/assistir/<id>/__data.json`.
2. Reduzir o fluxo de 4 para 3 requisições por título (`__data.json` → `public/file/<id>` → `streaming/assign/<id>`) e remover `cheerio-without-node-native` e `script-extract` do provedor.
3. Validar identidade (`id` e `tipo`) e estrutura do payload SvelteKit para diferenciar ausência reconhecida de erro de contrato.
4. Preservar integralmente a resolução HLS no Flyfile, a classificação de idioma, as legendas externas, a formatação de stream e a sanitização de logs.
5. Revalidar o provedor offline (`npm run lint`, `npm test`, `node build.js pomfy`) e online (`npm run build:min` e `npm run test:online -- --provider pomfy --record`), atualizando `providers.md` no formato vigente e `docs/provider-investigation.md`.

**Non-Goals:**

1. Integrar o player Byse (`pomfy-cdn.shop`), resolver PoW/captcha ou usar serviços externos de bypass.
2. Criar bloco compartilhado para decodificação de `__data.json` SvelteKit (primeiro consumidor no repositório; YAGNI).
3. Alterar a API do Flyfile, o `X-Embed-Referrer`, o contrato global em `docs/arch.md` ou os catálogos em `test/online/catalogs/`.

## Decisions

### 1. Endpoint de catálogo: `__data.json` em vez de `/api/watch-sources`

O provedor consulta `GET https://pomfy.my/assistir/<tmdbId>/__data.json`:

1. Filme: `https://pomfy.my/assistir/<id>/__data.json?tipo=filme`
2. Série: `https://pomfy.my/assistir/<id>/__data.json?tipo=serie&temporada=<S>&episodio=<E>`

A query é montada explicitamente como string (`URLSearchParams`), evitando mutação de `URL.searchParams` (restrição do QuickJS em `docs/arch.md`).

Motivo da escolha sobre `/api/watch-sources`: em uma única chamada HTTP (~480 ms), `__data.json` devolve `id`, `tipo`, `title`, `year` e `watch: { mode, sources }`. O endpoint `/api/watch-sources` devolve apenas `{ mode, sources }` e exigiria uma segunda requisição ou consulta ao TMDB para preencher título e ano no `format`. Além disso, passar `tipo=filme` ou `tipo=serie` na query desambigua colisões de ID numérico do TMDB entre filmes e séries (testado ao vivo: `1396?tipo=filme` e `680?tipo=serie` respondem `{"type":"redirect","location":"/"}`).

Alternativa descartada: partir de `https://pomfy.online` e seguir o `301` para `pomfy.my` em cada chamada. Acrescentaria um salto HTTP extra em todo pedido sem benefício; se o domínio voltar a migrar no futuro, a troca é uma constante isolada (`CATALOG_BASE`).

### 2. Decodificação local do payload SvelteKit (`__data.json`)

O `__data.json` do SvelteKit serializa cada nó de `nodes[]` com uma tabela plana (`data`), em que índices numéricos referenciam entradas da própria tabela (`-1` = `undefined`, `-2` = `null`, `-3` = `NaN`, `-4` = `Infinity`, `-5` = `-Infinity`, `-6` = `-0`).

Um decodificador local iterativo/recursivo com proteção contra ciclo (`Set` de índices em visita) e validação de limites resolve `nodes[1].data` (nó da página `/assistir/[id]`) em cerca de 25 linhas de JavaScript puro, sem dependências externas e compatível com ES2016/QuickJS.

Regras de interpretação da resposta:

1. `payload.type === 'redirect'` com `location === '/'`: ausência reconhecida (título não cadastrado ou tipo incompatível).
2. `payload.type === 'data'` com `Array.isArray(payload.nodes)`: localiza o nó de página (`nodes[1]` ou o último nó `type === 'data'` cujo objeto raiz contém `watch`). Se não houver nó `type === 'data'` válido, lança erro de catálogo.
3. No objeto decodificado da página:
   - `String(page.id)` precisa coincidir com `request.tmdbId` e `page.tipo` precisa coincidir com `'filme'` (para `movie`) ou `'serie'` (para `tv`); divergência lança erro de catálogo.
   - `page.watch` precisa ser objeto com `Array.isArray(page.watch.sources)`; ausência ou tipo inválido lança erro de catálogo.
   - `title` e `year` (convertido para inteiro de 4 dígitos quando válido) são opcionais para o `format`.

Alternativa descartada: raspar o HTML de `/assistir/<id>` com `cheerio`. O HTML não carrega o JSON limpo das fontes sem interpretar os scripts inline do SvelteKit e manteria a dependência de `cheerio-without-node-native` sem necessidade.

### 3. Seleção do embed Flyfile e manutenção do `X-Embed-Referrer`

Em `watch.sources`, o provedor percorre os itens e seleciona o primeiro item objeto cujo `kind` seja `'flyfile'` (case-insensitive) com `embedUrl` válido em host `flyfile.app` ou `flyf.lat` e caminho `/embed/<id>`.

1. Se `watch.sources` estiver vazio (`mode: "none"`) ou nenhum item for um embed Flyfile válido (ex.: lista só com `kind: "byse"`), o resultado é **ausência reconhecida** (`[]`, sem `console.error`).
2. Na consulta à API pública do Flyfile (`api.flyfile.app/api/public/file/<id>` e `api.flyfile.app/api/streaming/assign/<id>`), o cabeçalho `X-Embed-Referrer` permanece `https://api.pomfy.stream/`. A investigação comprovou em 12/12 arquivos que `videoSettings.embedWhitelist` continua restrito a `api.pomfy.stream` e rejeita `https://pomfy.my/` com `403 DOMAIN_NOT_ALLOWED`.

### 4. Etapas, logs, sanitização e versão

1. As etapas do `request.stage` passam a ser `Entrada`, `Catálogo`, `Arquivo` e `Streams` (unificando as antigas `Página` e `Player`, já que não existe mais troca de `statusToken`).
2. `sanitizeMessage` continua mascarando URLs e hashes longos (inclusive o campo `token` de `watch.sources`, que nunca é lido nem incluído em logs).
3. `src/manifest.json` sobe `pomfy.version` de `1.0.0` para `1.1.0`; `logo` (`https://api.pomfy.stream/apipomfywhiteblue.png`), `supportedTypes` (`["movie", "tv"]`), `formats` (`["m3u8"]`) e `contentLanguage` (`["pt"]`) permanecem inalterados. A tag `@healthCheck movie 680` em `src/pomfy/index.js` continua válida porque o filme `680` tem Flyfile pronto em `pomfy.my`.

### 5. Testes, fixtures e documentação

1. Remover as fixtures antigas de `api.pomfy.stream` (`page-movie.html`, `page-series.html`, `page-unavailable.html`, `play-token-*.json`) e substituí-las por fixtures sanitizadas do `__data.json` (`data-movie-dual.json`, `data-series-flyfile.json`, `data-movie-byse.json`, `data-episode-empty.json`, `data-redirect.json`), mantendo as fixtures Flyfile (`file-*.json`, `assign.json`).
2. Atualizar `test/pomfy.test.js` para cobrir o novo fluxo (filme com Flyfile + Byse, série com Flyfile em `flyf.lat`, Byse-only, redirect de ausência, episódio vazio, JSON/SvelteKit inválido, `tipo`/`id` divergente, HTTP 500, contrato Flyfile e sanitização das fixtures e logs).
3. Atualizar `docs/provider-investigation.md` (seção 3.19) registrando a migração de `api.pomfy.stream` para `pomfy.my/__data.json`, a permanência do `X-Embed-Referrer: https://api.pomfy.stream/` no Flyfile e a confirmação de `"captcha_required": true` no Byse.

## Risks / Trade-offs

1. **Baixa cobertura do Flyfile em séries (3/53 = 5,7% no catálogo online)** → em uma amostra aleatória de 5 séries na verificação online, ~74% das rodadas tendem a retornar `0/5` em `tv`, classificando a rodada como `Parcial` (ou `Instável` se os 5 filmes também caírem fora dos 9/69) no terminal e no relatório local. Mitigação: a limitação de cobertura Flyfile-only já é documentada na descrição do manifest, na spec e no guia; a rodada online registra o resultado real com `--record` no formato vigente de `providers.md`, sem manipular semente ou catálogo.
2. **Acoplamento ao formato interno `__data.json` do SvelteKit** → uma atualização do frontend `pomfy.my` pode alterar a posição do nó ou a estrutura de `watch`. Mitigação: o decodificador valida explicitamente `type`, `nodes`, `id`, `tipo` e `watch.sources`, lançando erro de catálogo visível em vez de falhar silenciosamente; `/api/watch-sources` fica documentado como alternativa direta caso o `__data.json` mude.
3. **Dependência do `embedWhitelist` do Flyfile em `api.pomfy.stream`** → se o Flyfile atualizar a whitelist para `pomfy.my` e remover `api.pomfy.stream`, `public/file` passará a responder `403`. Mitigação: constante isolada (`EMBED_REFERRER`) e erro explícito em HTTP 403.
4. **Migração futura de domínio (`pomfy.my`)** → o domínio de exibição já migrou de `pomfy.online` para `pomfy.my`. Mitigação: `CATALOG_BASE` centralizado em uma constante e redirecionamento oficial documentado via `pomfy.stream/play`.

## Migration Plan

1. Atualizar `src/pomfy/extractor.js` e `src/pomfy/index.js` conforme `specs/pomfy-catalog/spec.md` e este design.
2. Atualizar a versão e descrição (se necessário) em `src/manifest.json`.
3. Atualizar `test/fixtures/pomfy/` e `test/pomfy.test.js`.
4. Executar `npm run lint`, `npm test` e `node build.js pomfy`, seguido de `npm run build:min`.
5. Executar `npm run test:online -- --provider pomfy --record` para registrar o resultado real da rodada na linha `pomfy` de `providers.md` no formato vigente da tabela (10 ou 12 colunas).
6. Atualizar `docs/provider-investigation.md` (seção 3.19).
7. Rollback: reverter o commit da mudança; não há estado persistido nem alterações em blocos compartilhados.
