# Testes — comandos

Comandos e operação da infraestrutura de testes. Os testes de desenvolvimento rodam em Node, sem o app Nuvio instalado e sem internet; a verificação online é um comando separado, com rede real. Os tipos de teste, regras e limites estão em [docs/tests.md](../docs/tests.md).

## Estrutura

1. `test/*.test.js`: suítes de provedores, manifest, catálogos, build e servidor.
2. `test/blocks/<bloco>/index.test.mjs`: uma suíte por bloco de `src/_blocks/`.
3. `test/fixtures/<fonte>/`: respostas gravadas das fontes (HTML, JSON, playlists).
4. `test/support/`: utilitários dos testes (`temp-dir.js`, `basic-html.js`).
5. `test/server.js`: servidor HTTP local de manifests e pacotes.
6. `test/artifacts/`: saídas geradas (temporários Node em `test/artifacts/node/`), ignorada pelo Git.
7. `test/online/catalogs/`: catálogos de referência `movie.json` e `tv.json` da verificação online.
8. `test/online/profiles.json`: nichos exclusivos por provedor usados no filtro da amostra.
9. Em `test/online/`, a verificação amostral fica em `run.mjs`, a checagem sequencial em `health.mjs` e os utilitários em `lib/`.
10. `test/artifacts/online/<run-id>/result.json`: relatório transitório sanitizado de cada rodada.

## Catálogos e perfis

1. Os catálogos `test/online/catalogs/movie.json` e `tv.json` têm no mínimo 20 títulos distintos cada e não têm limite máximo: todos os candidatos podem ser sorteados. Não há divisão por nicho em arquivos separados.
2. Cada título identifica `tmdbId`, `title`, `year` e `tags`. Filmes não têm coordenadas de episódio; séries acrescentam `season` e `episode` positivos de um episódio já lançado. O mesmo `tmdbId` pode existir nos dois catálogos, mas não se repete dentro do mesmo tipo.
3. A referência de popularidade (`popularitySource`), a data de curadoria (`curatedAt`), a revisão (`revision`) e a referência de conferência dos IDs (`verificationSource`) ficam versionadas no próprio catálogo. O ranking é um recorte datado, não uma promessa de atualização automática.
4. As tags são curadas em kebab-case (`anime`, `dorama` e outras que forem necessárias). Elas não criam tipos de mídia: o escopo continua sendo `supportedTypes` do manifest.
5. `test/online/profiles.json` mapeia um provedor ao seu nicho exclusivo. Sem entrada, o provedor é generalista e usa todos os candidatos do tipo. Hoje `animefire`, `dattebayo` e os demais provedores de anime usam `exclusiveTag: "anime"`; Doramogo, Doramas Online e SeuDorama usam `exclusiveTag: "dorama"`; o NoveFlix usa `exclusiveTag: "novela"`; o Baixar Filmes Via-Torrent usa `exclusiveTag: "anos-2mil"`, com filmes de 2000 a 2015; o AmyFlix usa `exclusiveTag: "gl"`, com filmes e séries GL. Os provedores sem entrada seguem generalistas.
6. Um perfil exclusivo precisa manter ao menos cinco candidatos elegíveis por tipo suportado. Exemplo de formato, validado pelo teste:

```json
{ "providers": { "animefire": { "exclusiveTag": "anime" }, "doramogo": { "exclusiveTag": "dorama" }, "noveflix": { "exclusiveTag": "novela" } } }
```

7. ID de provedor fora do manifest, tag desconhecida e amostra insuficiente falham na preparação. O teste `test/online-catalog.test.js` cobre esses casos e não acessa a internet.

## Resumo em providers.md

