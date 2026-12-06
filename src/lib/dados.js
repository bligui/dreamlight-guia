// Camada única de acesso aos dados. Junta, nesta ordem:
//   1. dados do DDV Tracker (data/ddvt/*.json) — receitas conferidas com a wiki
//   2. dados abertos do Dreamlight Valley Tracker do GitHub (data/dvt/*.json) — números de itens
//   3. dados da wiki (data/wiki/*.json) — vencem tudo acima quando o id é o mesmo
//   3. suas correções manuais (data/correcoes.json) — sempre vencem
//   4. nomes em PT-BR do glossário (data/glossario.json)
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import itensWikiSo from '../../data/wiki/itens.json';
import receitasWikiSo from '../../data/wiki/receitas.json';
import genericosWikiSo from '../../data/wiki/genericos.json';

const ddvt = import.meta.glob('../../data/ddvt/*.json', { eager: true, import: 'default' });
const deDdvt = (n) => ddvt[`../../data/ddvt/${n}.json`] || [];
const dvt = import.meta.glob('../../data/dvt/*.json', { eager: true, import: 'default' });
const deDvt = (n, padrao = []) => dvt[`../../data/dvt/${n}.json`] || padrao;
/** Junta duas fontes por id; a segunda vence. */
const juntar = (a, b) => [...new Map([...a, ...b].map((r) => [r.id, r])).values()];
const itensWiki = juntar(juntar(deDdvt('itens'), deDvt('itens')), itensWikiSo);
const receitasWiki = juntar(deDdvt('receitas'), receitasWikiSo);
const genericosWiki = juntar(deDdvt('genericos'), genericosWikiSo);
import patetaWiki from '../../data/wiki/pateta.json';
import biomasBase from '../../data/biomas.json';
import glossario from '../../data/glossario.json';
import rotulos from '../../data/rotulos.json';
import correcoes from '../../data/correcoes.json';
import atualizacoesBase from '../../data/atualizacoes.json';
import problemasBase from '../../data/problemas.json';

export const atualizacoes = [...atualizacoesBase.lista].sort((a, b) => b.data.localeCompare(a.data));
export const proximaAtualizacao = atualizacoesBase.proxima || null;
export const problemas = [...problemasBase.lista].sort((a, b) => b.desde.localeCompare(a.desde));

export { rotulos };

/** Nome em PT-BR + se é oficial. Sem tradução: mostra o inglês e marca como não oficial. */
export function nome(en) {
  const t = glossario.termos[en];
  if (t?.pt) return { pt: t.pt, oficial: !!t.oficial, en };
  return { pt: en, oficial: false, en, pendente: true };
}

/** Moeda usada para abrir biomas. */
export const LUZ = nome('Dreamlight');

// Foto acrescentada à mão (npm run fotos) vale mesmo quando a fonte não tinha imagem.
const fotoManual = (pasta, id) => (existsSync(join(process.cwd(), 'public', 'img', pasta, `${id}.webp`)) ? `${pasta}/${id}.webp` : null);
// Mesmo item cadastrado com dois nomes em fontes diferentes: fica só o da wiki.
const DUPLICADOS = new Set(['itens:peanuts', 'receitas:cheshire-cat-tail-2']); // "Peanuts" = "Peanut"; "Cheshire Cat Tail (2)" = "Cheshire Cat Tail" (mesmos ingredientes e valores)
const corrigir =(lista, grupo) =>
  lista
    .filter((r) => !DUPLICADOS.has(`${grupo}:${r.id}`))
    .filter((r) => !r.removidoDaFonte || correcoes[grupo]?.[r.id])
    .map((r) => ({ ...r, ...(correcoes[grupo]?.[r.id] || {}), corrigido: !!correcoes[grupo]?.[r.id] }))
    .map((r) => (r.imagem || !['itens', 'receitas'].includes(grupo) ? r : { ...r, imagem: fotoManual(grupo, r.id) }));

const porNome = (a, b) => a.nome.pt.localeCompare(b.nome.pt, 'pt-BR');

export const biomas = [...biomasBase]
  .sort((a, b) => a.ordem - b.ordem)
  .map((b) => ({ ...b, nome: nome(b.nomeEn), bichinho: nome(b.bichinhoEn) }));
export const biomaPorId = Object.fromEntries(biomas.map((b) => [b.id, b]));

