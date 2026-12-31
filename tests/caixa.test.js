// Abrir, guardar e perder a caixa, com o backpack.js de verdade num jogo de mentira.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { jogo, ItemStack, Jogador, passa, descarrega, carrega, mata, ligaScript, limpaMundo, salvaMundo, cai, abreTela, fechaTela } from "./jogo-falso.js";

const caixas = () => jogo.ents.filter((e) => e.matches());
const itens = (c) => c.container.itens.filter((x) => x && !x.typeId.startsWith("moch:btn")).map((x) => `${x.amount}x ${x.typeId}`);
const aberta = () => {
  assert.equal(caixas().length, 1, "uma caixa só");
  return caixas()[0];
};
let p, mochila;
const segura = () => { p.container.itens[0] = mochila; passa(6); };
const guarda = () => { mochila = p.container.itens[0]; p.container.itens[0] = undefined; passa(8); };
const CHEIA = ["5x minecraft:dirt", "40x minecraft:diamond"];

/** Mochila salva com 5 terras, reaberta, e com 40 diamantes postos depois disso. */
beforeEach(async () => {
  limpaMundo();
  await ligaScript();
  p = new Jogador();
  jogo.jogadores = [p];
  mochila = new ItemStack("moch:couro");
  segura();
  aberta().container.setItem(0, new ItemStack("minecraft:dirt", 5));
  guarda();
  segura();
  aberta().container.setItem(1, new ItemStack("minecraft:diamond", 40));
  passa(24);
});

test("guardar e reabrir devolve tudo", () => {
  guarda();
  assert.equal(caixas().length, 0);
  segura();
  assert.deepEqual(itens(aberta()), CHEIA);
});

test("servidor cai com a mochila aberta e a caixa já está carregada na volta", async () => {
  await ligaScript();
  passa(6);
  assert.deepEqual(itens(aberta()), CHEIA);
});

test("servidor cai com a mochila aberta e a caixa carrega depois do jogador", async () => {
  const viva = aberta();
  descarrega(viva);
  await ligaScript();
  passa(6);
  assert.deepEqual(itens(aberta()), CHEIA);
  carrega(viva);
  passa(6);
  assert.deepEqual(itens(aberta()), CHEIA, "a caixa velha sai, sem duplicar");
  guarda();
  segura();
  assert.deepEqual(itens(aberta()), CHEIA);
});

test("servidor cai de novo depois de a caixa ser refeita: não duplica nem perde", async () => {
  descarrega(aberta());
  await ligaScript();
  passa(6);
  const segunda = aberta();
  descarrega(segunda);
  await ligaScript();
  passa(6);
  carrega(segunda);
  passa(6);
  assert.deepEqual(itens(aberta()), CHEIA);
});

test("caixa some com a mochila aberta, é refeita, e o servidor cai: a refeita não volta em dobro", async () => {
  descarrega(aberta());
  passa(310);
  const refeita = aberta();
  assert.deepEqual(itens(refeita), CHEIA);
  passa(4);
  descarrega(refeita);
  await ligaScript();
  passa(6);
  carrega(refeita);
  passa(6);
  assert.deepEqual(itens(aberta()), CHEIA);
});

test("o jogo recusa o salvamento e o jogador reabre longe", () => {
  const viva = aberta();
  jogo.falhaAoSalvar = true;
  guarda();
  jogo.falhaAoSalvar = false;
  descarrega(viva);
  p.location.x += 40;
  segura();
  assert.deepEqual(itens(aberta()), CHEIA);
  carrega(viva);
  passa(6);
  assert.deepEqual(itens(aberta()), CHEIA);
});

test("mochila dentro da mochila (solta ou na shulker) volta com o código dela", () => {
  const outra = new ItemStack("moch:diamante");
  outra.setDynamicProperty("moch:id", "outramochila1234");
  const shulker = new ItemStack("minecraft:undyed_shulker_box");
  shulker.container.setItem(0, outra);
  aberta().container.setItem(2, outra);
  aberta().container.setItem(3, shulker);
  passa(24);
  descarrega(aberta());
  passa(310);
  const c = aberta().container;
  assert.equal(c.getItem(2).getDynamicProperty("moch:id"), "outramochila1234");
  assert.equal(c.getItem(3).container.getItem(0).getDynamicProperty("moch:id"), "outramochila1234");
});

for (const guardando of [false, true]) {
  test(`/kill na caixa ${guardando ? "na fila de salvar" : "aberta"}: os itens ficam só no chão`, () => {
    const c = aberta();
    if (guardando) {
      mochila = p.container.itens[0];
      p.container.itens[0] = undefined;
      passa(2);
      assert.ok(c.isValid, "ainda na fila");
    }
    mata(c);
    passa(8);
    if (!guardando) guarda();
    segura();
    assert.deepEqual(itens(aberta()), []);
    assert.deepEqual(jogo.chao.filter((x) => !x.typeId.startsWith("moch:btn")).map((x) => x.typeId), ["minecraft:dirt", "minecraft:diamond"]);
  });
}

