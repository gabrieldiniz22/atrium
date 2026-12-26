// Leva as mudanças deste aparelho para a planilha e traz as dos outros.
// Nada é dado como enviado antes de o servidor confirmar; o que falhou continua pendente e vai na próxima vez.
import * as D from './dados.js';
import { limparBiblioteca, unirBibliotecas } from './copia.js';
import './instalar.js';

const PREF = 'sincronizacao';        // {url, chave, desde, completa, ultima, formato}, só neste aparelho
const TIPOS = ['livro', 'trilha', 'questoes'];   // o que este app entende: o servidor não manda o resto a quem não disse que sabe ler
const FORMATO = 2;                   // sobe com um tipo novo: a primeira conversa depois de atualizar o app compara tudo outra vez
const LOTE_LIVROS = 200, LOTE_CARACTERES = 1000000;
const LIMITE_LIVRO = 49000;          // o mesmo de MAX_CELULA em servidor/Codigo.gs
const DEPOIS_DE_MUDAR = 2000, ESPERA_MINIMA = 5000, ESPERA_MAXIMA = 300000, TEMPO_LIMITE = 90000;

/* ---------- mensagens ---------- */

// `insistir`: o app tenta de novo sozinho. Os outros erros precisam da pessoa.
const ERROS = {
  REDE: { insistir: true, texto: 'Não consegui falar com a planilha. Confira a internet. Se ela está boa, veja se a implantação dá acesso a qualquer pessoa.' },
  OCUPADO: { insistir: true, texto: 'A planilha está ocupada com outro aparelho. Vou tentar de novo em instantes.' },
  GOOGLE: { insistir: true, texto: 'O Google não respondeu direito. Vou tentar de novo em instantes.' },
  FALHA: { insistir: true, texto: 'O servidor encontrou um problema na planilha. Vou tentar de novo. Se continuar, veja Execuções no Apps Script.' },
  APARELHO: { insistir: true, texto: 'Não consegui guardar neste aparelho. Feche e abra o app. Se continuar, libere espaço.' },
  RESPOSTA: { texto: 'O endereço respondeu, mas não é o servidor do Atrium. Confira se a implantação dá acesso a qualquer pessoa e conecte de novo.' },
  CHAVE_INVALIDA: { texto: 'A planilha não aceitou a chave. Ela pode ter sido trocada: abra o link de conexão novo neste aparelho.' },
  NAO_CONFIGURADO: { texto: 'A planilha ainda não está pronta. Nela, use o menu Atrium > Configurar.' },
};
const PADRAO = { texto: 'O servidor não entendeu o pedido. Publique a versão nova de Codigo.gs na planilha e tente de novo.' };

class Falha extends Error {
  constructor(codigo) { const e = ERROS[codigo] || PADRAO; super(e.texto); this.codigo = codigo; this.insistir = !!e.insistir; }
}

/* ---------- conexão ---------- */

export const conexao = () => D.preferencia(PREF);
const guardar = parcial => D.salvarPreferencia(PREF, { ...conexao(), ...parcial });

/** Aceita só o endereço de um Apps Script publicado. Devolve a forma curta ou lança um erro com a explicação. */
export function validarEndereco(texto) {
  const s = String(texto ?? '').trim();
  // conta de empresa: o Google mostra /a/macros/dominio/s/, mas o mesmo servidor atende na forma curta
  const m = /^https:\/\/script\.google\.com\/(?:macros|a\/macros\/[a-z0-9.-]+)\/s\/([\w-]+)\/exec$/i.exec(s);
  if (m) return `https://script.google.com/macros/s/${m[1]}/exec`;
  if (/\/dev$/.test(s)) throw new Error('Este é o endereço de teste. Use o que termina em /exec.');
  throw new Error('O endereço precisa ser o do servidor, no formato https://script.google.com/macros/s/.../exec');
}

const paraBase64url = t => btoa(String.fromCharCode(...new TextEncoder().encode(t))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deBase64url = t => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));

/** Endereço que liga outro aparelho. `pagina` é o endereço do app, sem o que vem depois do #. */
export const montarLink = ({ url, chave }, pagina) => `${pagina.split(/[?#]/)[0]}#ajustes?conectar=${paraBase64url(JSON.stringify({ url, chave }))}`;

/** Lê o link inteiro ou só o código do fim. Devolve {url, chave} ou lança um erro com a explicação. */
export function lerLink(texto) {
  const s = String(texto ?? '').trim();
  if (!s) throw new Error('Cole o link de conexão.');
  const codigo = /[?&]conectar=([\w-]+)=*$/.exec(s)?.[1] || (/^[\w-]{40,}$/.test(s) ? s : '');
  let d = null;
  try { d = JSON.parse(deBase64url(codigo)); } catch { /* cai na mensagem abaixo */ }
  if (!d || typeof d !== 'object') throw new Error('O link está incompleto. Copie de novo, do começo ao fim.');
  return validarConexao(d);
}

