// Desenha as figuras dos mosaicos e calcula onde vai cada pedra. Só se roda para mudar um desenho: node ferramentas/mosaicos.cjs (pede o Playwright).
// As pedras seguem o contorno das figuras, como no opus vermiculatum: cada uma puxa para o meio do seu terreno, medido de lado (Hausner, 2001).
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const pagina = () => {
  const N = 480, C = N / 2, R = N / 2 - 2;
  const FIG = {
    coruja: { cores: ['#1d1a24', '#8a5a2b', '#56351d', '#ecdcb6', '#6b4a2a', '#5f7d3c', '#e0a92e', '#cf6a2a', '#b98a4a'], fn(c, k) {
      k(6); for (let i = 0; i < 9; i++) { const x = -.82 + i * .2; if (Math.abs(x) > .25) folha(c, x, .62 + (i % 2 ? .13 : -.13), .15, i % 2 ? .5 : -.5); }
      k(5); traco(c, .085, [[-.95, .72], [-.4, .60], [.2, .64], [.95, .54]]);
      k(2); elipse(c, 0, .06, .44, .60); poli(c, [[-.36, -.55], [-.34, -.90], [-.08, -.66]]); poli(c, [[.36, -.55], [.34, -.90], [.08, -.66]]); elipse(c, 0, -.42, .42, .34);
      k(3); elipse(c, -.36, .10, .16, .46, .18); elipse(c, .36, .10, .16, .46, -.18);
      k(4); elipse(c, 0, .20, .25, .40); k(9); for (let j = 0; j < 4; j++) for (let i = 0; i < 3 + j % 2; i++) elipse(c, (i - (2 + j % 2) / 2) * .13, -.02 + j * .14, .032, .05);
      k(4); for (const s of [-1, 1]) elipse(c, s * .175, -.44, .185, .185); k(7); for (const s of [-1, 1]) elipse(c, s * .165, -.44, .115, .115); k(1); for (const s of [-1, 1]) elipse(c, s * .155, -.44, .058, .058);
      k(8); poli(c, [[-.05, -.36], [.05, -.36], [0, -.20]]); for (const s of [-1, 1]) elipse(c, s * .13, .61, .085, .05);
    } },
    barco: { cores: ['#1f1a20', '#7a2f1f', '#d9a33a', '#f0e4c6', '#2b6f86', '#6fb0b4', '#eab23c', '#b5372a', '#4a2c1c'], fn(c, k) {
      k(7); elipse(c, .56, -.56, .15, .15); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; traco(c, .035, [[.56 + Math.cos(a) * .20, -.56 + Math.sin(a) * .20], [.56 + Math.cos(a) * .29, -.56 + Math.sin(a) * .29]]); }
      k(9); traco(c, .04, [[0, .30], [0, -.80]]); traco(c, .035, [[-.52, -.62], [.42, -.62]]);
      const vela = (a, b) => { c.beginPath(); c.moveTo(P(-.5 + a * .9), P(-.60)); c.lineTo(P(-.5 + b * .9), P(-.60)); c.quadraticCurveTo(P(-.36 + b * .98), P(-.2), P(-.5 + b * .9), P(.06)); c.lineTo(P(-.5 + a * .9), P(.06)); c.quadraticCurveTo(P(-.36 + a * .98), P(-.2), P(-.5 + a * .9), P(-.60)); c.fill(); };
      for (let i = 0; i < 7; i++) { k(i % 2 ? 8 : 4); vela(i / 7, (i + 1) / 7); }
      k(2); c.beginPath(); c.moveTo(P(-.78), P(.10)); c.quadraticCurveTo(P(-.70), P(.22), P(-.5), P(.22)); c.lineTo(P(.50), P(.22)); c.quadraticCurveTo(P(.74), P(.20), P(.84), P(-.12)); c.quadraticCurveTo(P(.92), P(.40), P(.56), P(.56)); c.lineTo(P(-.46), P(.56)); c.quadraticCurveTo(P(-.78), P(.48), P(-.78), P(.10)); c.fill();
      k(3); traco(c, .045, [[-.70, .30], [0, .31], [.72, .26]]); k(4); elipse(c, .62, .37, .075, .055); k(1); elipse(c, .63, .37, .032, .032); k(9); for (let i = 0; i < 6; i++) traco(c, .026, [[-.46 + i * .16, .40], [-.58 + i * .16, .76]]);
      for (let j = 0; j < 5; j++) { k(j % 2 ? 6 : 5); c.beginPath(); c.moveTo(P(-1.1), P(1.1)); for (let x = -1.1; x <= 1.1; x += .02) c.lineTo(P(x), P(.52 + j * .115 + Math.sin(x * 15 + j * 1.9) * .028)); c.lineTo(P(1.1), P(1.1)); c.fill(); }
    } },
    polvo: { cores: ['#1a1722', '#c65a3a', '#8f3427', '#f0dcb8', '#2c7d86', '#e59a52', '#e8b84a', '#dfe7d4', '#a8462f'], fn(c, k) {
      const braco = (a0, giro, comp, w) => { let x = Math.cos(a0) * .16, y = .06 + Math.sin(a0) * .12, a = a0; const pts = []; for (let i = 0; i < 90; i++) { const t = i / 89; pts.push([x, y, w * (1 - t * .80)]); a += giro * (.004 + t * t * .105); x += Math.cos(a) * comp / 90; y += Math.sin(a) * comp / 90; } return pts; };
      const bs = [[.25, 1, 1.35], [.75, -1, 1.30], [1.25, 1, 1.18], [1.9, -1, 1.18], [2.4, 1, 1.30], [2.9, -1, 1.35], [-.18, -1, 1.22], [3.32, 1, 1.22]].map(([a, g, l]) => braco(a, g, l, .092));
      k(2); for (const b of bs) for (const [x, y, w] of b) elipse(c, x, y, w, w); k(4); for (const b of bs) for (let i = 14; i < 74; i += 7) { const [x, y, w] = b[i]; elipse(c, x, y, w * .36, w * .36); }
      k(2); elipse(c, 0, -.34, .31, .40); elipse(c, 0, .02, .24, .20); k(9); elipse(c, -.10, -.50, .07, .10); elipse(c, .12, -.42, .05, .07); elipse(c, .02, -.62, .05, .04);
      for (const s of [-1, 1]) { k(8); elipse(c, s * .125, -.12, .085, .075); k(1); elipse(c, s * .125, -.115, .042, .042); }
      const peixe = (x, y, s, v) => { k(5); elipse(c, x, y, .115 * s, .052 * s); poli(c, [[x - v * .09 * s, y], [x - v * .20 * s, y - .065 * s], [x - v * .20 * s, y + .065 * s]]); k(7); elipse(c, x + v * .062 * s, y - .01, .018 * s, .018 * s); }; peixe(-.60, -.60, 1.15, 1); peixe(.62, -.66, .95, -1);
    } },
    romazeira: { cores: ['#231a18', '#b22f2c', '#6b4526', '#f0d9b0', '#2f5f3c', '#5d8a45', '#e0a63a', '#2a5a8c', '#8fae5a'], fn(c, k) {
      k(3); c.beginPath(); c.moveTo(P(-.10), P(.80)); c.quadraticCurveTo(P(-.03), P(.40), P(-.07), P(.05)); c.lineTo(P(.07), P(.05)); c.quadraticCurveTo(P(.04), P(.40), P(.12), P(.80)); c.fill(); traco(c, .05, [[0, .2], [-.2, .02], [-.42, -.1]]); traco(c, .05, [[0, .16], [.22, 0], [.44, -.12]]);
      const cs = [[0, -.52, .33], [-.40, -.34, .29], [.41, -.35, .29], [-.58, -.04, .23], [.59, -.05, .23], [0, -.18, .32], [-.30, -.02, .22], [.31, -.03, .22]]; k(5); for (const [x, y, r] of cs) elipse(c, x, y, r, r); k(6); for (const [x, y, r] of cs) elipse(c, x - r * .10, y - r * .14, r * .74, r * .74); k(5); for (const [x, y, r] of cs) for (let i = 0; i < 5; i++) folha(c, x + Math.cos(i * 1.256 + x * 9) * r * .5, y + Math.sin(i * 1.256 + x * 9) * r * .5, .075, i * 1.256);
      for (const [x, y] of [[-.42, -.40], [.02, -.62], [.40, -.42], [-.12, -.26], [.22, -.16], [-.56, -.02], [.60, -.04], [-.28, .06]]) { k(2); elipse(c, x, y, .072, .072); poli(c, [[x - .036, y - .055], [x - .046, y - .118], [x, y - .085], [x + .046, y - .118], [x + .036, y - .055]]); k(7); elipse(c, x - .018, y - .012, .02, .02); }
      k(9); for (let i = 0; i < 17; i++) folha(c, -.80 + i * .1, .84, .085, -1.57 + (i % 3 - 1) * .4); k(3); 
      for (const s of [-1, 1]) { k(8); elipse(c, s * .47, .56, .155, .092, s * -.25); elipse(c, s * .355, .455, .062, .062); poli(c, [[s * .56, .55], [s * .84, .70], [s * .80, .60]]); k(4); elipse(c, s * .45, .60, .085, .046, s * -.25); k(7); poli(c, [[s * .30, .44], [s * .215, .465], [s * .30, .485]]); k(1); elipse(c, s * .345, .445, .016, .016); traco(c, .018, [[s * .46, .64], [s * .46, .75]]); }
    } },
    leao: { cores: ['#1d1a24', '#8f4419', '#c4702a', '#f0e2c0', '#e2a83c', '#6b3114', '#f0c763', '#a8321e', '#d98b36'], fn(c, k) {
      for (const [r, n, t, q] of [[.70, 20, .25, 2], [.58, 18, .24, 3], [.47, 15, .22, 9]]) for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + r * 7; k(i % 3 ? q : q === 2 ? 6 : 2); folha(c, Math.cos(a) * r, .02 + Math.sin(a) * r, t, a); }
      for (const s of [-1, 1]) { k(9); elipse(c, s * .33, -.38, .135, .135); k(6); elipse(c, s * .335, -.375, .075, .075); }
      k(5); elipse(c, 0, 0, .40, .44); k(7); poli(c, [[-.07, -.40], [.07, -.40], [.095, .06], [-.095, .06]]);
      k(4); for (const s of [-1, 1]) elipse(c, s * .115, .21, .165, .13); elipse(c, 0, .34, .13, .09); k(8); elipse(c, 0, .325, .062, .045);
      k(6); poli(c, [[-.115, .04], [.115, .04], [0, .175]]); k(1); traco(c, .026, [[0, .16], [0, .25]]); for (const s of [-1, 1]) traco(c, .026, [[0, .25], [s * .13, .285]]);
      for (const s of [-1, 1]) { k(4); elipse(c, s * .195, -.10, .095, .062); k(1); elipse(c, s * .185, -.10, .048, .052); k(6); traco(c, .04, [[s * .10, -.19], [s * .30, -.215]]); k(1); for (let i = 0; i < 2; i++) elipse(c, s * (.12 + i * .07), .20 + i * .02, .014, .014); }
    } },
    pavao: { cores: ['#17142a', '#1f4a9a', '#12306e', '#efe2c2', '#1f7a6c', '#3fa389', '#e6b23a', '#c8592e', '#7cc0a0'], fn(c, k) {
      k(5); c.beginPath(); c.moveTo(P(0), P(.40)); c.arc(P(0), P(.10), .88 * C, Math.PI * .93, Math.PI * 2.07); c.closePath(); c.fill();
      for (const [r, n, t] of [[.76, 13, 1], [.56, 11, .86], [.37, 8, .74]]) for (let i = 0; i < n; i++) { const a = Math.PI + (i + .5) / n * Math.PI, x = Math.cos(a) * r, y = .14 + Math.sin(a) * r; k(9); elipse(c, x, y, .098 * t, .108 * t, a + Math.PI / 2); k(7); elipse(c, x, y, .070 * t, .078 * t); k(2); elipse(c, x, y, .045 * t, .050 * t); k(1); elipse(c, x, y, .02 * t, .022 * t); }
      k(6); for (let i = 0; i < 12; i++) { const a = Math.PI + (i + .5) / 12 * Math.PI; traco(c, .018, [[Math.cos(a) * .10, .16 + Math.sin(a) * .10], [Math.cos(a) * .27, .16 + Math.sin(a) * .27]]); }
      k(2); elipse(c, 0, .40, .205, .29); c.beginPath(); c.moveTo(P(-.13), P(.28)); c.quadraticCurveTo(P(-.085), P(-.02), P(-.075), P(-.20)); c.lineTo(P(.075), P(-.20)); c.quadraticCurveTo(P(.085), P(-.02), P(.13), P(.28)); c.fill(); elipse(c, 0, -.235, .098, .092); k(3); for (const s of [-1, 1]) elipse(c, s * .155, .42, .075, .22, s * .12);
      k(7); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * .32; traco(c, .016, [[Math.cos(a) * .09, -.24 + Math.sin(a) * .09], [Math.cos(a) * .20, -.24 + Math.sin(a) * .20]]); elipse(c, Math.cos(a) * .215, -.24 + Math.sin(a) * .215, .026, .026); }
      k(4); for (const s of [-1, 1]) elipse(c, s * .042, -.245, .027, .027); k(1); for (const s of [-1, 1]) elipse(c, s * .042, -.245, .012, .012); k(8); poli(c, [[-.026, -.205], [.026, -.205], [0, -.14]]); for (const s of [-1, 1]) traco(c, .026, [[s * .07, .66], [s * .08, .84], [s * .15, .87]]);
    } },
  };
  const P = v => C + v * C;
  const elipse = (c, x, y, a, b, r = 0) => { c.beginPath(); c.ellipse(P(x), P(y), a * C, b * C, r, 0, 7); c.fill(); }, poli = (c, ps) => { c.beginPath(); for (const [x, y] of ps) c.lineTo(P(x), P(y)); c.fill(); };
  const traco = (c, w, ps) => { c.lineWidth = w * C; c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = c.fillStyle; c.beginPath(); ps.forEach(([x, y], i) => c.lineTo(P(x), P(y))); c.stroke(); };
  const folha = (c, x, y, t, r) => { c.save(); c.translate(P(x), P(y)); c.rotate(r); c.beginPath(); const k = t * C; c.moveTo(-k, 0); c.quadraticCurveTo(0, -k * .75, k, 0); c.quadraticCurveTo(0, k * .75, -k, 0); c.fill(); c.restore(); };
  let semente = 11; const sorte = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
  const saida = {};
  for (const [nome, f] of Object.entries(FIG)) {
    const t = document.createElement('canvas'); t.width = t.height = N; const c = t.getContext('2d', { willReadFrequently: true }); c.fillStyle = '#000'; c.fillRect(0, 0, N, N);
    f.fn(c, i => { c.fillStyle = c.strokeStyle = `rgb(${i * 25},0,0)`; });
    const d = c.getImageData(0, 0, N, N).data, reg = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) reg[i] = Math.min(9, Math.round(d[i * 4] / 25));
    // distância até o contorno mais próximo, e daí a direção das pedras
    const D = new Float32Array(N * N).fill(1e6); for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const i = y * N + x; if (reg[i] !== reg[i + 1] || reg[i] !== reg[i + N]) D[i] = 0; }
    const passa = (i, j, w) => { if (D[j] + w < D[i]) D[i] = D[j] + w; };
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const i = y * N + x; passa(i, i - 1, 1); passa(i, i - N, 1); passa(i, i - N - 1, 1.414); passa(i, i - N + 1, 1.414); }
    for (let y = N - 2; y > 0; y--) for (let x = N - 2; x > 0; x--) { const i = y * N + x; passa(i, i + 1, 1); passa(i, i + N, 1); passa(i, i + N + 1, 1.414); passa(i, i + N - 1, 1.414); }
    const ang = (x, y) => { const X = Math.max(6, Math.min(N - 7, x | 0)), Y = Math.max(6, Math.min(N - 7, y | 0)), i = Y * N + X; if (D[i] > 26) return Math.atan2(y - C, x - C); let gx = 0, gy = 0; for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) { const v = D[i + b * N + a]; gx += a * v; gy += b * v; } return Math.hypot(gx, gy) < 1 ? Math.atan2(y - C, x - C) : Math.atan2(gy, gx); };
    const QT = 1750, ps = []; while (ps.length < QT) { const x = sorte() * N, y = sorte() * N; if (Math.hypot(x - C, y - C) < R) ps.push([x, y, 0]); }
    const G = 16, GN = Math.ceil(N / G);
    for (let it = 0; it < 34; it++) {
      for (const p of ps) p[2] = ang(p[0], p[1]);
      const g = Array.from({ length: GN * GN }, () => []); ps.forEach((p, i) => g[Math.min(GN - 1, p[1] / G | 0) * GN + Math.min(GN - 1, p[0] / G | 0)].push(i));
      const sx = new Float64Array(QT), sy = new Float64Array(QT), sn = new Float64Array(QT);
      for (let y = 0; y < N; y += 1) for (let x = 0; x < N; x += 1) { if ((x - C) ** 2 + (y - C) ** 2 > R * R) continue; let m = 1e9, q = -1; const gx = x / G | 0, gy = y / G | 0; for (let b = Math.max(0, gy - 2); b <= Math.min(GN - 1, gy + 2); b++) for (let a = Math.max(0, gx - 2); a <= Math.min(GN - 1, gx + 2); a++) for (const i of g[b * GN + a]) { const p = ps[i], dx = x - p[0], dy = y - p[1], co = Math.cos(p[2]), se = Math.sin(p[2]), v = Math.max(Math.abs(dx * co + dy * se), Math.abs(-dx * se + dy * co)); if (v < m) { m = v; q = i; } } if (q < 0) continue; const w = D[y * N + x] < 1.6 ? .02 : 1; sx[q] += x * w; sy[q] += y * w; sn[q] += w; }
      ps.forEach((p, i) => { if (sn[i]) { p[0] = sx[i] / sn[i]; p[1] = sy[i] / sn[i]; } });
    }
    const B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', num = v => { const n = Math.max(0, Math.min(4095, Math.round(v / N * 4095))); return B[n >> 6] + B[n & 63]; };
    saida[nome] = { cores: f.cores, pedras: ps.map(p => { const v = {}; for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const r = reg[Math.max(0, Math.min(N - 1, (p[1] | 0) + b)) * N + Math.max(0, Math.min(N - 1, (p[0] | 0) + a))]; v[r] = (v[r] || 0) + 1; } const k = +Object.entries(v).sort((x, y) => y[1] - x[1])[0][0]; const an = ((ang(p[0], p[1]) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2); return num(p[0]) + num(p[1]) + B[Math.min(63, Math.floor(an / (Math.PI / 2) * 64))] + k; }).join('') };
  }
  return saida;
};
(async () => { const b = await chromium.launch(), p = await b.newPage(), r = await p.evaluate(pagina); await b.close();
  const linhas = Object.entries(r).map(([n, f]) => `  ${n}: { cores: ${JSON.stringify(f.cores)}, pedras: '${f.pedras}' },`);
  fs.writeFileSync(path.join(__dirname, '../js/atrio/figuras.js'), `// Feito por ferramentas/mosaicos.cjs. Cada pedra são seis letras: x, y (duas cada), giro e cor.\nexport const FIGURAS = {\n${linhas.join('\n')}\n};\n`); console.log(Object.entries(r).map(([n, f]) => n + ' ' + f.pedras.length / 6).join(', ')); })();
