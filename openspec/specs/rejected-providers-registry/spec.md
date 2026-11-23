# rejected-providers-registry Specification

## Purpose
Registra fontes investigadas e rejeitadas para publicação, com estrutura padronizada de data, categoria, motivo, evidência e critério de reavaliação.

## Requirements

### Requirement: Estrutura e colunas da tabela resumo

O arquivo `rejected-providers.md` SHALL iniciar com a tabela resumo contendo exatamente as colunas `Provedor`, `ID`, `Categoria`, `Motivo resumido` e `Data`. Cada linha SHALL identificar um `ID` único em kebab-case, um link para sua seção e a data no formato `AAAA-MM-DD`.

#### Scenario: Tabela válida e formatada

- **WHEN** `rejected-providers.md` lista entradas na tabela resumo
- **THEN** todas as colunas obrigatórias estão presentes, sem IDs repetidos e com data `AAAA-MM-DD`.

#### Scenario: Data fora do padrão

- **WHEN** uma linha da tabela informa data diferente de `AAAA-MM-DD`
- **THEN** a validação do catálogo rejeita o documento.

### Requirement: Categorias fechadas e seções correspondentes

Cada entrada na tabela SHALL usar uma das categorias `Bloqueio anti-bot`, `Autenticação ou chave`, `Execução incompatível`, `Sem mídia utilizável` ou `Escopo ou duplicidade` e SHALL ter uma seção `## <Provedor>` correspondente com lista numerada contendo os seis campos obrigatórios.

#### Scenario: Seção completa em sincronia com a tabela

- **WHEN** uma linha aponta para `## TorrentFilmesX`
- **THEN** a seção existe na mesma ordem ou correspondência única, repete data e categoria da tabela e traz todos os seis campos obrigatórios.

#### Scenario: Categoria desconhecida ou seção ausente

- **WHEN** uma entrada usa categoria fora da lista ou não possui seção correspondente
- **THEN** a validação falha explicitando a divergência.

### Requirement: Separação do manifest publicado

Nenhum `ID` listado em `rejected-providers.md` SHALL estar presente em `manifest.json`. O repositório SHALL NOT manter provedores desativados: todo provedor do manifest SHALL ter `enabled: true`, e o provedor inviável SHALL sair do manifest e entrar na lista de rejeitados.

#### Scenario: Conflito com o manifest

- **WHEN** um `ID` de `manifest.json` também aparece em `rejected-providers.md`
- **THEN** a validação aponta o conflito de estado.

#### Scenario: Provedor desativado no manifest

- **WHEN** uma entrada de `manifest.json` declara `enabled: false`
- **THEN** a validação do manifest falha e exige a remoção do provedor.

### Requirement: Sanitização do registro público

O documento `rejected-providers.md` SHALL NOT conter credenciais, tokens, cookies, URLs com parâmetros de autenticação, links `magnet:?` nem hashes SHA-256 de 64 caracteres.

#### Scenario: Informação sensível bloqueada

- **WHEN** uma seção ou resumo contém `token=` ou link `magnet:?`
- **THEN** a validação rejeita o documento antes de publicar.

### Requirement: Registro do AnimeTR por escopo

O catálogo `rejected-providers.md` SHALL conter a entrada `animetr` na categoria `Escopo ou duplicidade`, registrando que `animetr.co` publica anime e donghua apenas com legendas e dublagem em turco, fora do escopo PT-BR do repositório.

#### Scenario: Entrada completa na tabela e na seção

- **WHEN** `rejected-providers.md` é lido
- **THEN** a tabela resumo tem a linha do `animetr` com data `2026-11-19` e a seção `## AnimeTR` traz os seis campos obrigatórios, com `Domínios investigados` citando `animetr.co` e `asyaanimeleri.pw`.

#### Scenario: Fonte fora do manifest

- **WHEN** a entrada `animetr` é comparada com `manifest.json` e `providers.md`
- **THEN** o ID não aparece em nenhum dos dois e nenhum provedor é publicado.

#### Scenario: Critério de reavaliação documentado

- **WHEN** a seção `## AnimeTR` é lida
- **THEN** o critério exige áudio ou legenda em português do Brasil na fonte e uma nova proposta OpenSpec para reabrir a avaliação.

#### Scenario: Registro sanitizado

- **WHEN** a seção é validada
- **THEN** ela não contém token, cookie, credencial, URL assinada de mídia, link `magnet:?` nem hash SHA-256.

### Requirement: Registro do VidSrc por execução incompatível

O catálogo `rejected-providers.md` SHALL conter a entrada `vidsrc` na categoria `Execução incompatível`, registrando que `vidsrc.sh` entrega as URLs de mídia cifradas e depende de WebAssembly para decifrá-las, recurso indisponível no runtime QuickJS do app.

#### Scenario: Entrada completa na tabela e na seção

- **WHEN** `rejected-providers.md` é lido
- **THEN** a tabela resumo tem a linha do `vidsrc` com data `2026-11-23` e a seção `## VidSrc` traz os seis campos obrigatórios, com `Domínios investigados` citando `vidsrc.sh` e `data.vidsrc.sh`.

#### Scenario: Fonte fora do manifest

- **WHEN** a entrada `vidsrc` é comparada com `manifest.json` e `providers.md`
- **THEN** o ID não aparece em nenhum dos dois e nenhum provedor é publicado.

#### Scenario: Critério de reavaliação documentado

