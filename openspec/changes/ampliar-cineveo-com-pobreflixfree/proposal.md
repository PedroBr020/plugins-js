# Proposal

## Why

`pobreflixfree.homes` responde pela mesma API e pelo mesmo catálogo já servido pelo Cineveo (`cineveo.cfd`): os mesmos `tmdb_id`, `internal_id`, slugs e arquivos MP4 no R2. Pela regra de rede do `docs/arch.md` (§4.10), o domínio deve entrar como espelho do provedor existente, não como um provedor duplicado. Hoje o Cineveo depende de uma única base e de um token de `vod-resolve`; o espelho oferece um segundo caminho para o mesmo acervo quando a base principal falha.

## What Changes

1. Adicionar `https://www.pobreflixfree.homes` como base secundária do provedor `cineveo`, consultada somente quando a base principal falhar (rede, HTTP, JSON ou estrutura), com falha isolada por base e erro agregado quando nenhuma base produzir stream.
2. Ler o episódio da base secundária por `GET /api?action=episodeDetails&id=<tmdb>&season=<s>&episode=<e>`, que devolve `servers.dub[]`/`servers.leg[]` prontos; a base principal mantém a página `/series/<slug>-t<S>-ep<E>.html` com `initialEpisodeData`.
3. Aceitar somente HTTPS no host aprovado de cada base e validar `type`, `tmdb_id` e coordenadas em cada resposta.
4. Atualizar a spec `cineveo-catalog`, os testes offline e a documentação; a versão do Cineveo sobe para `1.1.0` e a linha de `providers.md` volta a `🟠 Não verificado` até a nova rodada online.
5. Fora do escopo: criar o provedor `pobreflixfree`, unir os dois catálogos em uma só resposta, resolver o redirecionamento de `vod-resolve`, busca textual, consulta ao TMDB, legendas novas e alterações em `rejected-providers.md`.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `cineveo-catalog`: aceitar duas bases do mesmo catálogo, consultar o espelho só em falha da base principal, ler episódios do espelho por `episodeDetails` e isolar a falha por base sem mudar identidade, idioma, qualidade ou deduplicação dos streams.

## Impact

1. Código: `src/cineveo/site.js` (bases e endereço de episódio por base), `src/cineveo/extractor.js` (orquestração e falha por base), `src/cineveo/index.js` (mensagem de erro com a base), `test/cineveo.test.js` e fixtures em `test/fixtures/cineveo/`.
2. Configuração: `src/manifest.json` (versão `1.1.0` e descrição do Cineveo) e `providers.md`.
3. Documentação: `docs/provider-investigation.md` §3.49, com a variação de espelho do mesmo catálogo e a leitura por `episodeDetails`.
4. Saída gerada: `providers/cineveo.js`, `gdrive/providers/cineveo.js`, `prism/providers/cineveo.js` e os manifests de instalação, pelo build.
5. Dependências: nenhuma nova; sem bloco novo.
