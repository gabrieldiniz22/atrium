// A sala: nichos, colunas, arcos, cúpula e piso, em uma malha só. Cada ponto leva o número do material, que `glsl.js` pinta.
import { BufferGeometry, Float32BufferAttribute } from '../../vendor/three.min.js';
import { NICHO, noMundo } from './planta.js';
import { sorteio } from './sorteio.js';

export const PISO = .1, AGUA = .035, DOMO = 3.56;
export const raioDaAgua = p => p.R - .42;

class Obra {
  constructor(p) { this.p = p; this.pos = []; this.nor = []; this.uv = []; this.mat = []; this.teto = []; this.idx = []; }
  ponto(w, n, u, m, teto) { this.pos.push(...w); this.nor.push(...n); this.uv.push(...u); this.mat.push(m); this.teto.push(teto); return this.mat.length - 1; }
  /** Quatro cantos já no mundo. */
  quatro(ws, n, uvs, m, teto = 0) { const i = ws.map((w, k) => this.ponto(w, Array.isArray(n[0]) ? n[k] : n, uvs[k], m, Array.isArray(teto) ? teto[k] : teto)); this.idx.push(i[0], i[1], i[2], i[0], i[2], i[3]); }
  /** Direção do nicho para o mundo. */
  rumo(v, [x, y, z]) { const t = v * this.p.passoAng, s = Math.sin(t), c = Math.cos(t); return [c * x - s * z, y, s * x + c * z]; }
  /** Retângulo de frente para o centro. */
  frente(v, x0, x1, y0, y1, z, m, teto = 0, uv = null) {
    const W = (x, y) => noMundo(this.p, v, x, y, z), q = uv || [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    this.quatro([W(x0, y0), W(x1, y0), W(x1, y1), W(x0, y1)], this.rumo(v, [0, 0, 1]), q, m, teto);
  }
  caixa(v, x0, x1, y0, y1, z0, z1, m, teto = 0, lados = 'fcbed') {
    const W = (x, y, z) => noMundo(this.p, v, x, y, z), R = n => this.rumo(v, n);
    if (lados.includes('f')) this.frente(v, x0, x1, y0, y1, z1, m, teto);
    if (lados.includes('c')) this.quatro([W(x0, y1, z1), W(x1, y1, z1), W(x1, y1, z0), W(x0, y1, z0)], R([0, 1, 0]), [[x0, 0], [x1, 0], [x1, z1 - z0], [x0, z1 - z0]], m, teto);
    if (lados.includes('b')) this.quatro([W(x0, y0, z1), W(x1, y0, z1), W(x1, y0, z0), W(x0, y0, z0)], R([0, -1, 0]), [[x0, 0], [x1, 0], [x1, z1 - z0], [x0, z1 - z0]], m, teto && y0);
    if (lados.includes('e')) this.quatro([W(x0, y0, z0), W(x0, y0, z1), W(x0, y1, z1), W(x0, y1, z0)], R([-1, 0, 0]), [[z0, y0], [z1, y0], [z1, y1], [z0, y1]], m, teto);
    if (lados.includes('d')) this.quatro([W(x1, y0, z0), W(x1, y0, z1), W(x1, y1, z1), W(x1, y1, z0)], R([1, 0, 0]), [[z0, y0], [z1, y0], [z1, y1], [z0, y1]], m, teto);
  }
  /** Peça torneada: perfil [[raio, altura]...] em torno de um eixo vertical no ponto `c`. */
  torno(c, perfil, seg, m, { teto = 0, dentro = false, de = 0, ate = Math.PI * 2, uvx = 1, uvs = null } = {}) {
    const base = this.mat.length, H = perfil.at(-1)[1] - perfil[0][1] || 1, k = perfil.length;
    perfil.forEach(([r, y], i) => {
      const a = perfil[Math.max(0, i - 1)], b = perfil[Math.min(k - 1, i + 1)], tr = b[0] - a[0], ty = b[1] - a[1], q = Math.hypot(tr, ty) || 1, s = dentro ? -1 : 1;
      for (let j = 0; j <= seg; j++) { const t = de + (ate - de) * j / seg, S = Math.sin(t), C = -Math.cos(t); this.ponto([c[0] + S * r, c[1] + y, c[2] + C * r], [S * ty / q * s, -tr / q * s, C * ty / q * s], [j / seg * uvx, uvs ? uvs[i] : (y - perfil[0][1]) / H], m, teto); }
    });
    for (let i = 0; i < k - 1; i++) for (let j = 0; j < seg; j++) { const a = base + i * (seg + 1) + j, b = a + seg + 1; this.idx.push(a, a + 1, b + 1, a, b + 1, b); }
  }
  /** Haste reta entre dois pontos do mundo, com raio em cada ponta. */
  haste(a, b, ra, rb, m, seg = 10) {
    const d = b.map((v, i) => v - a[i]), q = Math.hypot(...d), e = d.map(v => v / q), u = Math.hypot(e[2], e[0]) > .01 ? [e[2], 0, -e[0]] : [1, 0, 0], L = Math.hypot(...u), U = u.map(v => v / L), V = [e[1] * U[2] - e[2] * U[1], e[2] * U[0] - e[0] * U[2], e[0] * U[1] - e[1] * U[0]];
    const N = t => U.map((v, i) => v * Math.cos(t) + V[i] * Math.sin(t)), P = (c, r, n) => c.map((v, i) => v + n[i] * r);
    for (let i = 0; i < seg; i++) { const n0 = N(i / seg * Math.PI * 2), n1 = N((i + 1) / seg * Math.PI * 2); this.quatro([P(a, ra, n0), P(a, ra, n1), P(b, rb, n1), P(b, rb, n0)], [n0, n1, n1, n0], [[i / seg, 0], [(i + 1) / seg, 0], [(i + 1) / seg, q], [i / seg, q]], m); }
  }
  /** Meia-lua de frente (luneta ou topo do arco). `uv(x, y)` devolve a coordenada na imagem. */
  meiaLua(v, yc, r, z, m, uv, seg = 20) {
    const n = this.rumo(v, [0, 0, 1]), centro = this.ponto(noMundo(this.p, v, 0, yc, z), n, uv(0, 0), m, 0);
    for (let i = 0; i <= seg; i++) { const t = Math.PI * i / seg, x = Math.cos(t) * r, y = Math.sin(t) * r; this.ponto(noMundo(this.p, v, x, yc + y, z), n, uv(x, y), m, 0); if (i) this.idx.push(centro, centro + i, centro + i + 1); }
  }
  /** Parede em volta de um arco, até `topo`, e o intradorso de profundidade `fundo`. */
  arco(v, yc, r, meia, topo, fundo, seg = 20) {
    for (let i = 0; i < seg; i++) {
      const a = Math.PI * i / seg, b = Math.PI * (i + 1) / seg, xa = Math.cos(a) * r, xb = Math.cos(b) * r, ya = yc + Math.sin(a) * r, yb = yc + Math.sin(b) * r, W = (x, y, z) => noMundo(this.p, v, x, y, z), F = this.rumo(v, [0, 0, 1]);
      this.quatro([W(xb, yb, 0), W(xa, ya, 0), W(xa, topo, 0), W(xb, topo, 0)], F, [[xb, yb], [xa, ya], [xa, topo], [xb, topo]], 0);
      const na = this.rumo(v, [-Math.cos(a), -Math.sin(a), 0]), nb = this.rumo(v, [-Math.cos(b), -Math.sin(b), 0]);
      this.quatro([W(xa, ya, 0), W(xb, yb, 0), W(xb, yb, -fundo), W(xa, ya, -fundo)], [na, nb, nb, na], [[0, 0], [1, 0], [1, 1], [0, 1]], 0);
      // o friso do arco
      const R = r + .055, Xa = Math.cos(a) * R, Xb = Math.cos(b) * R, Ya = yc + Math.sin(a) * R, Yb = yc + Math.sin(b) * R, ea = this.rumo(v, [Math.cos(a), Math.sin(a), 0]), eb = this.rumo(v, [Math.cos(b), Math.sin(b), 0]);
      this.quatro([W(xb, yb, .022), W(xa, ya, .022), W(Xa, Ya, .022), W(Xb, Yb, .022)], F, [[0, 0], [1, 0], [1, 1], [0, 1]], 0);
      this.quatro([W(Xa, Ya, 0), W(Xb, Yb, 0), W(Xb, Yb, .022), W(Xa, Ya, .022)], [ea, eb, eb, ea], [[0, 0], [1, 0], [1, 1], [0, 1]], 0);
      this.quatro([W(xa, ya, 0), W(xb, yb, 0), W(xb, yb, .022), W(xa, ya, .022)], [na, nb, nb, na], [[0, 0], [1, 0], [1, 1], [0, 1]], 0);
    }
    this.frente(v, -meia, -r, yc, topo, 0, 0); this.frente(v, r, meia, yc, topo, 0, 0);
  }
  geometria() {
    const g = new BufferGeometry(), f = (n, a, k) => g.setAttribute(n, new Float32BufferAttribute(a, k));
    f('position', this.pos, 3); f('normal', this.nor, 3); f('uv', this.uv, 2); f('aMat', this.mat, 1); f('aTeto', this.teto, 1); g.setIndex(this.idx);
    return g;
  }
}

const BASE = [[.108, 0], [.108, .05], [.114, .07], [.108, .095], [.092, .105], [.100, .125], [.092, .145], [.078, .16]];
const FUSTE = [[.078, .16], [.080, .5], [.079, 1.0], [.070, 1.84]];
const CAPITEL = [[.070, 1.84], [.078, 1.855], [.078, 1.875], [.068, 1.89], [.072, 1.94], [.088, 2.0], [.112, 2.045], [.116, 2.06]];
const VASOS = [
  [[.03, 0], [.034, .008], [.018, .02], [.02, .03], [.052, .075], [.066, .12], [.060, .16], [.034, .19], [.022, .20], [.022, .225], [.034, .24], [.030, .243]],
  [[.036, 0], [.038, .008], [.020, .018], [.050, .05], [.078, .085], [.080, .10], [.070, .115], [.066, .12], [.074, .135], [.070, .137]],
  [[.022, 0], [.026, .006], [.016, .016], [.034, .06], [.040, .12], [.036, .17], [.018, .20], [.016, .23], [.026, .25], [.022, .252]],
];

// a tocha: um cesto de ferro na ponta de uma haste de madeira, presa à coluna por dois anéis
const CESTO = [[.004, -.02], [.026, -.012], [.040, .02], [.052, .07], [.060, .115], [.064, .125], [.058, .128], [.048, .10]], BRASA = [[.0005, .118], [.030, .114], [.052, .10]];
export const FOGO = { recuo: .25, base: 1.80 };   // a quanto da parede e em que altura a chama nasce; `glsl.js` usa os mesmos números

/** Monta a sala para uma planta. Devolve {geometria, chamas:[[x,y,z]...], fundo} em que `fundo` é o comprimento da curva da cúpula. */
export function construir(p, { inscricao, luneta }) {
  const o = new Obra(p), meia = NICHO.passo / 2, u = NICHO.util / 2, chamas = [], ARCO = 2.53, TOPO = 3.08, r = .41;
  const ocupado = new Map();
  for (const l of p.lugares.values()) { const k = l.vao + ':' + l.linha; ocupado.set(k, Math.max(ocupado.get(k) ?? -1, l.x + (l.frente ? l.l : l.e) / 2)); }

  for (let v = 0; v < p.n; v++) {
    const vao = p.vaos[v], s = sorteio('enfeite ' + v);
    // embasamento
    o.caixa(v, -meia, meia, PISO, .48, -.02, .05, 13, 0, 'fc'); o.caixa(v, -meia, meia, .48, .56, -.02, .03, 0, 0, 'fc'); o.caixa(v, -meia, meia, PISO, PISO + .07, 0, .075, 0, 0, 'fc');
    if (vao) {
      const alto = (NICHO.alto - NICHO.baixo) / vao.linhas, F = -NICHO.fundo;
      o.frente(v, -meia, -u, .56, ARCO, 0, 0); o.frente(v, u, meia, .56, ARCO, 0, 0);
      o.caixa(v, -u - .03, -u, .56, NICHO.alto + .03, 0, .014, 1, 0, 'fed'); o.caixa(v, u, u + .03, .56, NICHO.alto + .03, 0, .014, 1, 0, 'fed'); o.caixa(v, -u - .03, u + .03, NICHO.alto, NICHO.alto + .03, 0, .014, 1, 0, 'fcb');
      for (let k = 0; k < vao.linhas; k++) {
        const teto = NICHO.alto - k * alto, chao = teto - alto + .022;
        o.frente(v, -u - .006, u + .006, chao - .01, teto + .01, F, 2, teto);
        const W = (x, y, z) => noMundo(p, v, x, y, z);
        for (const l of [-1, 1]) o.quatro([W(l * u, chao, F), W(l * u, chao, 0), W(l * u, teto, 0), W(l * u, teto, F)], o.rumo(v, [-l, 0, 0]), [[0, chao], [.27, chao], [.27, teto], [0, teto]], 1, teto);
        o.caixa(v, -u - .006, u + .006, chao - .022, chao, F, -.004, 1, teto, 'fc');
        o.quatro([W(-u, teto, 0), W(u, teto, 0), W(u, teto, F), W(-u, teto, F)], o.rumo(v, [0, -1, 0]), [[0, 0], [1, 0], [1, .27], [0, .27]], 1, teto + .012);
        // o que sobra de prateleira ganha rolos de papiro e cerâmica
        const cheio = ocupado.get(v + ':' + k) ?? -u, livre = u - cheio;
        if (livre < .26 || (vao.usadas.includes(k) && [...p.lugares.values()].find(l => l.vao === v && l.linha === k)?.frente)) continue;
        const pecas = cheio > -u ? 1 : 1 + Math.floor(s() * 2);
        for (let i = 0; i < pecas; i++) {
          const x = cheio > -u ? cheio + livre * (.5 + s() * .15) : -u + (i + .5) * (2 * u / pecas) + (s() - .5) * .2;
          const sorte = s();
          if (sorte < .20) { louro(o, noMundo(p, v, x, chao, -.13), teto, s); continue; }
          if (sorte < .36) { esfera(o, v, x, chao, teto); continue; }
          if (sorte < .66) {
            const base = 2 + Math.floor(s() * 2); let y = chao;
            for (let n = base; n > 0; n--) { for (let j = 0; j < n; j++) rolo(o, v, x + (j - (n - 1) / 2) * .056, y + .027, .026 + s() * .002, teto, s); y += .047; }
          } else { const c = noMundo(p, v, x, chao, -.13), e = .95 + s() * .35; o.torno(c, VASOS[Math.floor(s() * VASOS.length)].map(([a, b]) => [a * e, b * e]), 18, 12, { teto }); }
        }
      }
      // a tabuleta com o nome
      o.caixa(v, -u - .03, u + .03, NICHO.alto + .05, ARCO - .035, 0, .03, 0, 0, 'cbed');
      const [u0, v0, u1, v1] = inscricao(v); o.frente(v, -u - .03, u + .03, NICHO.alto + .05, ARCO - .035, .03, 3, 0, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
      o.frente(v, -u, u, NICHO.alto + .03, ARCO, 0, 0);
      const [a0, b0, a1, b1] = luneta(v);
      o.meiaLua(v, ARCO, r, -.05, 4, (x, y) => [a0 + (a1 - a0) * (x / r / 2 + .5), b0 + (b1 - b0) * (y / r)]); o.arco(v, ARCO, r, meia, TOPO, .05);
    } else {
      const R = .455, Y = 2.5, uv = (x, y) => [(v % 2 ? -x : x) / (2 * R) + .5, (y - .56) / (Y + R - .56)];
      o.frente(v, -meia, -R, .56, Y, 0, 0); o.frente(v, R, meia, .56, Y, 0, 0);
      o.frente(v, -R, R, .56, Y, -.12, 5, 0, [uv(-R, .56), uv(R, .56), uv(R, Y), uv(-R, Y)]);
      o.meiaLua(v, Y, R, -.12, 5, (x, y) => uv(x, y + Y)); o.arco(v, Y, R, meia, TOPO, .12);
      const W = (x, y, z) => noMundo(p, v, x, y, z);
      for (const l of [-1, 1]) { o.quatro([W(l * R, .56, -.12), W(l * R, .56, 0), W(l * R, Y, 0), W(l * R, Y, -.12)], o.rumo(v, [-l, 0, 0]), [[0, 0], [1, 0], [1, 1], [0, 1]], 0); o.caixa(v, l > 0 ? R : -R - .055, l > 0 ? R + .055 : -R, .56, Y, 0, .022, 0, 0, 'fed'); }
      o.caixa(v, -R, R, .52, .56, -.12, .035, 0, 0, 'fc');
    }
    // cornija de cima
    o.caixa(v, -meia, meia, TOPO, TOPO + .05, 0, .05, 0, 0, 'fb'); o.caixa(v, -meia, meia, TOPO + .05, TOPO + .11, 0, .09, 0, 0, 'fcb'); o.frente(v, -meia, meia, TOPO + .11, TOPO + .13, 0, 0);
    // coluna no encontro com o próximo nicho, e a tocha
    const t = (v + .5) * p.passoAng, rc = p.R / Math.cos(p.passoAng / 2) - .03, c = [Math.sin(t) * rc, .5, -Math.cos(t) * rc]; c[1] = .56;
    o.torno(c, BASE, 22, 0); o.torno(c, FUSTE, 22, 10); o.torno(c, CAPITEL, 22, 9); o.torno([c[0], 2.62, c[2]], [[.13, 0], [.14, .015], [.14, .05], [.12, .06], [.12, .4], [.15, .46]], 4, 0, { de: t + Math.PI / 4, ate: t + Math.PI / 4 + Math.PI * 2 });
    const no = (r, y) => [Math.sin(t) * r, y, -Math.cos(t) * r], topo = no(p.R - FOGO.recuo, FOGO.base - .11);
    for (const y of [1.26, 1.46]) o.torno([c[0], y, c[2]], [[.080, 0], [.092, .004], [.092, .03], [.080, .034]], 20, 17);
    o.haste(no(p.R - .075, 1.08), topo, .012, .019, 1); o.haste(no(p.R - .03, 1.275), no(p.R - .135, 1.275), .009, .009, 17); o.haste(no(p.R - .03, 1.475), no(p.R - .185, 1.475), .009, .009, 17);
    o.torno(topo, CESTO, 14, 17); o.torno(topo, BRASA, 14, 16); chamas.push(no(p.R - FOGO.recuo, FOGO.base));
  }

  // faixa de mosaico, cúpula, óculo, piso e borda da água
  const Rc = p.R / Math.cos(p.passoAng / 2) + .02, volta = Math.max(1, Math.round(2 * Math.PI * Rc / 8.2));
  o.torno([0, 0, 0], [[p.R - .03, 3.21], [Rc, 3.21]], 72, 0, { dentro: false }); o.torno([0, 0, 0], [[Rc, 3.21], [Rc, 3.51]], 96, 7, { dentro: true, uvx: volta });
  o.torno([0, 0, 0], [[Rc, 3.51], [Rc - .07, 3.53], [Rc - .07, DOMO], [Rc, DOMO + .005]], 96, 0, { dentro: true });
  const fim = Math.acos(p.oculo / Rc), h = (p.alto - DOMO) / Math.sin(fim), curva = []; let fundo = 0;
  for (let i = 0; i <= 26; i++) { const f = fim * i / 26; curva.push([Math.cos(f) * Rc, DOMO + Math.sin(f) * h]); if (i) fundo += Math.hypot(curva[i][0] - curva[i - 1][0], curva[i][1] - curva[i - 1][1]); }
  o.torno([0, 0, 0], curva, 120, 6, { dentro: true, uvs: curva.map((_, i) => i / 26) });
  o.torno([0, p.alto, 0], [[p.oculo + .01, -.01], [p.oculo - .02, 0], [p.oculo - .02, .1], [p.oculo, .28]], 96, 9, { dentro: true });
  const Ra = raioDaAgua(p), quantos = Math.round(2 * Math.PI * (Ra + .3) / .2);
  o.torno([0, 0, 0], [[Ra + .1, PISO], [Rc + .02, PISO]], 120, 8, { dentro: true, uvx: quantos, uvs: [0, Math.max(2, Math.round((Rc - Ra - .1) / .2))] });
  o.torno([0, 0, 0], [[Ra, AGUA - .2], [Ra, PISO + .012], [Ra + .012, PISO + .022], [Ra + .09, PISO + .022], [Ra + .1, PISO]], 120, 0, { dentro: true });
  return { geometria: o.geometria(), chamas, fundo };
}

function rolo(o, v, x, y, r, teto, s) {
  const seg = 12, z0 = -.25, z1 = -.02 - s() * .03, gira = s() * 6;
  const W = (a, z) => noMundo(o.p, v, x + Math.cos(a) * r, y + Math.sin(a) * r, z), n = a => o.rumo(v, [Math.cos(a), Math.sin(a), 0]), F = o.rumo(v, [0, 0, 1]);
  const c = o.ponto(noMundo(o.p, v, x, y, z1), F, [.5, .5], 11, teto);
  for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; o.ponto(W(a, z1), F, [.5 + Math.cos(a + gira) * .5, .5 + Math.sin(a + gira) * .5], 11, teto); if (i) o.idx.push(c, c + i, c + i + 1); }
  for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2, b = (i + 1) / seg * Math.PI * 2; o.quatro([W(a, z1), W(b, z1), W(b, z0), W(a, z0)], [n(a), n(b), n(b), n(a)], [[1, 0], [1, 0], [1, 0], [1, 0]], 11, teto); }
}

