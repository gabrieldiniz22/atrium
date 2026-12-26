// A trilha de leitura: passos com vida própria (SPEC, regras 14 a 24). Funções puras, sem tela e sem armazenamento.
import { novoId, semAcento, medidasDe, igual, escolher, juntarListas, STATUS } from './modelo.js';

export const ESTADOS = { '': 'À espera', lendo: 'Lendo', lido: 'Li', parte: 'Li em parte', deixado: 'Deixei' };
export const PARA = ['', 'fundo', 'ocasiao', 'estimulo', 'repouso'];
export const TAMANHOS = ['', 'fino', 'grosso'];
export const LEITURAS = ['', 'naolido', 'lido'];
/** A situação escrita por extenso, como aparece na lista de passos. */
export const SITUACAO = { '': 'À espera', lendo: 'Em leitura', lido: 'Lido', parte: 'Lido em parte', deixado: 'Deixado' };
export const NOME_PARA = { '': '', fundo: 'Fundo', ocasiao: 'Ocasião', estimulo: 'Estímulo', repouso: 'Repouso' };
const FECHADOS = new Set(['lido', 'parte', 'deixado']);
export const fechado = p => FECHADOS.has(p.estado);

const texto = (v, max) => (v == null ? '' : String(v).replace(/\s+/g, ' ').trim().slice(0, max));
const longo = (v, max) => (v == null ? '' : String(v).trim().slice(0, max));
const dia = v => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : '');
const um = (v, lista) => (lista.includes(v) ? v : '');
const doTipo = x => x && typeof x === 'object' && !Array.isArray(x);

export function novoPasso(d = {}) {
  const estado = um(d.estado, Object.keys(ESTADOS)), livroId = texto(d.livroId, 100), titulo = texto(d.titulo, 200);
  return {
    id: texto(d.id, 100) || novoId(),
    livroId, titulo, autor: texto(d.autor, 120),
    enunciado: texto(d.enunciado, 140),
    pedido: doTipo(d.pedido) ? { tema: texto(d.pedido.tema, 60), tamanho: um(d.pedido.tamanho, TAMANHOS), leitura: um(d.pedido.leitura, LEITURAS) } : null,
    parte: texto(d.parte, 80), para: um(d.para, PARA), trecho: texto(d.trecho, 100),
    estado, inicio: dia(d.inicio), fim: FECHADOS.has(estado) ? dia(d.fim) : '',
    antes: estado === 'lendo' && d.antes in STATUS ? d.antes : '',
    quando: FECHADOS.has(estado) ? Number(d.quando) || 0 : 0,   // instante em que terminou: só desempata o mesmo dia
    nota: longo(d.nota, 600),
  };
}

export function novaTrilha(d = {}) {
  const agora = Date.now(), vistos = new Set();
  const lista = (l, fn) => (Array.isArray(l) ? l : []).filter(doTipo).map(fn).filter(x => !vistos.has(x.id) && vistos.add(x.id));
  return alinhar({
    id: d.id || novoId(), tipo: 'trilha', bibliotecaId: d.bibliotecaId || '',
    nome: texto(d.nome, 80) || 'Trilha sem nome', pergunta: texto(d.pergunta, 240),
    trechos: lista(d.trechos, t => ({ id: texto(t.id, 100) || novoId(), nome: texto(t.nome, 60) })),
    passos: lista(d.passos, novoPasso),
    resposta: longo(d.resposta, 3000), encerradaEm: dia(d.encerradaEm),
    criadoEm: Number(d.criadoEm) || agora, alteradoEm: Number(d.alteradoEm) || agora, apagado: !!d.apagado,
  });
}

/** Os trechos com os passos dentro. Sem divisão, um trecho só, sem nome. Passo de trecho que não existe mais vai para o último. */
export function trechosDe(t) {
  if (!t.trechos.length) return [{ id: '', nome: '', passos: t.passos }];
  const ids = new Set(t.trechos.map(x => x.id)), ultimo = t.trechos.at(-1).id;
  return t.trechos.map(x => ({ ...x, passos: t.passos.filter(p => (ids.has(p.trecho) ? p.trecho : ultimo) === x.id) }));
}
const ORDINAIS = ['Primeiro', 'Segundo', 'Terceiro', 'Quarto', 'Quinto', 'Sexto', 'Sétimo', 'Oitavo', 'Nono', 'Décimo'];
export const nomeDoTrecho = (x, i) => x.nome || (ORDINAIS[i] ? ORDINAIS[i] + ' trecho' : `Trecho ${i + 1}`);

