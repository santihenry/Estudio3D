// Geometría del peine. Arma sólidos cerrados con Manifold; no usa three ni el
// DOM, así que se prueba con node.
//
// Ejes, como va puesto: x a lo largo, y a través del vidrio (el frente es -y),
// z hacia arriba. z = 0 es el borde del vidrio.

import { huecos } from './patrones.js';
import { puedeAbrir } from './params.js';

const DENSIDAD = { petg: 1.27, asa: 1.07 };

export const abierto = (p) => p.abierto && puedeAbrir(p);
export const conCanal = (p) => p.montaje === 'canal';
export const enL = (p) => p.montaje === 'ele';
export const sobreVidrio = (p) => p.montaje !== 'plano';

/** Medidas que se deducen de los ajustes. */
export function medidas(p) {
  const canal = conCanal(p), base = sobreVidrio(p), luz = p.vidrio + p.holgura, medio = enL(p) ? p.pestana / 2 : luz / 2 + p.pared;
  let y0 = -p.espesor / 2;
  if (base && p.lado === 'frente') y0 = -medio;
  if (base && p.lado === 'dorso') y0 = medio - p.espesor;
  const piso = canal ? -Math.max(p.frente, p.dorso) : 0;
  const hombro = base ? p.techo : 0;
  return {
    base, luz, medio, y0, y1: y0 + p.espesor, piso,
    prof: base ? Math.max(medio, y0 + p.espesor) - Math.min(-medio, y0) : p.espesor,
    altoTotal: p.alto - piso,
    // la cuña de la L no puede tapar los huecos
    refuerzo: enL(p) ? Math.min(p.refuerzo, p.marcoInf) : 0,
    ventana: { x: p.marcoLat, z: hombro + p.marcoInf, sup: abierto(p) ? 0 : p.marcoSup },
  };
}

/** Largo que entra a lo largo de la cama, dejando lugar para el borde de adherencia. */
export const util = (imp) => imp.ancho - 12;

export function tramos(p, imp) {
  let n = p.tramos || 1;
  const largo = () => (p.largo - (n - 1) * p.juego) / n;
  const enCama = () => largo() + (n > 1 ? lengua(p).sale : 0);
  if (!p.tramos && imp) while (enCama() > util(imp) && n < 50) n++;
  return { n, largo: largo(), enCama: enCama() };
}

/**
 * Lo que sale de un tramo y entra en el siguiente. sale = 0: no hay lugar.
 * Acostado es una cola de milano, que traba. Parado, cualquier forma que trabe
 * deja una punta colgando en el aire: va una lengüeta con los lados a 45°.
 */
export function lengua(p) {
  const m = medidas(p), z0 = m.ventana.z - p.marcoInf + m.refuerzo + 1.5, z1 = p.alto - 2.5, parado = p.orientacion === 'parado';
  const ancho = Math.min(10, (z1 - z0) * 0.8), dos = z1 - z0 > 3 * ancho;
  const entra = Math.min(5, p.marcoLat - 1.2, parado ? ancho / 2 - 0.5 : 5);
  if (p.union !== 'encastre' || entra < 1.5 || z1 - z0 < 8) return { sale: 0, centros: [] };
  const sale = entra + p.juego / 2;
  return {
    sale, traba: !parado,
    cuello: parado ? ancho : ancho - 0.7 * entra, punta: parado ? ancho - 2 * entra : ancho,
    centros: dos ? [z0 + ancho / 2 + 1, z1 - ancho / 2 - 1] : [(z0 + z1) / 2],
  };
}

/** Qué tramos distintos hay que imprimir, y cuántos de cada uno. */
export function variantes(n) {
  if (n === 1) return [{ nombre: 'entero', izq: false, der: false, n: 1 }];
  const v = [{ nombre: 'izquierda', izq: false, der: true, n: 1 }];
  if (n > 2) v.push({ nombre: 'medio', izq: true, der: true, n: n - 2 });
  return [...v, { nombre: 'derecha', izq: true, der: false, n: 1 }];
}

/** En ondas y zigzag los huecos y las barras se afinan en las pendientes: cuánto queda. */
export function afinado(p) {
  if (p.patron !== 'ondas' && p.patron !== 'zigzag') return 1;
  const A = p.amplitud / 2, k = p.patron === 'ondas' ? (2 * Math.PI * A) / p.onda : (4 * A) / p.onda;
  return 1 / Math.hypot(1, k);
}

