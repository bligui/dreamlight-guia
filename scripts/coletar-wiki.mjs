// Coletor de dados da Dreamlight Valley Wiki (somente JOGO BASE).
//
//   node scripts/coletar-wiki.mjs --amostra     -> coleta só a amostra definida abaixo
//   node scripts/coletar-wiki.mjs               -> coleta tudo (etapa 2)
//   opções: --sem-cache  (ignora o cache local e busca de novo)
//           --imagens N  (baixa no máximo N ícones que faltam; sem isso, não baixa imagens)
//   A wiki autorizou o robô pedindo poucas requisições seguidas: ver scripts/lib/wiki-api.mjs.
//
// Regras de segurança dos dados:
//  * Escreve SOMENTE em data/wiki/*.json, public/img/** e acrescenta termos novos em data/glossario.json.
//  * Nunca altera data/correcoes.json (correções manuais) nem termos do glossário com "revisado": true.
//  * Nunca apaga um registro que já existe: se ele sumir da wiki, ganha "removidoDaFonte": true para revisão humana.
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { pagina, prefetch, urlsDeArquivos, baixar, WIKI } from './lib/wiki-api.mjs';
import { infobox, portugueseName, clean, cleanList, num, findTemplate, parseTemplate, slug } from './lib/wikitext.mjs';
import { titulosDaLista } from './lib/listas.mjs';
import { BIOMAS_BASE, CATEGORIAS, GENERICOS, ORIGENS, LAGOS, CATEGORIAS_RECEITA } from './lib/mapas.mjs';

const argv = process.argv.slice(2);
const args = new Set(argv);
const MAX_IMAGENS = args.has('--imagens') ? Number(argv[argv.indexOf('--imagens') + 1]) || 20 : 0;
const usarCache = !args.has('--sem-cache');
const HOJE = new Date().toISOString().slice(0, 10);
const DATA = path.resolve('data');
const IMG = path.resolve('public/img');
const TAM_ICONE = 128;

const AMOSTRA = {
  receitas: [
    'Grilled Fish', 'Fish Pie', 'Pan-Seared Tilapia & Vegetables', 'Bouillabaisse', 'Seafood Pasta',
    'Apple Pie', 'Fruit Salad', 'Green Salad', 'Cheese Platter', 'Coffee',
  ],
  // além dos ingredientes que as receitas pedem:
  itensExtras: ['Carrot', 'Banana', 'Sugarcane', 'Salmon', 'Basil', 'Garnet', 'Iron Ore', 'Sunflower', 'Dandelion', 'Crab'],
};

// Tipos de página (campo "type" do infobox) que viram item no site.
const TIPOS_ITEM = /^(ingredient|foraging|gem|fish|flower|material|crafting material|mineral)s?$/i;
const descartes = [];
const tiposVistos = {};

// ---------- utilidades de arquivo ----------
async function lerJson(arq, padrao) {
  try { return JSON.parse(await fs.readFile(arq, 'utf8')); } catch { return padrao; }
}
async function gravarJson(arq, obj) {
  await fs.mkdir(path.dirname(arq), { recursive: true });
  await fs.writeFile(arq, JSON.stringify(obj, null, 2) + '\n');
}

// ---------- glossário ----------
const glossarioArq = path.join(DATA, 'glossario.json');
const glossario = await lerJson(glossarioArq, { termos: {} });
const termosNovos = [];
function registrarTermo(en, ptOficial, fonte) {
  const atual = glossario.termos[en];
  if (!atual) {
    glossario.termos[en] = ptOficial
      ? { pt: ptOficial, oficial: true, fonte, revisado: false }
      : { pt: null, oficial: false, fonte: 'tradução pendente', revisado: false };
    termosNovos.push(en);
    return;
  }
  if (atual.revisado) return; // correção manual: intocável
  if (ptOficial && !atual.oficial) {
    // havia uma tradução não oficial e agora a wiki traz o nome oficial
    glossario.termos[en] = { ...atual, pt: ptOficial, oficial: true, fonte };
  }
}

