// QR code (ISO/IEC 18004), modo de bytes, correção M, versões 1 a 40. Função pura: texto entra, matriz sai.
// Feito aqui para o link de conexão, que leva a chave, nunca passar por um serviço de fora.

// por versão, a partir da 1: quantos bytes de correção tem cada bloco, e quantos blocos
const CORRECAO = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28];
const BLOCOS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49];

const alinhamentos = v => {
  if (v === 1) return [];
  const n = Math.floor(v / 7) + 2, fim = v * 4 + 10;
  const passo = Math.floor((v * 8 + n * 3 + 5) / (n * 4 - 4)) * 2;
  return [6, ...Array.from({ length: n - 1 }, (_, i) => fim - passo * (n - 2 - i))];
};

/** Quantos bytes cabem na versão, somando dados e correção. */
const bytesTotais = v => {
  let bits = (16 * v + 128) * v + 64;
  if (v >= 2) { const n = Math.floor(v / 7) + 2; bits -= (25 * n - 10) * n - 55; if (v >= 7) bits -= 36; }
  return bits >> 3;
};
const bytesDeDados = v => bytesTotais(v) - CORRECAO[v - 1] * BLOCOS[v - 1];

/* ---------- Reed-Solomon sobre GF(256), polinômio 0x11d ---------- */

const vezes = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z; };
function divisor(grau) {
  const r = Array(grau).fill(0); r[grau - 1] = 1;
  let raiz = 1;
  for (let i = 0; i < grau; i++) {
    for (let j = 0; j < grau; j++) { r[j] = vezes(r[j], raiz); if (j + 1 < grau) r[j] ^= r[j + 1]; }
    raiz = vezes(raiz, 2);
  }
  return r;
}
function resto(dados, div) {
  const r = div.map(() => 0);
  for (const b of dados) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= vezes(c, f); }); }
  return r;
}

/* ---------- montagem ---------- */

function codificar(bytes, v) {
  const bits = [], por = (valor, n) => { for (let i = n - 1; i >= 0; i--) bits.push((valor >>> i) & 1); };
  const cabe = bytesDeDados(v) * 8;
  por(4, 4); por(bytes.length, v < 10 ? 8 : 16);
  for (const b of bytes) por(b, 8);
  por(0, Math.min(4, cabe - bits.length));
  por(0, (8 - (bits.length % 8)) % 8);
  for (let x = 0xec; bits.length < cabe; x ^= 0xec ^ 0x11) por(x, 8);
  const dados = [];
  for (let i = 0; i < bits.length; i += 8) dados.push(bits.slice(i, i + 8).reduce((t, b) => (t << 1) | b, 0));

  // divide em blocos (os primeiros podem ter um byte a menos) e intercala
  const nb = BLOCOS[v - 1], nc = CORRECAO[v - 1], total = bytesTotais(v), curtos = nb - (total % nb), menor = Math.floor(total / nb) - nc;
  const div = divisor(nc), blocos = [];
  for (let i = 0, k = 0; i < nb; i++) { const d = dados.slice(k, k += menor + (i < curtos ? 0 : 1)); blocos.push({ d, c: resto(d, div) }); }
  const saida = [];
  for (let i = 0; i <= menor; i++) for (const b of blocos) if (i < b.d.length) saida.push(b.d[i]);
  for (let i = 0; i < nc; i++) for (const b of blocos) saida.push(b.c[i]);
  return saida;
}

