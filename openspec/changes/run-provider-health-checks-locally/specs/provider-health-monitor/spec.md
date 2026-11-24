# Spec Delta

## ADDED Requirements

### Requirement: Rodada manual sequencial

`npm run test:health` SHALL percorrer os provedores ativos do manifest em ordem lexicográfica de ID, uma vez por rodada. Cada provedor SHALL concluir antes do próximo iniciar, inclusive em caso de falha, erro operacional ou ausência de referência. Cada invocação inicia pelo primeiro ID ativo.

#### Scenario: Ordem e continuidade

1. **WHEN** o manifest contém `fonte-c`, `fonte-a` e `fonte-b` ativos e uma entrada com `enabled: false`, e `fonte-a` falha
2. **THEN** a rodada conclui `fonte-a`, `fonte-b` e `fonte-c` nessa ordem, com uma tentativa de cada referência válida e sem executar a entrada desativada.

#### Scenario: Nova invocação após interrupção

1. **WHEN** uma rodada é interrompida e o mantenedor invoca o comando novamente
2. **THEN** a nova rodada inicia pelo primeiro ID ativo do manifest atual.

### Requirement: Progresso e duração no terminal

O comando SHALL mostrar posição, total e ID no início e no fim de cada provedor. Entre provedores, SHALL exibir uma linha `---`. Antes de iniciar o próximo, SHALL exibir o tempo decorrido em segundos com uma casa decimal e o resultado `Passou`, `Falhou`, `Sem referência` ou `Erro operacional`. Cada estado SHALL ter um emoji e falhas e erros SHALL trazer um motivo sanitizado.

#### Scenario: Resultado visível durante a rodada

1. **WHEN** `fonte-a` resolve um stream compatível enquanto `fonte-b` ainda aguarda sua vez
2. **THEN** o terminal exibe `Passou` e o tempo de `fonte-a`, imprime uma linha `---` e mostra o início de `fonte-b` com sua posição.

#### Scenario: Tentativa que expira

1. **WHEN** um caso atinge o limite externo de espera
2. **THEN** o terminal exibe `Falhou`, o tempo decorrido e o motivo antes de o comando avançar.

### Requirement: Encerramento da rodada

O comando SHALL exibir os totais por resultado e encerrar com código `0` quando todos os provedores ativos passarem, ou `1` se houver falha, ausência de referência ou erro operacional. Se não houver provedores ativos, SHALL informar isso e encerrar com código `0`.

#### Scenario: Rodada com resultado misto

1. **WHEN** um provedor falha e os demais passam
2. **THEN** o comando exibe os totais após a última tentativa e encerra com código `1`.

#### Scenario: Manifest sem provedores ativos

1. **WHEN** o manifest não contém provedores ativos
2. **THEN** o terminal informa que não há provedores ativos e o comando encerra com código `0` sem executar pacotes.

### Requirement: Resumo de tempos e erros

O resumo SHALL exibir a média e até três tempos em cada lista, do mais rápido ao mais lento e do mais lento ao mais rápido. As listas SHALL mostrar nome e duração. Os tempos SHALL ser exibidos em segundos com uma casa decimal. As estatísticas SHALL incluir falhas e erros operacionais e excluir provedores sem referência. O campo de erros SHALL listar apenas os nomes dos provedores que falharam ou tiveram erro operacional.

#### Scenario: Rodada com cinco tempos e um provedor sem referência

1. **WHEN** cinco provedores têm tempos medidos e outro termina com `Sem referência`
2. **THEN** o resumo calcula a média dos cinco tempos, mostra os três menores e os três maiores e omite o provedor sem referência dessas listas.

#### Scenario: Rodada com falha e erro operacional

1. **WHEN** um provedor falha, outro tem erro operacional e os demais passam
2. **THEN** a linha de erros lista os nomes dos dois provedores, sem tempos nem motivos.

## MODIFIED Requirements

### Requirement: Declaração do caso de referência

