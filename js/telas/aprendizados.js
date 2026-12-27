// Aprendizados: tudo o que a pessoa já sabe dizer, em um lugar só. As perguntas por tema, com as respostas dela,
// e o que ficou das leituras: as frases das trilhas e as anotações dos livros.
import { h, icone, aviso, semInterromper, suspenso, trocarFilhos } from '../ui.js';
import * as D from '../dados.js';
import * as Q from '../questoes.js';
import { semAcento } from '../modelo.js';
import { nomeDoPasso } from '../trilhas.js';
import { livroDasBases, perguntasDoLivro } from '../busca.js';
import { emblemaDoNome, estampar, pintarEmblema } from '../atrio/emblemas.js';
import { OURO } from '../atrio/encadernar.js';
import { ajustar } from '../cor.js';
import { sorteio } from '../atrio/sorteio.js';
import { nomeDoLivro } from './estante.js';
import { abrirFicha } from './ficha.js';
import { escolherUm, folhaPasso, porExtenso, endereco as daTrilha } from './passo.js';
import { endereco, fio, folhaAnotar, folhaNovaPergunta, folhaObsidian, folhaPergunta, folhaTema, levar, mudar, nomeDaBase } from './pergunta.js';
import { estrelas } from './pecas.js';
import { folhaSkoob } from './skoob.js';
import { paragrafos, responderEmVozAlta } from './voz.js';

const botao = (texto, fn, props = {}) => h('button', { type: 'button', onclick: fn, ...props }, texto);
const principal = { class: 'principal', 'data-foco': 'principal' };
const naOrdem = (a, b) => a.criadoEm - b.criadoEm || a.nome.localeCompare(b.nome, 'pt-BR');
const respondidas = temas => temas.flatMap(t => t.perguntas.filter(Q.respondida).map(p => ({ temaId: t.id, id: p.id })));

export function montar(el) {
  const q = new URLSearchParams(location.hash.split('?')[1] || ''), id = q.get('n');
  return id ? telaTema(el, id, q.get('p')) : telaTudo(el);
}
function acompanhar(el, redesenhar) {
  const parar = D.aoMudar(semInterromper(() => el.isConnected && redesenhar()));
  return parar;
}

// o pano de cada caderno, escolhido pela identidade do tema: o mesmo na capa e no alto da página
const PANOS = ['#24407a', '#7c2430', '#1f5a4c', '#5b3a6e', '#8a4a22', '#0f5d6b', '#3d4a2a', '#6b2440'];
const panoDe = n => PANOS[Math.floor(sorteio('pano ' + n.id)() * PANOS.length)];
/** O pano do caderno com a figura do tema: grande e a ouro na capa, estampada em fundo no alto da página. */
function pano(n, L, A, capa) {
  const tela = h('canvas', { 'aria-hidden': 'true' }), cor = panoDe(n), figura = emblemaDoNome(n.nome); tela.width = L; tela.height = A;
  const c = tela.getContext('2d'); c.fillStyle = cor; c.fillRect(0, 0, L, A); c.fillStyle = ajustar(cor, { claro: .07 });
  if (!capa) { estampar(c, figura, L, A, L / 11); return tela; }
  const x = L * .15, l = L - x, lado = l * .44; c.fillStyle = OURO; pintarEmblema(c, figura, x + (l - lado) / 2, A * .56, lado);
  c.strokeStyle = OURO; c.lineWidth = L * .007; c.strokeRect(x + l * .07, l * .07, l * .86, A - l * .14);
  return tela;
}
/** Botão redondo com um menu de ações: [[ícone, texto, fn]]. */
function menuDeAcoes(acoes) {
  const abre = h('button', { type: 'button', class: 'suspenso so-icone', 'aria-label': 'Mais ações' }, icone('pontos'));
  const painel = h('div', { class: 'ap-menu' }), p = suspenso(abre, painel);
  painel.append(...acoes.map(([ic, texto, fn]) => h('button', { type: 'button', class: 'menu-linha', onclick: () => { p.abrir(false); fn(); } }, icone(ic, 22), texto)));
  return h('div', { class: 'ap-mais' }, abre, painel);
}

/* ---------- uma pergunta aberta ---------- */

