// As perguntas que a pessoa quer saber responder, por tema, com as palavras dela (SPEC, regras 32 a 41).
// Funções puras, sem tela e sem armazenamento: o modelo, a leitura e a escrita das notas do Obsidian, e as junções.
import { novoId, semAcento, igual, escolher, juntarListas } from './modelo.js';

/** Todo tema tem o id começando assim: até um aparelho com a versão antiga, que perde o `tipo`, deixa rastro do que era. */
export const PREFIXO = 'questoes-';
export const MAXIMO = 8;   // perguntas por tema
export const LIMITES = { texto: 240, resposta: 500, explicacao: 2400, objecao: 1600 };
export const CAMPOS = ['texto', 'resposta', 'explicacao', 'objecao', 'bases'];
export const NOME_CAMPO = { nome: 'O nome do tema', abertura: 'A frase de abertura', texto: 'A pergunta', resposta: 'A resposta', explicacao: 'A explicação', objecao: 'A objeção mais forte', bases: 'A base' };
const TAMANHO_MAXIMO = 46000;   // em caracteres, para caber em uma célula da planilha

const linha = (v, max) => (v == null ? '' : String(v).replace(/\s+/g, ' ').trim().slice(0, max).trim());
const longo = (v, max) => (v == null ? '' : String(v).replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').trim().slice(0, max).trim());
const doTipo = x => x && typeof x === 'object' && !Array.isArray(x);
const lista = l => (Array.isArray(l) ? l : []).filter(doTipo);

/** Resumo curto de um texto, para saber se mudou sem guardar o texto. Espaço e quebra de linha não contam. */
export function resumo(v) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (const c of linha(v, Infinity)) { const n = c.codePointAt(0); a = Math.imul(a ^ n, 2654435761); b = Math.imul(b ^ n, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36).slice(-9);
}

/* ---------- modelo ---------- */

/** Parênteses sem par e ponto e vírgula quebrariam a lista de bases ao voltar para o Obsidian. */
function semSobra(v) {
  let n = 0;
  for (const c of v) { if (c === '(') n++; if (c === ')' && --n < 0) break; }
  return n ? v.replace(/[()]/g, '') : v;
}
export function novaBase(d = {}) {
  const titulo = linha(d.titulo, 240).replace(/;/g, ',').replace(/^[-*] +/, '');
  return {
    id: linha(d.id, 100) || novoId(),
    livroId: linha(d.livroId, 100),
    titulo: d.link || d.livroId || d.autor ? titulo : semSobra(titulo), autor: linha(d.autor, 120).replace(/[;[\]|]/g, ' ').trim(),
    link: linha(d.link, 300).replace(/[[\]]/g, ''),      // o nome exato da nota no Obsidian, quando veio de lá
    detalhe: semSobra(linha(d.detalhe, 160)),
  };
}
export function novaPergunta(d = {}) {
  const objecao = longo(d.objecao, LIMITES.objecao);
  return {
    id: linha(d.id, 100) || novoId(),
    texto: linha(d.texto, LIMITES.texto) || 'Pergunta sem texto',
    resposta: longo(d.resposta, LIMITES.resposta), explicacao: longo(d.explicacao, LIMITES.explicacao),
    temObjecao: !!d.temObjecao || !!objecao, objecao,
    bases: semRepetir(lista(d.bases).map(novaBase).filter(b => b.titulo || b.link)).slice(0, 30), rever: !!d.rever,
  };
}
const semRisco = s => s.replace(/(?:(?:^|\n)\s*---)+$/, '').trim();       // a linha que separa a abertura das perguntas
const semRepetir = l => { const vistos = new Set(); return l.filter(x => !vistos.has(x.id) && vistos.add(x.id)); };
const marcas = o => (doTipo(o) ? Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === 'string' || doTipo(v)).map(([k, v]) => [k, typeof v === 'string' ? v.slice(0, 12) : marcas(v)])) : {});

