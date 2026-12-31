// Mochila: enquanto o jogador segura uma mochila, uma caixa invisível com inventário
// fica na frente do rosto dele. O clique direito acerta a caixa e o jogo abre a tela
// de baú normal. Quando ele troca de item, a caixa é salva ali mesmo como estrutura (com
// todos os dados dos itens) e removida.
//
// Custo: um intervalo a cada 2 ticks que olha a mão principal de cada jogador; só quem
// está segurando mochila faz teleporte. Nada de varrer dimensões.
import { world, system, EquipmentSlot, StructureSaveMode, ItemStack, EnchantmentTypes, Potions } from "@minecraft/server";
import {
  TIERS, isBackpack, frontPos, topBlock, topCenter, corpoNaArea, newId, isValidId, structureId,
  ID_PROP, FAMILY, classificaCaixa, MAX_REPOSTAS, copiaDe, textoCopia, gravaTexto, leTexto, parseTexto,
} from "./lib/tiers.js";
import {
  botoesDe, isButton, addToRange, guardarIguais, guardarTudo, pegarTudo, takeRest, organizar,
} from "./lib/actions.js";
import { warn } from "./log.js";

const TICK = 2;
const GIVE_UP_TICKS = 400; // caixa sumiu e não reapareceu: para de procurar
const TOP_RADIUS = 12; // busca da caixa no topo do mundo (ela pode ter descido um pouco)
const MISSING_TICKS = 300; // segurando a mochila e a caixa não apareceu em 15 s: cria uma nova
const COPIA_VIVA_TICKS = 20; // com a mochila aberta, a cópia no mundo acompanha a caixa a cada 1 s
const SAVE_TRIES = 20; // tentativas de pôr a caixa dentro da área salva antes de desistir de salvar

/** playerId → { playerId, player, id, tier, dimId, entity, waited, recriada, daEstrutura, teveCaixa } */
const open = new Map();
let fechouEm = -100; // tick do último fechamento: um botão ainda pode cair logo depois
/** ids com caixa aberta ou abrindo (trava contra abrir a mesma mochila duas vezes) */
const openIds = new Set();
/** caixas de mochila já guardada, esperando o próximo tick para virar estrutura */
let saving = [];
const savingIds = new Set();

function entryById(id) {
  for (const e of open.values()) if (e.id === id) return e;
  return undefined;
}

/** A tela aberta pelas costas continua valendo até fechar ou o jogador virar a cabeça (com a tela aberta ele não vira). */
function telaAberta(player) {
  const antes = open.get(player.id)?.tela;
  if (!antes) return false;
  const agora = player.getRotation();
  return agora.x === antes.x && agora.y === antes.y;
}

/** Mochila na mão principal, ou nas costas (mão secundária) com a principal vazia → { typeId, id, costas, slot }; dá um id na primeira vez. */
function heldBackpack(player) {
  const eq = player.getComponent("minecraft:equippable");
  let slot = eq?.getEquipmentSlot(EquipmentSlot.Mainhand), costas = false;
  // com a tela aberta, um item que caiu na mão vazia (Pegar tudo) não pode fechar a mochila
  if (slot && (!slot.hasItem() || (!isBackpack(slot.typeId) && telaAberta(player)))) {
    slot = eq.getEquipmentSlot(EquipmentSlot.Offhand);
    costas = true;
  }
  if (!slot || !slot.hasItem()) return undefined;
  const typeId = slot.typeId;
  if (!isBackpack(typeId)) return undefined;
  let id = slot.getDynamicProperty(ID_PROP);
  if (!isValidId(id)) {
    id = newId();
    slot.setDynamicProperty(ID_PROP, id);
  }
  return { typeId, id, costas, slot };
}

/** Caixa viva desta mochila perto de `around`; as velhas que encontrar no caminho saem. */
function findBox(dim, id, around, radius = 3, entry = entryById(id)) {
  for (const e of dim.getEntities({ families: [FAMILY], location: around, maxDistance: radius })) {
    if (e.getDynamicProperty(ID_PROP) !== id) continue;
    if (entry?.entity?.isValid && entry.entity.id === e.id) return e;
    const tipo = classifica(e, id, entry);
    if (tipo === "repetida") {
      descarta(e, id, "achada na busca");
      continue;
    }
    if (tipo === "perdida") {
      recolhe(e, id, "achada na busca");
      continue;
    }
    return e;
  }
  return undefined;
}

function boxFront(player) {
  return frontPos(player.getHeadLocation(), player.getViewDirection());
}

const NOME_PROP = "moch:nome"; // nome do dono na caixa, para o log de quem estava com ela
const COPIA_PROP = (id) => "moch:c_" + id; // cópia dos itens no mundo (gravaCopia)
// Versão: cada salvamento soma 1 no mundo e marca a caixa salva com o número. Caixa que
// aparece com número menor é sobra velha (ficou largada no mundo) e não pode
// ser salva por cima da mochila de verdade.
const VER_PROP = "moch:v";
const VER_MUNDO = (id) => "moch:v_" + id;
const DEVOLVER_PROP = (id) => "moch:d_" + id; // itens a devolver quando a mochila abrir

