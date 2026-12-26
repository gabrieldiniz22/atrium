// O que mostrar para quem monta uma trilha. Funções puras.
import { semAcento, medidasDe } from './modelo.js';
import { agrupar } from './ordenar.js';
import { anoDoLivro } from './epocas.js';

export const CAMINHOS = [
  { id: 'tema', nome: 'na ordem dos temas' }, { id: 'epoca', nome: 'do autor mais antigo ao mais novo' },
  { id: 'curtos', nome: 'dos mais curtos aos mais longos' }, { id: 'pergunta', nome: 'com os que falam da pergunta primeiro' },
];
const VAZIAS = new Set('para como qual quais quem onde quando porque sobre entre pela pelo pelas pelos essa esse isso esta este isto minha meus mais menos muito toda todo todos todas ser sem com uma umas uns dos das nos nas que nao são sao fazer faz pode deve existe'.split(' '));
/** Radicais das palavras que pesam: "virtudes" encontra "virtude". */
const radicais = s => [...new Set(semAcento(s).split(/[^a-z0-9]+/).filter(p => p.length > 3 && !VAZIAS.has(p)).map(p => p.slice(0, Math.max(4, p.length - 2))))];

export function falamDe(livros, pergunta) {
  const rs = radicais(pergunta);
  if (!rs.length) return [];
  return livros.map(l => { const t = semAcento([l.titulo, l.subtitulo, l.tema, l.notas, ...l.assuntos].join(' ')); return [l, rs.filter(r => t.split(/[^a-z0-9]+/).some(p => p.startsWith(r))).length]; })
    .filter(x => x[1]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
}

const FINO = 1.5, GROSSO = 3;
/** Grupos `[{id, rotulo, livros}]`, no mesmo formato de `agrupar`. */
export function vitrine(livros, { caminho = 'tema', pergunta = '' } = {}, biblioteca) {
  if (caminho === 'epoca') return agrupar(livros, ['epoca', 'titulo'], biblioteca);
  if (caminho === 'curtos') {
    const grosso = l => medidasDe(l).espessura, ordem = [...livros].sort((a, b) => grosso(a) - grosso(b));
    const de = (id, rotulo, f) => ({ id, rotulo, livros: ordem.filter(f) });
    return [de('lidos', 'Você já leu', l => l.status === 'lido'), de('finos', 'Finos, até 1,5 cm', l => l.status !== 'lido' && grosso(l) <= FINO),
      de('medios', 'Médios, até 3 cm', l => l.status !== 'lido' && grosso(l) > FINO && grosso(l) <= GROSSO), de('grossos', 'Grossos, acima de 3 cm', l => l.status !== 'lido' && grosso(l) > GROSSO)].filter(g => g.livros.length);
  }
  const grupos = agrupar(livros, ['conteudo', 'tamanho'], biblioteca);
  const falam = caminho === 'pergunta' ? falamDe(livros, pergunta) : [], ids = new Set(falam.map(l => l.id));
  return falam.length ? [{ id: 'falam', rotulo: 'Falam da pergunta', livros: falam }, ...grupos.map(g => ({ ...g, livros: g.livros.filter(l => !ids.has(l.id)) })).filter(g => g.livros.length)] : grupos;
}

export function serveAoPedido(livro, pedido) {
  const { tema = '', tamanho = '', leitura = '' } = pedido || {}, e = medidasDe(livro).espessura;
  return (!tema || semAcento(livro.tema) === semAcento(tema)) && (!tamanho || (tamanho === 'fino' ? e <= FINO : e > GROSSO)) && (!leitura || (leitura === 'lido') === (livro.status === 'lido'));
}

/** Uma trilha possível com os livros da pessoa, para a tela vazia: até cinco do tema com mais autores datados e não lidos. */
export function trilhaSugerida(livros, biblioteca) {
  const temas = new Map();
  for (const l of livros) {
    const a = l.tema && l.status !== 'lido' && l.titulo && anoDoLivro(l, biblioteca);
    if (!a) continue;
    const c = semAcento(l.tema), t = temas.get(c) || temas.set(c, { tema: l.tema, autores: new Map() }).get(c);
    if (!t.autores.has(semAcento(a.autor))) t.autores.set(semAcento(a.autor), { livro: l, ano: a.ano });
  }
  const melhor = [...temas.values()].sort((a, b) => b.autores.size - a.autores.size)[0];
  if (!melhor || melhor.autores.size < 3) return null;
  const fila = [...melhor.autores.values()].sort((a, b) => a.ano - b.ano), n = Math.min(5, fila.length);
  return { tema: melhor.tema, livros: Array.from({ length: n }, (_, i) => fila[Math.round(i * (fila.length - 1) / (n - 1))].livro) };
}
