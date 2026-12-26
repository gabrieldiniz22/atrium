// O que vem do Skoob. Ele não exporta nada: o arquivo sai de uma extensão ou de um programa feito por terceiros, quase sempre
// no formato do Goodreads. Aqui se lê esse arquivo e se decide o que ele acrescenta, sem passar por cima do que já foi escrito.
// Funções puras, sem tela e sem armazenamento.
import { normalizarISBN, semAcento, novoLivro, mesmoLivro, livroDasBases } from './modelo.js';
import { partir } from './importar.js';
import { normalizarAutores } from './busca.js';

// nome da coluna, sem acento, espaço nem sinal: Goodreads, StoryGraph, os exportadores do Skoob e uma planilha feita à mão
const COLUNAS = {
  titulo: ['title', 'titulo', 'nome', 'livro', 'nomedolivro', 'titulodolivro'], subtitulo: ['subtitle', 'subtitulo'],
  autores: ['author', 'authors', 'autor', 'autora', 'autores'], outros: ['additionalauthors', 'outrosautores'],
  isbn13: ['isbn13'], isbn: ['isbn', 'isbn10', 'isbnuid', 'ean', 'asin'],
  avaliacao: ['myrating', 'starrating', 'rating', 'nota', 'minhanota', 'avaliacao', 'minhaavaliacao', 'estrelas'],
  situacao: ['exclusiveshelf', 'readstatus', 'status', 'situacao', 'statusdeleitura', 'leitura'], estantes: ['bookshelves', 'estantes', 'tags', 'genres', 'generos', 'genero'],
  lidoEm: ['dateread', 'lastdateread', 'datesread', 'finishedat', 'datadeleitura', 'datalida', 'lidoem', 'terminoem', 'concluidoem', 'datadeconclusao', 'data'],
  resenha: ['myreview', 'review', 'resenha', 'minharesenha', 'comentario'], particular: ['privatenotes', 'notas', 'anotacoes'],
  editora: ['publisher', 'editora'], ano: ['yearpublished', 'year', 'ano', 'anodepublicacao', 'originalpublicationyear'], paginas: ['numberofpages', 'pages', 'paginas', 'numerodepaginas'],
  tenho: ['ownedcopies', 'owned', 'tenho', 'possuo'],
};
const chave = s => semAcento(s).replace(/\(.*?\)/g, '').replace(/[^a-z0-9]/g, '');
const campoDe = nome => { const c = chave(nome); return Object.keys(COLUNAS).find(k => COLUNAS[k].includes(c)) || ''; };

const SITUACOES = {
  lido: ['read', 'lido', 'lida', 'lidos', 'jali', 'li', 'finished'], lendo: ['currentlyreading', 'reading', 'lendo', 'rereading', 'relendo', 'emleitura'],
  quero: ['toread', 'wanttoread', 'queroler', 'vouler', 'desejado', 'desejados', 'wishlist'], '': ['abandoned', 'abandonei', 'abandonado', 'didnotfinish', 'dnf', 'paused'],
};
const situacaoDe = v => { const c = chave(v); return Object.keys(SITUACOES).find(k => SITUACOES[k].includes(c)); };
const ABANDONOU = /(^|,)\s*(abandoned|abandonei|abandonado|did-not-finish|dnf)\s*(,|$)/i;

