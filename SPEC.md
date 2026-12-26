# Atrium: especificação

Aplicativo para organizar uma biblioteca pessoal. Primeiro usuário: o dono do projeto, com a biblioteca dele. Se der certo, abre para outras pessoas, então toda informação já pertence a uma biblioteca.

## O que ele precisa conseguir fazer

1. No celular, apontar a câmera para o código de barras (ISBN) de um livro atrás do outro e ter cada um cadastrado, com título, autor e medidas preenchidos quando a base tiver.
2. No computador, cadastrar por ISBN, por título, à mão ou colando uma lista.
3. Ver a estante desenhada, com as lombadas em altura, espessura e cor proporcionais às reais.
4. Ordenar por conteúdo, tamanho e cor, e também por trilha de leitura, status, frequência de uso, época do autor, autor, título e data de cadastro. Sempre com um critério principal e um segundo critério dentro dele.
5. Informar os móveis que tem (largura e altura das prateleiras) e receber o plano de arrumação: qual livro vai em qual prateleira, em que ordem.
6. Ter os mesmos dados no celular e no computador.

## Fora desta versão

Leitura de lombadas por foto com IA, contas com login, empréstimos, resenhas, loja de aplicativos.

## Decisões

- Site estático, sem etapa de montagem: HTML, CSS e módulos ES. Publicado pelo GitHub Pages. Instala na tela inicial (PWA) e abre sem internet.
- Nenhuma dependência em tempo de execução além de `vendor/html5-qrcode.min.js` (leitor de código de barras; o Safari do iPhone não tem leitor próprio ligado).
- Os dados ficam no aparelho (IndexedDB) e sincronizam com uma planilha Google da pessoa, por um Apps Script (`servidor/Codigo.gs`). Sem servidor configurado, o app funciona inteiro em um aparelho só.
- Nenhum dado de livro, chave ou endereço de servidor entra no repositório, que é público.
- Os nomes no código são em português, como a tela.

### Caminhos considerados

- Site estático com planilha Google (escolhido): sem custo mensal, mesmo formato de um sistema que o dono já opera.
- Aplicativo nativo: exige conta de desenvolvedor e aprovação nas lojas; não ganha nada que esta versão precise.
- Banco de dados com contas (Supabase e similares): é o caminho quando houver muitas pessoas. O modelo de dados abaixo já separa por biblioteca para permitir essa troca.

## Modelo de dados

Livro (`js/modelo.js`, função `novoLivro`):

| campo | tipo | observação |
|---|---|---|
| id | texto | gerado |
| bibliotecaId | texto | a que biblioteca pertence |
| isbn | texto ou '' | sempre ISBN-13, só dígitos |
| titulo, subtitulo, editora, idioma | texto | |
| autores | lista de textos | na ordem da capa, "Nome Sobrenome" |
| ano, paginas | número ou null | |
| altura, largura, espessura | número em cm ou null | null quando desconhecida; a tela usa `medidasDe` para estimar |
| cor | '#rrggbb' ou null | cor da lombada |
| corOrigem | 'capa', 'lombada', 'manual' ou null | |
| capa | endereço https ou '' | |
| tema | texto | um dos temas da biblioteca, ou '' |
| assuntos | lista de textos | como veio da base |
| trilha, trilhaOrdem | texto, número ou null | |
| status | '', 'quero', 'lendo', 'lido' | |
| uso | 0 a 3 | 0 não informado, 1 raro, 2 às vezes, 3 sempre |
| local | null ou {movelId, prateleira, posicao} | prateleira e posição começam em 0; prateleira 0 é a de cima |
| notas | texto | |
| buscar | booleano | verdadeiro enquanto a busca do ISBN não trouxe resposta |
| criadoEm, alteradoEm | número (ms) | |
| apagado | booleano | apagar marca, não remove, para a sincronização saber |

Biblioteca: `{id, nome, temas:[texto], trilhas:[texto], moveis:[{id, nome, largura, prateleiras:[{altura}]}], epocas:{[autor]: ano}, alteradoEm}`. A ordem de `temas` é a ordem na estante. Ano negativo é antes de Cristo.

## Contratos entre os módulos

Base (pronta; mude só se houver erro, e avise):

- `js/modelo.js`: `novoLivro`, `normalizarISBN`, `estimarEspessura`, `medidasDe`, `autorParaOrdenar`, `semAcento`, `STATUS`, `USOS`, `TEMAS_INICIAIS`.
- `js/dados.js`: `abrir`, `livros`, `livro`, `salvarLivro`, `salvarVarios`, `apagarLivro`, `biblioteca`, `salvarBiblioteca`, `preferencia`, `salvarPreferencia`, `aoMudar`, e para a sincronização `pendentes`, `marcarEnviados`, `mesclar`.
- `js/ui.js`: `h`, `aviso`, `abrirFolha`, `confirmar`, `campo`, `icone`.
- `js/app.js`: navegação. Cada tela exporta `montar(el)` e devolve uma função que desmonta.

