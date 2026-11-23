# Spec Delta

## MODIFIED Requirements

### Requirement: Consulta por ID do TMDB sem metadados externos

O provedor SHALL consultar `GET <base>/api?action=details&type=movie|series&id=<tmdbId>` com o tipo pedido, primeiro em `https://cineveo.cfd` e, somente em falha dessa base, em `https://www.pobreflixfree.homes`. SHALL usar somente a resposta da fonte para título, ano e episódios. O provedor MUST NOT consultar o TMDB, exigir `TMDB_API_KEY` ou procurar o título por nome nesta versão.

#### Scenario: Filme consultado pelo ID

- **WHEN** o app solicita `movie` com um TMDB presente no catálogo
- **THEN** o provedor consulta o detalhe de filme pelo ID e segue para os servidores.

#### Scenario: Série consultada pelo ID

- **WHEN** o app solicita `tv` com um TMDB presente no catálogo
- **THEN** o provedor consulta o detalhe de série pelo ID e segue para a seleção do episódio.

#### Scenario: Base principal em falha

- **WHEN** a base principal falha por rede, HTTP, JSON ou estrutura
- **THEN** o provedor repete a consulta na base secundária com o mesmo tipo e ID.

#### Scenario: ID ausente do catálogo

- **WHEN** a base principal não possui o ID para o tipo pedido
- **THEN** o provedor reconhece ausência, sem consultar a base secundária e sem procurar o título por nome.

### Requirement: Confirmação de tipo e identidade

A resposta de cada base SHALL ser aceita somente quando `type` corresponde ao pedido e `item.tmdb_id` é igual ao ID solicitado. Divergência de tipo ou de identificador SHALL ser falha de estrutura daquela base, não ausência, e permite consultar a outra base.

#### Scenario: Resposta compatível

- **WHEN** a API devolve `type` igual ao pedido e `tmdb_id` igual ao ID solicitado
- **THEN** o provedor aceita o item e continua a extração.

#### Scenario: Identificador divergente

- **WHEN** o `tmdb_id` da resposta difere do ID solicitado
- **THEN** o provedor lança erro, em vez de devolver os streams de outro título.

#### Scenario: Tipo divergente

- **WHEN** a API devolve um `type` diferente do pedido, ainda que com HTTP 200
- **THEN** o provedor lança erro de estrutura.

#### Scenario: Divergência na base secundária

- **WHEN** a base secundária devolve tipo ou identificador divergente
- **THEN** o provedor rejeita essa base e não devolve o conteúdo.

### Requirement: Ausência reconhecida na consulta de detalhe

HTTP 404 com o corpo de 404 documentado da fonte SHALL ser ausência. HTTP 200 com `servers` ausente ou vazio SHALL ser ausência. Ausência na base principal SHALL encerrar a resolução, sem consultar a base secundária. Demais respostas fora de 2xx, JSON inválido e estrutura inesperada SHALL ser falha daquela base, que permite consultar a outra.

#### Scenario: Título ausente

- **WHEN** a API da base principal responde 404 com o HTML de 404 da fonte
- **THEN** o provedor devolve lista vazia sem erro fatal e sem consultar a base secundária.

#### Scenario: Título sem servidores

- **WHEN** a API responde 200 com o item, mas sem nenhum servidor de áudio
- **THEN** o provedor reconhece ausência e não produz streams.

#### Scenario: Falha de rede ou HTTP

- **WHEN** a API responde 5xx, um 404 sem o corpo documentado ou a conexão falha
- **THEN** o erro sobe como falha daquela base, não como ausência, e permite consultar a outra.

#### Scenario: JSON inválido

- **WHEN** a API responde 200 com corpo que não é JSON válido
- **THEN** o provedor lança erro de estrutura daquela base.

#### Scenario: Ausência no espelho

- **WHEN** a base principal falhou e a base secundária responde 404 com o corpo documentado
- **THEN** o provedor devolve lista vazia e registra o aviso da falha da base principal.

