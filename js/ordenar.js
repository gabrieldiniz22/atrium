// A ordem dos livros. Funções puras: recebem livros e biblioteca, devolvem listas novas.
import { STATUS, USOS, semAcento, autorParaOrdenar } from './modelo.js';
import { anoDoLivro } from './epocas.js';
import { lugarNasTrilhas } from './trilhas.js';

export const CRITERIOS = [
  { id: 'conteudo', nome: 'Conteúdo' },
  { id: 'tamanho', nome: 'Tamanho' },
  { id: 'cor', nome: 'Cor' },
  { id: 'trilha', nome: 'Trilha de leitura' },
  { id: 'status', nome: 'Status' },
  { id: 'avaliacao', nome: 'Nota' },
  { id: 'uso', nome: 'Frequência de uso' },
  { id: 'epoca', nome: 'Época do autor' },
  { id: 'autor', nome: 'Autor' },
  { id: 'titulo', nome: 'Título' },
  { id: 'recentes', nome: 'Data de cadastro' },
];

/* Nestes, a sequência do próprio critério vale até o último livro e o segundo critério só desempata.
   Nos outros, quem manda dentro do grupo é o segundo critério. */
const SEQUENCIA_PROPRIA = new Set(['trilha', 'epoca', 'autor', 'titulo', 'recentes']);
export const segundoSoDesempata = id => SEQUENCIA_PROPRIA.has(id);

/* ---------- comparação ---------- */

const COLADOR = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });
const comparar = (a, b) => (typeof a === 'string' && typeof b === 'string' ? COLADOR.compare(a, b) : a < b ? -1 : a > b ? 1 : 0);
function compararListas(a, b) {
  for (let i = 0; i < a.length; i++) { const c = comparar(a[i], b[i]); if (c) return c; }
  return 0;
}

// letras que o semAcento não separa
const LIGADAS = { ø: 'o', ł: 'l', đ: 'd', ß: 'ss', æ: 'ae', œ: 'oe' };
const plano = s => semAcento(s).replace(/[øłđßæœ]/g, c => LIGADAS[c]).replace(/^[^\p{L}\p{N}]+/u, '');

/** Título sem o artigo inicial. "À" com acento é preposição e fica. */
export function tituloParaOrdenar(titulo) {
  const t = String(titulo ?? '').normalize('NFC').trim().replace(/^[^\p{L}\p{N}]+/u, '');
  return plano(t.replace(/^(?:os?|as?|uma?|the)\s+(?=\S)/i, ''));
}

/** [sobrenome, resto]: em partes, para "Silva" vir antes de "Silva Neto". */
function autorEmPartes(nome) {
  const s = plano(autorParaOrdenar(nome)), v = s.indexOf(',');
  return v < 0 ? [s, ''] : [s.slice(0, v).trim(), s.slice(v + 1).trim()];
}

function letra(s) {
  const c = s[0] || '';
  if (/[a-z]/.test(c)) return { id: c, rotulo: c.toUpperCase(), ordem: [1, c] };
  if (/\d/.test(c)) return { id: '0', rotulo: 'Números', ordem: [0, ''] };
  return { id: 'outros', rotulo: 'Outras letras', ordem: [2, ''] };
}

/* ---------- cor ---------- */

/** Cor em OKLCH: claridade de 0 a 1, croma de 0 a uns 0,3 e matiz em graus. */
export function oklch(hex) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    C: Math.hypot(x, y),
    H: (Math.atan2(y, x) * 180 / Math.PI + 360) % 360,
  };
}

const FAIXAS = ['Vermelhos', 'Laranjas e marrons', 'Amarelos', 'Verdes', 'Azuis', 'Roxos', 'Rosas', 'Pretos', 'Cinzas', 'Brancos'];
const [VERMELHO, LARANJA, AMARELO, VERDE, AZUL, ROXO, ROSA, PRETO, CINZA, BRANCO] = FAIXAS.keys();

/* As fronteiras seguem o nome que se dá à cor, não só o matiz: vermelho escuro é vinho e fica nos
   vermelhos, laranja escuro ou apagado é marrom ou bege, vermelho claro é rosa. */
