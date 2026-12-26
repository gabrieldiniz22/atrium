// Cópia de segurança: planilha para abrir no Excel, arquivo completo para guardar e trazer de volta.
import * as D from './dados.js';
import { novoLivro, semAcento, STATUS, USOS, TEMAS_INICIAIS } from './modelo.js';
import { novaTrilha, lugarNasTrilhas, trilhasDeLista, trechosDe, nomeDoPasso, nomeDoTrecho, SITUACAO, NOME_PARA } from './trilhas.js';
import { novaNota } from './questoes.js';

const VERSAO = 3;   // a 1 guardava a trilha como dois campos do livro; a 3 traz os temas de perguntas
const textos = v => [...new Set((Array.isArray(v) ? v : []).filter(x => typeof x === 'string').map(x => x.trim()).filter(Boolean))];
const medida = v => (v != null && Number.isFinite(Number(v)) ? Number(v) : null);

/* ---------- biblioteca que vem de fora (arquivo ou planilha) ---------- */

/** Deixa só o que tem a forma certa. Campos que este módulo não conhece passam como vieram. */
export function limparBiblioteca(b) {
  const { _pendente, trilhas, ...resto } = b;
  const epocas = {};
  for (const [autor, ano] of Object.entries(b.epocas && typeof b.epocas === 'object' ? b.epocas : {})) if (Number.isFinite(ano)) epocas[autor] = ano;
  return {
    ...resto,
    nome: typeof b.nome === 'string' && b.nome.trim() ? b.nome.trim() : 'Minha biblioteca',
    temas: textos(b.temas), epocas,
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
  const moveis = new Map(D.biblioteca().moveis.map(m => [m.id, m.nome || 'Móvel sem nome'])), lugar = lugarNasTrilhas(D.trilhas());
  const colunas = [
    ['Título', l => l.titulo], ['Subtítulo', l => l.subtitulo], ['Autores', l => l.autores.join(', ')], ['Tema', l => l.tema],
    ['Status', l => STATUS[l.status]], ['Nota', l => l.avaliacao || null], ['Lido em', l => l.lidoEm], ['Na estante', l => (l.fora ? 'Não' : 'Sim')], ['Uso', l => USOS[l.uso]], ['Trilha', l => lugar.get(l.id)?.nome], ['Ordem na trilha', l => lugar.get(l.id)?.numero],
    // com o hífen depois do 978 o Excel mostra o número inteiro, em vez de 9,78857E+12
    ['ISBN', l => l.isbn && l.isbn.slice(0, 3) + '-' + l.isbn.slice(3)],
    ['Altura (cm)', l => l.altura], ['Largura (cm)', l => l.largura], ['Espessura (cm)', l => l.espessura], ['Cor', l => l.cor],
    ['Editora', l => l.editora], ['Ano', l => l.ano], ['Páginas', l => l.paginas],
    ['Local', l => l.local && `${moveis.get(l.local.movelId) || 'Móvel removido'}, prateleira ${l.local.prateleira + 1}`],
    ['Notas', l => l.notas],
  ];
  return emCSV(colunas, livros);
}

const emCSV = (colunas, itens) => '\ufeff' + [colunas.map(c => c[0]), ...itens.map(l => colunas.map(c => c[1](l)))].map(l => l.map(celula).join(';')).join('\r\n') + '\r\n';

/** As trilhas em planilha, uma linha por passo. */
export function exportarTrilhasCSV(trilhas, livros) {
  const porId = new Map(livros.map(l => [l.id, l])), livro = x => porId.get(x.p.livroId);
  const linhas = trilhas.flatMap(t => trechosDe(t).flatMap((tr, i, todos) => tr.passos.map(p => ({ t, p, trecho: todos.length > 1 ? nomeDoTrecho(tr, i) : tr.nome, n: t.passos.indexOf(p) + 1 }))));
  return emCSV([
    ['Trilha', x => x.t.nome], ['Pergunta', x => x.t.pergunta], ['Trecho', x => x.trecho], ['Passo', x => x.n],
    ['Livro', x => nomeDoPasso(x.p, livro(x))], ['Autor', x => livro(x)?.autores.join(', ') || x.p.autor], ['Parte', x => x.p.parte],
    ['Para quê', x => NOME_PARA[x.p.para]], ['Situação', x => SITUACAO[x.p.estado]], ['Começo', x => x.p.inicio], ['Fim', x => x.p.fim], ['Nota', x => x.p.nota],
  ], linhas);
}

/* ---------- JSON ---------- */

/** Tudo da biblioteca em um arquivo. A chave e o endereço da planilha ficam de fora. */
export const exportarJSON = () => JSON.stringify({ app: 'estante', versao: VERSAO, exportadoEm: new Date().toISOString(), biblioteca: D.biblioteca(), livros: D.leituras(), trilhas: D.trilhas(), questoes: D.questoes() }, null, 1);

function conferir(texto) {
  let a;
  try { a = JSON.parse(String(texto).replace(/^\ufeff/, '')); } catch { throw new Error('Este arquivo não é uma cópia do Atrium. Escolha o arquivo .json que o app salvou.'); }
  if (a?.app !== 'estante' || !Array.isArray(a.livros)) throw new Error('Este arquivo não é uma cópia do Atrium. Escolha o arquivo .json que o app salvou.');
  if (!(a.versao <= VERSAO)) throw new Error('Esta cópia foi feita por uma versão mais nova do Atrium. Feche e abra o app com internet para atualizar, e tente de novo.');
  if (a.livros.some(l => !l || typeof l !== 'object' || Array.isArray(l))) throw new Error('O arquivo está danificado: há livros que não dá para ler. Nada foi mudado.');
  return a;
}

/**
 * Junta uma cópia com o que está no aparelho. Livro que falta entra; livro que existe só muda se a cópia for mais nova.
 * Livro com outro id e ISBN que já estava na estante não entra. Devolve {novos, atualizados, iguais, repetidos, trilhas, temas}.
 * Arquivo inválido lança um erro com a mensagem para a pessoa, antes de mexer em qualquer coisa.
 */
export async function importarJSON(texto) {
  const a = conferir(texto);
  const atuais = D.leituras();
  const porId = new Map(atuais.map(l => [l.id, l]));
  const assinatura = l => l.isbn || semAcento(l.titulo + '|' + l.autores.join('|'));
  const jaTem = new Set(atuais.map(assinatura));
  const conta = { novos: 0, atualizados: 0, iguais: 0, repetidos: 0, trilhas: 0, temas: 0 };
  const doMesmo = new Map(atuais.map(l => [assinatura(l), l.id])), religar = new Map(), antigos = [];   // id na cópia para id daqui
  const entram = new Map();
  for (const cru of a.livros) {
    const l = novoLivro(cru), meu = porId.get(l.id);
    if (l.apagado || entram.has(l.id)) continue;
    if (cru.trilha) antigos.push({ trilha: String(cru.trilha), trilhaOrdem: Number(cru.trilhaOrdem) || undefined, de: l });
    if (meu) { if (l.alteradoEm > meu.alteradoEm) { conta.atualizados++; entram.set(l.id, l); } else conta.iguais++; }
    // sem id não há como saber se é o mesmo livro, então título e autor também contam
    else if ((l.isbn || !cru.id) && jaTem.has(assinatura(l))) { conta.repetidos++; religar.set(l.id, doMesmo.get(assinatura(l)) || ''); }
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

  const minhas = new Map([...D.trilhas(), ...D.questoes()].map(t => [t.id, t])), religado = x => (religar.get(x.livroId) ? { ...x, livroId: religar.get(x.livroId) } : x);
  const maisNovos = (lista, fazer) => (Array.isArray(lista) ? lista : []).filter(t => t && typeof t === 'object' && !Array.isArray(t)).map(fazer).filter(t => !t.apagado && !(minhas.get(t.id)?.alteradoEm >= t.alteradoEm));
  const trazidas = maisNovos(a.trilhas, novaTrilha).map(t => ({ ...t, passos: t.passos.map(religado) }));
  const temas = maisNovos(a.questoes, novaNota).map(n => ({ ...n, perguntas: n.perguntas.map(p => ({ ...p, bases: p.bases.map(religado) })) }));
  // cópia da versão 1: a trilha era um nome e um número no livro
  const deAntes = trilhasDeLista(antigos.map(i => ({ ...i, livro: D.livro(religar.get(i.de.id) || i.de.id) })), D.trilhas());
  conta.trilhas = trazidas.length + deAntes.length;
  conta.temas = temas.length;
  if (conta.trilhas || conta.temas) await D.salvarVarios([...trazidas, ...deAntes, ...temas]);
  return conta;
}
