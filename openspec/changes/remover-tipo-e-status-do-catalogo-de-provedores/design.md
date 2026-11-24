# Design

## Context

`test/online/lib/providers-document.mjs` deriva o separador e a contagem de células do cabeçalho. A validação offline e o registro com `--record` usam o mesmo leitor. O gerador de linha reaproveita o `Tipo` lido do Markdown e formata o `Status` a partir da classificação da rodada.

O runner calcula a classificação e grava o relatório antes de registrar a linha. O monitor usa o manifest e as tags `@healthCheck`. A motivação da mudança está na [proposta](proposal.md).

## Goals / Non-Goals

1. Adotar um formato único para o catálogo, com leitura, escrita e validação consistentes.
2. Limitar a implementação ao catálogo, aos testes da infraestrutura e à documentação correspondente. O fluxo de execução dos provedores, os manifests, o build e o serviço do monitor ficam fora do escopo.

## Decisions

1. Migrar a tabela e o utilitário juntos. Derivar a leitura, a quantidade de células e a renderização da lista atualizada de cabeçalhos. Ler a data imediatamente após o último catálogo e simplificar os argumentos do gerador de linha para os campos ainda usados.
2. Retirar do utilitário a validação do tipo de entrega, o cálculo do status da linha e a formatação dos seus emojis. Preservar a correspondência entre IDs e manifest, a validação de `supportedTypes`, os limites das amostras e dos nichos, a sanitização e a exigência de data quando houver amostra.
3. Manter `aggregateProvider`, `summary.status`, o resumo do terminal e os códigos de saída como parte da execução online. Preservar a escrita atômica de uma linha, a idempotência e a exigência da combinação de referência no gravador. O contrato de retorno de `recordRun` continua expondo a classificação do relatório.
4. Usar o formato atual para representar evidência ausente ou invalidada. Células de resultados sem amostra usam `—`, e `❌` identifica os tipos fora do escopo. Preservar a última data conhecida até registrar uma nova rodada.

## Risks / Trade-offs

1. Uma migração parcial é rejeitada pelo leitor atual. Conferir cabeçalho, separador e todas as linhas na mesma mudança e adaptar as duas suítes em conjunto.
2. Leitores externos que usam posição precisam atualizar o mapeamento da data. A proposta identifica a quebra no formato Markdown.
3. A página pública perde a leitura imediata do meio de entrega e da classificação geral. Os resultados individuais por catálogo continuam visíveis, e o relatório da rodada fornece a classificação geral.

## Migration Plan

1. Retirar as duas células do cabeçalho, do separador e de todas as linhas de `providers.md`. Comparar as dez células restantes de cada linha com o estado anterior à migração.
2. Atualizar o utilitário, as suítes e a documentação no mesmo conjunto de alterações. Usar relatórios controlados nos testes de registro para reproduzir resultados positivos, negativos e inconclusivos.
3. Para reverter a mudança, restaurar juntos o formato anterior da tabela e os consumidores do Markdown.
