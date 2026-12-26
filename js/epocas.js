// Ano aproximado de nascimento dos autores, para ordenar por época. Ano negativo é antes de Cristo.
import { semAcento } from './modelo.js';

/* Uma linha por autor: ano, nome e as outras formas em que ele aparece nas capas. Só entra data segura;
   nos antigos, vale a data aproximada de costume. Título (São, Padre), acento, pontuação, iniciais do
   meio e "Sobrenome, Nome" são tratados em `formas` e não precisam de linha própria. */
const TABELA = `
-750 Homero; Homer
-700 Hesíodo
-620 Esopo
-551 Confúcio
-544 Sun Tzu
-535 Heráclito; Heráclito de Éfeso
-525 Ésquilo
-496 Sófocles
-484 Heródoto
-480 Eurípides
-460 Tucídides
-460 Hipócrates
-446 Aristófanes
-430 Xenofonte
-428 Platão; Plato
-384 Aristóteles; Aristotle
-341 Epicuro
-106 Cícero; Marco Túlio Cícero
-100 Júlio César; Caio Júlio César
-99 Lucrécio; Tito Lucrécio Caro
-70 Virgílio; Públio Virgílio Maro
-65 Horácio; Quinto Horácio Flaco
-59 Tito Lívio
-43 Ovídio; Públio Ovídio Naso
-20 Fílon de Alexandria
-4 Sêneca; Lúcio Aneu Sêneca; Lucius Annaeus Seneca
35 Inácio de Antioquia
37 Flávio Josefo
46 Plutarco
50 Epicteto; Epictetus
56 Tácito
100 Justino de Roma; Justino Mártir; São Justino
121 Marco Aurélio; Marcus Aurelius
130 Irineu de Lyon; Ireneu de Lyon; Irineu de Lião; Ireneu de Lião; Santo Irineu; Santo Ireneu
150 Clemente de Alexandria
155 Tertuliano
185 Orígenes; Orígenes de Alexandria
205 Plotino
263 Eusébio de Cesareia
296 Atanásio; Atanásio de Alexandria; Athanasius
306 Efrém da Síria; Efrém, o Sírio; Efrém o Sírio
310 Hilário de Poitiers
313 Cirilo de Jerusalém
329 Gregório de Nazianzo; Gregório Nazianzeno
330 Basílio Magno; Basílio de Cesareia; São Basílio
335 Gregório de Nissa
340 Ambrósio de Milão; Santo Ambrósio
345 Evágrio Pôntico
347 João Crisóstomo; Crisóstomo
347 São Jerônimo; Jerônimo de Estridão
354 Agostinho; Agostinho de Hipona; Aurélio Agostinho; Augustine of Hippo; Augustine; Aurelius Augustinus
360 João Cassiano
376 Cirilo de Alexandria
400 Leão Magno
480 Boécio; Anicius Manlius Severinus Boethius; Boethius
480 São Bento; Bento de Núrsia
540 Gregório Magno
560 Isidoro de Sevilha
579 João Clímaco
580 Máximo, o Confessor; Máximo o Confessor; Máximo Confessor
673 Beda, o Venerável; Beda o Venerável; São Beda
675 João Damasceno
980 Avicena
1033 Anselmo de Cantuária; Santo Anselmo; Anselmo de Aosta
1079 Pedro Abelardo
1090 Bernardo de Claraval; São Bernardo
1096 Hugo de São Vítor
1098 Hildegarda de Bingen; Hildegard von Bingen
1126 Averróis
1138 Maimônides; Moisés Maimônides
1181 Francisco de Assis
1195 Antônio de Pádua; António de Lisboa; Antônio de Lisboa
1200 Alberto Magno
1207 Rumi; Jalal ad-Din Rumi
1221 Boaventura; Boaventura de Bagnoregio
1225 Tomás de Aquino; Thomas Aquinas; Tomás Aquino; Santo Tomás
1232 Ramon Llull; Raimundo Lúlio
1260 Mestre Eckhart; Meister Eckhart; Eckhart
1265 Dante Alighieri; Dante
1266 João Duns Scotus; Duns Scotus; João Duns Escoto; Duns Escoto
1287 Guilherme de Ockham
1296 Gregório Palamas
1304 Francesco Petrarca; Petrarca
1313 Giovanni Boccaccio; Boccaccio
1343 Juliana de Norwich
1343 Geoffrey Chaucer
1347 Catarina de Sena; Catarina de Siena
1380 Tomás de Kempis; Thomas à Kempis; Tomás Kempis
1401 Nicolau de Cusa
1463 Giovanni Pico della Mirandola; Pico della Mirandola
1466 Erasmo de Roterdã; Erasmo; Erasmo de Rotterdam
1469 Nicolau Maquiavel; Maquiavel; Niccolò Machiavelli; Nicolò Machiavelli
1473 Nicolau Copérnico
1478 Thomas More; Tomás More; Thomas Morus; Tomás Moro
1483 Martinho Lutero; Lutero; Martin Luther
1491 Inácio de Loyola
1509 João Calvino; Calvino, João
1515 Teresa de Ávila; Teresa de Jesus; Teresa d'Ávila
1524 Luís de Camões; Luís Vaz de Camões; Camões
1533 Michel de Montaigne; Montaigne
1542 João da Cruz; Juan de la Cruz; John of the Cross
1547 Miguel de Cervantes; Miguel de Cervantes Saavedra; Cervantes
1561 Francis Bacon
1564 Galileu Galilei; Galileu
1564 William Shakespeare; Shakespeare
1567 Francisco de Sales
1588 Thomas Hobbes; Hobbes
1596 René Descartes; Descartes
1601 Baltasar Gracián
1608 Antônio Vieira; António Vieira
1608 John Milton
1622 Molière
1623 Blaise Pascal; Pascal
1632 Baruch Spinoza; Baruch de Espinosa; Bento de Espinosa; Benedictus de Spinoza; Espinosa; Spinoza
1632 John Locke
1646 Gottfried Wilhelm Leibniz; Leibniz; G. W. Leibniz
1660 Daniel Defoe
1667 Jonathan Swift
1668 Giambattista Vico
1689 Montesquieu; Charles de Montesquieu
1694 Voltaire
1696 Afonso Maria de Ligório; Afonso de Ligório
1711 David Hume
1712 Jean-Jacques Rousseau; Rousseau
1713 Denis Diderot
1723 Adam Smith
1724 Immanuel Kant; Emmanuel Kant; Kant
1729 Edmund Burke
1749 Johann Wolfgang von Goethe; Johann Wolfgang Goethe; Goethe; J. W. Goethe; J. W. von Goethe
1755 Jean Anthelme Brillat-Savarin; Brillat-Savarin
1759 Friedrich Schiller
1762 Johann Gottlieb Fichte
1768 François-René de Chateaubriand; Chateaubriand
1768 Friedrich Schleiermacher
1770 Georg Wilhelm Friedrich Hegel; G. W. F. Hegel; Hegel
1770 Friedrich Hölderlin
1775 Jane Austen
1783 Stendhal
1788 Arthur Schopenhauer; Schopenhauer
1799 Honoré de Balzac; Balzac
1799 Aleksandr Púchkin; Alexandre Puchkin; Alexander Pushkin
1801 John Henry Newman
1802 Victor Hugo
1802 Alexandre Dumas
1805 Alexis de Tocqueville; Tocqueville
1805 Hans Christian Andersen
1806 John Stuart Mill
1809 Edgar Allan Poe
1809 Charles Darwin
1809 Nikolai Gógol; Nicolai Gógol; Gógol
1812 Charles Dickens
1813 Søren Kierkegaard; Sören Kierkegaard; Soren Kierkegaard; Søren Aabye Kierkegaard; Kierkegaard
1816 Charlotte Brontë
1817 Henry David Thoreau
1818 Karl Marx
1818 Emily Brontë
1818 Ivan Turguêniev; Ivan Turgueniev
1819 Herman Melville
1821 Fiódor Dostoiévski; Fiodor Dostoiévski; Fyodor Dostoevsky; Fyodor Dostoyevsky; Fiódor Mikhailovich Dostoiévski; Dostoiévski; Dostoevsky; Dostoyevsky
1821 Gustave Flaubert; Flaubert
1821 Charles Baudelaire; Baudelaire
1823 Gonçalves Dias; Antônio Gonçalves Dias
1825 Camilo Castelo Branco
1828 Liev Tolstói; Leon Tolstói; Lev Tolstói; Leo Tolstoy; Liev Nikoláievitch Tolstói; Tolstói; Tolstoy
1828 Júlio Verne; Jules Verne
1829 José de Alencar
1832 Lewis Carroll
1833 Wilhelm Dilthey
1835 Mark Twain
1839 Machado de Assis; Joaquim Maria Machado de Assis; J. M. Machado de Assis
1840 Émile Zola
1842 William James
1844 Friedrich Nietzsche; Friedrich Wilhelm Nietzsche; Nietzsche
1845 Eça de Queirós; Eça de Queiroz; José Maria Eça de Queirós
1846 Auguste Escoffier
1847 Castro Alves
1849 Joaquim Nabuco
1849 Rui Barbosa; Ruy Barbosa
1850 Robert Louis Stevenson
1853 Vladimir Soloviov; Vladimir Solovyov
1854 Oscar Wilde
1856 Sigmund Freud; Freud
1856 Frederick Winslow Taylor; Frederick Taylor
1857 Joseph Conrad
1857 Aluísio Azevedo
1859 Edmund Husserl; Husserl
1859 Henri Bergson; Bergson
1859 Arthur Conan Doyle
1860 Anton Tchékhov; Anton Tchekhov; Anton Chekhov; Tchékhov
1861 Rabindranath Tagore
1863 Antonin-Dalmace Sertillanges; A.-D. Sertillanges; Antonin Sertillanges; A. G. Sertillanges; Sertillanges
1864 Miguel de Unamuno; Unamuno
1864 Max Weber
1865 Olavo Bilac
1865 William Butler Yeats; W. B. Yeats
1866 Euclides da Cunha
1867 Luigi Pirandello
1869 Mahatma Gandhi; Gandhi
1871 Marcel Proust; Proust
1873 Teresa de Lisieux; Teresinha do Menino Jesus; Teresa do Menino Jesus; Santa Teresinha; Teresinha de Lisieux; Thérèse de Lisieux
1874 Gilbert Keith Chesterton; G. K. Chesterton; Chesterton
1874 Max Scheler
1874 Nikolai Berdiaev; Nicolai Berdiaev; Nikolai Berdyaev; Nicolas Berdiaeff
1875 Carl Gustav Jung; C. G. Jung; Carl Jung; Jung
1875 Rainer Maria Rilke; Rilke
1875 Thomas Mann
1877 Hermann Hesse
1878 Martin Buber
1879 Albert Einstein
1881 Lima Barreto; Afonso Henriques de Lima Barreto
1881 Pierre Teilhard de Chardin; Teilhard de Chardin
1882 Monteiro Lobato; José Bento Monteiro Lobato
1882 Virginia Woolf
1882 James Joyce
1882 Jacques Maritain; Maritain
1882 Pavel Florensky; Pável Floriênski
1883 José Ortega y Gasset; Ortega y Gasset
1883 Franz Kafka; Kafka
1883 Karl Jaspers
1883 Khalil Gibran; Gibran Khalil Gibran; Kahlil Gibran
1884 Augusto dos Anjos
1884 Étienne Gilson
1884 Gaston Bachelard; Bachelard
1885 Romano Guardini
1886 Manuel Bandeira
1886 Karl Barth
1886 Paul Tillich
1888 Fernando Pessoa
1888 Thomas Stearns Eliot; T. S. Eliot
1888 Georges Bernanos
1888 Dale Carnegie
1889 Ludwig Wittgenstein; Wittgenstein
1889 Martin Heidegger; Heidegger
1889 Gabriel Marcel
1889 Dietrich von Hildebrand
1889 Cora Coralina
1890 Agatha Christie
1891 Edith Stein; Teresa Benedita da Cruz
1892 John Ronald Reuel Tolkien; J. R. R. Tolkien; Tolkien
1892 Graciliano Ramos
1892 Walter Benjamin
1892 Helmuth Plessner
1893 Mário de Andrade
1893 Jorge de Lima
1893 Alceu Amoroso Lima; Tristão de Athayde
1894 Aldous Huxley
1895 Fulton J. Sheen; Fulton Sheen
1896 Henri de Lubac
1896 Gustavo Corção
1898 Clive Staples Lewis; C. S. Lewis
1898 Luís da Câmara Cascudo; Câmara Cascudo
1898 Federico García Lorca
1898 Xavier Zubiri
1899 Jorge Luis Borges; Borges
1899 Ernest Hemingway; Hemingway
1899 Vladimir Nabokov
1900 Antoine de Saint-Exupéry; Saint-Exupéry
1900 Gilberto Freyre
1900 Hans-Georg Gadamer; Gadamer
1900 Erich Fromm
1901 Eric Voegelin
1901 José Lins do Rego
1901 Cecília Meireles
1902 Josemaría Escrivá; Josemaría Escrivá de Balaguer; Josemaria Escrivá
1902 Mortimer Adler; Mortimer Jerome Adler
1902 Carlos Drummond de Andrade; Drummond
1902 Sérgio Buarque de Holanda
1902 Karl Popper
1903 George Orwell; Orwell
1903 Vladimir Lossky
1904 Josef Pieper
1904 Karl Rahner
1904 Arnold Gehlen
1905 Viktor Frankl; Viktor Emil Frankl; Victor Frankl; Frankl
1905 Jean-Paul Sartre; Sartre
1905 Hans Urs von Balthasar; Balthasar
1905 Érico Veríssimo; Erico Verissimo
1905 Emmanuel Mounier
1906 Hannah Arendt
1906 Emmanuel Levinas; Emmanuel Lévinas
1906 Dietrich Bonhoeffer
1906 Mario Quintana; Mário Quintana
1906 Samuel Beckett
1907 Mircea Eliade
1907 Mário Ferreira dos Santos
1908 João Guimarães Rosa; Guimarães Rosa; J. Guimarães Rosa
1908 Simone de Beauvoir
1908 Maurice Merleau-Ponty; Merleau-Ponty
1908 Claude Lévi-Strauss
1909 Simone Weil
1909 Peter Drucker; Peter Ferdinand Drucker; Drucker
1910 Rachel de Queiroz
1910 Teresa de Calcutá; Madre Teresa de Calcutá; Madre Teresa
1911 Emil Cioran; E. M. Cioran; Cioran
1912 Jorge Amado
1912 Nelson Rodrigues
1913 Albert Camus; Camus
1913 Vinicius de Moraes; Vinícius de Moraes
1913 Rubem Braga
1913 Paul Ricoeur; Paul Ricœur; Ricoeur
1914 Julio Cortázar
1914 Octavio Paz
1914 Julián Marías
1915 Thomas Merton; Merton
1916 Manoel de Barros
1918 Aleksandr Soljenítsin; Alexander Soljenítsin
1919 Primo Levi
1920 Clarice Lispector
1920 João Cabral de Melo Neto
1920 João Paulo II; Karol Wojtyla
1920 Celso Furtado
1921 Olivier Clément
1921 Paulo Freire
1921 Alexander Schmemann; Alexandre Schmemann
1921 John Stott
1921 Henrique Cláudio de Lima Vaz; Henrique C. de Lima Vaz; Henrique de Lima Vaz
1922 José Saramago; Saramago
1922 Darcy Ribeiro
1922 Luigi Giussani
1922 Thomas Kuhn
1923 Italo Calvino
1923 René Girard
1923 Fernando Sabino
1925 Zygmunt Bauman; Bauman
1926 Michel Foucault; Foucault
1926 Harper Lee
1926 Battista Mondin
1927 Ariano Suassuna
1927 Gabriel García Márquez
1927 Bento XVI; Joseph Ratzinger
1928 Elie Wiesel
1928 Jean Vanier
1929 Milan Kundera
1929 Alasdair MacIntyre
1929 Jürgen Habermas
1930 Hilda Hilst
1930 Ferreira Gullar
1931 Philip Kotler
1932 Henri Nouwen
1932 Umberto Eco
1932 Stephen Covey
1933 Rubem Alves
1933 Oliver Sacks
1934 Daniel Kahneman
1934 Kallistos Ware
1935 Adélia Prado
1935 Raduan Nassar
1936 Papa Francisco; Jorge Mario Bergoglio
1936 Mario Vargas Llosa
1936 Luis Fernando Verissimo
1938 Leonardo Boff
1941 João Ubaldo Ribeiro
1942 Isabel Allende
1944 Roger Scruton
1945 Anselm Grün
1945 Robert Sarah
1946 Daniel Goleman
1946 Conceição Evaristo
1947 Paulo Coelho
1947 Olavo de Carvalho
1947 Michael Porter
1947 Stephen King
1947 Jacques Philippe
1948 Tomáš Halík
1949 Haruki Murakami
1950 Jean-Yves Leloup
1950 Rowan Williams
1952 Milton Hatoum
1954 Mario Sergio Cortella
1954 Kazuo Ishiguro
1955 Mia Couto
1956 Anthony Bourdain
1958 Danny Meyer
1958 Jim Collins
1959 Byung-Chul Han
1960 Nassim Nicholas Taleb; Nassim Taleb
1962 Jordan Peterson
1963 Leandro Karnal
1965 José Tolentino Mendonça; Tolentino Mendonça
1965 Patrick Lencioni
1965 J. K. Rowling
1969 Alain de Botton
1973 Simon Sinek
1976 Yuval Noah Harari
1977 Chimamanda Ngozi Adichie
1979 Itamar Vieira Junior
`;

