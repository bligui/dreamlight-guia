# Tarefa diária do Guia do Vale

Instruções para o agente que roda todo dia na nuvem. Leia tudo antes de mexer em qualquer arquivo.

## O site em poucas palavras

- Guia de fã, não oficial, de Disney Dreamlight Valley em português do Brasil. Feito com Astro e publicado no GitHub Pages: https://bligui.github.io/dreamlight-guia/
- Cobre só o jogo base e as atualizações gratuitas. Ficam de fora tudo de A Rift in Time, The Storybook Vale, Wishblossom Ranch, The Keepsake Sea e o pacote Honeyglow Woods.
- Cada push no `main` publica o site sozinho (`.github/workflows/deploy.yml`).

## Regras que nunca mudam

- Escreva "Dreamlight", nunca "Luz dos Sonhos". Escreva "círculo de pesca", nunca "lago".
- A Dreamlight Valley Wiki (dreamlightvalleywiki.com) autorizou nosso robô, com uma condição: poucas requisições seguidas. Use sempre o cliente de `scripts/lib/wiki-api.mjs` (uma requisição por minuto, 10 páginas por vez, no máximo 45 por execução, para no primeiro 429). Não há pressa: os dados só precisam chegar em algum momento do dia, então rode a coleta em segundo plano e deixe levar o tempo que for (até uns 45 minutos). Nunca diminua a pausa nem aumente o lote para terminar mais rápido. Nunca faça requisições em paralelo nem em laço rápido, nunca rode a coleta completa (`npm run coletar`) mais de uma vez por semana e nunca tente passar por desafios do Cloudflare. Se a wiki responder 429, pare e conte no resumo.
- A coleta da wiki (itens, receitas, bichinhos e missões) roda sozinha no computador da dona do site, quando ele está ligado (`scripts/coleta-local.mjs`, agendada no Windows). Ela já publica os dados novos. Aqui na nuvem, não rode `npm run coletar` nem os outros coletores: só leia uma página da wiki quando precisar conferir uma issue.
- Não use a wiki da Fandom (disneydreamlightvalley.fandom.com): ela bloqueia robôs de IA.
- Não use dados de mydreamlightvalley.com: os termos do site proíbem extração.
- Não execute código baixado de outros sites. Leia como texto.
- Resumos de notas oficiais são escritos com palavras próprias. Nunca copie trechos.
- Nas páginas de personagens não entram presentes favoritos (eles mudam todo dia). "Melhor papel" é só sugestão leve, nunca recomendação oficial.
- Sempre o valor mais correto: compare as fontes campo a campo. Ordem de confiança para números de itens: wiki > Dreamlight Valley Tracker (GitHub) > DDV Tracker. Duas fontes que concordam valem como confirmado.

## Onde ficam os dados

| O quê | Arquivo |
|---|---|
| Nomes em português (fonte da verdade dos nomes) | `data/glossario.json` |
| Correções manuais de números e campos (sobrepõem tudo) | `data/correcoes.json` |
| Atualizações oficiais do jogo | `data/atualizacoes.json` |
| Problemas conhecidos do jogo | `data/problemas.json` |
| Histórico interno de mudanças (não aparece no site) | `data/novidades.json` |
| Dados importados (não edite à mão) | `data/ddvt/`, `data/dvt/`, `data/wiki/` |

O formato de cada arquivo está em `scripts/esquemas.mjs`. `npm run validar` confere tudo.

## Trabalho 1: erros reportados

Os visitantes reportam erros como issues com a etiqueta `erro-de-dado` (`gh issue list --label erro-de-dado --state open`).

Para cada issue aberta:

1. Leia o que a pessoa diz e como confirmou.
2. Confira em pelo menos uma fonte confiável: a página do item na wiki (pela API, uma página por vez), as notas oficiais, o Dreamlight Valley Tracker no GitHub ou o DDV Tracker. Um print do jogo enviado na issue também conta.
3. Se o erro se confirmar:
   - nome errado → corrija em `data/glossario.json` (marque `revisado: true`; `oficial: true` só se o nome vier do jogo em português);
   - número ou campo errado → acrescente em `data/correcoes.json`, na chave do item, receita ou genérico;
   - texto de página → corrija no arquivo em `src/`.
4. Se não der para confirmar, não mude nada. Comente na issue dizendo o que conferiu e pedindo uma confirmação (um print, por exemplo). Deixe aberta.
5. Se o pedido for sobre conteúdo pago, explique com educação que o guia cobre só o jogo base e feche.
6. Issue que não é sobre dados (pedido de recurso, dúvida): não feche, só deixe para a dona do site.

Comentários nas issues: curtos, em português, educados, dizendo o que foi feito e quando aparece no site (alguns minutos depois da publicação). Nunca prometa nada que não foi feito.

## Trabalho 2: atualizações oficiais do jogo

1. Confira se saiu nota de atualização nova em https://disneydreamlightvalley.com/news (e, para datas e números de versão, na página Version History da wiki).
2. Se saiu, acrescente a versão em `data/atualizacoes.json` (no topo de `lista`), com resumo próprio e só o que vale para o jogo base. Atualize ou remova `proxima` quando a prevista já tiver saído.
3. Problemas conhecidos novos do jogo base vão para `data/problemas.json`. Quando um for resolvido, preencha `resolvidoEm` e `resolvidoNaVersao` em vez de apagar.
4. Itens, receitas ou personagens novos do jogo base: rode `npm run importar:ddvt` e `npm run importar:dvt` se as fontes já tiverem os dados, depois `npm run conferir` para comparar.

## Antes de publicar

1. `npm ci` (só na primeira vez) e `npm run build`. Precisa terminar com "Validação: 0 erro(s)" e "Complete!".
2. Se mudou algo que o visitante vê, acrescente uma entrada no topo de `data/novidades.json` (histórico interno; o site não tem mais página de novidades) (`tipo`: "dados", "jogo" ou "site"; `fonte` pode ser `null`).
3. Commit em português, explicando o que mudou e citando as issues (`Corrige #12`).
4. Se não houver nada novo, não faça commit. Só termine dizendo que estava tudo em dia.

## Resumo final

Termine sempre com um resumo curto: issues corrigidas, issues com pedido de confirmação, atualização do jogo encontrada ou não, e o que ficou para a dona do site decidir.
