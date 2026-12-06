// Missões (história, reinos e amizade) e perfis dos personagens, em português.
// Fonte: data/wiki/missoes.json (coletado da Dreamlight Valley Wiki).
// Tradução: data/missoes-pt/*.json (feita à mão) + tradutor automático para as frases simples.
// Chaves que começam com "_" nesses arquivos são dados extras (rotina, desbloqueio, exclusões), não missões.
import wiki from '../../data/wiki/missoes.json';
import glossario from '../../data/glossario.json';
import { criarTradutor } from './traduzirMissoes.js';
import { personagens as todosPersonagens, nome } from './dados.js';

const arquivos = import.meta.glob('../../data/missoes-pt/*.json', { eager: true, import: 'default' });
const manual = {};
let rotinaPt = {}, desbloqueioPt = {};
const personagensExcluidos = new Set();
for (const conteudo of Object.values(arquivos)) {
  for (const [chave, v] of Object.entries(conteudo)) {
    if (chave === '_rotina') rotinaPt = { ...rotinaPt, ...v };
    else if (chave === '_desbloqueio') desbloqueioPt = { ...desbloqueioPt, ...v };
    else if (chave === '_personagens') (v.lista || []).forEach((id) => personagensExcluidos.add(id));
    else if (!chave.startsWith('_')) manual[chave] = v;
  }
}
const excluida = (t) => !wiki.missoes[t] || !manual[t] || manual[t].excluir;
const traduzir = criarTradutor(glossario, {});

const slugPt = (t) => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/&/g, 'e').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const unicos = (lista, base) => {
  const usados = new Set();
  const mapa = {};
  for (const x of lista) {
    const b = slugPt(base(x)) || 'x';
    let s = b, n = 2;
    while (usados.has(s)) s = `${b}-${n++}`;
    usados.add(s);
    mapa[x] = s;
  }
  return mapa;
};

// Personagens do jogo base e das atualizações gratuitas (Gaston é da expansão paga).
export const personagens = todosPersonagens.filter((p) => !personagensExcluidos.has(p.id) && wiki.personagens[p.id]);
const personagemPorId = Object.fromEntries(personagens.map((p) => [p.id, p]));
const slugPersonagem = unicos(personagens.map((p) => p.id), (id) => personagemPorId[id].nome.pt);
export const rotaPersonagem = (id) => `personagens/${slugPersonagem[id] || id}/`;

// Nome do personagem na wiki → id (alguns nomes diferem da outra fonte).
const APELIDOS = { 'The Fairy Godmother': 'fairy-godmother', 'WALL-E': 'wall-e', Daisy: 'daisy-duck' };
const idPorNomeEn = { ...Object.fromEntries(todosPersonagens.map((p) => [p.nomeEn, p.id])), ...APELIDOS };

// Reinos do Castelo dos Sonhos, na ordem da wiki.
const REINOS = {
  'Moana Realm': 'Moana', 'Ratatouille Realm': 'Ratatouille', 'WALL-E Realm': 'WALL·E', 'Frozen Realm': 'Frozen', 'Toy Story Realm': 'Toy Story',
  'The Lion King Realm': 'O Rei Leão', 'Beauty and the Beast Realm': 'A Bela e a Fera', 'Monsters, Inc. Realm': 'Monstros S.A.', 'Mulan Realm': 'Mulan',
  'Aladdin Realm': 'Aladdin', 'Alice in Wonderland Realm': 'Alice no País das Maravilhas', 'Inside Out Realm': 'Divertida Mente',
  'Lady and the Tramp Realm': 'A Dama e o Vagabundo', 'Hercules Realm': 'Hércules',
};

