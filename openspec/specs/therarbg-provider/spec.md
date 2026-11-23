# therarbg-provider Specification

## Purpose
Definir a resolução segura de torrents do TheRARBG para filmes e episódios, distinguindo ausência de falha técnica.

## Requirements

### Requirement: Identidade e ausência

O provedor SHALL consultar a obra associada ao IMDb do pedido e verificar sua identidade e tipo antes de retornar streams. Uma ausência SHALL ser reconhecida somente quando comprovada pelo contrato da fonte; uma falha HTTP ou resposta inválida SHALL NOT ser silenciosamente convertida em ausência sem evidência de que aquela resposta representa ausência.

#### Scenario: Obra com lista vazia válida

- **WHEN** a fonte confirma a identidade da obra e retorna lista de torrents vazia
- **THEN** o provedor retorna lista vazia sem erro fatal.

#### Scenario: Obra não indexada na fonte

- **WHEN** a consulta da obra responder HTTP 404 com o corpo JSON documentado `{"error":"not found"}`
- **THEN** o provedor reconhece a ausência da obra, registra a ausência e retorna lista vazia sem erro fatal.

#### Scenario: Resposta HTTP sem semântica de ausência comprovada

- **WHEN** uma consulta necessária retorna HTTP 404 sem contrato comprovado de ausência para aquela operação
- **THEN** o provedor registra falha na fronteira e retorna lista vazia, sem classificá-la como ausência reconhecida.

#### Scenario: Identidade divergente

- **WHEN** a resposta contradiz a identidade ou o tipo da obra solicitada
- **THEN** o provedor não retorna streams daquela obra e registra a falha.

### Requirement: Confirmação das opções

O provedor SHALL retornar somente opções com metadados de idioma verificados e identidade consistente; episódios em pacotes SHALL apontar para o arquivo correspondente. Uma falha de opção independente SHALL preservar opções válidas e SHALL ser registrada, e falhas de todas as opções SHALL chegar à fronteira de erro.

#### Scenario: Filme com faixa comprovada

- **WHEN** um torrent de filme corresponde à obra e sua verificação confirma uma faixa portuguesa ou inglesa elegível
- **THEN** o provedor retorna o stream formatado com idioma correspondente à evidência.

#### Scenario: Episódio em pacote

- **WHEN** uma opção verificada contém o episódio solicitado e a lista ordenada do torrent identifica um único arquivo correspondente
- **THEN** o stream aponta para o índice desse arquivo.

#### Scenario: Opção falha e outra resolve

- **WHEN** uma opção independente falha tecnicamente e outra produz stream válido
- **THEN** o provedor retorna o stream válido e registra aviso da opção descartada.

#### Scenario: Nenhuma opção elegível

- **WHEN** todas as opções são descartadas por critérios de elegibilidade comprovados, sem falha técnica
- **THEN** o provedor retorna lista vazia sem erro fatal.

### Requirement: Classificação de idioma por faixa verificada

O idioma SHALL ser classificado pela evidência das faixas de áudio e legenda do Verifile. Áudio português brasileiro ou sem região elegível SHALL manter os valores PT atuais; áudio inglês sem português SHALL virar `Gringo`; outro idioma estrangeiro SHALL virar `Gringo` sem prioridade; áudio não identificado SHALL virar `Idioma Desconhecido`.

#### Scenario: Português brasileiro

- **WHEN** o áudio verificado é `pob`, `pt-br` ou `por` com título brasileiro
- **THEN** o stream sai `Dublado`, como hoje.

#### Scenario: Inglês sem português

- **WHEN** o áudio verificado é `eng` ou `en` e não há áudio português elegível
- **THEN** o stream sai `Gringo` e fica marcado internamente como inglês.

#### Scenario: Legenda portuguesa com áudio inglês

- **WHEN** o áudio é inglês e a legenda portuguesa completa é a evidência PT
- **THEN** o stream sai `Legendado` ou `Legendado (Dialeto Desconhecido)`, como hoje.

#### Scenario: Outro idioma estrangeiro

- **WHEN** o áudio verificado é russo, espanhol ou outro idioma sem português nem inglês
- **THEN** o stream sai `Gringo` e fica marcado como outro idioma, sem prioridade.

#### Scenario: Áudio não identificado

- **WHEN** nenhuma faixa de áudio comprova português, inglês ou outro idioma
- **THEN** o stream sai `Idioma Desconhecido` e é descartado na seleção.

### Requirement: Seleção de no máximo um stream por qualidade

A lista final SHALL ter no máximo um stream por qualidade normalizada. Em cada qualidade, português SHALL vencer inglês; sem português, inglês SHALL preencher a qualidade; outros idiomas e `Idioma Desconhecido` SHALL ser descartados. Entre candidatos do mesmo grupo e qualidade, SHALL ficar o de mais seeders.

#### Scenario: Português vence inglês

- **WHEN** a mesma qualidade tem um candidato português e um inglês
- **THEN** somente o português é devolvido naquela qualidade.

#### Scenario: Inglês preenche qualidade sem português

- **WHEN** 4K tem apenas inglês e 1080p tem português
- **THEN** a lista traz um 4K inglês e um 1080p português.

#### Scenario: Outro idioma é descartado

- **WHEN** a única opção de uma qualidade é russa ou espanhola
- **THEN** aquela qualidade não produz stream.

#### Scenario: Duas opções PT na mesma qualidade

- **WHEN** duas opções portuguesas têm a mesma qualidade e seeders diferentes
- **THEN** apenas a de mais seeders é devolvida.

#### Scenario: Sem português nem inglês

- **WHEN** todos os candidatos são de outros idiomas ou têm idioma desconhecido
- **THEN** o provedor devolve lista vazia, sem erro fatal.

### Requirement: Escolha das confirmações por qualidade

O provedor SHALL confirmar no máximo seis hashes por pedido, somente com `verifile=verified`, e SHALL escolher os candidatos para cobrir qualidades distintas, com português primeiro e episódio avulso antes de pacote. HTTP 429 SHALL interromper novas confirmações sem repetir chamadas.

#### Scenario: Cobertura de qualidades

- **WHEN** há candidatos em 4K, 1080p e 720p e o limite é seis
- **THEN** os seis confirmados incluem ao menos um de cada qualidade disponível.

#### Scenario: Português primeiro

- **WHEN** uma qualidade tem candidatos com e sem termo de português
- **THEN** o candidato português é confirmado antes do inglês naquela qualidade.

#### Scenario: Estado não verificado

- **WHEN** o candidato tem `verifile` diferente de `verified`
- **THEN** ele é descartado por triagem e outra opção é considerada.

#### Scenario: Cota esgotada

- **WHEN** uma confirmação responde HTTP 429
- **THEN** novas confirmações são interrompidas e as já iniciadas terminam.

### Requirement: Manifesto com português e inglês

A entrada `therarbg` do manifest SHALL declarar `contentLanguage` com `"pt"` e `"en"` e descrever o acervo global com saída em português e inglês, mantendo `"pt"` na lista.

#### Scenario: Idioma da entrada

- **WHEN** o manifest é lido
- **THEN** `contentLanguage` é `["pt", "en"]` e a descrição cita português e inglês.

#### Scenario: Contrato do manifest

- **WHEN** os testes de manifest rodam
- **THEN** a entrada continua válida, com `"pt"` na lista e `formats` não vazio.
