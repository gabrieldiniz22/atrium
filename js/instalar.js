// O Chrome oferece a instalação uma vez, logo depois de abrir. Este módulo guarda a oferta até a pessoa ir aos Ajustes.
// Quem o carrega é js/sincronizar.js, porque é o único destes módulos que o app abre na partida.
let oferta = null;
const ouvintes = new Set();
const avisar = () => { for (const f of [...ouvintes]) f(); };

globalThis.addEventListener?.('beforeinstallprompt', e => { e.preventDefault(); oferta = e; avisar(); });
globalThis.addEventListener?.('appinstalled', () => { oferta = null; avisar(); });

export const podeInstalar = () => !!oferta;
export const instalado = () => globalThis.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
export const ehIPhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export function aoMudarOferta(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); }
export async function instalar() {
  const e = oferta;
  oferta = null;          // o navegador só aceita usar cada oferta uma vez
  await e?.prompt();
  const r = await e?.userChoice;
  avisar();
  return r?.outcome === 'accepted';
}
