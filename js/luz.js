// A cor do app segue a luz do dia: clara enquanto há sol, escura quando a sala acende as lamparinas. A pessoa pode fixar uma das duas.
import { preferencia, salvarPreferencia } from './dados.js';
import { horaAgora, parteDoDia } from './atrio/tempo.js';

export const LUZES = { hora: 'Conforme a hora', dia: 'Sempre clara', noite: 'Sempre escura' };
export const luzEscolhida = () => (preferencia('luz', 'hora') in LUZES ? preferencia('luz', 'hora') : 'hora');
let daSala = null;   // hora escolhida no relógio de sol, enquanto a sala está aberta
export function aplicarLuz() {
  const e = luzEscolhida(), luz = e !== 'hora' ? e : parteDoDia(daSala ?? horaAgora()) === 'noite' ? 'noite' : 'dia';
  if (document.documentElement.dataset.luz !== luz) document.documentElement.dataset.luz = luz;
}
export async function escolherLuz(v) { await salvarPreferencia('luz', v); aplicarLuz(); }
export function iniciarLuz() {
  aplicarLuz(); setInterval(aplicarLuz, 60000);
  document.documentElement.addEventListener('hora', e => { daSala = e.detail; aplicarLuz(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) aplicarLuz(); });
}
