# Design

## Context

1. `providers-health.js` recebe qualquer caminho HTTP. `lib/health/service.js` usa a rotação de `lib/health/state.js` e entrega alertas por `lib/health/alerts.js`. O resultado da tentativa vem de `test/online/lib/reference.mjs`.
2. `readHealthCheck` lê o JSDoc de `getStreams`. `runHealthCheck` carrega a variante Prism, chama o worker isolado com as coordenadas anotadas e distingue retorno válido, falha do caso e erro operacional. `test/online-reference.test.js` valida esse contrato.
3. `test/online/run.mjs` usa os mesmos componentes de carregamento e execução para a verificação amostral que gera a evidência pública. Esse fluxo continua sendo acionado com `npm run test:online -- --provider <id>`.

## Goals / Non-Goals

1. Manter a infraestrutura da checagem manual sob `test/` e reaproveitar o contrato de referência existente.
2. Restringir o efeito da rodada de saúde à saída no terminal e ao código de saída. A publicação de evidência continua pelo fluxo de registro da rodada amostral.

## Decisions

1. **Entrada dedicada.** Criar `test/online/health.mjs` e expor o runner como `npm run test:health`. A entrada usa `readManifestSource` e a elegibilidade do monitor atual, com IDs únicos em ordem lexicográfica e exclusão explícita de `enabled: false`. Um laço sequencial aguarda o resultado final de cada caso antes de avançar.
2. **Mesma tentativa.** Chamar `readHealthCheck` e `runHealthCheck` para cada entrada elegível e usar `readTmdbApiKey` para ler o ambiente. O worker conserva o limite externo padrão de 120 segundos. Pacote presente mas inválido, tempo esgotado e ausência de stream válido contam como `Falhou`. Tag inválida, pacote ausente ou chave exigida mas ausente contam como `Erro operacional`. A ausência de tag mantém `Sem referência`.
3. **Saída incremental.** Usar linhas de texto comuns, inclusive com stdout redirecionado. Escrever o ID antes da preparação de cada provedor e usar um relógio monotônico para medir da leitura da referência até o resultado devolvido pelo verificador. Escrever a conclusão antes de avançar. Para o resumo final, acumular totais, tempos sem arredondamento e nomes dos provedores com erro. Um erro na leitura do manifest de origem encerra a preparação com diagnóstico sanitizado e código `1`.
4. **Diagnósticos.** Reaproveitar `sanitizeText` na fronteira com o terminal e exibir somente estado, tempo e motivo sanitizado. Os testes devem verificar o resultado final visível, incluindo links magnet no formato `magnet:?`, URLs assinadas e credenciais, e fechar lacunas de saneamento que alcancem esse caminho.
5. **Retirada do serviço.** Remover a entrada HTTP, os três módulos exclusivos de `lib/health/` e os testes de aplicação, estado e alertas. O runner preserva o teste de cobertura das tags e os testes de referência. O perfil Node do lint acompanha a retirada de `lib/`. O servidor local de manifests e pacotes continua em `test/server.js`.

## Risks / Trade-offs

1. Uma fonte lenta pode ocupar até o limite de cada caso. A linha de início identifica o provedor em curso e a linha de conclusão mostra o tempo efetivo, mesmo quando o caso expira.
2. Uma rodada depende da conectividade da máquina que executa o comando e do pacote local. O diagnóstico separa problemas de configuração das falhas do caso e a documentação orienta gerar o pacote antes de rodar.

## Migration Plan

1. Gerar os pacotes com `npm run build:min`, disponibilizar `TMDB_API_KEY` no ambiente quando necessária e executar `npm run test:health` no terminal do mantenedor.
2. Desativar a tarefa agendada e a aplicação Node do monitor no Plesk caso ainda estejam ativas. O comando dispensa os dados de rotação e as configurações do serviço antigo.

## Validation

1. Em 24/11/2026, `npm run lint`, `npm test` (2.104 testes) e `npm run build:min` concluíram com sucesso.
2. A rodada local com `npm run test:health`, rede real e a chave TMDB do ambiente concluiu as 56 checagens do manifest. A conferência confirmou um início e um resultado com duração por provedor, em ordem de ID, e os totais ao final.
3. Resolveram 54 referências. Duas falharam, AniBunker com HTTP 521 e PobreFlix NixPlay com HTTP 403 na sonda de mídia. O comando continuou após as falhas, terminou com código `1` e preservou o conteúdo de `providers.md`.
4. Os testes offline cobriram os quatro resultados, timeout, ausência de provedores, erro no manifest e sanitização. O tratamento de credenciais entre aspas foi ajustado durante a rodada real e validado na suíte offline.
5. A apresentação final, com posição, emojis, separadores, duração em segundos e resumo de tempos e erros, foi validada offline com `npm run lint` e `npm test` (2.105 testes). A rodada com rede real foi feita antes desses ajustes de saída.
