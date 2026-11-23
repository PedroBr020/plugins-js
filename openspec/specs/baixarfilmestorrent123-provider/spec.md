# baixarfilmestorrent123-provider Specification

## Purpose

Localizar filmes do acervo do blog Baixar Filmes Via-Torrent pelo feed do Blogger, confirmar a identidade do post e devolver os magnets publicados.

## Requirements

### Requirement: Escopo de filme

O provedor SHALL atender somente pedidos de filme. Pedido de série ou de outro tipo SHALL devolver lista vazia sem consultar o TMDB, o feed ou qualquer cache, e sem registrar erro.

#### Scenario: Pedido de filme

- **WHEN** o app chama o provedor com `mediaType` `movie`
- **THEN** o provedor segue para a busca no feed e a extração dos magnets.

#### Scenario: Pedido de série

- **WHEN** o app chama o provedor com `mediaType` `tv`
- **THEN** o provedor devolve lista vazia sem requisição externa e sem `console.error`.

#### Scenario: Tipo desconhecido

- **WHEN** o app chama o provedor com um `mediaType` fora de `movie` e `tv`
- **THEN** o provedor devolve lista vazia sem requisição externa.

### Requirement: Busca no feed do Blogger

O provedor SHALL consultar `GET /feeds/posts/default?alt=json&max-results=20&q=<termo>` no blog com o título PT-BR, o original e os alternativos do TMDB, nessa ordem, e parar no primeiro post aceito. `totalResults` 0 ou `entry` vazio SHALL ser ausência reconhecida; resposta sem `feed` SHALL ser falha de contrato.

#### Scenario: Título PT-BR encontra o filme

- **WHEN** a busca pelo título PT-BR devolve um post aceito
- **THEN** o provedor usa esse post e não consulta os termos seguintes.

#### Scenario: Título original ou alternativo

- **WHEN** a busca pelo título PT-BR não devolve post aceito
- **THEN** o provedor tenta o título original e os alternativos antes de concluir pela ausência.

#### Scenario: Lista vazia

- **WHEN** o feed responde 200 com `totalResults` 0 ou `entry` vazio
- **THEN** o provedor devolve lista vazia sem erro fatal.

#### Scenario: Feed ausente

- **WHEN** a resposta não tem o objeto `feed`
- **THEN** o erro sobe até `getStreams`, que registra `[Baixar Filmes Via-Torrent] ...` e devolve lista vazia.

### Requirement: Identidade do post

O post SHALL ser aceito quando o IMDb do corpo for igual ao do TMDB. Sem os dois IMDb, o provedor SHALL comparar o título limpo e o título original com o TMDB, com tolerância de um ano. Post de temporada ou de série SHALL ser descartado.

#### Scenario: IMDb igual

- **WHEN** o post publica o mesmo IMDb do TMDB
- **THEN** o post é aceito e segue para a extração dos magnets.

#### Scenario: IMDb divergente

- **WHEN** o post publica IMDb diferente do TMDB
- **THEN** o post é descartado e o provedor tenta o próximo resultado.

#### Scenario: Sem IMDb nos dois lados

- **WHEN** o post não publica IMDb
- **THEN** o provedor compara título limpo, título original e ano da ficha com o TMDB antes de aceitar.

#### Scenario: Post de temporada

- **WHEN** o título ou a categoria do post identifica temporada ou série
- **THEN** o post é descartado em pedido de filme.

### Requirement: Extração de magnets

O provedor SHALL ler os links `magnet:?` do corpo do post e aceitar somente BTIH hexadecimal de 40 caracteres, normalizado em minúsculas e deduplicado por hash. Tamanho SHALL vir do parâmetro `xl`, da ficha ou da contagem de tamanhos; qualidade e áudio SHALL vir do texto do link, do `dn` e da ficha.

#### Scenario: Magnet válido

- **WHEN** o post tem link `magnet:` com BTIH hexadecimal de 40 caracteres
- **THEN** a opção é preservada com hash normalizado e URL do magnet.

#### Scenario: Hash inválido

- **WHEN** um link tem BTIH que não é hexadecimal de 40 caracteres
- **THEN** somente essa opção é descartada e as demais são preservadas.

#### Scenario: Magnet repetido

- **WHEN** o post repete o mesmo hash em mais de um link
- **THEN** a opção aparece uma única vez.

#### Scenario: Metadados da ficha

- **WHEN** a ficha publica `Tamanho`, `Qualidade` e `Áudio`
- **THEN** tamanho, qualidade e idioma entram no stream conforme a evidência publicada.

### Requirement: Contrato do stream

Todo stream SHALL ser montado com `buildStream` e o campo `format` (`FORMATTER.AUTO`, `addon` `Baixar Filmes Via-Torrent`, título e ano do TMDB e `filename` do `dn` quando houver), com `type` `magnet`. `name` e `title` SHALL NOT ser informados pelo provedor, e a lista SHALL ser ordenada por qualidade.

#### Scenario: Filme montado

- **WHEN** um filme é aceito
- **THEN** o stream leva magnet, `type` `magnet` e o `format` com o addon e o título do TMDB.

#### Scenario: Sem campos inventados

- **WHEN** a fonte não informa tamanho, idioma ou qualidade
- **THEN** esses campos não aparecem no stream, e a qualidade fica `Desconhecida`.

#### Scenario: Ordenação

- **WHEN** o provedor devolve qualidades diferentes
- **THEN** a lista sai da maior para a menor qualidade.

### Requirement: Ausência e falha

`getStreams` SHALL capturar a falha fatal, registrar `console.error('[Baixar Filmes Via-Torrent] ...')` e devolver `[]`. Post sem magnet ou busca sem candidato SHALL ser ausência sem erro; o provedor SHALL NOT impor timeout próprio.

#### Scenario: Post sem magnet

- **WHEN** o post aceito não publica nenhum magnet válido
- **THEN** o provedor devolve lista vazia sem erro fatal.

#### Scenario: Falha técnica

- **WHEN** o TMDB ou o feed falha tecnicamente
- **THEN** `getStreams` registra `[Baixar Filmes Via-Torrent] ...` e devolve lista vazia.

#### Scenario: Sem timeout próprio

- **WHEN** a fonte demora
- **THEN** o provedor continua a requisição e deixa o limite de espera para o app.
