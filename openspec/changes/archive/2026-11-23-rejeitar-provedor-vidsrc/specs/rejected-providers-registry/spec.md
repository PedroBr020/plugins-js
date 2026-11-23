# Spec Delta

## ADDED Requirements

### Requirement: Registro do VidSrc por execução incompatível

O catálogo `rejected-providers.md` SHALL conter a entrada `vidsrc` na categoria `Execução incompatível`, registrando que `vidsrc.sh` entrega as URLs de mídia cifradas e depende de WebAssembly para decifrá-las, recurso indisponível no runtime QuickJS do app.

#### Scenario: Entrada completa na tabela e na seção

- **WHEN** `rejected-providers.md` é lido
- **THEN** a tabela resumo tem a linha do `vidsrc` com data `2026-11-23` e a seção `## VidSrc` traz os seis campos obrigatórios, com `Domínios investigados` citando `vidsrc.sh` e `data.vidsrc.sh`.

#### Scenario: Fonte fora do manifest

- **WHEN** a entrada `vidsrc` é comparada com `manifest.json` e `providers.md`
- **THEN** o ID não aparece em nenhum dos dois e nenhum provedor é publicado.

#### Scenario: Critério de reavaliação documentado

- **WHEN** a seção `## VidSrc` é lida
- **THEN** o critério exige URLs de mídia em texto claro ou suporte a WebAssembly no runtime do app, legendas em português do Brasil verificáveis e uma nova proposta OpenSpec para reabrir a avaliação.

#### Scenario: Registro sanitizado

- **WHEN** a seção é validada
- **THEN** ela não contém token, cookie, credencial, URL assinada de mídia, link `magnet:?` nem hash SHA-256.
