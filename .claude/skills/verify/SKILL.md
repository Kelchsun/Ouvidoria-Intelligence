---
name: verify
description: Confere o Ouvidoria Intelligence de ponta a ponta no navegador (classificar, revisar, validar, recarregar, celular). Use depois de mudar index.html, api/ ou supabase/, e antes de dizer que uma mudança está pronta.
---

# Verificar o Ouvidoria Intelligence

1. `npm test`: regras do servidor.
2. `node .claude/skills/verify/check.mjs`: abre o painel num navegador e percorre o fluxo principal.
3. Olhe as capturas de tela que o script salva (o caminho sai no fim). Teste verde não garante que a tela está bonita.
4. Exercite o que você mudou. O script cobre só o fluxo principal. Rode `node .claude/skills/verify/check.mjs --servir`, abra o endereço e tente quebrar a mudança: texto vazio, texto longo, clique duplo, 390 px de largura.
5. Mudou um fluxo principal? Atualize o `check.mjs` no mesmo commit.

O script usa o `index.html` e as funções de `api/` reais. O Gemini e o Supabase são simulados na memória: nada sai do computador e nenhuma chave é necessária. Por isso ele não prova que a chave, a cota ou o banco de produção funcionam.

Requer o Playwright com Chromium. Se faltar: `npm i --no-save playwright && npx playwright install chromium`.

Não teste gravação no site publicado: o estado da demonstração é um só, compartilhado por todos os visitantes.

Ao relatar, diga o que passou, o que falhou (com a mensagem) e o que não foi testado.
