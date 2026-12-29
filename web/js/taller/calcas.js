// Calcas en relieve: texto y SVG extruidos y curvados sobre el cuerpo.
//
// La calca se construye plana (XY, extruida en +Z), se teselea para que tenga
// vértices suficientes, y recién ahí se curva sobre el cilindro. Sale como un
// sólido aparte que penetra el cuerpo: el slicer lo fusiona al laminar, igual
// que el asa.

import * as THREE from "three";
import { formasDe, listo, faltan, precargar, porGrupos, cargar, POR_DEFECTO } from "./fuentes.js";
import { coloresDelSVG, siluetasDeSVG } from "./recorte.js";
import { TessellateModifier } from "three/addons/modifiers/TessellateModifier.js";

// Las tipografías viven en fuentes.js, que es el mismo registro que usa el
// generador de parches. Acá sólo se reexporta lo que main.js y ui.js piden.
export { porGrupos, cargar, listo, precargar, POR_DEFECTO } from "./fuentes.js";

export function faltanGlifos(texto, clave) {
  return faltan(texto, clave);
}

// cuánto se hunde la calca dentro de la pared, para que no se despegue
// cuando el cuerpo es cónico
export const HUNDIR = 0.9;

// largo máximo de arista al teselear, en mm
const ARISTA = 2.0;

const cache = new Map();
let proximoId = 1;

export function nuevaCalcaTexto(altura) {
  return {
    id: proximoId++,
    tipo: "texto",
    texto: "CAMPEÓN",
    fuente: POR_DEFECTO,
    tamano: 14,
    angulo: 180,
    z: Math.round(altura * 0.55),
    relieve: 1.2,
    rotacion: 0,
    repetir: 1,
    arco: 360,
    rol: "vivo",
  };
}

export function nuevaCalcaSVG(nombre, svg, altura) {
  const cols = coloresDelSVG(svg);
  return {
    id: proximoId++,
    tipo: "svg",
    nombre,
    svg,
    version: 1,
    // si el escudo trae más de un relleno, respetamos sus colores
    svgColores: cols.length > 1,
    nColores: cols.length,
    tamano: 45,
    angulo: 180,
    z: Math.round(altura * 0.6),
    relieve: 1.2,
    rotacion: 0,
    repetir: 1,
    arco: 360,
    rol: "vivo",
  };
}

// Al cargar un preset o un link, las calcas traen ids viejos. Corremos el
// contador para arriba para que una calca nueva no pise la cache de otra.
export function registrarIds(calcas) {
  for (const c of calcas || []) {
    if (typeof c.id === "number" && c.id >= proximoId) proximoId = c.id + 1;
  }
}

// ------------------------------------------------------------ geometría plana

function clavePlana(c) {
  return [c.id, c.tipo, c.texto, c.fuente, c.tamano, c.relieve, c.rotacion, c.version,
    c.svgColores]
    .join("|");
}

// Devuelve [{ color, geo }]. color es el relleno del SVG, o null cuando el
// color lo pone el rol de la calca.
function construirPlana(c) {
  const prof = c.relieve + HUNDIR;
  const partes = [];

  if (c.tipo === "texto") {
    if (!listo(c.fuente) || !c.texto) return null;
    const formas = formasDe(c.fuente, c.texto, c.tamano, 0);
    if (!formas.length) return null;
    partes.push({
      color: null,
      geo: new THREE.ExtrudeGeometry(formas, {
        depth: prof,
        bevelEnabled: false,
        curveSegments: 6,
      }),
    });
  } else {
    if (!c.svg) return null;
    let siluetas;
    try {
      siluetas = siluetasDeSVG(c.svg, c.tamano, c.svgColores);
    } catch (e) {
      console.warn("SVG inválido:", e.message);
      return null;
    }
    for (const s of siluetas) {
      const formas = s.formas.map((f) => {
        const forma = new THREE.Shape(f.borde);
        forma.holes = f.huecos.map((h) => new THREE.Path(h));
        return forma;
      });
      partes.push({
        color: s.color,
        geo: new THREE.ExtrudeGeometry(formas, { depth: prof, bevelEnabled: false }),
      });
    }
    if (!partes.length) return null;
  }

  // centrar todas las partes con el mismo encuadre
  const bb = new THREE.Box3();
  for (const p of partes) {
    p.geo.computeBoundingBox();
    bb.union(p.geo.boundingBox);
  }
  const cx = (bb.min.x + bb.max.x) / 2;
  const cy = (bb.min.y + bb.max.y) / 2;

  return partes.map((p) => {
    let g = p.geo;
    g.translate(-cx, -cy, 0);
    if (c.rotacion) g.rotateZ((c.rotacion * Math.PI) / 180);
    // Corta solo cuando ya no quedan aristas largas. El tope tiene que sobrar: si
    // lo alcanza, unos triángulos quedan partidos y sus vecinos no, y la malla
    // queda abierta. Con 8 vueltas pasaba en un escudo de 45 mm.
    g = new TessellateModifier(ARISTA, 40).modify(g);
    return { color: p.color, geo: g };
  });
}

