# Design

## Context

1. Investigação de 23/11/2026: o blog tem 707 posts, o último em 2017-12-10. Nos 150 posts mais recentes, 85 são de 2015, 24 de 2016 e 5 de 2017; 75 posts têm IMDb e 74 IDs foram confirmados no TMDB.
2. O caminho de filme funciona: a sondagem de 23/11/2026 resolveu os dez títulos curados e o caso `@healthCheck movie 188927` devolve dois magnets.
3. O caminho de série não tem acervo verificável: o blog só publica *Big Bang: A Teoria* T1 e T2. A T2 resolve; a T1 falha porque o pack não está no cache itorrents (301 para `limetorrents.fun`, 403). O bloco `torrent-files` continua válido para outros hashes.
4. A rodada de 2026-11-23 sorteou dez títulos de 2021 a 2025 e registrou `0/5` em filme e em série, sem erro nem timeout.
5. Catálogos atuais: `movie` com 53 títulos e `tv` com 48, ambos na revisão `2026-11-12.1`; *Divertida Mente* já está em `movie` e há cinco séries de 2000 a 2015 em `tv`.

## Goals / Non-Goals

**Goals:**

1. Deixar o provedor filme-only coerente em manifest, fronteira, extrator, testes e documentação.
2. Criar a tag e o perfil `anos-2mil` com pelo menos cinco filmes de 2000 a 2015 que a fonte publica.
3. Registrar uma rodada online que avalie o provedor no nicho antigo, com status e data reais.
4. Não alterar o comportamento dos demais provedores nem criar bloco novo.

**Non-Goals:**

1. Criar um terceiro catálogo ou mudar o schema de catálogos e perfis.
2. Reexecutar todos os provedores por causa da extensão aditiva dos catálogos.
3. Corrigir o cache itorrents ou a indisponibilidade do pack da 1ª temporada.
4. Garantir que todos os títulos da amostra resolvam; a rodada registra o resultado como vier.

## Decisions

### D1. Restringir o provedor a filme

1. `src/manifest.json` passa a `supportedTypes: ["movie"]`, versão `1.4.0` e descrição de filmes.
2. `getStreams` devolve `[]` para qualquer `mediaType` diferente de `movie` antes do `try`, sem rede e sem log, como em TopFilmes. A validação de temporada e episódio sai.
3. O extrator perde `checkSingleEpisode`, `fetchTorrentFiles`, `findEpisodeFile` e `buildTorrentFileUrl`; a identidade do post passa a recusar qualquer post de temporada ou série.
4. A alternativa de manter o caminho de série sem uso foi descartada: ficaria código morto, testes sem consumidor e uma promessa de `tv` que a fonte não sustenta.

### D2. `anos-2mil` como tag e perfil

1. A tag `anos-2mil` marca títulos de 2000 a 2015 nos catálogos `movie` e `tv`; o perfil do provedor usa `exclusiveTag: "anos-2mil"`.
2. A alternativa de um terceiro catálogo foi descartada: `loadCatalogs` exige exatamente `movie` e `tv`, e a identidade, o validador de `providers.md` e a regra de dois catálogos teriam de mudar. O Doramogo já descartou um catálogo separado por nicho pelo mesmo motivo.
3. A alternativa de um filtro por intervalo de anos no perfil foi descartada: exigiria campo novo, schema novo e mudança em `provider-online-verification`. A tag reusa o mecanismo e a validação existentes.
4. O perfil é exclusivo: o provedor passa a ser sorteado só com os títulos de `anos-2mil`. É o mesmo tratamento dado aos provedores de anime, dorama e novela.

### D3. Curadoria dos títulos

1. Os dez filmes abaixo estão publicados no blog, têm IMDb no post e ID confirmado pela API do TMDB em 23/11/2026. Nove entram no catálogo `movie`; *Divertida Mente* já existe e recebe a tag.

