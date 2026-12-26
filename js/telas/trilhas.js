// Trilhas: todas, uma, e olhar para trás.
import { h, icone, aviso } from '../ui.js';
import { novoLivro, medidasDe } from '../modelo.js';
import { livros, trilha as lerTrilha, trilhas, biblioteca, salvarVarios, aoMudar } from '../dados.js';
import * as T from '../trilhas.js';
import { trilhaSugerida } from '../vitrine.js';
import { ondeEncontrar } from '../arrumar.js';
import { mesmoLivro } from '../busca.js';
import { preencherLombada } from './estante.js';
import { criarCena, noComputador } from './tabua.js';
import { endereco, encerrar, folhaAberto, folhaDeFora, folhaEditar, folhaEscolher, folhaJuntar, folhaNova, folhaParar, folhaPasso, livroDe, mudar, nomeDe, paraJuntar, PARA, passar, porExtenso, trocar } from './passo.js';

const botao = (texto, fn, props = {}) => h('button', { type: 'button', onclick: fn, ...props }, texto);
const principal = { class: 'principal', 'data-foco': 'principal' };
const autorDe = p => livroDe(p)?.autores.join(', ') || p.autor;

export function montar(el) {
  const q = new URLSearchParams(location.hash.split('?')[1] || ''), id = q.get('t');
  if (!id) return telaTodas(el);
  if (!lerTrilha(id)) return telaPerdida(el);
  return q.get('ver') === 'fim' ? telaFim(el, id) : telaTrilha(el, id);
}

/** Chama `fn` quando os dados ou a largura mudam. Devolve a função que para. */
function acompanhar(el, fn) {
  let largura = el.clientWidth;
  const parar = aoMudar(fn), observador = new ResizeObserver(() => { if (el.clientWidth !== largura) { largura = el.clientWidth; fn(); } });
  observador.observe(el);
  if (document.fonts && !document.fonts.check('650 14px Archivo')) document.fonts.load('650 14px Archivo').then(() => el.isConnected && fn());
  return () => { parar(); observador.disconnect(); };
}
/** Redesenha um pedaço sem perder o foco de quem usa o teclado. */
function trocarFilhos(el, ...filhos) {
  const chave = el.contains(document.activeElement) && document.activeElement.dataset.foco;
  el.replaceChildren(...filhos.flat(Infinity).filter(Boolean));
  if (chave) (el.querySelector(`[data-foco="${CSS.escape(chave)}"]:not(:disabled)`) || el.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true });
}

function telaPerdida(el) {
  el.append(h('header', {}, h('h1', {}, 'Trilhas')), h('p', {}, 'Esta trilha não está mais aqui. Ela pode ter sido apagada em outro aparelho.'),
    h('div', { class: 'acoes secao' }, h('a', { class: 'botao', href: '#trilhas' }, 'Ver todas as trilhas')));
}

/* ---------- todas ---------- */

