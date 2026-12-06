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

// Imagem de prévia para redes sociais e WhatsApp (Open Graph), 1200×630.
const logo = await sharp(svg, { density: 1200 }).resize(220, 220).png().toBuffer();
const capa = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0d1533"/><stop offset=".6" stop-color="#2f3d7a"/><stop offset="1" stop-color="#6b5aa8"/></linearGradient></defs>
  <rect width="1200" height="630" fill="url(#g)"/>
  <g fill="#fff" opacity=".18"><circle cx="980" cy="120" r="3"/><circle cx="1080" cy="220" r="2"/><circle cx="900" cy="500" r="2.5"/><circle cx="160" cy="90" r="2"/><circle cx="1120" cy="420" r="3"/></g>
  <text x="380" y="285" font-family="Segoe UI, Arial, sans-serif" font-size="92" font-weight="800" fill="#ffffff">Guia do Vale</text>
  <text x="384" y="350" font-family="Segoe UI, Arial, sans-serif" font-size="34" fill="#dfe3ff">Disney Dreamlight Valley em português</text>
  <text x="384" y="400" font-family="Segoe UI, Arial, sans-serif" font-size="28" fill="#b9c0ee">Itens, receitas, biomas e bichinhos · guia de fã</text>
</svg>`);
await sharp(capa).composite([{ input: logo, left: 120, top: 190 }]).png().toFile('public/icones/compartilhar.png');
console.log('Prévia gerada em public/icones/compartilhar.png');
