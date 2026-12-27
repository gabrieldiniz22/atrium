// A sala viva: câmera, gestos, a noite com as tochas acesas e o laço de desenho. A tela conversa com ela por chamadas simples.
import { WebGLRenderer, Scene, PerspectiveCamera, Vector2, Vector3, Vector4, Quaternion, Matrix4, Mesh, Points, BufferGeometry, Float32BufferAttribute, CircleGeometry, SphereGeometry, ShaderMaterial, WebGLRenderTarget, CanvasTexture, SRGBColorSpace, NoColorSpace, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, AdditiveBlending, DoubleSide, BackSide } from '../../vendor/three.min.js';
import { NICHO, planta, noMundo, livroEm, areasDosLivros, prenderOlhar, temLivros } from './planta.js';
import { construir, raioDaAgua, AGUA } from './arquitetura.js';
import { Acervo } from './acervo.js';
import { emblemaDoNome, pintarEmblema, pintarFundoDaAgua, pintarLuneta } from './emblemas.js';
import { LETRA } from './letras.js';
import { pintarJardim } from './jardim.js';
import * as G from './glsl.js';

const limitar = (v, a, b) => Math.min(b, Math.max(a, v)), mist = (a, b, k) => a + (b - a) * k;
const OLHAR = 1.46;   // altura para onde se olha de longe, em metros
// na sala é sempre noite: a lua alta entra pelo óculo e cai na água; quem ilumina os livros são as tochas
const NOITE = { sol: [-.19, .962, .196], ceuAlto: [.0021, .0040, .0160], ceuBaixo: [.0065, .0144, .0685], corSol: [.24, .36, .74], ambiente: .15, exposicao: 1.42 };
const LEMA = 'SI HORTVM IN BIBLIOTHECA HABES DEERIT NIHIL';   // Cícero, carta a Varrão (Ad Familiares IX, 4)

const textura = (tela, cor = true) => { const t = new CanvasTexture(tela); Object.assign(t, { colorSpace: cor ? SRGBColorSpace : NoColorSpace, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: 8 }); return t; };

export class Atrio {
  /** `avisos`: {aoTocar(id), aoApontar(id|null, x, y), aoVirar(vao), aoTocarAgua()} */
  constructor(tela, avisos = {}) {
    this.tela = tela; this.avisos = avisos; this.calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.r = new WebGLRenderer({ canvas: tela, antialias: true, powerPreference: 'high-performance' });
    this.r.autoClear = false; this.nitidez = Math.min(2, devicePixelRatio || 1);
    const v = x => ({ value: x });
    this.u = {
      uSol: v(new Vector3(0, 1, 0)), uCorSol: v(new Vector3()), uCeuAlto: v(new Vector3()), uCeuBaixo: v(new Vector3()), uMancha: v(new Vector3()), uRebote: v(new Vector3()), uOlho: v(new Vector3()),
      uAmb: v(NOITE.ambiente), uFogo: v(0), uTochas: v(Array.from({ length: G.TOCHAS }, () => new Vector4())), uQuantas: v(1), uR: v(1), uPasso: v(1), uH: v(1), uOc: v(1), uT: v(0), uAgua: v(AGUA), uExp: v(NOITE.exposicao), uEspelho: v(0), uEstrelas: v(1), uPerto: v(0),
      uInscricao: v(null), uPapeis: v(null), uJardim: v(null), uFaixa: v(null), uLidos: v(0), uFundo: v(1),
      uReflexo: v(null), uMosaico: v(null), uTela: v(new Vector2()), uGotas: v(Array.from({ length: 8 }, () => new Vector4(0, 0, -99, 0))), uRaio: v(1), uCalma: v(this.calmo ? 0 : 1), uPx: v(1),
      uLo: v(null), uHi: v(null), uVoo: v(1), uIdx: v(-1), uPuxa: v(0), uSome: v(0),
    };
    const mat = (vertexShader, fragmentShader, mais) => new ShaderMaterial({ uniforms: this.u, vertexShader, fragmentShader, ...mais });
    this.cena = new Scene(); this.cam = new PerspectiveCamera(50, 1, .05, 120);
    this.ceu = new Mesh(new SphereGeometry(1, 32, 24), mat(G.CEU_VERT, G.CEU, { side: BackSide, depthWrite: false })); this.ceu.frustumCulled = false; this.ceu.renderOrder = -1;
    this.sala = new Mesh(new BufferGeometry(), mat(G.VERT, G.SALA, { side: DoubleSide })); this.sala.frustumCulled = false;
    this.acervo = new Acervo(mat(G.LIVRO_VERT, G.LIVRO, { side: DoubleSide }), this.u); this.acervo.mudou = () => this.acordar();
    this.agua = new Mesh(new BufferGeometry(), mat(G.AGUA_VERT, G.AGUA)); this.agua.frustumCulled = false;
    const gp = new BufferGeometry(), n = 260; gp.setAttribute('position', new Float32BufferAttribute(new Float32Array(n * 3), 3)); gp.setAttribute('aS', new Float32BufferAttribute(Float32Array.from({ length: n * 4 }, Math.random), 4));
    this.fagulhas = new Points(gp, mat(G.FAGULHA_VERT, G.FAGULHA, { transparent: true, depthWrite: false, blending: AdditiveBlending })); this.fagulhas.frustumCulled = false; this.fagulhas.renderOrder = 6; this.fagulhas.visible = !this.calmo;
    this.chamas = new Mesh(new BufferGeometry(), mat(G.CHAMA_VERT, G.CHAMA, { transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide })); this.chamas.frustumCulled = false; this.chamas.renderOrder = 4;
    this.cena.add(this.ceu, this.sala, this.acervo.malha, this.agua, this.fagulhas, this.chamas);
    this.u.uJardim.value = textura(pintarJardim());
    this.#lema();
    // onde se está: `s` metros ao longo da parede, `y` altura do olhar, `d` distância
    this.quer = { s: 0, y: OLHAR, d: 3.2 }; this.esta = { ...this.quer }; this.vel = { s: 0, y: 0 }; this.gota = 0; this.visto = performance.now(); this.t = 0;
    this.#gestos();
    // o iPhone tira a placa de vídeo de quem fica em segundo plano: espera ela voltar antes de desistir da sala
    tela.addEventListener('webglcontextlost', e => { e.preventDefault(); this.perdida = true; const espera = () => { if (this.perdida) document.hidden ? setTimeout(espera, 4000) : avisos.aoPerder?.(); }; setTimeout(espera, 6000); });
    tela.addEventListener('webglcontextrestored', () => { this.perdida = false; this.medir(); });
  }

