# Spec Delta

## MODIFIED Requirements

### Requirement: Capítulo e travessia do gate

O provedor SHALL ler `totalChapters`, o prefixo do template `/video/<PREFIX>-` e a base do redirecionador no embed. O provedor SHALL devolver lista vazia quando `episode > totalChapters` e, caso contrário, SHALL montar o capítulo com três dígitos, codificar a URL em Base64 e seguir o redirecionador até o gate. No gate, SHALL ler o endereço do `#player-iframe` em `data-src` ou `src` com `safelink_redirect`, desescapar `&amp;` e pedir a `safelink` em modo manual.

#### Scenario: Capítulo dentro da faixa

- **WHEN** `totalChapters` é 179 e o pedido é o capítulo 179
- **THEN** o provedor monta `AVBR-179`, codifica em Base64 e percorre o gate até a página de vídeo.

#### Scenario: Capítulo acima do total

- **WHEN** `totalChapters` é 179 e o pedido é o capítulo 180
- **THEN** o provedor devolve lista vazia, sem tentar o gate.

#### Scenario: Gate sem iframe

- **WHEN** a página do gate não publica `data-src` nem `src` com `safelink_redirect`
- **THEN** o provedor lança erro de estrutura.

#### Scenario: Host do gate muda

- **WHEN** `redirectnflix.com` redireciona para outro host
- **THEN** o provedor usa a URL final do redirecionamento como `Referer` do próximo salto.

#### Scenario: Gate publicado em src

- **WHEN** o `#player-iframe` traz `src` com `safelink_redirect` e não `data-src`
- **THEN** o provedor usa o `src` e segue a `safelink`.

## ADDED Requirements

### Requirement: Liberação e página de vídeo

O provedor SHALL abrir a página do capítulo com o `Referer` da `safelink`. Quando a página publicar o formulário com `admin_bypass`, `token` e `issued`, SHALL enviar `POST` urlencoded com `admin_bypass=0`, capturar o 3xx com `Location` e abrir a página liberada. A página final SHALL publicar `MP4_URL` ou `stream.php?slug=...&e=...&t=...`; o provedor SHALL extrair a URL publicada, resolver a relativa contra a página e SHALL NOT reconstruir o token.

#### Scenario: Liberação pública

- **WHEN** o capítulo redireciona para `liberar.php?slug=...` com `token`, `issued` e `admin_bypass`
- **THEN** o provedor envia o formulário público, segue o 303 para `/video/...?nfx_primary_pass=...` e lê o `stream.php`.

#### Scenario: Página de vídeo direta

- **WHEN** a página do capítulo já publica `stream.php` e não tem formulário de liberação
- **THEN** o provedor não envia o formulário.

#### Scenario: Liberação sem token

- **WHEN** a página de liberação tem `admin_bypass` e não tem `token` ou `issued`
- **THEN** o provedor lança erro de estrutura sem expor o token.

#### Scenario: Liberação sem redirecionamento

- **WHEN** o POST da liberação responde fora de 3xx ou sem `Location`
- **THEN** o provedor lança erro de estrutura.

#### Scenario: Página sem `stream.php`

- **WHEN** a página de vídeo responde 200, mas não publica `stream.php`
- **THEN** o provedor lança erro de estrutura.

#### Scenario: Sem sonda

- **WHEN** a URL do `stream.php` é obtida
- **THEN** o provedor não baixa o MP4 nem envia `Range` para descobrir resolução.
