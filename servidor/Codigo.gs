/**
 * Atrium, lado da planilha. Cole este arquivo inteiro em Extensões > Apps Script.
 * O passo a passo está em servidor/LEIA-ME.md.
 *
 * Aba "Bibliotecas": uma linha por biblioteca, com o resumo da chave (nunca a chave).
 * Aba "Livros": uma linha por livro. As primeiras colunas são para ler; a verdade é o JSON da última.
 *
 * Carimbo: contador que sobe a cada registro gravado. Cada aparelho guarda o último que recebeu
 * e pede o que veio depois, então relógio errado em um aparelho não esconde mudança de outro.
 */

// Opcional: o endereço do app, para o link de conexão. Vazio, a planilha pergunta uma vez.
var ENDERECO_DO_APP = '';

var ABA_BIBLIOTECAS = 'Bibliotecas';
var ABA_LIVROS = 'Livros';

var MAX_PEDIDO = 3000000;       // caracteres por pedido
var MAX_LIVROS = 500;           // livros por pedido
var MAX_CELULA = 49000;         // o Google aceita até 50 mil caracteres por célula
var PAGINA_LIVROS = 400;        // livros por resposta
var PAGINA_CARACTERES = 2000000;
var ESPERA_TRAVA = 20000;       // ms

// formato '@' é texto: nele o ISBN não vira número e a planilha não interpreta nada
var COLUNAS_BIBLIOTECAS = [
  ['id', '@', 120], ['nome', '@', 200], ['resumo da chave', '@', 160],
  ['dados', '@', 300], ['alteradoEm', '0', 120], ['recebidoEm', '0', 90]
];
var COLUNAS_LIVROS = [
  ['Título', '@', 280], ['Autores', '@', 200], ['Tema', '@', 150], ['Status', '@', 90], ['Trilha', '@', 130],
  ['ISBN', '@', 120], ['Altura (cm)', '0.0', 80], ['Largura (cm)', '0.0', 80], ['Espessura (cm)', '0.0', 100],
  ['Cor', '@', 80], ['Editora', '@', 150], ['Ano', '0', 60], ['Páginas', '0', 70], ['Local', '@', 220],
  ['id', '@', 120], ['biblioteca', '@', 120], ['alteradoEm', '0', 120], ['recebidoEm', '0', 90],
  ['apagado', '@', 70], ['dados', '@', 200]
];
// posição das colunas, contando a partir de 1
var B = { id: 1, nome: 2, resumo: 3, dados: 4, alteradoEm: 5, recebidoEm: 6 };
var L = { local: 14, id: 15, biblioteca: 16, alteradoEm: 17, recebidoEm: 18, apagado: 19, dados: 20 };
// tema de perguntas: aparelho que ainda não conhece este tipo o gravaria como livro em branco
var QUESTOES = 'questoes-';
var STATUS = { quero: 'Quero ler', lendo: 'Lendo', lido: 'Lido' };

/* ---------- entrada pela internet ---------- */

function doGet() {
  return ContentService.createTextOutput('Servidor do Atrium no ar.');
}

/** O corpo vem como text/plain com JSON: assim o navegador não faz a consulta prévia que o Apps Script não responde. */
function doPost(e) {
  var r;
  try { r = atender_(e); } catch (erro) { console.error(erro && erro.stack || erro); r = falha_('FALHA'); }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}

function falha_(codigo) { return { ok: false, erro: codigo }; }

function atender_(e) {
  var corpo = (e && e.postData && e.postData.contents) || '';
  if (corpo.length > MAX_PEDIDO) return falha_('PEDIDO_GRANDE');
  var p;
  try { p = JSON.parse(corpo); } catch (erro) { return falha_('PEDIDO_INVALIDO'); }
  if (!p || typeof p !== 'object') return falha_('PEDIDO_INVALIDO');

  var planilha = planilha_();
  if (!planilha.getSheetByName(ABA_BIBLIOTECAS) || !planilha.getSheetByName(ABA_LIVROS)) return falha_('NAO_CONFIGURADO');
  // a chave vem antes de tudo: sem ela, nenhum pedido chega a prender a trava nem descobre nada
  if (!acharPorChave_(planilha, p.chave)) return falha_('CHAVE_INVALIDA');
  if (p.acao !== 'sincronizar') return falha_('ACAO_DESCONHECIDA');
  var livros = p.livros == null ? [] : p.livros;
  if (!Array.isArray(livros)) return falha_('PEDIDO_INVALIDO');
  if (livros.length > MAX_LIVROS) return falha_('PEDIDO_GRANDE');

  return comTrava_(function () {
    var bib = acharPorChave_(planilha, p.chave);   // de novo, agora sem ninguém gravando ao mesmo tempo
    if (!bib) return falha_('CHAVE_INVALIDA');
    return sincronizar_(planilha, bib, Number(p.desde) || 0, livros, p.biblioteca, p.juntar === true, Array.isArray(p.tipos) && p.tipos.indexOf('questoes') >= 0);
  }) || falha_('OCUPADO');
}

