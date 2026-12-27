// Adicionar livros: câmera em sequência, um campo único para ISBN ou título, e lista colada.
import { h, icone, aviso, abrirFolha, confirmar, campo } from '../ui.js';
import { normalizarISBN, semAcento } from '../modelo.js';
import { livro as lerLivro, livros, livroPorISBN, salvarLivro, salvarVarios, apagarLivro, restaurarLivro, biblioteca, salvarBiblioteca, trilhas, mudarTrilha, aoMudar } from '../dados.js';
import { trilhasDeLista, tirarPasso } from '../trilhas.js';
import { buscarPorTitulo, completarLivro, colorir, comTema, desconhecido, emFila, mesmoLivro, sugerirTema } from '../busca.js';
import { iniciarLeitor } from '../leitor.js';
import { lerLista } from '../importar.js';
import { abrirFicha } from './ficha.js';
import { capaDe, lombada, semTitulo } from './pecas.js';
import { abrirCompletar, incompleto } from './completar.js';
import { folhaSkoob } from './skoob.js';

/* ---------- cadastro, sem tela ---------- */

// O que entrou desde que o app foi aberto, do mais novo para o mais antigo. Sobrevive à troca de tela.
let LIDOS = []; // {id, estado, antes, lido}
const EM_CURSO = new Map(); // id do livro -> busca em andamento
const ouvintes = new Set();
const mudou = () => { for (const f of ouvintes) f(); };

const anotar = (id, estado) => { LIDOS = [{ id, estado }, ...LIDOS.filter(x => x.id !== id)]; mudou(); };

/** Guarda o ISBN na hora, antes de qualquer busca (regras 2, 3 e 4). `novo` é falso quando o livro já existia. */
export async function cadastrarISBN(valor) {
  const isbn = normalizarISBN(valor);
  if (!isbn) throw new Error('ISBN inválido');
  const r = await emFila(async () => {
    const ja = livroPorISBN(isbn);
    return ja ? { livro: ja, novo: false } : { livro: await salvarLivro({ isbn, buscar: true }), novo: true };
  });
  if (r.novo) anotar(r.livro.id, 'buscando');
  return r;
}

// No máximo três livros por vez: cada um já são três consultas, e as bases limitam quem pede demais.
const VAGAS = 3;
let ocupadas = 0;
const espera = [];
const vaga = () => (ocupadas < VAGAS ? (ocupadas++, Promise.resolve()) : new Promise(ok => espera.push(ok)));
const liberar = () => { const proximo = espera.shift(); if (proximo) proximo(); else ocupadas--; };

/** Busca os dados de um livro guardado e completa o que falta. Nunca lança erro. */
export function buscarDados(id, { fetch, lerCor, desistir } = {}) {
  if (EM_CURSO.has(id)) return EM_CURSO.get(id);
  const registro = () => LIDOS.find(x => x.id === id);
  const antes = registro();
  if (antes) antes.estado = 'buscando';
  const trabalho = (async () => {
    await vaga();
    let r;
    try {
      if (desistir?.() || globalThis.navigator?.onLine === false) r = { estado: 'semRede', livro: lerLivro(id), falhas: null };
      else r = await completarLivro(id, { fetch, lerCor, temas: biblioteca().temas });
    } catch (e) { console.error('busca', e); r = { estado: 'semRede', livro: lerLivro(id), falhas: null }; }
    liberar();
    EM_CURSO.delete(id);
    const x = registro();
    if (x) {
      x.estado = r.estado;
      if (r.estado === 'juntado') { LIDOS = LIDOS.filter(y => y.id !== r.livro.id); x.lido = id; x.id = r.livro.id; x.antes = r.antes; }
      if (r.estado === 'sumiu') LIDOS = LIDOS.filter(y => y !== x);
    }
    mudou();
    return r;
  })();
  EM_CURSO.set(id, trabalho);
  mudou();
  return trabalho;
}

/**
 * Refaz a busca dos livros que ficaram sem dados. Sem `todos`, deixa de fora os que as bases já disseram não conhecer.
 * Para na primeira vez em que nenhuma base responde: sem internet, insistir em cada livro só gasta bateria.
 */
