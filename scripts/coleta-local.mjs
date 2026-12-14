// Coleta automática da wiki, rodando neste computador (agendada pelo Windows).
//   node scripts/coleta-local.mjs
// Roda quando o computador está ligado. Confere a versão das páginas na wiki (pedido leve) e relê só
// as que mudaram, como a wiki pediu (regras em scripts/lib/wiki-api.mjs). Se bater no limite da execução, para e continua na
// próxima vez. Quando tudo estiver em dia, confere o site e publica os dados novos sozinha.
// Registro de cada execução: .cache/coleta-local.log
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(RAIZ);
fs.mkdirSync('.cache', { recursive: true });
const LOG = path.join('.cache', 'coleta-local.log');
const log = (msg) => {
  const linha = `[${new Date().toLocaleString('pt-BR')}] ${msg}`;
  console.log(linha);
  fs.appendFileSync(LOG, linha + '\n');
};
const env = { ...process.env, WIKI_CONFERIR: '1', PATH: `${process.env.PATH};C:\\Program Files\\nodejs` };
const rodar = (cmd, args) => {
  const r = spawnSync(cmd, args, { env, encoding: 'utf8', shell: process.platform === 'win32' && cmd === 'npm' });
  const saida = `${r.stdout || ''}${r.stderr || ''}`.trim();
  if (saida) fs.appendFileSync(LOG, saida.split('\n').slice(-25).map((l) => '    ' + l).join('\n') + '\n');
  return r.status === 0;
};

// Uma execução por vez.
const TRAVA = path.join('.cache', 'coleta-local.trava');
try {
  if (Date.now() - fs.statSync(TRAVA).mtimeMs < 4 * 3600 * 1000) { log('Outra coleta ainda está rodando; saindo.'); process.exit(0); }
} catch {}
fs.writeFileSync(TRAVA, String(process.pid));
const sair = (codigo) => { try { fs.unlinkSync(TRAVA); } catch {} process.exit(codigo); };

log('Começando a coleta.');

// Não mistura com trabalho em andamento: se houver mudanças não salvas no projeto, deixa para depois.
const pendente = spawnSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).stdout.trim();
if (pendente) { log('Há mudanças não publicadas no projeto; a coleta fica para a próxima vez.'); sair(0); }
if (!rodar('git', ['pull', '--ff-only', '--quiet'])) { log('Não consegui atualizar o projeto (git pull). Tento na próxima vez.'); sair(0); }
// Se uma coleta anterior fez commit mas não conseguiu publicar, publica agora.
rodar('git', ['push', '-q', 'origin', 'main']);

// Uma etapa por vez, nunca em paralelo. Se uma parar (limite da execução, 429 ou recusa), as outras ficam para depois.
const etapas = [
  ['Itens e receitas', ['scripts/coletar-wiki.mjs']],
  // Personagens vêm do Dreamlight Valley Tracker e de missoes.json; fotos já baixadas. Aqui só os bichinhos.
  ['Bichinhos', ['scripts/coletar-extras.mjs', '--sem-personagens', '--sem-imagens']],
  ['Missões', ['scripts/coletar-missoes.mjs']],
];
for (const [nome, args] of etapas) {
  log(`${nome}...`);
  if (!rodar(process.execPath, args)) {
    log(`${nome}: parou antes do fim (limite desta execução ou a wiki pediu pausa). O que veio ficou salvo; continua na próxima vez.`);
    rodar('git', ['checkout', '--', 'data', 'public']);
    rodar('git', ['clean', '-fdq', 'data', 'public']);
    sair(0);
  }
}

// Compara como o Git compara ao salvar (ignora diferença só de fim de linha).
rodar('git', ['add', '-A', 'data', 'public']);
// Mudança só na data "verificado em" não vale um commit por dia: publica a data nova no máximo
// uma vez por semana. Qualquer outra mudança publica na hora.
const diff = spawnSync('git', ['diff', '--cached', '-U0', '--', 'data', 'public'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).stdout;
const linhas = diff.split('\n').filter((l) => /^[+-](?![+-])/.test(l));
const houveMudanca = spawnSync('git', ['diff', '--cached', '--quiet']).status === 1; // inclui ícones (binários)
const soData = !/^Binary files/m.test(diff) && linhas.length > 0 && linhas.every((l) => /"verificadoEm":/.test(l));
const ultimaAuto = Number(spawnSync('git', ['log', '-1', '--format=%ct', '--grep=coleta automática'], { encoding: 'utf8' }).stdout.trim()) || 0;
const semanaPassou = Date.now() / 1000 - ultimaAuto > 7 * 86400;
const mudou = houveMudanca && (!soData || semanaPassou);
if (!mudou) {
  rodar('git', ['reset', '-q']);
  rodar('git', ['checkout', '--', 'data', 'public']);
  log('Tudo em dia: nada novo na wiki.');
  sair(0);
}
rodar('git', ['reset', '-q']);

log('Dados novos. Conferindo o site (validação e build)...');
if (!rodar('npm', ['run', 'build'])) {
  log('O build falhou com os dados novos. Nada foi publicado; desfiz as mudanças. Veja o registro acima.');
  rodar('git', ['checkout', '--', 'data', 'public']);
  rodar('git', ['clean', '-fdq', 'data', 'public']);
  sair(1);
}
rodar('git', ['add', 'data', 'public']);
const msg = `Dados da wiki atualizados (coleta automática)\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`;
if (!rodar('git', ['commit', '-q', '-m', msg])) { log('Não consegui fazer o commit.'); sair(1); }
if (!rodar('git', ['push', '-q', 'origin', 'main'])) { log('Commit feito, mas o push falhou; tento publicar na próxima vez.'); sair(1); }
log('Publicado! O site atualiza em alguns minutos.');
sair(0);
