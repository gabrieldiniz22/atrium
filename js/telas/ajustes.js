// Ajustes: sincronização, listas da biblioteca, cópia de segurança e instalação.
import { h, icone, campo, aviso, abrirFolha, confirmar } from '../ui.js';
import * as D from '../dados.js';
import { semAcento } from '../modelo.js';
import * as S from '../sincronizar.js';
import { exportarCSV, exportarTrilhasCSV, exportarJSON, importarJSON } from '../copia.js';
import { matrizQR } from '../qr.js';
import { LUZES, luzEscolhida, escolherLuz } from '../luz.js';
import { podeInstalar, instalado, instalar, aoMudarOferta, ehIPhone } from '../instalar.js';

const quantos = (n, um, varios) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;
const livrosTxt = n => quantos(n, 'livro', 'livros');

export function montar(el) {
  // a chave sai do endereço antes de qualquer outra coisa, para não ficar no histórico nem numa captura de tela
  const codigo = /[?&]conectar=([^&]*)/.exec(location.hash)?.[1];
  if (codigo != null) history.replaceState(null, '', location.pathname + location.search + '#ajustes');

  const partes = [parteSincronizacao(), parteNome(), parteLuz(), parteLista(TEMAS), parteEpocas(), parteCopia(), parteInstalar(), parteSobre()];
  el.append(h('header', {}, h('h1', {}, 'Ajustes')), h('div', { class: 'aj-secoes' }, partes.map(p => p.el)));
  const parar = [
    D.aoMudar(() => partes.forEach(p => p.aoMudar?.())),
    S.aoMudarSituacao(s => partes.forEach(p => p.aoMudarSituacao?.(s))),
    aoMudarOferta(() => partes.forEach(p => p.aoMudarOferta?.())),
  ];
  if (codigo != null) receberLink(codigo);
  return () => parar.forEach(f => f());
}

function secao(titulo, explicacao, ...corpo) {
  const id = 'aj-' + semAcento(titulo).replace(/\W+/g, '-');
  return h('section', { class: 'aj-secao', 'aria-labelledby': id },
    h('div', { class: 'aj-titulo' }, h('h2', { id }, titulo), explicacao && h('p', {}, explicacao)),
    h('div', { class: 'aj-corpo' }, corpo));
}

const botao = (texto, onclick, props = {}) => h('button', { type: 'button', onclick, ...props }, texto);

/** Formulário que chama `fn` sem recarregar a página. */
const formulario = (fn, props, ...filhos) => h('form', { ...props, novalidate: true, onsubmit: e => { e.preventDefault(); fn(); } }, filhos);

/* ---------- luz ---------- */

function parteLuz() {
  const botoes = Object.entries(LUZES).map(([v, n]) => botao(n, async () => { await escolherLuz(v); pintar(); }, { class: 'fi-opcao', 'data-v': v }));
  const pintar = () => botoes.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === luzEscolhida())));
  pintar();
  return { el: secao('Luz', 'A sala usa sempre a hora do dia. Aqui você escolhe a cor das outras telas.', h('div', { class: 'aj-luzes', role: 'group', 'aria-label': 'Luz das telas' }, botoes)) };
}

/* ---------- sincronização ---------- */

function quando(ms) {
  const d = new Date(ms), hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? `hoje, às ${hora}` : `em ${d.toLocaleDateString('pt-BR')}, às ${hora}`;
}

function frase(s) {
  const n = s.pendentes, espera = n ? ` ${quantos(n, 'mudança espera', 'mudanças esperam')} neste aparelho e nada se perde.` : '';
  if (s.estado === 'desligada') return s.texto;
  if (s.estado === 'enviando') return n ? `Enviando ${quantos(n, 'mudança', 'mudanças')}.` : 'Conferindo com a planilha.';
  if (s.estado === 'em dia') return 'Em dia.' + (s.ultima ? ` Última sincronização ${quando(s.ultima)}.` : '');
  if (s.estado === 'sem conexão' && navigator.onLine === false) return 'Sem internet.' + espera;
  return s.texto + espera;
}

