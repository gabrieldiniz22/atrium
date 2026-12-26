// Tudo o que o app guarda no aparelho. A tela lê da memória; cada mudança vai para o IndexedDB.
import { novoLivro, novoId, TEMAS_INICIAIS, igual, juntarLivros, juntarBibliotecas, mesmoLivro } from './modelo.js';
import { novaTrilha, novoPasso, passoDoLivro, juntarTrilhas } from './trilhas.js';
import { ehQuestoes, estragada, novaNota, juntarQuestoes } from './questoes.js';

// A trilha e o tema de perguntas moram na mesma caixa dos livros, marcados com `tipo`: viajam, se juntam e se confirmam pelo mesmo caminho.
const ehTrilha = r => r?.tipo === 'trilha', ehLivro = r => !!r && !ehTrilha(r) && !ehQuestoes(r);
const novoRegistro = d => (ehTrilha(d) ? novaTrilha(d) : ehQuestoes(d) ? novaNota(d) : novoLivro(d));
const juntarRegistros = (base, meu, dele) => (ehTrilha(dele) ? juntarTrilhas : ehQuestoes(dele) ? juntarQuestoes : juntarLivros)(base, meu, dele);

const CAMPOS_NOVOS = ['avaliacao', 'lidoEm', 'fora'];

// Cada pasta do site tem os seus dados: uma cópia de teste na mesma conta não mexe nos livros de verdade.
const NOME = 'estante:' + new URL('..', import.meta.url).pathname;

let banco = null;
let LIVROS = new Map();
let BIBLIOTECA = null;
let PREFS = {};
let canal = null;
const ouvintes = new Set();

// Uma gravação por vez: cada uma parte do que a anterior deixou. Sem a fila, dois campos do mesmo
// livro salvos juntos partiriam da mesma versão e um apagaria o outro.
let fila = Promise.resolve();
const emOrdem = fn => (...a) => { const vez = fila.then(() => fn(...a)); fila = vez.catch(() => {}); return vez; };

/* ---------- armazenamento ---------- */

/** Guarda em memória: usado nos testes e quando o navegador recusa o IndexedDB. */
export function bancoEmMemoria(inicial = {}) {
  const t = { livros: new Map(), kv: new Map(Object.entries(inicial)) };
  return {
    persistente: false,
    async lerTudo(nome) { return [...t[nome].entries()].map(([chave, valor]) => ({ chave, valor: structuredClone(valor) })); },
    async gravar(nome, pares) { for (const [c, v] of pares) t[nome].set(c, structuredClone(v)); },
  };
}

const abrirIndexedDB = nome => new Promise((ok, erro) => {
  const p = indexedDB.open(nome, 1);
  p.onupgradeneeded = () => { p.result.createObjectStore('livros'); p.result.createObjectStore('kv'); };
  p.onerror = () => erro(p.error);
  p.onsuccess = () => ok(p.result);
});

async function bancoIndexedDB(nome = NOME) {
  let db = await abrirIndexedDB(nome);
  // o iPhone às vezes derruba a conexão com o app em segundo plano: abre outra e repete uma vez
  const insistir = async fn => {
    try { return await fn(); } catch (e) {
      console.warn('banco, segunda tentativa', e);
      try { db.close(); } catch { /* já estava fechada */ }
      db = await abrirIndexedDB(nome);
      return fn();
    }
  };
  return {
    persistente: true,
    lerTudo: tabela => insistir(() => new Promise((sim, nao) => {
      const saida = [], c = db.transaction(tabela).objectStore(tabela).openCursor();
      c.onerror = () => nao(c.error);
      c.onsuccess = () => { const r = c.result; if (!r) return sim(saida); saida.push({ chave: r.key, valor: r.value }); r.continue(); };
    })),
    gravar: (tabela, pares) => insistir(() => new Promise((sim, nao) => {
      const t = db.transaction(tabela, 'readwrite');
      for (const [ch, v] of pares) t.objectStore(tabela).put(v, ch);
      t.oncomplete = () => sim();
      t.onerror = t.onabort = () => nao(t.error);
    })),
  };
}

