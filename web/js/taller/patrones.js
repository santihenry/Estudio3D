// Patrones de superficie. No usa three: se puede probar con node.
//
// pu = ku * PI * cols * u      (u = vuelta alrededor del eje, 0..1)
// pv = kv * PI * z / celda
// f devuelve 0..1; se multiplica por la profundidad.
// ku y kv están elegidos para que el patrón cierre sin costura en la vuelta.


export const PATRONES = {
  liso: {
    nombre: "Liso", ku: 0, kv: 0,
    f: () => 0,
  },
  malla: {
    nombre: "Malla deportiva", ku: 1, kv: 1,
    f: (pu, pv) => { const a = Math.sin(pu), b = Math.sin(pv), d = a * a - b * b; return d * d; },
  },
  pique: {
    nombre: "Piqué (puntos)", ku: 1, kv: 1,
    f: (pu, pv) => { const a = Math.sin(pu), b = Math.sin(pv); return a * a * b * b; },
  },
  cruzado: {
    nombre: "Cruzado (diagonal)", ku: 1, kv: 1,
    f: (pu, pv) => { const a = Math.sin(pu + pv); return a * a; },
  },
  panal: {
    nombre: "Panal", ku: 2, kv: 2,
    f: (pu, pv) => (Math.cos(pu) + Math.cos(pv) + Math.cos(pu + pv) + 1.5) / 4.5,
  },
  rayas: {
    nombre: "Rayas horizontales", ku: 0, kv: 1,
    f: (pu, pv) => { const b = Math.sin(pv); return b * b; },
  },
  canaletas: {
    nombre: "Canaletas verticales", ku: 1, kv: 0,
    f: (pu) => { const a = Math.sin(pu); return a * a; },
  },

  // De acá para abajo se piensan por celda: x cuenta celdas alrededor e y hacia
  // arriba. Con x + 1 tienen que repetirse, para que cierre la vuelta.
  acolchado: celda("Acolchado (rombos)", (x, y) => Math.sqrt(Math.abs(Math.sin(Math.PI * (x + y)) * Math.sin(Math.PI * (x - y))))),
  moleteado: celda("Moleteado (puntas)", (x, y) => Math.min(pico(x + y), pico(x - y))),
  hexagonos: celda("Hexágonos", (x, y) => {
    // distancia al borde del hexágono más cercano, con dos grillas corridas
    const h = 3 ** 0.5;
    const borde = (u, v) => { const a = Math.abs(centro(u)), b = Math.abs(centro(v / h)) * h; return 0.5 - Math.max(a, a * 0.5 + (b * h) / 2); };
    return paso(Math.max(borde(x, y), borde(x + 0.5, y + h / 2)), 0.04, 0.16);
  }),
  ladrillos: celda("Ladrillos", (x, y) => {
    const v = y * 2, fila = Math.floor(v);
    const a = 0.5 - Math.abs(centro(x + (fila & 1) * 0.5)), b = (0.5 - Math.abs(v - fila - 0.5)) / 2;
    return paso(Math.min(a, b), 0.03, 0.12);
  }),
  escamas: celda("Escamas", (x, y) => {
    // cada escama cuelga y tapa a las de la fila de abajo
    const v = y * 2, fila = Math.floor(v);
    for (let k = 0; k < 3; k++) {
      const f = fila + 1 - k, dx = centro(x + (f & 1) * 0.5), dy = (f + 0.5 - v) / 2 + 0.02, d = Math.hypot(dx, dy);
      if (dy >= -0.02 && d < 0.5) return 0.25 + 0.75 * (d / 0.5) * paso(0.5 - d, 0, 0.09);
    }
    return 0;
  }),
  burbujas: celda("Burbujas", (x, y) => bolita(x, y)),
  golf: celda("Pelota de golf (hoyitos)", (x, y) => 1 - bolita(x, y)),
  cuadricula: celda("Cuadrícula", (x, y) => 1 - paso(Math.min(0.5 - Math.abs(centro(x)), 0.5 - Math.abs(centro(y))), 0.08, 0.2)),
  canasta: celda("Trenzado de canasta", (x, y) => {
    // cada celda tiene 2 × 2 cruces: una tira pasa por arriba y la otra por abajo
    const a = Math.floor(x * 2), b = Math.floor(y * 2), u = x * 2 - a, v = y * 2 - b;
    const [largo, ancho] = (a + b) & 1 ? [u, v] : [v, u];
    return paso(0.5 - Math.abs(ancho - 0.5), 0.02, 0.2) * (0.35 + 0.65 * Math.sin(Math.PI * largo));
  }),
  punto: celda("Tejido de lana", (x, y) => {
    // dos hebras inclinadas por columna, que forman la V
    const u = Math.abs(centro(x)) * 2, v = centro(y * 1.4 - u * 0.75);
    const d = ((u - 0.5) / 0.52) ** 2 + (v / 0.5) ** 2;
    return Math.sqrt(Math.max(0, 1 - d));
  }),
  ondas: celda("Ondas", (x, y) => Math.sin(Math.PI * (y * 1.5 + 0.28 * Math.sin(2 * Math.PI * x))) ** 2),
  zigzag: celda("Zigzag", (x, y) => Math.sin(Math.PI * (y * 1.5 + 0.7 * pico(x))) ** 2),
  martillado: celda("Martillado", (x, y, cols) => Math.min(1, vecinos(x, y, cols)[0] ** 2 * 1.9)),
  piedra: celda("Piedra", (x, y, cols) => { const [a, b] = vecinos(x, y, cols); return paso(b - a, 0.04, 0.24); }),
  carbono: celda("Fibra de carbono", (x, y) => {
    // sarga 2 × 2: cada mecha pasa sobre dos y bajo dos, corrida de a una
    const u = x * 4, v = y * 4, i = Math.floor(u), j = Math.floor(v);
    const arriba = resto(i - j, 4) < 2;   // la vertical va por encima
    const ancho = arriba ? u - i : v - j, largo = resto(arriba ? v - i + 1 : u - j - 2, 4) / 2;
    return paso(0.5 - Math.abs(ancho - 0.5), 0, 0.22) * (0.3 + 0.7 * Math.sin(Math.PI * largo) ** 0.7);
  }, 4),
  carbonoHex: celda("Carbono hexagonal", (x, y) => {
    // cada hexágono son tres rombos, con las mechas en tres direcciones
    const h = 3 ** 0.5;
    let dx = centro(x), dy = centro(y / h) * h;
    const ex = centro(x + 0.5), ey = centro(y / h + 0.5) * h;
    if (Math.hypot(ex, ey) < Math.hypot(dx, dy)) { dx = ex; dy = ey; }
    const t = (2 * Math.PI) / 3, k = Math.floor(resto(Math.atan2(dy, dx) + Math.PI / 2, 2 * Math.PI) / t);
    const a = k * t - Math.PI / 2, d = Math.hypot(dx, dy), g = Math.atan2(dy, dx) - a;
    // coordenadas del rombo, de 0 a 1 sobre sus dos lados
    const q = (d * Math.sin(g)) / Math.sin(t) * h, p = d * Math.cos(g) * h + q / 2;
    const borde = Math.min(p, q, 1 - p, 1 - q);
    return paso(borde, 0, 0.07) * (0.35 + 0.65 * Math.abs(Math.sin(2 * Math.PI * p)) ** 0.6);
  }, 3),
  carbonoForjado: celda("Carbono forjado", (x, y, cols) => {
    // astillas al azar, encimadas, cada una girada e inclinada para su lado
    const u = x * 2, v = y * 2, i = Math.floor(u), j = Math.floor(v), n = cols * 2;
    let orden = -1, alto = 0.05;
    for (let q = j - 2; q <= j + 2; q++) for (let p = i - 2; p <= i + 2; p++) {
      const c = cols ? resto(p, n) : p, o = azar(c, q, 4);
      if (o < orden) continue;
      const g = Math.PI * azar(c, q, 3), dx = u - p - azar(c, q, 1), dy = v - q - azar(c, q, 2);
      const l = dx * Math.cos(g) + dy * Math.sin(g), w = dy * Math.cos(g) - dx * Math.sin(g);
      const borde = Math.min(1.25 - Math.abs(l), 0.5 - Math.abs(w) - 0.12 * l);
      if (borde <= 0) continue;
      orden = o;
      alto = (0.3 + 0.35 * o + 0.35 * (0.5 + w * (azar(c, q, 5) < 0.5 ? 1 : -1))) * (0.5 + 0.5 * paso(borde, 0, 0.12));
    }
    return Math.min(1, alto);
  }, 2),
  espiga: celda("Espiga", (x, y) => {
    const u = x * 2, col = Math.floor(u), w = u - col;
    const v = y * 3 + (col & 1 ? w : 1 - w) * 1.5;
    return paso(0.5 - Math.abs(centro(v)), 0.04, 0.24) * paso(0.5 - Math.abs(w - 0.5), 0.02, 0.1);
  }, 3),
  chapa: celda("Chapa antideslizante", (x, y) => {
    const a = Math.floor(x * 2), b = Math.floor(y * 2), u = x * 2 - a - 0.5, v = y * 2 - b - 0.5;
    const s = (a + b) & 1 ? 1 : -1, l = (u + s * v) * Math.SQRT1_2, w = (u - s * v) * Math.SQRT1_2;
    return paso(1 - (l / 0.62) ** 2 - Math.abs(w) / 0.2, 0, 0.6);
  }, 3),
  olas: celda("Olas japonesas", (x, y) => {
    const fila = Math.floor(y * 4);
    for (let f = fila - 2; f <= fila + 3; f++) {   // la de más abajo tapa a las otras
      const d = Math.hypot(centro(x + (f & 1) * 0.5), y - f / 4);
      if (d < 0.5) return Math.sin(6 * Math.PI * d) ** 2;
    }
    return 0;
  }, 6),
  estrellas: celda("Estrellas", (x, y) => {
    const v = y / 0.9, fila = Math.floor(v), R = 0.46, t = Math.PI / 5;
    const dx = centro(x + (fila & 1) * 0.5), dy = (v - fila - 0.5) * 0.9;
    const m = Math.abs(resto(Math.atan2(dx, dy) + t, 2 * t) - t), r = 0.45 * R;
    const borde = (R * r * Math.sin(t)) / (r * Math.sin(t) * Math.cos(m) + (R - r * Math.cos(t)) * Math.sin(m));
    const k = Math.hypot(dx, dy) / borde;
    return k < 1 ? paso(1 - k, 0, 0.12) * (0.4 + 0.6 * (1 - k)) : 0;
  }),
  soga: celda("Sogas", (x, y) => {
    const u = centro(x) * 2;
    return Math.sqrt(1 - u * u) * (0.5 + 0.5 * Math.abs(Math.sin(Math.PI * (y * 2 + u * 0.6))) ** 0.7);
  }, 2),
};