| TMDB | Título | Ano | IMDb | Sondagem |
| --- | --- | --- | --- | --- |
| `312221` | Creed: Nascido para Lutar | 2015 | `tt3076658` | 2 streams |
| `306819` | A Garota Dinamarquesa | 2015 | `tt0810819` | 1 stream |
| `68726` | Círculo de Fogo | 2013 | `tt1663662` | 1 stream |
| `286217` | Perdido em Marte | 2015 | `tt3659388` | 1 stream |
| `150540` | Divertida Mente | 2015 | `tt2096673` | 1 stream |
| `283445` | A Entidade 2 | 2015 | `tt2752772` | 1 stream |
| `290751` | Olhos da Justiça | 2015 | `tt1741273` | 2 streams |
| `361263` | Jesse Stone: Perdido no Paraíso | 2015 | `tt4505830` | 1 stream |
| `319924` | Russell, O Cãopeão | 2015 | `tt4257950` | 1 stream |
| `339853` | A Hora e a Vez de Augusto Matraga | 2011 | `tt3455238` | 1 stream |

2. Em `tv`, a tag entra em cinco séries já existentes de 2000 a 2015: *Breaking Bad* (`1396`, 2008), *The Office* (`2316`, 2005), *A Guerra dos Tronos* (`1399`, 2011), *Better Call Saul* (`60059`, 2015) e *Peaky Blinders* (`60574`, 2013). Nenhum título novo de série entra, porque o provedor não é mais verificado em `tv`.
3. A presença no blog foi confirmada pelo feed e pelo IMDb do post; a sondagem de resolução é indicativa. A evidência de funcionamento continua sendo a rodada online com `--record`.
4. Não há título repetido: os nove IDs novos não existem em `movie.json`.

### D4. Perfil e amostra

1. `test/online/profiles.json` passa a `revision` `2026-11-23.1`, `curatedAt` `2026-11-23` e ganha `baixarfilmestorrent123` com `exclusiveTag` `anos-2mil`.
2. O perfil exige cinco filmes elegíveis; há dez. A amostra continua sendo de cinco títulos por tipo, com semente registrada.
3. A identidade do relatório passa a mostrar o perfil `anos-2mil`, o que distingue a evidência do provedor das rodadas generalistas.
4. A tabela `providers.md` ganha a coluna `anos-2mil` depois de `donghua`. A lista `NICHES` de `test/online/lib/providers-document.mjs` passa a incluir a tag; o cabeçalho e o separador são derivados dela, e cada linha existente recebe `—` na nova célula. A linha do provedor recebe o indicativo dos casos com a tag na rodada com `--record`.
5. A coluna é necessária para que o status do provedor não pareça generalista: sem ela, um verde com amostra antiga ficaria indistinguível de um provedor atual. O indicativo continua separado do funcionamento, como as demais tags.
6. A alternativa de manter só o perfil, sem coluna, foi descartada por esconder o nicho na tabela. A de um terceiro catálogo continua descartada pelo custo de schema.

### D5. Revisão dos catálogos e identidade

1. `movie.json` e `tv.json` mantêm `revision` `2026-11-12.1` e `curatedAt` `2026-11-12`, como no precedente do Doramogo. A extensão é aditiva: títulos existentes não mudam de posição, exceto *Divertida Mente*, que só ganha a tag.
2. O hash interno dos catálogos muda, então a identidade das rodadas anteriores não é mais reproduzível. Os demais provedores não são reexecutados nesta mudança, e a exceção fica registrada aqui e no `proposal.md`.
3. `profiles.json` sobe a revisão porque o documento é pequeno e a mudança não afeta o perfil efetivo dos demais provedores.
4. Uma mudança futura pode subir a revisão dos catálogos e reexecutar todos os provedores quando houver orçamento para isso.

### D6. Rodada online e registro

1. `npm run build:min` e `npm run test:online -- --provider baixarfilmestorrent123 --record` registram a linha em `providers.md`, inclusive se o resultado for negativo.
2. Se a rodada ficar inconclusiva por rede ou tempo, repetir uma vez; persistindo, registrar como `Não verificado`, sem inventar aprovação.
3. O resultado esperado é `5/5` em filme, porque os dez títulos curados resolveram na sondagem; o resultado real é o que for gravado.

