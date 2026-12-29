// Geometría del peine. Arma sólidos cerrados con Manifold; no usa three ni el
// DOM, así que se prueba con node.
//
// Ejes, como va puesto: x a lo largo, y a través del vidrio (el frente es -y),
// z hacia arriba. z = 0 es el borde del vidrio.

import { huecos } from './patrones.js';
import { acostada, puedeAbrir, separada } from './params.js';

const DENSIDAD = { petg: 1.27, asa: 1.07 };
const LABIO = 4;   // lo menos que mide cada labio de la guía: con 2,4 se quiebra en la base

export const abierto = (p) => p.abierto && puedeAbrir(p);
export const conCanal = (p) => p.montaje === 'canal';
export const enL = (p) => p.montaje === 'ele';
export const sobreVidrio = (p) => p.montaje !== 'plano';

/** Medidas que se deducen de los ajustes. */
export function medidas(p) {
  const canal = conCanal(p), base = sobreVidrio(p), luz = p.vidrio + p.holgura, sep = separada(p);
  // por separado, a cada lado de la placa va un labio, y el canal tiene que darle apoyo
  const labio = sep ? LABIO + p.luzGuia / 2 : 0;
  const medio = enL(p) ? p.pestana / 2 : Math.max(luz / 2 + p.pared, sep ? p.espesor / 2 + labio : 0);
  let y0 = -p.espesor / 2;
  if (base && p.lado === 'frente') y0 = -medio + labio;
  if (base && p.lado === 'dorso') y0 = medio - labio - p.espesor;
  const piso = canal ? -Math.max(p.frente, p.dorso) : 0;
  const hombro = base ? p.techo : 0, y1 = y0 + p.espesor;
  // los contrafuertes van del lado con más apoyo, y nunca vuelan sobre el chaflán
  const apoyo = medio - (canal && !sep ? Math.max(0, Math.min(p.chaflan, p.techo - 0.2)) : 0);
  const hacia = base && apoyo + y0 > apoyo - y1 + 0.01 ? -1 : 1;
  const sale = Math.min(p.nervioSale, base ? (hacia > 0 ? apoyo - y1 : apoyo + y0) : Infinity);
  const nervio = { hacia, sale: p.nervios > 0 && sale >= 1 ? sale : 0 };
  return {
    base, luz, medio, y0, y1, piso, nervio, hombro,
    prof: base ? Math.max(medio, y1) - Math.min(-medio, y0) : p.espesor + nervio.sale,
    altoTotal: p.alto - piso,
    // la cuña de la L no puede tapar los huecos
    refuerzo: enL(p) ? Math.min(p.refuerzo, p.marcoInf) : 0,
    ventana: { x: p.marcoLat, z: hombro + Math.max(p.marcoInf, sep ? p.guia : 0), sup: abierto(p) ? 0 : p.marcoSup },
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
 * La machihembrada y la solapada son una aleta a todo lo alto, desde z0.
 */
export function lengua(p) {
  const m = medidas(p), z0 = m.hombro + m.refuerzo + 1.5, z1 = p.alto - 2.5, parado = !acostada(p);
  const ancho = Math.min(10, (z1 - z0) * 0.8), dos = z1 - z0 > 3 * ancho;
  if (p.union === 'machihembrada' || p.union === 'solapada') {
    const filo = p.union === 'machihembrada', sale = filo ? Math.min(3, p.marcoLat - 1) : Math.min(10, p.marcoLat - 0.5);
    // tienen que quedar paredes de dos líneas a los lados de la ranura, o en cada mitad, y la aleta cruzar la luz
    const fina = (filo ? p.espesor / 4 - p.juego / 2 < 0.7 : p.espesor / 2 - p.juego / 2 < 1) || sale - p.juego < 1.5;
    return { fina, sale: !fina && sale >= 2 && z1 - z0 >= 8 ? sale : 0, aleta: p.union, z0: m.hombro + m.refuerzo + 0.2, centros: [], traba: false };
  }
  const entra = Math.min(5, p.marcoLat - 1.2, parado ? ancho / 2 - 0.5 : 5);
  if (p.union !== 'encastre' || entra < 1.5 || z1 - z0 < 8) return { sale: 0, centros: [] };
  const sale = entra + p.juego / 2;
  return {
    sale, traba: !parado,
    cuello: parado ? ancho : ancho - 0.7 * entra, punta: parado ? ancho - 2 * entra : ancho,
    centros: dos ? [z0 + ancho / 2 + 1, z1 - ancho / 2 - 1] : [(z0 + z1) / 2],
  };
}

/** Centro de cada contrafuerte en un tramo de largo L. Entre uno y otro tiene que entrar un hueco. */
export function nervios(p, L) {
  if (!medidas(p).nervio.sale) return [];
  const W = L - 2 * p.marcoLat, n = Math.min(p.nervios, Math.floor(W / (p.nervioAncho + p.hueco)) - 1);
  return Array.from({ length: Math.max(0, n) }, (_, i) => p.marcoLat + (W * (i + 1)) / (n + 1));
}

/** Qué tramos distintos hay que imprimir, y cuántos de cada uno. */
export function variantes(n) {
  if (n === 1) return [{ nombre: 'entero', izq: false, der: false, n: 1 }];
  const v = [{ nombre: 'izquierda', izq: false, der: true, n: 1 }];
  if (n > 2) v.push({ nombre: 'medio', izq: true, der: true, n: n - 2 });
  return [...v, { nombre: 'derecha', izq: true, der: false, n: 1 }];
}

/**
 * Todo lo que hay que imprimir: { nombre, parte, largo, izq, der, n, xs }, con
 * el centro de cada copia en `xs`. Por separado, el canal se corta a la mitad de
 * cada tramo de rejilla, así ninguna unión de una pieza cae sobre la otra.
 */
export function partes(p, t) {
  const paso = t.largo + p.juego, centro = (i) => (i - (t.n - 1) / 2) * paso, sep = separada(p);
  let i = 0;
  const l = variantes(t.n).map((v) => ({
    ...v, parte: sep ? 'rejilla' : 'todo', largo: t.largo, xs: Array.from({ length: v.n }, () => centro(i++)),
    nombre: !sep ? v.nombre : t.n > 1 ? 'rejilla-' + v.nombre : 'rejilla',
  }));
  if (!sep) return l;
  const canal = (nombre, largo, xs) => ({ nombre, parte: 'canal', largo, izq: false, der: false, n: xs.length, xs });
  if (t.n === 1) return [...l, canal('canal', t.largo, [0])];
  const punta = (t.largo - p.juego) / 2, x = p.largo / 2 - punta / 2;
  return [...l, canal('canal-medio', t.largo, Array.from({ length: t.n - 1 }, (_, k) => centro(k + 0.5))), canal('canal-punta', punta, [-x, x])];
}

/** En ondas y zigzag los huecos y las barras se afinan en las pendientes: cuánto queda. */
export function afinado(p) {
  if (p.patron !== 'ondas' && p.patron !== 'zigzag') return 1;
  const A = p.amplitud / 2, k = p.patron === 'ondas' ? (2 * Math.PI * A) / p.onda : (4 * A) / p.onda;
  return 1 / Math.hypot(1, k);
}

/** Si parado o acostado, algo queda colgando. */
export function pideSoportes(p, n = 1) {
  // acostada, la solapa o el filo de la unión quedan en el aire
  if (n > 1 && acostada(p) && lengua(p).aleta && lengua(p).sale) return true;
  if (enL(p)) return p.orientacion === 'acostado' && p.lado === 'centro' && p.pestana > p.espesor;
  return conCanal(p) && ((acostada(p) && !separada(p)) || Math.abs(p.frente - p.dorso) > 0.01);
}

export function crearTaller(wasm) {
  const { CrossSection, Manifold } = wasm;

  /** Corre f y libera todo lo que haya anotado, salvo lo que devuelve. */
  function conLimpieza(f) {
    const vivos = [];
    const u = (x) => { vivos.push(x); return x; };
    try { return f(u); } finally { for (const x of vivos) x.delete(); }
  }

  /** Polígonos de la rejilla ya recortados a la ventana, con origen en su esquina. `xs`: dónde va macizo. */
  function calado(p, W, H, xs = []) {
    const { polis, recorta, abre } = huecos(p, W, H);
    if (!polis.length) return { polis: [], area: 0 };
    const ondas = p.patron === 'ondas' || p.patron === 'zigzag';
    return conLimpieza((u) => {
      let s = u(new CrossSection(polis));
      if (recorta) s = u(s.intersect(u(CrossSection.square([W, H]))));
      if (recorta || ondas || abre) {
        // abrir (achicar y volver a agrandar) saca las astillas del borde y redondea las puntas
        const max = p.hueco * 0.49 * afinado(p), tiras = ondas || p.patron === 'inclinadas';
        const r = Math.max(tiras ? max * (p.redondeo / 100) : 0, recorta ? Math.min(0.5, max) : 0, Math.min(abre, max));
        if (r > 0.05) s = u(u(u(s.offset(-r, 'Round', 2, 32)).offset(r, 'Round', 2, 32)).simplify(0.005));
        if (recorta) s = u(s.intersect(u(CrossSection.square([W, H]))));
      }
      if (xs.length) {
        for (const x of xs) s = u(s.subtract(u(u(CrossSection.square([p.nervioAncho, H + 2])).translate([x - p.nervioAncho / 2, -1]))));
        // los restos finitos que deja el corte se taparían o saldrían mal: van macizos
        const r = Math.min(1, p.hueco * 0.25 * afinado(p));
        const sanos = s.decompose().map(u).filter((c) => !u(c.offset(-r, 'Round')).isEmpty());
        s = u(new CrossSection(sanos.flatMap((c) => c.toPolygons())));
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
    const c = calado(p, W, Hc, nervios(p, L).map((x) => x - v.x));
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
    // por separado apoya en el fondo de la guía
    if (separada(p)) s = u(s.subtract(u(u(CrossSection.square([L + 2, p.techo + 1])).translate([-1, -1]))));
    const g = lengua(p);
    if (g.centros.length) {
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
    if (separada(p)) {
      // la guía: dos labios que ocupan todo el ancho del canal, con la entrada un poco abierta
      const a = m.y0 - p.luzGuia / 2, b = m.y1 + p.luzGuia / 2, z = p.techo + p.guia, e = 0.6, q = Math.min(k, 1.5, p.guia / 2);
      s = u(s.add(u(new CrossSection([[[-M, 0], [M, 0], [M, z - q], [M - q, z], [q - M, z], [-M, z - q]]]))));
      return u(s.subtract(u(new CrossSection([[[a, p.techo], [b, p.techo], [b, z - e], [b + e, z], [b + e, z + 1], [a - e, z + 1], [a - e, z], [a, z - e]]]))));
    }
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

  /**
   * La aleta de la unión machihembrada o solapada, saliendo del plano x = x0.
   * Con `luz` es el hueco del otro tramo: la misma forma, agrandada.
   */
  function aleta(u, p, m, g, x0, luz = 0) {
    const s = g.sale, z1 = p.alto - (abierto(p) ? p.barra * 0.45 : 0) + (luz ? 5 : 0), medio = (m.y0 + m.y1) / 2;
    // abajo sale a 45°, para que se imprima parada sin soportes
    let lado = u(new CrossSection([[[x0 - 0.5, g.z0], [x0, g.z0], [x0 + s, g.z0 + s], [x0 + s, z1], [x0 - 0.5, z1]]]));
    if (luz) lado = u(lado.offset(luz, 'Miter'));
    // extruido en z y parado: el alto pasa a z y la extrusión queda hacia -y
    const enY = (de, a) => u(u(u(lado.extrude(a - de)).rotate([90, 0, 0])).translate([0, a, 0]));
    if (g.aleta === 'solapada') return enY(medio + (luz ? -luz / 2 : p.juego / 4), m.y1 + (luz ? 1 : 0));
    const b = p.espesor / 4, k = Math.max(0.4, b / 2);
    let filo = u(new CrossSection([[[x0 - 0.5, medio - b], [x0, medio - b], [x0 + s, medio - k], [x0 + s, medio + k], [x0, medio + b], [x0 - 0.5, medio + b]]]));
    if (luz) filo = u(filo.offset(luz, 'Miter'));
    return u(enY(m.y0, m.y1).intersect(u(u(filo.extrude(p.alto + 40)).translate([0, 0, -20]))));
  }

  /** Un contrafuerte: triángulo en el plano (y, z), metido medio milímetro en la placa y en su apoyo. */
  function contrafuerte(u, p, m, x) {
    const { hacia, sale } = m.nervio, y = hacia > 0 ? m.y1 : m.y0, sep = separada(p);
    // por separado es parte de la rejilla, y arranca arriba de la guía
    const z = sep ? p.techo + p.guia + 0.2 : m.base ? p.techo : 0, pie = m.base && !sep ? z - 0.5 : z;
    // termina antes del borde de arriba, que puede ir redondeado
    const punta = p.alto - 1 - (abierto(p) ? p.barra * 0.45 : 0);
    const q = [[y - hacia * 0.5, pie], [y + hacia * sale, pie], [y + hacia * sale, z], [y, punta], [y - hacia * 0.5, punta]];
    const s = u(new CrossSection([hacia > 0 ? q : q.toReversed()]));
    return u(u(u(s.extrude(p.nervioAncho)).rotate([90, 0, 90])).translate([x - p.nervioAncho / 2, 0, 0]));
  }

  const aMalla = (sol) => {
    const g = sol.getMesh();
    return { vert: Float32Array.from(g.vertProperties), tri: Uint32Array.from(g.triVerts) };
  };

  /** Un tramo de largo L, como va puesto y centrado en x. `lados.parte`: 'todo', 'rejilla' o 'canal'. */
  function pieza(p, L, lados = {}) {
    if (lados.parte === 'canal') return tramoCanal(p, L);
    const m = medidas(p);
    return conLimpieza((u) => {
      const pl = placa(u, p, m, L, lados);
      let sol = u(u(u(pl.s.extrude(p.espesor)).rotate([90, 0, 0])).translate([0, m.y1, 0]));
      if (m.base && !separada(p)) sol = u(sol.add(u(u((enL(p) ? perfilL : perfil)(u, p, m).extrude(L)).rotate([90, 0, 90]))));
      const g = lengua(p);
      if (g.aleta && g.sale) {
        if (lados.izq) sol = u(sol.subtract(aleta(u, p, m, g, -p.juego, p.juego / 2)));
        if (lados.der) sol = u(sol.add(aleta(u, p, m, g, L)));
      }
      for (const x of nervios(p, L)) sol = u(sol.add(contrafuerte(u, p, m, x)));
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

  function tramoCanal(p, L) {
    return conLimpieza((u) => {
      const sol = u(u(u(perfil(u, p, medidas(p)).extrude(L)).rotate([90, 0, 90])).translate([-L / 2, 0, 0]));
      return { ...aMalla(sol), sueltas: 0, volumen: sol.volume(), caja: sol.boundingBox(), gramos: (sol.volume() / 1000) * DENSIDAD[p.material] };
    });
  }

  /** Un pedacito del canal, para probar el calce sin imprimir todo. Por separado suma uno de placa, para la guía. */
  function prueba(p, L = 15) {
    const m = medidas(p);
    return conLimpieza((u) => {
      let canal = u(u(perfil(u, p, m).extrude(L)).rotate([90, 0, 90]));
      if (separada(p)) canal = u(canal.add(u(u(Manifold.cube([L, p.guia + 8, p.espesor])).translate([0, m.medio + 5, m.piso]))));
      return aMalla(u(canal.translate([-L / 2, 0, 0])));
    });
  }

  return { pieza, prueba, calado };
}

/** Gira la malla a su posición de impresión y la apoya en z = 0, centrada. */
export function acomodar({ vert, tri }, p, parte = 'todo') {
  const v = new Float32Array(vert.length), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  // acostada va con la cara al ras contra la cama
  const s = parte === 'rejilla' ? medidas(p).nervio.hacia : p.lado === 'dorso' && sobreVidrio(p) ? -1 : 1;
  const acuesta = parte !== 'canal' && acostada(p);
  for (let i = 0; i < vert.length; i += 3) {
    const [x, y, z] = [vert[i], vert[i + 1], vert[i + 2]];
    const q = acuesta ? [x, -s * z, s * y] : [x, y, z];
    for (let k = 0; k < 3; k++) { v[i + k] = q[k]; min[k] = Math.min(min[k], q[k]); max[k] = Math.max(max[k], q[k]); }
  }
  const c = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, min[2]];
  for (let i = 0; i < v.length; i++) v[i] -= c[i % 3];
  return { vert: v, tri, ancho: max[0] - min[0], fondo: max[1] - min[1], alto: max[2] - min[2] };
}
