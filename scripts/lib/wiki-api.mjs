// Acesso educado à API da Dreamlight Valley Wiki: uma requisição por vez,
// com pausa entre elas e cache local em .cache/ (não vai para o Git).
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

export const WIKI = 'https://dreamlightvalleywiki.com';
const API = WIKI + '/api.php';
const UA = 'DreamlightGuiaBR/1.0 (site de fã sem fins lucrativos; https://github.com/bligui/dreamlight-guia)';
// Chave de acesso dada pela wiki: vem do segredo WIKI_ACCESS_KEY (GitHub Actions/nuvem)
// ou do arquivo .env local (que não vai para o Git). Nunca escreva a chave no código.
try { process.loadEnvFile('.env'); } catch {}
const CHAVE = process.env.WIKI_ACCESS_KEY || '';
export const temChave = !!CHAVE;
const CABECALHOS = { 'User-Agent': UA, ...(CHAVE ? { 'X-Wiki-Access-Key': CHAVE } : {}) };
const CACHE = path.resolve('.cache/wiki');
// A wiki autorizou o robô pedindo poucas requisições seguidas. Não temos pressa: os dados
// só precisam chegar em algum momento do dia. Por isso:
//  * uma requisição por minuto (mude com WIKI_PAUSA_S, em segundos; nunca menos de 6);
//  * poucas páginas por requisição (padrão 10; mude com WIKI_LOTE, máximo 50);
//  * no máximo LIMITE requisições por execução (padrão 45; mude com WIKI_LIMITE);
//  * qualquer 429 ("vá mais devagar") encerra a execução na hora, sem tentar de novo.
const PAUSA_MS = Math.max(6, Number(process.env.WIKI_PAUSA_S) || 60) * 1000;
const LOTE = Math.min(50, Math.max(1, Number(process.env.WIKI_LOTE) || 10));
const LIMITE = Number(process.env.WIKI_LIMITE) || 45;
// Validade do cache (WIKI_VALIDADE_DIAS): página salva há mais tempo que isso é buscada de novo.
// Sem a variável, o cache não vence (uso manual). A coleta automática usa 7 dias: cada página é
// atualizada no máximo uma vez por semana, como a wiki pediu.
const VALIDADE_MS = Number(process.env.WIKI_VALIDADE_DIAS) > 0 ? Number(process.env.WIKI_VALIDADE_DIAS) * 86400000 : Infinity;
const fresco = async (arq) => {
  try { return Date.now() - (await fs.stat(arq)).mtimeMs < VALIDADE_MS; } catch { return false; }
};
let feitas = 0;
export const ritmo = { pausaS: PAUSA_MS / 1000, lote: LOTE, limite: LIMITE };
export const requisicoesFeitas = () => feitas;
export class LimiteWiki extends Error {}
let ultima = 0;

async function esperar() {
  if (feitas >= LIMITE) throw new LimiteWiki(`Limite de ${LIMITE} requisições desta execução atingido. O que já veio ficou salvo; rode de novo mais tarde para continuar.`);
  feitas++;
  const falta = ultima + PAUSA_MS - Date.now();
  if (falta > 0) await new Promise((r) => setTimeout(r, falta));
  ultima = Date.now();
}

async function getJson(params, { usarCache = true } = {}) {
  const qs = new URLSearchParams({ format: 'json', formatversion: '2', ...params });
  const url = `${API}?${qs}`;
  const key = crypto.createHash('sha1').update(url).digest('hex');
  const file = path.join(CACHE, key + '.json');
  if (usarCache && (await fresco(file))) {
    try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch {}
  }
  await esperar();
  const res = await fetch(url, { headers: CABECALHOS });
  const txt = await res.text();
  if (res.status === 429) {
    const seg = Number(res.headers.get('retry-after')) || 3600;
    throw new LimiteWiki(`A wiki pediu uma pausa de ${Math.max(1, Math.round(seg / 60))} min. Parei na hora; não tente de novo antes disso.`);
  }
  if (!res.ok || txt.startsWith('<')) {
    throw new Error(`A wiki recusou a requisição (${res.status}) para ${params.page || params.titles || ''}. ` +
      'Se for um desafio anti-robô, NÃO tente contorná-lo: rode de novo mais tarde.');
  }
  const json = JSON.parse(txt);
  await fs.mkdir(CACHE, { recursive: true });
  await fs.writeFile(file, txt);
  return json;
}

