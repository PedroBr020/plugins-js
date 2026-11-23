# Design

## Context

O gravador já localiza a linha pelo ID. O nome de exibição ocupa uma coluna independente.

## Goals / Non-Goals

1. Exibir o ID na coluna **Provedor** e preservar os dados das demais colunas.

## Decisions

1. Preservar a formatação Markdown dos IDs e manter a validação contra o manifest.
2. Atualizar o cabeçalho e as linhas da tabela junto com o leitor, o gravador e os testes.

## Risks / Trade-offs

1. O leitor e o gravador passam a exigir o novo cabeçalho.

## Validação

1. O lint e os 2.052 testes Node passaram. A alteração usa os resultados já registrados.
