// O gesto de voltar (regra 49). Precisa do Playwright e do app servido: npm run servir e node testes/tela/voltar.cjs
const { chromium } = require('playwright'); const assert = require('assert/strict');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); let ok = 0, total = 0; const erros = [];
  const c = await b.newContext({ viewport: { width: 390, height: 760 }, locale: 'pt-BR' }); await c.route(u => !/localhost/.test(u.hostname), r => r.abort());
  const p = await c.newPage(); p.on('pageerror', e => erros.push(e.message));
  const abertas = () => p.locator('dialog[open]').count(), onde = () => p.evaluate(() => location.hash), ir = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(400); }, volta = async () => { await p.evaluate(() => history.back()); await p.waitForTimeout(400); };
  const caso = async (nome, fn) => { total++; try { await fn(); ok++; console.log('ok', nome); } catch (e) { console.log('FALHOU', nome, e.message.slice(0, 500)); } };
  await p.goto('http://localhost:8080/#ajustes'); await p.waitForTimeout(400);
  await p.evaluate(async () => { const D = await import('/js/dados.js'); await D.salvarVarios([{ titulo: 'República', autores: ['Platão'], tema: 'Filosofia', altura: 25, espessura: 2, largura: 14, cor: '#24405e' }, { titulo: 'Fédon', autores: ['Platão'], tema: 'Filosofia', altura: 18, espessura: 1, largura: 12, cor: '#d8cfb8' }]); });
  const nova = p.getByRole('button', { name: 'Criar um tema' });
  await caso('fecha a folha e fica na mesma tela', async () => { await ir('#aprendizados'); await nova.click(); await p.waitForTimeout(300); await volta(); assert.equal(await abertas(), 0); assert.equal(await onde(), '#aprendizados'); });
  await caso('folha já fechada pelo botão não prende o voltar', async () => { await nova.click(); await p.getByRole('button', { name: 'Fechar' }).click(); await p.waitForTimeout(300); await volta(); assert.equal(await onde(), '#ajustes'); });
  await caso('com texto escrito, pergunta antes de fechar', async () => {
    await ir('#aprendizados'); await nova.click(); await p.locator('dialog input').first().fill('Texto'); await volta(); assert.equal(await abertas(), 2); await volta(); assert.equal(await abertas(), 1, 'só a pergunta fecha'); await volta(); await p.getByRole('button', { name: 'Fechar sem guardar' }).click(); await p.waitForTimeout(300); assert.equal(await abertas(), 0); assert.equal(await onde(), '#aprendizados');
  });
  await caso('na sala: devolve o livro, depois se afasta, depois troca de tela', async () => {
    await ir('#estante'); await p.waitForFunction(async () => (await import('/js/telas/atrio.js')).atrioDeTeste()?.p, null, { timeout: 40000 }); const a = f => p.evaluate(`(async()=>{const a=(await import('/js/telas/atrio.js')).atrioDeTeste();return (${f})(a)})()`);
    await a('a=>{a.nitidez=.35;a.medir();a.adiantar(3)}'); await a('a=>{a.virar(0,{perto:true});a.avisos.aoVirar();a.avisos.aoTocar(a.p.livros[0].id)}'); await a('a=>a.adiantar(2)'); assert.ok(await p.locator('.at-mao').isVisible());
    await volta(); assert.equal(await p.locator('.at-mao').isVisible(), false); assert.ok(await a('a=>a.perto')); await volta(); assert.equal(await a('a=>a.perto'), false); assert.equal(await onde(), '#estante'); await volta(); assert.equal(await onde(), '#aprendizados');
  });
  console.log(ok, 'de', total, erros); await b.close(); process.exit(ok === total && !erros.length ? 0 : 1);
})();
