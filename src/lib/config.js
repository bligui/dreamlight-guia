// Configurações gerais do site.

export const REPO = 'bligui/dreamlight-guia';
export const SITE_NOME = 'Guia do Vale';
export const SITE_DESCRICAO = 'Guia de fã, não oficial, de Disney Dreamlight Valley em português: itens, receitas, biomas e ferramentas para jogar melhor.';

/**
 * Pasta (dentro de public/) de onde saem TODAS as imagens.
 * Para trocar todos os ícones de uma vez, crie outra pasta com os mesmos nomes de arquivo
 * (ex.: public/img-alternativo/itens/tilapia.webp) e mude o valor abaixo.
 */
export const PASTA_IMAGENS = 'img';

const BASE = import.meta.env.BASE_URL.replace(/\/?$/, '/');

/** Monta um link interno respeitando o endereço do GitHub Pages. */
export function url(caminho = '') {
  return BASE + String(caminho).replace(/^\//, '');
}

export function urlImagem(rel) {
  return rel ? url(`${PASTA_IMAGENS}/${rel}`) : null;
}
