# Spec Delta

## MODIFIED Requirements

### Requirement: Indicativo de acervo separado do funcionamento

O resumo SHALL mostrar títulos resolvidos sobre títulos da amostra. `movie` e `tv` usam as amostras por tipo de mídia, e `anime`, `dorama`, `novela` e `donghua` usam os títulos testados que têm a tag correspondente. O indicativo SHALL contar falhas e inconclusivos no denominador e representa somente a amostra.

#### Scenario: Amostra com falhas

1. **WHEN** cinco filmes incluem um resolvido, dois sem resultado, uma falha e um inconclusivo
2. **THEN** o indicativo de `movie` é `✅ 1/5` e os cinco resultados individuais constam no relatório.

#### Scenario: Nicho em uma amostra generalista

1. **WHEN** dois títulos testados têm a tag `anime` e somente um resolve
2. **THEN** a coluna `anime` indica `✅ 1/2`.

#### Scenario: Catálogo sem resultado positivo

1. **WHEN** todos os casos avaliados de um catálogo terminam sem resolução
2. **THEN** a coluna exibe ❌ com a proporção, ou a proporção com `inconclusivo` se ao menos um caso for inconclusivo.

#### Scenario: Catálogo sem amostra

1. **WHEN** não há casos testados para uma coluna
2. **THEN** a coluna exibe `—`, ou ❌ se o tipo de mídia estiver fora do escopo declarado.

### Requirement: Status público independente de testes unitários

O status SHALL ser `Estável` com todos os tipos comprovados, `Parcial` quando parte é comprovada e o restante conclui sem resolução, `Instável` quando todos concluem sem resolução, `Não verificado` sem evidência aplicável suficiente e `Desativado` para `enabled: false`. Aprovação e cobertura offline SHALL não participar da classificação.

#### Scenario: Sucesso baixo não significa parcial

1. **WHEN** `movie` e `tv` resolvem somente um título cada
2. **THEN** o status é `Estável`, com indicativo `✅ 1/5` em cada uma dessas colunas.

#### Scenario: Falha de infraestrutura sem evidência

1. **WHEN** a avaliação é inconclusiva e não comprova todos os tipos
2. **THEN** o status é `Não verificado`, e o relatório registra o resultado inconclusivo.

#### Scenario: Mudança do código

1. **WHEN** a configuração avaliada muda e só existe verificação da configuração anterior
2. **THEN** os resultados anteriores são limpos da tabela e o provedor ativo fica `Não verificado` até uma nova execução.

### Requirement: Resumo público da última rodada

`providers.md` SHALL conter uma tabela única com uma linha por provedor e os resultados mais recentes. Ao registrar uma rodada, o sistema SHALL atualizar somente a linha correspondente. Metadados da execução e resultados por título SHALL ficar no relatório local.

#### Scenario: Nova atualização

1. **WHEN** uma segunda rodada é registrada para um provedor
2. **THEN** o resumo novo substitui os resultados anteriores na linha, sem atualizar outras linhas.

#### Scenario: Tentativa inconclusiva após sucesso

1. **WHEN** uma nova tentativa inconclusiva sem comprovação dos tipos é registrada para um provedor antes estável
2. **THEN** o resumo passa a refletir a nova tentativa com status `Não verificado`.

#### Scenario: Migração do catálogo atual

1. **WHEN** um registro anterior contém somente aprovação de testes offline
2. **THEN** a tabela indica ausência de amostra online e a aprovação não comprova o funcionamento.

### Requirement: Evidência sanitizada e credenciais externas

O sistema SHALL receber a chave TMDB apenas em execução. O relatório SHALL guardar resultados e motivos sanitizados, sem URLs de streams, cookies, tokens, cabeçalhos sensíveis ou respostas brutas. O resumo público SHALL conter somente os dados da tabela, sem hashes. A falta de configuração local SHALL ser informada como impedimento de avaliação.

#### Scenario: Credencial ausente

1. **WHEN** o provedor precisa consultar o TMDB e a chave não foi disponibilizada
2. **THEN** a execução indica configuração insuficiente.

#### Scenario: Erro com URL assinada

1. **WHEN** uma mensagem de erro contém URL de stream ou dados sensíveis
2. **THEN** esses dados são removidos antes da gravação do relatório.