function respostaDe(n, p, achaLivro) {
  const escrever = foco => folhaPergunta(n.id, p.id, { foco });
  return h('div', { class: 'ap-aberta' },
    p.resposta && h('div', { class: 'ap-resposta' }, paragrafos(p.resposta)), p.explicacao && h('div', { class: 'ap-explicacao' }, paragrafos(p.explicacao)),
    p.objecao && h('div', { class: 'ap-explicacao' }, h('h3', {}, 'Objeção mais forte'), paragrafos(p.objecao)),
    p.bases.length > 0 && h('div', { class: 'ap-base' }, h('h3', {}, Q.respondida(p) ? 'Base' : 'Onde procurar'), h('ul', {}, p.bases.map(b => {
      const l = achaLivro(b), nome = nomeDaBase(b, l), dentro = [fio(l), h('span', {}, h('span', { class: 'ap-obra' }, nome.titulo), h('small', {}, [nome.autor, b.detalhe].filter(Boolean).join(', ')))];
      return h('li', {}, l ? h('button', { type: 'button', class: 'ap-livro', 'data-foco': 'b' + b.id, onclick: () => abrirFicha(l.id) }, dentro) : h('div', { class: 'ap-livro' }, dentro));
    }))),
    h('div', { class: 'acoes' }, Q.respondida(p) ? [botao('Editar', () => escrever(''), { 'data-foco': 'e' + p.id }),
      h('button', { type: 'button', class: 'ap-rever', 'aria-pressed': String(p.rever), 'data-foco': 'r' + p.id, onclick: () => mudar(n.id, x => Q.mudarPergunta(x, p.id, { rever: !p.rever })) }, icone('rever', 20), 'Quero rever')]
      : botao('Escrever a resposta', () => escrever('resposta'), { class: 'principal', 'data-foco': 'e' + p.id })));
}

/* ---------- um tema ---------- */

function telaTema(el, id, perguntaId) {
  let n = D.tema(id), sumiu = !n;
  const abertas = new Set(perguntaId ? [perguntaId] : []);
  const perdido = () => el.replaceChildren(h('header', {}, h('h1', {}, 'Aprendizados')), h('p', {}, 'Este tema não está mais aqui. Ele pode ter sido apagado em outro aparelho.'), h('div', { class: 'acoes secao' }, h('a', { class: 'botao', href: '#aprendizados' }, 'Ver todos os temas')));
  if (!n) perdido();
  const titulo = h('h1', { tabindex: '-1' }), abertura = h('p', { class: 'ap-abertura' }), acima = h('div', { class: 'acoes ap-acoes' }), lista = h('ol', { class: 'ap-perguntas' }), depois = h('div', { class: 'acoes ap-acoes' });
  if (n) el.append(h('header', { class: 'ap-alto' }, pano(n, 1200, 396), h('a', { class: 'tr-voltar', href: '#aprendizados' }, 'Todos os temas'), titulo,
    menuDeAcoes([['editar', 'Editar o tema', () => folhaTema(id)], ['levar', 'Levar para o Obsidian', () => levar([D.tema(id)])]])), h('div', { class: 'ap-tema' }, abertura, acima, lista, depois));

  function desenhar() {
    n = D.tema(id);
    if (!n !== sumiu) { dispatchEvent(new HashChangeEvent('hashchange')); return; }     // apagado, ou de volta: monta de novo
    if (!n) return;
    const achaLivro = livroDasBases(D.leituras()), prontas = respondidas([n]);
    titulo.textContent = n.nome; abertura.textContent = n.abertura; abertura.hidden = !n.abertura;
    trocarFilhos(acima, prontas.length > 0 && h('button', { type: 'button', ...principal, onclick: () => responderEmVozAlta(respondidas([D.tema(id)])) }, icone('voz', 22), 'Responder em voz alta'));
    trocarFilhos(lista, n.perguntas.map(p => h('li', {}, h('details', { open: abertas.has(p.id), 'data-p': p.id, ontoggle: e => { e.target.open ? abertas.add(p.id) : abertas.delete(p.id); } },
      h('summary', { 'data-foco': 's' + p.id }, h('span', {}, h('span', { class: 'ap-texto' }, p.texto), !Q.respondida(p) ? h('small', {}, 'Ainda sem resposta') : p.rever && h('small', { class: 'ap-marcada' }, 'Quero rever'))),
      respostaDe(n, p, achaLivro)))));
    trocarFilhos(depois, n.perguntas.length < Q.MAXIMO ? botao('Nova pergunta', () => folhaNovaPergunta(id), n.perguntas.length ? { 'data-foco': 'nova' } : principal)
      : h('p', { class: 'ap-fraco' }, 'Um tema tem até oito perguntas. Para mais, abra outro tema.'));
  }
  desenhar();
  if (n) { const alvo = perguntaId && lista.querySelector(`[data-p="${CSS.escape(perguntaId)}"]`); if (alvo) requestAnimationFrame(() => { alvo.scrollIntoView({ block: 'start' }); alvo.firstChild.focus({ preventScroll: true }); }); else titulo.focus({ preventScroll: true }); }
  return acompanhar(el, desenhar);
}