function parteSincronizacao() {
  const situacao = h('p', { class: 'aj-situacao', role: 'status' });
  const acoes = h('div', { class: 'acoes' }), mais = h('div', { class: 'aj-mais' });
  let desenhado = null;
  const desenhar = s => {
    situacao.textContent = frase(s);
    situacao.classList.toggle('aj-erro', s.estado === 'erro');
    // os botões só são refeitos quando mudam, para não tirar o foco de quem está neles
    const jeito = s.estado === 'desligada' ? 'desligada' : s.reconectar ? 'reconectar' : 'ligada';
    if (jeito === desenhado) return;
    desenhado = jeito;
    if (jeito === 'desligada') {
      acoes.replaceChildren(botao('Conectar', folhaConectar, { class: 'principal' }));
      mais.replaceChildren(h('p', {}, 'Para ligar, você cria uma planilha sua no Google, uma vez só. Leva uns 10 minutos, no computador. ', h('a', { href: 'ligar.html' }, 'Ver o passo a passo'), '.'));
      return;
    }
    // com a chave recusada, o link deste aparelho também não serve para outro
    acoes.replaceChildren(...(jeito === 'reconectar' ? [botao('Conectar de novo', folhaConectar, { class: 'principal' }), botao('Tentar de novo', () => S.sincronizar())]
      : [botao('Sincronizar agora', () => S.sincronizar(), { class: 'principal' }), botao('Conectar outro aparelho', folhaOutroAparelho)]));
    mais.replaceChildren(h('details', {}, h('summary', {}, 'Mais opções'), h('ul', { class: 'aj-opcoes' },
      h('li', {}, botao('Conferir tudo de novo', async () => { if ((await S.conferirTudo()).estado === 'em dia') aviso('Tudo conferido com a planilha.'); }),
        h('p', {}, 'Compara cada livro com a planilha. Use se alguém mexeu nela à mão.')),
      h('li', {}, botao('Usar outra planilha', folhaConectar), h('p', {}, 'Leva os livros deste aparelho para outra planilha.')),
      h('li', {}, botao('Desligar deste aparelho', desligar), h('p', {}, 'Os livros continuam aqui e na planilha, mas param de se atualizar.')))));
  };
  desenhar(S.situacao());
  return {
    el: secao('Sincronização', 'A mesma estante no celular e no computador, guardada em uma planilha que é sua.', situacao, acoes, mais),
    aoMudar: () => desenhar(S.situacao()), aoMudarSituacao: desenhar,
  };
}

async function desligar() {
  const n = S.situacao().pendentes;
  const sim = await confirmar('Desligar deste aparelho',
    'Os livros continuam aqui e na planilha, mas as mudanças de um lado deixam de chegar ao outro.' + (n ? ` ${quantos(n, 'mudança ainda não subiu', 'mudanças ainda não subiram')}.` : ''), 'Desligar');
  if (sim) { await S.desligar(); aviso('Sincronização desligada neste aparelho.'); }
}

/* ---------- conectar ---------- */

function folhaConectar() {
  const link = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'https://' });
  const url = h('input', { type: 'text', inputmode: 'url', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'https://script.google.com/macros/s/' });
  const chave = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
  const erro = h('p', { class: 'aj-erro', role: 'alert' });
  const separado = h('details', { class: 'aj-separado' }, h('summary', {}, 'Tenho o endereço e a chave, não o link'), h('div', {}, campo('Endereço do servidor', url), campo('Chave', chave)));
  const f = abrirFolha('Conectar a uma planilha', formulario(() => {
    let dados;
    erro.textContent = '';
    try { dados = link.value.trim() || !separado.open ? S.lerLink(link.value) : S.validarConexao({ url: url.value, chave: chave.value }); }
    catch (e) { erro.textContent = e.message; return; }
    f.fechar();
    perguntar(dados);
  }, { class: 'aj-forma' },
  campo('Link de conexão', link, 'Vem do menu Atrium da planilha, ou de um aparelho já ligado, em Conectar outro aparelho.'),
  separado, erro,
  h('div', { class: 'acoes' }, botao('Cancelar', () => f.fechar()), h('button', { type: 'submit', class: 'principal' }, 'Continuar'))));
  link.focus();
}

function receberLink(codigo) {
  let dados;
  try { dados = S.lerLink(codigo); }
  catch (e) { const f = abrirFolha('Este link não serve', [h('p', {}, e.message), h('div', { class: 'acoes' }, botao('Entendi', () => f.fechar(), { class: 'principal' }))]); return; }
  perguntar(dados);
}

