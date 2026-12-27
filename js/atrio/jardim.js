// O jardim dos nichos sem livros: uma parede pintada, à maneira dos jardins romanos de Livia, em Prima Porta.
import { sorteio } from './sorteio.js';

export function pintarJardim(L = 512, A = 1024) {
  const c = document.createElement('canvas'); c.width = L; c.height = A;
  const x = c.getContext('2d'), r = sorteio('jardim de Livia'), g = x.createLinearGradient(0, 0, 0, A);
  g.addColorStop(0, '#2f7480'); g.addColorStop(.5, '#5d9a98'); g.addColorStop(.8, '#7fa88c'); x.fillStyle = g; x.fillRect(0, 0, L, A);
  const folha = (px, py, t, ang, cor) => { x.save(); x.translate(px, py); x.rotate(ang); x.fillStyle = cor; x.beginPath(); x.moveTo(-t, 0); x.quadraticCurveTo(0, -t * .52, t, 0); x.quadraticCurveTo(0, t * .52, -t, 0); x.fill(); x.restore(); };
  const verdes = [['#4c8a84', '#568f86', '#417c7a'], ['#2b5f52', '#356b53', '#1f4c42', '#42775a'], ['#163c30', '#234f38', '#0f2d27', '#38633a', '#5b7d3f']];
  const copa = (cx, cy, rx, ry, n, cores, t) => { for (let i = 0; i < n; i++) { const a = r() * 6.28, k = Math.sqrt(r()); folha(cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k, t * (.6 + r() * .7), r() * 6.28, cores[Math.floor(r() * cores.length)]); } };
  // ao fundo, árvores azuladas; no meio, a mata; à frente, as fruteiras
  for (let i = 0; i < 9; i++) copa(r() * L, A * (.42 + r() * .16), 70 + r() * 50, 90 + r() * 70, 260, verdes[0], 9);
  for (let i = 0; i < 13; i++) copa(i / 12 * L, A * (.70 + r() * .1), 62, 90, 330, verdes[1], 10);
  const tronco = (px, base, topo, w) => { x.strokeStyle = '#5a3d27'; x.lineCap = 'round'; x.lineWidth = w; x.beginPath(); x.moveTo(px, base); x.bezierCurveTo(px + 10, base - (base - topo) * .4, px - 14, base - (base - topo) * .7, px + 4, topo); x.stroke(); x.lineWidth = w * .5; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(px - 2, topo + 90); x.quadraticCurveTo(px + s * 30, topo + 40, px + s * 62, topo - 10); x.stroke(); } };
  const fruta = (px, py, t, cor) => { x.fillStyle = cor; x.beginPath(); x.arc(px, py, t, 0, 7); x.fill(); x.fillStyle = 'rgba(255,235,190,.28)'; x.beginPath(); x.arc(px - t * .3, py - t * .35, t * .32, 0, 7); x.fill(); };
  for (const [px, topo, cor] of [[L * .27, A * .40, '#c97a22'], [L * .76, A * .36, '#9e2f27']]) {
    tronco(px, A * .9, topo, 13); copa(px, topo - 20, 108, 118, 900, verdes[2], 12);
    for (let i = 0; i < 17; i++) { const a = r() * 6.28, k = Math.sqrt(r()); fruta(px + Math.cos(a) * 92 * k, topo - 20 + Math.sin(a) * 100 * k, 8.5 + r() * 3.5, cor); }
  }
  for (let i = 0; i < 900; i++) folha(r() * L, A * (.84 + r() * .14), 9 + r() * 8, -1.57 + (r() - .5) * 1.7, verdes[2][Math.floor(r() * 5)]);
  for (let i = 0; i < 46; i++) { const px = r() * L, py = A * (.83 + r() * .1), cor = ['#f1e7d2', '#d9455a', '#e8c14e', '#c9d7f0'][Math.floor(r() * 4)]; for (let k = 0; k < 5; k++) { x.fillStyle = cor; x.beginPath(); x.ellipse(px + Math.cos(k * 1.256) * 4.4, py + Math.sin(k * 1.256) * 4.4, 3.6, 2.6, k * 1.256, 0, 7); x.fill(); } x.fillStyle = '#6b3b10'; x.beginPath(); x.arc(px, py, 1.9, 0, 7); x.fill(); }
  const ave = (px, py, s, vira, corpo, peito) => { x.save(); x.translate(px, py); x.scale(vira * s, s); x.fillStyle = corpo; x.beginPath(); x.ellipse(0, 0, 17, 9, -.25, 0, 7); x.fill(); x.beginPath(); x.moveTo(-12, 1); x.lineTo(-38, 12); x.lineTo(-33, 2); x.fill(); x.beginPath(); x.arc(15, -9, 7, 0, 7); x.fill(); x.fillStyle = peito; x.beginPath(); x.ellipse(7, 2, 9, 6, -.5, 0, 7); x.fill(); x.fillStyle = '#2b2118'; x.beginPath(); x.moveTo(21, -10); x.lineTo(29, -8); x.lineTo(21, -6); x.fill(); x.beginPath(); x.arc(17, -10.5, 1.3, 0, 7); x.fill(); x.restore(); };
  ave(L * .5, A * .265, 1, 1, '#33557f', '#d08a4c'); ave(L * .62, A * .56, 1.05, -1, '#6a4a2c', '#e6d5ae'); ave(L * .14, A * .22, .8, 1, '#7d2f24', '#e0b878');
  // pássaro voando
  x.strokeStyle = '#21384c'; x.lineWidth = 3.4; x.lineCap = 'round'; for (const [px, py, s] of [[L * .46, A * .12, 1], [L * .58, A * .155, .7]]) { x.beginPath(); x.moveTo(px - 24 * s, py - 8 * s); x.quadraticCurveTo(px - 9 * s, py - 13 * s, px, py); x.quadraticCurveTo(px + 9 * s, py - 13 * s, px + 24 * s, py - 8 * s); x.stroke(); }
  // a cerca baixa de treliça
  x.strokeStyle = '#d9c48f'; x.lineWidth = 5; for (let i = -4; i < 12; i++) { x.beginPath(); x.moveTo(i * 64, A); x.lineTo(i * 64 + 92, A * .905); x.stroke(); x.beginPath(); x.moveTo(i * 64 + 92, A); x.lineTo(i * 64, A * .905); x.stroke(); }
  x.lineWidth = 8; x.beginPath(); x.moveTo(0, A * .905); x.lineTo(L, A * .905); x.stroke();
  // craquelado leve da pintura antiga
  x.globalAlpha = .10; x.strokeStyle = '#fff6dc'; x.lineWidth = 1; for (let i = 0; i < 70; i++) { let px = r() * L, py = r() * A; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 6; k++) x.lineTo(px += (r() - .5) * 46, py += (r() - .5) * 46); x.stroke(); }
  return c;
}