/** Executa com a planilha só para si. Devolve null quando outro pedido está demorando demais. */
function comTrava_(fn) {
  var trava = LockService.getScriptLock();
  if (!trava.tryLock(ESPERA_TRAVA)) return null;
  try { return fn(); }
  finally {
    SpreadsheetApp.flush();   // o próximo pedido só pode ler depois que tudo foi gravado de fato
    trava.releaseLock();
  }
}

/* ---------- sincronização ---------- */

// `juntar`: o aparelho sabe juntar duas edições. O que mudou aqui depois de `desde` ele ainda não viu, então nada é
// gravado por cima: volta em `conflitos`, com a versão daqui na resposta, e o aparelho manda de novo já junto.
// `leQuestoes`: o aparelho conhece os temas de perguntas. A quem não conhece, eles não vão, e o que volta estragado não entra.
function sincronizar_(planilha, bib, desde, vindos, bibVinda, juntar, leQuestoes) {
  var aba = planilha.getSheetByName(ABA_LIVROS);
  var tecnicas = lerTecnicas_(aba);
  var carimbo = ultimoCarimbo_(planilha, tecnicas);
  var inicial = carimbo, recusados = [], conflitos = [];

  // biblioteca: vale a de alteradoEm maior. Id diferente é aparelho que ainda não baixou esta biblioteca.
  var devolverBib = bib.recebidoEm > desde;
  var bibEmConflito = juntar && bibVinda && bibVinda.id === bib.id && bib.dados && bib.recebidoEm > desde && !mesmoConteudo_(bib.dados, bibVinda);
  if (bibEmConflito) conflitos.push(bib.id);
  else if (bibVinda && typeof bibVinda === 'object') {
    var novaBib = bibVinda.id === bib.id ? escolher_(bib.dados, bib.alteradoEm, bibVinda) : null;
    if (novaBib) {
      var jsonBib = JSON.stringify(novaBib);
      if (jsonBib.length > MAX_CELULA) recusados.push({ id: bib.id, motivo: 'GRANDE' });
      else {
        var moveisAntes = bib.dados;
        bib.nome = texto_(novaBib.nome) || bib.nome;
        bib.dados = jsonBib; bib.alteradoEm = novaBib.alteradoEm; bib.recebidoEm = ++carimbo;
        gravarBiblioteca_(planilha, bib);
        if (nomesDosMoveis_(moveisAntes) !== nomesDosMoveis_(jsonBib)) reescreverLocais_(aba, tecnicas, bib);
        devolverBib = novaBib !== bibVinda;
      }
    } else devolverBib = devolverBib || !mesmoConteudo_(bib.dados, bibVinda);
  }

  // livros
  var linhaDe = Object.create(null);
  tecnicas.forEach(function (t) { if (t.biblioteca === bib.id && t.id) linhaDe[t.id] = t; });
  var candidatos = Object.create(null);
  vindos.forEach(function (v) {
    var id = v && typeof v === 'object' ? texto_(v.id) : '';
    if (!id || id.length > 100 || !(Number(v.alteradoEm) > 0)) { recusados.push({ id: id, motivo: 'INVALIDO' }); return; }
    if (id.indexOf(QUESTOES) === 0 && v.tipo !== 'questoes') return;
    v.bibliotecaId = bib.id;
    delete v._pendente;
    if (JSON.stringify(v).length > MAX_CELULA) { recusados.push({ id: id, motivo: 'GRANDE' }); return; }
    if (!candidatos[id] || candidatos[id].alteradoEm < v.alteradoEm) candidatos[id] = v;
  });
  var ids = Object.keys(candidatos);
  var empatados = ids.filter(function (id) { return linhaDe[id] && linhaDe[id].alteradoEm === Number(candidatos[id].alteradoEm); });
  var guardados = lerDados_(aba, empatados.map(function (id) { return linhaDe[id]; }));

  var moveis = moveisDe_(bib.dados), mudancas = [], jaTem = Object.create(null), perdeu = Object.create(null);
  ids.forEach(function (id) {
    var v = candidatos[id], t = linhaDe[id];
    if (juntar && t && t.recebidoEm > desde && (t.alteradoEm !== Number(v.alteradoEm) || !mesmoConteudo_(guardados[id], v))) { conflitos.push(id); return; }
    var fica = t ? escolher_(guardados[id], t.alteradoEm, v) : v;
    if (!fica) {
      if (t.alteradoEm > Number(v.alteradoEm)) perdeu[id] = true; else jaTem[id] = true;
      return;
    }
    if (fica === v) jaTem[id] = true;
    if (!t) { t = { linha: 0, id: id, biblioteca: bib.id }; tecnicas.push(t); linhaDe[id] = t; }
    t.alteradoEm = Number(fica.alteradoEm); t.recebidoEm = ++carimbo; t.apagado = !!fica.apagado;
    mudancas.push({ alvo: t, valores: linhaDoLivro_(fica, bib.id, t.recebidoEm, moveis) });
  });
  if (carimbo > inicial) guardarCarimbo_(carimbo);
  gravarLivros_(aba, mudancas);

  // resposta: o que mudou depois de `desde`, em ordem de carimbo, até encher a página
  var fila = tecnicas.filter(function (t) {
    return t.biblioteca === bib.id && t.id && (leQuestoes || String(t.id).indexOf(QUESTOES) !== 0) && !jaTem[t.id] && (t.recebidoEm > desde || perdeu[t.id]);
  }).sort(function (a, b) { return a.recebidoEm - b.recebidoEm; });
  var pagina = fila.slice(0, PAGINA_LIVROS), dados = lerDados_(aba, pagina);
  var livros = [], tamanho = 0, ate = 0;
  for (var i = 0; i < pagina.length; i++) {
    var json = dados[pagina[i].id] || '';
    if (livros.length && tamanho + json.length > PAGINA_CARACTERES) break;
    ate = i + 1;
    tamanho += json.length;
    var livro = ler_(json);
    if (livro) livros.push(livro); else console.error('Dados ilegíveis na linha ' + pagina[i].linha);
  }
  var mais = ate < fila.length;
  return {
    ok: true,
    carimbo: mais ? Math.max(desde, fila[ate - 1].recebidoEm) : carimbo,
    biblioteca: devolverBib ? paraOApp_(bib) : null,
    livros: livros,
    mais: mais,
    recusados: recusados,
    conflitos: conflitos
  };
}