function telaTodas(el) {
  const nova = botao('Nova trilha', () => folhaNova()), corpo = h('div', {});
  el.append(h('header', {}, h('h1', {}, 'Trilhas'), nova), corpo);
  const cenas = new Map();   // a cena de cada trilha fica de um desenho para o outro

  function cartao(t) {
    const a = T.agora(t), trecho = a.trecho || T.trechosDe(t).at(-1);
    if (!cenas.has(t.id)) cenas.set(t.id, criarCena({ teto: 6.4, piso: 3.5, uma: true, recuo: 20, minimo: 70 }));
    const linha = t.encerradaEm ? `Encerrada em ${porExtenso(t.encerradaEm, true)}` : !t.passos.length ? 'Sem livros ainda'
      : a.passo ? (a.passo.estado ? 'Em leitura: ' : 'O próximo: ') + nomeDe(a.passo) : 'Todos os passos estão na pilha';
    return { t, trecho, el: h('a', { href: endereco(t.id), 'data-foco': t.id }, cenas.get(t.id), t.pergunta && h('p', {}, t.pergunta), h('small', {}, linha)) };
  }
  function desenhar() {
    const todas = trilhas(), porMexida = (a, b) => b.alteradoEm - a.alteradoEm, lendo = t => t.passos.some(p => p.estado === 'lendo');
    nova.hidden = !todas.length;
    if (!todas.length) return trocarFilhos(corpo, desenharVazia());
    const abertas = todas.filter(t => !t.encerradaEm).sort((a, b) => lendo(b) - lendo(a) || porMexida(a, b)).map(cartao);
    const encerradas = todas.filter(t => t.encerradaEm).sort(porMexida).map(cartao);
    trocarFilhos(corpo, abertas.length && h('div', { class: 'tr-todas' }, abertas.map(c => c.el)),
      encerradas.length && h('section', { class: 'secao' }, h('h2', {}, 'Encerradas'), h('div', { class: 'tr-todas' }, encerradas.map(c => c.el))));
    for (const c of [...abertas, ...encerradas]) cenas.get(c.t.id).desenhar(c.trecho.passos, livroDe, { nome: c.t.nome });
    return null;
  }
  function desenharVazia() {
    const meus = livros();
    if (!meus.length) return h('div', { class: 'tr-convite' }, h('h2', {}, 'Primeiro, os livros'), h('p', {}, 'A trilha usa os livros da sua estante. Adicione alguns e volte aqui.'), h('div', { class: 'acoes' }, h('a', { class: 'botao principal', href: '#adicionar' }, 'Adicionar livros')));
    const s = trilhaSugerida(meus, biblioteca());
    if (!s) return h('div', { class: 'tr-convite' }, h('h2', {}, 'Nenhuma trilha ainda'), h('p', {}, 'Uma trilha é uma fila de livros com um motivo: uma pergunta, um assunto, um autor que você quer conhecer.'), h('div', { class: 'acoes' }, botao('Montar uma trilha', () => folhaNova(), principal)));
    const nome = `${s.tema} pela época`, passos = s.livros.map(l => T.novoPasso(T.passoDoLivro(l))), cena = criarCena({ teto: () => (noComputador() ? 13 : 9.6), recuo: 0 });
    queueMicrotask(() => cena.isConnected && cena.desenhar(passos, livroDe, { nome }));
    return h('div', { class: 'tr-convite' }, h('p', {}, 'Uma trilha é uma fila de livros com um motivo. Com os seus, poderia ser esta:'),
      h('div', { class: 'tr-quadro tr-so' }, cena), h('p', {}, 'É só um começo. Você muda a ordem, tira e põe livros quando quiser.'),
      h('div', { class: 'acoes' }, botao('Começar com estes', async () => {
        const [t] = await salvarVarios([T.porPassos(T.novaTrilha({ nome }), passos)]).catch(e => { console.error(e); aviso('Não foi possível guardar. Tente de novo.'); return []; });
        if (t) location.hash = endereco(t.id);
      }, principal), botao('Montar do zero', () => folhaNova())));
  }
  desenhar();
  return acompanhar(el, desenhar);
}

/* ---------- uma ---------- */

