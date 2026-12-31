import { test } from "node:test";
import assert from "node:assert/strict";
import { lerItem, copiaDe, textoCopia, gravaTexto, leTexto, PEDACO, parseTexto } from "../packs/mochila_bp/scripts/lib/tiers.js";

const item = (typeId, amount, extra = {}) => ({
  typeId, amount, nameTag: extra.nome,
  getLore: () => extra.lore ?? [],
  getComponent: (c) => c === "minecraft:durability" && extra.dano != null ? { damage: extra.dano }
    : c === "minecraft:enchantable" && extra.enc ? { getEnchantments: () => extra.enc.map(([id, level]) => ({ type: { id }, level })) }
    : c === "minecraft:potion" && extra.pocao ? { potionEffectType: { id: extra.pocao[0] }, potionDeliveryType: { id: extra.pocao[1] } }
    : c === "minecraft:inventory" && extra.dentro ? { container: { size: extra.dentro.length, getItem: (i) => extra.dentro[i] } }
    : undefined,
});

test("lerItem guarda tipo, quantidade, nome, lore, dano e encantamentos", () => {
  const o = lerItem(item("item:espada", 1, { nome: "Fiel", lore: ["linha"], dano: 12, enc: [["sharpness", 5]] }), 3);
  assert.deepEqual(o, { s: 3, t: "item:espada", n: 1, nome: "Fiel", lore: ["linha"], dano: 12, enc: [["sharpness", 5]] });
  assert.deepEqual(lerItem(item("minecraft:dirt", 64), 0), { s: 0, t: "minecraft:dirt", n: 64 });
});

test("lerItem guarda o tipo da poção e o que está dentro do bundle, até bundle dentro de bundle", () => {
  const pocao = item("minecraft:splash_potion", 1, { pocao: ["minecraft:long_swiftness", "ThrownSplash"] });
  assert.deepEqual(lerItem(pocao, 0), { s: 0, t: "minecraft:splash_potion", n: 1, pocao: ["minecraft:long_swiftness", "ThrownSplash"] });
  const interno = item("minecraft:red_bundle", 1, { dentro: [item("minecraft:stone", 5)] });
  const b = lerItem(item("minecraft:bundle", 1, { nome: "Kit", dentro: [undefined, pocao, interno] }), 2);
  assert.deepEqual(b, {
    s: 2, t: "minecraft:bundle", n: 1, nome: "Kit", dentro: [
      { s: 1, t: "minecraft:splash_potion", n: 1, pocao: ["minecraft:long_swiftness", "ThrownSplash"] },
      { s: 2, t: "minecraft:red_bundle", n: 1, dentro: [{ s: 0, t: "minecraft:stone", n: 5 }] },
    ],
  });
  assert.deepEqual(lerItem(item("minecraft:bundle", 1, { dentro: [undefined] }), 0), { s: 0, t: "minecraft:bundle", n: 1 }); // vazio
});

test("copiaDe pula espaço vazio e botão, e não passa do tamanho da mochila", () => {
  const slots = [item("minecraft:diamond", 2), undefined, item("moch:btn_x", 1), item("minecraft:stone", 5)];
  const c = { getItem: (i) => slots[i] };
  const r = copiaDe(c, 2, (t) => t.startsWith("moch:btn"));
  assert.deepEqual(r, [{ s: 0, t: "minecraft:diamond", n: 2 }]);
  assert.deepEqual(copiaDe(c, 4, (t) => t.startsWith("moch:btn")).map((o) => o.s), [0, 3]);
});

test("textoCopia fica legível no log", () => {
  assert.equal(textoCopia([]), "vazia");
  assert.equal(textoCopia([{ s: 0, t: "minecraft:diamond", n: 2 }, { s: 1, t: "item:espada", n: 1, nome: "Fiel", enc: [["sharpness", 5], ["unbreaking", 3]], dano: 12 }]),
    '2x minecraft:diamond; 1x item:espada "Fiel" [sharpness 5, unbreaking 3] dano 12');
});

