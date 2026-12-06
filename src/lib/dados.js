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
import novidadesBase from '../../data/novidades.json';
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
const corrigir =(lista, grupo) =>
  lista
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
    return { ...i, nome: nome(i.nomeEn), semente: i.semente ? { en: i.semente, nome: nome(i.semente) } : null, compras };
  })
  .sort(porNome);
export const itemPorId = Object.fromEntries(itens.map((i) => [i.id, i]));

export const receitas = corrigir(receitasWiki, 'receitas')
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
export const bichinhos = juntar(deDdvt('bichinhos'), opcional['../../data/wiki/bichinhos.json'] || [])
  .map((b) => ({
    ...b,
    nome: nome(b.nomeEn),
    comidaFavorita: b.comidaFavorita ? { ...b.comidaFavorita, nome: nome(b.comidaFavorita.nomeEn) } : null,
    variantes: b.variantes.map((v) => ({ ...v, nome: nome(v.nomeEn), comidaFavorita: v.comidaFavoritaEn ? nome(v.comidaFavoritaEn) : null, nota: notasBichinhos[v.id] || null })),
  }))
  .sort((a, b) => (biomaPorId[a.biomas[0]]?.ordem ?? 99) - (biomaPorId[b.biomas[0]]?.ordem ?? 99));
export const personagens = juntar(deDvt('personagens'), opcional['../../data/wiki/personagens.json'] || [])
  .filter((p) => !p.removidoDaFonte)
  .map((p) => ({
    ...p,
    nome: nome(p.nomeEn),
    missoes: p.missoes.map((m) => ({ ...m, nome: nome(m.nomeEn) })),
    itensMissao: (p.itensMissao || []).map((i) => ({ ...i, nome: nome(i.nomeEn), ingredientes: i.ingredientesEn.map((x) => nome(x.replace(/^d+s+/, ''))) })),
  }))
  .sort((a, b) => a.nome.pt.localeCompare(b.nome.pt, 'pt-BR'));
export const personagensWiki = personagens;

export const novidades =[...novidadesBase].sort((a, b) => b.data.localeCompare(a.data));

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