// Identidade: cada caixa física ganha um código quando nasce (spawn); a cópia que volta da
// estrutura herda o código. O mundo guarda o código da última caixa salva e os códigos de
// caixas que já foram repostas pela cópia dos itens.
const TOKEN_PROP = "moch:t";
const TOKEN_MUNDO = (id) => "moch:t_" + id;
const REPOSTAS = (id) => "moch:r_" + id;
// Depois de um devolver/limpar: só a caixa com o código do mundo vale; qualquer outra sai
// (o log "caixa repetida" guarda o que tinha), para os itens devolvidos não voltarem em dobro.
const SO_ATUAL = (id) => "moch:x_" + id;

// Altura de verdade de cada dimensão (o heightRange já veio 320 no Nether e o salvamento
// estourou o limite do mundo).
const ALTURA = { "minecraft:overworld": 320, "minecraft:nether": 128, "minecraft:the_end": 256 };
function alturaMax(dim) {
  const hr = dim.heightRange.max;
  return ALTURA[dim.id] !== undefined ? Math.min(hr, ALTURA[dim.id]) : hr;
}

// Área salva: o bloco da caixa e o de cima e o de baixo (ela tem gravidade e pode descer um
// pouco). A caixa é salva onde está, na frente do jogador: no topo do mundo o Nether tem
// teto de bedrock, a caixa era empurrada para fora e a estrutura saía vazia.
function areaDa(loc, dim) {
  const x = Math.floor(loc.x), y = Math.floor(loc.y), z = Math.floor(loc.z);
  const min = dim.heightRange.min, max = alturaMax(dim) - 1;
  return { from: { x, y: Math.max(min, y - 1), z }, to: { x, y: Math.min(max, y + 1), z } };
}

/** Outras entidades dentro da área (bicho, item no chão): iriam junto para a estrutura. */
function outrasNaArea(box, area) {
  const c = { x: area.from.x + 0.5, y: (area.from.y + area.to.y + 1) / 2, z: area.from.z + 0.5 };
  // Jogador não vai para a estrutura. A caixa de outra mochila tem 128 de altura
  // (collision_box): entra mesmo estando bem abaixo.
  const perto = box.dimension.getEntities({ location: c, maxDistance: 9, excludeTypes: ["minecraft:player"] });
  const caixas = box.dimension.getEntities({ families: [FAMILY], location: c, maxDistance: 135 });
  return perto.filter((e) => e.id !== box.id && corpoNaArea(e.location, area.from, area.to))
    .concat(caixas.filter((e) => e.id !== box.id && corpoNaArea(e.location, area.from, area.to, 128)));
}

// Duas vagas de estrutura por mochila: salva na vaga livre, e a versão anterior continua na outra.
// O jogo põe a estrutura no disco em segundos, e as propriedades do mundo só no salvamento
// seguinte: se o servidor morre no meio, o mundo volta e as estruturas não.
const VAGA = (id) => "moch:s_" + id;
function sidVaga(id, n) {
  return n === 1 ? structureId(id).replace(":b_", ":b2_") : structureId(id);
}
function sidAtual(id) {
  return sidVaga(id, prop(VAGA(id)) === 1 ? 1 : 0);
}

function prop(nome) {
  try {
    return world.getDynamicProperty(nome);
  } catch {
    return undefined;
  }
}

function repostas(id) {
  try {
    return JSON.parse(prop(REPOSTAS(id)) ?? "[]");
  } catch {
    return [];
  }
}

/** Junta o que o mundo e a caixa sabem e pergunta a classificaCaixa (lib/tiers.js). */
function classifica(box, id, entry) {
  return classificaCaixa({
    t: box.getDynamicProperty(TOKEN_PROP),
    bv: box.getDynamicProperty(VER_PROP),
    wt: prop(TOKEN_MUNDO(id)),
    wv: prop(VER_MUNDO(id)),
    aberta: leCopia(id)?.aberta,
    repostas: repostas(id),
    soAtual: !!prop(SO_ATUAL(id)),
    temNome: box.getDynamicProperty(NOME_PROP) !== undefined,
    esperandoEstrutura: !!(entry?.daEstrutura && !entry.teveCaixa),
    temEstrutura: () => !!world.structureManager.get(sidAtual(id)),
  });
}

/** Esses códigos de caixa passam a ser "repetida": se a caixa aparecer depois, sai sem duplicar. */
function marcaRepostas(id, tokens) {
  const novos = tokens.filter((t) => t !== undefined);
  if (novos.length) world.setDynamicProperty(REPOSTAS(id), JSON.stringify(repostas(id).concat(novos).slice(-MAX_REPOSTAS)));
}

/**
 * A caixa ficou inválida antes de ser salva (chunk descarregado, caixa escondida): a estrutura
 * ainda tem o conteúdo de antes. Ela e a caixa que sumiu viram repetidas, e a próxima abertura
 * recria a caixa com a cópia ao vivo (o que estava dentro até 1 s antes).
 */
function naoSalvou(id, tokenCaixa, motivo) {
  marcaRepostas(id, [tokenCaixa, prop(TOKEN_MUNDO(id))]);
  warn("não salvou " + id, `${motivo}; a próxima abertura usa a cópia`);
}

function itensDa(box) {
  const tier = TIERS[box.typeId.replace("moch:bau_", "moch:")];
  const c = boxContainer(box);
  return c ? copiaDe(c, tier?.slots ?? 54, isButton) : [];
}

