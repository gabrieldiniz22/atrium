import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../js/dados.js';
import * as B from '../js/busca.js';
import { corDominante, CORES_COMUNS } from '../js/cor.js';
import { lerLista } from '../js/importar.js';
import { criarFiltro, explicarErro, lerEAN13 } from '../js/leitor.js';
import * as A from '../js/telas/adicionar.js';
import { TEMAS_INICIAIS } from '../js/modelo.js';

const I1 = '9788575228609', I2 = '9780140328721', I3 = '9786555320282';
const semCor = async () => null;
const erroDeRede = () => Promise.reject(new TypeError('Failed to fetch'));

/** fetch de mentira: `respostas` tem brasil, google, detalhe, open e titulo; valor é o corpo, um número é o status, função é chamada. */
function redeFalsa(respostas = {}) {
  const pedidos = [];
  const fetch = async url => {
    pedidos.push(url);
    const u = new URL(url);
    const chave = u.hostname === 'brasilapi.com.br' ? 'brasil' : u.hostname === 'www.googleapis.com' ? (u.search ? (u.searchParams.get('q').startsWith('isbn:') ? 'google' : 'titulo') : 'detalhe') : u.pathname === '/search.json' ? 'acervo' : 'open';
    let r = respostas[chave] ?? { brasil: 404, google: { totalItems: 0 }, titulo: { totalItems: 0 }, open: {}, acervo: { docs: [] }, detalhe: 404 }[chave];
    if (typeof r === 'function') r = await r(url);
    return typeof r === 'number' ? { ok: false, status: r, json: async () => ({}) } : { ok: true, status: 200, json: async () => r };
  };
  return { fetch, pedidos };
}
const volume = (isbn, v = {}) => ({ id: 'x', selfLink: 'https://www.googleapis.com/books/v1/volumes/x', volumeInfo: { title: 'Do Google', industryIdentifiers: [{ type: 'ISBN_13', identifier: isbn }], ...v } });
const open = (isbn, d) => ({ ['ISBN:' + isbn]: { details: d } });
const brasil = d => ({ isbn: I1, title: 'Livro', subtitle: null, authors: [], publisher: null, dimensions: null, year: null, page_count: null, subjects: [], cover_url: null, provider: 'cbl', ...d });

/* ---------- busca.js ---------- */

test('busca: junta as três bases campo a campo, BrasilAPI primeiro', async () => {
  const { fetch, pedidos } = redeFalsa({
    brasil: brasil({ title: 'METANOIA', authors: ['SILVA, JOÃO DA', 'Ana Prado (Tradutora)'], publisher: 'EDITORA CLARA', dimensions: { width: 14, height: 21, unit: 'CENTIMETER' }, year: 2019, subjects: ['Filosofia'] }),
    google: { items: [volume(I1, { title: 'Outro título', pageCount: 322, language: 'pt-BR', imageLinks: { thumbnail: 'http://books.google.com/x?id=1&edge=curl' } })] },
    detalhe: { volumeInfo: { title: 'Outro título', dimensions: { height: '23.00 cm', width: '16.00 cm', thickness: '1.90 cm' } } },
    open: open(I1, { title: 'Terceiro', subtitle: 'um caminho', covers: [77], number_of_pages: 1 }),
  });
  const r = await B.buscarPorISBN(I1, { fetch });
  assert.deepEqual(r.fontes, ['BrasilAPI', 'Google Books', 'Open Library']); assert.deepEqual(r.falhas, []);
  const l = r.livro;
  assert.equal(l.titulo, 'Metanoia'); assert.deepEqual(l.autores, ['João da Silva']); assert.equal(l.editora, 'Editora Clara');
  assert.deepEqual([l.altura, l.largura, l.espessura], [21, 14, 1.9]);
  assert.equal(l.paginas, 322); assert.equal(l.ano, 2019); assert.equal(l.idioma, 'Português'); assert.equal(l.subtitulo, 'um caminho');
  assert.equal(l.capa, 'https://books.google.com/x?id=1');
  assert.equal(pedidos.length, 4, 'três bases e o detalhe do Google');
});

