import test from 'node:test';
import assert from 'node:assert/strict';
import { novoLivro } from '../js/modelo.js';
import { criarGoogle } from './planilha-simulada.js';

const BIB = { nome: 'A do primeiro', temas: ['Filosofia'], trilhas: [], epocas: {}, moveis: [{ id: 'm1', nome: 'Sala', largura: 80, prateleiras: [{ altura: 30 }, { altura: 30 }] }], alteradoEm: 1000 };

function pronto() {
  const g = criarGoogle();
  const { id, chave } = g.chamar('configurar');
  const pedir = (o = {}) => g.pedir({ acao: 'sincronizar', chave, desde: 0, livros: [], biblioteca: null, ...o });
  return { g, id, chave, pedir };
}
const livro = (id, d = {}) => novoLivro({ id, titulo: 'Livro ' + id, criadoEm: 1, alteradoEm: 100, ...d });

test('configurar cria as abas e guarda só o resumo da chave', () => {
  const { g, id, chave } = pronto();
  assert.match(chave, /^[0-9a-f]{64}$/);
  const [b] = g.aba('Bibliotecas').ler();
  assert.equal(b.id, id);
  assert.match(b['resumo da chave'], /^[0-9a-f]{32}:[0-9a-f]{64}$/);
  assert.ok(!JSON.stringify([...g.aba('Bibliotecas').celulas.values()]).includes(chave));
  assert.equal(g.estado.registro.filter(r => r.includes(chave)).length, 1);
  assert.equal(g.aba('Livros').soAvisa, true);
  assert.equal(g.chamar('configurar'), null, 'executar de novo não cria outra');
  assert.equal(g.aba('Bibliotecas').ler().length, 1);
});

test('sem a chave certa o servidor não diz nada', () => {
  const { g, chave } = pronto();
  for (const c of [undefined, '', 'x', chave.slice(1), chave + '0', { toString: 1 }, 'a'.repeat(64)]) {
    assert.deepEqual(g.pedir({ acao: 'sincronizar', chave: c, desde: 0 }), { ok: false, erro: 'CHAVE_INVALIDA' });
  }
  assert.deepEqual(g.pedir({ acao: 'listar', chave: 'errada' }), { ok: false, erro: 'CHAVE_INVALIDA' });
  assert.deepEqual(g.pedir({ acao: 'listar', chave }), { ok: false, erro: 'ACAO_DESCONHECIDA' });
  assert.equal(g.visitar(), 'Servidor do Atrium no ar.');
});

test('pedido torto não derruba nem grava', () => {
  const { g, chave, pedir } = pronto();
  for (const corpo of ['', '{', 'null', '[]', '"oi"']) assert.equal(JSON.parse(g.postar(corpo)).ok, false);
  assert.equal(JSON.parse(g.postar('x'.repeat(3000001))).erro, 'PEDIDO_GRANDE');
  assert.equal(pedir({ livros: 'oi' }).erro, 'PEDIDO_INVALIDO');
  assert.equal(pedir({ livros: Array(501).fill({}) }).erro, 'PEDIDO_GRANDE');
  assert.equal(JSON.parse(g.postar(JSON.stringify({ chave, acao: 'sincronizar' }))).ok, true);
  assert.equal(criarGoogle().pedir({ acao: 'sincronizar', chave }).erro, 'NAO_CONFIGURADO');
  assert.equal(g.aba('Livros').ler().length, 0);
});

test('cada chave abre só a sua biblioteca', () => {
  const { g, pedir } = pronto();
  const outra = g.chamar('criarBiblioteca', 'Da Lara');
  pedir({ livros: [livro('x', { titulo: 'Meu' })] });
  const r = g.pedir({ acao: 'sincronizar', chave: outra.chave, desde: 0, livros: [livro('x', { titulo: 'Dela', bibliotecaId: 'forjada' })] });
  assert.equal(r.biblioteca.nome, 'Da Lara');
  assert.deepEqual(r.livros, []);
  assert.equal(pedir().livros[0].titulo, 'Meu');
  assert.deepEqual(g.aba('Livros').ler().map(l => [l['Título'], l.biblioteca === outra.id]), [['Meu', false], ['Dela', true]]);
});

