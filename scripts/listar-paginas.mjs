// Ferramenta de apoio: mostra quantos títulos cada página-lista da wiki tem.
// Uso: node scripts/listar-paginas.mjs "Cooking" "Ingredients"
import { titulosDaLista } from './lib/listas.mjs';
for (const p of process.argv.slice(2)) {
  try {
    const t = await titulosDaLista(p);
    console.log(`### ${p}: ${t.length}`);
    console.log(t.join(' | '));
  } catch (e) { console.log(`### ${p}: ERRO ${e.message}`); }
}
