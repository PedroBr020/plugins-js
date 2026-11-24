# Proposal

## Why

A tabela pública pode ser mais compacta para facilitar a leitura dos resultados por catálogo e da data da última verificação. Hoje o formato da tabela é exigido pelo registro online e pelos testes, por isso a remoção das colunas precisa de uma mudança coordenada.

## What Changes

1. **BREAKING** para leitores do Markdown que dependem dos cabeçalhos ou posições atuais. Remover as colunas `Tipo` e `Status` de `providers.md` e preservar os IDs, os resultados por catálogo e as datas registradas.
2. Adaptar a validação do catálogo e o registro da rodada de referência ao formato de dez colunas. Cada execução com `--record` atualiza somente a linha do provedor avaliado.
3. Manter a classificação da rodada no terminal e no relatório local, com os critérios atuais de funcionamento e publicação.

## Capabilities

### New Capabilities

### Modified Capabilities

1. `provider-online-verification` passa a exigir a tabela compacta, com classificação no relatório e no terminal.
2. `provider-health-monitor` descreve a preservação dos resultados e da data públicos após a tentativa do monitor.
3. `provider-source-recovery` vincula a atualização do resumo público à verificação completa com registro.

## Impact

1. `providers.md`, o utilitário que lê, valida e gera suas linhas e os testes do catálogo e do registro.
2. As três specs delta, `README.md`, `AGENTS.md`, `docs/arch.md`, `docs/tests.md`, `docs/provider-investigation.md` e `test/README.md`.
