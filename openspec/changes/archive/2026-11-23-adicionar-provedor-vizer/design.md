# Design

## Context

Ver `proposal.md` — Why. A investigação de 23/11/2026 observou:

1. **Catálogo.** `https://vizer.courses/` é um catálogo público em PT-BR (`lang="pt-br"`, `og:locale` `pt_BR`) com filmes em `/movie/<slug>`, séries em `/tv/<slug>?s=<temporada>&ep=<episódio>` e animes na mesma rota de série. A busca é `/pesquisar?t=<termo>`, mas não é necessária porque o player aceita o ID do TMDB.
2. **Player próprio.** A página de conteúdo embute `iframe` em `/player/index.php?id=<tmdbId>&t=<título>&p=<pôster>[&s=<temporada>&e=<episódio>]&audio=dub`. Os parâmetros `t` e `p` são dispensáveis: o player respondeu e entregou fontes somente com `id`, `audio` e as coordenadas do episódio. O `id` é o ID do TMDB (por exemplo, `1400940` para *Cara-de-Barro* e `66732` para *Stranger Things*).
3. **Bloqueio por contexto.** O player respondeu HTTP 403 sem `Referer` e HTTP 200 com `Referer` do próprio site. A resposta publica `CONFIG.sourcesToken` em um `<script>` e define `PHPSESSID` no `Set-Cookie`.
4. **Token de fontes.** `GET /player/sources.php?token=<token>` exige o `PHPSESSID` da página do player; sem o cookie responde 403 com `{"error":"invalid"}`. Com o cookie responde 200 e um JSON no formato `{"sources":[{"file":"/player/vod-redirect.php?token=<token>","label":"VOD DUB","subtitle":"","type":"video/mp4"}]}`. Título ou episódio ausente responde 404.
5. **Mídia final.** `/player/vod-redirect.php?token=<token>` responde 302 para um MP4 assinado em `*.r2.cloudflarestorage.com`. O MP4 final respondeu 206 a `Range: bytes=0-0` com `Content-Type: video/mp4`, sem `Referer`, `Origin` ou cookie. O token do redirecionamento e a assinatura do R2 são efêmeros (validade observada de poucas horas).
6. **Amostra.** O áudio dublado respondeu em filmes e séries consultados (`1400940`, `157336`, `693134`, `76600`, `155`, `27205`, `100088`, `93405`, `1399` e `37854`). O áudio legendado respondeu em `1400940` e respondeu 404 em `157336`, `100088` e `66732`. A página de *Stranger Things* na 4ª temporada listou os 9 episódios oficiais; *The Last of Us* na 2ª e *Round 6* na 2ª listaram 4 episódios cada, mostrando que a cobertura de episódios é parcial e definida pela lista da fonte.
7. **Contexto de execução.** As requisições usaram `fetch` público, sem conta, chave, login ou desafio anti-bot. O cookie é uma sessão anônima criada pela própria página; o token é publicado por ela e não é credencial de serviço. O runtime e o contrato de streams estão em `docs/arch.md`.

Os blocos reutilizados são `http`, `stream-build`, `custom-formatter`, `language-discovery` e `quality-discovery`; nenhum bloco novo é necessário.

## Goals / Non-Goals

**Goals:**

1. Consultar o player próprio do Vizer pelo ID do TMDB, sem busca textual, sem metadados do TMDB e sem `TMDB_API_KEY`.
2. Capturar a sessão anônima e o token de fontes publicados pela página, sem persistir cookie ou token.
3. Resolver `dub` e `leg` como opções independentes e isolar falhas por opção.
4. Selecionar somente MP4, resolver o redirecionamento até a URL final e montar streams completos com `buildStream` e `format`.
5. Cobrir o fluxo com testes Node offline e com uma rodada online do pacote final.

**Non-Goals:**

