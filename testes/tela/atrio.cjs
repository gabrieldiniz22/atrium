// A sala no navegador. Precisa do Playwright e do app servido: npm run servir e node testes/tela/atrio.cjs
// Desenha por programa, sem placa de vídeo: cada caso leva alguns segundos. `adiantar` corre o relógio da sala.
const { chromium } = require('playwright'); const assert = require('assert/strict');
const L = [['República', 'Platão', 'Filosofia', 25, 2.2, '#24405e'], ['Fédon', 'Platão', 'Filosofia', 18, 1, '#d8cfb8'], ['Ética a Nicômaco', 'Aristóteles', 'Filosofia', 23, 2.6, '#7a2331'], ['Confissões', 'Santo Agostinho', 'Teologia e espiritualidade', 21, 3.1, '#c39a3f'], ['Suma teológica', 'São Tomás de Aquino', 'Teologia e espiritualidade', 28, 5.4, '#3c1518'], ['Vidas secas', 'Graciliano Ramos', 'Literatura', 21, 1.2, '#b5552b'], ['Sem cor nem medida', '', '', null, null, null]];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); let ok = 0, total = 0; const erros = [];
  const nova = async ({ w = 1000, h = 720, livros = L, calmo = false, sem3d = false } = {}) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, locale: 'pt-BR', reducedMotion: calmo ? 'reduce' : 'no-preference' }); await c.route(u => !/localhost/.test(u.hostname), r => r.abort());
    const p = await c.newPage(); p.on('pageerror', e => erros.push(e.message)); p.on('console', m => m.type() === 'error' && !/ERR_FAILED/.test(m.text()) && erros.push(m.text()));
    if (sem3d) await p.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g.call(this, t, ...a); }; });
    await p.goto('http://localhost:8080/#ajustes'); await p.waitForTimeout(300);
    await p.evaluate(async L => { const D = await import('/js/dados.js'); await D.salvarVarios(L.map(([titulo, a, tema, altura, espessura, cor]) => ({ titulo, autores: a ? [a] : [], tema, altura, espessura, largura: altura && 14, cor }))); location.hash = '#estante'; }, livros);
    if (!sem3d) { await p.locator('.at-sala').waitFor({ timeout: 40000 }); await p.waitForFunction(async () => (await import('/js/telas/atrio.js')).atrioDeTeste()?.p, null, { timeout: 40000 }); }
    const a = (fn, x) => p.evaluate(`(async()=>{const a=(await import('/js/telas/atrio.js')).atrioDeTeste();return (${fn})(a,${JSON.stringify(x ?? null)})})()`), corre = s => a('(a,s)=>a.adiantar(s)', s);
    if (!sem3d) await corre(3);
    return { p, c, a, corre };
  };
  const onde = (a, t) => a(`(a,t)=>{const l=a.p.livros.find(l=>l.titulo===t),q=a.naTela(l.id),r=a.tela.getBoundingClientRect();return{x:q.x+r.left,y:q.y+r.top}}`, t);
  const caso = async (nome, fn) => { total++; try { await fn(); ok++; console.log('ok', nome); } catch (e) { console.log('FALHOU', nome, e.message.slice(0, 500)); } };

  await caso('apontar mostra o nome, tocar pega o livro, Escape devolve', async () => {
    const { p, c, a, corre } = await nova(); const q = await onde(a, 'Fédon'); await p.mouse.move(q.x, q.y); assert.match(await p.locator('.at-dica').innerText(), /Fédon/);
    await p.mouse.click(q.x, q.y); assert.equal(await p.locator('.at-mao h2').innerText(), 'Fédon'); assert.equal(await p.locator('.at-dica').isHidden(), true); await corre(2);
    await p.keyboard.press('ArrowRight'); assert.notEqual(await p.locator('.at-mao h2').innerText(), 'Fédon'); await p.keyboard.press('Escape'); await corre(2); assert.deepEqual(await a('a=>[a.volume.ativo,a.u.uSome.value]'), [false, 0]); await c.close();
  });
  await caso('abrir o livro, marcar como lido e acender a estrela', async () => {
    const { p, c, a, corre } = await nova(); const q = await onde(a, 'República'); await p.mouse.click(q.x, q.y); await corre(1.5); await p.getByRole('button', { name: 'Abrir o livro' }).click(); await corre(3); assert.equal(await a('a=>a.volume.abre'), 1);
    await p.getByRole('button', { name: 'Lido', exact: true }).click(); await p.waitForTimeout(300); assert.equal(await a('a=>a.u.uLidos.value'), 1); assert.equal(await p.getByRole('button', { name: 'Lido', exact: true }).getAttribute('aria-pressed'), 'true'); assert.equal(await a('a=>a.volume.abrir'), 1, 'continua aberto'); await c.close();
  });
  await caso('só com o teclado', async () => {
    const { p, c, corre } = await nova(); await p.locator('.at-palco').focus(); await p.keyboard.press('End'); assert.match(await p.locator('.at-sala [role=status]').innerText(), /Sem cor nem medida/); await p.keyboard.press('Enter'); assert.equal(await p.locator('.at-mao h2').innerText(), 'Sem cor nem medida'); await corre(1.5); await p.keyboard.press('Escape'); await corre(1.5); assert.equal(await p.evaluate(() => document.activeElement.className), 'at-palco'); await c.close();
  });
  await caso('trocar a ordem leva cada livro ao nicho certo', async () => {
    const { p, c, a, corre } = await nova(); await p.getByLabel('Critério principal').selectOption('cor'); await p.waitForTimeout(200); assert.ok(await a('a=>a.voando')); await corre(4); assert.equal(await a('a=>a.voando'), false);
    assert.deepEqual(await a('a=>a.p.vaos.map(v=>v.grupo.rotulo)').then(v => v.at(-1)), 'Sem cor informada'); assert.equal(await a('a=>a.p.lugares.size'), L.length); await c.close();
  });
  await caso('busca filtra a sala; sem resultado, a sala fica como estava', async () => {
    const { p, c, a } = await nova(); const f = p.getByLabel(/Buscar por título/); await f.fill('agostinho'); await p.waitForTimeout(400); assert.equal(await a('a=>a.p.lugares.size'), 1); await f.fill('zzzz'); await p.waitForTimeout(400); assert.equal(await a('a=>a.p.lugares.size'), 1); assert.match(await p.locator('.at-nada').innerText(), /Nenhum livro/); await f.fill(''); await p.waitForTimeout(400); assert.equal(await a('a=>a.p.lugares.size'), L.length); assert.equal(await p.locator('.at-nada').isHidden(), true); await c.close();
  });
  await caso('relógio de sol muda a hora e a cor do app; sair devolve a hora de agora', async () => {
    const { p, c, a, corre } = await nova(); const f = p.getByLabel('Hora da luz'); await f.fill('22'); await corre(4); assert.equal(await a('a=>a.hora'), 22); assert.equal(await p.evaluate(() => document.documentElement.dataset.luz), 'noite'); await f.fill('12'); assert.equal(await p.evaluate(() => document.documentElement.dataset.luz), 'dia');
    await p.evaluate(() => { location.hash = '#ajustes'; }); await p.getByRole('heading', { name: 'Ajustes' }).waitFor(); assert.equal(await a('a=>a.ligada'), false); await c.close();
  });
  await caso('movimento reduzido: nada voa', async () => { const { p, c, a } = await nova({ calmo: true }); await p.getByLabel('Critério principal').selectOption('tamanho'); await p.waitForTimeout(300); assert.equal(await a('a=>a.voando'), false); assert.equal(await a('a=>a.u.uVoo.value'), 1); await c.close(); });
  await caso('sem três dimensões, volta às lombadas', async () => { const { p, c } = await nova({ sem3d: true }); await p.locator('.es-lombada').first().waitFor({ timeout: 8000 }); assert.equal(await p.locator('.es-lombada').count(), L.length); assert.equal(await p.getByRole('button', { name: 'Ver a sala' }).count(), 0); await c.close(); });
  await caso('estante vazia convida a adicionar', async () => { const { p, c } = await nova({ livros: [] }); await p.getByRole('link', { name: 'Adicionar o primeiro livro' }).waitFor(); await c.close(); });
  await caso('livros de exemplo enchem a sala e não são guardados', async () => {
    const { p, c, a, corre } = await nova({ livros: [] }); await p.getByRole('button', { name: 'Ver com livros de exemplo' }).click(); await p.waitForFunction(async () => (await import('/js/telas/atrio.js')).atrioDeTeste().p.lugares.size > 40); await corre(4); await a('(a)=>a.avisos.aoTocar(a.p.livros[0].id)'); assert.equal(await p.getByRole('button', { name: 'Editar a ficha' }).count(), 0); await p.getByRole('button', { name: 'Quero ler' }).click(); assert.equal(await p.getByRole('button', { name: 'Quero ler' }).getAttribute('aria-pressed'), 'true');
    assert.equal(await p.evaluate(async () => (await import('/js/dados.js')).registros().length), 0); await p.keyboard.press('Escape'); await corre(2); await p.getByRole('button', { name: 'Sair do exemplo' }).click(); await p.waitForTimeout(300); assert.equal(await a('a=>a.p.lugares.size'), 0); await c.close();
  });
  await caso('360 px: nada passa da tela', async () => { const { p, c, a } = await nova({ w: 360, h: 700 }); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await a('(a)=>a.avisos.aoTocar(a.p.livros[0].id)'); const r = await p.evaluate(() => [...document.querySelectorAll('.at-mao button')].map(b => b.getBoundingClientRect()).every(r => r.left >= 0 && r.right <= innerWidth && r.height >= 44)); assert.ok(r); await c.close(); });
  console.log(ok, 'de', total, erros); await b.close(); process.exit(ok === total && !erros.length ? 0 : 1);
})();
