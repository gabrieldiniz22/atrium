import test from 'node:test';
import assert from 'node:assert/strict';
import { lerSkoob, compararSkoob } from '../js/skoob.js';
import { novoLivro } from '../js/modelo.js';
import { agrupar } from '../js/ordenar.js';
import * as D from '../js/dados.js';
import * as A from '../js/telas/adicionar.js';
import { aparelho, dois } from './aparelhos.js';

// as colunas são as do Goodreads, que é o que as extensões e os programas que leem o Skoob escrevem; os livros são de exemplo
const CSV = `Title,Author,ISBN13,My Rating,Average Rating,Publisher,Number of Pages,Year Published,Date Read,Date Added,Bookshelves,Exclusive Shelf,My Review,Read Count,Owned Copies
"Vidas secas","Graciliano Ramos","=""9788501114785""",5,,Record,176,2019,2024/03/09,2023/01/02,"read, literatura-brasileira",read,"Seco e exato.<br/><br/>A cadela Baleia &amp; o menino.",1,0
"Dom Casmurro (Edição de bolso)",Machado de Assis,,4,,,,,2025/11/30,,read,read,"Nota no Skoob: 3,5",1,1
Moby Dick,Herman Melville,,0,,,,,,,to-read,to-read,,0,0
Ulisses,James Joyce,,2,,,,,,,"to-read, abandoned",to-read,,0,0
Cosmos,Carl Sagan,"=""123""",0,,,,,,,currently-reading,currently-reading,,0,0
`;
const JSON1 = JSON.stringify([{ title: 'Vidas secas', author: 'Graciliano Ramos', publisher: 'Record', year: 2019, pages: 176, status: 'read', rating: 4.5, finished_at: '2024-03-09T14:47:35.517Z', isbn: '8501114782', genres: [{ id: 1, name: 'Romance' }], labels: [{ type: 'owned', title: 'Tenho', is_selected: true }], review: 'Seco.' }, { title: 'Ulisses', author: 'James Joyce', status: 'abandoned', rating: null }]);
const limpo = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v && !(Array.isArray(v) && !v.length)));

test('lê o arquivo no formato do Goodreads: situação, nota, data, resenha e meia estrela', () => {
  const [a, b, c, d, e] = lerSkoob(CSV);
  assert.deepEqual(limpo(a), { titulo: 'Vidas secas', autores: ['Graciliano Ramos'], isbn: '9788501114785', editora: 'Record', ano: 2019, paginas: 176, status: 'lido', avaliacao: 5, lidoEm: '2024-03-09', notas: 'Seco e exato.\n\nA cadela Baleia & o menino.', assuntos: ['literatura brasileira'] });
  assert.deepEqual([b.avaliacao, b.lidoEm, b.tenho, b.notas], [3.5, '2025-11-30', true, '']); assert.equal(c.status, 'quero');
  assert.deepEqual([d.status, d.avaliacao], ['', 2], 'abandonado não vira vontade de ler'); assert.deepEqual([e.status, e.isbn], ['lendo', '']);
});

test('lê o JSON dos programas, planilha com ponto e vírgula, e recusa o que não é estante', () => {
  const [a, b] = lerSkoob(JSON1); assert.deepEqual([a.avaliacao, a.lidoEm, a.isbn, a.tenho, a.assuntos], [4.5, '2024-03-09', '9788501114785', true, ['Romance']]); assert.equal(b.status, '');
  assert.equal(lerSkoob(JSON.stringify({ user: {}, books: JSON.parse(JSON1) })).length, 2);
  const [p] = lerSkoob('\ufeffTítulo;Autor;Nota;Data de leitura\r\nFédon;Platão;4,5;02/01/2026\r\n'); assert.deepEqual([p.titulo, p.avaliacao, p.lidoEm, p.status], ['Fédon', 4.5, '2026-01-02', 'lido']);
  for (const t of ['', 'oi', '{"a":1}', '# nota\n\ntexto', JSON.stringify({ app: 'estante', livros: [] }), null]) assert.equal(lerSkoob(t), null, String(t));
});