test('busca: ninguém conhece é diferente de sem rede (regras 3 e 4)', async () => {
  assert.deepEqual(await B.buscarPorISBN(I3, redeFalsa()), { livro: null, fontes: [], falhas: [] });
  assert.deepEqual(await B.buscarPorISBN(I3, { fetch: erroDeRede }), { livro: null, fontes: [], falhas: ['BrasilAPI', 'Google Books', 'Open Library'] });
  // limite de consultas do Google não é "não conhece"
  assert.deepEqual((await B.buscarPorISBN(I3, redeFalsa({ google: 503 }))).falhas, ['Google Books']);
  assert.deepEqual((await B.buscarPorISBN(I3, redeFalsa({ google: 429 }))).falhas, [], 'cota do Google esgotada não é falta de internet');
  const parcial = await B.buscarPorISBN(I1, redeFalsa({ brasil: 500, open: open(I1, { title: 'Achei' }) }));
  assert.equal(parcial.livro.titulo, 'Achei'); assert.deepEqual(parcial.falhas, ['BrasilAPI']);
});

test('busca: base que não responde é abandonada em 8 segundos', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const p = B.buscarPorISBN(I1, { fetch: () => new Promise(() => {}) });
  t.mock.timers.tick(8000);
  assert.equal((await p).falhas.length, 3);
});

test('busca: medidas trocadas, em polegadas e absurdas', async () => {
  const medidas = async r => { const { livro: l } = await B.buscarPorISBN(I1, redeFalsa(r)); return [l.altura, l.largura, l.espessura]; };
  const br = (width, height, unit = 'CENTIMETER') => ({ brasil: brasil({ dimensions: { width, height, unit } }) });
  assert.deepEqual(await medidas(br(21, 14)), [21, 14, null], 'trocadas');
  assert.deepEqual(await medidas(br(21, 20)), [20, 21, null], 'quase quadrado fica como veio');
  assert.deepEqual(await medidas(br(5.5, 8.5, 'INCH')), [21.6, 14, null]);
  assert.deepEqual(await medidas(br(140, 210)), [null, null, null], 'fora da faixa');
  assert.deepEqual(await medidas({ open: open(I1, { title: 'A', physical_dimensions: '21 x 14 x 2 centimeters' }) }), [21, 14, 2]);
  assert.deepEqual(await medidas({ open: open(I1, { title: 'A', physical_dimensions: '7.8 x 0.9 x 5.1 inches' }) }), [19.8, 13, 2.3]);
  assert.deepEqual(await medidas({ open: open(I1, { title: 'A', physical_dimensions: '23 centimeters' }) }), [23, null, null]);
  // duas fontes dizendo o mesmo: o livro é deitado
  assert.deepEqual(await medidas({ ...br(28, 21), open: open(I1, { title: 'A', physical_dimensions: '21 x 28 x 2 centimeters' }) }), [21, 28, 2]);
  const g = d => ({ google: { items: [volume(I1)] }, detalhe: { volumeInfo: { title: 'A', dimensions: d } } });
  assert.deepEqual(await medidas(g({ height: '23.00 cm', width: '15.50 cm', thickness: '40.00 cm' })), [23, 15.5, null]);
});

test('busca: o Google às vezes devolve outro livro, que não vale', async () => {
  assert.equal((await B.buscarPorISBN(I1, redeFalsa({ google: { items: [volume(I2)] } }))).livro, null);
  const r = await B.buscarPorISBN(I1, redeFalsa({ google: { items: [volume(I2), { volumeInfo: { title: 'Certo', industryIdentifiers: [{ type: 'ISBN_10', identifier: '8575228609' }] } }] } }));
  assert.equal(r.livro.titulo, 'Certo');
});

test('busca: títulos e autores normalizados', () => {
  assert.equal(B.caixaDeTitulo('GRANDE SERTÃO: VEREDAS'), 'Grande Sertão: Veredas');
  assert.equal(B.caixaDeTitulo('HISTÓRIA DA FILOSOFIA - VOL. II'), 'História da Filosofia - Vol. II');
  assert.equal(B.caixaDeTitulo('SPQR: UMA HISTÓRIA DA ROMA ANTIGA'), 'SPQR: Uma História da Roma Antiga');
  assert.equal(B.caixaDeTitulo('O nome da rosa'), 'O nome da rosa');
  assert.equal(B.caixaDeTitulo('1984'), '1984');
  assert.deepEqual(B.normalizarAutores(['Assis, Machado de', 'TOLKIEN, J.R.R.', 'Fulano (Autor)', 'Beltrana (Tradutor)', 'Dostoyevsky, Fyodor, 1821-1881', 'King, Martin Luther, Jr.']),
    ['Machado de Assis', 'J.R.R. Tolkien', 'Fulano', 'Fyodor Dostoyevsky', 'Martin Luther King Jr.']);
  assert.deepEqual(B.normalizarAutores(['Platão (tradução de Fulana)', 'PLATÃO']), ['Platão']);
});

