import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const BP = path.join(ROOT, "packs/mochila_bp");
const RP = path.join(ROOT, "packs/mochila_rp");
const chaves = (p) => Object.fromEntries(fs.readFileSync(p, "utf8").split("\n").filter((l) => l.includes("=") && !l.startsWith("#"))
  .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));

test("inglês e português com as mesmas chaves, nos dois packs", () => {
  for (const pack of [BP, RP]) {
    const pt = chaves(path.join(pack, "texts/pt_BR.lang")), en = chaves(path.join(pack, "texts/en_US.lang"));
    assert.deepEqual(Object.keys(en).sort(), Object.keys(pt).sort(), pack);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(pack, "texts/languages.json"), "utf8")).sort(), ["en_US", "pt_BR"]);
  }
});

test("o inglês não ficou com texto em português", () => {
  for (const pack of [BP, RP]) {
    for (const [k, v] of Object.entries(chaves(path.join(pack, "texts/en_US.lang")))) {
      assert.ok(!/[ãõçáéíóúâêô]|mochila|baú/i.test(v), `${k}=${v}`);
    }
  }
});

test("nome do pack nos dois idiomas e nos dois packs", () => {
  for (const l of ["pt_BR", "en_US"]) {
    for (const p of [BP, RP]) {
      const t = fs.readFileSync(path.join(p, `texts/${l}.lang`), "utf8");
      assert.match(t, /^pack\.name=Trail Backpacks$/m);
      assert.match(t, /^pack\.description=.*© Adriano Rodrigues/m);
    }
  }
});

test("scripts não escrevem texto para o jogador fora das chaves de idioma", () => {
  const dir = path.join(BP, "scripts");
  const arquivos = fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(".js"));
  for (const f of arquivos) {
    const src = fs.readFileSync(path.join(dir, f), "utf8");
    for (const m of src.matchAll(/(setActionBar|sendMessage|\.title|\.body|\.button|setLore)\(\s*(["'`])/g)) {
      assert.fail(`${f}: ${m[1]} com texto fixo`);
    }
  }
});
