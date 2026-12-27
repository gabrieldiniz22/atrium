// A estante desenhada: lombadas em pé, na altura, espessura e cor dos livros, sobre prateleiras de madeira.
import { livros, leituras, trilhas, biblioteca, preferencia, salvarPreferencia, aoMudar } from '../dados.js';
import { medidasDe, normalizarISBN, semAcento } from '../modelo.js';
import { CRITERIOS, agrupar, segundoSoDesempata } from '../ordenar.js';
import { descreverLocal } from '../arrumar.js';
import { dizerLugar } from '../trilhas.js';
import { h, icone, aviso, suspenso } from '../ui.js';
import { abrirFicha } from './ficha.js';
import { carregarLetras } from '../atrio/letras.js';
import { criarSala, prepararSala } from './atrio.js';
import { TEMAS_INICIAIS } from '../modelo.js';

/* ---------- texto usado aqui e na tela de arrumar ---------- */

const FORMATO = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
export const numero = n => FORMATO.format(n);
export const quantos = (n, um, varios) => `${numero(n)} ${n === 1 ? um : varios}`;
export const nomeDoLivro = l => l.titulo || (l.isbn ? 'ISBN ' + l.isbn : 'Livro sem título');
const autoresDe = l => (l.autores || []).join(', ');

/* ---------- ordenar ---------- */

/** Um select com cara de palavra: o texto aparece na frase e o controle nativo fica por cima. */
export function escolha(rotulo, opcoes, valor, aoTrocar) {
  const visto = h('span', { 'aria-hidden': 'true' });
  const select = h('select', { 'aria-label': rotulo });
  const el = h('span', { class: 'es-escolha' }, select, visto);
  const mostrar = () => { visto.textContent = select.selectedOptions[0]?.textContent || ''; };
  select.addEventListener('change', () => { mostrar(); aoTrocar(select.value); });
  el.definir = (novas, v) => {
    select.replaceChildren(...novas.map(o => h('option', { value: o.id }, o.nome)));
    select.value = v; mostrar();
  };
  el.definir(opcoes, valor);
  return el;
}

export const ORDEM_INICIAL = ['conteudo', 'tamanho'];
const LIGACAO = { cor: 'dentro dela', uso: 'dentro dela', avaliacao: 'dentro dela', autor: 'no mesmo autor', epoca: 'no mesmo autor' };

/**
 * O campo de ordenar: um botão que, tocado, abre o painel com os critérios. Fechado, não ocupa a tela.
 * Chama `aoTrocar([principal, segundo])`. `junto` entra no fim do painel; com `dizer`, o botão mostra a ordem de agora.
 */
export function campoDeOrdem(ordem, aoTrocar, { junto = null, dizer = false } = {}) {
  let [p, s] = ordem;
  const nome = id => CRITERIOS.find(c => c.id === id).nome, minusculo = t => t[0].toLowerCase() + t.slice(1), grupo = 'ordem' + Math.random().toString(36).slice(2, 8);
  const ligacao = h('span'), texto = h('span', {}), botao = h('button', { type: 'button', class: 'suspenso op-botao' }, icone('ordenar', 22), texto);
  const outros = () => CRITERIOS.filter(c => c.id !== p);
  const pintar = () => {
    const frase = LIGACAO[p] || (segundoSoDesempata(p) ? 'no empate' : 'dentro dele');
    ligacao.textContent = `E, ${frase}, por`;
    texto.textContent = dizer ? `Por ${minusculo(nome(p))} e ${minusculo(nome(s))}` : 'Ordenar';
    botao.setAttribute('aria-label', `Ordenar. Agora, por ${minusculo(nome(p))} e, ${frase}, por ${minusculo(nome(s))}`);
  };
  const segundo = escolha('Segundo critério', outros(), s, v => { s = v; pintar(); aoTrocar([p, s]); });
  const opcoes = CRITERIOS.map(c => h('label', { class: 'op-opcao' }, h('input', { type: 'radio', name: grupo, value: c.id, checked: c.id === p, onchange: () => {
    if (c.id === s) s = p;
    p = c.id; segundo.definir(outros(), s); pintar(); aoTrocar([p, s]);
  } }), h('span', {}, c.nome)));
  const painel = h('div', { class: 'op-painel', role: 'group', 'aria-label': 'Ordem dos livros' }, h('fieldset', {}, h('legend', {}, 'Ordenar por'), h('div', { class: 'op-opcoes' }, opcoes)), h('p', { class: 'op-linha' }, ligacao, segundo), junto);
  suspenso(botao, painel);
  pintar();
  return h('div', { class: 'op-campo' }, botao, painel);
}

