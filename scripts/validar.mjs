// Confere todos os JSONs de data/ contra os esquemas e verifica referências cruzadas.
// Roda sozinho antes de cada build. Uso manual: npm run validar
import fs from 'node:fs';
import { z } from 'zod';
import * as E from './esquemas.mjs';

const ler = (a) => JSON.parse(fs.readFileSync(a, 'utf8'));
let erros = 0, avisos = 0;
const erro = (m) => { erros++; console.error('✗ ' + m); };
const aviso = (m) => { avisos++; console.warn('! ' + m); };

function checar(nome, esquema, dado) {
  const r = esquema.safeParse(dado);
  if (!r.success) for (const i of r.error.issues) erro(`${nome} → ${i.path.join('.')}: ${i.message}`);
  return r.success;
}

const lerOpc = (a) => (fs.existsSync(a) ? ler(a) : []);
const juntar = (a, b) => [...new Map([...a, ...b].map((r) => [r.id, r])).values()];
const itensDdvt = lerOpc('data/ddvt/itens.json');
const itensDvt = lerOpc('data/dvt/itens.json');
checar('dvt/itens.json', z.array(E.item), itensDvt);
const receitasDdvt = lerOpc('data/ddvt/receitas.json');
const genericosDdvt = lerOpc('data/ddvt/genericos.json');
checar('ddvt/itens.json', z.array(E.item), itensDdvt);
checar('ddvt/receitas.json', z.array(E.receita), receitasDdvt);
checar('ddvt/genericos.json', z.array(E.generico), genericosDdvt);
// O site usa a junção das fontes (wiki vence o DDV Tracker no mesmo id)
const itens = juntar(juntar(itensDdvt, itensDvt), ler('data/wiki/itens.json'));
const receitas = juntar(receitasDdvt, ler('data/wiki/receitas.json'));
const genericos = juntar(genericosDdvt, ler('data/wiki/genericos.json'));
const glossario = ler('data/glossario.json');
const biomas = ler('data/biomas.json');
const pateta = ler('data/wiki/pateta.json');
const novidades = ler('data/novidades.json');
const correcoes = ler('data/correcoes.json');

checar('wiki/itens.json', z.array(E.item), ler('data/wiki/itens.json'));
checar('wiki/receitas.json', z.array(E.receita), ler('data/wiki/receitas.json'));
checar('wiki/genericos.json', z.array(E.generico), ler('data/wiki/genericos.json'));
checar('glossario.json', E.glossario, glossario);
checar('biomas.json', z.array(E.biomaInfo), biomas);
checar('pateta.json', E.pateta, pateta);
checar('novidades.json', z.array(E.novidade), novidades);
checar('correcoes.json', E.correcoes, correcoes);
checar('atualizacoes.json', E.atualizacoes, ler('data/atualizacoes.json'));
checar('problemas.json', E.problemas, ler('data/problemas.json'));

// ids únicos
for (const [nome, lista] of [['itens', itens], ['receitas', receitas], ['genericos', genericos]]) {
  const vistos = new Set();
  for (const r of lista) { if (vistos.has(r.id)) erro(`${nome}: id repetido "${r.id}"`); vistos.add(r.id); }
}

// referências das receitas
const idsItens = new Set(itens.map((i) => i.id));
const idsGen = new Set(genericos.map((g) => g.id));
for (const r of receitas) for (const ing of r.ingredientes) {
  if (ing.tipo === 'item' && !idsItens.has(ing.ref)) aviso(`receita "${r.id}" usa item ainda não cadastrado: ${ing.ref}`);
  if (ing.tipo === 'generico' && !idsGen.has(ing.ref)) erro(`receita "${r.id}" usa genérico inexistente: ${ing.ref}`);
}

// correções apontando para ids que não existem
for (const id of Object.keys(correcoes.itens)) if (!idsItens.has(id)) aviso(`correcoes.json: item "${id}" não existe`);
for (const id of Object.keys(correcoes.receitas)) if (!receitas.some((r) => r.id === id)) aviso(`correcoes.json: receita "${id}" não existe`);

// nomes sem tradução
const precisam = new Set([...itens, ...receitas].map((r) => r.nomeEn).concat(genericos.map((g) => g.termo), biomas.map((b) => b.nomeEn)));
for (const en of precisam) if (!glossario.termos[en]?.pt) aviso(`sem nome em PT-BR no glossário: "${en}" (o site mostra o nome em inglês)`);

// imagens existentes
for (const r of [...itens, ...receitas, ...genericos]) {
  if (r.imagem && !fs.existsSync('public/img/' + r.imagem)) aviso(`imagem faltando: public/img/${r.imagem}`);
}

console.log(`\nValidação: ${erros} erro(s), ${avisos} aviso(s).`);
if (erros) process.exit(1);
