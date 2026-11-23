# Design

## Context

O Cineveo (`https://cineveo.cfd`) resolve filme e série pelo ID do TMDB em `/api?action=details`; filme lê `servers.dub[]`/`servers.leg[]` do detalhe e série abre `/series/<slug>-t<S>-ep<E>.html` para ler `initialEpisodeData`. A spec `cineveo-catalog` descreve esse contrato e a base única.

A investigação de 23/11/2026 mostrou que `https://www.pobreflixfree.homes` é a mesma fonte:

1. **Mesmo catálogo.** `action=details&type=movie&id=605` devolveu o mesmo `item.tmdb_id` 605, `internal_id` 12028, slug `matrix-revolutions-5g343` e o mesmo arquivo `Matrix Revolutions _2003_ _tmdb_605_360aec16.mp4` em `pub-*.r2.dev` nas duas bases. O catálogo recente (80 filmes e 80 séries) foi idêntico na ordem e nos IDs.
2. **Mesma API.** `action=details`, `action=episodeDetails` e `action=episodeDownload` respondem com o mesmo esquema nas duas bases, sem conta, cookie, chave ou `Referer`.
3. **Servidores do espelho são um subconjunto.** No filme 605, o Cineveo publicou um servidor `vod-resolve` com token e o MP4 direto do R2; o espelho publicou só o MP4 direto. No episódio S01E01 de Carrie, o Cineveo publicou três servidores e o espelho, os mesmos dois diretos, sem o token.
4. **Episódio por API no espelho.** A página do espelho usa `/episodios/<seo_slug>-<S>x<E>/`, diferente do padrão do Cineveo; o `episodeDetails` devolve `episode` e `servers` diretamente, sem depender do padrão de URL.
5. **Ausência igual.** ID inexistente responde 404 com o mesmo HTML `<title>404 Not Found</title>` nas duas bases; tipo divergente pode responder 200 com o outro tipo, e a validação de `type`/`tmdb_id` já rejeita.
6. **Sem redirecionamento.** As APIs e as páginas observadas responderam 200 no próprio host; o apex `pobreflixfree.homes` redireciona para `www`, que é a base usada.

## Goals / Non-Goals

**Goals:**

1. Acrescentar a base `https://www.pobreflixfree.homes` ao Cineveo como espelho consultado somente em falha da base principal.
2. Manter o fluxo atual do Cineveo na base principal e usar o `episodeDetails` do espelho para série.
3. Preservar identidade, idioma, qualidade, deduplicação e isolamento por servidor.
4. Cobrir a nova base com testes offline e registrar a rodada online do pacote final.

**Non-Goals:**

1. Criar o provedor `pobreflixfree` ou qualquer entrada nova no manifest.
2. Unir os streams das duas bases; a resposta continua vindo de uma base por pedido.
3. Resolver o redirecionamento de `vod-resolve`, buscar por título, consultar o TMDB ou introduzir cache, timeout, settings ou bloco novo.
4. Alterar o contrato do app, os blocos existentes ou o `@healthCheck` atual.

## Decisions

### D1. Espelho como base do Cineveo, não provedor novo

A regra de `docs/arch.md` §4.10 manda tratar sites da mesma rede e do mesmo acervo como catálogos de um único provedor. A evidência mostra o mesmo `internal_id`, o mesmo slug e o mesmo arquivo de mídia, então uma entrada `pobreflixfree` duplicaria todos os streams na lista do app e multiplicaria a manutenção.

Alternativas:

1. **Provedor `pobreflixfree` independente.** Descartada: duplica o catálogo, os streams e a verificação online.
2. **União dos dois catálogos na mesma resposta.** Descartada: as duas bases devolvem os mesmos arquivos, e a união exigiria resolver redirecionamentos para deduplicar, acrescentando requisições sem ganho de acervo.
3. **Espelho com fallback.** Escolhida: uma base por pedido, com a segunda cobrindo falha da primeira.

A versão do Cineveo sobe de `1.0.0` para `1.1.0`; o manifest e a descrição citam o espelho, sem novo `scraper`.

### D2. Espelho somente em falha da base principal

A resolução da base principal termina em três estados: `ok` (streams), `absent` (ausência reconhecida) e `failure` (rede, HTTP, JSON, identidade, estrutura ou todas as opções falharam). Só `failure` dispara a base secundária. `ok` encerra; `absent` também, porque as duas bases servem o mesmo catálogo e uma segunda consulta só acrescentaria latência a todo título ausente.