/* ---------- a lombada ---------- */

const luminancia = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  .map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  .reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
/** Tinta clara ou escura, a que der mais contraste sobre a cor. */
function tintaSobre(hex) {
  const y = luminancia(hex);
  return 1.05 / (y + 0.05) > (y + 0.05) / 0.0565 ? '#ffffff' : '#0b1512';
}

const SUFIXO = /^(filho|junior|jr\.?|neto|sobrinho)$/;
function sobrenome(nome) {
  if (!nome || nome.includes(',')) return (nome || '').split(',')[0];
  const p = nome.split(/\s+/);
  // "Santo Agostinho" e "Tomás de Aquino" ficam inteiros
  if (/^(sao|santo|santa|papa|sto\.?)$/.test(semAcento(p[0])) || (p.length === 3 && p[1] === 'de')) return nome;
  return p.slice(SUFIXO.test(semAcento(p.at(-1))) && p.length > 2 ? -2 : -1).join(' ');
}

/** Largura de um texto na letra das lombadas, para corpo 1. */
const porCorpo = texto => larguraDoTexto(texto, "500 40px 'Literata Titulo', Georgia, serif") / 40;
/** Escolhe corpo, número de linhas e o quanto do autor cabe, para o espaço de uma lombada. */
function compor(titulo, autor, grossura, comprimento) {
  if (grossura < 12) return null;
  const largo = Math.max(.1, porCorpo(titulo)); let melhor = null;
  for (const nome of [autor, sobrenome(autor), '']) {
    for (const linhas of [1, 2, 3]) {
      const teto = Math.min(27, (grossura - 1 - linhas * 1.5) / (linhas * 1.06 + 0.08));
      if (teto < 9) break;
      const corpoAutor = Math.max(9, Math.min(13, teto * 0.8));
      const resta = comprimento - (nome ? porCorpo(nome) * corpoAutor + 12 : 0);
      if (resta < comprimento * 0.4) continue;
      const cabe = (linhas * resta * (linhas > 1 ? 0.80 : 0.97)) / largo;
      const corpo = Math.min(teto, cabe);
      // o nome vale a pena enquanto o título continua com um corpo bom para a grossura
      if (!melhor || corpo > melhor.corpo * (melhor.nome === nome ? 1.12 : 1.35)) melhor = { nome, linhas, corpo, corpoAutor };
    }
  }
  if (!melhor) return null;
  melhor.corpo = Math.max(9, Math.round(melhor.corpo * 2) / 2);
  return melhor;
}

export function preencherLombada(b, livro, l, a) {
  const titulo = nomeDoLivro(livro), autor = livro.autores?.[0] || '', lendo = livro.status === 'lendo';
  b.dataset.id = livro.id;
  b.setAttribute('aria-label', [titulo, autoresDe(livro)].filter(Boolean).join(', '));
  lendo ? b.setAttribute('aria-description', 'Em leitura') : b.removeAttribute('aria-description');
  b.className = 'es-lombada' + (livro.cor ? '' : ' es-crua') + (lendo ? ' es-lendo' : '');
  b.style.cssText = `width:${l}px;height:${a}px` + (livro.cor ? `;--cor:${livro.cor};--letra:${tintaSobre(livro.cor)}` : '');
  const t = compor(titulo, autor, l, a - 18 - (lendo ? 24 : 0));
  b.replaceChildren(...(t ? [h('span', { class: 'es-texto', 'aria-hidden': 'true' },
    h('span', { class: 'es-titulo' + (t.linhas > 1 ? ' es-linhas' : ''), style: { fontSize: t.corpo + 'px' } }, titulo),
    t.nome && h('span', { class: 'es-autor', style: { fontSize: t.corpoAutor + 'px' } }, t.nome))] : []));
}

/* ---------- distribuição nas prateleiras ---------- */

