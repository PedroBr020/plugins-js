# Spec Delta

## MODIFIED Requirements

### Requirement: Resolução e triagem das opções

O provedor SHALL seguir a cadeia pública do player até as opções e SHALL resolver cada opção suportada isoladamente. Ao abrir o invólucro `myembed.biz`, SHALL enviar `Sec-Fetch-Dest: iframe`; sem o cabeçalho, a fonte devolve um blog genérico e não publica o player. Opção descartada por triagem SHALL NOT falhar o provedor; falha técnica de uma opção SHALL descartar somente aquela opção. Se nenhuma opção produzir stream e houver falha técnica, o erro SHALL subir; se todas as opções forem apenas triagem, o resultado SHALL ser ausência.

#### Scenario: Opção suportada resolve

- **WHEN** a cadeia do player publica uma opção suportada com HLS válido
- **THEN** o provedor devolve os streams dessa opção.

#### Scenario: Invólucro myembed pedido como iframe

- **WHEN** o `embed` confirmado aponta para `myembed.biz`
- **THEN** o provedor envia `Sec-Fetch-Dest: iframe` e segue o iframe do player publicado.

#### Scenario: Opção WatchPlay é suportada

- **WHEN** a cadeia do player publica `WatchPlay` com uma playlist HLS válida
- **THEN** o provedor resolve essa opção em vez de descartá-la por triagem.

#### Scenario: Opção não suportada

- **WHEN** a cadeia publica uma opção de host ou formato fora do conjunto suportado, como `embedplayabyss.top`, Blogger, `ok.ru` ou `superflixapi.boats`
- **THEN** o provedor a descarta por triagem e continua com as demais.

#### Scenario: Falha isolada

- **WHEN** uma opção falha por rede, HTTP ou resposta inválida e outra opção produz stream
- **THEN** o provedor registra o aviso da opção descartada e devolve os streams da opção que funcionou.

#### Scenario: Todas as opções são triagem

- **WHEN** nenhuma opção produz stream, mas todas foram descartadas por critério de triagem
- **THEN** o provedor devolve lista vazia sem erro fatal.

#### Scenario: Todas as opções falham

- **WHEN** nenhuma opção produz stream e ao menos uma falhou tecnicamente
- **THEN** o erro sobe com a causa das opções e `getStreams` devolve lista vazia com `console.error`.