### D7. Documentação

1. `docs/tests.md` e `test/README.md` passam a listar o perfil `anos-2mil`, a curadoria de títulos antigos e a coluna `anos-2mil` na lista de colunas da tabela.
2. `docs/provider-investigation.md` (seção 3.3) perde a frase sobre exigência de temporada, porque o exemplo passa a ser filme-only, e registra que o feed do exemplo parou de publicar em 2017.
3. `providers.md` tem a célula `tv` sincronizada com o manifest na mesma tarefa da restrição a filme, sem tocar no resultado de filme nem na data; o cabeçalho e as demais linhas recebem a coluna `anos-2mil`, e o resultado e a data da linha do provedor são substituídos somente pela rodada com `--record`.
4. Nenhum bloco muda; `src/_blocks/index.md` não é tocado.

## Risks / Trade-offs

1. **Coluna nova em todas as linhas** → a edição é mecânica em cerca de 60 linhas e o cabeçalho precisa bater com `NICHES`; a verificação é `node --test test/providers-catalog.test.js`, e a rodada com `--record` preenche a linha do provedor.
2. **Hash dos catálogos muda para todos** → extensão aditiva, revisão pública mantida e exceção registrada; os demais provedores mantêm a evidência anterior até uma rodada completa futura.
3. **Título curado deixa de resolver** → a rodada registra o resultado real; nenhum stream é corrigido à mão.
4. **Quebra de `tv` para quem chamar o provedor diretamente** → o manifest deixa de anunciar `tv`, a fronteira devolve `[]` e a mudança é marcada como breaking.
5. **Tag em séries sem uso imediato** → são cinco edições de dados que mantêm a tag válida nos dois catálogos; nenhum novo título de série entra.

## Migration Plan

1. Alterar manifest, fronteira e extrator; remover os testes e helpers de série; acrescentar o teste de `tv` sem rede.
2. Atualizar `movie.json`, `tv.json` e `profiles.json`; rodar as suítes de catálogo e perfil.
3. Adicionar `anos-2mil` a `NICHES`, atualizar o cabeçalho e as linhas de `providers.md` com `—`, e ajustar `TEMP_DOC` em `test/providers-catalog.test.js`; rodar a suíte da tabela.
4. Rodar `node build.js baixarfilmestorrent123`, `npm run lint` e `npm test`.
5. Rodar `npm run build:min` e a verificação online com `--record`; conferir a linha e o relatório.
6. Atualizar `docs/tests.md`, `test/README.md` e `docs/provider-investigation.md`.
7. Rollback: restaurar os arquivos de código e de dados e o cabeçalho da tabela; a linha de `providers.md` volta ao estado anterior. Não há migração de dados de usuário.

## Validation

1. Em 2026-11-23, `npm run test:online -- --provider baixarfilmestorrent123 --record` executou o pacote `1.4.0` com o perfil `anos-2mil`, semente `951ae9c2c0792239b2404e26ed7232ae` e dez candidatos elegíveis em `movie`.
2. A amostra de cinco filmes resolveu por completo: *A Hora e a Vez de Augusto Matraga* (`339853`), *Perdido em Marte* (`286217`), *Jesse Stone: Perdido no Paraíso* (`361263`), *Divertida Mente* (`150540`) e *Círculo de Fogo* (`68726`).
3. Resultado registrado em `providers.md`: `movie ✅ 5/5`, `tv ❌`, `anos-2mil ✅ 5/5`, status `🟢 Estável`, data `2026-11-23`. A identidade do relatório confirma perfil `anos-2mil`, `supportedTypes` `movie` e catálogos `2026-11-12.1`.
4. `npm run lint`, `npm test` (2143 testes) e as suítes de tabela, manifest e catálogo passaram. O relatório em `test/artifacts/online/` não contém URL de mídia, magnet, hash de 40 caracteres ou credencial.

## Open Questions

Nenhuma.
