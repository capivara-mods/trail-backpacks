// Regras do menu rápido do baú que não dependem do jogo (dá para testar no node).

// Itens que viram bloco com outro id (placa, redstone, comparador, balde...).
const COLOCA = /(^|_)(sign|bucket|frame|redstone|repeater|comparator|seeds|string|lead|banner)$/;

/**
 * Item que, agachado + clique no baú, o jogo usa para colocar um bloco ao lado: aí o menu não abre.
 * `ehBloco`: o id do item também é um tipo de bloco (BlockTypes.get).
 */
export function colocaBloco(typeId, ehBloco) {
  return !!ehBloco || COLOCA.test(typeId.slice(typeId.indexOf(":") + 1));
}