/**
 * Vale o alteradoEm maior. Devolve o registro a gravar, ou null quando o que está guardado permanece.
 * No empate com conteúdo diferente fica o do servidor, com alteradoEm um acima: sem isso o aparelho
 * que perdeu o empate continuaria com a versão dele para sempre.
 */
function escolher_(jsonGuardado, alteradoEm, vindo) {
  var novo = Number(vindo.alteradoEm);
  if (!(novo >= 0)) return null;
  if (!jsonGuardado && novo >= alteradoEm) return vindo;
  if (novo > alteradoEm) return vindo;
  if (novo < alteradoEm || mesmoConteudo_(jsonGuardado, vindo)) return null;
  var fica = ler_(jsonGuardado);
  if (!fica) return vindo;
  fica.alteradoEm = alteradoEm + 1;
  return fica;
}

function mesmoConteudo_(json, objeto) { return ordenado_(ler_(json)) === ordenado_(objeto); }

/** JSON com os campos em ordem alfabética, para comparar conteúdo. */
function ordenado_(v) {
  if (v === undefined) return 'null';
  if (!v || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(ordenado_).join(',') + ']';
  return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + ordenado_(v[k]); }).join(',') + '}';
}

function ler_(json) {
  try { var v = JSON.parse(json); return v && typeof v === 'object' ? v : null; } catch (erro) { return null; }
}

function paraOApp_(bib) {
  // sem `temas`, o app sabe que nenhum aparelho enviou nada ainda
  var b = ler_(bib.dados) || { nome: bib.nome };
  b.id = bib.id;
  b.alteradoEm = bib.alteradoEm;
  return b;
}

/* ---------- carimbo ---------- */

