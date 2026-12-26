// A página do passo a passo: copia o código do servidor e mostra o endereço deste app.
const b = document.getElementById('copiar'), recado = document.getElementById('copiado');
document.getElementById('endereco').textContent = new URL('./', location.href).href;
b.addEventListener('click', () => {
  const codigo = fetch('servidor/Codigo.gs', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); });
  // o Safari só deixa copiar se o pedido nasce no toque, com o texto chegando depois
  const pronto = globalThis.ClipboardItem && navigator.clipboard?.write
    ? navigator.clipboard.write([new ClipboardItem({ 'text/plain': codigo.then(t => new Blob([t], { type: 'text/plain' })) })])
    : codigo.then(t => navigator.clipboard.writeText(t));
  pronto.then(() => { recado.textContent = 'Copiado. Agora cole no editor.'; },
    e => { console.error(e); recado.textContent = 'Não consegui copiar. Abra o arquivo servidor/Codigo.gs no GitHub e copie por lá.'; });
});