function telaTrilha(el, id) {
  let t = lerTrilha(id), trechoId = null, frase = null, ordenando = false, soltar = '';
  const titulo = h('h1', { tabindex: '-1' }), pergunta = h('p', { class: 'tr-pergunta' });
  const cena = criarCena({ teto: () => (noComputador() ? 13 : 9.6), minimo: 120 });
  const guardada = h('div', { class: 'tr-frase' }), painel = h('div', { class: 'tr-painel' }), lista = h('div', {}), resto = h('div', {}), ordem = h('div', { hidden: true, 'data-tr-ordem': true });
  const quadro = h('div', { class: 'tr-quadro' }, h('div', {}, cena), h('div', { class: 'tr-agora' }, guardada, painel));
  const corpo = h('div', {}, quadro, lista, resto);
  el.append(h('a', { class: 'tr-voltar', href: '#trilhas' }, 'Todas as trilhas'), h('header', {}, titulo), pergunta, corpo, ordem);
  const outras = new Map();   // cenas dos outros trechos

  const trechoAtual = () => {
    const ts = T.trechosDe(t);
    if (!ts.some(x => x.id === trechoId)) trechoId = (T.agora(t).trecho || ts.at(-1)).id;
    return ts.find(x => x.id === trechoId);
  };

  /* o painel: o que está em leitura, ou o próximo */
  const comecar = p => { soltar = p.id; passar(id, p, 'lendo'); };
  async function terminei(p, dia) {
    if (await passar(id, p, 'lido', { texto: `${nomeDe(p)} foi para a pilha.`, dia })) pedirFrase(p, 'nota');
  }
  /** Um campo que fica até a pessoa sair da tela. Não abre janela, não pede confirmação e não segura o passo seguinte. */
  function pedirFrase(p, nome) {
    const c = h('textarea', { rows: 2, maxlength: nome === 'nota' ? 600 : 80, class: 'tr-curto' }), rotulo = nome === 'nota' ? `Uma frase para guardar sobre ${nomeDe(p)}, se quiser` : `Até onde você foi em ${nomeDe(p)}, se quiser`;
    c.value = p[nome];
    const salvar = () => mudar(id, x => (x.passos.find(y => y.id === p.id)?.[nome] === c.value.trim() ? null : T.mudarPasso(x, p.id, { [nome]: c.value })));
    c.addEventListener('change', salvar);
    frase = { id: p.id, salvar: () => c.value.trim() !== p[nome] && salvar() };
    const idC = 'tr-frase'; c.id = idC;
    guardada.replaceChildren(h('div', { class: 'campo' }, h('label', { for: idC }, rotulo), c));
  }

  function bloco(p, trecho) {
    const l = livroDe(p), lendo = p.estado === 'lendo', n = trecho.passos.findIndex(x => x.id === p.id) + 1;
    const cima = h('small', { class: 'numero' }, `Passo ${n} de ${trecho.passos.length}, ${lendo ? 'em leitura' : 'o próximo'}`), nome = h('h2', {}, nomeDe(p));
    const detalhe = [autorDe(p), p.parte].filter(Boolean).join(', '), miolo = [], bs = [];
    const praLer = props => botao('Começar a ler', () => comecar(p), props), trocarBotao = () => botao('Trocar', () => trocar(id, p), { 'data-foco': 'trocar' });
    if (lendo) bs.push(botao('Terminei', () => terminei(p), principal), botao('Parar aqui', () => folhaParar(id, p, estado => { if (estado === 'parte') pedirFrase(p, 'parte'); }), { 'data-foco': 'parar' }));
    else if (l) {
      const onde = ondeEncontrar(l, livros(), biblioteca().moveis);
      if (onde) miolo.push(h('p', {}, `Onde está: ${onde}.`));
      if (l.status === 'lido' && !p.parte) { miolo.push(h('p', {}, 'Você já marcou este livro como lido.')); bs.push(botao('Contar como lido', () => terminei(p, ''), principal), praLer()); }
      else bs.push(praLer(principal), trocarBotao());
    } else if (p.titulo) {
      const meu = mesmoLivro({ titulo: p.titulo, autores: p.autor ? [p.autor] : [] }, livros());
      miolo.push(h('p', {}, meu ? 'Este livro já está na sua estante.' : p.livroId ? 'Este livro saiu da estante.' : 'Você ainda não tem este livro na estante.'));
      if (meu) bs.push(botao('Usar o da estante', () => mudar(id, x => T.mudarPasso(x, p.id, T.passoDoLivro(meu))), principal), praLer());
      else bs.push(praLer(principal), trocarBotao());
    } else bs.push(botao('Escolher o livro', () => trocar(id, p), principal), botao('Deixar este passo', () => passar(id, p, 'deixado', { texto: 'O passo foi para a pilha.' }), { 'data-foco': 'trocar' }));
    return h('section', { class: 'tr-bloco' }, cima, nome, detalhe && h('p', {}, detalhe), miolo, p.para && h('small', {}, `${T.NOME_PARA[p.para]}: ${PARA[p.para][0].toLowerCase()}${PARA[p.para].slice(1)}`), h('div', { class: 'acoes' }, bs));
  }

  function desenharPainel(trecho) {
    const olhar = props => h('a', { class: 'botao' + (props ? ' principal' : ''), href: endereco(id, true), 'data-foco': 'olhar' }, 'Olhar para trás');
    const recado = (texto, ...bs) => trocarFilhos(painel, h('section', { class: 'tr-bloco' }, h('p', { class: 'tr-recado' }, texto), h('div', { class: 'acoes' }, bs)));
    if (t.encerradaEm) return recado(`Encerrada em ${porExtenso(t.encerradaEm, true)}.`, t.passos.some(T.fechado) && olhar(true), botao('Reabrir a trilha', () => encerrar(id, false), { 'data-foco': 'reabrir' }));
    if (!t.passos.length) return trocarFilhos(painel, desenharComeco());
    const lendo = trecho.passos.filter(p => p.estado === 'lendo'), proximo = trecho.passos.find(p => !p.estado);
    if (lendo.length || proximo) return trocarFilhos(painel, (lendo.length ? lendo : [proximo]).map(p => bloco(p, trecho)));
    const seguinte = T.agora(t).trecho, i = T.trechosDe(t).findIndex(x => x.id === trecho.id);
    if (seguinte) return recado(`Você terminou o trecho ${T.nomeDoTrecho(trecho, i)}.`, botao('Ver o trecho seguinte', () => { trechoId = seguinte.id; guardada.replaceChildren(); frase?.salvar(); frase = null; desenhar(); }, principal));
    return recado('Todos os passos estão na pilha.', olhar(true), botao('Pôr livros da estante', () => folhaEscolher(id), { 'data-foco': 'por' }));
  }

  function desenharComeco() {
    const linha = (nome, explicacao, caminho) => h('button', { type: 'button', class: 'tr-linha', 'data-foco': caminho, onclick: () => folhaEscolher(id, { caminho }) }, h('strong', {}, nome), h('small', {}, explicacao));
    return h('section', { class: 'tr-bloco' }, h('h2', {}, 'Por onde começar'), h('div', { class: 'tr-linhas' },
      t.pergunta && linha('Pela pergunta', 'Primeiro os seus livros que falam dela.', 'pergunta'),
      linha('Pelos fundamentos', 'Primeiro o que você já leu e os livros curtos, que abrem o assunto.', 'curtos'),
      linha('Pela época', 'Do autor mais antigo ao mais novo.', 'epoca'),
      linha('Do meu jeito', 'Todos os livros, por tema.', 'tema')));
  }

  /* os passos, um por linha */
  function linhaDoPasso(p) {
    const l = livroDe(p), quando = T.fechado(p) && p.fim ? `${T.SITUACAO[p.estado]} em ${porExtenso(p.fim)}` : T.SITUACAO[p.estado];
    const situacao = p.estado === 'parte' && p.fim ? `Lido em parte, ${porExtenso(p.fim)}` : quando, detalhe = [autorDe(p), p.parte].filter(Boolean).join(', ');
    return h('li', {}, h('button', { type: 'button', class: 'tr-passo', 'data-foco': 'p' + p.id, onclick: () => folhaPasso(id, p.id) },
      h('span', { class: 'tr-marca' + (T.fechado(p) ? ' tr-foi' : p.estado ? ' tr-le' : ''), 'aria-hidden': 'true', style: { '--cor': l ? l.cor || 'var(--es-cru)' : 'var(--papel)' } }),
      h('span', {}, h('strong', {}, nomeDe(p)), h('small', {}, h('span', { class: p.estado ? '' : 'es-oculto' }, situacao + (detalhe ? ', ' : '')), detalhe))));
  }
  const passosDe = trecho => h('ol', { class: 'tr-passos' }, trecho.passos.map(linhaDoPasso));

  function desenharLista(trecho) {
    const mesa = !t.encerradaEm && paraJuntar(trecho.passos).length > 1;
    trocarFilhos(lista, trecho.passos.length > 0 && passosDe(trecho),
      h('div', { class: 'acoes tr-acoes' },
        t.passos.length > 0 && botao('Pôr livros da estante', () => folhaEscolher(id, { trecho: trechoId }), { 'data-foco': 'por2' }),
        botao('Livro que ainda não tenho', () => folhaDeFora(id, trechoId), { 'data-foco': 'fora' }), botao('Passo em aberto', () => folhaAberto(id, trechoId), { 'data-foco': 'aberto' }),
        mesa && botao('Juntar os livros na mesa', () => folhaJuntar(trecho.passos), { 'data-foco': 'mesa' })),
      h('div', { class: 'acoes tr-acoes' },
        t.passos.length > 1 && botao('Mudar a ordem', () => { ordenando = true; desenhar(); ordem.querySelector('button, input')?.focus(); scrollTo(0, 0); }, { class: 'simples', 'data-foco': 'ordem' }),
        botao('Editar a trilha', () => folhaEditar(id), { class: 'simples', 'data-foco': 'editar' }),
        t.passos.some(T.fechado) && T.agora(t).passo && t.encerradaEm && h('a', { class: 'botao', href: endereco(id, true) }, 'Olhar para trás')));
  }

  function desenharResto(trecho) {
    const ts = T.trechosDe(t), abertos = new Set([...resto.querySelectorAll('details[open]')].map(d => d.dataset.trecho));
    trocarFilhos(resto, ts.filter(x => x.id !== trecho.id).map(x => {
      if (!outras.has(x.id)) outras.set(x.id, criarCena({ teto: () => (noComputador() ? 13 : 9.6), minimo: 60 }));
      return h('details', { class: 'tr-resto', 'data-trecho': x.id, open: abertos.has(x.id) }, h('summary', { 'data-foco': 't' + x.id }, h('div', { class: 'tr-quadro tr-so' }, outras.get(x.id))), passosDe(x));
    }));
    ts.forEach((x, i) => { if (x.id !== trecho.id) outras.get(x.id).desenhar(x.passos, livroDe, { nome: T.nomeDoTrecho(x, i) }); });
  }

  /* mudar a ordem */
  function desenharOrdem() {
    const ts = T.trechosDe(t), total = t.passos.length, comprido = ts.find(x => x.passos.length > 7);
    const andar = (p, s) => mudar(id, x => T.andarPasso(x, p.id, s));
    let n = 0;
    trocarFilhos(ordem, h('h2', {}, 'Mudar a ordem'),
      comprido && h('p', {}, 'Trilha comprida fica mais leve em trechos. Toque no passo em que o próximo começa.'),
      ts.map((x, i) => [
        t.trechos.length > 0 && h('div', { class: 'tr-nome-trecho' },
          h('input', { type: 'text', maxlength: 60, value: x.nome, placeholder: T.nomeDoTrecho({ nome: '' }, i), 'aria-label': `Nome do ${T.nomeDoTrecho({ nome: '' }, i).toLowerCase()}`, 'data-foco': 'n' + x.id, onchange: e => { const v = e.target.value; mudar(id, y => ({ ...y, trechos: y.trechos.map(z => (z.id === x.id ? { ...z, nome: v } : z)) })); } }),
          i > 0 && botao('Juntar ao anterior', () => mudar(id, y => T.tirarTrecho(y, x.id)), { class: 'simples', 'data-foco': 'j' + x.id })),
        h('ol', { class: 'tr-ordem' }, x.passos.map((p, k) => {
          const i2 = n++, nome = nomeDe(p);
          return h('li', {}, x === comprido && k > 0
            ? h('button', { type: 'button', class: 'tr-corta', 'data-foco': 'c' + p.id, 'aria-label': `Começar um trecho em ${nome}`, onclick: () => mudar(id, y => T.abrirTrecho(y, p.id, '')) }, nome) : h('span', {}, nome),
          h('button', { type: 'button', class: 'so-icone', 'aria-label': `Subir ${nome}`, 'data-foco': 's' + p.id, disabled: i2 === 0, onclick: () => andar(p, -1) }, icone('sobe', 20)),
          h('button', { type: 'button', class: 'so-icone', 'aria-label': `Descer ${nome}`, 'data-foco': 'd' + p.id, disabled: i2 === total - 1, onclick: () => andar(p, 1) }, icone('desce', 20)));
        }))]),
      h('div', { class: 'acoes tr-acoes' }, botao('Pronto', () => { ordenando = false; desenhar(); lista.querySelector('[data-foco="ordem"]')?.focus(); }, principal)));
  }

  function desenhar() {
    t = lerTrilha(id);
    if (!t) { el.replaceChildren(); telaPerdida(el); return; }
    titulo.textContent = t.nome;
    pergunta.textContent = t.pergunta; pergunta.hidden = !t.pergunta;
    corpo.hidden = ordenando; ordem.hidden = !ordenando;
    if (ordenando) return void desenharOrdem();
    const trecho = trechoAtual(), i = T.trechosDe(t).findIndex(x => x.id === trecho.id);
    desenharPainel(trecho); desenharLista(trecho);
    cena.desenhar(trecho.passos, livroDe, { nome: t.trechos.length ? T.nomeDoTrecho(trecho, i) : '', soltar });
    soltar = '';
    desenharResto(trecho);
  }
  // atalho de quem aponta: a lista logo abaixo faz o mesmo para todos
  corpo.addEventListener('click', e => { const b = e.target.closest('.tr-livro'); if (b) { e.preventDefault(); folhaPasso(id, b.dataset.passo); } });
  desenhar();
  titulo.focus({ preventScroll: true });
  const parar = acompanhar(el, desenhar);
  return () => { frase?.salvar(); parar(); };
}