/** O maior entre o guardado e o das abas: uma cópia da planilha não leva as propriedades do script. */
function ultimoCarimbo_(planilha, tecnicas) {
  var n = Number(PropertiesService.getScriptProperties().getProperty('carimbo')) || 0;
  tecnicas.forEach(function (t) { if (t.recebidoEm > n) n = t.recebidoEm; });
  lerBibliotecas_(planilha).forEach(function (b) { if (b.recebidoEm > n) n = b.recebidoEm; });
  return n;
}

function guardarCarimbo_(n) { PropertiesService.getScriptProperties().setProperty('carimbo', String(n)); }

/* ---------- aba Livros ---------- */

function lerTecnicas_(aba) {
  var n = aba.getLastRow() - 1;
  if (n < 1) return [];
  return aba.getRange(2, L.id, n, L.apagado - L.id + 1).getValues().map(function (v, i) {
    return { linha: i + 2, id: String(v[0]), biblioteca: String(v[1]), alteradoEm: Number(v[2]) || 0, recebidoEm: Number(v[3]) || 0, apagado: !!v[4] };
  });
}

/** Lê o JSON só do trecho da aba em que estão as linhas pedidas. Devolve {id: json}. */
function lerDados_(aba, itens) {
  var saida = Object.create(null);
  itens = itens.filter(function (t) { return t.linha > 0; });
  if (!itens.length) return saida;
  var linhas = itens.map(function (t) { return t.linha; });
  var de = Math.min.apply(null, linhas), ate = Math.max.apply(null, linhas);
  var valores = aba.getRange(de, L.dados, ate - de + 1, 1).getValues();
  itens.forEach(function (t) { saida[t.id] = String(valores[t.linha - de][0]); });
  return saida;
}

function linhaDoLivro_(v, bibliotecaId, recebidoEm, moveis) {
  if (v.tipo === 'trilha') v = comoLinha_(v);
  if (v.tipo === 'questoes') v = comoLinhaDeTema_(v);
  return [
    texto_(v.titulo), (Array.isArray(v.autores) ? v.autores : []).map(texto_).join(', '), texto_(v.tema),
    STATUS[v.status] || texto_(v.situacao), texto_(v.trilha), texto_(v.isbn), numero_(v.altura), numero_(v.largura), numero_(v.espessura),
    texto_(v.cor), texto_(v.editora), numero_(v.ano), numero_(v.paginas), localPorExtenso_(v.local, moveis),
    texto_(v.id), bibliotecaId, Number(v.alteradoEm), recebidoEm, v.apagado ? 'sim' : '', JSON.stringify(v.original || v)
  ];
}

/** A trilha de leitura ocupa uma linha entre os livros, com os passos por extenso. */
function comoLinha_(t) {
  var passos = (Array.isArray(t.passos) ? t.passos : []).map(function (p, i) { return (i + 1) + '. ' + texto_(p && (p.titulo || p.enunciado) || 'Passo em aberto'); });
  return {
    titulo: 'Trilha: ' + texto_(t.nome), situacao: t.encerradaEm ? 'Encerrada' : 'Aberta', trilha: passos.join(', ').slice(0, 1000),
    id: t.id, alteradoEm: t.alteradoEm, apagado: t.apagado, original: t
  };
}

/** O tema de perguntas também: o nome no título e as perguntas, na ordem, na coluna da trilha. */
function comoLinhaDeTema_(n) {
  var perguntas = (Array.isArray(n.perguntas) ? n.perguntas : []).map(function (p, i) { return (i + 1) + '. ' + texto_(p && p.texto); });
  return {
    titulo: 'Perguntas: ' + texto_(n.nome), trilha: perguntas.join(' ').slice(0, 1000),
    id: n.id, alteradoEm: n.alteradoEm, apagado: n.apagado, original: n
  };
}

/** Grava em bloco: as novas de uma vez no fim, as alteradas por trechos vizinhos. */
function gravarLivros_(aba, mudancas) {
  if (!mudancas.length) return;
  var novas = mudancas.filter(function (m) { return !m.alvo.linha; });
  var velhas = mudancas.filter(function (m) { return m.alvo.linha; }).sort(function (a, b) { return a.alvo.linha - b.alvo.linha; });

  var trechos = [];
  velhas.forEach(function (m) {
    var u = trechos[trechos.length - 1];
    if (u && m.alvo.linha === u.de + u.valores.length) u.valores.push(m.valores);
    else trechos.push({ de: m.alvo.linha, valores: [m.valores] });
  });
  if (trechos.length > 10) {
    // espalhadas demais: lê o trecho inteiro, troca as que mudaram e devolve em uma gravação só
    var de = velhas[0].alvo.linha, n = velhas[velhas.length - 1].alvo.linha - de + 1;
    var tudo = aba.getRange(de, 1, n, COLUNAS_LIVROS.length).getValues();
    velhas.forEach(function (m) { tudo[m.alvo.linha - de] = m.valores; });
    trechos = [{ de: de, valores: tudo }];
  }
  if (novas.length) {
    var fim = Math.max(1, aba.getLastRow());
    novas.forEach(function (m, i) { m.alvo.linha = fim + 1 + i; });
    trechos.push({ de: fim + 1, valores: novas.map(function (m) { return m.valores; }) });
  }
  trechos.forEach(function (t) { gravarBloco_(aba, t.de, 1, t.valores, COLUNAS_LIVROS); });
}

