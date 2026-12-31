import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TIERS, FAMILY } from "../packs/mochila_bp/scripts/lib/tiers.js";
import { botoesDe, inventorySize } from "../packs/mochila_bp/scripts/lib/actions.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const BP = path.join(ROOT, "packs/mochila_bp");
const RP = path.join(ROOT, "packs/mochila_rp");
const json = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const lang = (f) => Object.fromEntries(
  fs.readFileSync(path.join(RP, "texts", f), "utf8").split("\n").filter((l) => l.includes("=")).map((l) => l.split("=")),
);

test("manifests: BP depende do RP na mesma versão", () => {
  const bp = json(path.join(BP, "manifest.json"));
  const rp = json(path.join(RP, "manifest.json"));
  const dep = bp.dependencies.find((d) => d.uuid === rp.header.uuid);
  assert.ok(dep);
  assert.deepEqual(dep.version, rp.header.version);
  assert.equal(bp.dependencies.find((d) => d.module_name === "@minecraft/server").version, "2.11.0");
});

test("cada mochila tem item, receita, caixa e ícone coerentes", () => {
  const tex = json(path.join(RP, "textures/item_texture.json")).texture_data;
  for (const [itemId, tier] of Object.entries(TIERS)) {
    const name = itemId.split(":")[1];
    const item = json(path.join(BP, `items/${name}.json`))["minecraft:item"];
    assert.equal(item.description.identifier, itemId);
    assert.equal(item.components["minecraft:max_stack_size"], 1);
    const icon = item.components["minecraft:icon"];
    assert.ok(tex[icon], `textura ${icon}`);
    assert.ok(fs.existsSync(path.join(RP, tex[icon].textures + ".png")));

    const r = json(path.join(BP, `recipes/${name}.json`))["minecraft:recipe_shaped"];
    assert.deepEqual(r.pattern, ["LSL", "LCL", "LML"]);
    assert.equal(r.key.M.item, tier.metal);
    assert.equal(r.key.L.item, "minecraft:leather");
    assert.equal(r.key.C.item, "minecraft:chest");
    assert.equal(r.result.item, itemId);

    const ent = json(path.join(BP, `entities/${tier.entity.split(":")[1]}.json`))["minecraft:entity"];
    assert.equal(ent.description.identifier, tier.entity);
    const inv = ent.components["minecraft:inventory"];
    assert.equal(inv.inventory_size, inventorySize(tier), "área de guardar + botões");
    assert.equal(inv.can_be_siphoned_from, false, "funil não puxa da caixa");
    assert.ok(ent.components["minecraft:type_family"].family.includes(FAMILY));
    assert.equal(ent.components["minecraft:damage_sensor"].triggers[0].deals_damage, false);
  }
});

test("textos em pt_BR e en_US com as mesmas chaves", () => {
  const pt = lang("pt_BR.lang");
  const en = lang("en_US.lang");
  assert.deepEqual(Object.keys(pt).sort(), Object.keys(en).sort());
  for (const [itemId, tier] of Object.entries(TIERS)) {
    const name = itemId.split(":")[1];
    assert.ok(pt[`moch.item.${name}`]);
    assert.ok(pt[`entity.${tier.entity}.name`]);
  }
});

test("tela de baú escolhe o tamanho e mostra o nome traduzido pelo título invisível da caixa", () => {
  const ui = json(path.join(RP, "ui/chest_screen.json"));
  const vars = ui.small_chest_screen.modifications[0].value;
  const titulos = Object.values(TIERS).map((t) => t.title);
  assert.equal(new Set(titulos).size, titulos.length, "títulos diferentes");
  for (const tier of Object.values(TIERS)) {
    assert.match(tier.title, /^§r(§[0-9a-f])+$/, "só códigos de formatação (invisível)");
    assert.ok(!tier.title.startsWith("§r§0"), "§r§0 é do Wings & Wheels");
    const v = vars.find((x) => x.requires === `($moch_title = '${tier.title}')`);
    assert.ok(v, `condição para ${tier.entity}`);
    assert.equal(v.$container_size, tier.slots);
    assert.equal(v.$moch_nome, `entity.${tier.entity}.name`);
    assert.equal(v.$moch_root_panel, `chest.moch_${tier.slots}_root_panel`);
    const topo = JSON.stringify(ui[`moch_${tier.slots}_top_half`]);
    assert.ok(topo.includes('"text":"$moch_nome"'), `rótulo traduzido no topo de ${tier.slots}`);
    assert.ok(!topo.includes('"chest_label@chest.chest_label":{}'), "o rótulo do jogo mostraria o título invisível");
  }
});

