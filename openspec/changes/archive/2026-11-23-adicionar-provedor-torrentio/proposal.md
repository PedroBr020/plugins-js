# Proposal

## Why

O Torrentio é um addon público do Stremio que agrega trackers e devolve magnets P2P por IMDb, sem conta e sem chave. A fonte foi sugerida com um script de referência, mas o script usa uma chave TMDB fixa e configuração de debrid com chave/API, ambos incompatíveis com as regras do repositório. O mantenedor autorizou o agregador global com saída restrita: no máximo um resultado por qualidade, português primeiro e inglês apenas quando a qualidade não tiver português.

## What Changes

1. Novo provedor `torrentio` em `src/manifest.json`: nome `Torrentio`, versão `1.0.0`, `supportedTypes` `["movie", "tv"]`, `formats` `["magnet", "torrent"]`, `contentLanguage` `["pt", "en"]` e descrição que declara o acervo global com saída em português e inglês.
2. Consulta pública `GET https://torrentio.strem.fun/stream/movie/<imdbId>.json` e `GET .../stream/series/<imdbId>:<temporada>:<episódio>.json`, usando o IMDb obtido do TMDB pelo bloco `tmdb-info`; sem `TMDB_API_KEY` fixa no código.
3. Configuração da consulta com `limit=500|sort=seeders` para buscar até o máximo da fonte e cobrir as qualidades; a seleção final fica em no máximo um por qualidade. Nenhuma seleção de tracker.
4. Leitura de `streams[]`: `infoHash`, `fileIdx`, `behaviorHints.filename`, `sources`, seeders, tamanho, tracker e linha de idiomas. Magnet montado com `xt`, `dn`, `xl` e `tr`; hash validado em hexadecimal de 40 caracteres. Duplicatas são mescladas por `infoHash` em filme e por `infoHash` + `fileIdx` em série, com união de trackers e os melhores metadados.
5. Em série, `torrent://<hash>/<fileIdx>` somente quando o índice fornecido pela fonte e o nome do arquivo confirmam a temporada e o episódio; sem índice ou sem confirmação, a opção é descartada. Em filme, magnet; coleções de filmes são descartadas.
6. Idioma por stream: evidência de português vira um dos quatro valores PT do enum; inglês sem português vira `Gringo` com evidência de inglês; outro idioma estrangeiro vira `Gringo`, mas é descartado na seleção; sem evidência, `Idioma Desconhecido`, também descartado. `Dual`/`Multi`/`Tri Áudio` sem evidência de português não contam como português. A convenção de `Dual Áudio` como português, válida em fonte PT-BR, não é aplicada ao agregador global.
7. A lista final tem no máximo um stream por qualidade normalizada. Em cada qualidade, o provedor prefere português (qualquer um dos quatro valores PT, incluindo `(Não PT-BR?)`); se não houver português naquela qualidade, usa inglês; outros idiomas e `Idioma Desconhecido` são descartados. Entre candidatos da mesma qualidade e do mesmo grupo, fica o de mais seeders.
8. Nenhuma opção de debrid, nenhum `onSettings`/`hasSettings`, nenhuma chave fixa e nenhuma conta. O script anexo serve apenas como referência de campos e não é copiado.
9. Todo stream montado com `buildStream` e `format` (`FORMATTER.AUTO`, `addon` `Torrentio`), com `provider` do tracker, `type` `magnet` ou `torrent`, seeders, tamanho e detalhes da release; lista ordenada por qualidade.
10. Falha de item isolado gera `console.warn('[Torrentio] ...')` e preserva os demais; HTTP, JSON ou `streams` inválido sobe até `getStreams`, que registra `console.error('[Torrentio] ...')` e devolve `[]`. `streams: []` é ausência.
11. Testes Node offline com fixtures sanitizadas, build dos três formatos, linha em `providers.md` com `🟠 Não verificado`, registro do método em `docs/provider-investigation.md` e rodada online do pacote final.

## Capabilities

### New Capabilities

- `torrentio-provider`: consulta do addon público Torrentio por IMDb, leitura dos streams P2P, uso do índice de episódio fornecido pela fonte, classificação de idioma em acervo global e seleção de no máximo um resultado por qualidade, com português primeiro e inglês como fallback.

### Modified Capabilities

Nenhuma. A classificação global é específica desta fonte e não altera o enum `LANGUAGE`, a convenção `Dual/Tri Áudio` de fontes PT-BR nem o contrato do manifest.

## Impact

1. Código: `src/torrentio/` (entrada e extrator), reutilizando `tmdb-info`, `http`, `torrent-release`, `stream-build`, `custom-formatter`, `language-discovery` e `quality-discovery`; nenhum bloco novo.
2. Manifest e saída: `src/manifest.json`, `providers/torrentio.js`, `gdrive/providers/torrentio.js`, `prism/providers/torrentio.js` e manifests de formato gerados pelo build.
3. Testes: `test/torrentio.test.js` e fixtures em `test/fixtures/torrentio/`.
4. Documentação: `providers.md` e `docs/provider-investigation.md`.
5. Serviços externos: `torrentio.strem.fun` (API pública) e o cache público de metadados já usado pelo bloco `torrent-files`, se necessário. Sem conta, sem chave e sem debrid.
6. Segurança: a chave TMDB fixa do script anexo não entra no repositório; o provider usa a `TMDB_API_KEY` que o app entrega ao plugin.
7. Sem mudança de contrato global, build, dependências, `docs/arch.md` ou `src/_blocks/index.md`.