const MASCARAS = [
  (x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
  (x, y) => ((x * y) % 2) + ((x * y) % 3), (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2,
];

function desenhar(v, bytes, mascara) {
  const n = v * 4 + 17;
  const m = Array.from({ length: n }, () => Array(n).fill(false)), fixo = Array.from({ length: n }, () => Array(n).fill(false));
  const por = (x, y, preto) => { if (x < 0 || y < 0 || x >= n || y >= n) return; m[y][x] = !!preto; fixo[y][x] = true; };
  for (let i = 0; i < n; i++) { por(6, i, i % 2 === 0); por(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)); por(cx + dx, cy + dy, d !== 2 && d !== 4); }
  const al = alinhamentos(v), u = al.length - 1;
  al.forEach((cy, i) => al.forEach((cx, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === u) || (i === u && j === 0)) return;     // ali ficam os três cantos
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) por(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));

  // formato: correção M é 00, então os dados são só o número da máscara
  let r = mascara; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
  const f = ((mascara << 10) | r) ^ 0x5412, bit = (x, i) => (x >>> i) & 1;
  for (let i = 0; i <= 5; i++) por(8, i, bit(f, i));
  por(8, 7, bit(f, 6)); por(8, 8, bit(f, 7)); por(7, 8, bit(f, 8));
  for (let i = 9; i < 15; i++) por(14 - i, 8, bit(f, i));
  for (let i = 0; i < 8; i++) por(n - 1 - i, 8, bit(f, i));
  for (let i = 8; i < 15; i++) por(8, n - 15 + i, bit(f, i));
  por(8, n - 8, true);
  if (v >= 7) {
    let q = v; for (let i = 0; i < 12; i++) q = (q << 1) ^ ((q >>> 11) * 0x1f25);
    const inf = (v << 12) | q;
    for (let i = 0; i < 18; i++) { const a = n - 11 + (i % 3), b = Math.floor(i / 3); por(a, b, bit(inf, i)); por(b, a, bit(inf, i)); }
  }

  // dados em ziguezague, de baixo para cima, duas colunas por vez, pulando a coluna 6
  let i = 0;
  for (let dir = n - 1; dir >= 1; dir -= 2) {
    if (dir === 6) dir = 5;
    for (let k = 0; k < n; k++) for (let j = 0; j < 2; j++) {
      const x = dir - j, y = (dir + 1) & 2 ? k : n - 1 - k;
      if (fixo[y][x]) continue;
      const preto = i < bytes.length * 8 && bit(bytes[i >>> 3], 7 - (i & 7));
      i++;
      m[y][x] = !!preto !== (MASCARAS[mascara](x, y) === 0);
    }
  }
  return m;
}

/** Quanto a matriz atrapalha a leitura: manchas, sequências longas e trechos parecidos com os cantos. */
function castigo(m) {
  const n = m.length; let p = 0, pretos = 0;
  const PADROES = ['10111010000', '00001011101'];
  for (const ler of [(a, b) => m[a][b], (a, b) => m[b][a]]) for (let a = 0; a < n; a++) {
    let linha = '', corrida = 0;
    for (let b = 0; b < n; b++) {
      linha += ler(a, b) ? '1' : '0';
      corrida = b && ler(a, b) === ler(a, b - 1) ? corrida + 1 : 1;
      if (corrida === 5) p += 3; else if (corrida > 5) p++;
    }
    for (let b = 0; b + 11 <= n; b++) if (PADROES.includes(linha.slice(b, b + 11))) p += 40;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (m[y][x]) pretos++;
    if (x && y && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) p += 3;
  }
  return p + Math.floor(Math.abs(pretos * 20 - n * n * 10) / (n * n)) * 10;
}

/** Matriz de verdadeiro (preto) e falso, sem a margem branca. `mascara` só é usada nos testes. */
export function matrizQR(texto, mascara = null) {
  const bytes = [...new TextEncoder().encode(texto)];
  let v = 1;
  while (v <= 40 && 4 + (v < 10 ? 8 : 16) + bytes.length * 8 > bytesDeDados(v) * 8) v++;
  if (v > 40) throw new Error('Texto longo demais para um QR code.');
  const codigo = codificar(bytes, v);
  const opcoes = (mascara == null ? [0, 1, 2, 3, 4, 5, 6, 7] : [mascara]).map(k => desenhar(v, codigo, k));
  return opcoes.map(m => ({ m, p: castigo(m) })).reduce((a, b) => (b.p < a.p ? b : a)).m;
}