1. A tabela de `providers.md` resume os resultados por catálogo e a data da última verificação. A classificação da rodada (`Estável`, `Parcial`, `Instável` ou `Não verificado`) aparece no terminal e no relatório local, não na tabela. Não há status de provedor desativado: o provedor inviável sai do manifest e entra em `rejected-providers.md`. A coluna de data mostra apenas `AAAA-MM-DD`.
2. As colunas `movie` e `tv` resumem os títulos resolvidos por tipo. As colunas de nicho (`anime`, `dorama`, `novela`, `donghua`, `anos-2mil` e `gl`) resumem os casos que têm a tag correspondente nos dois tipos. Os significados de ✅, ❌ e `—` estão nas [regras de registro](../docs/tests.md#8-resumo-e-registro).
3. `--record` substitui o resumo anterior na linha do provedor, inclusive após uma tentativa inconclusiva. O relatório local guarda os detalhes da execução. Sem a opção, nenhum arquivo versionado é alterado.
4. Ao alterar o pacote, o perfil ou os catálogos, rode novamente a verificação ou limpe os resultados anteriores, com `❌` nos tipos fora do escopo, preservando a data da última verificação. O teste `test/providers-catalog.test.js` confere a tabela contra o manifest.

## Comandos

1. Instalar dependências: `npm install` (Node.js `^22.22.2 || >=24.15.0`).
2. Lint: `npm run lint`.
3. Todos os testes: `npm test`.
4. Uma suíte: `node --test test/<id>.test.js`, `node --test test/blocks/<bloco>/index.test.mjs` ou `node --test test/online-reference.test.js`.
5. Build de um provedor: `node build.js <id>`; de todos: `npm run build`.
6. Verificação online: `npm run build:min` e depois `npm run test:online -- --provider <id>`.
7. Para a checagem de saúde, rode `npm run build:min` e depois `npm run test:health`.

## Verificação online

1. O comando `npm run test:online -- --provider <id>` usa o pacote local referenciado por `prism/all/all/all`. Rode `npm run build:min` antes. Com `--manifest prism/HTTP/720p/pt-br`, por exemplo, o mesmo pacote recebe outro ID em `SCRAPER_ID` e aplica os filtros escolhidos.
2. A amostra tem cinco títulos por tipo declarado em `supportedTypes`, sorteados com semente. `--seed <valor>` repete a seleção; sem ela, o runner registra uma semente nova. `--timeout <ms>` troca o limite externo por caso (padrão 120000 ms).
3. Provedores que consultam o TMDB exigem `TMDB_API_KEY` no ambiente local, nunca em arquivo versionado. Exemplos: `$env:TMDB_API_KEY="sua-chave"; npm run test:online -- --provider dooplay` no PowerShell ou `TMDB_API_KEY=sua-chave npm run test:online -- --provider dooplay` em shell POSIX. Provedores que não consultam o TMDB rodam sem a chave.
4. `--record` registra a rodada de `prism/all/all/all` em `providers.md`, inclusive resultados negativos e inconclusivos. Outras combinações ficam no relatório transitório. Sem a opção, o comando grava apenas o relatório transitório e o resumo no terminal.
5. Relatórios registram a combinação e o ID da entrada em `test/artifacts/online/<run-id>/result.json`, sem streams completos, URLs, respostas brutas, cabeçalhos ou credenciais. A pasta é ignorada pelo Git.
6. Códigos de saída: `0` funcionamento comprovado em todos os tipos, `1` falta de resolução em algum tipo, `2` avaliação inconclusiva e `3` argumento, preparação ou registro inválido.
7. A verificação usa `fetch` real e o `cheerio-without-node-native` real. Fixtures, `basic-html` e módulos falsos não entram nesse caminho.
8. O Node não reproduz o QuickJS e o harness não reproduz vídeo nem P2P. A rodada comprova a resolução do pacote no Node, com os campos do contrato, não a reprodução no app.

## Checagem de saúde

1. Rode `npm run build:min` e depois `npm run test:health`. A rodada usa `prism/all/all/all` com rede real. Disponibilize `TMDB_API_KEY` no ambiente local quando o caso consultar o TMDB.
2. Cada provedor ativo tem uma tentativa, em ordem de ID. A referência vem de uma única tag `@healthCheck movie <tmdbId>` ou `@healthCheck tv <tmdbId> <temporada> <episódio>` no JSDoc de `getStreams` em `src/<id>/index.js`, após confirmação online no pacote Prism.
3. O comando mostra a posição `[atual/total]` e o ID em cada linha do provedor. Uma linha `---` separa as checagens e ⏳ indica o início de cada uma. O resultado vem com emoji e duração em segundos, com uma casa decimal. ✅ `Passou` indica stream válido. ❌ `Falhou` inclui o limite externo de 120 segundos. ⚪ `Sem referência` indica tag ausente. ⚠️ `Erro operacional` identifica problemas como tag inválida, pacote ausente ou chave necessária ausente. Falhas e erros trazem um motivo sanitizado.
4. A rodada segue após qualquer resultado por provedor. O código de saída é `0` se todos passarem ou se não houver ativos. Falha, ausência de referência ou erro operacional resultam em `1`.
5. O resultado da checagem fica no terminal. Para atualizar `providers.md`, use a verificação amostral da variante de referência com `--record`.
6. `node --test test/online-reference.test.js test/online-health.test.js` verifica a leitura, a execução e a saída com casos controlados, offline.
7. O resumo mostra o tempo médio por provedor e os três menores e maiores tempos disponíveis, em segundos. A média e as listas incluem falhas e erros operacionais e pulam provedores sem referência. A lista de erros exibe apenas os nomes dos provedores que falharam ou tiveram erro operacional.

## Servidor local

1. `npm start` serve por HTTP local, na porta 3000 (`PORT=xxxx` para trocar), somente:
   1. `/manifest.json` e `/providers/<id>.js`;
   2. `/<formato>/manifest.json` e `/<formato>/providers/<id>.js` para cada formato (`gdrive`, `prism`);
   3. `/<formato>/<tipo>/<qualidade>/<idioma>/manifest.json`, com `filename` apontando para o pacote no servidor local.
2. Outras rotas respondem 404. O endereço na rede local aparece no terminal.
3. O servidor entrega os arquivos gerados; rode o build antes. A suíte `test/server.test.js` cobre as rotas permitidas e as respostas 404.
