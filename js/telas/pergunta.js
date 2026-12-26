// As folhas dos aprendizados: escrever uma pergunta, criar e editar um tema, trazer e levar as notas do Obsidian, anotar um livro.
import { h, icone, aviso, abrirFolha, campo, curto, semInterromper, trocarFilhos } from '../ui.js';
import * as D from '../dados.js';
import * as Q from '../questoes.js';
import { igual } from '../modelo.js';
import { livroDasBases } from '../busca.js';
import { baixar, escolherPasta, gravarNaPasta, lerPasta, podeUsarPasta } from '../arquivos.js';
import { nomeDoLivro, quantos } from './estante.js';
import { escolherUm } from './passo.js';

const botao = (texto, fn, props = {}) => h('button', { type: 'button', onclick: fn, ...props }, texto);
const naoGuardou = e => { console.error(e); aviso('Não foi possível guardar. Veja se há espaço livre no aparelho e tente de novo.'); return null; };
const desfazer = fn => ({ acao: { texto: 'Desfazer', fn } });
/** Toda mudança parte do tema como está agora, que pode ter mudado em outro aparelho, e avisa se não guardar. */
export const mudar = (id, fn) => D.mudarTema(id, fn).catch(naoGuardou);
export const endereco = (temaId, perguntaId = '') => `#aprendizados?n=${encodeURIComponent(temaId)}${perguntaId ? '&p=' + encodeURIComponent(perguntaId) : ''}`;

/** O nome de uma base na tela: o do livro da estante, quando há um. */
export const nomeDaBase = (b, livro) => (livro ? { titulo: nomeDoLivro(livro), autor: livro.autores.join(', ') } : { titulo: Q.semLinks(b.titulo), autor: b.autor });
/** O dorso de um livro em miniatura, na cor dele; sem livro, uma folha solta. */
export const fio = livro => h('span', { class: 'ap-fio' + (livro ? (livro.cor ? '' : ' es-crua') : ' ap-folha'), 'aria-hidden': 'true', style: livro?.cor ? { '--cor': livro.cor } : {} });

/** Campos que guardam enquanto a pessoa escreve. Devolve {texto, atualizar, escoar, ligar, desligar}. */
function camposVivos() {
  const pendentes = new Set(), partes = [], escoar = () => { for (const s of [...pendentes]) s(); };
  return {
    /** `ler()` dá o valor guardado agora; `gravar(v)` devolve falso quando não guardou. */
    texto(rotulo, controle, { ler, gravar, ajuda }) {
      let sujo = false, relogio = null;
      const salvar = async () => { clearTimeout(relogio); if (!sujo) return; sujo = false; pendentes.delete(salvar); if (!await gravar(controle.value)) { sujo = true; pendentes.add(salvar); } };
      controle.value = ler();
      controle.addEventListener('input', () => { sujo = true; pendentes.add(salvar); clearTimeout(relogio); relogio = setTimeout(salvar, 700); });
      controle.addEventListener('change', salvar);
      partes.push(() => { if (!sujo && document.activeElement !== controle) controle.value = ler(); });
      return campo(rotulo, controle, ajuda);
    },
    parte: fn => partes.push(fn), atualizar: () => partes.forEach(f => f()), escoar,
    ligar() { document.addEventListener('visibilitychange', escoar); addEventListener('pagehide', escoar); },
    desligar() { escoar(); document.removeEventListener('visibilitychange', escoar); removeEventListener('pagehide', escoar); },
  };
}

/* ---------- a pergunta ---------- */

