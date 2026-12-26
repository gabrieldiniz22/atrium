import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, readdirSync, existsSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { criarGoogle } from './planilha-simulada.js';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const URL_SERVIDOR = 'https://script.google.com/macros/s/AKfycbTeste_-1/exec';

const PASTAS = [];
test.after(() => { for (const p of PASTAS) rmSync(p, { recursive: true, force: true }); });

/** Um aparelho é uma cópia inteira dos módulos, com memória e banco próprios. */
async function aparelho() {
  const pasta = mkdtempSync(join(tmpdir(), 'estante-')); PASTAS.push(pasta);
  writeFileSync(join(pasta, 'package.json'), '{"type":"module"}');
  for (const f of ['modelo', 'trilhas', 'dados', 'copia', 'instalar', 'sincronizar']) cpSync(join(RAIZ, 'js', f + '.js'), join(pasta, f + '.js'));
  const de = f => import(pathToFileURL(join(pasta, f + '.js')).href);
  const [D, S, C] = await Promise.all([de('dados'), de('sincronizar'), de('copia')]);
  const banco = D.bancoEmMemoria();
  await D.abrir(banco);
  return { D, S, C, banco, titulos: () => D.livros().map(l => l.titulo).sort() };
}

/** Planilha ligada por uma rede que pode falhar antes ou depois de o servidor gravar. */
function planilha() {
  const g = criarGoogle();
  const { id, chave } = g.chamar('configurar');
  const rede = { falha: null, pedidos: [], aoReceber: null };
  const fetch = async (url, o) => {
    assert.equal(url, URL_SERVIDOR); assert.equal(o.method, 'POST'); assert.match(o.headers['Content-Type'], /^text\/plain/);
    const falha = typeof rede.falha === 'function' ? rede.falha(JSON.parse(o.body)) : rede.falha;
    if (falha === 'antes') throw new TypeError('Failed to fetch');
    rede.pedidos.push(JSON.parse(o.body));
    const texto = falha === 'pagina' ? '<!doctype html><title>Entrar</title>' : g.postar(o.body);
    await rede.aoReceber?.(JSON.parse(o.body));
    if (falha === 'depois') throw new TypeError('Failed to fetch');
    return { status: 200, text: async () => texto };
  };
  return { g, id, chave, rede, fetch, conexao: { url: URL_SERVIDOR, chave }, linhas: () => g.aba('Livros').ler() };
}

async function dois() {
  const p = planilha(), a = await aparelho(), b = await aparelho();
  await a.S.conectar(p.conexao, p); await b.S.conectar(p.conexao, p);
  const juntar = async () => { for (const x of [a, b, a]) assert.equal((await x.S.sincronizar(p)).estado, 'em dia'); };
  return { p, a, b, juntar };
}

/* ---------- o caminho comum ---------- */

test('livro cadastrado em um aparelho aparece no outro, com todos os campos', async () => {
  const { p, a, b, juntar } = await dois();
  const l = await a.D.salvarLivro({ titulo: 'Confissões', autores: ['Santo Agostinho'], isbn: '9788535914849', altura: 21.5, cor: '#aa1122', notas: 'linha 1\nlinha 2; "aspas"' });
  assert.equal(a.S.situacao().pendentes, 1);
  await juntar();
  assert.deepEqual(b.D.livro(l.id), a.D.livro(l.id));
  assert.equal(a.S.situacao().estado, 'em dia'); assert.equal(a.S.situacao().pendentes, 0);
  assert.equal(p.linhas().length, 1);
});

test('sem conexão configurada nada é enviado', async () => {
  const a = await aparelho();
  await a.D.salvarLivro({ titulo: 'Só aqui' });
  const s = await a.S.sincronizar({ fetch: () => assert.fail('não era para falar com ninguém') });
  assert.equal(s.estado, 'desligada');
});

/* ---------- regra 11 ---------- */

test('regra 11: duas edições do mesmo livro, vale a mais nova, seja qual for a ordem de chegada', async () => {
  for (const ordem of [['a', 'b'], ['b', 'a']]) {
    const { p, a, b, juntar } = await dois();
    const l = await a.D.salvarLivro({ titulo: 'Original' });
    await juntar();
    await a.D.salvarLivro({ id: l.id, titulo: 'Edição velha' });
    await new Promise(r => setTimeout(r, 5));
    await b.D.salvarLivro({ id: l.id, titulo: 'Edição nova' });
    const quem = { a, b };
    for (const x of ordem) await quem[x].S.sincronizar(p);
    await juntar();
    assert.deepEqual([a.titulos(), b.titulos()], [['Edição nova'], ['Edição nova']], ordem.join());
    assert.equal(p.linhas()[0]['Título'], 'Edição nova');
  }
});

