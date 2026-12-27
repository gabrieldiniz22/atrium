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
    if (!sem3d) { await a('a=>{a.nitidez=.35;a.medir()}'); await corre(3); }   // imagem grossa: sem placa de vídeo, é o que deixa o teste andar
    return { p, c, a, corre };
  };
  const onde = (a, t) => a(`(a,t)=>{const l=a.p.livros.find(l=>l.titulo===t),q=a.naTela(l.id),r=a.tela.getBoundingClientRect();return{x:q.x+r.left,y:q.y+r.top}}`, t);
  /** Abre o campo escondido e escolhe o critério. */
  const ordenarPor = async (p, nome) => { await p.getByRole('button', { name: /^Ordenar/ }).click(); await p.getByRole('radio', { name: nome, exact: true }).check(); };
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
    const { p, c, a, corre } = await nova(); assert.equal(await p.getByText('Ordenar por').isVisible(), false, 'escondido até o toque'); await ordenarPor(p, 'Cor'); await p.waitForTimeout(200); assert.ok(await a('a=>a.voando')); await corre(4); assert.equal(await a('a=>a.voando'), false);
    assert.deepEqual(await a('a=>a.p.vaos.map(v=>v.grupo.rotulo)').then(v => v.at(-1)), 'Sem cor informada'); assert.equal(await a('a=>a.p.lugares.size'), L.length);
    await p.keyboard.press('Escape'); await p.getByText('Ordenar por').waitFor({ state: 'hidden', timeout: 5000 }); assert.match(await p.getByRole('button', { name: /^Ordenar/ }).getAttribute('aria-label'), /por cor e, dentro dela, por tamanho/); await c.close();
  });
  await caso('filtro ligado fica à vista e sai com um toque', async () => {
    const { p, c, a } = await nova(); await p.getByRole('button', { name: /^Ordenar/ }).click(); await p.getByLabel('Mostrar por tema').selectOption({ label: 'Literatura' }); await p.waitForTimeout(300); assert.equal(await a('a=>a.p.lugares.size'), 1); await p.keyboard.press('Escape'); await p.getByRole('button', { name: /Mostrando Literatura/ }).click(); await p.waitForTimeout(300); assert.equal(await a('a=>a.p.lugares.size'), L.length); await c.close();
  });
  await caso('busca filtra a sala; sem resultado, a sala fica como estava', async () => {
    const { p, c, a } = await nova(); const f = p.getByLabel(/Buscar por título/); await f.fill('agostinho'); await p.waitForTimeout(400); assert.equal(await a('a=>a.p.lugares.size'), 1); await f.fill('zzzz'); await p.waitForTimeout(400); assert.equal(await a('a=>a.p.lugares.size'), 1); assert.match(await p.locator('.at-nada').innerText(), /Nenhum livro/); await f.fill(''); await p.waitForTimeout(400); assert.equal(await a('a=>a.p.lugares.size'), L.length); assert.equal(await p.locator('.at-nada').isHidden(), true); await c.close();
  });
  await caso('é sempre noite, com uma tocha acesa em cada coluna, e sair desliga a sala', async () => {
    const { p, c, a, corre } = await nova(); assert.equal(await p.evaluate(() => getComputedStyle(document.documentElement).colorScheme), 'dark'); assert.equal(await p.getByLabel('Hora da luz').count(), 0);
    assert.equal(await a('a=>a.chamas.geometry.attributes.position.count'), 4 * await a('a=>a.p.n')); const antes = await a('a=>a.u.uFogo.value'); await corre(1); assert.ok(await a('a=>a.u.uFogo.value') > antes, 'o fogo se mexe');
    await p.evaluate(() => { location.hash = '#ajustes'; }); await p.getByRole('heading', { name: 'Ajustes' }).waitFor(); assert.equal(await a('a=>a.ligada'), false); assert.equal(await p.getByRole('heading', { name: 'Luz' }).count(), 0); await c.close();
  });
  for (const [w, h] of [[390, 800], [1280, 760]]) await caso(`${w} px: as setas ficam no mesmo lugar em todos os nichos`, async () => {
    const { p, c } = await nova({ w, h }); const antes = p.getByRole('button', { name: 'Nicho anterior' }), depois = p.getByRole('button', { name: 'Próximo nicho' }), lugar = async () => JSON.stringify([await antes.boundingBox(), await depois.boundingBox()]), nomes = new Set(), onde = await lugar();
    for (let i = 0; i < 6; i++) { nomes.add(await p.locator('.at-placa .at-nome').innerText()); await depois.click(); assert.equal(await lugar(), onde); } assert.ok(nomes.has('Teologia e espiritualidade') && nomes.has('Jardim')); await c.close();
  });
  await caso('o nome do nicho abre a lista, que leva direto ao tema', async () => {
    const { p, c, a } = await nova(); await p.locator('.at-placa').click(); await p.locator('.at-lista').getByRole('button', { name: /Literatura/ }).click(); assert.equal(await p.locator('.at-placa .at-nome').innerText(), 'Literatura'); assert.equal(await a('a=>a.p.vaos[a.vao].grupo.rotulo'), 'Literatura'); await c.close();
  });
  const noNicho = (a, v, y) => a(`(a,[v,y])=>{const q=a.pontoNaTela(v,.36,y),r=a.tela.getBoundingClientRect();return{x:q.x+r.left,y:q.y+r.top}}`, [v, y]);
  await caso('zoom só nas prateleiras com livros: no resto a sala não chega perto', async () => {
    const { p, c, a, corre } = await nova(); const vao = await a('a=>a.vao'), longe = await a('a=>a.longe'), area = await a('a=>a.areas[a.vao]');
    for (const y of [2.4, .62]) { const q = await noNicho(a, vao, y); await p.mouse.click(q.x, q.y); await corre(1); assert.equal(await a('a=>a.quer.d'), longe, 'placa e prateleira sem livros'); }
    const jardim = await noNicho(a, await a('a=>a.p.n-1'), 1.4); await p.mouse.click(jardim.x, jardim.y); await corre(2); assert.equal(await a('a=>a.quer.d'), longe, 'jardim'); assert.equal(await a('a=>a.vao'), await a('a=>a.p.n-1'));
    await p.keyboard.down('Control'); await p.mouse.move(500, 300); await p.mouse.wheel(0, -400); await p.waitForTimeout(300); await p.keyboard.up('Control'); assert.equal(await a('a=>a.quer.d'), longe, 'roda no jardim');
    await a('(a,v)=>a.virar(v)', vao); await corre(2); const q = await noNicho(a, vao, (area.pe + area.topo) / 2 + .1); await p.mouse.click(q.x, q.y); assert.ok(await a('a=>a.perto')); await corre(2);
    await p.mouse.move(500, 300); await p.mouse.down(); await p.mouse.move(500, 680, { steps: 6 }); await p.mouse.up(); await corre(1); const y = await a('a=>a.quer.y'); assert.ok(y <= area.y1 + 1e-6 && y >= area.y0 - 1e-6, 'arrastar não sai dos livros');
    await p.getByRole('button', { name: 'Voltar à sala' }).click(); assert.equal(await a('a=>a.perto'), false);
    await a('(a,v)=>a.virar(v,{perto:true})', vao); await corre(2); const vaga = await noNicho(a, vao, area.pe - .05); await p.mouse.dblclick(vaga.x, vaga.y); assert.equal(await a('a=>a.perto'), false, 'dois toques fora de um livro afastam'); await c.close();
  });
  await caso('de perto, a seta passa ao nicho vizinho sem se afastar', async () => {
    const { p, c, a, corre } = await nova(); await a('a=>a.irAte(a.p.livros[0].id)'); await corre(1); await p.getByRole('button', { name: 'Próximo nicho' }).click(); assert.ok(await a('a=>a.perto')); await p.getByRole('button', { name: 'Nicho anterior' }).click(); await p.getByRole('button', { name: 'Nicho anterior' }).click(); assert.equal(await a('a=>a.perto'), false, 'no jardim não há o que ver de perto'); await c.close();
  });
  await caso('dois cliques não selecionam texto, e no livro valem um', async () => {
    const { p, c, a, corre } = await nova({ w: 390, h: 800 }); const selecao = () => p.evaluate(() => String(getSelection()));
    for (const alvo of ['.at-placa .at-nome', '.at-conta', '.at-ensina', '.at-seta', '.at-palco', '#navegacao a']) { await p.locator(alvo).first().dblclick({ force: true }); assert.equal(await selecao(), '', alvo); if (alvo === '.at-placa .at-nome') await p.keyboard.press('Escape'); }
    await p.evaluate(() => { location.hash = '#estante'; }); await a('a=>{a.volume.largar(null,null);a.virar(0)}'); await corre(3); await p.keyboard.press('Escape'); const q = await onde(a, 'República'); await a('(a)=>a.irAte(a.p.livros.find(l=>l.titulo==="República").id)'); await corre(3); const r = await onde(a, 'República'); await p.mouse.dblclick(r.x, r.y); await corre(1.5); assert.equal(await p.locator('.at-mao h2').innerText(), 'República'); assert.equal(await a('a=>a.volume.abrir'), 0, 'o segundo clique não abre nem devolve'); assert.equal(await selecao(), ''); await c.close();
  });
  await caso('movimento reduzido: nada voa', async () => { const { p, c, a } = await nova({ calmo: true }); await ordenarPor(p, 'Tamanho'); await p.waitForTimeout(300); assert.equal(await a('a=>a.voando'), false); assert.equal(await a('a=>a.u.uVoo.value'), 1); await c.close(); });
  await caso('sem três dimensões, volta às lombadas', async () => { const { p, c } = await nova({ sem3d: true }); await p.locator('.es-lombada').first().waitFor({ timeout: 8000 }); assert.equal(await p.locator('.es-lombada').count(), L.length); assert.equal(await p.getByRole('button', { name: 'Ver a sala' }).count(), 0); await c.close(); });
  await caso('estante vazia convida a adicionar', async () => { const { p, c } = await nova({ livros: [] }); await p.getByRole('link', { name: 'Adicionar o primeiro livro' }).waitFor(); await c.close(); });
  await caso('livros de exemplo enchem a sala e não são guardados', async () => {
    const { p, c, a, corre } = await nova({ livros: [] }); await p.getByRole('button', { name: 'Ver com livros de exemplo' }).click(); await p.waitForFunction(async () => (await import('/js/telas/atrio.js')).atrioDeTeste().p.lugares.size > 40); await corre(4); await a('(a)=>a.avisos.aoTocar(a.p.livros[0].id)'); assert.equal(await p.getByRole('button', { name: 'Editar a ficha' }).count(), 0); await p.getByRole('button', { name: 'Quero ler' }).click(); assert.equal(await p.getByRole('button', { name: 'Quero ler' }).getAttribute('aria-pressed'), 'true');
    assert.equal(await p.evaluate(async () => (await import('/js/dados.js')).registros().length), 0); await p.keyboard.press('Escape'); await corre(2); await p.getByRole('button', { name: 'Sair do exemplo' }).click(); await p.waitForTimeout(300); assert.equal(await a('a=>a.p.lugares.size'), 0); await c.close();
  });
  await caso('360 px: nada passa da tela', async () => { const { p, c, a } = await nova({ w: 360, h: 700 }); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await a('(a)=>a.avisos.aoTocar(a.p.livros[0].id)'); const r = await p.evaluate(() => [...document.querySelectorAll('.at-mao button')].map(b => b.getBoundingClientRect()).every(r => r.left >= 0 && r.right <= innerWidth && r.height >= 44)); assert.ok(r); await c.close(); });
  await caso('menu suspenso no celular: Mais abre, Escape fecha, o livro na mão o esconde', async () => {
    const { p, c, a, corre } = await nova({ w: 390, h: 800 }); const mais = p.getByRole('button', { name: 'Mais', exact: true }), ajustes = p.getByRole('link', { name: 'Ajustes' }); assert.equal(await ajustes.isVisible(), false);
    await mais.click(); await p.waitForTimeout(400); assert.ok(await ajustes.isVisible()); assert.equal(await mais.getAttribute('aria-expanded'), 'true'); await p.keyboard.press('Escape'); await ajustes.waitFor({ state: 'hidden', timeout: 5000 });
    await a('(a)=>a.avisos.aoTocar(a.p.livros[0].id)'); await mais.waitFor({ state: 'hidden', timeout: 8000 }); await p.getByRole('button', { name: 'Devolver à estante' }).click(); await corre(2); await mais.waitFor({ timeout: 8000 });
    const r = await p.evaluate(() => [...document.querySelectorAll('.nav-capsula > a, .nav-abre, .nav-adicionar')].map(x => x.getBoundingClientRect()).every(r => r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= innerWidth)); assert.ok(r); await c.close();
  });
  console.log(ok, 'de', total, erros); await b.close(); process.exit(ok === total && !erros.length ? 0 : 1);
})();