export function novaNota(d = {}) {
  const agora = Date.now();
  return {
    id: d.id || PREFIXO + novoId(), tipo: 'questoes', bibliotecaId: d.bibliotecaId || '',
    nome: linha(d.nome, 80) || 'Tema sem nome', abertura: semRisco(longo(d.abertura, 600)),
    perguntas: semRepetir(lista(d.perguntas).map(novaPergunta)),
    cabecalho: longo(d.cabecalho, 1000),                 // o cabeçalho da nota como veio do Obsidian
    // o que o Obsidian tinha na última vez que veio (`visto`) e o que o app mandou para lá (`levado`), em resumos
    cofre: doTipo(d.cofre) ? { ordem: (Array.isArray(d.cofre.ordem) ? d.cofre.ordem : []).map(String), visto: marcas(d.cofre.visto), levado: marcas(d.cofre.levado) } : null,
    criadoEm: Number(d.criadoEm) || agora, alteradoEm: Number(d.alteradoEm) || agora, apagado: !!d.apagado,
  };
}
export const ehQuestoes = r => r?.tipo === 'questoes';
/** Tema que passou por uma versão antiga do app e voltou como livro em branco. */
export const estragada = r => !!r && String(r.id).startsWith(PREFIXO) && r.tipo !== 'questoes';
export const respondida = p => !!(p.resposta || p.explicacao);
export const cabe = n => JSON.stringify(n).length <= TAMANHO_MAXIMO;

/** O mesmo tema criado em dois aparelhos nasce com o mesmo id, e na sincronização os dois viram um. */
export const idDoTema = (nome, usados = []) => { const id = PREFIXO + resumo(semAcento(nome)); return usados.includes(id) ? PREFIXO + novoId() : id; };
const idDaPergunta = (notaId, texto, usados) => { const id = 'p' + resumo(notaId + ' ' + semAcento(texto)); return usados.has(id) ? novoId() : id; };

/* ---------- mudanças: recebem o tema e devolvem outro ---------- */

export const mudarPergunta = (n, id, campos) => ({ ...n, perguntas: n.perguntas.map(p => (p.id === id ? novaPergunta({ ...p, ...campos, id }) : p)) });
export const tirarPergunta = (n, id) => ({ ...n, perguntas: n.perguntas.filter(p => p.id !== id) });
export function porPergunta(n, p, onde = Infinity) {
  const perguntas = n.perguntas.filter(x => x.id !== p.id);
  perguntas.splice(Math.min(onde, perguntas.length), 0, novaPergunta({ ...p, id: p.id || idDaPergunta(n.id, p.texto, new Set(perguntas.map(x => x.id))) }));
  return { ...n, perguntas };
}
export function moverPergunta(n, id, onde) {
  const p = n.perguntas.find(x => x.id === id);
  return p ? porPergunta(n, p, Math.max(0, onde)) : n;
}

/* ---------- a base escrita ---------- */

const SEPARA = ' \u2014 ';   // no Obsidian, a nota de um livro se chama "Título, travessão, autor"
function doLink(link) {
  const nome = link.split('|').at(-1).trim(), i = nome.lastIndexOf(SEPARA);
  if (i < 0) return { titulo: nome, autor: '' };
  // "03 — Alma e Natureza Humana" é uma nota de tema, com número de ordem
  return /^\d+$/.test(nome.slice(0, i).trim()) ? { titulo: nome.slice(i + 3).trim(), autor: '' } : { titulo: nome.slice(0, i).trim(), autor: nome.slice(i + 3).trim() };
}
const PAGINA = /^pp?\. ?\d/;
const resto = s => { const t = s.trim(); if (!t) return ''; const m = /^\((.*)\)$/.exec(t); if (m && semSobra(m[1]) === m[1]) return m[1].trim(); return /^, *(\S.*)$/.exec(t)?.[1] ?? null; };

