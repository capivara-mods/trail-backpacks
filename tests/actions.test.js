import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addToRange, guardarIguais, guardarTudo, pegarTudo, takeRest, organizar, BUTTONS, isButton,
} from "../packs/mochila_bp/scripts/lib/actions.js";

class Item {
  constructor(typeId, amount = 1, maxAmount = 64, tag = "") {
    this.typeId = typeId;
    this.amount = amount;
    this.maxAmount = maxAmount;
    this.tag = tag;
  }
  isStackableWith(o) {
    return o.typeId === this.typeId && o.tag === this.tag && this.maxAmount > 1;
  }
  clone() {
    return new Item(this.typeId, this.amount, this.maxAmount, this.tag);
  }
}

class Box {
  constructor(size, items = {}) {
    this.size = size;
    this.slots = new Array(size).fill(undefined);
    for (const [i, it] of Object.entries(items)) this.slots[Number(i)] = it;
  }
  getItem(i) {
    return this.slots[i];
  }
  setItem(i, it) {
    if (it !== undefined) {
      assert.ok(it.amount >= 1 && it.amount <= it.maxAmount, `quantidade válida (${it.amount})`);
    }
    this.slots[i] = it;
  }
  total(typeId) {
    return this.slots.reduce((n, it) => n + (it && it.typeId === typeId ? it.amount : 0), 0);
  }
}

const iron = (n) => new Item("minecraft:iron_ingot", n);
const torch = (n) => new Item("minecraft:torch", n);
const pick = () => new Item("minecraft:iron_pickaxe", 1, 1);

test("cinco botões na ordem combinada", () => {
  assert.deepEqual(BUTTONS.map((b) => b.id), ["iguais", "tudo", "organizar", "pegar", "soltar"]);
  assert.ok(isButton("moch:btn_soltar"));
  assert.ok(!isButton("moch:diamante"));
});

test("addToRange completa pilhas e depois usa espaços vazios, sem perder nada", () => {
  const c = new Box(3, { 0: iron(60), 2: torch(5) });
  assert.equal(addToRange(c, iron(70), 0, 2), 68, "só cabem 4 + 64");
  assert.equal(c.total("minecraft:iron_ingot"), 128);
  assert.equal(c.getItem(0).amount, 64);
  assert.equal(c.getItem(1).amount, 64);
  const full = new Box(1, { 0: torch(64) });
  assert.equal(addToRange(full, iron(3), 0, 0), 0);
});

test("Guardar iguais: 30 ferros na mochila + 64 no inventário (com hotbar) = 94; ferramenta fica", () => {
  const bag = new Box(27, { 0: iron(30), 1: pick() });
  const inv = new Box(36, { 2: iron(10), 3: pick(), 8: new Item("moch:diamante", 1, 1), 15: iron(54), 20: torch(20) });
  assert.equal(guardarIguais(bag, 27, inv), 64);
  assert.equal(bag.total("minecraft:iron_ingot"), 94);
  assert.equal(inv.total("minecraft:iron_ingot"), 0);
  assert.ok(inv.getItem(3), "picareta não é 'igual'");
  assert.ok(inv.getItem(8), "mochila na mão fica");
  assert.equal(inv.total("minecraft:torch"), 20, "o que não está na mochila fica");
});

test("Guardar tudo ignora a hotbar e as mochilas", () => {
  const bag = new Box(18);
  const inv = new Box(36, { 0: torch(10), 4: new Item("moch:couro", 1, 1), 9: iron(5), 10: pick(), 11: new Item("moch:netherite", 1, 1) });
  assert.equal(guardarTudo(bag, 18, inv), 6);
  assert.equal(inv.total("minecraft:torch"), 10);
  assert.ok(inv.getItem(11), "mochila no inventário não entra");
  assert.equal(bag.total("minecraft:iron_ingot"), 5);
});

test("Guardar tudo com a mochila cheia deixa o resto no inventário", () => {
  const bag = new Box(2, { 0: torch(64) });
  const inv = new Box(36, { 9: iron(64), 10: iron(10) });
  assert.equal(guardarTudo(bag, 2, inv), 64);
  assert.equal(bag.total("minecraft:iron_ingot") + inv.total("minecraft:iron_ingot"), 74);
});

test("Pegar tudo enche o inventário antes da hotbar e deixa o que não cabe", () => {
  const bag = new Box(27, { 0: iron(64), 1: torch(10) });
  const inv = new Box(36);
  for (let s = 9; s <= 35; s++) inv.slots[s] = new Item("minecraft:dirt", 64);
  inv.slots[0] = new Item("moch:diamante", 1, 1);
  for (let s = 2; s <= 8; s++) inv.slots[s] = new Item("minecraft:dirt", 64);
  assert.equal(pegarTudo(bag, 27, inv), 64, "só um espaço livre na hotbar");
  assert.equal(inv.getItem(1).typeId, "minecraft:iron_ingot");
  assert.equal(bag.total("minecraft:torch"), 10);
  const rest = takeRest(bag, 27);
  assert.equal(rest.length, 1);
  assert.equal(bag.total("minecraft:torch"), 0);
});

test("Pegar tudo prefere o inventário à hotbar", () => {
  const bag = new Box(27, { 0: iron(5) });
  const inv = new Box(36);
  pegarTudo(bag, 27, inv);
  assert.equal(inv.getItem(9).amount, 5);
  assert.equal(inv.getItem(0), undefined);
});

