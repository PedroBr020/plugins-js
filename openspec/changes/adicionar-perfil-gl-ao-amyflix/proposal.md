# Proposal

## Why

O `amyflix` é um catálogo GL (girls love) legendado, mas a verificação online o trata como generalista. As rodadas de 2026-11-20 e 2026-11-23 sortearam títulos mainstream (Homem-Aranha, The Mandalorian, The Office) e registraram `0/5` em filme e em série, todas como `Sem resultado`. O site responde e publica filmes e séries GL; o que falta é uma amostra do nicho.

## What Changes

1. Adiciona sete filmes e cinco séries GL aos catálogos `movie` e `tv` com a tag `gl`, curados do acervo do AmyFlix e confirmados no TMDB.
2. Cria o perfil `gl` em `test/online/profiles.json` e o associa ao `amyflix`, que passa a ser sorteado só com esses títulos.
3. Adiciona a coluna `gl` à tabela de `providers.md`, depois de `anos-2mil`, com `—` nas demais linhas.
4. Reexecuta a verificação online do AmyFlix com `--record` e atualiza a linha e a documentação.
5. Mantém a revisão pública dos catálogos (`2026-11-12.1`) por ser extensão aditiva, como nas mudanças anteriores; a exceção fica registrada no `design.md`.
6. Nenhum código de provedor, manifest ou bloco muda.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `provider-online-verification`: o indicativo de acervo passa a incluir `gl` na tabela pública.

## Impact

1. Dados: `test/online/catalogs/movie.json`, `test/online/catalogs/tv.json` e `test/online/profiles.json`.
2. Tabela e validador: `test/online/lib/providers-document.mjs`, `providers.md`, `test/providers-catalog.test.js` e `test/online-record.test.js`.
3. Testes e documentação: `test/online-catalog.test.js`, `test/seudorama.test.js`, `docs/tests.md` e `test/README.md`.
4. Nenhum arquivo em `src/`; nenhum bloco novo.
