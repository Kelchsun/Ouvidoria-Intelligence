# Ouvidoria Intelligence

Painel de demonstração de ouvidoria com IA. HTML, CSS e JavaScript puros, funções na Vercel, Supabase e Gemini. Sem etapa de build e sem dependências.

Antes de mudar, leia o que se aplica: `docs/PRODUCT.md`, `docs/DESIGN.md`, `docs/SECURITY.md`.

## Conferir

- `npm test`: regras do servidor, menos de 1 s.
- `node .claude/skills/verify/check.mjs`: fluxo no navegador, cerca de 6 s, sem chaves e sem rede.

## Armadilhas

- `api/agente` também atende um portfólio publicado em outro projeto. Não remova nem mude o contrato sem avisar.
- O banco é o mesmo da SEMAD 2027. Se `/api/estado` der 503, confira primeiro se o projeto do Supabase está pausado. Não mexa no código nem religue sem OK.
- CPF, e-mail e telefone saem só no servidor (`redact`), antes do Gemini e antes de gravar. Função nova que recebe texto livre passa por ela.
- Todo valor vindo do banco, do visitante ou do Gemini passa por `esc` antes de virar HTML.
- O estado da demonstração é um só para todos os visitantes: não teste gravação no site publicado.

## Como trabalhar aqui

- Responda no idioma do pedido (em geral, português do Brasil), curto, com o resultado primeiro.
- Trabalhe em branch. Nada está no ar antes do merge na `main`: diga isso e termine com o link e a única ação que falta ao dono.
- Publicar, apagar e gravar em produção só com OK explícito. Se a permissão for negada, não tente de novo nem contorne: diga o clique exato que resolve.
- Pedido de revisão vale para todas as telas, em 390 e 1440 px, olhando as capturas. Liste o que conferiu e corrija o que achar além do item citado.
- "Funciona" exige teste de ponta a ponta com a skill `verify`. A tela nunca mostra sucesso sem confirmação do servidor.
- Não invente número, nome ou fato. Se faltar, pergunte ou deixe marcado como pendente.
- Chave ou token colado no chat: não use, não repita, não grave. Peça para revogar.
- Se a tarefa depende de algo que não está neste repositório (robô de mensagens, projetos no computador do dono), diga na primeira resposta e pare.
- Este repositório é público: nada de nome de cliente, telefone ou dado interno.
- Link do X: leia por `https://api.fxtwitter.com/2/thread/<id>`.