/** Loureiro em vaso de barro: uma bola de folhas. */
function louro(o, c, teto, s) {
  o.torno(c, [[.034, 0], [.046, .05], [.052, .062], [.052, .072], [.044, .072], [.04, .064]], 16, 14, { teto }); o.torno([c[0], c[1] + .06, c[2]], [[.006, 0], [.005, .07]], 6, 1, { teto });
  const cy = c[1] + .172;
  for (let i = 0; i < 150; i++) {
    const u = s() * 2 - 1, a = s() * Math.PI * 2, q = Math.sqrt(1 - u * u), n = [q * Math.cos(a), u, q * Math.sin(a)], r = .056 + s() * .014, m = [c[0] + n[0] * r, cy + n[1] * r, c[2] + n[2] * r], t = [-Math.sin(a), 0, Math.cos(a)], g = s() * 6.28, b = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]], w = .011 + s() * .005;
    const e = [0, 1, 2].map(k => (t[k] * Math.cos(g) + b[k] * Math.sin(g))), f = [0, 1, 2].map(k => (-t[k] * Math.sin(g) + b[k] * Math.cos(g)) * .42 + n[k] * .3), P = (x, y) => m.map((v, k) => v + (e[k] * x + f[k] * y) * w);
    o.quatro([P(-1, 0), P(0, -1), P(1, 0), P(0, 1)], n, [[0, s()], [.5, 0], [1, .5], [.5, 1]], 15, teto);
  }
}
/** Esfera armilar: anéis de bronze em um pé. */
function esfera(o, v, x, chao, teto) {
  const c = noMundo(o.p, v, x, chao, -.13), cy = c[1] + .148, R = .068;
  o.torno(c, [[.036, 0], [.036, .006], [.012, .016], [.007, .03], [.010, .05], [.006, .078]], 14, 9, { teto }); o.torno([c[0], cy - .014, c[2]], [[.0005, 0], [.010, .004], [.014, .014], [.010, .024], [.0005, .028]], 12, 9, { teto });
  const anel = (r, ex, ey) => { const N = 30, w = .0035; for (let i = 0; i < N; i++) { const P = (t, k, z) => { const co = Math.cos(t) * (r + k), se = Math.sin(t) * (r + k); return [0, 1, 2].map(j => [c[0], cy, c[2]][j] + ex[j] * co + ey[j] * se + z[j]); }, ez = [ex[1] * ey[2] - ex[2] * ey[1], ex[2] * ey[0] - ex[0] * ey[2], ex[0] * ey[1] - ex[1] * ey[0]], a = i / N * 6.2832, b = (i + 1) / N * 6.2832, zp = ez.map(q => q * w), zm = ez.map(q => -q * w), n = ex.map((q, j) => q * Math.cos(a) + ey[j] * Math.sin(a)); o.quatro([P(a, 0, zm), P(b, 0, zm), P(b, 0, zp), P(a, 0, zp)], n, [[0, 0], [1, 0], [1, 1], [0, 1]], 9, teto); o.quatro([P(a, -w, zp), P(b, -w, zp), P(b, w, zp), P(a, w, zp)], ez, [[0, 0], [1, 0], [1, 1], [0, 1]], 9, teto); } };
  const X = o.rumo(v, [1, 0, 0]), Z = o.rumo(v, [0, 0, 1]), Y = [0, 1, 0], gira = (a, u, w) => u.map((q, i) => q * Math.cos(a) + w[i] * Math.sin(a));
  anel(R, X, Y); anel(R * .98, gira(1.2, X, Z), Y); anel(R * .96, gira(.42, X, Y), Z); anel(R * .8, gira(-.4, X, Y), gira(.5, Z, Y));
}
