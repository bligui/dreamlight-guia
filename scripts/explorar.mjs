// Ferramenta de apoio: mostra o infobox (e o nome PT) de páginas da wiki.
// Uso: node scripts/explorar.mjs "Tilapia" "Garnet"     (FULL=1 mostra o wikitext inteiro)
import { pagina } from './lib/wiki-api.mjs';
import { infobox, portugueseName } from './lib/wikitext.mjs';

for (const t of process.argv.slice(2)) {
  const p = await pagina(t);
  if (!p) { console.log(`### ${t}: NÃO ENCONTRADA`); continue; }
  console.log(`### ${p.titulo} (rev ${p.revid})  PT=${portugueseName(p.wikitext)}`);
  console.log(JSON.stringify(infobox(p.wikitext)));
  if (process.env.FULL) console.log(p.wikitext);
}
