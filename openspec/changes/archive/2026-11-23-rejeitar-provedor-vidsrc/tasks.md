# Tasks

## 1. Registro no catálogo de rejeitados

- [x] 1.1 Adicionar a linha `| [VidSrc](#vidsrc) | \`vidsrc\` | Execução incompatível | ... | 2026-11-23 |` à tabela resumo de `rejected-providers.md` e a seção `## VidSrc` com os seis campos obrigatórios; verificar que a seção repete data e categoria da tabela.
- [x] 1.2 Preencher `Domínios investigados` com `vidsrc.sh` e `data.vidsrc.sh`, `Motivo` com a cifragem de `stream_urls` e a dependência de WebAssembly, `Evidência e referência` com a data, os passos da cadeia, o status do módulo `application/wasm` e a ausência de legendas no metadado, e `Critério de reavaliação` com URL de mídia em texto claro ou suporte a WebAssembly no runtime, legendas PT-BR verificáveis e nova proposta OpenSpec; verificar que não há `apiToken`, ticket, URL de módulo com parâmetro de janela, cookie, link `magnet:?` nem hash SHA-256.
- [x] 1.3 Executar `node --test test/rejected-providers.test.js` e confirmar que a entrada real passa nas validações de formato, categoria, campos obrigatórios, conflito com `manifest.json` e sanitização.

## 2. Validação da mudança

- [x] 2.1 Executar `openspec validate rejeitar-provedor-vidsrc --strict` e confirmar aprovação do delta da capability `rejected-providers-registry`.
- [x] 2.2 Executar `npm run lint` e `npm test`, confirmando que nenhuma alteração de provedor, build ou manifest foi introduzida.
- [x] 2.3 Conferir com `rg -n "vidsrc" src/manifest.json providers.md gdrive prism providers` que a fonte não entrou em manifest, catálogo ou pacotes gerados.
- [x] 2.4 Atualizar a seção `Validation` do `design.md` com os resultados reais dos comandos executados.

## Workflow follow-up

- Confirmar que `vidsrc` não aparece em `manifest.json` nem em `providers.md`.
- Arquivar a mudança com `openspec archive rejeitar-provedor-vidsrc --yes` após a aprovação dos testes.
