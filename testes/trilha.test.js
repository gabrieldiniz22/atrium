import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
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


const T = await import('../js/trilhas.js');
const HOJE = '2026-12-26';
const nova = async x => {
  const ls = await x.D.salvarVarios(['República', 'Confissões', 'Metanoia', 'Ortodoxia'].map(titulo => ({ titulo, autores: ['Autor'] })));
  const [t] = await x.D.salvarVarios([T.porPassos(T.novaTrilha({ nome: 'Alma', pergunta: 'O que é a alma?' }), ls.map(T.passoDoLivro))]);
  return { t, ls };
};
const titulos = t => t.passos.map(p => p.titulo || p.enunciado);

test('trilha atravessa a planilha de hoje sem mudar o servidor, e não aparece como livro', async () => {
  const { p, a, b, juntar } = await dois(); const { t } = await nova(a); await juntar();
  assert.deepEqual(b.D.trilha(t.id), a.D.trilha(t.id)); assert.equal(b.D.livros().length, 4); assert.equal(b.D.trilhas().length, 1);
  assert.equal(b.D.livro(t.id), null);
  await b.S.conferirTudo(p); await juntar();
  assert.equal(b.D.trilhas().length, 1, 'comparar tudo não apaga a trilha');
});

test('dois aparelhos: estado em um, nota no outro, no mesmo passo', async () => {
  const { p, a, b, juntar } = await dois(); const { t, ls } = await nova(a); await juntar();
  const id = t.passos[0].id;
  await a.D.mudarTrilha(t.id, x => T.mudarEstado(x, id, 'lendo', { hoje: HOJE, livro: a.D.livro(ls[0].id) })); await a.S.sincronizar(p);
  await b.D.mudarTrilha(t.id, x => T.mudarPasso(x, id, { nota: 'a caverna', parte: 'livro VII' }));
  await juntar();
  for (const x of [a, b]) { const q = x.D.trilha(t.id).passos[0]; assert.deepEqual([q.estado, q.inicio, q.nota, q.parte, x.D.livro(ls[0].id).status], ['lendo', HOJE, 'a caverna', 'livro VII', 'lendo']); }
});

test('dois aparelhos: passo posto no meio fica no meio; ordem de um e nota do outro convivem', async () => {
  const { p, a, b, juntar } = await dois(); const { t } = await nova(a); await juntar();
  const [p1, p2, p3, p4] = t.passos.map(x => x.id);
  await a.D.mudarTrilha(t.id, x => T.porPassos(x, [{ enunciado: 'algo leve', para: 'repouso' }], { antesDe: p3 })); await a.S.sincronizar(p);
  await b.D.mudarTrilha(t.id, x => T.mudarPasso(x, p1, { nota: 'n' })); await juntar();
  for (const x of [a, b]) assert.deepEqual(titulos(x.D.trilha(t.id)), ['República', 'Confissões', 'algo leve', 'Metanoia', 'Ortodoxia']);
  await a.D.mudarTrilha(t.id, x => T.andarPasso(x, p4, -1)); await a.S.sincronizar(p);
  await b.D.mudarTrilha(t.id, x => T.porPassos(x, [{ titulo: 'Fédon', autor: 'Platão' }])); await juntar();
  for (const x of [a, b]) assert.deepEqual(titulos(x.D.trilha(t.id)), ['República', 'Confissões', 'algo leve', 'Ortodoxia', 'Metanoia', 'Fédon']);
});

test('dois aparelhos: tirar um passo que o outro leu não perde a leitura; tirar um intocado tira', async () => {
  const { p, a, b, juntar } = await dois(); const { t } = await nova(a); await juntar();
  const [p1, p2] = t.passos.map(x => x.id);
  await a.D.mudarTrilha(t.id, x => T.tirarPasso(T.tirarPasso(x, p1), p2)); await a.S.sincronizar(p);
  await b.D.mudarTrilha(t.id, x => T.mudarEstado(x, p1, 'lido', { hoje: HOJE })); await juntar();
  for (const x of [a, b]) assert.deepEqual(titulos(x.D.trilha(t.id)), ['República', 'Metanoia', 'Ortodoxia']);
});

