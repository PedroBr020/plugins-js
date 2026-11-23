# Provedores rejeitados

Histórico de fontes investigadas ou removidas e rejeitadas para publicação neste repositório, mantendo data, categoria e motivo do descarte. As regras de preenchimento e reavaliação estão em [AGENTS.md](AGENTS.md#provedores-rejeitados-rejected-providersmd) e [docs/provider-investigation.md](docs/provider-investigation.md).

| Provedor | ID | Categoria | Motivo resumido | Data |
| --- | --- | --- | --- | --- |
| [TorrentFilmesX](#torrentfilmesx) | `torrentfilmesx` | Bloqueio anti-bot | Desafio gerenciado do Cloudflare (HTTP 403) sem serviço aberto alternativo | 2026-11-09 |
| [Raflix](#raflix) | `raflix` | Escopo ou duplicidade | Removido do catálogo publicado por decisão editorial do mantenedor | 2026-11-12 |
| [AnimeTR](#animetr) | `animetr` | Escopo ou duplicidade | Catálogo apenas com legendas e dublagem em turco, sem conteúdo PT-BR | 2026-11-19 |
| [VidSrc](#vidsrc) | `vidsrc` | Execução incompatível | URLs de mídia cifradas e dependentes de módulo WebAssembly, indisponível no runtime | 2026-11-23 |
| [Pobreflix HD (.li)](#pobreflix-hd-li) | `pobreflix-hd-li` | Sem mídia utilizável | Player principal com conta expirada (HTTP 403) e alternativa com Turnstile | 2026-11-23 |
| [RedeFlix](#redeflix) | `redeflix` | Bloqueio anti-bot | Rotas de player com Cloudflare Turnstile; API completa exige usuário e senha | 2026-11-23 |
| [Donghua No Sekai](#donghua-no-sekai) | `donghuanosekai` | Sem mídia utilizável | Origem indisponível com HTTP 522 persistente em busca e fichas | 2026-11-23 |

## TorrentFilmesX

1. **Data da rejeição:** 2026-11-09
2. **Categoria:** Bloqueio anti-bot
3. **Domínios investigados:** `www.torrentfilmesx.top`, `www.torrentfilmesx.com`
4. **Motivo:** As rotas públicas testadas (`/` e `/feeds/posts/default`) responderam `HTTP 403` com desafio gerenciado do Cloudflare (`cf-mitigated: challenge`) em `2026-11-07` e `2026-11-09`, sem serviço aberto, público, sem conta e sem chave que entregasse o HTML ao `fetch` dos apps.
5. **Evidência e referência:** Registro histórico pré-reset em [openspec/changes/archive/2026-11-09-evaluate-torrentfilmesx-provider](openspec/changes/archive/2026-11-09-evaluate-torrentfilmesx-provider/) (commit `641809e`).
6. **Critério de reavaliação:** A fonte deixar de exigir desafio anti-bot no `fetch` direto ou surgir alternativa pública, sem conta e sem chave, validada nos apps.

## Raflix

1. **Data da rejeição:** 2026-11-12
2. **Categoria:** Escopo ou duplicidade
3. **Domínios investigados:** `raflix.web.id` (catálogo) e player VidRift
4. **Motivo:** Provedor publicado inicialmente em `2026-11-12` e removido no mesmo dia por decisão de escopo do mantenedor de não distribuí-lo no catálogo publicado deste repositório, sem bloqueio técnico registrado na change de remoção.
5. **Evidência e referência:** Removido após o commit `30287515`. Change pós-reset em [openspec/changes/archive/2026-11-12-remover-provedor-raflix](openspec/changes/archive/2026-11-12-remover-provedor-raflix/).
6. **Critério de reavaliação:** Decisão explícita do mantenedor autorizando reabertura por nova proposta OpenSpec.

## AnimeTR

1. **Data da rejeição:** 2026-11-19
2. **Categoria:** Escopo ou duplicidade
3. **Domínios investigados:** `animetr.co` (catálogo) e `asyaanimeleri.pw` (player principal).
4. **Motivo:** O catálogo de anime e donghua oferece legendas em turco e, em alguns casos, dublagem em turco. A investigação não identificou áudio ou legendas em português do Brasil.
5. **Evidência e referência:** Em 2026-11-19, a página inicial declarou `lang="tr"` e `og:locale="tr_TR"`. O JSON-LD do episódio consultado informou `inLanguage: "tr"` e `subtitleLanguage: "tr"`, e o FAQ confirmou as legendas em turco. A consulta direta ao iframe principal em `asyaanimeleri.pw` retornou `HTTP 404`. Evidências registradas no `design.md` da mudança `rejeitar-provedor-animetr`.
6. **Critério de reavaliação:** A fonte passar a oferecer áudio ou legendas em português do Brasil e uma nova proposta OpenSpec documentar a evidência.

## VidSrc

1. **Data da rejeição:** 2026-11-23
2. **Categoria:** Execução incompatível
3. **Domínios investigados:** `vidsrc.sh` (embed e `vs_src.php`) e `data.vidsrc.sh` (metadados e módulo de decifragem); o host do player é entregue por `vs_src.php` e varia entre execuções, por isso não é fixado.
4. **Motivo:** O embed entrega `data.stream_urls` como string cifrada em ChaCha20, decifrada no navegador por um módulo WebAssembly gerado a cada janela de cinco minutos; sem executar esse módulo não existe URL de mídia, e o runtime QuickJS do NuvioTV não oferece WebAssembly nem `TextDecoder`, com uso proibido por `docs/arch.md`. As `cast_urls` em texto claro respondem `403` com desafio Cloudflare e passam por captcha. O metadado também não publica legendas: `default_subs` veio vazio nos cinco títulos consultados e a fonte delega a busca ao OpenSubtitles pelo navegador, então o conteúdo legendado não tem evidência verificável.
5. **Evidência e referência:** Investigação de 2026-11-23. `GET /embed/movie/<id>` declara `data-api` em `vs_src.php`, que devolve `src` para o host do player; a página interna publica `api` (filme) ou `streamBase` (série) com credencial efêmera de uso único; `data.vidsrc.sh/api.php` respondeu `200` com `stream_urls` cifrado e indicação de módulo `vs`; o módulo respondeu `200 application/wasm` com 6.978 bytes e assinatura `\0asm`; o `vsdec.js` do player documenta ChaCha20 com `WebAssembly.instantiate` e `TextDecoder`. Registro no `design.md` desta change; nota anterior em `docs/provider-investigation.md` (seção 3.8) e na change arquivada `2026-11-12-novo-provedor-vaqueirofilmes`.
6. **Critério de reavaliação:** A fonte passar a entregar as URLs de mídia em texto claro, ou o runtime do app passar a suportar WebAssembly com decisão de arquitetura registrada, e a fonte publicar legendas em português do Brasil verificáveis, com nova proposta OpenSpec documentando a evidência.

## Pobreflix HD (.li)

1. **Data da rejeição:** 2026-11-23
2. **Categoria:** Sem mídia utilizável
3. **Domínios investigados:** `www.pobreflixtv.li` (catálogo) e `nixplay.lat` (mídia do player principal); `redeflixapi.click` (player alternativo)
4. **Motivo:** O catálogo responde e a identidade por TMDB funciona, mas o player principal aponta para arquivos em `nixplay.lat` que respondem `HTTP 403` com o corpo `Conta expirada.`; o player alternativo em `redeflixapi.click` exige Turnstile. Não há caminho público, sem conta e sem chave que entregue mídia reproduzível.
5. **Evidência e referência:** Em `2026-11-23`, a busca em `/pesquisar.php?p=matrix` listou fichas de filme e série, e as páginas de conteúdo publicaram `watchPlayerConfig` com o ID do TMDB. A rota `/player/sources.php` devolveu o caminho `movie/pobreflix-vods/<conta>/<tmdbId>.mp4` em `nixplay.lat`; a sonda `Range: bytes=0-1` nesse arquivo respondeu `403` com `Conta expirada.` em `curl` e no Chrome headless. `https://redeflixapi.click/filme/<tmdbId>` respondeu com a página de confirmação Turnstile. O provedor `pobreflixtv` já cobre o Pobreflix HD em `www.pobreflixtv.codes`, com status 🟢 Estável em `2026-11-20`.
6. **Critério de reavaliação:** O player principal voltar a entregar MP4 válido sem conta, chave ou desafio anti-bot, ou o player alternativo deixar de exigir Turnstile e a fonte passar a ter mídia pública, com nova proposta OpenSpec documentando a evidência.

## RedeFlix

1. **Data da rejeição:** 2026-11-23
2. **Categoria:** Bloqueio anti-bot
3. **Domínios investigados:** `redeflixapi.click` (player), `redeflixapi.bar` e `redeflixapi.store` (domínios anteriores)
4. **Motivo:** As rotas de player `/filme/<id>` e `/serie/<id>/<temporada>/<episódio>`, confirmadas pela documentação pública em `/documentacao`, respondem com o desafio Cloudflare Turnstile. O `.bar` redireciona para a página inicial do `.click` e o `.store` publica só um aviso de migração. As listas públicas `list-*-ids.txt` trazem apenas IDs e o modelo de embed, sem mídia, e a API documentada exige usuário e senha. Não há caminho público, sem conta, sem chave e sem resolver o desafio que entregue mídia.
5. **Evidência e referência:** Removido após o commit `32998b9b`. Investigação de 2026-11-23 registrada na change arquivada [2026-11-23-investigate-unreferenced-providers](openspec/changes/archive/2026-11-23-investigate-unreferenced-providers/), que desativou o provedor; a remoção é da change `remover-provedores-inviaveis`. O bloco `redeflix-player` continua em uso no NixPlay.
6. **Critério de reavaliação:** As rotas de player voltarem a responder sem desafio anti-bot, ou surgir rota pública equivalente sem conta e sem chave, com nova proposta OpenSpec documentando a evidência; o código pode partir do commit citado.

## Donghua No Sekai

1. **Data da rejeição:** 2026-11-23
2. **Categoria:** Sem mídia utilizável
3. **Domínios investigados:** `donghuanosekai.com` e `www.donghuanosekai.com`
4. **Motivo:** A origem respondeu HTTP 522 da Cloudflare de forma persistente em `/`, na busca `/?s=<termo>` e no subdomínio `www`, inclusive após a janela de observação. Sem as páginas de busca e de ficha, o provedor não alcança os players e não entrega mídia.
5. **Evidência e referência:** Removido após o commit `59bfad06`. Investigação de 2026-11-23 registrada na change arquivada [2026-11-23-investigate-unreferenced-providers](openspec/changes/archive/2026-11-23-investigate-unreferenced-providers/), que desativou o provedor; a remoção é da change `remover-provedores-inviaveis`. O método de catálogo e players DNSK/Blogger continua documentado em [docs/provider-investigation.md](docs/provider-investigation.md) (seção 3.44, sem uso).
6. **Critério de reavaliação:** A origem voltar a responder com busca, fichas e players utilizáveis, com nova proposta OpenSpec documentando a evidência; o código pode partir do commit citado.