1. Raspar a página de conteúdo, a busca ou o catálogo, ou usar `TMDB_API_KEY` para descobrir título, ano ou tipo.
2. Integrar o servidor alternativo RedeFlix (`redeflixapi.click`) exibido no player; o provedor `redeflix` está desativado por desafio Turnstile e essa opção fica fora desta mudança.
3. Sondar a resolução real do MP4, baixar mídia, medir bitrate ou descobrir faixas embutidas.
4. Contornar Cloudflare, criar conta, usar chave, cachear URL assinada ou manter sessão entre execuções.
5. Criar bloco novo, alterar `docs/arch.md`, o contrato global ou o build.

## Decisions

### 1. Identidade, manifest e entrada

O provedor entra como `vizer`, nome `Vizer`, versão `1.0.0`, `supportedTypes` `["movie", "tv"]`, `formats` `["mp4"]`, `contentLanguage` `["pt"]` e logo `https` do favicon do domínio. A descrição em pt-BR informa que o catálogo oferece faixas dubladas e legendadas conforme o player.

`src/vizer/index.js` segue o contrato do app: `PROVIDER_NAME = 'Vizer'`, chamada a `extractStreams`, `sortByQuality` e único `console.error('[Vizer] ...')` na fronteira. `src/vizer/extractor.js` valida `tmdbId` numérico positivo, `mediaType` e, em série, temporada e episódio inteiros a partir de 1 antes de qualquer requisição. Entrada inválida lança `Entrada: ...`; o teste confere que nenhum `fetch` é chamado.

### 2. Consulta direta ao player

A URL é montada como texto com `URLSearchParams`, sem depender de `searchParams.set` atualizar `href` nem de iteração no polyfill dos apps. A base é `https://vizer.courses/player/index.php` e os parâmetros são:

1. `id=<tmdbId>` em filme e série.
2. `s=<temporada>&e=<episódio>` somente em série.
3. `audio=dub` ou `audio=leg`, uma requisição por opção.

`t` (título) e `p` (pôster) não são enviados, porque o player respondeu e entregou fontes sem eles. A página não é usada para confirmar título, ano ou tipo; a identidade é o ID do TMDB recebido do app.

A requisição usa `HEADER_PROFILES.page` do bloco `http` mais `Referer: https://vizer.courses/`. HTTP fora de 2xx é erro de contrato. O HTML precisa conter `sourcesToken`, lido com `extractScriptString(html, 'sourcesToken')` do bloco `script-extract`; ausência do token é erro de contrato, não ausência.

### 3. Sessão anônima e token de fontes

A página do player define `PHPSESSID`. O provedor lê o `Set-Cookie` da resposta com o mesmo cuidado do bloco de players do Doramas Online:

1. Usa `headers.getSetCookie()` quando existir, pega o primeiro par de cada cookie e junta com `; `.
2. Sem `getSetCookie`, usa `headers.get('set-cookie')` e fica com o primeiro par.
3. Cookie vazio é erro de contrato, porque `sources.php` responde 403 sem ele.

A consulta de fontes é `GET https://vizer.courses/player/sources.php?token=<token>`, com `HEADER_PROFILES.page`, `Referer` da URL do player e `Cookie` com os pares capturados. O token e o cookie valem somente para aquela execução; não há armazenamento, cache nem reutilização entre opções ou execuções.

A resposta é classificada assim:

1. HTTP 404: ausência daquela opção de áudio, sem aviso de falha.
2. HTTP 403 com corpo de erro, JSON inválido, `sources` ausente ou fora de array: falha de contrato daquela opção.
3. HTTP 200 com `sources` em array: a lista é processada; `sources` vazio é ausência.

### 4. Opções de áudio independentes

As opções são resolvidas em paralelo com captura individual, porque `Promise.allSettled` não foi confirmado no runtime. Cada opção tem três estados:

1. **Com streams:** as fontes válidas entram no resultado.
2. **Ausente:** HTTP 404 ou `sources` vazio não geram erro.
3. **Falha:** rede, HTTP diferente de 404, token, cookie, JSON ou estrutura alterada geram `console.warn('[Vizer] Opção <áudio> descartada: <causa>')`.