test('sorteio: mudanças cruzadas na trilha terminam iguais nos dois aparelhos e na planilha', async () => {
  let s = 11; const r = n => (s = (s * 16807) % 2147483647) % n;
  for (let caso = 0; caso < 60; caso++) {
    const { p, a, b, juntar } = await dois(); const { t, ls } = await nova(a); await juntar();
    for (let i = 0; i < 14; i++) {
      const x = r(2) ? a : b, atual = x.D.trilha(t.id); if (!atual) break;
      const alvo = atual.passos[r(Math.max(1, atual.passos.length))]?.id, outro = atual.trechos[r(Math.max(1, atual.trechos.length))]?.id || '';
      const m = [y => T.mudarEstado(y, alvo, ['', 'lendo', 'lido', 'parte', 'deixado'][r(5)], { hoje: HOJE, livro: x.D.livro(ls[r(4)].id) }), y => T.andarPasso(y, alvo, r(2) ? 1 : -1),
        y => T.tirarPasso(y, alvo), y => T.porPassos(y, [{ enunciado: 'e' + i }], { antesDe: alvo }), y => T.abrirTrecho(y, alvo, 'parte ' + i), y => T.tirarTrecho(y, outro),
        y => T.moverPasso(y, alvo, { trecho: outro, posicao: r(4) }), y => ({ ...y, pergunta: 'q' + i }), y => T.mudarPasso(y, alvo, { nota: 'n' + i })][r(9)];
      await x.D.mudarTrilha(t.id, m);
      p.rede.falha = [null, null, 'antes', 'depois'][r(4)];
      if (r(2)) await x.S.sincronizar(p);
    }
    p.rede.falha = null; await a.S.sincronizar(p); await juntar();
    assert.deepEqual(a.D.trilha(t.id), b.D.trilha(t.id));
    const linha = p.linhas().map(l => (Array.isArray(l) ? l : Object.values(l))).find(l => l.includes(t.id)); const json = JSON.parse(linha.at(-1));
    assert.deepEqual(json, a.D.trilha(t.id));
    const u = a.D.trilha(t.id); assert.deepEqual(T.alinhar(u), u); assert.equal(new Set(u.passos.map(q => q.id)).size, u.passos.length);
  }
});

test('tamanho: 40 passos com tudo escrito cabem em uma célula', () => {
  const x = n => 'x'.repeat(n);
  const cheio = T.novaTrilha({ nome: x(80), pergunta: x(240), resposta: x(3000), passos: Array.from({ length: 40 }, (_, i) => ({ id: crypto.randomUUID(), livroId: crypto.randomUUID(), titulo: x(60), autor: x(25), parte: x(20), para: 'estimulo', estado: 'lido', inicio: HOJE, fim: HOJE, nota: x(600) })) });
  const comum = T.novaTrilha({ nome: x(30), pergunta: x(60), passos: Array.from({ length: 7 }, () => ({ id: crypto.randomUUID(), livroId: crypto.randomUUID(), titulo: x(30), autor: x(20), estado: 'lido', inicio: HOJE, fim: HOJE, nota: x(120) })) });
  assert.ok(JSON.stringify(cheio).length < 49000); assert.ok(JSON.stringify(comum).length < 4000);
});