test('regra 11: livro apagado em um aparelho some no outro, e pode voltar', async () => {
  const { a, b, juntar } = await dois();
  const l = await a.D.salvarLivro({ titulo: 'Some' });
  await juntar();
  await b.D.apagarLivro(l.id); await juntar();
  assert.deepEqual([a.titulos(), b.titulos()], [[], []]);
  await a.D.restaurarLivro(l.id); await juntar();
  assert.deepEqual(b.titulos(), ['Some']);
});

test('empate exato: fica o do servidor e os dois aparelhos terminam iguais', async () => {
  const { a, b, juntar } = await dois();
  const l = await a.D.salvarLivro({ titulo: 'Base' });
  await juntar();
  const quando = l.alteradoEm + 1e9;        // relógio adiantado: as duas edições seguintes caem no mesmo número
  await a.D.mesclar({ livros: [{ ...l, alteradoEm: quando }] }); await b.D.mesclar({ livros: [{ ...l, alteradoEm: quando }] });
  assert.equal((await a.D.salvarLivro({ id: l.id, titulo: 'Da A' })).alteradoEm, (await b.D.salvarLivro({ id: l.id, titulo: 'Da B' })).alteradoEm);
  await juntar();
  assert.deepEqual([a.titulos(), b.titulos()], [['Da A'], ['Da A']]);
});

/* ---------- regra 12 ---------- */

test('regra 12: rede cai antes de o servidor receber', async () => {
  const { p, a, b } = await dois();
  await a.D.salvarLivro({ titulo: 'Espera' });
  p.rede.falha = 'antes';
  const s = await a.S.sincronizar(p);
  assert.equal(s.estado, 'sem conexão'); assert.equal(s.pendentes, 1); assert.match(s.texto, /internet/);
  assert.equal(p.linhas().length, 0);
  p.rede.falha = null;
  assert.equal((await a.S.sincronizar(p)).estado, 'em dia');
  await b.S.sincronizar(p);
  assert.deepEqual(b.titulos(), ['Espera']);
});

test('regra 12: rede cai depois de o servidor gravar, e o reenvio não duplica nem perde', async () => {
  const { p, a, b, juntar } = await dois();
  await b.D.salvarLivro({ titulo: 'Da B' }); await b.S.sincronizar(p);
  const l = await a.D.salvarLivro({ titulo: 'Gravado sem resposta' });
  p.rede.falha = 'depois';
  assert.equal((await a.S.sincronizar(p)).pendentes, 1);
  assert.equal(p.linhas().length, 2, 'o servidor gravou');
  assert.deepEqual(a.titulos(), ['Gravado sem resposta'], 'e o aparelho não recebeu nada');
  await a.D.salvarLivro({ id: l.id, tema: 'Filosofia' });      // mudou antes de conseguir reenviar
  p.rede.falha = null;
  await juntar();
  assert.equal(p.linhas().length, 2);
  assert.deepEqual(a.titulos(), ['Da B', 'Gravado sem resposta']);
  assert.equal(b.D.livro(l.id).tema, 'Filosofia');
});

test('regra 12: fechar o app no meio não perde o que estava pendente nem o que faltava baixar', async () => {
  const { p, a, b } = await dois();
  for (let i = 0; i < 450; i++) await b.D.salvarLivro({ titulo: 'B' + i });
  assert.equal((await b.S.sincronizar(p)).estado, 'em dia');
  await a.D.salvarLivro({ titulo: 'A' });
  let n = 0;
  p.rede.falha = () => (++n > 1 ? 'antes' : null);             // a primeira página chega, a segunda não
  assert.equal((await a.S.sincronizar(p)).estado, 'sem conexão');
  assert.equal(a.titulos().length, 401);
  await a.D.abrir(a.banco);                                    // abre de novo, lendo só o que foi guardado
  p.rede.falha = null;
  await a.S.sincronizar(p); await b.S.sincronizar(p);
  assert.equal(a.titulos().length, 451); assert.equal(b.titulos().length, 451);
});

test('regra 12: se guardar no aparelho falhar, o carimbo não avança e tudo é baixado de novo', async () => {
  const { p, a, b } = await dois();
  await b.D.salvarLivro({ titulo: 'Chega' }); await b.S.sincronizar(p);
  const gravar = a.banco.gravar;
  a.banco.gravar = async (t, x) => { if (t === 'livros') throw new Error('disco cheio'); return gravar(t, x); };
  const erro = console.error; console.error = () => {};
  const s = await a.S.sincronizar(p); console.error = erro;
  assert.equal(s.estado, 'erro'); assert.match(s.texto, /neste aparelho/);
  a.banco.gravar = gravar;
  await a.S.sincronizar(p);
  assert.deepEqual(a.titulos(), ['Chega']);
});

