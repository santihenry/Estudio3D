# -*- coding: utf-8 -*-
"""
BaseChopp - generador parametrico de chopp con funda estilo textil.

Uso:  Blender -> pestania Scripting -> Open -> este archivo -> Run Script (Alt+P)

Lee los mismos parametros que el generador web: bajate el preset con
"Guardar preset" y dejalo al lado de este archivo como chopp-preset.json, o
poné su ruta en PRESET. Si no hay ninguno, usa los valores de abajo, que son
los mismos que trae la web por defecto.

Lo que arma:
  - cuerpo de revolucion con bandas en relieve y patron de superficie
  - cuello acanalado
  - asa tipo chapa en C
  - calcas en relieve: texto y SVG, repetibles alrededor
  - pieza negativa aparte para vaciar el hueco del vaso en el slicer

Todas las medidas en milimetros.
"""

import base64
import bpy
import bmesh
import json
import math
import os
import re
import sys
import struct
import tempfile
import time
import urllib.request


# ============================================================
#  DE DONDE SALEN LOS PARAMETROS
# ============================================================

# Ruta al preset exportado por la web. Vacio = buscar chopp-preset.json al
# lado de este archivo; si tampoco esta, usar DEFECTO.
PRESET = ""

# La carpeta del proyecto se detecta sola. Si alguna vez no la encuentra, ponela
# acá.
CARPETA = ""

SUAVIZADO = True
LIMPIAR_ESCENA = False
EXPORTAR_STL = False
RUTA_STL = ""   # vacio = BaseChopp.stl al lado de este archivo


DEFECTO = {
    "radioInf": 47.0,
    "radioSup": 45.0,
    "resZ": 0.9,

    "chaflan": 0.6,
    "chaflanBase": 1.2,
    "chaflanTope": 0.8,

    "patron": "malla",
    "celda": 4.0,
    "profundidad": 0.35,
    "muestras": 8,
    "segmentosMin": 192,

    "canas": 40,
    "canasProf": 0.6,

    "asa": True,
    "asaBrazo": 21.0,
    "asaChapa": 13.0,
    "asaHueco": 32.0,
    "asaRadio": 16.0,
    "asaPerfil": 6.0,
    "asaZSup": 0.86,
    "asaZInf": 0.30,
    "asaEmpotre": 9.0,
    "asaSeccion": 48,

    "vasoDiam": 80.0,
    "vasoProf": 168.0,
    "vasoHolgura": 0.4,

    "colores": {
        "principal": "#0b1a3f",
        "franja": "#f2ad0f",
        "vivo": "#ecebe6",
        "detalle": "#0b1a3f",
    },

    "calcas": [],

    "bandas": [
        {"alto": 8.8,  "rol": "principal", "relieve": 0.8, "tejido": True,  "canas": False},
        {"alto": 23.2, "rol": "franja",    "relieve": 0.9, "tejido": False, "canas": False},
        {"alto": 83.5, "rol": "principal", "relieve": 0.0, "tejido": True,  "canas": False},
        {"alto": 3.1,  "rol": "vivo",      "relieve": 1.4, "tejido": False, "canas": False},
        {"alto": 26.2, "rol": "franja",    "relieve": 0.9, "tejido": False, "canas": False},
        {"alto": 3.1,  "rol": "vivo",      "relieve": 1.4, "tejido": False, "canas": False},
        {"alto": 13.7, "rol": "principal", "relieve": 0.0, "tejido": True,  "canas": False},
        {"alto": 2.9,  "rol": "vivo",      "relieve": 1.4, "tejido": False, "canas": False},
        {"alto": 7.7,  "rol": "franja",    "relieve": 0.9, "tejido": False, "canas": False},
        {"alto": 2.9,  "rol": "vivo",      "relieve": 1.4, "tejido": False, "canas": False},
        {"alto": 9.9,  "rol": "detalle",   "relieve": 1.2, "tejido": False, "canas": True},
    ],
}

ROLES = ["principal", "franja", "vivo", "detalle"]

# cuanto se hunde cada calca en la pared, igual que en la web
HUNDIR = 0.9
ARISTA = 2.0


# ============================================================
#  PATRONES  (identicos a los de web/js/taller/geometria.js)
# ============================================================

def _malla(pu, pv):
    d = math.sin(pu) ** 2 - math.sin(pv) ** 2
    return d * d


PATRONES = {
    "liso":      (0, 0, lambda pu, pv: 0.0),
    "malla":     (1, 1, _malla),
    "pique":     (1, 1, lambda pu, pv: (math.sin(pu) ** 2) * (math.sin(pv) ** 2)),
    "cruzado":   (1, 1, lambda pu, pv: math.sin(pu + pv) ** 2),
    "panal":     (2, 2, lambda pu, pv: (math.cos(pu) + math.cos(pv) + math.cos(pu + pv) + 1.5) / 4.5),
    "rayas":     (0, 1, lambda pu, pv: math.sin(pv) ** 2),
    "canaletas": (1, 0, lambda pu, pv: math.sin(pu) ** 2),
}


# ============================================================
#  CARGA DEL PRESET
# ============================================================