O provedor com referência SHALL declarar uma única tag `@healthCheck` no JSDoc de `getStreams` em `src/<id>/index.js`, após resolução online no pacote Prism. A tag SHALL informar `movie <tmdbId>` ou `tv <tmdbId> <temporada> <episódio>`, com valores numéricos inteiros positivos e tipo presente no manifest do provedor.

#### Scenario: Referência declarada para série

1. **WHEN** o JSDoc de `getStreams` contém `@healthCheck tv 46260 1 1` e o manifest suporta `tv`
2. **THEN** o comando usa o ID `46260`, a temporada `1` e o episódio `1`.

#### Scenario: Provedor sem tag

1. **WHEN** o provedor selecionado tem `index.js` e o JSDoc de `getStreams` não tem `@healthCheck`
2. **THEN** o comando informa `Sem referência` e avança sem executar o pacote daquele provedor.

#### Scenario: Tag inválida

1. **WHEN** o JSDoc contém tags duplicadas, argumentos malformados ou um tipo fora do manifest
2. **THEN** o comando informa `Erro operacional` e avança sem executar o pacote daquele provedor.

### Requirement: Execução de um caso no pacote implantado

O comando SHALL executar uma única chamada para o caso anotado no pacote local gerado de `prism/all/all/all` da mesma revisão, com rede real, o ID da variante e `TMDB_API_KEY` do ambiente quando necessária. O caso SHALL passar quando retornar ao menos um stream compatível com o contrato. A rodada SHALL preservar `providers.md`.

#### Scenario: Provedor com dois tipos

1. **WHEN** o provedor declara `movie` e `tv` e a tag referencia um filme
2. **THEN** a execução chama `getStreams` uma vez para aquele filme e passa `null` para temporada e episódio.

#### Scenario: Evidência pública após a execução

1. **WHEN** o caso passa ou falha
2. **THEN** o terminal informa o resultado do caso e a linha em `providers.md` mantém os resultados e a data da última rodada registrada.

### Requirement: Falhas do caso e erros operacionais

O comando SHALL informar `Falhou` quando o pacote presente for inválido, a execução atingir o limite externo de 120 s ou nenhum stream válido for retornado. Erros de configuração ou preparação que impeçam avaliar o caso SHALL ser informados como `Erro operacional`.

#### Scenario: Título sem resolução

1. **WHEN** a fonte passa a devolver zero streams válidos para o título anotado
2. **THEN** o comando informa que o caso falhou.

#### Scenario: Pacote presente com contrato inválido

1. **WHEN** o pacote existe, mas não exporta `getStreams`
2. **THEN** o comando informa que o caso falhou com diagnóstico sanitizado.

#### Scenario: Erro operacional impede a avaliação

1. **WHEN** faltam o pacote, o `index.js` ou uma chave TMDB exigida pelo caso
2. **THEN** o comando informa `Erro operacional` e avança para o próximo provedor.

### Requirement: Resposta operacional sanitizada

O comando SHALL sanitizar os diagnósticos exibidos no terminal e impedir a exposição de credenciais, cookies, tokens, cabeçalhos sensíveis, links magnet e URLs de mídia.

#### Scenario: Falha com dados sensíveis

1. **WHEN** o pacote registra erro que inclui credencial, URL de mídia assinada ou cookie
2. **THEN** o diagnóstico no terminal omite esses dados.

## REMOVED Requirements

### Requirement: Disparo por requisição HTTP

**Reason**: A checagem passa a ser acionada manualmente na rede do mantenedor.

**Migration**: Desativar a tarefa agendada e a aplicação Node no Plesk e usar `npm run test:health`.

### Requirement: Rotação persistente dos provedores ativos

**Reason**: Cada invocação percorre a lista atual de provedores ativos inteira.

**Migration**: Usar a rodada sequencial do comando, que sempre começa pelo primeiro provedor ativo.

### Requirement: Notificação de falha do caso

**Reason**: O mantenedor acompanha os resultados na própria execução.

**Migration**: Consultar o diagnóstico por provedor no terminal.

### Requirement: Retomada de notificação pendente

**Reason**: A entrega de alertas e seu estado deixam de fazer parte da checagem.

**Migration**: Executar uma nova rodada manual para verificar o estado atual dos provedores.
