# Design

## Contexto

A cópia de trabalho veio do ZIP do branch `main` do fork `brunosoares9/nuvio-fontes-ptbr-plugin`, publicado em 25/11/2026, sem histórico Git. O repositório de origem foi apagado e as URLs absolutas dos 168 manifests de variante ficaram sem destino.

## Decisões

1. **Origem pública por `raw.githubusercontent.com`.** É a origem que o repositório original usava e a que o `test/server.js` já reproduz localmente, reescrevendo a origem para `http://<host>`. O GitHub Pages serviria os mesmos arquivos, mas o `raw` não depende de configuração de Pages e responde com CORS permissivo, como o app espera.

2. **Repositório público.** O Nuvio baixa o manifest e o pacote por HTTPS, sem credencial. Um repositório privado responde 404 no `raw.githubusercontent.com` sem token, e um fork de repositório público é sempre público no GitHub. Não há, portanto, opção privada para a instalação pela matriz.

3. **Histórico vindo do fork, não de um repositório novo.** O ZIP não tem `.git`, e `test/rejected-providers.test.js` resolve por `git rev-parse` e `git show` as três referências `Removido após o commit` registradas em `rejected-providers.md` (`30287515`, `32998b9b`, `59bfad06`). Os três commits existem no fork. Clonar com o histórico preserva a rastreabilidade, faz o teste passar sem alteração e dá rollback para os 339 arquivos gerados.

4. **Atribuição mantida em `nathanael540`.** O `author` do cadastro é crédito ao autor original, como exige a GPL-3.0. Trocá-lo obrigaria a ajustar as nove asserções de `entry.author` nos testes e esconderia a origem do código. A nota de recuperação no README registra quem mantém a publicação.

5. **Uma mudança só, com delta de spec.** A alteração não toca `src/` nem o contrato do provedor: muda a origem das URLs. O delta em `stream-manifest-filters` explicita a exigência de origem pública única e acessível sem autenticação, que era implícita antes.

## Verificação

1. `npm run lint` e `npm test` passam com o histórico restaurado: 2105 testes, nenhum falho.
2. `npm run build:min` regenera 168 pacotes e 171 manifests sem alterar nenhum byte dos 168 pacotes publicados, o que confirma que a cadeia de ferramentas reproduz a do autor original.
3. O diff dos 168 manifests de variante limita-se à origem: uma linha por arquivo, sem mudança de ID, nome ou ordem.

## Pendências

1. A criação do repositório `PedroBr020/plugins-js` e o push ficam a cargo do mantenedor, que precisa da credencial do GitHub.
2. A publicação no GitHub Pages, que serve o gerador de manifest em `https://PedroBr020.github.io/plugins-js/`, é opcional e independente do build.
3. A rodada de verificação online não foi repetida: o `providers.md` mantém as datas e os resultados da rodada original do autor, e a mudança não altera nenhum provedor.