def carpetas_posibles():
    """Donde puede estar el proyecto, en orden de preferencia.

    Desde la pestana Scripting __file__ no sirve: Blender lo arma pegando el
    nombre del texto a la ruta del .blend, y si el .blend no esta guardado queda
    en la raiz del disco. La ruta de verdad la tiene el bloque de texto.
    """
    rutas = []
    if bpy.data.filepath:
        rutas.append(os.path.dirname(bpy.data.filepath))
    try:
        if os.path.isfile(__file__):
            rutas.append(os.path.dirname(os.path.abspath(__file__)))
    except NameError:
        pass
    textos = list(bpy.data.texts)
    activo = getattr(bpy.context.space_data, "text", None)
    if activo:
        textos.insert(0, activo)
    for t in textos:
        if t.filepath:
            rutas.append(os.path.dirname(os.path.abspath(bpy.path.abspath(t.filepath))))
    if CARPETA:
        rutas.append(CARPETA)
    return rutas


def buscar(relativa):
    """Ruta completa del primer archivo que exista, o None."""
    for carpeta in carpetas_posibles():
        ruta = os.path.join(carpeta, relativa)
        if os.path.isfile(ruta):
            return ruta
    return None


def carpeta_base():
    script = buscar("BaseChopp_generador.py")
    if script:
        return os.path.dirname(script)
    rutas = carpetas_posibles()
    return rutas[0] if rutas else tempfile.gettempdir()


def cargar_parametros():
    P = json.loads(json.dumps(DEFECTO))   # copia profunda
    ruta = PRESET or buscar("chopp-preset.json")
    if not ruta:
        print("  sin preset: uso los valores de DEFECTO")
        return P, None
    with open(ruta, "r", encoding="utf-8") as f:
        datos = json.load(f)
    for k, v in datos.items():
        if k == "colores" and isinstance(v, dict):
            P["colores"].update(v)
        else:
            P[k] = v
    print("  preset: %s" % ruta)
    return P, ruta


# ============================================================
#  AUXILIARES
# ============================================================

def altura_total(P):
    return sum(float(b["alto"]) for b in P["bandas"])


def resolucion(P):
    nombre = P.get("patron", "malla")
    ku, kv, f = PATRONES.get(nombre, PATRONES["malla"])
    activo = nombre != "liso" and P["profundidad"] > 0
    cols = max(6, int(round(2.0 * math.pi * P["radioInf"] / max(0.5, P["celda"]))))
    segmentos = P["segmentosMin"]
    if activo and ku > 0:
        segmentos = max(segmentos, int(P["muestras"] * cols * ku))
    segmentos = min(1400, int(segmentos))
    res_tejido = P["resZ"]
    if activo and kv > 0:
        res_tejido = P["celda"] / (P["muestras"] * kv)
    return {
        "ku": ku, "kv": kv, "f": f, "activo": activo,
        "cols": cols, "segmentos": segmentos, "res": res_tejido,
    }


def radio_base(P, z, altura):
    t = max(0.0, min(1.0, z / (altura or 1.0)))
    return P["radioInf"] + (P["radioSup"] - P["radioInf"]) * t


def radio_en_z(P, z):
    """Radio de la pared a una altura, contando el relieve de la banda."""
    altura = altura_total(P)
    z_ini = P["chaflanBase"]
    z_fin = altura - P["chaflanTope"]
    f = (z - z_ini) / max(0.001, z_fin - z_ini)
    rel = P["bandas"][0]["relieve"] if P["bandas"] else 0.0
    acc = 0.0
    for b in P["bandas"]:
        f0 = acc / altura
        f1 = (acc + b["alto"]) / altura
        if f0 <= f < f1:
            rel = b["relieve"]
            break
        if f >= f1:
            rel = b["relieve"]
        acc += b["alto"]
    return radio_base(P, z, altura) + rel


def srgb_lineal(v):
    v = v / 255.0
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4


def color_de(hexa):
    h = str(hexa).lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    try:
        r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4))
    except Exception:
        r = g = b = 128
    return (srgb_lineal(r), srgb_lineal(g), srgb_lineal(b), 1.0)


def material(nombre, color):
    m = bpy.data.materials.get(nombre)
    if m is None:
        m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    for n in m.node_tree.nodes:
        if n.type == "BSDF_PRINCIPLED":
            if "Base Color" in n.inputs:
                n.inputs["Base Color"].default_value = color
            if "Roughness" in n.inputs:
                n.inputs["Roughness"].default_value = 0.7
    m.diffuse_color = color
    return m


def nuevo_objeto(nombre, bm, mats):
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(nombre, me)
    for m in mats:
        ob.data.materials.append(m)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def activar(ob):
    for o in bpy.context.view_layer.objects:
        if o:   # recien vaciada la escena, la lista puede traer huecos
            o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def borrar(ob):
    if ob and ob.name in bpy.data.objects:
        bpy.data.objects.remove(ob, do_unlink=True)


# ============================================================
#  PERFIL Y CUERPO
# ============================================================

