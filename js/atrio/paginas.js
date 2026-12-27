// As páginas do livro na mão: ex-líbris, folha de rosto e a página da esquerda, compostas como em um livro antigo.
import { tela } from './encadernar.js';
import { emblemaDe, pintarEmblema } from './emblemas.js';
import { LETRA } from './letras.js';

const PAPEL = '#f2ecdb', PRETO = '#1c1a1e', RUBRO = '#b23a1c', ANIL = '#24407f';
const F = (corpo, peso = 400) => `${peso} ${corpo}px ${LETRA}`;
const cabe = (c, t, larg, corpo, peso, piso = .4) => { for (; corpo > piso; corpo *= .94) { c.font = F(corpo, peso); if (c.measureText(t).width <= larg) break; } return corpo; };
function quebrar(c, t, larg) { const linhas = ['']; for (const p of String(t).split(/\s+/)) { const com = linhas.at(-1) ? linhas.at(-1) + ' ' + p : p; if (c.measureText(com).width <= larg || !linhas.at(-1)) linhas[linhas.length - 1] = com; else linhas.push(p); } return linhas; }

function folha(l, a) {
  const c = tela(l, a, Math.min(46, 1000 / a)); c.fillStyle = PAPEL; c.fillRect(0, 0, l, a);
  c.save(); for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${i % 2 ? '120,90,40' : '255,255,255'},${.03 + (i % 7) * .006})`; const x = (i * 7.31 % 1 + i * .618 % 1) % 1 * l, y = (i * .7548 % 1) * a; c.fillRect(x, y, .05 + (i % 5) * .05, .03); } c.restore();
  const g = c.createLinearGradient(0, 0, l, 0); g.addColorStop(0, 'rgba(90,60,20,.10)'); g.addColorStop(.2, 'rgba(90,60,20,0)'); g.addColorStop(1, 'rgba(120,80,20,.07)'); c.fillStyle = g; c.fillRect(0, 0, l, a);
  c.textAlign = 'center'; c.textBaseline = 'alphabetic'; return c;
}

/** Guarda estampada com o ex-líbris da biblioteca colado. */
export function exLibris(guarda, livro, { biblioteca = '' }, l, a) {
  const c = tela(l, a, Math.min(40, 1000 / a)); c.drawImage(guarda, 0, 0, l, a);
  const w = Math.min(6.4, l * .5), h = w * 1.28, x = (l - w) / 2, y = (a - h) / 2; c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(x + .08, y + .12, w, h); c.fillStyle = PAPEL; c.fillRect(x, y, w, h);
  c.strokeStyle = ANIL; c.lineWidth = .06; c.strokeRect(x + .22, y + .22, w - .44, h - .44);
  // o átrio visto de dentro: arco, cúpula com estrelas e a água
  const cx = l / 2, r = w * .29, cy = y + h * .43; c.fillStyle = ANIL; c.beginPath(); c.arc(cx, cy, r, Math.PI, 0); c.lineTo(cx + r, cy + r * .95); c.lineTo(cx - r, cy + r * .95); c.fill();
  c.fillStyle = PAPEL; for (const [i, j, k] of [[-.55, -.38, .06], [.5, -.42, .06], [0, -.72, .07], [-.24, -.2, .045], [.26, -.16, .045]]) { c.beginPath(); for (let n = 0; n < 16; n++) { const q = n % 2 ? k * .4 : k * 1.5, t = n / 16 * Math.PI * 2; c.lineTo(cx + i * r + Math.cos(t) * q * r, cy + j * r + Math.sin(t) * q * r); } c.fill(); }
  c.lineWidth = .05; c.strokeStyle = PAPEL; for (let n = 0; n < 4; n++) { c.beginPath(); for (let k = 0; k <= 30; k++) c.lineTo(cx - r + k / 30 * 2 * r, cy + r * (.42 + n * .14) + Math.sin(k * .9 + n) * r * .025); c.stroke(); }
  c.textAlign = 'center'; c.fillStyle = RUBRO; c.font = F(w * .115); c.fillText('Ex libris', cx, y + h * .77);
  const nome = biblioteca && !/^minha biblioteca$/i.test(biblioteca) ? biblioteca : 'Atrium'; c.fillStyle = PRETO; cabe(c, nome, w - 1, w * .10, 400); c.fillText(nome, cx, y + h * .88);
  return c.canvas;
}

export function folhaDeRosto(livro, extra, l, a) {
  const c = folha(l, a), cx = l * .53, w = l * .74; let y = a * .13;
  const autor = (livro.autores || []).join(', '); c.fillStyle = PRETO;
  if (autor) { cabe(c, autor, w, 1.02, 500); c.fillText(autor, cx, y); }
  y = a * .25; let corpo = Math.min(2.5, l * .17), linhas; const t = livro.titulo || (livro.isbn ? 'ISBN ' + livro.isbn : 'Livro sem título');
  for (; corpo > .6; corpo *= .94) { c.font = F(corpo, 400); linhas = quebrar(c, t, w); if (linhas.length <= 4 && linhas.every(x => c.measureText(x).width <= w)) break; }
  c.fillStyle = RUBRO; linhas.forEach((x, i) => c.fillText(x, cx, y + i * corpo * 1.04 + corpo * .4)); y += linhas.length * corpo * 1.04 + corpo * .35;
  if (livro.subtitulo) { c.fillStyle = PRETO; c.font = F(.80); for (const x of quebrar(c, livro.subtitulo, w * .92).slice(0, 3)) { c.fillText(x, cx, y); y += .96; } }
  c.fillStyle = ANIL; const lado = l * .24; pintarEmblema(c, emblemaDe(livro), cx - lado / 2, Math.max(y + .6, a * .54), lado);
  c.fillStyle = PRETO; y = a * .84; const pe = [livro.editora, livro.ano ? String(livro.ano) : ''].filter(Boolean); for (const x of pe) { cabe(c, x, w, .78, 500); c.fillText(x, cx, y); y += .98; }
  return c.canvas;
}

export function folhaDaEsquerda(livro, extra, l, a) {
  const c = folha(l, a), x = l * .13, w = l * .72; let y = a * .13; c.textAlign = 'left';
  const item = (rotulo, valor, cor) => { if (!valor) return; c.fillStyle = cor; c.font = F(.74); c.fillText(rotulo, x, y); y += .92; c.fillStyle = PRETO; c.font = F(.88, 450); for (const t of quebrar(c, valor, w).slice(0, 3)) { c.fillText(t, x, y); y += 1.0; } y += .44; };
  const cm = n => String(Math.round(n * 10) / 10).replace('.', ',');
  [['Tema', livro.tema], ['Lugar na estante', extra.lugar], ['Leitura', extra.leitura], ['Trilha', (extra.trilhas || []).slice(0, 2).join('; ')], ['Páginas', livro.paginas ? String(livro.paginas) : ''], ['Medidas', livro.altura ? `${cm(livro.altura)}${livro.largura ? ' × ' + cm(livro.largura) : ''} cm` : ''], ['ISBN', livro.isbn], ['Anotação', livro.notas]].forEach(([r, v], i) => { if (y < a * .86) item(r, v, i % 2 ? ANIL : RUBRO); });
  return c.canvas;
}
