# Proposal

## Why

A rodada online de 2026-11-23 deixou o `animezey` em `🔵 Parcial` com `movie 2/5`, mas três dos cinco filmes existem no índice e foram descartados por detalhes locais de validação: `1920x1040` lido como ano, metadados depois do ano de lançamento diluindo a similaridade e título romaji não consultado em pedidos de filme. O índice é majoritariamente de filmes de anime, então corrigir essa etapa é o ajuste com ganho real de alcance; o tipo TV não tem acervo de anime na fonte e fica fora desta mudança.

## What Changes

1. Consultar também os títulos romaji do TMDB em pedidos de filme, como já ocorre em série, mantendo o teto de seis termos por pedido.
2. Ignorar pares de resolução `NNNNxNNNN` na leitura do ano do nome do arquivo e na limpeza do título comparado.
3. Cortar o nome, para a comparação de título de filme, no primeiro ano de lançamento compatível com o ano do TMDB (tolerância de um ano), preservando o descarte quando nenhum ano do nome for compatível.
4. Cobrir os três casos com fixtures reais sanitizadas: `Akira`, `Princesa Mononoke` encontrado apenas pelo romaji e nome com resolução no lugar do ano.
5. Revalidar online no pacote `prism/all/all/all` e registrar a rodada em `providers.md`, atualizando a spec do provedor e os limites em `docs/provider-investigation.md`.

## Capabilities

### New Capabilities

### Modified Capabilities

- `animezey-provider`: a busca por filme passa a consultar títulos romaji e a validação de título/ano passa a ignorar resolução e a cortar o nome no ano de lançamento.

## Impact

1. Código do provedor: `src/animezey/extractor.js`.
2. Saídas geradas: `providers/animezey.js`, `gdrive/providers/animezey.js` e `prism/providers/animezey.js`.
3. Testes e fixtures: `test/animezey.test.js` e `test/fixtures/animezey/`.
4. Documentação: `openspec/specs/animezey-provider/spec.md`, `providers.md` e `docs/provider-investigation.md` (seção 3.28).
5. Sem alteração de manifest, de blocos em `src/_blocks/` ou do contrato global.