/** Cópia repetida: sai, e o log mostra o que tinha (é igual ao que está na caixa atual). */
function descarta(box, id, motivo) {
  warn("caixa repetida " + id, `${motivo}; v ${box.getDynamicProperty(VER_PROP) ?? "-"} (mundo ${prop(VER_MUNDO(id)) ?? "-"}); removida com: ${textoCopia(itensDa(box))}`);
  box.remove();
}

/** Junta estes itens aos que esperam a mochila abrir. */
function marcaDevolver(id, itens) {
  let pend = [];
  try {
    pend = JSON.parse(leTexto(world, DEVOLVER_PROP(id)) ?? "[]");
  } catch { /* lista estragada: começa de novo */ }
  gravaTexto(world, DEVOLVER_PROP(id), JSON.stringify(pend.concat(itens)));
}

/** Caixa perdida que reapareceu: os itens dela voltam para a mochila e ela sai. */
function recolhe(box, id, motivo) {
  const itens = itensDa(box);
  warn("caixa perdida " + id, `${motivo}; volta para a mochila: ${textoCopia(itens)}`);
  if (itens.length) marcaDevolver(id, itens);
  box.remove();
  const aberta = entryById(id);
  if (aberta?.entity?.isValid) devolve(aberta, aberta.entity);
}

/** Caixa nova: código próprio e a versão de agora (para não passar por velha). */
function nasce(box, id) {
  box.setDynamicProperty(ID_PROP, id);
  box.setDynamicProperty(TOKEN_PROP, newId());
  const wv = prop(VER_MUNDO(id));
  if (wv !== undefined) box.setDynamicProperty(VER_PROP, wv);
}

function attach(entry, box) {
  // Estrutura mais nova que o mundo: o servidor morreu depois de salvar a mochila e o inventário
  // do jogador voltou atrás. A cópia voltou junto com ele: abre por ela, sem duplicar nem sumir.
  if (entry.daEstrutura && !entry.teveCaixa && box.getDynamicProperty(VER_PROP) > (prop(VER_MUNDO(entry.id)) ?? 0) && leCopia(entry.id)) {
    box.remove();
    recreate(entry, "o mundo voltou atrás numa queda");
    return;
  }
  entry.entity = box;
  entry.waited = 0;
  entry.teveCaixa = true;
  entry.token = box.getDynamicProperty(TOKEN_PROP);
  entry.copiaViva = undefined; // caixa nova: a cópia precisa levar o código dela, mesmo com itens iguais
  box.setDynamicProperty(NOME_PROP, entry.player.name);
  devolve(entry, box);
  if (box.nameTag !== entry.tier.title) box.nameTag = entry.tier.title;
  ensureButtons(box, entry.tier);
  box.teleport(boxFront(entry.player));
}

// ---------------------------------------------------------------------------
// Botões: os espaços depois da área de guardar seguram um item-botão cada. A tela
// (ui/chest_screen.json) desenha esses espaços como botões. Clicar tira o item do
// lugar: o intervalo percebe, devolve o botão, limpa o cursor e faz a ação.
// ---------------------------------------------------------------------------

function boxContainer(box) {
  return box.getComponent("minecraft:inventory")?.container;
}

function ensureButtons(box, tier) {
  const c = boxContainer(box), base = tier.slots;
  if (!c) return;
  botoesDe(tier).forEach((b, i) => {
    const it = c.getItem(base + i);
    if (it?.typeId === b.item) return;
    c.setItem(base + i, new ItemStack(b.item, 1));
    if (it && !isButton(it.typeId)) {
      // algo foi parar no espaço do botão: volta para a área de guardar ou cai no chão
      const moved = addToRange(c, it, 0, base - 1);
      if (moved < it.amount) {
        const left = it.clone();
        left.amount = it.amount - moved;
        box.dimension.spawnItem(left, box.location);
      }
    }
  });
}

/** Tira itens-botão do cursor e do inventário do jogador. */
function purgeButtons(player) {
  try {
    const cursor = player.getComponent("minecraft:cursor_inventory");
    if (cursor?.item && isButton(cursor.item.typeId)) cursor.clear();
  } catch (e) {
    warn("purge cursor", e);
  }
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return;
  for (let s = 0; s < inv.size; s++) {
    const it = inv.getItem(s);
    if (it && isButton(it.typeId)) inv.setItem(s);
  }
}

export function feedback(player, key, values) {
  try {
    player.playSound("random.click", { volume: 0.6 });
    player.onScreenDisplay.setActionBar({ translate: key, with: values.map(String) });
  } catch (e) {
    warn("feedback", e);
  }
}

/**
 * Troca a mochila pela próxima, com o mesmo código e os itens nos mesmos espaços, por 1 do metal.
 * O metal sai num tick e a mochila troca no seguinte: no mesmo tick os dois vão num pacote só, que o jogo
 * da pessoa descarta (a mão já foi atualizada à parte), e o metal fica travado no inventário dela.
 */
