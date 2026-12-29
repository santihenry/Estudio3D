// Patrones de la rejilla. Cada uno devuelve los huecos que entran en una
// ventana de W × H con el origen abajo a la izquierda, como polígonos
// antihorarios. No usa three ni el DOM: se puede probar con node.
//
//   a = tamaño del hueco     b = material entre huecos     r = 0..1, redondeo

const R3 = Math.sqrt(3);
const TOPE = 6000;   // más huecos que esto traban la página

// hueco, barra y redondeo son las medidas sugeridas al elegirlo. llena: se puede
// cortar contra el marco. abre: formas con puntas o entrantes, que redondea
// peine.js; es el radio máximo, en partes del hueco.
export const PATRONES = {
  ranuras: { nombre: 'Ranuras', hueco: 4, barra: 5, redondeo: 100, f: ranuras },
  inclinadas: { nombre: 'Inclinadas', hueco: 4, barra: 4, redondeo: 100, f: inclinadas, recorta: true },
  ondas: { nombre: 'Ondas', hueco: 4, barra: 4, redondeo: 100, f: (o) => onduladas(o, (t) => Math.sin(2 * Math.PI * t), 24) },
  zigzag: { nombre: 'Zigzag', hueco: 4, barra: 4, redondeo: 100, f: (o) => onduladas(o, (t) => 1 - 4 * Math.abs(t - Math.floor(t) - 0.5), 2) },
  horizontales: { nombre: 'Horizontales', hueco: 4, barra: 4, redondeo: 100, f: horizontales },
  ladrillos: { llena: true, nombre: 'Ladrillos', hueco: 4, barra: 3, redondeo: 100, f: ladrillos },
  espiga: { llena: true, nombre: 'Espiga', hueco: 4, barra: 3, redondeo: 100, f: espiga },
  redondos: { llena: true, nombre: 'Redondos', hueco: 6, barra: 2.5, redondeo: 100, f: (o) => tresbolillo(o, circulo(o.a / 2), (o.a + o.b) * (R3 / 2)) },
  burbujas: { nombre: 'Burbujas', hueco: 10, barra: 2, redondeo: 100, f: burbujas },
  panal: { llena: true, nombre: 'Panal', hueco: 7, barra: 2.5, redondeo: 15, f: (o) => tresbolillo(o, redondear(regular(6, o.a / R3, 90), o.r * o.a / 2), (o.a + o.b) * (R3 / 2)) },
  rombos: { llena: true, nombre: 'Rombos', hueco: 6, barra: 2.5, redondeo: 15, f: rombos },
  cuadros: { nombre: 'Cuadrados', hueco: 6, barra: 2.5, redondeo: 15, f: cuadros },
  triangulos: { llena: true, nombre: 'Triángulos', hueco: 8, barra: 2.5, redondeo: 15, f: triangulos },
  capsulas: { llena: true, nombre: 'Cápsulas', hueco: 5, barra: 3, redondeo: 100, f: capsulas },
  arcos: { nombre: 'Arcos', hueco: 6, barra: 4, redondeo: 15, abre: 0.45, f: arcos },
  gotas: { llena: true, nombre: 'Gotas', hueco: 6, barra: 2.5, redondeo: 15, abre: 0.45, f: (o) => encajar(o, gota(o.a)) },
  hojas: { llena: true, nombre: 'Hojas', hueco: 6, barra: 2.5, redondeo: 15, abre: 0.45, f: (o) => encajar(o, hoja(o.a)) },
  escamas: { llena: true, nombre: 'Escamas', hueco: 7, barra: 2.5, redondeo: 15, abre: 0.45, f: escamas },
  octogonos: { llena: true, nombre: 'Octógonos', hueco: 8, barra: 2.5, redondeo: 15, f: octogonos },
  estrellas: { llena: true, nombre: 'Estrellas', hueco: 6, barra: 2.5, redondeo: 15, abre: 0.45, f: (o) => encajar(o, estrella(o.a)) },
  cruces: { llena: true, nombre: 'Cruces', hueco: 6, barra: 2.5, redondeo: 15, abre: 0.3, f: (o) => encajar(o, cruz(o.a)) },
  peces: { llena: true, nombre: 'Peces', hueco: 8, barra: 2.5, redondeo: 50, abre: 0.15, f: (o) => encajar(o, pez(o.a)) },
};

