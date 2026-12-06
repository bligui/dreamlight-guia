// Esquemas (formato esperado) de todos os arquivos de dados.
// Se um JSON fugir deste formato, `npm run validar` (e o build) falha com a explicação.
import { z } from 'zod';

const id = z.string().regex(/^[a-z0-9-]+$/, 'use só letras minúsculas, números e hífen');
const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'data no formato AAAA-MM-DD');
const BIOMAS = ['praca', 'prado-pacifico', 'praia-deslumbrante', 'floresta-da-bravura', 'clareira-da-confianca', 'planalto-ensolarado', 'picos-gelados', 'terras-esquecidas'];
const bioma = z.enum(BIOMAS);
const imagem = z.string().regex(/^[a-z]+\/[a-z0-9-]+\.webp$/, 'caminho relativo a public/img, ex.: itens/tilapia.webp').nullable();

export const fonte = z.object({
  nome: z.string(),
  url: z.string().url(),
  revisao: z.number().int().optional(),
  licenca: z.string().optional(),
});

/** Observação que varia por plataforma, ex.: { "Switch": "..." } */
const plataformas = z.record(z.enum(['PC', 'Mac', 'Xbox', 'PlayStation', 'Switch', 'Todas']), z.string()).nullable();

export const item = z.object({
  id,
  nomeEn: z.string(),
  tipo: z.string().nullable(),
  categoria: z.string().nullable(),
  biomas: z.array(bioma),
  _biomasForaDoJogoBase: z.array(z.string()).optional(),
  origens: z.array(z.string()),
  lojas: z.array(z.object({ loja: z.string(), bioma: bioma.optional() })),
  lagos: z.array(z.string()),
  energia: z.number().nullable(),
  precoVenda: z.number().nullable(),
  precoCompra: z.number().nullable(),
  semente: z.string().nullable(),
  tempoCrescimentoMin: z.number().nullable(),
  tempoReaparecimentoMin: z.number().nullable(),
  horario: z.string().nullable(),
  plataformas,
  imagem,
  /** Campos que vieram de fonte com erros conhecidos e ainda não foram conferidos. */
  aConferir: z.array(z.enum(['energia', 'precoVenda', 'precoCompra'])).optional(),
  /** Só sabemos o nome (aparece em receitas); o resto da ficha ainda falta. */
  incompleto: z.boolean().optional(),
  /** Observação curta em português (evento, desbloqueio, horário). */
  notaPt: z.string().optional(),
  /** Números como vieram da fonte, antes de juntar com outras (usado pelo relatório de conferência). */
  valoresDaFonte: z.record(z.string(), z.number().nullable()).optional(),
  fonte,
  verificadoEm: data,
  removidoDaFonte: data.optional(),
});

export const ingredienteReceita = z.object({
  tipo: z.enum(['item', 'generico']),
  ref: id,
  nomeEn: z.string(),
  qtd: z.number().int().min(1),
});

export const receita = z.object({
  id,
  nomeEn: z.string(),
  categoria: z.enum(['entrada', 'prato-principal', 'sobremesa']).nullable(),
  estrelas: z.number().int().min(1).max(5),
  energia: z.number(),
  precoVenda: z.number(),
  ingredientes: z.array(ingredienteReceita).min(1),
  valoresMinimos: z.boolean(),
  desbloqueio: z.object({ tipo: z.enum(['cozinhar', 'especial']), notaEn: z.string().optional(), notaPt: z.string().optional() }),
  plataformas,
  imagem,
  fonte,
  verificadoEm: data,
  removidoDaFonte: data.optional(),
});

export const generico = z.object({ id, nomeEn: z.string(), termo: z.string(), imagem, fonte, verificadoEm: data });

export const termo = z.object({
  pt: z.string().nullable(),
  oficial: z.boolean(),
  fonte: z.string(),
  revisado: z.boolean(),
  nota: z.string().optional(),
});
export const glossario = z.object({ _sobre: z.string().optional(), termos: z.record(z.string(), termo) });

export const biomaInfo = z.object({
  id: bioma,
  nomeEn: z.string(),
  ordem: z.number().int(),
  desbloqueio: z.object({ luzDosSonhos: z.number(), notaEn: z.string().nullable() }),
  bichinhoEn: z.string(),
  vizinhos: z.array(bioma),
  temBarracaPateta: z.boolean(),
  cor: z.string(),
  fonte,
  verificadoEm: data,
});

export const pateta = z.object({
  fonte,
  verificadoEm: data,
  barracas: z.array(z.object({
    bioma,
    sementes: z.array(z.object({ etapa: z.string(), custoMelhoria: z.number().nullable(), duvidaNaFonte: z.boolean().optional(), semente: z.string(), item: id, preco: z.number().nullable() })),
    rotativos: z.array(z.object({ item: id, nomeEn: z.string(), preco: z.number(), limiteDiario: z.number().nullable() })),
  })),
});

export const novidade = z.object({
  data,
  titulo: z.string(),
  tipo: z.enum(['site', 'jogo', 'dados']),
  itens: z.array(z.string()),
  fonte: z.object({ nome: z.string(), url: z.string().url() }).nullable(),
});

const link = z.object({ nome: z.string(), url: z.string().url() });

export const atualizacoes = z.object({
  _sobre: z.string().optional(),
  proxima: z.object({ titulo: z.string(), dataPrevista: data, resumo: z.string(), fonte: link }).nullable().optional(),
  lista: z.array(z.object({
    id,
    versao: z.string().nullable(),
    data,
    titulo: z.string(),
    resumo: z.string(),
    adicionado: z.array(z.string()),
    mudou: z.array(z.string()),
    corrigido: z.array(z.string()),
    plataformas: plataformas.optional(),
    fontes: z.array(link).min(1),
    verificadoEm: data,
  })),
});

export const problemas = z.object({
  _sobre: z.string().optional(),
  lista: z.array(z.object({
    id,
    titulo: z.string(),
    descricao: z.string(),
    plataformas: z.array(z.enum(['PC', 'Mac', 'Xbox', 'PlayStation', 'Switch', 'Todas'])),
    solucaoTemporaria: z.string().nullable(),
    desde: data,
    resolvidoEm: data.nullable(),
    resolvidoNaVersao: z.string().nullable(),
    fontes: z.array(link).min(1),
    verificadoEm: data,
  })),
});

export const correcoes =z.object({
  _sobre: z.string().optional(),
  itens: z.record(id, z.record(z.string(), z.any())),
  receitas: z.record(id, z.record(z.string(), z.any())),
  genericos: z.record(id, z.record(z.string(), z.any())),
});
