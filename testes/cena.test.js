import test from 'node:test'; import assert from 'node:assert/strict';
import { novoLivro } from '../js/modelo.js'; import * as T from '../js/trilhas.js'; import { ordenar, agrupar } from '../js/ordenar.js'; import { vitrine, falamDe, trilhaSugerida, serveAoPedido } from '../js/vitrine.js';
let s = 5; const r = n => (s = (s * 16807) % 2147483647) % n;
test('cena: 3000 casos, cada passo uma vez, sem sobrepor, sem passar da largura, tamanho fixo do começo ao fim', () => {
  for (let c = 0; c < 3000; c++) {
    const n = 1 + r(30), ls = Array.from({ length: n }, () => novoLivro({ titulo: 'x', altura: 12 + r(200) / 10, espessura: 0.3 + r(60) / 10 })), por = new Map(ls.map(l => [l.id, l]));
    let t = T.porPassos(T.novaTrilha({ nome: 'x' }), ls.map((l, i) => (r(8) ? T.passoDoLivro(l) : { enunciado: 'e' + i })));
    const de = p => por.get(p.livroId), larg = [328, 296, 576, 1000][r(4)], teto = larg > 500 ? 13 : 9.6, inicio = T.cena(t.passos, de, larg, { teto });
    const tam = new Map(inicio.tabuas.flatMap(x => x.pecas).map(p => [p.id, p.l + 'x' + p.a]));
    for (const p of t.passos) if (r(2)) t = T.mudarEstado(t, p.id, ['lendo', 'lido', 'parte', 'deixado'][r(4)], { hoje: '2026-12-' + String(10 + r(18)) }).trilha;
    const prox = t.passos.find(p => !p.estado)?.id, cena = T.cena(t.passos, de, larg, { teto, proximo: prox });
    const todas = cena.tabuas.flatMap(x => x.pecas);
    assert.equal(cena.escala, inicio.escala); assert.deepEqual([...todas.map(p => p.id)].sort(), t.passos.map(p => p.id).sort());
    for (const p of todas) assert.equal(p.l + 'x' + p.a, tam.get(p.id));
    let y = 0; for (const p of cena.tabuas[0].pecas.filter(p => p.giro === 90)) { y += p.l; assert.equal(p.y, y); }
    for (const tb of cena.tabuas) {
      const pe = tb.pecas.filter(p => p.giro !== 90), g = 6 * Math.PI / 180;
      pe.forEach((p, i) => { const fim = p.giro ? p.x + p.l * Math.cos(g) : p.x + p.l; if (pe[i + 1]) assert.ok(pe[i + 1].x >= fim - 0.01); assert.ok(fim <= larg + 0.5, `${fim} ${larg}`); if (p.giro) assert.ok(pe[i + 1], 'só se inclina quem tem em quem encostar'); });
      const alto = Math.max(0, ...pe.map(p => (p.giro ? p.a * Math.cos(g) + p.y : p.a))); assert.ok(tb.alto >= alto - 1, `${tb.alto} ${alto}`);
    }
  }
});
test('ordenar por trilha: a aberta mais antiga manda; a ordem é a dos passos', () => {
  const L = ['a', 'b', 'c', 'd'].map(titulo => novoLivro({ titulo })), p = i => T.passoDoLivro(L[i]);
  const velha = { ...T.porPassos(T.novaTrilha({ nome: 'Velha', criadoEm: 1 }), [p(0), p(1)]), encerradaEm: '2026-01-01' }, x = T.porPassos(T.novaTrilha({ nome: 'X', criadoEm: 5 }), [p(2), p(1)]), y = T.porPassos(T.novaTrilha({ nome: 'Y', criadoEm: 9 }), [p(1), p(2)]);
  assert.deepEqual(agrupar(L, ['trilha', 'titulo'], { temas: [], trilhas: [y, velha, x] }).map(g => [g.rotulo, g.livros.map(l => l.titulo).join('')]), [['X', 'cb'], ['Velha', 'a'], ['Fora de trilha', 'd']]);
  assert.equal(ordenar(L, ['trilha', 'titulo'], undefined).length, 4);
});
test('vitrine, pergunta e sugestão', () => {
  const L = d => novoLivro({ titulo: d[0], autores: [d[1]], tema: d[2], status: d[3], espessura: d[4] });
  const ls = [['República', 'Platão', 'Filosofia', '', 2.8], ['Ética a Nicômaco', 'Aristóteles', 'Filosofia', '', 2.6], ['Cartas a Lucílio', 'Sêneca', 'Filosofia', 'lido', 4], ['Meditações', 'Marco Aurélio', 'Filosofia', '', 1.4], ['Depois da virtude', 'Alasdair MacIntyre', 'Filosofia', '', 3.4], ['Fédon', 'Platão', 'Filosofia', '', 0.9], ['Dom Casmurro', 'Machado de Assis', 'Literatura', '', 1.5]].map(L);
  assert.deepEqual(falamDe(ls, 'As virtudes se aprendem?').map(l => l.titulo), ['Depois da virtude']);
  for (const caminho of ['tema', 'epoca', 'curtos', 'pergunta', 'nada']) assert.equal(vitrine(ls, { caminho, pergunta: 'O que é a virtude?' }, { temas: ['Filosofia', 'Literatura'] }).flatMap(g => g.livros).length, 7, caminho);
  assert.deepEqual(trilhaSugerida(ls, { epocas: {} }).livros.map(l => l.titulo), ['República', 'Ética a Nicômaco', 'Meditações', 'Depois da virtude']);
  assert.equal(trilhaSugerida(ls.slice(0, 2), {}), null);
  assert.equal(ls.filter(l => serveAoPedido(l, { tamanho: 'fino', leitura: 'naolido' })).length, 3);
});
test('estado do passo e status do livro', () => {
  const H = { hoje: '2026-12-26' }, l = novoLivro({ titulo: 'a', status: 'quero' }); let t = T.porPassos(T.novaTrilha({ nome: 'x' }), [{ ...T.passoDoLivro(l), parte: 'livro I' }, T.passoDoLivro(l)]);
  const [a, b] = t.passos.map(p => p.id);
  let m = T.mudarEstado(t, a, 'lendo', { ...H, livro: l }); assert.deepEqual(m.livro, { id: l.id, status: 'lendo' });
  const lendo = { ...l, status: 'lendo' };
  assert.deepEqual(T.mudarEstado(m.trilha, a, 'lido', { ...H, livro: lendo }).livro, { id: l.id, status: 'quero' }, 'parte lida não faz do livro um livro lido');
  assert.deepEqual(T.mudarEstado(m.trilha, a, 'deixado', { ...H, livro: lendo }).livro, { id: l.id, status: 'quero' });
  assert.equal(T.mudarEstado(m.trilha, a, 'deixado', { ...H, livro: lendo, emLeituraFora: true }).livro, null);
  assert.equal(T.mudarEstado(m.trilha, a, 'deixado', { ...H, livro: { ...l, status: 'lido' } }).livro, null, 'o que a pessoa marcou na ficha fica');
  m = T.mudarEstado(t, b, 'lendo', { ...H, livro: l }); assert.deepEqual(T.mudarEstado(m.trilha, b, 'lido', { ...H, livro: lendo }).livro, { id: l.id, status: 'lido' });
  assert.deepEqual(T.agora(t).numero, 1); assert.equal(T.agora(T.mudarEstado(t, a, 'deixado', H).trilha).numero, 2);
});
test('lista vira trilha, na ordem da coluna, e repetir não duplica', () => {
  const L = ['a', 'b', 'c', 'd'].map(titulo => novoLivro({ titulo })), it = [[0, 'Medievo', 2], [1, 'medievo', 1], [2, 'Outra', undefined], [3, 'Medievo', undefined]].map(([i, trilha, trilhaOrdem]) => ({ trilha, trilhaOrdem, livro: L[i] }));
  const ts = T.trilhasDeLista(it, []); assert.deepEqual(ts.map(t => [t.nome, t.passos.map(p => p.titulo).join('')]), [['Medievo', 'bad'], ['Outra', 'c']]);
  assert.deepEqual(T.trilhasDeLista(it, ts), []);
  assert.deepEqual(T.novaTrilha(ts[0]), ts[0]);
});

test('onde encontrar o livro: com os vizinhos que estão na prateleira', async () => {
  const { ondeEncontrar } = await import('../js/arrumar.js');
  const moveis = [{ id: 'm', nome: 'Sala', prateleiras: [{ altura: 30 }] }], L = (titulo, posicao, status = '') => novoLivro({ titulo, status, local: { movelId: 'm', prateleira: 0, posicao } });
  const [a, b, c, d] = [L('A', 0), L('B', 1), L('C', 2, 'lendo'), L('D', 3)], todos = [a, b, c, d];
  assert.equal(ondeEncontrar(b, todos, moveis), 'Sala, prateleira 1, entre A e D', 'livro em leitura está fora da prateleira');
  assert.equal(ondeEncontrar(a, todos, moveis), 'Sala, prateleira 1, antes de B'); assert.equal(ondeEncontrar(d, todos, moveis), 'Sala, prateleira 1, depois de B');
  assert.equal(ondeEncontrar(novoLivro({ titulo: 'x' }), todos, moveis), ''); assert.equal(ondeEncontrar(a, todos, []), '');
});
