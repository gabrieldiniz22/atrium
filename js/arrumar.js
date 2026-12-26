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
  const semLugar = [], deslocados = [];
  let vez = 0;

  for (const livro of livrosOrdenados) {
    const medidas = medidasDe(livro);
    const alto = mmLivro(medidas.altura) + LIVRE_EM_CIMA * 10, grosso = mmLivro(medidas.espessura);
    const daAltura = p => p.alto >= alto, comporta = p => daAltura(p) && p.util >= grosso, cabe = p => daAltura(p) && p.resta >= grosso;
    const guardar = p => { p.livros.push(livro.id); p.resta -= grosso; };

    // segue a sequência: passa adiante só as prateleiras que já não têm largura para este livro
    let i = vez;
    while (i < ps.length && comporta(ps[i]) && !cabe(ps[i])) i++;
    if (i < ps.length && cabe(ps[i])) { vez = i; guardar(ps[i]); continue; }

    /* A prateleira da vez não serve para este livro. Ele procura outra, primeiro adiante e depois
       atrás, e a vez não anda: os próximos livros continuam enchendo a mesma prateleira. */
    const outra = i < ps.length ? ps.slice(i + 1).find(cabe) || ps.slice(0, i).find(cabe) : null;
    if (outra) { deslocados.push(livro.id); guardar(outra); }
    else semLugar.push({ id: livro.id, motivo: ps.length && !ps.some(daAltura) ? 'altura' : 'espaco' });
  }

  return {
    prateleiras: ps.map(p => ({
      movelId: p.m.id, movelNome: p.m.nome, indice: p.indice, altura: cm(p.alto), largura: Number(p.m.largura) || 0,
      util: cm(p.util), ocupado: cm(p.util - p.resta), livros: p.livros,
    })),
    semLugar, deslocados,
  };
}

/** O que falta para caber tudo, em cm: largura de prateleira por falta de espaço e por altura, e a altura pedida. */
export function oQueFalta(plano, livros, { folga = 0.1 } = {}) {
  const porId = new Map(livros.map(l => [l.id, medidasDe(l)]));
  const soma = motivo => {
    const mm = plano.semLugar.filter(s => s.motivo === motivo).reduce((t, s) => t + mmLivro(porId.get(s.id).espessura), 0);
    return Math.ceil(mm / (1 - Math.min(0.9, Math.max(0, folga))) / 10 - ACERTO) || 0;
  };
  const altos = plano.semLugar.filter(s => s.motivo === 'altura').map(s => porId.get(s.id).altura);
  return { espaco: soma('espaco'), altura: soma('altura'), alturaPedida: altos.length ? Math.ceil(Math.max(...altos) + LIVRE_EM_CIMA - ACERTO) : 0 };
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