/** Abre os dados. Devolve `{persistente}`; falso quando nada será guardado ao fechar. */
export async function abrir(adaptador, { canal: nomeCanal = adaptador ? null : NOME } = {}) {
  if (adaptador) banco = adaptador;
  else {
    try { banco = await bancoIndexedDB(); } catch (e) { console.error('IndexedDB indisponível', e); banco = bancoEmMemoria(); }
  }
  // tema que uma versão antiga do app gravou como livro em branco não entra: a sincronização o traz inteiro de novo
  LIVROS = new Map((await banco.lerTudo('livros')).filter(r => !estragada(r.valor)).map(r => [r.chave, r.valor]));
  const kv = Object.fromEntries((await banco.lerTudo('kv')).map(r => [r.chave, r.valor]));
  // uma chave por preferência: duas abas abertas não apagam a preferência uma da outra
  PREFS = Object.fromEntries(Object.entries(kv).filter(([c]) => c.startsWith('pref:')).map(([c, v]) => [c.slice(5), v]));
  BIBLIOTECA = kv.biblioteca || null;
  if (!BIBLIOTECA) {
    // alteradoEm 0: a biblioteca recém-criada nunca vence a que já existe no servidor
    BIBLIOTECA = { id: novoId(), nome: 'Minha biblioteca', temas: [...TEMAS_INICIAIS], moveis: [], epocas: {}, alteradoEm: 0 };
    await banco.gravar('kv', [['biblioteca', BIBLIOTECA]]);
  }
  canal?.close();
  canal = nomeCanal && globalThis.BroadcastChannel ? new BroadcastChannel(nomeCanal) : null;
  if (canal) canal.onmessage = e => receberDeOutraAba(e.data);
  if (!adaptador) globalThis.navigator?.storage?.persist?.().catch(() => {});
  return { persistente: banco.persistente };
}

/* ---------- outras abas abertas ---------- */

// Cada aba lê da própria memória. Sem isto, editar em uma aba apagaria o que foi escrito na outra.
const contar = o => canal?.postMessage(o);
function receberDeOutraAba({ livros: ls = [], biblioteca: b, pref }) {
  let mudou = false;
  for (const l of ls) {
    const meu = LIVROS.get(l.id);
    if (estragada(l)) continue;                 // a outra aba ainda está na versão antiga
    if (meu && meu.alteradoEm > l.alteradoEm) continue;
    LIVROS.set(l.id, l); mudou = true;
  }
  const mudouB = !!b && (b.id !== BIBLIOTECA.id || b.alteradoEm >= BIBLIOTECA.alteradoEm);
  if (mudouB) BIBLIOTECA = b;
  if (pref) PREFS = { ...PREFS, [pref.chave]: pref.valor };
  if (mudou || mudouB) avisar({ livros: mudou, biblioteca: mudouB, deFora: true });
}
export function fechar() { canal?.close(); canal = null; }

/* ---------- avisos de mudança ---------- */

/** Chama `fn({livros, biblioteca})` depois de cada mudança. Devolve a função que cancela. */
export function aoMudar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); }
function avisar(o) { for (const f of [...ouvintes]) { try { f(o); } catch (e) { console.error(e); } } }

/* ---------- livros ---------- */

// `_pendente`: ainda não chegou ao servidor. `_base`: a última versão que o servidor confirmou, para juntar
// campo a campo quando outro aparelho mudou o mesmo livro. Os dois ficam só aqui.
const limpo = l => { const { _pendente, _base, ...resto } = l; return structuredClone(resto); };
const baseDe = antes => (!antes ? null : antes._pendente ? antes._base ?? null : limpo(antes));

