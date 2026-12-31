<div align="center">

<img src="docs/images/logo.png" width="128" alt="Logo of Trail Backpacks">

# Trail Backpacks

**Three 3D backpacks for Minecraft Bedrock: carry them in your hand or wear them on your back.**

[![CurseForge](https://img.shields.io/badge/CurseForge-download-F16436)](https://www.curseforge.com/minecraft-bedrock/addons/trail-backpacks)
[![Minecraft Bedrock](https://img.shields.io/badge/Minecraft%20Bedrock-26.50%2B-3C8527)](#requirements)
[![Languages](https://img.shields.io/badge/Languages-EN%20|%20PT--BR-2FA89A)](#in-game-guide)
[![License](https://img.shields.io/badge/License-All%20rights%20reserved-lightgrey)](LICENSE)

**English** · [Português](README.pt-BR.md)

<img src="docs/images/cover.webp" alt="Trail Backpacks cover: the Leather, Diamond and Netherite backpacks" width="100%">

</div>

## Download

**[Get it on CurseForge](https://www.curseforge.com/minecraft-bedrock/addons/trail-backpacks)**, open the `.mcaddon` file and Minecraft imports both packs. Then turn on the behavior pack and the resource pack in your world settings.

### Requirements

- Minecraft Bedrock 26.50 or newer.
- No cheats, commands or experimental toggles.
- Works in single-player worlds and on dedicated servers.

## What it does

- **Three sizes.** Leather (18 slots), Diamond (27) and Netherite (54, and it does not burn).
- **On your back.** Put one in your off-hand to wear it, and open it with an empty main hand.
- **Items stay with the backpack.** Enchantments, names and full shulker boxes included. Drop it, trade it or store it in a chest.
- **One-click buttons.** Store matching, Store all, Sort, Take all, and Take and drop.
- **Upgrade in place.** Trade up for 1 metal. The items stay in the same slots and the name is kept.
- **Quick menu for chests.** Sneak and use a chest or barrel for the same actions.
- **Crash-safe.** Each open backpack keeps a safety copy of its items.

<table>
  <tr>
    <td width="50%"><img src="docs/images/on-your-back.webp" alt="A player wearing a backpack"></td>
    <td width="50%"><img src="docs/images/in-your-hand.webp" alt="A player holding a backpack"></td>
  </tr>
  <tr>
    <td align="center"><sub>Wear it on your back</sub></td>
    <td align="center"><sub>Carry it in your hand</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/buttons.webp" alt="The backpack screen with its buttons"></td>
    <td width="50%"><img src="docs/images/upgrade.webp" alt="Upgrading a backpack"></td>
  </tr>
  <tr>
    <td align="center"><sub>Buttons on the screen</sub></td>
    <td align="center"><sub>Upgrade for 1 metal</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/sort.webp" alt="A backpack before and after sorting"></td>
    <td width="50%"><img src="docs/images/chest-menu.webp" alt="The quick menu for chests"></td>
  </tr>
  <tr>
    <td align="center"><sub>Sort by family and material</sub></td>
    <td align="center"><sub>Quick menu for chests</sub></td>
  </tr>
</table>

## Recipes

<img src="docs/images/recipes.webp" alt="Crafting table recipes for the three backpacks" width="100%">

The three share one recipe: 6 leather, 1 string, 1 chest and the metal in the bottom middle (copper ingot, diamond or netherite ingot).

## In-game guide

<img src="docs/images/guide.webp" alt="The guide book open, with tabs on the left and a page with pictures" width="100%">

Every player gets a guide book on the first join, in English or Brazilian Portuguese, following the language of the game. Lost it? Craft another one: a book + leather + string.

## Good to know

- The buttons show on the **Classic** UI profile (PC and console). With the Pocket UI the backpack opens as a normal chest.
- A backpack cannot go inside another backpack.

## Development

You need Node 22 or newer. The scripts that draw textures use Python 3 with Pillow.

```sh
npm test                  # no dependencies to install
bash tools/build.sh       # tests, then packs into dist/
```

The build makes `dist/trail-backpacks-<version>.mcaddon`, to import in Minecraft, and `dist/trail-backpacks-server.tgz`, with the two folders for a dedicated server.

### Redrawing the assets

```sh
python3 tools/make_icons.py         # item icons
python3 tools/make_buttons.py       # button icons
python3 tools/gerar_entidades.py    # the invisible boxes behind the chest screen
```

### How it is made

- Bedrock does not let an item open a chest screen. While you hold a backpack, an invisible box with an inventory stays in front of you, and your click opens it. When you put the backpack away, the box is saved as a structure and removed.
- **Behavior pack** (`packs/mochila_bp`): items, boxes and scripts. `tests/caixa.test.js` runs the real `backpack.js` on a fake game, including crashes.
- **Resource pack** (`packs/mochila_rp`): 3D models, icons, the buttons (`ui/chest_screen.json`), texts and the guide.
- The guide window (`ui/server_form.json`) is shared by our four add-ons, so they open the right guide when installed together. Change it in all four or in none.
- Code comments are in Portuguese. Every text the player sees comes from the `.lang` files, in both languages.

## License

© 2026 Adriano Rodrigues. [All rights reserved](LICENSE): do not re-upload, or reuse the code, art or sounds, without written permission.

Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.