Alternativas:

1. **Consultar o espelho em qualquer ausência.** Descartada: dobra as requisições de títulos não indexados e não amplia o acervo.
2. **Consultar sempre as duas bases e unir.** Descartada em D1.
3. **Consultar o espelho só em falha.** Escolhida.

O fallback cobre o caso real de indisponibilidade de uma base (WAF, DNS, HTTP 5xx, JSON quebrado), não uma diferença de acervo.

### D3. Fonte do episódio por base

A base principal mantém o fluxo atual: seleciona o par em `episodes[]`, abre `/series/<slug>-t<S>-ep<E>.html` e lê `initialEpisodeData`. A base secundária consulta `GET /api?action=episodeDetails&id=<tmdb>&season=<s>&episode=<e>` e lê `series`, `episode` e `servers` diretamente.

O motivo é o padrão de URL diferente do espelho (`/episodios/<seo_slug>-<S>x<E>/`) e a API já devolver os servidores prontos. Montar a URL do espelho pelo `seo_slug` funcionaria na amostra, mas não é um contrato publicado e quebraria em título com sufixo ou temporada fora do padrão.

Alternativas:

1. **Montar a página do espelho por `seo_slug`.** Descartada: heurística de URL e mais uma requisição para ler o mesmo JSON.
2. **Trocar as duas bases para `episodeDetails`.** Descartada nesta mudança: alteraria o fluxo já publicado do Cineveo e seus testes sem necessidade; pode ser uma simplificação futura se a página deixar de ser necessária.
3. **Fonte por base.** Escolhida.

### D4. Identidade e ausência por base

Cada resposta de `details` é validada com `type` e `item.tmdb_id`; a resposta de `episodeDetails` do espelho valida `type: "series"`, `series.tmdb_id`, `episode.season` e `episode.episode`. Divergência de identidade é falha da base; coordenada divergente no episódio é ausência, como no fluxo atual. O 404 com o corpo documentado é ausência nas duas bases; qualquer outro status ou corpo é falha.

`episodeDetails` com `servers` ausente ou vazio é ausência; `series`/`episode` ausentes, JSON inválido ou coordenada ilegível são falha da base. A lista `episodes[]` do `details` continua sendo a primeira confirmação: par não listado ou `available !== true` é ausência e não chega a consultar o espelho.

### D5. Origem final e bases aprovadas

As bases são constantes HTTPS: `https://cineveo.cfd` e `https://www.pobreflixfree.homes`. A URL final de cada `fetch`/`fetchPage` precisa permanecer na origem da base consultada; um redirecionamento para outro host é falha daquela base. A checagem usa `response.url` para a API e `page.url` para a página, ambos confirmados no runtime.

Alternativa descartada: confiar apenas na URL montada. O `fetch` segue redirecionamentos, e um host intermediário poderia entregar conteúdo de outra origem sem que o provedor percebesse.

### D6. Fronteira de erro e logs

`resolveCatalog` devolve `{ status: 'ok', streams }`, `{ status: 'absent' }` ou lança. `extractStreams` tenta a base principal; em sucesso ou ausência, encerra; em erro, guarda a causa e tenta o espelho. Se o espelho produzir streams, registra `console.warn('[Cineveo] Base principal descartada: <causa>')`; se confirmar ausência, registra o mesmo aviso e devolve `[]`; se também falhar, sobe um erro com as duas causas e `getStreams` registra `[Cineveo] Bases: ...` e devolve `[]`.

As mensagens são saneadas com a função local que remove URLs e hashes longos; nenhuma URL de mídia, token ou chave entra em log. O isolamento por servidor e o erro agregado de opções continuam iguais.

### D7. Código e blocos

`src/cineveo/site.js` ganha `MIRROR_URL`, `CATALOGS` (id, base, fonte do episódio) e parâmetros opcionais de base em `detailUrl`, `episodePageUrl` e no novo `episodeDetailsUrl`; os valores padrão preservam as chamadas atuais. `src/cineveo/extractor.js` ganha `resolveCatalog`, `fetchEpisodeDetails`, `readEpisodeDetails` e `assertBaseOrigin`; `src/cineveo/index.js` não muda.

