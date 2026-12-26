// A planta do átrio: quantos nichos, que grupo fica em qual e o lugar exato de cada livro. Só conta, sem tela. Em metros.
import { medidasDe } from '../modelo.js';

export const NICHO = { passo: 1.14, util: .92, fundo: .27, baixo: .56, alto: 2.21, minimo: 14 };
const FOLGA = .025, ENTRE_CAPAS = .03;
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));

/** Medidas do livro em metros, dentro do que cabe em um nicho. */
export function corpo(livro) {
  const m = medidasDe(livro);
  return { e: limitar(m.espessura, .4, 15) / 100, a: limitar(m.altura, 8, 48) / 100, l: limitar(m.largura, 6, 26) / 100 };
}
const linhasPara = maior => (maior <= .29 ? 5 : maior <= .375 ? 4 : 3);

/**
 * Distribui os grupos em nichos. `jeito`: 'auto' mostra as capas quando o grupo é pequeno; 'capas' e 'lombadas' valem para todos.
 * Devolve {n, R, oculo, alto, vaos:[{grupo, continua, linhas, usadas}], lugares: Map(id, {vao, linha, x, y, z, yaw, inclina, teto, frente, e, a, l})}.
 */
export function planta(grupos, jeito = 'auto') {
  const vaos = [], lugares = new Map();
  grupos.forEach((grupo, g) => {
    const itens = grupo.livros.map(livro => ({ livro, ...corpo(livro) }));
    const maior = Math.max(...itens.map(i => i.a)), linhas = linhasPara(maior), alto = (NICHO.alto - NICHO.baixo) / linhas;
    const util = NICHO.util - 2 * FOLGA;
    const porCapas = itens.reduce((t, i) => t + i.l + ENTRE_CAPAS, 0) / util;
    const capas = jeito === 'capas' || (jeito === 'auto' && porCapas <= 4.05);
    // corta em fileiras
    const fileiras = [];
    let x = Infinity;
    for (const i of itens) {
      const w = capas ? i.l + ENTRE_CAPAS : i.e;
      if (x + w > util + (capas ? ENTRE_CAPAS : 0)) { fileiras.push({ itens: [], larga: 0 }); x = 0; }
      const f = fileiras.at(-1); f.itens.push({ ...i, x, w }); x += w; f.larga = x;
    }
    // fileiras em nichos; quando sobram prateleiras, os livros ficam na altura dos olhos
    for (let k = 0; k < fileiras.length; k += linhas) {
      const daqui = fileiras.slice(k, k + linhas), pula = daqui.length >= linhas - 1 ? 0 : 1, vao = vaos.length;
      vaos.push({ grupo, g, continua: k > 0, linhas, usadas: daqui.map((_, i) => i + pula) });
      daqui.forEach((f, i) => {
        const linha = i + pula, chao = NICHO.alto - (linha + 1) * alto + .022, teto = NICHO.alto - linha * alto;
        const inicio = -util / 2 + (capas ? (util - f.larga + ENTRE_CAPAS) / 2 : 0);
        for (const it of f.itens) {
          const meio = inicio + it.x + (capas ? it.w - ENTRE_CAPAS : it.w) / 2;
          lugares.set(it.livro.id, {
            vao, linha, x: meio, y: chao, teto, frente: capas, e: it.e, a: it.a, l: it.l,
            // lombada: todas alinhadas pela frente; capa: apoiada no fundo, um pouco deitada para trás
            z: capas ? -.15 : -.018 - it.l / 2, yaw: capas ? -Math.PI / 2 : 0, inclina: capas ? .13 : 0,
          });
        }
      });
    }
  });
  const n = Math.max(NICHO.minimo, vaos.length), R = NICHO.passo / 2 / Math.tan(Math.PI / n);
  return { n, R, passoAng: 2 * Math.PI / n, alto: 3.8 + R * .88, oculo: Math.min(R * .38, 1.6), vaos, lugares, livros: grupos.flatMap(g => g.livros) };
}

/** De dentro do nicho para o mundo. O nicho 0 fica à frente, em -z; `z` positivo vem para o centro da sala. */
export function noMundo(p, vao, x, y, z) {
  const t = vao * p.passoAng, s = Math.sin(t), c = Math.cos(t), d = p.R - z;
  return [s * d + c * x, y, -c * d + s * x];
}
export const giroNoMundo = (p, vao, yaw) => -vao * p.passoAng + yaw;

/** Que livro está em um ponto do nicho, com folga para o dedo. */
export function livroEm(p, vao, x, y, folga = 0) {
  let melhor = null, perto = Infinity;
  for (const [id, l] of p.lugares) {
    if (l.vao !== vao) continue;
    const meia = (l.frente ? l.l : l.e) / 2, dx = Math.max(0, Math.abs(x - l.x) - meia), dy = Math.max(0, l.y - y, y - (l.y + l.a));
    const d = Math.hypot(dx, dy);
    if (d <= folga && d < perto) { perto = d; melhor = id; }
  }
  return melhor;
}
