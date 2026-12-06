// Coleta bichinhos e personagens do JOGO BASE na Dreamlight Valley Wiki.
//   node scripts/coletar-extras.mjs [--sem-cache] [--sem-personagens] [--sem-imagens]
// Mesmas regras do coletar-wiki.mjs: só escreve em data/wiki/, public/img/ e acrescenta termos novos no glossário.
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { pagina, prefetch, urlsDeArquivos, baixar } from './lib/wiki-api.mjs';
import { infobox, portugueseName, clean, cleanList, num, findTemplate, findAllTemplates, parseTemplate, slug } from './lib/wikitext.mjs';
import { linhasDeTabelas, primeiroLink } from './lib/listas.mjs';
import { BIOMAS_BASE } from './lib/mapas.mjs';

const args = new Set(process.argv.slice(2));
const usarCache = !args.has('--sem-cache');
const HOJE = new Date().toISOString().slice(0, 10);
const DATA = path.resolve('data');
const IMG = path.resolve('public/img');
const opts = { usarCache };

const lerJson = async (a, p) => { try { return JSON.parse(await fs.readFile(a, 'utf8')); } catch { return p; } };
const gravarJson = async (a, o) => { await fs.mkdir(path.dirname(a), { recursive: true }); await fs.writeFile(a, JSON.stringify(o, null, 2) + '\n'); };
const fonteDe = (p) => ({ nome: 'Dreamlight Valley Wiki', url: p.url, revisao: p.revid, licenca: 'CC BY-NC-SA 4.0' });

// ---------- glossário (mesma regra do coletor principal) ----------
const glossarioArq = path.join(DATA, 'glossario.json');
const glossario = await lerJson(glossarioArq, { termos: {} });
function registrarTermo(en, ptOficial, fonte = 'wiki: Names in Other Languages (Por)') {
  const atual = glossario.termos[en];
  if (!atual) {
    glossario.termos[en] = ptOficial ? { pt: ptOficial, oficial: true, fonte, revisado: false } : { pt: null, oficial: false, fonte: 'tradução pendente', revisado: false };
    return;
  }
  if (atual.revisado) return;
  if (ptOficial && !atual.oficial) glossario.termos[en] = { ...atual, pt: ptOficial, oficial: true, fonte };
}

// ---------- imagens ----------
const pendentes = [];
const semImagens = args.has('--sem-imagens');
const imagemDe = (tipo, id, arq) => {
  if (semImagens) { const rel = `${tipo}/${id}.webp`; return fsSync.existsSync(path.join(IMG, rel)) ? rel : null; }
  if (!arq) return null; const rel = `${tipo}/${id}.webp`; pendentes.push({ arq: arq.replace(/_/g, ' '), rel }); return rel; };
async function processarImagens() {
  const anteriores = await lerJson(path.join(DATA, 'wiki/_imagens.json'), {});
  const urls = await urlsDeArquivos([...new Set(pendentes.map((p) => p.arq))], opts);
  for (const p of pendentes) {
    const info = urls[p.arq];
    if (!info) { console.warn(`  ! imagem não encontrada: ${p.arq}`); continue; }
    const destino = path.join(IMG, p.rel);
    const existe = await fs.access(destino).then(() => true, () => false);
    if (!(existe && anteriores[p.rel] === info.sha1)) {
      const buf = await baixar(info.url);
      await fs.mkdir(path.dirname(destino), { recursive: true });
      await sharp(buf).resize(160, 160, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 80, effort: 6 }).toFile(destino);
      console.log(`  imagem: ${p.rel}`);
    }
    anteriores[p.rel] = info.sha1;
  }
  await gravarJson(path.join(DATA, 'wiki/_imagens.json'), anteriores);
}

// ---------- bichinhos ----------
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
function horarioPt(txt) {
  const t = clean(txt);
  if (!t || /^n\/?a$/i.test(t)) return null;
  if (/all day/i.test(t)) return 'Dia todo';
  const h = (s) => { const m = s.trim().match(/^(\d{1,2})\s*(AM|PM)$/i); if (!m) return s; let n = Number(m[1]) % 12; if (/PM/i.test(m[2])) n += 12; return `${n}h`; };
  const m = t.match(/^(.+?)\s+(?:to|-|–)\s+(.+)$/i);
  return m ? `${h(m[1])}–${h(m[2])}` : t;
}

