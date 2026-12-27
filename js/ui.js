// Peças de tela usadas por todos. Nada aqui interpreta texto como HTML.

/** h('button', {class:'x', onclick: fn, 'aria-label': 'y'}, 'texto', outroElemento) */
export function h(tag, props = {}, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [p, x] of Object.entries(v)) p.startsWith('--') ? el.style.setProperty(p, x) : (el.style[p] = x);
    else if (['value', 'checked', 'selected', 'disabled', 'hidden', 'indeterminate'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...filhos.flat(Infinity).filter(f => f != null && f !== false));
  // o valor de um select só pega depois que as opções existem
  if (tag === 'select' && props?.value != null) el.value = props.value;
  return el;
}

const TRACOS = {
  estante: 'M4 20.5V11a8 8 0 0 1 16 0v9.5M2.5 20.5h19M8 20.5v-7.5h2.4v7.5M10.4 20.5v-9h2.8v9M13.2 20.5v-6.5H16v6.5',
  trilhas: 'M12 21.5a9.5 9.5 0 1 0 0-19 9.5 9.5 0 0 0 0 19zM12 6v12M6 12h12M7.8 7.8l8.4 8.4M16.2 7.8l-8.4 8.4',
  adicionar: 'M3 7V4h3M18 4h3v3M21 17v3h-3M6 20H3v-3M7 8v8M10.3 8v8M13.7 8v8M17 8v8',
  arrumar: 'M4 3v18M20 3v18M4 9h16M4 16h16M7 9V5M10 9V4M7 16v-4M10 16v-5M13 16v-3',
  ajustes: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8v4.4M9 14.8v4.4',
  fechar: 'M6 6l12 12M18 6 6 18',
  busca: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 21 21',
  mais: 'M12 5v14M5 12h14',
  certo: 'M5 12.5l4.5 4.5L19 7.5',
  camera: 'M3 8h4l2-3h6l2 3h4v11H3zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  lista: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  lombadas: 'M3 20h18M5 20V5h3v15M10 20V8h3v12M15.2 20 13.6 7l2.9-.4L18.2 20',
  sobe: 'M12 19V5M6 11l6-6 6 6',
  desce: 'M12 5v14M6 13l6 6 6-6',
  antes: 'M15 5l-7 7 7 7', descer: 'M6 9.5l6 6 6-6',
  depois: 'M9 5l7 7-7 7',
  afastar: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5',
  virar: 'M4 5h5v14H4zM13 5h7v14h-7M13 5v14M16 9h1.5',
  sala: 'M4 20.5V11a8 8 0 0 1 16 0v9.5M2.5 20.5h19M8.5 20.5V12a3.5 3.5 0 0 1 7 0v8.5',
  aprendizados: 'M12 6.6C9.6 4.9 6.6 4.4 3 4.6v13.5c3.6-.2 6.6.3 9 2 2.4-1.7 5.4-2.2 9-2V4.6c-3.6-.2-6.6.3-9 2zM12 6.6v13.5',
  pontos: 'M4.6 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M11 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M17.4 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
  ordenar: 'M4 7h16M7 12h10M10 17h4',
  voz: 'M4 5h16v11h-8.5L7 20v-4H4z',
  trazer: 'M12 4v11M7.5 10.8 12 15.3l4.5-4.5M5 20h14',
  levar: 'M12 15.5V4.5M7.5 9 12 4.5 16.5 9M5 20h14',
  editar: 'M4 20l1-4.6L16.2 4.2l3.6 3.6L8.6 19zM14 6.4l3.6 3.6',
  rever: 'M7 4h10v16l-5-4.2L7 20z',
  apagar: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
};
export function icone(nome, tamanho = 24) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', tamanho); s.setAttribute('height', tamanho);
  s.setAttribute('aria-hidden', 'true'); s.classList.add('icone');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', TRACOS[nome] || ''); s.append(p);
  return s;
}

let contador = 0;
/** Rótulo mais controle, ligados. `controle` é um input, select ou textarea. */
export function campo(rotulo, controle, ajuda) {
  const id = controle.id || (controle.id = 'c' + ++contador);
  let nota = null;
  if (ajuda) { nota = h('small', { id: id + '-ajuda' }, ajuda); controle.setAttribute('aria-describedby', nota.id); }
  return h('div', { class: 'campo' }, h('label', { for: id }, rotulo), controle, nota);
}

