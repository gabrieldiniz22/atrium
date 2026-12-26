// A cena de uma trilha: de pé, o que espera; deitado na pilha, o que passou; com a fita, o que está em leitura.
import { h } from '../ui.js';
import { novoLivro } from '../modelo.js';
import { cena, nomeDoPasso, pilhaDe } from '../trilhas.js';
import { preencherLombada } from './estante.js';

export const noComputador = () => matchMedia('(min-width: 860px)').matches;

/** "No mosaico: República. Em leitura: Fédon. À espera: Confissões, um passo em aberto." */
export function descreverCena(passos, livroDe) {
  const nomes = ps => ps.map(p => (livroDe(p) || p.titulo ? nomeDoPasso(p, livroDe(p)) : 'um passo em aberto')).join(', ');
  const pilha = pilhaDe(passos);
  return [['No mosaico', pilha.filter(p => p.estado !== 'lendo')], ['Em leitura', pilha.filter(p => p.estado === 'lendo')], ['À espera', passos.filter(p => !p.estado)]]
    .filter(([, ps]) => ps.length).map(([onde, ps]) => `${onde}: ${nomes(ps)}.`).join(' ') || 'Nenhum livro ainda.';
}

/** Uma tábua. As peças ficam no documento de um desenho para o outro: é isso que faz o livro tombar em vez de pular. */
function criarTabua() {
  const chao = h('div', { class: 'tr-chao' }), rotulo = h('div', { class: 'tr-rotulos' }), el = h('div', { class: 'tr-tabua' }, chao, rotulo), pecas = new Map();
  el.desenhar = (tabua, passos, livroDe, { nome = '', soltar = '', minimo = 0 } = {}) => {
    el.style.setProperty('--alto', Math.max(tabua.alto, minimo) + 'px');
    const ids = new Set(tabua.pecas.map(x => x.id)), porId = new Map(passos.map(p => [p.id, p]));
    for (const [id, b] of pecas) if (!ids.has(id)) { b.remove(); pecas.delete(id); }
    for (const x of tabua.pecas) {
      const p = porId.get(x.id), l = livroDe(p), deitado = x.giro === 90;
      let b = pecas.get(x.id);
      if (!b) { pecas.set(x.id, b = h('div', {})); chao.append(b); }
      // na pilha a fita cairia sobre o autor: deitado, só o título
      preencherLombada(b, { ...(l || novoLivro({ titulo: nomeDoPasso(p, null), autores: p.autor ? [p.autor] : [] })), status: '', ...(deitado ? { autores: [] } : {}) }, x.l, x.a);
      b.removeAttribute('aria-label'); b.dataset.passo = x.id;
      b.className = 'es-lombada tr-livro' + (l ? (l.cor ? '' : ' es-crua') : ' tr-cartao' + (p.titulo ? '' : ' tr-aberto'))
        + (deitado ? ' tr-deitado' : '') + (p.estado === 'lendo' ? ' es-lendo' + (soltar === x.id ? ' tr-solta' : '') : '');
      b.style.transform = `translate(${x.x}px, ${-x.y}px) rotate(${x.giro}deg)`;
    }
    rotulo.replaceChildren(...(nome ? [h('span', { class: 'es-placa' }, nome)] : []));
  };
  return el;
}

/**
 * A cena de um trecho. `el.desenhar(passos, livroDe, {nome, soltar})` pode ser chamada quantas vezes for preciso, com o elemento
 * já na página. `uma` mostra só a primeira tábua; `recuo` é quanto da largura fica fora da conta.
 */
export function criarCena({ teto = 9.6, piso = 5.5, uma = false, recuo = 0, minimo = 0 } = {}) {
  const el = h('div', { class: 'tr-cena', role: 'img' }), tabuas = [];
  let largura = 0;
  el.desenhar = (passos, livroDe, { nome = '', soltar = '' } = {}) => {
    const agora = el.clientWidth;
    // mudou a largura da tela: vai direto para o lugar, sem voar
    el.classList.toggle('tr-parada', agora !== largura);
    largura = agora;
    const c = cena(passos, livroDe, Math.max(120, agora - recuo), { teto: typeof teto === 'function' ? teto() : teto, piso, proximo: passos.find(p => !p.estado)?.id });
    const quais = uma ? c.tabuas.slice(0, 1) : c.tabuas;
    quais.forEach((t, i) => {
      if (!tabuas[i]) { tabuas[i] = criarTabua(); el.append(tabuas[i]); }
      tabuas[i].desenhar(t, passos, livroDe, { nome: i ? '' : nome, soltar, minimo: i ? 0 : minimo });
    });
    while (tabuas.length > quais.length) tabuas.pop().remove();
    el.setAttribute('aria-label', [nome && nome + '.', descreverCena(passos, livroDe)].filter(Boolean).join(' '));
  };
  return el;
}