export async function completarPendentes({ todos = false, fetch, lerCor } = {}) {
  const alvos = livros().filter(l => l.buscar && l.isbn && !EM_CURSO.has(l.id) && (todos || !desconhecido(l.isbn)));
  let caiu = false;
  const rs = await Promise.all(alvos.map(l => buscarDados(l.id, { fetch, lerCor, desistir: () => caiu })
    .then(r => { if (r.estado === 'semRede' && (!r.falhas || r.falhas.length > 1)) caiu = true; return r; })));
  const completos = rs.filter(r => r.estado === 'pronto' || r.estado === 'juntado').length;
  return { completos, faltam: rs.length - completos, semRede: caiu };
}

/** Cadastra um livro escolhido na busca por título ou escrito à mão. */
async function cadastrarDados(dados) {
  const { livro: l, novo } = await emFila(async () => {
    const ja = dados.isbn && livroPorISBN(dados.isbn);
    return ja ? { livro: ja, novo: false } : { livro: await salvarLivro({ ...comTema(dados, biblioteca().temas), buscar: !!dados.isbn }), novo: true };
  });
  if (!novo) return { livro: l, novo };
  anotar(l.id, 'pronto');
  if (l.isbn) buscarDados(l.id); else if (l.capa) colorir(l).catch(e => console.error(e));
  return { livro: l, novo: true };
}

/** Separa o que a lista traz de novo do que já está na estante. */
export function conferirLista(lidos, guardados) {
  const novos = [], repetidos = [];
  for (const l of lidos) {
    const ja = l.isbn ? guardados.some(g => g.isbn === l.isbn) : !!mesmoLivro({ autores: [], ...l }, guardados);
    (ja ? repetidos : novos).push(l);
  }
  return { novos, repetidos };
}

/**
 * Cadastra uma lista de uma vez. `destino` diz a que tema da biblioteca vai cada nome de seção;
 * o que não estiver lá entra com o próprio nome, criando o tema.
 */
export async function cadastrarLista(novos, destino = {}) {
  return emFila(async () => {
    const b = biblioteca(), temas = [...b.temas];
    const nomeEm = (lista, nome) => { const ja = lista.find(x => semAcento(x) === semAcento(nome)); if (!ja) lista.push(nome); return ja || nome; };
    const prontos = novos.map(l => ({
      ...l,
      tema: l.tema ? nomeEm(temas, destino[l.tema] || l.tema) : '',
      buscar: !!l.isbn,
    }));
    if (temas.length !== b.temas.length) await salvarBiblioteca({ temas });
    return salvarVarios(prontos);
  });
}

/**
 * Põe nas trilhas os livros de uma lista que diz em que trilha cada um está. `salvos` são os livros que `novos` virou, na mesma ordem.
 * Livro que já estava na estante entra na trilha do mesmo jeito. Devolve `{passos, desfazer}`.
 */
export async function porNasTrilhas(novos, salvos, repetidos) {
  const guardados = livros();
  const itens = [...novos.map((l, i) => ({ ...l, livro: salvos[i] })),
    ...repetidos.map(l => ({ ...l, livro: l.isbn ? livroPorISBN(l.isbn) : mesmoLivro({ autores: [], ...l }, guardados) }))]
    .filter(i => i.trilha && i.livro).map(({ trilha, trilhaOrdem, livro }) => ({ trilha, trilhaOrdem, livro }));
  const antes = new Map(trilhas().map(t => [t.id, new Set(t.passos.map(p => p.id))])), mudam = trilhasDeLista(itens, trilhas());
  if (mudam.length) await salvarVarios(mudam);
  const entraram = mudam.map(t => ({ id: t.id, nova: !antes.has(t.id), passos: t.passos.filter(p => !antes.get(t.id)?.has(p.id)).map(p => p.id) }));
  return {
    passos: entraram.reduce((n, t) => n + t.passos.length, 0), nomes: mudam.map(t => t.nome),
    desfazer: async () => {
      for (const t of entraram) t.nova ? await apagarLivro(t.id) : await mudarTrilha(t.id, x => t.passos.reduce(tirarPasso, x));
    },
  };
}
const temTrilha = ls => ls.some(l => l.trilha);

/* ---------- a tela ---------- */

let cameraAberta = false; // volta aberta quando a pessoa vai à estante e retorna
const ESTADOS = {
  buscando: 'Buscando os dados',
  desconhecido: 'Nenhuma base conhece. Abra e escreva o título.',
  semRede: 'Guardado sem os dados. A busca será refeita.',
  juntado: 'Já estava anotado na estante. Agora tem ISBN.',
};
const MOSTRAR = 12, MOSTRAR_COM_CAMERA = 4;