/** Si parado o acostado, algo queda colgando. */
export function pideSoportes(p) {
  if (enL(p)) return p.orientacion === 'acostado' && p.lado === 'centro' && p.pestana > p.espesor;
  return conCanal(p) && (p.orientacion === 'acostado' || Math.abs(p.frente - p.dorso) > 0.01);
}

export function crearTaller(wasm) {
  const { CrossSection, Manifold } = wasm;

  /** Corre f y libera todo lo que haya anotado, salvo lo que devuelve. */
  function conLimpieza(f) {
    const vivos = [];
    const u = (x) => { vivos.push(x); return x; };
    try { return f(u); } finally { for (const x of vivos) x.delete(); }
  }

  /** Polígonos de la rejilla ya recortados a la ventana, con origen en su esquina. */
  function calado(p, W, H) {
    const { polis, recorta } = huecos(p, W, H);
    if (!polis.length) return { polis: [], area: 0 };
    const ondas = p.patron === 'ondas' || p.patron === 'zigzag';
    return conLimpieza((u) => {
      let s = u(new CrossSection(polis));
      if (recorta) s = u(s.intersect(u(CrossSection.square([W, H]))));
      if (recorta || ondas) {
        // abrir (achicar y volver a agrandar) saca las astillas del borde y redondea las puntas
        const max = p.hueco * 0.49 * afinado(p), tiras = ondas || p.patron === 'inclinadas';
        const r = Math.max(tiras ? max * (p.redondeo / 100) : 0, recorta ? Math.min(0.5, max) : 0);
        if (r > 0.05) s = u(u(u(s.offset(-r, 'Round')).offset(r, 'Round')).simplify(0.005));
        if (recorta) s = u(s.intersect(u(CrossSection.square([W, H]))));
      }
      return { polis: s.toPolygons(), area: s.area() };
    });
  }

  /** La placa calada, de frente: x a lo largo, y = alto. */
  function placa(u, p, m, L, { izq, der }) {
    const v = m.ventana, W = L - 2 * v.x, H = p.alto - v.z - v.sup;
    if (W < 1 || H < 1) throw new Error('El marco no deja lugar para la rejilla: achicalo o agrandá el peine.');
    const r = Math.min(p.esquina, L / 2 - 0.1, p.alto / 2 - 0.1);
    const lleno = u(CrossSection.square([L, p.alto]));
    let s = lleno;
    if (r > 0.05) {
      s = u(u(lleno.offset(-r, 'Miter')).offset(r, 'Round'));
      // con canal, abajo va derecha: ahí apoya en todo el largo
      if (m.base) s = u(s.add(u(CrossSection.square([L, p.alto / 2]))));
      // y contra el tramo de al lado, también derecha
      if (izq) s = u(s.add(u(CrossSection.square([L / 2, p.alto]))));
      if (der) s = u(s.add(u(u(CrossSection.square([L / 2, p.alto])).translate([L / 2, 0]))));
    }
    // abierta: las ranuras siguen de largo por arriba
    const abre = abierto(p), Hc = abre ? H + p.hueco * 2 : H;
    const c = calado(p, W, Hc);
    let area = c.area;
    if (c.polis.length) {
      s = u(s.subtract(u(u(new CrossSection(c.polis)).translate([v.x, v.z]))));
      if (abre) {
        area = u(u(new CrossSection(c.polis)).intersect(u(CrossSection.square([W, H])))).area();
        // punta de los dientes redondeada
        const q = p.barra * 0.45 * afinado(p) * (p.redondeo / 100);
        if (q > 0.05) {
          const dientes = u(u(s.offset(-q, 'Round')).offset(q, 'Round'));
          const abajo = u(s.intersect(u(CrossSection.square([L, v.z + H / 2]))));
          s = u(dientes.add(abajo));
        }
      }
    }
    const g = lengua(p);
    if (g.sale) {
      // la lengua cruza la luz; el hueco es la misma forma, agrandada media luz por lado
      const cola = (x0) => g.centros.map((z) => [[x0 - 0.5, z - g.cuello / 2], [x0, z - g.cuello / 2], [x0 + g.sale, z - g.punta / 2], [x0 + g.sale, z + g.punta / 2], [x0, z + g.cuello / 2], [x0 - 0.5, z + g.cuello / 2]]);
      if (izq) s = u(s.subtract(u(u(new CrossSection(cola(-p.juego))).offset(p.juego / 2, 'Miter'))));
      if (der) s = u(s.add(u(new CrossSection(cola(L)))));
    }
    return { s, n: c.polis.length, area, ventana: W * H };
  }

  /** Perfil del canal en U, en el plano (y, z). */
  function perfil(u, p, m) {
    const c = Math.min(p.chaflan, p.techo - 0.2), M = m.medio, k = Math.max(0, c);
    const cuerpo = [[-M, -p.frente], [M, -p.dorso], [M, p.techo - k], [M - k, p.techo], [-M + k, p.techo], [-M, p.techo - k]];
    // piso horizontal en cada pata, aunque bajen distinto
    const cont = [[-M, -p.frente], [-m.luz / 2, -p.frente], [-m.luz / 2, 0], [m.luz / 2, 0], [m.luz / 2, -p.dorso], ...cuerpo.slice(1)];
    let s = u(new CrossSection([cont]));
    // la placa al ras no puede quedar volada sobre el chaflán
    if (k > 0) s = u(s.add(u(u(CrossSection.square([p.espesor, p.techo])).translate([m.y0, 0]))));
    return s;
  }

  /** Pestaña de la L con su cuña, en el plano (y, z). */
  function perfilL(u, p, m) {
    let s = u(u(CrossSection.square([p.pestana, p.techo])).translate([-m.medio, 0]));
    const cuna = (y, hacia, lugar) => {
      const k = Math.min(m.refuerzo, lugar);
      if (k < 0.1) return;
      const q = [[y - hacia * 0.5, p.techo - 0.5], [y + hacia * k, p.techo - 0.5], [y + hacia * k, p.techo], [y, p.techo + k], [y - hacia * 0.5, p.techo + k]];
      s = u(s.add(u(new CrossSection([hacia > 0 ? q : q.toReversed()]))));
    };
    cuna(m.y1, 1, m.medio - m.y1);
    cuna(m.y0, -1, m.y0 + m.medio);
    return s;
  }

  const aMalla = (sol) => {
    const g = sol.getMesh();
    return { vert: Float32Array.from(g.vertProperties), tri: Uint32Array.from(g.triVerts) };
  };

  /** Un tramo de largo L, como va puesto y centrado en x. */
  function pieza(p, L, lados = {}) {
    const m = medidas(p);
    return conLimpieza((u) => {
      const pl = placa(u, p, m, L, lados);
      let sol = u(u(u(pl.s.extrude(p.espesor)).rotate([90, 0, 0])).translate([0, m.y1, 0]));
      if (m.base) sol = u(sol.add(u(u((enL(p) ? perfilL : perfil)(u, p, m).extrude(L)).rotate([90, 0, 90]))));
      sol = u(sol.translate([-L / 2, 0, 0]));
      if (sol.status() !== 'NoError' || sol.isEmpty()) throw new Error('No se pudo cerrar la pieza (' + sol.status() + ').');
      const partes = sol.decompose();
      const sueltas = partes.length - 1;
      partes.forEach((x) => x.delete());
      const caja = sol.boundingBox();
      return {
        ...aMalla(sol), sueltas, huecos: pl.n, area: pl.area, ventana: pl.ventana,
        volumen: sol.volume(), caja, gramos: (sol.volume() / 1000) * DENSIDAD[p.material],
      };
    });
  }

  /** Un pedacito del canal, para probar el calce sin imprimir todo. */
  function prueba(p, L = 15) {
    const m = medidas(p);
    return conLimpieza((u) => {
      const canal = u(u(perfil(u, p, m).extrude(L)).rotate([90, 0, 90]));
      return aMalla(u(canal.translate([-L / 2, 0, 0])));
    });
  }

  return { pieza, prueba, calado };
}

/** Gira la malla a su posición de impresión y la apoya en z = 0, centrada. */
export function acomodar({ vert, tri }, p) {
  const v = new Float32Array(vert.length), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  // acostada va con la cara al ras contra la cama
  const s = p.lado === 'dorso' && sobreVidrio(p) ? -1 : 1;
  for (let i = 0; i < vert.length; i += 3) {
    const [x, y, z] = [vert[i], vert[i + 1], vert[i + 2]];
    const q = p.orientacion === 'acostado' ? [x, -s * z, s * y] : [x, y, z];
    for (let k = 0; k < 3; k++) { v[i + k] = q[k]; min[k] = Math.min(min[k], q[k]); max[k] = Math.max(max[k], q[k]); }
  }
  const c = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, min[2]];
  for (let i = 0; i < v.length; i++) v[i] -= c[i % 3];
  return { vert: v, tri, ancho: max[0] - min[0], fondo: max[1] - min[1], alto: max[2] - min[2] };
}
