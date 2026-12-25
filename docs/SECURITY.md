# Modelo de ameaças

Demonstração pública, sem login, com dados fictícios. Este arquivo diz o que proteger de verdade e o que é risco aceito, para ninguém afrouxar o importante nem complicar o resto.

## O que proteger

1. **As chaves** `GEMINI_API_KEY` e `SUPABASE_SECRET_KEY`. Ficam só nas variáveis da Vercel: nunca no HTML, no repositório, em log ou em mensagem de erro.
2. **O restante do banco.** O projeto do Supabase pode ser o mesmo da SEMAD, que guarda inscrições reais. A chave secreta ignora o RLS, então este código só pode acessar `ouv_estado`.
3. **Dados pessoais digitados por engano.** O aviso pede casos fictícios, mas alguém pode colar um caso real.
4. **Quem visita o site.** Conteúdo gravado por um visitante aparece para os outros.
5. **A cota do Gemini.**

## Regras

- CPF, e-mail e telefone saem do texto no servidor (`redact`, em `api/classify.js`) antes do envio ao Gemini e antes da gravação. O navegador usa o texto já limpo que o servidor devolve.
- O texto da manifestação é dado, nunca instrução. A resposta do Gemini passa por `validate` antes de ser usada.
- Tudo o que vem do banco, do visitante ou do Gemini é não confiável: valide no servidor e escape com `esc` ao montar HTML.
- O navegador nunca fala com o Supabase. RLS ligado em `ouv_estado`, sem políticas públicas e sem acesso de `anon` e `authenticated`.
- As funções recusam outra origem e limitam tamanho e chamadas por IP. `/api/agente` também aceita a origem do portfólio.

## Riscos aceitos

- Qualquer visitante pode mudar ou restaurar o estado da demonstração, que é um só. Não há dado real a perder.
- A conferência de origem barra outros sites no navegador, não um programa que chama a API direto.
- O limite por IP fica na memória de cada instância e pode reiniciar. O teto final é a cota do Gemini.
- `redact` usa padrões: não pega nome, endereço nem número de apólice.
- `redact` cobre o texto da manifestação. Quem chama a API direto ainda consegue gravar CPF ou telefone em histórico e justificativa.

## Quando revisar

Antes de aceitar qualquer dado real. Nesse caso, login, permissões, registro de acesso, prazo de retenção e revisão de LGPD passam a ser obrigatórios.
