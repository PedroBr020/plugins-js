# Tasks

## 1. Bases e endereços

- [ ] 1.1 Acrescentar `MIRROR_URL` e `CATALOGS` em `src/cineveo/site.js`, com `cineveo` (página do episódio) e `pobreflixfree` (`episodeDetails`), e verificar que `node --test test/cineveo.test.js` continua passando com os valores padrão.
- [ ] 1.2 Parametrizar `detailUrl` e `episodePageUrl` com base opcional e criar `episodeDetailsUrl`; verificar as URLs geradas para as duas bases em teste unitário e conferir que as chamadas antigas sem base não mudam.
- [ ] 1.3 Criar `assertBaseOrigin(url, base, etapa)` para exigir HTTPS e a mesma origem da base; verificar com um caso de URL externa que o erro é de base, não de ausência.

## 2. Extração por base

- [ ] 2.1 Refatorar `src/cineveo/extractor.js` em `resolveCatalog` e `extractStreams`, mantendo o fluxo de filme, seleção de episódio e servidores do Cineveo; verificar os 17 casos atuais de `test/cineveo.test.js`.
- [ ] 2.2 Implementar `fetchEpisodeDetails` e `readEpisodeDetails` para a base secundária, validando `type`, `series.tmdb_id`, `episode.season/episode.episode` e lendo `servers.dub[]`/`servers.leg[]`; verificar com teste de episódio confirmado e de `servers` vazio.
- [ ] 2.3 Tratar `episodeDetails` sem `series`/`episode`, JSON inválido e coordenada ilegível como falha da base, e coordenada divergente como ausência; verificar cada ramo com teste e fixture.
- [ ] 2.4 Adicionar fixtures sanitizadas em `test/fixtures/cineveo/` para o detalhe de filme do espelho, o `episodeDetails` do espelho e o 404 documentado; verificar que nenhuma fixture contém URL de mídia real, token ou cookie.

## 3. Fallback e fronteira de erro

- [ ] 3.1 Fazer `extractStreams` consultar o espelho somente após falha da base principal, encerrando em sucesso ou ausência da principal; verificar com teste que conta as chamadas por host e não chama o espelho nos dois casos.
- [ ] 3.2 Tratar "todas as opções da base principal falharam" como falha da base e consultar o espelho; verificar com teste de filme com todos os servidores inválidos e espelho válido.
- [ ] 3.3 No sucesso do espelho, devolver os streams e registrar `console.warn` com a causa saneada da principal; verificar a mensagem e a ausência de URL/token no log.
- [ ] 3.4 Na ausência do espelho, devolver `[]` com o aviso da falha da principal; verificar que não há `console.error` nesse caso.
- [ ] 3.5 Quando as duas bases falharem, subir o erro agregado e verificar que `getStreams` registra `[Cineveo] Bases:` e devolve `[]`.
- [ ] 3.6 Verificar a origem final da API e da página do episódio; um redirecionamento para host externo deve virar falha da base, não stream.
- [ ] 3.7 Rodar `node --test test/cineveo.test.js` e `npm test` sem rede e conferir os novos casos de espelho, ausência, identidade divergente e deduplicação preservada.

## 4. Manifest e documentação

- [ ] 4.1 Atualizar `src/manifest.json`: Cineveo `1.1.0` e descrição com o espelho Pobreflix Free; verificar com `node --test test/manifest.test.js`.
- [ ] 4.2 Atualizar a linha do `cineveo` em `providers.md` para `🟠 Não verificado`, com os resultados zerados e a data da última verificação preservada; verificar com `node --test test/providers-catalog.test.js`.
- [ ] 4.3 Atualizar `docs/provider-investigation.md` §3.49 com a variação de espelho do mesmo catálogo, o `episodeDetails` e os limites; conferir os links relativos e a ausência de URL de mídia ou token.
- [ ] 4.4 Conferir que `rejected-providers.md` não muda e que nenhuma spec existente além de `cineveo-catalog` é alterada.

## 5. Build e lint

- [ ] 5.1 Rodar `node build.js cineveo` e verificar os pacotes `providers/cineveo.js`, `gdrive/providers/cineveo.js` e `prism/providers/cineveo.js`.
- [ ] 5.2 Rodar `npm run lint` e corrigir qualquer violação de runtime, JSDoc ou estilo.
- [ ] 5.3 Rodar `npm run build:min` e verificar que os três pacotes minificados e os manifests de instalação foram gerados.

## 6. Verificação online

- [ ] 6.1 Rodar `npm run test:online -- --provider cineveo --record` com a chave só no ambiente e conferir a resolução de filme e série no pacote `prism/all/all/all`.
- [ ] 6.2 Atualizar `providers.md` com o resultado real da rodada, o status e a data; verificar o status coerente com `test/providers-catalog.test.js`.
- [ ] 6.3 Revisar fixtures, logs, relatório e documentação para confirmar que não há URL de mídia, token, cookie ou hash de arquivo.

## Workflow follow-up

- Arquivar a mudança depois da revisão e da rodada online, ou declarar explicitamente o que ficou fora.
- Verificar o resultado arquivado e a spec `cineveo-catalog` sincronizada.