export function folhaPergunta(temaId, perguntaId, { foco = '' } = {}) {
  const achar = () => { const n = D.tema(temaId), p = n?.perguntas.find(x => x.id === perguntaId); return p ? { n, p } : null; };
  let { n, p } = achar() || {};
  if (!p) return;
  const vivos = camposVivos(), guardar = campos => mudar(temaId, x => Q.mudarPergunta(x, perguntaId, campos));
  const area = (nome, linhas) => h('textarea', { rows: linhas, maxlength: Q.LIMITES[nome], class: 'ap-area' });
  const texto = (rotulo, nome, linhas, ajuda) => vivos.texto(rotulo, area(nome, linhas), { ler: () => p[nome], ajuda, gravar: v => (nome === 'texto' && !v.trim() ? true : guardar({ [nome]: v })) });

  const objecao = texto('Objeção mais forte', 'objecao', 3, 'O que diria quem discorda, e o que você responde.');
  const temObjecao = h('input', { type: 'checkbox', onchange: async () => {
    objecao.hidden = !temObjecao.checked;
    // desmarcar com texto escrito não o joga fora: ele continua ali até a pessoa apagar
    if (temObjecao.checked || !p.objecao) await guardar({ temObjecao: temObjecao.checked }); else { temObjecao.checked = true; objecao.hidden = false; aviso('Apague o texto da objeção para tirá-la.'); }
    if (temObjecao.checked) objecao.querySelector('textarea').focus();
  } });
  const pintarObjecao = () => { temObjecao.checked = p.temObjecao; objecao.hidden = !p.temObjecao; };
  pintarObjecao(); vivos.parte(pintarObjecao);

  /* as bases */
  const bases = h('div', { class: 'ap-bases' });
  const mudarBase = (id, campos) => guardar({ bases: p.bases.map(b => (b.id === id ? { ...b, ...campos } : b)) });
  const doLivro = l => ({ livroId: l.id, titulo: nomeDoLivro(l), autor: l.autores[0] || '' });
  const pintarBases = () => {
    const achaLivro = livroDasBases(D.leituras());
    trocarFilhos(bases, p.bases.length ? h('ul', {}, p.bases.map(b => {
      const l = achaLivro(b), nome = nomeDaBase(b, l), onde = h('input', { type: 'text', maxlength: 160, value: b.detalhe, placeholder: 'Onde, como livro IV ou p. 12', 'aria-label': `Onde, em ${nome.titulo}`, autocomplete: 'off', 'data-foco': 'o' + b.id, onchange: () => mudarBase(b.id, { detalhe: onde.value }) });
      return h('li', {}, fio(l), h('div', {}, h('strong', {}, nome.titulo), nome.autor && h('small', {}, nome.autor), onde,
        b.livroId ? botao('Soltar do livro', () => mudarBase(b.id, { livroId: '' }), { class: 'simples', 'data-foco': 'l' + b.id }) : !l && botao('Ligar a um livro da estante', () => escolherUm({ aoEscolher: x => mudarBase(b.id, { livroId: x.id }) }), { class: 'simples', 'data-foco': 'l' + b.id })),
      h('button', { type: 'button', class: 'so-icone', 'aria-label': `Tirar ${nome.titulo}`, 'data-foco': 't' + b.id, onclick: () => { const antes = p.bases; guardar({ bases: antes.filter(x => x.id !== b.id) }).then(ok => ok && aviso(`${curto(nome.titulo)} saiu da base.`, desfazer(() => guardar({ bases: antes })))); } }, icone('fechar', 20)));
    })) : h('p', { class: 'ap-fraco' }, 'De onde vem esta resposta: livros, notas, aulas.'));
  };
  pintarBases(); vivos.parte(pintarBases);
  const outra = h('input', { type: 'text', maxlength: 240, autocomplete: 'off', placeholder: 'Aula, apostila, artigo' }), porOutra = async () => {
    const b = Q.lerBase(outra.value);
    if (!b.titulo) { outra.focus(); return; }
    outra.value = ''; await guardar({ bases: [...p.bases, b] }); outra.focus();
  };
  outra.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); porOutra(); } });

  /* o lugar no tema */
  const posicao = h('select', { onchange: () => mudar(temaId, x => Q.moverPergunta(x, perguntaId, Number(posicao.value))) });
  const pintarPosicao = () => { posicao.replaceChildren(...n.perguntas.map((_, i) => h('option', { value: i }, String(i + 1)))); posicao.value = n.perguntas.findIndex(x => x.id === perguntaId); };
  pintarPosicao(); vivos.parte(pintarPosicao);

  const tirar = async () => {
    vivos.escoar(); const antes = achar(), i = antes?.n.perguntas.findIndex(x => x.id === perguntaId);
    parar(); f.fechar();
    if (antes && await mudar(temaId, x => Q.tirarPergunta(x, perguntaId))) aviso('A pergunta saiu do tema.', desfazer(() => mudar(temaId, x => Q.porPergunta(x, antes.p, i))));
  };
  const f = abrirFolha(n.nome, [
    texto('Pergunta', 'texto', 2),
    texto('Resposta', 'resposta', 2, 'Uma frase, para saber de cor.'),
    texto('Explicação', 'explicacao', 6, 'Um parágrafo, com as suas palavras. Diga o que a razão mostra, o que a fé ensina e o que é convicção sua.'),
    h('label', { class: 'ap-marca' }, temObjecao, h('span', {}, 'Há quem discorde de verdade')), objecao,
    h('fieldset', { class: 'fi-grupo' }, h('legend', {}, 'Base'), bases,
      h('div', { class: 'acoes' }, botao('Pôr um livro da estante', () => escolherUm({ aoEscolher: l => guardar({ bases: [...p.bases, doLivro(l)] }) }))),
      h('div', { class: 'ap-outra' }, campo('Outra fonte', outra), botao('Pôr', porOutra))),
    h('details', { class: 'fi-mais' }, h('summary', {}, 'Lugar no tema'), campo('Posição', posicao)),
    h('div', { class: 'acoes fi-fim' }, botao('Pronto', () => f.fechar(), { class: 'principal' }), botao('Tirar a pergunta', tirar, { class: 'simples perigo' })),
  ], { aoFechar: () => { parar(); vivos.desligar(); } });
  vivos.ligar();
  if (foco) f.el.querySelectorAll('textarea')[foco === 'resposta' ? 1 : 0].focus();
  const parar = D.aoMudar(semInterromper(() => {
    if (!f.el.open) return;
    const r = achar();
    if (!r) { f.fechar(); aviso('Esta pergunta não está mais no tema.'); return; }
    ({ n, p } = r); f.el.querySelector('header h2').textContent = n.nome; vivos.atualizar();
  }));
}