function melhora(entry, inv) {
  const p = entry.player, tier = TIERS[entry.tier.vira], nome = entry.tier.vira.split(":")[1];
  if (entry.melhorando) return;
  let m = 0;
  while (m < inv.size && inv.getItem(m)?.typeId !== tier.metal) m++;
  if (m === inv.size) return feedback(p, "moch.msg.falta_" + nome, []);
  const metal = inv.getItem(m);
  if (metal.amount > 1) {
    metal.amount--;
    inv.setItem(m, metal);
  } else inv.setItem(m);
  entry.melhorando = true;
  system.run(() => {
    entry.melhorando = false;
    try {
      trocaMochila(entry);
      feedback(p, "moch.msg.melhorou_" + nome, []);
    } catch (e) {
      warn("melhora " + entry.id, e);
      const um = new ItemStack(tier.metal, 1);
      if (p.isValid && inv.addItem(um)) p.dimension.spawnItem(um, p.location);
    }
  });
}

/** A caixa velha só sai depois de a nova ter tudo: erro no meio não custa item. */
function trocaMochila(entry) {
  const p = entry.player, velha = entry.entity, vira = entry.tier.vira, tier = TIERS[vira];
  const { typeId, id, slot } = heldBackpack(p) ?? {};
  if (open.get(p.id) !== entry || id !== entry.id || TIERS[typeId] !== entry.tier || !velha?.isValid) throw new Error("a mochila saiu da mão");
  const nova = velha.dimension.spawnEntity(tier.entity, velha.location);
  try {
    nasce(nova, id);
    const de = boxContainer(velha), para = boxContainer(nova);
    for (let i = 0; i < entry.tier.slots; i++) para.setItem(i, de.getItem(i));
    const antes = slot.getItem(), item = new ItemStack(vira, 1);
    item.setDynamicProperty(ID_PROP, id);
    item.nameTag = antes.nameTag;
    item.setLore(antes.getLore());
    item.lockMode = antes.lockMode;
    item.keepOnDeath = antes.keepOnDeath;
    slot.setItem(item);
  } catch (e) {
    nova.remove();
    throw e;
  }
  marcaRepostas(id, [entry.token]);
  entry.tier = tier;
  entry.tela = undefined; // a tela fecha com a caixa velha
  attach(entry, nova);
  velha.remove();
  copiaViva(entry, true);
  warn("melhorou " + id, `${p.name}: ${typeId} virou ${vira}; ${textoCopia(itensDa(nova))}`);
}

function runAction(id, entry, bag) {
  const p = entry.player;
  const size = entry.tier.slots;
  const inv = p.getComponent("minecraft:inventory")?.container;
  if (!inv) return;
  switch (id) {
    case "iguais":
    case "tudo": {
      const n = id === "iguais" ? guardarIguais(bag, size, inv) : guardarTudo(bag, size, inv);
      feedback(p, n ? "moch.msg.guardados" : "moch.msg.nada", [n]);
      break;
    }
    case "organizar":
      organizar(bag, size);
      feedback(p, "moch.msg.organizada", []);
      break;
    case "melhorar":
      melhora(entry, inv);
      break;
    case "pegar":
    case "soltar": {
      const n = pegarTudo(bag, size, inv);
      let dropped = 0;
      if (id === "soltar") {
        for (const it of takeRest(bag, size)) {
          dropped += it.amount;
          p.dimension.spawnItem(it, p.location);
        }
      }
      if (dropped) feedback(p, "moch.msg.soltos", [n, dropped]);
      else feedback(p, n ? "moch.msg.pegos" : "moch.msg.nada", [n]);
      break;
    }
  }
}

function checkButtons(entry) {
  const box = entry.entity;
  const c = boxContainer(box);
  if (!c) return;
  const base = entry.tier.slots;
  const pressed = botoesDe(entry.tier).find((b, i) => c.getItem(base + i)?.typeId !== b.item)?.id;
  if (!pressed) return;
  ensureButtons(box, entry.tier);
  purgeButtons(entry.player);
  runAction(pressed, entry, c);
}

/**
 * A caixa da mochila não apareceu: a estrutura salva veio sem ela (ou não existe e a
 * criação falhou). Sem caixa a mochila nunca abre, então ganha uma nova com os itens da
 * cópia; se a antiga aparecer depois, é repetida e sai.
 */
function recreate(entry, estado) {
  try {
    estado ??= world.structureManager.get(sidAtual(entry.id)) ? "estrutura existe, mas veio sem a caixa" : "sem estrutura salva";
  } catch (e) {
    estado = "erro lendo a estrutura: " + (e?.message ?? e);
  }
  // A cópia acompanha a caixa aberta (copiaViva) e é gravada ao salvar: ela é o que a caixa
  // sumida tinha. A sumida (a da estrutura, ou a que estava aberta) vira repetida: se o jogo
  // a mostrar depois, sai sem duplicar.
  const temCopia = !!prop(COPIA_PROP(entry.id));
  const sumida = entry.teveCaixa ? entry.token : prop(TOKEN_MUNDO(entry.id));
  const box = entry.player.dimension.spawnEntity(entry.tier.entity, boxFront(entry.player));
  nasce(box, entry.id);
  const n = restaura(box, entry.id, entry.tier.slots);
  marcaRepostas(entry.id, [sumida]);
  warn("caixa sumida " + entry.id, `${estado}; dono ${entry.player.name}; ` + (n ? `caixa nova com ${n} itens da cópia` : "caixa nova vazia" + (temCopia ? "" : " (sem cópia)")));
  attach(entry, box);
}

/**
 * A cópia dos itens no mundo. `aberta`: código da caixa que ainda não foi salva; enquanto ele
 * estiver aqui, a cópia é mais nova que a estrutura (servidor caiu, ou o jogo recusou salvar).
 */