test('trocarChave desliga a antiga', () => {
  const { g, chave, pedir } = pronto();
  const nova = g.chamar('trocarChave');
  assert.notEqual(nova.chave, chave);
  assert.equal(pedir().erro, 'CHAVE_INVALIDA');
  assert.equal(pedir({ chave: nova.chave }).ok, true);
  g.chamar('criarBiblioteca', 'Outra');
  assert.throws(() => g.chamar('trocarChave'), /Diga qual biblioteca/);
  assert.equal(g.chamar('trocarChave', 'Outra').nome, 'Outra');
});

test('regra 11: vale o alteradoEm maior, e livro apagado é entregue como apagado', () => {
  const { pedir } = pronto();
  pedir({ livros: [livro('a', { titulo: 'Primeiro', alteradoEm: 100 })] });
  const perdeu = pedir({ livros: [livro('a', { titulo: 'Velho', alteradoEm: 99 })], desde: 1e9 });
  assert.equal(perdeu.livros[0].titulo, 'Primeiro', 'quem perdeu recebe a versão que ficou, mesmo que já tivesse passado por ela');
  assert.equal(pedir().livros[0].titulo, 'Primeiro');
  pedir({ livros: [livro('a', { titulo: 'Novo', alteradoEm: 101 })] });
  assert.equal(pedir().livros[0].titulo, 'Novo');
  pedir({ livros: [livro('a', { titulo: 'Novo', alteradoEm: 102, apagado: true })] });
  const [l] = pedir().livros;
  assert.equal(l.apagado, true); assert.equal(l.alteradoEm, 102);
});

test('empate mantém o do servidor e leva a versão dele a todos', () => {
  const { pedir } = pronto();
  const r1 = pedir({ livros: [livro('a', { titulo: 'Do servidor' })] });
  const r2 = pedir({ desde: r1.carimbo, livros: [livro('a', { titulo: 'Outro' })] });
  assert.equal(r2.livros[0].titulo, 'Do servidor');
  assert.equal(r2.livros[0].alteradoEm, 101, 'um acima, para o aparelho que empatou aceitar');
  assert.equal(pedir({ desde: r1.carimbo }).livros.length, 1, 'os outros aparelhos também recebem');
});

test('o mesmo pedido repetido não grava de novo nem mexe no carimbo', () => {
  const { g, pedir } = pronto();
  const lote = [livro('a'), livro('b', { autores: ['Um', 'Dois'], assuntos: ['x'] })];
  const r1 = pedir({ livros: lote });
  assert.deepEqual(r1.livros, [], 'não devolve o que acabou de receber');
  const antes = g.estado.gravacoes;
  const r2 = pedir({ livros: lote });
  assert.equal(r2.carimbo, r1.carimbo);
  assert.equal(g.estado.gravacoes, antes);
  assert.equal(g.aba('Livros').ler().length, 2);
});

test('carimbo é do servidor: relógio errado em um aparelho não esconde a mudança', () => {
  const { pedir } = pronto();
  const r1 = pedir({ livros: [livro('a', { alteradoEm: 9e12 })] });
  pedir({ livros: [livro('b', { alteradoEm: 5 })] });
  const r3 = pedir({ desde: r1.carimbo });
  assert.deepEqual(r3.livros.map(l => l.id), ['b']);
  assert.deepEqual(pedir({ desde: r3.carimbo }).livros, []);
  assert.equal(pedir({ desde: r3.carimbo }).carimbo, r3.carimbo);
});

test('carimbo não volta atrás quando as propriedades somem (planilha copiada)', () => {
  const { g, pedir } = pronto();
  const r1 = pedir({ livros: [livro('a'), livro('b')] });
  g.propriedades.delete('carimbo');
  assert.ok(pedir({ livros: [livro('c')] }).carimbo > r1.carimbo);
});

test('biblioteca: primeira gravação, versão maior, empate e aparelho que ainda não baixou', () => {
  const { g, id, pedir } = pronto();
  const vazia = pedir().biblioteca;
  assert.deepEqual(vazia, { nome: 'Minha biblioteca', id, alteradoEm: 0 });
  const deFora = pedir({ biblioteca: { ...BIB, id: 'outro-aparelho', alteradoEm: 9e12 } });
  assert.equal(deFora.biblioteca.temas, undefined, 'id diferente não grava nada');
  assert.equal(pedir({ biblioteca: { ...BIB, id } }).biblioteca, null);
  assert.deepEqual(pedir().biblioteca, { ...BIB, id });
  assert.equal(g.aba('Bibliotecas').ler()[0].nome, 'A do primeiro');
  assert.deepEqual(pedir({ desde: 1e9, biblioteca: { ...BIB, id, temas: ['Velho'], alteradoEm: 999 } }).biblioteca.temas, ['Filosofia']);
  const empate = pedir({ biblioteca: { ...BIB, id, temas: ['Empate'] } }).biblioteca;
  assert.deepEqual([empate.temas, empate.alteradoEm], [['Filosofia'], 1001]);
});

