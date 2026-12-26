// Um livro por vez, com dois toques em cada: o formato e a cor. É o que as bases quase nunca trazem.
import { h, aviso, abrirFolha, campo } from '../ui.js';
import { medidasDe } from '../modelo.js';
import { livro as lerLivro, livros, salvarLivro, aoMudar } from '../dados.js';
import { emFila } from '../busca.js';
import { cm, lombada, semTitulo, seletorDeCor, seletorDeFormato } from './pecas.js';

/** Falta a altura ou a cor. A espessura não conta: pelas páginas a estimativa é boa. */
export const incompleto = l => !(l.altura > 0) || !l.cor;

/** `ids` limita a fila a esses livros. */
export function abrirCompletar(ids) {
  const quais = ids && new Set(ids);
  const fila = livros().filter(l => incompleto(l) && (!quais || quais.has(l.id))).sort((a, b) => b.criadoEm - a.criadoEm).map(l => l.id);
  if (!fila.length) { aviso('Todos os livros já têm altura e cor.'); return; }
  let i = 0, partes = [];
  const corpo = h('div', { class: 'co-corpo' });

  function desenhar() {
    // livro apagado enquanto a folha está aberta sai da fila
    while (i < fila.length && !lerLivro(fila[i])) fila.splice(i, 1);
    if (i >= fila.length) return acabar();
    const id = fila[i], atual = () => lerLivro(id) || {};
    const guardar = async mudanca => {
      try { await emFila(() => (lerLivro(id) ? salvarLivro({ id, ...mudanca }) : null)); return true; }
      catch (e) { console.error(e); aviso('Não foi possível guardar. Veja se há espaço livre no aparelho e tente de novo.'); return false; }
    };
    const l = atual(), palco = h('div', { class: 'co-palco' }), medidas = h('small', { class: 'numero' });
    const formato = seletorDeFormato({ livro: atual, guardar }), cor = seletorDeCor({ livro: atual, guardar });
    const espessura = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', value: cm(l.espessura), onchange: () => {
      const s = espessura.value.replace(/cm/i, '').replace(',', '.').trim(), n = Number(s);
      if (s && !(n > 0 && n <= 30)) { aviso('Escreva só o número, como 2,4.'); espessura.focus(); return; }
      guardar({ espessura: s ? n : null });
    } });
    const seguinte = h('button', { type: 'button', class: 'principal', onclick: () => { i++; desenhar(); } });
    const pintar = () => {
      const a = atual(), m = medidasDe(a);
      palco.replaceChildren(lombada(a, 5, { titulo: true }));
      medidas.textContent = m.estimadas.includes('altura') ? 'Altura estimada' : `${cm(m.altura)} cm de altura`;
      seguinte.textContent = i === fila.length - 1 ? 'Concluir' : incompleto(a) ? 'Pular' : 'Próximo';
      formato.pintar(); cor.pintar();
    };
    partes = [pintar];
    corpo.replaceChildren(
      h('div', { class: 'co-topo' }, palco, h('div', {}, h('h3', { tabindex: '-1' }, semTitulo(l)), h('p', {}, l.autores.join(', ')), medidas, h('p', { class: 'numero co-conta' }, `Livro ${i + 1} de ${fila.length}`))),
      h('fieldset', { class: 'fi-grupo' }, h('legend', {}, 'Formato, largura por altura em cm'), formato.el, h('small', {}, 'Se nenhum servir, escreva as medidas na ficha do livro.')),
      cor.el,
      campo('Espessura, em cm', espessura, l.paginas ? `Se deixar vazia, vale a estimativa pelas páginas: ${cm(medidasDe({ ...l, espessura: null }).espessura)} cm.` : 'Se deixar vazia, vale uma estimativa.'),
      h('div', { class: 'acoes co-acoes' }, i > 0 ? h('button', { type: 'button', onclick: () => { i--; desenhar(); } }, 'Anterior') : '', seguinte));
    pintar();
    corpo.parentElement?.scrollTo(0, 0);
    corpo.querySelector('h3').focus({ preventScroll: true });
  }
  function acabar() {
    const n = fila.filter(id => { const l = lerLivro(id); return l && !incompleto(l); }).length;
    folha.fechar();
    aviso(n ? `${n} ${n === 1 ? 'livro completado' : 'livros completados'}.` : 'Nenhum livro mudou.');
  }

  const parar = aoMudar(() => { if (fila[i] && lerLivro(fila[i])) partes.forEach(p => p()); });
  const folha = abrirFolha('Medidas e cor', corpo, { aoFechar: parar });
  desenhar();
}
