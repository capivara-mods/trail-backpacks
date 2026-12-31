// Ações dos botões da mochila. Lógica pura: recebe "containers" com getItem/setItem
// (os do jogo ou falsos nos testes) e itens com typeId/amount/maxAmount/isStackableWith/clone.
// Nunca cria nem apaga itens: só move quantidades entre espaços.

import { isBackpack, TIERS } from "./tiers.js";

export const BUTTONS = [
  { id: "iguais", item: "moch:btn_iguais" },
  { id: "tudo", item: "moch:btn_tudo" },
  { id: "organizar", item: "moch:btn_organizar" },
  { id: "pegar", item: "moch:btn_pegar" },
  { id: "soltar", item: "moch:btn_soltar" },
];

/** Botões desta mochila, um por espaço depois da área de guardar; a última não tem para o que melhorar. */
export function botoesDe(tier) {
  return tier.vira ? [...BUTTONS, { id: "melhorar", item: tier.vira.replace(":", ":btn_melhorar_") }] : BUTTONS;
}

export function inventorySize(tier) {
  return tier.slots + botoesDe(tier).length;
}

export const BUTTON_ITEMS = [...new Set(Object.values(TIERS).flatMap(botoesDe).map((b) => b.item))];

export function isButton(typeId) {
  return BUTTON_ITEMS.includes(typeId);
}

// Inventário do jogador: 0–8 hotbar, 9–35 inventário.
export const HOTBAR = [0, 8];
export const MAIN = [9, 35];

/** Item que nunca sai do lugar por uma ação (mochila, botão). */
export function isLocked(item) {
  return !item || isBackpack(item.typeId) || isButton(item.typeId);
}

function withAmount(item, amount) {
  const c = item.clone();
  c.amount = amount;
  return c;
}

/**
 * Põe `item` nos espaços [from, to] de `c`: primeiro completa pilhas iguais, depois
 * usa espaços vazios. Devolve quantos couberam.
 */
export function addToRange(c, item, from, to) {
  let rem = item.amount;
  for (let i = from; i <= to && rem > 0; i++) {
    const t = c.getItem(i);
    if (!t || !t.isStackableWith(item) || t.amount >= t.maxAmount) continue;
    const move = Math.min(rem, t.maxAmount - t.amount);
    c.setItem(i, withAmount(t, t.amount + move));
    rem -= move;
  }
  for (let i = from; i <= to && rem > 0; i++) {
    if (c.getItem(i)) continue;
    const move = Math.min(rem, item.maxAmount);
    c.setItem(i, withAmount(item, move));
    rem -= move;
  }
  return item.amount - rem;
}

/** Move o que couber do espaço `slot` de `src` para [from, to] de `dst`. Devolve a quantidade. */
function moveSlot(src, slot, dst, from, to) {
  const item = src.getItem(slot);
  if (!item) return 0;
  const moved = addToRange(dst, item, from, to);
  if (moved === 0) return 0;
  src.setItem(slot, moved >= item.amount ? undefined : withAmount(item, item.amount - moved));
  return moved;
}

/** Guardar iguais: do inventário inteiro (com a hotbar), só itens que empilham e já existem na mochila. */
export function guardarIguais(bag, size, inv) {
  const types = new Set();
  for (let i = 0; i < size; i++) {
    const it = bag.getItem(i);
    if (it && it.maxAmount > 1) types.add(it.typeId);
  }
  let moved = 0;
  for (let s = HOTBAR[0]; s <= MAIN[1]; s++) {
    const it = inv.getItem(s);
    if (isLocked(it) || it.maxAmount <= 1 || !types.has(it.typeId)) continue;
    moved += moveSlot(inv, s, bag, 0, size - 1);
  }
  return moved;
}

/** Guardar tudo: o inventário sem a hotbar. `locked` diz o que nunca sai (padrão: mochilas e botões). */
export function guardarTudo(bag, size, inv, locked = isLocked) {
  let moved = 0;
  for (let s = MAIN[0]; s <= MAIN[1]; s++) {
    if (locked(inv.getItem(s))) continue;
    moved += moveSlot(inv, s, bag, 0, size - 1);
  }
  return moved;
}

/** Pegar tudo: para o inventário primeiro, depois a hotbar. Devolve a quantidade. */
export function pegarTudo(bag, size, inv) {
  let moved = 0;
  for (let i = 0; i < size; i++) {
    if (!bag.getItem(i)) continue;
    moved += moveSlot(bag, i, inv, MAIN[0], MAIN[1]);
    moved += moveSlot(bag, i, inv, HOTBAR[0], HOTBAR[1]);
  }
  return moved;
}

/** Tira da mochila o que sobrou depois de pegar (para soltar no chão). */
export function takeRest(bag, size) {
  const rest = [];
  for (let i = 0; i < size; i++) {
    const it = bag.getItem(i);
    if (!it) continue;
    rest.push(it);
    bag.setItem(i);
  }
  return rest;
}

/**
 * Ordem do Organizar: pela família (o fim do id: oak_log -> log, iron_ore -> ore), depois pelo
 * material (o começo), com o "descascado" logo depois do normal. Assim os troncos ficam juntos,
 * as tábuas juntas, os minérios juntos, em vez de espalhados pela ordem alfabética do id.
 */
// Armadura e ferramenta não seguem a família: um conjunto (capacete, peitoral, calças, botas) ou um
// jogo de ferramentas do mesmo material fica junto, na ordem da peça.
const PECA_ARMADURA = { helmet: 0, helm: 0, cap: 0, crown: 0, hood: 0, chestplate: 1, chest: 1, tunic: 1, leggings: 2, legs: 2, pants: 2, greaves: 2, boots: 3, shoes: 3 };
const PECA_FERRAMENTA = { sword: 0, pickaxe: 1, axe: 2, shovel: 3, hoe: 4, hammer: 5 };

export function sortKey(typeId) {
  const nome = typeId.slice(typeId.indexOf(":") + 1);
  const partes = nome.split("_");
  const familia = partes.length > 1 ? partes.pop() : nome;
  let material = partes.join("_");
  if (material && familia in PECA_ARMADURA) return ["armadura", material, PECA_ARMADURA[familia], 0, typeId];
  if (material && familia in PECA_FERRAMENTA) return ["ferramenta", material, PECA_FERRAMENTA[familia], 0, typeId];
  const descascado = material.startsWith("stripped_");
  if (descascado) material = material.slice("stripped_".length);
  return [familia, material, 0, descascado ? 1 : 0, typeId];
}

function compareOrdem(a, b) {
  for (let i = 0; i < a.length; i++) {
    if (a[i] < b[i]) return -1;
    if (a[i] > b[i]) return 1;
  }
  return 0;
}

export function organizar(bag, size) {
  const items = [];
  for (let i = 0; i < size; i++) {
    const it = bag.getItem(i);
    if (it) items.push(it);
  }
  const merged = [];
  for (const it of items) {
    let rem = it.amount;
    for (const m of merged) {
      if (rem === 0) break;
      if (m.amount >= m.maxAmount || !m.item.isStackableWith(it)) continue;
      const move = Math.min(rem, m.maxAmount - m.amount);
      m.amount += move;
      rem -= move;
    }
    if (rem > 0) merged.push({ item: it, amount: rem, maxAmount: it.maxAmount, typeId: it.typeId });
  }
  merged.sort((a, b) => compareOrdem(sortKey(a.typeId), sortKey(b.typeId)) || b.amount - a.amount);
  for (let i = 0; i < size; i++) {
    const m = merged[i];
    bag.setItem(i, m ? withAmount(m.item, m.amount) : undefined);
  }
  return merged.length;
}
