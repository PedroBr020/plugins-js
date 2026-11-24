# Tasks

## 1. Busca e validação de filme

- [x] 1.1 Somar os títulos romaji do TMDB às consultas de filme, sem passar de seis termos, e comprovar com `node --test test/animezey.test.js` que um filme encontrado apenas pelo romaji (`Mononoke Hime`) é aceito.
- [x] 1.2 Ignorar pares `NNNNxNNNN` na leitura do ano e na limpeza do título comparado, com caso de teste para `(1920x1040)` que não vira ano.
- [x] 1.3 Cortar o título de filme no primeiro ano compatível com o ano do TMDB (tolerância de um ano) e aceitar `Akira 1988 Penta Bluray1080p.mkv` como `Akira`, mantendo o descarte de ano divergente no teste existente.
- [x] 1.4 Cobrir o ano dentro do título (`Blade Runner 2049`, 2017) com dois anos no nome e comprovar que o ano compatível prevalece em `node --test test/animezey.test.js`.
- [x] 1.5 Adicionar ou ajustar as fixtures em `test/fixtures/animezey/` com respostas sanitizadas reais e conferir que nenhuma URL assinada, token ou hash SHA-256 entra nos arquivos.

## 2. Empacotamento e verificação offline

- [x] 2.1 Rodar `node build.js animezey` e confirmar que `providers/animezey.js`, `gdrive/providers/animezey.js` e `prism/providers/animezey.js` são regenerados sem erro.
- [x] 2.2 Rodar `npm run lint` e `npm test` e confirmar saída 0; a suíte do AnimeZeY cobre filme exato, romaji, resolução, ano no título e ano divergente.

## 3. Documentação e verificação online

- [x] 3.1 Atualizar a seção 3.28 de `docs/provider-investigation.md` com a consulta romaji em filme, a leitura de ano com resolução ignorada e o limite de `Mugen Train`, e conferir que o guia segue em lista numerada.
- [x] 3.2 Rodar `npm run build:min` e `npm run test:online -- --provider animezey` e confirmar `movie` com pelo menos quatro títulos resolvidos e `tv` sem regressão de falha (ausência continua).
- [x] 3.3 Registrar a rodada em `providers.md` no formato vigente e conferir com `node --test test/providers-catalog.test.js` que a linha e a data estão coerentes.

## Workflow follow-up

- Arquivar a mudança depois da revisão, com todos os casos acima concluídos ou com o que ficou fora declarado no design.
- Se `remover-tipo-e-status-do-catalogo-de-provedores` for concluída antes do registro, aplicar a rodada no formato de dez colunas.
