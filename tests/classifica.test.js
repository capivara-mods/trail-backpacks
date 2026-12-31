import { test } from "node:test";
import assert from "node:assert/strict";
import { classificaCaixa } from "../packs/mochila_bp/scripts/lib/tiers.js";

const base = { t: "aaa", bv: 5, wt: "aaa", wv: 5, repostas: [], soAtual: false, temNome: true, esperandoEstrutura: false, temEstrutura: () => true };
const c = (o) => classificaCaixa({ ...base, ...o });

test("caixa com o código do mundo e versão em dia é a atual", () => {
  assert.equal(c({}), "atual");
});

test("caixa com o código do mundo mas versão velha é repetida", () => {
  assert.equal(c({ bv: 4 }), "repetida");
});

test("código na lista de repostas é repetida, mesmo sendo o do mundo", () => {
  assert.equal(c({ repostas: ["aaa"] }), "repetida");
  assert.equal(c({ t: "bbb", repostas: ["bbb"] }), "repetida");
});

test("outra caixa física (código diferente) é perdida: os itens voltam", () => {
  assert.equal(c({ t: "bbb" }), "perdida");
});

test("modo só a atual (devolver/limpar): tudo que não é a atual sai, nunca volta como perdida", () => {
  assert.equal(c({ soAtual: true }), "atual");
  assert.equal(c({ soAtual: true, t: "bbb" }), "repetida");
  assert.equal(c({ soAtual: true, t: undefined }), "repetida");
  assert.equal(c({ soAtual: true, bv: 4 }), "repetida");
  assert.equal(c({ soAtual: true, repostas: ["aaa"] }), "repetida");
});

test("caixa sem código (antiga)", () => {
  assert.equal(c({ t: undefined }), "perdida"); // o mundo já tem código
  assert.equal(c({ t: undefined, wt: undefined, bv: 5 }), "atual");
  assert.equal(c({ t: undefined, wt: undefined, bv: 4 }), "perdida");
  assert.equal(c({ t: undefined, wt: undefined, wv: undefined, esperandoEstrutura: true }), "atual");
  assert.equal(c({ t: undefined, wt: undefined, wv: undefined, temNome: false }), "perdida");
  assert.equal(c({ t: undefined, wt: undefined, wv: undefined, temNome: false, temEstrutura: () => false }), "atual");
});
