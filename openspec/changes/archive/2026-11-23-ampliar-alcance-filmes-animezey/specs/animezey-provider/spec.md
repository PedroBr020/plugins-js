# Spec Delta

## MODIFIED Requirements

### Requirement: Busca no índice por título e coordenadas

O provedor SHALL consultar `POST https://animezey16082023.animezey16082023.workers.dev/1:search` com JSON `{ q, page_token: null, page_index: 0 }` e validar `{ nextPageToken, curPageIndex, data: { files[] } }`. Em filme, a busca SHALL somar título PT-BR, título original e títulos romaji do TMDB, até seis termos. Os workers `1.animezey23112022.workers.dev` e `1.animezeydl.workers.dev` SHALL NOT ser fallback; `429`, `5xx` e falha de transporte do worker em uso são falhas, não ausência.

#### Scenario: Busca de filme pelo título e ano

- **WHEN** o TMDB informa "A Viagem de Chihiro" (2001) e a busca devolve o arquivo `A Viagem de Chihiro (2001) [1080p][Dual Áudio].mkv`
- **THEN** o provedor aceita o arquivo como candidato do filme.

#### Scenario: Busca de episódio pelas coordenadas

- **WHEN** o pedido é S02E01 de uma série e a busca devolve `[Anitsu] Jujutsu Kaisen - S02E01 [BD 1080p x265 FLAC] [DUAL].mkv`
- **THEN** o provedor aceita o arquivo como candidato do episódio.

#### Scenario: Filme encontrado apenas pelo título romaji

- **WHEN** o pedido é "Princesa Mononoke" (1997), o título PT-BR não devolve arquivo de vídeo e o título romaji "Mononoke Hime" devolve `Mononoke Hime BD (1920x1040) Dual Audio 5.1.mkv`
- **THEN** o provedor consulta o romaji e aceita o arquivo como candidato do filme.

#### Scenario: Falha do primário não usa o secundário

- **WHEN** o worker em uso responde `429` ou `5xx`
- **THEN** o provedor trata como falha e não tenta os workers limitados como fallback.

#### Scenario: Lista vazia é ausência

- **WHEN** o worker responde `200` com `data.files: []`
- **THEN** o provedor trata o termo como ausência e não troca de worker.

### Requirement: Validação de identidade, tipo e coordenadas

O provedor SHALL aceitar o arquivo somente quando o nome, depois de remover grupos, tags de release e pares de resolução `NNNNxNNNN`, corresponder ao título do TMDB e às coordenadas pedidas: `SxxExx`, `xxExx` ou o número do episódio para série; para filme, a comparação SHALL usar o trecho anterior ao primeiro ano compatível com o ano do TMDB (tolerância de um ano) e SHALL descartar arquivo com temporada, episódio, título ou ano divergente.

#### Scenario: Resultado fuzzy de outra obra é descartado

- **WHEN** a busca por "Naruto S01E01" devolve episódios de "Boruto: Naruto Next Generations"
- **THEN** o provedor descarta os arquivos e devolve lista vazia.

#### Scenario: Temporada divergente é descartada

- **WHEN** o pedido é S01E01 e a busca devolve apenas `Demon.Slayer...S05E01...mkv`
- **THEN** o provedor descarta o arquivo e não o entrega como S01E01.

#### Scenario: Ano do filme divergente é descartado

- **WHEN** o pedido é o filme de 1988 e o nome do arquivo traz um ano diferente em mais de um ano
- **THEN** o provedor descarta o arquivo, mesmo com título parecido.

#### Scenario: Metadados depois do ano não impedem o filme

- **WHEN** o pedido é "Akira" (1988) e a busca devolve `Akira 1988 Penta Bluray1080p.mkv`
- **THEN** o título comparado é "Akira" e o arquivo é aceito.

#### Scenario: Resolução não é lida como ano

- **WHEN** o pedido é "Princesa Mononoke" (1997) e o nome do arquivo traz `(1920x1040)` sem outro ano de quatro dígitos
- **THEN** o provedor não trata `1920` como ano e decide pelo título.

#### Scenario: Ano presente no título do filme

- **WHEN** o pedido é um filme cujo título traz um ano (por exemplo, "Blade Runner 2049", 2017) e o nome do arquivo traz `2049` e `2017`
- **THEN** o provedor usa `2017`, compatível com o TMDB, como ano de lançamento e aceita o título anterior a ele.

#### Scenario: Arquivo sem coordenadas em pedido de série

- **WHEN** o pedido é de série e o nome do arquivo não contém temporada nem episódio reconhecíveis
- **THEN** o provedor descarta o arquivo e não usa a posição na lista como coordenada.
