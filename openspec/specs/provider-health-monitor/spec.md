# provider-health-monitor Specification

## Purpose
Detectar quando um pacote publicado deixa de resolver um título de referência definido pelo mantenedor, com verificações periódicas e continuidade após reinício.

## Requirements

### Requirement: Disparo por requisição HTTP

Cada requisição em qualquer caminho SHALL selecionar o próximo provedor ativo para, no máximo, uma tentativa do caso de referência. O serviço SHALL serializar as verificações, inclusive entre processos, e responder com o resultado da tentativa, a ausência de referência ou um erro operacional.

#### Scenario: Dois caminhos acionam a rotação

1. **WHEN** chegam requisições para `/` e `/qualquer-caminho` com dois provedores ativos
2. **THEN** cada requisição concluída corresponde a uma tentativa de um provedor diferente, sem sobreposição das verificações.

#### Scenario: Aplicação ociosa

1. **WHEN** nenhuma requisição chega ao serviço
2. **THEN** nenhuma verificação é iniciada.

#### Scenario: Catálogo sem provedores ativos

1. **WHEN** chega uma requisição e todos os provedores estão desativados
2. **THEN** o serviço responde HTTP 204 e nenhum pacote é executado.

### Requirement: Rotação persistente dos provedores ativos

O serviço SHALL percorrer os IDs ativos do manifest em ordem lexicográfica, voltando ao primeiro após o último. A posição SHALL ser persistida em disco local ao concluir o atendimento do provedor e retomada após reinício, inclusive se o ID anterior tiver sido removido. Provedores com `enabled: false` SHALL ser ignorados.

#### Scenario: Reinício entre tentativas

1. **WHEN** o serviço conclui a tentativa de `fonte-a`, o processo é encerrado e chega outra requisição após a retomada
2. **THEN** a nova tentativa usa o primeiro ID ativo após `fonte-a`.

#### Scenario: Remoção do último provedor do estado

1. **WHEN** o último ID salvo é `fonte-b`, que saiu do manifest, e os IDs ativos são `fonte-a` e `fonte-c`
2. **THEN** o serviço tenta `fonte-c` e, na requisição seguinte, volta a `fonte-a`.

#### Scenario: Processo interrompido durante a verificação

1. **WHEN** o processo é encerrado antes de concluir e persistir a tentativa
2. **THEN** a próxima requisição retoma a partir da última posição confirmada.

### Requirement: Declaração do caso de referência

O provedor com referência SHALL declarar uma única tag `@healthCheck` no JSDoc de `getStreams` em `src/<id>/index.js`, após resolução online no pacote Prism. A tag SHALL informar `movie <tmdbId>` ou `tv <tmdbId> <temporada> <episódio>`, com valores numéricos inteiros positivos e tipo presente no manifest do provedor.

#### Scenario: Referência declarada para série

1. **WHEN** o JSDoc de `getStreams` contém `@healthCheck tv 46260 1 1` e o manifest suporta `tv`
2. **THEN** o serviço usa o ID `46260`, a temporada `1` e o episódio `1`.

#### Scenario: Provedor sem tag

1. **WHEN** o provedor selecionado tem `index.js` e o JSDoc de `getStreams` não tem `@healthCheck`
2. **THEN** o serviço informa `Sem referência`, avança a rotação e encerra a requisição sem executar pacote nem enviar alerta.

#### Scenario: Tag inválida

1. **WHEN** o JSDoc contém tags duplicadas, argumentos malformados ou um tipo fora do manifest
2. **THEN** o serviço informa erro de configuração, avança a rotação e preserva o estado anterior do alerta.

### Requirement: Execução de um caso no pacote implantado

O serviço SHALL executar uma única chamada para o caso anotado no pacote implantado de `prism/all/all/all` da mesma revisão, usando o ID da variante e `TMDB_API_KEY` do ambiente quando necessária. O caso SHALL passar quando retornar ao menos um stream compatível com o contrato. A tentativa SHALL preservar `providers.md`.