def construir_perfil(P, res, cal=None):
    altura = altura_total(P)
    z_ini = P["chaflanBase"]
    z_fin = altura - P["chaflanTope"]
    span = max(0.001, z_fin - z_ini)

    cortes = [0.0]
    acc = 0.0
    for b in P["bandas"]:
        acc += b["alto"]
        cortes.append(acc)

    def z_de(a):
        return z_ini + (a / altura) * span

    anillos = []
    tiras = []
    n = len(P["bandas"])

    for k, b in enumerate(P["bandas"]):
        z0, z1 = z_de(cortes[k]), z_de(cortes[k + 1])
        alto = z1 - z0
        rol = ROLES.index(b["rol"]) if b["rol"] in ROLES else 0
        ch = min(P["chaflan"], 0.40 * alto)
        ini = z0 + (ch if k > 0 else 0.0)
        fin = z1 - (ch if k < n - 1 else 0.0)

        if anillos:
            prev = anillos[-1]
            rol_ch = rol if b["relieve"] >= prev["rel"] else tiras[-1]
            prev["corte"] = True
            anillos.append({"z": ini, "rel": b["relieve"], "tej": b["tejido"],
                            "can": b["canas"], "ban": k, "corte": True})
            tiras.append(rol_ch)
        else:
            anillos.append({"z": ini, "rel": b["relieve"], "tej": b["tejido"],
                            "can": b["canas"], "ban": k, "corte": False})

        paso = res["res"] if (b["tejido"] and res["activo"]) else P["resZ"]
        if cal and cal.motivos(k):
            paso = min(paso, cal.paso)
        largo = max(0.0, fin - ini)
        pasos = max(1, int(math.ceil(largo / max(0.05, paso))))
        for i in range(1, pasos + 1):
            anillos.append({"z": ini + largo * i / pasos, "rel": b["relieve"],
                            "tej": b["tejido"], "can": b["canas"], "ban": k, "corte": False})
            tiras.append(rol)

    pri, ult = anillos[0], anillos[-1]
    rel0 = radio_base(P, pri["z"], altura) + pri["rel"] - P["chaflanBase"] - radio_base(P, 0, altura)
    rel1 = radio_base(P, ult["z"], altura) + ult["rel"] - P["chaflanTope"] - radio_base(P, altura, altura)
    pri["corte"] = True
    ult["corte"] = True
    anillos.insert(0, {"z": 0.0, "rel": rel0, "tej": False, "can": False, "corte": False})
    tiras.insert(0, tiras[0])
    anillos.append({"z": altura, "rel": rel1, "tej": False, "can": False, "corte": False})
    tiras.append(tiras[-1])

    return anillos, tiras, altura


class Calado:
    """Motivos calados, identico a web/js/taller/calado.js.

    Donde va cada uno y con que contorno ya viene resuelto en el preset
    (caladoPlan): aca solo se muestrea.
    """

    def __init__(self, P):
        self.plan = P["caladoPlan"]
        self.paso = self.plan["paso"]
        self.rampa = self.paso * 1.1
        self.img = P["calado"].get("imagen")
        self.px = [v / 255.0 for v in base64.b64decode(self.img["datos"])] if self.img else None
        self.co = math.cos(self.plan["giro"])
        self.si = math.sin(self.plan["giro"])

    def motivos(self, k):
        b = self.plan["bandas"].get(str(k))
        return b["centros"] if b else []

    def aplicar(self, r, v):
        modo = self.plan["modo"]
        if modo == "calado":
            return r + (min(r, self.plan["fondo"]) - r) * v
        return r + (self.plan["prof"] if modo == "relieve" else -self.plan["prof"]) * v

    def anillo(self, k, z, seg):
        """{indice: cuanto se cala, de 0 a 1} para un anillo."""
        out = {}
        b = self.plan["bandas"].get(str(k))
        if not b:
            return out
        for ang, cz in b["centros"]:
            y = z - cz
            if abs(y) > b["hz"] + self.rampa:
                continue
            medio = (b["hx"] + self.rampa) / b["R"]
            j0 = math.ceil((ang - medio) * seg / (2.0 * math.pi))
            j1 = min(j0 + seg - 1, math.floor((ang + medio) * seg / (2.0 * math.pi)))
            for j in range(j0, j1 + 1):
                x = (2.0 * math.pi * j / seg - ang) * b["R"]
                if b["contorno"]:
                    v = 0.5 - self.distancia(b["contorno"], x, y) / self.rampa
                else:
                    v = self.imagen(b, x, y)
                v = max(0.0, min(1.0, v))
                if v > out.get(j % seg, 0.0):
                    out[j % seg] = v
        return out

    @staticmethod
    def distancia(pts, x, y):
        d = float("inf")
        dentro = False
        bx, by = pts[-1]
        for ax, ay in pts:
            ex, ey, wx, wy = bx - ax, by - ay, x - ax, y - ay
            t = max(0.0, min(1.0, (wx * ex + wy * ey) / ((ex * ex + ey * ey) or 1.0)))
            d = min(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2)
            if (ay > y) != (by > y) and x < ex * (y - ay) / ey + ax:
                dentro = not dentro
            bx, by = ax, ay
        return -math.sqrt(d) if dentro else math.sqrt(d)

    def imagen(self, b, x, y):
        an, al, px = self.img["ancho"], self.img["alto"], self.px
        suma = 0.0
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                a = x + i * self.paso / 3.0
                c = y + j * self.paso / 3.0
                u = (a * self.co + c * self.si) / b["ancho"] + 0.5
                v = 0.5 - (-a * self.si + c * self.co) / b["alto"]
                if u < 0 or u > 1 or v < 0 or v > 1:
                    continue
                fx = max(0.0, min(an - 1, u * an - 0.5))
                fy = max(0.0, min(al - 1, v * al - 0.5))
                x0, y0 = min(an - 2, int(fx)), min(al - 2, int(fy))
                tx, ty = fx - x0, fy - y0
                o = y0 * an + x0
                w = ((px[o] * (1 - tx) + px[o + 1] * tx) * (1 - ty)
                     + (px[o + an] * (1 - tx) + px[o + an + 1] * tx) * ty)
                if self.plan["invertir"]:
                    w = 1.0 - w
                if not self.plan["grises"]:
                    w = max(0.0, min(1.0, (w - self.plan["umbral"]) * 6.0 + 0.5))
                suma += w
        return suma / 9.0


