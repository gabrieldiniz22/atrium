// A encadernação: capa, lombada e guarda de cada livro, desenhadas a partir do que o livro é.
// Tudo em centímetros: `ctx` chega com a escala pronta, e o mesmo desenho serve para a miniatura e para o livro na mão.
import { ajustar, claridade } from '../cor.js';
import { medidasDe } from '../modelo.js';
import { emblemaDe, estampar, pintarEmblema } from './emblemas.js';
import { LETRA } from './letras.js';
import { sorteio } from './sorteio.js';

export const OURO = '#d9ac4e';
const OSSO = '#f3ead6', TINTA = '#16203a';
export const corDoLivro = l => l.cor || ['#24407a', '#8d2f26', '#2f5d4e', '#6c5a2e', '#4a3560', '#2d6470'][Math.floor(sorteio(l.id || l.titulo || 'x')() * 6)];
const tituloDe = l => l.titulo || (l.isbn ? 'ISBN ' + l.isbn : 'Livro sem título');

const fonte = (corpo, peso = 400) => `${peso} ${corpo}px ${LETRA}`;

/** Quebra um texto em linhas que cabem em `largura`, no maior corpo possível até `teto`. */
function encaixar(ctx, texto, largura, altura, { teto, piso, entre = 1.1, peso = 400, maxLinhas = 7 }) {
  const palavras = texto.split(/\s+/);
  for (let corpo = teto; ; corpo *= .92) {
    ctx.font = fonte(corpo, peso);
    const linhas = [''];
    let larga = 0;
    for (const p of palavras) {
      const com = linhas.at(-1) ? linhas.at(-1) + ' ' + p : p;
      if (ctx.measureText(com).width <= largura || !linhas.at(-1)) linhas[linhas.length - 1] = com; else linhas.push(p);
      larga = Math.max(larga, ctx.measureText(linhas.at(-1)).width);
    }
    if ((larga <= largura && linhas.length * corpo * entre <= altura && linhas.length <= maxLinhas) || corpo <= piso) {
      const cabem = Math.max(1, Math.min(maxLinhas, Math.floor(altura / (corpo * entre))));
      if (linhas.length > cabem) { linhas.length = cabem; linhas[cabem - 1] += '…'; }
      return { corpo, peso, linhas, alto: linhas.length * corpo * entre, entre };
    }
  }
}
function escrever(ctx, t, x, y, alinhado = 'center') {
  ctx.font = fonte(t.corpo, t.peso); ctx.textAlign = alinhado; ctx.textBaseline = 'alphabetic';
  t.linhas.forEach((l, i) => ctx.fillText(l, x, y + t.corpo * (.78 + i * t.entre)));
}

/** Pinta também na máscara de ouro, para o dourado brilhar quando o livro gira. */
const comOuro = (ctx, ouro, fn) => { ctx.fillStyle = ctx.strokeStyle = OURO; fn(ctx); if (ouro) { ouro.fillStyle = ouro.strokeStyle = '#fff'; fn(ouro); } };

function tecido(ctx, l, a, r) {
  ctx.save(); ctx.globalAlpha = .05;
  ctx.fillStyle = '#000'; for (let y = 0; y < a; y += .12) ctx.fillRect(0, y, l, .05);
  ctx.fillStyle = '#fff'; for (let x = 0; x < l; x += .12) ctx.fillRect(x, 0, .05, a);
  ctx.restore();
}

