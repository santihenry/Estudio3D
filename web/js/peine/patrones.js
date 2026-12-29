// Patrones de la rejilla. Cada uno devuelve los huecos que entran en una
// ventana de W × H con el origen abajo a la izquierda, como polígonos
// antihorarios. No usa three ni el DOM: se puede probar con node.
//
//   a = tamaño del hueco     b = material entre huecos     r = 0..1, redondeo

const R3 = Math.sqrt(3);
const TOPE = 6000;   // más huecos que esto traban la página

// hueco, barra y redondeo son las medidas sugeridas al elegirlo
export const PATRONES = {
  ranuras: { nombre: 'Ranuras', hueco: 4, barra: 5, redondeo: 100, f: ranuras },
  inclinadas: { nombre: 'Inclinadas', hueco: 4, barra: 4, redondeo: 100, f: inclinadas, recorta: true },
  ondas: { nombre: 'Ondas', hueco: 4, barra: 4, redondeo: 100, f: (o) => onduladas(o, (t) => Math.sin(2 * Math.PI * t), 24) },
  zigzag: { nombre: 'Zigzag', hueco: 4, barra: 4, redondeo: 100, f: (o) => onduladas(o, (t) => 1 - 4 * Math.abs(t - Math.floor(t) - 0.5), 2) },
  horizontales: { nombre: 'Horizontales', hueco: 4, barra: 4, redondeo: 100, f: horizontales },
  ladrillos: { nombre: 'Ladrillos', hueco: 4, barra: 3, redondeo: 100, f: ladrillos },
  espiga: { nombre: 'Espiga', hueco: 4, barra: 3, redondeo: 100, f: espiga },
  redondos: { nombre: 'Redondos', hueco: 6, barra: 2.5, redondeo: 100, f: (o) => tresbolillo(o, circulo(o.a / 2), (o.a + o.b) * (R3 / 2)) },
  burbujas: { nombre: 'Burbujas', hueco: 10, barra: 2, redondeo: 100, f: burbujas },
  panal: { nombre: 'Panal', hueco: 7, barra: 2.5, redondeo: 15, f: (o) => tresbolillo(o, redondear(regular(6, o.a / R3, 90), o.r * o.a / 2), (o.a + o.b) * (R3 / 2)) },
  rombos: { nombre: 'Rombos', hueco: 6, barra: 2.5, redondeo: 15, f: rombos },
  cuadros: { nombre: 'Cuadrados', hueco: 6, barra: 2.5, redondeo: 15, f: cuadros },
  triangulos: { nombre: 'Triángulos', hueco: 8, barra: 2.5, redondeo: 15, f: triangulos },
};

/** @returns {{polis: number[][][], recorta: boolean}} recorta: hay que cortarlos contra la ventana */
export function huecos(p, W, H) {
  const pat = PATRONES[p.patron] || PATRONES.ranuras;
  if (W < p.hueco * 0.5 || H < p.hueco * 0.5) return { polis: [], recorta: false };
  if ((W * H) / (p.hueco + p.barra) ** 2 > TOPE * 1.5) throw new Error('Son demasiados huecos: agrandalos o separalos más.');
  const recorta = !!pat.recorta || (p.cortar && ['redondos', 'panal', 'rombos', 'triangulos', 'ladrillos', 'espiga'].includes(p.patron));
  const o = { W, H, a: p.hueco, b: p.barra, r: p.redondeo / 100, p };
  let polis = pat.f(o);
  const e = 1e-6;
  polis = polis.filter((q) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of q) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return recorta ? x1 > e && y1 > e && x0 < W - e && y0 < H - e : x0 > -e && y0 > -e && x1 < W + e && y1 < H + e;
  });
  return { polis, recorta };
}

// ------------------------------------------------------------ formas
const mover = (q, dx, dy) => q.map(([x, y]) => [x + dx, y + dy]);
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const regular = (n, radio, giro = 0) => Array.from({ length: n }, (_, i) => {
  const t = (giro * Math.PI) / 180 + (2 * Math.PI * i) / n;
  return [radio * Math.cos(t), radio * Math.sin(t)];
});
const circulo = (r) => regular(Math.max(24, Math.min(64, Math.ceil(r * 8))), r);

