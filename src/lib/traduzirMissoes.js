// Tradução dos textos de missões (objetivos, rotina, desbloqueio) para português.
// 1) Frase inteira no dicionário manual (data/missoes-pt.json) → usa a tradução feita à mão.
// 2) Senão, tenta os padrões abaixo, trocando nomes de itens, personagens e lugares pelo glossário.
// 3) Se sobrar inglês, devolve null (quem chama decide o que mostrar).

const EXTRAS = {
  'the Valley': 'o Vale', Valley: 'Vale', 'the Village': 'o Vale', Village: 'Vale', 'Dreamlight Valley': 'Dreamlight Valley',
  Inventory: 'inventário', Backpack: 'mochila', 'Collection Menu': 'menu de coleção', 'Dreamlight Duties': 'tarefas Dreamlight',
  'Dream Castle': 'Castelo dos Sonhos', 'the Dream Castle': 'o Castelo dos Sonhos', 'Night Thorn': 'espinho da noite', 'Night Thorns': 'espinhos da noite',
  'Scrooge McDuck sign': 'placa do Tio Patinhas', "Scrooge's Store": 'loja do Tio Patinhas', "Scrooge McDuck's store": 'loja do Tio Patinhas',
  'Crafting Station': 'bancada de criação', 'Cooking Station': 'estação de cozinha', 'Furniture menu': 'menu de móveis', 'Furniture Mode': 'modo de móveis',
  Meadow: 'Prado', 'the Meadow': 'o Prado', 'Forest': 'Floresta', Beach: 'Praia', Plateau: 'Planalto', Glade: 'Clareira',
  "Merlin's House": 'casa do Merlin', 'Star Coins': 'moedas estelares', 'Watering Can': 'regador', Pickaxe: 'picareta', Shovel: 'pá', 'Fishing Rod': 'vara de pesca',
  'Royal Pickaxe': 'picareta real', 'Royal Shovel': 'pá real', 'Royal Fishing Rod': 'vara de pesca real', 'Royal Watering Can': 'regador real', Camera: 'câmera',
  Wardrobe: 'guarda-roupa', House: 'casa', 'your House': 'sua casa', 'your home': 'sua casa', 'the House': 'a casa', Ingredients: 'ingredientes', ingredients: 'ingredientes',
  items: 'itens', materials: 'materiais', Recipe: 'receita', Memory: 'memória', Memories: 'memórias', Dreamscape: 'Mundo dos Sonhos',
};
const ARTIGO = /^(?:the|a|an|some|your|his|her|their)\s+/i;

