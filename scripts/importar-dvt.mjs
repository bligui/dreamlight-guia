// Importa os dados abertos do projeto "Dreamlight Valley Tracker" (GitHub, marianaciaparini),
// publicados sob CC BY-NC-SA 4.0 — a mesma licença deste site.
// https://github.com/marianaciaparini/dreamlight-valley-tracker
//
// O projeto guarda os dados em listas dentro de index.html. Este script baixa o arquivo de uma
// versão fixa (commit) e LÊ as listas como dados, sem executar nada (scripts/lib/literal.mjs).
//
// Grava em data/dvt/:
//   itens.json       peixes, plantações, coleta, gemas e minérios, flores, materiais
//   personagens.json personagens do jogo base e os nomes das missões de amizade
//   bichinhos-notas.json horários que divergem do DDV Tracker
//
// Ordem de prioridade no site: DDV Tracker < este projeto < wiki < correções manuais.
// Uso: npm run importar:dvt            (usa a versão mais recente do repositório)
//      npm run importar:dvt -- <commit>  (fixa uma versão)
import fs from 'node:fs/promises';
import path from 'node:path';
import { slug } from './lib/wikitext.mjs';
import { BIOMAS_BASE, LAGOS } from './lib/mapas.mjs';
import { lerConstante } from './lib/literal.mjs';

const RAIZ = path.resolve(import.meta.dirname, '..');
const DATA = path.join(RAIZ, 'data');
const REPO = 'marianaciaparini/dreamlight-valley-tracker';
const HOJE = new Date().toISOString().slice(0, 10);
const UA = 'dreamlight-guia-fansite/0.1 (github.com/bligui/dreamlight-guia)';

const lerJson = async (a, padrao) => { try { return JSON.parse(await fs.readFile(a, 'utf8')); } catch { return padrao; } };
const gravarJson = async (a, d) => { await fs.mkdir(path.dirname(a), { recursive: true }); await fs.writeFile(a, JSON.stringify(d, null, 2) + '\n', 'utf8'); };

