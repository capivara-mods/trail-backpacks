"""Gera os ícones 32×32 das mochilas em packs/mochila_rp/textures/items (Pillow).

A mochila é modelada em voxels (cubinhos, como um bloco do jogo) e renderizada em 3/4:
frente reta, profundidade indo pra cima/direita, com a luz dos ícones de bloco
(topo 1.0, frente 0.86, lateral 0.62). Modelo "Mochileiro": topo em cúpula, aba com tira e
fivela, bolso grande embaixo, bolso de garrafa e alça de ombro na lateral, saco de dormir
enrolado em cima. A cor do saco de dormir e o metal da fivela mudam por tipo.
"""
import os
import random
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
N = 32

# L0–L5 couro (escuro → claro), M0–M3 metal da fivela, C costura, BED saco de dormir
PAL = {
    "couro": dict(L0="#4a2c14", L1="#6b4220", L2="#8a5a2c", L3="#a8713a", L4="#c48a4c", L5="#d9a066",
                  M0="#7a3a1c", M1="#b8622f", M2="#e0874a", M3="#f6b47a", C="#e8c58a", BED="#3f6fb5", BORDA="#4a2c14"),
    "diamante": dict(L0="#3e2a1a", L1="#5e4026", L2="#7c5634", L3="#9a6e44", L4="#b8885a", L5="#cfa274",
                     M0="#0e6a66", M1="#1fb5aa", M2="#5ee6da", M3="#c8fff8", C="#7ff0e6", BED="#2a9d93", BORDA="#3e2a1a"),
    "netherite": dict(L0="#1a1617", L1="#2a2425", L2="#3b3435", L3="#4d4546", L4="#62595a", L5="#776d6e",
                      M0="#6b4a12", M1="#b88a2a", M2="#e6bb4a", M3="#fff0a0", C="#a8895a", BED="#8a2b2b", BORDA="#0c0a0a"),
}


def rgb(h):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


def tom(c, f):
    r, g, b, a = c
    return (min(255, int(r * f)), min(255, int(g * f)), min(255, int(b * f)), a)


def modelo(tier):
    """Voxels (x, y, z) -> cor. x pra direita, y pra cima, z pra trás (z=0 é a frente)."""
    p = {k: rgb(v) for k, v in PAL[tier].items()}
    W, H, D = 14, 20, 5
    V = {}

    def perfil(x, y):  # silhueta da frente: topo em cúpula, cantos de baixo cortados
        r = 6
        if y >= H - r and (x < r or x >= W - r):
            cx = r - 0.5 if x < r else W - r - 0.5
            return (x - cx) ** 2 + (y - (H - r - 0.5)) ** 2 <= (r + 0.35) ** 2
        return not (y == 0 and x in (0, W - 1))

    aba_y = lambda x: 11 + int(((x - (W - 1) / 2) ** 2) / 10)  # beirada da aba, mais baixa no meio
    for x in range(W):  # corpo
        for y in range(H):
            if perfil(x, y):
                for z in range(1, D):
                    V[(x, y, z)] = p["L3"]
    for x in range(W):  # aba saltada cobrindo a parte de cima
        for y in range(H):
            if perfil(x, y) and y >= aba_y(x):
                c = p["L2"]
                if y == aba_y(x):
                    c = p["L1"]
                if y == H - 3 and x % 2 == 1 and 1 < x < W - 2:
                    c = p["C"]
                V[(x, y, 0)] = c
    for x in range(W):  # brilho na curva do topo
        top = max((y for y in range(H) if perfil(x, y)), default=None)
        if top is not None and (x, top, 0) in V:
            V[(x, top, 0)] = p["L3"]
    for x in range(2, W - 2):  # bolso grande embaixo
        for y in range(1, 8):
            c = p["L5"] if y > 2 else p["L4"]
            if x in (2, W - 3) or y == 1:
                c = p["L2"]
            V[(x, y, 0)] = c
    for x in range(2, W - 2):  # tampa do bolso, saltada
        V[(x, 7, -1)] = p["L3"]
        if 2 < x < W - 3:
            V[(x, 8, -1)] = p["L2"]
    cx = W // 2 - 1  # tira do meio com fivela na ponta da aba
    for y in range(7, aba_y(cx) + 3):
        V[(cx, y, -1)] = p["L1"]
        V[(cx + 1, y, -1)] = p["L1"]
    by = aba_y(cx) - 1
    for (x, y) in [(cx - 1, by), (cx + 2, by), (cx - 1, by + 1), (cx + 2, by + 1), (cx, by + 2), (cx + 1, by + 2), (cx, by - 1), (cx + 1, by - 1)]:
        V[(x, y, -1)] = p["M1"]
    V[(cx - 1, by + 1, -1)] = p["M3"]
    V[(cx, by - 1, -1)] = p["M2"]
    V[(cx + 2, by, -1)] = p["M0"]
    for y in range(1, 9):  # bolso de garrafa na lateral
        for z in range(1, 4):
            V[(W, y, z)] = p["L4"] if y < 8 else p["L2"]
    for y in range(2, H - 4):  # alça de ombro saltando atrás
        V[(W, y, D - 1)] = p["L1"]
        V[(W + 1, y, D - 1)] = p["L0"]
    V[(W, H - 4, D - 1)] = p["L1"]
    V[(W, 1, D - 1)] = p["L1"]
    cy, cz, r2 = H + 1, 3.0, 7.5  # saco de dormir enrolado em cima, sobrando dos lados
    for x in range(-2, W + 2):
        for y in range(H - 2, H + 5):
            for z in range(0, 7):
                d2 = (y - cy) ** 2 + (z - cz) ** 2
                if d2 <= r2:
                    c = p["BED"]
                    if x in (1, W - 2):
                        c = p["L1"]  # amarras
                    if x == -2:
                        c = tom(p["BED"], 1.25) if d2 > 2 else tom(p["BED"], 0.7)  # ponta enrolada
                    V[(x, y, z)] = c
    rnd = random.Random(11)  # textura: variação leve por voxel, como o couro do jogo
    return {k: tom(c, 1 + rnd.uniform(-0.04, 0.04)) for k, c in V.items()}


