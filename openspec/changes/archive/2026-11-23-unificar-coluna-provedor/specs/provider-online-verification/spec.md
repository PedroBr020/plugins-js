# Spec Delta

## MODIFIED Requirements

### Requirement: Resumo público da última rodada

`providers.md` SHALL conter uma tabela única com uma linha por provedor, identificado pelo ID na coluna `Provedor`, e os resultados mais recentes. Ao registrar uma rodada, o sistema SHALL atualizar somente a linha correspondente. Metadados da execução e resultados por título SHALL ficar no relatório local.

#### Scenario: Nova atualização

1. **WHEN** uma segunda rodada é registrada para um provedor
2. **THEN** o resumo novo substitui os resultados anteriores na linha, sem atualizar outras linhas.

#### Scenario: Tentativa inconclusiva após sucesso

1. **WHEN** uma nova tentativa inconclusiva sem comprovação dos tipos é registrada para um provedor antes estável
2. **THEN** o resumo passa a refletir a nova tentativa com status `Não verificado`.

#### Scenario: Migração do catálogo atual

1. **WHEN** um registro anterior contém somente aprovação de testes offline
2. **THEN** a tabela indica ausência de amostra online e a aprovação não comprova o funcionamento.
