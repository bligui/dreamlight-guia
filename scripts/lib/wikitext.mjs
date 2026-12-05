// Utilitários mínimos para ler wikitext do MediaWiki (Dreamlight Valley Wiki).
// Não executa nada da página: só lê texto.

/** Encontra a primeira predefinição {{nome ...}} (sem diferenciar maiúsculas) e devolve seu texto interno. */
export function findTemplate(text, name) {
  const lower = text.toLowerCase();
  const needle = '{{' + name.toLowerCase();
  let from = 0;
  while (true) {
    const start = lower.indexOf(needle, from);
    if (start < 0) return null;
    const after = text[start + needle.length];
    if (after && !/[\s|}]/.test(after)) { from = start + 2; continue; }
    const end = matchBraces(text, start);
    if (end < 0) return null;
    return text.slice(start + 2, end - 2);
  }
}

/** Todas as ocorrências de {{nome ...}}. */
export function findAllTemplates(text, name) {
  const out = [];
  const lower = text.toLowerCase();
  const needle = '{{' + name.toLowerCase();
  let from = 0;
  while (true) {
    const start = lower.indexOf(needle, from);
    if (start < 0) break;
    const after = text[start + needle.length];
    if (after && !/[\s|}]/.test(after)) { from = start + 2; continue; }
    const end = matchBraces(text, start);
    if (end < 0) break;
    out.push(text.slice(start + 2, end - 2));
    from = end;
  }
  return out;
}

function matchBraces(text, start) {
  let depth = 0;
  for (let i = start; i < text.length - 1; i++) {
    if (text[i] === '{' && text[i + 1] === '{') { depth++; i++; }
    else if (text[i] === '}' && text[i + 1] === '}') { depth--; i++; if (depth === 0) return i + 1; }
  }
  return -1;
}

/** Divide o interior de uma predefinição pelos "|" de nível superior. */
export function splitParams(inner) {
  const parts = [];
  let depthT = 0, depthL = 0, cur = '';
  for (let i = 0; i < inner.length; i++) {
    const two = inner.slice(i, i + 2);
    if (two === '{{') { depthT++; cur += two; i++; continue; }
    if (two === '}}') { depthT--; cur += two; i++; continue; }
    if (two === '[[') { depthL++; cur += two; i++; continue; }
    if (two === ']]') { depthL--; cur += two; i++; continue; }
    if (inner[i] === '|' && depthT === 0 && depthL === 0) { parts.push(cur); cur = ''; continue; }
    cur += inner[i];
  }
  parts.push(cur);
  return parts;
}

/** Transforma o interior de uma predefinição em { nome, posicionais[], nomeados{} }. */
export function parseTemplate(inner) {
  const [head, ...rest] = splitParams(inner);
  const named = {}; const positional = [];
  for (const p of rest) {
    const eq = p.indexOf('=');
    const hasNested = eq >= 0 && /\{\{|\[\[/.test(p.slice(0, eq));
    if (eq > 0 && !hasNested) named[p.slice(0, eq).trim()] = p.slice(eq + 1).trim();
    else positional.push(p.trim());
  }
  return { name: head.trim(), positional, named };
}

/** Limpa um valor de wikitext para texto simples, mantendo quebras <br> como "\n". */
export function clean(value) {
  if (value == null) return '';
  let v = String(value);
  v = v.replace(/<!--[\s\S]*?-->/g, '');
  v = v.replace(/<br\s*\/?>/gi, '\n');
  v = v.replace(/\{\{!\}\}/g, '|');
  // predefinições conhecidas -> primeiro parâmetro
  for (let guard = 0; guard < 10 && /\{\{/.test(v); guard++) {
    v = v.replace(/\{\{([^{}]*)\}\}/g, (_, inner) => {
      const t = parseTemplate(inner);
      const n = t.name.toLowerCase();
      if (n === 'cleanup' || n === 'history' || n === 'tooltip') return '';
      return t.positional[0] ?? '';
    });
  }
  v = v.replace(/\[\[(?:File|Arquivo|Image):[^\]]*\]\]/gi, '');
  v = v.replace(/\[\[:?(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1');
  v = v.replace(/<[^>]+>/g, '');
  v = v.replace(/'''?/g, '');
  v = v.replace(/[ \t]+/g, ' ');
  return v.split('\n').map((s) => s.trim()).filter(Boolean).join('\n');
}

export function cleanList(value) {
  return clean(value).split(/\n|,\s*/).map((s) => s.trim()).filter(Boolean);
}

export function num(value) {
  const m = clean(value).replace(/[.,](?=\d{3}\b)/g, '').match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
}

/** Lê o infobox principal da página. */
export function infobox(wikitext) {
  const inner = findTemplate(wikitext, 'infobox');
  return inner ? parseTemplate(inner).named : null;
}

/** Lê {{LanguageNames ...}} e devolve o nome em português (Por), se existir. */
export function portugueseName(wikitext) {
  const inner = findTemplate(wikitext, 'LanguageNames');
  if (!inner) return null;
  const p = parseTemplate(inner).named;
  const v = clean(p.Por || p.PtBr || p['Por-BR'] || '');
  return v || null;
}

export function slug(s) {
  return String(s)
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/&/g, ' and ').replace(/['"’]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
