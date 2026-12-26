// Abre os dados e troca de tela pelo endereço (#estante, #trilhas, #adicionar, #arrumar, #ajustes).
import { abrir } from './dados.js';
import { h, icone } from './ui.js';
import { iniciarLuz } from './luz.js';

const TELAS = {
  estante: { nome: 'Estante', carregar: () => import('./telas/estante.js') },
  trilhas: { nome: 'Trilhas', carregar: () => import('./telas/trilhas.js') },
  adicionar: { nome: 'Adicionar', carregar: () => import('./telas/adicionar.js') },
  arrumar: { nome: 'Arrumar', carregar: () => import('./telas/arrumar.js') },
  ajustes: { nome: 'Ajustes', carregar: () => import('./telas/ajustes.js') },
};

const palco = document.getElementById('palco');
const nav = document.getElementById('navegacao');
nav.append(h('span', { class: 'marca', 'aria-hidden': 'true' }, 'Atrium'), ...Object.entries(TELAS).map(([id, t]) => h('a', { href: '#' + id, 'data-tela': id }, icone(id), h('span', {}, t.nome))));

// as capas são desenhadas em tela: a letra precisa estar pronta antes
for (const f of ['400 20px', '500 20px']) document.fonts?.load(f + ' Junicode').catch(() => {});
const { persistente } = await abrir();
iniciarLuz();
let desmontar = null, pedido = 0;
async function ir() {
  const id = location.hash.slice(1).split('?')[0];
  const tela = TELAS[id] ? id : 'estante';
  const meu = ++pedido;
  let modulo;
  try { modulo = await TELAS[tela].carregar(); }
  catch (e) {
    console.error(e);
    palco.replaceChildren(h('p', { class: 'vazio' }, 'Esta tela não carregou. Verifique a internet e abra de novo.'));
    return;
  }
  if (meu !== pedido) return;
  desmontar?.();
  // folha aberta pela tela anterior não fica por cima da nova
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  for (const a of nav.querySelectorAll('a')) a.dataset.tela === tela ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  document.title = TELAS[tela].nome + ' | Atrium';
  const el = h('div', { class: 'tela tela-' + tela });
  palco.replaceChildren(el);
  scrollTo(0, 0);
  desmontar = modulo.montar(el) || null;
  if (!persistente) el.prepend(h('p', { class: 'alerta', role: 'alert' }, 'Este navegador não está guardando os livros: ao fechar, tudo se perde. Abra em uma janela normal, fora do modo privado.'));
}

addEventListener('hashchange', ir);
await ir();
document.querySelector('.pular').addEventListener('click', e => { e.preventDefault(); palco.focus(); });

// livros lidos sem internet: os dados são buscados quando ela volta, em qualquer tela (regra 4)
const completar = () => import('./telas/adicionar.js').then(m => m.completarPendentes()).catch(e => console.error('busca', e));
completar();
addEventListener('online', completar);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') completar(); });
import('./sincronizar.js').then(m => m.iniciarSincronizacao()).catch(e => console.error('sincronização', e));
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(e => console.error(e));
