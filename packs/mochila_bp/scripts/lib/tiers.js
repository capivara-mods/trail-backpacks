// Lógica pura da mochila (sem @minecraft/server), testada com node --test.

export const NS = "moch";
export const ID_PROP = "moch:id";
export const FAMILY = "moch_bau";

// Item da mochila → caixa invisível que guarda os itens enquanto ela está na mão.
// `title` vira o nome da caixa = título da tela de baú. É só código de formatação
// (invisível): o ui/chest_screen.json do RP reconhece a mochila por ele, escolhe 2, 3 ou
// 6 linhas e mostra o nome traduzido do idioma de cada jogador (entity.<caixa>.name).
// `vira`: a próxima mochila do botão Melhorar, que custa 1 do metal dela.
// Um baú renomeado na bigorna não chega a esses códigos. §r§0§* é do Wings & Wheels.
export const TIERS = {
  "moch:couro": { entity: "moch:bau_couro", slots: 18, metal: "minecraft:copper_ingot", title: "§r§1§0", vira: "moch:diamante" },
  "moch:diamante": { entity: "moch:bau_diamante", slots: 27, metal: "minecraft:diamond", title: "§r§1§1", vira: "moch:netherite" },
  "moch:netherite": { entity: "moch:bau_netherite", slots: 54, metal: "minecraft:netherite_ingot", title: "§r§1§2" },
};

export const BACKPACK_ITEMS = Object.keys(TIERS);

export function isBackpack(typeId) {
  return typeof typeId === "string" && Object.prototype.hasOwnProperty.call(TIERS, typeId);
}

// Distância da caixa até os olhos e meia altura dela (o pé da entidade fica embaixo).
export const FRONT_DIST = 1.0;
export const BOX_HALF = 0; // igual ao Better on Bedrock: a caixa é uma coluna alta

export function frontPos(head, view, dist = FRONT_DIST, half = BOX_HALF) {
  return {
    x: head.x + view.x * dist,
    y: head.y + view.y * dist - half,
    z: head.z + view.z * dist,
  };
}

// Bloco no topo do mundo, na coluna do jogador: caixa que não salvou pode ter ficado lá.
export function topBlock(loc, maxY) {
  return { x: Math.floor(loc.x), y: maxY - 1, z: Math.floor(loc.z) };
}

/** A posição (de entidade) está dentro dos blocos de from a to, inclusive? */
export function insideBounds(loc, from, to) {
  const ok = (v, a, b) => v >= Math.min(a, b) && v < Math.max(a, b) + 1;
  return ok(loc.x, from.x, to.x) && ok(loc.y, from.y, to.y) && ok(loc.z, from.z, to.z);
}

// O jogo salva na estrutura toda entidade cujo corpo toca a área, não só o centro dela.
// shortcut: folga fixa (até 4 blocos de largura e 4 de altura, cobre os veículos e bichos
// comuns); se surgir entidade maior, aumentar aqui.
const FOLGA_LADO = 2, FOLGA_ALTURA = 4;

/** O corpo de uma entidade com os pés em loc pode tocar os blocos de from a to? */
export function corpoNaArea(loc, from, to, altura = FOLGA_ALTURA) {
  return insideBounds(
    loc,
    { x: from.x - FOLGA_LADO, y: from.y - altura, z: from.z - FOLGA_LADO },
    { x: to.x + FOLGA_LADO, y: to.y, z: to.z + FOLGA_LADO },
  );
}

export function topCenter(block) {
  return { x: block.x + 0.5, y: block.y, z: block.z + 0.5 };
}

const ID_CHARS = "abcdefghijklmnopqrstuvwxyz0123456789";

export function newId(rand = Math.random, len = 16) {
  let s = "";
  for (let i = 0; i < len; i++) s += ID_CHARS[Math.floor(rand() * ID_CHARS.length) % ID_CHARS.length];
  return s;
}

export function isValidId(id) {
  return typeof id === "string" && /^[a-z0-9]{8,32}$/.test(id);
}

