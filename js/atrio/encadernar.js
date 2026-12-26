// A encadernação: capa, lombada e guarda de cada livro, desenhadas a partir do que o livro é.
// Tudo em centímetros: `ctx` chega com a escala pronta, e o mesmo desenho serve para a miniatura e para o livro na mão.
import { ajustar, claridade } from '../cor.js';
import { medidasDe } from '../modelo.js';
import { papel, paletaDe, sorteio } from './marmore.js';

export const OURO = '#d9ac4e';
const LETRA = 'Junicode, Georgia, serif', OSSO = '#f3ead6', TINTA = '#16203a';
export const corDoLivro = l => l.cor || ['#24407a', '#8d2f26', '#2f5d4e', '#6c5a2e', '#4a3560', '#2d6470'][Math.floor(sorteio(l.id || l.titulo || 'x')() * 6)];
const tituloDe = l => l.titulo || (l.isbn ? 'ISBN ' + l.isbn : 'Livro sem título');
export const guardaDe = l => l.tema || 'sem tema';

const fonte = (corpo, peso = 400, largura = 100) => `${peso} ${largura === 100 ? '' : largura < 85 ? 'condensed ' : largura < 95 ? 'semi-condensed ' : 'expanded '}${corpo}px ${LETRA}`;

/** Quebra um texto em linhas que cabem em `largura`, no maior corpo possível até `teto`. */
function encaixar(ctx, texto, largura, altura, { teto, piso, entre = 1.02, peso = 400, estreito = 100, maxLinhas = 7 }) {
  const palavras = texto.split(/\s+/);
  for (let corpo = teto; ; corpo *= .92) {
    ctx.font = fonte(corpo, peso, estreito);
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
      return { corpo, linhas, alto: linhas.length * corpo * entre, entre };
    }
  }
}
function escrever(ctx, t, x, y, alinhado = 'center') {
  ctx.textAlign = alinhado; ctx.textBaseline = 'alphabetic';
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
export function estiloDe(livro) {
  const r = sorteio('capa ' + (livro.id || livro.titulo))();
  return ['rotulo', 'medalhao', 'tipografia', 'arcos', 'horizonte'][Math.floor(r * 5)];
}

/** A capa da frente. `l` e `a` em cm; `ouro` é outra tela, do mesmo tamanho, que recebe em branco o que é dourado. */
export function desenharCapa(ctx, livro, l, a, { ouro = null, imagem = null } = {}) {
  const cor = corDoLivro(livro), r = sorteio('traço ' + (livro.id || livro.titulo)), claro = claridade(cor) > .66;
  const titulo = tituloDe(livro), autor = (livro.autores || [])[0] || '';
  if (imagem) { ctx.drawImage(imagem, 0, 0, l, a); return; }
  const tinta = claro ? ajustar(cor, { fixo: .24, vivo: .8 }) : OSSO, estilo = estiloDe(livro);
  ctx.fillStyle = cor; ctx.fillRect(0, 0, l, a);
  if (estilo === 'rotulo') {
    // meia encadernação: lombo de tecido, papel marmorizado e rótulo colado
    const lombo = l * .2, tintas = [cor, ajustar(cor, { claro: .2, vivo: .9 }), OSSO, ajustar(cor, { claro: -.18 }), paletaDe(guardaDe(livro))[1]];
    ctx.drawImage(papel(guardaDe(livro) + estilo, 160, 240, tintas), lombo, 0, l - lombo, a);
    tecido(ctx, lombo, a);
    comOuro(ctx, ouro, c => c.fillRect(lombo - .06, 0, .06, a));
    const lw = l * .62, x = lombo + (l - lombo - lw) / 2, t = encaixar(ctx, titulo, lw - 1.1, a * .24, { teto: 1.7, piso: .55 }), alto = t.alto + (autor ? 1.9 : 1.2), y = a * .2;
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x + .06, y + .1, lw, alto);
    ctx.fillStyle = OSSO; ctx.fillRect(x, y, lw, alto);
    ctx.strokeStyle = TINTA; ctx.lineWidth = .07; ctx.strokeRect(x + .22, y + .22, lw - .44, alto - .44);
    ctx.lineWidth = .025; ctx.strokeRect(x + .34, y + .34, lw - .68, alto - .68);
    ctx.fillStyle = TINTA; escrever(ctx, t, x + lw / 2, y + .55);
    if (autor) { const n = encaixar(ctx, autor, lw - 1.1, .8, { teto: .62, piso: .4, maxLinhas: 1 }); ctx.fillStyle = '#a8321e'; escrever(ctx, n, x + lw / 2, y + alto - 1.15); }
    return;
  }
  tecido(ctx, l, a);
  if (estilo === 'medalhao') {
    const m = l * .085, raio = l * .27, cx = l / 2, cy = a * .6, petalas = 6 + Math.floor(r() * 5) * 2, forma = r();
    comOuro(ctx, ouro, c => {
      c.lineWidth = .09; c.strokeRect(m, m, l - 2 * m, a - 2 * m); c.lineWidth = .03; c.strokeRect(m + .22, m + .22, l - 2 * m - .44, a - 2 * m - .44);
      for (const [x, y] of [[m, m], [l - m, m], [m, a - m], [l - m, a - m]]) { c.beginPath(); c.arc(x, y, .24, 0, 7); c.fill(); }
      c.save(); c.translate(cx, cy); c.lineWidth = .055;
      for (const k of [1, .92, .36]) { c.beginPath(); c.arc(0, 0, raio * k, 0, 7); c.stroke(); }
      for (let i = 0; i < petalas; i++) {
        c.save(); c.rotate(i / petalas * Math.PI * 2);
        c.beginPath(); c.moveTo(0, raio * .36); c.quadraticCurveTo(raio * (.12 + forma * .2), raio * .62, 0, raio * .9); c.quadraticCurveTo(-raio * (.12 + forma * .2), raio * .62, 0, raio * .36);
        i % 2 ? c.fill() : c.stroke(); c.restore();
      }
      c.beginPath(); c.arc(0, 0, raio * .16, 0, 7); c.fill(); c.restore();
      const t = encaixar(c, titulo, l - 4 * m, a * .24, { teto: 1.6, piso: .5 }); escrever(c, t, l / 2, m + a * .055);
      if (autor) { const n = encaixar(c, autor, l - 4 * m, .9, { teto: .72, piso: .4, maxLinhas: 1 }); escrever(c, n, l / 2, a - m - 1.7); }
    });
  } else if (estilo === 'tipografia') {
    // o título é a capa
    const m = l * .08, t = encaixar(ctx, titulo, l - 2 * m, a * .7, { teto: l * .34, piso: .7, entre: .9, peso: 500, estreito: 75 });
    ctx.fillStyle = tinta; escrever(ctx, t, m, m * .7, 'left');
    ctx.fillStyle = claro ? '#a8321e' : ajustar(cor, { fixo: .82, vivo: .8, gira: 40 }); ctx.fillRect(m, a - m - 1.25, l * .16, .1);
    if (autor) { const n = encaixar(ctx, autor, l - 2 * m, .9, { teto: .78, piso: .45, maxLinhas: 1 }); escrever(ctx, n, m, a - m - .95, 'left'); }
  } else if (estilo === 'arcos') {
    const n = 4 + Math.floor(r() * 3), cx = l / 2, base = a, passo = 24 + r() * 50, sentido = r() < .5 ? -1 : 1;
    for (let i = 0; i < n; i++) {
      const w = l * (.92 - i * .8 / n), top = a * (.36 + i * .56 / n);
      ctx.fillStyle = ajustar(cor, { claro: (claro ? -.1 : .09) * (i + 1) * (i % 2 ? .4 : 1), gira: sentido * passo * i / n, vivo: 1.05 });
      ctx.beginPath(); ctx.moveTo(cx - w / 2, base); ctx.lineTo(cx - w / 2, top + w / 2); ctx.arc(cx, top + w / 2, w / 2, Math.PI, 0); ctx.lineTo(cx + w / 2, base); ctx.fill();
    }
    comOuro(ctx, ouro, c => { c.beginPath(); c.arc(cx, a * .9, l * .035, 0, 7); c.fill(); });
    ctx.fillStyle = tinta; const t = encaixar(ctx, titulo, l * .84, a * .23, { teto: 1.7, piso: .5, peso: 500 }); escrever(ctx, t, cx, a * .055);
    if (autor) { const k = encaixar(ctx, autor, l * .84, .9, { teto: .68, piso: .42, maxLinhas: 1 }); escrever(ctx, k, cx, a * .055 + t.alto + .35); }
  } else {
    // horizonte: serras em planos e o sol
    const planos = 4, gira = 30 + r() * 60, sol = .3 + r() * .4, alt = a * (.34 + r() * .1);
    const g = ctx.createLinearGradient(0, 0, 0, a); g.addColorStop(0, ajustar(cor, { claro: claro ? .06 : .1 })); g.addColorStop(.62, ajustar(cor, { claro: .24, gira, vivo: 1.1 })); ctx.fillStyle = g; ctx.fillRect(0, 0, l, a);
    comOuro(ctx, ouro, c => { c.beginPath(); c.arc(l * sol, alt + a * .1, l * .13, 0, 7); c.fill(); });
    for (let i = 0; i < planos; i++) {
      const y0 = a * (.56 + i * .105), f1 = r() * 7, f2 = r() * 7, k = 1 + r() * 1.4;
      ctx.fillStyle = ajustar(cor, { fixo: .56 - i * .12, gira: gira * (1 - i / planos), vivo: .95 });
      ctx.beginPath(); ctx.moveTo(0, a);
      for (let x = 0; x <= l + .01; x += l / 48) ctx.lineTo(x, y0 + Math.sin(x / l * 5 * k + f1) * a * .035 + Math.sin(x / l * 13 + f2) * a * .012);
      ctx.lineTo(l, a); ctx.fill();
    }
    const fundo = claridade(cor) + .1 > .62 ? TINTA : OSSO;
    ctx.fillStyle = fundo; const t = encaixar(ctx, titulo, l * .84, a * .27, { teto: 1.8, piso: .5, peso: 500 }); escrever(ctx, t, l * .08, a * .05, 'left');
    if (autor) { ctx.fillStyle = OSSO; const n = encaixar(ctx, autor, l * .84, .9, { teto: .72, piso: .42, maxLinhas: 1 }); escrever(ctx, n, l * .08, a - 1.6, 'left'); }
  }
  // o vinco onde a capa dobra
  const v = ctx.createLinearGradient(0, 0, l * .07, 0); v.addColorStop(0, 'rgba(0,0,0,.18)'); v.addColorStop(.55, 'rgba(0,0,0,.02)'); v.addColorStop(.75, 'rgba(0,0,0,.2)'); v.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, l * .07, a);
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
  const cor = corDoLivro(livro), estilo = estiloDe(livro), claro = claridade(cor) > .66;
  ctx.fillStyle = cor; ctx.fillRect(0, 0, e, a);
  tecido(ctx, e, a);
  const doura = !claro && (estilo === 'medalhao' || estilo === 'rotulo'), tinta = claro ? ajustar(cor, { fixo: .22, vivo: .8 }) : OSSO;
  const m = a * .045;
  let topo = m, pe = a - m;
  if (e >= .7) {
    const filete = c => { for (const y of estilo === 'medalhao' ? [m, m + .16, a - m, a - m - .16] : [m, a - m]) c.fillRect(0, y, e, .06); };
    if (doura) comOuro(ctx, ouro, filete);
    else if (estilo === 'arcos') { ctx.fillStyle = ajustar(cor, { claro: claro ? -.14 : .13, gira: 30 }); ctx.fillRect(0, a * .86, e, a * .14); pe = a * .86; }
    else if (estilo === 'horizonte') { for (let i = 0; i < 3; i++) { ctx.fillStyle = ajustar(cor, { fixo: .5 - i * .12, gira: 40 }); ctx.fillRect(0, a * (.88 + i * .04), e, a * .12); } pe = a * .88; }
    if (estilo === 'rotulo' && e > 1.5) {
      // nervos do lombo costurado
      ctx.fillStyle = 'rgba(0,0,0,.22)'; for (const y of [.14, .8, .9]) ctx.fillRect(0, a * y + .12, e, .12);
      comOuro(ctx, ouro, c => { for (const y of [.14, .8, .9]) c.fillRect(0, a * y - .02, e, .09); });
      topo = a * .16; pe = a * .79;
    } else topo += doura ? .3 : .1;
  }
  if (e >= .62) {
    ctx.save(); if (ouro) ouro.save();
    const compr = pe - topo - .5, autor = sobrenome((livro.autores || [])[0] || ''), titulo = tituloDe(livro);
    const pinta = c => {
      c.save(); c.translate(e / 2, pe - .25); c.rotate(-Math.PI / 2); c.textBaseline = 'middle';
      const teto = Math.min(1.75, e * .74);
      let corpoAutor = Math.min(.72, teto * .72), larguraAutor = 0;
      if (autor) { c.font = fonte(corpoAutor, 400, 75); larguraAutor = c.measureText(autor).width + .5; if (larguraAutor > compr * .42) larguraAutor = 0; }
      const livre = compr - larguraAutor;
      // o eixo de largura da letra faz o título caber: normal, estreito e, se for preciso, menor ou em duas linhas
      let linhas = [titulo], corpo = teto, eixo = 100;
      const mede = (t, k, w) => { c.font = fonte(k, 500, w); return c.measureText(t).width; };
      if (mede(titulo, corpo, 100) > livre) { eixo = 75; corpo = Math.min(teto, teto * livre / mede(titulo, teto, 75)); }
      if (corpo < teto * .62 && e > 1.7 && titulo.includes(' ')) {
        const ps = titulo.split(' '); let melhor = 1e9, corte = 1;
        for (let i = 1; i < ps.length; i++) { const w = Math.max(mede(ps.slice(0, i).join(' '), 1, 75), mede(ps.slice(i).join(' '), 1, 75)); if (w < melhor) { melhor = w; corte = i; } }
        const k = Math.min(e * .4, livre / melhor); if (k > corpo) { corpo = k; linhas = [ps.slice(0, corte).join(' '), ps.slice(corte).join(' ')]; }
      }
      c.font = fonte(corpo, 500, eixo); c.textAlign = 'left';
      linhas.forEach((t, i) => c.fillText(t, 0, (i - (linhas.length - 1) / 2) * corpo * .96 + corpo * .04));
      if (larguraAutor) { c.font = fonte(corpoAutor, 400, 75); c.textAlign = 'right'; c.fillText(autor, compr, corpoAutor * .04); }
      c.restore();
    };
    if (doura) comOuro(ctx, ouro, pinta); else { ctx.fillStyle = tinta; pinta(ctx); }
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
  if (estilo === 'rotulo') { ctx.drawImage(papel(guardaDe(livro) + estilo, 160, 240, [cor, ajustar(cor, { claro: .2, vivo: .9 }), OSSO, ajustar(cor, { claro: -.18 }), paletaDe(guardaDe(livro))[1]]), 0, 0, l * .8, a); comOuro(ctx, ouro, c => c.fillRect(l * .8, 0, .06, a)); }
  else if (estilo === 'medalhao') comOuro(ctx, ouro, c => { c.lineWidth = .09; const m = l * .085; c.strokeRect(m, m, l - 2 * m, a - 2 * m); });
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