Se ao menos uma opção produzir stream, as falhas das demais não interrompem o resultado. Se nenhuma produzir stream e ao menos uma falhar, `extractStreams` lança um erro agregado com a causa de cada opção; `getStreams` registra e devolve `[]`. Se todas as opções estiverem ausentes, o resultado é `[]` sem erro.

### 5. Triagem e resolução do MP4

Cada item de `sources` é classificado antes de virar stream:

1. `type` deve começar com `video/mp4`; `application/dash+xml`, `mpegurl` ou tipo desconhecido é triagem, sem aviso de falha.
2. `file` deve ser texto não vazio e resultar em URL HTTP(S) após resolução contra `https://vizer.courses`.
3. `label` deve ser `VOD DUB` ou `VOD LEG`, de acordo com o áudio solicitado; rótulo ausente, divergente ou desconhecido é falha de contrato daquela fonte.
4. `subtitle` é opcional; quando preenchido, vira uma legenda com URL HTTP(S) resolvida contra o site e idioma `Português`. URL inválida gera aviso e omite somente a legenda.

A resolução da mídia depende do formato do `file`:

1. `/player/vod-redirect.php?token=<token>` é seguido com `fetch(file, { redirect: 'follow', headers: { ...HEADER_PROFILES.player, Range: 'bytes=0-0' } })`. A resposta precisa ser 200 ou 206, `response.url` precisa ser uma URL HTTP(S), e o corpo não é lido. A URL final é a do MP4 assinado no R2.
2. Qualquer outro `file` HTTP(S) é usado como URL de mídia direta, sem sonda adicional.
3. `response.url` ausente ou vazio é erro de contrato, não ausência.
4. A URL final é deduplicada em um `Set`; a primeira ocorrência na ordem das opções é preservada.

O `headers` do stream não é informado: o MP4 final respondeu 206 sem `Referer`, `Origin` ou cookie. O `Range` é usado somente na resolução, não no stream; o app ignora `Range` no playback.

### 6. Qualidade e idioma

**Qualidade.** O player não publica resolução no `sources`, no rótulo ou no nome do arquivo. O provedor não define `quality` e não passa `qualityHints` que sugiram uma resolução; o `buildStream` descobre localmente nos textos já obtidos e, sem correspondência, usa `Desconhecida`. Não há sonda de mídia só para descobrir resolução.

**Idioma.** A opção solicitada é a classificação confiável, confirmada pelo rótulo da resposta:

1. `dub` + `VOD DUB` → `LANGUAGE.DUBBED` (`Dublado`).
2. `leg` + `VOD LEG` → `LANGUAGE.SUBTITLED` (`Legendado`).
3. Rótulo ausente, desconhecido ou incompatível com o áudio solicitado → falha de contrato da fonte.

Como a fonte é PT-BR e o player separa as faixas por áudio, não há promoção de português sem região nem classificação de legenda estrangeira.

### 7. Montagem do stream

Cada fonte aceita vira:

```js
buildStream({
  url: finalUrl,
  format: { template: FORMATTER.AUTO, addon: 'Vizer', season, episode },
  language: option.language,
  provider: 'Vizer',
  type: 'mp4',
  subtitles, // somente quando a fonte publica
});
```

Não são informados `name`, `title`, `headers`, `size`, `seeders`, `peers` ou `infoHash`, porque a fonte não os fornece. `season` e `episode` entram no `format` somente em série, a partir do pedido do app. Título, ano e nome do arquivo não são usados: o player não os publica como metadado de release e o formato gerado pelo R2 é um nome técnico.

### 8. Ausência, falhas, logs e efemeridade

1. A validação de entrada lança antes da rede; `getStreams` registra `[Vizer] Falha em <tipo> <id>: Entrada: ...` e devolve `[]`.
2. A falha do player, do cookie, do token ou de todas as opções com fonte sobe como erro; `getStreams` registra e devolve `[]`.
3. HTTP 404 de `sources.php` e `sources` vazio são ausência, sem `console.error`.
4. A falha de uma opção ou de uma fonte gera `console.warn` com o áudio e a causa, sem URL de mídia, token ou cookie.
5. Nenhuma URL de mídia, token, cookie ou resposta bruta vai para fixture, documentação, relatório ou log.
6. Cada execução consulta o player, a sessão e o redirecionamento de novo; não há cache, `localStorage`, `AbortController` nem timeout próprio. O app controla a espera.
7. A página e o token podem variar entre execuções; o provedor não presume estabilidade nem tenta reproduzir uma execução anterior.