test('busca por título: até 12, com título e sem ISBN repetido; reserva na Open Library', async () => {
  const itens = [volume(I1), volume(I1), { volumeInfo: { authors: ['Sem título'] } }, ...Array.from({ length: 20 }, (_, i) => ({ volumeInfo: { title: 'T' + i } }))];
  const l = await B.buscarPorTitulo('algo', redeFalsa({ titulo: { items: itens } }));
  assert.equal(l.length, 12); assert.equal(l.filter(x => x.isbn === I1).length, 1); assert.ok(l.every(x => x.titulo));
  const r = await B.buscarPorTitulo('algo', redeFalsa({ titulo: 503, acervo: { docs: [{ title: 'The reserve', author_name: ['Platão'], cover_i: 5, editions: { docs: [{ title: 'Da reserva', isbn: ['x', I2], publisher: ['Paulus'], language: ['por'] }] } }, { title: 'Só a obra', author_name: [] }] } }));
  assert.deepEqual([r[0].titulo, r[0].isbn, r[0].editora, r[0].idioma, r[1].titulo, r[1].isbn], ['Da reserva', I2, 'Paulus', 'Português', 'Só a obra', '']); assert.deepEqual(r.falhas, ['Google Books']);
  const nada = await B.buscarPorTitulo('algo', { fetch: erroDeRede });
  assert.deepEqual([...nada], []); assert.equal(nada.falhas.length, 2);
});

test('tema sugerido pelos assuntos, só entre os que a biblioteca tem', () => {
  const casos = { Philosophy: 'Filosofia', Religion: 'Teologia e espiritualidade', 'Body, Mind & Spirit': 'Teologia e espiritualidade', Cooking: 'Gastronomia e hospitalidade', 'Business & Economics': 'Gestão e negócios', 'Self-Help': 'Psicologia', Fiction: 'Literatura', Poetry: 'Literatura', 'Biography & Autobiography': 'Biografia', History: 'História', 'Political Science': 'Sociedade e política', 'Social Science': 'Sociedade e política', Science: 'Ciência e técnica', Art: 'Artes', Reference: 'Referência', 'Ficção brasileira': 'Literatura', 'História da filosofia': 'Filosofia', 'Administração de empresas': 'Gestão e negócios' };
  for (const [assunto, tema] of Object.entries(casos)) assert.equal(B.sugerirTema([assunto], TEMAS_INICIAIS), tema, assunto);
  assert.equal(B.sugerirTema(['Poetry'], ['Literatura', 'Poesia']), 'Poesia');
  assert.equal(B.sugerirTema(['Vinhos do Porto'], ['Gastronomia', 'Vinhos']), 'Vinhos');
  assert.equal(B.sugerirTema(['Philosophy'], ['Literatura']), '');
  assert.equal(B.sugerirTema(['Accessible book', 'Party games'], TEMAS_INICIAIS), '');
  assert.equal(B.sugerirTema([], TEMAS_INICIAIS), ''); assert.equal(B.sugerirTema(undefined, undefined), '');
});

/* ---------- cadastro: regras 1 a 6 ---------- */

test('regras 1 e 2: ISBN-10 vira 13, código ruim é recusado e o repetido não duplica', async () => {
  await D.abrir(D.bancoEmMemoria());
  const a = await A.cadastrarISBN('85-7522-860-9');
  assert.equal(a.livro.isbn, I1); assert.equal(a.novo, true); assert.equal(a.livro.buscar, true, 'guardado antes de qualquer busca');
  const b = await A.cadastrarISBN(I1);
  assert.equal(b.novo, false); assert.equal(b.livro.id, a.livro.id);
  const juntos = await Promise.all([A.cadastrarISBN(I2), A.cadastrarISBN(I2)]); // duas leituras no mesmo instante
  assert.deepEqual(juntos.map(x => x.novo), [true, false]);
  assert.equal(D.livros().length, 2);
  await assert.rejects(A.cadastrarISBN('9780140328722')); await assert.rejects(A.cadastrarISBN('7891000315507'));
});

