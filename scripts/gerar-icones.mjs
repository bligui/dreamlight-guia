// Gera os ícones PNG do app (PWA) a partir de public/favicon.svg.
import sharp from 'sharp';
import { readFileSync } from 'node:fs';

const svg = readFileSync('public/favicon.svg');
for (const t of [192, 512]) {
  await sharp(svg, { density: 1200 }).resize(t, t).png().toFile(`public/icones/icone-${t}.png`);
}
// Versão "maskable": o desenho ocupa 80% e o fundo cobre tudo.
const fundo = { r: 0x2f, g: 0x3d, b: 0x7a, alpha: 1 };
const miolo = await sharp(svg, { density: 1200 }).resize(410, 410).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background: fundo } })
  .composite([{ input: miolo, gravity: 'center' }]).png().toFile('public/icones/icone-maskable-512.png');
await sharp(svg, { density: 1200 }).resize(180, 180).flatten({ background: fundo }).png().toFile('public/icones/apple-touch-icon.png');
console.log('Ícones gerados em public/icones/');
