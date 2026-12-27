// A figura de cada livro e de cada tema: um desenho de verdade, gravado a ouro, tirado do que o livro é.
// Primeiro pelo título, como nas capas de pano da Penguin; sem pista no título, pelo tema.
import { semAcento } from '../modelo.js';
import { sorteio } from './sorteio.js';
import { TRACOS } from './tracos.js';

// a primeira linha que casar com o título ganha; as palavras valem do começo, sem acento
const DO_TITULO = [
  ['mounted-knight', 'quixote cavaleir cavalaria cruzad'], ['trojan-horse', 'troia iliada homero'], ['trireme', 'odisseia ulisses eneida argonaut'],
  ['whale-tail', 'baleia moby'], ['caravel', 'lusiadas navio navega caravela descobriment naufrag'], ['raven', 'corvo assassin crime misteri detetive terror dracula'],
  ['horse-head', 'sertao sertoes vereda vaqueiro cavalo cavalos'], ['sun', 'seca secas caatinga sol verao'], ['castle', 'castelo fortaleza'], ['windmill', 'moinho'], ['lighthouse', 'farol'], ['village', 'casa aldeia vila cidade cidades cortico'],
  ['greek-temple', 'republica politica leis democracia estado grecia'], ['ionic-column', 'etica virtude virtudes nicomaco classic'], ['laurels', 'gloria heroi herois estoic'],
  ['byzantin-temple', 'suma teologi igreja concilio dogm catecism encicl'], ['jeweled-chalice', 'graal missa eucaristi sacrament'], ['sheep', 'pastor evangelh cristo jesus cordeiro'],
  ['peace-dove', 'espirito paz oracao alma santidade contempla'], ['candlebright', 'confiss coracao fogo chama amor deus'], ['open-book', 'biblia salmos livro livros leitura ler'],
  ['queen-crown', 'rei reis rainha principe imperio reino'], ['spartan-helmet', 'guerra batalha soldad esparta exercito estrategi'], ['eagle-emblem', 'roma roman cesar'],
  ['scales', 'justica direito lei castigo processo julgamento economia riqueza'], ['compass', 'caminho metodo viagem viagens bussola lider lideranca rumo'], ['astrolabe', 'cosmos universo ciencia astro fisica einstein'],
  ['owl', 'sabedoria filosof pensar pensamento razao intelectual socrates metafisica'], ['hourglass', 'tempo memoria memorias morte postum historia seculo'], ['skeleton-key', 'chave segredo codigo psican inconscient'], ['oak', 'raizes raiz arvore floresta natureza vida'],
  ['rose', 'rosa flor flores paixao romance'], ['fruit-tree', 'jardim paraiso genesis eden pomar'], ['olive', 'medita oliveira serenidade'], ['palm-tree', 'praia tropic nordeste bahia alagoas'],
  ['grapes', 'vinho vinhos uva uvas adega'], ['wheat', 'trigo terra colheita'], ['bread', 'pao paes padaria'], ['knife-fork', 'gosto gastronom restaurante mesa comer sabor'], ['cooking-pot', 'cozinha receita receitas culinaria'], ['open-gate', 'hospitalidade porta hospede acolh'], ['honeypot', 'mel doce doces'],
  ['drama-masks', 'comedia tragedia teatro auto hamlet macbeth shakespeare'], ['lyre', 'poesia poema poemas canto cantos orfeu musica'], ['quill-ink', 'carta cartas escrev escrita ensaio ensaios lucilio'],
  ['magic-lamp', 'noites lampada'], ['mountains', 'montanha montanhas alpes everest'], ['dolphin', 'mar oceano mares'], ['double-fish', 'peixe pesca'], ['lion', 'leao coragem'], ['fox', 'raposa fabula fabulas'], ['elephant', 'elefante africa india'], ['camel', 'deserto oriente arabe arabia'],
  ['bee', 'gestor gerente eficaz trabalho habito habitos produtiv'], ['ringing-bell', 'sino sinos'], ['griffin-symbol', 'dragao dragoes lenda lendas mito mitos mitologi hobbit aneis'], ['well', 'poco fonte agua aguas'], ['torch', 'liberdade luz iluminis'],
].map(([figura, palavras]) => [figura, palavras.split(' ').map(semAcento)]);