export function validarConexao({ url, chave }) {
  const c = String(chave ?? '').trim();
  const endereco = validarEndereco(url);
  if (!/^[\w-]{32,200}$/.test(c)) throw new Error('A chave está incompleta. Copie de novo, do começo ao fim.');
  return { url: endereco, chave: c };
}

/** Confere o endereço e a chave com o servidor e só então guarda. Se falhar, a conexão que havia continua valendo. */
export async function conectar(dados, { fetch = globalThis.fetch, seguir = () => true } = {}) {
  const nova = validarConexao(dados);
  // `desde` lá na frente: o servidor confirma a chave sem mandar livro nenhum
  await pedir(nova, { desde: Number.MAX_SAFE_INTEGER, livros: [], biblioteca: null }, fetch);
  if (!seguir()) return situacao();   // a pessoa cancelou enquanto o servidor respondia
  geracao++;
  await D.salvarPreferencia(PREF, { ...nova, desde: 0, completa: false, ultima: 0, formato: FORMATO });
  await rodando;
  return sincronizar({ fetch });
}

/** Este aparelho para de sincronizar. Os livros ficam nele e na planilha. */
export async function desligar() {
  geracao++;
  clearTimeout(relogio); relogio = null;
  falha = null; recusados = [];
  await D.salvarPreferencia(PREF, null);
  avisar();
}

/** Compara tudo de novo com a planilha, para quando alguém mexeu nela à mão ou restaurou uma versão antiga. */
export async function conferirTudo(opcoes) {
  if (!conexao()) return situacao();
  geracao++;
  await guardar({ desde: 0, completa: false });
  await rodando;
  return sincronizar(opcoes);
}

/* ---------- situação ---------- */

let rodando = null, geracao = 0, relogio = null, tentativas = 0, falha = null, recusados = [], faltam = 0;
const ouvintes = new Set();

/**
 * {estado: 'desligada' | 'em dia' | 'enviando' | 'sem conexão' | 'erro', texto, pendentes, ultima, reconectar}
 * `texto` explica o que houve e o que fazer; `reconectar` diz que só um link novo resolve.
 */
export function situacao() {
  const c = conexao();
  if (!c) return { estado: 'desligada', texto: 'Os livros estão guardados só neste aparelho.', pendentes: 0, ultima: null };
  const p = D.pendentes(), pendentes = Math.max(p.livros.length + (p.biblioteca ? 1 : 0), faltam);
  const base = { pendentes, ultima: c.ultima || null };
  if (rodando) return { ...base, estado: 'enviando', texto: '' };
  if (falha) return { ...base, estado: falha.codigo === 'REDE' ? 'sem conexão' : 'erro', texto: falha.message, reconectar: ['CHAVE_INVALIDA', 'RESPOSTA'].includes(falha.codigo) };
  if (recusados.length) return { ...base, estado: 'erro', texto: textoDosRecusados() };
  return { ...base, estado: pendentes ? 'enviando' : 'em dia', texto: '' };
}
export function aoMudarSituacao(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); }
function avisar() { if (!ouvintes.size) return; const s = situacao(); for (const f of [...ouvintes]) { try { f(s); } catch (e) { console.error(e); } } }

function textoDosRecusados() {
  const trilha = recusados.map(r => D.trilha(r.id)).find(Boolean);
  if (trilha) return `A trilha "${trilha.nome}" tem texto demais para a planilha e ficou só neste aparelho. Encurte as notas dela.`;
  const tema = recusados.map(r => D.tema(r.id)).find(Boolean);
  if (tema) return `O tema "${tema.nome}" tem texto demais para a planilha e ficou só neste aparelho. Encurte as explicações dele ou divida em dois.`;
  const nomes = recusados.map(r => D.livro(r.id)?.titulo || 'livro sem título');
  if (recusados.some(r => r.id === D.biblioteca().id)) return 'A lista de temas, móveis e autores ficou grande demais para a planilha. Apague o que não usa.';
  return nomes.length === 1
    ? `O livro "${nomes[0]}" tem texto demais para a planilha e ficou só neste aparelho. Encurte as notas dele.`
    : `${nomes.length} livros têm texto demais para a planilha e ficaram só neste aparelho. Encurte as notas deles: ${nomes.slice(0, 3).join(', ')}.`;
}

/* ---------- conversa com o servidor ---------- */

