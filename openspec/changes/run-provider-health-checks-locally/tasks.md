# Tasks

## 1. Rodada manual de saúde

- [ ] 1.1 Adicionar `test/online/health.mjs` e o script `test:health` em `package.json`. Reusar a leitura das tags e a execução dos casos com o pacote Prism. Com casos controlados, verificar ordem por ID, descarte de entradas desativadas, ausência de sobreposição, uma tentativa por referência e continuidade após estados diferentes de `Passou`.
- [ ] 1.2 Exibir início, resultado, duração monotônica, motivo sanitizado e totais. Testar com relógio e verificador controlados que a saída aparece antes de iniciar o próximo provedor, que os quatro estados e códigos de saída estão corretos e que o terminal omite credenciais, cookies, URLs assinadas e magnets. Cobrir timeout, rodada vazia e erro na leitura do manifest.
- [ ] 1.3 Atualizar `README.md`, `AGENTS.md`, `docs/tests.md` e `test/README.md`. Conferir que descrevem o comando, o build prévio, a chave TMDB quando necessária, os códigos de saída e o registro de evidência pública pelo fluxo amostral.

## 2. Retirada do serviço periódico

- [ ] 2.1 Remover `providers-health.js`, `lib/health/`, `test/providers-health.test.js`, `test/health-state.test.js` e `test/health-alerts.test.js`. Ajustar o lint à estrutura resultante e verificar que os testes de referência, cobertura das tags e servidor local ainda passam.
- [ ] 2.2 Remover `docs/providers-health.md` e suas referências, atualizar a estrutura e a seção de verificação em `docs/arch.md` e registrar a desativação do agendamento e da aplicação no Plesk no guia de migração da mudança. Conferir a documentação ativa com uma busca por referências ao serviço removido.

## 3. Verificação integrada

- [ ] 3.1 Rodar `npm run lint`, `npm test` e `npm run build:min`. Conferir o pacote de referência, o funcionamento do fluxo amostral nos testes existentes e a ausência de alterações em `providers.md` na rodada de saúde.
- [ ] 3.2 Executar `npm run test:health` na máquina do mantenedor com rede real e `TMDB_API_KEY` do ambiente quando exigida. Conferir a sequência de início e conclusão, os tempos e os totais no terminal. Registrar a validação e eventuais impedimentos no design da mudança.

## Workflow follow-up

1. Sincronizar o delta e atualizar o `Purpose` de `provider-health-monitor` para descrever a rodada manual sequencial. Arquivar após validar os cenários ou declarar explicitamente as verificações pendentes.