test('aba Livros legível: status, medidas, ISBN como texto e local por extenso', () => {
  const { g, id, pedir } = pronto();
  pedir({ biblioteca: { ...BIB, id }, livros: [livro('a', {
    titulo: '1984', autores: ['George Orwell'], tema: 'Literatura', status: 'lido', isbn: '9788535914849', altura: 21, espessura: 2.4,
    cor: '#aa1122', ano: 2009, paginas: 416, local: { movelId: 'm1', prateleira: 1, posicao: 3 },
  }), livro('1e5', { titulo: '10/12' })] });
  const [a, b] = g.aba('Livros').ler();
  assert.equal(a['Título'], '1984'); assert.equal(a.ISBN, '9788535914849'); assert.equal(typeof a.ISBN, 'string');
  assert.equal(a.Status, 'Lido'); assert.equal(a['Espessura (cm)'], 2.4); assert.equal(a.Ano, 2009); assert.equal(a.Local, 'Sala, prateleira 2');
  assert.equal(b['Título'], '10/12'); assert.equal(b.id, '1e5'); assert.equal(b.Local, '');
  g.aba('Livros').formatos.clear();        // alguém mudou o formato das colunas, ou a aba passou do tamanho inicial
  pedir({ livros: [livro('c', { titulo: '1984', isbn: '9788535914849' })] });
  assert.deepEqual([g.aba('Livros').ler()[2].ISBN, g.aba('Livros').ler()[2]['Título']], ['9788535914849', '1984']);
  pedir({ biblioteca: { ...BIB, id, moveis: [{ ...BIB.moveis[0], nome: 'Quarto' }], alteradoEm: 2000 } });
  assert.equal(g.aba('Livros').ler()[0].Local, 'Quarto, prateleira 2', 'móvel com nome novo atualiza a coluna');
});

test('regra 13: texto que parece fórmula fica texto, e volta igual para o app', () => {
  const { g, id, pedir } = pronto();
  const maus = ['=IMPORTXML("http://x")', '+1+1', '-2+3', '@SUM(A1)', '\t=1', '=HYPERLINK("a";"b")'];
  pedir({ livros: maus.map((t, i) => ({ ...livro('m' + i), titulo: t, tema: t, editora: t, autores: [t], trilha: t, isbn: t, cor: t })) });
  pedir({ biblioteca: { ...BIB, id, nome: '=1+1', moveis: [{ id: 'm', nome: '=2' }] }, livros: [{ ...livro('=id'), local: { movelId: 'm', prateleira: 0 } }] });
  assert.equal(g.aba('Livros').formulas(), 0);
  assert.equal(g.aba('Bibliotecas').formulas(), 0);
  assert.equal(g.aba('Livros').ler()[0]['Título'], maus[0]);
  assert.deepEqual(pedir().livros.slice(0, 6).map(l => l.titulo), maus);
  assert.equal(pedir().livros[6].id, '=id');
});

test('livro grande demais para a célula é recusado sozinho', () => {
  const { g, pedir } = pronto();
  const r = pedir({ livros: [livro('ok'), livro('grande', { notas: 'x'.repeat(50000) }), { titulo: 'sem id' }, null] });
  assert.equal(r.ok, true);
  assert.deepEqual(r.recusados, [{ id: 'grande', motivo: 'GRANDE' }, { id: '', motivo: 'INVALIDO' }, { id: '', motivo: 'INVALIDO' }]);
  assert.deepEqual(g.aba('Livros').ler().map(l => l.id), ['ok']);
});

test('trava ocupada responde OCUPADO e não grava', () => {
  const { g, pedir } = pronto();
  g.estado.ocupado = true;
  assert.deepEqual(pedir({ livros: [livro('a')] }), { ok: false, erro: 'OCUPADO' });
  g.estado.ocupado = false;
  assert.equal(pedir({ livros: [livro('a')] }).ok, true);
  assert.equal(g.estado.travado, false);
});

