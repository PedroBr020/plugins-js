# Tasks

## 1. Classificação de idioma

- [x] 1.1 Ampliar `classifyTracks` em `src/therarbg/classify.js` para devolver `group: 'pt' | 'en' | 'other' | 'unknown'`, mantendo os quatro valores PT atuais e aceitando áudio `eng`/`en` sem português como `Gringo`; verificar com casos novos em `test/therarbg.test.js` para PT, EN, legenda PT com áudio EN, outro idioma, desconhecido e PT-PT.
- [x] 1.2 Ajustar `formatLanguages` e `embeddedSubtitlesMessage` para o grupo EN, sem inventar legenda externa, e conferir que `formatLanguages` leva `en`; verificar pelas asserções dos streams de teste.
- [x] 1.3 Atualizar os casos existentes que hoje esperam triagem de áudio inglês (em especial o caso de legenda completa); verificar com `node --test test/therarbg.test.js`.

## 2. Candidatos e confirmações

- [x] 2.1 Remover `hasPortugueseTerm` como porta de entrada e transformar o termo PT em prioridade do candidato; verificar com um caso que uma release sem termo PT entra na seleção e com o caso de falsos positivos atualizado.
- [x] 2.2 Agrupar candidatos por qualidade normalizada e escolher até seis hashes em rodízio, com PT primeiro, episódio avulso antes de pacote e mais seeders no desempate; verificar com um caso que cobre 4K, 1080p e 720p dentro do limite.
- [x] 2.3 Preservar `verifile=verified`, a deduplicação por hash e a parada em HTTP 429; verificar com os casos 3.1 e 3.2 existentes.

## 3. Seleção por qualidade

- [x] 3.1 Agrupar os streams classificados e resolvidos por qualidade final, manter no máximo um por grupo com PT vencendo EN, EN preenchendo qualidade sem PT e `other`/`unknown` descartados; verificar com casos de PT vencendo EN, 4K EN com 1080p PT, russo descartado e duas opções PT na mesma qualidade.
- [x] 3.2 Manter a montagem por `buildStream` e `format`, a marca interna de idioma e a ordenação por qualidade em `getStreams`; verificar com o caso 3.6 existente e com a lista final ordenada.
- [x] 3.3 Garantir que pacote resolvido entra na seleção pela qualidade do arquivo, não pela qualidade do nome do torrent; verificar com o caso 4.2 existente e com um caso novo de pacote e episódio avulso na mesma qualidade.

## 4. Manifest e documentação

- [x] 4.1 Atualizar a entrada `therarbg` em `src/manifest.json` para versão `1.2.0`, `contentLanguage` `["pt", "en"]`, `formats` `["magnet", "torrent"]` e descrição com português e inglês; verificar com `node --test test/manifest.test.js test/providers-catalog.test.js` e `node build.js therarbg`.
- [x] 4.2 Marcar a linha de `therarbg` em `providers.md` como `🟠 Não verificado`, limpar os resultados anteriores e preservar a data da última verificação; verificar com `node --test test/providers-catalog.test.js`.
- [x] 4.3 Atualizar `docs/provider-investigation.md` nas referências do TheRARBG (seção 3.1) e no uso do Verifile (seção 4.2) com a classificação PT/EN e a seleção por qualidade; verificar por leitura e confirmar que `docs/arch.md` e `src/_blocks/index.md` não mudaram.

## 5. Integração e rodada online

- [x] 5.1 Rodar `npm run lint`, `node --test test/therarbg.test.js`, `node --test test/manifest.test.js test/providers-catalog.test.js`, `npm test` e `node build.js therarbg`; verificar que não há falhas novas e que os três pacotes foram gerados.
- [x] 5.2 Rodar `npm run build:min` e `npm run test:online -- --provider therarbg --record`; verificar que o relatório registra a identidade do pacote, os dez casos e a linha nova de `providers.md`.
- [x] 5.3 Fazer uma verificação pontual do filme TMDB `299534` (caso PT conhecido) e de um título da rodada sem release PT; verificar que o primeiro sai com valor PT e o segundo com `Gringo`, registrando os IDs no `design.md`.
- [x] 5.4 Conferir o relatório em `test/artifacts/online/` e o `git status`; verificar que nenhuma URL assinada, magnet real, token ou chave entrou em arquivo versionado.

## Workflow follow-up

- Arquivar a change somente depois da revisão e da rodada online, ou declarar explicitamente o que ficou fora.
- Depois da rodada positiva, reavaliar o caso de referência `@healthCheck movie 299534` no JSDoc de `getStreams` conforme `AGENTS.md`.