Cadastro:

- `js/busca.js`: `buscarPorISBN(isbn, {fetch})` devolve `{livro: dados parciais, fontes:[texto], falhas:[texto]}`, com `livro` null quando ninguém conhece o ISBN; `buscarPorTitulo(texto, {fetch})` devolve lista de dados parciais; `sugerirTema(assuntos, temas)`.
- `js/leitor.js`: `iniciarLeitor(el, aoLer)` devolve `{parar()}`. Chama `aoLer(isbn13)` uma vez por livro.
- `js/cor.js`: `corDominante(pixels)` pura; `corDaImagem(url ou File)` devolve '#rrggbb' ou null.
- `js/importar.js`: `lerLista(texto)` devolve `{livros:[dados parciais], ignoradas:[{linha, texto, motivo}]}`.
- `js/telas/adicionar.js` e `js/telas/ficha.js` (`abrirFicha(id)`, a ficha de edição do livro, usada por todas as telas).

Ordenação e estante:

- `js/ordenar.js`: `CRITERIOS` (lista de `{id, nome}`), `ordenar(livros, [principal, segundo], biblioteca)` devolve nova lista, `agrupar(livros, [principal, segundo], biblioteca)` devolve `[{id, rotulo, livros}]`.
- `js/epocas.js`: `anoDoAutor(nome, biblioteca)` devolve ano aproximado de nascimento ou null.
- `js/arrumar.js`: `planejar(livrosOrdenados, moveis, {folga})` devolve `{prateleiras:[{movelId, movelNome, indice, altura, largura, ocupado, livros:[id]}], semLugar:[{id, motivo}], deslocados:[id]}`.
- `js/telas/estante.js`, `js/telas/arrumar.js`.

Sincronização:

- `servidor/Codigo.gs` e `servidor/LEIA-ME.md` (instalação passo a passo).
- `js/sincronizar.js`: `sincronizar({fetch})`, `iniciarSincronizacao()`, `situacao()`, `aoMudarSituacao(fn)`.
- `js/copia.js`: `exportarCSV(livros)`, `exportarJSON()`, `importarJSON(texto)`.
- `js/telas/ajustes.js`, `sw.js`, `manifest.json`, `icones/`.

## Regras que valem como teste

1. ISBN-10 vira ISBN-13. Dígito verificador errado é recusado. Código de barras que não começa com 978 ou 979 não é livro e gera aviso, não cadastro.
2. Ler o mesmo ISBN duas vezes não duplica: a tela avisa que já existe e abre a ficha.
3. Livro sem resposta das bases é guardado assim mesmo, só com o ISBN, e aparece como pendente de completar.
4. Sem internet, a leitura continua: o livro é guardado e a busca é refeita quando a conexão volta.
5. Medida que veio de base ou da pessoa nunca é sobrescrita por estimativa. Estimativa aparece como estimativa.
6. Dado digitado pela pessoa nunca é sobrescrito por uma nova busca, nem pela busca feita em outro aparelho.
7. Livro sem o dado do critério vai para o fim, em um grupo com nome claro ("Sem cor informada"), e nunca some.
8. Conteúdo com tamanho dentro: os temas ficam na ordem da biblioteca e, em cada um, os livros vão do mais alto para o mais baixo.
9. Cor segue a ordem do arco-íris, com pretos, cinzas e brancos depois.
10. No plano de arrumação, a soma das espessuras de uma prateleira nunca passa da largura útil (largura menos a folga), e livro mais alto que a prateleira nunca é posto nela. Todo livro aparece em exatamente um lugar: numa prateleira ou em `semLugar`.
11. O mesmo livro, ou a lista de temas, trilhas e móveis, mudado em dois aparelhos: junta campo a campo a partir da última versão em comum. No mesmo campo, vale a mudança mais nova. Livro apagado em um aparelho some no outro.
12. Falha de rede na sincronização não perde nada: o que não foi confirmado continua pendente.
13. Texto vindo de base externa ou de lista importada nunca vira HTML, e na planilha nunca vira fórmula.

## Texto e visual

- Português do Brasil, frases curtas, tratamento por "você". Sem emoji, sem itálico, sem travessão, sem ponto do meio separando dados, sem maiúsculas em rótulo.
- O livro é a cor da tela. A interface fica quieta: parede verde acinzentada, tinta verde escura, madeira na prateleira e uma única cor de destaque, o carmim da fita marcadora, usada para o que está ativo ou em leitura.
- Uma família só, Archivo, usando a largura como recurso: condensada na lombada, normal na interface, expandida no título da tela.
- Alvos de toque com 44 px ou mais, foco visível, contraste AA, tema claro e escuro, `prefers-reduced-motion` respeitado. Funciona de 360 px a 1440 px sem rolagem lateral da página.