  /* ---------- o que muda na sala ---------- */

  /** Põe os grupos nos nichos. Com `animar`, os livros voam de onde estavam. */
  definir(grupos, { jeito = 'auto', lidos = 0, animar = true } = {}) {
    const p = planta(grupos, jeito), antes = this.p; this.p = p; animar &&= !this.calmo;
    const u = this.u; u.uLidos.value = lidos;
    const trocaSala = !antes || antes.n !== p.n;
    u.uR.value = p.R; u.uPasso.value = p.passoAng; u.uH.value = p.alto; u.uOc.value = p.oculo; u.uRaio.value = raioDaAgua(p);
    this.#inscrever(p); this.#lunetas(p);
    const { geometria, chamas, fundo } = construir(p, { inscricao: v => this.ins[v], luneta: v => this.lun[v] });
    this.sala.geometry.dispose(); this.sala.geometry = geometria; u.uFundo.value = fundo;
    const cantos = [[-1, 0], [1, 0], [1, 1], [-1, 1]], g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(chamas.flatMap(c => cantos.flatMap(() => c)), 3)); g.setAttribute('aCanto', new Float32BufferAttribute(chamas.flatMap((_, k) => cantos.flatMap(c => [...c, k])), 3)); g.setIndex(chamas.flatMap((_, k) => [0, 1, 2, 0, 2, 3].map(q => k * 4 + q)));
    this.chamas.geometry.dispose(); this.chamas.geometry = g; this.fogos = chamas.slice(0, G.TOCHAS); u.uQuantas.value = this.fogos.length; this.#tremer();
    if (trocaSala) { this.agua.geometry.dispose(); const c = new CircleGeometry(raioDaAgua(p) + .005, 96); c.rotateX(-Math.PI / 2); c.translate(0, AGUA, 0); this.agua.geometry = c; this.nuvem = antes && animar ? 1 : 0; }
    this.areas = areasDosLivros(p); this.acervo.definir(p, animar); this.voando = animar; this.#luz(); this.longe = this.#distanciaDaSala();
    if (!antes) { this.quer.d = this.esta.d = this.longe; } else if (this.quer.d > 1.6) this.quer.d = this.longe;
    if (animar && antes) { this.quer.d = this.longe; this.quer.y = OLHAR; }
    this.apontado = null; u.uIdx.value = -1; this.acordar();
  }
  /** O fogo de cada tocha: o meio da chama dança um pouco e o brilho sobe e desce, cada uma no seu tempo. */
  #tremer() {
    const t = this.u.uFogo.value; this.fogos.forEach(([x, y, z], k) => this.u.uTochas.value[k].set(x + Math.sin(t * 3.7 + k * 2) * .012, y + .22 + Math.sin(t * 5.3 + k * 4) * .02, z, .88 + .07 * Math.sin(t * 6.1 + k * 3.1) * Math.sin(t * 2.7 + k) + .05 * Math.sin(t * 13.7 + k * 5.3) * Math.sin(t * 4.3 + k * 2)));
  }
  #lema() {
    const c = document.createElement('canvas'); c.width = 4096; c.height = 150; const x = c.getContext('2d');
    x.font = `700 104px ${LETRA}`; if ('letterSpacing' in x) x.letterSpacing = '16px'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(LEMA, 1960, 82, 3700); pintarEmblema(x, 'olive', 3965, 26, 98);
    const t = textura(c, false); t.wrapS = RepeatWrapping; this.u.uFaixa.value = t;
  }
  #inscrever(p) {
    const W = 1024, H = 200, col = 2, lin = Math.max(1, Math.ceil(p.vaos.length / col)), c = document.createElement('canvas'); c.width = W * col; c.height = H * lin; const x = c.getContext('2d');
    x.textAlign = 'center'; x.textBaseline = 'middle';
    this.ins = p.vaos.map((v, i) => {
      const X = (i % col) * W, Y = Math.floor(i / col) * H, nome = v.grupo.rotulo.toLocaleUpperCase('pt-BR'); let corpo = nome.length < 4 ? 156 : 112;
      for (; corpo > 40; corpo -= 4) { x.font = `500 ${corpo}px ${LETRA}`; if ('letterSpacing' in x) x.letterSpacing = corpo * .06 + 'px'; if (x.measureText(nome).width < W * .92) break; }
      let linhas = [nome];
      if (corpo < 62 && nome.includes(' ')) { const ps = nome.split(' '); let corte = 1, m = 1e9; for (let k = 1; k < ps.length; k++) { const w = Math.max(x.measureText(ps.slice(0, k).join(' ')).width, x.measureText(ps.slice(k).join(' ')).width); if (w < m) { m = w; corte = k; } } linhas = [ps.slice(0, corte).join(' '), ps.slice(corte).join(' ')]; corpo = Math.min(76, corpo * W * .92 / m); x.font = `500 ${corpo}px ${LETRA}`; }
      linhas.forEach((l, k) => x.fillText(l, X + W / 2, Y + H / 2 + (k - (linhas.length - 1) / 2) * corpo * 1.04 + corpo * .05, W * .95));
      return [X / c.width, 1 - (Y + H) / c.height, (X + W) / c.width, 1 - Y / c.height];
    });
    this.u.uInscricao.value?.dispose(); this.u.uInscricao.value = textura(c, false);
  }
  /** Em cima de cada nicho, a figura do tema em ouro sobre azul, como nas lunetas de mosaico. */
  #lunetas(p) {
    const L = 512, A = 256, col = 4, c = document.createElement('canvas'); c.width = L * col; c.height = A * Math.max(1, Math.ceil(p.vaos.length / col)); const x = c.getContext('2d');
    this.lun = p.vaos.map((v, i) => { const X = (i % col) * L, Y = Math.floor(i / col) * A; x.save(); x.beginPath(); x.rect(X, Y, L, A); x.clip(); x.translate(X, Y); pintarLuneta(x, L, A, emblemaDoNome(v.grupo.rotulo)); x.restore(); return [(X + 1) / c.width, 1 - (Y + A - 1) / c.height, (X + L - 1) / c.width, 1 - (Y + 1) / c.height]; });
    this.u.uPapeis.value?.dispose(); this.u.uPapeis.value = textura(c);
  }
  /** O mosaico do fundo da água: uma tela quadrada; sem ela, a roda de golfinhos. */
  mosaico(tela) { this.temTrilha = !!tela; this.u.uMosaico.value?.dispose(); this.u.uMosaico.value = textura(tela || (this.golfinhos ||= pintarFundoDaAgua()), false); this.acordar(); }
  mosaicoMudou() { if (this.u.uMosaico.value) this.u.uMosaico.value.needsUpdate = true; this.acordar(); }

  /** O luar: a mancha que cai pelo óculo e o que ela devolve para a sala. */
  #luz() {
    const u = this.u, { alto } = this.p, s = NOITE.sol, t = (alto - AGUA) / s[1];
    u.uSol.value.set(...s); u.uCorSol.value.set(...NOITE.corSol); u.uCeuAlto.value.set(...NOITE.ceuAlto); u.uCeuBaixo.value.set(...NOITE.ceuBaixo);
    u.uMancha.value.set(-s[0] * t, AGUA + .05, -s[2] * t); u.uRebote.value.copy(u.uCorSol.value).multiplyScalar(.16);
  }

  /* ---------- andar pela sala ---------- */

  #distanciaDaSala() { return Math.min(this.p.R + raioDaAgua(this.p) * .66, this.cam.aspect < .8 ? 3.2 : 3.7); }
  get vao() { return ((Math.round(this.quer.s / NICHO.passo) % this.p.n) + this.p.n) % this.p.n; }
  /** Vira a sala até um nicho, pelo lado mais curto. */
  virar(vao, { perto = false, x = 0, y = null } = {}) {
    const volta = this.p.n * NICHO.passo; let s = vao * NICHO.passo + x; s += Math.round((this.quer.s - s) / volta) * volta; perto &&= !!this.areas[vao];
    this.quer.s = s; this.vel.s = this.vel.y = 0; this.quer.d = perto ? this.#pertinho() : this.longe; this.quer.y = y ?? (perto ? this.quer.y : OLHAR); if (perto) this.#prender(); this.acordar();
  }
  #pertinho() { return this.cam.aspect < .8 ? .92 : .98; }
  get perto() { return this.quer.d < 1.7; }
  afastar() { this.quer.d = this.longe; this.quer.y = OLHAR; this.quer.s = Math.round(this.quer.s / NICHO.passo) * NICHO.passo; this.acordar(); }
  /** Leva o olhar até um livro. */
  irAte(id) { const q = this.p.lugares.get(id); if (q) this.virar(q.vao, { perto: true, x: limitar(q.x, -.4, .4), y: q.y + q.a / 2 }); }
  /** De perto, o olhar não sai de onde há livros. Devolve verdadeiro se precisou corrigir. */
  #prender() { const q = this.quer, r = prenderOlhar(this.p, this.areas, q.s, q.y), mudou = r.s !== q.s || r.y !== q.y; q.s = r.s; q.y = r.y; return mudou; }
  /** Este ponto do nicho fica em uma prateleira com livros? */
  temLivros(vao, y) { return temLivros(this.areas, vao, y); }
  apontar(id) { const i = id == null ? null : this.acervo.indice.get(id); this.apontado = i == null ? null : id; if (i != null) this.u.uIdx.value = i; this.acordar(); }
  esconder(id) { const i = id == null ? null : this.acervo.indice.get(id); this.u.uSome.value = i == null ? 0 : 1; if (i != null) this.u.uIdx.value = i; this.acordar(); }
  pingar(x, z, forca = 1) { this.u.uGotas.value[this.gota++ % 8].set(x, z, this.t, forca); this.acordar(); }

  #pose(e) {
    const p = this.p, passo = NICHO.passo, k = Math.round(e.s / passo), x = e.s - k * passo, ang = e.s / passo * p.passoAng, dir = [Math.sin(ang), -Math.cos(ang)];
    const w = noMundo(p, k, x, 0, 0), pert = 1 - limitar((e.d - 1) / 1.6, 0, 1), olhoY = mist(1.62, e.y, pert);
    const olho = new Vector3(w[0] - dir[0] * e.d, olhoY, w[2] - dir[1] * e.d), alvo = new Vector3(w[0], e.y, w[2]);
    const m = new Matrix4().lookAt(olho, alvo, new Vector3(0, 1, 0)), q = new Quaternion().setFromRotationMatrix(m);
    return { olho, q };
  }

  /* ---------- gestos ---------- */

  #raio(cx, cy) {
    const r = this.tela.getBoundingClientRect(), v = new Vector3((cx - r.left) / r.width * 2 - 1, 1 - (cy - r.top) / r.height * 2, .5).unproject(this.cam).sub(this.cam.position).normalize();
    return { o: this.cam.position, v };
  }
  /** O que há em um ponto da tela: {tipo:'livro'|'nicho'|'agua', ...}. */
  alvoEm(cx, cy, dedo = false) {
    const { o, v } = this.#raio(cx, cy), p = this.p; let t = Infinity, achado = null;
    if (v.y < 0) { const ta = (AGUA - o.y) / v.y, x = o.x + v.x * ta, z = o.z + v.z * ta; if (Math.hypot(x, z) < raioDaAgua(p)) { t = ta; achado = { tipo: 'agua', x, z }; } }
    for (let k = 0; k < p.n; k++) {
      const a = k * p.passoAng, d = [Math.sin(a), -Math.cos(a)], den = v.x * d[0] + v.z * d[1]; if (den <= .01) continue;
      const tk = (p.R + .015 - o.x * d[0] - o.z * d[1]) / den; if (tk <= 0 || tk > t) continue;
      const wx = o.x + v.x * tk, wz = o.z + v.z * tk, x = wx * Math.cos(a) + wz * Math.sin(a), y = o.y + v.y * tk; if (Math.abs(x) > NICHO.passo / 2) continue;
      t = tk; achado = { tipo: 'nicho', vao: k, x, y, px: this.tela.clientHeight / (2 * Math.tan(this.cam.fov * Math.PI / 360) * tk) };
    }
    if (achado?.tipo === 'nicho') { const id = livroEm(p, achado.vao, achado.x, achado.y, (dedo ? 9 : 2) / achado.px); if (id) { const q = p.lugares.get(id); Object.assign(achado, { tipo: 'livro', id, largura: (q.frente ? q.l : q.e) * achado.px }); } }
    return achado;
  }
  #gestos() {
    const el = this.tela, dedos = new Map(); let ini = null, belisca = null, corre = false, relogio = 0;
    const px = () => el.clientHeight / (2 * Math.tan(this.cam.fov * Math.PI / 360) * this.esta.d);
    const aponta = (e, dedo) => { const a = this.alvoEm(e.clientX, e.clientY, dedo), id = a?.tipo === 'livro' ? a.id : null; if (id !== this.apontado) this.apontar(id); this.avisos.aoApontar?.(id, e.clientX, e.clientY); el.style.cursor = a?.tipo === 'livro' || (a?.tipo === 'agua' && this.temTrilha) ? 'pointer' : a?.tipo === 'nicho' && !this.perto && this.temLivros(a.vao, a.y) ? 'zoom-in' : 'grab'; return a; };
    el.addEventListener('pointerdown', e => {
      if (!this.p || e.button) return;
      if (this.volume?.ativo) { el.setPointerCapture(e.pointerId); this.pega = { x: e.clientX, y: e.clientY, ax: e.clientX, ay: e.clientY, andou: false }; return; }
      el.setPointerCapture(e.pointerId); dedos.set(e.pointerId, e); this.vel.s = this.vel.y = 0; clearTimeout(relogio);
      if (dedos.size === 2) { const [a, b] = [...dedos.values()]; const x = (a.clientX + b.clientX) / 2, y = (a.clientY + b.clientY) / 2; belisca = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), de: this.quer.d, foco: this.#focoEm(x, y) }; ini = null; return; }
      ini = { x: e.clientX, y: e.clientY, s: this.quer.s, h: this.quer.y, t: performance.now(), andou: false, ux: e.clientX, uy: e.clientY, ut: performance.now() };
      // segurar o dedo e correr de lado passa de livro em livro
      if (e.pointerType !== 'mouse' && this.perto) relogio = setTimeout(() => { if (ini && !ini.andou) { corre = true; aponta(e, true); navigator.vibrate?.(8); } }, 260);
    });
    el.addEventListener('pointermove', e => {
      if (!this.p) return;
      if (this.volume?.ativo) { const g = this.pega; if (g) { if (Math.hypot(e.clientX - g.ax, e.clientY - g.ay) > 6) g.andou = true; if (g.andou) this.volume.girar((e.clientX - g.x) * .011, (e.clientY - g.y) * .006); g.x = e.clientX; g.y = e.clientY; } el.style.cursor = g?.andou ? 'grabbing' : this.volume.dentro(e.clientX, e.clientY) ? 'grab' : 'default'; this.acordar(); return; }
      if (!dedos.size) { if (e.pointerType === 'mouse') { const a = aponta(e, false); if (a?.tipo === 'agua' && !this.calmo && performance.now() - (this.ultimaOnda || 0) > 140) { this.ultimaOnda = performance.now(); this.pingar(a.x, a.z, .22); } } return; }
      dedos.set(e.pointerId, e);
      if (belisca && dedos.size === 2) { const [a, b] = [...dedos.values()], k = belisca.d / Math.max(20, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)); this.#zoom(belisca.de * k, belisca.foco); return; }
      if (!ini) return;
      if (corre) { aponta(e, true); return; }
      const dx = e.clientX - ini.x, dy = e.clientY - ini.y;
      if (!ini.andou && Math.hypot(dx, dy) < 7) return;
      if (!ini.andou) { ini.andou = true; clearTimeout(relogio); el.style.cursor = 'grabbing'; this.avisos.aoApontar?.(null); this.apontar(null); }
      const k = this.perto ? 1 / px() : 1.5 / px(); this.quer.s = ini.s - dx * k; if (this.perto) { this.quer.y = ini.h + dy / px(); this.#prender(); } else this.quer.y = limitar(ini.h + dy / px() * .8, .6, 4.3);
      const agora = performance.now(), dt = Math.max(8, agora - ini.ut); this.vel.s = mist(this.vel.s, -(e.clientX - ini.ux) * k / dt, .5); this.vel.y = this.perto ? mist(this.vel.y, (e.clientY - ini.uy) / px() / dt, .5) : 0; ini.ux = e.clientX; ini.uy = e.clientY; ini.ut = agora; this.acordar();
    });
    const solta = e => {
      if (this.pega) { const g = this.pega; this.pega = null; if (g.andou && this.volume) this.volume.queLado = this.volume.queLado < 0 ? -1 : 1; if (!g.andou && e.type === 'pointerup' && this.volume?.ativo) this.avisos.aoTocarVolume?.(this.volume.dentro(e.clientX, e.clientY)); return; }
      if (!dedos.delete(e.pointerId)) return;
      clearTimeout(relogio); el.style.cursor = 'grab';
      if (belisca) { if (dedos.size < 2) { belisca = null; ini = null; this.#assentarZoom(); } return; }
      const i = ini, corria = corre; ini = null; corre = false; if (!i || e.type === 'pointercancel') { this.avisos.aoApontar?.(null); return; }
      if (corria) { const id = this.apontado; this.avisos.aoApontar?.(null); if (id) this.avisos.aoTocar?.(id); return; }
      if (i.andou) {
        if (performance.now() - i.ut > 90) this.vel.s = this.vel.y = 0;
        if (!this.perto) { // longe, a sala para de frente para um nicho
          const alvo = this.quer.s + limitar(this.vel.s * 260, -NICHO.passo * 1.6, NICHO.passo * 1.6); let k = Math.round(alvo / NICHO.passo); const de = Math.round(i.s / NICHO.passo); if (k === de && Math.abs(this.vel.s) > .0004) k += Math.sign(this.vel.s); this.quer.s = k * NICHO.passo; this.quer.y = mist(this.quer.y, OLHAR, .75); this.vel.s = 0; this.#virou();
        }
        this.acordar(); return;
      }
      this.#toque(e);
    };
    el.addEventListener('pointerup', solta); el.addEventListener('pointercancel', solta);
    el.addEventListener('pointerleave', e => { if (!dedos.size && e.pointerType === 'mouse') { this.apontar(null); this.avisos.aoApontar?.(null); } });
    el.addEventListener('contextmenu', e => { if (e.pointerType === 'touch' || corre) e.preventDefault(); });
    el.addEventListener('wheel', e => {
      if (!this.p) return; e.preventDefault(); if (this.volume?.ativo) return; const m = e.deltaMode ? 20 : 1;
      if (e.ctrlKey || e.metaKey) { this.#zoom(this.quer.d * Math.exp(e.deltaY * m * .008), this.#focoEm(e.clientX, e.clientY)); clearTimeout(this.assentaZoom); this.assentaZoom = setTimeout(() => this.#assentarZoom(), 180); }
      else if (this.perto) { this.quer.s += e.deltaX * m / px(); this.quer.y -= e.deltaY * m / px(); this.#prender(); }
      else { this.roda = (this.roda || 0) + (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * m; this.quer.s += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * m * .0022; clearTimeout(this.assenta); this.assenta = setTimeout(() => { this.quer.s = Math.round(this.quer.s / NICHO.passo) * NICHO.passo; this.#virou(); this.acordar(); }, 160); }
      this.acordar();
    }, { passive: false });
  }
  #virou() { this.avisos.aoVirar?.(this.vao); }
  /** O ponto da estante debaixo dos dedos, se ali houver livros. */
  #focoEm(cx, cy) { const a = this.alvoEm(cx, cy, true); return a && a.tipo !== 'agua' && this.temLivros(a.vao, a.y) ? { vao: a.vao, x: a.x, y: a.y } : null; }
  /** Chega perto ou se afasta. Sem livros debaixo dos dedos, só se afasta. */
  #zoom(d, foco) {
    const era = this.perto; d = limitar(d, .5, this.longe);
    if (d < this.quer.d && !era && !foco) return;
    if (!era && foco && d < this.quer.d) { const volta = this.p.n * NICHO.passo; let s = foco.vao * NICHO.passo + limitar(foco.x, -.42, .42); s += Math.round((this.quer.s - s) / volta) * volta; const k = limitar((this.longe - d) / (this.longe - 1), 0, 1); this.quer.s = mist(this.quer.s, s, k); this.quer.y = mist(this.quer.y, foco.y, k); }
    this.quer.d = d; if (this.perto) this.#prender(); if (era !== this.perto) this.#virou(); this.acordar();
  }
  #assentarZoom() { if (this.quer.d > 1.7) this.afastar(); else if (this.quer.d > 1.25) this.quer.d = this.#pertinho(); this.#virou(); this.acordar(); }
  #toque(e) {
    const dedo = e.pointerType !== 'mouse', a = this.alvoEm(e.clientX, e.clientY, dedo), agora = performance.now(); if (!a) return;
    // dois toques seguidos valem um: o primeiro já aproximou, e o segundo cairia em um livro que ainda está chegando
    if (agora - (this.chegou || -9999) < 480) return;
    if (a.tipo === 'agua') { this.pingar(a.x, a.z, 1.3); this.avisos.aoTocarAgua?.(); return; }
    if (a.tipo === 'livro' && (a.largura >= (dedo ? 13 : 7))) { this.avisos.aoTocar?.(a.id); return; }
    // de perto, dois toques fora de um livro voltam para a sala
    if (this.perto) { if (agora - (this.tocouFora || -9999) < 360) { this.tocouFora = 0; this.afastar(); this.#virou(); } else this.tocouFora = agora; return; }
    if (this.temLivros(a.vao, a.y)) { this.chegou = agora; this.virar(a.vao, { perto: true, x: limitar(a.x, -.32, .32), y: a.y }); } else this.virar(a.vao);
    this.#virou();
  }

  /* ---------- o laço ---------- */

  medir() {
    const L = this.tela.clientWidth, A = this.tela.clientHeight; if (!L || !A) return;
    this.r.setPixelRatio(this.nitidez); this.r.setSize(L, A, false);
    this.cam.aspect = L / A; this.cam.fov = this.cam.aspect < .8 ? 66 : limitar(60 - (this.cam.aspect - 1.2) * 6, 44, 62); this.cam.updateProjectionMatrix();
    const w = this.r.domElement.width, h = this.r.domElement.height, k = .5; this.u.uTela.value.set(w, h); this.u.uPx.value = h / (2 * Math.tan(this.cam.fov * Math.PI / 360));
    this.rt?.dispose(); this.rt = new WebGLRenderTarget(Math.round(w * k), Math.round(h * k), { samples: 0 }); this.u.uReflexo.value = this.rt.texture;
    if (this.p) { const perto = this.perto; this.longe = this.#distanciaDaSala(); if (!perto) this.quer.d = this.esta.d = this.longe; }
    this.acordar();
  }
  acordar() { this.visto = performance.now(); if (this.ligada && !this.quadro) this.quadro = requestAnimationFrame(t => this.#laco(t)); }
  ligar() { this.ligada = true; this.antes = 0; this.acordar(); }
  desligar() { this.ligada = false; cancelAnimationFrame(this.quadro); this.quadro = 0; }
  #laco(agora) {
    this.quadro = 0; if (!this.ligada || this.perdida || document.hidden) return;
    this.quadro = requestAnimationFrame(t => this.#laco(t));
    // parada, a sala respira a 30 quadros; mexida, vai a 60. Sem ninguém por perto há um minuto, o fogo segue mais devagar; há quatro, quase para.
    const parada = agora - this.visto, minimo = parada > 240000 ? 200 : parada > 60000 ? 62 : parada > 1500 ? 30 : 0; if (this.antes && agora - this.antes < minimo) return;
    const dt = Math.min(.05, this.antes ? (agora - this.antes) / 1000 : .016), real = this.antes ? agora - this.antes : 16; this.antes = agora; this.#passo(dt); this.desenhar();
    if (parada < 1200 && !this.acervo.fila) this.#cansar(real);
  }
  /** Aparelho que não acompanha ganha uma imagem menos fina, não uma sala travada. */
  #cansar(ms) { this.ritmo = mist(this.ritmo ?? 16, ms, .05); this.conta = (this.conta || 0) + 1; if (this.conta > 90 && this.ritmo > 27 && this.nitidez > 1) { this.nitidez = Math.max(1, this.nitidez - .35); this.conta = 0; this.ritmo = 16; this.medir(); } }
  #passo(dt) {
    const e = this.esta, q = this.quer, u = this.u; this.t += dt; u.uT.value = this.t; if (!this.calmo) { u.uFogo.value = this.t; if (this.fogos) this.#tremer(); }
    if (this.perto && (Math.abs(this.vel.s) + Math.abs(this.vel.y) > .00004) && !this.arrasta) { q.s += this.vel.s * dt * 1000; q.y += this.vel.y * dt * 1000; if (this.#prender()) this.vel.s *= .6; const f = Math.exp(-dt * 4.2); this.vel.s *= f; this.vel.y *= f; this.visto = performance.now(); }
    const k = this.calmo ? 1 : 1 - Math.exp(-dt * 7), kd = this.calmo ? 1 : 1 - Math.exp(-dt * 4.6); let mexe = 0;
    for (const c of ['s', 'y']) { mexe += Math.abs(q[c] - e[c]); e[c] = mist(e[c], q[c], k); } mexe += Math.abs(q.d - e.d); e.d = mist(e.d, q.d, kd);
    if (this.voando) { u.uVoo.value = Math.min(1, u.uVoo.value + dt / 2.6); if (u.uVoo.value >= 1) this.voando = false; this.visto = performance.now(); }
    u.uPuxa.value = mist(u.uPuxa.value, this.apontado ? 1 : 0, 1 - Math.exp(-dt * 14));
    this.nuvem = Math.max(0, (this.nuvem || 0) - dt / 1.6); u.uExp.value = NOITE.exposicao * (1 - .26 * u.uPerto.value) * (1 - .55 * Math.sin(Math.PI * Math.min(1, this.nuvem)));
    if (mexe > .0008) this.visto = performance.now();
    u.uPerto.value = limitar((2.2 - e.d) / 1.2, 0, 1);
    const { olho, q: giro } = this.#pose(e); if (!this.calmo && !this.apontado) { olho.y += Math.sin(this.t * .5) * .004; olho.x += Math.sin(this.t * .37) * .004; }
    if (this.volume?.passo(dt, this)) this.visto = performance.now();
    this.cam.position.copy(olho); this.cam.quaternion.copy(giro); this.cam.updateMatrixWorld(); u.uOlho.value.copy(olho);
    if (e.d < 1.9 && mexe < .05 && !this.voando) this.#nitidos(); this.acervo.trabalhar(mexe > .02 ? 3 : 9);
  }
  #nitidos() {
    const p = this.p, meiaA = Math.tan(this.cam.fov * Math.PI / 360) * this.esta.d * 1.35, meiaL = meiaA * this.cam.aspect, saida = [];
    const volta = p.n * NICHO.passo; for (const [id, l] of p.lugares) { let ds = l.vao * NICHO.passo + l.x - this.esta.s; ds -= Math.round(ds / volta) * volta; if (Math.abs(ds) < meiaL && l.y < this.esta.y + meiaA && l.y + l.a > this.esta.y - meiaA) saida.push([Math.abs(ds), id]); }
    if (saida.length) this.acervo.detalhar(saida.sort((a, b) => a[0] - b[0]).slice(0, 220).map(x => x[1]).sort());
  }
  desenhar() {
    const { r, u } = this; if (!this.p || !this.rt) return;
    
    // de perto a água não aparece: o reflexo não precisa ser desenhado
    const longe = this.esta.d > 1.3; if (longe) { u.uEspelho.value = 1; this.agua.visible = false; u.uReflexo.value = null; r.setRenderTarget(this.rt); r.clear(); r.render(this.cena, this.cam); }
    u.uEspelho.value = 0; this.agua.visible = longe; u.uReflexo.value = this.rt.texture; r.setRenderTarget(null); r.clear(); r.render(this.cena, this.cam);
    this.volume?.desenhar(r, u);
  }
  /** Corre o tempo de uma vez: serve aos testes e a quem volta de outra tela. */
  adiantar(segundos) { for (let t = 0; t < segundos; t += .04) this.#passo(.04); this.desenhar(); }
  /** Olha para a cúpula por um instante. */
  olharCupula(sim = true) { this.quer.y = sim ? 4.6 : OLHAR; this.quer.d = this.longe; this.acordar(); }
  /** Onde um livro aparece na tela agora: centro e altura em pontos de tela. */
  naTela(id) {
    const q = this.p.lugares.get(id); if (!q) return null;
    const P = (y, z) => { const v = new Vector3(...noMundo(this.p, q.vao, q.x, y, z)).project(this.cam); return { x: (v.x + 1) / 2 * this.tela.clientWidth, y: (1 - v.y) / 2 * this.tela.clientHeight, z: v.z }; };
    const a = P(q.y, q.frente ? -.13 : -.02), b = P(q.y + q.a, q.frente ? -.13 : -.02); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, alto: Math.abs(a.y - b.y), frente: q.frente };
  }
  /** Onde um ponto do nicho aparece na tela: `x` e `y` em metros, na boca do nicho. */
  pontoNaTela(vao, x, y) { const v = new Vector3(...noMundo(this.p, vao, x, y, .015)).project(this.cam); return { x: (v.x + 1) / 2 * this.tela.clientWidth, y: (1 - v.y) / 2 * this.tela.clientHeight }; }
  fim() { this.desligar(); this.rt?.dispose(); this.r.dispose(); }
}
