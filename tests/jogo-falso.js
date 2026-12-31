// Jogo de mentira: só o que backpack.js usa de @minecraft/server, para testar abrir, guardar e
// perder a caixa. Caixa descarregada = isValid falso e fora de jogo.ents.
import { registerHooks } from "node:module";

registerHooks({
  resolve: (nome, ctx, next) => next(nome === "@minecraft/server" ? import.meta.url : nome, ctx),
});

export const jogo = { ents: [], estruturas: new Map(), props: new Map(), jogadores: [], chao: [], log: [], falhaAoSalvar: false };
let proximoId = 1, tick = 0, fila = [], intervalos = [], ouvintes = {};

const evento = (nome) => ({ subscribe: (f) => (ouvintes[nome] ??= []).push(f) });
const avisa = (nome, e) => (ouvintes[nome] ?? []).forEach((f) => f(e));

class Container {
  constructor(size) { this.size = size; this.itens = Array(size).fill(undefined); }
  getItem(i) { return this.itens[i]?.clone(); }
  setItem(i, it) { this.itens[i] = it?.clone(); }
  addItem(it) {
    const i = this.itens.indexOf(undefined);
    if (i < 0) return it;
    this.itens[i] = it.clone();
  }
}

export class ItemStack {
  constructor(typeId, amount = 1) {
    this.typeId = typeId;
    this.amount = amount;
    this.props = {};
    this.maxAmount = /^moch:|shulker/.test(typeId) ? 1 : 64;
    if (/shulker/.test(typeId)) this.container = new Container(27);
  }
  clone() {
    const i = Object.assign(new ItemStack(this.typeId, this.amount), { nameTag: this.nameTag, props: { ...this.props } });
    if (this.container) i.container.itens = this.container.itens.map((x) => x?.clone());
    return i;
  }
  isStackableWith(o) { return this.maxAmount > 1 && o.typeId === this.typeId; }
  getLore() { return this.lore ?? []; }
  setLore(l) { this.lore = l; }
  getDynamicProperty(k) { return this.props[k]; }
  setDynamicProperty(k, v) { this.props[k] = v; }
  getComponent(k) { return k === "minecraft:inventory" && this.container ? { container: this.container } : undefined; }
}

class Entidade {
  constructor(typeId, location) {
    Object.assign(this, { id: String(proximoId++), typeId, location: { ...location }, dimension: dim, isValid: true, props: {}, container: new Container(59) });
  }
  matches() { return this.typeId.startsWith("moch:bau_"); }
  getDynamicProperty(k) { return this.props[k]; }
  setDynamicProperty(k, v) { this.props[k] = v; }
  getComponent() { return { container: this.container }; }
  teleport(l) { this.location = { ...l }; }
  remove() { this.isValid = false; jogo.ents = jogo.ents.filter((e) => e !== this); }
}

function copia(e, location = e.location) {
  const n = new Entidade(e.typeId, location);
  n.props = { ...e.props };
  n.container.itens = e.container.itens.map((x) => x?.clone());
  return n;
}
function poe(e) {
  jogo.ents.push(e);
  avisa("entitySpawn", { entity: e });
  return e;
}
const distancia = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

const dim = {
  id: "minecraft:overworld", heightRange: { min: -64, max: 320 },
  getEntities: (o) => jogo.ents.filter((e) => (!o.families || e.matches()) && (!o.location || distancia(e.location, o.location) <= o.maxDistance)),
  spawnEntity: (t, l) => poe(new Entidade(t, l)),
  spawnItem: (it) => { jogo.chao.push(it); },
};