/** Redondea las esquinas de un polígono convexo antihorario, hasta radio r. */
export function redondear(q, r) {
  if (r < 0.05) return q;
  const n = q.length, sal = [];
  const lado = q.map((v, i) => { const w = q[(i + 1) % n]; return Math.hypot(w[0] - v[0], w[1] - v[1]); });
  for (let i = 0; i < n; i++) {
    const v = q[i], u = q[(i + n - 1) % n], w = q[(i + 1) % n], la = lado[(i + n - 1) % n], lb = lado[i];
    const d1 = [(u[0] - v[0]) / la, (u[1] - v[1]) / la], d2 = [(w[0] - v[0]) / lb, (w[1] - v[1]) / lb];
    const medio = Math.acos(Math.max(-1, Math.min(1, d1[0] * d2[0] + d1[1] * d2[1]))) / 2;
    const corte = Math.min(r / Math.tan(medio), la * 0.4999, lb * 0.4999), rr = corte * Math.tan(medio);
    const bis = [d1[0] + d2[0], d1[1] + d2[1]], lbis = Math.hypot(...bis), h = rr / Math.sin(medio);
    const c = [v[0] + (bis[0] / lbis) * h, v[1] + (bis[1] / lbis) * h];
    const p1 = [v[0] + d1[0] * corte, v[1] + d1[1] * corte], giro = Math.PI - 2 * medio;
    const pasos = Math.max(1, Math.ceil(giro / (Math.PI / 14))), t0 = Math.atan2(p1[1] - c[1], p1[0] - c[0]);
    for (let k = 0; k <= pasos; k++) { const t = t0 + (giro * k) / pasos; sal.push([c[0] + rr * Math.cos(t), c[1] + rr * Math.sin(t)]); }
  }
  // dos arcos que se tocan repiten el punto
  return sal.filter((v, i) => { const w = sal[(i + 1) % sal.length]; return Math.hypot(v[0] - w[0], v[1] - w[1]) > 1e-4; });
}

// ------------------------------------------------------------ repartos
/** Cuántos de tamaño a entran en L, estirando la separación para llenar justo. */
function repartir(L, a, b) {
  const n = Math.floor((L + b + 1e-6) / (a + b));
  if (n < 1) return [];
  if (n === 1) return [(L - a) / 2];
  const paso = (L - a) / (n - 1);
  return Array.from({ length: n }, (_, i) => i * paso);
}

/** Parte L en tramos iguales con n travesaños en el medio. */
function partir(L, n, b) {
  const t = (L - n * b) / (n + 1);
  return t > 1 ? Array.from({ length: n + 1 }, (_, i) => [i * (t + b), i * (t + b) + t]) : [[0, L]];
}

/** Índices de una grilla centrada que cubre L (con uno de más por lado). */
function indices(L, paso) {
  const n = Math.ceil(L / 2 / paso) + 1;
  return Array.from({ length: 2 * n + 1 }, (_, i) => i - n);
}

/** Filas corridas media celda, centradas. */
function tresbolillo({ W, H, a, b }, forma, pasoY, pasoX = a + b) {
  const sal = [];
  const alto = (q) => q.reduce((m, v) => Math.max(m, Math.abs(v[1])), 0);
  const filas = Math.max(1, Math.floor((H - 2 * alto(forma)) / pasoY + 1e-6) + 1);
  // con filas pares el centro cae entre dos, para que quede parejo arriba y abajo
  const corr = filas % 2 ? 0 : pasoY / 2;
  for (const j of indices(H + pasoY, pasoY)) for (const i of indices(W + pasoX, pasoX)) {
    sal.push(mover(forma, W / 2 + (i + (j & 1 ? 0.5 : 0)) * pasoX, H / 2 + j * pasoY + corr));
  }
  return sal;
}

// ------------------------------------------------------------ patrones
function ranuras({ W, H, a, b, r, p }) {
  return partir(H, p.travesanos, b).flatMap(([y0, y1]) => {
    const q = redondear(rect(0, y0, a, y1), (r * a) / 2);
    return repartir(W, a, b).map((x) => mover(q, x, 0));
  });
}

function horizontales({ W, H, a, b, r, p }) {
  return partir(W, p.travesanos, Math.max(b, 2)).flatMap(([x0, x1]) => {
    const q = redondear(rect(x0, 0, x1, a), (r * a) / 2);
    return repartir(H, a, b).map((y) => mover(q, 0, y));
  });
}

/** Tiras largas: las corta y redondea después peine.js, contra la ventana. */
function inclinadas({ W, H, a, b, p }) {
  const t = (p.angulo * Math.PI) / 180, k = Math.tan(t), paso = (a + b) / Math.cos(t), ancho = a / Math.cos(t);
  const sal = [];
  for (const [y0, y1] of partir(H, p.travesanos, b)) {
    for (const i of indices(W + 2 * H * Math.abs(k), paso)) {
      const x = W / 2 + i * paso - ancho / 2, d0 = (y0 - H / 2) * k, d1 = (y1 - H / 2) * k;
      sal.push([[x + d0, y0], [x + d0 + ancho, y0], [x + d1 + ancho, y1], [x + d1, y1]]);
    }
  }
  return sal;
}

