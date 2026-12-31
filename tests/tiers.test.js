import { test } from "node:test";
import assert from "node:assert/strict";
import {
  TIERS, BACKPACK_ITEMS, isBackpack, frontPos, topBlock, topCenter, newId, isValidId, structureId, insideBounds, corpoNaArea,
} from "../packs/mochila_bp/scripts/lib/tiers.js";

test("três mochilas com 18, 27 e 54 espaços", () => {
  assert.deepEqual(BACKPACK_ITEMS, ["moch:couro", "moch:diamante", "moch:netherite"]);
  assert.deepEqual(BACKPACK_ITEMS.map((k) => TIERS[k].slots), [18, 27, 54]);
});

test("isBackpack só aceita as mochilas", () => {
  assert.ok(isBackpack("moch:diamante"));
  assert.ok(!isBackpack("moch:bau_diamante"));
  assert.ok(!isBackpack("minecraft:chest"));
  assert.ok(!isBackpack("toString"));
  assert.ok(!isBackpack(undefined));
});

test("frontPos fica na frente dos olhos, com o centro da caixa na mira", () => {
  const p = frontPos({ x: 10, y: 65.6, z: 20 }, { x: 0, y: 0, z: 1 }, 1, 0.45);
  assert.deepEqual(p, { x: 10, y: 65.6 - 0.45, z: 21 });
});

test("topBlock é a última camada do mundo, na coluna do jogador", () => {
  assert.deepEqual(topBlock({ x: -0.5, y: 70, z: 15.9 }, 320), { x: -1, y: 319, z: 15 });
  assert.deepEqual(topBlock({ x: 3, y: 40, z: 3 }, 128), { x: 3, y: 127, z: 3 });
  assert.deepEqual(topCenter({ x: -1, y: 319, z: 15 }), { x: -0.5, y: 319, z: 15.5 });
});

test("id novo é válido e vira um nome de estrutura com namespace", () => {
  let i = 0;
  const seq = () => (i++ % 36) / 36;
  const id = newId(seq);
  assert.equal(id.length, 16);
  assert.ok(isValidId(id));
  assert.ok(isValidId(newId()));
  assert.ok(!isValidId("x"));
  assert.ok(!isValidId(42));
  assert.ok(!isValidId("ABC def ghi jkl"));
  assert.equal(structureId("abc12345"), "moch:b_abc12345");
});

test("insideBounds: a caixa no topo da coluna entra na área salva; fora da coluna, não", () => {
  const from = { x: -1, y: 311, z: 15 }, to = { x: -1, y: 319, z: 15 };
  assert.ok(insideBounds(topCenter({ x: -1, y: 319, z: 15 }), from, to));
  assert.ok(insideBounds({ x: -0.01, y: 311, z: 15.99 }, from, to));
  assert.ok(!insideBounds({ x: 0, y: 319, z: 15.5 }, from, to)); // empurrada para a coluna do lado
  assert.ok(!insideBounds({ x: -0.5, y: 310.9, z: 15.5 }, from, to)); // caiu demais
  assert.ok(!insideBounds({ x: -0.5, y: 320, z: 15.5 }, from, to));
});

test("corpoNaArea: veículo ao lado da coluna entra, mesmo com o centro fora (clonava o girocóptero)", () => {
  const from = { x: 206, y: 100, z: 205 }, to = { x: 206, y: 102, z: 205 };
  assert.ok(corpoNaArea({ x: 205.5, y: 100, z: 205.5 }, from, to)); // caso visto em jogo
  assert.ok(corpoNaArea({ x: 206.5, y: 98.5, z: 206.9 }, from, to)); // pés abaixo, corpo dentro
  assert.ok(corpoNaArea({ x: 204.5, y: 100, z: 205.5 }, from, to)); // balão, 3 blocos de largura
  assert.ok(!corpoNaArea({ x: 203.5, y: 100, z: 205.5 }, from, to)); // longe
  assert.ok(!corpoNaArea({ x: 205.5, y: 95.5, z: 205.5 }, from, to)); // a caixa já subiu acima dele
  assert.ok(!corpoNaArea({ x: 205.5, y: 103, z: 205.5 }, from, to)); // acima da área
  assert.ok(corpoNaArea({ x: 207.4, y: 60, z: 205.5 }, from, to, 128)); // caixa de outra mochila, 128 de altura
});
