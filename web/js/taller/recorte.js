// De un SVG a siluetas planas que no se pisan, una por color.
//
// Un SVG se pinta por capas: el círculo blanco va encima del escudo rojo, pero
// el rojo sigue estando abajo. En pantalla da igual; en 3D las dos piezas
// ocuparían el mismo lugar, se verían mezcladas y el slicer tendría que adivinar
// de qué color es cada una. Acá cada color se queda sólo con lo que se ve.
//
// El recorte lo hace Clipper, que trabaja con enteros: por eso no se rompe con
// los bordes que se tocan o coinciden, que en un escudo son lo normal.

import * as THREE from "three";
import ClipperLib from "https://cdn.jsdelivr.net/npm/clipper-lib@6.4.2/+esm";
import { SVGLoader } from "three/addons/loaders/SVGLoader.js";
import { limpiarContorno } from "./fuentes.js";

const { ClipType, PolyType, PolyFillType } = ClipperLib;

const ESCALA = 10000;        // unidades de Clipper por milímetro
const AREA_MINIMA = 0.01;    // mm²: las astillas más chicas no se imprimen
const PASOS_CURVA = 12;      // como mucho; las curvas chicas llevan menos
const DESVIO = 0.01;         // mm que se puede apartar una curva de su dibujo

// Puntos de un contorno. Cada curva se parte según lo que mide impresa: un logo
// vectorizado trae cientos de curvas mínimas y partirlas todas igual tardaba
// minutos. Da lo mismo de ida que de vuelta, así dos formas pegadas coinciden.
function puntosDe(sub, mm) {
  const pts = [];
  for (const c of sub.curves) {
    let n = PASOS_CURVA;
    if (c.isEllipseCurve) n *= 2;
    else if (c.isLineCurve) n = 1;
    else if (c.isCubicBezierCurve) {
      const dob = (a, b, d) => Math.hypot(a.x - 2 * b.x + d.x, a.y - 2 * b.y + d.y);
      const m = Math.max(dob(c.v0, c.v1, c.v2), dob(c.v1, c.v2, c.v3)) * mm;
      n = Math.max(1, Math.min(n, Math.ceil(Math.sqrt((0.75 * m) / DESVIO))));
    }
    for (const p of c.getPoints(n)) {
      const u = pts[pts.length - 1];
      if (!u || !u.equals(p)) pts.push(p);
    }
  }
  return pts;
}

// Las formas que se pintan, de atrás para adelante.
function capasDelSVG(texto) {
  const todas = new SVGLoader().parse(texto).paths.map((p) => {
    const estilo = (p.userData && p.userData.style) || {};
    return {
      color: p.color ? "#" + p.color.getHexString() : "#000000",
      regla: estilo.fillRule === "evenodd" ? PolyFillType.pftEvenOdd : PolyFillType.pftNonZero,
      pintada: estilo.fill !== "none" && estilo.fill !== "transparent"
        && Number(estilo.fillOpacity === undefined ? 1 : estilo.fillOpacity) > 0
        && Number(estilo.opacity === undefined ? 1 : estilo.opacity) > 0,
      subs: p.subPaths,
      contornos: p.subPaths.map((s) => s.getPoints(PASOS_CURVA)),
    };
  });
  // Una forma sin relleno no tapa a las de abajo. Si ninguna tiene relleno, el
  // dibujo es de puras líneas y se rellena todo, que es mejor que nada.
  const pintadas = todas.filter((c) => c.pintada);
  return pintadas.length ? pintadas : todas;
}

/** Los colores de relleno que trae el SVG. */
export function coloresDelSVG(texto) {
  try {
    return [...new Set(capasDelSVG(texto).map((c) => c.color))];
  } catch (e) {
    return [];
  }
}

// `estricta` separa los contornos que se tocan en un punto. Tarda cien veces más,
// así que se pide sólo para lo que se va a mallar.
function operar(tipo, a, b, regla, estricta = false) {
  const c = new ClipperLib.Clipper();
  c.StrictlySimple = estricta;
  c.AddPaths(a, PolyType.ptSubject, true);
  if (b.length) c.AddPaths(b, PolyType.ptClip, true);
  const arbol = new ClipperLib.PolyTree();
  const r = regla === undefined ? PolyFillType.pftNonZero : regla;
  c.Execute(tipo, arbol, r, PolyFillType.pftNonZero);
  return arbol;
}

const caminos = (arbol) => ClipperLib.Clipper.PolyTreeToPaths(arbol);
const unir = (a, b, regla) => operar(ClipType.ctUnion, a, b, regla);

/**
 * Devuelve [{ color, formas: [{ borde, huecos }] }], con los puntos en
 * milímetros, centrados en 0,0 y con la Y para arriba. `ancho` es el ancho
 * total. Con `porColor` en false sale una sola silueta, con color null.
 */
export function siluetasDeSVG(texto, ancho, porColor) {
  const capas = capasDelSVG(texto);

  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const c of capas) for (const pts of c.contornos) for (const p of pts) {
    x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x);
    y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
  }
  if (!(x1 - x0 > 1e-6)) return [];
  const f = (ancho / (x1 - x0)) * ESCALA;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;

  let tapado = [];
  const visibles = new Map();
  // de adelante para atrás: cada capa pierde lo que ya está tapado
  for (const capa of capas.slice().reverse()) {
    const crudo = capa.subs.map((s) => puntosDe(s, f / ESCALA).map((p) => ({
      X: Math.round((p.x - cx) * f),
      Y: Math.round(-(p.y - cy) * f),   // el SVG tiene la Y hacia abajo
    })));
    const entera = caminos(unir(crudo, [], capa.regla));
    const seVe = porColor
      ? caminos(operar(ClipType.ctDifference, entera, tapado))
      : entera;
    const k = porColor ? capa.color : null;
    visibles.set(k, (visibles.get(k) || []).concat(seVe));
    if (porColor) tapado = caminos(unir(tapado.concat(entera), []));
  }

  const aMilimetros = (camino) => limpiarContorno(
    camino.map((p) => new THREE.Vector2(p.X / ESCALA, p.Y / ESCALA)));
  const area = (camino) => Math.abs(ClipperLib.Clipper.Area(camino)) / (ESCALA * ESCALA);

  const salida = [];
  for (const [color, piezas] of visibles) {
    const formas = ClipperLib.JS.PolyTreeToExPolygons(operar(ClipType.ctUnion, piezas, [], undefined, true))
      .filter((e) => area(e.outer) > AREA_MINIMA)
      .map((e) => ({
        borde: aMilimetros(e.outer),
        huecos: e.holes.filter((h) => area(h) > AREA_MINIMA).map(aMilimetros),
      }));
    if (formas.length) salida.push({ color, formas });
  }
  return salida.reverse();   // en el orden del dibujo
}
