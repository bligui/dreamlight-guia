// Compara as fontes campo a campo e escreve docs/conferencia-de-dados.md:
// o que bate, o que diverge e qual valor o site está usando.
//
// Confiança (definida comparando as fontes com a wiki em 2026-12-05):
//   1. correções manuais (data/correcoes.json)
//   2. Dreamlight Valley Wiki (data/wiki)
//   3. itens: Dreamlight Valley Tracker do GitHub (data/dvt) > DDV Tracker (data/ddvt)
//      receitas: DDV Tracker (bateu 9 de 9 com a wiki) > projeto do GitHub
// Quando duas fontes concordam, o valor conta como confirmado.
// Uso: npm run conferir
import fs from 'node:fs';
import { slug } from './lib/wikitext.mjs';

const ler = (a, p = []) => (fs.existsSync(a) ? JSON.parse(fs.readFileSync(a, 'utf8')) : p);
const porId = (l) => new Map(l.map((x) => [x.id, x]));
const wiki = porId(ler('data/wiki/itens.json'));
const dvt = porId(ler('data/dvt/itens.json'));
const ddvt = porId(ler('data/ddvt/itens.json'));
const correcoes = ler('data/correcoes.json', { itens: {}, receitas: {} });
const glos = ler('data/glossario.json', { termos: {} }).termos;
const pt = (en) => glos[en]?.pt || en;

const CAMPOS = { energia: 'Energia', precoVenda: 'Venda', precoCompra: 'Compra', tempoCrescimentoMin: 'Crescimento (min)' };
const linhasItens = [];
let confirmados = 0, divergentes = 0;
const ids = new Set([...wiki.keys(), ...dvt.keys(), ...ddvt.keys()]);
// Os registros de data/dvt já incluem valores herdados do DDV Tracker; para comparar usamos
// valoresDaFonte (os números como vieram do projeto do GitHub).
for (const id of [...ids].sort()) {
  const w = wiki.get(id), g = dvt.get(id), d = ddvt.get(id);
  const c = correcoes.itens?.[id] || {};
  for (const [campo, rot] of Object.entries(CAMPOS)) {
    const doGithub = g ? (g.valoresDaFonte ? g.valoresDaFonte[campo] : g[campo]) : null;
    const vals = { wiki: w?.[campo] ?? null, github: doGithub ?? null, ddvt: d?.[campo] ?? null };
    const presentes = Object.entries(vals).filter(([, v]) => v != null);
    if (presentes.length < 2) continue;
    const distintos = new Set(presentes.map(([, v]) => v));
    if (distintos.size === 1) { confirmados++; continue; }
    divergentes++;
    const usado = c[campo] ?? vals.wiki ?? vals.github ?? vals.ddvt;
    const porque = c[campo] != null ? 'correção manual' : vals.wiki != null ? 'wiki' : 'projeto do GitHub (acertou mais que o DDV Tracker)';
    linhasItens.push(`| ${pt((w || g || d).nomeEn)} | ${rot} | ${vals.wiki ?? '—'} | ${vals.github ?? '—'} | ${vals.ddvt ?? '—'} | **${usado}** (${porque}) |`);
  }
}

const recDdvt = ler('data/ddvt/receitas.json');
const recWiki = porId(ler('data/wiki/receitas.json'));
const recGit = ler('data/dvt/_receitas-fonte.json', {});
const gitPorId = new Map(Object.entries(recGit).map(([n, v]) => [slug(n), v]));
const linhasRec = [];
let rIguais = 0, rDif = 0;
for (const r of recDdvt) {
  const g = gitPorId.get(r.id);
  if (!g) continue;
  const w = recWiki.get(r.id);
  for (const [campo, rot] of [['estrelas', 'Estrelas'], ['precoVenda', 'Venda'], ['energia', 'Energia']]) {
    if (g[campo] == null) continue;
    if (g[campo] === r[campo]) { rIguais++; continue; }
    rDif++;
    const usado = correcoes.receitas?.[r.id]?.[campo] ?? w?.[campo] ?? r[campo];
    linhasRec.push(`| ${pt(r.nomeEn)} | ${rot} | ${w?.[campo] ?? '—'} | ${r[campo]} | ${g[campo]} | **${usado}** |`);
  }
}

const md = `# Conferência de dados

Gerado por \`npm run conferir\` em ${new Date().toISOString().slice(0, 10)}. Não edite à mão: rode o script de novo.

**Como o site escolhe o valor:** correção manual > Dreamlight Valley Wiki > (itens) projeto do GitHub > DDV Tracker; (receitas) DDV Tracker > projeto do GitHub.
Quando duas fontes concordam, o valor é considerado confirmado. Valores que só uma fonte tem, ou em que as fontes discordam sem a wiki para desempatar, aparecem no site com **\\***.

Para corrigir qualquer valor de vez, coloque-o em \`data/correcoes.json\` (ele vence todas as fontes).

## Itens

${confirmados} valores confirmados por duas ou mais fontes; ${divergentes} divergentes.

| Item | Campo | Wiki | GitHub | DDV Tracker | Site usa |
|---|---|---|---|---|---|
${linhasItens.join('\n') || '| — | — | — | — | — | — |'}

## Receitas

${rIguais} valores iguais nas duas fontes; ${rDif} divergentes.

| Receita | Campo | Wiki | DDV Tracker | GitHub | Site usa |
|---|---|---|---|---|---|
${linhasRec.join('\n') || '| — | — | — | — | — | — |'}

## Outras conferências (feitas à mão)

| Assunto | Divergência | Site usa | Por quê |
|---|---|---|---|
| Custo para abrir biomas | Projeto do GitHub: Planalto Ensolarado 7.000, Picos Gelados 10.000, Terras Esquecidas 15.000 de Luz dos Sonhos | Wiki: 5.000 / 7.000 / 10.000 (Clareira 3.000) | A wiki registra que a versão 1.25 reduziu esses custos; o projeto do GitHub ainda tem os valores antigos. |
| Receitas que só o projeto do GitHub tem (Crab Rangoon, Tasty Soup, Crème Brûlée, Red Fruit Pie) | Números repetidos entre receitas diferentes, com cara de provisórios | Ficam fora até outra fonte confirmar | Evitar publicar número errado. |
| Horários de esquilo branco, coelho malhado e guaxinim branco | DDV Tracker e projeto do GitHub discordam | Tabela do DDV Tracker + aviso na página | Sem terceira fonte para desempatar. |
`;
fs.mkdirSync('docs', { recursive: true });
fs.writeFileSync('docs/conferencia-de-dados.md', md);
console.log(`Itens: ${confirmados} confirmados, ${divergentes} divergentes. Receitas: ${rIguais} iguais, ${rDif} divergentes. → docs/conferencia-de-dados.md`);
