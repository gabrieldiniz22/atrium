// Leitor de código de barras pela câmera, em modo contínuo: um livro atrás do outro, sem tocar na tela.
import { normalizarISBN } from './modelo.js';
import { h, icone, aviso } from './ui.js';

/**
 * Decide o que fazer com cada leitura. Função pura no tempo: recebe o texto e o instante em ms.
 * O leitor devolve o mesmo código várias vezes por segundo enquanto ele está no quadro; aqui ele conta uma vez
 * e só volta a contar depois de `sumir` ms sem ser visto.
 */
export function criarFiltro({ sumir = 2500, entreAvisos = 3000 } = {}) {
  const vistos = new Map();
  let avisado = -Infinity;
  const filtro = (texto, agora) => {
    const s = String(texto ?? '').trim(), antes = vistos.get(s);
    if (antes != null && agora - antes < sumir) { vistos.set(s, agora); return null; }
    const isbn = /^97[89]\d{10}$/.test(s) ? normalizarISBN(s) : null;
    if (isbn) { vistos.set(s, agora); return { tipo: 'livro', isbn }; }
    if (/^97[89]/.test(s)) return null; // leitura torta de um ISBN: o próximo quadro acerta
    if (agora - avisado < entreAvisos) return null;
    avisado = agora;
    return { tipo: 'estranho' };
  };
  filtro.esquecer = texto => vistos.delete(String(texto));
  return filtro;
}

/* ---------- EAN-13 ----------
   A biblioteca tem um defeito no EAN-13: ela só acha o começo do código quando não há nada escuro à esquerda dele
   na mesma linha. Em contracapa colorida, com o código em uma etiqueta branca, não lê nunca (medido com a versão
   de vendor/). No iPhone não existe outro leitor, então este aqui trabalha ao lado dela, na imagem inteira da câmera. */

const L = ['3211', '2221', '2122', '1411', '1132', '1231', '1114', '1312', '1213', '3112'].map(p => [...p].map(Number));
const DIGITOS = [...L.map((p, n) => ({ n, par: 0, p })), ...L.map((p, n) => ({ n, par: 1, p: [...p].reverse() }))];
const PRIMEIRO = ['000000', '001011', '001101', '001110', '010011', '011001', '011100', '010101', '010110', '011010'];

/** Larguras alternadas de claro e escuro em uma linha de cinzas. A fronteira é o meio do caminho entre cada pico e o vale seguinte. */
function larguras(linha, n) {
  let menor = 255, maior = 0;
  for (let i = 0; i < n; i++) { if (linha[i] < menor) menor = linha[i]; if (linha[i] > maior) maior = linha[i]; }
  const minimo = Math.max(14, (maior - menor) * .16);
  if (maior - menor < 40) return null;
  const extremos = []; // [posição, valor], alternando pico e vale
  let alto = 0, baixo = 0, subindo = null;
  for (let i = 1; i < n; i++) {
    if (linha[i] > linha[alto]) alto = i;
    if (linha[i] < linha[baixo]) baixo = i;
    if (subindo !== false && linha[i] < linha[alto] - minimo) { extremos.push(alto); subindo = false; baixo = i; }
    else if (subindo !== true && linha[i] > linha[baixo] + minimo) { extremos.push(baixo); subindo = true; alto = i; }
  }
  if (subindo !== null) extremos.push(subindo ? alto : baixo); // o último ainda não tinha sido confirmado
  if (extremos.length < 59) return null;
  const bordas = [];
  for (let k = 1; k < extremos.length; k++) {
    const a = extremos[k - 1], b = extremos[k], meio = (linha[a] + linha[b]) / 2, desce = linha[b] < linha[a];
    let i = a + 1;
    while (i < b && (desce ? linha[i] > meio : linha[i] < meio)) i++;
    bordas.push(i - 1 + (linha[i - 1] - meio) / ((linha[i - 1] - linha[i]) || 1));
  }
  const w = [bordas[0]];
  for (let k = 1; k < bordas.length; k++) w.push(bordas[k] - bordas[k - 1]);
  w.push(n - bordas.at(-1));
  return { w, escuro: linha[extremos[0]] < linha[extremos[1]] ? 0 : 1 }; // `escuro`: índice da primeira faixa escura
}

