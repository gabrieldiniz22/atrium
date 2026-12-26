// Faz de conta que é o Google: o suficiente de SpreadsheetApp, LockService e companhia para rodar
// servidor/Codigo.gs no Node. É pessimista de propósito: converte texto que parece número ou data,
// trata "=" "+" "-" "@" no começo como fórmula mesmo em coluna de texto e recusa o que o Google recusa.
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';

const CODIGO = readFileSync(new URL('../servidor/Codigo.gs', import.meta.url), 'utf8');

function interpretar(v, formato) {
  if (typeof v !== 'string') return { valor: v, formula: false };
  if (v.length > 50000) throw new Error('Sua entrada contém mais do que o máximo de 50000 caracteres em uma única célula.');
  if (v.startsWith("'")) return { valor: v.slice(1), formula: false };
  if (/^[=+\-@]/.test(v) && !(formato !== '@' && /^[+-]\d+([.,]\d+)?$/.test(v))) return { valor: '#ERROR!', formula: true };
  if (formato === '@' || v === '') return { valor: v, formula: false };
  if (/^[+-]?\d+([.,]\d+)?(e[+-]?\d+)?$/i.test(v.trim())) return { valor: Number(v.replace(',', '.')), formula: false };
  if (/^\d{1,4}[/-]\d{1,2}([/-]\d{1,4})?$/.test(v)) return { valor: new Date(2026, 0, 1), formula: false };
  if (/^(true|false)$/i.test(v)) return { valor: /^true$/i.test(v), formula: false };
  return { valor: v, formula: false };
}