/** O que vai acontecer com os dados deste aparelho, antes de conectar. */
function consequencia(dados) {
  const c = S.conexao(), n = D.livros().length;
  const meus = n === 1 ? 'O livro deste aparelho é copiado para ela e se junta' : `Os ${livrosTxt(n)} deste aparelho são copiados para ela e se juntam`;
  if (c && c.url === dados.url) return 'Este aparelho já usa este servidor, com outra chave. Se a chave foi trocada, tudo continua como está.' + (n ? ' Se ela for de outra biblioteca, os livros daqui se juntam aos de lá.' : '');
  if (c) {
    const p = S.situacao().pendentes;
    return 'Este aparelho já usa outra planilha.' + (n ? ` Ao trocar para a nova: ${meus[0].toLowerCase()}${meus.slice(1)} aos que já estiverem lá.` : '')
      + ' A antiga fica como está e deixa de receber as mudanças feitas aqui.' + (p ? ` ${quantos(p, 'mudança ainda não subiu', 'mudanças ainda não subiram')} para ela.` : '');
  }
  if (n) return `Este aparelho passa a usar a planilha do link. ${meus} aos que já estiverem lá. Nenhum é apagado, e temas e móveis dos dois lados também se somam.`;
  return 'Este aparelho passa a mostrar os livros da planilha do link, e o que você mudar aqui vai para ela.';
}

/** Quantos livros sobram por terem o mesmo ISBN que outro. */
function emDobro() {
  const isbns = D.livros().map(l => l.isbn).filter(Boolean);
  return isbns.length - new Set(isbns).size;
}

function perguntar(dados) {
  const c = S.conexao();
  if (c && c.url === dados.url && c.chave === dados.chave) { S.sincronizar(); aviso('Este aparelho já está ligado a esta planilha.'); return; }
  const erro = h('p', { class: 'aj-erro', role: 'alert' });
  const sim = botao('Conectar', async () => {
    sim.disabled = true; sim.textContent = 'Conectando'; erro.textContent = '';
    try {
      const s = await S.conectar(dados, { seguir: () => f.el.open });
      if (!f.el.open) return;
      f.fechar();
      const dobro = emDobro();
      if (s.estado === 'em dia' && dobro) aviso(`Conectado. ${quantos(dobro, 'livro ficou', 'livros ficaram')} em dobro, com o mesmo ISBN. Na Estante, busque pelo ISBN e apague a cópia que sobra.`, { tempo: 12000 });
      else aviso(s.estado === 'em dia' ? `Conectado. ${D.livros().length ? livrosTxt(D.livros().length) + ' na estante.' : 'A estante ainda está vazia.'}` : 'Conectado, mas a sincronização parou. Veja a situação nos Ajustes.');
    } catch (e) { erro.textContent = e.message; sim.disabled = false; sim.textContent = 'Tentar de novo'; }
  }, { class: 'principal' });
  const f = abrirFolha('Conectar este aparelho', [
    h('p', {}, consequencia(dados)),
    ehIPhone() && !instalado() && h('div', { class: 'aj-nota' },
      h('p', {}, 'No iPhone, o app da tela inicial guarda os dados separado do Safari. Se você abre o Atrium pela tela inicial, copie o link e cole lá, em Ajustes, Conectar.'),
      botao('Copiar link', e => copiar(S.montarLink(dados, location.href), e.currentTarget))),
    erro, h('div', { class: 'acoes' }, botao('Cancelar', () => f.fechar()), sim)]);
}

async function copiar(texto, b, reserva) {
  try { await navigator.clipboard.writeText(texto); aviso('Link copiado.'); }
  catch { if (reserva) { reserva.focus(); reserva.select(); aviso('Selecionei o link. Copie com o menu do aparelho.'); } else aviso('Este navegador não deixou copiar.'); }
}

function desenharQR(texto) {
  const m = matrizQR(texto), n = m.length + 8, NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'), fundo = document.createElementNS(NS, 'rect'), p = document.createElementNS(NS, 'path');
  // preto no branco também no tema escuro: é o que toda câmera lê
  for (const [a, v] of Object.entries({ viewBox: `0 0 ${n} ${n}`, role: 'img', 'aria-label': 'Código para abrir o link com a câmera', class: 'aj-qr', 'shape-rendering': 'crispEdges' })) svg.setAttribute(a, v);
  for (const [a, v] of Object.entries({ width: n, height: n, fill: '#fff' })) fundo.setAttribute(a, v);
  p.setAttribute('d', m.map((l, y) => l.map((v, x) => (v ? `M${x + 4} ${y + 4}h1v1h-1z` : '')).join('')).join(''));
  p.setAttribute('fill', '#000');
  svg.append(fundo, p);
  return svg;
}

