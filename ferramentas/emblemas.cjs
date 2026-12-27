// Gera js/atrio/tracos.js com as figuras usadas nas capas, nas lunetas e nos cadernos.
// Precisa do acervo do Game-icons.net (CC BY 3.0): npm i @iconify-json/game-icons; depois NODE_PATH=... node ferramentas/emblemas.cjs
const fs = require('fs'), path = require('path');
const acervo = require('@iconify-json/game-icons/icons.json').icons;
const QUAIS = `owl raven peace-dove swan heron eagle-emblem rooster lion deer sheep horse-head camel elephant fox bee dolphin whale-tail octopus snail double-fish
greek-temple ionic-column byzantin-temple church castle stone-bridge windmill lighthouse village open-gate well caravel trireme trojan-horse anchor compass astrolabe hourglass scales skeleton-key
oak olive fruit-tree palm-tree rose grapes wheat bread laurels amphora jeweled-chalice knife-fork cooking-pot honeypot quill-ink open-book lyre violin drama-masks
queen-crown spartan-helmet mounted-knight torch magic-lamp candlebright sun mountains griffin-symbol ringing-bell`.split(/\s+/);
/** Uma casa decimal basta em um desenho de 512 pontos. Os números saem separados: "1.04.5" é 1 e .5, e não pode virar 1.5. */
const enxugar = d => d.replace(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)/g, m => (/[a-zA-Z]/.test(m) ? m : ' ' + String(Math.round(m * 10) / 10).replace(/^(-?)0\./, '$1.'))).replace(/([a-zA-Z]) /g, '$1').replace(/ -/g, '-');
const linhas = QUAIS.map(n => {
  const b = acervo[n]?.body, ds = b && [...b.matchAll(/ d="([^"]+)"/g)].map(m => m[1]);
  if (ds?.length !== 1 || /transform|opacity/.test(b)) throw new Error('figura fora do padrão: ' + n);
  return `  '${n}': '${enxugar(ds[0])}',`;
});
fs.writeFileSync(path.join(__dirname, '../js/atrio/tracos.js'), `// Feito por ferramentas/emblemas.cjs. Figuras de Game-icons.net, licença CC BY 3.0, em um quadro de 512 por 512.\nexport const TRACOS = {\n${linhas.join('\n')}\n};\n`);
console.log(QUAIS.length, 'figuras');
