// Converte as fotos colocadas em fotos/itens, fotos/receitas, fotos/biomas e fotos/personagens para o formato do site.
// O nome do arquivo pode ser o nome em português ou em inglês (ex.: "Praia Deslumbrante.jpg", "mickey-mouse.png").
// Itens e receitas → 128×128 (fundo transparente); biomas → 1200×675; personagens → 256×256. Tudo em public/img/<pasta>/<id>.webp.
import sharp from 'sharp';
import { readdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join, parse } from 'node:path';

const slug = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, 'e').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const glossario = JSON.parse(readFileSync('data/glossario.json', 'utf8'));
const ptDe = (en) => glossario.termos[en]?.pt;

const biomas = JSON.parse(readFileSync('data/biomas.json', 'utf8'));
const personagens = JSON.parse(readFileSync('data/dvt/personagens.json', 'utf8'));
const listaPers = Array.isArray(personagens) ? personagens : (personagens.lista || Object.values(personagens));

const lerLista = (arq) => { try { const a = JSON.parse(readFileSync(arq, 'utf8')); return Array.isArray(a) ? a : (a.lista || Object.values(a)); } catch { return []; } };
const rotulos = JSON.parse(readFileSync('data/rotulos.json', 'utf8'));
const juntar = (arqs) => { const m = new Map(); for (const a of arqs) for (const x of lerLista(a)) if (x.id && !x.removidoDaFonte) m.set(x.id, { en: x.nomeEn, cat: x.categoria || m.get(x.id)?.cat }); return [...m].map(([id, v]) => ({ id, nomes: [id, v.en, ptDe(v.en)], cat: v.cat })); };
const alvos = {
  itens: juntar(['data/ddvt/itens.json', 'data/dvt/itens.json', 'data/wiki/itens.json']),
  receitas: juntar(['data/ddvt/receitas.json', 'data/wiki/receitas.json']),
  biomas: biomas.map((b) => ({ id: b.id, nomes: [b.id, b.nomeEn, ptDe(b.nomeEn)] })),
  personagens: listaPers.map((p) => ({ id: p.id, nomes: [p.id, p.nomeEn, ptDe(p.nomeEn)] })),
};
const tamanho = { biomas: [1200, 675], personagens: [256, 256], itens: [128, 128], receitas: [128, 128] };
const ajuste = { itens: 'contain', receitas: 'contain' };

const pendentes = {};
for (const pasta of ['itens', 'receitas', 'biomas', 'personagens']) {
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
    await sharp(join(dir, arq)).resize(w, h, { fit: ajuste[pasta] || 'cover', position: pasta === 'personagens' ? 'top' : 'centre', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 80, effort: 6 }).toFile(join('public', 'img', pasta, `${id}.webp`));
    feitos.add(id);
    console.log(`✓ ${pasta}/${arq} → ${id}`);
  }
  const faltam = alvos[pasta].filter((a) => !feitos.has(a.id) && !existsSync(join('public', 'img', pasta, `${a.id}.webp`)));
  console.log(`${pasta}: ${faltam.length} ainda sem foto`);
  pendentes[pasta] = faltam;
}

// Lista atualizada do que ainda falta, para ir marcando.
const nomePt = (a) => a.nomes[2] || a.nomes[1];
const linha = (a) => `  [ ] ${nomePt(a)}${a.nomes[2] && a.nomes[2] !== a.nomes[1] ? `   (em inglês: ${a.nomes[1]})` : ''}`;
const catPt = (c) => rotulos.categorias?.[c]?.pt || 'Outros';
const out = [
  'FOTOS QUE AINDA FALTAM NO GUIA DO VALE',
  `(lista gerada em ${new Date().toLocaleDateString('pt-BR')}; ela se atualiza sozinha toda vez que você roda "npm run fotos")`,
  '',
  'COMO FAZER',
  '1. Salve a imagem (jpg, png ou webp) na pasta certa, com o nome em português OU em inglês:',
  '     itens        → fotos/itens/         ex.: fotos/itens/Tilápia.png',
  '     receitas     → fotos/receitas/      ex.: fotos/receitas/Biscoito Meu Herói.png',
  '     biomas       → fotos/biomas/        ex.: fotos/biomas/Praia Deslumbrante.jpg',
  '     personagens  → fotos/personagens/   ex.: fotos/personagens/Mickey Mouse.png',
  '   Maiúsculas, acentos e espaços não importam. O nome em inglês ajuda a achar a imagem na busca.',
  '2. Rode no terminal: npm run fotos   (ou peça para o Claude)',
  '   O comando ajusta o tamanho, coloca no site e tira da lista o que já foi feito.',
  '',
  'DICAS',
  '  • Itens e receitas: o ícone do item, de preferência com fundo transparente (PNG).',
  '  • Biomas: uma imagem larga (paisagem) do lugar.',
  '  • Personagens: rosto ou meio corpo; o recorte é quadrado, puxando para cima.',
  '',
];
const total = Object.values(pendentes).reduce((s, l) => s + l.length, 0);
out.push(`TOTAL: ${total} fotos`, '');
for (const [pasta, titulo] of [['itens', 'ITENS E INGREDIENTES'], ['receitas', 'RECEITAS'], ['biomas', 'BIOMAS'], ['personagens', 'PERSONAGENS']]) {
  const l = pendentes[pasta] || [];
  out.push(`==== ${titulo} (${l.length}) — pasta fotos/${pasta} ====`);
  if (!l.length) { out.push('  Tudo pronto!', ''); continue; }
  if (pasta === 'itens') {
    const grupos = {};
    for (const a of l) (grupos[catPt(a.cat)] ||= []).push(a);
    for (const c of Object.keys(grupos).sort((x, y) => x.localeCompare(y, 'pt-BR'))) {
      out.push(`  -- ${c} --`, ...grupos[c].sort((x, y) => nomePt(x).localeCompare(nomePt(y), 'pt-BR')).map(linha));
    }
  } else out.push(...[...l].sort((x, y) => nomePt(x).localeCompare(nomePt(y), 'pt-BR')).map(linha));
  out.push('');
}
writeFileSync('fotos/LISTA-DE-FOTOS.txt', '﻿' + out.join('\r\n'));
console.log('Lista atualizada: fotos/LISTA-DE-FOTOS.txt');