function plana(c) {
  const k = clavePlana(c);
  let partes = cache.get(k);
  if (!partes) {
    partes = construirPlana(c);
    if (!partes) return null;
    limpiarCache(c.id);   // sólo guardamos una versión por calca
    cache.set(k, partes);
  }
  return partes;
}

// Para Blender, que no tiene con qué recortar: el preset lleva las siluetas ya
// resueltas, así las dos versiones usan exactamente los mismos contornos.
export function conSiluetas(calcas) {
  const n = (v) => Math.round(v * 10000) / 10000;
  const plano = (pts) => pts.map((p) => [n(p.x), n(p.y)]);
  return calcas.map((c) => {
    if (c.tipo !== "svg" || !c.svg) return c;
    try {
      const siluetas = siluetasDeSVG(c.svg, c.tamano, c.svgColores).map((s) => ({
        color: s.color,
        formas: s.formas.map((f) => [f.borde, ...f.huecos].map(plano)),
      }));
      return { ...c, siluetas };
    } catch (e) {
      return c;
    }
  });
}

// Lo que ocupa cada calca en la pared, para que el calado le deje lugar.
export function cajasDeCalcas(calcas) {
  const cajas = [];
  for (const c of calcas) {
    const partes = plana(c);
    if (!partes) continue;
    const bb = new THREE.Box3();
    for (const p of partes) {
      p.geo.computeBoundingBox();
      bb.union(p.geo.boundingBox);
    }
    for (const ang of angulosDe(c)) {
      cajas.push({ ang, z: c.z, hx: bb.max.x, hz: bb.max.y });
    }
  }
  return cajas;
}

export function limpiarCache(id) {
  for (const k of [...cache.keys()]) {
    if (id === undefined || k.startsWith(id + "|")) {
      for (const p of cache.get(k)) p.geo.dispose();
      cache.delete(k);
    }
  }
}

// ------------------------------------------------------------ curvado

function curvar(parte, R, th0, z, corrimiento) {
  const geo = parte.geo.clone();
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const d = p.getZ(i);
    const th = th0 + x / R;
    const r = R - HUNDIR + d + (corrimiento ? corrimiento(z + y) : 0);
    p.setXYZ(i, r * Math.cos(th), r * Math.sin(th), z + y);
  }
  p.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  return { color: parte.color, geo };
}

// Ángulo de cada copia. Repetir la calca arma el cinturón de escuditos.
function angulosDe(c) {
  const veces = Math.max(1, Math.round(c.repetir || 1));
  const arco = veces > 1 ? (c.arco === undefined ? 360 : c.arco) : 0;
  const paso = veces > 1 ? arco / (arco >= 359.9 ? veces : Math.max(1, veces - 1)) : 0;
  return Array.from({ length: veces }, (_, n) => ((c.angulo + n * paso) * Math.PI) / 180);
}

export function construirCalca(c, radio, corrimiento) {
  const base = plana(c);
  if (!base) return [];

  const R = Math.max(1, radio);
  const salida = [];
  for (const th0 of angulosDe(c)) {
    for (const parte of base) salida.push(curvar(parte, R, th0, c.z, corrimiento));
  }
  return salida;
}
