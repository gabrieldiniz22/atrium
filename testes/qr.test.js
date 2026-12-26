import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { matrizQR } from '../js/qr.js';

// Resumos das matrizes que o python-qrcode 8 gera para o mesmo texto, com correção M e a máscara que ele escolheu.
const texto = n => 'https://exemplo.github.io/estante/#ajustes?conectar='.padEnd(n, 'aB3-_xYz09').slice(0, n);
const ESPERADO = [
  [10, 21, '2df0f0e9f3de8c80da2eed0c'],
  [60, 33, '07ebe6a79912b9736a5eacce'],
  [130, 49, '2f280bd4824b9d13d310a66a'],
  [170, 53, '72111e079793c1da8544928c'],
  [330, 69, '34cfa7efbf99269b4b3d664a'],
  [360, 73, '5bd2622703e107b1398641bb'],
  [900, 113, '2cce5a9606eb3b4c66024587'],
  [1500, 145, 'e9df507a44e92206aa08a348'],
  [2331, 177, '70b2932a4477cfb5b3ac3535'],
];

test('QR code igual ao de outra implementação, da menor à maior versão', () => {
  for (const [n, lado, resumo] of ESPERADO) {
    const m = matrizQR(texto(n));
    assert.equal(m.length, lado, n + ' letras');
    assert.equal(createHash('sha256').update(m.map(l => l.map(Number).join('')).join('\n')).digest('hex').slice(0, 24), resumo, n + ' letras');
  }
});

test('texto que não cabe é recusado', () => assert.throws(() => matrizQR('x'.repeat(2332)), /longo demais/));
