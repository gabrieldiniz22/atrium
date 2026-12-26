// Procura os dados de um livro nas bases públicas e junta o que achou ao que já está guardado.
import { normalizarISBN, semAcento, autorParaOrdenar } from './modelo.js';
import { livro as livroGuardado, livros, trilhas, salvarLivro, salvarVarios, preferencia, salvarPreferencia } from './dados.js';
import { corDaImagem } from './cor.js';

const TEMPO = 8000;

/* ---------- limpeza de texto ---------- */

const texto = v => (v == null ? '' : String(v).replace(/\s+/g, ' ').trim());

const MINUSCULAS = new Set(('a o as os e é de da do das dos em no na nos nas um uma uns umas por para com sem sob sobre ao à aos às '
  + 'que se ou pelo pela pelos pelas entre até del della di van von der den du la le les el y the of and in on to for an').split(' '));
const ROMANO = /^(?:X{1,3}(?:IX|IV|V?I{0,3})|IX|IV|VI{0,3}|I{1,3})$/;
const maiuscula = p => p.replace(/^(\P{L}*)(\p{L})/u, (_, antes, l) => antes + l.toUpperCase());

/** "GRANDE SERTÃO: VEREDAS" vira "Grande Sertão: Veredas". Só mexe no que veio todo em maiúsculas. */
export function caixaDeTitulo(v) {
  const s = texto(v);
  if (s !== s.toUpperCase() || !/\p{Lu}{2}/u.test(s)) return s;
  let inicio = true;
  return s.split(' ').map(palavra => {
    const letras = palavra.replace(/[^\p{L}]/gu, '');
    const primeira = inicio;
    inicio = /[:.?!]$/.test(palavra);
    if (ROMANO.test(letras) && letras.length > 1) return palavra;
    // sigla sem vogal, como SPQR ou WMF, não é palavra
    if (letras.length > 1 && !/[AEIOUYÀ-Ý]/.test(letras)) return palavra;
    const baixa = palavra.toLowerCase();
    if (!primeira && MINUSCULAS.has(baixa.replace(/[^\p{L}]/gu, ''))) return baixa;
    return baixa.split(/([-'’/])/).map((p, i, t) => {
      const ligada = i && (t[i - 1] === '-' ? MINUSCULAS.has(p) : p.length === 1); // pau-de-arara, don't
      return i % 2 || ligada ? p : maiuscula(p);
    }).join('');
  }).join(' ');
}

// quem traduziu, ilustrou ou revisou não é autor; quem organizou fica
const NAO_AUTOR = /tradu|trad\b|transl|ilustr|illustr|revis|prefac|foreword|posfac|narra|capista|\bcapa\b/;
const SUFIXO_NOME = /^(filho|junior|júnior|neto|sobrinho|jr\.?|sr\.?)$/i;

/** "ASSIS, Machado de (Autor)" vira ["Machado de Assis"]; "Fulana (Tradutora)" sai da lista. */
export function normalizarAutores(v) {
  const saida = [], vistos = new Set();
  const nomes = (Array.isArray(v) ? v : [v]).flatMap(n => texto(typeof n === 'object' && n ? n.name : n).split(/\s*[;|]\s*/));
  for (let nome of nomes) {
    const funcoes = [...nome.matchAll(/[([]([^)\]]*)[)\]]/g)].map(m => semAcento(m[1]));
    if (funcoes.some(f => NAO_AUTOR.test(f) && !/\b(de|por|by)\b/.test(f))) continue; // "(tradução de Fulano)" fala de outra pessoa
    nome = nome.replace(/[([][^)\]]*[)\]]/g, ' ').trim();
    if (/^(tradu[cç][aã]o|tradutora?|trad\.|translated|ilustra[cç])/i.test(nome)) continue;
    nome = nome.replace(/^(?:de|por|by|autora?|author)\s*:?\s+(?=\p{Lu})/u, '');
    const partes = nome.split(',').map(p => p.trim()).filter(p => p && !/\d/.test(p));
    if (partes.length > 1) {
      const fim = partes.length > 2 && SUFIXO_NOME.test(partes.at(-1)) ? ' ' + partes.pop() : '';
      nome = partes.slice(1).join(' ') + ' ' + partes[0] + fim;
    } else nome = partes[0] || '';
    nome = juntarCaixa(nome.replace(/\s+/g, ' ').trim());
    const chave = semAcento(nome);
    if (nome && !vistos.has(chave)) { vistos.add(chave); saida.push(nome); }
  }
  return saida;
}

