// Cópia de segurança: planilha para abrir no Excel, arquivo completo para guardar e trazer de volta.
import * as D from './dados.js';
import { novoLivro, semAcento, STATUS, USOS, TEMAS_INICIAIS } from './modelo.js';

const VERSAO = 1;
const textos = v => [...new Set((Array.isArray(v) ? v : []).filter(x => typeof x === 'string').map(x => x.trim()).filter(Boolean))];
const medida = v => (v != null && Number.isFinite(Number(v)) ? Number(v) : null);

/* ---------- biblioteca que vem de fora (arquivo ou planilha) ---------- */

/** Deixa só o que tem a forma certa. Campos que este módulo não conhece passam como vieram. */
export function limparBiblioteca(b) {
  const { _pendente, ...resto } = b;
  const epocas = {};
  for (const [autor, ano] of Object.entries(b.epocas && typeof b.epocas === 'object' ? b.epocas : {})) if (Number.isFinite(ano)) epocas[autor] = ano;
  return {
    ...resto,
    nome: typeof b.nome === 'string' && b.nome.trim() ? b.nome.trim() : 'Minha biblioteca',
    temas: textos(b.temas), trilhas: textos(b.trilhas), epocas,
    moveis: (Array.isArray(b.moveis) ? b.moveis : []).filter(m => m && typeof m === 'object' && m.id).map(m => ({
      ...m, id: String(m.id), nome: String(m.nome ?? ''), largura: medida(m.largura),
      prateleiras: (Array.isArray(m.prateleiras) ? m.prateleiras : []).filter(p => p && typeof p === 'object').map(p => ({ ...p, altura: medida(p.altura) })),
    })),
  };
}

/**
 * Junta duas bibliotecas sem perder nada: `principal` manda na ordem e no nome, e recebe no fim o que só `outra` tem.
 * Tema de fábrica que nenhum livro de `outra` usa não volta, porque a pessoa pode ter apagado de propósito.
 */
export function unirBibliotecas(principal, outra, livrosDaOutra = []) {
  const usados = new Set(livrosDaOutra.map(l => l.tema));
  const soma = (a, b) => [...a, ...b.filter(x => !a.includes(x))];
  const moveis = new Set(principal.moveis.map(m => m.id));
  return {
    ...principal,
    temas: soma(principal.temas, outra.temas.filter(t => !TEMAS_INICIAIS.includes(t) || usados.has(t))),
    trilhas: soma(principal.trilhas, outra.trilhas),
    moveis: [...principal.moveis, ...outra.moveis.filter(m => !moveis.has(m.id))],
    epocas: { ...outra.epocas, ...principal.epocas },
  };
}

/* ---------- CSV ---------- */

