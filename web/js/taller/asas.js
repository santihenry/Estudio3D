// Tipos de asa. Cada uno es un recorrido visto de costado y cuánto mide el
// brazo en cada punto: hacia los dedos, hacia afuera y a lo ancho.
//
// El recorrido va en proporciones, de arriba para abajo: u es 0 en la pared y 1
// donde más se aleja; v es 1 en el brazo de arriba y 0 en el de abajo. Así los
// controles de luz, altura y ancho sirven igual para todos.

import { ERGONOMICA } from "./asa-ergonomica.js";

// [u, v, dedos, afuera, ancho]: los tres últimos multiplican al medio brazo
export const ASAS = {
  recta: {
    nombre: "Recta",
    forma: { asaBrazo: 21, asaChapa: 13, asaHueco: 32, asaRadio: 16, asaPerfil: 6, asaZSup: 0.86, asaZInf: 0.30, asaPliegues: 0 },
    esquinas: [[0, 1], [1, 1], [1, 0], [0, 0]],
  },
  // la de referencias/asa_anatomica_*.webp
  anatomica: {
    nombre: "Anatómica (con lugar para los dedos)",
    forma: { asaBrazo: 22, asaChapa: 19, asaHueco: 32, asaPerfil: 2.4, asaZSup: 0.78, asaZInf: 0.27, asaDedos: 2.4, asaPliegues: 1.2 },
    curva: [
      [0, 1.00, 1.05, 1.02, 1.05], [0.24, 1.00, 0.95, 0.95, 1.0], [0.52, 1.00, 0.88, 0.84, 1.0],
      [0.82, 0.985, 0.92, 1.0, 1.08], [0.98, 0.88, 1.0, 1.16, 1.12], [1.0, 0.72, 1.06, 1.05, 1.08],
      [0.90, 0.48, 1.06, 0.98, 1.05], [0.72, 0.23, 1.0, 0.95, 1.0], [0.40, 0.045, 0.92, 0.95, 1.0],
      [0.15, 0.0, 0.95, 1.0, 1.0], [0, 0, 1.0, 1.02, 1.02],
    ],
    dedos: 4,
    base: 0.4,
  },
  // copiada de un modelo real: el contorno sale de un mapa, no de una fórmula
  ergonomica: {
    nombre: "Ergonómica (agarre marcado)",
    forma: { asaBrazo: ERGONOMICA.brazo, asaChapa: ERGONOMICA.chapa, asaHueco: ERGONOMICA.hueco, asaZSup: 0.765, asaZInf: 0.25, asaPliegues: 1 },
    curva: ERGONOMICA.curva.map(([u, v, t]) => [u, v, 1, 1, 1, t]),
    mapa: ERGONOMICA,
  },
  curva: {
    nombre: "Curva (en D)",
    forma: { asaBrazo: 18, asaChapa: 16, asaHueco: 34, asaPerfil: 2.6, asaZSup: 0.84, asaZInf: 0.24, asaPliegues: 0 },
    curva: Array.from({ length: 13 }, (_, i) => {
      const a = Math.PI / 2 - (Math.PI * i) / 12;
      return [Math.abs(Math.cos(a)) ** 0.72, 0.5 + 0.5 * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.85, 1, 1, 1];
    }),
    base: 0.25,
  },
  oreja: {
    nombre: "Oreja (se afina abajo)",
    forma: { asaBrazo: 20, asaChapa: 15, asaHueco: 34, asaPerfil: 2.4, asaZSup: 0.80, asaZInf: 0.24, asaPliegues: 0 },
    curva: [
      [0, 1.0, 1.05, 1.05, 1.1], [0.35, 1.03, 1, 1, 1.05], [0.78, 1.0, 1, 1.05, 1.05], [1.0, 0.82, 1, 1.05, 1.05],
      [0.96, 0.58, 0.95, 0.95, 1], [0.74, 0.32, 0.85, 0.85, 0.92], [0.40, 0.10, 0.78, 0.78, 0.86], [0, 0, 0.8, 0.8, 0.9],
    ],
    base: 0.3,
  },
  facetada: {
    nombre: "Facetada",
    forma: { asaBrazo: 18, asaChapa: 16, asaHueco: 34, asaPerfil: 8, asaZSup: 0.86, asaZInf: 0.26, asaPliegues: 0 },
    esquinas: [[0, 1], [0.58, 1], [1, 0.74], [1, 0.26], [0.58, 0], [0, 0]],
    viva: true,   // esquinas marcadas, a inglete
  },
  // los dos brazos suben hacia el lado donde ya hay material: nada cuelga más
  // de 45°, así que sale sin soportes
  soportes: {
    nombre: "A 45° (se imprime sin soportes)",
    forma: { asaBrazo: 17, asaChapa: 17, asaHueco: 30, asaRadio: 14, asaPerfil: 2.6, asaZSup: 0.93, asaZInf: 0.14, asaPliegues: 0 },
    esquinas: null,
    sinSoportes: true,
  },
};