test('mudança feita durante o envio vai na mesma volta, sem duas ao mesmo tempo', async () => {
  const { p, a, b } = await dois();
  const l = await a.D.salvarLivro({ titulo: 'Antes' });
  p.rede.aoReceber = async () => { p.rede.aoReceber = null; await a.D.salvarLivro({ id: l.id, titulo: 'Durante' }); };
  const v1 = a.S.sincronizar(p), v2 = a.S.sincronizar(p);
  assert.equal(v1, v2); assert.equal(a.S.situacao().estado, 'enviando');
  assert.equal((await v1).pendentes, 0);
  await b.S.sincronizar(p);
  assert.deepEqual(b.titulos(), ['Durante']);
});

test('envia sozinho 2 s depois de mudar; em erro a espera cresce; volta com a conexão e ao reabrir', async t => {
  const { p, a, b } = await dois();
  const ouvir = {}, antes = [globalThis.document, globalThis.addEventListener, globalThis.fetch];
  globalThis.document = { visibilityState: 'visible', addEventListener: (n, f) => { ouvir[n] = f; } };
  globalThis.addEventListener = (n, f) => { ouvir[n] = f; };
  let tentativas = 0;
  globalThis.fetch = (...x) => { tentativas++; return p.fetch(...x); };
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => { [globalThis.document, globalThis.addEventListener, globalThis.fetch] = antes; });
  const parar = async () => { for (let i = 0; i < 60; i++) await new Promise(r => setImmediate(r)); };
  const passar = async ms => { t.mock.timers.tick(ms); await parar(); };

  a.S.iniciarSincronizacao(); a.S.iniciarSincronizacao(); await parar();
  assert.equal(tentativas, 1, 'ao abrir, uma vez só');
  const l = await a.D.salvarLivro({ titulo: 'Um' }); await passar(1500);
  await a.D.salvarLivro({ id: l.id, titulo: 'Dois' }); await passar(1500);
  assert.equal(tentativas, 1, 'espera a pessoa parar de mexer');
  await passar(600);
  assert.equal(tentativas, 2); assert.equal(p.linhas()[0]['Título'], 'Dois');
  await passar(600000); assert.equal(tentativas, 2, 'em dia, não fica perguntando');

  p.rede.falha = 'antes';
  await a.D.salvarLivro({ titulo: 'Três' }); await passar(2100); assert.equal(tentativas, 3);
  await a.D.salvarLivro({ titulo: 'Quatro' }); await passar(2100); assert.equal(tentativas, 3, 'mudança nova não fura a espera');
  await passar(3000); assert.equal(tentativas, 4);
  await passar(9000); assert.equal(tentativas, 4); await passar(1100); assert.equal(tentativas, 5, 'segunda espera é o dobro');
  p.rede.falha = null;
  ouvir.online(); await parar();
  assert.equal(a.S.situacao().estado, 'em dia'); assert.equal(p.linhas().length, 3);
  await b.D.salvarLivro({ titulo: 'Da B' }); await b.S.sincronizar(p);
  ouvir.visibilitychange(); await parar();
  assert.equal(a.titulos().length, 4);
});

/* ---------- regra 13 ---------- */

test('regra 13: fórmula e HTML vindos de fora atravessam como texto', async () => {
  const { p, a, b, juntar } = await dois();
  const mau = '=HYPERLINK("http://x";"clique")', html = '<img src=x onerror=alert(1)>';
  await a.D.salvarLivro({ titulo: mau, tema: '+1', autores: ['@SUM(1)', html], isbn: '9788535914849' });
  await juntar();
  assert.equal(p.g.aba('Livros').formulas(), 0);
  assert.equal(p.linhas()[0]['Título'], mau); assert.equal(p.linhas()[0].ISBN, '9788535914849');
  assert.equal(b.D.livros()[0].titulo, mau); assert.deepEqual(b.D.livros()[0].autores, ['@SUM(1)', html]);
  const csv = a.C.exportarCSV(a.D.livros());
  assert.ok(csv.includes(`"'=HYPERLINK(""http://x"";""clique"")"`)); assert.ok(csv.includes(";'+1;"));
  assert.ok(csv.includes("'@SUM(1), <img"));
});

/* ---------- ligar aparelhos ---------- */

const MOVEL = (id, nome) => ({ id, nome, largura: 80, prateleiras: [{ altura: 30 }] });

test('segundo aparelho novo recebe temas e móveis, e os livros que ele já tinha sobem', async () => {
  const p = planilha(), a = await aparelho(), b = await aparelho();
  await a.D.salvarBiblioteca({ nome: 'A do primeiro', temas: ['Só este'], moveis: [MOVEL('m1', 'Sala')] });
  await a.D.salvarLivro({ titulo: 'A' });
  await a.S.conectar(p.conexao, p);
  await b.D.salvarLivro({ titulo: 'B, sem internet' });
  await b.S.conectar(p.conexao, p); await a.S.sincronizar(p);
  assert.deepEqual(b.D.biblioteca(), a.D.biblioteca());
  assert.deepEqual([b.D.biblioteca().temas, b.D.biblioteca().moveis[0].nome], [['Só este'], 'Sala']);
  assert.deepEqual([a.titulos(), b.titulos()], [['A', 'B, sem internet'], ['A', 'B, sem internet']]);
  assert.ok(p.linhas().every(l => l.biblioteca === p.id));
});