/** Única porta de gravação: põe o formato antes do valor e protege todo texto contra fórmula. */
function gravarBloco_(aba, linha, coluna, valores, colunas) {
  var falta = linha + valores.length - 1 - aba.getMaxRows();
  if (falta > 0) aba.insertRowsAfter(aba.getMaxRows(), falta);
  var formatos = colunas.slice(coluna - 1, coluna - 1 + valores[0].length).map(function (c) { return c[1]; });
  aba.getRange(linha, coluna, valores.length, valores[0].length)
    .setNumberFormats(valores.map(function () { return formatos; }))
    .setValues(valores.map(function (l) { return l.map(seguro_); }));
}

/** Texto que começa com = + - @ ou tabulação ganha um apóstrofo, que a planilha lê como "isto é texto". */
function seguro_(v) { return typeof v === 'string' && /^[=+\-@\t\r\n]/.test(v) ? "'" + v : v; }

function texto_(v) { return v == null ? '' : String(v).trim(); }
function numero_(v) { return typeof v === 'number' && isFinite(v) ? v : ''; }

function moveisDe_(jsonDaBiblioteca) {
  var b = ler_(jsonDaBiblioteca), nomes = {};
  (b && Array.isArray(b.moveis) ? b.moveis : []).forEach(function (m) { if (m && m.id) nomes[m.id] = texto_(m.nome) || 'Móvel sem nome'; });
  return nomes;
}
function nomesDosMoveis_(json) { return ordenado_(moveisDe_(json)); }

function localPorExtenso_(local, moveis) {
  if (!local || !local.movelId) return '';
  return (moveis[local.movelId] || 'Móvel removido') + ', prateleira ' + ((Number(local.prateleira) || 0) + 1);
}

/** Quando um móvel muda de nome, a coluna Local de todos os livros acompanha. */
function reescreverLocais_(aba, tecnicas, bib) {
  var meus = tecnicas.filter(function (t) { return t.biblioteca === bib.id; });
  if (!meus.length) return;
  var dados = lerDados_(aba, meus), moveis = moveisDe_(bib.dados);
  var coluna = aba.getRange(2, L.local, tecnicas.length, 1).getValues();
  meus.forEach(function (t) { var v = ler_(dados[t.id]); if (v) coluna[t.linha - 2] = [localPorExtenso_(v.local, moveis)]; });
  gravarBloco_(aba, 2, L.local, coluna, COLUNAS_LIVROS);
}

/* ---------- aba Bibliotecas e chaves ---------- */

function lerBibliotecas_(planilha) {
  var aba = planilha.getSheetByName(ABA_BIBLIOTECAS), n = aba ? aba.getLastRow() - 1 : 0;
  if (n < 1) return [];
  return aba.getRange(2, 1, n, COLUNAS_BIBLIOTECAS.length).getValues().map(function (v, i) {
    return { linha: i + 2, id: String(v[0]), nome: String(v[1]), resumo: String(v[2]), dados: String(v[3]), alteradoEm: Number(v[4]) || 0, recebidoEm: Number(v[5]) || 0 };
  }).filter(function (b) { return b.id; });
}

function gravarBiblioteca_(planilha, b) {
  gravarBloco_(planilha.getSheetByName(ABA_BIBLIOTECAS), b.linha, 1,
    [[b.id, b.nome, b.resumo, b.dados, b.alteradoEm, b.recebidoEm]], COLUNAS_BIBLIOTECAS);
}

function acharPorChave_(planilha, chave) {
  if (typeof chave !== 'string' || chave.length < 32 || chave.length > 200) return null;
  var achada = null;
  lerBibliotecas_(planilha).forEach(function (b) {
    var p = b.resumo.split(':');
    if (p.length === 2 && p[1].length === 64 && iguais_(resumir_(p[0], chave), p[1])) achada = b;
  });
  return achada;
}