test('regras 3 e 4: sem resposta o livro fica; a busca volta sozinha só para quem falhou por rede', async () => {
  await D.abrir(D.bancoEmMemoria());
  const conhecido = (await A.cadastrarISBN(I1)).livro, estranho = (await A.cadastrarISBN(I3)).livro;
  assert.equal((await A.buscarDados(conhecido.id, { fetch: erroDeRede, lerCor: semCor })).estado, 'semRede');
  assert.equal((await A.buscarDados(estranho.id, { ...redeFalsa(), lerCor: semCor })).estado, 'desconhecido');
  assert.equal(D.livros().length, 2); assert.ok(D.livros().every(l => l.buscar));

  const { fetch, pedidos } = redeFalsa({ brasil: url => (url.endsWith(I1) ? brasil({ title: 'Chegou', page_count: 200 }) : 404) });
  assert.deepEqual(await A.completarPendentes({ fetch, lerCor: semCor }), { completos: 1, faltam: 0, semRede: false });
  assert.ok(!pedidos.some(p => p.includes(I3)), 'não insiste no que as bases não conhecem');
  assert.equal(D.livro(conhecido.id).titulo, 'Chegou'); assert.equal(D.livro(conhecido.id).buscar, false);
  assert.equal(D.livro(conhecido.id).espessura, null, 'regra 5: estimativa não vira dado');
  const r = await A.completarPendentes({ todos: true, fetch, lerCor: semCor });
  assert.equal(r.faltam, 1); assert.ok(pedidos.some(p => p.includes(I3)), 'a pedido da pessoa, tenta de novo');
});

test('sem internet, para no primeiro livro em vez de insistir em todos', async () => {
  await D.abrir(D.bancoEmMemoria());
  await D.salvarVarios(Array.from({ length: 40 }, (_, i) => ({ isbn: '978' + String(100000000 + i) + digito('978' + String(100000000 + i)), buscar: true })));
  let n = 0;
  const r = await A.completarPendentes({ fetch: () => { n++; return erroDeRede(); }, lerCor: semCor });
  assert.equal(r.semRede, true); assert.equal(r.faltam, 40); assert.ok(n <= 18, 'fez ' + n + ' pedidos');
});

test('regras 5 e 6: a busca só preenche o que está vazio, mesmo se a pessoa escreveu durante a busca', async () => {
  await D.abrir(D.bancoEmMemoria());
  const { livro } = await A.cadastrarISBN(I1);
  let soltar; const espera = new Promise(ok => { soltar = ok; });
  const { fetch } = redeFalsa({ brasil: async () => { await espera; return brasil({ title: 'DA BASE', authors: ['Autor da Base'], page_count: 300, dimensions: { width: 14, height: 21, unit: 'CENTIMETER' }, subjects: ['Filosofia'] }); } });
  const busca = A.buscarDados(livro.id, { fetch, lerCor: async () => '#112233' });
  const escrita = B.emFila(() => D.salvarLivro({ id: livro.id, titulo: 'O meu título', altura: 33, cor: '#ffffff', corOrigem: 'manual' }));
  soltar(); await Promise.all([busca, escrita]);
  const l = D.livro(livro.id);
  assert.deepEqual([l.titulo, l.altura, l.cor, l.corOrigem], ['O meu título', 33, '#ffffff', 'manual']);
  assert.deepEqual([l.autores[0], l.largura, l.paginas, l.tema], ['Autor da Base', 14, 300, 'Filosofia']);
  assert.deepEqual(B.soVazios({ titulo: 'X', autores: [], paginas: null }, { titulo: 'Y', autores: ['Z'], paginas: 0, ano: null }), { autores: ['Z'], paginas: 0 });
});

test('cor da capa entra no cadastro, com a Open Library de reserva quando a capa não deixa ler', async () => {
  await D.abrir(D.bancoEmMemoria());
  const { livro } = await A.cadastrarISBN(I1), vistas = [];
  const lerCor = async u => { vistas.push(u); return u.includes('covers.openlibrary.org') ? '#214838' : null; };
  await A.buscarDados(livro.id, { ...redeFalsa({ brasil: brasil({ cover_url: 'http://exemplo.com/capa.jpg' }) }), lerCor });
  const l = D.livro(livro.id);
  assert.deepEqual([l.cor, l.corOrigem, l.capa], ['#214838', 'capa', 'https://exemplo.com/capa.jpg']); assert.equal(vistas.length, 2);
});

