// A cor de um livro a partir da capa ou da foto da lombada. O cálculo é puro; só `corDaImagem` usa a tela.

/** Cores para tocar na ficha e para entender nomes de cor em listas. */
export const CORES_COMUNS = [
  ['vermelho', '#b3202c'], ['vinho', '#6b1f2e'], ['laranja', '#d8692a'], ['amarelo', '#e3b32f'], ['verde', '#3c7a4b'], ['verde escuro', '#1f4636'],
  ['turquesa', '#2b8f94'], ['azul claro', '#6fa8cf'], ['azul', '#2559a0'], ['azul escuro', '#1b2f55'], ['roxo', '#5f3d85'], ['rosa', '#d6789a'],
  ['marrom', '#6f4a2f'], ['bege', '#dccbab'], ['branco', '#f4f3ef'], ['cinza', '#8b8f91'], ['preto', '#1d1d1f'],
].map(([nome, cor]) => ({ nome, cor }));

/* OKLab: nele, distância de matiz e de claridade se parecem com o que o olho vê */
const linear = Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
function paraLab(r, g, b) {
  const R = linear[r], G = linear[g], B = linear[b];
  const l = Math.cbrt(.4122214708 * R + .5363325363 * G + .0514459929 * B);
  const m = Math.cbrt(.2119034982 * R + .6806995451 * G + .1073969566 * B);
  const s = Math.cbrt(.0883024619 * R + .2817188376 * G + .6299787005 * B);
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s];
}
function paraHex(L, a, b) {
  const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
  return '#' + [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s]
    .map(c => { const v = c <= .0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - .055; return Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0'); }).join('');
}

/** Muda claridade (soma), croma (vezes) e matiz (graus) de uma cor, no mesmo espaço em que o olho compara. */
export function ajustar(hex, { claro = 0, vivo = 1, gira = 0, fixo = null } = {}) {
  const [L, a, b] = paraLab(...[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)));
  const c = Math.hypot(a, b) * vivo, m = Math.atan2(b, a) + gira * Math.PI / 180;
  return paraHex(Math.min(.98, Math.max(.06, fixo ?? L + claro)), c * Math.cos(m), c * Math.sin(m));
}
export const claridade = hex => paraLab(...[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)))[0];

const FAIXAS = 36, NEUTRO = .024, VIVO = .09;

/**
 * A cor que a pessoa diria que o livro tem. Recebe RGBA (Uint8ClampedArray) e devolve '#rrggbb', ou null sem pixels.
 * Cada pixel vota no seu matiz com peso de 1 (quase cinza) a 5 (vivo): uma cor viva em um quinto da imagem
 * ganha do branco ou do preto que sobra, mas um título vermelho pequeno não ganha de uma capa branca.
 */
export function corDominante(pixels) {
  const matizes = Array.from({ length: FAIXAS }, () => []), neutros = [[], [], []];
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    const [L, a, b] = paraLab(pixels[i], pixels[i + 1], pixels[i + 2]), croma = Math.hypot(a, b);
    if (croma < NEUTRO || L < .12) neutros[L < .35 ? 0 : L < .82 ? 1 : 2].push([L, a, b, 1]);
    else {
      const faixa = Math.floor(((Math.atan2(b, a) / (2 * Math.PI) + 1) % 1) * FAIXAS) % FAIXAS;
      matizes[faixa].push([L, a, b, 1 + 4 * Math.min(1, (croma - NEUTRO) / (VIVO - NEUTRO))]);
    }
  }
  const peso = grupo => grupo.reduce((t, p) => t + p[3], 0);
  // cada matiz conta com os dois vizinhos, para uma cor na divisa das faixas não perder metade dos votos
  const grupos = [...neutros, ...matizes.map((g, i) => [...matizes[(i + FAIXAS - 1) % FAIXAS], ...g, ...matizes[(i + 1) % FAIXAS]])];
  const pesos = grupos.map(peso), maior = Math.max(...pesos);
  if (!(maior > 0)) return null;
  const escolhido = grupos[pesos.indexOf(maior)];

  // dentro do matiz, a claridade mais comum: média de azul claro com azul escuro não é a cor de nenhum dos dois
  const claridade = new Array(12).fill(0);
  for (const p of escolhido) claridade[Math.floor(p[0] * 10)] += p[3];
  const soma = k => (claridade[k - 1] || 0) + claridade[k] + (claridade[k + 1] || 0);
  const centro = claridade.map((_, k) => soma(k)).reduce((m, v, k, t) => (v > t[m] ? k : m), 0);
  let L = 0, a = 0, b = 0, t = 0;
  for (const p of escolhido) {
    if (Math.abs(Math.floor(p[0] * 10) - centro) > 1) continue;
    L += p[0] * p[3]; a += p[1] * p[3]; b += p[2] * p[3]; t += p[3];
  }
  return paraHex(L / t, a / t, b / t);
}

function carregar(endereco, externo) {
  return new Promise((ok, erro) => {
    const img = new Image(), relogio = setTimeout(() => erro(new Error('tempo esgotado')), 12000);
    if (externo) img.crossOrigin = 'anonymous';
    img.onload = () => { clearTimeout(relogio); ok(img); };
    img.onerror = () => { clearTimeout(relogio); erro(new Error('imagem não abriu')); };
    img.src = endereco;
  });
}

/**
 * Cor de uma capa (endereço) ou da foto da lombada (File). A foto não sai do aparelho.
 * Devolve null quando a imagem não abre ou o navegador não deixa ler os pixels.
 */
export async function corDaImagem(origem) {
  const arquivo = typeof origem !== 'string';
  const endereco = arquivo ? URL.createObjectURL(origem) : origem;
  try {
    const img = await carregar(endereco, !arquivo);
    const { naturalWidth: w, naturalHeight: h } = img;
    if (!w || !h) return null;
    // na foto, a lombada está no meio e o resto é mão, mesa ou outro livro
    const corte = arquivo ? { x: w * .4, y: h * .25, w: w * .2, h: h * .5 } : { x: 0, y: 0, w, h };
    const escala = Math.min(1, 80 / Math.max(corte.w, corte.h));
    const tela = document.createElement('canvas');
    tela.width = Math.max(1, Math.round(corte.w * escala)); tela.height = Math.max(1, Math.round(corte.h * escala));
    const c = tela.getContext('2d', { willReadFrequently: true });
    c.imageSmoothingQuality = 'high';
    c.drawImage(img, corte.x, corte.y, corte.w, corte.h, 0, 0, tela.width, tela.height);
    return corDominante(c.getImageData(0, 0, tela.width, tela.height).data);
  } catch { return null; } finally { if (arquivo) URL.revokeObjectURL(endereco); }
}

/** O nome da cor comum mais parecida, como "azul escuro". */
export function nomeDaCor(hex) {
  const lab = c => paraLab(...[1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))), a = lab(hex);
  const longe = c => { const b = lab(c.cor); return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 * 3 + (a[2] - b[2]) ** 2 * 3; };
  return CORES_COMUNS.reduce((m, c) => (longe(c) < longe(m) ? c : m)).nome;
}
