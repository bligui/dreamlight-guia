// Dados pessoais de quem usa o site (favoritos, checklist, lista de compras).
// Ficam só neste aparelho, no localStorage. Nada é enviado para lugar nenhum.

export type Lista = 'fav' | 'feito';
type Estado = { fav: Record<string, 1>; feito: Record<string, 1>; compras: Record<string, number>; marcadosCompra: Record<string, 1> };

const CHAVE = 'guia:pessoal';
const vazio = (): Estado => ({ fav: {}, feito: {}, compras: {}, marcadosCompra: {} });

export function ler(): Estado {
  try { return { ...vazio(), ...JSON.parse(localStorage.getItem(CHAVE) || '{}') }; } catch { return vazio(); }
}
function gravar(e: Estado) {
  try { localStorage.setItem(CHAVE, JSON.stringify(e)); } catch {}
  window.dispatchEvent(new CustomEvent('pessoal:mudou'));
}

export const tem = (lista: Lista, chave: string) => !!ler()[lista][chave];

export function alternar(lista: Lista, chave: string) {
  const e = ler();
  if (e[lista][chave]) delete e[lista][chave]; else e[lista][chave] = 1;
  gravar(e);
  return !!e[lista][chave];
}

export const compras = () => ler().compras;
export function definirCompra(receita: string, qtd: number) {
  const e = ler();
  if (qtd > 0) e.compras[receita] = Math.min(99, Math.round(qtd)); else delete e.compras[receita];
  gravar(e);
}
export function limparCompras() { const e = ler(); e.compras = {}; e.marcadosCompra = {}; gravar(e); }
export const marcadoCompra = (k: string) => !!ler().marcadosCompra[k];
export function alternarMarcadoCompra(k: string) {
  const e = ler();
  if (e.marcadosCompra[k]) delete e.marcadosCompra[k]; else e.marcadosCompra[k] = 1;
  gravar(e);
}

/** Exporta/importa tudo como texto (backup manual). */
export const exportar = () => JSON.stringify(ler());
export function importar(texto: string) {
  const d = JSON.parse(texto);
  if (typeof d !== 'object' || !d) throw new Error('Backup inválido');
  gravar({ ...vazio(), ...d });
}

/** Liga todos os botões [data-pessoal="fav|feito"][data-chave] da página. */
export function ligarBotoes(raiz: ParentNode = document) {
  const sincronizar = () => {
    const e = ler();
    for (const b of raiz.querySelectorAll<HTMLElement>('[data-pessoal][data-chave]')) {
      b.setAttribute('aria-pressed', String(!!e[b.dataset.pessoal as Lista]?.[b.dataset.chave!]));
    }
  };
  raiz.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-pessoal][data-chave]');
    if (!b) return;
    ev.preventDefault();
    alternar(b.dataset.pessoal as Lista, b.dataset.chave!);
  });
  window.addEventListener('pessoal:mudou', sincronizar);
  window.addEventListener('storage', sincronizar);
  sincronizar();
}
