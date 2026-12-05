// Importa os FATOS (nomes, números, ingredientes, horários) do DDV Tracker (ddvtracker.com)
// e grava em data/ddvt/*.json, no mesmo formato dos dados da wiki.
//
// O site guarda os dados dentro do próprio arquivo JavaScript. Este script baixa a página
// /recipes, descobre o arquivo principal e lê só os blocos de dados — sem executar o site.
// Só entra o jogo base (game "base" / coleção "Dreamlight Valley").
//
// Uso:  npm run importar:ddvt            (dados)
//       npm run importar:ddvt -- --imagens   (também baixa os ícones que faltam, 1 por segundo)
//
// Regras: dados da wiki vencem os do DDV Tracker (mesmo id); correções manuais vencem tudo;
// o glossário nunca tem termos revisados alterados; nada é apagado (marca removidoDaFonte).
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import sharp from 'sharp';
import { slug } from './lib/wikitext.mjs';
import { BIOMAS_BASE } from './lib/mapas.mjs';

const RAIZ = path.resolve(import.meta.dirname, '..');
const DATA = path.join(RAIZ, 'data');
const CACHE = path.join(RAIZ, '.cache', 'ddvt');
const IMG = path.join(RAIZ, 'public', 'img');
const SITE = 'https://ddvtracker.com';
const UA = 'dreamlight-guia-fansite/0.1 (site de fã sem fins lucrativos; github.com/bligui/dreamlight-guia)';
const HOJE = new Date().toISOString().slice(0, 10);
const COM_IMAGENS = process.argv.includes('--imagens');
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

const lerJson = async (a, padrao) => { try { return JSON.parse(await fs.readFile(a, 'utf8')); } catch { return padrao; } };
const gravarJson = async (a, d) => { await fs.mkdir(path.dirname(a), { recursive: true }); await fs.writeFile(a, JSON.stringify(d, null, 2) + '\n', 'utf8'); };

async function baixarTexto(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(`${r.status} em ${url}`);
  return r.text();
}

// ---------- leitura do bundle ----------
async function bundle() {
  await fs.mkdir(CACHE, { recursive: true });
  const html = await baixarTexto(`${SITE}/recipes`);
  const nome = html.match(/\/assets\/(index-[\w-]+\.js)/)?.[1];
  if (!nome) throw new Error('Não achei o arquivo principal do DDV Tracker na página /recipes.');
  const local = path.join(CACHE, nome);
  try { return await fs.readFile(local, 'utf8'); } catch {}
  await espera(1500);
  const js = await baixarTexto(`${SITE}/assets/${nome}`);
  await fs.writeFile(local, js, 'utf8');
  return js;
}

function fimDoLiteral(s, ini) {
  let prof = 0, str = null;
  for (let i = ini; i < s.length; i++) {
    const c = s[i];
    if (str) { if (c === '\\') { i++; continue; } if (c === str) str = null; continue; }
    if (c === '"' || c === "'" || c === '`') { str = c; continue; }
    if ('[{('.includes(c)) prof++;
    else if (']})'.includes(c)) { prof--; if (prof === 0) return i + 1; }
  }
  return -1;
}

