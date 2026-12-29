// Geometría del parche: una base de uno o varios renglones de texto en
// relieve. La base puede seguir el contorno de las letras ("recortado") o ser
// una forma geométrica.

import * as THREE from "three";
import { TextGeometry } from "three/addons/geometries/TextGeometry.js";
import { formasDe, listo, POR_DEFECTO } from "./fuentes.js";
import { contornoDeFormas } from "./contorno.js";

export const FORMAS = {
  recortado:  "Recortado (sigue el texto)",
  circulo:    "Círculo",
  ovalo:      "Óvalo",
  rectangulo: "Rectángulo",
  cuadrado:   "Cuadrado",
  hexagono:   "Hexágono",
  escudo:     "Escudo",
};

export function renglonNuevo(texto) {
  return {
    texto: texto === undefined ? "TEXTO" : texto,
    fuente: "",          // vacío = la fuente general del parche
    color: "",           // vacío = el color general del texto
    tamano: 100,         // % del tamaño base
    sep: 0,              // separación extra entre letras, en mm
    dx: 0,
    dy: 0,
  };
}

export function porDefecto() {
  return {
    archivo: "",         // nombre de lo que se descarga; vacío, sale del texto
    renglones: [renglonNuevo("para que"), renglonNuevo("vacilen")],
    fuente: POR_DEFECTO,
    tamano: 16,          // mm de alto de letra del renglón base
    separacion: 0,       // mm entre caracteres
    anchoTexto: 100,     // % de ancho (condensar o estirar)
    interlinea: 1.15,    // múltiplo del tamaño
    forma: "recortado",
    rellenarBase: true,  // base maciza bajo los ojos de las letras
    cierre: 2.5,         // mm: tapa aberturas de hasta el doble de esto
    suavizado: 0.35,     // mm de tolerancia del borde
    margen: 4.5,         // mm de base alrededor del texto
    altoBase: 2.4,       // mm
    altoTexto: 1.6,      // mm
    biselTexto: 0,       // mm de bisel en las letras
    colorBase: "#f2f3f5",
    colorTexto: "#c8114b",
  };
}

export function normalizar(P) {
  const base = porDefecto();
  const out = Object.assign({}, base, P || {});
  if (!Array.isArray(out.renglones) || !out.renglones.length) {
    out.renglones = base.renglones;
  }
  out.renglones = out.renglones.map((r) => Object.assign(renglonNuevo(), r));
  return out;
}

// --------------------------------------------------- formas de la base

// Todas las formas se agrandan lo necesario para CONTENER la caja del texto.
// Un círculo de radio max(ancho,alto)/2 deja las esquinas del texto afuera: el
// que sirve es el circunscripto.
function formaGeometrica(tipo, ancho, alto, radio) {
  const s = new THREE.Shape();
  const hx = ancho / 2;
  const hy = alto / 2;

  if (tipo === "circulo") {
    s.absarc(0, 0, Math.hypot(hx, hy), 0, Math.PI * 2, false);
    return s;
  }
  if (tipo === "ovalo") {
    const k = Math.SQRT2;   // la elipse más chica que contiene el rectángulo
    s.absellipse(0, 0, hx * k, hy * k, 0, Math.PI * 2, false, 0);
    return s;
  }
  if (tipo === "hexagono") {
    // hexágono de punta a los costados: ancho A, alto B, con los lados
    // inclinados lo bastante abiertos para que el texto no se salga
    const B = hy * 1.3;
    const A = hx / (1 - hy / (2 * B));
    const pts = [[A, 0], [A / 2, B], [-A / 2, B], [-A, 0], [-A / 2, -B], [A / 2, -B]];
    pts.forEach(([x, y], i) => (i === 0 ? s.moveTo(x, y) : s.lineTo(x, y)));
    s.closePath();
    return s;
  }
  if (tipo === "escudo") {
    // los lados rectos bajan hasta el pie del texto; la punta va por debajo
    const w = hx;
    const h = hy;
    const punta = h * 1.75;
    s.moveTo(-w, h);
    s.lineTo(w, h);
    s.lineTo(w, -h);
    s.quadraticCurveTo(w * 0.72, -punta, 0, -punta);
    s.quadraticCurveTo(-w * 0.72, -punta, -w, -h);
    s.closePath();
    return s;
  }

  // rectángulo y cuadrado, con esquinas redondeadas
  let ax = hx;
  let ay = hy;
  if (tipo === "cuadrado") {
    ax = ay = Math.max(hx, hy);
  }
  const r = Math.max(0, Math.min(radio, ax * 0.9, ay * 0.9));
  s.moveTo(-ax + r, -ay);
  s.lineTo(ax - r, -ay);
  s.quadraticCurveTo(ax, -ay, ax, -ay + r);
  s.lineTo(ax, ay - r);
  s.quadraticCurveTo(ax, ay, ax - r, ay);
  s.lineTo(-ax + r, ay);
  s.quadraticCurveTo(-ax, ay, -ax, ay - r);
  s.lineTo(-ax, -ay + r);
  s.quadraticCurveTo(-ax, -ay, -ax + r, -ay);
  s.closePath();
  return s;
}

// --------------------------------------------------- texto

function cajaDeFormas(formas) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const f of formas) {
    const p = f.extractPoints(10);
    for (const v of p.shape) {
      if (v.x < x0) x0 = v.x;
      if (v.y < y0) y0 = v.y;
      if (v.x > x1) x1 = v.x;
      if (v.y > y1) y1 = v.y;
    }
  }
  if (x0 === Infinity) return null;
  return { x0, y0, x1, y1, ancho: x1 - x0, alto: y1 - y0 };
}

