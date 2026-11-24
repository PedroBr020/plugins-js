# Spec Delta

## ADDED Requirements

### Requirement: Metadados e fontes do catálogo Pomfy

O provedor SHALL decodificar o payload SvelteKit (`__data.json`) da resposta de `pomfy.my` para obter `id`, `tipo`, `title`, `year` e `watch.sources`. Resposta `{"type":"redirect","location":"/"}` ou `watch.sources` vazio SHALL ser ausência reconhecida. JSON inválido, estrutura fora do contrato ou `tipo`/`id` divergentes do pedido SHALL lançar erro.

#### Scenario: Título existente com metadados e fontes
- **WHEN** `pomfy.my` devolve `type: "data"` com `id` e `tipo` compatíveis com o pedido
- **THEN** o provedor extrai título, ano e `watch.sources` sem usar `cheerio` nem `TMDB_API_KEY`.

#### Scenario: Título inexistente no catálogo
- **WHEN** `pomfy.my` responde `{"type":"redirect","location":"/"}`
- **THEN** o provedor devolve lista vazia sem erro.

#### Scenario: Episódio inexistente na série
- **WHEN** `pomfy.my` devolve `watch` com `mode: "none"` e `sources: []`
- **THEN** o provedor devolve lista vazia sem erro.

#### Scenario: Contrato alterado ou tipo divergente
- **WHEN** a resposta não é JSON válido, não contém o nó de dados da página ou traz `tipo` diferente do pedido
- **THEN** o provedor lança erro de catálogo.

### Requirement: Seleção da opção Flyfile

O provedor SHALL selecionar em `watch.sources` a opção com `kind: "flyfile"` e `embedUrl` em `flyfile.app` ou `flyf.lat` no caminho `/embed/<id>`. Lista sem opção Flyfile — inclusive apenas com `byse` — SHALL ser ausência reconhecida. `watch` ausente ou `sources` fora do tipo lista SHALL lançar erro.

#### Scenario: Título com Flyfile e Byse
- **WHEN** `watch.sources` contém `byse` e `flyfile` com `embedUrl` em `/embed/<id>`
- **THEN** o provedor ignora o Byse e segue para a API do Flyfile com o ID e a URL do embed.

#### Scenario: Título apenas no Byse
- **WHEN** `watch.sources` contém apenas opções com `kind: "byse"`
- **THEN** o provedor devolve lista vazia sem erro e sem consultar o Flyfile.

#### Scenario: Estrutura de fontes inválida
- **WHEN** o payload decodificado omite `watch` ou traz `watch.sources` que não é lista
- **THEN** o provedor lança erro.

## MODIFIED Requirements

### Requirement: Atendimento por ID do TMDB

O provedor SHALL consultar `https://pomfy.my/assistir/<id>/__data.json` com `tipo=filme` para filme e `tipo=serie&temporada=<t>&episodio=<e>` para série, sem consulta ao TMDB. O provedor SHALL aceitar somente `tmdbId` numérico, `mediaType` `movie` ou `tv` e, em série, temporada e episódio inteiros a partir de 1. Entrada inválida SHALL falhar antes de qualquer rede.

#### Scenario: Pedido de filme
- **WHEN** o app chama o provedor com `mediaType` `movie` e um `tmdbId` numérico
- **THEN** o provedor consulta `/assistir/<id>/__data.json?tipo=filme` sem buscar por título nem consultar o TMDB.

#### Scenario: Pedido de série
- **WHEN** o app chama o provedor com `mediaType` `tv`, temporada e episódio válidos
- **THEN** o provedor consulta `/assistir/<id>/__data.json?tipo=serie&temporada=<t>&episodio=<e>`.

#### Scenario: Entrada inválida
- **WHEN** o `tmdbId` não é numérico, o `mediaType` é desconhecido ou a série não traz temporada/episódio positivos
- **THEN** o provedor lança erro antes de qualquer requisição e `getStreams` devolve lista vazia.

### Requirement: Ausência e falhas

Ausência reconhecida — redirect de título inexistente, `watch.sources` vazio, resposta só com Byse, arquivo não pronto, sem qualidade ou sem `videoAsset` — SHALL devolver lista vazia sem erro. Falha de rede, HTTP fora de 2xx, JSON ou payload SvelteKit inválido, identidade divergente e `assign` incompleto SHALL lançar erro, capturado só em `getStreams` com `console.error('[Pomfy] ...')`.

#### Scenario: Ausência
- **WHEN** o título não existe no catálogo, não tem episódio ou não oferece Flyfile pronto
- **THEN** o provedor devolve lista vazia sem `console.error`.

#### Scenario: Falha fatal
- **WHEN** a consulta ao catálogo ou à API do Flyfile falha com HTTP fora de 2xx ou contrato inválido
- **THEN** o erro sobe e `getStreams` devolve lista vazia com `console.error` contendo o prefixo `[Pomfy]`.

## REMOVED Requirements

### Requirement: Token de embed da página Pomfy
**Reason**: As rotas HTML de `api.pomfy.stream` (`/filme/<id>` e `/serie/<id>/<t>/<e>`) travam indefinidamente; a leitura passou a usar diretamente o payload JSON de `pomfy.my`, que já entrega metadados e `embedUrl` sem `statusToken` nem `/api/play-token`.
**Migration**: Usar o requisito `Metadados e fontes do catálogo Pomfy` via `https://pomfy.my/assistir/<id>/__data.json`.

### Requirement: Seleção do player Flyfile
**Reason**: O contrato anterior trocava `statusToken` em `/api/play-token?t=<token>` e escolhia entre `flyfileUrl` e `url`; em `pomfy.my/__data.json`, as fontes vêm diretamente em `watch.sources`.
**Migration**: Usar o requisito `Seleção da opção Flyfile` a partir de `watch.sources`.
