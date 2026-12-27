// Entende uma lista colada: ISBNs, "Título, Autor", notas em markdown (Obsidian) e tabelas CSV/TSV.
// Nada aqui grava nem consulta a internet. O texto sai como texto: quem mostra usa `h()`.
import { normalizarISBN, semAcento, STATUS, USOS } from './modelo.js';
import { normalizarAutores } from './busca.js';
import { CORES_COMUNS } from './cor.js';

/* ---------- pedaços de texto ---------- */

const espacos = s => s.replace(/[\u00a0\u2007\u202f]/g, ' ').replace(/[\u200b-\u200d\u2060\ufeff\ufe0f]/g, '').replace(/[ \t]+/g, ' ').trim();
const semEmoji = s => s.replace(/\p{Extended_Pictographic}/gu, ' ');

/** Tira a marcação do Obsidian e devolve o texto que a pessoa vê. */
const semMarcas = s => espacos(semEmoji(s)
  .replace(/!\[\[[^\]]*\]\]|!\[[^\]]*\]\([^)]*\)/g, ' ')
  .replace(/\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g, (_, alvo, nome) => nome || alvo.split('#')[0].split('/').pop().replace(/\.md$/, ''))
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/(\*\*|__|~~|==|`)/g, '')
  .replace(/(^|[\s(])[*_](\S(?:.*?\S)?)[*_](?=$|[\s,.;:)\-–—])/g, '$1$2')
  .replace(/\s#[\p{L}\d_/-]+(?=\s|$)/gu, '').replace(/\s\^[\w-]+$/, ''));

const palavrasDeStatus = {
  quero: ['quero', 'quero ler', 'para ler', 'a ler', 'ler', 'to read', 'to-read', 'want to read', 'desejado'],
  lendo: ['lendo', 'em leitura', 'lendo agora', 'reading', 'currently reading', 'currently-reading'],
  lido: ['lido', 'lida', 'ja li', 'concluido', 'terminado', 'read', 'finished'],
};
function statusDe(v) {
  const s = semAcento(v);
  if (s in STATUS) return s;
  return Object.keys(palavrasDeStatus).find(k => palavrasDeStatus[k].includes(s)) || '';
}
function usoDe(v) {
  const s = semAcento(v);
  if (/^[1-3]$/.test(s)) return +s;
  return Number(Object.keys(USOS).find(k => semAcento(USOS[k]) === s)) || { raro: 1, 'as vezes': 2, frequente: 3, muito: 3 }[s] || 0;
}

/* ---------- nomes de pessoas ---------- */

const PARTICULA = /^(de|da|do|das|dos|e|di|del|della|van|von|der|den|du|la|le|y|bin|ibn|al)$/i;
const palavraDeNome = p => /^(\p{Lu}[\p{L}'’.-]*|(?:\p{Lu}\.)+)$/u.test(p);
const ARTIGO = /^(o|a|os|as|um|uma|the|el|los|las)$/i;

/** De uma a seis palavras com inicial maiúscula, sem artigo na frente: pode ser nome de gente. */
function pareceNome(s) {
  const p = s.split(' ').filter(Boolean);
  if (!p.length || p.length > 6 || /\d/.test(s) || (ARTIGO.test(p[0]) && p.length > 1)) return false;
  return palavraDeNome(p[0]) && palavraDeNome(p.at(-1)) && p.every(x => palavraDeNome(x) || PARTICULA.test(x) || x === '&');
}

// Só para decidir se "X: Y" é "Autor: Título". "Grande Sertão: Veredas" tem de continuar inteiro.
const PRENOMES = new Set(('platao aristoteles socrates homero sofocles euripides esquilo virgilio horacio ovidio seneca cicero epicteto plotino agostinho boecio dante maquiavel montaigne '
  + 'pascal descartes espinosa spinoza leibniz hume kant hegel nietzsche schopenhauer kierkegaard heidegger husserl freud jung marx weber shakespeare cervantes camoes goethe moliere voltaire '
  + 'rousseau balzac flaubert proust kafka borges tolstoi dostoievski tchekhov machado graciliano guimaraes clarice cecilia drummond saramago pessoa santo santa sao padre frei papa dom '
  + 'adelia alberto albert alexandre alice ana andre antonio ariano arthur augusto bernardo bruno byung c. carl carlos charles claude cora daniel david donald edgar edith eduardo emil emily ernest erich '
  + 'euclides etienne fernando fiodor francisco franz friedrich fritz gabriel george georges gilberto gilles g. g.k. hannah henri henry hermann hilda immanuel isabel italo ivan jacques james jane jean jeanne joao '
  + 'john jorge jose joseph josef julio karl leon leonardo lewis lima louis luc lucia luis luiz lygia manoel manuel marcel marcelo marco marcos maria mario mark martin mary max michel miguel milton monteiro '
  + 'nelson olavo oscar otto paul paulo pedro peter philip pierre rachel rainer raymond rene ricardo richard robert roberto roger roland romano rubem samuel sergio sigmund simone stefan stephen susan '
  + 'teresa thomas tomas umberto victor vilem vinicius viktor virginia vitor walter william xavier yuval zygmunt').split(' '));
const nomeConhecido = s => pareceNome(s) && (PRENOMES.has(semAcento(s.split(' ')[0])) || /(^|\s)(\p{Lu}\.)+(\s|$)/u.test(s));

/** "Deleuze e Guattari" são dois; "Sousa e Silva" no fim de um nome é um só. */
function separarAutores(s) {
  const limpo = s.replace(/^(de|por|by|autora?:?)\s+(?=\p{Lu})/iu, '').replace(/\s*(et al\.?|e outros)$/i, '').replace(/[.;,:\s]+$/, m => (/\.$/.test(m) && /\p{Lu}\.$/u.test(s) ? '.' : ''));
  const partes = limpo.split(/\s+(?:e|&|and)\s+|\s*;\s*|\s*\/\s*/);
  const varios = partes.length > 1 && partes.every(pareceNome) && (partes.every(p => !p.includes(' ')) || partes.at(-1).includes(' '));
  return normalizarAutores(varios ? partes : [limpo]);
}

/* ---------- uma linha solta ---------- */

const ISBN_NO_TEXTO = /(^|[^\d-])(?:isbn(?:-1[03])?\s*:?\s*)?((?:97[89][\s-]?)?(?:\d[\s-]?){9}[\dXx])(?![\d-])/i;

/** Linha feita só de números de código. Devolve null quando há outro texto nela. */
function lerISBNs(linha) {
  const s = linha.replace(/isbn(-1[03])?\s*:?/gi, ' ').replace(/[–—]/g, '-').trim();
  if (!s || /[^\dXx\s,;|.-]/.test(s) || s.replace(/\D/g, '').length < 8) return null;
  const bons = [], ruins = [];
  const tentar = p => { const i = normalizarISBN(p); if (i) bons.push(i); return i; };
  for (const parte of s.split(/[,;|\t]+|\.\s/).map(p => p.trim()).filter(Boolean)) {
    if (tentar(parte)) continue;
    for (const p of parte.split(/\s+/)) if (!tentar(p)) ruins.push(p);
  }
  return { bons, ruins };
}
function motivoDoCodigo(p) {
  const n = p.replace(/\D/g, '');
  if (n.length === 13 && !/^97[89]/.test(n)) return 'Este código não é de livro';
  return n.length === 13 || n.length === 10 ? 'O ISBN não confere: há algum número trocado' : 'O ISBN precisa ter 10 ou 13 números';
}

const LIMITE = 300;
const TEM_SEPARADOR = /[,;|\t]|\s[-–—]\s/;
const EDITORA = /^(editora\b|edi[cç][oõ]es\b|ed\. )|\b(press|books|companhia das letras|nova fronteira|martins fontes|zahar|civiliza[cç][aã]o brasileira|cosac naify|nova aguilar|editora 34|aut[eê]ntica|[eé] realiza[cç][oõ]es|vozes|loyola|paulus|paulinas|penguin|intr[ií]nseca|rocco|record|sextante|perspectiva|ecclesiae|vide editorial|boitempo|todavia|globo livros|l&pm|quadrante)$/i;
const VOLUME = /^(?:vol(?:ume)?|v|tomo|t)\.?\s*(?:\d+|[IVX]+)$/i;
const SEPARADORES = [['tab', /\t+/], ['barra', /\s*\|\s*/], ['ponto e vírgula', /\s*;\s*/], ['traço', /\s+[-–—]+\s+/]];

/** Lê "Título, Autor" e parentes. Devolve {livro, forma, partes, codigo} ou {motivo}. `codigo` é um ISBN que não confere. */
function lerItem(bruto) {
  const livro = {}, r = interpretar(bruto, livro), { _volume, _codigo, ...limpo } = r.livro || {};
  if (_volume && limpo.titulo) limpo.titulo += ', ' + _volume;
  return r.livro ? { ...r, livro: limpo, codigo: _codigo } : r;
}

function interpretar(bruto, livro) {
  let s = bruto.replace(/^\[[ xX/-]\]\s+/, '');

  const isbn = s.match(ISBN_NO_TEXTO);
  if (isbn) {
    const bom = normalizarISBN(isbn[2]);
    if (bom) livro.isbn = bom; else if (/^97[89]/.test(isbn[2])) livro._codigo = isbn[2];
    if (bom || livro._codigo) s = s.replace(isbn[0], isbn[1] + ' ').replace(/\(\s*\)|\[\s*\]/g, ' ');
  }

  // o que está em destaque é o título; o que sobra depois é o autor
  const marca = s.match(/^\s*(\*\*|__|\*|_|["“”«])?\[\[.+?\]\](?:\*\*|__|\*|_|["”»])?|^\s*(\*\*|__)(.+?)\2|^\s*([*_])(?![*_\s])(.+?)\4(?![*_])|^\s*["“«](.+?)["”»]/);
  let titulo = '', resto = null;
  if (marca) {
    titulo = semMarcas(marca[0]).replace(/^["“”«]|["”»]$/g, '').trim();
    resto = s.slice(marca[0].length);
    if (/:$/.test(titulo) || (/^\s*:\s*\S/.test(resto) && pareceNome(titulo))) { // **Platão**: A República
      const obra = semMarcas(resto).replace(/^[:\s]+/, '');
      if (obra) return { livro: { ...livro, titulo: obra, autores: separarAutores(titulo.replace(/:$/, '')) }, forma: 'marcado' };
    }
  }
  const pegar = t => { // recolhe o que não é título nem autor; devolve o texto que sobrou
    const v = t.trim();
    if (!livro.status && statusDe(v)) { livro.status = statusDe(v); return ''; }
    const m = v.match(/^(?:c\.\s*)?(1[4-9]\d\d|20\d\d)$/);
    if (m && !livro.ano) { livro.ano = +m[1]; return ''; }
    if (!livro._volume && VOLUME.test(v)) { livro._volume = v; return ''; }
    return v;
  };
  const semParenteses = t => t.replace(/\s*\(([^()]*)\)\s*$/, (tudo, dentro) => {
    if (pegar(dentro) === '') return '';
    const edicao = dentro.match(/^(.*?)[,\s]+(1[4-9]\d\d|20\d\d)$/); // (Companhia das Letras, 2009)
    if (edicao) livro.ano = +edicao[2];
    if (edicao || (TEM_SEPARADOR.test(t.slice(0, -tudo.length)) && pareceNome(dentro))) { livro.editora = edicao ? edicao[1] : dentro; return ''; }
    if (!livro.autores && pareceNome(dentro) && (dentro.includes(' ') || nomeConhecido(dentro))) { livro.autores = separarAutores(dentro); return ''; }
    return tudo;
  });

  if (resto != null) {
    let autor = semParenteses(semMarcas(resto)).replace(/^[\s,;:|–—-]+/, '').trim();
    const partes = autor.split(/\s*[,;|]\s*|\s+[-–—]\s+/).filter(p => pegar(p) !== '');
    autor = partes.shift() || '';
    if (partes.length) livro.notas = partes.join(', ');
    if (autor && !livro.autores) livro.autores = separarAutores(autor);
    return titulo ? { livro: { ...livro, titulo }, forma: 'marcado' } : { motivo: 'Não encontrei um título nesta linha' };
  }

  s = semParenteses(/\t/.test(s) ? s : semMarcas(s)).replace(/^[\s,;|–—-]+|[\s,;|–—-]+$/g, '');
  s = semParenteses(s);
  if (!s) return livro.isbn ? { livro, forma: 'isbn' } : { motivo: 'Linha sem texto' };
  if (!/\p{L}|\d/u.test(s)) return { motivo: 'Não encontrei um título nesta linha' };

  for (const [forma, corte] of SEPARADORES) {
    if (!corte.test(s)) continue;
    const partes = s.split(corte).map(semMarcas).map(p => pegar(p)).filter(Boolean);
    if (partes.length < 2) { s = partes[0] || ''; continue; }
    if (forma === 'traço') { // "Sapiens - Uma breve história - Yuval Harari": o autor é o último
      const autor = partes.pop();
      return { livro: { ...livro, titulo: partes[0], subtitulo: partes.slice(1).join(' - '), autores: livro.autores || separarAutores(autor) }, forma, partes: [partes.join(' - '), autor] };
    }
    const [t, a, ...outros] = partes;
    return { livro: { ...livro, titulo: t, autores: livro.autores || separarAutores(a), ...(outros.length ? { notas: outros.join(', ') } : {}) }, forma, partes: [t, a] };
  }
  if (!s) return { motivo: 'Não encontrei um título nesta linha' };

  const virgulas = s.split(/\s*,\s*/);
  while (virgulas.length > 1) {
    if (virgulas.length > 2 && !livro.editora && EDITORA.test(virgulas.at(-1))) livro.editora = virgulas.at(-1);
    else if (pegar(virgulas.at(-1)) !== '') break;
    virgulas.pop();
  }
  if (virgulas.length > 1 && !livro.autores) {
    let autor = virgulas.at(-1), n = 1;
    const doisNomes = virgulas.slice(-2);
    if (virgulas.length === 3 && doisNomes.every(p => pareceNome(p) && p.includes(' '))) { // "Mil platôs, Gilles Deleuze, Félix Guattari"
      return { livro: { ...livro, titulo: virgulas[0], autores: normalizarAutores(doisNomes) }, forma: 'vírgula' };
    }
    const umaPalavra = p => pareceNome(p) && !p.includes(' ');
    // "Casa-grande & senzala, Freyre, Gilberto"
    if (virgulas.length > 2 && umaPalavra(autor) && umaPalavra(virgulas.at(-2))) { autor = virgulas.at(-2) + ', ' + autor; n = 2; }
    const nomes = autor.replace(/^(de|por)\s+/, '');
    // "Memória, história, esquecimento": o último pedaço não é nome, então a vírgula é do título
    if (n === 2 || pareceNome(nomes) || nomes.split(/\s+(?:e|&)\s+/).every(pareceNome)) {
      const t = virgulas.slice(0, -n).join(', ');
      return { livro: { ...livro, titulo: t, autores: separarAutores(autor) }, forma: 'vírgula', partes: [t, autor] };
    }
  }
  s = virgulas.join(', ');

  const doisPontos = s.match(/^([^:]{2,60}):\s+(.+)$/);
  if (doisPontos && !livro.autores) {
    const [, antes, depois] = doisPontos;
    if (nomeConhecido(antes)) return { livro: { ...livro, titulo: depois, autores: separarAutores(antes) }, forma: 'dois pontos' };
    if (pareceNome(antes)) return { livro: { ...livro, titulo: s }, forma: 'dois pontos?', partes: [antes, depois] };
  }
  return { livro: { ...livro, titulo: s.replace(/([^.])\.$/, '$1') }, forma: 'título' };
}

/* ---------- tabelas ---------- */

const COLUNAS = {
  titulo: ['titulo', 'title', 'livro', 'obra', 'nome', 'nomedolivro', 'titulodolivro'], subtitulo: ['subtitulo', 'subtitle'],
  autores: ['autor', 'autora', 'autores', 'autoras', 'author', 'authors', 'escritor'],
  isbn: ['isbn', 'isbn13', 'isbn10', 'ean', 'codigodebarras', 'codigo'],
  tema: ['tema', 'categoria', 'category', 'genero', 'assunto', 'secao', 'area', 'conteudo'], assuntos: ['assuntos', 'subjects'],
  status: ['status', 'situacao', 'leitura', 'exclusiveshelf'], uso: ['uso', 'frequencia', 'frequenciadeuso'],
  paginas: ['paginas', 'pags', 'pag', 'numerodepaginas', 'npaginas', 'ndepaginas', 'pages', 'numberofpages'],
  altura: ['altura', 'height'], largura: ['largura', 'width'], espessura: ['espessura', 'lombada', 'grossura', 'thickness'],
  cor: ['cor', 'cordalombada', 'color'], trilha: ['trilha', 'trilhadeleitura'], trilhaOrdem: ['trilhaordem', 'ordem', 'ordemnatrilha', 'ordemdatrilha'],
  editora: ['editora', 'publisher'], ano: ['ano', 'year', 'anodepublicacao', 'yearpublished'], idioma: ['idioma', 'lingua', 'language'],
  notas: ['notas', 'nota', 'observacao', 'observacoes', 'obs', 'notes', 'comentario'], capa: ['capa', 'cover'],
};
function colunaDe(celula) {
  const s = semAcento(semMarcas(celula)).replace(/^"|"$/g, ''), unidade = (s.match(/\b(mm|cm)\b/) || [''])[0];
  const nome = s.replace(/\(.*?\)|\b(mm|cm)\b/g, '').replace(/[^a-z0-9]/g, '');
  const campo = Object.keys(COLUNAS).find(c => COLUNAS[c].includes(nome));
  return campo ? { campo, unidade } : null;
}

/** O separador e as colunas, quando a linha é um cabeçalho de tabela. */
function cabecalho(linha) {
  for (const sep of ['\t', ';', ',', '|']) {
    const celulas = partir(sep === '|' ? linha.replace(/^\s*\||\|\s*$/g, '') : linha, sep)[0] || [];
    const colunas = celulas.map(colunaDe), certas = colunas.filter(Boolean);
    if (certas.length > 1 && certas.length * 2 >= celulas.length && certas.some(c => c.campo === 'titulo' || c.campo === 'isbn')) return { sep, colunas };
  }
  return null;
}

/** Linhas de um CSV, respeitando aspas, aspas dobradas e quebra de linha dentro de aspas. */
export function partir(texto, sep) {
  const linhas = [];
  let celulas = [], atual = '', aspas = false, linha = 1, inicio = 1;
  const fechar = () => { celulas.push(atual); linhas.push(Object.assign(celulas, { linha: inicio })); celulas = []; atual = ''; };
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (c === '\n') linha++;
    if (aspas) {
      if (c === '"' && texto[i + 1] === '"') { atual += '"'; i++; } else if (c === '"') aspas = false; else atual += c;
    } else if (c === '"' && !atual.trim()) { aspas = true; atual = ''; } else if (c === sep) { celulas.push(atual); atual = ''; } else if (c === '\n') { fechar(); inicio = linha; } else atual += c;
  }
  if (atual || celulas.length) fechar();
  return linhas;
}

function centimetros(v, unidade, limite) {
  const m = String(v).match(/([\d]+(?:[.,]\d+)?)\s*(mm|cm)?/i);
  if (!m) return null;
  const n = parseFloat(m[1].replace(',', '.')), u = (m[2] || unidade || '').toLowerCase();
  // acima do que um livro mede em centímetros, só pode ser milímetro, mesmo que o cabeçalho diga cm
  const cm = u === 'mm' || n > limite ? n / 10 : n;
  return cm > 0 && cm <= limite ? Math.round(cm * 100) / 100 : null;
}
function corDe(v) {
  const s = semAcento(v);
  if (/^#?[0-9a-f]{6}$/.test(s)) return '#' + s.replace('#', '');
  return CORES_COMUNS.find(c => semAcento(c.nome) === s)?.cor || null;
}

function lerLinhaDeTabela(celulas, colunas) {
  const l = {};
  colunas.forEach((coluna, i) => {
    // ="978..." é como planilhas protegem número; apóstrofo na frente é a proteção contra fórmula
    const v = semMarcas(String(celulas[i] ?? '').replace(/\s+/g, ' ')).replace(/^="(.*)"$/, '$1').replace(/^'(?=[=+\-@])/, '');
    if (!coluna || !v) return;
    const { campo, unidade } = coluna;
    if (campo === 'isbn') { const n = normalizarISBN(v); if (n) l.isbn = n; else l._codigo ??= v; }
    else if (campo === 'autores') {
      const partes = v.split(/\s*;\s*/), virgulas = v.split(/\s*,\s*/);
      // "Gilles Deleuze, Félix Guattari" são dois nomes; "Deleuze, Gilles" é um
      l.autores = partes.length === 1 && virgulas.length > 1 && virgulas.every(p => p.includes(' ')) ? normalizarAutores(virgulas) : partes.flatMap(p => (p.includes(',') ? normalizarAutores([p]) : separarAutores(p)));
    } else if (campo === 'assuntos') l.assuntos = v.split(/\s*[;|]\s*/).filter(Boolean);
    else if (campo === 'status') { const s = statusDe(v); if (s) l.status = s; }
    else if (campo === 'uso') { const u = usoDe(v); if (u) l.uso = u; }
    else if (campo === 'altura' || campo === 'largura' || campo === 'espessura') { const n = centimetros(v, unidade, campo === 'espessura' ? 15 : 60); if (n) l[campo] = n; }
    else if (campo === 'paginas' || campo === 'ano' || campo === 'trilhaOrdem') { const n = parseInt(v, 10); if (Number.isFinite(n)) l[campo] = n; }
    else if (campo === 'cor') { const c = corDe(v); if (c) { l.cor = c; l.corOrigem = 'manual'; } }
    else if (campo === 'capa') { if (/^https:\/\//i.test(v)) l.capa = v; }
    else l[campo] ??= v;
  });
  const { _codigo, ...livro } = l;
  if (livro.titulo || livro.isbn) return { livro, codigo: livro.isbn ? '' : _codigo };
  return { motivo: _codigo ? motivoDoCodigo(_codigo) : 'Linha sem título nem ISBN' };
}

/* ---------- a lista inteira ---------- */

const nomeDeSecao = s => semMarcas(s).replace(/\s*#+$/, '').replace(/\s*[([]\s*\d+[^)\]]*[)\]]$/, '').replace(/^\d{1,2}[.)]\s+/, '').replace(/[\s:]+$/, '').trim();
const MARCADOR = /^([ \t]*)(?:[-*+•▪◦‣–]|\d{1,3}[.)])[ \t]+(?=\S)/;
const TITULO_MD = /^\s{0,3}(#{1,6})\s+(.*)$/;

/**
 * Devolve `{livros, ignoradas}`. `livros` são dados parciais prontos para `salvarVarios`;
 * `ignoradas` traz `{linha, texto, motivo}` de cada linha que não virou livro. Nada some em silêncio.
 * `temas` são os nomes que a biblioteca já tem: "Título; Autor; Filosofia" põe o livro em Filosofia.
 */
export function lerLista(textoColado, { temas = [] } = {}) {
  const temaCom = new Map(temas.map(t => [semAcento(t), t]));
  const linhas = String(textoColado ?? '').replace(/\r\n?/g, '\n').split('\n');
  const livros = [], ignoradas = [], origem = [];
  const ignorar = (i, motivo) => ignoradas.push({ linha: i + 1, texto: linhas[i].trim().slice(0, LIMITE), motivo });
  // o livro entra, mas a pessoa fica sabendo que o número foi deixado de fora
  const semCodigo = (i, codigo) => codigo && ignoradas.push({ linha: i + 1, texto: codigo, motivo: motivoDoCodigo(codigo) + '. O livro entrou sem ele' });
  const guardar = (livro, i, extra = {}) => { livros.push(livro); origem.push({ linha: i, ...extra }); };

  let i = 0;
  while (i < linhas.length && !linhas[i].trim()) i++;
  if (linhas[i]?.trim() === '---') { // propriedades no topo da nota do Obsidian
    const fim = linhas.findIndex((l, k) => k > i && l.trim() === '---');
    if (fim > 0 && linhas.slice(i + 1, fim).every(l => !l.trim() || /^\s*(-\s|[\w\p{L}-]+\s*:)/u.test(l))) { ignorar(i, 'Propriedades da nota'); i = fim + 1; }
  }

  // Qual nível de título é o tema: o mais alto que se repete ("# Biblioteca" sozinho é o nome da nota); se nenhum se repete, o mais fundo.
  const niveis = linhas.map(l => l.match(TITULO_MD)?.[1].length).filter(Boolean);
  const nivelTema = [1, 2, 3, 4, 5, 6].find(n => niveis.filter(x => x === n).length > 1) || Math.max(0, ...niveis);
  const temMarcador = linhas.some(l => MARCADOR.test(l));
  const recuo = l => (l.match(/^[ \t]*/)[0].replace(/\t/g, '    ').length);
  const proxima = k => { for (k++; k < linhas.length; k++) if (linhas[k].trim()) return k; return -1; };

  const soltas = temMarcador ? new Set() : secoesSoltas(linhas);

  let tema = '', assunto = '', temaDeTitulo = false, codigo = false;
  let pai = null; // último item de lista, para reconhecer o que está recuado embaixo dele
  const secao = () => ({ ...(tema ? { tema } : {}), ...(assunto ? { assuntos: [assunto] } : {}) });

  for (; i < linhas.length; i++) {
    const linha = linhas[i], limpa = linha.trim();
    if (/^(```|~~~|%%)/.test(limpa)) { if (!/^%%.*%%$/.test(limpa)) codigo = !codigo; ignorar(i, 'Bloco de código ou comentário'); continue; }
    if (codigo) { ignorar(i, 'Bloco de código ou comentário'); continue; }
    if (!limpa || /^([-*_=]\s*){3,}$/.test(limpa)) continue;

    const titulo = linha.match(TITULO_MD);
    if (titulo) {
      const nome = nomeDeSecao(titulo[2]), nivel = titulo[1].length;
      if (nivel < nivelTema) { tema = ''; assunto = ''; } else if (nivel === nivelTema) { tema = nome; assunto = ''; } else assunto = nome;
      temaDeTitulo = !!tema; pai = null;
      continue;
    }

    const cab = cabecalho(linha);
    if (cab) {
      const markdown = cab.sep === '|';
      let fim = linhas.length;
      if (markdown || niveis.length) for (fim = i + 1; fim < linhas.length && linhas[fim].trim() && !TITULO_MD.test(linhas[fim]); fim++);
      const corpo = linhas.slice(i + 1, fim).map(l => (markdown ? l.replace(/\\\|/g, '/').replace(/(\[\[[^\]|]*)\|([^\]]*\]\])/g, '[[$2').replace(/^\s*\||\|\s*$/g, '') : l)).join('\n');
      for (const celulas of partir(corpo, cab.sep)) {
        const k = i + celulas.linha;
        if (celulas.every(c => !c.trim() || (markdown && /^\s*:?-+:?\s*$/.test(c)))) continue;
        const r = lerLinhaDeTabela(celulas, cab.colunas);
        if (r.motivo) ignorar(k, r.motivo); else guardar({ ...secao(), ...r.livro }, k);
        semCodigo(k, r.codigo);
      }
      i = fim - 1;
      continue;
    }

    const marcador = linha.match(MARCADOR), corpo = (marcador ? linha.slice(marcador[0].length) : limpa).replace(/^(>\s*)+/, '').trim();
    if (/^\[![\w-]+\]/.test(corpo)) { ignorar(i, 'Aviso da nota, não é livro'); continue; }
    if (/^#[^\s#]/.test(corpo) && corpo.split(/\s+/).every(p => p.startsWith('#'))) { ignorar(i, 'Só etiquetas'); continue; }

    const isbns = lerISBNs(semMarcas(corpo));
    if (isbns) {
      for (const isbn of isbns.bons) guardar({ ...secao(), isbn }, i);
      for (const r of isbns.ruins) ignoradas.push({ linha: i + 1, texto: r, motivo: motivoDoCodigo(r) });
      continue;
    }
    if (corpo.length > LIMITE) { ignorar(i, 'Linha longa demais para ser um título'); continue; }

    const n = proxima(i), filho = n > 0 && MARCADOR.test(linhas[n]) && (marcador ? recuo(linhas[n]) > recuo(linha) : true);
    const semSeparador = !/[,;|\t]|\s[-–—]\s|:\s+\S/.test(semMarcas(corpo)) && !/\[\[/.test(corpo);
    if (marcador) {
      const fundo = recuo(linha);
      if (pai && fundo > pai.recuo) {
        if (pai.livro) { ignorar(i, 'Anotação de outro item da lista'); continue; }
      } else if (pai && !pai.livro && fundo <= pai.recuo && !temaDeTitulo) tema = '';
      // sem títulos de seção, "- Filosofia" com itens recuados embaixo é uma seção
      if (filho && !temaDeTitulo && semSeparador) { tema = nomeDeSecao(corpo); assunto = ''; pai = { recuo: fundo, livro: false }; continue; }
      if (!pai || fundo <= pai.recuo) pai = { recuo: fundo, livro: true };
    } else if (temMarcador) {
      if (filho && (semSeparador || /:$/.test(semMarcas(corpo))) && corpo.length < 80) {
        const nome = nomeDeSecao(corpo);
        if (temaDeTitulo) assunto = nome; else { tema = nome; assunto = ''; }
        pai = null;
        continue;
      }
      if (/^\s/.test(linha) || !/[,;|\t]|\s[-–—]\s|\[\[|^\*\*/.test(corpo)) { ignorar(i, 'Texto solto fora da lista'); continue; }
      pai = null;
    } else if (soltas.has(i)) {
      if (temaDeTitulo) assunto = nomeDeSecao(corpo); else { tema = nomeDeSecao(corpo); assunto = ''; }
      continue;
    }

    const fimTema = corpo.match(/^(.*[,;|\t].*\S)\s*[,;|\t]\s*([^,;|\t]+)$/), seu = fimTema && temaCom.get(semAcento(semMarcas(fimTema[2])));
    const r = lerItem(seu ? fimTema[1] : corpo);
    if (r.motivo) ignorar(i, r.motivo); else guardar({ ...secao(), ...r.livro, ...(seu ? { tema: seu } : {}) }, i, { forma: r.forma, partes: r.partes });
    semCodigo(i, r.codigo);
  }

  acertarOrdem(livros, origem);
  return semRepetidos(livros, origem, ignoradas, linhas);
}

/**
 * Seções em lista sem marcador: "Filosofia:" ou "**Filosofia**" abrindo um bloco. Sem dois-pontos nem negrito,
 * só quando pelo menos dois blocos têm a mesma cara: primeira linha seca e todas as outras com autor.
 */
function secoesSoltas(linhas) {
  const certas = new Set(), talvez = new Set();
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i].trim(), abre = l && !linhas[i - 1]?.trim();
    if (!l || l.length > 60 || TITULO_MD.test(l)) continue;
    let fim = i + 1;
    while (linhas[fim]?.trim()) fim++;
    const resto = linhas.slice(i + 1, fim);
    if (/\p{L}:$/u.test(semMarcas(l)) && !TEM_SEPARADOR.test(l)) certas.add(i);
    else if (abre && resto.length && /^\*\*[^*]+\*\*$/.test(l) && !resto.some(r => /^\*\*/.test(r.trim()))) certas.add(i);
    else if (abre && resto.length && !TEM_SEPARADOR.test(l) && !/^\d|\[\[/.test(l) && resto.every(r => TEM_SEPARADOR.test(r))) talvez.add(i);
  }
  return talvez.size > 1 || certas.size ? new Set([...certas, ...talvez]) : certas;
}

/**
 * Autor se repete em uma lista, título não. Quando quem se repete está na frente, a lista é "Autor - Título"
 * e as duas partes trocam de lugar. Vale por separador, porque uma nota mistura formatos.
 */
function acertarOrdem(livros, origem) {
  const repetidos = l => l.length - new Set(l.map(semAcento)).size;
  for (const forma of new Set(origem.map(o => o.forma))) {
    const meus = origem.map((o, k) => (o.forma === forma && o.partes ? k : -1)).filter(k => k >= 0);
    if (meus.length < 3) continue;
    const frente = meus.map(k => origem[k].partes[0]), fundo = meus.map(k => origem[k].partes[1]);
    if (!frente.every(pareceNome) || repetidos(frente) < Math.max(1, meus.length * .15) || repetidos(fundo) >= repetidos(frente)) continue;
    for (const k of meus) {
      const [a, t] = origem[k].partes;
      livros[k] = { ...livros[k], titulo: t, autores: separarAutores(a) };
      delete livros[k].subtitulo;
    }
  }
}

function semRepetidos(livros, origem, ignoradas, linhas) {
  const vistos = new Map(), saida = [];
  livros.forEach((l, k) => {
    for (const c of Object.keys(l)) if (l[c] === '' || (Array.isArray(l[c]) && !l[c].length)) delete l[c];
    const chave = l.isbn || semAcento((l.titulo || '') + '|' + (l.autores || []).join());
    if (vistos.has(chave)) ignoradas.push({ linha: origem[k].linha + 1, texto: linhas[origem[k].linha].trim().slice(0, LIMITE), motivo: 'Repetido: já apareceu na linha ' + vistos.get(chave) });
    else { vistos.set(chave, origem[k].linha + 1); saida.push(l); }
  });
  ignoradas.sort((a, b) => a.linha - b.linha);
  return { livros: saida, ignoradas };
}
