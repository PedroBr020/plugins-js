# Proposal

## Why

1. A change do monitor de saúde fechou 50 dos 56 provedores do manifest com um caso de referência. Os seis restantes (`redeflix`, `embedmovies`, `kairou`, `animezey`, `noveflix` e `donghuanosekai`) ficaram sem `@healthCheck` e, portanto, sem detecção de regressão pelo monitor.
2. A checagem direta de 2026-11-23 mostrou causas distintas: integração desatualizada com fonte viva (`kairou`, `animezey`, `noveflix`), player morto (`embedmovies`), desafio anti-bot (`redeflix`) e origem indisponível (`donghuanosekai`). O problema não é falta de título no acervo; é falta de decisão e, em alguns casos, de manutenção do provedor.
3. Resolver os seis em uma única change evita seis ciclos de proposta, mantém a evidência online no mesmo lugar e permite comparar recuperação, desativação e rejeição sob o mesmo critério.

## What Changes

1. Investigar os seis provedores diretamente na fonte, registrando por provedor a URL consultada, o título ou caso tentado, o resultado e a decisão.
2. Atualizar a integração dos provedores cuja fonte continua pública e utilizável, começando por `kairou` (GET `/api/extract` com `sources`) e `animezey` (worker primário que responde). Para `noveflix`, `embedmovies`, `redeflix` e `donghuanosekai`, decidir entre correção, desativação e rejeição conforme a evidência.
3. Declarar `@healthCheck` somente depois de uma execução online positiva no pacote `prism/all/all/all`; caso contrário, registrar o impedimento e manter o provedor sem referência.
4. Desativar (`enabled: false`) ou remover e registrar em `rejected-providers.md` os provedores sem fonte utilizável, atualizando `providers.md` conforme as regras existentes.
5. Corrigir o `embedmovies` para pedir o `myembed.biz` como iframe (`Sec-Fetch-Dest: iframe`), condição para o invólucro entregar o player em vez do blog genérico.
6. Revalidar online os provedores alterados com a verificação completa; o caso de referência não altera o status público.
7. Atualizar `docs/provider-investigation.md`, as specs e os testes com o novo fluxo e os limites encontrados.

## Capabilities

### New Capabilities

1. `provider-source-recovery`: investigação, decisão e registro de provedores publicados que perderam a referência de saúde, com recuperação somente após evidência online e desativação ou rejeição quando a fonte não for utilizável.

### Modified Capabilities

1. `kairou-provider`: a consulta de extração passa a usar a interface pública atual (`GET /api/extract` com `type`, `tmdbId`, temporada e episódio) e a resposta `sources`, preservando o contrato dos streams.
2. `animezey-provider`: a busca passa a usar o worker primário que responde, removendo o worker limitado.
3. `noveflix-provider`: o gate passa a ler a `safelink` em `src` ou `data-src` e a travessia inclui a página de liberação pública até o `stream.php`.
4. `embedmovies-catalog`: o invólucro `myembed.biz` passa a ser pedido como iframe (`Sec-Fetch-Dest: iframe`), condição para devolver o player do `playerflix.ink` em vez de um blog genérico.

## Impact

1. Código: `src/kairou/`, `src/animezey/`, `src/noveflix/`, `src/embedmovies/`, `src/redeflix/` e `src/donghuanosekai/` conforme a decisão de cada um; `src/manifest.json`, testes, fixtures, `providers.md`, `rejected-providers.md` e `docs/provider-investigation.md`.
2. Dados: tags `@healthCheck` dos provedores recuperados; nenhuma chave, token ou serviço novo.
3. Dependência: a change `add-providers-health-monitor` fornece o leitor de `@healthCheck` e o monitor; esta change não altera o serviço.
4. Esta proposta não altera código, status, build, commit, branch ou worktree; a implementação futura decide o destino de cada um dos seis.