async function pedir({ url, chave }, corpo, fetch) {
  const controle = new AbortController();
  const limite = setTimeout(() => controle.abort(), TEMPO_LIMITE);
  let r, texto;
  try {
    // text/plain evita a consulta prévia do navegador, que o Apps Script não sabe responder
    r = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ acao: 'sincronizar', chave, tipos: TIPOS, ...corpo }),
      redirect: 'follow', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: controle.signal,
    });
    texto = await r.text();
  } catch { throw new Falha('REDE'); } finally { clearTimeout(limite); }
  let j = null;
  try { j = JSON.parse(texto); } catch { /* página do Google no lugar da resposta */ }
  if (!j) throw new Falha(r.status >= 500 || r.status === 429 ? 'GOOGLE' : 'RESPOSTA');
  if (j.ok !== true) throw new Falha(j.erro || 'RESPOSTA');
  if (!Number.isFinite(j.carimbo) || !Array.isArray(j.livros)) throw new Falha('RESPOSTA');
  return j;
}

/* ---------- uma sincronização inteira ---------- */

/** Nunca há duas ao mesmo tempo. O que mudar durante uma vai no fim dela. Devolve a situação; não lança erro. */
export function sincronizar({ fetch = globalThis.fetch } = {}) {
  if (!conexao()) return Promise.resolve(situacao());
  if (rodando) return rodando;
  clearTimeout(relogio); relogio = null;
  const minha = geracao;
  rodando = (async () => {
    let erro = null;
    try { await volta(fetch, minha); }
    catch (e) { erro = e instanceof Falha ? e : (console.error('sincronização', e), new Falha('APARELHO')); }
    rodando = null; faltam = 0;
    if (minha === geracao) {
      falha = erro;
      tentativas = erro ? tentativas + 1 : 0;
      if (erro?.insistir) agendar(espera());
    }
    avisar();
    return situacao();
  })();
  avisar();
  return rodando;
}

async function volta(fetch, minha) {
  // a pessoa pode trocar ou desligar a conexão no meio do caminho: daí em diante, nada mais vale desta volta
  const valer = () => { if (minha !== geracao) throw new Falha('CANCELADA'); };
  const falar = async corpo => { valer(); const r = await pedir(conexao(), corpo, fetch); valer(); return r; };
  const anotar = parcial => { valer(); return guardar(parcial); };
  recusados = [];
  if (conexao().formato !== FORMATO) await anotar({ formato: FORMATO, desde: 0, completa: false });
  const respondidos = new Set(), voltaram = new Set();
  const marca = o => o.id + '@' + o.alteradoEm;
  let extras = conexao().completa ? { livros: [], biblioteca: null } : await compararTudo(falar, anotar);

  for (let primeira = true; ; primeira = false) {
    const lote = proximoLote(extras, l => respondidos.has(marca(l)));
    if (!primeira && !lote.livros.length && !lote.biblioteca) {
      if (!conexao().completa) { await anotar({ completa: true }); continue; }
      break;
    }
    let mais;
    do {
      const { desde } = conexao();
      const r = await falar({ desde, juntar: true, ...lote });
      if (r.carimbo < desde) {
        // o contador voltou: é outra planilha no mesmo endereço, ou ela foi refeita
        await anotar({ desde: 0, completa: false });
        extras = await compararTudo(falar, anotar);
        break;
      }
      await D.mesclar({ livros: r.livros, biblioteca: r.biblioteca?.temas ? limparBiblioteca(r.biblioteca) : null });
      const naoForam = Array.isArray(r.recusados) ? r.recusados : [];
      recusados.push(...naoForam);
      const emConflito = Array.isArray(r.conflitos) ? r.conflitos : [];   // já junto pelo mesclar, sobe no próximo lote
      const recusou = o => naoForam.some(x => x.id === o.id) || emConflito.includes(o.id);
      await D.marcarEnviados({ livros: lote.livros.filter(l => !recusou(l)), biblioteca: lote.biblioteca && !recusou(lote.biblioteca) ? lote.biblioteca : null });
      for (const o of [...lote.livros, lote.biblioteca].filter(Boolean)) {
        // o que voltou por conflito tem direito a mais uma ida nesta volta, já sabendo o que o servidor tem
        if (emConflito.includes(o.id) && !voltaram.has(marca(o))) voltaram.add(marca(o)); else respondidos.add(marca(o));
      }
      // só agora: se algo acima falhar, a próxima vez pede de novo a partir do mesmo ponto
      await anotar({ desde: r.carimbo, ultima: Date.now() });
      mais = r.mais && r.carimbo > desde;
      lote.livros = []; lote.biblioteca = null;
      faltam = [...extras.livros, extras.biblioteca].filter(o => o && !respondidos.has(marca(o))).length;
      avisar();
    } while (mais);
  }
}

