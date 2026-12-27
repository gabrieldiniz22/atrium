// O mosaico de uma trilha. Cada passo é um pedaço do desenho; ler o livro assenta as pedras daquele pedaço, na cor do livro.
// Ninguém sabe que figura é antes de ela aparecer.
import { h } from '../ui.js';
import { agora, dizerLugar, fechado, nomeDoPasso } from '../trilhas.js';
import { ajustar, claridade } from '../cor.js';
import { corDoLivro } from './encadernar.js';
import { sorteio } from './sorteio.js';
import { FIGURAS } from './figuras.js';

const B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', VALOR = Object.fromEntries([...B].map((c, i) => [c, i]));
const lidas = new Map();
/** As pedras de uma figura: [{x, y, giro, cor}], com x e y de -1 a 1. */
export function pedrasDe(nome) {
  if (!lidas.has(nome)) { const t = FIGURAS[nome].pedras, n = i => (VALOR[t[i]] * 64 + VALOR[t[i + 1]]) / 4095 * 2 - 1; lidas.set(nome, Array.from({ length: t.length / 6 }, (_, i) => ({ x: n(i * 6), y: n(i * 6 + 2), giro: VALOR[t[i * 6 + 4]] / 64 * Math.PI / 2, cor: Number(t[i * 6 + 5]) }))); }
  return lidas.get(nome);
}
/** A figura de uma trilha: sempre a mesma, sorteada pela identidade dela. */
export const figuraDe = id => { const nomes = Object.keys(FIGURAS); return nomes[Math.floor(sorteio('figura ' + id)() * nomes.length)]; };

/** Reparte as pedras em `n` pedaços vizinhos e parecidos em tamanho. Devolve o número do pedaço de cada pedra, em volta do centro. */
export function repartir(pedras, n, semente = '') {
  if (n < 2) return pedras.map(() => 0);
  const r = sorteio('pedacos ' + semente + n), giro = r() * 6.28, dentro = n > 5 ? Math.max(1, Math.round(n * .28)) : 0;
  let cs = Array.from({ length: n }, (_, i) => (i < n - dentro ? [Math.cos(giro + i / (n - dentro) * 6.2832) * .68, Math.sin(giro + i / (n - dentro) * 6.2832) * .68] : [Math.cos(giro + 1 + i / dentro * 6.2832) * (dentro > 1 ? .26 : 0), Math.sin(giro + 1 + i / dentro * 6.2832) * (dentro > 1 ? .26 : 0)]));
  let de = [];
  for (let v = 0; v < 12; v++) {
    de = pedras.map(p => { let m = 9, k = 0; cs.forEach(([x, y], i) => { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < m) { m = d; k = i; } }); return k; });
    const s = cs.map(() => [0, 0, 0]); pedras.forEach((p, i) => { const q = s[de[i]]; q[0] += p.x; q[1] += p.y; q[2]++; }); cs = cs.map((c, i) => (s[i][2] ? [s[i][0] / s[i][2], s[i][1] / s[i][2]] : c));
  }
  return de;
}

const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));

export class Mosaico {
  constructor(lado = 720) { this.tela = document.createElement('canvas'); this.tela.width = this.tela.height = this.lado = lado; this.ctx = this.tela.getContext('2d'); this.luz = [-.5, -.7]; this.caindo = new Map(); this.realce = null; }

  definir(t, livroDe) {
    this.t = t; const nome = figuraDe(t.id), pedras = pedrasDe(nome), n = t.passos.length, chave = t.id + n, r = sorteio('pedra ' + t.id);
    if (chave !== this.chave) {
      this.chave = chave; this.de = repartir(pedras, n, t.id);
      this.pedras = pedras.map((p, i) => ({ ...p, i, k: this.de[i], tom: (r() - .5) * 2, ix: r() - .5, iy: r() - .5, sorte: r(), alto: .95 + r() * .1 }));
      this.meios = t.passos.map((_, k) => { let x = 0, y = 0, q = 0; for (const p of this.pedras) if (p.k === k) { x += p.x; y += p.y; q++; } return [x / q || 0, y / q || 0]; });
    }
    const fig = FIGURAS[nome].cores.map(rgb), proximo = t.passos.find(p => !p.estado)?.id;
    this.passos = t.passos.map(p => {
      const l = livroDe(p.livroId), cor = l ? corDoLivro(l) : '#7d7a72', L = claridade(cor), fundo = rgb(ajustar(cor, { fixo: Math.min(.60, Math.max(.34, L)), vivo: 1.05 }));
      // o que não foi lido até o fim aparece incompleto; o que foi deixado, em pedra sem cor
      return { p, fundo, parte: { lido: 1, parte: .62, deixado: 1, lendo: .22 }[p.estado] || 0, cinza: p.estado === 'deixado', proximo: p.id === proximo };
    });
    this.fig = fig;
  }
  /** Assenta as pedras de um passo, uma a uma. */
  assentar(passoId, agora = performance.now()) { this.caindo.set(passoId, agora); }