const VAO = 20;
/** Corta os grupos em fileiras da largura da tela. Cada fileira traz trechos `{grupo, inicio, largura, livros}`. */
export function distribuir(grupos, larguraUtil, escala, medirRotulo) {
  const fileiras = [];
  let fila = null, x = 0;
  const nova = () => { fila = { alto: 0, trechos: [] }; fileiras.push(fila); x = 0; };
  for (const grupo of grupos) {
    const itens = grupo.livros.map(livro => {
      const m = medidasDe(livro);
      return { livro, l: Math.max(5, Math.round(m.espessura * escala)), a: Math.round(Math.min(48, Math.max(8, m.altura)) * escala) };
    });
    const rotulo = Math.min(larguraUtil, medirRotulo(grupo));
    // o grupo só começa no meio de uma prateleira se couberem ali o rótulo e os dois primeiros livros
    if (!fila || x + VAO + Math.max(rotulo, itens[0].l + (itens[1]?.l || 0)) > larguraUtil) nova(); else x += VAO;
    for (let i = 0; i < itens.length;) {
      let j = i, soma = 0;
      while (j < itens.length && (j === i || x + soma + itens[j].l <= larguraUtil)) { soma += itens[j].l; fila.alto = Math.max(fila.alto, itens[j].a); j++; }
      const largura = Math.max(soma, i === 0 ? rotulo : 0);
      fila.trechos.push({ grupo, inicio: i === 0, x, largura, livros: itens.slice(i, j) });
      x += largura;
      i = j;
      if (i < itens.length) nova();
    }
  }
  return fileiras;
}

let pincel = null;
function larguraDoTexto(texto, fonte) {
  pincel ||= document.createElement('canvas').getContext('2d');
  pincel.font = fonte;
  return pincel.measureText(texto).width;
}

/* ---------- busca e filtro ---------- */

const FILTROS_STATUS = [
  { id: '', nome: 'todos os livros' }, { id: 'lendo', nome: 'os que estou lendo' }, { id: 'quero', nome: 'os que quero ler' },
  { id: 'lido', nome: 'os que já li' }, { id: '-', nome: 'os sem status' },
];
function filtrar(todos, { busca, status, tema }) {
  const palavras = semAcento(busca).split(/\s+/).filter(Boolean);
  const digitos = busca.replace(/[\s-]/g, ''), isbn = /^\d{4,13}x?$/i.test(digitos) ? normalizarISBN(digitos) || digitos : null;
  return todos.filter(l => {
    if (status && (status === '-' ? l.status : l.status !== status)) return false;
    if (tema && (tema === '-' ? l.tema : semAcento(l.tema) !== tema)) return false;
    if (!palavras.length || (isbn && l.isbn.includes(isbn))) return true;
    const texto = semAcento([l.titulo, l.subtitulo, autoresDe(l), l.tema].join(' '));
    return palavras.every(p => texto.includes(p));
  });
}

/* ---------- a tela ---------- */

// a busca e os filtros duram enquanto o app está aberto; a ordem e o modo ficam guardados
const filtros = { busca: '', status: '', tema: '' };
let exemplo = null;   // {livros, trilhas} enquanto a pessoa olha a biblioteca de exemplo; nada dela é guardado

