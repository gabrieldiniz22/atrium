// Abre os dados e troca de tela pelo endereço (#estante, #adicionar, #arrumar, #ajustes).
import { abrir } from './dados.js';
import { h, icone, aviso } from './ui.js';

const TELAS = {
  estante: { nome: 'Estante', carregar: () => import('./telas/estante.js') },
  adicionar: { nome: 'Adicionar', carregar: () => import('./telas/adicionar.js') },
  arrumar: { nome: 'Arrumar', carregar: () => import('./telas/arrumar.js') },
  ajustes: { nome: 'Ajustes', carregar: () => import('./telas/ajustes.js') },
};

const palco = document.getElementById('palco');
const nav = document.getElementById('navegacao');
nav.append(...Object.entries(TELAS).map(([id, t]) => h('a', { href: '#' + id, 'data-tela': id }, icone(id), h('span', {}, t.nome))));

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
  for (const a of nav.children) a.dataset.tela === tela ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  document.title = TELAS[tela].nome + ' | Estante';
  const el = h('div', { class: 'tela tela-' + tela });
  palco.replaceChildren(el);
  scrollTo(0, 0);
  desmontar = modulo.montar(el) || null;
}

const { persistente } = await abrir();
addEventListener('hashchange', ir);
await ir();
if (!persistente) aviso('Este navegador não está guardando os dados. Use uma janela normal, fora do modo privado.', { tempo: 12000 });

import('./telas/adicionar.js').then(m => m.completarPendentes()).catch(e => console.error('busca', e));
import('./sincronizar.js').then(m => m.iniciarSincronizacao()).catch(e => console.error('sincronização', e));
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(e => console.error(e));
