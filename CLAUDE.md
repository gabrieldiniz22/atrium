# Atrium

Leia `SPEC.md` antes de mudar qualquer coisa. As regras numeradas de lá são os testes.

- Conferir: `npm run teste` (sem dependências, Node 20 ou mais novo). Só diga que terminou com a saída dos testes em mãos.
- Ver na tela: `npm run servir` e abrir http://localhost:8080. A câmera só abre em https ou localhost.
- Não há etapa de montagem. O que está no repositório é o que vai ao ar.
- Arquivo novo carregado pelo app precisa entrar na lista de `sw.js`. Depois de qualquer mudança, `npm run versao` antes dos testes.
- O repositório é público: nenhum livro, chave de acesso ou endereço de Apps Script entra aqui.
- Texto de fora (bases, listas, planilha) só entra na página por `h()` de `js/ui.js`, nunca por `innerHTML`.
- Código, comentários e mensagens em português.
