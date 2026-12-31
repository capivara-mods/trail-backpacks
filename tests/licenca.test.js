import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const BP = path.join(ROOT, "packs/mochila_bp");
const RP = path.join(ROOT, "packs/mochila_rp");
const json = (p) => JSON.parse(fs.readFileSync(p, "utf8"));

test("manifests: mesmos UUIDs do servidor, versão nova, nome traduzido e direitos reservados", () => {
  const bp = json(path.join(BP, "manifest.json")), rp = json(path.join(RP, "manifest.json"));
  assert.equal(bp.header.uuid, "5979418e-a98d-46e1-aa1c-555428e33366");
  assert.equal(rp.header.uuid, "46c9bc67-80d0-433d-aec1-58f69b9ec99e");
  for (const j of [bp, rp]) {
    assert.deepEqual(j.header.version, [1, 5, 1]);
    for (const m of j.modules) assert.deepEqual(m.version, [1, 5, 1]);
    assert.equal(j.header.name, "pack.name");
    assert.equal(j.header.description, "pack.description");
    assert.deepEqual(j.metadata.authors, ["Adriano Rodrigues"]);
    assert.equal(j.metadata.license, "All Rights Reserved");
  }
  assert.deepEqual(bp.dependencies.find((d) => d.uuid === rp.header.uuid)?.version, [1, 5, 1]);
});

test("LICENSE na raiz e LICENSE.txt e ícone dentro dos dois packs", () => {
  const raiz = fs.readFileSync(path.join(ROOT, "LICENSE"), "utf8");
  assert.match(raiz, /^Trail Backpacks — Minecraft Bedrock add-on$/m);
  assert.match(raiz, /Copyright \(c\) 2026 Adriano Rodrigues\. All rights reserved\./);
  assert.match(raiz, /Todos os direitos reservados/);
  for (const p of [BP, RP]) {
    assert.equal(fs.readFileSync(path.join(p, "LICENSE.txt"), "utf8"), raiz);
    assert.ok(fs.existsSync(path.join(p, "pack_icon.png")), `pack_icon em ${p}`);
  }
});

test("entidades da caixa geradas por tools/gerar_entidades.py (sem cópia de outro add-on)", () => {
  for (const n of ["couro", "diamante", "netherite"]) {
    const e = json(path.join(BP, `entities/bau_${n}.json`));
    assert.equal(e.format_version, "1.21.0");
    const c = e["minecraft:entity"].components;
    assert.ok(c["minecraft:custom_hit_test"], "o clique acerta a caixa");
    assert.ok(c["minecraft:collision_box"].height >= 64, "coluna alta: o clique pega a caixa em qualquer altura do olhar");
  }
});