/** Compara sem parar na primeira diferença, para o tempo de resposta não dar pistas. */
function iguais_(a, b) {
  var dif = a.length ^ b.length;
  for (var i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

function resumir_(sal, chave) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sal + chave, Utilities.Charset.UTF_8)
    .map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join('');
}

function aleatorio_() { return Utilities.getUuid().replace(/-/g, ''); }

function chaveNova_() {
  var chave = aleatorio_() + aleatorio_(), sal = aleatorio_();
  return { chave: chave, resumo: sal + ':' + resumir_(sal, chave) };
}

/* ---------- ações do dono ---------- */

/** Cria as abas e a primeira biblioteca. Pode ser executada de novo sem estragar nada. */
function configurar() {
  var planilha = planilha_();
  PropertiesService.getScriptProperties().setProperty('planilha', planilha.getId());
  prepararAba_(planilha, ABA_LIVROS, COLUNAS_LIVROS);
  prepararAba_(planilha, ABA_BIBLIOTECAS, COLUNAS_BIBLIOTECAS);
  if (lerBibliotecas_(planilha).length) { console.log('Tudo pronto. A biblioteca já existia e a chave dela não mudou.'); return null; }
  return criarBiblioteca('Minha biblioteca');
}

/** Cria uma biblioteca com chave própria. A chave aparece aqui uma vez; a planilha guarda só o resumo. */
function criarBiblioteca(nome) {
  var feita = criarBiblioteca_(nome);
  console.log('Biblioteca: ' + feita.nome + '\nChave (não será mostrada de novo): ' + feita.chave);
  return feita;
}

function criarBiblioteca_(nome) {
  var planilha = planilha_();
  if (!planilha.getSheetByName(ABA_BIBLIOTECAS)) throw new Error('Execute configurar primeiro.');
  var feita = comTrava_(function () {
    var nova = chaveNova_(), aba = planilha.getSheetByName(ABA_BIBLIOTECAS);
    var carimbo = ultimoCarimbo_(planilha, lerTecnicas_(planilha.getSheetByName(ABA_LIVROS))) + 1;
    var b = { linha: Math.max(1, aba.getLastRow()) + 1, id: Utilities.getUuid(), nome: texto_(nome) || 'Minha biblioteca', resumo: nova.resumo, dados: '', alteradoEm: 0, recebidoEm: carimbo };
    gravarBiblioteca_(planilha, b);
    guardarCarimbo_(carimbo);
    return { id: b.id, nome: b.nome, chave: nova.chave };
  });
  if (!feita) throw new Error('A planilha está ocupada. Tente de novo em um minuto.');
  return feita;
}

/** Troca a chave de uma biblioteca (pelo nome ou id). A chave antiga para de funcionar na hora. */
function trocarChave(nomeOuId) {
  var feita = trocarChave_(nomeOuId);
  console.log('Biblioteca: ' + feita.nome + '\nChave nova (não será mostrada de novo): ' + feita.chave);
  return feita;
}

// o menu usa as que terminam em _: a chave aparece na janela e não fica no registro
function trocarChave_(nomeOuId) {
  var planilha = planilha_();
  var feita = comTrava_(function () {
    var todas = lerBibliotecas_(planilha);
    var b = todas.length === 1 && !nomeOuId ? todas[0] : todas.filter(function (x) { return x.id === nomeOuId || x.nome === nomeOuId; });
    if (Array.isArray(b)) {
      if (b.length !== 1) throw new Error('Diga qual biblioteca, pelo id da aba Bibliotecas: ' + todas.map(function (x) { return x.nome + ' (' + x.id + ')'; }).join(', '));
      b = b[0];
    }
    var nova = chaveNova_();
    b.resumo = nova.resumo;
    gravarBiblioteca_(planilha, b);
    return { id: b.id, nome: b.nome, chave: nova.chave };
  });
  if (!feita) throw new Error('A planilha está ocupada. Tente de novo em um minuto.');
  return feita;
}

function planilha_() {
  return SpreadsheetApp.getActiveSpreadsheet()
    || SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('planilha'));
}