function dia(v) {
  const s = String(v ?? '').split(/\s*[-–]\s*(?=\d{4}[/-]|\d{1,2}\/)/).at(-1).trim();      // "2026/01/02-2026/02/03": vale o fim
  const a = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/.exec(s), b = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})/.exec(s), [ano, mes, d] = a ? a.slice(1) : b ? [b[3], b[2], b[1]] : [];
  return ano && +mes >= 1 && +mes <= 12 && +d >= 1 && +d <= 31 ? `${ano}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}` : '';
}
const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
/** Resenha em texto: o Goodreads guarda quebra de linha como HTML. */
const semHTML = s => String(s ?? '').replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<\/?[a-z][^>]*>/gi, '')
  .replace(/&(?:#(\d+)|(\w+));/g, (tudo, n, nome) => (n ? String.fromCodePoint(Math.min(+n, 0x10ffff)) : ENTIDADES[nome] ?? tudo)).replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
/** O Goodreads não tem meia estrela: a extensão arredonda e escreve a nota de verdade junto da resenha. Devolve [nota, resenha sem essa linha]. */
function notaDe(v, resenha) {
  const n = Number(String(v ?? '').replace(',', '.')) || 0, linhas = resenha.split('\n'), i = linhas.findIndex(l => l.length < 70 && /(?:nota|avalia[cç][aã]o|rating|skoob)[^\d]{0,40}[0-5](?:[.,]\d)?(?!\d)/i.test(l));
  const m = i >= 0 && /([0-5])(?:[.,](\d))?/.exec(linhas[i]), escrita = m ? Number(`${m[1]}.${m[2] || 0}`) : 0;
  if (!escrita || !n || Math.abs(escrita - n) > .5) return [n, resenha];
  return [escrita, linhas.filter((_, k) => k !== i).join('\n').trim()];
}

function montar(d) {
  const isbn = [d.isbn13, d.isbn].map(v => normalizarISBN(String(v ?? '').replace(/^="?|"$/g, ''))).find(Boolean) || '', texto = v => String(v ?? '').replace(/^="(.*)"$/, '$1').replace(/^'(?=[=+\-@])/, '').replace(/\s+/g, ' ').trim();
  const [nota, resenha] = notaDe(d.avaliacao, [d.resenha, d.particular].map(semHTML).filter(Boolean).join('\n\n')), estantes = texto(d.estantes), autores = [d.autores, d.outros].flatMap(v => (Array.isArray(v) ? v : texto(v).split(/\s*[;|]\s*|\s*,\s*(?=\S+\s)/))).map(texto).filter(Boolean);
  const l = novoLivro({ titulo: texto(d.titulo), subtitulo: texto(d.subtitulo), autores: [...new Set(normalizarAutores(autores))], isbn, editora: texto(d.editora), ano: d.ano, paginas: d.paginas, status: ABANDONOU.test(estantes) ? '' : situacaoDe(d.situacao) || '', avaliacao: nota, lidoEm: dia(d.lidoEm), notas: resenha });
  if (!l.titulo && !l.isbn) return null;
  if (d.situacao == null && (l.avaliacao || l.lidoEm)) l.status = 'lido';     // planilha à mão, sem coluna de situação
  return { titulo: l.titulo, subtitulo: l.subtitulo, autores: l.autores, isbn: l.isbn, editora: l.editora, ano: l.ano, paginas: l.paginas, status: l.status, avaliacao: l.avaliacao, lidoEm: l.status === 'lido' || !l.status ? l.lidoEm : '', notas: l.notas,
    assuntos: estantes.split(/\s*[,;]\s*/).filter(x => x && situacaoDe(x) === undefined).map(x => x.replace(/-/g, ' ')), tenho: Number(d.tenho) > 0 || /^(sim|true|yes)$/i.test(texto(d.tenho)) };
}

function doJSON(texto) {
  let a; try { a = JSON.parse(texto); } catch { return null; }
  const itens = Array.isArray(a) ? a : Array.isArray(a?.books) ? a.books : Array.isArray(a?.livros) && a.app !== 'estante' ? a.livros : null;
  return itens && itens.filter(x => x && typeof x === 'object').map(x => {
    const d = {};
    for (const [k, v] of Object.entries(x)) { const c = campoDe(k); if (c && v != null && (typeof v !== 'object' || c === 'autores')) d[c] ??= v; }
    if (Array.isArray(x.genres)) d.estantes = x.genres.map(g => g?.name ?? g).filter(g => typeof g === 'string').join(', ');
    if (x.status === 'abandoned') d.estantes = ['abandoned', d.estantes].filter(Boolean).join(', ');
    if (Array.isArray(x.labels)) d.tenho = x.labels.some(l => l?.type === 'owned' && l.is_selected) ? 1 : 0;
    return montar(d);
  });
}
function daTabela(texto) {
  const t = texto.replace(/\r\n?/g, '\n').replace(/^\s+/, ''), primeira = t.split('\n', 1)[0];
  for (const sep of [',', ';', '\t']) {
    const colunas = (partir(primeira, sep)[0] || []).map(campoDe);
    if (!colunas.includes('titulo') || colunas.filter(Boolean).length < 3) continue;
    return partir(t, sep).slice(1).filter(c => c.some(x => x.trim())).map(celulas => { const d = {}; colunas.forEach((c, i) => { if (c && celulas[i]?.trim()) d[c] ??= celulas[i]; else if (c === 'situacao') d.situacao ??= ''; }); return montar(d); });
  }
  return null;
}
/** Lê o arquivo. Devolve a lista de livros, ou null quando não é uma estante exportada. */
export function lerSkoob(texto) {
  const t = String(texto ?? '').replace(/^\ufeff/, '').trim(), lidos = /^[[{]/.test(t) ? doJSON(t) : daTabela(t);
  if (!lidos) return null;
  const vistos = new Map();
  for (const l of lidos.filter(Boolean)) {
    const k = semAcento(l.titulo + '|' + l.autores[0]);
    // o mesmo livro em duas edições: fica a leitura que diz mais
    const peso = x => (x.status === 'lido') * 4 + !!x.avaliacao * 2 + !!x.notas, outro = vistos.get(k);
    if (!outro || peso(l) > peso(outro)) vistos.set(k, l);
  }
  return [...vistos.values()];
}

/** O que o Skoob acrescenta a um livro já conhecido. Nada do que a pessoa escreveu aqui muda (regra 43). */
function acrescimos(l, s, isbns) {
  const c = {};
  if (s.status === 'lido' ? ['', 'quero'].includes(l.status) : s.status && !l.status) c.status = s.status;
  if (s.avaliacao && !l.avaliacao) c.avaliacao = s.avaliacao;
  if (s.lidoEm && !l.lidoEm && (c.status ?? l.status) !== 'lendo') c.lidoEm = s.lidoEm;
  if (s.notas && !l.notas.includes(s.notas)) c.notas = l.notas ? l.notas + '\n\n' + s.notas : s.notas;
  for (const k of ['editora', 'ano', 'paginas']) if (!l[k] && s[k]) c[k] = s[k];
  if (!l.isbn && s.isbn && !isbns.has(s.isbn)) c.isbn = s.isbn;
  return c;
}
/**
 * Compara a estante do Skoob com os livros daqui. Devolve:
 * `mudam`: [{livro, campos, veio}], os que recebem alguma coisa; `iguais`: quantos já tinham tudo;
 * `fora`: os lidos ou em leitura que não estão aqui; `quero`: quantos ainda por ler, que ficam no Skoob.
 */
export function compararSkoob(vindos, meus) {
  const porISBN = new Map(meus.filter(l => l.isbn).map(l => [l.isbn, l])), isbns = new Set(porISBN.keys()), achar = livroDasBases(meus), usados = new Set(), saida = { mudam: [], iguais: 0, fora: [], quero: 0 };
  for (const s of vindos) {
    const l = porISBN.get(s.isbn) || mesmoLivro(s, meus) || achar({ titulo: s.titulo, autor: s.autores[0] || '' });
    if (!l) { if (s.status === 'quero' || !(s.status || s.avaliacao || s.notas)) saida.quero++; else saida.fora.push(s); continue; }
    if (usados.has(l.id)) continue;
    usados.add(l.id);
    const campos = acrescimos(l, s, isbns);
    if (Object.keys(campos).length) saida.mudam.push({ livro: l, campos, veio: s }); else saida.iguais++;
  }
  return saida;
}
