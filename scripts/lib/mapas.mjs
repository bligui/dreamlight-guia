// Mapas fixos inglês -> chave interna. Os NOMES exibidos em PT-BR ficam no glossário
// (data/glossario.json), não aqui.

/** Biomas do JOGO BASE. Qualquer outro (Eternity Isle, Storybook Vale) é descartado. */
export const BIOMAS_BASE = {
  'Plaza': 'praca',
  'Peaceful Meadow': 'prado-pacifico',
  'Dazzle Beach': 'praia-deslumbrante',
  'Forest of Valor': 'floresta-da-bravura',
  'Glade of Trust': 'clareira-da-confianca',
  'Sunlit Plateau': 'planalto-ensolarado',
  'Frosted Heights': 'picos-gelados',
  'Forgotten Lands': 'terras-esquecidas',
};

/** Categorias de item (ingtype / category / type da wiki). */
export const CATEGORIAS = {
  'Fish': 'peixe',
  'Seafood': 'fruto-do-mar',
  'Fruit': 'fruta',
  'Vegetables': 'vegetal',
  'Vegetable': 'vegetal',
  'Spices': 'especiaria',
  'Spice': 'especiaria',
  'Grains': 'grao',
  'Grain': 'grao',
  'Dairy and Oil': 'laticinio',
  'Dairy': 'laticinio',
  'Sweet': 'adocante',
  'Sweets': 'adocante',
  'Sweetener': 'adocante',
  'Meat': 'carne',
  'Ice': 'gelo',
  'Nuts': 'noz',
  'Flowers': 'flor',
  'Gem': 'gema',
  'Gems': 'gema',
  'Crafting Materials': 'material',
  'Foraging': 'forrageavel',
};

/**
 * Ingredientes genéricos usados em receitas ("qualquer peixe" etc.).
 * Chave = como aparece em {{IngredientList}}.
 */
export const GENERICOS = {
  'Fish': 'peixe',
  'Seafood': 'fruto-do-mar',
  'Fruit': 'fruta',
  'Vegetables': 'vegetal',
  'Spices': 'especiaria',
  'Grains': 'grao',
  'Dairy and Oil': 'laticinio',
  'Sweet': 'adocante',
  'Sweets': 'adocante',
  'Sweetener': 'adocante',
  'Meat': 'carne',
  'Ice': null, // "Ice" é um item específico, não genérico
};

/** Origens (campo "from"). */
export const ORIGENS = {
  'fishing': 'pesca',
  'Fishing': 'pesca',
  'Foraging': 'coleta',
  'foraging': 'coleta',
  'Gardening': 'jardinagem',
  'Mining': 'mineracao',
  "Goofy's Stall": 'barraca-pateta',
  "Goofy's Caravan": 'caravana-pateta',
  'Chez Remy': 'chez-remy',
  "Remy's Pantry": 'chez-remy',
  "Aladdin's Gem Stall": 'barraca-gemas-aladdin',
  'Digging': 'escavacao',
};

/** Cor do lago de pesca (fish pools). */
export const LAGOS = { White: 'branco', Blue: 'azul', Green: 'verde', Gold: 'dourado', Purple: 'roxo', Rainbow: 'arco-iris' };

export const CATEGORIAS_RECEITA = { 'Appetizers': 'entrada', 'Entrées': 'prato-principal', 'Entrees': 'prato-principal', 'Desserts': 'sobremesa' };