for (const vezes of [1, 2]) {
  test(`servidor morre logo depois de guardar ${vezes}x: volta o que o mundo salvo tinha`, async () => {
    guarda();
    salvaMundo();
    for (let i = 0; i < vezes; i++) {
      segura();
      aberta().container.setItem(1, undefined); // tirou os diamantes; no mundo que volta eles ainda estão aqui
      aberta().container.setItem(2, new ItemStack("minecraft:apple", i + 1));
      guarda();
    }
    cai();
    await ligaScript();
    segura();
    assert.deepEqual(itens(aberta()), CHEIA);
    guarda();
    segura();
    assert.deepEqual(itens(aberta()), CHEIA);
  });
}

test("outro jogador abre a caixa: ela sai de baixo dele, e a do dono volta com tudo", () => {
  const caixa = aberta();
  abreTela(p, caixa);
  passa(8);
  assert.ok(caixa.isValid, "o dono usa normalmente");
  abreTela(new Jogador("vizinho"), caixa);
  passa(8);
  assert.ok(!caixa.isValid, "a tela do vizinho fecha");
  assert.deepEqual(itens(aberta()), CHEIA);
});

test("mochila nas costas: abre com a mão vazia, sem roubar o clique de porta e baú", () => {
  guarda();
  p.secundaria.itens[0] = mochila;
  passa(6);
  const naFrente = () => { passa(2); return aberta().location.z > p.location.z; };
  assert.ok(naFrente(), "mirando no nada, o clique é da mochila");
  assert.deepEqual(itens(aberta()), CHEIA);
  p.mira = {};
  assert.ok(!naFrente(), "mirando num bloco, a caixa sai da frente");
  p.isSneaking = true;
  assert.ok(naFrente(), "agachado, abre sempre");
  p.container.itens[0] = new ItemStack("minecraft:diamond_sword");
  passa(8);
  assert.equal(caixas().length, 0, "com espada na mão, a mochila fica guardada");
  p.container.itens[0] = undefined;
  passa(8);
  assert.deepEqual(itens(aberta()), CHEIA);
});

test("mochila nas costas: item que cai na mão com a tela aberta não fecha a mochila", () => {
  for (const sai of [(c) => fechaTela(c), () => { p.rotacao.y += 5; }]) {
    mochila = p.container.itens[0] ?? mochila;
    p.container.itens[0] = undefined;
    p.secundaria.itens[0] = mochila;
    passa(8);
    const c = aberta();
    abreTela(p, c);
    p.container.itens[0] = new ItemStack("minecraft:bread", 3);
    p.mira = {};
    passa(8);
    assert.ok(c.isValid && c.location.z > p.location.z, "continua aberta, na frente");
    sai(c);
    passa(8);
    assert.equal(caixas().length, 0);
    p.container.itens[0] = undefined;
  }
});

const clicaMelhorar = () => {
  const c = aberta().container, i = c.itens.findIndex((x) => x?.typeId.startsWith("moch:btn_melhorar_"));
  assert.ok(i >= 0, "tem o botão");
  p.container.itens[20] = c.itens[i]; // o clique leva o item-botão para o inventário
  c.itens[i] = undefined;
  passa(4);
  assert.ok(!p.container.itens.some((x) => x?.typeId.startsWith("moch:btn")), "o botão não fica com o jogador");
};

test("Melhorar: gasta 1 metal, vira a próxima e os itens ficam nos mesmos espaços", () => {
  const id = p.container.itens[0].props["moch:id"];
  p.container.itens[0].nameTag = "Da Ana";
  p.container.itens[5] = new ItemStack("minecraft:diamond", 3);
  p.container.itens[6] = new ItemStack("minecraft:netherite_ingot", 1);
  aberta().container.setItem(17, new ItemStack("minecraft:apple", 9));
  const TUDO = [...CHEIA, "9x minecraft:apple"];
  for (const [vira, espacos] of [["diamante", 27], ["netherite", 54]]) {
    clicaMelhorar();
    const it = p.container.itens[0], c = aberta();
    assert.deepEqual([it.typeId, it.props["moch:id"], it.nameTag], ["moch:" + vira, id, "Da Ana"]);
    assert.equal(c.typeId, "moch:bau_" + vira);
    assert.deepEqual(itens(c), TUDO);
    assert.equal(c.container.itens[17].typeId, "minecraft:apple");
    assert.equal(c.container.itens[espacos].typeId, "moch:btn_iguais", "os botões vão para depois dos espaços novos");
    guarda();
    segura();
    assert.deepEqual(itens(aberta()), TUDO, "guardada e reaberta");
  }
  assert.equal(p.container.itens[5].amount, 2);
  assert.equal(p.container.itens[6], undefined);
  assert.ok(!aberta().container.itens.some((x) => x?.typeId.startsWith("moch:btn_melhorar")), "netherite é a última");
});

