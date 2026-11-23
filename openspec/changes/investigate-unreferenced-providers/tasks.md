# Tasks

## 1. Kairou pela interface atual

- [x] 1.1 Capturar respostas reais sanitizadas do `GET /api/extract` para um filme e uma série em `test/fixtures/kairou/`, com `sources` HLS/DASH, `audioTracks` e `subtitles`; confirmar que as fixtures não contêm URL de mídia real, token ou cookie e que `node --test test/kairou.test.js` as consome.
- [x] 1.2 Atualizar `src/kairou/extractor.js` para consultar `GET /api/extract` com `type`, `tmdbId`, `season`, `episode` e `imdbId` quando houver, ler `sources`, mapear `resolution`/`height`, `kind` `hls`/`mp4`, `audioTracks` e `subtitles`, triar `dash` e 4K e preservar a URL publicada; cobrir filme, série, ausência, erro HTTP, DASH, 4K e legenda em `test/kairou.test.js`.
- [x] 1.3 Rodar `node build.js kairou` e confirmar um caso positivo no pacote `prism/all/all/all` (por exemplo, filme TMDB 299536 ou série 1396 S1E1); somente após o positivo, adicionar `@healthCheck` e registrar a evidência sanitizada.
- [x] 1.4 Commitar a correção validada do Kairou antes de iniciar o AnimeZeY: `src/kairou/`, fixtures, `test/kairou.test.js`, spec `kairou-provider`, tag `@healthCheck` quando houver caso positivo, pacotes gerados (`providers/`, `gdrive/providers/` e `prism/providers/`) e a atualização de `docs/provider-investigation.md` no mesmo commit `feat(kairou): ...`, com `OpenSpec: investigate-unreferenced-providers` no corpo.

## 2. AnimeZeY pelo worker que responde

- [x] 2.1 Trocar o worker de busca em `src/animezey/search.js` para `animezey16082023.animezey16082023.workers.dev`, atualizar os testes/fixtures que citam o host e cobrir `429`/`5xx` sem fallback para os workers limitados; verificar com `node --test test/animezey.test.js`.
- [x] 2.2 Encontrar um título pelo worker que responde, confirmar TMDB e coordenadas e executar o caso no pacote `prism/all/all/all`; somente após o positivo, adicionar `@healthCheck` e registrar a evidência sanitizada.
- [ ] 2.3 Commitar a correção validada do AnimeZeY antes de iniciar o NoveFlix: `src/animezey/`, fixtures, `test/animezey.test.js`, spec `animezey-provider`, tag `@healthCheck` quando houver caso positivo, pacotes gerados e a atualização de `docs/provider-investigation.md` no mesmo commit `feat(animezey): ...`, com `OpenSpec: investigate-unreferenced-providers` no corpo.

## 3. NoveFlix e o novo player

- [ ] 3.1 Inspecionar uma novela atual e o embed `nflixpainel.cc/novela.php`, identificar como capítulo e mídia são publicados, capturar fixture sanitizada e registrar em `design.md` a decisão entre corrigir e desativar.
- [ ] 3.2 Se houver fluxo público reproduzível, atualizar `src/noveflix/` e a spec `noveflix-provider` com o novo caminho, cobrir capítulo dentro/fora da faixa, ausência e falha em `test/noveflix.test.js` e executar um caso positivo de temporada 1 antes de adicionar `@healthCheck`.
- [ ] 3.3 Se não houver fluxo público reproduzível, definir `enabled: false` em `src/manifest.json`, manter a entrada em `providers.md` como `⚫ Desativado` e registrar o motivo e o critério de reavaliação em `design.md`.
- [ ] 3.4 Commitar a decisão validada do NoveFlix antes de iniciar a seção 4: correção (`src/noveflix/`, fixtures, `test/noveflix.test.js`, spec `noveflix-provider`, tag `@healthCheck` quando houver caso positivo) ou desativação (`src/manifest.json`, `providers.md`, `design.md`), com pacotes gerados e a atualização de `docs/provider-investigation.md` no mesmo commit `feat(noveflix): ...` ou `chore(noveflix): ...`, com `OpenSpec: investigate-unreferenced-providers` no corpo.

