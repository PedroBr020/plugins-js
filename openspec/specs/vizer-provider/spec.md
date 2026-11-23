# vizer-provider Specification

## Purpose
Localizar filmes e séries no player próprio do Vizer pelo ID do TMDB, resolver as opções de áudio dublado e legendado por um token de fontes com sessão anônima e devolver os streams MP4 com o idioma e os metadados que a fonte publica.

## Requirements

### Requirement: Entrada e escopo

O provedor SHALL aceitar `mediaType` `movie` e `tv`. O `tmdbId` SHALL ser numérico e positivo; em `tv`, temporada e episódio SHALL ser inteiros a partir de 1. Entrada inválida SHALL devolver lista vazia sem consultar a rede.

#### Scenario: Pedido de filme

- **WHEN** o app chama o provedor com `mediaType` `movie` e um `tmdbId` numérico positivo
- **THEN** o provedor segue para a consulta do player usando o ID recebido.

#### Scenario: Pedido de série

- **WHEN** o app chama o provedor com `mediaType` `tv`, temporada e episódio inteiros positivos
- **THEN** o provedor segue para a consulta do player preservando as coordenadas do episódio.

#### Scenario: Entrada inválida

- **WHEN** o `tmdbId` não é numérico ou é zero, o tipo não é `movie` nem `tv`, ou uma série vem sem temporada ou episódio válidos
- **THEN** o provedor devolve lista vazia, registra o erro de entrada e não faz requisição externa.

### Requirement: Consulta por ID do TMDB

O provedor SHALL montar a URL do player próprio com o `tmdbId` recebido e `audio` `dub` ou `leg`, incluindo `s` e `e` em série, sem busca textual e sem `TMDB_API_KEY`. A página do player SHALL ser solicitada com `Referer` do site e SHALL conter `sourcesToken`; HTTP fora de 2xx ou token ausente SHALL ser erro de contrato.

#### Scenario: Filme consultado por ID

- **WHEN** o pedido é de filme e o player responde com o token de fontes
- **THEN** o provedor consulta as fontes daquele filme, sem procurar por título.

#### Scenario: Série consultada por ID e coordenadas

- **WHEN** o pedido é de série e o player responde com o token de fontes
- **THEN** o provedor consulta as fontes da temporada e do episódio pedidos, sem trocar as coordenadas.

#### Scenario: Player bloqueado ou sem token

- **WHEN** a página do player responde fora de 2xx ou não publica `sourcesToken`
- **THEN** o provedor lança erro de contrato e não trata a falha como ausência.

### Requirement: Token de fontes e sessão anônima

O provedor SHALL enviar o `PHPSESSID` recebido no `Set-Cookie` da página do player e o `Referer` do player em `GET /player/sources.php?token=<token>`. HTTP 404 SHALL ser ausência reconhecida; HTTP 403 com corpo de erro, JSON inválido ou resposta sem `sources` em array SHALL ser erro de contrato.

#### Scenario: Fontes consultadas com sessão

- **WHEN** o player publica o token e o `PHPSESSID`, e `sources.php` responde 200 com `sources` em array
- **THEN** o provedor usa a lista de fontes daquela opção de áudio.

#### Scenario: Título ou episódio ausente

- **WHEN** `sources.php` responde HTTP 404 para a opção de áudio consultada
- **THEN** o provedor trata a opção como ausência, sem erro fatal.

#### Scenario: Sessão ou token inválido

- **WHEN** `sources.php` responde HTTP 403 com corpo de erro, devolve JSON inválido ou não traz `sources` em array
- **THEN** o provedor trata a resposta como falha de contrato, não como ausência.

### Requirement: Opções de áudio independentes

O provedor SHALL resolver `dub` e `leg` como opções independentes. HTTP 404 em uma opção SHALL descartar somente essa opção. Falha técnica de uma opção SHALL gerar `console.warn` e preservar a outra. Se nenhuma opção produzir stream e ao menos uma falhar, o erro agregado SHALL subir.

#### Scenario: Somente dublado

- **WHEN** `dub` responde com fonte e `leg` responde HTTP 404
- **THEN** o provedor devolve o stream dublado, sem aviso de falha para a ausência do legendado.

#### Scenario: Dublado e legendado

- **WHEN** `dub` e `leg` respondem com fontes
- **THEN** o provedor devolve as duas opções, identificadas pelo rótulo de cada uma.

#### Scenario: Falha isolada de uma opção

- **WHEN** uma opção falha tecnicamente e a outra produz stream
- **THEN** o provedor registra o aviso da opção descartada e devolve os streams da outra.

#### Scenario: Todas as opções ausentes

- **WHEN** `dub` e `leg` respondem HTTP 404
- **THEN** o provedor devolve lista vazia sem erro fatal.

#### Scenario: Todas as opções falham

- **WHEN** nenhuma opção produz stream e ao menos uma falhou tecnicamente
- **THEN** o erro agregado sobe até `getStreams`.

### Requirement: Resolução do MP4

Cada item de `sources` com `type` `video/mp4` e `file` HTTP(S) ou relativo SHALL ser resolvido. O `file` `/player/vod-redirect.php?...` SHALL ser seguido com `Range: bytes=0-0`, exigindo 200 ou 206 e URL final HTTP(S). Tipo diferente SHALL ser triagem. Item malformado SHALL ser opção inválida com aviso; repetidos pela URL final SHALL ser deduplicados.

