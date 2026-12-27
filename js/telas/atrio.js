// A estante em três dimensões: a sala, as setas e a lista dos nichos, a planta que a gira e o livro na mão.
import { h, icone, aviso, curto, porCima, suspenso } from '../ui.js';
import { STATUS, medidasDe } from '../modelo.js';
import * as D from '../dados.js';
import { biblioteca, preferencia, salvarPreferencia } from '../dados.js';
import { descreverLocal } from '../arrumar.js';
import { corDoLivro } from '../atrio/encadernar.js';
import { carregarLetras } from '../atrio/letras.js';
import { dizerLugar } from '../trilhas.js';
import { estrelas } from './pecas.js';
import { mosaicoDaVez } from '../atrio/mosaico.js';

const SVG = 'http://www.w3.org/2000/svg';
const s = (tag, a = {}, ...f) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); e.append(...f); return e; };
const quantos = n => `${n.toLocaleString('pt-BR')} ${n === 1 ? 'livro' : 'livros'}`;
const nome = l => l.titulo || (l.isbn ? 'ISBN ' + l.isbn : 'Livro sem título');
const cm = n => String(Math.round(n * 10) / 10).replace('.', ',');

let sala = null, falhou = false;   // a sala é montada uma vez e fica de uma tela para a outra
/** Carrega o que a sala precisa. Devolve falso quando o aparelho não desenha em três dimensões. */
export async function prepararSala() {
  if (sala) return true;
  if (falhou) return false;
  try {
    const tela = document.createElement('canvas');
    if (!document.createElement('canvas').getContext('webgl2')) throw new Error('sem WebGL 2');
    const [{ Atrio }, { Volume }] = await Promise.all([import('../atrio/cena.js'), import('../atrio/volume.js'), carregarLetras()]);
    const avisos = {}; sala = { tela, avisos, atrio: new Atrio(tela, avisos) }; sala.atrio.volume = new Volume();
    return true;
  } catch (e) { console.warn('sala', e); falhou = true; return false; }
}