/** Que tipo de encadernação cabe a este livro. A mesma para a capa e para a lombada. */
export const ESTILOS = ['estampa', 'medalha', 'tipografia', 'gravura', 'couro'];
export function estiloDe(livro) { return ESTILOS[Math.floor(sorteio('capa ' + (livro.id || livro.titulo))() * ESTILOS.length)]; }
/** Em pano claro o ouro não se lê: a gravação é em tinta escura. */
const gravar = (ctx, ouro, cor, fn) => { if (claridade(cor) > .58) { ctx.fillStyle = ctx.strokeStyle = ajustar(cor, { fixo: .22, vivo: .9 }); fn(ctx); } else comOuro(ctx, ouro, fn); };
/** Couro da lombada e dos cantos: a cor do livro, bem mais funda. */
const couroDe = cor => ajustar(cor, { fixo: claridade(cor) > .3 ? .20 : .40, vivo: .85 });
function rotulo(ctx, titulo, autor, x, y, w, alturaMax) {
  const t = encaixar(ctx, titulo, w - 1.1, alturaMax, { teto: 1.6, piso: .5, peso: 600 }), alto = t.alto + (autor ? 1.95 : 1.2);
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x + .06, y + .1, w, alto); ctx.fillStyle = OSSO; ctx.fillRect(x, y, w, alto);
  ctx.strokeStyle = TINTA; ctx.lineWidth = .06; ctx.strokeRect(x + .22, y + .22, w - .44, alto - .44);
  ctx.fillStyle = TINTA; escrever(ctx, t, x + w / 2, y + .55);
  if (autor) { const n = encaixar(ctx, autor, w - 1.1, .8, { teto: .68, piso: .36, maxLinhas: 1 }); ctx.fillStyle = '#9c2f1c'; escrever(ctx, n, x + w / 2, y + alto - 1.15); }
  return alto;
}