test('segundo aparelho que já tinha temas e móveis próprios soma, não apaga os do primeiro', async () => {
  const p = planilha(), a = await aparelho(), b = await aparelho();
  await a.D.salvarBiblioteca({ nome: 'A do primeiro', temas: ['Zen', 'Cinema'], moveis: [MOVEL('m1', 'Sala')], epocas: { Platão: -428 } });
  await a.S.conectar(p.conexao, p);
  await b.D.salvarBiblioteca({ nome: 'Outro nome', temas: ['Filosofia', 'Artes', 'Cinema', 'Vinho'], moveis: [MOVEL('m2', 'Quarto')], epocas: { Platão: 1, Kant: 1724 } });
  await b.D.salvarLivro({ titulo: 'B', tema: 'Artes', local: { movelId: 'm2', prateleira: 0 } });
  await b.S.conectar(p.conexao, p); await a.S.sincronizar(p);
  const x = a.D.biblioteca();
  assert.deepEqual(x, b.D.biblioteca());
  assert.equal(x.nome, 'A do primeiro');
  assert.deepEqual(x.temas, ['Zen', 'Cinema', 'Artes', 'Vinho'], 'tema de fábrica sem uso não volta');
  assert.deepEqual(x.moveis.map(m => m.nome), ['Sala', 'Quarto']);
  assert.deepEqual(x.epocas, { Platão: -428, Kant: 1724 });
  assert.equal(p.linhas()[0].Local, 'Quarto, prateleira 1');
});

test('o segundo aparelho não envia nada antes de baixar tudo, e uma queda no meio não estraga', async () => {
  const p = planilha(), a = await aparelho(), b = await aparelho();
  await a.D.salvarBiblioteca({ temas: ['Do primeiro'] });
  await a.D.salvarVarios(Array.from({ length: 450 }, (_, i) => ({ titulo: 'A' + i })));
  await a.S.conectar(p.conexao, p);
  await b.D.salvarBiblioteca({ temas: ['Do segundo'] }); await b.D.salvarLivro({ titulo: 'B' });
  p.rede.pedidos = [];
  let n = 0; p.rede.falha = () => (++n === 3 ? 'antes' : null);   // prova da chave, página 1, cai na 2
  const s = await b.S.conectar(p.conexao, p);
  assert.equal(s.estado, 'sem conexão');
  assert.ok(p.rede.pedidos.every(x => !x.livros.length && !x.biblioteca));
  await b.D.abrir(b.banco); p.rede.falha = null;
  assert.equal((await b.S.sincronizar(p)).estado, 'em dia'); await a.S.sincronizar(p);
  assert.equal(b.titulos().length, 451); assert.equal(a.titulos().length, 451);
  assert.deepEqual(a.D.biblioteca().temas, ['Do primeiro', 'Do segundo']); assert.deepEqual(b.D.biblioteca(), a.D.biblioteca());
});

test('mesmo ISBN cadastrado nos dois aparelhos: ficam os dois registros', async () => {
  const { a, b, juntar } = await dois();
  await a.D.salvarLivro({ isbn: '9788535914849', notas: 'da A' }); await b.D.salvarLivro({ isbn: '9788535914849', notas: 'da B' });
  await juntar();
  for (const x of [a, b]) assert.deepEqual(x.D.livros().map(l => l.notas).sort(), ['da A', 'da B']);
});

test('trocar de planilha leva todos os livros, inclusive os já confirmados na antiga', async () => {
  const { p, a, juntar } = await dois();
  await a.D.salvarBiblioteca({ temas: ['Meu tema'] });
  const l = await a.D.salvarLivro({ titulo: 'Velho de casa' }); const some = await a.D.salvarLivro({ titulo: 'Vai ser apagado' });
  await juntar();
  assert.equal(a.D.pendentes().livros.length, 0);
  const outra = planilha();
  assert.equal((await a.S.conectar(outra.conexao, outra)).estado, 'em dia');
  assert.deepEqual(outra.linhas().map(x => x['Título']), ['Velho de casa', 'Vai ser apagado']);
  assert.equal(a.D.livro(l.id).alteradoEm, l.alteradoEm, 'sem fingir uma edição nova');
  assert.deepEqual(JSON.parse(outra.g.aba('Bibliotecas').ler()[0].dados).temas, ['Meu tema']);
  // voltar para a primeira depois de apagar um livro na segunda
  await a.D.apagarLivro(some.id); await a.S.sincronizar(outra);
  await a.S.conectar(p.conexao, p);
  assert.deepEqual(p.linhas().map(x => [x['Título'], x.apagado]), [['Velho de casa', ''], ['Vai ser apagado', 'sim']]);
});

