# Proposal

## Why

O Vizer (`https://vizer.courses/`) é um catálogo público em PT-BR de filmes, séries e animes que aceita o ID do TMDB diretamente no player próprio, sem busca textual, conta ou chave. A investigação de 23/11/2026 confirmou que o player entrega MP4 dublado e legendado por um fluxo público de token e sessão anônima, e nenhum provedor do repositório usa essa fonte.

## What Changes

1. Novo provedor `vizer` no `src/manifest.json`, nome `Vizer`, versão `1.0.0`, `supportedTypes` `["movie", "tv"]`, `formats` `["mp4"]`, `contentLanguage` `["pt"]` e logo `https` do domínio.
2. Consulta direta `GET https://vizer.courses/player/index.php?id=<tmdbId>&audio=<dub|leg>`, com `s` e `e` em série, sem busca textual e sem `TMDB_API_KEY`.
3. Leitura do `sourcesToken` publicado no HTML do player, consulta `GET /player/sources.php?token=<token>` com `Referer` do site e o `PHPSESSID` capturado da própria página, e resolução do `file` `/player/vod-redirect.php?token=<token>` até o MP4 final com `Range: bytes=0-0`.
4. As opções de áudio `dub` e `leg` são resolvidas em isolamento. `sources.php` com HTTP 404 é ausência daquela opção; falha de sessão, token ou contrato é descartada com `console.warn`. Se nenhuma opção produzir stream e alguma falhar, o erro agregado sobe.
5. Aceitar somente fontes com `type` `video/mp4` e URL HTTP(S); tipo desconhecido é triagem. A qualidade não é publicada pelo player, então o stream sai como `Desconhecida`, sem sonda de mídia.
6. Idioma classificado pelo rótulo `VOD DUB` ou `VOD LEG` como `Dublado` e `Legendado`; rótulo ausente, divergente ou desconhecido é erro de contrato. Legendas externas entram somente quando o campo `subtitle` vier preenchido.
7. Todo stream montado com `buildStream` e `format` (`FORMATTER.AUTO`, `addon` `Vizer`), `type` `mp4`, `provider` `Vizer`, sem `name`/`title` próprios e ordenado por qualidade.
8. A URL do MP4 final é assinada e efêmera: resolver a cada execução, sem cache, fixture, log ou documentação.
9. Testes Node offline com fixtures sanitizadas cobrindo filme dublado, filme legendado, série, ausência (HTTP 404), falha de sessão/token, falha isolada de uma opção, tipo não suportado, MP4 final sem cabeçalhos e entradas inválidas.
10. Build dos três formatos, linha em `providers.md` com status inicial `🟠 Não verificado` e rodada online do pacote final.
11. Registro em `docs/provider-investigation.md` do método de player próprio com token de fontes e sessão anônima, com referência ao novo provedor e aos testes.

## Capabilities

### New Capabilities

- `vizer-provider`: consulta do player próprio do Vizer pelo ID do TMDB, captura do token de fontes com sessão anônima, resolução das opções de áudio dublado/legendado até o MP4 e montagem dos streams com o idioma e os metadados disponíveis.

### Modified Capabilities

Nenhuma.

## Impact

1. Código: `src/vizer/` (entrada e extrator), reutilizando os blocos `http`, `stream-build`, `custom-formatter`, `language-discovery` e `quality-discovery`; nenhum bloco novo.
2. Manifest e saída: `src/manifest.json`, `providers/vizer.js`, `gdrive/providers/vizer.js`, `prism/providers/vizer.js` e os manifests de formato gerados pelo build.
3. Testes: `test/vizer.test.js` e fixtures em `test/fixtures/vizer/`.
4. Documentação: `providers.md` (linha da tabela) e `docs/provider-investigation.md` (método).
5. Serviços externos: `vizer.courses` (catálogo e player) e o host R2 de mídia obtido do redirecionamento (`*.r2.cloudflarestorage.com`), públicos, sem conta e sem chave. O token e o cookie são gerados pela própria página, não são credenciais de serviço e não entram em fixture, log ou documentação.
6. Sem mudança de contrato global, build, dependências, `docs/arch.md` ou `src/_blocks/index.md`.
