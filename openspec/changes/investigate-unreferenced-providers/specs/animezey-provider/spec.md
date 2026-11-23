# Spec Delta

## MODIFIED Requirements

### Requirement: Busca no índice por título e coordenadas

O provedor SHALL consultar `POST https://animezey16082023.animezey16082023.workers.dev/1:search` com corpo JSON `{ q, page_token: null, page_index: 0 }` e validar a resposta `{ nextPageToken, curPageIndex, data: { files[] } }`. Os workers `1.animezey23112022.workers.dev` e `1.animezeydl.workers.dev` SHALL NOT ser usados como fallback enquanto estiverem limitados ou sem download reproduzível; `429`, `5xx` e falha de transporte do worker em uso são falhas, não ausência.

#### Scenario: Busca de filme pelo título e ano

- **WHEN** o TMDB informa "A Viagem de Chihiro" (2001) e a busca devolve o arquivo `A Viagem de Chihiro (2001) [1080p][Dual Áudio].mkv`
- **THEN** o provedor aceita o arquivo como candidato do filme.

#### Scenario: Busca de episódio pelas coordenadas

- **WHEN** o pedido é S02E01 de uma série e a busca devolve `[Anitsu] Jujutsu Kaisen - S02E01 [BD 1080p x265 FLAC] [DUAL].mkv`
- **THEN** o provedor aceita o arquivo como candidato do episódio.

#### Scenario: Falha do primário não usa o secundário

- **WHEN** o worker em uso responde `429` ou `5xx`
- **THEN** o provedor trata como falha e não tenta os workers limitados como fallback.

#### Scenario: Lista vazia é ausência

- **WHEN** o worker responde `200` com `data.files: []`
- **THEN** o provedor trata o termo como ausência e não troca de worker.
