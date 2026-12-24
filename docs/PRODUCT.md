# Princípios de produto

O Ouvidoria Intelligence é uma demonstração pública: mostra como a IA pode ajudar uma ouvidoria de seguros a classificar manifestações sem tirar a decisão das pessoas.

## Para quem

- Analista de ouvidoria: quer saber o que revisar primeiro e por que a IA sugeriu aquilo.
- Gestor: quer ver volume, motivos recorrentes e se a IA está acertando.
- Quem avalia o portfólio: precisa entender o projeto em poucos minutos, sem login.

## Princípios

1. **A IA sugere, a pessoa valida.** Nenhum caso vira "Validada" sem um clique humano.
2. **Na dúvida, revisão.** Confiança abaixo do limite (padrão 70%) ou leitura ambígua vai para a fila. A fila começa pela menor confiança.
3. **Toda sugestão se explica.** Mostra justificativa e trechos copiados do texto. Trecho que não existe no texto é descartado pelo servidor.
4. **A IA escolhe, não inventa categoria.** Produto, natureza e motivo saem de listas fechadas em `api/classify.js`.
5. **A origem é visível.** A tela diferencia sugestão do Gemini e sugestão por regras.
6. **O acerto é medido.** A "Avaliação da IA" compara a sugestão com a decisão humana e avisa quando há poucos casos.
7. **Nada de número sem base.** Volume não é taxa de falha. Campo ausente aparece como "Não informado".
8. **Dados sempre fictícios**, com aviso em todas as telas.
9. **Falha não esconde nada.** Sem Gemini ou sem banco, o painel continua abrindo e diz o que não funcionou.

## Fora do escopo

- Dados de clientes reais.
- Responder ao cliente ou validar casos automaticamente.
- Contas de usuário e permissões.