/** A capa da frente. `l` e `a` em cm; `ouro` é outra tela, do mesmo tamanho, que recebe em branco o que é dourado. */
export function desenharCapa(ctx, livro, l, a, { ouro = null, imagem = null } = {}) {
  if (imagem) { ctx.drawImage(imagem, 0, 0, l, a); return; }
  const cor = corDoLivro(livro), claro = claridade(cor) > .58, titulo = tituloDe(livro), autor = (livro.autores || [])[0] || '', figura = emblemaDe(livro), estilo = estiloDe(livro);
  const tinta = claro ? ajustar(cor, { fixo: .22, vivo: .8 }) : OSSO;
  ctx.fillStyle = cor; ctx.fillRect(0, 0, l, a); tecido(ctx, l, a);
  if (estilo === 'estampa') {
    // o pano inteiro estampado com a figura, e o título em uma janela
    const w = l * .74, x = (l - w) / 2, t = encaixar(ctx, titulo, w - 1.2, a * .26, { teto: 1.7, piso: .5, peso: 600 }), alto = t.alto + (autor ? 2.1 : 1.3), y = a * .16;
    gravar(ctx, ouro, cor, c => estampar(c, figura, l, a, l * .25));
    ctx.fillStyle = cor; ctx.fillRect(x, y, w, alto); if (ouro) { ouro.fillStyle = '#000'; ouro.fillRect(x, y, w, alto); }
    gravar(ctx, ouro, cor, c => { c.lineWidth = .08; c.strokeRect(x, y, w, alto); c.lineWidth = .03; c.strokeRect(x + .18, y + .18, w - .36, alto - .36); escrever(c, t, l / 2, y + .55); if (autor) escrever(c, encaixar(c, autor, w - 1.2, .8, { teto: .74, piso: .38, maxLinhas: 1 }), l / 2, y + alto - 1.35); });
  } else if (estilo === 'medalha') {
    // a figura grande, sozinha, em uma moldura de dois filetes
    const m = l * .075, t = encaixar(ctx, titulo, l - 4 * m, a * .24, { teto: 1.6, piso: .5, peso: 600 }), topo = m + a * .05 + t.alto, livre = a - topo - m - (autor ? 2.2 : 1), lado = Math.min(l * .56, livre * .86);
    gravar(ctx, ouro, cor, c => {
      c.lineWidth = .1; c.strokeRect(m, m, l - 2 * m, a - 2 * m); c.lineWidth = .03; c.strokeRect(m + .22, m + .22, l - 2 * m - .44, a - 2 * m - .44);
      escrever(c, t, l / 2, m + a * .05); pintarEmblema(c, figura, l / 2 - lado / 2, topo + (livre - lado) / 2, lado);
      if (autor) escrever(c, encaixar(c, autor, l - 4 * m, .9, { teto: .85, piso: .4, maxLinhas: 1 }), l / 2, a - m - 1.75);
    });
  } else if (estilo === 'tipografia') {
    // o título é a capa, e a figura assina embaixo
    const m = l * .08, lado = l * .42, t = encaixar(ctx, titulo, l - 2 * m, a * .54, { teto: l * .26, piso: .6, entre: 1, peso: 700 });
    ctx.fillStyle = tinta; escrever(ctx, t, m, m * .9, 'left'); gravar(ctx, ouro, cor, c => pintarEmblema(c, figura, l - m - lado, a - m - lado, lado));
    if (autor) { ctx.fillStyle = tinta; escrever(ctx, encaixar(ctx, autor, l - 2 * m, 1.8, { teto: .9, piso: .42, maxLinhas: 3 }), m, m * .9 + t.alto + .4, 'left'); }
  } else if (estilo === 'gravura') {
    // a figura enorme, no mesmo pano em outro tom, com o título por cima do claro
    const lado = l * .98, chao = ajustar(cor, { claro: claro ? -.12 : .11, vivo: 1.05 });
    ctx.fillStyle = chao; pintarEmblema(ctx, figura, l * .5 - lado / 2, a - lado - l * .06, lado);
    const t = encaixar(ctx, titulo, l * .84, a * .28, { teto: 1.9, piso: .5, peso: 600 }); ctx.fillStyle = tinta; escrever(ctx, t, l * .08, a * .05, 'left');
    if (autor) escrever(ctx, encaixar(ctx, autor, l * .84, .9, { teto: .9, piso: .42, maxLinhas: 1 }), l * .08, a * .05 + t.alto + .3, 'left');
  } else {
    // meia encadernação: lombo e cantos de couro, pano estampado no mesmo tom e rótulo de papel
    const lombo = l * .19, couro = couroDe(cor), canto = l * .22, w = l * .6;
    ctx.save(); ctx.beginPath(); ctx.rect(lombo, 0, l - lombo, a); ctx.clip(); ctx.fillStyle = ajustar(cor, { claro: claro ? -.10 : .09 }); estampar(ctx, figura, l - lombo, a, l * .2, { x0: lombo }); ctx.restore();
    ctx.fillStyle = couro; ctx.fillRect(0, 0, lombo, a); for (const y of [0, a]) { const s = y ? -1 : 1; ctx.beginPath(); ctx.moveTo(l, y); ctx.lineTo(l - canto, y); ctx.lineTo(l, y + s * canto); ctx.fill(); }
    comOuro(ctx, ouro, c => { c.lineWidth = .07; c.beginPath(); c.moveTo(lombo, 0); c.lineTo(lombo, a); for (const y of [0, a]) { const s = y ? -1 : 1; c.moveTo(l - canto, y); c.lineTo(l, y + s * canto); } c.stroke(); });
    rotulo(ctx, titulo, autor, lombo + (l - lombo - w) / 2, a * .2, w, a * .24);
  }
  // o vinco onde a capa dobra
  const v = ctx.createLinearGradient(0, 0, l * .07, 0); v.addColorStop(0, 'rgba(0,0,0,.18)'); v.addColorStop(.55, 'rgba(0,0,0,.02)'); v.addColorStop(.75, 'rgba(0,0,0,.2)'); v.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, l * .07, a);
}
/** A guarda, por dentro da capa: a figura do livro estampada no papel, em dois tons da mesma cor. */
export function desenharGuarda(ctx, livro, l, a) {
  const cor = corDoLivro(livro), fundo = ajustar(cor, { fixo: .34, vivo: .8 }); ctx.fillStyle = fundo; ctx.fillRect(0, 0, l, a);
  ctx.fillStyle = ajustar(cor, { fixo: .52, vivo: .8 }); estampar(ctx, emblemaDe(livro), l, a, l * .17);
}

