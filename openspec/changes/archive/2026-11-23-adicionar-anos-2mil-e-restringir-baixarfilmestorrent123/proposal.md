# Proposal

## Why

O `baixarfilmestorrent123` é um acervo fechado do blog, com publicações de 2015 a 2017. A rodada online de 2026-11-23 sorteou títulos de 2021 a 2025 e registrou `0/5` em filme e em série. O provedor também anuncia `tv`, mas a única série do blog é *Big Bang: A Teoria* e o pack da 1ª temporada não está mais no cache itorrents. O 🔴 Instável mede a idade do acervo, não a qualidade do extrator.

A verificação online só tem os catálogos `movie` e `tv`, ambos dominados por títulos recentes. O perfil `anos-2mil`, com títulos de 2000 a 2015 que a fonte publica, permite avaliar o provedor no nicho que ele realmente cobre. Restringir o provedor a filme elimina a promessa de série que não tem acervo verificável.

## What Changes

1. **BREAKING** `baixarfilmestorrent123` passa a declarar somente `movie` em `supportedTypes`; pedido de série devolve lista vazia sem rede. O caminho de série do extrator (episódio avulso, pacote de temporada e `torrent-files`), os testes e os fixtures correspondentes saem.
2. Adiciona nove filmes de 2000 a 2015 ao catálogo `movie`, aplica a tag `anos-2mil` a um filme já existente (*Divertida Mente*) e a cinco séries já existentes no catálogo `tv`.
3. Cria o perfil `anos-2mil` em `test/online/profiles.json` e o associa a `baixarfilmestorrent123`, que passa a ser sorteado só com esses títulos.
4. Adiciona a coluna `anos-2mil` à tabela de `providers.md`, depois de `donghua`, com o indicativo de acervo dos títulos testados que têm a tag; o cabeçalho, as linhas dos demais provedores (`—`), o validador da tabela, os testes e a documentação acompanham.
5. Reexecuta a verificação online do provedor com `--record` e atualiza a linha em `providers.md` e a documentação.
6. Mantém a revisão pública do catálogo `movie` (`2026-11-12.1`) por ser extensão aditiva, como no precedente do Doramogo; a exceção fica registrada no `design.md`.

## Capabilities

### New Capabilities

- `baixarfilmestorrent123-provider`: contrato do provedor restrito a filme, da busca no feed do Blogger ao magnet.

### Modified Capabilities

- `provider-online-verification`: o indicativo de acervo passa a incluir a tag `anos-2mil` na tabela pública, ao lado de `anime`, `dorama`, `novela` e `donghua`.

## Impact

1. Código: `src/manifest.json`, `src/baixarfilmestorrent123/index.js` e `src/baixarfilmestorrent123/extractor.js`; saídas em `providers/`, `gdrive/providers/` e `prism/providers/`.
2. Testes: `test/baixarfilmestorrent123.test.js`, `test/providers-catalog.test.js` e `test/online/lib/providers-document.mjs`; dados em `test/online/catalogs/movie.json`, `test/online/catalogs/tv.json` e `test/online/profiles.json`.
3. Evidência e documentação: `providers.md` (cabeçalho e todas as linhas), `docs/tests.md`, `test/README.md` e `docs/provider-investigation.md`.
4. Nenhum bloco novo; o bloco `torrent-files` continua em uso pelos demais provedores.