// Recorre todos los puntos de control de las formas y los deja tocar.
function transformarFormas(formas, tocar) {
  const porCamino = (camino) => {
    for (const c of camino.curves) {
      for (const k of ["v0", "v1", "v2"]) if (c[k]) tocar(c[k]);
      if (c.points) for (const p of c.points) tocar(p);
      if (c.aX !== undefined) {
        const v = { x: c.aX, y: c.aY };
        tocar(v);
        c.aX = v.x;
        c.aY = v.y;
      }
    }
  };
  for (const f of formas) {
    porCamino(f);
    for (const h of f.holes || []) porCamino(h);
  }
}

function moverFormas(formas, dx, dy) {
  transformarFormas(formas, (p) => { p.x += dx; p.y += dy; });
}

function escalarX(formas, s) {
  if (Math.abs(s - 1) < 1e-6) return;
  transformarFormas(formas, (p) => { p.x *= s; });
}

/** Devuelve las formas de todos los renglones ya ubicadas, centradas en 0,0. */
export function formasDelTexto(P) {
  const renglones = [];
  let faltaFuente = false;

  for (const r of P.renglones) {
    const clave = r.fuente || P.fuente || POR_DEFECTO;
    if (!listo(clave)) { faltaFuente = true; continue; }
    const texto = (r.texto || "").trim();
    if (!texto) continue;
    const tam = P.tamano * (r.tamano / 100);
    const sep = (P.separacion || 0) + (r.sep || 0);
    const formas = formasDe(clave, texto, tam, sep);
    escalarX(formas, (P.anchoTexto || 100) / 100);
    const bb = cajaDeFormas(formas);
    if (!bb) continue;
    renglones.push({ formas, bb, r, tam });
  }

  if (!renglones.length) return { formas: [], colores: [], caja: null, faltaFuente };

  // apilar: el primero arriba
  let y = 0;
  const alturas = [];
  for (const ren of renglones) {
    alturas.push(P.tamano * (ren.r.tamano / 100) * P.interlinea);
  }
  const total = alturas.reduce((a, b) => a + b, 0);
  y = total / 2;

  const todas = [];
  const colores = [];      // los renglones del mismo color van en una sola pieza
  renglones.forEach((ren, i) => {
    y -= alturas[i];
    // centrar horizontalmente y apoyar la línea base
    const dx = -(ren.bb.x0 + ren.bb.x1) / 2 + (ren.r.dx || 0);
    const dy = y + alturas[i] * 0.5 - (ren.bb.y0 + ren.bb.y1) / 2 + (ren.r.dy || 0);
    moverFormas(ren.formas, dx, dy);
    todas.push(...ren.formas);
    const hex = (ren.r.color || P.colorTexto).toLowerCase();
    let c = colores.find((o) => o.hex === hex);
    if (!c) colores.push(c = { hex, formas: [], textos: [] });
    c.formas.push(...ren.formas);
    c.textos.push(ren.r.texto.trim());
  });

  return { formas: todas, colores, caja: cajaDeFormas(todas), faltaFuente };
}

// --------------------------------------------------- parche completo

/** textos: una pieza por color, [{ nombre, hex, geo }]. */
export function construirParche(P) {
  const { formas, colores, caja, faltaFuente } = formasDelTexto(P);
  if (!formas.length) {
    return { base: null, textos: [], medidas: null, faltaFuente, islas: 0 };
  }

  const textos = colores.map((c) => {
    const geo = new THREE.ExtrudeGeometry(c.formas, {
      depth: P.altoTexto,
      bevelEnabled: P.biselTexto > 0,
      bevelThickness: P.biselTexto,
      bevelSize: P.biselTexto,
      bevelSegments: 2,
      curveSegments: 8,
    });
    geo.translate(0, 0, P.altoBase);
    return { nombre: colores.length > 1 ? "Texto " + c.textos.join(" ") : "Texto", hex: c.hex, geo };
  });

  let formasBase;
  let islas = 1;
  if (P.forma === "recortado") {
    const res = contornoDeFormas(formas, P.margen, {
      cierre: P.cierre,
      suavizado: P.suavizado,
      rellenar: P.rellenarBase !== false,
    });
    formasBase = res.formas;
    islas = res.islas;
  } else {
    const ancho = caja.ancho + 2 * P.margen;
    const alto = caja.alto + 2 * P.margen;
    const forma = formaGeometrica(P.forma, ancho, alto, P.margen * 1.2);
    // la forma se arma centrada: llevarla al centro del texto
    const cx = (caja.x0 + caja.x1) / 2;
    const cy = (caja.y0 + caja.y1) / 2;
    formasBase = [forma];
    moverFormas(formasBase, cx, cy);
  }

  if (!formasBase.length) {
    return { base: null, textos, medidas: null, faltaFuente, islas: 0 };
  }

  const base = new THREE.ExtrudeGeometry(formasBase, {
    depth: P.altoBase,
    bevelEnabled: false,
    curveSegments: 8,
  });

  base.computeBoundingBox();
  const bb = base.boundingBox;
  const medidas = {
    ancho: bb.max.x - bb.min.x,
    alto: bb.max.y - bb.min.y,
    espesor: P.altoBase + P.altoTexto + (P.biselTexto > 0 ? P.biselTexto : 0),
  };

  base.computeVertexNormals();
  textos.forEach((t) => t.geo.computeVertexNormals());
  return { base, textos, medidas, faltaFuente, islas };
}
