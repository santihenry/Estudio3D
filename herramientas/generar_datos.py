#!/usr/bin/env python3
"""Arma web/datos/ a partir del Bambu Studio instalado.

  filamentos.json   catalogo de colores PLA Basic / PLA Matte
  perfiles.json     configuracion completa por impresora y altura de capa

Solo hace falta volver a correrlo si cambia la version de Bambu Studio:

    python herramientas/generar_datos.py

Como se arma cada perfil: se aplanan los perfiles de fabrica, se le pide a
Bambu Studio (por consola) que lamine un cubo y se lee la configuracion que
escribe en el 3MF. Se hace con 2 y con 3 filamentos: las listas que crecen
son las que van "por filamento", y la web las repite segun haga falta.
"""

import json
import os
import struct
import subprocess
import sys
import tempfile
import zipfile

BAMBU = r"C:\Program Files\Bambu Studio"
BBL = os.path.join(BAMBU, "resources", "profiles", "BBL")
DATOS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "web", "datos")

# id: (nombre, maquina, sufijo de filamento, sufijo de proceso, ancho, fondo)
IMPRESORAS = {
    "p2s": ("Bambu Lab P2S", "P2S", "P2S", 256, 256),
    "a1": ("Bambu Lab A1", "A1", "A1", 256, 256),
    "a1mini": ("Bambu Lab A1 mini", "A1M", "A1M", 180, 180),
    "p1s": ("Bambu Lab P1S", "P1P", "X1C", 256, 256),
    "x1c": ("Bambu Lab X1 Carbon", "X1C", "X1C", 256, 256),
    "h2s": ("Bambu Lab H2S", "H2S", "H2S", 340, 320),
}
PROCESOS = {"fino": "0.08mm High Quality", "normal": "0.20mm Standard"}


def buscar(tipo, nombres):
    for n in nombres:
        if os.path.exists(os.path.join(BBL, tipo, n + ".json")):
            return n
    raise SystemExit("No encuentro ningun perfil %s: %s" % (tipo, nombres))


def aplanar(tipo, nombre):
    with open(os.path.join(BBL, tipo, nombre + ".json"), encoding="utf-8") as f:
        j = json.load(f)
    base = aplanar(tipo, j["inherits"]) if j.get("inherits") else {}
    for inc in j.get("include", []):
        base.update(aplanar(tipo, inc))
    base.update(j)
    base.pop("include", None)
    return base


def cubo(ruta, lado=20.0, alto=2.0):
    v = [(x, y, z) for z in (0, alto) for y in (0, lado) for x in (0, lado)]
    t = [(0, 2, 1), (1, 2, 3), (4, 5, 6), (5, 7, 6), (0, 1, 4), (1, 5, 4),
         (2, 6, 3), (3, 6, 7), (0, 4, 2), (2, 4, 6), (1, 3, 5), (3, 7, 5)]
    with open(ruta, "wb") as f:
        f.write(b"\0" * 80 + struct.pack("<I", len(t)))
        for tri in t:
            f.write(struct.pack("<3f", 0, 0, 0))
            for i in tri:
                f.write(struct.pack("<3f", *v[i]))
            f.write(b"\0\0")


def laminar(tmp, maquina, proceso, filamento, n):
    rutas = {}
    for tipo, nombre in (("machine", maquina), ("process", proceso), ("filament", filamento)):
        rutas[tipo] = os.path.join(tmp, tipo + ".json")
        plano = aplanar(tipo, nombre)
        with open(rutas[tipo], "w", encoding="utf-8") as f:
            json.dump(plano, f, ensure_ascii=False)
    stl = os.path.join(tmp, "cubo.stl")
    cubo(stl)
    sal = os.path.join(tmp, "sal.3mf")
    if os.path.exists(sal):
        os.remove(sal)
    r = subprocess.run(
        [os.path.join(BAMBU, "bambu-studio.exe"),
         "--load-settings", rutas["machine"] + ";" + rutas["process"],
         "--load-filaments", ";".join([rutas["filament"]] * n),
         "--arrange", "1", "--slice", "0", "--outputdir", tmp, "--export-3mf", "sal.3mf", stl],
        capture_output=True, text=True, errors="replace", timeout=300)
    if not os.path.exists(sal):
        raise SystemExit("Bambu Studio no genero el 3MF (%s, %s)\n%s" % (
            maquina, r.returncode, (r.stdout + r.stderr)[-3000:]))
    with zipfile.ZipFile(sal) as z:
        return json.loads(z.read("Metadata/project_settings.config"))


def perfiles():
    res = {"impresoras": {}}
    with tempfile.TemporaryDirectory() as tmp:
        for ident, (nombre, suf_f, suf_p, ancho, fondo) in IMPRESORAS.items():
            maquina = buscar("machine", [nombre + " 0.4 nozzle"])
            filamento = buscar("filament", ["Bambu PLA Basic @BBL " + s for s in (suf_f, suf_p)])
            item = {"nombre": nombre, "ancho": ancho, "fondo": fondo, "config": {}}
            for clave, proc in PROCESOS.items():
                proceso = buscar("process", ["%s @BBL %s" % (proc, s) for s in (suf_p, suf_f)])
                c2 = laminar(tmp, maquina, proceso, filamento, 2)
                c3 = laminar(tmp, maquina, proceso, filamento, 3)
                fijo, por_filamento = {}, {}
                for k, v in c3.items():
                    a, b = c2.get(k), v
                    if k in ("flush_volumes_matrix", "different_settings_to_system", "inherits_group"):
                        continue
                    if isinstance(a, list) and isinstance(b, list) and len(b) > len(a):
                        paso = len(b) - len(a)
                        assert len(b) == paso * 3 and len(a) == paso * 2, (k, len(a), len(b))
                        por_filamento[k] = b[:paso]
                    else:
                        fijo[k] = v
                item["config"][clave] = {"fijo": fijo, "porFilamento": por_filamento,
                                         "matrices": len(c3["flush_volumes_matrix"]) // 9}
                print(ident, clave, proceso, "| fijas", len(fijo), "por filamento", len(por_filamento))
            res["impresoras"][ident] = item
    return res


def filamentos():
    with open(os.path.join(BBL, "filament", "filaments_color_codes.json"), encoding="utf-8") as f:
        datos = json.load(f)["data"]
    res, vistos = [], set()
    for d in datos:
        if d["fila_type"] not in ("PLA Basic", "PLA Matte") or len(d["fila_color"]) != 1:
            continue
        hexa = d["fila_color"][0][:7].upper()
        clave = (d["fila_type"], hexa)
        if clave in vistos:
            continue
        vistos.add(clave)
        n = d["fila_color_name"]
        res.append({"id": d["fila_color_code"], "tipo": d["fila_type"], "nombre": n.get("es") or n["en"],
                    "en": n["en"], "hex": hexa})
    res.sort(key=lambda x: (x["tipo"], x["id"]))
    return res


def guardar(nombre, datos, **kw):
    with open(os.path.join(DATOS, nombre), "w", encoding="utf-8", newline="\n") as f:
        json.dump(datos, f, ensure_ascii=False, **kw)


if __name__ == "__main__":
    os.makedirs(DATOS, exist_ok=True)
    f = filamentos()
    guardar("filamentos.json", f, indent=0)
    print(len(f), "filamentos")
    if "--solo-filamentos" not in sys.argv:
        guardar("perfiles.json", perfiles(), separators=(",", ":"))
