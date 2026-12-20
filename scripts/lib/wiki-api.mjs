// Acesso educado à API da Dreamlight Valley Wiki, seguindo o que a equipe da wiki pediu por e-mail
// (resposta de 14/12/2026 ao nosso pedido de permissão):
//  * o robô se identifica (nome DreamlightGuiaBR e endereço de contato);
//  * sem chave, só deste computador: nunca rodar em tarefa agendada do GitHub nem em outra nuvem;
//  * nomes das páginas tirados das páginas de lista da wiki, nunca com o parâmetro "limit";
//  * até 50 páginas por requisição, uma requisição de dados a cada 12 s ou mais devagar;
//  * conferência diária: pede só o número da versão das páginas (leve) e relê só as que mudaram;
//  * ícones: cada um baixado uma vez, um por segundo ou mais devagar, só de novo se mudar;
//  * qualquer 429 ou "bulk-access-needs-approval" encerra a execução na hora, sem tentar de novo.
// Cache local em .cache/wiki (não vai para o Git).
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

export const WIKI = 'https://dreamlightvalleywiki.com';
const API = WIKI + '/api.php';
try { process.loadEnvFile('.env'); } catch {}
// Endereço de contato no nome do robô, como a wiki pediu. Fica só no .env deste computador
// (WIKI_CONTATO=...), nunca no código, porque o repositório é público.
const CONTATO = (process.env.WIKI_CONTATO || '').trim();
const UA = `DreamlightGuiaBR/1.0 (https://github.com/bligui/dreamlight-guia${CONTATO ? `; ${CONTATO}` : ''})`;
// Chave de acesso: a wiki não exige enquanto rodarmos daqui. Se um dia mandarem uma, vai no .env.
const CHAVE = process.env.WIKI_ACCESS_KEY || '';
export const temChave = !!CHAVE;
const CABECALHOS = { 'User-Agent': UA, ...(CHAVE ? { 'X-Wiki-Access-Key': CHAVE } : {}) };
const CACHE = path.resolve('.cache/wiki');

const PAUSA_MS = Math.max(12, Number(process.env.WIKI_PAUSA_S) || 15) * 1000; // dados: nunca menos de 12 s
const PAUSA_ICONE_MS = Math.max(1, Number(process.env.WIKI_PAUSA_ICONE_S) || 2) * 1000; // ícones: nunca menos de 1 s
const LOTE = Math.min(50, Math.max(1, Number(process.env.WIKI_LOTE) || 50));
const LIMITE = Number(process.env.WIKI_LIMITE) || 45; // requisições de dados por execução
const LIMITE_ICONES = Number(process.env.WIKI_LIMITE_ICONES) || 300; // ícones baixados por execução
// Modo conferência (WIKI_CONFERIR=1, usado pela coleta automática): antes de usar uma página salva,
// confere o número da versão na wiki e só baixa de novo o conteúdo se mudou.
const CONFERIR = process.env.WIKI_CONFERIR === '1';
export const ritmo = { pausaS: PAUSA_MS / 1000, pausaIconeS: PAUSA_ICONE_MS / 1000, lote: LOTE, limite: LIMITE, conferir: CONFERIR, contato: !!CONTATO };

let feitas = 0;
let icones = 0;
export const requisicoesFeitas = () => feitas;
export class LimiteWiki extends Error {}
let ultima = 0;
let ultimoIcone = 0;
const dormir = (ms) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : null);

async function esperar() {
  // WIKI_SO_CACHE=1: refaz os arquivos só com o que já está salvo, sem nenhum pedido à wiki.
  if (process.env.WIKI_SO_CACHE === '1') throw new LimiteWiki('Modo só cache: esta página não está salva; nada foi pedido à wiki.');
  if (feitas >= LIMITE) throw new LimiteWiki(`Limite de ${LIMITE} requisições desta execução atingido. O que já veio ficou salvo; rode de novo mais tarde para continuar.`);
  feitas++;
  await dormir(ultima + PAUSA_MS - Date.now());
  ultima = Date.now();
}

function pararSeRecusado(status, txt, onde) {
  if (/bulk-access-needs-approval/i.test(txt)) {
    throw new LimiteWiki('A wiki respondeu "bulk-access-needs-approval". Parei na hora. Como a equipe da wiki pediu, responda ao e-mail deles contando isso.');
  }
  if (status === 429) throw new LimiteWiki('A wiki pediu uma pausa (429). Parei na hora; não tente de novo antes de uma hora.');
  if (status >= 400 || txt.startsWith('<')) {
    throw new Error(`A wiki recusou a requisição (${status}) para ${onde}. Se for um desafio anti-robô, NÃO tente contorná-lo: rode de novo mais tarde.`);
  }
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
  const res = await fetch(url, { headers: CABECALHOS });
  const txt = await res.text();
  pararSeRecusado(res.status, txt, params.page || params.titles || '');
  const json = JSON.parse(txt);
  if (json.error) pararSeRecusado(400, `${json.error.code} ${json.error.info}`, params.titles || '');
  await fs.mkdir(CACHE, { recursive: true });
  await fs.writeFile(file, txt);
  return json;
}

