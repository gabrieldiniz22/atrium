// Aparelhos e planilha de mentira para os testes: cada aparelho tem a sua cópia dos módulos, a sua memória e o seu banco.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { criarGoogle } from './planilha-simulada.js';

export const RAIZ = fileURLToPath(new URL('..', import.meta.url));
export const URL_SERVIDOR = 'https://script.google.com/macros/s/AKfycbTeste_-1/exec';

const PASTAS = [];
test.after(() => { for (const p of PASTAS) rmSync(p, { recursive: true, force: true }); });

/** Um aparelho é uma cópia inteira dos módulos, com memória e banco próprios. */
export async function aparelho() {
  const pasta = mkdtempSync(join(tmpdir(), 'estante-')); PASTAS.push(pasta);
  writeFileSync(join(pasta, 'package.json'), '{"type":"module"}');
  for (const f of ['modelo', 'trilhas', 'questoes', 'dados', 'copia', 'instalar', 'sincronizar']) cpSync(join(RAIZ, 'js', f + '.js'), join(pasta, f + '.js'));
  const de = f => import(pathToFileURL(join(pasta, f + '.js')).href);
  const [D, S, C] = await Promise.all([de('dados'), de('sincronizar'), de('copia')]);
  const banco = D.bancoEmMemoria();
  await D.abrir(banco);
  return { D, S, C, banco, titulos: () => D.livros().map(l => l.titulo).sort() };
}

/** Planilha ligada por uma rede que pode falhar antes ou depois de o servidor gravar. */
export function planilha() {
  const g = criarGoogle();
  const { id, chave } = g.chamar('configurar');
  const rede = { falha: null, pedidos: [], aoReceber: null };
  const fetch = async (url, o) => {
    assert.equal(url, URL_SERVIDOR); assert.equal(o.method, 'POST'); assert.match(o.headers['Content-Type'], /^text\/plain/);
    const falha = typeof rede.falha === 'function' ? rede.falha(JSON.parse(o.body)) : rede.falha;
    if (falha === 'antes') throw new TypeError('Failed to fetch');
    rede.pedidos.push(JSON.parse(o.body));
    const texto = falha === 'pagina' ? '<!doctype html><title>Entrar</title>' : g.postar(o.body);
    await rede.aoReceber?.(JSON.parse(o.body));
    if (falha === 'depois') throw new TypeError('Failed to fetch');
    return { status: 200, text: async () => texto };
  };
  return { g, id, chave, rede, fetch, conexao: { url: URL_SERVIDOR, chave }, linhas: () => g.aba('Livros').ler() };
}

export async function dois() {
  const p = planilha(), a = await aparelho(), b = await aparelho();
  await a.S.conectar(p.conexao, p); await b.S.conectar(p.conexao, p);
  const juntar = async () => { for (const x of [a, b, a]) assert.equal((await x.S.sincronizar(p)).estado, 'em dia'); };
  return { p, a, b, juntar };
}
