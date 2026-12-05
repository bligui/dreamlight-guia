// Fotos de biomas e personagens: só aparecem se o arquivo existir em public/img/.
// Para acrescentar, coloque as imagens em fotos/biomas ou fotos/personagens e rode `npm run fotos`.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { urlImagem } from './config.js';

const temArquivo = (rel) => existsSync(join(process.cwd(), 'public', 'img', rel));
export const fotoBioma = (id) => (temArquivo(`biomas/${id}.webp`) ? urlImagem(`biomas/${id}.webp`) : null);
export const fotoPersonagem = (id) => (temArquivo(`personagens/${id}.webp`) ? urlImagem(`personagens/${id}.webp`) : null);