export function folhaNovaPergunta(temaId) {
  const texto = h('textarea', { rows: 2, maxlength: Q.LIMITES.texto, class: 'ap-area' }), erro = h('p', { class: 'fi-erro', role: 'alert' });
  let criou = false;
  const f = abrirFolha('Nova pergunta', h('form', { class: 'tr-form', novalidate: true, onsubmit: async e => {
    e.preventDefault();
    if (!texto.value.trim()) { erro.textContent = 'Escreva a pergunta.'; texto.focus(); return; }
    const antes = new Set(D.tema(temaId)?.perguntas.map(p => p.id)), n = await mudar(temaId, x => Q.porPergunta(x, { texto: texto.value }));
    if (!n) return;
    criou = true; f.fechar();
    const nova = n.perguntas.find(p => !antes.has(p.id));
    if (nova) folhaPergunta(temaId, nova.id, { foco: 'resposta' });
  } }, campo('Pergunta', texto, 'Como alguém perguntaria em uma conversa.'), erro, h('div', { class: 'acoes' }, h('button', { type: 'submit', class: 'principal' }, 'Criar pergunta'))),
  { mudou: () => !criou && !!texto.value.trim() });
  texto.focus();
}

/* ---------- o tema ---------- */

export function folhaTema(id = null) {
  const n = id && D.tema(id);
  if (id && !n) return;
  const nome = h('input', { type: 'text', maxlength: 80, autocomplete: 'off', value: n?.nome || '' }), abertura = h('textarea', { rows: 2, maxlength: 600, class: 'ap-area', value: n?.abertura || '' });
  const erro = h('p', { class: 'fi-erro', role: 'alert' });
  let guardou = false;
  const f = abrirFolha(n ? 'Editar o tema' : 'Novo tema', h('form', { class: 'tr-form', novalidate: true, onsubmit: async e => {
    e.preventDefault();
    const todos = D.questoes(), igualA = Q.acharTema(todos.filter(x => x.id !== id), nome.value);
    if (!nome.value.trim()) erro.textContent = 'Dê um nome ao tema.'; else if (igualA) erro.textContent = `Você já tem o tema ${igualA.nome}.`; else erro.textContent = '';
    if (erro.textContent) { nome.focus(); return; }
    if (n) { if (await mudar(id, x => ({ ...x, nome: nome.value, abertura: abertura.value }))) { guardou = true; f.fechar(); } return; }
    const [novo] = await D.salvarVarios([Q.novaNota({ id: Q.idDoTema(nome.value, todos.map(x => x.id)), nome: nome.value, abertura: abertura.value })]).catch(naoGuardou) || [];
    if (novo) { guardou = true; f.fechar(); location.hash = endereco(novo.id); }
  } }, campo('Nome', nome, 'Um assunto, como A amizade ou O trabalho.'), erro, campo('Abertura, se quiser', abertura, 'Uma frase sobre o que este tema reúne.'),
  h('div', { class: 'acoes' }, h('button', { type: 'submit', class: 'principal' }, n ? 'Guardar' : 'Criar tema'),
    n && botao('Apagar o tema', async () => {
      guardou = true; f.fechar(); location.hash = '#aprendizados';
      await D.apagarLivro(id).catch(naoGuardou); aviso(`O tema ${n.nome} saiu, com as perguntas dele.`, desfazer(() => D.restaurarLivro(id)));
    }, { class: 'simples perigo' }))),
  { mudou: () => !guardou && (nome.value.trim() !== (n?.nome || '') || abertura.value.trim() !== (n?.abertura || '')) });
  nome.focus();
}