test('regra 14: o passo sobrevive ao livro apagado, e restaurar religa', async () => {
  const a = await aparelho(), { t, ls } = await nova(a), p = t.passos[0];
  await a.D.mudarTrilha(t.id, x => T.mudarPasso(x, p.id, { nota: 'fica' }));
  await a.D.apagarLivro(ls[0].id);
  const q = a.D.trilha(t.id).passos[0];
  assert.deepEqual([T.nomeDoPasso(q, a.D.livro(q.livroId)), q.autor, q.nota], ['República', 'Autor', 'fica']);
  await a.D.restaurarLivro(ls[0].id); await a.D.salvarLivro({ id: ls[0].id, titulo: 'A República' });
  assert.equal(T.nomeDoPasso(q, a.D.livro(q.livroId)), 'A República');
});

test('regra 18: só o nome é obrigatório, e qualquer passo começa em qualquer ordem', async () => {
  const a = await aparelho(), { t } = await nova(a), ultimo = t.passos.at(-1).id;
  await a.D.mudarTrilha(t.id, x => T.mudarEstado(x, ultimo, 'lendo', { hoje: HOJE }));
  assert.equal(T.agora(a.D.trilha(t.id)).numero, 4);
  assert.equal(T.novaTrilha({}).nome, 'Trilha sem nome');
});

test('regra 20: nenhuma cobrança nas telas da trilha', () => {
  for (const f of ['trilhas', 'passo', 'tabua']) {
    const falas = [...readFileSync(join(RAIZ, 'js/telas', f + '.js'), 'utf8').replace(/^\s*(\/\/|\*|\/\*).*$/gm, '').matchAll(/'([^'\n]*)'|`([^`]*)`/g)].map(m => m[1] ?? m[2]).filter(s => /[a-zà-ú]{3} /i.test(s));
    for (const s of falas) assert.doesNotMatch(s.replace(/\d+%|inset-[^;]*/g, m => (/%/.test(m) ? '%' : '')), /%|\bfaltam\b|\bdias\b|atrasad|parabéns|continue assim|\bmeta\b/i, f + ': ' + s);
  }
});

test('regra 23: a cópia leva as trilhas, religa livro repetido e entende a versão antiga', async () => {
  const a = await aparelho(), b = await aparelho();
  const [x, y] = await a.D.salvarVarios([{ titulo: 'Metanoia', isbn: '8575228609' }, { titulo: 'Fédon' }]);
  const [t] = await a.D.salvarVarios([T.porPassos(T.novaTrilha({ nome: 'Alma' }), [x, y].map(T.passoDoLivro))]);
  const daqui = await b.D.salvarLivro({ titulo: 'Metanoia', isbn: '8575228609' });
  const conta = await b.C.importarJSON(a.C.exportarJSON());
  assert.deepEqual([conta.novos, conta.repetidos, conta.trilhas], [1, 1, 1]);
  assert.deepEqual(b.D.trilha(t.id).passos.map(p => p.livroId), [daqui.id, y.id]);
  assert.equal((await b.C.importarJSON(a.C.exportarJSON())).trilhas, 0, 'trazer de novo não duplica');
  const c = await aparelho();
  await c.C.importarJSON(JSON.stringify({ app: 'estante', versao: 1, livros: [{ id: 'l1', titulo: 'B', autores: [], trilha: 'Alma', trilhaOrdem: 2 }, { id: 'l2', titulo: 'A', autores: [], trilha: 'Alma', trilhaOrdem: 1 }] }));
  assert.deepEqual(c.D.trilhas().map(z => [z.nome, titulos(z)]), [['Alma', ['A', 'B']]]);
});