function faixa({ L, C, H }) {
  const frio = H >= 200 && H < 290;
  if (L < 0.2 ? C < 0.045 : L < 0.36 && C < 0.022) return PRETO;
  if (L >= 0.93 && C < 0.045) return BRANCO;
  if (C < (frio && L > 0.36 ? 0.036 : 0.022)) return L >= 0.88 ? BRANCO : CINZA;
  if (H >= 345 || H < 12) return L < 0.48 ? VERMELHO : ROSA;
  if (H < 34) {
    if (L > 0.7 && C < 0.17) return ROSA;
    return H >= 29 && L < 0.55 && C < 0.1 ? LARANJA : VERMELHO;
  }
  if (H < 78) return LARANJA;
  if (H < 104) return C < 0.085 || L < 0.6 ? LARANJA : AMARELO;
  if (H < 116) return L < 0.7 ? VERDE : AMARELO;
  if (H < 200) return H > 185 && L > 0.75 ? AZUL : VERDE;
  if (H < 284) return AZUL;
  if (H < 320) return ROXO;
  return L > 0.6 && C > 0.15 ? ROSA : ROXO;
}

/** Nome da faixa de cor, como "Azuis". */
export const faixaDaCor = hex => FAIXAS[faixa(oklch(hex))];

function lerCor(hex) {
  const c = oklch(hex), f = faixa(c);
  let fino;
  if (f >= PRETO) fino = [0, 0, c.L];
  // entre o vermelho e o amarelo: primeiro os laranjas, depois os marrons, depois os beges
  else if (f === LARANJA) fino = [c.C >= 0.12 && c.L > 0.55 ? 0 : c.L < 0.66 ? 1 : 2, 0, c.L];
  // o vermelho dá a volta no zero: 350 graus vem antes de 10
  else { const m = f === VERMELHO && c.H > 180 ? c.H - 360 : f === ROSA && c.H < 90 ? c.H + 360 : c.H; fino = [0, Math.round(m / 12), c.L]; }
  return { f, fino };
}

/* ---------- critérios ---------- */

/* Séculos em que o autor escreveu, não em que nasceu: C. S. Lewis é de 1898 e do século XX.
   Os limites são de nascimento, com uns 40 anos de vida contados a partir dele. */
const EPOCAS = [
  [130, 'Antiguidade'],
  [1361, 'Primeiros séculos cristãos e Idade Média'],
  [1761, 'Séculos XV a XVIII'],
  [1861, 'Século XIX'],
  [Infinity, 'Século XX em diante'],
];
const MES = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
const ORDEM_STATUS = ['lendo', 'quero', 'lido'];
const sem = rotulo => ({ falta: 1, id: 'sem', rotulo, grupo: [], fino: [] });