export function criarSala({ aoFicha, aoTrocarJeito, aoPerder, aoLimpar, aoExemplo, doExemplo }) {
  // os livros podem ser os guardados ou os de exemplo, que vivem só na memória
  const lerLivro = id => doExemplo()?.livros.find(l => l.id === id) || D.livro(id), trilhas = () => doExemplo()?.trilhas || D.trilhas();
  const { tela, atrio, avisos } = sala, volume = atrio.volume;
  let grupos = [], livros = [], primeira = true, naMao = null, dicaVista = preferencia('atrio.dica', false), jeito = preferencia('atrio.jeito', 'auto'), daVez = null, voltaPara = null;

  /* ---------- o que fica por cima da cena ---------- */

  const anuncio = h('p', { class: 'es-oculto', role: 'status' });
  const dica = h('div', { class: 'at-dica', 'aria-hidden': 'true', hidden: true });
  const palco = h('div', { class: 'at-palco', tabindex: 0, role: 'group', 'aria-label': 'Sala com os seus livros. As setas passam de livro em livro, Enter tira da estante e Escape volta. Para uma tabela com tudo, use Ver em lista.' }, tela);
  // o nome do nicho é também a lista de todos: um toque leva direto ao tema
  const titulo = h('span', { class: 'at-nome' }), conta = h('span', { class: 'at-conta numero' }), lista = h('div', { class: 'at-lista' });
  const abreLista = h('button', { type: 'button', class: 'at-placa' }, h('span', { class: 'at-linha' }, titulo, icone('descer', 18)), conta), nichos = suspenso(abreLista, lista, { aoAbrir: pintarLista });
  const seta = (sentido, texto) => h('button', { type: 'button', class: 'at-seta', 'aria-label': texto, onclick: () => andar(sentido) }, icone(sentido < 0 ? 'antes' : 'depois', 24));
  const voltar = h('button', { type: 'button', class: 'at-botao', hidden: true, onclick: () => { atrio.afastar(); pintarLugar(); } }, icone('afastar', 20), h('span', {}, 'Voltar à sala'));
  const virar = h('button', { type: 'button', class: 'at-botao', onclick: () => { jeito = mostraCapas() ? 'lombadas' : 'capas'; salvarPreferencia('atrio.jeito', jeito); aoTrocarJeito(); } }, icone('virar', 20), h('span', {}));
  const ensina = h('p', { class: 'at-ensina' }, 'Arraste para girar a sala e toque nos livros para chegar perto.');
  const planta = plantaBaixa();
  const pe = h('div', { class: 'at-pe' }, planta.el, h('div', { class: 'at-lugar' }, !dicaVista && ensina, h('div', { class: 'at-letreiro' }, seta(-1, 'Nicho anterior'), h('div', { class: 'at-qual' }, abreLista, lista), seta(1, 'Próximo nicho')), h('div', { class: 'at-botoes' }, voltar, virar)));
  const convite = h('div', { class: 'at-convite', hidden: true }, h('h2', {}, 'O átrio está pronto. Faltam os livros.'), h('p', {}, 'Cada tema ganha um nicho, e o jardim abre espaço conforme eles chegam.'), h('div', { class: 'acoes' }, h('a', { class: 'botao principal', href: '#adicionar' }, 'Adicionar o primeiro livro'), h('button', { type: 'button', class: 'at-botao', onclick: () => aoExemplo(true) }, 'Ver com livros de exemplo')));
  const faixaExemplo = h('p', { class: 'at-exemplo', hidden: true }, h('span', {}, 'Livros de exemplo'), h('button', { type: 'button', class: 'simples', onclick: () => { if (naMao) guardar(); aoExemplo(false); } }, 'Sair do exemplo'));
  const nada = h('div', { class: 'at-convite at-nada', hidden: true }, h('p', {}, 'Nenhum livro com essa busca e esses filtros.'), h('button', { type: 'button', class: 'at-botao', onclick: () => aoLimpar() }, 'Mostrar todos os livros'));
  const mao = h('section', { class: 'at-mao', hidden: true, tabindex: '-1', 'aria-label': 'Livro na mão' });
  const legenda = h('div', { class: 'at-legenda', hidden: true });
  const el = h('div', { class: 'at-sala' }, palco, dica, anuncio, legenda, pe, convite, nada, faixaExemplo, mao);

  const mostraCapas = () => { const v = atrio.p?.lugares.values().next().value; return !!v && [...atrio.p.lugares.values()].filter(l => l.frente).length * 2 >= atrio.p.lugares.size; };

  /* ---------- a planta baixa ---------- */

  function plantaBaixa() {
    const R = 34, segmentos = s('g', {}), olhar = s('path', { class: 'at-olhar', d: 'M0 0L-17 -29A34 34 0 0 1 17 -29Z' });
    const svg = s('svg', { viewBox: `${-R} ${-R} ${2 * R} ${2 * R}`, 'aria-hidden': 'true' }, s('circle', { class: 'at-agua', r: 15 }), segmentos, olhar), el = h('div', { class: 'at-planta' }, svg);
    svg.addEventListener('click', e => { const r = svg.getBoundingClientRect(), p = atrio.p, a = Math.atan2(e.clientX - r.left - r.width / 2, -(e.clientY - r.top - r.height / 2)); atrio.virar(((Math.round(a / p.passoAng) % p.n) + p.n) % p.n); pintarLugar(); });
    return { el,
      desenhar() {
        const p = atrio.p, r0 = 19, r1 = 32;
        segmentos.replaceChildren(...Array.from({ length: p.n }, (_, i) => {
          const v = p.vaos[i], a = (i - .5) * p.passoAng + .03, b = (i + .5) * p.passoAng - .03, P = (r, t) => `${(Math.sin(t) * r).toFixed(2)} ${(-Math.cos(t) * r).toFixed(2)}`, faixas = v ? coresDoVao(i) : [null];
          return s('g', {}, ...faixas.map((c, k) => { const ra = r0 + (r1 - r0) * k / faixas.length, rb = r0 + (r1 - r0) * (k + 1) / faixas.length; return s('path', { d: `M${P(ra, a)}L${P(rb, a)}A${rb} ${rb} 0 0 1 ${P(rb, b)}L${P(ra, b)}A${ra} ${ra} 0 0 0 ${P(ra, a)}Z`, ...(c ? { fill: c } : { class: 'at-jardim' }) }); }));
        }));
      },
      apontar(ang) { olhar.setAttribute('transform', `rotate(${ang * 180 / Math.PI})`); },
    };
  }
  /** As três cores que mais aparecem no nicho. */
  function coresDoVao(i) {
    const conta = new Map(); for (const [id, l] of atrio.p.lugares) if (l.vao === i) { const c = corDoLivro(livros.find(x => x.id === id)); conta.set(c, (conta.get(c) || 0) + l.e); }
    const c = [...conta].sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]); return c.length ? c : [null];
  }

  /* ---------- onde se está ---------- */

  function pintarLugar() {
    const p = atrio.p; if (!p) return;
    const v = p.vaos[atrio.vao], g = v?.grupo, vazio = !p.vaos.length;
    titulo.textContent = g ? g.rotulo : 'Jardim';
    const partes = g ? p.vaos.filter(x => x.grupo === g) : []; conta.textContent = g ? quantos(g.livros.length) + (partes.length > 1 ? `, parte ${partes.indexOf(v) + 1} de ${partes.length}` : '') : 'Nicho à espera de livros';
    if (atrio.perto && !naMao) largaPerto ||= porCima(() => { atrio.afastar(); pintarLugar(); }); else if (!atrio.perto) { largaPerto?.(); largaPerto = null; }
    voltar.hidden = !atrio.perto; virar.hidden = vazio; abreLista.disabled = p.vaos.length < 2; virar.lastChild.textContent = mostraCapas() ? 'Ver as lombadas' : 'Ver as capas';
    planta.apontar(atrio.vao * p.passoAng);
  }
  function pintarLista() {
    const p = atrio.p, aqui = p.vaos[atrio.vao]?.grupo;
    lista.replaceChildren(...p.vaos.flatMap((v, i) => (v.continua ? [] : [h('button', { type: 'button', class: 'menu-linha', 'aria-current': v.grupo === aqui ? 'true' : null, onclick: () => { nichos.abrir(false); irAoNicho(i); } }, h('span', {}, v.grupo.rotulo), h('small', { class: 'numero' }, String(v.grupo.livros.length)))])));
    lista.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }
  /** De perto, o nicho vizinho também aparece de perto, se tiver livros. */
  function irAoNicho(vao) { legenda.hidden = true; atrio.virar(vao, { perto: atrio.perto }); pintarLugar(); anuncio.textContent = `${titulo.textContent}, ${conta.textContent}`; }
  function andar(sentido) { const p = atrio.p; irAoNicho((atrio.vao + sentido + p.n) % p.n); }
  /** O mosaico no fundo da água é o de uma trilha: tocar nele diz qual. */
  function dizerTrilha() {
    if (!daVez) return;
    aprendeu();
    legenda.replaceChildren(...[h('button', { type: 'button', class: 'so-icone', 'aria-label': 'Fechar', onclick: () => { legenda.hidden = true; } }, icone('fechar', 20)), h('p', { class: 'at-nome' }, daVez.t.nome), h('p', {}, daVez.situacao), !doExemplo() && h('a', { class: 'botao principal', href: '#trilhas?t=' + encodeURIComponent(daVez.t.id) }, 'Abrir a trilha')].filter(Boolean));
    legenda.hidden = false;
  }

  /* ---------- o livro na mão ---------- */

  const extraDe = l => { const bib = biblioteca(); return { biblioteca: bib.nome, lugar: descreverLocal(l.local, bib.moveis) || '', leitura: STATUS[l.status] || '', trilhas: trilhas().flatMap(t => t.passos.filter(p => p.livroId === l.id).map(p => `${t.nome}, ${dizerLugar(t, p.id)}`)) }; };
  /** A parte da tela que o painel deixa livre para o livro. */
  function arrumarArea() {
    const L = tela.clientWidth, A = tela.clientHeight, r = mao.getBoundingClientRect(), t = tela.getBoundingClientRect(), topo = (document.getElementById('navegacao')?.getBoundingClientRect().bottom || 0) - t.top + 14;
    volume.area = L / A < .8 || L < 860 ? { x: 0, y: 14, l: L, a: Math.max(180, r.top - t.top - 14) } : { x: 0, y: topo, l: r.left - t.left, a: A - topo - 20 };
  }
  function tirar(id, { vira = 0 } = {}) {
    const l = lerLivro(id); if (!l) return;
    const de = vira ? null : atrio.naTela(id);
    esconderDica(); legenda.hidden = true; pegouEm = performance.now(); naMao = id; largaMao ||= porCima(guardar); atrio.apontar(null); pintarMao(l); mao.hidden = false; el.classList.add('at-com-livro'); arrumarArea();
    volume.pegar(l, extraDe(l), de, { vira }); atrio.esconder(id); atrio.acordar();
    if (!vira) { voltaPara = document.activeElement; mao.focus({ preventScroll: true }); }
  }
  let largaMao = null, largaPerto = null;   // o gesto de voltar devolve o livro e depois afasta da estante
  let pegouEm = 0;   // o segundo toque de um toque duplo não abre nem devolve o livro que acabou de sair
  function guardar() {
    if (!naMao) return; const id = naMao; naMao = null; largaMao?.(); largaMao = null;
    // devolve no lugar em que o livro está agora, que pode ter mudado
    const de = atrio.p.lugares.has(id) ? atrio.naTela(id) : null; mao.hidden = true; el.classList.remove('at-com-livro');
    volume.largar(de, () => { if (!naMao) { atrio.esconder(null); atrio.apontar(null); } }); atrio.acordar(); pintarLugar(); palco.focus({ preventScroll: true });
  }
  function vizinho(sentido) {
    const o = atrio.p.livros, i = o.findIndex(l => l.id === naMao), l = o[(i + sentido + o.length) % o.length]; if (!l || l.id === naMao) return;
    atrio.irAte(l.id); if (!atrio.calmo) atrio.quer.d = atrio.longe; tirar(l.id, { vira: sentido }); pintarLugar();
  }
  function pintarMao(l) {
    const m = medidasDe(l), aberto = volume.abrir > 0 && volume.livro?.id === l.id, foco = mao.contains(document.activeElement) && document.activeElement.dataset.foco;
    const abre = h('button', { type: 'button', class: 'principal', 'data-foco': 'abre', onclick: () => abrirOuFechar() }, aberto ? 'Fechar o livro' : 'Abrir o livro');
    mao.replaceChildren(h('header', {}, h('div', {}, h('h2', {}, nome(l)), l.autores.length > 0 && h('p', { class: 'at-autor' }, l.autores.join(', ')), estrelas(l.avaliacao)),
      h('span', { class: 'at-vizinhos' }, h('button', { type: 'button', class: 'so-icone', 'aria-label': 'Livro anterior', 'data-foco': 'antes', onclick: () => vizinho(-1) }, icone('antes')), h('button', { type: 'button', class: 'so-icone', 'aria-label': 'Próximo livro', 'data-foco': 'depois', onclick: () => vizinho(1) }, icone('depois')),
        h('button', { type: 'button', class: 'so-icone', 'aria-label': 'Devolver à estante', 'data-foco': 'fecha', onclick: guardar }, icone('fechar')))),
    h('p', { class: 'at-dados numero' }, [l.tema, `${cm(m.altura)} × ${cm(m.espessura)} cm` + (m.estimadas.includes('altura') ? ', estimado' : ''), descreverLocal(l.local, biblioteca().moveis)].filter(Boolean).join(', ')),
    h('div', { class: 'at-status', role: 'group', 'aria-label': 'Leitura' }, Object.entries(STATUS).map(([v, n]) => h('button', { type: 'button', 'aria-pressed': String(l.status === v), 'data-foco': v, onclick: () => marcar(l.id, l.status === v ? '' : v) }, n))),
    h('div', { class: 'at-acoes' }, abre, !doExemplo() && h('button', { type: 'button', 'data-foco': 'ficha', onclick: () => aoFicha(l.id) }, 'Editar a ficha')));
    if (foco) mao.querySelector(`[data-foco="${foco}"]`)?.focus({ preventScroll: true });
  }
  function abrirOuFechar() { volume.abrir = volume.abrir ? 0 : 1; const l = lerLivro(naMao); if (l) pintarMao(l); atrio.acordar(); }
  async function marcar(id, status) {
    const era = lerLivro(id)?.status, ex = doExemplo()?.livros.find(l => l.id === id);
    if (ex) { ex.status = status; atrio.u.uLidos.value = doExemplo().livros.filter(l => l.status === 'lido').length; pintarMao(ex); }
    else try { await D.salvarLivro({ id, status }); } catch (e) { console.error(e); aviso('Não foi possível guardar. Tente de novo.'); return; }
    if (status === 'lido' && era !== 'lido') aviso('Mais uma estrela de ouro na cúpula.', { acao: { texto: 'Ver', fn: () => { guardar(); atrio.olharCupula(); setTimeout(() => { if (atrio.quer.y > 4) { atrio.olharCupula(false); pintarLugar(); } }, 5200); } } });
  }

  /* ---------- apontar, tocar e teclado ---------- */

  function mostrarDica(id, x, y) {
    const l = livros.find(b => b.id === id); if (!l) return esconderDica();
    dica.replaceChildren(h('strong', {}, curto(nome(l), 70)), l.autores[0] && h('span', {}, l.autores[0])); dica.hidden = false;
    const r = el.getBoundingClientRect(), t = dica.getBoundingClientRect(), px = x - r.left, py = y - r.top;
    dica.style.transform = `translate(${Math.max(8, Math.min(r.width - t.width - 8, px - t.width / 2))}px, ${py - t.height - 26 > 8 ? py - t.height - 26 : py + 26}px)`;
  }
  function esconderDica() { dica.hidden = true; }
  const teclasDaMao = tecla => ({ Escape: guardar, ArrowLeft: () => vizinho(-1), ArrowRight: () => vizinho(1) }[tecla]);
  let aponta = null;   // o livro escolhido pelo teclado
  function teclado(e) {
    if (e.target !== palco || e.ctrlKey || e.metaKey || e.altKey) return;
    // com um livro na mão, as teclas são dele, onde quer que o foco esteja
    if (naMao) { const f = teclasDaMao(e.key); if (f) { e.preventDefault(); f(); } return; }
    const o = atrio.p.livros, i = o.findIndex(l => l.id === aponta);
    const ir = l => { if (!l) return; aponta = l.id; atrio.irAte(l.id); atrio.apontar(l.id); pintarLugar(); const g = atrio.p.vaos[atrio.p.lugares.get(l.id).vao].grupo; anuncio.textContent = `${nome(l)}${l.autores.length ? ', ' + l.autores.join(', ') : ''}. ${g.rotulo}, ${g.livros.indexOf(l) + 1} de ${g.livros.length}.`; setTimeout(() => { if (aponta === l.id) { const q = atrio.naTela(l.id); if (q) mostrarDica(l.id, q.x + tela.getBoundingClientRect().left, q.y - q.alto / 2 + tela.getBoundingClientRect().top + 14); } }, atrio.calmo ? 0 : 520); };
    const noVao = atrio.p.vaos[atrio.vao]?.grupo.livros[0];
    const f = { ArrowRight: () => ir(i < 0 ? noVao || o[0] : o[(i + 1) % o.length]), ArrowLeft: () => ir(i < 0 ? noVao || o.at(-1) : o[(i - 1 + o.length) % o.length]), PageDown: () => andar(1), PageUp: () => andar(-1), Home: () => ir(o[0]), End: () => ir(o.at(-1)),
      Enter: () => aponta && tirar(aponta), ' ': () => aponta && tirar(aponta), Escape: () => { aponta = null; esconderDica(); atrio.apontar(null); legenda.hidden = true; atrio.afastar(); pintarLugar(); } }[e.key];
    if (f) { e.preventDefault(); f(); }
  }
  palco.addEventListener('keydown', teclado); palco.addEventListener('blur', () => { if (aponta) { aponta = null; esconderDica(); if (!naMao) atrio.apontar(null); } });
  mao.addEventListener('keydown', e => { const f = teclasDaMao(e.key); if (f) { e.preventDefault(); f(); } });

  Object.assign(avisos, {
    aoTocar: id => { aprendeu(); tirar(id); }, aoApontar: (id, x, y) => (id ? mostrarDica(id, x, y) : esconderDica()), aoVirar: () => { aprendeu(); legenda.hidden = true; pintarLugar(); },
    aoTocarAgua: dizerTrilha, aoTocarVolume: dentro => { if (performance.now() - pegouEm < 480) return; dentro ? abrirOuFechar() : guardar(); }, aoPerder: () => { sala = null; falhou = true; aoPerder(); },
  });
  function aprendeu() { if (!dicaVista) { dicaVista = true; salvarPreferencia('atrio.dica', true); ensina.remove(); } }

  /* ---------- vida ---------- */

  const observador = new ResizeObserver(() => { atrio.medir(); if (naMao) arrumarArea(); });
  observador.observe(palco);
  const aoVoltar = () => { document.hidden ? atrio.desligar() : atrio.ligar(); };
  document.addEventListener('visibilitychange', aoVoltar);

  return { el, get naMao() { return naMao; }, semResultado(sim) { nada.hidden = !sim; },
    /** Mostra estes grupos. `lidos` são as estrelas acesas na cúpula, uma por livro lido, esteja ou não na estante. Só anima quando a ordem ou os livros mudaram. */
    mostrar(novos, todos, lidos) {
      const assina = gs => gs.map(g => g.rotulo + ':' + g.livros.map(l => l.id).join()).join('|') + jeito, igual = !primeira && assina(novos) === assina(grupos);
      const desenho = l => [l.titulo, l.autores, l.cor, l.capa, l.altura, l.largura, l.espessura, l.tema, l.id].join(), mesmos = igual && novos.flatMap(g => g.livros).map(desenho).join() === livros.map(desenho).join();
      grupos = novos; livros = novos.flatMap(g => g.livros);
      if (mesmos) { atrio.u.uLidos.value = lidos; atrio.acordar(); }
      else {
        // quem estava olhando um tema continua nele; se o tema saiu, por uma busca ou outra ordem, a sala vira para o primeiro nicho com livros
        const era = atrio.p?.vaos[atrio.vao]?.grupo.rotulo; atrio.definir(novos, { jeito, lidos, animar: !igual && !(primeira && atrio.p && assina(novos) === atrio.assinatura) });
        const vai = Math.max(0, atrio.p.vaos.findIndex(v => v.grupo.rotulo === era)); if (atrio.p.vaos.length && atrio.p.vaos[atrio.vao]?.grupo.rotulo !== atrio.p.vaos[vai].grupo.rotulo) atrio.virar(vai);
      }
      atrio.assinatura = assina(novos); convite.hidden = todos.length > 0; ensina.hidden = !todos.length; faixaExemplo.hidden = !doExemplo();
      if (primeira) { atrio.medir(); atrio.ligar(); }
      primeira = false; planta.desenhar(); daVez = mosaicoDaVez(trilhas(), id => lerLivro(id)); atrio.mosaico(daVez?.tela || null); pintarLugar();
      if (naMao) { const l = lerLivro(naMao); if (!l || !atrio.p.lugares.has(naMao)) guardar(); else { pintarMao(l); volume.atualizar(l, extraDe(l)); atrio.esconder(naMao); } }
    },
    parar() { largaMao?.(); largaPerto?.(); observador.disconnect(); document.removeEventListener('visibilitychange', aoVoltar); atrio.desligar(); volume.largar(null, null); volume.k = 0; atrio.esconder(null); atrio.apontar(null); for (const k of Object.keys(avisos)) delete avisos[k]; },
  };
}

/** Para os testes: a sala montada, se houver. */
export const atrioDeTeste = () => sala?.atrio || null;
