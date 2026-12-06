// Mostra um lote de missões ainda sem tradução manual, só com as linhas que o tradutor automático não resolve.
// Uso: node scripts/lote-missoes.mjs <início> <quantidade>
import fs from 'node:fs';
import { criarTradutor } from '../src/lib/traduzirMissoes.js';
const g = JSON.parse(fs.readFileSync('data/glossario.json', 'utf8'));
const d = JSON.parse(fs.readFileSync('data/wiki/missoes.json', 'utf8'));
const feitas = {};
for (const f of fs.readdirSync('data/missoes-pt')) Object.assign(feitas, JSON.parse(fs.readFileSync('data/missoes-pt/' + f, 'utf8')));
const tr = criarTradutor(g, {});
const ordem = [...new Set([...d.principais, ...Object.values(d.reinos).flat(), ...Object.values(d.personagens).flatMap((p) => p.amizade.map((a) => a.titulo))])].filter((t) => d.missoes[t]);
const [ini = 0, qtd = 20] = process.argv.slice(2).map(Number);
const pend = ordem.filter((t) => !feitas[t]);
console.log(`pendentes ${pend.length} de ${ordem.length}`);
for (const t of pend.slice(ini, ini + qtd)) {
  const m = d.missoes[t];
  console.log(`### ${t}${m.personagemEn ? ' [' + m.personagemEn + ']' : ''}`);
  if (m.requisitosEn) console.log('R: ' + m.requisitosEn);
  if (m.recompensasEn) console.log('P: ' + m.recompensasEn);
  m.objetivos.forEach((o, i) => { if (tr(o.en) == null) console.log(`${i} ${o.en}`); });
  m.dicasEn.forEach((x) => console.log('D: ' + x));
}