function gravaCopia(id, dono, itens, aberta) {
  gravaTexto(world, COPIA_PROP(id), JSON.stringify({ dono, quando: Date.now(), itens, aberta }));
}

function leCopia(id) {
  try {
    return JSON.parse(leTexto(world, COPIA_PROP(id)) ?? "null");
  } catch (e) {
    warn("copia " + id, e);
    return null;
  }
}

/** Mochila aberta: a cópia no mundo segue o que está na caixa (sem log; o log é ao salvar). */
function copiaViva(entry, agora = false) {
  entry.desdeCopia = (entry.desdeCopia ?? COPIA_VIVA_TICKS) + TICK;
  if (!agora && entry.desdeCopia < COPIA_VIVA_TICKS) return;
  entry.desdeCopia = 0;
  const c = boxContainer(entry.entity);
  if (!c) return;
  const itens = copiaDe(c, entry.tier.slots, isButton);
  const chave = JSON.stringify(itens);
  if (chave === entry.copiaViva) return;
  gravaCopia(entry.id, entry.entity.getDynamicProperty(NOME_PROP), itens, entry.token);
  entry.copiaViva = chave;
}

/** Grava a cópia dos itens no mundo e no log. */
function guardaCopia(box, id, size) {
  const c = boxContainer(box);
  if (!c) return;
  let dono = "?";
  try {
    dono = box.getDynamicProperty(NOME_PROP) ?? "?";
  } catch { /* sem dono */ }
  const itens = copiaDe(c, size, isButton);
  warn("copia " + id, `${dono}: ${textoCopia(itens)}`);
  try {
    gravaCopia(id, dono, itens);
  } catch (e) {
    warn("copia " + id, "não gravou no mundo: " + (e?.message ?? e));
  }
}

/** Põe na caixa os itens da cópia; devolve quantos itens voltaram. */
function restaura(box, id, size) {
  const dados = leCopia(id);
  const c = boxContainer(box);
  if (!dados?.itens || !c) return 0;
  let n = 0;
  for (const o of dados.itens) {
    if (o.s >= size) continue;
    const it = criaItem(o, id);
    if (!it) continue;
    c.setItem(o.s, it);
    n += o.n;
  }
  return n;
}

/** Item da cópia → ItemStack (com nome, lore, desgaste, encantamentos, tipo da poção e conteúdo do bundle ou da shulker). */
function criaItem(o, id) {
  try {
    let it = new ItemStack(o.t, o.n);
    if (o.pocao) {
      try {
        it = Potions.resolve(...o.pocao);
        it.amount = o.n;
      } catch (x) {
        warn("item " + id, `poção ${o.pocao.join(" ")} em ${o.t}: ${x?.message ?? x}`);
      }
    }
    if (o.id) it.setDynamicProperty(ID_PROP, o.id);
    if (o.nome) it.nameTag = o.nome;
    if (o.lore) it.setLore(o.lore);
    if (o.dano) {
      const d = it.getComponent("minecraft:durability");
      if (d) d.damage = Math.min(o.dano, d.maxDurability);
    }
    if (o.enc) {
      const e = it.getComponent("minecraft:enchantable");
      for (const [eid, level] of o.enc) {
        try {
          e?.addEnchantment({ type: EnchantmentTypes.get(eid), level });
        } catch (x) {
          warn("item " + id, `encantamento ${eid} ${level} em ${o.t}: ${x?.message ?? x}`);
        }
      }
    }
    if (o.dentro) {
      const c = it.getComponent("minecraft:inventory")?.container;
      if (!c) warn("item " + id, `${o.t} não abriu; faltou pôr dentro: ${textoCopia(o.dentro)}`);
      for (const f of c ? o.dentro : []) {
        try {
          c.setItem(f.s, criaItem(f, id));
        } catch (x) {
          warn("item " + id, `não voltou para dentro de ${o.t}: ${textoCopia([f])}: ${x?.message ?? x}`);
        }
      }
    }
    return it;
  } catch (e) {
    warn("item " + id, `${o.n}x ${o.t}: ${e?.message ?? e}`);
    return undefined;
  }
}

/** Itens marcados para devolver (/scriptevent moch:devolver) entram na caixa quando ela abre. */
function devolve(entry, box) {
  let txt;
  try {
    txt = leTexto(world, DEVOLVER_PROP(entry.id));
  } catch { /* nada */ }
  if (!txt) return;
  gravaTexto(world, DEVOLVER_PROP(entry.id), undefined);
  const c = boxContainer(box);
  let dentro = 0, chao = 0;
  for (const o of JSON.parse(txt)) {
    const it = criaItem(o, entry.id);
    if (!it) continue;
    const foi = c ? addToRange(c, it, 0, entry.tier.slots - 1) : 0;
    dentro += foi;
    if (foi < it.amount) {
      const resto = it.clone();
      resto.amount = it.amount - foi;
      entry.player.dimension.spawnItem(resto, entry.player.location);
      chao += resto.amount;
    }
  }
  warn("devolvidos " + entry.id, `${entry.player.name}: ${dentro} na mochila` + (chao ? `, ${chao} no chão (não couberam)` : ""));
}

