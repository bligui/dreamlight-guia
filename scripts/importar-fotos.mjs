// Converte as fotos colocadas em fotos/biomas e fotos/personagens para o formato do site.
// O nome do arquivo pode ser o nome em português ou em inglês (ex.: "Praia Deslumbrante.jpg", "mickey-mouse.png").
// Biomas → public/img/biomas/<id>.webp (1200×675); personagens → public/img/personagens/<id>.webp (256×256).
import sharp from 'sharp';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, parse } from 'node:path';

const slug = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, 'e').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const glossario = JSON.parse(readFileSync('data/glossario.json', 'utf8'));
const ptDe = (en) => glossario.termos[en]?.pt;

const biomas = JSON.parse(readFileSync('data/biomas.json', 'utf8'));
const personagens = JSON.parse(readFileSync('data/dvt/personagens.json', 'utf8'));
const listaPers = Array.isArray(personagens) ? personagens : (personagens.lista || Object.values(personagens));

const alvos = {
  biomas: biomas.map((b) => ({ id: b.id, nomes: [b.id, b.nomeEn, ptDe(b.nomeEn)] })),
  personagens: listaPers.map((p) => ({ id: p.id, nomes: [p.id, p.nomeEn, ptDe(p.nomeEn)] })),
};
const tamanho = { biomas: [1200, 675], personagens: [256, 256] };

for (const pasta of ['biomas', 'personagens']) {
  const dir = join('fotos', pasta);
  if (!existsSync(dir)) continue;
  const mapa = new Map();
  for (const a of alvos[pasta]) for (const n of a.nomes) if (n) mapa.set(slug(n), a.id);
  const feitos = new Set();
  for (const arq of readdirSync(dir)) {
    if (!/\.(png|jpe?g|webp|avif)$/i.test(arq)) continue;
    const id = mapa.get(slug(parse(arq).name));
    if (!id) { console.log(`? ${pasta}/${arq}: não reconheci o nome`); continue; }
    const [w, h] = tamanho[pasta];
    await sharp(join(dir, arq)).resize(w, h, { fit: 'cover', position: pasta === 'personagens' ? 'top' : 'centre' }).webp({ quality: 80, effort: 6 }).toFile(join('public', 'img', pasta, `${id}.webp`));
    feitos.add(id);
    console.log(`✓ ${pasta}/${arq} → ${id}`);
  }
  const faltam = alvos[pasta].filter((a) => !feitos.has(a.id) && !existsSync(join('public', 'img', pasta, `${a.id}.webp`)));
  console.log(`${pasta}: ${faltam.length} ainda sem foto${faltam.length ? ' → ' + faltam.map((a) => a.nomes[2] || a.nomes[1]).join(', ') : ''}\n`);
}
