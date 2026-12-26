// Peças de livro usadas em mais de uma tela: a lombada em proporção, a escolha de cor e a de formato.
import { h, icone, aviso } from '../ui.js';
import { medidasDe } from '../modelo.js';
import { livros } from '../dados.js';
import { corDaImagem, CORES_COMUNS } from '../cor.js';
import { capa as desenhoDaCapa, desenharLombada, tela } from '../atrio/encadernar.js';

export const cm = n => (n == null ? '' : String(Math.round(n * 100) / 100).replace('.', ','));
export const semTitulo = l => l.titulo || (l.isbn ? 'ISBN ' + l.isbn : 'Livro sem título');

/** Preto ou branco, o que der mais contraste sobre a cor. */
export function letraSobre(cor) {
  const [r, g, b] = [1, 3, 5].map(i => { const c = parseInt(cor.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
  return .2126 * r + .7152 * g + .0722 * b > .179 ? '#111' : '#fff';
}

/** A lombada em proporção: `escala` é quantos px valem 1 cm. */
export function lombada(livro, escala, { titulo = false } = {}) {
  const m = medidasDe(livro), largura = Math.max(4, m.espessura * escala);
  if (titulo && livro.cor && largura >= 8) {
    const c = tela(m.espessura, m.altura, escala * Math.min(3, devicePixelRatio || 1)); desenharLombada(c, livro, m.espessura, m.altura);
    c.canvas.style.cssText = `width:${largura}px;height:${m.altura * escala}px`; c.canvas.className = 'fi-lombada'; c.canvas.setAttribute('aria-hidden', 'true');
    return c.canvas;
  }
  return h('span', {
    class: 'fi-lombada' + (livro.cor ? '' : ' fi-sem-cor'), 'aria-hidden': 'true',
    style: { width: largura + 'px', height: m.altura * escala + 'px', ...(livro.cor ? { backgroundColor: livro.cor, color: letraSobre(livro.cor) } : {}) },
  }, titulo && largura >= 13 ? h('span', {}, livro.titulo) : null);
}

/** A capa que o Atrium desenha para o livro, enquanto não há foto dela. */
export function capaDesenhada(livro, escala) { const c = desenhoDaCapa(livro, escala); c.classList.add('fi-capa'); c.setAttribute('aria-hidden', 'true'); return c; }

/** A foto da capa, se a base tiver uma que abra; senão, a desenhada. */
export function capaDe(livro, escala) {
  const m = medidasDe(livro);
  return livro.capa ? h('img', {
    class: 'fi-capa', src: livro.capa, alt: '', referrerpolicy: 'no-referrer', style: { height: m.altura * escala + 'px', width: m.largura * escala + 'px' }, onerror: e => e.target.replaceWith(capaDesenhada(livro, escala)),
  }) : capaDesenhada(livro, escala);
}

/**
 * Amostras para tocar, cor livre e foto da lombada. `livro()` devolve o livro de agora; `guardar(mudanca)` devolve
 * uma promessa que vale verdadeiro quando guardou. Devolve {el, pintar}.
 */
export function seletorDeCor({ livro, guardar }) {
  const amostras = CORES_COMUNS.map(c => h('button', {
    type: 'button', class: 'fi-amostra', title: c.nome, 'aria-label': c.nome[0].toUpperCase() + c.nome.slice(1), style: { '--amostra': c.cor },
    onclick: () => guardar({ cor: c.cor, corOrigem: 'manual' }),
  }));
  const livre = h('input', { type: 'color', 'aria-label': 'Escolher outra cor', onchange: () => guardar({ cor: livre.value, corOrigem: 'manual' }) });
  const tirar = h('button', { type: 'button', class: 'simples', onclick: () => guardar({ cor: null, corOrigem: null }) }, 'Tirar a cor');
  const foto = h('input', {
    type: 'file', accept: 'image/*', capture: 'environment', class: 'fi-escondido',
    onchange: async () => {
      const [arquivo] = foto.files;
      foto.value = '';
      if (!arquivo) return;
      const cor = await corDaImagem(arquivo);
      if (!cor) { aviso('Não deu para ler a cor desta foto. Tire outra, com a lombada no meio e boa luz.'); return; }
      if (await guardar({ cor, corOrigem: 'lombada' })) aviso('Cor tirada da foto. A foto não foi guardada.');
    },
  });
  const origem = h('small', {});
  const pintar = () => {
    const l = livro();
    CORES_COMUNS.forEach((c, i) => amostras[i].setAttribute('aria-pressed', String(l.cor === c.cor)));
    livre.value = l.cor || '#808080';
    tirar.hidden = !l.cor;
    origem.textContent = !l.cor ? 'Sem cor ainda. Toque na mais parecida ou fotografe a lombada, com ela no meio da foto.'
      : { capa: 'Cor tirada da capa. A lombada pode ser diferente.', lombada: 'Cor tirada da foto da lombada.' }[l.corOrigem] || 'Cor escolhida por você.';
  };
  pintar();
  return { pintar, el: h('fieldset', { class: 'fi-grupo' }, h('legend', {}, 'Cor da lombada'),
    h('div', { class: 'fi-amostras' }, amostras, h('label', { class: 'fi-livre', title: 'Outra cor' }, livre)),
    origem,
    h('div', { class: 'acoes' }, h('label', { class: 'botao fi-foto' }, foto, icone('camera', 20), 'Fotografar a lombada'), tirar)) };
}

// Largura e altura dos formatos mais comuns no Brasil, em cm
const FORMATOS = [[11, 18], [13, 20], [14, 21], [16, 23], [17, 24], [21, 28]];

/** Formatos para tocar, em proporção. Os que a pessoa mais usou e não são comuns entram na lista. */
export function seletorDeFormato({ livro, guardar }) {
  const conta = new Map();
  for (const l of livros()) if (l.altura && l.largura) { const k = l.largura + 'x' + l.altura; conta.set(k, (conta.get(k) || 0) + 1); }
  const comuns = new Set(FORMATOS.map(f => f.join('x')));
  const seus = [...conta].filter(([k, n]) => n > 1 && !comuns.has(k)).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => k.split('x').map(Number));
  const lista = [...FORMATOS, ...seus].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const botoes = lista.map(([largura, altura]) => h('button', {
    type: 'button', class: 'fi-formato', 'aria-label': `${cm(largura)} de largura por ${cm(altura)} de altura`, onclick: () => guardar({ largura, altura }),
  }, h('span', { class: 'fi-folha', style: { width: largura * 1.5 + 'px', height: altura * 1.5 + 'px' } }), h('span', { class: 'numero' }, `${cm(largura)} × ${cm(altura)}`)));
  const pintar = () => { const l = livro(); lista.forEach(([largura, altura], i) => botoes[i].setAttribute('aria-pressed', String(l.largura === largura && l.altura === altura))); };
  pintar();
  return { pintar, el: h('div', { class: 'fi-formatos', role: 'group', 'aria-label': 'Formatos comuns, largura por altura' }, botoes) };
}

/* ---------- a nota ---------- */

export const dizerNota = n => `${String(n).replace('.', ',')} de 5`;
/** A nota em estrelas, só para ver. Sem nota, nada. */
export const estrelas = n => (n > 0 ? h('span', { class: 'estrelas', role: 'img', 'aria-label': `Nota ${dizerNota(n)}`, style: { '--n': n } }) : null);
/** Escolhe a nota: um toque, um arrasto ou as setas do teclado, de meia em meia estrela. `gravar(n)` recebe 0 para tirar. Devolve {el, pintar}. */
export function campoDeNota({ ler, gravar }) {
  const texto = h('span', { class: 'numero' }), faixa = h('input', { type: 'range', min: 0, max: 5, step: .5, 'aria-label': 'Sua nota' }), vista = h('span', { class: 'estrelas', 'aria-hidden': 'true' });
  const tirar = h('button', { type: 'button', class: 'simples', onclick: () => { gravar(0); faixa.focus(); } }, 'Tirar a nota');
  const mostrar = n => { vista.style.setProperty('--n', n); texto.textContent = n ? String(n).replace('.', ',') : ''; faixa.setAttribute('aria-valuetext', n ? dizerNota(n) : 'Sem nota'); tirar.hidden = !n; };
  const pintar = () => { faixa.value = ler(); mostrar(ler()); };
  // o controle do navegador conta a partir do meio do pino; aqui vale a estrela em que o dedo está
  const doDedo = e => { const r = vista.getBoundingClientRect(), n = Math.max(.5, Math.min(5, Math.ceil((e.clientX - r.left) / r.width * 10) / 2)); faixa.value = n; mostrar(n); return n; };
  let arrasta = false;
  faixa.addEventListener('pointerdown', e => { e.preventDefault(); faixa.focus({ preventScroll: true }); arrasta = true; faixa.setPointerCapture(e.pointerId); doDedo(e); });
  faixa.addEventListener('pointermove', e => { if (arrasta) doDedo(e); });
  faixa.addEventListener('pointerup', e => { if (arrasta) { arrasta = false; gravar(doDedo(e)); } });
  faixa.addEventListener('pointercancel', () => { arrasta = false; pintar(); });
  faixa.addEventListener('input', () => { mostrar(Number(faixa.value)); }); faixa.addEventListener('change', () => { if (!arrasta) gravar(Number(faixa.value)); });
  pintar();
  return { el: h('div', { class: 'nota' }, h('span', { class: 'nota-faixa' }, vista, faixa), texto, tirar), pintar };
}