function folhaOutroAparelho() {
  const texto = S.montarLink(S.conexao(), location.href);
  const link = h('input', { type: 'text', readonly: true, value: texto, onfocus: () => link.select() });
  abrirFolha('Conectar outro aparelho', h('div', { class: 'aj-outro' },
    desenharQR(texto),
    h('div', {},
      h('p', {}, 'Aponte a câmera do outro aparelho para o código, ou copie o link e mande para você.'),
      campo('Link de conexão', link),
      h('div', { class: 'acoes' }, botao('Copiar link', e => copiar(texto, e.currentTarget, link), { class: 'principal' })),
      h('p', { class: 'aj-atencao' }, 'Quem tiver este link vê e muda a sua biblioteca. Se ele cair em mãos erradas, troque a chave no menu Atrium da planilha.'),
      h('p', {}, h('small', {}, 'No iPhone, ponha o Atrium na tela inicial primeiro, abra por lá e cole o link em Ajustes, Conectar. O Safari guarda os dados separado dele.')))));
}

/* ---------- nome ---------- */

function parteNome() {
  const nome = h('input', { type: 'text', maxlength: 80, value: D.biblioteca().nome, 'aria-label': 'Nome da biblioteca' });
  let mostrado = nome.value;   // só troca o texto se a pessoa ainda não mexeu nele
  const guardar = async () => {
    const v = nome.value.trim();
    if (!v) { nome.value = D.biblioteca().nome; return; }
    if (v !== D.biblioteca().nome) { await D.salvarBiblioteca({ nome: v }); aviso('Nome guardado.'); }
  };
  return {
    el: secao('Nome da biblioteca', null, formulario(guardar, { class: 'aj-linha' }, nome, h('button', { type: 'submit' }, 'Guardar'))),
    aoMudar: () => { const n = D.biblioteca().nome; if (nome.value === mostrado) nome.value = n; mostrado = n; },
  };
}

/* ---------- temas ---------- */

const TEMAS = {
  lista: 'temas', campo: 'tema', titulo: 'Temas', um: 'tema', o: 'o', sem: 'sem tema', limpar: { tema: '' },
  explicacao: 'A ordem daqui é a ordem na estante. Toque em um tema para mudar o nome ou apagar.', vazio: 'Nenhum tema ainda.', novo: 'Novo tema',
};
const usam = (t, nome) => D.livros().filter(l => l[t.campo] === nome);