// Onde fica a explicação completa de cada missão: história e reinos na página Missões; amizade no perfil do personagem.
const titulos = Object.keys(wiki.missoes).filter((t) => !excluida(t));
const slugMissao = unicos(titulos, (t) => manual[t].titulo || t);
const local = {};
for (const t of wiki.principais) if (!excluida(t)) local[t] = { pagina: 'missoes/' };
for (const lista of Object.values(wiki.reinos)) for (const t of lista) if (!excluida(t) && !local[t]) local[t] = { pagina: 'missoes/' };
for (const p of personagens) for (const a of wiki.personagens[p.id].amizade) if (!excluida(a.titulo) && !local[a.titulo]) local[a.titulo] = { pagina: rotaPersonagem(p.id), personagem: p.id };
export const linkMissao = (t) => (local[t] ? `${local[t].pagina}#${slugMissao[t]}` : null);

const CATEGORIAS = { 'Story Quest': 'História', 'Realm Quest': 'Reino', 'Friendship Quest': 'Amizade' };

function montar(t) {
  const m = wiki.missoes[t];
  const x = manual[t];
  const idP = idPorNomeEn[m.personagemEn];
  return {
    id: slugMissao[t],
    // Chave do progresso ("já fiz"): pelo título em inglês, para não mudar se a tradução mudar.
    chave: `missao:${slugPt(t)}`,
    grupo: wiki.principais.includes(t) ? 'historia' : local[t]?.pagina === 'missoes/' ? 'reino' : 'amizade',
    tituloEn: t,
    titulo: x.titulo || t,
    categoria: CATEGORIAS[m.categoriaEn] || m.categoriaEn,
    personagem: idP && personagemPorId[idP] ? { id: idP, nome: personagemPorId[idP].nome.pt } : null,
    requisitos: x.req || null,
    recompensas: x.rec || null,
    passos: m.objetivos.map((o, i) => ({ nivel: o.nivel || 1, texto: x.p?.[i] ?? traduzir(o.en) ?? o.en })),
    dicas: x.d || [],
    fonte: m.fonte,
    link: linkMissao(t),
  };
}
export const missoes = Object.fromEntries(titulos.map((t) => [t, montar(t)]));
export const missao = (t) => missoes[t] || null;
export const todasMissoes = Object.values(missoes);

export const historia = wiki.principais.filter((t) => missoes[t]).map((t) => missoes[t]);
export const reinos = Object.entries(wiki.reinos)
  .map(([chave, lista]) => {
    const en = chave.replace(/#.*$/, '');
    return { id: slugPt(REINOS[en] || en), nome: REINOS[en] || en, nomeEn: en, missoes: lista.filter((t) => missoes[t]).map((t) => missoes[t]) };
  })
  .filter((r) => r.missoes.length);

// "1:00 PM" → "13h"
const hora24 = (h) => {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(String(h).trim());
  if (!m) return h;
  let n = Number(m[1]) % 12;
  if (m[3].toUpperCase() === 'PM') n += 12;
  return m[2] === '00' ? `${n}h` : `${n}h${m[2]}`;
};

// Escapa o texto e troca [[Título da missão]] pelo nome em português, com link para a explicação.
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function comLinks(texto, base) {
  return esc(texto).replace(/\[\[(.+?)\]\]/g, (_, tEsc) => {
    const t = tEsc.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    const m = missoes[t];
    if (!m) return `<em>${tEsc}</em>`;
    return m.link ? `<a href="${base}${m.link}">${esc(m.titulo)}</a>` : `<em>${esc(m.titulo)}</em>`;
  });
}

function perfil(p) {
  const w = wiki.personagens[p.id];
  const rotina = (w.rotina || []).filter((r) => rotinaPt[r.ondeEn]);
  return {
    ...p,
    slug: slugPersonagem[p.id],
    desbloqueio: desbloqueioPt[p.id] || [],
    rotina: rotina.map((r, i) => ({ de: hora24(r.hora), ate: hora24(rotina[(i + 1) % rotina.length].hora), onde: rotinaPt[r.ondeEn] })),
    amizade: w.amizade.filter((a) => missoes[a.titulo]).map((a) => ({ nivel: a.nivel, missao: missoes[a.titulo], aqui: local[a.titulo]?.personagem === p.id })),
    outras: [...new Set([...(w.reino || []), ...(w.historia || [])])].filter((t) => missoes[t]).map((t) => missoes[t]),
  };
}
export const perfis = personagens.map(perfil);
export { nome };