function prepararAba_(planilha, nome, colunas) {
  var titulos = colunas.map(function (c) { return c[0]; });
  var aba = planilha.getSheetByName(nome);
  if (aba) {
    var atuais = aba.getLastRow() ? aba.getRange(1, 1, 1, colunas.length).getValues()[0].map(String) : [];
    if (atuais.join('|') === titulos.join('|')) return aba;
    if (aba.getLastRow()) throw new Error('Já existe uma aba "' + nome + '" com outro conteúdo. Mude o nome dela e execute de novo.');
  } else aba = planilha.insertSheet(nome);
  // linhas de sobra desde o começo, para o formato e o risco dos apagados já alcançarem 3 mil livros
  if (nome === ABA_LIVROS && aba.getMaxRows() < 3001) aba.insertRowsAfter(aba.getMaxRows(), 3001 - aba.getMaxRows());
  if (aba.getMaxColumns() < colunas.length) aba.insertColumnsAfter(aba.getMaxColumns(), colunas.length - aba.getMaxColumns());
  colunas.forEach(function (c, i) {
    aba.getRange(1, i + 1, aba.getMaxRows(), 1).setNumberFormat(c[1]);
    aba.setColumnWidth(i + 1, c[2]);
  });
  aba.getRange(1, 1, 1, colunas.length).setNumberFormat('@').setValues([titulos]).setFontWeight('bold');
  aba.setFrozenRows(1);
  // só avisa: a planilha é para ler, quem muda os livros é o app
  aba.protect().setDescription('Mudanças feitas aqui não voltam para o app').setWarningOnly(true);
  if (nome === ABA_LIVROS) {
    var regra = SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$S2="sim"')
      .setStrikethrough(true).setFontColor('#999999')
      .setRanges([aba.getRange(2, 1, aba.getMaxRows() - 1, colunas.length)]).build();
    aba.setConditionalFormatRules([regra]);
  }
  return aba;
}

/* ---------- menu da planilha ---------- */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Atrium')
    .addItem('Link de conexão', 'menuLink')
    .addItem('Trocar a chave', 'menuTrocarChave')
    .addItem('Criar outra biblioteca', 'menuCriarBiblioteca')
    .addSeparator()
    .addItem('Mudar os endereços guardados', 'menuEnderecos')
    .addItem('Configurar', 'menuConfigurar')
    .addToUi();
}

function menuConfigurar() {
  configurar();
  SpreadsheetApp.getUi().alert('As abas estão prontas. Se ainda não publicou o servidor, siga o LEIA-ME a partir de "Publicar". Depois use Atrium > Link de conexão.');
}

function menuLink() {
  var ui = SpreadsheetApp.getUi(), planilha = planilha_();
  if (!lerBibliotecas_(planilha).length) configurar();
  var todas = lerBibliotecas_(planilha);
  var semUso = todas.filter(function (b) { return !b.dados; });
  if (!semUso.length) {
    ui.alert('A planilha não guarda a chave',
      'Para ligar mais um aparelho, abra o Atrium em um que já está ligado e use Ajustes > Conectar outro aparelho.\n\n'
      + 'Se nenhum está ligado, ou se a chave caiu em mãos erradas, use Atrium > Trocar a chave.', ui.ButtonSet.OK);
    return;
  }
  // ninguém usou esta biblioteca ainda, então uma chave nova não desliga ninguém
  if (pedirEnderecos_(ui, false)) mostrarLink_(ui, trocarChave_(semUso[semUso.length - 1].id));
}

function menuTrocarChave() {
  var ui = SpreadsheetApp.getUi(), b = escolherBiblioteca_(ui);
  if (!b) return;
  var r = ui.alert('Trocar a chave de "' + b.nome + '"',
    'A chave atual para de funcionar agora. Cada aparelho precisa abrir o link novo para voltar a sincronizar. Nenhum livro se perde.', ui.ButtonSet.OK_CANCEL);
  if (r === ui.Button.OK && pedirEnderecos_(ui, false)) mostrarLink_(ui, trocarChave_(b.id));
}

function menuCriarBiblioteca() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Criar outra biblioteca', 'Ela tem livros e chave separados. Nome:', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK || !texto_(r.getResponseText())) return;
  if (!lerBibliotecas_(planilha_()).length) configurar();
  if (pedirEnderecos_(ui, false)) mostrarLink_(ui, criarBiblioteca_(r.getResponseText()));
}

function menuEnderecos() { pedirEnderecos_(SpreadsheetApp.getUi(), true); }

