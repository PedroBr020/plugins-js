# Spec Delta

## MODIFIED Requirements

### Requirement: Separação do manifest publicado

Nenhum `ID` listado em `rejected-providers.md` SHALL estar presente em `manifest.json`. O repositório SHALL NOT manter provedores desativados: todo provedor do manifest SHALL ter `enabled: true`, e o provedor inviável SHALL sair do manifest e entrar na lista de rejeitados.

#### Scenario: Conflito com o manifest

- **WHEN** um `ID` de `manifest.json` também aparece em `rejected-providers.md`
- **THEN** a validação aponta o conflito de estado.

#### Scenario: Provedor desativado no manifest

- **WHEN** uma entrada de `manifest.json` declara `enabled: false`
- **THEN** a validação do manifest falha e exige a remoção do provedor.

## ADDED Requirements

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
