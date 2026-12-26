import test from 'node:test';
import assert from 'node:assert/strict';
import { novoLivro, medidasDe, TEMAS_INICIAIS } from '../js/modelo.js';
import { CRITERIOS, ordenar, agrupar, faixaDaCor, tituloParaOrdenar } from '../js/ordenar.js';
import { anoDoAutor, anoDoLivro, AUTORES_CONHECIDOS } from '../js/epocas.js';
import { planejar, oQueFalta, locaisDoPlano, descreverLocal } from '../js/arrumar.js';

const bib = { temas: ['Filosofia', 'Literatura', 'Artes'], trilhas: [], moveis: [], epocas: {} };
let n = 0;
const L = d => novoLivro({ id: 'l' + ++n, titulo: 'Livro ' + n, criadoEm: 1e12 + n, ...d });
const titulos = ls => ls.map(l => l.titulo);
const rotulos = gs => gs.map(g => g.rotulo);

/* sorteio repetível, para uma falha poder ser refeita */
function sorteio(semente) {
  let s = semente;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function livrosAoAcaso(r, quantos) {
  const de = (...v) => v[Math.floor(r() * v.length)];
  return Array.from({ length: quantos }, () => L({
    titulo: r() < 0.05 ? '' : de('O', 'A', 'Os', 'Um') + ' ' + de('Banquete', 'Árvore', 'Zelo', '1984', 'Íon', 'Ética') + ' ' + Math.floor(r() * 9),
    autores: r() < 0.1 ? [] : [de('Platão', 'Santo Agostinho', 'Machado de Assis', 'Fulano de Tal', 'Søren Kierkegaard', 'Clarice Lispector')],
    tema: r() < 0.2 ? '' : de('Filosofia', 'Literatura', 'Artes', 'Tema de fora'),
    altura: r() < 0.25 ? null : Math.round((12 + r() * 24) * 10) / 10,
    espessura: r() < 0.25 ? null : Math.round((0.4 + r() * 6) * 100) / 100,
    paginas: r() < 0.5 ? null : Math.floor(40 + r() * 900),
    cor: r() < 0.2 ? null : '#' + Math.floor(r() * 0xffffff).toString(16).padStart(6, '0'),
    status: de('', 'quero', 'lendo', 'lido'), uso: de(0, 1, 2, 3),
    trilha: de('', '', 'Tomismo', 'Estoicos'), trilhaOrdem: de(null, 1, 2, 3),
  }));
}

test('regra 5: arrumar usa a medida informada e só estima a que falta', () => {
  const movel = [{ id: 'm', nome: 'M', largura: 10, prateleiras: [{ altura: 30 }] }];
  const medido = L({ espessura: 4, paginas: 100, altura: 25 }), estimado = L({ paginas: 300 });
  const plano = planejar([medido, estimado], movel, { folga: 0 });
  assert.equal(plano.prateleiras[0].ocupado, 4 + medidasDe(estimado).espessura);
  assert.deepEqual(medidasDe(medido).estimadas, ['largura']);
  // ordenar por tamanho não trata estimativa como medida
  assert.deepEqual(rotulos(agrupar([estimado, medido], ['tamanho', 'titulo'], bib)), ['Grandes, acima de 23 cm', 'Sem medida informada']);
});

test('regra 7: sem o dado vai para um grupo final com nome claro, em todos os critérios', () => {
  const nomes = {
    conteudo: 'Sem tema informado', tamanho: 'Sem medida informada', cor: 'Sem cor informada', trilha: 'Sem trilha de leitura',
    status: 'Sem status informado', uso: 'Sem uso informado', epoca: 'Sem época conhecida', autor: 'Sem autor informado', titulo: 'Sem título informado',
  };
  const vazio = L({ titulo: '' });
  const cheio = L({ titulo: 'Zelo', tema: 'Artes', altura: 20, cor: '#ffffff', trilha: 'Z', status: 'lido', uso: 1, autores: ['Zygmunt Bauman'] });
  for (const [id, nome] of Object.entries(nomes)) {
    const g = agrupar([vazio, cheio], [id, 'titulo'], bib);
    assert.equal(g.length, 2, id);
    assert.equal(g[1].rotulo, nome);
    assert.deepEqual(g[1].livros.map(l => l.id), [vazio.id]);
  }
});

test('regra 7: nenhum livro some nem se repete, e agrupar segue a ordem de ordenar', () => {
  const r = sorteio(7);
  const ls = livrosAoAcaso(r, 200), antes = JSON.stringify(ls);
  for (const { id: p } of CRITERIOS) for (const { id: s } of CRITERIOS) {
    const o = ordenar(ls, [p, s], bib).map(l => l.id), gs = agrupar(ls, [p, s], bib);
    assert.equal(new Set(o).size, ls.length, p + ' ' + s);
    assert.deepEqual(gs.flatMap(g => g.livros.map(l => l.id)), o, p + ' ' + s);
    assert.equal(new Set(gs.map(g => g.id)).size, gs.length, 'grupo partido em ' + p + ' ' + s);
    assert.ok(gs.every(g => g.rotulo && g.livros.length));
  }
  assert.equal(JSON.stringify(ls), antes, 'a lista recebida não muda');
});

test('regra 8: conteúdo com tamanho dentro', () => {
  const ls = [
    L({ titulo: 'arte', tema: 'Artes', altura: 30 }), L({ titulo: 'lit baixo', tema: 'Literatura', altura: 18 }),
    L({ titulo: 'fil sem medida', tema: 'Filosofia' }), L({ titulo: 'fil baixo', tema: 'filosofia', altura: 17.9 }),
    L({ titulo: 'fil alto', tema: 'Filosofia', altura: 24 }), L({ titulo: 'lit alto', tema: 'Literatura', altura: 21 }),
    L({ titulo: 'fil medio', tema: 'Filosofia', altura: 23 }), L({ titulo: 'fora', tema: 'Botânica', altura: 40 }), L({ titulo: 'sem tema', altura: 40 }),
  ];
  assert.deepEqual(titulos(ordenar(ls, ['conteudo', 'tamanho'], bib)),
    ['fil alto', 'fil medio', 'fil baixo', 'fil sem medida', 'lit alto', 'lit baixo', 'arte', 'fora', 'sem tema']);
  assert.deepEqual(rotulos(agrupar(ls, ['conteudo', 'tamanho'], bib)), ['Filosofia', 'Literatura', 'Artes', 'Botânica', 'Sem tema informado']);
  assert.deepEqual(rotulos(agrupar(ls, ['conteudo', 'tamanho'], { ...bib, temas: ['Artes', 'Filosofia'] })).slice(0, 2), ['Artes', 'Filosofia']);
});

test('tamanho: três faixas, com o segundo critério mandando dentro', () => {
  const ls = [L({ titulo: 'a', altura: 24, tema: 'Literatura' }), L({ titulo: 'b', altura: 35, tema: 'Literatura' }), L({ titulo: 'c', altura: 23.1, tema: 'Filosofia' }),
    L({ titulo: 'd', altura: 23 }), L({ titulo: 'e', altura: 18 }), L({ titulo: 'f' })];
  const g = agrupar(ls, ['tamanho', 'conteudo'], bib);
  assert.deepEqual(rotulos(g), ['Grandes, acima de 23 cm', 'Médios, de 18 a 23 cm', 'Pequenos, até 18 cm', 'Sem medida informada']);
  assert.deepEqual(titulos(g[0].livros), ['c', 'b', 'a']);
});

test('regra 9: cor na ordem do arco-íris, com pretos, cinzas e brancos depois', () => {
  const cores = ['#ffffff', '#808080', '#111111', '#ff69b4', '#6a0dad', '#1d4e89', '#2d6a4f', '#ffd60a', '#f77f00', '#c1121f'];
  const ls = [L({ titulo: 'sem' }), ...cores.map(cor => L({ titulo: cor, cor }))];
  assert.deepEqual(titulos(ordenar(ls, ['cor', 'titulo'], bib)), [...cores].reverse().concat('sem'));
  assert.deepEqual(rotulos(agrupar(ls, ['cor', 'titulo'], bib)),
    ['Vermelhos', 'Laranjas e marrons', 'Amarelos', 'Verdes', 'Azuis', 'Roxos', 'Rosas', 'Pretos', 'Cinzas', 'Brancos', 'Sem cor informada']);
  // como segundo critério, a mesma sequência
  assert.deepEqual(titulos(ordenar(ls, ['conteudo', 'cor'], bib)), [...cores].reverse().concat('sem'));
});

test('regra 9: cada cor na faixa em que uma pessoa a procuraria', () => {
  const casos = {
    Vermelhos: ['#722f37', '#5e1224', '#4c0519', '#800020', '#a3173a', '#a52a2a', '#ff6347'],
    'Laranjas e marrons': ['#3b2314', '#4a2c17', '#2b1a10', '#8b4513', '#cc7722', '#d9c7a3', '#d2b48c', '#e8dcc4', '#c2b280'],
    Amarelos: ['#d4a017', '#ffff00', '#f0e68c'],
    Verdes: ['#14302a', '#556b2f', '#808000', '#008080', '#98d8c8'],
    Azuis: ['#0a1a3a', '#14213d', '#a9cce3', '#004d5a'],
    Roxos: ['#4b0082', '#3c1053', '#c8a2c8', '#800080'],
    Rosas: ['#ffc0cb', '#d81b60', '#ff00ff', '#fa8072'],
    Pretos: ['#000000', '#1a1a1a', '#2b2b2e'],
    Cinzas: ['#8a8378', '#708090', '#bbbbbb'],
    Brancos: ['#f5f0e1', '#fff8e7', '#eef0ee'],
  };
  for (const [nome, cores] of Object.entries(casos)) for (const c of cores) assert.equal(faixaDaCor(c), nome, c);
});

test('trilha: a ordem da trilha manda e o segundo critério só desempata', () => {
  const ls = [L({ titulo: '3 alto', trilha: 'Tomismo', trilhaOrdem: 3, altura: 30 }), L({ titulo: 'sem ordem', trilha: 'Tomismo', altura: 40 }),
    L({ titulo: '1', trilha: 'tomismo', trilhaOrdem: 1, altura: 15 }), L({ titulo: '2 baixo', trilha: 'Tomismo', trilhaOrdem: 2, altura: 15 }),
    L({ titulo: '2 alto', trilha: 'Tomismo', trilhaOrdem: 2, altura: 25 }), L({ titulo: 'estoico', trilha: 'Estoicos', trilhaOrdem: 9 }), L({ titulo: 'fora' })];
  assert.deepEqual(titulos(ordenar(ls, ['trilha', 'tamanho'], bib)), ['estoico', '1', '2 alto', '2 baixo', '3 alto', 'sem ordem', 'fora']);
});

test('status, uso e data de cadastro', () => {
  const ls = [L({ titulo: 'a', status: 'lido', uso: 1, criadoEm: +new Date(2026, 0, 5) }), L({ titulo: 'b', status: 'quero', uso: 3, criadoEm: +new Date(2026, 11, 2) }),
    L({ titulo: 'c', status: 'lendo', uso: 2, criadoEm: +new Date(2026, 11, 20) })];
  assert.deepEqual(rotulos(agrupar(ls, ['status', 'titulo'], bib)), ['Lendo', 'Quero ler', 'Lido']);
  assert.deepEqual(titulos(ordenar(ls, ['uso', 'titulo'], bib)), ['b', 'c', 'a']);
  const g = agrupar(ls, ['recentes', 'titulo'], bib);
  assert.deepEqual(rotulos(g), ['Dezembro de 2026', 'Janeiro de 2026']);
  assert.deepEqual(titulos(g[0].livros), ['c', 'b']);
});

test('título sem artigo inicial e sem acento', () => {
  assert.equal(tituloParaOrdenar('O Banquete'), 'banquete');
  assert.equal(tituloParaOrdenar('“Os Sertões”'), 'sertoes”');
  assert.equal(tituloParaOrdenar('À procura do tempo'), 'a procura do tempo');
  assert.equal(tituloParaOrdenar('A'), 'a');
  assert.equal(tituloParaOrdenar('Umberto'), 'umberto');
  const ls = ['Zelo', 'Ética', 'Uma Aprendizagem', 'The Four Loves', 'O Banquete', 'As Confissões', 'Íon', '1984', 'Volume 10', 'Volume 2'].map(titulo => L({ titulo }));
  assert.deepEqual(titulos(ordenar(ls, ['titulo', 'cor'], bib)),
    ['1984', 'Uma Aprendizagem', 'O Banquete', 'As Confissões', 'Ética', 'The Four Loves', 'Íon', 'Volume 2', 'Volume 10', 'Zelo']);
  assert.equal(agrupar(ls, ['titulo', 'cor'], bib)[0].rotulo, 'Números');
});

test('autor por sobrenome, com o segundo critério entre livros do mesmo autor', () => {
  const ls = [L({ titulo: 'Quincas', autores: ['Machado de Assis'], altura: 18 }), L({ titulo: 'Casmurro', autores: ['Machado de Assis'], altura: 23 }),
    L({ titulo: 'Confissões', autores: ['Santo Agostinho'], altura: 14 }), L({ titulo: 'x', autores: ['Ana Silva Neto'] }), L({ titulo: 'y', autores: ['Zeca Silva'] })];
  assert.deepEqual(titulos(ordenar(ls, ['autor', 'tamanho'], bib)), ['Confissões', 'Casmurro', 'Quincas', 'y', 'x']);
  assert.deepEqual(rotulos(agrupar(ls, ['autor', 'tamanho'], bib)), ['A', 'S']);
});

test('desempate por autor e título, e ordem estável', () => {
  const ls = [L({ titulo: 'B', autores: ['Zeca Souza'] }), L({ titulo: 'O A', autores: ['Zeca Souza'] }), L({ titulo: 'Z', autores: ['Ana Abreu'] }), L({ titulo: 'Sem autor' })];
  assert.deepEqual(titulos(ordenar(ls, ['cor', 'tamanho'], bib)), ['Z', 'O A', 'B', 'Sem autor']);
  const gemeos = [1, 2, 3].map(() => L({ titulo: 'Igual', autores: ['Igual'] }));
  assert.deepEqual(ordenar(gemeos, ['cor', 'tamanho'], bib).map(l => l.id), gemeos.map(l => l.id));
});

test('época: variações do nome e nada de coincidência frouxa', () => {
  assert.ok(AUTORES_CONHECIDOS >= 150);
  for (const v of ['Santo Agostinho', 'Agostinho de Hipona', 'Sto. Agostinho', 'S. Agostinho', 'AGOSTINHO, Santo']) assert.equal(anoDoAutor(v), 354, v);
  for (const v of ['São Tomás de Aquino', 'Tomás de Aquino', 'Santo Tomás de Aquino', 'Aquino, Tomás de']) assert.equal(anoDoAutor(v), 1225, v);
  for (const v of ['Fiódor Dostoiévski', 'Dostoievski', 'Dostoiévski, Fiódor']) assert.equal(anoDoAutor(v), 1821, v);
  for (const v of ['C. S. Lewis', 'C.S. Lewis', 'Clive Staples Lewis']) assert.equal(anoDoAutor(v), 1898, v);
  assert.equal(anoDoAutor('Peter F. Drucker'), 1909);
  assert.equal(anoDoAutor('A.-D. Sertillanges, O.P.'), 1863);
  assert.equal(anoDoAutor('Papa Francisco'), 1936);
  for (const v of ['Maria Agostinho', 'Agostinho Neto', 'Francisco', 'Bento', 'Lewis', 'Alfred Adler', 'José de Assis', 'Teresa', '', null]) assert.equal(anoDoAutor(v), null, String(v));
});

test('época: a data da pessoa vence a tabela, e vale o primeiro autor com data', () => {
  const b = { ...bib, epocas: { 'fulano de tál': 1700, 'PLATÃO': -400, Vazio: '' } };
  assert.equal(anoDoAutor('Fulano de Tal', b), 1700);
  assert.equal(anoDoAutor('Platão', b), -400);
  assert.equal(anoDoAutor('Vazio', b), null);
  assert.deepEqual(anoDoLivro({ autores: ['Tradutor Qualquer', 'Aristóteles', 'Kant'] }), { ano: -384, autor: 'Aristóteles' });
});

test('época: períodos em ordem, com sequência cronológica dentro', () => {
  const nomes = ['Clarice Lispector', 'Fulano', 'C. S. Lewis', 'Immanuel Kant', 'Santo Agostinho', 'Marco Aurélio', 'Homero', 'Machado de Assis', 'Tomás de Aquino', 'Platão', 'Dostoiévski'];
  const ls = nomes.map((a, i) => L({ titulo: a, autores: [a], altura: 14 + i }));
  const g = agrupar(ls, ['epoca', 'tamanho'], bib);
  assert.deepEqual(g.map(x => [x.rotulo, ...titulos(x.livros)]), [
    ['Antiguidade', 'Homero', 'Platão', 'Marco Aurélio'],
    ['Primeiros séculos cristãos e Idade Média', 'Santo Agostinho', 'Tomás de Aquino'],
    ['Séculos XV a XVIII', 'Immanuel Kant'],
    ['Século XIX', 'Dostoiévski', 'Machado de Assis'],
    ['Século XX em diante', 'C. S. Lewis', 'Clarice Lispector'],
    ['Sem época conhecida', 'Fulano'],
  ]);
});

const movel = (id, largura, ...alturas) => ({ id, nome: 'Móvel ' + id, largura, prateleiras: alturas.map(altura => ({ altura })) });

test('regra 10: 1500 casos ao acaso', () => {
  let deslocados = 0, altura = 0, espaco = 0;
  for (let caso = 1; caso <= 1500; caso++) {
    const r = sorteio(caso), folga = [0, 0.1, 0.2, 0.333][Math.floor(r() * 4)];
    const ls = livrosAoAcaso(r, Math.floor(r() * 90));
    const moveis = Array.from({ length: Math.floor(r() * 4) }, (_, i) =>
      movel('m' + i, Math.round((3 + r() * 100) * 100) / 100, ...Array.from({ length: Math.floor(r() * 6) }, () => Math.round((13 + r() * 27) * 10) / 10)));
    const o = ordenar(ls, ['conteudo', 'tamanho'], bib), plano = planejar(o, moveis, { folga });
    const porId = new Map(ls.map(l => [l.id, medidasDe(l)])), posicao = new Map(o.map((l, i) => [l.id, i])), fora = new Set(plano.deslocados);
    const todos = [...plano.prateleiras.flatMap(p => p.livros), ...plano.semLugar.map(s => s.id)];
    assert.equal(todos.length, ls.length, 'caso ' + caso); assert.equal(new Set(todos).size, ls.length, 'caso ' + caso);
    assert.equal(plano.prateleiras.length, moveis.reduce((t, m) => t + m.prateleiras.length, 0));
    let ultimo = -1;
    for (const p of plano.prateleiras) {
      const soma = p.livros.reduce((t, id) => t + porId.get(id).espessura, 0);
      assert.ok(soma <= p.largura * (1 - folga) + 1e-9, `caso ${caso}: ${soma} em ${p.largura} com folga ${folga}`);
      for (const id of p.livros) {
        assert.ok(porId.get(id).altura + 1 <= p.altura + 1e-9, `caso ${caso}: altura`);
        // quem não foi deslocado segue a ordem dos livros, de prateleira em prateleira
        if (!fora.has(id)) { assert.ok(posicao.get(id) > ultimo, `caso ${caso}: ordem`); ultimo = posicao.get(id); }
      }
    }
    for (const s of plano.semLugar) {
      const serve = plano.prateleiras.some(p => porId.get(s.id).altura + 1 <= p.altura + 1e-9);
      assert.equal(s.motivo, plano.prateleiras.length && !serve ? 'altura' : 'espaco', 'caso ' + caso);
      s.motivo === 'altura' ? altura++ : espaco++;
      // só fica sem lugar quem não cabe mesmo em nenhuma, nem no espaço que sobrou
      assert.ok(!plano.prateleiras.some(p => porId.get(s.id).altura + 1 <= p.altura && porId.get(s.id).espessura <= p.util - p.ocupado - 0.1), 'caso ' + caso);
    }
    for (const id of plano.deslocados) assert.ok(plano.prateleiras.some(p => p.livros.includes(id)));
    deslocados += plano.deslocados.length;
  }
  // o sorteio passou por todos os caminhos
  assert.ok(deslocados > 500 && altura > 500 && espaco > 500, [deslocados, altura, espaco].join());
});

test('arrumar: livro alto não desperdiça a prateleira da vez', () => {
  const a = L({ altura: 20, espessura: 3 }), alto = L({ altura: 32, espessura: 3 }), b = L({ altura: 20, espessura: 3 }), c = L({ altura: 20, espessura: 6 });
  const p = planejar([a, alto, b, c], [movel('x', 10, 25), movel('y', 10, 25, 35)], { folga: 0 });
  assert.deepEqual(p.prateleiras.map(x => x.livros), [[a.id, b.id], [c.id], [alto.id]]);
  assert.deepEqual(p.deslocados, [alto.id]);
  assert.deepEqual(locaisDoPlano(p).get(alto.id), { movelId: 'y', prateleira: 1, posicao: 0 });
});

test('arrumar: fila de livros altos pula a prateleira baixa em vez de sair toda da ordem', () => {
  const baixos = n => Array.from({ length: n }, () => L({ altura: 18, espessura: 2 })), altos = n => Array.from({ length: n }, () => L({ altura: 23, espessura: 2 }));
  const ls = [...altos(5), ...altos(4), ...baixos(1)];
  const m = [movel('x', 10, 25, 20, 25)], ids = v => v.map(l => l.id);
  const p = planejar(ls, m, { folga: 0 });
  assert.deepEqual(p.prateleiras.map(x => x.livros), [ids(ls.slice(0, 5)), [], ids(ls.slice(5))]);
  assert.deepEqual(p.deslocados, []);
  // a prateleira pulada recebe quem não teria mais onde ficar
  const mais = [...ls, ...baixos(2)], q = planejar(mais, m, { folga: 0 });
  assert.deepEqual(q.prateleiras[1].livros, ids(mais.slice(10)));
  assert.deepEqual(q.deslocados, ids(mais.slice(10)));
  assert.equal(q.semLugar.length, 0);
});

test('arrumar: encaixe exato, dedo livre em cima e motivos', () => {
  const dez = Array.from({ length: 10 }, () => L({ altura: 24, espessura: 1.1 }));
  assert.equal(planejar(dez, [movel('x', 11, 25)], { folga: 0 }).semLugar.length, 0);
  assert.deepEqual(planejar(dez, [movel('x', 11, 24.9)], { folga: 0 }).semLugar.map(s => s.motivo), Array(10).fill('altura'));
  const cheio = planejar(dez, [movel('x', 11, 25)], { folga: 0.1 });
  assert.deepEqual(cheio.semLugar, [{ id: dez[9].id, motivo: 'espaco' }]);
  assert.deepEqual(oQueFalta(cheio, dez, { folga: 0.1 }), { espaco: 2, alturaDoEspaco: 25, altura: 0, alturaPedida: 0 });
  assert.equal(oQueFalta(planejar(dez, [movel('x', 11, 20)]), dez).alturaPedida, 25);
  assert.equal(planejar(dez, []).semLugar[0].motivo, 'espaco');
  assert.deepEqual(planejar([], [movel('x', 80, 30)]).prateleiras[0], { movelId: 'x', movelNome: 'Móvel x', indice: 0, altura: 30, largura: 80, util: 72, ocupado: 0, livros: [] });
});

test('descrever o local de um livro', () => {
  const m = [movel('x', 80, 30, 30)];
  assert.equal(descreverLocal({ movelId: 'x', prateleira: 1, posicao: 4 }, m), 'Móvel x, prateleira 2');
  assert.equal(descreverLocal({ movelId: 'x', prateleira: 2, posicao: 0 }, m), '');
  assert.equal(descreverLocal(null, m), '');
});

test('1500 livros em menos de meio segundo', () => {
  const ls = livrosAoAcaso(sorteio(1), 1500), t = performance.now();
  agrupar(ls, ['epoca', 'cor'], { ...bib, temas: TEMAS_INICIAIS });
  planejar(ls, Array.from({ length: 8 }, (_, i) => movel('m' + i, 90, 30, 30, 30, 30, 35)));
  assert.ok(performance.now() - t < 500);
});
