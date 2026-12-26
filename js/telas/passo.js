// As folhas da trilha: criar, escolher livros, um passo, parar, passo em aberto, editar, juntar na mesa.
import { h, icone, aviso, abrirFolha, campo, curto, semInterromper, trocarFilhos } from '../ui.js';
import { medidasDe, semAcento } from '../modelo.js';
import { livro as lerLivro, livros, trilha as lerTrilha, trilhas, biblioteca, salvarVarios, mudarTrilha, apagarLivro, restaurarLivro, aoMudar } from '../dados.js';
import * as T from '../trilhas.js';
import { CAMINHOS, vitrine, falamDe, serveAoPedido } from '../vitrine.js';
import { ondeEncontrar, descreverLocal } from '../arrumar.js';
import { nomeDaCor } from '../cor.js';
import { mesmoLivro } from '../busca.js';
import { escolha, nomeDoLivro, quantos } from './estante.js';
import { abrirFicha } from './ficha.js';
import { criarCena } from './tabua.js';

/** O dia de hoje no fuso da pessoa. toISOString daria o dia de amanhã depois das 21h no Brasil. */
export const hoje = (d = new Date()) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n, i) => String(n).padStart(i ? 2 : 4, '0')).join('-');
/** "3 de dezembro", com o ano quando não é este ou quando `comAno`. */
export function porExtenso(dia, comAno = false) {
  if (!dia) return '';
  const [a, m, d] = dia.split('-').map(Number);
  return new Date(a, m - 1, d).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', ...(comAno || a !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
}
export const PARA = { fundo: 'Devagar, para formar você.', ocasiao: 'Para uma tarefa ou uma dúvida. Você procura o que precisa.', estimulo: 'Para acender a vontade. Um trecho basta.', repouso: 'Para descansar. Leia como quiser.' };
export const livroDe = p => (p.livroId ? lerLivro(p.livroId) : null);
export const nomeDe = p => T.nomeDoPasso(p, livroDe(p));
const breve = p => curto(nomeDe(p));
/** O outro passo, de qualquer trilha, que também está lendo o livro de `p`. */
const outroLendo = p => (p.livroId ? trilhas().flatMap(t => t.passos).find(x => x.id !== p.id && x.livroId === p.livroId && x.estado === 'lendo') || null : null);
const mudarEstado = (t, p, estado, dia = hoje()) => T.mudarEstado(t, p.id, estado, { hoje: dia, livro: livroDe(p), emLeituraFora: outroLendo(p) });
export const endereco = (id, fim) => `#trilhas?t=${encodeURIComponent(id)}${fim ? '&ver=fim' : ''}`;

const naoGuardou = e => { console.error(e); aviso('Não foi possível guardar. Veja se há espaço livre no aparelho e tente de novo.'); return null; };
/** Toda mudança passa por aqui: parte da trilha como está agora e avisa se não guardar. */
export const mudar = (id, fn) => mudarTrilha(id, fn).catch(naoGuardou);

/** Volta um passo ao que era, sem tocar no resto da trilha, que pode ter mudado em outro aparelho nesse meio tempo. */
const voltarPasso = (id, antes, livro) => mudar(id, t => ({ trilha: T.mudarPasso(t, antes.id, antes), livro: livro && lerLivro(livro.id) ? { id: livro.id, status: livro.status } : null }));
const desfazer = fn => ({ acao: { texto: 'Desfazer', fn } });

/** Muda o estado de um passo e o status do livro. Com `texto`, avisa e oferece desfazer. */
export async function passar(id, p, estado, { texto = '', dia = hoje(), campos = null } = {}) {
  const l = livroDe(p);
  const ok = await mudar(id, t => {
    const r = mudarEstado(t, p, estado, dia);
    return campos ? { ...r, trilha: T.mudarPasso(r.trilha, p.id, campos) } : r;
  });
  if (ok && texto) aviso(texto, desfazer(() => voltarPasso(id, p, l)));
  return ok;
}

const linhaQueToca = (titulo, explicacao, fn) => h('button', { type: 'button', class: 'tr-linha', onclick: fn }, h('strong', {}, titulo), h('small', {}, explicacao));

/* ---------- criar e editar ---------- */

