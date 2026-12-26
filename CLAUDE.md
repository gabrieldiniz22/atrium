# Atrium

Leia `SPEC.md` antes de mudar qualquer coisa. As regras numeradas de lá são os testes.

- Conferir: `npm run teste` (sem dependências, Node 20 ou mais novo). Só diga que terminou com a saída dos testes em mãos.
- Ver na tela: `npm run servir` e abrir http://localhost:8080. A câmera só abre em https ou localhost.
- Não há etapa de montagem. O que está no repositório é o que vai ao ar.
- Mexeu em alguma tela? Com o app servido, `node testes/tela/atrio.cjs`, `trilhas.cjs` e `aprendizados.cjs` (precisam do Playwright), e olhe a tela no celular e no computador, de dia e de noite.
- Arquivo novo carregado pelo app precisa entrar na lista de `sw.js`. Depois de qualquer mudança, `npm run versao` antes dos testes.
- O repositório é público: nenhum livro, pergunta, resposta, chave de acesso ou endereço de Apps Script entra aqui. As perguntas dos testes são inventadas.
- Texto de fora (bases, listas, planilha) só entra na página por `h()` de `js/ui.js`, nunca por `innerHTML`.
- Código, comentários e mensagens em português.
