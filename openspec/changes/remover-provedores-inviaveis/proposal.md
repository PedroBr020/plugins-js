# Proposal

## Why

O repositório mantém provedores inviáveis no manifest com `enabled: false` e na tabela de `providers.md` com `⚫ Desativado`. Esses provedores continuam no build, nos testes e na documentação, sem que possam ser publicados. A partir desta mudança, um provedor que se torna inviável é removido do repositório e registrado em `rejected-providers.md`, com a referência ao último commit que ainda tem o código, para que um agente possa recuperá-lo no histórico do Git.

## What Changes

- **BREAKING**: o status `Desativado` deixa de existir. `enabled: false` passa a ser proibido no `src/manifest.json`. O campo `enabled` continua obrigatório pelo app e deve ser sempre `true`.
- Nova regra: o provedor que se torna inviável (passa a exigir conta, chave ou senha, fica atrás de desafio anti-bot sem alternativa aberta, deixa de entregar mídia, usa execução incompatível ou sai do escopo) é removido do repositório na mesma mudança que constata a inviabilidade.
- A seção do provedor removido em `rejected-providers.md` registra, no campo `Evidência e referência`, a frase `Removido após o commit` seguida do hash curto do último commit que ainda contém o provedor.
- A verificação online deixa de classificar e registrar `Desativado`. A validação de `providers.md` e os testes do registro de rejeitados passam a cobrir a nova regra.
- **BREAKING**: remoção dos provedores `redeflix` (Turnstile nas rotas de player) e `donghuanosekai` (origem em HTTP 522), hoje com `enabled: false`, e seu registro em `rejected-providers.md`. O bloco `redeflix-player` permanece, pois o NixPlay o usa.
- A entrada existente do Raflix passa a usar a mesma referência de commit.
- Os métodos de `docs/provider-investigation.md` não são removidos quando o provedor sai para os rejeitados: ficam como **Sem uso**, com a referência ao commit. A seção 3.44 (Donghua No Sekai) é a primeira nessa situação.
- A investigação de fonte nova, sem change anterior, que termina em rejeição dispensa change OpenSpec: basta editar `rejected-providers.md` diretamente. A remoção de provedor publicado e a rejeição dentro de uma change aberta continuam passando por change.
- `AGENTS.md`, `docs/tests.md`, `test/README.md` e `docs/provider-investigation.md` passam a refletir a regra.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `rejected-providers-registry`: a separação do manifest deixa de prever provedores desativados; nova exigência de remoção de provedor inviável com a referência `Removido após o commit`; registro direto, sem change, de fonte nova rejeitada; novas entradas `redeflix` e `donghuanosekai`; a entrada `raflix` ganha a referência de commit.
- `provider-online-verification`: o status público perde `Desativado` e o indicador `⚫`; o manifest só admite provedores com `enabled: true`.
- `provider-source-recovery`: a decisão para provedor sem fonte utilizável passa a ser somente `recuperado` ou `rejeitado`, sem desativação. A capability é criada pelo arquivamento da change `investigate-unreferenced-providers`, que precede esta.
- `donghuanosekai`: aposentadoria da capability, com a retirada dos seus nove requisitos.

## Impact

1. Código: remoção de `src/redeflix/`, `src/donghuanosekai/`, das saídas `providers/`, `gdrive/providers/` e `prism/providers/` dos dois, de `test/redeflix.test.js`, `test/donghuanosekai.test.js` e das fixtures correspondentes. Ajuste de `test/online/lib/classify.mjs`, `test/online/lib/providers-document.mjs`, `test/online/run.mjs` e `test/online/lib/report.mjs`.
2. Configuração: remoção das duas entradas em `src/manifest.json`, regeneração dos manifests de formato e remoção do perfil `donghuanosekai` em `test/online/profiles.json`.
3. Testes: `test/manifest.test.js`, `test/rejected-providers.test.js`, `test/providers-catalog.test.js`, `test/online-classify.test.js`, `test/online-record.test.js` e `test/online-catalog.test.js`.
4. Documentação: `AGENTS.md`, `docs/tests.md`, `test/README.md`, `docs/provider-investigation.md`, `providers.md` e `rejected-providers.md`.
5. Specs: deltas em `rejected-providers-registry`, `provider-online-verification` e `provider-source-recovery`; aposentadoria de `openspec/specs/donghuanosekai/spec.md`.
6. Fora do escopo: o monitor de saúde (`lib/health/`), que já ignora `enabled: false` de forma defensiva e pertence à change aberta `add-providers-health-monitor`.
7. Sem dependência nova e sem mudança nos demais provedores.