#### Scenario: MP4 publicado pelo redirecionamento

- **WHEN** a fonte traz `type` `video/mp4` e `file` `/player/vod-redirect.php?...`
- **THEN** o provedor segue o redirecionamento e usa a URL final do MP4 no stream.

#### Scenario: MP4 direto

- **WHEN** a fonte traz `type` `video/mp4` e `file` com URL HTTP(S) de mídia
- **THEN** o provedor valida a URL e a usa no stream.

#### Scenario: Tipo não suportado

- **WHEN** a fonte traz `type` diferente de `video/mp4`
- **THEN** o provedor descarta a fonte por triagem e continua com as demais.

#### Scenario: Fonte malformada

- **WHEN** um item de `sources` não tem `file`, tem URL inválida ou o redirecionamento não termina em MP4 200/206
- **THEN** o provedor registra o aviso da opção inválida e continua com as demais; se for a única, o erro agregado sobe.

#### Scenario: URL final repetida

- **WHEN** duas fontes resolvem para a mesma URL final
- **THEN** o provedor devolve apenas um stream.

### Requirement: Qualidade não publicada

O player não publica a qualidade da mídia. O stream SHALL sair com `Desconhecida`, sem sonda de resolução, e o provedor SHALL NOT inferir qualidade de título, ano ou bitrate.

#### Scenario: Qualidade desconhecida

- **WHEN** a fonte entrega um MP4 sem rótulo de resolução
- **THEN** o stream recebe a qualidade `Desconhecida`.

### Requirement: Idioma da fonte

O rótulo `VOD DUB` SHALL classificar o stream como `Dublado`; o rótulo `VOD LEG` SHALL classificar como `Legendado`. Rótulo ausente, divergente do áudio solicitado ou desconhecido SHALL ser erro de contrato. Nenhum idioma SHALL ser promovido sem o rótulo.

#### Scenario: Áudio dublado

- **WHEN** a opção `dub` devolve uma fonte com rótulo `VOD DUB`
- **THEN** o stream sai com `language` `Dublado`.

#### Scenario: Áudio legendado

- **WHEN** a opção `leg` devolve uma fonte com rótulo `VOD LEG`
- **THEN** o stream sai com `language` `Legendado`.

#### Scenario: Rótulo desconhecido

- **WHEN** a fonte devolve rótulo ausente, desconhecido ou incompatível com o áudio solicitado
- **THEN** o provedor trata a opção como falha de contrato.

### Requirement: Legendas externas

O campo `subtitle` de cada fonte SHALL ser usado somente quando preenchido. Cada legenda SHALL ter URL HTTP(S) e idioma `Português`. URL inválida SHALL gerar aviso e omitir a legenda, preservando o stream de vídeo.

#### Scenario: Fonte sem legenda

- **WHEN** o campo `subtitle` é vazio
- **THEN** o stream não recebe o campo `subtitles`.

#### Scenario: Fonte com legenda

- **WHEN** o campo `subtitle` traz uma URL HTTP(S)
- **THEN** o stream recebe uma legenda com essa URL e idioma `Português`.

#### Scenario: Legenda inválida

- **WHEN** o campo `subtitle` traz uma URL inválida
- **THEN** o provedor registra o aviso, omite somente a legenda e ainda devolve o stream.

### Requirement: Contrato do stream

Todo stream SHALL ser montado com `buildStream` e o campo `format`, com `FORMATTER.AUTO` e `addon` `Vizer`. O `type` SHALL ser `mp4` e o `provider` SHALL ser `Vizer`. O provedor SHALL NOT informar `name` nem `title`, e a lista SHALL ser ordenada por qualidade.

#### Scenario: Formatação de filme

- **WHEN** um filme é resolvido
- **THEN** cada stream leva `addon` `Vizer`, `type` `mp4` e `provider` `Vizer`.

#### Scenario: Formatação de série

- **WHEN** um episódio é resolvido
- **THEN** cada stream leva temporada e episódio do pedido no `format`.

#### Scenario: Ordenação

- **WHEN** o provedor devolve streams de qualidades diferentes
- **THEN** a lista sai da maior para a menor qualidade.

### Requirement: Ausência, falhas e efemeridade

HTTP 404 de `sources.php` SHALL ser ausência sem erro. Falha de rede, sessão, token ou de todas as opções SHALL subir até `getStreams`, que SHALL registrar `[Vizer] ...` e devolver lista vazia. A URL assinada SHALL ser resolvida a cada execução e SHALL NOT aparecer em log, fixture ou documentação.

#### Scenario: Ausência reconhecida

- **WHEN** as opções de áudio respondem HTTP 404
- **THEN** o provedor devolve lista vazia sem `console.error`.

#### Scenario: Falha fatal

- **WHEN** a consulta, a sessão, o token ou todas as opções falham tecnicamente
- **THEN** `getStreams` registra `[Vizer] ...` e devolve lista vazia, sem streams parciais.

#### Scenario: Resolução a cada execução

- **WHEN** o provedor resolve o mesmo título em duas execuções
- **THEN** cada execução consulta o player e o redirecionamento de novo, sem reutilizar URL de mídia.

#### Scenario: Logs sanitizados

- **WHEN** o provedor registra aviso ou erro
- **THEN** a URL de mídia, o token e o cookie não aparecem na mensagem.
