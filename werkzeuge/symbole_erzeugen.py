"""Erzeugt die App-Symbole der Handy-App: Holy-Logo auf Holy-Gelb.

Ohne Zusatzpakete (liest und schreibt PNG selbst).
Aufruf: py handy/werkzeuge/symbole_erzeugen.py
"""

import struct
import zlib
from pathlib import Path

ORDNER = Path(__file__).resolve().parent.parent / "bilder"
LOGO = ORDNER / "holy-logo.png"
GELB = (255, 208, 7)  # Holy-Knopfgelb #FFD007


def png_lesen(pfad):
    daten = pfad.read_bytes()
    assert daten[:8] == b"\x89PNG\r\n\x1a\n"
    pos, idat = 8, b""
    while pos < len(daten):
        laenge, typ = struct.unpack(">I4s", daten[pos:pos + 8])
        inhalt = daten[pos + 8:pos + 8 + laenge]
        if typ == b"IHDR":
            breite, hoehe, tiefe, farbtyp = struct.unpack(">IIBB", inhalt[:10])
            assert tiefe == 8 and farbtyp == 6, "nur RGBA mit 8 Bit"
        elif typ == b"IDAT":
            idat += inhalt
        pos += 12 + laenge
    roh = zlib.decompress(idat)
    bpp, zeile = 4, breite * 4
    pixel, vorher = [], bytearray(zeile)
    for y in range(hoehe):
        filt = roh[y * (zeile + 1)]
        akt = bytearray(roh[y * (zeile + 1) + 1:(y + 1) * (zeile + 1)])
        for i in range(zeile):
            a = akt[i - bpp] if i >= bpp else 0
            b = vorher[i]
            c = vorher[i - bpp] if i >= bpp else 0
            if filt == 1:
                akt[i] = (akt[i] + a) & 255
            elif filt == 2:
                akt[i] = (akt[i] + b) & 255
            elif filt == 3:
                akt[i] = (akt[i] + (a + b) // 2) & 255
            elif filt == 4:
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                akt[i] = (akt[i] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        pixel.append(bytes(akt))
        vorher = akt
    return breite, hoehe, pixel


def png_schreiben(pfad, groesse, zeilen):
    def block(typ, inhalt):
        return (struct.pack(">I", len(inhalt)) + typ + inhalt
                + struct.pack(">I", zlib.crc32(typ + inhalt) & 0xFFFFFFFF))
    roh = b"".join(b"\x00" + bytes(z) for z in zeilen)
    pfad.write_bytes(b"\x89PNG\r\n\x1a\n"
                     + block(b"IHDR", struct.pack(">IIBBBBB", groesse, groesse, 8, 2, 0, 0, 0))
                     + block(b"IDAT", zlib.compress(roh, 9))
                     + block(b"IEND", b""))


def symbol(groesse, anteil):
    """Quadrat in Gelb, Logo mittig mit `anteil` der Breite, kantengeglättet."""
    lb, lh, logo = png_lesen(LOGO)
    ziel_b = groesse * anteil
    massstab = lb / ziel_b
    ziel_h = lh / massstab
    x0, y0 = (groesse - ziel_b) / 2, (groesse - ziel_h) / 2
    zeilen = []
    for y in range(groesse):
        zeile = bytearray()
        for x in range(groesse):
            r = g = b = 0.0
            n = 3  # 3x3 Unterabtastung
            for sy in range(n):
                for sx in range(n):
                    lx = (x + (sx + 0.5) / n - x0) * massstab
                    ly = (y + (sy + 0.5) / n - y0) * massstab
                    pr, pg, pb = GELB
                    if 0 <= lx < lb and 0 <= ly < lh:
                        i = int(lx) * 4
                        px = logo[int(ly)]
                        al = px[i + 3] / 255
                        pr = px[i] * al + pr * (1 - al)
                        pg = px[i + 1] * al + pg * (1 - al)
                        pb = px[i + 2] * al + pb * (1 - al)
                    r += pr; g += pg; b += pb
            zeile += bytes((round(r / n / n), round(g / n / n), round(b / n / n)))
        zeilen.append(zeile)
    return zeilen


if __name__ == "__main__":
    # iOS schneidet die Ecken selbst rund; Android „maskable“ braucht Rand (Logo kleiner).
    for name, groesse, anteil in [("apple-touch-icon.png", 180, 0.74),
                                  ("icon-192.png", 192, 0.74),
                                  ("icon-512.png", 512, 0.74),
                                  ("icon-maskable-512.png", 512, 0.58)]:
        png_schreiben(ORDNER / name, groesse, symbol(groesse, anteil))
        print("geschrieben:", name)
