// Responder em voz alta: a pergunta sozinha no céu da cúpula. A resposta só entra na página depois do toque (regra 37).
import { h, icone, porCima, trocarFilhos } from '../ui.js';
import * as D from '../dados.js';
import * as Q from '../questoes.js';
import { livroDasBases } from '../busca.js';
import { mudar, nomeDaBase } from './pergunta.js';

/** Texto da pessoa em parágrafos, com o negrito do Obsidian e sem os colchetes dos links. */
export const paragrafos = texto => texto.split(/\n{2,}/).filter(p => p.trim()).map(p => h('p', {}, Q.semLinks(p).split(/(\*\*[^*\n]+\*\*)/).map(t => (/^\*\*[^*\n]+\*\*$/.test(t) ? h('strong', {}, t.slice(2, -2)) : t))));

/** `quais`: [{temaId, id}], na ordem. Só entram as perguntas já respondidas. */
export function responderEmVozAlta(quais) {
  const achar = q => { const tema = D.tema(q.temaId), p = tema?.perguntas.find(x => x.id === q.id); return p && Q.respondida(p) ? { tema, p } : null; };
  let fila = quais.filter(achar), i = 0, aberta = false;
  if (!fila.length) return;
  const marcadas = new Set(), tema = h('p', { class: 'vz-tema' }), corpo = h('div', { class: 'vz-corpo' });
  const d = h('dialog', { class: 'vz', 'aria-label': 'Responder em voz alta' }, h('header', {}, tema, h('button', { type: 'button', class: 'suspenso so-icone', 'aria-label': 'Fechar', onclick: () => d.close() }, icone('fechar'))), corpo);
  const principal = (texto, fn) => h('button', { type: 'button', class: 'principal', 'data-foco': 'principal', onclick: fn }, texto);
  const andar = n => { i += n; aberta = false; desenhar(true); };

  function desenhar(nova) {
    const x = fila[i] && achar(fila[i]);
    if (fila[i] && !x) { fila.splice(i, 1); return desenhar(nova); }       // apagada em outro aparelho enquanto se treinava
    if (!x) return fim();
    const { p } = x, achaLivro = livroDasBases(D.leituras());
    tema.textContent = x.tema.nome;
    const rever = h('button', { type: 'button', class: 'vz-rever', 'aria-pressed': String(p.rever), 'data-foco': 'rever', onclick: async () => { marcadas[p.rever ? 'delete' : 'add'](p.id); if (await mudar(x.tema.id, t => Q.mudarPergunta(t, p.id, { rever: !p.rever }))) desenhar(); } }, icone('rever', 20), 'Quero rever');
    trocarFilhos(corpo, h('h2', { tabindex: '-1' }, p.texto),
      aberta && h('div', { class: 'vz-resposta' }, p.resposta && h('div', { class: 'vz-frase' }, paragrafos(p.resposta)), p.explicacao && h('div', {}, paragrafos(p.explicacao)),
        p.objecao && h('div', {}, h('h3', {}, 'Objeção mais forte'), paragrafos(p.objecao)),
        p.bases.length > 0 && h('p', { class: 'vz-base' }, 'Base: ' + p.bases.map(b => { const n = nomeDaBase(b, achaLivro(b)); return [n.titulo, n.autor, b.detalhe].filter(Boolean).join(', '); }).join('; ') + '.')),
      h('div', { class: 'acoes' }, aberta ? [principal(i + 1 < fila.length ? 'Próxima pergunta' : 'Terminar', () => andar(1)), rever] : principal('Ver resposta', () => { aberta = true; desenhar(); corpo.querySelector('.vz-resposta').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }),
        i > 0 && !aberta && h('button', { type: 'button', class: 'vz-rever', 'data-foco': 'antes', onclick: () => andar(-1) }, 'Pergunta anterior')));
    if (nova) { corpo.scrollTop = 0; corpo.querySelector('h2').focus({ preventScroll: true }); }
  }
  function fim() {
    tema.textContent = '';
    const deNovo = fila.filter(q => marcadas.has(q.id) && achar(q)?.p.rever);
    trocarFilhos(corpo, h('h2', { tabindex: '-1' }, 'Acabaram as perguntas.'), h('div', { class: 'acoes' }, principal('Fechar', () => d.close()),
      deNovo.length > 0 && h('button', { type: 'button', class: 'vz-rever', onclick: () => { fila = deNovo; i = 0; aberta = false; marcadas.clear(); desenhar(true); } }, 'Voltar às que marquei agora')));
    corpo.querySelector('h2').focus({ preventScroll: true });
  }
  document.body.append(d); d.showModal(); desenhar(true);
  const largar = porCima(() => d.close());
  d.addEventListener('close', () => { largar(); d.remove(); });
}
