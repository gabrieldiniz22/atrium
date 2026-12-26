// O livro, suas medidas e as regras de ISBN. Funções puras, sem tela e sem armazenamento.

export const STATUS = { quero: 'Quero ler', lendo: 'Lendo', lido: 'Lido' };
export const USOS = { 1: 'Raramente', 2: 'Às vezes', 3: 'Sempre' };

export const TEMAS_INICIAIS = [
  'Filosofia', 'Teologia e espiritualidade', 'Literatura', 'História', 'Biografia',
  'Psicologia', 'Sociedade e política', 'Gestão e negócios', 'Gastronomia e hospitalidade',
  'Artes', 'Ciência e técnica', 'Referência',
];

export const novoId = () => (globalThis.crypto?.randomUUID
  ? crypto.randomUUID()
  : Date.now().toString(36) + Math.random().toString(36).slice(2, 12));

const texto = v => (v == null ? '' : String(v).trim());
const lista = v => (Array.isArray(v) ? v : v ? [v] : []).map(texto).filter(Boolean);
const numero = v => {
  if (v === '' || v == null) return null;
  const n = Number(typeof v === 'string' ? v.replace(',', '.') : v);
  return Number.isFinite(n) ? n : null;
};
const positivo = v => { const n = numero(v); return n > 0 ? n : null; };
const meias = v => { const n = Math.round((numero(v) || 0) * 2) / 2; return n > 0 && n <= 5 ? n : 0; };

export function novoLivro(d = {}) {
  const agora = Date.now();
  return {
    id: d.id || novoId(),
    bibliotecaId: d.bibliotecaId || '',
    isbn: normalizarISBN(d.isbn) || '',
    titulo: texto(d.titulo),
    subtitulo: texto(d.subtitulo),
    autores: lista(d.autores),
    editora: texto(d.editora),
    idioma: texto(d.idioma),
    ano: numero(d.ano),
    paginas: positivo(d.paginas),
    altura: positivo(d.altura),
    largura: positivo(d.largura),
    espessura: positivo(d.espessura),
    cor: /^#[0-9a-f]{6}$/i.test(d.cor || '') ? d.cor.toLowerCase() : null,
    corOrigem: d.cor && ['capa', 'lombada', 'manual'].includes(d.corOrigem) ? d.corOrigem : null,
    capa: /^https:\/\//i.test(d.capa || '') ? d.capa : '',
    tema: texto(d.tema),
    assuntos: lista(d.assuntos),
    status: d.status in STATUS ? d.status : '',
    uso: [1, 2, 3].includes(Number(d.uso)) ? Number(d.uso) : 0,
    local: d.local && d.local.movelId ? {
      movelId: String(d.local.movelId),
      prateleira: Number(d.local.prateleira) || 0,
      posicao: Number(d.local.posicao) || 0,
    } : null,
    notas: texto(d.notas),
    avaliacao: meias(d.avaliacao),                                             // de meia a cinco estrelas; 0 é sem nota
    lidoEm: /^\d{4}-\d{2}-\d{2}$/.test(d.lidoEm || '') ? d.lidoEm : '',
    // lido, mas não está na estante: emprestado, digital, dado a alguém. Não ocupa lugar na sala nem no plano de arrumação
    fora: !!d.fora,
    // verdadeiro enquanto a busca do ISBN não trouxe resposta (sem internet ou livro desconhecido)
    buscar: !!d.buscar,
    criadoEm: numero(d.criadoEm) || agora,
    alteradoEm: numero(d.alteradoEm) || agora,
    apagado: !!d.apagado,
  };
}

/** Devolve o ISBN-13 só com dígitos, ou null quando o texto não é um ISBN válido. */
export function normalizarISBN(v) {
  const s = String(v ?? '').replace(/^\s*isbn(-1[03])?:?/i, '').replace(/[\s-]/g, '').toUpperCase();
  if (/^97[89]\d{10}$/.test(s)) return digito13(s.slice(0, 12)) === s[12] ? s : null;
  if (/^\d{9}[\dX]$/.test(s)) {
    const soma = [...s].reduce((t, c, i) => t + (c === 'X' ? 10 : +c) * (10 - i), 0);
    if (soma % 11) return null;
    const base = '978' + s.slice(0, 9);
    return base + digito13(base);
  }
  return null;
}

const digito13 = doze => String((10 - ([...doze].reduce((t, c, i) => t + +c * (i % 2 ? 3 : 1), 0) % 10)) % 10);

/** Estimativa em cm: papel de livro comum tem cerca de 0,12 mm por folha, mais a capa. */
export function estimarEspessura(paginas) {
  if (!(paginas > 0)) return null;
  return Math.round(Math.min(9, Math.max(0.4, paginas * 0.006 + 0.15)) * 10) / 10;
}

const PADRAO = { altura: 21, largura: 14, espessura: 1.8 };

/** Medidas para desenhar e arrumar. `estimadas` lista o que não veio de base nem da pessoa. */
export function medidasDe(livro) {
  const estimadas = [];
  const usar = (campo, reserva) => {
    if (livro[campo] > 0) return livro[campo];
    estimadas.push(campo);
    return reserva;
  };
  return {
    altura: usar('altura', PADRAO.altura),
    largura: usar('largura', PADRAO.largura),
    espessura: usar('espessura', estimarEspessura(livro.paginas) || PADRAO.espessura),
    estimadas,
  };
}

export const semAcento = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

const PARTICULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'del', 'della', 'di', 'van', 'von', 'der', 'den', 'du', 'la', 'le']);
const SUFIXOS = new Set(['filho', 'junior', 'jr', 'jr.', 'neto', 'sobrinho']);
const TITULOS = new Set(['sao', 'santo', 'santa', 'padre', 'pe.', 'frei', 'dom', 'papa', 'dr.', 'dra.']);

