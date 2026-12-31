// Menu rápido do baú: agachado, clique direito num baú, baú com armadilha ou barril abre um menu
// com as mesmas ações dos botões da mochila. Vale com a mão vazia ou com item que não se coloca
// (ferramenta, arma, comida, lingote...); com bloco na mão o jogo coloca o bloco como sempre
// (funil, outro baú, placa encostada no baú). O clique normal continua abrindo o baú.
// Funciona em qualquer baú que já existe (duplo também: o jogo entrega os 54).
import { world, system, BlockTypes } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { guardarIguais, guardarTudo, pegarTudo, organizar, isButton } from "./lib/actions.js";
import { feedback } from "./backpack.js";
import { warn } from "./log.js";
import { colocaBloco } from "./lib/bau.js";

export const CHEST_BLOCKS = new Set(["minecraft:chest", "minecraft:trapped_chest", "minecraft:barrel"]);

const ACOES = [
  { id: "iguais", label: "moch.btn.iguais", icon: "textures/items/moch_btn_iguais" },
  { id: "tudo", label: "moch.btn.tudo", icon: "textures/items/moch_btn_tudo" },
  { id: "pegar", label: "moch.btn.pegar", icon: "textures/items/moch_btn_pegar" },
  { id: "organizar", label: "moch.btn.organizar", icon: "textures/items/moch_btn_organizar" },
];

// No baú pode guardar mochila (só não pode mochila dentro de mochila).
const travadoNoBau = (item) => !item || isButton(item.typeId);

function executar(id, player, block) {
  if (!player.isValid || !block.isValid || !CHEST_BLOCKS.has(block.typeId)) return; // quebraram o baú com o menu aberto
  const bau = block.getComponent("minecraft:inventory")?.container;
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!bau || !inv) return;
  const size = bau.size;
  switch (id) {
    case "iguais":
    case "tudo": {
      const n = id === "iguais" ? guardarIguais(bau, size, inv) : guardarTudo(bau, size, inv, travadoNoBau);
      feedback(player, n ? "moch.msg.guardados" : "moch.msg.nada", [n]);
      break;
    }
    case "pegar": {
      const n = pegarTudo(bau, size, inv);
      feedback(player, n ? "moch.msg.pegos" : "moch.msg.nada", [n]);
      break;
    }
    case "organizar":
      organizar(bau, size);
      feedback(player, "moch.msg.bau_organizado", []);
      break;
  }
}

async function abrirMenu(player, block) {
  const form = new ActionFormData().title({ translate: "moch.bau.titulo" }).body({ translate: "moch.bau.corpo" });
  for (const a of ACOES) form.button({ translate: a.label }, a.icon);
  try {
    const r = await form.show(player);
    if (r.canceled || r.selection === undefined) return;
    executar(ACOES[r.selection].id, player, block);
  } catch (e) {
    warn("bau menu", e);
  }
}

function ehTipoDeBloco(typeId) {
  try {
    return !!BlockTypes.get(typeId);
  } catch {
    return false;
  }
}

export function startChestMenu() {
  world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
    if (!ev.isFirstEvent || !ev.player.isSneaking) return;
    const mao = ev.itemStack;
    if (mao && colocaBloco(mao.typeId, ehTipoDeBloco(mao.typeId))) return;
    if (!CHEST_BLOCKS.has(ev.block.typeId)) return;
    ev.cancel = true;
    const { player, block } = ev;
    system.run(() => abrirMenu(player, block));
  });
}