const DO_TEMA = [
  ['filosof antropolog etica', 'owl greek-temple ionic-column olive torch laurels hourglass'], ['teolog espirit religi biblia fe igreja', 'byzantin-temple peace-dove candlebright sheep jeweled-chalice fruit-tree double-fish wheat church'],
  ['literat romance ficcao conto poesia', 'quill-ink rose raven caravel lighthouse fox lyre deer windmill'], ['historia brasil', 'amphora caravel spartan-helmet castle village eagle-emblem'], ['biograf', 'queen-crown horse-head oak mountains anchor'],
  ['psicolog', 'skeleton-key octopus snail heron open-gate'], ['sociedad politic direito', 'scales greek-temple village stone-bridge'], ['gest negoci lideranc empres marketing econom financ', 'bee compass stone-bridge scales skeleton-key anchor oak'],
  ['gastronom hospital vinho cozinha culinar bebida', 'grapes knife-fork wheat bread olive cooking-pot open-gate honeypot'], ['arte musica arquitet design fotograf', 'lyre violin ionic-column swan drama-masks'], ['cienc tecn saude medic matemat', 'astrolabe sun compass snail bee'], ['refer dicion', 'open-book compass astrolabe'], ['infantil juvenil quadrinh', 'elephant fox dolphin rooster snail'], ['viag', 'caravel compass camel mountains'],
].map(([palavras, figuras]) => [palavras.split(' '), figuras.split(' ')]);
const DE_TODOS = 'oak swan heron lion deer mountains lighthouse caravel sun olive horse-head fox owl dolphin'.split(' ');

const palavras = s => semAcento(s).split(/[^a-z0-9]+/).filter(Boolean);
/** Uma palavra curta da tabela só casa inteira; de cinco letras em diante, casa pelo começo. */
const casa = (tem, busca) => busca.some(b => tem.some(p => (b.length < 5 ? p === b : p.startsWith(b))));
const escolher = (figuras, semente) => figuras[Math.floor(sorteio('emblema ' + semente)() * figuras.length)];

/** A figura de um tema, ou do que estiver escrito em cima do nicho. */
export function emblemaDoNome(nome) { const p = palavras(nome), t = DO_TEMA.find(([b]) => p.some(x => b.some(k => x.startsWith(k)))); return t ? t[1][0] : DO_TITULO.find(([, b]) => casa(p, b))?.[0] || escolher(DE_TODOS, nome); }
/** A figura de um livro: a mesma na capa, na lombada e na guarda. */
export function emblemaDe(livro) {
  const p = palavras(livro.titulo), achada = DO_TITULO.find(([, b]) => casa(p, b)); if (achada) return achada[0];
  const q = palavras(livro.tema), t = DO_TEMA.find(([b]) => q.some(x => b.some(k => x.startsWith(k)))); return escolher(t ? t[1] : DE_TODOS, livro.id || livro.titulo || '');
}

const caminhos = new Map();
const caminhoDe = nome => { if (!caminhos.has(nome)) caminhos.set(nome, new Path2D(TRACOS[nome])); return caminhos.get(nome); };
/** Pinta a figura com a cor que o contexto já tem, dentro de um quadrado de lado `lado` com o canto em (x, y). */
export function pintarEmblema(c, nome, x, y, lado) { c.save(); c.translate(x, y); c.scale(lado / 512, lado / 512); c.fill(caminhoDe(nome)); c.restore(); }
/** A figura repetida em fileiras desencontradas, como em um pano estampado. */
export function estampar(c, nome, l, a, passo, { figura = .62, x0 = 0, y0 = 0 } = {}) {
  const lado = passo * figura, colunas = Math.max(1, Math.round(l / passo)), dx = l / colunas, dy = dx * .92, linhas = Math.ceil(a / dy) + 1;
  for (let j = -1; j <= linhas; j++) for (let i = -1; i <= colunas; i++) pintarEmblema(c, nome, x0 + (i + .5 + (j % 2 ? .5 : 0)) * dx - lado / 2, y0 + (j + .5) * dy - lado / 2, lado);
}