  pintar(agoraMs = performance.now()) {
    const { ctx: c, lado: S } = this, M = S / 2, R = M * .855, tam = R * Math.sqrt(Math.PI / 1750) * .885, [lx, ly] = this.luz; let mexe = false;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, S, S); c.save(); c.beginPath(); c.arc(M, M, M - 1, 0, 7); c.clip();
    c.fillStyle = '#6f6558'; c.fillRect(0, 0, S, S);
    // o leito de argamassa, com as marcas de quem preparou
    c.fillStyle = '#a2937b'; c.beginPath(); c.arc(M, M, R * 1.008, 0, 7); c.fill();
    const r = sorteio('leito'); for (let i = 0; i < 420; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * R; c.fillStyle = i % 2 ? 'rgba(70,55,35,.09)' : 'rgba(255,245,220,.10)'; c.fillRect(M + Math.cos(a) * d, M + Math.sin(a) * d, 1 + r() * S * .012, 1 + r() * 2); }
    c.strokeStyle = 'rgba(110,50,25,.30)'; c.lineWidth = S * .0022; for (const k of [.33, .66]) { c.beginPath(); c.arc(M, M, R * k, 0, 7); c.stroke(); } for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; c.beginPath(); c.moveTo(M + Math.cos(a) * R, M + Math.sin(a) * R); c.lineTo(M - Math.cos(a) * R, M - Math.sin(a) * R); c.stroke(); }
    const pedra = (x, y, g, t, [cr, cg, cb], f) => { const co = Math.cos(g) * t / 2, se = Math.sin(g) * t / 2; c.setTransform(co, se, -se, co, x, y); c.fillStyle = `rgb(${cr * f | 0},${cg * f | 0},${cb * f | 0})`; c.fillRect(-1, -1, 2, 2); c.fillStyle = `rgba(255,248,225,${.05 + Math.max(0, f - 1) * .5})`; c.fillRect(-1, -1, 2, .34); };
    // a moldura: ouro, onda e ouro
    const linhas = 5, tm = M * .134 / linhas; for (let j = 0; j < linhas; j++) { const d = R * 1.02 + tm * (j + .5), q = Math.round(6.2832 * d / tm); for (let i = 0; i < q; i++) { const a = i / q * 6.2832, on = Math.sin(a * 28) * 1.25 + 2; const cor = j === 0 || j === linhas - 1 ? [196, 146, 52] : Math.abs(j - on) < .8 ? [232, 220, 190] : [24, 48, 112], h1 = ((i * 73 + j * 37) % 17) / 17 - .5; pedra(M + Math.cos(a) * d, M + Math.sin(a) * d, a, tm * .86, cor, 1 + h1 * .24 + (Math.cos(a) * lx + Math.sin(a) * ly) * .10); } }
    const vivos = this.passos.length ? this.passos : null;
    if (vivos) for (const p of this.pedras) {
      const s = this.passos[p.k], x = M + p.x * R, y = M + p.y * R, inicio = this.caindo.get(s.p.id), realce = this.realce === s.p.id;
      let k = p.sorte < s.parte ? 1 : 0, alto = 0;
      if (k && inicio != null) { const m = this.meios[p.k], atraso = Math.hypot(p.x - m[0], p.y - m[1]) * 1500 + p.sorte * 420, v = (agoraMs - inicio - atraso) / 260; if (v < 1) mexe = true; if (v <= 0) k = 0; else if (v < 1) alto = (1 - v) ** 2; }
      if (!k) { if (s.proximo || realce) { c.setTransform(1, 0, 0, 1, x, y); c.fillStyle = realce ? 'rgba(255,250,235,.50)' : 'rgba(255,250,235,.26)'; c.beginPath(); c.arc(0, 0, tam * (realce ? .26 : .19), 0, 7); c.fill(); } continue; }
      let cor = p.cor ? this.fig[p.cor - 1] : s.fundo; if (s.cinza) { const m = cor[0] * .3 + cor[1] * .55 + cor[2] * .15; cor = [m * .82 + 34, m * .80 + 33, m * .76 + 31]; }
      const f = 1 + p.tom * (p.cor ? .11 : .17) + (p.ix * lx + p.iy * ly) * .42 + (realce ? .16 : 0) + alto * .5;
      pedra(x, y - alto * S * .07, p.giro + p.ix * .13 + alto * p.tom, tam * p.alto * (1 + alto * .9), cor, f);
    }
    // sombra da borda, que dá fundura
    c.setTransform(1, 0, 0, 1, 0, 0); const g = c.createRadialGradient(M, M, R * .86, M, M, R * 1.02); g.addColorStop(0, 'rgba(20,12,5,0)'); g.addColorStop(1, 'rgba(20,12,5,.34)'); c.fillStyle = g; c.beginPath(); c.arc(M, M, R * 1.012, 0, 7); c.fill(); c.restore();
    if (!mexe) this.caindo.clear();
    return mexe;
  }
  /** O passo dono da pedra que está neste ponto, com x e y de 0 a 1. */
  passoEm(x, y) { const px = (x * 2 - 1) / .855, py = (y * 2 - 1) / .855; if (Math.hypot(px, py) > 1 || !this.passos?.length) return null; let m = 9, k = -1; for (const p of this.pedras) { const d = (p.x - px) ** 2 + (p.y - py) ** 2; if (d < m) { m = d; k = p.k; } } return this.passos[k]?.p || null; }
}