const urlDe = (t) => `${WIKI}/${encodeURI(t.replace(/ /g, '_'))}`;
const arqPagina = (t) => path.join(CACHE, 'pag-' + crypto.createHash('sha1').update(t.toLowerCase().replace(/_/g, ' ')).digest('hex') + '.json');
const lerPagina = async (t) => { try { return JSON.parse(await fs.readFile(arqPagina(t), 'utf8')); } catch { return null; } };

// Liga o título pedido à página que a wiki devolveu (nome normalizado e redirecionamentos).
function porPedido(j, lote) {
  const mapa = Object.fromEntries((j.query.normalized || []).map((n) => [n.from, n.to]));
  const destino = Object.fromEntries((j.query.redirects || []).map((r) => [r.from, r.to]));
  const porTitulo = Object.fromEntries((j.query.pages || []).map((p) => [p.title, p]));
  return Object.fromEntries(lote.map((t) => { let f = mapa[t] || t; f = destino[f] || f; return [t, porTitulo[f]]; }));
}

// Títulos já conferidos nesta execução (cada página é conferida no máximo uma vez por execução).
const conferidas = new Set();

/** Só no modo conferência: devolve os títulos salvos cuja versão na wiki mudou (pedido leve, só ids). */
async function mudaram(titulos) {
  const salvas = [];
  for (const t of titulos) {
    if (conferidas.has(t)) continue;
    const d = await lerPagina(t);
    if (d) salvas.push([t, d]);
  }
  const trocar = [];
  for (let i = 0; i < salvas.length; i += LOTE) {
    const lote = salvas.slice(i, i + LOTE);
    const j = await getJson({ action: 'query', prop: 'revisions', rvprop: 'ids', redirects: '1', titles: lote.map(([t]) => t).join('|') }, { usarCache: false });
    const achadas = porPedido(j, lote.map(([t]) => t));
    for (const [t, d] of lote) {
      conferidas.add(t);
      const p = achadas[t];
      const revid = p && !p.missing && p.revisions ? p.revisions[0].revid : null;
      if ((d.ausente ? null : d.revid) !== revid) trocar.push(t);
    }
  }
  if (salvas.length) console.log(`  conferidas ${salvas.length} páginas: ${trocar.length} mudaram`);
  return trocar;
}

/**
 * Baixa o conteúdo de várias páginas por pedido (até 50) e guarda cada uma no cache.
 * Com cache: só busca as que faltam (e, no modo conferência, as que mudaram na wiki).
 */
export async function prefetch(titulos, { usarCache = true } = {}) {
  titulos = [...new Set(titulos)];
  let faltam = titulos;
  if (usarCache) {
    faltam = [];
    for (const t of titulos) if (!(await lerPagina(t))) faltam.push(t);
    if (CONFERIR) faltam.push(...(await mudaram(titulos.filter((t) => !faltam.includes(t)))));
  }
  for (let i = 0; i < faltam.length; i += LOTE) {
    const lote = faltam.slice(i, i + LOTE);
    const j = await getJson({ action: 'query', prop: 'revisions', rvprop: 'ids|content', rvslots: 'main', redirects: '1', titles: lote.join('|') }, { usarCache: false });
    const achadas = porPedido(j, lote);
    await fs.mkdir(CACHE, { recursive: true });
    for (const t of lote) {
      const p = achadas[t];
      const dado = !p || p.missing || !p.revisions
        ? { ausente: true }
        : { titulo: p.title, revid: p.revisions[0].revid, wikitext: p.revisions[0].slots.main.content, url: urlDe(p.title) };
      await fs.writeFile(arqPagina(t), JSON.stringify(dado));
      conferidas.add(t);
    }
    console.log(`  baixadas ${Math.min(i + LOTE, faltam.length)}/${faltam.length} páginas`);
  }
}

/** Wikitext + id da revisão de uma página (segue redirecionamentos). */
export async function pagina(titulo, opts = {}) {
  const usarCache = opts.usarCache !== false;
  if (usarCache && (!CONFERIR || conferidas.has(titulo))) {
    const d = await lerPagina(titulo);
    if (d) return d.ausente ? null : d;
  }
  await prefetch([titulo], { usarCache });
  const d = await lerPagina(titulo);
  return !d || d.ausente ? null : d;
}

/** Endereço e assinatura (sha1) dos arquivos (File:...). Até 50 por pedido; guardado para sempre:
 *  um ícone só é pedido de novo se o nome for novo ou mudar. */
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

/** Baixa um ícone (uma vez; quem chama só pede se for novo ou tiver mudado). */
export async function baixar(url) {
  if (icones >= LIMITE_ICONES) throw new LimiteWiki(`Limite de ${LIMITE_ICONES} ícones desta execução atingido. Continuo na próxima vez.`);
  icones++;
  await dormir(ultimoIcone + PAUSA_ICONE_MS - Date.now());
  ultimoIcone = Date.now();
  const res = await fetch(url, { headers: CABECALHOS });
  if (!res.ok) pararSeRecusado(res.status, '', url);
  const tipo = res.headers.get('content-type') || '';
  if (!tipo.startsWith('image/')) throw new Error(`Resposta não é imagem (${tipo}) para ${url}`);
  return Buffer.from(await res.arrayBuffer());
}