test("gravaTexto divide o que não cabe numa propriedade só, e apaga os pedaços que sobram", () => {
  const m = new Map();
  const mundo = { getDynamicProperty: (k) => m.get(k), setDynamicProperty: (k, v) => (v === undefined ? m.delete(k) : m.set(k, v)) };
  const grande = "😀".repeat(PEDACO * 2) + "fim";
  gravaTexto(mundo, "moch:c_a", grande);
  assert.equal(m.size, 3);
  for (const v of m.values()) assert.ok(Buffer.byteLength(v) <= 32767); // limite do jogo por propriedade
  assert.equal(leTexto(mundo, "moch:c_a"), grande);
  gravaTexto(mundo, "moch:c_a", "{}");
  assert.deepEqual([...m], [["moch:c_a", "{}"]]); // igual ao formato antigo
  assert.equal(leTexto(mundo, "moch:c_a"), "{}");
  gravaTexto(mundo, "moch:c_a", grande);
  gravaTexto(mundo, "moch:c_a", undefined);
  assert.equal(m.size, 0);
  assert.equal(leTexto(mundo, "moch:c_a"), undefined);
});

test("parseTexto lê de volta a linha do log", () => {
  const itens = [{ s: 0, t: "minecraft:diamond", n: 2 }, { s: 1, t: "minecraft:diamond_pickaxe", n: 1, enc: [["unbreaking", 2], ["efficiency", 2]] },
    { s: 2, t: "minecraft:flint_and_steel", n: 1, dano: 26 }, { s: 3, t: "item:espada", n: 1, nome: "Fiel da Silva", enc: [["sharpness", 5]], dano: 3 }];
  assert.deepEqual(parseTexto(textoCopia(itens)), itens);
  assert.deepEqual(parseTexto("vazia"), []);
  assert.throws(() => parseTexto("dois diamantes"));
});

test("parseTexto lê de volta bundle, bundle dentro de bundle e poção", () => {
  const itens = [
    { s: 0, t: "minecraft:bundle", n: 1, nome: "Kit; {1}", dentro: [
      { s: 0, t: "minecraft:potion", n: 1, pocao: ["minecraft:healing", "Consume"] },
      { s: 1, t: "minecraft:red_bundle", n: 1, dentro: [{ s: 0, t: "minecraft:bow", n: 1, enc: [["power", 4]], dano: 12 }] },
    ] },
    { s: 1, t: "minecraft:stone", n: 5 }];
  assert.equal(textoCopia(itens), '1x minecraft:bundle "Kit; {1}" {1x minecraft:potion (minecraft:healing Consume); 1x minecraft:red_bundle {1x minecraft:bow [power 4] dano 12}}; 5x minecraft:stone');
  assert.deepEqual(parseTexto(textoCopia(itens)), itens);
  for (const ruim of ["1x minecraft:bundle {1x minecraft:stone", "1x minecraft:stone}", "1x minecraft:stone; lixo"]) assert.throws(() => parseTexto(ruim));
});

test("nome com aspas não vira outro item, e descrição e código da mochila voltam do log", () => {
  const itens = [
    { s: 0, t: "minecraft:dirt", n: 1, nome: 'a"; 64x minecraft:diamond_block "b' },
    { s: 1, t: "wings:balao", n: 1, nome: "barra \\ e\nlinha", lore: ['Tanque: 80% ["x"]', "§7dois; {3}"] },
    { s: 2, t: "moch:couro", n: 1, id: "outramochila1234" },
    { s: 3, t: "minecraft:bundle", n: 1, lore: ["kit"], dentro: [{ s: 0, t: "minecraft:stone", n: 5 }] },
  ];
  assert.ok(!textoCopia(itens).includes("\n"), "uma linha só");
  assert.deepEqual(parseTexto(textoCopia(itens)), itens);
});