export function folhaNova(inicial = {}) {
  const nome = h('input', { type: 'text', maxlength: 80, autocomplete: 'off', value: inicial.nome || '' });
  const pergunta = h('textarea', { maxlength: 240, rows: 2, class: 'tr-curto' });
  const erro = h('p', { class: 'fi-erro', role: 'alert' });
  let criou = false;
  const criar = async e => {
    e.preventDefault();
    if (!nome.value.trim()) { erro.textContent = 'Dê um nome à trilha.'; nome.focus(); return; }
    const [t] = await salvarVarios([T.novaTrilha({ nome: nome.value, pergunta: pergunta.value })]).catch(naoGuardou) || [];
    if (!t) return;
    criou = true; f.fechar();
    if (inicial.aoCriar) inicial.aoCriar(t); else location.hash = endereco(t.id);
  };
  const f = abrirFolha('Nova trilha', h('form', { class: 'tr-form', novalidate: true, onsubmit: criar },
    campo('Nome', nome), erro, campo('Pergunta, se houver', pergunta, 'O que você quer entender com estes livros?'),
    h('div', { class: 'acoes' }, h('button', { type: 'submit', class: 'principal' }, 'Criar trilha'))),
  { mudou: () => !criou && !!(nome.value.trim() || pergunta.value.trim()) });
  nome.focus();
}

export function folhaEditar(id) {
  const t = lerTrilha(id);
  if (!t) return;
  const nome = h('input', { type: 'text', maxlength: 80, autocomplete: 'off', value: t.nome, onchange: () => (nome.value.trim() ? mudar(id, x => ({ ...x, nome: nome.value })) : (nome.value = lerTrilha(id).nome)) });
  const pergunta = h('textarea', { maxlength: 240, rows: 2, class: 'tr-curto', value: t.pergunta, onchange: () => mudar(id, x => ({ ...x, pergunta: pergunta.value })) });
  const f = abrirFolha('Editar a trilha', [
    campo('Nome', nome), campo('Pergunta, se houver', pergunta, 'O que você quer entender com estes livros?'),
    h('div', { class: 'acoes' },
      h('button', { type: 'button', onclick: async () => { f.fechar(); await encerrar(id, !t.encerradaEm); } }, t.encerradaEm ? 'Reabrir a trilha' : 'Encerrar a trilha'),
      h('button', { type: 'button', class: 'simples perigo', onclick: async () => {
        f.fechar(); location.hash = '#trilhas';
        await apagarLivro(id).catch(naoGuardou);
        aviso('A trilha saiu. Os livros continuam na estante.', desfazer(() => restaurarLivro(id)));
      } }, 'Apagar a trilha'))]);
}
export async function encerrar(id, sim) {
  const antes = lerTrilha(id)?.encerradaEm || '';
  if (await mudar(id, t => ({ ...t, encerradaEm: sim ? hoje() : '' }))) aviso(sim ? 'Trilha encerrada.' : 'Trilha reaberta.', desfazer(() => mudar(id, t => ({ ...t, encerradaEm: antes }))));
}

/* ---------- escolher livros ---------- */

const LIDOS = [{ id: '', nome: 'todos os livros' }, { id: 'naolido', nome: 'os que não li' }, { id: 'lido', nome: 'os que já li' }];

