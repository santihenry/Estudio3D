// Pliegues de tela: la camiseta "puesta" sobre el vaso, con arrugas que caen.
//
// Es una altura que se suma al radio, siempre para afuera: nunca afina la
// pared. Los pliegues van en grupos de tres casi paralelos que bajan en curva,
// como la tela que cuelga de un hombro, y siguen de largo entre las bandas
// vecinas que tengan el tilde.

import { alturaTotal } from "./params.js";
import { cajasDeCalcas } from "./calcas.js";

const FUNDIDO = 9;     // mm en los que se apagan al llegar al cuello o al zócalo
const AIRE_CALCA = 7;  // mm alrededor de un escudo o texto

export function hayPliegues(P) {
  return !!P.pliegues && P.pliegues.prof > 0 && P.bandas.some((b) => b.pliegues);
}

/** Al subir los pliegues por primera vez, elige las bandas de tela. */
export function marcarPliegues(P) {
  if (P.pliegues.prof <= 0 || P.bandas.some((b) => b.pliegues)) return;
  const tela = P.bandas.filter((b) => b.tejido);
  if (tela.length) tela.forEach((b) => { b.pliegues = true; });
  else P.bandas.reduce((a, b) => (b.alto > a.alto ? b : a)).pliegues = true;
}

function azar(semilla) {
  let s = (semilla * 7919 + 17) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const suave = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

/** Todo lo que no depende del punto: dónde va cada pliegue y dónde se apagan. */
export function planPliegues(P) {
  if (!hayPliegues(P)) return null;
  const { prof, cantidad, variante } = P.pliegues;
  const altura = alturaTotal(P);
  const zIni = P.chaflanBase;
  const span = Math.max(0.001, altura - P.chaflanTope - zIni);
  const R = (P.radioInf + P.radioSup) / 2;
  const vuelta = 2 * Math.PI * R;

  // tramos seguidos de bandas con pliegues
  const zonas = [];
  let cum = 0;
  let abierta = null;
  P.bandas.forEach((b) => {
    const z0 = zIni + (cum / altura) * span;
    cum += b.alto;
    const z1 = zIni + (cum / altura) * span;
    if (!b.pliegues) { abierta = null; return; }
    if (abierta) abierta.z1 = z1;
    else zonas.push(abierta = { z0, z1, lista: [] });
  });

  const rnd = azar(variante);
  const entre = (a, b) => a + (b - a) * rnd();
  for (const zona of zonas) {
    const alto = zona.z1 - zona.z0;
    // cantidad es por vuelta en una tela de 130 mm de alto
    const grupos = Math.max(2, Math.round((cantidad * Math.max(0.35, alto / 130)) / 3));
    for (let g = 0; g < grupos; g++) {
      const lado = g % 2 ? -1 : 1;
      const s0 = ((g + entre(0.1, 0.6)) / grupos) * vuelta;
      // alternando arriba y abajo se reparte parejo
      const zTop = zona.z0 + alto * (g % 2 ? entre(0.5, 0.75) : entre(0.8, 1));
      const largo = Math.min(vuelta * 0.4, entre(75, 115));
      const caida = Math.min(alto * 0.6, largo * entre(0.4, 0.7));
      for (let i = 0; i < 3; i++) {
        zona.lista.push({
          s: s0 + lado * i * entre(3, 9),
          z: zTop - i * entre(15, 21),
          lado,
          largo: largo * entre(0.75, 1.05),
          caida: caida * entre(0.8, 1.1),
          fuerza: entre(0.75, 1),
          arriba: entre(4, 7) + prof * 0.4,
          // el lado que mira para abajo es el que cuelga al imprimir: cuanto
          // más sale el pliegue, más ancho, para no pasar los 45°
          abajo: Math.max(2.8, prof * 1.05),
        });
      }
    }
    zona.fase = entre(0, 6.28);
  }
  return { zonas, prof, vuelta, R, calcas: cajasDeCalcas(P.calcas || []) };
}

/** Milímetros que sale la tela en cada punto de un anillo, o null si no hay. */
export function anilloPliegues(plan, z, SEG) {
  const zona = plan && plan.zonas.find((q) => z >= q.z0 - 1e-6 && z <= q.z1 + 1e-6);
  if (!zona) return null;
  const { vuelta, R } = plan;
  const borde = suave((z - zona.z0) / FUNDIDO) * suave((zona.z1 - z) / FUNDIDO);
  const libre = new Float32Array(SEG).fill(1);   // lo que falta para el tope
  if (borde <= 0) return libre.fill(0);

  for (const p of zona.lista) {
    if (z > p.z + 3 * p.arriba || z < p.z - p.caida - 3 * p.abajo) continue;
    const j0 = Math.ceil(((p.lado > 0 ? p.s : p.s - p.largo) / vuelta) * SEG);
    const n = Math.floor((p.largo / vuelta) * SEG);
    for (let j = j0; j <= j0 + n; j++) {
      const t = Math.max(0, Math.min(1, (p.lado * ((j / SEG) * vuelta - p.s)) / p.largo));
      // baja empinado y termina casi horizontal
      const pendiente = (2 * p.caida * (1 - t)) / p.largo;
      const d = (z - (p.z - p.caida * (1 - (1 - t) ** 2))) / Math.hypot(1, pendiente);
      const w = d > 0 ? p.arriba : p.abajo;
      if (Math.abs(d) > 3 * w) continue;
      const g = p.fuerza * Math.exp(-(d * d) / (w * w)) * Math.sin(Math.PI * t) ** 0.8;
      libre[((j % SEG) + SEG) % SEG] *= 1 - g;
    }
  }

  const out = new Float32Array(SEG);
  for (let j = 0; j < SEG; j++) {
    const a = (2 * Math.PI * j) / SEG;
    // ondulación grande y leve, para que entre pliegues tampoco quede un tubo
    const onda = 0.5 + 0.5 * Math.sin(3 * a + z / 26 + zona.fase) * Math.cos(2 * a - z / 41);
    let v = (0.86 * (1 - libre[j]) + 0.14 * onda) * borde;
    for (const c of plan.calcas) {
      let da = Math.abs(a - c.ang) % (2 * Math.PI);
      if (da > Math.PI) da = 2 * Math.PI - da;
      const lejos = Math.hypot(Math.max(0, da * R - c.hx), Math.max(0, Math.abs(z - c.z) - c.hz));
      v *= suave(lejos / AIRE_CALCA);
    }
    out[j] = plan.prof * v;
  }
  return out;
}
