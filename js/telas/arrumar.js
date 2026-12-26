// Arrumar: os móveis da pessoa, a ordem e o plano de que livro vai em qual prateleira.
import { livros, trilhas, biblioteca, salvarBiblioteca, salvarVarios, preferencia, salvarPreferencia, aoMudar } from '../dados.js';
import { medidasDe, novoId } from '../modelo.js';
import { ordenar } from '../ordenar.js';
import { planejar, oQueFalta, locaisDoPlano, mesmoLocal, descreverLocal } from '../arrumar.js';
import { h, icone, aviso, abrirFolha, confirmar, campo } from '../ui.js';
import { campoDeOrdem, escolha, ORDEM_INICIAL, numero, quantos, nomeDoLivro } from './estante.js';
import { abrirFicha } from './ficha.js';
import { abrirCompletar } from './completar.js';

const FOLGAS = [{ id: '0', nome: 'nada' }, { id: '0.1', nome: '10%' }, { id: '0.2', nome: '20%' }];
const nLivros = n => quantos(n, 'livro', 'livros');
const cm = n => numero(n) + '\u00a0cm';
const comprimento = n => (n >= 200 ? numero(n / 100) + '\u00a0metros' : cm(n));
const autorDe = l => l.autores?.[0] || '';
const lerNumero = v => { const s = String(v).trim(), n = Number((/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) ? s.replace(/\./g, '') : s).replace(',', '.')); return n > 0 && n < 2000 ? n : null; };
const medidaIncerta = l => { const e = medidasDe(l).estimadas; return e.includes('altura') || e.includes('espessura'); };
const corDe = l => (l.cor ? { '--cor': l.cor } : {});

/** Troca o conteúdo de um elemento sem perder o foco de quem navega por teclado. */
function trocar(el, ...filhos) {
  const chave = el.contains(document.activeElement) && document.activeElement.dataset.foco;
  el.replaceChildren(...filhos.flat(Infinity).filter(Boolean));
  if (chave) el.querySelector(`[data-foco="${CSS.escape(chave)}"]`)?.focus({ preventScroll: true });
}

