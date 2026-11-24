# Design

## Context

1. O `amyflix` declara `movie` e `tv`, e o acervo é GL legendado. A verificação online usa o perfil generalista e, em 2026-11-20 e 2026-11-23, registrou `0/5` em filme e em série, todas como `Sem resultado`.
2. A fonte está viva: `https://amyflix.net/` responde 200, a busca `?s=Aluga-se+um+Amor` devolve cartão e `/wp-json/wp/v2/movies` e `/tvshows` listam o acervo.
3. A sondagem de 2026-11-23 com o pacote atual resolveu sete filmes e cinco séries GL; os doze títulos abaixo foram publicados pela fonte e confirmados no TMDB.
4. Nenhum arquivo em `src/` muda: o problema é a amostra, não o extrator.

## Goals / Non-Goals

**Goals:**

1. Criar a tag e o perfil `gl` com pelo menos cinco filmes e cinco séries que a fonte publica e que resolvem.
2. Tornar o nicho visível na tabela de `providers.md` com a coluna `gl`.
3. Registrar uma rodada online do AmyFlix no nicho, com status e data reais.
4. Não alterar o código, o manifest ou os blocos do provedor.

**Non-Goals:**

1. Criar um terceiro catálogo ou mudar o schema de catálogos e perfis.
2. Reexecutar todos os provedores por causa da extensão aditiva dos catálogos.
3. Corrigir players, Rumble ou JWPlayer; a mudança não toca no extrator.
4. Garantir que todos os títulos continuem resolvendo; a rodada registra o resultado.

## Decisions

### D1. `gl` como tag e perfil

1. A tag `gl` marca títulos GL nos catálogos `movie` e `tv`; o perfil do AmyFlix usa `exclusiveTag: "gl"`.
2. A alternativa de um terceiro catálogo foi descartada pelo mesmo motivo das mudanças anteriores: `loadCatalogs` exige `movie` e `tv`, e a identidade, o validador e a regra de dois catálogos teriam de mudar.
3. A alternativa de manter o perfil sem coluna foi descartada: um status verde com amostra de nicho ficaria indistinguível de um provedor generalista.

### D2. Curadoria dos títulos

1. Os doze títulos abaixo foram publicados pela fonte, confirmados no TMDB em 2026-11-23 e resolveram na sondagem com o pacote atual.

| TMDB | Título | Ano | Título na fonte | Sondagem |
| --- | --- | --- | --- | --- |
| `37636` | High Art – Retratos Sublimes | 1998 | High Art: Retratos Sublimes | 2 streams |
| `568467` | Amonite | 2020 | Ammonite | 1 stream |
| `15647` | Beijando Jessica Stein | 2002 | Beijando Jessica Stein | 3 streams |
| `20770` | Nunca Fui Santa | 2000 | Nunca Fui Santa | 2 streams |
| `848987` | Uma Nota para o Amor | 2023 | Uma Nota para o Amor | 2 streams |
| `506281` | Um Fascinante Novo Mundo | 2021 | The World to Come | 3 streams |
| `741011` | Meu Primeiro Verão | 2020 | My First Summer | 1 stream |
| `320695` | A Terceira | 2026 | A Terceira | 3 streams |
| `307427` | Pelas Regras Dela | 2026 | Pelas Regras Dela | 4 streams |
| `307831` | Amor em Construção | 2026 | Amor em Construção | 3 streams |
| `261846` | Na Caça do Amor | 2024 | Na Caça do Amor | 4 streams |
| `292256` | Seja Meu Anjo | 2026 | Seja Meu Anjo | 3 streams |

2. Os sete primeiros são filmes; os cinco últimos são séries com temporada 1 e episódio 1 no catálogo.
3. Nenhum ID existe hoje em `movie.json` ou `tv.json`; não há duplicata a resolver.
4. A presença foi confirmada na fonte e a resolução é indicativa; a evidência oficial continua sendo a rodada com `--record`.

### D3. Coluna `gl` em `providers.md`

1. A lista `NICHES` de `test/online/lib/providers-document.mjs` passa a incluir `gl` depois de `anos-2mil`; o cabeçalho e o separador são derivados.
2. Todas as linhas existentes recebem `—` na coluna nova; a linha do AmyFlix recebe o indicativo dos casos com a tag na rodada.
3. O template `DOC` de `test/online-record.test.js` e o `TEMP_DOC` de `test/providers-catalog.test.js` acompanham, com o cenário de nicho GL.