test('endereço ou chave errados não tiram a conexão que já funcionava', async () => {
  const { p, a } = await dois();
  await assert.rejects(a.S.conectar({ url: URL_SERVIDOR, chave: 'f'.repeat(64) }, p), /não aceitou a chave/);
  await assert.rejects(a.S.conectar(p.conexao, { fetch: async () => ({ status: 200, text: async () => '<html>' }) }), /não é o servidor/);
  await assert.rejects(a.S.conectar({ url: 'https://malvado.com/macros/s/x/exec', chave: p.chave }, p), /formato/);
  assert.equal(a.S.conexao().chave, p.chave);
  assert.equal((await a.S.sincronizar(p)).estado, 'em dia');
});

test('chave trocada na planilha: diz o que fazer, guarda o pendente e volta com o link novo', async () => {
  const { p, a, b } = await dois();
  const nova = p.g.chamar('trocarChave');
  await a.D.salvarLivro({ titulo: 'Esperou' });
  const s = await a.S.sincronizar(p);
  assert.equal(s.estado, 'erro'); assert.match(s.texto, /link de conexão novo/); assert.equal(s.pendentes, 1);
  assert.equal((await a.S.conectar({ url: URL_SERVIDOR, chave: nova.chave }, p)).estado, 'em dia');
  await b.S.conectar({ url: URL_SERVIDOR, chave: nova.chave }, p);
  assert.deepEqual(b.titulos(), ['Esperou']);
});

test('planilha refeita no mesmo endereço: o aparelho percebe e devolve os livros', async () => {
  const { p, a, juntar } = await dois();
  await a.D.salvarLivro({ titulo: 'Continua' }); await juntar();
  const l = p.g.aba('Livros');
  for (const k of [...l.celulas.keys()]) if (!k.startsWith('1,')) l.celulas.delete(k);     // linhas apagadas à mão
  assert.equal((await a.S.conferirTudo(p)).estado, 'em dia');
  assert.deepEqual(p.linhas().map(x => x['Título']), ['Continua']);
  // agora o contador volta ao começo, como em uma planilha nova
  for (const k of [...l.celulas.keys()]) if (!k.startsWith('1,')) l.celulas.delete(k);
  p.g.propriedades.delete('carimbo');
  assert.equal((await a.S.sincronizar(p)).estado, 'em dia');
  assert.deepEqual(p.linhas().map(x => x['Título']), ['Continua']);
});

test('desligar no meio de uma resposta não religa nem manda mais nada', async () => {
  const { p, a } = await dois();
  await a.D.salvarLivro({ titulo: 'X' });
  p.rede.aoReceber = async () => { p.rede.aoReceber = null; await a.S.desligar(); };
  assert.equal((await a.S.sincronizar(p)).estado, 'desligada');
  assert.equal(a.S.conexao(), null); assert.deepEqual(a.titulos(), ['X']);
});

test('livro com texto demais não trava os outros e o aviso diz qual é', async () => {
  const { p, a, b } = await dois();
  const g = await a.D.salvarLivro({ titulo: 'Enorme', notas: 'x'.repeat(50000) }); await a.D.salvarLivro({ titulo: 'Normal' });
  const s = await a.S.sincronizar(p);
  assert.equal(s.estado, 'erro'); assert.match(s.texto, /"Enorme".*Encurte/); assert.equal(s.pendentes, 1);
  await b.S.sincronizar(p); assert.deepEqual(b.titulos(), ['Normal']);
  await a.D.salvarLivro({ id: g.id, notas: '' });
  assert.equal((await a.S.sincronizar(p)).estado, 'em dia');
});

test('livro recusado pelo servidor continua pendente e não é reenviado sem parar', async () => {
  const { p, a } = await dois();
  const ruim = await a.D.salvarLivro({ titulo: 'Recusado' }); await a.D.salvarLivro({ titulo: 'Aceito' });
  let pedidos = 0;
  const fetch = async (url, o) => {
    pedidos++;
    const corpo = JSON.parse(o.body), sobra = corpo.livros.filter(l => l.id !== ruim.id);
    const r = p.g.pedir({ ...corpo, livros: sobra });
    if (sobra.length < corpo.livros.length) r.recusados.push({ id: ruim.id, motivo: 'GRANDE' });
    return { status: 200, text: async () => JSON.stringify(r) };
  };
  const s = await a.S.sincronizar({ fetch });
  assert.equal(pedidos, 1); assert.equal(s.estado, 'erro'); assert.equal(s.pendentes, 1);
  assert.deepEqual(a.D.pendentes().livros.map(l => l.titulo), ['Recusado']);
});

