// A sala, a luz, a encadernação e o mosaico: o que é conta, sem tela (SPEC, regras 25 a 31).
import test from 'node:test'; import assert from 'node:assert/strict';
import { novoLivro, TEMAS_INICIAIS } from '../js/modelo.js';
import { agrupar } from '../js/ordenar.js';
import { NICHO, corpo, giroNoMundo, livroEm, noMundo, planta } from '../js/atrio/planta.js';
import { luzDaHora, parteDoDia } from '../js/atrio/tempo.js';
import { barras, sobrenome } from '../js/atrio/encadernar.js';
import { FIGURAS } from '../js/atrio/figuras.js';
import { figuraDe, mosaicoDaVez, pedrasDe, repartir } from '../js/atrio/mosaico.js';
import { lerEAN13 } from '../js/leitor.js';

let s = 9; const r = n => (s = (s * 16807) % 2147483647) % n;
const acervo = (n, temas = 5) => Array.from({ length: n }, () => novoLivro({ titulo: 'x' + r(1e6), tema: TEMAS_INICIAIS[r(temas)], altura: 12 + r(360) / 10, largura: 9 + r(170) / 10, espessura: .3 + r(80) / 10 }));

test('sala: 400 acervos, cada livro uma vez, no nicho do seu grupo, sem cobrir outro nem passar da prateleira', () => {
  for (let c = 0; c < 400; c++) {
    const livros = acervo(1 + r(160), 1 + r(9)), grupos = agrupar(livros, ['conteudo', 'tamanho'], { temas: TEMAS_INICIAIS }), p = planta(grupos, ['auto', 'capas', 'lombadas'][r(3)]);
    assert.equal(p.lugares.size, livros.length); assert.ok(p.n >= p.vaos.length && p.n >= NICHO.minimo);
    const fileiras = new Map();
    for (const g of grupos) for (const l of g.livros) {
      const q = p.lugares.get(l.id), m = corpo(l), meia = (q.frente ? m.l : m.e) / 2; assert.equal(p.vaos[q.vao].grupo, g);
      assert.ok(Math.abs(q.x) + meia <= NICHO.util / 2 + 1e-9, 'dentro do nicho'); assert.ok(q.y + m.a <= q.teto + 1e-9, 'cabe embaixo da tábua'); assert.ok(q.y >= NICHO.baixo - 1e-9);
      const k = q.vao + ':' + q.linha; fileiras.set(k, [...(fileiras.get(k) || []), [q.x - meia, q.x + meia]]);
    }
    for (const f of fileiras.values()) { f.sort((a, b) => a[0] - b[0]); f.forEach((x, i) => i && assert.ok(x[0] >= f[i - 1][1] - 1e-9, 'um livro não cobre o outro')); }
  }
});
test('sala: tocar no meio de um livro acha esse livro, e a ordem na prateleira é a do grupo', () => {
  const grupos = agrupar(acervo(120), ['tamanho', 'conteudo'], { temas: TEMAS_INICIAIS }), p = planta(grupos, 'lombadas');
  for (const [id, q] of p.lugares) assert.equal(livroEm(p, q.vao, q.x, q.y + q.a / 2), id);
  for (const g of grupos) { const chave = l => { const q = p.lugares.get(l.id); return q.vao * 1e6 + q.linha * 1e4 + q.x; }; const v = g.livros.map(chave); assert.deepEqual(v, [...v].sort((a, b) => a - b)); }
});
test('sala: sem livros, só jardim; o nicho fica a R do centro e olha para ele', () => {
  const p = planta([]); assert.equal(p.vaos.length, 0); assert.equal(p.n, NICHO.minimo);
  for (let v = 0; v < p.n; v++) { const [x, , z] = noMundo(p, v, 0, 1, 0); assert.ok(Math.abs(Math.hypot(x, z) - p.R) < 1e-9); const y = giroNoMundo(p, v, 0); assert.ok(Math.abs(Math.sin(y) * x + Math.cos(y) * z + p.R) < 1e-9, 'a frente aponta para o centro'); }
});
test('luz: contínua o dia inteiro, sol acima do horizonte, lamparina só com pouca luz', () => {
  let antes = luzDaHora(0);
  for (let h = .05; h <= 24; h += .05) {
    const q = luzDaHora(h); assert.ok(q.sol[1] > .1); assert.ok(Math.abs(Math.hypot(...q.sol) - 1) < 1e-9);
    for (const c of ['forca', 'ambiente', 'estrelas', 'lamparina']) assert.ok(Math.abs(q[c] - antes[c]) < .2, `${c} às ${h}`);
    // a troca do sol pela lua acontece com a luz apagada
    if (q.dia !== antes.dia) assert.ok(Math.min(q.forca, antes.forca) < .16);
    antes = q;
  }
  assert.equal(luzDaHora(12).lamparina, 0); assert.equal(luzDaHora(23).lamparina, 1); assert.deepEqual([3, 6, 12, 17, 21].map(parteDoDia), ['noite', 'aurora', 'dia', 'tarde', 'noite']);
});
test('quarta capa: o código de barras desenhado é lido pela câmera do próprio app', () => {
  for (const isbn of ['9788534900478', '9788535914849', '9780306406157', '9791032305690']) {
    const b = barras(isbn); assert.equal(b.length, 95);
    const px = 3, width = (95 + 24) * px, height = 60, data = new Uint8ClampedArray(width * height * 4).fill(255);
    for (let y = 0; y < height; y++) for (let i = 0; i < 95; i++) if (b[i] === '1') for (let k = 0; k < px; k++) { const o = (y * width + (12 + i) * px + k) * 4; data[o] = data[o + 1] = data[o + 2] = 0; }
    assert.equal(lerEAN13({ data, width, height }), isbn);
  }
});
test('mosaico: toda figura tem as pedras dentro do círculo e cor que existe', () => {
  for (const [nome, f] of Object.entries(FIGURAS)) { const ps = pedrasDe(nome); assert.ok(ps.length > 1500, nome); for (const p of ps) { assert.ok(Math.hypot(p.x, p.y) <= 1.02); assert.ok(p.cor >= 0 && p.cor <= f.cores.length); } }
});
test('mosaico: cada pedra é de um passo, nenhum passo fica sem pedra, e o sorteio se repete', () => {
  const ps = pedrasDe('coruja');
  for (let n = 1; n <= 40; n++) { const de = repartir(ps, n, 'abc'); assert.equal(de.length, ps.length); const conta = new Array(n).fill(0); de.forEach(k => conta[k]++); assert.ok(conta.every(c => c >= 12), `${n} passos: ${Math.min(...conta)}`); assert.deepEqual(de, repartir(ps, n, 'abc')); }
  assert.equal(figuraDe('t1'), figuraDe('t1')); assert.equal(new Set(Array.from({ length: 200 }, (_, i) => figuraDe('t' + i))).size, Object.keys(FIGURAS).length);
  assert.equal(mosaicoDaVez([], () => null), null);
});
test('lombada: sobrenome como se escreve no dorso', () => {
  assert.deepEqual(['João Guimarães Rosa', 'Santo Agostinho', 'Teresa de Ávila', 'Sérgio Buarque de Holanda Filho', 'Platão', ''].map(sobrenome), ['Rosa', 'Santo Agostinho', 'Teresa de Ávila', 'Holanda Filho', 'Platão', '']);
});