/** Lê uma base: "[[Fédon — Platão]] (livro I)" ou "apostila Fundamentos, p. 13". O que não tem forma fica inteiro no título. */
export function lerBase(s) {
  const t = linha(s, 600), l = /^\[\[([^[\]]+)\]\](.*)$/.exec(t);
  if (l) { const detalhe = resto(l[2]); if (detalhe != null) return { ...doLink(l[1]), link: l[1].trim(), detalhe }; }
  else {
    const p = /^(.*?\S), (pp?\. ?\d.*)$/.exec(t), e = /^(.*?\S) (\(.*\))$/.exec(t);
    if (p) return { titulo: p[1], autor: '', link: '', detalhe: p[2] };
    if (e && resto(e[2])) return { titulo: e[1], autor: '', link: '', detalhe: resto(e[2]) };
  }
  return { titulo: t, autor: '', link: '', detalhe: '' };
}
/** A base como se escreve no Obsidian. Livro posto pelo app vira link no mesmo padrão das notas de livro. */
export function escreverBase(b) {
  const nome = b.link ? `[[${b.link}]]` : b.livroId || b.autor ? `[[${[b.titulo, b.autor].filter(Boolean).join(SEPARA).replace(/[[\]|]/g, '')}]]` : b.titulo;
  return !b.detalhe ? nome : PAGINA.test(b.detalhe) && !/[;(]/.test(b.detalhe) ? `${nome}, ${b.detalhe}` : `${nome} (${b.detalhe})`;
}
/** Separa pelos ponto e vírgula que estão fora de links e parênteses. */
function separarBases(s) {
  const saida = ['']; let n = 0;
  for (const c of s.match(/\[\[[^[\]]+\]\]|[\s\S]/g) || []) { if (c === '(') n++; if (c === ')') n = Math.max(0, n - 1); if (c === ';' && !n) saida.push(''); else saida[saida.length - 1] += c; }
  return saida.map(x => x.trim()).filter(Boolean);
}
/** Texto livre pode trazer links do Obsidian no meio: na tela, só o nome. */
export const semLinks = s => s.replace(/\[\[([^[\]]+)\]\]/g, (_, l) => { const { titulo, autor } = doLink(l); return [titulo, autor].filter(Boolean).join(', '); });

/* ---------- ler as notas ---------- */

const ROTULOS = { resposta: 'resposta', explicacao: 'explicacao', 'objecao mais forte': 'objecao', objecao: 'objecao', base: 'base', bases: 'base' };
const rotulo = l => { const m = /^\*\*([^*]+?):?\*\*:?[ \t]*(.*)$/.exec(l), campo = m && ROTULOS[semAcento(m[1])]; return campo ? { campo, resto: m[2] } : null; };
const CABECALHO = /^\s*---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/;
const TIPO = /^tipo:[ \t]*["']?quest(?:oes|ões)["']?[ \t]*$/m;
const ehNota = t => { const c = CABECALHO.exec(t); return c ? TIPO.test(c[1]) : /^## /m.test(t) && /^\*\*Resposta:?\*\*/m.test(t); };
// linha de texto que pareceria parte da nota leva uma barra na frente ao ser escrita, e a perde ao ser lida
const PARECE = /^\\*(?:## |\*\*[^*]+?:?\*\*)/;
const proteger = s => s.split('\n').map(l => (PARECE.test(l) && (l.startsWith('\\') || !/^\*\*/.test(l) || rotulo(l)) ? '\\' + l : l)).join('\n');
const desproteger = s => s.split('\n').map(l => (/^\\+/.test(l) && PARECE.test(l) ? l.slice(1) : l)).join('\n');

/** Lê um arquivo .md, ou um texto com várias notas em blocos de código. Devolve uma lista de temas lidos; vazia se não há nenhum. */
export function lerNotas(texto) {
  const t = String(texto ?? '').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
  if (CABECALHO.test(t) && ehNota(t)) return [lerNota(t)];
  const blocos = [...t.matchAll(/^(`{3,}|~{3,})[^\n`]*\n([\s\S]*?)\n\1[ \t]*$/gm)].map(m => m[2]).filter(ehNota);
  return blocos.length ? blocos.map(lerNota) : ehNota(t) ? [lerNota(t)] : [];
}

const doCabecalho = c => { const v = /^titulo:[ \t]*(.*?)[ \t]*$/m.exec(c)?.[1] || ''; return /^".*"$/.test(v) ? v.slice(1, -1).replace(/\\(["\\])/g, '$1') : /^'.*'$/.test(v) ? v.slice(1, -1).replace(/''/g, "'") : v; };

/** {nome, abertura, cabecalho, perguntas, sobras:[linhas que não têm lugar], longas:[{pergunta, campo, limite}]} */
function lerNota(t) {
  const cab = CABECALHO.exec(t), corpo = (cab ? t.slice(cab[0].length) : t).split('\n'), sobras = [], longas = [];
  const i = corpo.findIndex(l => /^## /.test(l)), inicio = corpo.slice(0, i < 0 ? corpo.length : i), h1 = inicio.findIndex(l => /^# /.test(l));
  const titulo = h1 >= 0 ? inicio.splice(h1, 1)[0].slice(2).trim() : '';
  const partes = [];
  for (const l of i < 0 ? [] : corpo.slice(i)) if (/^## /.test(l)) partes.push([l]); else partes.at(-1).push(l);
  const perguntas = partes.map(([cabeca, ...ls]) => {
    while (ls.length && (!ls.at(-1).trim() || /^---[ \t]*$/.test(ls.at(-1)))) ls.pop();     // a linha que separa uma pergunta da outra
    const m = /^## +(?:(\d+) *[.)] *)?(.*)$/.exec(cabeca), textoP = m[2].trim();
    const campos = { solto: [] }; let atual = 'solto';
    for (const l of ls) { const r = rotulo(l); if (r) { atual = r.campo; campos[atual] = [...(campos[atual] || []), r.resto]; } else campos[atual].push(l); }
    const ler = c => desproteger((campos[c] || []).join('\n').trim());
    if (!m[1] && Object.keys(campos).length < 2 && !/\?$/.test(textoP)) { sobras.push(cabeca, ...ls.filter(l => l.trim())); return null; }
    // texto escrito logo abaixo da pergunta, sem rótulo, é a resposta quando não há outra
    let resposta = ler('resposta'); const solto = ler('solto');
    if (solto && !resposta) resposta = solto; else if (solto) sobras.push(...solto.split('\n').filter(l => l.trim()));
    const linhas = (campos.base || []).join('\n').trim().split('\n'), fim = linhas.findIndex((l, k) => !l.trim() && !/^[-*] /.test(linhas[k + 1] || ''));
    if (fim >= 0) sobras.push(...linhas.slice(fim).filter(l => l.trim()));
    const deBase = (fim >= 0 ? linhas.slice(0, fim) : linhas).filter(l => l.trim()), itens = deBase.some(l => /^[-*] /.test(l)) ? deBase.map(l => l.replace(/^[-*] +/, '')) : [deBase.join(' ')];
    const p = { texto: textoP, resposta, explicacao: ler('explicacao'), temObjecao: !!campos.objecao, objecao: ler('objecao'), bases: itens.flatMap(separarBases).map(lerBase) };
    for (const [c, limite] of Object.entries(LIMITES)) if (p[c].length > limite) longas.push({ pergunta: textoP, campo: c, limite });
    return novaPergunta({ ...p, id: 'x' });
  }).filter(Boolean);
    return { nome: linha(cab && doCabecalho(cab[1]) || titulo, 80) || 'Tema sem nome', abertura: semRisco(longo(desproteger(inicio.join('\n').trim()), 600)), cabecalho: cab ? cab[1].trim() : '', perguntas, sobras, longas };
}

/* ---------- escrever a nota ---------- */

const aspas = s => '"' + s.replace(/(["\\])/g, '\\$1') + '"';
/** A nota no formato do Obsidian, igual ao arquivo de onde veio quando nada mudou. */
export function escreverNota(n) {
  let c = n.cabecalho || `titulo: ${aspas(n.nome)}\ntipo: questoes`;
  if (doCabecalho(c) !== n.nome) c = /^titulo:.*$/m.test(c) ? c.replace(/^titulo:.*$/m, () => 'titulo: ' + aspas(n.nome)) : `titulo: ${aspas(n.nome)}\n${c}`;
  if (!TIPO.test(c)) c += '\ntipo: questoes';
  const campo = (nome, v) => `**${nome}:**${v ? ' ' + proteger(v) : ''}`;
  const perguntas = n.perguntas.map((p, i) => [`## ${i + 1}. ${p.texto}`, campo('Resposta', p.resposta), campo('Explicação', p.explicacao),
    p.temObjecao && campo('Objeção mais forte', p.objecao), `**Base:** ${p.bases.map(escreverBase).join('; ')}`.trim()].filter(Boolean).join('\n\n'));
  return [`---\n${c}\n---`, `# ${n.nome}`, n.abertura && proteger(n.abertura), ...perguntas.flatMap(p => ['---', p])].filter(Boolean).join('\n\n') + '\n';
}
/** Nome de arquivo aceito no computador, no celular e no Obsidian. */
export const arquivoDe = n => (n.nome.replace(/[\\/:*?"<>|#^[\]]+/g, ' ').replace(/\s+/g, ' ').replace(/^\.+|\.+$/g, '').trim() || 'Tema') + '.md';

/* ---------- juntar o que veio do Obsidian com o que está no app ---------- */

const valor = (p, c) => (c === 'bases' ? p.bases.map(escreverBase).join('; ') : c === 'objecao' ? (p.temObjecao ? '+' + p.objecao : '') : p[c]);
const marcasDe = p => Object.fromEntries(CAMPOS.map(c => [c, resumo(valor(p, c))]));
const marcasDaNota = (n, ids) => ({ '': { nome: resumo(n.nome), abertura: resumo(n.abertura) }, ...Object.fromEntries(n.perguntas.map((p, i) => [ids ? ids[i] : p.id, marcasDe(p)])) });
const VAZIO = resumo('');

/** Anota o que saiu para o Obsidian. `gravado`: a pasta confirmou que o arquivo ficou lá; sem isso, pode não ter chegado. */
export function anotarLevada(n, gravado = false) {
  const m = marcasDaNota(n);
  return { ...n, cofre: gravado ? { ordem: n.perguntas.map(p => p.id), visto: m, levado: {} } : { ordem: n.cofre?.ordem || [], visto: n.cofre?.visto || {}, levado: m } };
}

export const acharTema = (notas, nome) => notas.find(n => semAcento(n.nome) === semAcento(nome))
  || notas.find(n => n.cofre && [n.cofre.visto['']?.nome, n.cofre.levado['']?.nome].includes(resumo(nome))) || null;

const palavras = s => new Set(semAcento(s).split(/[^a-z0-9]+/).filter(x => x.length > 2));
const parecidas = (a, b) => { const x = palavras(a), y = palavras(b), comuns = [...x].filter(w => y.has(w)).length; return comuns / Math.max(1, x.size + y.size - comuns); };

/** Que pergunta do app é cada pergunta do arquivo: pelo texto de antes, pelo de agora ou, se mudou pouco, pela semelhança. */
function casar(minha, lida) {
  const { visto = {}, levado = {} } = minha.cofre || {}, usados = new Set(), ids = lida.perguntas.map(() => '');
  const conhecidas = new Set([...minha.perguntas.map(p => p.id), ...Object.keys(visto)].filter(Boolean));
  const tentar = achar => lida.perguntas.forEach((p, i) => { if (ids[i]) return; const id = achar(p); if (id && !usados.has(id)) { ids[i] = id; usados.add(id); } });
  const livre = fn => [...conhecidas].filter(id => !usados.has(id)).find(fn);
  tentar(p => livre(id => visto[id]?.texto === resumo(p.texto)));
  tentar(p => livre(id => levado[id]?.texto === resumo(p.texto)));
  tentar(p => minha.perguntas.find(x => !usados.has(x.id) && semAcento(x.texto) === semAcento(p.texto))?.id);
  tentar(p => minha.perguntas.filter(x => !usados.has(x.id) && visto[x.id]).map(x => [parecidas(x.texto, p.texto), x.id]).filter(x => x[0] >= .5).sort((a, b) => b[0] - a[0])[0]?.[1]);
  const todos = new Set([...conhecidas, ...usados]);
  return ids.map((id, i) => { if (id) return id; const novo = idDaPergunta(minha.id, lida.perguntas[i].texto, todos); todos.add(novo); return novo; });
}
/** As bases do arquivo, com o id e o livro das que já estavam no app. */
function basesDe(doArquivo, daqui, perguntaId) {
  const sobram = [...daqui];
  return doArquivo.map((b, i) => {
    const k = sobram.findIndex(x => escreverBase(x) === escreverBase(b)), [ja] = k >= 0 ? sobram.splice(k, 1) : [];
    return ja || novaBase({ ...b, id: 'b' + resumo([perguntaId, escreverBase(b), doArquivo.slice(0, i).filter(x => escreverBase(x) === escreverBase(b)).length].join(' ')) });
  });
}

/**
 * Junta a nota que veio do arquivo ao tema do app, campo a campo. Vale o lado que mudou; se os dois mudaram, pergunta.
 * `escolhas`: {'perguntaId campo': 'app' | 'arquivo', 'tirar perguntaId': true}, o que a pessoa já decidiu.
 * Devolve {nota, conflitos:[{chave, pergunta, campo, daqui, doArquivo}], sumiram:[pergunta], nova, mudou}.
 */
export function juntarArquivo(minha, lida, escolhas = {}, usados = []) {
  const nova = !minha, conflitos = [], sumiram = [];
  const daqui = minha || novaNota({ id: idDoTema(lida.nome, usados), nome: lida.nome, abertura: lida.abertura, cabecalho: lida.cabecalho });
  const { visto = {}, levado = {}, ordem = [] } = daqui.cofre || {}, ids = casar(daqui, lida), minhas = new Map(daqui.perguntas.map(p => [p.id, p]));

  /** Verdadeiro quando vale o que está no arquivo. `meu` e `dele`: {texto, marca}, o que se lê e o resumo que se compara. */
  const decidir = (id, campo, pergunta, meu, dele) => {
    const a = meu.marca, f = dele.marca, v = visto[id]?.[campo], x = levado[id]?.[campo];
    if (a === f || f === v || f === x) return false;                    // o arquivo não traz nada que o app não conheça
    if (v == null) { if (!meu.texto) return true; if (!dele.texto) return false; }
    else if (a === v && (dele.texto || !meu.texto)) return true;        // só o Obsidian mudou
    else if (!meu.texto && !dele.texto) return false;
    const chave = `${id} ${campo}`;
    if (escolhas[chave]) return escolhas[chave] === 'arquivo';
    conflitos.push({ chave, pergunta, campo, daqui: meu.texto, doArquivo: dele.texto });
    return false;
  };
  const ver = (o, c) => ({ texto: o[c], marca: resumo(valor(o, c)) });

  const juntas = new Map(minhas), revividas = new Set();
  lida.perguntas.forEach((dele, i) => {
    const id = ids[i], meu = minhas.get(id);
    if (!meu) {
      // tirada aqui de propósito: só volta se o Obsidian mexeu nela depois
      if (visto[id] && igual(marcasDe(dele), visto[id])) return;
      revividas.add(id); juntas.set(id, novaPergunta({ ...dele, id, bases: basesDe(dele.bases, [], id) }));
      return;
    }
    const campos = {};
    for (const c of ['texto', 'resposta', 'explicacao', 'objecao']) if (decidir(id, c, meu.texto, ver(meu, c), ver(dele, c))) { campos[c] = dele[c]; if (c === 'objecao') campos.temObjecao = dele.temObjecao; }
    // base não é resposta: quando os dois lados mudaram, ficam as duas
    const [a, f] = [resumo(valor(meu, 'bases')), resumo(valor(dele, 'bases'))], v = visto[id]?.bases, x = levado[id]?.bases;
    if (a !== f && f !== v && f !== x) {
      const doArquivo = basesDe(dele.bases, meu.bases, id);
      campos.bases = a === v ? doArquivo : [...meu.bases, ...doArquivo.filter(b => !meu.bases.some(y => y.id === b.id))];
    }
    juntas.set(id, novaPergunta({ ...meu, ...campos, id }));
  });

  // estava no Obsidian e não está mais: só sai se a pessoa disser
  const noArquivo = new Set(ids), tirar = new Set();
  for (const p of daqui.perguntas) if (visto[p.id] && !noArquivo.has(p.id)) { sumiram.push(p); if (escolhas['tirar ' + p.id]) tirar.add(p.id); }

  const fica = id => juntas.has(id) && !tirar.has(id), antes = ordem.filter(id => fica(id) && noArquivo.has(id) && !revividas.has(id));
  const seq = juntarListas(antes, ids.filter(fica), daqui.perguntas.map(p => p.id).filter(id => fica(id)));
  const nome = decidirNome(daqui, lida, visto[''], levado['']), abertura = nova || decidir('', 'abertura', '', ver(daqui, 'abertura'), ver(lida, 'abertura')) ? lida.abertura : daqui.abertura;
  const nota = novaNota({ ...daqui, nome, abertura, cabecalho: lida.cabecalho || daqui.cabecalho, perguntas: seq.map(id => juntas.get(id)),
    cofre: { ordem: ids, visto: marcasDaNota(lida, ids), levado: {} } });
  const conteudo = n => [n.nome, n.abertura, n.perguntas];
  return { nota, conflitos, sumiram, nova, mudou: nova || !igual(conteudo(nota), conteudo(daqui)) };
}
/** Nome mudado nos dois lados: fica o do app, sem perguntar. */
const decidirNome = (n, lida, v, x) => (v && resumo(n.nome) === v.nome && resumo(lida.nome) !== x?.nome ? lida.nome : n.nome);

/* ---------- dois aparelhos ---------- */

/** Sem versão em comum, um campo vazio nunca vence um escrito, nem o que está como veio do arquivo vence o que foi mudado depois. */
const campoACampo = visto => (base, novo, velho) => Object.fromEntries(Object.keys(velho).map(c => {
  if (c === 'bases') return [c, juntarListas(base?.bases || [], novo.bases, velho.bases, b => b.id, (b, n, v) => Object.fromEntries(Object.keys(v).map(k => [k, escolher(b?.[k], n[k], v[k])])))];
  if (base) return [c, escolher(base[c], novo[c], velho[c])];
  const intocado = CAMPOS.includes(c) && visto?.[velho.id]?.[c] === resumo(valor(novo, c));
  return [c, intocado ? velho[c] || novo[c] : novo[c] || velho[c]];
}));
/** Junta duas edições do mesmo tema: pergunta a pergunta e, na pergunta, campo a campo. `base` pode faltar. */
export function juntarQuestoes(base, minha, dela) {
  const [n, v] = minha.alteradoEm > dela.alteradoEm ? [minha, dela] : [dela, minha], junto = { ...dela };
  for (const c of ['nome', 'abertura', 'cabecalho', 'cofre', 'apagado']) junto[c] = base ? escolher(base[c], n[c], v[c]) : c === 'apagado' ? n[c] : n[c] || v[c];
  junto.perguntas = juntarListas(base?.perguntas || [], n.perguntas, v.perguntas, p => p.id, campoACampo(n.cofre?.visto));
  return novaNota(junto);
}
