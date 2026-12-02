# Proposal

## Why

O repositório original de nathanael540 foi removido em 28/11/2026. Os forks públicos preservaram o código e o histórico, mas o repositório apagado deixou de servir os manifests de instalação: as URLs absolutas do campo `filename` apontavam para um repositório inexistente, e o Nuvio não baixava nenhum pacote ao instalar uma combinação da matriz.

## What Changes

1. Publicar o repositório em `PedroBr020/plugins-js` e apontar a origem pública dos manifests para `https://raw.githubusercontent.com/PedroBr020/plugins-js/main`.
2. Regenerar os 168 manifests de variante com a nova origem, sem alterar o conteúdo dos provedores, os IDs, a matriz ou os pacotes publicados.
3. Registrar no README a recuperação, a origem do código e a atribuição ao autor original, mantendo `author: nathanael540` no cadastro dos provedores.

## Capabilities

### New Capabilities

### Modified Capabilities

1. `stream-manifest-filters` passa a exigir uma origem pública única, acessível sem autenticação, nas URLs absolutas de `filename`.

## Impact

1. Altera a constante da origem pública em `build.js` e a cópia dela em `index.html`, além do README.
2. Regenera os 168 manifests de variante da matriz. Os 168 pacotes publicados permanecem byte a byte iguais: o build reproduz os do autor original.
3. Não altera `src/`, os provedores, o campo `author` do cadastro, os manifests da raiz (`/manifest.json`, `/prism/manifest.json`, `/gdrive/manifest.json`) nem as specs de provedores.
4. Não há mudança de contrato do provedor: muda apenas onde o app baixa o manifest e o pacote.