### Requirement: Servidores de filme por áudio

Em filme, o provedor SHALL ler `servers.dub[]` e `servers.leg[]` e usar `url` ou, na ausência dela, `download` como endereço de reprodução. URL relativa SHALL ser resolvida contra a base que respondeu. Cada servidor SHALL ser uma opção independente.

#### Scenario: Filme com dublado e legendado

- **WHEN** o detalhe do filme publica servidores nos dois grupos
- **THEN** o provedor produz streams para as opções dos dois áudios.

#### Scenario: Servidor só com download

- **WHEN** um servidor de filme publica `download` e não publica `url`
- **THEN** o `download` é usado como endereço da opção.

#### Scenario: Endereço relativo

- **WHEN** o servidor publica um caminho relativo
- **THEN** o provedor o resolve contra a base que respondeu ao detalhe.

#### Scenario: Servidor da base secundária

- **WHEN** a base secundária responde ao detalhe do filme
- **THEN** os mesmos campos são lidos e a URL relativa é resolvida contra `https://www.pobreflixfree.homes`.

#### Scenario: Servidor sem endereço

- **WHEN** um servidor não publica `url` nem `download`
- **THEN** só essa opção falha, com aviso, e as demais continuam.

### Requirement: Seleção do episódio publicado

Em série, o provedor SHALL selecionar o episódio cujo `season` e `episode` iguais aos pedidos tenham `available === true`. Episódio ausente da lista ou indisponível SHALL ser ausência. A página do episódio na base principal SHALL ser aberta no padrão publicado pela fonte, `/series/<slug>-t<temporada>-ep<episódio>.html`.

#### Scenario: Episódio disponível

- **WHEN** o detalhe da série lista o par pedido com `available: true`
- **THEN** o provedor consulta a fonte do episódio da base e lê os servidores.

#### Scenario: Episódio não listado

- **WHEN** o detalhe da série não lista o par pedido
- **THEN** o provedor reconhece ausência, sem abrir uma página inventada.

#### Scenario: Episódio indisponível

- **WHEN** o par existe, mas `available` não é `true`
- **THEN** o provedor reconhece ausência e não produz stream para ele.

### Requirement: Leitura da página do episódio

Na base principal, a página do episódio SHALL conter o JSON de `<script id="initialEpisodeData">`; a ausência desse bloco SHALL ser erro de estrutura. O provedor SHALL validar o `tmdb_id` da série e as coordenadas do episódio. Coordenada divergente SHALL ser ausência; os servidores SHALL ser lidos de `servers.dub[]` e `servers.leg[]`, usando `download` ou `url`.

#### Scenario: Página válida

- **WHEN** a página traz `initialEpisodeData` com a série, a coordenada e os servidores esperados
- **THEN** o provedor lê as opções e monta os streams.

#### Scenario: Bloco ausente

- **WHEN** a página responde 200 sem `initialEpisodeData`
- **THEN** o provedor lança erro de estrutura, em vez de tratar como ausência.

#### Scenario: Coordenada divergente

- **WHEN** a página publica temporada ou episódio diferente do pedido
- **THEN** o provedor reconhece ausência e não devolve o episódio errado.

#### Scenario: Série divergente

- **WHEN** o `tmdb_id` de `initialEpisodeData` difere do ID solicitado
- **THEN** o provedor lança erro de identidade.

## ADDED Requirements

### Requirement: Base aprovada e origem final

O provedor SHALL usar somente as bases HTTPS `https://cineveo.cfd` e `https://www.pobreflixfree.homes`. A URL final de cada resposta SHALL permanecer na origem da base consultada; redirecionamento para outro host SHALL ser falha daquela base.

#### Scenario: Base principal

- **WHEN** o provedor consulta `https://cineveo.cfd`
- **THEN** a resposta só é aceita se a URL final permanecer nessa origem.