## 4. EmbedMovies, RedeFlix e Donghuanosekai

- [ ] 4.1 Revisar os `embed` do catálogo EmbedMovies e os hosts `myembed.biz`/`playerflix.ink`; se nenhum player entregar mídia, desativar ou rejeitar conforme o critério do design e verificar `src/manifest.json`, `providers.md` e `rejected-providers.md`.
- [ ] 4.2 Commitar a decisão validada do EmbedMovies antes de iniciar o RedeFlix: `src/embedmovies/`, `test/embedmovies.test.js`, spec `embedmovies-provider`, `src/manifest.json`, `providers.md`, `rejected-providers.md`, `design.md` e `docs/provider-investigation.md` no mesmo commit, com `OpenSpec: investigate-unreferenced-providers` no corpo.
- [ ] 4.3 Revisar as rotas públicas do RedeFlix e o desafio Turnstile; sem rota pública utilizável, desativar ou rejeitar a entrada e registrar o impedimento sanitizado no design e no registry, se aplicável.
- [ ] 4.4 Commitar a decisão validada do RedeFlix antes de iniciar o Donghuanosekai: `src/redeflix/`, `test/redeflix.test.js`, `src/manifest.json`, `providers.md`, `rejected-providers.md`, `design.md` e `docs/provider-investigation.md` no mesmo commit, com `OpenSpec: investigate-unreferenced-providers` no corpo.
- [ ] 4.5 Repetir a checagem do Donghuanosekai depois da janela de indisponibilidade; se voltar, confirmar um caso positivo e anotar; se continuar em 522, desativar a entrada com `enabled: false` e registrar o motivo.
- [ ] 4.6 Commitar a decisão validada do Donghuanosekai antes de iniciar a seção 5: `src/donghuanosekai/`, `test/donghuanosekai.test.js`, `src/manifest.json`, `providers.md`, `design.md` e `docs/provider-investigation.md` no mesmo commit, com `OpenSpec: investigate-unreferenced-providers` no corpo.
- [ ] 4.7 Atualizar `docs/provider-investigation.md` com o método, as referências de código/teste e os limites observados de cada provedor investigado, sem URL de mídia, credencial ou hash.

## 5. Registro e cobertura

- [ ] 5.1 Atualizar `providers.md` para refletir recuperados, desativados e rejeitados; executar `node --test test/providers-catalog.test.js`.
- [ ] 5.2 Atualizar `rejected-providers.md` para as fontes rejeitadas, com categoria fechada, motivo, data e critério de reavaliação; executar `node --test test/rejected-providers.test.js` e confirmar que nenhum ID rejeitado está em `src/manifest.json`.
- [ ] 5.3 Conferir a cobertura pelo manifest: todo provedor ativo deve ter `@healthCheck`, ou estar desativado, ou estar rejeitado; registrar no design a lista final e a contagem. Adicionar um teste offline de cobertura se a conferência manual não for reproduzível.

## 6. Validação integrada

- [ ] 6.1 Executar `npm run lint`, `npm test` e `npm run build:min`; confirmar que nenhum arquivo gerado foi editado à mão e que as specs alteradas continuam válidas com `openspec validate investigate-unreferenced-providers`.
- [ ] 6.2 Para cada provedor recuperado, executar a verificação online completa com `npm run test:online -- --provider <id>` e `--record` somente quando os critérios de status forem atendidos; registrar o resultado sanitizado no design.
- [ ] 6.3 Revisar design, specs e relatórios para confirmar ausência de credenciais, cookies, tokens, URLs de mídia assinadas, links magnet e canal do ntfy.

## Workflow follow-up

- Arquivar somente quando os seis provedores tiverem decisão registrada e a rodada online dos recuperados estiver concluída.
- Cada provedor fecha com um commit próprio da correção ou decisão validada antes de iniciar o próximo; não agrupe provedores no mesmo commit.
- Se um provedor continuar sem decisão por indisponibilidade da fonte, manter a change aberta e declarar explicitamente o que ficou fora.
- Não atualizar o status público de um provedor apenas pelo caso de referência; a evidência de status é a verificação completa.
