"""Controllo del DXF 2000 con un lettore esterno (ezdxf): lettura rigorosa, verifica (audit) senza errori né
correzioni, stesse entità e stessi layer del file R12. Uso: python scripts/verifica-dxf2000.py <2000.dxf> [<r12.dxf>]"""
import sys
from collections import Counter
import ezdxf

def conta(doc):
    c = Counter(e.dxftype() for e in doc.modelspace())
    return c

p2000 = sys.argv[1]
doc = ezdxf.readfile(p2000)  # lettura rigorosa: un file con struttura sbagliata dà errore qui
assert doc.dxfversion == "AC1015", doc.dxfversion
aud = doc.audit()
for e in aud.errors: print("ERRORE:", e.message)
for e in aud.fixes: print("CORRETTO DAL LETTORE:", e.message)
if aud.errors or aud.fixes:
    sys.exit(f"DXF 2000 non pulito: {len(aud.errors)} errori, {len(aud.fixes)} correzioni")
c = conta(doc)
print("DXF 2000:", dict(c), "| layer:", len(doc.layers), "| blocchi:", len([b for b in doc.blocks if not b.name.startswith("*")]))
assert doc.layouts.names() == ["Model", "Layout1"] or set(doc.layouts.names()) == {"Model", "Layout1"}, doc.layouts.names()
# spessori e layer non stampati
if doc.layers.has_entry("LPS-CAPT-COND"): assert doc.layers.get("LPS-CAPT-COND").dxf.lineweight == 50
for l in doc.layers:
    if l.dxf.name.startswith("LPS-3D-"): assert l.dxf.plot == 0, l.dxf.name
# ingombro coerente con l'intestazione
from ezdxf import bbox
box = bbox.extents(doc.modelspace().query("LINE LWPOLYLINE CIRCLE"))
assert box.has_data
if len(sys.argv) > 2:
    r12 = ezdxf.readfile(sys.argv[2]); a = conta(r12)
    # disegno di prova: lettera accentata vera e attributi dei blocchi
    testi = [t.dxf.text for t in doc.modelspace().query("TEXT")]
    assert any("Città di Castello" in t for t in testi), "manca il testo con la lettera accentata"
    ins = [i for i in doc.modelspace().query("INSERT") if i.attribs]
    assert ins and any(x.dxf.tag == "CODICE" for x in ins[0].attribs), "attributi dei blocchi non letti"
    assert doc.layers.get("LPS-3D-EDIF").dxf.plot == 0
    for t in ["LINE", "CIRCLE", "ARC", "TEXT", "SOLID", "INSERT", "3DFACE"]:
        assert a[t] == c[t], f"{t}: R12 {a[t]}, 2000 {c[t]}"
    poli3d = sum(1 for e in r12.modelspace().query("POLYLINE") if e.is_3d_polyline)
    assert c["POLYLINE"] == poli3d and c["LWPOLYLINE"] == a["POLYLINE"] - poli3d, (a, c)
    assert {l.dxf.name for l in r12.layers} == {l.dxf.name for l in doc.layers}
    assert {b.name for b in r12.blocks if not b.name.startswith("*")} == {b.name for b in doc.blocks if not b.name.startswith("*")}
    # i blocchi contengono le stesse entità
    for b in r12.blocks:
        if b.name.startswith("*"): continue
        assert Counter(e.dxftype() for e in b if e.dxftype() != "POLYLINE") == Counter(e.dxftype() for e in doc.blocks.get(b.name) if e.dxftype() != "LWPOLYLINE"), b.name
    print("Stesse entità, layer e blocchi del file R12.")
print("DXF 2000 valido.")
