// Uma biblioteca de exemplo, para ver a sala cheia antes de cadastrar. Fica só na memória: nada disto é guardado.
import { novoLivro } from './modelo.js';
import { mudarEstado, novaTrilha, passoDoLivro, porPassos } from './trilhas.js';

//  título, autor, tema, altura, largura, espessura, cor, status
const LISTA = [
  ['República', 'Platão', 0, 23, 16, 3.1, '#24407a', 'lido'], ['Fédon', 'Platão', 0, 18, 11, 1.1, '#d8c79a', 'lido'], ['Ética a Nicômaco', 'Aristóteles', 0, 23, 16, 2.6, '#7a2331', 'lido'], ['Meditações', 'Marco Aurélio', 0, 18, 11, 1.4, '#1d1d22', 'lido'],
  ['Cartas a Lucílio', 'Sêneca', 0, 24, 16, 4.2, '#b5552b', ''], ['Pensamentos', 'Blaise Pascal', 0, 21, 14, 2.4, '#2d6470', 'quero'], ['A vida intelectual', 'A.-D. Sertillanges', 0, 23, 16, 1.9, '#5b7f3a', 'lido'], ['Como ler livros', 'Mortimer J. Adler', 0, 23, 16, 2.8, '#c8922c', 'lido'],
  ['Confissões', 'Santo Agostinho', 1, 21, 14, 3.1, '#c39a3f', 'lendo'], ['Suma teológica', 'São Tomás de Aquino', 1, 27, 18, 5.2, '#3c1518', ''], ['O castelo interior', 'Teresa de Ávila', 1, 21, 14, 1.8, '#4a3a85', 'quero'], ['Imitação de Cristo', 'Tomás de Kempis', 1, 16, 11, 1.6, '#6b1f2e', 'lido'], ['Ortodoxia', 'G. K. Chesterton', 1, 21, 14, 1.7, '#d6789a', 'lido'], ['História de uma alma', 'Teresa de Lisieux', 1, 21, 14, 2.1, '#e9e0c8', ''],
  ['Grande sertão: veredas', 'João Guimarães Rosa', 2, 23, 16, 3.4, '#8c4a22', 'lido'], ['Memórias póstumas de Brás Cubas', 'Machado de Assis', 2, 21, 14, 1.8, '#0f7f86', 'lido'], ['Dom Casmurro', 'Machado de Assis', 2, 21, 14, 1.5, '#e07a3c', 'lido'], ['Vidas secas', 'Graciliano Ramos', 2, 21, 14, 1.2, '#d9b063', 'lido'], ['A paixão segundo G.H.', 'Clarice Lispector', 2, 21, 14, 1.3, '#a83a5c', ''], ['Dom Quixote', 'Miguel de Cervantes', 2, 24, 17, 5.6, '#1f4636', 'quero'], ['A divina comédia', 'Dante Alighieri', 2, 26, 18, 4.4, '#8d2f26', 'lendo'], ['Os irmãos Karamázov', 'Fiódor Dostoiévski', 2, 23, 16, 4.8, '#2b2f3a', 'lido'], ['Odisseia', 'Homero', 2, 23, 16, 3.2, '#3a7ab0', 'lido'], ['Os Lusíadas', 'Luís de Camões', 2, 21, 14, 2.5, '#efe3c2', ''], ['O nome da rosa', 'Umberto Eco', 2, 23, 16, 3.6, '#6a2f6d', 'lido'], ['Cem anos de solidão', 'Gabriel García Márquez', 2, 21, 14, 2.6, '#e3b32f', 'lido'], ['Torto arado', 'Itamar Vieira Junior', 2, 21, 14, 1.7, '#c8412b', 'lido'], ['Moby Dick', 'Herman Melville', 2, 23, 16, 4.1, '#1b2f55', ''],
  ['Casa-grande & senzala', 'Gilberto Freyre', 3, 23, 16, 3.9, '#7f5a34', ''], ['Raízes do Brasil', 'Sérgio Buarque de Holanda', 3, 21, 14, 1.6, '#2f6b52', 'lido'], ['A cidade antiga', 'Fustel de Coulanges', 3, 21, 14, 2.7, '#b98a4a', 'quero'], ['O Mediterrâneo', 'Fernand Braudel', 3, 25, 17, 4.9, '#1d5c8a', ''], ['Os sertões', 'Euclides da Cunha', 3, 23, 16, 3.7, '#a5682e', 'lido'],
  ['Em busca de sentido', 'Viktor Frankl', 5, 21, 14, 1.2, '#e8e2d2', 'lido'], ['Memórias, sonhos, reflexões', 'Carl Gustav Jung', 5, 23, 16, 2.5, '#43536e', ''], ['Rápido e devagar', 'Daniel Kahneman', 5, 23, 16, 3.3, '#f0ead8', 'lido'],
  ['O gestor eficaz', 'Peter Drucker', 7, 23, 16, 1.5, '#1f8f8a', 'lido'], ['A quinta disciplina', 'Peter Senge', 7, 23, 16, 2.9, '#5f3d85', ''], ['Sonho grande', 'Cristiane Correa', 7, 23, 16, 1.7, '#d8692a', 'lido'],
  ['A fisiologia do gosto', 'Brillat-Savarin', 8, 23, 16, 2.4, '#9c2f2a', 'lido'], ['História da alimentação no Brasil', 'Luís da Câmara Cascudo', 8, 23, 16, 5.0, '#6f8f3a', ''], ['Hospitalidade irracional', 'Will Guidara', 8, 23, 16, 2.0, '#15263f', 'lido'], ['Sal, gordura, ácido, calor', 'Samin Nosrat', 8, 25, 18, 3.4, '#f1c9a5', 'lendo'],
  ['História da arte', 'E. H. Gombrich', 9, 25, 18, 4.6, '#c2b08a', 'lido'], ['Modos de ver', 'John Berger', 9, 20, 13, 1.0, '#30343c', 'lido'], ['Cosmos', 'Carl Sagan', 10, 23, 16, 2.8, '#22306b', 'lido'], ['A origem das espécies', 'Charles Darwin', 10, 23, 16, 3.5, '#3f6b4a', ''],
];
/** {livros, trilhas} de exemplo. Os mesmos livros a cada chamada. */
export function bibliotecaDeExemplo(temas) {
  const livros = LISTA.map(([titulo, autor, tema, altura, largura, espessura, cor, status], i) => novoLivro({ id: 'exemplo-' + i, titulo, autores: [autor], tema: temas[tema] || temas[0], altura, largura, espessura, cor, corOrigem: 'manual', status }));
  let t = porPassos(novaTrilha({ id: 'exemplo-trilha', nome: 'A alma bem ordenada', pergunta: 'O que é a virtude, e como se aprende?' }), [0, 1, 2, 3, 8, 9, 10].map(i => passoDoLivro(livros[i])));
  t.passos.forEach((p, i) => { if (i < 5) t = mudarEstado(t, p.id, i < 4 ? 'lido' : 'lendo', { hoje: '2026-01-01' }).trilha; });
  return { livros, trilhas: [t] };
}
