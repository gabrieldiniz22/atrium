/* O Atrium abre sem internet.
   - A página: rede primeiro, com até 3 segundos de espera; sem resposta, a última guardada.
   - Os demais arquivos do app: do aparelho; se faltar algum, da rede, e fica guardado.
   - Outros endereços (planilha, bases de livros, capas) nunca passam por aqui nem ficam guardados.
   Mudou qualquer arquivo do app? Execute `npm run versao`: é a VERSAO nova que faz os aparelhos baixarem tudo de novo.
   Arquivo novo entra em ARQUIVOS; testes/sincronizacao.test.js confere. */
'use strict';
const VERSAO = '91e5662137';
const ARQUIVOS = [
  './',
  './manifest.json',
  './css/base.css', './css/adicionar.css', './css/estante.css', './css/ajustes.css', './css/ligar.css', './css/trilhas.css', './css/aprendizados.css', './css/atrio.css',
  './fontes/literata.woff2', './fontes/literata-titulo.woff2', './fontes/literata-grego.woff2', './fontes/atrium-texto.woff2', './imagens/cupula.webp',
  './icones/icone.svg', './icones/apple-touch-icon.png', './icones/icone-192.png', './icones/icone-512.png', './icones/icone-mascara-512.png',
  './js/app.js', './js/modelo.js', './js/dados.js', './js/ui.js',
  './js/busca.js', './js/leitor.js', './js/cor.js', './js/importar.js',
  './js/ordenar.js', './js/epocas.js', './js/arrumar.js', './js/trilhas.js', './js/questoes.js', './js/skoob.js', './js/vitrine.js',
  './js/sincronizar.js', './js/copia.js', './js/instalar.js', './js/qr.js', './js/ligar.js', './js/exemplo.js', './js/arquivos.js',
  './js/atrio/acervo.js', './js/atrio/arquitetura.js', './js/atrio/cena.js', './js/atrio/emblemas.js', './js/atrio/encadernar.js', './js/atrio/figuras.js', './js/atrio/glsl.js', './js/atrio/jardim.js',
  './js/atrio/letras.js', './js/atrio/mosaico.js', './js/atrio/paginas.js', './js/atrio/planta.js', './js/atrio/sorteio.js', './js/atrio/tracos.js', './js/atrio/volume.js',
  './js/telas/estante.js', './js/telas/atrio.js', './js/telas/adicionar.js', './js/telas/ficha.js', './js/telas/arrumar.js', './js/telas/ajustes.js', './js/telas/pecas.js', './js/telas/completar.js', './js/telas/trilhas.js', './js/telas/passo.js', './js/telas/tabua.js',
  './js/telas/aprendizados.js', './js/telas/pergunta.js', './js/telas/voz.js', './js/telas/skoob.js',
  './vendor/html5-qrcode.min.js', './vendor/three.min.js',
];

// o endereço entra no nome: outro app publicado na mesma conta do GitHub Pages divide as caixas com este
const PREFIXO = 'estante:' + new URL(self.registration.scope).pathname + ':';
const CAIXA = PREFIXO + VERSAO;
const ESPERA_PAGINA = 3000;

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CAIXA);
    // tudo ou nada: com sinal ruim a instalação falha, a versão que já está no aparelho continua inteira
    // e o navegador tenta de novo depois. `reload` não aceita cópia velha do navegador.
    await c.addAll(ARQUIVOS.map(u => new Request(u, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith(PREFIXO) && k !== CAIXA) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const { request: req } = e, url = new URL(req.url), base = new URL(self.registration.scope);
  if (req.method !== 'GET' || url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) return;
  if (req.mode !== 'navigate') { e.respondWith(arquivo(req)); return; }
  // só a página do app; abrir README.md pelo navegador, por exemplo, segue direto para a rede
  if ([base.pathname, base.pathname + 'index.html'].includes(url.pathname)) e.respondWith(pagina(req, e));
});

async function pagina(req, e) {
  const c = await caches.open(CAIXA);
  const rede = fetch(req).then(async r => { if (r.ok && !r.redirected) await c.put('./', r.clone()); return r; });
  e.waitUntil(rede.catch(() => {}));      // resposta que chega depois da espera ainda serve para a próxima vez
  const demora = new Promise(ok => setTimeout(ok, ESPERA_PAGINA));
  const r = await Promise.race([rede, demora]).catch(() => null);
  if (r?.ok) return r;
  return (await c.match('./')) || rede;
}

async function arquivo(req) {
  const c = await caches.open(CAIXA);
  const guardado = await c.match(req);
  if (guardado) return guardado;
  const r = await fetch(req);
  if (r.ok && r.type === 'basic') await c.put(req, r.clone());
  return r;
}
