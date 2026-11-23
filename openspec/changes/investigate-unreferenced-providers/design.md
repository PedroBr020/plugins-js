# Design

## Context

1. A change `add-providers-health-monitor` adicionou o leitor de `@healthCheck` e fechou 50 dos 56 provedores do manifest. Os seis restantes ficaram sem referência: `redeflix`, `embedmovies`, `kairou`, `animezey`, `noveflix` e `donghuanosekai`.
2. A investigação direta de 2026-11-23 encontrou quatro situações distintas: integração desatualizada com fonte viva (`kairou`, `animezey`, `noveflix`), player público morto (`embedmovies`), desafio anti-bot (`redeflix`) e origem indisponível (`donghuanosekai`). Ver [design da mudança do monitor](../add-providers-health-monitor/design.md#cobertura-inicial).
3. O repositório já tem specs por provedor para `kairou`, `animezey`, `noveflix`, `embedmovies` e `donghuanosekai`; `redeflix` não tem spec própria. A verificação completa e o registry de rejeitados já têm regras em `provider-online-verification` e `rejected-providers-registry`.
4. A fonte viva do Kairou hoje responde `GET /api/extract?type=<tipo>&tmdbId=<id>` com um envelope `ok`, `sources` e `subtitles`. O AnimeZeY responde no host `animezey16082023.animezey16082023.workers.dev`, enquanto o host configurado no provedor responde 429.

## Goals / Non-Goals

**Goals:**

1. Encerrar os seis provedores em uma única investigação, cada um com decisão explícita: recuperado, desativado ou rejeitado.
2. Atualizar as integrações que ainda têm fonte pública utilizável, preservando o contrato de streams e a cobertura offline.
3. Confirmar um caso positivo no pacote `prism/all/all/all` antes de qualquer `@healthCheck`.
4. Manter `providers.md` e `rejected-providers.md` coerentes com as decisões e com as regras de status.
5. Registrar os limites e a evidência sanitizada para a próxima revisão.

**Non-Goals:**

1. Alterar `providers-health.js`, o leitor de `@healthCheck` ou o monitor; esta change consome o que a change do monitor entregou.
2. Reescrever fontes que exigem conta, chave, VPN ou bypass de anti-bot.
3. Garantir reprodução de vídeo, P2P ou funcionamento no app; a evidência continua sendo a resolução no harness Node.
4. Trocar o catálogo de referência por títulos específicos de cada fonte; o caso anotado é apenas o detector de regressão.

## Decisions

1. **Ciclo único com decisão por provedor.** A change cobre os seis na mesma proposta, mas cada implementação é independente. A ordem é: (a) `kairou` e `animezey`, cuja correção é conhecida; (b) `noveflix`, que exige ler o novo player; (c) `embedmovies` e `redeflix`, que podem terminar em desativação/rejeição; (d) `donghuanosekai`, que depende da volta da origem. Alternativa descartada: uma change por provedor, que repetiria contexto e evidência seis vezes.
2. **Kairou pela interface GET atual.** Trocar o POST JSON por `GET /api/extract` com `type`, `tmdbId` e, em série, `season`/`episode`; ler `sources`, mapear `resolution`/`height` para qualidade, `kind` `hls`/`mp4` para tipo, `audioTracks` e `subtitles` para idioma. `dash` e `kind` desconhecido são triagem; `height >= 2160` continua triagem de 4K. A URL publicada, inclusive `/api/proxy`, é preservada. Alternativa descartada: manter o POST antigo, que responde 404.
3. **AnimeZeY pelo worker que responde.** Usar `animezey16082023.animezey16082023.workers.dev` na busca; o host `1.animezey23112022.workers.dev` respondeu 429 em todas as consultas e o `1.animezeydl.workers.dev` continua sem download reproduzível. O esquema `data.files` é o mesmo; a falha do worker em uso continua sendo falha, não ausência. Alternativa descartada: tentar os dois em paralelo, que mascararia a indisponibilidade e ampliaria o custo.
4. **NoveFlix pela liberação pública atual.** O AJAX devolve o embed `novefx.biz/nov/<slug>.php`, que ainda publica `totalChapters`, `originalUrl` e `finalUrl`; o antigo `nflixpainel.cc/novela.php` responde 404 e não é usado. O gate passou a publicar a `safelink` em `src` (além do antigo `data-src`) e o capítulo redireciona para `liberar.php`, cujo formulário público (`token`, `issued`, `admin_bypass=0`) leva ao `/video/...` com `nfx_primary_pass` e `stream.php`. A implementação lê as duas formas do iframe, envia o formulário sem cookie e segue o 303 até a página de vídeo. Alternativa descartada: desativar uma fonte que a rodada online resolveu em 4 de 5 novelas.
5. **EmbedMovies recuperado pelo contexto de iframe; RedeFlix desativado.** O `myembed.biz` serve um blog financeiro quando recebe a requisição sem `Sec-Fetch-Dest: iframe`; com o cabeçalho, devolve o iframe do `playerflix.ink`. O AJAX do PlayerFlix exige `Referer` do próprio player e devolve opções; a opção WatchPlay, que o EmbedMovies já resolve por opt-in, entrega o HLS. A correção é enviar o cabeçalho no bloco `fireplayer`. O RedeFlix foi desativado em 2026-11-23: `/filme` e `/serie` respondem com Turnstile, `.bar` cai na home e `.store` é aviso de migração; as listas públicas não entregam mídia e a API completa exige plano/conta. Nenhuma solução com conta, chave, cookie de sessão ou automação de desafio será adotada.
6. **Donghuanosekai com prazo de observação.** A origem responde 522. A implementação tenta novamente em uma janela posterior; se voltar, procura um caso positivo e anota. Em 23/11/2026 a origem continuou em 522 nas rotas `/`, `/?s=douluo` e `www`; a entrada foi desativada com `enabled: false`, sem entrar no registry de rejeitados enquanto a indisponibilidade for tratada como transitória.
7. **Evidência antes da tag.** Toda recuperação exige uma execução online positiva no pacote `prism/all/all/all`; fixtures e testes offline não contam. A tag `@healthCheck` é adicionada somente depois do caso positivo, e o status de `providers.md` só muda após a verificação completa de cinco títulos por tipo.
8. **Desativação e rejeição.** Desativar é para fonte temporariamente indisponível ou protegida que pode voltar: mantém a entrada com `enabled: false` e status `⚫ Desativado`. Rejeitar é para fonte morta, bloqueada de forma permanente ou que exige conta/chave: remove do manifest e registra em `rejected-providers.md` com categoria, motivo, data e critério de reavaliação. Um ID rejeitado não pode estar no manifest.
9. **Uma alteração por provedor, com testes próprios.** Cada correção toca `src/<id>/`, `test/<id>.test.js` e fixtures quando necessário; não cria bloco compartilhado sem padrão observado em mais de um provedor. A documentação de investigação registra o método e o limite observado, não URLs de mídia.

## Risks / Trade-offs

1. **Mudança da fonte durante a investigação** → Repetir a consulta e registrar a data; se o comportamento mudar, a decisão é revista antes da tag.
2. **Caso positivo isolado não representa o acervo** → A tag serve só para regressão; o status público continua exigindo a rodada completa de cinco títulos por tipo.
3. **Correção maior que o previsto** → A implementação pode limitar a correção ao fluxo observado e desativar o provedor se o novo player não for reproduzível; não se inventa fallback.
4. **Anti-bot ou 522 persistentes** → Não se contorna proteção; a entrada é desativada ou rejeitada com o motivo e o critério de reavaliação.
5. **Specs de provedor ficarem desatualizadas** → Toda correção de comportamento atualiza a spec do provedor na mesma implementação; a change só é arquivada com as specs coerentes.
6. **Desativação reduz a cobertura do app** → Melhor uma entrada desativada e explícita do que um provedor que sempre devolve lista vazia; `providers.md` mostra o estado real.

## Evidência online

1. **Kairou** — 2026-11-23, pacote `prism/all/all/all`, `movie 5/5` e `tv 5/5` resolvidos, status `🟢 Estável`; caso de referência `@healthCheck movie 299534`. Nenhuma URL de mídia, credencial ou token registrados.
2. **AnimeZeY** — 2026-11-23, pacote `prism/all/all/all`, semente `20261123`, `movie 2/5` e `tv 0/5` concluídos, status `🔵 Parcial`; caso de referência `@healthCheck movie 129`, resolvido na rodada. Nenhuma URL assinada, credencial ou token registrados.
3. **NoveFlix** — 2026-11-23, pacote `prism/all/all/all`, semente `20261123`, `tv 4/5` resolvidos, status `🟢 Estável`; caso de referência `@healthCheck tv 45815 1 1`. Nenhuma URL assinada, credencial ou token registrados.
4. **EmbedMovies** — 2026-11-23, pacote `prism/all/all/all`, semente `20261123`, `movie 5/5` e `tv 3/5` concluídos, status `🟢 Estável`; caso de referência `@healthCheck movie 550`, resolvido na rodada. O `myembed.biz` exige `Sec-Fetch-Dest: iframe`; o `playerflix.ink` exige `Referer` do player; a opção WatchPlay entregou o HLS. Nenhuma URL assinada, credencial ou token registrados.
5. **RedeFlix** — desativado em 2026-11-23: `/filme` e `/serie` respondem com Cloudflare Turnstile, `.bar` cai na home e `.store` é aviso de migração. A documentação pública em `/documentacao` confirma que esses dois caminhos são os endpoints de player; as listas `list-movie-ids.txt`, `list-tv-ids.txt`, `list-anime-ids.txt` e `list-dorama-ids.txt` trazem apenas IDs e o template de embed, sem mídia, e a API NixPlay documentada exige usuário e senha. Sem tag, sem rodada online e sem automação do desafio.
6. **Donghuanosekai** — desativado em 2026-11-23: HTTP 522 persistente em `/`, `/?s=douluo` e `www`. Sem tag e sem rodada online; pode voltar se a origem responder de novo.
7. **Pacotes afetados pelo bloco `fireplayer`** — 2026-11-23, semente `20261123`, todos `🟢 Estável`: `dooplay` `movie 4/5` e `tv 2/5`, `fireplayer` `movie 2/5` e `tv 3/5`, `fshd` `tv 1/5`, `pobreflixtv` `movie 5/5` e `tv 3/5`. As linhas foram registradas em `providers.md`.

## Cobertura de referência

1. O manifest tem 56 provedores: 54 ativos e 2 desativados (`redeflix` e `donghuanosekai`).
2. Todo provedor ativo tem uma única tag `@healthCheck` válida; a conferência é automatizada por `test/provider-health-coverage.test.js`.
3. Recuperados nesta change: `kairou`, `animezey`, `noveflix` e `embedmovies`. Desativados: `redeflix` e `donghuanosekai`. Nenhum provedor novo em `rejected-providers.md`.
4. A rodada completa foi registrada para os quatro recuperados e para os quatro pacotes afetados pelo bloco `fireplayer`; `providers.md` reflete os status.

## Migration Plan

1. Investigar e registrar a evidência dos seis, começando por Kairou e AnimeZeY.
2. Implementar Kairou e AnimeZeY, rodar testes offline e confirmar um caso positivo no pacote final.
3. Inspecionar o NoveFlix; se houver fluxo público, atualizar provedor e spec; senão, desativar.
4. Repetir a checagem de EmbedMovies, RedeFlix e Donghuanosekai; decidir entre correção, desativação e rejeição.
5. Atualizar `src/manifest.json`, `providers.md`, `rejected-providers.md`, `docs/provider-investigation.md` e as specs conforme as decisões.
6. Rodar `npm run build:min` e a verificação online completa dos provedores recuperados; registrar `--record` somente conforme as regras de status.
7. Reverter uma correção é restaurar o `src/<id>/` anterior e a entrada do manifest; uma desativação é revertida com `enabled: true` e nova verificação completa.

## Open Questions

1. O novo player do NoveFlix expõe um caminho público estável para capítulo e mídia? A resposta decide entre atualizar o provedor e desativá-lo.
2. O RedeFlix tem alguma rota pública sem Turnstile? Se não, a fonte fica desativada enquanto o desafio existir.
3. O Donghuanosekai volta dentro da janela de observação? A resposta decide entre recuperar e desativar.
