// Os livros da sala, todos em um desenho só. As capas e lombadas moram em duas folhas: uma pequena, com todos,
// e outra nítida, só com os que estão perto de quem olha.
import { InstancedBufferGeometry, BufferAttribute, InstancedBufferAttribute, Mesh, CanvasTexture, SRGBColorSpace, LinearFilter, LinearMipmapLinearFilter, DynamicDrawUsage } from '../../vendor/three.min.js';
import { noMundo, giroNoMundo, corpo } from './planta.js';
import { corDoLivro, desenharCapa, desenharLombada } from './encadernar.js';

const linear = hex => [1, 3, 5].map(i => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });

function moldeDoLivro() {
  const pos = [], nor = [], uv = [], face = [], idx = [];
  const lado = (f, pts, n, us) => { const b = face.length; pts.forEach((p, i) => { pos.push(...p); const m = Array.isArray(n[0]) ? n[i] : n; const q = Math.hypot(...m); nor.push(...m.map(x => x / q)); uv.push(...us[i]); face.push(f); }); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  // a lombada é lisa, mas a luz a trata como arredondada
  for (let i = 0; i < 4; i++) { const a = i / 4 - .5, b = (i + 1) / 4 - .5; lado(0, [[a, 0, .5], [b, 0, .5], [b, 1, .5], [a, 1, .5]], [[a * 1.7, 0, 1], [b * 1.7, 0, 1], [b * 1.7, 0, 1], [a * 1.7, 0, 1]], [[a + .5, 0], [b + .5, 0], [b + .5, 1], [a + .5, 1]]); }
  lado(1, [[.5, 0, .5], [.5, 0, -.5], [.5, 1, -.5], [.5, 1, .5]], [1, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  lado(2, [[-.5, 0, -.5], [-.5, 0, .5], [-.5, 1, .5], [-.5, 1, -.5]], [-1, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  lado(3, [[-.5, 1, .5], [.5, 1, .5], [.5, 1, -.5], [-.5, 1, -.5]], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  lado(4, [[-.5, 0, -.5], [.5, 0, -.5], [.5, 0, .5], [-.5, 0, .5]], [0, -1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  lado(5, [[.5, 0, -.5], [-.5, 0, -.5], [-.5, 1, -.5], [.5, 1, -.5]], [0, 0, -1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  const g = new InstancedBufferGeometry(), f = (n, a, k) => g.setAttribute(n, new BufferAttribute(new Float32Array(a), k));
  f('position', pos, 3); f('normal', nor, 3); f('uv', uv, 2); f('aFace', face, 1); g.setIndex(idx);
  return g;
}

/** Uma folha de imagens: arruma retângulos em faixas e devolve onde cada um ficou. */
class Folha {
  constructor(lado, alto = lado) {
    this.tela = document.createElement('canvas'); this.tela.width = lado; this.tela.height = alto;
    this.ctx = this.tela.getContext('2d');
    this.textura = new CanvasTexture(this.tela);
    Object.assign(this.textura, { colorSpace: SRGBColorSpace, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: 4, flipY: false });
    this.limpar();
  }
  limpar() { this.x = this.y = this.faixa = 0; this.ctx.setTransform(1, 0, 0, 1, 0, 0); this.ctx.clearRect(0, 0, this.tela.width, this.tela.height); }
  reservar(l, a) {
    const L = Math.max(2, Math.round(l)), A = Math.max(2, Math.round(a));
    if (this.x + L + 2 > this.tela.width) { this.x = 0; this.y += this.faixa + 2; this.faixa = 0; }
    if (this.y + A > this.tela.height) return null;
    const r = { x: this.x, y: this.y, l: L, a: A }; this.x += L + 2; this.faixa = Math.max(this.faixa, A);
    return r;
  }
  /** Desenha em centímetros dentro do retângulo reservado. */
  pintar(r, l, a, fn) { const c = this.ctx; c.save(); c.beginPath(); c.rect(r.x - 1, r.y - 1, r.l + 2, r.a + 2); c.clip(); c.translate(r.x, r.y); c.scale(r.l / l, r.a / a); fn(c); c.restore(); }
  uv(r) { const { width: W, height: H } = this.tela; return [r.x / W, r.y / H, r.l / W, r.a / H]; }
}

const imagens = new Map();
/** A foto da capa, quando a base deixa usar. Chama `aoChegar` uma vez, se vier. */
export function fotoDaCapa(livro, aoChegar) {
  if (!livro.capa) return null;
  const ja = imagens.get(livro.capa);
  if (ja) { if (ja.pronta) return ja.img; if (aoChegar && !ja.falhou) ja.espera.push(aoChegar); return null; }
  const v = { img: new Image(), pronta: false, falhou: false, espera: aoChegar ? [aoChegar] : [] };
  imagens.set(livro.capa, v);
  v.img.crossOrigin = 'anonymous'; v.img.referrerPolicy = 'no-referrer';
  v.img.onload = () => { if (v.img.naturalWidth < 60) { v.falhou = true; return; } v.pronta = true; v.espera.forEach(f => f()); v.espera = []; };
  v.img.onerror = () => { v.falhou = true; v.espera = []; };
  v.img.src = livro.capa;
  return null;
}

export class Acervo {
  constructor(material, uniformes) {
    this.u = uniformes; this.g = moldeDoLivro(); this.malha = new Mesh(this.g, material); this.malha.frustumCulled = false;
    this.lo = new Folha(2048); this.hi = new Folha(2048); this.u.uLo.value = this.lo.textura; this.u.uHi.value = this.hi.textura;
    this.ordem = []; this.indice = new Map(); this.nitidos = ''; this.fila = null;
  }
  #reservar(n) {
    if (this.cabe >= n) return;
    this.cabe = Math.max(64, Math.ceil(n * 1.4)); this.v = {};
    for (const nome of ['aDe', 'aPara', 'aDim', 'aCor', 'aLoL', 'aLoC', 'aHiL', 'aHiC', 'aVoo']) {
      this.v[nome] = new InstancedBufferAttribute(new Float32Array(this.cabe * 4), 4); this.v[nome].setUsage(DynamicDrawUsage); this.g.setAttribute(nome, this.v[nome]);
    }
  }
  /** Coloca os livros nos lugares da planta. Quem já estava na sala parte de onde está; livro novo desce pelo óculo. */
  definir(p, animar) {
    const livros = p.livros.filter(l => p.lugares.has(l.id)), antes = new Map();
    if (this.v) for (const [id, i] of this.indice) antes.set(id, { onde: [...this.v.aPara.array.subarray(i * 4, i * 4 + 4)], inc: this.v.aVoo.array[i * 4 + 3] });
    this.#reservar(livros.length); this.p = p; this.ordem = livros; this.indice = new Map(livros.map((l, i) => [l.id, i]));
    livros.forEach((l, i) => {
      const q = p.lugares.get(l.id), w = noMundo(p, q.vao, q.x, q.y, q.z), yaw = giroNoMundo(p, q.vao, q.yaw), a = antes.get(l.id);
      const de = a ? a.onde : [Math.sin(i * 2.4) * p.oculo * .5, p.alto + .4, Math.cos(i * 2.4) * p.oculo * .5, i];
      // o giro vai pelo lado mais curto
      let y0 = de[3]; while (yaw - y0 > Math.PI) y0 += 2 * Math.PI; while (y0 - yaw > Math.PI) y0 -= 2 * Math.PI;
      const atraso = .5 * ((i * .618) % 1) * (livros.length > 6 ? 1 : .4);
      this.#por('aDe', i, [de[0], de[1], de[2], y0]); this.#por('aPara', i, [...w, yaw]); this.#por('aDim', i, [q.e, q.a, q.l, q.teto]);
      this.#por('aCor', i, [...linear(corDoLivro(l)), i]); this.#por('aVoo', i, [atraso, a ? a.inc : 1, .5 - atraso, q.inclina]); this.#por('aHiL', i, [0, 0, 0, 0]); this.#por('aHiC', i, [0, 0, 0, 0]);
    });
    this.g.instanceCount = livros.length; this.nitidos = ''; this.fila = null;
    this.#miniaturas(); this.u.uVoo.value = animar ? 0 : 1;
    for (const a of Object.values(this.v)) a.needsUpdate = true;
  }
  #por(nome, i, v) { this.v[nome].array.set(v, i * 4); }
  #miniaturas() {
    const area = this.ordem.reduce((t, l) => { const c = corpo(l), q = this.p.lugares.get(l.id); return t + (c.e + (q.frente ? c.l : 0)) * 100 * c.a * 100; }, 1);
    let px = Math.min(9, Math.sqrt(2048 * 2048 * .8 / area));
    const porAltura = [...this.ordem.keys()].sort((a, b) => corpo(this.ordem[b]).a - corpo(this.ordem[a]).a);
    for (let tentativa = 0; tentativa < 6; tentativa++, px *= .88) {
      this.lo.limpar();
      if (porAltura.every(i => this.#pintarUm(this.lo, i, px, 'aLoL', 'aLoC'))) break;
    }
    this.lo.textura.needsUpdate = true;
  }
  #pintarUm(folha, i, px, nomeL, nomeC) {
    const l = this.ordem[i], q = this.p.lugares.get(l.id), e = q.e * 100, a = q.a * 100, w = q.l * 100;
    const r = folha.reservar(e * px, a * px);
    if (!r) return false;
    folha.pintar(r, e, a, c => desenharLombada(c, l, e, a)); this.#por(nomeL, i, folha.uv(r));
    if (!q.frente) { this.#por(nomeC, i, [0, 0, 0, 0]); return true; }
    const f = folha.reservar(w * px, a * px);
    if (!f) return false;
    const foto = fotoDaCapa(l, () => this.#chegouFoto(l.id));
    folha.pintar(f, w, a, c => desenharCapa(c, l, w, a, { imagem: foto })); this.#por(nomeC, i, folha.uv(f));
    return true;
  }
  #chegouFoto() { clearTimeout(this.relogio); this.relogio = setTimeout(() => { if (!this.p) return; this.#miniaturas(); this.v.aLoL.needsUpdate = this.v.aLoC.needsUpdate = true; this.nitidos = ''; this.mudou?.(); }, 400); }
  /** Prepara a folha nítida para estes livros, um punhado por quadro, sem travar o movimento. */
  detalhar(ids) {
    const chave = ids.join();
    if (chave === this.nitidos) return;
    this.nitidos = chave;
    const quais = ids.map(id => this.indice.get(id)).filter(i => i != null).sort((a, b) => corpo(this.ordem[b]).a - corpo(this.ordem[a]).a);
    const area = quais.reduce((t, i) => { const q = this.p.lugares.get(this.ordem[i].id); return t + (q.e + (q.frente ? q.l : 0)) * q.a * 1e4; }, 1);
    this.fila = { quais, px: Math.min(26, Math.sqrt(2048 * 2048 * .8 / area)), k: 0, folha: null };
  }
  /** Um passo do trabalho de `detalhar`. Devolve verdadeiro enquanto houver o que fazer. */
  trabalhar(ate = 7) {
    const f = this.fila; if (!f) return false;
    const t0 = performance.now();
    if (!f.k) { this.hi.limpar(); this.v.aHiL.array.fill(0); this.v.aHiC.array.fill(0); f.L = new Map(); }
    while (f.k < f.quais.length && performance.now() - t0 < ate) { if (!this.#pintarUm(this.hi, f.quais[f.k], f.px, 'aHiL', 'aHiC')) { f.k = 1e9; break; } f.k++; }
    if (f.k < f.quais.length) return true;
    this.hi.textura.needsUpdate = true; this.v.aHiL.needsUpdate = this.v.aHiC.needsUpdate = true; this.fila = null;
    return false;
  }
}