const tipoDe = (P) => ASAS[P.asaTipo] || ASAS.recta;

export const asaCuelga = (P) => !!P.asa && !tipoDe(P).sinSoportes;

/** Al elegir un tipo se cargan sus medidas; después se tocan a gusto. */
export function aplicarAsa(P) {
  P.asa = true;
  Object.assign(P, tipoDe(P).forma);
  // las arrugas sólo quedan bien si el cuerpo también es de tela
  if (!tipoDe(P).mapa && !(P.pliegues && P.pliegues.prof > 0)) P.asaPliegues = 0;
}

function redondear(pts, radio, segs) {
  if (pts.length < 3 || radio <= 0) return pts.slice();
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const A = pts[i - 1], B = pts[i], C = pts[i + 1];
    let d1 = [A[0] - B[0], A[1] - B[1]];
    let d2 = [C[0] - B[0], C[1] - B[1]];
    const l1 = Math.hypot(d1[0], d1[1]);
    const l2 = Math.hypot(d2[0], d2[1]);
    if (l1 < 1e-6 || l2 < 1e-6) { out.push(B); continue; }
    d1 = [d1[0] / l1, d1[1] / l1];
    d2 = [d2[0] / l2, d2[1] / l2];
    const cos = Math.max(-1, Math.min(1, d1[0] * d2[0] + d1[1] * d2[1]));
    const ang = Math.acos(cos);
    if (ang < 1e-3 || Math.abs(ang - Math.PI) < 1e-3) { out.push(B); continue; }
    const mitad = ang * 0.5;
    const t = Math.min(radio / Math.tan(mitad), 0.5 * l1, 0.5 * l2);
    const r = t * Math.tan(mitad);
    const P1 = [B[0] + d1[0] * t, B[1] + d1[1] * t];
    const P2 = [B[0] + d2[0] * t, B[1] + d2[1] * t];
    let bis = [d1[0] + d2[0], d1[1] + d2[1]];
    const lb = Math.hypot(bis[0], bis[1]) || 1;
    bis = [bis[0] / lb, bis[1] / lb];
    const h = r / Math.sin(mitad);
    const cen = [B[0] + bis[0] * h, B[1] + bis[1] * h];
    const a1 = Math.atan2(P1[1] - cen[1], P1[0] - cen[0]);
    const a2 = Math.atan2(P2[1] - cen[1], P2[0] - cen[0]);
    const da = ((a2 - a1 + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
    for (let k = 0; k <= segs; k++) {
      const a = a1 + (da * k) / segs;
      out.push([cen[0] + r * Math.cos(a), cen[1] + r * Math.sin(a)]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** Curva suave que pasa por los puntos (Catmull-Rom), con todo lo que traigan. */
function suavizar(pts, pasos) {
  const out = [];
  const en = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [en(i - 1), en(i), en(i + 1), en(i + 2)];
    for (let k = 0; k < pasos; k++) {
      const t = k / pasos;
      out.push(b.map((_, q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t
        + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function remuestrear(pts, paso) {
  const acc = [0];
  for (let i = 1; i < pts.length; i++) {
    acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const total = acc[acc.length - 1];
  const n = Math.max(12, Math.min(1200, Math.round(total / Math.max(0.05, paso))));
  const out = [];
  let j = 0;
  for (let i = 0; i <= n; i++) {
    const s = (total * i) / n;
    while (j < acc.length - 2 && acc[j + 1] < s) j++;
    const seg = acc[j + 1] - acc[j];
    const t = seg < 1e-9 ? 0 : (s - acc[j]) / seg;
    out.push(pts[j].map((v, q) => v + (pts[j + 1][q] - v) * t));
  }
  return out;
}

/**
 * Contorno de un asa con mapa en la fila t: `lados` puntos [hacia los dedos, a
 * lo ancho], ya con las medidas pedidas.
 */
export function contornoAsa(P, t, lados) {
  const m = tipoDe(P).mapa;
  if (!m) return null;
  const f = Math.max(0, Math.min(1, t)) * (m.filas - 1), i = Math.min(m.filas - 2, Math.floor(f)), df = f - i;
  const kb = P.asaBrazo / m.brazo, kc = P.asaChapa / m.chapa;
  const en = (fila, lado) => { const q = fila * m.lados + (lado % m.lados); return 5 + 0.06 * m.lisa[q] + 0.02 * m.pliegues[q] * P.asaPliegues; };
  return Array.from({ length: lados }, (_, q) => {
    const g = (q / lados) * m.lados, j = Math.floor(g), dg = g - j, a = (2 * Math.PI * q) / lados;
    const r = (en(i, j) * (1 - dg) + en(i, j + 1) * dg) * (1 - df) + (en(i + 1, j) * (1 - dg) + en(i + 1, j + 1) * dg) * df;
    return [r * Math.cos(a) * kb, r * Math.sin(a) * kc];
  });
}

const suave = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

/** Tramos rectos que se encuentran en la bisectriz, como un marco. */
function aInglete(q, P, paso) {
  const lado = q.slice(1).map((b, i) => {
    const d = [b[0] - q[i][0], b[1] - q[i][1]], L = Math.hypot(...d) || 1;
    return { L, n: [d[1] / L, -d[0] / L] };
  });
  // en la esquina el corte es más largo que el brazo: 1 / cos(medio giro)
  const n = q.map((_, i) => {
    const a = (lado[i - 1] || lado[i]).n, b = (lado[i] || lado[i - 1]).n;
    const k = 1 + a[0] * b[0] + a[1] * b[1];
    return [(a[0] + b[0]) / k, (a[1] + b[1]) / k];
  });
  const out = [];
  let s = 0;
  const m = P.asaBrazo * 0.5;
  lado.forEach(({ L }, i) => {
    const N = Math.max(1, Math.round(L / paso));
    for (let k = i ? 1 : 0; k <= N; k++) {
      const t = k / N, va = (a, b) => a + (b - a) * t;
      const d = Math.max(0, i === 0 ? t * L - P.asaEmpotre : i === lado.length - 1 ? (1 - t) * L - P.asaEmpotre : 99);
      out.push({
        x: va(q[i][0], q[i + 1][0]), z: va(q[i][1], q[i + 1][1]),
        nx: va(n[i][0], n[i + 1][0]), nz: va(n[i][1], n[i + 1][1]),
        s: s + t * L, adentro: m, afuera: m, ancho: P.asaChapa * 0.5,
        tela: suave((d + 2) / 5) * suave((34 - d) / 22),
      });
    }
    s += L;
  });
  return out;
}

/**
 * El recorrido ya en milímetros, o null si no entra.
 * @param r  radio del cuerpo a una altura
 * @returns [{x, z, nx, nz, s, adentro, afuera, ancho, tela}]  n apunta a los dedos
 */
export function recorridoAsa(P, altura, r, paso) {
  const tipo = tipoDe(P);
  // en la de 45° las puntas siguen subiendo adentro del cuerpo: que no asomen
  const punta = tipo.esquinas === null ? P.asaEmpotre + P.asaBrazo * 0.75 + 1 : 0;
  const zt = Math.min(P.asaZSup * altura, altura - punta);
  const zb = Math.max(P.asaZInf * altura, punta);
  if (zt - zb < P.asaBrazo * 1.2) return null;
  const rt = r(zt), rb = r(zb), H = zt - zb;
  const X = P.asaHueco + P.asaBrazo * 0.5;

  let pts;
  if (tipo.curva) {
    const c = tipo.curva.map(([u, v, ...m]) => [rb + (rt - rb) * v + u * X, zb + v * H, ...m]);
    const [a, z] = [c[0], c[c.length - 1]];
    pts = suavizar([[a[0] - P.asaEmpotre, ...a.slice(1)], ...c, [z[0] - P.asaEmpotre, ...z.slice(1)]], 14);
  } else {
    let q;
    if (tipo.esquinas) {
      const x0 = Math.max(rt, rb);
      q = tipo.esquinas.map(([u, v]) => [x0 + u * X, zb + v * H]);
      q[0] = [rt - P.asaEmpotre, zt];
      q[q.length - 1] = [rb - P.asaEmpotre, zb];
    } else {
      // el brazo de arriba baja 45° hacia afuera y el de abajo sube 45°
      const e = P.asaEmpotre, xe = Math.max(rt, rb) + X;
      const sube = Math.min(xe - rt, H * 0.46), baja = Math.min(xe - rb, H * 0.46);
      const xm = Math.min(rt + sube, rb + baja);
      q = [[rt - e, zt + e], [xm, zt - (xm - rt)], [xm, zb + (xm - rb)], [rb - e, zb - e]];
    }
    if (tipo.viva) return aInglete(q, P, paso);
    pts = redondear(q, P.asaRadio, 16).map((p) => [...p, 1, 1, 1]);
  }
  pts = remuestrear(pts, paso);

  const N = pts.length;
  const s = [0];
  for (let i = 1; i < N; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = s[N - 1];
  // el agarre: de donde los dedos pasan la esquina de arriba a la de abajo
  const lejos = pts.map((p) => (p[0] - (rb + (rt - rb) * ((p[1] - zb) / H))) / X);
  const ini = s[lejos.findIndex((u, i) => u > 0.9 && pts[i][1] < zt - P.asaBrazo * 0.55)] || 0;
  const fin = s[N - 1 - [...lejos].reverse().findIndex((u) => u > 0.55)] || total;

  const base = tipo.base || 0;
  const largoBase = P.asaBrazo * 0.55;
  const salida = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N - 1, i + 1)];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L;
    // distancia a la pared por el recorrido: ahí se ensancha, como una raíz
    const d = Math.max(0, Math.min(s[i], total - s[i]) - P.asaEmpotre);
    const raiz = 1 + base * Math.exp(-((d / largoBase) ** 2));
    let adentro = P.asaBrazo * 0.5 * p[2] * raiz;
    if (tipo.dedos && P.asaDedos > 0) {
      const t = (s[i] - ini) / Math.max(1, fin - ini);
      const ventana = suave(t / 0.1) * suave((1 - t) / 0.1);
      adentro += P.asaDedos * ventana * (Math.cos(2 * Math.PI * tipo.dedos * t) * 0.5);
    }
    if (tipo.mapa) {
      const [d0, l0, a0] = contornoAsa(P, p[5], 4);
      return { x: p[0], z: p[1], nx, nz, s: s[i], t: p[5], adentro: d0[0], afuera: -a0[0], ancho: l0[1], tela: 0 };
    }
    return {
      x: p[0], z: p[1], nx, nz, s: s[i], adentro, afuera: P.asaBrazo * 0.5 * p[3] * raiz,
      ancho: P.asaChapa * 0.5 * p[4] * (1 + base * 0.7 * Math.exp(-((d / largoBase) ** 2))),
      // las arrugas nacen en la pared y se pierden hacia el agarre
      tela: suave((d + 2) / 5) * suave((34 - d) / 22),
    };
  });

  // En la parte de adentro de una curva cerrada el brazo no puede ser más
  // gordo que el radio de la curva: se daría vuelta sobre sí mismo
  if (tipo !== ASAS.recta) {
    const v = Math.max(2, Math.round(3 / paso));
    const tope = salida.map((q, i) => {
      const a = salida[Math.max(0, i - v)], b = salida[Math.min(N - 1, i + v)];
      const giro = Math.asin(Math.max(-1, Math.min(1, a.nx * b.nz - a.nz * b.nx)));
      const radio = (b.s - a.s) / Math.max(1e-6, Math.abs(giro));
      return radio * 0.74;
    });
    // (la del mapa ya viene medida con su curva)
    if (!tipo.mapa) salida.forEach((q, i) => {
      // el mínimo de alrededor, para que el angostamiento sea gradual
      let m = Infinity;
      for (let k = -4 * v; k <= 4 * v; k++) if (tope[i + k] !== undefined) m = Math.min(m, tope[i + k] + (Math.abs(k) * paso) * 0.35);
      q.adentro = Math.min(q.adentro, m);
    });
    // y si con marcas de dedos o medidas extremas igual se cruza, afinar ahí
    for (const [lado, m] of [[1, "adentro"], [-1, "afuera"]]) {
      for (let vuelta = 0; vuelta < 60; vuelta++) {
        const achica = new Float64Array(N).fill(1);
        for (let i = 1; i < N; i++) {
          const a = salida[i - 1], b = salida[i];
          const avance = (b.x + lado * b.nx * b[m] - a.x - lado * a.nx * a[m]) * (b.x - a.x)
            + (b.z + lado * b.nz * b[m] - a.z - lado * a.nz * a[m]) * (b.z - a.z);
          if (avance > 0.05 * (b.s - a.s) ** 2) continue;
          for (let k = -4 * v; k <= 4 * v; k++) {
            if (i + k < 0 || i + k >= N) continue;
            achica[i + k] = Math.min(achica[i + k], 1 - 0.05 * suave(1 - Math.abs(k) / (4 * v + 1)));
          }
        }
        if (achica.every((q) => q === 1)) break;
        salida.forEach((q, i) => { q[m] *= achica[i]; });
      }
    }
  }
  return salida;
}

/** Arrugas del brazo: anillos torcidos y desparejos cerca de la pared, 0 a 1. */
export function arrugaAsa(s, ang) {
  const torcido = s + 8 * Math.cos(ang - 0.7) + 1.6 * Math.sin(2 * ang + s * 0.09);
  const a = 0.5 + 0.5 * Math.sin((2 * Math.PI * torcido) / 9.5);
  const b = 0.5 + 0.5 * Math.sin((2 * Math.PI * (s - 6 * Math.cos(ang + 0.9))) / 14.3 + 1.1);
  return a * a * (0.45 + 0.55 * b);
}