### 9. Testes e fixtures

O teste empacota `src/vizer/` com `buildProvider` nos formatos `gdrive` e `prism`, executa o pacote em `vm` com `fetch` simulado e `URL`/`URLSearchParams` reais, e não precisa de cheerio. As fixtures ficam em `test/fixtures/vizer/` e são sanitizadas: token, `PHPSESSID`, URL de mídia e assinatura substituídos por valores `fixture`/`example`, sem `X-Amz-`, `Signature` ou cookie real.

Casos previstos:

1. Filme dublado: player com token, `sources` com `VOD DUB`, redirecionamento 206 e stream `Dublado` com `type` `mp4`.
2. Filme legendado: `leg` com `VOD LEG` e stream `Legendado`.
3. Série: URL do player com `s`/`e`, `format` com temporada e episódio.
4. Só dublado: `leg` 404, um stream dublado e nenhum aviso de falha para a ausência.
5. Dublado e legendado: dois streams, idiomas distintos.
6. Falha isolada: `dub` 403 `invalid` e `leg` com fonte; stream legendado e `console.warn`.
7. Todas ausentes: `dub` e `leg` 404; `[]` sem `console.error`.
8. Todas falham: erro agregado e `[]` com `console.error`.
9. Player 403 ou sem `sourcesToken`: erro de contrato e `[]`.
10. `sources.php` sem cookie/403: erro de contrato; conferir que o cookie e o `Referer` foram enviados.
11. Tipo `application/dash+xml`: triagem, `[]` sem erro quando for a única fonte.
12. Fonte sem `file` ou com URL inválida: aviso e erro agregado quando for a única.
13. Redirecionamento final 403: aviso e erro agregado quando for a única.
14. URL final repetida: um stream.
15. Legenda vazia, preenchida e inválida.
16. Entrada inválida: nenhuma chamada de `fetch`.
17. Logs e fixtures sem URL de mídia, token ou cookie.
18. Contrato: `name`/`title` gerados, `addon` `Vizer`, `provider` `Vizer`, `type` `mp4`, ordenação por qualidade.

### 10. Documentação e status

`providers.md` ganha a linha `vizer` na tabela, com status inicial `🟠 Não verificado` e `—` na última verificação, porque ainda não há rodada online válida. A rodada do pacote final substitui o status conforme `docs/tests.md`, seção 7.

`docs/provider-investigation.md` ganha uma subseção na seção 3 para o método “player próprio com token de fontes e sessão anônima”: situação em uso, rotas, requisitos de `Referer` e cookie, formato de `sources`, resolução do redirecionamento, referência a `src/vizer/extractor.js` e `test/vizer.test.js`, e limites (qualidade não publicada, cobertura de episódios da fonte, alternativa RedeFlix fora do escopo e URLs efêmeras).

`docs/arch.md`, `src/_blocks/index.md` e `README.md` não mudam: nenhum contrato global, bloco ou comando novo.

## Risks / Trade-offs

