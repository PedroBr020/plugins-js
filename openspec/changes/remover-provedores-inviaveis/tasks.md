# Tasks

## 1. Pré-requisito

- [x] 1.1 Arquivar `investigate-unreferenced-providers` com `openspec archive investigate-unreferenced-providers --yes`, depois de confirmar que todas as tarefas estão marcadas e que `npm test` passa; verificar que `openspec/specs/provider-source-recovery/spec.md` existe e commitar como `docs(openspec): arquiva change investigate-unreferenced-providers`.

## 2. Referência de commit no registro de rejeitados

- [x] 2.1 Em `test/rejected-providers.test.js`, validar a frase `Removido após o commit` seguida de hash entre crases com 7 a 40 caracteres hexadecimais e, para cada referência, confirmar com `git show <hash>:src/manifest.json` (ou `<hash>:manifest.json`) que o ID da seção está listado; falhar com mensagem clara fora de um repositório Git. Cobrir no documento sintético o hash malformado, o ID ausente no commit e uma entrada de fonte nova sem referência a change nem a commit, que deve ser aceita. Verificar com `node --test test/rejected-providers.test.js`.
- [x] 2.2 Migrar a seção `## Raflix` para citar `Removido após o commit \`30287515\``, mantendo a change arquivada como referência, e adicionar o teste que exige a frase nessa seção. Verificar com `node --test test/rejected-providers.test.js`.
- [x] 2.3 Rodar `npm run lint` e `npm test` e commitar como `test(rejected-providers): valida a referência ao commit da remoção`, com `OpenSpec: remover-provedores-inviaveis` no corpo.

## 3. Remoção do RedeFlix

- [x] 3.1 Remover a entrada `redeflix` de `src/manifest.json`, `src/redeflix/`, `test/redeflix.test.js`, `test/fixtures/redeflix/` e as saídas `providers/redeflix.js`, `gdrive/providers/redeflix.js` e `prism/providers/redeflix.js`; manter `src/_blocks/redeflix-player/`, sua suíte e as fixtures do NixPlay. Verificar com `git grep -n -i redeflix -- src/manifest.json src test` que só restam o bloco, sua suíte e o NixPlay.
- [x] 3.2 Trocar `providers/redeflix.js` por `providers/pobreflix-nixplay.js` no teste do adaptador em `test/manifest.test.js`, rodar `npm run build:min` e verificar com `node --test test/manifest.test.js` que os manifests de formato estão em sincronia.
- [x] 3.3 Remover a linha do `redeflix` de `providers.md` e atualizar a seção 3.9 de `docs/provider-investigation.md` para dizer que o provedor foi removido e que o método segue em uso no NixPlay; verificar com `node --test test/providers-catalog.test.js`.
- [x] 3.4 Registrar `redeflix` em `rejected-providers.md` (tabela e seção `## RedeFlix`) com categoria `Bloqueio anti-bot`, domínios investigados, motivo (Turnstile em `/filme` e `/serie`, listas públicas sem mídia, API com usuário e senha), `Removido após o commit` com o hash de `git rev-parse --short HEAD` lido logo antes do commit, e critério de reavaliação; adicionar o teste que exige a linha, a categoria, a frase e o critério. Verificar com `node --test test/rejected-providers.test.js`.
- [x] 3.5 Rodar `npm run lint` e `npm test` e commitar como `chore(redeflix)!: remove provedor RedeFlix`, com rodapé `BREAKING CHANGE:` e `OpenSpec: remover-provedores-inviaveis` no corpo.

## 4. Remoção do Donghua No Sekai