const SUFIXO = /^(filho|junior|júnior|jr\.?|neto|sobrinho)$/i;
export function sobrenome(nome) {
  if (!nome || nome.includes(',')) return (nome || '').split(',')[0];
  const p = nome.split(/\s+/);
  if (/^(são|santo|santa|papa|sto\.?)$/i.test(p[0]) || (p.length === 3 && p[1] === 'de')) return nome;
  return p.slice(SUFIXO.test(p.at(-1)) && p.length > 2 ? -2 : -1).join(' ');
}

/** A lombada, com o título lido de baixo para cima, como na maioria dos livros brasileiros. `e` é a espessura em cm. */
export function desenharLombada(ctx, livro, e, a, { ouro = null } = {}) {
  const cor = corDoLivro(livro), estilo = estiloDe(livro), claro = claridade(cor) > .58 && estilo !== 'couro';
  ctx.fillStyle = cor; ctx.fillRect(0, 0, e, a);
  tecido(ctx, e, a);
  const doura = claridade(cor) <= .58 && estilo !== 'tipografia' && estilo !== 'gravura', couro = estilo === 'couro', tinta = claro ? ajustar(cor, { fixo: .22, vivo: .8 }) : OSSO;
  if (couro) { ctx.fillStyle = couroDe(cor); ctx.fillRect(0, 0, e, a); tecido(ctx, e, a); }
  const m = a * .045, grava = fn => (couro ? comOuro(ctx, ouro, fn) : gravar(ctx, ouro, cor, fn));
  let topo = m, pe = a - m;
  if (e >= .7) {
    if (estilo !== 'tipografia' && estilo !== 'gravura') { grava(c => { for (const y of estilo === 'medalha' ? [m, m + .16, a - m, a - m - .16] : [m, a - m]) c.fillRect(0, y, e, .06); }); topo += .35; pe -= .25; }
    // a figura do livro no pé da lombada
    const lado = Math.min(e * .74, 1.7); if (e >= 1) { grava(c => pintarEmblema(c, emblemaDe(livro), e / 2 - lado / 2, pe - lado - .1, lado)); pe -= lado + .35; }
    if (couro && e > 1.5) { ctx.fillStyle = 'rgba(0,0,0,.28)'; for (const y of [topo + .1, pe]) ctx.fillRect(0, y + .1, e, .12); comOuro(ctx, ouro, c => { for (const y of [topo + .1, pe]) c.fillRect(0, y - .02, e, .08); }); topo += .4; pe -= .15; }
  }
  if (e >= .62) {
    ctx.save(); if (ouro) ouro.save();
    const compr = pe - topo - .5, autor = sobrenome((livro.autores || [])[0] || ''), titulo = tituloDe(livro);
    const pinta = c => {
      c.save(); c.translate(e / 2, pe - .25); c.rotate(-Math.PI / 2); c.textBaseline = 'middle';
      const teto = Math.min(1.5, e * .62);
      let corpoAutor = Math.min(.62, teto * .62), larguraAutor = 0;
      if (autor) { c.font = fonte(corpoAutor); larguraAutor = c.measureText(autor).width + .6; if (larguraAutor > compr * .40) larguraAutor = 0; }
      const livre = compr - larguraAutor, mede = (t, k) => { c.font = fonte(k, 600); return c.measureText(t).width; };
      // o título encolhe para caber e, se ficar miúdo em um livro grosso, quebra em duas linhas
      let linhas = [titulo], corpo = Math.min(teto, teto * livre / mede(titulo, teto));
      if (corpo < teto * .66 && e > 1.5 && titulo.includes(' ')) {
        const ps = titulo.split(' '); let melhor = 1e9, corte = 1;
        for (let i = 1; i < ps.length; i++) { const w = Math.max(mede(ps.slice(0, i).join(' '), 1), mede(ps.slice(i).join(' '), 1)); if (w < melhor) { melhor = w; corte = i; } }
        const k = Math.min(e * .37, livre / melhor); if (k > corpo) { corpo = k; linhas = [ps.slice(0, corte).join(' '), ps.slice(corte).join(' ')]; }
      }
      c.font = fonte(corpo, 600); c.textAlign = 'left';
      linhas.forEach((t, i) => c.fillText(t, 0, (i - (linhas.length - 1) / 2) * corpo * 1.06 + corpo * .04));
      if (larguraAutor) { c.font = fonte(corpoAutor); c.textAlign = 'right'; c.fillText(autor, compr, corpoAutor * .04); }
      c.restore();
    };
    if (doura || couro) comOuro(ctx, ouro, pinta); else { ctx.fillStyle = tinta; pinta(ctx); }
    ctx.restore(); ouro?.restore();
  }
}