let relogio = null;
/** Mensagem curta no rodapé. `acao`: {texto, fn} mostra um botão, como Desfazer. */
export function aviso(texto, { acao, tempo } = {}) {
  let el = document.getElementById('aviso');
  if (!el) { el = h('div', { id: 'aviso', role: 'status', 'aria-live': 'polite' }); document.body.append(el); }
  // dentro de uma folha aberta, o aviso precisa morar nela para não ficar por baixo
  const folha = [...document.querySelectorAll('dialog[open]')].pop();
  (folha || document.body).append(el);
  el.replaceChildren(h('span', {}, texto), acao ? h('button', { type: 'button', onclick: () => { el.classList.remove('visivel'); acao.fn(); } }, acao.texto) : '');
  el.classList.add('visivel');
  clearTimeout(relogio);
  relogio = setTimeout(() => el.classList.remove('visivel'), tempo || (acao ? 7000 : 3500));
}

/* ---------- o gesto de voltar ---------- */

// No celular, voltar (o botão ou o dedo na borda) fecha primeiro o que está por cima: uma folha, o livro na mão, a vista de perto.
// Uma entrada a mais no histórico segura esse gesto. Quem fecha por outro caminho deixa a entrada parada, e ela é pulada depois.
const camadas = [];
let naCamada = !!globalThis.history?.state?.camada, ondeEstava = globalThis.location?.hash;
const segurar = () => { if (!history.state?.camada) { history.pushState({ camada: true }, ''); naCamada = true; } };
/** Avisa que algo abriu por cima da tela. `fechar` é chamada no gesto de voltar. Devolve a função que se chama quando fecha por outro caminho. */
export function porCima(fechar) {
  const c = { fechar }; camadas.push(c); segurar();
  return () => { const i = camadas.indexOf(c); if (i >= 0) camadas.splice(i, 1); };
}
globalThis.addEventListener?.('hashchange', () => { naCamada = !!history.state?.camada; ondeEstava = location.hash; });
globalThis.addEventListener?.('popstate', () => {
  const veio = naCamada; naCamada = !!history.state?.camada;
  if (location.hash !== ondeEstava) { ondeEstava = location.hash; return; }   // trocou de tela: `app.js` cuida
  if (!veio || naCamada) return;
  if (!camadas.length) { history.back(); return; }
  camadas.at(-1).fechar();
  if (camadas.length) segurar();     // ainda há algo aberto, ou a folha perguntou antes de fechar
});

/**
 * Abre uma folha (embaixo no celular, no centro no computador). Devolve {el, fechar}.
 * `mudou()` diz se há algo escrito e não guardado: aí tocar fora não fecha, e fechar pergunta antes.
 */
export function abrirFolha(titulo, conteudo, { aoFechar, mudou, perda = 'O que você escreveu aqui será perdido.' } = {}) {
  let perguntando = false;
  const tentarFechar = async () => {
    if (perguntando) return;
    perguntando = true;
    const pode = !mudou?.() || await confirmar('Fechar sem guardar?', perda, 'Fechar sem guardar');
    perguntando = false;
    if (pode && d.open) d.close();
  };
  const idT = 'f' + ++contador;
  const d = h('dialog', { class: 'folha', 'aria-labelledby': idT },
    h('header', {}, h('h2', { id: idT }, titulo),
      h('button', { type: 'button', class: 'so-icone', 'aria-label': 'Fechar', onclick: tentarFechar }, icone('fechar'))),
    h('div', { class: 'folha-corpo' }, conteudo));
  // só fecha quando o toque começa e termina fora: arrastar para selecionar um texto não conta
  let comecouFora = false;
  d.addEventListener('pointerdown', e => { comecouFora = e.target === d; });
  d.addEventListener('click', e => { if (e.target === d && comecouFora && !mudou?.()) d.close(); });
  d.addEventListener('cancel', e => { if (e.target === d) { e.preventDefault(); tentarFechar(); } });
  d.addEventListener('close', () => {
    largar();
    const av = d.querySelector('#aviso'); if (av) document.body.append(av);
    d.remove(); aoFechar?.();
  });
  document.body.append(d);
  d.showModal();
  const largar = porCima(tentarFechar);
  return { el: d, fechar: () => d.open && d.close() };
}