test('livro apagado durante a busca não volta', async () => {
  await D.abrir(D.bancoEmMemoria());
  const { livro } = await A.cadastrarISBN(I1);
  const busca = A.buscarDados(livro.id, { ...redeFalsa({ brasil: brasil({}) }), lerCor: semCor });
  await D.apagarLivro(livro.id);
  assert.equal((await busca).estado, 'sumiu'); assert.equal(D.livros().length, 0);
});

test('ler o livro que já estava na lista sem ISBN completa a anotação em vez de duplicar', async () => {
  await D.abrir(D.bancoEmMemoria());
  const nota = await D.salvarLivro({ titulo: 'Metanóia', autores: ['João Silva'], tema: 'Biografia', status: 'lido' });
  await D.salvarLivro({ titulo: 'Metanoia', autores: ['Outra Pessoa'] });
  const { livro } = await A.cadastrarISBN(I1);
  const r = await A.buscarDados(livro.id, { ...redeFalsa({ brasil: brasil({ title: 'METANOIA', authors: ['SILVA, JOÃO'], page_count: 90, subjects: ['Filosofia'] }) }), lerCor: semCor });
  assert.equal(r.estado, 'juntado'); assert.equal(D.livros().length, 2);
  const l = D.livro(nota.id);
  assert.deepEqual([l.isbn, l.titulo, l.tema, l.status, l.paginas, l.buscar], [I1, 'Metanóia', 'Biografia', 'lido', 90, false]);
});

/* ---------- importar.js ---------- */

const breve = l => [l.titulo, (l.autores || []).join('; ')];

test('lista: só ISBNs, de qualquer jeito', () => {
  const r = lerLista(`${I1}\n978-0-14-032872-1, 080442957X\n978 65 5532 028 2\n9780140328722\n7891000315507`);
  assert.deepEqual(r.livros.map(l => l.isbn), [I1, I2, '9780804429573', I3]);
  assert.deepEqual(r.ignoradas.map(i => i.linha), [4, 5]);
  assert.match(r.ignoradas[0].motivo, /não confere/); assert.match(r.ignoradas[1].motivo, /não é de livro/);
});

test('lista: título e autor nos vários formatos', () => {
  const casos = {
    'A República, Platão': ['A República', 'Platão'], 'Dom Casmurro - Machado de Assis': ['Dom Casmurro', 'Machado de Assis'],
    'O Hobbit; J.R.R. Tolkien': ['O Hobbit', 'J.R.R. Tolkien'], 'Ética a Nicômaco | Aristóteles': ['Ética a Nicômaco', 'Aristóteles'],
    'Platão: O Banquete': ['O Banquete', 'Platão'], 'Hannah Arendt: A condição humana': ['A condição humana', 'Hannah Arendt'],
    'Grande Sertão: Veredas': ['Grande Sertão: Veredas', ''], 'Grande Sertão: Veredas, João Guimarães Rosa': ['Grande Sertão: Veredas', 'João Guimarães Rosa'],
    'O leão, a feiticeira e o guarda-roupa, C. S. Lewis': ['O leão, a feiticeira e o guarda-roupa', 'C. S. Lewis'],
    'Memória, história, esquecimento': ['Memória, história, esquecimento', ''], 'Casa-grande & senzala, Freyre, Gilberto': ['Casa-grande & senzala', 'Gilberto Freyre'],
    'Mil platôs, Deleuze e Guattari': ['Mil platôs', 'Deleuze; Guattari'], '1984, George Orwell': ['1984', 'George Orwell'],
    '100 anos de solidão, Gabriel García Márquez': ['100 anos de solidão', 'Gabriel García Márquez'], 'O Capital (Karl Marx)': ['O Capital', 'Karl Marx'],
    'A República — Platão (tradução de Maria)': ['A República', 'Platão'],
  };
  for (const [linha, esperado] of Object.entries(casos)) assert.deepEqual(breve(lerLista(linha).livros[0]), esperado, linha);
  const r = lerLista('Setting the Table, Danny Meyer, 2006, 9780060742768').livros[0];
  assert.deepEqual([r.titulo, r.autores[0], r.ano, r.isbn], ['Setting the Table', 'Danny Meyer', 2006, '9780060742768']);
});

const NOTA = `---
tags: [livros]
---
# Minha biblioteca

Obras que tenho em casa.

## Filosofia (3)
- [[A República]] - Platão
- **Ética a Nicômaco**, Aristóteles
  - reler o livro VI
1. [[Notas/Ser e Tempo|Ser e tempo]] (Martin Heidegger) #filosofia

### Medieval
- [x] *Suma Teológica* de São Tomás de Aquino

## **Literatura**
* Dom Casmurro, Machado de Assis
* "Grande Sertão: Veredas", Guimarães Rosa
* Dom Casmurro, Machado de Assis`;

