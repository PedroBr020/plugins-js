# Design

## Context

1. O `therarbg-provider` atual só considera releases com termo de português delimitado no nome; a seleção local corta em até seis candidatos e o Verifile confirma faixas reais. A decisão de não relaxar o filtro da change `2026-11-20-corrige-therarbg` valia sem autorização para inglês.
2. A rodada de 23/11/2026 e a sondagem direta na API mostraram o contrário do que o filtro presume: títulos populares têm 145 a 200 torrents, mas nenhum release com termo PT em sete obras consultadas. O acervo existe; a saída é que estava presa ao termo.
3. A change aberta `adicionar-provedor-torrentio` fixou o precedente de acervo global com português primeiro, inglês como fallback por qualidade e no máximo um stream por qualidade. O enum `LANGUAGE` não muda: inglês continua exibido como `Gringo`.
4. O Verifile publica as faixas de áudio e legenda por arquivo. É evidência mais forte que o nome da release e permite classificar inglês sem inferência textual.

## Goals / Non-Goals

1. Objetivo: aceitar release sem termo PT, comprovar idioma pelas faixas e devolver no máximo um stream por qualidade, com português na frente.
2. Objetivo: manter o custo de confirmação atual — até seis hashes, somente `verified`, com HTTP 429 interrompendo novas consultas.
3. Fora do escopo: mudar o enum `LANGUAGE`, aceitar português europeu como PT elegível, afrouxar `verifile=verified`, criar timeout próprio, usar debrid ou alterar o comportamento de outros provedores.

## Decisions

1. **Evidência de idioma pelo Verifile.** A classificação usa `result.audio` e `result.subtitles`; o nome da release deixa de decidir idioma. Alternativa rejeitada: inferir inglês por `ENG`, `English` ou `MULTi` no nome, porque a fonte quase não rotula idioma e `MULTi` não comprova inglês.
2. **Quatro grupos internos.** `classifyTracks` passa a devolver `group: 'pt' | 'en' | 'other' | 'unknown'` além do rótulo do enum. PT mantém a precedência atual (áudio BR, áudio sem região e legenda PT completa); EN exige ao menos uma faixa de áudio `eng`/`en` sem PT elegível; `other` cobre os demais idiomas identificados; `unknown` cobre ausência de evidência. O rótulo exibido de EN e `other` é `Gringo`.
3. **PT europeu continua fora.** Áudio ou legenda apenas de Portugal não vira PT elegível; se houver áudio inglês na mesma release, ela pode sair como EN. Alternativa rejeitada: promover PT-PT a `(Não PT-BR?)`, que ampliaria a regra regional sem pedido.
4. **Pré-filtro vira prioridade.** `hasPortugueseTerm` deixa de descartar; vira critério de ordenação. As triagens que não são de idioma continuam (coleção, coordenadas de episódio, seeders, hash, magnet).
5. **Escolha das seis confirmações por qualidade.** Os candidatos são agrupados por qualidade normalizada; dentro do grupo, ordenam-se por termo PT, episódio avulso antes de pacote, seeders, peso de qualidade e posição. A escolha percorre as qualidades em rodízio (da maior para a menor) até seis hashes. Alternativa rejeitada: pegar os seis de mais seeders sem agrupar, que pode concentrar tudo em 4K/1080p e devolver poucas qualidades depois do limitador.
6. **Limitador na saída.** Depois de classificar e resolver pacotes, os streams são agrupados pela qualidade final (a do arquivo em pacote). Em cada qualidade, fica o PT de mais seeders; sem PT, o EN de mais seeders; `other` e `unknown` são descartados. Alternativa rejeitada: limitar antes do Verifile, porque a qualidade do pacote só é conhecida após a lista de arquivos.
7. **Manifesto.** `contentLanguage` passa a `["pt", "en"]`, a descrição cita português e inglês, a versão sobe para `1.2.0` e `formats` passa a `["magnet", "torrent"]`, refletindo os dois tipos que o provedor já devolve.
8. **Sem blocos novos.** A classificação e a seleção são específicas do TheRARBG e não têm padrão observado em outro provedor que justifique bloco compartilhado nesta change.

## Risks / Trade-offs

1. **Seis confirmações são poucas para 200 torrents.** A cobertura por qualidade reduz o desperdício, mas ainda pode faltar EN em alguma qualidade. Mitigação: priorizar PT e EN nos grupos e registrar no relatório quantos candidatos ficaram fora.
2. **Verifile pode responder 429.** A cota continua interrompendo novas confirmações; a rodada pode ficar parcial. Mitigação: manter o comportamento atual, sem retry nem espera.
3. **`Gringo` esconde o inglês no rótulo.** O valor do enum é único para não PT-BR. Mitigação: a marca interna `en` participa da seleção e o `formatLanguages` leva `en`.
4. **`contentLanguage` com dois idiomas não foi verificado no app.** O filtro da matriz continua usando `stream.language`. Mitigação: registrar o risco na validação e no `providers.md` apenas após a rodada online.
5. **Um por qualidade esconde alternativas.** Se o torrent escolhido falhar no P2P, não há segundo stream daquela qualidade. Mitigação: manter o de mais seeders e preservar a ordenação por qualidade.

## Migration Plan

1. Implementar classificação, seleção e manifest; rodar `node build.js therarbg`.
2. Atualizar `test/therarbg.test.js` com os casos novos e ajustar os casos que hoje esperam triagem de áudio inglês.
3. Rodar `npm run lint`, `node --test test/therarbg.test.js`, `node --test test/manifest.test.js test/providers-catalog.test.js` e `npm test`.
4. Rodar `npm run build:min` e `npm run test:online -- --provider therarbg --record`; registrar o resultado em `providers.md` e no `design.md`.
5. Reverter código, manifest, testes e pacotes em conjunto se a rodada ou a suíte regredirem.

## Validation

1. `node --test test/therarbg.test.js`: casos de PT, EN, legenda PT com áudio EN, outro idioma, desconhecido, PT vencendo EN, EN preenchendo qualidade, uma opção por qualidade, escolha das confirmações por qualidade e 429.
2. `node build.js therarbg`: pacotes base, `gdrive` e `prism` gerados sem erro.
3. `npm run lint` e `npm test` sem falhas novas.
4. `npm run test:online -- --provider therarbg --record`: rodada de cinco filmes e cinco séries; registrar identidade, streams, falhas e status.
5. Limitação: a rodada comprova resolução do pacote no Node, não reprodução P2P nem cobertura do acervo.
6. **Resultado em 23/11/2026.** `node --test test/therarbg.test.js` passou com 25 casos; `npm run lint` e `npm test` passaram com 2101 casos. `npm run build:min` e `npm run test:online -- --provider therarbg --record` no pacote `prism/all/all/all` resultaram em `movie 3/5`, `tv 1/5` e status `🟢 Estável`; a verificação pontual do TMDB `299534` devolveu 4K/1080p `Dublado` e Desconhecida `Gringo`, e a do TMDB `1184918` devolveu 4K/Desconhecida `Gringo` e 1080p `Legendado (Não PT-BR?)`, comprovando a saída em inglês sem release com termo PT.

## Open Questions

1. O app aceita `contentLanguage` com `"en"` na prática? O campo já foi proposto no Torrentio com o mesmo risco; a resposta não muda o código desta change e pode ser verificada em uso.