export function montar(el) {
  let ordem = preferencia('arrumar.ordem') || preferencia('estante.ordem', ORDEM_INICIAL);
  let folga = Number(preferencia('arrumar.folga', 0.1));
  let bib = biblioteca(), todos = [], plano = null;
  const abertas = new Set();

  const areaMoveis = h('div', { class: 'ar-area' });
  const areaPlano = h('div', { class: 'ar-area' });
  const passo = (n, titulo, ...resto) => h('section', { class: 'secao ar-passo' }, h('h2', {}, `${n}. ${titulo}`), ...resto);
  el.append(
    h('header', {}, h('h1', {}, 'Arrumar')),
    passo(1, 'Seus móveis', areaMoveis),
    passo(2, 'A ordem dos livros',
      campoDeOrdem(ordem, nova => { ordem = nova; salvarPreferencia('arrumar.ordem', ordem); desenharPlano(); }, { dizer: true }),
      h('p', { class: 'es-frase es-filtro' }, 'Deixar ', escolha('Espaço livre para livros novos', FOLGAS, String(folga), v => {
        folga = Number(v); salvarPreferencia('arrumar.folga', folga); desenharPlano();
      }), ' de cada prateleira para livros novos')),
    passo(3, 'O plano', areaPlano));

  /* ---------- 1. móveis ---------- */

  function resumoDoMovel(m) {
    const alturas = m.prateleiras.map(p => p.altura), menor = Math.min(...alturas), maior = Math.max(...alturas);
    return `${quantos(alturas.length, 'prateleira', 'prateleiras')} ${menor === maior ? `de ${cm(menor)}` : `de ${numero(menor)} a ${cm(maior)}`}, ${cm(m.largura)} de largura`;
  }

  function desenharMoveis() {
    const mover = (i, para) => {
      const lista = [...bib.moveis]; lista.splice(para, 0, ...lista.splice(i, 1));
      salvarBiblioteca({ moveis: lista });
    };
    const ms = bib.moveis;
    trocar(areaMoveis,
      ms.length > 0 && h('ul', { class: 'ar-moveis' }, ms.map((m, i) => h('li', {},
        h('div', {}, h('strong', {}, m.nome), h('small', {}, resumoDoMovel(m))),
        ms.length > 1 && h('button', { type: 'button', class: 'so-icone', disabled: i === 0, 'aria-label': `Pôr ${m.nome} antes`, 'data-foco': m.id + 'sobe', onclick: () => mover(i, i - 1) }, icone('sobe', 20)),
        ms.length > 1 && h('button', { type: 'button', class: 'so-icone', disabled: i === ms.length - 1, 'aria-label': `Pôr ${m.nome} depois`, 'data-foco': m.id + 'desce', onclick: () => mover(i, i + 1) }, icone('desce', 20)),
        h('button', { type: 'button', 'aria-label': 'Editar ' + m.nome, 'data-foco': m.id + 'editar', onclick: () => editarMovel(m) }, 'Editar')))),
      !ms.length && h('p', {}, 'Meça suas estantes: a largura por dentro e a altura livre de cada prateleira. Com isso o app diz onde vai cada livro.'),
      h('div', { class: 'acoes' }, h('button', { type: 'button', class: ms.length ? '' : 'principal', 'data-foco': 'novo', onclick: () => editarMovel(null) }, icone('mais', 20), 'Adicionar móvel')));
  }

  function editarMovel(m) {
    let alturas = m ? m.prateleiras.map(p => numero(p.altura)) : Array(5).fill('30');
    const entrada = (props) => h('input', { inputmode: 'decimal', autocomplete: 'off', ...props });
    const nome = h('input', { value: m?.nome || '', autocomplete: 'off', placeholder: 'Estante da sala' });
    const largura = entrada({ value: m ? numero(m.largura) : '', placeholder: '80' });
    // o atalho: a quantidade põe ou tira prateleiras do fim, a altura vale para todas
    const quantas = entrada({ value: String(alturas.length), inputmode: 'numeric', 'aria-label': 'Quantas prateleiras', oninput: () => {
      const q = Number(quantas.value);
      if (!Number.isInteger(q) || q < 1 || q > 30) return;
      alturas = Array.from({ length: q }, (_, i) => alturas[i] ?? (cada.value || '30')); desenharAlturas();
    } });
    const cada = entrada({ value: alturas[0], 'aria-label': 'Altura de cada uma, em cm', oninput: () => {
      if (lerNumero(cada.value)) { alturas = alturas.map(() => cada.value); desenharAlturas(); }
    } });
    const lista = h('ol', { class: 'ar-alturas' });
    const erro = h('p', { class: 'ar-erro', role: 'alert' });

    const desenharAlturas = () => trocar(lista, alturas.map((a, i) => h('li', {},
      h('span', {}, `Prateleira ${i + 1}`),
      entrada({ value: a, 'aria-label': `Altura da prateleira ${i + 1}, em cm`, 'data-foco': 'a' + i, oninput: e => { alturas[i] = e.target.value; } }), h('span', {}, 'cm'),
      h('button', { type: 'button', class: 'so-icone', 'aria-label': `Tirar a prateleira ${i + 1}`, disabled: alturas.length === 1, 'data-foco': 't' + i, onclick: () => { alturas.splice(i, 1); quantas.value = alturas.length; desenharAlturas(); } }, icone('fechar', 20)))));
    desenharAlturas();
    const retrato = () => JSON.stringify([nome.value.trim(), largura.value.trim(), alturas]), inicial = retrato();
    const falhou = (texto, controle) => { erro.textContent = texto; controle?.focus(); controle?.select?.(); };
    const guardar = async e => {
      e?.preventDefault();
      const l = lerNumero(largura.value), as = alturas.map(lerNumero), i = as.indexOf(null);
      if (!nome.value.trim()) return falhou('Dê um nome ao móvel.', nome);
      if (!l) return falhou('Informe a largura em centímetros, como 80 ou 78,5.', largura);
      if (i >= 0) return falhou(`Informe a altura da prateleira ${i + 1}.`, lista.querySelectorAll('input')[i]);
      const novo = { id: m?.id || novoId(), nome: nome.value.trim(), largura: l, prateleiras: as.map((altura, k) => ({ ...(m?.prateleiras[k] || {}), altura })) };
      const atuais = biblioteca().moveis;
      await salvarBiblioteca({ moveis: m ? atuais.map(x => (x.id === m.id ? novo : x)) : [...atuais, novo] });
      f.fechar();
    };
    const f = abrirFolha(m ? 'Editar móvel' : 'Novo móvel', h('form', { class: 'ar-form', novalidate: true, onsubmit: guardar },
      campo('Nome', nome),
      campo('Largura por dentro, em cm', largura, 'De lado a lado, só o espaço onde cabem livros.'),
      h('fieldset', {}, h('legend', {}, 'Prateleiras, de cima para baixo'),
        h('div', { class: 'ar-atalho' }, quantas, h('span', {}, 'prateleiras de'), cada, h('span', {}, 'cm')),
        h('small', {}, 'Meça a altura livre, de uma tábua até a de cima. Depois ajuste as que forem diferentes.'),
        lista,
        h('button', { type: 'button', class: 'simples', onclick: () => { alturas.push(alturas.at(-1) || '30'); quantas.value = alturas.length; desenharAlturas(); lista.lastChild.querySelector('input').focus(); } }, 'Mais uma prateleira')),
      erro,
      h('div', { class: 'acoes' }, h('button', { type: 'submit', class: 'principal' }, 'Guardar móvel'),
        m && h('button', { type: 'button', class: 'simples perigo', onclick: () => { f.fechar(); apagarMovel(m); } }, 'Apagar móvel'))), { mudou: () => retrato() !== inicial });
    if (!m) nome.focus();
  }

  async function apagarMovel(m) {
    const nele = livros().filter(l => l.local?.movelId === m.id);
    const texto = nele.length ? `O plano guardado põe ${nLivros(nele.length)} neste móvel. Eles continuam na estante, mas ficam sem lugar.` : 'Nenhum livro está guardado neste móvel.';
    if (!await confirmar(`Apagar ${m.nome}?`, texto, 'Apagar móvel')) return;
    const antes = biblioteca().moveis;
    await salvarBiblioteca({ moveis: antes.filter(x => x.id !== m.id) });
    if (nele.length) await salvarVarios(nele.map(l => ({ id: l.id, local: null })));
    aviso(`${m.nome} foi apagado.`, { acao: { texto: 'Desfazer', fn: async () => {
      const agora = biblioteca().moveis, lugar = antes.findIndex(x => x.id === m.id);
      await salvarBiblioteca({ moveis: [...agora.slice(0, lugar), m, ...agora.slice(lugar)] });
      if (nele.length) await salvarVarios(nele.map(l => ({ id: l.id, local: l.local })));
    } } });
  }

  /* ---------- 3. plano ---------- */

  function desenharPlano() {
    plano = null;
    const temPrateleira = bib.moveis.some(m => m.prateleiras.length);
    if (!temPrateleira || !todos.length) {
      trocar(areaPlano, h('p', {}, temPrateleira ? 'Ainda não há livros para arrumar.' : 'Adicione um móvel para ver o plano.'),
        temPrateleira && h('div', { class: 'acoes' }, h('a', { class: 'botao', href: '#adicionar' }, 'Adicionar livros')));
      return;
    }
    const naOrdem = ordenar(todos, ordem, { ...bib, trilhas: trilhas() }), porId = new Map(todos.map(l => [l.id, l]));
    plano = planejar(naOrdem, bib.moveis, { folga });
    const locais = locaisDoPlano(plano);
    const usadas = plano.prateleiras.filter(p => p.livros.length).length;
    trocar(areaPlano,
      h('p', { class: 'ar-total' }, `${nLivros(locais.size)} em ${usadas} de ${quantos(plano.prateleiras.length, 'prateleira', 'prateleiras')}.`),
      h('div', { class: 'ar-avisos' }, avisosDoPlano(naOrdem, porId, locais)),
      acoesDoPlano(locais),
      h('div', { class: 'ar-desenhos' }, bib.moveis.filter(m => m.prateleiras.length).map(m => desenharMovel(m, porId))));
  }

  /** Um aviso com a lista dos livros a que ele se refere. */
  function avisoComLista(chave, texto, ls, detalhe) {
    const corpo = h('ul', { class: 'ar-lista' });
    const encher = () => { if (!corpo.childNodes.length) corpo.append(...ls.map(l => h('li', {}, linkDoLivro(l), detalhe?.(l) && h('small', {}, detalhe(l))))); };
    const d = h('details', { class: 'ar-aviso', ontoggle: () => { d.open ? (encher(), abertas.add(chave)) : abertas.delete(chave); } },
      h('summary', { 'data-foco': chave }, texto), corpo);
    if (abertas.has(chave)) { encher(); d.open = true; }
    return d;
  }
  const linkDoLivro = l => h('button', { type: 'button', class: 'es-abre', onclick: () => Promise.resolve(abrirFicha(l.id)).catch(e => console.error(e)) }, nomeDoLivro(l));

  function avisosDoPlano(naOrdem, porId, locais) {
    const falta = oQueFalta(plano, naOrdem, { folga });
    const sem = motivo => plano.semLugar.filter(s => s.motivo === motivo).map(s => porId.get(s.id));
    const semEspaco = sem('espaco'), altos = sem('altura'), deslocados = plano.deslocados.map(id => porId.get(id)), incertos = naOrdem.filter(medidaIncerta);
    const medida = l => { const m = medidasDe(l); return `${numero(m.altura)} × ${numero(m.espessura)} cm`; };
    const um = (n, a, b) => (n === 1 ? a : b);
    return [
      semEspaco.length && avisoComLista('espaco', `${nLivros(semEspaco.length)} ${um(semEspaco.length, 'não coube', 'não couberam')}: faltam ${comprimento(falta.espaco)} de prateleira. O mais alto pede ${cm(falta.alturaDoEspaco)} de altura livre.`, semEspaco, medida),
      altos.length && avisoComLista('altura', `${nLivros(altos.length)} ${um(altos.length, 'é mais alto', 'são mais altos')} que todas as suas prateleiras: faltam ${comprimento(falta.altura)} de prateleira com ${cm(falta.alturaPedida)} de altura livre.`, altos, medida),
      deslocados.length && avisoComLista('deslocados', `${nLivros(deslocados.length)} ${um(deslocados.length, 'ficou', 'ficaram')} fora da ordem, onde a altura e o espaço permitiram.`, deslocados, l => descreverLocal(locais.get(l.id), bib.moveis)),
      incertos.length && avisoComLista('incertos', `${nLivros(incertos.length)} ${um(incertos.length, 'entrou', 'entraram')} com medida estimada. Meça ${um(incertos.length, 'esse livro', 'esses livros')} para o plano ficar certo.`, incertos, l => medida(l) + ' (estimada)'),
      incertos.some(l => !(l.altura > 0)) && h('div', { class: 'acoes' }, h('button', { type: 'button', 'data-foco': 'completar', onclick: () => abrirCompletar(incertos.map(l => l.id)) }, 'Completar medidas')),
    ].filter(Boolean);
  }

  function acoesDoPlano(locais) {
    const guardado = todos.some(l => l.local), mudam = todos.filter(l => !mesmoLocal(l.local, locais.get(l.id) || null));
    const novos = mudam.filter(l => !l.local).length, outros = mudam.length - novos;
    const situacao = !guardado ? 'Este plano ainda não foi guardado.'
      : !mudam.length ? 'Este é o plano guardado.'
        : novos ? `O plano guardado ficou velho: ${nLivros(novos)} sem lugar${outros ? ` e ${numero(outros)} que ${outros === 1 ? 'muda' : 'mudam'} de posição` : ''}.`
          : `O plano guardado é outro: ${nLivros(outros)} ${outros === 1 ? 'muda' : 'mudam'} de posição.`;
    return h('div', { class: 'ar-guardar' }, h('p', { role: 'status' }, situacao),
      h('div', { class: 'acoes' },
        mudam.length > 0 && h('button', { type: 'button', class: 'principal', 'data-foco': 'guardar', onclick: () => guardarPlano(mudam, locais) }, 'Guardar este plano'),
        guardado && h('button', { type: 'button', class: mudam.length ? '' : 'principal', 'data-foco': 'executar', onclick: executar }, mudam.length ? 'Arrumar pelo plano guardado' : 'Arrumar os livros agora')));
  }

  async function guardarPlano(mudam, locais) {
    const antes = mudam.map(l => ({ id: l.id, local: l.local }));
    await salvarVarios(mudam.map(l => ({ id: l.id, local: locais.get(l.id) || null })));
    aviso(`Plano guardado para ${nLivros(locais.size)}.`, { acao: { texto: 'Desfazer', fn: () => salvarVarios(antes) } });
  }

  function desenharMovel(m, porId) {
    return h('figure', { class: 'ar-movel', style: { '--largura': m.largura } },
      h('figcaption', {}, h('h3', {}, m.nome)),
      h('div', { class: 'ar-corpo' }, plano.prateleiras.filter(p => p.movelId === m.id).map(p => desenharPrateleira(m, p, porId))));
  }

  function desenharPrateleira(m, p, porId) {
    const chave = p.movelId + '/' + p.indice, ls = p.livros.map(id => porId.get(id));
    const vao = h('div', { class: 'ar-vao', 'aria-hidden': 'true', style: { '--altura': p.altura } },
      ls.map(l => { const x = medidasDe(l); return h('i', { class: l.cor ? '' : 'es-crua', style: { ...corDe(l), '--l': x.espessura, '--a': x.altura } }); }),
      p.util < p.largura && h('b', { style: { '--l': p.largura - p.util } }));
    const rotulo = [h('span', {}, `Prateleira ${p.indice + 1}`), h('span', { class: 'numero' }, ls.length ? `${nLivros(ls.length)}, ${numero(p.ocupado)} de ${cm(p.largura)}` : 'vazia')];
    if (!ls.length) return h('div', { class: 'ar-prateleira' }, vao, h('div', { class: 'ar-tabua' }, rotulo));
    const corpo = h('ol', { class: 'ar-sequencia' });
    const encher = () => { if (!corpo.childNodes.length) corpo.append(...ls.map(l => h('li', {}, linkDoLivro(l), autorDe(l) && h('small', {}, autorDe(l))))); };
    const d = h('details', { class: 'ar-prateleira', ontoggle: () => { d.open ? (encher(), abertas.add(chave)) : abertas.delete(chave); } },
      h('summary', { 'data-foco': chave }, vao, h('span', { class: 'ar-tabua' }, rotulo)), corpo);
    if (abertas.has(chave)) { encher(); d.open = true; }
    return d;
  }

  /* ---------- arrumar de verdade, em pé na frente da estante ---------- */

  function executar() {
    const porPrateleira = new Map();
    for (const l of todos) if (descreverLocal(l.local, bib.moveis)) {
      const c = l.local.movelId + '/' + l.local.prateleira;
      porPrateleira.has(c) ? porPrateleira.get(c).push(l) : porPrateleira.set(c, [l]);
    }
    const etapas = bib.moveis.flatMap(m => m.prateleiras.map((_, i) => ({ chave: m.id + '/' + i, nome: `${m.nome}, prateleira ${i + 1}` })))
      .filter(e => porPrateleira.has(e.chave))
      .map(e => ({ ...e, livros: porPrateleira.get(e.chave).sort((a, b) => a.local.posicao - b.local.posicao) }));
    if (!etapas.length) return aviso('Guarde o plano de novo: as prateleiras dele não existem mais.');

    // vale o que foi marcado nesta mesma prateleira; se o plano mudou o livro de lugar, a marca cai
    let feitos = preferencia('arrumar.feitos', {});
    const pronto = (e, l) => feitos[l.id] === e.chave;
    const faltam = e => e.livros.filter(l => !pronto(e, l)).length;
    let n = Math.max(0, etapas.findIndex(faltam)), trava = null;
    const corpo = h('div', { class: 'ar-execucao-corpo' });
    const f = abrirFolha(etapas[n].nome, corpo, { aoFechar: () => trava?.release?.().catch(() => {}) });
    f.el.classList.add('ar-execucao');
    const titulo = f.el.querySelector('h2');
    // a tela fica acesa enquanto as mãos estão nos livros
    navigator.wakeLock?.request('screen').then(t => { trava = t; if (!f.el.open) t.release(); }).catch(() => {});

    const ir = i => { n = i; mostrar(); f.el.querySelector('.folha-corpo').scrollTop = 0; titulo.tabIndex = -1; titulo.focus(); };
    const mostrar = () => {
      const e = etapas[n], total = etapas.reduce((t, x) => t + x.livros.length, 0);
      const situacao = h('p', { role: 'status' }), geral = h('small', { class: 'numero' }), avancar = h('button', { type: 'button' });
      const contar = () => {
        const f1 = faltam(e), resta = etapas.reduce((t, x) => t + faltam(x), 0);
        situacao.textContent = f1 ? `Faltam ${numero(f1)} de ${nLivros(e.livros.length)}. Coloque da esquerda para a direita.` : 'Prateleira pronta.';
        geral.textContent = resta ? `${numero(total - resta)} de ${nLivros(total)} no lugar` : 'Todos os livros estão no lugar.';
        avancar.className = f1 ? '' : 'principal';
      };
      const ultima = n === etapas.length - 1;
      avancar.append(ultima ? 'Terminar' : 'Próxima prateleira');
      avancar.addEventListener('click', () => (ultima ? f.fechar() : ir(n + 1)));
      titulo.textContent = e.nome;
      corpo.replaceChildren(situacao,
        h('ol', { class: 'ar-colocar' }, e.livros.map((l, i) => {
          const m = medidasDe(l);
          return h('li', {}, h('label', {},
            h('input', { type: 'checkbox', checked: pronto(e, l), onchange: ev => {
              feitos = { ...feitos }; ev.target.checked ? (feitos[l.id] = e.chave) : delete feitos[l.id];
              salvarPreferencia('arrumar.feitos', feitos); contar();
            } }),
            h('span', { class: 'ar-ordem numero' }, i + 1),
            h('span', { class: 'ar-dorso', 'aria-hidden': 'true' }, h('i', { class: l.cor ? '' : 'es-crua', style: { ...corDe(l), width: Math.max(4, Math.min(30, m.espessura * 4.2)) + 'px', height: Math.min(64, m.altura * 2.1) + 'px' } })),
            h('span', { class: 'ar-nome' }, h('strong', {}, nomeDoLivro(l)), autorDe(l) && h('span', {}, autorDe(l)))));
        })),
        h('div', { class: 'ar-rodape' }, geral, h('div', { class: 'acoes' },
          h('button', { type: 'button', disabled: n === 0, onclick: () => ir(n - 1) }, 'Anterior'), avancar)));
      contar();
    };
    mostrar();
  }

  /* ---------- vida da tela ---------- */

  function atualizar() { bib = biblioteca(); todos = livros(); const y = scrollY; desenharMoveis(); desenharPlano(); scrollTo(0, y); }
  atualizar();
  return aoMudar(atualizar);
}
