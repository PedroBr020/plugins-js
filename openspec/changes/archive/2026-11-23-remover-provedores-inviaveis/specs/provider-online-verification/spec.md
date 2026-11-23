# Spec Delta

## MODIFIED Requirements

### Requirement: Status público independente de testes unitários

O status SHALL ser `Estável` com todos os tipos comprovados, `Parcial` quando parte é comprovada e o restante conclui sem resolução, `Instável` quando todos concluem sem resolução e `Não verificado` sem evidência aplicável suficiente. Não SHALL existir status `Desativado`: o provedor inviável é removido do repositório. Aprovação e cobertura offline SHALL não participar da classificação.

#### Scenario: Sucesso baixo não significa parcial

1. **WHEN** `movie` e `tv` resolvem somente um título cada
2. **THEN** o status é `Estável`, com indicativo `✅ 1/5` em cada uma dessas colunas.

#### Scenario: Falha de infraestrutura sem evidência

1. **WHEN** a avaliação é inconclusiva e não comprova todos os tipos
2. **THEN** o status é `Não verificado`, e o relatório registra o resultado inconclusivo.

#### Scenario: Mudança do código

1. **WHEN** a configuração avaliada muda e só existe verificação da configuração anterior
2. **THEN** os resultados anteriores são limpos da tabela e o provedor fica `Não verificado` até uma nova execução.

#### Scenario: Status desativado na tabela

1. **WHEN** uma linha de `providers.md` exibe `⚫ Desativado`
2. **THEN** a validação da tabela rejeita o status, porque o valor esperado é derivado só da evidência online.

### Requirement: Status visual e data curta

A tabela SHALL exibir o status com `🟢` para `Estável`, `🔵` para `Parcial`, `🔴` para `Instável` e `🟠` para `Não verificado`. A coluna de última verificação SHALL exibir somente a data no formato `AAAA-MM-DD`.

#### Scenario: Status visual na tabela

1. **WHEN** a tabela de provedores é exibida
2. **THEN** o status aparece com o indicador correspondente (`🟢`, `🔵`, `🔴` ou `🟠`) e a última verificação aparece apenas como data.
