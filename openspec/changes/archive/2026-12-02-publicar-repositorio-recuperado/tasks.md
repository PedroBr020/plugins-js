# Tasks

## 1. Publicação sob o novo dono

- [x] 1.1 Apontar a origem pública em `build.js` para `https://raw.githubusercontent.com/PedroBr020/plugins-js/main` e a cópia da constante em `index.html`, mantendo as duas iguais como exige `test/index-html.test.js`.
- [x] 1.2 Atualizar no `index.html` a imagem social e o link do repositório, e no `README.md` o logo, os badges, o link do gerador e o do reporte de vulnerabilidade.
- [x] 1.3 Acrescentar ao `README.md` a nota de recuperação, a origem do código e a atribuição ao autor original, mantendo `author: nathanael540` no cadastro dos provedores.

## 2. Regeneração dos pacotes e manifests

- [x] 2.1 Rodar `npm run build:min` e conferir que os 168 pacotes publicados saem byte a byte iguais aos do autor original, o que isola a diferença ao campo `filename` dos manifests.
- [x] 2.2 Conferir nos 168 manifests de variante que a única alteração é a origem, com uma linha alterada por arquivo e sem mudança de ID, nome ou ordem.

## 3. Verificação

- [x] 3.1 Rodar `npm run lint` e `npm test` e confirmar a suíte completa sem falhas.
- [x] 3.2 Conferir que as referências a `nathanael540` restantes são atribuição ao autor original, e não URLs do repositório removido.

## Workflow follow-up

1. Criar o repositório público `PedroBr020/plugins-js`, configurar o remote `origin` e enviar o branch `main`.
2. Publicar o gerador de manifest no GitHub Pages, se o mantenedor quiser a página em `https://PedroBr020.github.io/plugins-js/`.
