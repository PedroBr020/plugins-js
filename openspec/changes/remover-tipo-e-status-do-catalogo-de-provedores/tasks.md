# Tasks

## 1. Catálogo público e registro

- [ ] 1.1 Migrar `providers.md` para dez colunas, ajustando cabeçalho, separador e linhas. Comparar com uma cópia anterior à migração e conferir a mesma ordem de IDs, os mesmos resultados e as mesmas datas.
- [ ] 1.2 Ajustar leitura, validação e renderização em `test/online/lib/providers-document.mjs`. Atualizar `test/providers-catalog.test.js` para conferir o cabeçalho novo, rejeitar colunas extras e manter cobertura do manifest, amostras, nichos, datas e sanitização. Validar com `node --test test/providers-catalog.test.js`.
- [ ] 1.3 Atualizar as tabelas de teste e as expectativas de `test/online-record.test.js`. Conferir registro positivo, substituição por resultado negativo ou inconclusivo, tipo fora do escopo, alteração de uma única linha, idempotência e rejeição de variantes filtradas. Rodar `node --test test/online-record.test.js test/online-cli.test.js test/online-classify.test.js test/online-report.test.js` para validar também a classificação e os códigos de saída.
- [ ] 1.4 Atualizar `README.md`, `AGENTS.md`, `docs/arch.md`, `docs/tests.md`, `docs/provider-investigation.md` e `test/README.md`. Conferir que a documentação descreve os resultados e a data na tabela, a classificação no terminal e no JSON, a invalidação de evidência anterior e o papel do caso de referência.

## 2. Verificação integrada

- [ ] 2.1 Rodar `npm run lint` e `npm test`. Conferir que o diff de implementação está limitado à tabela, aos testes, ao utilitário e à documentação previstos no design.
- [ ] 2.2 Rodar `openspec validate remover-tipo-e-status-do-catalogo-de-provedores --strict` e registrar no design os resultados da migração e dos testes offline. A validação do formato usa rodadas controladas em diretório temporário.