function proximoLote(extras, jaFoi) {
  const p = D.pendentes(), vistos = new Set(), livros = [];
  let tamanho = 0;
  for (const l of [...p.livros, ...extras.livros]) {
    if (vistos.has(l.id)) continue;       // pendente vem antes: é a versão mais nova
    vistos.add(l.id);
    if (jaFoi(l) || recusados.some(r => r.id === l.id)) continue;
    const n = JSON.stringify(l).length;
    if (n > LIMITE_LIVRO) { recusados.push({ id: l.id, motivo: 'GRANDE' }); continue; }
    if (livros.length >= LOTE_LIVROS || (livros.length && tamanho + n > LOTE_CARACTERES)) break;
    livros.push(l); tamanho += n;
  }
  const b = [p.biblioteca, extras.biblioteca].find(x => x && !jaFoi(x)) || null;
  return { livros, biblioteca: b };
}

/**
 * Primeira conversa com uma planilha: baixa tudo antes de enviar qualquer coisa e devolve o que falta nela.
 * Enviar primeiro faria a biblioteca vazia de um aparelho novo apagar os temas e móveis que já existem.
 */
async function compararTudo(falar, anotar) {
  const la = new Map();
  let r, biblioteca = null, desde = 0;
  do {
    r = await falar({ desde, livros: [], biblioteca: null });
    if (!desde && r.biblioteca) biblioteca = await acertarBiblioteca(r.biblioteca);
    await D.mesclar({ livros: r.livros });
    for (const l of r.livros) la.set(l.id, l);
    if (r.mais && !(r.carimbo > desde)) throw new Falha('RESPOSTA');
    desde = r.carimbo;
  } while (r.mais);
  await anotar({ desde });

  // apagado aqui e vivo lá: o apagamento aconteceu com outra planilha ligada
  const vivos = new Map(D.registros().map(l => [l.id, l])), esperando = new Set(D.pendentes().livros.map(l => l.id));
  for (const l of la.values()) if (!l.apagado && !vivos.has(l.id) && !esperando.has(l.id)) await D.apagarLivro(l.id);

  const livros = [...vivos.values()].filter(l => !(la.get(l.id)?.alteradoEm >= l.alteradoEm));
  faltam = livros.length;
  avisar();
  return { livros, biblioteca };
}

/** Decide com qual biblioteca este aparelho fica. Devolve a que precisa subir, ou null. */
async function acertarBiblioteca(vinda) {
  const minha = D.biblioteca();
  const maisNova = Math.max(Date.now(), minha.alteradoEm + 1, vinda.alteradoEm + 1);
  if (!Array.isArray(vinda.temas)) {
    // planilha nova: a deste aparelho é a primeira. O nome dado na planilha só cede a um nome escolhido no app.
    await D.mesclar({ biblioteca: { ...minha, nome: minha.alteradoEm ? minha.nome : vinda.nome || minha.nome, id: vinda.id, alteradoEm: maisNova } });
    return D.biblioteca();
  }
  const dela = limparBiblioteca(vinda);
  if (dela.id === minha.id) {
    await D.mesclar({ biblioteca: dela });
    return D.biblioteca().alteradoEm > dela.alteradoEm ? D.biblioteca() : null;
  }
  const juntas = unirBibliotecas(dela, minha, D.leituras());
  if (JSON.stringify(juntas) === JSON.stringify(dela) && dela.alteradoEm > minha.alteradoEm) { await D.mesclar({ biblioteca: dela }); return null; }
  await D.mesclar({ biblioteca: { ...juntas, alteradoEm: maisNova } });
  return D.biblioteca();
}

/* ---------- quando sincronizar ---------- */

const espera = () => Math.min(ESPERA_MAXIMA, ESPERA_MINIMA * 2 ** (tentativas - 1));
function agendar(ms) {
  clearTimeout(relogio);
  relogio = setTimeout(() => { relogio = null; sincronizar(); }, ms);
  relogio.unref?.();      // nos testes, não segura o Node aberto
}

const A_CADA = 60000;
const recente = () => Date.now() - (conexao()?.ultima || 0) < 10000;

let ligada = false;
export function iniciarSincronizacao() {
  if (ligada) return;
  ligada = true;
  D.aoMudar(({ deFora }) => {
    if (deFora || !conexao()) return;
    // depois de um erro, a espera que já está contando continua: cada mudança não vira uma tentativa nova
    if (!(falha?.insistir && relogio)) agendar(DEPOIS_DE_MUDAR);
    avisar();
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sincronizar(); });
  addEventListener('online', () => sincronizar());
  // com o computador aberto ao lado do celular, o que muda em um precisa aparecer no outro sem ninguém tocar em nada
  addEventListener('focus', () => { if (!recente()) sincronizar(); });
  const batida = setInterval(() => { if (document.visibilityState === 'visible' && !relogio && !recente()) sincronizar(); }, A_CADA);
  batida.unref?.();
  sincronizar();
}