#### Scenario: Provedor com dois tipos

1. **WHEN** o provedor declara `movie` e `tv` e a tag referencia um filme
2. **THEN** a execução chama `getStreams` uma vez para aquele filme e passa `null` para temporada e episódio.

#### Scenario: Evidência pública após a execução

1. **WHEN** o caso passa ou falha
2. **THEN** a resposta informa o resultado do caso e a linha em `providers.md` mantém os resultados e a data da última rodada registrada.

### Requirement: Falhas do caso e erros operacionais

O serviço SHALL registrar falha do caso quando o pacote implantado for inválido, a execução atingir o limite do caso ou nenhum stream válido for retornado. Erros de configuração ou de implantação que impeçam avaliar o caso SHALL ser informados separadamente e SHALL preservar o estado anterior de notificações.

#### Scenario: Título sem resolução

1. **WHEN** a fonte passa a devolver zero streams válidos para o título anotado
2. **THEN** a tentativa falha e o serviço registra que o caso de referência deixou de resolver.

#### Scenario: Pacote presente com contrato inválido

1. **WHEN** o pacote implantado existe, mas não exporta `getStreams`
2. **THEN** o serviço registra falha do caso com diagnóstico sanitizado.

#### Scenario: Erro operacional impede a avaliação

1. **WHEN** faltam o pacote, o `index.js` ou uma chave TMDB exigida pelo caso
2. **THEN** o serviço informa erro operacional e avança a rotação sem abrir nem encerrar um alerta.

### Requirement: Notificação de falha do caso

Diante da primeira falha do caso, o serviço SHALL publicar no ntfy usando `NTFY_CHANNEL` e incluir o ID do provedor, as coordenadas do caso, o motivo sanitizado e o horário. O serviço SHALL suprimir repetições confirmadas enquanto a mesma referência falhar. Sucesso ou substituição da referência SHALL encerrar a ocorrência anterior.

#### Scenario: Falha permanece após reinício

1. **WHEN** um alerta foi confirmado e o mesmo caso volta a falhar depois que o serviço reinicia
2. **THEN** nenhum novo alerta é enviado para essa ocorrência.

#### Scenario: Caso volta a resolver

1. **WHEN** o mesmo caso passa e volta a falhar em um giro posterior
2. **THEN** o sucesso encerra a ocorrência sem disparo e a próxima falha gera um novo alerta.

#### Scenario: Referência substituída

1. **WHEN** uma implantação troca a tag por outro caso e o novo caso falha
2. **THEN** a falha gera um novo alerta identificado pelo novo caso.

### Requirement: Retomada de notificação pendente

O serviço SHALL persistir o alerta antes do envio e confirmar a entrega após resposta de sucesso do ntfy. Uma tentativa malsucedida SHALL preservar a pendência sem impedir o avanço da rotação. A próxima verificação desse provedor SHALL tentar novamente se o mesmo caso ainda falhar.

#### Scenario: Resposta de erro do ntfy

1. **WHEN** o ntfy devolve HTTP 503 para um novo alerta e o processo é reiniciado
2. **THEN** a rotação continua e o envio volta a ser tentado quando o mesmo caso falhar novamente.

#### Scenario: Caso passa antes da nova tentativa de envio

1. **WHEN** uma notificação está pendente e a verificação seguinte do caso retorna um stream válido
2. **THEN** o serviço encerra a pendência sem enviar o alerta antigo.

### Requirement: Resposta operacional sanitizada

O serviço SHALL restringir respostas, logs operacionais, dados persistidos e notificações a dados sanitizados. O serviço SHALL manter o estado persistente fora da área servida por HTTP.

#### Scenario: Falha com dados sensíveis

1. **WHEN** o pacote registra erro que inclui credencial, URL de mídia assinada ou cookie
2. **THEN** o dado sensível não aparece na resposta HTTP, nos logs, na persistência nem no alerta.
