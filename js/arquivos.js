// Entregar arquivos à pessoa: baixar, compartilhar no iPhone ou gravar em uma pasta do computador.
import { h } from './ui.js';
import { ehIPhone, instalado } from './instalar.js';

const espera = ms => new Promise(ok => setTimeout(ok, ms));
/** `itens`: [{nome, conteudo, tipo}]. Devolve falso quando a pessoa desistiu no meio. */
export async function baixar(itens) {
  const arquivos = itens.map(i => new File([i.conteudo], i.nome, { type: i.tipo }));
  // no app da tela inicial do iPhone o link de baixar abre uma página sem volta; lá, o certo é Compartilhar
  if (ehIPhone() && instalado() && navigator.canShare?.({ files: arquivos })) { try { await navigator.share({ files: arquivos }); return true; } catch { return false; } }
  for (const arquivo of arquivos) {
    const url = URL.createObjectURL(arquivo), a = h('a', { href: url, download: arquivo.name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    if (arquivos.length > 1) await espera(250);      // vários de uma vez o navegador descarta
  }
  return true;
}

/** Só o Chrome e o Edge no computador deixam uma página gravar em uma pasta escolhida pela pessoa. */
export const podeUsarPasta = () => typeof globalThis.showDirectoryPicker === 'function';
/** A pasta escolhida, ou null se a pessoa desistiu. O navegador lembra dela na próxima vez. */
export async function escolherPasta() {
  try { return await showDirectoryPicker({ id: 'atrium-perguntas', mode: 'readwrite' }); } catch (e) { if (e?.name !== 'AbortError') throw e; return null; }
}
/** Os .md da pasta, sem entrar nas pastas de dentro: [{nome, texto}]. */
export async function lerPasta(pasta) {
  const saida = [];
  for await (const [nome, item] of pasta.entries()) if (item.kind === 'file' && /\.(md|markdown)$/i.test(nome)) saida.push({ nome, texto: await (await item.getFile()).text() });
  return saida.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}
export async function gravarNaPasta(pasta, nome, conteudo) {
  const saida = await (await pasta.getFileHandle(nome, { create: true })).createWritable();
  await saida.write(conteudo); await saida.close();
}