/** @returns {{polis: number[][][], recorta: boolean, abre: number}} recorta: hay que cortarlos contra la ventana; abre: radio para redondearlos */
export function huecos(p, W, H) {
  const pat = PATRONES[p.patron] || PATRONES.ranuras;
  if (W < p.hueco * 0.5 || H < p.hueco * 0.5) return { polis: [], recorta: false };
  if ((W * H) / (p.hueco + p.barra) ** 2 > TOPE * 1.5) throw new Error('Son demasiados huecos: agrandalos o separalos más.');
  const recorta = !!pat.recorta || (p.cortar && !!pat.llena);
  const o = { W, H, a: p.hueco, b: p.barra, r: p.redondeo / 100, p };
  let polis = pat.f(o);
  const e = 1e-6;
  polis = polis.filter((q) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of q) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return recorta ? x1 > e && y1 > e && x0 < W - e && y0 < H - e : x0 > -e && y0 > -e && x1 < W + e && y1 < H + e;
  });
  return { polis, recorta, abre: pat.abre ? Math.max(0.3, pat.abre * p.hueco * o.r) : 0 };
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

/** Distancia entre dos polígonos que no se tocan. */
function separacion(p, q) {
  let min = Infinity;
  const lados = (u, v) => {
    for (const [x, y] of u) for (let i = 0; i < v.length; i++) {
      const [ax, ay] = v[i], [bx, by] = v[(i + 1) % v.length], dx = bx - ax, dy = by - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      min = Math.min(min, Math.hypot(ax + t * dx - x, ay + t * dy - y));
    }
  };
  lados(p, q); lados(q, p);
  return min;
}