/** O semicírculo em cima do nicho: ouro sobre azul lápis, com um ramo de oliveira de cada lado. */
export function pintarLuneta(c, L, A, nome) {
  const g = c.createRadialGradient(L / 2, A, A * .1, L / 2, A, A * 1.05); g.addColorStop(0, '#2b57a6'); g.addColorStop(.7, '#16347a'); g.addColorStop(1, '#0d2259'); c.fillStyle = g; c.fillRect(0, 0, L, A);
  const r = sorteio('reboco'); for (let i = 0; i < 900; i++) { c.fillStyle = i % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,20,.09)'; c.fillRect(r() * L, r() * A, 2 + r() * 7, 2 + r() * 5); }
  const o = c.createLinearGradient(0, 0, 0, A); o.addColorStop(0, '#f3cf72'); o.addColorStop(1, '#c98f2f'); c.fillStyle = c.strokeStyle = o;
  c.lineWidth = A * .022; c.beginPath(); c.arc(L / 2, A * 1.0, A * .93, Math.PI, 0); c.stroke(); c.lineWidth = A * .008; c.beginPath(); c.arc(L / 2, A * 1.0, A * .875, Math.PI, 0); c.stroke(); c.fillRect(0, A * .955, L, A * .022);
  pintarEmblema(c, nome, L / 2 - A * .325, A * .235, A * .65);
  for (const s of [-1, 1]) { c.save(); c.translate(L / 2 + s * A * .60, A * .72); c.scale(-s, 1); c.rotate(.18); pintarEmblema(c, 'olive', -A * .17, -A * .17, A * .34); c.restore(); }
}

/** O fundo da água quando não há trilha: uma roda de golfinhos em volta de uma âncora, em pedras miúdas. */
export function pintarFundoDaAgua(lado = 1024, N = 128) {
  const m = document.createElement('canvas'); m.width = m.height = N; const d = m.getContext('2d', { willReadFrequently: true }), M = N / 2, r = sorteio('fundo da agua');
  d.fillStyle = '#123f66'; d.fillRect(0, 0, N, N); d.lineWidth = N * .022;
  for (const [cor, raio] of [['#d9a441', .485], ['#efe3c2', .455], ['#d9a441', .20]]) { d.strokeStyle = cor; d.beginPath(); d.arc(M, M, N * raio, 0, 7); d.stroke(); }
  for (let i = 0; i < 6; i++) { d.save(); d.translate(M, M); d.rotate(i / 6 * Math.PI * 2); d.translate(0, -N * .325); d.rotate(.5); d.fillStyle = i % 2 ? '#efe3c2' : '#e2ac4c'; pintarEmblema(d, 'dolphin', -N * .115, -N * .115, N * .23); d.restore(); }
  d.fillStyle = '#efe3c2'; pintarEmblema(d, 'anchor', M - N * .115, M - N * .115, N * .23);
  const px = d.getImageData(0, 0, N, N).data, c = document.createElement('canvas'); c.width = c.height = lado; const x = c.getContext('2d'), q = lado / N; x.fillStyle = '#0a2238'; x.fillRect(0, 0, lado, lado);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = (j * N + i) * 4, f = .84 + r() * .34; x.fillStyle = `rgb(${px[o] * f | 0},${px[o + 1] * f | 0},${px[o + 2] * f | 0})`; x.fillRect(i * q + .5 + r() * .8, j * q + .5 + r() * .8, q - 1.4, q - 1.4); }
  return c;
}