function parteLista(t) {
  const lista = h('ul', { class: 'aj-lista' }), fora = h('div', { class: 'aj-fora' });
  const novo = h('input', { type: 'text', maxlength: 60, 'aria-label': t.novo, placeholder: t.novo });
  const nomes = () => D.biblioteca()[t.lista];

  const mover = async (nome, passo) => {
    const n = nomes(), i = n.indexOf(nome), j = i + passo;
    if (i < 0 || j < 0 || j >= n.length) return;
    [n[i], n[j]] = [n[j], n[i]];
    await D.salvarBiblioteca({ [t.lista]: n });
  };
  const desenhar = () => {
    const foco = lista.contains(document.activeElement) ? document.activeElement.dataset : null;
    const conta = new Map();
    for (const l of D.livros()) if (l[t.campo]) conta.set(l[t.campo], (conta.get(l[t.campo]) || 0) + 1);
    const n = nomes();
    lista.replaceChildren(...n.map((nome, i) => h('li', {},
      h('button', { type: 'button', class: 'aj-item', 'data-nome': nome, 'data-acao': 'abrir', onclick: () => folhaItem(t, nome) },
        h('span', {}, nome), h('small', { class: 'numero' }, conta.has(nome) ? livrosTxt(conta.get(nome)) : '')),
      h('button', { type: 'button', class: 'so-icone', 'aria-label': `Subir ${nome}`, 'data-nome': nome, 'data-acao': 'subir', disabled: i === 0, onclick: () => mover(nome, -1) }, icone('sobe', 20)),
      h('button', { type: 'button', class: 'so-icone', 'aria-label': `Descer ${nome}`, 'data-nome': nome, 'data-acao': 'descer', disabled: i === n.length - 1, onclick: () => mover(nome, 1) }, icone('desce', 20)))));
    if (!n.length) lista.append(h('li', { class: 'aj-vazio' }, t.vazio));
    if (foco) {
      const meus = [...lista.querySelectorAll('button')].filter(b => b.dataset.nome === foco.nome && !b.disabled);
      (meus.find(b => b.dataset.acao === foco.acao) || meus.find(b => b.dataset.acao !== 'abrir') || meus[0])?.focus();
    }
    // veio de uma cópia ou de outro aparelho e não está na lista: sem isto o livro ficaria em um grupo sem lugar
    const soltos = [...conta.keys()].filter(x => !n.includes(x));
    fora.replaceChildren(...(soltos.length ? [h('p', {}, `Usad${t.o}s em livros, mas fora da lista: ${soltos.join(', ')}.`),
      botao('Pôr na lista', () => D.salvarBiblioteca({ [t.lista]: [...nomes(), ...soltos] }))] : []));
  };
  const acrescentar = async () => {
    const v = novo.value.trim().replace(/\s+/g, ' ');
    if (!v) { novo.focus(); return; }
    const igual = nomes().find(x => semAcento(x) === semAcento(v));
    if (igual) { aviso(`${igual} já está na lista.`); return; }
    await D.salvarBiblioteca({ [t.lista]: [...nomes(), v] });
    novo.value = ''; novo.focus();
  };
  desenhar();
  return {
    el: secao(t.titulo, t.explicacao, lista, fora, formulario(acrescentar, { class: 'aj-linha' }, novo, h('button', { type: 'submit' }, 'Acrescentar'))),
    aoMudar: desenhar,
  };
}

function folhaItem(t, nome) {
  const n = usam(t, nome).length;
  const novo = h('input', { type: 'text', maxlength: 60, value: nome });
  const trocar = async () => {
    const v = novo.value.trim().replace(/\s+/g, ' ');
    if (!v) { novo.focus(); return; }
    f.fechar();
    if (v === nome) return;
    const igual = D.biblioteca()[t.lista].find(x => x !== nome && semAcento(x) === semAcento(v));
    if (igual && !await confirmar(`Juntar com ${igual}`, `Já existe um tema com esse nome. Os livros de ${nome} passam para ${igual}, e ${nome} sai da lista.`, 'Juntar')) return;
    const fica = igual || v;
    await D.salvarBiblioteca({ [t.lista]: D.biblioteca()[t.lista].map(x => (x === nome ? (igual ? null : fica) : x)).filter(Boolean) });
    const mudam = usam(t, nome).map(l => ({ id: l.id, [t.campo]: fica }));
    if (mudam.length) await D.salvarVarios(mudam);
    aviso(mudam.length ? `Nome mudado em ${livrosTxt(mudam.length)}.` : 'Nome mudado.');
  };
  const apagar = async () => {
    f.fechar();
    const livros = usam(t, nome);
    if (livros.length && !await confirmar(`Apagar ${nome}`, `${livrosTxt(livros.length)} ${livros.length === 1 ? 'fica' : 'ficam'} ${t.sem}. ${livros.length === 1 ? 'Ele continua' : 'Eles continuam'} na estante.`, `Apagar ${t.um}`)) return;
    await D.salvarBiblioteca({ [t.lista]: D.biblioteca()[t.lista].filter(x => x !== nome) });
    if (livros.length) await D.salvarVarios(livros.map(l => ({ id: l.id, ...t.limpar })));
    aviso(`${nome} saiu da lista.`);
  };
  const f = abrirFolha(nome, formulario(trocar, { class: 'aj-forma' },
    campo('Nome', novo, n ? `${livrosTxt(n)} ${n === 1 ? 'usa' : 'usam'} este tema e ${n === 1 ? 'acompanha' : 'acompanham'} o nome novo.` : `Nenhum livro usa este tema.`),
    h('div', { class: 'acoes' }, h('button', { type: 'submit', class: 'principal' }, 'Guardar nome'), botao(`Apagar ${t.um}`, apagar, { class: 'perigo' }))));
}

/* ---------- época dos autores ---------- */

