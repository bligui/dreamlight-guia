// Acesso educado à API da Dreamlight Valley Wiki: uma requisição por vez,
// com pausa entre elas e cache local em .cache/ (não vai para o Git).
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

export const WIKI = 'https://dreamlightvalleywiki.com';
const API = WIKI + '/api.php';
const UA = 'dreamlight-guia-fansite/0.1 (site de fã sem fins lucrativos; github.com/bligui/dreamlight-guia)';
const CACHE = path.resolve('.cache/wiki');
const PAUSA_MS = 800;
let ultima = 0;

async function esperar() {
  const falta = ultima + PAUSA_MS - Date.now();
  if (falta > 0) await new Promise((r) => setTimeout(r, falta));
  ultima = Date.now();
}

async function getJson(params, { usarCache = true } = {}) {
  const qs = new URLSearchParams({ format: 'json', formatversion: '2', ...params });
  const url = `${API}?${qs}`;
  const key = crypto.createHash('sha1').update(url).digest('hex');
  const file = path.join(CACHE, key + '.json');
  if (usarCache) {
    try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch {}
  }
  await esperar();
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  const txt = await res.text();
  if (!res.ok || txt.startsWith('<')) {
    throw new Error(`A wiki recusou a requisição (${res.status}) para ${params.page || params.titles || ''}. ` +
      'Se for um desafio anti-robô, NÃO tente contorná-lo: rode de novo mais tarde.');
  }
  const json = JSON.parse(txt);
  await fs.mkdir(CACHE, { recursive: true });
  await fs.writeFile(file, txt);
  return json;
}

/** Wikitext + id da revisão de uma página (segue redirecionamentos). */
export async function pagina(titulo, opts) {
  const j = await getJson({ action: 'parse', page: titulo, prop: 'wikitext|revid', redirects: '1' }, opts);
  if (j.error) return null;
  return { titulo: j.parse.title, revid: j.parse.revid, wikitext: j.parse.wikitext, url: `${WIKI}/${encodeURI(j.parse.title.replace(/ /g, '_'))}` };
}

/** URLs originais de arquivos (File:...). Até 50 por vez. */
export async function urlsDeArquivos(nomes, opts) {
  const out = {};
  for (let i = 0; i < nomes.length; i += 50) {
    const lote = nomes.slice(i, i + 50);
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
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`Falha ao baixar ${url}: ${res.status}`);
  const tipo = res.headers.get('content-type') || '';
  if (!tipo.startsWith('image/')) throw new Error(`Resposta não é imagem (${tipo}) para ${url}`);
  return Buffer.from(await res.arrayBuffer());
}
