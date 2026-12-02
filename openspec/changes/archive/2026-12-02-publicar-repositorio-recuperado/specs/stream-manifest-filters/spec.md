# Spec Delta

## ADDED Requirements

### Requirement: Origem pública dos manifests

O repositório SHALL publicar os manifests da matriz e os pacotes de cada formato sob uma origem pública HTTPS acessível sem autenticação. Todas as entradas de `filename` da matriz SHALL usar o mesmo prefixo de origem, e o pacote referenciado SHALL existir nesse caminho.

#### Scenario: Download sem credencial

1. **WHEN** o Nuvio baixa um manifest da matriz e o pacote listado na entrada
2. **THEN** as duas URLs respondem em HTTPS sem credencial, e o pacote é o mesmo arquivo para todas as combinações do formato.

#### Scenario: Origem do repositório removido

1. **WHEN** o repositório que hospeda a matriz é publicado sob um novo dono
2. **THEN** a origem dos manifests e dos pacotes passa a apontar para o novo repositório, e a origem anterior deixa de aparecer no campo `filename`.

## MODIFIED Requirements

### Requirement: Pacotes compartilhados por formato

Cada manifest da matriz SHALL identificar sua combinação no nome e listar os provedores do cadastro fonte. Para um mesmo formato e provedor, todas as entradas SHALL usar a mesma URL absoluta em `filename`, apontando para o pacote compartilhado em `/<formato>/providers/<id-base>.js` sob a origem pública do repositório.

#### Scenario: Mesmo provedor em dois pisos de qualidade

1. **WHEN** os manifests de `/prism/HTTP/720p/pt-br/` e `/prism/HTTP/1080p/pt-br/` listam `seekee`
2. **THEN** ambos apontam para o mesmo pacote em `/prism/providers/seekee.js`.

#### Scenario: Pacote publicado sob a origem pública

1. **WHEN** o build gera os manifests da matriz
2. **THEN** o campo `filename` de cada entrada aponta para o pacote na origem pública do repositório, e o pacote existe nesse caminho.