/**
 * Liga um botão ao painel suspenso que ele abre. Fecha com Escape, com um toque fora ou quando o foco sai dos dois.
 * O painel vem logo depois do botão na página: a tecla Tab entra nele. Devolve {abrir(sim)}.
 */
export function suspenso(botao, painel, { aoAbrir } = {}) {
  painel.id ||= 'p' + ++contador;
  painel.classList.add('painel-suspenso');
  botao.setAttribute('aria-controls', painel.id); botao.setAttribute('aria-expanded', 'false');
  const aberto = () => painel.classList.contains('aberto'), dentro = alvo => alvo instanceof Node && (painel.contains(alvo) || botao.contains(alvo));
  const fora = e => { if (!botao.isConnected) return abrir(false); if (!dentro(e.target)) abrir(false); };
  const tecla = e => { if (e.key !== 'Escape' || !aberto()) return; e.preventDefault(); e.stopPropagation(); const volta = painel.contains(document.activeElement); abrir(false); if (volta) botao.focus(); };
  function abrir(sim) {
    if (sim === aberto()) return;
    painel.classList.toggle('aberto', sim); botao.setAttribute('aria-expanded', String(sim));
    document[sim ? 'addEventListener' : 'removeEventListener']('pointerdown', fora, true);
    document[sim ? 'addEventListener' : 'removeEventListener']('keydown', tecla, true);
    if (sim) aoAbrir?.();
  }
  botao.addEventListener('click', () => abrir(!aberto()));
  for (const x of [botao, painel]) x.addEventListener('focusout', e => { if (e.relatedTarget && !dentro(e.relatedTarget)) abrir(false); });
  return { abrir };
}

/** Pergunta de sim ou não. O botão diz o que vai acontecer. */
export function confirmar(titulo, texto, botao) {
  return new Promise(ok => {
    let resposta = false;
    const f = abrirFolha(titulo, [
      h('p', {}, texto),
      h('div', { class: 'acoes' },
        h('button', { type: 'button', onclick: () => f.fechar() }, 'Cancelar'),
        h('button', { type: 'button', class: 'principal', onclick: () => { resposta = true; f.fechar(); } }, botao)),
    ], { aoFechar: () => ok(resposta) });
  });
}

/* ---------- redesenhar sem atrapalhar ---------- */

// Quem escreve em um campo e clica em um botão dispara a gravação antes do clique. Se a tela fosse redesenhada nesse
// intervalo, o botão apertado deixaria de existir e o clique se perderia. O redesenho espera o dedo sair.
let apertado = false;
const esperando = new Set();
globalThis.addEventListener?.('pointerdown', () => { apertado = true; }, true);
for (const t of ['pointerup', 'pointercancel']) globalThis.addEventListener?.(t, () => {
  apertado = false;
  setTimeout(() => { for (const f of [...esperando]) { esperando.delete(f); f(); } }, 60);
}, true);
/** Devolve uma versão de `fn` que espera o clique em andamento terminar. */
export const semInterromper = fn => () => { apertado ? esperando.add(fn) : fn(); };

/**
 * Troca os filhos de `el` e devolve o foco ao controle de mesmo `data-foco`. Se ele desligou, vai para o par dele
 * (subir e descer do mesmo item) ou para o botão principal, nunca para o controle de outro item.
 */
export function trocarFilhos(el, ...filhos) {
  const chave = el.contains(document.activeElement) && document.activeElement.dataset.foco;
  el.replaceChildren(...filhos.flat(Infinity).filter(Boolean));
  if (!chave) return;
  const achar = c => el.querySelector(`[data-foco="${CSS.escape(c)}"]:not(:disabled)`), par = { s: 'd', d: 's' }[chave[0]];
  (achar(chave) || (par && achar(par + chave.slice(1))) || achar('principal'))?.focus({ preventScroll: true });
}
/** Nome comprido em aviso toma a tela do celular. */
export const curto = (s, n = 40) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '\u2026' : s);
