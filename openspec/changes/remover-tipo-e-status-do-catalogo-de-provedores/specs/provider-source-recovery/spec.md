# Spec Delta

## ADDED Requirements

### Requirement: Evidência pública preservada pelo caso de referência

A execução do caso de referência SHALL preservar os resultados por catálogo e a data em `providers.md`. O registro de resultados da fonte recuperada SHALL vir de uma verificação online completa de cinco títulos por tipo suportado, na combinação `prism/all/all/all`.

#### Scenario: Caso de referência passa

1. **WHEN** o caso único passa
2. **THEN** a tabela mantém os resultados e a data registrados.

#### Scenario: Caso de referência falha

1. **WHEN** o caso único falha
2. **THEN** a tabela mantém os resultados e a data registrados.

#### Scenario: Rodada completa com registro

1. **WHEN** a verificação de referência da fonte recuperada roda com `--record`
2. **THEN** `providers.md` recebe os resultados por catálogo e a data da rodada na linha do provedor.

## REMOVED Requirements

### Requirement: Status público preservado

**Reason**: O catálogo apresenta resultados por catálogo e data da rodada.

**Migration**: Comparar os resultados e a data em `providers.md` e consultar a classificação no relatório da rodada.
