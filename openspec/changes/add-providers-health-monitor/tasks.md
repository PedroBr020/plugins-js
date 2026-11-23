# Tasks

## 1. Declaração e execução do caso de referência

- [x] 1.1 Implementar a leitura de `@healthCheck` no JSDoc de `getStreams`. Testar filme, episódio, ausência, duplicata, valores inválidos, tipo incompatível com o manifest e tags em comentários de outras funções.
- [x] 1.2 Reutilizar a execução online de um caso no pacote `prism/all/all/all`. Testar uma única chamada mesmo para provedor com dois tipos, stream válido, retorno vazio, pacote inválido, prazo atingido e erros de configuração. Verificar a preservação da CLI, dos relatórios e de `--record` com as suítes existentes.
- [x] 1.3 Documentar a convenção no `AGENTS.md`, em `docs/arch.md` e no template do provedor. Distinguir em `docs/tests.md` a evidência do teste de referência e a evidência da verificação completa. Confirmar em `test/README.md` os comandos das novas suítes offline.
- [x] 1.4 Anotar um caso por provedor que tenha evidência online positiva aplicável ao pacote implantado. Conferir ID, tipo, temporada e episódio com o relatório correspondente ou uma execução online. Registrar a cobertura inicial e os provedores sem referência no design da change.
- [ ] 1.5 Completar a cobertura de todos os provedores listados em `src/manifest.json`. Para cada provedor ainda sem referência, confirmar online que o pacote `prism/all/all/all` retorna ao menos um stream válido para o ID TMDB escolhido e registrar uma única tag `@healthCheck` no JSDoc de `getStreams` em `src/<id>/index.js`, com temporada e episódio para séries. Conferir a cobertura pelo manifesto. Se algum provedor ficar sem evidência positiva, registrar o impedimento em `design.md` e manter esta tarefa pendente.

## 2. Persistência e HTTP

- [x] 2.1 Implementar a rotação e o estado local com `node:sqlite`. Testar ordem, retorno ao primeiro ID, provedores desativados, ID removido, retomada entre processos e interrupção antes do commit.
- [x] 2.2 Implementar `providers-health.js` como entrada CommonJS com um manipulador HTTP para todos os caminhos. Cobrir dois caminhos distintos, concorrência entre processos, espera esgotada, lista vazia, `Sem referência` com avanço da rotação e erro operacional, usando verificador controlado.
- [x] 2.3 Documentar no `README.md` a entrada do serviço e em `docs/arch.md` sua posição na estrutura Node do projeto. Descrever no guia operacional o runtime confirmado, o diretório de estado, a implantação do fonte junto ao pacote, o agendamento e os prazos HTTP.

## 3. Alertas no ntfy

- [x] 3.1 Implementar validação de `NTFY_CHANNEL`, registro persistente da ocorrência e publicação HTTPS com corpo sanitizado. Testar primeira falha, repetição após reinício, recuperação, nova falha após recuperação e substituição do caso anotado.
- [x] 3.2 Persistir o alerta antes do POST e confirmar após HTTP 2xx. Testar falha e nova tentativa com avanço da rotação, supressão de pendência obsoleta, concorrência de envio e omissão de credenciais, URLs de mídia e canal nos diagnósticos. Documentar configuração e semântica dos alertas no guia operacional.

## 4. Validação integrada

- [x] 4.1 Rodar `npm run lint`, `npm test` e `npm run build:min`. Com o pacote final, verificar online a execução do caso anotado pelo monitor para pelo menos um provedor ativo e registrar a evidência sanitizada no design da change.
- [ ] 4.2 Validar no Plesk alvo o início via Passenger, o limite HTTP efetivo, a sequência após reinício, o diretório persistente e o acionamento por tarefa agendada. Com um tópico de teste autorizado, verificar um envio e sua confirmação no estado local. Registrar no design os resultados e qualquer verificação que ficar fora da rodada.
