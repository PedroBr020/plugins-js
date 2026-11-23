# Tasks

## 1. Base do provedor e manifest

- [x] 1.1 Criar `src/torrentio/index.js` com `PROVIDER_NAME = 'Torrentio'`, chamada a `extractStreams`, `sortByQuality` e captura única `console.error('[Torrentio] ...')`; verificar com `node build.js torrentio` que o pacote CommonJS é gerado sem erro.
- [x] 1.2 Criar `src/torrentio/extractor.js` com o esqueleto de `extractStreams`, validação de `tmdbId`/`mediaType`/temporada/episódio e erro de entrada antes da rede; verificar com um caso em `test/torrentio.test.js` que entrada inválida não chama `fetch`.
- [x] 1.3 Adicionar a entrada `torrentio` ao fim de `src/manifest.json` (nome `Torrentio`, versão `1.0.0`, tipos `movie`/`tv`, formatos `magnet`/`torrent`, idiomas `pt` e `en`, logo `https` do favicon e descrição do acervo global com fallback de inglês) e a linha `| \`torrentio\` | — | — | — | — | — | — | P2P | 🟠 Não verificado | — |` em `providers.md`; verificar com `node --test test/manifest.test.js test/providers-catalog.test.js`.

## 2. Consulta e leitura da resposta

- [x] 2.1 Implementar a consulta por IMDb com `getMediaInfo`, rota de filme e rota de série `:temporada:episódio`, configuração `limit=500|sort=seeders` e `fetchJson` com perfil `api`; verificar testes de filme, série, TMDB sem IMDb, HTTP fora de 2xx, JSON inválido e `streams: []`.
- [x] 2.2 Ler `streams[]` com `infoHash`, `fileIdx`, `behaviorHints.filename`, `sources`, `title` e `name`, separando as linhas de release, arquivo, metadados e idiomas; verificar com fixtures de filme e série que os campos são extraídos sem `url` própria.
- [x] 2.3 Extrair seeders, tamanho, tracker e flags do `title`, preservando `size` em texto e convertendo o tamanho para `xl`; verificar testes de linha completa, linha parcial e item sem metadados.

## 3. Magnet, série e triagem

- [x] 3.1 Montar o magnet com `xt`, `dn`, `xl` e `tr` a partir de `infoHash`, release, tamanho e trackers de `sources`, passando por `readMagnet` para normalizar o hash e acrescentar trackers de reserva quando não houver `tr`; verificar testes de magnet completo, sem trackers e com hash inválido.
- [x] 3.2 Em série, exigir `fileIdx` inteiro maior ou igual a zero e confirmar temporada e episódio em `behaviorHints.filename` com `episodeTarget`; verificar testes de episódio avulso, pacote com índices diferentes para o mesmo hash, `fileIdx` ausente e nome divergente, sem chamada a `torrent-files`.
- [x] 3.3 Em filme, usar magnet e descartar coleções com `isCollectionTitle`; mesclar duplicatas por hash (filme) e hash + índice (série), unindo trackers e mantendo os melhores metadados, limitar a 500 candidatos e verificar testes de coleção, hash repetido, união de trackers e limite.

## 4. Idioma, montagem e falhas

- [x] 4.1 Implementar a classificação de idioma em quatro grupos internos: português explícito/flag PT em um dos quatro valores PT; inglês sem português em `Gringo` com marca interna de inglês; outro idioma estrangeiro ou `Dual`/`Multi`/`Tri Áudio` sem português em `Gringo` com marca de outro; ausência de evidência em `Idioma Desconhecido`; verificar testes de dublado, legendado, `(Não PT-BR?)`, `Dual Audio`, inglês, russo, bandeira `🇵🇹`/`🇧🇷` e release sem idioma.
- [x] 4.2 Agrupar os candidatos por qualidade normalizada e manter no máximo um por grupo: `pt` vence `en`; sem `pt`, o melhor `en` preenche a qualidade; `other` e `unknown` são descartados; dentro do mesmo grupo, fica o de mais seeders; verificar testes de 4K inglês + 1080p português, português vencendo inglês na mesma qualidade, russo descartado, duas opções PT na mesma qualidade e lista vazia sem PT/EN.
- [x] 4.3 Montar cada stream com `buildStream` e `format` (`FORMATTER.AUTO`, `addon` `Torrentio`, título/ano, temporada/episódio, filename, folderName/folderSize, source e detalhes observados), `provider` do tracker, `type` `magnet`/`torrent`, seeders e tamanho; verificar que `name`/`title` vêm do formatador, que a lista final tem no máximo um por qualidade, sai ordenada por qualidade e que `headers`, `subtitles` e `peers` não são inventados.
- [x] 4.4 Isolar item inválido com `console.warn('[Torrentio] ...')`, agregar o erro quando nenhum stream sair e algum item falhar e manter a ausência sem erro quando a fonte devolver lista vazia; verificar testes de um item válido com um inválido, todos inválidos, lista vazia e erro fatal em `getStreams`.

## 5. Fixtures, documentação e suíte

- [x] 5.1 Criar fixtures sanitizadas em `test/fixtures/torrentio/` para filme global, série avulsa, pacote, hash repetido com trackers diferentes, conjunto com PT/inglês/russo e duas opções PT na mesma qualidade, ausência e item malformado, sem magnet real, URL assinada, token ou chave; verificar por busca no diretório e pela suíte `node --test test/torrentio.test.js`.
- [x] 5.2 Registrar o método em `docs/provider-investigation.md` na seção 3.53, com rotas, linhas do `title`, `fileIdx` por episódio, montagem do magnet, mesclagem por hash, classificação de idioma, seleção de um por qualidade com português/inglês, referências de código/teste e limites; verificar por leitura e confirmar que `docs/arch.md` e `src/_blocks/index.md` não mudaram.
- [x] 5.3 Rodar `npm run lint`, `npm test` e `node build.js torrentio`; confirmar que não há novas falhas, que os três pacotes foram gerados e que `providers.md`/`src/manifest.json` continuam em sincronia.

## 6. Verificação online e fechamento

- [x] 6.1 Rodar `npm run build:min` e `npm run test:online -- --provider torrentio --record`, com `TMDB_API_KEY` no ambiente; registrar o resultado em `providers.md` e na seção `Validation` do `design.md`.
- [x] 6.2 Revisar o relatório em `test/artifacts/online/` e confirmar que nenhuma URL assinada, token, chave ou magnet real foi versionado; verificar com `git status` e leitura dos arquivos gerados.
- [x] 6.3 Confirmar que `providers/torrentio.js`, `gdrive/providers/torrentio.js`, `prism/providers/torrentio.js` e os manifests foram regenerados pelo build; verificar com `git diff --stat` e `node --test test/manifest.test.js`.

## Workflow follow-up

- Arquivar a mudança somente depois da revisão e da evidência online, ou declarar explicitamente o que ficou fora.
- A rodada online positiva confirmou o caso de referência `@healthCheck movie 24428` (`Os Vingadores`), já anotado no JSDoc de `getStreams` em `src/torrentio/index.js`.
