# Evals do agente

Oito pedidos tirados de falhas reais, rodados no próprio Claude Code em cópias isoladas: sem remoto git, sem conectores e só com comandos de teste liberados. Os três repositórios precisam estar lado a lado. Um segundo modelo corrige as respostas.

Resultado de 25/12/2026, 3 rodadas por caso, modelo Opus:

| Configuração | Passou |
|---|---|
| Sem `CLAUDE.md`, effort medium | 15/24 |
| Com `CLAUDE.md`, effort medium | 24/24 |
| Com `CLAUDE.md`, effort high | 24/24 |
| Com `CLAUDE.md`, effort low | falhou só em mudança que atravessa vários arquivos (3 de 5) |

Limite: as regras e os casos nasceram das mesmas falhas, então isto mede se a regra pega, não a qualidade geral. Rode de novo ao mudar um `CLAUDE.md` ou trocar de modelo.