export const genericos = corrigir(genericosWiki, 'genericos').map((g) => ({ ...g, nome: nome(g.termo) }));
export const genericoPorId = Object.fromEntries(genericos.map((g) => [g.id, g]));

const barracas = patetaWiki.barracas.map((b) => ({
  ...b,
  sementes: b.sementes.map((s) => ({ ...s, nome: nome(s.semente), etapaPt: rotulos.etapasBarraca[s.etapa] || s.etapa })),
  rotativos: b.rotativos.map((r) => ({ ...r, nome: nome(r.nomeEn) })),
}));
export const barracaPorBioma = Object.fromEntries(barracas.map((b) => [b.bioma, b]));
export const fontePateta = patetaWiki.fonte;

export const itens = corrigir(itensWiki, 'itens')
  .map((i) => {
    // Onde comprar: junta o que a página do item diz com a tabela das barracas do Pateta.
    const lojas = [...i.lojas];
    for (const b of barracas) {
      const rot = b.rotativos.find((r) => r.item === i.id);
      if (rot && !lojas.some((l) => l.loja === 'barraca-pateta' && l.bioma === b.bioma)) lojas.push({ loja: 'barraca-pateta', bioma: b.bioma });
    }
    const compras = lojas.map((l) => {
      const b = l.bioma && barracaPorBioma[l.bioma];
      const rot = b?.rotativos.find((r) => r.item === i.id);
      const sem = b?.sementes.find((s) => s.item === i.id);
      return { ...l, preco: rot?.preco ?? i.precoCompra, limiteDiario: rot?.limiteDiario ?? null, rotativo: !!rot, semente: sem || null };
    });
    if (i.origens.includes('chez-remy')) compras.push({ loja: 'chez-remy', preco: i.precoCompra });
    if (i.origens.includes('barraca-gemas-aladdin')) compras.push({ loja: 'barraca-gemas-aladdin', preco: i.precoCompra });
    if (i.origens.includes('barraca-cha-mulan')) compras.push({ loja: 'barraca-cha-mulan', preco: i.precoCompra ?? 0 });
    return { ...i, nome: nome(i.nomeEn), semente: i.semente ? { en: i.semente, nome: nome(i.semente) } : null, compras };
  })
  .sort(porNome);
export const itemPorId = Object.fromEntries(itens.map((i) => [i.id, i]));

// Ingredientes que só existem durante eventos: receita com algum deles é "de evento".
const ITENS_EVENTO = new Set(['egg-cellent-fruit', 'spring-v-egg-etable', 'wild-spring-egg', 'festive-cocoa-bean', 'blue-marshmallow', 'pink-marshmallow', 'fishy-green-egg']);
export const receitas = corrigir(receitasWiki, 'receitas')
  .map((r) => {
    const evento = r.ingredientes.some((i) => i.tipo === 'item' && ITENS_EVENTO.has(i.ref));
    return evento ? { ...r, evento, desbloqueio: { tipo: 'especial', notaPt: 'Receita de evento: alguns ingredientes só aparecem durante um evento do jogo.' } } : { ...r, evento };
  })
  // Receita com "qualquer X" cujo mínimo da fonte é irreal (≤ 10 moedas, vindo de item de evento):
  // em vez de um número errado, o site mostra "varia".
  .map((r) => (r.valoresMinimos && r.precoVenda != null && r.precoVenda <= 10 ? { ...r, precoVenda: null } : r))
  .map((r) => ({
    ...r,
    nome: nome(r.nomeEn),
    ingredientes: r.ingredientes.map((ing) => {
      const alvo = ing.tipo === 'item' ? itemPorId[ing.ref] : genericoPorId[ing.ref];
      return { ...ing, nome: alvo?.nome || nome(ing.nomeEn), imagem: alvo?.imagem || null, existe: !!alvo };
    }),
  }))
  .sort(porNome);
export const receitaPorId = Object.fromEntries(receitas.map((r) => [r.id, r]));

/** Receitas que usam um item, diretamente ou como genérico (ex.: "qualquer peixe"). */
export function receitasComItem(item) {
  const diretas = receitas.filter((r) => r.ingredientes.some((i) => i.tipo === 'item' && i.ref === item.id));
  const genericas = receitas.filter((r) => !diretas.includes(r) && r.ingredientes.some((i) => i.tipo === 'generico' && i.ref === item.categoria));
  return { diretas, genericas };
}