const urlDe = (t) => `${WIKI}/${encodeURI(t.replace(/ /g, '_'))}`;
const arqPagina = (t) => path.join(CACHE, 'pag-' + crypto.createHash('sha1').update(t.toLowerCase().replace(/_/g, ' ')).digest('hex') + '.json');

/**
 * Baixa várias páginas por pedido (LOTE, padrão 10) e guarda cada uma no cache.
 * É bem mais gentil com a wiki do que pedir página por página.
 */
export async function prefetch(titulos, { usarCache = true } = {}) {
  let faltam = titulos;
  if (usarCache) {
    faltam = [];
    for (const t of titulos) if (!(await fresco(arqPagina(t)))) faltam.push(t);
  }
  for (let i = 0; i < faltam.length; i += LOTE) {
    const lote = faltam.slice(i, i + LOTE);
    const j = await getJson({ action: 'query', prop: 'revisions', rvprop: 'ids|content', rvslots: 'main', redirects: '1', titles: lote.join('|') }, { usarCache: false });
    const mapa = {};
    for (const n of j.query.normalized || []) mapa[n.from] = n.to;
    const destino = {};
    for (const r of j.query.redirects || []) destino[r.from] = r.to;
    const porTitulo = Object.fromEntries((j.query.pages || []).map((p) => [p.title, p]));
    await fs.mkdir(CACHE, { recursive: true });
    for (const t of lote) {
      let final = mapa[t] || t;
      final = destino[final] || final;
      const p = porTitulo[final];
      const dado = !p || p.missing || !p.revisions
        ? { ausente: true }
        : { titulo: p.title, revid: p.revisions[0].revid, wikitext: p.revisions[0].slots.main.content, url: urlDe(p.title) };
      await fs.writeFile(arqPagina(t), JSON.stringify(dado));
    }
    console.log(`  baixadas ${Math.min(i + LOTE, faltam.length)}/${faltam.length} páginas`);
  }
}

/** Wikitext + id da revisão de uma página (segue redirecionamentos). */
export async function pagina(titulo, opts = {}) {
  if (opts.usarCache !== false && (await fresco(arqPagina(titulo)))) {
    try {
      const d = JSON.parse(await fs.readFile(arqPagina(titulo), 'utf8'));
      return d.ausente ? null : d;
    } catch {}
  }
  await prefetch([titulo], { usarCache: false });
  try {
    const d = JSON.parse(await fs.readFile(arqPagina(titulo), 'utf8'));
    return d.ausente ? null : d;
  } catch { return null; }
}

/** URLs originais de arquivos (File:...). LOTE por vez. */
export async function urlsDeArquivos(nomes, opts) {
  const out = {};
  for (let i = 0; i < nomes.length; i += LOTE) {
    const lote = nomes.slice(i, i + LOTE);
    const j = await getJson({ action: 'query', titles: lote.map((n) => 'File:' + n).join('|'), prop: 'imageinfo', iiprop: 'url|sha1' }, opts);
    const norm = Object.fromEntries((j.query.normalized || []).map((n) => [n.to, n.from]));
    for (const p of j.query.pages) {
      const original = (norm[p.title] || p.title).replace(/^File:/, '');
      if (p.imageinfo?.[0]) out[original] = { url: p.imageinfo[0].url, sha1: p.imageinfo[0].sha1 };
    }
  }
  return out;
}

export async function baixar(url) {
  await esperar();
  const res = await fetch(url, { headers: CABECALHOS });
  if (!res.ok) throw new Error(`Falha ao baixar ${url}: ${res.status}`);
  const tipo = res.headers.get('content-type') || '';
  if (!tipo.startsWith('image/')) throw new Error(`Resposta não é imagem (${tipo}) para ${url}`);
  return Buffer.from(await res.arrayBuffer());
}