test('2000 livros: tudo chega em páginas, com poucas idas à planilha', () => {
  const { g, pedir } = pronto();
  const todos = Array.from({ length: 2000 }, (_, i) => livro('n' + i, { notas: 'x'.repeat(300) }));
  for (let i = 0; i < 2000; i += 500) {
    const antes = g.estado.gravacoes;
    assert.equal(pedir({ livros: todos.slice(i, i + 500), desde: 1e9 }).ok, true);
    assert.equal(g.estado.gravacoes - antes, 1, 'um bloco por pedido');
  }
  const vistos = new Set(); let desde = 0, paginas = 0, r;
  do { r = pedir({ desde }); r.livros.forEach(l => { assert.ok(!vistos.has(l.id)); vistos.add(l.id); }); assert.ok(r.carimbo > desde); desde = r.carimbo; paginas++; } while (r.mais);
  assert.equal(vistos.size, 2000); assert.equal(paginas, 5);

  // 200 livros espalhados: ainda assim poucas chamadas, e os vizinhos ficam intactos
  const antes = { ...g.estado };
  const mudados = todos.filter((_, i) => i % 10 === 0).map(l => ({ ...l, titulo: '=mudou', alteradoEm: 200 }));
  assert.equal(pedir({ desde, livros: mudados }).ok, true);
  assert.ok(g.estado.gravacoes - antes.gravacoes <= 2 && g.estado.leituras - antes.leituras <= 8);
  const linhas = g.aba('Livros').ler();
  assert.equal(linhas.length, 2000); assert.equal(linhas[0]['Título'], '=mudou'); assert.equal(linhas[1]['Título'], 'Livro n1');
  assert.equal(g.aba('Livros').formulas(), 0);
  assert.equal(pedir({ desde }).livros.length, 200);
});

test('página com livros pesados para antes do limite de tamanho', () => {
  const { pedir } = pronto();
  for (let k = 0; k < 2; k++) pedir({ livros: Array.from({ length: 50 }, (_, i) => livro(`p${k}-${i}`, { notas: 'x'.repeat(40000) })) });
  const r = pedir();
  assert.ok(r.mais && r.livros.length < 60 && r.livros.length > 40);
  let n = r.livros.length, p = r;
  while (p.mais) { p = pedir({ desde: p.carimbo }); n += p.livros.length; }
  assert.equal(n, 100);
});

test('menu: link de conexão, com endereços pedidos uma vez e conta de empresa', () => {
  const { g, chave } = pronto();
  g.chamar('onOpen');
  assert.deepEqual(g.estado.menu.itens.map(i => i[0]), ['Link de conexão', 'Trocar a chave', 'Criar outra biblioteca', 'Mudar os endereços guardados', 'Configurar']);
  for (const [, f] of g.estado.menu.itens) assert.ok(g.temFuncao(f), f);
  g.estado.respostas = ['https://exemplo.com/exec'];
  g.chamar('menuLink');
  assert.equal(g.estado.janelas.length, 0, 'endereço errado não gera link');
  g.estado.respostas = ['https://script.google.com/a/macros/empresa.com.br/s/AKfy_c-1/exec', 'https://fulano.github.io/estante/#ajustes'];
  g.chamar('menuLink');
  const link = /https:\/\/fulano\.github\.io\/estante\/#ajustes\?conectar=([\w-]+)/.exec(g.estado.janelas[0].html);
  const dados = JSON.parse(Buffer.from(link[1], 'base64url'));
  assert.equal(dados.url, 'https://script.google.com/macros/s/AKfy_c-1/exec');
  assert.notEqual(dados.chave, chave);
  assert.equal(g.pedir({ acao: 'sincronizar', chave: dados.chave, biblioteca: { ...BIB, id: g.aba('Bibliotecas').ler()[0].id } }).ok, true);
  g.chamar('menuLink');
  assert.equal(g.estado.janelas.length, 1, 'biblioteca em uso: explica, não troca a chave sozinho');
  assert.equal(g.pedir({ acao: 'sincronizar', chave: dados.chave }).ok, true);
  g.chamar('menuTrocarChave');
  assert.equal(g.estado.janelas.length, 2);
  assert.equal(g.pedir({ acao: 'sincronizar', chave: dados.chave }).erro, 'CHAVE_INVALIDA');
  g.estado.respostas = ['<b>"Lara"</b>'];
  g.chamar('menuCriarBiblioteca');
  assert.ok(!g.estado.janelas[2].html.includes('<b>"Lara"'));
});
