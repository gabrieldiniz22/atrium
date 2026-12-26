import test from 'node:test';
import assert from 'node:assert/strict';
import * as Q from '../js/questoes.js';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { aparelho, dois, planilha, RAIZ } from './aparelhos.js';

// Tudo aqui é inventado: as perguntas de verdade de quem usa o app não entram neste repositório, que é público.
const NOTA = `---
titulo: Música
tipo: questoes
---

# Música

O que já sei responder sobre a música, a partir do que ouvi.

---

## 1. O silêncio faz parte da música?

**Resposta:** Sim. Sem pausa não há ritmo.

**Explicação:** A pausa tem duração escrita, como a nota.

Um coro que respira junto mostra isso.

**Objeção mais forte:** Silêncio é ausência de som.

**Base:** [[Teoria da Música — Bohumil Med]] (compassos); apostila Percepção, p. 4 e 5

---

## 2. Por que uma escala soa triste?

**Resposta:**

**Explicação:**

**Base:** [[02 — Escalas e Modos]]; [[Aula de harmonia]] (modos; tríades); caderno de estudos
`;
const PACOTE = `# Notas\n\nTexto solto.\n\n## Arquivo: Música.md\n\n\`\`\`\`markdown\n${NOTA.trimEnd()}\n\`\`\`\`\n\n## Arquivo: Cor.md\n\n\`\`\`\`markdown\n---\ntitulo: "Cor, luz e sombra"\ntipo: questoes\n---\n\n# Cor, luz e sombra\n\nAbertura.\n\n---\n\n## 1. O preto é uma cor?\n\n**Resposta:**\n\n**Explicação:**\n\n**Objeção mais forte:**\n\n**Base:** Goethe, p. 12\n\`\`\`\`\n\n## Tabela\n\n| a | b |\n`;
const ler = t => Q.lerNotas(t)[0];
const trazer = (minha, t, escolhas) => Q.juntarArquivo(minha, ler(t), escolhas);
const nova = () => trazer(null, NOTA).nota;
const p0 = n => n.perguntas[0];
const sem = o => JSON.parse(JSON.stringify(o, (k, v) => (['criadoEm', 'alteradoEm', 'cofre'].includes(k) ? undefined : v)));

test('lê a nota: cabeçalho, abertura, perguntas na ordem, campos e bases separadas', () => {
  const n = ler(NOTA);
  assert.equal(n.nome, 'Música'); assert.equal(n.abertura, 'O que já sei responder sobre a música, a partir do que ouvi.');
  assert.deepEqual(n.perguntas.map(p => p.texto), ['O silêncio faz parte da música?', 'Por que uma escala soa triste?']);
  const [a, b] = n.perguntas;
  assert.equal(a.resposta, 'Sim. Sem pausa não há ritmo.'); assert.equal(a.explicacao, 'A pausa tem duração escrita, como a nota.\n\nUm coro que respira junto mostra isso.');
  assert.deepEqual([a.temObjecao, a.objecao, b.temObjecao, b.resposta], [true, 'Silêncio é ausência de som.', false, '']);
  assert.deepEqual(a.bases.map(x => [x.titulo, x.autor, x.detalhe]), [['Teoria da Música', 'Bohumil Med', 'compassos'], ['apostila Percepção', '', 'p. 4 e 5']]);
  assert.deepEqual(b.bases.map(x => [x.titulo, x.link, x.detalhe]), [['Escalas e Modos', '02 \u2014 Escalas e Modos', ''], ['Aula de harmonia', 'Aula de harmonia', 'modos; tríades'], ['caderno de estudos', '', '']]);
  assert.deepEqual([n.sobras, n.longas], [[], []]);
});

test('arquivo com várias notas em blocos; o que está fora dos blocos não entra', () => {
  const ns = Q.lerNotas(PACOTE);
  assert.deepEqual(ns.map(n => [n.nome, n.perguntas.length]), [['Música', 2], ['Cor, luz e sombra', 1]]);
  assert.deepEqual(Q.lerNotas('# Receita\n\n## Massa\n\nfarinha'), []); assert.deepEqual(Q.lerNotas(''), []); assert.deepEqual(Q.lerNotas(null), []);
});

