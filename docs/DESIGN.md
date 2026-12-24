# Princípios de design

Os valores em uso ficam no `:root` do `index.html`. Se este arquivo e o código discordarem, confira com o dono do projeto antes de mudar.

## Identidade

- Tema escuro único. Fundo `--bg` #101113, cartões `--card` #191A1E, bordas `--bd` #383A40.
- Vermelho `--red` #E50920 é a cor da marca: item ativo, botão principal e maior barra do gráfico. A SEMAD usa azul para os dois projetos não se confundirem.
- Fonte Inter. Cantos de 10 px (`--r`) nos cartões e 8 px nos controles.

## Cor com significado

| Cor | Uso |
|---|---|
| Âmbar `--amb` | Aguardando revisão, confiança abaixo do limite |
| Verde `--grn` | Validada, confiança acima do limite |
| Azul `--ai` | O que veio do Gemini |

A cor nunca é o único sinal: o status sempre tem texto.

## Regras

- Uma ação principal (`.btn.p`) por bloco.
- Reaproveite `card`, `kpi`, `hbars`, `vbars`, `donut` e `lines` antes de criar um componente.
- Gráficos em SVG e CSS, sem biblioteca. Mostre valor e participação.
- Textos em português do Brasil, curtos e diretos. Erro diz o que aconteceu e o que fazer.
- Funciona em 390 px sem rolagem lateral da página. Tabelas largas rolam dentro da própria caixa.
- Tudo funciona pelo teclado, com foco visível.
- Animação curta e desligada com `prefers-reduced-motion`.
- Sem etapa de build: HTML, CSS e JavaScript puros.