function parteEpocas() {
  const lista = h('ul', { class: 'aj-lista' }), nomes = h('datalist', { id: 'aj-autores' });
  const autor = h('input', { type: 'text', maxlength: 120, list: 'aj-autores', autocomplete: 'off' });
  const ano = h('input', { type: 'text', inputmode: 'numeric', maxlength: 4, autocomplete: 'off' }), antes = h('input', { type: 'checkbox', id: 'aj-antes' });
  const erro = h('p', { class: 'aj-erro', role: 'alert' });
  const desenhar = () => {
    const ep = Object.entries(D.biblioteca().epocas || {}).sort((a, b) => a[1] - b[1]);
    lista.replaceChildren(...ep.map(([nome, a]) => h('li', {},
      h('span', { class: 'aj-item' }, h('span', {}, nome), h('small', { class: 'numero' }, a < 0 ? `${-a} a.C.` : String(a))),
      h('button', { type: 'button', class: 'so-icone', 'aria-label': `Tirar ${nome}`, onclick: async () => {
        const { [nome]: _, ...resto } = D.biblioteca().epocas;
        await D.salvarBiblioteca({ epocas: resto });
        aviso(`${nome} saiu da lista.`, { acao: { texto: 'Desfazer', fn: () => D.salvarBiblioteca({ epocas: { ...D.biblioteca().epocas, [nome]: a } }) } });
      } }, icone('apagar', 20)))));
    lista.hidden = !ep.length;
    nomes.replaceChildren(...[...new Set(D.livros().flatMap(l => l.autores))].sort((a, b) => a.localeCompare(b, 'pt-BR')).map(a => h('option', { value: a })));
  };
  const acrescentar = async () => {
    const nome = autor.value.trim().replace(/\s+/g, ' '), a = Number(ano.value.trim());
    erro.textContent = !nome ? 'Escreva o nome do autor.' : !/^\d{1,4}$/.test(ano.value.trim()) || !a || (!antes.checked && a > new Date().getFullYear()) ? 'Escreva o ano de nascimento, como 1839.' : '';
    if (erro.textContent) { (nome ? ano : autor).focus(); return; }
    // o mesmo autor escrito com outro acento ou caixa troca o que havia, em vez de criar outro
    const epocas = Object.fromEntries(Object.entries(D.biblioteca().epocas || {}).filter(([n]) => semAcento(n) !== semAcento(nome)));
    await D.salvarBiblioteca({ epocas: { ...epocas, [nome]: antes.checked ? -a : a } });
    autor.value = ano.value = ''; antes.checked = false; autor.focus();
  };
  desenhar();
  return {
    el: secao('Época dos autores', 'Serve para ordenar por época. O app já conhece vários autores. Acrescente aqui os que faltarem.', lista,
      formulario(acrescentar, { class: 'aj-forma' },
        h('div', { class: 'aj-epoca' }, campo('Autor', autor), campo('Ano de nascimento', ano)),
        erro, h('div', { class: 'aj-linha aj-fim' }, h('label', { class: 'aj-antes', for: 'aj-antes' }, antes, 'antes de Cristo'), h('button', { type: 'submit' }, 'Acrescentar'))), nomes),
    aoMudar: desenhar,
  };
}

/* ---------- cópia de segurança ---------- */