- **WHEN** a seção `## VidSrc` é lida
- **THEN** o critério exige URLs de mídia em texto claro ou suporte a WebAssembly no runtime do app, legendas em português do Brasil verificáveis e uma nova proposta OpenSpec para reabrir a avaliação.

#### Scenario: Registro sanitizado

- **WHEN** a seção é validada
- **THEN** ela não contém token, cookie, credencial, URL assinada de mídia, link `magnet:?` nem hash SHA-256.

### Requirement: Remoção de provedor inviável

O provedor publicado que se tornar inviável SHALL ser removido do repositório e registrado em `rejected-providers.md` na mesma mudança. O campo `Evidência e referência` da sua seção SHALL conter `Removido após o commit` seguido, entre crases, do hash curto (7 a 40 caracteres hexadecimais) do último commit que ainda contém o provedor.

#### Scenario: Provedor passa a exigir conta

- **WHEN** a fonte de um provedor publicado passa a exigir usuário e senha
- **THEN** o provedor sai do manifest, do código, dos testes e de `providers.md`, e a seção em `rejected-providers.md` usa a categoria `Autenticação ou chave` e cita `Removido após o commit` com o hash.

#### Scenario: Referência de commit malformada

- **WHEN** uma seção cita `Removido após o commit` sem hash entre crases ou com hash fora de 7 a 40 caracteres hexadecimais
- **THEN** a validação do catálogo rejeita o documento.

#### Scenario: Recuperação pelo histórico

- **WHEN** um agente consulta a seção de um provedor removido
- **THEN** o hash citado identifica um commit em que o manifest de origem da época (`src/manifest.json` ou, antes da mudança de local, `manifest.json`) ainda lista o `ID` do provedor.

### Requirement: Registro direto de fonte nova rejeitada

A investigação de fonte nova, sem change OpenSpec anterior, que termina em rejeição SHALL ser registrada por edição direta de `rejected-providers.md`, sem proposta nem requisito próprio na spec. A evidência SHALL ficar no campo `Evidência e referência`. A investigação dentro de uma change existente e a remoção de provedor publicado SHALL continuar registradas em change.

#### Scenario: Fonte nova rejeitada sem change

- **WHEN** a investigação de uma fonte que nunca teve change nem código termina em rejeição
- **THEN** só `rejected-providers.md` muda, em commit `docs(rejected-providers): registra rejeição do <Provedor>` sem a linha `OpenSpec:`.

#### Scenario: Entrada sem change validada

- **WHEN** uma seção registra a evidência sem citar change OpenSpec
- **THEN** a validação do catálogo aceita a entrada com as mesmas regras de tabela, categoria, campos e sanitização.

#### Scenario: Rejeição dentro de change existente

- **WHEN** a fonte é rejeitada durante uma change já aberta
- **THEN** o registro entra nessa change, com a evidência no `design.md` dela.

#### Scenario: Provedor publicado inviável

- **WHEN** a fonte rejeitada corresponde a um provedor do manifest
- **THEN** a remoção exige uma change OpenSpec e a referência `Removido após o commit`.

### Requirement: Registro do RedeFlix por bloqueio anti-bot

O catálogo `rejected-providers.md` SHALL conter a entrada `redeflix` na categoria `Bloqueio anti-bot`, registrando que as rotas de player `/filme` e `/serie` respondem com desafio Cloudflare Turnstile e que a API documentada exige usuário e senha.

#### Scenario: Entrada completa na tabela e na seção

- **WHEN** `rejected-providers.md` é lido
- **THEN** a tabela resumo tem a linha do `redeflix` e a seção `## RedeFlix` traz os seis campos obrigatórios e a referência `Removido após o commit`.

#### Scenario: Fonte fora do manifest

- **WHEN** a entrada `redeflix` é comparada com `manifest.json` e `providers.md`
- **THEN** o ID não aparece em nenhum dos dois.

#### Scenario: Critério de reavaliação documentado

- **WHEN** a seção `## RedeFlix` é lida
- **THEN** o critério exige rota de player pública sem desafio anti-bot, sem conta e sem chave, e uma nova proposta OpenSpec.

### Requirement: Registro do Donghua No Sekai por falta de mídia

O catálogo `rejected-providers.md` SHALL conter a entrada `donghuanosekai` na categoria `Sem mídia utilizável`, registrando que a origem `donghuanosekai.com` respondeu HTTP 522 de forma persistente nas rotas de busca e de ficha.

#### Scenario: Entrada completa na tabela e na seção

- **WHEN** `rejected-providers.md` é lido
- **THEN** a tabela resumo tem a linha do `donghuanosekai` e a seção `## Donghua No Sekai` traz os seis campos obrigatórios e a referência `Removido após o commit`.

#### Scenario: Fonte fora do manifest

- **WHEN** a entrada `donghuanosekai` é comparada com `manifest.json` e `providers.md`
- **THEN** o ID não aparece em nenhum dos dois.

#### Scenario: Critério de reavaliação documentado

- **WHEN** a seção `## Donghua No Sekai` é lida
- **THEN** o critério exige que a origem volte a responder com busca e players utilizáveis e uma nova proposta OpenSpec, que pode partir do código no commit citado.

### Requirement: Referência de commit do Raflix

A seção `## Raflix` de `rejected-providers.md` SHALL citar `Removido após o commit` com o hash curto do commit anterior à remoção do provedor, mantendo a referência à change arquivada.

#### Scenario: Entrada migrada

- **WHEN** a seção `## Raflix` é lida
- **THEN** o campo `Evidência e referência` cita `Removido após o commit` com o hash `30287515`, último commit cujo `manifest.json` contém o `raflix`.