/** A lista de livros com a frase de filtro. `linha(livro)` desenha cada um. Devolve {el, listar, caminho}. */
function listaDeEscolha({ caminho = 'tema', pergunta = '', pedido = null, linha, aoListar, vazioDoPedido = '' }) {
  const estado = { caminho, leitura: pedido?.leitura || '', tema: pedido?.tema || '', tamanho: pedido?.tamanho || '', busca: '' };
  const caminhos = CAMINHOS.filter(c => c.id !== 'pergunta' || falamDe(livros(), pergunta).length || caminho === 'pergunta');
  const temas = [...new Map(livros().filter(l => l.tema).map(l => [semAcento(l.tema), l.tema])).values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const opTemas = [{ id: '', nome: 'todos os temas' }, ...temas.map(t => ({ id: t, nome: t }))];
  if (!opTemas.some(t => t.id === estado.tema)) opTemas.push({ id: estado.tema, nome: estado.tema });
  const quais = escolha('Quais livros', LIDOS, estado.leitura, v => { estado.leitura = v; listar(); });
  const tema = escolha('De que tema', opTemas, estado.tema, v => { estado.tema = v; listar(); });
  const ordem = escolha('Em que ordem', caminhos, estado.caminho, v => { estado.caminho = v; listar(); aoListar?.(); });
  const busca = h('input', { type: 'search', placeholder: 'Título ou autor', 'aria-label': 'Buscar por título ou autor', autocomplete: 'off', oninput: () => { estado.busca = busca.value; listar(); } });
  const nota = h('p', { role: 'status', hidden: true }), lista = h('div', { class: 'tr-lista' });

  function listar() {
    const palavras = semAcento(estado.busca).split(/\s+/).filter(Boolean);
    const ls = livros().filter(l => serveAoPedido(l, estado) && palavras.every(p => semAcento([l.titulo, ...l.autores].join(' ')).includes(p)));
    const semPergunta = estado.caminho === 'pergunta' && !falamDe(livros(), pergunta).length;
    nota.textContent = !ls.length ? (palavras.length || !vazioDoPedido ? 'Nenhum livro assim.' : vazioDoPedido) : semPergunta ? 'Nenhum livro seu usa essas palavras. Aqui estão todos.' : '';
    nota.hidden = !nota.textContent;
    const grupos = vitrine(ls, { caminho: estado.caminho, pergunta }, biblioteca());
    lista.replaceChildren(...(ls.length ? grupos.map(g => h('section', {}, h('h3', {}, g.rotulo), h('ul', { class: 'tr-escolher' }, g.livros.map(linha)))) : [h('div', { class: 'acoes' }, h('button', { type: 'button', onclick: () => {
      Object.assign(estado, { leitura: '', tema: '', tamanho: '', busca: '' }); busca.value = ''; quais.definir(LIDOS, ''); tema.definir(opTemas, ''); listar();
    } }, 'Mostrar todos os livros'))]));
  }
  return {
    listar, get caminho() { return estado.caminho; },
    el: h('div', { class: 'tr-escolha' }, h('p', { class: 'es-frase' }, 'Mostrar ', quais, ' de ', tema, ' ', ordem), h('label', { class: 'tr-busca' }, icone('busca', 20), busca), nota, lista),
  };
}
const dorso = l => { const m = medidasDe(l); return h('span', { class: 'ar-dorso', 'aria-hidden': 'true' }, h('i', { class: l.cor ? '' : 'es-crua', style: { ...(l.cor ? { '--cor': l.cor } : {}), width: Math.max(4, Math.min(30, m.espessura * 4.2)) + 'px', height: Math.min(60, m.altura * 2.1) + 'px' } })); };

/** Marca livros e põe todos na trilha de uma vez. A bandeja mostra a fila se formando com as próprias lombadas. */
export function folhaEscolher(id, { caminho = 'tema', trecho } = {}) {
  const t = lerTrilha(id);
  if (!t) return;
  const jaNela = new Set(t.passos.map(p => p.livroId)), marcados = [], passos = new Map(), linhas = new Map();
  let guardou = false;
  const bandeja = criarCena({ teto: () => (matchMedia('(min-width: 860px)').matches ? 4 : 3), piso: 2.2, uma: true }), botaoPor = h('button', { type: 'button', class: 'principal', onclick: guardar });

  // por época e por tamanho, entram na ordem da tela; por tema e pela pergunta, na ordem do toque
  const naFila = () => {
    if (!['epoca', 'curtos'].includes(lista.caminho)) return marcados;
    const ordem = new Map(vitrine(livros(), { caminho: lista.caminho }, biblioteca()).flatMap(g => g.livros).map((l, i) => [l.id, i]));
    return [...marcados].sort((a, b) => ordem.get(a) - ordem.get(b));
  };
  const ts = T.trechosDe(t), base = (ts.find(x => x.id === trecho) || ts.at(-1)).passos.length;   // o número que o passo terá na trilha
  const detalhe = (l, fila) => [fila.includes(l.id) && `Passo ${base + fila.indexOf(l.id) + 1}`, l.autores[0], l.status === 'lido' && 'você já leu', jaNela.has(l.id) && 'já está nesta trilha'].filter(Boolean).join(', ');
  function linha(l) {
    const nota = h('small', {}, detalhe(l, naFila()));
    const marca = h('input', { type: 'checkbox', checked: marcados.includes(l.id), onchange: () => {
      if (marca.checked) marcados.push(l.id); else marcados.splice(marcados.indexOf(l.id), 1);
      pintar();
    } });
    linhas.set(l.id, { l, nota });
    return h('li', {}, h('label', {}, marca, dorso(l), h('span', {}, h('strong', {}, nomeDoLivro(l)), nota)));
  }
  function pintar() {
    const fila = naFila();
    for (const { l, nota } of linhas.values()) nota.textContent = detalhe(l, fila);
    for (const x of fila) if (!passos.has(x)) passos.set(x, T.novoPasso(T.passoDoLivro(lerLivro(x) || {})));
    bandeja.hidden = !fila.length;   // vazia, só tiraria lugar da lista no celular
    if (fila.length) bandeja.desenhar(fila.map(x => passos.get(x)), livroDe);
    botaoPor.disabled = !fila.length;
    botaoPor.textContent = fila.length ? `Pôr ${quantos(fila.length, 'livro', 'livros')} na trilha` : 'Escolha os livros';
  }
  async function guardar() {
    const novos = naFila().map(x => passos.get(x));
    if (!lerTrilha(id)) { guardou = true; f.fechar(); aviso('Esta trilha não está mais aqui. Ela pode ter sido apagada em outro aparelho.'); return; }
    if (!await mudar(id, x => T.porPassos(x, novos, trecho && x.trechos.some(y => y.id === trecho) ? { trecho } : {}))) return;
    guardou = true; f.fechar();
    aviso(novos.length === 1 ? `${breve(novos[0])} entrou na trilha.` : `${novos.length} livros entraram na trilha.`, desfazer(() => mudar(id, x => novos.reduce((y, p) => T.tirarPasso(y, p.id), x))));
  }
  const lista = listaDeEscolha({ caminho, pergunta: t.pergunta, linha: l => linha(l), aoListar: () => pintar() });
  const f = abrirFolha('Escolher livros', [lista.el, h('div', { class: 'tr-bandeja' }, bandeja, botaoPor)], { mudou: () => !guardou && marcados.length > 0, perda: 'Os livros marcados não entram na trilha.' });
  f.el.classList.add('tr-folha');
  lista.listar(); pintar();
}

/** Escolhe um livro só. Tocar na linha escolhe e fecha. */
export function escolherUm({ titulo = 'Escolher o livro', pedido = null, aoEscolher }) {
  const linha = l => h('li', {}, h('button', { type: 'button', class: 'tr-um', onclick: () => { f.fechar(); aoEscolher(l); } }, dorso(l), h('span', {}, h('strong', {}, nomeDoLivro(l)), h('small', {}, [l.autores[0], l.status === 'lido' && 'você já leu'].filter(Boolean).join(', ')))));
  const lista = listaDeEscolha({ pedido, linha, vazioDoPedido: pedido ? 'Nenhum livro seu atende a isto agora.' : '' });
  const f = abrirFolha(titulo, lista.el);
  f.el.classList.add('tr-folha');
  lista.listar();
}

/** Troca o livro de um passo e mantém para quê, parte e nota. */
export function trocar(id, p) {
  const l = livroDe(p), aberto = !p.livroId && !p.titulo;
  escolherUm({ titulo: aberto ? 'Escolher o livro' : 'Trocar o livro', pedido: aberto ? p.pedido : null, aoEscolher: async novo => {
    const ok = await mudar(id, t => {
      // passo que já entrou no mosaico mantém situação e datas; o que estava em leitura volta a esperar, com o livro novo
      const r = p.estado === 'lendo' ? mudarEstado(t, p, '') : { trilha: t, livro: null };
      return { ...r, trilha: T.mudarPasso(r.trilha, p.id, T.passoDoLivro(novo)) };
    });
    if (ok) aviso(aberto ? `${curto(nomeDoLivro(novo))} entrou neste passo.` : `Trocado por ${curto(nomeDoLivro(novo))}.`, desfazer(() => voltarPasso(id, p, l)));
  } });
}

/* ---------- passos que não vêm da estante ---------- */

export function folhaDeFora(id, trecho) {
  const titulo = h('input', { type: 'text', maxlength: 200, autocomplete: 'off' }), autor = h('input', { type: 'text', maxlength: 120, autocomplete: 'off' });
  const erro = h('p', { class: 'fi-erro', role: 'alert' });
  let guardou = false;
  const f = abrirFolha('Livro que ainda não tenho', h('form', { class: 'tr-form', novalidate: true, onsubmit: async e => {
    e.preventDefault();
    if (!titulo.value.trim()) { erro.textContent = 'Escreva o título.'; titulo.focus(); return; }
    const dados = { titulo: titulo.value.trim(), autores: autor.value.trim() ? [autor.value.trim()] : [] }, meu = mesmoLivro(dados, livros());
    const novo = T.novoPasso(meu ? T.passoDoLivro(meu) : { titulo: dados.titulo, autor: dados.autores[0] });
    if (!await mudar(id, t => T.porPassos(t, [novo], trecho ? { trecho } : {}))) return;
    guardou = true; f.fechar();
    aviso(meu ? 'Você já tem este livro. Ele entrou na trilha.' : `${curto(dados.titulo)} entrou na trilha.`, desfazer(() => mudar(id, t => T.tirarPasso(t, novo.id))));
  } }, campo('Título', titulo), erro, campo('Autor', autor), h('div', { class: 'acoes' }, h('button', { type: 'submit', class: 'principal' }, 'Pôr na trilha'))),
  { mudou: () => !guardou && !!titulo.value.trim() });
  titulo.focus();
}

export function folhaAberto(id, trecho) {
  const pedido = { tamanho: '', tema: '', leitura: 'naolido' };
  const temas = [...new Map(livros().filter(l => l.tema).map(l => [semAcento(l.tema), l.tema])).values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const seu = h('input', { type: 'text', maxlength: 140, autocomplete: 'off' });
  const f = abrirFolha('Passo em aberto', h('form', { class: 'tr-form', novalidate: true, onsubmit: async e => {
    e.preventDefault();
    const novo = T.novoPasso(seu.value.trim() ? { enunciado: seu.value } : { pedido });
    if (!await mudar(id, t => T.porPassos(t, [novo], trecho ? { trecho } : {}))) return;
    f.fechar();
    aviso('O passo entrou na trilha.', desfazer(() => mudar(id, t => T.tirarPasso(t, novo.id))));
  } },
  h('p', {}, 'Deixe a escolha para a hora, com a estante à sua frente.'),
  h('p', { class: 'es-frase' }, 'Um livro ', escolha('Tamanho', [{ id: '', nome: 'de qualquer tamanho' }, { id: 'fino', nome: 'fino' }, { id: 'grosso', nome: 'grosso' }], '', v => { pedido.tamanho = v; }),
    ' de ', escolha('Tema', [{ id: '', nome: 'qualquer tema' }, ...temas.map(t => ({ id: t, nome: t }))], '', v => { pedido.tema = v; }),
    ' ', escolha('Leitura', [{ id: 'naolido', nome: 'que ainda não li' }, { id: 'lido', nome: 'que já li' }, { id: '', nome: 'lido ou não' }], 'naolido', v => { pedido.leitura = v; })),
  campo('Ou escreva do seu jeito', seu, 'O que você escrever vale no lugar da frase.'),
  h('div', { class: 'acoes' }, h('button', { type: 'submit', class: 'principal' }, 'Pôr na trilha'))));
}

/* ---------- parar ---------- */

/** `aoParar(estado)` recebe 'parte', 'deixado' ou ''. */
export function folhaParar(id, p, aoParar) {
  const nome = breve(p), ir = async (estado, texto) => { f.fechar(); if (await passar(id, p, estado, { texto })) aoParar?.(estado); };
  const f = abrirFolha('Parar aqui', [
    h('p', {}, 'Para retomar um dia, toque no livro na lista.'),
    h('div', { class: 'tr-linhas' },
      linhaQueToca('Li em parte', 'Entra no mosaico com algumas falhas. Se quiser, escreva até onde foi.', () => ir('parte', `${nome} entrou no mosaico.`)),
      linhaQueToca('Deixei este livro', 'Entra no mosaico em pedra sem cor. O desenho continua.', () => ir('deixado', `${nome} entrou no mosaico, em pedra sem cor.`)),
      linhaQueToca('Só uma pausa', 'Volta a ficar de pé, à espera.', () => ir('', `${nome} voltou a ficar de pé.`)))]);
}

/* ---------- um passo ---------- */

export function folhaPasso(id, passoId) {
  const achar = () => { const t = lerTrilha(id), p = t?.passos.find(x => x.id === passoId); return p ? { t, p } : null; };
  let { t, p } = achar() || {};
  if (!p) return;
  const partes = [], pendentes = new Set();
  const guardar = campos => mudar(id, x => T.mudarPasso(x, passoId, campos));

  /** Campo que guarda enquanto a pessoa escreve. */
  function texto(rotulo, nome, controle, ajuda) {
    let sujo = false, relogio = null;
    const salvar = async () => { clearTimeout(relogio); if (!sujo) return; sujo = false; pendentes.delete(salvar); if (!await guardar({ [nome]: controle.value })) { sujo = true; pendentes.add(salvar); } };
    controle.value = p[nome];
    controle.addEventListener('input', () => { sujo = true; pendentes.add(salvar); clearTimeout(relogio); relogio = setTimeout(salvar, 700); });
    controle.addEventListener('change', salvar);
    partes.push(() => { if (!sujo && document.activeElement !== controle) controle.value = p[nome]; });
    return campo(rotulo, controle, ajuda);
  }
  function opcoes(rotulo, lista, valor, aoTocar) {
    const bs = lista.map(([v, nome]) => h('button', { type: 'button', class: 'fi-opcao', onclick: () => aoTocar(v) }, nome));
    const pintar = () => bs.forEach((b, i) => b.setAttribute('aria-pressed', String(valor() === lista[i][0])));
    pintar(); partes.push(pintar);
    return h('fieldset', { class: 'fi-grupo' }, h('legend', {}, rotulo), h('div', { class: 'fi-opcoes tr-opcoes' }, bs));
  }

  const linhaPara = h('p', { class: 'tr-para' }), pintarPara = () => { linhaPara.textContent = PARA[p.para] || ''; linhaPara.hidden = !p.para; };
  pintarPara(); partes.push(pintarPara);
  const quatro = h('details', { class: 'tr-quatro' }, h('summary', {}, 'O que quer dizer cada um'), h('dl', {}, Object.keys(PARA).map(k => [h('dt', {}, T.NOME_PARA[k]), h('dd', {}, PARA[k])])), h('small', {}, 'Os quatro tipos vêm de A.-D. Sertillanges, em A vida intelectual.'));

  const lugar = h('div', { class: 'tr-form' }), nomeTrecho = h('input', { type: 'text', maxlength: 60, autocomplete: 'off' });
  const pintarLugar = () => {
    if (lugar.contains(document.activeElement) && document.activeElement === nomeTrecho) return;
    const ts = T.trechosDe(t), meu = ts.find(x => x.passos.some(y => y.id === passoId)), n = meu.passos.findIndex(y => y.id === passoId);
    const posicao = h('select', { value: String(n), 'data-foco': 'posicao', onchange: () => mudar(id, x => T.moverPasso(x, passoId, { trecho: meu.id, posicao: Number(posicao.value) })) }, meu.passos.map((_, i) => h('option', { value: String(i) }, String(i + 1))));
    const trecho = ts.length > 1 && h('select', { value: meu.id, 'data-foco': 'trecho', onchange: () => mudar(id, x => T.moverPasso(x, passoId, { trecho: trecho.value, posicao: Infinity })) }, ts.map((x, i) => h('option', { value: x.id }, T.nomeDoTrecho(x, i))));
    trocarFilhos(lugar, campo('Posição', posicao), trecho && campo('Trecho', trecho),
      n > 0 && h('div', { class: 'fi-novo-tema' }, campo('Começar um trecho aqui, com o nome', nomeTrecho), h('button', { type: 'button', onclick: async () => {
        const nome = nomeTrecho.value; nomeTrecho.value = ''; nomeTrecho.blur();
        if (await mudar(id, x => T.abrirTrecho(x, passoId, nome))) { atualizar(); lugar.querySelector('[data-foco="trecho"]')?.focus(); }
      } }, 'Começar trecho')));
  };
  pintarLugar(); partes.push(pintarLugar);

  const acoes = h('div', { class: 'acoes fi-fim' }), pintarAcoes = () => acoes.replaceChildren(...[
    livroDe(p) && h('button', { type: 'button', onclick: () => abrirFicha(p.livroId) }, 'Abrir a ficha do livro'),
    h('button', { type: 'button', onclick: () => trocar(id, p) }, p.livroId || p.titulo ? 'Trocar o livro' : 'Escolher o livro'),
    h('button', { type: 'button', class: 'simples perigo', onclick: async () => {
      const antes = p, l = livroDe(p), i = t.passos.findIndex(y => y.id === passoId), seguinte = t.passos[i + 1]?.id;
      parar(); f.fechar();
      const ok = await mudar(id, x => { const r = mudarEstado(x, p, ''); return { ...r, trilha: T.tirarPasso(r.trilha, passoId) }; });
      if (ok) aviso(`${breve(antes)} saiu da trilha.`, desfazer(() => mudar(id, x => ({ trilha: T.porPassos(x, [antes], seguinte ? { antesDe: seguinte } : { trecho: antes.trecho }), livro: l && lerLivro(l.id) ? { id: l.id, status: l.status } : null }))));
    } }, 'Tirar da trilha')].filter(Boolean));
  pintarAcoes(); partes.push(pintarAcoes);

  const data = (rotulo, nome) => { const c = h('input', { type: 'date', value: p[nome], max: '2999-12-31', onchange: () => guardar({ [nome]: c.value }) }); const pintar = () => { if (document.activeElement !== c) c.value = p[nome]; c.disabled = nome === 'fim' && !T.fechado(p); }; pintar(); partes.push(pintar); return campo(rotulo, c); };
  const f = abrirFolha(nomeDe(p), [
    opcoes('Situação', Object.entries(T.ESTADOS), () => p.estado, v => passar(id, p, v, { texto: v === 'lendo' ? `${breve(p)} está em leitura.` : v ? `${breve(p)} entrou no mosaico.` : `${breve(p)} voltou a esperar.` })),
    opcoes('Para que você lê', Object.keys(PARA).map(k => [k, T.NOME_PARA[k]]), () => p.para, v => guardar({ para: p.para === v ? '' : v })),
    linhaPara, quatro,
    texto('Que parte', 'parte', h('input', { type: 'text', maxlength: 80, autocomplete: 'off' }), 'Como livros I e II. Vazio quer dizer o livro inteiro.'),
    texto('Uma frase para guardar', 'nota', h('textarea', { maxlength: 600, rows: 3, class: 'tr-curto' })),
    h('details', { class: 'fi-mais' }, h('summary', {}, 'Datas'), h('div', { class: 'fi-medidas tr-datas' }, data('Começo', 'inicio'), data('Fim', 'fim'))),
    h('details', { class: 'fi-mais' }, h('summary', {}, 'Lugar na trilha'), lugar), acoes,
  ], { aoFechar: () => { parar(); escoar(); document.removeEventListener('visibilitychange', escoar); removeEventListener('pagehide', escoar); } });
  const escoar = () => { for (const s of [...pendentes]) s(); };
  document.addEventListener('visibilitychange', escoar); addEventListener('pagehide', escoar);
  const atualizar = () => {
    const r = achar();
    if (!r) { f.fechar(); aviso('Este passo não está mais na trilha.'); return; }
    ({ t, p } = r);
    f.el.querySelector('header h2').textContent = nomeDe(p);
    for (const x of partes) x();
  };
  const parar = aoMudar(semInterromper(() => f.el.open && atualizar()));
}

/* ---------- juntar na mesa ---------- */

/** Os livros do trecho na ordem de caminhar pelas prateleiras. Quem pega todos tem a pilha de verdade na mesa. */
export const paraJuntar = passos => {
  const moveis = biblioteca().moveis, vistos = new Set();
  return passos.filter(p => !p.estado).map(livroDe).filter(l => l && descreverLocal(l.local, moveis) && !vistos.has(l.id) && vistos.add(l.id))
    .map(l => ({ l, i: moveis.findIndex(m => m.id === l.local.movelId) }))
    .sort((a, b) => a.i - b.i || a.l.local.prateleira - b.l.local.prateleira || a.l.local.posicao - b.l.local.posicao).map(x => x.l);
};
export function folhaJuntar(passos) {
  const ls = paraJuntar(passos), moveis = biblioteca().moveis, todos = livros(), grupos = new Map();
  for (const l of ls) { const c = descreverLocal(l.local, moveis); grupos.set(c, [...(grupos.get(c) || []), l]); }
  const f = abrirFolha('Juntar os livros na mesa', [
    h('p', {}, 'Na ordem das suas prateleiras, para pegar todos de uma vez. Depois a pilha fica com você.'),
    [...grupos].map(([lugar, xs]) => h('section', { class: 'tr-juntar' }, h('h3', {}, lugar), h('ul', { class: 'tr-escolher' }, xs.map(l => h('li', {}, h('label', {},
      h('input', { type: 'checkbox' }), dorso(l), h('span', {}, h('strong', {}, nomeDoLivro(l)), h('small', {}, ondeEncontrar(l, todos, moveis).slice(lugar.length + 2))))))))),
    h('div', { class: 'acoes' }, h('button', { type: 'button', class: 'principal', onclick: () => f.fechar() }, 'Pronto'))]);
}

/* ---------- a pista ---------- */

/** "Azul, fino, na prateleira 2 de Estante da sala": o bastante para achar com os olhos, sem dizer o nome. */
export function darPista(l) {
  const m = medidasDe(l), lugar = descreverLocal(l.local, biblioteca().moveis);
  const cor = l.cor && nomeDaCor(l.cor), partes = [cor, m.espessura <= 1.5 ? 'fino' : m.espessura > 3 ? 'grosso' : '', l.altura > 24 ? 'alto' : l.altura && l.altura < 19 ? 'baixinho' : ''].filter(Boolean);
  const s = [...partes, lugar ? 'em ' + lugar : l.titulo && `com um título que começa com ${l.titulo[0].toUpperCase()}`].filter(Boolean).join(', ');
  return s[0].toUpperCase() + s.slice(1) + '.';
}
/** Um livro esquecido que atende ao passo em aberto: não lido e fora de qualquer trilha. A pessoa procura na estante de verdade. */
export function folhaPista(id, p) {
  const emTrilha = new Set(trilhas().flatMap(t => t.passos.map(x => x.livroId)));
  let fila = livros().filter(l => l.titulo && l.status !== 'lido' && !emTrilha.has(l.id) && serveAoPedido(l, p.pedido)).map(l => [Math.random(), l]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  if (!fila.length) { aviso('Nenhum livro esquecido atende a este passo agora.'); return; }
  const corpo = h('div', { class: 'tr-form' }), f = abrirFolha('Uma pista', corpo);
  const mostrar = () => trocarFilhos(corpo, h('p', {}, 'Há um livro esquecido na sua estante. Levante e procure:'), h('p', { class: 'tr-pista' }, darPista(fila[0])),
    h('div', { class: 'acoes' }, h('button', { type: 'button', class: 'principal', 'data-foco': 'principal', onclick: revelar }, 'Achei'),
      fila.length > 1 && h('button', { type: 'button', 'data-foco': 'outra', onclick: () => { fila = [...fila.slice(1), fila[0]]; mostrar(); } }, 'Outra pista')));
  const revelar = () => {
    const l = fila[0];
    trocarFilhos(corpo, h('p', {}, 'Era este?'), h('div', { class: 'tr-achado' }, dorso(l), h('div', {}, h('h3', {}, nomeDoLivro(l)), h('p', {}, l.autores.join(', ')))),
      h('div', { class: 'acoes' }, h('button', { type: 'button', class: 'principal', 'data-foco': 'principal', onclick: async () => {
        f.fechar();
        if (await mudar(id, t => T.mudarPasso(t, p.id, T.passoDoLivro(l)))) aviso(`${curto(nomeDoLivro(l))} entrou neste passo.`, desfazer(() => voltarPasso(id, p, null)));
      } }, 'Pôr neste passo'), h('button', { type: 'button', 'data-foco': 'outra', onclick: () => { fila = fila.length > 1 ? [...fila.slice(1), fila[0]] : fila; mostrar(); } }, fila.length > 1 ? 'Procurar outro' : 'Voltar à pista')));
  };
  mostrar();
}
