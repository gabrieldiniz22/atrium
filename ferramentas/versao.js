// A versão do sw.js é um resumo do conteúdo dos arquivos do app: mudou um byte, muda a versão.
// `npm run versao` grava; o teste confere. Assim ninguém publica uma mudança que os aparelhos não recebem.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const de = f => new URL('../' + f, import.meta.url);
export function calcular() {
  const sw = readFileSync(de('sw.js'), 'utf8');
  const lista = [...sw.slice(sw.indexOf('ARQUIVOS = ['), sw.indexOf('];')).matchAll(/'\.\/([^']*)'/g)].map(m => m[1] || 'index.html');
  const h = createHash('sha256').update(sw.replace(/const VERSAO = '[^']*'/, ''));
  for (const f of lista) h.update(f).update(readFileSync(de(f)));
  return { atual: /const VERSAO = '([^']*)'/.exec(sw)[1], certa: h.digest('hex').slice(0, 10), sw };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { atual, certa, sw } = calcular();
  if (atual !== certa) writeFileSync(de('sw.js'), sw.replace(/const VERSAO = '[^']*'/, `const VERSAO = '${certa}'`));
  console.log('versão', certa, atual === certa ? '(já estava)' : '(gravada)');
}
