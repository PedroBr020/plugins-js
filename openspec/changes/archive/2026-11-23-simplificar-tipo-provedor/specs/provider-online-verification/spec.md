# Spec Delta

## MODIFIED Requirements

### Requirement: Resumo público da última rodada

`providers.md` SHALL conter uma tabela única com uma linha por provedor, identificado pelo ID na coluna `Provedor`, e os resultados mais recentes. A coluna `Tipo` SHALL exibir `P2P` ou `HTTP`. Ao registrar uma rodada, o sistema SHALL atualizar somente a linha correspondente. Metadados da execução e resultados por título SHALL ficar no relatório local.

#### Scenario: Nova atualização

1. **WHEN** uma segunda rodada é registrada para um provedor
2. **THEN** o resumo novo substitui os resultados anteriores na linha, sem atualizar outras linhas.

#### Scenario: Tentativa inconclusiva após sucesso

1. **WHEN** uma nova tentativa inconclusiva sem comprovação dos tipos é registrada para um provedor antes estável
2. **THEN** o resumo passa a refletir a nova tentativa com status `Não verificado`.

#### Scenario: Migração do catálogo atual

1. **WHEN** um registro anterior contém somente aprovação de testes offline
2. **THEN** a tabela indica ausência de amostra online e a aprovação não comprova o funcionamento.

#### Scenario: Tipo de entrega

1. **WHEN** a tabela apresenta um provedor de torrent ou um provedor de mídia por HTTP(S)
2. **THEN** a coluna `Tipo` exibe `P2P` para torrent e `HTTP` para HTTP(S).
