# Atrium: especificação

Aplicativo para organizar uma biblioteca pessoal. Primeiro usuário: o dono do projeto, com a biblioteca dele. Se der certo, abre para outras pessoas, então toda informação já pertence a uma biblioteca.

## O que ele precisa conseguir fazer

1. No celular, apontar a câmera para o código de barras (ISBN) de um livro atrás do outro e ter cada um cadastrado, com título, autor e medidas preenchidos quando a base tiver.
2. No computador, cadastrar por ISBN, por título, à mão ou colando uma lista.
3. Ver a biblioteca em uma sala, com cada livro em altura, espessura e cor proporcionais às reais, e também só as lombadas ou uma lista.
4. Ordenar por conteúdo, tamanho e cor, e também por trilha de leitura, status, nota, frequência de uso, época do autor, autor, título e data de cadastro. Sempre com um critério principal e um segundo critério dentro dele.
5. Informar os móveis que tem (largura e altura das prateleiras) e receber o plano de arrumação: qual livro vai em qual prateleira, em que ordem.
6. Ter os mesmos dados no celular e no computador.
7. Montar trilhas de leitura com os seus livros, seguir passo a passo e olhar para trás no fim.
8. Ter em um lugar só o que aprendeu: as perguntas que quer saber responder, por tema, com a resposta escrita por ele, e as frases e anotações que ficaram das leituras. Treinar as respostas em voz alta.
9. Trazer do Skoob os livros lidos, com nota, data e resenha.

## Fora desta versão

Leitura de lombadas por foto com IA, contas com login, empréstimos, loja de aplicativos. Nas perguntas: resposta escrita por IA, correção automática e compartilhamento. Na trilha: ponto, medalha, sequência de dias, meta, prazo, porcentagem, ranking, cadeado, notificação e mascote.

## Decisões

- Site estático, sem etapa de montagem: HTML, CSS e módulos ES. Publicado pelo GitHub Pages. Instala na tela inicial (PWA) e abre sem internet.
- Duas dependências em tempo de execução, guardadas em `vendor/`: `html5-qrcode.min.js` (leitor de código de barras; o Safari do iPhone não tem leitor próprio ligado) e `three.min.js` (a sala; só as partes usadas da versão 0.169).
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
| status | '', 'quero', 'lendo', 'lido' | |
| uso | 0 a 3 | 0 não informado, 1 raro, 2 às vezes, 3 sempre |
| local | null ou {movelId, prateleira, posicao} | prateleira e posição começam em 0; prateleira 0 é a de cima |
| notas | texto | anotações e resenha |
| avaliacao | 0 a 5, de meio em meio | a nota da pessoa; 0 é sem nota |
| lidoEm | 'AAAA-MM-DD' ou '' | |
| fora | booleano | lido, mas não está na estante: não ocupa lugar na sala, na busca, na contagem nem no plano |
| buscar | booleano | verdadeiro enquanto a busca do ISBN não trouxe resposta |
| criadoEm, alteradoEm | número (ms) | |
| apagado | booleano | apagar marca, não remove, para a sincronização saber |

Biblioteca: `{id, nome, temas:[texto], moveis:[{id, nome, largura, prateleiras:[{altura}]}], epocas:{[autor]: ano}, alteradoEm}`. A ordem de `temas` é a ordem na estante. Ano negativo é antes de Cristo.

Trilha: `{id, tipo:'trilha', nome, pergunta, trechos:[{id, nome}], passos:[passo], resposta, encerradaEm, criadoEm, alteradoEm, apagado}`. Mora na mesma caixa dos livros, marcada com `tipo`, e por isso sincroniza pelo mesmo caminho.

Passo: `{id, livroId, titulo, autor, enunciado, pedido, parte, para, trecho, estado, inicio, fim, antes, nota}`. `estado` é '', 'lendo', 'lido', 'parte' ou 'deixado'. Com `livroId` é livro da estante; só com `titulo` é livro que a pessoa ainda não tem; sem os dois é passo em aberto. `titulo` e `autor` são a cópia que fica se o livro sair da estante. `antes` é o status que o livro tinha, para devolver ao parar. Datas são texto do dia local, 'AAAA-MM-DD'.

Tema de perguntas: `{id, tipo:'questoes', nome, abertura, perguntas:[pergunta], cabecalho, cofre, criadoEm, alteradoEm, apagado}`. Também mora na caixa dos livros. O id começa com `questoes-` e sai do nome: o mesmo tema criado em dois aparelhos é um só.