def construir_cuerpo(P, res, mats):
    cal = Calado(P) if P.get("caladoPlan") else None
    if not cal and P.get("calado", {}).get("motivo", "ninguno") != "ninguno":
        print("  OJO: el preset pide calado pero no trae el reparto. Guardalo de nuevo "
              "con el boton Guardar preset de la web.")
    anillos, tiras, altura = construir_perfil(P, res, cal)
    SEG = res["segmentos"]
    if cal:
        vuelta = 2.0 * math.pi * max(P["radioInf"], P["radioSup"])
        SEG = min(1400, max(SEG, int(math.ceil(vuelta / cal.paso))))
        print("  calado: %d motivos" % cal.plan["total"])
    ncan = max(1, min(int(P["canas"]), SEG // 4))
    cos_t = [math.cos(2.0 * math.pi * j / SEG) for j in range(SEG)]
    sin_t = [math.sin(2.0 * math.pi * j / SEG) for j in range(SEG)]

    bm = bmesh.new()

    def emitir(an):
        rb = radio_base(P, an["z"], altura) + an["rel"]
        pvz = res["kv"] * math.pi * (an["z"] / max(0.5, P["celda"]))
        fila = []
        hundir = cal.anillo(an["ban"], an["z"], SEG) if cal and "ban" in an else {}
        for j in range(SEG):
            u = j / SEG
            r = rb
            if res["activo"] and an["tej"]:
                r += P["profundidad"] * res["f"](res["ku"] * math.pi * res["cols"] * u, pvz)
            if an["can"] and P["canasProf"] > 0:
                r += P["canasProf"] * 0.5 * (1.0 - math.cos(2.0 * math.pi * ncan * u))
            if j in hundir:
                r = cal.aplicar(r, hundir[j])
            fila.append(bm.verts.new((r * cos_t[j], r * sin_t[j], an["z"])))
        return fila

    reuso = None
    for s in range(len(anillos) - 1):
        a = reuso if reuso else emitir(anillos[s])
        b = emitir(anillos[s + 1])
        mi = tiras[s]
        for j in range(SEG):
            k = (j + 1) % SEG
            f = bm.faces.new((a[j], a[k], b[k], b[j]))
            f.material_index = mi
        reuso = None if anillos[s + 1]["corte"] else b

    tapa_inf = bm.faces.new(list(reversed(emitir(anillos[0]))))
    tapa_inf.material_index = tiras[0]
    tapa_sup = bm.faces.new(emitir(anillos[-1]))
    tapa_sup.material_index = tiras[-1]

    # cada corte de banda y cada tapa emiten su propio anillo, asi que hay
    # vertices encimados. Sin soldarlos la malla queda abierta: con asa lo tapaba
    # la booleana, pero sin asa salian 14.208 aristas no-manifold.
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    ob = nuevo_objeto("BaseChopp", bm, mats)
    print("  cuerpo: %d anillos x %d segmentos" % (len(anillos), SEG))
    return ob, altura


# ============================================================
#  ASA
# ============================================================

def redondear(pts, radio, segs=16):
    if len(pts) < 3 or radio <= 0.0:
        return list(pts)
    out = [pts[0]]
    for i in range(1, len(pts) - 1):
        A, B, C = pts[i - 1], pts[i], pts[i + 1]
        d1 = (A[0] - B[0], A[1] - B[1])
        d2 = (C[0] - B[0], C[1] - B[1])
        l1 = math.hypot(*d1)
        l2 = math.hypot(*d2)
        if l1 < 1e-6 or l2 < 1e-6:
            out.append(B)
            continue
        d1 = (d1[0] / l1, d1[1] / l1)
        d2 = (d2[0] / l2, d2[1] / l2)
        cos = max(-1.0, min(1.0, d1[0] * d2[0] + d1[1] * d2[1]))
        ang = math.acos(cos)
        if ang < 1e-3 or abs(ang - math.pi) < 1e-3:
            out.append(B)
            continue
        mitad = ang * 0.5
        t = min(radio / math.tan(mitad), 0.5 * l1, 0.5 * l2)
        r = t * math.tan(mitad)
        P1 = (B[0] + d1[0] * t, B[1] + d1[1] * t)
        P2 = (B[0] + d2[0] * t, B[1] + d2[1] * t)
        bis = (d1[0] + d2[0], d1[1] + d2[1])
        lb = math.hypot(*bis) or 1.0
        bis = (bis[0] / lb, bis[1] / lb)
        h = r / math.sin(mitad)
        cen = (B[0] + bis[0] * h, B[1] + bis[1] * h)
        a1 = math.atan2(P1[1] - cen[1], P1[0] - cen[0])
        a2 = math.atan2(P2[1] - cen[1], P2[0] - cen[0])
        da = (a2 - a1 + math.pi) % (2.0 * math.pi) - math.pi
        for k in range(segs + 1):
            a = a1 + da * k / segs
            out.append((cen[0] + r * math.cos(a), cen[1] + r * math.sin(a)))
    out.append(pts[-1])
    return out


def remuestrear(pts, paso):
    acc = [0.0]
    for i in range(1, len(pts)):
        acc.append(acc[-1] + math.dist(pts[i], pts[i - 1]))
    total = acc[-1]
    n = max(12, min(1200, int(round(total / max(0.05, paso)))))
    out = []
    j = 0
    for i in range(n + 1):
        s = total * i / n
        while j < len(acc) - 2 and acc[j + 1] < s:
            j += 1
        seg = acc[j + 1] - acc[j]
        t = 0.0 if seg < 1e-9 else (s - acc[j]) / seg
        out.append((pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t,
                    pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t))
    return out, total


def seccion_perfil(n, hn, hy, e):
    pts = []
    p = 2.0 / max(0.5, e)
    for i in range(n):
        t = 2.0 * math.pi * i / n
        c, s = math.cos(t), math.sin(t)
        pts.append((hn * math.copysign(abs(c) ** p, c),
                    hy * math.copysign(abs(s) ** p, s)))
    return pts


def material_por_z(P, z, altura):
    z_ini = P["chaflanBase"]
    z_fin = altura - P["chaflanTope"]
    f = (z - z_ini) / max(0.001, z_fin - z_ini)
    acc = 0.0
    for b in P["bandas"]:
        f0 = acc / altura
        f1 = (acc + b["alto"]) / altura
        if f0 <= f < f1:
            return ROLES.index(b["rol"]) if b["rol"] in ROLES else 0
        acc += b["alto"]
    return 0


def construir_asa(P, res, mats, altura):
    zt = P["asaZSup"] * altura
    zb = P["asaZInf"] * altura
    if zt - zb < P["asaBrazo"] * 1.2:
        print("  asa: los brazos quedan muy juntos, la salteo")
        return None

    rt = radio_base(P, zt, altura)
    rb = radio_base(P, zb, altura)
    x_ext = max(rt, rb) + P["asaHueco"] + P["asaBrazo"] * 0.5

    guia = [
        (rt - P["asaEmpotre"], zt),
        (x_ext, zt),
        (x_ext, zb),
        (rb - P["asaEmpotre"], zb),
    ]
    guia = redondear(guia, P["asaRadio"], 16)
    guia, largo = remuestrear(guia, res["res"] if res["activo"] else 2.0)

    perim = 1.8 * (P["asaBrazo"] + P["asaChapa"])
    cols = max(4, int(round(perim / max(0.5, P["celda"])))) if res["activo"] else 0
    nsec = max(int(P["asaSeccion"]), int(P["muestras"]) * cols) if res["activo"] else int(P["asaSeccion"])
    sec = seccion_perfil(nsec, P["asaBrazo"] * 0.5, P["asaChapa"] * 0.5, P["asaPerfil"])

    bm = bmesh.new()
    anillos = []
    s_acc = 0.0
    for i, Pt in enumerate(guia):
        if i > 0:
            s_acc += math.dist(Pt, guia[i - 1])
        if i == 0:
            T = (guia[1][0] - guia[0][0], guia[1][1] - guia[0][1])
        elif i == len(guia) - 1:
            T = (Pt[0] - guia[i - 1][0], Pt[1] - guia[i - 1][1])
        else:
            T = (guia[i + 1][0] - guia[i - 1][0], guia[i + 1][1] - guia[i - 1][1])
        L = math.hypot(*T) or 1.0
        nx, nz = T[1] / L, -T[0] / L

        pvs = res["kv"] * math.pi * (s_acc / max(0.5, P["celda"]))
        fila = []
        for q in range(nsec):
            pn, py = sec[q]
            if res["activo"]:
                d = math.hypot(pn, py) or 1.0
                b = P["profundidad"] * res["f"](res["ku"] * math.pi * cols * (q / nsec), pvs)
                pn += b * pn / d
                py += b * py / d
            fila.append(bm.verts.new((Pt[0] + nx * pn, py, Pt[1] + nz * pn)))
        anillos.append(fila)

    for i in range(len(anillos) - 1):
        a, b = anillos[i], anillos[i + 1]
        for j in range(nsec):
            k = (j + 1) % nsec
            bm.faces.new((a[j], a[k], b[k], b[j]))
    bm.faces.new(list(reversed(anillos[0])))
    bm.faces.new(anillos[-1])
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))

    # cortes netos en los limites de banda, para que las franjas del asa
    # queden alineadas con las del cuerpo
    zs = [v.co.z for v in bm.verts]
    zmin, zmax = min(zs), max(zs)
    z_ini = P["chaflanBase"]
    span = max(0.001, altura - P["chaflanTope"] - z_ini)
    limites = set()
    acc = 0.0
    for b in P["bandas"]:
        limites.add(z_ini + (acc / altura) * span)
        acc += b["alto"]
        limites.add(z_ini + (acc / altura) * span)
    for zc in sorted(limites):
        if zmin + 0.3 < zc < zmax - 0.3:
            bmesh.ops.bisect_plane(
                bm, geom=list(bm.verts) + list(bm.edges) + list(bm.faces),
                dist=1e-4, plane_co=(0.0, 0.0, zc), plane_no=(0.0, 0.0, 1.0),
                clear_inner=False, clear_outer=False)

    for f in bm.faces:
        f.material_index = material_por_z(P, f.calc_center_median().z, altura)

    ob = nuevo_objeto("_asa_tmp", bm, mats)
    print("  asa: recorrido %.1f mm, %d secciones x %d" % (largo, len(anillos), nsec))
    return ob


