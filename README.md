# Atrium

Aplicativo para organizar uma biblioteca pessoal por conteúdo, tamanho e cor. Cadastra livros pelo código de barras, desenha a estante com as lombadas, sugere em que prateleira cada um vai e acompanha trilhas de leitura. Funciona no celular e no computador, instala na tela inicial e abre sem internet.

É um site estático: HTML, CSS e módulos JavaScript, sem etapa de montagem. O que está no repositório é o que vai ao ar.

## Publicar

No GitHub, em Settings > Pages, escolha Deploy from a branch, o ramo `main` e a pasta `/ (root)`. Em um ou dois minutos o app abre em `https://SEU-USUARIO.github.io/atrium/`.

Depois de mudar qualquer arquivo do app, execute `npm run versao`. Sem isso, os aparelhos que já instalaram continuam na versão antiga, e os testes acusam.

## Ligar a planilha

Sem planilha, os livros ficam só no aparelho. Para ter os mesmos no celular e no computador, siga o passo a passo em `ligar.html`, aberto pelo próprio app, ou [servidor/LEIA-ME.md](servidor/LEIA-ME.md). A chave e o endereço do servidor ficam só nos seus aparelhos e nunca entram neste repositório, que é público.

## Conferir

Precisa do Node 20 ou mais novo. Não há dependências para instalar.

```
npm run teste     # regras da SPEC.md, servidor e sincronização
npm run servir    # abre em http://localhost:8080
```

A câmera só funciona em https ou em localhost.

Há também um percurso da trilha no navegador, em `testes/tela/trilhas.cjs`, que precisa do Playwright.

## Como está dividido

| Onde | O que faz |
|---|---|
| `SPEC.md` | O que o app precisa fazer, modelo de dados e regras. Leia antes de mudar algo. |
| `js/modelo.js`, `js/dados.js` | O livro e o que fica guardado no aparelho |
| `js/ui.js`, `js/app.js` | Peças de tela e navegação |
| `js/telas/` | Uma tela por arquivo |
| `js/busca.js`, `js/leitor.js`, `js/cor.js`, `js/importar.js`, `js/telas/completar.js` | Cadastro, medidas e cor |
| `js/ordenar.js`, `js/epocas.js`, `js/arrumar.js` | Ordem e plano de arrumação |
| `js/trilhas.js`, `js/vitrine.js`, `js/telas/trilhas.js`, `js/telas/passo.js`, `js/telas/tabua.js` | Trilhas de leitura |
| `js/sincronizar.js`, `js/copia.js`, `js/qr.js` | Planilha, cópia de segurança e código para ligar outro aparelho |
| `servidor/Codigo.gs` | O lado da planilha, em Google Apps Script |
| `sw.js`, `manifest.json`, `js/instalar.js`, `icones/` | Instalação e uso sem internet |
| `docs/trilha.md` | De onde vieram as escolhas da trilha de leitura |
| `testes/` | Testes. `planilha-simulada.js` faz o papel do Google |

## Créditos

Dados dos livros: BrasilAPI, Google Books e Open Library. Letra Archivo (OFL). Leitor html5-qrcode (Apache 2.0).
