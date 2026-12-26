# Ligar o Atrium a uma planilha

A planilha guarda os livros e deixa o celular e o computador iguais. Ela fica na sua conta do Google, não custa nada e você monta uma vez só. Reserve uns 10 minutos, no computador.

O Google muda o nome dos botões de vez em quando. Onde isso é comum, o texto diz o que procurar.

## 1. Criar a planilha

1. Abra https://sheets.new com a sua conta do Google.
2. Dê o nome que quiser, como "Atrium".

## 2. Colar o servidor

1. Na planilha, abra o menu Extensões > Apps Script. Abre uma aba nova com um editor.
2. Apague o que estiver escrito ali.
3. Abra o arquivo `Codigo.gs` desta pasta, copie tudo e cole no editor.
4. Salve com Ctrl+S (no Mac, Cmd+S).

## 3. Executar e autorizar

1. No alto do editor há uma lista com nomes de funções. Escolha `configurar` e clique em Executar.
2. O Google pede autorização. Clique em Revisar permissões e escolha a sua conta.
3. Aparece um aviso de que o app não foi verificado. É o esperado: o app é seu e só você o usa. Procure Avançado (ou Detalhes avançados) e depois Acessar o projeto, com o aviso "não seguro" ao lado.
4. Clique em Permitir. Se aparecerem caixas para marcar, marque todas.
5. Volte à planilha. Ela agora tem as abas "Livros" e "Bibliotecas".

O registro do editor mostra uma chave. Não precisa copiar: o link do passo 5 vem com outra.

## 4. Publicar

1. No editor, clique em Implantar > Nova implantação.
2. Na engrenagem ao lado de "Selecione o tipo", escolha App da Web.
3. Em Executar como, escolha Eu.
4. Em Quem pode acessar, escolha Qualquer pessoa. Não serve "Qualquer pessoa com uma Conta do Google".
5. Clique em Implantar e copie o endereço de App da Web. Ele termina em `/exec`.

"Qualquer pessoa" é seguro aqui porque o servidor só responde a quem manda a chave: sem ela, ele não mostra nem muda nada.

## 5. Pegar o link de conexão

1. Volte à planilha e recarregue a página. Um menu chamado Atrium aparece no alto, depois de Ajuda. Pode demorar alguns segundos.
2. Abra Atrium > Link de conexão.
3. Cole o endereço que você copiou no passo 4 e, na pergunta seguinte, o endereço em que você abre o Atrium.
4. Uma janela mostra o link. Copie e abra neste computador. O Atrium pergunta se pode conectar.

O link aparece uma vez só, porque a planilha guarda apenas um resumo da chave.

## 6. Ligar o celular

1. No computador, abra o Atrium em Ajustes > Conectar outro aparelho.
2. Aponte a câmera do celular para o código que aparece e toque no endereço.

No iPhone, faça assim: abra o Atrium no Safari, toque em Compartilhar > Adicionar à Tela de Início e abra pelo ícone novo. Mande o link para você mesmo e cole em Ajustes > Conectar. O app da tela inicial guarda os dados separado do Safari, então conectar um não conecta o outro.

## O que saber sobre a planilha

- Ela é para ler, ordenar e imprimir. O que você mudar nela à mão não volta para o app. O que vale é a última coluna, "dados", e ela não deve ser editada.
- Cada trilha de leitura ocupa uma linha entre os livros, com "Trilha:" no título e os passos por extenso.
- Livro apagado no app aparece riscado. A linha fica ali para os outros aparelhos saberem que ele foi apagado.
- Se alguém apagou linhas ou estragou algo, abra o Atrium em Ajustes > Mais opções > Conferir tudo de novo. O que o aparelho tem e a planilha não tem sobe outra vez.

## Se a chave cair em mãos erradas

Na planilha, abra Atrium > Trocar a chave. A antiga para de funcionar na hora. Depois abra o link novo em cada aparelho. Nenhum livro se perde.

## Atualizar o servidor sem mudar o endereço

Quando `Codigo.gs` mudar no projeto:

1. No editor do Apps Script, troque todo o código pelo novo e salve.
2. Clique em Implantar > Gerenciar implantações.
3. Selecione a implantação que já existe e clique no lápis (Editar).
4. Em Versão, escolha Nova versão e clique em Implantar.

O endereço continua o mesmo e os aparelhos não percebem. Se você usar Nova implantação em vez disso, o endereço muda e será preciso conectar tudo de novo.

## Se algo não funcionar

| O que aparece no Atrium | O que fazer |
|---|---|
| Não consegui falar com a planilha | Confira a internet. Se está boa, refaça o passo 4 e veja se Quem pode acessar está em Qualquer pessoa. |
| O endereço respondeu, mas não é o servidor do Atrium | O mesmo: em geral é a opção que pede conta do Google. |
| A planilha não aceitou a chave | Ela foi trocada. Abra o link novo neste aparelho. |
| A planilha ainda não está pronta | Na planilha, use Atrium > Configurar. |
| O servidor encontrou um problema | No editor do Apps Script, abra Execuções, no menu da esquerda, e veja a mensagem da linha que falhou. |

Conta de empresa pode bloquear a opção Qualquer pessoa. Nesse caso, crie a planilha em uma conta pessoal.