// Mesmos ids e nomes (no singular) dos dados que o site já usa.
const ESPECIE = { Squirrels: 'Squirrel', Rabbits: 'Rabbit', 'Sea Turtles': 'Sea Turtle', Raccoons: 'Raccoon', Crocodiles: 'Crocodile', Sunbirds: 'Sunbird', Foxes: 'Fox', Ravens: 'Raven' };
// Cores raras: a wiki diz no texto ("[[White Squirrel]] is the rarest color..."). Pega os links da frase.
function coresRaras(wikitext) {
  const raras = new Set();
  for (const m of wikitext.matchAll(/[^\n.]*\brare(?:st)?\b[^\n.]*/gi)) for (const l of m[0].matchAll(/\[\[([^\]|#]+)/g)) raras.add(l[1].trim());
  return raras;
}

async function coletarBichinho(titulo) {
  const p = await pagina(titulo, opts);
  if (!p) { console.warn(`  ! não existe: ${titulo}`); return null; }
  const ib = infobox(p.wikitext) || {};
  const biomas = cleanList(ib.found).map((b) => BIOMAS_BASE[b]).filter(Boolean);
  if (!biomas.length) { console.log(`  - fora do jogo base: ${titulo} (${clean(ib.found)})`); return null; }
  registrarTermo(p.titulo, portugueseName(p.wikitext));
  // "Menu Icon ..." é só o ícone de uma categoria (flores, pratos), não um item.
  const favEn = (clean(ib.favfood) || '').startsWith('Menu Icon') ? null : clean(ib.favfood) || null;
  if (favEn) registrarTermo(favEn, null);
  const variantes = [];
  const raras = coresRaras(p.wikitext);
  for (const cel of linhasDeTabelas(p.wikitext)) {
    if (cel.length < 9) continue;
    const nomeV = primeiroLink(cel[1]) || primeiroLink(cel[0]);
    if (!nomeV) continue;
    const agenda = {};
    cel.slice(2, 9).forEach((c, k) => { agenda[DIAS[k]] = horarioPt(c.replace(/^[^|]*\|/, '')); });
    const arq = (cel[0].match(/\[\[File:([^|\]]+)/) || [])[1];
    registrarTermo(nomeV, null);
    variantes.push({ id: slug(nomeV), nomeEn: nomeV, raro: raras.has(nomeV), imagem: imagemDe('bichinhos', slug(nomeV), arq), agenda });
  }
  const metodo = (p.wikitext.match(/===\s*Feeding Method\s*===\s*\n'''([^']+)'''/) || [])[1] || null;
  return {
    id: slug(ESPECIE[p.titulo] || p.titulo),
    nomeEn: ESPECIE[p.titulo] || p.titulo,
    biomas,
    comidaFavorita: favEn ? { ref: slug(favEn), nomeEn: favEn } : null,
    comidasQueGostaEn: clean(ib.likedfoods).replace(/\n/g, ' ') || null,
    alimentacoesMin: num(ib.minfeedings),
    metodoAlimentacaoEn: metodo,
    variantes,
    imagem: variantes[0]?.imagem || null,
    fonte: fonteDe(p),
    verificadoEm: HOJE,
  };
}

// ---------- personagens ----------
async function listaPersonagensBase() {
  const p = await pagina('Characters', opts);
  const ini = p.wikitext.indexOf('[[Dreamlight Valley]]</span>==');
  const resto = p.wikitext.slice(ini + 10);
  const fim = resto.search(/\n==[^=]/);
  const trecho = resto.slice(0, fim > 0 ? fim : undefined);
  const nomes = new Set();
  for (const m of trecho.matchAll(/\{\{(?:name|character|inlineIcon)\|([^|}]+)/gi)) nomes.add(m[1].trim());
  for (const m of trecho.matchAll(/\[\[(?!File:|Category:|:)([^\]|#]+)/g)) nomes.add(m[1].trim());
  return [...nomes];
}

function secao(wikitext, titulo, nivel = 3) {
  const marca = '='.repeat(nivel);
  const re = new RegExp(`\\n${marca}\\s*${titulo}\\s*${marca}\\s*\\n`);
  const m = wikitext.match(re);
  if (!m) return '';
  const resto = wikitext.slice(m.index + m[0].length);
  const fim = resto.search(new RegExp(`\\n={2,${nivel}}[^=]`));
  return resto.slice(0, fim > 0 ? fim : undefined);
}

async function coletarPersonagem(titulo) {
  const p = await pagina(titulo, opts);
  if (!p) return null;
  const ib = infobox(p.wikitext);
  if (!ib || !/character/i.test(ib.type || '') || !/Dreamlight Valley/i.test(ib.collection || '')) return null;
  registrarTermo(p.titulo, portugueseName(p.wikitext));
  // Missões de amizade: títulos das predefinições {{quest|...}} da seção "Friendship Quests".
  const sec = secao(p.wikitext, 'Friendship Quests');
  const missoes = [];
  for (const q of findAllTemplates(sec, 'quest')) {
    const t = parseTemplate(q);
    const nome = t.positional[0];
    if (!nome || missoes.some((x) => x.nomeEn === nome)) continue;
    const nivel = num(t.named.level);
    missoes.push({ nomeEn: nome, nivelAmizade: nivel, expansao: t.named.expansion || null });
  }
  return {
    id: slug(p.titulo),
    nomeEn: p.titulo,
    universoEn: clean(ib.universe) || null,
    companheiroEn: clean(ib.companions) || null,
    missoes: missoes.filter((m) => !m.expansao),
    imagem: imagemDe('personagens', slug(p.titulo), ib.image),
    fonte: fonteDe(p),
    verificadoEm: HOJE,
  };
}

// Objetivos de uma missão: itens pedidos ({{ObjectivesRow|...}} costuma trazer item e quantidade).
async function coletarMissao(nomeEn) {
  const p = await pagina(nomeEn, opts);
  if (!p) return { nomeEn, itens: [], fonte: null };
  const itens = [];
  for (const linha of findAllTemplates(p.wikitext, 'ObjectivesRow')) {
    const t = parseTemplate(linha);
    const item = clean(t.positional[0] || '');
    const qtd = num(t.positional[1]);
    if (item && qtd) itens.push({ nomeEn: item, ref: slug(item), qtd });
  }
  for (const m of p.wikitext.matchAll(/\{\{(?:name|inlineIcon)\|([^|}]+)\|(\d+)\}\}/g)) {
    if (!itens.some((i) => i.nomeEn === m[1].trim())) itens.push({ nomeEn: m[1].trim(), ref: slug(m[1]), qtd: Number(m[2]) });
  }
  itens.forEach((i) => registrarTermo(i.nomeEn, null));
  registrarTermo(nomeEn, portugueseName(p.wikitext));
  return { nomeEn, itens, fonte: fonteDe(p) };
}

// ---------- principal ----------
const especies = ['Squirrels', 'Rabbits', 'Sea Turtles', 'Raccoons', 'Crocodiles', 'Sunbirds', 'Foxes', 'Ravens', 'Geese', 'Skunks', 'Hedgehogs', 'Capybaras', 'Cobras', 'Monkeys', 'Owls', 'Pegasi', 'Baby Dragons', 'Bees'];
await prefetch(especies, opts);
const bichinhos = [];
for (const e of especies) { const b = await coletarBichinho(e); if (b) bichinhos.push(b); }
console.log(`Bichinhos (espécies do jogo base): ${bichinhos.length}`);

const personagens = [];
if (!args.has('--sem-personagens')) {
  const nomes = await listaPersonagensBase();
  console.log(`Candidatos a personagem: ${nomes.length}`);
  await prefetch(nomes, opts);
  for (const n of nomes) { const c = await coletarPersonagem(n); if (c) personagens.push(c); }
  console.log(`Personagens do jogo base: ${personagens.length}`);
  if (args.has('--missoes')) {
    await prefetch([...new Set(personagens.flatMap((c) => c.missoes.map((m) => m.nomeEn)))], opts);
    for (const c of personagens) for (const m of c.missoes) Object.assign(m, await coletarMissao(m.nomeEn));
  }
}

if (!semImagens) await processarImagens();
await gravarJson(path.join(DATA, 'wiki/bichinhos.json'), bichinhos);
if (personagens.length) await gravarJson(path.join(DATA, 'wiki/personagens.json'), personagens.sort((a, b) => a.nomeEn.localeCompare(b.nomeEn)));
glossario.termos = Object.fromEntries(Object.entries(glossario.termos).sort(([a], [b]) => a.localeCompare(b)));
await gravarJson(glossarioArq, glossario);
console.log('Pronto.');
