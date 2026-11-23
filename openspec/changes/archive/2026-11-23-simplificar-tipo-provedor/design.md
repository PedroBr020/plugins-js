# Design

## Context

A tabela publica o formato de mídia de cada provedor. O leitor e o gravador usam a mesma estrutura de colunas.

## Goals / Non-Goals

1. Mostrar a categoria de entrega e preservar os resultados da verificação.

## Decisions

1. Converter os provedores de magnet e torrent para `P2P` e os de mídia por HTTP(S) para `HTTP`.
2. O leitor aceita somente os dois valores. O gravador preserva o tipo cadastrado quando atualiza a rodada.

## Risks / Trade-offs

1. Os detalhes de formato permanecem no cadastro do provedor.

## Validação

1. A classificação das 56 linhas foi conferida contra o cadastro. São 10 provedores P2P e 46 HTTP.
2. O lint e os 2.053 testes Node passaram. A atualização da coluna usa os resultados já registrados.