/* ---------- tudo ---------- */

let vista = 'perguntas', procura = '';   // valem enquanto o app está aberto

/** O que ficou das leituras: [{tipo, quando, livro, titulo, autor, textos:[{texto, fonte, abrir}]}], do mais novo ao mais antigo. */
function dasLeituras() {
  const livros = new Map(D.leituras().map(l => [l.id, l])), por = new Map(), trilhas = D.trilhas();
  const de = (chave, dados) => { if (!por.has(chave)) por.set(chave, { quando: 0, textos: [], ...dados }); return por.get(chave); };
  for (const l of livros.values()) if (l.notas) { const x = de(l.id, { livro: l, titulo: nomeDoLivro(l), autor: l.autores.join(', ') }); x.quando = Math.max(x.quando, l.lidoEm ? Date.parse(l.lidoEm) : l.criadoEm); x.textos.push({ texto: l.notas, fonte: 'Anotação', abrir: () => folhaAnotar(l.id) }); }
  for (const t of trilhas) for (const p of t.passos) if (p.nota) {
    const l = livros.get(p.livroId), x = de(l?.id || semAcento(nomeDoPasso(p, l) + p.autor), { livro: l, titulo: nomeDoPasso(p, l), autor: l ? l.autores.join(', ') : p.autor });
    x.quando = Math.max(x.quando, p.quando || (p.fim ? Date.parse(p.fim) : 0)); x.textos.push({ texto: p.nota, fonte: `Trilha ${t.nome}${p.fim ? ', ' + porExtenso(p.fim) : ''}`, abrir: () => folhaPasso(t.id, p.id) });
  }
  const respostas = trilhas.filter(t => t.resposta).map(t => ({ id: t.id, pergunta: t.pergunta || t.nome, resposta: t.resposta, nome: t.nome, quando: t.alteradoEm })).sort((a, b) => b.quando - a.quando);
  const lidosFora = [...livros.values()].filter(l => l.fora && !por.has(l.id)).sort((a, b) => (b.lidoEm || '').localeCompare(a.lidoEm || '') || nomeDoLivro(a).localeCompare(nomeDoLivro(b), 'pt-BR'));
  return { respostas, livros: [...por.values()].sort((a, b) => b.quando - a.quando), lidosFora };
}

