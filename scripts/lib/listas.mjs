// Descobre os títulos de páginas a coletar a partir das páginas-lista da wiki
// (a listagem por categoria da API é bloqueada por proteção anti-robô; não contornamos).
import { pagina } from './wiki-api.mjs';

/** Linhas de todas as tabelas wikitable: cada linha vira um array de células (texto bruto). */
export function linhasDeTabelas(wikitext) {
  const out = [];
  for (const tab of wikitext.split(/\n\{\|/).slice(1)) {
    const corpo = tab.split(/\n\|\}/)[0];
    for (const linha of corpo.split(/\n\|-[^\n]*/).slice(1)) {
      const cel = linha.split(/\n\||\|\|/).map((c) => c.trim()).filter((c) => c && !c.startsWith('!'));
      if (cel.length) out.push(cel);
    }
  }
  return out;
}

/** Primeiro link [[Título]] (não arquivo/categoria) de um texto. */
export function primeiroLink(txt) {
  for (const m of txt.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g)) {
    const t = m[1].trim();
    if (!/^(File|Image|Category|:Category):/i.test(t)) return t;
  }
  return null;
}

/** Títulos de uma página-lista; `filtro(celulas)` decide se a linha entra. */
export async function titulosDaLista(titulo, { secao = null, filtro = () => true, opts } = {}) {
  const p = await pagina(titulo, opts);
  if (!p) throw new Error(`Página-lista não encontrada: ${titulo}`);
  let texto = p.wikitext;
  if (secao) {
    const i = texto.indexOf(secao);
    if (i < 0) throw new Error(`Seção "${secao}" não encontrada em ${titulo}`);
    const resto = texto.slice(i + secao.length);
    const m = resto.match(/\n==[^=]/);
    texto = texto.slice(i, m ? i + secao.length + m.index : undefined);
  }
  const titulos = [];
  for (const cel of linhasDeTabelas(texto)) {
    if (!filtro(cel)) continue;
    const t = cel.map(primeiroLink).find(Boolean);
    if (t && !titulos.includes(t)) titulos.push(t);
  }
  return titulos;
}