def render(V, borda):
    S = 8  # desenha 8× maior e reduz sem suavizar
    big = Image.new("RGBA", (N * S, N * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(big)
    pts = [(x + a + z + c, -(y + b) - 0.5 * (z + c)) for (x, y, z) in V for a in (0, 1) for b in (0, 1) for c in (0, 1)]
    minx, maxx = min(q[0] for q in pts), max(q[0] for q in pts)
    miny, maxy = min(q[1] for q in pts), max(q[1] for q in pts)
    ox = round((N - (maxx - minx)) / 2 - minx)
    oy = round(((N - (maxy - miny)) / 2 - miny) * 2) / 2
    P = lambda x, y, z: ((ox + x + z) * S, (oy - y - 0.5 * z) * S)
    for (x, y, z) in sorted(V, key=lambda k: (-k[2], k[0], k[1])):  # de trás pra frente
        c = V[(x, y, z)]
        if (x + 1, y, z) not in V:
            d.polygon([P(x + 1, y, z), P(x + 1, y, z + 1), P(x + 1, y + 1, z + 1), P(x + 1, y + 1, z)], fill=tom(c, 0.62))
        if (x, y + 1, z) not in V:
            d.polygon([P(x, y + 1, z), P(x + 1, y + 1, z), P(x + 1, y + 1, z + 1), P(x, y + 1, z + 1)], fill=c)
        if (x, y, z - 1) not in V:
            d.polygon([P(x, y, z), P(x + 1, y, z), P(x + 1, y + 1, z), P(x, y + 1, z)], fill=tom(c, 0.86))
    out = big.resize((N, N), Image.NEAREST)
    ap = out.split()[3].load()
    res = out.copy()
    op = res.load()
    for yy in range(N):  # contorno de 1px por fora
        for xx in range(N):
            if ap[xx, yy] == 0 and any(0 <= xx + a < N and 0 <= yy + b < N and ap[xx + a, yy + b] > 0 for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                op[xx, yy] = borda
    return res


def icon(name):
    return render(modelo(name), rgb(PAL[name]["BORDA"]))


def main():
    out = os.path.join(ROOT, "packs/mochila_rp/textures/items")
    os.makedirs(out, exist_ok=True)
    for name in PAL:
        icon(name).save(os.path.join(out, f"moch_{name}.png"))


if __name__ == "__main__":
    main()