/* ---------- olhar para trás ---------- */

const linhaDoFim = p => (p.fim ? (p.estado === 'parte' ? `Lido em parte, ${porExtenso(p.fim)}` : `${T.SITUACAO[p.estado]} em ${porExtenso(p.fim)}`) : T.SITUACAO[p.estado]) + (p.parte ? `, ${p.parte}` : '');

/** O percurso em Markdown, para o caderno de quem estuda. */
export function percurso(t) {
  const passos = T.pilhaDe(t.passos).filter(T.fechado);
  return [`# ${t.nome}`, t.pergunta, ...passos.map(p => [`## ${nomeDe(p)}`, [autorDe(p), linhaDoFim(p)].filter(Boolean).join('. '), p.nota].filter(Boolean).join('\n\n')), t.resposta && `## ${t.pergunta ? 'Minha resposta' : 'O que levo desta trilha'}\n\n${t.resposta}`].filter(Boolean).join('\n\n') + '\n';
}

function telaFim(el, id) {
  const titulo = h('h1', { tabindex: '-1' }, 'Olhar para trás'), voltar = h('a', { class: 'tr-voltar', href: endereco(id) }), pergunta = h('p', { class: 'tr-pergunta' });
  const pilha = h('ol', { class: 'tr-pilhao' }), resposta = h('textarea', { maxlength: 3000, rows: 4 }), rotulo = h('label', { for: 'tr-resposta' }), acoes = h('div', { class: 'acoes' });
  resposta.id = 'tr-resposta';
  let sujo = false, relogio = null;
  const guardar = () => { clearTimeout(relogio); if (!sujo) return; sujo = false; mudar(id, t => ({ ...t, resposta: resposta.value })); };
  resposta.addEventListener('input', () => { sujo = true; clearTimeout(relogio); relogio = setTimeout(guardar, 700); });
  resposta.addEventListener('change', guardar); addEventListener('pagehide', guardar);
  el.append(voltar, h('header', {}, titulo), pergunta, pilha, h('div', { class: 'campo tr-resposta' }, rotulo, resposta), acoes);

  function desenhar() {
    const t = lerTrilha(id);
    if (!t) { el.replaceChildren(); telaPerdida(el); return; }
    const passos = T.pilhaDe(t.passos).filter(T.fechado), medida = p => medidasDe(livroDe(p) || { altura: 18, espessura: 1.8 });
    voltar.textContent = t.nome; pergunta.textContent = t.pergunta; pergunta.hidden = !t.pergunta;
    const escala = Math.min(20, pilha.clientWidth / Math.max(18, ...passos.map(p => medida(p).altura)));
    trocarFilhos(pilha, passos.map(p => {
      const l = livroDe(p), m = medida(p), a = Math.round(m.altura * escala), g = Math.max(24, Math.round(m.espessura * escala)), b = h('span', {});
      preencherLombada(b, { ...(l || novoLivro({ titulo: nomeDe(p), autores: p.autor ? [p.autor] : [] })), status: '' }, g, a);
      b.className = 'es-lombada tr-livro tr-deitado' + (l ? (l.cor ? '' : ' es-crua') : ' tr-cartao'); b.removeAttribute('aria-label'); b.setAttribute('aria-hidden', 'true');
      b.style.transform = `translate(0, ${-g}px) rotate(90deg)`;
      return h('li', {}, h('button', { type: 'button', class: 'tr-dorso', 'data-foco': p.id, 'aria-label': [nomeDe(p), autorDe(p)].filter(Boolean).join(', '), style: { width: a + 'px', height: Math.max(g, 24) + 'px' }, onclick: () => folhaPasso(id, p.id) }, b),
        h('div', {}, h('small', {}, linhaDoFim(p)), p.nota && h('p', {}, p.nota)));
    }));
    rotulo.textContent = t.pergunta ? 'Você começou com essa pergunta. Como responde hoje?' : 'O que você leva desta trilha?';
    if (!sujo && document.activeElement !== resposta) resposta.value = t.resposta;
    trocarFilhos(acoes, botao(t.encerradaEm ? 'Reabrir a trilha' : 'Encerrar a trilha', () => { guardar(); encerrar(id, !t.encerradaEm); }, t.encerradaEm ? { 'data-foco': 'encerrar' } : { class: 'principal', 'data-foco': 'encerrar' }),
      botao('Copiar o percurso', async () => {
        guardar();
        try { await navigator.clipboard.writeText(percurso({ ...lerTrilha(id), resposta: resposta.value.trim() })); aviso('Percurso copiado. Cole no seu caderno.'); } catch (e) { console.error(e); aviso('Este navegador não deixou copiar.'); }
      }, { 'data-foco': 'copiar' }));
  }
  desenhar();
  titulo.focus({ preventScroll: true });
  const parar = acompanhar(el, desenhar);
  return () => { guardar(); removeEventListener('pagehide', guardar); parar(); };
}