- [x] 4.1 Remover a entrada `donghuanosekai` de `src/manifest.json`, `src/donghuanosekai/`, `test/donghuanosekai.test.js`, `test/fixtures/donghuanosekai/` e as três saídas geradas; remover o perfil de `test/online/profiles.json` e a expectativa em `test/online-catalog.test.js`, mantendo o catálogo `donghua`. Rodar `npm run build:min` e verificar com `git grep -n -i donghuanosekai -- src test providers gdrive prism` que não restam referências.
- [x] 4.2 Remover a linha de `providers.md`; manter a seção 3.44 de `docs/provider-investigation.md` com situação **Sem uso**, link para `rejected-providers.md` e o hash do commit no lugar dos links para `src/` e `test/`, sem renumerar. Registrar a regra em `AGENTS.md` (Documentação, item 8) e no guia (seção 1, categoria **Sem uso**; seção 6, métodos não são removidos com o provedor). Verificar com `node --test test/providers-catalog.test.js` e com `rg -n "donghuanosekai/" docs/provider-investigation.md` sem links para código removido.
- [x] 4.3 Registrar `donghuanosekai` em `rejected-providers.md` (tabela e seção `## Donghua No Sekai`) com categoria `Sem mídia utilizável`, domínio `donghuanosekai.com`, motivo (HTTP 522 persistente em `/`, `/?s=` e `www` em 2026-11-23), `Removido após o commit` com o hash de `git rev-parse --short HEAD` lido logo antes do commit, e critério de reavaliação (origem de volta com busca e players utilizáveis); adicionar o teste correspondente. Verificar com `node --test test/rejected-providers.test.js`.
- [x] 4.4 Rodar `npm run lint` e `npm test` e commitar como `chore(donghuanosekai)!: remove provedor Donghua No Sekai`, com rodapé `BREAKING CHANGE:` e `OpenSpec: remover-provedores-inviaveis` no corpo.

## 5. Regra sem provedores desativados

- [ ] 5.1 Em `test/manifest.test.js`, exigir `enabled === true` em toda entrada, com mensagem que manda remover o provedor inviável e registrá-lo em `rejected-providers.md`. Verificar com `node --test test/manifest.test.js`.
- [ ] 5.2 Remover `STATUSES.DISABLED` e o parâmetro `enabled` de `statusForTypes` em `test/online/lib/classify.mjs`, o ramo `enabled === false` de `test/online/run.mjs` e o campo `enabled` de `test/online/lib/report.mjs`; ajustar `test/online/lib/providers-document.mjs`. Substituir os testes de desativado em `test/online-classify.test.js`, `test/online-record.test.js` e `test/providers-catalog.test.js` por um caso em que `⚫ Desativado` na tabela é rejeitado. Verificar com `node --test test/online-classify.test.js test/online-record.test.js test/providers-catalog.test.js test/online-report.test.js`.
- [ ] 5.3 Atualizar `AGENTS.md` (Documentação, item 9, e Provedores rejeitados) com a regra: provedor inviável é removido, nunca desativado, e a seção cita `Removido após o commit` com o hash do último commit que contém o provedor; no Fluxo de trabalho (OpenSpec), registrar a exceção: investigação de fonte nova, sem change anterior, que termina em rejeição dispensa change e é registrada por edição direta de `rejected-providers.md`, em commit `docs(rejected-providers): registra rejeição do <Provedor>`; remoção de provedor publicado e rejeição dentro de change aberta continuam com change. Ajustar `docs/provider-investigation.md` (seção 1, item 7) para mandar a evidência dessa rejeição direto ao campo `Evidência e referência`. Atualizar `docs/tests.md` (seção 7) e `test/README.md` sem o status `Desativado`. Verificar com `rg -n "rejected-providers" AGENTS.md docs/provider-investigation.md` que a exceção aparece nos dois e com `rg -n "Desativado|enabled: false" AGENTS.md docs test/README.md providers.md` sem ocorrências fora do texto da nova regra.
- [ ] 5.4 Rodar `npm run lint` e `npm test` e commitar como `test(online)!: remove o status Desativado`, com rodapé `BREAKING CHANGE:` e `OpenSpec: remover-provedores-inviaveis` no corpo.

## 6. Validação final

- [ ] 6.1 Rodar `openspec validate remover-provedores-inviaveis --strict` e confirmar que passa com as quatro deltas.
- [ ] 6.2 Rodar `npm run build:min`, `npm run lint` e `npm test` e confirmar `git status` limpo; conferir que o manifest tem 54 provedores, todos com `enabled: true`.

## Workflow follow-up

- Arquivar com `openspec archive remover-provedores-inviaveis --yes` e confirmar a remoção de `openspec/specs/donghuanosekai/spec.md` e a atualização de `rejected-providers-registry`, `provider-online-verification` e `provider-source-recovery`.
- Commitar o arquivamento como `docs(openspec): arquiva change remover-provedores-inviaveis`.