/* ---------- Obsidian ---------- */

const linha = (titulo, explicacao, fn) => h('button', { type: 'button', class: 'tr-linha', onclick: fn }, h('strong', {}, titulo), h('small', {}, explicacao));

export function folhaObsidian() {
  const arquivos = h('input', { type: 'file', accept: '.md,.markdown,.txt,text/markdown,text/plain', multiple: true, hidden: true, onchange: async () => {
    const fontes = await Promise.all([...arquivos.files].map(async a => ({ nome: a.name, texto: await a.text() }))); arquivos.value = '';
    if (fontes.length) { f.fechar(); trazer(fontes); }
  } });
  const temas = D.questoes();
  const f = abrirFolha('Obsidian', [
    h('p', {}, 'As perguntas podem morar também nas suas notas. O app compara os dois lados e, se a mesma resposta mudou nos dois, pergunta qual fica.'),
    h('div', { class: 'tr-linhas' },
      podeUsarPasta() && linha('Acertar com a pasta', 'Escolha a pasta das perguntas. O app traz o que mudou lá e grava as notas de volta.', () => { f.fechar(); acertarPasta(); }),
      linha('Trazer arquivos', 'Escolha as notas .md de perguntas, uma ou várias.', () => arquivos.click()),
      linha('Colar o texto de uma nota', 'Para quando o arquivo não está à mão.', () => { f.fechar(); folhaColar(); }),
      temas.length > 0 && linha('Levar as notas', 'Um arquivo .md para cada tema, no formato do Obsidian.', () => { f.fechar(); levar(temas); })), arquivos]);
}

function folhaColar() {
  const texto = h('textarea', { rows: 9, spellcheck: 'false', class: 'ap-area' }), erro = h('p', { class: 'fi-erro', role: 'alert' });
  let foi = false;
  const f = abrirFolha('Colar o texto de uma nota', h('form', { class: 'tr-form', novalidate: true, onsubmit: e => {
    e.preventDefault();
    if (!Q.lerNotas(texto.value).length) { erro.textContent = 'Não encontrei perguntas neste texto. Copie a nota inteira, do cabeçalho ao fim.'; texto.focus(); return; }
    foi = true; f.fechar(); trazer([{ nome: 'Texto colado', texto: texto.value }]);
  } }, campo('Texto da nota', texto), erro, h('div', { class: 'acoes' }, h('button', { type: 'submit', class: 'principal' }, 'Trazer'))), { mudou: () => !foi && !!texto.value.trim() });
  texto.focus();
}

/** Leva os temas em arquivos. O que saiu fica anotado: arquivo velho trazido depois não desfaz o que foi escrito aqui. */
export async function levar(temas) {
  try {
    if (!await baixar(temas.map(n => ({ nome: Q.arquivoDe(n), conteudo: Q.escreverNota(n), tipo: 'text/markdown' })))) return;
    for (const n of temas) await D.mudarTema(n.id, x => ({ ...x, cofre: Q.anotarLevada({ ...n, cofre: x.cofre }).cofre }));
    aviso(temas.length === 1 ? `${Q.arquivoDe(temas[0])} está pronto. Ponha na pasta das perguntas.` : 'As notas estão prontas. Ponha os arquivos na pasta das perguntas.', { tempo: 6000 });
  } catch (e) { console.error(e); aviso('Não foi possível preparar os arquivos. Tente de novo.'); }
}

/** Lê as fontes e junta com o que há no app. `escolhas[i]` são as decisões da pessoa sobre o i-ésimo tema lido. */
function preparar(fontes, escolhas) {
  const temas = D.questoes(), fora = [], presos = [], itens = [];
  for (const f of fontes) {
    const lidas = Q.lerNotas(f.texto);
    if (!lidas.length) fora.push(f.nome);
    for (const lida of lidas) {
      const i = itens.length + presos.length, antes = Q.acharTema(temas, lida.nome);
      if (lida.longas.length) { const l = lida.longas[0]; presos.push(`${lida.nome}: ${Q.NOME_CAMPO[l.campo].toLowerCase()} de "${curto(l.pergunta, 60)}" passa de ${l.limite.toLocaleString('pt-BR')} letras.`); continue; }
      const r = Q.juntarArquivo(antes, lida, escolhas[i], temas.map(t => t.id));
      if (!Q.cabe(r.nota)) { presos.push(`${lida.nome}: há texto demais para um tema só. Divida em dois.`); continue; }
      if (antes) temas[temas.indexOf(antes)] = r.nota; else temas.push(r.nota);
      itens.push({ ...r, i, antes, lida, arquivo: f.nome });
    }
  }
  return { itens, fora, presos };
}