export function criarGoogle() {
  const estado = { leituras: 0, gravacoes: 0, travado: false, ocupado: false, sujo: false, exigirTrava: false, registro: [], respostas: [], janelas: [], alertas: [] };

  class Aba {
    constructor(nome) { this.nome = nome; this.linhas = 1000; this.colunas = 26; this.celulas = new Map(); this.formatos = new Map(); }
    chave(l, c) { return l + ',' + c; }
    getName() { return this.nome; }
    getMaxRows() { return this.linhas; }
    getMaxColumns() { return this.colunas; }
    insertRowsAfter(_, n) { this.linhas += n; }
    insertColumnsAfter(_, n) { this.colunas += n; }
    getLastRow() { let m = 0; for (const [k, c] of this.celulas) if (c.valor !== '' || c.formula) m = Math.max(m, +k.split(',')[0]); return m; }
    setColumnWidth() {} setFrozenRows() {} setConditionalFormatRules(r) { this.regras = r; }
    protect() { const p = { setDescription: () => p, setWarningOnly: v => { this.soAvisa = v; return p; } }; return p; }
    getRange(l, c, nl = 1, nc = 1) {
      if (!(l >= 1 && c >= 1 && nl >= 1 && nc >= 1) || l + nl - 1 > this.linhas || c + nc - 1 > this.colunas) throw new Error('As coordenadas do intervalo estão fora das dimensões da página.');
      const aba = this;
      const medir = m => { if (m.length !== nl || m.some(x => x.length !== nc)) throw new Error('O número de linhas ou colunas nos dados não corresponde ao intervalo.'); };
      const r = {
        getValues() {
          estado.leituras++;
          return Array.from({ length: nl }, (_, i) => Array.from({ length: nc }, (_, j) => aba.celulas.get(aba.chave(l + i, c + j))?.valor ?? ''));
        },
        setValues(m) {
          medir(m); estado.gravacoes++;
          if (estado.exigirTrava && !estado.travado) throw new Error('gravou sem trava');
          estado.sujo = true;
          m.forEach((x, i) => x.forEach((v, j) => { const k = aba.chave(l + i, c + j); aba.celulas.set(k, interpretar(v, aba.formatos.get(k))); }));
          return r;
        },
        setNumberFormats(m) { medir(m); m.forEach((x, i) => x.forEach((f, j) => aba.formatos.set(aba.chave(l + i, c + j), f))); return r; },
        setNumberFormat(f) { for (let i = 0; i < nl; i++) for (let j = 0; j < nc; j++) aba.formatos.set(aba.chave(l + i, c + j), f); return r; },
        setFontWeight() { return r; },
      };
      return r;
    }
    /** Para os testes: linhas como objetos pelo título da coluna. */
    ler() {
      const n = this.getLastRow(), titulos = [];
      for (let c = 1; this.celulas.get(this.chave(1, c))?.valor; c++) titulos.push(this.celulas.get(this.chave(1, c)).valor);
      return Array.from({ length: Math.max(0, n - 1) }, (_, i) => Object.fromEntries(titulos.map((t, j) => [t, this.celulas.get(this.chave(i + 2, j + 1))?.valor ?? ''])));
    }
    formulas() { return [...this.celulas.values()].filter(c => c.formula).length; }
  }

  const abas = new Map(), propriedades = new Map();
  const planilha = {
    getId: () => 'planilha-1',
    getSheetByName: n => abas.get(n) || null,
    insertSheet: n => { const a = new Aba(n); abas.set(n, a); return a; },
  };
  const Botao = { OK: 'OK', CANCEL: 'CANCEL' };
  const ui = {
    Button: Botao, ButtonSet: { OK: 'OK', OK_CANCEL: 'OK_CANCEL' },
    createMenu: titulo => { const m = { titulo, itens: [], addItem: (t, f) => { m.itens.push([t, f]); return m; }, addSeparator: () => m, addToUi: () => { estado.menu = m; } }; return m; },
    alert: (...a) => { estado.alertas.push(a.slice(0, 2).join('\n')); return Botao.OK; },
    prompt: () => { const t = estado.respostas.shift(); return { getSelectedButton: () => (t == null ? Botao.CANCEL : Botao.OK), getResponseText: () => t ?? '' }; },
    showModalDialog: (html, titulo) => estado.janelas.push({ html: html.texto, titulo }),
  };
  const regra = { whenFormulaSatisfied: () => regra, setStrikethrough: () => regra, setFontColor: () => regra, setRanges: () => regra, build: () => ({}) };
  const contexto = vm.createContext({
    console: { log: t => estado.registro.push(t), error: t => estado.registro.push('ERRO ' + t) },
    SpreadsheetApp: { getActiveSpreadsheet: () => planilha, openById: () => planilha, flush: () => { estado.sujo = false; }, getUi: () => ui, newConditionalFormatRule: () => regra },
    LockService: { getScriptLock: () => ({
      tryLock: () => { if (estado.ocupado || estado.travado) return false; estado.travado = true; return true; },
      releaseLock: () => { if (estado.sujo) throw new Error('soltou a trava sem flush'); estado.travado = false; },
    }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => propriedades.get(k) ?? null, setProperty: (k, v) => { propriedades.set(k, String(v)); } }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' }, getUuid: randomUUID,
      computeDigest: (_, t) => [...createHash('sha256').update(t, 'utf8').digest()].map(b => (b > 127 ? b - 256 : b)),
      base64EncodeWebSafe: t => Buffer.from(t, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
    },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => { const s = { texto: t, setMimeType: () => s }; return s; } },
    HtmlService: { createHtmlOutput: t => { const s = { texto: t, setWidth: () => s, setHeight: () => s }; return s; } },
  });
  vm.runInContext(CODIGO, contexto, { filename: 'Codigo.gs' });

  return {
    estado, propriedades, abas,
    aba: n => abas.get(n),
    temFuncao: nome => typeof contexto[nome] === 'function',
    chamar: (nome, ...args) => contexto[nome](...args),
    /** Pedido pela internet: recebe o corpo em texto e devolve o texto da resposta. */
    postar(corpo) {
      estado.exigirTrava = true;
      try { return contexto.doPost({ postData: { contents: corpo } }).texto; } finally { estado.exigirTrava = false; }
    },
    pedir(objeto) { return JSON.parse(this.postar(JSON.stringify(objeto))); },
    visitar: () => contexto.doGet({}).texto,
  };
}