/** "Um livro fino de Literatura que ainda não li" */
export function dizerPedido({ tema = '', tamanho = '', leitura = '' } = {}) {
  if (!tema && !tamanho && !leitura) return 'Um livro à minha escolha';
  return ['Um livro', tamanho, tema && 'de ' + tema, { naolido: 'que ainda não li', lido: 'que já li' }[leitura]].filter(Boolean).join(' ');
}
export const nomeDoPasso = (p, livro) => livro?.titulo || p.titulo || p.enunciado || (p.pedido ? dizerPedido(p.pedido) : livro?.isbn ? 'ISBN ' + livro.isbn : 'Passo em aberto');

/** Deixa `passos` na ordem em que aparecem na tela, cada um com o trecho em que está. */
export const alinhar = t => ({ ...t, passos: trechosDe(t).flatMap(x => x.passos.map(p => (p.trecho === x.id ? p : { ...p, trecho: x.id }))) });

/* ---------- leitura ---------- */

/** Onde a fita está: o passo em leitura ou o próximo à espera. `passo` é null quando todos já passaram. */
export function agora(t) {
  const p = t.passos.find(x => x.estado === 'lendo') || t.passos.find(x => !x.estado) || null;
  if (!p) return { passo: null, trecho: null, numero: 0, total: 0 };
  const trecho = trechosDe(t).find(x => x.passos.includes(p));
  return { passo: p, trecho, numero: trecho.passos.indexOf(p) + 1, total: trecho.passos.length };
}
/** A pilha, de baixo para cima: o que já passou, na ordem em que terminou, e por cima o que está em leitura. */
export const pilhaDe = passos => [
  ...passos.filter(fechado).map((p, i) => [p, i]).sort(([a, i], [b, j]) => (a.fim < b.fim ? -1 : a.fim > b.fim ? 1 : a.quando - b.quando || i - j)).map(x => x[0]),
  ...passos.filter(p => p.estado === 'lendo')];

/** "passo 3" ou, em trilha dividida, "passo 1 do trecho Os santos". A mesma conta do painel. */
export function dizerLugar(t, passoId) {
  const ts = trechosDe(t), i = ts.findIndex(x => x.passos.some(p => p.id === passoId)), n = ts[i].passos.findIndex(p => p.id === passoId) + 1;
  return `passo ${n}` + (ts.length < 2 ? '' : ts[i].nome ? ` do trecho ${ts[i].nome}` : ` do ${nomeDoTrecho(ts[i], i).toLowerCase()}`);
}

/** Que trilha manda em cada livro ao ordenar a estante: a mais antiga das abertas; sem aberta, a mais antiga. */
export function lugarNasTrilhas(trilhas) {
  const lugar = new Map();
  [...(trilhas || [])].sort((a, b) => !!a.encerradaEm - !!b.encerradaEm || a.criadoEm - b.criadoEm || (a.id < b.id ? -1 : 1))
    .forEach((t, ordem) => t.passos.forEach((p, i) => { if (p.livroId && !lugar.has(p.livroId)) lugar.set(p.livroId, { trilhaId: t.id, nome: t.nome, ordem, numero: i + 1 }); }));
  return lugar;
}

/* ---------- mudanças: recebem a trilha e devolvem outra ---------- */

export const mudarPasso = (t, id, campos) => ({ ...t, passos: t.passos.map(p => (p.id === id ? novoPasso({ ...p, ...campos, id }) : p)) });
export const tirarPasso = (t, id) => ({ ...t, passos: t.passos.filter(p => p.id !== id) });
/** Põe passos no fim de um trecho (o último, sem `trecho`) ou, com `antesDe`, antes de um passo. */
export function porPassos(t, novos, { trecho = t.trechos.at(-1)?.id || '', antesDe = null } = {}) {
  const vizinho = t.passos.findIndex(p => p.id === antesDe);
  const entram = novos.map(n => novoPasso({ ...n, trecho: vizinho >= 0 ? t.passos[vizinho].trecho : trecho }));
  const passos = [...t.passos]; passos.splice(vizinho >= 0 ? vizinho : passos.length, 0, ...entram);
  return alinhar({ ...t, passos });
}
export const passoDoLivro = l => ({ livroId: l.id, titulo: l.titulo, autor: l.autores?.[0] || '' });

