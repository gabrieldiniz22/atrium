# De onde vem o visual do Atrium

O Atrium é um lugar: uma sala redonda, aberta para o céu, com um jardim em volta e os livros em nichos. Este documento diz que referência entrou, o que veio dela e o que ficou de fora. Nada foi copiado: nenhuma imagem, texto, marca ou código desses sites está aqui. Tudo o que se vê na sala é calculado pelo próprio app.

## Sites e experiências interativas

As descrições vêm de artigos e estudos de caso; os sites em si não foram abertos durante o trabalho.

| Referência | O que ela faz bem | O que veio para o Atrium |
|---|---|---|
| [Stripe Press](https://www.designrush.com/best-designs/websites/stripe-press-website-design) (EUA) | O livro é um objeto em três dimensões: sai da estante, vem para a frente e se abre | O livro na mão: sai do nicho, gira com o dedo, abre, mostra a guarda, a folha de rosto e a quarta capa |
| [WebGL Bookcase, do Google](https://developers.googleblog.com/designing-an-infinite-digital-bookcase/) (2011) | Estante que se percorre girando, com um botão por assunto que leva a câmera até lá | A sala gira, e a planta redonda leva direto a um nicho |
| [Closer to Johannes Vermeer, do Rijksmuseum](https://q42.nl/en/work/johannes-vermeer) (Holanda, dois prêmios Webby em 2023) | Andar livre, chegar muito perto, aprender sem manual | Dois tempos só: longe, para ver o conjunto; perto, para ler as lombadas |
| [Lando Norris e Messenger, Sites do Ano de 2025 no Awwwards](https://digitalstrategyforce.com/journal/why-are-immersive-experiences-dominating-the-2026-awwwards/) | Mundo em três dimensões que cabe no navegador; no Messenger, nota alta em desempenho | O limite de peso: a sala inteira em sete desenhos por quadro, com qualidade que se ajusta ao aparelho |
| [197 Historias Ilustradas](https://tympanus.net/codrops/2026/12/21/197-historias-ilustradas/) (Uruguai) | Cada retrato tem endereço e nome em texto de verdade; imagem nítida só para o que está perto | A folha nítida só com os livros próximos; nome, busca e lista sempre em texto |
| [MyShelves](https://discourse.threejs.org/t/myshelves-a-first-person-library-you-build-book-by-book/93870) e [Interactive 3D bookshop](https://discourse.threejs.org/t/interactive-3d-bookshop-experience/92446) | Livro na espessura real, código de barras feito a partir do ISBN | As medidas de verdade e a quarta capa com o código de barras, que a câmera do app lê |

O que ficou de fora de propósito: andar em primeira pessoa (cansa no celular), tela de abertura, som, texto que entra rolando.

## Arte e lugares

| Referência | O que veio |
|---|---|
| [Mausoléu de Gala Placídia, em Ravena](https://en.wikipedia.org/wiki/Mausoleum_of_Galla_Placidia), século V | A cúpula de mosaico azul com estrelas de ouro. Aqui, cada livro lido acende uma |
| [Jardim pintado da vila de Lívia](https://www.finestresullarte.info/en/works-and-artists/a-garden-in-a-first-century-b-c-e-room-the-viridarium-of-livia-at-the-national-roman-museum), hoje no Museu Nacional Romano | Os nichos sem livros são um jardim, que abre espaço conforme a biblioteca cresce |
| [Vermelho nas inscrições, em Plínio, História natural 33.122](https://sarahemilybond.com/2021/05/12/a-red-letter-way-color-writing-and-reading-in-antiquity-and-the-middle-ages/) | O nome do tema gravado na pedra e pintado de vermelho; o vermelho alternado com azul nos números da trilha |
| [Cícero a Varrão, Epistulae ad Familiares 9.4](https://wist.info/cicero-marcus-tullius/43635/), 46 a.C. | A frase em volta da sala: "Si hortum in bibliotheca habes, deerit nihil", se tens um jardim na biblioteca, nada faltará |
| Panteão de Roma | O óculo, por onde o luar cai na água |
| [Mosaicos com golfinho e âncora, em Delos](https://historica.unibo.it/handle/20.500.14008/28248) | O fundo da água quando ainda não há trilha: golfinhos em roda e uma âncora no meio |

## A noite e as tochas

- **Quente contra frio**: a luz principal é a do fogo, alaranjada, e a sombra puxa para o azul do luar. É a receita de [um artista da Arkane Studios para o Creative Bloq](https://www.creativebloq.com/3d/how-to-create-an-atmospheric-painterly-environment-in-unreal-engine) e a que a Unity mostra em [ambientes com pouco recurso](https://unity.com/en/blog/how-to-create-atmospheric-environments-on-a-budget).
- **A luz conta de onde vem**: cada tocha faz a sombra da tábua e do batente dentro do nicho, e o ouro e os dorsos devolvem o brilho das duas tochas mais próximas.
- **O fogo treme, a sala não**: a posição e a força de cada chama variam um pouco, cada uma no seu tempo. Com movimento reduzido, ficam paradas.

## Os controles

- **Setas em lugar fixo**: as [diretrizes de usabilidade do governo dos Estados Unidos, item 7:2](https://webarchive.library.unt.edu/web/20090117030743/http:/www.usability.gov/pdfs/chapter7.pdf), pedem os elementos de navegação agrupados e sempre no mesmo lugar. Quem passa de nicho em nicho não precisa procurar o botão de novo.
- **Os controles junto do conteúdo e à vista**, como pede o [Nielsen Norman Group para carrosséis](https://www.nngroup.com/articles/designing-effective-carousels/).
- **O nome que abre a lista** é o menu suspenso da Apple: o rótulo diz onde se está e leva a qualquer outro lugar em dois toques.

## Como as peças são feitas

- **Mosaico da trilha**: as pedras se ajeitam seguindo os contornos, pelo método de [Hausner, 2001](https://history.siggraph.org/?p=116956). As figuras foram desenhadas para o app em `ferramentas/mosaicos.cjs`.
- **Capa**: quando a base não tem foto, o app encaderna, com uma figura tirada do título ou do tema: estampada em todo o pano, grande em uma moldura, gravada no mesmo tom, ao pé de um título grande ou em meia encadernação de couro. O modelo são os [Clothbound Classics da Penguin](https://www.penguin.co.uk/discover/articles/clothbound-classics-kate-middleton-coralie-bickford-smith), de Coralie Bickford-Smith: pano, no máximo duas cores, ouro e um motivo tirado do livro. Nenhum desenho dela está aqui; as figuras são do [Game-icons.net](https://game-icons.net).

## A letra

- [Literata](https://type-together.com/literata-book), da TypeTogether, foi encomendada pelo Google para o Play Livros, para se ler um romance inteiro em qualquer tela. Fica nos títulos, nos livros e no que se lê em parágrafo.
- [Source Sans](https://www.adobe.com/products/type/font-information/source-sans-pro-readme.html), de Paul D. Hunt, foi a primeira letra aberta da Adobe, pensada para interfaces. Fica nos botões, rótulos e textos pequenos.

Antes delas o app usou Junicode e Ysabeau, trocadas porque a primeira tinha cara de manuscrito e a segunda era fina demais nos botões.