const SANTOS = new Set(['sao', 'santo', 'santa', 'sto', 'sta', 's', 'san', 'saint', 'st']);
const TITULOS = new Set(['sao', 'padre', 'pe', 'frei', 'dom', 'd', 'papa', 'cardeal', 'bispo', 'beato', 'beata', 'madre', 'irma', 'irmao', 'dr', 'dra', 'prof']);
const ORDENS = new Set(['osb', 'sj', 'op', 'ofm', 'ocd', 'sdb']);

/** O nome em letras simples: "Aquino, Sto. Tomás de" vira "sao tomas de aquino", "G.K." vira "gk". */
function chave(nome) {
  let s = semAcento(nome).replace(/ø/g, 'o').replace(/\([^)]*\)/g, ' ');
  // a sigla da ordem religiosa não faz parte do nome: "Anselm Grün, O.S.B."
  const partes = s.split(',').map(p => p.trim()).filter((p, i) => i === 0 || !ORDENS.has(p.replace(/[.\s]/g, '')));
  s = partes.join(' ');
  // "Máximo, o Confessor" não é sobrenome e nome
  if (partes.length === 2 && partes[1] && !partes[1].startsWith('o ')) s = partes[1] + ' ' + partes[0];
  const p = s.replace(/['’`´]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (p.length > 1 && SANTOS.has(p[0]) && p[1].length > 1) p[0] = 'sao';
  return p;
}
const juntar = p => {
  const s = p.join(' ').replace(/\b(\p{L})(?: (\p{L})\b)+/gu, m => m.replace(/ /g, ''));
  const q = s.split(' ');
  if (q.length > 1 && ORDENS.has(q[0])) q.shift();
  if (q.length > 1 && ORDENS.has(q.at(-1))) q.pop();
  return q.join(' ');
};

/** As formas aceitas de um nome, da mais fiel para a mais solta. Todas exigem o nome inteiro. */
function formas(nome) {
  const p = chave(nome);
  if (!p.length) return [];
  const semTitulo = p.slice(p.length > 1 && TITULOS.has(p[0]) ? 1 : 0);
  const semMeio = semTitulo.length > 2 && semTitulo[0].length > 1 ? semTitulo.filter((x, i) => i === 0 || x.length > 1) : semTitulo;
  return [...new Set([juntar(p), juntar(semTitulo), juntar(semMeio)])];
}

const ANOS = new Map();
for (const linha of TABELA.trim().split('\n')) {
  const corte = linha.indexOf(' '), ano = Number(linha.slice(0, corte));
  for (const nome of linha.slice(corte + 1).split(';')) ANOS.set(juntar(chave(nome)), ano);
}
export const AUTORES_CONHECIDOS = TABELA.trim().split('\n').length;

const anoValido = v => { const n = v === '' || v == null ? NaN : Number(v); return Number.isFinite(n) ? n : null; };

/** Ano aproximado de nascimento, ou null. A data posta pela pessoa em `biblioteca.epocas` vence a tabela. */
export function anoDoAutor(nome, biblioteca) {
  const f = formas(nome);
  if (!f.length) return null;
  for (const [autor, ano] of Object.entries(biblioteca?.epocas || {})) {
    if (juntar(chave(autor)) === f[0] && anoValido(ano) !== null) return anoValido(ano);
  }
  for (const x of f) if (ANOS.has(x)) return ANOS.get(x);
  return null;
}

/** `{ano, autor}` do primeiro autor com data conhecida, ou null. */
export function anoDoLivro(livro, biblioteca) {
  for (const autor of livro.autores || []) {
    const ano = anoDoAutor(autor, biblioteca);
    if (ano !== null) return { ano, autor };
  }
  return null;
}
