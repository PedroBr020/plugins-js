# Proposal

## Why

A fonte `vidsrc.sh` foi sugerida como novo provedor para conteúdo legendado, mas a investigação de 23/11/2026 mostrou que as URLs de mídia só existem cifradas e dependem de um módulo WebAssembly gerado a cada janela de cinco minutos. O runtime QuickJS do NuvioTV não executa WebAssembly, e `docs/arch.md` proíbe o uso mesmo no NuvioMobile. Sem o registro padronizado, a mesma fonte tende a ser reavaliada por outros contribuidores e agentes, repetindo o mesmo descarte.

## What Changes

1. Registrar `vidsrc.sh` em `rejected-providers.md` na categoria `Execução incompatível`, com data `2026-11-23`, domínios investigados, motivo, evidência e critério de reavaliação.
2. Adicionar a linha correspondente à tabela resumo e a seção `## VidSrc` com os seis campos obrigatórios.
3. Não criar provedor, não alterar `manifest.json`, `providers.md`, `src/`, `build.js` ou pacotes gerados.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `rejected-providers-registry`: acrescenta o registro do VidSrc como fonte rejeitada por execução incompatível, mantendo as regras de estrutura, categorias, sanitização e separação do manifest.

## Impact

1. Documentação: `rejected-providers.md` (tabela resumo e nova seção).
2. Specs: delta da capability `rejected-providers-registry`.
3. Testes: `test/rejected-providers.test.js` já valida formato, categoria, campos obrigatórios, conflito com `manifest.json` e sanitização; nenhuma alteração de código de teste é necessária.
4. Código de provedores, manifests e pacotes gerados: sem alteração.