const A13 = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'], PAR = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
/** As barras de um ISBN-13: 95 módulos em zeros e uns. É código de verdade, a câmera lê. */
export function barras(isbn) {
  const d = [...isbn].map(Number), inv = s => [...s].map(c => 1 - c).join(''), vira = s => [...s].reverse().join('');
  return '101' + d.slice(1, 7).map((n, i) => (PAR[d[0]][i] === 'L' ? A13[n] : vira(inv(A13[n])))).join('') + '01010' + d.slice(7).map(n => inv(A13[n])).join('') + '101';
}
/** A quarta capa: o tecido, um filete e o código de barras do próprio livro. */
export function desenharContracapa(ctx, livro, l, a, { ouro = null } = {}) {
  const cor = corDoLivro(livro), estilo = estiloDe(livro);
  ctx.fillStyle = cor; ctx.fillRect(0, 0, l, a); tecido(ctx, l, a);
  if (estilo === 'estampa') gravar(ctx, ouro, cor, c => estampar(c, emblemaDe(livro), l, a, l * .25));
  else if (estilo === 'couro') { ctx.fillStyle = ajustar(cor, { claro: claridade(cor) > .58 ? -.10 : .09 }); estampar(ctx, emblemaDe(livro), l * .81, a, l * .2); ctx.fillStyle = couroDe(cor); ctx.fillRect(l * .81, 0, l * .19, a); comOuro(ctx, ouro, c => c.fillRect(l * .81, 0, .07, a)); }
  else if (estilo === 'medalha') gravar(ctx, ouro, cor, c => { const m = l * .075; c.lineWidth = .1; c.strokeRect(m, m, l - 2 * m, a - 2 * m); });
  if (!/^97[89]\d{10}$/.test(livro.isbn || '')) return;
  const w = Math.min(4.6, l * .4), h = w * .62, x = l * .1, y = a - h - l * .1, b = barras(livro.isbn), u = (w - .7) / 95;
  ctx.fillStyle = '#fff'; ctx.fillRect(x, y, w, h); ctx.fillStyle = '#111';
  [...b].forEach((c, i) => { if (c === '1') ctx.fillRect(x + .35 + i * u, y + .22, u * 1.03, h - .78); });
  ctx.font = fonte(.46); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(livro.isbn.replace(/(\d)(\d{6})(\d{6})/, '$1 $2 $3'), x + w / 2, y + h - .14);
}

/** Tela com a escala pronta: `px` pontos por centímetro. */
export function tela(l, a, px) {
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(l * px)); c.height = Math.max(1, Math.round(a * px));
  const ctx = c.getContext('2d'); ctx.scale(c.width / l, c.height / a);
  return ctx;
}

/** A capa pronta em um elemento, para as telas que não têm a sala. */
export function capa(livro, px = 8, imagem = null) {
  const m = medidasDe(livro), ctx = tela(m.largura, m.altura, px * Math.min(2, globalThis.devicePixelRatio || 1));
  desenharCapa(ctx, livro, m.largura, m.altura, { imagem });
  ctx.canvas.style.cssText = `width:${m.largura * px}px;height:${m.altura * px}px`;
  return ctx.canvas;
}
