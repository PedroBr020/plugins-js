# Spec Delta

## MODIFIED Requirements

### Requirement: Execução de um caso no pacote implantado

O serviço SHALL executar uma única chamada para o caso anotado no pacote implantado de `prism/all/all/all` da mesma revisão, usando o ID da variante e `TMDB_API_KEY` do ambiente quando necessária. O caso SHALL passar quando retornar ao menos um stream compatível com o contrato. A tentativa SHALL preservar `providers.md`.

#### Scenario: Provedor com dois tipos

1. **WHEN** o provedor declara `movie` e `tv` e a tag referencia um filme
2. **THEN** a execução chama `getStreams` uma vez para aquele filme e passa `null` para temporada e episódio.

#### Scenario: Evidência pública após a execução

1. **WHEN** o caso passa ou falha
2. **THEN** a resposta informa o resultado do caso e a linha em `providers.md` mantém os resultados e a data da última rodada registrada.