/** "Machado de Assis" vira "assis, machado de"; "Santo Agostinho" vira "agostinho". */
export function autorParaOrdenar(nome) {
  const s = semAcento(nome);
  if (!s) return '';
  if (s.includes(',')) return s;
  let p = s.split(/\s+/);
  while (p.length > 1 && TITULOS.has(p[0])) p = p.slice(1);
  // nomes com a origem no lugar do sobrenome: Tomás de Aquino, Teresa de Ávila, Agostinho de Hipona
  if (p.length === 3 && p[1] === 'de' && ['aquino', 'avila', 'hipona', 'alexandria', 'assis', 'lisieux', 'epicteto'].includes(p[2]) && p[0] !== 'machado') return p.join(' ');
  if (p.length === 1) return p[0];
  let corte = p.length - 1;
  if (SUFIXOS.has(p[corte]) && corte > 1) corte--;
  const sobrenome = p.slice(corte).join(' ');
  let resto = p.slice(0, corte);
  while (resto.length > 1 && PARTICULAS.has(resto[0])) resto = resto.slice(1);
  return sobrenome + ', ' + resto.join(' ');
}

/* ---------- o mesmo livro escrito de dois jeitos ---------- */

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
  for (const l of todos) for (const t of new Set([l.titulo, l.titulo + ' ' + (l.subtitulo || ''), l.titulo.split(CORTE)[0]].map(chaveTitulo))) if (t) porTitulo.set(t, [...(porTitulo.get(t) || []), l]);
  return b => {
    if (b.livroId) return porId.get(b.livroId) || null;
    if (!b.autor) return null;
    const autor = sobrenome(b.autor);
    for (const t of [b.titulo, b.titulo.split(CORTE)[0]]) {
      const l = porTitulo.get(chaveTitulo(t))?.find(x => x.autores.some(a => sobrenome(a) === autor));
      if (l) return l;
    }
    return null;
  };
}
const CORTE = /[,:(]| - /;      // onde costuma acabar o título e começar o subtítulo, a edição ou a parte

/* ---------- a mesma coisa mudada em dois aparelhos ---------- */

const ordenado = v => (Array.isArray(v) ? '[' + v.map(ordenado).join() + ']'
  : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + ordenado(v[k])).join() + '}'
    : JSON.stringify(v ?? null));
export const igual = (a, b) => ordenado(a) === ordenado(b);

// quem mudou o campo desde a versão em comum fica com ele; se os dois mudaram, vale o mais novo
export const escolher = (base, novo, velho) => (igual(novo, base) ? velho : novo);
const FORA = new Set(['id', 'bibliotecaId', 'criadoEm', 'alteradoEm']);

/** Junta duas edições do mesmo livro. `base` é a última versão que os dois lados tinham em comum. */
export function juntarLivros(base, meu, dele) {
  const [novo, velho] = meu.alteradoEm > dele.alteradoEm ? [meu, dele] : [dele, meu], junto = { ...dele };
  for (const c of Object.keys(meu)) if (!FORA.has(c)) junto[c] = escolher(base[c], novo[c], velho[c]);
  return junto;
}

/**
 * Junta listas: entra o que qualquer lado acrescentou, sai o que qualquer lado tirou. O que um lado pôs no meio fica
 * depois do mesmo vizinho, e o que pôs no fim fica no fim. Com `unir`, cada item se junta campo a campo, e item mexido
 * de um lado não some porque o outro o tirou.
 */
export function juntarListas(base, novo, velho, id = x => x, unir = null) {
  if (igual(novo, base)) return velho;
  if (igual(velho, base)) return novo;
  const de = l => new Map(l.map(x => [id(x), x])), b = de(base), n = de(novo), v = de(velho);
  const comuns = l => l.map(id).filter(k => b.has(k) && n.has(k) && v.has(k)).join('\n');
  const reordenou = l => comuns(l) !== comuns(base);
  const [guia, outra] = reordenou(novo) || !reordenou(velho) ? [n, v] : [v, n];
  const mexido = (l, k) => unir && l.has(k) && !igual(l.get(k), b.get(k));
  const fica = k => (n.has(k) && v.has(k)) || !b.has(k) || mexido(n, k) || mexido(v, k);
  const ordem = [...guia.keys()].filter(fica), daOutra = [...outra.keys()], ultimo = daOutra.findLastIndex(k => ordem.includes(k));
  let antes = -1;
  daOutra.forEach((k, i) => {
    const onde = ordem.indexOf(k);
    if (onde >= 0) antes = onde; else if (fica(k)) i > ultimo ? ordem.push(k) : ordem.splice(++antes, 0, k);
  });
  return ordem.map(k => (n.has(k) && v.has(k) ? (unir || escolher)(b.get(k), n.get(k), v.get(k)) : n.get(k) ?? v.get(k)));
}

/** Junta duas edições da mesma biblioteca: temas e móveis item a item. */
export function juntarBibliotecas(base, minha, dela) {
  const [n, v] = minha.alteradoEm > dela.alteradoEm ? [minha, dela] : [dela, minha];
  const pares = o => Object.entries(o || {}).map(([autor, ano]) => ({ autor, ano }));
  return {
    ...dela,
    nome: escolher(base.nome, n.nome, v.nome),
    temas: juntarListas(base.temas, n.temas, v.temas),
    moveis: juntarListas(base.moveis, n.moveis, v.moveis, m => m.id),
    epocas: Object.fromEntries(juntarListas(pares(base.epocas), pares(n.epocas), pares(v.epocas), p => p.autor).map(p => [p.autor, p.ano])),
  };
}
