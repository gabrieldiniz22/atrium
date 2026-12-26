// A luz de cada hora. Uma conta só: a hora entra, saem a direção do sol (ou da lua) e as cores do céu.
const linear = hex => [1, 3, 5].map(i => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });

//        hora  céu alto   horizonte  sol        força ambiente estrelas lamparina
const QUADROS = [
  [0, '#070d22', '#13204a', '#8fb0ff', .42, .15, 1, 1],
  [4.8, '#0b1433', '#2a3566', '#8fb0ff', .3, .18, .9, 1],
  [5.7, '#3a4c86', '#d99a8a', '#ffb48a', 0, .34, .2, .6],
  [6.8, '#5f86c4', '#f7c79a', '#ffb878', 3, .66, 0, .4],
  [9, '#3f7fd0', '#bcdcf4', '#ffe3b4', 4.6, .66, 0, 0],
  [12.5, '#2d72cf', '#b4d9f6', '#fff1d8', 5.2, .74, 0, 0],
  [15.5, '#4684cf', '#d3def0', '#ffd99c', 4.8, .72, 0, .1],
  [17, '#6a78bb', '#f8b77f', '#ff9d52', 3.8, .74, 0, .45],
  [18.1, '#3d3f80', '#e0788a', '#ff8a5a', 0, .46, .25, .9],
  [19.2, '#0f1a42', '#3a3a70', '#8fb0ff', .3, .2, .85, 1],
  [24, '#070d22', '#13204a', '#8fb0ff', .42, .15, 1, 1],
];
const NASCE = 5.7, POE = 18.1;

export function luzDaHora(h) {
  h = ((h % 24) + 24) % 24;
  const i = QUADROS.findIndex(q => q[0] > h), a = QUADROS[i - 1], b = QUADROS[i], k = (h - a[0]) / (b[0] - a[0]);
  const cor = n => { const x = linear(a[n]), y = linear(b[n]); return x.map((v, j) => v + (y[j] - v) * k); }, num = n => a[n] + (b[n] - a[n]) * k;
  const dia = h > NASCE && h < POE;
  // de dia o sol vai da direita para a esquerda por trás de quem olha; de noite a lua faz o caminho contrário
  const f = dia ? (h - NASCE) / (POE - NASCE) : (((h + 24 - POE) % 24) / (24 - POE + NASCE));
  const el = (dia ? 10 + 56 * Math.sin(Math.PI * f) : 34 + 22 * Math.sin(Math.PI * f)) * Math.PI / 180, az = Math.PI * (dia ? .06 + f * .88 : .85 - f * .7);
  return {
    hora: h, dia, sol: [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)],
    ceuAlto: cor(1), ceuBaixo: cor(2), corSol: cor(3), forca: num(4), ambiente: num(5), estrelas: num(6), lamparina: num(7),
  };
}
/** Em que parte do dia se está, para as cores da interface. */
export const parteDoDia = h => (h < 5.2 || h >= 18.7 ? 'noite' : h < 7.5 ? 'aurora' : h < 16.2 ? 'dia' : 'tarde');
export const horaAgora = (d = new Date()) => d.getHours() + d.getMinutes() / 60;