/** Sobe (-1) ou desce (1) um lugar. Na beira de um trecho, passa para o trecho vizinho. */
export function andarPasso(t, id, sentido) {
  const ts = trechosDe(t), i = ts.findIndex(x => x.passos.some(p => p.id === id)), n = ts[i]?.passos.findIndex(p => p.id === id);
  if (i < 0) return t;
  const dentro = n + sentido >= 0 && n + sentido < ts[i].passos.length;
  if (!dentro && !ts[i + sentido]) return t;
  return moverPasso(t, id, dentro ? { trecho: ts[i].id, posicao: n + sentido } : { trecho: ts[i + sentido].id, posicao: sentido > 0 ? 0 : Infinity });
}
export function moverPasso(t, id, { trecho, posicao }) {
  const p = t.passos.find(x => x.id === id), ts = trechosDe(tirarPasso(t, id));
  const alvo = ts.find(x => x.id === trecho);
  if (!p || !alvo) return t;
  const lista = [...alvo.passos]; lista.splice(Math.min(posicao, lista.length), 0, { ...p, trecho });
  return { ...t, passos: ts.flatMap(x => (x === alvo ? lista : x.passos)) };
}
/** Começa um trecho novo neste passo: ele e os seguintes do mesmo trecho mudam de casa. */
export function abrirTrecho(t, passoId, nome) {
  const base = t.trechos.length ? t : alinharCom(t, [{ id: novoId(), nome: '' }]);
  const ts = trechosDe(base), i = ts.findIndex(x => x.passos.some(p => p.id === passoId)), n = ts[i]?.passos.findIndex(p => p.id === passoId);
  if (!(n > 0)) return t;                      // o primeiro passo já abre um trecho
  const novo = { id: novoId(), nome: texto(nome, 60) }, mudam = new Set(ts[i].passos.slice(n).map(p => p.id));
  const trechos = [...base.trechos]; trechos.splice(i + 1, 0, novo);
  return alinhar({ ...base, trechos, passos: base.passos.map(p => (mudam.has(p.id) ? { ...p, trecho: novo.id } : p)) });
}
const alinharCom = (t, trechos) => alinhar({ ...t, trechos });
/** Junta um trecho ao anterior (o primeiro, ao seguinte). O último que sobra perde a divisão. */
export function tirarTrecho(t, id) {
  const i = t.trechos.findIndex(x => x.id === id), destino = (t.trechos[i - 1] || t.trechos[i + 1])?.id || '';
  if (i < 0) return t;
  const trechos = t.trechos.filter(x => x.id !== id);
  return alinhar({ ...t, trechos: trechos.length > 1 || trechos[0]?.nome ? trechos : [], passos: t.passos.map(p => (p.trecho === id ? { ...p, trecho: destino } : p)) });
}

/**
 * Muda o estado de um passo e diz o que muda no livro. `emLeituraFora`: o outro passo, desta ou de outra trilha, que também lê
 * este livro, se houver. O status de antes é o que ele guardou: o de agora já é "lendo" por causa dele.
 * Devolve {trilha, livro}; `livro` é null ou {id, status}.
 */
export function mudarEstado(t, passoId, estado, { hoje, livro = null, emLeituraFora = false } = {}) {
  const p = t.passos.find(x => x.id === passoId);
  if (!p || p.estado === estado) return { trilha: t, livro: null };
  const campos = { estado };
  let status = null;
  if (estado === 'lendo') {
    campos.inicio = p.inicio || hoje;
    campos.antes = emLeituraFora?.antes ?? livro?.status ?? '';
    if (livro && livro.status !== 'lendo') status = 'lendo';
  } else {
    if (FECHADOS.has(estado)) { campos.fim = p.fim || hoje; campos.quando = Date.now(); }
    if (livro && estado === 'lido' && !p.parte) status = 'lido';
    else if (livro && p.estado === 'lendo' && livro.status === 'lendo' && !emLeituraFora) status = p.antes;
  }
  return { trilha: mudarPasso(t, passoId, campos), livro: status !== null && status !== livro.status ? { id: livro.id, status } : null };
}

/* ---------- dois aparelhos ---------- */

const juntarCampos = (base = {}, novo, velho) => Object.fromEntries(Object.keys(velho).map(c => [c, escolher(base[c], novo[c], velho[c])]));
/** Junta duas edições da mesma trilha: passo a passo e, no passo, campo a campo. */
export function juntarTrilhas(base, minha, dela) {
  const [n, v] = minha.alteradoEm > dela.alteradoEm ? [minha, dela] : [dela, minha], junto = { ...dela };
  for (const c of ['nome', 'pergunta', 'resposta', 'encerradaEm', 'apagado']) junto[c] = escolher(base[c], n[c], v[c]);
  for (const c of ['trechos', 'passos']) junto[c] = juntarListas(base[c], n[c], v[c], x => x.id, juntarCampos);
  return novaTrilha(junto);
}

/* ---------- a cena: livros de pé e a pilha ---------- */

