# Proposal

## Why

A verificação registrada em `providers.md` é um retrato da última rodada registrada. Com o tempo, mudanças nas fontes podem invalidar os pacotes publicados ou comprometer a resolução de conteúdo antes de o mantenedor perceber.

## What Changes

1. Criar `providers-health.js`, uma aplicação HTTP para Plesk que percorre os provedores ativos, um por requisição recebida.
2. Declarar um caso de referência por provedor com `@healthCheck` no JSDoc de `getStreams` em `src/<id>/index.js`. O mantenedor registra um caso que já retornou stream válido no pacote `prism/all/all/all`.
3. Executar uma única tentativa para o caso declarado, no pacote Prism da mesma revisão do `index.js`. Persistir a rotação e avisar pelo canal `NTFY_CHANNEL` quando o caso falhar, com supressão de alertas já confirmados.
4. Documentar a configuração no Plesk e o acionamento periódico por requisição HTTP.

## Capabilities

### New Capabilities

1. `provider-health-monitor` — execução recorrente de casos de referência, retomada após reinício e notificação de falhas.

### Modified Capabilities

## Impact

1. Novo ponto de entrada HTTP em `providers-health.js` e compartilhamento do fluxo de verificação com o runner em `test/online/`.
2. Implantação no Plesk para Linux com Node.js, diretório local persistente, acesso às fontes e ao ntfy e configuração de `TMDB_API_KEY` para os provedores que a usam.
3. Convenção de anotação nos provedores e no template. A verificação online completa segue como evidência do status público em `providers.md`.
