// Lê literais de JavaScript (listas, objetos, textos, números) de um arquivo de outro site
// SEM executar nada: é um analisador de dados, não um interpretador.
//
//   lerLiteral(texto, posicao, { nomes })
//     posicao: índice do "[" ou "{" inicial
//     nomes:   valores para identificadores soltos (ex.: { k: [[0,24]], D: null })
//              Identificador desconhecido vira o texto "$ref:nome".
//              Chamada de função (ex.: Y(a,b)) vira a lista dos argumentos.
// Devolve { valor, fim }.

export function lerLiteral(s, pos, { nomes = {} } = {}) {
  let i = pos;
  const erro = (m) => { throw new Error(`${m} (posição ${i}: "${s.slice(i, i + 30)}")`); };
  const espacos = () => {
    for (;;) {
      while (i < s.length && /\s/.test(s[i])) i++;
      if (s.startsWith('//', i)) { while (i < s.length && s[i] !== '\n') i++; continue; }
      if (s.startsWith('/*', i)) { const f = s.indexOf('*/', i + 2); i = f < 0 ? s.length : f + 2; continue; }
      return;
    }
  };
  const texto = () => {
    const q = s[i++];
    let out = '';
    while (i < s.length && s[i] !== q) {
      let c = s[i++];
      if (c === '\\') {
        const e = s[i++];
        const mapa = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0' };
        if (e === 'u') {
          if (s[i] === '{') { const f = s.indexOf('}', i); out += String.fromCodePoint(parseInt(s.slice(i + 1, f), 16)); i = f + 1; }
          else { out += String.fromCharCode(parseInt(s.slice(i, i + 4), 16)); i += 4; }
          continue;
        }
        if (e === 'x') { out += String.fromCharCode(parseInt(s.slice(i, i + 2), 16)); i += 2; continue; }
        if (e === '\n') continue;
        c = mapa[e] ?? e;
      } else if (q === '`' && c === '$' && s[i] === '{') erro('template com expressão não é dado puro');
      out += c;
    }
    if (s[i] !== q) erro('texto sem fim');
    i++;
    return out;
  };
  const ident = () => {
    const m = /^[A-Za-z_$][\w$]*/.exec(s.slice(i, i + 200));
    if (!m) erro('valor inesperado');
    i += m[0].length;
    return m[0];
  };
  const valor = () => {
    espacos();
    const c = s[i];
    if (c === '[') {
      i++; const arr = [];
      for (;;) {
        espacos();
        if (s[i] === ']') { i++; return arr; }
        if (s[i] === ',') { i++; arr.push(undefined); continue; }
        arr.push(valor()); espacos();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === ']') { i++; return arr; }
        erro('esperava , ou ]');
      }
    }
    if (c === '{') {
      i++; const obj = {};
      for (;;) {
        espacos();
        if (s[i] === '}') { i++; return obj; }
        const chave = s[i] === '"' || s[i] === "'" ? texto() : /\d/.test(s[i]) ? String(numero()) : ident();
        espacos();
        if (s[i] !== ':') erro('esperava :');
        i++;
        obj[chave] = valor(); espacos();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === '}') { i++; return obj; }
        erro('esperava , ou }');
      }
    }
    if (c === '"' || c === "'" || c === '`') return texto();
    if (c === '-' || c === '.' || /\d/.test(c)) return numero();
    if (c === '!') { i++; const v = valor(); return !v; } // !0 / !1 de código minificado
    const nome = ident();
    if (nome === 'true') return true;
    if (nome === 'false') return false;
    if (nome === 'null') return null;
    if (nome === 'void') { valor(); return undefined; }
    espacos();
    if (s[i] === '(') { // chamada: devolve os argumentos como lista
      i++; const args = [];
      for (;;) {
        espacos();
        if (s[i] === ')') { i++; return args; }
        args.push(valor()); espacos();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === ')') { i++; return args; }
        erro('esperava , ou )');
      }
    }
    return nome in nomes ? nomes[nome] : `$ref:${nome}`;
  };
  function numero() {
    const m = /^-?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i, i + 40));
    if (!m) erro('número inválido');
    i += m[0].length;
    return Number(m[0]);
  }
  const v = valor();
  return { valor: v, fim: i };
}

/** Acha `const NOME = [` (ou `NOME=[`) e lê o literal. */
export function lerConstante(s, nome, opcoes) {
  const m = new RegExp(`(?:const|let|var)\\s+${nome}\\s*=\\s*(?=[\\[{])`).exec(s);
  if (!m) return null;
  return lerLiteral(s, m.index + m[0].length, opcoes).valor;
}
