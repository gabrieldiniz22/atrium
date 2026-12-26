// A ficha do livro: tudo editável, guardado a cada campo, sem botão de salvar.
import { h, icone, aviso, abrirFolha, campo } from '../ui.js';
import { STATUS, USOS, medidasDe, normalizarISBN, semAcento } from '../modelo.js';
import { livro as lerLivro, livros, livroPorISBN, salvarLivro, apagarLivro, restaurarLivro, biblioteca, salvarBiblioteca, aoMudar } from '../dados.js';
import { completarLivro, desconhecido, emFila } from '../busca.js';
import { descreverLocal } from '../arrumar.js';
import { corDaImagem, CORES_COMUNS } from '../cor.js';

const cm = n => (n == null ? '' : String(Math.round(n * 100) / 100).replace('.', ','));
export const semTitulo = l => l.titulo || (l.isbn ? 'ISBN ' + l.isbn : 'Livro sem título');

/** Preto ou branco, o que der mais contraste sobre a cor. */
function letraSobre(cor) {
  const [r, g, b] = [1, 3, 5].map(i => { const c = parseInt(cor.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
  return .2126 * r + .7152 * g + .0722 * b > .179 ? '#111' : '#fff';
}

/** A lombada em proporção: `escala` é quantos px valem 1 cm. */
export function lombada(livro, escala, { titulo = false } = {}) {
  const m = medidasDe(livro), largura = Math.max(4, m.espessura * escala);
  return h('span', {
    class: 'fi-lombada' + (livro.cor ? '' : ' fi-sem-cor'), 'aria-hidden': 'true',
    style: { width: largura + 'px', height: m.altura * escala + 'px', ...(livro.cor ? { backgroundColor: livro.cor, color: letraSobre(livro.cor) } : {}) },
  }, titulo && largura >= 13 ? h('span', {}, livro.titulo) : null);
}

/** Acrescenta à biblioteca um tema ou uma trilha. Devolve o nome que já existia quando só mudam acento ou maiúsculas. */
export function acrescentarNome(lista, nome) {
  const n = nome.replace(/\s+/g, ' ').trim();
  if (!n) return Promise.resolve('');
  return emFila(async () => {
    const nomes = biblioteca()[lista], ja = nomes.find(x => semAcento(x) === semAcento(n));
    if (!ja) await salvarBiblioteca({ [lista]: [...nomes, n] });
    return ja || n;
  });
}

/** Abre a ficha de um livro. Usada por todas as telas. */
export function abrirFicha(id) {
  let atual = lerLivro(id);
  if (!atual) { aviso('Este livro não está mais na estante.'); return null; }

  const partes = []; // cada parte sabe se redesenhar quando o livro muda por fora
  const pendentes = new Set(); // campos escritos e ainda não guardados
  const guardado = h('span', { class: 'fi-guardado', role: 'status' });
  let relogio = null, fechada = false;

  async function guardar(mudanca) {
    try {
      const novo = await emFila(() => (lerLivro(id) ? salvarLivro({ id, ...mudanca }) : null));
      if (!novo) return false;
      guardado.textContent = 'Guardado';
      clearTimeout(relogio);
      relogio = setTimeout(() => { guardado.textContent = ''; }, 2000);
      return true;
    } catch (e) {
      console.error(e);
      guardado.textContent = 'Não guardou';
      aviso('Não foi possível guardar. Veja se há espaço livre no aparelho e tente de novo.');
      return false;
    }
  }

  /**
   * Campo de texto ligado a um dado do livro. `ler` transforma o texto no valor e pode lançar um erro com a explicação.
   * Guarda enquanto a pessoa escreve, com uma pausa; `soNoFim` espera ela sair do campo.
   */
  function texto(rotulo, nome, { controle, mostrar = l => l[nome] ?? '', ler = v => v.trim(), ajuda, extra, soNoFim = false, gravar } = {}) {
    const c = controle || h('input', { type: 'text', autocomplete: 'off' });
    c.value = mostrar(atual);
    const caixa = campo(rotulo, c, ' '), nota = caixa.querySelector('small');
    let sujo = false, espera = null;
    const explicar = erro => {
      nota.textContent = erro || (typeof ajuda === 'function' ? ajuda(atual) : ajuda) || '';
      nota.hidden = !nota.textContent;
      nota.classList.toggle('fi-erro', !!erro);
      erro ? c.setAttribute('aria-invalid', 'true') : c.removeAttribute('aria-invalid');
    };
    const salvar = async () => {
      clearTimeout(espera);
      if (!sujo) return;
      let valor;
      try { valor = ler(c.value); } catch (e) {
        explicar(e.message);
        if (fechada) aviso(rotulo + ' não foi guardado. ' + e.message, { tempo: 6000 });
        return;
      }
      sujo = false; pendentes.delete(salvar);
      explicar();
      const foi = await (gravar ? gravar(valor) : guardar({ [nome]: valor, ...(extra?.(valor) || {}) }));
      if (!foi && !fechada && !sujo) { sujo = true; pendentes.add(salvar); } // tenta de novo na próxima mudança ou ao fechar
    };
    c.addEventListener('input', () => {
      sujo = true; pendentes.add(salvar);
      clearTimeout(espera);
      if (!soNoFim) espera = setTimeout(salvar, 700);
    });
    c.addEventListener('change', salvar);
    explicar();
    partes.push(() => {
      if (sujo) return;
      const v = String(mostrar(atual));
      if (c.value !== v && (document.activeElement !== c || !c.value)) c.value = v;
      if (!c.hasAttribute('aria-invalid')) explicar();
    });
    return caixa;
  }

  /** Opções que se tocam. Tocar de novo na marcada limpa. */
  function opcoes(rotulo, nome, lista, nada) {
    const botoes = lista.map(([valor, nomeOpcao]) => h('button', { type: 'button', class: 'fi-opcao', onclick: () => guardar({ [nome]: atual[nome] === valor ? nada : valor }) }, nomeOpcao));
    const marcar = () => botoes.forEach((b, i) => b.setAttribute('aria-pressed', String(atual[nome] === lista[i][0])));
    marcar(); partes.push(marcar);
    return h('fieldset', { class: 'fi-grupo' }, h('legend', {}, rotulo), h('div', { class: 'fi-opcoes' }, botoes));
  }

  /* ---------- topo ---------- */

  const palco = h('div', { class: 'fi-palco' }), sobre = h('div', { class: 'fi-sobre' });
  function pintarTopo() {
    const m = medidasDe(atual), escala = Math.min(6, 168 / m.altura);
    const capa = atual.capa ? h('img', {
      class: 'fi-capa', src: atual.capa, alt: '', referrerpolicy: 'no-referrer',
      style: { height: m.altura * escala + 'px', width: m.largura * escala + 'px' }, onerror: e => e.target.remove(),
    }) : null;
    palco.style.setProperty('--cm', escala + 'px');
    const alto = Math.max(20, Math.ceil(m.altura / 10) * 10);
    palco.replaceChildren(
      h('span', { class: 'fi-regua', 'aria-hidden': 'true', style: { height: alto * escala + 'px' } },
        Array.from({ length: alto / 10 }, (_, i) => h('span', { style: { bottom: (i + 1) * 10 * escala + 'px' } }, (i + 1) * 10))),
      lombada(atual, escala, { titulo: true }), capa || '');
    sobre.replaceChildren(...[
      h('p', { class: 'numero' }, `${cm(m.altura)} × ${cm(m.largura)} × ${cm(m.espessura)} cm`),
      m.estimadas.length === 3 ? h('small', {}, 'Medidas estimadas. Meça o livro para a estante ficar exata.')
        : m.estimadas.length ? h('small', {}, (m.estimadas.join(' e ') + (m.estimadas.length > 1 ? ' estimadas.' : ' estimada.')).replace(/^./, c => c.toUpperCase())) : null,
      onde(atual),
    ].filter(Boolean));
  }
  partes.push(pintarTopo);

  /* ---------- tema ---------- */

  const NOVO = '\u0000novo';
  const tema = h('select', {});
  const nomeTema = h('input', { type: 'text', autocomplete: 'off' });
  const criarTema = async () => {
    const nome = await acrescentarNome('temas', nomeTema.value);
    if (!nome) { nomeTema.focus(); return; }
    novoTema.hidden = true; nomeTema.value = '';
    await guardar({ tema: nome });
    tema.focus();
  };
  nomeTema.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); criarTema(); } });
  const novoTema = h('div', { class: 'fi-novo-tema', hidden: true }, campo('Nome do novo tema', nomeTema), h('button', { type: 'button', onclick: criarTema }, 'Criar tema'));
  tema.addEventListener('change', () => {
    novoTema.hidden = tema.value !== NOVO;
    if (tema.value === NOVO) nomeTema.focus(); else guardar({ tema: tema.value });
  });
  function pintarTemas() {
    if (!novoTema.hidden) return;
    const temas = biblioteca().temas, todos = !atual.tema || temas.includes(atual.tema) ? temas : [...temas, atual.tema];
    tema.replaceChildren(h('option', { value: '' }, 'Sem tema'), ...todos.map(t => h('option', { value: t }, t)), h('option', { value: NOVO }, 'Criar um tema'));
    tema.value = atual.tema;
  }
  pintarTemas(); partes.push(pintarTemas);

  /* ---------- trilha ---------- */

  const sugestoes = h('datalist', { id: 'fi-trilhas' });
  const pintarTrilhas = () => {
    const nomes = [...new Set([...biblioteca().trilhas, ...livros().map(l => l.trilha)])].filter(Boolean);
    sugestoes.replaceChildren(...nomes.map(t => h('option', { value: t })));
  };
  pintarTrilhas(); partes.push(pintarTrilhas);
  const proximaOrdem = l => {
    if (!l.trilha || l.trilhaOrdem != null) return '';
    const usadas = livros().filter(x => x.id !== id && x.trilha === l.trilha).map(x => x.trilhaOrdem || 0);
    return usadas.length ? 'Próximo lugar livre: ' + (Math.max(0, ...usadas) + 1) : '';
  };

  /* ---------- medidas ---------- */

  const medida = (rotulo, nome, maximo) => texto(rotulo, nome, {
    controle: h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off' }),
    mostrar: l => cm(l[nome]),
    ler: v => {
      const s = v.replace(/cm/i, '').replace(',', '.').trim();
      if (!s) return null;
      const n = Number(s);
      if (!(n > 0)) throw new Error('Escreva só o número, como 21,5.');
      if (n > maximo) throw new Error(`Em centímetros, até ${maximo}.`);
      return n;
    },
    ajuda: l => {
      if (l[nome] > 0) return '';
      const n = cm(medidasDe(l)[nome]);
      return (nome === 'espessura' && l.paginas ? 'Estimativa pelas páginas: ' : 'Estimativa comum: ') + n + ' cm';
    },
  });

  /* ---------- cor ---------- */

  const amostras = CORES_COMUNS.map(c => h('button', {
    type: 'button', class: 'fi-amostra', title: c.nome, 'aria-label': c.nome[0].toUpperCase() + c.nome.slice(1), style: { '--amostra': c.cor },
    onclick: () => guardar({ cor: c.cor, corOrigem: 'manual' }),
  }));
  const livre = h('input', { type: 'color', 'aria-label': 'Escolher outra cor', onchange: () => guardar({ cor: livre.value, corOrigem: 'manual' }) });
  const tirar = h('button', { type: 'button', class: 'simples', onclick: () => guardar({ cor: null, corOrigem: null }) }, 'Tirar a cor');
  const foto = h('input', {
    type: 'file', accept: 'image/*', capture: 'environment', class: 'fi-escondido',
    onchange: async () => {
      const [arquivo] = foto.files;
      foto.value = '';
      if (!arquivo) return;
      const cor = await corDaImagem(arquivo);
      if (!cor) { aviso('Não deu para ler a cor desta foto. Tire outra, com a lombada no meio e boa luz.'); return; }
      if (await guardar({ cor, corOrigem: 'lombada' })) aviso('Cor tirada da foto. A foto não foi guardada.');
    },
  });
  const origem = h('small', {});
  function pintarCor() {
    CORES_COMUNS.forEach((c, i) => amostras[i].setAttribute('aria-pressed', String(atual.cor === c.cor)));
    livre.value = atual.cor || '#808080';
    tirar.hidden = !atual.cor;
    origem.textContent = !atual.cor ? 'Sem cor ainda. Toque na mais parecida ou fotografe a lombada, com ela no meio da foto.'
      : { capa: 'Cor tirada da capa. A lombada pode ser diferente.', lombada: 'Cor tirada da foto da lombada.' }[atual.corOrigem] || 'Cor escolhida por você.';
  }
  pintarCor(); partes.push(pintarCor);

  /* ---------- busca ---------- */

  const buscas = [];
  async function buscarDados() {
    await Promise.all([...pendentes].map(f => f()));
    if (!atual.isbn) { aviso('Escreva o ISBN do livro primeiro.'); return; }
    for (const b of buscas) { b.disabled = true; b.textContent = 'Buscando'; }
    const antes = atual;
    const r = await completarLivro(id, { temas: biblioteca().temas, juntar: false }).catch(e => { console.error(e); return { estado: 'semRede' }; });
    for (const b of buscas) { b.disabled = false; b.textContent = 'Buscar dados pelo ISBN'; }
    if (r.estado === 'pronto') aviso(['titulo', 'subtitulo', 'autores', 'editora', 'idioma', 'ano', 'paginas', 'altura', 'largura', 'espessura', 'capa', 'cor', 'tema'].some(c => String(antes[c] ?? '') !== String(r.livro[c] ?? '')) ? 'Dados completados. O que você escreveu não mudou.' : 'As bases não têm nada além do que já está aqui.');
    else if (r.estado === 'desconhecido') aviso('Nenhuma base conhece este ISBN. Preencha à mão.');
    else if (r.estado === 'semRede') aviso('As bases não responderam. Verifique a internet e tente de novo.');
  }
  const botaoBusca = () => { const b = h('button', { type: 'button', onclick: buscarDados }, 'Buscar dados pelo ISBN'); buscas.push(b); return b; };
  const falta = h('div', { class: 'fi-falta' }, h('p', {}), botaoBusca());
  const pintarFalta = () => {
    falta.hidden = !atual.buscar;
    falta.firstChild.textContent = desconhecido(atual.isbn) ? 'Nenhuma base conhece este ISBN. Escreva o título e o autor.' : 'Os dados deste livro ainda não chegaram.';
  };
  pintarFalta(); partes.push(pintarFalta);

  /* ---------- montagem ---------- */

  const inteiro = (min, max, explicacao) => ({
    controle: h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off' }),
    ler: v => {
      if (!v.trim()) return null;
      const n = Number(v.trim());
      if (!Number.isInteger(n) || n < min || n > max) throw new Error(explicacao);
      return n;
    },
  });
  const apagar = async () => {
    await Promise.all([...pendentes].map(f => f()));
    const nome = semTitulo(atual);
    parar();
    await emFila(() => apagarLivro(id));
    folha.fechar();
    aviso(nome + ' saiu da estante.', { acao: { texto: 'Desfazer', fn: () => emFila(() => restaurarLivro(id)) } });
  };

  const conteudo = [
    h('div', { class: 'fi-topo' }, palco, sobre),
    falta,
    texto('Título', 'titulo', {
      // sem base que conheça o ISBN, o título escrito aqui encerra a pendência
      extra: v => (v && atual.buscar && desconhecido(atual.isbn) ? { buscar: false } : null),
    }),
    texto('Autores', 'autores', { mostrar: l => l.autores.join('; '), ler: v => v.split(';').map(s => s.trim()).filter(Boolean), ajuda: 'Se houver mais de um, separe com ponto e vírgula.' }),
    campo('Tema', tema), novoTema,
    opcoes('Leitura', 'status', Object.entries(STATUS), ''),
    opcoes('Uso', 'uso', Object.entries(USOS).map(([v, n]) => [Number(v), n]), 0),
    h('div', { class: 'fi-trilha' },
      texto('Trilha de leitura', 'trilha', {
        controle: h('input', { type: 'text', list: 'fi-trilhas', autocomplete: 'off' }), soNoFim: true,
        gravar: async v => guardar({ trilha: await acrescentarNome('trilhas', v) }),
      }),
      texto('Ordem na trilha', 'trilhaOrdem', { ...inteiro(1, 9999, 'Um número inteiro, a partir de 1.'), ajuda: proximaOrdem }), sugestoes),
    h('fieldset', { class: 'fi-grupo' }, h('legend', {}, 'Medidas em centímetros'),
      h('div', { class: 'fi-medidas' }, medida('Altura', 'altura', 100), medida('Largura', 'largura', 100), medida('Espessura', 'espessura', 30))),
    h('fieldset', { class: 'fi-grupo' }, h('legend', {}, 'Cor da lombada'),
      h('div', { class: 'fi-amostras' }, amostras, h('label', { class: 'fi-livre', title: 'Outra cor' }, livre)),
      origem,
      h('div', { class: 'acoes' }, h('label', { class: 'botao fi-foto' }, foto, icone('camera', 20), 'Fotografar a lombada'), tirar)),
    h('details', { class: 'fi-mais' }, h('summary', {}, 'Mais dados'),
      h('div', { class: 'fi-mais-corpo' },
        texto('Subtítulo', 'subtitulo'),
        texto('ISBN', 'isbn', {
          controle: h('input', { type: 'text', inputmode: 'text', autocomplete: 'off', class: 'numero' }), soNoFim: true,
          ler: v => {
            if (!v.trim()) return '';
            const isbn = normalizarISBN(v);
            if (!isbn) throw new Error('Este ISBN não confere. Veja se falta ou sobra algum número.');
            const outro = livroPorISBN(isbn);
            if (outro && outro.id !== id) throw new Error('Este ISBN já está em outro livro: ' + semTitulo(outro) + '.');
            return isbn;
          },
        }),
        h('div', { class: 'acoes' }, botaoBusca()),
        texto('Editora', 'editora'),
        h('div', { class: 'fi-medidas' },
          texto('Ano', 'ano', inteiro(-3000, new Date().getFullYear() + 1, 'Um ano com até quatro números.')),
          texto('Páginas', 'paginas', inteiro(1, 20000, 'Só o número de páginas.')),
          texto('Idioma', 'idioma')),
        texto('Notas', 'notas', { controle: h('textarea', {}), ler: v => v }))),
    h('div', { class: 'fi-fim' }, h('button', { type: 'button', class: 'perigo', onclick: apagar }, icone('apagar', 20), 'Apagar livro')),
  ];

  const parar = aoMudar(() => {
    const novo = lerLivro(id);
    if (!novo) { folha.fechar(); aviso('Este livro saiu da estante: foi apagado em outro aparelho ou se juntou a uma anotação que já existia.', { tempo: 7000 }); return; }
    atual = novo;
    titulo.textContent = semTitulo(atual);
    for (const p of partes) p();
  });
  const folha = abrirFolha(semTitulo(atual), conteudo, { aoFechar: () => {
    fechada = true; parar(); escoar();
    document.removeEventListener('visibilitychange', escoar); removeEventListener('pagehide', escoar);
  } });
  // quem escreve e já sai do app não espera a pausa de guardar
  const escoar = () => { for (const f of [...pendentes]) f(); };
  document.addEventListener('visibilitychange', escoar); addEventListener('pagehide', escoar);
  folha.el.classList.add('fi-ficha');
  const titulo = folha.el.querySelector('header h2');
  titulo.after(guardado);
  pintarTopo();
  return folha;
}

/** Móvel, prateleira e posição, contando a partir de 1. */
export function onde(l) {
  const movel = l.local && biblioteca().moveis.find(m => m.id === l.local.movelId);
  if (!descreverLocal(l.local, biblioteca().moveis)) return null; // o móvel ou a prateleira não existe mais
  return h('p', { class: 'fi-onde' }, h('strong', {}, movel.nome), h('br'), `Prateleira ${l.local.prateleira + 1} de cima para baixo, livro ${l.local.posicao + 1} da esquerda para a direita`);
}
