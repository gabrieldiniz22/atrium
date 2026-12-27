#!/usr/bin/env python3
"""Recorta as letras do app a partir dos arquivos originais do Google Fonts (ofl/literata e ofl/sourcesans3).

uso: letras.py Literata[opsz,wght].ttf SourceSans3[wght].ttf pasta-de-saida
precisa de: pip install fonttools brotli
"""
import io
import sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

LATIM = 'U+0020-007E,U+00A0-017F,U+0192,U+0218-021B,U+1E00-1EFF,U+2010-2027,U+2030-203A,U+2044,U+20AC,U+2116,U+2122,U+2190-2193,U+2212,U+2215,U+2260,U+2264,U+2265,U+FB01,U+FB02'
GREGO = 'U+0300-0304,U+0306,U+0308,U+0313,U+0314,U+0342,U+0345,U+0370-03FF,U+1F00-1FFF'


def recortar(origem, destino, quais, limites, nome=None):
    f, meio = instancer.instantiateVariableFont(TTFont(origem), limites), io.BytesIO()
    f.save(meio)  # o recorte precisa das tabelas já escritas
    f = TTFont(io.BytesIO(meio.getvalue()))
    o = subset.Options()
    o.flavor, o.layout_features, o.hinting, o.notdef_outline = 'woff2', ['kern', 'liga', 'mark', 'mkmk', 'ccmp', 'locl', 'lnum', 'tnum', 'pnum', 'case'], False, True
    o.name_IDs = ['*']
    s = subset.Subsetter(o)
    s.populate(unicodes=subset.parse_unicodes(quais.replace('U+', '')))
    s.subset(f)
    if nome:  # "Source" é nome reservado pela licença: a versão recortada leva outro
        for r in f['name'].names:
            if r.nameID in (1, 3, 4, 6, 16, 25):
                r.string = nome.replace(' ', '') if r.nameID == 6 else nome
    f.flavor = 'woff2'
    f.save(destino)


literata, sans, pasta = sys.argv[1:4]
# dois cortes da mesma letra: um para ler e um para títulos, capas e lombadas, mais estreito e contrastado
recortar(literata, f'{pasta}/literata.woff2', LATIM, {'opsz': 14, 'wght': (400, 700)})
recortar(literata, f'{pasta}/literata-titulo.woff2', LATIM, {'opsz': 40, 'wght': (400, 700)})
recortar(literata, f'{pasta}/literata-grego.woff2', GREGO, {'opsz': 24, 'wght': (400, 700)})
recortar(sans, f'{pasta}/atrium-texto.woff2', LATIM, {'wght': (400, 700)}, 'Atrium Texto')
