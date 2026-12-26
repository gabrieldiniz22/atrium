// Papel marmorizado, como o das guardas dos livros antigos. Cada tema tem o seu, sempre o mesmo.
// O cálculo é o da tinta de verdade: gotas que empurram as anteriores e pentes que arrastam a superfície.
// Cada ponto do papel volta no tempo, da última passada do pente até a gota, ou a faixa de tinta, em que caiu.

/** Sorteio com semente: o mesmo texto dá sempre a mesma sequência. */
export function sorteio(texto) {
  let a = 2166136261;
  for (const c of String(texto)) a = Math.imul(a ^ c.codePointAt(0), 16777619);
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// tintas de marmorizador: anil, garança, ocre, malaquita, osso, negro de fumo
const PALETAS = [
  ['#1d3a78', '#c8412b', '#e9d9a8', '#0f1d3d', '#6d9ab8'], ['#7c1f2c', '#e6b04a', '#f0e2c4', '#2a1118', '#c9684a'],
  ['#1f5a4c', '#e8dcb4', '#d0592f', '#0f2a26', '#86b39a'], ['#3b2a63', '#d9a7b0', '#f1e6d2', '#181230', '#c7a23a'],
  ['#0e6a78', '#f2d9b0', '#e07a3c', '#08303a', '#9cc9c4'], ['#5d3a1e', '#e9c981', '#a8371f', '#21130a', '#f3e8cf'],
  ['#28456a', '#f3e7cd', '#8fae5a', '#101c30', '#d98b36'], ['#8c2f5a', '#f0d8c8', '#1f3d6b', '#33101f', '#e4a14c'],
];
export const paletaDe = semente => PALETAS[Math.floor(sorteio('tinta ' + semente)() * PALETAS.length)];

const MAXIMO = 64;
/** A receita do papel: passos em grupos de quatro números. Gota: x, y, raio², cor. Pente: ângulo, espaço, força, -1. Onda: ângulo, altura, frequência, -2 - fase. */
function receita(semente, prop) {
  const r = sorteio('papel ' + semente), p = [], n = 5;
  const gota = (x, y, raio, c) => p.push([x, y, raio * raio, c]), pente = (ang, espaco, forca) => p.push([ang, espaco, forca, -1]), onda = (ang, alto, freq) => p.push([ang, alto, freq, -2 - r() * 6]);
  for (let i = 0; i < 17; i++) {
    // gotas dentro de gotas: é o que faz as veias finas e paralelas
    const x = r() * 1.1 - .05, y = (r() * 1.1 - .05) * prop, base = .04 + r() * .07, c = Math.floor(r() * n);
    gota(x, y, base, c); gota(x + r() * .012, y, base * .7, (c + 1 + Math.floor(r() * 3)) % n); gota(x, y + r() * .01, base * .4, (c + 3) % n);
  }
  const alto = Math.PI / 2;
  [() => { onda(0, .03, 12); onda(alto, .02, 17); },
    () => { pente(alto, .1, .2); pente(0, .05, .07); },
    () => { pente(alto, .12, .22); pente(0, .06, .09); onda(alto, .016, 24); },
    () => { pente(.7, .2, .2); onda(0, .02, 17); },
    () => { pente(0, .09, .16); pente(alto, .07, .09); }][Math.floor(r() * 5)]();
  return { passos: p.reverse().slice(0, MAXIMO), faixas: 5 + Math.floor(r() * 5), torce: r() * 6 };
}

const FRAG = `#version 300 es
precision highp float; uniform vec4 uP[${MAXIMO}]; uniform int uN; uniform vec3 uC[5]; uniform vec2 uT; uniform vec2 uF; out vec4 cor;
vec3 ponto(vec2 q){
  for(int i=0;i<uN;i++){ vec4 p=uP[i];
    if(p.w>=0.){ vec2 d=q-p.xy; float k=dot(d,d); if(k<p.z) return uC[int(p.w)]*(k/p.z>.94?.88:1.); q=p.xy+d*sqrt(1.-p.z/k); }
    else { vec2 u=vec2(cos(p.x),sin(p.x)); float t=dot(q,vec2(-u.y,u.x));
      if(p.w>-1.5){ float c=cos(3.14159265*t/p.y); q-=u*p.z*.5*sign(c)*pow(abs(c),.55); } else q-=u*p.y*sin(t*p.z-p.w-2.); } }
  float f=fract(q.y*uF.x*.55+sin(q.x*4.+uF.y)*.11)*5.; return uC[int(f)]*(fract(f)<.05?.88:1.); }
void main(){ vec2 px=vec2(gl_FragCoord.x,uT.y-gl_FragCoord.y); vec3 s=vec3(0.);
  for(int i=0;i<9;i++) s+=ponto((px+vec2(i%3,i/3)/3.-.33)/uT.x);
  float g=fract(sin(dot(px,vec2(12.9898,78.233)))*43758.5453); cor=vec4(s/9.*(.975+g*.05),1.); }`;

let oficina;   // o desenho é feito pela placa de vídeo quando há uma: fica pronto em um instante
function abrirOficina() {
  try {
    const tela = document.createElement('canvas'), gl = tela.getContext('webgl2', { preserveDrawingBuffer: true });
    const parte = (tipo, texto) => { const s = gl.createShader(tipo); gl.shaderSource(s, texto); gl.compileShader(s); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, parte(gl.VERTEX_SHADER, '#version 300 es\nin vec2 p; void main(){ gl_Position=vec4(p,0.,1.); }')); gl.attachShader(prog, parte(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const onde = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(onde); gl.vertexAttribPointer(onde, 2, gl.FLOAT, false, 0, 0);
    const u = n => gl.getUniformLocation(prog, n);
    return { tela, gl, uP: u('uP'), uN: u('uN'), uC: u('uC'), uT: u('uT'), uF: u('uF') };
  } catch { return null; }
}
const partes = cor => [1, 3, 5].map(i => parseInt(cor.slice(i, i + 2), 16) / 255);

/** Sem placa de vídeo: papel listrado simples com as mesmas tintas. */
function listrado(ctx, L, A, tintas) { for (let y = 0; y < A; y++) { ctx.fillStyle = tintas[Math.floor(y / A * 40) % tintas.length]; ctx.fillRect(0, y, L, 1); } }

const guardados = new Map();
/** O papel de um tema em uma tela própria, guardado para não desenhar de novo. */
export function papel(semente, L = 192, A = 288, tintas = paletaDe(semente)) {
  const chave = [semente, L, A, tintas].join('|');
  let t = guardados.get(chave);
  if (t) return t;
  t = document.createElement('canvas'); t.width = L; t.height = A;
  const ctx = t.getContext('2d');
  if (oficina === undefined || oficina?.gl.isContextLost()) oficina = abrirOficina();
  if (oficina) {
    const { tela, gl } = oficina, { passos, faixas, torce } = receita(semente, A / L);
    if (tela.width !== L || tela.height !== A) { tela.width = L; tela.height = A; }
    gl.viewport(0, 0, L, A);
    gl.uniform4fv(oficina.uP, passos.flat()); gl.uniform1i(oficina.uN, passos.length); gl.uniform3fv(oficina.uC, tintas.flatMap(partes)); gl.uniform2f(oficina.uT, L, A); gl.uniform2f(oficina.uF, faixas, torce);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    ctx.drawImage(tela, 0, 0);
  } else listrado(ctx, L, A, tintas);
  if (guardados.size > 200) guardados.delete(guardados.keys().next().value);
  guardados.set(chave, t);
  return t;
}
