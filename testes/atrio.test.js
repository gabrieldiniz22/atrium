// A sala, o zoom, a encadernação e o mosaico: o que é conta, sem tela (SPEC, regras 25 a 31 e 44 a 49).
import test from 'node:test'; import assert from 'node:assert/strict';
import { novoLivro, TEMAS_INICIAIS } from '../js/modelo.js';
import { agrupar } from '../js/ordenar.js';
import { NICHO, areasDosLivros, corpo, giroNoMundo, livroEm, noMundo, planta, prenderOlhar, temLivros } from '../js/atrio/planta.js';
import { emblemaDe, emblemaDoNome } from '../js/atrio/emblemas.js';
import { TRACOS } from '../js/atrio/tracos.js';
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
test('zoom: 200 acervos, de perto o olhar nunca sai de onde há livros', () => {
  for (let c = 0; c < 200; c++) {
    const p = planta(agrupar(acervo(1 + r(120), 1 + r(9)), ['conteudo', 'tamanho'], { temas: TEMAS_INICIAIS }), ['auto', 'capas', 'lombadas'][r(3)]), areas = areasDosLivros(p);
    assert.deepEqual(Object.keys(areas).map(Number).sort((a, b) => a - b), p.vaos.map((_, i) => i), 'todo nicho com grupo tem área, e só ele');
    for (let k = 0; k < 40; k++) {
      const s0 = (r(4000) - 2000) / 100, q = prenderOlhar(p, areas, s0, r(500) / 100), v = ((Math.round(q.s / NICHO.passo) % p.n) + p.n) % p.n, volta = p.n * NICHO.passo;
      const a = areas[v] || areas[(v + 1) % p.n] || areas[(v - 1 + p.n) % p.n]; assert.ok(a, 'está em um nicho com livros, ou na divisa de um');
      assert.ok(Object.values(areas).some(a => q.y >= a.y0 - 1e-9 && q.y <= a.y1 + 1e-9)); assert.ok(Math.abs(q.s - s0) <= volta);
      const outra = prenderOlhar(p, areas, q.s, q.y); assert.ok(Math.abs(outra.s - q.s) < 1e-9, 'corrigir duas vezes não anda mais');
    }
    for (const l of p.lugares.values()) assert.ok(temLivros(areas, l.vao, l.y + l.a / 2)); assert.equal(temLivros(areas, 0, 2.5), false, 'a placa com o nome não é prateleira'); assert.equal(temLivros(areas, p.vaos.length, 1.4) && p.vaos.length < p.n, false, 'o jardim também não');
  }
});
test('figuras: a capa conta de que é o livro, e toda figura citada existe', () => {
  const de = (titulo, tema = '') => emblemaDe({ id: 'x', titulo, tema });
  assert.deepEqual([de('Dom Quixote'), de('O nome da rosa'), de('A República'), de('Confissões'), de('O castelo interior'), de('Cartas a Lucílio'), de('O gestor eficaz')], ['mounted-knight', 'rose', 'greek-temple', 'candlebright', 'castle', 'quill-ink', 'bee']);
  assert.equal(de('Pai Goriot'), de('Pai Goriot'), 'sempre a mesma'); assert.notEqual(de('Leitura rápida'), 'scales', '"lei" não casa com "leitura"');
  assert.equal(emblemaDoNome('Filosofia'), 'owl'); for (const t of TEMAS_INICIAIS) { assert.ok(TRACOS[emblemaDoNome(t)], t); for (let i = 0; i < 60; i++) assert.ok(TRACOS[emblemaDe({ id: 'l' + i, titulo: 'Xyz', tema: t })], t); }
  for (const q of ['Quixote', 'Troia', 'Odisseia', 'Baleia', 'Navio', 'Corvo', 'Sertão', 'Seca', 'Farol', 'Aldeia', 'Ética', 'Glória', 'Igreja', 'Graal', 'Pastor', 'Paz', 'Bíblia', 'Rei', 'Guerra', 'Roma', 'Justiça', 'Viagem', 'Cosmos', 'Tempo', 'Chave', 'Raízes', 'Jardim', 'Meditações', 'Praia', 'Vinho', 'Trigo', 'Pão', 'Restaurante', 'Receitas', 'Hospitalidade', 'Mel', 'Teatro', 'Poesia', 'Noites', 'Montanha', 'Mar', 'Peixe', 'Leão', 'Raposa', 'África', 'Deserto', 'Cavalo', 'Filosofia', 'Hábitos', 'Sinos', 'Lendas', 'Fonte', 'Liberdade', 'Verão']) assert.ok(TRACOS[de(q)], q);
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
