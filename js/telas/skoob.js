// Trazer do Skoob: como tirar o arquivo de lá, o que ele muda aqui, e a pessoa decide antes de entrar.
import { h, aviso, abrirFolha } from '../ui.js';
import * as D from '../dados.js';
import { compararSkoob, lerSkoob } from '../skoob.js';
import { sugerirTema } from '../busca.js';
import { nomeDoLivro, quantos } from './estante.js';
import { estrelas } from './pecas.js';

const EXTENSAO = 'https://chromewebstore.google.com/detail/skoob-para-goodreads-e-li/opoganipadbfafmgibimagcploonelje';
const fora = (href, texto) => h('a', { href, target: '_blank', rel: 'noopener' }, texto);
const oQue = c => [c.status === 'lido' ? 'lido' : c.status === 'lendo' ? 'em leitura' : c.status && 'quero ler', c.avaliacao && 'nota', c.lidoEm && 'data', c.notas && 'resenha', !(c.status || c.avaliacao || c.lidoEm || c.notas) && 'dados da edição'].filter(Boolean).join(', ');

export function folhaSkoob() {
  const erro = h('p', { class: 'fi-erro', role: 'alert' });
  const arquivo = h('input', { type: 'file', accept: '.csv,.json,.txt,text/csv,application/json', hidden: true, onchange: async () => {
    const a = arquivo.files[0]; arquivo.value = '';
    if (!a) return;
    const lidos = lerSkoob(await a.text().catch(() => ''));
    if (!lidos?.length) { erro.textContent = 'Não encontrei uma estante neste arquivo. Escolha o .csv ou o .json que a extensão salvou, sem mudar o nome das colunas.'; return; }
    f.fechar(); conferir(lidos);
  } });
  const f = abrirFolha('Trazer do Skoob', [
    h('p', {}, 'Traz os livros lidos, as notas, as datas e as resenhas. O Skoob não tem um botão de exportar, então o arquivo sai de lá por uma extensão do Chrome, feita por terceiros.'),
    h('ol', { class: 'sk-passos' },
      h('li', {}, 'No computador, instale ', fora(EXTENSAO, 'Skoob para Goodreads e Livrim'), '.'),
      h('li', {}, 'Entre no Skoob, abra Minha estante e toque no ícone da extensão.'),
      h('li', {}, 'Escolha Goodreads e peça para guardar a nota original junto da resenha. Sem isso, as meias estrelas se arredondam.'),
      h('li', {}, 'Traga aqui o arquivo .csv que ela salvou.')),
    h('div', { class: 'acoes' }, h('button', { type: 'button', class: 'principal', onclick: () => arquivo.click() }, 'Escolher o arquivo')), erro, arquivo,
    h('small', {}, 'Nunca digite a senha do Skoob em outro site. Também servem um arquivo do Goodreads ou do StoryGraph e uma planilha com as colunas Título, Autor, Nota e Data de leitura.')]);
}

function conferir(lidos) {
  const r = compararSkoob(lidos, D.leituras());
  if (!r.mudam.length && !r.fora.length) { aviso(r.iguais ? 'Nada novo. O que está neste arquivo já está aqui.' : 'Neste arquivo só há livros que você ainda quer ler. Eles continuam no Skoob.', { tempo: 7000 }); return; }
  const tenho = new Set(r.fora.filter(s => s.tenho));
  const linha = (s, marca) => h('li', {}, h('label', { class: 'ap-marca' }, h('input', { type: 'checkbox', checked: tenho.has(s), onchange: e => { tenho[e.target.checked ? 'add' : 'delete'](s); } }), h('span', {}, s.titulo || 'ISBN ' + s.isbn, h('small', { class: 'ap-dados' }, [s.autores.join(', '), s.status === 'lendo' && 'em leitura'].filter(Boolean).join(', '), estrelas(s.avaliacao)))));
  const pronto = h('button', { type: 'button', class: 'principal', onclick: async () => { pronto.disabled = true; if (await guardar()) f.fechar(); else pronto.disabled = false; } }, 'Trazer');
  const f = abrirFolha('O que veio do Skoob', [
    r.mudam.length > 0 && h('section', { class: 'sk-parte' }, h('h3', {}, quantos(r.mudam.length, 'livro que você já tem aqui recebe', 'livros que você já tem aqui recebem') + ' o que faltava'), h('small', {}, 'O que você escreveu no app não muda.'),
      h('details', { class: 'fi-mais', open: r.mudam.length < 9 }, h('summary', {}, 'Ver quais'), h('ul', { class: 'sk-lista' }, r.mudam.map(m => h('li', {}, nomeDoLivro(m.livro), h('small', { class: 'ap-dados' }, oQue(m.campos), estrelas(m.campos.avaliacao))))))),
    r.fora.length > 0 && h('section', { class: 'sk-parte' }, h('h3', {}, quantos(r.fora.length, 'livro lido não está na sua estante', 'livros lidos não estão na sua estante')), h('p', {}, 'Marque os que você tem em casa: eles entram na estante. Os outros ficam em Aprendizados, com a nota e a resenha, e acendem a sua estrela na cúpula.'),
      h('ul', { class: 'sk-lista' }, r.fora.map(linha))),
    r.quero > 0 && h('p', { class: 'ap-fraco' }, `${quantos(r.quero, 'livro que você ainda quer ler fica', 'livros que você ainda quer ler ficam')} no Skoob.`),
    h('div', { class: 'acoes ad-gravar' }, pronto)].filter(Boolean));

  async function guardar() {
    const temas = D.biblioteca().temas, antes = r.mudam.map(m => D.livro(m.livro.id)).filter(Boolean);
    const novos = r.fora.map(({ tenho: _, assuntos, ...s }) => ({ ...s, tema: sugerirTema(assuntos, temas) })).map((s, i) => ({ ...s, fora: !tenho.has(r.fora[i]), buscar: tenho.has(r.fora[i]) && !!s.isbn }));
    let salvos;
    try { salvos = await D.salvarVarios([...r.mudam.filter(m => D.livro(m.livro.id)).map(m => ({ id: m.livro.id, ...m.campos })), ...novos]); } catch (e) { console.error(e); aviso('Não foi possível guardar. Veja se há espaço livre no aparelho e tente de novo.'); return false; }
    const criados = salvos.slice(antes.length), naEstante = novos.filter(l => !l.fora).length;
    aviso([antes.length && `${quantos(antes.length, 'livro atualizado', 'livros atualizados')}.`, naEstante && `${quantos(naEstante, 'entrou', 'entraram')} na estante.`, novos.length > naEstante && `${quantos(novos.length - naEstante, 'leitura foi', 'leituras foram')} para Aprendizados.`].filter(Boolean).join(' '),
      { tempo: 12000, acao: { texto: 'Desfazer', fn: () => D.salvarVarios([...antes, ...criados.map(l => ({ id: l.id, apagado: true }))]).catch(e => console.error(e)) } });
    if (naEstante) import('./adicionar.js').then(m => m.completarPendentes()).catch(e => console.error(e));
    return true;
  }
}