test('lista: nota do Obsidian com seções', () => {
  const r = lerLista(NOTA);
  assert.deepEqual(r.livros.map(l => [...breve(l), l.tema]), [
    ['A República', 'Platão', 'Filosofia'], ['Ética a Nicômaco', 'Aristóteles', 'Filosofia'], ['Ser e tempo', 'Martin Heidegger', 'Filosofia'],
    ['Suma Teológica', 'São Tomás de Aquino', 'Filosofia'], ['Dom Casmurro', 'Machado de Assis', 'Literatura'], ['Grande Sertão: Veredas', 'Guimarães Rosa', 'Literatura']]);
  assert.deepEqual(r.livros[3].assuntos, ['Medieval']);
  assert.deepEqual(r.ignoradas.map(i => i.linha), [1, 6, 11, 20], 'nada some sem explicação');
});

test('lista: seções sem # e lista recuada', () => {
  const temas = t => lerLista(t).livros.map(l => [l.titulo, l.tema]);
  const esperado = [['A República', 'Filosofia'], ['Dom Casmurro', 'Literatura']];
  assert.deepEqual(temas('**Filosofia**\n- A República, Platão\n\nLiteratura:\n- Dom Casmurro, Machado de Assis'), esperado);
  assert.deepEqual(temas('- Filosofia\n  - A República, Platão\n- Literatura\n  - Dom Casmurro, Machado de Assis'), esperado);
  assert.deepEqual(temas('Filosofia\nA República, Platão\n\nLiteratura\nDom Casmurro, Machado de Assis'), esperado);
  assert.deepEqual(temas('## Filosofia\n| Título | Autor |\n|---|---|\n| [[A República]] | Platão |\n\n## Literatura\n| Título | Autor |\n|---|---|\n| Dom Casmurro | Machado de Assis |'), esperado);
});

test('lista: a terceira coluna com o nome de um tema da biblioteca vira o tema', () => {
  const ler = t => lerLista(t, { temas: ['Filosofia', 'Gestão e negócios'] }).livros.map(l => [l.titulo, l.autores?.join(), l.tema]);
  assert.deepEqual(ler('A República; Platão; filosofia\nO gestor eficaz, Peter Drucker, Gestao e negocios'), [['A República', 'Platão', 'Filosofia'], ['O gestor eficaz', 'Peter Drucker', 'Gestão e negócios']]);
  assert.deepEqual(ler('Introdução, Filosofia').map(x => x[2]), [undefined], 'com duas partes, pode ser o título'); assert.equal(lerLista('A República; Platão; Filosofia').livros[0].tema, undefined, 'sem os temas, continua como era');
});
test('lista: "Autor - Título" é reconhecida pelo autor que se repete', () => {
  const r = lerLista('Platão - A República\nPlatão - Fédon\nMachado de Assis - Dom Casmurro\nMachado de Assis - Quincas Borba');
  assert.deepEqual(r.livros.map(breve), [['A República', 'Platão'], ['Fédon', 'Platão'], ['Dom Casmurro', 'Machado de Assis'], ['Quincas Borba', 'Machado de Assis']]);
});

test('lista: CSV e TSV com cabeçalho, aspas e ponto e vírgula', () => {
  const r = lerLista(`Título;Autor;ISBN;Categoria;Status;Páginas;Altura (cm);Largura;Espessura;Cor;Trilha
"O nome; da ""rosa""";"Eco, Umberto";${I2};Literatura;Lido;592;22,5;15;3,2;vermelho;Medievo
Só título;Gilles Deleuze, Félix Guattari;9780140328722;;Quero ler;;210;140;22;#A3173A;
;;;;;200;;;;;`);
  assert.deepEqual(r.livros[0], { titulo: 'O nome; da "rosa"', autores: ['Umberto Eco'], isbn: I2, tema: 'Literatura', status: 'lido', paginas: 592, altura: 22.5, largura: 15, espessura: 3.2, cor: CORES_COMUNS[0].cor, corOrigem: 'manual', trilha: 'Medievo' });
  assert.deepEqual([r.livros[1].autores.length, r.livros[1].status, r.livros[1].altura, r.livros[1].espessura, r.livros[1].cor], [2, 'quero', 21, 2.2, '#a3173a']);
  assert.deepEqual(r.ignoradas.map(i => i.linha), [3, 4]); assert.match(r.ignoradas[0].motivo, /entrou sem ele/);
  assert.deepEqual(breve(lerLista('title\tauthor\nEmma\tJane Austen').livros[0]), ['Emma', 'Jane Austen']);
  assert.deepEqual(lerLista('').livros, []); assert.deepEqual(lerLista(null).livros, []);
});