function onduladas({ W, H, a, b, p }, onda, porOnda) {
  const A = Math.min(p.amplitud, (W - a) / 4) / 2, sal = [];
  const eje = (y) => A * onda(y / p.onda);
  for (const [y0, y1] of partir(H, p.travesanos, b)) {
    const ys = [y0];
    const paso = p.onda / porOnda;
    for (let k = Math.floor(y0 / paso) + 1; k * paso < y1 - 1e-3; k++) if (k * paso > y0 + 1e-3) ys.push(k * paso);
    ys.push(y1);
    const q = [...ys.map((y) => [a + eje(y), y]), ...ys.toReversed().map((y) => [eje(y), y])];
    for (const x of repartir(W - 2 * A, a, b)) sal.push(mover(q, x + A, 0));
  }
  return sal;
}

function ladrillos(o) {
  const l = Math.max(o.p.largoHueco, o.a), q = redondear(rect(-l / 2, -o.a / 2, l / 2, o.a / 2), (o.r * o.a) / 2);
  return tresbolillo(o, q, o.a + o.b, l + o.b);
}

function espiga({ W, H, a, b, r, p }) {
  const l = Math.max(p.largoHueco, a), c = Math.SQRT1_2, recta = redondear(rect(-l / 2, -a / 2, l / 2, a / 2), (r * a) / 2);
  const girar = (s) => recta.map(([x, y]) => [c * (x - s * y), c * (s * x + y)]);
  const lados = [girar(1), girar(-1)], ancho = Math.max(...lados[0].map((v) => v[0])) * 2;
  const pasoX = ancho + b, pasoY = (a + b) / c, cols = Math.max(1, Math.floor((W + b) / pasoX)), sal = [];
  // las columnas enteras quedan centradas aunque sean pares
  const corr = cols % 2 ? 0 : pasoX / 2;
  const filas = Math.max(1, Math.floor((H - ancho) / pasoY) + 1), corrY = filas % 2 ? 0 : pasoY / 2;
  for (const i of indices(W + pasoX, pasoX)) for (const j of indices(H + pasoY, pasoY)) sal.push(mover(lados[i & 1], W / 2 + i * pasoX + corr, H / 2 + j * pasoY + corrY));
  return sal;
}

function rombos(o) {
  // cuadrados de lado a apoyados en la punta
  const d = (o.a + o.b) * Math.SQRT2;
  return tresbolillo(o, redondear(regular(4, o.a * Math.SQRT1_2), (o.r * o.a) / 2), d / 2, d);
}

function cuadros({ W, H, a, b, r }) {
  const q = redondear(rect(0, 0, a, a), (r * a) / 2), xs = repartir(W, a, b);
  return repartir(H, a, b).flatMap((y) => xs.map((x) => mover(q, x, y)));
}

function triangulos({ W, H, a, b, r }) {
  // a es la altura del triángulo calado; la celda le suma media barra por lado
  const hc = a + 1.5 * b, s = (2 * hc) / R3, radio = (2 * a) / 3, sal = [];
  const formas = [redondear(regular(3, radio, 90), (r * a) / 3), redondear(regular(3, radio, -90), (r * a) / 3)];
  const filas = Math.max(1, Math.floor((H - a) / hc) + 1), y0 = (H - (filas - 1) * hc) / 2;
  for (let j = -1; j <= filas; j++) for (const i of indices(W + s, s / 2)) {
    const abajo = (i + j) & 1;   // punta hacia abajo
    sal.push(mover(formas[abajo], W / 2 + (i * s) / 2, y0 + j * hc - a / 2 + (abajo ? (2 * a) / 3 : a / 3)));
  }
  return sal;
}

function burbujas({ W, H, a, b, p }) {
  // va poniendo círculos al azar, de grandes a chicos, donde haya lugar
  let s = p.semilla * 7919 + 17;
  const azar = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const celda = a + b, grilla = new Map(), sal = [];
  const cerca = (x, y, r) => {
    const i = Math.floor(x / celda), j = Math.floor(y / celda);
    for (let q = j - 1; q <= j + 1; q++) for (let m = i - 1; m <= i + 1; m++) {
      for (const c of grilla.get(m + ',' + q) || []) if (Math.hypot(c[0] - x, c[1] - y) < c[2] + r + b) return true;
    }
    return false;
  };
  const intentos = Math.min(9000, Math.ceil((W * H) / celda ** 2) * 40);
  for (const f of [1, 0.75, 0.55, 0.4]) {
    const r = (a / 2) * f;
    if (r < 0.5 || 2 * r > Math.min(W, H)) continue;
    for (let k = 0; k < intentos; k++) {
      const x = r + azar() * (W - 2 * r), y = r + azar() * (H - 2 * r);
      if (cerca(x, y, r)) continue;
      const g = Math.floor(x / celda) + ',' + Math.floor(y / celda);
      if (!grilla.has(g)) grilla.set(g, []);
      grilla.get(g).push([x, y, r]);
      sal.push(mover(circulo(r), x, y));
    }
  }
  return sal;
}