export function montar(el) {
  const noCelular = matchMedia('(pointer: coarse), (max-width: 859px)').matches;
  let leitor = null, vivo = true;

  /* câmera */
  const areaCamera = h('section', { class: 'ad-camera', 'aria-label': 'Câmera' });
  async function lido(isbn) {
    const { livro, novo } = await cadastrarISBN(isbn);
    if (novo) buscarDados(livro.id); else jaExiste(livro);
  }
  function abrirCamera() {
    cameraAberta = true;
    const visor = h('div', { class: 'ad-leitor' });
    areaCamera.replaceChildren(visor, h('button', { type: 'button', class: 'ad-fechar', onclick: () => { fecharCamera(); areaCamera.querySelector('button').focus(); } }, 'Fechar a câmera'));
    areaCamera.classList.add('aberta');
    if (noCelular) areaCamera.after(secaoLidos); // quem está lendo em sequência precisa ver o livro entrar
    // com uma ficha aberta por cima, a leitura não vale: a pessoa não veria o livro entrar
    leitor = iniciarLeitor(visor, isbn => (document.querySelector('dialog[open]') ? false : lido(isbn).catch(e => { falhou(e); throw e; })));
  }
  function fecharCamera() {
    cameraAberta = false;
    leitor?.parar(); leitor = null;
    areaCamera.classList.remove('aberta');
    listas.prepend(secaoLidos);
    pintar();
    areaCamera.replaceChildren(h('button', { type: 'button', class: 'ad-abrir' + (noCelular ? ' principal' : ''), onclick: abrirCamera },
      icone('adicionar', noCelular ? 40 : 24),
      h('span', {}, h('strong', {}, 'Ler com a câmera'), h('span', {}, 'Um livro atrás do outro, sem tocar na tela'))));
  }

  /* campo único */
  const entrada = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'sentences', spellcheck: 'false', enterkeyhint: 'search', name: 'livro' });
  const recado = h('p', { class: 'ad-recado', role: 'status', hidden: true });
  const achados = h('div', { class: 'ad-achados' });
  const dizer = (texto, erro) => { recado.textContent = texto || ''; recado.hidden = !texto; recado.classList.toggle('erro', !!erro); };
  const limpar = foco => { entrada.value = ''; dizer(''); achados.replaceChildren(); if (foco) entrada.focus(); };
  let pedido = 0;

  async function enviar(e) {
    e.preventDefault();
    const v = entrada.value.trim(), meu = ++pedido;
    if (!v) { entrada.focus(); return; }
    achados.replaceChildren();
    if (normalizarISBN(v)) {
      limpar(true); // na hora: o leitor USB já pode mandar o próximo
      await lido(v).catch(falhou);
      return;
    }
    if (/^[\d\s-]{7,}[\dXx]$/.test(v)) { // parece código, não título
      const n = v.replace(/\D/g, '');
      dizer(n.length > 10 && !/^97[89]/.test(n) ? 'Este código não é de livro. O ISBN começa com 978 ou 979.' : 'Este ISBN não confere. Veja se falta ou sobra algum número.', true);
      entrada.select();
      return;
    }
    dizer('Buscando por título');
    const manual = h('button', { type: 'button', class: 'ad-manual', onclick: () => cadastrarAMao(v) }, icone('mais', 20), h('span', {}, 'Cadastrar à mão: ', h('strong', {}, v)));
    achados.replaceChildren(manual);
    const lista = await buscarPorTitulo(v);
    if (meu !== pedido || !vivo) return;
    if (!lista.length) dizer(lista.falhas.length ? 'As bases não responderam. Cadastre à mão agora e complete depois.' : 'Nenhum livro encontrado com este título. Você pode cadastrar à mão.');
    else dizer(lista.length === 1 ? 'Um livro encontrado. Escolha para cadastrar.' : lista.length + ' livros encontrados. Escolha o seu.');
    achados.replaceChildren(h('ul', {}, lista.map(l => h('li', {}, linhaDeAchado(l)))), manual);
  }
  function linhaDeAchado(l) {
    const edicao = [l.editora, l.ano].filter(Boolean).join(', ');
    const semCapa = h('span', { class: 'ad-capa', 'aria-hidden': 'true' });
    return h('button', { type: 'button', class: 'ad-achado', onclick: () => escolher(l) },
      l.capa ? h('img', { class: 'ad-capa', src: l.capa, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: e => e.target.replaceWith(semCapa) }) : semCapa,
      h('span', {}, h('strong', {}, l.titulo + (l.subtitulo ? ': ' + l.subtitulo : '')), l.autores.length ? h('span', {}, l.autores.join(', ')) : null, edicao ? h('small', {}, edicao) : null));
  }
  async function podeRepetir(dados) {
    const ja = !dados.isbn && mesmoLivro({ autores: [], ...dados }, livros());
    return !ja || confirmar('Este livro já está na estante', `${ja.titulo}${ja.autores.length ? ', de ' + ja.autores.join(', ') : ''}. Cadastrar outro exemplar?`, 'Cadastrar outro');
  }
  async function escolher(dados) {
    if (!(await podeRepetir(dados))) return;
    pedido++;
    const { livro, novo } = await cadastrarDados(dados);
    limpar(!noCelular);
    if (!novo) jaExiste(livro); else aviso(livro.titulo + ' cadastrado.', desfazerAviso(livro.id));
  }
  async function cadastrarAMao(titulo) {
    if (!(await podeRepetir({ titulo }))) return;
    pedido++;
    const { livro } = await cadastrarDados({ titulo });
    limpar(!noCelular);
    abrirFicha(livro.id);
  }
  const formulario = h('form', { class: 'ad-campo', novalidate: true, onsubmit: e => enviar(e).catch(falhou) },
    campo('ISBN ou título', entrada, noCelular ? null : 'Funciona com leitor USB: cada leitura já cadastra.'),
    h('button', { type: 'submit' }, icone('busca', 20), 'Buscar'), recado, achados);

  const colar = h('button', { type: 'button', class: 'ad-colar', onclick: abrirLista }, icone('lista', 20), 'Colar uma lista');
  const doSkoob = h('button', { type: 'button', class: 'ad-colar', onclick: () => folhaSkoob() }, icone('trazer', 20), 'Trazer do Skoob');

  /* listas */
  const contagem = h('small', { class: 'numero' });
  const lidos = h('ul', { class: 'ad-lista' }), pendentes = h('ul', { class: 'ad-lista' });
  const nLidos = h('small', { class: 'numero' }), nPendentes = h('small', { class: 'numero' });
  const vazio = h('p', { class: 'ad-vazio' }, 'Os livros que você cadastrar aparecem aqui.');
  let todosLidos = false, todosPendentes = false;
  const maisLidos = h('button', { type: 'button', class: 'simples', onclick: () => { todosLidos = true; pintar(); } });
  const maisPendentes = h('button', { type: 'button', class: 'simples', onclick: () => { todosPendentes = true; pintar(); } });
  const rebuscar = h('button', { type: 'button', onclick: async () => {
    const r = await completarPendentes({ todos: true });
    aviso(r.semRede ? 'As bases não responderam. Verifique a internet.' : r.completos ? (r.completos === 1 ? '1 livro completado.' : r.completos + ' livros completados.') : 'As bases ainda não conhecem estes livros. Abra cada um e preencha à mão.');
  } }, 'Buscar de novo');
  const secaoLidos = h('section', { class: 'secao', 'aria-label': 'Lidos agora' }, h('div', { class: 'ad-cabeca' }, h('h2', {}, 'Lidos agora'), nLidos), vazio, lidos, maisLidos);
  const secaoPendentes = h('section', { class: 'secao', 'aria-label': 'Para completar' }, h('div', { class: 'ad-cabeca' }, h('h2', {}, 'Para completar'), nPendentes, rebuscar), pendentes, maisPendentes);

  // as bases brasileiras raramente trazem altura, e quase nunca uma capa de onde tirar a cor
  const quantosFaltam = h('p', {});
  const secaoMedidas = h('section', { class: 'secao', 'aria-label': 'Medidas e cor' }, h('h2', {}, 'Medidas e cor'), quantosFaltam,
    h('div', { class: 'acoes' }, h('button', { type: 'button', onclick: () => abrirCompletar() }, 'Completar um por um')));

  function linha(l, estado, desfazer) {
    const sub = estado === 'pronto' ? l.autores.join(', ') || 'Sem autor' : ESTADOS[estado];
    return h('li', { class: 'ad-livro' + (estado === 'buscando' ? ' buscando' : '') },
      h('button', { type: 'button', class: 'ad-abre-ficha', onclick: () => abrirFicha(l.id) },
        h('span', { class: 'ad-vao' }, l.titulo ? capaDe(l, 3.3) : lombada(l, 3.3)),
        h('span', { class: 'ad-texto' }, h('strong', { class: l.titulo ? '' : 'numero' }, semTitulo(l)), h('span', {}, sub))),
      desfazer ? h('button', { type: 'button', class: 'simples', 'aria-label': 'Desfazer: ' + semTitulo(l), onclick: desfazer }, 'Desfazer') : null);
  }
  /** Só troca as linhas que mudaram, para não tirar o foco nem a rolagem de quem está usando a lista. */
  function encher(ul, itens) {
    const antigos = new Map([...ul.children].map(li => [li.dataset.chave, li]));
    const novas = itens.map(({ chave, cara, fazer }) => {
      const velha = antigos.get(chave);
      if (velha?.dataset.cara === cara) return velha;
      const li = fazer();
      li.dataset.chave = chave; li.dataset.cara = cara;
      const foco = velha ? [...velha.querySelectorAll('button')].indexOf(document.activeElement) : -1;
      if (foco >= 0) queueMicrotask(() => li.querySelectorAll('button')[foco]?.focus());
      return li;
    });
    if (novas.length !== ul.children.length || novas.some((li, i) => ul.children[i] !== li)) ul.replaceChildren(...novas);
  }
  function pintar() {
    const todos = livros(), porId = new Map(todos.map(l => [l.id, l]));
    contagem.textContent = todos.length === 1 ? '1 livro na estante' : todos.length + ' livros na estante';

    const meus = LIDOS.filter(x => porId.has(x.id)), aVer = todosLidos ? meus : meus.slice(0, noCelular && cameraAberta ? MOSTRAR_COM_CAMERA : MOSTRAR);
    vazio.hidden = meus.length > 0; lidos.hidden = !meus.length;
    nLidos.textContent = meus.length || '';
    encher(lidos, aVer.map(x => {
      const l = porId.get(x.id);
      // o que a pessoa completou na ficha deixa de ser pendência
      const estado = ['desconhecido', 'semRede'].includes(x.estado) && !l.buscar ? 'pronto' : x.estado;
      return { chave: x.id, cara: estado + l.alteradoEm, fazer: () => linha(l, estado, () => desfazer(x)) };
    }));
    maisLidos.hidden = aVer.length === meus.length;
    maisLidos.textContent = 'Mostrar os ' + meus.length;

    const faltam = todos.filter(l => l.buscar && !EM_CURSO.has(l.id)).sort((a, b) => b.criadoEm - a.criadoEm);
    const buscando = todos.some(l => l.buscar && EM_CURSO.has(l.id));
    const faltamVer = todosPendentes ? faltam : faltam.slice(0, MOSTRAR);
    const semMedida = todos.filter(l => incompleto(l) && !l.buscar).length;
    secaoMedidas.hidden = !semMedida;
    quantosFaltam.textContent = (semMedida === 1 ? '1 livro está' : semMedida + ' livros estão') + ' sem altura ou sem cor, e a estante usa uma estimativa. São dois toques por livro.';
    secaoPendentes.hidden = !faltam.length;
    nPendentes.textContent = faltam.length || '';
    rebuscar.disabled = buscando;
    encher(pendentes, faltamVer.map(l => {
      const estado = desconhecido(l.isbn) ? 'desconhecido' : 'semRede';
      return { chave: l.id, cara: estado + l.alteradoEm, fazer: () => linha(l, estado) };
    }));
    maisPendentes.hidden = faltamVer.length === faltam.length;
    maisPendentes.textContent = 'Mostrar os ' + faltam.length;
  }
  let marcado = false;
  const agendar = () => { if (marcado) return; marcado = true; setTimeout(() => { marcado = false; if (vivo) pintar(); }, 0); };

  async function desfazer(x) {
    if (x.antes) { // a leitura completou uma anotação antiga: ela volta como estava
      await emFila(() => salvarLivro(x.antes));
      LIDOS = LIDOS.filter(y => y !== x); mudou();
      aviso('A leitura foi desfeita. A anotação voltou como estava.');
      return;
    }
    const l = lerLivro(x.id);
    await emFila(() => apagarLivro(x.id));
    aviso((l ? semTitulo(l) : 'O livro') + ' saiu da estante.', { acao: { texto: 'Trazer de volta', fn: () => emFila(() => restaurarLivro(x.id)) } });
  }
  const desfazerAviso = id => ({ acao: { texto: 'Desfazer', fn: () => { const x = LIDOS.find(y => y.id === id || y.lido === id); if (x) desfazer(x); } } });

  // Regra 2: o mesmo ISBN não entra duas vezes. A ficha abre primeiro para o aviso aparecer por cima dela.
  function jaExiste(l) { abrirFicha(l.id); aviso('Este livro já está na estante.'); }
  function falhou(e) { console.error(e); aviso('Não foi possível guardar. Veja se há espaço livre no aparelho e tente de novo.'); }

  /* montagem */
  const entradas = h('div', { class: 'ad-entradas' }, [...(noCelular ? [areaCamera, formulario] : [formulario, areaCamera]), h('div', { class: 'acoes' }, colar, doSkoob)]);
  const listas = h('div', { class: 'ad-listas' }, secaoLidos, secaoPendentes, secaoMedidas);
  el.append(h('header', {}, h('h1', {}, 'Adicionar'), contagem), h('div', { class: 'ad-colunas' }, entradas, listas));
  if (cameraAberta) { abrirCamera(); pintar(); } else fecharCamera();
  if (!noCelular) entrada.focus({ preventScroll: true });

  const voltou = () => completarPendentes().catch(e => console.error(e));
  addEventListener('online', voltou);
  ouvintes.add(agendar);
  const parar = aoMudar(agendar);
  voltou();

  return () => {
    vivo = false;
    removeEventListener('online', voltou);
    ouvintes.delete(agendar); parar();
    leitor?.parar();
  };
}

