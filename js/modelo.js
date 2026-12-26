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
    trilha: texto(d.trilha),
    trilhaOrdem: numero(d.trilhaOrdem),
    status: d.status in STATUS ? d.status : '',
    uso: [1, 2, 3].includes(Number(d.uso)) ? Number(d.uso) : 0,
    local: d.local && d.local.movelId ? {
      movelId: String(d.local.movelId),
      prateleira: Number(d.local.prateleira) || 0,
      posicao: Number(d.local.posicao) || 0,
    } : null,
    notas: texto(d.notas),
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