test('regra 24: trilha não conta como livro no CSV, e tem a sua planilha', async () => {
  const a = await aparelho(), { t } = await nova(a);
  await a.D.mudarTrilha(t.id, x => T.porPassos(T.mudarPasso(x, x.passos[0].id, { nota: '=1+1', parte: 'livro I' }), [{ pedido: { tema: 'Literatura', tamanho: 'fino', leitura: 'naolido' } }]));
  const livros = a.C.exportarCSV(a.D.livros()).trim().split('\r\n'), passos = a.C.exportarTrilhasCSV(a.D.trilhas(), a.D.livros()).trim().split('\r\n');
  assert.equal(livros.length, 5); assert.match(livros[1], /;Alma;1;/);
  assert.equal(passos.length, 6); assert.match(passos[1], /'=1\+1/); assert.match(passos[5], /Um livro fino de Literatura que ainda não li/);
});

test('planilha: a trilha aparece em uma linha legível, com os passos por extenso', async () => {
  const p = planilha(), a = await aparelho(); await a.S.conectar(p.conexao, p); const { t } = await nova(a); await a.S.sincronizar(p);
  const linha = p.linhas().map(l => (Array.isArray(l) ? l : Object.values(l))).find(l => l.includes(t.id));
  assert.equal(linha[0], 'Trilha: Alma'); assert.equal(linha[3], 'Aberta'); assert.match(linha[4], /^1\. República, 2\. Confissões/);
});

test('regra 17: o mesmo livro em dois passos em leitura não fica preso em "lendo"', () => {
  const livro = { id: 'l', titulo: 'X', autores: [], status: 'quero' }; let l = livro;
  let t = T.porPassos(T.novaTrilha({ nome: 'x' }), [{ ...T.passoDoLivro(livro), id: 'p1' }, { ...T.passoDoLivro(livro), id: 'p2' }]);
  const faz = (id, estado) => { const fora = t.passos.find(p => p.id !== id && p.estado === 'lendo') || null, r = T.mudarEstado(t, id, estado, { hoje: HOJE, livro: l, emLeituraFora: fora }); t = r.trilha; if (r.livro) l = { ...l, status: r.livro.status }; };
  faz('p1', 'lendo'); faz('p2', 'lendo'); assert.equal(l.status, 'lendo');
  faz('p1', ''); assert.equal(l.status, 'lendo', 'o outro passo ainda lê');
  faz('p2', ''); assert.equal(l.status, 'quero');
});

test('regra 14: livro que entrou só com ISBN leva o nome para o passo quando ele chega', async () => {
  const a = await aparelho(), l = await a.D.salvarLivro({ isbn: '8575228609' });
  const [t] = await a.D.salvarVarios([T.porPassos(T.novaTrilha({ nome: 'x' }), [T.passoDoLivro(l)])]);
  const voltou = await a.D.salvarVarios([{ id: l.id, titulo: 'Metanoia', autores: ['Jean-Yves Leloup'] }], { automatico: true });
  assert.equal(voltou.length, 1, 'devolve só o que foi pedido');
  await a.D.apagarLivro(l.id);
  assert.deepEqual([a.D.trilha(t.id).passos[0].titulo, a.D.trilha(t.id).passos[0].autor], ['Metanoia', 'Jean-Yves Leloup']);
});

test('a pilha segue a ordem em que os livros terminaram, mesmo no mesmo dia', async () => {
  let t = T.porPassos(T.novaTrilha({ nome: 'x' }), ['a', 'b'].map(id => ({ id, titulo: id })));
  t = T.mudarEstado(t, 'b', 'lido', { hoje: HOJE }).trilha; await new Promise(r => setTimeout(r, 3));
  t = T.mudarEstado(t, 'a', 'lido', { hoje: HOJE }).trilha;
  assert.deepEqual(T.pilhaDe(t.passos).map(p => p.id), ['b', 'a']);
  assert.deepEqual(T.novaTrilha(t), t);
});

test('o lugar do passo é dito do mesmo jeito em toda tela', () => {
  let t = T.porPassos(T.novaTrilha({ nome: 'x' }), ['a', 'b', 'c'].map(id => ({ id, titulo: id })));
  assert.equal(T.dizerLugar(t, 'c'), 'passo 3');
  t = T.abrirTrecho(t, 'c', 'Os santos'); assert.equal(T.dizerLugar(t, 'c'), 'passo 1 do trecho Os santos'); assert.equal(T.dizerLugar(t, 'b'), 'passo 2 do primeiro trecho');
});
