// A letra dos títulos e dos livros, para quem desenha em tela. O CSS usa a mesma em `--fonte`; a dos controles, `--texto`, só aparece em HTML.
export const LETRA = "'Literata Titulo', 'Literata Grego', Georgia, serif";
/** Espera a letra chegar: texto em tela sai na fonte errada se for desenhado antes. */
export const carregarLetras = () => Promise.all(["400 20px 'Literata Titulo'", "600 20px 'Literata Titulo'", '400 16px Literata'].map(f => document.fonts?.load(f).catch(() => {})));
