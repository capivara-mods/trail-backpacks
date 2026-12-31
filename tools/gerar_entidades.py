#!/usr/bin/env python3
"""Gera packs/mochila_bp/entities/bau_*.json: a caixa invisível de cada mochila.

A caixa fica na frente do rosto de quem segura a mochila; o clique direito acerta a
caixa e o jogo abre a tela de baú. Ela é uma coluna alta (colisão e área de acerto)
para o clique pegar não importa a altura para onde o jogador olha, cai com a gravidade
e não toma dano, não pega fogo, não se afoga.
Segurando a mochila, o clique não interage (o script cuida disso).
Uso: python3 tools/gerar_entidades.py
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BOTOES = {"couro": 6, "diamante": 6, "netherite": 5}  # scripts/lib/actions.js: botoesDe
MOCHILAS = {"couro": 18, "diamante": 27, "netherite": 54}
ALTURA = 128  # blocos da coluna


def caixa(nome, espacos):
    sem_mochila_na_mao = [
        {"test": "has_equipment", "subject": "other", "domain": "hand", "operator": "!=", "value": f"moch:{m}"}
        for m in MOCHILAS]
    return {
        "format_version": "1.21.0",
        "minecraft:entity": {
            "description": {"identifier": f"moch:bau_{nome}", "is_spawnable": False, "is_summonable": True},
            "components": {
                "minecraft:type_family": {"family": ["moch_bau", "inanimate"]},
                "minecraft:inventory": {
                    "container_type": "inventory", "inventory_size": espacos + BOTOES[nome],
                    "can_be_siphoned_from": False, "private": False, "restrict_to_owner": False,
                    "additional_slots_per_strength": 0},
                "minecraft:nameable": {"always_show": False, "allow_name_tag_renaming": False},
                "minecraft:persistent": {},
                "minecraft:collision_box": {"width": 1.25, "height": ALTURA},
                "minecraft:custom_hit_test": {"hitboxes": [{"pivot": [0, 1, 0], "width": 0.6, "height": ALTURA}]},
                "minecraft:physics": {"has_gravity": True, "has_collision": True},
                "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
                "minecraft:push_through": {"value": 1},
                "minecraft:damage_sensor": {"triggers": [{"cause": "all", "deals_damage": False}]},
                "minecraft:fire_immune": {},
                "minecraft:breathable": {"breathes_air": True, "breathes_water": True, "breathes_lava": True,
                                         "breathes_solids": True},
                "minecraft:interact": {"interactions": [{"on_interact": {"filters": {"all_of": sem_mochila_na_mao}}}]},
            },
        },
    }


def main():
    pasta = ROOT / "packs/mochila_bp/entities"
    for nome, espacos in MOCHILAS.items():
        (pasta / f"bau_{nome}.json").write_text(json.dumps(caixa(nome, espacos), indent=2, ensure_ascii=False) + "\n")
    print("entidades em", pasta)


if __name__ == "__main__":
    main()
