// Índice da busca global, gerado no build.
import { itens, receitas, biomas, receitasComItem, categoriaPt, origemPt, categoriaReceitaPt, numero, rotaItem, rotaReceita } from '../lib/dados.js';
import { url, urlImagem } from '../lib/config.js';

export function GET() {
  const indice = [
    ...itens.map((i) => {
      const { diretas, genericas } = receitasComItem(i);
      const onde = [i.origens.map(origemPt).join(', '), i.biomas.map((b) => biomas.find((x) => x.id === b).nome.pt).join(', ')].filter(Boolean).join(' · ');
      const usos = diretas.length + genericas.length;
      return {
        tipo: categoriaPt(i.categoria).pt,
        nome: i.nome.pt, nomeEn: i.nomeEn,
        url: url(rotaItem(i.id)), img: urlImagem(i.imagem),
        resumo: [onde, i.precoVenda != null ? `${numero(i.precoVenda)} moedas` : null, usos ? `em ${usos} ${usos === 1 ? 'receita' : 'receitas'}` : null].filter(Boolean).join(' · '),
      };
    }),
    ...receitas.map((r) => ({
      tipo: `Receita · ${categoriaReceitaPt(r.categoria).pt}`,
      nome: r.nome.pt, nomeEn: r.nomeEn,
      url: url(rotaReceita(r.id)), img: urlImagem(r.imagem),
      resumo: `${'★'.repeat(r.estrelas)} · ${numero(r.precoVenda)} moedas · ${r.ingredientes.map((x) => x.nome.pt).join(', ')}`,
      chaves: r.ingredientes.map((x) => `${x.nome.pt} ${x.nomeEn}`).join(' '),
    })),
    ...biomas.map((b) => ({
      tipo: 'Bioma', nome: b.nome.pt, nomeEn: b.nomeEn, url: url(`biomas/${b.id}/`), img: null,
      resumo: b.desbloqueio.luzDosSonhos ? `Desbloqueio: ${numero(b.desbloqueio.luzDosSonhos)} de Dreamlight` : 'Disponível desde o início',
    })),
  ];
  return new Response(JSON.stringify(indice), { headers: { 'Content-Type': 'application/json' } });
}