/** Devolve todos os arrays de objetos {id:...} do bundle, avaliados como dados puros. */
function arraysDeDados(src) {
  const vals = {};
  const proxy = new Proxy(vals, {
    has: (t, k) => typeof k === 'string' && !(k in globalThis),
    get: (t, k) => (k === Symbol.unscopables ? undefined : k in t ? t[k] : `$ref:${String(k)}`),
  });
  const ctx = vm.createContext({ __p: proxy });
  const avaliar = (lit) => vm.runInContext(`with(__p){(${lit})}`, ctx, { timeout: 2000 });
  // constantes simples usadas dentro dos arrays (horários, textos, Y=(...a)=>a)
  const reDef = /[,{;\s]([A-Za-z_$][\w$]{0,3})=(\[\[[\d,\[\]]*\]\]|null|"(?:[^"\\]|\\.)*"|\(\.\.\.a\)=>a)(?=[,;])/g;
  for (const m of src.matchAll(reDef)) { try { vals[m[1]] = avaliar(m[2]); } catch {} }
  const out = [];
  for (const m of src.matchAll(/[,{;\s]([A-Za-z_$][\w$]{0,3})=\[\{id:"/g)) {
    const ini = m.index + m[0].length - '[{id:"'.length;
    const fim = fimDoLiteral(src, ini);
    if (fim < 0) continue;
    try { const a = avaliar(src.slice(ini, fim)); if (Array.isArray(a) && a.length >= 3) out.push(a); } catch {}
  }
  return out;
}

const achar = (arrays, chaves) => arrays.find((a) => chaves.every((k) => k in a[0]));
/** Alguns nomes vêm com entidades HTML (ex.: "&amp;"). */
const texto = (s) => (typeof s === 'string' ? s.replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"') : s);
const limpar = (v) => (Array.isArray(v) ? v.map(limpar) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, limpar(x)])) : texto(v));

// ---------- mapas ----------
const CAT_ING = { 'Dairy & Oil': 'laticinio', 'Spices & Herbs': 'especiaria', 'Sweets': 'adocante', 'Grains': 'grao', 'Vegetables': 'vegetal', 'Fruit': 'fruta', 'Seafood': 'fruto-do-mar' };
const ORIGEM = { 'Chez Remy Pantry': ['chez-remy'], "Goofy's Stall": ['barraca-pateta', 'jardinagem'], 'Fishing Ripples': ['pesca'] };
const GEN = {
  'Any Fish': ['peixe', 'Fish'], 'Any Seafood': ['fruto-do-mar', 'Seafood'], 'Any Fruit': ['fruta', 'Fruit'],
  'Any Vegetable': ['vegetal', 'Vegetables'], 'Any Spice': ['especiaria', 'Spices'], 'Any Grain': ['grao', 'Grains'],
  'Any Dairy or Oil': ['laticinio', 'Dairy and Oil'], 'Any Sweet': ['adocante', 'Sweet'], 'Any Ice': ['gelo', 'Ice'],
};
const CAT_RECEITA = { 'Appetizers': 'entrada', 'Entrées': 'prato-principal', 'Desserts': 'sobremesa' };
// Ingredientes citados nas receitas mas sem ficha no DDV Tracker: só sabemos o que são.
const PEIXES = ['Anglerfish', 'Bass', 'Bream', 'Carp', 'Cod', 'Fugu', 'Herring', 'Kingfish', 'Lancetfish', 'Perch', 'Rainbow Trout', 'Sole', 'Swordfish', 'Tuna', 'Walleye', 'White Sturgeon', 'Here and There Fish'];
// Itens que só aparecem em eventos (receitas com eles ficam marcadas como "de evento").
const EVENTO = ['Egg-cellent Fruit', 'Spring V-EGG-etable', 'Wild Spring Egg', 'Festive Cocoa Bean', 'Blue Marshmallow', 'Pink Marshmallow', 'Here and There Fish'];

const biomaDe = (txt) => BIOMAS_BASE[String(txt).replace(/\s*\(.*\)\s*$/, '').trim()] || null;
const fonteDe = (rota) => ({ nome: 'DDV Tracker', url: `${SITE}${rota}` });

// ---------- glossário ----------
const glossario = await lerJson(path.join(DATA, 'glossario.json'), { termos: {} });
const termosNovos = [];
function registrarTermo(en) {
  if (glossario.termos[en]) return;
  glossario.termos[en] = { pt: null, oficial: false, fonte: 'tradução pendente', revisado: false };
  termosNovos.push(en);
}

// ---------- conversão ----------
const src = await bundle();
const arrays = arraysDeDados(src).map(limpar);
const recDdvt = achar(arrays, ['stars', 'ingredients', 'collection']);
const ingDdvt = achar(arrays, ['sourceType', 'vendorOrStall', 'biomes']);
const semDdvt = achar(arrays, ['cropId', 'growTimeMinutes']);
const bichDdvt = achar(arrays, ['species', 'schedule', 'favoriteFood']);
if (!recDdvt || !ingDdvt || !semDdvt || !bichDdvt) throw new Error('O formato do DDV Tracker mudou: algum bloco de dados não foi encontrado.');

const imagensQuero = []; // { rel, url }

// Itens com ficha
const itens = new Map();
for (const g of ingDdvt.filter((x) => x.game === 'base')) {
  const id = slug(g.name);
  const sem = semDdvt.find((s) => s.game === 'base' && s.cropId === g.id);
  const biomas = [...new Set((g.biomes || []).map(biomaDe).filter(Boolean))];
  const origens = ORIGEM[g.sourceType] || (/^Foraged/.test(g.sourceType) ? ['coleta'] : []);
  const bLoja = biomaDe((g.vendorOrStall || '').match(/\(([^)]+)\)/)?.[1] || '');
  const lojas = origens.includes('barraca-pateta') && bLoja ? [{ loja: 'barraca-pateta', bioma: bLoja }] : [];
  if (sem) registrarTermo(sem.name);
  registrarTermo(g.name);
  itens.set(id, {
    id, nomeEn: g.name, tipo: 'ingredient', categoria: CAT_ING[g.category] || null, biomas, origens, lojas, lagos: [],
    energia: g.energy || null,
    precoVenda: sem?.cropSellPrice ?? g.sellPrice ?? null,
    precoCompra: g.buyPrice ?? null,
    semente: sem?.name || null,
    tempoCrescimentoMin: sem?.growTimeMinutes ?? null,
    tempoReaparecimentoMin: null, horario: null, plataformas: null,
    imagem: `itens/${id}.webp`,
    // Conferência com a wiki mostrou erros de energia e de preço de venda nas fichas de ingredientes
    // do DDV Tracker; tempo de crescimento e preços das sementes bateram.
    aConferir: sem ? ['energia'] : ['energia', 'precoVenda', 'precoCompra'],
    fonte: fonteDe(`/ingredients/${g.id}`), verificadoEm: HOJE,
  });
  imagensQuero.push({ rel: `itens/${id}.webp`, url: `${SITE}/images/ingredients/${g.id}.png` });
}

// Receitas
const genericosUsados = new Set();
const receitas = [];
for (const r of recDdvt.filter((x) => x.collection === 'Dreamlight Valley')) {
  const id = slug(r.name);
  registrarTermo(r.name);
  const agrupados = new Map();
  for (const nomeIng of r.ingredients) {
    const g = GEN[nomeIng];
    const chave = g ? `g:${g[0]}` : `i:${slug(nomeIng)}`;
    const atual = agrupados.get(chave);
    if (atual) { atual.qtd++; continue; }
    if (g) { genericosUsados.add(nomeIng); agrupados.set(chave, { tipo: 'generico', ref: g[0], nomeEn: nomeIng, qtd: 1 }); }
    else {
      agrupados.set(chave, { tipo: 'item', ref: slug(nomeIng), nomeEn: nomeIng, qtd: 1 });
      if (!itens.has(slug(nomeIng))) {
        const peixe = PEIXES.includes(nomeIng);
        registrarTermo(nomeIng);
        itens.set(slug(nomeIng), {
          id: slug(nomeIng), nomeEn: nomeIng, tipo: 'ingredient', categoria: peixe ? 'peixe' : null, biomas: [],
          origens: peixe ? ['pesca'] : [], lojas: [], lagos: [], energia: null, precoVenda: null, precoCompra: null,
          semente: null, tempoCrescimentoMin: null, tempoReaparecimentoMin: null, horario: null, plataformas: null,
          imagem: `itens/${slug(nomeIng)}.webp`, incompleto: true,
          fonte: fonteDe(`/recipes/${r.id}`), verificadoEm: HOJE,
        });
        imagensQuero.push({ rel: `itens/${slug(nomeIng)}.webp`, url: `${SITE}/images/ingredients/${slug(nomeIng)}.png` });
      }
    }
  }
  const ingredientes = [...agrupados.values()];
  const deEvento = r.ingredients.some((n) => EVENTO.includes(n));
  receitas.push({
    id, nomeEn: r.name, categoria: CAT_RECEITA[r.category] || null, estrelas: r.stars, energia: r.energy, precoVenda: r.sellPrice,
    ingredientes, valoresMinimos: ingredientes.some((i) => i.tipo === 'generico'),
    desbloqueio: deEvento ? { tipo: 'especial', notaPt: 'Receita de evento: alguns ingredientes só aparecem durante o evento.' } : { tipo: 'cozinhar' },
    plataformas: null, imagem: `receitas/${id}.webp`, fonte: fonteDe(`/recipes/${r.id}`), verificadoEm: HOJE,
  });
  imagensQuero.push({ rel: `receitas/${id}.webp`, url: `${SITE}/images/recipes/${r.id}.png` });
}

// Genéricos que a wiki ainda não trouxe
const genericosWiki = await lerJson(path.join(DATA, 'wiki/genericos.json'), []);
const genericos = [];
for (const nomeEn of genericosUsados) {
  const [gid, termoBase] = GEN[nomeEn];
  if (genericosWiki.some((g) => g.id === gid)) continue;
  registrarTermo(nomeEn);
  genericos.push({ id: gid, nomeEn: termoBase, termo: nomeEn, imagem: null, fonte: fonteDe('/recipes'), verificadoEm: HOJE });
}

// Bichinhos (uma ficha por espécie, com as cores como variantes)
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
const faixa = ([a, b]) => (a === 0 && b === 24 ? 'Dia todo' : `${a}h–${b === 24 ? 0 : b}h`);
const especies = new Map();
for (const c of bichDdvt.filter((x) => x.game === 'base')) {
  const bioma = biomaDe(c.region);
  if (!bioma) continue; // bichinhos de evento (sem bioma fixo) ficam de fora por enquanto
  const id = slug(c.species);
  if (!especies.has(id)) {
    registrarTermo(c.species);
    const favId = slug(c.favoriteFood);
    especies.set(id, {
      id, nomeEn: c.species, biomas: [bioma],
      comidaFavorita: { ref: favId, nomeEn: c.favoriteFood },
      comidaAceitaEn: c.likedFood || null,
      alimentacoesMin: null, imagem: null, variantes: [],
      fonte: fonteDe('/'), verificadoEm: HOJE,
    });
  }
  const esp = especies.get(id);
  registrarTermo(c.name);
  const agenda = {};
  (c.schedule || []).forEach((d, i) => { agenda[DIAS[i]] = Array.isArray(d) ? d.map(faixa).join(', ') : null; });
  const vid = slug(c.name);
  registrarTermo(c.favoriteFood);
  esp.variantes.push({ id: vid, nomeEn: c.name, comidaFavoritaEn: c.favoriteFood, imagem: `bichinhos/${vid}.webp`, agenda });
  if (esp.comidaFavorita && c.favoriteFood !== esp.comidaFavorita.nomeEn) esp.comidaFavorita = null; // varia por cor
  if (!esp.imagem) esp.imagem = `bichinhos/${vid}.webp`;
  imagensQuero.push({ rel: `bichinhos/${vid}.webp`, url: `${SITE}${c.image}`, tam: 160 });
}

// ---------- mesclagem segura (nunca apaga) ----------
function mesclar(anteriores, novos) {
  const porId = new Map(anteriores.map((r) => [r.id, r]));
  const novosIds = new Set(novos.map((n) => n.id));
  const mud = { novos: 0, alterados: 0 };
  for (const n of novos) {
    const a = porId.get(n.id);
    if (!a) mud.novos++;
    else if (JSON.stringify({ ...a, verificadoEm: 0 }) !== JSON.stringify({ ...n, verificadoEm: 0 })) mud.alterados++;
    porId.set(n.id, n);
  }
  for (const [id, a] of porId) if (!novosIds.has(id) && !a.removidoDaFonte) porId.set(id, { ...a, removidoDaFonte: HOJE });
  return { lista: [...porId.values()].sort((x, y) => x.id.localeCompare(y.id)), mud };
}

// ---------- imagens ----------
async function baixarImagens(lista) {
  const falhas = [];
  let novas = 0;
  for (const im of lista) {
    const destino = path.join(IMG, im.rel);
    try { await fs.access(destino); continue; } catch {}
    await espera(1000);
    try {
      const r = await fetch(im.url, { headers: { 'User-Agent': UA } });
      const tipo = r.headers.get('content-type') || '';
      if (!r.ok || !tipo.startsWith('image/')) { falhas.push(im.rel); continue; }
      const buf = Buffer.from(await r.arrayBuffer());
      await fs.mkdir(path.dirname(destino), { recursive: true });
      const t = im.tam || 128;
      await sharp(buf).resize(t, t, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 82, effort: 6 }).toFile(destino);
      novas++;
      if (novas % 25 === 0) console.log(`  ${novas} imagens…`);
    } catch { falhas.push(im.rel); }
  }
  return { novas, falhas };
}