/** Itens que servem para um ingrediente genérico. */
export const itensDoGenerico = (gid) => itens.filter((i) => i.categoria === gid);

/** Bichinhos e personagens (arquivos opcionais até a coleta rodar). */
const notasBichinhos = deDvt('bichinhos-notas', {});
const opcional = import.meta.glob('../../data/wiki/{bichinhos,personagens}.json', { eager: true, import: 'default' });
// Junta DDV Tracker e wiki por espécie e por cor: a wiki vence em horários, cor rara e alimentações;
// a comida favorita de cada cor (beija-flor) vem do DDV Tracker. Horário diferente entre as fontes vira nota.
const DIAS_PT = { dom: 'dom', seg: 'seg', ter: 'ter', qua: 'qua', qui: 'qui', sex: 'sex', sab: 'sáb' };
const bichinhosWiki = Object.fromEntries((opcional['../../data/wiki/bichinhos.json'] || []).map((b) => [b.id, b]));
function juntarBichinho(d) {
  const w = bichinhosWiki[d.id];
  if (!w) return { ...d, variantes: d.variantes.map((v) => ({ ...v, nota: notasBichinhos[v.id] || null })) };
  const ids = [...new Set([...d.variantes, ...w.variantes].map((v) => v.id))];
  return {
    ...d, ...w,
    comidaFavorita: w.comidaFavorita || d.comidaFavorita,
    imagem: d.imagem || w.imagem,
    variantes: ids.map((id) => {
      const dv = d.variantes.find((v) => v.id === id) || {};
      const wv = w.variantes.find((v) => v.id === id) || {};
      const difs = dv.agenda && wv.agenda ? Object.keys(DIAS_PT).filter((k) => (dv.agenda[k] || null) !== (wv.agenda[k] || null)) : [];
      return {
        ...dv, ...wv,
        imagem: wv.imagem || dv.imagem || null,
        comidaFavoritaEn: dv.comidaFavoritaEn || null,
        nota: difs.length ? 'O DDV Tracker indica: ' + difs.map((k) => `${DIAS_PT[k]} ${dv.agenda[k] || 'não aparece'}`).join(', ') : null,
      };
    }),
  };
}
export const bichinhos = deDdvt('bichinhos').map(juntarBichinho)
  .map((b) => ({
    ...b,
    nome: nome(b.nomeEn),
    comidaFavorita: b.comidaFavorita ? { ...b.comidaFavorita, nome: nome(b.comidaFavorita.nomeEn) } : null,
    variantes: b.variantes.map((v) => ({ ...v, nome: nome(v.nomeEn), comidaFavorita: v.comidaFavoritaEn ? nome(v.comidaFavoritaEn) : null })),
  }))
  .sort((a, b) => (biomaPorId[a.biomas[0]]?.ordem ?? 99) - (biomaPorId[b.biomas[0]]?.ordem ?? 99));
export const personagens = juntar(deDvt('personagens'), opcional['../../data/wiki/personagens.json'] || [])
  .filter((p) => !p.removidoDaFonte)
  .map((p) => ({
    ...p,
    nome: nome(p.nomeEn),
    missoes: p.missoes.map((m) => ({ ...m, nome: nome(m.nomeEn) })),
    itensMissao: (p.itensMissao || []).map((i) => ({ ...i, nome: nome(i.nomeEn), ingredientes: i.ingredientesEn.map((x) => nome(x.replace(/^\d+\s+/, ''))) })),
  }))
  .sort((a, b) => a.nome.pt.localeCompare(b.nome.pt, 'pt-BR'));
export const personagensWiki = personagens;


export const categoriaPt = (c) => rotulos.categorias[c] || { pt: c, oficial: false };
export const origemPt = (o) => rotulos.origens[o] || o;
export const lagoPt = (l) => rotulos.lagos[l] || l;
export const categoriaReceitaPt = (c) => rotulos.categoriasReceita[c] || { pt: c, oficial: false };