export function criarTradutor(glossario, manual = {}) {
  const nomes = new Map();
  for (const [en, t] of Object.entries(glossario.termos || {})) if (t?.pt && !/^Any /.test(en)) nomes.set(en, t.pt);
  for (const [en, pt] of Object.entries(EXTRAS)) if (!nomes.has(en)) nomes.set(en, pt);
  const ordem = [...nomes.keys()].sort((a, b) => b.length - a.length);
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const reNomes = new RegExp(`(?<![\\w'])(${ordem.map(esc).join('|')})(?![\\w'])`, 'g');

  // Troca nomes conhecidos; null se ainda sobrar palavra em inglês.
  const nome = (x) => {
    let s = x.trim().replace(/[.!:]+$/, '').replace(ARTIGO, '');
    if (!s) return null;
    if (nomes.has(s)) return nomes.get(s);
    const partes = [];
    const resto = s.replace(reNomes, (m) => { partes.push(nomes.get(m)); return `\u0001${partes.length - 1}\u0001`; });
    const so = resto.replace(/\u0001\d+\u0001/g, '').replace(/\b(?:and|&|the|a|an|of|s)\b/gi, '').replace(/[\s,'’()\d.-]+/g, '');
    if (so) return null;
    return resto.replace(/ and /g, ' e ').replace(/\bthe\b /gi, '').replace(/\u0001(\d+)\u0001/g, (_, i) => partes[i]);
  };

  const P = (re, f) => [re, f];
  const padroes = [
    P(/^(?:Talk|Speak) (?:to|with) (.+)$/i, (a) => `Fale com ${a}`),
    P(/^(?:Return|Go back|Head back) to (.+)$/i, (a) => `Volte até ${a}`),
    P(/^See what (.+) thinks$/i, (a) => `Veja o que ${a} acha`),
    P(/^Check (?:in )?(?:on|with) (.+)$/i, (a) => `Veja como está ${a}`),
    P(/^Bring (.+?) to (.+)$/i, (a, b) => `Leve ${a} para ${b}`),
    P(/^Give (.+?) to (.+)$/i, (a, b) => `Entregue ${a} para ${b}`),
    P(/^Show (.+?) to (.+)$/i, (a, b) => `Mostre ${a} para ${b}`),
    P(/^Craft (.+)$/i, (a) => `Crie ${a} na bancada de criação`),
    P(/^Cook (.+)$/i, (a) => `Cozinhe ${a}`),
    P(/^Place (.+?) (?:in|inside) (.+)$/i, (a, b) => `Coloque ${a} em ${b}`),
    P(/^Place (.+?) (?:near|next to|close to) (.+)$/i, (a, b) => `Coloque ${a} perto de ${b}`),
    P(/^Place (.+?) on (.+)$/i, (a, b) => `Coloque ${a} sobre ${b}`),
    P(/^Place (.+)$/i, (a) => `Coloque ${a}`),
    P(/^Find (.+)$/i, (a) => `Encontre ${a}`),
    P(/^Search (?:for )?(.+)$/i, (a) => `Procure ${a}`),
    P(/^Look for (.+)$/i, (a) => `Procure ${a}`),
    P(/^(?:Pick up|Get|Grab|Collect|Obtain) (.+)$/i, (a) => `Pegue ${a}`),
    P(/^Follow (.+)$/i, (a) => `Siga ${a}`),
    P(/^Listen to (.+?)(?: talk| talking| discuss)?$/i, (a) => `Ouça ${a}`),
    P(/^Take a (?:photo|picture|pic) of (.+)$/i, (a) => `Tire uma foto de ${a}`),
    P(/^Take a (?:photo|picture|selfie) with (.+)$/i, (a) => `Tire uma foto com ${a}`),
    P(/^(?:Enter|Go inside|Go into) (.+)$/i, (a) => `Entre em ${a}`),
    P(/^(?:Go to|Head to|Visit|Travel to) (.+)$/i, (a) => `Vá até ${a}`),
    P(/^Unlock (.+)$/i, (a) => `Desbloqueie ${a}`),
    P(/^Decorate (.+)$/i, (a) => `Decore ${a}`),
    P(/^Water (.+)$/i, (a) => `Regue ${a}`),
    P(/^Plant (.+)$/i, (a) => `Plante ${a}`),
    P(/^Harvest (.+)$/i, (a) => `Colha ${a}`),
    P(/^Investigate (.+)$/i, (a) => `Investigue ${a}`),
    P(/^Inspect (.+)$/i, (a) => `Examine ${a}`),
    P(/^Explore (.+)$/i, (a) => `Explore ${a}`),
    P(/^Remove (.+)$/i, (a) => `Retire ${a}`),
    P(/^Open (.+)$/i, (a) => `Abra ${a}`),
    P(/^Interact with (.+)$/i, (a) => `Interaja com ${a}`),
    P(/^Put on (.+)$/i, (a) => `Vista ${a}`),
    P(/^Wear (.+)$/i, (a) => `Vista ${a}`),
    P(/^Clean (?:up )?(.+)$/i, (a) => `Limpe ${a}`),
    P(/^Repair (.+)$/i, (a) => `Conserte ${a}`),
    P(/^Use (.+)$/i, (a) => `Use ${a}`),
    P(/^Dig up (.+)$/i, (a) => `Desenterre ${a}`),
    P(/^Mine (.+)$/i, (a) => `Minere ${a}`),
    P(/^Fish (?:up )?(.+)$/i, (a) => `Pesque ${a}`),
    P(/^Catch (.+)$/i, (a) => `Pesque ${a}`),
    P(/^Eat (.+)$/i, (a) => `Coma ${a}`),
    P(/^Sell (.+)$/i, (a) => `Venda ${a}`),
    P(/^Buy (.+)$/i, (a) => `Compre ${a}`),
    P(/^Hug (.+)$/i, (a) => `Abrace ${a}`),
    P(/^Confront (.+)$/i, (a) => `Enfrente ${a}`),
    P(/^Consult (?:with )?(.+)$/i, (a) => `Converse com ${a}`),
    P(/^Ask (.+)$/i, (a) => `Pergunte para ${a}`),
    P(/^Wait for (.+)$/i, (a) => `Espere ${a}`),
    P(/^Meet (.+)$/i, (a) => `Encontre ${a}`),
  ];
  const FIXAS = {
    'gather the following items': 'Junte estes itens:', 'gather the following ingredients': 'Junte estes ingredientes:', 'gather the following materials': 'Junte estes materiais:',
    'gather the following': 'Junte o seguinte:', 'collect the following items': 'Colete estes itens:', 'collect the following': 'Colete o seguinte:',
    'make sure you have the following items in your inventory': 'Tenha estes itens no inventário:', 'make sure you have the following in your inventory': 'Tenha isto no inventário:',
    'make sure you have in your inventory': 'Tenha no inventário:', 'make sure you have the following materials in your inventory': 'Tenha estes materiais no inventário:',
    'make sure you have the following ingredients in your inventory': 'Tenha estes ingredientes no inventário:', 'make sure you have the following': 'Tenha o seguinte:',
    'pick it up': 'Pegue o item.', 'investigate it': 'Investigue.', 'you found the recipe': 'Você achou a receita!', 'leave the dreamscape': 'Saia do Mundo dos Sonhos.',
    'search for a clue': 'Procure uma pista.', 'get the key': 'Pegue a chave.', 'walk towards the light': 'Caminhe em direção à luz.', 'the door is locked': 'A porta está trancada...',
    'complete dreamlight duties': 'Complete tarefas Dreamlight.', 'unlock the dream castle': 'Desbloqueie o Castelo dos Sonhos.', 'enter the dream castle': 'Entre no Castelo dos Sonhos.',
  };

  return function traduzir(en) {
    if (!en) return en;
    if (manual[en] != null) return manual[en];
    let s = en.trim();
    // "(3)" no fim = quantidade
    let qtd = '';
    const mq = /\s*\((\d+)\)\.?$/.exec(s);
    if (mq) { qtd = ` (${mq[1]})`; s = s.slice(0, mq.index); }
    const fim = /[:]$/.test(s) ? ':' : /[!]$/.test(s) ? '!' : '.';
    const base = s.replace(/[.!:…]+$/, '').trim();
    const chave = base.toLowerCase().replace(/\.\.\.$/, '');
    if (FIXAS[chave]) return FIXAS[chave] + qtd;
    // Linha que é só um nome (subitem de lista)
    const n = nome(base);
    if (n) return n + qtd;
    for (const [re, f] of padroes) {
      const m = re.exec(base);
      if (!m) continue;
      const args = m.slice(1).map(nome);
      if (args.some((a) => a == null)) continue;
      return f(...args) + (fim === ':' ? ':' : '.') + qtd;
    }
    return null;
  };
}