/** Traz as notas. Sem dúvida nenhuma, entra direto; se houver, mostra a folha de conferir. Devolve os itens guardados, ou null se a pessoa desistiu. */
export function trazer(fontes, { quieto = false } = {}) {
  const escolhas = {}, primeira = preparar(fontes, escolhas), { itens, fora, presos } = primeira;
  const conflitos = itens.flatMap(x => x.conflitos.map(c => ({ ...c, i: x.i }))), sumiram = itens.flatMap(x => x.sumiram.map(p => ({ p, i: x.i, tema: x.nota.nome }))), sobras = itens.filter(x => x.lida.sobras.length);
  if (!itens.length) {
    aviso(presos[0] || (fontes.length === 1 ? `${fontes[0].nome} não é uma nota de perguntas.` : 'Nenhum destes arquivos é uma nota de perguntas.'), { tempo: 7000 });
    return Promise.resolve(null);
  }
  const guardar = async () => {
    const { itens: finais } = preparar(fontes, escolhas), mudam = finais.filter(x => x.nova || x.mudou || !igual(x.nota.cofre, x.antes?.cofre));
    try { if (mudam.length) await D.salvarVarios(mudam.map(x => x.nota)); } catch (e) { naoGuardou(e); return null; }
    const novos = finais.filter(x => x.nova), outros = finais.filter(x => !x.nova && x.mudou), perguntas = novos.reduce((s, x) => s + x.nota.perguntas.length, 0);
    const disse = [novos.length && `${quantos(novos.length, 'tema', 'temas')} e ${quantos(perguntas, 'pergunta', 'perguntas')} ${novos.length + perguntas === 2 ? 'entraram' : 'entraram'}.`, outros.length && `${quantos(outros.length, 'tema atualizado', 'temas atualizados')}.`].filter(Boolean).join(' ');
    if (!quieto || disse) aviso(disse || 'Nada mudou. As notas já estavam aqui.', disse ? { tempo: 9000, ...desfazer(() => D.salvarVarios(mudam.map(x => (x.antes ? x.antes : { id: x.nota.id, apagado: true }))).catch(naoGuardou)) } : {});
    return finais;
  };
  if (!conflitos.length && !sumiram.length && !sobras.length && !fora.length && !presos.length) return guardar();

  return new Promise(ok => {
    let saida = null;
    const escolher = (i, chave, v) => { (escolhas[i] ||= {})[chave] = v; pronto.disabled = conflitos.some(c => !escolhas[c.i]?.[c.chave]); };
    const pronto = botao('Trazer as notas', async () => { pronto.disabled = true; saida = await guardar(); f.fechar(); }, { class: 'principal', disabled: conflitos.length > 0 });
    const lado = (c, k, valor, nome, texto) => h('label', { class: 'ap-lado' }, h('input', { type: 'radio', name: 'ap-conflito-' + k, onchange: () => escolher(c.i, c.chave, valor) }), h('span', {}, h('strong', {}, nome), h('span', {}, texto || 'Sem texto')));
    const f = abrirFolha('Conferir antes de trazer', [
      conflitos.length > 0 && h('p', {}, conflitos.length === 1 ? 'Um texto mudou aqui e no Obsidian. Escolha qual fica.' : 'Alguns textos mudaram aqui e no Obsidian. Escolha qual fica em cada um.'),
      conflitos.map((c, k) => h('fieldset', { class: 'ap-conflito' }, h('legend', {}, Q.NOME_CAMPO[c.campo], c.pergunta && h('small', {}, c.pergunta)), lado(c, k, 'app', 'O que está no app', c.daqui), lado(c, k, 'arquivo', 'O que está no Obsidian', c.doArquivo))),
      sumiram.length > 0 && h('fieldset', { class: 'ap-conflito' }, h('legend', {}, 'Não estão mais no arquivo', h('small', {}, 'Marque as perguntas que devem sair daqui também. As outras ficam.')),
        sumiram.map(s => h('label', { class: 'ap-marca' }, h('input', { type: 'checkbox', onchange: e => escolher(s.i, 'tirar ' + s.p.id, e.target.checked) }), h('span', {}, s.p.texto, h('small', {}, s.tema))))),
      sobras.length > 0 && h('div', { class: 'ap-aviso' }, h('p', {}, 'Estas linhas não fazem parte de uma pergunta e não entram no app. Se a nota for levada de volta, elas somem de lá.'), h('ul', {}, sobras.flatMap(x => x.lida.sobras).slice(0, 12).map(l => h('li', {}, curto(l, 120))))),
      presos.length > 0 && h('div', { class: 'ap-aviso' }, h('p', {}, 'Ficaram de fora, porque não cabem inteiros. Encurte no Obsidian e traga de novo.'), h('ul', {}, presos.map(t => h('li', {}, t)))),
      fora.length > 0 && h('div', { class: 'ap-aviso' }, h('p', {}, 'Não são notas de perguntas e ficam de fora:'), h('ul', {}, fora.slice(0, 12).map(t => h('li', {}, t)))),
      h('div', { class: 'acoes' }, pronto),
    ].flat().filter(Boolean), { aoFechar: () => ok(saida) });
  });
}

