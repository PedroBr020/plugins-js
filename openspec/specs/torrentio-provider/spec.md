# torrentio-provider Specification

## Purpose
Consultar o addon público Torrentio por IMDb, ler os streams P2P devolvidos, usar o índice de episódio fornecido pela fonte e montar magnets e streams com o idioma e os metadados disponíveis em um acervo global.

## Requirements

### Requirement: Identidade e consulta por IMDb

O provedor SHALL obter o IMDb do TMDB e consultar `GET https://torrentio.strem.fun/stream/movie/<imdbId>.json` ou `GET https://torrentio.strem.fun/stream/series/<imdbId>:<temporada>:<episódio>.json`. Sem IMDb, SHALL devolver lista vazia sem consultar a fonte.

#### Scenario: Filme consultado por IMDb
- **WHEN** o pedido é de filme e o TMDB fornece o IMDb
- **THEN** o provedor consulta a rota de filme com o IMDb e preserva o pedido.

#### Scenario: Série consultada por IMDb e coordenadas
- **WHEN** o pedido é de série com temporada e episódio inteiros positivos
- **THEN** o provedor consulta a rota de série com o IMDb e as coordenadas pedidas.

#### Scenario: TMDB sem IMDb
- **WHEN** o TMDB não devolve IMDb para o título
- **THEN** o provedor devolve lista vazia sem consultar o Torrentio.

#### Scenario: Entrada inválida
- **WHEN** o `tmdbId` não é numérico positivo, o tipo não é `movie` nem `tv`, ou a série vem sem temporada ou episódio válidos
- **THEN** o provedor registra o erro de entrada e devolve lista vazia sem consultar a rede.

### Requirement: Configuração e ausência da fonte

A consulta SHALL usar a configuração pública `limit=500|sort=seeders` no caminho. `streams: []` SHALL ser ausência reconhecida; HTTP fora de 2xx, JSON inválido, `streams` ausente ou fora de array SHALL ser falha de contrato.

#### Scenario: Consulta configurada
- **WHEN** o provedor monta a URL do Torrentio
- **THEN** o caminho contém `limit=500` e `sort=seeders` antes de `stream`.

#### Scenario: Ausência reconhecida
- **WHEN** a fonte responde HTTP 200 com `streams: []`
- **THEN** o provedor devolve lista vazia sem erro fatal.

#### Scenario: Falha HTTP ou JSON inválido
- **WHEN** a fonte responde fora de 2xx, devolve JSON inválido ou não traz `streams` em array
- **THEN** o erro sobe até `getStreams`, que registra `[Torrentio] ...` e devolve lista vazia.

### Requirement: Magnet com hash e trackers

Cada item aceito SHALL ter `infoHash` hexadecimal de 40 caracteres. O provedor SHALL montar o magnet com `xt`, `dn`, `xl` e `tr`, usando o nome da release, o tamanho publicado e os trackers de `sources`; sem `tr`, SHALL acrescentar trackers públicos de reserva.

#### Scenario: Magnet completo
- **WHEN** o item traz `infoHash`, nome de release, tamanho e ao menos um tracker
- **THEN** o stream usa magnet com hash normalizado, `dn`, `xl` e os trackers disponíveis.

#### Scenario: Sem trackers na fonte
- **WHEN** o item não traz nenhum `tracker:` em `sources`
- **THEN** o magnet recebe os trackers públicos de reserva.

#### Scenario: Hash inválido
- **WHEN** o item não traz `infoHash` hexadecimal de 40 caracteres
- **THEN** o item é descartado com aviso e os demais são preservados.

### Requirement: Índice de episódio em série

Em série, o provedor SHALL usar `fileIdx` como índice do arquivo e SHALL confirmar a temporada e o episódio em `behaviorHints.filename`. Sem `fileIdx` inteiro maior ou igual a zero ou sem confirmação, a opção SHALL ser descartada; pacote de temporada SHALL NOT sair como magnet.

#### Scenario: Episódio avulso
- **WHEN** o item traz `fileIdx` e o nome do arquivo contém a temporada e o episódio pedidos
- **THEN** o stream aponta para `torrent://<hash>/<fileIdx>`.

#### Scenario: Episódio em pacote
- **WHEN** o mesmo hash traz índices diferentes para episódios diferentes e o nome do arquivo confirma o episódio pedido
- **THEN** o stream usa o índice correspondente ao episódio, sem baixar o `.torrent`.

#### Scenario: Índice ausente
- **WHEN** o item de série não traz `fileIdx` inteiro ou o nome do arquivo não confirma as coordenadas
- **THEN** a opção é descartada com aviso e não vira magnet.

### Requirement: Classificação de idioma

O idioma SHALL ser classificado por stream: português explícito ou flag PT vira um valor PT do enum; inglês sem português vira `Gringo` com evidência de inglês; outro idioma estrangeiro vira `Gringo` com evidência estrangeira; sem evidência, `Idioma Desconhecido`. A convenção de `Dual Áudio` como português SHALL NOT ser aplicada.

#### Scenario: Português explícito
- **WHEN** a release comprova áudio ou legenda em português
- **THEN** o stream sai com `Dublado` ou `Legendado` e, sem região brasileira, com o sufixo `(Não PT-BR?)`.

#### Scenario: Inglês sem português
- **WHEN** a release comprova inglês e não comprova português
- **THEN** o stream sai `Gringo` e fica marcado internamente como inglês para a seleção.