function escolherBiblioteca_(ui) {
  var todas = lerBibliotecas_(planilha_());
  if (todas.length < 2) { if (!todas.length) ui.alert('Use Atrium > Configurar primeiro.'); return todas[0] || null; }
  var r = ui.prompt('Qual biblioteca?', todas.map(function (b, i) { return (i + 1) + '. ' + b.nome; }).join('\n') + '\n\nDigite o número:', ui.ButtonSet.OK_CANCEL);
  return (r.getSelectedButton() === ui.Button.OK && todas[Number(r.getResponseText()) - 1]) || null;
}

/** Endereços que o script não tem como saber sozinho com segurança. Pergunta uma vez e guarda. */
function pedirEnderecos_(ui, deNovo) {
  var guarda = PropertiesService.getScriptProperties();
  var pedidos = [
    { nome: 'servidor', titulo: 'Endereço do servidor', texto: 'Cole o endereço que o Google mostrou ao implantar. Ele termina em /exec.', limpar: enderecoDoServidor_ },
    { nome: 'app', titulo: 'Endereço do Atrium', texto: 'Cole o endereço do app, como aparece no navegador quando você abre o Atrium.', limpar: enderecoDoApp_, padrao: ENDERECO_DO_APP }
  ];
  for (var i = 0; i < pedidos.length; i++) {
    var p = pedidos[i], atual = guarda.getProperty(p.nome) || p.padrao || '';
    if (atual && !deNovo) { guarda.setProperty(p.nome, atual); continue; }
    var r = ui.prompt(p.titulo, p.texto + (atual ? '\n\nGuardado hoje: ' + atual : ''), ui.ButtonSet.OK_CANCEL);
    if (r.getSelectedButton() !== ui.Button.OK) return false;
    var limpo = p.limpar(r.getResponseText());
    if (!limpo) { ui.alert('Este endereço não serve', 'Confira se copiou inteiro. ' + p.texto, ui.ButtonSet.OK); return false; }
    guarda.setProperty(p.nome, limpo);
  }
  return true;
}

function enderecoDoServidor_(v) {
  // em conta de empresa o endereço vem com /a/macros/dominio/; o app usa a forma curta
  var m = /^https:\/\/script\.google\.com\/(?:a\/macros\/[^\/]+|macros)\/s\/([\w-]+)\/exec$/.exec(texto_(v));
  return m ? 'https://script.google.com/macros/s/' + m[1] + '/exec' : '';
}
function enderecoDoApp_(v) {
  var m = /^https:\/\/[^\s?#"<>]+/.exec(texto_(v));
  return m ? m[0] : '';
}

function linkDeConexao_(app, servidor, chave) {
  var codigo = Utilities.base64EncodeWebSafe(JSON.stringify({ url: servidor, chave: chave })).replace(/=+$/, '');
  return app + '#ajustes?conectar=' + codigo;
}

function mostrarLink_(ui, feita) {
  var guarda = PropertiesService.getScriptProperties(), servidor = guarda.getProperty('servidor');
  var link = linkDeConexao_(guarda.getProperty('app'), servidor, feita.chave);
  var caixa = function (id, rotulo, valor, linhas) {
    return '<label for="' + id + '">' + rotulo + '</label><textarea id="' + id + '" rows="' + linhas + '" readonly onclick="this.select()">' + html_(valor) + '</textarea>';
  };
  var pagina = '<style>body{font:14px/1.45 Arial,sans-serif;color:#14302a;margin:0}label{display:block;margin:14px 0 4px;font-weight:bold}'
    + 'textarea{width:100%;box-sizing:border-box;font:12px/1.4 monospace;padding:8px;border:1px solid #a9bab3;border-radius:4px;resize:none}'
    + 'button{margin-top:10px;padding:9px 16px;border:0;border-radius:4px;background:#14302a;color:#fff;font-size:14px;cursor:pointer}</style>'
    + '<p>Abra este link no aparelho que vai usar a biblioteca <b>' + html_(feita.nome) + '</b>. Ele aparece só agora. Quem tiver o link vê e muda os livros, então não mande para mais ninguém.</p>'
    + caixa('link', 'Link de conexão', link, 5)
    + '<button onclick="document.getElementById(\'link\').select();document.execCommand(\'copy\');this.textContent=\'Copiado\'">Copiar link</button>'
    + caixa('servidor', 'Ou digite no app o endereço', servidor, 3) + caixa('chave', 'e a chave', feita.chave, 2);
  ui.showModalDialog(HtmlService.createHtmlOutput(pagina).setWidth(520).setHeight(470), 'Link de conexão');
}

function html_(v) {
  return String(v).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; });
}