export const registros = () => [...LIVROS.values()].filter(l => !l.apagado).map(limpo);
const quais = fn => [...LIVROS.values()].filter(r => !r.apagado && fn(r)).map(limpo);
const qual = (id, fn) => { const r = LIVROS.get(id); return fn(r) && !r.apagado ? limpo(r) : null; };
/** Os livros da estante de verdade: os que ocupam lugar na sala, na busca, na contagem e no plano de arrumação. */
export const livros = () => quais(r => ehLivro(r) && !r.fora);
/** Todos os livros de que o app sabe alguma coisa, inclusive os lidos que não estão na estante. */
export const leituras = () => quais(ehLivro);
export const trilhas = () => quais(ehTrilha);
/** Os temas de perguntas. */
export const questoes = () => quais(ehQuestoes);
export const questoesApagadas = () => [...LIVROS.values()].filter(r => r.apagado && ehQuestoes(r)).map(limpo);
export const livro = id => qual(id, ehLivro);
export const trilha = id => qual(id, ehTrilha);
export const tema = id => qual(id, ehQuestoes);
export const livroPorISBN = isbn => { const l = isbn && [...LIVROS.values()].find(x => !x.apagado && !x.fora && x.isbn === isbn); return l ? limpo(l) : null; };

/**
 * Cria ou altera. Com `id` existente, muda só os campos enviados. Devolve o livro guardado.
 * `automatico`: a mudança não veio da pessoa (busca nas bases) e perde para o que ela escreveu em outro aparelho.
 */
export async function salvarLivro(dados, opcoes) { return (await salvarVarios([dados], opcoes))[0]; }

async function gravarVarios(varios, { automatico = false } = {}) {
  const agora = Date.now(), novos = [];
  const preparar = (d, automatico) => {
    const antes = d.id && LIVROS.get(d.id);
    const l = novoRegistro({ ...(antes || {}), ...d, bibliotecaId: BIBLIOTECA.id });
    l.criadoEm = antes ? antes.criadoEm : (d.criadoEm || agora);
    // sempre maior que a versão anterior, mesmo com o relógio do aparelho atrasado
    l.alteradoEm = antes && automatico ? antes.alteradoEm + 1 : Math.max(agora, antes ? antes.alteradoEm + 1 : 0);
    l._pendente = true;
    l._base = baseDe(antes);
    return l;
  };
  // livro que chega à estante e já era conhecido como lido fora dela: é o mesmo, e mantém a nota, a data e as anotações
  const deFora = quais(r => ehLivro(r) && r.fora);
  const chega = d => {
    if (d.id || d.fora || !ehLivro(d) || !deFora.length) return d;
    const isbn = novoLivro(d).isbn, f = (isbn && deFora.find(l => l.isbn === isbn)) || (d.titulo && mesmoLivro({ ...d, autores: d.autores || [] }, deFora));
    if (!f) return d;
    deFora.splice(deFora.indexOf(f), 1);
    return { ...Object.fromEntries(Object.entries(d).filter(([, v]) => v !== '' && v != null && !(Array.isArray(v) && !v.length))), id: f.id, fora: false };
  };
  for (const d of varios) novos.push(preparar(chega(d), automatico));

  // o passo guarda uma cópia do nome do livro, para o dia em que ele sair da estante (regra 14)
  // e a base de uma resposta também (regra 38), a não ser que ela tenha o nome de uma nota do Obsidian
  const nomes = new Map(novos.filter(l => ehLivro(l) && l.titulo).map(l => [l.id, l]));
  const comNome = x => { const l = !x.link && nomes.get(x.livroId), c = l && passoDoLivro(l); return c && (c.titulo !== x.titulo || c.autor !== x.autor) ? { ...x, titulo: c.titulo, autor: c.autor } : x; };
  const renomeado = r => {
    if (ehTrilha(r)) { const passos = r.passos.map(p => { const c = comNome(p); return c === p ? p : novoPasso(c); }); return passos.some((p, i) => p !== r.passos[i]) ? { passos } : null; }
    const perguntas = r.perguntas.map(p => { const bases = p.bases.map(comNome); return bases.some((b, i) => b !== p.bases[i]) ? { ...p, bases } : p; });
    return perguntas.some((p, i) => p !== r.perguntas[i]) ? { perguntas } : null;
  };
  if (nomes.size) for (const r of [...LIVROS.values()].filter(x => !ehLivro(x) && !x.apagado && !novos.some(n => n.id === x.id)).concat(novos.filter(x => !ehLivro(x)))) {
    const muda = renomeado(r);
    if (!muda) continue;
    if (novos.includes(r)) Object.assign(r, muda); else novos.push(preparar({ id: r.id, ...muda }, true));
  }
  await banco.gravar('livros', novos.map(l => [l.id, l]));
  for (const l of novos) LIVROS.set(l.id, l);
  contar({ livros: novos });
  avisar({ livros: true });
  return novos.slice(0, varios.length).map(limpo);
}
export const salvarVarios = emOrdem(gravarVarios);