# ============================================================
#  CALCAS
# ============================================================

def orientar(bm):
    """Normales para afuera, letra por letra.

    recalc_face_normals deja coherente cada pieza suelta, pero en letras finas a
    veces elige el lado equivocado y la pieza queda dada vuelta entera. El
    volumen con signo lo delata.
    """
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    vistas = set()
    for semilla in bm.faces:
        if semilla in vistas:
            continue
        isla = []
        pila = [semilla]
        vistas.add(semilla)
        while pila:
            f = pila.pop()
            isla.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g not in vistas:
                        vistas.add(g)
                        pila.append(g)
        vol = 0.0
        for f in isla:
            a = f.verts[0].co
            for k in range(1, len(f.verts) - 1):
                vol += a.dot(f.verts[k].co.cross(f.verts[k + 1].co))
        if vol < 0:
            bmesh.ops.reverse_faces(bm, faces=isla)


def teselar(bm, maxima=ARISTA, vueltas=20):
    # las curvas convertidas a malla traen vertices duplicados en los empalmes
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    for _ in range(vueltas):
        largas = [e for e in bm.edges if e.calc_length() > maxima]
        if not largas:
            break
        bmesh.ops.subdivide_edges(bm, edges=largas, cuts=1, use_grid_fill=False)
        # subdividir parte las aristas pero puede dejar la cara entera, con
        # muchos lados. Sin volver a triangular, en un escudo de 45 mm quedaban
        # caras de lado a lado que al curvarse se hundian en la pared.
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    return bm