/** A trilha que aparece no fundo da água: a que está em leitura ou a mexida por último. */
export function mosaicoDaVez(trilhas, livroDe) {
  const lendo = t => t.passos.some(p => p.estado === 'lendo'), t = trilhas.filter(x => x.passos.length && !x.encerradaEm).sort((a, b) => lendo(b) - lendo(a) || b.alteradoEm - a.alteradoEm)[0] || trilhas.filter(x => x.passos.some(fechado)).sort((a, b) => b.alteradoEm - a.alteradoEm)[0];
  if (!t) return null;
  const m = new Mosaico(1024); m.definir(t, livroDe); m.pintar(0);
  const a = agora(t).passo;
  return { t, tela: m.tela, situacao: !a ? 'O mosaico está completo.' : (a.estado ? 'Em leitura: ' : 'O próximo: ') + nomeDoPasso(a, livroDe(a.livroId)) };
}

/**
 * O mosaico em uma tela do app: acompanha a luz do ponteiro, mostra de quem é cada pedaço e avisa quando se toca em um.
 * `el.desenhar(t, livroDe, {assentar})` pode ser chamada quantas vezes for preciso.
 */
export function criarMosaico({ aoTocar = null, parado = false } = {}) {
  const m = new Mosaico(parado ? 420 : Math.min(1100, Math.round(560 * Math.min(2, devicePixelRatio || 1)))), rotulo = h('div', { class: 'mo-rotulo', 'aria-hidden': 'true' }), el = h('div', { class: 'mo-mosaico', role: 'img' }, m.tela, !parado && rotulo);
  const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches; let quadro = 0, quer = [...m.luz], livroDe = () => null;
  const laco = () => { quadro = 0; if (!m.t) return; m.luz[0] += (quer[0] - m.luz[0]) * .14; m.luz[1] += (quer[1] - m.luz[1]) * .14; const vai = m.pintar(); if (vai || Math.hypot(quer[0] - m.luz[0], quer[1] - m.luz[1]) > .01) pedir(); };
  const pedir = () => { if (!quadro) quadro = requestAnimationFrame(laco); };
  el.desenhar = (t, de, { assentar = '' } = {}) => { livroDe = de; m.definir(t, de); if (assentar && !calmo) m.assentar(assentar); m.pintar(); pedir(); };
  if (!parado) {
    const em = e => { const r = m.tela.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    el.addEventListener('pointermove', e => { const [x, y] = em(e); if (!calmo) quer = [(x - .5) * 2.2, (y - .5) * 2.2]; const p = m.passoEm(x, y); m.realce = p?.id || null; el.style.cursor = p && aoTocar ? 'pointer' : ''; rotulo.textContent = p ? nomeDoPasso(p, livroDe(p.livroId)) + (p.nota ? ': ' + p.nota : '') : ''; rotulo.classList.toggle('visivel', !!p); rotulo.style.left = x * 100 + '%'; rotulo.style.top = y * 100 + '%'; rotulo.style.translate = `${-x * 100}% ${y < .3 ? '26px' : 'calc(-100% - 18px)'}`; pedir(); });
    el.addEventListener('pointerleave', () => { m.realce = null; quer = [-.5, -.7]; rotulo.classList.remove('visivel'); pedir(); });
    if (aoTocar) el.addEventListener('click', e => { const p = m.passoEm(...em(e)); if (p) aoTocar(p); });
  }
  return el;
}
export { dizerLugar };
