# Design

## Context

1. Motivação em [proposal.md](proposal.md#why).
2. Hoje o manifest tem 56 provedores, dois com `enabled: false`: `redeflix` e `donghuanosekai`. Ambos foram desativados em 2026-11-23 pela change `investigate-unreferenced-providers` (RedeFlix por Turnstile nas rotas `/filme` e `/serie`; Donghua No Sekai por HTTP 522 persistente). Ver [design da investigação](../investigate-unreferenced-providers/design.md).
3. O status `Desativado` nasce em `statusForTypes` (`test/online/lib/classify.mjs`), é exigido por `validate` em `test/online/lib/providers-document.mjs` e tem um ramo próprio em `test/online/run.mjs`, que grava a rodada sem casos. O relatório (`test/online/lib/report.mjs`) registra `provider.enabled`.
4. A regra atual está em `AGENTS.md` (Documentação, item 9), `docs/tests.md` (seção 7), `test/README.md` e nas specs `rejected-providers-registry`, `provider-online-verification` e `provider-source-recovery` (esta ainda no delta da change `investigate-unreferenced-providers`, com todas as tarefas concluídas e sem arquivamento).
5. `test/rejected-providers.test.js` valida tabela, seções, categorias, sanitização e o conflito com o manifest. Não conhece referência de commit.
6. `test/manifest.test.js` aceita `enabled` como qualquer booleano e usa `providers/redeflix.js` para provar que o adaptador preserva exportações adicionais (`ALIASES`, `PROVIDER_NAME`).
7. O hash curto do repositório tem oito caracteres (`core.abbrev` automático). O Raflix foi removido em `4cf5ad2c`, cujo pai é `30287515`; nessa época o manifest de origem ficava em `manifest.json`, e não em `src/manifest.json`.

## Goals / Non-Goals

**Goals:**

1. Tornar a remoção o único destino de um provedor inviável, com a regra escrita em `AGENTS.md` e validada por teste.
2. Garantir que `rejected-providers.md` aponte, para todo provedor removido, o último commit que ainda contém o código.
3. Eliminar o status `Desativado` da verificação online sem alterar os demais status.

**Non-Goals:**

1. Alterar o monitor de saúde (`lib/health/`, `providers-health.js`), que já ignora `enabled: false` de forma defensiva e pertence à change aberta `add-providers-health-monitor`. Com o manifest validado, o filtro nunca encontra entradas desativadas.
2. Alterar o bloco `redeflix-player`, usado pelo NixPlay. Os valores padrão do bloco continuam com o nome RedeFlix.
3. Reavaliar a disponibilidade das fontes removidas.

## Decisions

1. **Referência `Removido após o commit` com o hash do pai da remoção.** Um commit não pode citar o próprio hash. O último commit com o provedor é o `HEAD` no momento da remoção e já existe quando a remoção é escrita, então a remoção, a documentação e o registro cabem num único commit, como exige a regra 5 de commits. `git show <hash>:src/<id>/` recupera o código. Alternativa descartada: registrar em commit seguinte o hash do commit de remoção, que separa documentação do código e deixa um intervalo sem registro.
2. **Frase fixa no campo `Evidência e referência`, sem sétimo campo.** Manter os seis campos obrigatórios evita mudar a estrutura de todas as seções. O teste localiza `Removido após o commit` e valida o formato `` `[0-9a-f]{7,40}` ``. Alternativa descartada: campo `Commit da remoção` obrigatório, que não se aplica a fontes rejeitadas sem publicação.
3. **Teste de formato e de histórico local.** O teste valida o formato da referência quando ela aparece e exige a frase nas seções `RedeFlix`, `Donghua No Sekai` e `Raflix`. Para cada referência, lê com `git show <hash>:src/manifest.json` (ou `manifest.json`, local anterior) e confirma que o ID ainda está listado. O Git é local, sem rede; o repositório não tem CI com clone raso. Fora de um repositório Git, o teste falha com mensagem clara, em vez de pular.
4. **`enabled` obrigatório e sempre `true`.** O app exige o campo; o teste do manifest passa a exigir `true` com mensagem que manda remover o provedor. É o único ponto de bloqueio; os demais consumidores deixam de tratar `false`.
5. **Remoção do ramo `Desativado` na verificação online.** `statusForTypes` passa a receber só os estados; o ramo de `run.mjs` para `enabled === false` e o campo `enabled` do relatório saem. Uma linha `⚫ Desativado` em `providers.md` falha na validação porque difere do status esperado. Alternativa descartada: manter o status como valor morto, o que contraria a regra e o princípio sem defaults silenciosos.
6. **Categorias dos provedores removidos.** RedeFlix: `Bloqueio anti-bot`, porque o impedimento das rotas de player é o Turnstile; a API que exige usuário e senha entra no motivo. Donghua No Sekai: `Sem mídia utilizável`, porque a origem não entrega páginas; o critério de reavaliação é a volta da origem.
7. **Guia de investigação.** A seção 3.9 continua (o método segue em uso no NixPlay) e passa a dizer que o provedor RedeFlix foi removido. A seção 3.44 descrevia só o Donghua No Sekai e permanece com a situação **Sem uso**, o link para `rejected-providers.md` e o hash do commit no lugar dos links para `src/` e `test/`. Nova regra em `AGENTS.md` e no guia: os métodos do guia não são removidos quando o provedor sai para os rejeitados; o guia é um catálogo de métodos. Alternativa descartada: remover e renumerar, como na remoção do Raflix, que perde o método e quebra referências de outras changes (a `ampliar-cineveo-com-pobreflixfree` cita a §3.49).
8. **Ordem com a change `investigate-unreferenced-providers`.** Ela é arquivada antes desta, para que `provider-source-recovery` exista nas specs principais quando esta delta for aplicada. As tarefas dela já estão concluídas e o arquivamento não altera código.
9. **Perfil `donghua` preservado.** O catálogo e a coluna `donghua` continuam, pois outros provedores têm casos com essa tag; sai apenas o perfil `donghuanosekai` em `test/online/profiles.json`.
10. **Rejeição de fonte nova sem change.** As rejeições do AnimeTR e do VidSrc tiveram change e requisito próprio na spec só para registrar a entrada. Uma fonte que nunca teve código não muda o comportamento do repositório, e as regras genéricas do registro (tabela, categoria, seis campos, sanitização, conflito com o manifest) já validam a entrada. Por isso basta a edição direta de `rejected-providers.md`, com a evidência no campo `Evidência e referência`. A change continua obrigatória quando já existe uma aberta para a fonte ou quando a rejeição remove um provedor publicado. Alternativa descartada: manter a change obrigatória, que gera proposta, delta e arquivamento sem código para uma única linha de documentação.

## Risks / Trade-offs

1. [O hash citado pode não ser o último commit com o provedor se outro commit entrar entre a escrita e a remoção] → A tarefa de remoção lê `git rev-parse --short HEAD` imediatamente antes do commit; o teste de histórico confirma que o ID ainda está no manifest desse commit.
2. [Um rebase reescreve os hashes e invalida a referência] → O teste de histórico falha e aponta a seção a corrigir.
3. [Fonte com queda temporária é removida e precisa de nova proposta para voltar] → O critério de reavaliação descreve a volta da origem, e o código fica recuperável pelo hash citado.
4. [`openspec validate` da delta `provider-source-recovery` antes do arquivamento da change anterior] → A primeira tarefa arquiva `investigate-unreferenced-providers`; a validação estrita desta change roda depois.
5. [Relatórios antigos em `test/artifacts/online/` ainda têm `provider.enabled`] → A pasta é ignorada pelo Git e os leitores não dependem do campo.

## Migration Plan

1. Arquivar `investigate-unreferenced-providers`.
2. Aplicar a regra e os testes, remover os dois provedores com o hash do `HEAD` em cada seção e migrar a entrada do Raflix.
3. Rodar `npm run lint`, `npm test` e `npm run build:min`. Sem rodada online: nenhum provedor publicado muda de comportamento.
4. Rollback: `git revert` dos commits da mudança restaura os provedores com `enabled: false` e o status `Desativado`.

## Validação

Rodada final em 2026-11-23: `npm run lint` sem erros, `npm test` com 2099 testes passando, `npm run build:min` sem diferenças e `openspec validate remover-provedores-inviaveis --strict` válido. Sem rodada online, porque nenhum provedor publicado muda de comportamento.

1. **`rejected-providers-registry`.**
   1. *Conflito com o manifest*: `test/rejected-providers.test.js`, "campo obrigatório ausente, conflito com manifest e segredo são rejeitados".
   2. *Provedor desativado no manifest*: `test/manifest.test.js`, "provedor desativado no manifest exige a remoção", e a checagem por provedor real.
   3. *Referência de commit malformada*: "referência de commit malformada ou sem o provedor é rejeitada".
   4. *Recuperação pelo histórico*: "leitor do histórico encontra o manifest na raiz em commits antigos e falha com hash desconhecido" e a validação do documento real, que consulta o Git para `30287515`, `32998b9b` e `59bfad06`.
   5. *Entrada sem change validada*: "entrada de fonte nova sem change nem commit é aceita sem consultar o Git".
   6. *RedeFlix*, *Donghua No Sekai* e *Raflix* (linha, categoria, referência e critério): os três testes nomeados pelas seções. *Fonte fora do manifest*: validação do documento real contra `src/manifest.json` e `test/providers-catalog.test.js`, que exige que `providers.md` liste exatamente o manifest.
2. **`provider-online-verification`.** *Status desativado na tabela*: `test/providers-catalog.test.js`, "status Desativado na tabela é rejeitado"; ausência do valor: `test/online-classify.test.js`, "não existe status Desativado". *Status visual na tabela*: testes existentes de `providers-catalog` e `online-record`.
3. **`provider-source-recovery`.** *Registry sem conflito*: o mesmo teste de conflito do item 1.1.
4. **`donghuanosekai`.** Capability aposentada; a suíte do provedor saiu com ele.
5. **Fora da automação, declarados.** Os cenários de processo não têm teste Node, porque descrevem a conduta do agente e não um comportamento do código: *Provedor passa a exigir conta*, *Fonte nova rejeitada sem change*, *Rejeição dentro de change existente*, *Provedor publicado inviável* (`rejected-providers-registry`) e os cenários de decisão do ciclo em `provider-source-recovery`. A regra está em `AGENTS.md`, e os registros resultantes passam pelas mesmas validações do item 1.
