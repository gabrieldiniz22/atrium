// O livro na mão: sai da estante, gira com o dedo e abre. Medidas de verdade, em centímetros.
import { Scene, PerspectiveCamera, Group, Mesh, PlaneGeometry, BoxGeometry, BufferGeometry, Float32BufferAttribute, ShaderMaterial, CanvasTexture, SRGBColorSpace, NoColorSpace, LinearFilter, LinearMipmapLinearFilter, DoubleSide, Vector3, Matrix4 } from '../../vendor/three.min.js';
import { medidasDe } from '../modelo.js';
import { corDoLivro, desenharCapa, desenharContracapa, desenharGuarda, desenharLombada, tela } from './encadernar.js';
import { fotoDaCapa } from './acervo.js';
import { folhaDeRosto, folhaDaEsquerda, exLibris } from './paginas.js';

const mist = (a, b, k) => a + (b - a) * k, limitar = (v, a, b) => Math.min(b, Math.max(a, v)), suave = t => t * t * (3 - 2 * t);
const linear = hex => [1, 3, 5].map(i => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
const textura = (c, cor = true) => { const t = new CanvasTexture(c); Object.assign(t, { colorSpace: cor ? SRGBColorSpace : NoColorSpace, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: 8 }); return t; };
const B = .24;                 // espessura do papelão da capa

const VERT = /* glsl */`uniform float uAng,uCurva,uLarg,uFolha; varying vec2 vUv; varying vec3 vN,vP;
void main(){ vUv=uv; vec3 p=position,n=normal;
  if(uFolha>.5){ float s=uv.x, A=uAng, C=uCurva; float cx,cz; if(abs(C)<.001){ cx=cos(A)*s; cz=sin(A)*s; } else { cx=(sin(A+C*s)-sin(A))/C; cz=-(cos(A+C*s)-cos(A))/C; } p=vec3(cx*uLarg,position.y,cz*uLarg); float t=A+C*s; n=vec3(-sin(t),0.,cos(t)); }
  vec4 q=modelMatrix*vec4(p,1.); vP=q.xyz; vN=mat3(modelMatrix)*n; gl_Position=projectionMatrix*viewMatrix*q; }`;
const FRAG = /* glsl */`precision highp float; varying vec2 vUv; varying vec3 vN,vP; uniform sampler2D uMapa,uVerso,uOuro; uniform float uTipo,uTemOuro,uFolha,uSombra; uniform vec3 uCor,uLuz,uLuzCor,uAmbCor,uOlho;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
void main(){ vec3 N=normalize(vN),V=normalize(uOlho-vP); bool tras=dot(N,V)<0.; if(tras) N=-N; vec3 c; float brilho=.10,duro=18.; float ouro=0.;
  if(uTipo<.5) c=uCor;                                                   // papelão coberto
  else if(uTipo<1.5){ c=texture2D(uMapa,vUv).rgb; if(uTemOuro>.5) ouro=texture2D(uOuro,vUv).r; } // capa e lombada
  else if(uTipo<2.5){ float f=h(vec2(floor(vUv.x*140.),3.)); c=vec3(.80,.74,.61)*(.80+.24*f); brilho=.02; } // corte das folhas
  else { c=tras?texture2D(uVerso,vec2(1.-vUv.x,vUv.y)).rgb:texture2D(uMapa,vUv).rgb; brilho=.03; float g=vUv.x; c*=1.-.34*exp(-g*15.); }
  if(uTipo>.5&&uTipo<1.5) N=normalize(N+(h(floor(vUv*vec2(420.,630.)))-.5)*.05);
  float d=max(dot(N,uLuz),0.); vec3 L=uAmbCor*(.62+.38*N.y*.5+.19)+uLuzCor*d; vec3 H=normalize(uLuz+V); float s=max(dot(N,H),0.);
  vec3 cor=c*L*uSombra+uLuzCor*brilho*pow(s,duro);
  if(ouro>.01){ vec3 R=reflect(-V,N); float faixa=.5+.5*sin(R.x*5.+R.y*3.4+1.); vec3 o=mix(vec3(.42,.22,.04),vec3(1.25,.92,.42),pow(faixa,1.6)); o=o*(L*.8+.15)+vec3(1.,.8,.45)*pow(s,46.)*1.5; cor=mix(cor,o,ouro); }
  cor=(cor*(2.51*cor+.03))/(cor*(2.43*cor+.59)+.14); gl_FragColor=vec4(pow(clamp(cor,0.,1.),vec3(1./2.2)),1.); }`;
const VEU = /* glsl */`precision mediump float; varying vec2 vUv; uniform float uK; void main(){ float d=length(vUv-.5); gl_FragColor=vec4(.010,.018,.055,uK*(.50+.42*smoothstep(.1,.8,d))); }`;

export class Volume {
  constructor() {
    this.cena = new Scene(); this.cam = new PerspectiveCamera(26, 1, 1, 400); this.k = 0; this.indo = 0; this.abre = 0; this.abrir = 0;
    this.giro = { x: 0, y: 0 }; this.querGiro = { x: 0, y: 0 }; this.vel = 0; this.livro = null; this.lado = 1;
    this.luz = { uLuz: { value: new Vector3(.35, .55, .76).normalize() }, uLuzCor: { value: new Vector3(1.24, 1.18, 1.06) }, uAmbCor: { value: new Vector3(.54, .55, .60) }, uOlho: { value: new Vector3() }, uSombra: { value: 1 } };
    this.veu = new Scene(); const m = new ShaderMaterial({ uniforms: { uK: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy*2.,0.,1.); }', fragmentShader: VEU, transparent: true, depthTest: false, depthWrite: false }); this.veuK = m.uniforms.uK; const q = new Mesh(new PlaneGeometry(1, 1), m); q.frustumCulled = false; this.veu.add(q);
  }
  #mat(u) { return new ShaderMaterial({ uniforms: { uAng: { value: 0 }, uCurva: { value: 0 }, uLarg: { value: 1 }, uFolha: { value: 0 }, uTipo: { value: 0 }, uTemOuro: { value: 0 }, uMapa: { value: null }, uVerso: { value: null }, uOuro: { value: null }, uCor: { value: new Vector3(1, 1, 1) }, ...this.luz, ...Object.fromEntries(Object.entries(u).map(([k, value]) => [k, { value }])) }, vertexShader: VERT, fragmentShader: FRAG, side: DoubleSide }); }

  /** Monta o livro. `extra`: {biblioteca, trilhas:[texto], lugar} aparece nas páginas. `de`: onde ele estava na tela. */
  pegar(livro, extra, de, { vira = 0 } = {}) {
    this.#desmontar(); this.livro = livro; this.extra = extra;
    const m = medidasDe(livro), l = limitar(m.largura, 7, 30), a = limitar(m.altura, 9, 48), e = limitar(m.espessura, .7, 12); Object.assign(this, { l, a, e });
    const g = this.g = new Group(), px = Math.min(44, 1000 / a), cor = new Vector3(...linear(corDoLivro(livro)));
    this.miolo = new Group(); g.add(this.miolo);
    const pinta = (w, h, fn) => { const c = tela(w, h, px), o = tela(w, h, px); fn(c, o); return [textura(c.canvas), textura(o.canvas, false)]; };
    const foto = fotoDaCapa(livro, () => { if (this.livro === livro) this.#vestir(fotoDaCapa(livro)); });
    const [mc, oc] = pinta(l, a, (c, o) => desenharCapa(c, livro, l, a, { ouro: o, imagem: foto })), [ml, ol] = pinta(e, a, (c, o) => desenharLombada(c, livro, e, a, { ouro: o }));
    const pano = this.#mat({ uCor: cor }), capa = this.capaMat = this.#mat({ uTipo: 1, uMapa: mc, uOuro: oc, uTemOuro: 1 });
    // contracapa e miolo
    const atras = new Mesh(new BoxGeometry(l, a, B), pano); atras.position.set(0, 0, -e / 2 + B / 2); this.miolo.add(atras);
    const [mq, oq] = pinta(l, a, (c, o) => desenharContracapa(c, livro, l, a, { ouro: o })), quarta = new Mesh(new PlaneGeometry(l, a), this.#mat({ uTipo: 1, uMapa: mq, uOuro: oq, uTemOuro: 1 })); quarta.rotation.y = Math.PI; quarta.position.z = -e / 2 - .003; this.miolo.add(quarta);
    const bl = l - .35, ba = a - .55, corte = this.#mat({ uTipo: 2 }), folhas = this.#mat({ uTipo: 3, uFolha: 0 });
    const bloco = new Mesh(new BoxGeometry(bl, ba, e - 2 * B), corte); bloco.position.set(-.04, 0, 0); this.miolo.add(bloco);
    // lombada curva, por fora e por dentro
    const n = 14, p = [], uv = [], no = [], ii = [], bojo = Math.min(e * .2, .7);
    for (let i = 0; i <= n; i++) { const t = i / n * 2 - 1, x = -l / 2 - bojo * (1 - t * t), z = t * e / 2, nx = -1, nz = t * bojo * 4 / e; const q = Math.hypot(nx, nz); for (const y of [-a / 2, a / 2]) { p.push(x, y, z); uv.push(i / n, y > 0 ? 1 : 0); no.push(nx / q, 0, nz / q); } if (i) { const b = i * 2; ii.push(b - 2, b, b + 1, b - 2, b + 1, b - 1); } }
    const gl = new BufferGeometry(); gl.setAttribute('position', new Float32BufferAttribute(p, 3)); gl.setAttribute('uv', new Float32BufferAttribute(uv, 2)); gl.setAttribute('normal', new Float32BufferAttribute(no, 3)); gl.setIndex(ii);
    this.lombada = new Mesh(gl, this.#mat({ uTipo: 1, uMapa: ml, uOuro: ol, uTemOuro: 1 })); this.miolo.add(this.lombada);
    // capa da frente, presa na dobra
    this.dobra = new Group(); this.dobra.position.set(-l / 2, 0, e / 2 - B); g.add(this.dobra);
    const papelao = new Mesh(new BoxGeometry(l, a, B * .9), pano); papelao.position.set(l / 2, 0, B / 2); const frente = new Mesh(new PlaneGeometry(l, a), capa); frente.position.set(l / 2, 0, B + .002);
    const cg = tela(l, a, Math.min(40, 900 / a)), guarda = cg.canvas; desenharGuarda(cg, livro, l, a); const tg = this.tg = textura(guarda), dentro = new Mesh(new PlaneGeometry(l - .5, a - .5), this.#mat({ uTipo: 1, uMapa: textura(exLibris(guarda, livro, extra, l, a)) })); dentro.rotation.y = Math.PI; dentro.position.set(l / 2, 0, -.004);
    this.dobra.add(papelao, frente, dentro);
    // a guarda solta e a folha de rosto
    const folha = (mapa, verso, z) => { const f = new Mesh(new PlaneGeometry(1, ba, 24, 1), this.#mat({ uTipo: 3, uFolha: 1, uLarg: bl - .1, uMapa: mapa, uVerso: verso })); f.frustumCulled = false; f.position.set(-l / 2 + .02, 0, z); g.add(f); return f; };
    this.rosto = textura(folhaDeRosto(livro, extra, bl, ba)); this.esq = textura(folhaDaEsquerda(livro, extra, bl, ba));
    this.solta = folha(tg, this.esq, e / 2 - B + .05); this.titulo = folha(this.rosto, this.rosto, e / 2 - B + .045);
    this.cena.add(g); this.k = 0; this.indo = 1; this.abre = this.abrir = 0; this.de = de; this.vira = vira; this.lado = 1; this.queLado = 1;
    this.giro = { x: .06, y: vira ? .9 * vira : de?.frente === false ? Math.PI / 2 : 0 }; this.querGiro = { x: .05, y: -.32 }; this.vel = 0;
  }
  #vestir(img) { const c = tela(this.l, this.a, Math.min(44, 1000 / this.a)); desenharCapa(c, this.livro, this.l, this.a, { imagem: img }); this.capaMat.uniforms.uMapa.value = textura(c.canvas); this.capaMat.uniforms.uTemOuro.value = 0; }
  /** Os dados mudaram: refaz as páginas sem tirar o livro da mão. */
  atualizar(livro, extra) {
    if (!this.g || !this.livro) return;
    const antes = this.livro, muda = ['titulo', 'cor', 'altura', 'largura', 'espessura', 'capa', 'tema', 'paginas'].some(c => antes[c] !== livro[c]) || String(antes.autores) !== String(livro.autores);
    if (muda) { const { k, abre, abrir, giro, querGiro, aoSumir } = this; this.pegar(livro, extra, null); Object.assign(this, { k: Math.max(k, .999), abre, abrir, giro, querGiro, aoSumir }); return; }
    this.livro = livro; const bl = this.l - .35, ba = this.a - .55; this.rosto = textura(folhaDeRosto(livro, extra, bl, ba)); this.esq = textura(folhaDaEsquerda(livro, extra, bl, ba)); this.titulo.material.uniforms.uMapa.value = this.titulo.material.uniforms.uVerso.value = this.rosto; this.solta.material.uniforms.uVerso.value = this.esq;
  }
  largar(de, aoSumir) { this.indo = 0; this.abrir = 0; this.de = de; this.aoSumir = aoSumir; }
  #desmontar() { if (!this.g) return; this.g.traverse(o => { o.geometry?.dispose(); if (o.material) { for (const n of ['uMapa', 'uVerso', 'uOuro']) o.material.uniforms[n]?.value?.dispose?.(); o.material.dispose(); } }); this.cena.remove(this.g); this.g = null; this.livro = null; }
  get ativo() { return !!this.g; }

  /** O ponto da tela cai sobre o livro? */
  dentro(x, y) { const c = this.caixa; return !!c && Math.abs(x - c.x) < c.l / 2 && Math.abs(y - c.y) < c.a / 2; }
  girar(dx, dy) {
    // aberto, o dedo passa de uma página para a outra; fechado, gira o livro
    if (this.abrir) { this.queLado = limitar(this.queLado - dx * 1.1, -1, 1); return; }
    this.querGiro.y += dx; this.querGiro.x = limitar(this.querGiro.x + dy, -.9, .9);
  }
  /** Devolve verdadeiro enquanto alguma coisa se mexe. */
  passo(dt, atrio) {
    if (!this.g) { this.veuK.value = 0; return false; }
    const calmo = atrio.calmo, L = atrio.tela.clientWidth, A = atrio.tela.clientHeight, alto = L / A < .8;
    const v = calmo ? 1 : dt / (this.indo ? .95 : .6); this.k = limitar(this.k + (this.indo ? v : -v), 0, 1);
    if (!this.indo && this.k <= 0) { this.#desmontar(); this.veuK.value = 0; const f = this.aoSumir; this.aoSumir = null; f?.(); return true; }
    const va = calmo ? 1 : dt / 1.5; this.abre = this.abre < this.abrir ? Math.min(this.abrir, this.abre + va) : Math.max(this.abrir, this.abre - va * 1.3);
    const s = suave(this.k), o = suave(this.abre), kg = calmo ? 1 : 1 - Math.exp(-dt * 6.5);
    const alvoY = this.abrir ? 0 : this.querGiro.y, alvoX = this.abrir ? -.10 : this.querGiro.x; this.lado = mist(this.lado, this.queLado ?? 1, kg); this.giro.y = mist(this.giro.y, alvoY, kg); this.giro.x = mist(this.giro.x, alvoX, kg);
    // a câmera: o livro ocupa a parte livre da tela
    this.cam.aspect = L / A; this.cam.updateProjectionMatrix(); const t = Math.tan(this.cam.fov * Math.PI / 360);
    const livre = this.area || { x: 0, y: 0, l: L, a: A }, folga = alto ? .86 : .80;
    const fechado = Math.max(this.a / (livre.a * folga), this.l * 1.12 / (livre.l * .8)), aberto = Math.max(this.a / (livre.a * folga), this.l * (alto ? 1.52 : 2.08) / (livre.l * .96)); // cm por ponto
    const cm = mist(fechado, aberto, o), D = cm * A / (2 * t); this.cam.position.set(0, 0, D); this.cam.near = D * .2; this.cam.far = D * 4; this.cam.updateMatrixWorld(); this.luz.uOlho.value.set(0, 0, D);
    let x = (livre.x + livre.l / 2 - L / 2) * cm + o * this.l * (alto ? .5 - .26 * this.lado : .5), y = (A / 2 - livre.y - livre.a / 2) * cm, esc = 1, gy = this.giro.y, gx = this.giro.x;
    if (this.de) { const k0 = 1 - s, X = (this.de.x - L / 2) * cm, Y = (A / 2 - this.de.y) * cm, S = this.de.alto * cm / this.a; x = mist(x, X, k0); y = mist(y, Y, k0) + Math.sin(Math.PI * s) * this.a * .06; esc = mist(1, S, k0); gy = mist(gy, this.de.frente ? 0 : Math.PI / 2, k0 ** 2); gx *= s; }
    else if (this.vira) { x += this.vira * (1 - s) * L * cm * .7; }
    this.caixa = { x: L / 2 + (livre.x + livre.l / 2 - L / 2), y: A / 2 - y / cm, l: this.l * (1 + o) / cm + 20, a: this.a / cm + 20 };
    const bal = calmo ? 0 : Math.sin(atrio.t * .9) * .018 * s; this.g.position.set(x, y + bal * this.a * .3, 0); this.g.scale.setScalar(esc); this.g.rotation.set(gx + bal * .4, gy + bal, 0, 'XYZ');
    // a capa vai na frente, a guarda atrás dela, a folha de rosto só respira
    const ab = suave(limitar(this.abre * 1.35, 0, 1)), as = suave(limitar(this.abre * 1.5 - .5, 0, 1)); this.dobra.rotation.y = -ab * 3.0;
    this.#folha(this.solta, as * 2.83 + .02, Math.sin(as * Math.PI) * -1.15 + .16 * ab * (1 - as) + .10 * as); this.#folha(this.titulo, .012 + .02 * ab, .13 * ab);
    this.solta.visible = this.titulo.visible = this.abre > .002; this.veuK.value = s;
    return this.k < 1 || this.abre !== this.abrir || Math.abs(this.giro.y - alvoY) > .002;
  }
  #folha(f, ang, curva) { const u = f.material.uniforms; u.uAng.value = ang; u.uCurva.value = curva; }
  desenhar(r) { if (!this.g) return; r.render(this.veu, this.cam); r.clearDepth(); r.render(this.cena, this.cam); }
}