export function structureId(id) {
  return `${NS}:b_${id}`;
}
// Cópia do que está dentro da mochila, tirada na hora em que ela é guardada (logo antes
// de a caixa virar estrutura). Se a estrutura sair sem a caixa, a mochila volta com a
// cópia: é exatamente o que estava dentro, porque depois disso a caixa já não existe.
// A mesma cópia vai para o log do servidor, legível, para conferir ou devolver à mão.

/**
 * Um item → { s: espaço, t: tipo, n: quantidade, nome?, lore?, dano?, enc?: [[id, nível]],
 * pocao?: [efeito, entrega], dentro?: [itens do bundle ou da shulker], id?: código da mochila }
 */
export function lerItem(it, slot) {
  const o = { s: slot, t: it.typeId, n: it.amount };
  try {
    const id = isBackpack(it.typeId) && it.getDynamicProperty(ID_PROP);
    if (id) o.id = id; // sem ele, a mochila de dentro voltaria vazia
  } catch { /* sem código */ }
  try {
    if (it.nameTag) o.nome = it.nameTag;
  } catch { /* sem nome */ }
  try {
    const lore = it.getLore?.();
    if (lore?.length) o.lore = lore;
  } catch { /* sem lore */ }
  try {
    const d = it.getComponent?.("minecraft:durability");
    if (d && d.damage > 0) o.dano = d.damage;
  } catch { /* sem durabilidade */ }
  try {
    const e = it.getComponent?.("minecraft:enchantable")?.getEnchantments?.();
    if (e?.length) o.enc = e.map((x) => [x.type.id, x.level]);
  } catch { /* sem encantamento */ }
  try {
    const p = it.getComponent?.("minecraft:potion");
    if (p) o.pocao = [p.potionEffectType.id, p.potionDeliveryType.id];
  } catch { /* não é poção */ }
  try {
    const c = it.getComponent?.("minecraft:inventory")?.container;
    const dentro = c ? copiaDe(c, c.size, () => false) : [];
    if (dentro.length) o.dentro = dentro;
  } catch { /* não é bundle nem shulker */ }
  return o;
}

/** Itens dos espaços 0..size-1 (os botões ficam depois e não entram). */
export function copiaDe(container, size, isButton) {
  const itens = [];
  for (let i = 0; i < size; i++) {
    const it = container.getItem(i);
    if (it && !isButton(it.typeId)) itens.push(lerItem(it, i));
  }
  return itens;
}

/**
 * Linha para o log: "2x minecraft:diamond; 1x item:espada "Nome" [sharpness 5] dano 12".
 * Poção: "1x minecraft:potion (efeito entrega)". Bundle e shulker: "1x minecraft:bundle {itens}".
 * Mochila: "1x moch:couro #código". Descrição: 'lore ["linha"]'. Nome e descrição vão como texto
 * JSON: aspas no nome não podem virar outro item no parseTexto.
 */
export function textoCopia(itens) {
  if (!itens.length) return "vazia";
  return itens.map((o) => {
    let s = `${o.n}x ${o.t}`;
    if (o.id) s += ` #${o.id}`;
    if (o.nome) s += ` ${JSON.stringify(o.nome)}`;
    if (o.pocao) s += ` (${o.pocao.join(" ")})`;
    if (o.enc) s += ` [${o.enc.map(([id, l]) => `${id} ${l}`).join(", ")}]`;
    if (o.dano) s += ` dano ${o.dano}`;
    if (o.lore) s += ` lore ${JSON.stringify(o.lore)}`;
    if (o.dentro) s += ` {${textoCopia(o.dentro)}}`;
    return s;
  }).join("; ");
}

// Uma propriedade do mundo guarda até 32767 bytes; texto maior continua em nome_1, nome_2...
// (8000 letras de até 4 bytes). O primeiro pedaço usa o nome de sempre.
export const PEDACO = 8000;
const nomePedaco = (nome, i) => (i ? `${nome}_${i}` : nome);

/** Grava o texto no mundo; undefined apaga. */
export function gravaTexto(mundo, nome, txt) {
  const partes = txt?.match(new RegExp(`[^]{1,${PEDACO}}`, "gu")) ?? [];
  partes.forEach((p, i) => mundo.setDynamicProperty(nomePedaco(nome, i), p));
  for (let i = partes.length; mundo.getDynamicProperty(nomePedaco(nome, i)) !== undefined; i++) {
    mundo.setDynamicProperty(nomePedaco(nome, i), undefined);
  }
}

