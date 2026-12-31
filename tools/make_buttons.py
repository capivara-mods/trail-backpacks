"""Gera os ícones dos itens-botão (16×16) e o fundo dos botões da tela (96×20)."""
import os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DARK = (30, 30, 30, 255)

# seta para baixo numa grade 6×6 (cada célula vira 2×2 px)
ARROW = ["..##..", "..##..", "..##..", "######", ".####.", "..##.."]

CHIPS = {
    "iguais": ((91, 214, 91, 255), 0),
    "tudo": ((91, 214, 91, 255), 0),
    "organizar": ((216, 216, 216, 255), 270),
    "pegar": ((242, 194, 48, 255), 180),
    "soltar": ((240, 138, 36, 255), 0),
}


def chip(color, rot):
    im = Image.new("RGBA", (16, 16), DARK)
    for y in range(1, 15):
        for x in range(1, 15):
            im.putpixel((x, y), color)
    arrow = Image.new("RGBA", (12, 12), (0, 0, 0, 0))
    for gy, row in enumerate(ARROW):
        for gx, c in enumerate(row):
            if c == "#":
                for dy in range(2):
                    for dx in range(2):
                        arrow.putpixel((gx * 2 + dx, gy * 2 + dy), DARK)
    arrow = arrow.rotate(rot)
    im.alpha_composite(arrow, (2, 2))
    return im


def botao():
    w, h = 96, 20
    im = Image.new("RGBA", (w, h), (125, 125, 125, 255))
    for x in range(w):
        im.putpixel((x, 0), DARK)
        im.putpixel((x, h - 1), DARK)
        im.putpixel((x, 1), (169, 169, 169, 255))
        im.putpixel((x, h - 2), (78, 78, 78, 255))
    for y in range(h):
        im.putpixel((0, y), DARK)
        im.putpixel((w - 1, y), DARK)
        if 1 <= y <= h - 2:
            im.putpixel((1, y), (169, 169, 169, 255))
            im.putpixel((w - 2, y), (78, 78, 78, 255))
    return im


def main():
    items = os.path.join(ROOT, "packs/mochila_rp/textures/items")
    ui = os.path.join(ROOT, "packs/mochila_rp/textures/ui/moch")
    os.makedirs(items, exist_ok=True)
    os.makedirs(ui, exist_ok=True)
    for name, (color, rot) in CHIPS.items():
        chip(color, rot).save(os.path.join(items, f"moch_btn_{name}.png"))
    botao().save(os.path.join(ui, "botao.png"))


if __name__ == "__main__":
    main()