function openBox(player, held) {
  if (openIds.has(held.id) || savingIds.has(held.id)) return;
  const tier = TIERS[held.typeId];
  const dim = player.dimension;
  const top = topBlock(player.location, alturaMax(dim));
  const entry = {
    playerId: player.id, player, id: held.id, tier, dimId: dim.id, entity: undefined, waited: 0,
  };
  openIds.add(held.id);
  open.set(player.id, entry);

  // Caixa ainda viva (salvamento anterior falhou): usa ela.
  const head = player.getHeadLocation();
  let box = findBox(dim, held.id, head) ?? findBox(dim, held.id, topCenter(top), TOP_RADIUS);
  if (!box) {
    const copia = leCopia(held.id), aberta = copia?.aberta;
    if (aberta) {
      // A última caixa nunca foi salva: a estrutura é velha. Abre pela cópia, e a caixa que
      // ficou para trás vira repetida.
      entry.teveCaixa = true;
      entry.token = aberta;
      recreate(entry, "a última caixa não foi salva");
      return;
    }
    const sid = sidAtual(held.id);
    if (world.structureManager.get(sid)) {
      // A caixa salva volta na altura da cabeça do jogador (ela foi salva no alto da
      // coluna): assim não cai lá de cima e é achada logo. Se só aparecer no próximo
      // tick, o evento de spawn/load ou a busca do intervalo encontra.
      // salva no meio de 3 blocos de altura: volta na altura da cabeça (as salvas antes
      // desta mudança ficavam no alto de 9 blocos e descem alguns até o jogador)
      const base = { x: Math.floor(head.x), y: Math.max(dim.heightRange.min, Math.floor(head.y) - 1), z: Math.floor(head.z) };
      world.structureManager.place(sid, dim, base, { includeEntities: true, includeBlocks: false });
      entry.daEstrutura = true;
      box = findBox(dim, held.id, head, 4);
    } else if (copia?.itens?.length) {
      recreate(entry); // a estrutura sumiu, mas a mochila tinha itens
      return;
    } else {
      box = dim.spawnEntity(tier.entity, boxFront(player));
      nasce(box, held.id);
    }
  }
  if (box) attach(entry, box);
}

/** Tira de dentro da caixa qualquer mochila (não pode mochila dentro de mochila). */
function ejectBackpacks(box, player) {
  const container = box.getComponent("minecraft:inventory")?.container;
  if (!container) return;
  for (let i = 0; i < container.size; i++) {
    const item = container.getItem(i);
    if (!item || !isBackpack(item.typeId)) continue;
    container.setItem(i);
    let left = item;
    try {
      if (player?.isValid) left = player.getComponent("minecraft:inventory").container.addItem(item);
    } catch (e) {
      warn("ejectBackpacks", e);
    }
    if (left) box.dimension.spawnItem(left, player?.isValid ? player.location : box.location);
  }
}

/** Fase 1: põe a caixa na fila de salvar. */
function queueSave(box, player) {
  const id = box.getDynamicProperty(ID_PROP);
  if (!isValidId(id)) {
    box.remove(); // caixa sem mochila dona: não há para onde devolver
    return;
  }
  if (savingIds.has(id)) return;
  ejectBackpacks(box, player);
  saving.push({ box, id, token: box.getDynamicProperty(TOKEN_PROP) });
  savingIds.add(id);
}

/** Fase 2: grava a caixa como estrutura e remove a entidade. */
function persist(s) {
  const { box, id } = s;
  if (!box.isValid) {
    savingIds.delete(id);
    naoSalvou(id, s.token, "a caixa sumiu na fila de salvar");
    return;
  }
  const sm = world.structureManager;
  const vagaAtual = prop(VAGA(id)) === 1 ? 1 : 0;
  const novo = sidVaga(id, 1 - vagaAtual);
  const { from, to } = areaDa(box.location, box.dimension);
  try {
    // Com bicho ou item no chão dentro da área, afasta a caixa e tenta no próximo tick
    // (senão eles iriam junto e voltariam repetidos).
    if (outrasNaArea(box, { from, to }).length) {
      s.tries = (s.tries || 0) + 1;
      if (s.tries < SAVE_TRIES) {
        const l = box.location;
        // para o lado também: só subindo não sai de cima da caixa de outra mochila
        box.teleport({ x: l.x + 3, y: Math.min(alturaMax(box.dimension) - 2, l.y + 3), z: l.z });
        saving.push(s);
        return;
      }
    }
    savingIds.delete(id);
    const v = (prop(VER_MUNDO(id)) ?? 0) + 1;
    box.setDynamicProperty(VER_PROP, v);
    let token = box.getDynamicProperty(TOKEN_PROP);
    if (token === undefined) {
      token = newId();
      box.setDynamicProperty(TOKEN_PROP, token);
    }
    if (sm.get(novo)) sm.delete(novo);
    sm.createFromWorld(novo, box.dimension, from, to, {
      includeEntities: true, includeBlocks: false, saveMode: StructureSaveMode.World,
    });
    // deu certo: a vaga nova vira a atual, e só agora a cópia e a versão mudam
    world.setDynamicProperty(VAGA(id), 1 - vagaAtual);
    world.setDynamicProperty(VER_MUNDO(id), v);
    world.setDynamicProperty(TOKEN_MUNDO(id), token);
    guardaCopia(box, id, TIERS[box.typeId.replace("moch:bau_", "moch:")]?.slots ?? 54);
    // A antiga fica até o próximo salvamento: numa queda o mundo pode voltar a apontar para ela.
    box.remove();
  } catch (e) {
    // Não salvou: a versão anterior continua valendo e a caixa fica viva onde está;
    // quem abrir a mochila perto dela pega de volta; longe dela, abre pela cópia.
    savingIds.delete(id); // senão a mochila fica marcada como "salvando" e nunca mais abre
    try {
      if (sm.get(novo)) sm.delete(novo);
    } catch { /* nada a limpar */ }
    warn("persist " + id, e);
  }
}

