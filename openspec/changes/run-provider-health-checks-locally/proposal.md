# Proposal

## Why

As checagens do serviço Node no Plesk estão falhando, com suspeita de bloqueio do IP do datacenter. A execução manual permite verificar todos os provedores a partir da rede do mantenedor e acompanhar no terminal quanto tempo cada tentativa levou.

## What Changes

1. Adicionar `npm run test:health` para executar em sequência o mesmo caso fixo `@healthCheck` que o monitor usa hoje, uma vez para cada provedor ativo.
2. Mostrar o início e a conclusão de cada provedor no terminal, com o tempo decorrido e o motivo sanitizado em caso de falha. Prosseguir após falha, erro operacional ou ausência de referência.
3. **BREAKING** Retirar o serviço HTTP do Plesk, a rotação em SQLite e os alertas via ntfy. O comando npm passa a ser a entrada da checagem de saúde.

## Capabilities

### New Capabilities

### Modified Capabilities

1. `provider-health-monitor` passa de uma tentativa por requisição HTTP para uma rodada manual sequencial com progresso e duração por provedor.

## Impact

1. Inclui um script em `package.json` e um runner sob `test/`, apoiado pela leitura de referência e pela execução em worker já existentes.
2. Remove a entrada `providers-health.js`, os módulos e testes exclusivos do serviço e o guia de implantação no Plesk. Atualiza as instruções do repositório e os comandos de teste.
3. Preserva as tags `@healthCheck`, os pacotes Prism e o fluxo de evidência pública de `npm run test:online -- --provider <id>` com `--record`.