export const world = {
  getAllPlayers: () => jogo.jogadores,
  getDimension: (id) => (id === dim.id ? dim : { getEntities: () => [] }),
  getDynamicProperty: (k) => jogo.props.get(k),
  setDynamicProperty: (k, v) => { if (v === undefined) jogo.props.delete(k); else jogo.props.set(k, v); },
  structureManager: {
    get: (k) => jogo.estruturas.get(k),
    delete: (k) => jogo.estruturas.delete(k),
    createFromWorld(k, _dim, from) {
      if (jogo.falhaAoSalvar) throw new Error("falha de teste");
      jogo.estruturas.set(k, jogo.ents.filter((e) => Math.floor(e.location.x) === from.x && Math.floor(e.location.z) === from.z).map((e) => copia(e)));
    },
    place(k, _dim, b) { for (const e of jogo.estruturas.get(k)) poe(copia(e, { x: b.x + 0.5, y: b.y + 1, z: b.z + 0.5 })); },
  },
  afterEvents: { entitySpawn: evento("entitySpawn"), entityLoad: evento("entityLoad"), entityDie: evento("entityDie"), entityContainerOpened: evento("abriu"), entityContainerClosed: evento("fechou"), worldLoad: evento("worldLoad") },
  beforeEvents: { playerLeave: evento("playerLeave") },
};
export const system = {
  get currentTick() { return tick; },
  run: (f) => { fila.push([tick, f]); },
  runTimeout: (f, n) => { fila.push([tick + n, f]); },
  runInterval: (f, n) => { intervalos.push([f, n]); },
  afterEvents: { scriptEventReceive: evento("scriptEvent") },
};
export const EquipmentSlot = { Mainhand: "Mainhand", Offhand: "Offhand" };
export const StructureSaveMode = { World: "World" };
export const EnchantmentTypes = {};
export const Potions = {};

export class Jogador {
  constructor(id = "jogador") {
    Object.assign(this, { id, name: "Teste", isValid: true, dimension: dim, location: { x: 5.5, y: 64, z: 5.5 }, container: new Container(36), secundaria: new Container(1), rotacao: { x: 0, y: 0 }, isSneaking: false, mira: undefined });
  }
  getRotation() { return { ...this.rotacao }; }
  getBlockFromViewDirection() { return this.mira; }
  getEntitiesFromViewDirection() { return []; }
  getHeadLocation() { return { ...this.location, y: this.location.y + 1.6 }; }
  getViewDirection() { return { x: 0, y: 0, z: 0.3 }; }
  getComponent(k) {
    if (k === "minecraft:inventory") return { container: this.container };
    if (k !== "minecraft:equippable") return undefined;
    const de = (c) => ({
      hasItem: () => !!c.itens[0],
      get typeId() { return c.itens[0].typeId; },
      getItem: () => c.getItem(0),
      setItem: (it) => c.setItem(0, it),
      getDynamicProperty: (p) => c.itens[0].props[p],
      setDynamicProperty: (p, v) => { c.itens[0].props[p] = v; },
    });
    return { getEquipmentSlot: (s) => de(s === "Offhand" ? this.secundaria : this.container) };
  }
}

export function passa(n) {
  for (let i = 0; i < n; i++) {
    tick++;
    const agora = fila.filter(([t]) => t <= tick);
    fila = fila.filter(([t]) => t > tick);
    for (const [, f] of agora) f();
    for (const [f, k] of intervalos) if (tick % k === 0) f();
  }
}

/** A caixa sai da área carregada; `carrega` traz de volta. */
export function descarrega(e) {
  e.isValid = false;
  jogo.ents = jogo.ents.filter((x) => x !== e);
}
export function carrega(e) {
  e.isValid = true;
  jogo.ents.push(e);
  avisa("entityLoad", { entity: e });
}

/** /kill, como medido no jogo: os itens caem na hora, e a caixa (já vazia) só some no tick seguinte. */
export function mata(e) {
  jogo.chao.push(...e.container.itens.filter(Boolean));
  e.container.itens.fill(undefined);
  avisa("entityDie", { deadEntity: e });
  system.run(() => descarrega(e));
}

/** O jogador abriu a tela da caixa. */
export function abreTela(player, entity) {
  avisa("abriu", { entity, openSource: { entity: player } });
}
export function fechaTela(entity) {
  avisa("fechou", { entity });
}

/** kill -9, como medido no jogo: o mundo volta ao último salvamento, mas as estruturas ficam como estavam. */
let salvo;
export function salvaMundo() {
  salvo = { props: new Map(jogo.props), ents: jogo.ents.map((e) => copia(e)) };
}
export function cai() {
  jogo.props = new Map(salvo.props);
  jogo.ents = salvo.ents.map((e) => copia(e));
}

let boot = 0;
/** Liga o script do zero, como num boot: a memória some, o mundo (caixas, estruturas, props) fica. */
export async function ligaScript() {
  fila = [];
  intervalos = [];
  ouvintes = {};
  console.warn = (m) => jogo.log.push(m);
  (await import(`../packs/mochila_bp/scripts/backpack.js?boot=${boot++}`)).startBackpacks();
}
export function limpaMundo() {
  Object.assign(jogo, { ents: [], jogadores: [], chao: [], log: [], falhaAoSalvar: false });
  jogo.estruturas.clear();
  jogo.props.clear();
}