function close(entry) {
  open.delete(entry.playerId);
  fechouEm = system.currentTick;
  openIds.delete(entry.id);
  const box = entry.entity;
  if (box?.isValid) {
    try {
      queueSave(box, entry.player);
    } catch (e) {
      warn("close", e);
    }
    try {
      // a caixa ainda pode sumir na fila de salvar: a cópia leva o último segundo
      if (box.isValid) copiaViva(entry, true);
    } catch (e) {
      warn("copia ao guardar", e);
    }
  } else if (entry.teveCaixa) {
    naoSalvou(entry.id, entry.token, "fechou com a caixa sumida");
  }
}

const ALCANCE = 6; // blocos: até onde a mão vazia mexe nas coisas

/** Mochila nas costas: o clique só é dela agachado ou mirando no nada; porta, baú e bicho continuam do jogo. */
function cliqueLivre(player) {
  return player.isSneaking || !(player.getBlockFromViewDirection({ maxDistance: ALCANCE, includePassableBlocks: true })
    || player.getEntitiesFromViewDirection({ maxDistance: ALCANCE, excludeFamilies: [FAMILY] }).length);
}

function follow(entry, costas) {
  const p = entry.player;
  if (!costas || telaAberta(p) || cliqueLivre(p)) return entry.entity.teleport(boxFront(p));
  const v = p.getViewDirection(); // fora do caminho: atrás do jogador
  entry.entity.teleport(frontPos(p.getHeadLocation(), { x: -v.x, y: 0, z: -v.z }));
}

function step() {
  const batch = saving;
  saving = [];
  for (const s of batch) persist(s);

  const seen = new Set();
  for (const player of world.getAllPlayers()) {
    seen.add(player.id);
    const entry = open.get(player.id);
    let held;
    try {
      held = heldBackpack(player);
    } catch (e) {
      warn("held", e);
    }

    if (entry && (!held || held.id !== entry.id || player.dimension.id !== entry.dimId)) {
      close(entry); // se continuar segurando outra mochila, abre no próximo tick
      continue;
    }
    if (!held) continue;
    if (!entry) {
      try {
        openBox(player, held);
      } catch (e) {
        warn("openBox", e);
      }
      continue;
    }

    try {
      if (entry.entity?.isValid) {
        follow(entry, held.costas);
        checkButtons(entry);
        copiaViva(entry);
      } else if (entry.waited <= GIVE_UP_TICKS) {
        entry.entity = undefined;
        entry.waited += TICK;
        const top = topCenter(topBlock(player.location, alturaMax(player.dimension)));
        const box = findBox(player.dimension, entry.id, player.getHeadLocation(), 4)
          ?? findBox(player.dimension, entry.id, player.location, 8)
          ?? findBox(player.dimension, entry.id, top, TOP_RADIUS);
        if (box) attach(entry, box);
        else if (entry.waited >= MISSING_TICKS && !entry.recriada) {
          entry.recriada = true;
          recreate(entry);
        }
      }
    } catch (e) {
      warn("follow", e);
    }
  }
  for (const [pid, entry] of open) if (!seen.has(pid)) close(entry);
}

/** Caixa apareceu (spawn, load de chunk, estrutura colocada). */
function onBoxAppear(box) {
  try {
    if (!box?.isValid || !box.matches({ families: [FAMILY] })) return;
    const id = box.getDynamicProperty(ID_PROP);
    if (id === undefined) return; // recém-criada por spawnEntity: o id vem logo em seguida
    if (savingIds.has(id)) return;
    const entry = entryById(id);
    if (entry?.entity?.isValid && entry.entity.id === box.id) return;
    const onde = entry ? "apareceu com a mochila aberta" : "apareceu sozinha";
    const tipo = classifica(box, id, entry);
    if (tipo === "repetida") {
      descarta(box, id, onde);
      return;
    }
    if (tipo === "perdida") {
      recolhe(box, id, onde);
      return;
    }
    if (entry) {
      if (!entry.entity?.isValid) attach(entry, box);
      else if (entry.entity.id !== box.id) {
        // Outra caixa "atual" com a mochila aberta: se for a mesma caixa física (mesmo
        // código), é cópia igual e sai; se não, os itens dela entram na aberta.
        const mesma = box.getDynamicProperty(TOKEN_PROP) !== undefined
          && box.getDynamicProperty(TOKEN_PROP) === entry.entity.getDynamicProperty(TOKEN_PROP);
        if (mesma) descarta(box, id, "cópia igual à aberta");
        else recolhe(box, id, "outra caixa com a mochila aberta");
      }
      return;
    }
    // Ninguém está com essa mochila aberta: caixa órfã (servidor caiu com ela aberta,
    // ou a estrutura chegou depois de o jogador trocar de item). Salva de volta.
    queueSave(box, undefined);
  } catch (e) {
    warn("onBoxAppear", e);
  }
}