/** Nome com só o sobrenome em maiúsculas ("Machado de ASSIS") também volta ao normal. */
function juntarCaixa(nome) {
  if (nome === nome.toUpperCase()) return caixaDeTitulo(nome).replace(/\b(\p{L})\.(\p{L})\./gu, (_, a, b) => a.toUpperCase() + '.' + b.toUpperCase() + '.');
  return nome.split(' ').map((p, i) => (/^\p{Lu}{3,}$/u.test(p) && !ROMANO.test(p) ? maiuscula(p.toLowerCase()) : i && /^(DE|DA|DO|DAS|DOS|E)$/.test(p) ? p.toLowerCase() : p)).join(' ');
}

const enderecoSeguro = u => { const s = texto(u).replace(/^http:\/\//i, 'https://').replace(/&edge=curl/, ''); return /^https:\/\//i.test(s) ? s : ''; };

function ano(v) {
  const m = String(v ?? '').match(/(?:^|\D)(1[4-9]\d\d|20\d\d)(?!\d)/);
  return m && +m[1] <= new Date().getFullYear() + 1 ? +m[1] : null;
}

const paginas = v => { const n = parseInt(v, 10); return n > 0 && n < 20000 ? n : null; };

const TRES_LETRAS = { por: 'pt', eng: 'en', spa: 'es', fre: 'fr', fra: 'fr', ger: 'de', deu: 'de', ita: 'it', lat: 'la', gre: 'el', grc: 'grc', rus: 'ru' };
function idioma(v) {
  const c = texto(v).replace(/^\/languages\//, '');
  if (!c) return '';
  const codigo = TRES_LETRAS[c] || c.split('-')[0];
  if (!/^[a-z]{2,3}$/.test(codigo)) return c;
  try { const n = new Intl.DisplayNames(['pt-BR'], { type: 'language' }).of(codigo); return n && n !== codigo ? maiuscula(n) : c; } catch { return c; }
}

/* ---------- medidas ---------- */

const CM = { inch: 2.54, inches: 2.54, in: 2.54, '"': 2.54, millimeter: .1, millimeters: .1, millimetres: .1, mm: .1, m: 100, meters: 100 };
const emCm = (v, unidade) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'));
  return n > 0 ? Math.round(n * (CM[texto(unidade).toLowerCase()] || 1) * 10) / 10 : null;
};
/** "23.00 cm" ou "9.1 in" em centímetros. */
const medidaEscrita = v => { const m = String(v ?? '').match(/([\d.,]+)\s*([a-z"]*)/i); return m ? emCm(m[1], m[2]) : null; };

/** "21 x 14 x 2 centimeters". A espessura é sempre a menor das três; um número só é a altura. */
function medidasDaOpenLibrary(v) {
  const s = texto(v), n = (s.match(/\d+(?:[.,]\d+)?/g) || []).slice(0, 3), unidade = (s.match(/[a-z"]+\s*$/i) || [''])[0];
  const cm = n.map(x => emCm(x, unidade));
  if (cm.length === 3) {
    const espessura = Math.min(...cm);
    cm.splice(cm.indexOf(espessura), 1);
    return { altura: cm[0], largura: cm[1], espessura };
  }
  return { altura: cm[0] || null, largura: cm[1] || null, espessura: null };
}

const dentro = (n, min, max) => (n >= min && n <= max ? n : null);

/**
 * Junta as medidas das fontes, na ordem de confiança.
 * As bases trocam altura e largura com frequência. Regra: quando a largura vem maior que a altura,
 * a maior vira a altura, porque quase todo livro é mais alto que largo. Fica como veio só em dois casos:
 * livro quase quadrado (diferença de até 10%) ou claramente deitado, que é quando duas fontes dizem
 * a mesma coisa ou o formato ou o título falam em paisagem.
 */
function juntarMedidas(fontes, descricao) {
  const deitadas = fontes.filter(f => f.largura > f.altura * 1.1 && f.altura > 0).length;
  const paisagem = deitadas > 1 || /paisagem|horizontal|landscape|oblong/.test(semAcento(descricao));
  const saida = { altura: null, largura: null, espessura: null };
  for (const f of fontes) {
    let { altura, largura } = f;
    if (altura > 0 && largura > altura * 1.1 && !paisagem) [altura, largura] = [largura, altura];
    saida.altura ??= dentro(altura, 5, 60);
    saida.largura ??= dentro(largura, 3, 60);
    saida.espessura ??= dentro(f.espessura, .2, 15);
  }
  return saida;
}

/* ---------- as três bases ---------- */

const NADA = Symbol('a base respondeu que não conhece');

async function pedir(fetch, url) {
  const corte = new AbortController();
  let relogio;
  // a corrida cobre também o fetch que ignora o sinal
  const tempo = new Promise((_, nao) => { relogio = setTimeout(() => { nao(new Error('tempo esgotado')); corte.abort(); }, TEMPO); });
  const resposta = (async () => {
    const r = await fetch(url, { signal: corte.signal });
    if (r.status === 404 || r.status === 400) return NADA;
    if (!r.ok) throw new Error('resposta ' + r.status);
    return r.json();
  })();
  resposta.catch(() => {});
  try { return await Promise.race([resposta, tempo]); } finally { clearTimeout(relogio); }
}

// O Google divide uma cota diária entre todos os sites que consultam sem chave, e ela vive esgotada. Resposta 429 dele
// não é falta de internet: o livro segue com as outras bases, e o Google descansa uma hora antes de ser tentado de novo.
let googleDescansaAte = 0;
async function pedirAoGoogle(fetch, url) {
  if (Date.now() < googleDescansaAte) return NADA;
  try { return await pedir(fetch, url); } catch (e) {
    if (e.message !== 'resposta 429') throw e;
    if (fetch === pedirPadrao) googleDescansaAte = Date.now() + 3600000;
    return NADA;
  }
}

async function naBrasilAPI(isbn, fetch) {
  const d = await pedir(fetch, 'https://brasilapi.com.br/api/isbn/v1/' + isbn);
  if (d === NADA || !d || !texto(d.title)) return null;
  const m = d.dimensions || {}, unidade = /inch/i.test(m.unit) ? 'in' : 'cm';
  return {
    titulo: caixaDeTitulo(d.title), subtitulo: caixaDeTitulo(d.subtitle), autores: normalizarAutores(d.authors || []),
    editora: caixaDeTitulo(d.publisher), ano: ano(d.year), paginas: paginas(d.page_count), idioma: '',
    assuntos: assuntosDe(d.subjects), capa: enderecoSeguro(d.cover_url),
    medidas: { altura: emCm(m.height, unidade), largura: emCm(m.width, unidade), espessura: null }, formato: texto(d.format),
  };
}

const isbnsDoGoogle = v => (v.industryIdentifiers || []).filter(i => /^ISBN/.test(i.type)).map(i => normalizarISBN(i.identifier)).filter(Boolean);

function doGoogle(v) {
  const m = v.dimensions || {}, fotos = v.imageLinks || {};
  const ids = isbnsDoGoogle(v);
  return {
    isbn: ids[0] || '', titulo: caixaDeTitulo(v.title), subtitulo: caixaDeTitulo(v.subtitle), autores: normalizarAutores(v.authors || []),
    editora: caixaDeTitulo(v.publisher), ano: ano(v.publishedDate), paginas: paginas(v.pageCount), idioma: idioma(v.language),
    assuntos: assuntosDe(v.categories), capa: enderecoSeguro(fotos.thumbnail || fotos.smallThumbnail),
    medidas: { altura: medidaEscrita(m.height), largura: medidaEscrita(m.width), espessura: medidaEscrita(m.thickness) },
  };
}

async function noGoogle(isbn, fetch) {
  const d = await pedirAoGoogle(fetch, 'https://www.googleapis.com/books/v1/volumes?q=isbn:' + isbn);
  const itens = (d !== NADA && d?.items || []).filter(i => i?.volumeInfo?.title);
  // a busca por ISBN às vezes devolve outro livro: vale o que traz o mesmo número, ou o que não traz nenhum
  const item = itens.find(i => isbnsDoGoogle(i.volumeInfo).includes(isbn)) || itens.find(i => !isbnsDoGoogle(i.volumeInfo).length);
  return item ? { ...doGoogle(item.volumeInfo), detalhe: /^https?:\/\/www\.googleapis\.com\//.test(item.selfLink) ? enderecoSeguro(item.selfLink) : '' } : null;
}

async function naOpenLibrary(isbn, fetch) {
  const d = await pedir(fetch, `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&jscmd=details&format=json`);
  const v = d !== NADA && d?.['ISBN:' + isbn]?.details;
  if (!v || !texto(v.title)) return null;
  const foto = (v.covers || []).find(c => c > 0);
  return {
    titulo: caixaDeTitulo(v.title), subtitulo: caixaDeTitulo(v.subtitle), autores: normalizarAutores(v.authors || []),
    editora: caixaDeTitulo(v.publishers?.[0]), ano: ano(v.publish_date), paginas: paginas(v.number_of_pages), idioma: idioma(v.languages?.[0]?.key),
    assuntos: assuntosDe(v.subjects), capa: foto ? `https://covers.openlibrary.org/b/id/${foto}-M.jpg` : '',
    medidas: medidasDaOpenLibrary(v.physical_dimensions), formato: texto(v.physical_format),
  };
}

function assuntosDe(v) {
  const vistos = new Set();
  return (Array.isArray(v) ? v : v ? [v] : []).map(a => caixaDeTitulo(typeof a === 'object' && a ? a.name : a))
    .filter(a => a && !vistos.has(semAcento(a)) && vistos.add(semAcento(a))).slice(0, 12);
}

const BASES = [['BrasilAPI', naBrasilAPI], ['Google Books', noGoogle], ['Open Library', naOpenLibrary]];
const pedirPadrao = (...a) => globalThis.fetch(...a);

/**
 * Devolve `{livro, fontes, falhas}`. `livro` null com `falhas` vazia: nenhuma base conhece o ISBN.
 * `falhas` traz o nome de cada base que não respondeu (sem internet, fora do ar, limite de consultas).
 */
export async function buscarPorISBN(valor, { fetch = pedirPadrao } = {}) {
  const isbn = normalizarISBN(valor);
  if (!isbn) return { livro: null, fontes: [], falhas: [] };
  const respostas = await Promise.allSettled(BASES.map(([, ir]) => ir(isbn, fetch)));
  const falhas = BASES.filter((_, i) => respostas[i].status === 'rejected').map(b => b[0]);
  const achados = respostas.map(r => r.value || null);
  const fontes = BASES.filter((_, i) => achados[i]).map(b => b[0]);
  if (!fontes.length) return { livro: null, fontes, falhas };

  const google = achados[1];
  const falta = m => !achados.some(a => a?.medidas[m] > 0);
  // o Google só mostra as medidas no detalhe do volume; se esta segunda consulta falhar, o resto já serve
  if (google?.detalhe && (falta('altura') || falta('largura') || falta('espessura'))) {
    try {
      const v = (await pedirAoGoogle(fetch, google.detalhe))?.volumeInfo;
      if (v) {
        const d = doGoogle(v);
        for (const m of ['altura', 'largura', 'espessura']) google.medidas[m] ??= d.medidas[m];
        google.paginas ??= d.paginas;
        if (!google.assuntos.length) google.assuntos = d.assuntos;
      }
    } catch { /* fica sem as medidas do Google */ }
  }

  const ordem = achados.filter(Boolean);
  const primeiro = c => ordem.map(a => a[c]).find(v => (Array.isArray(v) ? v.length : v)) ?? null;
  const titulo = primeiro('titulo');
  const livro = {
    isbn, titulo,
    subtitulo: subtituloDe(ordem, titulo),
    autores: primeiro('autores') || [], editora: primeiro('editora') || '', idioma: primeiro('idioma') || '',
    ano: primeiro('ano'), paginas: primeiro('paginas'), capa: primeiro('capa') || '',
    ...juntarMedidas(ordem.map(a => a.medidas), [titulo, ...ordem.map(a => a.formato)].join(' ')),
    assuntos: assuntosDe(ordem.flatMap(a => a.assuntos)),
  };
  return { livro, fontes, falhas };
}

/** O primeiro subtítulo que não repete o que o título já diz. */
function subtituloDe(ordem, titulo) {
  const jaDiz = semAcento(titulo);
  return ordem.map(a => a.subtitulo).find(s => s && !jaDiz.includes(semAcento(s))) || '';
}

/** Até 12 livros com título. `lista.falhas` (não enumerável) diz quais bases não responderam. */
export async function buscarPorTitulo(valor, { fetch = pedirPadrao } = {}) {
  const q = encodeURIComponent(texto(valor)), falhas = [];
  if (!q) return comFalhas([], falhas);
  const doisLados = await Promise.allSettled([titulosNoGoogle(q, fetch), titulosNaOpenLibrary(q, fetch)]);
  doisLados.forEach((r, i) => { if (r.status === 'rejected') falhas.push(['Google Books', 'Open Library'][i]); });
  return comFalhas(semRepetidos(doisLados.flatMap(r => r.value || [])).slice(0, 12), falhas);
}

async function titulosNoGoogle(q, fetch) {
  const d = await pedirAoGoogle(fetch, `https://www.googleapis.com/books/v1/volumes?q=${q}&maxResults=20&printType=books`);
  return (d !== NADA && d?.items || []).map(i => {
    const { medidas, ...l } = doGoogle(i?.volumeInfo || {});
    return { ...l, ...juntarMedidas([medidas], l.titulo) };
  });
}

// `editions` com `lang=pt` traz, para cada obra, a edição que mais combina com a busca, em português quando existe
const CAMPOS_EDICAO = ['title', 'subtitle', 'isbn', 'publisher', 'language', 'publish_date', 'number_of_pages', 'cover_i'];
async function titulosNaOpenLibrary(q, fetch) {
  const campos = ['key', 'title', 'author_name', 'cover_i', 'editions', // sem `key`, ela devolve as edições vazias
    'editions.key', ...CAMPOS_EDICAO.map(c => 'editions.' + c)].join();
  const d = await pedir(fetch, `https://openlibrary.org/search.json?q=${q}&lang=pt&limit=20&fields=${campos}`);
  return (d !== NADA && d?.docs || []).map(o => {
    const e = o.editions?.docs?.[0] || {}, capa = e.cover_i > 0 ? e.cover_i : o.cover_i, um = v => (Array.isArray(v) ? v[0] : v);
    return {
      isbn: (e.isbn || []).map(normalizarISBN).find(Boolean) || '',
      titulo: caixaDeTitulo(e.title || o.title), subtitulo: caixaDeTitulo(e.subtitle), autores: normalizarAutores(o.author_name || []),
      editora: caixaDeTitulo(um(e.publisher)), idioma: idioma(um(e.language)), ano: ano(um(e.publish_date)), paginas: paginas(e.number_of_pages), assuntos: [],
      capa: capa > 0 ? `https://covers.openlibrary.org/b/id/${capa}-M.jpg` : '',
    };
  });
}

const comFalhas = (lista, falhas) => Object.defineProperty(lista, 'falhas', { value: falhas, enumerable: false });
function semRepetidos(lista) {
  const vistos = new Set();
  return lista.filter(l => {
    if (!l.titulo) return false;
    const chave = l.isbn || semAcento([l.titulo, l.subtitulo, l.autores.join(), l.editora, l.ano].join('|'));
    return !vistos.has(chave) && vistos.add(chave);
  });
}

/* ---------- tema a partir dos assuntos ---------- */

// Para cada assunto vale a primeira linha que casar; os nomes à direita são procurados nos temas da biblioteca,
// do mais específico para o mais geral. A ordem importa: "Political Science" é política, não ciência.
const ASSUNTOS = [
  [/\b(cook|culinar|gastronom|receita|recipe|cozinha|hospital(idade|ity)|hotel|restaurant|food|alimenta)/, ['gastronomia', 'culinaria', 'cozinha', 'hospitalidade']],
  [/\b(wine|vinho|enolog|beverage|bebida|cerveja|cocktail|coquetel)/, ['vinho', 'bebida', 'gastronomia', 'culinaria']],
  [/\b(poetry|poesia|poema|poems)/, ['poesia', 'poema', 'literatura', 'ficcao']],
  [/\b(comics|graphic novel|quadrinhos|manga\b|hq\b)/, ['quadrinho', 'manga', 'literatura', 'ficcao']],
  [/\b(juvenile|infantil|infantojuvenil|children)/, ['infantil', 'infantojuvenil', 'juvenil', 'literatura', 'ficcao']],
  [/\b(drama\b|teatro|theater|theatre)/, ['teatro', 'literatura', 'arte']],
  [/\b(fiction|ficcao|romance|novela|contos?\b|cronica|literatur|literary|short stories|classicos)/, ['literatura', 'ficcao', 'romance']],
  [/\b(biograph|biografi|autobiograf|memoir|memorias\b|cartas\b)/, ['biografia', 'memoria', 'historia']],
  [/\b(self[ -]?help|auto[ -]?ajuda|desenvolvimento pessoal|personal growth)/, ['autoajuda', 'desenvolvimento', 'psicologia']],
  [/\b(philosoph|filosof|metafisic|metaphysic|etica\b|ethics|estoic|stoic|logica\b|epistemolog)/, ['filosofia']],
  [/\b(religi|teolog|theolog|espiritual|spirit|biblia|bible|biblical|cristian|christian|catolic|catholic|igreja|church|mistic|mystic|orac|prayer|santos?\b|saints?\b|patristic)/, ['teologia', 'religiao', 'espiritualidade']],
  [/\b(business|negocio|empreend|entrepreneur|administracao|management|gestao|marketing|lideranca|leadership|financ|contabil|accounting|econom)/, ['negocio', 'gestao', 'administracao', 'economia', 'empresa', 'marketing']],
  [/\b(psycholog|psicolog|psican|psychoan|psychiat|psiquiat)/, ['psicologia', 'psicanalise']],
  [/\b(law\b|direito|juridic)/, ['direito', 'sociedade', 'politica']],
  [/\b(educa|pedagog|ensino)/, ['educacao', 'pedagogia', 'sociedade']],
  [/\b(politic|social science|ciencias sociais|sociolog|antropolog|anthropolog|sociedade|cultur)/, ['sociedade', 'politica', 'sociologia', 'antropologia', 'sociais']],
  [/\b(dictionar|dicionari|encyclop|enciclop|reference\b|referencia|gramatica|grammar|language arts|foreign language|linguistic)/, ['referencia', 'dicionario', 'lingua', 'gramatica']],
  [/\b(histor)/, ['historia']],
  [/\b(art|arts|arte|artes|music|musica|architect|arquitet|photograph|fotograf|cinema|film|design|pintura|painting|performing arts|danca)\b/, ['arte', 'musica', 'arquitetura', 'cinema', 'fotografia', 'design']],
  [/\b(travel|viage|turismo|tourism)/, ['viagem', 'viagens', 'turismo']],
  [/\b(medic|saude|health)/, ['saude', 'medicina', 'ciencia']],
  [/\b(scien|ciencia|math|matemat|physic|fisica|biolog|quimic|chemis|astronom|technolog|tecnolog|engineer|engenhar|computer|computa|informatic|nature\b|natureza)/, ['ciencia', 'tecnica', 'tecnologia', 'matematica']],
];

const palavras = s => semAcento(s).split(/[^a-z0-9]+/).filter(p => p.length > 2);
const mesmaPalavra = (p, nome) => p === nome || p === nome + 's' || p === nome + 'es' || (nome.length > 5 && p.startsWith(nome));

/** O tema da biblioteca que combina com os assuntos, ou '' quando nenhum combina. Nunca devolve tema de fora da lista. */
export function sugerirTema(assuntos, temas) {
  const pontos = new Map(), nomes = (temas || []).map(t => ({ tema: t, p: palavras(t) })).filter(n => n.p.length);
  (Array.isArray(assuntos) ? assuntos : assuntos ? [assuntos] : []).forEach((assunto, i) => {
    const minhas = palavras(assunto), emComum = n => n.p.filter(p => minhas.includes(p)).length;
    // o nome inteiro do tema aparece no assunto. Com um só, está decidido; com dois ("História da filosofia"), decide a tabela
    const inteiros = nomes.filter(n => emComum(n) === n.p.length).sort((a, b) => b.p.length - a.p.length);
    let tema = inteiros.length === 1 ? inteiros[0].tema : '';
    if (!tema) {
      const candidatos = ASSUNTOS.find(([r]) => r.test(semAcento(assunto)))?.[1] || [];
      for (const c of candidatos) {
        const casam = nomes.filter(n => n.p.some(p => mesmaPalavra(p, c)));
        if (casam.length) { tema = casam.sort((a, b) => emComum(b) - emComum(a) || a.p.length - b.p.length)[0].tema; break; }
      }
    }
    tema ||= inteiros[0]?.tema || '';
    // o primeiro assunto é o principal na maioria das bases
    if (tema) pontos.set(tema, (pontos.get(tema) || 0) + (i ? 1 : 1.5));
  });
  return [...pontos].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
}

/* ---------- juntar com o que está guardado ---------- */

// Cada gravação espera a anterior: a busca que termina enquanto a pessoa digita lê o livro já com o que ela escreveu.
let fila = Promise.resolve();
export function emFila(fn) { const vez = fila.then(fn); fila = vez.catch(() => {}); return vez; }

const emTrilha = id => trilhas().some(t => t.passos.some(p => p.livroId === id));

const COMPLETAVEIS = ['isbn', 'titulo', 'subtitulo', 'autores', 'editora', 'idioma', 'ano', 'paginas', 'altura', 'largura', 'espessura', 'capa', 'assuntos', 'tema'];
const vazio = v => v == null || v === '' || (Array.isArray(v) && !v.length);

/** Só os campos que o livro ainda não tem. O que a pessoa escreveu, ou outra base trouxe, fica (regras 5 e 6). */
export function soVazios(livro, dados) {
  const saida = {};
  for (const c of COMPLETAVEIS) if (vazio(livro[c]) && !vazio(dados?.[c])) saida[c] = dados[c];
  return saida;
}

const chaveTitulo = s => semAcento(s).replace(/[^a-z0-9]+/g, ' ').trim();
const sobrenome = nome => autorParaOrdenar(nome).split(',')[0];

/** O primeiro de `todos` com o mesmo título e autor compatível, ou null. */
export function mesmoLivro(dados, todos) {
  const titulos = l => [chaveTitulo(l.titulo), chaveTitulo(l.titulo + ' ' + (l.subtitulo || ''))].filter(Boolean);
  const meus = new Set(titulos(dados)), autores = new Set((dados.autores || []).map(sobrenome));
  if (!meus.size) return null;
  return todos.find(l => l.titulo && titulos(l).some(t => meus.has(t))
    && (!l.autores.length || !autores.size || l.autores.some(a => autores.has(sobrenome(a))))) || null;
}

/**
 * Encontra o livro de uma base de resposta: o que a pessoa ligou ou, sem isso, o de mesmo título e autor.
 * "As virtudes fundamentais, Prefácio e Parte I" também acha "As virtudes fundamentais". Sem autor, não adivinha.
 */
export function livroDasBases(todos) {
  const porId = new Map(todos.map(l => [l.id, l])), porTitulo = new Map();
  for (const l of todos) for (const t of new Set([l.titulo, l.titulo + ' ' + (l.subtitulo || '')].map(chaveTitulo))) if (t) porTitulo.set(t, [...(porTitulo.get(t) || []), l]);
  return b => {
    if (b.livroId) return porId.get(b.livroId) || null;
    if (!b.autor) return null;
    const autor = sobrenome(b.autor);
    for (const t of [b.titulo, b.titulo.split(/[,:(]/)[0]]) {
      const l = porTitulo.get(chaveTitulo(t))?.find(x => x.autores.some(a => sobrenome(a) === autor));
      if (l) return l;
    }
    return null;
  };
}
/** As perguntas que um livro ajuda a responder: [{tema, pergunta}]. */
export function perguntasDoLivro(livroId, temas, achar) {
  return temas.flatMap(tema => tema.perguntas.filter(p => p.bases.some(b => achar(b)?.id === livroId)).map(pergunta => ({ tema, pergunta })));
}

// ISBN que as três bases responderam não conhecer: não adianta insistir sozinho, só quando a pessoa pede
const DESCONHECIDOS = 'isbnsDesconhecidos';
export const desconhecido = isbn => preferencia(DESCONHECIDOS, []).includes(isbn);
async function lembrarDesconhecido(isbn, sim) {
  const lista = preferencia(DESCONHECIDOS, []);
  if (lista.includes(isbn) !== sim) await salvarPreferencia(DESCONHECIDOS, sim ? [...lista, isbn].slice(-500) : lista.filter(x => x !== isbn));
}

/** Livro novo já com o tema sugerido, quando há um que combine. */
export const comTema = (dados, temas) => ({ ...dados, tema: dados.tema || sugerirTema(dados.assuntos, temas) });

/**
 * Busca pelo ISBN e preenche o que falta em um livro guardado.
 * Devolve `{estado, livro}`: 'pronto', 'desconhecido', 'semRede', 'sumiu' (apagado durante a busca)
 * ou 'juntado': o livro já estava anotado sem ISBN e a leitura completou essa anotação em vez de criar outra
 * (`antes` é a anotação como estava, para desfazer). Só junta quando o livro lido ainda não tem nada além do ISBN.
 */
export async function completarLivro(id, { fetch, temas = [], lerCor = corDaImagem, juntar = true } = {}) {
  const inicial = livroGuardado(id);
  if (!inicial?.isbn) return { estado: 'sumiu', livro: inicial };
  const { livro: achado, falhas } = await buscarPorISBN(inicial.isbn, fetch ? { fetch } : {});
  if (!achado) {
    const estado = falhas.length ? 'semRede' : 'desconhecido';
    await lembrarDesconhecido(inicial.isbn, estado === 'desconhecido');
    let livro = await emFila(async () => {
      const l = livroGuardado(id);
      // com título escrito pela pessoa e nenhuma base para consultar, não há mais o que completar
      const buscar = estado === 'semRede' || !l?.titulo;
      return !l || l.buscar === buscar ? l : salvarLivro({ id, buscar }, { automatico: true });
    });
    if (livro?.capa && estado === 'desconhecido') livro = await colorir(livro, lerCor); // escolhido por título: a capa já veio
    return { estado: livro ? estado : 'sumiu', livro, falhas };
  }
  await lembrarDesconhecido(inicial.isbn, false);
  const dados = comTema(achado, temas);
  const resultado = await emFila(async () => {
    const l = livroGuardado(id);
    if (!l) return { estado: 'sumiu', livro: null };
    const intocado = !(l.titulo || l.autores.length || l.tema || l.status || l.uso || emTrilha(id) || l.notas || l.local || l.cor);
    const par = juntar && intocado && mesmoLivro(dados, livros().filter(x => x.id !== id && !x.isbn));
    if (par) {
      const [livro] = await salvarVarios([{ id: par.id, ...soVazios(par, dados), buscar: false }, { id, apagado: true }], { automatico: true });
      return { estado: 'juntado', livro, antes: par };
    }
    return { estado: 'pronto', livro: await salvarLivro({ id, ...soVazios(l, dados), buscar: false }, { automatico: true }) };
  });
  if (resultado.livro) resultado.livro = await colorir(resultado.livro, lerCor) || resultado.livro;
  return resultado;
}

/** Tenta a cor pela capa. Muitas capas não deixam ler os pixels: aí vale a da Open Library, que deixa. */
export async function colorir(livro, lerCor = corDaImagem) {
  if (livro.cor) return livro;
  const reserva = livro.isbn ? `https://covers.openlibrary.org/b/isbn/${livro.isbn}-M.jpg?default=false` : '';
  let cor = livro.capa ? await lerCor(livro.capa).catch(() => null) : null, capa = '';
  if (!cor && reserva && !livro.capa.includes('covers.openlibrary.org')) {
    cor = await lerCor(reserva).catch(() => null);
    if (cor) capa = reserva;
  }
  if (!cor) return livro;
  return emFila(async () => {
    const l = livroGuardado(livro.id);
    if (!l || l.cor) return l;
    return salvarLivro({ id: l.id, cor, corOrigem: 'capa', ...(capa && !l.capa ? { capa } : {}) }, { automatico: true });
  });
}