### D4. Revisão dos catálogos e identidade

1. `movie.json` e `tv.json` mantêm `revision` `2026-11-12.1` e `curatedAt` `2026-11-12`, como nas extensões aditivas anteriores.
2. O hash interno dos catálogos muda outra vez; os demais provedores não são reexecutados, e a exceção fica registrada aqui e no `proposal.md`.
3. `profiles.json` sobe para `revision` `2026-11-23.2` e `curatedAt` `2026-11-23`, porque o documento é pequeno e o perfil efetivo dos demais provedores não muda.
4. Uma mudança futura deve subir a revisão dos catálogos e reexecutar todos os provedores quando houver orçamento para isso.

### D5. Rodada online e registro

1. `npm run test:online -- --provider amyflix --record` registra a linha, inclusive se o resultado for negativo.
2. O resultado esperado é `5/5` em filme e `5/5` em série, porque os doze títulos resolveram na sondagem; o resultado real é o que for gravado.
3. Se a rodada ficar inconclusiva por rede ou tempo, repetir uma vez; persistindo, registrar como `Não verificado`, sem inventar aprovação.

### D6. Documentação e escopo

1. `docs/tests.md` e `test/README.md` listam o perfil `gl` e a coluna `gl`.
2. `providers.md` é atualizado pela rodada com `--record`; as demais linhas só recebem `—` na coluna nova.
3. `src/amyflix/` não muda; o `@healthCheck movie 1075813` e a descrição GL do manifest continuam válidos.
4. Nenhum bloco muda; `docs/arch.md` e `src/_blocks/index.md` não são tocados.

## Risks / Trade-offs

1. **Títulos de nicho podem deixar de resolver** → a rodada registra o resultado real; nenhum stream é corrigido à mão.
2. **Coluna nova em todas as linhas** → edição mecânica de cerca de 60 linhas e cabeçalho sincronizado com `NICHES`; a verificação é `node --test test/providers-catalog.test.js`.
3. **Hash dos catálogos muda outra vez** → extensão aditiva, revisão pública mantida e exceção registrada; a evidência dos demais provedores fica na identidade anterior até uma rodada completa futura.
4. **Player da fonte pode mudar** → os doze títulos foram verificados em 2026-11-23; a rodada online é a evidência e não há promessa de reprodução.
5. **Títulos de 2026 no catálogo** → as séries são publicadas pela fonte e têm ID no TMDB; a data de estreia não impede a verificação do contrato.

## Migration Plan

1. Adicionar os sete filmes e as cinco séries aos catálogos com a tag `gl`; rodar as suítes de catálogo.
2. Atualizar `profiles.json` com o perfil `amyflix` e a nova revisão; rodar as suítes de perfil e amostragem.
3. Adicionar `gl` a `NICHES`, atualizar `providers.md` e os fixtures de tabela; rodar as suítes da tabela e do registro.
4. Atualizar `docs/tests.md` e `test/README.md`.
5. Rodar `npm run lint` e `npm test`.
6. Rodar a verificação online do AmyFlix com `--record`, conferir a linha e registrar a validação aqui.
7. Rollback: remover os doze títulos e o perfil, restaurar o cabeçalho e as linhas de `providers.md` e reverter a documentação. Nenhum código de provedor muda.

## Validation

1. Em 2026-11-24, `npm run test:online -- --provider amyflix --record` executou o pacote `1.0.1` com o perfil `gl`, semente `880fc67f8d1e653c2e705ab18f07d594` e sete filmes e cinco séries elegíveis.
2. A amostra resolveu por completo: `5/5` em filme e `5/5` em série; a coluna `gl` registrou `✅ 10/10`.
3. Resultado em `providers.md`: `movie ✅ 5/5`, `tv ✅ 5/5`, `gl ✅ 10/10`, status `🟢 Estável`, data `2026-11-24`. A identidade confirma o perfil `gl` e os catálogos `2026-11-12.1`.
4. `npm run lint` e `npm test` (2143 testes) passaram; o relatório não contém URL de mídia, magnet, hash de 40 caracteres ou credencial.

## Open Questions

Nenhuma.
