# Guia do Vale

Guia **de fã, não oficial**, de Disney Dreamlight Valley em português do Brasil. Cobre **só o jogo base** e as atualizações gratuitas, para jogadores de PC, Mac, Xbox, PlayStation e Switch.

Site: https://bligui.github.io/dreamlight-guia/

> Sem vínculo com a Disney ou a Gameloft. Nomes e imagens do jogo pertencem aos seus donos. Textos baseados na [Dreamlight Valley Wiki](https://dreamlightvalleywiki.com/) (CC BY-NC-SA 4.0).

## Por que Astro

O [Astro](https://astro.build/) gera um site **estático**: uma página HTML pronta para cada item, receita e bioma. Isso deixa o site rápido no celular, fácil de achar no Google e perfeito para o GitHub Pages, que não tem servidor. JavaScript só é carregado onde é preciso (busca, filtros e, depois, as ferramentas).

## Estrutura

```
data/                      ← TODOS os dados (você pode editar)
  glossario.json           ← fonte da verdade dos nomes em PT-BR (inglês → português)
  correcoes.json           ← suas correções manuais (sempre vencem a wiki)
  rotulos.json             ← nomes de categorias, origens, lagos etc.
  biomas.json              ← informações dos 8 biomas
  novidades.json           ← histórico de mudanças DO SITE
  atualizacoes.json        ← atualizações DO JOGO, resumidas (só jogo base)
  problemas.json           ← problemas conhecidos do jogo base
  wiki/                    ← gerado pelo coletor (não edite à mão; use correcoes.json)
    itens.json, receitas.json, genericos.json, pateta.json
public/img/                ← ícones (WebP 128×128), um arquivo por item
  itens/  receitas/  genericos/
scripts/
  coletar-wiki.mjs         ← baixa dados e imagens da wiki
  traduzir.mjs             ← aplica traduções novas no glossário
  validar.mjs              ← confere os JSONs (roda antes de todo build)
  esquemas.mjs             ← formato esperado de cada arquivo
src/                       ← código do site (páginas, componentes, estilos)
```

Cada registro guarda a **fonte** (link e revisão da wiki), o **caminho da imagem**, a **data de verificação** (`verificadoEm`) e, pelo glossário, se o nome em português é **oficial**.

## Como corrigir um nome

Abra `data/glossario.json`, ache o termo em inglês e troque o `pt`. Marque `"oficial": true` se conferiu no jogo e **sempre** `"revisado": true`:

```json
"Grilled Fish": { "pt": "Peixe Grelhado", "oficial": true, "fonte": "conferido no jogo", "revisado": true }
```

Com `"revisado": true`, nenhuma atualização automática mexe nesse termo.

## Como corrigir um dado (preço, energia, horário…)

Não edite `data/wiki/` (o coletor reescreve esses arquivos). Use `data/correcoes.json`, com o `id` do item (é o final do endereço da página, ex.: `.../itens/tilapia/`):

```json
{
  "itens": {
    "tilapia": { "precoVenda": 610, "horario": "das 6h às 18h" }
  },
  "receitas": {},
  "genericos": {}
}
```

Qualquer campo colocado ali substitui o valor da wiki. O robô diário nunca altera esse arquivo.

Para algo que muda por plataforma, use o campo `plataformas`:

```json
"tilapia": { "plataformas": { "Switch": "Texto explicando a diferença no Switch." } }
```

## Como trocar uma imagem

Substitua o arquivo em `public/img/<tipo>/<id>.webp` por outro com **o mesmo nome** (de preferência WebP quadrado, 128×128).

**Trocar todos os ícones de uma vez:** crie uma pasta nova em `public/` com a mesma organização (ex.: `public/img-novo/itens/tilapia.webp`…) e mude `PASTA_IMAGENS` em `src/lib/config.js`.

## Rodar no computador

```powershell
npm install
npm run dev        # abre em http://localhost:4321/dreamlight-guia/
npm run validar    # confere os dados
npm run build      # gera o site em dist/
```

Coletar dados da wiki (usa cache em `.cache/`):

```powershell
npm run coletar:amostra   # só a amostra
npm run coletar           # tudo
```

## Publicação

Todo `git push` na branch `main` dispara o GitHub Actions (`.github/workflows/deploy.yml`), que valida os dados, monta o site e publica no GitHub Pages.

## Regras dos dados

- Só jogo base: expansões e pacotes pagos (A Rift in Time, The Storybook Vale, Wishblossom Ranch, The Keepsake Sea, Honeyglow Woods) ficam de fora.
- Nome oficial em PT-BR quando há fonte confiável (ex.: a seção *Names in Other Languages* da wiki). Sem fonte: tradução própria com o selo **tradução não oficial**.
- Nada é apagado sem motivo: se algo some da wiki, recebe `removidoDaFonte` para revisão.
- Correções manuais (`correcoes.json` e termos `revisado: true`) nunca são sobrescritas.