def curva_a_malla(ob):
    activar(ob)
    bpy.ops.object.convert(target="MESH")
    return bpy.context.view_layer.objects.active


def archivo_de_fuente(clave):
    """Baja (una sola vez) la tipografia que usa la web y devuelve su ruta.

    Las direcciones se leen de web/js/taller/fuentes.js para no tener dos listas.
    """
    registro = buscar(os.path.join("..", "web", "js", "taller", "fuentes.js"))
    if not registro:
        return None
    with open(registro, "r", encoding="utf-8") as f:
        js = f.read()
    m = re.search(r'\b%s:\s*(ttf|tfc)\("[^"]*",\s*"[^"]*",\s*"([^"]+)"\)' % re.escape(clave), js)
    if not m:
        return None
    base = re.search(r'const %s = "([^"]+)"' % ("G" if m.group(1) == "ttf" else "T"), js)
    if not base:
        return None

    carpeta = os.path.join(carpeta_base(), "fuentes")
    ruta = os.path.join(carpeta, m.group(2).split("/")[-1])
    if not os.path.isfile(ruta):
        print("  bajando la tipografia %s" % clave)
        with urllib.request.urlopen(base.group(1) + m.group(2), timeout=30) as resp:
            datos = resp.read()
        os.makedirs(carpeta, exist_ok=True)
        with open(ruta, "wb") as f:
            f.write(datos)
    return ruta


def escala_ttf(ruta):
    """Blender escala el texto por la altura de caja de la fuente y la web por
    el em. Este factor lleva una medida a la otra."""
    with open(ruta, "rb") as f:
        d = f.read()
    for i in range(struct.unpack(">H", d[4:6])[0]):
        reg = 12 + 16 * i
        if d[reg:reg + 4] == b"head":
            h = struct.unpack(">I", d[reg + 8:reg + 12])[0]
            em = struct.unpack(">H", d[h + 18:h + 20])[0]
            _, y0, _, y1 = struct.unpack(">4h", d[h + 36:h + 44])
            return (y1 - y0) / em
    return 1.0


def curva_typeface(ruta, texto, tam):
    """Curva 2D a partir de un typeface.json de three, que Blender no lee."""
    with open(ruta, "r", encoding="utf-8") as f:
        datos = json.load(f)
    esc = tam / datos["resolution"]
    cur = bpy.data.curves.new("_calca_txt", type="CURVE")
    cur.dimensions = "2D"
    cur.fill_mode = "BOTH"
    avance = 0.0
    for ch in texto:
        g = datos["glyphs"].get(ch) or datos["glyphs"].get("?")
        if not g:
            continue
        contornos = []
        t = g.get("o", "").split()
        i = 0
        while i < len(t):
            op = t[i]
            n = {"m": 2, "l": 2, "q": 4, "b": 6}.get(op, 0)
            v = [float(x) for x in t[i + 1:i + 1 + n]]
            i += 1 + n
            if op == "m":
                contornos.append([(v[0], v[1])])
            elif op == "l":
                contornos[-1].append((v[0], v[1]))
            elif op in "qb" and n:
                # el punto final viene primero y despues los de control
                p0 = contornos[-1][-1]
                ctl = [p0] + [(v[k], v[k + 1]) for k in range(2, n, 2)] + [(v[0], v[1])]
                for k in range(1, 9):
                    u = k / 8.0
                    ps = ctl
                    while len(ps) > 1:   # De Casteljau
                        ps = [(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u)
                              for a, b in zip(ps, ps[1:])]
                    contornos[-1].append(ps[0])
        for pts in contornos:
            limpio = [p for k, p in enumerate(pts) if p != pts[k - 1]]
            if len(limpio) < 3:
                continue
            sp = cur.splines.new("POLY")
            sp.points.add(len(limpio) - 1)
            for q, p in zip(sp.points, limpio):
                q.co = ((p[0] + avance) * esc, p[1] * esc, 0.0, 1.0)
            sp.use_cyclic_u = True
        avance += g.get("ha", 0)
    return cur


def plana_de_texto(c):
    prof = c.get("relieve", 1.2) + HUNDIR
    tam = c.get("tamano", 14)
    texto = c.get("texto", "")
    clave = c.get("fuente", "")

    ruta = None
    try:
        ruta = archivo_de_fuente(clave)
    except Exception as e:
        print("  no pude bajar la tipografia %s (%s)" % (clave, e))
    if not ruta:
        print("  OJO: '%s' sale con la tipografia de Blender, no con la de la web" % texto)

    if ruta and ruta.endswith(".json"):
        cur = curva_typeface(ruta, texto, tam)
    else:
        cur = bpy.data.curves.new("_calca_txt", type="FONT")
        cur.body = texto
        cur.size = tam
        if ruta:
            cur.font = bpy.data.fonts.load(ruta, check_existing=True)
            cur.size = tam * escala_ttf(ruta)
        cur.align_x = "CENTER"
        cur.align_y = "CENTER"
    cur.extrude = prof * 0.5
    ob = bpy.data.objects.new("_calca_txt", cur)
    bpy.context.scene.collection.objects.link(ob)
    return curva_a_malla(ob)


