// Coleta da Dreamlight Valley Wiki: perfis dos personagens (desbloqueio, rotina, missões)
// e as missões do jogo base (história principal, reinos e amizade), com objetivos.
// Usa o cliente lento de scripts/lib/wiki-api.mjs (lotes de 50 páginas, pausa entre pedidos).
// Uso: node scripts/coletar-missoes.mjs [--sem-cache]
// Saída: data/wiki/missoes.json (textos em inglês; as traduções ficam em data/missoes-pt.json)
import fs from 'node:fs/promises';
import { prefetch, pagina, requisicoesFeitas, WIKI } from './lib/wiki-api.mjs';

const usarCache = !process.argv.includes('--sem-cache');
const HOJE = new Date().toISOString().slice(0, 10);
const lerJson = async (f, padrao) => { try { return JSON.parse(await fs.readFile(f, 'utf8')); } catch { return padrao; } };

// ---------- wikitext → texto simples ----------
export function limpar(t) {
  let s = String(t || '');
  s = s.replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/<br\s*\/?>/gi, ' ');
  s = s.replace(/<\/?(span|small|big|center|div|sup|sub|u|s)[^>]*>/gi, '');
  s = s.replace(/<ref[\s\S]*?(<\/ref>|\/>)/gi, '');
  // Templates comuns
  for (let i = 0; i < 4; i++) {
    s = s.replace(/\{\{\s*Friendship\s*\|([^|}]+)\|(\d+)\s*\}\}/gi, 'Friendship Level $2 with $1');
    s = s.replace(/\{\{\s*name\s*\|([^|}]+)\|\s*([\d,.]+[kK]?)\s*(?:\|[^{}]*)?\}\}/gi, '$1 ($2)');
    s = s.replace(/\{\{\s*(?:name|quest|ii|item)\s*\|([^|}]+)(?:\|[^{}]*)?\}\}/gi, '$1');
    s = s.replace(/\{\{\s*inlineIcon\s*\|[^{}]*\}\}/gi, '');
    s = s.replace(/\{\{\s*(?:growthTime)\s*\|([^|}]+)[^{}]*\}\}/gi, '$1 min');
    s = s.replace(/\{\{\s*pool\s*\|([^|}]+)\}\}/gi, '$1');
    s = s.replace(/\{\{--\}\}/g, '');
    s = s.replace(/\{\{[^{}]*\}\}/g, '');
  }
  s = s.replace(/\[\[(?:File|Image|Category):[^\]]*\]\]/gi, '');
  s = s.replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1');
  s = s.replace(/\[\[([^\]]*)\]\]/g, '$1');
  s = s.replace(/\[https?:\/\/\S+\s([^\]]*)\]/g, '$1');
  s = s.replace(/'''?/g, '');
  s = s.replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  return s;
}

const secao = (txt, titulo, nivel = 2) => {
  const eq = '='.repeat(nivel);
  const re = new RegExp(`^${eq}\\s*(?:<span[^>]*><\\/span>)?\\s*${titulo}\\s*${eq}\\s*$`, 'im');
  const m = re.exec(txt);
  if (!m) return '';
  const resto = txt.slice(m.index + m[0].length);
  const fim = new RegExp(`^={2,${nivel}}[^=]`, 'm').exec(resto);
  return fim ? resto.slice(0, fim.index) : resto;
};
const infobox = (txt) => {
  const m = /\{\{\s*infobox([\s\S]*?)\n\}\}/i.exec(txt);
  const campos = {};
  if (!m) return campos;
  for (const linha of m[1].split('\n|')) {
    const i = linha.indexOf('=');
    if (i > 0) campos[linha.slice(0, i).replace(/^\|/, '').trim().toLowerCase()] = linha.slice(i + 1).trim();
  }
  return campos;
};
const titulosDe = (bloco) => [...bloco.matchAll(/\{\{\s*quest\s*\|([^|}]+)([^}]*)\}\}|\[\[([^\]|#]+)(?:\|[^\]]*)?\]\]/gi)]
  .map((m) => ({ titulo: (m[1] || m[3]).trim(), resto: m[2] || '' }));

// ---------- 1. lista geral de missões ----------
const geral = (await pagina('Quests', { usarCache }))?.wikitext || '';
const principais = titulosDe(secao(secao(geral, 'Story Quests'), 'Dreamlight Valley', 3)).map((x) => x.titulo);
const reinos = {};
for (const linha of secao(geral, 'Realm Quests').split('\n|-')) {
  const nome = /\[\[([^\]|]+Realm)[^\]]*\]\]/.exec(linha)?.[1];
  const lista = linha.split('\n').find((l) => l.startsWith('|') && l.includes('[['));
  if (nome && lista) reinos[nome] = titulosDe(lista).map((x) => x.titulo);
}
console.log(`História principal: ${principais.length} missões; reinos: ${Object.keys(reinos).length}`);

// ---------- 2. personagens ----------
const dvt = await lerJson('data/dvt/personagens.json', []);
const listaPers = (Array.isArray(dvt) ? dvt : dvt.lista || Object.values(dvt)).filter((p) => !p.removidoDaFonte);
const tituloPers = (p) => ({ 'Fairy Godmother': 'The Fairy Godmother' })[p.nomeEn] || p.nomeEn;
await prefetch(listaPers.map(tituloPers), { usarCache });

const personagens = {};
const amizadeTitulos = new Set();
for (const p of listaPers) {
  const pg = await pagina(tituloPers(p), { usarCache });
  if (!pg) { console.warn(`  ! sem página: ${p.nomeEn}`); continue; }
  const t = pg.wikitext;
  const desbloqueio = (secao(t, 'How to Unlock[^=]*') || '').split('\n').filter((l) => /^#/.test(l)).map((l) => limpar(l.replace(/^#+/, ''))).filter(Boolean);
  const rotina = [];
  const tab = secao(t, 'Schedule');
  for (const linha of tab.split('\n|-').slice(1)) {
    const cel = linha.split('\n').filter((l) => l.startsWith('|')).map((l) => l.replace(/^\|/, ''));
    if (cel.length >= 3) rotina.push({ hora: limpar(cel[1]), ondeEn: limpar(cel[2]) });
  }
  const quests = secao(t, 'Quests');
  const historia = titulosDe(secao(secao(quests, 'Story Quests', 3), 'Dreamlight Valley', 4)).map((x) => x.titulo);
  const reino = titulosDe(secao(quests, 'Realm Quests', 3)).filter((x) => !/expansion=/.test(x.resto)).map((x) => x.titulo);
  const amizade = [];
  for (const linha of secao(quests, 'Friendship Quests', 3).split('\n').filter((l) => l.startsWith('*'))) {
    if (/expansion\s*=/.test(linha)) continue; // conteúdo pago
    const q = /\{\{\s*quest\s*\|([^|}]+)/i.exec(linha)?.[1] || /\[\[([^\]|]+)/.exec(linha)?.[1];
    if (!q) continue;
    const nivel = /Friendship\s*\|[^|}]+\|(\d+)/i.exec(linha)?.[1];
    amizade.push({ titulo: q.trim(), nivel: nivel ? Number(nivel) : null });
    amizadeTitulos.add(q.trim());
  }
  personagens[p.id] = { nomeEn: p.nomeEn, desbloqueio, rotina, historia, reino, amizade, fonte: { nome: 'Dreamlight Valley Wiki', url: pg.url, revisao: pg.revid, licenca: 'CC BY-NC-SA 4.0' } };
}
console.log(`Personagens: ${Object.keys(personagens).length}`);

// ---------- 3. páginas das missões ----------
const todas = [...new Set([...principais, ...Object.values(reinos).flat(), ...amizadeTitulos, ...Object.values(personagens).flatMap((p) => p.reino)])];
await prefetch(todas, { usarCache });
const missoes = {};
for (const titulo of todas) {
  const pg = await pagina(titulo, { usarCache });
  if (!pg) { console.warn(`  ! sem página: ${titulo}`); continue; }
  const t = pg.wikitext;
  const ib = infobox(t);
  const objetivos = [];
  for (const linha of secao(t, 'Objectives').split('\n')) {
    const m = /^([*:#]+)\s*(.*)$/.exec(linha.trim());
    if (!m) continue;
    const texto = limpar(m[2]);
    if (texto) objetivos.push({ nivel: m[1].length > 1 ? 2 : 1, en: texto });
  }
  // Dicas: parágrafos de introdução depois da primeira frase-padrão (antes da primeira seção).
  const intro = t.replace(/\{\{\s*infobox[\s\S]*?\n\}\}/i, '').split(/^==/m)[0];
  const paragrafos = intro.split(/\n\s*\n/).map(limpar).filter((x) => x && !/^__/.test(x));
  const dicasEn = paragrafos.slice(1).filter((x) => x.length > 20);
  missoes[titulo] = {
    tituloEn: pg.titulo,
    personagemEn: limpar(ib.character || ib.giver || ''),
    categoriaEn: limpar(ib.category || ''),
    requisitosEn: limpar(ib.prerequisites || ib.prerequisite || ''),
    recompensasEn: limpar(ib.rewards || ib.reward || ''),
    objetivos,
    dicasEn,
    fonte: { nome: 'Dreamlight Valley Wiki', url: pg.url, revisao: pg.revid, licenca: 'CC BY-NC-SA 4.0' },
  };
}
console.log(`Missões: ${Object.keys(missoes).length} de ${todas.length}`);

await fs.writeFile('data/wiki/missoes.json', JSON.stringify({ verificadoEm: HOJE, fonte: `${WIKI}/Quests`, principais, reinos, personagens, missoes }, null, 2) + '\n');
console.log(`Gravado data/wiki/missoes.json. Requisições nesta execução: ${requisicoesFeitas()}`);
