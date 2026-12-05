// Preenche traduções NÃO OFICIAIS no glossário, só para termos ainda sem tradução.
// Uso: node scripts/traduzir.mjs caminho/traducoes.json
//   onde o arquivo é { "Apple Pie": "Torta de Maçã", ... }
// Nunca altera um termo que já tem tradução (oficial, não oficial ou revisada por você).
import fs from 'node:fs/promises';

const arq = 'data/glossario.json';
const g = JSON.parse(await fs.readFile(arq, 'utf8'));
const novas = JSON.parse(await fs.readFile(process.argv[2], 'utf8'));
let n = 0;
for (const [en, pt] of Object.entries(novas)) {
  const t = g.termos[en];
  if (!t) { g.termos[en] = { pt, oficial: false, fonte: 'tradução não oficial', revisado: false }; n++; continue; }
  if (t.pt || t.revisado) continue;
  g.termos[en] = { ...t, pt, oficial: false, fonte: 'tradução não oficial' };
  n++;
}
g.termos = Object.fromEntries(Object.entries(g.termos).sort(([a], [b]) => a.localeCompare(b)));
await fs.writeFile(arq, JSON.stringify(g, null, 2) + '\n');
console.log(`${n} traduções aplicadas.`);
const faltam = Object.entries(g.termos).filter(([, t]) => !t.pt).map(([k]) => k);
if (faltam.length) console.log('Ainda sem tradução:', faltam.join(' | '));