// Texto que começa assim viraria fórmula ao abrir a planilha; o apóstrofo o mantém como texto.
const seguro = v => (/^[=+\-@\t\r\n]/.test(v) ? "'" + v : v);
const celula = v => {
  const s = v == null ? '' : typeof v === 'number' ? String(v).replace('.', ',') : seguro(String(v));
  return /[;"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

/** Planilha com ponto e vírgula, vírgula decimal e BOM: é o que o Excel em português abre certo. */
export function exportarCSV(livros) {
  const moveis = new Map(D.biblioteca().moveis.map(m => [m.id, m.nome || 'Móvel sem nome']));
  const colunas = [
    ['Título', l => l.titulo], ['Subtítulo', l => l.subtitulo], ['Autores', l => l.autores.join(', ')], ['Tema', l => l.tema],
    ['Status', l => STATUS[l.status]], ['Uso', l => USOS[l.uso]], ['Trilha', l => l.trilha], ['Ordem na trilha', l => l.trilhaOrdem],
    // com o hífen depois do 978 o Excel mostra o número inteiro, em vez de 9,78857E+12
    ['ISBN', l => l.isbn && l.isbn.slice(0, 3) + '-' + l.isbn.slice(3)],
    ['Altura (cm)', l => l.altura], ['Largura (cm)', l => l.largura], ['Espessura (cm)', l => l.espessura], ['Cor', l => l.cor],
    ['Editora', l => l.editora], ['Ano', l => l.ano], ['Páginas', l => l.paginas],
    ['Local', l => l.local && `${moveis.get(l.local.movelId) || 'Móvel removido'}, prateleira ${l.local.prateleira + 1}`],
    ['Notas', l => l.notas],
  ];
  return '\ufeff' + [colunas.map(c => c[0]), ...livros.map(l => colunas.map(c => c[1](l)))].map(l => l.map(celula).join(';')).join('\r\n') + '\r\n';
}

/* ---------- JSON ---------- */

/** Tudo da biblioteca em um arquivo. A chave e o endereço da planilha ficam de fora. */
export const exportarJSON = () => JSON.stringify({ app: 'estante', versao: VERSAO, exportadoEm: new Date().toISOString(), biblioteca: D.biblioteca(), livros: D.livros() }, null, 1);

function conferir(texto) {
  let a;
  try { a = JSON.parse(String(texto).replace(/^\ufeff/, '')); } catch { throw new Error('Este arquivo não é uma cópia da Estante. Escolha o arquivo .json que o app salvou.'); }
  if (a?.app !== 'estante' || !Array.isArray(a.livros)) throw new Error('Este arquivo não é uma cópia da Estante. Escolha o arquivo .json que o app salvou.');
  if (!(a.versao <= VERSAO)) throw new Error('Esta cópia foi feita por uma versão mais nova da Estante. Feche e abra o app com internet para atualizar, e tente de novo.');
  if (a.livros.some(l => !l || typeof l !== 'object' || Array.isArray(l))) throw new Error('O arquivo está danificado: há livros que não dá para ler. Nada foi mudado.');
  return a;
}

/**
 * Junta uma cópia com o que está no aparelho. Livro que falta entra; livro que existe só muda se a cópia for mais nova.
 * Livro com outro id e ISBN que já estava na estante não entra. Devolve {novos, atualizados, iguais, repetidos}.
 * Arquivo inválido lança um erro com a mensagem para a pessoa, antes de mexer em qualquer coisa.
 */
export async function importarJSON(texto) {
  const a = conferir(texto);
  const atuais = D.livros();
  const porId = new Map(atuais.map(l => [l.id, l]));
  const assinatura = l => l.isbn || semAcento(l.titulo + '|' + l.autores.join('|'));
  const jaTem = new Set(atuais.map(assinatura));
  const conta = { novos: 0, atualizados: 0, iguais: 0, repetidos: 0 };
  const entram = new Map();
  for (const cru of a.livros) {
    const l = novoLivro(cru), meu = porId.get(l.id);
    if (l.apagado || entram.has(l.id)) continue;
    if (meu) { if (l.alteradoEm > meu.alteradoEm) { conta.atualizados++; entram.set(l.id, l); } else conta.iguais++; }
    // sem id não há como saber se é o mesmo livro, então título e autor também contam
    else if ((l.isbn || !cru.id) && jaTem.has(assinatura(l))) conta.repetidos++;
    else { conta.novos++; entram.set(l.id, l); if (!cru.id) jaTem.add(assinatura(l)); }
  }

  if (a.biblioteca && typeof a.biblioteca === 'object') {
    const minha = D.biblioteca(), dela = limparBiblioteca(a.biblioteca);
    // biblioteca nunca mexida neste aparelho: a da cópia vale inteira, com a ordem dos temas
    const fica = minha.alteradoEm ? unirBibliotecas(minha, dela, [...entram.values()]) : unirBibliotecas(dela, minha, atuais);
    const { id, alteradoEm, ...campos } = fica;
    if (Object.keys(campos).some(c => JSON.stringify(campos[c]) !== JSON.stringify(minha[c]))) await D.salvarBiblioteca(campos);
  }
  // salvarVarios, e não mesclar: assim o que entrou também sobe para a planilha
  if (entram.size) await D.salvarVarios([...entram.values()]);
  return conta;
}
