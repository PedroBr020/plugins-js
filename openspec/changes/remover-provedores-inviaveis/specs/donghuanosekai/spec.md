# Spec Delta

## REMOVED Requirements

### Requirement: Entrada e busca HTML

**Reason**: O provedor Donghua No Sekai foi removido do repositório porque a origem respondeu HTTP 522 de forma persistente.

**Migration**: Nenhuma. O registro e o critério de reavaliação ficam em `rejected-providers.md`; o código pode ser recuperado no commit citado em `Removido após o commit`.

### Requirement: Termos de busca

**Reason**: A montagem de termos existia apenas para a busca do Donghua No Sekai, removida nesta mudança.

**Migration**: Nenhuma. Os demais provedores mantêm as próprias regras de busca.

### Requirement: Confirmação de identidade

**Reason**: A confirmação de identidade era específica das fichas do Donghua No Sekai.

**Migration**: Nenhuma. Cada provedor restante mantém a própria confirmação de identidade.

### Requirement: Seleção de temporada

**Reason**: A seleção de temporada dependia dos marcadores publicados pelo Donghua No Sekai.

**Migration**: Nenhuma. Os demais provedores mantêm as próprias regras de temporada.

### Requirement: Seleção de episódio

**Reason**: A seleção de episódio dependia da lista de episódios do Donghua No Sekai.

**Migration**: Nenhuma. Os demais provedores mantêm as próprias regras de episódio.

### Requirement: Filme e coleção de filme

**Reason**: O tratamento de filmes e coleções era específico das fichas do Donghua No Sekai.

**Migration**: Nenhuma. Filmes de donghua continuam a cargo dos demais provedores publicados.

### Requirement: Resolução dos players

**Reason**: A resolução dos players DNSK e Blogger era delimitada pela cadeia do Donghua No Sekai, removida nesta mudança.

**Migration**: Nenhuma. O bloco `blogger-video` permanece disponível para os demais provedores.

### Requirement: Montagem dos streams

**Reason**: O contrato descrevia exclusivamente os streams do Donghua No Sekai.

**Migration**: Nenhuma. O contrato global dos streams permanece em `docs/arch.md` e nas specs dos demais provedores.

### Requirement: Erros e isolamento

**Reason**: O tratamento de erros e isolamento era delimitado pela cadeia do Donghua No Sekai, que deixou de existir.

**Migration**: Nenhuma. Cada provedor restante mantém o próprio contrato de ausência e de falha.