Nenhum bloco novo: a variação é específica do Cineveo e não há segundo consumidor real. `docs/arch.md` e `src/_blocks/index.md` não mudam.

### D8. Versão, documentação e evidência

`src/manifest.json` sobe o Cineveo para `1.1.0` e a descrição cita o espelho. `providers.md` volta a linha para `🟠 Não verificado` com a data da última verificação preservada e os resultados zerados, porque o pacote muda e a rodada anterior não vale para o novo pacote; a rodada online do pacote final define o status. `docs/provider-investigation.md` §3.49 ganha a variação de espelho e o `episodeDetails`. `rejected-providers.md` não muda, porque a fonte é um espelho aceito do Cineveo.

## Risks / Trade-offs

1. **O espelho é um subconjunto dos servidores** → o fallback pode devolver menos opções que a base principal; ainda assim entrega mídia válida, e a base principal continua sendo a primeira escolha.
2. **As bases podem divergir no futuro** → o fallback só usa o espelho em falha; se o espelho ficar desatualizado, uma falha da principal pode virar ausência. A rodada online e a data do acervo limitam a expectativa.
3. **O `episodeDetails` do espelho pode mudar** → estrutura inesperada vira falha da base, nunca stream inventado; a fixture protege o contrato observado.
4. **WAF/Cloudflare pode bloquear as duas bases** → não há bypass; a falha é registrada e o provedor devolve `[]`, como hoje.
5. **A checagem de origem pode rejeitar um redirecionamento legítimo** → as bases usadas são as canônicas testadas (`www` no espelho, apex no Cineveo); uma mudança de host exige nova base e teste, conforme a regra de domínio.
6. **O fluxo da base principal continua dependendo do padrão de URL do episódio** → o padrão é o já publicado e testado; o espelho não o reutiliza.
7. **Latência extra só em falha** → o caminho feliz continua com as mesmas requisições; o espelho só entra quando a principal falha.

## Migration Plan

1. Acrescentar a base e o fallback em `src/cineveo/`, mantendo o contrato de `getStreams`.
2. Atualizar `src/manifest.json` (versão e descrição) e `providers.md` (`🟠 Não verificado`).
3. Atualizar `docs/provider-investigation.md` §3.49.
4. Rodar `npm run lint`, `npm test` e `node build.js cineveo`; conferir os três pacotes e os manifests de instalação.
5. Rodar `npm run build:min` e `npm run test:online -- --provider cineveo --record`; registrar o resultado real em `providers.md` e só então promover o status.
6. Arquivar a mudança depois da revisão e da evidência online.

Rollback: reverter a base e o fallback no código, a versão/descrição do manifest e a linha de `providers.md`; não há estado persistido, cache ou migração de dados.

## Validation

1. `openspec validate ampliar-cineveo-com-pobreflixfree --strict` passa; as descrições ficam em até 500 caracteres.
2. `npm run lint` e `npm test` sem rede.
3. Testes offline novos: espelho após falha da principal (filme e série), espelho ausente, duas bases em falha, base principal com sucesso sem chamada ao espelho, base principal ausente sem chamada ao espelho, origem final fora da base e `episodeDetails` sem servidores/coordenada divergente/identidade divergente.
4. `node build.js cineveo` gera o arquivo base e as variantes `gdrive` e `prism`.
5. `npm run build:min` e `npm run test:online -- --provider cineveo` registram a evidência do pacote final em `providers.md`.
6. Nenhuma fixture, log, relatório ou documentação contém URL de mídia, token, cookie ou hash de arquivo.
7. Rodada online de 23/11/2026 no pacote `prism/all/all/all`: status **Estável**, movie 5/5 e tv 4/5, com um caso `Sem resultado` em série (TMDB 223911) e nenhuma falha. `providers.md` foi atualizado pela própria rodada; o relatório sanitizado fica em `test/artifacts/online/2026-11-23T22-22-50-332Z-cineveo-6af0ca26-844d/result.json`.

## Open Questions

1. O espelho continuará publicando o mesmo `internal_id` e os mesmos arquivos do Cineveo? A amostra de 23/11/2026 confirma; a rodada online é a evidência datada.
2. Algum título terá `leg` só no espelho? A amostra trouxe o grupo nas duas bases para o mesmo título; o código já lê os dois grupos em qualquer base.
