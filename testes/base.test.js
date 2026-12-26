import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../js/modelo.js';
import * as D from '../js/dados.js';

test('regra 1: ISBN', () => {
  assert.equal(M.normalizarISBN('8575228609'), '9788575228609');
  assert.equal(M.normalizarISBN('978-0-14-032872-1'), '9780140328721');
  assert.equal(M.normalizarISBN('ISBN: 080442957X'), '9780804429573');
  assert.equal(M.normalizarISBN('9780140328722'), null);
  assert.equal(M.normalizarISBN('7891000315507'), null);
  assert.equal(M.normalizarISBN(''), null);
  assert.equal(M.normalizarISBN(null), null);
});

test('regra 5: medida conhecida vence a estimativa', () => {
  const l = M.novoLivro({ paginas: 300, altura: 23 });
  const m = M.medidasDe(l);
  assert.equal(m.altura, 23);
  assert.deepEqual(m.estimadas, ['largura', 'espessura']);
  assert.ok(m.espessura > 1.5 && m.espessura < 2.5);
  assert.equal(M.medidasDe({ ...l, espessura: 4 }).espessura, 4);
});

test('autor para ordenar', () => {
  assert.equal(M.autorParaOrdenar('Machado de Assis'), 'assis, machado de');
  assert.equal(M.autorParaOrdenar('Santo Agostinho'), 'agostinho');
  assert.equal(M.autorParaOrdenar('São Tomás de Aquino'), 'tomas de aquino');
  assert.equal(M.autorParaOrdenar('Jean-Yves Leloup'), 'leloup, jean-yves');
  assert.equal(M.autorParaOrdenar('Platão'), 'platao');
});

test('entrada suja vira campo vazio, não erro', () => {
  const l = M.novoLivro({ titulo: null, autores: 'Um', altura: '21,5', cor: 'red', capa: 'javascript:alert(1)', status: 'x', uso: 9 });
  assert.deepEqual([l.titulo, l.autores, l.altura, l.cor, l.capa, l.status, l.uso], ['', ['Um'], 21.5, null, '', '', 0]);
});

test('guardar, alterar em parte, apagar e restaurar', async () => {
  await D.abrir(D.bancoEmMemoria());
  let avisos = 0; const parar = D.aoMudar(() => avisos++);
  const a = await D.salvarLivro({ titulo: 'Metanoia', isbn: '8575228609' });
  const b = await D.salvarLivro({ id: a.id, tema: 'Filosofia' });
  assert.equal(b.titulo, 'Metanoia'); assert.equal(b.tema, 'Filosofia'); assert.ok(b.alteradoEm > a.alteradoEm);
  assert.equal(D.livroPorISBN('9788575228609').id, a.id);
  await D.apagarLivro(a.id);
  assert.equal(D.livros().length, 0); assert.equal(D.livro(a.id), null);
  assert.equal(D.pendentes().livros[0].apagado, true);
  await D.restaurarLivro(a.id);
  assert.equal(D.livros().length, 1); assert.equal(avisos, 4); parar();
});

test('regras 11 e 12: mescla pela alteração mais nova e só confirma o que não mudou', async () => {
  await D.abrir(D.bancoEmMemoria());
  const a = await D.salvarLivro({ titulo: 'Local' });
  const enviado = D.pendentes();
  await D.salvarLivro({ id: a.id, titulo: 'Mudou durante o envio' });
  await D.marcarEnviados(enviado);
  assert.equal(D.pendentes().livros.length, 1);
  await D.marcarEnviados(D.pendentes());
  assert.equal(D.pendentes().livros.length, 0);
  await D.mesclar({ livros: [{ ...a, titulo: 'Velho', alteradoEm: a.alteradoEm - 10 }] });
  assert.equal(D.livro(a.id).titulo, 'Mudou durante o envio');
  await D.mesclar({ livros: [{ ...a, apagado: true, alteradoEm: Date.now() + 1000 }] });
  assert.equal(D.livro(a.id), null);
  assert.equal(D.pendentes().livros.length, 0);
});

test('segundo aparelho adota a biblioteca do servidor', async () => {
  await D.abrir(D.bancoEmMemoria());
  await D.salvarLivro({ titulo: 'Meu' });
  await D.mesclar({ biblioteca: { id: 'servidor', nome: 'A do primeiro', temas: ['A'], trilhas: [], moveis: [], epocas: {}, alteradoEm: 50 } });
  assert.equal(D.biblioteca().nome, 'A do primeiro');
  assert.equal(D.livros()[0].bibliotecaId, 'servidor');
  assert.equal(D.pendentes().livros.length, 1);
});

test('duas abas abertas: uma não apaga o que a outra escreveu', async () => {
  const banco = D.bancoEmMemoria(), canal = 'teste-abas';
  const A = await import('../js/dados.js?aba=a'), B = await import('../js/dados.js?aba=b');
  await A.abrir(banco, { canal }); await B.abrir(banco, { canal });
  const espera = () => new Promise(r => setTimeout(r, 30));
  const l = await A.salvarLivro({ titulo: 'Confissões' }); await espera();
  await A.salvarLivro({ id: l.id, notas: 'emprestado' }); await espera();
  await B.salvarLivro({ id: l.id, tema: 'Filosofia' }); await espera();
  assert.equal(A.livro(l.id).notas, 'emprestado'); assert.equal(A.livro(l.id).tema, 'Filosofia');
  await A.salvarPreferencia('servidor', 'x'); await B.salvarPreferencia('ordem', 'cor');
  A.fechar(); B.fechar();
  await D.abrir(banco);
  assert.equal(D.preferencia('servidor'), 'x'); assert.equal(D.preferencia('ordem'), 'cor');
});

test('campos do mesmo livro salvos ao mesmo tempo não se apagam', async () => {
  const banco = D.bancoEmMemoria(), gravar = banco.gravar;
  banco.gravar = async (...a) => { await new Promise(r => setTimeout(r, 5)); return gravar(...a); };
  await D.abrir(banco);
  const l = await D.salvarLivro({ titulo: 'x' });
  await Promise.all([D.salvarLivro({ id: l.id, titulo: 'Metanoia' }), D.salvarLivro({ id: l.id, paginas: 120 }), D.salvarBiblioteca({ nome: 'A' }), D.salvarBiblioteca({ trilhas: ['T'] })]);
  assert.deepEqual([D.livro(l.id).titulo, D.livro(l.id).paginas, D.biblioteca().nome, D.biblioteca().trilhas], ['Metanoia', 120, 'A', ['T']]);
});

test('gravação que falha não trava as seguintes nem perde o pendente', async () => {
  const banco = D.bancoEmMemoria(), gravar = banco.gravar;
  await D.abrir(banco);
  const l = await D.salvarLivro({ titulo: 'x' });
  banco.gravar = async () => { throw new Error('sem espaço'); };
  await assert.rejects(D.marcarEnviados(D.pendentes()));
  await assert.rejects(D.salvarLivro({ id: l.id, titulo: 'y' }));
  banco.gravar = gravar;
  assert.equal(D.livro(l.id).titulo, 'x'); assert.equal(D.pendentes().livros.length, 1);
  await D.salvarLivro({ id: l.id, titulo: 'z' }); assert.equal(D.livro(l.id).titulo, 'z');
});