Pergunta: `{id, texto, resposta, explicacao, temObjecao, objecao, bases:[base], rever}`. Base: `{id, livroId, titulo, autor, link, detalhe}`. `link` é o nome exato da nota no Obsidian, quando veio de lá. Sem `livroId`, a tela procura na estante o livro de mesmo título e autor.

## A sala

A estante abre em uma sala redonda, em três dimensões. Cada grupo da ordem escolhida ocupa um nicho, com o nome gravado; grupo grande continua no nicho seguinte. Os livros têm as medidas e as cores de verdade. Grupo pequeno mostra as capas, grupo grande mostra as lombadas, e um botão troca. Trocar a ordem faz os livros voarem para os nichos novos. Nicho sem livro é jardim. A luz é a da hora do aparelho, e o relógio de sol da planta a muda. Tocar em um livro o põe na mão: gira, abre, mostra a folha de rosto. Cada livro lido acende uma estrela na cúpula, sem número nem aviso de meta.

Quem prefere, ou o aparelho que não desenha em três dimensões, usa as lombadas ou a lista. Nada existe só na sala. As referências estão em `docs/referencias.md`.

## O mosaico

Cada trilha tem um mosaico, sorteado pela identidade dela e sempre o mesmo. Cada passo é um pedaço do desenho. Ler assenta as pedras daquele pedaço, e o fundo toma a cor do livro; lido em parte deixa falhas; deixado entra em pedra sem cor e o desenho continua. A figura só se descobre lendo. O mosaico da trilha em curso aparece no fundo da água da sala. Em um passo em aberto, a pessoa pode pedir uma pista ("Azul, fino, em Sala, prateleira 2") e procurar na estante de verdade um livro esquecido. O que sustenta cada escolha está em `docs/trilha.md`.

## O menu

É uma cápsula de vidro azul, suspensa, com o realce que corre até a tela de agora. No celular fica embaixo: Estante, Trilhas, Aprendizados e Mais, que abre um painel com Arrumar e Ajustes; Adicionar é um botão redondo ao lado. No computador fica em cima e mostra tudo. Com um livro na mão, no celular, ela sai para dar lugar a ele. Os outros painéis (ordenar, mais ações) são da mesma matéria e do mesmo jeito: `suspenso(botao, painel)` em `js/ui.js`.

A ordem da estante fica atrás do botão Ordenar. O filtro mora no mesmo painel e, ligado, aparece ao lado do botão.

## Aprendizados

Cada tema é um caderno de capa marmorizada, com até oito perguntas na ordem em que uma prepara a outra. Uma pergunta tem a resposta em uma frase, a explicação em um parágrafo, a objeção mais forte onde há disputa de verdade, e a base: os livros, notas e páginas de onde ela vem. As respostas são da pessoa; o app nunca escreve uma.

A tela mostra também as perguntas dos livros que estão sendo lidos, as marcadas para rever e, em Das leituras, as frases guardadas nas trilhas, as respostas dadas no fim delas e as anotações dos livros. A busca procura em tudo. Terminar um passo da trilha convida às perguntas daquele livro, e a ficha do livro as lista.

As perguntas entram e saem no formato das notas do Obsidian da pessoa (`js/questoes.js`). O tema guarda, em resumos curtos, o que o Obsidian tinha da última vez (`cofre.visto`) e o que o app mandou para lá (`cofre.levado`). Com isso sabe qual lado mudou cada campo, junta sozinho e só pergunta quando os dois mudaram o mesmo texto. No Chrome e no Edge do computador, um botão acerta os dois lados direto na pasta.

## O Skoob

O Skoob não exporta e fechou a API pública em setembro de 2025. O arquivo sai de lá por uma extensão do Chrome ou por programas de terceiros, em CSV no formato do Goodreads ou em JSON. O app lê esse arquivo (`js/skoob.js`) e mostra o que muda antes de guardar. Livro que já está aqui recebe só o que faltava. Livro lido que não está na estante entra como leitura (`fora`), a não ser que a pessoa diga que o tem em casa: aparece em Aprendizados, pode ser base de uma resposta e acende a estrela na cúpula. O que ela ainda quer ler fica no Skoob. O app não pede senha nem fala com o Skoob.

## Contratos entre os módulos

Base (pronta; mude só se houver erro, e avise):