test('escrever a nota devolve o arquivo de onde ela veio', () => {
  for (const n of [NOTA, NOTA.replace('titulo: Música', 'titulo: "Música"'), NOTA.replace('tipo: questoes', 'tipo: questoes\ntags: [a, b]\ncriado: 2026-12-26')]) assert.equal(Q.escreverNota(trazer(null, n).nota), n);
  assert.equal(Q.escreverNota(trazer(null, NOTA.replace(/\n/g, '\r\n')).nota), NOTA);
  assert.match(Q.escreverNota({ ...nova(), nome: 'Som "vivo"' }), /^---\ntitulo: "Som \\"vivo\\""\ntipo: questoes\n---\n\n# Som "vivo"\n/);
  assert.equal(ler(Q.escreverNota({ ...nova(), nome: 'Som "vivo"' })).nome, 'Som "vivo"');
});

test('qualquer texto escrito no app vai e volta igual', () => {
  const pedacos = ['## 3. Falsa pergunta', '**Base:** falsa', '**Resposta:**', '---', '\\## barra', 'normal', '', '**Nota:** livre', '- item', '[[Um; dois \u2014 Três]]', 'a (b', 'c) d', '# título', '```', '> citação', '\\\\**Base:** x'];
  let s = 7; const r = n => (s = (s * 48271) % 2147483647) % n, texto = () => Array.from({ length: 1 + r(5) }, () => pedacos[r(pedacos.length)]).join('\n'), curto = () => pedacos[r(pedacos.length)];
  for (let i = 0; i < 400; i++) {
    const n = Q.novaNota({ nome: 'Tema ' + i, abertura: texto(), perguntas: Array.from({ length: 1 + r(4) }, (_, k) => ({ texto: `Pergunta ${k} ${curto()}`, resposta: texto(), explicacao: texto(), objecao: r(2) ? texto() : '', temObjecao: !!r(2),
      bases: Array.from({ length: r(4) }, () => ({ titulo: curto(), autor: r(2) ? 'Autor ' + r(9) : '', livroId: r(3) ? '' : 'l1', detalhe: r(2) ? curto() : 'p. 3' })) })) });
    const md = Q.escreverNota(n), v = trazer(null, md).nota;
    assert.deepEqual([v.nome, v.abertura, v.perguntas.map(p => [p.texto, p.resposta, p.explicacao, p.temObjecao, p.objecao, p.bases.map(Q.escreverBase)])],
      [n.nome, n.abertura, n.perguntas.map(p => [p.texto, p.resposta, p.explicacao, p.temObjecao, p.objecao, p.bases.map(Q.escreverBase)])], md);
    assert.equal(Q.escreverNota(v), md);
  }
});

test('trazer de novo não duplica nem muda; o mesmo arquivo em dois aparelhos dá os mesmos ids', () => {
  const n = nova(), r = trazer(n, NOTA);
  assert.equal(r.mudou, false); assert.deepEqual([r.conflitos, r.sumiram], [[], []]); assert.deepEqual(sem(r.nota), sem(n));
  assert.deepEqual(nova().perguntas.map(p => [p.id, p.bases.map(b => b.id)]), n.perguntas.map(p => [p.id, p.bases.map(b => b.id)]));
  assert.equal(nova().id, n.id); assert.ok(n.id.startsWith(Q.PREFIXO));
});

test('o que mudou só no Obsidian entra; o que mudou só no app fica', () => {
  const n = Q.mudarPergunta(nova(), nova().perguntas[1].id, { resposta: 'Por causa da terça menor.', rever: true });
  const r = trazer(n, NOTA.replace('Sem pausa não há ritmo.', 'A pausa faz o ritmo.'));
  assert.deepEqual(r.conflitos, []); assert.equal(p0(r.nota).resposta, 'Sim. A pausa faz o ritmo.');
  assert.equal(r.nota.perguntas[1].resposta, 'Por causa da terça menor.'); assert.equal(r.nota.perguntas[1].rever, true);
});

test('os dois mudaram a mesma resposta: pergunta qual fica, e a escolha vale', () => {
  const n = Q.mudarPergunta(nova(), p0(nova()).id, { resposta: 'A do app.' }), outro = NOTA.replace('Sim. Sem pausa não há ritmo.', 'A do Obsidian.');
  const r = trazer(n, outro);
  assert.deepEqual(r.conflitos.map(c => [c.campo, c.daqui, c.doArquivo, c.pergunta]), [['resposta', 'A do app.', 'A do Obsidian.', 'O silêncio faz parte da música?']]);
  assert.equal(p0(r.nota).resposta, 'A do app.');
  const k = r.conflitos[0].chave;
  assert.equal(p0(trazer(n, outro, { [k]: 'arquivo' }).nota).resposta, 'A do Obsidian.');
  const ficou = trazer(n, outro, { [k]: 'app' }); assert.deepEqual(ficou.conflitos, []); assert.equal(p0(ficou.nota).resposta, 'A do app.');
  assert.deepEqual(trazer(ficou.nota, outro).conflitos, [], 'decidido uma vez, não pergunta de novo');
});

test('resposta apagada no Obsidian não apaga a do app sem perguntar', () => {
  const r = trazer(nova(), NOTA.replace(' Sim. Sem pausa não há ritmo.', ''));
  assert.equal(p0(r.nota).resposta, 'Sim. Sem pausa não há ritmo.'); assert.deepEqual(r.conflitos.map(c => [c.campo, c.doArquivo]), [['resposta', '']]);
});

test('levar para o Obsidian e trazer de volta: arquivo velho não desfaz o que o app escreveu', () => {
  const id = p0(nova()).id; let n = Q.anotarLevada(Q.mudarPergunta(nova(), id, { resposta: 'Nova.' }));
  const levado = Q.escreverNota(n);
  let r = trazer(n, NOTA); assert.equal(p0(r.nota).resposta, 'Nova.', 'o arquivo levado nunca chegou à pasta'); assert.deepEqual(r.conflitos, []);
  n = Q.mudarPergunta(n, id, { resposta: 'Mais nova.' });
  r = trazer(n, levado); assert.equal(p0(r.nota).resposta, 'Mais nova.', 'chegou, e o app mudou depois'); assert.deepEqual(r.conflitos, []);
  r = trazer(n, levado.replace('Nova.', 'Escrita lá.')); assert.equal(r.conflitos.length, 1);
  n = Q.anotarLevada(Q.mudarPergunta(nova(), id, { resposta: 'Nova.' }), true);
  assert.equal(p0(trazer(n, levado.replace('Nova.', 'Escrita lá.')).nota).resposta, 'Escrita lá.', 'gravado na pasta: vale como versão em comum');
});

test('pergunta que sumiu do arquivo só sai com a confirmação da pessoa', () => {
  const n = nova(), so1 = NOTA.slice(0, NOTA.indexOf('\n---\n\n## 2.'));
  const r = trazer(n, so1); assert.deepEqual(r.sumiram.map(p => p.texto), ['Por que uma escala soa triste?']); assert.equal(r.nota.perguntas.length, 2);
  assert.deepEqual(trazer(r.nota, so1).sumiram, [], 'quem ficou não é perguntado de novo');
  assert.deepEqual(trazer(n, so1, { ['tirar ' + r.sumiram[0].id]: true }).nota.perguntas.map(p => p.texto), ['O silêncio faz parte da música?']);
  // a que nasceu no app nunca esteve lá: não é pergunta que sumiu
  assert.deepEqual(trazer(Q.porPergunta(n, { texto: 'Nasceu no app?' }), NOTA).sumiram, []);
});

test('pergunta tirada no app não volta com o arquivo velho, e volta se mudou lá', () => {
  const n = Q.tirarPergunta(nova(), nova().perguntas[1].id);
  assert.equal(trazer(n, NOTA).nota.perguntas.length, 1);
  assert.equal(trazer(trazer(n, NOTA).nota, NOTA).nota.perguntas.length, 1);
  assert.equal(trazer(n, NOTA.replace('caderno de estudos', 'caderno de estudos, p. 9')).nota.perguntas.length, 2);
});

test('pergunta reescrita um pouco no Obsidian continua a mesma; nova entra no lugar certo; a ordem de lá vale', () => {
  const n = nova(), ids = n.perguntas.map(p => p.id);
  const r = trazer(n, NOTA.replace('Por que uma escala soa triste?', 'Por que uma escala menor soa triste?'));
  assert.deepEqual([r.nota.perguntas.map(p => p.id), r.sumiram], [ids, []]); assert.match(r.nota.perguntas[1].texto, /menor/);
  const meio = trazer(n, NOTA.replace('## 2. Por', '## 2. O que é o ritmo?\n\n**Resposta:** Ordem no tempo.\n\n**Base:** Platão\n\n---\n\n## 3. Por'));
  assert.deepEqual(meio.nota.perguntas.map(p => p.texto), ['O silêncio faz parte da música?', 'O que é o ritmo?', 'Por que uma escala soa triste?']);
  const [cab, a, b] = [NOTA.slice(0, NOTA.indexOf('## 1.')), NOTA.slice(NOTA.indexOf('## 1.'), NOTA.indexOf('---\n\n## 2.')), NOTA.slice(NOTA.indexOf('## 2.'))];
  assert.deepEqual(trazer(n, cab + b.replace('## 2.', '## 1.') + '\n---\n\n' + a.replace('## 1.', '## 2.')).nota.perguntas.map(p => p.id), [...ids].reverse());
  assert.deepEqual(trazer(Q.moverPergunta(n, ids[1], 0), NOTA).nota.perguntas.map(p => p.id), [...ids].reverse(), 'mudou só aqui: a daqui fica');
});

test('base mudada nos dois lados: ficam as duas, com o livro que já estava ligado', () => {
  let n = nova(); const p = p0(n), bases = [{ ...p.bases[0], livroId: 'livro-1' }, p.bases[1], Q.novaBase({ titulo: 'Ouvido absoluto', autor: 'Fulano', livroId: 'livro-2' })];
  n = Q.mudarPergunta(n, p.id, { bases });
  const r = trazer(n, NOTA.replace('apostila Percepção, p. 4 e 5', 'apostila Percepção, p. 4 e 5; apostila Ritmo'));
  assert.deepEqual(p0(r.nota).bases.map(b => [b.titulo, b.livroId]), [['Teoria da Música', 'livro-1'], ['apostila Percepção', ''], ['Ouvido absoluto', 'livro-2'], ['apostila Ritmo', '']]);
  assert.equal(p0(trazer(n, NOTA).nota).bases.length, 3);
});

test('nome do tema: mudado no app ou no Obsidian, continua o mesmo tema', () => {
  const n = nova(); assert.equal(Q.acharTema([n], 'musica'), n);
  const meu = { ...n, nome: 'Som' }; assert.equal(Q.acharTema([meu], 'Música'), meu); assert.equal(trazer(meu, NOTA).nota.nome, 'Som');
  assert.equal(trazer(n, NOTA.replaceAll('Música', 'Música sacra')).nota.nome, 'Música sacra');
});

test('texto que não cabe e linha sem lugar são avisados, nunca cortados em silêncio', () => {
  assert.deepEqual(ler(NOTA.replace('A pausa tem', 'x'.repeat(2500))).longas.map(l => [l.campo, l.limite]), [['explicacao', 2400]]);
  assert.deepEqual(ler(NOTA + '\nlinha perdida\n\n## Ver também\n\nalgo').sobras, ['linha perdida', '## Ver também', 'algo']);
});

test('dois aparelhos: junta pergunta a pergunta e campo a campo', () => {
  const base = { ...nova(), alteradoEm: 1 }, [a, b] = base.perguntas.map(p => p.id);
  const x = { ...Q.mudarPergunta(Q.mudarPergunta(base, a, { resposta: 'X' }), b, { rever: true }), alteradoEm: 5 };
  const y = { ...Q.porPergunta(Q.mudarPergunta(base, a, { explicacao: 'Y' }), { texto: 'Outra?' }, 1), alteradoEm: 9 };
  for (const [m, d] of [[x, y], [y, x]]) {
    const j = Q.juntarQuestoes(base, m, d);
    assert.deepEqual([p0(j).resposta, p0(j).explicacao, j.perguntas.map(p => p.texto), j.perguntas.find(p => p.id === b).rever], ['X', 'Y', ['O silêncio faz parte da música?', 'Outra?', 'Por que uma escala soa triste?'], true]);
  }
  // sem versão em comum: o mesmo arquivo trazido nos dois antes de ligar a planilha
  const vazia = { ...nova(), alteradoEm: 99 }, escrita = { ...Q.mudarPergunta(nova(), b, { resposta: 'Escrita.' }), alteradoEm: 3 };
  assert.equal(Q.juntarQuestoes(null, vazia, escrita).perguntas.find(p => p.id === b).resposta, 'Escrita.');
  for (const [m, d] of [[1, 9], [9, 1]]) assert.equal(p0(Q.juntarQuestoes(null, { ...nova(), alteradoEm: m }, { ...Q.mudarPergunta(nova(), a, { resposta: 'Mudada.' }), alteradoEm: d })).resposta, 'Mudada.', 'o que está como veio do arquivo não vence');
});

test('um tema cheio, com todos os campos no limite, cabe em uma célula da planilha', () => {
  const s = n => 'á'.repeat(n), n = Q.novaNota({ nome: s(80), abertura: s(600), perguntas: Array.from({ length: Q.MAXIMO }, () => ({ texto: s(240), resposta: s(500), explicacao: s(2400), objecao: s(1600), bases: Array.from({ length: 3 }, () => ({ titulo: s(60), detalhe: s(30) })) })) });
  assert.ok(JSON.stringify(Q.anotarLevada(n)).length < 49000, String(JSON.stringify(Q.anotarLevada(n)).length));
  assert.ok(Q.cabe(n));
});

/* ---------- guardado no aparelho e na planilha ---------- */

const guardar = async (x, n = nova()) => (await x.D.salvarVarios([n]))[0];
/** O que a versão anterior do app fazia com um tipo que não conhecia: guardava só os campos de livro. */
const comoLivroEmBranco = n => ({ id: n.id, bibliotecaId: n.bibliotecaId, titulo: '', autores: [], isbn: '', tema: '', status: '', notas: '', criadoEm: n.criadoEm, alteradoEm: n.alteradoEm, apagado: false });

test('tema nunca conta como livro nem como trilha: estante, trilhas, CSV e busca por ISBN', async () => {
  const x = await aparelho(); await x.D.salvarLivro({ titulo: 'Metanoia' }); const n = await guardar(x);
  assert.deepEqual([x.D.livros().length, x.D.trilhas().length, x.D.questoes().length], [1, 0, 1]);
  assert.deepEqual([x.D.livro(n.id), x.D.trilha(n.id), x.D.tema(n.id).nome], [null, null, 'Música']);
  assert.equal(x.C.exportarCSV(x.D.livros()).trim().split('\r\n').length, 2);
});

test('a mesma nota mudada em dois aparelhos se junta, e a planilha mostra as perguntas em uma linha', async () => {
  const { p, a, b, juntar } = await dois(), n = await guardar(a); await juntar();
  const [x, y] = n.perguntas.map(q => q.id);
  await a.D.mudarTema(n.id, t => Q.mudarPergunta(t, x, { resposta: 'De A.' })); await a.D.mudarTema(n.id, t => Q.mudarPergunta(t, y, { rever: true }));
  await b.D.mudarTema(n.id, t => Q.mudarPergunta(t, x, { explicacao: 'De B.' })); await b.D.mudarTema(n.id, t => Q.porPergunta(t, { texto: 'Nova?' }));
  await juntar();
  assert.deepEqual(a.D.tema(n.id), b.D.tema(n.id)); const t = a.D.tema(n.id);
  assert.deepEqual([t.perguntas[0].resposta, t.perguntas[0].explicacao, t.perguntas[1].rever, t.perguntas[2].texto], ['De A.', 'De B.', true, 'Nova?']);
  const [l] = p.linhas(); assert.equal(l['Título'], 'Perguntas: Música'); assert.match(l.Trilha, /^1\. O silêncio faz parte da música\? 2\. Por que/);
});

test('o mesmo arquivo trazido em dois aparelhos antes de ligar a planilha vira um tema só, sem perder resposta', async () => {
  const p = planilha(), a = await aparelho(), b = await aparelho();
  for (const x of [a, b]) await guardar(x);
  const [x, y] = nova().perguntas.map(q => q.id);
  await a.D.mudarTema(nova().id, t => Q.mudarPergunta(t, y, { resposta: 'De A.' }));
  await b.D.mudarTema(nova().id, t => Q.mudarPergunta(t, x, { objecao: 'De B.' }));
  await a.S.conectar(p.conexao, p); await b.S.conectar(p.conexao, p); await a.S.sincronizar(p); await b.S.sincronizar(p);
  assert.equal(a.D.questoes().length, 1); assert.deepEqual(a.D.questoes(), b.D.questoes());
  assert.deepEqual([a.D.questoes()[0].perguntas[1].resposta, a.D.questoes()[0].perguntas[0].objecao], ['De A.', 'De B.']);
});

test('aparelho com a versão antiga: não recebe temas, e o que ele sobe em branco não estraga os daqui', async () => {
  const { p, a, b, juntar } = await dois(), n = await guardar(a); await juntar();
  const antigo = corpo => JSON.parse(p.g.postar(JSON.stringify({ acao: 'sincronizar', chave: p.chave, desde: 0, juntar: true, livros: [], biblioteca: null, ...corpo })));
  assert.equal(antigo({}).livros.length, 0);
  const r = antigo({ livros: [{ ...comoLivroEmBranco(n), alteradoEm: Date.now() + 9e6 }] }); assert.deepEqual([r.ok, r.recusados], [true, []]);
  await juntar(); assert.deepEqual(b.D.tema(n.id).perguntas, n.perguntas);
});

test('planilha com o servidor antigo: tema que voltou em branco é devolvido inteiro', async () => {
  const { a, b } = await dois(), n = await guardar(a);
  await b.D.mesclar({ livros: [{ ...n, alteradoEm: n.alteradoEm }] });
  await b.D.mesclar({ livros: [{ ...comoLivroEmBranco(n), alteradoEm: n.alteradoEm + 50 }] });
  assert.deepEqual(b.D.tema(n.id).perguntas, n.perguntas); assert.equal(b.D.livros().length, 0);
  assert.ok(b.D.pendentes().livros[0].alteradoEm > n.alteradoEm + 50, 'volta a subir por cima do que veio em branco');
});

test('depois de atualizar o app, o aparelho que tinha o tema em branco o recebe inteiro', async () => {
  const { p, a, b, juntar } = await dois(), n = await guardar(a); await juntar();
  // como a versão antiga deixou: registro em branco no banco e a conexão sem a marca do formato novo
  await b.banco.gravar('livros', [[n.id, { ...comoLivroEmBranco(n), _pendente: false, _base: null }]]);
  const { formato, ...c } = b.D.preferencia('sincronizacao'); assert.equal(formato, 2); await b.D.salvarPreferencia('sincronizacao', c);
  await b.D.abrir(b.banco); assert.deepEqual([b.D.livros().length, b.D.questoes().length], [0, 0]);
  await b.S.sincronizar(p); assert.deepEqual(b.D.tema(n.id).perguntas, n.perguntas);
});

test('livro apagado deixa a base com o nome; nome corrigido chega à base; nome vindo do Obsidian não muda', async () => {
  const x = await aparelho(), l = await x.D.salvarLivro({ titulo: 'Teoria', autores: ['Bohumil Med'] }), n = await guardar(x), id = n.perguntas[0].id;
  await x.D.mudarTema(n.id, t => Q.mudarPergunta(t, id, { bases: [{ ...n.perguntas[0].bases[0], livroId: l.id }, Q.novaBase({ livroId: l.id, titulo: 'Teoria', autor: 'Bohumil Med' })] }));
  await x.D.salvarLivro({ id: l.id, titulo: 'Teoria da música' }); await x.D.apagarLivro(l.id);
  const bases = x.D.tema(n.id).perguntas[0].bases;
  assert.deepEqual(bases.map(b => b.titulo), ['Teoria da Música', 'Teoria da música']);
  assert.deepEqual(bases.map(Q.escreverBase), ['[[Teoria da Música \u2014 Bohumil Med]] (compassos)', '[[Teoria da música \u2014 Bohumil Med]]']);
});

test('a cópia de segurança leva e traz os temas', async () => {
  const a = await aparelho(), b = await aparelho(), n = await guardar(a);
  const c = await b.C.importarJSON(a.C.exportarJSON()); assert.equal(c.temas, 1); assert.deepEqual(b.D.tema(n.id).perguntas, n.perguntas);
  assert.equal((await b.C.importarJSON(a.C.exportarJSON())).temas, 0);
});

test('regra 39: nenhuma cobrança nem elogio nas telas de aprendizados', () => {
  for (const f of ['aprendizados', 'pergunta', 'voz']) {
    const falas = [...readFileSync(join(RAIZ, 'js/telas', f + '.js'), 'utf8').replace(/^\s*(\/\/|\*|\/\*).*$/gm, '').matchAll(/'([^'\n]*)'|`([^`]*)`/g)].map(m => m[1] ?? m[2]).filter(s => /[a-zà-ú]{3} /i.test(s));
    assert.ok(falas.length > 5);
    for (const s of falas) assert.doesNotMatch(s, /\d%|\bfaltam\b|\bdias\b|atrasad|parabéns|muito bem|continue assim|\bmeta\b|respondidas de|acertou/i, f + ': ' + s);
  }
});