def importar_svg(ruta):
    """El importador de SVG es un addon; con --factory-startup viene apagado."""
    try:
        import addon_utils
        addon_utils.enable("io_curve_svg", default_set=False, persistent=False)
    except Exception:
        pass
    for llamar in (lambda: bpy.ops.import_curve.svg(filepath=ruta),
                   lambda: bpy.ops.wm.svg_import(filepath=ruta)):
        try:
            llamar()
            return True
        except Exception:
            continue
    return False


def plana_de_svg(c):
    prof = c.get("relieve", 1.2) + HUNDIR
    ruta = os.path.join(tempfile.gettempdir(), "_chopp_calca_%d.svg" % c.get("id", 0))
    with open(ruta, "w", encoding="utf-8") as f:
        f.write(c.get("svg", ""))

    antes = set(bpy.data.objects)
    if not importar_svg(ruta):
        print("  calca SVG: no se pudo importar '%s'" % c.get("nombre", ""))
        return None
    nuevos = [o for o in bpy.data.objects if o not in antes and o.type == "CURVE"]
    if not nuevos:
        print("  calca SVG: el archivo no trajo contornos")
        return None

    for o in nuevos:
        o.data.extrude = prof * 0.5
        o.data.dimensions = "2D"
        o.data.resolution_u = 12   # sin esto los arcos salen facetados

    activar(nuevos[0])
    for o in nuevos:
        o.select_set(True)
    bpy.context.view_layer.objects.active = nuevos[0]
    if len(nuevos) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob = curva_a_malla(ob)

    # el SVG entra en metros de Blender y con Y para abajo
    ancho = ob.dimensions.x or 1.0
    f = c.get("tamano", 45) / ancho
    ob.scale = (f, -f, 1.0)
    activar(ob)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return ob


def curva_de_siluetas(formas):
    """Curva 2D con los contornos que el preset trae ya recortados, en mm."""
    cur = bpy.data.curves.new("_calca_svg", type="CURVE")
    cur.dimensions = "2D"
    cur.fill_mode = "BOTH"
    for forma in formas:
        for pts in forma:   # el primero es el borde y los demas, huecos
            sp = cur.splines.new("POLY")
            sp.points.add(len(pts) - 1)
            for q, p in zip(sp.points, pts):
                q.co = (p[0], p[1], 0.0, 1.0)
            sp.use_cyclic_u = True
    return cur


def planas_de_calca(c):
    """Lista de (color, objeto plano). color None = el del rol de la calca."""
    if c.get("tipo") == "texto":
        return [(None, plana_de_texto(c))]
    if not c.get("siluetas"):
        if c.get("svgColores") and c.get("nColores", 1) > 1:
            print("  OJO: '%s' sale de un solo color. Volve a guardar el preset "
                  "desde la web para que traiga los colores." % c.get("nombre", ""))
        return [(None, plana_de_svg(c))]
    partes = []
    for s in c["siluetas"]:
        cur = curva_de_siluetas(s["formas"])
        cur.extrude = (c.get("relieve", 1.2) + HUNDIR) * 0.5
        ob = bpy.data.objects.new("_calca_svg", cur)
        bpy.context.scene.collection.objects.link(ob)
        partes.append((s.get("color"), curva_a_malla(ob)))
    return partes


def construir_calcas(P, mats, altura):
    salida = []
    for c in P.get("calcas", []):
        try:
            planas = [(col, ob) for col, ob in planas_de_calca(c) if ob is not None]
        except Exception as e:
            print("  calca: fallo al construirla (%s)" % e)
            planas = []

        # centrar en XY y apoyar la extrusion en Z=0. El encuadre es uno solo
        # para todos los colores, si no cada uno se iria a su propio centro
        puntos = [v.co for _, ob in planas for v in ob.data.vertices]
        if not puntos:
            for _, ob in planas:
                borrar(ob)
            continue
        dx = -(min(p.x for p in puntos) + max(p.x for p in puntos)) * 0.5
        dy = -(min(p.y for p in puntos) + max(p.y for p in puntos)) * 0.5
        dz = -min(p.z for p in puntos)
        rot = math.radians(c.get("rotacion", 0) or 0)
        cr, sr = math.cos(rot), math.sin(rot)
        piezas = []
        for color, base in planas:
            for v in base.data.vertices:
                x, y = v.co.x + dx, v.co.y + dy
                v.co = (x * cr - y * sr, x * sr + y * cr, v.co.z + dz)
            bm0 = bmesh.new()
            bm0.from_mesh(base.data)
            teselar(bm0)
            borrar(base)
            mat = material("Calca_" + color.lstrip("#"), color_de(color)) if color else None
            piezas.append((mat, bm0))

        R = max(1.0, radio_en_z(P, c.get("z", altura * 0.5)))
        veces = max(1, int(round(c.get("repetir", 1) or 1)))
        arco = 360.0 if veces <= 1 else float(c.get("arco", 360))
        paso = 0.0 if veces <= 1 else arco / (veces if arco >= 359.9 else max(1, veces - 1))
        rol = ROLES.index(c.get("rol", "vivo")) if c.get("rol") in ROLES else 2

        for n in range(veces):
            th0 = math.radians((c.get("angulo", 180) or 0) + n * paso)
            for mat, bm0 in piezas:
                bm = bm0.copy()
                for v in bm.verts:
                    x, y, d = v.co.x, v.co.y, v.co.z
                    th = th0 + x / R
                    r = R - HUNDIR + d
                    v.co = (r * math.cos(th), r * math.sin(th), c.get("z", 0) + y)
                orientar(bm)
                ob = nuevo_objeto("_calca_tmp", bm, [mat] if mat else mats)
                for f in ob.data.polygons:
                    f.material_index = 0 if mat else rol
                salida.append(ob)

        for _, bm0 in piezas:
            bm0.free()

    if salida:
        print("  calcas: %d piezas" % len(salida))
    return salida


