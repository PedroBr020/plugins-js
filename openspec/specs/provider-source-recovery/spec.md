# provider-source-recovery Specification

## Purpose
Classificar e resolver, em um único ciclo, provedores publicados que estão sem caso de referência de saúde, com recuperação comprovada ou retirada explícita do catálogo.

## Requirements

### Requirement: Decisão única por provedor sem referência

Todo provedor do manifest sem tag `@healthCheck` SHALL terminar o ciclo classificado como `recuperado` ou `rejeitado`, com a decisão e a evidência registradas. Nenhum provedor SHALL permanecer sem referência e sem decisão.

#### Scenario: Provedor recuperado

- **WHEN** a fonte devolve um caso positivo e a tag `@healthCheck` é adicionada
- **THEN** o provedor é classificado como `recuperado`.

#### Scenario: Provedor sem fonte utilizável

- **WHEN** as verificações diretas não encontram um caso positivo
- **THEN** o provedor é classificado como `rejeitado`.

#### Scenario: Ciclo com provedor indeterminado

- **WHEN** o ciclo termina com um provedor sem referência e sem decisão registrada
- **THEN** a change não pode ser arquivada.

### Requirement: Recuperação somente com evidência online

A tag `@healthCheck` SHALL ser declarada somente após uma execução online positiva no pacote `prism/all/all/all`. Fixtures, testes offline e streams fora do contrato SHALL NOT servir como evidência.

#### Scenario: Caso positivo no pacote

- **WHEN** o pacote devolve ao menos um stream compatível para o caso escolhido
- **THEN** a tag é adicionada e o caso é registrado.

#### Scenario: Caso sem stream válido

- **WHEN** o caso devolve zero streams compatíveis, excede o prazo ou o pacote é inválido
- **THEN** nenhuma tag é adicionada e o provedor segue sem referência ou é rejeitado.

#### Scenario: Falha transitória da fonte

- **WHEN** a fonte responde 429, 5xx ou outra falha transitória
- **THEN** o ciclo pode repetir a tentativa; sem caso positivo, o impedimento é registrado.

### Requirement: Atualização da integração quando a fonte mudou

Quando a fonte continuar pública e utilizável, o provedor SHALL ser atualizado para a interface atual, preservando o contrato de streams do app e cobrindo a nova resposta com fixtures e testes. O fluxo antigo SHALL NOT ser mantido em paralelo sem evidência.

#### Scenario: Interface pública mudou

- **WHEN** método, caminho ou formato de resposta da fonte mudou
- **THEN** o provedor passa a usar a interface atual e os testes cobrem a nova resposta.

#### Scenario: Host de busca mudou

- **WHEN** o host configurado está limitado ou fora do ar e outro host público devolve o mesmo esquema
- **THEN** o provedor passa a usar o host que responde.

#### Scenario: Fonte sem mídia

- **WHEN** nenhuma interface pública devolve mídia utilizável
- **THEN** o provedor não inventa fallback e é classificado como `rejeitado`.

### Requirement: Rejeição registrada

Provedor sem fonte utilizável SHALL ser removido do repositório e registrado em `rejected-providers.md`, com categoria, motivo, data, critério de reavaliação e a referência `Removido após o commit`. `providers.md` SHALL refletir a remoção.

#### Scenario: Provedor desativado

- **WHEN** a fonte segue indisponível ao fim do ciclo, mesmo que possa voltar
- **THEN** nenhuma entrada fica com `enabled: false`: a entrada sai do manifest e é registrada em `rejected-providers.md`, com critério de reavaliação que descreve a volta da origem.

#### Scenario: Provedor rejeitado

- **WHEN** a fonte está morta, bloqueada por anti-bot ou exige conta ou chave
- **THEN** a entrada sai do manifest e é registrada em `rejected-providers.md`.

#### Scenario: Registry sem conflito

- **WHEN** um ID está em `rejected-providers.md`
- **THEN** ele não aparece em `src/manifest.json`.

### Requirement: Status público preservado

O caso de referência SHALL NOT alterar o status de `providers.md`. Somente a verificação online completa de cinco títulos por tipo SHALL alterar o status.

#### Scenario: Caso de referência passa

- **WHEN** o caso único passa
- **THEN** o status permanece o da última verificação completa registrada.

#### Scenario: Caso de referência falha

- **WHEN** o caso único falha
- **THEN** o status não é rebaixado pelo caso isolado; a verificação completa decide.

#### Scenario: Rodada completa com registro

- **WHEN** a verificação completa roda com `--record`
- **THEN** `providers.md` é atualizado conforme as regras de status existentes.

### Requirement: Diagnóstico sanitizado

Relatórios, specs, design e logs do ciclo SHALL NOT conter credenciais, cookies, tokens, URLs de mídia assinadas, links magnet ou o canal do ntfy.

#### Scenario: Erro com URL de mídia

- **WHEN** a fonte devolve erro contendo URL assinada ou token
- **THEN** o motivo registrado é sanitizado.

#### Scenario: Registro de rejeição

- **WHEN** um provedor é registrado como rejeitado
- **THEN** o registro não inclui segredo, URL de mídia nem hash SHA-256; o hash de commit da referência `Removido após o commit` é permitido.
