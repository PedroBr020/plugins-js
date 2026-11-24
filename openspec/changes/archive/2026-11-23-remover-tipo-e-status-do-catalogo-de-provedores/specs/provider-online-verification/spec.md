# Spec Delta

## ADDED Requirements

### Requirement: Classificação da rodada independente de testes unitários

A verificação online SHALL classificar a rodada como `Estável` com todos os tipos suportados comprovados, `Parcial` com parte comprovada e o restante concluído sem resolução, `Instável` com todos concluídos sem resolução ou `Não verificado` sem evidência aplicável suficiente. O relatório local e o terminal SHALL informar a classificação, usando somente a evidência online. A classificação SHALL usar somente esses quatro valores.

#### Scenario: Um título resolvido por tipo

1. **WHEN** `movie` e `tv` resolvem um título cada em uma rodada de referência registrada
2. **THEN** o terminal e o relatório informam `Estável`, e a tabela exibe `✅ 1/5` nas duas colunas.

#### Scenario: Falha de infraestrutura sem evidência

1. **WHEN** a avaliação é inconclusiva e carece de comprovação para um ou mais tipos
2. **THEN** a classificação é `Não verificado`, e o relatório registra o resultado inconclusivo.

### Requirement: Data curta da última verificação

A coluna `Última verificação` SHALL exibir a última data registrada em `AAAA-MM-DD` ou `—` quando ainda não houver data registrada.

#### Scenario: Registro da rodada

1. **WHEN** uma rodada de referência é registrada
2. **THEN** a linha do provedor exibe a data da nova rodada em `AAAA-MM-DD`.

#### Scenario: Provedor sem data registrada

1. **WHEN** um provedor entra na tabela antes da primeira rodada registrada
2. **THEN** a coluna `Última verificação` exibe `—`.

## MODIFIED Requirements

### Requirement: Resumo público da última rodada

`providers.md` SHALL conter uma tabela única com uma linha por provedor publicado identificado pelo ID. As colunas SHALL seguir a ordem `Provedor`, `movie`, `tv`, `anime`, `dorama`, `novela`, `donghua`, `anos-2mil`, `gl` e `Última verificação`, com exatamente dez colunas. O registro de uma rodada SHALL atualizar somente a linha avaliada. Metadados da execução e resultados por título SHALL ficar no relatório local.

#### Scenario: Nova atualização

1. **WHEN** uma segunda rodada é registrada para um provedor
2. **THEN** os novos resultados e a nova data substituem os anteriores na linha desse provedor, com as demais linhas intactas.

#### Scenario: Tentativa inconclusiva após sucesso

1. **WHEN** uma nova tentativa inconclusiva é registrada após uma rodada estável
2. **THEN** os resultados e a data na linha refletem a nova tentativa, e o relatório informa `Não verificado` se faltar comprovação para algum tipo.

#### Scenario: Evidência de uma configuração anterior

1. **WHEN** o pacote, o perfil ou os catálogos mudam e a verificação existente corresponde à configuração anterior
2. **THEN** até o registro de uma nova rodada, os resultados anteriores são limpos, `❌` indica cada tipo fora do escopo e a última data conhecida é preservada.

#### Scenario: Migração do catálogo atual

1. **WHEN** um registro anterior contém somente aprovação de testes offline
2. **THEN** a tabela indica ausência de amostra online, e a aprovação offline fica restrita à validação de desenvolvimento.

#### Scenario: Tipo de entrega

1. **WHEN** a tabela apresenta um provedor de torrent e um provedor de mídia por HTTP(S)
2. **THEN** ambas as linhas seguem as mesmas dez colunas de identificação, resultados por catálogo e data.

### Requirement: Variante sem filtros como referência pública

A rodada registrada na tabela pública SHALL executar o pacote publicado de `prism/all/all/all` e registrar sua identidade. A evidência de uma combinação filtrada SHALL ficar no relatório da execução correspondente.

#### Scenario: Perfil filtrado esvazia a lista

1. **WHEN** uma execução online valida uma variante que aplica filtros e recebe lista vazia
2. **THEN** o relatório da variante registra o resultado, e a tabela preserva os resultados e a data da última rodada de referência registrada.

## REMOVED Requirements

### Requirement: Status público independente de testes unitários

**Reason**: A tabela pública passa a apresentar os resultados por catálogo e a data.

**Migration**: Consultar a classificação no terminal ou no relatório local da rodada.

### Requirement: Status visual e data curta

**Reason**: A classificação visual sai da tabela, que mantém a data curta.

**Migration**: Consultar `Última verificação` na tabela e a classificação no relatório local ou no terminal.