function telaTudo(el) {
  const temaMenu = menuDeAcoes([['mais', 'Novo tema', () => folhaTema()], ['levar', 'Trazer e levar do Obsidian', () => folhaObsidian()], ['editar', 'Anotar um livro', anotar], ['trazer', 'Trazer do Skoob', () => folhaSkoob()]]);
  const busca = h('input', { type: 'search', placeholder: 'Buscar em tudo', 'aria-label': 'Buscar nas perguntas, respostas, frases e anotações', value: procura, autocomplete: 'off', enterkeyhint: 'search', oninput: () => { clearTimeout(espera); espera = setTimeout(() => { procura = busca.value; desenhar(); }, 120); } });
  let espera = 0;
  const aba = (v, nome) => h('button', { type: 'button', 'data-v': v, onclick: () => { vista = v; if (procura) { procura = busca.value = ''; } desenhar(); } }, nome);
  const abas = h('div', { class: 'es-modos ap-abas', role: 'group', 'aria-label': 'O que mostrar' }, aba('perguntas', 'Perguntas'), aba('leituras', 'Das leituras'));
  const controles = h('div', { class: 'ap-controles' }, abas, h('label', { class: 'ap-busca' }, icone('busca', 20), busca)), corpo = h('div', { class: 'ap-corpo' });
  el.append(h('header', {}, h('h1', {}, 'Aprendizados'), temaMenu), controles, corpo);
  const cadernos = new Map();     // a capa de cada tema fica de um desenho para o outro

  function anotar() {
    if (!D.livros().length) return aviso('Primeiro, adicione um livro à estante.');
    escolherUm({ titulo: 'Anotar que livro?', aoEscolher: l => folhaAnotar(l.id) });
  }
  function caderno(n) {
    if (!cadernos.has(n.id)) cadernos.set(n.id, pano(n, 450, 600, true));
    return h('a', { class: 'ap-caderno', href: endereco(n.id), 'data-foco': n.id, style: { '--lombo': ajustar(panoDe(n), { claro: -.12 }) } }, cadernos.get(n.id), h('span', { class: 'ap-rotulo' }, n.nome));
  }
  const linha = (n, p, extra) => h('li', {}, h('a', { href: endereco(n.id, p.id), 'data-foco': 'p' + p.id }, h('span', { class: 'ap-texto' }, p.texto), h('small', {}, extra || n.nome)));

  function perguntas(temas) {
    if (!temas.length) return h('div', { class: 'ap-convite' }, h('p', { class: 'ap-abertura' }, 'Aqui ficam as perguntas que você quer saber responder, com as suas palavras e os livros que sustentam cada resposta.'),
      h('p', {}, 'Cada tema reúne até oito perguntas. Você escreve a resposta em uma frase, explica em um parágrafo e depois treina em voz alta, sem olhar.'),
      h('div', { class: 'acoes' }, botao('Criar um tema', () => folhaTema(), principal), botao('Trazer do Obsidian', () => folhaObsidian(), { 'data-foco': 'trazer' })));
    const todas = D.leituras(), achar = livroDasBases(todas), prontas = respondidas(temas), rever = temas.flatMap(n => n.perguntas.filter(p => p.rever && Q.respondida(p)).map(p => ({ n, p })));
    // o que está sendo lido agora chama as perguntas em que ele ajuda, e as que ainda esperam resposta vêm primeiro
    const lendo = todas.filter(l => l.status === 'lendo').flatMap(l => perguntasDoLivro(l.id, temas, achar).map(x => ({ ...x, l }))).filter((x, i, v) => v.findIndex(y => y.pergunta.id === x.pergunta.id) === i)
      .sort((a, b) => Q.respondida(a.pergunta) - Q.respondida(b.pergunta)).slice(0, 4);
    return [prontas.length > 0 && h('div', { class: 'acoes ap-acoes' }, h('button', { type: 'button', ...principal, onclick: () => responderEmVozAlta(respondidas(D.questoes().sort(naOrdem))) }, icone('voz', 22), 'Responder em voz alta')),
      h('div', { class: 'ap-temas' }, temas.map(caderno), h('button', { type: 'button', class: 'ap-caderno ap-novo', 'data-foco': 'novo', onclick: () => folhaTema() }, icone('mais', 30), h('span', {}, 'Novo tema'))),
      lendo.length > 0 && h('section', { class: 'secao' }, h('h2', {}, 'Do que você está lendo'), h('ul', { class: 'ap-lista' }, lendo.map(x => linha(x.tema, x.pergunta, `${nomeDoLivro(x.l)} ajuda a responder`)))),
      rever.length > 0 && h('section', { class: 'secao' }, h('h2', {}, 'Para rever'), h('ul', { class: 'ap-lista' }, rever.map(x => linha(x.n, x.p))), h('div', { class: 'acoes' }, botao('Rever em voz alta', () => responderEmVozAlta(rever.map(x => ({ temaId: x.n.id, id: x.p.id }))), { 'data-foco': 'rever' })))];
  }
  const cartao = x => h('article', { class: 'ap-leitura' }, fio(x.livro), h('div', {}, h('h3', {}, x.livro ? h('button', { type: 'button', 'data-foco': 'f' + x.livro.id, onclick: () => abrirFicha(x.livro.id) }, x.titulo) : x.titulo), (x.autor || x.livro?.avaliacao > 0) && h('small', { class: 'ap-dados' }, x.autor, estrelas(x.livro?.avaliacao)),
    x.textos.map(t => h('div', { class: 'ap-trecho' }, paragrafos(t.texto), h('button', { type: 'button', class: 'simples', onclick: t.abrir }, t.fonte)))));
  function leituras({ respostas, livros, lidosFora = [] }) {
    if (!respostas.length && !livros.length && !lidosFora.length) return h('div', { class: 'ap-convite' }, h('p', { class: 'ap-abertura' }, 'Aqui se juntam as frases que você guarda ao terminar um livro da trilha, a resposta que dá no fim dela e as anotações de cada livro.'), h('div', { class: 'acoes' }, botao('Anotar um livro', anotar, principal), botao('Trazer do Skoob', () => folhaSkoob(), { 'data-foco': 'skoob' }), h('a', { class: 'botao', href: '#trilhas' }, 'Ver as trilhas')));
    return [respostas.length > 0 && h('section', { class: 'secao' }, h('h2', {}, 'O que respondi nas trilhas'), respostas.map(r => h('article', { class: 'ap-trilha' }, h('h3', {}, r.pergunta), paragrafos(r.resposta), h('a', { href: daTrilha(r.id, true) }, r.nome)))),
      livros.length > 0 && h('section', { class: 'secao' }, h('h2', {}, 'O que ficou dos livros'), h('div', { class: 'ap-leituras' }, livros.map(cartao))),
      lidosFora.length > 0 && h('section', { class: 'secao' }, h('h2', {}, 'Outros lidos, fora da estante'), h('ul', { class: 'ap-lista ap-lidos' }, lidosFora.map(l => h('li', {}, h('button', { type: 'button', 'data-foco': 'g' + l.id, onclick: () => abrirFicha(l.id) }, h('span', { class: 'ap-texto' }, nomeDoLivro(l)), h('small', { class: 'ap-dados' }, [l.autores.join(', '), l.lidoEm && porExtenso(l.lidoEm)].filter(Boolean).join(', '), estrelas(l.avaliacao)))))))];
  }
  function achados(temas) {
    const ps = semAcento(procura).split(/\s+/).filter(Boolean), tem = (...t) => { const s = semAcento(t.join(' ')); return ps.every(p => s.includes(p)); };
    const qs = temas.flatMap(n => n.perguntas.filter(p => tem(n.nome, p.texto, p.resposta, p.explicacao, p.objecao, ...p.bases.map(b => b.titulo + ' ' + b.autor))).map(p => ({ n, p }))), { respostas, livros, lidosFora } = dasLeituras();
    const r = respostas.filter(x => tem(x.nome, x.pergunta, x.resposta)), l = livros.filter(x => tem(x.titulo, x.autor, ...x.textos.map(t => t.texto + ' ' + t.fonte))), f = lidosFora.filter(x => tem(x.titulo, ...x.autores));
    if (!qs.length && !r.length && !l.length && !f.length) return h('div', { class: 'ap-convite' }, h('p', {}, 'Nada com essas palavras.'), h('div', { class: 'acoes' }, botao('Limpar a busca', () => { procura = busca.value = ''; desenhar(); busca.focus(); })));
    return [qs.length > 0 && h('section', { class: 'secao' }, h('h2', {}, 'Perguntas'), h('ul', { class: 'ap-lista' }, qs.map(x => linha(x.n, x.p)))), (r.length > 0 || l.length > 0 || f.length > 0) && leituras({ respostas: r, livros: l, lidosFora: f })];
  }
  function desenhar() {
    const temas = D.questoes().sort(naOrdem);
    for (const b of abas.children) b.setAttribute('aria-pressed', String(!procura.trim() && b.dataset.v === vista));
    trocarFilhos(corpo, procura.trim() ? achados(temas) : vista === 'leituras' ? leituras(dasLeituras()) : perguntas(temas));
  }
  desenhar();
  const parar = acompanhar(el, desenhar);
  return () => { parar(); clearTimeout(espera); };
}
