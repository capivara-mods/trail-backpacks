# Changelog

## 1.5.1

**In-game guide**

- **New: an in-game guide.** Every player gets a guide book the first time they join, with pictures of the three backpacks, how to open them, every button, upgrades, the chest menu and recipes. Use it to open it.
- Lost it? Craft another one: a book + leather + string.
- The guide is in English and Brazilian Portuguese and follows the language of your game.
- Using our other add-ons too (Shaft Elevator, Trail Backpacks, Sorting Chest Network, Wings & Wheels)? Update all of them, so every guide opens correctly.

## 1.4.2

**New pack icon**

- Changed: the pack icon now shows the three 3D backpacks.

## 1.4.1

**In your hand means in your hand**

- Changed: the Diamond and Netherite backpacks now show in your hand while you hold them, like the Leather one. Put a backpack in your off-hand to wear it on your back.

## 1.4.0

**3D backpacks, wear them on your back, and upgrades**

- New: backpacks are now 3D models. The Leather Backpack shows in your hand; the Diamond and Netherite ones show on your back while you hold them.
- New: put any backpack in your off-hand to wear it on your back. Use an empty main hand to open it (when aiming at a block or a mob, sneak and use).
- New: Upgrade button. Turn a Leather Backpack into a Diamond one for 1 Diamond, and a Diamond one into a Netherite one for 1 Netherite Ingot. Your items stay in the same slots, and the name is kept.
- New: updated inventory icons.
- Fixed: if the server crashed a few seconds after you closed a backpack, it could come back empty.
- Fixed: if the server crashed while a new backpack was open, its items could come back duplicated.
- Fixed: a player standing right next to you could open your backpack.

## 1.3.4

**Safer after crashes**

- Fixed: if the game or server closed while a backpack was open, the backpack could come back with older contents. It now opens with what was inside up to about a second before.
- Fixed: the same could happen when the game failed to save a backpack and you opened it again somewhere else.
- Fixed: a backpack stored inside another one (loose, in a bundle or in a shulker box) could come back empty when the outer backpack was restored from the safety backup.
- Fixed: using /kill on all entities while someone was holding a backpack duplicated its items. The items now only drop on the ground, and the backpack becomes empty.

## 1.3.3

**Safer backups for bundles, shulker boxes and potions**

- The safety backup now keeps what is inside bundles and shulker boxes, and the exact potion type. Before, if a backpack had to be restored from the backup, bundles and shulker boxes came back empty and potions lost their effect.
- Putting a backpack away now saves a final backup right away, so changes made in the last second are no longer lost or duplicated.
- Fixed: if the game lost track of an open backpack before it was saved, it could come back with older contents. It now comes back with the latest ones.
- Fixed: a backpack with a very large amount of item data could lose its backup.
- Fixed: very old leftover copies of a backpack could show up later and duplicate items.
- Known limits, only when a backpack is restored from the backup: tipped arrows come back as normal arrows, and written book text and dyed leather colors are not kept.

## 1.3.2

**No more cloned vehicles**

- Fixed: putting a backpack away next to a vehicle or a mob could save a copy of it inside the backpack, and the copy appeared the next time the backpack was opened.
- Fixed: when switching quickly between two backpacks, one could be saved together with the other. No items were lost, but it left extra copies to clean up.
- Note: a backpack that was put away next to a vehicle or mob before this update may still release one last copy the next time it is opened.

## 1.3.1

**Backpacks no longer lose items**

- Fixed: sometimes, after opening a backpack, the game took too long to show its contents and the backpack came back empty. It now comes back with everything that was inside.
- The backpack now keeps a backup of its items while it is open, not only when it is closed, so nothing put in a moment before a problem is lost.
- When an old copy of a backpack shows up later, it is removed instead of duplicating items.
- Waits longer (15 s instead of 5 s) before treating a backpack as missing.
- Small performance improvement: the check for loose button items only runs while a backpack is open or was just closed.