test('regra 13: texto importado continua texto', async () => {
  const t = '<img src=x onerror=alert(1)>';
  assert.equal(lerLista(t + ', Fulano').livros[0].titulo, t);
  assert.equal(lerLista(`titulo,capa\nX,javascript:alert(1)`).livros[0].capa, undefined);
});

test('lista cadastrada: tema da seção, tema novo e livro que já existe', async () => {
  await D.abrir(D.bancoEmMemoria());
  await D.salvarLivro({ titulo: 'Dom Casmurro', autores: ['Machado de Assis'] });
  await D.salvarLivro({ titulo: 'Tenho', isbn: I2 });
  const lidos = lerLista(`## filosofia\n- Fédon, Platão\n\n## Teologia\n- Confissões, Santo Agostinho\n\n## Vinhos\n- ${I1}\n- ${I2}\n- Dom Casmurro, Machado de Assis`).livros;
  const { novos, repetidos } = A.conferirLista(lidos, D.livros());
  assert.equal(novos.length, 3); assert.equal(repetidos.length, 2);
  const salvos = await A.cadastrarLista(novos, { Teologia: 'Teologia e espiritualidade' });
  assert.deepEqual(salvos.map(l => [l.tema, l.buscar]), [['Filosofia', false], ['Teologia e espiritualidade', false], ['Vinhos', true]]);
  assert.deepEqual(D.biblioteca().temas, [...TEMAS_INICIAIS, 'Vinhos']);
});

test('regra 22: lista com trilha vira passos, inclusive com livro que já existia; repetir não duplica e desfazer tira', async () => {
  await D.abrir(D.bancoEmMemoria());
  await D.salvarLivro({ titulo: 'Fédon', autores: ['Platão'] });
  const lidos = lerLista('Título;Autor;Trilha;Ordem na trilha\nRepública;Platão;Alma;2\nFédon;Platão;Alma;1\nConfissões;Santo Agostinho;;').livros;
  const por = async () => { const { novos, repetidos } = A.conferirLista(lidos, D.livros()); return A.porNasTrilhas(novos, novos.length ? await A.cadastrarLista(novos, {}) : [], repetidos); };
  const r = await por();
  assert.equal(r.passos, 2); assert.deepEqual(D.trilhas().map(t => [t.nome, t.passos.map(p => p.titulo)]), [['Alma', ['Fédon', 'República']]]);
  assert.equal((await por()).passos, 0);
  await r.desfazer(); assert.equal(D.trilhas().length, 0); assert.equal(D.livros().length, 3);
});

/* ---------- cor.js ---------- */

const pintar = (...partes) => new Uint8ClampedArray(partes.flatMap(([n, r, g, b, a = 255]) => Array(n).fill([r, g, b, a]).flat()));
const tom = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), M = Math.max(r, g, b), m = Math.min(r, g, b); return M - m < 24 ? (M > 200 ? 'branco' : M < 60 ? 'preto' : 'cinza') : M === r ? (g > 120 && b < 100 ? 'amarelo' : 'vermelho') : M === g ? 'verde' : 'azul'; };