test("Melhorar sem o metal, ou com erro no meio, não muda nada", () => {
  clicaMelhorar();
  assert.equal(p.container.itens[0].typeId, "moch:couro");
  assert.deepEqual(itens(aberta()), CHEIA);
  p.container.itens[5] = new ItemStack("minecraft:diamond", 3);
  const de = p.getComponent;
  p.getComponent = function (k) {
    const eq = de.call(this, k);
    return k !== "minecraft:equippable" ? eq : { getEquipmentSlot: (s) => Object.assign(eq.getEquipmentSlot(s), { setItem() { throw new Error("falha de teste"); } }) };
  };
  clicaMelhorar();
  p.getComponent = de;
  assert.equal(p.container.itens[0].typeId, "moch:couro");
  assert.equal(p.container.itens.reduce((n, x) => n + (x?.typeId === "minecraft:diamond" ? x.amount : 0), 0), 3, "o metal volta");
  assert.deepEqual(itens(aberta()), CHEIA);
});

test("Melhorar com a mochila nas costas", () => {
  guarda();
  p.secundaria.itens[0] = mochila;
  p.container.itens[5] = new ItemStack("minecraft:diamond", 1);
  passa(8);
  abreTela(p, aberta());
  clicaMelhorar();
  assert.equal(p.secundaria.itens[0].typeId, "moch:diamante");
  assert.equal(p.container.itens[0], undefined);
  assert.deepEqual(itens(aberta()), CHEIA);
});

test("servidor cai logo depois de Melhorar: nada some nem volta em dobro", async () => {
  p.container.itens[5] = new ItemStack("minecraft:diamond", 1);
  clicaMelhorar();
  salvaMundo();
  cai();
  await ligaScript();
  passa(12);
  assert.equal(aberta().typeId, "moch:bau_diamante");
  assert.deepEqual(itens(aberta()), CHEIA);
  guarda();
  segura();
  assert.deepEqual(itens(aberta()), CHEIA);
});

test("servidor cai e o mundo volta para antes de Melhorar", async () => {
  p.container.itens[5] = new ItemStack("minecraft:diamond", 1);
  salvaMundo();
  const antes = p.container.itens.map((x) => x?.clone());
  clicaMelhorar();
  guarda();
  p.container.itens = antes;
  cai();
  await ligaScript();
  passa(12);
  assert.equal(aberta().typeId, "moch:bau_couro");
  assert.deepEqual(itens(aberta()), CHEIA);
  assert.equal(p.container.itens[5].amount, 1);
});

test("mochila nova, nunca guardada, e o servidor cai: não volta em dobro", async () => {
  guarda();
  mochila = new ItemStack("moch:couro");
  segura();
  aberta().container.setItem(0, new ItemStack("minecraft:dirt", 5));
  passa(24);
  salvaMundo();
  cai();
  await ligaScript();
  passa(12);
  assert.deepEqual(itens(aberta()), ["5x minecraft:dirt"]);
});

test("Melhorar: o metal sai num tick e a mochila troca em outro (juntos, o jogo da pessoa descarta o aviso)", () => {
  p.container.itens[5] = new ItemStack("minecraft:diamond", 64);
  const c = aberta().container, i = c.itens.findIndex((x) => x?.typeId.startsWith("moch:btn_melhorar_"));
  c.itens[i] = undefined;
  let nTick = 0;
  const visto = {};
  while (Object.keys(visto).length < 2 && nTick++ < 10) {
    passa(1);
    if (p.container.itens[5].amount === 63) visto.metal ??= nTick;
    if (p.container.itens[0].typeId === "moch:diamante") visto.mochila ??= nTick;
  }
  assert.ok(visto.metal < visto.mochila, JSON.stringify(visto));
});

test("Melhorar e largar a mochila no mesmo instante devolve o metal", () => {
  p.container.itens[5] = new ItemStack("minecraft:diamond", 1);
  const c = aberta().container, i = c.itens.findIndex((x) => x?.typeId.startsWith("moch:btn_melhorar_"));
  c.itens[i] = undefined;
  while (p.container.itens[5]) passa(1);
  mochila = p.container.itens[0];
  p.container.itens[0] = new ItemStack("minecraft:stone", 1);
  passa(12);
  assert.equal(mochila.typeId, "moch:couro");
  assert.deepEqual(p.container.itens.filter((x) => x?.typeId === "minecraft:diamond").map((x) => x.amount), [1]);
  segura();
  assert.deepEqual(itens(aberta()), CHEIA);
});