#### Scenario: Outro idioma estrangeiro
- **WHEN** a release comprova russo, espanhol ou outro idioma que não seja inglês e não comprova português
- **THEN** o stream sai `Gringo` e fica marcado internamente como outro idioma.

#### Scenario: Dual ou Multi sem português
- **WHEN** a release diz apenas `Dual Audio`, `Multi Audio` ou `Tri Áudio`, sem termo ou flag de português
- **THEN** o stream sai `Gringo` e fica marcado como outro idioma, sem prioridade.

#### Scenario: Sem evidência
- **WHEN** nenhum texto ou flag do item comprova idioma
- **THEN** o stream sai `Idioma Desconhecido`.

### Requirement: Seleção por qualidade e idioma

A lista final SHALL ter no máximo um stream por qualidade normalizada. Em cada qualidade, o provedor SHALL preferir português (qualquer um dos quatro valores PT, incluindo `(Não PT-BR?)`); sem português naquela qualidade, SHALL usar inglês; outros idiomas e `Idioma Desconhecido` SHALL ser descartados. Entre candidatos da mesma qualidade e do mesmo grupo, SHALL manter o de mais seeders.

#### Scenario: Português vence inglês
- **WHEN** a mesma qualidade tem um candidato português e um inglês
- **THEN** o stream português é o único devolvido naquela qualidade.

#### Scenario: Inglês preenche qualidade sem português
- **WHEN** 4K tem apenas inglês e 1080p tem português
- **THEN** a lista traz um 4K inglês e um 1080p português.

#### Scenario: Outro idioma é descartado
- **WHEN** a única opção de uma qualidade é russa ou espanhola, sem português nem inglês
- **THEN** aquela qualidade não produz stream.

#### Scenario: Um por qualidade
- **WHEN** duas opções portuguesas têm a mesma qualidade e seeders diferentes
- **THEN** apenas a de mais seeders é devolvida.

#### Scenario: Sem português nem inglês
- **WHEN** todos os itens são de outros idiomas ou têm idioma desconhecido
- **THEN** o provedor devolve lista vazia, sem erro fatal.

### Requirement: Montagem do stream

Todo stream SHALL sair de `buildStream` com `format` (`FORMATTER.AUTO` e `addon` `Torrentio`), `provider` do tracker, `type` `magnet` ou `torrent`, seeders e tamanho quando publicados e detalhes da release. `name` e `title` SHALL NOT ser informados, e a lista SHALL ser ordenada por qualidade.

#### Scenario: Filme em P2P
- **WHEN** um filme é aceito
- **THEN** o stream leva magnet, `type` `magnet` e o tracker em `provider`.

#### Scenario: Episódio em P2P
- **WHEN** um episódio é aceito
- **THEN** o stream leva `torrent://` com o índice, `type` `torrent` e temporada e episódio no `format`.

#### Scenario: Ordenação
- **WHEN** o provedor devolve qualidades diferentes
- **THEN** a lista sai da maior para a menor qualidade.

### Requirement: Falhas isoladas e mesclagem

Item inválido SHALL ser descartado com `console.warn('[Torrentio] ...')`, preservando os válidos. Se nenhum stream sair e algum item falhar, o erro agregado SHALL subir. Duplicatas SHALL ser mescladas por hash em filme e por hash e índice em série, unindo os trackers e preservando os melhores metadados.

#### Scenario: Um item falha e outro resolve
- **WHEN** um item tem estrutura inválida e outro produz stream
- **THEN** o válido é devolvido e o inválido gera aviso.

#### Scenario: Todos os itens falham
- **WHEN** nenhum item produz stream e ao menos um falhou
- **THEN** o erro agregado sobe até `getStreams`.

#### Scenario: Mesclagem
- **WHEN** dois itens apontam para o mesmo hash em filme ou para o mesmo hash e índice em série
- **THEN** apenas um stream é devolvido, com a união dos trackers e os dados da ocorrência com mais seeders.

### Requirement: Sem debrid, conta ou chave fixa

O provedor SHALL NOT usar debrid, `onSettings`, `hasSettings`, conta, chave fixa ou `SCRAPER_SETTINGS`. A única chave SHALL ser a `TMDB_API_KEY` fornecida pelo app. Nenhuma credencial SHALL entrar em código, log, fixture ou documentação.

#### Scenario: Consulta P2P
- **WHEN** o provedor consulta o Torrentio
- **THEN** a requisição não envia chave de debrid, token ou credencial.

#### Scenario: Script de referência
- **WHEN** o script anexo é comparado com a implementação
- **THEN** a chave TMDB fixa e a configuração de debrid ficam de fora.

### Requirement: Fronteira de erro

`getStreams` SHALL capturar a falha fatal, registrar `console.error('[Torrentio] ...')` e devolver `[]`. A ausência SHALL NOT gerar erro, e o provedor SHALL NOT impor timeout próprio.

#### Scenario: Falha fatal
- **WHEN** a consulta ao TMDB ou ao Torrentio falha tecnicamente
- **THEN** `getStreams` registra `[Torrentio] ...` e devolve lista vazia.

#### Scenario: Ausência
- **WHEN** a fonte responde com `streams: []`
- **THEN** o provedor devolve lista vazia sem `console.error`.

#### Scenario: Sem timeout próprio
- **WHEN** a fonte demora
- **THEN** o provedor continua a requisição e deixa o limite de espera para o app.