1. **Dependência de `Referer` e da sessão anônima** → o player responde 403 sem eles. O provedor envia os dois e trata a falha como erro explícito; se a fonte endurecer a checagem, o provedor precisa de nova evidência.
2. **Token por opção de áudio** → cada título pode custar quatro requisições (duas páginas e duas listas), mesmo quando o legendado não existe. A alternativa de buscar a página de conteúdo para ler as faixas exigiria busca e abriria mão do ID do TMDB; o custo atual é aceitável e mantém o fluxo direto.
3. **URL assinada e efêmera** → cada execução resolve o redirecionamento de novo; o provedor não cacheia nem registra. Se o app demorar a iniciar a reprodução, a URL pode expirar; é limitação da fonte.
4. **Qualidade não publicada** → todos os streams saem como `Desconhecida`. Uma sonda de resolução seria uma mudança futura com custo de requisições e sem garantia de reprodução; não entra nesta proposta.
5. **Cobertura parcial do catálogo** → o legendado respondeu 404 em parte dos títulos e algumas séries listam menos episódios que o TMDB. O provedor devolve o que a fonte publica; ausência é reconhecida por 404, não inventada.
6. **Índice de episódios da fonte** → a URL usa `e=<índice>` da lista da série. Extras podem aparecer depois dos episódios oficiais (observado em *Stranger Things*), sem afetar os episódios oficiais; se a fonte intercalar extras no futuro, o mapeamento pode divergir e exigirá nova evidência.
7. **Alternativa RedeFlix fora do escopo** → títulos que só existem nesse servidor não serão cobertos. O provedor `redeflix` está desativado por Turnstile; incluir o servidor exigiria outra mudança e evidência de que o fluxo público voltou.
8. **Cloudflare e disponibilidade** → não houve desafio anti-bot na investigação. Se a fonte bloquear ou mudar o domínio, o erro é explícito e o provedor não contorna.
9. **Fixtures envelhecem** → o token, o cookie e o redirecionamento são efêmeros; as fixtures guardam somente a estrutura e os testes offline não comprovam o funcionamento online.
10. **Direitos autorais** → o provedor apenas localiza URLs públicas do player; não hospeda mídia, não contorna DRM nem autenticação. A disponibilidade dos títulos pode mudar sem aviso.

## Migration Plan

1. Criar `src/vizer/index.js` (contrato, validação, captura única, `sortByQuality`) e `src/vizer/extractor.js` (player, sessão, token, opções de áudio, MP4 e montagem).
2. Acrescentar a entrada `vizer` ao fim de `src/manifest.json` na versão `1.0.0`.
3. Criar as fixtures sanitizadas e `test/vizer.test.js` com os casos da seção 9.
4. Rodar `npm run lint`, `npm test` e `node build.js vizer`; conferir os três formatos e que nenhuma saída foi editada à mão.
5. Rodar `npm run build:min` e `npm run test:online -- --provider vizer --record`; atualizar `providers.md` com a rodada real.
6. Atualizar `docs/provider-investigation.md` na mesma mudança.
7. Rollback: remover `src/vizer/` e a entrada do manifest, reconstruir os formatos e reverter a documentação; não há dados persistidos, migração nem estado de servidor.

## Validation

1. **Investigação (23/11/2026).** `GET /player/index.php?id=1400940&audio=dub` respondeu 200 com `Referer` do site e 403 sem ele. A página publicou `sourcesToken` e `PHPSESSID`.
2. **Fontes.** `GET /player/sources.php?token=<token>` respondeu 403 `{"error":"invalid"}` sem o cookie e 200 com `sources` em array quando o cookie foi enviado. `id=1` e `id=99999999` responderam 404, tratados como ausência.
3. **Mídia.** O `file` `/player/vod-redirect.php?token=<token>` respondeu 302 para um MP4 em `*.r2.cloudflarestorage.com`; o MP4 final respondeu 206 a `Range: bytes=0-0` com `Content-Type: video/mp4`, sem `Referer`, `Origin` ou cookie.
4. **Áudio e episódios.** `1400940` entregou `VOD DUB` e `VOD LEG`; `66732` S1E1 entregou `VOD DUB` e o legendado respondeu 404. Filmes e séries da amostra entregaram dublado; o legendado foi ausência na maioria.
5. **Validação online (23/11/2026).** `npm run build:min` gerou os pacotes e `npm run test:online -- --provider vizer --record` aprovou o pacote `prism/all/all/all` como `🟢 Estável`: `movie 5/5` e `tv 3/5`, sem falhas nem casos inconclusivos. O caso de referência `@healthCheck movie 1400940` foi anotado depois dessa rodada; `npm run lint`, `npm test` e `node build.js vizer` passam.