export function leTexto(mundo, nome) {
  let txt;
  for (let i = 0, p; (p = mundo.getDynamicProperty(nomePedaco(nome, i))) !== undefined; i++) txt = (txt ?? "") + p;
  return txt;
}

/** Volta de textoCopia: a linha do log vira a lista de itens (para devolver à mão). */
export function parseTexto(txt) {
  if (!txt || txt.trim() === "vazia") return [];
  const S = String.raw`"(?:[^"\\]|\\.)*"`; // texto JSON
  const re = new RegExp(String.raw`\s*(\d+)x ([^\s;{}]+)(?: #([a-z0-9]+))?(?: (${S}))?(?: \((\S+) (\S+)\))?(?: \[(.*?)\])?(?: dano (\d+))?(?: lore (\[${S}(?:,${S})*\]))?(?: (\{)|(?=\s*(?:;|\}|$)))`, "y");
  const erro = () => new Error("não entendi: " + txt.slice(re.lastIndex, re.lastIndex + 80));
  const come = (sinal) => {
    if (txt[re.lastIndex] !== sinal) return false;
    re.lastIndex++;
    return true;
  };
  const lista = () => {
    const itens = [];
    do {
      const inicio = re.lastIndex;
      const m = re.exec(txt);
      if (!m) {
        re.lastIndex = inicio;
        if (itens.length && !txt.slice(inicio).trim()) break; // "; " sobrando no fim da linha
        throw erro();
      }
      const o = { s: itens.length, t: m[2], n: Number(m[1]) };
      if (m[3]) o.id = m[3];
      if (m[4]) o.nome = JSON.parse(m[4]);
      if (m[5]) o.pocao = [m[5], m[6]];
      if (m[7]) o.enc = m[7].split(/,\s*/).map((e) => { const [id, l] = e.trim().split(/\s+/); return [id, Number(l)]; });
      if (m[8]) o.dano = Number(m[8]);
      if (m[9]) o.lore = JSON.parse(m[9]);
      if (m[10]) {
        o.dentro = lista();
        if (!come("}")) throw erro();
      }
      itens.push(o);
    } while (come(";"));
    return itens;
  };
  const itens = lista();
  if (txt.slice(re.lastIndex).trim()) throw erro();
  return itens;
}

// Quantos códigos de caixas repostas o mundo lembra. Caixa escondida pode aparecer dias depois;
// com poucos, uma velha voltava como "perdida" e duplicava os itens.
export const MAX_REPOSTAS = 500;

/**
 * Que caixa é esta? "atual": é a da mochila. "repetida": cópia velha (os itens dela já estão
 * na atual ou na cópia): pode sair. "perdida": outra caixa física que nunca entrou na atual:
 * os itens dela voltam para a mochila. Na dúvida, "perdida": duplicar é melhor que sumir item.
 * c: { t, bv (código e versão da caixa), wt, wv (do mundo), aberta (código da caixa ainda não salva, na cópia), repostas, soAtual (devolver/limpar),
 *      temNome, esperandoEstrutura, temEstrutura: () => boolean }
 */
export function classificaCaixa(c) {
  const velha = c.bv !== undefined && c.wv !== undefined && c.bv < c.wv;
  if (c.soAtual) return c.t !== undefined && c.t === c.wt && !c.repostas.includes(c.t) && !velha ? "atual" : "repetida";
  if (c.t !== undefined) {
    if (c.repostas.includes(c.t)) return "repetida";
    if (c.t === c.wt || c.t === c.aberta) return velha ? "repetida" : "atual";
    return "perdida";
  }
  // Caixa sem código (de antes dos códigos).
  if (c.wt !== undefined) return "perdida";
  if (c.wv !== undefined) return c.bv !== undefined && c.bv >= c.wv ? "atual" : "perdida";
  if (c.esperandoEstrutura) return "atual";
  return !c.temNome && c.temEstrutura() ? "perdida" : "atual";
}
