// Tudo o que o app guarda no aparelho. A tela lê da memória; cada mudança vai para o IndexedDB.
import { novoLivro, novoId, TEMAS_INICIAIS } from './modelo.js';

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

function bancoIndexedDB(nome = 'estante') {
  return new Promise((ok, erro) => {
    const p = indexedDB.open(nome, 1);
    p.onupgradeneeded = () => { p.result.createObjectStore('livros'); p.result.createObjectStore('kv'); };
    p.onerror = () => erro(p.error);
    p.onsuccess = () => {
      const db = p.result;
      ok({
        persistente: true,
        lerTudo: tabela => new Promise((sim, nao) => {
          const saida = [], c = db.transaction(tabela).objectStore(tabela).openCursor();
          c.onerror = () => nao(c.error);
          c.onsuccess = () => { const r = c.result; if (!r) return sim(saida); saida.push({ chave: r.key, valor: r.value }); r.continue(); };
        }),
        gravar: (tabela, pares) => new Promise((sim, nao) => {
          const t = db.transaction(tabela, 'readwrite');
          for (const [ch, v] of pares) t.objectStore(tabela).put(v, ch);
          t.oncomplete = () => sim();
          t.onerror = t.onabort = () => nao(t.error);
        }),
      });
    };
  });
}

/** Abre os dados. Devolve `{persistente}`; falso quando nada será guardado ao fechar. */
export async function abrir(adaptador, { canal: nomeCanal = adaptador ? null : 'estante' } = {}) {
  if (adaptador) banco = adaptador;
  else {
    try { banco = await bancoIndexedDB(); } catch (e) { console.error('IndexedDB indisponível', e); banco = bancoEmMemoria(); }
  }
  LIVROS = new Map((await banco.lerTudo('livros')).map(r => [r.chave, r.valor]));
  const kv = Object.fromEntries((await banco.lerTudo('kv')).map(r => [r.chave, r.valor]));
  // uma chave por preferência: duas abas abertas não apagam a preferência uma da outra
  PREFS = Object.fromEntries(Object.entries(kv).filter(([c]) => c.startsWith('pref:')).map(([c, v]) => [c.slice(5), v]));
  BIBLIOTECA = kv.biblioteca || null;
  if (!BIBLIOTECA) {
    // alteradoEm 0: a biblioteca recém-criada nunca vence a que já existe no servidor
    BIBLIOTECA = { id: novoId(), nome: 'Minha biblioteca', temas: [...TEMAS_INICIAIS], trilhas: [], moveis: [], epocas: {}, alteradoEm: 0 };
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

const limpo = l => { const { _pendente, ...resto } = l; return structuredClone(resto); };

export const livros = () => [...LIVROS.values()].filter(l => !l.apagado).map(limpo);
export const livro = id => { const l = LIVROS.get(id); return l && !l.apagado ? limpo(l) : null; };
export const livroPorISBN = isbn => { const l = isbn && [...LIVROS.values()].find(x => !x.apagado && x.isbn === isbn); return l ? limpo(l) : null; };

/** Cria ou altera. Com `id` existente, muda só os campos enviados. Devolve o livro guardado. */
export async function salvarLivro(dados) { return (await salvarVarios([dados]))[0]; }

export const salvarVarios = emOrdem(async varios => {
  const agora = Date.now(), novos = [];
  for (const d of varios) {
    const antes = d.id && LIVROS.get(d.id);
    const l = novoLivro({ ...(antes || {}), ...d, bibliotecaId: BIBLIOTECA.id });
    l.criadoEm = antes ? antes.criadoEm : (d.criadoEm || agora);
    // sempre maior que a versão anterior, mesmo com o relógio do aparelho atrasado
    l.alteradoEm = Math.max(agora, antes ? antes.alteradoEm + 1 : 0);
    l._pendente = true;
    novos.push(l);
  }
  await banco.gravar('livros', novos.map(l => [l.id, l]));
  for (const l of novos) LIVROS.set(l.id, l);
  contar({ livros: novos });
  avisar({ livros: true });
  return novos.map(limpo);
});

export async function apagarLivro(id) { if (LIVROS.has(id)) await salvarLivro({ id, apagado: true }); }
export async function restaurarLivro(id) { return LIVROS.has(id) ? salvarLivro({ id, apagado: false }) : null; }

/* ---------- biblioteca e preferências ---------- */

export const biblioteca = () => { const { _pendente, ...b } = BIBLIOTECA; return structuredClone(b); };

export const salvarBiblioteca = emOrdem(async parcial => {
  const { id, ...resto } = parcial;
  const b = { ...BIBLIOTECA, ...structuredClone(resto), alteradoEm: Math.max(Date.now(), BIBLIOTECA.alteradoEm + 1), _pendente: true };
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

/** `enviados`: o mesmo formato de `pendentes()`. Só confirma o que não mudou depois do envio. */
export const marcarEnviados = emOrdem(async enviados => {
  const pares = [];
  for (const e of enviados.livros || []) {
    const l = LIVROS.get(e.id);
    if (l && l._pendente && l.alteradoEm === e.alteradoEm) pares.push([l.id, { ...l, _pendente: false }]);
  }
  if (pares.length) { await banco.gravar('livros', pares); for (const [id, l] of pares) LIVROS.set(id, l); contar({ livros: pares.map(p => p[1]) }); }
  if (enviados.biblioteca && BIBLIOTECA._pendente && BIBLIOTECA.alteradoEm === enviados.biblioteca.alteradoEm) {
    const b = { ...BIBLIOTECA, _pendente: false };
    await banco.gravar('kv', [['biblioteca', b]]);
    BIBLIOTECA = b;
    contar({ biblioteca: b });
  }
});

/** Junta o que veio de outro aparelho: para cada registro, vale o `alteradoEm` maior. */
export const mesclar = emOrdem(async ({ livros: vindos = [], biblioteca: b = null }) => {
  let mudou = false, mudouB = false;
  if (b && b.id) {
    const outra = b.id !== BIBLIOTECA.id, maisNova = (b.alteradoEm || 0) > BIBLIOTECA.alteradoEm;
    if (outra || maisNova) {
      const fica = maisNova ? { ...BIBLIOTECA, ...structuredClone(b), _pendente: false } : { ...BIBLIOTECA, id: b.id, _pendente: true };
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
    if (meu && meu.alteradoEm >= v.alteradoEm) continue;
    const l = { ...novoLivro(v), bibliotecaId: BIBLIOTECA.id, _pendente: false };
    pares.push([l.id, l]);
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
