# Monitor de saúde

Guia operacional do `providers-health.js`, a aplicação HTTP que verifica um caso de referência por requisição no pacote publicado.

## 1. Runtime e posição na estrutura

1. A aplicação roda em Node.js com `node:sqlite`. No servidor Plesk alvo, o teste SSH confirmou `linux v26.13.1 SQLite OK`; o projeto aceita `^22.22.2 || >=24.15.0`.
2. O Plesk executa o arquivo de entrada via Phusion Passenger. `providers-health.js` é CommonJS e chama `listen()` uma vez; o Passenger intercepta essa chamada. Fora do Passenger, `PORT` define a porta local.
3. A lógica fica em `lib/health/`: `state.js` guarda a rotação em SQLite e `service.js` orquestra a requisição. A leitura da tag `@healthCheck` e a execução de uma tentativa ficam em `test/online/lib/reference.mjs`, reutilizando carregador, worker e classificação da verificação online.
4. O estado é gravado em `providers-health.sqlite` dentro de `PROVIDERS_HEALTH_STATE_DIR`, fora do document root e das pastas substituídas na publicação.

## 2. Variáveis de ambiente

1. `PROVIDERS_HEALTH_STATE_DIR` (obrigatória): diretório persistente e gravável pelo usuário da aplicação, de preferência com caminho absoluto. O SQLite fica em `providers-health.sqlite`.
2. `NTFY_CHANNEL` (obrigatória): nome do tópico no ntfy.sh, com até 64 caracteres entre letras ASCII, números, hífen e sublinhado. O valor não aparece em logs, respostas ou estado.
3. `TMDB_API_KEY` (quando o caso consulta o TMDB): chave fornecida pelo ambiente. A ausência da chave exigida pelo caso é erro operacional, não falha da fonte.
4. `PROVIDERS_HEALTH_CASE_TIMEOUT_MS` (opcional, padrão `120000`): limite externo de uma tentativa.
5. `PROVIDERS_HEALTH_LOCK_WAIT_MS` (opcional, padrão `15000`): espera máxima pela vez na rotação. Se esgotar, a resposta é HTTP 503 e nenhum provedor é reservado.
6. `PROVIDERS_HEALTH_NTFY_TIMEOUT_MS` (opcional, padrão `5000`): limite do POST ao ntfy. Um envio que não termina em 2xx mantém a pendência.
7. `PORT` (opcional, padrão `3000`): usada só fora do Passenger.

## 3. Implantação no Plesk

1. Gere os pacotes com `npm run build:min`.
2. Publique na raiz da aplicação o `providers-health.js`, `lib/`, `test/online/lib/`, `src/`, `prism/`, `build.js`, `package.json` e `package-lock.json` da mesma revisão. O fonte anotado é necessário porque a tag `@healthCheck` não faz parte do bundle minificado.
3. Instale as dependências do lockfile, inclusive as declaradas em `devDependencies` que o harness importa. As dependências não entram no document root.
4. No painel do Plesk para Linux, selecione a versão compatível do Node, defina `providers-health.js` como arquivo de entrada e configure as variáveis da seção 2. Dê acesso de escrita no diretório de estado ao usuário da assinatura.
5. Mantenha a aplicação fora do document root e não sirva o diretório de estado por HTTP.

## 4. Agendamento e prazos

1. Crie uma tarefa agendada no Plesk que faça uma requisição HTTP ao endereço da aplicação. Qualquer caminho aciona a mesma operação.
2. O intervalo deve acomodar a duração máxima observada por rodada, incluindo inicialização do Passenger, espera pela vez, execução do caso e envio ao ntfy.
3. O orçamento HTTP precisa cobrir `PROVIDERS_HEALTH_CASE_TIMEOUT_MS` + `PROVIDERS_HEALTH_LOCK_WAIT_MS` + `PROVIDERS_HEALTH_NTFY_TIMEOUT_MS` + margem. Com os padrões (120 s + 15 s + 5 s), use pelo menos 180 segundos no cliente e nos proxies.
4. No cliente, configure um tempo de espera explícito, por exemplo `curl --max-time 180 --silent --show-error <url>`. No nginx, ajuste `proxy_read_timeout`; no Apache, `ProxyTimeout`.
5. A resposta é HTTP 200 para tentativa concluída, HTTP 204 quando não há provedores ativos e HTTP 503 para erro operacional. Todas incluem `Cache-Control: no-store`.
6. Uma requisição concorrente aguarda a vez de forma assíncrona. Se a espera exceder `PROVIDERS_HEALTH_LOCK_WAIT_MS`, a resposta é 503 sem avançar a rotação.

## 5. Alertas no ntfy

1. A primeira falha do caso abre uma ocorrência pendente, persistida antes do POST, e publica em `https://ntfy.sh/<NTFY_CHANNEL>`. A resposta 2xx confirma a entrega no estado local.
2. Enquanto a mesma referência falhar e a ocorrência estiver confirmada, nenhum novo alerta é enviado. A resposta HTTP continua informando a situação do alerta.
3. Um caso que volta a resolver encerra a ocorrência sem envio. A próxima falha depois disso abre um novo alerta, com novo identificador. A substituição da tag `@healthCheck` também encerra a ocorrência anterior e o novo caso ganha a sua.
4. Se o POST falhar ou expirar, a pendência permanece e é tentada de novo quando o mesmo caso voltar a falhar em um giro posterior. Se o caso passar antes da nova tentativa, a pendência é descartada sem envio.
5. O corpo informa o ID do provedor, as coordenadas do caso, o motivo sanitizado, o horário UTC e o identificador estável do alerta. O canal, credenciais, cookies e URLs de mídia não entram no corpo, nos logs nem nas respostas.
6. O tópico do ntfy.sh é público: use um nome difícil de adivinhar e não reutilize o mesmo tópico em outros serviços. O valor de `NTFY_CHANNEL` fica apenas no painel de variáveis de ambiente.

## 6. Operação e reversão

1. Acompanhe os logs do serviço no Plesk. Mensagens operacionais são sanitizadas e não incluem o canal do ntfy, credenciais, URLs de mídia ou cookies.
2. A rotação e as ocorrências sobrevivem ao reinício do processo. Se o processo cair antes do commit, o SQLite desfaz a transação e a posição anterior é retomada.
3. Para reverter, desabilite a tarefa agendada e a aplicação no Plesk. Preserve `PROVIDERS_HEALTH_STATE_DIR` para retomar a rotação e as ocorrências.