/** partes: cuántos detalles entran en una celda; con más, pide más puntos y celda más grande. */
function celda(nombre, g, partes = 1) {
  return { nombre, ku: 2, kv: 2, fino: partes > 2 ? 1 : 1.4, partes, f: (pu, pv, cols) => g(pu / (2 * Math.PI), pv / (2 * Math.PI), cols) };
}
/** De -0,5 a 0,5: dónde cae dentro de su celda. */
function centro(v) { return v - Math.floor(v) - 0.5; }
function resto(v, n) { return v - n * Math.floor(v / n); }
function pico(v) { return 1 - 2 * Math.abs(centro(v)); }
function paso(v, a, b) { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }

function bolita(x, y) {
  const v = y / 0.866, fila = Math.floor(v);
  const d = Math.hypot(centro(x + (fila & 1) * 0.5), (v - fila - 0.5) * 0.866) / 0.42;
  return Math.sqrt(Math.max(0, 1 - d * d));
}

/** Distancia a los dos puntos más cercanos de una grilla desordenada. */
function vecinos(x, y, cols) {
  const i = Math.floor(x), j = Math.floor(y);
  let a = 9, b = 9;
  for (let q = j - 1; q <= j + 1; q++) for (let p = i - 1; p <= i + 1; p++) {
    const n = cols ? ((p % cols) + cols) % cols : p;   // cierra la vuelta
    const d = Math.hypot(p + 0.12 + 0.76 * azar(n, q, 1) - x, q + 0.12 + 0.76 * azar(n, q, 2) - y);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return [a, b];
}
function azar(a, b, c) {
  let n = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 1274126177)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1103515245);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Una muestra del patrón con luz de costado, para elegirlo mirando. */
export function dibujarPatron(cv, clave) {
  const pat = PATRONES[clave], W = cv.width, H = cv.height, N = 4;   // celdas a lo ancho
  const alto = (x, y) => pat.f((pat.ku * Math.PI * N * x) / W, (pat.kv * Math.PI * N * (H - y)) / W, N);
  const im = new ImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = alto(x, y);
    const luz = 0.62 + 2.2 * (v - alto(x - 1, y)) * (W / 90) + 2.2 * (v - alto(x, y - 1)) * (W / 90) + 0.16 * (v - 0.5);
    const k = Math.max(0.16, Math.min(1, luz));
    im.data.set([150 * k, 190 * k, 225 * k, 255], (y * W + x) * 4);
  }
  cv.getContext("2d").putImageData(im, 0, 0);
}