- `js/modelo.js`: `novoLivro`, `normalizarISBN`, `estimarEspessura`, `medidasDe`, `autorParaOrdenar`, `semAcento`, `STATUS`, `USOS`, `TEMAS_INICIAIS`.
- `js/dados.js`: `abrir`, `livros`, `livro`, `salvarLivro`, `salvarVarios`, `apagarLivro`, `biblioteca`, `salvarBiblioteca`, `preferencia`, `salvarPreferencia`, `aoMudar`, e para a sincronização `pendentes`, `marcarEnviados`, `mesclar`.
- `js/ui.js`: `h`, `aviso`, `abrirFolha`, `confirmar`, `campo`, `icone`, `suspenso`, `porCima` (o que o gesto de voltar fecha).
- `js/app.js`: navegação. Cada tela exporta `montar(el)` e devolve uma função que desmonta.

Cadastro:

- `js/busca.js`: `buscarPorISBN(isbn, {fetch})` devolve `{livro: dados parciais, fontes:[texto], falhas:[texto]}`, com `livro` null quando ninguém conhece o ISBN; `buscarPorTitulo(texto, {fetch})` devolve lista de dados parciais; `sugerirTema(assuntos, temas)`.
- `js/leitor.js`: `iniciarLeitor(el, aoLer)` devolve `{parar()}`. Chama `aoLer(isbn13)` uma vez por livro.
- `js/cor.js`: `corDominante(pixels)` pura; `corDaImagem(url ou File)` devolve '#rrggbb' ou null.
- `js/importar.js`: `lerLista(texto, {temas})` devolve `{livros:[dados parciais], ignoradas:[{linha, texto, motivo}]}`.
- `js/telas/adicionar.js` e `js/telas/ficha.js` (`abrirFicha(id)`, a ficha de edição do livro, usada por todas as telas).

Ordenação e estante:

- `js/ordenar.js`: `CRITERIOS` (lista de `{id, nome}`), `ordenar(livros, [principal, segundo], biblioteca)` devolve nova lista, `agrupar(livros, [principal, segundo], biblioteca)` devolve `[{id, rotulo, livros}]`.
- `js/epocas.js`: `anoDoAutor(nome, biblioteca)` devolve ano aproximado de nascimento ou null.
- `js/arrumar.js`: `planejar(livrosOrdenados, moveis, {folga})` devolve `{prateleiras:[{movelId, movelNome, indice, altura, largura, ocupado, livros:[id]}], semLugar:[{id, motivo}], deslocados:[id]}`.
- `js/telas/estante.js`, `js/telas/arrumar.js`.

Trilhas:

- `js/trilhas.js`: o modelo e a conta da cena, sem tela. `js/vitrine.js`: o que mostrar a quem monta.
- `js/dados.js`: `trilhas`, `trilha`, `mudarTrilha(id, fn)`. Toda mudança parte da trilha como está agora, em uma gravação só com o status do livro.
- `js/telas/trilhas.js` (todas, uma, olhar para trás), `js/telas/passo.js` (as folhas), `js/telas/tabua.js` (livros de pé e deitados, na sugestão e nos outros trechos).
- `js/atrio/mosaico.js`: `criarMosaico({aoTocar})` para as telas, `mosaicoDaVez(trilhas, livroDe)` para a sala, `repartir(pedras, n, semente)` pura. `js/atrio/figuras.js` é gerado por `ferramentas/mosaicos.cjs`.

Aprendizados:

- `js/questoes.js`: o modelo, `lerNotas(texto)`, `escreverNota(tema)`, `juntarArquivo(tema, lida, escolhas)`, `juntarQuestoes(base, minha, dela)`. Sem tela e sem armazenamento.
- `js/dados.js`: `questoes`, `tema`, `mudarTema(id, fn)`, `leituras()` (todos os livros, inclusive os de fora; `livros()` são só os da estante). `js/busca.js`: `livroDasBases(livros)`, `perguntasDoLivro(livroId, temas, achar)`.
- `js/telas/aprendizados.js` (tudo e um tema), `js/telas/pergunta.js` (as folhas e a conversa com o Obsidian), `js/telas/voz.js` (responder em voz alta). `js/arquivos.js`: baixar, compartilhar, gravar em uma pasta.

Sala:

- Só conta, sem tela: `js/atrio/planta.js` (`planta(grupos, jeito)`: nichos e o lugar de cada livro, em metros; `areasDosLivros`, `temLivros` e `prenderOlhar`: até onde a vista de perto pode ir).
- Desenho em duas dimensões: `js/atrio/encadernar.js` (capa, lombada, guarda, quarta capa, em centímetros), `js/atrio/emblemas.js` (`emblemaDe(livro)`, `emblemaDoNome(tema)`, a luneta e o fundo da água), `js/atrio/paginas.js`, `js/atrio/jardim.js`. `js/atrio/tracos.js` é gerado por `ferramentas/emblemas.cjs`. `js/atrio/letras.js` diz que letra usar em tela, e `js/atrio/sorteio.js` é o acaso com semente.
- Três dimensões: `js/atrio/cena.js` (câmera, gestos, laço), `js/atrio/arquitetura.js` (a malha), `js/atrio/glsl.js` (luz e materiais), `js/atrio/acervo.js` (todos os livros em um desenho só), `js/atrio/volume.js` (o livro na mão).
- `js/telas/atrio.js`: o que fica por cima da cena. A sala é montada uma vez e fica de uma tela para a outra.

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
11. O mesmo livro, ou a lista de temas e móveis, mudado em dois aparelhos: junta campo a campo a partir da última versão em comum. No mesmo campo, vale a mudança mais nova. Livro apagado em um aparelho some no outro.
12. Falha de rede na sincronização não perde nada: o que não foi confirmado continua pendente.
13. Texto vindo de base externa ou de lista importada nunca vira HTML, e na planilha nunca vira fórmula.
14. Passo tem vida própria. Livro apagado da estante continua como passo, com o nome guardado, a nota e as datas. Restaurar o livro religa o passo.
15. O mesmo livro pode estar em vários passos e trilhas. Na estante ordenada por trilha e no plano de arrumação ele aparece uma vez, na trilha aberta mais antiga.
16. A mesma trilha mudada em dois aparelhos se junta passo a passo e campo a campo. Passo posto no meio fica depois do mesmo vizinho. Passo mexido em um aparelho e tirado no outro fica; passo intocado e tirado sai.
17. Começar um passo põe o livro em leitura. Terminar o livro inteiro o marca como lido. Terminar só uma parte, parar ou deixar devolve o status anterior, a não ser que a pessoa o tenha mudado na ficha ou que outro passo ainda o leia. Mudar o status na ficha nunca muda o passo.
18. Só o nome da trilha é obrigatório. Qualquer passo pode começar, em qualquer ordem, sem aviso. Tirar, trocar, parar, terminar e apagar podem ser desfeitos.
19. Na cena, cada passo aparece exatamente uma vez, nenhum livro muda de tamanho quando um passo avança, nenhum de pé passa da borda ou cobre outro, e a pilha soma as espessuras.
20. Nas telas de trilha não aparece porcentagem, total de livros lidos ou páginas, contagem de dias, prazo nem elogio.
21. A situação de cada passo está escrita em texto (à espera, só para quem usa leitor de tela), e toda mudança de ordem se faz por botão.
22. Lista colada com coluna trilha vira passos na ordem da coluna de ordem, inclusive com livros que já estavam na estante. Repetir a mesma lista não duplica passo.
23. Cópia em JSON leva e traz as trilhas. Livro da cópia que não entra por ISBN repetido tem seus passos ligados ao livro daqui. Cópia antiga, com a trilha no livro, vira trilha com passos.
24. Trilha nunca conta como livro: não aparece na estante, na busca, na contagem, no plano nem no CSV de livros.
25. Na sala, cada livro aparece exatamente uma vez, no nicho do seu grupo, na ordem escolhida, sem cobrir outro, sem passar da largura do nicho e sem furar a prateleira de cima. Tocar nele acha ele.
26. Sem WebGL 2, ou se a placa de vídeo falhar, a estante volta às lombadas e tudo continua funcionando.
27. O que se faz na sala com o dedo se faz também com o teclado ou por botão. Com movimento reduzido nada voa, e o que mudou já aparece no lugar.
28. É sempre noite, na sala e no app inteiro, com uma tocha acesa em cada coluna. Nada muda com a hora. Com movimento reduzido, o fogo fica parado e aceso.
29. O código de barras da quarta capa é o do ISBN do livro, e a câmera do app o lê.
30. No mosaico, cada pedra é de um passo e nenhum passo fica sem pedra. A mesma trilha tem sempre a mesma figura e os mesmos pedaços, enquanto não mudar o número de passos.
31. Busca sem resultado não esvazia a sala: avisa e oferece mostrar todos.
32. Trazer uma nota e levar de volta sem mudar nada devolve o mesmo arquivo, byte a byte. Qualquer texto escrito no app vai e volta igual.
33. Trazer a mesma nota de novo não duplica nada. O que mudou só no Obsidian entra, o que mudou só no app fica. Se o mesmo texto mudou nos dois, o app pergunta qual fica, uma vez. Arquivo velho não desfaz o que foi escrito depois.
34. Pergunta que sumiu do arquivo só sai se a pessoa marcar. Linha sem lugar e texto que não cabe são avisados, nunca cortados em silêncio.
35. Tema de perguntas nunca conta como livro nem como trilha.
36. O mesmo tema mudado em dois aparelhos se junta pergunta a pergunta e campo a campo, mesmo quando a nota foi trazida nos dois antes de eles se conhecerem.
37. Em voz alta, a resposta não está na página antes do toque, e só entram perguntas já respondidas.
38. Livro apagado deixa a base com o nome. Corrigir o título do livro corrige a base, menos quando o nome é o de uma nota do Obsidian.
39. O app não escreve, não completa e não corrige resposta. Nas telas de aprendizados vale a regra 20: sem porcentagem, contagem de respondidas, dias, prazo nem elogio.
40. Aparelho com a versão antiga do app não recebe os temas, e o que ele devolver em branco não estraga os da planilha nem os dos outros. Depois de atualizar, ele os recebe inteiros.
41. O filtro ligado na estante está sempre à vista, e um toque o tira. Todo painel suspenso fecha com Escape e devolve o foco ao botão.
42. Livro lido fora da estante não conta como livro dela. Quando chega de verdade, por câmera, busca ou lista, é o mesmo livro e mantém nota, data e resenha. A versão antiga do app, que não conhece esses campos, não os apaga.
43. Trazer do Skoob só acrescenta: situação, nota, data, resenha ou dado que a pessoa já tenha aqui não muda. Trazer o mesmo arquivo de novo não faz nada, e a importação inteira pode ser desfeita.
44. A sala só chega perto de prateleira com livros, por toque, pinça ou roda. De perto, o olhar não passa do primeiro nem do último livro, nem das prateleiras usadas. Placa, prateleira vazia, jardim, água e teto não têm vista de perto. Dois toques fora de um livro afastam.
45. As setas dos nichos ficam no mesmo ponto da tela, qualquer que seja o nome entre elas. De perto, passam ao nicho vizinho sem se afastar, se ele tiver livros.
46. O nome do nicho abre a lista de todos, e escolher um vira a sala até ele. Quando o tema em que se está sai da sala, por busca ou outra ordem, ela vira para o primeiro nicho com livros.
47. Dois toques seguidos não selecionam texto em controle nenhum, e em um livro valem um só. O que se lê em parágrafo e o que se escreve continua podendo ser copiado.
48. Nenhuma arte é abstrata: capa, guarda, luneta, caderno e fundo da água mostram uma figura reconhecível. A do livro vem do título e, sem pista nele, do tema, e é sempre a mesma.
49. No celular, voltar fecha primeiro o que está por cima (folha, livro na mão, vista de perto) e só depois troca de tela. Folha com texto não guardado pergunta antes.

## Texto e visual

- Português do Brasil, frases curtas, tratamento por "você". Sem emoji, sem itálico, sem travessão, sem ponto do meio separando dados, sem maiúsculas em rótulo. A exceção são as inscrições na pedra e na faixa da sala.
- Sempre noite: azul lápis da cúpula, vermelho das inscrições, ouro à luz do fogo. Menu, painéis e botões por cima da cena são de vidro lápis, de cantos redondos. O vermelho marca o que está ativo ou se pode mudar; o ouro faz esse papel sobre o azul.
- Literata nos títulos, nas frases e nos livros, em dois cortes: `--fonte` para títulos, capas e lombadas, `--leitura` para o que se lê em parágrafo. Source Sans, com o nome Atrium Texto, nos controles e textos pequenos (`--texto`).
- O alto de cada tela é um pedaço da cúpula. Na sala, a cena é o conteúdo e por cima dela fica só o que se usa.
- Alvos de toque com 44 px ou mais, foco visível, contraste AA, `prefers-reduced-motion` respeitado. Funciona de 360 px a 1440 px sem rolagem lateral da página.