# ============================================================
#  NEGATIVO
# ============================================================

def cilindro(nombre, radio, z0, z1, segs=96):
    bm = bmesh.new()
    bajo, alto = [], []
    for j in range(segs):
        a = 2.0 * math.pi * j / segs
        x, y = radio * math.cos(a), radio * math.sin(a)
        bajo.append(bm.verts.new((x, y, z0)))
        alto.append(bm.verts.new((x, y, z1)))
    for j in range(segs):
        k = (j + 1) % segs
        bm.faces.new((bajo[j], bajo[k], alto[k], alto[j]))
    bm.faces.new(list(reversed(bajo)))
    bm.faces.new(alto)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    return nuevo_objeto(nombre, bm, [])


# ============================================================
#  MAIN
# ============================================================

def main():
    t0 = time.time()

    if bpy.context.object is not None and bpy.context.object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")

    if LIMPIAR_ESCENA:
        bpy.ops.wm.read_factory_settings(use_empty=True)
    else:
        for ob in list(bpy.data.objects):
            if ob.name.startswith(("BaseChopp", "_asa_tmp", "_calca", "Calca_",
                                   "NEGATIVO_Vaso")):
                borrar(ob)

    u = bpy.context.scene.unit_settings
    u.system = "METRIC"
    u.scale_length = 0.001
    u.length_unit = "MILLIMETERS"

    print("Generando BaseChopp...")
    P, _ = cargar_parametros()
    res = resolucion(P)
    print("  patron '%s', %d segmentos" % (P.get("patron"), res["segmentos"]))

    mats = [material("Color_" + r.capitalize(), color_de(P["colores"][r])) for r in ROLES]

    cuerpo, altura = construir_cuerpo(P, res, mats)

    # El asa se une al cuerpo: son una sola pieza y la booleana sale limpia.
    if P.get("asa", True):
        asa = construir_asa(P, res, mats, altura)
        if asa:
            activar(cuerpo)
            mod = cuerpo.modifiers.new("Unir", "BOOLEAN")
            mod.operation = "UNION"
            # EXACT por las dudas. Se le echaba la culpa a MANIFOLD de devolver
            # 14.208 aristas abiertas, pero eran los vertices sin soldar del
            # cuerpo: con la malla cerrada los dos solvers dan cero.
            try:
                mod.solver = "EXACT"
            except TypeError:
                pass
            mod.object = asa
            bpy.ops.object.modifier_apply(modifier=mod.name)
            borrar(asa)
            print("  asa unida al cuerpo")

    # Las calcas NO se unen: quedan como solidos aparte que penetran la pared,
    # igual que en la web. Unirlas con booleanas ensucia el cuerpo (cientos de
    # aristas no-manifold por las tangencias contra el relieve del patron) y no
    # hace falta: el slicer las fusiona al laminar.
    calcas = construir_calcas(P, mats, altura)
    for i, ob in enumerate(calcas, 1):
        ob.name = "Calca_%02d" % i

    activar(cuerpo)
    if SUAVIZADO:
        for intento in ("shade_auto_smooth", "shade_smooth_by_angle", "shade_smooth"):
            try:
                op = getattr(bpy.ops.object, intento)
                op(angle=math.radians(30.0)) if intento != "shade_smooth" else op()
                break
            except Exception:
                continue

    r = P["vasoDiam"] * 0.5 + P["vasoHolgura"]
    neg = cilindro("NEGATIVO_Vaso", r, altura - P["vasoProf"], altura + 5.0)
    neg.display_type = "WIRE"
    neg.hide_render = True

    me = cuerpo.data
    xs = [v.co.x for v in me.vertices]
    ys = [v.co.y for v in me.vertices]
    zs = [v.co.z for v in me.vertices]

    print("-" * 58)
    print("Listo en %.1f s" % (time.time() - t0))
    print("  caras ................ %d" % len(me.polygons))
    print("  alto ................. %.1f mm" % (max(zs) - min(zs)))
    print("  ancho total con asa .. %.1f mm" % (max(xs) - min(xs)))
    print("  profundidad .......... %.1f mm" % (max(ys) - min(ys)))
    print("  NEGATIVO_Vaso ........ diam %.1f mm, prof %.1f mm" % (2.0 * r, P["vasoProf"]))
    print("-" * 58)

    if EXPORTAR_STL:
        destino = RUTA_STL or os.path.join(carpeta_base(), "BaseChopp.stl")
        activar(cuerpo)
        for ob in calcas:
            ob.select_set(True)   # las calcas van en el mismo STL
        try:
            bpy.ops.wm.stl_export(filepath=destino, export_selected_objects=True)
        except AttributeError:
            bpy.ops.export_mesh.stl(filepath=destino, use_selection=True)
        print("STL exportado: %s" % destino)

    return cuerpo


if __name__ == "__main__":
    main()