test("botões: itens, ícones, textos e coluna da tela apontando para os espaços certos", () => {
  const tex = json(path.join(RP, "textures/item_texture.json")).texture_data;
  const pt = lang("pt_BR.lang");
  const en = lang("en_US.lang");
  for (const b of Object.values(TIERS).flatMap(botoesDe)) {
    const name = b.item.split(":")[1];
    const item = json(path.join(BP, `items/${name}.json`))["minecraft:item"];
    assert.equal(item.description.identifier, b.item);
    assert.equal(item.description.menu_category.category, "none", "botão não aparece no criativo");
    const icon = item.components["minecraft:icon"];
    assert.ok(fs.existsSync(path.join(RP, tex[icon].textures + ".png")));
    assert.ok(pt[`moch.btn.${b.id}`] && en[`moch.btn.${b.id}`]);
  }
  const ui = json(path.join(RP, "ui/chest_screen.json"));
  for (const tier of Object.values(TIERS)) {
    const col = JSON.stringify(ui[`moch_botoes_${tier.slots}`]);
    assert.equal(col.split("@chest.moch_botao\"").length - 1, botoesDe(tier).length);
    botoesDe(tier).forEach((b, i) => {
      assert.ok(col.includes(`"b_${b.id}@chest.moch_botao":{"collection_index":${tier.slots + i},`), `${b.id} no espaço ${tier.slots + i}`);
    });
  }
  for (const k of ["moch.msg.guardados", "moch.msg.pegos", "moch.msg.soltos", "moch.msg.organizada", "moch.msg.nada", "moch.msg.melhorou_diamante", "moch.msg.melhorou_netherite", "moch.msg.falta_diamante", "moch.msg.falta_netherite"]) {
    assert.ok(pt[k] && en[k], k);
  }
});

test("mochila 3D: o attachable só usa modelo, textura e animação que existem", () => {
  const rp = new URL("../packs/mochila_rp/", import.meta.url), le = (p) => JSON.parse(fs.readFileSync(new URL(p, rp), "utf8"));
  const anims = le("animations/moch.animation.json").animations;
  for (const t of ["couro", "diamante", "netherite"]) {
    const d = le(`attachables/moch_${t}.json`)["minecraft:attachable"].description;
    assert.equal(d.identifier, "moch:" + t);
    const geo = le(`models/entity/moch_${t}.geo.json`)["minecraft:geometry"][0];
    assert.equal(geo.description.identifier, d.geometry.default);
    assert.ok(fs.readFileSync(new URL(d.textures.default + ".png", rp)).length > 0);
    const ossos = new Set(geo.bones.map((b) => b.name));
    // segurada fica na mão; na mão secundária fica nas costas
    assert.deepEqual(d.scripts.animate.slice(0, 2), [{ mao: "!c.is_first_person && c.item_slot == 'main_hand'" }, { costas: "!c.is_first_person && c.item_slot != 'main_hand'" }]);
    assert.ok(Math.min(...geo.bones.find((b) => b.name === "mao").cubes.map((c) => c.origin[1])) > 0.5, "na mão não encosta no chão");
    for (const passo of d.scripts.animate) for (const nome of Object.keys(passo)) {
      const a = anims[d.animations[nome]];
      assert.ok(a, nome);
      for (const o of Object.keys(a.bones)) assert.ok(ossos.has(o), o);
    }
  }
});