/** `fn` recebe a trilha como está agora e devolve {trilha, livro}, a trilha mudada ou null para não mexer. Tudo em uma gravação só. */
export const mudarTrilha = emOrdem(async (id, fn) => {
  const t = trilha(id), r = t && fn(t);
  if (!r) return null;
  const { trilha: nova, livro: l = null } = r.tipo ? { trilha: r } : r;
  return (await gravarVarios([{ ...nova, id }, ...(l ? [l] : [])]))[0];
});

/** `fn` recebe o tema de perguntas como está agora e devolve o tema mudado, ou null para não mexer. */
export const mudarTema = emOrdem(async (id, fn) => {
  const t = tema(id), nova = t && fn(t);
  return nova ? (await gravarVarios([{ ...nova, id }]))[0] : null;
});

export async function apagarLivro(id) { if (LIVROS.has(id)) await salvarLivro({ id, apagado: true }); }
export async function restaurarLivro(id) { return LIVROS.has(id) ? salvarLivro({ id, apagado: false }) : null; }

/* ---------- biblioteca e preferências ---------- */

export const biblioteca = () => limpo(BIBLIOTECA);

export const salvarBiblioteca = emOrdem(async parcial => {
  const { id, ...resto } = parcial;
  const b = { ...BIBLIOTECA, ...structuredClone(resto), alteradoEm: Math.max(Date.now(), BIBLIOTECA.alteradoEm + 1), _pendente: true, _base: baseDe(BIBLIOTECA) };
  await banco.gravar('kv', [['biblioteca', b]]);
  BIBLIOTECA = b;
  contar({ biblioteca: b });
  avisar({ biblioteca: true });
  return biblioteca();
});

/** Preferências deste aparelho: não sincronizam. */
export const preferencia = (chave, padrao = null) => (chave in PREFS ? structuredClone(PREFS[chave]) : padrao);
export async function salvarPreferencia(chave, valor) {
  PREFS = { ...PREFS, [chave]: structuredClone(valor) };
  await banco.gravar('kv', [['pref:' + chave, PREFS[chave]]]);
  contar({ pref: { chave, valor: PREFS[chave] } });
}

/* ---------- para a sincronização ---------- */

/** O que ainda não chegou ao servidor. `biblioteca` é null quando não mudou. */
export const pendentes = () => ({
  livros: [...LIVROS.values()].filter(l => l._pendente).map(limpo),
  biblioteca: BIBLIOTECA._pendente ? biblioteca() : null,
});

/** O que muda em um registro quando o servidor confirma `e`. Devolve null quando nada muda. */
function confirmado(l, e) {
  if (!l?._pendente) return null;
  if (l.alteradoEm === e.alteradoEm) return { ...l, _pendente: false, _base: null };
  // mudou de novo depois do envio: continua pendente, agora em cima do que o servidor já tem
  return e.alteradoEm > (l._base?.alteradoEm ?? -1) ? { ...l, _base: e } : null;
}

/** `enviados`: o mesmo formato de `pendentes()`. Só confirma o que não mudou depois do envio. */
export const marcarEnviados = emOrdem(async enviados => {
  const pares = [];
  for (const e of enviados.livros || []) {
    const l = confirmado(LIVROS.get(e.id), e);
    if (l) pares.push([l.id, l]);
  }
  if (pares.length) { await banco.gravar('livros', pares); for (const [id, l] of pares) LIVROS.set(id, l); contar({ livros: pares.map(p => p[1]) }); }
  const b = enviados.biblioteca && confirmado(BIBLIOTECA, enviados.biblioteca);
  if (b) {
    await banco.gravar('kv', [['biblioteca', b]]);
    BIBLIOTECA = b;
    contar({ biblioteca: b });
  }
});

/**
 * Junta o que veio de outro aparelho. Se o registro também mudou aqui e há uma versão em comum, junta campo a campo
 * e o resultado sobe de novo; nos outros casos vale o `alteradoEm` maior.
 */