/* Cada leitor devolve {id, rotulo, grupo, fino}: `grupo` ordena os grupos, `fino` ordena dentro deles. */
const LEITORES = {
  conteudo(l, c) {
    const chave = semAcento(l.tema);
    if (!chave) return sem('Sem tema informado');
    // tema que não está na biblioteca vem depois dos conhecidos
    const i = c.temas.has(chave) ? c.temas.get(chave) : Infinity;
    return { id: chave, rotulo: i === Infinity ? l.tema.trim() : c.nomes[i], grupo: [i, chave], fino: [] };
  },
  tamanho(l) {
    if (!(l.altura > 0)) return sem('Sem medida informada');
    const i = l.altura > 23 ? 0 : l.altura > 18 ? 1 : 2;
    return { id: 'gmp'[i], rotulo: ['Grandes, acima de 23 cm', 'Médios, de 18 a 23 cm', 'Pequenos, até 18 cm'][i], grupo: [i], fino: [-l.altura] };
  },
  cor(l) {
    if (!/^#[0-9a-f]{6}$/i.test(l.cor || '')) return sem('Sem cor informada');
    const { f, fino } = lerCor(l.cor);
    return { id: semAcento(FAIXAS[f]), rotulo: FAIXAS[f], grupo: [f], fino };
  },
  trilha(l, c) {
    const t = c.trilhas.get(l.id);
    return t ? { id: t.trilhaId, rotulo: t.nome, grupo: [t.ordem], fino: [t.numero] } : sem('Fora de trilha');
  },
  status(l) {
    const i = ORDEM_STATUS.indexOf(l.status);
    return i < 0 ? sem('Sem status informado') : { id: l.status, rotulo: STATUS[l.status], grupo: [i], fino: [] };
  },
  avaliacao(l) {
    const n = l.avaliacao;
    return n > 0 ? { id: 'n' + n, rotulo: n === .5 ? 'Meia estrela' : `${Math.floor(n)} ${n < 2 ? 'estrela' : 'estrelas'}${n % 1 ? ' e meia' : ''}`, grupo: [-n], fino: [] } : sem('Sem nota');
  },
  uso(l) {
    return USOS[l.uso] ? { id: String(l.uso), rotulo: 'Usados ' + USOS[l.uso].toLowerCase(), grupo: [-l.uso], fino: [] } : sem('Sem uso informado');
  },
  epoca(l, c) {
    const a = anoDoLivro(l, c.biblioteca);
    if (!a) return sem('Sem época conhecida');
    const i = EPOCAS.findIndex(([limite]) => a.ano < limite);
    return { id: 'e' + i, rotulo: EPOCAS[i][1], grupo: [i], fino: [a.ano, ...autorEmPartes(a.autor)] };
  },
  autor(l) {
    const p = autorEmPartes(l.autores?.[0]);
    if (!p[0]) return sem('Sem autor informado');
    const { id, rotulo, ordem } = letra(p[0]);
    return { id, rotulo, grupo: ordem, fino: p };
  },
  titulo(l) {
    const t = tituloParaOrdenar(l.titulo);
    if (!t) return sem('Sem título informado');
    const { id, rotulo, ordem } = letra(t);
    return { id, rotulo, grupo: ordem, fino: [t] };
  },
  recentes(l) {
    if (!(l.criadoEm > 0)) return sem('Sem data de cadastro');
    const d = new Date(l.criadoEm), mes = MES.format(d);
    return {
      id: d.getFullYear() + '-' + (d.getMonth() + 1), rotulo: mes[0].toUpperCase() + mes.slice(1),
      grupo: [-(d.getFullYear() * 12 + d.getMonth())], fino: [-l.criadoEm],
    };
  },
};

function preparar(livros, [principal, segundo] = [], biblioteca = {}) {
  const p = LEITORES[principal] ? principal : 'conteudo';
  const s = LEITORES[segundo] && segundo !== p ? segundo : null;
  const nomes = biblioteca?.temas || [];
  const contexto = { biblioteca, nomes, trilhas: lugarNasTrilhas(biblioteca?.trilhas), temas: new Map(nomes.map((t, i) => [semAcento(t), i]).reverse()) };
  const vazio = '\uffff';
  const itens = livros.map(livro => {
    const [sobrenome, resto] = autorEmPartes(livro.autores?.[0]);
    return {
      livro,
      p: LEITORES[p](livro, contexto),
      s: s && LEITORES[s](livro, contexto),
      fim: [sobrenome || vazio, resto, tituloParaOrdenar(livro.titulo) || vazio],
    };
  });
  const porGrupo = (a, b) => (a.falta || 0) - (b.falta || 0) || compararListas(a.grupo, b.grupo);
  const porFino = (a, b) => compararListas(a.fino, b.fino);
  const porSegundo = (a, b) => (s ? porGrupo(a.s, b.s) || porFino(a.s, b.s) : 0);
  const dentro = segundoSoDesempata(p)
    ? (a, b) => porFino(a.p, b.p) || porSegundo(a, b)
    : (a, b) => porSegundo(a, b) || porFino(a.p, b.p);
  return itens.sort((a, b) => porGrupo(a.p, b.p) || dentro(a, b) || compararListas(a.fim, b.fim));
}

/** Lista nova na ordem pedida. Quem não tem o dado do critério vai para o fim. */
export const ordenar = (livros, criterios, biblioteca) => preparar(livros, criterios, biblioteca).map(i => i.livro);

/** A mesma ordem de `ordenar`, separada em `[{id, rotulo, livros}]`. */
export function agrupar(livros, criterios, biblioteca) {
  const grupos = [];
  for (const { livro, p } of preparar(livros, criterios, biblioteca)) {
    const ultimo = grupos.at(-1);
    if (ultimo?.id === p.id) ultimo.livros.push(livro);
    else grupos.push({ id: p.id, rotulo: p.rotulo, livros: [livro] });
  }
  return grupos;
}