test("Organizar junta pilhas, ordena e não perde nada", () => {
  const bag = new Box(6, { 0: torch(10), 1: iron(40), 3: iron(40), 4: pick(), 5: torch(60) });
  organizar(bag, 6);
  assert.equal(bag.total("minecraft:iron_ingot"), 80);
  assert.equal(bag.total("minecraft:torch"), 70);
  assert.deepEqual(bag.slots.map((s) => s && `${s.typeId.split(":")[1]}:${s.amount}`), [
    "iron_pickaxe:1", "iron_ingot:64", "iron_ingot:16", "torch:64", "torch:6", undefined,
  ]);
});

test("Organizar agrupa por família: troncos juntos, tábuas juntas, descascado logo depois do normal", () => {
  const m = (id, n) => new Item("minecraft:" + id, n);
  const bag = new Box(8, {
    0: m("oak_planks", 20), 1: m("stripped_oak_log", 5), 2: m("birch_log", 10), 3: m("birch_planks", 30),
    4: m("oak_log", 64), 5: m("spruce_log", 3), 6: m("diamond_ore", 2), 7: m("iron_ore", 4),
  });
  organizar(bag, 8);
  assert.deepEqual(bag.slots.map((s) => s.typeId.split(":")[1]), [
    "birch_log", "oak_log", "stripped_oak_log", "spruce_log", "diamond_ore", "iron_ore", "birch_planks", "oak_planks",
  ]);
});

test("Organizar: id sem família (uma palavra só) e item de addon com a peça no namespace", () => {
  const bag = new Box(4, {
    0: new Item("minecraft:torch", 3), 1: new Item("boots:ascendant_boots", 1, 1),
    2: new Item("minecraft:cobblestone", 9), 3: new Item("moch:couro", 1, 1),
  });
  organizar(bag, 4);
  assert.deepEqual(bag.slots.map((s) => s.typeId), ["boots:ascendant_boots", "minecraft:cobblestone", "moch:couro", "minecraft:torch"]);
});

test("Organizar: conjunto de armadura fica junto (capacete, peitoral, calças, botas) e por material", () => {
  const a = (id) => new Item(id, 1, 1);
  const bag = new Box(10, {
    0: a("minecraft:diamond_boots"), 1: new Item("minecraft:oak_log", 10), 2: a("minecraft:iron_helmet"),
    3: a("minecraft:diamond_chestplate"), 4: a("boots:ascendant_boots"), 5: a("minecraft:diamond_helmet"),
    6: a("helmet:ascendant_helmet"), 7: a("minecraft:diamond_leggings"), 8: a("chestplate:ascendant_chestplate"),
    9: a("leggings:ascendant_leggings"),
  });
  organizar(bag, 10);
  assert.deepEqual(bag.slots.map((s) => s.typeId.split(":")[1]), [
    "ascendant_helmet", "ascendant_chestplate", "ascendant_leggings", "ascendant_boots",
    "diamond_helmet", "diamond_chestplate", "diamond_leggings", "diamond_boots",
    "iron_helmet", "oak_log",
  ]);
});

test("Organizar: ferramentas e armas do mesmo material ficam juntas", () => {
  const f = (id) => new Item("minecraft:" + id, 1, 1);
  const bag = new Box(6, { 0: f("iron_pickaxe"), 1: f("diamond_axe"), 2: f("iron_sword"), 3: f("diamond_pickaxe"), 4: f("diamond_sword"), 5: f("iron_shovel") });
  organizar(bag, 6);
  assert.deepEqual(bag.slots.map((s) => s.typeId.split(":")[1]), [
    "diamond_sword", "diamond_pickaxe", "diamond_axe", "iron_sword", "iron_pickaxe", "iron_shovel",
  ]);
});

test("Organizar não mistura itens que não empilham entre si", () => {
  const bag = new Box(3, { 0: new Item("minecraft:potion", 1, 1, "a"), 1: new Item("minecraft:potion", 1, 1, "b") });
  organizar(bag, 3);
  assert.equal(bag.slots.filter(Boolean).length, 2);
});

test("Guardar tudo no baú pode levar mochila (só o botão fica)", () => {
  const bau = new Box(27);
  const inv = new Box(36, { 9: new Item("moch:couro", 1, 1), 10: new Item("moch:btn_tudo", 1, 1), 11: iron(3) });
  const n = guardarTudo(bau, 27, inv, (it) => !it || isButton(it.typeId));
  assert.equal(n, 4);
  assert.ok(inv.getItem(10), "item-botão nunca vai para o baú");
  assert.equal(bau.total("moch:couro"), 1);
});

test("Menu do baú: abre com item que não se coloca, não abre com bloco", async () => {
  const { colocaBloco } = await import("../packs/mochila_bp/scripts/lib/bau.js");
  assert.ok(colocaBloco("minecraft:hopper", true), "funil é bloco");
  assert.ok(colocaBloco("minecraft:oak_sign", false), "placa vira bloco com outro id");
  assert.ok(colocaBloco("minecraft:water_bucket", false));
  assert.ok(colocaBloco("minecraft:comparator", false));
  assert.ok(!colocaBloco("minecraft:diamond_sword", false));
  assert.ok(!colocaBloco("minecraft:iron_ingot", false));
  assert.ok(!colocaBloco("tool:heros_pickaxe", false));
  assert.ok(!colocaBloco("minecraft:bread", false));
});