export const mesclar = emOrdem(async ({ livros: vindos = [], biblioteca: b = null }) => {
  let mudou = false, mudouB = false;
  const mudouNosDois = (meu, dele) => meu?._pendente && meu._base && dele.alteradoEm > meu._base.alteradoEm;
  const juntar = (fn, meu, dele) => {
    const junto = fn(meu._base, limpo(meu), dele);
    return igual(junto, dele) ? { ...dele, _pendente: false, _base: null }
      : { ...junto, alteradoEm: Math.max(meu.alteradoEm, dele.alteradoEm) + 1, _pendente: true, _base: dele };
  };
  if (b && b.id === BIBLIOTECA.id && mudouNosDois(BIBLIOTECA, b)) {
    const fica = juntar(juntarBibliotecas, BIBLIOTECA, structuredClone(b));
    await banco.gravar('kv', [['biblioteca', fica]]);
    BIBLIOTECA = fica; mudouB = true;
  } else if (b && b.id) {
    const outra = b.id !== BIBLIOTECA.id, maisNova = (b.alteradoEm || 0) > BIBLIOTECA.alteradoEm;
    if (outra || maisNova) {
      const fica = maisNova ? { ...BIBLIOTECA, ...structuredClone(b), _pendente: false, _base: null } : { ...BIBLIOTECA, id: b.id, _pendente: true, _base: null };
      await banco.gravar('kv', [['biblioteca', fica]]);
      BIBLIOTECA = fica; mudouB = true;
      if (outra) {
        const meus = [...LIVROS.values()].map(l => ({ ...l, bibliotecaId: b.id }));
        await banco.gravar('livros', meus.map(l => [l.id, l]));
        for (const l of meus) LIVROS.set(l.id, l);
      }
    }
  }
  const pares = [];
  for (const v of vindos) {
    if (!v || !v.id) continue;
    const meu = LIVROS.get(v.id);
    if (estragada(v)) {
      // um aparelho com a versão antiga subiu o tema em branco: o daqui, inteiro, volta a subir por cima
      if (meu) pares.push([v.id, { ...meu, alteradoEm: Math.max(meu.alteradoEm, v.alteradoEm || 0) + 1, _pendente: true, _base: null }]);
      continue;
    }
    // versão antiga do app não conhece estes campos e os devolve em falta: valem os daqui, que sobem de novo
    const faltam = ehLivro(v) && meu ? CAMPOS_NOVOS.filter(c => !(c in v) && meu[c]) : [];
    const veio = { ...novoRegistro(faltam.length ? { ...v, ...Object.fromEntries(faltam.map(c => [c, meu[c]])) } : v), bibliotecaId: BIBLIOTECA.id };
    // o mesmo arquivo trazido em dois aparelhos antes de eles se conhecerem: sem versão em comum, junta sem perder o que foi escrito
    if (ehQuestoes(veio) && meu?._pendente && !meu._base && !veio.apagado && !meu.apagado) pares.push([v.id, juntar(juntarRegistros, meu, veio)]);
    else if (mudouNosDois(meu, veio)) pares.push([v.id, juntar(juntarRegistros, meu, veio)]);
    else if (!meu || meu.alteradoEm < v.alteradoEm) pares.push([v.id, faltam.length ? { ...veio, alteradoEm: v.alteradoEm + 1, _pendente: true, _base: novoRegistro(v) } : { ...veio, _pendente: false, _base: null }]);
    // o daqui vale, mas agora se sabe o que o servidor tem: a próxima edição do outro lado se junta em cima disto
    else if (meu._pendente && !meu._base) pares.push([v.id, { ...meu, _base: veio }]);
  }
  if (pares.length) {
    await banco.gravar('livros', pares);
    for (const [id, l] of pares) LIVROS.set(id, l);
    mudou = true;
  }
  if (mudou || mudouB) {
    contar({ livros: pares.map(p => p[1]), biblioteca: mudouB ? BIBLIOTECA : undefined });
    avisar({ livros: mudou, biblioteca: mudouB, deFora: true });
  }
  return { livros: pares.length };
});
