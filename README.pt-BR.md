<div align="center">

<img src="docs/images/logo.png" width="128" alt="Logo do Trail Backpacks">

# Trail Backpacks

**Três mochilas em 3D para o Minecraft Bedrock: leve na mão ou use nas costas.**

[![CurseForge](https://img.shields.io/badge/CurseForge-baixar-F16436)](https://www.curseforge.com/minecraft-bedrock/addons/trail-backpacks)
[![Minecraft Bedrock](https://img.shields.io/badge/Minecraft%20Bedrock-26.50%2B-3C8527)](#requisitos)
[![Idiomas](https://img.shields.io/badge/Idiomas-EN%20|%20PT--BR-2FA89A)](#guia-dentro-do-jogo)
[![Licença](https://img.shields.io/badge/Licença-Todos%20os%20direitos%20reservados-lightgrey)](LICENSE)

[English](README.md) · **Português**

<img src="docs/images/cover.webp" alt="Capa do Trail Backpacks: as mochilas de Couro, Diamante e Netherite" width="100%">

</div>

## Baixar

**[Baixe no CurseForge](https://www.curseforge.com/minecraft-bedrock/addons/trail-backpacks)**, abra o arquivo `.mcaddon` e o Minecraft importa os dois pacotes. Depois ligue o pacote de comportamento e o de recursos nas configurações do mundo.

### Requisitos

- Minecraft Bedrock 26.50 ou mais novo.
- Sem cheats, comandos nem opções experimentais.
- Funciona em mundo de um jogador e em servidor dedicado.

## O que ele faz

- **Três tamanhos.** Couro (18 espaços), Diamante (27) e Netherite (54, e não queima).
- **Nas costas.** Ponha na mão secundária para usar nas costas e abra com a mão principal vazia.
- **Os itens ficam na mochila.** Com encantamentos, nomes e shulkers cheias. Dá para jogar no chão, trocar ou guardar num baú.
- **Botões de um clique.** Guardar iguais, Guardar tudo, Organizar, Pegar tudo e Pegar e soltar.
- **Melhorar sem esvaziar.** Suba de nível por 1 metal. Os itens ficam nos mesmos espaços e o nome continua.
- **Menu rápido do baú.** Agachado, clique num baú ou barril para as mesmas ações.
- **Segura contra quedas.** Cada mochila aberta guarda uma cópia dos itens.

<table>
  <tr>
    <td width="50%"><img src="docs/images/on-your-back.webp" alt="Jogador com a mochila nas costas"></td>
    <td width="50%"><img src="docs/images/in-your-hand.webp" alt="Jogador com a mochila na mão"></td>
  </tr>
  <tr>
    <td align="center"><sub>Use nas costas</sub></td>
    <td align="center"><sub>Leve na mão</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/buttons.webp" alt="A tela da mochila com os botões"></td>
    <td width="50%"><img src="docs/images/upgrade.webp" alt="Melhorando a mochila"></td>
  </tr>
  <tr>
    <td align="center"><sub>Botões na tela</sub></td>
    <td align="center"><sub>Melhore por 1 metal</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/sort.webp" alt="A mochila antes e depois de organizar"></td>
    <td width="50%"><img src="docs/images/chest-menu.webp" alt="O menu rápido do baú"></td>
  </tr>
  <tr>
    <td align="center"><sub>Organize por família e material</sub></td>
    <td align="center"><sub>Menu rápido do baú</sub></td>
  </tr>
</table>

## Receitas

<img src="docs/images/recipes.webp" alt="Receitas das três mochilas na mesa de trabalho" width="100%">

As três usam a mesma receita: 6 couros, 1 linha, 1 baú e o metal embaixo, no meio (barra de cobre, diamante ou barra de netherite).

## Guia dentro do jogo

<img src="docs/images/guide.webp" alt="O livro-guia aberto (em inglês), com abas à esquerda e uma página com imagens" width="100%">

Todo jogador ganha um livro-guia na primeira entrada, em português ou inglês, conforme o idioma do jogo. Perdeu? Faça outro: livro + couro + linha.

## Bom saber

- Os botões aparecem no perfil de tela **Clássico** (PC e console). No perfil Pocket a mochila abre como um baú comum.
- Mochila não entra dentro de mochila.

## Desenvolvimento

Precisa de Node 22 ou mais novo. Os scripts que desenham as texturas usam Python 3 com Pillow.

```sh
npm test                  # sem dependências para instalar
bash tools/build.sh       # testa e empacota em dist/
```

O build gera `dist/trail-backpacks-<versão>.mcaddon`, para importar no Minecraft, e `dist/trail-backpacks-server.tgz`, com as duas pastas para um servidor dedicado.

### Refazer texturas e modelos

```sh
python3 tools/make_icons.py         # ícones dos itens
python3 tools/make_buttons.py       # ícones dos botões
python3 tools/gerar_entidades.py    # as caixas invisíveis por trás da tela de baú
```

### Como é feito

- O Bedrock não deixa um item abrir a tela de baú. Enquanto você segura a mochila, uma caixa invisível com inventário fica na sua frente, e o clique abre ela. Ao guardar a mochila, a caixa é salva como estrutura e removida.
- **Pacote de comportamento** (`packs/mochila_bp`): itens, caixas e scripts. O `tests/caixa.test.js` roda o `backpack.js` de verdade num jogo de mentira, até com quedas.
- **Pacote de recursos** (`packs/mochila_rp`): modelos 3D, ícones, os botões (`ui/chest_screen.json`), textos e o guia.
- A janela do guia (`ui/server_form.json`) é igual nos nossos quatro add-ons, para cada guia abrir certo quando estão juntos. Mude nos quatro ou em nenhum.
- Os textos que o jogador vê ficam nos arquivos `.lang`, nos dois idiomas.

## Licença

© 2026 Adriano Rodrigues. [Todos os direitos reservados](LICENSE): não republique nem reaproveite o código, a arte ou os sons sem permissão por escrito.

Não é um produto oficial do Minecraft. Não é aprovado pela Mojang ou pela Microsoft nem tem ligação com elas.