export function montar(el) {
  let ordem = preferencia('estante.ordem', ORDEM_INICIAL);
  let modo = preferencia('estante.ver', 'atrio');   // 'atrio', 'lombadas' ou 'lista'
  let sala = null, abrindo = false;
  const passosDe = new Map(); // id do livro para os passos dele nas trilhas abertas
  let bib = biblioteca(), todos = [], visiveis = [], fileiras = [], atual = null, larguraDesenhada = 0;
  const lombadas = new Map(); // id do livro para {b, marca}: a mesma lombada é reaproveitada a cada desenho

  /* controles */
  const contagem = h('p', { class: 'es-contagem numero', role: 'status' });
  const porStatus = escolha('Mostrar por status', FILTROS_STATUS, filtros.status, v => { filtros.status = v; desenhar(); });
  const porTema = escolha('Mostrar por tema', [], '', v => { filtros.tema = v; desenhar(); });
  const busca = h('input', {
    type: 'search', placeholder: 'Título, autor ou ISBN', 'aria-label': 'Buscar por título, autor, tema ou ISBN', value: filtros.busca, autocomplete: 'off', enterkeyhint: 'search',
    oninput: () => { clearTimeout(espera); espera = setTimeout(() => { filtros.busca = busca.value; desenhar(); }, 120); },
  });
  let espera = 0;
  const botaoModo = (id, nome, ic) => h('button', {
    type: 'button', 'data-modo': id, 'aria-label': nome, title: nome,
    onclick: () => { if (modo === id) return; modo = id; salvarPreferencia('estante.ver', modo); desenhar(); },
  }, icone(ic));
  const modos = h('div', { class: 'es-modos', role: 'group', 'aria-label': 'Modo de ver' }, botaoModo('atrio', 'Ver a sala', 'sala'), botaoModo('lombadas', 'Ver só as lombadas', 'lombadas'), botaoModo('lista', 'Ver em lista', 'lista'));
  const botaoSala = modos.firstChild;
  const emVarias = h('small', { class: 'op-nota', hidden: true }, 'Livro que está em duas trilhas aparece na mais antiga das abertas.');
  const ordenar = campoDeOrdem(ordem, nova => { ordem = nova; salvarPreferencia('estante.ordem', ordem); trocarOrdem(); },
    { junto: [emVarias, h('div', { class: 'menu-risco' }), h('p', { class: 'op-linha' }, h('span', {}, 'Mostrar'), porStatus), h('p', { class: 'op-linha' }, h('span', {}, 'Tema'), porTema)] });
  // o filtro ligado fica à vista, e um toque o tira: ninguém procura um livro que está escondido
  const soEstes = h('button', { type: 'button', class: 'suspenso es-ativo', hidden: true, onclick: () => limparFiltros(false) });
  const lupa = h('button', { type: 'button', class: 'suspenso so-icone es-lupa', 'aria-label': 'Buscar', 'aria-expanded': 'false', onclick: () => { const a = controles.classList.toggle('aberta'); lupa.setAttribute('aria-expanded', String(a)); if (a) busca.focus({ preventScroll: true }); } }, icone('busca'));
  const controles = h('div', { class: 'es-controles' + (filtros.busca ? ' aberta' : '') }, h('div', { class: 'es-ordem' }, ordenar, soEstes), modos, lupa, h('div', { class: 'es-busca' }, h('label', {}, icone('busca', 20), busca)));
  const palco = h('div', { class: 'es-palco' });
  const resumo = h('div', { class: 'es-resumo', 'aria-hidden': 'true', hidden: true });
  el.append(h('header', {}, h('h1', {}, 'Estante'), contagem), controles, palco, resumo);

  /* ---------- desenho ---------- */

  function ler() {
    if (exemplo && livros().length) exemplo = null;   // chegou livro de verdade: o exemplo sai de cena
    todos = exemplo ? exemplo.livros : livros(); bib = { ...biblioteca(), trilhas: exemplo ? exemplo.trilhas : trilhas() };
    passosDe.clear();
    for (const t of bib.trilhas) if (!t.encerradaEm) t.passos.forEach(p => { if (p.livroId) passosDe.set(p.livroId, [...(passosDe.get(p.livroId) || []), { trilha: t.id, texto: `${t.nome}, ${dizerLugar(t, p.id)}` }]); });
    const usados = new Map(todos.filter(l => l.tema).map(l => [semAcento(l.tema), l.tema]));
    const temas = [...bib.temas.map(t => [semAcento(t), t]).filter(([c]) => usados.delete(c)), ...usados].map(([id, nome]) => ({ id, nome }));
    if (todos.some(l => !l.tema)) temas.push({ id: '-', nome: 'tema não informado' });
    if (!temas.some(t => t.id === filtros.tema)) filtros.tema = '';
    porTema.definir([{ id: '', nome: 'todos os temas' }, ...temas], filtros.tema);
    const ids = new Set(todos.map(l => l.id));
    for (const id of lombadas.keys()) if (!ids.has(id)) lombadas.delete(id);
  }

  function desenhar() {
    esconderResumo();
    const vazia = !todos.length, emSala = modo === 'atrio';
    el.classList.toggle('com-atrio', emSala);
    if (!emSala && sala) { sala.parar(); sala = null; }
    controles.hidden = vazia; lupa.hidden = !emSala;
    visiveis = filtrar(todos, filtros);
    contagem.textContent = vazia ? '' : visiveis.length === todos.length ? quantos(todos.length, 'livro', 'livros') : `${numero(visiveis.length)} de ${quantos(todos.length, 'livro', 'livros')}`;
    for (const b of modos.children) b.setAttribute('aria-pressed', b.dataset.modo === modo);
    const so = [filtros.status && FILTROS_STATUS.find(f => f.id === filtros.status).nome, filtros.tema && porTema.querySelector('select').selectedOptions[0]?.textContent].filter(Boolean).join(', ');
    soEstes.hidden = !so; soEstes.setAttribute('aria-label', `Mostrando ${so}. Tirar o filtro`);
    soEstes.replaceChildren(h('span', {}, so[0]?.toUpperCase() + so.slice(1)), icone('fechar', 18));
    if (emSala) desenharSala();
    else if (vazia) desenharVazia();
    else if (!visiveis.length) desenharNada();
    else (modo === 'lista' ? desenharLista : desenharLombadas)(agrupar(visiveis, ordem, bib));
    emVarias.hidden = vazia || ordem[0] !== 'trilha' || ![...passosDe.values()].some(ps => new Set(ps.map(p => p.trilha)).size > 1);
    larguraDesenhada = palco.clientWidth;
  }

  /** A sala em três dimensões. Sem placa de vídeo que dê conta, a estante volta às lombadas. */
  function desenharSala() {
    if (sala) {
      sala.semResultado(!visiveis.length && todos.length > 0);
      if (visiveis.length || !todos.length) sala.mostrar(agrupar(visiveis, ordem, bib), todos, (exemplo ? todos : leituras()).filter(l => l.status === 'lido').length);
      return;
    }
    if (abrindo) return;
    abrindo = true; palco.className = 'es-palco'; palco.replaceChildren(h('p', { class: 'at-abrindo', role: 'status' }, 'Abrindo o átrio'));
    const desistir = () => { sala = null; modo = 'lombadas'; botaoSala.hidden = true; if (el.isConnected) desenhar(); };
    prepararSala().then(ok => {
      abrindo = false;
      if (!el.isConnected || modo !== 'atrio') return;
      if (!ok) return desistir();
      sala = criarSala({ aoFicha: abrirFicha, aoTrocarJeito: () => desenhar(), aoPerder: desistir, aoLimpar: limparFiltros, aoExemplo: mostrarExemplo, doExemplo: () => exemplo });
      palco.replaceChildren(sala.el); desenhar();
    }).catch(e => { console.error(e); abrindo = false; desistir(); });
  }

  function desenharLombadas(grupos) {
    // os livros começam na mesma margem do texto; a tábua vai de ponta a ponta
    palco.className = 'es-palco es-lombadas';
    const largura = palco.clientWidth, lado = parseFloat(getComputedStyle(el).paddingLeft), escala = largura < 600 ? 9.6 : 10.6;
    const medir = t => Math.ceil(larguraDoTexto(t, "400 15.5px Literata, Georgia, serif")) + 2;
    fileiras = distribuir(grupos, largura - lado * 2, escala, g => medir(`${g.rotulo} ${numero(g.livros.length)}`) + 24);
    palco.replaceChildren(h('div', { class: 'es-movel', role: 'group', 'aria-label': 'Livros na estante. Use as setas para andar entre eles.' },
      fileiras.map(f => h('div', { class: 'es-prateleira', style: { '--alto': f.alto + 'px' } },
        f.trechos.map(t => h('div', { class: 'es-trecho', style: { left: lado + t.x + 'px', width: t.largura + 'px' } },
          t.inicio
            ? h('h2', { class: 'es-placa' }, h('span', {}, t.grupo.rotulo), ' ', h('small', { class: 'numero' }, numero(t.grupo.livros.length)))
            : medir(t.grupo.rotulo) < t.largura + VAO && h('span', { class: 'es-gravado', 'aria-hidden': 'true' }, t.grupo.rotulo),
          t.livros.map(lombada)))))));
    if (!visiveis.some(l => l.id === atual)) atual = fileiras[0].trechos[0].livros[0].livro.id;
    for (const [id, { b }] of lombadas) b.tabIndex = id === atual ? 0 : -1;
  }

  function lombada({ livro, l, a }) {
    const marca = [l, a, livro.titulo, livro.isbn, livro.cor, livro.status, ...livro.autores].join('|');
    let v = lombadas.get(livro.id);
    if (!v) lombadas.set(livro.id, v = { b: h('button', { type: 'button' }), marca: '' });
    if (v.marca !== marca) { preencherLombada(v.b, livro, l, a); v.marca = marca; }
    return v.b;
  }

  const medida = l => {
    const m = medidasDe(l);
    return { texto: `${numero(m.altura)} × ${numero(m.espessura)} cm`, estimada: m.estimadas.includes('altura') || m.estimadas.includes('espessura') };
  };
  const amostra = l => h('span', { class: 'es-amostra' + (l.cor ? '' : ' es-crua'), 'aria-hidden': 'true', style: l.cor ? { '--cor': l.cor } : {} });

  function desenharLista(grupos) {
    palco.className = 'es-palco es-lista';
    const abre = l => h('button', { type: 'button', class: 'es-abre', 'data-id': l.id, 'data-foco': l.id }, nomeDoLivro(l));
    const doGrupo = g => [h('span', {}, g.rotulo), ' ', h('small', { class: 'numero' }, numero(g.livros.length))];
    if (!matchMedia('(min-width: 860px)').matches) {
      palco.replaceChildren(...grupos.map(g => h('section', {}, h('h2', {}, doGrupo(g)),
        h('ul', {}, g.livros.map(l => {
          const m = medida(l), local = descreverLocal(l.local, bib.moveis);
          return h('li', {}, amostra(l), h('div', {}, abre(l), autoresDe(l) && h('span', {}, autoresDe(l)),
            h('small', {}, [l.tema, m.texto + (m.estimada ? ' (estimada)' : ''), local].filter(Boolean).join(', '))));
        })))));
      return;
    }
    palco.replaceChildren(h('table', {},
      h('caption', { class: 'es-oculto' }, 'Livros da estante, na ordem escolhida'),
      h('thead', {}, h('tr', {}, ['Título', 'Autor', 'Tema', 'Altura e espessura', 'Local'].map(t => h('th', { scope: 'col' }, t)))),
      grupos.map(g => h('tbody', {}, h('tr', { class: 'es-grupo' }, h('th', { scope: 'rowgroup', colspan: 5 }, doGrupo(g))),
        g.livros.map(l => {
          const m = medida(l);
          return h('tr', {}, h('th', { scope: 'row' }, amostra(l), abre(l)), h('td', {}, autoresDe(l)), h('td', {}, l.tema),
            h('td', { class: 'numero' + (m.estimada ? ' es-fraco' : '') }, m.texto, m.estimada && h('small', {}, ' estimada')),
            h('td', {}, descreverLocal(l.local, bib.moveis)));
        })))));
  }

  function desenharVazia() {
    palco.className = 'es-palco es-lombadas';
    palco.replaceChildren(h('div', { class: 'es-movel es-vazia' },
      h('div', { class: 'es-prateleira', style: { '--alto': '190px' } },
        h('div', { class: 'es-convite' }, h('h2', {}, 'Sua estante está vazia'),
          h('p', {}, 'Aponte a câmera para o código de barras de um livro, busque pelo título ou cole uma lista.'),
          h('a', { class: 'botao principal', href: '#adicionar' }, 'Adicionar o primeiro livro'))),
      h('div', { class: 'es-prateleira', style: { '--alto': '130px' } })));
  }

  /** Enche ou esvazia a sala com os livros de exemplo. */
  async function mostrarExemplo(sim) {
    exemplo = sim ? (await import('../exemplo.js')).bibliotecaDeExemplo(TEMAS_INICIAIS) : null;
    if (el.isConnected) { ler(); desenhar(); }
  }

  function limparFiltros(tudo = true) {
    Object.assign(filtros, { status: '', tema: '' }, tudo ? { busca: '' } : null);
    busca.value = filtros.busca; porStatus.definir(FILTROS_STATUS, ''); ler(); desenhar();
    (tudo && busca.offsetWidth ? busca : ordenar.firstChild).focus({ preventScroll: true });
  }

  function desenharNada() {
    palco.className = 'es-palco';
    palco.replaceChildren(h('div', { class: 'es-nada' }, h('p', {}, 'Nenhum livro com essa busca e esses filtros.'),
      h('button', { type: 'button', onclick: () => limparFiltros() }, 'Mostrar todos os livros')));
  }

  /* ---------- troca de ordem e atualização ---------- */

  const naTela = r => r.bottom > -200 && r.top < innerHeight + 200;
  function trocarOrdem() {
    const anima = modo === 'lombadas' && visiveis.length <= 220 && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!anima) return desenhar();
    const antes = new Map(visiveis.map(l => [l.id, lombadas.get(l.id)?.b.getBoundingClientRect()]));
    desenhar();
    const movel = palco.firstElementChild;
    movel.classList.add('es-animando');
    const voos = [];
    for (const { id } of visiveis) {
      const b = lombadas.get(id).b, de = antes.get(id), para = b.getBoundingClientRect();
      if (!de?.width || !(naTela(de) || naTela(para))) continue;
      const x = de.left - para.left, y = Math.max(-900, Math.min(900, de.bottom - para.bottom));
      if (x || y) voos.push(b.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.3, .7, .2, 1)' }).finished);
    }
    Promise.allSettled(voos).then(() => movel.classList.remove('es-animando'));
  }

  /** Redesenha com o mesmo livro no mesmo ponto da tela e o foco onde estava. */
  function atualizar() {
    if (modo === 'atrio') { ler(); desenhar(); return; }
    const acha = id => palco.querySelector(`[data-id="${CSS.escape(id)}"]`);
    let ancora = null;
    if (scrollY > 0) {
      // procura por fileira: medir lombada por lombada obrigaria o navegador a desenhar as que estão longe
      const f = [...palco.querySelectorAll('.es-prateleira, tbody tr, li')].find(x => x.getBoundingClientRect().bottom > 80 && x.querySelector('[data-id]'));
      const b = f?.querySelector('[data-id]');
      if (b) ancora = { id: b.dataset.id, baixo: b.getBoundingClientRect().bottom, y: scrollY };
    }
    const foco = palco.contains(document.activeElement) && document.activeElement.dataset.id;
    ler(); desenhar();
    if (ancora) {
      scrollTo(0, ancora.y);
      const r = acha(ancora.id)?.getBoundingClientRect();
      if (r) scrollBy(0, r.bottom - ancora.baixo);
    }
    if (foco) acha(foco)?.focus({ preventScroll: true });
  }

  /* ---------- resumo, toque e teclado ---------- */

  let apontada = null;
  function mostrarResumo(b, denovo) {
    if (!b || (b === apontada && !denovo)) return;
    apontada?.classList.remove('es-puxada');
    apontada = b; b.classList.add('es-puxada');
    const l = todos.find(x => x.id === b.dataset.id);
    if (!l) return;
    const m = medida(l);
    resumo.replaceChildren(h('strong', {}, nomeDoLivro(l)), autoresDe(l) && h('span', {}, autoresDe(l)),
      h('small', {}, [l.tema, m.texto + (m.estimada ? ' (estimada)' : ''), l.status === 'lendo' && 'em leitura'].filter(Boolean).join(', ')),
      descreverLocal(l.local, bib.moveis) && h('small', {}, descreverLocal(l.local, bib.moveis)),
      (passosDe.get(l.id) || []).slice(0, 2).map(p => h('small', {}, p.texto)));
    resumo.hidden = false;
    const r = b.getBoundingClientRect(), t = resumo.getBoundingClientRect(), folga = 8;
    const acima = r.top - t.height - 20;
    resumo.style.left = Math.max(folga, Math.min(document.documentElement.clientWidth - t.width - folga, r.left + r.width / 2 - t.width / 2)) + 'px';
    resumo.style.top = (acima > folga ? acima : Math.min(innerHeight - t.height - folga, r.bottom + 36)) + 'px';
  }
  function esconderResumo() { apontada?.classList.remove('es-puxada'); apontada = null; resumo.hidden = true; }

  function abrir(id) {
    atual = id;
    for (const [i, { b }] of lombadas) b.tabIndex = i === id ? 0 : -1;
    esconderResumo();
    if (exemplo) { aviso('É um livro de exemplo. Na sala dá para pegar, girar e abrir.'); return; }
    Promise.resolve(abrirFicha(id)).catch(e => console.error(e));
  }

  const deLombada = alvo => alvo?.closest?.('.es-lombada');
  let dedo = null, engolirClique = 0;
  palco.addEventListener('click', e => {
    if (performance.now() < engolirClique) return;
    // na lista, a linha toda abre a ficha, a não ser que a pessoa esteja selecionando texto
    const b = e.target.closest('[data-id]') || (!getSelection()?.toString() && e.target.closest('tr, li')?.querySelector('[data-id]'));
    if (b) abrir(b.dataset.id);
  });
  palco.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') { const b = deLombada(e.target); b ? mostrarResumo(b) : esconderResumo(); } });
  palco.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') esconderResumo(); });
  /* Lombada fina é alvo pequeno para o dedo. Segurar mostra o resumo, correr o dedo de lado passa de
     livro em livro e soltar abre o que está apontado. O toque simples continua abrindo direto. */
  palco.addEventListener('pointerdown', e => {
    const b = e.pointerType !== 'mouse' && e.isPrimary && deLombada(e.target);
    if (!b) return;
    dedo = { x: e.clientX, ativo: false, relogio: setTimeout(() => ativar(b), 160) };
  });
  const ativar = b => { if (dedo) { dedo.ativo = true; clearTimeout(dedo.relogio); mostrarResumo(b); } };
  palco.addEventListener('pointermove', e => {
    if (!dedo || e.pointerType === 'mouse') return;
    if (!dedo.ativo && Math.abs(e.clientX - dedo.x) < 8) return;
    const b = deLombada(document.elementFromPoint(e.clientX, e.clientY));
    if (b) dedo.ativo ? mostrarResumo(b) : ativar(b);
  });
  const largar = () => { clearTimeout(dedo?.relogio); dedo = null; };
  palco.addEventListener('pointerup', () => {
    const id = dedo?.ativo && apontada?.dataset.id;
    largar();
    if (id) { engolirClique = performance.now() + 400; abrir(id); }
  });
  palco.addEventListener('pointercancel', () => { largar(); esconderResumo(); });
  palco.addEventListener('contextmenu', e => { if (dedo) e.preventDefault(); });
  palco.addEventListener('focusin', e => { const b = deLombada(e.target); if (b?.matches(':focus-visible')) mostrarResumo(b); });
  palco.addEventListener('focusout', e => { if (deLombada(e.target)) esconderResumo(); });
  palco.addEventListener('keydown', e => {
    const b = deLombada(e.target);
    if (!b || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') return esconderResumo();
    const linhas = fileiras.map(f => f.trechos.flatMap(t => t.livros.map((x, i, v) => ({ id: x.livro.id, x: t.x + v.slice(0, i).reduce((s, y) => s + y.l, 0) + x.l / 2 }))));
    const n = linhas.findIndex(f => f.some(x => x.id === b.dataset.id)), i = linhas[n]?.findIndex(x => x.id === b.dataset.id);
    if (n < 0) return;
    const perto = f => f?.reduce((m, x) => (Math.abs(x.x - linhas[n][i].x) < Math.abs(m.x - linhas[n][i].x) ? x : m));
    const destino = {
      ArrowRight: () => linhas[n][i + 1] || linhas[n + 1]?.[0], ArrowLeft: () => linhas[n][i - 1] || linhas[n - 1]?.at(-1),
      ArrowDown: () => perto(linhas[n + 1]), ArrowUp: () => perto(linhas[n - 1]), Home: () => linhas[n][0], End: () => linhas[n].at(-1),
    }[e.key];
    if (!destino) return;
    e.preventDefault();
    const d = destino();
    if (!d) return;
    b.tabIndex = -1; atual = d.id;
    const nova = lombadas.get(d.id).b;
    nova.tabIndex = 0; nova.focus();
  });
  // rolar esconde o resumo, menos quando foi a seta do teclado que rolou até o livro
  const aoRolar = () => { if (apontada) apontada.matches(':focus-visible') ? mostrarResumo(apontada, true) : esconderResumo(); };
  addEventListener('scroll', aoRolar, { passive: true });

  /* ---------- vida da tela ---------- */

  ler(); desenhar();
  const observador = new ResizeObserver(() => { if (palco.clientWidth !== larguraDesenhada) atualizar(); });
  observador.observe(palco);
  // o rótulo é medido com a fonte da tela: se ela chegar depois, desenha de novo
  if (document.fonts && !(document.fonts.check('400 16px Literata') && document.fonts.check("500 40px 'Literata Titulo'"))) carregarLetras().then(() => { for (const v of lombadas.values()) v.marca = ''; el.isConnected && atualizar(); });
  const parar = aoMudar(atualizar);
  return () => { sala?.parar(); sala = null; parar(); observador.disconnect(); clearTimeout(espera); largar(); removeEventListener('scroll', aoRolar); };
}