test('cor dominante é a que a pessoa diria', () => {
  const V = [200, 30, 40], A = [30, 60, 160], B1 = [255, 255, 255], P = [5, 5, 5];
  assert.equal(tom(corDominante(pintar([25, ...V], [75, ...B1]))), 'vermelho');
  assert.equal(tom(corDominante(pintar([25, ...A], [75, ...P]))), 'azul');
  assert.equal(tom(corDominante(pintar([4, ...V], [96, ...B1]))), 'branco');
  assert.equal(tom(corDominante(pintar([5, ...V], [95, ...P]))), 'preto');
  assert.equal(tom(corDominante(pintar([100, 128, 128, 128]))), 'cinza');
  assert.equal(tom(corDominante(pintar([90, 0, 200, 0, 0], [10, ...V]))), 'vermelho', 'transparente não conta');
  assert.equal(tom(corDominante(pintar([50, 227, 179, 47], [30, ...V], [20, ...B1]))), 'amarelo');
  assert.equal(corDominante(new Uint8ClampedArray(0)), null);
  assert.match(corDominante(pintar([1, 1, 2, 3])), /^#[0-9a-f]{6}$/);
});

/* ---------- leitor.js ---------- */

function digito(doze) { return String((10 - ([...doze].reduce((t, c, i) => t + +c * (i % 2 ? 3 : 1), 0) % 10)) % 10); }

/** Desenha um EAN-13 em etiqueta branca sobre capa colorida, com granulado e inclinação. */
function etiqueta(codigo, { modulo = 4, capa = [120, 40, 35], inclina = 0, virado = false, folga = 60, tinta = 20 } = {}) {
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
  const P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'][+codigo[0]];
  const R = s => [...s].map(c => 1 - c).join(''), G = s => [...R(s)].reverse().join('');
  let barras = '101' + [...codigo.slice(1, 7)].map((d, i) => (P[i] === 'L' ? L[d] : G(L[d]))).join('') + '01010' + [...codigo.slice(7)].map(d => R(L[d])).join('') + '101';
  if (virado) barras = [...barras].reverse().join('');
  const width = Math.round((95 + 22) * modulo) + folga * 2, height = 120, data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const m = (x - folga - y * inclina) / modulo - 11, p = (y * width + x) * 4, ruido = Math.sin(x * 12.9898 + y * 78.233) * 8;
    const cor = m < -11 || m > 106 ? capa : barras[Math.floor(m)] === '1' ? [tinta, tinta, tinta] : [240, 240, 236];
    for (let k = 0; k < 3; k++) data[p + k] = cor[k] + ruido;
    data[p + 3] = 255;
  }
  return { data, width, height };
}

test('leitor: decodifica EAN-13 em contracapa colorida, inclinado e de cabeça para baixo', () => {
  for (const c of [I1, I2, I3, '7891000315507', '9791234567896']) assert.equal(lerEAN13(etiqueta(c)), c);
  assert.equal(lerEAN13(etiqueta(I1, { capa: [15, 15, 18] })), I1); assert.equal(lerEAN13(etiqueta(I1, { capa: [235, 230, 220] })), I1);
  assert.equal(lerEAN13(etiqueta(I1, { modulo: 2.1, inclina: .1 })), I1); assert.equal(lerEAN13(etiqueta(I1, { virado: true })), I1);
  assert.equal(lerEAN13(etiqueta(I1, { tinta: 130 })), I1, 'impressão clara');
  assert.equal(lerEAN13(etiqueta('9780140328722')), null, 'dígito errado');
  assert.equal(lerEAN13({ data: new Uint8ClampedArray(400 * 60 * 4).fill(200), width: 400, height: 60 }), null);
});

test('leitor: um cadastro por livro, sem repetir enquanto o código está no quadro (regra 1)', () => {
  const f = criarFiltro();
  assert.deepEqual(f(I1, 0), { tipo: 'livro', isbn: I1 });
  for (let t = 100; t <= 6000; t += 100) assert.equal(f(I1, t), null);
  assert.deepEqual(f(I2, 6100), { tipo: 'livro', isbn: I2 });
  assert.equal(f(I1, 6200), null, 'dois livros no quadro não ficam se alternando');
  assert.equal(f(I1, 9000).tipo, 'livro', 'saiu do quadro e voltou');
  f.esquecer(I1); assert.equal(f(I1, 9100).tipo, 'livro');
  assert.equal(f('9788575228600', 9200), null, 'leitura torta de ISBN não avisa nem cadastra');
});

test('leitor: código que não é de livro avisa no máximo a cada 3 segundos', () => {
  const f = criarFiltro(), avisos = [];
  for (let t = 0; t <= 7000; t += 250) if (f('7891000315507', t)?.tipo === 'estranho') avisos.push(t);
  assert.deepEqual(avisos, [0, 3000, 6000]);
});

test('leitor: cada erro diz o que fazer', () => {
  const e = 'Error getting userMedia, error = NotAllowedError: Permission denied';
  assert.match(explicarErro(e), /permissões/); assert.match(explicarErro(e, { iphone: true }), /Ajustes/);
  assert.match(explicarErro(new DOMException('x', 'NotFoundError')), /Nenhuma câmera/);
  assert.match(explicarErro('NotReadableError: Could not start video source'), /Outro aplicativo/);
  assert.match(explicarErro('', { seguro: false }), /https/);
});