function digito(w, k, invertido) {
  const v = [0, 1, 2, 3].map(j => w[invertido ? k + 3 - j : k + j]), t = v[0] + v[1] + v[2] + v[3];
  let melhor = null, custo = Infinity, segundo = Infinity;
  for (const d of DIGITOS) {
    let c = 0;
    for (let j = 0; j < 4; j++) c += (v[j] * 7 / t - d.p[j]) ** 2;
    // a soma de barra e espaço vizinhos não muda quando a impressão ou o desfoque engordam as barras
    for (let j = 0; j < 3; j++) c += 2 * ((v[j] + v[j + 1]) * 7 / t - d.p[j] - d.p[j + 1]) ** 2;
    if (c < custo) { segundo = custo; custo = c; melhor = d; } else if (c < segundo) segundo = c;
  }
  return custo < 2.2 && custo < segundo * .75 ? melhor : null;
}

/** Tenta ler um EAN-13 nas 59 faixas a partir de `k`: 3 de guarda, 6 dígitos, 5 no meio, 6 dígitos, 3 de guarda. */
function codigoEm(w, k) {
  let total = 0;
  for (let j = k; j < k + 59; j++) total += w[j];
  const m = total / 95, um = j => Math.abs(w[j] / m - 1) < .75;
  if (m < 1 || w[k - 1] < 4 * m || w[k + 59] < 4 * m) return null; // margem branca dos dois lados
  for (const j of [0, 1, 2, 27, 28, 29, 30, 31, 56, 57, 58]) if (!um(k + j)) return null;
  const posicoes = [3, 7, 11, 15, 19, 23, 32, 36, 40, 44, 48, 52];
  for (const virado of [false, true]) { // o livro pode estar de cabeça para baixo
    const ds = (virado ? [...posicoes].reverse() : posicoes).map(p => digito(w, k + p, virado));
    if (ds.some(d => !d) || ds.slice(6).some(d => d.par)) continue;
    const primeiro = PRIMEIRO.indexOf(ds.slice(0, 6).map(d => d.par).join(''));
    if (primeiro < 0) continue;
    const c = primeiro + ds.map(d => d.n).join('');
    if ([...c].reduce((t, x, i) => t + +x * (i % 2 ? 3 : 1), 0) % 10 === 0) return c;
  }
  return null;
}

/**
 * O EAN-13 que aparece em uma imagem RGBA, ou null. Percorre linhas deitadas e em pé;
 * só vale o código que sai igual em duas linhas, para uma leitura torta não virar cadastro.
 */
export function lerEAN13({ data, width, height }, linhas = 26) {
  const votos = new Map();
  for (const deitada of [true, false]) {
    const n = deitada ? width : height, outro = deitada ? height : width;
    if (n < 95) continue;
    const cinza = new Float32Array(n), passo = deitada ? 4 : width * 4, lado = deitada ? width * 4 : 4;
    for (let k = 0; k < linhas; k++) {
      const meio = Math.floor(outro * (k + .5) / linhas);
      cinza.fill(0);
      for (const d of [-1, 0, 1]) { // média de três linhas vizinhas: menos granulado
        const y = Math.min(outro - 1, Math.max(0, meio + d));
        for (let i = 0, p = y * lado; i < n; i++, p += passo) cinza[i] += (data[p] * .3 + data[p + 1] * .59 + data[p + 2] * .11) / 3;
      }
      const f = larguras(cinza, n);
      if (!f) continue;
      for (let j = f.escuro || 2; j + 59 < f.w.length; j += 2) {
        const c = codigoEm(f.w, j);
        if (!c) continue;
        votos.set(c, (votos.get(c) || 0) + 1);
        if (votos.get(c) > 1) return c;
        break;
      }
    }
  }
  return null;
}

/* ---------- câmera ---------- */

/** O que dizer quando a câmera não abre: sempre o próximo passo. */
export function explicarErro(erro, { seguro = true, iphone = false } = {}) {
  const s = String(erro?.name || '') + ' ' + String(erro?.message || erro || '');
  if (!seguro) return 'A câmera só abre em endereço seguro, que começa com https. Abra o app pelo endereço publicado ou digite o ISBN.';
  if (/NotAllowed|Permission|denied/i.test(s)) {
    return iphone ? 'A câmera está bloqueada. No iPhone, abra Ajustes, procure Safari, toque em Câmera e escolha Permitir. Depois volte aqui e tente de novo.'
      : 'A câmera está bloqueada para este site. Libere a câmera nas permissões do navegador, ao lado do endereço, e tente de novo.';
  }
  if (/NotFound|DevicesNotFound|Overconstrained|Requested device/i.test(s)) return 'Nenhuma câmera encontrada neste aparelho. Digite o ISBN ou o título.';
  if (/NotReadable|TrackStart|in use|Could not start/i.test(s)) return 'Outro aplicativo está usando a câmera. Feche esse aplicativo e tente de novo.';
  if (/biblioteca/.test(s)) return 'O leitor não carregou. Verifique a internet e tente de novo.';
  return 'A câmera não abriu. Tente de novo ou digite o ISBN.';
}