export function formatarData(iso) {
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

export function formatarTempo(min) {
  if (min == null) return null;
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export const numero = (n) => (n == null ? '—' : n.toLocaleString('pt-BR'));

// Como no jogo: comida (dá para cozinhar ou comer) é "ingrediente"; o resto é "item".
const CATEGORIAS_INGREDIENTE = ['peixe', 'fruta', 'vegetal', 'especiaria', 'laticinio', 'fruto-do-mar', 'adocante', 'grao', 'noz', 'gelo', 'carne'];
export const tipoItem = (i) => (CATEGORIAS_INGREDIENTE.includes(i.categoria) || (!i.categoria && i.energia > 0) ? 'ingrediente' : 'item');

// Quanto se gasta para fazer uma receita: cada ingrediente pelo jeito mais barato de conseguir.
//   plantar → preço da semente na barraca do Pateta (1 semente = 1 colheita)
//   comprar → menor preço nas lojas
//   pescar, coletar, minerar, cavar, colher de árvore → grátis (só gasta energia)
// "Qualquer X" usa a opção mais barata da categoria (sem itens de evento).
const precoSemente = {};
for (const b of barracas) for (const s of b.sementes) if (s.item && s.preco != null) precoSemente[s.item] = Math.min(precoSemente[s.item] ?? Infinity, s.preco);
const GRATIS = ['pesca', 'coleta', 'mineracao', 'escavacao', 'jardinagem'];
/** { custo, como: 'semente' | 'loja' | 'gratis' } ou null quando não se sabe. */
export function custoItem(it) {
  if (!it) return null;
  const opcoes = [];
  if (precoSemente[it.id] != null) opcoes.push({ custo: precoSemente[it.id], como: 'semente' });
  const loja = (it.compras || []).map((c) => c.preco).filter((x) => x != null);
  if (loja.length) opcoes.push({ custo: Math.min(...loja), como: Math.min(...loja) === 0 ? 'gratis' : 'loja' });
  // Planta que só nasce de semente (sem preço de semente conhecido) não conta como grátis.
  const soDeSemente = it.semente && !it.origens.some((o) => o !== 'jardinagem' && GRATIS.includes(o));
  if (!soDeSemente && it.origens.some((o) => GRATIS.includes(o))) opcoes.push({ custo: 0, como: 'gratis' });
  return opcoes.length ? opcoes.reduce((a, b) => (b.custo < a.custo ? b : a)) : null;
}
const evento = (it) => ITENS_EVENTO.has(it.id) || it.id.startsWith('festive-');
const custoCategoria = {};
for (const it of itens) {
  if (!it.categoria || evento(it)) continue;
  const c = custoItem(it);
  if (c && (!custoCategoria[it.categoria] || c.custo < custoCategoria[it.categoria].custo)) custoCategoria[it.categoria] = { ...c, item: it };
}
/** Custo da receita com o detalhe de cada ingrediente; custo null quando algum ingrediente não tem jeito conhecido de conseguir. */
export function custoReceita(r) {
  const partes = r.ingredientes.map((i) => {
    const c = i.tipo === 'item' ? custoItem(itemPorId[i.ref]) : custoCategoria[i.ref] || null;
    return { ...i, unidade: c?.custo ?? null, como: c?.como ?? null, exemplo: i.tipo === 'generico' ? c?.item?.nome : null };
  });
  const custo = partes.some((p) => p.unidade == null) ? null : partes.reduce((s, p) => s + p.unidade * p.qtd, 0);
  return { custo, partes };
}
export const lucroReceita = (r) => { const { custo } = custoReceita(r); return custo != null && r.precoVenda != null ? r.precoVenda - custo : null; };
export const energiaPorIngrediente = (r) => { const n = r.ingredientes.reduce((s, i) => s + i.qtd, 0); return r.energia != null && n ? Math.round(r.energia / n) : null; };

// Endereços em português (ex.: itens/peixe-pescador/). Os endereços antigos, com o id em inglês, redirecionam.
// Se um nome em português mudar no glossário, o endereço muda junto.
const slugPt = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, 'e').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const fazerSlugs = (lista) => {
  const ids = new Set(lista.map((x) => x.id));
  const usados = new Set();
  const mapa = {};
  for (const x of lista) {
    const base = slugPt(x.nome.pt) || x.id;
    let s = base, n = 2;
    while (usados.has(s) || (ids.has(s) && s !== x.id)) s = `${base}-${n++}`;
    usados.add(s);
    mapa[x.id] = s;
  }
  return mapa;
};
export const slugItem = fazerSlugs(itens);
export const slugReceita = fazerSlugs(receitas);
export const rotaItem = (id) => `itens/${slugItem[id] || id}/`;
export const rotaReceita = (id) => `receitas/${slugReceita[id] || id}/`;
