# pomfy-catalog Specification

## Purpose

Resolver pedidos de filme e série do catálogo Pomfy pelo ID do TMDB, trocar o token de embed pelo player Flyfile e devolver o HLS público com qualidade, idioma, legendas e metadados de apresentação. Títulos publicados apenas no player Byse são ausência reconhecida.

## Requirements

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

### Requirement: Resolução do HLS no Flyfile

O provedor SHALL consultar a API pública do Flyfile com o referer do embed e os cabeçalhos de embed, SHALL pedir `streaming/assign/<id>` para obter servidor e token e SHALL montar a URL `https://<servidor>/hls/<token>/master.m3u8`. Falha de rede, HTTP fora de 2xx ou `assign` sem `url`/`token` SHALL ser erro.

#### Scenario: Arquivo pronto
- **WHEN** o arquivo está `READY`, tem qualidade pronta e o `assign` devolve servidor e token
- **THEN** o provedor devolve a URL do master HLS.

#### Scenario: Assign incompleto
- **WHEN** o `assign` responde sem `url` ou sem `token`
- **THEN** o provedor lança erro.

### Requirement: Validação do arquivo Flyfile

O provedor SHALL exigir arquivo `READY`, `videoAsset` e ao menos uma qualidade `READY` (lista ou string JSON). Arquivo fora de `READY`, sem `videoAsset` ou sem qualidade pronta SHALL ser ausência reconhecida. Resposta de metadado sem JSON válido SHALL ser erro.

#### Scenario: Arquivo em processamento
- **WHEN** o arquivo não está `READY` ou não tem nenhuma qualidade pronta
- **THEN** o provedor devolve lista vazia sem erro.

#### Scenario: Metadado inválido
- **WHEN** a API do arquivo responde fora de 2xx ou sem JSON válido
- **THEN** o provedor lança erro.

### Requirement: Metadados do stream

O stream SHALL usar como qualidade a maior `quality` pronta do arquivo Flyfile e SHALL informar tamanho, `filename`, bitrate e duração quando o metadado do arquivo os fornecer. O stream SHALL declarar `provider` `Flyfile` e `type` `hls`. A URL do master HLS SHALL ser obtida na execução e SHALL NOT ser cacheada nem registrada em log, fixture ou documentação.

#### Scenario: Qualidade e metadados
- **WHEN** o arquivo anuncia `720p` e `1080p` prontos e o metadado original traz bitrate e duração
- **THEN** o stream sai com `1080p`, tamanho da qualidade escolhida, `filename`, bitrate, duração, `provider` `Flyfile` e `type` `hls`.

#### Scenario: Metadado opcional ausente
- **WHEN** o arquivo não informa tamanho, filename, bitrate ou duração
- **THEN** esses campos não aparecem no stream.

#### Scenario: URL efêmera
- **WHEN** o provedor resolve o mesmo título em duas execuções
- **THEN** cada execução pede um novo `assign` e nenhum log contém a URL do master ou o token.

### Requirement: Classificação de idioma

O idioma do stream SHALL ser derivado do áudio padrão do arquivo: áudio português com indicação de Brasil vira `Dublado`; português sem indicação de Brasil vira `Dublado (Não PT-BR?)`; áudio estrangeiro com legenda portuguesa vira `Legendado`; legenda portuguesa sem indicação de Brasil vira `Legendado (Não PT-BR?)`; sem áudio português nem legenda portuguesa, o resultado é `Gringo` ou `Idioma Desconhecido`. O provedor SHALL NOT promover português sem região a `Dublado`.

#### Scenario: Áudio padrão brasileiro
- **WHEN** o áudio padrão é português com rótulo ou região Brasil
- **THEN** o stream tem `language` `Dublado`.

#### Scenario: Áudio estrangeiro com legenda PT
- **WHEN** o áudio padrão não é português e o arquivo oferece legenda em português
- **THEN** o stream tem `language` `Legendado`.

#### Scenario: Sem evidência de idioma
- **WHEN** o arquivo não informa áudio nem legenda em português
- **THEN** o stream tem `language` `Gringo` ou `Idioma Desconhecido`, conforme a evidência disponível, e nunca `Dublado`.

### Requirement: Legendas externas

O provedor SHALL incluir as legendas anunciadas pelo arquivo Flyfile como `subtitles`, cada uma com `url` e `language` legível. Legendas SHALL NOT receber `headers` que a fonte não exige. Legenda com URL inválida SHALL ser descartada isoladamente sem derrubar o stream.

#### Scenario: Legendas disponíveis
- **WHEN** o arquivo anuncia legendas em português e inglês
- **THEN** o stream traz as duas legendas com os idiomas correspondentes.

#### Scenario: Legenda inválida
- **WHEN** uma legenda anunciada tem URL fora de http(s)
- **THEN** somente essa legenda é descartada e o stream continua com as demais.

### Requirement: Ausência e falhas

Ausência reconhecida — redirect de título inexistente, `watch.sources` vazio, resposta só com Byse, arquivo não pronto, sem qualidade ou sem `videoAsset` — SHALL devolver lista vazia sem erro. Falha de rede, HTTP fora de 2xx, JSON ou payload SvelteKit inválido, identidade divergente e `assign` incompleto SHALL lançar erro, capturado só em `getStreams` com `console.error('[Pomfy] ...')`.

#### Scenario: Ausência
- **WHEN** o título não existe no catálogo, não tem episódio ou não oferece Flyfile pronto
- **THEN** o provedor devolve lista vazia sem `console.error`.

#### Scenario: Falha fatal
- **WHEN** a consulta ao catálogo ou à API do Flyfile falha com HTTP fora de 2xx ou contrato inválido
- **THEN** o erro sobe e `getStreams` devolve lista vazia com `console.error` contendo o prefixo `[Pomfy]`.

### Requirement: Contrato do stream

Todo stream SHALL ser montado com `buildStream` e o campo `format` com `FORMATTER.AUTO`, `addon` `Pomfy`, título e ano da página quando presentes e, em série, temporada e episódio. `name` e `title` SHALL NOT ser informados pelo provedor. A lista SHALL ser ordenada por qualidade.

#### Scenario: Stream formatado
- **WHEN** qualquer stream é montado
- **THEN** `format` leva `addon` `Pomfy`, título e ano da página e as coordenadas da série.

#### Scenario: Sem campos inventados
- **WHEN** a fonte não fornece um campo opcional
- **THEN** o campo não aparece no stream.

#### Scenario: Ordenação
- **WHEN** o provedor devolve mais de um stream
- **THEN** a lista sai ordenada da maior para a menor qualidade.
