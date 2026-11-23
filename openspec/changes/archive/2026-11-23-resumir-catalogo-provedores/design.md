# Design

## Context

O gravador e o validador usam as seções Markdown para persistir e recuperar detalhes já disponíveis no relatório local. A migração parte de 56 rodadas existentes, uma para cada provedor.

## Goals / Non-Goals

1. Preservar o status, a data, o formato e os resultados da última verificação de cada provedor em uma tabela.
2. Manter a seleção, a classificação e o relatório JSON da verificação online.

## Decisions

1. `movie` e `tv` usam as amostras dos tipos de mídia. Cada coluna de nicho conta somente os casos com a tag correspondente nos dois tipos. Um filme de anime participa de `movie` e de `anime`. Um provedor generalista pode ter amostras de nicho menores que cinco.
2. ✅ acompanha qualquer resultado positivo. ❌ acompanha uma amostra concluída com zero resoluções ou marca um tipo de mídia fora do escopo do provedor. Uma amostra sem resolução com casos pendentes ou inconclusivos recebe a indicação textual `inconclusivo`. Um catálogo sem amostra é exibido como `—`.
3. Na migração, recuperar as tags pelo tipo e ID TMDB nos catálogos da mesma revisão. O gravador passa a usar diretamente as tags do relatório.
4. O gravador substitui a linha do provedor de forma atômica. Uma nova tentativa inconclusiva substitui a evidência anterior. Uma gravação com o mesmo resumo mantém a linha como está.

## Risks / Trade-offs

1. A tabela perde os metadados usados pelo teste offline para conferir a versão do pacote, o perfil e as revisões dos catálogos. Ao mudar esses dados, o mantenedor atualiza a evidência com nova rodada ou marca a linha como `Não verificado` e limpa os resultados anteriores. A identidade completa segue registrada no JSON da execução.

## Validação

1. As 56 linhas foram conferidas contra os registros anteriores e os catálogos da mesma revisão. As proporções foram calculadas a partir dos casos da rodada registrada.
2. `npm run lint` e `npm test` passaram, com 2.052 testes. Uma nova rodada online ficou fora do escopo da alteração do formato.