#### Scenario: Base secundária

- **WHEN** o provedor consulta `https://www.pobreflixfree.homes`
- **THEN** a resposta só é aceita se a URL final permanecer nessa origem.

#### Scenario: Redirecionamento externo

- **WHEN** uma base redireciona a API ou a página para outro host
- **THEN** o provedor rejeita a resposta como falha daquela base.

### Requirement: Leitura do episódio na base secundária

Na base secundária, os servidores SHALL ser lidos de `GET <base>/api?action=episodeDetails&id=<tmdb>&season=<s>&episode=<e>`. A resposta SHALL confirmar `series.tmdb_id` e `episode.season`/`episode.episode`; `servers.dub[]` e `servers.leg[]` trazem os endereços. Ausência de servidores SHALL ser ausência; `series`/`episode` ausentes, JSON inválido ou coordenada ilegível SHALL ser falha da base; coordenada divergente SHALL ser ausência.

#### Scenario: Episódio confirmado

- **WHEN** a base secundária devolve `series.tmdb_id` e a coordenada iguais ao pedido, com servidores
- **THEN** o provedor monta os streams dos grupos `dub` e `leg`.

#### Scenario: Sem servidores

- **WHEN** a resposta confirma o episódio, mas `servers` está ausente ou vazio
- **THEN** o provedor reconhece ausência, sem erro fatal.

#### Scenario: Estrutura incompleta

- **WHEN** a resposta não traz `series` ou `episode`, ou o JSON é inválido
- **THEN** o provedor trata como falha da base secundária.

#### Scenario: Coordenada divergente

- **WHEN** `episode.season` ou `episode.episode` difere do pedido
- **THEN** o provedor reconhece ausência e não devolve o episódio errado.

#### Scenario: Identidade divergente

- **WHEN** `series.tmdb_id` difere do ID solicitado
- **THEN** o provedor trata como falha da base secundária.

### Requirement: Consulta do espelho em falha da base principal

O provedor SHALL consultar a base secundária somente quando a base principal falhar em rede, HTTP, JSON, identidade, estrutura ou resolução de todas as opções. Sucesso ou ausência na base principal SHALL encerrar a resolução, sem consultar o espelho.

#### Scenario: Base principal com stream

- **WHEN** a base principal produz ao menos um stream
- **THEN** o provedor devolve esses streams e não consulta a base secundária.

#### Scenario: Base principal ausente

- **WHEN** a base principal confirma ausência
- **THEN** o provedor devolve lista vazia e não consulta a base secundária.

#### Scenario: Base principal em falha

- **WHEN** a base principal falha em qualquer etapa da resolução
- **THEN** o provedor consulta a base secundária com o mesmo pedido.

#### Scenario: Todas as opções da base principal falham

- **WHEN** o detalhe da base principal é válido, mas nenhum servidor produz stream
- **THEN** o provedor considera a base principal em falha e consulta a base secundária.

### Requirement: Resultado do espelho e erro agregado

Quando a base secundária for consultada, os streams dela SHALL ser devolvidos se houver ao menos um, com aviso da falha da base principal. Se ela confirmar ausência, o provedor SHALL devolver lista vazia com o mesmo aviso. Se as duas bases falharem, o erro agregado SHALL subir com a causa de cada uma.

#### Scenario: Espelho com stream

- **WHEN** a base principal falha e a base secundária produz streams
- **THEN** o provedor devolve os streams do espelho e registra `console.warn` com a causa da base principal.

#### Scenario: Espelho ausente

- **WHEN** a base principal falha e a base secundária confirma ausência
- **THEN** o provedor devolve lista vazia e registra `console.warn` com a causa da base principal.

#### Scenario: Duas bases em falha

- **WHEN** a base principal e a base secundária falham
- **THEN** o erro agregado sobe com a causa de cada base e `getStreams` registra `[Cineveo]` e devolve lista vazia.