/* ---------- colar lista ---------- */

const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);

function abrirLista() {
  const texto = h('textarea', { class: 'ad-lista-texto', rows: 8, spellcheck: 'false' });
  const previa = h('div', { class: 'ad-previa', 'aria-live': 'polite' });
  const cadastrar = h('button', { type: 'button', class: 'principal', disabled: true, onclick: gravar }, 'Cadastrar');
  const destino = {}; // nome da seção na lista -> tema escolhido na biblioteca
  let trocado = false, novos = [], repetidos = [], relogio = null, guardou = false;

  function ler() {
    clearTimeout(relogio);
    const { livros: lidos, ignoradas } = lerLista(texto.value, { temas: biblioteca().temas });
    // troca só onde há um autor para virar título
    const certos = trocado ? lidos.map(l => (l.autores?.length && l.titulo ? { ...l, titulo: l.autores.join(', '), autores: [l.titulo] } : l)) : lidos;
    const r = conferirLista(certos, livros());
    novos = r.novos; repetidos = r.repetidos;
    const soTrilha = !novos.length && temTrilha(repetidos);
    cadastrar.disabled = !novos.length && !soTrilha;
    cadastrar.textContent = novos.length ? 'Cadastrar ' + plural(novos.length, 'livro', 'livros') : soTrilha ? `Pôr ${plural(repetidos.filter(l => l.trilha).length, 'livro', 'livros')} na trilha` : 'Cadastrar';
    if (!texto.value.trim()) { previa.replaceChildren(); return; }

    const temas = biblioteca().temas, secoes = new Map();
    for (const l of novos) secoes.set(l.tema || '', [...(secoes.get(l.tema || '') || []), l]);
    const conta = [plural(novos.length, 'livro para cadastrar', 'livros para cadastrar'),
      r.repetidos.length ? plural(r.repetidos.length, 'já está na estante', 'já estão na estante') : '',
      ignoradas.length ? plural(ignoradas.length, 'linha ignorada', 'linhas ignoradas') : ''].filter(Boolean).join(', ');
    previa.replaceChildren(...[
      h('p', { class: 'ad-conta' }, conta + '.'),
      [...secoes].map(([nome, itens], i) => {
        const igual = temas.find(t => semAcento(t) === semAcento(nome));
        let escolha = null;
        if (nome && !igual) {
          destino[nome] ??= temaParecido(nome, temas);
          escolha = h('select', { onchange: () => { destino[nome] = escolha.value; } }, h('option', { value: '' }, 'Criar o tema ' + nome), temas.map(t => h('option', { value: t }, t)));
          escolha.value = destino[nome];
        }
        return h('div', { class: 'ad-secao' },
          h('details', { open: secoes.size === 1 || i === 0 },
            h('summary', {}, h('strong', {}, nome || 'Sem tema'), ' ', h('small', { class: 'numero' }, plural(itens.length, 'livro', 'livros'))),
            h('ul', {}, itens.map(l => h('li', {}, h('span', {}, l.titulo || 'ISBN ' + l.isbn), l.autores?.length ? h('small', {}, l.autores.join(', ')) : null)))),
          escolha ? campo('Vai para o tema', escolha) : null);
      }),
      novos.some(l => l.titulo && l.autores?.length) ? h('button', { type: 'button', class: 'simples', onclick: () => { trocado = !trocado; ler(); } }, 'Trocar título e autor de lugar') : null,
      ignoradas.length ? h('details', { class: 'ad-ignoradas', open: ignoradas.length < 6 }, h('summary', {}, plural(ignoradas.length, 'linha ignorada', 'linhas ignoradas')),
        h('ul', {}, ignoradas.map(g => h('li', {}, h('span', { class: 'numero' }, 'Linha ' + g.linha + ': '), g.texto, h('small', {}, g.motivo))))) : null,
      r.repetidos.length ? h('details', { class: 'ad-ignoradas' }, h('summary', {}, plural(r.repetidos.length, 'livro já está na estante', 'livros já estão na estante')),
        h('ul', {}, r.repetidos.map(l => h('li', {}, l.titulo || 'ISBN ' + l.isbn)))) : null,
    ].flat().filter(Boolean));
  }
  texto.addEventListener('input', () => { clearTimeout(relogio); relogio = setTimeout(ler, 250); });

  async function gravar() {
    ler(); // o que está na tela agora, mesmo se a pessoa acabou de colar
    if (cadastrar.disabled) return;
    cadastrar.disabled = true;
    try {
      const salvos = novos.length ? await cadastrarLista(novos, destino) : [];
      const nas = await porNasTrilhas(novos, salvos, repetidos);
      for (const l of [...salvos].reverse()) LIDOS.unshift({ id: l.id, estado: 'pronto' });
      mudou();
      guardou = true;
      folha.fechar();
      const disse = [salvos.length && plural(salvos.length, 'livro cadastrado.', 'livros cadastrados.'), nas.passos && `${nas.passos} ${nas.passos === 1 ? 'entrou' : 'entraram'} ${nas.nomes.length === 1 ? 'na trilha ' + nas.nomes[0] : 'em trilhas'}.`].filter(Boolean).join(' ');
      aviso(disse ? disse : 'Estes livros já estavam na trilha.', { tempo: 12000, acao: disse ? { texto: 'Desfazer', fn: () => emFila(async () => {
        await nas.desfazer();
        if (salvos.length) await salvarVarios(salvos.map(l => ({ id: l.id, apagado: true })));
      }) } : undefined });
      completarPendentes().catch(e => console.error(e));
    } catch (e) {
      console.error(e);
      cadastrar.disabled = false;
      aviso('Não foi possível guardar a lista. Veja se há espaço livre no aparelho e tente de novo.');
    }
  }

  const folha = abrirFolha('Colar uma lista', [
    campo('Um livro por linha', texto, 'Aceita ISBN, "Título, Autor", notas do Obsidian com seções e planilha com cabeçalho. Cada seção vira um tema.'),
    previa,
    h('div', { class: 'acoes ad-gravar' }, cadastrar),
  ], { mudou: () => !guardou && !!texto.value.trim() });
  folha.el.classList.add('ad-folha-lista');
  texto.focus();
}

/** "Teologia" vai para "Teologia e espiritualidade" quando esse tema já existe. '' quando é melhor criar. */
function temaParecido(nome, temas) {
  const t = sugerirTema([nome], temas), palavras = s => semAcento(s).split(/[^a-z0-9]+/).filter(p => p.length > 2);
  return t && palavras(nome).every(p => palavras(t).includes(p)) ? t : '';
}