let carga = null;
const carregarLeitor = () => carga || (carga = new Promise((ok, erro) => {
  if (globalThis.Html5Qrcode) return ok();
  const s = h('script', { src: 'vendor/html5-qrcode.min.js' });
  s.onload = () => ok();
  s.onerror = () => { carga = null; s.remove(); erro(new Error('biblioteca do leitor não carregou')); };
  document.head.append(s);
}));

const limite = (promessa, ms, texto) => new Promise((ok, erro) => {
  const t = setTimeout(() => erro(new Error(texto)), ms);
  promessa.then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); erro(e); });
});

let contador = 0;
let anterior = Promise.resolve(); // o próximo leitor só abre a câmera depois que este a soltou

/**
 * Abre a câmera dentro de `el` e chama `aoLer(isbn13)` uma vez por livro.
 * Se `aoLer` devolver false, ou uma promessa que falha, a leitura não valeu e o código pode ser lido de novo.
 * O sinal de lido só aparece depois que a promessa cumpre, ou seja, com o livro já guardado.
 * Devolve `{parar()}`, que funciona a qualquer momento, inclusive com a câmera ainda abrindo.
 */
export function iniciarLeitor(el, aoLer) {
  const regiao = h('div', { class: 'ad-visor-video', id: 'leitor-' + ++contador });
  const visor = h('div', { class: 'ad-visor' }, regiao, h('span', { class: 'ad-visor-certo', 'aria-hidden': 'true' }, icone('certo', 56)));
  const dica = h('p', { class: 'ad-visor-dica', role: 'status' }, 'Abrindo a câmera');
  const tentar = h('button', { type: 'button', hidden: true, onclick: () => { falhou = false; tentar.hidden = true; ajustar(); } }, 'Tentar de novo');
  el.replaceChildren(visor, dica, tentar);

  const filtro = criarFiltro();
  const DICA = 'Aponte para o código de barras da contracapa.';
  let cam = null, parado = false, falhou = false, volta = null, relogio = null, trava = null, proxima = null, cancelar = () => {};
  const tela = document.createElement('canvas'), pincel = tela.getContext('2d', { willReadFrequently: true });

  async function lido(texto) {
    if (parado) return;
    const r = filtro(texto, Date.now());
    if (!r) return;
    if (r.tipo === 'estranho') { aviso('Este código não é de livro'); return; }
    try { if (await aoLer(r.isbn) === false) { filtro.esquecer(r.isbn); return; } } catch { filtro.esquecer(r.isbn); return; }
    if (parado) return;
    try { navigator.vibrate?.(60); } catch { /* o aparelho não vibra */ }
    visor.classList.add('lido');
    dica.textContent = 'Lido. Pode apontar o próximo.';
    clearTimeout(relogio);
    relogio = setTimeout(() => { visor.classList.remove('lido'); if (cam) dica.textContent = DICA; }, 900);
  }

  /** Lê a faixa do meio na resolução da câmera, e não na do tamanho mostrado na tela, dez vezes por segundo. */
  function olhar() {
    const video = regiao.querySelector('video');
    if (video?.readyState >= 2 && video.videoWidth) {
      const w = video.videoWidth * .88, a = video.videoHeight * .6, escala = Math.min(1, 1280 / w);
      tela.width = Math.round(w * escala); tela.height = Math.round(a * escala);
      pincel.drawImage(video, (video.videoWidth - w) / 2, (video.videoHeight - a) / 2, w, a, 0, 0, tela.width, tela.height);
      const codigo = lerEAN13(pincel.getImageData(0, 0, tela.width, tela.height));
      if (codigo) lido(codigo);
    }
    proxima = setTimeout(olhar, 100);
  }

  async function abrir() {
    dica.textContent = 'Abrindo a câmera'; visor.classList.remove('com-erro');
    const seguro = globalThis.isSecureContext !== false && !!navigator.mediaDevices?.getUserMedia;
    let nova = null;
    try {
      if (!seguro) throw new Error('endereço sem https');
      await carregarLeitor();
      if (parado) return;
      const F = globalThis.Html5QrcodeSupportedFormats;
      nova = new globalThis.Html5Qrcode(regiao.id, { verbose: false, formatsToSupport: [F.EAN_13, F.UPC_A], experimentalFeatures: { useBarCodeDetectorIfSupported: true } });
      const simples = { fps: 5, aspectRatio: 4 / 3, disableFlip: true, qrbox: (l, a) => ({ width: Math.floor(l * .88), height: Math.max(60, Math.floor(a * .52)) }) };
      // resolução alta e foco contínuo: em 640 px as barras de um livro pequeno se juntam
      // sem aspectRatio aqui: a biblioteca o aplicaria depois de abrir, e isso desfaz a resolução pedida
      const { aspectRatio, ...resto } = simples, tamanho = { width: { ideal: 1920 }, height: { ideal: 1080 } };
      const alta = { ...resto, videoConstraints: { facingMode: 'environment', ...tamanho, advanced: [{ focusMode: 'continuous' }] } };
      const desistencia = new Promise((_, nao) => { cancelar = () => nao(new Error('leitor parado')); });
      const iniciar = cfg => Promise.race([limite(nova.start({ facingMode: 'environment' }, cfg, lido, () => {}), 20000, 'a câmera demorou demais'), desistencia]);
      try { await iniciar(alta); } catch (e) {
        // sem permissão, insistir só repetiria a pergunta; nos outros casos o aparelho pode ter recusado a resolução
        if (parado || /NotAllowed|Permission|denied|demorou/i.test(String(e?.name) + String(e?.message || e))) throw e;
        await iniciar(simples);
      }
      cam = nova;
      try { // aproxima um pouco, para não precisar encostar o celular no livro
        const faixa = regiao.querySelector('video')?.srcObject?.getVideoTracks()[0], pode = faixa?.getCapabilities?.() || {};
        // cada pedido substitui o anterior, então a resolução e o foco vão junto
        if (pode.zoom?.max >= 1.5) await faixa.applyConstraints({ ...tamanho, advanced: [{ zoom: 1.5 }, { focusMode: 'continuous' }] });
      } catch { /* sem zoom */ }
      if (!parado) { dica.textContent = DICA; olhar(); }
      trava = await navigator.wakeLock?.request('screen').catch(() => null); // a tela não apaga entre um livro e outro
    } catch (e) {
      soltar();
      if (parado) return;
      console.warn('leitor', e);
      falhou = true; visor.classList.add('com-erro');
      dica.textContent = explicarErro(e, { seguro, iphone: /iPhone|iPad/.test(navigator.userAgent) });
      tentar.hidden = !seguro;
    }
  }

  /** Desliga a câmera direto na fonte. Devolve verdadeiro quando havia vídeo para desligar. */
  function soltar() {
    const videos = [...regiao.querySelectorAll('video')].filter(v => v.srcObject);
    for (const v of videos) v.srcObject.getTracks().forEach(t => t.stop());
    return videos.length > 0;
  }
  async function fechar() {
    const c = cam; cam = null;
    clearTimeout(proxima);
    trava?.release().catch(() => {}); trava = null;
    try { await c.stop(); c.clear(); } catch { /* a biblioteca se perde quando a tela já mudou; a câmera é solta aqui embaixo */ }
    soltar();
  }

  // Um laço só abre e fecha, até a câmera ficar como deve estar. Assim "parar" durante a abertura não se perde.
  const deveAbrir = () => !parado && !falhou && !document.hidden;
  function ajustar() {
    volta ||= (async () => {
      await anterior;
      while (deveAbrir() !== !!cam) await (cam ? fechar() : abrir());
      volta = null;
    })();
    return volta;
  }
  // ao voltar para a página a câmera reabre, também quando a pessoa foi aos ajustes liberar a permissão
  const aoTrocarDePagina = () => { if (!document.hidden) { falhou = false; tentar.hidden = true; } ajustar(); };
  document.addEventListener('visibilitychange', aoTrocarDePagina);
  ajustar();

  return {
    parar() {
      if (parado) return volta || Promise.resolve();
      parado = true;
      clearTimeout(relogio);
      document.removeEventListener('visibilitychange', aoTrocarDePagina);
      // Parar com a câmera abrindo: o vídeo ainda vai aparecer, então ele espera em um abrigo fora da tela e é desligado assim que chega.
      const abrigo = h('div', { class: 'ad-abrigo', 'aria-hidden': 'true' }, regiao);
      document.body.append(abrigo);
      el.replaceChildren();
      const vigia = cam ? null : setInterval(() => { if (soltar()) cancelar(); }, 50);
      const calar = e => { if (/play\(\)/.test(e.reason?.message)) e.preventDefault(); }; // o play() interrompido pela troca de tela
      addEventListener('unhandledrejection', calar);
      const fim = ajustar().finally(() => { clearInterval(vigia); abrigo.remove(); setTimeout(() => removeEventListener('unhandledrejection', calar), 500); });
      anterior = fim.catch(() => {});
      return fim;
    },
  };
}
