# Design

## Context

Ver `proposal.md` — Why. A investigação de 23/11/2026 partiu da URL indicada `https://vidsrc.sh` e percorreu a cadeia pública de um filme e de um episódio:

1. A página inicial anuncia uma API de embed gratuita, sem chave e sem cadastro, com embeds `GET /embed/movie/<id>` e `GET /embed/tv/<id>/<temporada>/<episódio>`, aceitando TMDB ou IMDb.
2. A documentação pública em `/vidsrc/docs` descreve também `GET /info/movie/<id>.json`, `/info/tv/<id>.json` e `/info/tv/<id>/<temporada>/<episódio>.json`, que devolvem metadados e qualidade, com 404 e corpo JSON para ausência. Esses endpoints não publicam URL de mídia nem legendas.
3. O embed declara `data-api="/vs_src.php?type=movie&id=<id>"`. A consulta, com `Referer` do embed, devolve `{"src": "..."}` apontando para um host de player que muda entre execuções.
4. A página do player publica `window.CFG` com `playerUrl`; a página do player interno publica `window.CONFIG` com `api` (filme) ou `streamBase` (série) e `apiToken` de uso único, preso ao IP e de vida curta.
5. A consulta final, em `https://data.vidsrc.sh/api.php`, devolve `200` com `data.stream_urls` como **string** cifrada, além de `vs.wasm_url`. O `vsdec.js` do player documenta o formato: Base64 de ChaCha20 (nonce + ciphertext), decifrado no navegador por um módulo WebAssembly gerado por janela de cinco minutos, com `WebAssembly.instantiate` e `TextDecoder`.
6. O módulo responde `200 application/wasm` com 6.978 bytes e assinatura `\0asm`; o identificador de janela muda (observados `w=5984861` e `w=5984862`).
7. `data.cast_urls` vem em texto claro, mas os caminhos `/plc/...` responderam `403` com página de desafio Cloudflare, e o player declara `castGate`, `castVerify` e `castTicket`, indicando captcha antes da liberação.
8. `default_subs` veio vazio nos cinco títulos consultados (quatro filmes e um episódio). O player busca legendas sob demanda no OpenSubtitles pelo navegador e as converte em um backend próprio; a fonte não publica trilhas de legenda no metadado.

O `docs/arch.md` registra que `WebAssembly` e `TextDecoder` existem apenas no NuvioMobile e não devem ser usados; o NuvioTV não os oferece, e o lint barra o uso. A nota anterior em `docs/provider-investigation.md` (seção 3.8) e a change arquivada `2026-11-12-novo-provedor-vaqueirofilmes` já haviam descartado o VidSrc como opção dentro do Vaqueiro Filmes por exigir WebAssembly, mas não havia registro próprio no catálogo de rejeitados.

## Goals / Non-Goals

**Goals:**

1. Registrar o VidSrc como fonte rejeitada por execução incompatível, com data, categoria fechada, domínios, motivo, evidência e critério de reavaliação.
2. Manter a entrada fora de `manifest.json` e `providers.md`, sem código de provedor, build ou pacote gerado.
3. Reaproveitar a validação existente de `rejected-providers.md`.

**Non-Goals:**

1. Implementar provedor, decifrar `stream_urls`, executar o módulo WebAssembly ou contornar o captcha de casting.
2. Buscar legendas no OpenSubtitles em nome da fonte.
3. Atualizar `docs/provider-investigation.md`, porque a investigação não introduziu método reutilizável novo; a nota existente já cobre a exigência de WebAssembly.
4. Alterar `AGENTS.md`, `README.md`, `docs/arch.md` ou `docs/tests.md`; as regras de rejeição e a suíte já existem.

## Decisions

### D1. Categoria `Execução incompatível`

1. A rejeição usa `Execução incompatível` porque o impedimento definitivo é a etapa de decifragem: sem executar o módulo WebAssembly, não existe URL de mídia, e o runtime do app não executa WebAssembly.
2. Alternativa descartada: `Bloqueio anti-bot`, motivada pelo `403` Cloudflare das `cast_urls`. O bloqueio atinge um caminho secundário; o caminho principal falha por incompatibilidade de execução, não por desafio de bot.
3. Alternativa descartada: `Sem mídia utilizável`, que descreveria o sintoma e não o impedimento. A fonte tem mídia; o provedor é que não consegue obtê-la no runtime.
4. Alternativa descartada: extrair a chave do módulo WebAssembly e reimplementar ChaCha20 em JavaScript. Seria engenharia reversa de proteção anti-scraping, com quebra a cada janela de cinco minutos, e contraria o princípio de não reproduzir mecanismos de proteção.

### D2. Identidade do registro

1. Nome exibido `VidSrc`, ID `vidsrc` em kebab-case, único e ausente de `manifest.json`.
2. Domínios investigados: `vidsrc.sh` (embed e `vs_src.php`) e `data.vidsrc.sh` (metadados e módulo de decifragem). O host do player é entregue por `vs_src.php` e varia entre execuções, por isso não é fixado como domínio.
3. Data da rejeição `2026-11-23`, no fuso local da investigação.
4. O motivo cita o escopo declarado pelo pedido — conteúdo legendado — e registra que a fonte não publica trilhas de legenda no metadado, apenas a busca sob demanda do player no OpenSubtitles.

### D3. Escopo documental mínimo

1. A mudança altera apenas `rejected-providers.md` e o delta da capability `rejected-providers-registry`.
2. A suíte `test/rejected-providers.test.js` valida o arquivo real e não precisa de caso novo, porque o formato já é coberto e a entrada é dado, não comportamento novo.
3. A evidência não inclui URL de player, ticket, `apiToken`, URL de módulo com parâmetro de janela, cookie ou hash. Cita domínio, status e estrutura observada.

## Risks / Trade-offs

1. **A fonte passar a entregar as URLs em texto claro** → Mitigação: o critério de reavaliação exige URL de mídia sem WebAssembly e nova proposta OpenSpec.
2. **O runtime ganhar WebAssembly** → Mitigação: o critério também cobre suporte declarado no runtime do app; a decisão de usar WebAssembly continua sendo mudança de arquitetura, com proposta própria.
3. **A fonte publicar legendas PT-BR no metadado** → Mitigação: mesmo com legenda, a mídia continua cifrada; o critério exige as duas condições.
4. **O ID `vidsrc` conflitar com um provedor futuro** → Mitigação: a suíte falha se o ID aparecer em `manifest.json`; reabrir exige remover a entrada na mesma mudança, conforme `AGENTS.md`.

## Validation

1. `openspec validate rejeitar-provedor-vidsrc --strict` aprovou o delta em 23/11/2026.
2. `node --test test/rejected-providers.test.js` aprovou os 4 testes, incluindo formato, categoria, campos obrigatórios, sanitização e ausência de conflito com o manifest.
3. `npm run lint` concluiu com código de saída 0; `npm test` aprovou os 2.126 testes, com 0 falhas e 0 testes ignorados.
4. A busca `rg -n "vidsrc" src/manifest.json providers.md gdrive prism providers` não encontrou ocorrências; a fonte não entrou em manifest, catálogo nem pacotes gerados.