test('regra 43: o Skoob só acrescenta; o que foi escrito aqui não muda, e repetir não faz nada', () => {
  const meus = [novoLivro({ id: 'a', titulo: 'Vidas secas', autores: ['Graciliano Ramos'], status: 'lendo', avaliacao: 3, notas: 'Minha nota.', editora: 'Outra' }), novoLivro({ id: 'b', titulo: 'Dom Casmurro', autores: ['Machado de Assis'], status: 'quero' }), novoLivro({ id: 'c', titulo: 'Cosmos', autores: ['Carl Sagan'], status: 'lido' })];
  const r = compararSkoob(lerSkoob(CSV), meus);
  assert.deepEqual(r.mudam.map(m => [m.livro.id, m.campos]), [['a', { notas: 'Minha nota.\n\nSeco e exato.\n\nA cadela Baleia & o menino.', ano: 2019, paginas: 176, isbn: '9788501114785' }], ['b', { status: 'lido', avaliacao: 3.5, lidoEm: '2025-11-30' }]]);
  assert.deepEqual([r.iguais, r.quero, r.fora.map(s => s.titulo)], [1, 1, ['Ulisses']]);
  const depois = meus.map(l => novoLivro({ ...l, ...r.mudam.find(m => m.livro.id === l.id)?.campos }));
  assert.deepEqual(compararSkoob(lerSkoob(CSV), depois).mudam, []);
});

test('regra 42: lido fora da estante não conta como livro da estante, e vira livro dela quando chega', async () => {
  await D.abrir(D.bancoEmMemoria());
  const [f, g] = await D.salvarVarios([{ titulo: 'Vidas secas', autores: ['Graciliano Ramos'], isbn: '9788501114785', status: 'lido', avaliacao: 4.5, lidoEm: '2024-03-09', notas: 'Seco.', fora: true }, { titulo: 'Moby Dick', autores: ['Herman Melville'], avaliacao: 4, fora: true }]);
  assert.equal(D.livros().length, 0); assert.equal(D.leituras().length, 2); assert.equal(D.livroPorISBN('9788501114785'), null); assert.equal(D.livro(f.id).titulo, 'Vidas secas');
  const r = await A.cadastrarISBN('9788501114785'); assert.equal(r.novo, true); assert.equal(r.livro.id, f.id); assert.deepEqual([r.livro.fora, r.livro.avaliacao, r.livro.lidoEm, r.livro.notas, r.livro.titulo], [false, 4.5, '2024-03-09', 'Seco.', 'Vidas secas']);
  const [m] = await A.cadastrarLista([{ titulo: 'Moby Dick', autores: ['Herman Melville'] }]); assert.deepEqual([m.id, m.fora, m.avaliacao], [g.id, false, 4]); assert.deepEqual([D.livros().length, D.leituras().length], [2, 2]);
});

test('nota, data e fora da estante atravessam a planilha e a cópia, e a versão antiga do app não os apaga', async () => {
  const { a, b, juntar } = await dois(), l = await a.D.salvarLivro({ titulo: 'X', avaliacao: 4.5, lidoEm: '2024-03-09', fora: true }); await juntar();
  assert.deepEqual([b.D.livro(l.id).avaliacao, b.D.livro(l.id).lidoEm, b.D.livro(l.id).fora], [4.5, '2024-03-09', true]);
  const { avaliacao, lidoEm, fora, ...antigo } = a.D.livro(l.id); await b.D.mesclar({ livros: [{ ...antigo, tema: 'Filosofia', alteradoEm: antigo.alteradoEm + 5 }] });
  const m = b.D.livro(l.id); assert.deepEqual([m.tema, m.avaliacao, m.fora], ['Filosofia', 4.5, true]); assert.equal(b.D.pendentes().livros.length, 1, 'sobe de novo com o que faltava');
  const c = await aparelho(); await c.C.importarJSON(a.C.exportarJSON()); assert.equal(c.D.livro(l.id).avaliacao, 4.5); assert.match(a.C.exportarCSV(a.D.leituras()), /;4,5;2024-03-09;Não;/);
});

test('ordenar por nota: da maior para a menor, meia estrela no seu lugar, sem nota no fim', () => {
  const ls = [0, 3, 4.5, 5, .5, 1].map((avaliacao, i) => novoLivro({ titulo: 'L' + i, avaliacao }));
  assert.deepEqual(agrupar(ls, ['avaliacao', 'titulo'], {}).map(g => g.rotulo), ['5 estrelas', '4 estrelas e meia', '3 estrelas', '1 estrela', 'Meia estrela', 'Sem nota']);
  assert.deepEqual([7, -1, 'x', 4.3, '3,5'].map(avaliacao => novoLivro({ avaliacao }).avaliacao), [0, 0, 0, 4.5, 3.5]);
});
