// O plano de arrumação: que livro vai em que prateleira, em que ordem. Contas em milímetros inteiros.
import { medidasDe } from './modelo.js';

/** Espaço livre acima do livro, para o dedo puxar pela lombada. */
export const LIVRE_EM_CIMA = 1;

// livro arredonda para cima e prateleira para baixo: o arredondamento nunca faz caber o que não cabe
const ACERTO = 1e-6;
const mmLivro = cm => Math.ceil(cm * 10 - ACERTO);
const mmMovel = cm => Math.max(0, Math.floor((Number(cm) || 0) * 10 + ACERTO));
const cm = mm => mm / 10;

/**
 * Preenche as prateleiras em sequência, móvel por móvel e de cima para baixo, na ordem recebida.
 * `folga` é a fração da largura que fica livre para livros novos.
 * Devolve {prateleiras:[{movelId, movelNome, indice, altura, largura, util, ocupado, livros:[id]}],
 * semLugar:[{id, motivo:'altura'|'espaco'}], deslocados:[id]}.
 */
export function planejar(livrosOrdenados, moveis, { folga = 0.1 } = {}) {
  const livre = Math.min(0.9, Math.max(0, Number(folga) || 0));
  const ps = (moveis || []).flatMap(m => (m.prateleiras || []).map((p, indice) => {
    const util = Math.floor(mmMovel(m.largura) * (1 - livre) + ACERTO);
    return { m, indice, alto: mmMovel(p.altura), util, resta: util, livros: [] };
  }));
  const itens = livrosOrdenados.map(l => {
    const m = medidasDe(l);
    return { id: l.id, alto: mmLivro(m.altura) + LIVRE_EM_CIMA * 10, grosso: mmLivro(m.espessura) };
  });
  const semLugar = [], deslocados = [];
  let vez = 0;

  /* Um livro alto sai da ordem para não desperdiçar a prateleira baixa. Uma fila deles é outro caso: se,
     no que viria a seguir, os altos passam da metade do espaço que resta, pular a prateleira estraga
     menos a ordem do que tirar um por um. */
  const vemFilaDeAltos = (p, n) => {
    let soma = 0, altos = 0, grossura = 0;
    for (let k = n; k < itens.length && soma < p.util; k++) {
      soma += itens[k].grosso;
      if (p.alto < itens[k].alto) { altos++; grossura += itens[k].grosso; }
    }
    return altos >= 3 && grossura * 2 > p.resta;
  };

  itens.forEach(({ id, alto, grosso }, n) => {
    const daAltura = p => p.alto >= alto, cabe = p => daAltura(p) && p.resta >= grosso;
    const guardar = p => { p.livros.push(id); p.resta -= grosso; };

    // segue a sequência: passa adiante as prateleiras sem largura para este livro e as baixas demais para a fila
    let i = vez;
    while (i < ps.length && !cabe(ps[i]) && (daAltura(ps[i]) ? ps[i].util >= grosso : vemFilaDeAltos(ps[i], n))) i++;
    if (i < ps.length && cabe(ps[i])) { vez = i; guardar(ps[i]); return; }

    /* A prateleira da vez não serve para este livro. Ele vai para a próxima que sirva ou, se não houver,
       para a mais perto entre as de trás. A vez não anda: os próximos continuam enchendo a mesma. */
    const outra = ps.slice(i + 1).find(cabe) || ps.slice(0, i).findLast(cabe);
    if (outra) { deslocados.push(id); guardar(outra); }
    else semLugar.push({ id, motivo: ps.length && !ps.some(daAltura) ? 'altura' : 'espaco' });
  });

  return {
    prateleiras: ps.map(p => ({
      movelId: p.m.id, movelNome: p.m.nome, indice: p.indice, altura: cm(p.alto), largura: Number(p.m.largura) || 0,
      util: cm(p.util), ocupado: cm(p.util - p.resta), livros: p.livros,
    })),
    semLugar, deslocados,
  };
}

/** O que falta para caber tudo, em cm. `alturaPedida` e `alturaDoEspaco` são a altura livre que o mais alto de cada caso pede. */
export function oQueFalta(plano, livros, { folga = 0.1 } = {}) {
  const porId = new Map(livros.map(l => [l.id, medidasDe(l)]));
  const soma = motivo => {
    const mm = plano.semLugar.filter(s => s.motivo === motivo).reduce((t, s) => t + mmLivro(porId.get(s.id).espessura), 0);
    return Math.ceil(mm / (1 - Math.min(0.9, Math.max(0, folga))) / 10 - ACERTO) || 0;
  };
  const maisAlto = motivo => {
    const altos = plano.semLugar.filter(s => s.motivo === motivo).map(s => porId.get(s.id).altura);
    return altos.length ? Math.ceil(Math.max(...altos) + LIVRE_EM_CIMA - ACERTO) : 0;
  };
  return { espaco: soma('espaco'), alturaDoEspaco: maisAlto('espaco'), altura: soma('altura'), alturaPedida: maisAlto('altura') };
}

/** O `local` de cada livro neste plano: Map de id para {movelId, prateleira, posicao}. */
export function locaisDoPlano(plano) {
  const locais = new Map();
  for (const p of plano.prateleiras) p.livros.forEach((id, posicao) => locais.set(id, { movelId: p.movelId, prateleira: p.indice, posicao }));
  return locais;
}

export const mesmoLocal = (a, b) => (a || b ? !!a && !!b && a.movelId === b.movelId && a.prateleira === b.prateleira && a.posicao === b.posicao : true);

/** "Sala, prateleira 2", ou '' quando o livro não tem lugar ou o móvel não existe mais. */
export function descreverLocal(local, moveis) {
  const m = local && (moveis || []).find(x => x.id === local.movelId);
  return m && m.prateleiras?.[local.prateleira] ? `${m.nome}, prateleira ${local.prateleira + 1}` : '';
}

/**
 * "Sala, prateleira 2, entre Caminho e Metanoia", para achar o livro com os olhos. '' sem lugar guardado.
 * Livro em leitura não serve de vizinho: ele está fora da prateleira.
 */
export function ondeEncontrar(livro, livros, moveis) {
  const lugar = descreverLocal(livro?.local, moveis);
  if (!lugar) return '';
  const { movelId, prateleira, posicao } = livro.local;
  const fila = livros.filter(l => l.id !== livro.id && l.titulo && l.status !== 'lendo' && l.local?.movelId === movelId && l.local.prateleira === prateleira).sort((a, b) => a.local.posicao - b.local.posicao);
  const antes = fila.filter(l => l.local.posicao < posicao).at(-1)?.titulo, depois = fila.find(l => l.local.posicao > posicao)?.titulo;
  return lugar + (antes && depois ? `, entre ${antes} e ${depois}` : antes ? `, depois de ${antes}` : depois ? `, antes de ${depois}` : '');
}