test('2000 livros sobem em lotes e descem em páginas', async () => {
  const p = planilha(), a = await aparelho(), b = await aparelho();
  await a.D.salvarVarios(Array.from({ length: 2000 }, (_, i) => ({ titulo: 'Livro ' + i, notas: 'n'.repeat(200) })));
  assert.equal((await a.S.conectar(p.conexao, p)).estado, 'em dia');
  assert.ok(p.rede.pedidos.every(x => x.livros.length <= 200));
  p.rede.pedidos = [];
  await b.S.conectar(p.conexao, p);
  assert.equal(b.titulos().length, 2000); assert.ok(p.rede.pedidos.length <= 8, p.rede.pedidos.length + ' pedidos');
});

test('link de conexão: vai, volta e recusa endereço estranho', async () => {
  const { S } = await aparelho(), c = { url: URL_SERVIDOR, chave: 'a'.repeat(64) };
  const link = S.montarLink(c, 'https://fulano.github.io/estante/?x=1#estante');
  assert.match(link, /^https:\/\/fulano\.github\.io\/estante\/#ajustes\?conectar=[\w-]+$/);
  assert.deepEqual(S.lerLink('  ' + link + '\n'), c); assert.deepEqual(S.lerLink(link.split('=')[1]), c);
  for (const url of ['http://script.google.com/macros/s/x/exec', 'https://script.google.com.mau.com/macros/s/x/exec', 'https://script.google.com/macros/s/x/exec?y=1', 'https://script.google.com/macros/s/../exec', 'javascript:alert(1)', 'https://script.google.com@mau.com/macros/s/x/exec'])
    assert.throws(() => S.lerLink(S.montarLink({ ...c, url }, 'https://a/')), /formato/, url);
  assert.throws(() => S.validarEndereco('https://script.google.com/macros/s/abc/dev'), /endereço de teste/);
  assert.equal(S.validarEndereco('https://script.google.com/a/macros/empresa.com/s/AbC-1/exec'), 'https://script.google.com/macros/s/AbC-1/exec');
  assert.throws(() => S.lerLink(' '), /Cole o link/);
  for (const ruim of ['oi', link.slice(0, -20), '#ajustes?conectar=']) assert.throws(() => S.lerLink(ruim), /incomplet/);
});

/* ---------- cópia de segurança ---------- */

test('CSV abre certo no Excel em português', async () => {
  const { D, C } = await aparelho();
  await D.salvarBiblioteca({ moveis: [MOVEL('m1', 'Sala')] });
  await D.salvarLivro({ titulo: 'Um; dois', autores: ['A', 'B'], isbn: '9788535914849', altura: 21.5, ano: -380, status: 'lendo', uso: 3, local: { movelId: 'm1', prateleira: 0 }, notas: 'a\n"b"' });
  const csv = C.exportarCSV(D.livros());
  assert.ok(csv.startsWith('\ufeffTítulo;')); assert.ok(csv.endsWith('\r\n'));
  assert.equal(csv.split('\r\n')[1], '"Um; dois";;A, B;;Lendo;Sempre;;;978-8535914849;21,5;;;;;-380;;Sala, prateleira 1;"a\n""b"""');
});

test('JSON: vai inteiro para um aparelho vazio, repetir não duplica e a chave não vai junto', async () => {
  const { p, a } = await dois(), c = await aparelho();
  await a.D.salvarBiblioteca({ nome: 'A do primeiro', temas: ['B', 'A'], moveis: [MOVEL('m1', 'Sala')] });
  await a.D.salvarVarios([{ titulo: 'Um', isbn: '9788535914849' }, { titulo: 'Outro exemplar', isbn: '9788535914849' }]);
  const texto = a.C.exportarJSON();
  assert.ok(!texto.includes(p.chave) && !texto.includes('script.google.com'));
  assert.deepEqual(await c.C.importarJSON(texto), { novos: 2, atualizados: 0, iguais: 0, repetidos: 0, trilhas: 0 });
  assert.deepEqual([c.D.biblioteca().nome, c.D.biblioteca().temas], ['A do primeiro', ['B', 'A']]);
  assert.deepEqual(await c.C.importarJSON(texto), { novos: 0, atualizados: 0, iguais: 2, repetidos: 0, trilhas: 0 });
  assert.equal(c.D.livros().length, 2); assert.equal(c.D.pendentes().livros.length, 2, 'o que entrou por cópia também sobe para a planilha');
});

test('JSON: cópia velha não passa por cima, mais nova atualiza, apagado volta e ISBN repetido não entra', async () => {
  const a = await aparelho();
  const [x, y] = await a.D.salvarVarios([{ titulo: 'X', isbn: '9788535914849' }, { titulo: 'Y' }]);
  const copia = JSON.parse(a.C.exportarJSON());
  await a.D.salvarLivro({ id: x.id, titulo: 'X mudado' }); await a.D.apagarLivro(y.id);
  assert.deepEqual(await a.C.importarJSON(JSON.stringify(copia)), { novos: 1, atualizados: 0, iguais: 1, repetidos: 0, trilhas: 0 });
  assert.deepEqual(a.titulos(), ['X mudado', 'Y']);
  copia.livros = [{ ...x, titulo: 'X do futuro', alteradoEm: Date.now() + 1e6 }, { ...x, id: 'outro' }, { titulo: 'y', autores: [] }, { titulo: 'Sem id' }, { titulo: 'Sem id' }];
  assert.deepEqual(await a.C.importarJSON(JSON.stringify(copia)), { novos: 1, atualizados: 1, iguais: 0, repetidos: 3, trilhas: 0 });
  assert.deepEqual(a.titulos(), ['Sem id', 'X do futuro', 'Y']);
});

test('JSON inválido dá mensagem clara e não mexe em nada', async () => {
  const a = await aparelho();
  await a.D.salvarLivro({ titulo: 'Fica' });
  const antes = JSON.stringify([a.D.livros(), a.D.biblioteca()]);
  const certo = JSON.parse(a.C.exportarJSON());
  for (const [t, m] of [['', /não é uma cópia/], ['Título;Autor', /não é uma cópia/], ['[]', /não é uma cópia/], ['null', /não é uma cópia/], ['{"app":"estante"}', /não é uma cópia/],
    [JSON.stringify({ ...certo, versao: 99 }), /versão mais nova/], [JSON.stringify({ ...certo, livros: [{ titulo: 'Novo' }, 3] }), /danificado/]]) await assert.rejects(a.C.importarJSON(t), m);
  assert.equal(JSON.stringify([a.D.livros(), a.D.biblioteca()]), antes);
  await a.C.importarJSON(JSON.stringify({ ...certo, livros: [], biblioteca: { temas: 'x', moveis: [null, 3, { id: 'k', prateleiras: 'y' }], epocas: { a: '1', b: 2 } } }));
  const b = a.D.biblioteca();
  assert.deepEqual(b.moveis, [{ id: 'k', nome: '', largura: null, prateleiras: [] }]); assert.deepEqual(b.epocas, { b: 2 });
});

/* ---------- arquivos guardados para abrir sem internet ---------- */

test('todo arquivo que o app carrega está na lista de sw.js', t => {
  const lista = vm.runInNewContext(readFileSync(join(RAIZ, 'sw.js'), 'utf8') + '\n;ARQUIVOS', {
    self: { addEventListener() {}, skipWaiting() {}, location: { href: 'https://x.io/estante/sw.js', origin: 'https://x.io' }, registration: { scope: 'https://x.io/estante/' } }, URL,
  });
  const tem = new Set([...lista].map(u => u.replace(/^\.\//, '')));
  const ler = f => readFileSync(join(RAIZ, f), 'utf8');
  const usados = new Map();
  const usar = (f, quem) => { if (!usados.has(f) && !f.endsWith('.txt')) { usados.set(f, quem); if (f.endsWith('.js') && f.startsWith('js/') && existsSync(join(RAIZ, f))) seguir(f); } };
  const seguir = f => {
    for (const m of ler(f).matchAll(/(?:from\s*|import\s*\(?\s*)['"](\.[^'"]+)['"]/g)) usar(posix.join(dirname(f), m[1]), f);
    for (const m of ler(f).matchAll(/['"`](?:\.\.?\/)*((?:vendor|icones|fontes|css)\/[\w./-]+\.\w+)['"`]/g)) usar(m[1], f);
  };
  for (const m of ler('index.html').matchAll(/(?:src|href)="([^"#:]+)"/g)) usar(m[1], 'index.html');
  for (const f of readdirSync(join(RAIZ, 'css'))) for (const m of ler('css/' + f).matchAll(/url\(['"]?([^'")]+)['"]?\)/g)) if (!m[1].startsWith('data:')) usar(posix.join('css', m[1]), 'css/' + f);
  for (const i of JSON.parse(ler('manifest.json')).icons) usar(i.src, 'manifest.json');
  // o que está nas pastas do app conta mesmo que o jeito de carregar escape da busca acima
  for (const pasta of ['js', 'js/telas', 'css']) for (const f of readdirSync(join(RAIZ, pasta))) if (/\.(js|css)$/.test(f)) usar(pasta + '/' + f, pasta);

  assert.ok(usados.size > 20, 'a busca encontrou os arquivos');
  assert.deepEqual([...usados].filter(([f]) => !tem.has(f)).map(([f, quem]) => `${f} (usado por ${quem})`), [], 'faltam na lista de sw.js');
  assert.ok(tem.has(''), 'a página está na lista');
  assert.ok([...lista].every(u => u.startsWith('./')), 'só caminhos relativos: o app mora em uma subpasta');
  const ausentes = [...tem].filter(f => f && !existsSync(join(RAIZ, f)));
  if (ausentes.length) t.diagnostic('na lista, mas ainda não no projeto: ' + ausentes.join(', '));
});

/* ---------- os dois aparelhos mudam sem ver um ao outro ---------- */

test('regra 11: campos diferentes do mesmo livro, mudados nos dois aparelhos, ficam todos', async () => {
  const { p, a, b, juntar } = await dois();
  const l = await a.D.salvarLivro({ titulo: 'Metanoia' }); await juntar();
  await a.D.salvarLivro({ id: l.id, status: 'lido' }); await a.S.sincronizar(p);
  await b.D.salvarLivro({ id: l.id, notas: 'reler o capítulo 3' });       // b ainda não viu o "lido"
  await juntar();
  for (const x of [a, b]) assert.deepEqual([x.D.livro(l.id).status, x.D.livro(l.id).notas], ['lido', 'reler o capítulo 3']);
  assert.deepEqual(a.D.livro(l.id), b.D.livro(l.id));
});

test('regra 11: temas e móveis mudados nos dois aparelhos se somam, e o que um tirou sai', async () => {
  const { p, a, b, juntar } = await dois();
  await a.D.salvarBiblioteca({ temas: ['Filosofia', 'História', 'Artes'], moveis: [MOVEL('m1', 'Quarto')] }); await juntar();
  await a.D.salvarBiblioteca({ moveis: [MOVEL('m1', 'Quarto'), MOVEL('m2', 'Sala')], temas: ['Filosofia', 'História'] }); await a.S.sincronizar(p);
  await b.D.salvarBiblioteca({ temas: ['Filosofia', 'História', 'Artes', 'Cinema'], epocas: { 'Fulano': 1900 } });
  await b.D.salvarBiblioteca({ moveis: [MOVEL('m1', 'Quarto de hóspedes')] });
  await juntar();
  for (const x of [a, b]) {
    const y = x.D.biblioteca();
    assert.deepEqual(y.temas, ['Filosofia', 'História', 'Cinema']);
    assert.deepEqual(y.moveis.map(m => m.nome).sort(), ['Quarto de hóspedes', 'Sala']);
    assert.deepEqual(y.epocas, { Fulano: 1900 });
  }
});

test('regra 6: o que a pessoa escreveu sem rede vence a busca automática feita depois no outro aparelho', async () => {
  const { p, a, b, juntar } = await dois();
  const l = await a.D.salvarLivro({ isbn: '9788575228609', buscar: true }); await juntar();
  await new Promise(r => setTimeout(r, 5));
  await a.D.salvarLivro({ id: l.id, titulo: 'Escrito por mim', notas: 'nota' });      // sem rede, não sobe
  await new Promise(r => setTimeout(r, 5));
  await b.D.salvarLivro({ id: l.id, titulo: 'DA BASE', editora: 'Da base', buscar: false }, { automatico: true }); await b.S.sincronizar(p);
  await juntar();
  for (const x of [a, b]) assert.deepEqual([x.D.livro(l.id).titulo, x.D.livro(l.id).notas, x.D.livro(l.id).editora, x.D.livro(l.id).buscar], ['Escrito por mim', 'nota', 'Da base', false]);
});

test('sorteio: três rodadas de mudanças cruzadas terminam iguais nos dois aparelhos e na planilha', async () => {
  let s = 7; const r = n => (s = (s * 16807) % 2147483647) % n;
  for (let caso = 0; caso < 25; caso++) {
    const { p, a, b, juntar } = await dois();
    const ls = [await a.D.salvarLivro({ titulo: 'A' }), await a.D.salvarLivro({ titulo: 'B' })]; await juntar();
    for (let i = 0; i < 12; i++) {
      const x = r(2) ? a : b, id = ls[r(2)].id;
      const m = [{ notas: 'n' + i }, { status: 'lido' }, { tema: 't' + i }, { apagado: true }, { apagado: false }, { uso: 1 + r(3) }][r(6)];
      await x.D.salvarLivro({ id, ...m });
      if (r(3) === 0) await x.D.salvarBiblioteca({ temas: [...x.D.biblioteca().temas, 't' + i] });
      p.rede.falha = [null, null, 'antes', 'depois'][r(4)];
      if (r(2)) await x.S.sincronizar(p);
    }
    p.rede.falha = null; await juntar(); await juntar();
    const foto = x => JSON.stringify([x.D.livros().sort((m, n) => (m.id < n.id ? -1 : 1)), x.D.biblioteca().temas]);
    assert.equal(foto(a), foto(b), 'caso ' + caso);
    assert.equal(a.D.pendentes().livros.length + b.D.pendentes().livros.length, 0);
  }
});

test('a versão de sw.js acompanha o conteúdo dos arquivos', async () => {
  const { calcular } = await import('../ferramentas/versao.js');
  const { atual, certa } = calcular();
  assert.equal(atual, certa, 'execute npm run versao');
});