const VAO = 2;                 // cm entre a pilha e os livros de pé
const FITA = 1.4;              // cm à direita da pilha, para a fita cair
const INCLINA = 6;             // graus: o próximo livro já encosta no vizinho
const CARTAO = { altura: 18, espessura: 1.8 };   // passo sem livro da estante
const limitar = (v, min, max) => Math.min(max, Math.max(min, v));
const SENO = Math.sin(INCLINA * Math.PI / 180), COSSENO = Math.cos(INCLINA * Math.PI / 180);

/**
 * Onde fica cada peça de um trecho, em px, a partir do canto de baixo à esquerda da tábua.
 * A escala conta com todos os livros nas duas posturas: nenhum muda de tamanho no meio do caminho.
 * Devolve {escala, tabuas:[{alto, pecas:[{id, x, y, l, a, giro}]}]}. `x, y` é o canto de baixo à esquerda do livro
 * em pé, que é também o eixo do giro. Só a primeira tábua tem pilha.
 */
export function cena(passos, livroDe, largura, { teto = 9.6, piso = 5.5, proximo = null } = {}) {
  const itens = new Map(passos.map(p => {
    const l = livroDe(p), m = l ? medidasDe(l) : CARTAO;
    return [p.id, { a: limitar(m.altura, 8, 48), l: limitar(m.espessura, 0.4, 15) }];
  }));
  const todos = [...itens.values()], soma = todos.reduce((s, m) => s + m.l, 0), maior = Math.max(1, ...todos.map(m => m.a));
  const escala = limitar(largura / (maior * (1 + SENO) + FITA + VAO + soma), piso, teto);
  const px = id => { const m = itens.get(id); return { l: Math.max(5, Math.round(m.l * escala)), a: Math.round(m.a * escala) }; };
  const tabuas = [{ alto: 0, pecas: [] }], pilha = pilhaDe(passos), dePe = passos.filter(p => !p.estado);
  let y = 0, fim = 0;
  for (const p of pilha) {
    const { l, a } = px(p.id), x = desalinho(p.id);
    y += l; fim = Math.max(fim, x + a);
    tabuas[0].pecas.push({ id: p.id, x, y, l, a, giro: 90 });
  }
  tabuas[0].alto = y;
  let x = pilha.length ? fim + Math.round((FITA + VAO) * escala) : 0;
  dePe.forEach((p, i) => {
    const { l, a } = px(p.id), vizinho = dePe[i + 1] && px(dePe[i + 1].id);
    // inclina só o que tem em quem encostar; o vizinho começa onde os dois se tocam
    const torto = p.id === proximo && !!vizinho, ocupa = torto ? Math.ceil(l * COSSENO + Math.min(a * COSSENO, vizinho.a) * SENO / COSSENO) : l;
    if (x > 0 && x + ocupa + (torto ? vizinho.l : 0) > largura) { tabuas.push({ alto: 0, pecas: [] }); x = 0; }
    const t = tabuas.at(-1);
    const eixo = torto ? Math.ceil(l * SENO) : 0;      // o pé direito do livro torto fica na tábua
    t.pecas.push({ id: p.id, x, y: eixo, l, a, giro: torto ? INCLINA : 0 });
    t.alto = Math.max(t.alto, torto ? Math.ceil(eixo + a * COSSENO) : a); x += ocupa;
  });
  return { escala, tabuas };
}
/** De 0 a 5 px, sempre o mesmo para o mesmo passo: pilha de verdade não fica no prumo. */
const desalinho = id => [...id].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 997, 7) % 6;

/* ---------- listas coladas e cópias antigas ---------- */

/** `itens`: [{trilha, trilhaOrdem, livro}]. Devolve as trilhas a guardar: as que já existem ganham passos no fim, as outras nascem. */
export function trilhasDeLista(itens, existentes) {
  const grupos = new Map();
  for (const i of itens) if (semAcento(i.trilha) && i.livro) { const c = semAcento(i.trilha); grupos.has(c) ? grupos.get(c).push(i) : grupos.set(c, [i]); }
  return [...grupos].map(([c, g]) => {
    const t = existentes.find(x => !x.encerradaEm && semAcento(x.nome) === c) || novaTrilha({ nome: g[0].trilha });
    const ja = new Set(t.passos.map(p => p.livroId));
    const novos = g.map((i, n) => [i, n]).sort(([a, m], [b, n]) => (a.trilhaOrdem ?? Infinity) - (b.trilhaOrdem ?? Infinity) || m - n).map(x => x[0]).filter(i => !ja.has(i.livro.id));
    return novos.length ? porPassos(t, novos.map(i => passoDoLivro(i.livro))) : null;
  }).filter(Boolean);
}
