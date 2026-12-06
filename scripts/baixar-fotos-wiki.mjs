// Baixa da Dreamlight Valley Wiki as imagens que ainda faltam (lidas de fotos/LISTA-DE-FOTOS.txt)
// e salva em fotos/<pasta>/<nome em inglês>.<ext>. Depois rode "npm run fotos" para colocá-las no site.
//
//   node scripts/baixar-fotos-wiki.mjs            -> baixa
//   node scripts/baixar-fotos-wiki.mjs --simular  -> só mostra qual arquivo da wiki seria usado
//
// Usa o mesmo acesso educado de lib/wiki-api.mjs (uma requisição por vez, com pausa, e cache em .cache/).
import fs from 'node:fs/promises';
import path from 'node:path';
import { pagina, prefetch, urlsDeArquivos, baixar } from './lib/wiki-api.mjs';
import { infobox } from './lib/wikitext.mjs';

const simular = process.argv.includes('--simular');
const lista = await fs.readFile('fotos/LISTA-DE-FOTOS.txt', 'utf8');

// ---- lê a lista ----
const pedidos = [];
let pasta = null;
for (const linha of lista.split(/\r?\n/)) {
  const sec = linha.match(/^====.*pasta fotos\/(\w+)/);
  if (sec) { pasta = sec[1]; continue; }
  const it = linha.match(/^\s*\[ \]\s+(.+?)(?:\s{3}\(em inglês: (.+)\))?\s*$/);
  if (it && pasta) pedidos.push({ pasta, pt: it[1], en: (it[2] || it[1]).trim() });
}
console.log(`${pedidos.length} imagens na lista`);

// ---- descobre o arquivo de imagem de cada página ----
const limparArquivo = (v) => {
  if (!v) return null;
  let s = String(v).trim();
  const m = s.match(/\[\[(?:File|Image|Arquivo):([^|\]]+)/i);
  if (m) s = m[1];
  s = s.replace(/^(File|Image):/i, '').split('|')[0].trim();
  return /\.(png|jpe?g|webp|gif)$/i.test(s) ? s.replace(/_/g, ' ') : null;
};

await prefetch(pedidos.map((p) => p.en));
for (const p of pedidos) {
  const pg = await pagina(p.en);
  const ib = pg ? infobox(pg.wikitext) || {} : {};
  p.candidatos = [...new Set([
    limparArquivo(ib.image), limparArquivo(ib.icon), limparArquivo(ib.Image), limparArquivo(ib.portrait),
    `${p.en}.png`, `${p.en} Portrait.png`,
  ].filter(Boolean))];
}
const urls = await urlsDeArquivos([...new Set(pedidos.flatMap((p) => p.candidatos))]);

// ---- baixa ----
const seguro = (n) => n.replace(/[<>:"/\\|?*]/g, '').trim();
let ok = 0;
const faltou = [];
for (const p of pedidos) {
  const arq = p.candidatos.find((c) => urls[c]);
  if (!arq) { faltou.push(p); console.log(`! ${p.pasta}: ${p.en} — nenhuma imagem encontrada (tentei: ${p.candidatos.join(', ')})`); continue; }
  const ext = path.extname(urls[arq].url).split('?')[0].toLowerCase() || '.png';
  const destino = path.join('fotos', p.pasta, seguro(p.en) + ext);
  if (simular) { console.log(`${p.pasta}: ${p.en}  ←  ${arq}`); ok++; continue; }
  if (await fs.access(destino).then(() => true, () => false)) { ok++; continue; }
  const buf = await baixar(urls[arq].url);
  await fs.mkdir(path.dirname(destino), { recursive: true });
  await fs.writeFile(destino, buf);
  console.log(`✓ ${destino}  (${arq})`);
  ok++;
}
console.log(`\n${ok} prontas, ${faltou.length} sem imagem na wiki.`);
