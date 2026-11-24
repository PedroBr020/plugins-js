# Spec Delta

## MODIFIED Requirements

### Requirement: Indicativo de acervo separado do funcionamento

O resumo SHALL mostrar títulos resolvidos sobre títulos da amostra. `movie` e `tv` usam as amostras por tipo de mídia, e `anime`, `dorama`, `novela`, `donghua`, `anos-2mil` e `gl` usam os títulos testados que têm a tag correspondente. O indicativo SHALL contar falhas e inconclusivos no denominador e representa somente a amostra.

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

#### Scenario: Nicho de acervo antigo

1. **WHEN** dois títulos testados têm a tag `anos-2mil` e ambos resolvem
2. **THEN** a coluna `anos-2mil` indica `✅ 2/2`, sem alterar o indicativo de `movie`.

#### Scenario: Nicho GL

1. **WHEN** dois títulos testados têm a tag `gl` e ambos resolvem
2. **THEN** a coluna `gl` indica `✅ 2/2`, sem alterar o indicativo de `tv`.