export function startBackpacks() {
  system.runInterval(() => {
    try {
      step();
    } catch (e) {
      warn("step", e);
    }
  }, TICK);

  world.afterEvents.entitySpawn.subscribe(({ entity }) => {
    if (entity?.typeId?.startsWith("moch:")) system.run(() => onBoxAppear(entity));
    // só há botão solto com mochila aberta (ou recém-fechada); sem isso, todo item dropado no mundo passava aqui
    else if (entity?.typeId === "minecraft:item" && (open.size > 0 || system.currentTick - fechouEm < 40)) {
      // botão arrastado para fora da janela vira item no chão: some
      try {
        if (entity.isValid && isButton(entity.getComponent("minecraft:item")?.itemStack?.typeId)) entity.remove();
      } catch (e) {
        warn("item botão", e);
      }
    }
  });
  // /scriptevent moch:devolver <id da mochila> <linha "copia" do log>: os itens voltam
  // para dentro da mochila na próxima vez que ela abrir (ou na hora, se estiver aberta).
  system.afterEvents.scriptEventReceive.subscribe(({ id, message }) => {
    if (id !== "moch:devolver") return;
    try {
      const m = message.trim().match(/^([a-z0-9]{8,32})\s+(.+)$/);
      if (!m) throw new Error("uso: moch:devolver <id> <itens>");
      const itens = parseTexto(m[2]);
      marcaDevolver(m[1], itens);
      // a caixa perdida que aparecer depois é repetida (não a última salva, que é a que vale)
      world.setDynamicProperty(SO_ATUAL(m[1]), true);
      warn("devolver " + m[1], `${itens.reduce((a, o) => a + o.n, 0)} itens marcados: ${textoCopia(itens)}`);
      const aberta = entryById(m[1]);
      if (aberta?.entity?.isValid) devolve(aberta, aberta.entity);
    } catch (e) {
      warn("devolver", e);
    }
  });
  world.afterEvents.entityLoad.subscribe(({ entity }) => {
    if (entity?.typeId?.startsWith("moch:")) system.run(() => onBoxAppear(entity));
  });
  // /kill na caixa derruba os itens no chão: a cópia fica vazia, senão eles voltariam em dobro.
  world.afterEvents.entityDie.subscribe(({ deadEntity: box }) => {
    try {
      const id = box.getDynamicProperty(ID_PROP), token = box.getDynamicProperty(TOKEN_PROP), dono = box.getDynamicProperty(NOME_PROP);
      box.remove(); // senão a caixa morrendo ainda pode ser salva
      if (!token || leCopia(id)?.aberta !== token) return; // sobra velha: a cópia não é desta caixa
      gravaCopia(id, dono, [], token);
      warn("caixa morta " + id, "os itens caíram no chão; a mochila fica vazia");
    } catch (e) {
      warn("caixa morta", e);
    }
  }, { entityTypes: Object.values(TIERS).map((t) => t.entity) });
  // Vizinho com mochila na mão acerta a caixa do dono: ela é guardada na hora, a tela dele fecha,
  // e a do dono abre de novo no próximo tick. (O playerInteractWithEntity não dispara para a caixa.)
  world.afterEvents.entityContainerOpened.subscribe(({ entity, openSource }) => {
    for (const entry of open.values()) {
      if (entry.entity?.id !== entity.id) continue;
      if (openSource.entity?.id !== entry.playerId) return close(entry);
      entry.tela = entry.player.getRotation();
    }
  });
  world.afterEvents.entityContainerClosed.subscribe(({ entity }) => {
    for (const entry of open.values()) if (entry.entity?.id === entity.id) entry.tela = undefined;
  });
  world.beforeEvents.playerLeave.subscribe(({ player }) => {
    const entry = open.get(player.id);
    if (entry) system.run(() => close(entry));
  });
  const scan = (tag) => {
    for (const dimId of ["minecraft:overworld", "minecraft:nether", "minecraft:the_end"]) {
      try {
        for (const box of world.getDimension(dimId).getEntities({ families: [FAMILY] })) onBoxAppear(box);
      } catch (e) {
        warn(tag + " " + dimId, e);
      }
    }
  };
  world.afterEvents.worldLoad.subscribe(() => scan("worldLoad"));
  // /scriptevent moch:limpar <id>: só a caixa atual da mochila vale; as outras saem quando
  // aparecerem (as carregadas agora já saem), com o conteúdo no log.
  system.afterEvents.scriptEventReceive.subscribe(({ id, message }) => {
    if (id !== "moch:limpar") return;
    const mid = message.trim();
    if (!/^[a-z0-9]{8,32}$/.test(mid)) return warn("limpar", "uso: moch:limpar <id>");
    world.setDynamicProperty(SO_ATUAL(mid), true);
    warn("limpar " + mid, `só vale a caixa ${prop(TOKEN_MUNDO(mid)) ?? "-"}`);
    scan("limpar");
  });
  // Depois de um /reload o worldLoad não vem: caixas que ficaram soltas são achadas aqui
  // (quem estiver segurando a mochila já pegou a dele nos primeiros ticks).
  system.runTimeout(() => {
    try {
      scan("reload");
    } catch {
      /* mundo ainda carregando: o worldLoad cuida */
    }
  }, 40);
}