const dir = path.join(DATA, 'ddvt');
const mI = mesclar(await lerJson(path.join(dir, 'itens.json'), []), [...itens.values()]);
const mR = mesclar(await lerJson(path.join(dir, 'receitas.json'), []), receitas);
const mB = mesclar(await lerJson(path.join(dir, 'bichinhos.json'), []), [...especies.values()]);

let resImg = null;
if (COM_IMAGENS) {
  const vistos = new Set();
  resImg = await baixarImagens(imagensQuero.filter((i) => !vistos.has(i.rel) && vistos.add(i.rel)));
}
// Sem imagem baixada: deixa o campo nulo (o site mostra um ícone neutro).
const temImg = async (rel) => { try { await fs.access(path.join(IMG, rel)); return true; } catch { return false; } };
for (const r of [...mI.lista, ...mR.lista]) if (r.imagem && !(await temImg(r.imagem))) r.imagem = null;
for (const b of mB.lista) {
  for (const v of b.variantes) if (v.imagem && !(await temImg(v.imagem))) v.imagem = null;
  b.imagem = b.variantes.find((v) => v.imagem)?.imagem || null;
}

await gravarJson(path.join(dir, 'itens.json'), mI.lista);
await gravarJson(path.join(dir, 'receitas.json'), mR.lista);
await gravarJson(path.join(dir, 'genericos.json'), genericos);
await gravarJson(path.join(dir, 'bichinhos.json'), mB.lista);
await gravarJson(path.join(DATA, 'glossario.json'), glossario);

console.log(`DDV Tracker → itens ${mI.lista.length} (+${mI.mud.novos}, ~${mI.mud.alterados}), receitas ${mR.lista.length} (+${mR.mud.novos}, ~${mR.mud.alterados}), bichinhos ${mB.lista.length} (+${mB.mud.novos}, ~${mB.mud.alterados}), genéricos novos ${genericos.length}`);
console.log(`Termos novos no glossário (sem tradução): ${termosNovos.length}`);
if (resImg) console.log(`Imagens novas: ${resImg.novas}; sem imagem na fonte: ${resImg.falhas.length}${resImg.falhas.length ? ' → ' + resImg.falhas.slice(0, 15).join(', ') + (resImg.falhas.length > 15 ? '…' : '') : ''}`);
