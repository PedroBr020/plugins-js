# Proposal

## Why

O TheRARBG tem acervo global, mas o provedor descarta toda release sem termo de português no nome antes do Verifile. Duas rodadas online (20/11 e 23/11/2026) terminaram com `movie 0/5` e `tv 0/5`; em 23/11, sete títulos populares na API somaram 145 a 200 torrents cada e nenhum release trazia termo PT. O mantenedor autorizou o mesmo recorte já proposto para o Torrentio: português primeiro e inglês apenas quando a qualidade não tiver português, com no máximo um stream por qualidade.

## What Changes

1. A entrada `therarbg` do manifest passa a `contentLanguage` `["pt", "en"]`, com descrição que declara o acervo global em português e inglês, e versão nova.
2. O termo de português deixa de ser pré-requisito de candidatura. Releases sem termo PT continuam candidatas e o idioma é comprovado pelas faixas de áudio do Verifile.
3. `classifyTracks` passa a classificar áudio inglês sem português como `Gringo`, com marca interna de inglês; outros idiomas estrangeiros continuam como descarte e o português mantém a precedência atual.
4. O idioma de cada stream é classificado por evidência: português elegível vira um dos quatro valores PT do enum; inglês sem português vira `Gringo`; outro idioma estrangeiro vira `Gringo` sem prioridade e é descartado; sem evidência fica `Idioma Desconhecido` e é descartado.
5. A seleção final fica limitada a no máximo um stream por qualidade normalizada. Em cada qualidade, português vence inglês; sem português, o melhor inglês preenche a qualidade; empate de grupo e qualidade fica com mais seeders.
6. As seis confirmações por pedido passam a ser escolhidas para cobrir qualidades distintas, com português primeiro e episódio avulso antes de pacote; a exigência de `verifile=verified`, o limite de seis, a concorrência e o tratamento de HTTP 429 permanecem.
7. A lista final é ordenada por qualidade, do maior para o menor, e mantém a montagem atual por `buildStream` e `format`.
8. `providers.md` e `docs/provider-investigation.md` são atualizados; a rodada online do pacote final registra o novo status.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `therarbg-provider`: classificação de idioma com inglês como fallback comprovado, seleção de no máximo um stream por qualidade e escolha das confirmações por qualidade.

## Impact

1. Código: `src/therarbg/extractor.js` e `src/therarbg/classify.js`; nenhum bloco novo.
2. Manifest e saída: `src/manifest.json`, `providers/therarbg.js`, `gdrive/providers/therarbg.js`, `prism/providers/therarbg.js` e manifests de formato gerados pelo build.
3. Testes: `test/therarbg.test.js` e fixtures existentes em `test/fixtures/therarbg/`, com casos novos de inglês, preferência PT, limite por qualidade e descarte.
4. Documentação: `providers.md` e `docs/provider-investigation.md`.
5. Serviços externos: `therarbg.com` (API pública e Verifile) e TMDB com a `TMDB_API_KEY` do ambiente. Sem conta, chave fixa ou debrid.
6. Risco de contrato: `contentLanguage` com dois idiomas já foi proposto no Torrentio, mas o uso pelo app não foi verificado; o filtro da matriz continua usando `stream.language`.