// ---------- imagens ----------
const pendentesImg = []; // { arquivoWiki, destino }
function imagemDe(tipo, id, arquivoWiki) {
  if (!arquivoWiki) return null;
  const rel = `${tipo}/${id}.webp`;
  pendentesImg.push({ arquivoWiki: arquivoWiki.replace(/_/g, ' '), rel });
  return rel;
}
async function processarImagens(anteriores) {
  // Só pergunta pela imagem quando o arquivo ainda não existe no site (nunca rebaixa ícone que já temos).
  const existe = async (rel) => fs.access(path.join(IMG, rel)).then(() => true, () => false);
  const faltando = [];
  for (const p of pendentesImg) if (!(await existe(p.rel))) faltando.push(p);
  const fila = faltando.slice(0, MAX_IMAGENS);
  console.log(`Ícones que faltam: ${faltando.length}; nesta execução: ${fila.length}`);
  if (!fila.length) return {};
  pendentesImg.length = 0; pendentesImg.push(...fila);
  const nomes = [...new Set(pendentesImg.map((p) => p.arquivoWiki))];
  const urls = await urlsDeArquivos(nomes, { usarCache });
  const shas = {};
  for (const p of pendentesImg) {
    const info = urls[p.arquivoWiki];
    if (!info) { console.warn(`  ! imagem não encontrada na wiki: ${p.arquivoWiki}`); continue; }
    shas[p.rel] = info.sha1;
    const destino = path.join(IMG, p.rel);
    const existe = await fs.access(destino).then(() => true, () => false);
    if (existe && anteriores[p.rel] === info.sha1) continue; // igual à última vez
    const buf = await baixar(info.url);
    await fs.mkdir(path.dirname(destino), { recursive: true });
    await sharp(buf).resize(TAM_ICONE, TAM_ICONE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp({ quality: 82, effort: 6 }).toFile(destino);
    console.log(`  imagem: ${p.rel}`);
  }
  return shas;
}

// ---------- leitura de campos ----------
function biomasDe(ib) {
  const bruto = [ib.biomes, ib.found, ib.location].filter(Boolean).join('\n');
  const lista = cleanList(bruto);
  const base = [...new Set(lista.map((b) => BIOMAS_BASE[b]).filter(Boolean))];
  const fora = lista.filter((b) => !BIOMAS_BASE[b]);
  return { base, fora };
}

function origensDe(ib) {
  const raw = ib.from || '';
  const origens = new Set();
  const lojas = [];
  for (const linha of clean(raw).split('\n')) {
    const nome = linha.replace(/\(.*?\)/g, '').replace(/\d+$/, '').trim();
    if (ORIGENS[nome]) origens.add(ORIGENS[nome]);
  }
  // Barraca do Pateta: a wiki costuma linkar a seção do bioma ("Goofy's Stall#Peaceful Meadow")
  for (const m of raw.matchAll(/Goofy's Stall#([^|{}\]]+)/g)) {
    const b = BIOMAS_BASE[m[1].trim()];
    if (b) lojas.push({ loja: 'barraca-pateta', bioma: b });
  }
  return { origens: [...origens], lojas };
}

function minutosDe(valor) {
  if (!valor) return null;
  const t = findTemplate(valor, 'growthTime');
  if (t) { const p = parseTemplate(t); return num(p.positional[0]); }
  return num(valor);
}

// Cor do círculo de pesca ("pool" no infobox). Vem como "Gold", "{{pool|Blue}}, can be {{pool|White}}"
// ou "{{pool|None}} or {{pool|White}}". None = água aberta, fora dos círculos.
const corDoCirculo = (c) => (/^none$/i.test(c) ? 'sem-circulo' : LAGOS[c[0].toUpperCase() + c.slice(1).toLowerCase()] || null);
const CORES_POOL = /\b(White|Blue|Gold|Green|Purple|Rainbow|None)\b/gi;
function lagosDe(valor) {
  if (!valor) return [];
  return [...new Set([...valor.matchAll(CORES_POOL)].map((m) => corDoCirculo(m[1])).filter(Boolean))];
}
// Cores que a wiki marca como "can be" (aparece às vezes ali, não é o lugar de costume).
function lagosAsVezesDe(valor) {
  const i = (valor || '').search(/can be/i);
  return i < 0 ? [] : lagosDe(valor.slice(i));
}

function ingredientesDe(valor) {
  const t = findTemplate(valor || '', 'IngredientList');
  let nomes;
  if (t) {
    const p = parseTemplate(t);
    nomes = (p.positional[0] || '').split(',').map((s) => s.trim()).filter(Boolean);
  } else {
    // Formato alternativo: uma linha por ingrediente, {{name|X}} ou {{ingredient|Categoria}}.
    // Linhas com "*" são só exemplos do genérico; nomes em itálico ('') são alternativas → ambíguo.
    const linhas = String(valor || '').split(/<br\s*\/?>|\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('*'));
    if (linhas.some((l) => l.startsWith("''"))) return null;
    nomes = [];
    for (const l of linhas) {
      const g = l.match(/\{\{\s*ingredient\s*\|\s*([^}|]+)/i);
      const n = l.match(/\{\{\s*name\s*\|\s*([^}|]+)/i);
      if (g) nomes.push(g[1].trim()); else if (n) nomes.push(n[1].trim());
    }
  }
  const cont = new Map();
  for (const n of nomes) cont.set(n, (cont.get(n) || 0) + 1);
  return [...cont].map(([nomeEn, qtd]) => {
    const g = GENERICOS[nomeEn];
    return g ? { tipo: 'generico', ref: g, nomeEn, qtd } : { tipo: 'item', ref: slug(nomeEn), nomeEn, qtd };
  });
}

function minimosDasVariantes(wikitext) {
  const i = wikitext.indexOf('Recipe Variants');
  if (i < 0) return null;
  const tabela = wikitext.slice(i, wikitext.indexOf('|}', i));
  const linhas = tabela.split(/\n\|-/).slice(1);
  let preco = null, energia = null;
  for (const l of linhas) {
    if (/\|\s*''\{\{name/.test(l)) continue; // itálico = item de evento
    const p = Number((l.match(/\{\{price\|([\d,]+)/) || [])[1]?.replace(/,/g, ''));
    const e = Number((l.match(/\{\{energy\|([\d,]+)/) || [])[1]?.replace(/,/g, ''));
    if (!p || p <= 1) continue;
    if (preco == null || p < preco) preco = p;
    if (e && (energia == null || e < energia)) energia = e;
  }
  return preco == null ? null : { preco, energia };
}

// ---------- coleta ----------
async function coletarItem(titulo) {
  const p = await pagina(titulo); // já veio no lote do prefetch
  if (!p) { console.warn(`  ! página não existe: ${titulo}`); return null; }
  const ib = infobox(p.wikitext);
  if (!ib) { console.warn(`  ! sem infobox: ${titulo}`); return null; }
  if (ib.collection && !/Dreamlight Valley/i.test(ib.collection)) {
    console.log(`  - ignorado (não é do jogo base: ${ib.collection}): ${titulo}`);
    return null;
  }
  const nomeEn = p.titulo;
  const id = slug(nomeEn);
  const tipoEn = clean(ib.type);
  if (!TIPOS_ITEM.test(tipoEn)) { descartes.push(`${titulo} (tipo "${tipoEn}")`); return null; }
  const catEn = clean(ib.ingtype || ib.category || ib.type);
  const { base, fora } = biomasDe(ib);
  const { origens, lojas } = origensDe(ib);
  // Só existe fora do jogo base (expansão/pacote pago)? Então fica de fora.
  const vendidoNoBase = lojas.length > 0 || origens.some((o) => ['chez-remy', 'barraca-gemas-aladdin', 'caravana-pateta'].includes(o));
  if (!base.length && fora.length && !vendidoNoBase) { descartes.push(`${titulo} (só em: ${fora.join(', ')})`); return null; }
  if (!ib.collection && !base.length && !vendidoNoBase) { descartes.push(`${titulo} (sem coleção nem bioma do jogo base)`); return null; }
  registrarTermo(nomeEn, portugueseName(p.wikitext), 'wiki: Names in Other Languages (Por)');
  const semente = ib.seed ? clean(ib.seed) : null;
  if (semente) registrarTermo(semente, null);
  tiposVistos[`${tipoEn} / ${catEn}`] = (tiposVistos[`${tipoEn} / ${catEn}`] || 0) + 1;
  return {
    id,
    nomeEn,
    tipo: clean(ib.type).toLowerCase() || null,
    categoria: CATEGORIAS[catEn] || slug(catEn) || null,
    biomas: base,
    ...(fora.length ? { _biomasForaDoJogoBase: fora } : {}),
    origens,
    lojas,
    lagos: lagosDe(ib.pool),
    lagosAsVezes: lagosAsVezesDe(ib.pool),
    energia: num(ib.energy),
    precoVenda: num(ib.sellprice),
    precoCompra: num(ib.buyprice),
    semente,
    tempoCrescimentoMin: minutosDe(ib.growtime),
    tempoReaparecimentoMin: minutosDe(ib.spawnTimer),
    horario: null,
    plataformas: null,
    imagem: imagemDe('itens', id, ib.image),
    fonte: { nome: 'Dreamlight Valley Wiki', url: p.url, revisao: p.revid, licenca: 'CC BY-NC-SA 4.0' },
    verificadoEm: HOJE,
  };
}

async function coletarReceita(titulo) {
  const p = await pagina(titulo); // já veio no lote do prefetch
  if (!p) { console.warn(`  ! página não existe: ${titulo}`); return null; }
  const ib = infobox(p.wikitext);
  if (!ib || !/meal/i.test(ib.type || '')) { console.warn(`  ! não parece receita: ${titulo}`); return null; }
  if (ib.collection && !/Dreamlight Valley/i.test(ib.collection)) {
    console.log(`  - ignorada (não é do jogo base: ${ib.collection}): ${titulo}`);
    return null;
  }
  const nomeEn = p.titulo;
  const id = slug(nomeEn);
  registrarTermo(nomeEn, portugueseName(p.wikitext), 'wiki: Names in Other Languages (Por)');
  // Desbloqueio: na wiki, receitas sem observação especial são aprendidas ao cozinhar a combinação.
  const ingredientes = ingredientesDe(ib.ingredients);
  if (!ingredientes?.length) { console.warn(`  ! ingredientes ambíguos ou não lidos, fica a outra fonte: ${titulo}`); return null; }
  // Receita com ingrediente "qualquer X": a wiki lista as variantes. O mínimo do infobox às vezes
  // vem de um ingrediente de evento (ex.: peixes "Festive", que valem 1 moeda); aqui o mínimo
  // considera só variantes do jogo base (linhas sem itálico e com preço maior que 1).
  const minimos = minimosDasVariantes(p.wikitext);
  const textoDesbloqueio =(p.wikitext.match(/[^.\n]*\b(unlock|learn|purchas)[^.\n]*\./i) || [null])[0];
  return {
    id,
    nomeEn,
    categoria: CATEGORIAS_RECEITA[clean(ib.category)] || null,
    estrelas: num(ib.stars),
    energia: minimos?.energia ?? num(ib.energy),
    precoVenda: minimos?.preco ?? num(ib.sellprice),
    ingredientes,
    // Com ingredientes genéricos, energia e preço dependem do que você usa: a wiki mostra o mínimo.
    valoresMinimos: ingredientes.some((i) => i.tipo === 'generico'),
    desbloqueio: textoDesbloqueio ? { tipo: 'especial', notaEn: clean(textoDesbloqueio) } : { tipo: 'cozinhar' },
    plataformas: null,
    imagem: imagemDe('receitas', id, ib.image),
    fonte: { nome: 'Dreamlight Valley Wiki', url: p.url, revisao: p.revid, licenca: 'CC BY-NC-SA 4.0' },
    verificadoEm: HOJE,
  };
}

async function coletarBarracasPateta() {
  const p = await pagina("Goofy's Stall", { usarCache });
  const inicio = p.wikitext.indexOf('==Dreamlight Valley Items Sold==');
  const resto = p.wikitext.slice(inicio + 10);
  const m = resto.match(/\n==[^=]/);
  const trecho = p.wikitext.slice(inicio, m ? inicio + 10 + m.index : undefined);
  const secoes = trecho.split(/\n===/).slice(1);
  const out = [];
  for (const s of secoes) {
    const titulo = clean(s.split('===')[0]);
    const bioma = BIOMAS_BASE[titulo];
    if (!bioma) continue;
    const sementes = [];
    const tabela = s.slice(0, s.indexOf('\n|}') > 0 ? s.indexOf('\n|}') : undefined);
    for (const linha of tabela.split('\n|-').slice(1)) {
      const cel = linha.split('\n|').map((c) => c.trim()).filter(Boolean);
      if (cel.length < 4) continue;
      const etapa = clean(cel[0]);
      const custo = /free/i.test(cel[1]) ? 0 : num(cel[1]);
      const nomes = [...cel[2].matchAll(/\{\{name\|([^}|]+)/gi)].map((m) => m[1].trim());
      const precos = [...cel[3].matchAll(/\{\{price\|(\d+)/gi)].map((m) => Number(m[1]));
      nomes.forEach((nome, k) => sementes.push({
        etapa, custoMelhoria: custo,
        ...(/\{\{cleanup/i.test(linha) ? { duvidaNaFonte: true } : {}),
        semente: nome, item: slug(nome.replace(/ Seed$/, '')),
        preco: precos[k] ?? precos[0] ?? null,
      }));
    }
    const rotativos = [...s.matchAll(/^\*\s*\{\{name\|([^}|]+)[^}]*\}\}\s*\(\{\{price\|(\d+)\}\}\)(?:\s*\(limit (\d+)\))?/gim)]
      .map((m) => ({ item: slug(m[1]), nomeEn: m[1].trim(), preco: Number(m[2]), limiteDiario: m[3] ? Number(m[3]) : null }));
    sementes.forEach((x) => registrarTermo(x.semente, null));
    out.push({ bioma, sementes, rotativos });
  }
  return { fonte: { nome: 'Dreamlight Valley Wiki', url: p.url, revisao: p.revid, licenca: 'CC BY-NC-SA 4.0' }, verificadoEm: HOJE, barracas: out };
}

// ---------- mesclagem segura ----------
function mesclar(anteriores, novos, idsColetados) {
  const porId = new Map(anteriores.map((r) => [r.id, r]));
  const mudancas = { novos: [], alterados: [] };
  for (const n of novos) {
    const a = porId.get(n.id);
    if (!a) { mudancas.novos.push(n.id); porId.set(n.id, n); continue; }
    const comparar = (r) => JSON.stringify({ ...r, verificadoEm: 0, fonte: { ...r.fonte, revisao: 0 } });
    if (comparar(a) !== comparar(n)) mudancas.alterados.push(n.id);
    porId.set(n.id, { ...n, ...(a.removidoDaFonte ? { removidoDaFonte: undefined } : {}) });
  }
  if (!args.has('--amostra')) {
    for (const [id, r] of porId) if (!idsColetados.has(id) && !r.removidoDaFonte) porId.set(id, { ...r, removidoDaFonte: HOJE });
  }
  return { lista: [...porId.values()].sort((x, y) => x.nomeEn.localeCompare(y.nomeEn)), mudancas };
}

// ---------- principal ----------
console.log(`Coletando (${args.has('--amostra') ? 'amostra' : 'completo'})...`);
const shasAnteriores = await lerJson(path.join(DATA, 'wiki/_imagens.json'), {});

const amostra = args.has('--amostra');
let titulosReceitas = AMOSTRA.receitas;
let titulosItens = AMOSTRA.itensExtras;
if (!amostra) {
  titulosReceitas = await titulosDaLista('Cooking', { opts: { usarCache } });
  titulosItens = [];
  for (const lista of ['Ingredients', 'Fish', 'Foraging', 'Gems']) {
    for (const t of await titulosDaLista(lista, { opts: { usarCache } })) if (!titulosItens.includes(t)) titulosItens.push(t);
  }
  console.log(`Páginas a conferir: ${titulosReceitas.length} receitas, ${titulosItens.length} itens.`);
}

await prefetch(titulosReceitas, { usarCache });
const receitas = [];
let n = 0;
for (const r of titulosReceitas) {
  const x = await coletarReceita(r); if (x) receitas.push(x);
  if (++n % 50 === 0) console.log(`  … ${n}/${titulosReceitas.length} receitas conferidas`);
}

const nomesItens = new Set(titulosItens);
for (const r of receitas) for (const i of r.ingredientes) if (i.tipo === 'item') nomesItens.add(i.nomeEn);
await prefetch([...nomesItens], { usarCache });
const itens = [];
n = 0;
for (const t of nomesItens) {
  const x = await coletarItem(t); if (x && !itens.some((i) => i.id === x.id)) itens.push(x);
  if (++n % 50 === 0) console.log(`  … ${n}/${nomesItens.size} itens conferidos`);
}

// genéricos
const genericos = [];
const genUsados = new Map();
for (const r of receitas) for (const i of r.ingredientes) if (i.tipo === 'generico') genUsados.set(i.ref, i.nomeEn);
for (const [id, nomeEn] of genUsados) {
  registrarTermo(`Any ${nomeEn}`, null);
  genericos.push({ id, nomeEn, termo: `Any ${nomeEn}`, imagem: imagemDe('genericos', id, `${nomeEn}.png`), fonte: { nome: 'Dreamlight Valley Wiki', url: `${WIKI}/Category:${encodeURIComponent(nomeEn)}` }, verificadoEm: HOJE });
}

const pateta = await coletarBarracasPateta();
for (const b of Object.keys(BIOMAS_BASE)) registrarTermo(b, null);

const antItens = await lerJson(path.join(DATA, 'wiki/itens.json'), []);
const antRec = await lerJson(path.join(DATA, 'wiki/receitas.json'), []);
const mItens = mesclar(antItens, itens, new Set(itens.map((i) => i.id)));
const mRec = mesclar(antRec, receitas, new Set(receitas.map((i) => i.id)));

const shas = await processarImagens(shasAnteriores);
// Ícone que ainda não foi baixado fica nulo (o site mostra a inicial, ou a foto posta à mão).
const temImg = async (rel) => fs.access(path.join(IMG, rel)).then(() => true, () => false);
for (const x of [...mItens.lista, ...mRec.lista, ...genericos]) if (x.imagem && !(await temImg(x.imagem))) x.imagem = null;

await gravarJson(path.join(DATA, 'wiki/itens.json'), mItens.lista);
await gravarJson(path.join(DATA, 'wiki/receitas.json'), mRec.lista);
await gravarJson(path.join(DATA, 'wiki/genericos.json'), genericos);
await gravarJson(path.join(DATA, 'wiki/pateta.json'), pateta);
await gravarJson(path.join(DATA, 'wiki/_imagens.json'), { ...shasAnteriores, ...shas });
glossario.termos = Object.fromEntries(Object.entries(glossario.termos).sort(([a], [b]) => a.localeCompare(b)));
await gravarJson(glossarioArq, glossario);

console.log(`\nItens: ${mItens.lista.length} (novos ${mItens.mudancas.novos.length}, alterados ${mItens.mudancas.alterados.length})`);
console.log(`Receitas: ${mRec.lista.length} (novas ${mRec.mudancas.novos.length}, alteradas ${mRec.mudancas.alterados.length})`);
const pend = Object.entries(glossario.termos).filter(([, t]) => !t.pt).map(([k]) => k);
console.log(`Termos novos no glossário: ${termosNovos.length}. Sem tradução ainda: ${pend.length}`);
if (pend.length) console.log('  ' + pend.join(' | '));
console.log('\nTipos/categorias aceitos:', JSON.stringify(tiposVistos));
await gravarJson(path.resolve('.cache/descartes.json'), descartes);
console.log(`Descartados (fora do jogo base ou não são itens): ${descartes.length} — lista em .cache/descartes.json`);
await gravarJson(path.resolve('.cache/ultima-coleta.json'),{ data: HOJE, itens: mItens.mudancas, receitas: mRec.mudancas, termosNovos });