async function baixar(nome, conteudo, tipo) {
  const arquivo = new File([conteudo], nome, { type: tipo });
  // no app da tela inicial do iPhone o link de baixar abre uma página sem volta; lá, o certo é Compartilhar
  if (ehIPhone() && instalado() && navigator.canShare?.({ files: [arquivo] })) { try { await navigator.share({ files: [arquivo] }); } catch { /* a pessoa desistiu */ } return; }
  const url = URL.createObjectURL(arquivo), a = h('a', { href: url, download: nome });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function parteCopia() {
  const dia = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-'); };
  const resultado = h('p', { role: 'status' });
  const dizer = (texto, ruim) => { resultado.textContent = texto; resultado.classList.toggle('aj-erro', !!ruim); };
  const arquivo = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const f = arquivo.files[0];
    arquivo.value = '';
    if (!f) return;
    dizer('');
    const texto = await f.text();
    if (!await confirmar('Trazer uma cópia', 'Entram os livros e as trilhas da cópia que faltam aqui, inclusive o que você apagou depois dela. O que você mudou depois dela fica como está.', 'Trazer')) return;
    try {
      const c = await importarJSON(texto);
      dizer([c.novos ? quantos(c.novos, 'livro entrou', 'livros entraram') : 'Nenhum livro novo',
        c.atualizados && quantos(c.atualizados, 'foi atualizado', 'foram atualizados'),
        c.iguais && quantos(c.iguais, 'já estava aqui', 'já estavam aqui'),
        c.trilhas && quantos(c.trilhas, 'trilha entrou', 'trilhas entraram'),
        c.repetidos && `${c.repetidos} com ISBN ou título repetido ${c.repetidos === 1 ? 'ficou' : 'ficaram'} de fora`].filter(Boolean).join(', ') + '.');
    } catch (e) { dizer(e.message, true); }
  } });
  const comTrilhas = botao('Salvar trilhas (CSV)', () => baixar(`trilhas-${dia()}.csv`, exportarTrilhasCSV(D.trilhas(), D.livros()), 'text/csv'));
  const mostrar = () => { comTrilhas.hidden = !D.trilhas().length; };
  mostrar();
  return { aoMudar: mostrar, el: secao('Cópia de segurança', 'A cópia completa traz tudo de volta em qualquer aparelho. A planilha é para ler no Excel.',
    h('div', { class: 'acoes' },
      botao('Salvar cópia completa', () => baixar(`estante-${dia()}.json`, exportarJSON(), 'application/json')),
      botao('Salvar planilha (CSV)', () => baixar(`estante-${dia()}.csv`, exportarCSV(D.livros()), 'text/csv')),
      comTrilhas,
      botao('Trazer uma cópia', () => arquivo.click())),
    arquivo, resultado) };
}

/* ---------- instalar e sobre ---------- */

function parteInstalar() {
  const corpo = h('div', { class: 'aj-instalar' }), noIPhone = h('div', { class: 'aj-nota', hidden: true });
  const el = secao('Tela inicial', 'Instalado, o Atrium abre como aplicativo e funciona sem internet.', noIPhone, corpo);
  const desenhar = () => {
    el.hidden = instalado();
    const noSafari = ehIPhone() && !instalado(), tem = D.livros().length;
    noIPhone.hidden = !(noSafari && tem);
    noIPhone.replaceChildren(h('p', {}, S.conexao()
      ? 'No iPhone, o app da tela inicial guarda os dados separado do Safari e abre vazio. Depois de instalar, abra por lá e use Conectar, com o link deste aparelho.'
      : 'No iPhone, o app da tela inicial guarda os dados separado do Safari e abre vazio. Antes de instalar, ligue uma planilha ou salve a cópia completa, aqui embaixo, para trazer seus livros. O Safari também pode apagar os livros de um site que fica dias sem uso.'));
    corpo.replaceChildren(podeInstalar() ? h('div', { class: 'acoes' }, botao('Instalar', async () => { if (await instalar()) aviso('Atrium instalado.'); }))
      : h('p', {}, ehIPhone() ? 'No Safari, toque em Compartilhar e escolha Adicionar à Tela de Início.'
        : 'No celular Android, abra o menu do Chrome e escolha Adicionar à tela inicial. No iPhone, abra no Safari, toque em Compartilhar e escolha Adicionar à Tela de Início.'));
  };
  desenhar();
  return { el, aoMudarOferta: desenhar, aoMudar: desenhar, aoMudarSituacao: desenhar };
}

function parteSobre() {
  const fora = (href, texto) => h('a', { href, target: '_blank', rel: 'noopener' }, texto);
  return { el: secao('Sobre', null,
    h('p', {}, 'Os dados dos livros vêm da ', fora('https://brasilapi.com.br', 'BrasilAPI'), ', do ', fora('https://books.google.com', 'Google Books'), ' e da ', fora('https://openlibrary.org', 'Open Library'), '.'),
    h('p', {}, 'Letras Junicode, de Peter S. Baker, e Ysabeau, de Christian Thalmann, licença OFL (', fora('fontes/junicode-OFL.txt', 'Junicode'), ', ', fora('fontes/ysabeau-OFL.txt', 'Ysabeau'), '). Sala em três dimensões com three.js, licença ', fora('vendor/three-LICENSE.txt', 'MIT'), '. Leitor html5-qrcode, licença ', fora('vendor/html5-qrcode-LICENSE.txt', 'Apache 2.0'), '.')) };
}