/** Um botão só para os dois lados: traz o que mudou na pasta e depois grava nela o que mudou aqui. */
export async function acertarPasta() {
  try {
    const pasta = await escolherPasta();
    if (!pasta) return;
    // tema apagado aqui não volta por esta porta: para isso há "Trazer arquivos"
    const vivos = D.questoes(), apagados = D.questoesApagadas(), foiApagado = nome => !Q.acharTema(vivos, nome) && !!Q.acharTema(apagados, nome);
    const daPasta = (await lerPasta(pasta)).map(a => ({ ...a, lidas: Q.lerNotas(a.texto) })).filter(a => a.lidas.length), notas = daPasta.filter(a => !a.lidas.every(l => foiApagado(l.nome)));
    const trazidas = notas.length ? await trazer(notas, { quieto: true }) : [];
    if (!trazidas) return;                    // desistiu na conferência: a pasta fica como está
    const doTema = new Map(trazidas.map(x => [x.nota.id, x])), lidos = new Map(daPasta.map(a => [a.nome, a.texto])), sobrando = daPasta.filter(a => !notas.includes(a)).map(a => a.nome), gravadas = [], intocadas = [];
    for (const n of D.questoes()) {
      const x = doTema.get(n.id), nome = x?.arquivo || Q.arquivoDe(n), texto = Q.escreverNota(n);
      // arquivo com linhas que o app não guarda, ou de mesmo nome e que não é nota de perguntas, não é mexido
      if (x?.lida.sobras.length || (!x && lidos.has(nome))) { intocadas.push(nome); continue; }
      if (lidos.get(nome) !== texto) { await gravarNaPasta(pasta, nome, texto); gravadas.push(nome); }
      await D.mudarTema(n.id, y => { const cofre = Q.anotarLevada({ ...n, cofre: y.cofre }, true).cofre; return igual(cofre, y.cofre) ? null : { ...y, cofre }; });
    }
    aviso([gravadas.length ? `${quantos(gravadas.length, 'nota gravada', 'notas gravadas')} na pasta.` : 'A pasta e o app estão iguais.', intocadas.length && `Não mexi em ${intocadas.join(', ')}, que tem linhas que o app não guarda.`,
      sobrando.length && `${sobrando.join(', ')} continua na pasta, embora o tema tenha sido apagado aqui.`].filter(Boolean).join(' '), { tempo: 8000 });
  } catch (e) { console.error(e); aviso('Não foi possível ler ou gravar nesta pasta. Confira a permissão e tente de novo.', { tempo: 7000 }); }
}

/* ---------- anotação de um livro ---------- */

export function folhaAnotar(livroId) {
  let l = D.livro(livroId);
  if (!l) return;
  const vivos = camposVivos();
  const f = abrirFolha(nomeDoLivro(l), [
    vivos.texto('O que fica deste livro', h('textarea', { rows: 9 }), { ler: () => l.notas, gravar: v => D.salvarLivro({ id: livroId, notas: v }).catch(naoGuardou) }),
    h('div', { class: 'acoes' }, botao('Pronto', () => f.fechar(), { class: 'principal' }))], { aoFechar: () => { parar(); vivos.desligar(); } });
  vivos.ligar(); f.el.querySelector('textarea').focus();
  const parar = D.aoMudar(() => { l = D.livro(livroId) || l; vivos.atualizar(); });
}