// ---------- download ----------
async function versaoAtual() {
  const r = await fetch(`https://api.github.com/repos/${REPO}/commits/main`, { headers: { 'User-Agent': UA, Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error(`GitHub respondeu ${r.status}`);
  return (await r.json()).sha;
}
const commit = process.argv[2] || (await versaoAtual());
const r = await fetch(`https://raw.githubusercontent.com/${REPO}/${commit}/index.html`, { headers: { 'User-Agent': UA } });
if (!r.ok) throw new Error(`Não consegui baixar index.html (${r.status})`);
const src = await r.text();
const ler = (nome) => { const v = lerConstante(src, nome); if (!Array.isArray(v)) throw new Error(`Lista ${nome} não encontrada: o formato do projeto mudou.`); return v; };

const FONTE = (ancora) => ({ nome: 'Dreamlight Valley Tracker (GitHub)', url: `https://github.com/${REPO}/blob/${commit.slice(0, 7)}/index.html${ancora ? '#' + ancora : ''}`, licenca: 'CC BY-NC-SA 4.0' });

// ---------- ajudantes ----------
const NOMES_BIOMA = Object.keys(BIOMAS_BASE);
function biomasDe(texto) {
  const t = String(texto || '');
  if (/^Every biome/i.test(t)) return Object.values(BIOMAS_BASE);
  return [...new Set(NOMES_BIOMA.filter((b) => t.includes(b)).map((b) => BIOMAS_BASE[b]))];
}
const ehDoJogoBase = (texto) => /Dreamlight Valley|Chez Remy|Mulan|Kristoff|Every biome/i.test(texto) || biomasDe(texto).length > 0;
const soExpansao = (texto) => /^(Eternity Isle|Storybook Vale|Wishblossom|Honeyglow|Keepsake)/i.test(String(texto).trim());
function minutos(t) {
  if (!t) return null;
  const h = /(\d+)\s*h/.exec(t), m = /(\d+)\s*m/.exec(t);
  if (!h && !m) return null;
  return (h ? +h[1] * 60 : 0) + (m ? +m[1] : 0);
}
const valor = (n) => (typeof n === 'number' && n > 0 ? n : null);
function lagosDe(t) {
  const out = new Set();
  for (const [en, pt] of Object.entries(LAGOS)) if (new RegExp(`\\b${en}\\b`, 'i').test(t)) out.add(pt);
  if (/open water|None/i.test(t)) out.add('sem-circulo');
  return [...out];
}
const CAT_ITEM = { 'Spice & herb': 'especiaria', 'Sweet': 'adocante', 'Fish': 'peixe', 'Fruit': 'fruta', 'Seafood': 'fruto-do-mar', 'Vegetable': 'vegetal', 'Grain': 'grao' };
const PANTRY = { Butter: 'laticinio', Cheese: 'laticinio', Milk: 'laticinio', Egg: 'laticinio', Peanut: 'noz', 'Slush Ice': 'gelo' };
function origensDe(t) {
  const o = new Set();
  if (/forag|on the ground|from trees|from bushes|picked/i.test(t)) o.add('coleta');
  if (/seed|grown/i.test(t)) o.add('jardinagem');
  if (/Goofy/i.test(t)) o.add('barraca-pateta');
  if (/Chez Remy|Remy's/i.test(t)) o.add('chez-remy');
  if (/Mulan/i.test(t)) o.add('barraca-cha-mulan');
  if (/Kristoff/i.test(t)) o.add('barraca-kristoff');
  if (/fishing|caught|ripple/i.test(t)) o.add('pesca');
  if (/Digging/i.test(t)) o.add('escavacao');
  return [...o];
}
function itemBase(nomeEn, extra) {
  return {
    id: slug(nomeEn), nomeEn, tipo: 'ingredient', categoria: null, biomas: [], origens: [], lojas: [], lagos: [],
    energia: null, precoVenda: null, precoCompra: null, semente: null, tempoCrescimentoMin: null, tempoReaparecimentoMin: null,
    horario: null, plataformas: null, imagem: null, fonte: FONTE(), verificadoEm: HOJE, ...extra,
  };
}

// ---------- glossário ----------
const glossario = await lerJson(path.join(DATA, 'glossario.json'), { termos: {} });
const termosNovos = [];
const registrarTermo = (en) => { if (!en || glossario.termos[en]) return; glossario.termos[en] = { pt: null, oficial: false, fonte: 'tradução pendente', revisado: false }; termosNovos.push(en); };

// ---------- itens ----------
const itens = new Map();
const por = (it) => { if (!itens.has(it.id)) itens.set(it.id, it); };

for (const [nome, onde, poça, venda, energia, dlc] of ler('FISH')) {
  if (dlc || !biomasDe(onde).length) continue;
  por(itemBase(nome, { categoria: /crab|lobster|shrimp|clam|oyster|scallop|squid|mussel|sea urchin/i.test(nome) ? 'fruto-do-mar' : 'peixe', biomas: biomasDe(onde), origens: ['pesca'], lagos: lagosDe(poça), precoVenda: valor(venda), energia: valor(energia), fonte: FONTE('FISH') }));
}
const pateta = ler('STALLS');
const vendidoNoPateta = (nome) => pateta.filter((s) => biomasDe(s[0]).length && (s[3] || []).some(([n]) => n === nome)).map((s) => ({ loja: 'barraca-pateta', bioma: biomasDe(s[0])[0], preco: (s[3].find(([n]) => n === nome) || [])[1] }));
for (const [nome, tipo, onde, precoSemente, tempo, , venda, energia] of ler('CROPS')) {
  if (!biomasDe(onde).length) continue;
  const lojas = vendidoNoPateta(nome);
  const origens = tipo === 'seed' ? ['jardinagem'] : tipo === 'buy' ? [] : ['coleta'];
  if (lojas.length) origens.push('barraca-pateta');
  por(itemBase(nome, {
    biomas: biomasDe(onde), origens, lojas: lojas.map(({ loja, bioma }) => ({ loja, bioma })),
    precoCompra: lojas[0]?.preco ?? null, precoVenda: valor(venda), energia: valor(energia),
    semente: tipo === 'seed' ? `${nome} Seed` : null,
    tempoCrescimentoMin: tipo === 'seed' ? minutos(tempo) : null,
    tempoReaparecimentoMin: tipo === 'tree' || tipo === 'bush' ? minutos(tempo) : null,
    fonte: FONTE('CROPS'),
  }));
  if (tipo === 'seed') registrarTermo(`${nome} Seed`);
}
for (const [nome, cat, onde, venda, energia] of ler('ITEMS')) {
  if (cat === 'Event' || soExpansao(onde) || !ehDoJogoBase(onde)) continue;
  const categoria = CAT_ITEM[cat] || PANTRY[nome] || null;
  por(itemBase(nome, { categoria, biomas: biomasDe(onde), origens: origensDe(onde), precoVenda: valor(venda), energia: valor(energia), fonte: FONTE('ITEMS') }));
}
for (const [nome, tipo, onde, venda] of ler('GEMS')) {
  if (soExpansao(onde) || !ehDoJogoBase(onde)) continue;
  por(itemBase(nome, { tipo: tipo === 'Gem' ? 'gem' : 'ore', categoria: tipo === 'Gem' ? 'gema' : 'mineral', biomas: biomasDe(onde), origens: ['mineracao'], precoVenda: valor(venda), fonte: FONTE('GEMS') }));
}
for (const [nome, , onde, venda] of ler('FLOWERS')) {
  const b = biomasDe((onde || []).join(' · '));
  if (!b.length) continue;
  por(itemBase(nome, { tipo: 'flower', categoria: 'flor', biomas: b, origens: ['coleta'], precoVenda: valor(venda), fonte: FONTE('FLOWERS') }));
}
for (const [nome, onde, venda, nota] of ler('MATERIALS')) {
  if (soExpansao(onde) || !biomasDe(onde).length) continue;
  const origens = origensDe(`${onde} ${nota}`);
  if (!origens.includes('escavacao') && !origens.includes('pesca')) origens.unshift('coleta');
  por(itemBase(nome, { tipo: 'material', categoria: 'material', biomas: biomasDe(onde), origens: [...new Set(origens)], precoVenda: valor(venda), fonte: FONTE('MATERIALS') }));
}

// Junta com o DDV Tracker: este projeto vence nos números; quando os dois discordam, o campo
// continua marcado "a conferir".
const ddvt = new Map((await lerJson(path.join(DATA, 'ddvt/itens.json'), [])).map((i) => [i.id, i]));
const CAMPOS = ['energia', 'precoVenda', 'precoCompra'];
for (const [id, it] of itens) {
  registrarTermo(it.nomeEn);
  // números como vieram deste projeto (antes de juntar), para o relatório de conferência
  it.valoresDaFonte = Object.fromEntries(CAMPOS.map((c) => [c, it[c] ?? null]));
  const d = ddvt.get(id);
  if (!d) continue;
  const unido = { ...d };
  for (const [k, v] of Object.entries(it)) {
    if (k === 'aConferir' || k === 'incompleto') continue;
    if (Array.isArray(v) ? v.length : v != null) unido[k] = v;
  }
  unido.imagem = d.imagem;
  unido.origens = [...new Set([...d.origens, ...it.origens])];
  unido.biomas = [...new Set([...d.biomas, ...it.biomas])];
  const conferir = [];
  for (const c of CAMPOS) {
    if (it[c] == null) { if (d.aConferir?.includes(c) && d[c] != null) conferir.push(c); }
    else if (d[c] != null && d[c] !== it[c]) conferir.push(c);
  }
  delete unido.incompleto; delete unido.aConferir;
  if (conferir.length) unido.aConferir = conferir;
  unido.fonte = it.fonte;
  unido.valoresDaFonte = it.valoresDaFonte;
  itens.set(id, unido);
}
// imagens já baixadas para itens novos
for (const it of itens.values()) {
  if (it.imagem) continue;
  try { await fs.access(path.join(RAIZ, 'public/img', `itens/${it.id}.webp`)); it.imagem = `itens/${it.id}.webp`; } catch {}
}

// ---------- personagens ----------
// Personagens que chegaram com conteúdo pago ficam de fora. A lista do projeto vem em blocos:
// tudo depois de "The Forgotten" é de expansão; e personagens cujas missões de história só
// existem em mundos de expansão também (ex.: Jafar).
// Moram no vale do jogo base mesmo tendo missões de história nas expansões.
const SEMPRE_BASE = ['Ariel', 'Gaston'];
const EXPANSOES = ['Eternity Isle', 'Storybook Vale', 'Wishblossom Mountains', 'Honeyglow Woods', 'Keepsake Sea'];
const historia = ler('STORYQ');
const mundosDe = (n) => new Set(historia.filter((q) => q[3] === n || q[3] === n.replace(/^The /, '')).map((q) => q[0]));
const chars = ler('CHARS');
const corte = chars.findIndex((c) => c.id === 'forgotten' || c.n === 'The Forgotten');
const receitasMissao = ler('QUESTREC');
const personagens = [];
const foraDoBase = [];
chars.forEach((c, i) => {
  const m = mundosDe(c.n);
  const exp = (corte >= 0 && i > corte) || (m.size > 0 && [...m].every((w) => EXPANSOES.includes(w)));
  if (exp && !SEMPRE_BASE.includes(c.n)) { foraDoBase.push(c.n); return; }
  registrarTermo(c.n);
  c.q = c.q.filter((q) => !/Wishblossom/i.test(q)); // missões de expansão paga
  for (const q of c.q) registrarTermo(q);
  const itensMissao = receitasMissao
    .filter(([, , onde]) => new RegExp(`^${c.n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'s friendship quest`, 'i').test(onde))
    .map(([nomeEn, ingredientes]) => { registrarTermo(nomeEn); return { nomeEn, ingredientesEn: ingredientes.split(' · ') }; });
  personagens.push({ id: slug(c.n), nomeEn: c.n, filmeEn: c.f, missoes: c.q.map((nomeEn) => ({ nomeEn })), itensMissao, fonte: FONTE('CHARS'), verificadoEm: HOJE });
});

// ---------- bichinhos: horários que divergem ----------
const DIAS_EN = { Sun: 'dom', Mon: 'seg', Tue: 'ter', Wed: 'qua', Thu: 'qui', Fri: 'sex', Sat: 'sab', Sunday: 'dom', Monday: 'seg', Tuesday: 'ter', Wednesday: 'qua', Thursday: 'qui', Friday: 'sex', Saturday: 'sab' };
const hora = (t) => { const m = /(\d+)\s*(am|pm)|noon|midnight/i.exec(t); if (!m) return null; if (/noon/i.test(m[0])) return 12; if (/midnight/i.test(m[0])) return 0; let h = +m[1] % 12; if (/pm/i.test(m[2])) h += 12; return h; };
function agendaDe(texto) {
  const ag = {};
  for (const parte of texto.replace(/\(.*?\)/g, '').split('·')) {
    const dias = [...parte.matchAll(/\b(Sun|Mon|Tue|Wed|Thu|Fri|Sat)[a-z]*\b/g)].map((m) => DIAS_EN[m[1]]);
    const faixa = /(\d+\s*[ap]m|noon|midnight)\s*[–-]\s*(\d+\s*[ap]m|noon|midnight)/i.exec(parte);
    const txt = faixa ? `${hora(faixa[1])}h–${hora(faixa[2])}h` : 'Dia todo';
    for (const d of dias) ag[d] = txt;
  }
  return ag;
}
const notas = {};
const bichDdvt = await lerJson(path.join(DATA, 'ddvt/bichinhos.json'), []);
for (const c of ler('COMP').filter((c) => c[1] === 'Dreamlight Valley')) {
  const esp = bichDdvt.find((b) => slug(b.nomeEn) === slug(c[0].replace(/s$/, '')) || slug(b.nomeEn + 's') === slug(c[0]));
  if (!esp) continue;
  for (const [cor, , texto] of c[6]) {
    const v = esp.variantes.find((x) => x.nomeEn.startsWith(cor + ' '));
    if (!v) continue;
    const outra = agendaDe(texto);
    const dele = Object.fromEntries(Object.entries(v.agenda).filter(([, x]) => x));
    const igual = JSON.stringify(Object.entries(outra).sort()) === JSON.stringify(Object.entries(dele).sort());
    if (!igual) {
      const NOME = { dom: 'dom', seg: 'seg', ter: 'ter', qua: 'qua', qui: 'qui', sex: 'sex', sab: 'sáb' };
      notas[v.id] = 'Outra fonte indica: ' + (Object.entries(outra).map(([d, h]) => `${NOME[d]} ${h.toLowerCase()}`).join(', ') || texto);
    }
  }
}

// ---------- gravar (nada é apagado: itens que sumirem ficam marcados) ----------
const dir = path.join(DATA, 'dvt');
function mesclar(anteriores, novos) {
  const porId = new Map(anteriores.map((x) => [x.id, x]));
  const ids = new Set(novos.map((n) => n.id));
  let novosN = 0;
  for (const n of novos) { if (!porId.has(n.id)) novosN++; porId.set(n.id, n); }
  for (const [id, a] of porId) if (!ids.has(id) && !a.removidoDaFonte) porId.set(id, { ...a, removidoDaFonte: HOJE });
  return { lista: [...porId.values()].sort((a, b) => a.id.localeCompare(b.id)), novosN };
}
const mI = mesclar(await lerJson(path.join(dir, 'itens.json'), []), [...itens.values()]);
const mP = mesclar(await lerJson(path.join(dir, 'personagens.json'), []), personagens);
await gravarJson(path.join(dir, 'itens.json'), mI.lista);
await gravarJson(path.join(dir, 'personagens.json'), mP.lista);
await gravarJson(path.join(dir, 'bichinhos-notas.json'), notas);
await gravarJson(path.join(dir, '_versao.json'), { repositorio: REPO, commit, lidoEm: HOJE });
// Números das receitas deste projeto: o site não usa (as do DDV Tracker bateram com a wiki),
// mas guardamos para o relatório de conferência (npm run conferir).
const recFonte = {};
for (const r of ler('RECIPES_BASE')) recFonte[r[0]] = { estrelas: r[3], precoVenda: valor(r[4]), energia: valor(r[5]) };
for (const r of ler('RECIPES').filter((x) => x[1] === 'Dreamlight Valley')) recFonte[r[0]] = { estrelas: r[6], precoVenda: valor(r[4]), energia: valor(r[5]) };
await gravarJson(path.join(dir, '_receitas-fonte.json'), recFonte);
await gravarJson(path.join(DATA, 'glossario.json'), glossario);

console.log(`Projeto ${REPO}@${commit.slice(0, 7)} → itens ${mI.lista.length} (+${mI.novosN}), personagens ${mP.lista.length} (+${mP.novosN}), horários divergentes ${Object.keys(notas).length}`);
console.log(`Fora (expansões): ${foraDoBase.join(', ')}`);
console.log(`Termos novos no glossário: ${termosNovos.length}`);