/** Tresbolillo de una forma cualquiera, con las filas tan juntas como deje la barra. */
function encajar(o, forma) {
  const xs = forma.map((v) => v[0]), ys = forma.map((v) => v[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const q = mover(forma, -(x0 + x1) / 2, -(y0 + y1) / 2);
  const pasoX = x1 - x0 + o.b, salto = o.b / 10;
  const entra = (dy) => [[pasoX / 2, dy], [-pasoX / 2, dy], [0, 2 * dy]].every(([dx, d]) => separacion(q, mover(q, dx, d)) >= o.b);
  // baja de a poco desde donde seguro entra: nunca llega a cruzarlas
  let pasoY = y1 - y0 + o.b;
  while (pasoY > salto && entra(pasoY - salto)) pasoY -= salto;
  return tresbolillo(o, q, pasoY, pasoX);
}

// ------------------------------------------------------------ formas de `encajar`
// En todas, a es la bolita más grande que pasa.
const arco = (cx, cy, r, de, a, n) => Array.from({ length: n + 1 }, (_, i) => { const t = ((de + ((a - de) * i) / n) * Math.PI) / 180; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; });

/** Redonda abajo y en punta a 45° arriba: parada se imprime sin puentes. */
const gota = (a) => [...arco(0, 0, a / 2, 135, 405, 28), [0, a * Math.SQRT1_2]];

/** Dos arcos que se cruzan arriba y abajo; el doble de alta que de ancha. */
function hoja(a) {
  const r = 1.25 * a, g = (Math.asin(a / r) * 180) / Math.PI, d = r - a / 2;
  return [...arco(-d, 0, r, -g, g, 14).slice(0, -1), ...arco(d, 0, r, 180 - g, 180 + g, 14).slice(0, -1)];
}

const estrella = (a) => Array.from({ length: 12 }, (_, i) => { const t = ((90 + 30 * i) * Math.PI) / 180, r = (a / 2) * (i & 1 ? 1 : R3); return [r * Math.cos(t), r * Math.sin(t)]; });

function cruz(a) {
  const m = (a * Math.SQRT1_2) / 2, l = m * 3;
  return [[m, -l], [m, -m], [l, -m], [l, m], [m, m], [m, l], [-m, l], [-m, m], [-l, m], [-l, -m], [-m, -m], [-m, -l]];
}

/** Cuerpo de dos arcos y cola, nadando para arriba: de costado quedaría material colgando en el aire. */
function pez(a) {
  const r = 1.1 * a, d = r - a / 2, g = (Math.acos(d / r) * 180) / Math.PI, cuello = 0.2 * a;
  // de la cola a la trompa por abajo, y de vuelta por arriba
  const t = (Math.acos((d + cuello) / r) * 180) / Math.PI;
  const abajo = arco(0, d, r, 270 - t, 270 + g, 18), arriba = arco(0, -d, r, 90 - g, 90 + t, 18).slice(1), xc = abajo[0][0];
  return [...abajo, ...arriba, [xc - 0.55 * a, 0.45 * a], [xc - 0.38 * a, 0], [xc - 0.55 * a, -0.45 * a]].map(([x, y]) => [-y, x]);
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

/** Los ladrillos, parados. */
function capsulas(o) {
  return ladrillos({ ...o, W: o.H, H: o.W }).map((q) => q.map(([x, y]) => [y, x]).toReversed());
}

/** Ventanas góticas de todo el alto. */
function arcos({ W, H, a, b, p }) {
  return partir(H, p.travesanos, b).flatMap(([y0, y1]) => {
    const alto = (a * R3) / 2, y = Math.max(y0, y1 - alto), k = (y1 - y) / alto;
    const punta = [...arco(0, 0, a, 0, 60, 10), ...arco(a, 0, a, 120, 180, 10).slice(1)].map(([u, v]) => [u, y + v * k]);
    const q = y > y0 ? [[0, y0], [a, y0], ...punta] : punta;
    return repartir(W, a, b).map((x) => mover(q, x, 0));
  });
}

/** Escamas: un círculo al que le muerden arriba los dos de la fila siguiente. */
function escamas(o) {
  const { a, b } = o;
  const datos = (R) => {
    const X = R + b / 2;
    // la bolita que pasa, con el centro en el eje
    let pasa = 0;
    for (let i = 0; i <= 60; i++) { const y = (-R * i) / 60; pasa = Math.max(pasa, 2 * Math.min(R + y, Math.hypot(X, R - y) - R - b)); }
    return { X, pasa };
  };
  let lo = a / 2, hi = 2 * a + 2 * b;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (datos(m).pasa < a) lo = m; else hi = m; }
  const R = lo, { X } = datos(R), c = -R * 0.45;   // desde c se ve todo el borde
  const forma = Array.from({ length: 72 }, (_, i) => {
    const t = ((i * 5 + 90) * Math.PI) / 180, u = [Math.cos(t), Math.sin(t)];
    const corta = (cx, cy, r, sale) => {
      const px = -cx, py = c - cy, B = px * u[0] + py * u[1], D = B * B - (px * px + py * py - r * r);
      if (D < 0) return Infinity;
      const s = sale ? -B + Math.sqrt(D) : -B - Math.sqrt(D);
      return s > 0 ? s : Infinity;
    };
    const s = Math.min(corta(0, 0, R, true), corta(X, R, R + b, false), corta(-X, R, R + b, false));
    return [s * u[0], c + s * u[1]];
  });
  const ys = forma.map((v) => v[1]), medio = (Math.min(...ys) + Math.max(...ys)) / 2;
  return tresbolillo(o, mover(forma, 0, -medio), R, 2 * X);
}

/** Octógonos en cuadrícula, con un cuadradito en cada cruce si entra. */
function octogonos({ W, H, a, b, r }) {
  const paso = a + b, q = redondear(regular(8, a / 2 / Math.cos(Math.PI / 8), 22.5), (r * a) / 2), sal = [];
  const lado = paso * Math.SQRT2 - a - 2 * b, chico = lado >= 2 ? redondear(regular(4, lado * Math.SQRT1_2), (r * lado) / 2) : null;
  const centro = (L) => (Math.max(1, Math.floor((L + b + 1e-6) / paso)) % 2 ? 0 : paso / 2);
  const cx = W / 2 + centro(W), cy = H / 2 + centro(H);
  for (const i of indices(W + paso, paso)) for (const j of indices(H + paso, paso)) {
    sal.push(mover(q, cx + i * paso, cy + j * paso));
    if (chico) sal.push(mover(chico, cx + (i + 0.5) * paso, cy + (j + 0.5) * paso));
  }
  return sal;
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
  // a es la altura del triángulo calado. Los de una fila van al ras arriba y abajo, no centrados
  // en su celda: el b / R3 de más compensa lo que eso los acerca, para que la barra mida b
  const hc = a + 1.5 * b, s = (2 * hc + b) / R3, radio = (2 * a) / 3, sal = [];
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
